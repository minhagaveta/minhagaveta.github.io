// Player de vídeo da Gaveta: uma sequência de cenas (imagem ou ilustração + texto grande), narrada pela voz do próprio aparelho
// (Web Speech API, voz pt-BR) e com legendas. Sem arquivos de vídeo e sem rede: funciona sem internet.
// Guarda neste aparelho só as preferências (voz, legenda, velocidade) e quais vídeos já foram vistos. Nenhum dado pessoal.
import { h, svg } from './ui.js';

/* ---------- Tempo, frases e voz (sem DOM: testável no node) ---------- */
export const VELOCIDADES = [1, 1.25, 1.5];
const PALAVRAS_POR_SEG = 2.6, PAUSA_CENA = 700, MIN_CENA = 2500;
export const palavras = t => (String(t ?? '').trim().match(/\S+/g) || []).length;
/** Tempo estimado de uma fala, em ms, na velocidade dada. */
export const tempoFala = (texto, vel = 1) => Math.round(palavras(texto) / PALAVRAS_POR_SEG * 1000 / vel);
/** Tempo de uma cena: a fala e um respiro, nunca menos que 2,5 s (na velocidade 1x). */
export const tempoCena = (cena, vel = 1) => Math.round(Math.max(MIN_CENA, palavras(cena?.texto) / PALAVRAS_POR_SEG * 1000 + PAUSA_CENA) / vel);
export const duracaoVideo = (v, vel = 1) => (v?.cenas || []).reduce((a, c) => a + tempoCena(c, vel), 0);
/** "1 min 25 s", arredondado a 5 segundos. */
export function duracaoTexto(ms) {
  const s = Math.max(5, Math.round(ms / 5000) * 5); if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60), r = s % 60; return r ? `${m} min ${r} s` : `${m} min`;
}
/** Divide a narração em frases (a voz do celular lê melhor em pedaços curtos). Não corta "R$ 1.240". */
export const frases = t => String(t ?? '').replace(/([.!?…])\s+/g, '$1\u0000').split('\u0000').map(x => x.trim()).filter(Boolean);
const lingua = l => String(l || '').replace('_', '-').toLowerCase();
/** A melhor voz em português do Brasil da lista, ou null. Sem internet, prefere as vozes do próprio aparelho. */
export function escolheVoz(vozes, { online = true } = {}) {
  const br = [...(vozes || [])].filter(v => lingua(v.lang) === 'pt-br' || (lingua(v.lang).startsWith('pt') && /brasil|brazil/i.test(v.name || '')));
  if (!br.length) return null;
  const nota = v => (/natural|neural|online|premium|enhanced|aprimorad|wavenet/i.test(v.name || '') ? 4 : 0) + (/google/i.test(v.name || '') ? 2 : 0)
    + (v.localService === false ? (online ? 1 : -20) : (online ? 0 : 5)) + (v.default ? 0.5 : 0);
  return br.sort((a, b) => nota(b) - nota(a))[0];
}

/* ---------- Preferências e vistos (localStorage) ---------- */
const K_PREFS = 'gaveta-video-prefs', K_VISTOS = 'gaveta-videos-vistos';
const ler = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const grava = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
export function prefs() { const p = ler(K_PREFS, {}) || {}; return { voz: p.voz !== false, legenda: p.legenda !== false, vel: VELOCIDADES.includes(p.vel) ? p.vel : 1.25 }; }
const salvaPrefs = p => grava(K_PREFS, { voz: !!p.voz, legenda: !!p.legenda, vel: p.vel });
export const vistos = () => { const l = ler(K_VISTOS, []); return Array.isArray(l) ? l.filter(x => typeof x === 'string') : []; };
export const foiVisto = id => vistos().includes(id);
export const marcaVisto = id => { const l = vistos(); if (id && !l.includes(id)) grava(K_VISTOS, [...l, id].slice(-300)); };

