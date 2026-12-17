// LGPD (Módulo 45): número de cartão de crédito que aparece num e-mail não entra no histórico.
// Fica só o final (**** **** **** 1234). Agrupado de 4 em 4 é sempre cartão; 15–16 dígitos seguidos
// só quando o texto fala de cartão (nº de apólice também pode ter esse tamanho).

const FALA_DE_CARTAO =
  /(cart[ãa]o|cr[ée]dito|d[ée]bito|visa|master|\belo\b|amex|hipercard|validade|cvv|bandeira)/i

export function mascararCartao(texto: string): string {
  if (!texto) return texto
  let v = texto.replace(/\b\d{4}([ .-])\d{4}\1\d{4}\1(\d{1,7})\b/g, '**** **** **** $2')
  if (FALA_DE_CARTAO.test(v)) v = v.replace(/\b\d{11,12}(\d{4})\b/g, '************$1')
  return v.replace(
    /((cvv|cvc|c[óo]d(igo)?\.?\s*(de\s+)?seguran[çc]a)\s*[:=]?\s*)\d{3,4}/gi,
    '$1***',
  )
}
