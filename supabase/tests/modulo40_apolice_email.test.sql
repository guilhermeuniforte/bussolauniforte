-- Módulo 40 — Apólice cadastrada pelo e-mail enviado ao segurado.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(7);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000040a1', 'teste.ana40@exemplo.com', '{"nome":"Ana Quarenta"}');
update public.perfis set papel = 'corretor', ativo = true where id = '00000000-0000-0000-0000-0000000040a1';
insert into public.clientes (id, tipo, nome, status, corretor_responsavel_id) values
  ('10000000-0000-0000-0000-000000000040', 'pj', 'Transportes Teste 40', 'prospect', '00000000-0000-0000-0000-0000000040a1');
-- Padrão da seguradora/ramo: 2 apólices com 25%/40%, 1 com 10%/70%.
insert into public.clientes (id, tipo, nome) values ('10000000-0000-0000-0000-000000000041', 'pj', 'Outro 40');
insert into public.apolices (cliente_id, seguradora_id, ramo_id, numero_apolice, tipo, inicio_vigencia, fim_vigencia, percentual_comissao, percentual_parceiro)
select '10000000-0000-0000-0000-000000000041', (select id from public.seguradoras order by nome limit 1), (select id from public.ramos where nome = 'RCTR-C'),
       n, 'aberta_averbavel', '2026-01-01', '2026-12-31', pc, pp
  from (values ('P40-1', 25, 40), ('P40-2', 25, 40), ('P40-3', 10, 70)) v(n, pc, pp);

set local role service_role;
select isnt(public.email_cadastrar_apolice('00000000-0000-0000-0000-0000000040a1', jsonb_build_object(
  'cliente_id', '10000000-0000-0000-0000-000000000040',
  'seguradora_id', (select id from public.seguradoras order by nome limit 1),
  'ramo_id', (select id from public.ramos where nome = 'RCTR-C'),
  'numero_apolice', '5177.2026.54.000999', 'numero_proposta', '999888777',
  'inicio', '2026-12-14', 'fim', '2027-12-14', 'assunto', 'APRESENTAÇÃO SEGUROS RCTR-C')), null,
  'Cadastra a apólice lida do e-mail');
select results_eq($$ select tipo, percentual_comissao, percentual_parceiro from public.apolices where numero_proposta = '999888777' $$,
  $$ values ('aberta_averbavel'::text, 25.00::numeric(5,2), 40.00::numeric(5,2)) $$,
  'Transporte vira apólice aberta, com o padrão de comissão da seguradora e ramo');
select results_eq($$ select ac.corretor_id::text, ac.percentual from public.apolice_corretores ac join public.apolices a on a.id = ac.apolice_id where a.numero_proposta = '999888777' $$,
  $$ values ('00000000-0000-0000-0000-0000000040a1'::text, 60.00::numeric(5,2)) $$,
  'Corretor do cliente fica com a parte da corretora');
select is((select status from public.clientes where id = '10000000-0000-0000-0000-000000000040'), 'ativo',
  'Com a apólice, o prospect vira cliente ativo');
select is((select count(*)::int from public.notificacoes where usuario_id = '00000000-0000-0000-0000-0000000040a1' and grupo = 'apolice:email'), 1,
  'O corretor é avisado para conferir');
select is(public.email_cadastrar_apolice('00000000-0000-0000-0000-0000000040a1', jsonb_build_object(
  'cliente_id', '10000000-0000-0000-0000-000000000040',
  'seguradora_id', (select id from public.seguradoras order by nome limit 1),
  'ramo_id', (select id from public.ramos where nome = 'RCTR-C'),
  'numero_apolice', '5177202654000999', 'inicio', '2026-12-14', 'fim', '2027-12-14')), null,
  'Mesmo número (com outra pontuação) não duplica');
select is(public.email_cadastrar_apolice('00000000-0000-0000-0000-0000000040a1', jsonb_build_object(
  'cliente_id', '10000000-0000-0000-0000-000000000040',
  'seguradora_id', (select id from public.seguradoras order by nome limit 1),
  'ramo_id', (select id from public.ramos where nome = 'RCTR-C'),
  'numero_apolice', 'X-12345', 'inicio', '2027-12-14', 'fim', '2026-12-14')), null,
  'Vigência inválida não cadastra');
reset role;

select * from finish();
rollback;
