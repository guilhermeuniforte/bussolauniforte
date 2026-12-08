-- Módulo 1.1 — Excluir usuário (Configurações → Usuários, só o admin).
-- Sem histórico: exclui direto. Com histórico (apólices, comissões, consórcios, oportunidades,
-- tarefas, sinistros, carteira de clientes): o admin escolhe para quem vai tudo; a transferência e a
-- exclusão acontecem na mesma transação. Excluir o login apaga em cascata o perfil, a conexão com o
-- Outlook (o token sai do Vault pelo trigger), compromissos particulares, notificações, metas e
-- atalhos pessoais. Fica na auditoria quem excluiu, quando, nome/e-mail e para quem foi o histórico.

alter table public.auditoria drop constraint if exists auditoria_acao_check;
alter table public.auditoria add constraint auditoria_acao_check check (acao in (
  'insert', 'update', 'delete', 'visualizacao_sensivel', 'login', 'logout', 'convite', 'ativacao',
  'desativacao', 'link_redefinicao', 'exclusao_usuario'));

-- O que está ligado ao usuário e impede a exclusão sem transferência.
create or replace function public.vinculos_usuario(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not seguranca.eh_admin() then
    raise exception 'Só o administrador consulta isso.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'apolices', (select count(*) from public.apolice_corretores where corretor_id = p_id),
    'comissoes', (select count(*) from public.comissao_corretores where corretor_id = p_id)
               + (select count(*) from public.comissao_credito_corretores where corretor_id = p_id),
    'consorcios', (select count(*) from public.operacao_corretores where corretor_id = p_id),
    'oportunidades', (select count(*) from public.oportunidades where corretor_id = p_id),
    'tarefas', (select count(*) from public.tarefas where responsavel_id = p_id),
    'sinistros', (select count(*) from public.sinistros where responsavel_id = p_id),
    'clientes', (select count(*) from public.clientes where corretor_responsavel_id = p_id));
end;
$$;
revoke all on function public.vinculos_usuario(uuid) from public, anon;
grant execute on function public.vinculos_usuario(uuid) to authenticated;

create or replace function public.excluir_usuario(p_id uuid, p_destino uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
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

    -- Divisões de comissão já geradas (inclusive recebidas): soma na linha do destino quando ele
    -- já participa daquela comissão; senão, só troca o corretor.
    update public.comissao_corretores d
       set percentual = d.percentual + o.percentual, valor = d.valor + o.valor
      from public.comissao_corretores o
     where o.corretor_id = p_id and d.corretor_id = p_destino and d.comissao_id = o.comissao_id;
    delete from public.comissao_corretores o
     where o.corretor_id = p_id
       and exists (select 1 from public.comissao_corretores d where d.comissao_id = o.comissao_id and d.corretor_id = p_destino);
    update public.comissao_corretores set corretor_id = p_destino where corretor_id = p_id;

    update public.comissao_credito_corretores d
       set percentual = d.percentual + o.percentual, valor = d.valor + o.valor
      from public.comissao_credito_corretores o
     where o.corretor_id = p_id and d.corretor_id = p_destino and d.comissao_id = o.comissao_id;
    delete from public.comissao_credito_corretores o
     where o.corretor_id = p_id
       and exists (select 1 from public.comissao_credito_corretores d where d.comissao_id = o.comissao_id and d.corretor_id = p_destino);
    update public.comissao_credito_corretores set corretor_id = p_destino where corretor_id = p_id;

    -- Divisão das apólices e consórcios (os triggers refazem o rateio das comissões previstas).
    update public.apolice_corretores d set percentual = d.percentual + o.percentual
      from public.apolice_corretores o
     where o.corretor_id = p_id and d.corretor_id = p_destino and d.apolice_id = o.apolice_id;
    delete from public.apolice_corretores o
     where o.corretor_id = p_id
       and exists (select 1 from public.apolice_corretores d where d.apolice_id = o.apolice_id and d.corretor_id = p_destino);
    update public.apolice_corretores set corretor_id = p_destino where corretor_id = p_id;

    update public.operacao_corretores d set percentual = d.percentual + o.percentual
      from public.operacao_corretores o
     where o.corretor_id = p_id and d.corretor_id = p_destino and d.operacao_id = o.operacao_id;
    delete from public.operacao_corretores o
     where o.corretor_id = p_id
       and exists (select 1 from public.operacao_corretores d where d.operacao_id = o.operacao_id and d.corretor_id = p_destino);
    update public.operacao_corretores set corretor_id = p_destino where corretor_id = p_id;

    update public.oportunidades set corretor_id = p_destino where corretor_id = p_id;
    update public.tarefas set responsavel_id = p_destino where responsavel_id = p_id;
    update public.sinistros set responsavel_id = p_destino where responsavel_id = p_id;
    update public.clientes set corretor_responsavel_id = p_destino where corretor_responsavel_id = p_id;
  end if;

  -- Responsáveis por renovações seguem para o destino (se houver).
  if p_destino is not null then
    insert into public.renovacao_responsaveis (renovacao_id, corretor_id)
    select renovacao_id, p_destino from public.renovacao_responsaveis where corretor_id = p_id
    on conflict do nothing;
    -- Compromissos futuros de trabalho (com cliente ou oportunidade, não particulares) seguem
    -- para o destino; o resto da agenda dele sai junto com o usuário.
    update public.compromissos set dono_id = p_destino
     where dono_id = p_id and not privado and not cancelado and inicio >= now()
       and (cliente_id is not null or oportunidade_id is not null);
  end if;

  insert into public.auditoria (usuario_id, acao, tabela, registro_id, dados_antes, dados_depois, origem)
  values (v_admin, 'exclusao_usuario', 'perfis', p_id::text,
          jsonb_build_object('nome', v_alvo.nome, 'email', v_alvo.email, 'papel', v_alvo.papel, 'vinculos', v_vinculos),
          jsonb_build_object('transferido_para', p_destino, 'transferido_para_nome', v_destino.nome),
          'web');

  -- Apagar o login apaga o perfil e o que é só dele (cascata).
  delete from auth.users where id = p_id;

  return jsonb_build_object('vinculos', v_vinculos, 'transferido_para', v_destino.nome);
end;
$$;
revoke all on function public.excluir_usuario(uuid, uuid) from public, anon;
grant execute on function public.excluir_usuario(uuid, uuid) to authenticated;
