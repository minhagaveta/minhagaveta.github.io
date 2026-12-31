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
  assert.notEqual(C.normaliza({}).rf.ofertas, C.OFERTAS_PADRAO, 'cópia, não a mesma lista');
  const r = C.normaliza({ rf: { valor: -5, dias: 0, data: '2025-02-30x', aplicado: 1.5, atual: 200000, extra: 1, ipcaHip: 450 } }).rf;
  assert.equal(r.valor, C.RF_PADRAO.valor); assert.equal(r.dias, 365); assert.equal(r.data, ''); assert.equal(r.aplicado, 0); assert.equal(r.atual, 200000); assert.equal('extra' in r, false); assert.equal(r.ipcaHip, 450);
  assert.equal(C.normaliza({ rf: { ipcaHip: -1 } }).rf.ipcaHip, null); assert.deepEqual(Object.keys(C.normaliza({ rf: [] })), ['rf']);
  for (const k of ['cdb', 'lci', 'pre', 'cdbPre', 'emitida', 'emissao']) assert.equal(k in r, false, k);
});

test('ofertas: estado novo, limites e migração do formato antigo', () => {
  // Formato antigo vira CDB, LCI (com a emissão) e Tesouro Selic; com `pre`, também o Tesouro Prefixado.
  const m = C.normaliza({ rf: { cdb: 11000, lci: 9500, emitida: '2027-02-10', pre: 1250, cdbPre: 1400 } }).rf.ofertas;
  assert.deepEqual(m.map(o => [o.tipo, o.taxa, o.emitida]), [['cdb', 11000, ''], ['lci', 9500, '2027-02-10'], ['selic', 0, ''], ['pre', 1250, '']]);
  assert.equal(C.normaliza({ rf: { emissao: '2027' } }).rf.ofertas[1].emitida, '2027-01-01'); assert.equal(C.normaliza({ rf: { emissao: 'ate2026' } }).rf.ofertas[1].emitida, '2026-12-31');
  assert.equal(C.normaliza({ rf: { emissao: 'x' } }).rf.ofertas[1].emitida, ''); assert.equal(C.normaliza({ rf: { cdb: 11000 } }).rf.ofertas.length, 3);
  // Lista nova: tipo inválido sai, máximo 4, emissor até 60, emitida só data, taxa fora do teto volta ao padrão, ids repetidos ganham outro.
  const n = C.normaliza({ rf: { ofertas: [{ id: 'a', tipo: 'cdb', taxa: 11000, emissor: ' Banco X '.padEnd(80, 'y'), emitida: '2027-13-01' }, { id: 'a', tipo: 'cra', taxa: 99999 }, { tipo: 'nave', taxa: 1 }, null, { tipo: 'ipca', taxa: 650 }, { tipo: 'lcd' }, { tipo: 'pre' }] } }).rf.ofertas;
  assert.equal(n.length, 4); assert.deepEqual(n.map(o => o.tipo), ['cdb', 'cra', 'ipca', 'lcd']); assert.equal(n[0].emissor.length, 60); assert.equal(n[0].emitida, ''); assert.equal(n[1].taxa, C.OFERTAS.cra.padrao); assert.notEqual(n[1].id, 'a'); assert.equal(n[3].taxa, 9000);
  assert.equal(C.normaliza({ rf: { ofertas: [] } }).rf.ofertas.length, 3, 'lista vazia volta ao padrão');
  assert.equal(C.normaliza({ rf: { ofertas: [{ tipo: 'cdb', taxa: 0 }] } }).rf.ofertas[0].taxa, 0, 'taxa 0 é aceita');
  // Idempotente.
  const x = C.normaliza({ rf: { cdb: 12000, pre: 1100 } }); assert.deepEqual(C.normaliza(x).rf, x.rf);
});

