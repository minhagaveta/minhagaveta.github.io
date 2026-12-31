import test from 'node:test'; import assert from 'node:assert/strict';
import { emptyState, normalizeState } from '../js/state.js';
import * as AC from '../js/autonomo-calc.js';
import * as R from '../js/rendavaria-calc.js';
import * as P from '../js/plano.js';
import { tabela } from '../js/clt-calc.js';

const tx = (date, amount, cat, desc = 'x', extra = {}) => ({ id: `${date}|${cat}|${amount}|${desc}`, date, desc, amount, cat, account: 'Banco', fitid: '', importId: '', review: false, manual: false, ...extra });
const T26 = tabela(2026);
const calc = (o, T = T26) => AC.calculaMes(o, T);

/* ---------- Estado ---------- */
test('normaliza: lixo vira padrão, chaves autonomo e rendaVaria', () => {
  const n = AC.normaliza({ autonomo: { perfil: { mei: 1, pf: true }, mei: { abertura: '2027-13', atividade: 'x', pagos: ['2027-01', 'ruim', '2027-01'], teto2027: 'lc238', ibscbs: 99999, dasn: { 2026: true, abc: true } },
    origem: { a: 'mei', b: 'hack' }, regras: { 'uber trip': 'pf', 'Com Acento': 'mei', x: 'mei' }, carne: { dependentes: 2, meses: { '2027-01': { pf: 10000, inss: -5 }, ruim: { pf: 1 }, '2027-02': {} }, pagos: ['2027-01'] } },
    rendaVaria: { ativo: true, modo: 'nada', salario: -1, dia: 40, impostoPct: 12.5, centrosNegocio: ['transporte', '_receita'], colchao: { deps: [{ date: '2027-01-05', value: 5000 }, { date: 'x', value: 1 }, { date: '2027-01-06', value: 0 }] } } });
  const a = n.autonomo;
  assert.deepEqual(a.perfil, { visto: false, mei: false, pf: true, aluguel: false, exterior: false });
  assert.equal(a.mei.abertura, ''); assert.equal(a.mei.atividade, 'servico'); assert.deepEqual(a.mei.pagos, ['2027-01']); assert.equal(a.mei.teto2027, 'lc238'); assert.equal(a.mei.ibscbs, 0);
  assert.deepEqual(a.mei.dasn, { 2026: true }); assert.deepEqual(a.origem, { a: 'mei' }); assert.deepEqual(a.regras, { 'uber trip': 'pf' });
  assert.deepEqual(a.carne.meses, { '2027-01': { pf: 10000, aluguel: 0, exterior: 0, inss: 0, livro: 0, despAluguel: 0, pensao: 0 } }); assert.equal(a.carne.dependentes, 2);
  const rv = n.rendaVaria; assert.equal(rv.ativo, true); assert.equal(rv.modo, 'equilibrado'); assert.equal(rv.salario, 0); assert.equal(rv.dia, 0); assert.equal(rv.impostoPct, 0);
  assert.deepEqual(rv.centrosNegocio, ['transporte']); assert.equal(rv.colchao.deps.length, 1);
  // Passa pelo estado inteiro (extras-estado) e sobrevive a uma cópia
  const s = normalizeState({ autonomo: a, rendaVaria: rv }); assert.deepEqual(s.autonomo, a); assert.deepEqual(normalizeState(JSON.parse(JSON.stringify(s))).rendaVaria, s.rendaVaria);
  assert.deepEqual(emptyState().autonomo, AC.autonomoVazio()); assert.equal(emptyState().rendaVaria.ativo, false);
});

