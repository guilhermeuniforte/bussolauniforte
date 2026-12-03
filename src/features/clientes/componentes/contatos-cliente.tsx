'use client'

import { Mail, MessageCircle, Pencil, Phone, Plus, Star } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { CampoMascara } from '@/components/padroes/campo-mascara'
import { DialogoFormulario } from '@/components/padroes/dialogo-formulario'
import { EstadoVazio } from '@/components/padroes/estados'
import { Campo } from '@/features/auth/componentes/campo'
import type { ContatoCliente } from '@/lib/supabase/database.types'
import { salvarItem } from '../acoes'
import { BotaoExcluirItem } from './botao-excluir-item'

function FormularioContato({
  clienteId,
  contato,
}: {
  clienteId: string
  contato?: ContatoCliente
}) {
  return (
    <DialogoFormulario
      acao={salvarItem.bind(null, 'contatos_cliente', clienteId, contato?.id ?? null)}
      titulo={contato ? `Editar ${contato.nome}` : 'Novo contato'}
      descricao="Telefones, e-mails e pessoas de contato: financeiro, sócio, gestor de frota…"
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
              rotulo="Cargo / função"
              defaultValue={contato?.cargo ?? ''}
              erro={e.campos?.cargo}
            />
            <Campo
              nome="email"
              rotulo="E-mail"
              type="email"
              defaultValue={contato?.email ?? ''}
              erro={e.campos?.email}
            />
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
}: {
  clienteId: string
  contatos: ContatoCliente[]
}) {
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <FormularioContato clienteId={clienteId} />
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
                  </div>
                  <div className="flex">
                    <FormularioContato clienteId={clienteId} contato={c} />
                    <BotaoExcluirItem
                      item="contatos_cliente"
                      clienteId={clienteId}
                      id={c.id}
                      nome={c.nome}
                    />
                  </div>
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
    </div>
  )
}
