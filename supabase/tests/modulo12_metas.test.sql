-- Módulo 12 — metas: qualquer um define para qualquer um (com registro de quem criou e aviso ao dono),
-- realizado calculado (oportunidades ganhas, linha financeira, manual), meta da equipe, ritmo,
-- rotina de meta atingida (um aviso só) e exclusão só por quem criou ou admin.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
-- Datas do teste no fuso do sistema (o CI roda em UTC; perto da meia-noite o dia muda).
set local timezone = 'America/Sao_Paulo';

select plan(12);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000b2', 'teste.bruno12@exemplo.com', '{"nome":"Bruno Doze"}'),
  ('00000000-0000-0000-0000-0000000000c2', 'teste.carla12@exemplo.com', '{"nome":"Carla Doze"}');
update public.perfis set papel = 'corretor', ativo = true
 where id in ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000c2');
insert into public.clientes (id, tipo, nome, status, corretor_responsavel_id) values
  ('10000000-0000-0000-0000-000000000012', 'pf', 'Cliente Doze', 'ativo', '00000000-0000-0000-0000-0000000000b2');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);

-- Bruno define uma meta para a Carla: fica registrado e a Carla é avisada.
insert into public.metas (id, usuario_id, titulo, indicador, inicio, fim, valor_alvo) values
  ('a1200000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c2', 'Fechar 2 negócios', 'oportunidades_ganhas',
   date_trunc('month', current_date)::date, (date_trunc('month', current_date) + interval '1 month - 1 day')::date, 2);
select is((select criado_por from public.metas where id = 'a1200000-0000-0000-0000-000000000001'),
  '00000000-0000-0000-0000-0000000000b2'::uuid, 'Meta guarda quem a definiu');

-- Meta própria não gera aviso.
insert into public.metas (id, usuario_id, titulo, indicador, inicio, fim, valor_alvo) values
  ('a1200000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000b2', 'Visitas', 'manual',
   date_trunc('month', current_date)::date, (date_trunc('month', current_date) + interval '1 month - 1 day')::date, 10);
select is((select count(*)::int from public.notificacoes where usuario_id = '00000000-0000-0000-0000-0000000000b2' and link = '/metas'), 0,
  'Meta definida para si mesmo não gera aviso');

-- Manual: soma os lançamentos.
insert into public.meta_lancamentos (meta_id, valor, descricao) values
  ('a1200000-0000-0000-0000-000000000002', 3, 'Semana 1'), ('a1200000-0000-0000-0000-000000000002', 4, 'Semana 2');
select results_eq($$ select realizado, percentual from public.metas_com_progresso() where id = 'a1200000-0000-0000-0000-000000000002' $$,
  $$ values (7.00::numeric, 70.0::numeric) $$, 'Meta manual soma os lançamentos');

-- Oportunidades ganhas da Carla contam na meta dela (e não na do Bruno).
insert into public.oportunidades (cliente_id, corretor_id, valor_estimado, etapa) values
  ('10000000-0000-0000-0000-000000000012', '00000000-0000-0000-0000-0000000000c2', 1000, 'lead'),
  ('10000000-0000-0000-0000-000000000012', '00000000-0000-0000-0000-0000000000c2', 2000, 'lead'),
  ('10000000-0000-0000-0000-000000000012', '00000000-0000-0000-0000-0000000000b2', 3000, 'lead');
update public.oportunidades set etapa = 'ganha' where cliente_id = '10000000-0000-0000-0000-000000000012' and valor_estimado in (1000, 3000);
select is((select realizado from public.metas_com_progresso() where id = 'a1200000-0000-0000-0000-000000000001'), 1::numeric,
  'Oportunidades ganhas contam só para o dono da meta');

-- Meta da equipe soma todos.
insert into public.metas (id, usuario_id, titulo, indicador, inicio, fim, valor_alvo) values
  ('a1200000-0000-0000-0000-000000000003', null, 'Equipe', 'oportunidades_ganhas',
   date_trunc('month', current_date)::date, (date_trunc('month', current_date) + interval '1 month - 1 day')::date, 2);
