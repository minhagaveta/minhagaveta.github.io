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
  assert.deepEqual(C.normaliza({}).fech, { vistos: [], planos: {}, aplicadas: [], anos: {}, prox: null });
  const f = C.normaliza({ fech: { vistos: ['2026-11', '2026-11', '2026-13', 'x', 5, ...Array.from({ length: 50 }, (_, i) => C.somaMes('2020-01', i))], planos: { '2026-11': { method: 'envelopes', income: -1, save: 100, at: '2026-12-01', amounts: { envelopes: { lazer: 30000, '<b>': 5, zero: 0 }, kakebo: { x: 1 } } }, '2026-10': { method: 'X Y' }, lixo: {} }, aplicadas: ['2026-11|subir:lazer', 'ruim', '2026-11|subir:lazer'] } }).fech;
  assert.equal(f.vistos.length, C.MAX_VISTOS); assert.ok(f.vistos.includes('2026-11')); assert.ok(!f.vistos.includes('2026-13'));
  assert.deepEqual(Object.keys(f.planos), ['2026-11']); assert.deepEqual(f.planos['2026-11'].amounts, { envelopes: { lazer: 30000 } }); assert.equal(f.planos['2026-11'].income, 0);
  assert.deepEqual(f.aplicadas, ['2026-11|subir:lazer']);
  assert.deepEqual(emptyState().fech, { vistos: [], planos: {}, aplicadas: [], anos: {}, prox: null });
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

/* ---------- Ano ---------- */
const HJ = '2027-01-10';
/** Ano com `n` meses (de dezembro para trás): receita de R$ 3.000, mercado de R$ 800, lazer de R$ 200 (R$ 2.000 em julho). */
function ano(nMeses, { ipva = false } = {}) {
  const s = emptyState();
  for (let i = 0; i < nMeses; i++) {
    const m = C.somaMes('2026-12', -i);
    s.tx.push(tx(m + '-05', 300000, '_receita'), tx(m + '-10', -80000, 'alimentacao'), tx(m + '-12', m === '2026-07' ? -200000 : -20000, 'lazer'), tx(m + '-15', -10000, '_invest'));
  }
  if (ipva) for (const m of ['2026-01', '2026-02', '2026-03']) s.tx.push({ id: 'ipva' + m, date: m + '-20', desc: 'IPVA ' + m, amount: -60000, cat: 'impostos' });
  return s;
}

test('resumoAno com 12, 5 e 0 meses', () => {
  const s = ano(12), R = C.resumoAno(s, 2026, { hoje: HJ });
  assert.equal(R.n, 12); assert.equal(R.incompleto, false); assert.equal(R.titulo, 'Seu 2026');
  assert.equal(R.entrou, 3600000); assert.equal(R.saiu, 80000 * 12 + 20000 * 11 + 200000); assert.equal(R.sobra, R.entrou - R.saiu);
  assert.equal(R.investiu, 120000); assert.equal(R.guardou, 120000);
  assert.equal(R.centros[0].c, 'alimentacao'); assert.equal(R.centros[0].total, 960000);
  assert.deepEqual(R.mudancas, []); assert.equal(R.temAnterior, false); assert.equal(R.frases.length, 3);
  const r5 = C.resumoAno(ano(5), 2026, { hoje: HJ });
  assert.equal(r5.n, 5); assert.equal(r5.incompleto, true); assert.equal(r5.titulo, 'Seu 2026 desde agosto'); assert.match(r5.frases[0], /desde agosto/);
  const r0 = C.resumoAno(emptyState(), 2026, { hoje: HJ });
  assert.equal(r0.vazio, true); assert.equal(r0.entrou, 0); assert.match(r0.frases[0], /Não há lançamentos em 2026/);
  // Com o ano anterior: maiores mudanças por média mensal
  const s2 = ano(12); for (const m of ['2025-10', '2025-11']) s2.tx.push(tx(m + '-05', 300000, '_receita'), tx(m + '-10', -40000, 'alimentacao'));
  const r2 = C.resumoAno(s2, 2026, { hoje: HJ }); assert.equal(r2.mudancas[0].c, 'alimentacao'); assert.equal(r2.mudancas[0].dif, 40000); assert.match(r2.frases[2], /maior mudança em relação a 2025: Alimentação/);
  // Em 31/12 às 23h o ano mostrado ainda é o corrente; em 1º/1, o que acabou
  assert.equal(C.anoPadrao('2026-12-31'), 2026); assert.equal(C.anoPadrao('2027-01-01'), 2026); assert.equal(C.anoPadrao('2027-02-01'), 2027);
  assert.deepEqual(C.janelaDoAno('2026-12-26'), { ano: 2026, planeja: 2027 }); assert.deepEqual(C.janelaDoAno('2027-01-31'), { ano: 2026, planeja: 2027 }); assert.equal(C.janelaDoAno('2026-12-25'), null);
});

