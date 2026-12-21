// Módulo 46 — roda na aba do SacWeb já logada (colado pelo Claude via Claude in Chrome).
// Para cada apólice da Bússola: busca no SAC pela seguradora + número, abre o cadastro e os anexos e
// manda cada arquivo para a aba receptora da Bússola (postMessage). Só busca, abre e baixa: nunca
// aciona excluir, alterar, enviar ou sair.
;(() => {
  const BUSSOLA = 'https://bussolauniforte.vercel.app'
  const LIMITE_SO_PDF = 900 * 1024 * 1024
  const PROIBIDOS =
    /\$(bexcluir|Bexcluir|Exclusao|btnLogout|btndownload|Bfechar|btnExec|Incluir|btnEnviar|btnAlterar|btnEmailanexo)$/
  const S = (window.__sac = window.__sac || {})
  Object.assign(S, {
    log: S.log || [],
    naoEncontradas: S.naoEncontradas || [],
    erros: S.erros || [],
    parar: false,
  })
  try {
    S.feitos = JSON.parse(localStorage.getItem('bussola_sac_feitos') || '{}')
  } catch {
    S.feitos = S.feitos || {}
  }
  const salvarFeitos = () => {
    try {
      localStorage.setItem('bussola_sac_feitos', JSON.stringify(S.feitos))
    } catch {}
  }
  const parse = (h) => new DOMParser().parseFromString(h, 'text/html')
  const ehLogin = (url) => /\/login/i.test(url)
  const espera = (ms) => new Promise((r) => setTimeout(r, ms))

  async function obter(caminho) {
    const r = await fetch(caminho, { credentials: 'include' })
    if (ehLogin(r.url)) throw new Error('SESSAO')
    return { url: r.url, doc: parse(await r.text()) }
  }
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
      [...fd].filter(([k, v]) => typeof v === 'string' && !PROIBIDOS.test(k)),
    )
    const r = await fetch(url, { method: 'POST', body: corpo, credentials: 'include' })
    if (ehLogin(r.url)) throw new Error('SESSAO')
    return { url: r.url, doc: parse(await r.text()) }
  }
  const norm = (n) =>
    (n || '')
      .toUpperCase()
      .replace(/[^0-9A-Z]/g, '')
      .replace(/^A(?=\d)/, '')
      .replace(/^0+/, '')
  const semAc = (t) =>
    t
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
  const VAZIAS = new Set([
    'SEGUROS',
    'SEGURADORA',
    'S/A',
    'SA',
    'S.A',
    'S.A.',
    'CIA',
    'DE',
    'DO',
    'E',
    '-',
  ])
  function codigosCia(doc, nome) {
    const b = semAc(nome)
      .split(/\s+/)
      .filter((p) => p && !VAZIAS.has(p))
    return [...doc.getElementById('main_xcodciasql').options]
      .filter(
        (o) =>
          o.value !== '0' && b.length && b.every((p) => new Set(semAc(o.text).split(/\s+/)).has(p)),
      )
      .map((o) => o.value)
  }
  async function buscar(ap) {
    let ini = await obter('/Apolices_Inicio')
    for (const cod of codigosCia(ini.doc, ap.seguradora)) {
      const r = await postar(
        '/Apolices_Inicio',
        ini.doc,
        { ctl00$main$xcodciasql: cod, ctl00$main$xnumero: ap.numero },
        'ctl00$main$Bnumero',
      )
      const linhas = [...r.doc.querySelectorAll('#main_GridApolices tr')]
        .map((tr) => {
          const td = tr.querySelector('td[onclick^="DetalhesApolice"]')
          const m = td && /DetalhesApolice\((\d+),(\d+)\)/.exec(td.getAttribute('onclick'))
          return m ? { rowid: m[1], cod: m[2], texto: tr.textContent } : null
        })
        .filter(Boolean)
      const certa =
        linhas.find((l) =>
          (l.texto.match(/A?[0-9A-Z]{6,25}/g) || []).some((t) => norm(t) === ap.numero),
        ) || (linhas.length === 1 ? linhas[0] : null)
      if (certa) return { ...certa, pagina: r }
      ini = await obter('/Apolices_Inicio')
    }
    return null
  }
  async function abrirAnexos(achou) {
    const capa = await postar(achou.pagina.url, achou.pagina.doc, {
      __EVENTTARGET: 'ctl00$main$btnCadastro',
      __EVENTARGUMENT: `${achou.rowid};${achou.cod}`,
    })
    await postar(capa.url, capa.doc, { __EVENTTARGET: 'ctl00$main$Tabs$tabpanel1_DOC$btnAnexos' })
    return listarAnexos()
  }
  async function listarAnexos() {
    const { doc } = await obter('/Documentos_Anexos.aspx?iframe=sim')
    const itens = [...doc.querySelectorAll('input[id^="main_GridAnexos_ImgDownload_"]')].map(
      (b) => {
        const idx = b.id.split('_').pop()
        const tds = [...b.closest('tr').querySelectorAll('td')].map((td) => td.textContent.trim())
        const desc = tds.find((t) => /\.[a-z0-9]{2,5}(\s*#|$)/i.test(t)) || `anexo-${idx}`
        const [nome, tipoSac = ''] = desc.split(/\s*#\s*/)
        return { idx, nome: nome.trim(), tipoSac: tipoSac.trim() }
      },
    )
    return { doc, itens }
  }
  async function baixar(doc, idx) {
    const btn = doc.getElementById('main_GridAnexos_ImgDownload_' + idx)
    const r1 = await postar(doc.forms[0].action, doc, {}, btn.name)
    const fd = new FormData(r1.doc.forms[0])
    fd.set('__EVENTTARGET', '')
    fd.set('__EVENTARGUMENT', '')
    fd.set('ctl00$main$btndownload', r1.doc.getElementById('main_btndownload')?.value || '')
    const corpo = new URLSearchParams(
      [...fd].filter(
        ([k, v]) => typeof v === 'string' && !/\$(Bexcluir|Exclusao|btnLogout)$/.test(k),
      ),
    )
    const r2 = await fetch(doc.forms[0].action, {
      method: 'POST',
      body: corpo,
      credentials: 'include',
    })
    if (ehLogin(r2.url)) throw new Error('SESSAO')
    return r2.blob()
  }
  const ehApolice = (nome, tipoSac) =>
    /\.pdf$/i.test(nome) &&
    !/BOLETO|PROPOSTA/i.test(nome) &&
    (/PDFCIA|AP[OÓ]LICE/i.test(nome.replace(/APOLICESAC/i, '')) || /^AP[OÓ]LICE/i.test(tipoSac))

  // ---- conversa com a aba da Bússola ----
  const esperando = new Map()
  S.espaco = S.espaco || 0
  if (!S.ouvindo) {
    window.addEventListener('message', (e) => {
      if (e.origin !== BUSSOLA) return
      const m = e.data || {}
      if (m.tipo === 'pronto') S.janela = e.source
      if (m.tipo === 'lista') {
        S.lista = m.apolices
        S.espaco = m.espaco || 0
      }
      if (m.tipo === 'resultado') {
        S.espaco = m.espaco ?? S.espaco
        esperando.get(m.id)?.(m)
        esperando.delete(m.id)
      }
    })
    S.ouvindo = true
  }
  S.abrirBussola = () => {
    S.janela = window.open(BUSSOLA + '/configuracoes/importar-sac', 'bussola_sac')
  }
  S.conectar = async () => {
    S.lista = null
    for (let i = 0; i < 20 && !S.lista; i++) {
      S.janela?.postMessage({ tipo: 'ola' }, BUSSOLA)
      await espera(1000)
    }
    return S.lista ? S.lista.length : 0
  }
  const avisar = (texto) => {
    S.log.push(texto)
    S.janela?.postMessage({ tipo: 'log', texto }, BUSSOLA)
  }
  function enviar(ap, codigo, item, blob) {
    const id = `${ap.id}:${item.idx}:${Date.now()}`
    return new Promise((ok) => {
      const t = setTimeout(() => {
        esperando.delete(id)
        ok({ situacao: 'erro', motivo: 'sem resposta da Bússola' })
      }, 180000)
      esperando.set(id, (m) => {
        clearTimeout(t)
        ok(m)
      })
      S.janela.postMessage(
        {
          tipo: 'arquivo',
          id,
          apoliceId: ap.id,
          codigoSac: codigo,
          nomeArquivo: item.nome,
          tipoSac: item.tipoSac,
          arquivo: blob,
        },
        BUSSOLA,
      )
    })
  }

  S.rodar = async (limite = Infinity) => {
    if (!S.lista || !S.janela) return 'conecte primeiro'
    S.rodando = true
    S.resumo = S.resumo || {
      apolices: 0,
      achadas: 0,
      arquivos: 0,
      enviados: 0,
      pulados: 0,
      erros: 0,
    }
    let feitasAgora = 0
    for (const ap of S.lista) {
      if (S.parar || feitasAgora >= limite) break
      if (S.feitos[ap.id]) continue
      feitasAgora++
      S.atual = `${ap.cliente} ${ap.numero}`
      try {
        const achou = await buscar(ap)
        S.resumo.apolices++
        if (!achou) {
          S.naoEncontradas.push({
            id: ap.id,
            numero: ap.numero,
            seguradora: ap.seguradora,
            cliente: ap.cliente,
          })
          avisar(`Não achada no SAC: ${ap.cliente} · ${ap.seguradora} ${ap.numero}`)
          S.feitos[ap.id] = 'nao_achada'
          salvarFeitos()
          continue
        }
        S.resumo.achadas++
        let { doc, itens } = await abrirAnexos(achou)
        for (const item of itens) {
          if (S.espaco > LIMITE_SO_PDF && !ehApolice(item.nome, item.tipoSac)) {
            S.resumo.pulados++
            continue
          }
          S.resumo.arquivos++
          const blob = await baixar(doc, item.idx)
          const r = await enviar(ap, achou.cod, item, blob)
          S.resumo[
            r.situacao === 'enviado' ? 'enviados' : r.situacao === 'pulado' ? 'pulados' : 'erros'
          ]++
          if (r.situacao === 'erro')
            S.erros.push({ apolice: ap.numero, arquivo: item.nome, motivo: r.motivo })
          doc = (await listarAnexos()).doc
        }
        S.feitos[ap.id] = 'ok'
        salvarFeitos()
      } catch (e) {
        if (e.message === 'SESSAO') {
          S.parouPor = 'sessão do SacWeb caiu'
          avisar('O SacWeb desconectou: entre de novo e mande continuar.')
          break
        }
        S.erros.push({ apolice: ap.numero, motivo: String(e.message || e).slice(0, 200) })
        await espera(2000)
      }
      await espera(300)
    }
    S.rodando = false
    return S.resumo
  }
})()
