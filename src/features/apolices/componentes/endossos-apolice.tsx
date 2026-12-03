'use client'

import { useState } from 'react'
import { FilePen, Pencil, Plus } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { CampoMascara } from '@/components/padroes/campo-mascara'
import { DialogoFormulario } from '@/components/padroes/dialogo-formulario'
import { EstadoVazio } from '@/components/padroes/estados'
import { Campo } from '@/features/auth/componentes/campo'
import { CampoSelecao } from '@/features/cadastros/componentes/dialogo-cadastro'
import { mascaraPlaca } from '@/lib/br/mascaras'
import { formatarData, formatarMoeda } from '@/lib/formatadores'
import type { Cobertura, Endosso, ItemApolice } from '@/lib/supabase/database.types'
import { excluirEndosso, salvarEndosso } from '../acoes'
import { STATUS_ENDOSSO, TIPOS_ENDOSSO, TOM_ENDOSSO, type TipoEndosso } from '../esquemas'
import { BotaoExcluirParte } from './botao-excluir-parte'
import type { BemOpcao } from './itens-coberturas'

const dataBr = (v: string | null | undefined) => (v ? formatarData(v) : '')
const reais = (v: number | null | undefined) =>
  v === null || v === undefined || v === 0 ? '' : String(Math.round(Math.abs(v) * 100))
const pct = (v: number | null | undefined) =>
  v === null || v === undefined ? '' : String(v).replace('.', ',')

function CampoData({
  nome,
  rotulo,
  valor,
  erro,
}: {
  nome: string
  rotulo: string
  valor?: string | null
  erro?: string
}) {
  return (
    <CampoMascara
      nome={nome}
      rotulo={rotulo}
      mascara="data"
      valorInicial={dataBr(valor)}
      placeholder="dd/mm/aaaa"
      erro={erro}
    />
  )
}

