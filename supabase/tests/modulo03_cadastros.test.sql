-- Módulo 3 — cadastros base: carga inicial, RLS (corretor lê, só admin edita) e regra de comissão.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
-- Datas do teste no fuso do sistema (o CI roda em UTC; perto da meia-noite o dia muda).
set local timezone = 'America/Sao_Paulo';

select plan(25);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'guilherme@uniforteseguros.com.br', '{"nome":"Guilherme"}'),
  ('00000000-0000-0000-0000-00000000000b', 'marco.tulio@uniforteseguros.com.br', '{"nome":"Marco Túlio"}');

-- ---------------------------------------------------------------------------
-- Carga inicial
-- ---------------------------------------------------------------------------
select is((select count(*)::int from public.seguradoras), 76, 'As 76 seguradoras foram carregadas');
select is((select count(*)::int from public.ramos), 23, 'Os 23 ramos foram carregados');
select ok(exists (select 1 from public.parceiros where nome = 'Uniforte Seguros'), 'A Uniforte é o primeiro parceiro');

-- ---------------------------------------------------------------------------
-- Corretor: consulta, mas não edita
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);

select is((select count(*)::int from public.seguradoras), 76, 'Corretor consulta as seguradoras');
select throws_ok(
  $$ insert into public.seguradoras (nome) values ('Nova Seguradora') $$,
  '42501', null, 'Corretor não cadastra seguradora');
update public.ramos set nome = 'Alterado' where nome = 'Auto';
select throws_ok(
  $$ insert into public.regras_comissao (percentual_comissao) values (20) $$,
  '42501', null, 'Corretor não cria regra de comissão');
select throws_ok(
  $$ select public.salvar_produto(null, (select id from public.seguradoras where nome ilike 'allianz%'), 'Teste', true, null,
       array[(select id from public.ramos where nome = 'RCTR-C')]) $$,
  '42501', null, 'Corretor não cadastra produto');

reset role;
select set_config('request.jwt.claims', '', true);
select ok(exists (select 1 from public.ramos where nome = 'Auto'), 'Corretor não altera ramo');

-- ---------------------------------------------------------------------------
-- Admin: cadastra regras; a mais específica vence, campo a campo
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

select is(
  (select percentual_comissao from public.regra_comissao_aplicavel(
    (select id from public.seguradoras where nome = 'PORTO SEGURO'), (select id from public.ramos where nome = 'Auto'))),
  null, 'Sem regras, a comissão fica em branco');

select lives_ok($$
  insert into public.regras_comissao (seguradora_id, ramo_id, percentual_comissao, percentual_parceiro) values
    (null, null, 20, 30),
    (null, (select id from public.ramos where nome = 'Auto'), 25, null),
    ((select id from public.seguradoras where nome = 'PORTO SEGURO'), (select id from public.ramos where nome = 'Auto'), null, 40)
$$, 'Admin cadastra regra geral, por ramo e por seguradora + ramo');

select results_eq(
  $$ select percentual_comissao, percentual_parceiro, percentual_corretores from public.regra_comissao_aplicavel(
       (select id from public.seguradoras where nome = 'PORTO SEGURO'), (select id from public.ramos where nome = 'Auto')) $$,
  $$ values (25.00::numeric, 40.00::numeric, 60.00::numeric) $$,
  'Porto + Auto: comissão do ramo (25%) e divisão da regra Porto + Auto (40% Uniforte, 60% corretores)');

select results_eq(
  $$ select percentual_comissao, percentual_parceiro, percentual_corretores from public.regra_comissao_aplicavel(
       (select id from public.seguradoras where nome ilike 'allianz%'), (select id from public.ramos where nome = 'Auto')) $$,
  $$ values (25.00::numeric, 30.00::numeric, 70.00::numeric) $$,
  'Allianz + Auto: comissão do ramo e divisão do padrão geral');

