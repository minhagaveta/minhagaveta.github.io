import test from 'node:test'; import assert from 'node:assert/strict';
import { emptyState, normalizeState } from '../js/state.js';
import * as P from '../js/plano.js';
import * as A from '../js/anuais-calc.js';
import * as M from '../js/metas-calc.js';

const ym = '2026-11';
const tx = (date, amount, cat, desc = 'x') => ({ id: date + cat + amount + desc, date, desc, amount, cat, account: 'Banco', fitid: '', importId: '', review: false, manual: false });
const estado = () => { const s = emptyState(); s.tx = [tx('2026-11-05', 500000, '_receita'), tx('2026-11-06', -150000, 'moradia'), tx('2026-11-07', -60000, 'alimentacao'), tx('2026-11-08', -20000, 'lazer'), tx('2026-11-09', -5000, 'assinaturas'), tx('2026-11-10', -40000, '_invest')]; return s; };

test('normalizaPersonal: lixo, limites e ids', () => {
  assert.deepEqual(M.normalizaPersonal(null), { metodo: '', m: {}, pague: { dia: 0 } });
  const n = M.normalizaPersonal({ metodo: 'pague', pague: { dia: 40 }, m: {
    hack: { grupos: [{ id: 'a', nome: 'A' }] },
    r503020: { grupos: [{ id: 'necessidades', nome: 'Casa', pct: 55.55, cor: 'g9' }, { id: 'necessidades', nome: 'dup' }, { id: 'Mau Id', nome: 'x' }, { id: 'sobra', nome: 'Futuro', pct: 120, futuro: true }, ...Array(20).fill(0).map((_, i) => ({ id: 'g' + i, nome: 'G' }))],
      maps: { moradia: 'necessidades', lazer: 'sobra', _receita: 'necessidades', ruim: 'naoexiste' }, resto: 'sobra' },
    kakebo: { grupos: [{ id: 'f', nome: 'Só futuro', futuro: true }] },
    envelopes: { grupos: [{ id: 'delivery', nome: 'Delivery', valor: 30000, pct: 50 }], maps: { alimentacao: 'delivery' } } } });
  assert.equal(n.metodo, 'pague'); assert.equal(n.pague.dia, 0);
  assert.deepEqual(Object.keys(n.m).sort(), ['envelopes', 'r503020']);
  const r = n.m.r503020; assert.equal(r.grupos.length, M.MAX_GRUPOS); assert.equal(r.grupos[0].pct, 55.6); assert.equal(r.grupos[0].cor, 'g1'); assert.equal(r.grupos[1].pct, 0);
  assert.deepEqual(r.maps, { moradia: 'necessidades' }); assert.equal(r.resto, 'necessidades');
  assert.deepEqual(n.m.envelopes.grupos[0], { id: 'delivery', nome: 'Delivery', ajuda: '', cor: 'g1', pct: null, valor: 30000, futuro: false });
  // Passa por normalizeState (extras-estado → metas-calc) e sobrevive a uma cópia
  const s = normalizeState({ planCustom: n }); assert.deepEqual(s.planCustom, n); assert.deepEqual(emptyState().planCustom, M.personalVazio());
});

test('porcentagens: soma conferida e aviso quando não fecha 100%', () => {
  const s = estado(); let d = P.rascunho(s, 'r503020');
  assert.deepEqual(P.confereSoma(d), { soma: 100, falta: 0, ok: true });
  d = P.op.pct(d, 'desejos', 25); assert.deepEqual(P.confereSoma(d), { soma: 95, falta: 5, ok: false });
  assert.throws(() => P.op.pct(d, 'desejos', 101), /0 a 100/);
  P.salvaPersonal(s, 'r503020', d); const r = P.planoDoMes(s, ym, 'r503020');
  assert.equal(r.personalizado, true); assert.equal(r.soma, 95); assert.equal(r.linhas.find(l => l.chave === 'desejos').alvo, 125000);
  assert.equal(P.rascunho(estado(), 'r503020').grupos.find(g => g.id === 'desejos').pct, 30, 'o modelo original não muda');
});