function CamposEndosso({
  endosso,
  itens,
  coberturas,
  bens,
  erros,
}: {
  endosso?: Endosso
  itens: ItemApolice[]
  coberturas: Cobertura[]
  bens: BemOpcao[]
  erros?: Record<string, string>
}) {
  const [tipo, setTipo] = useState<TipoEndosso>(
    (endosso?.tipo as TipoEndosso) ?? 'alteracao_cadastral',
  )
  const [restituicao, setRestituicao] = useState((endosso?.premio_endosso ?? 0) < 0)
  const aplicado = !!endosso?.aplicado_em
  const m = (endosso?.mudancas ?? {}) as Record<string, unknown>
  const ativos = itens.filter((i) => i.ativo)
  const covsAtivas = coberturas.filter((c) => c.ativa)

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <CampoSelecao
          nome="tipo"
          rotulo="Tipo"
          value={tipo}
          disabled={aplicado}
          onChange={(e) => setTipo(e.target.value as TipoEndosso)}
          erro={erros?.tipo}
        >
          {Object.entries(TIPOS_ENDOSSO).map(([k, r]) => (
            <option key={k} value={k}>
              {r}
            </option>
          ))}
        </CampoSelecao>
        {aplicado && <input type="hidden" name="tipo" value={tipo} />}
        <CampoSelecao
          nome="status"
          rotulo="Situação"
          defaultValue={endosso?.status ?? 'solicitado'}
          disabled={aplicado}
        >
          {Object.entries(STATUS_ENDOSSO).map(([k, r]) => (
            <option key={k} value={k}>
              {r}
            </option>
          ))}
        </CampoSelecao>
        {aplicado && <input type="hidden" name="status" value="emitido" />}
      </div>

      {aplicado ? (
        <p className="text-muted-foreground text-xs">
          Este endosso já foi emitido e aplicado na apólice: o tipo e as mudanças não podem mais ser
          alterados.
        </p>
      ) : (
        <>
          {(tipo === 'exclusao_item' || tipo === 'substituicao_veiculo') && (
            <CampoSelecao
              nome="item_id"
              rotulo={tipo === 'exclusao_item' ? 'Item que sai' : 'Veículo que sai'}
              defaultValue={(m.item_id as string) ?? ''}
              erro={erros?.item_id}
            >
              <option value="">Escolha…</option>
              {ativos.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.descricao}
                </option>
              ))}
            </CampoSelecao>
          )}
          {(tipo === 'inclusao_item' || tipo === 'substituicao_veiculo') && (
            <div className="grid gap-4 sm:grid-cols-2">
              <CampoSelecao
                nome="novo_bem_id"
                rotulo={tipo === 'inclusao_item' ? 'Bem que entra' : 'Veículo que entra'}
                defaultValue={((m.novo_item as Record<string, string>)?.bem_id as string) ?? ''}
              >
                <option value="">Nenhum (descrever ao lado)</option>
                {bens.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.descricao}
                    {b.placa ? ` · ${mascaraPlaca(b.placa)}` : ''}
                  </option>
                ))}
              </CampoSelecao>
              <Campo
                nome="nova_descricao"
                rotulo="Descrição do novo item"
                defaultValue={((m.novo_item as Record<string, string>)?.descricao as string) ?? ''}
                erro={erros?.nova_descricao}
              />
            </div>
          )}
          {tipo === 'alteracao_cobertura' && (
            <div className="space-y-4">
              <CampoSelecao
                nome="cobertura_id"
                rotulo="Cobertura que muda (ou deixe em branco para incluir nova)"
                defaultValue={(m.cobertura_id as string) ?? ''}
              >
                <option value="">Nenhuma (incluir nova)</option>
                {covsAtivas.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                    {c.lmi !== null ? ` · LMI ${formatarMoeda(c.lmi)}` : ''}
                  </option>
                ))}
              </CampoSelecao>
              <div className="grid gap-4 sm:grid-cols-2">
                <Campo nome="cob_nome" rotulo="Cobertura (nova versão)" erro={erros?.cob_nome} />
                <CampoSelecao nome="cob_item_id" rotulo="Vale para">
                  <option value="">A apólice toda</option>
                  {ativos.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.descricao}
                    </option>
                  ))}
                </CampoSelecao>
                <CampoMascara nome="cob_lmi" rotulo="LMI" mascara="moeda" />
                <Campo nome="cob_franquia" rotulo="Franquia" />
              </div>
              <p className="text-muted-foreground text-xs">
                Deixe “Cobertura (nova versão)” em branco para só retirar a cobertura escolhida.
              </p>
            </div>
          )}
          {tipo === 'alteracao_vigencia' && (
            <CampoData
              nome="novo_fim_vigencia"
              rotulo="Novo fim da vigência"
              valor={m.fim_vigencia as string}
              erro={erros?.novo_fim_vigencia}
            />
          )}
          {tipo === 'cancelamento' && (
            <CampoData
              nome="data_cancelamento"
              rotulo="Data do cancelamento"
              valor={m.data_cancelamento as string}
            />
          )}
        </>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Campo
          nome="numero_endosso"
          rotulo="Nº do endosso"
          defaultValue={endosso?.numero_endosso ?? ''}
        />
        <CampoData
          nome="data_emissao"
          rotulo="Emissão"
          valor={endosso?.data_emissao}
          erro={erros?.data_emissao}
        />
        <CampoData
          nome="inicio_efeito"
          rotulo="Início do efeito"
          valor={endosso?.inicio_efeito}
          erro={erros?.inicio_efeito}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <CampoMascara
            nome="premio_valor"
            rotulo="Prêmio do endosso"
            mascara="moeda"
            valorInicial={reais(endosso?.premio_endosso)}
          />
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={restituicao}
              onChange={(e) => setRestituicao(e.target.checked)}
              className="accent-[var(--menu-ativo)]"
            />
            É restituição (devolução ao cliente)
          </label>
          <input type="hidden" name="restituicao" value={restituicao ? '1' : ''} />
        </div>
        <CampoMascara nome="iof" rotulo="IOF" mascara="moeda" valorInicial={reais(endosso?.iof)} />
        <Campo
          nome="percentual_comissao"
          rotulo="Comissão (%)"
          inputMode="decimal"
          placeholder="em branco"
          defaultValue={pct(endosso?.percentual_comissao)}
          erro={erros?.percentual_comissao}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="descricao">Descrição</Label>
        <Textarea id="descricao" name="descricao" defaultValue={endosso?.descricao ?? ''} />
      </div>
    </>
  )
}

