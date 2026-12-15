import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { NavegacaoCadastros } from '@/features/cadastros/componentes/navegacao-cadastros'

export default function LayoutCadastros({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Cadastros"
        voltarPara="/configuracoes"
        descricao="Seguradoras, ramos, produtos, parceiros, corretores, regras de comissão e tipos de documento usados no resto do sistema."
      />
      <NavegacaoCadastros />
      {children}
    </div>
  )
}