test('resumoAno: patrimônio pelas fotos, dívidas a menos e parcelas que acabaram', () => {
  const s = ano(12);
  s.snapshots = [{ ym: '2026-01', invest: 100000, caixa: 50000, bens: 0, dividas: 80000 }, { ym: '2026-11', invest: 300000, caixa: 60000, bens: 0, dividas: 20000 }];
  s.installments = [{ id: 'p1', desc: 'Geladeira', card: 'X', value: 25000, n: 10, first: '2026-02' }, { id: 'p2', desc: 'TV', card: 'X', value: 10000, n: 12, first: '2026-06' }];
  const R = C.resumoAno(s, 2026, { hoje: HJ });
  assert.equal(R.pat.ini.total, 70000); assert.equal(R.pat.fim.total, 340000); assert.equal(R.pat.dif, 270000); assert.equal(R.pat.fimDez, false); assert.equal(R.pat.fim.ym, '2026-11');
  assert.equal(R.dividasMenos, 60000);
  assert.deepEqual(R.parcelas, { n: 1, porMes: 25000 }); // a TV termina em 2027
  s.snapshots = [s.snapshots[1]]; const r1 = C.resumoAno(s, 2026, { hoje: HJ }); assert.equal(r1.pat.uma, true); assert.equal(r1.pat.dif, null); assert.equal(r1.dividasMenos, 0);
  const st = normalizeState(s); C.marcaAnoVisto(st, R, HJ); assert.equal(st.fech.anos['2026'].foto.entrou, 3600000); assert.equal(st.fech.anos['2026'].visto, HJ);
  assert.equal(C.marcaAnoVisto(st, R, '2027-01-20'), false); assert.ok(!/Mercado|Lazer/.test(C.textoCompartilharAno(R)));
});

test('mediana resiste ao mês atípico e o IPVA não entra duas vezes', () => {
  const s = ano(12, { ipva: true }), T = C.tetosTipicos(s, { hoje: HJ });
  assert.equal(T.meses, 12); assert.equal(T.valores.lazer, 20000); // julho de R$ 2.000 não puxa o teto
  // Com só 5 meses, 3 deles com IPVA: sem tirar, o teto de Impostos viria de R$ 600
  const c = ano(5); for (const m of ['2026-08', '2026-09', '2026-10']) c.tx.push({ id: 'ipva' + m, date: m + '-20', desc: 'IPVA ' + m, amount: -60000, cat: 'impostos' });
  assert.equal(C.tetosTipicos(c, { hoje: HJ }).valores.impostos, 60000);
  const r = C.rascunhoAno(c, 2027, { hoje: HJ }); assert.ok(r.despesas.some(d => d.modelo === 'ipva' && d.value === 180000 && d.parc === 3));
  const P = C.planoAno(c, r, { hoje: HJ, metodo: 'envelopes' });
  assert.equal(P.tetos.linhas.find(l => l.c === 'impostos'), undefined); assert.equal(P.tetos.excluidos, 3);
  assert.equal(P.despesas.porMes, 20000); // R$ 1.800 do IPVA em 3 parcelas a partir de agosto: R$ 200 por mês
  assert.equal(P.cabe.tetos, 80000 + 20000); assert.equal(P.cabe.folga, 300000 - 100000 - 20000);
});

