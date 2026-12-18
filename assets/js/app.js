/* Homenagem a Patrícia Coelho: arquivo interativo das matérias.
   Sem dependências. Os dados vêm de data/materias.json. */
(() => {
  'use strict';

  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const SVG = 'http://www.w3.org/2000/svg';

  const $ = (sel) => document.querySelector(sel);
  const fmt = (n) => n.toLocaleString('pt-BR');
  const semAcento = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  function el(tag, attrs, ...filhos) {
    const e = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null || v === false) continue;
        if (k === 'class') e.className = v;
        else if (k === 'text') e.textContent = v;
        else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
        else e.setAttribute(k, v === true ? '' : v);
      }
    }
    for (const f of filhos) {
      if (f === null || f === undefined || f === false) continue;
      e.append(f instanceof Node ? f : document.createTextNode(String(f)));
    }
    return e;
  }

  function sv(tag, attrs) {
    const e = document.createElementNS(SVG, tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) e.setAttribute(k, v);
    return e;
  }

  const dataLonga = (m) => `${m.dia} de ${MESES[m.mes]} de ${m.ano}`;
  const dataCurta = (m) => `${String(m.dia).padStart(2, '0')}/${String(m.mes + 1).padStart(2, '0')}/${m.ano}`;

  let DADOS = null;
  let MATERIAS = [];          // em ordem cronológica
  let TEMAS = new Map();
  let ATIVAS = [];            // resultado do filtro, em ordem cronológica
  const estado = { q: '', ano: '', tema: '', ordem: 'recentes' };

  /* ---------- Dica flutuante (gráficos) ---------- */
  const dica = $('#dica');
  function mostrarDica(evento, titulo, texto) {
    dica.replaceChildren(el('strong', { text: titulo }), el('span', { text: texto }));
    const x = Math.min(window.innerWidth - 340, evento.clientX + 14);
    const y = evento.clientY + 16;
    dica.style.left = `${Math.max(8, x)}px`;
    dica.style.top = `${y}px`;
    dica.classList.add('visivel');
  }
  function mostrarDicaEm(alvo, titulo, texto) {
    const r = alvo.getBoundingClientRect();
    mostrarDica({ clientX: r.left + r.width / 2, clientY: r.top }, titulo, texto);
  }
  const esconderDica = () => dica.classList.remove('visivel');

  /* ---------- Preparação ---------- */
  function preparar(dados) {
    DADOS = dados;
    (dados.temas || []).forEach((t) => TEMAS.set(t.id, t));
    MATERIAS = dados.materias.map((m, i) => {
      const [a, me, d] = m.d.split('-').map(Number);
      const data = new Date(a, me - 1, d);
      return {
        ...m,
        idx: i,
        ano: a, mes: me - 1, dia: d,
        tempo: data.getTime(),
        semana: data.getDay(),
        busca: semAcento([m.t, (m.tags || []).join(' '), TEMAS.has(m.tema) ? TEMAS.get(m.tema).nome : ''].join(' ')),
      };
    }).sort((x, y) => x.tempo - y.tempo || (x.h || '').localeCompare(y.h || ''));
    MATERIAS.forEach((m, i) => { m.ordem = i; });
  }

  /* ---------- Fita do tempo ---------- */
  const fita = $('#fita');
  const leitura = $('#fita-leitura');
  let fitaEscala = null;
  let fitaSel = -1;
  let fitaMarcador = null;
  let fitaAtivos = null;
  let fitaLargura = 0;

  function desenharFita() {
    const largura = Math.max(320, Math.round(fita.clientWidth));
    if (largura === fitaLargura && fita.firstChild) return;
    fitaLargura = largura;
    const altura = 86, topo = 0, base = 64;
    const primeiro = new Date(MATERIAS[0].ano, 0, 1).getTime();
    const ultimo = new Date(MATERIAS[MATERIAS.length - 1].ano + 1, 0, 1).getTime();
    const x = (t) => ((t - primeiro) / (ultimo - primeiro)) * largura;
    fitaEscala = x;

    const svg = sv('svg', { viewBox: `0 0 ${largura} ${altura}`, 'aria-hidden': 'true', focusable: 'false' });
    // anos
    for (let a = MATERIAS[0].ano; a <= MATERIAS[MATERIAS.length - 1].ano; a++) {
      const xa = x(new Date(a, 0, 1).getTime());
      svg.append(sv('line', { class: 'eixo-linha', x1: xa, x2: xa, y1: base + 2, y2: base + 9 }));
      const meio = x(new Date(a, 6, 1).getTime());
      const t = sv('text', { class: 'eixo-ano', x: meio, y: base + 22, 'text-anchor': 'middle' });
      t.textContent = largura < 560 && (a % 2) ? '' : String(a);
      svg.append(t);
    }
    let d = '';
    for (const m of MATERIAS) { const xm = x(m.tempo + 43200000).toFixed(1); d += `M${xm} ${topo}V${base}`; }
    svg.append(sv('path', { class: 'traco', d }));
    fitaAtivos = sv('path', { class: 'traco ativo', d: '' });
    svg.append(fitaAtivos);
    fitaMarcador = sv('line', { class: 'marcador', x1: -10, x2: -10, y1: topo - 6, y2: base + 2, visibility: 'hidden' });
    svg.append(fitaMarcador);
    fita.replaceChildren(svg);
    atualizarFitaFiltro();
    if (fitaSel >= 0) marcarFita(fitaSel, false);
  }

  function atualizarFitaFiltro() {
    if (!fitaAtivos) return;
    const filtrando = ATIVAS.length !== MATERIAS.length;
    fita.classList.toggle('filtrando', filtrando);
    if (!filtrando) { fitaAtivos.setAttribute('d', ''); return; }
    let d = '';
    for (const m of ATIVAS) { const xm = fitaEscala(m.tempo + 43200000).toFixed(1); d += `M${xm} 0V64`; }
    fitaAtivos.setAttribute('d', d);
  }

  function listaFita() { return ATIVAS.length ? ATIVAS : MATERIAS; }

  function marcarFita(ordem, anunciar = true) {
    const m = MATERIAS[ordem];
    if (!m) return;
    fitaSel = ordem;
    const xm = fitaEscala(m.tempo + 43200000);
    fitaMarcador.setAttribute('x1', xm);
    fitaMarcador.setAttribute('x2', xm);
    fitaMarcador.setAttribute('visibility', 'visible');
    const tema = TEMAS.get(m.tema);
    leitura.replaceChildren(
      el('span', { class: 'quando', text: dataLonga(m) }),
      el('span', { class: 'titulo' }, el('a', { href: m.u, target: '_blank', rel: 'noopener', text: m.t })),
      el('span', { class: 'dica', text: tema ? `Tema: ${tema.nome}` : '' })
    );
    const lista = listaFita();
    const pos = lista.indexOf(m);
    fita.setAttribute('aria-valuemin', '1');
    fita.setAttribute('aria-valuemax', String(lista.length));
    fita.setAttribute('aria-valuenow', String(pos + 1));
    fita.setAttribute('aria-valuetext', `${dataCurta(m)}: ${m.t}`);
    if (!anunciar) return;
  }

  function maisProxima(clientX) {
    const r = fita.getBoundingClientRect();
    const px = ((clientX - r.left) / r.width) * fitaLargura;
    const lista = listaFita();
    let lo = 0, hi = lista.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (fitaEscala(lista[mid].tempo + 43200000) < px) lo = mid + 1; else hi = mid;
    }
    let melhor = lista[lo];
    if (lo > 0) {
      const a = lista[lo - 1];
      if (Math.abs(fitaEscala(a.tempo + 43200000) - px) <= Math.abs(fitaEscala(melhor.tempo + 43200000) - px)) melhor = a;
    }
    return melhor;
  }

  function ligarFita() {
    let ultimoTipo = 'mouse';
    fita.addEventListener('pointermove', (e) => { ultimoTipo = e.pointerType; const m = maisProxima(e.clientX); if (m) marcarFita(m.ordem); });
    fita.addEventListener('pointerdown', (e) => { ultimoTipo = e.pointerType; const m = maisProxima(e.clientX); if (m) marcarFita(m.ordem); });
    fita.addEventListener('click', (e) => {
      if (ultimoTipo !== 'mouse') return; // no toque, o toque escolhe e o título abre
      const m = maisProxima(e.clientX);
      if (m) window.open(m.u, '_blank', 'noopener');
    });
    fita.addEventListener('keydown', (e) => {
      const lista = listaFita();
      let pos = lista.indexOf(MATERIAS[fitaSel]);
      if (pos < 0) pos = lista.length;
      let novo = null;
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') novo = Math.min(lista.length - 1, pos + 1);
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') novo = Math.max(0, pos - 1);
      else if (e.key === 'PageUp') novo = Math.min(lista.length - 1, pos + 10);
      else if (e.key === 'PageDown') novo = Math.max(0, pos - 10);
      else if (e.key === 'Home') novo = 0;
      else if (e.key === 'End') novo = lista.length - 1;
      else if (e.key === 'Enter' && fitaSel >= 0) { window.open(MATERIAS[fitaSel].u, '_blank', 'noopener'); e.preventDefault(); return; }
      if (novo !== null && lista[novo]) { marcarFita(lista[novo].ordem); e.preventDefault(); }
    });
    if ('ResizeObserver' in window) new ResizeObserver(() => desenharFita()).observe(fita);
    else window.addEventListener('resize', desenharFita);
    let larguraJanela = window.innerWidth, espera = null;
    window.addEventListener('resize', () => {
      clearTimeout(espera);
      espera = setTimeout(() => {
        if (Math.abs(window.innerWidth - larguraJanela) < 8) return;
        larguraJanela = window.innerWidth;
        desenharAnos(); desenharTemas(); desenharSemana();
      }, 150);
    });
  }

  /* ---------- Números ---------- */
  function desenharNumeros() {
    const total = MATERIAS.length;
    const anoIni = MATERIAS[0].ano, anoFim = MATERIAS[MATERIAS.length - 1].ano;
    const palavras = MATERIAS.reduce((s, m) => s + (m.p || 0), 0);
    const porMes = new Map();
    for (const m of MATERIAS) { const k = `${m.ano}-${m.mes}`; porMes.set(k, (porMes.get(k) || 0) + 1); }
    let topo = null;
    for (const [k, v] of porMes) if (!topo || v > topo[1]) topo = [k, v];
    const [ta, tm] = topo[0].split('-').map(Number);
    const blocos = [
      [fmt(total), 'matérias assinadas'],
      [`${anoFim - anoIni + 1} anos`, `de ${anoIni} a ${anoFim} no portal`],
      [`${fmt(Math.round(palavras / 1000))} mil`, 'palavras publicadas com a assinatura dela'],
      [fmt(topo[1]), `matérias em ${MESES[tm]} de ${ta}, o mês mais intenso`],
    ];
    $('#numeros').replaceChildren(...blocos.map(([v, r]) => el('div', { class: 'numero' }, el('span', { class: 'valor', text: v }), el('span', { class: 'rotulo', text: r }))));
    $('#fita-periodo').textContent = `${fmt(total)} matérias, de ${anoIni} a ${anoFim}`;
  }

  /* ---------- Destaques ---------- */
  function cartao(item, classe) {
    const m = MATERIAS.find((x) => String(x.id) === String(item.id));
    if (!m) return null;
    const tema = TEMAS.get(m.tema);
    return el('article', { class: classe || '' },
      el('p', { class: 'data' }, el('span', { text: dataLonga(m) }), tema ? el('span', { text: tema.nome }) : null),
      el('h3', null, el('a', { href: m.u, target: '_blank', rel: 'noopener', text: m.t })),
      item.resumo ? el('p', { class: 'resumo', text: item.resumo }) : null,
      item.porque ? el('p', { class: 'porque', text: item.porque }) : null,
    );
  }

  function desenharDestaques() {
    const d = DADOS.destaques || [];
    if (!d.length) { $('#destaques').hidden = true; return; }
    const capa = $('#capa');
    const manchete = cartao(d[0], 'manchete');
    const apoio = el('div', { class: 'apoio' }, ...d.slice(1, 3).map((x) => cartao(x)));
    const linhas = [];
    for (let i = 3; i < d.length; i += 3) linhas.push(el('div', { class: 'linha' }, ...d.slice(i, i + 3).map((x) => cartao(x))));
    capa.replaceChildren(manchete, apoio, ...linhas);
  }

  /* ---------- Gráfico de colunas por ano ---------- */
  function desenharAnos() {
    const area = $('#grafico-anos .grafico-area');
    const anos = [];
    for (let a = MATERIAS[0].ano; a <= MATERIAS[MATERIAS.length - 1].ano; a++) anos.push(a);
    const cont = new Map(anos.map((a) => [a, 0]));
    const noPortal = new Map(anos.map((a) => [a, 0]));
    MATERIAS.forEach((m) => { cont.set(m.ano, cont.get(m.ano) + 1); if (m.tipo === 'noticia') noPortal.set(m.ano, noPortal.get(m.ano) + 1); });
    const max = Math.max(...cont.values());
    const W = Math.max(300, Math.round(area.clientWidth || 640)), H = 250, base = 214, topoUtil = 26;
    const banda = W / anos.length;
    const larg = Math.min(24, banda * 0.5);
    const y = (v) => base - (v / max) * (base - topoUtil);
    const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, role: 'group', 'aria-label': 'Matérias por ano. Clique em um ano para filtrar a lista.' });
    svg.append(sv('line', { class: 'linha-base', x1: 0, x2: W, y1: base + 0.5, y2: base + 0.5 }));
    const contexto = DADOS.contexto && DADOS.contexto.saude_por_ano;
    anos.forEach((a, i) => {
      const v = cont.get(a);
      const cx = i * banda + banda / 2;
      const g = sv('g', { class: 'item', tabindex: '0', role: 'button', 'aria-label': `${a}: ${v} matérias. Filtrar a lista por ${a}.` });
      const alvo = sv('rect', { class: 'alvo', x: i * banda, y: 0, width: banda, height: H });
      const yv = y(v), h = base - yv;
      const r = Math.min(4, h);
      const x0 = cx - larg / 2;
      const caminho = h > 0 ? `M${x0} ${base}V${yv + r}Q${x0} ${yv} ${x0 + r} ${yv}H${x0 + larg - r}Q${x0 + larg} ${yv} ${x0 + larg} ${yv + r}V${base}Z` : '';
      const barra = sv('path', { class: 'barra' + (estado.ano && String(a) !== estado.ano ? ' fora' : ''), d: caminho });
      const valor = sv('text', { class: 'valor-txt', x: cx, y: yv - 7, 'text-anchor': 'middle' });
      valor.textContent = fmt(v);
      const rot = sv('text', { class: 'rotulo-txt', x: cx, y: base + 20, 'text-anchor': 'middle' });
      rot.textContent = banda < 46 ? `'${String(a).slice(2)}` : String(a);
      g.append(alvo, barra, valor, rot);
      const texto = contexto && contexto[a] ? `${fmt(v)} matérias. No portal, foram ${fmt(noPortal.get(a))} das ${fmt(contexto[a])} notícias da Saúde naquele ano.` : `${fmt(v)} matérias`;
      g.addEventListener('pointermove', (e) => mostrarDica(e, String(a), texto));
      g.addEventListener('pointerleave', esconderDica);
      g.addEventListener('focus', () => mostrarDicaEm(barra, String(a), texto));
      g.addEventListener('blur', esconderDica);
      const escolher = () => { esconderDica(); definirFiltro({ ano: estado.ano === String(a) ? '' : String(a) }, true); };
      g.addEventListener('click', escolher);
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); escolher(); } });
      svg.append(g);
    });
    // tabela equivalente
    const linhas = anos.map((a) => el('tr', null, el('td', { text: String(a) }), el('td', { text: fmt(cont.get(a)) }), contexto ? el('td', { text: contexto[a] ? fmt(contexto[a]) : '' }) : null));
    const tabela = el('table', { class: 'tabela-simples' },
      el('thead', null, el('tr', null, el('th', { text: 'Ano' }), el('th', { text: 'Matérias dela' }), contexto ? el('th', { text: 'Notícias da Saúde no portal' }) : null)),
      el('tbody', null, ...linhas));
    area.replaceChildren(svg, el('details', null, el('summary', { text: 'Ver os números em tabela' }), tabela));
    const pico = anos.reduce((b, a) => (cont.get(a) > cont.get(b) ? a : b), anos[0]);
    let sub = `O ano com mais matérias foi ${pico}, com ${fmt(cont.get(pico))}.`;
    if (contexto && contexto[pico]) {
      const parte = noPortal.get(pico) / contexto[pico];
      sub += parte >= 0.2
        ? ` Naquele ano, uma em cada ${Math.round(1 / parte)} notícias da Saúde no portal tinha a assinatura dela.`
        : ` Naquele ano, ${Math.round(parte * 100)}% das notícias da Saúde no portal tinham a assinatura dela.`;
    }
    $('#anos-sub').textContent = sub;
  }

  /* ---------- Barras horizontais por tema ---------- */
  function desenharTemas() {
    const area = $('#grafico-temas .grafico-area');
    const cont = new Map();
    MATERIAS.forEach((m) => cont.set(m.tema, (cont.get(m.tema) || 0) + 1));
    const temas = [...cont.entries()].filter(([id]) => TEMAS.has(id)).sort((a, b) => b[1] - a[1]);
    const max = Math.max(...temas.map(([, v]) => v));
    const W = Math.max(300, Math.round(area.clientWidth || 480));
    const linhaH = 34, rotuloW = Math.min(210, Math.round(W * 0.46)), H = temas.length * linhaH + 4;
    const larguraUtil = W - rotuloW - 56;
    const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, role: 'group', 'aria-label': 'Matérias por tema. Clique em um tema para filtrar a lista.' });
    temas.forEach(([id, v], i) => {
      const t = TEMAS.get(id);
      const y0 = i * linhaH;
      const g = sv('g', { class: 'item', tabindex: '0', role: 'button', 'aria-label': `${t.nome}: ${v} matérias. Filtrar a lista por este tema.` });
      const alvo = sv('rect', { class: 'alvo', x: 0, y: y0, width: W, height: linhaH });
      const comp = Math.max(2, (v / max) * larguraUtil);
      const by = y0 + (linhaH - 16) / 2, x0 = rotuloW, r = Math.min(4, comp);
      const d = `M${x0} ${by}H${x0 + comp - r}Q${x0 + comp} ${by} ${x0 + comp} ${by + r}V${by + 16 - r}Q${x0 + comp} ${by + 16} ${x0 + comp - r} ${by + 16}H${x0}Z`;
      const barra = sv('path', { class: 'barra' + (estado.tema && estado.tema !== id ? ' fora' : ''), d });
      const rot = sv('text', { class: 'rotulo-txt', x: rotuloW - 12, y: y0 + linhaH / 2 + 4.5, 'text-anchor': 'end' });
      rot.textContent = t.nome;
      const val = sv('text', { class: 'valor-txt', x: x0 + comp + 8, y: y0 + linhaH / 2 + 4.5 });
      val.textContent = fmt(v);
      g.append(alvo, barra, rot, val);
      const texto = `${fmt(v)} matérias${t.descricao ? `. ${t.descricao}` : ''}`;
      g.addEventListener('pointermove', (e) => mostrarDica(e, t.nome, texto));
      g.addEventListener('pointerleave', esconderDica);
      g.addEventListener('focus', () => mostrarDicaEm(barra, t.nome, texto));
      g.addEventListener('blur', esconderDica);
      const escolher = () => { esconderDica(); definirFiltro({ tema: estado.tema === id ? '' : id }, true); };
      g.addEventListener('click', escolher);
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); escolher(); } });
      svg.append(g);
    });
    const tabela = el('table', { class: 'tabela-simples' },
      el('thead', null, el('tr', null, el('th', { text: 'Tema' }), el('th', { text: 'Matérias' }))),
      el('tbody', null, ...temas.map(([id, v]) => el('tr', null, el('td', { text: TEMAS.get(id).nome }), el('td', { text: fmt(v) })))));
    area.replaceChildren(svg, el('details', null, el('summary', { text: 'Ver os números em tabela' }), tabela));
  }

  /* ---------- Dias da semana ---------- */
  function desenharSemana() {
    const area = $('#grafico-semana .grafico-area');
    const ordem = [1, 2, 3, 4, 5, 6, 0];
    const cont = new Map(ordem.map((d) => [d, 0]));
    MATERIAS.forEach((m) => cont.set(m.semana, cont.get(m.semana) + 1));
    const max = Math.max(...cont.values());
    const W = Math.max(240, Math.round(area.clientWidth || 320));
    const linhaH = 28, rotuloW = 70, H = ordem.length * linhaH;
    const util = W - rotuloW - 48;
    const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Matérias por dia da semana: ' + ordem.map((d) => `${DIAS[d]} ${cont.get(d)}`).join(', ') });
    ordem.forEach((d, i) => {
      const v = cont.get(d), y0 = i * linhaH, comp = Math.max(v ? 2 : 0, (v / max) * util);
      const by = y0 + (linhaH - 14) / 2, r = Math.min(4, comp);
      if (comp > 0) svg.append(sv('path', { class: 'barra', d: `M${rotuloW} ${by}H${rotuloW + comp - r}Q${rotuloW + comp} ${by} ${rotuloW + comp} ${by + r}V${by + 14 - r}Q${rotuloW + comp} ${by + 14} ${rotuloW + comp - r} ${by + 14}H${rotuloW}Z`, style: 'cursor:default' }));
      const rot = sv('text', { class: 'rotulo-txt', x: rotuloW - 10, y: y0 + linhaH / 2 + 4.5, 'text-anchor': 'end' });
      rot.textContent = DIAS[d];
      const val = sv('text', { class: 'valor-txt', x: rotuloW + comp + 6, y: y0 + linhaH / 2 + 4.5 });
      val.textContent = fmt(v);
      svg.append(rot, val);
    });
    area.replaceChildren(svg);
  }

  /* ---------- Bastidores ---------- */
  function desenharBastidores() {
    const eds = new Map();
    MATERIAS.forEach((m) => { if (m.ed) m.ed.split(/\s*(?:,| e |\/)\s*/).filter(Boolean).forEach((n) => eds.set(n, (eds.get(n) || 0) + 1)); });
    const top = [...eds.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
    $('#editores').replaceChildren(...top.map(([n, v]) => el('li', null, el('span', { text: n }), el('span', { text: `${fmt(v)} matérias` }))));
    if (!top.length) $('#editores').closest('div').hidden = true;

    const cur = [];
    const primeira = MATERIAS[0];
    cur.push(['A primeira no arquivo', primeira]);
    const avulsas = MATERIAS.filter((m) => m.tipo !== 'coletanea');
    const longa = avulsas.reduce((b, m) => ((m.p || 0) > (b.p || 0) ? m : b), avulsas[0]);
    if (longa.p) cur.push([`A mais longa, com ${fmt(longa.p)} palavras`, longa]);
    const porDia = new Map();
    MATERIAS.forEach((m) => porDia.set(m.d, (porDia.get(m.d) || 0) + 1));
    let diaTop = null;
    for (const [k, v] of porDia) if (!diaTop || v > diaTop[1]) diaTop = [k, v];
    const coautorias = MATERIAS.filter((m) => m.co).length;
    const itens = cur.map(([rotulo, m]) => el('li', null, el('span', { text: `${rotulo}: ` }), el('a', { href: m.u, target: '_blank', rel: 'noopener', text: m.t }), el('span', { text: ` (${dataCurta(m)})` })));
    if (diaTop && diaTop[1] > 1) {
      const [a, me, d] = diaTop[0].split('-').map(Number);
      itens.push(el('li', null, el('span', { text: `O dia mais cheio: ${d} de ${MESES[me - 1]} de ${a}, com ${diaTop[1]} matérias publicadas.` })));
    }
    if (coautorias) itens.push(el('li', null, el('span', { text: `${fmt(coautorias)} matérias escritas em dupla com colegas.` })));
    const ultima = MATERIAS[MATERIAS.length - 1];
    itens.push(el('li', null, el('span', { text: 'A mais recente: ' }), el('a', { href: ultima.u, target: '_blank', rel: 'noopener', text: ultima.t }), el('span', { text: ` (${dataCurta(ultima)})` })));
    $('#curiosidades').replaceChildren(...itens);
  }

  /* ---------- Arquivo ---------- */
  const lista = $('#lista');
  const contagem = $('#contagem');

  function filtrar() {
    const termos = semAcento(estado.q).split(/\s+/).filter(Boolean);
    ATIVAS = MATERIAS.filter((m) =>
      (!estado.ano || String(m.ano) === estado.ano) &&
      (!estado.tema || m.tema === estado.tema) &&
      termos.every((t) => m.busca.includes(t)));
  }

  function itemLista(m) {
    const tema = TEMAS.get(m.tema);
    const extras = [];
    if (m.co) extras.push(`Em parceria com ${m.co}`);
    if (m.sup) extras.push(`Texto de ${m.sup}, com supervisão dela`);
    if (m.tipo === 'hotsite') extras.push('Publicada no site Onde Está o Aedes');
    if (m.tipo === 'coletanea') extras.push('Coletânea de textos do período');
    if (m.tipo === 'conselho') extras.push('Publicada no site do Conselho Municipal de Saúde');
    return el('li', { id: `m-${m.id}` },
      el('span', { class: 'dia', text: `${String(m.dia).padStart(2, '0')} ${MESES_CURTOS[m.mes]}` }),
      el('span', { class: 'materia' },
        el('a', { href: m.u, target: '_blank', rel: 'noopener', text: m.t }),
        extras.length ? el('span', { class: 'extra', text: extras.join('. ') }) : null),
      el('span', { class: 'tema', text: tema ? tema.nome : '' }));
  }

  function desenharLista() {
    const ordenadas = estado.ordem === 'antigas' ? ATIVAS : [...ATIVAS].reverse();
    const grupos = new Map();
    for (const m of ordenadas) { if (!grupos.has(m.ano)) grupos.set(m.ano, []); grupos.get(m.ano).push(m); }
    const blocos = [];
    for (const [ano, itens] of grupos) {
      blocos.push(el('section', { class: 'ano-bloco', 'aria-labelledby': `ano-${ano}` },
        el('h3', { id: `ano-${ano}` }, String(ano), el('small', { text: `${fmt(itens.length)} ${itens.length === 1 ? 'matéria' : 'matérias'}` })),
        el('ol', null, ...itens.map(itemLista))));
    }
    if (!blocos.length) {
      blocos.push(el('div', { class: 'vazio' },
        el('p', { text: 'Nenhuma matéria com esses filtros. Tente outra palavra ou limpe os filtros.' }),
        el('button', { type: 'button', class: 'botao secundario', text: 'Limpar filtros', onclick: () => definirFiltro({ q: '', ano: '', tema: '' }) })));
    }
    lista.replaceChildren(...blocos);
    const total = MATERIAS.length;
    contagem.textContent = ATIVAS.length === total ? `${fmt(total)} matérias` : `${fmt(ATIVAS.length)} de ${fmt(total)} matérias`;
    $('#limpar').hidden = !(estado.q || estado.ano || estado.tema);
  }

  function sincronizarControles() {
    $('#busca').value = estado.q;
    $('#filtro-ano').value = estado.ano;
    $('#filtro-tema').value = estado.tema;
    $('#filtro-ordem').value = estado.ordem;
  }

  function escreverEndereco() {
    const p = new URLSearchParams();
    if (estado.ano) p.set('ano', estado.ano);
    if (estado.tema) p.set('tema', estado.tema);
    if (estado.q) p.set('busca', estado.q);
    if (estado.ordem !== 'recentes') p.set('ordem', estado.ordem);
    const s = p.toString();
    history.replaceState(null, '', s ? `#${s}` : location.pathname + location.search);
  }

  function lerEndereco() {
    const p = new URLSearchParams(location.hash.slice(1));
    if (p.has('ano')) estado.ano = p.get('ano');
    if (p.has('tema') && TEMAS.has(p.get('tema'))) estado.tema = p.get('tema');
    if (p.has('busca')) estado.q = p.get('busca');
    if (p.get('ordem') === 'antigas') estado.ordem = 'antigas';
  }

  function definirFiltro(mudanca, rolar) {
    Object.assign(estado, mudanca);
    sincronizarControles();
    aplicar();
    if (rolar) document.getElementById('arquivo').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }

  function aplicar() {
    filtrar();
    desenharLista();
    atualizarFitaFiltro();
    desenharAnos();
    desenharTemas();
    escreverEndereco();
  }

  function sortear() {
    const base = ATIVAS.length ? ATIVAS : MATERIAS;
    const m = base[Math.floor(Math.random() * base.length)];
    document.querySelectorAll('.ano-bloco li.realce').forEach((li) => li.classList.remove('realce'));
    const li = document.getElementById(`m-${m.id}`);
    marcarFita(m.ordem);
    if (li) {
      li.classList.add('realce');
      li.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
      const link = li.querySelector('a');
      if (link) link.focus({ preventScroll: true });
    }
  }

  function ligarFiltros() {
    const anos = [...new Set(MATERIAS.map((m) => m.ano))].sort((a, b) => b - a);
    $('#filtro-ano').append(...anos.map((a) => el('option', { value: String(a), text: String(a) })));
    const temasOrd = [...TEMAS.values()].filter((t) => MATERIAS.some((m) => m.tema === t.id));
    $('#filtro-tema').append(...temasOrd.map((t) => el('option', { value: t.id, text: t.nome })));
    let espera = null;
    $('#busca').addEventListener('input', (e) => { clearTimeout(espera); espera = setTimeout(() => definirFiltro({ q: e.target.value.trim() }), 160); });
    $('#filtro-ano').addEventListener('change', (e) => definirFiltro({ ano: e.target.value }));
    $('#filtro-tema').addEventListener('change', (e) => definirFiltro({ tema: e.target.value }));
    $('#filtro-ordem').addEventListener('change', (e) => definirFiltro({ ordem: e.target.value }));
    $('#limpar').addEventListener('click', () => definirFiltro({ q: '', ano: '', tema: '' }));
    $('#surpresa').addEventListener('click', sortear);
  }

  function desenharMetodo() {
    const c = DADOS.coleta || {};
    const partes = [];
    partes.push(`Levantamento feito em ${c.data_texto || 'dezembro de 2026'} no portal prefeitura.poa.br.`);
    if (c.descricao) partes.push(c.descricao);
    $('#metodo').textContent = partes.join(' ');
  }

  async function iniciar() {
    try {
      const r = await fetch('data/materias.json', { cache: 'no-cache' });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      preparar(await r.json());
    } catch (erro) {
      $('#lista').replaceChildren(el('p', { class: 'vazio', text: 'Não foi possível carregar a lista de matérias agora. Recarregue a página ou baixe a planilha no rodapé.' }));
      console.error(erro);
      return;
    }
    lerEndereco();
    sincronizarControles();
    filtrar();
    desenharNumeros();
    desenharDestaques();
    desenharSemana();
    desenharBastidores();
    desenharMetodo();
    ligarFiltros();
    ligarFita();
    desenharFita();
    aplicar();
  }

  iniciar();
})();
