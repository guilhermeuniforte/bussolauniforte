-- Módulo 43 — Sinistro de transporte pelo assunto do e-mail: abre na apólice certa e atualiza pelo
-- nº da seguradora ou da Serra.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
set local timezone = 'America/Sao_Paulo';

select plan(6);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000043b0', 'teste.bruno43@exemplo.com', '{"nome":"Bruno Quarenta e Três"}');
update public.perfis set papel = 'corretor', ativo = true where id = '00000000-0000-0000-0000-0000000043b0';
insert into public.seguradoras (id, nome) values ('50000000-0000-0000-0000-000000000043', 'ALLIANZ TESTE 43');
insert into public.clientes (id, tipo, nome, documento) values
  ('10000000-0000-0000-0000-000000000043', 'pj', 'TRANSPORTADORA QUARENTA E TRES LTDA', '43000000000143');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000043b0","role":"authenticated"}', true);
select public.salvar_apolice(null, jsonb_build_object(
  'cliente_id', '10000000-0000-0000-0000-000000000043', 'seguradora_id', '50000000-0000-0000-0000-000000000043',
  'ramo_id', (select id from public.ramos where nome = 'RCTR-C'), 'numero_apolice', '4300001', 'tipo', 'aberta_averbavel',
  'inicio_vigencia', current_date - 30, 'fim_vigencia', current_date + 335,
  'premio_liquido', 0, 'qtd_parcelas', 1, 'percentual_comissao', 20, 'percentual_parceiro', 40),
  '[{"corretor_id":"00000000-0000-0000-0000-0000000043b0","percentual":60}]');
select public.salvar_apolice(null, jsonb_build_object(
  'cliente_id', '10000000-0000-0000-0000-000000000043', 'seguradora_id', '50000000-0000-0000-0000-000000000043',
  'ramo_id', (select id from public.ramos where nome = 'RC-DC'), 'numero_apolice', '4300002', 'tipo', 'aberta_averbavel',
  'inicio_vigencia', current_date - 30, 'fim_vigencia', current_date + 335,
  'premio_liquido', 0, 'qtd_parcelas', 1, 'percentual_comissao', 20, 'percentual_parceiro', 40),
  '[{"corretor_id":"00000000-0000-0000-0000-0000000043b0","percentual":60}]');
reset role;

set local role service_role;
select is(public.email_sinistro_transporte('00000000-0000-0000-0000-0000000043b0', '',
  '{"segurado":"TRANSPORTADORA QUARENTA E TRES LTDA","prejuizo":50000,"serra":"214000","seguradora":"ALLIANZ","causa":"AVARIA","texto":"aviso"}') ->> 'tipo',
  'sinistro_criado', 'Abre o sinistro achando o cliente pelo nome do segurado');
select is((select a.numero_apolice from public.sinistros s join public.apolices a on a.id = s.apolice_id where s.regulador like '%214000%'),
  '4300001', 'Avaria vai para o RCTR-C');
select is(public.email_sinistro_transporte('00000000-0000-0000-0000-0000000043b0', '',
  '{"segurado":"TRANSPORTADORA QUARENTA E TRES LTDA","serra":"214000","numeroSeguradora":"325000111","prejuizo":62000,"texto":"atualização"}') ->> 'tipo',
  'sinistro_atualizado', 'Outro e-mail com o mesmo nº da Serra atualiza o mesmo sinistro');
select results_eq($$ select numero_sinistro, valor_prejuizo from public.sinistros where regulador like '%214000%' $$,
  $$ values ('325000111'::text, 62000.00::numeric) $$, 'Ganha o nº da seguradora e o prejuízo mais recente');
select public.email_sinistro_transporte('00000000-0000-0000-0000-0000000043b0', '10000000-0000-0000-0000-000000000043',
  '{"serra":"214777","causa":"ROUBO","texto":"roubo"}');
select is((select a.numero_apolice from public.sinistros s join public.apolices a on a.id = s.apolice_id where s.regulador like '%214777%'),
  '4300002', 'Roubo vai para o RC-DC');
select is(public.email_sinistro_transporte('00000000-0000-0000-0000-0000000043b0', '',
  '{"segurado":"EMPRESA QUE NAO EXISTE NENHUMA","serra":"219999","texto":"x"}'), null, 'Sem cliente, não cria nada');
reset role;

select * from finish();
rollback;
