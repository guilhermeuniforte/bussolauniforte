'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import { Badge, type TomStatus } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ConfirmarAcao } from '@/components/padroes/confirmar-acao'
import { EstadoVazio } from '@/components/padroes/estados'
import { formatarDataHora } from '@/lib/formatadores'
import { desfazerImportacao } from '../acoes'

export type ImportacaoLinha = {
  id: string
  arquivo: string
  situacao: string
  criado_em: string
  usuario: string | null
  pode_desfazer: boolean
  erro: string | null
  totais: Record<string, number>
  nao_entraram: {
    linha: number
    cliente: string
    numero: string
    motivo: string | null
    situacao: string
  }[]
}

const SITUACAO: Record<string, { rotulo: string; tom: TomStatus }> = {
  concluida: { rotulo: 'Concluída', tom: 'ok' },
  em_andamento: { rotulo: 'Em andamento', tom: 'atencao' },
  falhou: { rotulo: 'Falhou', tom: 'erro' },
  desfeita: { rotulo: 'Desfeita', tom: 'neutro' },
}

function Item({ i }: { i: ImportacaoLinha }) {
  const router = useRouter()
  const [, iniciar] = useTransition()
  const s =
    i.situacao === 'desfeita' && i.erro
      ? { rotulo: 'Falhou (nada gravado)', tom: 'erro' as TomStatus }
      : (SITUACAO[i.situacao] ?? SITUACAO.concluida!)
  const t = i.totais
  return (
    <li className="space-y-2 px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-medium">{i.arquivo}</span>
        <Badge tom={s.tom}>{s.rotulo}</Badge>
        <span className="text-muted-foreground text-xs">
          {formatarDataHora(i.criado_em)}
          {i.usuario ? ` · ${i.usuario}` : ''}
        </span>
      </div>
      {t.linhas !== undefined && (
        <p className="text-muted-foreground text-sm">
          {t.importadas ?? 0} gravadas · {t.clientes_novos ?? 0} clientes novos · {t.puladas ?? 0}{' '}
          já cadastradas · {(t.pendentes ?? 0) + (t.fora ?? 0)} ficaram de fora
        </p>
      )}
      {i.erro && <p className="text-status-erro text-sm">{i.erro}</p>}
      {i.nao_entraram.length > 0 && (
        <details className="text-sm">
          <summary className="text-muted-foreground cursor-pointer">
            Ver o que não entrou ({i.nao_entraram.length})
          </summary>
          <ul className="mt-2 space-y-1">
            {i.nao_entraram.slice(0, 300).map((l) => (
              <li key={l.linha}>
                <span className="text-muted-foreground">Linha {l.linha}:</span> {l.cliente} ·{' '}
                {l.numero} — {l.motivo ?? l.situacao}
              </li>
            ))}
          </ul>
        </details>
      )}
      {i.pode_desfazer && i.situacao === 'concluida' && (
        <ConfirmarAcao
          gatilho={
            <Button variant="contorno" size="sm">
              <Undo2 aria-hidden /> Desfazer importação
            </Button>
          }
          titulo="Desfazer esta importação?"
          descricao="Apaga as apólices, consórcios, veículos e clientes que esta importação criou. Só funciona se nada disso foi alterado depois. Clientes que já existiam não são apagados."
          textoConfirmar="Desfazer importação"
          aoConfirmar={() =>
            new Promise<void>((fim) =>
              iniciar(async () => {
                const r = await desfazerImportacao(i.id)
                if (r.ok) toast.success('Importação desfeita.')
                else toast.error(r.erro ?? 'Não foi possível desfazer.')
                router.refresh()
                fim()
              }),
            )
          }
        />
      )}
    </li>
  )
}

export function HistoricoImportacoes({ itens }: { itens: ImportacaoLinha[] }) {
  if (!itens.length) {
    return (
      <EstadoVazio
        titulo="Nenhuma importação ainda"
        descricao="As importações feitas aparecem aqui."
      />
    )
  }
  return (
    <ul className="divide-border border-border rounded-cartao bg-card divide-y border">
      {itens.map((i) => (
        <Item key={i.id} i={i} />
      ))}
    </ul>
  )
}
