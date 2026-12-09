-- Módulo 22 — Tela inicial por áreas (Meu dia, Clientes, Vendas, Seguros, Crédito e Consórcio, Gestão)
-- e fim da tela "E-mails lidos": o relatório da leitura de e-mails sai do sistema (D139).

-- Números de cada área para a tela inicial. Meu dia é de quem está logado; as áreas mostram a
-- corretora toda (todos veem tudo, D-visibilidade). Roda com a sessão do usuário (RLS vale).
create or replace function public.painel_areas()
returns jsonb
language sql
stable
set search_path = ''
as $$
  with hoje as (select (now() at time zone 'America/Sao_Paulo')::date as d),
  mes as (select date_trunc('month', d)::date as ini,
                 (date_trunc('month', d) + interval '1 month - 1 day')::date as fim from hoje),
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
                             where t.responsavel_id = eu.id and t.status in ('aberta', 'em_andamento') and t.prazo < hoje.d),
      'oportunidades', (select count(*) from public.oportunidades o, eu
                         where o.corretor_id = eu.id and o.etapa not in ('ganha', 'perdida'))),
    'clientes', jsonb_build_object(
      'ativos', (select count(*) from public.clientes where status = 'ativo'),
      'aniversariantes', (select count(*) from public.clientes c, hoje
                           where c.data_nascimento is not null and c.status <> 'inativo'
                             and exists (select 1 from generate_series(0, 6) g(n)
                                          where to_char(hoje.d + g.n, 'MM-DD') = to_char(c.data_nascimento, 'MM-DD'))),
      'sem_responsavel', (select count(*) from public.clientes where corretor_responsavel_id is null and status <> 'inativo')),
    'vendas', jsonb_build_object(
      'renovacoes_30d', (select count(*) from public.renovacoes r join public.apolices a on a.id = r.apolice_id, hoje
                          where r.etapa in ('a_iniciar', 'em_cotacao', 'proposta_enviada')
                            and a.fim_vigencia between hoje.d - 15 and hoje.d + 30),
      'paradas', (select count(*) from public.oportunidades
                   where etapa not in ('ganha', 'perdida') and atualizado_em < now() - interval '7 days'),
      'abertas', (select count(*) from public.oportunidades where etapa not in ('ganha', 'perdida'))),
    'seguros', jsonb_build_object(
      'vigentes', (select count(*) from public.apolices a, hoje
                    where a.cancelada_em is null and a.inicio_vigencia <= hoje.d and a.fim_vigencia >= hoje.d),
      'sinistros_andamento', (select count(*) from public.sinistros where etapa not in ('indenizado', 'negado', 'encerrado')),
      'sinistros_documentacao', (select count(*) from public.sinistros where etapa in ('comunicado', 'documentacao'))),
    'credito', jsonb_build_object(
      'em_andamento', (select count(*) from public.operacoes_financeiras
                        where etapa in ('simulacao', 'documentacao', 'em_analise', 'aprovada')),
      'contratadas_mes', (select count(*) from public.operacoes_financeiras o, mes
                           where o.data_contratacao between mes.ini and mes.fim),
      'carta_mes', (select coalesce(sum(coalesce(o.valor_carta, o.valor_liberado, o.valor_solicitado)), 0)
                      from public.operacoes_financeiras o, mes
                     where o.data_contratacao between mes.ini and mes.fim)),
    'gestao', jsonb_build_object(
      'comissao_mes', (select coalesce(sum(valor_corretora), 0) from public.comissoes c, mes
                        where c.competencia = mes.ini and c.status <> 'cancelada')
                    + (select coalesce(sum(valor_corretora), 0) from public.comissoes_credito c, mes
                        where c.competencia = mes.ini and c.status <> 'cancelada'),
      'a_conferir', (select count(*) from public.comissoes c, mes
                      where (c.status = 'prevista' and c.competencia < mes.ini) or c.status = 'divergente')
                  + (select count(*) from public.comissoes_credito c, mes
                      where (c.status = 'prevista' and c.competencia < mes.ini) or c.status = 'divergente'),
      'parcelas_atrasadas', (select count(*) from public.parcelas where status = 'atrasada'))
  );
$$;
revoke all on function public.painel_areas() from public, anon;
grant execute on function public.painel_areas() to authenticated;

-- Relatório diário da leitura de e-mails: não avisa mais dentro do sistema (D139).
-- Mantém a retenção de 1 ano e o alerta de espaço de arquivos.
create or replace function public.rotina_relatorio_emails()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_exec bigint;
  v_usado bigint;
  u uuid;
begin
  if auth.uid() is not null and not seguranca.eh_admin() then
    raise exception 'Só o administrador roda a rotina manualmente.' using errcode = '42501';
  end if;
  insert into public.rotinas_execucoes (rotina) values ('relatorio_emails') returning id into v_exec;

  update public.emails_processados set relatado = true where not relatado;
  delete from public.emails_processados where criado_em < now() - interval '1 year';

  select coalesce(sum((metadata ->> 'size')::bigint), 0) into v_usado from storage.objects where bucket_id = 'documentos';
  if v_usado > 0.8 * 1024 * 1024 * 1024 then
    for u in select id from public.perfis where ativo and papel = 'admin' loop
      perform seguranca.notificar(u, 'sistema', 'Espaço de arquivos acima de 80%',
        format('Os documentos ocupam %s MB de 1024 MB do plano gratuito.', round(v_usado / 1048576.0)),
        '/documentos', format('espaco:80:%s', to_char(now(), 'YYYY-MM')), null, now());
    end loop;
  end if;

  update public.rotinas_execucoes
     set concluido_em = now(), status = 'sucesso', detalhes = '{}'::jsonb
   where id = v_exec;
  return '{}'::jsonb;
end;
$$;
revoke all on function public.rotina_relatorio_emails() from public, anon;
grant execute on function public.rotina_relatorio_emails() to authenticated;

-- Avisos antigos que apontavam para a tela que saiu.
delete from public.notificacoes where link = '/emails';
