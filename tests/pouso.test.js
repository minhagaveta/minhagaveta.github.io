import test from 'node:test'; import assert from 'node:assert/strict';
import * as P from '../js/pouso-calc.js';
import * as C from '../js/clt-calc.js';
import { goalsVazio } from '../js/metas-calc.js';

const T6 = C.tabela(2026), T7 = C.tabela(2027);
function estado({ reserva = 1000000, tx = [], centers, debts = [], anuais = [], installments = [] } = {}) {
  const g = goalsVazio(); g.reserve.source = 'cofrinho'; if (reserva) g.reserve.deposits = [{ id: 'a', date: '2026-01-01', value: reserva }];
  return { centers: centers || [{ id: 'moradia', name: 'Moradia' }, { id: 'alimentacao', name: 'Alimentação' }, { id: 'lazer', name: 'Lazer' }, { id: 'assinaturas', name: 'Assinaturas' }],
    tx, goals: g, assets: [], tools: { debts }, anuais: { list: anuais }, installments, accounts: [], clt: { salario: 300000, media: 0, dependentes: 0 } };
}
const base = (o = {}) => ({ ...P.pousoVazio(), admissao: '2022-01-10', saida: '2026-12-15', fgts: 1000000, aniv: 'nao', essencialManual: 300000, ...o });

