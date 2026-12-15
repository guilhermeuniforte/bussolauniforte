-- Módulo 40 (ajuste) — Comissão informada nos e-mails (15/12/2026, D174).
-- A comissão costuma vir num e-mail anterior (cotação, proposta, efetivação). O Bússola guarda o
-- percentual citado e usa ao cadastrar a apólice pelo e-mail; o padrão da seguradora/ramo fica só
-- como último recurso.

create table public.comissoes_informadas (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes (id) on delete cascade,
  percentual numeric(5, 2) not null check (percentual > 0 and percentual <= 100),
  email_assunto text check (length(email_assunto) <= 300),
  criado_por uuid references public.perfis (id) on delete set null,
  criado_em timestamptz not null default now()
);
create index comissoes_informadas_cliente_idx on public.comissoes_informadas (cliente_id, criado_em desc);
alter table public.comissoes_informadas enable row level security;
create policy "comissoes_informadas: usuário ativo lê" on public.comissoes_informadas
  for select to authenticated using ((select seguranca.usuario_ativo()));
-- Gravação só pela rotina dos e-mails (função abaixo).

create or replace function public.email_registrar_comissao(p_usuario uuid, p_cliente uuid, p_percentual numeric, p_assunto text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.comissoes_informadas (cliente_id, percentual, email_assunto, criado_por)
  select p_cliente, p_percentual, left(p_assunto, 300), p_usuario
   where p_percentual > 0 and p_percentual <= 50
     and not exists (select 1 from public.comissoes_informadas c
                      where c.cliente_id = p_cliente and c.percentual = p_percentual
                        and c.criado_em > now() - interval '1 day');
$$;
revoke all on function public.email_registrar_comissao(uuid, uuid, numeric, text) from public, anon, authenticated;
grant execute on function public.email_registrar_comissao(uuid, uuid, numeric, text) to service_role;

-- Cadastro da apólice usa a comissão informada.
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
  v_pc numeric;
  v_origem text;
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

  -- Comissão: a do PDF; senão a informada num e-mail recente do cliente; senão o padrão.
  v_pc := nullif(p ->> 'percentual_comissao', '')::numeric;
  v_origem := 'informada na apólice';
  if v_pc is null then
    select ci.percentual into v_pc from public.comissoes_informadas ci
     where ci.cliente_id = v_cli and ci.criado_em > now() - interval '180 days'
     order by ci.criado_em desc limit 1;
    v_origem := 'informada em e-mail anterior';
  end if;
  if v_pc is null then
    v_pc := v_padrao.percentual_comissao;
    v_origem := 'no padrão da seguradora e ramo';
  end if;

  perform seguranca.agir_como(p_usuario);
  insert into public.apolices (cliente_id, seguradora_id, ramo_id, parceiro_id, numero_apolice, numero_proposta, tipo,
                               inicio_vigencia, fim_vigencia, premio_liquido, iof, percentual_comissao,
                               percentual_parceiro, comissao_recebimento, comissao_pagamento, criado_por, observacoes)
  values (v_cli, v_seg, v_ramo, v_padrao.parceiro_id, v_num, v_prop,
          case when v_grupo = 'transportes' then 'aberta_averbavel' else 'individual' end,
          v_ini, v_fim, coalesce(nullif(p ->> 'premio_liquido', '')::numeric, 0), coalesce(nullif(p ->> 'iof', '')::numeric, 0),
          v_pc, coalesce(v_padrao.percentual_parceiro, 0),
          coalesce(v_padrao.comissao_recebimento, 'via_uniforte'), coalesce(v_padrao.comissao_pagamento, 'a_vista'), p_usuario,
          left('Cadastrada pelo Bússola a partir do e-mail enviado ao segurado: ' || coalesce(p ->> 'assunto', '')
               || '. Comissão ' || coalesce(v_origem, '') || '. Confira a comissão' || case when nullif(p ->> 'premio_liquido', '') is null then ' e o prêmio' else '' end || '.', 2000))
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
