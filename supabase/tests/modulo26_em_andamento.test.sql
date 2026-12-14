-- Módulo 26 — Em andamento: e-mails recebidos e enviados viram casos com histórico, sem
-- repetir o mesmo e-mail de caixas diferentes; sem cliente não abre caso (M35); anotar, encerrar.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(14);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000026a1', 'teste.ana26@exemplo.com', '{"nome":"Ana Vinte e Seis"}'),
  ('00000000-0000-0000-0000-0000000026a2', 'teste.bia26@exemplo.com', '{"nome":"Bia Vinte e Seis"}');
update public.perfis set papel = 'corretor', ativo = true
 where id in ('00000000-0000-0000-0000-0000000026a1', '00000000-0000-0000-0000-0000000026a2');

insert into public.clientes (id, tipo, nome, documento, email) values
  ('10000000-0000-0000-0000-0000000026b1', 'pj', 'Cliente Endosso 26', '11222333000181', 'compras@cliente26.com.br'),
  ('10000000-0000-0000-0000-0000000026b2', 'pf', 'Cliente Avulso 26', '52998224725', null);
insert into public.apolices (id, cliente_id, seguradora_id, ramo_id, numero_apolice, inicio_vigencia, fim_vigencia) values
  ('20000000-0000-0000-0000-0000000026c1', '10000000-0000-0000-0000-0000000026b1',
   (select id from public.seguradoras order by nome limit 1), (select id from public.ramos order by nome limit 1),
   '26.31.0001', '2026-01-01', '2027-01-01');

-- Recebidos (gatilho da leitura da caixa de entrada)
insert into public.emails_processados (usuario_id, id_externo, recebido_em, remetente, assunto, categoria, apolice_id, cliente_id, situacao, resumo) values
  ('00000000-0000-0000-0000-0000000026a1', 'm1', '2026-12-01 10:00-03', 'emissao@seguradora.com.br', 'Endosso apólice 26.31.0001', 'endosso',
   '20000000-0000-0000-0000-0000000026c1', null, 'feito', 'Endosso registrado.'),
  ('00000000-0000-0000-0000-0000000026a2', 'outra-caixa-m1', '2026-12-01 10:00-03', 'emissao@seguradora.com.br', 'Endosso apólice 26.31.0001', 'endosso',
   '20000000-0000-0000-0000-0000000026c1', null, 'feito', 'Endosso registrado.'),
  ('00000000-0000-0000-0000-0000000026a1', 'm2', '2026-12-02 09:00-03', 'emissao@seguradora.com.br', 'RE: Endosso apólice 26.31.0001', 'endosso',
   '20000000-0000-0000-0000-0000000026c1', null, 'feito', 'Endosso emitido.'),
  ('00000000-0000-0000-0000-0000000026a1', 'm3', '2026-12-02 11:00-03', 'cobranca@seguradora.com.br', 'Boleto', 'boleto',
   '20000000-0000-0000-0000-0000000026c1', null, 'feito', 'Boleto guardado.');

select is((select count(*)::int from public.andamentos where apolice_id = '20000000-0000-0000-0000-0000000026c1'), 1,
  'E-mails do mesmo endosso caem no mesmo caso (boleto não abre caso)');
select results_eq(
  $$ select cliente_id, tipo, titulo from public.andamentos where apolice_id = '20000000-0000-0000-0000-0000000026c1' $$,
  $$ values ('10000000-0000-0000-0000-0000000026b1'::uuid, 'endosso'::text, 'Endosso apólice 26.31.0001'::text) $$,
  'Caso vinculado ao cliente da apólice, com o assunto como título');
select is((select count(*)::int from public.andamento_movimentos m join public.andamentos a on a.id = m.andamento_id
            where a.apolice_id = '20000000-0000-0000-0000-0000000026c1'), 2,
  'O mesmo e-mail em duas caixas entra uma vez só');

set local role service_role;
select isnt(public.andamento_registrar_enviado('00000000-0000-0000-0000-0000000026a1',
  '{"categoria":"cotacao","destinatarios":["Compras@Cliente26.com.br"],"quando":"2026-12-03T10:00:00-03:00","assunto":"Cotação seguro frota","id_externo":"s1"}'),
  null, 'E-mail enviado de cotação abre caso');
