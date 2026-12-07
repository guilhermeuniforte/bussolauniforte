-- Módulo 1 — testes de permissões (RLS), perfis e auditoria.
-- Rodar com: supabase test db   (o CI faz isso num Supabase local)
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
-- Datas do teste no fuso do sistema (o CI roda em UTC; perto da meia-noite o dia muda).
set local timezone = 'America/Sao_Paulo';

select plan(24);

-- ---------------------------------------------------------------------------
-- Preparação: três usuários (o trigger cria os perfis)
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'guilherme@uniforteseguros.com.br', '{"nome":"Guilherme"}'),
  ('00000000-0000-0000-0000-00000000000b', 'marco.tulio@uniforteseguros.com.br', '{"nome":"Marco Túlio"}'),
  ('00000000-0000-0000-0000-00000000000c', 'francisco@uniforteseguros.com.br', '{"nome":"Francisco"}');

insert into public.backups_execucoes (origem, status, iniciado_em, concluido_em)
values ('maquina_local', 'sucesso', now() - interval '10 minutes', now());


-- ---------------------------------------------------------------------------
-- Criação de perfis
-- ---------------------------------------------------------------------------
select is(
  (select papel::text from public.perfis where id = '00000000-0000-0000-0000-00000000000a'),
  'admin', 'O e-mail do Guilherme entra como admin');
select is(
  (select papel::text from public.perfis where id = '00000000-0000-0000-0000-00000000000b'),
  'corretor', 'Os demais entram como corretor');
select is(
  (select nome from public.perfis where id = '00000000-0000-0000-0000-00000000000b'),
  'Marco Túlio', 'O nome do convite vai para o perfil');

-- ---------------------------------------------------------------------------
-- Corretor ativo (Marco Túlio)
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);

select is((select count(*) from public.perfis)::int, 3, 'Corretor ativo vê todos os perfis (todos veem tudo)');
select ok(seguranca.pode_ver_cliente(gen_random_uuid()), 'Corretor ativo pode ver qualquer cliente');
select ok(seguranca.pode_editar_cliente(gen_random_uuid()), 'Corretor ativo pode editar qualquer cliente');
select ok(not seguranca.eh_admin(), 'Corretor não é admin');

select throws_like(
  $$ update public.perfis set papel = 'admin' where id = '00000000-0000-0000-0000-00000000000b' $$,
  '%administrador%', 'Corretor não consegue se tornar admin');

select lives_ok(
  $$ update public.perfis set nome = 'Marco Túlio Silva' where id = '00000000-0000-0000-0000-00000000000b' $$,
  'Corretor edita o próprio nome');

update public.perfis set nome = 'Invasor' where id = '00000000-0000-0000-0000-00000000000c';
select is((select count(*) from public.auditoria)::int, 0, 'Corretor não lê a auditoria');
select is((select count(*) from public.backups_execucoes)::int, 0, 'Corretor não vê o registro de backups');

select throws_ok(
  $$ update public.auditoria set acao = 'login' $$,
  '42501', null, 'Ninguém pela API altera a auditoria');

select lives_ok($$ select public.registrar_acesso('login') $$, 'Usuário ativo registra o próprio login');
select throws_like(
  $$ select public.registrar_acesso('delete') $$,
  '%inválida%', 'registrar_acesso só aceita login, logout e visualização sensível');

reset role;
select set_config('request.jwt.claims', '', true);
select is(
  (select nome from public.perfis where id = '00000000-0000-0000-0000-00000000000c'),
  'Francisco', 'Corretor não edita o perfil de outra pessoa');

-- ---------------------------------------------------------------------------
-- Admin (Guilherme)
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

select ok((select count(*) from public.auditoria) > 0, 'Admin lê a auditoria');
select is((select count(*) from public.backups_execucoes)::int, 1, 'Admin vê o registro de backups');
select lives_ok(
  $$ update public.perfis set ativo = false where id = '00000000-0000-0000-0000-00000000000c' $$,
  'Admin desativa um corretor');
select throws_like(
  $$ update public.perfis set ativo = false where id = '00000000-0000-0000-0000-00000000000a' $$,
  '%a si mesmo%', 'Admin não consegue se desativar');

-- ---------------------------------------------------------------------------
-- Usuário desativado (Francisco)
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);

select is((select count(*) from public.perfis)::int, 1, 'Desativado só enxerga o próprio perfil');
select ok(not seguranca.pode_ver_cliente(gen_random_uuid()), 'Desativado não vê nenhum cliente');
select throws_like($$ select public.registrar_acesso('login') $$, '%inativo%', 'Desativado não registra acesso');

-- ---------------------------------------------------------------------------
-- Auditoria: privados sem conteúdo e somente inserção
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '', true);

create table public.teste_agenda (id uuid primary key default gen_random_uuid(), categoria text, titulo text);
create trigger teste_agenda_auditoria after insert on public.teste_agenda
  for each row execute function seguranca.registrar_auditoria();
insert into public.teste_agenda (categoria, titulo) values ('pessoal', 'Consulta médica');

select is(
  (select dados_depois from public.auditoria where tabela = 'teste_agenda' order by id desc limit 1),
  null, 'Evento pessoal entra na auditoria sem conteúdo');

select throws_like(
  $$ delete from public.auditoria $$,
  '%não pode ser alterada%', 'A auditoria não pode ser apagada nem pelo dono do banco');

select * from finish();
rollback;