test('renda: reajuste do mínimo 162100 → 174300, percentual e 13º em novembro e dezembro', () => {
  assert.equal(C.rendaAno(162100, 'minimo', 0, 2027), 174300); assert.equal(C.rendaAno(324200, 'minimo', 0, 2027), 348600);
  assert.equal(C.rendaAno(300000, 'pct', 500, 2027), 315000); assert.equal(C.rendaAno(300000, 'igual', 500, 2027), 300000); assert.equal(C.rendaAno(0, 'minimo', 0, 2027), 0);
  assert.equal(C.pertoDoMinimo(165000, 2026), true); assert.equal(C.pertoDoMinimo(300000, 2026), false); assert.equal(C.minimoDe(2027), 174300);
  const s = ano(12), p = C.rascunhoAno(s, 2027, { hoje: HJ });
  assert.equal(p.renda, 300000); assert.equal(p.mes13, 0); // sem salário da CLT lembrado, não supõe 13º
  const e = C.extrasDoAno(s, { ...p, mes13: 11, mesFerias: 7 }, 300000);
  assert.deepEqual(e.itens.map(x => [x.ym, x.valor]), [['2027-11', 150000], ['2027-12', 150000], ['2027-07', 100000]]); assert.ok(e.itens.every(x => x.estimado));
  s.clt = { salario: 300000, media: 0, dependentes: 0 }; const e2 = C.extrasDoAno(s, { ...p, mes13: 11 }, 300000);
  assert.equal(e2.itens[0].valor, 150000); assert.ok(e2.itens[1].valor < 150000); assert.equal(e2.itens.every(x => !x.estimado), true); assert.equal(e2.clt, true);
  assert.deepEqual(C.extrasDoAno(s, { ...p, mes13: 12 }, 300000).itens.map(x => x.ym), ['2027-12']);
  assert.equal(C.rascunhoAno(s, 2027, { hoje: HJ }).mes13, 11);
});

test('normaliza com fech.prox corrompido', () => {
  assert.equal(C.normaliza({ fech: { prox: 'x' } }).fech.prox, null); assert.equal(C.normaliza({ fech: { prox: { ano: 1 } } }).fech.prox, null);
  const p = C.normaliza({ fech: { anos: { 2026: { visto: '2027-01-02', foto: { entrou: -5, saiu: 10, sobra: -3 } }, lixo: {} }, prox: { ano: 2027, passo: 99, renda: -1, reajuste: 'tudo', pct: 1e9, mes13: 5, mesFerias: 13, tetos: { lazer: 100, '<b>': 5, mercado: -1 },
    metas: [{ id: 'ano2027-m1', name: 'Viagem', target: 500000, due: '2027-07' }, { id: 'x', target: 1, due: '2027-01' }, { id: 'ano2027-m2', target: 0, due: '2027-01' }, { id: 'ano2027-m3', target: 1, due: 'julho' }],
    despesas: [{ id: 'a', name: 'IPVA', value: 100, months: [2, 2, 13], parc: 99, modelo: 'ipva' }, { id: '', months: [1] }, { id: 'b', months: [] }], ipva: { uf: 'RJ', final: 12 },
    aplicado: { at: '2027-01-05', plan: { method: 'envelopes', income: 1, amounts: { envelopes: { lazer: 100 }, x: {} } }, metas: { criadas: ['ano2027-m1', 'zzz'], antes: [{ id: 'g', target: 0 }] }, anuais: { criadas: [5, 'a'], antes: 'x' } } } } }).fech;
  assert.deepEqual(p.anos, { 2026: { visto: '2027-01-02', foto: { entrou: 0, saiu: 10, sobra: -3, guardou: 0, meses: 0 } } });
  const x = p.prox;
  assert.equal(x.passo, 1); assert.equal(x.renda, 0); assert.equal(x.reajuste, 'igual'); assert.equal(x.pct, 0); assert.equal(x.mes13, 0); assert.equal(x.mesFerias, 0);
  assert.deepEqual(x.tetos, { lazer: 100 }); assert.deepEqual(x.metas.map(m => m.id), ['ano2027-m1']); assert.equal(x.despesas.length, 1); assert.deepEqual(x.despesas[0].months, [2]); assert.equal(x.despesas[0].parc, 1);
  assert.deepEqual(x.ipva, { uf: '', final: -1, parc: 1 }); assert.deepEqual(x.aplicado.plan.amounts, { envelopes: { lazer: 100 } }); assert.deepEqual(x.aplicado.metas, { criadas: ['ano2027-m1'], antes: [] }); assert.deepEqual(x.aplicado.anuais, { criadas: ['a'], antes: [] });
  assert.equal(normalizeState({ fech: { prox: { ano: 2027 } } }).fech.prox.ano, 2027);
});

