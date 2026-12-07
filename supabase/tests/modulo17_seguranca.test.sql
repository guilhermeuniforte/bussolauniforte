-- Módulo 17 — invariantes de segurança (rodam a cada mudança, no CI):
-- toda tabela com RLS e políticas, nenhuma função aberta para anônimos, funções privilegiadas com
-- search_path fixo, bucket de documentos privado e a auditoria imutável com retenção (LGPD).
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(8);

select is(
  (select string_agg(n.nspname || '.' || c.relname, ', ' order by c.relname)
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where c.relkind = 'r' and n.nspname in ('public', 'seguranca') and not c.relrowsecurity),
  null, 'Toda tabela tem RLS ativado');

-- Sem políticas de propósito: só as rotinas do sistema acessam.
select is(
  (select string_agg(n.nspname || '.' || c.relname, ', ' order by c.relname)
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where c.relkind = 'r' and n.nspname in ('public', 'seguranca')
      and not exists (select 1 from pg_policies p where p.schemaname = n.nspname and p.tablename = c.relname)
      and (n.nspname || '.' || c.relname) not in ('public.outlook_exclusoes', 'seguranca.admins_iniciais')),
  null, 'Toda tabela tem políticas escritas (fora as de uso exclusivo do sistema)');

select is(
  (select string_agg(n.nspname || '.' || p.proname, ', ' order by p.proname)
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'seguranca') and p.prokind = 'f'
      and has_function_privilege('anon', p.oid, 'execute')
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')),
  null, 'Nenhuma função do sistema pode ser chamada sem login');

select is(
  (select string_agg(n.nspname || '.' || p.proname, ', ' order by p.proname)
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'seguranca') and p.prosecdef
      and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')),
  null, 'Funções privilegiadas têm search_path fixo');

select is((select public from storage.buckets where id = 'documentos'), false, 'Bucket de documentos é privado');

-- Auditoria: imutável, com retenção.
insert into public.auditoria (acao, tabela, criado_em) values
  ('login', 'teste_retencao', now() - interval '3 years'),
  ('insert', 'teste_retencao', now() - interval '3 years'),
  ('login', 'teste_retencao', now() - interval '1 day');
select throws_ok($$ delete from public.auditoria where tabela = 'teste_retencao' $$, 'P0001', null,
  'Ninguém apaga a auditoria diretamente');
select seguranca.aplicar_retencao_auditoria();
select results_eq($$ select acao, criado_em > now() - interval '2 years' from public.auditoria
                     where tabela = 'teste_retencao' order by criado_em $$,
  $$ values ('insert'::text, false), ('login', true) $$,
  'Retenção apaga logins com mais de 2 anos e mantém o resto (5 anos)');
select throws_ok($$ update public.auditoria set tabela = 'x' where tabela = 'teste_retencao' $$, 'P0001', null,
  'A rotina de retenção não abre brecha para alterar a auditoria');

select * from finish();
rollback;
