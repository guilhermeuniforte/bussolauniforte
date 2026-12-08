import { Suspense } from 'react'
import type { Metadata } from 'next'
import { Card, CardDescription, CardTitle } from '@/components/ui/card'
import { CabecalhoPagina } from '@/components/padroes/cabecalho-pagina'
import { exigirAdmin } from '@/features/auth/sessao'
import { criarClienteServidor } from '@/lib/supabase/cliente-servidor'
import { formatarData } from '@/lib/formatadores'
import { FormularioConvite } from '@/features/usuarios/componentes/formulario-convite'
import { AcoesUsuario } from '@/features/usuarios/componentes/acoes-usuario'

export const metadata: Metadata = { title: 'Usuários' }

function Situacao({ ativo }: { ativo: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm">
      <span
        className={`size-2 rounded-full ${ativo ? 'bg-status-ok' : 'bg-status-erro'}`}
        aria-hidden
      />
      {ativo ? 'Ativo' : 'Desativado'}
    </span>
  )
}

async function Conteudo() {
  const admin = await exigirAdmin()
  const supabase = await criarClienteServidor()
  const { data: usuarios } = await supabase
    .from('perfis')
    .select('id, nome, email, papel, ativo, criado_em')
    .order('nome')

  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Usuários"
        descricao="Convide a equipe, desative ou exclua acessos e gere links de senha."
        voltarPara="/configuracoes"
      />

      <Card className="space-y-4">
        <div>
          <CardTitle>Convidar</CardTitle>
          <CardDescription className="mt-1">
            O sistema gera um link de convite. Envie para a pessoa; ela abre, cria a senha e já
            entra.
          </CardDescription>
        </div>
        <FormularioConvite />
      </Card>

      <Card className="space-y-4">
        <CardTitle>Equipe</CardTitle>
        <ul className="divide-border divide-y">
          {(usuarios ?? []).map((u) => (
            <li
              key={u.id}
              className="flex flex-col gap-3 py-4 md:flex-row md:items-start md:justify-between"
            >
              <div className="min-w-0">
                <p className="text-foreground font-medium">
                  {u.nome}
                  {u.id === admin.id && <span className="text-muted-foreground"> (você)</span>}
                </p>
                <p className="text-muted-foreground truncate text-sm">{u.email}</p>
                <div className="text-muted-foreground mt-1 flex flex-wrap items-center gap-3 text-sm">
                  <span>{u.papel === 'admin' ? 'Administrador' : 'Corretor'}</span>
                  <Situacao ativo={u.ativo} />
                  <span>Desde {formatarData(u.criado_em)}</span>
                </div>
              </div>
              <AcoesUsuario
                id={u.id}
                nome={u.nome}
                email={u.email}
                ativo={u.ativo}
                ehVoceMesmo={u.id === admin.id}
                destinos={(usuarios ?? [])
                  .filter((d) => d.ativo && d.id !== u.id)
                  .map((d) => ({ id: d.id, nome: d.nome }))}
              />
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}

export default function PaginaUsuarios() {
  return (
    <Suspense fallback={null}>
      <Conteudo />
    </Suspense>
  )
}
