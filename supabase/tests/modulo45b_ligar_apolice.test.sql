-- Módulo 45 (complemento) — apólice nova do mesmo cliente e ramo perto do vencimento vira renovação.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
set local timezone = 'America/Sao_Paulo';

select plan(3);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000045c0', 'teste.caio45@exemplo.com', '{"nome":"Caio Quarenta e Cinco"}');
update public.perfis set papel = 'corretor', ativo = true where id = '00000000-0000-0000-0000-0000000045c0';
insert into public.seguradoras (id, nome) values ('50000000-0000-0000-0000-000000000047', 'SEGURADORA TESTE 45C');
insert into public.clientes (id, tipo, nome, documento) values
  ('10000000-0000-0000-0000-000000000047', 'pj', 'CLIENTE QUARENTA E SETE LTDA', '47000000000147');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000045c0","role":"authenticated"}', true);
select public.salvar_apolice(null, jsonb_build_object(
  'cliente_id', '10000000-0000-0000-0000-000000000047', 'seguradora_id', '50000000-0000-0000-0000-000000000047',
  'ramo_id', (select id from public.ramos where nome = 'Auto'), 'numero_apolice', '4700001', 'tipo', 'individual',
  'inicio_vigencia', current_date - 360, 'fim_vigencia', current_date + 5,
  'premio_liquido', 1000, 'qtd_parcelas', 1, 'percentual_comissao', 15, 'percentual_parceiro', 0),
  '[{"corretor_id":"00000000-0000-0000-0000-0000000045c0","percentual":100}]');
select public.criar_renovacao((select id from public.apolices where numero_apolice = '4700001'));
select public.salvar_apolice(null, jsonb_build_object(
  'cliente_id', '10000000-0000-0000-0000-000000000047', 'seguradora_id', '50000000-0000-0000-0000-000000000047',
  'ramo_id', (select id from public.ramos where nome = 'Auto'), 'numero_apolice', '4700002', 'tipo', 'individual',
  'inicio_vigencia', current_date + 5, 'fim_vigencia', current_date + 370,
  'premio_liquido', 1100, 'qtd_parcelas', 1, 'percentual_comissao', 15, 'percentual_parceiro', 0),
  '[{"corretor_id":"00000000-0000-0000-0000-0000000045c0","percentual":100}]');
select public.salvar_apolice(null, jsonb_build_object(
  'cliente_id', '10000000-0000-0000-0000-000000000047', 'seguradora_id', '50000000-0000-0000-0000-000000000047',
  'ramo_id', (select id from public.ramos where nome = 'Residencial'), 'numero_apolice', '4700003', 'tipo', 'individual',
  'inicio_vigencia', current_date + 5, 'fim_vigencia', current_date + 370,
  'premio_liquido', 500, 'qtd_parcelas', 1, 'percentual_comissao', 15, 'percentual_parceiro', 0),
  '[{"corretor_id":"00000000-0000-0000-0000-0000000045c0","percentual":100}]');
reset role;

select is((select ant.numero_apolice from public.apolices n join public.apolices ant on ant.id = n.apolice_anterior_id
            where n.numero_apolice = '4700002'), '4700001', 'Mesmo cliente e ramo, perto do vencimento: liga à anterior');
select is((select r.etapa from public.renovacoes r join public.apolices a on a.id = r.apolice_id where a.numero_apolice = '4700001'),
  'renovada', 'A renovação da anterior passa para renovada');
select is((select apolice_anterior_id from public.apolices where numero_apolice = '4700003'), null, 'Outro ramo não liga');

select * from finish();
rollback;
