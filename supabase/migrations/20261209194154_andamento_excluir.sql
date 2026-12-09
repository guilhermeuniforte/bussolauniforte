-- Módulo 26.1 — Em andamento: remover um caso inteiro ou um item do histórico (D153).
-- Quem vê o caso pode remover (todos veem tudo); fica na auditoria quem removeu.

create or replace function public.andamento_excluir(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cli uuid;
begin
  select cliente_id into v_cli from public.andamentos where id = p_id;
  if not found or not (case when v_cli is null then seguranca.usuario_ativo() else seguranca.pode_editar_cliente(v_cli) end) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  delete from public.andamentos where id = p_id; -- o histórico vai junto (cascade)
end;
$$;
revoke all on function public.andamento_excluir(uuid) from public, anon;
grant execute on function public.andamento_excluir(uuid) to authenticated;

create or replace function public.andamento_excluir_movimento(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caso uuid;
  v_cli uuid;
begin
  select m.andamento_id, a.cliente_id into v_caso, v_cli
    from public.andamento_movimentos m join public.andamentos a on a.id = m.andamento_id
   where m.id = p_id;
  if v_caso is null or not (case when v_cli is null then seguranca.usuario_ativo() else seguranca.pode_editar_cliente(v_cli) end) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  delete from public.andamento_movimentos where id = p_id;
  update public.andamentos
     set ultimo_movimento_em = coalesce((select max(quando) from public.andamento_movimentos where andamento_id = v_caso), criado_em)
   where id = v_caso;
end;
$$;
revoke all on function public.andamento_excluir_movimento(uuid) from public, anon;
grant execute on function public.andamento_excluir_movimento(uuid) to authenticated;
