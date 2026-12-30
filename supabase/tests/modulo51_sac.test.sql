-- Módulo 51 (D191) — dados do SacWeb: gravação por lote, sincronização com apólices e clientes,
-- comissão de gestor separada da de corretor e meta de comissão recebida.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
set local timezone = 'America/Sao_Paulo';

select plan(12);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000051b1', 'teste.bruno51@exemplo.com', '{"nome":"Bruno SAC"}');
update public.perfis set papel = 'corretor', ativo = true where id = '00000000-0000-0000-0000-0000000051b1';
insert into public.seguradoras (id, nome) values ('50000000-0000-0000-0000-000000000051', 'SEGTESTE')
on conflict do nothing;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000051b1","role":"authenticated"}', true);

select throws_ok($$ select public.sac_gravar('qualquer', '[]') $$, '22023', null, 'Tipo fora da lista é recusado');

-- Documento 429: apólice nova do Bruno (40%) com outro corretor sem usuário (20%).
select is(public.sac_gravar('documentos', jsonb_build_array(jsonb_build_object(
  'chave', 'documentos:t1:0', 'documento', '51510000000151', 'nome', 'CLIENTE SAC LTDA',
  'seguradora', 'SEGTESTE SEGUROS S/A', 'produto', 'RCT RODOVIARIO - RCTR-C', 'tipo', 'NOVO',
  'numero_apolice', 'A0000000051000001', 'inicio', current_date - 10, 'fim', current_date + 355,
  'premio_liquido', 1000, 'percentual_comissao', 25,
  'corretores', jsonb_build_array(
    jsonb_build_object('nome', 'BRUNO', 'percentual', 40, 'valor', 100, 'usuario_id', '00000000-0000-0000-0000-0000000051b1'),
    jsonb_build_object('nome', 'OUTRO', 'percentual', 20, 'valor', 50, 'usuario_id', null)),
  'usuarios', array['00000000-0000-0000-0000-0000000051b1']::uuid[]))), 1, 'Grava o documento');

-- Regravar a mesma chave atualiza (não duplica).
select public.sac_gravar('documentos', jsonb_build_array(jsonb_build_object(
  'chave', 'documentos:t1:0', 'documento', '51510000000151', 'nome', 'CLIENTE SAC LTDA',
  'seguradora', 'SEGTESTE SEGUROS S/A', 'produto', 'RCT RODOVIARIO - RCTR-C', 'tipo', 'NOVO',
  'numero_apolice', 'A0000000051000001', 'inicio', current_date - 10, 'fim', current_date + 355,
  'premio_liquido', 1200, 'percentual_comissao', 25,
  'corretores', jsonb_build_array(
    jsonb_build_object('nome', 'BRUNO', 'percentual', 40, 'valor', 120, 'usuario_id', '00000000-0000-0000-0000-0000000051b1'),
    jsonb_build_object('nome', 'OUTRO', 'percentual', 20, 'valor', 60, 'usuario_id', null)),
  'usuarios', array['00000000-0000-0000-0000-0000000051b1']::uuid[])));
select is((select count(*)::int from public.sac_documentos where chave = 'documentos:t1:0'), 1, 'Mesma chave não duplica');

-- Comissões: uma de corretor e uma de gestor.
select public.sac_gravar('comissoes', jsonb_build_array(jsonb_build_object(
  'chave', 'comissoes:t1:0', 'usuario_id', '00000000-0000-0000-0000-0000000051b1', 'codigo_sac', 'P1',
  'segurado', 'CLIENTE SAC LTDA', 'numero_apolice', '51000001', 'deposito', current_date, 'parcela', 1,
  'comissao_recebida', 300, 'percentual_repasse', 40, 'repasse_devido', 120, 'valor_liquido', 110)));
select public.sac_gravar('comissoes_gestor', jsonb_build_array(jsonb_build_object(
  'chave', 'comissoes_gestor:t1:0', 'usuario_id', '00000000-0000-0000-0000-0000000051b1', 'codigo_sac', 'E1',
  'segurado', 'CLIENTE SAC LTDA', 'numero_apolice', '51000001', 'deposito', current_date, 'parcela', 1,
  'comissao_recebida', 300, 'repasse_devido', 9, 'valor_liquido', 8)));

-- Sincroniza: cria cliente e apólice, divide 40% Bruno / 60% Uniforte, liga as comissões.
select ok((public.sac_sincronizar() ->> 'apolices_novas')::int >= 1, 'Sincronização cria a apólice nova');
select is((select count(*)::int from public.clientes where documento = '51510000000151'), 1, 'Cliente criado pelo CNPJ');
select results_eq(
  $$ select a.premio_liquido, a.percentual_comissao, a.percentual_parceiro, r.nome
       from public.apolices a join public.ramos r on r.id = a.ramo_id
      where seguranca.numero_sac(a.numero_apolice) = '51000001' $$,
  $$ values (1200.00::numeric, 25.00::numeric, 60.00::numeric, 'RCTR-C'::text) $$,
  'Apólice com prêmio, comissão, parte da Uniforte e ramo pelo produto');
select is((select ac.percentual from public.apolice_corretores ac join public.apolices a on a.id = ac.apolice_id
            where seguranca.numero_sac(a.numero_apolice) = '51000001'), 40.00::numeric, 'Bruno com 40%');
select ok((select apolice_id is not null from public.sac_comissoes where chave = 'comissoes:t1:0'), 'Comissão ligada à apólice');

-- Rodar de novo não cria outra apólice.
select public.sac_sincronizar();
select is((select count(*)::int from public.apolices where seguranca.numero_sac(numero_apolice) = '51000001'), 1,
  'Sincronizar de novo não duplica');

-- Meta de comissão recebida soma só as de corretor (a de gestor fica fora).
select is(public.valor_indicador('comissao_recebida', '00000000-0000-0000-0000-0000000051b1', current_date, current_date),
  110.00::numeric, 'Meta de comissão conta só as comissões de corretor');

-- Ninguém grava direto nas tabelas do SAC (só pelas funções).
select throws_ok($$ insert into public.sac_comissoes (chave, usuario_id) values ('x', '00000000-0000-0000-0000-0000000051b1') $$,
  '42501', null, 'Gravação direta é bloqueada pelo RLS');

reset role;
select set_config('request.jwt.claims', '', true);
set local role anon;
select throws_ok($$ select public.sac_gravar('comissoes', '[]') $$, '42501', null, 'Sem login não grava');

select * from finish();
rollback;
