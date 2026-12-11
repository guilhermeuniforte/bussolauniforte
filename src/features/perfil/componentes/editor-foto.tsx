'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ImagePlus, Minus, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { apagarAvatar, enviarAvatar } from '@/lib/storage/navegador'
import { definirFoto } from '../acoes'
import { calcularRecorte, limitarDeslocamento } from '../recorte'

const DIAMETRO = 240
const SAIDA = 400

/**
 * Trocar a foto do perfil: escolhe a imagem, arrasta para enquadrar e usa o zoom; grava um JPG
 * quadrado de 400 px na pasta da própria pessoa.
 */
export function EditorFoto({
  usuarioId,
  fotoAtual,
  aberto,
  aoFechar,
}: {
  usuarioId: string
  fotoAtual: string | null
  aberto: boolean
  aoFechar: () => void
}) {
  const router = useRouter()
  const entrada = useRef<HTMLInputElement>(null)
  const tela = useRef<HTMLCanvasElement>(null)
  const [imagem, setImagem] = useState<HTMLImageElement | null>(null)
  const [zoom, setZoom] = useState(1)
  const [desloc, setDesloc] = useState({ x: 0, y: 0 })
  const arraste = useRef<{ x: number; y: number; dx: number; dy: number } | null>(null)
  const [salvando, iniciar] = useTransition()

  useEffect(() => {
    if (!aberto) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- limpa ao fechar
      setImagem(null)
      setZoom(1)
      setDesloc({ x: 0, y: 0 })
    }
  }, [aberto])

  useEffect(() => {
    const c = tela.current
    if (!c || !imagem) return
    const ctx = c.getContext('2d')
    if (!ctx) return
    const r = calcularRecorte({
      largura: imagem.naturalWidth,
      altura: imagem.naturalHeight,
      zoom,
      deslocX: desloc.x,
      deslocY: desloc.y,
      diametro: DIAMETRO,
    })
    ctx.clearRect(0, 0, c.width, c.height)
    ctx.drawImage(imagem, r.sx, r.sy, r.lado, r.lado, 0, 0, c.width, c.height)
  }, [imagem, zoom, desloc])

  function escolher(arquivo: File | undefined) {
    if (!arquivo) return
    if (!/^image\//.test(arquivo.type)) return toast.error('Escolha uma imagem (JPG ou PNG).')
    const img = new Image()
    img.onload = () => {
      setImagem(img)
      setZoom(1)
      setDesloc({ x: 0, y: 0 })
    }
    img.onerror = () => toast.error('Não consegui abrir essa imagem.')
    img.src = URL.createObjectURL(arquivo)
  }

  function mover(x: number, y: number, novoZoom = zoom) {
    if (!imagem) return
    const d = limitarDeslocamento({
      largura: imagem.naturalWidth,
      altura: imagem.naturalHeight,
      zoom: novoZoom,
      deslocX: x,
      deslocY: y,
      diametro: DIAMETRO,
    })
    setDesloc({ x: d.deslocX, y: d.deslocY })
  }

  function mudarZoom(z: number) {
    const novo = Math.min(Math.max(z, 1), 4)
    setZoom(novo)
    mover(desloc.x, desloc.y, novo)
  }

  function salvar() {
    if (!imagem) return
    iniciar(async () => {
      const c = document.createElement('canvas')
      c.width = SAIDA
      c.height = SAIDA
      const r = calcularRecorte({
        largura: imagem.naturalWidth,
        altura: imagem.naturalHeight,
        zoom,
        deslocX: desloc.x,
        deslocY: desloc.y,
        diametro: DIAMETRO,
      })
      c.getContext('2d')?.drawImage(imagem, r.sx, r.sy, r.lado, r.lado, 0, 0, SAIDA, SAIDA)
      const foto = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.86))
      if (!foto) return void toast.error('Não consegui preparar a foto.')
      const caminho = `${usuarioId}/foto-${Date.now()}.jpg`
      const erro = await enviarAvatar(caminho, foto)
      if (erro) return void toast.error('Não consegui enviar a foto. Tente de novo.')
      const r2 = await definirFoto(caminho)
      if (r2.erro) return void toast.error(r2.erro)
      if (fotoAtual) await apagarAvatar(fotoAtual)
      toast.success('Foto atualizada.')
      aoFechar()
      router.refresh()
    })
  }

  return (
    <Dialog open={aberto} onOpenChange={(a) => !a && aoFechar()}>
      <DialogContent className="space-y-4 p-6">
        <DialogTitle>Foto do perfil</DialogTitle>
        <DialogDescription>Arraste para enquadrar e use o zoom.</DialogDescription>
        <input
          ref={entrada}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          onChange={(e) => escolher(e.target.files?.[0])}
          aria-label="Escolher foto"
        />
        {imagem ? (
          <div className="flex flex-col items-center gap-4">
            <canvas
              ref={tela}
              width={DIAMETRO * 2}
              height={DIAMETRO * 2}
              className="ring-border cursor-grab touch-none rounded-full ring-1 active:cursor-grabbing"
              style={{ width: DIAMETRO, height: DIAMETRO }}
              aria-label="Enquadramento da foto: arraste para mover"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                arraste.current = { x: e.clientX, y: e.clientY, dx: desloc.x, dy: desloc.y }
              }}
              onPointerMove={(e) => {
                const a = arraste.current
                if (a) mover(a.dx + e.clientX - a.x, a.dy + e.clientY - a.y)
              }}
              onPointerUp={() => (arraste.current = null)}
              onWheel={(e) => mudarZoom(zoom - e.deltaY / 500)}
            />
            <div className="flex w-full max-w-xs items-center gap-3">
              <Button
                type="button"
                size="sm"
                variant="fantasma"
                aria-label="Diminuir zoom"
                onClick={() => mudarZoom(zoom - 0.25)}
              >
                <Minus aria-hidden />
              </Button>
              <input
                type="range"
                min={1}
                max={4}
                step={0.01}
                value={zoom}
                onChange={(e) => mudarZoom(Number(e.target.value))}
                className="accent-laranja flex-1"
                aria-label="Zoom"
              />
              <Button
                type="button"
                size="sm"
                variant="fantasma"
                aria-label="Aumentar zoom"
                onClick={() => mudarZoom(zoom + 0.25)}
              >
                <Plus aria-hidden />
              </Button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => entrada.current?.click()}
            className="border-border hover:bg-muted flex w-full flex-col items-center gap-2 rounded-xl border border-dashed py-10 text-sm"
          >
            <ImagePlus className="text-muted-foreground size-8" aria-hidden />
            Escolher uma foto
          </button>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          {imagem && (
            <Button type="button" variant="fantasma" onClick={() => entrada.current?.click()}>
              Outra foto
            </Button>
          )}
          <Button type="button" variant="contorno" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button type="button" disabled={!imagem || salvando} onClick={salvar}>
            {salvando ? 'Salvando…' : 'Salvar foto'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
