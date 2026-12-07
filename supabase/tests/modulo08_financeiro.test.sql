-- Módulo 8 — financeiro: parcelas, comissão à vista/parcelada, rateio, recebimento, estorno,
-- averbação (fatura), endosso de restituição, conferência de extrato, rotina de atraso e RLS.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
-- Datas do teste no fuso do sistema (o CI roda em UTC; perto da meia-noite o dia muda).
set local timezone = 'America/Sao_Paulo';

select plan(24);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a8', 'teste.admin8@exemplo.com', '{"nome":"Admin Oito"}'),
  ('00000000-0000-0000-0000-0000000000b8', 'teste.bruno8@exemplo.com', '{"nome":"Bruno Oito"}'),
  ('00000000-0000-0000-0000-0000000000c8', 'teste.carla8@exemplo.com', '{"nome":"Carla Oito"}');
update public.perfis set papel = 'admin', ativo = true where id = '00000000-0000-0000-0000-0000000000a8';
update public.perfis set papel = 'corretor', ativo = true where id in ('00000000-0000-0000-0000-0000000000b8', '00000000-0000-0000-0000-0000000000c8');
insert into public.clientes (id, tipo, nome) values ('10000000-0000-0000-0000-000000000008', 'pj', 'Cliente Financeiro');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b8","role":"authenticated"}', true);

-- Apólice de R$ 1.000 + IOF 7,38%, 4 parcelas, comissão 20%, Uniforte 40%, Bruno 50% e Carla 10%.
select public.salvar_apolice(null, jsonb_build_object(
  'cliente_id', '10000000-0000-0000-0000-000000000008',
  'seguradora_id', (select id from public.seguradoras order by nome limit 1),
  'ramo_id', (select id from public.ramos where nome ilike 'auto'),
  'numero_apolice', 'F8-1', 'tipo', 'individual',
  'inicio_vigencia', current_date - 100, 'fim_vigencia', current_date + 265,
  'premio_liquido', 1000, 'percentual_iof', 7.38, 'iof', 73.8, 'qtd_parcelas', 4,
  'percentual_comissao', 20, 'percentual_parceiro', 40),
  '[{"corretor_id":"00000000-0000-0000-0000-0000000000b8","percentual":50},{"corretor_id":"00000000-0000-0000-0000-0000000000c8","percentual":10}]');

select results_eq(
  $$ select count(*)::int, sum(valor) from public.parcelas p join public.apolices a on a.id = p.apolice_id where a.numero_apolice = 'F8-1' $$,
  $$ values (4, 1073.80::numeric) $$,
  'Quatro parcelas que somam o prêmio total');
select results_eq(
  $$ select valor_bruto, valor_parceiro, valor_corretora from public.comissoes k join public.apolices a on a.id = k.apolice_id where a.numero_apolice = 'F8-1' $$,
  $$ values (200.00::numeric, 80.00::numeric, 120.00::numeric) $$,
  'Comissão à vista: 20% do líquido, 40% Uniforte, 60% corretora (sem IOF)');
select results_eq(
  $$ select p.nome, cc.valor from public.comissao_corretores cc join public.perfis p on p.id = cc.corretor_id
      join public.comissoes k on k.id = cc.comissao_id join public.apolices a on a.id = k.apolice_id
     where a.numero_apolice = 'F8-1' order by p.nome $$,
  $$ values ('Bruno Oito'::text, 100.00::numeric), ('Carla Oito', 20.00) $$,
  'Rateio entre os corretores pela divisão da apólice');

update public.apolices set comissao_pagamento = 'parcelada' where numero_apolice = 'F8-1';
select results_eq(
  $$ select count(*)::int, sum(valor_bruto) from public.comissoes k join public.apolices a on a.id = k.apolice_id
      where a.numero_apolice = 'F8-1' and k.status <> 'cancelada' $$,
  $$ values (4, 200.00::numeric) $$,
  'Comissão parcelada: uma por parcela, mesmo total');

update public.parcelas set status = 'paga' where numero = 1 and apolice_id = (select id from public.apolices where numero_apolice = 'F8-1');
select results_eq(
  $$ select status, data_pagamento from public.parcelas where numero = 1 and apolice_id = (select id from public.apolices where numero_apolice = 'F8-1') $$,
  $$ values ('paga'::text, current_date) $$,
  'Dar baixa grava a data do pagamento');
