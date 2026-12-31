import test from 'node:test'; import assert from 'node:assert/strict';
import * as A from '../js/anuais-calc.js';
import { emptyState, normalizeState } from '../js/state.js';

const item = (o = {}) => A.normaliza({ anuais: { list: [{ name: 'IPVA', value: 180000, months: [1], parc: 1, ...o }] } }).anuais.list[0];
const dep = (date, value, ref) => ({ id: date + value, date, value, ...(ref && { ref }) });

test('normaliza: vazio, lixo e limites', () => {
  assert.deepEqual(A.normaliza({}).anuais, { list: [], incluiMes: false });
  assert.deepEqual(A.normaliza(null).anuais, { list: [], incluiMes: false });
  const a = A.normaliza({ anuais: { incluiMes: true, list: [
    { name: 'IPTU', value: 120000, months: [2, 2, 13, 0, 'x', 11], parc: 30, dia: 40, cat: '_receita', modelo: 'iptu', deps: [dep('2026-12-01', 500), { date: 'x', value: 1 }, dep('2026-11-01', -200, '2026-11'), dep('2026-10-01', 300, 'nada')], pagos: ['2026-02', '2026-13', '2026-02'], contas: [{ ref: '2026-02', id: 'b1' }, { ref: 'x', id: 'b2' }] },
    { name: 'Sem valor', value: 0, months: [1] }, { name: 'Sem mês', value: 100, months: [] },
    ...Array(70).fill({ name: 'X', value: 100, months: [3] })] } }).anuais;
  assert.equal(a.incluiMes, true); assert.equal(a.list.length, A.MAX_ITENS);
  const x = a.list[0];
  assert.deepEqual(x.months, [2, 11]); assert.equal(x.parc, 1); assert.equal(x.dia, 0); assert.equal(x.cat, ''); assert.equal(x.modelo, 'iptu');
  assert.deepEqual(x.deps.map(d => d.value), [300, -200, 500]); assert.equal(x.deps[0].ref, undefined); assert.equal(x.deps[1].ref, '2026-11');
  assert.deepEqual(x.pagos, ['2026-02']); assert.deepEqual(x.contas, [{ ref: '2026-02', id: 'b1' }]); assert.ok(x.id);
  assert.deepEqual(emptyState().anuais, { list: [], incluiMes: false });
  assert.equal(normalizeState({ anuais: { list: [{ name: 'IPVA', value: 1000, months: [1] }] } }).anuais.list[0].name, 'IPVA');
});

test('meses: soma, diferença e virada do ano', () => {
  assert.equal(A.somaMes('2026-12', 1), '2027-01'); assert.equal(A.somaMes('2027-01', -1), '2026-12'); assert.equal(A.somaMes('2026-03', 22), '2028-01');
  assert.equal(A.mesesEntre('2026-11', '2027-01'), 2); assert.equal(A.mesesEntre('2027-01', '2026-11'), -2);
  assert.equal(A.dataVenc({ dia: 31 }, '2027-02'), '2027-02-28'); assert.equal(A.dataVenc({ dia: 0 }, '2027-02'), '2027-02-01');
});

test('parcelas: soma certa e resto na primeira', () => {
  assert.deepEqual(A.parcelas(100000, 3), [33334, 33333, 33333]);
  assert.equal(A.parcelas(123457, 10).reduce((a, b) => a + b, 0), 123457);
  assert.deepEqual(A.parcelas(5000, 1), [5000]);
});

test('ocorrências: parcelas espalhadas, vários meses e ano virando', () => {
  const iptu = item({ name: 'IPTU', value: 100000, months: [11], parc: 3 }); // nov, dez, jan
  assert.deepEqual(A.ocorrencias(iptu, '2026-12', '2027-11').map(o => [o.ym, o.value, o.parcela, o.ciclo]),
    [['2026-12', 33333, 2, '2026-11'], ['2027-01', 33333, 3, '2026-11'], ['2027-11', 33334, 1, '2027-11']]);
  const datas = item({ name: 'Mães e Pais', value: 20000, months: [5, 8] });
  assert.deepEqual(A.ocorrencias(datas, '2026-06', '2027-05').map(o => o.ym), ['2026-08', '2027-05']);
  // Dois ciclos no mesmo mês viram um só vencimento.
  const junta = item({ value: 30000, months: [1, 2], parc: 2 });
  assert.deepEqual(A.ocorrencias(junta, '2027-01', '2027-03').map(o => [o.ym, o.value]), [['2027-01', 15000], ['2027-02', 30000], ['2027-03', 15000]]);
});

