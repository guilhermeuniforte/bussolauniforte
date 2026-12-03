-- Módulo 5 — busca da Central de documentos e uso do espaço.

-- Busca por nome do documento, nome do arquivo ou cliente, com filtros por tipo e situação:
--   ativos | vencendo (próximos 30 dias) | vencidos | lixeira | guarda (cliente inativo e
--   documento com mais de 7 anos: candidato a exclusão pela política de retenção — só admin vê).
-- SECURITY INVOKER: o RLS decide.
create or replace function public.buscar_documentos(
  p_termo text default null,
  p_tipo uuid default null,
  p_situacao text default 'ativos',
  p_cliente uuid default null,
  p_limite int default 50,
  p_deslocamento int default 0
)
returns table (
  id uuid, cliente_id uuid, cliente_nome text, tipo_id uuid, tipo_nome text, nome text, validade date,
  versao_atual int, excluido_em timestamptz, criado_em timestamptz, enviado_por text,
  versao_id uuid, mime text, tamanho bigint, nome_arquivo text, total bigint
)
language sql
stable
set search_path = ''
as $$
  with filtrados as (
    select d.*, c.nome as cliente_nome, t.nome as tipo_nome
    from public.documentos d
    join public.clientes c on c.id = d.cliente_id
    join public.tipos_documento t on t.id = d.tipo_id
    where (p_tipo is null or d.tipo_id = p_tipo)
      and (p_cliente is null or d.cliente_id = p_cliente)
      and case coalesce(p_situacao, 'ativos')
            when 'lixeira' then d.excluido_em is not null
            when 'vencendo' then d.excluido_em is null and d.validade between current_date and current_date + 30
            when 'vencidos' then d.excluido_em is null and d.validade < current_date
            when 'guarda' then d.excluido_em is null and c.status = 'inativo'
                               and d.criado_em < now() - interval '7 years' and (select seguranca.eh_admin())
            else d.excluido_em is null
          end
      and (
        nullif(trim(coalesce(p_termo, '')), '') is null
        or lower(d.nome) like '%' || lower(trim(p_termo)) || '%'
        or lower(c.nome) like '%' || lower(trim(p_termo)) || '%'
        or exists (select 1 from public.documento_versoes v where v.documento_id = d.id
                   and lower(v.nome_arquivo) like '%' || lower(trim(p_termo)) || '%')
      )
  )
  select f.id, f.cliente_id, f.cliente_nome, f.tipo_id, f.tipo_nome, f.nome, f.validade, f.versao_atual,
         f.excluido_em, f.criado_em, p.nome, v.id, v.mime, v.tamanho, v.nome_arquivo, count(*) over ()
  from filtrados f
  left join public.perfis p on p.id = f.enviado_por
  left join public.documento_versoes v on v.documento_id = f.id and v.versao = f.versao_atual
  order by case when p_situacao in ('vencendo', 'vencidos') then f.validade end asc nulls last, f.criado_em desc
  limit least(greatest(p_limite, 1), 200) offset greatest(p_deslocamento, 0);
$$;
revoke all on function public.buscar_documentos(text, uuid, text, uuid, int, int) from public, anon;
grant execute on function public.buscar_documentos(text, uuid, text, uuid, int, int) to authenticated;

-- Espaço ocupado pelos arquivos (todas as versões), para o aviso do limite grátis (1 GB).
create or replace function public.espaco_documentos()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select case when seguranca.usuario_ativo() then coalesce(sum(tamanho), 0)::bigint else 0 end
  from public.documento_versoes;
$$;
revoke all on function public.espaco_documentos() from public, anon;
grant execute on function public.espaco_documentos() to authenticated;
