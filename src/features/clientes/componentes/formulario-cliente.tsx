'use client'

import { useActionState, useEffect, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Loader2, Search } from 'lucide-react'
import { toast } from 'sonner'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { CampoSelecao } from '@/features/cadastros/componentes/dialogo-cadastro'
import { MASCARAS, type TipoMascara } from '@/lib/br/mascaras'
import { formatarData } from '@/lib/formatadores'
import type { Cliente } from '@/lib/supabase/database.types'
import { consultarCep, consultarCnpj } from '@/integrations/dados-publicos/brasilapi'
import { salvarCliente, verificarDocumento, type EstadoForm } from '../acoes'
import { ESTADOS_CIVIS, ORIGENS_CLIENTE, STATUS_CLIENTE } from '../esquemas'

type Opcao = { id: string; nome: string }

/** Campo de texto controlado (para o preenchimento automático), com máscara opcional. */
function CampoTexto({
  nome,
  rotulo,
  valor,
  aoMudar,
  mascara,
  erro,
  ajuda,
  ...props
}: Omit<React.ComponentProps<typeof Input>, 'value' | 'onChange'> & {
  nome: string
  rotulo: string
  valor: string
  aoMudar: (v: string) => void
  mascara?: TipoMascara
  erro?: string
  ajuda?: React.ReactNode
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={nome}>{rotulo}</Label>
      <Input
        id={nome}
        name={nome}
        value={valor}
        onChange={(e) => aoMudar(mascara ? MASCARAS[mascara](e.target.value) : e.target.value)}
        aria-invalid={erro ? true : undefined}
        aria-describedby={erro ? `${nome}-erro` : undefined}
        {...props}
      />
      {ajuda}
      {erro && (
        <p id={`${nome}-erro`} className="text-status-erro text-sm">
          {erro}
        </p>
      )}
    </div>
  )
}

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <Card className="space-y-4 p-5">
      <h2 className="text-base font-semibold">{titulo}</h2>
      {children}
    </Card>
  )
}

const dataBr = (iso: string | null | undefined) => (iso ? formatarData(iso) : '')
const moedaBr = (v: number | null | undefined) =>
  v === null || v === undefined ? '' : MASCARAS.moeda(String(Math.round(v * 100)))

const CAMPOS_TEXTO = [
  'nome',
  'nome_fantasia',
  'documento',
  'data_nascimento',
  'profissao',
  'cnae',
  'rntrc',
  'cnh_numero',
  'cnh_categoria',
  'cnh_validade',
  'inscricao_estadual',
  'renda_mensal',
  'faturamento_anual',
  'cliente_desde',
  'email',
  'telefone',
  'whatsapp',
  'cep',
  'logradouro',
  'numero',
  'complemento',
  'bairro',
  'cidade',
  'uf',
  'indicado_por',
  'consentimento_lgpd_em',
  'consentimento_lgpd_canal',
] as const
type CampoTextoNome = (typeof CAMPOS_TEXTO)[number]

function valoresIniciais(c?: Cliente): Record<CampoTextoNome, string> {
  const v = {} as Record<CampoTextoNome, string>
  for (const k of CAMPOS_TEXTO) v[k] = ''
  if (!c) return v
  for (const k of CAMPOS_TEXTO) {
    const bruto = c[k as keyof Cliente]
    v[k] =
      typeof bruto === 'string' ? bruto : bruto === null || bruto === undefined ? '' : String(bruto)
  }
  v.documento = c.documento ? MASCARAS['cpf-cnpj'](c.documento) : ''
  for (const k of [
    'data_nascimento',
    'cnh_validade',
    'cliente_desde',
    'consentimento_lgpd_em',
  ] as const)
    v[k] = dataBr(c[k])
  v.renda_mensal = moedaBr(c.renda_mensal)
  v.faturamento_anual = moedaBr(c.faturamento_anual)
  return v
}

