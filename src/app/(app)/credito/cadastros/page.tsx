import { redirect } from 'next/navigation'

// Instituições e produtos foram para Configurações → Cadastros (Módulo 42).
export default function PaginaCadastrosCredito() {
  redirect('/cadastros/instituicoes-produtos')
}