function FormularioEndosso(props: {
  apoliceId: string
  endosso?: Endosso
  itens: ItemApolice[]
  coberturas: Cobertura[]
  bens: BemOpcao[]
}) {
  const { apoliceId, endosso } = props
  // O valor com sinal vem de "premio_valor" + "restituicao".
  const acao = async (estado: Parameters<typeof salvarEndosso>[2], fd: FormData) => {
    const valor = String(fd.get('premio_valor') ?? '')
    fd.set('premio_endosso', fd.get('restituicao') ? `-${valor}` : valor)
    return salvarEndosso(apoliceId, endosso?.id ?? null, estado, fd)
  }
  return (
    <DialogoFormulario
      acao={acao}
      titulo={endosso ? `Editar endosso ${endosso.numero_endosso ?? ''}` : 'Novo endosso'}
      descricao="Quando a situação for “Emitido”, as mudanças são aplicadas na apólice e o estado anterior fica no histórico."
      mensagemOk={endosso ? 'Endosso atualizado.' : 'Endosso registrado.'}
      gatilho={
        endosso ? (
          <Button size="sm" variant="fantasma" aria-label="Editar endosso">
            <Pencil aria-hidden />
          </Button>
        ) : (
          <Button variant="secundario">
            <Plus aria-hidden /> Novo endosso
          </Button>
        )
      }
    >
      {(e) => <CamposEndosso {...props} erros={e.campos} />}
    </DialogoFormulario>
  )
}

export function EndossosApolice({
  apoliceId,
  endossos,
  itens,
  coberturas,
  bens,
}: {
  apoliceId: string
  endossos: Endosso[]
  itens: ItemApolice[]
  coberturas: Cobertura[]
  bens: BemOpcao[]
}) {
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <FormularioEndosso
          apoliceId={apoliceId}
          itens={itens}
          coberturas={coberturas}
          bens={bens}
        />
      </div>
      {endossos.length === 0 ? (
        <EstadoVazio
          icone={FilePen}
          titulo="Nenhum endosso"
          descricao="Inclusão ou troca de veículo, mudança de cobertura, cancelamento…"
        />
      ) : (
        <ul className="divide-border border-border bg-card rounded-cartao divide-y overflow-hidden border">
          {endossos.map((e) => (
            <li key={e.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">
                  {TIPOS_ENDOSSO[e.tipo as TipoEndosso] ?? e.tipo}
                  {e.numero_endosso ? (
                    <span className="text-muted-foreground font-normal">
                      {' '}
                      · nº {e.numero_endosso}
                    </span>
                  ) : null}
                </p>
                <p className="text-muted-foreground truncate text-xs">
                  {[
                    e.data_emissao && `emitido ${dataBr(e.data_emissao)}`,
                    e.inicio_efeito && `efeito ${dataBr(e.inicio_efeito)}`,
                    e.descricao,
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'Sem detalhes'}
                </p>
              </div>
              <div className="hidden text-right text-xs sm:block">
                <p
                  className={e.premio_endosso < 0 ? 'text-status-ok tabular-nums' : 'tabular-nums'}
                >
                  {e.premio_endosso < 0 ? 'restitui ' : e.premio_endosso > 0 ? 'cobra ' : ''}
                  {e.premio_endosso !== 0
                    ? formatarMoeda(Math.abs(e.premio_endosso))
                    : 'sem prêmio'}
                </p>
                <p className="text-muted-foreground tabular-nums">
                  comissão{' '}
                  {e.percentual_comissao === null ? 'em branco' : formatarMoeda(e.comissao_endosso)}
                </p>
              </div>
              <Badge tom={TOM_ENDOSSO[e.status as keyof typeof TOM_ENDOSSO] ?? 'neutro'}>
                {STATUS_ENDOSSO[e.status as keyof typeof STATUS_ENDOSSO] ?? e.status}
              </Badge>
              <FormularioEndosso
                apoliceId={apoliceId}
                endosso={e}
                itens={itens}
                coberturas={coberturas}
                bens={bens}
              />
              {!e.aplicado_em && (
                <BotaoExcluirParte
                  nome={`endosso ${e.numero_endosso ?? ''}`.trim()}
                  aoExcluir={() => excluirEndosso(apoliceId, e.id)}
                />
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
