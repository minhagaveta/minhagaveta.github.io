import test from 'node:test'; import assert from 'node:assert/strict';
import * as P from '../js/previsto-calc.js';
import * as R from '../js/recorrentes-calc.js';
import { pascoa, vencimentoBancario } from '../js/datas-calc.js';

const sal = (x = {}) => R.novaRegra({ id: 'sal', desc: 'Salário', amount: 500000, cat: '_receita', freq: 'mensal', day: 5, util: 5, start: '2026-12-21', ...x });
const regra = x => R.novaRegra({ cat: 'moradia', freq: 'mensal', start: '2026-12-21', ...x });
/** Estado mínimo: conta corrente com R$ 2.000 digitados em 20/12/2026. */
function estado({ rules = [], tx = [], saldo = 200000, saldoData = '2026-12-20', previsto, ...extra } = {}) {
  return { tx, accounts: [{ name: 'Conta', type: 'corrente' }], imports: [], saldos: saldo === null ? [] : [{ conta: 'Conta', value: saldo, date: saldoData }], bills: [],
    recur: R.normaliza({ recur: { rules } }).recur, anuais: { list: [] }, plan: { save: 0 }, goals: { reserve: { deposits: [] }, list: [] },
    centers: [{ id: 'mercado', name: 'Mercado' }, { id: 'moradia', name: 'Moradia' }, { id: 'lazer', name: 'Lazer' }, { id: 'outros', name: 'Outros' }], cards: {}, installments: [],
    ...P.normaliza({ previsto }), ...extra };
}
let n = 0; const t = (date, desc, amount, cat = 'mercado', account = 'Conta', x = {}) => ({ id: 'x' + ++n, date, desc, amount, cat, account, fitid: '', importId: '', review: false, ...x });
const HJ = '2026-12-20';

test('normaliza: vazio, lixo e limites', () => {
  assert.deepEqual(P.normaliza({}), { previsto: P.previstoVazio() });
  const p = P.normaliza({ previsto: { salario: { regraId: 'a'.repeat(99), nenhum: 'sim' }, contas: ['Conta', 'Conta', 5, ''], ritmo: -3, colchao: 1.5, taxaCheque: 99999, guardar: 0, avisoSalario: true } }).previsto;
  assert.equal(p.salario.regraId.length, 60); assert.equal(p.salario.nenhum, false);
  assert.deepEqual(p.contas, ['Conta']); assert.equal(p.ritmo, 'auto'); assert.equal(p.colchao, 0); assert.equal(p.taxaCheque, 800);
  assert.equal(p.guardar, true, 'só false desliga'); assert.equal(p.avisoSalario, true);
  assert.equal(P.normaliza({ previsto: { ritmo: 'nenhum' } }).previsto.ritmo, 'nenhum');
  assert.equal(P.normaliza({ previsto: { ritmo: 150000 } }).previsto.ritmo, 150000);
});

