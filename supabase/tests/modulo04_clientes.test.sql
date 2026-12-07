-- Módulo 4 — clientes: documento validado e único, aviso de duplicidade, vínculos em rede,
-- busca (inclusive por placa), histórico sem valores, carteira e exclusão só do admin.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
-- Datas do teste no fuso do sistema (o CI roda em UTC; perto da meia-noite o dia muda).
set local timezone = 'America/Sao_Paulo';

select plan(25);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'teste.admin4@exemplo.com', '{"nome":"Admin Teste"}'),
  ('00000000-0000-0000-0000-0000000000b1', 'teste.corretor4@exemplo.com', '{"nome":"Corretor Teste"}'),
  ('00000000-0000-0000-0000-0000000000c1', 'teste.outro4@exemplo.com', '{"nome":"Outro Corretor"}');
update public.perfis set papel = 'admin', ativo = true where id = '00000000-0000-0000-0000-0000000000a1';
update public.perfis set papel = 'corretor', ativo = true where id in ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1');

-- ---------------------------------------------------------------------------
-- Corretor cadastra clientes e a rede de vínculos
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);

select lives_ok($$
  insert into public.clientes (id, tipo, nome, documento, corretor_responsavel_id, estado_civil, cnh_numero, renda_mensal) values
    ('10000000-0000-0000-0000-000000000001', 'pj', 'Fulano Transportes', '11222333000181', '00000000-0000-0000-0000-0000000000b1', null, null, null),
    ('10000000-0000-0000-0000-000000000002', 'pj', 'Ciclano Holding', null, '00000000-0000-0000-0000-0000000000b1', null, null, null),
    ('10000000-0000-0000-0000-000000000003', 'pf', 'João Antônio', '52998224725', '00000000-0000-0000-0000-0000000000b1', 'casado', '01234567890', 15000),
    ('10000000-0000-0000-0000-000000000004', 'pf', 'Francisco Meireles', null, '00000000-0000-0000-0000-0000000000b1', 'viuvo', null, null)
$$, 'Corretor cadastra empresa, holding e pessoas (documento opcional)');

select throws_ok(
  $$ insert into public.clientes (tipo, nome, documento) values ('pf', 'Repetido', '52998224725') $$,
  '23505', null, 'CPF repetido é recusado');

select throws_ok(
  $$ insert into public.clientes (tipo, nome, documento) values ('pf', 'Formato errado', '529.982.247-25') $$,
  '23514', null, 'Documento só entra normalizado (sem pontuação)');