/* ---------- MEI ---------- */
const meiCom = (fat, { abertura = '', teto2027 = 'vigente', atividade = 'servico' } = {}) => {
  const s = emptyState(); s.autonomo.perfil.mei = true; Object.assign(s.autonomo.mei, { abertura, teto2027, atividade });
  s.tx = fat.map(([d, v], i) => tx(d, v, '_receita', 'PIX CLIENTE ' + i)); for (const t of s.tx) s.autonomo.origem[t.id] = 'mei'; return s;
};
test('teto do MEI: vigente, LC 238 a confirmar, proporcional e tolerância de 20%', () => {
  let s = meiCom([['2026-03-10', 8500000]]); let t = AC.teto(s, 2026);
  assert.equal(t.limite, 8100000); assert.equal(t.excesso, 400000); assert.equal(t.situacao, 'ate20'); assert.equal(t.limite20, 9720000); assert.equal(t.cor, 'laranja');
  assert.match(AC.seEstourar(t), /1º\/1\/2027/);
  // 2027 com padrão R$ 81 mil
  s = meiCom([['2027-02-10', 9000000]]); t = AC.teto(s, 2027); assert.equal(t.limite, 8100000); assert.equal(t.aConfirmar, false);
  // 2027 pela LC 238 (a confirmar)
  s = meiCom([['2027-02-10', 12000000]], { teto2027: 'lc238' }); t = AC.teto(s, 2027);
  assert.equal(t.limite, 11000000); assert.equal(t.aConfirmar, true); assert.equal(t.situacao, 'ate20'); assert.equal(t.excesso, 1000000); assert.equal(t.limite20, 13200000);
  s = meiCom([['2027-02-10', 13300000]], { teto2027: 'lc238' }); t = AC.teto(s, 2027); assert.equal(t.situacao, 'acima20'); assert.equal(t.cor, 'vermelho'); assert.match(AC.seEstourar(t), /1º\/1\/2027/);
  // Abertura em abril de 2027 (LC 238): 9 meses × R$ 9.166,67
  s = meiCom([], { abertura: '2027-04', teto2027: 'lc238' }); t = AC.teto(s, 2027); assert.equal(t.meses, 9); assert.equal(t.limite, 8250003); assert.equal(t.limite20, 9900004);
  // Abertura em abril de 2026 (vigente): 9 × 6.750
  s = meiCom([['2026-05-02', 4000000]], { abertura: '2026-04' }); t = AC.teto(s, 2026); assert.equal(t.limite, 6075000); assert.equal(t.cor, 'verde');
  assert.equal(AC.mesesNoAno('2028-01', 2027), 0); assert.equal(AC.teto(meiCom([], { abertura: '2028-01' }), 2027).cor, 'cinza');
  // Faixas de cor
  assert.equal(AC.teto(meiCom([['2026-01-02', 6480000]]), 2026).cor, 'verde'); assert.equal(AC.teto(meiCom([['2026-01-02', 6480100]]), 2026).cor, 'amarelo');
  // Faturamento fora do extrato conta
  s = meiCom([]); s.autonomo.mei.extra['2026-06'] = 100000; assert.equal(AC.teto(s, 2026).total, 100000);
});
test('marcação das entradas: regra automática, "não conta" e desfazer', () => {
  const s = emptyState(); s.tx = [tx('2026-11-03', 50000, '_receita', 'PIX RECEBIDO JOAO 123'), tx('2026-12-03', 70000, '_receita', 'PIX RECEBIDO JOAO 987'), tx('2026-12-04', 90000, '_receita', 'SALARIO EMPRESA')];
  const antes = AC.marca(s, s.tx[0], 'mei');
  assert.equal(AC.origemDe(s, s.tx[1]), 'mei', 'a próxima com o mesmo nome já vem marcada'); assert.equal(AC.origemDe(s, s.tx[2]), '');
  assert.equal(AC.faturamento(s, 2026).total, 120000);
  AC.desfazMarca(s, s.tx[0], antes); assert.equal(AC.origemDe(s, s.tx[1]), ''); assert.deepEqual(s.autonomo.regras, {});
  assert.throws(() => AC.marca(s, s.tx[0], 'hack'));
  assert.equal(AC.entradas(s).length, 3); assert.equal(AC.entradas(s)[0].t.desc, 'SALARIO EMPRESA');
});
test('DAS 2027 por atividade e vencimentos (dia 20 ou dia útil seguinte)', () => {
  const s = meiCom([]);
  const v = at => { s.autonomo.mei.atividade = at; return AC.das(s, '2027-01').valor; };
  assert.equal(v('comercio'), 8815); assert.equal(v('servico'), 9215); assert.equal(v('ambos'), 9315); assert.equal(v('caminhoneiro'), 21016);
  s.autonomo.mei.atividade = 'servico'; assert.equal(AC.das(s, '2026-12').valor, 8605, 'competência de dez/2026 ainda usa o mínimo de 2026');
  assert.equal(AC.das(s, '2026-12').venc, '2027-01-20'); assert.equal(AC.das(s, '2028-01').aConfirmar, true);
  s.autonomo.mei.ibscbs = 100; assert.equal(AC.das(s, '2027-03').valor, 9315); assert.equal(AC.das(s, '2026-11').valor, 8605, 'IBS/CBS só a partir de 2027');
  assert.equal(AC.vencimentoDAS('2027-01'), '2027-02-22'); assert.equal(AC.vencimentoDAS('2027-02'), '2027-03-22');
  assert.equal(AC.vencimentoDAS('2027-05'), '2027-06-21'); assert.equal(AC.vencimentoDAS('2027-10'), '2027-11-22');
  assert.equal(AC.dasn(s, 2026).prazo, '2027-05-31');
  // DAS em aberto e "paguei"
  const ab = AC.dasAbertos(s, '2027-03-10').map(d => d.ym); assert.ok(ab.includes('2027-01') && ab.includes('2027-02') && !ab.includes('2027-03'));
  assert.equal(AC.alternaPago(s.autonomo.mei.pagos, '2027-01'), true); assert.ok(!AC.dasAbertos(s, '2027-03-10').some(d => d.ym === '2027-01'));
  assert.equal(AC.alternaPago(s.autonomo.mei.pagos, '2027-01'), false);
  // Competências desde a abertura
  s.autonomo.mei.abertura = '2027-04'; assert.deepEqual(AC.competencias(s, 2027, '2027-06'), ['2027-04', '2027-05', '2027-06']); assert.deepEqual(AC.competencias(s, 2026), []);
});