const T0 = { cdi: 13.65, selic: 13.75, ipca: 4.5 }, of = (tipo, taxa, extra = {}) => ({ tipo, taxa, ...extra });
test('comparador de ofertas: números da ficha (CDI 13,65%, Selic 13,75%, 365 dias, R$ 10.000)', () => {
  const r = C.compararOfertas({ valor: 1000000, dias: 365, aplicacao: '2027-01-04', ofertas: [of('cdb', 10000), of('lci', 9000, { emitida: '2026-12-01' }), of('lca', 9000, { emitida: '2027-01-01' })] }, T0);
  const [lci, lca, cdb] = r.itens;
  assert.deepEqual(r.itens.map(i => i.tipo), ['lci', 'lca', 'cdb']); assert.equal(r.empate, false);
  assert.equal(cdb.bruto, 1136500); assert.equal(cdb.ir, 23888); assert.equal(cdb.liquido, 1112613); perto(cdb.equivCDB, 100, 0.01);
  assert.equal(lci.ir, 0); assert.equal(lci.liquido, 1122054); perto(lci.equivCDB, 107.83, 0.01);
  assert.equal(lca.ir, 6103); assert.equal(lca.liquido, 1115951); perto(lca.equivCDB, 102.78, 0.01); assert.equal(lca.textoIR, '5% de IR (Lei 15.588)');
  assert.equal(C.compararOfertas({ valor: 1000000, dias: 365, aplicacao: '2027-01-04', ofertas: [of('lci', 9000, { emitida: '2026-12-31' }), of('cdb', 1)] }, T0).itens[0].ir, 0, 'emitida em 31/12/2026: isenta');
  // CRI e CRA seguem a Lei 15.588; LCD e debênture incentivada continuam isentas em 2027.
  const k = C.compararOfertas({ valor: 1000000, dias: 365, aplicacao: '2027-02-01', ofertas: [of('cri', 600), of('cra', 600, { emitida: '2026-06-01' }), of('lcd', 9000), of('debinc', 600)] }, T0).itens;
  const por = t => k.find(i => i.tipo === t);
  assert.equal(por('cri').aliqIr, 0.05); assert.equal(por('cra').ir, 0); assert.equal(por('lcd').ir, 0); assert.equal(por('debinc').ir, 0);
  // Poupança como referência: 0,5% ao mês por 12 meses.
  assert.equal(r.poupanca.liquido, 1061678); assert.equal(r.poupanca.ir, 0);
  assert.equal(C.compararOfertas({ valor: 1000000, dias: 29, ofertas: [of('cdb', 10000), of('lci', 9000)] }, T0).poupanca.rendLiq, 0);
  perto(C.poupancaMensal(8), 0.4551, 1e-4);
});

test('comparador de ofertas: IOF, Tesouro Selic com custódia, IPCA+ e avisos', () => {
  const c15 = C.compararOfertas({ valor: 1000000, dias: 15, ofertas: [of('cdb', 10000), of('cdbpre', 1300)] }, T0);
  const cdb = c15.itens.find(i => i.tipo === 'cdb'); assert.equal(cdb.rendBruto, 5090); assert.equal(cdb.iof, 2545); assert.equal(cdb.ir, 573); assert.equal(cdb.liquido, 1001973); assert.ok(c15.avisos.includes('iof'));
  assert.equal(C.compararOfertas({ valor: 1000000, dias: 30, ofertas: [of('cdb', 10000), of('lci', 9000)] }, T0).itens.every(i => i.iof === 0), true);
  const s = C.compararOfertas({ valor: 5000000, dias: 365, ofertas: [of('selic', 0), of('reserva', 0)] }, T0);
  assert.equal(s.itens[0].custodia, 8683); assert.equal(s.itens[0].ir, 119437); assert.equal(s.itens[0].liquido, 5554380); assert.match(s.itens[0].garantia, /Tesouro Nacional/); assert.deepEqual(s.itens[0].alerta, []);
  assert.equal(C.compararOfertas({ valor: 900000, dias: 365, ofertas: [of('selic', 0), of('cdb', 1)] }, T0).itens.find(i => i.tipo === 'selic').custodia, 0, 'até R$ 10 mil sem custódia');
  const ip = C.compararOfertas({ valor: 1000000, dias: 730, ofertas: [of('ipca', 700), of('pre', 1300)] }, T0);
  const t = ip.itens.find(i => i.tipo === 'ipca'), du = C.diasUteis(730); perto(t.bruto, Math.round(1000000 * C.fatorIPCA(4.5, 7, du)), 1); perto(C.fatorIPCA(4.5, 7, 252), 1.045 * 1.07, 1e-12);
  assert.ok(t.custodia > 0); assert.deepEqual(ip.avisos.sort(), ['ipca', 'mercado']);
  // Carência da LCI/LCA e nada de "melhor" ou "vale a pena" nos textos.
  const lc = C.compararOfertas({ valor: 1000000, dias: 90, ofertas: [of('lca', 9000), of('cdb', 10000)] }, T0);
  assert.ok(lc.itens.find(i => i.tipo === 'lca').alerta.some(a => /carência/.test(a)));
  assert.ok(!/melhor|vale a pena|recomend/i.test(JSON.stringify([lc, ip, s]))); assert.equal(C.nomeOferta('cdb', 110), 'CDB de 110% do CDI'); assert.equal(C.nomeOferta('cri', 6.5), 'CRI IPCA + 6,5%'); assert.equal(C.nomeOferta('selic', 0), 'Tesouro Selic');
});

