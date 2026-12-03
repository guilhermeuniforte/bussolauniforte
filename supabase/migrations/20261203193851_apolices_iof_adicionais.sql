-- Módulo 6 (ajuste) — IOF informado em % (o valor é calculado sobre o prêmio líquido) e
-- "Outros adicionais" no lugar de "Adicional de fracionamento" + "Custo de apólice".
-- custo_apolice fica sempre 0 (sem uso na tela); o prêmio total continua calculado pelo banco:
-- líquido + IOF + outros adicionais (+ custo_apolice = 0).

alter table public.apolices rename column adicional_fracionamento to outros_adicionais;
alter table public.apolices add column percentual_iof numeric(5, 2) check (percentual_iof between 0 and 100);
comment on column public.apolices.iof is 'Valor do IOF = prêmio líquido × percentual_iof (calculado pela aplicação ao salvar).';
comment on table public.apolices is
  'Apólices. premio_total = líquido + IOF + outros adicionais. comissao_total = líquido × % comissão (nunca sobre o IOF).';

create or replace function public.salvar_apolice(p_id uuid, p_dados jsonb, p_corretores jsonb)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid := p_id;
  v_soma numeric;
  v_parceiro numeric := coalesce((p_dados ->> 'percentual_parceiro')::numeric, 0);
begin
  select coalesce(sum((c ->> 'percentual')::numeric), 0) into v_soma from jsonb_array_elements(coalesce(p_corretores, '[]')) c;
  if jsonb_array_length(coalesce(p_corretores, '[]')) = 0 then
    raise exception 'Informe ao menos um corretor.' using errcode = '23514';
  end if;
  if round(v_soma + v_parceiro, 2) <> 100 then
    raise exception 'A divisão da comissão precisa somar 100%% (hoje soma %).', round(v_soma + v_parceiro, 2) using errcode = '23514';
  end if;

  if v_id is null then
    insert into public.apolices (
      cliente_id, seguradora_id, ramo_id, produto_id, parceiro_id, numero_apolice, numero_proposta, tipo,
      inicio_vigencia, fim_vigencia, premio_liquido, percentual_iof, iof, outros_adicionais, forma_pagamento,
      qtd_parcelas, percentual_comissao, percentual_parceiro, emitida_em, apolice_anterior_id, observacoes)
    select
      (p_dados ->> 'cliente_id')::uuid, (p_dados ->> 'seguradora_id')::uuid, (p_dados ->> 'ramo_id')::uuid,
      nullif(p_dados ->> 'produto_id', '')::uuid, nullif(p_dados ->> 'parceiro_id', '')::uuid,
      nullif(trim(p_dados ->> 'numero_apolice'), ''), nullif(trim(p_dados ->> 'numero_proposta'), ''),
      p_dados ->> 'tipo', (p_dados ->> 'inicio_vigencia')::date, (p_dados ->> 'fim_vigencia')::date,
      coalesce((p_dados ->> 'premio_liquido')::numeric, 0), (p_dados ->> 'percentual_iof')::numeric,
      coalesce((p_dados ->> 'iof')::numeric, 0), coalesce((p_dados ->> 'outros_adicionais')::numeric, 0),
      nullif(p_dados ->> 'forma_pagamento', ''), coalesce((p_dados ->> 'qtd_parcelas')::int, 1),
      (p_dados ->> 'percentual_comissao')::numeric, v_parceiro, nullif(p_dados ->> 'emitida_em', '')::date,
      nullif(p_dados ->> 'apolice_anterior_id', '')::uuid, nullif(p_dados ->> 'observacoes', '')
    returning id into v_id;
  else
    update public.apolices set
      seguradora_id = (p_dados ->> 'seguradora_id')::uuid,
      ramo_id = (p_dados ->> 'ramo_id')::uuid,
      produto_id = nullif(p_dados ->> 'produto_id', '')::uuid,
      parceiro_id = nullif(p_dados ->> 'parceiro_id', '')::uuid,
      numero_apolice = nullif(trim(p_dados ->> 'numero_apolice'), ''),
      numero_proposta = nullif(trim(p_dados ->> 'numero_proposta'), ''),
      tipo = p_dados ->> 'tipo',
      inicio_vigencia = (p_dados ->> 'inicio_vigencia')::date,
      fim_vigencia = (p_dados ->> 'fim_vigencia')::date,
      premio_liquido = coalesce((p_dados ->> 'premio_liquido')::numeric, 0),
      percentual_iof = (p_dados ->> 'percentual_iof')::numeric,
      iof = coalesce((p_dados ->> 'iof')::numeric, 0),
      outros_adicionais = coalesce((p_dados ->> 'outros_adicionais')::numeric, 0),
      forma_pagamento = nullif(p_dados ->> 'forma_pagamento', ''),
      qtd_parcelas = coalesce((p_dados ->> 'qtd_parcelas')::int, 1),
      percentual_comissao = (p_dados ->> 'percentual_comissao')::numeric,
      percentual_parceiro = v_parceiro,
      emitida_em = nullif(p_dados ->> 'emitida_em', '')::date,
      apolice_anterior_id = nullif(p_dados ->> 'apolice_anterior_id', '')::uuid,
      observacoes = nullif(p_dados ->> 'observacoes', '')
    where id = v_id;
    if not found then
      raise exception 'Apólice não encontrada.' using errcode = '42501';
    end if;
  end if;

  insert into public.apolice_corretores (apolice_id, corretor_id, percentual)
  select v_id, (c ->> 'corretor_id')::uuid, (c ->> 'percentual')::numeric from jsonb_array_elements(p_corretores) c
  on conflict (apolice_id, corretor_id) do update set percentual = excluded.percentual;

  return v_id;
end;
$$;

revoke all on function public.salvar_apolice(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.salvar_apolice(uuid, jsonb, jsonb) to authenticated;
