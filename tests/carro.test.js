import test from 'node:test'; import assert from 'node:assert/strict';
import * as C from '../js/carro-calc.js';
import * as D from '../js/duplicados-calc.js';
import { emptyState, normalizeState } from '../js/state.js';

const V = { id: 'v1', nome: 'Gol', tipo: 'carro', comb: 'flex', km: 0, valor: 0, deprec: 10 };
const ab = (date, km, litros, total, o = {}) => ({ id: date + km, veic: 'v1', date, km, litros, total, cheio: true, comb: 'gasolina', ...o });
const carro = (o = {}) => C.normaliza({ carro: { veiculos: [V], ...o } }).carro;

test('normaliza: vazio, lixo, limites e datas inválidas', () => {
  assert.deepEqual(C.normaliza({}).carro, C.carroVazio()); assert.deepEqual(C.normaliza(null).carro, C.carroVazio());
  assert.deepEqual(emptyState().carro, C.carroVazio());
  const c = C.normaliza({ carro: {
    veiculos: [{ ...V, placa: 'abc-1d23', km: -5, valor: 1.5, deprec: 300, comb: 'jato' }, { id: 'v2', nome: '' }, { ...V, nome: 'Repetido' }, ...Array.from({ length: 15 }, (_, i) => ({ id: 'x' + i, nome: 'Moto ' + i, tipo: 'moto', comb: 'gasolina' }))],
    abast: [ab('2026-02-30', 100, 40, 20000), ab('2026-03-01', 100, NaN, 20000), ab('2026-03-01', 100, 40, 0), ab('2026-03-02', 100, 40, 20000, { veic: 'nada' }), ab('2026-03-03', 1e9, 40, 20000, { comb: 'diesel', cheio: 'x' }), ab('2026-03-04', 200, Infinity, 1)],
    manut: [{ veic: 'v1', tipo: 'xyz', nome: 'Filtro', date: '2026-03-01', cadaKm: 999999, cadaMeses: 12.5, proxData: '2026-13-01' }, { veic: 'v1', tipo: 'oleo', date: '' }],
    conf: { avisoKm: -1, avisoDias: 15, conta: 'Nubank' } } }).carro;
  assert.equal(c.veiculos.length, C.MAX_VEIC); const v = c.veiculos[0];
  assert.equal(v.placa, 'ABC1D23'); assert.equal(v.km, 0); assert.equal(v.valor, 0); assert.equal(v.deprec, 10); assert.equal(v.comb, 'flex');
  assert.equal(c.abast.length, 1); assert.equal(c.abast[0].km, 0); assert.equal(c.abast[0].comb, 'gasolina', 'flex só aceita gasolina ou etanol'); assert.equal(c.abast[0].cheio, true);
  assert.equal(c.manut.length, 1); assert.equal(c.manut[0].tipo, 'outro'); assert.equal(c.manut[0].cadaKm, 0); assert.equal(c.manut[0].cadaMeses, 0); assert.equal(c.manut[0].proxData, '');
  assert.deepEqual(c.conf, { avisoKm: 1000, avisoDias: 15, lancar: true, conta: 'Nubank' });
  assert.equal(normalizeState({ carro: { veiculos: [V], abast: [ab('2026-03-01', 1000, 40, 24000)] } }).carro.abast.length, 1);
  assert.equal(C.normaliza({ carro: { veiculos: [V], abast: Array.from({ length: 3100 }, (_, i) => ab('2026-01-01', i + 1, 1, 100)) } }).carro.abast.length, C.MAX_ABAST);
  assert.ok(!C.dataOk('2026-02-29') && C.dataOk('2028-02-29'));
});

