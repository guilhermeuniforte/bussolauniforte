-- Módulo 51 (D191): a sincronização estourou o tempo limite (8 s) no 2º bloco da carga inicial.
-- 1) índices pela numeração normalizada nas tabelas do SAC (antes cada busca lia a tabela inteira);
-- 2) só altera apólice e divisão de corretores quando algo mudou (menos escrita e menos auditoria).

create index if not exists sac_documentos_numero_sac on public.sac_documentos (seguranca.numero_sac(numero_apolice));
create index if not exists sac_apolices_numero_sac on public.sac_apolices (seguranca.numero_sac(numero_apolice));
create index if not exists sac_comissoes_numero_sac on public.sac_comissoes (seguranca.numero_sac(numero_apolice));
create index if not exists sac_comissoes_gestor_numero_sac on public.sac_comissoes_gestor (seguranca.numero_sac(numero_apolice));
create index if not exists sac_cancelamentos_numero_sac on public.sac_cancelamentos (seguranca.numero_sac(numero_apolice));
create index if not exists sac_documentos_sem_apolice on public.sac_documentos (id) where apolice_id is null;

create or replace function public.sac_sincronizar()
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  r record;
  v_seg uuid;
  v_ramo uuid;
  v_cli uuid;
  v_ap uuid;
  v_corr jsonb;
  v_soma numeric;
  v_parceiro uuid;
  v_novas int := 0;
  v_atualizadas int := 0;
  v_clientes int := 0;
  v_endossos int := 0;
  v_cancel int := 0;
  v_pend_seg text[] := '{}';
  v_pend_ramo text[] := '{}';
