'use client'

import { useRouter } from 'next/navigation'
import { Badge } from '@/components/ui/badge'
import { EstadoVazio } from '@/components/padroes/estados'
import { TabelaDados, type ColunaTabela } from '@/components/padroes/tabela-dados'
import { formatarData, formatarMoeda } from '@/lib/formatadores'
import { STATUS_ENDOSSO, TIPOS_ENDOSSO, TOM_ENDOSSO } from '../esquemas'

export type LinhaEndosso = {
  id: string
  numero_endosso: string | null
  tipo: string
  status: string
  data_emissao: string | null
  inicio_efeito: string | null
  premio_endosso: number
  apolice_id: string
  numero_apolice: string | null
  cliente: string
  seguradora: string
  ramo: string
}

const rotulo = <T extends Record<string, string>>(mapa: T, k: string) =>
  (mapa as Record<string, string>)[k] ?? k

const COLUNAS: ColunaTabela<LinhaEndosso>[] = [
  {
    chave: 'cliente',
    titulo: 'Cliente',
    valor: (l) => l.cliente.toLowerCase(),
    texto: (l) => l.cliente,
    celula: (l) => <span className="font-medium">{l.cliente}</span>,
  },
  {
    chave: 'apolice',
    titulo: 'Apólice',
    valor: (l) => l.numero_apolice ?? '',
    texto: (l) => `${l.ramo} ${l.numero_apolice ?? ''} ${l.seguradora}`,
    celula: (l) => (
      <span>
        {l.ramo} {l.numero_apolice ?? 's/ nº'}
        <span className="text-muted-foreground block text-xs">{l.seguradora}</span>
      </span>
    ),
  },
  {
    chave: 'numero',
    titulo: 'Endosso',
    valor: (l) => l.numero_endosso ?? '',
    texto: (l) => l.numero_endosso ?? '—',
  },
  { chave: 'tipo', titulo: 'Tipo', valor: (l) => rotulo(TIPOS_ENDOSSO, l.tipo) },
  {
    chave: 'efeito',
    titulo: 'Início do efeito',
    valor: (l) => l.inicio_efeito ?? l.data_emissao ?? '',
    texto: (l) => {
      const d = l.inicio_efeito ?? l.data_emissao
      return d ? formatarData(d) : '—'
    },
  },
  {
    chave: 'premio',
    titulo: 'Prêmio',
    valor: (l) => Number(l.premio_endosso),
    texto: (l) => formatarMoeda(Number(l.premio_endosso)),
    alinhar: 'direita',
  },
  {
    chave: 'status',
    titulo: 'Situação',
    valor: (l) => rotulo(STATUS_ENDOSSO, l.status),
    celula: (l) => (
      <Badge tom={TOM_ENDOSSO[l.status as keyof typeof TOM_ENDOSSO] ?? 'neutro'}>
        {rotulo(STATUS_ENDOSSO, l.status)}
      </Badge>
    ),
  },
]

/** Aba Endossos da tela de apólices, em ordem alfabética do cliente. */
export function ListaEndossos({ linhas }: { linhas: LinhaEndosso[] }) {
  const router = useRouter()
  return (
    <TabelaDados
      linhas={linhas}
      colunas={COLUNAS}
      chaveLinha={(l) => l.id}
      buscaPlaceholder="Buscar por cliente, apólice ou endosso…"
      nomeArquivo="endossos"
      porPagina={30}
      filtros={[
        {
          chave: 'status',
          titulo: 'Situação',
          opcoes: Object.values(STATUS_ENDOSSO).map((r) => ({ valor: r, rotulo: r })),
        },
      ]}
      aoClicarLinha={(l) => router.push(`/apolices/${l.apolice_id}?aba=endossos`)}
      vazio={
        <EstadoVazio
          titulo="Nenhum endosso"
          descricao="Os endossos são lançados dentro de cada apólice, na aba Endossos."
        />
      }
    />
  )
}
