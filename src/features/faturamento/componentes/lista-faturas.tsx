'use client'

import { useMemo, useState, useTransition } from 'react'
import Link from 'next/link'
import {
  CheckCheck,
  ExternalLink,
  FileText,
  Mail,
  MinusCircle,
  RotateCcw,
  Search,
  Send,
} from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { EstadoVazio } from '@/components/padroes/estados'
import { urlDocumento } from '@/features/documentos/acoes'
import { formatarData, formatarDataHora, formatarMoeda } from '@/lib/formatadores'
import { marcarFaturas } from '../acoes'
import {
  agruparPorCliente,
  filtrarFaturas,
  type FiltroFatura,
  type SituacaoFatura,
} from '../periodo'

export type LinhaFatura = {
  apolice_id: string
  cliente_id: string
  cliente_nome: string
  numero_apolice: string | null
  seguradora: string
  ramo: string
  corretores: string | null
  vencimento: string
  situacao: string
  enviada_em: string | null
  enviada_por: string | null
  origem: string | null
  email_assunto: string | null
  email_link: string | null
  email_caixas: string | null
  valor: number | null
  vencimento_boleto: string | null
  versao_id: string | null
}

const FILTROS: { valor: FiltroFatura; rotulo: string }[] = [
  { valor: 'todas', rotulo: 'Todas' },
  { valor: 'pendente', rotulo: 'Falta enviar' },
  { valor: 'enviada', rotulo: 'Enviadas' },
  { valor: 'dispensada', rotulo: 'Sem movimento' },
]

function Situacao({ l }: { l: LinhaFatura }) {
  if (l.situacao === 'enviada')
    return (
      <span className="flex flex-col items-start gap-0.5">
        <Badge tom="ok">Enviada</Badge>
        <span className="text-muted-foreground text-xs">
          {l.enviada_em ? `em ${formatarDataHora(l.enviada_em)}` : ''}
          {l.enviada_por ? ` por ${l.enviada_por.split(' ')[0]}` : ''}
          {l.origem === 'email' ? ' (pelo e-mail)' : ''}
        </span>
      </span>
    )
  if (l.situacao === 'dispensada') return <Badge tom="neutro">Sem movimento</Badge>
  return <Badge tom="atencao">Falta enviar</Badge>
}

function VerBoleto({ versaoId }: { versaoId: string }) {
  const [abrindo, iniciar] = useTransition()
  return (
    <Button
      size="sm"
      variant="contorno"
      disabled={abrindo}
      onClick={() => {
        // Abre a janela já no clique (o navegador bloqueia janela aberta depois de esperar).
        const janela = window.open('', '_blank')
        iniciar(async () => {
          const r = await urlDocumento(versaoId)
          if ('url' in r && r.url && janela) janela.location.href = r.url
          else {
            janela?.close()
            toast.error(('erro' in r && r.erro) || 'Não foi possível abrir o boleto.')
          }
        })
      }}
    >
      <FileText aria-hidden /> Ver boleto
    </Button>
  )
}