test('recorrentes: campo util (5º dia útil, último dia útil) e dados antigos iguais', () => {
  const datas = (r, de, ate) => R.ocorrencias(r, de, ate).map(o => o.date);
  const s = sal({ start: '2026-01-01' });
  assert.equal(s.util, 5);
  assert.deepEqual(datas(s, '2026-08-01', '2026-08-31'), ['2026-08-06'], 'ago/2026: sábado 1º conta');
  assert.deepEqual(datas(s, '2026-11-01', '2026-11-30'), ['2026-11-07'], 'nov/2026: Finados pula, cai no sábado');
  assert.deepEqual(datas(s, '2027-01-01', '2027-01-31'), ['2027-01-07'], 'jan/2027: 1º de janeiro pula');
  const u = sal({ util: -1, start: '2026-01-01' });
  assert.deepEqual(datas(u, '2026-02-01', '2026-02-28'), ['2026-02-27']); assert.deepEqual(datas(u, '2027-01-01', '2027-01-31'), ['2027-01-29']);
  assert.deepEqual(datas(u, '2026-10-01', '2026-10-31'), ['2026-10-30'], 'último dia útil pula o sábado 31');
  const velho = R.normaliza({ recur: { rules: [{ id: 'a', desc: 'Aluguel', amount: -1, day: 10, start: '2026-01-10' }] } }).recur.rules[0];
  assert.equal('util' in velho, false, 'regra sem util continua igual');
  for (const util of [0, 11, -2, 2.5, '5']) assert.equal('util' in R.normaliza({ recur: { rules: [{ id: 'a', desc: 'X', amount: 1, start: '2026-01-01', util }] } }).recur.rules[0], false, `util ${util} é ignorado`);
  assert.equal(R.novaRegra({ desc: 'Semanal', amount: 1, start: '2026-01-01', freq: 'semanal', util: 5 }).util, undefined, 'util só no mensal');
  assert.equal(R.novaRegra({ desc: 'Parc', amount: -1, start: '2026-01-01', parc: 3, util: 5 }).util, undefined, 'util não vale em parcelas');
  assert.match(R.descreve(s), /5º dia útil/); assert.match(R.descreve(u), /último dia útil/);
  assert.equal(pascoa(2026), '2026-04-05'); assert.equal(pascoa(2027), '2027-03-28');
});

test('livre até o salário: números, vencimento no fim de semana e 31/12', () => {
  const st = estado({ rules: [sal()], bills: [{ id: 'b', name: 'Internet', amount: 12000, kind: 'mensal', day: 31, paid: [] }] });
  const pr = P.projecao(st, { hoje: HJ });
  assert.equal(pr.salario, '2027-01-07');
  assert.deepEqual(pr.eventos.slice(0, 3).map(e => [e.date, e.valor]), [['2027-01-04', -12000], ['2027-01-07', 500000], ['2027-02-01', -12000]], '31/12 vai a 04/01; 31/01 (domingo) a 01/02');
  assert.equal(pr.livre.total, 188000); assert.equal(pr.livre.dias, 18); assert.equal(pr.livre.porDia, 10444); assert.equal(pr.livre.falta, 0);
  assert.equal(vencimentoBancario('2026-11-15'), '2026-11-16');
  // Gasto de hoje: o livre por dia é dividido antes dele, e "hoje dá" desconta.
  st.tx.push(t(HJ, 'PADARIA', -4000)); st.saldos[0].date = '2026-12-19';
  const p2 = P.projecao(st, { hoje: HJ });
  assert.equal(p2.livre.total, 184000); assert.equal(p2.livre.porDia, Math.floor(188000 / 18)); assert.equal(p2.livre.hojeResta, Math.floor(188000 / 18) - 4000);
  // Colchão sai do livre.
  st.previsto.colchao = 18000; assert.equal(P.projecao(st, { hoje: HJ }).livre.total, 166000);
});

