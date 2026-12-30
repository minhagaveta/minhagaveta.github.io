import test from 'node:test'; import assert from 'node:assert/strict';
import * as M from '../js/metas-calc.js';
import { emptyState, normalizeState } from '../js/state.js';

const tx = (date, amount, cat) => ({ id: date + cat + amount, date, desc: 'x', amount, cat });
const base = () => { const s = emptyState(); s.goals = M.normaliza({}).goals; return s; };

test('normaliza: vazio, lixo e limites', () => {
  const v = M.normaliza({}).goals;
  assert.deepEqual(v.list, []); assert.equal(v.reserve.centers, null); assert.equal(v.checkin, true);
  const g = M.normaliza({ goals: { reserve: { months: 20, centers: ['moradia', '_receita', 'moradia', 3], manual: -5, source: 'x', due: '2027-13', deposits: [{ date: '2026-12-01', value: 500 }, { date: 'x', value: 1 }, { date: '2026-11-01', value: 0 }, { date: '2026-10-01', value: -200 }] },
    list: [...Array(40)].map((_, i) => ({ name: 'M' + i, target: 1000 })).concat([{ name: 'sem alvo' }]), medals: { 'reserva-1': '2026-12-01', xx: '2026-12-01', 'meta-1': 'ontem' }, checkin: false, smt: '2026-11' } }).goals;
  assert.equal(g.reserve.months, 0); assert.deepEqual(g.reserve.centers, ['moradia']); assert.equal(g.reserve.manual, 0); assert.equal(g.reserve.source, '');
  assert.deepEqual(g.reserve.deposits.map(d => d.value), [-200, 500]); assert.ok(g.reserve.deposits.every(d => d.id));
  assert.equal(g.list.length, 30); assert.deepEqual(Object.keys(g.medals), ['reserva-1']); assert.equal(g.checkin, false); assert.equal(g.smt, '2026-11');
  assert.ok(emptyState().goals && normalizeState({ goals: { list: [{ name: 'Viagem', target: 100000 }] } }).goals.list[0].name === 'Viagem');
});

test('gasto essencial: mediana dos meses fechados só dos centros essenciais', () => {
  const s = base();
  s.tx = [tx('2026-09-05', -100000, 'moradia'), tx('2026-09-06', -50000, 'lazer'), tx('2026-10-05', -120000, 'moradia'), tx('2026-10-07', -30000, 'alimentacao'),
    tx('2026-11-05', -100000, 'moradia'), tx('2026-11-08', -20000, 'saude'), tx('2026-11-09', -999999, '_transf'), tx('2026-12-01', -900000, 'moradia')];
  const e = M.gastoEssencial(s, M.centrosEssenciais(s), '2026-12-20');
  assert.deepEqual(e, { valor: 120000, meses: 3, de: '2026-09', ate: '2026-11' }); // 100000, 150000, 120000
  s.goals.reserve.centers = ['moradia']; assert.equal(M.gastoEssencial(s, M.centrosEssenciais(s), '2026-12-20').valor, 100000);
});

test('reserva: meta, fonte sem contar duas vezes, meses cobertos e ritmo', () => {
  const s = base(); s.goals.reserve.manual = 200000;
  s.assets = [{ name: 'A', cls: 'posfixado', value: 300000, liquid: true }, { name: 'B', cls: 'acoes', value: 900000, liquid: false }];
  s.goals.reserve.deposits = [{ id: 'a', date: '2026-12-01', value: 100000 }];
  let r = M.reserva(s, [3, 6], '2026-12-20');
  assert.equal(r.fonte, 'investimentos'); assert.equal(r.alvo, 600000); assert.equal(r.tem, 300000); assert.equal(r.cobertos, 1.5); assert.equal(r.falta, 300000); assert.equal(r.origem, 'manual');
  s.goals.reserve.source = 'cofrinho'; assert.equal(M.reserva(s, [3, 6], '2026-12-20').tem, 100000);
  s.goals.reserve.source = 'ambos'; s.goals.reserve.months = 6; s.goals.reserve.due = '2027-06-20';
  r = M.reserva(s, [3, 6], '2026-12-20'); assert.equal(r.tem, 400000); assert.equal(r.alvo, 1200000); assert.equal(r.falta, 800000);
  assert.ok(r.ritmo.porMes >= 130000 && r.ritmo.porMes <= 135000, String(r.ritmo.porMes)); assert.equal(r.ritmo.porDia, Math.ceil(800000 / 182));
  assert.equal(M.ritmo(1000, '2026-12-20', '2026-12-01').vencida, true); assert.equal(M.ritmo(1000, '2026-12-20', ''), null);
  const vazio = base(); assert.equal(M.reserva(vazio).alvo, 0); assert.equal(M.reserva(vazio).fonte, 'cofrinho');
});

test('cofrinho: progresso, atraso em relação ao ritmo e conclusão', () => {
  const m = { id: 'v', name: 'Viagem', target: 120000, created: '2026-01-01', due: '2026-12-31', deposits: [{ id: '1', date: '2026-02-01', value: 20000 }] };
  let st = M.statusMeta(m, '2026-07-01');
  assert.equal(st.tem, 20000); assert.equal(st.falta, 100000); assert.ok(st.atrasado > 35000); assert.ok(st.ritmo.porMes > 16000);
  m.deposits.push({ id: '2', date: '2026-06-30', value: 45000 }); assert.equal(M.statusMeta(m, '2026-07-01').atrasado, 0);
  m.deposits.push({ id: '3', date: '2026-07-01', value: 60000 }); st = M.statusMeta(m, '2026-07-01');
  assert.equal(st.concluida, true); assert.equal(st.falta, 0); assert.equal(st.pct, 100); assert.equal(st.ritmo, null);
});