select throws_ok(
  $$ select public.regerar_parcelas((select id from public.apolices where numero_apolice = 'F8-1')) $$,
  '23514', null, 'Com parcela paga, não regera tudo de novo');
select is(
  (select count(*)::int from public.parcelas where status = 'atrasada' and apolice_id = (select id from public.apolices where numero_apolice = 'F8-1')),
  3, 'Parcelas vencidas e não pagas ficam atrasadas');

update public.comissoes set valor_recebido = 30
 where numero = 1 and tipo = 'comissao' and apolice_id = (select id from public.apolices where numero_apolice = 'F8-1');
update public.comissoes set valor_recebido = 25
 where numero = 2 and tipo = 'comissao' and apolice_id = (select id from public.apolices where numero_apolice = 'F8-1');
select results_eq(
  $$ select numero, status, diferenca from public.comissoes where tipo = 'comissao' and numero in (1, 2)
      and apolice_id = (select id from public.apolices where numero_apolice = 'F8-1') order by numero $$,
  $$ values (1, 'recebida'::text, 0.00::numeric), (2, 'divergente', -5.00) $$,
  'Recebido igual ao esperado = recebida; diferente = divergente');

select is(
  (public.calcular_estorno((select id from public.apolices where numero_apolice = 'F8-1'), 'pro_rata', current_date) ->> 'estorno_bruto')::numeric,
  145.21, 'Estorno pelos dias que faltavam: 200 × 265/365');
select results_eq(
  $$ select (j ->> 'estorno_bruto')::numeric, (j ->> 'comissoes_canceladas')::numeric
       from (select public.calcular_estorno((select id from public.apolices where numero_apolice = 'F8-1'), 'parcelas_nao_pagas', current_date) j) x $$,
  $$ values (50.00::numeric, 100.00::numeric) $$,
  'Parcelas não pagas (parcelada): estorna o que já veio e cancela o que ainda não veio');
select is(
  (public.calcular_estorno((select id from public.apolices where numero_apolice = 'F8-1'), 'valor', current_date, 77.5) ->> 'estorno_bruto')::numeric,
  77.50, 'Estorno por valor informado');

select public.registrar_estorno((select id from public.apolices where numero_apolice = 'F8-1'), 'parcelas_nao_pagas', current_date);
select results_eq(
  $$ select tipo, status, count(*)::int, sum(valor_bruto) from public.comissoes
      where apolice_id = (select id from public.apolices where numero_apolice = 'F8-1') group by tipo, status order by tipo, status $$,
  $$ values ('comissao'::text, 'cancelada'::text, 2, 100.00::numeric), ('comissao', 'divergente', 1, 50.00), ('comissao', 'recebida', 1, 50.00),
            ('estorno', 'prevista', 1, -50.00) $$,
  'Registrar o estorno cria o lançamento negativo e cancela as previstas');
select is(
  (select count(*)::int from public.parcelas where status = 'cancelada' and apolice_id = (select id from public.apolices where numero_apolice = 'F8-1')),
  3, 'E cancela as parcelas não pagas');

-- Conferência: modelo + arquivo com o estorno (−30 = parte da corretora) e uma apólice desconhecida.
insert into public.modelos_importacao (id, nome, origem, mapeamento)
values ('70000000-0000-0000-0000-000000000008', 'Mapa Uniforte teste', 'uniforte', '{"apolice":"Apólice","valor":"Comissão"}');
select lives_ok(
  $$ select public.importar_comissoes('70000000-0000-0000-0000-000000000008', 'mapa.xlsx',
       '[{"linha":2,"apolice":"f8.1","valor":-30,"data":"2026-12-01"},{"linha":3,"apolice":"999-X","valor":15}]'::jsonb) $$,
  'Importa o arquivo');
select results_eq(
  $$ select casadas, pendentes from public.importacoes_comissao where arquivo_nome = 'mapa.xlsx' $$,
  $$ values (1, 1) $$,
  'Casa pelo número da apólice (mesmo com outra pontuação) e deixa o resto para revisão');