test('juntar e separar: percentuais, centros e ids estáveis', () => {
  const s = estado(); let d = P.rascunho(s, 'r503020');
  d = P.op.separar(d, 'necessidades', { nome: 'Moradia e contas', pct: 30, centros: ['moradia'] }, 'r503020');
  const novo = d.grupos.find(g => g.nome === 'Moradia e contas');
  assert.equal(novo.id, 'p-moradia-e-contas'); assert.equal(d.grupos.find(g => g.id === 'necessidades').pct, 20); assert.equal(d.maps.moradia, novo.id);
  assert.deepEqual(d.grupos.map(g => g.id), ['necessidades', 'p-moradia-e-contas', 'desejos', 'sobra'], 'o grupo novo fica ao lado do original');
  assert.throws(() => P.op.separar(d, 'necessidades', { nome: 'X', pct: 50 }, 'r503020'), /até isso/);
  assert.throws(() => P.op.separar(d, 'desejos', { nome: 'X', centros: ['moradia'] }, 'r503020'), /hoje estão neste grupo/);
  d = P.op.novo(d, { nome: 'Pets', pct: 5 }, 'r503020'); assert.equal(d.grupos.at(-1).id, 'sobra', 'gastos antes do futuro');
  d = P.op.juntar(d, 'desejos', 'p-pets', 'Desejos e pets');
  assert.equal(d.grupos.find(g => g.id === 'desejos').pct, 35); assert.equal(d.grupos.find(g => g.id === 'desejos').nome, 'Desejos e pets'); assert.ok(!d.grupos.some(g => g.id === 'p-pets'));
  assert.throws(() => P.op.juntar(d, 'desejos', 'sobra'), /mesmo tipo/);
  assert.throws(() => P.op.juntar(d, 'desejos', 'desejos'), /diferentes/);
  // Juntar leva os centros do grupo absorvido
  const j = P.op.juntar(d, 'necessidades', 'p-moradia-e-contas'); assert.equal(j.maps.moradia, 'necessidades'); assert.equal(j.grupos.find(g => g.id === 'necessidades').pct, 50);
  P.salvaPersonal(s, 'r503020', d); const r = P.planoDoMes(s, ym, 'r503020');
  assert.equal(r.linhas.find(l => l.chave === 'p-moradia-e-contas').real, 150000);
  assert.equal(r.linhas.reduce((t, l) => t + (l.sobra ? 0 : l.real), 0), r.gasto, 'todo gasto cai em algum grupo');
  assert.deepEqual(P.diferencas(P.rascunho(estado(), 'r503020'), d, s.centers).slice(0, 3), ['Necessidades: de 50% para 20%.', 'Novo grupo: Moradia e contas (30%).', 'Desejos passa a se chamar Desejos e pets.']);
});

test('mapeamentos: plan.maps continua valendo, grupos novos têm id estável, centros novos vão para o padrão', () => {
  const s = estado(); s.plan.maps.r503020 = { lazer: 'necessidades' };
  let d = P.rascunho(s, 'r503020'); assert.equal(d.maps.lazer, 'necessidades', 'a escolha antiga entra no rascunho');
  d = P.op.novo(d, { nome: 'Assinaturas e streaming', pct: 0, centros: ['assinaturas'] }, 'r503020');
  d = P.op.mapear(d, 'alimentacao', 'desejos');
  P.salvaPersonal(s, 'r503020', d);
  assert.equal(P.grupoDe(s, 'r503020', 'assinaturas'), 'p-assinaturas-e-streaming'); assert.equal(P.grupoDe(s, 'r503020', 'lazer'), 'necessidades');
  assert.deepEqual(s.plan.maps.r503020.alimentacao, 'desejos', 'plan.maps guarda o que cai em grupos do modelo');
  assert.equal(s.plan.maps.r503020.assinaturas, undefined, 'grupo novo não entra em plan.maps (state.js não conhece o id)');
  s.centers.push({ id: 'pets', name: 'Pets' }); assert.equal(P.grupoDe(s, 'r503020', 'pets'), 'desejos', 'centro novo vai para o grupo resto');
  // Depois de gravar e abrir de novo
  const n = normalizeState(JSON.parse(JSON.stringify(s))); assert.equal(P.grupoDe(n, 'r503020', 'assinaturas'), 'p-assinaturas-e-streaming');
});