test('salário: sem salário, hoje, atrasado e já lançado', () => {
  const sem = P.projecao(estado(), { hoje: HJ });
  assert.equal(sem.salario, ''); assert.equal(sem.livre.salario, false); assert.equal(sem.livre.ate, '2026-12-31'); assert.equal(sem.livre.dias, 12);
  assert.equal(P.projecao(estado({ rules: [sal()], previsto: { salario: { nenhum: true } } }), { hoje: HJ }).salario, '', 'nenhum = sem salário');
  // Salário previsto hoje e ainda não lançado: entra hoje; o livre vai até o próximo.
  const hoje = estado({ rules: [sal({ start: '2026-12-01' })], saldoData: '2026-12-04' });
  const ph = P.projecao(hoje, { hoje: '2026-12-05' });
  assert.equal(ph.salario, '2027-01-07'); assert.equal(ph.serie[0].fixo, 700000, 'salário de hoje entra no dia 0');
  // Atrasado: não entra no saldo e vira o Próximo passo.
  const pa = P.projecao(hoje, { hoje: '2026-12-08' });
  assert.equal(pa.serie[0].fixo, 200000); assert.equal(pa.atrasados.length, 1);
  const c = P.candidatos(hoje, '2026-12-08', pa).find(x => x.id === 'salario');
  assert.ok(c && c.prio === 30 && /05\/12/.test(c.texto) && c.tela === 'recorrentes', 'dezembro de 2026: o 5º dia útil é o sábado, dia 5');
  // Com o saldo de partida depois da data do salário, não dá para saber: sem aviso.
  hoje.saldos[0].date = '2026-12-06'; assert.equal(P.candidatos(hoje, '2026-12-08').some(x => x.id === 'salario'), false);
  // Já veio no extrato: nada atrasado.
  hoje.saldos[0].date = '2026-12-04'; hoje.tx.push(t('2026-12-07', 'SALARIO EMPRESA X', 500000, '_receita'));
  const pl = P.projecao(hoje, { hoje: '2026-12-08' });
  assert.equal(pl.atrasados.length, 0); assert.equal(pl.salario, '2027-01-07');
  // Adiantamento: o próximo salário é a parte que vem antes.
  const duas = P.regrasDoSalario({ valor: 500000, quando: 'util', adiant: { dia: 20, pct: 40 }, start: '2026-12-21' }).map(R.novaRegra);
  assert.deepEqual(duas.map(r => [r.amount, r.util || 0, r.day]), [[300000, 5, 5], [200000, 0, 20]]);
  const sd = estado({ rules: duas, previsto: { salario: { regraId: duas[0].id, adiantId: duas[1].id } } });
  assert.equal(P.proximoSalario(sd, '2026-12-21'), '2027-01-07'); assert.equal(P.proximoSalario(sd, '2027-01-08'), '2027-01-20');
});

test('saldo: sem saldo, negativo e custo do cheque especial', () => {
  const sem = P.projecao(estado({ saldo: null, rules: [sal()] }), { hoje: HJ });
  assert.equal(sem.temSaldo, false); assert.equal(sem.negativo, null); assert.equal(sem.custo.total, 0);
  assert.ok(Number.isFinite(sem.livre.porDia));
  const neg = estado({ saldo: -25000 });
  assert.equal(P.candidatos(neg, HJ)[0].id, 'negativo-hoje');
  // Negativo em 3 dias por causa de uma conta; o que pesa e o custo.
  const st = estado({ saldo: 50000, bills: [{ id: 'b', name: 'IPTU', amount: 80000, kind: 'unica', date: '2026-12-23', paid: [] }] });
  const pr = P.projecao(st, { hoje: HJ });
  assert.equal(pr.negativo.date, '2026-12-23'); assert.equal(pr.negativo.valor, -30000); assert.deepEqual(pr.negativo.pesam.map(e => e.nome), ['IPTU']);
  const c = P.candidatos(st, HJ, pr)[0];
  assert.equal(c.prio, 10); assert.match(c.texto, /Na quarta, 23\/12 seu saldo pode ficar R\$ 300,00 negativo\. Pesam: IPTU\./);
  assert.equal(pr.minimo.valor, -30000);
  const k = P.custoNegativo([-30000, -30000, 0, 10000], 800);
  assert.equal(k.juros, 160); assert.equal(k.iof, Math.round(60000 * 0.000082 + 30000 * 0.0038)); assert.equal(k.dias, 2);
  assert.deepEqual(P.custoNegativo([], 800), { juros: 0, iof: 0, total: 0, dias: 0, maior: 0 });
  assert.deepEqual(P.custoNegativo([NaN, 100]).total, 0);
  // Lembrete do aparelho: 3 dias antes (aqui, hoje) e sem valores no modo discreto.
  const l = P.lembretes(st, HJ, '2027-01-31', { hoje: HJ, pr });
  assert.equal(l.length, 1); assert.equal(l[0].tag, 'saldo-neg-2026-12-23'); assert.equal(l[0].tipo, 'saldo'); assert.match(l[0].texto, /3 dias/);
  assert.doesNotMatch(P.lembretes(st, HJ, '2027-01-31', { hoje: HJ, pr, discreto: true })[0].texto, /R\$|\d/);
});

