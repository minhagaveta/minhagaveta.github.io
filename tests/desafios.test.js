import test from 'node:test'; import assert from 'node:assert/strict';
import * as C from '../js/desafios-calc.js';
import * as M from '../js/metas-calc.js';
import { normalizeState, emptyState } from '../js/state.js';

let n = 0;
const tx = (date, amount, desc = 'COMPRA', cat = 'outros', x = {}) => ({ id: 't' + ++n, date, desc, amount, cat, account: 'Conta', ...x });
/** Um lançamento qualquer por dia (pão, R$ 8) entre de e ate: cobre o período sem ser delivery. */
const cobre = (de, ate, cat = 'alimentacao') => { const out = []; for (let d = de; d <= ate; d = soma(d, 1)) out.push(tx(d, -800, 'PADARIA', cat)); return out; };
const soma = (d, k) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10) + k)).toISOString().slice(0, 10);
const est = (o = {}) => normalizeState({ ...emptyState(), ...o });
const ativo = (s, o) => { s.desafios.ativo = C.normaliza({ desafios: { ativo: o } }).desafios.ativo; return s.desafios.ativo; };

test('normaliza: vazio, cópia antiga, lixo, modelo desconhecido, datas e valores inválidos', () => {
  assert.deepEqual(C.normaliza({}).desafios, C.desafiosVazio());
  assert.deepEqual(C.normaliza(null).desafios, C.desafiosVazio());
  assert.deepEqual(C.normaliza({ desafios: 'x' }).desafios, C.desafiosVazio());
  const N = a => C.normaliza({ desafios: { ativo: a } }).desafios.ativo;
  assert.equal(N({ modelo: 'bets', ini: '2027-01-01' }), null, 'modelo desconhecido');
  assert.equal(N({ modelo: 'delivery', ini: '2027-02-30' }), null, 'data inválida');
  assert.deepEqual(N({ modelo: 'delivery', ini: '2027-01-10', fim: '2027-01-01' }), { modelo: 'delivery', ini: '2027-01-10', fim: '2027-02-08', folgas: 2, centros: [], valor: 0 }, 'fim antes do início vira 30 dias');
  assert.equal(N({ modelo: 'delivery', ini: '2027-01-01', fim: '2027-03-01' }).fim, '2027-01-30', 'mais de 30 dias volta para 30');
  assert.equal(N({ modelo: 'guardar', ini: '2027-01-01', fim: '2027-01-14', valor: -5 }).valor, 500, 'valor negativo vira o padrão de R$ 5');
  assert.equal(N({ modelo: 'guardar', ini: '2027-01-01', fim: '2027-01-14', valor: 50 }).valor, C.VALOR_MIN, 'abaixo de R$ 2 sobe para o mínimo');
  assert.equal(N({ modelo: 'guardar', ini: '2027-01-01', fim: '2027-01-14', valor: 999999 }).valor, C.VALOR_MAX);
  assert.equal(N({ modelo: 'guardar', ini: '2027-01-01', fim: '2027-01-14', valor: 500 }).folgas, 2);
  assert.equal(N({ modelo: 'semana', ini: '2027-01-04', centros: ['lazer'] }).folgas, 1);
  assert.equal(N({ modelo: 'semana', ini: '2027-01-04', centros: [] }), null, 'semana sem centro não mede nada');
  assert.equal(N({ modelo: 'centro', ini: '2027-01-04', centros: ['<x>'] }), null);
  assert.deepEqual(N({ modelo: 'pague', ini: '2027-02-17', valor: 50000 }), { modelo: 'pague', ini: '2027-02-01', fim: '2027-02-28', folgas: 0, centros: [], valor: 50000 }, 'pague-se primeiro dura o mês');
  const x = C.normaliza({ tx: [{ id: 'a' }], desafios: { hist: [{ modelo: 'delivery', ini: '2027-01-01', fim: '2026-12-01' }, { modelo: 'zz', ini: '2027-01-01', fim: '2027-01-30' }, { modelo: 'semana', ini: '2027-01-04', fim: '2027-01-10', ok: true, enc: true, economia: -3, dias: 7, cumpridos: 99 }],
    delivery: ['  iFood ', 'IFOOD', 'x', 'Zé Delivery'], excluidos: ['a', 'sumiu', 5] } }).desafios;
  assert.equal(x.hist.length, 1); assert.equal(x.hist[0].ok, false, 'encerrado nunca é ok'); assert.equal(x.hist[0].economia, 0); assert.equal(x.hist[0].cumpridos, 7);
  assert.deepEqual(x.delivery, ['ifood', 'ze delivery']); assert.deepEqual(x.excluidos, ['a'], 'lançamento apagado sai da lista');
  const muitos = C.normaliza({ desafios: { hist: Array.from({ length: 40 }, (_, i) => ({ modelo: 'semana', ini: soma('2026-01-01', i * 8), fim: soma('2026-01-07', i * 8), dias: 7 })) } }).desafios.hist;
  assert.equal(muitos.length, C.MAX_HIST);
});

