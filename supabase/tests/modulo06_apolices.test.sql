-- Módulo 6 — apólices: soma dos valores, situação pela data, divisão da comissão, endosso que
-- substitui veículo sem apagar o histórico, cancelamento, averbação e permissões.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
-- Datas do teste no fuso do sistema (o CI roda em UTC; perto da meia-noite o dia muda).
set local timezone = 'America/Sao_Paulo';

select plan(18);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a6', 'teste.admin6@exemplo.com', '{"nome":"Admin Teste"}'),
  ('00000000-0000-0000-0000-0000000000b6', 'teste.corretor6@exemplo.com', '{"nome":"Corretor Teste"}');
update public.perfis set papel = 'admin', ativo = true where id = '00000000-0000-0000-0000-0000000000a6';
update public.perfis set papel = 'corretor', ativo = true where id = '00000000-0000-0000-0000-0000000000b6';

insert into public.clientes (id, tipo, nome) values ('10000000-0000-0000-0000-000000000006', 'pj', 'Transportes Apólice');
insert into public.bens (id, cliente_id, tipo, descricao, placa) values
  ('40000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000006', 'veiculo', 'Scania antigo', 'AAA1A11'),
  ('40000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000006', 'veiculo', 'Volvo novo', 'BBB2B22');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b6","role":"authenticated"}', true);

select throws_ok(
  $$ select public.salvar_apolice(null, jsonb_build_object(
       'cliente_id', '10000000-0000-0000-0000-000000000006',
       'seguradora_id', (select id from public.seguradoras order by nome limit 1),
       'ramo_id', (select id from public.ramos where nome = 'Auto'),
       'tipo', 'individual', 'inicio_vigencia', current_date - 10, 'fim_vigencia', current_date + 355,
       'premio_liquido', 1000, 'iof', 73.8, 'percentual_comissao', 20, 'percentual_parceiro', 40),
     '[{"corretor_id":"00000000-0000-0000-0000-0000000000b6","percentual":50}]') $$,
  '23514', null, 'Divisão que não soma 100% é recusada');

select lives_ok(
  $$ select public.salvar_apolice(null, jsonb_build_object(
       'cliente_id', '10000000-0000-0000-0000-000000000006',
       'seguradora_id', (select id from public.seguradoras order by nome limit 1),
       'ramo_id', (select id from public.ramos where nome = 'Auto'),
       'numero_apolice', 'AP-123', 'tipo', 'individual',
       'inicio_vigencia', current_date - 10, 'fim_vigencia', current_date + 355,
       'premio_liquido', 1000, 'percentual_iof', 7.38, 'iof', 73.8, 'outros_adicionais', 26.2,
       'percentual_comissao', 20, 'percentual_parceiro', 40),
     '[{"corretor_id":"00000000-0000-0000-0000-0000000000b6","percentual":60}]') $$,
  'Corretor cadastra apólice com 60% para ele e 40% para a Uniforte');

select results_eq(
  $$ select premio_total, comissao_total from public.apolices where numero_apolice = 'AP-123' $$,
  $$ values (1100.00::numeric, 200.00::numeric) $$,
  'Prêmio total soma tudo; comissão é sobre o líquido (sem IOF)');

select is((select public.situacao(a) from public.apolices a where numero_apolice = 'AP-123'), 'vigente', 'Dentro da vigência: vigente');

update public.apolices set inicio_vigencia = current_date - 400, fim_vigencia = current_date - 35 where numero_apolice = 'AP-123';
select is((select public.situacao(a) from public.apolices a where numero_apolice = 'AP-123'), 'vencida', 'Vigência passada sem renovação: vencida');

select lives_ok(
  $$ select public.salvar_apolice(null, jsonb_build_object(
       'cliente_id', '10000000-0000-0000-0000-000000000006',
       'seguradora_id', (select id from public.seguradoras order by nome limit 1),
       'ramo_id', (select id from public.ramos where nome = 'Auto'),
       'numero_proposta', 'PR-9', 'tipo', 'individual',
       'inicio_vigencia', current_date - 34, 'fim_vigencia', current_date + 330,
       'premio_liquido', 1200, 'percentual_comissao', 20, 'percentual_parceiro', 40,
       'apolice_anterior_id', (select id from public.apolices where numero_apolice = 'AP-123')),
     '[{"corretor_id":"00000000-0000-0000-0000-0000000000b6","percentual":60}]') $$,
  'Renovação cadastrada como proposta');