test('calendário: total por mês e mês mais pesado', () => {
  const list = [item({ id: 'a', name: 'IPVA', value: 180000, months: [1] }), item({ id: 'b', name: 'IPTU', value: 100000, months: [1] }), item({ id: 'c', name: 'Material', value: 60000, months: [1] }), item({ id: 'd', name: 'Natal', value: 50000, months: [12] })];
  const c = A.calendario(list, '2026-12');
  assert.equal(c.meses.length, 12); assert.equal(c.meses[0].ym, '2026-12'); assert.equal(c.meses[11].ym, '2027-11');
  assert.equal(c.pesado.ym, '2027-01'); assert.equal(c.pesado.total, 340000); assert.deepEqual(c.pesado.itens.map(i => i.name), ['IPVA', 'IPTU', 'Material']);
  assert.equal(c.total, 390000); assert.equal(A.calendario([], '2026-12').pesado, null);
});

test('plano: divide pelos meses que faltam, sem contar o mês do vencimento', () => {
  const x = item({ value: 120000, months: [1] });
  let p = A.plano(x, '2026-03'); // mar a dez: 10 meses
  assert.equal(p.proxima.ym, '2027-01'); assert.equal(p.porMes, 12000); assert.equal(p.agora, 0); assert.equal(p.alvo, 120000); assert.equal(p.tranquilo, 10000);
  assert.equal(A.plano(x, '2026-03', true).porMes, Math.ceil(120000 / 11)); // contando janeiro
  p = A.plano(x, '2026-12'); assert.equal(p.porMes, 120000); // ano virando: só dezembro
  x.deps = [dep('2026-06-01', 60000)]; p = A.plano(x, '2026-12');
  assert.equal(p.tem, 60000); assert.equal(p.porMes, 60000); assert.equal(p.pct, 50); assert.equal(p.proxima.cobre, false);
  p = A.plano(x, '2027-01'); assert.equal(p.agora, 60000); assert.equal(p.porMes, 0); // vence já: falta agora
});

test('plano: atraso no ritmo tranquilo (total do ano ÷ 12)', () => {
  const x = item({ value: 120000, months: [1] });
  let p = A.plano(x, '2026-07'); // jul a dez: 6 meses; no ritmo de 10.000, já deveria ter 60.000
  assert.equal(p.esperado, 60000); assert.equal(p.atraso, 60000); assert.equal(p.porMes, 20000);
  x.deps = [dep('2026-06-01', 60000)]; p = A.plano(x, '2026-07'); assert.equal(p.atraso, 0); assert.equal(p.porMes, 10000);
});

test('plano: parcelas e vários meses usam o vencimento mais apertado', () => {
  const ipva = item({ value: 180000, months: [1], parc: 3 }); // jan, fev, mar de 60.000
  let p = A.plano(ipva, '2026-11'); // jan: 2 meses para 60.000; fev: 3 para 120.000; mar: 4 para 180.000
  assert.deepEqual(p.passos.map(s => [s.ym, s.acumulado, s.meses]), [['2027-01', 60000, 2], ['2027-02', 120000, 3], ['2027-03', 180000, 4]]);
  assert.equal(p.porMes, 45000); assert.equal(p.alvo, 180000); assert.equal(p.ciclo.length, 3);
  const datas = item({ value: 20000, months: [5, 8] }); p = A.plano(datas, '2027-01'); // maio: 20.000 em 4; agosto: 40.000 em 7
  assert.equal(p.porMes, Math.ceil(40000 / 7)); assert.equal(p.alvo, 20000); assert.equal(p.anual, 40000);
});

