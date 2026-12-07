'use client'

import { useActionState, useEffect, useState } from 'react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { CampoMascara } from '@/components/padroes/campo-mascara'
import { CampoSelecao } from '@/features/cadastros/componentes/dialogo-cadastro'
import { EscolherCliente } from '@/features/apolices/componentes/formulario-apolice'
import { formatarData } from '@/lib/formatadores'
import {
  apolicesParaSinistro,
  salvarSinistro,
  type ApoliceOpcao,
  type EstadoSinistro,
} from '../acoes'
import { ETAPAS_SINISTRO } from '../esquemas'

type Opcao = { id: string; nome: string }
type Tipo = { id: string; nome: string; ramos: string[] }
export type ValoresSinistro = Partial<{
  cliente_id: string
  cliente_nome: string
  apolice_id: string
  item_id: string | null
  tipo_sinistro_id: string | null
  responsavel_id: string
  numero_sinistro: string | null
  etapa: string
  data_ocorrencia: string
  hora_ocorrencia: string | null
  local_ocorrencia: string | null
  descricao: string | null
  terceiros: string | null
  data_aviso_seguradora: string | null
  regulador: string | null
  oficina: string | null
  valor_prejuizo: number | null
  valor_franquia: number | null
  valor_indenizado: number | null
  data_pagamento: string | null
  motivo_negativa: string | null
}>

const centavos = (v: number | null | undefined) => (v ? String(Math.round(v * 100)) : '')
const br = (v: string | null | undefined) => (v ? formatarData(v) : '')

function Campo({
  nome,
  rotulo,
  erro,
  ...props
}: React.ComponentProps<typeof Input> & { nome: string; rotulo: string; erro?: string }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={nome}>{rotulo}</Label>
      <Input id={nome} name={nome} aria-invalid={erro ? true : undefined} {...props} />
      {erro && <p className="text-status-erro text-sm">{erro}</p>}
    </div>
  )
}

