-- Módulo 50 (D190): a Bússola fica só com Início, Agenda, Clientes, Apólices, Metas, Jarvis e cadastros.
-- Saem de vez (backup completo entregue ao Guilherme antes): Prospecções/Comercial, Renovações,
-- Em Andamento, Sinistros, Faturamento, Consórcios/Crédito, Financeiro (parcelas e comissões),
-- Relatórios, a leitura de e-mails do Outlook (o Outlook fica só para a agenda) e o fluxo do seguro.
-- Clientes, apólices, endossos, documentos, agenda, tarefas, metas e auditoria ficam.

-- 1) Rotinas agendadas das áreas removidas --------------------------------------------------------
do $$
declare j text;
begin
  foreach j in array array['bussola-comercial-diaria', 'bussola-faturas-fila', 'bussola-financeiro-diaria',
                           'bussola-jornadas-diaria', 'bussola-relatorio-emails', 'bussola-renovacoes-diaria',
                           'bussola-renovacoes-mensal', 'bussola-sinistros-diaria'] loop
    if exists (select 1 from cron.job where jobname = j) then
      perform cron.unschedule(j);
    end if;
  end loop;
end $$;

-- 2) Gatilhos em tabelas que ficam ---------------------------------------------------------------
drop trigger if exists apolices_jornada on public.apolices;
drop trigger if exists apolices_oportunidade_ganha on public.apolices;
drop trigger if exists apolices_financeiro on public.apolices;
drop trigger if exists apolices_sincronizar_renovacao on public.apolices;
drop trigger if exists apolice_corretores_ratear on public.apolice_corretores;
drop trigger if exists endossos_financeiro on public.endossos;

-- 3) Funções das áreas removidas (antes das tabelas, para não sobrar nada apontando para elas) ----
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as assinatura
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where (n.nspname = 'public' and (p.proname like 'email\_%' or p.proname = any (array[
              'andamento_anotar', 'andamento_criar', 'andamento_excluir', 'andamento_excluir_movimento',
              'andamento_gravar_trecho', 'andamento_movimentos_sem_trecho', 'andamento_registrar_enviado',
              'andamento_situacao', 'andamento_vincular', 'andamentos_listar', 'buscar_comissoes', 'buscar_funil',
              'buscar_operacoes', 'buscar_parcelas', 'buscar_renovacoes', 'buscar_sinistros', 'calcular_estorno',
              'comissoes_consorcio_analise', 'consorcios_contemplacao', 'contar_andamentos', 'criar_renovacao',
              'desfazer_importacao', 'extrato_corretor', 'fatura_conferir_divergencia', 'fatura_fila_concluir',
              'fatura_fila_dispensar', 'fatura_fila_enfileirar', 'fatura_fila_proximos', 'fatura_registrar',
              'faturas_divergentes', 'faturas_do_mes', 'faturas_fila_aguardando', 'faturas_nao_identificadas',
              'ganhar_oportunidade', 'importar_comissoes', 'inadimplentes', 'indicadores_comercial',
              'indicadores_credito', 'indicadores_financeiro', 'indicadores_renovacoes', 'indicadores_sinistros',
              'jornada_marcar', 'marcar_faturas', 'oportunidades_carteira', 'painel_consorcios', 'regerar_parcelas',
              'registrar_estorno', 'relatorio', 'renovacao_anotar', 'renovacoes_proximas', 'renovacoes_reler_emails',
              'resolver_linha', 'resumo_faturamento', 'rotina_comercial', 'rotina_faturas_fila', 'rotina_financeiro',
              'rotina_jornadas', 'rotina_relatorio_emails', 'rotina_renovacoes', 'rotina_sinistros',
              'salvar_operacao'])))
        or (n.nspname = 'seguranca' and p.proname = any (array[
              'ajustar_cotacao', 'ajustar_operacao', 'andamento_de_email_recebido', 'andamento_registrar',
              'andamento_resolver', 'apos_sinistro', 'atualizar_totais_importacao', 'cliente_da_comissao',
              'cliente_da_comissao_credito', 'cliente_da_cotacao', 'cliente_da_operacao', 'cliente_da_oportunidade',
              'cliente_da_renovacao', 'cliente_do_sinistro', 'comissoes_apos_operacao', 'conciliar_linha',
              'criar_renovacao_interna', 'divergencia_apos_fatura', 'faturas_tem_trabalho', 'financeiro_apolice',
              'financeiro_averbacao', 'financeiro_endosso', 'financeiro_parcela', 'garantir_renovacoes_90_dias',
              'gerar_parcelas_apolice', 'historico_etapa_oportunidade', 'jornada_por_apolice', 'jornada_por_fatura',
              'limpar_faturas_fila', 'oportunidade_ganha_por_apolice', 'ratear_apos_comissao',
              'ratear_apos_comissao_credito', 'ratear_apos_divisao', 'ratear_apos_divisao_operacao',
              'ratear_comissao', 'ratear_comissao_credito', 'reavaliar_divergencias_apolice', 'registrar_jornada',
              'renovacao_fechar', 'renovacao_ler_movimento', 'sincronizar_comissoes_apolice',
              'sincronizar_comissoes_operacao', 'sincronizar_renovacao', 'ultimo_movimento_sinistro']))
  loop
    execute format('drop function %s cascade', f.assinatura);
  end loop;
