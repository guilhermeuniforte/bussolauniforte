'use client'

import { useState, useTransition } from 'react'
import { Loader2, MapPin, Pencil, Plus, Star } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { DialogoFormulario } from '@/components/padroes/dialogo-formulario'
import { EstadoVazio } from '@/components/padroes/estados'
import { CampoSelecao } from '@/features/cadastros/componentes/dialogo-cadastro'
import { consultarCep } from '@/integrations/dados-publicos/brasilapi'
import { mascaraCep } from '@/lib/br/mascaras'
import type { EnderecoCliente } from '@/lib/supabase/database.types'
import { salvarItem } from '../acoes'
import { TIPOS_ENDERECO } from '../esquemas'
import { BotaoExcluirItem } from './botao-excluir-item'

type Campos = {
  cep: string
  logradouro: string
  numero: string
  complemento: string
  bairro: string
  cidade: string
  uf: string
}

function Texto({
  nome,
  rotulo,
  valor,
  aoMudar,
  erro,
  ...props
}: Omit<React.ComponentProps<typeof Input>, 'value' | 'onChange'> & {
  nome: string
  rotulo: string
  valor: string
  aoMudar: (v: string) => void
  erro?: string
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={nome}>{rotulo}</Label>
      <Input
        id={nome}
        name={nome}
        value={valor}
        onChange={(e) => aoMudar(e.target.value)}
        aria-invalid={erro ? true : undefined}
        {...props}
      />
      {erro && <p className="text-status-erro text-sm">{erro}</p>}
    </div>
  )
}

function CamposEndereco({
  endereco,
  erros,
  primeiro,
}: {
  endereco?: EnderecoCliente
  erros?: Record<string, string>
  primeiro: boolean
}) {
  const [v, setV] = useState<Campos>({
    cep: endereco?.cep ?? '',
    logradouro: endereco?.logradouro ?? '',
    numero: endereco?.numero ?? '',
    complemento: endereco?.complemento ?? '',
    bairro: endereco?.bairro ?? '',
    cidade: endereco?.cidade ?? '',
    uf: endereco?.uf ?? '',
  })
  const [buscando, iniciar] = useTransition()
  const campo = (k: keyof Campos) => ({
    valor: v[k],
    aoMudar: (x: string) => setV((a) => ({ ...a, [k]: x })),
    erro: erros?.[k],
  })

  function buscarCep() {
    if (v.cep.replace(/\D/g, '').length !== 8) return
    iniciar(async () => {
      const e = await consultarCep(v.cep)
      if (e)
        setV((a) => ({
          ...a,
          logradouro: e.logradouro || a.logradouro,
          bairro: e.bairro || a.bairro,
          cidade: e.cidade || a.cidade,
          uf: e.uf || a.uf,
        }))
    })
  }

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <CampoSelecao
          nome="tipo"
          rotulo="Tipo"
          defaultValue={endereco?.tipo ?? (primeiro ? 'principal' : 'comercial')}
          erro={erros?.tipo}
        >
          {Object.entries(TIPOS_ENDERECO).map(([k, r]) => (
            <option key={k} value={k}>
              {r}
            </option>
          ))}
        </CampoSelecao>
        <div className="relative">
          <Texto
            nome="cep"
            rotulo="CEP"
            inputMode="numeric"
            onBlur={buscarCep}
            {...campo('cep')}
            aoMudar={(x) => setV((a) => ({ ...a, cep: mascaraCep(x) }))}
          />
          {buscando && (
            <Loader2
              className="text-muted-foreground absolute top-10 right-4 size-4 animate-spin"
              aria-hidden
            />
          )}
        </div>
      </div>
      <Texto nome="logradouro" rotulo="Logradouro" {...campo('logradouro')} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Texto nome="numero" rotulo="Número" {...campo('numero')} />
        <div className="sm:col-span-2">
          <Texto nome="complemento" rotulo="Complemento" {...campo('complemento')} />
        </div>
        <Texto nome="bairro" rotulo="Bairro" {...campo('bairro')} />
        <Texto nome="cidade" rotulo="Cidade" {...campo('cidade')} />
        <Texto
          nome="uf"
          rotulo="UF"
          maxLength={2}
          {...campo('uf')}
          aoMudar={(x) => setV((a) => ({ ...a, uf: x.toUpperCase() }))}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="observacoes">Observações</Label>
        <Textarea id="observacoes" name="observacoes" defaultValue={endereco?.observacoes ?? ''} />
      </div>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
        <input
          type="checkbox"
          name="principal"
          defaultChecked={endereco?.principal ?? primeiro}
          className="size-5 accent-[var(--menu-ativo)]"
        />
        Endereço principal
      </label>
    </>
  )
}