test('plano: vencimento pago sai da conta e o próximo é no ano seguinte', () => {
  const x = item({ value: 120000, months: [1] }); x.pagos = ['2027-01'];
  const p = A.plano(x, '2027-01'); assert.equal(p.proxima.ym, '2028-01'); assert.equal(p.porMes, 10000); assert.equal(p.agora, 0);
  const iptu = item({ value: 100000, months: [2], parc: 10 }); iptu.pagos = ['2027-02', '2027-03'];
  const q = A.plano(iptu, '2027-03'); assert.equal(q.proxima.ym, '2027-04'); assert.equal(q.alvo, 80000); assert.equal(q.proxima.parcela, 3);
});

test('resumo e alertas de 30 dias', () => {
  const a = item({ id: 'a', name: 'IPVA', value: 180000, months: [1], dia: 20 }), b = item({ id: 'b', name: 'Natal', value: 60000, months: [12] });
  a.deps = [dep('2026-10-01', 90000)];
  const r = A.resumo([a, b], '2026-12');
  assert.equal(r.porMes, 90000); assert.equal(r.agora, 60000); assert.equal(r.guardado, 90000); assert.equal(r.anual, 240000); assert.equal(r.tranquilo, 20000);
  assert.equal(r.proxima.x.name, 'Natal');
  const al = A.alertas([a, b], '2026-12-30');
  assert.deepEqual(al.map(x => [x.x.name, x.dias]), [['Natal', -29], ['IPVA', 21]]);
  assert.deepEqual(A.alertas([a], '2026-11-15').length, 0); // mais de 30 dias
  a.deps.push(dep('2026-12-01', 90000)); assert.equal(A.alertas([a], '2026-12-30').length, 0); // guardado cobre
});

test('sugestão pelos lançamentos do último ano', () => {
  const tx = [
    { date: '2026-01-15', desc: 'PAG IPVA 2026 PARC 1', amount: -60500, cat: 'impostos' }, { date: '2026-02-15', desc: 'Pagamento Ipva parc 2', amount: -60500, cat: 'impostos' }, { date: '2026-03-15', desc: 'IPVA 3/3', amount: -60500, cat: 'impostos' },
    { date: '2026-02-10', desc: 'IPTU COTA UNICA', amount: -150000, cat: 'outros' }, { date: '2025-02-10', desc: 'IPTU antigo', amount: -1, cat: 'impostos' },
    { date: '2026-05-08', desc: 'Presente aniversario mae', amount: -20000, cat: 'lazer' }, { date: '2026-09-08', desc: 'Festa aniversario', amount: -30000, cat: 'lazer' },
    { date: '2026-04-01', desc: 'Estorno IPVA', amount: 1000, cat: 'impostos' }, { date: '2026-12-01', desc: 'IPVA mes atual', amount: -5, cat: 'impostos' },
  ];
  const ipva = A.sugestao(tx, 'IPVA', A.modelo('ipva'), '2026-12-30');
  assert.equal(ipva.value, 181500); assert.equal(ipva.parc, 3); assert.deepEqual(ipva.meses, [1]); assert.equal(ipva.n, 3); assert.equal(ipva.cat, 'impostos');
  const iptu = A.sugestao(tx, 'IPTU', A.modelo('iptu'), '2026-12-30');
  assert.equal(iptu.value, 150000); assert.deepEqual(iptu.meses, [2]); assert.equal(iptu.parc, 1);
  const aniv = A.sugestao(tx, 'Aniversários', A.modelo('aniversarios'), '2026-12-30');
  assert.deepEqual(aniv.meses, [5, 9]); assert.equal(aniv.value, 25000); assert.equal(aniv.parc, 1);
  assert.equal(A.sugestao(tx, 'Viagem para a praia', null, '2026-12-30'), null);
  assert.deepEqual(A.palavrasDe('Conta do condomínio extra', null), ['condominio', 'extra']);
  const s = emptyState(); s.tx = tx; const ach = A.achadosNosLancamentos(s, '2026-12-30').map(a => a.m.id);
  assert.ok(ach.includes('ipva') && ach.includes('iptu') && ach.includes('aniversarios'));
  s.anuais.list = [item({ modelo: 'ipva' })]; assert.ok(!A.achadosNosLancamentos(s, '2026-12-30').some(a => a.m.id === 'ipva'));
});

