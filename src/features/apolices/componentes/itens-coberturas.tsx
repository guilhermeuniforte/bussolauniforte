'use client'

import { useState } from 'react'
import { Car, History, Package, Pencil, Plus, Shield } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { CampoMascara } from '@/components/padroes/campo-mascara'
import { DialogoFormulario } from '@/components/padroes/dialogo-formulario'
import { EstadoVazio } from '@/components/padroes/estados'
import { Campo } from '@/features/auth/componentes/campo'
import { CampoSelecao } from '@/features/cadastros/componentes/dialogo-cadastro'
import { mascaraPlaca } from '@/lib/br/mascaras'
import { formatarMoeda } from '@/lib/formatadores'
import type { Cobertura, ItemApolice } from '@/lib/supabase/database.types'
import { excluirParte, salvarParte } from '../acoes'
import { BotaoExcluirParte } from './botao-excluir-parte'

export type BemOpcao = {
  id: string
  descricao: string
  tipo: string
  placa: string | null
  dados: Record<string, unknown>
}
type Dados = Record<string, string | number | undefined>

function CamposItem({
  item,
  bens,
  erros,
}: {
  item?: ItemApolice
  bens: BemOpcao[]
  erros?: Record<string, string>
}) {
  const [bemId, setBemId] = useState(item?.bem_id ?? '')
  const [descricao, setDescricao] = useState(item?.descricao ?? '')
  const bem = bens.find((b) => b.id === bemId)
  const dados = {
    ...(bem
      ? { placa: bem.placa ?? undefined, ...(bem.dados as Dados) }
      : ((item?.dados ?? {}) as Dados)),
  }
  return (
    <>
      <CampoSelecao
        nome="bem_id"
        rotulo="Bem do cliente (opcional)"
        value={bemId}
        onChange={(e) => {
          setBemId(e.target.value)
          const b = bens.find((x) => x.id === e.target.value)
          if (b) setDescricao(b.placa ? `${b.descricao} · ${mascaraPlaca(b.placa)}` : b.descricao)
        }}
      >
        <option value="">Nenhum (descrição livre)</option>
        {bens.map((b) => (
          <option key={b.id} value={b.id}>
            {b.descricao}
            {b.placa ? ` · ${mascaraPlaca(b.placa)}` : ''}
          </option>
        ))}
      </CampoSelecao>
      <Campo
        nome="descricao"
        rotulo="Descrição do item"
        value={descricao}
        onChange={(e) => setDescricao(e.target.value)}
        erro={erros?.descricao}
      />
      {/* Copia os dados do bem para o item (ficam guardados mesmo se o bem mudar depois). */}
      {Object.entries(dados)
        .filter(([, v]) => v !== undefined && v !== null && v !== '')
        .map(([k, v]) => (
          <input key={k} type="hidden" name={`dado_${k}`} value={String(v)} />
        ))}
      {bens.length === 0 && (
        <p className="text-muted-foreground text-xs">
          Dica: cadastre veículos e imóveis na aba Bens do cliente para escolher aqui.
        </p>
      )}
    </>
  )
}

function FormularioItem({
  apoliceId,
  item,
  bens,
}: {
  apoliceId: string
  item?: ItemApolice
  bens: BemOpcao[]
}) {
  return (
    <DialogoFormulario
      acao={salvarParte.bind(null, 'itens_apolice', apoliceId, item?.id ?? null)}
      titulo={item ? 'Editar item' : 'Novo item segurado'}
      descricao="Veículo, imóvel, carga ou outro bem coberto pela apólice."
      mensagemOk={item ? 'Item atualizado.' : 'Item incluído.'}
      gatilho={
        item ? (
          <Button size="sm" variant="fantasma" aria-label={`Editar ${item.descricao}`}>
            <Pencil aria-hidden />
          </Button>
        ) : (
          <Button variant="secundario">
            <Plus aria-hidden /> Novo item
          </Button>
        )
      }
    >
      {(e) => <CamposItem item={item} bens={bens} erros={e.campos} />}
    </DialogoFormulario>
  )
}