test('voltar ao modelo original apaga só a personalização', () => {
  const s = estado(); s.plan.maps.r503020 = { lazer: 'necessidades' };
  let d = P.op.juntar(P.rascunho(s, 'r503020'), 'necessidades', 'desejos'); P.salvaPersonal(s, 'r503020', d);
  assert.equal(P.planoDoMes(s, ym, 'r503020').linhas.length, 2);
  P.voltaOriginal(s, 'r503020');
  const r = P.planoDoMes(s, ym, 'r503020'); assert.equal(r.personalizado, false); assert.deepEqual(r.linhas.map(l => l.chave), ['necessidades', 'desejos', 'sobra']);
  assert.equal(P.grupoDe(s, 'r503020', 'alimentacao'), 'necessidades');
});

test('kakebo personalizado: grupos e semanas somam o gasto', () => {
  const s = estado(); s.plan.save = 50000;
  let d = P.op.separar(P.rascunho(s, 'kakebo'), 'opcionais', { nome: 'Streaming', centros: ['assinaturas'] }, 'kakebo');
  P.salvaPersonal(s, 'kakebo', d); const r = P.planoDoMes(s, ym, 'kakebo');
  assert.equal(r.linhas.find(l => l.nome === 'Streaming').real, 5000); assert.equal(r.linhas.find(l => l.nome === 'Streaming').pct, null);
  assert.equal(r.semanas.flatMap(w => Object.values(w)).reduce((a, b) => a + b, 0), r.gasto);
});

test('envelopes personalizados: juntar categorias num envelope e o resto fica fora', () => {
  const s = estado(); s.plan.amounts.envelopes = { alimentacao: 50000, lazer: 30000 };
  let d = P.rascunho(s, 'envelopes'); assert.deepEqual(d.grupos.map(g => g.id), ['alimentacao', 'lazer']);
  d = P.op.juntar(d, 'lazer', 'alimentacao', 'Comer fora e lazer'); d = P.op.mapear(d, 'assinaturas', 'lazer');
  P.salvaPersonal(s, 'envelopes', d); const r = P.planoDoMes(s, ym, 'envelopes');
  assert.deepEqual(r.linhas.map(l => [l.nome, l.alvo, l.real]), [['Comer fora e lazer', 80000, 85000]]);
  assert.equal(r.fora, 150000);
  assert.throws(() => P.op.excluir(d, 'lazer'), /pelo menos um/);
  const e = P.op.excluir(P.op.novo(d, { nome: 'Casa', valor: 100000 }, 'envelopes'), 'lazer'); assert.deepEqual(e.grupos.map(g => g.nome), ['Casa']); assert.equal(e.maps.assinaturas, undefined, 'centros do envelope tirado ficam fora');
});