test('comparador de ofertas: FGC somado à carteira, sem FGC, validação e empate', () => {
  assert.equal(C.FGC_LIMITE, FGC_LIMIT);
  const p = portfolio([{ name: 'CDB Banco X', issuer: 'Banco X', value: 20000000, cls: 'posfixado' }]), cart = Object.fromEntries(p.issuers.map(i => [C.chaveEmissor(i.name), i.fgc]));
  const r = C.compararOfertas({ valor: 8000000, dias: 365, carteira: cart, ofertas: [of('cdb', 11000, { emissor: 'banco  x' }), of('cri', 700, { emissor: 'Banco X' }), of('cdb', 10000, { emissor: 'Banco Y' })] }, T0);
  const [x] = r.itens.filter(i => i.tipo === 'cdb' && i.emissor === 'banco  x'); assert.match(x.alerta[0], /Somando o que você já tem em banco {2}x, passa de R\$ 250 mil/);
  assert.match(r.itens.find(i => i.tipo === 'cri').alerta[0], /Sem FGC/); assert.deepEqual(r.itens.find(i => i.emissor === 'Banco Y').alerta, []);
  assert.match(C.compararOfertas({ valor: 30000000, dias: 365, ofertas: [of('cdb', 10000), of('lci', 9000)] }, T0).itens[0].alerta[0], /passa de R\$ 250 mil/);
  // Validação.
  const ok = { valor: 1000000, dias: 365, ofertas: [of('cdb', 10000), of('lci', 9000)] };
  assert.deepEqual(C.validaOfertas(ok), []);
  assert.match(C.validaOfertas({ ...ok, ofertas: [of('cdb', 10000)] }).join(), /pelo menos 2/);
  assert.match(C.validaOfertas({ ...ok, ofertas: [...Array(5)].map(() => of('cdb', 10000)) }).join(), /até 4/);
  assert.deepEqual(C.validaOfertas({ ...ok, ofertas: [of('cdb', 0), of('lci', 0)] }), [], 'taxa 0 é aceita');
  assert.match(C.validaOfertas({ ...ok, ofertas: [of('cdb', -1), of('lci', 'abc')] }).join(), /oferta 1.*oferta 2/);
  assert.match(C.validaOfertas({ ...ok, dias: 0 }).join(), /prazo/); assert.match(C.validaOfertas({ ...ok, valor: 0 }).join(), /valor/);
  assert.equal(C.compararOfertas({ ...ok, ofertas: [...Array(6)].map(() => of('cdb', 10000)) }, T0).itens.length, 4, 'a 5ª fica de fora');
  // Empate: ordem estável e marcado.
  const e = C.compararOfertas({ ...ok, ofertas: [of('cdb', 10000, { id: 'b' }), of('lcd', 9000, { id: 'z' }), of('cdb', 10000, { id: 'a' })] }, T0);
  assert.equal(e.empate, false); assert.equal(e.itens[0].tipo, 'lcd');
  const e2 = C.compararOfertas({ ...ok, ofertas: [of('cdb', 10000, { id: 'b' }), of('cdb', 10000, { id: 'a' })] }, T0);
  assert.equal(e2.empate, true); assert.equal(e2.empatados, 2); assert.deepEqual(e2.itens.map(i => i.id), ['b', 'a']);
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
