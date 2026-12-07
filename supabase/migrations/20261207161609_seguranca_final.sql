-- Módulo 17 — Segurança e produção: revisão final.
-- 1) Índices nas chaves estrangeiras que não tinham (exclusões e junções sem varrer a tabela).
-- 2) Funções auxiliares sem acesso anônimo (não davam acesso a dados, mas não precisam ser públicas).
-- 3) Retenção da auditoria (LGPD, D12): registros com mais de 5 anos são apagados; acessos a dados
--    sensíveis e logins, com mais de 2 anos. Roda junto com as outras limpezas, todo dia.

create index if not exists anotacoes_autor_id_fk_idx on public.anotacoes (autor_id);
create index if not exists apolices_criado_por_fk_idx on public.apolices (criado_por);
create index if not exists apolices_parceiro_id_fk_idx on public.apolices (parceiro_id);
create index if not exists apolices_produto_id_fk_idx on public.apolices (produto_id);
create index if not exists apolices_ramo_id_fk_idx on public.apolices (ramo_id);
create index if not exists clientes_criado_por_fk_idx on public.clientes (criado_por);
create index if not exists coberturas_excluida_endosso_id_fk_idx on public.coberturas (excluida_endosso_id);
create index if not exists coberturas_incluida_endosso_id_fk_idx on public.coberturas (incluida_endosso_id);
create index if not exists coberturas_item_id_fk_idx on public.coberturas (item_id);
create index if not exists coberturas_substitui_cobertura_id_fk_idx on public.coberturas (substitui_cobertura_id);
create index if not exists comissoes_criado_por_fk_idx on public.comissoes (criado_por);
create index if not exists comissoes_parcela_id_fk_idx on public.comissoes (parcela_id);
create index if not exists compromissos_criado_por_fk_idx on public.compromissos (criado_por);
create index if not exists compromissos_oportunidade_id_fk_idx on public.compromissos (oportunidade_id);
create index if not exists cotacoes_criado_por_fk_idx on public.cotacoes (criado_por);
create index if not exists cotacoes_produto_id_fk_idx on public.cotacoes (produto_id);
create index if not exists cotacoes_seguradora_id_fk_idx on public.cotacoes (seguradora_id);
create index if not exists documento_versoes_enviado_por_fk_idx on public.documento_versoes (enviado_por);
create index if not exists documentos_endosso_id_fk_idx on public.documentos (endosso_id);
create index if not exists documentos_enviado_por_fk_idx on public.documentos (enviado_por);
create index if not exists documentos_excluido_por_fk_idx on public.documentos (excluido_por);
create index if not exists endossos_criado_por_fk_idx on public.endossos (criado_por);
create index if not exists importacoes_comissao_criado_por_fk_idx on public.importacoes_comissao (criado_por);
create index if not exists importacoes_comissao_modelo_id_fk_idx on public.importacoes_comissao (modelo_id);
create index if not exists itens_apolice_excluido_endosso_id_fk_idx on public.itens_apolice (excluido_endosso_id);
create index if not exists itens_apolice_incluido_endosso_id_fk_idx on public.itens_apolice (incluido_endosso_id);
create index if not exists itens_apolice_substitui_item_id_fk_idx on public.itens_apolice (substitui_item_id);
create index if not exists jarvis_atalhos_criado_por_fk_idx on public.jarvis_atalhos (criado_por);
create index if not exists jarvis_atalhos_usuario_id_fk_idx on public.jarvis_atalhos (usuario_id);
create index if not exists meta_lancamentos_usuario_id_fk_idx on public.meta_lancamentos (usuario_id);
create index if not exists metas_criado_por_fk_idx on public.metas (criado_por);
create index if not exists modelos_importacao_criado_por_fk_idx on public.modelos_importacao (criado_por);
create index if not exists modelos_importacao_seguradora_id_fk_idx on public.modelos_importacao (seguradora_id);
create index if not exists operacoes_financeiras_bem_id_fk_idx on public.operacoes_financeiras (bem_id);
create index if not exists operacoes_financeiras_criado_por_fk_idx on public.operacoes_financeiras (criado_por);
create index if not exists oportunidade_etapas_usuario_id_fk_idx on public.oportunidade_etapas (usuario_id);
create index if not exists oportunidades_apolice_id_fk_idx on public.oportunidades (apolice_id);
create index if not exists oportunidades_apolice_origem_id_fk_idx on public.oportunidades (apolice_origem_id);
create index if not exists oportunidades_criado_por_fk_idx on public.oportunidades (criado_por);
create index if not exists oportunidades_ramo_id_fk_idx on public.oportunidades (ramo_id);
create index if not exists outlook_exclusoes_usuario_id_fk_idx on public.outlook_exclusoes (usuario_id);
create index if not exists parcelas_endosso_id_fk_idx on public.parcelas (endosso_id);
create index if not exists regras_venda_cruzada_ramo_sugerido_id_fk_idx on public.regras_venda_cruzada (ramo_sugerido_id);
create index if not exists renovacoes_criado_por_fk_idx on public.renovacoes (criado_por);
create index if not exists sinistro_andamentos_usuario_id_fk_idx on public.sinistro_andamentos (usuario_id);
create index if not exists sinistro_checklist_atualizado_por_fk_idx on public.sinistro_checklist (atualizado_por);
create index if not exists sinistro_checklist_documento_id_fk_idx on public.sinistro_checklist (documento_id);
create index if not exists sinistros_criado_por_fk_idx on public.sinistros (criado_por);
create index if not exists sinistros_item_id_fk_idx on public.sinistros (item_id);
create index if not exists sinistros_tipo_sinistro_id_fk_idx on public.sinistros (tipo_sinistro_id);
create index if not exists tarefas_apolice_id_fk_idx on public.tarefas (apolice_id);
create index if not exists tarefas_concluida_por_fk_idx on public.tarefas (concluida_por);
create index if not exists tarefas_criado_por_fk_idx on public.tarefas (criado_por);
create index if not exists tarefas_operacao_id_fk_idx on public.tarefas (operacao_id);
create index if not exists tarefas_oportunidade_id_fk_idx on public.tarefas (oportunidade_id);

