-- Módulo 39 — Prospect e oportunidade pelos e-mails; apólice nova fecha a oportunidade.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(8);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000039a1', 'teste.ana39@exemplo.com', '{"nome":"Ana Trinta e Nove"}');
update public.perfis set papel = 'corretor', ativo = true where id = '00000000-0000-0000-0000-0000000039a1';

set local role service_role;
select isnt(public.email_criar_prospect('00000000-0000-0000-0000-0000000039a1',
  '{"documento":"11.444.777/0001-61","nome":"ZEPPELINX CARGAS LTDA","remetente":"teste.ana39@exemplo.com","assunto":"Cotação - ZEPPELINX"}'),
  null, 'Cadastra o prospect pelo CNPJ');
select is((select status from public.clientes where documento = '11444777000161'), 'prospect', 'Entra como prospect');
select is(public.email_criar_prospect('00000000-0000-0000-0000-0000000039a1',
  '{"documento":"11444777000161","nome":"OUTRO NOME"}'),
  (select id from public.clientes where documento = '11444777000161'), 'Mesmo CNPJ não duplica');

select isnt(public.email_oportunidade_prospect('00000000-0000-0000-0000-0000000039a1',
  (select id from public.clientes where documento = '11444777000161'), 'cotacao', 'teste.ana39@exemplo.com', 'Cotação - ZEPPELINX'),
  null, 'Abre a oportunidade de seguro novo');
select public.email_oportunidade_prospect('00000000-0000-0000-0000-0000000039a1',
  (select id from public.clientes where documento = '11444777000161'), 'negociacao', 'x@y.com', 'Efetivação');
select public.email_oportunidade_prospect('00000000-0000-0000-0000-0000000039a1',
  (select id from public.clientes where documento = '11444777000161'), 'cotacao', 'x@y.com', 'RE: Cotação');
select results_eq($$ select count(*)::int, max(etapa), max(corretor_id::text) from public.oportunidades o join public.clientes c on c.id = o.cliente_id where c.documento = '11444777000161' $$,
  $$ values (1, 'negociacao'::text, '00000000-0000-0000-0000-0000000039a1'::text) $$,
  'Uma oportunidade só; a etapa avança e não volta; corretor é quem mandou');

-- Renovação não fecha; apólice nova fecha e o cliente fica ativo.
insert into public.apolices (id, cliente_id, seguradora_id, ramo_id, numero_apolice, tipo, inicio_vigencia, fim_vigencia,
                             percentual_comissao, apolice_anterior_id)
values ('20000000-0000-0000-0000-000000000039', (select id from public.clientes where documento = '11444777000161'),
        (select id from public.seguradoras order by nome limit 1), (select id from public.ramos where nome = 'RCTR-C'),
        'T39-1', 'aberta_averbavel', current_date, current_date + 365, 20, null);
select is((select etapa from public.oportunidades o join public.clientes c on c.id = o.cliente_id where c.documento = '11444777000161'),
  'ganha', 'Apólice nova cadastrada: a oportunidade vira ganha');
select is((select status from public.clientes where documento = '11444777000161'), 'ativo', 'Com a apólice, o prospect vira cliente ativo');
select is(public.email_oportunidade_prospect('00000000-0000-0000-0000-0000000039a1',
  (select id from public.clientes where documento = '11444777000161'), 'cotacao', 'x@y.com', 'Nova cotação'),
  null, 'Cliente ativo não ganha oportunidade automática');
reset role;

select * from finish();
rollback;