test('base zero personalizado e caixinhas no plano', () => {
  const s = estado(); s.plan.income = 500000; s.plan.amounts.basezero = { moradia: 150000, alimentacao: 60000, _poupar: 50000 };
  s.anuais.list = A.normaliza({ anuais: { list: [{ id: 'i', name: 'IPVA', value: 120000, months: [6], parc: 1 }] } }).anuais.list;
  const cx = P.caixinhasDoMes(s, '2026-12', '2026-12'); assert.equal(cx.alvo, 20000); // 1.200 em junho: 6 meses
  s.anuais.list[0].deps.push({ id: 'd', date: '2026-12-03', value: 20000 });
  assert.equal(P.caixinhasDoMes(s, '2026-12', '2026-12').alvo, 20000, 'o alvo do mês não cai quando a pessoa guarda'); assert.equal(P.caixinhasDoMes(s, '2026-12', '2026-12').guardado, 20000);
  const b = P.planoDoMes(s, ym, 'basezero'); assert.equal(b.caixinhas.alvo, 0, 'mês passado: alvo é o guardado (nada em novembro)');
  let d = P.op.juntar(P.rascunho(s, 'basezero'), 'moradia', 'alimentacao', 'Casa e mercado'); P.salvaPersonal(s, 'basezero', d);
  const r = P.planoDoMes(s, ym, 'basezero');
  assert.equal(r.linhas.find(l => l.chave === 'moradia').alvo, 210000); assert.equal(r.linhas.find(l => l.chave === 'moradia').real, 210000);
  assert.equal(r.poupar, 50000); assert.equal(r.planejado, 260000); assert.equal(r.falta, 240000);
});

test('pague-se primeiro: separado no mês, livre e o que resta', () => {
  const s = estado(); s.plan.method = 'kakebo'; P.usarMetodo(s, 'pague');
  assert.equal(P.metodoAtual(s), 'pague'); assert.equal(s.plan.method, 'kakebo', 'state.js só guarda os métodos antigos');
  assert.equal(P.metodoAtual(normalizeState(JSON.parse(JSON.stringify(s)))), 'pague', 'sobrevive à gravação');
  s.goals.reserve.deposits.push({ id: 'r', date: '2026-11-05', value: 30000 }, { id: 'r2', date: '2026-11-20', value: -10000 });
  const r = P.planoDoMes(s, ym);
  assert.equal(r.alvoSeparar, 100000); assert.deepEqual([r.separado.reserva, r.separado.investido, r.separado.total], [30000, 40000, 70000]);
  assert.equal(r.livre, 400000); assert.equal(r.resta, 400000 - r.gasto);
  let d = P.op.separar(P.rascunho(s, 'pague'), 'futuro', { nome: 'Investimentos', pct: 10 }, 'pague'); P.salvaPersonal(s, 'pague', d);
  const r2 = P.planoDoMes(s, ym); assert.deepEqual(r2.linhas.filter(l => l.sobra).map(l => [l.pct, l.real]), [[10, 35000], [10, 35000]]);
  P.usarMetodo(s, 'potes'); assert.equal(P.metodoAtual(s), 'potes');
});

test('pagar com a caixinha: lançamento, saldo, conta paga e desfazer', () => {
  const s = estado(), x = A.normaliza({ anuais: { list: [{ id: 'i', name: 'IPVA', value: 180000, months: [1], parc: 1, cat: 'impostos', modelo: 'ipva', deps: [{ id: 'g', date: '2026-12-01', value: 90000 }] }] } }).anuais.list[0];
  s.anuais.list = [x]; s.bills.push({ id: 'b', name: 'IPVA', amount: 180000, kind: 'unica', day: 1, date: '2027-01-20', cat: 'impostos', paid: [] }); x.contas.push({ ref: '2027-01', id: 'b' });
  const o = A.plano(x, '2026-12').proxima; let n = 0;
  const r = A.pagaComCaixinha(s, x, o, { date: '2027-01-15', novoId: () => 'id' + ++n });
  assert.deepEqual(s.tx.at(-1), { id: 'id1', date: '2027-01-15', desc: 'IPVA', amount: -180000, cat: 'impostos', account: 'Manual', fitid: '', importId: '', review: false, manual: true });
  assert.equal(A.guardado(x), 0); assert.equal(r.usa, 90000); assert.equal(r.falta, 90000); assert.equal(x.deps.at(-1).tx, 'id1'); assert.equal(x.deps.at(-1).ref, '2027-01');
  assert.deepEqual(x.pagos, ['2027-01']); assert.deepEqual(s.bills[0].paid, ['2027-01']);
  assert.equal(normalizeState(JSON.parse(JSON.stringify(s))).anuais.list[0].deps.at(-1).tx, 'id1', 'a ligação com o lançamento é gravada');
  A.desfazPagamento(s, x, r, o.ym);
  assert.ok(!s.tx.some(t => t.id === 'id1')); assert.equal(A.guardado(x), 90000); assert.deepEqual(x.pagos, []); assert.deepEqual(s.bills[0].paid, []);
  assert.throws(() => A.pagaComCaixinha(s, x, o, { value: 0 }), /valor/);
});