end $$;

-- 4) Colunas que apontavam para as áreas removidas -------------------------------------------------
alter table public.tarefas drop column if exists oportunidade_id, drop column if exists operacao_id;
alter table public.compromissos drop column if exists oportunidade_id;
alter table public.documentos drop column if exists cotacao_id, drop column if exists sinistro_id,
  drop column if exists operacao_id;
alter table public.integracoes_outlook
  drop column if exists emails_ativo, drop column if exists emails_desde, drop column if exists emails_delta_link,
  drop column if exists emails_ultima_leitura, drop column if exists enviados_delta_link,
  drop column if exists faturas_entrada_delta_link, drop column if exists faturas_varredura_em,
  drop column if exists faturas_varredura_cursor;

-- 5) Tabelas (dados apagados de vez, com backup) --------------------------------------------------
drop table if exists
  public.andamento_movimentos, public.andamentos,
  public.renovacao_responsaveis, public.renovacoes,
  public.sinistro_andamentos, public.sinistro_checklist, public.checklist_sinistro_modelo, public.sinistros,
  public.tipos_sinistro,
  public.faturas_fila, public.faturas, public.averbacoes,
  public.importacao_linhas, public.importacoes_comissao, public.modelos_importacao,
  public.comissao_corretores, public.comissoes, public.parcelas, public.comissoes_informadas,
  public.oportunidade_etapas, public.cotacoes, public.oportunidades, public.regras_venda_cruzada,
  public.comissao_credito_corretores, public.comissoes_credito, public.operacao_corretores,
  public.operacoes_financeiras, public.produtos_financeiros, public.instituicoes_financeiras,
  public.emails_processados, public.modelos_leitura_email, public.jornada_etapas
  cascade;

delete from public.notificacoes where tipo in ('renovacao', 'parcela', 'sinistro', 'cotacao');
delete from public.importacao_registros
 where tabela in ('operacoes_financeiras', 'produtos_financeiros', 'instituicoes_financeiras');
delete from public.importacao_de_para where tipo = 'instituicao';
update public.preferencias_notificacao
   set tipos_desligados = array(select t from unnest(tipos_desligados) t
                                 where t not in ('renovacao', 'parcela', 'sinistro', 'cotacao'));

-- 6) Funções que ficam, reescritas sem as áreas removidas -----------------------------------------

-- Agenda: compromisso e tarefa não se ligam mais a oportunidade/consórcio.
create or replace function seguranca.ajustar_compromisso()
returns trigger
language plpgsql
set search_path to ''
as $$
begin
  if new.tipo = 'pessoal' then
    new.privado := true;
  end if;
  if new.privado then
    new.cliente_id := null;
  end if;
  if tg_op = 'INSERT' or (new.inicio, new.lembrete_minutos) is distinct from (old.inicio, old.lembrete_minutos) then
    new.lembrete_em := case when new.lembrete_minutos is null then null
                            else new.inicio - make_interval(mins => new.lembrete_minutos) end;
    new.lembrete_enviado := new.lembrete_em is null or new.lembrete_em < now() - interval '1 hour';
  end if;
  return new;
end;
$$;

create or replace function seguranca.proxima_tarefa_recorrente()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_proximo date;
begin
  if new.status <> 'concluida' or new.recorrencia = 'nenhuma' or new.prazo is null
     or (tg_op = 'UPDATE' and old.status = 'concluida') then
    return null;
  end if;
  v_proximo := (new.prazo + case new.recorrencia when 'diaria' then interval '1 day' when 'semanal' then interval '7 days'
                                                 when 'mensal' then interval '1 month' else interval '1 year' end)::date;
  if new.recorrencia_ate is not null and v_proximo > new.recorrencia_ate then
    return null;
  end if;
  insert into public.tarefas (titulo, descricao, responsavel_id, prazo, hora, prioridade, cliente_id, apolice_id,
                              recorrencia, recorrencia_ate, serie_id, criado_por)
  values (new.titulo, new.descricao, new.responsavel_id, v_proximo, new.hora, new.prioridade, new.cliente_id, new.apolice_id,
          new.recorrencia, new.recorrencia_ate, new.serie_id, new.criado_por)
  on conflict (serie_id, prazo) where serie_id is not null do nothing;
  return null;
end;
$$;

create or replace function public.outlook_aplicar_evento(p_usuario uuid, p jsonb)
returns text
language plpgsql
security definer
set search_path to ''
as $$
declare
  c public.compromissos;
  v_mod timestamptz := (p ->> 'modificado_em')::timestamptz;
