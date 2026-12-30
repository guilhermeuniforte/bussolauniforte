'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Alert } from '@/components/ui/alert'
import { concluirExecucaoSac, falharExecucaoSac, gravarLoteSac, iniciarExecucaoSac } from '../acoes'
import {
  converter,
  mensagemRelatorioSchema,
  ORIGEM_SAC,
  RELATORIOS,
  semAcento,
  type Produtor,
  type TipoSac,
} from '../protocolo'

type Props = {
  produtores: Produtor[]
  periodo: { inicio: string; fim: string; completa: boolean }
}
type Linha = { quando: string; texto: string; tom: 'ok' | 'erro' | 'info' }
type Resumo = Record<string, { recebidas: number; nossas: number; gravadas: number }>

const agora = () => new Date().toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo' })
const LOTE = 300

/**
 * Aba receptora do Módulo 51: fica aberta ao lado do SacWeb. Só aceita mensagens do endereço do
 * SacWeb; converte cada relatório (só as linhas dos nossos corretores) e grava com a sessão de quem
 * está logado. No fim, liga clientes e apólices (sac_sincronizar).
 */
export function ReceptorDadosSac({ produtores, periodo }: Props) {
  const router = useRouter()
  const [conectado, setConectado] = useState(false)
  const [linhas, setLinhas] = useState<Linha[]>([])
  const [resumo, setResumo] = useState<Resumo>({})
  const estado = useRef<{
    exec: string | null
    fila: Promise<void>
    resumo: Resumo
    conectado: boolean
  }>({
    exec: null,
    conectado: false,
    fila: Promise.resolve(),
    resumo: {},
  })

  useEffect(() => {
    const anotar = (texto: string, tom: Linha['tom'] = 'info') =>
      setLinhas((l) => [{ quando: agora(), texto, tom }, ...l].slice(0, 400))
    // Textos que a aba do SAC usa para pré-filtrar as linhas antes de mandar (nomes e códigos).
    const filtro = [
      ...new Set(produtores.flatMap((p) => [...p.nomes.map(semAcento), `# ${p.codigo}`])),
    ]

    async function relatorio(dados: unknown) {
      const m = mensagemRelatorioSchema.parse(dados)
      const registros = converter(m.relatorio, m.linhas as unknown[][], produtores)
      let gravadas = 0
      for (let i = 0; i < registros.length; i += LOTE) {
        const r = await gravarLoteSac(m.relatorio, registros.slice(i, i + LOTE))
        if ('erro' in r && r.erro) throw new Error(r.erro)
        gravadas += r.gravados ?? 0
      }
      const atual = estado.current.resumo[m.relatorio] ?? { recebidas: 0, nossas: 0, gravadas: 0 }
      estado.current.resumo = {
        ...estado.current.resumo,
        [m.relatorio]: {
          recebidas: atual.recebidas + Math.max(0, m.linhas.length - 1),
          nossas: atual.nossas + registros.length,
          gravadas: atual.gravadas + gravadas,
        },
      }
      setResumo(estado.current.resumo)
      anotar(
        `${RELATORIOS[m.relatorio as TipoSac].rotulo} · ${m.periodo}: ${registros.length} linha(s) dos nossos corretores gravadas.`,
        'ok',
      )
      return { recebidas: m.linhas.length - 1, nossas: registros.length, gravadas }
    }

    function aoReceber(e: MessageEvent) {
      if (e.origin !== ORIGEM_SAC || !e.source) return
      const fonte = e.source as Window
      const responder = (msg: unknown) => fonte.postMessage(msg, ORIGEM_SAC)
      const d = (e.data ?? {}) as { tipo?: string; id?: string; texto?: string }
      const naFila = (tarefa: () => Promise<void>) => {
        estado.current.fila = estado.current.fila.then(tarefa).catch(() => undefined)
      }
      if (d.tipo === 'ola') {
        estado.current.conectado = true
        setConectado(true)
        anotar('SacWeb conectado.')
        responder({
          tipo: 'config',
          periodo,
          filtro,
          relatorios: Object.entries(RELATORIOS).map(([chave, r]) => ({ chave, ...r })),
        })
      } else if (d.tipo === 'inicio') {
        naFila(async () => {
          const r = await iniciarExecucaoSac(periodo)
          estado.current.exec = 'id' in r ? (r.id ?? null) : null
          estado.current.resumo = {}
          setResumo({})
          anotar(
            `Atualização iniciada: ${periodo.inicio.split('-').reverse().join('/')} a ${periodo.fim.split('-').reverse().join('/')}.`,
          )
          responder({
            tipo: 'iniciado',
            ok: !!estado.current.exec,
            erro: 'erro' in r ? r.erro : undefined,
          })
        })
      } else if (d.tipo === 'relatorio') {
        naFila(async () => {
          try {
            const r = await relatorio(e.data)
            responder({ tipo: 'resultado', id: d.id, ok: true, ...r })
          } catch (err) {
            const motivo = err instanceof Error ? err.message : 'erro inesperado'
            anotar(`Erro ao gravar: ${motivo}`, 'erro')
            responder({ tipo: 'resultado', id: d.id, ok: false, motivo })
          }
        })
      } else if (d.tipo === 'fim') {
        naFila(async () => {
          const exec = estado.current.exec
          if (!exec) {
            responder({ tipo: 'concluido', ok: false, motivo: 'atualização não iniciada' })
            return
          }
          anotar('Ligando clientes e apólices…')
          const r = await concluirExecucaoSac(exec, estado.current.resumo)
          if ('erro' in r && r.erro) anotar(r.erro, 'erro')
          else anotar('Atualização concluída.', 'ok')
          responder({
            tipo: 'concluido',
            ok: !('erro' in r && r.erro),
            sincronizacao: r.sincronizacao,
          })
          estado.current.exec = null
          router.refresh()
        })
      } else if (d.tipo === 'erro' && typeof d.texto === 'string') {
        const texto = d.texto.slice(0, 300)
        anotar(`SacWeb: ${texto}`, 'erro')
        naFila(async () => {
          if (estado.current.exec) await falharExecucaoSac(estado.current.exec, texto)
          estado.current.exec = null
        })
      } else if (d.tipo === 'log' && typeof d.texto === 'string') {
        anotar(d.texto.slice(0, 300))
      }
    }

    window.addEventListener('message', aoReceber)
    // Avisa a aba do SacWeb que está pronta; repete até ela responder (a aba pode ter sido aberta
    // antes de o roteiro começar, ou a abertura pode ter sido barrada pelo navegador).
    const avisar = () => window.opener?.postMessage({ tipo: 'pronto' }, ORIGEM_SAC)
    avisar()
    const repetir = window.setInterval(() => {
      if (estado.current.conectado) window.clearInterval(repetir)
      else avisar()
    }, 2000)
    return () => {
      window.clearInterval(repetir)
      window.removeEventListener('message', aoReceber)
    }
  }, [produtores, periodo, router])

  return (
    <div className="space-y-4">
      <Alert tom={conectado ? 'sucesso' : 'atencao'}>
        {conectado
          ? 'SacWeb conectado: deixe esta aba e a do SacWeb abertas até aparecer "Atualização concluída".'
          : 'Aguardando o SacWeb. Esta aba só recebe dados do endereço do SacWeb.'}
      </Alert>
      {Object.keys(resumo).length > 0 && (
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Object.entries(resumo).map(([tipo, r]) => (
            <div key={tipo} className="rounded-lg border p-3">
              <dt className="text-muted-foreground text-xs">
                {RELATORIOS[tipo as TipoSac]?.rotulo ?? tipo}
              </dt>
              <dd className="text-lg font-semibold tabular-nums">
                {r.gravadas.toLocaleString('pt-BR')}
              </dd>
              <dd className="text-muted-foreground text-xs">
                de {r.recebidas.toLocaleString('pt-BR')} linhas do SAC
              </dd>
            </div>
          ))}
        </dl>
      )}
      <ol className="max-h-[50vh] space-y-1 overflow-auto rounded-lg border p-3 text-sm">
        {linhas.length === 0 && <li className="text-muted-foreground">Nada recebido ainda.</li>}
        {linhas.map((l, i) => (
          <li key={`${l.quando}-${i}`} className={l.tom === 'erro' ? 'text-destructive' : ''}>
            <span className="text-muted-foreground mr-2 tabular-nums">{l.quando}</span>
            {l.texto}
          </li>
        ))}
      </ol>
    </div>
  )
}