/* ---------- Carnê-leão ---------- */
test('carnê-leão: tabela mensal, redução da Lei 15.270 e escolha automática', () => {
  let c = calc({ pf: 600000, inss: 120000, livro: 80000, dependentes: 1 });
  assert.equal(c.base, 381041); assert.equal(c.tabela, 18185); assert.equal(c.reducao, 17975); assert.equal(c.imposto, 210); assert.equal(c.metodo, 'deducoes');
  assert.equal(c.outro.imposto, 39454); assert.equal(c.gera, false); assert.equal(c.passa, 210);
  c = calc({ pf: 500000 }); assert.equal(c.metodo, 'simplificado'); assert.equal(c.imposto, 0); assert.equal(c.outro.imposto, 15338);
  c = calc({ pf: 700000 }); assert.equal(c.tabela, 84929); assert.equal(c.reducao, 4661); assert.equal(c.imposto, 80268);
  c = calc({ aluguel: 300000, despAluguel: 40000 }); assert.equal(c.imposto, 0);
  c = calc({ aluguel: 800000 }); assert.equal(c.imposto, 112429); assert.equal(c.metodo, 'simplificado'); assert.equal(c.reducao, 0);
  c = calc({ pf: 100000, livro: 150000 }); assert.equal(c.deducoes.livro, 100000); assert.equal(c.sobraLivro, 50000, 'livro-caixa maior que a receita passa adiante');
  assert.equal(calc({}).imposto, 0);
});
test('carnê-leão: ano, acumulado abaixo de R$ 10, sobra do livro-caixa e vencimento', () => {
  const s = emptyState(); s.autonomo.perfil.pf = true; s.autonomo.carne.dependentes = 1;
  s.autonomo.carne.meses['2027-01'] = { pf: 600000, inss: 120000, livro: 80000 };
  s.autonomo.carne.meses['2027-02'] = { pf: 600000, inss: 120000, livro: 80000 };
  s.autonomo.carne.meses['2027-03'] = { pf: 100000, livro: 300000 };
  s.autonomo.carne.meses['2027-04'] = { pf: 300000 };
  const A = AC.carneAno(s, 2027, '2027-04'), [j, f, m, a] = A.meses;
  assert.equal(j.aPagar, 0); assert.equal(j.passa, 210); assert.equal(f.devido, 420); assert.equal(f.passa, 420); assert.equal(m.sobraLivro, 200000);
  assert.equal(a.deducoes.livro, 200000, 'a sobra do livro-caixa de março abate em abril'); assert.equal(A.provisorio, true);
  assert.equal(j.venc, '2027-02-26'); assert.equal(AC.vencimentoCarne('2026-12'), '2027-01-29');
  // Lançamento marcado como aluguel entra
  s.tx = [tx('2027-05-10', 800000, '_receita', 'ALUGUEL APTO')]; AC.marca(s, s.tx[0], 'aluguel');
  const mai = AC.carneMes(s, '2027-05'); assert.equal(mai.aluguel, 800000); assert.equal(mai.imposto, 112429); assert.equal(mai.acumulado, 420, 'os R$ 4,20 abaixo de R$ 10 entram aqui'); assert.equal(mai.aPagar, 112849); assert.equal(mai.gera, true);
});

