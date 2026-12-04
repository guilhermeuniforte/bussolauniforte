import { Suspense } from 'react'
import type { Metadata } from 'next'
import { z } from 'zod'
import { CarregandoLista } from '@/components/padroes/estados'
import { RECEBIMENTO_COMISSAO } from '@/features/apolices/esquemas'
import { contextoClientes } from '@/features/clientes/dados'
import { FiltrosFinanceiro } from '@/features/financeiro/componentes/filtros-financeiro'
import { TabelaComissoes } from '@/features/financeiro/componentes/tabela-comissoes'
import { mesDoFiltro, texto, type Params } from '@/features/financeiro/dados'
import { STATUS_COMISSAO } from '@/features/financeiro/esquemas'
import { mesParaData } from '@/features/renovacoes/esquemas'
import { formatarMoeda } from '@/lib/formatadores'

export const metadata: Metadata = { title: 'Comissões' }

const uuid = (v: string | string[] | undefined) =>
  typeof v === 'string' && z.uuid().safeParse(v).success ? v : null

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const p = await searchParams
  const mes = mesDoFiltro(p.mes, true)
  const status = ['abertas', ...Object.keys(STATUS_COMISSAO)].includes(texto(p.status) ?? '')
    ? texto(p.status)!
    : null
  const rec = texto(p.recebimento) ?? ''
  const recebimento = rec in RECEBIMENTO_COMISSAO ? rec : null
  const seguradora = uuid(p.seguradora)
  const corretor = uuid(p.corretor)
  const { supabase } = await contextoClientes()
  const [{ data }, seguradoras, corretores] = await Promise.all([
    supabase.rpc('buscar_comissoes', {
      ...(mes ? { p_mes: mesParaData(mes)! } : {}),
      ...(status ? { p_status: status } : {}),
      ...(recebimento ? { p_recebimento: recebimento } : {}),
      ...(seguradora ? { p_seguradora: seguradora } : {}),
      ...(corretor ? { p_corretor: corretor } : {}),
      p_limite: 2000,
    }),
    supabase.from('seguradoras').select('id, nome').order('nome'),
    supabase.from('perfis').select('id, nome').eq('ativo', true).order('nome'),
  ])
  const linhas = data ?? []
  const ativas = linhas.filter((c) => c.status !== 'cancelada')
  const esperado = ativas.reduce((s, c) => s + c.valor_corretora, 0)
  const recebido = ativas.reduce((s, c) => s + (c.valor_recebido ?? 0), 0)
  return (
    <div className="space-y-4">
      <FiltrosFinanceiro
        mes={mes}
        permitirTodos
        filtros={[
          {
            chave: 'status',
            rotulo: 'Situação',
            opcoes: [
              { valor: 'abertas', rotulo: 'Sem recebimento conferido' },
              ...Object.entries(STATUS_COMISSAO).map(([valor, rotulo]) => ({ valor, rotulo })),
            ],
          },
          {
            chave: 'recebimento',
            rotulo: 'Como chega',
            opcoes: Object.entries(RECEBIMENTO_COMISSAO).map(([valor, rotulo]) => ({
              valor,
              rotulo,
            })),
          },
          {
            chave: 'seguradora',
            rotulo: 'Seguradora',
            opcoes: (seguradoras.data ?? []).map((s) => ({ valor: s.id, rotulo: s.nome })),
          },
          {
            chave: 'corretor',
            rotulo: 'Corretor',
            opcoes: (corretores.data ?? []).map((c) => ({ valor: c.id, rotulo: c.nome })),
          },
        ]}
      />
      <p className="text-sm">
        Esperado pela corretora: <strong>{formatarMoeda(esperado)}</strong> · recebido:{' '}
        <strong>{formatarMoeda(recebido)}</strong>
      </p>
      <TabelaComissoes linhas={linhas} />
    </div>
  )
}

export default function PaginaComissoes({ searchParams }: { searchParams: Params }) {
  return (
    <Suspense fallback={<CarregandoLista />}>
      <Conteudo searchParams={searchParams} />
    </Suspense>
  )
}
