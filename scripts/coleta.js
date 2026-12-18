/* Coleta das matérias assinadas por Patrícia Coelho no portal da Prefeitura de Porto Alegre.

   Como usar: abra https://prefeitura.poa.br/sms no Chrome, abra o console (F12) e cole este arquivo.
   Depois rode:  await PC.coletar()      (leva de 30 a 40 minutos; o progresso fica salvo no navegador)
   Ao terminar:  PC.baixar()             (baixa coleta.json para pôr em data/bruto/)

   O que o script faz:
   1. Percorre a lista de notícias com a cartola Saúde (/noticias?field_cartola_target_id=1382).
   2. Abre cada notícia no formato JSON do próprio portal (?_format=json) e lê o campo de autoria.
   3. Guarda as que trazem "Patrícia Coelho" na autoria ou um crédito "Texto: Patrícia Coelho" no corpo.
   4. Procura também os textos com o crédito dela no site Onde Está o Aedes e no site do Conselho Municipal de Saúde.
   5. Troca os números das tags pelos nomes.
*/
(() => {
  const PC = (window.PC = window.PC || {});
  const RX = /Patr[ií]cia\s+(Costa\s+)?(Coelho|C\.\s*Coelho)/i;
  const RX_CREDITO = /(Textos?|Reportagem|Por|Autora?)\s*:?\s*Patr[ií]cia\s+(Costa\s+)?Coelho/i;
  const PALAVRAS_CHAVE = ['dengue', 'aedes', 'mosquito', 'chikungunya', 'zika', 'larvicida', 'inseticida', 'wolbachia', 'armadilha', 'vacina', 'vacinação', 'imunização', 'covid', 'coronavírus', 'pandemia', 'boletim', 'epidemiológ', 'surto', 'sarampo', 'meningite', 'tuberculose', 'hepatite', 'sífilis', 'hiv', 'mpox', 'coqueluche', 'leptospirose', 'influenza', 'gripe', 'raiva', 'esporotricose', 'leishmaniose', 'escorpi', 'raticida', 'roedor', 'caramujo', 'pombo', 'morcego', 'zoonoses', 'calor', 'frio', 'temperatura', 'clima', 'qualidade do ar', 'fumaça', 'enchente', 'cheia', 'inundação', 'abrigo', 'vigilância sanitária', 'fiscalização', 'alimentos', 'saúde do trabalhador', 'acidente de trabalho', 'água'];

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const pool = async (itens, n, fn) => { let k = 0; const w = async () => { while (k < itens.length) { const it = itens[k++]; await fn(it); } }; await Promise.all(Array.from({ length: n }, w)); };
  const texto = async (u, tentativas = 3) => { for (let i = 0; i < tentativas; i++) { try { const r = await fetch(u); if (r.ok) return await r.text(); if (r.status === 404 || r.status === 403) return null; } catch (e) {} await sleep(1500 * (i + 1)); } return null; };
  const json = async (u) => { for (let i = 0; i < 3; i++) { try { const r = await fetch(u + '?_format=json'); if (r.ok) return await r.json(); if (r.status === 404 || r.status === 403) return null; } catch (e) {} await sleep(2000 * (i + 1)); } return undefined; };
  const v0 = (j, k, p = 'value') => { const a = j && j[k]; return a && a[0] && a[0][p] != null ? String(a[0][p]) : ''; };
  const ids = (j, k) => (j && j[k] ? j[k].map((x) => String(x.target_id)) : []);
  const html2txt = (h) => new DOMParser().parseFromString(h || '', 'text/html').body.textContent.replace(/\s+/g, ' ').trim();
  const doc = (h) => new DOMParser().parseFromString(h, 'text/html');

  // persistência simples em IndexedDB
  const db = () => new Promise((res, rej) => { const r = indexedDB.open('pc_coleta', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  PC.salvar = async (k, v) => { const d = await db(); await new Promise((res, rej) => { const tx = d.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); };
  PC.ler = async (k) => { const d = await db(); return new Promise((res, rej) => { const q = d.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); };

  PC.estado = PC.estado || { fase: 'parado', paginas: 0, totalPaginas: 0, urls: [], feitas: {}, materias: {}, porMes: {}, autores: {}, suspeitas: [], erros: 0, hotsite: {}, tags: {} };
  const E = PC.estado;

  function listagem(h) {
    const d = doc(h);
    const main = d.querySelector('.region-content') || d.body;
    const itens = [...main.querySelectorAll('.views-row')].map((r) => { const l = [...r.querySelectorAll('a[href]')].map((a) => a.getAttribute('href').split('?')[0]); return l.find((x) => x.includes('/noticias/')) || ''; }).filter(Boolean);
    const pags = [...d.querySelectorAll('a[href*="page="]')].map((a) => +((a.getAttribute('href').match(/page=(\d+)/) || [0, 0])[1]));
    return { itens, ultima: pags.length ? Math.max(...pags) : 0 };
  }

  function lerNoticia(u, j) {
    const autor = v0(j, 'field_notici');
    const data = v0(j, 'field_noticia_data_no_calendario') || v0(j, 'created');
    const uid = v0(j, 'uid', 'target_id');
    const mes = data.slice(0, 7);
    E.porMes[mes] = (E.porMes[mes] || 0) + 1;
    E.autores[autor || '(vazio)'] = (E.autores[autor || '(vazio)'] || 0) + 1;
    const corpoHtml = v0(j, 'body');
    const dela = RX.test(autor);
    let corpo = '';
    let credito = false;
    if (!dela && /Coelho/.test(corpoHtml)) { corpo = html2txt(corpoHtml); credito = RX_CREDITO.test(corpo); }
    if (dela || credito) {
      if (!corpo) corpo = html2txt(corpoHtml);
      const base = (v0(j, 'title') + ' ' + corpo.slice(0, 1500)).toLowerCase();
      E.materias[u] = {
        u, nid: v0(j, 'nid'), t: v0(j, 'title'), d: data, created: v0(j, 'created'), a: autor,
        e: html2txt(v0(j, 'field_editor')), sub: html2txt(v0(j, 'field_subtitulo_ou_lead')).slice(0, 300),
        tags: ids(j, 'field_tags'), cart: ids(j, 'field_cartola'), eixos: ids(j, 'field_eixos'),
        words: corpo ? corpo.split(' ').length : 0, byBody: credito,
        kw: PALAVRAS_CHAVE.filter((p) => base.includes(p)),
      };
    } else if (uid === '496') {
      E.suspeitas.push({ u, t: v0(j, 'title'), d: data, a: autor });
    }
  }

  PC.coletar = async ({ paralelo = 10 } = {}) => {
    const salvo = await PC.ler('estado').catch(() => null);
    if (salvo && !E.urls.length) Object.assign(E, salvo);
    const autosave = setInterval(() => PC.salvar('estado', E).catch(() => {}), 20000);
    try {
      // 1. lista de notícias da Saúde e, em paralelo, leitura de cada notícia
      if (!E.totalPaginas) {
        const h0 = await texto('/noticias?field_cartola_target_id=1382');
        E.totalPaginas = listagem(h0).ultima + 1;
      }
      E.fase = 'coletando';
      const fila = E.urls.filter((u) => !E.feitas[u]);
      const vistas = new Set(E.urls);
      let listagemAcabou = E.paginas >= E.totalPaginas;
      const paginasFaltando = Array.from({ length: E.totalPaginas }, (_, i) => i).slice(E.paginas);
      const produtor = (async () => {
        let pendentes = paginasFaltando;
        for (let rodada = 0; rodada < 4 && pendentes.length; rodada++) {
          const falharam = [];
          await pool(pendentes, 4, async (p) => {
            const h = await texto('/noticias?field_cartola_target_id=1382&page=' + p);
            if (!h) { falharam.push(p); return; }
            listagem(h).itens.forEach((u) => { if (!vistas.has(u)) { vistas.add(u); E.urls.push(u); fila.push(u); } });
            E.paginas++;
          });
          pendentes = falharam;
          if (pendentes.length) await sleep(10000);
        }
        E.paginasFalhas = pendentes;
        listagemAcabou = true;
      })();
      const consumidor = async () => {
        for (;;) {
          const u = fila.shift();
          if (!u) { if (listagemAcabou) return; await sleep(400); continue; }
          const j = await json(u);
          if (j === undefined) {
            E.erros++;
            E.tentativas = E.tentativas || {};
            E.tentativas[u] = (E.tentativas[u] || 0) + 1;
            if (E.tentativas[u] < 6) { fila.push(u); await sleep(3000); continue; }
            E.falhas = E.falhas || [];
            E.falhas.push(u);
            E.feitas[u] = 1;
            continue;
          }
          if (j) lerNoticia(u, j);
          E.feitas[u] = 1;
        }
      };
      await Promise.all([produtor, ...Array.from({ length: paralelo }, consumidor)]);

      // 2. textos no site Onde Está o Aedes e no site do Conselho Municipal de Saúde
      E.fase = 'hotsites';
      const candidatos = new Set();
      for (let p = 0; p < 40; p++) {
        const h = await texto('/sms/onde-esta-o-aedes/noticias?page=' + p);
        if (!h) break;
        const d = doc(h);
        const links = [...(d.querySelector('.region-content') || d.body).querySelectorAll('a[href]')].map((a) => a.getAttribute('href').split('?')[0].replace(/^https?:\/\/[^/]+/, '')).filter((x) => /\/onde-esta-o-aedes\/noticias\/[^/]+$/.test(x));
        if (!links.length && p > 0) break;
        links.forEach((x) => candidatos.add(x));
      }
      for (let p = 0; p < 5; p++) {
        const h = await texto('/cms/noticias?page=' + p);
        if (!h) break;
        const d = doc(h);
        [...(d.querySelector('.region-content') || d.body).querySelectorAll('a[href]')].map((a) => a.getAttribute('href').split('?')[0].replace(/^https?:\/\/[^/]+/, '')).filter((x) => /^\/cms\/noticias\/[^/]+$/.test(x)).forEach((x) => candidatos.add(x));
      }
      for (const termo of ['"Patrícia Coelho"', '"Texto: Patrícia Coelho"']) {
        for (let p = 0; p < 30; p++) {
          const h = await texto('/pesquisa?search_api_fulltext=' + encodeURIComponent(termo) + '&page=' + p);
          if (!h) break;
          const linhas = [...doc(h).querySelectorAll('.region-content .views-row a[href]')].map((a) => a.getAttribute('href').split('?')[0].replace(/^https?:\/\/[^/]+/, ''));
          if (!linhas.length) break;
          linhas.filter((x) => !x.startsWith('/sms/noticias/') && x.includes('/noticias/')).forEach((x) => candidatos.add(x));
        }
      }
      await pool([...candidatos], 4, async (u) => {
        const h = await texto(u);
        if (!h) return;
        const d = doc(h);
        const main = d.querySelector('.region-content') || d.body;
        const txt = main.textContent.replace(/\s+/g, ' ').trim();
        const g = (s) => { const x = main.querySelector(s); return x ? x.textContent.replace(/\s+/g, ' ').trim() : ''; };
        const credito = txt.match(/(Textos?|Reportagem|Por|Autora?)\s*:?\s*(Patr[ií]cia\s+(Costa\s+)?Coelho)/i);
        const autor = g('.field--name-field-notici');
        if (!credito && !RX.test(autor)) return;
        const titulo = g('.field--name-node-title') || g('h1');
        const base = (titulo + ' ' + txt.slice(0, 1500)).toLowerCase();
        E.hotsite[u] = { u, t: titulo, d: g('.field--name-field-hotsite-noticia-data') || g('.field--name-field-noticia-data-no-calendario'), a: autor || credito[2], sub: g('.field--name-field-hotsite-noticia-subtitulo').slice(0, 300), tags: [...main.querySelectorAll('.field--name-field-hotsite-noticia-tags a, .field--name-field-tags a')].map((a) => a.textContent.trim()), words: txt.split(' ').length, kw: PALAVRAS_CHAVE.filter((p) => base.includes(p)) };
      });

      // 3. nomes das tags
      E.fase = 'tags';
      const todas = new Set();
      Object.values(E.materias).forEach((m) => m.tags.forEach((t) => todas.add(t)));
      const faltam = [...todas].filter((t) => !(t in E.tags));
      await pool(faltam, 4, async (t) => {
        const h = await texto('/taxonomy/term/' + t);
        E.tags[t] = h ? (doc(h).title || '').split(' | ')[0].trim() : '';
      });
      E.fase = 'pronto';
      await PC.salvar('estado', E);
      return PC.resumo();
    } finally {
      clearInterval(autosave);
    }
  };

  PC.resumo = () => ({ fase: E.fase, paginas: `${E.paginas}/${E.totalPaginas}`, noticias: `${Object.keys(E.feitas).length}/${E.urls.length}`, dela: Object.keys(E.materias).length, hotsite: Object.keys(E.hotsite).length, erros: E.erros, falhas: (E.falhas || []).length });

  PC.exportar = () => {
    const agora = new Date();
    const materias = Object.values(E.materias).map((m) => ({ ...m, tags: m.tags.map((t) => E.tags[t] || '').filter(Boolean), cart: undefined, eixos: undefined }));
    return {
      coletado_em: agora.toISOString(),
      coletado_em_texto: agora.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' }),
      fonte: 'https://prefeitura.poa.br',
      materias,
      hotsite: Object.values(E.hotsite),
      saude_por_mes: E.porMes,
      autores_saude: Object.entries(E.autores).sort((a, b) => b[1] - a[1]).slice(0, 60),
      suspeitas: E.suspeitas,
      falhas: E.falhas || [],
      paginas_com_falha: E.paginasFalhas || [],
    };
  };

  PC.baixar = () => {
    const blob = new Blob([JSON.stringify(PC.exportar(), null, 1)], { type: 'application/json' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'coleta.json' });
    document.body.append(a); a.click(); a.remove();
  };
})();
