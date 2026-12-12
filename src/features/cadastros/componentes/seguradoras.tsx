'use client'

import { useRouter } from 'next/navigation'
import { ExternalLink, Mail, MessageCircle, Pencil, Phone, Plus } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { TabelaDados, type ColunaTabela } from '@/components/padroes/tabela-dados'
import { CampoMascara } from '@/components/padroes/campo-mascara'
import { EstadoVazio } from '@/components/padroes/estados'
import { Campo } from '@/features/auth/componentes/campo'
import type { ContatoSeguradora, Seguradora } from '@/lib/supabase/database.types'
import { ListaTelefones } from '@/features/telefones/componentes/telefones'
import { linkLigar, type TelefoneUtil } from '@/features/telefones/esquemas'
import { AREAS_CONTATO, type AreaContato } from '../esquemas'
import { BotaoExcluir } from './botao-excluir'
import { CampoAtivo, CampoSelecao, DialogoCadastro } from './dialogo-cadastro'

function CampoObservacoes({ valor }: { valor?: string | null }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor="observacoes" className="text-sm font-medium">
        Observações
      </label>
      <Textarea id="observacoes" name="observacoes" defaultValue={valor ?? ''} />
    </div>
  )
}

export function FormularioSeguradora({ seguradora }: { seguradora?: Seguradora }) {
  return (
    <DialogoCadastro
      entidade="seguradoras"
      id={seguradora?.id}
      titulo={seguradora ? `Editar ${seguradora.nome}` : 'Nova seguradora'}
      gatilho={
        seguradora ? (
          <Button variant="contorno">
            <Pencil aria-hidden /> Editar dados
          </Button>
        ) : (
          <Button>
            <Plus aria-hidden /> Nova seguradora
          </Button>
        )
      }
    >
      {(e) => (
        <>
          <Campo nome="nome" rotulo="Nome" defaultValue={seguradora?.nome} erro={e.campos?.nome} />
          <Campo
            nome="razao_social"
            rotulo="Razão social"
            defaultValue={seguradora?.razao_social ?? ''}
            erro={e.campos?.razao_social}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoMascara
              nome="cnpj"
              rotulo="CNPJ"
              mascara="cnpj"
              valorInicial={seguradora?.cnpj ?? ''}
              erro={e.campos?.cnpj}
            />
            <Campo
              nome="codigo_susep"
              rotulo="Código SUSEP"
              defaultValue={seguradora?.codigo_susep ?? ''}
              erro={e.campos?.codigo_susep}
            />
          </div>
          <Campo
            nome="site"
            rotulo="Site"
            inputMode="url"
            defaultValue={seguradora?.site ?? ''}
            erro={e.campos?.site}
          />
          <Campo
            nome="portal_corretor"
            rotulo="Portal do corretor"
            inputMode="url"
            defaultValue={seguradora?.portal_corretor ?? ''}
            erro={e.campos?.portal_corretor}
          />
          <Campo
            nome="dominios_email"
            rotulo="Domínios de e-mail (leitura do Outlook)"
            placeholder="ex.: portoseguro.com.br, emissao.portoseguro.com.br"
            defaultValue={(seguradora?.dominios_email ?? []).join(', ')}
            erro={e.campos?.dominios_email}
          />
          <p className="text-muted-foreground -mt-2 text-xs">
            O domínio do site e dos e-mails dos contatos já valem; use aqui só os extras.
          </p>
          <CampoObservacoes valor={seguradora?.observacoes} />
          <CampoAtivo nome="ativa" rotulo="Ativa" marcado={seguradora?.ativa ?? true} />
        </>
      )}
    </DialogoCadastro>
  )
}

type SeguradoraLista = Seguradora & { contatos: number; assistencia: string | null }

