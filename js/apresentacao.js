// Apresentação da Gaveta na entrada: logo, frase, uma sequência de 4 telas com miniaturas desenhadas do app e o formulário ao lado.
// No celular a apresentação vem primeiro, em tela cheia; quem já entrou neste aparelho vai direto ao formulário.
import { h, svg, icone, arrastar, vibra } from './ui.js';

const CHAVE = 'gaveta-apresentacao-vista';
export const jaViu = () => { try { return localStorage.getItem(CHAVE) === '1'; } catch { return false; } };
export const marcaVista = () => { try { localStorage.setItem(CHAVE, '1'); } catch {} };

/* ---------- Miniaturas (decorativas, com números de exemplo) ---------- */
const barra = (nome, pct, cor, valor) => h('div', { class: 'm-barra' }, h('span', null, nome), h('span', { class: 'm-trilho' }, h('i', { class: cor, style: { width: pct + '%' } })), h('b', null, valor));
const mini = (...k) => h('div', { class: 'apr-mini', 'aria-hidden': 'true' }, ...k);
const MINIS = [
  () => mini(h('div', { class: 'm-heroi' }, h('span', null, 'Sobrou em dezembro'), h('b', null, 'R$ 1.240'), h('span', { class: 'm-selo' }, icone('check'), 'abaixo do plano')),
    h('div', { class: 'm-titulo' }, 'Para onde foi'), barra('Moradia', 78, 'g1', 'R$ 1.850'), barra('Mercado', 52, 'g2', 'R$ 1.120'), barra('Transporte', 30, 'g3', 'R$ 640'), barra('Lazer', 18, 'g4', 'R$ 380')),
  () => mini(h('div', { class: 'm-titulo' }, 'Plano de dezembro · 50/30/20'), h('div', { class: 'm-divisao' }, h('i', { class: 'g1', style: { flexGrow: 50 } }, '50%'), h('i', { class: 'g2', style: { flexGrow: 30 } }, '30%'), h('i', { class: 'g3', style: { flexGrow: 20 } }, '20%')),
    h('div', { class: 'm-titulo' }, 'Caixinhas'),
    ...[['Reserva de emergência', 64, 'R$ 9.600'], ['IPVA de janeiro', 85, 'R$ 1.530'], ['Viagem de julho', 30, 'R$ 1.200']].map(([n, p, v]) => h('div', { class: 'm-caixa' }, h('div', { class: 'm-entre' }, h('span', null, n), h('b', null, v)), h('span', { class: 'm-trilho' }, h('i', { class: 'g1', style: { width: p + '%' } }))))),
  () => mini(h('div', { class: 'm-entre' }, h('div', { class: 'm-titulo' }, 'Carteira'), h('span', { class: 'cot-sobe' }, '+0,8% hoje')),
    h('div', { class: 'm-carteira' }, svg('svg', { viewBox: '0 0 64 64', class: 'm-rosca' }, svg('circle', { cx: 32, cy: 32, r: 24, class: 'r1' }), svg('circle', { cx: 32, cy: 32, r: 24, class: 'r2', 'stroke-dasharray': '48 151', transform: 'rotate(-90 32 32)' }), svg('circle', { cx: 32, cy: 32, r: 24, class: 'r3', 'stroke-dasharray': '30 151', 'stroke-dashoffset': '-48', transform: 'rotate(-90 32 32)' })),
      h('ul', null, [['g3', 'Renda fixa', '48%'], ['g1', 'Ações', '32%'], ['g2', 'Fundos imobiliários', '20%']].map(([c, n, p]) => h('li', null, h('i', { class: c }), n, h('b', null, p))))),
    h('div', { class: 'm-linha' }, icone('prancheta'), h('span', null, 'IR de novembro'), h('b', null, 'Isento')), h('div', { class: 'm-linha' }, icone('dinheiro'), h('span', null, 'Proventos no mês'), h('b', null, 'R$ 212'))),
  () => mini(h('div', { class: 'm-titulo' }, 'O que você quer lançar?'),
    h('div', { class: 'm-opcoes' }, [['arquivo', 'Extrato'], ['prancheta', 'Fatura em PDF'], ['copia', 'Colar do banco'], ['voz', 'Falar']].map(([ic, n]) => h('span', null, h('i', null, icone(ic)), n))),
    h('div', { class: 'm-aviso' }, icone('check'), '60 lançamentos importados, sem repetidos')),
];
export const SLIDES = [
  ['Veja para onde vai cada real', 'Importe o extrato e a fatura: os gastos se separam sozinhos por centro de custo, mês a mês.'],
  ['Planeje o mês e guarde em caixinhas', 'Kakebo, 50/30/20 ou o seu jeito. Separe a reserva, o IPVA e a viagem, cada um no seu lugar.'],
  ['Acompanhe os investimentos e o IR', 'Carteira, cotações, proventos e o imposto das ações, explicados sem economês.'],
  ['Lance sem digitar', 'Extrato, fatura em PDF, texto colado do banco, boleto pela câmera ou a sua voz.'],
];

