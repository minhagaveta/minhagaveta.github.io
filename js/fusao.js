// Ajudantes das telas fundidas: um seletor de modos no topo e o conteúdo de uma tela antiga embutido (sem o título dela).
import { h, vibra } from './ui.js';

/** Chips de modo no topo de uma tela fundida. modos: [[chave, rótulo]]. Troca pelo app.ir, mantendo os outros parâmetros. */
export function seletorModos(app, tela, modos, atual, rotulo = 'Escolha o que ver') {
  if (modos.length < 2) return null;
  return h('nav', { class: 'grupo-abas modos nao-print', 'aria-label': rotulo }, modos.map(([k, r]) => h('a', { href: '#' + tela, class: 'grupo-aba', 'aria-current': k === atual ? 'page' : null,
    onclick: e => { e.preventDefault(); if (k === atual) return; vibra(6); app.ir(tela, { modo: k }); } }, r)));
}
/** O modo escolhido: app.params.modo, se estiver na lista; senão o padrão. */
export const modoAtual = (app, modos, padrao) => { const m = app.params?.modo; return modos.some(([k]) => k === m) ? m : (padrao ?? modos[0]?.[0]); };
/**
 * Conteúdo de uma tela antiga, sem o título (.cab). Os botões que ficavam no título viram uma linha de ações.
 * fn: a função da tela antiga, (app, titulo) => nós. Erros não derrubam a tela fundida.
 */
export function embutir(app, fn, titulo = '') {
  let nos = [];
  try { nos = [fn(app, titulo)].flat(Infinity).filter(x => x != null && x !== false); } catch (e) { console.error(e); return [h('p', { class: 'nota aviso' }, 'Esta parte não abriu agora. Tente de novo.')]; }
  const out = [];
  for (const n of nos) {
    if (n?.classList?.contains('cab')) {
      const bts = [...n.querySelectorAll(':scope button, :scope > .linha > *, :scope .acoes > *')].filter((b, i, l) => l.indexOf(b) === i && !b.closest('h1'));
      if (bts.length) out.push(h('div', { class: 'linha acoes-embutidas' }, bts));
      continue;
    }
    out.push(n);
  }
  return out;
}