begin
  if not seguranca.usuario_ativo() then
    raise exception 'Usuário sem acesso.' using errcode = '42501';
  end if;
  perform set_config('app.origem', 'importacao', true);
  select id into v_parceiro from public.parceiros order by (nome ilike '%uniforte%') desc, nome limit 1;

  -- Clientes: pelo CPF/CNPJ
  update public.sac_cotacoes s set cliente_id = c.id from public.clientes c where s.cliente_id is null and c.documento = s.documento;
  update public.sac_propostas s set cliente_id = c.id from public.clientes c where s.cliente_id is null and c.documento = s.documento;

  -- Apólices (e endossos/faturas) pela numeração normalizada
  for r in select distinct seguranca.numero_sac(numero_apolice) as num from public.sac_documentos where apolice_id is null
           union select distinct seguranca.numero_sac(numero_apolice) from public.sac_apolices where apolice_id is null loop
    continue when r.num is null;
    select a.id into v_ap from public.apolices a where seguranca.numero_sac(a.numero_apolice) = r.num
     order by a.cancelada_em nulls first, a.fim_vigencia desc limit 1;
    continue when v_ap is null;
    update public.sac_documentos set apolice_id = v_ap where apolice_id is null and seguranca.numero_sac(numero_apolice) = r.num;
    update public.sac_apolices set apolice_id = v_ap where apolice_id is null and seguranca.numero_sac(numero_apolice) = r.num;
  end loop;

  -- Cria ou atualiza apólices: ativas (124) primeiro, depois o histórico de apólices/renovações (429).
  for r in
    select 'A' as fonte, a.id as sac_id, a.apolice_id, a.documento, a.nome, a.seguradora, a.produto, a.numero_apolice,
           a.inicio, a.fim, a.percentual_comissao, a.premio_liquido, a.corretores, a.contato
      from public.sac_apolices a
     where cardinality(a.usuarios) > 0 and a.numero_apolice is not null and a.inicio is not null and a.fim is not null
    union all
    select 'D', d.id, d.apolice_id, d.documento, d.nome, d.seguradora, d.produto, d.numero_apolice,
           d.inicio, d.fim, d.percentual_comissao, d.premio_liquido, d.corretores, '{}'::jsonb
      from public.sac_documentos d
     where d.tipo in ('NOVO', 'RENOVAÇÃO', 'RENOVACAO') and cardinality(d.usuarios) > 0
       and d.numero_apolice is not null and d.inicio is not null and d.fim is not null
       and not exists (select 1 from public.sac_apolices a
                        where seguranca.numero_sac(a.numero_apolice) = seguranca.numero_sac(d.numero_apolice))
  loop
    -- Divisão: só os nossos corretores; o resto da comissão fica com a Uniforte (parceiro).
    select coalesce(jsonb_agg(jsonb_build_object('corretor_id', x.u, 'percentual', x.p)), '[]'), coalesce(sum(x.p), 0)
      into v_corr, v_soma
      from (select (e ->> 'usuario_id')::uuid as u, round(sum((e ->> 'percentual')::numeric), 2) as p
              from jsonb_array_elements(r.corretores) e
             where e ->> 'usuario_id' is not null and coalesce((e ->> 'percentual')::numeric, 0) > 0
             group by 1) x;
    continue when jsonb_array_length(v_corr) = 0 or v_soma > 100;
    -- Consórcio não é apólice (a linha financeira saiu no Módulo 50): fica só nas comissões.
    continue when upper(coalesce(r.produto, '')) ~ 'CONSORC|CONS[OÓ]RCIO';

    v_ap := r.apolice_id;
    if v_ap is null then
      select a.id into v_ap from public.apolices a where seguranca.numero_sac(a.numero_apolice) = seguranca.numero_sac(r.numero_apolice) limit 1;
    end if;

    if v_ap is null then
      -- Seguradora: de-para da importação ou o primeiro nome igual.
      select destino_id into v_seg from public.importacao_de_para where tipo = 'seguradora' and upper(origem) = upper(trim(r.seguradora)) and acao = 'mapear';
      if v_seg is null then
        select s.id into v_seg from public.seguradoras s
         where seguranca.nome_seguradora_sac(s.nome) = seguranca.nome_seguradora_sac(r.seguradora)
         order by length(s.nome) limit 1;
      end if;
      -- Ramo: regra pelo produto do SAC, ou o ramo mais usado nas apólices já ligadas com esse produto.
      select rr.ramo_id into v_ramo from public.sac_ramos_regras rr where upper(r.produto) ~ rr.padrao order by rr.prioridade limit 1;
      if v_ramo is null then
        select a.ramo_id into v_ramo from public.sac_documentos d join public.apolices a on a.id = d.apolice_id
         where upper(d.produto) = upper(r.produto) group by a.ramo_id order by count(*) desc limit 1;
      end if;
      if v_seg is null then v_pend_seg := array_append(v_pend_seg, r.seguradora); continue; end if;
      if v_ramo is null then v_pend_ramo := array_append(v_pend_ramo, r.produto); continue; end if;

      -- Cliente: pelo CPF/CNPJ; se não existir, cria.
      v_cli := null;
      if r.documento is not null then
        select id into v_cli from public.clientes where documento = r.documento;
      end if;
      if v_cli is null then
        continue when r.documento is null or r.documento !~ '^[0-9A-Z]{11}$|^[0-9A-Z]{14}$' or length(trim(coalesce(r.nome, ''))) < 2;
        insert into public.clientes (tipo, nome, documento, status, corretor_responsavel_id, email, telefone, cep,
                                     logradouro, numero, complemento, bairro, cidade, uf, observacoes)
        values (case when length(r.documento) = 11 then 'pf' else 'pj' end, left(trim(r.nome), 200), r.documento, 'ativo',
                (v_corr -> 0 ->> 'corretor_id')::uuid,
                nullif(r.contato ->> 'email', ''), nullif(r.contato ->> 'telefone', ''),
                case when (r.contato ->> 'cep') ~ '^[0-9]{5}-[0-9]{3}$' then r.contato ->> 'cep' end,
                nullif(r.contato ->> 'logradouro', ''), nullif(r.contato ->> 'numero', ''),
                nullif(r.contato ->> 'complemento', ''), nullif(r.contato ->> 'bairro', ''),
                nullif(r.contato ->> 'cidade', ''),
                case when (r.contato ->> 'uf') ~ '^[A-Z]{2}$' then r.contato ->> 'uf' end,
                'Cadastrado a partir do SacWeb.')
        returning id into v_cli;
        v_clientes := v_clientes + 1;
      end if;

      insert into public.apolices (cliente_id, seguradora_id, ramo_id, parceiro_id, numero_apolice, tipo, inicio_vigencia,
                                   fim_vigencia, premio_liquido, percentual_comissao, percentual_parceiro, qtd_parcelas,
                                   observacoes, sac_atualizado_em)
      values (v_cli, v_seg, v_ramo, v_parceiro, trim(r.numero_apolice), 'individual', r.inicio, greatest(r.fim, r.inicio),
              greatest(coalesce(r.premio_liquido, 0), 0), least(greatest(coalesce(r.percentual_comissao, 0), 0), 100),
              round(100 - v_soma, 2), 1, left(format('Importada do SacWeb. Produto: %s.', r.produto), 3000), now())
      returning id into v_ap;
      v_novas := v_novas + 1;
    else
      update public.apolices set
        inicio_vigencia = r.inicio,
        fim_vigencia = greatest(r.fim, r.inicio),
        premio_liquido = case when coalesce(r.premio_liquido, 0) > 0 then r.premio_liquido else premio_liquido end,
        percentual_comissao = case when coalesce(r.percentual_comissao, 0) > 0 then least(r.percentual_comissao, 100) else percentual_comissao end,
        percentual_parceiro = round(100 - v_soma, 2),
        parceiro_id = coalesce(parceiro_id, v_parceiro),
        sac_atualizado_em = now()
      where id = v_ap
        and (inicio_vigencia, fim_vigencia, premio_liquido, percentual_comissao, percentual_parceiro, parceiro_id)
            is distinct from
            (r.inicio, greatest(r.fim, r.inicio),
             case when coalesce(r.premio_liquido, 0) > 0 then r.premio_liquido else premio_liquido end,
             case when coalesce(r.percentual_comissao, 0) > 0 then least(r.percentual_comissao, 100) else percentual_comissao end,
             round(100 - v_soma, 2), coalesce(parceiro_id, v_parceiro));
      if found then v_atualizadas := v_atualizadas + 1; end if;
      delete from public.apolice_corretores ac
       where ac.apolice_id = v_ap and not exists (select 1 from jsonb_array_elements(v_corr) c where (c ->> 'corretor_id')::uuid = ac.corretor_id);
    end if;

    insert into public.apolice_corretores (apolice_id, corretor_id, percentual)
    select v_ap, (c ->> 'corretor_id')::uuid, (c ->> 'percentual')::numeric from jsonb_array_elements(v_corr) c
    on conflict (apolice_id, corretor_id) do update set percentual = excluded.percentual
     where public.apolice_corretores.percentual is distinct from excluded.percentual;

    if r.fonte = 'A' then
      update public.sac_apolices set apolice_id = v_ap where id = r.sac_id;
    end if;
    update public.sac_documentos set apolice_id = v_ap
     where apolice_id is null and seguranca.numero_sac(numero_apolice) = seguranca.numero_sac(r.numero_apolice);
  end loop;

  -- Clientes das apólices ligadas
  update public.sac_documentos d set cliente_id = a.cliente_id from public.apolices a where d.apolice_id = a.id and d.cliente_id is distinct from a.cliente_id;
  update public.sac_apolices s set cliente_id = a.cliente_id from public.apolices a where s.apolice_id = a.id and s.cliente_id is distinct from a.cliente_id;

  -- Comissões: apólice pelo número (a mais recente com aquele número) e cliente dela
  update public.sac_comissoes k set apolice_id = x.id, cliente_id = x.cliente_id
    from (select distinct on (seguranca.numero_sac(numero_apolice)) seguranca.numero_sac(numero_apolice) num, id, cliente_id
            from public.apolices order by seguranca.numero_sac(numero_apolice), fim_vigencia desc) x
   where k.apolice_id is null and seguranca.numero_sac(k.numero_apolice) = x.num;
  update public.sac_comissoes_gestor k set apolice_id = x.id, cliente_id = x.cliente_id
    from (select distinct on (seguranca.numero_sac(numero_apolice)) seguranca.numero_sac(numero_apolice) num, id, cliente_id
            from public.apolices order by seguranca.numero_sac(numero_apolice), fim_vigencia desc) x
   where k.apolice_id is null and seguranca.numero_sac(k.numero_apolice) = x.num;
  update public.sac_cancelamentos k set apolice_id = x.id
    from (select distinct on (seguranca.numero_sac(numero_apolice)) seguranca.numero_sac(numero_apolice) num, id
            from public.apolices order by seguranca.numero_sac(numero_apolice), fim_vigencia desc) x
   where k.apolice_id is null and seguranca.numero_sac(k.numero_apolice) = x.num;

  -- Endossos (429): um por documento do SAC
  insert into public.endossos (apolice_id, numero_endosso, tipo, status, inicio_efeito, descricao, premio_endosso,
                               percentual_comissao, sac_chave)
  select d.apolice_id, nullif(ltrim(d.numero_endosso, '0'), ''), 'outro', 'emitido', d.inicio,
         left(format('Endosso do SacWeb (%s).', d.produto), 1000), coalesce(d.premio_liquido, 0),
         case when d.percentual_comissao between 0 and 100 then d.percentual_comissao end, d.chave
    from public.sac_documentos d
   where d.tipo = 'ENDOSSO' and d.apolice_id is not null
  on conflict (sac_chave) do nothing;
  get diagnostics v_endossos = row_count;

  -- Cancelamentos (320)
  update public.apolices a set cancelada_em = c.data_cancelamento
    from public.sac_cancelamentos c
   where c.apolice_id = a.id and c.data_cancelamento is not null and a.cancelada_em is null;
  get diagnostics v_cancel = row_count;

  return jsonb_build_object(
    'apolices_novas', v_novas, 'apolices_atualizadas', v_atualizadas, 'clientes_novos', v_clientes,
    'endossos', v_endossos, 'cancelamentos', v_cancel,
    'sem_seguradora', (select coalesce(jsonb_agg(distinct x), '[]') from unnest(v_pend_seg) x),
    'sem_ramo', (select coalesce(jsonb_agg(distinct x), '[]') from unnest(v_pend_ramo) x));
end;
$$;
revoke all on function public.sac_sincronizar() from public, anon;
grant execute on function public.sac_sincronizar() to authenticated;