test('seguro 2026: piso, faixas e teto', () => {
  const v = m => P.valorSeguro(m, T6).valor;
  assert.equal(v(160000), 162100); assert.equal(v(222217), 177774); assert.equal(v(222218), 177775); assert.equal(v(300000), 216666);
  assert.equal(v(370399), 251865); assert.equal(v(1000000), 251865);
  assert.equal(P.valorSeguro(300000, T6).provisorio, false);
});
test('seguro 2027: piso de R$ 1.743,00 e faixas a confirmar', () => {
  const x = P.valorSeguro(190000, T7); assert.equal(x.valor, 174300); assert.equal(x.provisorio, true);
  assert.equal(T7.seguro.provisorio, true); assert.match(T7.seguro.fonte, /^A confirmar/); assert.deepEqual(T7.seguro.faixas, T6.seguro.faixas);
  assert.ok(T6.seguro.link.startsWith('https://')); assert.match(T6.seguro.data, /^\d{4}-\d{2}-\d{2}$/);
});
test('parcelas pelo tempo de trabalho', () => {
  const n = (pedido, m) => P.parcelasSeguro({ pedido, m }).n;
  assert.equal(P.parcelasSeguro({ pedido: 1, m: 11 }).elegivel, false); assert.equal(n(1, 12), 4); assert.equal(n(1, 23), 4); assert.equal(n(1, 24), 5);
  assert.equal(n(2, 9), 3); assert.equal(n(2, 8), 0); assert.equal(n(2, 12), 4); assert.equal(n(3, 6), 3); assert.equal(n(3, 5), 0); assert.equal(n(3, 30), 5);
  // 14 dias não contam, 15 contam.
  assert.equal(P.mesesComSalario('2026-01-01', '2026-01-14'), 0); assert.equal(P.mesesComSalario('2026-01-01', '2026-01-15'), 1);
  assert.equal(P.mesesComSalario('2026-01-18', '2026-03-15'), 2, 'janeiro com 14 dias não conta');
  assert.equal(P.mesesComSalario('2020-01-01', '2026-12-31'), 36); assert.equal(P.mesesComSalario('2020-01-01', '2026-12-31', 18), 18);
  assert.equal(P.mesesComSalario('2026-02-01', '2026-02-28'), 1); assert.equal(P.mesesComSalario('x', '2026-02-28'), 0);
});
test('seguro por tipo de saída e outra renda', () => {
  for (const tipo of ['pedido', 'justa', 'acordo', 'experiencia']) assert.equal(P.seguro(base({ tipo }), 300000, T6).total, 0, tipo);
  assert.equal(P.seguro(base({ outraRenda: true }), 300000, T6).total, 0);
  const s = P.seguro(base({ admissao: '2026-03-01' }), 300000, T6); assert.equal(s.n, 0); assert.match(s.motivo, /12 dos últimos 18/);
  assert.equal(P.seguro(base({ admissao: '2026-03-01', outrosMeses: 12 }), 300000, T6).n, 4, 'outros empregos somam');
  const ok = P.seguro(base(), 300000, T6); assert.equal(ok.n, 5); assert.equal(ok.valor, 216666);
});
test('FGTS na saída: rescisão, acordo, aniversário e volta ao saque-rescisão', () => {
  const r = tipo => C.rescisao({ tipo, admissao: '2022-01-10', saida: '2026-12-15', salario: 300000, fgts: 1000000 }, T6);
  const sj = r('semJusta'), f = P.fgtsNaSaida(base(), sj);
  assert.equal(f.regra, 'rescisao'); assert.equal(f.agora, sj.fgts.saque); assert.equal(f.agora, sj.fgts.saldo + sj.fgts.deposito + sj.fgts.multa);
  const ac = r('acordo'), fa = P.fgtsNaSaida(base({ tipo: 'acordo' }), ac); assert.equal(ac.fgts.multaPct, 20); assert.equal(fa.agora, Math.round((ac.fgts.saldo + ac.fgts.deposito) * 0.8) + ac.fgts.multa);
  const an = P.fgtsNaSaida(base({ aniv: 'sim' }), sj); assert.equal(an.regra, 'aniversario'); assert.equal(an.agora, sj.fgts.multa); assert.equal(an.retido, sj.fgts.saldo + sj.fgts.deposito);
  assert.equal(P.regraFgts(base({ aniv: 'sim', retornoPedido: '2024-11' })), 'rescisao', '25 meses');
  assert.equal(P.regraFgts(base({ aniv: 'sim', retornoPedido: '2024-12' })), 'aniversario', '24 meses');
  assert.equal(P.fgtsNaSaida(base({ tipo: 'pedido' }), r('pedido')).agora, 0);
});
test('saque-aniversário pelo Anexo da Lei 8.036', () => {
  assert.equal(P.saqueAnual(800000), 225000); assert.equal(P.saqueAnual(50000), 25000); assert.equal(P.saqueAnual(100000), 45000); assert.equal(P.saqueAnual(3000000), 440000); assert.equal(P.saqueAnual(0), 0);
});
test('pista mês a mês: reserva + rescisão + FGTS + seguro contra o gasto', () => {
  const s = estado(), x = P.pista(s, base(), { hoje: '2026-12-31' });
  const resc = C.rescisao({ tipo: 'semJusta', admissao: '2022-01-10', saida: '2026-12-15', salario: 300000, aviso: 'indenizado', fgts: 1000000 }, T6);
  const caixa0 = 1000000 + resc.liquido + resc.fgts.saque; assert.equal(x.linhas[0].caixa, caixa0);
  const total = caixa0 + 5 * 216666; assert.ok(Math.abs(x.meses - total / 300000) < 1e-9, String(x.meses));
  assert.equal(x.acaba, '2028-03'); assert.equal(x.teto, false); assert.equal(P.frasePista(x), '14 meses (quase 15)');
  assert.equal(x.linhas[1].entra, 216666); assert.equal(x.linhas[6].entra, 0, 'seguro só por 5 meses');
  const m2 = P.pista(s, base({ seguroMes2: true }), { hoje: '2026-12-31' }); assert.equal(m2.linhas[1].entra, 0); assert.equal(m2.linhas[2].entra, 216666);
});
test('pista: teto de 3 anos, sem gasto pede valor, investimento ilíquido não entra', () => {
  const s = estado({ reserva: 50000000 }); assert.equal(P.pista(s, base()).teto, true); assert.equal(P.frasePista(P.pista(s, base())), 'mais de 3 anos');
  const v = P.pista(estado(), base({ essencialManual: 0 })); assert.equal(v.precisaGasto, true);
  const s2 = estado({ reserva: 0 }); s2.assets = [{ id: 'x', name: 'Imóvel', value: 99999999, liquid: false }, { id: 'y', name: 'CDB', value: 600000, liquid: true }]; s2.goals.reserve.source = 'investimentos';
  assert.equal(P.pista(s2, base()).entradas.reserva, 600000);
});
test('pista com saque-aniversário no mês do aniversário e antecipação', () => {
  const s = estado({ reserva: 0 }), p = base({ aniv: 'sim', mesAniv: 3, fgts: 800000, essencialManual: 500000 });
  const x = P.pista(s, p); assert.equal(x.fgts.regra, 'aniversario'); assert.equal(x.entradas.saqueAnual[0]?.ym, '2027-03');
  assert.equal(x.entradas.saqueAnual[0].valor, P.saqueAnual(x.fgts.retido));
  const y = P.pista(s, { ...p, antecipou: true, alienado: 99999999 }); assert.equal(y.entradas.saqueAnual.length, 0, 'saldo todo alienado');
  const z = P.pista(s, { ...p, mesAniv: 0 }); assert.equal(z.entradas.saqueAnual.length, 0);
});
test('modo crise: essencial + dívidas + anuais + parcelas não essenciais; meses ganhos', () => {
  const tx = []; for (const m of ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11']) tx.push({ id: 'm' + m, date: m + '-05', amount: -200000, cat: 'moradia' }, { id: 'l' + m, date: m + '-06', amount: -100000, cat: 'lazer' });
  const s = estado({ tx, debts: [{ id: 'd', name: 'Cartão', balance: 500000, min: 20000 }], anuais: [{ id: 'i', name: 'IPVA', value: 120000, months: [1], parc: 1 }], installments: [{ id: 'i1', desc: 'TV', card: 'Nu', value: 10000, n: 3, first: '2027-01' }] });
  const p = base({ essencialManual: 0 }), cmp = P.comparar(s, p, { hoje: '2026-12-31' });
  const G = cmp.crise.gasto; assert.equal(G.essencial, 200000); assert.equal(G.normal, 300000);
  assert.equal(G.porMes(0, true), 200000 + 20000 + 120000 + 10000, 'janeiro: IPVA e parcela'); assert.equal(G.porMes(3, true), 220000);
  assert.ok(cmp.ganho > 0); assert.ok(cmp.crise.meses > cmp.normal.meses);
  const c = P.cortes(s, '2026-12-31'); assert.deepEqual(c.ids, ['lazer', 'assinaturas']); assert.equal(c.economia, 100000); assert.deepEqual(c.essenciais.map(x => x.id), ['moradia', 'alimentacao']);
});
test('ligar e desligar o modo crise; normaliza descarta lixo e demonstração', () => {
  const s = estado({ tx: [{ id: 'l', date: '2026-11-06', amount: -1000, cat: 'lazer' }] });
  s.pouso = P.normaliza({}).pouso; const cr = P.ligarCrise(s, '2026-12-31');
  assert.deepEqual(cr, { ativo: true, desde: '2026-12-31', cortes: ['lazer', 'assinaturas'] });
  const n = P.normaliza({ pouso: s.pouso }).pouso; assert.deepEqual(n.crise, cr, 'sobrevive à sincronização');
  P.desligarCrise(s); assert.deepEqual(s.pouso.crise, { ativo: false, desde: '', cortes: [] });
  const lixo = P.normaliza({ pouso: { modo: 'x', tipo: 'y', admissao: '2026-13-01', fgts: -5, pedido: 9, extras: [{ nome: 'Poupança da avó', valor: 1000 }, { nome: '', valor: 5 }, 'a'], crise: { ativo: 'sim', cortes: ['_receita', 'lazer'] }, cpf: '123' } }).pouso;
  assert.equal(lixo.modo, 'simula'); assert.equal(lixo.tipo, 'semJusta'); assert.equal(lixo.admissao, ''); assert.equal(lixo.fgts, 0); assert.equal(lixo.pedido, 1); assert.equal(lixo.extras.length, 1); assert.equal(lixo.crise.ativo, false); assert.equal(lixo.cpf, undefined);
  assert.deepEqual(P.normaliza({ pouso: { demo: true, fgts: 100 } }).pouso, P.pousoVazio());
  assert.deepEqual(P.normaliza(null).pouso, P.pousoVazio());
  assert.equal(P.normaliza({ pouso: { admissao: '2026-05-01', saida: '2026-01-01' } }).pouso.saida, '');
});
test('lembretes: 7º, 10º e 100º dia no modo Aconteceu; crise todo mês; nada na simulação', () => {
  const s = estado(); s.pouso = base({ modo: 'real' });
  const l = P.lembretes(s, '2026-12-01', '2027-04-30');
  assert.deepEqual(l.map(x => x.data), ['2026-12-22', '2026-12-25', '2027-03-25']); assert.ok(l.every(x => x.tipo === 'pouso' && x.tela === 'pouso'));
  assert.match(l[0].texto, /pedir o seguro/); assert.match(l[2].texto, /20 dias/);
  s.pouso = base(); assert.deepEqual(P.lembretes(s, '2026-12-01', '2027-04-30'), []);
  s.pouso = base({ crise: { ativo: true, desde: '2026-12-31', cortes: [] } });
  const c = P.lembretes(s, '2026-12-01', '2027-03-31', { hoje: '2026-12-31' }); assert.deepEqual(c.map(x => x.data), ['2027-01-01', '2027-02-01', '2027-03-01']); assert.match(c[0].texto, /Sua pista: .*meses/);
  assert.doesNotMatch(P.lembretes(s, '2026-12-01', '2027-03-31', { discreto: true })[0].texto, /\d/);
  s.pouso = base({ modo: 'real', tipo: 'pedido' }); assert.deepEqual(P.lembretes(s, '2026-12-01', '2027-04-30').map(x => x.data), ['2026-12-25']);
  s.pouso = base({ modo: 'real', aniv: 'sim', mesAniv: 3 }); assert.ok(P.lembretes(s, '2026-12-01', '2027-04-30').some(x => x.data === '2027-03-01' && /saque-aniversário/.test(x.texto)));
});