export function ListaFaturas({
  linhas,
  competencia,
  filtroInicial,
}: {
  linhas: LinhaFatura[]
  competencia: string
  filtroInicial: FiltroFatura
}) {
  const [filtro, setFiltro] = useState<FiltroFatura>(filtroInicial)
  const [busca, setBusca] = useState('')
  const [pendente, iniciar] = useTransition()
  const grupos = useMemo(
    () => agruparPorCliente(filtrarFaturas(linhas, filtro, busca)),
    [linhas, filtro, busca],
  )

  const marcar = (apolices: string[], situacao: SituacaoFatura, aviso: string) =>
    iniciar(async () => {
      const r = await marcarFaturas({ apolices, competencia, situacao })
      if (r.erro) toast.error(r.erro)
      else toast.success(aviso)
    })

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Situação" className="flex flex-wrap gap-2">
          {FILTROS.map((f) => (
            <Button
              key={f.valor}
              size="sm"
              variant={filtro === f.valor ? 'default' : 'contorno'}
              aria-pressed={filtro === f.valor}
              onClick={() => setFiltro(f.valor)}
            >
              {f.rotulo}
            </Button>
          ))}
        </div>
        <label className="relative ml-auto w-full sm:w-72">
          <span className="sr-only">Buscar cliente, apólice, seguradora ou corretor</span>
          <Search
            aria-hidden
            className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2"
          />
          <Input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Cliente, apólice, seguradora…"
            className="pl-9"
          />
        </label>
      </div>

      {grupos.length === 0 ? (
        <EstadoVazio
          icone={Send}
          titulo="Nenhuma fatura aqui"
          descricao="Faturas vêm das apólices abertas/averbáveis vigentes no mês das averbações."
        />
      ) : (
        <ul className="space-y-3">
          {grupos.map((g) => {
            const faltam = g.itens.filter((l) => l.situacao === 'pendente')
            return (
              <li key={g.cliente_id} className="rounded-cartao border-border bg-card border">
                <div className="flex flex-wrap items-center gap-2 border-b p-3">
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/clientes/${g.cliente_id}`}
                      className="font-medium hover:underline"
                    >
                      {g.cliente_nome}
                    </Link>
                    {g.itens[0]?.corretores && (
                      <p className="text-muted-foreground text-xs">{g.itens[0].corretores}</p>
                    )}
                  </div>
                  {faltam.length > 1 && (
                    <Button
                      size="sm"
                      variant="contorno"
                      disabled={pendente}
                      onClick={() =>
                        marcar(
                          faltam.map((l) => l.apolice_id),
                          'enviada',
                          `${faltam.length} faturas marcadas como enviadas.`,
                        )
                      }
                    >
                      <CheckCheck aria-hidden /> Marcar todas enviadas
                    </Button>
                  )}
                </div>
                <ul className="divide-y">
                  {g.itens.map((l) => (
                    <li
                      key={l.apolice_id}
                      className="grid gap-2 p-3 sm:grid-cols-[1fr_auto_auto] sm:items-center"
                    >
                      <div className="min-w-0 text-sm">
                        <Link
                          href={`/apolices/${l.apolice_id}`}
                          className="font-medium hover:underline"
                        >
                          {l.ramo}
                          {l.numero_apolice ? ` · ${l.numero_apolice}` : ''}
                        </Link>
                        <p className="text-muted-foreground text-xs">
                          {l.seguradora} · vence {formatarData(l.vencimento_boleto ?? l.vencimento)}
                          {l.valor !== null && (
                            <>
                              {' · '}
                              <strong className="text-foreground">
                                {formatarMoeda(Number(l.valor))}
                              </strong>
                            </>
                          )}
                        </p>
                        {l.email_assunto && (
                          <p
                            className="text-muted-foreground flex items-center gap-1 truncate text-xs"
                            title={l.email_assunto}
                          >
                            <Mail aria-hidden className="size-3 shrink-0" /> {l.email_assunto}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-col items-start gap-1">
                        <Situacao l={l} />
                        {(l.email_link || l.email_caixas || l.versao_id) && (
                          <div className="flex flex-wrap items-center gap-1">
                            {l.email_link ? (
                              <Button asChild size="sm" variant="contorno">
                                <a
                                  href={l.email_link}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="Abre o e-mail no seu Outlook"
                                >
                                  <ExternalLink aria-hidden /> Abrir e-mail
                                </a>
                              </Button>
                            ) : (
                              l.email_caixas && (
                                <span className="text-muted-foreground text-xs">
                                  E-mail na caixa de {l.email_caixas}
                                </span>
                              )
                            )}
                            {l.versao_id && <VerBoleto versaoId={l.versao_id} />}
                          </div>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1 sm:justify-end">
                        {l.situacao === 'pendente' ? (
                          <>
                            <Button
                              size="sm"
                              disabled={pendente}
                              onClick={() =>
                                marcar([l.apolice_id], 'enviada', 'Fatura marcada como enviada.')
                              }
                            >
                              <Send aria-hidden /> Enviada
                            </Button>
                            <Button
                              size="sm"
                              variant="fantasma"
                              disabled={pendente}
                              onClick={() =>
                                marcar([l.apolice_id], 'dispensada', 'Marcada sem movimento.')
                              }
                            >
                              <MinusCircle aria-hidden /> Sem movimento
                            </Button>
                          </>
                        ) : (
                          <Button
                            size="sm"
                            variant="fantasma"
                            disabled={pendente}
                            onClick={() =>
                              marcar([l.apolice_id], 'pendente', 'Voltou para "falta enviar".')
                            }
                          >
                            <RotateCcw aria-hidden /> Desfazer
                          </Button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
