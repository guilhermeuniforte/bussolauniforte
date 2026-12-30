-- Módulo 51: sac_gravar respeita os valores padrão das colunas quando o lote não traz o campo
-- (ex.: corretores = '{}'), em vez de gravar nulo.
create or replace function public.sac_gravar(p_tipo text, p_linhas jsonb)
returns int
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_tabela text;
  v_cols text;
  v_vals text;
  v_set text;
  v_n int;
begin
  if not seguranca.usuario_ativo() then
    raise exception 'Usuário sem acesso.' using errcode = '42501';
  end if;
  v_tabela := case p_tipo
    when 'cotacoes' then 'sac_cotacoes' when 'propostas' then 'sac_propostas'
    when 'apolices' then 'sac_apolices' when 'documentos' then 'sac_documentos'
    when 'cancelamentos' then 'sac_cancelamentos' when 'comissoes' then 'sac_comissoes'
    when 'comissoes_gestor' then 'sac_comissoes_gestor' end;
  if v_tabela is null then
    raise exception 'Tipo inválido.' using errcode = '22023';
  end if;
  if jsonb_typeof(p_linhas) <> 'array' or jsonb_array_length(p_linhas) > 5000 then
    raise exception 'Lote inválido (até 5.000 linhas).' using errcode = '22023';
  end if;
  select string_agg(format('%I', column_name), ', ' order by ordinal_position),
         string_agg(case when column_default is not null
                         then format('coalesce(r.%I, %s)', column_name, column_default)
                         else format('r.%I', column_name) end, ', ' order by ordinal_position),
         string_agg(format('%I = excluded.%I', column_name, column_name), ', ' order by ordinal_position)
           filter (where column_name <> 'chave')
    into v_cols, v_vals, v_set
    from information_schema.columns
   where table_schema = 'public' and table_name = v_tabela
     and column_name not in ('id', 'atualizado_em', 'apolice_id', 'cliente_id');
  execute format(
    'insert into public.%1$I (%2$s) select %3$s from jsonb_populate_recordset(null::public.%1$I, $1) r
       on conflict (chave) do update set %4$s, atualizado_em = now()',
    v_tabela, v_cols, v_vals, v_set) using p_linhas;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke all on function public.sac_gravar(text, jsonb) from public, anon;
grant execute on function public.sac_gravar(text, jsonb) to authenticated;