/* ---------- Lembretes ---------- */
test('lembretes: DAS, carnê-leão, DASN e dia de se pagar, com o modo discreto', () => {
  const s = meiCom([['2027-01-10', 300000]]); s.autonomo.perfil.pf = true; s.autonomo.carne.meses['2027-01'] = { pf: 800000 };
  const l = AC.lembretes(s, '2027-02-01', '2027-02-28');
  const das = l.filter(x => x.tipo === 'das'); assert.deepEqual(das.map(x => x.data), ['2027-02-19', '2027-02-22']); assert.match(das[1].texto, /R\$ 92,15/);
  const cl = l.filter(x => x.tipo === 'carneleao'); assert.deepEqual(cl.map(x => x.data), ['2027-02-21', '2027-02-25']); assert.match(cl[0].texto, /0190/);
  assert.ok(l.every(x => x.tela === 'autonomo' && x.tag && x.titulo));
  const d = AC.lembretes(s, '2027-02-01', '2027-02-28', { discreto: true }); assert.ok(d.every(x => !/R\$/.test(x.texto)));
  s.autonomo.mei.pagos.push('2027-01'); assert.equal(AC.lembretes(s, '2027-02-01', '2027-02-28').filter(x => x.tipo === 'das').length, 0);
  const maio = AC.lembretes(s, '2027-05-01', '2027-05-31').filter(x => x.tipo === 'mei'); assert.deepEqual(maio.map(x => x.data), ['2027-05-15', '2027-05-30']);
  s.autonomo.mei.dasn[2026] = true; assert.equal(AC.lembretes(s, '2027-05-01', '2027-05-31').filter(x => x.tipo === 'mei').length, 0);
  assert.deepEqual(AC.lembretes(emptyState(), '2027-01-01', '2027-12-31'), []);
});

