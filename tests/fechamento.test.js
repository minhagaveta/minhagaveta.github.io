import test from 'node:test'; import assert from 'node:assert/strict';
import * as C from '../js/fechamento-calc.js';
import * as P from '../js/plano.js';
import { emptyState, normalizeState } from '../js/state.js';

let n = 0; const tx = (date, amount, cat) => ({ id: 't' + n++, date, desc: 'x', amount, cat });
/** Três meses: receita de R$ 5.000; lazer de R$ 300, 300 e 600 em novembro; mercado de R$ 1.000. */
function base() {
  const s = emptyState();
  for (const [m, lazer] of [['2026-09', 30000], ['2026-10', 30000], ['2026-11', 60000]]) s.tx.push(tx(m + '-05', 500000, '_receita'), tx(m + '-10', -100000, 'alimentacao'), tx(m + '-12', -lazer, 'lazer'), tx(m + '-15', -50000, '_invest'), tx(m + '-20', -20000, '_transf'));
  return s;
}
const planoDe = (s, ym) => P.planoDoMes(s, ym, s.plan.method);

test('normaliza: vazio, lixo e limites', () => {
  assert.deepEqual(C.normaliza({}).fech, { vistos: [], planos: {}, aplicadas: [] });
  const f = C.normaliza({ fech: { vistos: ['2026-11', '2026-11', '2026-13', 'x', 5, ...Array.from({ length: 50 }, (_, i) => C.somaMes('2020-01', i))], planos: { '2026-11': { method: 'envelopes', income: -1, save: 100, at: '2026-12-01', amounts: { envelopes: { lazer: 30000, '<b>': 5, zero: 0 }, kakebo: { x: 1 } } }, '2026-10': { method: 'X Y' }, lixo: {} }, aplicadas: ['2026-11|subir:lazer', 'ruim', '2026-11|subir:lazer'] } }).fech;
  assert.equal(f.vistos.length, C.MAX_VISTOS); assert.ok(f.vistos.includes('2026-11')); assert.ok(!f.vistos.includes('2026-13'));
  assert.deepEqual(Object.keys(f.planos), ['2026-11']); assert.deepEqual(f.planos['2026-11'].amounts, { envelopes: { lazer: 30000 } }); assert.equal(f.planos['2026-11'].income, 0);
  assert.deepEqual(f.aplicadas, ['2026-11|subir:lazer']);
  assert.deepEqual(emptyState().fech, { vistos: [], planos: {}, aplicadas: [] });
  assert.deepEqual(normalizeState({ fech: { vistos: ['2026-10'] } }).fech.vistos, ['2026-10']);
});

test('mês sem dados e meses fechados', () => {
  const s = emptyState();
  assert.equal(C.mesPadrao(s, '2026-12-01'), ''); assert.deepEqual(C.mesesFechados(s, '2026-12-01'), []);
  const f = C.fechamento(s, '2026-11', { hoje: '2026-12-01' });
  assert.equal(f.vazio, true); assert.deepEqual(f.sug, []); assert.match(f.frases[0], /Não há lançamentos em novembro/);
  const b = base(); b.tx.push(tx('2026-12-02', -1000, 'lazer'));
  assert.deepEqual(C.mesesFechados(b, '2026-12-15'), ['2026-11', '2026-10', '2026-09']);
  assert.equal(C.mesPadrao(b, '2026-12-15'), '2026-11');
  assert.equal(C.mesPadrao(b, '2027-03-01'), '2026-12'); // sem fevereiro: o último fechado com dados
  assert.equal(C.normal(b, '2026-09').meses, 0);
});

test('números do mês: entradas, saídas, sobra e taxa (sem transferências e aplicações)', () => {
  const s = base(), r = C.resumoMes(s, '2026-11');
  assert.equal(r.income, 500000); assert.equal(r.spend, 160000); assert.equal(r.invested, 50000); assert.equal(r.surplus, 340000); assert.equal(r.taxa, 68);
  const nr = C.normal(s, '2026-11'); assert.equal(nr.meses, 2); assert.equal(nr.byCenter.lazer, 30000); assert.equal(nr.spend, 130000);
});

