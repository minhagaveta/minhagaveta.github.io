import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import * as V from '../js/proventos-calc.js';
import { emptyState, normalizeState } from '../js/state.js';
const file = n => new Uint8Array(readFileSync(new URL('../exemplos/' + n, import.meta.url))), bytes = s => new TextEncoder().encode(s);
const HOJE = '2026-12-29';
const d = (date, ticker, kind, value, qty = 0) => ({ id: date + ticker + kind, date, ticker, kind, value, qty });

test('normaliza: estado vazio e valores inválidos', () => {
  const e = V.normaliza({}); assert.deepEqual(e.dividends, []); assert.deepEqual(e.provImports, []); assert.equal(e.provCfg.sim.anos, 10);
  const n = V.normaliza({ dividends: [{ date: '2026-01-05', ticker: 'mxrf11', kind: 'xx', value: 100, qty: -3 }, { date: 'ontem', ticker: 'A', value: 1 }, { date: '2026-01-01', ticker: 'B', value: -5 }, null], provCfg: { fii: { mxrf11: { preco: 1000, cotas: 10.5, rend: 'x' } }, sim: { taxa: 99, anos: 0 } } });
  assert.equal(n.dividends.length, 1); assert.equal(n.dividends[0].ticker, 'MXRF11'); assert.equal(n.dividends[0].kind, 'dividendo'); assert.equal(n.dividends[0].qty, 0); assert.ok(n.dividends[0].id);
  assert.deepEqual(n.provCfg.fii.MXRF11, { preco: 1000, cotas: 10.5, rend: 0 }); assert.equal(V.normaliza({ provCfg: { fii: { A: { rend: 9.25 } } } }).provCfg.fii.A.rend, 9.25); assert.equal(n.provCfg.sim.taxa, null); assert.equal(n.provCfg.sim.anos, 10);
  assert.ok(Array.isArray(emptyState().dividends)); assert.equal(normalizeState({ dividends: [d('2026-02-01', 'PETR4', 'jcp', 500)] }).dividends.length, 1);
});

test('ticker a partir do Produto', () => {
  assert.equal(V.tickerDe('MXRF11 - MAXI RENDA FUNDO DE INVESTIMENTO IMOBILIÁRIO'), 'MXRF11');
  assert.equal(V.tickerDe('PETR4 - PETROLEO BRASILEIRO S.A. PETROBRAS'), 'PETR4');
  assert.equal(V.tickerDe('taee11'), 'TAEE11');
});

test('lê o CSV de exemplo da Movimentação: tipos, ignoradas e sem valor', async () => {
  const r = await V.lerArquivo(file('movimentacao-b3-exemplo.csv'));
  const k = r.itens.reduce((a, i) => (a[i.kind] = (a[i.kind] || 0) + 1, a), {});
  assert.deepEqual(k, { rendimento: 27, dividendo: 5, jcp: 4, amortizacao: 1 });
  assert.equal(r.semValor, 1); assert.equal(r.debito, 0);
  assert.deepEqual(r.ignoradas, { 'Transferência - Liquidação': 1, 'Transferência': 1, 'Leilão de Fração': 1, 'Atualização': 1 });
  const mx = r.itens.find(i => i.ticker === 'MXRF11' && i.date === '2026-12-15'); assert.equal(mx.value, 2700); assert.equal(mx.qty, 300);
  assert.equal(r.itens.find(i => i.kind === 'jcp').value, 850);
});

test('cabeçalho tolerante: linhas antes, sem acento, outra ordem, vírgula', async () => {
  const csv = 'Relatorio de movimentacao\nPeriodo,01/01/2026 a 31/12/2026\n\nProduto,Valor da Operacao,Data,Movimentacao,Entrada/Saida,Quantidade\n"KNRI11 - KINEA RENDA",12.5,03/02/2026,Rendimento,Credito,10\n"KNRI11 - KINEA RENDA",12.5,04/02/2026,Rendimento,Debito,10\n';
  const r = await V.lerArquivo(bytes(csv)); assert.equal(r.itens.length, 1); assert.equal(r.debito, 1); assert.deepEqual({ ...r.itens[0], inst: undefined }, { date: '2026-02-03', ticker: 'KNRI11', kind: 'rendimento', value: 1250, qty: 10, inst: undefined });
  await assert.rejects(V.lerArquivo(bytes('a;b;c\n1;2;3\n')), /Movimentação/);
  assert.equal(V.lerMovimentacao([['Data', 'Movimentação', 'Produto', 'Valor'], [46000, 'Dividendo', 'BBAS3 - BANCO DO BRASIL', 10.25]]).itens[0].value, 1025); // números do XLSX
});

test('reimportar não duplica; linhas iguais no mesmo arquivo contam por ocorrência', () => {
  const a = { date: '2026-03-01', ticker: 'X', kind: 'rendimento', value: 100 };
  const m1 = V.marcaRepetidos([], [a, a]); assert.deepEqual(m1.map(x => x.dup), [false, false]);
  const m2 = V.marcaRepetidos([a], [a, a, { ...a, value: 101 }]); assert.deepEqual(m2.map(x => x.dup), [true, false, false]);
  assert.deepEqual(V.marcaRepetidos([a, a], [a, a]).map(x => x.dup), [true, true]);
});