function FormularioEndereco({
  clienteId,
  endereco,
  primeiro,
}: {
  clienteId: string
  endereco?: EnderecoCliente
  primeiro: boolean
}) {
  return (
    <DialogoFormulario
      acao={salvarItem.bind(null, 'enderecos_cliente', clienteId, endereco?.id ?? null)}
      titulo={endereco ? 'Editar endereço' : 'Novo endereço'}
      descricao="Digite o CEP para preencher o resto."
      mensagemOk={endereco ? 'Endereço atualizado.' : 'Endereço cadastrado.'}
      gatilho={
        endereco ? (
          <Button size="sm" variant="fantasma" aria-label="Editar endereço">
            <Pencil aria-hidden />
          </Button>
        ) : (
          <Button variant="secundario">
            <Plus aria-hidden /> Novo endereço
          </Button>
        )
      }
    >
      {(e) => <CamposEndereco endereco={endereco} erros={e.campos} primeiro={primeiro} />}
    </DialogoFormulario>
  )
}

export function EnderecosCliente({
  clienteId,
  enderecos,
}: {
  clienteId: string
  enderecos: EnderecoCliente[]
}) {
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <FormularioEndereco clienteId={clienteId} primeiro={enderecos.length === 0} />
      </div>
      {enderecos.length === 0 ? (
        <EstadoVazio
          icone={MapPin}
          titulo="Nenhum endereço"
          descricao="Cadastre a sede, filiais, endereço de cobrança ou de entrega."
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {enderecos.map((e) => {
            const linha1 = [e.logradouro, e.numero].filter(Boolean).join(', ')
            const linha2 = [e.complemento, e.bairro].filter(Boolean).join(' · ')
            const linha3 = [[e.cidade, e.uf].filter(Boolean).join('/'), e.cep]
              .filter(Boolean)
              .join(' · ')
            const mapa = encodeURIComponent(
              [linha1, e.bairro, e.cidade, e.uf, e.cep].filter(Boolean).join(', '),
            )
            return (
              <li key={e.id}>
                <Card className="h-full p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge tom={e.principal ? 'destaque' : 'neutro'}>
                        {TIPOS_ENDERECO[e.tipo as keyof typeof TIPOS_ENDERECO] ?? e.tipo}
                      </Badge>
                      {e.principal && (
                        <Star
                          className="fill-laranja text-laranja size-3.5"
                          aria-label="Principal"
                        />
                      )}
                    </div>
                    <div className="flex">
                      <FormularioEndereco clienteId={clienteId} endereco={e} primeiro={false} />
                      <BotaoExcluirItem
                        item="enderecos_cliente"
                        clienteId={clienteId}
                        id={e.id}
                        nome="endereço"
                      />
                    </div>
                  </div>
                  <div className="mt-3 space-y-0.5 text-sm">
                    {linha1 && <p>{linha1}</p>}
                    {linha2 && <p className="text-muted-foreground">{linha2}</p>}
                    {linha3 && <p className="text-muted-foreground">{linha3}</p>}
                    {e.observacoes && (
                      <p className="text-muted-foreground pt-1 text-xs">{e.observacoes}</p>
                    )}
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${mapa}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-azul-violeta inline-flex items-center gap-1 pt-1 text-xs hover:underline"
                    >
                      <MapPin className="size-3" aria-hidden /> Ver no mapa
                    </a>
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