test('números digitados: litros, preço, km e completar o abastecimento', () => {
  assert.equal(C.numero('40,5'), 40.5); assert.equal(C.numero('40.5'), 40.5); assert.equal(C.numero('5,899'), 5.899); assert.equal(C.numero('5.899'), 5.899);
  assert.equal(C.numero('1.234,56'), 1234.56); assert.equal(C.numero('R$ 250'), 250); assert.equal(C.numero('abc'), null); assert.equal(C.numero(''), null); assert.equal(C.numero('-3'), null);
  assert.equal(C.numero('45.300', true), 45300); assert.equal(C.numero('1.234.567', true), 1234567); assert.equal(C.numero('45300', true), 45300);
  assert.deepEqual(C.completaAbast({ litros: 40, preco: 5.899 }), { litros: 40, total: 23596, preco: 5.899 });
  const r = C.completaAbast({ preco: 5, total: 20000 }); assert.equal(r.litros, 40); assert.equal(r.total, 20000);
  assert.equal(C.completaAbast({ litros: 40, total: 24000 }).preco, 6);
  assert.equal(C.completaAbast({ litros: 40 }), null); assert.equal(C.completaAbast({}), null);
});

test('consumo tanque cheio a tanque cheio, com parciais no meio', () => {
  const abast = [
    ab('2026-01-05', 9800, 10, 6000, { cheio: false }), // antes do primeiro cheio: não conta
    ab('2026-01-10', 10000, 40, 24000), // primeiro cheio (referência)
    ab('2026-01-15', 10300, 20, 12000, { cheio: false }), // parcial
    ab('2026-01-20', 10600, 25, 15000), // cheio: 600 km com 45 l
    ab('2026-02-01', 11100, 40, 17000, { comb: 'etanol' }), // cheio: 500 km com 40 l de etanol
  ];
  const t = C.trechos(abast, 'v1');
  assert.equal(t.length, 2);
  assert.equal(t[0].km, 600); assert.equal(t[0].litros, 45); assert.equal(t[0].custo, 27000); assert.ok(Math.abs(t[0].kml - 13.333) < 0.001); assert.equal(t[0].comb, 'gasolina');
  assert.equal(t[1].kml, 12.5); assert.equal(t[1].comb, 'etanol');
  const c = C.consumo(abast, 'v1');
  assert.equal(c.km, 1100); assert.equal(c.litros, 85); assert.ok(Math.abs(c.kml - 1100 / 85) < 1e-9);
  assert.equal(c.custoKm, (27000 + 17000) / 1100, 'custo por km em centavos: só o combustível dos trechos medidos');
  assert.ok(Math.abs(c.por.gasolina.kml - 13.333) < 0.001); assert.equal(c.por.etanol.kml, 12.5); assert.equal(c.ultimo.kml, 12.5);
  // fora de ordem na lista, mistura de combustível no mesmo trecho e km que não avança
  const mix = C.trechos([abast[3], abast[1], ab('2026-01-15', 10300, 20, 12000, { cheio: false, comb: 'etanol' })], 'v1');
  assert.equal(mix.length, 1); assert.equal(mix[0].comb, 'misto');
  assert.equal(C.trechos([ab('2026-01-10', 10000, 40, 1), ab('2026-01-11', 10000, 40, 1)], 'v1').length, 0);
  assert.deepEqual(C.consumo([], 'v1').trechos, []); assert.equal(C.consumo([], 'v1').kml, 0);
});