test('duplicidade: conta e automático, despesa do ano ligada, cartão e fatura paga', () => {
  // Aluguel como conta e como automático: conta uma vez.
  const st = estado({ rules: [regra({ id: 'alu', desc: 'Aluguel', amount: -150000, day: 10 })], bills: [{ id: 'b', name: 'Aluguel', amount: 150000, kind: 'mensal', day: 10, paid: [] }] });
  assert.equal(P.eventos(st, HJ, 30).itens.filter(e => /Aluguel/.test(e.nome)).length, 1);
  // Despesa do ano que virou conta a vencer: só a conta.
  const an = estado({ bills: [{ id: 'cb', name: 'IPVA', amount: 90000, kind: 'unica', date: '2027-01-15', paid: [] }],
    anuais: { list: [{ id: 'ip', name: 'IPVA', value: 90000, months: [1], parc: 1, dia: 15, pagos: [], contas: [{ ref: '2027-01', id: 'cb' }], deps: [] }] } });
  assert.equal(P.eventos(an, HJ, 40).itens.filter(e => /IPVA/.test(e.nome)).length, 1);
  an.bills = []; an.anuais.list[0].contas = [];
  assert.deepEqual(P.eventos(an, HJ, 40).itens.map(e => [e.tipo, e.date]), [['anual', '2027-01-15']]);
  // Automático no cartão vai para a fatura; fatura paga não entra.
  const cart = estado({ accounts: [{ name: 'Conta', type: 'corrente' }, { name: 'Nubank', type: 'cartao' }], cards: { Nubank: { close: 3, due: 10 } },
    rules: [regra({ id: 'stm', desc: 'Streaming', amount: -5590, cat: 'lazer', day: 22, account: 'Nubank' })],
    tx: [t('2026-12-01', 'LOJA', -20000, 'outros', 'Nubank')] });
  const fat = P.eventos(cart, HJ, 60).itens.filter(e => e.tipo === 'fatura');
  assert.deepEqual(fat.map(e => [e.date, e.valor]), [['2027-01-11', -5590], ['2027-02-10', -5590]], 'fatura de 10/01 (domingo) vai a 11/01; compra de 01/12 era da fatura de dezembro');
  assert.equal(P.eventos(cart, HJ, 60).itens.some(e => e.tipo === 'recorrente'), false);
  cart.tx.push(t('2026-12-01', 'LOJA', -20000, 'outros', 'Nubank'), t('2026-12-05', 'LOJA 2', -10000, 'outros', 'Nubank'));
  const f2 = P.eventos(cart, HJ, 30).itens.find(e => e.tipo === 'fatura'); assert.equal(f2.valor, -15590, 'compra depois do fechamento entra na próxima');
  cart.tx.push(t('2027-01-05', 'PAGAMENTO FATURA NUBANK', -15590, '_transf'));
  assert.deepEqual(P.eventos(cart, '2027-01-06', 40).itens.filter(e => e.tipo === 'fatura').map(e => e.date), ['2027-02-10'], 'a de janeiro foi paga; fica a de fevereiro');
  // Cartão sem datas: avisa.
  delete cart.cards.Nubank; assert.deepEqual(P.eventos(cart, HJ, 30).semData, ['Nubank']);
  // Conta sem valor: usa a mediana dos pagamentos parecidos ou avisa.
  const sv = estado({ bills: [{ id: 'l', name: 'Luz Cemig', amount: 0, kind: 'mensal', day: 25, paid: [] }, { id: 'g', name: 'Gás', amount: 0, kind: 'mensal', day: 26, paid: [] }],
    tx: [t('2026-10-25', 'CEMIG DISTRIBUICAO', -18000, 'moradia'), t('2026-11-25', 'CEMIG DISTRIBUICAO', -22000, 'moradia')] });
  const e = P.eventos(sv, HJ, 10);
  assert.deepEqual(e.itens.map(x => [x.nome, x.valor, x.estimado]), [['Luz Cemig', -20000, true]]); assert.deepEqual(e.semValor, ['Gás']);
  // Conta já paga pelo extrato (sem marcar paga): não entra.
  sv.tx.push(t('2026-12-21', 'CEMIG DISTRIBUICAO', -19000, 'moradia')); assert.equal(P.eventos(sv, HJ, 10).itens.length, 0);
});

