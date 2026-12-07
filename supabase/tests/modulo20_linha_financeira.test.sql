-- Módulo 20 — linha financeira: produto copia a regra de comissão, comissão sobre carta ou liberado,
-- dividida em meses, rateio entre corretores, cancelamento, recebimento, extrato e RLS.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
-- Datas do teste no fuso do sistema (o CI roda em UTC; perto da meia-noite o dia muda).
set local timezone = 'America/Sao_Paulo';

select plan(13);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000b0', 'teste.bruno20@exemplo.com', '{"nome":"Bruno Vinte"}'),
  ('00000000-0000-0000-0000-0000000000c0', 'teste.carla20@exemplo.com', '{"nome":"Carla Vinte"}');
update public.perfis set papel = 'corretor', ativo = true
 where id in ('00000000-0000-0000-0000-0000000000b0', '00000000-0000-0000-0000-0000000000c0');
insert into public.clientes (id, tipo, nome, status, corretor_responsavel_id) values
  ('10000000-0000-0000-0000-000000000020', 'pf', 'Cliente Vinte', 'ativo', '00000000-0000-0000-0000-0000000000b0');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b0","role":"authenticated"}', true);

insert into public.instituicoes_financeiras (id, nome, tipo) values
  ('20000000-0000-0000-0000-000000000001', 'Administradora Teste', 'administradora_consorcio'),
  ('20000000-0000-0000-0000-000000000002', 'Banco Teste', 'banco');
insert into public.produtos_financeiros (id, instituicao_id, nome, modalidade, bem, base_comissao, percentual_comissao, meses_comissao) values
  ('21000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Consórcio Imóvel', 'consorcio', 'imovel', 'carta', 3, 3),
  ('21000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', 'Home Equity', 'credito_garantia_imovel', 'imovel', 'liberado', 2, 1);
select is((select count(*)::int from public.instituicoes_financeiras where nome like '% Teste'), 2, 'Corretor cadastra instituições');

-- Consórcio: simulação não gera comissão.
select public.salvar_operacao(null, jsonb_build_object(
  'cliente_id', '10000000-0000-0000-0000-000000000020', 'produto_id', '21000000-0000-0000-0000-000000000001',
  'valor_carta', 300000, 'meses_comissao', 3, 'percentual_parceiro', 40),
  '[{"corretor_id":"00000000-0000-0000-0000-0000000000b0","percentual":36},{"corretor_id":"00000000-0000-0000-0000-0000000000c0","percentual":24}]');
select results_eq($$ select base_comissao, percentual_comissao, etapa from public.operacoes_financeiras where valor_carta = 300000 $$,
  $$ values ('carta'::text, 3.000::numeric, 'simulacao'::text) $$, 'Operação copia a regra de comissão do produto');
select is((select count(*)::int from public.comissoes_credito k join public.operacoes_financeiras o on o.id = k.operacao_id where o.valor_carta = 300000), 0,
  'Simulação não gera comissão');

-- Contratou: 3% de 300.000 = 9.000 em 3 meses de 3.000; Uniforte 40%, corretores 36% + 24%.
update public.operacoes_financeiras set etapa = 'contratada', data_contratacao = '2026-12-10' where valor_carta = 300000;
select results_eq($$ select k.numero, k.competencia, k.valor_bruto, k.valor_corretora from public.comissoes_credito k
                      join public.operacoes_financeiras o on o.id = k.operacao_id where o.valor_carta = 300000 order by k.numero $$,
  $$ values (1, '2026-12-01'::date, 3000.00::numeric, 1800.00::numeric), (2, '2027-01-01', 3000.00, 1800.00), (3, '2027-02-01', 3000.00, 1800.00) $$,
  'Consórcio contratado gera a comissão sobre a carta, dividida nos meses do produto');
