import test from 'node:test'; import assert from 'node:assert/strict';
import * as C from '../js/nota-calc.js';
import { normalizeState, emptyState } from '../js/state.js';

const HJ = '2027-03-15';
let n = 0;
const tx = (date, amount, cat) => ({ id: 't' + (++n), date, desc: 'x', amount, cat, account: 'Conta' });
/** Três meses fechados (dez, jan, fev) com a mesma entrada e saída. */
const meses = (entra, sai, ms = ['2026-12', '2027-01', '2027-02']) => ms.flatMap(m => [tx(m + '-05', entra, '_receita'), tx(m + '-10', -sai, 'moradia')]);
const est = (o = {}) => normalizeState({ ...emptyState(), ...o });
const P = (c, id) => c.pilares.find(p => p.id === id);
const perto = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} ≈ ${b}`);

test('estado: chave nota vazia, lixo sai, histórico limitado', () => {
  assert.deepEqual(emptyState().nota, { hist: {} });
  assert.deepEqual(C.normaliza(null).nota, { hist: {} });
  const x = C.normaliza({ nota: { hist: { '2027-01': 55, '2027-13': 40, 'abc': 3, '2027-02': 101, '2027-03': -1, '2027-04': 7.5, '2026-12': 60 } } }).nota;
  assert.deepEqual(x.hist, { '2026-12': 60, '2027-01': 55 });
  const s = est({ nota: { hist: { '2027-01': 55 } } });
  assert.deepEqual(s.nota.hist, { '2027-01': 55 }, 'sobrevive ao normalizar o estado');
  const big = { nota: { hist: {} } };
  for (let i = 0; i < 50; i++) C.registra(big, `${2020 + Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, '0')}`, 50);
  assert.equal(Object.keys(big.nota.hist).length, C.MAX_HIST);
  assert.equal(Object.keys(big.nota.hist)[0], '2021-03', 'fica com os mais novos');
});

test('registra: só grava quando muda e valida', () => {
  const s = {};
  assert.equal(C.registra(s, '2027-03', 70), true);
  assert.equal(C.registra(s, '2027-03', 70), false);
  assert.equal(C.registra(s, '2027-03', 72), true);
  assert.equal(C.registra(s, '2027-3', 72), false);
  assert.equal(C.registra(s, '2027-04', 120), false);
  assert.equal(C.notaDoMes(s, '2027-03'), 72);
  assert.equal(C.notaDoMes(s, '2027-02'), null);
});

test('sem dados: nota null, todos os pilares "sem dados" e com ação', () => {
  const c = C.calcula(est(), HJ);
  assert.equal(c.nota, null); assert.equal(c.comDados, 0);
  assert.equal(c.pilares.length, 6);
  for (const p of c.pilares) { assert.equal(p.temDados, false, p.id); assert.ok(p.porque && p.acao?.[0], p.id); }
  assert.equal(C.notaResumo(est(), HJ), null);
  assert.equal(C.calcula({}, HJ).nota, null, 'estado cru não quebra');
});

test('quem começou agora: só um pilar com dados não gera nota (e não pune)', () => {
  // Só lançamentos do mês corrente: nenhum mês fechado. Planejamento conta (há lançamentos); o resto sem dados.
  const c = C.calcula(est({ tx: [tx('2027-03-02', 500000, '_receita'), tx('2027-03-03', -100000, 'lazer')] }), HJ);
  assert.equal(P(c, 'gasto').temDados, false);
  assert.equal(P(c, 'plano').temDados, true);
  assert.equal(c.nota, null);
});

test('pilar gasto: sobra boa, sobra pequena e mês no vermelho', () => {
  let p = P(C.calcula(est({ tx: meses(500000, 400000) }), HJ), 'gasto');
  assert.equal(p.temDados, true); perto(p.f, 1); perto(p.dados.taxa, 0.2); assert.equal(p.dados.meses, 3);
  p = P(C.calcula(est({ tx: meses(500000, 475000) }), HJ), 'gasto'); perto(p.f, 0.8); // 5% de sobra: 0,6 + 0,4 × 0,5
  p = P(C.calcula(est({ tx: meses(500000, 550000) }), HJ), 'gasto'); perto(p.f, 0.3); // −10%: 0,6 − 0,3
  assert.match(p.porque, /a mais do que entrou/);
  p = P(C.calcula(est({ tx: meses(500000, 700000) }), HJ), 'gasto'); perto(p.f, 0); // −40%: zero, nunca negativo
  // Investir não é gasto.
  p = P(C.calcula(est({ tx: [...meses(500000, 300000), tx('2027-02-20', -150000, '_invest')] }), HJ), 'gasto'); perto(p.dados.taxa, 0.4);
  // Só os 3 últimos meses fechados; o mês corrente fica de fora.
  p = P(C.calcula(est({ tx: [...meses(500000, 900000, ['2026-10']), ...meses(500000, 400000), tx('2027-03-10', -999999, 'lazer')] }), HJ), 'gasto'); perto(p.f, 1);
});

test('pilar reserva: meses cobertos contra a meta do perfil', () => {
  const goals = m => ({ reserve: { manual: 200000, source: 'cofrinho', deposits: [{ id: 'd1', date: '2027-01-10', value: m }] } });
  let p = P(C.calcula(est({ goals: goals(300000) }), HJ), 'reserva');
  assert.equal(p.temDados, true); perto(p.f, 0.5); assert.equal(p.dados.meta, 3); // 1,5 de 3 meses
  p = P(C.calcula(est({ goals: goals(900000) }), HJ), 'reserva'); perto(p.f, 1);
  // Renda instável (perfil renda ≤ 1): meta de 6 meses.
  p = P(C.calcula(est({ goals: goals(900000), profile: { answers: { renda: 1 } } }), HJ), 'reserva'); perto(p.f, 0.75);
  // Sem gasto essencial conhecido: sem dados.
  p = P(C.calcula(est(), HJ), 'reserva'); assert.equal(p.temDados, false); assert.equal(p.acao[0], 'metas');
});

test('pilar dívidas: comprometimento da renda e dívida cara', () => {
  const base = meses(500000, 300000), d = (min, rate) => ({ debts: [{ id: 'a', name: 'Cartão', balance: 300000, rate, min }] });
  let p = P(C.calcula(est({ tx: base }), HJ), 'dividas');
  assert.equal(p.temDados, true); perto(p.f, 1); assert.match(p.porque, /Nenhuma dívida/);
  p = P(C.calcula(est({ tx: base, tools: d(50000, 200) }), HJ), 'dividas'); perto(p.f, 1); perto(p.dados.peso, 0.1);
  p = P(C.calcula(est({ tx: base, tools: d(50000, 1200) }), HJ), 'dividas'); perto(p.f, 0.7); assert.equal(p.dados.caras, 1);
  assert.deepEqual(p.acao, ['ferramentas', 'Ver qual dívida pagar primeiro', { ferramenta: 'dividas' }]);
  p = P(C.calcula(est({ tx: base, tools: d(200000, 100) }), HJ), 'dividas'); perto(p.f, 0.25); // 40%: entre 30% e 50%
  p = P(C.calcula(est({ tx: base, tools: d(300000, 100) }), HJ), 'dividas'); perto(p.f, 0);
  // Parcelas digitadas à mão entram no mês.
  p = P(C.calcula(est({ tx: base, installments: [{ id: 'i', desc: 'TV', card: 'Nu', value: 100000, n: 10, first: '2027-01' }] }), HJ), 'dividas');
  perto(p.dados.peso, 0.2); perto(p.f, 1 - 0.5 * (0.05 / 0.15));
  // Dívida quitada não conta.
  p = P(C.calcula(est({ tx: base, tools: { debts: [{ id: 'q', name: 'Velha', balance: 0, rate: 900, min: 0, quitada: '2026-11-01' }] } }), HJ), 'dividas'); perto(p.f, 1);
  // Sem renda conhecida: sem dados; com renda do plano, conta.
  p = P(C.calcula(est({ tools: d(50000, 200) }), HJ), 'dividas'); assert.equal(p.temDados, false);
  p = P(C.calcula(est({ tools: d(50000, 200), plan: { income: 500000 } }), HJ), 'dividas'); assert.equal(p.temDados, true); perto(p.f, 1);
});

test('pilar contas: só conta depois do primeiro mês marcado; vencida e não marcada pesa', () => {
  const b = (o) => ({ id: 'b' + (++n), name: 'Luz', amount: 15000, kind: 'mensal', day: 10, paid: [], ...o });
  let c = C.contasEmDia(est({ bills: [b({ paid: ['2027-01', '2027-02'] })] }), HJ);
  assert.equal(c.total, 3); assert.equal(c.pagas.length, 2); assert.deepEqual(c.nomes, ['Luz']); // março venceu dia 10 e não foi marcada
  let p = P(C.calcula(est({ bills: [b({ paid: ['2027-01', '2027-02'] })] }), HJ), 'contas'); perto(p.f, 2 / 3);
  assert.match(p.porque, /"Luz" venceu/);
  p = P(C.calcula(est({ bills: [b({ paid: ['2027-01', '2027-02', '2027-03'] })] }), HJ), 'contas'); perto(p.f, 1);
  // Cadastrada hoje, vence no fim do mês: nada para contar.
  p = P(C.calcula(est({ bills: [b({ day: 28 })] }), HJ), 'contas'); assert.equal(p.temDados, false);
  // Mês antigo sem marca, depois de já ter marcado: atrasada.
  c = C.contasEmDia(est({ bills: [b({ day: 28, paid: ['2026-12', '2027-02'] })] }), HJ); assert.equal(c.total, 3); assert.equal(c.pagas.length, 2);
  // Conta única: vencida sem marca conta; futura não.
  c = C.contasEmDia(est({ bills: [{ id: 'u1', name: 'IPTU', amount: 1, kind: 'unica', date: '2027-02-20', paid: [] }, { id: 'u2', name: 'Seguro', amount: 1, kind: 'unica', date: '2027-04-01', paid: [] }] }), HJ);
  assert.equal(c.total, 1); assert.equal(c.atrasadas[0].nome, 'IPTU');
});

test('pilar planejamento e patrimônio', () => {
  let p = P(C.calcula(est({ tx: meses(500000, 400000) }), HJ), 'plano');
  assert.equal(p.temDados, true); perto(p.f, 0); assert.equal(p.acao[0], 'plano');
  p = P(C.calcula(est({ tx: meses(500000, 400000), plan: { method: 'kakebo' }, fech: { vistos: ['2027-02'] }, goals: { list: [{ id: 'm', name: 'Viagem', target: 100000 }] } }), HJ), 'plano');
  perto(p.f, 0.75); assert.equal(p.acao[0], 'anuais');
  // Patrimônio: precisa de 2 fotos; compara com a de 3 meses antes.
  const sn = (ym, invest) => ({ ym, invest, caixa: 0, bens: 0, dividas: 0 });
  assert.equal(P(C.calcula(est({ snapshots: [sn('2027-03', 100000)] }), HJ), 'patrimonio').temDados, false);
  p = P(C.calcula(est({ snapshots: [sn('2026-12', 1000000), sn('2027-02', 500000), sn('2027-03', 1100000)] }), HJ), 'patrimonio');
  perto(p.f, 1); assert.equal(p.dados.de, '2026-12');
  p = P(C.calcula(est({ snapshots: [sn('2027-02', 1000000), sn('2027-03', 900000)] }), HJ), 'patrimonio'); perto(p.f, 0.25); // −10%
  p = P(C.calcula(est({ snapshots: [sn('2027-02', 1000000), sn('2027-03', 1000000)] }), HJ), 'patrimonio'); perto(p.f, 0.7);
});

test('nota final: pesos só dos pilares com dados, de 0 a 100, e a ação que mais ajuda', () => {
  // gasto 1 (25), reserva 0,5 (20), dívidas 1 (20), plano 0,25 (10: só a reserva conta como meta). Contas e patrimônio sem dados.
  const s = est({ tx: meses(500000, 400000), goals: { reserve: { manual: 200000, source: 'cofrinho', deposits: [{ id: 'd', date: '2027-01-10', value: 300000 }] } } });
  const c = C.calcula(s, HJ);
  assert.equal(c.comDados, 4); assert.equal(c.vale, 75);
  assert.equal(c.nota, Math.round((25 + 10 + 20 + 2.5) / 75 * 100)); // 77
  assert.equal(c.faixa, 'Boa');
  assert.equal(c.melhorar.id, 'reserva', 'reserva deixa 10 pontos na mesa; planejamento, 7,5');
  assert.equal(P(c, 'reserva').pontos, 10);
  const r = C.notaResumo(s, HJ);
  assert.equal(r.nota, 77); assert.equal(r.dif, null); assert.match(r.texto, /^Nota de saúde financeira: 77 de 100 \(boa\)\.$/);
  s.nota.hist['2027-02'] = 74;
  assert.match(C.notaResumo(s, HJ).texto, /3 pontos a mais que em fevereiro/);
  s.nota.hist['2027-02'] = 78;
  assert.match(C.notaResumo(s, HJ).texto, /1 ponto a menos que em fevereiro/);
});

test('faixas e evolução', () => {
  assert.equal(C.faixa(100), 'Muito boa'); assert.equal(C.faixa(80), 'Muito boa'); assert.equal(C.faixa(79), 'Boa');
  assert.equal(C.faixa(40), 'No caminho'); assert.equal(C.faixa(39), 'Começando a arrumar'); assert.equal(C.faixa(0), 'Começando a arrumar');
  assert.deepEqual(C.evolucao({ nota: { hist: { '2027-02': 60, '2027-01': 50 } } }), [{ ym: '2027-01', nota: 50 }, { ym: '2027-02', nota: 60 }]);
  assert.deepEqual(C.evolucao({}), []);
});

test('pesos somam 100 e não há recomendação de investimento nos textos', () => {
  assert.equal(Object.values(C.REGRAS.pesos).reduce((a, b) => a + b, 0), 100);
  const s = est({ tx: meses(500000, 400000), tools: { debts: [{ id: 'a', name: 'Cartão', balance: 1, rate: 1500, min: 1 }] }, snapshots: [{ ym: '2027-02', invest: 1, caixa: 0, bens: 0, dividas: 0 }, { ym: '2027-03', invest: 2, caixa: 0, bens: 0, dividas: 0 }] });
  const txt = C.calcula(s, HJ).pilares.map(p => p.porque + ' ' + (p.resumo || '') + ' ' + p.acao[1]).join(' ');
  assert.doesNotMatch(txt, /invista em|compre|ações de|tesouro|cdb|culpa/i);
});