begin
  select * into c from public.compromissos where dono_id = p_usuario and id_externo = p ->> 'id_externo';
  if coalesce((p ->> 'removido')::boolean, false) then
    if c.id is not null and not c.cancelado then
      update public.compromissos set cancelado = true, outlook_sincronizado_em = now() where id = c.id;
      return 'cancelado';
    end if;
    return 'ignorado';
  end if;
  if c.id is not null then
    if c.outlook_sincronizado_em is not null and c.atualizado_em > c.outlook_sincronizado_em then
      return 'local_pendente';
    end if;
    if v_mod is not null and c.outlook_modificado_em is not null and v_mod <= c.outlook_modificado_em then
      return 'sem_mudanca';
    end if;
    update public.compromissos
       set titulo = p ->> 'titulo', descricao = p ->> 'descricao', local = p ->> 'local', link = p ->> 'link',
           inicio = (p ->> 'inicio')::timestamptz, fim = (p ->> 'fim')::timestamptz,
           dia_inteiro = (p ->> 'dia_inteiro')::boolean,
           privado = (p ->> 'privado')::boolean or tipo = 'pessoal',
           cliente_id = case when (p ->> 'privado')::boolean then null else cliente_id end,
           cancelado = (p ->> 'cancelado')::boolean,
           lembrete_minutos = case when p ? 'lembrete_minutos' then (p ->> 'lembrete_minutos')::int else lembrete_minutos end,
           outlook_modificado_em = v_mod, outlook_sincronizado_em = now()
     where id = c.id;
    return 'atualizado';
  end if;
  if coalesce((p ->> 'cancelado')::boolean, false) then
    return 'ignorado';
  end if;
  insert into public.compromissos (dono_id, criado_por, titulo, descricao, tipo, privado, inicio, fim, dia_inteiro,
                                   local, link, id_externo, origem, outlook_modificado_em, outlook_sincronizado_em,
                                   lembrete_minutos)
  values (p_usuario, p_usuario, p ->> 'titulo', p ->> 'descricao', coalesce(p ->> 'tipo', 'evento'),
          (p ->> 'privado')::boolean, (p ->> 'inicio')::timestamptz, (p ->> 'fim')::timestamptz,
          (p ->> 'dia_inteiro')::boolean, p ->> 'local', p ->> 'link', p ->> 'id_externo', 'outlook', v_mod, now(),
          (p ->> 'lembrete_minutos')::int);
  return 'criado';
end;
$$;

-- Status do cliente: ativo quando tem apólice vigente (ou vencida há até 30 dias).
create or replace function seguranca.status_automatico_cliente(p_cliente uuid, p_atual text)
returns text
language sql
stable
security definer
set search_path to ''
as $$
  select case
    when exists (select 1 from public.apolices a
                  where a.cliente_id = p_cliente and a.cancelada_em is null
                    and a.fim_vigencia >= (now() at time zone 'America/Sao_Paulo')::date - 30)
    then 'ativo'
    when p_atual = 'prospect' then 'prospect'
    else 'inativo' end
$$;

create or replace function public.rotina_status_clientes()
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_status int;
begin
  if auth.uid() is not null and not seguranca.eh_admin() then
    raise exception 'Só o administrador roda a rotina manualmente.' using errcode = '42501';
  end if;
  perform set_config('app.origem', 'sistema', true);
  update public.clientes c
     set status = seguranca.status_automatico_cliente(c.id, c.status)
   where c.status is distinct from seguranca.status_automatico_cliente(c.id, c.status);
  get diagnostics v_status = row_count;
  return jsonb_build_object('status_alterados', v_status);
end;
$$;

create or replace function public.rotina_emails(p_tipo text)
returns boolean
language plpgsql
security definer
set search_path to ''
as $$
begin
  if auth.uid() is not null and not seguranca.eh_admin() then
    raise exception 'Só o administrador roda a rotina manualmente.' using errcode = '42501';
  end if;
  return case p_tipo
    when 'resumo_diario' then seguranca.chamar_app('/api/rotinas/resumo-diario')
    when 'lembretes' then seguranca.chamar_app('/api/rotinas/emails')
    else false end;
end;
$$;

-- Resumo diário por e-mail: a coluna da etapa da renovação fica vazia (mantida pela assinatura).
create or replace function public.emails_apolices_vencendo(p_inicio date, p_fim date)
returns table(id uuid, cliente text, ramo text, seguradora text, numero text, inicio_vigencia date, fim_vigencia date,
              premio_total numeric, corretores text, etapa_renovacao text, telefone text)
language sql
stable
security definer
set search_path to ''
as $$
  select a.id, c.nome, r.nome, s.nome, a.numero_apolice, a.inicio_vigencia, a.fim_vigencia, a.premio_total,
         (select string_agg(co.nome, ', ' order by co.nome)
            from public.cliente_corretores cc join public.corretores co on co.id = cc.corretor_id
           where cc.cliente_id = c.id),
         null::text,
         (select k.telefones[1] from public.contatos_cliente k where k.cliente_id = c.id order by k.principal desc, k.criado_em limit 1)
    from public.apolices a
    join public.clientes c on c.id = a.cliente_id
    join public.ramos r on r.id = a.ramo_id
    join public.seguradoras s on s.id = a.seguradora_id
   where a.cancelada_em is null and a.fim_vigencia between p_inicio and p_fim
   order by a.fim_vigencia, c.nome
$$;