export function FormularioCliente({
  cliente,
  corretores,
  usuarioId,
  ehAdmin,
}: {
  cliente?: Cliente
  corretores: Opcao[]
  usuarioId: string
  ehAdmin: boolean
}) {
  const router = useRouter()
  const [estado, enviar, enviando] = useActionState<EstadoForm, FormData>(
    salvarCliente.bind(null, cliente?.id ?? null),
    {},
  )
  const [tipo, setTipo] = useState<'pf' | 'pj'>((cliente?.tipo as 'pf' | 'pj') ?? 'pj')
  const [v, setV] = useState(() => valoresIniciais(cliente))
  const [aviso, setAviso] = useState<EstadoForm['duplicado'] | null>(null)
  const [socios, setSocios] = useState<{ nome: string; qualificacao: string }[]>([])
  const [situacao, setSituacao] = useState('')
  const [consultando, iniciar] = useTransition()
  const campo = (k: CampoTextoNome) => ({
    valor: v[k],
    aoMudar: (x: string) => setV((a) => ({ ...a, [k]: x })),
  })
  const erro = (k: string) => estado.campos?.[k]

  useEffect(() => {
    if (estado.ok && estado.id) {
      toast.success(cliente ? 'Alterações salvas.' : 'Cliente cadastrado.')
      router.push(`/clientes/${estado.id}`)
    }
  }, [estado, cliente, router])

  function aoSairDoDocumento() {
    const doc = v.documento.replace(/[^0-9A-Za-z]/g, '')
    if (doc.length !== 11 && doc.length !== 14) return
    iniciar(async () => {
      const existente = await verificarDocumento(doc)
      setAviso(existente && existente.clienteId !== cliente?.id ? existente : null)
    })
  }

  function preencherPeloCnpj() {
    iniciar(async () => {
      const d = await consultarCnpj(v.documento)
      if (!d) {
        toast.error('Não foi possível consultar este CNPJ agora. Preencha à mão.')
        return
      }
      setV((a) => ({
        ...a,
        nome: d.razaoSocial || a.nome,
        nome_fantasia: d.nomeFantasia || a.nome_fantasia,
        cnae: d.cnae || a.cnae,
        email: a.email || d.email,
        telefone: a.telefone || (d.telefone ? MASCARAS.telefone(d.telefone) : ''),
        data_nascimento: d.dataAbertura ? formatarData(d.dataAbertura) : a.data_nascimento,
        cep: d.cep ? MASCARAS.cep(d.cep) : a.cep,
        logradouro: d.logradouro || a.logradouro,
        numero: d.numero || a.numero,
        complemento: d.complemento || a.complemento,
        bairro: d.bairro || a.bairro,
        cidade: d.cidade || a.cidade,
        uf: d.uf || a.uf,
      }))
      setSocios(d.socios)
      setSituacao(d.situacao)
      toast.success('Dados da Receita preenchidos. Confira antes de salvar.')
    })
  }

  function preencherPeloCep() {
    if (v.cep.replace(/\D/g, '').length !== 8) return
    iniciar(async () => {
      const e = await consultarCep(v.cep)
      if (!e) return
      setV((a) => ({
        ...a,
        logradouro: e.logradouro || a.logradouro,
        bairro: e.bairro || a.bairro,
        cidade: e.cidade || a.cidade,
        uf: e.uf || a.uf,
      }))
    })
  }

  const avisoMostrado = aviso ?? estado.duplicado ?? null
  const pj = tipo === 'pj'
  const cnpjCompleto = pj && v.documento.replace(/[^0-9A-Za-z]/g, '').length === 14

  return (
    <form action={enviar} className="space-y-5" noValidate>
      {estado.erro && <Alert tom="erro">{estado.erro}</Alert>}

      <Secao titulo="Identificação">
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Tipo</legend>
          <div className="flex gap-2">
            {(['pj', 'pf'] as const).map((t) => (
              <label
                key={t}
                className="has-[:checked]:bg-menu-ativo has-[:checked]:text-menu-ativo-texto border-border flex min-h-11 cursor-pointer items-center rounded-full border px-4 text-sm font-medium"
              >
                <input
                  type="radio"
                  name="tipo"
                  value={t}
                  checked={tipo === t}
                  onChange={() => setTipo(t)}
                  className="sr-only"
                />
                {t === 'pj' ? 'Empresa' : 'Pessoa física'}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <CampoTexto
            nome="documento"
            rotulo={pj ? 'CNPJ' : 'CPF'}
            mascara={pj ? 'cnpj' : 'cpf'}
            inputMode={pj ? 'text' : 'numeric'}
            onBlur={aoSairDoDocumento}
            erro={erro('documento')}
            {...campo('documento')}
            ajuda={
              pj && (
                <Button
                  type="button"
                  variant="contorno"
                  size="sm"
                  onClick={preencherPeloCnpj}
                  disabled={!cnpjCompleto || consultando}
                >
                  {consultando ? (
                    <Loader2 className="animate-spin" aria-hidden />
                  ) : (
                    <Search aria-hidden />
                  )}{' '}
                  Preencher pela Receita
                </Button>
              )
            }
          />
          <CampoTexto
            nome="nome"
            rotulo={pj ? 'Razão social' : 'Nome completo'}
            erro={erro('nome')}
            {...campo('nome')}
          />
        </div>

        {avisoMostrado && (
          <Alert tom="atencao">
            Este {pj ? 'CNPJ' : 'CPF'} já está cadastrado
            {avisoMostrado.nome ? ` como ${avisoMostrado.nome}` : ''}
            {avisoMostrado.responsavel ? ` (atendido por ${avisoMostrado.responsavel})` : ''}.{' '}
            {avisoMostrado.clienteId && (
              <Link href={`/clientes/${avisoMostrado.clienteId}`} className="font-medium underline">
                Abrir a ficha
              </Link>
            )}
          </Alert>
        )}
        {situacao && situacao.toUpperCase() !== 'ATIVA' && (
          <Alert tom="atencao">Situação na Receita: {situacao}.</Alert>
        )}
        {socios.length > 0 && (
          <Alert tom="info">
            <p className="font-medium">Quadro societário na Receita</p>
            <ul className="mt-1 list-disc pl-5">
              {socios.map((s) => (
                <li key={s.nome}>
                  {s.nome} <span className="text-muted-foreground">— {s.qualificacao}</span>
                </li>
              ))}
            </ul>
            <p className="text-muted-foreground mt-1">
              Depois de salvar, cadastre os sócios na aba Vínculos.
            </p>
          </Alert>
        )}

        {pj ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoTexto
              nome="nome_fantasia"
              rotulo="Nome fantasia"
              erro={erro('nome_fantasia')}
              {...campo('nome_fantasia')}
            />
            <CampoTexto
              nome="data_nascimento"
              rotulo="Data de fundação"
              mascara="data"
              inputMode="numeric"
              placeholder="dd/mm/aaaa"
              erro={erro('data_nascimento')}
              {...campo('data_nascimento')}
            />
            <CampoTexto
              nome="cnae"
              rotulo="Atividade (CNAE)"
              erro={erro('cnae')}
              {...campo('cnae')}
            />
            <CampoTexto
              nome="inscricao_estadual"
              rotulo="Inscrição estadual"
              erro={erro('inscricao_estadual')}
              {...campo('inscricao_estadual')}
            />
            <CampoTexto
              nome="rntrc"
              rotulo="RNTRC (transportadoras)"
              erro={erro('rntrc')}
              {...campo('rntrc')}
            />
            <CampoTexto
              nome="faturamento_anual"
              rotulo="Faturamento anual"
              mascara="moeda"
              inputMode="numeric"
              erro={erro('faturamento_anual')}
              {...campo('faturamento_anual')}
            />
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoTexto
              nome="data_nascimento"
              rotulo="Data de nascimento"
              mascara="data"
              inputMode="numeric"
              placeholder="dd/mm/aaaa"
              erro={erro('data_nascimento')}
              {...campo('data_nascimento')}
            />
            <CampoSelecao
              nome="estado_civil"
              rotulo="Estado civil"
              defaultValue={cliente?.estado_civil ?? ''}
              erro={erro('estado_civil')}
            >
              <option value="">Não informado</option>
              {Object.entries(ESTADOS_CIVIS).map(([k, r]) => (
                <option key={k} value={k}>
                  {r}
                </option>
              ))}
            </CampoSelecao>
            <CampoTexto
              nome="profissao"
              rotulo="Profissão"
              erro={erro('profissao')}
              {...campo('profissao')}
            />
            <CampoTexto
              nome="renda_mensal"
              rotulo="Renda mensal"
              mascara="moeda"
              inputMode="numeric"
              erro={erro('renda_mensal')}
              {...campo('renda_mensal')}
            />
            <CampoTexto
              nome="cnh_numero"
              rotulo="Número da CNH"
              inputMode="numeric"
              erro={erro('cnh_numero')}
              {...campo('cnh_numero')}
            />
            <div className="grid grid-cols-2 gap-4">
              <CampoTexto
                nome="cnh_categoria"
                rotulo="Categoria"
                placeholder="AB"
                erro={erro('cnh_categoria')}
                {...campo('cnh_categoria')}
              />
              <CampoTexto
                nome="cnh_validade"
                rotulo="Validade da CNH"
                mascara="data"
                inputMode="numeric"
                placeholder="dd/mm/aaaa"
                erro={erro('cnh_validade')}
                {...campo('cnh_validade')}
              />
            </div>
            <CampoTexto
              nome="inscricao_estadual"
              rotulo="Inscrição estadual (produtor rural)"
              erro={erro('inscricao_estadual')}
              {...campo('inscricao_estadual')}
            />
            <CampoTexto
              nome="rntrc"
              rotulo="RNTRC (autônomo)"
              erro={erro('rntrc')}
              {...campo('rntrc')}
            />
          </div>
        )}
      </Secao>

      <Secao titulo="Contato">
        <div className="grid gap-4 sm:grid-cols-3">
          <CampoTexto
            nome="email"
            rotulo="E-mail"
            type="email"
            erro={erro('email')}
            {...campo('email')}
          />
          <CampoTexto
            nome="telefone"
            rotulo="Telefone"
            mascara="telefone"
            inputMode="tel"
            erro={erro('telefone')}
            {...campo('telefone')}
          />
          <CampoTexto
            nome="whatsapp"
            rotulo="WhatsApp"
            mascara="telefone"
            inputMode="tel"
            erro={erro('whatsapp')}
            {...campo('whatsapp')}
          />
        </div>
      </Secao>

      <Secao titulo="Endereço">
        <div className="grid gap-4 sm:grid-cols-4">
          <CampoTexto
            nome="cep"
            rotulo="CEP"
            mascara="cep"
            inputMode="numeric"
            onBlur={preencherPeloCep}
            erro={erro('cep')}
            {...campo('cep')}
          />
          <div className="sm:col-span-3">
            <CampoTexto
              nome="logradouro"
              rotulo="Logradouro"
              erro={erro('logradouro')}
              {...campo('logradouro')}
            />
          </div>
          <CampoTexto nome="numero" rotulo="Número" erro={erro('numero')} {...campo('numero')} />
          <CampoTexto
            nome="complemento"
            rotulo="Complemento"
            erro={erro('complemento')}
            {...campo('complemento')}
          />
          <CampoTexto nome="bairro" rotulo="Bairro" erro={erro('bairro')} {...campo('bairro')} />
          <div className="grid grid-cols-[1fr_5rem] gap-4">
            <CampoTexto nome="cidade" rotulo="Cidade" erro={erro('cidade')} {...campo('cidade')} />
            <CampoTexto nome="uf" rotulo="UF" maxLength={2} erro={erro('uf')} {...campo('uf')} />
          </div>
        </div>
      </Secao>

      <Secao titulo="Relacionamento">
        <div className="grid gap-4 sm:grid-cols-3">
          <CampoSelecao
            nome="status"
            rotulo="Situação"
            defaultValue={cliente?.status ?? 'ativo'}
            erro={erro('status')}
          >
            {Object.entries(STATUS_CLIENTE).map(([k, r]) => (
              <option key={k} value={k}>
                {r}
              </option>
            ))}
          </CampoSelecao>
          <CampoTexto
            nome="cliente_desde"
            rotulo="Cliente desde"
            mascara="data"
            inputMode="numeric"
            placeholder="dd/mm/aaaa"
            erro={erro('cliente_desde')}
            {...campo('cliente_desde')}
          />
          {ehAdmin || !cliente ? (
            <CampoSelecao
              nome="corretor_responsavel_id"
              rotulo="Corretor responsável"
              defaultValue={cliente?.corretor_responsavel_id ?? usuarioId}
              erro={erro('corretor_responsavel_id')}
            >
              <option value="">Sem responsável</option>
              {corretores.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </CampoSelecao>
          ) : (
            <div className="space-y-1.5">
              <p className="text-sm font-medium">Corretor responsável</p>
              <p className="rounded-campo border-border bg-muted flex min-h-11 items-center border px-4 text-sm">
                {corretores.find((c) => c.id === cliente.corretor_responsavel_id)?.nome ??
                  'Sem responsável'}
              </p>
              <p className="text-muted-foreground text-xs">
                Só o administrador transfere a carteira.
              </p>
            </div>
          )}
          <CampoSelecao
            nome="origem"
            rotulo="Origem"
            defaultValue={cliente?.origem ?? ''}
            erro={erro('origem')}
          >
            <option value="">Não informada</option>
            {Object.entries(ORIGENS_CLIENTE).map(([k, r]) => (
              <option key={k} value={k}>
                {r}
              </option>
            ))}
          </CampoSelecao>
          <div className="sm:col-span-2">
            <CampoTexto
              nome="indicado_por"
              rotulo="Indicado por"
              erro={erro('indicado_por')}
              {...campo('indicado_por')}
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="observacoes">Observações</Label>
          <Textarea
            id="observacoes"
            name="observacoes"
            defaultValue={cliente?.observacoes ?? ''}
            rows={4}
          />
        </div>
      </Secao>

      <Secao titulo="LGPD">
        <p className="text-muted-foreground text-sm">
          Quando e como o cliente autorizou o uso dos dados (ex.: e-mail, WhatsApp, proposta
          assinada).
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <CampoTexto
            nome="consentimento_lgpd_em"
            rotulo="Data do consentimento"
            mascara="data"
            inputMode="numeric"
            placeholder="dd/mm/aaaa"
            erro={erro('consentimento_lgpd_em')}
            {...campo('consentimento_lgpd_em')}
          />
          <CampoTexto
            nome="consentimento_lgpd_canal"
            rotulo="Canal"
            erro={erro('consentimento_lgpd_canal')}
            {...campo('consentimento_lgpd_canal')}
          />
        </div>
      </Secao>

      <div className="bg-background/95 border-border sticky bottom-0 -mx-4 flex flex-col-reverse gap-2 border-t px-4 py-3 backdrop-blur sm:flex-row sm:justify-end">
        <Button type="button" variant="fantasma" onClick={() => router.back()}>
          Cancelar
        </Button>
        <Button type="submit" disabled={enviando}>
          {enviando ? 'Salvando…' : cliente ? 'Salvar alterações' : 'Cadastrar cliente'}
        </Button>
      </div>
    </form>
  )
}