test('ritmo, previsão do mês e mês virando', () => {
  const tx = [];
  for (const [m, v] of [['2026-09', 300000], ['2026-10', 310000], ['2026-11', 330000]]) tx.push(t(m + '-10', 'MERCADO', -v), t(m + '-05', 'SALARIO', 500000, '_receita'), t(m + '-06', 'PARC LOJA 3/10', -10000));
  tx.push(t('2026-12-05', 'SALARIO', 500000, '_receita'), t('2026-12-10', 'MERCADO', -100000));
  const st = estado({ tx, rules: [sal()] });
  const r = P.ritmo(st, HJ);
  assert.equal(r.fonte, 'auto'); assert.equal(r.meses, 3); assert.equal(r.dia, 10000, 'mediana de 300.000/30, 310.000/31 e 330.000/30 (sem as parcelas)');
  const pr = P.projecao(st, { hoje: HJ });
  assert.equal(pr.mes.entrou, 500000); assert.equal(pr.mes.saiu, 100000); assert.equal(pr.mes.diasRestantes, 11);
  assert.equal(pr.mes.diaADia, 10000 * 12); assert.equal(pr.mes.sobra, 500000 - 100000 - 10000 * 12);
  assert.ok(pr.serie[5].ritmo < pr.serie[5].fixo, 'a linha tracejada desconta o dia a dia');
  assert.equal(P.ritmo({ ...st, previsto: { ...st.previsto, ritmo: 'nenhum' } }, HJ).dia, 0);
  assert.equal(P.ritmo({ ...st, previsto: { ...st.previsto, ritmo: 90000 } }, HJ).dia, 3000);
  assert.equal(P.ritmo(estado(), HJ).fonte, 'sem-historico');
  // 31/12: último dia do mês; o salário é em janeiro.
  const v = P.projecao(st, { hoje: '2026-12-31' });
  assert.equal(v.mes.ym, '2026-12'); assert.equal(v.mes.diasRestantes, 0); assert.equal(v.salario, '2027-01-07');
  assert.equal(v.livre.dias, 7);
  // Sem nenhum dado: nada quebra.
  const vazio = P.projecao({ tx: [], accounts: [], imports: [], saldos: [], bills: [], recur: { rules: [], done: [], lotes: [] } }, { hoje: HJ });
  assert.equal(vazio.temSaldo, false); assert.equal(vazio.eventos.length, 0); assert.equal(vazio.mes, null); assert.deepEqual(P.candidatos({ tx: [], recur: { rules: [], done: [] } }, HJ, vazio), []);
});

test('guardar no dia do salário e "guardar o que sobrou"', () => {
  const st = estado({ rules: [sal()], plan: { save: 50000 } });
  const g = P.eventos(st, HJ, 40).itens.filter(e => e.tipo === 'guardar');
  assert.deepEqual(g.map(e => [e.date, e.valor]), [['2027-01-07', -50000]]);
  assert.equal(P.projecao(st, { hoje: HJ }).livre.sai, 0, 'o guardar do dia do salário sai do salário novo');
  st.previsto.guardar = false; assert.equal(P.eventos(st, HJ, 40).itens.some(e => e.tipo === 'guardar'), false);
  const sobra = estado({ tx: [t('2026-11-05', 'SALARIO', 500000, '_receita'), t('2026-11-10', 'MERCADO', -300000)], saldoData: '2026-12-04' });
  const c = P.candidatos(sobra, '2026-12-04').find(x => x.id === 'guardar');
  assert.ok(c && c.prio === 47 && /R\$ 2\.000/.test(c.texto) && c.tela === 'metas');
  assert.equal(P.candidatos(sobra, '2026-12-15').some(x => x.id === 'guardar'), false, 'só nos 10 primeiros dias');
});

