// Todo texto entra como nó de texto: nenhum conteúdo de arquivo vira HTML.
const SVGNS = 'http://www.w3.org/2000/svg';
function build(el, props, kids) {
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') Object.assign(el.style, v);
    else if ((k === 'fill' || k === 'stroke') && String(v).startsWith('var(')) el.style[k] = v; // cores do tema (claro/escuro) só entram pelo estilo
    else if (k === 'value') el.value = v;
    else if (k === 'checked' || k === 'selected') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(Infinity).filter(x => x != null && x !== false)); return el;
}
export const h = (t, p, ...k) => { const el = document.createElement(t); build(el, p, k); if (t === 'select' && p?.value != null) el.value = p.value; return el; };
export const svg = (t, p, ...k) => build(document.createElementNS(SVGNS, t), p, k);
const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }), BRL0 = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
// Negativos com o sinal de menos verdadeiro (−), como no visual novo.
const menos = s => s.replace('-', '−');
export const brl = c => menos(BRL.format((c || 0) / 100)), brl0 = c => menos(BRL0.format(Math.round((c || 0) / 100)));
export const dec = (n, d = 1) => n.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: d });
export const pct = n => dec(n) + '%';
export const dia = iso => iso ? iso.split('-').reverse().join('/') : '';
export const mesNome = ym => { const s = new Date(ym + '-15T12:00:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }); return s[0].toUpperCase() + s.slice(1); };
export const plural = (n, um, varios) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;

/** Aviso no rodapé. `acao` ({ rotulo, fn }) põe um botão no aviso, como Desfazer, e deixa o aviso mais tempo na tela. */
let tt; export function toast(msg, erro, acao) {
  const t = document.getElementById('toast'); t.className = erro ? 'erro' : ''; t.replaceChildren(h('span', null, msg));
  if (acao) t.append(h('button', { type: 'button', onclick: () => { clearTimeout(tt); t.replaceChildren(); acao.fn(); } }, acao.rotulo));
  clearTimeout(tt); tt = setTimeout(() => t.replaceChildren(), acao ? 7000 : erro ? 8000 : 4500);
}
/** Vibração curta para confirmar um toque (só onde o celular deixa). */
export const vibra = (ms = 12) => { try { navigator.vibrate?.(ms); } catch {} };
/** Gesto de arrastar na horizontal sem atrapalhar a rolagem. `mexe(dx)` acompanha o dedo; `solta(dx)` decide no fim. Só vale para toque. */
export function arrastar(el, { mexe, solta, ignora = 'input,select,textarea' }) {
  let x0 = null, y0 = 0, dx = 0, hor = null;
  el.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch' || e.target.closest(ignora)) return; x0 = e.clientX; y0 = e.clientY; dx = 0; hor = null; });
  el.addEventListener('pointermove', e => { if (x0 == null) return; const mx = e.clientX - x0, my = e.clientY - y0; if (hor == null && Math.abs(mx) + Math.abs(my) > 10) hor = Math.abs(mx) > Math.abs(my) * 1.3; if (hor) { dx = mx; mexe?.(dx, e); } else if (hor === false) x0 = null; });
  const fim = cancelou => { if (x0 == null) return; x0 = null; if (hor) { el.dataset.arrastou = '1'; setTimeout(() => delete el.dataset.arrastou, 350); solta(cancelou ? 0 : dx); } };
  el.addEventListener('pointerup', () => fim(false)); el.addEventListener('pointercancel', () => fim(true));
  el.addEventListener('click', e => { if (el.dataset.arrastou) { e.preventDefault(); e.stopPropagation(); } }, true);
  return el;
}
let nd = 0; export const campo = (rotulo, el, dica) => { const id = dica && 'dica' + ++nd; if (id) el.setAttribute('aria-describedby', id); return h('div', { class: 'campo' }, h('label', null, h('span', null, rotulo), el), dica && h('small', { class: 'mudo peq', id }, dica)); };

/** Janela com formulário. `onOk` pode lançar erro: a mensagem aparece na própria janela. */
export function janela(titulo, corpo, { ok = 'Salvar', perigo, onOk, cancelar = 'Cancelar' }) {
  return new Promise(res => {
    const err = h('div', { role: 'alert' }), go = h('button', { class: 'bt ' + (perigo ? 'perigo' : 'pri') }, ok);
    const d = h('dialog', { 'aria-label': titulo }, h('form', { class: 'pilha', onsubmit: async e => {
      e.preventDefault(); go.disabled = true; err.replaceChildren();
      try { await onOk?.(new FormData(e.target)); d.close('ok'); } catch (x) { err.replaceChildren(h('p', { class: 'nota erro' }, x.message)); go.disabled = false; }
    } }, h('h2', null, titulo), corpo, err, h('div', { class: 'linha' }, go, cancelar && h('button', { type: 'button', class: 'bt txt', onclick: () => d.close() }, cancelar))));
    if (!cancelar) d.addEventListener('cancel', e => e.preventDefault());
    d.addEventListener('close', () => { d.remove(); res(d.returnValue === 'ok'); });
    document.body.append(d); d.showModal();
  });
}
export const confirmar = (t, texto, ok, perigo = true) => janela(t, h('p', null, texto), { ok, perigo });
export function baixar(nome, texto, tipo) { const u = URL.createObjectURL(new Blob([texto], { type: tipo })), a = h('a', { href: u, download: nome }); a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); }

const P = { lupa: 'M8.500 3a5.500 5.500 0 1 0 0 11 5.500 5.500 0 0 0 0-11zM12.500 12.500L17 17', carro: 'M3 13.500v-3.500l2-4h10l2 4v3.500zM3 13.500V16h2.500v-2.500M14.500 13.500V16H17v-2.500M3 10h14M6 11.700h1.500M12.500 11.700H14', mala: 'M3 7h14v9.500H3zM7.500 7V4.500h5V7M3 11h14M8.500 11v1.500M11.500 11v1.500', copia: 'M7 7h9.500v9.500H7zM4 13.500V3.500h9.500', devolver: 'M10 16.500a6.500 6.500 0 1 1 6.200-8.500M16.500 3.500V8H12M10 7v6M8 8.500c0-.800.900-1.500 2-1.500s2 .700 2 1.500-.900 1.300-2 1.500-2 .700-2 1.500.900 1.500 2 1.500 2-.700 2-1.500', banco: 'M3 8l7-4.500L17 8zM4.500 8v6.500M8 8v6.500M12 8v6.500M15.500 8v6.500M3 16.500h14', seta: 'M6 8l4 4 4-4', calendario: 'M3 5h14v12H3zM3 9h14M7 3v4M13 3v4', repetir: 'M4 8a6 6 0 0 1 11-2.500M16 3v3.500h-3.500M16 12a6 6 0 0 1-11 2.500M4 17v-3.500h3.500', grafico: 'M3 3v14h14M6 13l3-4 3 2 4-6', camera: 'M3 6h3l1.500-2h5L14 6h3v10H3zM10 13.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z', colar: 'M7 3h6v3H7zM5 4.500H4v13h12v-13h-1M7 10h6M7 13.500h4', meta: 'M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM10 13.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM10 10h.01', cartao: 'M2 5h16v10H2zM2 8.500h16M5 12.500h4', proventos: 'M10 2v16M14 5.500c0-1.500-1.800-2.500-4-2.500s-4 1-4 2.700c0 3.800 8 2 8 5.800 0 1.700-1.800 2.700-4 2.700s-4-1-4-2.500', imposto: 'M5 2h10v16l-2.500-1.500L10 18l-2.500-1.500L5 18zM8 7h4M8 10.500h4', patrimonio: 'M3 17h14M4 13l4-4 3 3 5-6M13 6h3v3', glossario: 'M4 3h9l3 3v11H4zM8 8h5M8 11h5M8 14h3', taxa: 'M4 16L16 4M6 7.500a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3zM14 15.500a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3z', dividir: 'M7 8a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM14 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM2.500 17c0-3 2-5 4.500-5s4.500 2 4.500 5M12 12.500c2.500-.500 5 1 5 4.500', painel: 'M3 13h6V3H3zM11 17h6V9h-6zM3 17h6v-2H3zM11 7h6V3h-6z', relatorio: 'M5 2h7l4 4v12H5zM12 2v4h4M8 10h5M8 14h5', lista: 'M3 5h14M3 10h14M3 15h14', importar: 'M10 3v9M6 8.500l4 4 4-4M3 16h14', centros: 'M3 3h5v5H3zM12 3h5v5h-5zM3 12h5v5H3zM12 12h5v5h-5z', carteira: 'M3 6h14v11H3zM7 6V3h6v3M3 11h14', perfil: 'M4 4h12M10 4v6M7 10h6v2l-3 6-3-6z', cadeado: 'M4 9h12v8H4zM6.500 9V6.500a3.500 3.500 0 0 1 7 0V9', plano: 'M3 5h14v12H3zM3 9h14M7 3v4M13 3v4M6 12h2M9 12h2M12 12h2M6 15h2', ferramentas: 'M12.500 3.500a3.500 3.500 0 0 0-3.300 4.700L3.500 13.900a1.500 1.500 0 0 0 2.100 2.100l5.700-5.700a3.500 3.500 0 0 0 4.700-3.300l-2 2-2-.5-.5-2z', ajuda: 'M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM7.800 7.500a2.300 2.300 0 0 1 4.400 1c0 1.500-2.200 1.800-2.200 3.300M10 14.300v.2', sobre: 'M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM10 9v5M10 6.200v.2', tema: 'M10 3a7 7 0 1 0 7 7 5.500 5.500 0 0 1-7-7z', mic: 'M10 2.500a2.500 2.500 0 0 1 2.500 2.500v5a2.500 2.500 0 0 1-5 0V5A2.500 2.500 0 0 1 10 2.500zM5 9.500a5 5 0 0 0 10 0M10 14.500V17.500M7 17.500h6', sino: 'M5 14V9a5 5 0 0 1 10 0v5l1.500 2h-13zM8.300 17.500a1.800 1.800 0 0 0 3.400 0', entrada: 'M15 5L5 15M5 8v7h7', saida: 'M5 15L15 5M8 5h7v7', inicio: 'M3 9.500L10 3.500l7 6V17h-4.500v-4.500h-5V17H3z', mais: 'M4.500 10h.01M10 10h.01M15.500 10h.01', somar: 'M10 4v12M4 10h12' };
/* Ícones do visual novo: grade de 24, traço de 1,9 px. */
const P24 = { recibo: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3', casa: 'M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10', bolsa: 'M3 7h15a3 3 0 013 3v7a3 3 0 01-3 3H6a3 3 0 01-3-3zM3 7l12-3v3M16 13.5h2', alvo: 'M12 3a9 9 0 109 9h-9zM15 3.5A9 9 0 0120.5 9H15z', sobe: 'M3 17l6-6 4 4 8-8M15 7h6v6', livro: 'M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2zM4 19V5M8 7h7', escudo: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  entra: 'M12 4v11M7 10l5 5 5-5M5 20h14', sai: 'M12 20V9M7 14l5-5 5 5M5 4h14', voz: 'M12 3a3 3 0 013 3v6a3 3 0 01-6 0V6a3 3 0 013-3zM5 11a7 7 0 0014 0M12 18v3', prancheta: 'M9 4h6v3H9zM9 5H6v16h12V5h-3M9 12h6M9 16h4', boleto: 'M4 6v12M7 6v12M11 6v12M14 6v12M17 6v12M20 6v12', arquivo: 'M12 15V3M7 8l5-5 5 5M4 15v5h16v-5',
  aviso: 'M6 16v-5a6 6 0 0112 0v5l2 2H4zM10 21h4', cartao2: 'M3 6h18v12H3zM3 10h18M7 15h4', repete: 'M4 12a8 8 0 0114-5l2 2M20 12a8 8 0 01-14 5l-2-2M20 4v5h-5M4 20v-5h5', caixa: 'M4 9h16v10H4zM6 4h12v5H6zM10 13h4', agenda: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5',
  relogio: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2', alerta: 'M12 9v4M12 17h.01M10.3 3.9L2 18a2 2 0 001.7 3h16.6a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z', check: 'M5 12l5 5 9-10', sol: 'M12 4V2M12 22v-2M4 12H2M22 12h-2M5.6 5.6L4.2 4.2M19.8 19.8l-1.4-1.4M5.6 18.4l-1.4 1.4M19.8 4.2l-1.4 1.4M12 16a4 4 0 100-8 4 4 0 000 8z', lua: 'M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z',
  auto: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 3v18', pessoas: 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21a7 7 0 0114 0M17 11a3 3 0 100-6M22 21a6 6 0 00-5-6', lupa2: 'M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4', mais2: 'M12 5v14M5 12h14', fecha: 'M6 6l12 12M18 6L6 18', direita: 'M9 6l6 6-6 6', esquerda: 'M15 6l-6 6 6 6',
  cima: 'M7 14l5-5 5 5', baixo: 'M7 10l5 5 5-5', reto: 'M6 12h12', dinheiro: 'M3 6h18v12H3zM12 15a3 3 0 100-6 3 3 0 000 6zM6 9v.01M18 15v.01', carro2: 'M5 16h14M6 16l1.5-5h9L18 16M5 16v3h3v-3M16 16v3h3v-3M8 13.5h.01M16 13.5h.01', mala2: 'M4 8h16v12H4zM9 8V5h6v3M4 13h16', grafico2: 'M4 20V10M10 20V4M16 20v-7M22 20H2', ligado: 'M10 14a5 5 0 007 0l3-3a5 5 0 00-7-7l-1 1M14 10a5 5 0 00-7 0l-3 3a5 5 0 007 7l1-1', usuario: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0' };
export const icone = n => P24[n] ? svg('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.9, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'aria-hidden': 'true' }, svg('path', { d: P24[n] }))
  : svg('svg', { viewBox: '0 0 20 20', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'aria-hidden': 'true' }, svg('path', { d: P[n] }));

/* ---------- Gráficos ---------- */
let dica; const mostra = (e, t) => { dica ||= document.body.appendChild(h('div', { class: 'dica' })); dica.hidden = false; dica.textContent = t; const r = dica.getBoundingClientRect(), b = e.currentTarget.getBoundingClientRect(), x = e.clientX || b.left + b.width / 2, y = e.clientY || b.top; dica.style.left = Math.max(6, Math.min(innerWidth - r.width - 6, x + 12)) + 'px'; dica.style.top = Math.max(6, y - r.height - 10) + 'px'; };
export const some = () => { if (dica) dica.hidden = true; };
const comDica = t => ({ onpointermove: e => mostra(e, t), onpointerleave: some, onfocus: e => mostra(e, t), onblur: some });

/** Barras horizontais. item: {nome, valor, texto, dica, faixa:[min,max], limite (traço do plano), cor (g1…g8), onclick} */
export function barras(itens, max = Math.max(1, ...itens.map(i => i.valor))) {
  return h('div', { class: 'barras' }, itens.map(i => h(i.onclick ? 'button' : 'div', { class: 'barra', onclick: i.onclick && (() => { some(); i.onclick(); }), ...comDica(i.dica || `${i.nome}: ${i.texto}`) },
    h('span', null, i.cor && h('i', { class: 'ponto ' + i.cor, 'aria-hidden': 'true' }), i.nome), h('span', { class: 'trilho' }, i.faixa && h('b', { style: { left: i.faixa[0] / max * 100 + '%', width: (i.faixa[1] - i.faixa[0]) / max * 100 + '%' } }), i.valor > 0 && h('i', { class: i.limite != null && i.valor > i.limite ? 'passou' : null, style: { width: Math.min(100, i.valor / max * 100) + '%' } }), i.limite != null && h('u', { class: 'limite', style: { left: Math.min(100, i.limite / max * 100) + '%' } })), h('span', { class: 'num' }, i.texto))));
}
/** Entradas e gastos por mês. dados: [{ym, a, b}] */
export function colunas(dados, nA, nB) {
  const W = innerWidth < 640 ? 330 : 520, H = 210, L = 52, B = 26, T = 8, top = Math.max(1, ...dados.flatMap(d => [d.a, d.b])) / 100, p = 10 ** Math.floor(Math.log10(top)), step = [1, 2, 2.5, 5, 10].map(m => m * p / 2).find(s => s * 4 >= top) || p * 5, max = step * Math.ceil(top / step);
  const y = v => T + (H - T - B) * (1 - Math.max(0, v) / 100 / max), slot = (W - L) / dados.length, w = Math.min(22, slot / 2 - 5);
  const g = svg('svg', { class: 'graf', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${nA} e ${nB} por mês` });
  for (let v = 0; v <= max + 1e-6; v += step) g.append(svg('line', { x1: L, x2: W, y1: y(v * 100), y2: y(v * 100), stroke: 'var(--linha)' }), svg('text', { x: L - 8, y: y(v * 100) + 4, 'text-anchor': 'end' }, v >= 1000 ? dec(v / 1000) + ' mil' : dec(v, 0)));
  const bar = (x, v, c) => { const t = y(v), b = y(0), r = Math.min(4, b - t); return b - t < 0.5 ? null : svg('path', { d: `M${x} ${b}V${t + r}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}V${b}z`, fill: c }); };
  dados.forEach((d, i) => { const cx = L + slot * (i + 0.5), n = [d.a, d.b].map((v, k) => bar(k ? cx + 1 : cx - w - 1, v, k ? 'var(--latao)' : 'var(--traco)')).filter(Boolean);
    g.append(svg('g', { tabindex: 0, ...comDica(`${mesNome(d.ym)}\n${nA}: ${brl(d.a)}\n${nB}: ${brl(d.b)}`) }, svg('rect', { x: cx - slot / 2, y: 0, width: slot, height: H, fill: 'transparent' }), ...n, svg('text', { x: cx, y: H - 7, 'text-anchor': 'middle' }, new Date(d.ym + '-15T12:00').toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')))); });
  return h('div', { class: 'pilha j' }, h('div', { class: 'legenda' }, h('span', null, h('i'), nA), h('span', null, h('i', { class: 'b' }), nB)), g, tabela(['Mês', nA, nB], dados.map(d => [mesNome(d.ym), brl(d.a), brl(d.b)])));
}
export const tabela = (cols, linhas) => h('details', { class: 'nao-print' }, h('summary', null, 'Ver em tabela'), h('div', { class: 'rola' }, h('table', null, h('thead', null, h('tr', null, cols.map((c, i) => h('th', { class: i ? 'num' : null }, c)))), h('tbody', null, linhas.map(l => h('tr', null, l.map((c, i) => h('td', { class: i ? 'num' : null }, c))))))));

/** Medidor: a moeda marca o risco da carteira na escala e mostra se está dentro do teto do perfil. */
export function medidor({ risco, teto, perfil, claro }) {
  const W = innerWidth < 640 ? 330 : 520, x = v => 24 + (v - 0) / 5 * (W - 48), Y = 118, linha = claro ? '#fff' : 'var(--tinta)', dentro = teto == null || risco <= teto;
  const g = svg('svg', { class: 'graf' + (claro ? ' claro' : ''), viewBox: `0 0 ${W} 164`, role: 'img', 'aria-label': `Risco da carteira ${dec(risco, 2)} em escala até 5${teto ? `; teto do perfil ${perfil}: ${dec(teto)}` : ''}` });
  g.append(svg('rect', { x: x(0), y: Y - 5, width: x(5) - x(0), height: 10, rx: 3, fill: claro ? '#ffffff26' : 'var(--trilho)' }));
  if (teto) g.append(svg('rect', { x: x(0), y: Y - 5, width: x(teto) - x(0), height: 10, rx: 3, fill: claro ? '#8CC9AC' : 'var(--teto)' }), svg('line', { x1: x(teto), x2: x(teto), y1: Y - 20, y2: Y + 12, stroke: linha, 'stroke-width': 1.5, 'stroke-dasharray': '6 4' }), svg('text', { x: teto > 4 ? x(teto) - 7 : x(teto) + 7, y: Y - 13, 'text-anchor': teto > 4 ? 'end' : 'start'}, `teto ${perfil.toLowerCase()}`));
  for (let i = 0; i <= 5; i++) g.append(svg('line', { x1: x(i), x2: x(i), y1: Y + 9, y2: Y + 15, stroke: claro ? '#C3DCD1' : 'var(--tinta2)' }), svg('text', { x: x(i), y: Y + 31, 'text-anchor': 'middle'}, i));
  const px = x(risco), ouro = claro ? '#E0A53A' : 'var(--ouro)', borda = claro ? '#1D3B35' : 'var(--folha)';
  g.append(svg('path', { d: `M${px - 7} 76h14l-7 ${Y - 8 - 76}z`, fill: linha }),
    svg('circle', { cx: px, cy: 52, r: 22, fill: ouro, stroke: borda, 'stroke-width': 3 }),
    svg('circle', { cx: px, cy: 52, r: 14, fill: 'none', stroke: borda, 'stroke-width': 2, opacity: 0.55 }),
    svg('text', { x: px, y: 57, 'text-anchor': 'middle', class: 'forte moeda' }, dec(risco, 1)));
  if (claro) return g;
  return h('div', { class: 'pilha j' }, h('p', null, h('strong', null, `Risco ${dec(risco, 2)} de 5${teto ? dentro ? ', dentro do teto' : ', acima do teto' : ''}`)), g);
}

/* ---------- Telas enxutas: o número principal no topo e o resto em "Ver detalhes" ---------- */
/**
 * Topo de uma tela: rótulo, o número (ou estado) principal, uma frase curta e até duas ações.
 * acoes: [[texto, onclick, 'pri'?], ...]. tom: 'pos' | 'neg' | 'acc' (opcional).
 */
export function resumoTela({ rotulo, valor, frase, acoes = [], tom } = {}) {
  return h('section', { class: 'resumo-tela folha', 'data-tom': tom || null, 'aria-label': rotulo || 'Resumo' },
    rotulo && h('span', { class: 'resumo-rot' }, rotulo),
    valor != null && valor !== '' && h('p', { class: 'resumo-valor num' }, valor),
    frase && h('p', { class: 'resumo-frase mudo' }, frase),
    acoes.length > 0 && h('div', { class: 'linha resumo-acoes' }, acoes.slice(0, 2).map(([t, f, pri]) => h('button', { type: 'button', class: 'bt' + (pri ? ' pri' : ''), onclick: f }, t))));
}
/** O resto da tela recolhido. Guarda aberto ou fechado por tela neste aparelho. */
export function verDetalhes(chave, titulo, ...filhos) {
  const k = 'gaveta-det-' + chave; let aberto = false;
  try { aberto = localStorage.getItem('gaveta-detalhes-abertos') === '1' || localStorage.getItem(k) === '1'; } catch {}
  return h('details', { class: 'ver-detalhes', 'data-det': chave, open: aberto, ontoggle: e => { if (e.target.open === aberto) return; aberto = e.target.open; try { localStorage.setItem(k, aberto ? '1' : '0'); } catch {} } },
    h('summary', null, h('span', { class: 'det-abre' }, titulo || 'Ver detalhes'), h('span', { class: 'det-fecha' }, 'Esconder detalhes')),
    h('div', { class: 'ver-detalhes-corpo pilha' }, filhos.flat().filter(x => x != null && x !== false)));
}