/* ---------- Conferência do formato (usada nos testes de todos os vídeos) ---------- */
export const TIPOS = ['apresentacao', 'tutorial', 'aula'];
export const AVISO_AULA = 'Conteúdo educativo. Não é recomendação de investimento. Cada pessoa tem um perfil e objetivos diferentes.';
/** Lista de problemas de um vídeo (vazia quando está tudo certo). `ilus`: nomes de ilustração que existem. */
export function problemas(v, { ilus } = {}) {
  const p = [], txt = x => typeof x === 'string' && x.trim().length > 0;
  if (!v || typeof v !== 'object') return ['não é um objeto'];
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(v.id || '')) p.push(`id inválido: ${v.id}`);
  if (!TIPOS.includes(v.tipo)) p.push(`${v.id}: tipo inválido`);
  if (!txt(v.titulo)) p.push(`${v.id}: sem título`);
  if (!txt(v.resumo)) p.push(`${v.id}: sem resumo`);
  if (v.aviso != null && !txt(v.aviso)) p.push(`${v.id}: aviso vazio`);
  if (v.tipo === 'aula' && v.aviso !== AVISO_AULA) p.push(`${v.id}: videoaula sem o aviso padrão`);
  if (!Array.isArray(v.cenas) || !v.cenas.length) return [...p, `${v.id}: sem cenas`];
  v.cenas.forEach((c, i) => {
    const n = `${v.id}, cena ${i + 1}`;
    if (!txt(c?.texto)) p.push(`${n}: sem texto`);
    if (c.img != null && (typeof c.img !== 'string' || /[:\\]|\/\/|\.\./.test(c.img) || !/\.(jpe?g|png|webp|svg)$/i.test(c.img))) p.push(`${n}: imagem fora do app`);
    if (c.img && !txt(c.alt)) p.push(`${n}: imagem sem alt`);
    if (c.ilu != null && ilus && !ilus.includes(c.ilu)) p.push(`${n}: ilustração desconhecida (${c.ilu})`);
    if (c.grande != null && !txt(c.grande)) p.push(`${n}: texto grande vazio`);
    if (c.destaque != null && !['x', 'y', 'w', 'h'].every(k => Number.isFinite(c.destaque[k]) && c.destaque[k] >= 0 && c.destaque[k] <= 100)) p.push(`${n}: destaque fora de 0 a 100%`);
    if (c.abrir != null && !(Array.isArray(c.abrir) && txt(c.abrir[0]) && (c.abrir[1] == null || typeof c.abrir[1] === 'object'))) p.push(`${n}: abrir inválido`);
  });
  return p;
}

