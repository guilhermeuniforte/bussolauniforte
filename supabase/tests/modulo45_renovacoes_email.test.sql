-- Módulo 45 — Renovação acompanhada pelos e-mails: fecha com apólice nova sem número, o PDF preenche o
-- número; perguntas não fecham; "não vamos renovar" encerra; cartão mascarado.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
set local timezone = 'America/Sao_Paulo';

select plan(13);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000045b0', 'teste.bia45@exemplo.com', '{"nome":"Bia Quarenta e Cinco"}');
update public.perfis set papel = 'corretor', ativo = true where id = '00000000-0000-0000-0000-0000000045b0';
insert into public.seguradoras (id, nome) values
  ('50000000-0000-0000-0000-000000000045', 'FATOR TESTE 45'),
  ('50000000-0000-0000-0000-000000000046', 'PORTO TESTE 45');
insert into public.clientes (id, tipo, nome, documento) values
  ('10000000-0000-0000-0000-000000000045', 'pj', 'LOGISTICA QUARENTA E CINCO LTDA', '45000000000145'),
  ('10000000-0000-0000-0000-000000000046', 'pj', 'COMERCIO QUARENTA E SEIS LTDA', '46000000000146');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000045b0","role":"authenticated"}', true);
select public.salvar_apolice(null, jsonb_build_object(
  'cliente_id', '10000000-0000-0000-0000-000000000045', 'seguradora_id', '50000000-0000-0000-0000-000000000045',
  'ramo_id', (select id from public.ramos where nome = 'RCTR-C'), 'numero_apolice', '4500001', 'tipo', 'individual',
  'inicio_vigencia', current_date - 360, 'fim_vigencia', current_date + 5,
  'premio_liquido', 1000, 'qtd_parcelas', 1, 'percentual_comissao', 15, 'percentual_parceiro', 0),
  '[{"corretor_id":"00000000-0000-0000-0000-0000000045b0","percentual":100}]');
select public.salvar_apolice(null, jsonb_build_object(
  'cliente_id', '10000000-0000-0000-0000-000000000046', 'seguradora_id', '50000000-0000-0000-0000-000000000045',
  'ramo_id', (select id from public.ramos where nome = 'RCTR-C'), 'numero_apolice', '4600001', 'tipo', 'individual',
  'inicio_vigencia', current_date - 360, 'fim_vigencia', current_date + 5,
  'premio_liquido', 1000, 'qtd_parcelas', 1, 'percentual_comissao', 15, 'percentual_parceiro', 0),
  '[{"corretor_id":"00000000-0000-0000-0000-0000000045b0","percentual":100}]');
select public.criar_renovacao((select id from public.apolices where numero_apolice = '4500001'));
select public.criar_renovacao((select id from public.apolices where numero_apolice = '4600001'));
reset role;

-- Frases
select is(seguranca.decisao_renovacao('Alguma novidade quanto à autorização para emissão? Lembramos que a apólice está vencendo hoje.'),
  null, 'Pergunta não fecha a renovação');
select is(seguranca.decisao_renovacao('Seguem em anexo orçamentos para renovação. Favor conferir todos os dados.'),
  null, 'Orçamento não fecha a renovação');
select is(seguranca.decisao_renovacao('Os PDFs vieram do cliente e ele confirmou a tonelagem movimentada.'),
  null, '"Confirmou a tonelagem" não fecha');
select is(seguranca.decisao_renovacao('Bom dia!! Já renovamos com o segurado na opção de 3 milhões, mas estou aguardando-o assinar;') ->> 'decisao',
  'renovada', '"Já renovamos" fecha');
select is(seguranca.decisao_renovacao('Conforme autorizado, segue em anexo os documentos abaixo: Proposta transmitida') ->> 'decisao',
  'renovada', '"Conforme autorizado" fecha');
select is(seguranca.decisao_renovacao('Gentileza renovar junto a PORTO TESTE 45 em 10x sem juros;') ->> 'seguradora_id',
  '50000000-0000-0000-0000-000000000046', 'Pega a seguradora citada na frase');
select is(seguranca.decisao_renovacao('O cliente fechou com outra corretora.') ->> 'decisao', 'perdida', 'Outra corretora = perdida');
select is(seguranca.mascarar_cartao('Número: 4111 1111 1111 1234 VALIDADE: 07/32'),
  'Número: **** **** **** 1234 VALIDADE: 07/32', 'Cartão mascarado');

-- Fluxo: e-mail de renovação autorizada
select seguranca.andamento_registrar(jsonb_build_object(
  'tipo', 'renovacao', 'apolice_id', (select id from public.apolices where numero_apolice = '4500001'),
  'titulo', 'Renovação - LOGISTICA QUARENTA E CINCO', 'resumo', 'E-mail enviado: Renovação', 'mov_tipo', 'enviado',
  'trecho', 'Prezado, Renovação autorizada pelo cliente na opção C. Número: 4111 1111 1111 1234', 'origem', 'email'));
select is((select r.etapa from public.renovacoes r join public.apolices a on a.id = r.apolice_id where a.numero_apolice = '4500001'),
  'renovada', 'A renovação passa para renovada');
select results_eq($$ select n.numero_apolice, n.inicio_vigencia, n.percentual_comissao from public.apolices n
                      join public.apolices a on a.id = n.apolice_anterior_id where a.numero_apolice = '4500001' $$,
  $$ values (null::text, current_date + 5, 15.00::numeric) $$, 'Apólice nova sem número, começando no fim da anterior');
select is((select count(*)::int from public.andamento_movimentos where trecho like '%4111%'), 0, 'Cartão não fica no histórico');

-- PDF da apólice chega: preenche a mesma apólice
set local role service_role;
select public.email_cadastrar_apolice('00000000-0000-0000-0000-0000000045b0', jsonb_build_object(
  'cliente_id', '10000000-0000-0000-0000-000000000045', 'seguradora_id', '50000000-0000-0000-0000-000000000045',
  'ramo_id', (select id from public.ramos where nome = 'RCTR-C'), 'numero_apolice', '4500002',
  'inicio', current_date + 5, 'fim', current_date + 370, 'premio_liquido', 1200, 'assunto', 'Apólice'));
reset role;
select results_eq($$ select count(*)::int, max(n.numero_apolice) from public.apolices n
                      join public.apolices a on a.id = n.apolice_anterior_id where a.numero_apolice = '4500001' $$,
  $$ values (1, '4500002'::text) $$, 'O PDF preenche o número na apólice da renovação (sem duplicar)');

-- Não vai renovar
select seguranca.andamento_registrar(jsonb_build_object(
  'tipo', 'renovacao', 'apolice_id', (select id from public.apolices where numero_apolice = '4600001'),
  'titulo', 'Renovação - COMERCIO QUARENTA E SEIS', 'resumo', 'E-mail recebido: Renovação', 'mov_tipo', 'recebido',
  'trecho', 'Não vamos renovar este ano, vendemos o caminhão.', 'origem', 'email'));
select is((select r.etapa from public.renovacoes r join public.apolices a on a.id = r.apolice_id where a.numero_apolice = '4600001'),
  'nao_renovar', '"Não vamos renovar" encerra a renovação');

select * from finish();
rollback;
