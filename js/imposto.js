// Tela "Imposto de renda": a declaração do IR e o IR das ações (DARF do mês) numa tela só.
// O resumo do topo junta as duas coisas: o DARF que falta pagar e o "Precisa declarar?" com o prazo.
// Modos: Declaração (js/irpf.js: declarar?, despesas, qual modelo, documentos) e Ações e DARF (js/ir.js: operações, DARF, prejuízo, informe).
// Cada modo é a tela antiga desenhada aqui direto, sem o título e sem o resumo dela (o daqui já mostra o mesmo).
import { h, brl, dia, mesNome, plural, resumoTela } from './ui.js';
import { seletorModos, embutir } from './fusao.js';
import { aparece } from './funcoes-calc.js';
import { TELAS as IR, darfPendentes } from './ir.js';
import { TELAS as IRPF, resumoDeclaracao } from './irpf.js';

const TELA = 'imposto';
export const MODOS = [['declaracao', 'Declaração'], ['acoes', 'Ações e DARF']];
/** Rota antiga -> modo desta tela. Dentro da tela, um app.ir para a rota antiga troca só o modo. */
export const ROTAS = { irpf: 'declaracao', impostos: 'acoes' };
const FN = { declaracao: IRPF.irpf[1], acoes: IR.impostos[1] };

function local(app, modo) {
  return new Proxy(app, {
    get(t, k) {
      if (k === 'ir') return (dest, p = {}) => ROTAS[dest] ? app.ir(TELA, { ...p, modo: ROTAS[dest] }) : app.ir(dest, p);
      return Reflect.get(t, k, t);
    },
    set(t, k, v) { if (k === 'params' && v && typeof v === 'object' && !('modo' in v)) v = { ...v, modo }; return Reflect.set(t, k, v, t); },
  });
}

/** Opções do resumo do topo: o DARF pendente (se houver) e o "Precisa declarar?" com o prazo. */
export function resumoImposto(app) {
  const s = app.state, D = darfPendentes(s), R = resumoDeclaracao(app);
  if (D.lista.length) {
    const p0 = D.lista[0];
    return { rotulo: 'DARF a pagar', valor: brl(p0.darf), tom: 'neg',
      frase: `${mesNome(p0.ym)}${p0.venc ? `, vence em ${dia(p0.venc)}` : ''}.${D.lista.length > 1 ? ` Ao todo, ${brl(D.total)} em ${plural(D.lista.length, 'DARF', 'DARFs')}.` : ''} Estimativa; confira. Declaração de ${R.ano}: ${R.valor.toLowerCase()}, ${R.prazo}.` };
  }
  return { ...R, frase: `${R.frase}${s.trades?.length ? ' DARF das ações: nada pendente pelas operações registradas.' : ''}` };
}

/** Modos que aparecem: Ações e DARF para quem investe ou já lançou operações; o modo pedido sempre aparece. */
function modosDe(app, pedido) {
  const s = app.state;
  return MODOS.filter(([k]) => k === pedido || k === 'declaracao' || aparece(s, 'investe') || s.trades?.length > 0);
}
/** Tira o primeiro resumo da tela embutida: o do topo já mostra o mesmo número. */
function semResumo(nos) {
  for (const n of nos) {
    const r = n?.classList?.contains('resumo-tela') ? n : n?.querySelector?.('.resumo-tela');
    if (r) { if (r === n) return nos.filter(x => x !== n); r.remove(); return nos; }
  }
  return nos;
}

function tela(app, t) {
  const p = app.params || {}, pedido = MODOS.some(([k]) => k === p.modo) ? p.modo : '', modos = modosDe(app, pedido);
  const padrao = darfPendentes(app.state).lista.length && modos.some(([k]) => k === 'acoes') ? 'acoes' : 'declaracao', modo = pedido || padrao;
  return [h('div', { class: 'cab' }, h('h1', null, t)),
    resumoTela(resumoImposto(app)),
    seletorModos(app, TELA, modos, modo, 'Partes do imposto de renda'),
    h('div', { class: 'pilha imp-corpo', id: 'imp-painel', 'data-modo': modo }, semResumo(embutir(local(app, modo), FN[modo])))];
}

export const TELAS = { [TELA]: ['Imposto de renda', tela] };
export const FERR = [[TELA, 'Imposto de renda', 'Precisa declarar?, despesas que abatem, simplificado ou completo, documentos e o DARF das ações do mês, numa tela só.']];
export function avisos() { return []; }
export function blocoVisao() { return null; }