test('o estado do app tem a chave desafios e ela sobrevive ao normalizar', () => {
  assert.deepEqual(emptyState().desafios, C.desafiosVazio());
  const s = normalizeState({ ...emptyState(), desafios: { ativo: { modelo: 'delivery', ini: '2027-01-05' } } });
  assert.equal(s.desafios.ativo.fim, '2027-02-03');
  assert.deepEqual(normalizeState({ tx: [] }).desafios, C.desafiosVazio(), 'cópia antiga sem desafios');
});

test('sem dados não é sucesso: dia sem extrato fica aguardando e o desafio não conclui', () => {
  const s = est({ tx: [tx('2026-12-10', -5000, 'MERCADO')] }), a = ativo(s, { modelo: 'delivery', ini: '2027-01-01' });
  const p = C.progresso(s, a, '2027-01-10');
  assert.equal(p.dia, 10); assert.equal(p.aguarda, 10); assert.equal(p.cumpridos, 0); assert.equal(p.ok, false);
  const fim = C.progresso(s, a, '2027-02-05');
  assert.equal(fim.terminou, true); assert.equal(fim.completo, false); assert.equal(fim.ok, false);
  assert.equal(C.conclui(s, '2027-02-05'), null, 'hist só grava com o período coberto'); assert.ok(s.desafios.ativo);
});

test('mês sem delivery: folgas, deslizes, estorno, "isto foi mercado", economia e extrato tardio', () => {
  // Histórico: R$ 300, R$ 280 e R$ 260 de delivery nos 3 meses anteriores -> normal R$ 280.
  const hist = [['2026-10', 30000], ['2026-11', 28000], ['2026-12', 26000]].flatMap(([m, v]) => [tx(m + '-05', -v / 2, 'IFOOD *PEDIDO'), tx(m + '-20', -v / 2, 'Rappi Brasil'), tx(m + '-28', -1000, 'PADARIA')]);
  const s = est({ tx: [...hist, ...cobre('2027-01-01', '2027-01-30')] }), a = ativo(s, { modelo: 'delivery', ini: '2027-01-01' });
  let p = C.progresso(s, a, '2027-01-09');
  assert.equal(p.cumpridos, 9); assert.equal(p.folgasRestam, 2); assert.equal(C.fraseAgora(p), 'Dia 9 de 30 · 2 folgas sobrando');
  s.tx.push(tx('2027-01-05', -4500, 'IFOOD *PEDIDO'));
  p = C.progresso(s, a, '2027-01-09'); assert.equal(p.folgasUsadas, 1); assert.equal(C.fraseAgora(p), 'Dia 9 de 30 · 1 folga sobrando'); assert.equal(p.dias[4].st, 'folga');
  // Estorno no mesmo dia anula; em outro dia, não.
  s.tx.push(tx('2027-01-12', -3000, 'UBER EATS'), tx('2027-01-12', 3000, 'ESTORNO UBER EATS', '_receita'));
  s.tx.push(tx('2027-01-15', -2000, 'AIQFOME'), tx('2027-01-16', 2000, 'ESTORNO AIQFOME', '_receita'));
  p = C.progresso(s, a, '2027-01-20'); assert.equal(p.dias[11].st, 'ok', 'estorno no mesmo dia'); assert.equal(p.dias[14].st, 'folga', 'estorno em outro dia não desconta');
  s.tx.push(tx('2027-01-18', -2500, 'Zé Delivery'), tx('2027-01-22', -3900, 'IFOOD MERCADO'));
  p = C.progresso(s, a, '2027-01-25'); assert.equal(p.fora, 2); assert.equal(p.folgasRestam, 0); assert.equal(p.cumpridos, 23);
  // "Isto foi mercado" tira o lançamento.
  s.desafios.excluidos.push(s.tx.at(-1).id);
  p = C.progresso(s, a, '2027-01-25'); assert.equal(p.fora, 1); assert.equal(p.cumpridos, 24);
  // Fim: com o mês coberto conclui; resultado diz "29 de 30 dias", nunca "falhou".
  const f = C.progresso(s, a, '2027-01-31');
  assert.equal(f.completo, true); assert.equal(f.ok, false); assert.equal(f.cumpridos, 29); assert.equal(f.normal, 28000);
  assert.equal(f.gasto, 4500 + 2000 + 2500); assert.equal(f.economia, 28000 - 9000);
  assert.match(C.fraseResultado(f, v => 'R$ ' + v / 100), /29 de 30 dias/); assert.doesNotMatch(C.fraseResultado(f, String), /falh/i);
  // Extrato tardio: antes de concluir, um lançamento novo muda o resultado.
  s.tx.push(tx('2027-01-29', -1000, 'KEETA'));
  assert.equal(C.progresso(s, a, '2027-01-31').fora, 2);
  const r = C.conclui(s, '2027-01-31');
  assert.equal(s.desafios.ativo, null); assert.equal(r.cumpridos, 28); assert.equal(r.ok, false); assert.deepEqual(C.ofertaCofre(s), r);
});

