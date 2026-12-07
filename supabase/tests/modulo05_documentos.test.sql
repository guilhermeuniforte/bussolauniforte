-- Módulo 5 — documentos: tipos editáveis só pelo admin, versões, arquivo repetido, lixeira,
-- busca por situação e políticas do bucket privado.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
-- Datas do teste no fuso do sistema (o CI roda em UTC; perto da meia-noite o dia muda).
set local timezone = 'America/Sao_Paulo';

select plan(18);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a5', 'teste.admin5@exemplo.com', '{"nome":"Admin Teste"}'),
  ('00000000-0000-0000-0000-0000000000b5', 'teste.corretor5@exemplo.com', '{"nome":"Corretor Teste"}'),
  ('00000000-0000-0000-0000-0000000000c5', 'teste.inativo5@exemplo.com', '{"nome":"Inativo"}');
update public.perfis set papel = 'admin', ativo = true where id = '00000000-0000-0000-0000-0000000000a5';
update public.perfis set papel = 'corretor', ativo = true where id = '00000000-0000-0000-0000-0000000000b5';
update public.perfis set papel = 'corretor', ativo = false where id = '00000000-0000-0000-0000-0000000000c5';

insert into public.clientes (id, tipo, nome) values ('10000000-0000-0000-0000-000000000005', 'pf', 'Cliente Documentos');

select is((select count(*)::int from public.tipos_documento), 20, 'Os 20 tipos de documento foram carregados');
select ok((select storage.buckets.public = false from storage.buckets where id = 'documentos'), 'O bucket de documentos é privado');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b5","role":"authenticated"}', true);

select throws_ok($$ insert into public.tipos_documento (nome) values ('Tipo do corretor') $$, '42501', null, 'Corretor não cria tipo de documento');

select is(
  public.registrar_documento('20000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000005',
    (select id from public.tipos_documento where nome = 'CNH'), 'CNH do cliente', current_date + 10,
    'clientes/10000000-0000-0000-0000-000000000005/20000000-0000-0000-0000-000000000005/v1.pdf', 'cnh.pdf', 1000,
    'application/pdf', repeat('a', 64), false),
  1, 'Corretor registra documento (versão 1)');

select is(
  public.registrar_documento('20000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000005',
    null, null, null,
    'clientes/10000000-0000-0000-0000-000000000005/20000000-0000-0000-0000-000000000005/v2.pdf', 'cnh-nova.pdf', 2000,
    'application/pdf', repeat('b', 64), true),
  2, 'Nova versão vira a versão 2 sem perder a 1');

select is((select count(*)::int from public.documento_versoes where documento_id = '20000000-0000-0000-0000-000000000005'), 2, 'As duas versões ficam guardadas');

select is((select nome from public.documento_por_hash(repeat('A', 64))), 'CNH do cliente', 'Arquivo repetido é detectado pelo conteúdo');

select is((select count(*)::int from public.buscar_documentos(null, null, 'vencendo')), 1, 'CNH vencendo aparece no filtro de vencimento');
select is((select tamanho from public.buscar_documentos('cnh')), 2000::bigint, 'A lista mostra a versão mais nova');

update public.documentos set excluido_em = now() where id = '20000000-0000-0000-0000-000000000005';
select is((select excluido_por from public.documentos where id = '20000000-0000-0000-0000-000000000005'),
  '00000000-0000-0000-0000-0000000000b5'::uuid, 'Lixeira registra quem excluiu');
select is((select count(*)::int from public.buscar_documentos(null, null, 'ativos')), 0, 'Documento na lixeira sai da lista de ativos');
select is((select count(*)::int from public.buscar_documentos(null, null, 'lixeira')), 1, 'E aparece na lixeira');

delete from public.documentos where id = '20000000-0000-0000-0000-000000000005';
select is((select count(*)::int from public.documentos where id = '20000000-0000-0000-0000-000000000005'), 1, 'Corretor não exclui de vez');

-- Bucket: só caminhos de cliente; usuário inativo não lê.
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner) values ('documentos', 'solto/arquivo.pdf', auth.uid()) $$,
  '42501', null, 'Arquivo fora da pasta de um cliente é recusado');
select lives_ok(
  $$ insert into storage.objects (bucket_id, name, owner) values
     ('documentos', 'clientes/10000000-0000-0000-0000-000000000005/20000000-0000-0000-0000-000000000005/v3.pdf', auth.uid()) $$,
  'Arquivo na pasta do cliente é aceito');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c5","role":"authenticated"}', true);
select is((select count(*)::int from storage.objects where bucket_id = 'documentos'), 0, 'Usuário inativo não vê arquivo nenhum');
select is((select count(*)::int from public.documentos), 0, 'Usuário inativo não vê documento nenhum');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a5","role":"authenticated"}', true);
select lives_ok($$ delete from public.documentos where id = '20000000-0000-0000-0000-000000000005' $$, 'Admin exclui de vez');

select * from finish();
rollback;
