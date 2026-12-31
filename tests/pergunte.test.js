import test from 'node:test'; import assert from 'node:assert/strict';
import * as P from '../js/pergunte-calc.js';
import { normalizeState } from '../js/state.js';
import { projecao, reais } from '../js/previsto-calc.js';

const HJ = '2026-12-15';
const tx = (date, desc, amount, cat, account = 'Conta Corrente') => ({ date, desc, amount, cat, account });
const S = normalizeState({
  tx: [
    tx('2026-11-05', 'SUPERMERCADO BH', -25000, 'alimentacao'), tx('2026-11-20', 'MERCADO DO ZE', -15000, 'alimentacao'), tx('2026-11-10', 'UBER TRIP', -3000, 'transporte', 'Nubank'),
    tx('2026-11-05', 'SALARIO EMPRESA', 500000, '_receita'), tx('2026-11-12', 'CINEMA', -6000, 'lazer'),
    tx('2026-12-02', 'SUPERMERCADO BH', -10000, 'alimentacao'), tx('2026-12-03', 'ALUGUEL', -150000, 'moradia'), tx('2026-12-05', 'SALARIO EMPRESA', 500000, '_receita'),
    tx('2026-12-10', 'IFOOD', -4500, 'alimentacao', 'Nubank'), tx('2026-12-11', 'TRANSF PARA POUPANCA', -20000, '_transf'), tx('2025-10-10', 'CINEMA', -5000, 'lazer'),
  ],
  accounts: [{ name: 'Conta Corrente', type: 'conta' }, { name: 'Nubank', type: 'cartao' }],
  cards: { Nubank: { close: 3, due: 10 } },
  saldos: [{ conta: 'Conta Corrente', date: '2026-12-14', value: 300000 }],
  bills: [{ name: 'Luz', amount: 23000, kind: 'mensal', day: 20, paid: [] }],
  goals: { reserve: { manual: 200000, months: 3, source: 'cofrinho', deposits: [{ date: '2026-10-01', value: 150000 }] }, list: [{ name: 'Viagem', target: 300000, deposits: [{ date: '2026-11-01', value: 100000 }] }, { name: 'Carro novo', target: 2000000, deposits: [] }] },
  dividends: [{ date: '2026-03-15', ticker: 'ITSA4', kind: 'dividendo', value: 1234 }, { date: '2026-06-15', ticker: 'ITSA4', kind: 'jcp', value: 2000 }, { date: '2025-12-15', ticker: 'ITSA4', kind: 'dividendo', value: 999 }, { date: '2026-07-01', ticker: 'MXRF11', kind: 'amortizacao', value: 5000 }],
  tools: { debts: [{ name: 'Empréstimo', balance: 80000, rate: 300, min: 5000 }] },
  recur: { rules: [{ id: 'sal', desc: 'Salário', amount: 500000, cat: '_receita', account: 'Conta Corrente', freq: 'mensal', day: 5, start: '2026-01-05' }] },
});
const R = (q, op = {}) => P.responder(q, S, { hoje: HJ, ...op });