select is(
  (select status from public.comissoes where tipo = 'estorno' and apolice_id = (select id from public.apolices where numero_apolice = 'F8-1')),
  'recebida', 'O estorno do extrato baixa o lançamento');
select is(
  public.resolver_linha((select id from public.importacao_linhas where numero_apolice = '999-X'), 'ignorar'),
  'ignorada', 'Linha sem apólice pode ser ignorada');
select lives_ok(
  $$ select public.desfazer_importacao((select id from public.importacoes_comissao where arquivo_nome = 'mapa.xlsx')) $$,
  'Desfaz a importação');
select is(
  (select status from public.comissoes where tipo = 'estorno' and apolice_id = (select id from public.apolices where numero_apolice = 'F8-1')),
  'prevista', 'Desfazer devolve a comissão para prevista');

-- Averbação (fatura mensal): vira parcela e comissão sobre o líquido.
select public.salvar_apolice(null, jsonb_build_object(
  'cliente_id', '10000000-0000-0000-0000-000000000008',
  'seguradora_id', (select id from public.seguradoras order by nome limit 1),
  'ramo_id', (select id from public.ramos where nome ilike 'rctr-c'),
  'numero_apolice', 'F8-2', 'tipo', 'aberta_averbavel',
  'inicio_vigencia', current_date - 30, 'fim_vigencia', current_date + 335,
  'premio_liquido', 0, 'percentual_comissao', 20, 'percentual_parceiro', 40),
  '[{"corretor_id":"00000000-0000-0000-0000-0000000000b8","percentual":60}]');
insert into public.averbacoes (apolice_id, competencia, premio_liquido, iof, percentual_comissao, vencimento)
values ((select id from public.apolices where numero_apolice = 'F8-2'), '2026-11-01', 100, 7.38, 20, current_date + 5);
select results_eq(
  $$ select p.valor, k.valor_bruto from public.parcelas p join public.comissoes k on k.averbacao_id = p.averbacao_id
      where p.apolice_id = (select id from public.apolices where numero_apolice = 'F8-2') $$,
  $$ values (107.38::numeric, 20.00::numeric) $$,
  'Fatura da averbação: boleto com IOF e comissão sem IOF');
update public.parcelas set status = 'paga' where apolice_id = (select id from public.apolices where numero_apolice = 'F8-2');
select is((select status from public.averbacoes where apolice_id = (select id from public.apolices where numero_apolice = 'F8-2')),
  'paga', 'Boleto pago marca a averbação como paga');

-- Rotina de atraso: avisa os corretores uma vez só.
reset role;
select set_config('request.jwt.claims', '', true);
select public.salvar_apolice(null, jsonb_build_object(
  'cliente_id', '10000000-0000-0000-0000-000000000008',
  'seguradora_id', (select id from public.seguradoras order by nome limit 1),
  'ramo_id', (select id from public.ramos where nome ilike 'auto'),
  'numero_apolice', 'F8-3', 'tipo', 'individual',
  'inicio_vigencia', current_date - 5, 'fim_vigencia', current_date + 360,
  'premio_liquido', 500, 'percentual_comissao', 15, 'percentual_parceiro', 40),
  '[{"corretor_id":"00000000-0000-0000-0000-0000000000c8","percentual":60}]');
select public.rotina_financeiro();
select public.rotina_financeiro();
select is(
  (select count(*)::int from public.notificacoes where usuario_id = '00000000-0000-0000-0000-0000000000c8' and tipo = 'parcela'
      and mensagem like '%venceu em ' || to_char(current_date - 5, 'DD/MM/YYYY') || '%'),
  1, 'Parcela em atraso avisa o corretor uma vez só');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c8","role":"authenticated"}', true);
select throws_ok(
  $$ insert into public.comissao_corretores (comissao_id, corretor_id, percentual, valor)
     values ((select id from public.comissoes limit 1), '00000000-0000-0000-0000-0000000000c8', 100, 1) $$,
  '42501', null, 'Rateio só muda pelo sistema');
select ok(
  (select count(*) from public.extrato_corretor(null, '00000000-0000-0000-0000-0000000000b8')) >= 3,
  'Extrato do corretor mostra as comissões dele (todos podem consultar)');

select * from finish();
rollback;