test('sem plano: estoura o centro bem acima do normal', () => {
  const s = base(), e = C.estouros(s, '2026-11');
  assert.equal(e.modo, 'normal'); assert.deepEqual(e.itens.map(i => [i.chave, i.dif]), [['lazer', 30000]]);
  const f = C.fechamento(s, '2026-11', { hoje: '2026-12-01' });
  assert.ok(f.frases.length >= 3 && f.frases.length <= 6);
  assert.match(f.frases[2], /Veio acima do normal: Lazer \(R\$ 300 a mais\)/);
  assert.equal(f.principais.length, 2);
  assert.ok(f.sug.some(x => x.id === 'metodo:escolher'));
  // Variação pequena (menos de R$ 50) não conta.
  s.tx.find(t => t.date === '2026-11-12').amount = -33000; assert.equal(C.estouros(s, '2026-11').itens.length, 0);
});

test('envelopes: estouro por centro, sugestões de subir (média ou meio-termo), baixar e criar envelope', () => {
  const s = base(); s.plan.method = 'envelopes'; s.plan.amounts.envelopes = { lazer: 40000, alimentacao: 300000 };
  const plano = planoDe(s, '2026-11'), e = C.estouros(s, '2026-11', { plano });
  assert.deepEqual(e.itens.map(i => [i.chave, i.alvo, i.real, i.dif]), [['lazer', 40000, 60000, 20000]]);
  const sug = C.sugestoes(s, '2026-11', { plano, est: e }), sub = sug.find(x => x.id === 'subir:lazer');
  // média real (mediana de 300, 300, 600 = 300) não passa do envelope; só o meio-termo (500) vira opção
  assert.deepEqual(sub.opcoes.map(o => o.mudanca.para), [50000]);
  const baixa = sug.find(x => x.id === 'baixar:alimentacao'); assert.equal(baixa.opcoes[0].mudanca.para, 100000);
  // centro sem envelope que pesou (mais de 15% dos gastos e R$ 200) ganha sugestão de envelope
  s.plan.amounts.envelopes = { alimentacao: 300000 };
  const p2 = planoDe(s, '2026-11'), s2 = C.sugestoes(s, '2026-11', { plano: p2 });
  const cria = s2.find(x => x.id === 'criar:lazer'); assert.ok(cria); assert.equal(cria.opcoes[0].mudanca.para, 30000);
  // aplicar e desfazer mudam o plano atual
  C.aplicar(s, cria.opcoes[0].mudanca); assert.equal(s.plan.amounts.envelopes.lazer, 30000);
  C.desfazer(s, cria.opcoes[0].mudanca); assert.equal(s.plan.amounts.envelopes.lazer, undefined);
});

test('envelopes: média real acima do envelope vira opção ao lado do meio-termo', () => {
  const s = base(); for (const t of s.tx) if (t.cat === 'lazer') t.amount = -60000;
  s.plan.method = 'envelopes'; s.plan.amounts.envelopes = { lazer: 30000 };
  const plano = planoDe(s, '2026-11'), sub = C.sugestoes(s, '2026-11', { plano }).find(x => x.id === 'subir:lazer');
  assert.deepEqual(sub.opcoes.map(o => o.mudanca.para), [45000, 60000]);
});

test('50/30/20: grupo de desejos estoura, poupança falta e a sugestão é o teto', () => {
  const s = base(); s.plan.method = 'r503020'; s.plan.income = 100000; // renda baixa de propósito
  const plano = planoDe(s, '2026-11'), e = C.estouros(s, '2026-11', { plano });
  assert.ok(e.itens.some(i => i.chave === 'desejos' && i.alvo === 30000 && i.dif === 30000));
  assert.ok(e.itens.some(i => i.chave === 'necessidades'));
  const sug = C.sugestoes(s, '2026-11', { plano, est: e });
  assert.ok(sug.some(x => x.id === 'teto:desejos' && x.navega[0] === 'plano' && !x.opcoes));
  const renda = sug.find(x => x.id === 'renda:plano'); assert.equal(renda.opcoes[0].mudanca.para, 500000);
  C.aplicar(s, renda.opcoes[0].mudanca); assert.equal(s.plan.income, 500000);
});

