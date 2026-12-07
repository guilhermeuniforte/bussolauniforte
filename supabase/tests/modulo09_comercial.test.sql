-- Módulo 9 — comercial: oportunidades, etapas, cotações (uma escolhida), ganhar, renovação no funil,
-- venda cruzada, follow-up e RLS.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
-- Datas do teste no fuso do sistema (o CI roda em UTC; perto da meia-noite o dia muda).
set local timezone = 'America/Sao_Paulo';

select plan(14);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000b9', 'teste.bruno9@exemplo.com', '{"nome":"Bruno Nove"}'),
  ('00000000-0000-0000-0000-0000000000c9', 'teste.carla9@exemplo.com', '{"nome":"Carla Nove"}');
update public.perfis set papel = 'corretor', ativo = true where id in ('00000000-0000-0000-0000-0000000000b9', '00000000-0000-0000-0000-0000000000c9');
insert into public.clientes (id, tipo, nome, status, corretor_responsavel_id) values
  ('10000000-0000-0000-0000-000000000009', 'pf', 'Prospect Nove', 'prospect', '00000000-0000-0000-0000-0000000000b9'),
  ('10000000-0000-0000-0000-000000000019', 'pf', 'Cliente Auto Nove', 'ativo', '00000000-0000-0000-0000-0000000000c9');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b9","role":"authenticated"}', true);

insert into public.oportunidades (id, cliente_id, corretor_id, ramo_id, valor_estimado)
values ('90000000-0000-0000-0000-000000000009', '10000000-0000-0000-0000-000000000009', '00000000-0000-0000-0000-0000000000b9',
        (select id from public.ramos where nome ilike 'auto'), 2500);
select results_eq($$ select etapa, probabilidade from public.oportunidades where id = '90000000-0000-0000-0000-000000000009' $$,
  $$ values ('lead'::text, 10) $$, 'Oportunidade nasce como lead com probabilidade padrão');

update public.oportunidades set etapa = 'cotacao' where id = '90000000-0000-0000-0000-000000000009';
select is((select probabilidade from public.oportunidades where id = '90000000-0000-0000-0000-000000000009'), 40,
  'Probabilidade acompanha a etapa quando ninguém mudou');
select is((select count(*)::int from public.oportunidade_etapas where oportunidade_id = '90000000-0000-0000-0000-000000000009'), 2,
  'Cada mudança de etapa fica no histórico');

insert into public.cotacoes (id, oportunidade_id, seguradora_id, premio_total, status, validade) values
  ('91000000-0000-0000-0000-000000000001', '90000000-0000-0000-0000-000000000009', (select id from public.seguradoras order by nome limit 1), 2400, 'escolhida', current_date + 2),
  ('91000000-0000-0000-0000-000000000002', '90000000-0000-0000-0000-000000000009', (select id from public.seguradoras order by nome desc limit 1), 2200, 'recebida', current_date + 10);
update public.cotacoes set status = 'escolhida' where id = '91000000-0000-0000-0000-000000000002';
select results_eq($$ select id::text, status from public.cotacoes where oportunidade_id = '90000000-0000-0000-0000-000000000009' order by id $$,
  $$ values ('91000000-0000-0000-0000-000000000001'::text, 'recebida'::text), ('91000000-0000-0000-0000-000000000002', 'escolhida') $$,
  'Só uma cotação fica escolhida');
select throws_ok($$ insert into public.cotacoes (seguradora_id, premio_total) values ((select id from public.seguradoras limit 1), 1) $$,
  '23514', null, 'Cotação precisa ser de uma oportunidade ou de uma renovação');

select throws_ok($$ update public.oportunidades set etapa = 'perdida' where id = '90000000-0000-0000-0000-000000000009' $$,
  '23514', null, 'Perder exige o motivo');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c9","role":"authenticated"}', true);
select is((select count(*)::int from public.oportunidades where id = '90000000-0000-0000-0000-000000000009'), 1,
  'Todos os corretores veem as oportunidades (D04)');
select throws_ok($$ select public.rotina_comercial() $$, '42501', null, 'Corretor não roda a rotina manualmente');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b9","role":"authenticated"}', true);

