// Módulo 51 (D191) — "Atualizar do SAC". Roda na aba do SacWeb já logada (pelo favorito ou colado
// pelo Claude). Emite os relatórios do "Meus Relatórios", lê o Excel aqui mesmo (sem baixar nada no
// computador), separa as linhas dos nossos corretores e manda para a aba da Bússola
// (/configuracoes/sac), que grava com a sessão de quem está logado.
// Só emite relatórios: nunca aciona excluir, duplicar, alterar, enviar ou sair.
;(() => {
  'use strict'
  if (!/datasetparceiros\.com\.br$/.test(location.hostname)) {
    alert('Abra o SacWeb (datasetparceiros.com.br), entre com seu usuário e clique de novo.')
    return
  }
  const script = document.currentScript
  const BUSSOLA = (script && script.src && new URL(script.src).origin) || window.__bussolaOrigem
  if (!BUSSOLA) return
  if (window.__bussolaSac && window.__bussolaSac.rodando) {
    window.__bussolaSac.mostrar('Já está atualizando. Aguarde terminar.')
    return
  }
  const PROIBIDOS =
    /(bexcluir|Bexcluir|ImgDuplicar|Exclusao|btnLogout|Incluir|btnEnviar|btnAlterar)/
  const AMP = String.fromCharCode(38)
  const S = (window.__bussolaSac = { rodando: true, parar: false })
  // Se outra cópia do roteiro começar nesta aba, esta para (nunca duas emitindo ao mesmo tempo:
  // o Excel do SAC é sempre o do último relatório emitido na sessão).
  const substituido = () => window.__bussolaSac !== S
  const espera = (ms) => new Promise((r) => setTimeout(r, ms))
  const parse = (h) => new DOMParser().parseFromString(h, 'text/html')
  const semAcento = (t) =>
    String(t == null ? '' : t)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/\s+/g, ' ')
  const br = (iso) => iso.split('-').reverse().join('/')

  // ---- painel na tela do SAC ----
  const painel = document.createElement('div')
  painel.style.cssText =
    'position:fixed;right:16px;bottom:16px;z-index:99999;width:360px;max-height:50vh;overflow:auto;' +
    'background:#26265B;color:#fff;font:13px/1.4 Poppins,Arial,sans-serif;padding:12px 14px;' +
    'border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.3)'
  painel.innerHTML =
    '<b style="color:#FE5C01">Bússola</b> · Atualizar do SAC ' +
    '<button style="float:right;background:none;border:0;color:#fff;cursor:pointer">✕</button>' +
    '<div data-log style="margin-top:8px"></div>'
  painel.querySelector('button').onclick = () => {
    S.parar = true
    painel.remove()
  }
  document.body.appendChild(painel)
  const log = painel.querySelector('[data-log]')
  S.mostrar = (texto) => {
    const p = document.createElement('div')
    p.textContent = texto
    log.prepend(p)
    if (S.janela) S.janela.postMessage({ tipo: 'log', texto }, BUSSOLA)
  }

  // ---- conversa com a aba da Bússola ----
  const esperando = new Map()
  let config = null
  window.addEventListener('message', (e) => {
    if (e.origin !== BUSSOLA || substituido()) return
    const m = e.data || {}
    if (m.tipo === 'pronto') S.janela = e.source
    if (m.tipo === 'config') config = m
    if (m.id && esperando.has(m.id)) {
      esperando.get(m.id)(m)
      esperando.delete(m.id)
    }
    if (m.tipo === 'iniciado' && esperando.has('iniciado')) esperando.get('iniciado')(m)
    if (m.tipo === 'concluido' && esperando.has('concluido')) esperando.get('concluido')(m)
  })
  const aguardar = (id, enviar, ms = 600000) =>
    new Promise((ok) => {
      const t = setTimeout(() => {
        esperando.delete(id)
        ok({ ok: false, motivo: 'sem resposta da Bússola' })
      }, ms)
      esperando.set(id, (m) => {
        clearTimeout(t)
        ok(m)
      })
      enviar()
    })

  // ---- SAC: emitir relatório e ler o Excel ----
  async function postar(url, doc, campos, clique) {
    const fd = new FormData(doc.forms[0])
    fd.set('__EVENTTARGET', '')
    fd.set('__EVENTARGUMENT', '')
    for (const [k, v] of Object.entries(campos || {})) fd.set(k, v)
    if (clique) {
      fd.append(clique + '.x', '5')
      fd.append(clique + '.y', '5')
    }
    const corpo = new URLSearchParams(
      [...fd].filter(
        ([k, v]) =>
          typeof v === 'string' &&
          (clique && k.startsWith(clique) ? true : !PROIBIDOS.test(k) && !/ImgEmitir/.test(k)),
      ),
    )
    const r = await fetch(url, { method: 'POST', body: corpo, credentials: 'include' })
    if (/login/i.test(r.url)) throw new Error('SESSAO')
    return { url: r.url, doc: parse(await r.text()) }
  }

  async function lerXlsx(buf) {
    const dv = new DataView(buf)
    const u8 = new Uint8Array(buf)
    let eocd = -1
    for (let i = u8.length - 22; i >= 0; i--)
      if (dv.getUint32(i, true) === 0x06054b50) {
        eocd = i
        break
      }
    if (eocd < 0) throw new Error('Excel inválido')
    const n = dv.getUint16(eocd + 10, true)
    let off = dv.getUint32(eocd + 16, true)
    const arq = {}
    for (let k = 0; k < n; k++) {
      const met = dv.getUint16(off + 10, true)
      const csz = dv.getUint32(off + 20, true)
      const fnl = dv.getUint16(off + 28, true)
      const exl = dv.getUint16(off + 30, true)
      const cml = dv.getUint16(off + 32, true)
      const lho = dv.getUint32(off + 42, true)
      arq[new TextDecoder().decode(u8.slice(off + 46, off + 46 + fnl))] = { met, csz, lho }
      off += 46 + fnl + exl + cml
    }
    async function ler(nome) {
      const a = arq[nome]
      if (!a) return null
      const l = a.lho
      const fnl = dv.getUint16(l + 26, true)
      const exl = dv.getUint16(l + 28, true)
      const dados = u8.slice(l + 30 + fnl + exl, l + 30 + fnl + exl + a.csz)
      if (a.met === 0) return new TextDecoder().decode(dados)
      const s = new Blob([dados]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
      return await new Response(s).text()
    }
    const des = (s) =>
      s
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&amp;/g, AMP)
    const strs = []
    const ss = await ler('xl/sharedStrings.xml')
    if (ss)
      for (const m of ss.matchAll(/<(?:\w+:)?si>([\s\S]*?)<\/(?:\w+:)?si>/g))
        strs.push(
          des(
            [...m[1].matchAll(/<(?:\w+:)?t[^>]*>([\s\S]*?)<\/(?:\w+:)?t>/g)]
              .map((x) => x[1])
              .join(''),
          ),
        )
    const sh = (await ler('xl/worksheets/sheet1.xml')) || ''
    const col = (ref) => {
      let c = 0
      for (const ch of ref.replace(/\d+/g, '')) c = c * 26 + ch.charCodeAt(0) - 64
      return c - 1
    }
    const linhas = []
    for (const rm of sh.matchAll(/<(?:\w+:)?row[^>]*>([\s\S]*?)<\/(?:\w+:)?row>/g)) {
      const lin = []
      for (const cm of rm[1].matchAll(/<(?:\w+:)?c ([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
        const at = cm[1]
        const ref = (at.match(/r="([A-Z]+\d+)"/) || [])[1]
        const t = (at.match(/t="(\w+)"/) || [])[1]
        const corpo = cm[2] || ''
        let v = (corpo.match(/<(?:\w+:)?v>([\s\S]*?)<\/(?:\w+:)?v>/) || [])[1] || ''
        if (t === 's') v = strs[+v]
        else if (t === 'inlineStr')
          v = des(
            [...corpo.matchAll(/<(?:\w+:)?t[^>]*>([\s\S]*?)<\/(?:\w+:)?t>/g)]
              .map((x) => x[1])
              .join(''),
          )
        else v = des(v)
        if (ref) lin[col(ref)] = v
      }
      for (let i = 0; i < lin.length; i++) if (lin[i] === undefined) lin[i] = ''
      linhas.push(lin)
    }
    return linhas
  }

  async function emitir(codigo, ini, fim) {
    const base = await fetch('/Sacweb_Inicio', { credentials: 'include' })
    if (/login/i.test(base.url)) throw new Error('SESSAO')
    const inicio = { url: base.url, doc: parse(await base.text()) }
    const rel = await postar(inicio.url, inicio.doc, {
      __EVENTTARGET: 'ctl00$SacWebMenu$btnmenu',
      __EVENTARGUMENT: 'relatoriossacwebgerais' + AMP + 'RelatoriosGerais',
    })
    const busca = await postar(
      rel.url,
      rel.doc,
      { ctl00$main$xnumero: String(codigo) },
      'ctl00$main$Bnumero',
    )
    const botao = [...busca.doc.querySelectorAll('input[id$="ImgEmitir"]')].find((b) => {
      const tds = [...b.closest('tr').querySelectorAll('td')].map((td) => td.textContent.trim())
      return tds.includes(String(codigo))
    })
    if (!botao) throw new Error('Relatório ' + codigo + ' não encontrado no SAC')
    const dlg = await postar(busca.url, busca.doc, {}, botao.name)
    await postar(dlg.url, dlg.doc, {
      __EVENTTARGET: 'ctl00$main$RelEmissao$btnOK',
      ctl00$main$RelEmissao$xdataini$xdata: ini,
      ctl00$main$RelEmissao$xdatafim$xdata: fim,
    })
    const r = await fetch('webservice/RelatoriosGerais.asmx/Planilha', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: '{ }',
      credentials: 'include',
    })
    if (!r.ok) throw new Error('O SAC não gerou o Excel (' + r.status + ')')
    const j = await r.json()
    const f = await fetch(j.d, { credentials: 'include' })
    return await lerXlsx(await f.arrayBuffer())
  }

  function janelas(inicio, fim) {
    const out = []
    let [a, m] = inicio.split('-').map(Number)
    for (let i = 0; i < 120; i++) {
      const mm = String(m).padStart(2, '0')
      const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate()
      const ini = a + '-' + mm + '-01'
      const fimMes = a + '-' + mm + '-' + String(ultimo).padStart(2, '0')
      const j = { inicio: ini < inicio ? inicio : ini, fim: fimMes > fim ? fim : fimMes }
      if (j.inicio > fim) break
      out.push(j)
      m += 1
      if (m > 12) {
        m = 1
        a += 1
      }
    }
    return out
  }

  // ---- roteiro ----
  async function rodar() {
    S.mostrar('Abrindo a Bússola…')
    const extra = window.__bussolaPeriodo
      ? '&inicio=' + window.__bussolaPeriodo.inicio + '&fim=' + window.__bussolaPeriodo.fim
      : ''
    S.janela = window.open(BUSSOLA + '/configuracoes/sac?receber=1' + extra, 'bussola_sac')
    for (let i = 0; i < 60 && !config && !substituido(); i++) {
      if (S.janela) S.janela.postMessage({ tipo: 'ola' }, BUSSOLA)
      await espera(1000)
    }
    if (!config) {
      S.mostrar('A Bússola não respondeu. Entre na Bússola nesta mesma janela e clique de novo.')
      S.rodando = false
      return
    }
    const ini = await aguardar('iniciado', () => S.janela.postMessage({ tipo: 'inicio' }, BUSSOLA))
    if (!ini.ok) {
      S.mostrar('Não foi possível iniciar: ' + (ini.erro || ini.motivo || ''))
      S.rodando = false
      return
    }
    const filtro = config.filtro.map(semAcento)
    const p = config.periodo
    S.mostrar(
      'Período: ' + br(p.inicio) + ' a ' + br(p.fim) + (p.completa ? ' (carga completa)' : ''),
    )
    const hoje = br(p.fim)
    let erros = 0
    for (const rel of config.relatorios) {
      const lista = rel.porPeriodo ? janelas(p.inicio, p.fim) : [{ inicio: p.fim, fim: p.fim }]
      for (const j of lista) {
        if (S.parar || substituido()) break
        const rotulo = rel.rotulo + ' · ' + (rel.porPeriodo ? br(j.inicio) + '–' + br(j.fim) : hoje)
        let linhas = null
        for (let tentativa = 1; tentativa <= 3 && !linhas; tentativa++) {
          try {
            S.mostrar(rotulo + ': emitindo no SAC…')
            linhas = await emitir(rel.codigo, br(j.inicio), br(j.fim))
          } catch (e) {
            if (e.message === 'SESSAO') {
              S.mostrar(
                'A sessão do SAC caiu. Entre de novo e clique no favorito: ele continua a partir dos últimos dias.',
              )
              S.janela.postMessage({ tipo: 'erro', texto: 'sessão do SAC encerrada' }, BUSSOLA)
              S.rodando = false
              return
            }
            S.mostrar(rotulo + ': falhou (' + e.message + '), tentativa ' + tentativa + ' de 3')
            await espera(5000 * tentativa)
          }
        }
        if (!linhas) {
          erros++
          continue
        }
        const cab = linhas[0] || []
        const nossas = linhas.slice(1).filter((l) => {
          const t = semAcento(l.join(' | '))
          return filtro.some((f) => t.includes(f))
        })
        const id = rel.chave + ':' + j.inicio + ':' + Date.now()
        const r = await aguardar(id, () =>
          S.janela.postMessage(
            {
              tipo: 'relatorio',
              id,
              relatorio: rel.chave,
              periodo: rotulo,
              linhas: [cab, ...nossas],
            },
            BUSSOLA,
          ),
        )
        if (!r.ok) {
          erros++
          S.mostrar(rotulo + ': erro ao gravar (' + (r.motivo || '') + ')')
        } else S.mostrar(rotulo + ': ' + r.gravadas + ' linha(s) gravadas')
      }
    }
    if (substituido()) return
    if (S.parar) {
      S.janela.postMessage({ tipo: 'erro', texto: 'interrompido pelo usuário' }, BUSSOLA)
      S.rodando = false
      return
    }
    S.mostrar('Ligando clientes e apólices na Bússola…')
    const fim = await aguardar(
      'concluido',
      () => S.janela.postMessage({ tipo: 'fim' }, BUSSOLA),
      900000,
    )
    const s = fim.sincronizacao || {}
    S.mostrar(
      (fim.ok ? 'Concluído' : 'Concluído com erro') +
        (erros ? ' (' + erros + ' relatório(s) com falha)' : '') +
        '. Apólices novas: ' +
        (s.apolices_novas || 0) +
        ', atualizadas: ' +
        (s.apolices_atualizadas || 0) +
        ', clientes novos: ' +
        (s.clientes_novos || 0) +
        '.',
    )
    S.rodando = false
  }
  rodar().catch((e) => {
    S.mostrar('Erro: ' + e.message)
    if (S.janela) S.janela.postMessage({ tipo: 'erro', texto: e.message }, BUSSOLA)
    S.rodando = false
  })
})()
