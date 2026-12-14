'use client'

import Link from 'next/link'
import { Mail, MessageCircle, Phone } from 'lucide-react'
import { Badge, type TomStatus } from '@/components/ui/badge'
import { EstadoVazio } from '@/components/padroes/estados'
import { TabelaDados, type ColunaTabela } from '@/components/padroes/tabela-dados'
import { formatarData, formatarMoeda } from '@/lib/formatadores'
import { FAIXAS_ATRASO, faixaAtraso, linkWhatsapp, type Inadimplente } from '../inadimplentes'

function tom(dias: number): TomStatus {
  return dias > 60 ? 'erro' : dias > 15 ? 'atencao' : 'neutro'
}

function Contato({ l }: { l: Inadimplente }) {
  const zap = linkWhatsapp(l.whatsapp ?? l.telefone)
  return (
    <span className="flex items-center gap-2">
      {zap && (
        <a
          href={zap}
          target="_blank"
          rel="noreferrer"
          aria-label={`WhatsApp de ${l.cliente_nome}`}
          onClick={(e) => e.stopPropagation()}
        >
          <MessageCircle className="size-4 text-emerald-600" aria-hidden />
        </a>
      )}
      {l.telefone && (
        <a
          href={`tel:+55${l.telefone.replace(/\D/g, '')}`}
          aria-label={`Ligar para ${l.cliente_nome}`}
          onClick={(e) => e.stopPropagation()}
        >
          <Phone className="text-muted-foreground size-4" aria-hidden />
        </a>
      )}
      {l.email && (
        <a
          href={`mailto:${l.email}`}
          aria-label={`E-mail de ${l.cliente_nome}`}
          onClick={(e) => e.stopPropagation()}
        >
          <Mail className="text-muted-foreground size-4" aria-hidden />
        </a>
      )}
      {!zap && !l.telefone && !l.email && <span className="text-muted-foreground">—</span>}
    </span>
  )
}

export function TabelaInadimplentes({ linhas }: { linhas: Inadimplente[] }) {
  const colunas: ColunaTabela<Inadimplente>[] = [
    {
      chave: 'cliente',
      titulo: 'Cliente',
      valor: (l) => l.cliente_nome,
      celula: (l) => (
        <Link
          href={`/clientes/${l.cliente_id}`}
          className="font-medium hover:underline"
          onClick={(e) => e.stopPropagation()}
        >
          {l.cliente_nome}
        </Link>
      ),
    },
    {
      chave: 'valor',
      titulo: 'Devendo',
      valor: (l) => Number(l.valor),
      texto: (l) => formatarMoeda(Number(l.valor)),
      celula: (l) => (
        <span className="font-semibold tabular-nums">{formatarMoeda(Number(l.valor))}</span>
      ),
      alinhar: 'direita',
    },
    { chave: 'parcelas', titulo: 'Parcelas', valor: (l) => l.parcelas, alinhar: 'direita' },
    {
      chave: 'desde',
      titulo: 'Desde',
      valor: (l) => l.desde,
      texto: (l) => formatarData(l.desde),
    },
    {
      chave: 'dias',
      titulo: 'Atraso',
      valor: (l) => l.dias_atraso,
      texto: (l) => `${l.dias_atraso} dias`,
      celula: (l) => <Badge tom={tom(l.dias_atraso)}>{l.dias_atraso} dias</Badge>,
    },
    {
      chave: 'faixa',
      titulo: 'Faixa',
      valor: (l) => faixaAtraso(l.dias_atraso),
      ocultarNoCelular: true,
    },
    {
      chave: 'apolices',
      titulo: 'Apólices',
      valor: (l) => l.apolices.join(', '),
      ocultarNoCelular: true,
    },
    { chave: 'corretor', titulo: 'Corretor', valor: (l) => l.corretor_nome ?? '—' },
    {
      chave: 'ultimo',
      titulo: 'Último pagamento',
      valor: (l) => l.ultimo_pagamento,
      texto: (l) => (l.ultimo_pagamento ? formatarData(l.ultimo_pagamento) : '—'),
      ocultarNoCelular: true,
    },
    {
      chave: 'contato',
      titulo: 'Contato',
      valor: (l) => [l.whatsapp, l.telefone, l.email].filter(Boolean).join(' · '),
      celula: (l) => <Contato l={l} />,
      ordenavel: false,
    },
  ]
  const corretores = [...new Set(linhas.map((l) => l.corretor_nome ?? '—'))].sort()
  return (
    <TabelaDados
      linhas={linhas}
      colunas={colunas}
      chaveLinha={(l) => l.cliente_id}
      buscaPlaceholder="Buscar cliente ou apólice…"
      nomeArquivo="inadimplentes"
      porPagina={20}
      tituloCartao={(l) => l.cliente_nome}
      filtros={[
        {
          chave: 'faixa',
          titulo: 'Atraso',
          opcoes: FAIXAS_ATRASO.map((f) => ({ valor: f, rotulo: f })),
        },
        {
          chave: 'corretor',
          titulo: 'Corretor',
          opcoes: corretores.map((c) => ({ valor: c, rotulo: c })),
        },
      ]}
      vazio={
        <EstadoVazio
          titulo="Nenhum cliente inadimplente"
          descricao='Aparecem aqui os clientes com parcelas atrasadas. As parcelas das apólices importadas ficam "sem informação" até o relatório de contas a receber da Uniforte.'
        />
      }
    />
  )
}