function FormularioCobertura({
  apoliceId,
  cobertura,
  itens,
}: {
  apoliceId: string
  cobertura?: Cobertura
  itens: ItemApolice[]
}) {
  const reais = (v: number | null | undefined) =>
    v === null || v === undefined ? '' : String(Math.round(v * 100))
  return (
    <DialogoFormulario
      acao={salvarParte.bind(null, 'coberturas', apoliceId, cobertura?.id ?? null)}
      titulo={cobertura ? 'Editar cobertura' : 'Nova cobertura'}
      mensagemOk={cobertura ? 'Cobertura atualizada.' : 'Cobertura incluída.'}
      gatilho={
        cobertura ? (
          <Button size="sm" variant="fantasma" aria-label={`Editar ${cobertura.nome}`}>
            <Pencil aria-hidden />
          </Button>
        ) : (
          <Button variant="secundario">
            <Plus aria-hidden /> Nova cobertura
          </Button>
        )
      }
    >
      {(e) => (
        <>
          <CampoSelecao nome="item_id" rotulo="Vale para" defaultValue={cobertura?.item_id ?? ''}>
            <option value="">A apólice toda</option>
            {itens.map((i) => (
              <option key={i.id} value={i.id}>
                {i.descricao}
              </option>
            ))}
          </CampoSelecao>
          <Campo
            nome="nome"
            rotulo="Cobertura"
            placeholder="ex.: Casco, RCF-V danos materiais, Incêndio"
            defaultValue={cobertura?.nome}
            erro={e.campos?.nome}
          />
          <div className="grid gap-4 sm:grid-cols-3">
            <CampoMascara
              nome="lmi"
              rotulo="LMI"
              mascara="moeda"
              valorInicial={reais(cobertura?.lmi)}
              erro={e.campos?.lmi}
            />
            <Campo
              nome="franquia"
              rotulo="Franquia"
              placeholder="ex.: R$ 5.000 ou 10%"
              defaultValue={cobertura?.franquia ?? ''}
            />
            <CampoMascara
              nome="premio"
              rotulo="Prêmio (opcional)"
              mascara="moeda"
              valorInicial={reais(cobertura?.premio)}
            />
          </div>
        </>
      )}
    </DialogoFormulario>
  )
}

