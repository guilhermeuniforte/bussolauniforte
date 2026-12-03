import { Card } from '@/components/ui/card'
import { mascaraCpfCnpj } from '@/lib/br/mascaras'
import { formatarData, formatarMoeda } from '@/lib/formatadores'
import type { Cliente } from '@/lib/supabase/database.types'
import { ESTADOS_CIVIS, ORIGENS_CLIENTE } from '../esquemas'

function Dado({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-muted-foreground text-xs">{rotulo}</dt>
      <dd className="mt-0.5 text-sm break-words">{children || '—'}</dd>
    </div>
  )
}

function Bloco({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <Card className="p-5">
      <h2 className="mb-4 text-base font-semibold">{titulo}</h2>
      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</dl>
    </Card>
  )
}

const soDigitos = (v: string) => v.replace(/\D/g, '')
const data = (v: string | null) => (v ? formatarData(v) : null)

export function DadosCliente({
  cliente: c,
  responsavel,
}: {
  cliente: Cliente
  responsavel: string | null
}) {
  const pj = c.tipo === 'pj'
  const endereco = [
    [c.logradouro, c.numero].filter(Boolean).join(', '),
    c.complemento,
    c.bairro,
    [c.cidade, c.uf].filter(Boolean).join('/'),
    c.cep,
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <div className="space-y-4">
      <Bloco titulo="Identificação">
        <Dado rotulo={pj ? 'CNPJ' : 'CPF'}>{c.documento ? mascaraCpfCnpj(c.documento) : null}</Dado>
        {pj ? (
          <>
            <Dado rotulo="Nome fantasia">{c.nome_fantasia}</Dado>
            <Dado rotulo="Fundação">{data(c.data_nascimento)}</Dado>
            <Dado rotulo="Atividade (CNAE)">{c.cnae}</Dado>
            <Dado rotulo="Inscrição estadual">{c.inscricao_estadual}</Dado>
            <Dado rotulo="RNTRC">{c.rntrc}</Dado>
            <Dado rotulo="Faturamento anual">
              {c.faturamento_anual !== null ? formatarMoeda(c.faturamento_anual) : null}
            </Dado>
          </>
        ) : (
          <>
            <Dado rotulo="Nascimento">{data(c.data_nascimento)}</Dado>
            <Dado rotulo="Estado civil">
              {c.estado_civil ? ESTADOS_CIVIS[c.estado_civil as keyof typeof ESTADOS_CIVIS] : null}
            </Dado>
            <Dado rotulo="Profissão">{c.profissao}</Dado>
            <Dado rotulo="Renda mensal">
              {c.renda_mensal !== null ? formatarMoeda(c.renda_mensal) : null}
            </Dado>
            <Dado rotulo="CNH">
              {[
                c.cnh_numero,
                c.cnh_categoria && `cat. ${c.cnh_categoria}`,
                c.cnh_validade && `válida até ${data(c.cnh_validade)}`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Dado>
            {(c.inscricao_estadual || c.rntrc) && (
              <Dado rotulo="IE / RNTRC">
                {[c.inscricao_estadual, c.rntrc].filter(Boolean).join(' · ')}
              </Dado>
            )}
          </>
        )}
      </Bloco>
      <Bloco titulo="Contato e endereço">
        <Dado rotulo="E-mail">
          {c.email && (
            <a href={`mailto:${c.email}`} className="hover:underline">
              {c.email}
            </a>
          )}
        </Dado>
        <Dado rotulo="Telefone">
          {c.telefone && (
            <a href={`tel:+55${soDigitos(c.telefone)}`} className="hover:underline">
              {c.telefone}
            </a>
          )}
        </Dado>
        <Dado rotulo="WhatsApp">
          {c.whatsapp && (
            <a
              href={`https://wa.me/55${soDigitos(c.whatsapp)}`}
              target="_blank"
              rel="noreferrer"
              className="hover:underline"
            >
              {c.whatsapp}
            </a>
          )}
        </Dado>
        <div className="sm:col-span-2 lg:col-span-3">
          <Dado rotulo="Endereço">{endereco}</Dado>
        </div>
      </Bloco>
      <Bloco titulo="Relacionamento">
        <Dado rotulo="Corretor responsável">{responsavel}</Dado>
        <Dado rotulo="Cliente desde">{data(c.cliente_desde)}</Dado>
        <Dado rotulo="Origem">
          {[
            c.origem ? ORIGENS_CLIENTE[c.origem as keyof typeof ORIGENS_CLIENTE] : null,
            c.indicado_por && `indicado por ${c.indicado_por}`,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Dado>
        <Dado rotulo="Consentimento LGPD">
          {[data(c.consentimento_lgpd_em), c.consentimento_lgpd_canal].filter(Boolean).join(' · ')}
        </Dado>
        <div className="sm:col-span-2 lg:col-span-3">
          <Dado rotulo="Observações">
            {c.observacoes && <span className="whitespace-pre-line">{c.observacoes}</span>}
          </Dado>
        </div>
      </Bloco>
    </div>
  )
}
