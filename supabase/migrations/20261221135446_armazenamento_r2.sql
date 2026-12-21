-- Módulo 47 — Arquivos novos no Cloudflare R2 (D186). O caminho de um arquivo no R2 começa com
-- "r2/"; os antigos continuam no Supabase Storage. O espaço passa a ser contado por lugar: o aviso
-- do limite grátis de 1 GB considera só o Supabase.
create or replace function public.espaco_documentos()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select case when seguranca.usuario_ativo() then coalesce(sum(tamanho), 0)::bigint else 0 end
  from public.documento_versoes
  where caminho not like 'r2/%';
$$;
revoke all on function public.espaco_documentos() from public, anon;
grant execute on function public.espaco_documentos() to authenticated;

create or replace function public.espaco_armazenamento()
returns table (supabase bigint, r2 bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(tamanho) filter (where caminho not like 'r2/%'), 0)::bigint,
         coalesce(sum(tamanho) filter (where caminho like 'r2/%'), 0)::bigint
    from public.documento_versoes
   where seguranca.usuario_ativo();
$$;
revoke all on function public.espaco_armazenamento() from public, anon;
grant execute on function public.espaco_armazenamento() to authenticated;