export function ListaSeguradoras({
  seguradoras,
  podeEditar,
}: {
  seguradoras: SeguradoraLista[]
  podeEditar: boolean
}) {
  const router = useRouter()
  const colunas: ColunaTabela<SeguradoraLista>[] = [
    { chave: 'nome', titulo: 'Seguradora', valor: (s) => s.nome, ordenavel: true },
    { chave: 'cnpj', titulo: 'CNPJ', valor: (s) => s.cnpj ?? '—', ocultarNoCelular: true },
    {
      chave: 'susep',
      titulo: 'SUSEP',
      valor: (s) => s.codigo_susep ?? '—',
      ocultarNoCelular: true,
    },
    {
      chave: 'assistencia',
      titulo: 'Assistência 24h',
      valor: (s) => s.assistencia ?? '—',
      celula: (s) =>
        s.assistencia ? (
          <a
            href={linkLigar(s.assistencia)}
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1.5 tabular-nums hover:underline"
          >
            <Phone className="text-muted-foreground size-4" aria-hidden /> {s.assistencia}
          </a>
        ) : (
          '—'
        ),
    },
    {
      chave: 'contatos',
      titulo: 'Contatos',
      valor: (s) => s.contatos,
      ordenavel: true,
      alinhar: 'direita',
    },
    {
      chave: 'ativa',
      titulo: 'Situação',
      valor: (s) => (s.ativa ? 'Ativa' : 'Inativa'),
      celula: (s) => <Badge tom={s.ativa ? 'ok' : 'neutro'}>{s.ativa ? 'Ativa' : 'Inativa'}</Badge>,
    },
  ]
  return (
    <div className="space-y-4">
      {podeEditar && (
        <div className="flex justify-end">
          <FormularioSeguradora />
        </div>
      )}
      <TabelaDados
        linhas={seguradoras}
        colunas={colunas}
        chaveLinha={(s) => s.id}
        porPagina={25}
        buscaPlaceholder="Buscar seguradora…"
        nomeArquivo="seguradoras"
        aoClicarLinha={(s) => router.push(`/cadastros/seguradoras/${s.id}`)}
        filtros={[
          {
            chave: 'ativa',
            titulo: 'Situação',
            opcoes: ['Ativa', 'Inativa'].map((v) => ({ valor: v, rotulo: v })),
          },
        ]}
      />
    </div>
  )
}

function FormularioContato({
  seguradoraId,
  contato,
}: {
  seguradoraId: string
  contato?: ContatoSeguradora
}) {
  return (
    <DialogoCadastro
      entidade="contatos_seguradora"
      id={contato?.id}
      titulo={contato ? `Editar ${contato.nome}` : 'Novo contato'}
      gatilho={
        contato ? (
          <Button size="sm" variant="fantasma" aria-label={`Editar ${contato.nome}`}>
            <Pencil aria-hidden />
          </Button>
        ) : (
          <Button variant="secundario">
            <Plus aria-hidden /> Novo contato
          </Button>
        )
      }
    >
      {(e) => (
        <>
          <input type="hidden" name="seguradora_id" value={seguradoraId} />
          <Campo nome="nome" rotulo="Nome" defaultValue={contato?.nome} erro={e.campos?.nome} />
          <CampoSelecao
            nome="area"
            rotulo="Área"
            defaultValue={contato?.area ?? 'comercial'}
            erro={e.campos?.area}
          >
            {Object.entries(AREAS_CONTATO).map(([v, r]) => (
              <option key={v} value={v}>
                {r}
              </option>
            ))}
          </CampoSelecao>
          <Campo
            nome="email"
            rotulo="E-mail"
            type="email"
            defaultValue={contato?.email ?? ''}
            erro={e.campos?.email}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoMascara
              nome="telefone"
              rotulo="Telefone"
              mascara="telefone"
              valorInicial={contato?.telefone ?? ''}
              erro={e.campos?.telefone}
            />
            <CampoMascara
              nome="whatsapp"
              rotulo="WhatsApp"
              mascara="telefone"
              valorInicial={contato?.whatsapp ?? ''}
              erro={e.campos?.whatsapp}
            />
          </div>
          <CampoObservacoes valor={contato?.observacoes} />
        </>
      )}
    </DialogoCadastro>
  )
}

const soDigitos = (v: string) => v.replace(/\D/g, '')

