import {
  Bot,
  CalendarCheck,
  FileText,
  LayoutDashboard,
  Settings,
  Target,
  Wallet,
  Users,
  type LucideIcon,
  Cake,
} from 'lucide-react'

export type ItemMenu = {
  rotulo: string
  href: string
  icone: LucideIcon
  /** Módulo do plano em que a tela chega. Sem valor = já disponível. */
  emBreveModulo?: number
  /** Busca global: palavras extras para achar o item. */
  palavras?: string[]
  /** Outros caminhos que também marcam o item como ativo (ex.: Cadastros dentro de Configurações). */
  tambem?: string[]
}

export type SecaoMenu = { titulo: string; itens: ItemMenu[] }

/** Menu principal por áreas (D138): as mesmas da tela inicial. */
export const SECOES_MENU: SecaoMenu[] = [
  {
    titulo: 'Meu dia',
    itens: [
      { rotulo: 'Início', href: '/', icone: LayoutDashboard, palavras: ['meu dia', 'resumo'] },
      {
        rotulo: 'Agenda',
        href: '/agenda',
        icone: CalendarCheck,
        palavras: ['tarefas', 'compromisso', 'reunião', 'ata', 'calendário'],
      },
      {
        rotulo: 'Jarvis',
        href: '/jarvis',
        icone: Bot,
        palavras: ['assistente', 'comandos', 'voz'],
      },
    ],
  },
  {
    titulo: 'Clientes',
    itens: [
      {
        rotulo: 'Clientes',
        href: '/clientes',
        icone: Users,
        palavras: ['carteira', 'empresas', 'pessoas', 'vínculos'],
      },
      {
        rotulo: 'Aniversariantes',
        href: '/clientes/aniversariantes',
        icone: Cake,
        palavras: ['aniversário', 'parabéns', 'fundação', 'nascimento'],
      },
    ],
  },
  {
    titulo: 'Seguros',
    itens: [
      {
        rotulo: 'Apólices',
        href: '/apolices',
        icone: FileText,
        palavras: ['endossos', 'propostas', 'renovar', 'vencimentos'],
      },
      {
        rotulo: 'Comissões',
        href: '/comissoes',
        icone: Wallet,
        palavras: ['comissão', 'repasse', 'gestor', 'sac', 'recebido'],
      },
      { rotulo: 'Metas', href: '/metas', icone: Target },
    ],
  },
]

export const ITEM_CONFIGURACOES: ItemMenu = {
  rotulo: 'Configurações',
  href: '/configuracoes',
  icone: Settings,
  // Cadastros (seguradoras, ramos, produtos, parceiros, comissões...) fica dentro de Configurações.
  palavras: [
    'usuários',
    'perfil',
    'tema',
    'cadastros',
    'seguradoras',
    'ramos',
    'produtos',
    'parceiros',
    'comissão',
    'regras',
  ],
  tambem: ['/cadastros'],
}

export const TODOS_ITENS: ItemMenu[] = [...SECOES_MENU.flatMap((s) => s.itens), ITEM_CONFIGURACOES]

/** Item ativo: "/" só na raiz; os demais pelo começo do caminho. */
const casa = (href: string, caminho: string) =>
  href === '/' ? caminho === '/' : caminho === href || caminho.startsWith(`${href}/`)

/** Item do menu ativo no caminho atual; se outro item mais específico também casar, ele vence. */
export function itemAtivo(href: string, caminho: string) {
  const item = TODOS_ITENS.find((i) => i.href === href)
  if (item?.tambem?.some((t) => casa(t, caminho))) return true
  if (!casa(href, caminho)) return false
  return !TODOS_ITENS.some((i) => i.href.length > href.length && casa(i.href, caminho))
}