-- 2) Funções auxiliares: só usuários logados (e as rotinas do sistema).
revoke all on function public.situacao(public.apolices) from public, anon;
grant execute on function public.situacao(public.apolices) to authenticated, service_role;
revoke all on function seguranca.cliente_do_caminho(text) from public, anon;
grant execute on function seguranca.cliente_do_caminho(text) to authenticated, service_role;
revoke all on function seguranca.normalizar_numero(text) from public, anon;
grant execute on function seguranca.normalizar_numero(text) to authenticated, service_role;

-- 3) Retenção da auditoria. Continua imutável: ninguém altera, e ninguém apaga (nem a chave secreta,
-- que não tem permissão de DELETE). A única exceção é a rotina abaixo, que liga uma marca só dentro
-- da própria transação e só consegue apagar registros com mais de 2 anos.
create or replace function seguranca.bloquear_alteracao_auditoria()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' and current_setting('bussola.retencao_auditoria', true) = 'ligada'
     and old.criado_em < now() - interval '2 years' then
    return old;
  end if;
  raise exception 'A auditoria não pode ser alterada nem apagada.';
end;
$$;

create or replace function seguranca.aplicar_retencao_auditoria()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_apagados int;
begin
  perform set_config('bussola.retencao_auditoria', 'ligada', true);
  delete from public.auditoria
   where criado_em < now() - interval '5 years'
      or (acao in ('visualizacao_sensivel', 'login', 'logout') and criado_em < now() - interval '2 years');
  get diagnostics v_apagados = row_count;
  perform set_config('bussola.retencao_auditoria', '', true);
  return v_apagados;
end;
$$;
revoke all on function seguranca.aplicar_retencao_auditoria() from public, anon, authenticated;
comment on function seguranca.aplicar_retencao_auditoria() is
  'LGPD (D12/D121): auditoria guardada por 5 anos; acessos a dados sensíveis e logins por 2 anos.';

select cron.schedule('bussola-retencao-auditoria', '30 9 * * *', $$select seguranca.aplicar_retencao_auditoria()$$);
