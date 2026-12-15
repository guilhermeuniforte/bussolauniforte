-- Módulo 40 (ajuste) — a comissão informada em e-mail anterior vale no cadastro da apólice.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(4);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000040b1', 'teste.bia40@exemplo.com', '{"nome":"Bia Quarenta"}');
update public.perfis set papel = 'corretor', ativo = true where id = '00000000-0000-0000-0000-0000000040b1';
insert into public.clientes (id, tipo, nome, corretor_responsavel_id) values
  ('10000000-0000-0000-0000-0000000040b0', 'pj', 'Cargas Teste 40B', '00000000-0000-0000-0000-0000000040b1');

set local role service_role;
select lives_ok($$ select public.email_registrar_comissao('00000000-0000-0000-0000-0000000040b1',
  '10000000-0000-0000-0000-0000000040b0', 17.5, 'EFETIVAÇÃO - CARGAS TESTE 40B') $$, 'Guarda a comissão citada no e-mail');
select public.email_registrar_comissao('00000000-0000-0000-0000-0000000040b1',
  '10000000-0000-0000-0000-0000000040b0', 17.5, 'RE: EFETIVAÇÃO');
select is((select count(*)::int from public.comissoes_informadas where cliente_id = '10000000-0000-0000-0000-0000000040b0'), 1,
  'O mesmo percentual no mesmo dia não repete');
select public.email_cadastrar_apolice('00000000-0000-0000-0000-0000000040b1', jsonb_build_object(
  'cliente_id', '10000000-0000-0000-0000-0000000040b0',
  'seguradora_id', (select id from public.seguradoras order by nome limit 1),
  'ramo_id', (select id from public.ramos where nome = 'RC-DC'),
  'numero_apolice', 'B40-99999', 'inicio', '2026-12-14', 'fim', '2027-12-14'));
select is((select percentual_comissao from public.apolices where numero_apolice = 'B40-99999'), 17.50::numeric(5,2),
  'Apólice usa a comissão informada no e-mail anterior');
select ok((select observacoes like '%Comissão informada em e-mail anterior%' from public.apolices where numero_apolice = 'B40-99999'),
  'A observação diz de onde veio a comissão');
reset role;

select * from finish();
rollback;
