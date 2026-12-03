import { Suspense } from 'react'
import type { Metadata } from 'next'
import { HardDrive } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { CarregandoLista } from '@/components/padroes/estados'
import { FiltrosDocumentos } from '@/features/documentos/componentes/filtros-documentos'
import { ListaDocumentos } from '@/features/documentos/componentes/lista-documentos'
import { buscarDocumentos, listarTipos, POR_PAGINA_DOCS } from '@/features/documentos/dados'
import { contextoClientes } from '@/features/clientes/dados'
import { LIMITE_GRATIS, tamanhoLegivel } from '@/lib/storage'

export const metadata: Metadata = { title: 'Documentos' }

type Params = Promise<Record<string, string | string[] | undefined>>
const texto = (v: string | string[] | undefined) => (typeof v === 'string' ? v : undefined)

const VAZIO: Record<string, { titulo: string; descricao?: string }> = {
  ativos: {
    titulo: 'Nenhum documento',
    descricao: 'Os documentos são enviados na ficha de cada cliente, na aba Documentos.',
  },
  vencendo: { titulo: 'Nada vencendo nos próximos 30 dias' },
  vencidos: { titulo: 'Nenhum documento vencido' },
  lixeira: { titulo: 'Lixeira vazia', descricao: 'Documentos excluídos ficam aqui por 30 dias.' },
  guarda: {
    titulo: 'Nada passou do prazo de guarda',
    descricao: 'Clientes inativos com documentos de mais de 7 anos aparecem aqui.',
  },
}

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const p = await searchParams
  const { supabase, ehAdmin } = await contextoClientes()
  const situacao = texto(p.situacao) ?? 'ativos'
  const [{ linhas, total, pagina }, tipos, { data: espaco }] = await Promise.all([
    buscarDocumentos(supabase, {
      busca: texto(p.busca),
      tipo: texto(p.tipo),
      situacao,
      cliente: texto(p.cliente),
      pagina: Number(texto(p.pagina) ?? 1) || 1,
    }),
    listarTipos(supabase),
    supabase.rpc('espaco_documentos'),
  ])
  const usado = Number(espaco ?? 0)
  const pct = Math.round((usado / LIMITE_GRATIS) * 100)
  return (
    <div className="space-y-4">
      {ehAdmin && pct >= 80 && (
        <Alert tom={pct >= 95 ? 'erro' : 'atencao'}>
          Os arquivos já ocupam {tamanhoLegivel(usado)} de 1 GB do plano grátis ({pct}%). Hora de
          esvaziar a lixeira ou planejar a troca para o Cloudflare R2.
        </Alert>
      )}
      {situacao === 'guarda' && (
        <Alert tom="info">
          Política de guarda (LGPD): 7 anos. A exclusão é manual: mova para a lixeira o que não
          precisa mais ser guardado.
        </Alert>
      )}
      <FiltrosDocumentos
        tipos={tipos}
        ehAdmin={ehAdmin}
        total={total}
        pagina={pagina}
        porPagina={POR_PAGINA_DOCS}
      />
      <ListaDocumentos
        documentos={linhas}
        tipos={tipos}
        ehAdmin={ehAdmin}
        mostrarCliente
        vazio={VAZIO[situacao] ?? VAZIO.ativos}
      />
      <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
        <HardDrive className="size-3.5" aria-hidden /> Espaço usado: {tamanhoLegivel(usado)} de 1 GB
      </p>
    </div>
  )
}

export default function PaginaDocumentos({ searchParams }: { searchParams: Params }) {
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Documentos"
        descricao="Todos os arquivos dos clientes: apólices, CNH, CRLV, contratos e mais."
      />
      <Suspense fallback={<CarregandoLista />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