test('desafio cumprido com folgas conta para a conquista; lançamento sem hora e virada do ano', () => {
  const s = est({ tx: cobre('2026-12-20', '2027-01-20') }), a = ativo(s, { modelo: 'delivery', ini: '2026-12-20' });
  assert.equal(a.fim, '2027-01-18', 'atravessa o ano');
  s.tx.push(tx('2026-12-31', -6000, 'IFOOD'), tx('2027-01-01', -3000, 'Rappi'));
  const p = C.progresso(s, a, '2027-01-19'); assert.equal(p.completo, true); assert.equal(p.ok, true, 'duas folgas cobrem dois deslizes'); assert.equal(p.cumpridos, 30);
  assert.ok(!M.marcos(s, [3, 6], '2027-01-19').has('desafio-1'));
  C.conclui(s, '2027-01-19'); assert.ok(M.marcos(s, [3, 6], '2027-01-19').has('desafio-1'));
  assert.equal(C.ofertaCofre(s), null, 'sem histórico não há economia para guardar');
});

test('semana sem gastar à toa: centros padrão, automáticos e contas a vencer não contam', () => {
  const s = est({ tx: cobre('2027-01-04', '2027-01-12'), bills: [{ id: 'b', name: 'Netflix', amount: 5590, kind: 'mensal', day: 6 }] });
  assert.deepEqual(C.centrosSemana(s), ['lazer', 'outros']);
  s.plan.method = 'r503020';
  const grupoDe = (st, m, c) => ({ lazer: 'desejos', assinaturas: 'desejos', outros: 'desejos' })[c] || 'necessidades';
  assert.deepEqual(C.centrosSemana(s, grupoDe), ['lazer', 'assinaturas', 'outros']);
  const a = ativo(s, { modelo: 'semana', ini: '2027-01-04', centros: ['lazer', 'outros'] });
  s.tx.push(tx('2027-01-05', -2000, 'TAXA AUTOMATICA', 'outros', { src: 'auto' }), tx('2027-01-06', -5590, 'NETFLIX.COM', 'outros'), tx('2027-01-07', -3000, 'CINEMA', 'lazer'));
  const p = C.progresso(s, a, '2027-01-12');
  assert.equal(p.total, 7); assert.equal(p.gasto, 3000); assert.equal(p.folgasUsadas, 1); assert.equal(p.ok, true);
});