test('entende as perguntas do pedido', () => {
  const t = q => P.entender(q, HJ)?.tipo;
  assert.equal(t('quanto gastei com mercado em novembro?'), 'gasto');
  assert.equal(t('quanto falta para a reserva?'), 'reserva');
  assert.equal(t('qual a próxima conta?'), 'conta');
  assert.equal(t('quanto sobra até o salário?'), 'livre');
  assert.equal(t('quanto gastei no cartão Nubank?'), 'cartao');
  assert.equal(t('maiores gastos do mês'), 'maiores');
  assert.equal(t('quanto recebi de dividendos este ano?'), 'dividendos');
  assert.equal(t('minha nota de saúde financeira'), 'nota');
  assert.equal(t('MINHA NOTA'), 'nota');
  assert.equal(t('quando cai o salário?'), 'salario');
  assert.equal(t('qual meu saldo'), 'saldo');
  assert.equal(t('quanto devo?'), 'dividas');
  assert.equal(t('meu patrimônio'), 'patrimonio');
  assert.equal(t('quanto sobrou no mês passado'), 'sobrou');
  assert.equal(t('quanto entrou hoje'), 'recebi');
  assert.equal(t('fatura do nubank'), 'fatura');
  assert.equal(t('quanto posso gastar por dia'), 'livre');
  assert.equal(t('quanto gastei por dia'), 'gasto');
  assert.equal(t('com o que eu mais gastei em outubro'), 'maiores');
});
test('palavra solta e dúvidas de uso ficam para a busca normal', () => {
  for (const q of ['reserva', 'cartão', 'gasolina', 'como importo o extrato', '', 'ab']) assert.equal(P.entender(q, HJ), null, q);
  assert.equal(R('reserva'), null);
  assert.equal(R('como importo o extrato'), null);
});
test('períodos', () => {
  const p = q => { const x = P.lerPeriodo(P.textoNormal(q), HJ).per; return x && [x.de, x.ate, x.rotulo]; };
  assert.deepEqual(p('em novembro'), ['2026-11-01', '2026-11-30', 'em novembro']);
  assert.deepEqual(p('em março de 2025'), ['2025-03-01', '2025-03-31', 'em março de 2025']);
  assert.deepEqual(P.lerPeriodo('gastei em janeiro', '2026-03-10').per.ym, '2026-01');
  assert.deepEqual(P.lerPeriodo('gastei em novembro', '2026-03-10').per.ym, '2025-11', 'mês que ainda não chegou é o do ano passado');
  assert.deepEqual(p('este mês'), ['2026-12-01', '2026-12-31', 'neste mês']);
  assert.deepEqual(p('mês passado'), ['2026-11-01', '2026-11-30', 'em novembro']);
  assert.deepEqual(p('hoje'), [HJ, HJ, 'hoje']);
  assert.deepEqual(p('ontem'), ['2026-12-14', '2026-12-14', 'ontem']);
  assert.deepEqual(p('esta semana'), ['2026-12-14', HJ, 'nesta semana'], '15/12/2026 é terça; a semana começa na segunda');
  assert.deepEqual(p('este ano'), ['2026-01-01', '2026-12-31', 'neste ano']);
  assert.deepEqual(p('em 2025'), ['2025-01-01', '2025-12-31', 'em 2025']);
  assert.deepEqual(p('nos últimos 30 dias'), ['2026-11-16', HJ, 'nos últimos 30 dias']);
  assert.equal(p('quanto gastei'), null);
  assert.equal(P.assuntoDe('quanto eu gastei com o mercado'), 'mercado');
  assert.equal(P.assuntoDe('quanto gastei de uber'), 'uber');
});
test('gastos: pela descrição, pelo centro de custo e pelo sinônimo', () => {
  const m = R('Quanto gastei com mercado em novembro?');
  assert.equal(m.ok, true); assert.equal(m.valor, 'R$ 400,00'); assert.match(m.titulo, /mercado.*novembro/);
  assert.deepEqual(m.abrir, { tela: 'lancamentos', rotulo: 'Ver os lançamentos', mes: '2026-11', periodo: 'mes', params: { busca: 'mercado' } });
  const a = R('gastos com alimentação em novembro'); assert.equal(a.valor, 'R$ 400,00'); assert.equal(a.abrir.filtro, 'alimentacao');
  const c = R('quanto gastei com comida em dezembro'); assert.equal(c.valor, 'R$ 145,00'); assert.match(c.texto, /Alimentação/);
  assert.equal(R('quanto gastei com lazer em outubro de 2025').valor, 'R$ 50,00');
  assert.equal(R('quanto gastei de uber nos últimos 60 dias').valor, 'R$ 30,00');
  assert.equal(R('quanto gastei este mês').valor, 'R$ 1.645,00', 'transferência fica de fora');
  assert.match(R('quanto gastei com xyzabc em novembro').texto, /Não achei/);
});
test('maiores gastos, entradas e sobra', () => {
  const m = R('maiores gastos do mês');
  assert.equal(m.valor, 'R$ 1.645,00'); assert.match(m.texto, /^No total\. O que mais pesou: Moradia \(R\$ 1\.500,00\)/); assert.equal(m.linhas[0][0], 'ALUGUEL · 03/12');
  assert.equal(R('quanto recebi em novembro').valor, 'R$ 5.000,00');
  assert.equal(R('quanto sobrou em novembro').valor, 'R$ 4.510,00');
});
test('cartão e fatura', () => {
  const c = R('quanto gastei no cartão este mês'); assert.equal(c.valor, 'R$ 45,00'); assert.match(c.titulo, /Nubank/); assert.match(c.texto, /Próxima fatura: R\$ 45,00/);
  assert.equal(R('quanto gastei no cartão nubank em novembro').valor, 'R$ 30,00');
  const f = R('qual a fatura do nubank?'); assert.equal(f.tipo, 'fatura'); assert.equal(f.valor, 'R$ 45,00'); assert.match(f.texto, /^Vence /);
});
test('próxima conta, salário e quanto sobra até o salário', () => {
  const c = R('qual a próxima conta?'); assert.equal(c.titulo, 'Próxima conta: Luz'); assert.equal(c.valor, 'R$ 230,00'); assert.equal(c.abrir.tela, 'contas');
  assert.ok(c.linhas.some(([n]) => n.startsWith('Fatura Nubank')));
  const s = R('quando cai o salário?'); assert.equal(s.valor, '05/01'); assert.match(s.texto, /R\$ 5\.000,00/);
  const l = R('quanto sobra até o salário?'), pr = projecao(S, { hoje: HJ });
  assert.equal(l.valor, reais(pr.livre.total)); assert.match(l.texto, /por dia/); assert.match(l.texto, /Estimativa; confira/); assert.equal(l.abrir.tela, 'previsto');
  assert.equal(R('qual meu saldo').valor, 'R$ 3.000,00');
});
test('reserva, metas, dívidas, patrimônio, dividendos e nota', () => {
  const r = R('quanto falta para a reserva?'); assert.equal(r.valor, 'R$ 4.500,00'); assert.match(r.texto, /R\$ 1\.500,00 de R\$ 6\.000,00/); assert.equal(r.abrir.tela, 'metas');
  assert.equal(R('quanto falta para a meta viagem').valor, 'R$ 2.000,00');
  const ms = R('quanto falta para as minhas metas'); assert.equal(ms.valor, 'R$ 22.000,00'); assert.equal(ms.linhas.length, 2);
  assert.equal(R('quanto devo?').valor, 'R$ 800,00');
  assert.equal(R('meu patrimônio').tipo, 'patrimonio');
  const d = R('quanto recebi de dividendos este ano?'); assert.equal(d.valor, 'R$ 32,34', 'sem amortização'); assert.equal(d.abrir.tela, 'proventos');
  assert.equal(R('dividendos em 2025').valor, 'R$ 9,99');
  const n = R('minha nota de saúde financeira'); assert.equal(n.tipo, 'nota'); assert.match(n.valor, /^(\d{1,3} de 100|—)$/); assert.equal(n.abrir.tela, 'nota');
});
test('modo discreto esconde os valores', () => {
  for (const q of ['quanto gastei com mercado em novembro?', 'quanto falta para a reserva?', 'qual a próxima conta?', 'maiores gastos do mês', 'quanto gastei no cartão este mês']) {
    const r = R(q, { discreto: true }); assert.equal(r.discreto, true);
    assert.equal(r.valor, 'R$ •••', q);
    assert.doesNotMatch(r.texto + r.linhas.flat().join(' '), /R\$ \d/, q);
  }
});
test('não entendeu: três exemplos; sem dados: resposta sem quebrar', () => {
  const x = R('qual a cor do céu?'); assert.equal(x.ok, false); assert.equal(x.exemplos.length, 3); assert.match(x.exemplos[0], /novembro/);
  const V = normalizeState({});
  for (const q of P.EXEMPLOS) { const r = P.responder(q, V, { hoje: HJ }); assert.ok(r && r.ok, q); assert.ok(r.titulo && r.valor && r.abrir?.tela, q); }
  const z = P.responder('quanto falta para a reserva?', null, { hoje: HJ }); assert.ok(z && (z.ok || (z.erro && z.exemplos.length === 3)), 'estado estranho não derruba a busca');
});
