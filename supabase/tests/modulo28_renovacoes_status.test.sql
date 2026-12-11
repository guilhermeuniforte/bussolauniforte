-- Módulo 28 — Cliente ativo/inativo automático e renovações dos próximos 90 dias com etapa pelos e-mails.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(9);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000028a1', 'teste.ana28@exemplo.com', '{"nome":"Ana Vinte e Oito"}');
update public.perfis set papel = 'corretor', ativo = true where id = '00000000-0000-0000-0000-0000000028a1';

insert into public.clientes (id, tipo, nome, status) values
  ('10000000-0000-0000-0000-0000000028b1', 'pj', 'Cliente Vencido 28', 'ativo'),
  ('10000000-0000-0000-0000-0000000028b2', 'pf', 'Prospect 28', 'prospect'),
  ('10000000-0000-0000-0000-0000000028b3', 'pj', 'Cliente Consorcio 28', 'ativo');
insert into public.apolices (id, cliente_id, seguradora_id, ramo_id, numero_apolice, inicio_vigencia, fim_vigencia) values
  ('20000000-0000-0000-0000-0000000028c1', '10000000-0000-0000-0000-0000000028b1',
   (select id from public.seguradoras order by nome limit 1), (select id from public.ramos order by nome limit 1),
   '28.00.0001', current_date - 425, current_date - 60);
select public.rotina_status_clientes();
select results_eq(
  $$ select nome, status from public.clientes where nome like '% 28' order by nome $$,
  $$ values ('Cliente Consorcio 28'::text, 'inativo'::text), ('Cliente Vencido 28', 'inativo'), ('Prospect 28', 'prospect') $$,
  'Sem apólice vigente nem operação: inativo (prospect continua prospect)');

insert into public.apolices (id, cliente_id, seguradora_id, ramo_id, numero_apolice, inicio_vigencia, fim_vigencia) values
  ('20000000-0000-0000-0000-0000000028c2', '10000000-0000-0000-0000-0000000028b1',
   (select id from public.seguradoras order by nome limit 1), (select id from public.ramos order by nome limit 1),
   '28.00.0002', current_date - 355, current_date + 10);
select is((select status from public.clientes where id = '10000000-0000-0000-0000-0000000028b1'), 'ativo',
  'Cadastrou apólice vigente: fica ativo na hora');
update public.apolices set cancelada_em = current_date where id = '20000000-0000-0000-0000-0000000028c2';
select is((select status from public.clientes where id = '10000000-0000-0000-0000-0000000028b1'), 'inativo',
  'Cancelou a única apólice: volta a inativo');
update public.apolices set cancelada_em = null where id = '20000000-0000-0000-0000-0000000028c2';

insert into public.instituicoes_financeiras (id, nome, tipo) values ('20000000-0000-0000-0000-0000000028f1', 'Administradora 28', 'administradora_consorcio');
insert into public.produtos_financeiros (id, instituicao_id, nome, modalidade, bem, base_comissao, percentual_comissao, meses_comissao)
values ('21000000-0000-0000-0000-0000000028f1', '20000000-0000-0000-0000-0000000028f1', 'Consórcio 28', 'consorcio', 'imovel', 'carta', 3, 3);
insert into public.operacoes_financeiras (cliente_id, produto_id, etapa, base_comissao)
values ('10000000-0000-0000-0000-0000000028b3', '21000000-0000-0000-0000-0000000028f1', 'contratada', 'carta');
select is((select status from public.clientes where id = '10000000-0000-0000-0000-0000000028b3'), 'ativo',
  'Consórcio/crédito cadastrado deixa o cliente ativo');

select public.rotina_status_clientes();
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000028a1","role":"authenticated"}', true);
select results_eq(
  $$ select numero_apolice, dias, etapa from public.renovacoes_proximas(90) where cliente_nome like '% 28' $$,
  $$ values ('28.00.0002'::text, 10, 'a_iniciar'::text) $$,
  'Lista de 90 dias traz a apólice, os dias que faltam e a etapa (vencida há 60 dias não entra)');
select ok((select renovacao_id is not null from public.renovacoes_proximas(90) where numero_apolice = '28.00.0002'),
  'A renovação foi criada sozinha');
reset role;

insert into public.emails_processados (usuario_id, id_externo, recebido_em, remetente, assunto, categoria, apolice_id, situacao, resumo)
values ('00000000-0000-0000-0000-0000000028a1', 'r28', now(), 'renovacao@seguradora.com.br', 'Renovação apólice 28.00.0002',
        'renovacao', '20000000-0000-0000-0000-0000000028c2', 'feito', 'Renovação.');
select is((select etapa from public.renovacoes where apolice_id = '20000000-0000-0000-0000-0000000028c2'), 'em_cotacao',
  'E-mail de renovação recebido: Em cotação');
set local role service_role;
select public.andamento_registrar_enviado('00000000-0000-0000-0000-0000000028a1',
  '{"categoria":"renovacao","destinatarios":["cliente@x.com.br"],"apolices":["28000002"],"quando":"2026-12-10T10:00:00-03:00","assunto":"Proposta de renovação","id_externo":"s28"}');
reset role;
select is((select etapa from public.renovacoes where apolice_id = '20000000-0000-0000-0000-0000000028c2'), 'proposta_enviada',
  'E-mail enviado com a proposta: Proposta enviada');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000028a1","role":"authenticated"}', true);
select public.renovacao_anotar('20000000-0000-0000-0000-0000000028c2', 'Cliente pediu desconto.');
select is((select movimentos::int from public.renovacoes_proximas(90) where numero_apolice = '28.00.0002'), 3,
  'Histórico da renovação: dois e-mails e a anotação');
reset role;

select * from finish();
rollback;