export function FormularioSinistro({
  id,
  inicial,
  apolicesIniciais,
  tipos,
  corretores,
  usuarioId,
}: {
  id: string | null
  inicial: ValoresSinistro
  apolicesIniciais: ApoliceOpcao[]
  tipos: Tipo[]
  corretores: Opcao[]
  usuarioId: string
}) {
  const [estado, enviar, enviando] = useActionState<EstadoSinistro, FormData>(
    salvarSinistro.bind(null, id),
    {},
  )
  const e = estado.campos ?? {}
  const [cliente, setCliente] = useState<Opcao | null>(
    inicial.cliente_id ? { id: inicial.cliente_id, nome: inicial.cliente_nome ?? '' } : null,
  )
  const [apolices, setApolices] = useState(apolicesIniciais)
  const [apoliceId, setApoliceId] = useState(
    inicial.apolice_id ?? (apolicesIniciais.length === 1 ? apolicesIniciais[0].id : ''),
  )
  const apolice = apolices.find((a) => a.id === apoliceId)
  const sugeridos = apolice ? tipos.filter((t) => t.ramos.includes(apolice.ramo_id)) : []
  const [tipoId, setTipoId] = useState(inicial.tipo_sinistro_id ?? '')
  const [etapa, setEtapa] = useState(inicial.etapa ?? 'comunicado')

  useEffect(() => {
    if (!cliente || id || cliente.id === inicial.cliente_id) return
    let ativo = true
    apolicesParaSinistro(cliente.id).then((l) => {
      if (!ativo) return
      setApolices(l)
      setApoliceId(l.length === 1 ? l[0].id : '')
    })
    return () => {
      ativo = false
    }
  }, [cliente, id, inicial.cliente_id])

  // Tipo sugerido pelo ramo da apólice enquanto ninguém escolheu.
  const tipoEscolhido = tipoId || sugeridos[0]?.id || ''

  const outros = tipos.filter((t) => !sugeridos.includes(t))

  return (
    <form action={enviar} className="space-y-6" noValidate>
      {estado.erro && <Alert tom="erro">{estado.erro}</Alert>}

      <Card className="space-y-4 p-5">
        <h2 className="font-semibold">Apólice</h2>
        {id ? (
          <p className="border-border rounded-campo flex min-h-11 items-center border px-4 text-sm font-medium">
            {cliente?.nome}
          </p>
        ) : (
          <EscolherCliente
            valor={cliente}
            aoEscolher={(c) => setCliente(c ? { id: c.id, nome: c.nome } : null)}
          />
        )}
        {cliente && (
          <CampoSelecao
            nome="apolice_id"
            rotulo="Apólice"
            value={apoliceId}
            onChange={(ev) => {
              setApoliceId(ev.target.value)
              if (!id) setTipoId('')
            }}
            erro={e.apolice_id}
          >
            <option value="">
              {apolices.length ? 'Escolha…' : 'Cliente sem apólices cadastradas'}
            </option>
            {apolices.map((a) => (
              <option key={a.id} value={a.id}>
                {a.numero} · {a.ramo} · {a.seguradora} · {a.vigencia}
              </option>
            ))}
          </CampoSelecao>
        )}
        {!cliente && <input type="hidden" name="apolice_id" value="" />}
        {apolice && apolice.itens.length > 0 ? (
          <CampoSelecao
            nome="item_id"
            rotulo="Item sinistrado (veículo, local…)"
            defaultValue={inicial.item_id ?? ''}
            key={apolice.id}
          >
            <option value="">Não se aplica / todos</option>
            {apolice.itens.map((i) => (
              <option key={i.id} value={i.id}>
                {i.descricao}
              </option>
            ))}
          </CampoSelecao>
        ) : (
          <input type="hidden" name="item_id" value="" />
        )}
        {e.apolice_id && !cliente && <p className="text-status-erro text-sm">{e.apolice_id}</p>}
      </Card>

      <Card className="space-y-4 p-5">
        <h2 className="font-semibold">Ocorrência</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <CampoSelecao
            nome="tipo_sinistro_id"
            rotulo="Tipo"
            value={tipoEscolhido}
            onChange={(ev) => setTipoId(ev.target.value)}
            erro={e.tipo_sinistro_id}
          >
            <option value="">Escolha…</option>
            {sugeridos.length > 0 && (
              <optgroup label="Sugeridos para o ramo">
                {sugeridos.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nome}
                  </option>
                ))}
              </optgroup>
            )}
            <optgroup label={sugeridos.length ? 'Outros' : 'Tipos'}>
              {outros.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nome}
                </option>
              ))}
            </optgroup>
          </CampoSelecao>
          <CampoSelecao
            nome="responsavel_id"
            rotulo="Responsável"
            defaultValue={inicial.responsavel_id ?? usuarioId}
            erro={e.responsavel_id}
          >
            {corretores.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </CampoSelecao>
          <CampoMascara
            nome="data_ocorrencia"
            rotulo="Data da ocorrência"
            mascara="data"
            valorInicial={br(inicial.data_ocorrencia)}
            erro={e.data_ocorrencia}
          />
          <Campo
            nome="hora_ocorrencia"
            rotulo="Hora (opcional)"
            type="time"
            defaultValue={inicial.hora_ocorrencia?.slice(0, 5) ?? ''}
            erro={e.hora_ocorrencia}
          />
          <div className="sm:col-span-2">
            <Campo
              nome="local_ocorrencia"
              rotulo="Local"
              defaultValue={inicial.local_ocorrencia ?? ''}
              erro={e.local_ocorrencia}
              placeholder="Rodovia, km, cidade…"
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="descricao">O que aconteceu</Label>
            <Textarea
              id="descricao"
              name="descricao"
              rows={4}
              defaultValue={inicial.descricao ?? ''}
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="terceiros">Terceiros envolvidos</Label>
            <Textarea
              id="terceiros"
              name="terceiros"
              rows={2}
              defaultValue={inicial.terceiros ?? ''}
              placeholder="Nome, telefone, placa, seguradora do terceiro…"
            />
          </div>
        </div>
        {!id && (
          <p className="text-muted-foreground text-xs">
            O checklist de documentos do tipo escolhido é criado ao salvar e pode ser ajustado na
            ficha.
          </p>
        )}
      </Card>

      <Card className="space-y-4 p-5">
        <h2 className="font-semibold">Seguradora e valores</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <CampoSelecao
            nome="etapa"
            rotulo="Etapa"
            value={etapa}
            onChange={(ev) => setEtapa(ev.target.value)}
            erro={e.etapa}
          >
            {Object.entries(ETAPAS_SINISTRO).map(([k, r]) => (
              <option key={k} value={k}>
                {r}
              </option>
            ))}
          </CampoSelecao>
          <Campo
            nome="numero_sinistro"
            rotulo="Nº do sinistro na seguradora"
            defaultValue={inicial.numero_sinistro ?? ''}
            erro={e.numero_sinistro}
          />
          <CampoMascara
            nome="data_aviso_seguradora"
            rotulo="Aviso à seguradora em"
            mascara="data"
            valorInicial={br(inicial.data_aviso_seguradora)}
            erro={e.data_aviso_seguradora}
          />
          <Campo
            nome="regulador"
            rotulo="Regulador / analista"
            defaultValue={inicial.regulador ?? ''}
            erro={e.regulador}
          />
          <Campo
            nome="oficina"
            rotulo="Oficina / prestador"
            defaultValue={inicial.oficina ?? ''}
            erro={e.oficina}
          />
          <CampoMascara
            nome="valor_prejuizo"
            rotulo="Prejuízo estimado (R$)"
            mascara="moeda"
            valorInicial={centavos(inicial.valor_prejuizo)}
            erro={e.valor_prejuizo}
          />
          <CampoMascara
            nome="valor_franquia"
            rotulo="Franquia (R$)"
            mascara="moeda"
            valorInicial={centavos(inicial.valor_franquia)}
            erro={e.valor_franquia}
          />
          <CampoMascara
            nome="valor_indenizado"
            rotulo="Valor indenizado (R$)"
            mascara="moeda"
            valorInicial={centavos(inicial.valor_indenizado)}
            erro={e.valor_indenizado}
          />
          <CampoMascara
            nome="data_pagamento"
            rotulo="Pago em"
            mascara="data"
            valorInicial={br(inicial.data_pagamento)}
            erro={e.data_pagamento}
          />
          {etapa === 'negado' ? (
            <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
              <Label htmlFor="motivo_negativa">Motivo da negativa</Label>
              <Textarea
                id="motivo_negativa"
                name="motivo_negativa"
                rows={2}
                defaultValue={inicial.motivo_negativa ?? ''}
                aria-invalid={e.motivo_negativa ? true : undefined}
              />
              {e.motivo_negativa && <p className="text-status-erro text-sm">{e.motivo_negativa}</p>}
            </div>
          ) : (
            <input type="hidden" name="motivo_negativa" value="" />
          )}
        </div>
        <p className="text-muted-foreground text-xs">
          A indenização é dinheiro da seguradora para o cliente; não entra no financeiro da
          corretora.
        </p>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" disabled={enviando}>
          {enviando ? 'Salvando…' : id ? 'Salvar alterações' : 'Registrar sinistro'}
        </Button>
      </div>
    </form>
  )
}