test('kakebo: total do mês estourado e meta de poupança que pode subir', () => {
  const s = base(); s.plan.method = 'kakebo'; s.plan.income = 500000; s.plan.save = 100000;
  let plano = planoDe(s, '2026-11'), e = C.estouros(s, '2026-11', { plano });
  assert.equal(e.itens.length, 0); assert.equal(e.linhas[0].alvo, 400000);
  const sug = C.sugestoes(s, '2026-11', { plano, est: e }), up = sug.find(x => x.id === 'poupar:meta');
  assert.deepEqual(up.opcoes[0].mudanca, { alvo: 'save', de: 100000, para: 220000 }); // meio-termo entre 1.000 e 3.400
  s.plan.save = 450000; plano = planoDe(s, '2026-11'); e = C.estouros(s, '2026-11', { plano });
  assert.deepEqual(e.itens.map(i => [i.chave, i.dif]), [['total', 110000]]);
  assert.ok(e.faltas.some(f => f.chave === 'meta'));
  assert.ok(C.sugestoes(s, '2026-11', { plano, est: e }).some(x => x.id === 'semana:total'));
});

test('base zero: estouro por centro e poupar sobe pelo centro _poupar', () => {
  const s = base(); s.plan.method = 'basezero'; s.plan.amounts.basezero = { lazer: 30000, alimentacao: 100000, _poupar: 50000 };
  const plano = planoDe(s, '2026-11'), sug = C.sugestoes(s, '2026-11', { plano });
  assert.ok(sug.some(x => x.id === 'subir:lazer'));
  const up = sug.find(x => x.id === 'poupar:meta'); assert.equal(up.opcoes[0].mudanca.chave, '_poupar'); assert.equal(up.opcoes[0].mudanca.para, 195000);
});

test('plano do fechamento: a foto guardada vale para o mês, mesmo depois de o plano mudar', () => {
  const s = base(); s.plan.method = 'envelopes'; s.plan.amounts.envelopes = { lazer: 40000 };
  s.fech = C.normaliza({ fech: { planos: { '2026-11': C.fotoDoPlano(s.plan, '2026-12-01') } } }).fech;
  s.plan.amounts.envelopes = { lazer: 90000 };
  const { plan, foto } = C.planoDoFechamento(s, '2026-11'); assert.equal(foto, '2026-12-01'); assert.equal(plan.amounts.envelopes.lazer, 40000);
  assert.equal(C.planoDoFechamento(s, '2026-10').foto, null);
});

test('guardados: reserva, cofrinhos e caixinhas do ano com data no mês', () => {
  const s = base();
  s.goals.reserve.deposits = [{ id: 'a', date: '2026-11-03', value: 20000 }, { id: 'b', date: '2026-10-03', value: 99999 }];
  s.goals.list = [{ id: 'v', name: 'Viagem', target: 100000, deposits: [{ id: 'c', date: '2026-11-10', value: 15000 }, { id: 'd', date: '2026-11-20', value: -5000 }] }];
  s.anuais.list = [{ id: 'i', name: 'IPVA', value: 120000, months: [1], parc: 1, dia: 0, pagos: [], deps: [{ id: 'e', date: '2026-11-01', value: 10000 }] }];
  const g = C.guardados(s, '2026-11');
  assert.equal(g.guardou, 45000); assert.equal(g.tirou, 5000); assert.equal(g.liquido, 40000); assert.equal(g.reserva, 20000);
  assert.deepEqual(g.itens.map(i => i.tipo).sort(), ['anual', 'cofrinho', 'reserva']);
  const f = C.fechamento(s, '2026-11', { hoje: '2026-12-01' });
  assert.ok(f.frases.some(x => /Foram R\$ 400 para a reserva/.test(x)));
  // despesa do ano que vence no mês seguinte
  assert.equal(C.sugestoes(s, '2026-12', { hoje: '2027-01-01' }).find(x => x.tipo === 'anual')?.titulo, 'IPVA vence em janeiro');
});

