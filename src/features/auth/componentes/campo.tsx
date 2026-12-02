import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

/** Campo de formulário com rótulo e mensagem de erro acessível. */
export function Campo({
  nome,
  rotulo,
  erro,
  ...props
}: React.ComponentProps<typeof Input> & { nome: string; rotulo: string; erro?: string }) {
  const idErro = `${nome}-erro`
  return (
    <div className="space-y-1.5">
      <Label htmlFor={nome}>{rotulo}</Label>
      <Input
        id={nome}
        name={nome}
        aria-invalid={erro ? true : undefined}
        aria-describedby={erro ? idErro : undefined}
        {...props}
      />
      {erro && (
        <p id={idErro} className="text-status-erro text-sm">
          {erro}
        </p>
      )}
    </div>
  )
}
