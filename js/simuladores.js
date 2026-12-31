// Tela "Simuladores": as contas de "e se?" numa tela só, com o cálculo escolhido no topo.
// Modos: Renda fixa (taxas, comparador, sobe e desce do preço, "Ganhei do CDI?", vencimentos), Imóvel e compras
// (SAC x Price, alugar ou comprar, consórcio, carro x aplicativo, horas de trabalho) e Independência financeira.
// Cada modo é a tela antiga desenhada aqui direto (js/rendafixa.js, js/imovel.js e js/patrimonio.js), sem o título dela.
import { h } from './ui.js';
import { seletorModos, modoAtual, embutir } from './fusao.js';
import { atualizarTaxas } from './taxas.js';
import { TELAS as RF } from './rendafixa.js';
import { TELAS as IM } from './imovel.js';
import { TELAS as PT } from './patrimonio.js';

const TELA = 'simuladores';
export const MODOS = [['rendafixa', 'Renda fixa'], ['imovel', 'Imóvel e compras'], ['independencia', 'Independência']];
/** Rota antiga -> modo desta tela. Dentro da tela, um app.ir para a rota antiga troca só o modo. */
export const ROTAS = { rendafixa: 'rendafixa', imovel: 'imovel', independencia: 'independencia' };
const FN = { rendafixa: RF.rendafixa[1], imovel: IM.imovel[1], independencia: PT.independencia[1] };

/** O app visto pela tela embutida: ir para a rota antiga fica nesta tela; trocar os parâmetros mantém o modo. */
function local(app, modo) {
  return new Proxy(app, {
    get(t, k) {
      if (k === 'ir') return (dest, p = {}) => ROTAS[dest] ? app.ir(TELA, { ...p, modo: ROTAS[dest] }) : app.ir(dest, p);
      return Reflect.get(t, k, t);
    },
    set(t, k, v) { if (k === 'params' && v && typeof v === 'object' && !('modo' in v)) v = { ...v, modo }; return Reflect.set(t, k, v, t); },
  });
}

function tela(app, t) {
  const modo = modoAtual(app, MODOS, 'rendafixa');
  // As taxas do Banco Central chegam uma vez por dia: quando chegarem, a conta aberta é refeita (a tela antiga só refaz na rota dela).
  if (modo !== 'independencia') atualizarTaxas().then(ok => { if (ok && location.hash === '#' + TELA && !document.querySelector('dialog[open]')) app.tela(); }).catch(() => {});
  return [h('div', { class: 'cab' }, h('h1', null, t)),
    seletorModos(app, TELA, MODOS, modo, 'Escolha o cálculo'),
    h('div', { class: 'pilha sim-corpo', id: 'sim-painel', 'data-modo': modo }, embutir(local(app, modo), FN[modo]))];
}

export const TELAS = { [TELA]: ['Simuladores', tela] };
export const FERR = [[TELA, 'Simuladores', 'Renda fixa e comparador, imóvel e grandes compras e independência financeira, com o cálculo escolhido no topo.']];
export function avisos() { return []; }
export function blocoVisao() { return null; }