test('lembretes por km e por data, com o mais recente de cada tipo', () => {
  const c = carro({ abast: [ab('2026-11-01', 48000, 40, 24000), ab('2026-12-01', 49500, 40, 24000)], manut: [
    { id: 'o1', veic: 'v1', tipo: 'oleo', date: '2025-06-01', km: 30000, cadaKm: 10000, cadaMeses: 12 }, // superado pelo o2
    { id: 'o2', veic: 'v1', tipo: 'oleo', date: '2026-02-01', km: 40000, cadaKm: 10000, cadaMeses: 12 }, // próximo: km 50.000 ou 01/02/2027
    { id: 'l1', veic: 'v1', tipo: 'licenciamento', date: '2025-12-15', cadaMeses: 12 }, // vence 15/12/2026: vencido
    { id: 'p1', veic: 'v1', tipo: 'pneus', date: '2026-01-01', km: 20000, cadaKm: 40000 }, // km 60.000: ok
    { id: 'm1', veic: 'v1', tipo: 'multa', nome: 'Velocidade', date: '2026-12-10', proxData: '2027-01-20' }, // 21 dias: perto
    { id: 's1', veic: 'v1', tipo: 'seguro', date: '2026-01-01', cadaMeses: 12, semLembrete: true },
  ] });
  const l = C.lembretes(c, 'v1', '2026-12-30'), por = id => l.find(x => x.m.id === id);
  assert.equal(l.length, 4); assert.ok(!por('o1') && !por('s1'));
  const o = por('o2'); assert.equal(o.proxKm, 50000); assert.equal(o.faltaKm, 500); assert.equal(o.porKm, 'perto'); assert.equal(o.proxData, '2027-02-01'); assert.equal(o.porData, 'ok'); assert.equal(o.estado, 'perto');
  assert.ok(o.diasEstimados > 0 && o.diasEstimados < 15, 'ritmo de 50 km por dia');
  assert.equal(por('l1').proxData, '2026-12-15'); assert.equal(por('l1').estado, 'vencido'); assert.equal(por('l1').faltaDias, -15);
  assert.equal(por('p1').estado, 'ok'); assert.equal(por('m1').estado, 'perto'); assert.equal(por('m1').faltaDias, 21);
  assert.equal(l[0].m.id, 'l1', 'vencido primeiro'); assert.equal(l.at(-1).m.id, 'p1');
  // premissas: aviso com 300 km e 10 dias
  c.conf.avisoKm = 300; c.conf.avisoDias = 10;
  const l2 = C.lembretes(c, 'v1', '2026-12-30'); assert.equal(l2.find(x => x.m.id === 'o2').estado, 'ok'); assert.equal(l2.find(x => x.m.id === 'm1').estado, 'ok');
  // passou do km
  c.abast.push(ab('2026-12-29', 50200, 30, 18000)); c.conf.avisoKm = 1000;
  const o3 = C.lembretes(c, 'v1', '2026-12-30').find(x => x.m.id === 'o2'); assert.equal(o3.faltaKm, -200); assert.equal(o3.estado, 'vencido');
  assert.equal(C.somaMeses('2026-01-31', 1), '2026-02-28'); assert.equal(C.somaMeses('2026-12-15', 12), '2027-12-15');
});

test('gasto do mês, média dos últimos 3 meses e custo de ter o carro', () => {
  const c = carro({ veiculos: [{ ...V, valor: 4000000, deprec: 10 }], abast: [ab('2026-09-10', 10000, 40, 24000), ab('2026-10-10', 10500, 40, 24000), ab('2026-11-10', 11000, 40, 24000), ab('2026-12-10', 11500, 40, 24000)],
    manut: [{ veic: 'v1', tipo: 'oleo', date: '2026-12-05', km: 11400, valor: 30000 }, { veic: 'v1', tipo: 'ipva', date: '2026-10-01', valor: 150000 }] });
  assert.deepEqual(C.gastoMes(c, 'v1', '2026-12'), { comb: 24000, manut: 30000, total: 54000 });
  assert.deepEqual(C.media3(c, 'v1', '2026-12'), { media: Math.round((24000 + 174000 + 24000) / 3), meses: 3 });
  assert.deepEqual(C.media3(c, 'v1', '2026-10'), { media: 24000, meses: 1 }, 'só os meses desde o primeiro registro');
  assert.equal(C.media3(c, 'v1', '2026-09'), null);
  const r = C.custoAno(c, 'v1', '2026-12-30', [{ modelo: 'seguro-carro', value: 240000, months: [6] }, { modelo: 'ipva', value: 999999, months: [1] }]);
  assert.equal(r.partes.combustivel, 96000); assert.equal(r.partes.manutencao, 30000); assert.equal(r.partes.ipva, 150000, 'IPVA anotado vale mais que o previsto');
  assert.equal(r.partes.seguro, 240000); assert.deepEqual(r.previsto, { seguro: 240000 });
  assert.equal(r.meses, 4); assert.ok(r.estimado); assert.equal(r.deprec, 400000);
  assert.equal(r.registrado, 276000); assert.equal(r.ano, 276000 / 4 * 12 + 240000 + 400000); assert.equal(r.porMes, Math.round(r.ano / 12)); assert.equal(r.km, 1500);
  // dois veículos: Despesas do ano não entram (não dá para saber de qual é)
  c.veiculos.push({ ...V, id: 'v2', nome: 'Moto' });
  assert.equal(C.custoAno(c, 'v1', '2026-12-30', [{ modelo: 'seguro-carro', value: 240000, months: [6] }]).partes.seguro, 0);
});

