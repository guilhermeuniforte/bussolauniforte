-- Módulo 34 — faturas fora do padrão: referência pelos meses anteriores, aviso e conferência.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
set local timezone = 'America/Sao_Paulo';

select plan(7);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000034b1', 'teste.bruno34@exemplo.com', '{"nome":"Bruno Trinta e Quatro"}');
update public.perfis set papel = 'corretor', ativo = true where id = '00000000-0000-0000-0000-0000000034b1';
insert into public.clientes (id, tipo, nome) values ('10000000-0000-0000-0000-000000000034', 'pj', 'Transportes Teste 34');
insert into public.apolices (id, cliente_id, seguradora_id, ramo_id, numero_apolice, tipo, inicio_vigencia, fim_vigencia, percentual_comissao)
values ('20000000-0000-0000-0000-000000000034', '10000000-0000-0000-0000-000000000034',
        (select id from public.seguradoras order by nome limit 1), (select id from public.ramos where nome = 'RCTR-C'),
        'T34-1', 'aberta_averbavel', '2026-01-01', '2026-12-31', 20);
insert into public.apolice_corretores (apolice_id, corretor_id, percentual)
values ('20000000-0000-0000-0000-000000000034', '00000000-0000-0000-0000-0000000034b1', 60);

insert into public.faturas (apolice_id, competencia, situacao, origem, valor) values
  ('20000000-0000-0000-0000-000000000034', '2026-07-01', 'enviada', 'manual', 12000),
  ('20000000-0000-0000-0000-000000000034', '2026-08-01', 'enviada', 'manual', 14000),
  ('20000000-0000-0000-0000-000000000034', '2026-09-01', 'enviada', 'manual', 13000);
select is((select count(*)::int from public.faturas where apolice_id = '20000000-0000-0000-0000-000000000034' and divergencia is not null),
  0, 'Meses parecidos: nada fora do padrão');

insert into public.faturas (apolice_id, competencia, situacao, origem, valor)
values ('20000000-0000-0000-0000-000000000034', '2026-10-01', 'enviada', 'manual', 2500);
select results_eq(
  $$ select divergencia, divergencia_referencia from public.faturas
      where apolice_id = '20000000-0000-0000-0000-000000000034' and competencia = '2026-10-01' $$,
  $$ values ('abaixo'::text, 13000.00::numeric) $$,
  'Outubro bem abaixo da mediana dos meses anteriores');
select is((select count(*)::int from public.notificacoes where usuario_id = '00000000-0000-0000-0000-0000000034b1' and titulo = 'Fatura fora do padrão'),
  1, 'Corretor da apólice recebe o aviso');

-- Apólice que vence em 10/11: a fatura de novembro é proporcional (10 de 30 dias) e não diverge.
insert into public.apolices (id, cliente_id, seguradora_id, ramo_id, numero_apolice, tipo, inicio_vigencia, fim_vigencia, percentual_comissao)
values ('20000000-0000-0000-0000-000000000035', '10000000-0000-0000-0000-000000000034',
        (select id from public.seguradoras order by nome limit 1), (select id from public.ramos where nome = 'RC-DC'),
        'T34-2', 'aberta_averbavel', '2025-11-10', '2026-11-10', 20);
insert into public.faturas (apolice_id, competencia, situacao, origem, valor) values
  ('20000000-0000-0000-0000-000000000035', '2026-08-01', 'enviada', 'manual', 12000),
  ('20000000-0000-0000-0000-000000000035', '2026-09-01', 'enviada', 'manual', 13000),
  ('20000000-0000-0000-0000-000000000035', '2026-10-01', 'enviada', 'manual', 14000),
  ('20000000-0000-0000-0000-000000000035', '2026-11-01', 'enviada', 'manual', 3800);
select is((select divergencia from public.faturas where apolice_id = '20000000-0000-0000-0000-000000000035' and competencia = '2026-11-01'),
  null, 'Fatura proporcional do mês de fim da vigência não é divergente');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000034b1","role":"authenticated"}', true);
select is((select count(*)::int from public.faturas_divergentes() where numero_apolice = 'T34-1'), 1, 'Aparece na lista de divergências');
select public.fatura_conferir_divergencia(
  (select id from public.faturas where apolice_id = '20000000-0000-0000-0000-000000000034' and competencia = '2026-10-01'),
  true, 'Cliente parou em outubro');
select is((select count(*)::int from public.faturas_divergentes() where numero_apolice = 'T34-1'), 0, 'Conferida sai da lista');
select is((select observacao from public.faturas_divergentes(true) where numero_apolice = 'T34-1'), 'Cliente parou em outubro',
  'Conferida fica no histórico com a observação');

select * from finish();
rollback;