select results_eq($$ select p.nome, sum(cc.valor) from public.comissao_credito_corretores cc join public.perfis p on p.id = cc.corretor_id
                      join public.comissoes_credito k on k.id = cc.comissao_id join public.operacoes_financeiras o on o.id = k.operacao_id
                     where o.valor_carta = 300000 group by p.nome order by p.nome $$,
  $$ values ('Bruno Vinte'::text, 3240.00::numeric), ('Carla Vinte', 2160.00) $$, 'Parte da corretora rateada entre os corretores');

-- Recebimento.
update public.comissoes_credito set valor_recebido = 1800 where numero = 1
   and operacao_id = (select id from public.operacoes_financeiras where valor_carta = 300000);
select is((select status from public.comissoes_credito where numero = 1
            and operacao_id = (select id from public.operacoes_financeiras where valor_carta = 300000)), 'recebida', 'Valor recebido igual ao esperado = recebida');

-- Mudar a carta depois de receber não refaz as comissões.
update public.operacoes_financeiras set valor_carta = 310000 where valor_carta = 300000;
select is((select sum(valor_bruto) from public.comissoes_credito k join public.operacoes_financeiras o on o.id = k.operacao_id where o.valor_carta = 310000),
  9000.00::numeric, 'Com parte recebida, a comissão não é refeita');

-- Cancelou: as previstas são canceladas, a recebida fica.
update public.operacoes_financeiras set etapa = 'cancelada' where valor_carta = 310000;
select results_eq($$ select k.status, count(*)::int from public.comissoes_credito k join public.operacoes_financeiras o on o.id = k.operacao_id
                     where o.valor_carta = 310000 group by k.status order by k.status $$,
  $$ values ('cancelada'::text, 2), ('recebida', 1) $$, 'Cancelar cancela só as comissões ainda previstas');

-- Crédito com garantia: comissão só na liberação, sobre o valor liberado.
select public.salvar_operacao(null, jsonb_build_object(
  'cliente_id', '10000000-0000-0000-0000-000000000020', 'produto_id', '21000000-0000-0000-0000-000000000002',
  'valor_solicitado', 200000, 'etapa', 'contratada'),
  '[{"corretor_id":"00000000-0000-0000-0000-0000000000b0","percentual":100}]');
select is((select count(*)::int from public.comissoes_credito k join public.operacoes_financeiras o on o.id = k.operacao_id where o.valor_solicitado = 200000), 0,
  'Crédito contratado sem liberação ainda não gera comissão');
update public.operacoes_financeiras set etapa = 'liberada', valor_liberado = 180000, data_liberacao = '2026-12-20' where valor_solicitado = 200000;
select results_eq($$ select k.competencia, k.valor_base, k.valor_bruto, k.valor_corretora from public.comissoes_credito k
                      join public.operacoes_financeiras o on o.id = k.operacao_id where o.valor_solicitado = 200000 $$,
  $$ values ('2026-12-01'::date, 180000.00::numeric, 3600.00::numeric, 3600.00::numeric) $$,
  'Crédito liberado gera a comissão sobre o valor liberado');

select throws_ok($$ select public.salvar_operacao(null, jsonb_build_object('cliente_id', '10000000-0000-0000-0000-000000000020',
  'produto_id', '21000000-0000-0000-0000-000000000002'), '[{"corretor_id":"00000000-0000-0000-0000-0000000000b0","percentual":50}]') $$,
  '23514', null, 'Corretores + parceiro precisam somar 100%');

select is((select count(*)::int from public.extrato_corretor('2026-12-01', '00000000-0000-0000-0000-0000000000b0') where origem = 'credito'), 2,
  'Extrato do corretor inclui a linha financeira');

-- Corretor não exclui instituição (só o admin).
delete from public.instituicoes_financeiras where id = '20000000-0000-0000-0000-000000000002';
select is((select count(*)::int from public.instituicoes_financeiras where id = '20000000-0000-0000-0000-000000000002'), 1,
  'Só o admin exclui instituições');

select * from finish();
rollback;
