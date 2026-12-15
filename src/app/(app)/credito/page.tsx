import { redirect } from 'next/navigation'

// Produtos Financeiros (Módulo 42): a área é só de consórcios.
export default function PaginaCredito() {
  redirect('/credito/consorcios')
}
