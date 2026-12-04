-- Módulo 20 — divisão igual à das apólices: corretores + parceiro (Uniforte) somam 100% da comissão.
create or replace function seguranca.ratear_comissao_credito(p_comissao uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.comissoes_credito%rowtype;
  v_soma numeric;
  v_primeiro uuid;
begin
  select * into c from public.comissoes_credito where id = p_comissao;
  if not found then return; end if;
  delete from public.comissao_credito_corretores where comissao_id = p_comissao;
  insert into public.comissao_credito_corretores (comissao_id, corretor_id, percentual, valor)
  select p_comissao, oc.corretor_id, oc.percentual, round(c.valor_bruto * oc.percentual / 100, 2)
    from public.operacao_corretores oc where oc.operacao_id = c.operacao_id;
  select sum(valor) into v_soma from public.comissao_credito_corretores where comissao_id = p_comissao;
  select corretor_id into v_primeiro from public.comissao_credito_corretores where comissao_id = p_comissao
   order by percentual desc, corretor_id limit 1;
  if v_primeiro is not null and v_soma is distinct from c.valor_corretora then
    update public.comissao_credito_corretores set valor = valor + (c.valor_corretora - v_soma)
     where comissao_id = p_comissao and corretor_id = v_primeiro;
  end if;
end;
$$;
revoke all on function seguranca.ratear_comissao_credito(uuid) from public, anon, authenticated;

create or replace function seguranca.validar_divisao_operacao(p_parceiro numeric, p_corretores jsonb)
returns void
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_soma numeric;
begin
  select coalesce(sum((c ->> 'percentual')::numeric), 0) into v_soma from jsonb_array_elements(p_corretores) c;
  if jsonb_array_length(p_corretores) = 0 or abs(v_soma + coalesce(p_parceiro, 0) - 100) > 0.01 then
    raise exception 'A divisão (corretores + parceiro) precisa somar 100%%.' using errcode = '23514';
  end if;
end;
$$;
revoke all on function seguranca.validar_divisao_operacao(numeric, jsonb) from public, anon;
grant execute on function seguranca.validar_divisao_operacao(numeric, jsonb) to authenticated;

create or replace function public.salvar_operacao(p_id uuid, p_dados jsonb, p_corretores jsonb)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform seguranca.validar_divisao_operacao(coalesce((p_dados ->> 'percentual_parceiro')::numeric, 0), p_corretores);

  if p_id is null then
    insert into public.operacoes_financeiras (
      cliente_id, produto_id, etapa, valor_carta, valor_solicitado, valor_liberado, prazo_meses, valor_parcela, taxa,
      grupo, cota, numero_contrato, data_contratacao, data_liberacao, bem_id, garantia, base_comissao,
      percentual_comissao, meses_comissao, recebimento, percentual_parceiro, motivo, observacoes)
    select (p_dados ->> 'cliente_id')::uuid, (p_dados ->> 'produto_id')::uuid, coalesce(p_dados ->> 'etapa', 'simulacao'),
           (p_dados ->> 'valor_carta')::numeric, (p_dados ->> 'valor_solicitado')::numeric, (p_dados ->> 'valor_liberado')::numeric,
           (p_dados ->> 'prazo_meses')::int, (p_dados ->> 'valor_parcela')::numeric, (p_dados ->> 'taxa')::numeric,
           p_dados ->> 'grupo', p_dados ->> 'cota', p_dados ->> 'numero_contrato',
           (p_dados ->> 'data_contratacao')::date, (p_dados ->> 'data_liberacao')::date, (p_dados ->> 'bem_id')::uuid,
           p_dados ->> 'garantia', p_dados ->> 'base_comissao', (p_dados ->> 'percentual_comissao')::numeric,
           coalesce((p_dados ->> 'meses_comissao')::int, 1), coalesce(p_dados ->> 'recebimento', 'via_uniforte'),
           coalesce((p_dados ->> 'percentual_parceiro')::numeric, 0), p_dados ->> 'motivo', p_dados ->> 'observacoes'
    returning id into v_id;
  else
    update public.operacoes_financeiras set
      produto_id = (p_dados ->> 'produto_id')::uuid,
      etapa = coalesce(p_dados ->> 'etapa', etapa),
      valor_carta = (p_dados ->> 'valor_carta')::numeric,
      valor_solicitado = (p_dados ->> 'valor_solicitado')::numeric,
      valor_liberado = (p_dados ->> 'valor_liberado')::numeric,
      prazo_meses = (p_dados ->> 'prazo_meses')::int,
      valor_parcela = (p_dados ->> 'valor_parcela')::numeric,
      taxa = (p_dados ->> 'taxa')::numeric,
      grupo = p_dados ->> 'grupo', cota = p_dados ->> 'cota', numero_contrato = p_dados ->> 'numero_contrato',
      data_contratacao = (p_dados ->> 'data_contratacao')::date,
      data_liberacao = (p_dados ->> 'data_liberacao')::date,
      bem_id = (p_dados ->> 'bem_id')::uuid, garantia = p_dados ->> 'garantia',
      base_comissao = p_dados ->> 'base_comissao',
      percentual_comissao = (p_dados ->> 'percentual_comissao')::numeric,
      meses_comissao = coalesce((p_dados ->> 'meses_comissao')::int, 1),
      recebimento = coalesce(p_dados ->> 'recebimento', recebimento),
      percentual_parceiro = coalesce((p_dados ->> 'percentual_parceiro')::numeric, 0),
      motivo = p_dados ->> 'motivo', observacoes = p_dados ->> 'observacoes'
    where id = p_id
    returning id into v_id;
    if v_id is null then
      raise exception 'Operação não encontrada ou sem permissão.' using errcode = '42501';
    end if;
  end if;

  delete from public.operacao_corretores
   where operacao_id = v_id
     and corretor_id not in (select (c ->> 'corretor_id')::uuid from jsonb_array_elements(p_corretores) c);
  insert into public.operacao_corretores (operacao_id, corretor_id, percentual)
  select v_id, (c ->> 'corretor_id')::uuid, (c ->> 'percentual')::numeric from jsonb_array_elements(p_corretores) c
  on conflict (operacao_id, corretor_id) do update set percentual = excluded.percentual;
  return v_id;
end;
$$;
revoke all on function public.salvar_operacao(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.salvar_operacao(uuid, jsonb, jsonb) to authenticated;
