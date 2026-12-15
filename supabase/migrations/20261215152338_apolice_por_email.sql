-- Módulo 40 — Apólice cadastrada pelo e-mail enviado ao segurado (15/12/2026, D174).
-- A leitura do PDF (seguradora, ramo, números, vigência, prêmio) é feita na aplicação; aqui a
-- apólice é gravada com o padrão de comissão daquela seguradora e ramo e os corretores do cliente,
-- e os corretores são avisados para conferir.

create or replace function public.email_cadastrar_apolice(p_usuario uuid, p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cli uuid := (p ->> 'cliente_id')::uuid;
  v_seg uuid := (p ->> 'seguradora_id')::uuid;
  v_ramo uuid := (p ->> 'ramo_id')::uuid;
  v_num text := nullif(trim(coalesce(p ->> 'numero_apolice', '')), '');
  v_prop text := nullif(trim(coalesce(p ->> 'numero_proposta', '')), '');
  v_ini date := (p ->> 'inicio')::date;
  v_fim date := (p ->> 'fim')::date;
  v_grupo text;
  v_padrao record;
  v_id uuid;
  v_corretores uuid[];
  v_parte numeric;
  c uuid;
begin
  if v_cli is null or v_seg is null or v_ramo is null or (v_num is null and v_prop is null)
     or v_ini is null or v_fim is null or v_fim <= v_ini or v_fim > v_ini + interval '3 years' then
    return null;
  end if;
  -- Já existe (pelo número ou pela proposta): não duplica.
  if exists (select 1 from public.apolices a
              where (v_num is not null and seguranca.normalizar_numero(a.numero_apolice) = seguranca.normalizar_numero(v_num))
                 or (v_prop is not null and a.seguradora_id = v_seg
                     and seguranca.normalizar_numero(a.numero_proposta) = seguranca.normalizar_numero(v_prop))) then
    return null;
  end if;
  select r.grupo into v_grupo from public.ramos r where r.id = v_ramo;

  -- Padrão de comissão: a combinação mais comum nas apólices da mesma seguradora e ramo.
  select a.percentual_comissao, a.percentual_parceiro, a.parceiro_id, a.comissao_recebimento, a.comissao_pagamento
    into v_padrao
    from public.apolices a
   where a.seguradora_id = v_seg and a.ramo_id = v_ramo and a.percentual_comissao is not null
   group by 1, 2, 3, 4, 5
   order by count(*) desc
   limit 1;

  perform seguranca.agir_como(p_usuario);
  insert into public.apolices (cliente_id, seguradora_id, ramo_id, parceiro_id, numero_apolice, numero_proposta, tipo,
                               inicio_vigencia, fim_vigencia, premio_liquido, iof, percentual_comissao,
                               percentual_parceiro, comissao_recebimento, comissao_pagamento, criado_por, observacoes)
  values (v_cli, v_seg, v_ramo, v_padrao.parceiro_id, v_num, v_prop,
          case when v_grupo = 'transportes' then 'aberta_averbavel' else 'individual' end,
          v_ini, v_fim, coalesce(nullif(p ->> 'premio_liquido', '')::numeric, 0), coalesce(nullif(p ->> 'iof', '')::numeric, 0),
          v_padrao.percentual_comissao, coalesce(v_padrao.percentual_parceiro, 0),
          coalesce(v_padrao.comissao_recebimento, 'via_uniforte'), coalesce(v_padrao.comissao_pagamento, 'a_vista'), p_usuario,
          left('Cadastrada pelo Bússola a partir do e-mail enviado ao segurado: ' || coalesce(p ->> 'assunto', '')
               || '. Confira a comissão' || case when nullif(p ->> 'premio_liquido', '') is null then ' e o prêmio' else '' end || '.', 2000))
  returning id into v_id;

  -- Corretores do cliente (ou quem mandou o e-mail), dividindo a parte da corretora.
  select array_agg(distinct x) into v_corretores from (
    select k.perfil_id as x from public.cliente_corretores cc join public.corretores k on k.id = cc.corretor_id
     where cc.cliente_id = v_cli and k.perfil_id is not null
    union select c2.corretor_responsavel_id from public.clientes c2 where c2.id = v_cli and c2.corretor_responsavel_id is not null
  ) t where x is not null;
  if v_corretores is null then
    v_corretores := array[coalesce((select pf.id from public.perfis pf where lower(pf.email) = lower(p ->> 'remetente') and pf.ativo), p_usuario)];
  end if;
  v_parte := round((100 - coalesce(v_padrao.percentual_parceiro, 0)) / cardinality(v_corretores), 2);
  foreach c in array v_corretores loop
    if v_parte > 0 then
      insert into public.apolice_corretores (apolice_id, corretor_id, percentual) values (v_id, c, v_parte)
      on conflict do nothing;
    end if;
    perform seguranca.notificar(c, 'sistema', 'Apólice cadastrada pelo e-mail',
      left(format('%s — %s %s: confira a comissão%s.',
        (select cl.nome from public.clientes cl where cl.id = v_cli),
        (select r.nome from public.ramos r where r.id = v_ramo), coalesce(v_num, v_prop),
        case when nullif(p ->> 'premio_liquido', '') is null then ' e o prêmio' else '' end), 500),
      '/apolices/' || v_id, format('apolice-email:%s', v_id), 'apolice:email', now());
  end loop;
  return v_id;
end;
$$;
revoke all on function public.email_cadastrar_apolice(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.email_cadastrar_apolice(uuid, jsonb) to service_role;
