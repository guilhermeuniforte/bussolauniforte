'use client'

import { useActionState, useState } from 'react'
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
import { cn } from '@/lib/utils'
import { salvarOportunidade, type EstadoComercial } from '../acoes'
import { ORIGENS_OPORTUNIDADE, TIPOS_OPORTUNIDADE } from '../esquemas'

type Opcao = { id: string; nome: string }
export type ValoresOportunidade = Partial<{
  cliente_id: string
  cliente_nome: string
  corretor_id: string
  corretor2_id: string | null
  corretor3_id: string | null
  ramo_id: string | null
  tipo: string
  titulo: string | null
  valor_estimado: number | null
  data_prevista: string | null
  proximo_contato: string | null
  origem: string | null
  observacoes: string | null
}>

const centavos = (v: number | null | undefined) => (v ? String(Math.round(v * 100)) : '')
const br = (v: string | null | undefined) => (v ? formatarData(v) : '')

export function FormularioOportunidade({
  id,
  inicial,
  corretores,
  ramos,
  usuarioId,
}: {
  id: string | null
  inicial: ValoresOportunidade
  corretores: Opcao[]
  ramos: Opcao[]
  usuarioId: string
}) {
  const [estado, enviar, enviando] = useActionState<EstadoComercial, FormData>(
    salvarOportunidade.bind(null, id),
    {},
  )
  const [cliente, setCliente] = useState<{ id: string; nome: string } | null>(
    inicial.cliente_id ? { id: inicial.cliente_id, nome: inicial.cliente_nome ?? '' } : null,
  )
  const [novoProspect, setNovoProspect] = useState(false)
  const [corretor, setCorretor] = useState(inicial.corretor_id ?? usuarioId)
  const [tipoPessoa, setTipoPessoa] = useState<'pf' | 'pj'>('pj')
  const e = estado.campos ?? {}

  return (
    <form action={enviar} className="space-y-6" noValidate>
      {estado.erro && <Alert tom="erro">{estado.erro}</Alert>}

      <Card className="space-y-4 p-5">
        <h2 className="font-semibold">Cliente</h2>
        <input type="hidden" name="cliente_id" value={novoProspect ? '' : (cliente?.id ?? '')} />
        {!novoProspect ? (
          <div className="space-y-2">
            {id ? (
              <p className="border-border rounded-campo flex min-h-11 items-center border px-4 text-sm font-medium">
                {cliente?.nome}
              </p>
            ) : (
              <EscolherCliente
                valor={cliente}
                aoEscolher={(c) => {
                  setCliente(c ? { id: c.id, nome: c.nome } : null)
                  if (c?.responsavelId && corretores.some((x) => x.id === c.responsavelId))
                    setCorretor(c.responsavelId)
                }}
              />
            )}
            {e.cliente_id && <p className="text-status-erro text-sm">{e.cliente_id}</p>}
            {!id && !cliente && (
              <Button
                type="button"
                variant="contorno"
                size="sm"
                onClick={() => setNovoProspect(true)}
              >
                Ainda não é cliente: cadastrar prospect
              </Button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex gap-2" role="radiogroup" aria-label="Tipo de pessoa">
              {(['pj', 'pf'] as const).map((t) => (
                <label
                  key={t}
                  className={cn(
                    'border-border flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm',
                    tipoPessoa === t && 'border-azul-violeta bg-muted',
                  )}
                >
                  <input
                    type="radio"
                    name="prospect_tipo"
                    value={t}
                    checked={tipoPessoa === t}
                    onChange={() => setTipoPessoa(t)}
                    className="accent-[var(--menu-ativo)]"
                  />
                  {t === 'pj' ? 'Empresa' : 'Pessoa física'}
                </label>
              ))}
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-3">
                <Label htmlFor="prospect_nome">
                  {tipoPessoa === 'pj' ? 'Nome da empresa' : 'Nome'}
                </Label>
                <Input
                  id="prospect_nome"
                  name="prospect_nome"
                  aria-invalid={e.prospect_nome ? true : undefined}
                />
                {e.prospect_nome && <p className="text-status-erro text-sm">{e.prospect_nome}</p>}
              </div>
              <CampoMascara
                nome="prospect_telefone"
                rotulo="Telefone"
                mascara="telefone"
                erro={e.prospect_telefone}
              />
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="prospect_email">E-mail</Label>
                <Input
                  id="prospect_email"
                  name="prospect_email"
                  type="email"
                  aria-invalid={e.prospect_email ? true : undefined}
                />
                {e.prospect_email && <p className="text-status-erro text-sm">{e.prospect_email}</p>}
              </div>
            </div>
            <p className="text-muted-foreground text-sm">
              Entra em Clientes com a situação “Prospect”. CPF/CNPJ e o resto do cadastro podem ser
              completados depois.
            </p>
            <Button
              type="button"
              variant="fantasma"
              size="sm"
              onClick={() => setNovoProspect(false)}
            >
              Escolher um cliente já cadastrado
            </Button>
          </div>
        )}
      </Card>

      <Card className="space-y-4 p-5">
        <h2 className="font-semibold">Oportunidade</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <CampoSelecao
            nome="tipo"
            rotulo="Tipo"
            defaultValue={inicial.tipo ?? 'seguro_novo'}
            erro={e.tipo}
          >
            {Object.entries(TIPOS_OPORTUNIDADE).map(([k, r]) => (
              <option key={k} value={k}>
                {r}
              </option>
            ))}
          </CampoSelecao>
          <CampoSelecao
            nome="ramo_id"
            rotulo="Ramo"
            defaultValue={inicial.ramo_id ?? ''}
            erro={e.ramo_id}
          >
            <option value="">Ainda não definido</option>
            {ramos.map((r) => (
              <option key={r.id} value={r.id}>
                {r.nome}
              </option>
            ))}
          </CampoSelecao>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="titulo">Descrição curta</Label>
            <Input
              id="titulo"
              name="titulo"
              defaultValue={inicial.titulo ?? ''}
              placeholder="Ex.: frota de 12 caminhões, RCTR-C para nova filial"
              aria-invalid={e.titulo ? true : undefined}
            />
            {e.titulo && <p className="text-status-erro text-sm">{e.titulo}</p>}
          </div>
          <CampoSelecao
            nome="corretor_id"
            rotulo="Corretor 1"
            value={corretor}
            onChange={(ev) => setCorretor(ev.target.value)}
            erro={e.corretor_id}
          >
            {corretores.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </CampoSelecao>
          <CampoSelecao
            nome="corretor2_id"
            rotulo="Corretor 2 (opcional)"
            defaultValue={inicial.corretor2_id ?? ''}
            erro={e.corretor2_id}
          >
            <option value="">Nenhum</option>
            {corretores.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </CampoSelecao>
          <CampoSelecao
            nome="corretor3_id"
            rotulo="Corretor 3 (opcional)"
            defaultValue={inicial.corretor3_id ?? ''}
            erro={e.corretor3_id}
          >
            <option value="">Nenhum</option>
            {corretores.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </CampoSelecao>
          <CampoSelecao
            nome="origem"
            rotulo="Origem"
            defaultValue={inicial.origem ?? ''}
            erro={e.origem}
          >
            <option value="">Não informada</option>
            {Object.entries(ORIGENS_OPORTUNIDADE).map(([k, r]) => (
              <option key={k} value={k}>
                {r}
              </option>
            ))}
          </CampoSelecao>
          <CampoMascara
            nome="valor_estimado"
            rotulo="Prêmio estimado (R$)"
            mascara="moeda"
            valorInicial={centavos(inicial.valor_estimado)}
            erro={e.valor_estimado}
          />
          <CampoMascara
            nome="data_prevista"
            rotulo="Previsão de fechamento"
            mascara="data"
            valorInicial={br(inicial.data_prevista)}
            erro={e.data_prevista}
          />
          <CampoMascara
            nome="proximo_contato"
            rotulo="Próximo contato"
            mascara="data"
            valorInicial={br(inicial.proximo_contato)}
            erro={e.proximo_contato}
            ajuda="Você recebe um aviso neste dia."
          />
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="observacoes">Observações</Label>
            <Textarea
              id="observacoes"
              name="observacoes"
              rows={4}
              defaultValue={inicial.observacoes ?? ''}
            />
            {e.observacoes && <p className="text-status-erro text-sm">{e.observacoes}</p>}
          </div>
        </div>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" disabled={enviando}>
          {enviando ? 'Salvando…' : id ? 'Salvar alterações' : 'Criar oportunidade'}
        </Button>
      </div>
    </form>
  )
}
