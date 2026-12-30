-- Módulo 50 (D190) — áreas removidas somem do banco; metas, Início e Modo TV seguem funcionando.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
set local timezone = 'America/Sao_Paulo';

select plan(12);

select hasnt_table('public', 'renovacoes', 'Renovações saíram');
select hasnt_table('public', 'parcelas', 'Parcelas saíram');
select hasnt_table('public', 'comissoes', 'Comissões saíram');
select hasnt_table('public', 'sinistros', 'Sinistros saíram');
select hasnt_table('public', 'emails_processados', 'Leitura de e-mails saiu');
select hasnt_column('public', 'tarefas', 'oportunidade_id', 'Tarefa não liga mais a oportunidade');
select is((select count(*)::int from cron.job where jobname in ('bussola-faturas-fila', 'bussola-renovacoes-diaria',
            'bussola-financeiro-diaria', 'bussola-sinistros-diaria', 'bussola-comercial-diaria')), 0,
  'Rotinas das áreas removidas foram desligadas');

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000050b1', 'teste.bruno50@exemplo.com', '{"nome":"Bruno Cinquenta"}');
update public.perfis set papel = 'corretor', ativo = true where id = '00000000-0000-0000-0000-0000000050b1';
insert into public.clientes (id, tipo, nome, status) values
  ('10000000-0000-0000-0000-000000000050', 'pf', 'Cliente Cinquenta', 'ativo');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000050b1","role":"authenticated"}', true);

create function pg_temp.apolice(p_num text, p_inicio date, p_fim date) returns uuid language sql as $f$
  select public.salvar_apolice(null, jsonb_build_object(
    'cliente_id', '10000000-0000-0000-0000-000000000050',
    'seguradora_id', (select id from public.seguradoras order by nome limit 1),
    'ramo_id', (select id from public.ramos where nome = 'Auto'),
    'numero_apolice', p_num, 'tipo', 'individual',
    'inicio_vigencia', p_inicio::text, 'fim_vigencia', p_fim::text,
    'premio_liquido', 1000, 'qtd_parcelas', 1, 'percentual_comissao', 10, 'percentual_parceiro', 0),
    '[{"corretor_id":"00000000-0000-0000-0000-0000000050b1","percentual":100}]'::jsonb)
$f$;

-- Apólice antiga vencendo e a nova que a renova (ligada pela regra do Módulo 45b).
select pg_temp.apolice('5000001', current_date - 360, current_date + 5);
select pg_temp.apolice('5000002', current_date + 5, current_date + 370);

select is(public.valor_indicador('renovacoes', '00000000-0000-0000-0000-0000000050b1', current_date, current_date + 10),
  1.00::numeric, 'Meta de renovações conta a apólice ligada à anterior');
select is((select valor from public.ranking_producao(current_date - 400, current_date + 30)
            where chave = '00000000-0000-0000-0000-0000000050b1'), 2000.00::numeric,
  'Modo TV soma a produção do corretor');
select ok(public.painel_inicio() ?& array['tarefas_hoje', 'tarefas_atrasadas', 'compromissos'], 'Resumo do dia segue no ar');
select ok(not (public.painel_inicio() ?| array['renovacoes_30d', 'parcelas_atrasadas', 'comissao_mes']),
  'Resumo do dia sem renovações, parcelas e comissões');
select throws_ok($$ insert into public.metas (indicador, inicio, fim, valor_alvo) values ('comissao_prevista', current_date, current_date, 1) $$,
  '23514', null, 'Indicadores removidos não são aceitos');

select * from finish();
rollback;