test('contas, proventos e patrimônio do mês', () => {
  const s = base();
  s.bills = [{ id: '1', name: 'Luz', amount: 20000, kind: 'mensal', day: 10, date: '', paid: ['2026-11'] }, { id: '2', name: 'Internet', amount: 10000, kind: 'mensal', day: 5, date: '', paid: [] }, { id: '3', name: 'Dentista', amount: 30000, kind: 'unica', day: 1, date: '2026-11-20', paid: ['2026-11'] }, { id: '4', name: 'Outra', amount: 1, kind: 'unica', day: 1, date: '2026-12-20', paid: [] }];
  const c = C.contasDoMes(s, '2026-11'); assert.equal(c.total, 3); assert.deepEqual(c.atrasadas.map(b => b.nome), ['Internet']); assert.equal(c.valorAtrasado, 10000);
  s.dividends = [{ id: 'x', date: '2026-11-15', ticker: 'MXRF11', kind: 'rendimento', value: 1234, qty: 10 }, { id: 'y', date: '2026-10-15', ticker: 'MXRF11', kind: 'rendimento', value: 999, qty: 10 }];
  assert.equal(C.proventosDoMes(s, '2026-11').total, 1234);
  s.snapshots = [{ ym: '2026-10', invest: 100000, caixa: 0, bens: 0, dividas: 0 }, { ym: '2026-11', invest: 130000, caixa: 5000, bens: 0, dividas: 0 }];
  const p = C.patrimonioDoMes(s, '2026-11'); assert.equal(p.dif, 35000); assert.equal(p.ant.ym, '2026-10');
  assert.equal(C.patrimonioDoMes(s, '2026-09'), null);
  const f = C.fechamento(s, '2026-11', { hoje: '2026-12-01' });
  assert.ok(f.frases.some(x => x === '2 de 3 contas foram marcadas como pagas.'));
  assert.ok(f.frases.some(x => /patrimônio cresceu R\$ 350 desde outubro/.test(x)));
  assert.ok(f.frases.length <= 6);
});

test('hábito: aviso do dia 1 ao 7, meses vistos e sequência', () => {
  const s = base(); s.fech = C.fechVazio();
  assert.deepEqual(C.janelaDoFechamento(s, '2026-12-01'), { ym: '2026-11', pendente: true });
  assert.equal(C.janelaDoFechamento(s, '2026-12-08'), null);
  assert.equal(C.janelaDoFechamento(s, '2027-02-03'), null); // janeiro sem lançamentos
  C.marcaVisto(s, '2026-11'); assert.equal(C.janelaDoFechamento(s, '2026-12-07').pendente, false);
  assert.deepEqual(C.sequencia(['2026-09', '2026-10', '2026-11'], '2026-12-02'), { meses: 3, fechouUltimo: true });
  assert.deepEqual(C.sequencia(['2026-09', '2026-10'], '2026-12-02'), { meses: 2, fechouUltimo: false }); // novembro ainda pode ser fechado
  assert.equal(C.sequencia(['2026-08', '2026-10'], '2026-12-02').meses, 1);
  assert.equal(C.sequencia([], '2026-12-02').meses, 0);
});

test('texto para compartilhar só tem totais', () => {
  const s = base(); const f = C.fechamento(s, '2026-11', { hoje: '2026-12-01' }), t = C.textoCompartilhar(f);
  assert.match(t, /Entrou: R\$ 5\.000/); assert.match(t, /Taxa de poupança: 68%/); assert.ok(!/Lazer|lazer/.test(t));
  C.marcaAplicada(s, '2026-11', 'subir:lazer'); assert.ok(C.foiAplicada(s, '2026-11', 'subir:lazer')); C.tiraAplicada(s, '2026-11', 'subir:lazer'); assert.ok(!C.foiAplicada(s, '2026-11', 'subir:lazer'));
});