/* ---------- Apresentação em vídeo (player de js/video.js; aqui ainda não há app nem dados) ---------- */
const cssVideos = () => { if (!document.querySelector('link[href$="css/videos.css"]')) document.head.append(h('link', { rel: 'stylesheet', href: 'css/videos.css' })); };
export function botaoVideo() {
  cssVideos();
  return h('button', { type: 'button', class: 'apr-video', onclick: async e => {
    const b = e.currentTarget; b.disabled = true;
    try { const [{ abrirVideo }, { APRESENTACAO }] = await Promise.all([import('./video.js'), import('./videos-apresentacao.js')]); await abrirVideo(APRESENTACAO, { app: null }); }
    catch (x) { console.error(x); } finally { b.disabled = false; }
  } }, h('span', { class: 'apr-video-ic', 'aria-hidden': 'true' }, svg('svg', { viewBox: '0 0 24 24', fill: 'currentColor', 'aria-hidden': 'true' }, svg('path', { d: 'M8 5v14l11-7z' }))), 'Ver a apresentação em vídeo');
}

/** Monta a casca da entrada: apresentação (aside) + espaço do formulário (main.quadro). `on`: { criar, entrar }. */
export function casca(on, { direto } = {}) {
  let i = 0;
  const vivo = h('p', { class: 'vh', 'aria-live': 'polite' });
  const slides = SLIDES.map(([t, p], k) => h('div', { class: 'apr-slide', role: 'group', 'aria-roledescription': 'tela', 'aria-label': `${k + 1} de ${SLIDES.length}: ${t}` }, MINIS[k](), h('h2', null, t), h('p', null, p)));
  const trilho = h('div', { class: 'apr-trilho' }, slides), janela = h('div', { class: 'apr-janela' }, trilho);
  const pontos = SLIDES.map(([t], k) => h('button', { type: 'button', class: 'apr-ponto', 'aria-label': `Mostrar a tela ${k + 1}: ${t}`, onclick: () => vai(k) }, h('i')));
  const ant = h('button', { type: 'button', class: 'apr-seta', 'aria-label': 'Tela anterior', onclick: () => vai(i - 1) }, icone('esquerda'));
  const prox = h('button', { type: 'button', class: 'apr-seta', 'aria-label': 'Próxima tela', onclick: () => vai(i + 1) }, icone('direita'));
  function vai(k, anunciar = true) {
    i = Math.max(0, Math.min(SLIDES.length - 1, k)); trilho.style.transform = `translateX(${-i * 100}%)`;
    slides.forEach((s, n) => { s.inert = n !== i; s.setAttribute('aria-hidden', String(n !== i)); });
    pontos.forEach((b, n) => b.setAttribute('aria-current', n === i ? 'true' : 'false'));
    const foco = document.activeElement; ant.disabled = i === 0; prox.disabled = i === SLIDES.length - 1;
    if (foco === ant && ant.disabled) prox.focus(); else if (foco === prox && prox.disabled) ant.focus();
    if (anunciar) vivo.textContent = `Tela ${i + 1} de ${SLIDES.length}: ${SLIDES[i][0]}`;
  }
  arrastar(janela, { mexe: dx => { trilho.style.transition = 'none'; trilho.style.transform = `translateX(calc(${-i * 100}% + ${dx}px))`; }, solta: dx => { trilho.style.transition = ''; if (Math.abs(dx) > 48) { vibra(6); vai(i + (dx < 0 ? 1 : -1)); } else vai(i, false); } });
  const carrossel = h('section', { class: 'apr', 'aria-roledescription': 'carrossel', 'aria-label': 'Conheça a Gaveta', onkeydown: e => { if (e.target.closest('input')) return; if (e.key === 'ArrowRight') { e.preventDefault(); vai(i + 1); } if (e.key === 'ArrowLeft') { e.preventDefault(); vai(i - 1); } } },
    janela, h('div', { class: 'apr-controles' }, ant, h('div', { class: 'apr-pontos' }, pontos), prox), vivo);
  const sai = f => () => { marcaVista(); ac.dataset.modo = 'form'; f(); };
  const aside = h('aside', { class: 'apr-lado', 'aria-label': 'Apresentação da Gaveta' },
    h('div', { class: 'apr-topo' }, h('div', { class: 'logo' }, h('img', { src: 'icon.svg', alt: '' }), h('span', null, 'Gaveta')), h('button', { type: 'button', class: 'apr-pular', onclick: sai(on.entrar) }, 'Pular')),
    h('p', { class: 'apr-frase' }, 'Cada coisa no seu lugar, inclusive o dinheiro.'),
    carrossel,
    botaoVideo(),
    h('p', { class: 'apr-seguro' }, h('span', null, icone('cadeado')), h('span', null, h('b', null, 'Seus dados cifrados: nem nós conseguimos ler. '), 'Tudo é trancado neste aparelho com a sua senha antes de ser gravado.')),
    h('div', { class: 'apr-acoes' }, h('button', { type: 'button', class: 'bt apr-criar', onclick: sai(on.criar) }, 'Criar conta'), h('button', { type: 'button', class: 'bt apr-tenho', onclick: sai(on.entrar) }, 'Já tenho conta')));
  const quadro = h('main', { class: 'quadro' });
  const ac = h('div', { class: 'acesso', 'data-modo': direto || jaViu() ? 'form' : 'apresentacao' }, aside, quadro);
  /** Volta à apresentação (link "Conheça a Gaveta" no celular). */
  ac.rever = () => { ac.dataset.modo = 'apresentacao'; vai(0, false); scrollTo(0, 0); (getComputedStyle(prox).display !== 'none' ? prox : aside.querySelector('.apr-criar'))?.focus(); };
  vai(0, false);
  return ac;
}
