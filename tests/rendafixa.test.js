import test from 'node:test'; import assert from 'node:assert/strict';
import * as C from '../js/rendafixa-calc.js';
import { portfolio, fgcCovered, FGC_LIMIT } from '../js/profile.js';

const perto = (a, b, tol = 1e-6, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} != ${b}`);

test('tabelas de IOF e IR regressivo', () => {
  assert.equal(C.IOF_TAB.length, 29); assert.equal(C.iofAliquota(1), 0.96); assert.equal(C.iofAliquota(10), 0.66); assert.equal(C.iofAliquota(29), 0.03); assert.equal(C.iofAliquota(30), 0); assert.equal(C.iofAliquota(400), 0);
  for (const [d, a] of [[1, 0.225], [180, 0.225], [181, 0.2], [360, 0.2], [361, 0.175], [720, 0.175], [721, 0.15], [3000, 0.15]]) assert.equal(C.irAliquota(d), a, String(d));
});

test('poupança: 0,5% ao mês acima de 8,5% de Selic; 70% da Selic abaixo', () => {
  assert.equal(C.poupancaMensal(13.75), 0.5); perto(C.poupancaAnual(13.75), 6.1678, 1e-3);
  perto(C.poupancaAnual(8), 5.6, 1e-9); assert.equal(C.mesesPoupanca(365), 12); assert.equal(C.mesesPoupanca(29), 0); assert.equal(C.mesesPoupanca(30), 1);
  assert.equal(C.aniversarios('2026-01-10', '2026-12-09'), 10); assert.equal(C.aniversarios('2026-01-10', '2026-12-10'), 11); assert.equal(C.aniversarios('2026-01-31', '2026-02-28'), 1);
});

test('CDB de 100% do CDI por 1 ano: bruto, IR de 17,5% e líquido', () => {
  const du = C.diasUteis(365); assert.equal(du, 252);
  const r = C.liquido({ valor: 1000000, dias: 365, fator: C.fatorCDI(100, 13.65, du) });
  assert.equal(r.bruto, 1136500); assert.equal(r.ir, Math.round(136500 * 0.175)); assert.equal(r.iof, 0); assert.equal(r.liquido, 1000000 + Math.round(136500 * 0.825));
  perto(C.equivalenteCDB(r.rendLiq, 1000000, 365, 13.65), 100, 0.05);
});

test('IOF no 10º dia leva 66% do rendimento antes do IR', () => {
  const r = C.liquido({ valor: 1000000, dias: 10, fator: 1.01 });
  assert.equal(r.iof, 6600); assert.equal(r.ir, Math.round((10000 - 6600) * 0.225)); assert.equal(r.liquido, 1000000 + 10000 - 6600 - 765);
});

test('custódia: Tesouro Selic isento até R$ 10 mil, prefixado paga sobre tudo', () => {
  const s = C.liquido({ valor: 500000, dias: 365, fator: 1.1, custodia: { taxa: 0.2, isento: C.ISENCAO_SELIC } }); assert.equal(s.custodia, 0);
  const p = C.liquido({ valor: 500000, dias: 365, fator: 1.1, custodia: { taxa: 0.2, isento: 0 } }); assert.equal(p.custodia, Math.round(0.002 * 525000));
  assert.equal(C.CUSTODIA_ABATE_IR, false); assert.equal(p.ir, Math.round(50000 * 0.175)); // a custódia NÃO sai da base do IR (Tesouro Direto)
  assert.equal(p.liquido, Math.round(550000 - 1050 - 50000 * 0.175));
});

test('Tesouro Selic, R$ 50 mil por 1 ano: custódia sobre o que passa de R$ 10 mil e IR sem abater a custódia', () => {
  const s = C.liquido({ valor: 5000000, dias: 365, fator: C.fatorPre(13.65, 252), custodia: { taxa: C.CUSTODIA, isento: C.ISENCAO_SELIC } });
  assert.equal(s.bruto, 5682500); assert.equal(s.custodia, 8683); assert.equal(s.ir, 119437); assert.equal(s.liquido, 5554380); // 86,83; 1.194,37(5); 55.543,80
  const l = C.comparar({ valor: 5000000, dias: 365, cdb: 100, lci: 90, pre: 13, cdbPre: 13.5, aplicacao: '2027-01-02' }, { cdi: 13.65, selic: 13.75 }).find(i => i.id === 'selic');
  assert.equal(l.liquido, 5554380); assert.match(l.nota, /não diminui o IR/);
  assert.equal(C.liquido({ valor: 900000, dias: 365, fator: 1.1, custodia: { taxa: 0.2, isento: C.ISENCAO_SELIC } }).custodia, 0);
});

test('CDB por 15 e 30 dias: IOF e IR de 22,5%', () => {
  const r = C.liquido({ valor: 1000000, dias: 15, fator: C.fatorCDI(100, 13.65, C.diasUteis(15)) });
  assert.equal(r.rendBruto, 5090); assert.equal(r.iof, 2545); assert.equal(r.ir, 573); assert.equal(r.liquido, 1001973);
  assert.equal(C.liquido({ valor: 1000000, dias: 30, fator: 1.01 }).iof, 0);
});

test('Lei 15.588: LCI, LCA, CRI, CRA e LIG emitidas a partir de 1º/1/2027 pagam 5%; as de até 31/12/2026 seguem isentas', () => {
  const L = C.LEI_15588; assert.equal(L.aliq, 0.05); assert.equal(L.desde, '2027-01-01'); assert.match(L.link, /^https:\/\/www\.planalto\.gov\.br\/.*l15588\.htm$/);
  for (const t of ['lci', 'lca', 'cri', 'cra', 'lig']) {
    assert.equal(C.impostoDoTitulo(t, '2026-12-31'), 'isento', t); assert.equal(C.impostoDoTitulo(t, '2027-01-01'), 0.05, t);
    assert.equal(C.impostoDoTitulo(t, '', '2027-03-10'), 0.05, `${t}: sem emissão, vale a data da aplicação`); assert.equal(C.impostoDoTitulo(t, '2026-06-01', '2027-03-10'), 'isento', `${t}: emitida em 2026 e comprada depois`);
    assert.equal(C.impostoDoTitulo(t, '', '2026-12-31'), 'isento', t);
  }
  for (const t of ['lcd', 'debentureIncentivada', 'poupanca']) assert.equal(C.impostoDoTitulo(t, '2027-05-01'), 'isento', t);
  for (const t of ['cdb', 'tesouro', 'debenture', 'xyz']) assert.equal(C.impostoDoTitulo(t, '2027-05-01'), 'regressivo', t);
  assert.equal(C.textoIR('lci', '2026-12-31'), 'isento (aplicado até 31/12/2026)'); assert.equal(C.textoIR('cra', '2027-01-01'), '5% de IR (Lei 15.588)'); assert.equal(C.textoIR('lcd', '2027-01-01'), 'isento de IR');
  assert.equal(C.LCI_IR_2027, 0.05);
});

test('comparador com os números da ficha: CDB 100% e LCI 90% emitida em 2026 ou em 2027', () => {
  const e = { valor: 1000000, dias: 365, cdb: 100, lci: 90, pre: 13, cdbPre: 13.5 }, t = { cdi: 13.65, selic: 13.75 };
  const cdb = C.comparar({ ...e, aplicacao: '2027-01-04' }, t).find(i => i.id === 'cdb'); assert.equal(cdb.bruto, 1136500); assert.equal(cdb.ir, 23888); assert.equal(cdb.liquido, 1112613);
  const l26 = C.comparar({ ...e, emitida: '2026-12-31', aplicacao: '2027-01-04' }, t).find(i => i.id === 'lci');
  assert.equal(l26.ir, 0); assert.equal(l26.liquido, 1122054); perto(l26.equivCDB, 107.83, 0.01); assert.equal(l26.textoIR, 'isento (aplicado até 31/12/2026)');
  const l27 = C.comparar({ ...e, emitida: '2027-01-01' }, t).find(i => i.id === 'lci');
  assert.equal(l27.ir, 6103); assert.equal(l27.liquido, 1115951); perto(l27.equivCDB, 102.78, 0.01); assert.equal(l27.textoIR, '5% de IR (Lei 15.588)'); assert.match(l27.nota, /Lei 15\.588/);
  assert.equal(C.comparar({ ...e, aplicacao: '2027-01-04' }, t).find(i => i.id === 'lci').ir, 6103, 'sem emissão: a aplicação de hoje (2027) decide');
  assert.equal(C.comparar({ ...e, aplicacao: '2026-12-31' }, t).find(i => i.id === 'lci').ir, 0);
});

test('FGC: reconhece CDB, LCI, LCA, LCD, LC, LH e poupança; não cobre LIG, CRI, CRA, debênture e Tesouro', () => {
  for (const n of ['CDB Banco X', 'LCI 90% CDI', 'LCA Agro', 'LCD BNDES 2029', 'lcd', 'LC Financeira', 'LH Caixa', 'RDB', 'Poupança Caixa', 'poupanca', 'POUPANÇA']) assert.ok(fgcCovered({ name: n }), n);
  for (const n of ['LIG Itaú', 'CRI Shopping', 'CRA Raízen', 'Debênture PETR', 'Tesouro Selic 2029', 'LCDX', 'Lca2']) assert.ok(!fgcCovered({ name: n }), n);
  const p = portfolio([{ name: 'LCD Banco X', issuer: 'Banco X', value: 20000000, cls: 'posfixado' }, { name: 'Poupança', issuer: 'Banco X', value: 8000000, cls: 'posfixado' }, { name: 'CRI Y', issuer: 'Banco X', value: 100000, cls: 'posfixado' }]);
  assert.equal(p.issuers[0].fgc, 28000000); assert.ok(p.issuers[0].fgc > FGC_LIMIT);
});

test('comparador: LCI isenta x LCI 2027, ordem e equivalência', () => {
  const e = { valor: 1000000, dias: 365, cdb: 100, lci: 90, lci27: false, pre: 13, cdbPre: 13.5 }, t = { cdi: 13.65, selic: 13.75 };
  const l = C.comparar(e, t), ids = l.map(i => i.id);
  assert.equal(l.length, 6); for (let i = 1; i < l.length; i++) assert.ok(l[i - 1].liquido >= l[i].liquido);
  const lci = l.find(i => i.id === 'lci'); assert.equal(lci.ir, 0); assert.ok(lci.equivCDB > 100, 'LCI de 90% isenta vale mais que CDB de 100% em 1 ano com IR de 17,5%');
  perto(lci.equivCDB, 90 / 0.825 * 1.0, 1.5); assert.equal(ids[0], 'lci');
  const l27 = C.comparar({ ...e, lci27: true }, t).find(i => i.id === 'lci'); assert.equal(l27.aliqIr, 0.05); assert.ok(l27.liquido < lci.liquido);
  const poup = l.find(i => i.id === 'poup'); assert.equal(poup.liquido, Math.round(1000000 * 1.005 ** 12)); assert.equal(poup.ir, 0);
  assert.equal(l.find(i => i.id === 'cdb').equivCDB.toFixed(1), '100.0');
});

test('marcação a mercado: preço e variação', () => {
  perto(C.precoPre(1000, 10, 2), 1000 / 1.21, 1e-9);
  perto(C.variacaoPreco(10, 1, 2), ((1.1 / 1.11) ** 2 - 1) * 100, 1e-9); assert.ok(C.variacaoPreco(10, 1, 5) < C.variacaoPreco(10, 1, 1)); assert.ok(C.variacaoPreco(10, -1, 3) > 0); assert.equal(C.variacaoPreco(12, 0, 3), 0);
});

test('Ganhei do CDI: rentabilidade, ganho real e CDI acumulado', () => {
  perto(C.rentabilidade(100000, 112000), 12, 1e-9); perto(C.ganhoReal(12, 5), (1.12 / 1.05 - 1) * 100, 1e-9); perto(C.pctDoCDI(12, 10), 120, 1e-9);
  perto(C.acumula([0.05, 0.05]), (1.0005 ** 2 - 1) * 100, 1e-12); assert.equal(C.rentabilidade(0, 10), 0);
  perto(C.poupancaPeriodo('2026-01-05', '2026-07-05', 13.75), (1.005 ** 6 - 1) * 100, 1e-9);
});

test('vencimentos dos próximos 24 meses em ordem', () => {
  const a = [{ name: 'A', value: 1, maturity: '2028-12-30' }, { name: 'B', value: 1, maturity: '2027-01-10' }, { name: 'C', value: 1, maturity: '2026-12-01' }, { name: 'D', value: 1, maturity: '' }, { name: 'E', value: 1, maturity: '2028-12-29' }];
  const l = C.vencimentos(a, '2026-12-29'); assert.deepEqual(l.map(x => x.name), ['B', 'E']); assert.equal(l[0].dias, 12);
  assert.equal(C.diasEntre('2026-02-27', '2026-03-01'), 2); assert.equal(C.somaDias('2026-12-31', 1), '2027-01-01');
});

test('normaliza: padrões, limites e lixo', () => {
  assert.deepEqual(C.normaliza({}).rf, C.RF_PADRAO); assert.deepEqual(C.normaliza(null).rf, C.RF_PADRAO);
  const r = C.normaliza({ rf: { valor: -5, dias: 0, cdb: 11000, emitida: '2027-02-10', data: '2025-02-30x', aplicado: 1.5, atual: 200000, extra: 1 } }).rf;
  assert.equal(r.valor, C.RF_PADRAO.valor); assert.equal(r.dias, 365); assert.equal(r.cdb, 11000); assert.equal(r.emitida, '2027-02-10'); assert.equal(r.data, ''); assert.equal(r.aplicado, 0); assert.equal(r.atual, 200000); assert.equal('extra' in r, false);
  assert.equal(C.normaliza({ rf: { emitida: '2027-13-01' } }).rf.emitida, ''); assert.equal(C.normaliza({ rf: { emitida: 20270101 } }).rf.emitida, ''); assert.deepEqual(Object.keys(C.normaliza({ rf: [] })), ['rf']);
  // O campo antigo `emissao` vira data e some.
  assert.equal(C.normaliza({ rf: { emissao: '2027' } }).rf.emitida, '2027-01-01'); assert.equal(C.normaliza({ rf: { emissao: 'ate2026' } }).rf.emitida, '2026-12-31');
  assert.equal(C.normaliza({ rf: { emissao: 'x' } }).rf.emitida, ''); assert.equal('emissao' in C.normaliza({ rf: { emissao: '2027' } }).rf, false);
});

test('taxas: reserva sem rede, busca com fetch, cache de um dia e CDI do período', async () => {
  const f0 = globalThis.fetch, mem = {}; globalThis.localStorage = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); } };
  globalThis.fetch = async () => { throw new TypeError('sem rede'); };
  let T = await import('../js/taxas.js?a');
  assert.deepEqual([T.taxaAtual('selic').valor, T.taxaAtual('cdi').valor, T.taxaAtual('ipca12').valor, T.taxaAtual('poupanca').valor], [13.75, 13.65, 4.82, 6.17]);
  assert.equal(T.taxaAtual('selic').reserva, true); assert.equal(await T.atualizarTaxas(), false);
  const est = await T.cdiPeriodo('2025-12-29', '2026-12-29'); assert.equal(est.estimado, true); perto(est.valor, 13.65, 0.01);
  assert.equal(await T.ipcaPeriodo('2025-01-01', '2026-12-29'), null);

  const pedidos = [];
  globalThis.fetch = async u => { pedidos.push(u); const n = /sgs\.(\d+)/.exec(u)[1];
    const corpo = { 432: [{ data: '10/12/2026', valor: '14.25' }], 4389: [{ data: '28/12/2026', valor: '14,15' }], 13522: [{ data: '01/11/2026', valor: '4.9' }], 12: [{ data: '02/01/2026', valor: '0.050000' }, { data: '05/01/2026', valor: '0.050000' }], 433: [{ data: '01/01/2026', valor: '0.5' }, { data: '01/02/2026', valor: '0.4' }] }[n];
    return { ok: true, json: async () => corpo }; };
  T = await import('../js/taxas.js?b');
  assert.equal(await T.atualizarTaxas(), true); assert.equal(pedidos.length, 3); assert.ok(pedidos.every(u => u.startsWith('https://api.bcb.gov.br/dados/serie/bcdata.sgs.') && u.includes('/ultimos/1?formato=json')));
  assert.deepEqual([T.taxaAtual('selic').valor, T.taxaAtual('cdi').valor, T.taxaAtual('ipca12').valor, T.taxaAtual('ipca12').data], [14.25, 14.15, 4.9, '2026-11-01']); assert.equal(T.taxaAtual('selic').reserva, false);
  assert.equal(await T.atualizarTaxas(), false, 'só uma busca por dia'); assert.equal(pedidos.length, 3);
  const c = await T.cdiPeriodo('2026-01-01', '2026-01-06'); assert.equal(c.estimado, false); assert.equal(c.dias, 2); perto(c.valor, (1.0005 ** 2 - 1) * 100, 1e-9);
  assert.ok(pedidos.at(-1).includes('bcdata.sgs.12/dados?formato=json&dataInicial=01/01/2026&dataFinal=05/01/2026'));
  const i = await T.ipcaPeriodo('2025-12-15', '2026-12-29'); assert.equal(i.meses, 2); perto(i.valor, (1.005 * 1.004 - 1) * 100, 1e-9);
  // Cache persiste num novo carregamento, mesmo sem rede.
  globalThis.fetch = async () => { throw new TypeError('sem rede'); };
  T = await import('../js/taxas.js?c'); assert.equal(T.taxaAtual('cdi').valor, 14.15); assert.equal(await T.atualizarTaxas(), false);
  globalThis.fetch = f0; delete globalThis.localStorage;
});