test('guardar por dia: depósitos de uma vez, folga e caixinhas; pague-se primeiro até o dia 5', () => {
  const s = est({ goals: { reserve: { deposits: [] }, list: [{ id: 'm', name: 'Viagem', target: 100000, deposits: [] }] }, anuais: { list: [] } });
  const a = ativo(s, { modelo: 'guardar', ini: '2027-01-01', fim: '2027-01-07', valor: 500 });
  let p = C.progresso(s, a, '2027-01-03'); assert.equal(p.cumpridos, 1, 'só folga'); assert.equal(p.folgasUsadas, 1); assert.equal(p.fora, 2);
  s.goals.list[0].deposits.push({ id: 'd1', date: '2027-01-03', value: 1500 });
  p = C.progresso(s, a, '2027-01-03'); assert.equal(p.cumpridos, 3); assert.equal(p.fora, 0);
  s.goals.reserve.deposits.push({ id: 'd2', date: '2027-01-07', value: 1500 }, { id: 'd3', date: '2027-01-07', value: -900 });
  p = C.progresso(s, a, '2027-01-08'); assert.equal(p.guardado, 3000); assert.equal(p.cumpridos, 7, '6 dias guardados + 1 folga'); assert.equal(p.ok, true);
  assert.equal(C.ofertaCofre({ desafios: { hist: [C.conclui(s, '2027-01-08')] } }), null, 'guardar por dia já está guardado');
  const b = ativo(s, { modelo: 'pague', ini: '2027-02-01', valor: 40000 });
  s.goals.reserve.deposits.push({ id: 'd4', date: '2027-02-06', value: 40000 });
  assert.equal(C.progresso(s, b, '2027-03-01').ok, false, 'depósito depois do dia 5 não vale');
  s.goals.reserve.deposits.push({ id: 'd5', date: '2027-02-05', value: 40000 });
  const q = C.progresso(s, b, '2027-03-01'); assert.equal(q.ok, true); assert.equal(q.total, 28, 'fevereiro de 28 dias');
});

test('menos em um centro: exige 2 meses e compara com 80% do normal', () => {
  const s = est({ tx: [tx('2026-12-10', -60000, 'RESTAURANTE', 'lazer'), tx('2026-12-28', -100, 'X')] });
  let a = ativo(s, { modelo: 'centro', ini: '2027-01-01', fim: '2027-01-30', centros: ['lazer'] });
  s.tx.push(...cobre('2027-01-01', '2027-01-31'));
  assert.equal(C.progresso(s, a, '2027-01-31').ok, false, 'um mês só de histórico');
  s.tx.push(tx('2026-11-10', -60000, 'RESTAURANTE', 'lazer'));
  s.tx.push(tx('2027-01-15', -40000, 'RESTAURANTE', 'lazer'));
  let p = C.progresso(s, a, '2027-01-31'); assert.equal(p.normal, 60000); assert.equal(p.limite, 48000); assert.equal(p.ok, true); assert.equal(p.economia, 20000);
  s.tx.push(tx('2027-01-20', -10000, 'BAR', 'lazer'));
  p = C.progresso(s, a, '2027-01-31'); assert.equal(p.ok, false); assert.match(C.fraseResultado(p, String), /limite era/);
});

test('começar, encerrar sem culpa, desfazer e guardar a economia', () => {
  const s = est({ goals: { reserve: { deposits: [] }, list: [] } });
  assert.throws(() => C.comecar(s, { modelo: 'guardar', ini: '2027-01-01', valor: 100 }), /R\$ 2 e R\$ 50/);
  C.comecar(s, { modelo: 'delivery', ini: '2027-01-04' });
  assert.throws(() => C.comecar(s, { modelo: 'semana', ini: '2027-01-04', centros: ['lazer'] }), /Já há um desafio/);
  const x = C.encerra(s, '2027-01-08'); assert.equal(s.desafios.ativo, null); assert.equal(x.r.enc, true); assert.equal(x.r.ok, false); assert.equal(x.r.fim, '2027-01-08');
  C.desfazEncerra(s, x); assert.equal(s.desafios.ativo.ini, '2027-01-04'); assert.equal(s.desafios.hist.length, 0);
  const antes = C.encerra(s, '2027-01-02'); assert.equal(antes.r, null, 'encerrar antes de começar não deixa registro');
  const r = { modelo: 'delivery', economia: 28000, cofre: '' }; s.desafios.hist.push(r);
  const g = C.guardaEconomia(s, r, 'reserva', '2027-02-01', 'dep1');
  assert.deepEqual(s.goals.reserve.deposits, [{ id: 'dep1', date: '2027-02-01', value: 28000 }]); assert.equal(r.cofre, 'sim'); assert.equal(g.dep.id, 'dep1');
  assert.throws(() => C.guardaEconomia(s, r, 'nada'), /Escolha onde/);
});

