'use client'

import { useEffect } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { toast } from 'sonner'

/** Mostra "Cliente cadastrado"/"Alterações salvas" depois do redirecionamento e limpa o endereço. */
export function AvisoSalvo({
  novo = 'Cliente cadastrado.',
  editado = 'Alterações salvas.',
}: {
  novo?: string
  editado?: string
}) {
  const params = useSearchParams()
  const router = useRouter()
  const caminho = usePathname()
  const salvo = params.get('salvo')
  useEffect(() => {
    if (!salvo) return
    toast.success(salvo === 'novo' ? novo : editado)
    const socios = Number(params.get('socios') ?? 0)
    if (socios > 0)
      toast.success(
        `${socios} sócio(s) da Receita cadastrado(s) como vínculo. Veja a aba Vínculos.`,
      )
    const restantes = new URLSearchParams(params.toString())
    restantes.delete('salvo')
    restantes.delete('socios')
    router.replace(restantes.size ? `${caminho}?${restantes}` : caminho, { scroll: false })
  }, [salvo, params, router, caminho, novo, editado])
  return null
}