select lives_ok($$
  insert into public.vinculos_cliente (cliente_origem_id, cliente_destino_id, tipo, participacao) values
    ('10000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'socio', 100),
    ('10000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000002', 'socio', 50),
    ('10000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000003', 'pai_mae', null)
$$, 'Cadastra holding sócia da transportadora, João sócio da holding e Francisco pai do João');

select throws_ok(
  $$ insert into public.vinculos_cliente (cliente_origem_id, cliente_destino_id, tipo)
     values ('10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'outro') $$,
  '23514', null, 'Cliente não se vincula a si mesmo');

select results_eq(
  $$ select para_nome, nivel, tipo, sentido from public.rede_vinculos('10000000-0000-0000-0000-000000000001') $$,
  $$ values ('Ciclano Holding'::text, 1, 'socio'::text, 'entrada'::text),
            ('João Antônio', 2, 'socio', 'entrada'),
            ('Francisco Meireles', 3, 'pai_mae', 'entrada') $$,
  'Na ficha da transportadora aparece a cadeia até o pai do sócio da holding');

select results_eq(
  $$ select para_nome, nivel from public.rede_vinculos('10000000-0000-0000-0000-000000000004') $$,
  $$ values ('João Antônio'::text, 1), ('Ciclano Holding', 2), ('Fulano Transportes', 3) $$,
  'Na ficha do Francisco aparece o caminho até a transportadora');

-- ---------------------------------------------------------------------------
-- Busca e duplicidade
-- ---------------------------------------------------------------------------
select lives_ok($$
  insert into public.bens (cliente_id, tipo, descricao, placa, dados) values
    ('10000000-0000-0000-0000-000000000001', 'veiculo', 'Scania R450', 'ABC1D23', '{"chassi":"9BSR4X200C1234567"}')
$$, 'Cadastra veículo com placa');

select is((select nome from public.buscar_clientes('abc-1d23')), 'Fulano Transportes', 'A busca acha o cliente pela placa');
select is((select nome from public.buscar_clientes('529.982')), 'João Antônio', 'A busca acha pelo CPF digitado com pontos');
select is((select count(*)::int from public.buscar_clientes('holding')), 1, 'A busca acha pelo nome');

select results_eq(
  $$ select nome, responsavel, pode_ver from public.cliente_por_documento('11.222.333/0001-81') $$,
  $$ values ('Fulano Transportes'::text, 'Corretor Teste'::text, true) $$,
  'O aviso de duplicidade diz quem atende');

-- ---------------------------------------------------------------------------
-- Endereços, contatos e sócios da Receita
-- ---------------------------------------------------------------------------
select lives_ok($$
  insert into public.enderecos_cliente (cliente_id, tipo, cep, logradouro, cidade, uf, principal) values
    ('10000000-0000-0000-0000-000000000001', 'principal', '01310-100', 'Avenida Paulista', 'São Paulo', 'SP', true),
    ('10000000-0000-0000-0000-000000000001', 'filial', '80000-000', 'Rua XV', 'Curitiba', 'PR', false);
$$, 'Cliente com dois endereços');

insert into public.contatos_cliente (cliente_id, nome, whatsapp, principal)
values ('10000000-0000-0000-0000-000000000001', 'Gestor de frota', '(11) 97777-6666', true);

select results_eq(
  $$ select nome, cidade, whatsapp from public.buscar_clientes('97777-6666') $$,
  $$ values ('Fulano Transportes'::text, 'São Paulo'::text, '(11) 97777-6666'::text) $$,
  'A busca acha pelo WhatsApp do contato e mostra a cidade do endereço principal');

select is(
  public.importar_socios_receita('10000000-0000-0000-0000-000000000001',
    '[{"nome":"Ciclano Holding","tipo":"pj","documento":null,"qualificacao":"Sócio"},
      {"nome":"Maria Souza","tipo":"pf","documento":null,"qualificacao":"Sócio-Administrador"},
      {"nome":"Beltrano Participações","tipo":"pj","documento":"11444777000161","qualificacao":"Sócio"}]'::jsonb),
  2, 'Importa os sócios da Receita: reaproveita a holding (vínculo já existia) e cria os dois que faltavam');

select is((select count(*)::int from public.clientes where nome in ('Maria Souza', 'Beltrano Participações') and status = 'prospect'), 2,
  'Sócios novos entram como prospect');

select is(
  public.importar_socios_receita('10000000-0000-0000-0000-000000000001',
    '[{"nome":"Maria Souza","tipo":"pf","documento":null,"qualificacao":"Sócio-Administrador"}]'::jsonb),
  0, 'Importar de novo não duplica');

-- ---------------------------------------------------------------------------
-- Carteira, exclusão e histórico
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ update public.clientes set corretor_responsavel_id = '00000000-0000-0000-0000-0000000000c1'
     where id = '10000000-0000-0000-0000-000000000001' $$,
  '42501', null, 'Corretor não transfere a carteira');

select throws_ok(
  $$ select public.transferir_carteira('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1') $$,
  '42501', null, 'Corretor não usa a transferência em massa');

delete from public.clientes where id = '10000000-0000-0000-0000-000000000004';

update public.clientes set telefone = '(11) 98888-7777', observacoes = 'Frota de 30 caminhões'
 where id = '10000000-0000-0000-0000-000000000001';

reset role;
select set_config('request.jwt.claims', '', true);
select ok(exists (select 1 from public.clientes where id = '10000000-0000-0000-0000-000000000004'), 'Corretor não exclui cliente');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);

select results_eq(
  $$ select acao, campos from public.historico_cliente('10000000-0000-0000-0000-000000000001') where acao = 'update' $$,
  $$ values ('update'::text, array['observacoes', 'telefone']::text[]) $$,
  'O histórico mostra os campos alterados');

select ok(
  not exists (select 1 from public.historico_cliente('10000000-0000-0000-0000-000000000001') h
              where array_to_string(h.campos, ',') like '%98888%'),
  'O histórico não traz os valores');

select is((select count(*)::int from public.auditoria), 0, 'Corretor não lê a auditoria direto');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);

select is(
  public.transferir_carteira('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1'),
  6, 'Admin transfere a carteira inteira de um corretor (inclui os sócios importados)');

select lives_ok(
  $$ delete from public.clientes where id = '10000000-0000-0000-0000-000000000004' $$,
  'Admin exclui cliente (os vínculos vão junto)');

select * from finish();
rollback;
