-- Módulo 33 — parcelas "sem informação" (não viram atrasadas sozinhas) e lista de inadimplentes.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
set local timezone = 'America/Sao_Paulo';

select plan(6);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000033b1', 'teste.bruno33@exemplo.com', '{"nome":"Bruno Trinta e Tres"}');
update public.perfis set papel = 'corretor', ativo = true where id = '00000000-0000-0000-0000-0000000033b1';
insert into public.clientes (id, tipo, nome, corretor_responsavel_id) values
  ('10000000-0000-0000-0000-000000000033', 'pj', 'Cliente Devedor', '00000000-0000-0000-0000-0000000033b1');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000033b1","role":"authenticated"}', true);
select public.salvar_apolice(null, jsonb_build_object(
  'cliente_id', '10000000-0000-0000-0000-000000000033',
  'seguradora_id', (select id from public.seguradoras order by nome limit 1),
  'ramo_id', (select id from public.ramos where nome ilike 'auto'),
  'numero_apolice', 'I33-1', 'tipo', 'individual',
  'inicio_vigencia', current_date - 100, 'fim_vigencia', current_date + 265,
  'premio_liquido', 1000, 'percentual_iof', 7.38, 'iof', 73.8, 'qtd_parcelas', 4,
  'percentual_comissao', 20, 'percentual_parceiro', 40),
  '[{"corretor_id":"00000000-0000-0000-0000-0000000033b1","percentual":60}]');

-- Duas parcelas já vencidas: uma fica sem informação, a outra continua atrasada.
reset role;
update public.parcelas p set status = 'sem_informacao'
  from public.apolices a where a.id = p.apolice_id and a.numero_apolice = 'I33-1' and p.numero = 1;

select is((select status from public.parcelas p join public.apolices a on a.id = p.apolice_id
            where a.numero_apolice = 'I33-1' and p.numero = 1),
  'sem_informacao', 'Parcela vencida pode ficar sem informação');

update public.parcelas p set observacoes = 'editada'
  from public.apolices a where a.id = p.apolice_id and a.numero_apolice = 'I33-1' and p.numero = 1;
select is((select status from public.parcelas p join public.apolices a on a.id = p.apolice_id
            where a.numero_apolice = 'I33-1' and p.numero = 1),
  'sem_informacao', 'Editar a parcela não a transforma em atrasada');

select set_config('request.jwt.claims', '', true);
select public.rotina_financeiro();
select is((select status from public.parcelas p join public.apolices a on a.id = p.apolice_id
            where a.numero_apolice = 'I33-1' and p.numero = 1),
  'sem_informacao', 'A rotina diária não mexe nas sem informação');
select is((select status from public.parcelas p join public.apolices a on a.id = p.apolice_id
            where a.numero_apolice = 'I33-1' and p.numero = 2),
  'atrasada', 'Parcela comum vencida continua virando atrasada');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000033b1","role":"authenticated"}', true);
select results_eq(
  $$ select cliente_nome, parcelas, valor, corretor_nome from public.inadimplentes()
      where cliente_id = '10000000-0000-0000-0000-000000000033' $$,
  $$ values ('Cliente Devedor'::text, 3, 805.35::numeric, 'Bruno Trinta e Tres'::text) $$,
  'Inadimplentes: só as atrasadas contam (a sem informação fica fora)');
select is((select count(*)::int from public.buscar_parcelas('abertas', null, '10000000-0000-0000-0000-000000000033')),
  4, 'Abertas inclui as sem informação');

select * from finish();
rollback;