create or replace function public.historico_apolice(p_apolice_id uuid)
returns table(criado_em timestamptz, acao text, tabela text, autor text, campos text[])
language sql
stable
security definer
set search_path to ''
as $$
  select a.criado_em, a.acao, a.tabela, p.nome,
    case when a.acao = 'update' then array(
      select k from jsonb_object_keys(a.dados_depois) k
      where k not in ('atualizado_em') and (a.dados_antes -> k) is distinct from (a.dados_depois -> k)
      order by k)
    end
  from public.auditoria a
  left join public.perfis p on p.id = a.usuario_id
  where seguranca.pode_ver_cliente(seguranca.cliente_da_apolice(p_apolice_id))
    and (
      (a.tabela = 'apolices' and a.registro_id = p_apolice_id::text)
      or (a.tabela in ('apolice_corretores', 'endossos', 'itens_apolice', 'coberturas')
          and coalesce(a.dados_depois, a.dados_antes) ->> 'apolice_id' = p_apolice_id::text)
    )
    and a.acao in ('insert', 'update', 'delete')
  order by a.criado_em desc
  limit 300;
$$;

create or replace function public.historico_cliente(p_cliente_id uuid)
returns table(criado_em timestamptz, acao text, tabela text, autor text, campos text[])
language sql
stable
security definer
set search_path to ''
as $$
  select a.criado_em, a.acao, a.tabela, p.nome,
    case when a.acao = 'update' then array(
      select k from jsonb_object_keys(a.dados_depois) k
      where k not in ('atualizado_em') and (a.dados_antes -> k) is distinct from (a.dados_depois -> k)
      order by k)
    end
  from public.auditoria a
  left join public.perfis p on p.id = a.usuario_id
  where seguranca.pode_ver_cliente(p_cliente_id)
    and (
      (a.tabela = 'clientes' and a.registro_id = p_cliente_id::text)
      or (a.tabela in ('contatos_cliente', 'enderecos_cliente', 'bens', 'anotacoes', 'documentos', 'apolices',
                       'tarefas', 'compromissos')
          and coalesce(a.dados_depois, a.dados_antes) ->> 'cliente_id' = p_cliente_id::text)
      or (a.tabela = 'vinculos_cliente' and p_cliente_id::text in (
            coalesce(a.dados_depois, a.dados_antes) ->> 'cliente_origem_id',
            coalesce(a.dados_depois, a.dados_antes) ->> 'cliente_destino_id'))
    )
    and a.acao in ('insert', 'update', 'delete')
  order by a.criado_em desc
  limit 300;
$$;

create or replace function public.vinculos_usuario(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
begin
  if not seguranca.eh_admin() then
    raise exception 'Só o administrador consulta isso.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'apolices', (select count(*) from public.apolice_corretores where corretor_id = p_id),
    'tarefas', (select count(*) from public.tarefas where responsavel_id = p_id),
    'clientes', (select count(*) from public.clientes where corretor_responsavel_id = p_id));
end;
$$;

create or replace function public.excluir_usuario(p_id uuid, p_destino uuid default null)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_admin uuid := auth.uid();
  v_alvo public.perfis;
  v_destino public.perfis;
  v_vinculos jsonb;
  v_total int;
begin
  if not (seguranca.usuario_ativo() and seguranca.eh_admin()) then
    raise exception 'Só o administrador exclui usuários.' using errcode = '42501';
  end if;
  select * into v_alvo from public.perfis where id = p_id for update;
  if v_alvo.id is null then raise exception 'Usuário não encontrado.' using errcode = 'P0002'; end if;
  if p_id = v_admin then raise exception 'Você não pode excluir a si mesmo.' using errcode = '23514'; end if;
  if v_alvo.papel = 'admin'
     and (select count(*) from public.perfis where papel = 'admin' and ativo and id <> p_id) = 0 then
    raise exception 'Não é possível excluir o último administrador.' using errcode = '23514';
  end if;

  v_vinculos := public.vinculos_usuario(p_id);
  select sum(value::int) into v_total from jsonb_each_text(v_vinculos);

  if v_total > 0 then
    if p_destino is null then
      raise exception 'Este usuário tem histórico. Escolha para quem transferir antes de excluir.' using errcode = '23514';
    end if;
    select * into v_destino from public.perfis where id = p_destino;
    if v_destino.id is null or not v_destino.ativo or p_destino = p_id then
      raise exception 'Escolha um usuário ativo, diferente do que será excluído.' using errcode = '23514';
    end if;

    -- Divisão das apólices: soma no destino quando ele já participa; senão, só troca o corretor.
    update public.apolice_corretores d set percentual = d.percentual + o.percentual
      from public.apolice_corretores o
     where o.corretor_id = p_id and d.corretor_id = p_destino and d.apolice_id = o.apolice_id;
    delete from public.apolice_corretores o
     where o.corretor_id = p_id
       and exists (select 1 from public.apolice_corretores d where d.apolice_id = o.apolice_id and d.corretor_id = p_destino);
    update public.apolice_corretores set corretor_id = p_destino where corretor_id = p_id;

    update public.tarefas set responsavel_id = p_destino where responsavel_id = p_id;
    update public.clientes set corretor_responsavel_id = p_destino where corretor_responsavel_id = p_id;
  end if;

  -- Compromissos futuros com cliente (não particulares) seguem para o destino; o resto sai com o usuário.
  if p_destino is not null then
    update public.compromissos set dono_id = p_destino
     where dono_id = p_id and not privado and not cancelado and inicio >= now() and cliente_id is not null;
  end if;

  insert into public.auditoria (usuario_id, acao, tabela, registro_id, dados_antes, dados_depois, origem)
  values (v_admin, 'exclusao_usuario', 'perfis', p_id::text,
          jsonb_build_object('nome', v_alvo.nome, 'email', v_alvo.email, 'papel', v_alvo.papel, 'vinculos', v_vinculos),
          jsonb_build_object('transferido_para', p_destino, 'transferido_para_nome', v_destino.nome),
          'web');

  delete from auth.users where id = p_id;

  return jsonb_build_object('vinculos', v_vinculos, 'transferido_para', v_destino.nome);
