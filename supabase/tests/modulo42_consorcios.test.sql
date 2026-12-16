-- Módulo 42 — Consórcios: assembleia e lance na cota, cotas perto da contemplação, painel do mês e
-- análise das comissões recebidas por corretor.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
set local timezone = 'America/Sao_Paulo';

select plan(7);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000042b0', 'teste.bruno42@exemplo.com', '{"nome":"Bruno Quarenta"}');
update public.perfis set papel = 'corretor', ativo = true where id = '00000000-0000-0000-0000-0000000042b0';
insert into public.clientes (id, tipo, nome, status, corretor_responsavel_id) values
  ('10000000-0000-0000-0000-000000000042', 'pf', 'Cliente Quarenta', 'ativo', '00000000-0000-0000-0000-0000000042b0'),
  ('10000000-0000-0000-0000-000000000043', 'pf', 'Cliente Quarenta e Três', 'ativo', '00000000-0000-0000-0000-0000000042b0');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000042b0","role":"authenticated"}', true);

insert into public.instituicoes_financeiras (id, nome, tipo) values
  ('20000000-0000-0000-0000-000000000042', 'Administradora 42', 'administradora_consorcio');
insert into public.produtos_financeiros (id, instituicao_id, nome, modalidade, bem, base_comissao, percentual_comissao, meses_comissao) values
  ('21000000-0000-0000-0000-000000000042', '20000000-0000-0000-0000-000000000042', 'Consórcio Auto 42', 'consorcio', 'veiculo', 'carta', 2, 1);

-- Cota A: assembleia marcada com lance; cota B: só prazo (metade cumprida).
select public.salvar_operacao(null, jsonb_build_object(
  'cliente_id', '10000000-0000-0000-0000-000000000042', 'produto_id', '21000000-0000-0000-0000-000000000042',
  'etapa', 'contratada', 'valor_carta', 100000, 'prazo_meses', 60, 'data_contratacao', (current_date - 30)::text,
  'proxima_assembleia', (current_date + 10)::text, 'lance_percentual', 25, 'percentual_parceiro', 40),
  '[{"corretor_id":"00000000-0000-0000-0000-0000000042b0","percentual":60}]');
select public.salvar_operacao(null, jsonb_build_object(
  'cliente_id', '10000000-0000-0000-0000-000000000043', 'produto_id', '21000000-0000-0000-0000-000000000042',
  'etapa', 'contratada', 'valor_carta', 50000, 'prazo_meses', 24, 'data_contratacao', (current_date - interval '12 months')::date::text,
  'percentual_parceiro', 40),
  '[{"corretor_id":"00000000-0000-0000-0000-0000000042b0","percentual":60}]');

select results_eq($$ select proxima_assembleia = current_date + 10, lance_percentual from public.operacoes_financeiras where valor_carta = 100000 $$,
  $$ values (true, 25.00::numeric) $$, 'Cota guarda a próxima assembleia e o lance');
select results_eq($$ select cliente_nome from public.consorcios_contemplacao(10) $$,
  $$ values ('Cliente Quarenta'::text), ('Cliente Quarenta e Três') $$, 'Assembleia marcada vem antes do prazo cumprido');
select is((select percentual_prazo from public.consorcios_contemplacao(10) where cliente_nome = 'Cliente Quarenta e Três'),
  50.0::numeric, 'Prazo cumprido: 12 de 24 meses');

select is((public.painel_consorcios(current_date) ->> 'cotas_ativas')::int, 2, 'Painel conta as cotas ativas');

-- Comissão recebida e distribuída ao corretor.
update public.comissoes_credito set valor_recebido = valor_corretora, data_recebimento = current_date
 where operacao_id = (select id from public.operacoes_financeiras where valor_carta = 100000);
select is((public.comissoes_consorcio_analise(current_date, current_date) ->> 'recebido')::numeric, 1200.00::numeric,
  'Análise soma o recebido (2% de 100.000, parte da corretora 60%)');
select is((public.comissoes_consorcio_analise(current_date, current_date) -> 'por_corretor' -> 0 ->> 'corretor'), 'Bruno Quarenta',
  'Análise mostra para qual corretor a comissão foi');
reset role;

select ok(not has_function_privilege('anon', 'public.painel_consorcios(date)', 'execute'), 'Visitante não vê o painel');

select * from finish();
rollback;
