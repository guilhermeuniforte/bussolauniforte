-- Módulo 45 — Renovações acompanhadas pelos e-mails (D183).
-- O e-mail da renovação diz quando ela fechou ("renovação autorizada", "já renovamos", "conforme
-- autorizado, segue proposta transmitida", "gentileza renovar junto à Porto"...) ou quando foi perdida
-- ("não vamos renovar", "fechou com outra corretora"). Ao fechar, a Bússola cadastra a apólice nova
-- SEM NÚMERO (aguardando emissão), ligada à anterior; quando o PDF da apólice chega, preenche o número
-- e os dados nessa mesma apólice. Números de cartão de crédito que aparecem nos e-mails são mascarados
-- antes de entrar no histórico (LGPD).

-- =====================================================================================
-- Cartão de crédito mascarado (só os 4 últimos dígitos ficam).
-- =====================================================================================
create or replace function seguranca.mascarar_cartao(p text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := p;
begin
  if v is null or v = '' then
    return v;
  end if;
  -- Agrupado de 4 em 4 (4220 0705 6918 5951): sempre é cartão.
  v := regexp_replace(v, '\m\d{4}([ .-])\d{4}\1\d{4}\1(\d{1,7})\M', '**** **** **** \2', 'g');
  -- Seguido (15–16 dígitos), só quando o texto fala de cartão (nº de apólice também pode ter 15–16).
  if v ~* '(cart[ãa]o|cr[ée]dito|d[ée]bito|visa|master|elo\M|amex|hipercard|validade|cvv|bandeira)' then
    v := regexp_replace(v, '\m\d{11,12}(\d{4})\M', '************\1', 'g');
  end if;
  -- Código de segurança.
  v := regexp_replace(v, '((cvv|cvc|c[óo]d(igo)?\.?\s*(de\s+)?seguran[çc]a)\s*[:=]?\s*)\d{3,4}', '\1***', 'gi');
  return v;
end;
$$;
revoke all on function seguranca.mascarar_cartao(text) from public, anon, authenticated;

-- =====================================================================================
-- O que o e-mail decide sobre a renovação: renovada, perdida (outra corretora), não renovar ou nada.
-- Lê frase a frase; perguntas ("alguma novidade quanto à autorização?") e condicionais ("se o
-- cliente autorizar...") não contam. Também diz a seguradora quando a frase cita ("renovar junto à
-- PORTO SEGURO").
-- =====================================================================================
create or replace function seguranca.decisao_renovacao(p text)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  f text;
  s text;
  v_seg uuid;
  v_neg constant text :=
    'nao (vamos|vai|iremos|ira|quer|querem|deseja|desejam|tem interesse em|temos interesse em|pretende|pretendem|faremos|fara) (mais |a )?renova'
    || '|(optou|optaram|decidiu|decidiram|preferiu|preferiram) (por )?nao renovar'
    || '|nao (sera|vai ser|vamos) renovad'
    || '|outra corretora'
    || '|(vendeu|vendemos|vendi|vendido|vendida|vendeu o|vendemos o|vendi o) (o |a )?(veiculo|carro|caminhao|imovel|moto|apartamento|casa)';
  v_pos constant text :=
    '(renovacao|seguro|apolice|proposta)( ja)?( foi| esta| foram)? (autorizad|aprovad|confirmad|fechad|efetivad|transmitid|emitid)[ao]'
    || '|\m(ja )?renovamos\M'
    || '|(cliente|segurad[oa]) (ja )?(autorizou|aprovou|fechou|escolheu)\M'
    || '|conforme (autorizado|autorizada|autorizacao|aprovado|aprovacao)'
    || '|(gentileza|favor|pode|podem|por gentileza|por favor|solicito|vamos|queremos|quero|desejo|pode seguir e|podemos)( seguir com a| prosseguir com a)? (renovar|emitir|efetivar|transmitir|fechar|seguir com a renovacao)\M'
    || '|\mautoriz(o|amos) (a |o )?(renov|emiss|fechamento|transmiss|seguir|pagamento)'
    || '|segue (o |em anexo o )?comprovante'
    || '|fechamos (com|a renovacao)'
    || '|pode (seguir|prosseguir)\M'
    || '|(pode|podem) sim (renovar|seguir|emitir|fechar)'
    || '|(iremos|vamos|gentileza|favor|pode|podem|por gentileza) providenciar a renovacao'
    || '|solicito que seja (realizada|efetivada|feita|providenciada) a renovacao'
    || '|(seguro|apolice)( [a-z0-9&]+)?( ja)?( foi)? renovad[oa]\M'
    || '|^\s*(@[^-]+- *[a-z]+ )?autorizad[oa]\s*[.!]*\s*$';
begin
  for f in select m[1] from regexp_matches(coalesce(p, ''), '([^.!?;\n]+[.!?;\n]?)', 'g') as m loop
    s := translate(lower(f), 'áàâãäéêèëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc');
    s := regexp_replace(s, '\s+', ' ', 'g');
    continue when s ~ '\?\s*$' or s ~ '^\s*(se|caso)\M' or s ~ 'aguard\w* (a |sua |a sua )?(autorizacao|aprovacao|confirmacao)';
    if s ~ v_neg then
      return jsonb_build_object('decisao', case when s ~ 'outra corretora' then 'perdida' else 'nao_renovar' end,
                                'frase', left(trim(f), 300));
    end if;
    if s ~ v_pos then
      select g.id into v_seg
        from public.seguradoras g
       where g.ativa
         and upper(g.nome) not in ('JUNTO', 'GENTE', 'AZUL', 'DELTA', 'ALFA', 'FEDERAL', 'PIER', 'HUMANA', 'COMPACTA', 'SERRA COMPANY')
         and s ~ ('(junto (a|ao|com a)|com a|na|pela|para a) '
                  || regexp_replace(translate(lower(g.nome), 'áàâãäéêèëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),
                                    '([.+*?^$()\[\]{}|\\-])', '\\\1', 'g') || '\M')
       order by length(g.nome) desc
       limit 1;
      return jsonb_build_object('decisao', 'renovada', 'frase', left(trim(f), 300), 'seguradora_id', v_seg);
    end if;
  end loop;
  return null;
end;
$$;
revoke all on function seguranca.decisao_renovacao(text) from public, anon, authenticated;

-- =====================================================================================
-- Renovação fechada: cadastra a apólice nova sem número, ligada à anterior (o gatilho
-- apolices_sincronizar_renovacao passa a renovação para "renovada" e liga a nova apólice).
-- =====================================================================================
create or replace function seguranca.renovacao_fechar(p_renovacao uuid, p_seguradora uuid, p_motivo text,
                                                      p_usuario uuid, p_andamento uuid default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.renovacoes%rowtype;
  a public.apolices%rowtype;
  v_usuario uuid;
  v_id uuid;
  v_seg uuid;
  c record;
begin
  select * into r from public.renovacoes where id = p_renovacao for update;
  if not found or r.etapa in ('renovada', 'perdida', 'nao_renovar') or r.nova_apolice_id is not null then
    return null;
  end if;
  select * into a from public.apolices where id = r.apolice_id;
  if not found or a.cancelada_em is not null then
    return null;
  end if;
  -- Já existe apólice nova ligada a esta (cadastrada à mão): só liga.
  select x.id into v_id from public.apolices x where x.apolice_anterior_id = a.id and x.cancelada_em is null limit 1;
  if v_id is not null then
    update public.renovacoes set etapa = 'renovada', motivo_perda = null, nova_apolice_id = v_id where id = r.id;
    return v_id;
  end if;

  v_usuario := coalesce(p_usuario, a.criado_por,
                        (select pf.id from public.perfis pf where pf.ativo and pf.papel = 'admin' order by pf.criado_em limit 1));
  v_seg := coalesce(p_seguradora, a.seguradora_id);
  perform seguranca.agir_como(v_usuario);
  insert into public.apolices (cliente_id, seguradora_id, ramo_id, produto_id, parceiro_id, tipo,
                               inicio_vigencia, fim_vigencia, premio_liquido, iof, qtd_parcelas,
                               percentual_comissao, percentual_parceiro, comissao_recebimento, comissao_pagamento,
                               apolice_anterior_id, criado_por, observacoes)
  values (a.cliente_id, v_seg, a.ramo_id, case when v_seg = a.seguradora_id then a.produto_id end, a.parceiro_id, a.tipo,
          a.fim_vigencia, (a.fim_vigencia + interval '1 year')::date, 0, 0, 1,
          a.percentual_comissao, a.percentual_parceiro, a.comissao_recebimento, a.comissao_pagamento,
          a.id, v_usuario,
          left('Renovação fechada pelo e-mail — aguardando a emissão da apólice. "' || coalesce(p_motivo, '')
               || '". Quando o PDF da apólice chegar, a Bússola preenche o número e os dados. Confira prêmio e comissão'
               || case when v_seg <> a.seguradora_id then ' (seguradora trocada pela citada no e-mail)' else '' end || '.', 2000))
  returning id into v_id;

  insert into public.apolice_corretores (apolice_id, corretor_id, percentual)
  select v_id, ac.corretor_id, ac.percentual from public.apolice_corretores ac where ac.apolice_id = a.id
  on conflict do nothing;

  update public.renovacoes
     set concluida_em = coalesce(concluida_em, now()),
         observacoes = left(coalesce(observacoes || E'\n', '') || 'Fechada pelo e-mail: ' || coalesce(p_motivo, ''), 2000)
   where id = r.id;

  if p_andamento is not null then
    insert into public.andamento_movimentos (andamento_id, quando, tipo, resumo)
    values (p_andamento, now(), 'nota', 'Renovação fechada: apólice nova cadastrada sem número, aguardando a emissão.');
  end if;

  for c in select distinct ac.corretor_id from public.apolice_corretores ac where ac.apolice_id = v_id loop
    perform seguranca.notificar(c.corretor_id, 'sistema', 'Renovação fechada',
      left(format('%s — %s: renovação fechada pelo e-mail. Apólice nova aguardando o número.',
        (select cl.nome from public.clientes cl where cl.id = a.cliente_id),
        (select rm.nome from public.ramos rm where rm.id = a.ramo_id)), 500),
      '/apolices/' || v_id, format('renovacao-fechada:%s', r.id), 'renovacao:email', now());
  end loop;
  return v_id;
end;
$$;
revoke all on function seguranca.renovacao_fechar(uuid, uuid, text, uuid, uuid) from public, anon, authenticated;

-- =====================================================================================
-- Lê um movimento (e-mail) de um caso de renovação e aplica o que ele decide.
-- =====================================================================================
create or replace function seguranca.renovacao_ler_movimento(p_mov uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.andamento_movimentos%rowtype;
  n public.andamentos%rowtype;
  d jsonb;
  v_dia date;
  v_texto text;
  v_ids uuid[];
  v_filtro uuid[];
  v_ren public.renovacoes%rowtype;
  v_aplicou boolean := false;
begin
  select * into m from public.andamento_movimentos where id = p_mov;
  if not found or coalesce(m.trecho, '') = '' or m.tipo not in ('recebido', 'enviado') then
    return null;
  end if;
  select * into n from public.andamentos where id = m.andamento_id;
  if n.tipo <> 'renovacao' then
    return null;
  end if;
  d := seguranca.decisao_renovacao(m.trecho);
  if d is null then
    return null;
  end if;
  v_dia := (m.quando at time zone 'America/Sao_Paulo')::date;

  if n.apolice_id is not null then
    v_ids := array(select r.id from public.renovacoes r where r.apolice_id = n.apolice_id);
  else
    -- Caso sem apólice: as renovações abertas do cliente que vencem perto da data do e-mail.
    v_ids := array(select r.id from public.renovacoes r join public.apolices a on a.id = r.apolice_id
                    where a.cliente_id = n.cliente_id and r.etapa in ('a_iniciar', 'em_cotacao', 'proposta_enviada')
                      and r.data_vencimento between v_dia - 60 and v_dia + 75);
    if cardinality(v_ids) > 1 then
      -- Mais de uma: fica com as do ramo citado no assunto ou no e-mail.
      v_texto := translate(lower(coalesce(n.titulo, '') || ' ' || m.trecho),
                           'áàâãäéêèëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc');
      v_filtro := array(
        select r.id from public.renovacoes r join public.apolices a on a.id = r.apolice_id
          join public.ramos rm on rm.id = a.ramo_id
         where r.id = any (v_ids)
           and v_texto ~ (case upper(rm.nome)
                 when 'AUTO' then '\m(auto|automovel|veiculo|carro)\M'
                 when 'FROTA' then '\mfrota\M'
                 when 'RESIDENCIAL' then '\m(residencial|residencia|apto|apartamento)\M'
                 when 'RCTR-C' then '\m(rctr|rctrc|rctr-c)\M'
                 when 'RC-DC' then '\m(rc-?dc|rcf-?dc)\M'
                 when 'RC-V' then '\m(rc-?v|rcf-?v)\M'
                 else '\m' || regexp_replace(translate(lower(rm.nome), 'áàâãäéêèëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),
                                             '([.+*?^$()\[\]{}|\\-])', '\\\1', 'g') || '\M' end));
      -- Ambíguo (nenhuma ou várias com vencimentos diferentes): não mexe; fica para conferência.
      if cardinality(v_filtro) = 0
         or (select count(distinct r.data_vencimento) from public.renovacoes r where r.id = any (v_filtro)) > 1 then
        return null;
      end if;
      v_ids := v_filtro;
    end if;
    if cardinality(v_ids) = 0 then
      return null;
    end if;
    if cardinality(v_ids) = 1 then
      update public.andamentos
         set apolice_id = (select r.apolice_id from public.renovacoes r where r.id = v_ids[1]), renovacao_id = v_ids[1]
       where id = n.id;
    end if;
  end if;

  for v_ren in select * from public.renovacoes r where r.id = any (v_ids) loop
    continue when v_ren.etapa not in ('a_iniciar', 'em_cotacao', 'proposta_enviada')
               or v_dia < v_ren.data_vencimento - 120;
    v_aplicou := true;
    if d ->> 'decisao' = 'renovada' then
      perform seguranca.renovacao_fechar(v_ren.id, nullif(d ->> 'seguradora_id', '')::uuid, d ->> 'frase', m.usuario_id, n.id);
    else
      update public.renovacoes
         set etapa = d ->> 'decisao',
             motivo_perda = case when d ->> 'decisao' = 'perdida' then left('Informado por e-mail: ' || (d ->> 'frase'), 300) end,
             concluida_em = coalesce(concluida_em, now()),
             observacoes = left(coalesce(observacoes || E'\n', '') || 'Pelo e-mail: ' || (d ->> 'frase'), 2000)
       where id = v_ren.id;
      insert into public.andamento_movimentos (andamento_id, quando, tipo, resumo)
      values (n.id, now(), 'nota', case when d ->> 'decisao' = 'perdida' then 'Renovação perdida (informado por e-mail).'
                                        else 'Cliente não vai renovar (informado por e-mail).' end);
    end if;
  end loop;
  return case when v_aplicou then d ->> 'decisao' end;
end;
$$;
revoke all on function seguranca.renovacao_ler_movimento(uuid) from public, anon, authenticated;

-- =====================================================================================
-- Registro dos e-mails nos casos: mascara cartão e lê a decisão da renovação.
-- =====================================================================================
create or replace function seguranca.andamento_registrar(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tipo text := p ->> 'tipo';
  v_cli uuid := nullif(p ->> 'cliente_id', '')::uuid;
  v_ap uuid := nullif(p ->> 'apolice_id', '')::uuid;
  v_sin uuid := nullif(p ->> 'sinistro_id', '')::uuid;
  v_ref text := nullif(left(trim(p ->> 'referencia'), 120), '');
  v_quando timestamptz := coalesce(nullif(p ->> 'quando', '')::timestamptz, now());
  v_resumo text := seguranca.mascarar_cartao(left(trim(p ->> 'resumo'), 600));
  v_trecho text := seguranca.mascarar_cartao(nullif(left(trim(coalesce(p ->> 'trecho', '')), 400), ''));
  v_id uuid;
  v_mov uuid;
begin
  if v_tipo not in ('endosso', 'renovacao', 'cotacao', 'sinistro') or coalesce(v_resumo, '') = '' then
    return null;
  end if;
  if v_sin is not null then
    select s.apolice_id, s.cliente_id into v_ap, v_cli from public.sinistros s where s.id = v_sin;
  end if;
  if v_ap is not null and v_cli is null then
    select a.cliente_id into v_cli from public.apolices a where a.id = v_ap;
  end if;
  if v_cli is null then
    v_cli := seguranca.cliente_por_nome(coalesce(p ->> 'titulo', '') || ' ' || v_resumo, p ->> 'titulo');
  end if;
  if v_cli is null then
    return null;
  end if;

  select a.id into v_id from public.andamentos a
   where a.situacao = 'aberto' and a.tipo = v_tipo
     and ((v_sin is not null and a.sinistro_id = v_sin)
       or (v_sin is null and v_ap is not null and a.apolice_id = v_ap)
       or (v_ap is null and a.cliente_id = v_cli and a.apolice_id is null))
   order by (a.sinistro_id is not distinct from v_sin) desc, a.ultimo_movimento_em desc
   limit 1;

  if v_id is null then
    insert into public.andamentos (tipo, titulo, cliente_id, apolice_id, sinistro_id, renovacao_id, referencia,
                                   origem, ultimo_movimento_em, criado_por)
    values (v_tipo, coalesce(seguranca.assunto_limpo(p ->> 'titulo'), '(sem assunto)'), v_cli, v_ap, v_sin,
            case when v_tipo = 'renovacao' and v_ap is not null
                 then (select r.id from public.renovacoes r where r.apolice_id = v_ap) end,
            v_ref, coalesce(p ->> 'origem', 'manual'), v_quando, nullif(p ->> 'usuario_id', '')::uuid)
    returning id into v_id;
  else
    update public.andamentos a
       set sinistro_id = coalesce(a.sinistro_id, v_sin), apolice_id = coalesce(a.apolice_id, v_ap)
     where a.id = v_id and (a.sinistro_id is null and v_sin is not null or a.apolice_id is null and v_ap is not null);
  end if;

  -- O mesmo e-mail chega nas caixas de várias pessoas: entra uma vez só.
  select m.id into v_mov from public.andamento_movimentos m
   where m.andamento_id = v_id and m.quando = v_quando and m.resumo = v_resumo
   limit 1;
  if v_mov is not null then
    update public.andamento_movimentos m set trecho = v_trecho
     where m.id = v_mov and m.trecho is null and v_trecho is not null;
  else
    insert into public.andamento_movimentos (andamento_id, quando, tipo, pessoa, usuario_id, resumo, trecho, id_externo)
    values (v_id, v_quando, coalesce(p ->> 'mov_tipo', 'nota'), left(p ->> 'pessoa', 300),
            nullif(p ->> 'usuario_id', '')::uuid, v_resumo, v_trecho, nullif(p ->> 'id_externo', ''))
    on conflict (andamento_id, id_externo) do nothing
    returning id into v_mov;
    update public.andamentos set ultimo_movimento_em = greatest(ultimo_movimento_em, v_quando) where id = v_id;
  end if;

  -- Renovação: os e-mails movem a etapa (Módulo 28) e dizem quando fechou ou foi perdida (Módulo 45).
  if v_tipo = 'renovacao' and v_ap is not null then
    update public.andamentos a
       set renovacao_id = coalesce(a.renovacao_id, (select r.id from public.renovacoes r where r.apolice_id = v_ap))
     where a.id = v_id and a.renovacao_id is null;
    if coalesce(p ->> 'mov_tipo', 'nota') in ('recebido', 'enviado') then
      update public.renovacoes r
         set etapa = case
               when coalesce(p ->> 'mov_tipo', '') = 'enviado'
                    and (coalesce(p ->> 'titulo', '') ~* 'proposta' or v_resumo ~* 'proposta') then 'proposta_enviada'
               when r.etapa = 'a_iniciar' then 'em_cotacao'
               else r.etapa end
       where r.apolice_id = v_ap and r.etapa in ('a_iniciar', 'em_cotacao');
    end if;
  end if;
  if v_tipo = 'renovacao' and v_mov is not null then
    perform seguranca.renovacao_ler_movimento(v_mov);
  end if;
  return v_id;
end;
$$;
revoke all on function seguranca.andamento_registrar(jsonb) from public, anon, authenticated;

-- Trecho que chega depois (rotina de trechos): mascara e lê a decisão.
create or replace function public.andamento_gravar_trecho(p_id uuid, p_trecho text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ok boolean;
begin
  update public.andamento_movimentos
     set trecho = seguranca.mascarar_cartao(left(coalesce(trim(p_trecho), ''), 400))
   where id = p_id and trecho is null
  returning true into v_ok;
  if v_ok then
    perform seguranca.renovacao_ler_movimento(p_id);
  end if;
end;
$$;
revoke all on function public.andamento_gravar_trecho(uuid, text) from public, anon, authenticated;
grant execute on function public.andamento_gravar_trecho(uuid, text) to service_role;

-- =====================================================================================
-- PDF da apólice chegou: preenche a apólice sem número da renovação, em vez de criar outra.
-- =====================================================================================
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
  v_ant uuid;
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

  -- Renovação fechada aguardando a emissão (Módulo 45): a apólice sem número ganha os dados do PDF.
  select a.id, a.apolice_anterior_id into v_id, v_ant
    from public.apolices a join public.ramos r1 on r1.id = a.ramo_id
   where a.cliente_id = v_cli and a.numero_apolice is null and a.numero_proposta is null
     and a.emitida_em is null and a.cancelada_em is null and a.apolice_anterior_id is not null
     and (a.ramo_id = v_ramo or r1.grupo = v_grupo)
     and abs(a.inicio_vigencia - v_ini) <= 45
   order by (a.ramo_id = v_ramo) desc, abs(a.inicio_vigencia - v_ini)
   limit 1;
  if v_id is not null then
    perform seguranca.agir_como(p_usuario);
    update public.apolices a
       set produto_id = case when a.seguradora_id = v_seg then a.produto_id end,
           seguradora_id = v_seg, ramo_id = v_ramo, numero_apolice = v_num, numero_proposta = v_prop,
           inicio_vigencia = v_ini, fim_vigencia = v_fim,
           premio_liquido = coalesce(nullif(p ->> 'premio_liquido', '')::numeric, a.premio_liquido),
           iof = coalesce(nullif(p ->> 'iof', '')::numeric, a.iof),
           percentual_comissao = coalesce(nullif(p ->> 'percentual_comissao', '')::numeric, a.percentual_comissao),
           emitida_em = coalesce(a.emitida_em, current_date),
           observacoes = left(coalesce(a.observacoes || E'\n', '') || 'Número e dados preenchidos pelo PDF da apólice ('
                              || coalesce(p ->> 'assunto', '') || ').', 2000)
     where a.id = v_id;
    -- O caso de renovação termina quando a apólice nova chega.
    update public.andamentos n
       set situacao = 'encerrado', encerrado_em = now()
     where n.tipo = 'renovacao' and n.situacao = 'aberto' and n.apolice_id = v_ant;
    for c in select distinct ac.corretor_id from public.apolice_corretores ac where ac.apolice_id = v_id loop
      perform seguranca.notificar(c, 'sistema', 'Apólice da renovação emitida',
        left(format('%s — apólice %s chegou e foi preenchida na renovação: confira prêmio e comissão.',
          (select cl.nome from public.clientes cl where cl.id = v_cli), coalesce(v_num, v_prop)), 500),
        '/apolices/' || v_id, format('apolice-email:%s', v_id), 'apolice:email', now());
    end loop;
    return v_id;
  end if;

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

-- =====================================================================================
-- Releitura: passa por todos os e-mails de renovação desde uma data e aplica as decisões.
-- =====================================================================================
create or replace function public.renovacoes_reler_emails(p_desde date)
returns table (cliente text, decisao text, frase text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  m record;
  v text;
begin
  for m in select am.id, n.cliente_id, am.trecho
             from public.andamento_movimentos am join public.andamentos n on n.id = am.andamento_id
            where n.tipo = 'renovacao' and am.tipo in ('recebido', 'enviado') and coalesce(am.trecho, '') <> ''
              and am.quando >= p_desde
            order by am.quando loop
    v := seguranca.renovacao_ler_movimento(m.id);
    if v is not null then
      cliente := (select c.nome from public.clientes c where c.id = m.cliente_id);
      decisao := v;
      frase := (seguranca.decisao_renovacao(m.trecho)) ->> 'frase';
      return next;
    end if;
  end loop;
end;
$$;
revoke all on function public.renovacoes_reler_emails(date) from public, anon, authenticated;
grant execute on function public.renovacoes_reler_emails(date) to service_role;

-- Cartões que já entraram no histórico: mascara.
update public.andamento_movimentos set trecho = seguranca.mascarar_cartao(trecho)
 where trecho is not null and trecho is distinct from seguranca.mascarar_cartao(trecho);
update public.andamento_movimentos set resumo = seguranca.mascarar_cartao(resumo)
 where resumo is distinct from seguranca.mascarar_cartao(resumo);
update public.emails_processados
   set reconhecido = jsonb_set(reconhecido, '{trecho}', to_jsonb(seguranca.mascarar_cartao(reconhecido ->> 'trecho')))
 where reconhecido ? 'trecho' and (reconhecido ->> 'trecho') is distinct from seguranca.mascarar_cartao(reconhecido ->> 'trecho');