test('check-in: só a meta parada há mais de 7 dias, a mais antiga, e respeita o desligar', () => {
  const s = base();
  s.goals.list = [{ id: 'a', name: 'Viagem', target: 100000, created: '2026-12-01', upd: '2026-12-01', due: '', deposits: [{ id: 'd', date: '2026-12-05', value: 20000 }] },
    { id: 'b', name: 'Celular', target: 50000, created: '2026-11-01', upd: '', due: '', deposits: [] },
    { id: 'c', name: 'Feita', target: 1000, created: '2026-10-01', upd: '', due: '', deposits: [{ id: 'e', date: '2026-10-01', value: 1000 }] }];
  assert.deepEqual(M.checkin(s, [3, 6], '2026-12-20'), { id: 'b', nome: 'Celular', falta: 50000, ult: '2026-11-01' });
  s.goals.list[1].upd = '2026-12-18'; assert.equal(M.checkin(s, [3, 6], '2026-12-20').id, 'a');
  assert.equal(M.checkin(s, [3, 6], '2026-12-12'), null);
  s.goals.checkin = false; assert.equal(M.checkin(s, [3, 6], '2026-12-20'), null);
});

test('sequência de semanas com uma folga', () => {
  // 2026-12-21 é segunda-feira.
  assert.equal(M.semana('2026-12-21'), M.semana('2026-12-27')); assert.notEqual(M.semana('2026-12-20'), M.semana('2026-12-21'));
  assert.deepEqual(M.sequencia([], '2026-12-23'), { semanas: 0, folga: false, estaSemana: false });
  assert.equal(M.sequencia(['2026-12-22', '2026-12-15', '2026-12-08'], '2026-12-23').semanas, 3);
  assert.equal(M.sequencia(['2026-12-15', '2026-12-08'], '2026-12-23').semanas, 2); // semana atual ainda aberta
  const f = M.sequencia(['2026-12-22', '2026-12-08', '2026-12-01'], '2026-12-23'); assert.equal(f.semanas, 3); assert.equal(f.folga, true);
  assert.equal(M.sequencia(['2026-12-22', '2026-12-08', '2026-11-24'], '2026-12-23').semanas, 2); // segunda falta encerra
});

test('marcos e medalhas ficam gravados', () => {
  const s = base(); s.goals.reserve.manual = 100000; s.goals.reserve.months = 4; s.goals.reserve.source = 'cofrinho';
  s.goals.reserve.deposits = [{ id: 'a', date: '2026-12-01', value: 200000 }];
  assert.deepEqual(M.registraMarcos(s, [3, 6], '2026-12-20').sort(), ['reserva-1', 'reserva-metade']);
  assert.deepEqual(M.registraMarcos(s, [3, 6], '2026-12-21'), []); assert.equal(s.goals.medals['reserva-1'], '2026-12-20');
  s.goals.list = [{ id: 'm', name: 'X', target: 100, created: '', upd: '', due: '', deposits: [{ id: 'b', date: '2026-12-21', value: 100 }] }];
  assert.ok(M.marcos(s, [3, 6], '2026-12-21').has('meta-1'));
});

test('renda variável, renda passiva sem amortização e contas cobertas', () => {
  assert.equal(M.rendaVariavel([{ cls: 'acoes', value: 100 }, { cls: 'fii', value: 50 }, { cls: 'posfixado', value: 999 }, { cls: 'etf', value: 10 }, { cls: 'exterior', value: 1 }]), 161);
  const d = [{ date: '2026-10-10', kind: 'dividendo', value: 30000 }, { date: '2026-11-10', kind: 'rendimento', value: 30000 }, { date: '2026-11-15', kind: 'amortizacao', value: 99999 }, { date: '2026-12-10', kind: 'jcp', value: 50000 }];
  assert.deepEqual(M.rendaPassiva(d, '2026-12-20'), { media: 30000, meses: 2, total: 60000, de: '2026-10', ate: '2026-11' });
  const antigo = [{ date: '2025-01-10', kind: 'dividendo', value: 1 }, { date: '2026-06-10', kind: 'dividendo', value: 120000 }];
  assert.equal(M.rendaPassiva(antigo, '2026-12-20').meses, 12); assert.equal(M.rendaPassiva(antigo, '2026-12-20').media, 10000);
  assert.equal(M.rendaPassiva(undefined).meses, 0);
  const c = M.cobreContas([{ name: 'Luz', kind: 'mensal', amount: 20000 }, { name: 'Internet', kind: 'mensal', amount: 10000 }, { name: 'Aluguel', kind: 'mensal', amount: 170000 }, { name: 'IPVA', kind: 'unica', amount: 5 }], 30000);
  assert.equal(c.total, 200000); assert.equal(c.pct, 15); assert.deepEqual(c.pagas, ['Internet', 'Luz']);
});

test('poupe mais amanhã: só com receita 5% acima da típica', () => {
  const s = base(); s.plan.save = 50000;
  s.tx = [tx('2026-08-05', 500000, '_receita'), tx('2026-09-05', 500000, '_receita'), tx('2026-10-05', 500000, '_receita'), tx('2026-11-05', 520000, '_receita')];
  assert.equal(M.poupeMais(s, '2026-12-10'), null); // 4% acima
  s.tx.push(tx('2026-11-20', 30000, '_receita'));
  const p = M.poupeMais(s, '2026-12-10');
  assert.equal(p.mes, '2026-11'); assert.equal(p.tipica, 500000); assert.ok(Math.abs(p.alta - 10) < 1e-9);
  assert.deepEqual(p.opcoes, [{ pp: 1, mais: 5000, novo: 55000 }, { pp: 2, mais: 10000, novo: 60000 }]);
  assert.equal(M.poupeMais(s, '2027-01-10'), null); // dezembro sem receitas
});