select is((select public.situacao(a) from public.apolices a where numero_apolice = 'AP-123'), 'renovada', 'A anterior passa a renovada');
select is((select public.situacao(a) from public.apolices a where numero_proposta = 'PR-9'), 'proposta', 'Sem número de apólice: proposta');

insert into public.itens_apolice (id, apolice_id, bem_id, descricao)
values ('50000000-0000-0000-0000-000000000001', (select id from public.apolices where numero_proposta = 'PR-9'),
        '40000000-0000-0000-0000-000000000001', 'Scania antigo');
insert into public.coberturas (apolice_id, item_id, nome, lmi)
values ((select id from public.apolices where numero_proposta = 'PR-9'), '50000000-0000-0000-0000-000000000001', 'Casco', 300000);

insert into public.endossos (id, apolice_id, tipo, status, premio_endosso, mudancas) values
  ('60000000-0000-0000-0000-000000000001', (select id from public.apolices where numero_proposta = 'PR-9'),
   'substituicao_veiculo', 'emitido', 150,
   jsonb_build_object('item_id', '50000000-0000-0000-0000-000000000001',
     'novo_item', jsonb_build_object('bem_id', '40000000-0000-0000-0000-000000000002', 'descricao', 'Volvo novo')));
select lives_ok($$ select public.aplicar_endosso('60000000-0000-0000-0000-000000000001') $$, 'Endosso de substituição aplicado');

select results_eq(
  $$ select descricao, ativo from public.itens_apolice where apolice_id = (select id from public.apolices where numero_proposta = 'PR-9') order by criado_em, ativo $$,
  $$ values ('Scania antigo'::text, false), ('Volvo novo', true) $$,
  'Veículo antigo continua no histórico (inativo) e o novo fica ativo');
select is(
  (select count(*)::int from public.coberturas c join public.itens_apolice i on i.id = c.item_id where i.descricao = 'Volvo novo' and c.ativa),
  1, 'As coberturas passam para o veículo novo');
select is((select comissao_endosso from public.endossos where id = '60000000-0000-0000-0000-000000000001'), 0.00::numeric,
  'Comissão do endosso nasce em branco (zero até preencher)');
select lives_ok($$ select public.aplicar_endosso('60000000-0000-0000-0000-000000000001') $$, 'Aplicar de novo não repete as mudanças');
select is((select count(*)::int from public.itens_apolice where apolice_id = (select id from public.apolices where numero_proposta = 'PR-9')), 2, 'Continua com dois itens');

insert into public.endossos (id, apolice_id, tipo, status, mudancas) values
  ('60000000-0000-0000-0000-000000000002', (select id from public.apolices where numero_proposta = 'PR-9'),
   'cancelamento', 'emitido', jsonb_build_object('data_cancelamento', current_date));
select public.aplicar_endosso('60000000-0000-0000-0000-000000000002');
select is((select public.situacao(a) from public.apolices a where numero_proposta = 'PR-9'), 'cancelada', 'Endosso de cancelamento cancela a apólice');

select throws_ok(
  $$ insert into public.averbacoes (apolice_id, competencia, premio_liquido)
     values ((select id from public.apolices where numero_proposta = 'PR-9'), '2026-11-01', 100) $$,
  '23514', null, 'Averbação só em apólice aberta');

update public.apolices set tipo = 'aberta_averbavel' where numero_apolice = 'AP-123';
insert into public.averbacoes (apolice_id, competencia, premio_liquido, iof, percentual_comissao)
values ((select id from public.apolices where numero_apolice = 'AP-123'), '2026-11-01', 100, 7.38, 20);
select results_eq(
  $$ select premio_total, comissao from public.averbacoes $$,
  $$ values (107.38::numeric, 20.00::numeric) $$,
  'Averbação: boleto com IOF, comissão só sobre o prêmio líquido');

select is((select count(*)::int from public.buscar_apolices('bbb2b22')), 1, 'Busca acha a apólice pela placa do veículo');

select * from finish();
rollback;
