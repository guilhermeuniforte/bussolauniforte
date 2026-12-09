-- Módulo 25 — Faturamento: só apólices averbáveis vigentes na competência entram, vencimento no fim
-- do mês seguinte, marcação manual, e-mail enviado marca a competência anterior sem sobrescrever a
-- marcação feita à mão, e a função do e-mail é só da rotina.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(10);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000025a1', 'teste.ana25@exemplo.com', '{"nome":"Ana Vinte e Cinco"}');
update public.perfis set papel = 'corretor', ativo = true where id = '00000000-0000-0000-0000-0000000025a1';

insert into public.clientes (id, tipo, nome, email) values
  ('10000000-0000-0000-0000-0000000025b1', 'pj', 'Transportadora 25', 'financeiro@transp25.com.br'),
  ('10000000-0000-0000-0000-0000000025b2', 'pj', 'Outra Transportadora 25', null);
insert into public.contatos_cliente (cliente_id, nome, email) values
  ('10000000-0000-0000-0000-0000000025b2', 'Contas a pagar', 'contas@outra25.com.br');

insert into public.apolices (id, cliente_id, seguradora_id, ramo_id, numero_apolice, tipo, inicio_vigencia, fim_vigencia) values
  ('20000000-0000-0000-0000-0000000025c1', '10000000-0000-0000-0000-0000000025b1',
   (select id from public.seguradoras order by nome limit 1), (select id from public.ramos order by nome limit 1),
   '25.54.0001', 'aberta_averbavel', '2026-01-01', '2027-01-01'),
  ('20000000-0000-0000-0000-0000000025c2', '10000000-0000-0000-0000-0000000025b1',
   (select id from public.seguradoras order by nome limit 1), (select id from public.ramos order by nome limit 1),
   '25.55.0002', 'aberta_averbavel', '2026-01-01', '2027-01-01'),
  ('20000000-0000-0000-0000-0000000025c3', '10000000-0000-0000-0000-0000000025b1',
   (select id from public.seguradoras order by nome limit 1), (select id from public.ramos order by nome limit 1),
   '25.99.0003', 'individual', '2026-01-01', '2027-01-01'),
  ('20000000-0000-0000-0000-0000000025c4', '10000000-0000-0000-0000-0000000025b2',
   (select id from public.seguradoras order by nome limit 1), (select id from public.ramos order by nome limit 1),
   '25.54.0004', 'aberta_averbavel', '2026-12-15', '2027-12-15');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000025a1","role":"authenticated"}', true);

select results_eq(
  $$ select numero_apolice, vencimento, situacao from public.faturas_do_mes('2026-11-01') where cliente_nome like '%25' $$,
  $$ values ('25.54.0001'::text, '2026-12-31'::date, 'pendente'::text), ('25.55.0002', '2026-12-31', 'pendente') $$,
  'Só averbáveis vigentes na competência, vencimento no fim do mês seguinte');
select is((select count(*)::int from public.faturas_do_mes('2026-12-01') where cliente_nome like '%25'), 3,
  'Apólice que começa no meio do mês já fatura naquela competência');

select is(public.marcar_faturas(array['20000000-0000-0000-0000-0000000025c2'::uuid], '2026-11-01', 'dispensada'), 1,
  'Marca sem movimento à mão');
select throws_ok(
  $$ select public.marcar_faturas(array['20000000-0000-0000-0000-0000000025c3'::uuid], '2026-11-01', 'enviada') $$,
  '22023', null, 'Apólice que não é averbável não fatura');
select throws_ok(
  $$ select public.fatura_registrar_email('00000000-0000-0000-0000-0000000025a1', '{}', '{}', now(), 'x') $$,
  '42501', null, 'Usuário não usa a função dos e-mails');
select throws_ok($$ insert into public.faturas (apolice_id, competencia, situacao) values
  ('20000000-0000-0000-0000-0000000025c1', '2026-10-01', 'enviada') $$,
  '42501', null, 'Gravar direto na tabela não pode');
reset role;

set local role service_role;
select is(public.fatura_registrar_email('00000000-0000-0000-0000-0000000025a1',
  array['FINANCEIRO@transp25.com.br'], '{}', '2026-12-05 10:00-03', 'Faturas de novembro'), 1,
  'E-mail ao cliente marca as faturas de novembro, sem mexer na marcada à mão');
select is(public.fatura_registrar_email('00000000-0000-0000-0000-0000000025a1',
  array['alguem@qualquer.com.br'], array['25540004'], '2027-01-04 10:00-03', 'Boleto apólice 25.54.0004'), 1,
  'Número da apólice no e-mail acha a fatura mesmo sem o e-mail do cliente');
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000025a1","role":"authenticated"}', true);
select results_eq(
  $$ select numero_apolice, situacao, origem from public.faturas_do_mes('2026-11-01') where cliente_nome like '%25' $$,
  $$ values ('25.54.0001'::text, 'enviada'::text, 'email'::text), ('25.55.0002', 'dispensada', 'manual') $$,
  'Lista mostra quem foi pelo e-mail e quem foi à mão');
select is((public.resumo_faturamento('2026-11-01') ->> 'total')::int
          - (public.resumo_faturamento('2026-11-01') ->> 'enviadas')::int
          - (public.resumo_faturamento('2026-11-01') ->> 'sem_movimento')::int,
          (public.resumo_faturamento('2026-11-01') ->> 'faltam')::int, 'Resumo fecha a conta');
reset role;

select * from finish();
rollback;