-- Ganhar com a apólice cadastrada a partir da cotação.
select public.salvar_apolice(null, jsonb_build_object(
  'cliente_id', '10000000-0000-0000-0000-000000000009',
  'seguradora_id', (select seguradora_id from public.cotacoes where id = '91000000-0000-0000-0000-000000000002'),
  'ramo_id', (select id from public.ramos where nome ilike 'auto'),
  'numero_apolice', 'C9-1', 'tipo', 'individual', 'inicio_vigencia', current_date, 'fim_vigencia', current_date + 365,
  'premio_liquido', 2000, 'percentual_comissao', 15, 'percentual_parceiro', 40),
  '[{"corretor_id":"00000000-0000-0000-0000-0000000000b9","percentual":60}]');
select public.ganhar_oportunidade('90000000-0000-0000-0000-000000000009', (select id from public.apolices where numero_apolice = 'C9-1'));
select results_eq($$ select o.etapa, o.probabilidade, a.numero_apolice from public.oportunidades o join public.apolices a on a.id = o.apolice_id
                      where o.id = '90000000-0000-0000-0000-000000000009' $$,
  $$ values ('ganha'::text, 100, 'C9-1'::text) $$, 'Ganhar liga a apólice e fecha a oportunidade');

-- Renovação aparece no funil, mapeada para as etapas comerciais.
select public.salvar_apolice(null, jsonb_build_object(
  'cliente_id', '10000000-0000-0000-0000-000000000019',
  'seguradora_id', (select id from public.seguradoras order by nome limit 1),
  'ramo_id', (select id from public.ramos where nome ilike 'auto'),
  'numero_apolice', 'C9-2', 'tipo', 'individual', 'inicio_vigencia', current_date - 340, 'fim_vigencia', current_date + 25,
  'premio_liquido', 900, 'percentual_comissao', 15, 'percentual_parceiro', 40),
  '[{"corretor_id":"00000000-0000-0000-0000-0000000000c9","percentual":60}]');
select public.criar_renovacao((select id from public.apolices where numero_apolice = 'C9-2'));
update public.renovacoes set etapa = 'em_cotacao' where apolice_id = (select id from public.apolices where numero_apolice = 'C9-2');
select results_eq($$ select origem, etapa from public.buscar_funil(p_cliente => '10000000-0000-0000-0000-000000000019') $$,
  $$ values ('renovacao'::text, 'cotacao'::text) $$, 'Renovação aparece no funil sem duplicar dados');
select is((select count(*)::int from public.buscar_funil(p_cliente => '10000000-0000-0000-0000-000000000019', p_incluir_renovacoes => false)), 0,
  'Dá para esconder as renovações do funil');

-- Venda cruzada: cliente com auto vigente e sem residencial.
reset role;
select set_config('request.jwt.claims', '', true);
insert into public.regras_venda_cruzada (nome, tem_ramos, nao_tem_ramos, ramo_sugerido_id)
values ('Teste: auto sem condomínio', array[(select id from public.ramos where nome ilike 'auto')],
        array[(select id from public.ramos where nome ilike 'condomínio')], (select id from public.ramos where nome ilike 'condomínio'));
select ok(exists(select 1 from public.oportunidades_carteira() where cliente_id = '10000000-0000-0000-0000-000000000019' and regra = 'Teste: auto sem condomínio'),
  'Venda cruzada sugere o ramo que falta na carteira');
insert into public.oportunidades (cliente_id, corretor_id, ramo_id, tipo)
values ('10000000-0000-0000-0000-000000000019', '00000000-0000-0000-0000-0000000000c9', (select id from public.ramos where nome ilike 'condomínio'), 'venda_cruzada');
select ok(not exists(select 1 from public.oportunidades_carteira() where cliente_id = '10000000-0000-0000-0000-000000000019' and regra = 'Teste: auto sem condomínio'),
  'Some da lista quando já existe oportunidade aberta');

-- Follow-up e validade: avisos uma vez só.
update public.oportunidades set proximo_contato = current_date
 where cliente_id = '10000000-0000-0000-0000-000000000019';
select public.rotina_comercial();
select public.rotina_comercial();
select is((select count(*)::int from public.notificacoes where usuario_id = '00000000-0000-0000-0000-0000000000c9' and tipo = 'cotacao'), 1,
  'Follow-up do dia avisa o corretor uma vez só');

select * from finish();
rollback;
