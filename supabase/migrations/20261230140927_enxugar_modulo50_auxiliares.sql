-- Módulo 50 (D190), complemento: funções auxiliares que só serviam às áreas removidas
-- (faturamento, leitura de e-mails, renovações, sinistros, financeiro, comercial e consórcios).
-- Sem "cascade": se algo ainda usar uma delas, a migration falha em vez de apagar junto.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as assinatura
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where (n.nspname = 'public' and p.proname in ('fatura_achar_no_email', 'painel_faturamento'))
        or (n.nspname = 'seguranca' and p.proname in (
              'apolices_faturaveis', 'competencia_fatura', 'vencimento_fatura', 'normalizar_numero',
              'ajustar_comissao', 'ajustar_comissao_credito', 'ajustar_oportunidade', 'ajustar_parcela',
              'ajustar_renovacao', 'ajustar_sinistro', 'conferir_averbacao', 'decisao_renovacao',
              'marcar_autor_checklist', 'ordem_jornada', 'validar_divisao_operacao', 'assunto_limpo',
              'nomes_das_caixas', 'mascarar_cartao', 'cliente_por_nome', 'chaves_nome'))
     order by case when p.proname in ('fatura_achar_no_email', 'painel_faturamento', 'cliente_por_nome') then 0 else 1 end
  loop
    execute format('drop function %s', f.assinatura);
  end loop;
end $$;
