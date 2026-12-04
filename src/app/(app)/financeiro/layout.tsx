import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { NavegacaoFinanceiro } from '@/features/financeiro/componentes/navegacao-financeiro'

export default function LayoutFinanceiro({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Financeiro"
        descricao="Parcelas do cliente (prêmio) e comissões da corretora, sempre separadas."
      />
      <NavegacaoFinanceiro />
      {children}
    </div>
  )
}
