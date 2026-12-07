-- Módulo 12 — painel do Início e relatórios: produção, carteira e comissões, com a parte de cada
-- corretor seguindo a divisão da apólice; prêmio de negócios novos; resumo do dia.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
-- Datas do teste no fuso do sistema (o CI roda em UTC; perto da meia-noite o dia muda).
set local timezone = 'America/Sao_Paulo';

select plan(9);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000b3', 'teste.bruno12r@exemplo.com', '{"nome":"Bruno Relatório"}'),
  ('00000000-0000-0000-0000-0000000000c3', 'teste.carla12r@exemplo.com', '{"nome":"Carla Relatório"}');
update public.perfis set papel = 'corretor', ativo = true
 where id in ('00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000c3');
insert into public.clientes (id, tipo, nome) values ('10000000-0000-0000-0000-000000000013', 'pj', 'Cliente Relatório');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b3","role":"authenticated"}', true);

-- Apólice nova de R$ 1.000, comissão 20% (200), Uniforte 40% → corretora 120; Bruno 50% e Carla 10%.
select public.salvar_apolice(null, jsonb_build_object(
  'cliente_id', '10000000-0000-0000-0000-000000000013',
  'seguradora_id', (select id from public.seguradoras order by nome limit 1),
  'ramo_id', (select id from public.ramos where nome ilike 'auto'),
  'numero_apolice', 'R12-1', 'tipo', 'individual',
  'inicio_vigencia', current_date, 'fim_vigencia', current_date + 365,
  'premio_liquido', 1000, 'qtd_parcelas', 1, 'percentual_comissao', 20, 'percentual_parceiro', 40),
  '[{"corretor_id":"00000000-0000-0000-0000-0000000000b3","percentual":50},{"corretor_id":"00000000-0000-0000-0000-0000000000c3","percentual":10}]');

select results_eq(
  $$ select rotulo, quantidade::int, valor_a, valor_b from public.relatorio('producao', current_date, current_date, 'corretor')
      where rotulo like '% Relatório' order by rotulo $$,
  $$ values ('Bruno Relatório'::text, 1, 833.33::numeric, 100.00::numeric), ('Carla Relatório', 1, 166.67, 20.00) $$,
  'Produção por corretor segue a divisão da apólice');
select results_eq(
  $$ select quantidade::int, valor_a, valor_b from public.relatorio('producao', current_date, current_date, 'tipo',
       '00000000-0000-0000-0000-0000000000c3') $$,
  $$ values (1, 166.67::numeric, 20.00::numeric) $$,
  'Filtro por corretor mostra só a parte dele');
select ok((select quantidade = 1 and valor_a >= 1000 from public.relatorio('producao', current_date, current_date, 'tipo')
            where chave = 'novo'), 'Sem filtro, a apólice conta uma vez, com o valor inteiro');
select ok(exists(select 1 from public.relatorio('carteira', current_date, current_date + 30, 'ramo') where quantidade >= 1),
  'Carteira mostra as apólices vigentes na data final');
select results_eq(
  $$ select valor_a, valor_b from public.relatorio('comissoes', current_date, current_date, 'corretor',
       '00000000-0000-0000-0000-0000000000b3') $$,
  $$ values (100.00::numeric, 0::numeric) $$,
  'Comissões: previsto e recebido do corretor');
select is(public.valor_indicador('premio_novo', '00000000-0000-0000-0000-0000000000b3', current_date, current_date),
  833.33::numeric, 'Prêmio de negócios novos do corretor segue a divisão');

-- Resumo do dia.
insert into public.tarefas (titulo, responsavel_id, prazo) values
  ('Atrasada', '00000000-0000-0000-0000-0000000000b3', current_date - 2),
  ('Hoje', '00000000-0000-0000-0000-0000000000b3', current_date),
  ('Da Carla', '00000000-0000-0000-0000-0000000000c3', current_date);
select results_eq(
  $$ select (p ->> 'tarefas_atrasadas')::int, (p ->> 'tarefas_hoje')::int, jsonb_array_length(p -> 'tarefas')
       from public.painel_inicio() p $$,
  $$ values (1, 1, 2) $$, 'Resumo do dia conta só as tarefas de quem está logado');
select is((public.painel_inicio() ->> 'comissao_mes')::numeric, 100.00::numeric, 'Resumo mostra a comissão do mês do corretor');

select throws_ok($$ select * from public.relatorio('qualquer', current_date, current_date) $$, '22023', null,
  'Relatório inválido é recusado');

select * from finish();
rollback;