/* ---------- Salário seguro ---------- */
const MESES = [300000, 420000, 250000, 500000, 380000, 310000, 0, 450000, 290000, 360000, 400000, 330000];
const comMeses = (vals = MESES, ano = 2026) => { const s = emptyState(); s.tx = vals.flatMap((v, i) => { const ym = `${ano}-${String(i + 1).padStart(2, '0')}`; return [tx(ym + '-05', -10000, 'lazer'), ...(v ? [tx(ym + '-10', v, '_receita', 'CLIENTE')] : [])]; }); return s; };
test('salário seguro: os três jeitos, falta máxima e meta do colchão', () => {
  const s = comMeses(), g = R.sugestoes(s, '2027-01-15');
  assert.equal(g.ok, true); assert.equal(g.n, 12); assert.equal(g.k, 3);
  assert.equal(g.modos.cauteloso.valor, 0, 'mês com receita zero é o pior mês');
  assert.equal(g.modos.equilibrado.valor, 180000); // (0 + 2.500 + 2.900) / 3 = 1.800
  assert.equal(g.modos.media.valor, 330000); // média 3.325,00, arredondada para baixo em R$ 50
  // Tirando o mês zero da conta, a sugestão muda
  s.rendaVaria.foraDaBase = ['2026-07']; const g2 = R.sugestoes(s, '2027-01-15'); assert.equal(g2.n, 11); assert.equal(g2.modos.cauteloso.valor, 250000);
  assert.equal(g2.modos.equilibrado.valor, 280000); // k = 3: (2.500 + 2.900 + 3.000)/3 = 2.800
  // Gastos do trabalho e % de impostos
  s.rendaVaria.centrosNegocio = ['lazer']; s.rendaVaria.impostoPct = 10; assert.equal(R.rendaDoMes(s, '2026-01').L, Math.floor((300000 - 10000) * 0.9));
  assert.equal(R.rendaDoMes(s, '2026-07').L, 0, 'gasto maior que a entrada: zero');
  // Mês atual nunca entra; menos de 3 meses não sugere
  assert.equal(R.sugestoes(comMeses([300000, 400000, 500000], 2027), '2027-03-10').n, 2); assert.equal(R.sugestoes(comMeses([300000, 400000, 500000], 2027), '2027-03-10').ok, false);
  // Falta máxima confere com a força bruta
  for (let k = 0; k < 200; k++) {
    const L = Array.from({ length: 1 + (k % 12) }, () => Math.floor(Math.random() * 500000)), S = Math.floor(Math.random() * 500000);
    let bruta = 0; for (let i = 0; i < L.length; i++) for (let j = i; j < L.length; j++) bruta = Math.max(bruta, L.slice(i, j + 1).reduce((a, x) => a + S - x, 0));
    assert.equal(R.faltaMaxima(L, S), bruta);
  }
  assert.equal(R.metaColchao(300000, 100000), 450000); assert.equal(R.metaColchao(300000, 700050), 710000);
  assert.equal(R.mesesQueFaltaria([100, 50, 200], 100, 0), 1); assert.equal(R.mesesQueFaltaria([100, 50, 200], 100, 60), 0);
  // Normaliza de "não conta": reembolso marcado fica fora da renda
  const s3 = comMeses(); s3.autonomo.origem[s3.tx.find(t => t.amount === 500000).id] = 'fora'; assert.equal(R.rendaDoMes(s3, '2026-04').R, 0);
});
test('colchão e dia de se pagar', () => {
  const s = comMeses(); s.rendaVaria.salario = 300000; s.rendaVaria.ativo = true; s.rendaVaria.dia = 5;
  const seg = R.salarioSeguro(s, '2027-01-15'); assert.equal(seg.valor, 300000); assert.equal(seg.manual, true);
  // Dezembro: 3.300 → guardar 300
  let d = R.diaDePagar(s, '2027-01', '2027-01-15'); assert.equal(d.renda, 330000); assert.equal(d.D, 30000); assert.equal(d.guardar, 30000); assert.equal(d.data, '2027-01-05');
  const x = R.movimenta(s.rendaVaria, { date: '2027-01-05', value: d.guardar, ym: '2027-01' }); assert.equal(R.saldoColchao(s.rendaVaria), 30000); assert.ok(R.diaDePagar(s, '2027-01', '2027-01-15').resolvido);
  R.desfazMovimento(s.rendaVaria, x, '2027-01'); assert.equal(R.saldoColchao(s.rendaVaria), 0); assert.ok(!R.diaDePagar(s, '2027-01', '2027-01-15').resolvido);
  // Mês fraco: tirar até o saldo, o resto falta
  R.movimenta(s.rendaVaria, { date: '2027-01-05', value: 50000 }); d = R.diaDePagar(s, '2026-08', '2027-01-15'); // julho = 0
  assert.equal(d.tirar, 50000); assert.equal(d.falta, 250000);
  assert.throws(() => R.movimenta(s.rendaVaria, { date: '2027-01-06', value: 0 }));
  R.movimenta(s.rendaVaria, { date: '2027-01-06', value: -999999 }); assert.equal(R.saldoColchao(s.rendaVaria), 0, 'a retirada não passa do saldo');
  // Depósito não passa da meta: excedente
  s.rendaVaria.saldoInicial = seg.meta - 10000; d = R.diaDePagar(s, '2026-05', '2027-01-15'); // abril = 5.000 → D = 2.000
  assert.equal(d.guardar, 10000); assert.equal(d.excedente, 190000);
  // Revisão
  assert.equal(R.revisao({ ...s, rendaVaria: { ...s.rendaVaria, saldoInicial: 0, colchao: { deps: [] }, revisado: '' } }, '2027-01-15').tipo, 'baixar');
});
test('plano do mês: renda "segura" e gastos do trabalho fora do gasto pessoal', () => {
  const s = comMeses(); s.tx.push(tx('2027-01-08', 200000, '_receita', 'CLIENTE'), tx('2027-01-09', -40000, 'transporte', 'POSTO'), tx('2027-01-09', -30000, 'moradia', 'LUZ'));
  s.plan.method = 'r503020';
  assert.equal(P.rendaBase(s, '2027-01').origem, 'mes');
  s.rendaVaria.ativo = true; s.rendaVaria.salario = 300000;
  const rb = P.rendaBase(s, '2027-01'); assert.deepEqual(rb, { valor: 300000, origem: 'segura' }); assert.equal(P.ORIGEM_RENDA.segura, 'salário seguro');
  s.plan.income = 100000; assert.equal(P.rendaBase(s, '2027-01').origem, 'informada', 'a renda digitada vem antes'); s.plan.income = 0;
  s.rendaVaria.centrosNegocio = ['transporte'];
  const r = P.planoDoMes(s, '2027-01'); assert.equal(r.gasto, 30000); assert.equal(r.trabalho, 40000); assert.equal(r.receitas, 160000); assert.equal(r.sobra, 130000, 'a sobra do mês não muda');
  const k = P.planoDoMes(s, '2027-01', 'kakebo'); assert.equal(k.semanas.flatMap(w => Object.values(w)).reduce((a, b) => a + b, 0), 30000);
  s.rendaVaria.ativo = false; assert.equal(P.planoDoMes(s, '2027-01').gasto, 70000);
});
test('modo crise: só o essencial e volta ao plano anterior ao desligar', () => {
  const s = comMeses(); s.tx.push(...['07', '08', '09', '10'].map(m => tx(`2026-${m}-03`, -110000, 'moradia')), tx('2026-11-03', -100000, 'moradia'), tx('2026-12-03', -120000, 'moradia'), tx('2026-12-04', -50000, 'alimentacao'), tx('2027-01-03', -60000, 'lazer'), tx('2027-01-04', -90000, 'moradia'));
  s.plan.method = 'kakebo'; P.usarMetodo(s, 'pague'); s.tools.debts = [{ id: 'd', name: 'Cartão', balance: 100000, rate: 300, min: 15000 }];
  const antes = JSON.stringify({ plan: s.plan, planCustom: s.planCustom });
  assert.equal(P.emCrise(s), false); assert.equal(P.planoDoMes(s, '2027-01').crise, null);
  s.pouso = { crise: { ativo: true, desde: '2027-01-02' } };
  assert.equal(P.emCrise(s), true); assert.equal(P.metodoAtual(s), 'pague', 'o método fica guardado');
  const c = P.planoCrise(s, '2027-01', '2027-01');
  assert.ok(c.linhas.some(l => l.chave === 'moradia' && l.real === 90000 && l.alvo === 110000)); assert.ok(!c.linhas.some(l => l.chave === 'lazer'));
  assert.equal(c.fora[0].chave, 'lazer'); assert.equal(c.dividas, 15000); assert.equal(c.total, c.essencial + 15000); assert.equal(c.desde, '2027-01-02');
  assert.ok(P.planoDoMes(s, '2027-01').crise);
  P.desligaCrise(s); assert.equal(s.pouso.crise.ativo, false); assert.equal(s.pouso.crise.desde, '2027-01-02');
  assert.equal(JSON.stringify({ plan: s.plan, planCustom: s.planCustom }), antes); assert.equal(P.metodoAtual(s), 'pague');
  P.desligaCrise({}); // sem pouso: não quebra
});
