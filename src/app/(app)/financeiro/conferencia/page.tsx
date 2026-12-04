import { Suspense } from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { Badge } from '@/components/ui/badge'
import { CarregandoLista, EstadoVazio } from '@/components/padroes/estados'
import { contextoClientes } from '@/features/clientes/dados'
import {
  ImportarArquivo,
  type ModeloOpcao,
} from '@/features/financeiro/componentes/importar-arquivo'
import { formatarDataHora, formatarMoeda } from '@/lib/formatadores'

export const metadata: Metadata = { title: 'Conferência de comissões' }

async function Conteudo() {
  const { supabase } = await contextoClientes()
  const [modelos, seguradoras, importacoes] = await Promise.all([
    supabase
      .from('modelos_importacao')
      .select('id, nome, origem, seguradora_id, linha_cabecalho, mapeamento')
      .order('nome'),
    supabase.from('seguradoras').select('id, nome').order('nome'),
    supabase
      .from('importacoes_comissao')
      .select(
        'id, arquivo_nome, total_linhas, casadas, divergentes, pendentes, valor_total, desfeita_em, criado_em, modelos_importacao(nome), perfis(nome)',
      )
      .order('criado_em', { ascending: false })
      .limit(40),
  ])
  const lista = importacoes.data ?? []
  return (
    <div className="space-y-6">
      <ImportarArquivo
        modelos={(modelos.data ?? []) as ModeloOpcao[]}
        seguradoras={seguradoras.data ?? []}
      />
      <section className="space-y-3">
        <h2 className="font-semibold">Arquivos importados</h2>
        {lista.length === 0 ? (
          <EstadoVazio
            titulo="Nenhum arquivo importado ainda"
            descricao="Importe o Mapa de Comissão da Uniforte ou o extrato de uma seguradora."
          />
        ) : (
          <ul className="divide-border border-border bg-card rounded-cartao divide-y overflow-hidden border">
            {lista.map((i) => (
              <li key={i.id}>
                <Link
                  href={`/financeiro/conferencia/${i.id}`}
                  className="hover:bg-muted focus-visible:bg-muted flex flex-wrap items-center gap-3 px-4 py-3 focus-visible:outline-none"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{i.arquivo_nome}</span>
                    <span className="text-muted-foreground block text-xs">
                      {[i.modelos_importacao?.nome, formatarDataHora(i.criado_em), i.perfis?.nome]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </span>
                  <span className="text-right text-xs">
                    <span className="block tabular-nums">{formatarMoeda(i.valor_total)}</span>
                    <span className="text-muted-foreground">{i.total_linhas} linha(s)</span>
                  </span>
                  {i.desfeita_em ? (
                    <Badge>Desfeita</Badge>
                  ) : (
                    <span className="flex gap-1">
                      <Badge tom="ok">{i.casadas} conferida(s)</Badge>
                      {i.divergentes > 0 && (
                        <Badge tom="atencao">{i.divergentes} com diferença</Badge>
                      )}
                      {i.pendentes > 0 && <Badge tom="erro">{i.pendentes} para revisar</Badge>}
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

export default function PaginaConferencia() {
  return (
    <Suspense fallback={<CarregandoLista />}>
      <Conteudo />
    </Suspense>
  )
}