test('datas de início: hoje, próxima segunda e dia 1; pague-se primeiro', () => {
  assert.deepEqual(C.inicios('delivery', '2027-01-13').map(x => x[1]), ['2027-01-13', '2027-01-18', '2027-02-01']);
  assert.deepEqual(C.inicios('delivery', '2027-01-25').map(x => x[1]), ['2027-01-25', '2027-02-01'], 'segunda que cai no dia 1 aparece uma vez');
  assert.deepEqual(C.inicios('semana', '2027-12-29').map(x => x[1]), ['2027-12-29', '2028-01-03', '2028-01-01']);
  assert.deepEqual(C.inicios('pague', '2027-01-04').map(x => x[1]), ['2027-01-01', '2027-02-01']);
  assert.deepEqual(C.inicios('pague', '2027-01-06').map(x => x[1]), ['2027-02-01']);
});

test('conquistas: reserva de 3 e 6 meses, dívida quitada, mês no azul e três meses no plano', () => {
  const ess = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'].map(m => tx(m + '-10', -100000, 'ALUGUEL', 'moradia'));
  const s = est({ tx: ess, goals: { reserve: { deposits: [{ id: 'r', date: '2026-12-01', value: 300000 }], source: 'cofrinho', months: 6 }, list: [] } });
  let v = M.marcos(s, [3, 6], '2027-01-10'); assert.ok(v.has('reserva-3')); assert.ok(!v.has('reserva-6'));
  s.goals.reserve.deposits.push({ id: 'r2', date: '2027-01-02', value: 300000 });
  v = M.marcos(s, [3, 6], '2027-01-10'); assert.ok(v.has('reserva-6') && v.has('reserva-completa'));
  assert.ok(!v.has('divida-quitada'));
  s.tools.debts = [{ id: 'd', name: 'Cartão', balance: 0, rate: 0, min: 0, quitada: '2027-01-05' }];
  assert.ok(M.marcos(s, [3, 6], '2027-01-10').has('divida-quitada'));
  const e = est({ emprestimos: { pessoas: [{ id: 'p', nome: 'Ana' }], regs: [{ id: 'g', pessoa: 'p', tipo: 'peguei', valor: 50000, data: '2026-11-01', movs: [{ id: 'm', valor: 50000, data: '2027-01-02' }] }] } });
  assert.ok(M.marcos(e, [3, 6], '2027-01-10').has('divida-quitada'), 'empréstimo pego devolvido');
  // Mês no azul: dezembro coberto do começo ao fim, com receita maior que os gastos.
  const az = est({ tx: [tx('2026-12-02', 500000, 'SALARIO', '_receita'), tx('2026-12-27', -200000, 'ALUGUEL', 'moradia'), tx('2026-11-15', -10, 'X')] });
  assert.ok(C.mesAzul(az, '2026-12', '2027-01-10')); assert.ok(!C.mesAzul(az, '2026-11', '2027-01-10'), 'novembro sem o começo do mês');
  assert.ok(!C.mesAzul(az, '2027-01', '2027-01-10'), 'mês em andamento não conta');
  assert.ok(C.conquistasDosMeses(az, { hoje: '2027-01-10' }).has('mes-azul'));
  // Três meses seguidos no plano (plano injetado: kakebo sem estouro).
  const pl = est({ tx: ['2026-09', '2026-10', '2026-11', '2026-12'].flatMap(m => [tx(m + '-02', 500000, 'SALARIO', '_receita'), tx(m + '-26', -100000, 'ALUGUEL', 'moradia')]) });
  const planoDe = ym => ({ metodo: 'kakebo', disponivel: 400000, gasto: 100000, resta: ym === '2026-10' ? -5000 : 300000, meta: 0 });
  assert.ok(!C.conquistasDosMeses(pl, { hoje: '2027-01-10', planoDe }).has('tres-no-plano'), 'outubro estourou: só 2 seguidos');
  assert.ok(C.conquistasDosMeses(pl, { hoje: '2027-01-10', planoDe: () => planoDe('x') }).has('tres-no-plano'));
  assert.ok(!C.conquistasDosMeses(pl, { hoje: '2027-01-10', planoDe: () => null }).has('tres-no-plano'), 'sem método não conta');
  assert.deepEqual(C.registraConquistas({ ...pl, demo: true }, ['mes-azul']), [], 'exemplo não grava');
  assert.deepEqual(C.registraConquistas(pl, ['mes-azul'], '2027-01-10'), ['mes-azul']); assert.equal(pl.goals.medals['mes-azul'], '2027-01-10');
  assert.deepEqual(C.registraConquistas(pl, ['mes-azul'], '2027-01-11'), [], 'data fica a primeira');
  assert.ok(M.normaliza({ goals: { medals: { 'mes-azul': '2027-01-10', pontos: '2027-01-10' } } }).goals.medals['mes-azul'] && !('pontos' in M.normaliza({ goals: { medals: { pontos: '2027-01-10' } } }).goals.medals));
});