test('aplicar e desfazer: prévia, idempotente, ids estáveis e IPVA pela placa', () => {
  const s = normalizeState(ano(12, { ipva: true })); s.plan.method = 'envelopes'; s.plan.amounts = { envelopes: { lazer: 15000 } };
  s.goals.list.push({ id: 'g1', name: 'Carro', target: 1200000, due: '2027-12-31', created: '2026-01-01', upd: '', deposits: [] });
  const r = C.rascunhoAno(s, 2027, { hoje: HJ });
  Object.assign(r, { reajuste: 'pct', pct: 500, ipva: { uf: 'MG', final: 7, parc: 3 }, metas: [{ id: 'ano2027-m1', name: 'Viagem', target: 600000, due: '2027-06' }], tetos: { lazer: 25000 } });
  s.fech.prox = r; const antes = JSON.stringify({ plan: s.plan, goals: s.goals, anuais: s.anuais });
  const ctx = { hoje: HJ, metodo: 'envelopes' }, M = C.mudancasAno(s, r, ctx);
  assert.equal(JSON.stringify({ plan: s.plan, goals: s.goals, anuais: s.anuais }), antes, 'a prévia não muda nada');
  assert.ok(M.textos.some(t => /Renda do plano: de R\$ 0 para R\$ 3\.150/.test(t)));
  assert.ok(M.textos.some(t => /Envelope de Lazer: de R\$ 150 para R\$ 250/.test(t)));
  assert.ok(M.textos.some(t => /Nova meta: Viagem, R\$ 6\.000 até junho de 2027 \(R\$ 1\.000 por mês\)/.test(t)));
  assert.ok(M.textos.some(t => /Nova despesa do ano: IPVA, R\$ 1\.800 em 3 parcelas a partir de fevereiro/.test(t)));
  const P = M.P; assert.equal(P.metas.porMes, 100000 + 100000); // Viagem (6.000 em 6 meses) + Carro (12.000 em 12 meses)
  C.aplicarAno(s, ctx, HJ); const uma = JSON.stringify({ plan: s.plan, goals: s.goals, anuais: s.anuais });
  assert.equal(s.plan.income, 315000); assert.equal(s.plan.amounts.envelopes.lazer, 25000); assert.equal(s.plan.amounts.envelopes.alimentacao, 80000); assert.equal(s.plan.amounts.envelopes.impostos, undefined);
  const ip = s.anuais.list.find(x => x.modelo === 'ipva'); assert.deepEqual(ip.months, [2]); assert.equal(ip.parc, 3); assert.equal(ip.dia, 18); assert.deepEqual(ip.placa, { uf: 'MG', final: 7 }); assert.equal(ip.id, 'ano2027-ipva');
  assert.equal(s.goals.list.filter(g => g.id === 'ano2027-m1').length, 1); assert.equal(s.goals.list.find(g => g.id === 'ano2027-m1').due, '2027-06-30');
  C.aplicarAno(s, ctx, HJ); assert.equal(JSON.stringify({ plan: s.plan, goals: s.goals, anuais: s.anuais }), uma, 'aplicar de novo não duplica');
  const z = normalizeState(JSON.parse(JSON.stringify(s))); assert.ok(z.fech.prox.aplicado); assert.equal(z.goals.list.length, 2); assert.equal(z.anuais.list[0].placa.uf, 'MG');
  C.desfazerAno(s); assert.equal(JSON.stringify({ plan: s.plan, goals: s.goals, anuais: s.anuais }), antes, 'desfazer volta tudo'); assert.equal(s.fech.prox.aplicado, null);
  assert.deepEqual(C.desfazerAno(s), { ficaram: [] });
  // Meta criada que já recebeu dinheiro fica ao desfazer
  C.aplicarAno(s, ctx, HJ); s.goals.list.find(g => g.id === 'ano2027-m1').deposits.push({ id: 'd', date: HJ, value: 1000 });
  assert.deepEqual(C.desfazerAno(s).ficaram, ['Viagem']);
});