test('renda média dos últimos 12 meses completos, sem amortização', async () => {
  const r = await V.lerArquivo(file('movimentacao-b3-exemplo.csv')), ds = r.itens;
  // dez/2025 a nov/2026: MXRF 6x18 + 5x27 (jun-nov) = 243... conta manual abaixo
  const jan = ds.filter(x => x.kind !== 'amortizacao' && x.date >= '2025-12-01' && x.date < '2026-12-01').reduce((a, x) => a + x.value, 0);
  assert.equal(V.rendaMensalMedia(ds, HOJE), Math.round(jan / 12));
  assert.equal(V.rendaMensalMedia([], HOJE), 0);
  // histórico curto: 3 meses completos
  const curto = [d('2026-09-10', 'A', 'rendimento', 300), d('2026-10-10', 'A', 'rendimento', 300), d('2026-11-10', 'A', 'rendimento', 300), d('2026-11-10', 'A', 'amortizacao', 9999)];
  assert.equal(V.rendaMensalMedia(curto, HOJE), 300); assert.deepEqual(V.janelaMedia(curto, HOJE), { de: '2026-09', ate: '2026-11', n: 3 });
  assert.equal(V.rendaMensalMedia([d('2026-12-02', 'A', 'dividendo', 500)], HOJE), 500); // só este mês
  assert.equal(V.rendaMensalMedia(curto, new Date(2026, 11, 29)), 300); // aceita Date
});

test('por mês, por ativo, peso e total do ano', () => {
  const ds = [d('2026-12-01', 'A', 'jcp', 100), d('2026-12-02', 'A', 'dividendo', 200), d('2026-11-03', 'B', 'rendimento', 300), d('2026-11-04', 'B', 'amortizacao', 50), d('2025-12-10', 'C', 'dividendo', 999)];
  const m = V.porMes(ds, HOJE); assert.equal(m.length, 12); assert.equal(m.at(-1).ym, '2026-12'); assert.deepEqual(m.at(-1), { ym: '2026-12', renda: 300, jcp: 100, amort: 0 }); assert.equal(m.at(-2).amort, 50); assert.equal(m[0].ym, '2026-01');
  const a = V.porAtivoAno(ds, 2026); assert.deepEqual(a.find(x => x.ticker === 'A'), { ticker: 'A', isento: 200, jcp: 100, amort: 0, renda: 300 }); assert.equal(a.find(x => x.ticker === 'B').amort, 50); assert.ok(!a.find(x => x.ticker === 'C'));
  assert.equal(V.totalAno(ds, 2026), 600);
  const p = V.pesoRenda(ds, HOJE); assert.equal(p[0].ticker, 'C'); assert.equal(Math.round(p.reduce((s, x) => s + x.pct, 0)), 100); assert.ok(!p.find(x => x.ticker === 'A')); // dezembro ainda não entra
});

test('calendário provável', () => {
  const ds = []; for (let m = 1; m <= 12; m++) ds.push(d(`2026-${String(m).padStart(2, '0')}-15`, 'MXRF11', 'rendimento', 100));
  ds.push(d('2026-03-20', 'PETR4', 'dividendo', 85), d('2026-06-20', 'PETR4', 'dividendo', 85), d('2026-09-20', 'PETR4', 'dividendo', 85), d('2025-03-20', 'PETR4', 'dividendo', 85), d('2024-01-01', 'VELHO3', 'dividendo', 1));
  const c = V.calendario(ds, HOJE), mx = c.find(x => x.ticker === 'MXRF11'), pe = c.find(x => x.ticker === 'PETR4');
  assert.ok(mx.mensal); assert.equal(mx.proximo, '2027-01'); // já pagou em dezembro
  assert.ok(!pe.mensal); assert.deepEqual(pe.meses, [3, 6, 9]); assert.equal(pe.proximo, '2027-03');
  assert.ok(!c.find(x => x.ticker === 'VELHO3'));
  assert.equal(V.calendario([d('2026-06-20', 'X', 'dividendo', 1), d('2025-12-20', 'X', 'dividendo', 1)], HOJE)[0].proximo, '2026-12'); // ainda não pagou neste mês
});

test('número mágico e rendimento por cota', async () => {
  const ds = (await V.lerArquivo(file('movimentacao-b3-exemplo.csv'))).itens;
  assert.ok(Math.abs(V.rendPorCota(ds, 'MXRF11', HOJE) - 9) < 1e-9); // R$ 0,09 por cota por mês
  assert.equal(V.ultimaQtd(ds.slice().sort((a, b) => a.date < b.date ? -1 : 1), 'MXRF11'), 300);
  assert.deepEqual(V.numeroMagico({ cotas: 300, preco: 1000, rend: 9 }), { magico: 112, falta: 0, aporte: 0, rendaMes: 2700, atingiu: true });
  assert.deepEqual(V.numeroMagico({ cotas: 20, preco: 16000, rend: 110 }), { magico: 146, falta: 126, aporte: 2016000, rendaMes: 2200, atingiu: false });
  assert.equal(V.numeroMagico({ preco: 0, rend: 1 }), null);
  assert.equal(V.ativoDe([{ name: 'HGLG11 - CSHG LOG' }, { name: 'Tesouro' }], 'HGLG11').name, 'HGLG11 - CSHG LOG');
  assert.equal(V.ativoDe([{ name: 'MXRF11X' }], 'MXRF11'), undefined);
});

test('cobertura e simulador', () => {
  assert.deepEqual(V.cobertura(5000, [{ kind: 'mensal', amount: 10000 }, { kind: 'unica', amount: 99999 }, { kind: 'mensal', amount: 0 }]), { contas: 10000, pct: 50 });
  assert.equal(V.cobertura(1, []).pct, 0);
  const s = V.simulaReinvestir({ base: 100000, aporte: 0, taxa: 1, anos: 1 });
  assert.equal(s.reinveste.patrimonio, Math.round(100000 * 1.01 ** 12)); assert.equal(s.gasta.patrimonio, 100000); assert.equal(s.gasta.gasto, 12000);
  const z = V.simulaReinvestir({ base: 0, aporte: 1000, taxa: 0, anos: 2 }); assert.equal(z.reinveste.patrimonio, 24000); assert.equal(z.aportado, 24000);
});
