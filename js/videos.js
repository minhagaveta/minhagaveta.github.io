// Tela "Vídeos e aulas": a apresentação, os tutoriais de uso e as videoaulas de inteligência financeira.
// Cada vídeo abre no player (js/video.js), narrado pela voz do aparelho e com legendas. Sem rede.
import { h, icone, resumoTela, vibra } from './ui.js';
import { abrirVideo, duracaoVideo, duracaoTexto, foiVisto, garanteCss, AVISO_AULA } from './video.js';
import { VIDEOS as APRESENTACAO } from './videos-apresentacao.js';
import { VIDEOS as TUTORIAIS } from './videos-tutoriais.js';
import { VIDEOS as AULAS } from './videos-aulas.js';

export const GRUPOS = [
  ['apresentacao', 'Apresentação', 'O app inteiro em um minuto e meio.'],
  ['tutorial', 'Tutoriais', 'Como usar cada parte da Gaveta, passo a passo.'],
  ['aula', 'Videoaulas', 'Inteligência financeira com ideias de grandes investidores, explicadas com exemplos em reais.'],
];
/** Todos os vídeos com cenas, sem repetir o id. */
export function todos() {
  const vistos = new Set();
  return [...APRESENTACAO, ...TUTORIAIS, ...AULAS].filter(v => v && v.id && Array.isArray(v.cenas) && v.cenas.length && !vistos.has(v.id) && vistos.add(v.id));
}
export const porId = id => todos().find(v => v.id === id) || null;

/** Abre a apresentação em vídeo (Visão geral, Ajuda, tela de entrada). */
export const abrirApresentacao = (app, o = {}) => abrirVideo(APRESENTACAO[0], { app, ...o });

const minis = v => { const c = v.cenas.find(x => x.ilu || x.img) || {}; return c; };
function cartao(app, v, ilustra) {
  const visto = foiVisto(v.id), c = minis(v), dur = duracaoTexto(duracaoVideo(v));
  const capa = h('span', { class: 'vids-capa', 'aria-hidden': 'true' },
    c.ilu && ilustra ? ilustra(c.ilu) : c.img ? h('img', { src: c.img, alt: '' }) : null,
    h('span', { class: 'vids-play' }, icone('direita')));
  return h('li', null, h('button', { type: 'button', class: 'vids-cartao', 'data-video': v.id, onclick: () => { vibra(6); abrir(app, v); } },
    capa,
    h('span', { class: 'vids-txt' },
      h('b', { class: 'vids-titulo' }, v.titulo),
      h('span', { class: 'vids-resumo mudo peq' }, v.resumo),
      h('span', { class: 'vids-meta peq' }, h('span', null, `${dur} · ${v.cenas.length} cenas`), visto && h('span', { class: 'vids-visto' }, icone('check'), 'Visto')))));
}
function abrir(app, v) {
  return abrirVideo(v, { app, aoFechar: () => { if (location.hash === '#videos' && app.state) app.tela?.(); } });
}

let ilustraCache = null;
function tela(app, t) {
  garanteCss();
  const lista = todos(), vistos = lista.filter(v => foiVisto(v.id)).length, apr = lista.find(v => v.tipo === 'apresentacao');
  const pedido = app.params?.video && porId(app.params.video);
  if (pedido) { delete app.params.video; setTimeout(() => abrir(app, pedido), 0); }
  const corpo = h('div', { class: 'pilha vids' });
  const monta = ilustra => corpo.replaceChildren(...GRUPOS.map(([tipo, nome, frase]) => {
    const vs = lista.filter(v => v.tipo === tipo);
    return h('section', { class: 'folha pilha vids-grupo', 'aria-labelledby': 'vids-' + tipo, 'data-grupo': tipo },
      h('div', null, h('h2', { id: 'vids-' + tipo }, nome), h('p', { class: 'mudo peq' }, frase)),
      vs.length ? h('ul', { class: 'vids-lista' }, vs.map(v => cartao(app, v, ilustra))) : h('p', { class: 'mudo' }, 'Em breve.'),
      tipo === 'aula' && vs.length > 0 && h('p', { class: 'mudo peq vids-nota' }, AVISO_AULA));
  }));
  monta(ilustraCache);
  if (!ilustraCache) import('./navegacao.js').then(m => { ilustraCache = m.ilustra; if (corpo.isConnected || !corpo.parentNode) monta(ilustraCache); }).catch(() => {});
  return [h('div', { class: 'cab' }, h('h1', null, t)),
    resumoTela({ rotulo: 'Vídeos vistos', valor: `${vistos} de ${lista.length}`, frase: 'Narrados pela voz do seu aparelho, com legendas. Funcionam sem internet.',
      acoes: apr ? [[foiVisto(apr.id) ? 'Ver a apresentação de novo' : 'Ver a apresentação', () => abrir(app, apr), 'pri']] : [] }),
    corpo];
}
export const TELAS = { videos: ['Vídeos e aulas', tela] };