test('conta a vencer no formato de state.bills', () => {
  const x = item({ name: 'IPVA', value: 180000, months: [1], parc: 3, cat: 'impostos' }), o = A.plano(x, '2026-12').proxima;
  const b = A.contaDe(x, o, '2027-01-20');
  assert.deepEqual({ ...b, id: '' }, { id: '', name: 'IPVA (1/3)', amount: 60000, kind: 'unica', day: 1, date: '2027-01-20', cat: 'impostos', paid: [] });
  const n = normalizeState({ bills: [b] }).bills[0]; assert.equal(n.name, 'IPVA (1/3)'); assert.equal(n.date, '2027-01-20'); assert.equal(n.kind, 'unica');
});

test('IPVA 2027 pelo final da placa: MG e SP, finais 1 a 0', () => {
  const mg = { 1: '02-15', 2: '02-15', 3: '02-16', 4: '02-16', 5: '02-17', 6: '02-17', 7: '02-18', 8: '02-18', 9: '02-19', 0: '02-19' };
  const sp = { 1: '01-11', 2: '01-12', 3: '01-13', 4: '01-14', 5: '01-15', 6: '01-18', 7: '01-19', 8: '01-20', 9: '01-21', 0: '01-22' };
  for (let f = 0; f <= 9; f++) {
    const a = A.ipva('MG', f), b = A.ipva('SP', f);
    assert.equal(a.avista, '2027-' + mg[f]); assert.deepEqual(a.months, [2]); assert.equal(a.parc, 1); assert.equal(a.desconto, 3);
    assert.equal(b.avista, '2027-' + sp[f]); assert.deepEqual(b.months, [1]); assert.equal(b.dia, +sp[f].slice(3));
  }
  assert.deepEqual(A.ipva('MG', 7, { parc: 3 }).datas, ['2027-02-18', '2027-03-18', '2027-04-19']);
  assert.deepEqual(A.ipva('MG', 0, { parc: 3 }).datas, ['2027-02-19', '2027-03-19', '2027-04-20']);
  assert.deepEqual(A.ipva('SP', 6, { parc: 5 }).datas, ['2027-01-18', '2027-02-18', '2027-03-18', '2027-04-18', '2027-05-18']);
  assert.equal(A.ipva('MG', 1, { parc: 5 }).parc, 3); // MG só tem 3 parcelas
  assert.equal(A.ipva('RJ', 1), null); assert.equal(A.ipva('MG', 1, { ano: 2028 }), null); assert.equal(A.ipva('SP', 10), null);
  assert.match(A.ipva('MG', 1).link, /^https:\/\/www\.fazenda\.mg\.gov\.br\//);
});

test('normaliza guarda só estado e final da placa; sugestão devolve os ids achados', () => {
  const l = A.normaliza({ anuais: { list: [{ name: 'IPVA', value: 1, months: [2], placa: { uf: 'MG', final: 7, placa: 'ABC1D23' } }, { name: 'X', value: 1, months: [2], placa: { uf: 'RJ', final: 1 } }] } }).anuais.list;
  assert.deepEqual(l[0].placa, { uf: 'MG', final: 7 }); assert.equal(l[1].placa, undefined);
  const tx = [{ id: 'a', date: '2026-02-10', desc: 'IPVA 1/3', amount: -60000, cat: 'impostos' }, { id: 'b', date: '2026-03-10', desc: 'IPVA 2/3', amount: -60000, cat: 'impostos' }];
  assert.deepEqual(A.sugestao(tx, 'IPVA', A.modelo('ipva'), '2026-12-28').ids, ['a', 'b']);
});
