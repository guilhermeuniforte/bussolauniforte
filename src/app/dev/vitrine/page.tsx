import { notFound } from 'next/navigation'
import { CascaApp } from '@/features/navegacao/casca-app'
import { Vitrine } from '@/features/design/vitrine'

/**
 * Vitrine com a casca do app e um usuário fictício, SÓ no computador de desenvolvimento
 * (para testes de tela e revisão visual sem banco). Em produção e nos previews a página não existe.
 */
export default function VitrineDesenvolvimento() {
  if (process.env.NODE_ENV === 'production') notFound()
  return (
    <CascaApp
      usuario={{
        id: '00000000-0000-0000-0000-000000000000',
        fotoUrl: null,
        fotoCaminho: null,
        nome: 'Guilherme Exemplo',
        email: 'exemplo@bussola.local',
        papel: 'admin',
        tema: 'automatico',
      }}
      menuRecolhido={false}
    >
      <Vitrine temaInicial="automatico" />
    </CascaApp>
  )
}
