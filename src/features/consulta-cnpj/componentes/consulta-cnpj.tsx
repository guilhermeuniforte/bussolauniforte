'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Building2, Download, ExternalLink, Search, UserPlus } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { CampoMascara } from '@/components/padroes/campo-mascara'
import { adicionarComoProspeccao, consultarCnpjInicio, type ResultadoConsulta } from '../acoes'
import { formatarCnpj, secoesConsulta } from '../formato'

const URL_ANTT = 'https://consultapublica.antt.gov.br/Site/ConsultaRNTRC.aspx'

type Ok = Exclude<ResultadoConsulta, { erro: string }>

/** Consulta de CNPJ no Início (Módulo 44): dados da Receita, PDF e prospecção. */
export function ConsultaCnpj() {
  const router = useRouter()
  const [pendente, iniciar] = useTransition()
  const [erro, setErro] = useState<string | null>(null)
  const [resultado, setResultado] = useState<Ok | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)

  function consultar(form: FormData) {
    setErro(null)
    iniciar(async () => {
      const r = await consultarCnpjInicio(String(form.get('cnpj') ?? ''))
      if ('erro' in r) setErro(r.erro)
      else {
        setAviso(null)
        setResultado(r)
      }
    })
  }

  function prospectar() {
    if (!resultado) return
    iniciar(async () => {
      const r = await adicionarComoProspeccao(resultado.cnpj)
      if ('erro' in r) setAviso(r.erro)
      else
        router.push(
          r.oportunidadeId ? `/comercial/${r.oportunidadeId}` : `/clientes/${r.clienteId}`,
        )
    })
  }

  return (
    <Card className="p-5">
      <form action={consultar} className="flex flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1">
          <CampoMascara nome="cnpj" rotulo="Consulta CNPJ" mascara="cnpj" required />
        </div>
        <Button type="submit" disabled={pendente}>
          <Search aria-hidden /> {pendente && !resultado ? 'Consultando…' : 'Consultar'}
        </Button>
        {/* ANTT: o site tem verificação anti-robô, então a consulta é feita lá. */}
        <Button asChild type="button" variant="contorno">
          <a href={URL_ANTT} target="_blank" rel="noopener noreferrer">
            <ExternalLink aria-hidden /> Consulta ANTT
          </a>
        </Button>
      </form>
      {erro && (
        <p className="text-status-erro mt-2 text-sm" role="alert">
          {erro}
        </p>
      )}

      <Dialog open={!!resultado} onOpenChange={(aberto) => !aberto && setResultado(null)}>
        <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
          {resultado && (
            <div className="space-y-5">
              <div>
                <DialogTitle className="flex items-start gap-2">
                  <Building2 className="mt-1 size-5 shrink-0" aria-hidden />
                  {resultado.dados.razaoSocial}
                </DialogTitle>
                <DialogDescription>
                  CNPJ {formatarCnpj(resultado.cnpj)} · dados públicos da Receita Federal
                </DialogDescription>
              </div>
              {resultado.cliente && (
                <Alert tom="info">
                  Já cadastrado como{' '}
                  <Link
                    href={`/clientes/${resultado.cliente.id}`}
                    className="font-medium underline"
                  >
                    {resultado.cliente.nome}
                  </Link>{' '}
                  ({resultado.cliente.status === 'prospect' ? 'prospect' : 'cliente'}).
                </Alert>
              )}
              {aviso && <Alert tom="erro">{aviso}</Alert>}
              {secoesConsulta(resultado.cnpj, resultado.dados).map((s) => (
                <section key={s.titulo} className="space-y-1.5">
                  <h3 className="text-estrutura text-sm font-semibold">{s.titulo}</h3>
                  <dl className="divide-border divide-y text-sm">
                    {s.linhas.map((l, i) => (
                      <div
                        key={`${s.titulo}-${i}`}
                        className="grid gap-1 py-1.5 sm:grid-cols-[10rem_1fr]"
                      >
                        <dt className="text-muted-foreground">{l.rotulo}</dt>
                        <dd>{l.valor}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ))}
              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <Button asChild variant="contorno">
                  <a href={`/api/consulta/cnpj/${resultado.cnpj}/pdf`} download>
                    <Download aria-hidden /> Baixar PDF
                  </a>
                </Button>
                {resultado.cliente ? (
                  <Button asChild>
                    <Link href={`/clientes/${resultado.cliente.id}`}>Abrir cadastro</Link>
                  </Button>
                ) : (
                  <Button onClick={prospectar} disabled={pendente}>
                    <UserPlus aria-hidden />{' '}
                    {pendente ? 'Adicionando…' : 'Adicionar como prospecção'}
                  </Button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  )
}
