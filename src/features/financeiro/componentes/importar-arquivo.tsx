'use client'

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { FileSpreadsheet, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatarMoeda } from '@/lib/formatadores'
import { importarArquivo, salvarModelo } from '../acoes'
import { CAMPOS_MAPEAMENTO, mapearLinhas, ORIGENS_MODELO, type CampoMapeamento } from '../esquemas'
import { lerPlanilha, type Planilha } from '../planilha'

export type ModeloOpcao = {
  id: string
  nome: string
  origem: string
  seguradora_id: string | null
  linha_cabecalho: number
  mapeamento: Record<string, string>
}

const classeSelect =
  'border-border bg-background text-foreground focus-visible:ring-azul-violeta min-h-11 w-full rounded-full border px-4 text-sm focus-visible:ring-2 focus-visible:outline-none'

/**
 * Importar extrato/Mapa de Comissão: escolhe o arquivo, indica as colunas (ou usa um modelo
 * salvo), confere a prévia e importa. A conferência casa cada linha com a comissão prevista.
 */
export function ImportarArquivo({
  modelos,
  seguradoras,
}: {
  modelos: ModeloOpcao[]
  seguradoras: { id: string; nome: string }[]
}) {
  const router = useRouter()
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [planilha, setPlanilha] = useState<Planilha | null>(null)
  const [erroLeitura, setErroLeitura] = useState<string | null>(null)
  const [modeloId, setModeloId] = useState('')
  const [nome, setNome] = useState('')
  const [origem, setOrigem] = useState<'uniforte' | 'seguradora'>('uniforte')
  const [seguradoraId, setSeguradoraId] = useState('')
  const [cabecalho, setCabecalho] = useState(1)
  const [mapa, setMapa] = useState<Partial<Record<CampoMapeamento, string>>>({})
  const [ocupado, iniciar] = useTransition()

  function usarModelo(id: string) {
    setModeloId(id)
    const m = modelos.find((x) => x.id === id)
    if (!m) return
    setNome(m.nome)
    setOrigem(m.origem as 'uniforte' | 'seguradora')
    setSeguradoraId(m.seguradora_id ?? '')
    setCabecalho(m.linha_cabecalho)
    setMapa(m.mapeamento as Partial<Record<CampoMapeamento, string>>)
  }

  async function escolher(f: File | null) {
    setArquivo(f)
    setPlanilha(null)
    setErroLeitura(null)
    if (!f) return
    if (f.size > 10 * 1024 * 1024) {
      setErroLeitura('Arquivo maior que 10 MB.')
      return
    }
    try {
      const p = await lerPlanilha(f)
      setPlanilha(p)
      // Sugere a linha do cabeçalho: a primeira com pelo menos 3 textos.
      if (!modeloId) {
        const i = p.findIndex((l) => l.filter((c) => typeof c === 'string' && c.trim()).length >= 3)
        setCabecalho(i >= 0 ? i + 1 : 1)
      }
    } catch (e) {
      setErroLeitura(e instanceof Error ? e.message : 'Não foi possível ler o arquivo.')
    }
  }

  const colunas = useMemo(
    () => (planilha?.[cabecalho - 1] ?? []).map((c) => String(c ?? '').trim()).filter(Boolean),
    [planilha, cabecalho],
  )
  const previa = useMemo(
    () => (planilha ? mapearLinhas(planilha, cabecalho, mapa) : null),
    [planilha, cabecalho, mapa],
  )
  const faltando = (Object.keys(CAMPOS_MAPEAMENTO) as CampoMapeamento[]).filter(
    (c) => CAMPOS_MAPEAMENTO[c].obrigatorio && (!mapa[c] || !colunas.includes(mapa[c]!)),
  )

  function importar() {
    if (!arquivo || !previa) return
    iniciar(async () => {
      const mapeamento = Object.fromEntries(Object.entries(mapa).filter(([, v]) => !!v)) as Record<
        string,
        string
      >
      const salvo = await salvarModelo({
        id: modeloId || undefined,
        nome: nome || arquivo.name.replace(/\.[^.]+$/, ''),
        origem,
        seguradora_id: origem === 'seguradora' ? seguradoraId : '',
        linha_cabecalho: cabecalho,
        mapeamento,
      })
      if (salvo.erro || !salvo.id) {
        toast.error(salvo.erro ?? 'Não foi possível salvar o modelo.')
        return
      }
      const r = await importarArquivo(salvo.id, arquivo.name, previa.linhas)
      if (r.erro || !r.id) {
        toast.error(r.erro ?? 'Não foi possível importar.')
        return
      }
      toast.success('Arquivo importado e conferido.')
      router.push(`/financeiro/conferencia/${r.id}`)
    })
  }

  return (
    <Card className="space-y-5 p-5">
      <div className="flex items-start gap-3">
        <span className="bg-muted text-estrutura flex size-10 shrink-0 items-center justify-center rounded-full">
          <FileSpreadsheet className="size-5" aria-hidden />
        </span>
        <div>
          <h2 className="font-semibold">Importar extrato ou Mapa de Comissão</h2>
          <p className="text-muted-foreground text-sm">
            Planilha Excel (.xlsx) ou CSV. Na primeira vez, indique as colunas; o modelo fica salvo
            para as próximas. PDF não é lido automaticamente.
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="modelo">Modelo</Label>
          <select
            id="modelo"
            className={classeSelect}
            value={modeloId}
            onChange={(e) => (e.target.value ? usarModelo(e.target.value) : setModeloId(''))}
          >
            <option value="">Novo modelo</option>
            {modelos.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nome}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="arquivo">Arquivo</Label>
          <Input
            id="arquivo"
            type="file"
            accept=".xlsx,.xlsm,.csv,.txt,.xls,.pdf"
            onChange={(e) => escolher(e.target.files?.[0] ?? null)}
            className="file:bg-muted file:text-foreground rounded-full pt-2 file:mr-3 file:rounded-full file:border-0 file:px-3"
          />
        </div>
      </div>
      {erroLeitura && <Alert tom="erro">{erroLeitura}</Alert>}

      {planilha && (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="nome-modelo">Nome do modelo</Label>
              <Input
                id="nome-modelo"
                value={nome}
                placeholder="Ex.: Mapa Uniforte, Extrato Porto"
                onChange={(e) => setNome(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="origem">De onde vem</Label>
              <select
                id="origem"
                className={classeSelect}
                value={origem}
                onChange={(e) => setOrigem(e.target.value as 'uniforte' | 'seguradora')}
              >
                {Object.entries(ORIGENS_MODELO).map(([k, r]) => (
                  <option key={k} value={k}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            {origem === 'seguradora' && (
              <div className="space-y-1.5">
                <Label htmlFor="seguradora">Seguradora</Label>
                <select
                  id="seguradora"
                  className={classeSelect}
                  value={seguradoraId}
                  onChange={(e) => setSeguradoraId(e.target.value)}
                >
                  <option value="">Qualquer</option>
                  {seguradoras.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nome}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Label htmlFor="linha-cabecalho">Os nomes das colunas estão na linha</Label>
              <Input
                id="linha-cabecalho"
                type="number"
                min={1}
                max={50}
                value={cabecalho}
                onChange={(e) =>
                  setCabecalho(Math.min(50, Math.max(1, Number(e.target.value) || 1)))
                }
                className="h-9 w-20"
              />
            </div>
            <div className="border-border rounded-campo overflow-x-auto border">
              <table className="w-full text-xs">
                <tbody>
                  {planilha.slice(0, Math.max(cabecalho + 4, 6)).map((l, i) => (
                    <tr
                      key={i}
                      className={
                        i === cabecalho - 1 ? 'bg-muted font-semibold' : 'border-border border-t'
                      }
                    >
                      <td className="text-muted-foreground px-2 py-1 tabular-nums">{i + 1}</td>
                      {l.slice(0, 12).map((c, j) => (
                        <td key={j} className="max-w-40 truncate px-2 py-1 whitespace-nowrap">
                          {c === null ? '' : String(c)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <fieldset className="grid gap-3 sm:grid-cols-3">
            <legend className="mb-2 text-sm font-medium">Qual coluna é cada informação</legend>
            {(Object.keys(CAMPOS_MAPEAMENTO) as CampoMapeamento[]).map((c) => (
              <div key={c} className="space-y-1.5">
                <Label htmlFor={`mapa-${c}`}>
                  {CAMPOS_MAPEAMENTO[c].rotulo}
                  {CAMPOS_MAPEAMENTO[c].obrigatorio && <span className="text-status-erro"> *</span>}
                </Label>
                <select
                  id={`mapa-${c}`}
                  className={classeSelect}
                  value={mapa[c] ?? ''}
                  onChange={(e) => setMapa((m) => ({ ...m, [c]: e.target.value || undefined }))}
                >
                  <option value="">
                    {CAMPOS_MAPEAMENTO[c].obrigatorio ? 'Escolha…' : 'Não tem'}
                  </option>
                  {colunas.map((col) => (
                    <option key={col} value={col}>
                      {col}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </fieldset>

          {previa && faltando.length === 0 && (
            <p className="bg-muted rounded-campo px-4 py-3 text-sm" aria-live="polite">
              {previa.linhas.length} linha(s) para conferir, total de{' '}
              <strong>{formatarMoeda(previa.linhas.reduce((s, l) => s + l.valor, 0))}</strong>
              {previa.puladas > 0 &&
                ` · ${previa.puladas} linha(s) sem apólice ou valor (totais, rodapé) serão puladas`}
            </p>
          )}
          {faltando.length > 0 && (
            <p className="text-muted-foreground text-sm">
              Falta indicar: {faltando.map((c) => CAMPOS_MAPEAMENTO[c].rotulo).join(' e ')}.
            </p>
          )}

          <div className="flex justify-end">
            <Button
              onClick={importar}
              disabled={ocupado || faltando.length > 0 || !previa?.linhas.length}
            >
              <Upload aria-hidden /> {ocupado ? 'Importando…' : 'Importar e conferir'}
            </Button>
          </div>
        </>
      )}
    </Card>
  )
}
