'use client'

import { useState } from 'react'
import { Car, Home, Package, Pencil, Plus, Wrench, Box } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { CampoMascara } from '@/components/padroes/campo-mascara'
import { DialogoFormulario } from '@/components/padroes/dialogo-formulario'
import { EstadoVazio } from '@/components/padroes/estados'
import { Campo } from '@/features/auth/componentes/campo'
import { CampoSelecao } from '@/features/cadastros/componentes/dialogo-cadastro'
import { mascaraPlaca } from '@/lib/br/mascaras'
import { formatarMoeda } from '@/lib/formatadores'
import type { Bem } from '@/lib/supabase/database.types'
import { salvarItem } from '../acoes'
import { TIPOS_BEM } from '../esquemas'
import { BotaoExcluirItem } from './botao-excluir-item'

type Dados = Record<string, string | number | undefined>
const ICONES = {
  veiculo: Car,
  imovel: Home,
  carga: Package,
  equipamento: Wrench,
  outro: Box,
} as const

function CamposBem({ bem, erros }: { bem?: Bem; erros?: Record<string, string> }) {
  const [tipo, setTipo] = useState(bem?.tipo ?? 'veiculo')
  const d = (bem?.dados ?? {}) as Dados
  const txt = (k: string) => (d[k] === undefined ? '' : String(d[k]))
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <CampoSelecao
          nome="tipo"
          rotulo="Tipo"
          value={tipo}
          onChange={(e) => setTipo(e.target.value)}
          erro={erros?.tipo}
        >
          {Object.entries(TIPOS_BEM).map(([k, r]) => (
            <option key={k} value={k}>
              {r}
            </option>
          ))}
        </CampoSelecao>
        <Campo
          nome="descricao"
          rotulo="Descrição"
          placeholder={
            tipo === 'veiculo'
              ? 'ex.: Scania R450 cavalo'
              : tipo === 'imovel'
                ? 'ex.: Galpão sede'
                : ''
          }
          defaultValue={bem?.descricao}
          erro={erros?.descricao}
        />
      </div>
      {tipo === 'veiculo' && (
        <div className="grid gap-4 sm:grid-cols-3">
          <CampoMascara
            nome="placa"
            rotulo="Placa"
            mascara="placa"
            valorInicial={bem?.placa ?? ''}
            erro={erros?.placa}
          />
          <Campo nome="chassi" rotulo="Chassi" defaultValue={txt('chassi')} erro={erros?.chassi} />
          <Campo
            nome="renavam"
            rotulo="Renavam"
            inputMode="numeric"
            defaultValue={txt('renavam')}
            erro={erros?.renavam}
          />
          <Campo nome="marca" rotulo="Marca" defaultValue={txt('marca')} erro={erros?.marca} />
          <Campo nome="modelo" rotulo="Modelo" defaultValue={txt('modelo')} erro={erros?.modelo} />
          <div className="grid grid-cols-2 gap-3">
            <Campo
              nome="ano_fabricacao"
              rotulo="Ano fab."
              inputMode="numeric"
              maxLength={4}
              defaultValue={txt('ano_fabricacao')}
            />
            <Campo
              nome="ano_modelo"
              rotulo="Ano mod."
              inputMode="numeric"
              maxLength={4}
              defaultValue={txt('ano_modelo')}
            />
          </div>
          <Campo
            nome="uso"
            rotulo="Uso"
            placeholder="particular, carga, aplicativo…"
            defaultValue={txt('uso')}
          />
        </div>
      )}
      {tipo === 'imovel' && (
        <Campo nome="endereco" rotulo="Endereço do imóvel" defaultValue={txt('endereco')} />
      )}
      <CampoMascara
        nome="valor"
        rotulo="Valor aproximado"
        mascara="moeda"
        valorInicial={d.valor !== undefined ? String(Math.round(Number(d.valor) * 100)) : ''}
        erro={erros?.valor}
      />
      <div className="space-y-1.5">
        <Label htmlFor="observacoes">Observações</Label>
        <Textarea id="observacoes" name="observacoes" defaultValue={txt('observacoes')} />
      </div>
    </>
  )
}

function FormularioBem({ clienteId, bem }: { clienteId: string; bem?: Bem }) {
  return (
    <DialogoFormulario
      acao={salvarItem.bind(null, 'bens', clienteId, bem?.id ?? null)}
      titulo={bem ? `Editar ${bem.descricao}` : 'Novo bem'}
      mensagemOk={bem ? 'Bem atualizado.' : 'Bem cadastrado.'}
      gatilho={
        bem ? (
          <Button size="sm" variant="fantasma" aria-label={`Editar ${bem.descricao}`}>
            <Pencil aria-hidden />
          </Button>
        ) : (
          <Button variant="secundario">
            <Plus aria-hidden /> Novo bem
          </Button>
        )
      }
    >
      {(e) => <CamposBem bem={bem} erros={e.campos} />}
    </DialogoFormulario>
  )
}

export function BensCliente({ clienteId, bens }: { clienteId: string; bens: Bem[] }) {
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <FormularioBem clienteId={clienteId} />
      </div>
      {bens.length === 0 ? (
        <EstadoVazio
          titulo="Nenhum bem"
          descricao="Cadastre veículos, imóveis, cargas e equipamentos. A busca acha o cliente pela placa."
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {bens.map((b) => {
            const Icone = ICONES[b.tipo as keyof typeof ICONES] ?? Box
            const d = (b.dados ?? {}) as Dados
            const detalhes = [
              d.marca,
              d.modelo,
              d.ano_fabricacao && d.ano_modelo
                ? `${d.ano_fabricacao}/${d.ano_modelo}`
                : d.ano_modelo,
              d.uso,
              d.endereco,
            ]
              .filter(Boolean)
              .join(' · ')
            return (
              <li key={b.id}>
                <Card className="h-full p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-3">
                      <span className="bg-background text-estrutura flex size-9 shrink-0 items-center justify-center rounded-full">
                        <Icone className="size-4" aria-hidden />
                      </span>
                      <div>
                        <p className="font-medium">{b.descricao}</p>
                        <p className="text-muted-foreground text-xs">
                          {TIPOS_BEM[b.tipo as keyof typeof TIPOS_BEM]}
                        </p>
                      </div>
                    </div>
                    <div className="flex">
                      <FormularioBem clienteId={clienteId} bem={b} />
                      <BotaoExcluirItem
                        item="bens"
                        clienteId={clienteId}
                        id={b.id}
                        nome={b.descricao}
                      />
                    </div>
                  </div>
                  <div className="mt-3 space-y-1 text-sm">
                    {b.placa && <Badge tom="neutro">{mascaraPlaca(b.placa)}</Badge>}
                    {detalhes && <p className="text-muted-foreground">{detalhes}</p>}
                    {d.chassi && <p className="text-muted-foreground text-xs">Chassi {d.chassi}</p>}
                    {d.valor !== undefined && (
                      <p className="text-xs">Valor aprox. {formatarMoeda(Number(d.valor))}</p>
                    )}
                  </div>
                </Card>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
