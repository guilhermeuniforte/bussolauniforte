'use client'

import { Cake, Mail, MessageCircle, Pencil, Phone, Plus, Star } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { CampoMascara } from '@/components/padroes/campo-mascara'
import { DialogoFormulario } from '@/components/padroes/dialogo-formulario'
import { EstadoVazio } from '@/components/padroes/estados'
import { Campo } from '@/features/auth/componentes/campo'
import { formatarData } from '@/lib/formatadores'
import type { ContatoCliente } from '@/lib/supabase/database.types'
import { salvarItem } from '../acoes'
import { BotaoExcluirItem } from './botao-excluir-item'
import { ListaValores } from './lista-valores'

/** Telefones do contato (registros antigos podem ter só telefone/whatsapp). */
function telefonesDe(c?: ContatoCliente) {
  if (!c) return []
  if (c.telefones?.length) return c.telefones
  return [c.telefone, c.whatsapp].filter((t): t is string => !!t)
}
function emailsDe(c?: ContatoCliente) {
  if (!c) return []
  if (c.emails?.length) return c.emails
  return c.email ? [c.email] : []
}

function FormularioContato({
  clienteId,
  contato,
  pf,
}: {
  clienteId: string
  contato?: ContatoCliente
  /** Pessoa física: o campo cargo vira "Parentesco". */
  pf: boolean
}) {
  return (
    <DialogoFormulario
      acao={salvarItem.bind(null, 'contatos_cliente', clienteId, contato?.id ?? null)}
      titulo={contato ? `Editar ${contato.nome}` : 'Novo contato'}
      descricao={
        pf
          ? 'Telefones, e-mails e pessoas de contato: cônjuge, filhos, pais…'
          : 'Telefones, e-mails e pessoas de contato: financeiro, sócio, gestor de frota…'
      }
      mensagemOk={contato ? 'Contato atualizado.' : 'Contato cadastrado.'}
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
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo nome="nome" rotulo="Nome" defaultValue={contato?.nome} erro={e.campos?.nome} />
            <Campo
              nome="cargo"
              rotulo={pf ? 'Parentesco' : 'Cargo / função'}
              placeholder={pf ? 'Ex.: cônjuge, filho(a), mãe' : 'Ex.: financeiro, sócio'}
              defaultValue={contato?.cargo ?? ''}
              erro={e.campos?.cargo}
            />
            <ListaValores
              nome="telefones"
              rotulo="Telefone / WhatsApp"
              tipo="telefone"
              iniciais={telefonesDe(contato)}
              erro={e.campos?.telefones}
            />
            <CampoMascara
              nome="data_nascimento"
              rotulo="Data de nascimento (aniversário)"
              mascara="data"
              inputMode="numeric"
              placeholder="dd/mm/aaaa"
              valorInicial={contato?.data_nascimento ? formatarData(contato.data_nascimento) : ''}
              erro={e.campos?.data_nascimento}
            />
            <ListaValores
              nome="emails"
              rotulo="E-mail"
              tipo="email"
              iniciais={emailsDe(contato)}
              erro={e.campos?.emails}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="observacoes">Observações</Label>
            <Textarea
              id="observacoes"
              name="observacoes"
              defaultValue={contato?.observacoes ?? ''}
            />
          </div>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
            <input
              type="checkbox"
              name="principal"
              defaultChecked={contato?.principal ?? false}
              className="size-5 accent-[var(--menu-ativo)]"
            />
            Contato principal
          </label>
        </>
      )}
    </DialogoFormulario>
  )
}

const soDigitos = (v: string) => v.replace(/\D/g, '')

export function ContatosCliente({
  clienteId,
  contatos,
  pf = false,
}: {
  clienteId: string
  contatos: ContatoCliente[]
  pf?: boolean
}) {
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <FormularioContato clienteId={clienteId} pf={pf} />
      </div>
      {contatos.length === 0 ? (
        <EstadoVazio
          titulo="Nenhum contato"
          descricao="Cadastre telefones, WhatsApp e e-mails do cliente e das pessoas de contato."
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {contatos.map((c) => (
            <li key={c.id}>
              <Card className="h-full p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="flex items-center gap-1.5 font-medium">
                      {c.nome}
                      {c.principal && (
                        <Star
                          className="fill-laranja text-laranja size-3.5"
                          aria-label="Principal"
                        />
                      )}
                    </p>
                    {c.cargo && <p className="text-muted-foreground text-xs">{c.cargo}</p>}
                    {c.data_nascimento && (
                      <p className="text-muted-foreground flex items-center gap-1 text-xs">
                        <Cake className="size-3" aria-hidden />{' '}
                        {formatarData(c.data_nascimento).slice(0, 5)}
                      </p>
                    )}
                  </div>
                  <div className="flex">
                    <FormularioContato clienteId={clienteId} contato={c} pf={pf} />
                    <BotaoExcluirItem
                      item="contatos_cliente"
                      clienteId={clienteId}
                      id={c.id}
                      nome={c.nome}
                    />
                  </div>
                </div>
                <div className="mt-3 space-y-1.5 text-sm">
                  {emailsDe(c).map((email) => (
                    <a
                      key={email}
                      href={`mailto:${email}`}
                      className="flex items-center gap-2 break-all hover:underline"
                    >
                      <Mail className="text-muted-foreground size-4 shrink-0" aria-hidden /> {email}
                    </a>
                  ))}
                  {telefonesDe(c).map((tel) => (
                    <div key={tel} className="flex items-center gap-2">
                      <a
                        href={`tel:+55${soDigitos(tel)}`}
                        className="flex items-center gap-2 hover:underline"
                      >
                        <Phone className="text-muted-foreground size-4" aria-hidden /> {tel}
                      </a>
                      <a
                        href={`https://wa.me/55${soDigitos(tel)}`}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`WhatsApp ${tel}`}
                        className="text-muted-foreground hover:text-foreground rounded-full p-1"
                      >
                        <MessageCircle className="size-4" aria-hidden />
                      </a>
                    </div>
                  ))}
                  {c.observacoes && <p className="text-muted-foreground pt-1">{c.observacoes}</p>}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