select results_eq($$ select usuario, realizado from public.metas_com_progresso() where id = 'a1200000-0000-0000-0000-000000000003' $$,
  $$ values ('Equipe'::text, 2::numeric) $$, 'Meta da equipe soma todos os corretores');

-- Ritmo: no primeiro dia de uma meta de 10 dias, o esperado é 1/10 do alvo.
insert into public.metas (id, usuario_id, indicador, inicio, fim, valor_alvo) values
  ('a1200000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000b2', 'manual', current_date, current_date + 9, 100);
select is((select esperado_hoje from public.metas_com_progresso() where id = 'a1200000-0000-0000-0000-000000000004'), 10.00::numeric,
  'Esperado até hoje proporcional aos dias corridos');

-- Linha financeira: volume contratado do corretor.
insert into public.instituicoes_financeiras (id, nome, tipo) values ('20000000-0000-0000-0000-000000000012', 'Adm Doze', 'administradora_consorcio');
insert into public.produtos_financeiros (id, instituicao_id, nome, modalidade, bem, base_comissao, percentual_comissao, meses_comissao) values
  ('21000000-0000-0000-0000-000000000012', '20000000-0000-0000-0000-000000000012', 'Consórcio Doze', 'consorcio', 'imovel', 'carta', 2, 1);
select public.salvar_operacao(null, jsonb_build_object(
  'cliente_id', '10000000-0000-0000-0000-000000000012', 'produto_id', '21000000-0000-0000-0000-000000000012',
  'valor_carta', 150000, 'percentual_parceiro', 40, 'etapa', 'contratada', 'data_contratacao', current_date),
  '[{"corretor_id":"00000000-0000-0000-0000-0000000000b2","percentual":60}]');
select is(public.valor_indicador('credito_volume', '00000000-0000-0000-0000-0000000000b2',
  date_trunc('month', current_date)::date, (date_trunc('month', current_date) + interval '1 month - 1 day')::date), 150000.00::numeric,
  'Volume de crédito contratado conta para o corretor');
select is(public.valor_indicador('credito_comissao', '00000000-0000-0000-0000-0000000000b2',
  date_trunc('month', current_date)::date, (date_trunc('month', current_date) + interval '1 month - 1 day')::date), 1800.00::numeric,
  'Comissão de crédito conta a parte do corretor');

-- Carla não exclui a meta que o Bruno criou (mas edita).
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated"}', true);
-- A Carla vê o aviso de que o Bruno definiu uma meta para ela (só o dono vê as próprias notificações).
select is((select titulo from public.notificacoes where usuario_id = '00000000-0000-0000-0000-0000000000c2' and link = '/metas'),
  'Nova meta para você', 'Dono é avisado quando outra pessoa define a meta dele');
delete from public.metas where id = 'a1200000-0000-0000-0000-000000000001';
update public.metas set observacoes = 'ok' where id = 'a1200000-0000-0000-0000-000000000001';
select is((select observacoes from public.metas where id = 'a1200000-0000-0000-0000-000000000001'), 'ok',
  'Todos editam, mas só quem criou (ou o admin) exclui');

-- Rotina: meta da equipe (2/2) atingida avisa todos os ativos uma vez só.
reset role;
select set_config('request.jwt.claims', '', true);
select public.rotina_metas();
select public.rotina_metas();
select is((select count(*)::int from public.notificacoes where chave = 'meta:atingida:a1200000-0000-0000-0000-000000000003'
            and usuario_id in ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000c2')), 2,
  'Meta atingida avisa uma vez cada pessoa');
select is((select count(*)::int from public.notificacoes where chave = 'meta:atingida:a1200000-0000-0000-0000-000000000002'), 0,
  'Meta não atingida não avisa');

select * from finish();
rollback;
