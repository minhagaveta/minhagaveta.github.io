import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import * as I from '../js/ir-calc.js';
import { emptyState, normalizeState } from '../js/state.js';
const file = n => new Uint8Array(readFileSync(new URL('../exemplos/' + n, import.meta.url))), bytes = s => new TextEncoder().encode(s);
let n = 0; const op = (date, side, ticker, qty, preco, extra = {}) => ({ id: 't' + ++n, date, side, ticker, qty, value: Math.round(qty * preco * 100), fees: 0, inst: 'X', ...extra });
const ap = (trades, events = [], ir = {}) => I.apura(I.normaliza({ trades, events, ir }));
const mes = (r, ym) => r.meses.find(m => m.ym === ym);

test('normaliza: vazio, inválidos e fracionário', () => {
  const e = I.normaliza({}); assert.deepEqual(e.trades, []); assert.deepEqual(e.events, []); assert.deepEqual(e.ir.prej, { comum: 0, day: 0, fii: 0 }); assert.deepEqual(e.ir.paid, []);
  const x = I.normaliza({ trades: [{ date: '2026-01-02', side: 'V', ticker: 'petr4f', qty: 10, value: 1000 }, { date: 'x', ticker: 'PETR4', qty: 1, value: 1 }, { date: '2026-01-02', ticker: 'PETRA250', qty: 1, value: 1 }, { date: '2026-01-02', ticker: 'VALE3', qty: 1.5, value: 1 }],
    ir: { cls: { bova11: 'etf', X: 'nada' }, paid: ['2026-01', '2026-13', 5], prej: { comum: -5, day: 100 } }, events: [{ date: '2026-01-01', ticker: 'PETR4', kind: '?', from: 1, to: 2 }] });
  assert.equal(x.trades.length, 1); assert.equal(x.trades[0].ticker, 'PETR4'); assert.equal(x.trades[0].side, 'V'); assert.ok(x.trades[0].id);
  assert.deepEqual(x.ir.cls, { BOVA11: 'etf' }); assert.deepEqual(x.ir.paid, ['2026-01']); assert.deepEqual(x.ir.prej, { comum: 0, day: 100, fii: 0 }); assert.equal(x.events[0].kind, 'desdobramento');
  assert.ok(Array.isArray(emptyState().trades)); assert.equal(normalizeState({ trades: [op('2026-01-02', 'C', 'VALE3', 1, 10)] }).trades.length, 1);
});
test('classe pelo final do código, com escolha da pessoa', () => {
  assert.equal(I.classeDe('PETR4'), 'acao'); assert.equal(I.classeDe('AAPL34'), 'bdr'); assert.equal(I.classeDe('MXRF11'), 'fii'); assert.equal(I.classeDe('BOVA11'), 'etf'); assert.equal(I.classeDe('TAEE11'), 'unit');
  assert.equal(I.classeDe('MXRF11', { MXRF11: 'etf' }), 'etf'); assert.ok(I.ambiguo('XPML11')); assert.ok(!I.ambiguo('PETR4'));
});
test('preço médio ponderado com custos nas compras e nas vendas', () => {
  const r = ap([op('2026-01-05', 'C', 'EXEM3', 100, 10, { fees: 100 }), op('2026-01-06', 'C', 'EXEM3', 100, 12, { fees: 100 })]);
  assert.equal(r.pos[0].qty, 200); assert.equal(Math.round(r.pos[0].cost), 220200);
  const v = ap([op('2026-01-05', 'C', 'EXEM3', 100, 10, { fees: 100 }), op('2026-02-05', 'V', 'EXEM3', 100, 12, { fees: 100 })]);
  assert.equal(mes(v, '2026-02').lucroIsento, 120000 - 100 - 100100);
});
test('lucro com vendas de ações até R$ 20 mil é isento; acima paga 15% menos o dedo-duro', () => {
  const ab = ap([op('2026-01-05', 'C', 'EXEM3', 1000, 10), op('2026-02-10', 'V', 'EXEM3', 1000, 20)]), m = mes(ab, '2026-02');
  assert.equal(m.isento, true); assert.equal(m.lucroIsento, 1000000); assert.equal(m.darf, 0); assert.equal(m.irrf.comum, 0); // 0,005% de 20 mil = R$ 1,00: não é retido
  const ac = ap([op('2026-01-05', 'C', 'EXEM3', 1000, 10), op('2026-02-10', 'V', 'EXEM3', 1000, 30)]), x = mes(ac, '2026-02');
  assert.equal(x.isento, false); assert.equal(x.base.comum, 2000000); assert.equal(x.irDevido, 300000); assert.equal(x.irrf.comum, 150); assert.equal(x.darf, 299850); assert.equal(x.venc, '2026-03-31');
  const etf = ap([op('2026-01-05', 'C', 'BOVA11', 100, 100), op('2026-02-10', 'V', 'BOVA11', 100, 110)]); // ETF não tem isenção
  assert.equal(mes(etf, '2026-02').irDevido, 15000); assert.equal(mes(etf, '2026-02').darf, 15000);
});
test('prejuízo compensa o lucro do mês seguinte do mesmo grupo e não some em mês isento', () => {
  const r = ap([op('2026-01-05', 'C', 'EXEM3', 1000, 30), op('2026-01-05', 'C', 'MODL4', 1000, 10), op('2026-02-10', 'V', 'EXEM3', 1000, 25), op('2026-03-10', 'V', 'MODL4', 1000, 22)]);
  const f = mes(r, '2026-02'), m = mes(r, '2026-03');
  assert.equal(f.res.comum, -500000); assert.equal(f.prej.comum, 500000);
  assert.equal(m.comp.comum, 500000); assert.equal(m.base.comum, 700000); assert.equal(m.irDevido, 105000); assert.equal(m.prej.comum, 0);
  const pequeno = ap([op('2026-01-05', 'C', 'EXEM3', 100, 30), op('2026-02-10', 'V', 'EXEM3', 100, 20)]); // vendas de R$ 2 mil com prejuízo
  assert.equal(mes(pequeno, '2026-02').prej.comum, 100000);
  const anterior = ap([op('2026-01-05', 'C', 'EXEM3', 1000, 10), op('2026-02-10', 'V', 'EXEM3', 1000, 30)], [], { prej: { comum: 500000 } });
  assert.equal(mes(anterior, '2026-02').comp.comum, 500000); assert.equal(mes(anterior, '2026-02').base.comum, 1500000);
});
test('day trade: mesma ação, mesmo dia e corretora; o resto vai para a posição', () => {
  const r = ap([op('2026-06-09', 'C', 'EXEM3', 300, 25), op('2026-06-09', 'V', 'EXEM3', 200, 25.5)]), m = mes(r, '2026-06');
  assert.equal(m.res.day, 10000); assert.equal(m.irGrupo.day, 2000); assert.equal(m.irrf.day, 100); assert.equal(m.darf, 1900); assert.equal(m.res.comum, 0);
  assert.equal(r.pos[0].qty, 100); assert.equal(Math.round(r.pos[0].cost), 250000);
  const perda = ap([op('2026-06-09', 'C', 'EXEM3', 100, 25), op('2026-06-09', 'V', 'EXEM3', 100, 24), op('2026-07-01', 'C', 'EXEM3', 100, 10), op('2026-07-20', 'V', 'EXEM3', 100, 30)]);
  assert.equal(mes(perda, '2026-06').prej.day, 10000); assert.equal(mes(perda, '2026-07').comp.comum, 0); // day trade não compensa operação comum
  const outra = ap([op('2026-06-09', 'C', 'EXEM3', 100, 25, { inst: 'A' }), op('2026-06-09', 'V', 'EXEM3', 100, 26, { inst: 'B' })]); // corretoras diferentes: não é day trade
  assert.equal(mes(outra, '2026-06').res.day, 0); assert.equal(mes(outra, '2026-06').lucroIsento, 10000);
});
test('fundo imobiliário: 20%, sem isenção e com prejuízo separado', () => {
  const r = ap([op('2026-01-12', 'C', 'FUND11', 1000, 10), op('2026-02-12', 'V', 'FUND11', 500, 9), op('2026-03-12', 'V', 'FUND11', 500, 13)]);
  assert.equal(mes(r, '2026-02').prej.fii, 50000); assert.equal(mes(r, '2026-02').prej.comum, 0);
  const m = mes(r, '2026-03'); assert.equal(m.comp.fii, 50000); assert.equal(m.base.fii, 100000); assert.equal(m.irDevido, 20000); assert.equal(m.darf, 20000);
  const etf = ap([op('2026-01-12', 'C', 'FUND11', 100, 10), op('2026-02-12', 'V', 'FUND11', 100, 20)], [], { cls: { FUND11: 'etf' } });
  assert.equal(mes(etf, '2026-02').irGrupo.comum, 15000);
});
test('desdobramento, grupamento e bonificação mudam a quantidade, não o custo', () => {
  const base = [op('2026-01-05', 'C', 'EXEM3', 100, 30)];
  let r = ap(base, [{ date: '2026-02-01', ticker: 'EXEM3', kind: 'desdobramento', from: 1, to: 2 }]); assert.equal(r.pos[0].qty, 200); assert.equal(r.pos[0].cost, 300000);
  r = ap([...base, op('2026-03-01', 'V', 'EXEM3', 200, 16)], [{ date: '2026-02-01', ticker: 'EXEM3', kind: 'desdobramento', from: 1, to: 2 }]); assert.equal(mes(r, '2026-03').lucroIsento, 20000);
  r = ap(base, [{ date: '2026-02-01', ticker: 'EXEM3', kind: 'grupamento', from: 10, to: 1 }]); assert.equal(r.pos[0].qty, 10); assert.equal(r.pos[0].cost, 300000);
  r = ap(base, [{ date: '2026-02-01', ticker: 'EXEM3', kind: 'bonificacao', from: 10, to: 1, unitCost: 500 }]); assert.equal(r.pos[0].qty, 110); assert.equal(r.pos[0].cost, 305000);
  assert.equal(I.posicaoEm(I.normaliza({ trades: base, events: [{ date: '2027-02-01', ticker: 'EXEM3', kind: 'desdobramento', from: 1, to: 2 }] }), '2026-12-31')[0].qty, 100);
});
test('imposto abaixo de R$ 10 acumula até passar de R$ 10', () => {
  const r = ap([op('2026-01-12', 'C', 'FUND11', 200, 10), op('2026-07-14', 'V', 'FUND11', 100, 10.3), op('2026-09-22', 'V', 'FUND11', 100, 10.3)]);
  const j = mes(r, '2026-07'), s = mes(r, '2026-09');
  assert.equal(j.irDevido, 600); assert.equal(j.darf, 0); assert.equal(j.carryOut, 600);
  assert.equal(s.carryIn, 600); assert.equal(s.darf, 1200); assert.equal(s.carryOut, 0); assert.equal(s.venc, '2026-10-30');
});
test('dedo-duro que sobra passa para os meses seguintes do ano e não para o outro ano', () => {
  const r = ap([op('2026-01-05', 'C', 'MODL4', 2000, 25), op('2026-03-18', 'V', 'MODL4', 1000, 23), op('2026-05-10', 'V', 'MODL4', 1000, 25), op('2026-11-05', 'C', 'BOVA11', 1000, 100), op('2026-12-10', 'V', 'BOVA11', 1000, 99), op('2027-01-10', 'C', 'BOVA11', 1, 1)]);
  assert.equal(mes(r, '2026-03').irrf.saldo, 115); assert.equal(mes(r, '2026-05').irrf.usado, 0); // sem imposto no mês, o saldo segue
  assert.equal(I.resumoAno(r, '2026').irrfSobra, 115 + 125 + 495); assert.equal(mes(r, '2027-01').irrf.saldo, 0);
});
test('vencimento: último dia útil do mês seguinte', () => {
  assert.equal(I.vencimento('2026-01'), '2026-02-27'); // 28/02 é sábado
  assert.equal(I.vencimento('2026-04'), '2026-05-29'); // 31/05 é domingo
  assert.equal(I.vencimento('2026-11'), '2026-12-31');
  assert.equal(I.vencimento('2026-12'), '2027-01-29'); // dezembro vence em janeiro do ano seguinte; 31/01/2027 é domingo
  assert.equal(I.vencimento('2025-12'), '2026-01-30');
  assert.ok(I.feriadoFixo('2026-11-20')); assert.ok(!I.feriadoFixo('2023-11-20')); assert.ok(I.feriadoFixo('2026-04-21'));
});
test('rateio de custos fecha o total', () => { assert.deepEqual(I.rateia([100, 100, 100], 100), [34, 33, 33]); assert.deepEqual(I.rateia([300, 100], 1000), [750, 250]); assert.deepEqual(I.rateia([1, 2], 0), [0, 0]); });
test('planilha de Negociação da B3: colunas, fracionário, opções e termo ignorados, sem duplicar', async () => {
  const r = await I.lerArquivo(file('negociacao-b3-exemplo.csv'));
  assert.equal(r.trades.length, 14); assert.deepEqual(r.ign, { opcoes: 1, termo: 1, outros: 0 }); assert.equal(r.bad, 0);
  assert.equal(r.trades.filter(t => t.ticker === 'EXEM3' && t.date === '2026-01-05').length, 2); assert.equal(r.trades[0].inst, 'CORRETORA EXEMPLO S.A.');
  const marcadas = I.marcaRepetidas(r.trades, r.trades); assert.ok(marcadas.every(t => t.dup)); assert.equal(I.marcaRepetidas(r.trades.slice(0, 1), [r.trades[0], r.trades[0]]).filter(t => t.dup).length, 1);
  const a = I.apura(I.normaliza({ trades: r.trades }));
  assert.equal(mes(a, '2026-05').darf, 39775); assert.equal(mes(a, '2026-06').darf, 1900); assert.equal(mes(a, '2026-09').darf, 1200); assert.equal(mes(a, '2026-03').prej.comum, 200000);
  const tolerante = I.lerNegociacao([['Extrato'], [], ['data do negocio', 'tipo de movimentacao', 'codigo de negociacao', 'quantidade', 'preco'], ['02/01/2026', 'C', 'VALE3', '1.000', '60,00']]);
  assert.equal(tolerante.trades[0].qty, 1000); assert.equal(tolerante.trades[0].value, 6000000);
  await assert.rejects(I.lerArquivo(bytes('a;b\n1;2')), /colunas/); await assert.rejects(I.lerArquivo(bytes('%PDF-1')), /PDF/);
});
test('texto de Bens e Direitos', () => {
  const p = { ticker: 'PETR4', qty: 100, cost: 300000, inst: 'Corretora X' };
  assert.equal(I.discriminacao(p).replace(/\s/g, ' '), '100 ações PETR4, preço médio R$ 30,00, custo total R$ 3.000,00, custódia na corretora Corretora X.');
  assert.match(I.discriminacao({ ...p, ticker: 'MXRF11' }), /cotas do fundo imobiliário MXRF11/);
});
