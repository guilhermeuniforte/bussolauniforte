'use client'

import { useEffect, useState, useTransition } from 'react'
import Link from 'next/link'
import { Building2, Loader2, Network, Plus, Search, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { DialogoFormulario } from '@/components/padroes/dialogo-formulario'
import { EstadoVazio } from '@/components/padroes/estados'
import { Campo } from '@/features/auth/componentes/campo'
import { CampoSelecao } from '@/features/cadastros/componentes/dialogo-cadastro'
import { mascaraCpfCnpj } from '@/lib/br/mascaras'
import { buscarClientesRapido, criarClienteRapido, salvarItem } from '../acoes'
import { TIPOS_VINCULO, type TipoVinculo } from '../esquemas'
import { BotaoExcluirItem } from './botao-excluir-item'

export type LinhaRede = {
  vinculo_id: string
  nivel: number
  de_id: string
  para_id: string
  para_nome: string
  para_tipo: string
  tipo: string
  sentido: string
  participacao: number | null
  descricao: string | null
}

type Opcao = {
  id: string
  nome: string
  tipo: string
  documento: string | null
  cidade: string | null
  uf: string | null
}

/** Como a pessoa do nó se relaciona com quem está acima dela na árvore. */
function relacao(l: LinhaRede, nomeAcima: string) {
  const t = TIPOS_VINCULO[l.tipo as TipoVinculo] ?? TIPOS_VINCULO.outro
  // entrada: a pessoa do nó é a origem do vínculo ("Ciclano é sócia de Fulano")
  const verbo = l.sentido === 'entrada' ? t.direto : t.inverso
  const pct =
    l.tipo === 'socio' && l.participacao ? ` (${String(l.participacao).replace('.', ',')}%)` : ''
  return `${verbo} ${nomeAcima}${pct}`
}

function No({
  linha,
  rede,
  nomeAcima,
  clienteId,
}: {
  linha: LinhaRede
  rede: LinhaRede[]
  nomeAcima: string
  clienteId: string
}) {
  const filhos = rede.filter((r) => r.de_id === linha.para_id && r.nivel === linha.nivel + 1)
  const Icone = linha.para_tipo === 'pj' ? Building2 : UserRound
  return (
    <li className="relative">
      <div className="hover:bg-muted flex items-center gap-3 rounded-xl px-2 py-2">
        <span className="bg-background text-estrutura border-border flex size-8 shrink-0 items-center justify-center rounded-full border">
          <Icone className="size-4" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <Link
            href={`/clientes/${linha.para_id}?aba=vinculos`}
            className="font-medium hover:underline"
          >
            {linha.para_nome}
          </Link>
          <p className="text-muted-foreground text-xs">
            {relacao(linha, nomeAcima)}
            {linha.descricao ? ` · ${linha.descricao}` : ''}
          </p>
        </div>
        {linha.nivel === 1 && (
          <BotaoExcluirItem
            item="vinculos_cliente"
            clienteId={clienteId}
            id={linha.vinculo_id}
            nome={`vínculo com ${linha.para_nome}`}
            texto="Remover"
          />
        )}
      </div>
      {filhos.length > 0 && (
        <ul className="border-border ml-6 border-l pl-3">
          {filhos.map((f) => (
            <No
              key={f.para_id}
              linha={f}
              rede={rede}
              nomeAcima={linha.para_nome}
              clienteId={clienteId}
            />
          ))}
        </ul>
      )}
    </li>
  )
}

/** Escolhe um cliente existente ou cadastra uma pessoa/empresa mínima na hora. */
function EscolherCliente({ clienteId, erro }: { clienteId: string; erro?: string }) {
  const [termo, setTermo] = useState('')
  const [opcoes, setOpcoes] = useState<Opcao[]>([])
  const [escolhido, setEscolhido] = useState<{ id: string; nome: string } | null>(null)
  const [novo, setNovo] = useState(false)
  const [novoTipo, setNovoTipo] = useState<'pf' | 'pj'>('pf')
  const [novoNome, setNovoNome] = useState('')
  const [novoDoc, setNovoDoc] = useState('')
  const [erroNovo, setErroNovo] = useState<string | null>(null)
  const [buscando, iniciar] = useTransition()

  useEffect(() => {
    if (termo.trim().length < 2) return
    const t = setTimeout(
      () =>
        iniciar(async () =>
          setOpcoes((await buscarClientesRapido(termo)).filter((o) => o.id !== clienteId)),
        ),
      300,
    )
    return () => clearTimeout(t)
  }, [termo, clienteId])

  function cadastrar() {
    setErroNovo(null)
    iniciar(async () => {
      const r = await criarClienteRapido({ tipo: novoTipo, nome: novoNome, documento: novoDoc })
      if ('erro' in r && r.erro) return setErroNovo(r.erro)
      if ('id' in r && r.id) {
        setEscolhido({ id: r.id, nome: r.nome })
        if (r.existente)
          toast.info('Esse documento já estava cadastrado: usamos o cadastro existente.')
        setNovo(false)
      }
    })
  }

  if (escolhido) {
    return (
      <div className="space-y-1.5">
        <p className="text-sm font-medium">Pessoa ou empresa</p>
        <input type="hidden" name="outro_id" value={escolhido.id} />
        <div className="border-border rounded-campo flex min-h-11 items-center justify-between border px-4 text-sm">
          {escolhido.nome}
          <Button type="button" variant="fantasma" size="sm" onClick={() => setEscolhido(null)}>
            Trocar
          </Button>
        </div>
      </div>
    )
  }

  if (novo) {
    return (
      <Card className="space-y-3 p-4">
        <p className="text-sm font-medium">Cadastrar pessoa física ou jurídica</p>
        {erroNovo && <Alert tom="erro">{erroNovo}</Alert>}
        <div className="flex gap-2">
          {(['pf', 'pj'] as const).map((t) => (
            <Button
              key={t}
              type="button"
              size="sm"
              variant={novoTipo === t ? 'default' : 'contorno'}
              onClick={() => setNovoTipo(t)}
            >
              {t === 'pf' ? 'Pessoa física' : 'Pessoa jurídica'}
            </Button>
          ))}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="novo_nome">Nome</Label>
          <Input id="novo_nome" value={novoNome} onChange={(e) => setNovoNome(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="novo_doc">
            {novoTipo === 'pf' ? 'CPF (opcional)' : 'CNPJ (opcional)'}
          </Label>
          <Input
            id="novo_doc"
            value={novoDoc}
            onChange={(e) => setNovoDoc(mascaraCpfCnpj(e.target.value))}
          />
        </div>
        <p className="text-muted-foreground text-xs">
          Entra como prospect. Dá para completar o cadastro depois, na ficha dela.
        </p>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="fantasma" size="sm" onClick={() => setNovo(false)}>
            Voltar
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={cadastrar}
            disabled={buscando || novoNome.trim().length < 2}
          >
            Cadastrar e usar
          </Button>
        </div>
      </Card>
    )
  }

  return (
    <div className="space-y-1.5">
      <Label htmlFor="busca_vinculo">Pessoa ou empresa</Label>
      <div className="relative">
        <Search
          className="text-muted-foreground pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2"
          aria-hidden
        />
        <Input
          id="busca_vinculo"
          className="pl-10"
          placeholder="Buscar por nome ou CPF/CNPJ…"
          value={termo}
          onChange={(e) => setTermo(e.target.value)}
          aria-invalid={erro ? true : undefined}
        />
        {buscando && (
          <Loader2
            className="text-muted-foreground absolute top-1/2 right-4 size-4 -translate-y-1/2 animate-spin"
            aria-hidden
          />
        )}
      </div>
      {termo.trim().length >= 2 && (
        <ul className="border-border rounded-campo max-h-56 overflow-y-auto border">
          {opcoes.map((o) => (
            <li key={o.id}>
              <button
                type="button"
                className="hover:bg-muted flex w-full items-center gap-3 px-3 py-2 text-left text-sm"
                onClick={() => setEscolhido({ id: o.id, nome: o.nome })}
              >
                {o.tipo === 'pj' ? (
                  <Building2 className="size-4" aria-hidden />
                ) : (
                  <UserRound className="size-4" aria-hidden />
                )}
                <span className="flex-1">
                  {o.nome}
                  <span className="text-muted-foreground block text-xs">
                    {[o.documento ? mascaraCpfCnpj(o.documento) : null, o.cidade]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
              </button>
            </li>
          ))}
          <li>
            <button
              type="button"
              className="text-azul-violeta hover:bg-muted flex w-full items-center gap-2 px-3 py-2 text-left text-sm font-medium"
              onClick={() => {
                setNovo(true)
                setNovoNome(termo)
              }}
            >
              <Plus className="size-4" aria-hidden /> Cadastrar “{termo.trim()}”
            </button>
          </li>
        </ul>
      )}
      {erro && <p className="text-status-erro text-sm">{erro}</p>}
    </div>
  )
}

function CamposVinculo({
  clienteId,
  nomeCliente,
  erros,
}: {
  clienteId: string
  nomeCliente: string
  erros?: Record<string, string>
}) {
  const [tipo, setTipo] = useState<TipoVinculo>('socio')
  const t = TIPOS_VINCULO[tipo]
  return (
    <>
      <CampoSelecao
        nome="tipo"
        rotulo="Tipo de vínculo"
        value={tipo}
        onChange={(e) => setTipo(e.target.value as TipoVinculo)}
        erro={erros?.tipo}
      >
        {Object.entries(TIPOS_VINCULO).map(([k, v]) => (
          <option key={k} value={k}>
            {v.rotulo}
          </option>
        ))}
      </CampoSelecao>
      <EscolherCliente clienteId={clienteId} erro={erros?.outro_id} />
      {t.direcional ? (
        <CampoSelecao nome="sentido" rotulo="Quem é quem" defaultValue="chega">
          <option value="chega">
            A pessoa escolhida {t.direto} {nomeCliente}
          </option>
          <option value="sai">
            {nomeCliente} {t.direto} a pessoa escolhida
          </option>
        </CampoSelecao>
      ) : (
        <input type="hidden" name="sentido" value="chega" />
      )}
      {tipo === 'socio' && (
        <Campo
          nome="participacao"
          rotulo="Participação (%)"
          inputMode="decimal"
          placeholder="ex.: 50"
          erro={erros?.participacao}
        />
      )}
      <Campo
        nome="descricao"
        rotulo="Observação (opcional)"
        placeholder="ex.: sócio administrador desde 2020"
        erro={erros?.descricao}
      />
    </>
  )
}

export function VinculosCliente({
  clienteId,
  nomeCliente,
  rede,
}: {
  clienteId: string
  nomeCliente: string
  rede: LinhaRede[]
}) {
  const diretos = rede.filter((r) => r.nivel === 1)
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted-foreground text-sm">
          Sócios, holdings, parentes e procuradores. A rede mostra até 4 níveis a partir deste
          cliente.
        </p>
        <DialogoFormulario
          acao={salvarItem.bind(null, 'vinculos_cliente', clienteId, null)}
          titulo="Novo vínculo"
          descricao={`Ligue ${nomeCliente} a outra pessoa ou empresa.`}
          mensagemOk="Vínculo cadastrado."
          gatilho={
            <Button variant="secundario">
              <Plus aria-hidden /> Novo vínculo
            </Button>
          }
        >
          {(e) => (
            <CamposVinculo clienteId={clienteId} nomeCliente={nomeCliente} erros={e.campos} />
          )}
        </DialogoFormulario>
      </div>
      {diretos.length === 0 ? (
        <EstadoVazio
          icone={Network}
          titulo="Nenhum vínculo"
          descricao="Cadastre o quadro societário (inclusive holdings) e os parentes para enxergar o grupo inteiro."
        />
      ) : (
        <Card className="p-3">
          <p className="px-2 pb-2 text-sm font-semibold">{nomeCliente}</p>
          <ul className="border-border ml-6 border-l pl-3">
            {diretos.map((l) => (
              <No
                key={l.para_id}
                linha={l}
                rede={rede}
                nomeAcima={nomeCliente}
                clienteId={clienteId}
              />
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}
