'use client'

import { useEffect } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { toast } from 'sonner'

/** Mostra "Cliente cadastrado"/"Alterações salvas" depois do redirecionamento e limpa o endereço. */
export function AvisoSalvo() {
  const params = useSearchParams()
  const router = useRouter()
  const caminho = usePathname()
  const salvo = params.get('salvo')
  useEffect(() => {
    if (!salvo) return
    toast.success(salvo === 'novo' ? 'Cliente cadastrado.' : 'Alterações salvas.')
    const novo = new URLSearchParams(params.toString())
    novo.delete('salvo')
    router.replace(novo.size ? `${caminho}?${novo}` : caminho, { scroll: false })
  }, [salvo, params, router, caminho])
  return null
}