// Com o gasto essencial já conhecido (aluguel todo mês): mais gasto só tira cobertura da reserva e sobra do mês.
test('propriedade: gastar mais nunca libera conquista', () => {
  let seed = 7; const rnd = k => (seed = (seed * 1103515245 + 12345) % 2147483648) % k;
  const cs = ['moradia', 'alimentacao', 'lazer', 'outros', 'saude'];
  for (let i = 0; i < 60; i++) {
    const t = [];
    for (let m = 7; m <= 12; m++) { const ym = `2026-${String(m).padStart(2, '0')}`; t.push(tx(ym + '-02', 300000 + rnd(200000), 'SALARIO', '_receita'), tx(ym + '-05', -(rnd(100000) + 50000), 'ALUGUEL', 'moradia'), tx(ym + '-28', -(rnd(300000) + 1000), 'GASTO', cs[rnd(5)])); }
    const s = est({ tx: t, goals: { reserve: { deposits: [{ id: 'r', date: '2026-12-01', value: rnd(2000000) }], source: 'cofrinho' }, list: [] } });
    const planoDe = ym => ({ metodo: 'kakebo', disponivel: 300000, gasto: 0, resta: 300000 - s.tx.filter(x => x.date.startsWith(ym) && x.amount < 0).reduce((a, x) => a - x.amount, 0), meta: 0 });
    const antes = new Set([...M.marcos(s, [3, 6], '2027-01-10'), ...C.conquistasDosMeses(s, { hoje: '2027-01-10', planoDe })]);
    s.tx.push(tx(`2026-${String(7 + rnd(6)).padStart(2, '0')}-15`, -(rnd(400000) + 100), 'MAIS GASTO', cs[rnd(5)]));
    const depois = new Set([...M.marcos(s, [3, 6], '2027-01-10'), ...C.conquistasDosMeses(s, { hoje: '2027-01-10', planoDe })]);
    for (const k of depois) assert.ok(antes.has(k), `${k} apareceu depois de gastar mais (caso ${i})`);
  }
});

test('lembretes do aparelho: no máximo 3 e discretos sem nome', () => {
  const s = est(); ativo(s, { modelo: 'delivery', ini: '2027-01-04' });
  const l = C.lembretes(s, '2027-01-01', '2027-03-01');
  assert.deepEqual(l.map(x => x.data), ['2027-01-04', '2027-02-01', '2027-02-03']); assert.ok(l.every(x => x.tipo === 'desafio' && x.tela === 'desafios'));
  assert.match(l[0].texto, /Mês sem delivery/);
  assert.equal(C.lembretes(s, '2027-01-01', '2027-03-01', { discreto: true })[0].texto, 'Hoje começa o seu desafio.');
  assert.deepEqual(C.lembretes(est(), '2027-01-01', '2027-03-01'), []);
});

test('sugestões: no vermelho com dívida cara, "menos em um centro" vem antes de "guardar por dia"', () => {
  const s = est({ tx: [tx('2026-11-10', -30000, 'IFOOD'), tx('2026-12-10', -26000, 'IFOOD'), tx('2026-12-11', -80000, 'BAR', 'lazer'), tx('2026-11-11', -80000, 'BAR', 'lazer')] });
  let o = C.sugestoes(s, { hoje: '2027-01-10' }).map(x => x.modelo); assert.deepEqual(o, C.ORDEM);
  assert.equal(C.sugestoes(s, { hoje: '2027-01-10' })[0].porMes, 28000);
  s.tools.debts = [{ id: 'd', name: 'Rotativo', balance: 300000, rate: 1200, min: 10000 }];
  o = C.sugestoes(s, { hoje: '2027-01-10' }).map(x => x.modelo); assert.equal(o[0], 'centro'); assert.ok(o.indexOf('centro') < o.indexOf('guardar'));
  assert.equal(C.sugestoes(s, { hoje: '2027-01-10' })[0].centro, 'lazer');
});