select results_eq(
  $$ select percentual_comissao, percentual_parceiro from public.regra_comissao_aplicavel(
       (select id from public.seguradoras where nome ilike 'allianz%'), (select id from public.ramos where nome = 'Residencial')) $$,
  $$ values (20.00::numeric, 30.00::numeric) $$,
  'Allianz + Residencial: tudo do padrão geral');

select is(
  (select parceiro_id from public.regra_comissao_aplicavel(null, null)),
  (select id from public.parceiros where nome = 'Uniforte Seguros'),
  'O parceiro padrão é a Uniforte');

select throws_ok(
  $$ insert into public.regras_comissao (ramo_id, percentual_comissao) values ((select id from public.ramos where nome = 'Auto'), 22) $$,
  '23505', null, 'Não aceita duas regras para a mesma combinação');

select throws_ok(
  $$ insert into public.regras_comissao (ramo_id, percentual_comissao) values ((select id from public.ramos where nome = 'Frota'), 120) $$,
  '23514', null, 'Percentual acima de 100% é recusado');

-- ---------------------------------------------------------------------------
-- Produto com vários ramos e regra por produto
-- ---------------------------------------------------------------------------
select lives_ok($$
  select public.salvar_produto(null, (select id from public.seguradoras where nome ilike 'allianz%'), 'Pequeno Transportador', true, null,
    array[(select id from public.ramos where nome = 'RCTR-C'), (select id from public.ramos where nome = 'RC-DC')])
$$, 'Admin cadastra produto com dois ramos');

select is(
  (select count(*)::int from public.produto_ramos pr join public.produtos p on p.id = pr.produto_id where p.nome = 'Pequeno Transportador'),
  2, 'O produto ficou com os dois ramos');

select throws_ok(
  $$ select public.salvar_produto(null, (select id from public.seguradoras where nome ilike 'allianz%'), 'Sem ramo', true, null, array[]::uuid[]) $$,
  '23514', null, 'Produto sem ramo é recusado');

select lives_ok($$
  insert into public.regras_comissao (produto_id, seguradora_id, ramo_id, percentual_comissao) values
    (null, (select id from public.seguradoras where nome ilike 'allianz%'), (select id from public.ramos where nome = 'RCTR-C'), 15),
    ((select id from public.produtos where nome = 'Pequeno Transportador'), null, null, 18),
    ((select id from public.produtos where nome = 'Pequeno Transportador'), null, (select id from public.ramos where nome = 'RC-DC'), 22)
$$, 'Admin cadastra regras por seguradora + ramo, por produto e por produto + ramo');

select is(
  (select seguradora_id from public.regras_comissao where produto_id is not null and ramo_id is null),
  (select id from public.seguradoras where nome ilike 'allianz%'), 'A regra do produto herda a seguradora do produto');

select results_eq(
  $$ select percentual_comissao, percentual_parceiro from public.regra_comissao_aplicavel(
       (select id from public.seguradoras where nome ilike 'allianz%'), (select id from public.ramos where nome = 'RCTR-C'),
       (select id from public.produtos where nome = 'Pequeno Transportador')) $$,
  $$ values (18.00::numeric, 30.00::numeric) $$,
  'Produto vence seguradora + ramo (18% em vez de 15%); parte da Uniforte do geral');

select is(
  (select percentual_comissao from public.regra_comissao_aplicavel(
     (select id from public.seguradoras where nome ilike 'allianz%'), (select id from public.ramos where nome = 'RC-DC'),
     (select id from public.produtos where nome = 'Pequeno Transportador'))),
  22.00::numeric, 'Produto + ramo vence só o produto');

select throws_ok(
  $$ insert into public.regras_comissao (produto_id, ramo_id, percentual_comissao) values
       ((select id from public.produtos where nome = 'Pequeno Transportador'), (select id from public.ramos where nome = 'Auto'), 10) $$,
  '23514', null, 'Ramo fora do produto é recusado');

reset role;
select set_config('request.jwt.claims', '', true);
select ok(
  (select count(*) from public.auditoria where tabela = 'regras_comissao' and acao = 'insert') = 6,
  'As regras cadastradas ficam na auditoria');

select * from finish();
rollback;