test('barreira de duplicados: lançamento igual no mês e pagar sem lançar de novo', () => {
  const s = estado(), x = A.normaliza({ anuais: { list: [{ id: 'i', name: 'IPVA', value: 180000, months: [1], parc: 1, modelo: 'ipva', deps: [{ id: 'g', date: '2026-12-01', value: 180000 }] }] } }).anuais.list[0];
  s.tx.push(tx('2027-01-10', -180000, 'impostos', 'PAGTO IPVA SP'), tx('2027-01-12', -175000, 'outros', 'DETRAN IPVA'), tx('2027-01-12', -50000, 'outros', 'IPVA moto'), tx('2027-02-10', -180000, 'impostos', 'IPVA'));
  const ach = A.lancamentosIguais(s.tx, x, '2027-01-20', 180000);
  assert.deepEqual(ach.map(a => a.t.desc), ['PAGTO IPVA SP', 'DETRAN IPVA']); assert.equal(ach[0].igual, true);
  assert.deepEqual(A.lancamentosIguais(s.tx, x, '2027-03-01', 180000), []);
  const antes = s.tx.length, o = A.plano(x, '2026-12').proxima, r = A.pagaComCaixinha(s, x, o, { date: '2027-01-20', jaLancado: ach[0].t.id });
  assert.equal(s.tx.length, antes, 'nenhum lançamento novo'); assert.equal(r.tx, null); assert.equal(x.deps.at(-1).tx, ach[0].t.id); assert.equal(A.guardado(x), 0);
  A.desfazPagamento(s, x, r, o.ym); assert.equal(s.tx.length, antes, 'desfazer não apaga o lançamento que já existia');
  assert.throws(() => A.pagaComCaixinha(s, x, o, { jaLancado: 'sumiu' }), /não existe/);
});

test('para onde vai o que eu guardo: lê reserva, caixinhas, cofrinhos e longo prazo sem duplicar', () => {
  const s = estado(); s.goals.reserve.source = 'cofrinho'; s.goals.reserve.manual = 100000; s.goals.reserve.deposits.push({ id: 'r', date: '2026-12-02', value: 50000 });
  s.goals.list.push({ id: 'v', name: 'Viagem', target: 300000, due: '2027-06-30', created: '2026-12-01', upd: '', deposits: [{ id: 'd', date: '2026-12-05', value: 60000 }] });
  s.anuais.list = A.normaliza({ anuais: { list: [{ id: 'i', name: 'IPVA', value: 120000, months: [1], parc: 1, dia: 20, deps: [{ id: 'g', date: '2026-12-10', value: 40000 }] }] } }).anuais.list;
  s.assets.push({ id: 'a', name: 'PETR4', cls: 'acoes', value: 200000 });
  const V = M.paraOndeVai(s, [3, 6], '2026-12-22');
  assert.deepEqual([V.reserva.tem, V.caixinhas.tem, V.cofrinhos.tem, V.longo.tem, V.total], [50000, 40000, 60000, 200000, 350000]);
  assert.equal(V.caixinhas.alvo, 120000); assert.deepEqual(V.mes, { reserva: 50000, caixinhas: 40000, cofrinhos: 60000, investido: 0, total: 150000 });
  assert.deepEqual(V.prazos.map(p => [p.tipo, p.nome, p.data, p.falta]), [['caixinha', 'IPVA', '2027-01-20', 80000], ['cofrinho', 'Viagem', '2027-06-30', 240000]]);
  assert.equal(s.anuais.list.length, 1); assert.equal(s.goals.list.length, 1, 'a visão não copia nada');
});