select public.andamento_registrar_enviado('00000000-0000-0000-0000-0000000026a1',
  '{"categoria":"sinistro","destinatarios":["fulano@gmail.com"],"quando":"2026-12-03T11:00:00-03:00","assunto":"Documentos do sinistro","id_externo":"s2"}');
select public.andamento_registrar_enviado('00000000-0000-0000-0000-0000000026a2',
  '{"categoria":"sinistro","destinatarios":["fulano@gmail.com"],"quando":"2026-12-04T11:00:00-03:00","assunto":"RE: Documentos do sinistro","id_externo":"s3"}');
select public.andamento_registrar_enviado('00000000-0000-0000-0000-0000000026a2',
  '{"categoria":"sinistro","destinatarios":["fulano@gmail.com"],"quando":"2026-12-05T11:00:00-03:00","assunto":"Fotos do sinistro - CLIENTE AVULSO 26","trecho":"Seguem as fotos e o BO pedidos pela seguradora.","id_externo":"s4"}');
reset role;

select is((select cliente_id from public.andamentos where tipo = 'cotacao' and titulo = 'Cotação seguro frota'),
  '10000000-0000-0000-0000-0000000026b1'::uuid, 'Cliente achado pelo e-mail do destinatário');
select is((select count(*)::int from public.andamentos where titulo = 'Documentos do sinistro'), 0,
  'Sem cliente achado: o e-mail não abre caso (Módulo 35)');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000026a1","role":"authenticated"}', true);
select throws_ok($$ select public.andamento_registrar_enviado('00000000-0000-0000-0000-0000000026a1', '{}') $$,
  '42501', null, 'Usuário não usa a função dos e-mails enviados');
select throws_ok($$ insert into public.andamentos (tipo, titulo) values ('endosso', 'x') $$,
  '42501', null, 'Gravar direto na tabela não pode');
select is((select cliente_id from public.andamentos where titulo = 'Fotos do sinistro - CLIENTE AVULSO 26'),
  '10000000-0000-0000-0000-0000000026b2'::uuid, 'Cliente achado pelo nome no assunto');
select is((select m.trecho from public.andamento_movimentos m join public.andamentos a on a.id = m.andamento_id
            where a.titulo = 'Fotos do sinistro - CLIENTE AVULSO 26'),
  'Seguem as fotos e o BO pedidos pela seguradora.', 'Histórico guarda o trecho do que foi tratado');
select public.andamento_anotar((select id from public.andamentos where tipo = 'cotacao' and titulo = 'Cotação seguro frota'), 'Cliente pediu mais 2 caminhões.');
select public.andamento_situacao((select id from public.andamentos where tipo = 'cotacao' and titulo = 'Cotação seguro frota'), 'encerrado');
select results_eq(
  $$ select tipo, pessoa is null and usuario_id is not null from public.andamento_movimentos m
      where m.andamento_id = (select id from public.andamentos where titulo = 'Cotação seguro frota') order by quando, tipo $$,
  $$ values ('enviado'::text, false), ('nota', true), ('situacao', true) $$,
  'Histórico: e-mail enviado, anotação e encerramento, com quem fez');
select ok(not exists (select 1 from public.andamentos_listar('cotacao', 'aberto') where titulo = 'Cotação seguro frota'),
  'Encerrado sai da lista dos abertos');
select public.andamento_excluir_movimento((select m.id from public.andamento_movimentos m
  join public.andamentos a on a.id = m.andamento_id where a.titulo = 'Cotação seguro frota' and m.tipo = 'nota'));
select is((select count(*)::int from public.andamento_movimentos m join public.andamentos a on a.id = m.andamento_id
            where a.titulo = 'Cotação seguro frota'), 2, 'Remove um item do histórico');
select public.andamento_excluir((select id from public.andamentos where titulo = 'Cotação seguro frota'));
select ok(not exists (select 1 from public.andamentos where titulo = 'Cotação seguro frota'), 'Remove o caso inteiro');
reset role;

select * from finish();
rollback;