function LinhaCobertura({
  c,
  apoliceId,
  itensAtivos,
  editavel,
}: {
  c: Cobertura
  apoliceId: string
  itensAtivos: ItemApolice[]
  editavel: boolean
}) {
  return (
    <li className="flex items-center gap-2 py-1.5 text-sm">
      <Shield className="text-muted-foreground size-4 shrink-0" aria-hidden />
      <span className={c.ativa ? 'flex-1' : 'text-muted-foreground flex-1 line-through'}>
        {c.nome}
      </span>
      <span className="text-muted-foreground text-xs tabular-nums">
        {[
          c.lmi !== null ? `LMI ${formatarMoeda(c.lmi)}` : null,
          c.franquia ? `franquia ${c.franquia}` : null,
          c.premio !== null ? `prêmio ${formatarMoeda(c.premio)}` : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      </span>
      {editavel && c.ativa && (
        <>
          <FormularioCobertura apoliceId={apoliceId} cobertura={c} itens={itensAtivos} />
          {!c.incluida_endosso_id && (
            <BotaoExcluirParte
              nome={c.nome}
              aoExcluir={() => excluirParte('coberturas', apoliceId, c.id)}
            />
          )}
        </>
      )}
    </li>
  )
}

export function ItensCoberturas({
  apoliceId,
  itens,
  coberturas,
  bens,
  numeroEndosso,
}: {
  apoliceId: string
  itens: ItemApolice[]
  coberturas: Cobertura[]
  bens: BemOpcao[]
  numeroEndosso: Record<string, string>
}) {
  const [historico, setHistorico] = useState(false)
  const ativos = itens.filter((i) => i.ativo)
  const visiveis = historico ? itens : ativos
  const gerais = coberturas.filter((c) => !c.item_id && (historico || c.ativa))
  const temHistorico = itens.some((i) => !i.ativo) || coberturas.some((c) => !c.ativa)
  const endosso = (id: string | null) => (id ? (numeroEndosso[id] ?? 'endosso') : null)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {temHistorico ? (
          <Button
            type="button"
            size="sm"
            variant="contorno"
            onClick={() => setHistorico((h) => !h)}
          >
            <History aria-hidden />{' '}
            {historico ? 'Mostrar só o estado atual' : 'Mostrar o que foi alterado por endosso'}
          </Button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <FormularioCobertura apoliceId={apoliceId} itens={ativos} />
          <FormularioItem apoliceId={apoliceId} bens={bens} />
        </div>
      </div>

      {visiveis.length === 0 && gerais.length === 0 ? (
        <EstadoVazio
          icone={Package}
          titulo="Nenhum item ou cobertura"
          descricao="Inclua os veículos/bens segurados e as coberturas com LMI e franquia."
        />
      ) : (
        <div className="space-y-3">
          {gerais.length > 0 && (
            <Card className="p-4">
              <p className="mb-1 text-sm font-semibold">Coberturas da apólice</p>
              <ul className="divide-border divide-y">
                {gerais.map((c) => (
                  <LinhaCobertura
                    key={c.id}
                    c={c}
                    apoliceId={apoliceId}
                    itensAtivos={ativos}
                    editavel
                  />
                ))}
              </ul>
            </Card>
          )}
          {visiveis.map((i) => {
            const covs = coberturas.filter((c) => c.item_id === i.id && (historico || c.ativa))
            const d = (i.dados ?? {}) as Dados
            return (
              <Card key={i.id} className={i.ativo ? 'p-4' : 'border-dashed p-4 opacity-70'}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-3">
                    <span className="bg-background text-estrutura flex size-9 shrink-0 items-center justify-center rounded-full">
                      <Car className="size-4" aria-hidden />
                    </span>
                    <div>
                      <p className="font-medium">{i.descricao}</p>
                      <p className="text-muted-foreground text-xs">
                        {[d.chassi && `chassi ${d.chassi}`, d.marca, d.modelo, d.ano_modelo]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {!i.ativo && (
                          <Badge tom="neutro">Saiu pelo {endosso(i.excluido_endosso_id)}</Badge>
                        )}
                        {i.incluido_endosso_id && (
                          <Badge tom="destaque">Entrou pelo {endosso(i.incluido_endosso_id)}</Badge>
                        )}
                      </div>
                    </div>
                  </div>
                  {i.ativo && (
                    <div className="flex">
                      <FormularioItem apoliceId={apoliceId} item={i} bens={bens} />
                      {!i.incluido_endosso_id && (
                        <BotaoExcluirParte
                          nome={i.descricao}
                          aoExcluir={() => excluirParte('itens_apolice', apoliceId, i.id)}
                        />
                      )}
                    </div>
                  )}
                </div>
                {covs.length > 0 && (
                  <ul className="divide-border mt-3 divide-y">
                    {covs.map((c) => (
                      <LinhaCobertura
                        key={c.id}
                        c={c}
                        apoliceId={apoliceId}
                        itensAtivos={ativos}
                        editavel={i.ativo}
                      />
                    ))}
                  </ul>
                )}
              </Card>
            )
          })}
        </div>
      )}
      <p className="text-muted-foreground text-xs">
        Para trocar um veículo, excluir um item ou mudar uma cobertura depois da emissão, use um
        endosso: o estado anterior fica guardado.
      </p>
    </div>
  )
}
