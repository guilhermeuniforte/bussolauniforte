'use client'

import { useState, useTransition } from 'react'
import { KeyRound, UserCheck, UserX } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { alterarSituacao, gerarLinkRedefinicao } from '../acoes'
import type { EstadoLink } from '../esquemas'
import { CaixaLink } from './caixa-link'
import { ExcluirUsuario, type OpcaoUsuario } from './excluir-usuario'

/** Ações de uma linha da lista de usuários. Desativar pede uma segunda confirmação. */
export function AcoesUsuario({
  id,
  nome,
  email,
  ativo,
  ehVoceMesmo,
  destinos,
}: {
  id: string
  nome: string
  email: string
  ativo: boolean
  ehVoceMesmo: boolean
  /** Usuários ativos que podem receber o histórico se este for excluído. */
  destinos: OpcaoUsuario[]
}) {
  const [pendente, iniciar] = useTransition()
  const [confirmando, setConfirmando] = useState(false)
  const [erro, setErro] = useState<string>()
  const [linkSenha, setLinkSenha] = useState<EstadoLink>()

  function mudarSituacao(novoAtivo: boolean) {
    setErro(undefined)
    iniciar(async () => {
      const r = await alterarSituacao(id, novoAtivo)
      if (r.erro) setErro(r.erro)
      setConfirmando(false)
    })
  }

  function gerarLink() {
    setErro(undefined)
    iniciar(async () => {
      const r = await gerarLinkRedefinicao(id)
      if (r.erro) setErro(r.erro)
      else setLinkSenha(r)
    })
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {ativo && (
          <Button
            type="button"
            size="sm"
            variant="contorno"
            onClick={gerarLink}
            disabled={pendente}
          >
            <KeyRound aria-hidden /> Gerar link de senha
          </Button>
        )}
        {!ehVoceMesmo &&
          (ativo ? (
            confirmando ? (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="perigo"
                  onClick={() => mudarSituacao(false)}
                  disabled={pendente}
                >
                  Confirmar desativação de {nome.split(' ')[0]}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="fantasma"
                  onClick={() => setConfirmando(false)}
                >
                  Cancelar
                </Button>
              </>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="contorno"
                onClick={() => setConfirmando(true)}
              >
                <UserX aria-hidden /> Desativar
              </Button>
            )
          ) : (
            <Button
              type="button"
              size="sm"
              variant="secundario"
              onClick={() => mudarSituacao(true)}
              disabled={pendente}
            >
              <UserCheck aria-hidden /> Reativar
            </Button>
          ))}
        {!ehVoceMesmo && !confirmando && (
          <ExcluirUsuario id={id} nome={nome} email={email} destinos={destinos} />
        )}
      </div>
      {erro && <Alert tom="erro">{erro}</Alert>}
      {linkSenha?.link && <CaixaLink link={linkSenha.link} para={linkSenha.para} tipo="senha" />}
    </div>
  )
}