function Dado({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-muted-foreground text-xs">{rotulo}</dt>
      <dd className="mt-0.5 text-sm break-words">{children || '—'}</dd>
    </div>
  )
}

function Link({ href }: { href: string | null }) {
  if (!href) return null
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="text-azul-violeta inline-flex items-center gap-1 underline-offset-2 hover:underline"
    >
      {href.replace(/^https?:\/\//, '')} <ExternalLink className="size-3" aria-hidden />
    </a>
  )
}

export function DetalheSeguradora({
  seguradora,
  contatos,
  telefones,
  podeEditar,
}: {
  seguradora: Seguradora
  contatos: ContatoSeguradora[]
  telefones: TelefoneUtil[]
  podeEditar: boolean
}) {
  const router = useRouter()
  return (
    <div className="space-y-6">
      <Card className="p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-semibold">Dados</h2>
            <Badge tom={seguradora.ativa ? 'ok' : 'neutro'}>
              {seguradora.ativa ? 'Ativa' : 'Inativa'}
            </Badge>
          </div>
          {podeEditar && (
            <div className="flex gap-2">
              <FormularioSeguradora seguradora={seguradora} />
              <BotaoExcluir
                entidade="seguradoras"
                id={seguradora.id}
                nome={seguradora.nome}
                aoExcluir={() => router.push('/cadastros/seguradoras')}
              />
            </div>
          )}
        </div>
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Dado rotulo="Razão social">{seguradora.razao_social}</Dado>
          <Dado rotulo="CNPJ">{seguradora.cnpj}</Dado>
          <Dado rotulo="Código SUSEP">{seguradora.codigo_susep}</Dado>
          <Dado rotulo="Site">
            <Link href={seguradora.site} />
          </Dado>
          <Dado rotulo="Portal do corretor">
            <Link href={seguradora.portal_corretor} />
          </Dado>
          <Dado rotulo="Observações">{seguradora.observacoes}</Dado>
        </dl>
      </Card>

      <ListaTelefones
        tipo="seguradora"
        titulo="Assistência 24h e atendimento"
        telefones={telefones}
        seguradoraId={seguradora.id}
        podeEditar={podeEditar}
      />

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Contatos</h2>
          {podeEditar && <FormularioContato seguradoraId={seguradora.id} />}
        </div>
        {contatos.length === 0 ? (
          <EstadoVazio
            titulo="Nenhum contato"
            descricao="Cadastre o comercial, o sinistro e a cobrança desta seguradora."
          />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {contatos.map((c) => (
              <li key={c.id}>
                <Card className="h-full p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium">{c.nome}</p>
                      <p className="text-muted-foreground text-xs">
                        {AREAS_CONTATO[c.area as AreaContato] ?? c.area}
                      </p>
                    </div>
                    {podeEditar && (
                      <div className="flex">
                        <FormularioContato seguradoraId={seguradora.id} contato={c} />
                        <BotaoExcluir entidade="contatos_seguradora" id={c.id} nome={c.nome} />
                      </div>
                    )}
                  </div>
                  <div className="mt-3 space-y-1.5 text-sm">
                    {c.email && (
                      <a
                        href={`mailto:${c.email}`}
                        className="flex items-center gap-2 hover:underline"
                      >
                        <Mail className="text-muted-foreground size-4" aria-hidden /> {c.email}
                      </a>
                    )}
                    {c.telefone && (
                      <a
                        href={`tel:+55${soDigitos(c.telefone)}`}
                        className="flex items-center gap-2 hover:underline"
                      >
                        <Phone className="text-muted-foreground size-4" aria-hidden /> {c.telefone}
                      </a>
                    )}
                    {c.whatsapp && (
                      <a
                        href={`https://wa.me/55${soDigitos(c.whatsapp)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-2 hover:underline"
                      >
                        <MessageCircle className="text-muted-foreground size-4" aria-hidden />{' '}
                        {c.whatsapp}
                      </a>
                    )}
                    {c.observacoes && <p className="text-muted-foreground pt-1">{c.observacoes}</p>}
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