end;
$$;

-- Importação da planilha da Uniforte: só apólices (consórcios ficam de fora desde o Módulo 50).
create or replace function public.importar_itens(p_importacao uuid, p_itens jsonb, p_opcoes jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
set search_path to ''
as $$
declare
  v_resultado jsonb := '[]'::jsonb;
  it jsonb; c jsonb; a jsonb;
  v_linha int; v_cliente uuid; v_cliente_novo boolean; v_id uuid; v_bem uuid;
  v_responsavel uuid;
begin
  if not exists (select 1 from public.importacoes
                  where id = p_importacao and usuario_id = (select auth.uid()) and situacao = 'em_andamento') then
    raise exception 'Importação não encontrada ou já encerrada.' using errcode = '42501';
  end if;
  perform set_config('app.origem', 'importacao', true);

  for it in select x from jsonb_array_elements(p_itens) x loop
    v_linha := (it ->> 'linha')::int;
    c := it -> 'cliente';
    v_cliente := null; v_cliente_novo := false;
    begin
      if it ->> 'tipo' is distinct from 'apolice' then
        raise exception 'Tipo de item inválido.';
      end if;
      if nullif(c ->> 'documento', '') is not null then
        select id into v_cliente from public.clientes where documento = c ->> 'documento';
      else
        select id into v_cliente from public.clientes
         where documento is null and upper(nome) = upper(c ->> 'nome') limit 1;
      end if;

      v_responsavel := coalesce(((it -> 'corretores') -> 0 ->> 'corretor_id')::uuid, (select auth.uid()));
      if v_cliente is null then
        insert into public.clientes (tipo, nome, documento, data_nascimento, profissao, email, telefone, cep, logradouro,
                                     numero, complemento, bairro, cidade, uf, observacoes, corretor_responsavel_id, status)
        values (c ->> 'tipo', c ->> 'nome', nullif(c ->> 'documento', ''), (c ->> 'data_nascimento')::date,
                nullif(c ->> 'profissao', ''), nullif(c ->> 'email', ''), nullif(c ->> 'telefone', ''),
                nullif(c ->> 'cep', ''), nullif(c ->> 'logradouro', ''), nullif(c ->> 'numero', ''),
                nullif(c ->> 'complemento', ''), nullif(c ->> 'bairro', ''), nullif(c ->> 'cidade', ''),
                nullif(c ->> 'uf', ''), nullif(c ->> 'observacoes', ''), v_responsavel, 'ativo')
        returning id into v_cliente;
        v_cliente_novo := true;
        insert into public.importacao_registros values (p_importacao, 'clientes', v_cliente);
      else
        update public.clientes set
          data_nascimento = coalesce(data_nascimento, (c ->> 'data_nascimento')::date),
          profissao = coalesce(profissao, nullif(c ->> 'profissao', '')),
          email = coalesce(email, nullif(c ->> 'email', '')),
          telefone = coalesce(telefone, nullif(c ->> 'telefone', '')),
          cep = coalesce(cep, nullif(c ->> 'cep', '')),
          logradouro = coalesce(logradouro, nullif(c ->> 'logradouro', '')),
          numero = coalesce(numero, nullif(c ->> 'numero', '')),
          complemento = coalesce(complemento, nullif(c ->> 'complemento', '')),
          bairro = coalesce(bairro, nullif(c ->> 'bairro', '')),
          cidade = coalesce(cidade, nullif(c ->> 'cidade', '')),
          uf = coalesce(uf, nullif(c ->> 'uf', ''))
         where id = v_cliente
           and ((data_nascimento is null and c ->> 'data_nascimento' is not null)
             or (profissao is null and nullif(c ->> 'profissao', '') is not null)
             or (email is null and nullif(c ->> 'email', '') is not null)
             or (telefone is null and nullif(c ->> 'telefone', '') is not null)
             or (cep is null and nullif(c ->> 'cep', '') is not null)
             or (logradouro is null and nullif(c ->> 'logradouro', '') is not null)
             or (numero is null and nullif(c ->> 'numero', '') is not null)
             or (complemento is null and nullif(c ->> 'complemento', '') is not null)
             or (bairro is null and nullif(c ->> 'bairro', '') is not null)
             or (cidade is null and nullif(c ->> 'cidade', '') is not null)
             or (uf is null and nullif(c ->> 'uf', '') is not null));
      end if;

      a := it -> 'apolice';
      if exists (select 1 from public.apolices
                  where seguradora_id = (a ->> 'seguradora_id')::uuid
                    and upper(numero_apolice) = upper(a ->> 'numero_apolice')) then
        v_resultado := v_resultado || jsonb_build_object('linha', v_linha, 'situacao', 'pulada',
          'motivo', 'Apólice já cadastrada.', 'cliente', case when v_cliente_novo then 'novo' else 'existente' end);
        continue;
      end if;

      v_id := public.salvar_apolice(null, (a - 'seguradora_nome') || jsonb_build_object('cliente_id', v_cliente), it -> 'corretores');
      insert into public.importacao_registros values (p_importacao, 'apolices', v_id);

      if it -> 'veiculo' is not null and jsonb_typeof(it -> 'veiculo') = 'object' then
        v_bem := null;
        if nullif(it -> 'veiculo' ->> 'placa', '') is not null then
          select id into v_bem from public.bens where cliente_id = v_cliente and placa = it -> 'veiculo' ->> 'placa';
        end if;
        if v_bem is null then
          insert into public.bens (cliente_id, tipo, descricao, placa)
          values (v_cliente, 'veiculo', it -> 'veiculo' ->> 'descricao', nullif(it -> 'veiculo' ->> 'placa', ''))
          returning id into v_bem;
          insert into public.importacao_registros values (p_importacao, 'bens', v_bem);
        end if;
        insert into public.itens_apolice (apolice_id, bem_id, descricao)
        values (v_id, v_bem, it -> 'veiculo' ->> 'descricao');
      end if;

      v_resultado := v_resultado || jsonb_build_object('linha', v_linha, 'situacao', 'importada', 'motivo', null,
        'cliente', case when v_cliente_novo then 'novo' else 'existente' end);
    exception when others then
      raise exception 'Linha %: %', v_linha, sqlerrm using errcode = sqlstate;
    end;
  end loop;
  return v_resultado;
end;
$$;

create or replace function public.desfazer_importacao_planilha(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_imp public.importacoes;
  v_limite timestamptz;
  v_ap uuid[]; v_cli uuid[]; v_bens uuid[];
begin
  select * into v_imp from public.importacoes where id = p_id for update;
  if v_imp.id is null then raise exception 'Importação não encontrada.' using errcode = 'P0002'; end if;
  if not (seguranca.usuario_ativo() and (v_imp.usuario_id = auth.uid() or seguranca.eh_admin())) then
    raise exception 'Só quem fez a importação ou o administrador pode desfazer.' using errcode = '42501';
  end if;
  if v_imp.situacao = 'desfeita' then raise exception 'Esta importação já foi desfeita.' using errcode = '23514'; end if;
  perform set_config('app.origem', 'importacao', true);

  v_limite := coalesce(v_imp.concluida_em, now()) + interval '5 seconds';
  select coalesce(array_agg(registro_id) filter (where tabela = 'apolices'), '{}'),
         coalesce(array_agg(registro_id) filter (where tabela = 'clientes'), '{}'),
         coalesce(array_agg(registro_id) filter (where tabela = 'bens'), '{}')
    into v_ap, v_cli, v_bens
    from public.importacao_registros where importacao_id = p_id;

  if exists (select 1 from public.apolices where id = any (v_ap) and atualizado_em > v_limite)
     or exists (select 1 from public.endossos where apolice_id = any (v_ap))
     or exists (select 1 from public.clientes where id = any (v_cli) and atualizado_em > v_limite)
     or exists (select 1 from public.apolices where cliente_id = any (v_cli) and not (id = any (v_ap)))
  then
    raise exception 'Algo desta importação já foi alterado ou usado depois (apólice, endosso ou cliente). Ajuste à mão.'
      using errcode = '23514';
  end if;

  begin
    delete from public.apolices where id = any (v_ap);
    delete from public.bens b where b.id = any (v_bens)
      and not exists (select 1 from public.itens_apolice i where i.bem_id = b.id);
    delete from public.clientes where id = any (v_cli);
  exception when foreign_key_violation then
    raise exception 'Algum registro desta importação já está ligado a outro cadastro. Ajuste à mão.' using errcode = '23514';
  end;

  update public.importacoes set situacao = 'desfeita', desfeita_em = now(), desfeita_por = auth.uid() where id = p_id;
  return jsonb_build_object('apolices', cardinality(v_ap), 'clientes', cardinality(v_cli));
end;
$$;

-- Avisos no celular: sem os agrupamentos de renovação, parcela e cotação.
create or replace function public.push_preparar()
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_agora time := (now() at time zone 'America/Sao_Paulo')::time;
  v_saida jsonb := '[]'::jsonb;
  u record;
  g record;
  v_grupos jsonb;
  v_ids uuid[];
  v_qtd int;
begin
  update public.notificacoes set push_status = 'ignorada'
   where push_status = 'pendente' and enviar_push_apos < now() - interval '24 hours';

  update public.notificacoes n set push_status = 'ignorada'
    from public.perfis p
    left join public.preferencias_notificacao pr on pr.usuario_id = p.id
   where n.push_status = 'pendente' and p.id = n.usuario_id
     and (not p.ativo or coalesce(not pr.push_ativo, false) or n.tipo = any (coalesce(pr.tipos_desligados, '{}')));

  update public.notificacoes n set push_status = 'sem_aparelho'
   where n.push_status = 'pendente'
     and not exists (select 1 from public.push_inscricoes i where i.usuario_id = n.usuario_id);

  for u in
    select n.usuario_id
      from public.notificacoes n
      left join public.preferencias_notificacao pr on pr.usuario_id = n.usuario_id
     where n.push_status = 'pendente' and n.enviar_push_apos <= now()
       and not (pr.silencio_inicio is not null and (
             (pr.silencio_inicio <= pr.silencio_fim and v_agora >= pr.silencio_inicio and v_agora < pr.silencio_fim)
          or (pr.silencio_inicio > pr.silencio_fim and (v_agora >= pr.silencio_inicio or v_agora < pr.silencio_fim))))
     group by n.usuario_id
  loop
    v_grupos := '[]'::jsonb;
    for g in
      select coalesce(n.grupo, n.id::text) as grupo, n.tipo, array_agg(n.id order by n.criado_em) as ids,
             count(*)::int as qtd, min(n.titulo) as titulo, min(n.link) as link
        from public.notificacoes n
       where n.usuario_id = u.usuario_id and n.push_status = 'pendente' and n.enviar_push_apos <= now()
       group by coalesce(n.grupo, n.id::text), n.tipo
       order by min(n.criado_em)
    loop
      v_grupos := v_grupos || jsonb_build_array(jsonb_build_object(
        'ids', to_jsonb(g.ids),
        'titulo', case when g.qtd = 1 then g.titulo else format('%s avisos: %s', g.qtd, g.titulo) end,
        'link', case when g.qtd = 1 then g.link else '/notificacoes' end,
        'tag', g.grupo));
    end loop;

    if jsonb_array_length(v_grupos) > 3 then
      select array_agg(x.v::uuid), count(*)::int into v_ids, v_qtd
        from jsonb_array_elements(v_grupos) as e(v), jsonb_array_elements_text(e.v -> 'ids') as x(v);
      v_saida := v_saida || jsonb_build_array(jsonb_build_object(
        'usuario_id', u.usuario_id, 'ids', to_jsonb(v_ids),
        'titulo', format('Resumo: %s avisos novos', v_qtd), 'link', '/notificacoes', 'tag', 'resumo'));
    else
      select v_saida || coalesce(jsonb_agg(e.v || jsonb_build_object('usuario_id', u.usuario_id)), '[]'::jsonb)
        into v_saida from jsonb_array_elements(v_grupos) as e(v);
    end if;
  end loop;

  return jsonb_build_object(
    'mensagens', v_saida,
    'inscricoes', coalesce((
      select jsonb_agg(jsonb_build_object('usuario_id', i.usuario_id, 'endpoint', i.endpoint, 'p256dh', i.p256dh, 'auth', i.auth))
        from public.push_inscricoes i
       where i.usuario_id in (select (m ->> 'usuario_id')::uuid from jsonb_array_elements(v_saida) m)), '[]'::jsonb));
end;
$$;

-- Metas: prêmio novo, apólices novas, renovações (apólice ligada à anterior) e manual.
-- Comissão volta no Módulo 51, com os dados do SacWeb.
create or replace function public.valor_indicador(p_indicador text, p_usuario uuid, p_inicio date, p_fim date)
returns numeric
language sql
stable
set search_path to ''
as $$
  select round(coalesce(case p_indicador
    when 'premio_novo' then (
      select sum(a.premio_liquido * case when p_usuario is null then 1 else
               coalesce((select ac.percentual from public.apolice_corretores ac where ac.apolice_id = a.id and ac.corretor_id = p_usuario), 0)
               / nullif((select sum(x.percentual) from public.apolice_corretores x where x.apolice_id = a.id), 0) end)
        from public.apolices a
       where a.apolice_anterior_id is null and a.cancelada_em is null and a.inicio_vigencia between p_inicio and p_fim
         and (p_usuario is null or exists (select 1 from public.apolice_corretores ac where ac.apolice_id = a.id and ac.corretor_id = p_usuario)))
    when 'apolices_novas' then (
      select count(distinct a.id) from public.apolices a
        join public.apolice_corretores ac on ac.apolice_id = a.id
       where a.apolice_anterior_id is null and a.cancelada_em is null and a.inicio_vigencia between p_inicio and p_fim
         and (p_usuario is null or ac.corretor_id = p_usuario))
    when 'renovacoes' then (
      select count(distinct a.id) from public.apolices a
        join public.apolice_corretores ac on ac.apolice_id = a.id
       where a.apolice_anterior_id is not null and a.cancelada_em is null and a.inicio_vigencia between p_inicio and p_fim
         and (p_usuario is null or ac.corretor_id = p_usuario))
  end, 0), 2);
$$;
revoke all on function public.valor_indicador(text, uuid, date, date) from public, anon;
grant execute on function public.valor_indicador(text, uuid, date, date) to authenticated;

delete from public.metas where indicador not in ('premio_novo', 'apolices_novas', 'renovacoes', 'manual');
do $$
declare c text;
begin
  select conname into c from pg_constraint
   where conrelid = 'public.metas'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%indicador%';
  if c is not null then
    execute format('alter table public.metas drop constraint %I', c);
  end if;
end $$;
alter table public.metas add constraint metas_indicador_check
  check (indicador in ('premio_novo', 'apolices_novas', 'renovacoes', 'manual'));

-- Início por áreas: Meu dia, Clientes e Seguros.
create or replace function public.painel_areas()
returns jsonb
language sql
stable
set search_path to ''
as $$
  with hoje as (select (now() at time zone 'America/Sao_Paulo')::date as d),
  eu as (select auth.uid() as id)
  select jsonb_build_object(
    'dia', jsonb_build_object(
      'compromissos_hoje', (select count(*) from public.compromissos c, eu, hoje
                             where not c.cancelado
                               and (c.dono_id = eu.id or exists (select 1 from public.compromisso_participantes p
                                                                  where p.compromisso_id = c.id and p.usuario_id = eu.id))
                               and (c.inicio at time zone 'America/Sao_Paulo')::date <= hoje.d
                               and (c.fim at time zone 'America/Sao_Paulo')::date >= hoje.d),
      'tarefas_hoje', (select count(*) from public.tarefas t, eu, hoje
                        where t.responsavel_id = eu.id and t.status in ('aberta', 'em_andamento') and t.prazo = hoje.d),
      'tarefas_atrasadas', (select count(*) from public.tarefas t, eu, hoje
                             where t.responsavel_id = eu.id and t.status in ('aberta', 'em_andamento') and t.prazo < hoje.d)),
    'clientes', jsonb_build_object(
      'ativos', (select count(*) from public.clientes where status = 'ativo'),
      'aniversariantes', (select count(*) from hoje, public.aniversariantes(hoje.d, hoje.d + 6)),
      'sem_responsavel', (select count(*) from public.clientes where corretor_responsavel_id is null and status <> 'inativo')),
    'seguros', jsonb_build_object(
      'vigentes', (select count(*) from public.apolices a, hoje
                    where a.cancelada_em is null and a.inicio_vigencia <= hoje.d and a.fim_vigencia >= hoje.d),
      'vencendo_30d', (select count(*) from public.apolices a, hoje
                        where a.cancelada_em is null and a.fim_vigencia between hoje.d and hoje.d + 30
                          and not exists (select 1 from public.apolices n
                                           where n.apolice_anterior_id = a.id and n.cancelada_em is null)),
      'sem_numero', (select count(*) from public.apolices a
                      where a.cancelada_em is null and a.numero_apolice is null))
  );
$$;

create or replace function public.painel_inicio()
returns jsonb
language sql
stable
set search_path to ''
as $$
  with hoje as (select (now() at time zone 'America/Sao_Paulo')::date as d),
  eu as (select auth.uid() as id),
  minhas_tarefas as (
    select t.id, t.titulo, t.prazo, t.hora, t.prioridade, c.nome as cliente
      from public.tarefas t
      left join public.clientes c on c.id = t.cliente_id, eu, hoje
     where t.responsavel_id = eu.id and t.status in ('aberta', 'em_andamento')
       and t.prazo is not null and t.prazo <= hoje.d
  ),
  meus_compromissos as (
    select c.id, c.titulo, c.inicio, c.fim, c.dia_inteiro, c.tipo, c.local
      from public.compromissos c, eu, hoje
     where not c.cancelado
       and (c.dono_id = eu.id or exists (select 1 from public.compromisso_participantes p
                                          where p.compromisso_id = c.id and p.usuario_id = eu.id))
       and (c.inicio at time zone 'America/Sao_Paulo')::date <= hoje.d
       and (c.fim at time zone 'America/Sao_Paulo')::date >= hoje.d
  )
  select jsonb_build_object(
    'tarefas_atrasadas', (select count(*) from minhas_tarefas, hoje where prazo < hoje.d),
    'tarefas_hoje', (select count(*) from minhas_tarefas, hoje where prazo = hoje.d),
    'tarefas', coalesce((select jsonb_agg(to_jsonb(t) order by t.prazo, t.hora nulls last)
                           from (select * from minhas_tarefas order by prazo, hora nulls last limit 6) t), '[]'::jsonb),
    'compromissos', coalesce((select jsonb_agg(to_jsonb(c) order by c.dia_inteiro desc, c.inicio)
                                from (select * from meus_compromissos order by inicio limit 8) c), '[]'::jsonb)
  );
$$;

-- Modo TV: produção do período por corretor (parte de cada um no prêmio líquido).
create or replace function public.ranking_producao(p_inicio date, p_fim date)
returns table (chave text, rotulo text, quantidade bigint, valor numeric)
language sql
stable
set search_path to ''
as $$
  with base as (
    select a.id, a.premio_liquido, ac.corretor_id,
           ac.percentual / nullif(sum(ac.percentual) over (partition by a.id), 0) as parte
      from public.apolices a
      join public.apolice_corretores ac on ac.apolice_id = a.id
     where a.cancelada_em is null and a.inicio_vigencia between p_inicio and p_fim
  )
  select b.corretor_id::text, p.nome, count(distinct b.id), round(sum(coalesce(b.premio_liquido, 0) * coalesce(b.parte, 0)), 2)
    from base b
    join public.perfis p on p.id = b.corretor_id
   group by b.corretor_id, p.nome
   order by 4 desc nulls last
   limit 10;
$$;
revoke all on function public.ranking_producao(date, date) from public, anon;
grant execute on function public.ranking_producao(date, date) to authenticated;