/* ---------- O player ---------- */
const sint = () => globalThis.speechSynthesis;
const temVoz = () => !!(sint() && globalThis.SpeechSynthesisUtterance);
let vozEscolhida, vozFalhou = false, listaVazia = false; // listaVazia: o navegador fala mas não lista as vozes (acontece no Android); tenta falar em pt-BR com a voz padrão
async function achaVoz() {
  if (vozEscolhida !== undefined && !vozFalhou) return vozEscolhida;
  if (!temVoz()) return (vozEscolhida = null);
  let l = []; try { l = sint().getVoices() || []; } catch {}
  if (!l.length) await new Promise(ok => { const t = setTimeout(ok, 1500); try { sint().addEventListener('voiceschanged', () => { clearTimeout(t); ok(); }, { once: true }); } catch { ok(); } });
  try { l = sint().getVoices() || []; } catch {}
  vozFalhou = false; listaVazia = l.length === 0;
  return (vozEscolhida = escolheVoz(l, { online: navigator.onLine !== false }));
}
/** Garante o css do player (o index.html pode ainda não ter o link). Resolve quando carregou (ou depois de 1,5 s). */
export function garanteCss() {
  const ja = document.querySelector('link[href$="css/videos.css"]'); if (ja) return Promise.resolve();
  const l = h('link', { rel: 'stylesheet', href: 'css/videos.css' });
  const p = new Promise(ok => { l.addEventListener('load', ok); l.addEventListener('error', ok); setTimeout(ok, 1500); });
  document.head.append(l); return p;
}
const IC = { play: 'M8 5v14l11-7z', pausa: 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z', ant: 'M18 6v12L9.5 12zM6 6h2.2v12H6z', prox: 'M6 6v12l8.5-6zM15.8 6H18v12h-2.2z', fecha: 'M6 6l12 12M18 6L6 18',
  voz: 'M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9a4 4 0 010 6M18 6.5a7.5 7.5 0 010 11', semvoz: 'M4 9.5h3.5L12 5.5v13l-4.5-4H4zM16 9.5l5 5M21 9.5l-5 5',
  cc: 'M3 6h18v12H3zM10.5 10.2a2.4 2.4 0 100 3.6M17 10.2a2.4 2.4 0 100 3.6', abrir: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6', denovo: 'M4 12a8 8 0 108-8 8 8 0 00-6 2.7M4 4v4h4' };
const ic = (n, cheio) => svg('svg', { viewBox: '0 0 24 24', class: 'vid-ic', fill: cheio ? 'currentColor' : 'none', stroke: cheio ? 'none' : 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' }, svg('path', { d: IC[n] }));
const velTexto = v => String(v).replace('.', ',') + 'x';
const focaveis = d => [...d.querySelectorAll('button, [href], [tabindex]:not([tabindex="-1"])')].filter(e => !e.disabled && !e.closest('[hidden]') && e.getClientRects().length);

let aberto = null, abrindo = false;
/**
 * Abre o player em tela cheia. `video`: { id, titulo, cenas, aviso? }. `app`: o app (null na tela de entrada, sem "Abrir esta tela").
 * Devolve o dialog. `aoFechar` é chamado quando o player fecha.
 */
export async function abrirVideo(video, { app = null, aoFechar, inicio = 0 } = {}) {
  if (abrindo) return null; // dois toques seguidos abrem um player só
  abrindo = true; let ilustra = null, voz = null;
  try { [{ ilustra }] = await Promise.all([import('./navegacao.js').catch(() => ({ ilustra: null })), garanteCss()]); voz = await achaVoz(); } finally { abrindo = false; }
  aberto?.close();
  const cenas = video.cenas || [], n = cenas.length, pr = prefs(), quem = document.activeElement;
  const st = { i: Math.max(0, Math.min(n - 1, inicio)), tocando: false, fim: false, frase: 0, decorrido: 0, t0: 0, token: 0, timer: 0, guarda: 0, u: null, falando: false, semVozAvisado: false };
  const usaVoz = () => pr.voz && (!!voz || listaVazia) && !vozFalhou;

  /* --- partes --- */
  const titulo = h('h2', { class: 'vid-titulo', id: 'vid-titulo' }, video.titulo);
  const contador = h('span', { class: 'vid-contador' });
  const quadro = h('div', { class: 'vid-quadro' }), grande = h('p', { class: 'vid-grande' });
  const cena = h('div', { class: 'vid-cena', role: 'group', 'aria-roledescription': 'cena' }, quadro, grande);
  const legenda = h('p', { class: 'vid-legenda', 'aria-live': 'polite', 'aria-atomic': 'true' });
  const aviso = h('p', { class: 'vid-aviso', role: 'status', hidden: true });
  const trilho = h('i'), barra = h('div', { class: 'vid-progresso', role: 'progressbar', 'aria-label': 'Andamento do vídeo', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': 0 }, trilho);
  const bt = (cls, rotulo, fn, ...k) => h('button', { type: 'button', class: 'vid-bt ' + cls, 'aria-label': rotulo, title: rotulo, onclick: fn }, ...k);
  const btAnt = bt('vid-ant', 'Voltar cena', () => anterior(), ic('ant', true));
  const btPlay = bt('vid-play', 'Tocar', () => alterna(), ic('play', true));
  const btProx = bt('vid-prox', 'Próxima cena', () => proxima(), ic('prox', true));
  const btVoz = bt('vid-voz', 'Voz', () => trocaVoz(), ic('voz'), h('span', { class: 'vid-rot' }, 'Voz'));
  const btLeg = bt('vid-leg', 'Legendas', () => trocaLegenda(), ic('cc'), h('span', { class: 'vid-rot' }, 'Legendas'));
  const velRot = h('span', { class: 'vid-vel-n' });
  const btVel = bt('vid-vel', 'Velocidade', () => trocaVel(), velRot);
  const btAbrir = h('button', { type: 'button', class: 'vid-bt vid-abrir', hidden: true, onclick: () => abrirTela() }, ic('abrir'), h('span', null, 'Abrir esta tela'));
  const btFechar = bt('vid-fechar', 'Fechar o vídeo', () => d.close(), ic('fecha'));
  const fimAviso = h('p', { class: 'vid-fim-aviso' });
  const btDeNovo = h('button', { type: 'button', class: 'vid-bt vid-denovo', onclick: () => deNovo() }, ic('denovo'), h('span', null, 'Ver de novo'));
  const fim = h('div', { class: 'vid-fim', hidden: true, role: 'group', 'aria-labelledby': 'vid-fim-t' }, h('p', { class: 'vid-fim-t', id: 'vid-fim-t' }, 'Fim do vídeo'), fimAviso,
    h('div', { class: 'vid-fim-acoes' }, btDeNovo, h('button', { type: 'button', class: 'vid-bt vid-fim-fechar', onclick: () => d.close() }, h('span', null, 'Fechar'))));
  const d = h('dialog', { class: 'vid-player', 'data-tipo': video.tipo || '', 'aria-labelledby': 'vid-titulo', 'aria-describedby': 'vid-ajuda' },
    h('div', { class: 'vid-topo' }, h('div', { class: 'vid-topo-txt' }, titulo, contador), btFechar),
    h('div', { class: 'vid-palco' }, cena, fim),
    h('div', { class: 'vid-baixo' }, h('div', { class: 'vid-legenda-caixa' }, legenda), aviso, barra,
      h('div', { class: 'vid-controles' }, h('div', { class: 'vid-transporte' }, btAnt, btPlay, btProx), h('div', { class: 'vid-opcoes' }, btVoz, btLeg, btVel, btAbrir))),
    h('p', { class: 'vh', id: 'vid-ajuda' }, 'Espaço toca ou pausa, setas trocam de cena, Esc fecha.'));

  /* --- desenho --- */
  function desenhaCena() {
    const c = cenas[st.i] || {};
    contador.textContent = `Cena ${st.i + 1} de ${n}`;
    const destaque = c.destaque && h('i', { class: 'vid-destaque', 'aria-hidden': 'true', style: { left: c.destaque.x + '%', top: c.destaque.y + '%', width: c.destaque.w + '%', height: c.destaque.h + '%' } });
    let fig = null;
    if (c.img) {
      const img = h('img', { class: 'vid-img', src: c.img, alt: c.alt || '', decoding: 'async' });
      img.addEventListener('error', () => img.parentNode?.replaceChildren(h('p', { class: 'vid-sem-img' }, c.alt || 'Imagem indisponível')));
      fig = h('div', { class: 'vid-fig vid-fig-img' }, img, destaque);
    } else if (c.ilu && ilustra) fig = h('div', { class: 'vid-fig vid-fig-ilu' }, ilustra(c.ilu), destaque);
    quadro.replaceChildren(...[fig].filter(Boolean)); quadro.hidden = !fig;
    grande.textContent = c.grande || ''; grande.hidden = !c.grande; cena.dataset.so = !fig && c.grande ? 'texto' : '';
    cena.setAttribute('aria-label', `Cena ${st.i + 1} de ${n}${c.grande ? ': ' + c.grande : ''}`);
    legenda.textContent = c.texto || '';
    btAbrir.hidden = !(app && Array.isArray(c.abrir) && c.abrir[0]);
    btAnt.disabled = st.i === 0 && !st.fim; if (btAnt.disabled && document.activeElement === btAnt) btPlay.focus();
    cena.classList.remove('entra'); void cena.offsetWidth; cena.classList.add('entra');
    progresso();
  }
  function desenhaBotoes() {
    btPlay.replaceChildren(ic(st.tocando ? 'pausa' : 'play', true)); const r = st.fim ? 'Ver de novo' : st.tocando ? 'Pausar' : 'Tocar'; btPlay.setAttribute('aria-label', r); btPlay.title = r;
    btVoz.setAttribute('aria-pressed', String(pr.voz)); btVoz.firstChild.replaceWith(ic(pr.voz ? 'voz' : 'semvoz')); btVoz.setAttribute('aria-label', pr.voz ? 'Voz ligada' : 'Voz desligada'); btVoz.title = btVoz.getAttribute('aria-label');
    btLeg.setAttribute('aria-pressed', String(pr.legenda)); btLeg.setAttribute('aria-label', pr.legenda ? 'Legendas ligadas' : 'Legendas desligadas'); btLeg.title = btLeg.getAttribute('aria-label');
    velRot.textContent = velTexto(pr.vel); btVel.setAttribute('aria-label', `Velocidade ${velTexto(pr.vel)}`); btVel.title = `Velocidade ${velTexto(pr.vel)}`;
    d.classList.toggle('sem-legenda', !pr.legenda); d.dataset.estado = st.fim ? 'fim' : st.tocando ? 'tocando' : 'pausado';
  }
  function progresso() {
    const c = cenas[st.i], total = tempoCena(c, pr.vel), dec = st.decorrido + (st.t0 ? performance.now() - st.t0 : 0);
    const f = st.fim ? 1 : (st.i + Math.min(0.98, dec / total)) / n, pct = Math.round(f * 100);
    trilho.style.width = pct + '%'; barra.setAttribute('aria-valuenow', pct); barra.setAttribute('aria-valuetext', st.fim ? 'Fim' : `Cena ${st.i + 1} de ${n}`);
  }
  let avisoT = 0;
  function avisa(t) { aviso.textContent = t; aviso.hidden = false; clearTimeout(avisoT); avisoT = setTimeout(() => { aviso.hidden = true; }, 7000); }

  /* --- motor --- */
  const estAte = k => { const fs = frases(cenas[st.i]?.texto); return fs.slice(0, k).reduce((a, x) => a + tempoFala(x, pr.vel), 0); };
  function parar() {
    st.token++; clearTimeout(st.timer); clearTimeout(st.guarda);
    if (st.t0) { st.decorrido += performance.now() - st.t0; st.t0 = 0; }
    if (st.falando) { st.falando = false; try { sint().cancel(); } catch {} }
  }
  function iniciar() {
    const tk = ++st.token; st.t0 = performance.now();
    if (usaVoz()) { st.decorrido = estAte(st.frase); setTimeout(() => diz(tk, st.frase), 60); } // Chrome: falar logo depois de cancelar às vezes some
    else { if (pr.voz && !st.semVozAvisado) { st.semVozAvisado = true; avisa(temVoz() ? 'Este aparelho não tem voz em português do Brasil. O vídeo segue com legendas.' : 'Este navegador não fala. O vídeo segue com legendas.'); } temporiza(tk); }
  }
  function temporiza(tk) {
    const resta = Math.max(0, tempoCena(cenas[st.i], pr.vel) - st.decorrido - (performance.now() - st.t0));
    st.timer = setTimeout(() => { if (tk === st.token) proxima(); }, resta);
  }
  function diz(tk, k) {
    if (tk !== st.token) return;
    const fs = frases(cenas[st.i]?.texto);
    if (k >= fs.length) { st.falando = false; st.timer = setTimeout(() => { if (tk === st.token) proxima(); }, PAUSA_CENA / pr.vel); return; }
    st.frase = k; st.decorrido = estAte(k); st.t0 = performance.now();
    const u = new globalThis.SpeechSynthesisUtterance(fs[k]); u.lang = 'pt-BR'; if (voz) u.voice = voz; u.rate = pr.vel;
    let foi = false;
    const acabou = () => { if (foi || tk !== st.token) return; foi = true; clearTimeout(st.guarda); diz(tk, k + 1); };
    u.onend = acabou;
    u.onerror = e => {
      if (foi || tk !== st.token || e.error === 'interrupted' || e.error === 'canceled') return;
      foi = true; clearTimeout(st.guarda); st.falando = false; vozFalhou = true;
      avisa('A voz parou de funcionar. O vídeo segue com legendas.'); desenhaBotoes(); temporiza(tk);
    };
    st.u = u; st.falando = true; // a referência evita que o navegador descarte a fala no meio
    st.guarda = setTimeout(acabou, tempoFala(fs[k], pr.vel) * 2.5 + 4000); // se o "terminou" nunca chegar, segue mesmo assim
    try { sint().speak(u); } catch { u.onerror({ error: 'synthesis-failed' }); }
  }
  function vaiPara(i) { parar(); st.fim = false; fim.hidden = true; cena.hidden = false; st.i = Math.max(0, Math.min(n - 1, i)); st.frase = 0; st.decorrido = 0; desenhaCena(); desenhaBotoes(); if (st.tocando) iniciar(); }
  function proxima() { if (st.fim) return; if (st.i >= n - 1) return terminar(); vaiPara(st.i + 1); }
  function anterior() { if (st.fim) return vaiPara(n - 1); vaiPara(st.i - 1); }
  function alterna() {
    if (st.fim) return deNovo();
    if (st.tocando) { st.tocando = false; parar(); if (usaVoz()) st.decorrido = estAte(st.frase); }
    else { st.tocando = true; iniciar(); }
    desenhaBotoes();
  }
  function terminar() {
    parar(); st.tocando = false; st.fim = true; marcaVisto(video.id);
    fimAviso.textContent = video.aviso || ''; fimAviso.hidden = !video.aviso; fim.hidden = false; cena.hidden = true;
    legenda.textContent = video.aviso ? '' : 'Fim do vídeo.'; btAbrir.hidden = true; btAnt.disabled = false;
    desenhaBotoes(); progresso(); btDeNovo.focus();
  }
  function deNovo() { st.tocando = true; vaiPara(0); btPlay.focus(); }
  function reinicia() { if (!st.tocando) return; parar(); iniciar(); } // troca de voz ou velocidade no meio da cena
  function trocaVoz() { pr.voz = !pr.voz; salvaPrefs(pr); if (pr.voz && !usaVoz()) { st.semVozAvisado = true; avisa(temVoz() ? 'Este aparelho não tem voz em português do Brasil. O vídeo segue com legendas.' : 'Este navegador não fala. O vídeo segue com legendas.'); } reinicia(); desenhaBotoes(); }
  function trocaLegenda() { pr.legenda = !pr.legenda; salvaPrefs(pr); desenhaBotoes(); }
  function trocaVel() { pr.vel = VELOCIDADES[(VELOCIDADES.indexOf(pr.vel) + 1) % VELOCIDADES.length]; salvaPrefs(pr); reinicia(); desenhaBotoes(); }
  function abrirTela() { const [t, p] = cenas[st.i]?.abrir || []; if (!t || !app) return; d.close(); app.ir(t, { ...(p || {}) }); }

  /* --- teclado, foco e fim --- */
  const tecla = e => {
    if (!d.open || e.defaultPrevented) return;
    if (e.key === 'Tab') { const f = focaveis(d); if (!f.length) return; const a = f.indexOf(document.activeElement); if (a < 0) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); return; } if (e.shiftKey && a <= 0) { e.preventDefault(); f.at(-1).focus(); } else if (!e.shiftKey && a === f.length - 1) { e.preventDefault(); f[0].focus(); } return; }
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === ' ' || e.key === 'Spacebar') { if (e.target.closest('button')) return; e.preventDefault(); alterna(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); proxima(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); anterior(); }
  };
  document.addEventListener('keydown', tecla); // no documento: também vale quando o foco está no corpo do player
  const sumiu = () => { if (document.hidden && st.tocando) alterna(); }; // o celular pausa a voz ao trocar de app: pausa junto
  document.addEventListener('visibilitychange', sumiu);
  const relogio = setInterval(() => { if (st.tocando) progresso(); }, 250);
  d.addEventListener('close', () => {
    parar(); try { sint()?.cancel(); } catch {} clearInterval(relogio); clearTimeout(avisoT); document.removeEventListener('visibilitychange', sumiu); document.removeEventListener('keydown', tecla);
    d.remove(); if (aberto === d) aberto = null; if (quem?.isConnected) try { quem.focus({ preventScroll: true }); } catch {}
    try { aoFechar?.(); } catch (e) { console.error(e); }
  });

  aberto = d; document.body.append(d); d.showModal();
  desenhaCena(); st.tocando = n > 0; desenhaBotoes(); btPlay.focus();
  if (st.tocando) iniciar();
  d.player = { get estado() { return { cena: st.i, tocando: st.tocando, fim: st.fim, voz: usaVoz(), ...pr }; } }; // para os testes
  return d;
}