test('métodos por percentual, sem método e metas que não cabem', () => {
  const s = normalizeState(ano(12)); s.plan.method = 'r503020'; const r = C.rascunhoAno(s, 2027, { hoje: HJ, metodo: 'r503020' });
  const M = C.mudancasAno(s, r, { hoje: HJ, metodo: 'r503020' }); assert.equal(M.plano.amounts, undefined); assert.match(M.aviso, /referência/); assert.equal(r.usarEnvelopes, false);
  const k = normalizeState(ano(12)); k.plan.method = 'kakebo'; const rk = { ...C.rascunhoAno(k, 2027, { hoje: HJ }), metas: [{ id: 'ano2027-m1', name: 'Viagem', target: 120000, due: '2027-12' }] };
  assert.deepEqual(C.mudancasAno(k, rk, { hoje: HJ, metodo: 'kakebo' }).plano.save, [0, 10000]);
  const n = normalizeState(ano(12)); n.fech.prox = C.rascunhoAno(n, 2027, { hoje: HJ, metodo: '' }); assert.equal(n.fech.prox.usarEnvelopes, true);
  C.aplicarAno(n, { hoje: HJ, metodo: '' }, HJ); assert.equal(n.plan.method, 'envelopes'); assert.equal(n.plan.amounts.envelopes.alimentacao, 80000);
  C.desfazerAno(n); assert.equal(n.plan.method, ''); assert.equal(n.plan.amounts.envelopes, undefined);
  // Não cabe: R$ 3.000 de renda, R$ 1.000 de tetos e uma meta de R$ 30.000 em 6 meses (R$ 5.000 por mês)
  const p = { ...C.rascunhoAno(n, 2027, { hoje: HJ }), metas: [{ id: 'ano2027-m1', name: 'Carro', target: 3000000, due: '2027-06' }] }, P = C.planoAno(n, p, { hoje: HJ, metodo: 'envelopes' });
  assert.equal(P.cabe.ok, false); assert.equal(P.cabe.falta, 500000 + 100000 - 300000); assert.equal(P.cabe.adiar.para, '2028-03'); assert.equal(P.cabe.adiar.porMes, 200000);
  // Renda zero: sem reajuste e sem mudança de renda
  const v = normalizeState(emptyState()), pv = C.rascunhoAno(v, 2027, { hoje: HJ }); assert.equal(pv.renda, 0); assert.equal(C.planoAno(v, { ...pv, reajuste: 'minimo' }, { hoje: HJ }).renda.valor, 0);
});

test('lembretes do começo do ano', () => {
  const s = normalizeState(ano(12)), p = { ...C.rascunhoAno(s, 2027, { hoje: HJ }), ipva: { uf: 'SP', final: 6, parc: 1 } };
  const l = C.lembretesDoAno(s, p);
  assert.deepEqual(l.map(x => x.id).slice(0, 5), ['ipva', 'iptu', 'informes', 'irpf', 'abono']);
  assert.match(l[0].quando, /3% de desconto até 18\/01 \(SP, final 6\)/); assert.equal(l.find(x => x.id === 'irpf').confirmar, true);
  s.anuais.list.push({ id: 'mat', name: 'Matrícula escolar', value: 90000, months: [1], parc: 1, dia: 0, cat: 'educacao', modelo: 'matricula', deps: [], pagos: [], contas: [] });
  assert.match(C.lembretesDoAno(s, { ...p, despesas: [] }).at(-1).quando, /Matrícula escolar: R\$ 900/);
  assert.deepEqual(C.lembretesDoAno(s, { ...p, ano: 2030 }).map(x => x.id), ['anuais']); // ano sem calendário: só as despesas do ano
});