test('foraDoNormal: categoria acima da mediana e cobrança mais cara', () => {
  const tx = [];
  for (const m of ['2026-08', '2026-09', '2026-10', '2026-11']) tx.push(t(m + '-03', 'NETFLIX.COM', -3990, 'lazer'), t(m + '-12', 'BAR', -20000, 'lazer'), t(m + '-15', 'MERCADO', -100000));
  tx.push(t('2026-12-03', 'NETFLIX.COM', -4490, 'lazer'), t('2026-12-12', 'BAR', -30000, 'lazer'), t('2026-12-14', 'BAR', -9000, 'lazer'), t('2026-12-15', 'MERCADO', -101000));
  const st = estado({ tx });
  const f = P.foraDoNormal(st, '2026-12');
  const cat = f.find(x => x.tipo === 'categoria'), cob = f.find(x => x.tipo === 'cobranca');
  assert.deepEqual([cat.id, cat.valor, cat.habitual, cat.dif], ['lazer', 43490, 23990, 19500]);
  assert.equal(f.filter(x => x.tipo === 'categoria').length, 1, 'mercado 1% acima não é fora do normal');
  assert.deepEqual([cob.desc, cob.valor, cob.habitual, cob.dif], ['NETFLIX.COM', 4490, 3990, 500]);
  assert.equal(f.some(x => x.tipo === 'cobranca' && /BAR/.test(x.desc)), false, 'duas no mês não é cobrança fixa');
  assert.deepEqual(P.foraDoNormal(estado({ tx: tx.slice(-4) }), '2026-12'), [], 'sem histórico, nada');
  const cs = P.candidatos(st, HJ);
  assert.ok(cs.some(c => c.prio === 41 && c.filtro === 'lazer')); assert.ok(cs.some(c => c.prio === 42 && c.params.destaque));
});

test('semana acima do ritmo', () => {
  const tx = [];
  for (const m of ['2026-09', '2026-10', '2026-11']) tx.push(t(m + '-10', 'MERCADO', -90000));
  tx.push(t('2026-12-15', 'MERCADO', -40000), t('2026-12-18', 'LOJA', -30000));
  const c = P.candidatos(estado({ tx }), HJ).find(x => x.id === 'semana');
  assert.ok(c && c.prio === 40, 'R$ 700 em 7 dias contra R$ 210 de costume');
});

test('hoje no fuso do aparelho e desempenho com 6.000 lançamentos', () => {
  process.env.TZ = 'America/Sao_Paulo';
  assert.equal(P.hoje(new Date('2027-01-07T23:30:00-03:00')), '2027-01-07', '23h30 em −03 ainda é hoje');
  const tx = [], cats = ['mercado', 'lazer', 'moradia', 'outros'];
  for (let i = 0; i < 6000; i++) { const d = new Date(Date.UTC(2026, 0, 1) + (i % 350) * 864e5).toISOString().slice(0, 10); tx.push(t(d, `LOJA ${i % 300} COMPRA`, -(1000 + (i * 37) % 50000), cats[i % 4])); }
  const st = estado({ tx, rules: [sal(), regra({ id: 'alu', desc: 'Aluguel', amount: -150000, day: 10 })], bills: Array.from({ length: 20 }, (_, i) => ({ id: 'b' + i, name: 'Conta ' + i, amount: 0, kind: 'mensal', day: i + 1, paid: [] })) });
  P.candidatos(st, HJ); // aquece
  const t0 = performance.now(); const pr = P.projecao(st, { hoje: HJ }); P.candidatos(st, HJ, pr); const ms = performance.now() - t0;
  assert.ok(ms < 50, `projeção + próximo passo em ${ms.toFixed(1)} ms`);
  assert.equal(pr.serie.length, 91);
});
