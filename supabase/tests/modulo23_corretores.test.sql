-- Módulo 23 — Corretores do cliente: usuário vira corretor, corretor de fora sem usuário, só admin
-- cadastra, quem edita o cliente vincula vários corretores, busca filtra pelo vínculo, e o
-- endereço/contato das importações vai para as tabelas da tela.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(12);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000023a1', 'teste.ana23@exemplo.com', '{"nome":"Ana Admin 23"}'),
  ('00000000-0000-0000-0000-0000000023b1', 'teste.bruno23@exemplo.com', '{"nome":"Bruno Corretor 23"}');
update public.perfis set papel = 'admin', ativo = true where id = '00000000-0000-0000-0000-0000000023a1';
update public.perfis set papel = 'corretor', ativo = true where id = '00000000-0000-0000-0000-0000000023b1';

select is((select count(*)::int from public.corretores where perfil_id in
  ('00000000-0000-0000-0000-0000000023a1', '00000000-0000-0000-0000-0000000023b1')), 2,
  'Todo usuário novo vira corretor');

-- Corretor de fora com o mesmo nome de quem é convidado depois passa a ser esse usuário.
insert into public.corretores (id, nome) values ('30000000-0000-0000-0000-0000000023c1', 'Carla Futura 23');
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000023c1', 'teste.carla23@exemplo.com', '{"nome":"Carla Futura 23"}');
select is((select perfil_id from public.corretores where id = '30000000-0000-0000-0000-0000000023c1'),
  '00000000-0000-0000-0000-0000000023c1'::uuid, 'Convidado com o nome de um corretor de fora assume o cadastro');

insert into public.clientes (id, tipo, nome) values ('10000000-0000-0000-0000-0000000023d1', 'pj', 'Cliente Corretores 23');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000023b1","role":"authenticated"}', true);
select throws_ok($$ insert into public.corretores (nome) values ('Externo Proibido 23') $$,
  '42501', null, 'Corretor não cadastra corretores');
select ok((select count(*) from public.corretores) >= 3, 'Corretor lê o cadastro de corretores');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000023a1","role":"authenticated"}', true);
insert into public.corretores (id, nome) values ('30000000-0000-0000-0000-0000000023e1', 'Externo Uniforte 23');
select is((select perfil_id from public.corretores where id = '30000000-0000-0000-0000-0000000023e1'), null::uuid,
  'Admin cadastra corretor de fora, sem usuário');

-- Corretor (quem edita o cliente) vincula vários corretores.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000023b1","role":"authenticated"}', true);
select public.salvar_corretores_cliente('10000000-0000-0000-0000-0000000023d1', array[
  (select id from public.corretores where perfil_id = '00000000-0000-0000-0000-0000000023b1'),
  '30000000-0000-0000-0000-0000000023e1'::uuid]);
select is((select count(*)::int from public.cliente_corretores where cliente_id = '10000000-0000-0000-0000-0000000023d1'), 2,
  'Cliente fica com dois corretores');
select is((select corretores from public.buscar_clientes(p_corretor => '30000000-0000-0000-0000-0000000023e1')
            where id = '10000000-0000-0000-0000-0000000023d1'),
  'Bruno Corretor 23, Externo Uniforte 23', 'Busca filtra pelo corretor vinculado e mostra os nomes');
select is((select count(*)::int from public.buscar_clientes(p_corretor => '30000000-0000-0000-0000-0000000023c1')
            where id = '10000000-0000-0000-0000-0000000023d1'), 0, 'Corretor sem vínculo não traz o cliente');

-- Regravar a lista tira quem saiu.
select public.salvar_corretores_cliente('10000000-0000-0000-0000-0000000023d1', array['30000000-0000-0000-0000-0000000023e1'::uuid]);
select is((select count(*)::int from public.cliente_corretores where cliente_id = '10000000-0000-0000-0000-0000000023d1'), 1,
  'Lista regravada só com quem ficou');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000023a1","role":"authenticated"}', true);
select throws_ok($$ delete from public.corretores where id = '30000000-0000-0000-0000-0000000023e1' $$,
  '23503', null, 'Corretor em uso não é excluído (desativar)');

-- Importação gravando nas colunas antigas: endereço e contato aparecem nas tabelas da tela.
insert into public.clientes (id, tipo, nome, email, telefone, cep, logradouro, cidade, uf)
values ('10000000-0000-0000-0000-0000000023f1', 'pf', 'Importado 23', 'imp23@exemplo.com', '(31) 99999-2323',
        '30110-000', 'Rua Teste', 'Belo Horizonte', 'MG');
select is((select cidade from public.enderecos_cliente where cliente_id = '10000000-0000-0000-0000-0000000023f1'),
  'Belo Horizonte', 'Endereço importado vai para Endereços');
select is((select emails from public.contatos_cliente where cliente_id = '10000000-0000-0000-0000-0000000023f1'),
  array['imp23@exemplo.com'], 'E-mail importado vai para Contatos');

select * from finish();
rollback;
