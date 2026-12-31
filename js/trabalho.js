// Tela "Trabalho e renda": CLT e holerite, Se eu perder o emprego e Autônomo e MEI numa tela só.
// O perfil de funções (js/funcoes-calc.js) escolhe o modo inicial e quais modos aparecem: carteira assinada mostra CLT e
// "Se eu perder o emprego"; autônomo mostra Autônomo e MEI. Quem ainda não escolheu (ou pediu todas) vê os três.
// Cada modo é a tela antiga desenhada aqui direto (js/clt.js, js/pouso.js e js/autonomo.js), sem o título dela.
import { h } from './ui.js';
import { seletorModos, embutir } from './fusao.js';
import { aparece } from './funcoes-calc.js';
import { TELAS as CLT } from './clt.js';
import { TELAS as POUSO } from './pouso.js';
import { TELAS as AUTONOMO } from './autonomo.js';

const TELA = 'trabalho';
export const MODOS = [['clt', 'CLT e holerite'], ['pouso', 'Se eu perder o emprego'], ['autonomo', 'Autônomo e MEI']];
/** Rota antiga -> modo desta tela. Dentro da tela, um app.ir para a rota antiga troca só o modo. */
export const ROTAS = { clt: 'clt', pouso: 'pouso', autonomo: 'autonomo' };
const FN = { clt: CLT.clt[1], pouso: POUSO.pouso[1], autonomo: AUTONOMO.autonomo[1] };
const FUNCAO = { clt: 'clt', pouso: 'clt', autonomo: 'autonomo' };

function local(app, modo) {
  return new Proxy(app, {
    get(t, k) {
      if (k === 'ir') return (dest, p = {}) => ROTAS[dest] ? app.ir(TELA, { ...p, modo: ROTAS[dest] }) : app.ir(dest, p);
      return Reflect.get(t, k, t);
    },
    set(t, k, v) { if (k === 'params' && v && typeof v === 'object' && !('modo' in v)) v = { ...v, modo }; return Reflect.set(t, k, v, t); },
  });
}

/** Modos que aparecem pelo perfil (se nenhum aparecer, todos aparecem). O modo pedido sempre aparece. */
export function modosDe(state, pedido = '') {
  const l = MODOS.filter(([k]) => aparece(state, FUNCAO[k]));
  const base = l.length ? l : MODOS;
  return MODOS.filter(m => base.includes(m) || m[0] === pedido);
}

function tela(app, t) {
  const p = app.params || {}, pedido = MODOS.some(([k]) => k === p.modo) ? p.modo : '', modos = modosDe(app.state, pedido);
  const modo = pedido || modos[0][0];
  return [h('div', { class: 'cab' }, h('h1', null, t)),
    seletorModos(app, TELA, modos, modo, 'Escolha o tipo de trabalho'),
    h('div', { class: 'pilha trab-corpo', id: 'trab-painel', 'data-modo': modo }, embutir(local(app, modo), FN[modo]))];
}

export const TELAS = { [TELA]: ['Trabalho e renda', tela] };
export const FERR = [[TELA, 'Trabalho e renda', 'Salário líquido, férias, 13º, rescisão e holerite, quanto tempo aguenta sem salário e o salário seguro, o DAS do MEI e o carnê-leão.']];
export function avisos() { return []; }
export function blocoVisao() { return null; }