test('etanol ou gasolina: regra dos 70% e consumo real', () => {
  const a = C.etanolOuGasolina({ pe: 4.0, pg: 6.0 }); assert.ok(Math.abs(a.razao - 0.6667) < 0.001); assert.equal(a.regra70, 'etanol'); assert.equal(a.real, null);
  assert.equal(C.etanolOuGasolina({ pe: 4.5, pg: 6.0 }).regra70, 'gasolina'); assert.equal(C.etanolOuGasolina({ pe: 4.2, pg: 6.0 }).regra70, 'empate');
  // carro que faz 8 km/l no etanol e 10 na gasolina: limite de 80%; etanol a 75% compensa, apesar da regra dos 70%
  const b = C.etanolOuGasolina({ pe: 4.5, pg: 6.0, kmlE: 8, kmlG: 10 });
  assert.equal(b.regra70, 'gasolina'); assert.equal(b.real.limite, 0.8); assert.equal(b.real.melhor, 'etanol');
  assert.ok(Math.abs(b.real.custoKmE - 0.5625) < 1e-9); assert.ok(Math.abs(b.real.custoKmG - 0.6) < 1e-9); assert.ok(Math.abs(b.real.economia100 - 3.75) < 1e-9);
  assert.equal(C.etanolOuGasolina({ pe: 0, pg: 6 }), null);
});

test('integração: lançamentos que parecem combustível, vínculo e barreira de duplicados', () => {
  const s = emptyState(); s.carro = carro();
  s.tx = [{ id: 't1', date: '2026-12-20', desc: 'POSTO AVENIDA', amount: -22000, cat: 'transporte', account: 'Conta', manual: false },
    { id: 't2', date: '2026-12-21', desc: 'SHELL SELECT', amount: -5000, cat: 'transporte', account: 'Conta' },
    { id: 't3', date: '2026-12-22', desc: 'Mercado Bom Preço', amount: -9000, cat: 'alimentacao', account: 'Conta' },
    { id: 't4', date: '2026-12-22', desc: 'Auto Posto Ipiranga', amount: 22000, cat: '_receita', account: 'Conta' },
    { id: 't5', date: '2026-01-02', desc: 'POSTO VELHO', amount: -1000, cat: 'transporte', account: 'Conta' }];
  assert.deepEqual(C.sugestoes(s, '2026-12-30').map(t => t.id), ['t2', 't1']);
  s.carro.abast.push({ ...ab('2026-12-20', 1000, 40, 22000), tx: 't1' });
  assert.deepEqual(C.sugestoes(s, '2026-12-30').map(t => t.id), ['t2'], 'lançamento já ligado sai da lista');
  assert.ok(C.pareceCombustivel('PAG*BRMANIA') && C.pareceCombustivel('BR MANIA CENTRO') && C.pareceCombustivel('Etanol') && !C.pareceCombustivel('Pastelaria'));
  const t = C.novoLancamento({ id: 'n1', date: '2026-12-20', total: 22000, desc: 'Combustível Gol', cat: 'xyz', conta: 'Manual', centros: new Set(s.centers.map(c => c.id)) });
  assert.deepEqual([t.amount, t.cat, t.src, t.manual], [-22000, 'transporte', 'manual', true]);
  assert.equal(D.procuraParecidos(s, t)[0]?.tx.id, 't1', 'a barreira acha o mesmo gasto que veio do extrato');
  assert.equal(C.centroSugerido('ipva', new Set(['impostos', 'transporte'])), 'impostos'); assert.equal(C.centroSugerido('oleo', new Set(['outros'])), 'outros');
});
