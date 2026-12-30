import test from 'node:test'; import assert from 'node:assert/strict';
import * as V from '../js/viagem-calc.js';
import { emptyState, normalizeState } from '../js/state.js';

const viagem = (o = {}) => V.normaliza({ viagem: { lista: [{ nome: 'Lisboa', ida: '2027-03-10', volta: '2027-03-16', pessoas: 2, ...o }] } }).viagem.lista[0];

test('normaliza: vazio, lixo, limites e vínculos', () => {
  assert.deepEqual(V.normaliza({}).viagem, { lista: [] });
  assert.deepEqual(V.normaliza(null).viagem, { lista: [] });
  assert.deepEqual(emptyState().viagem, { lista: [] });
  const tx = [{ id: 'a' }, { id: 'b' }];
  const v = V.normaliza({ tx, viagem: { lista: [
    { id: 'v1', nome: '', ida: '2027-03-10', volta: '2027-03-01', pessoas: 99, moeda: 'XXX', cotacao: -3, iof: 99999, guardado: -5,
      orc: { hospedagem: { v: 100000, modo: 'diapessoa', brl: true }, alimentacao: { v: 0 }, lixo: { v: 5 }, passeios: { v: 5000, modo: 'nada' } },
      reservas: [{ tipo: 'hotel', valor: 300000, parcelas: 50, data: '2026-12-01' }, { tipo: 'x', valor: 0 }, { tipo: 'passagem', valor: 10, cat: 'nada' }],
      gastos: [{ id: 'a', cat: 'alimentacao', orig: 5000, forma: 'cartao' }, { id: 'a', cat: 'outros' }, { id: 'zz', cat: 'outros' }, { id: 'b', cat: 'lixo', forma: 'pix' }] },
    { id: 'v1', ida: '2027-01-01' }, { nome: 'Sem data' }, ...Array(40).fill({ ida: '2027-05-01' })] } }).viagem.lista;
  assert.equal(v.length, V.MAX_VIAGENS);
  const x = v[0];
  assert.equal(x.nome, 'Viagem'); assert.equal(x.volta, '2027-03-10'); assert.equal(x.pessoas, 1); assert.equal(x.moeda, 'BRL'); assert.equal(x.cotacao, 1);
  assert.equal(x.iof, V.IOF_PADRAO); assert.equal(x.guardado, 0);
  assert.deepEqual(x.orc, { hospedagem: { v: 100000, modo: 'diapessoa' }, passeios: { v: 5000, modo: 'total' } }, 'brl só vale com moeda estrangeira');
  assert.equal(x.reservas.length, 2); assert.equal(x.reservas[0].parcelas, 1); assert.equal(x.reservas[0].cat, 'hospedagem'); assert.equal(x.reservas[1].cat, 'transporte');
  assert.deepEqual(x.gastos, [{ id: 'a', cat: 'alimentacao', orig: 5000, forma: 'cartao' }, { id: 'b', cat: 'outros' }], 'vínculo só para lançamento que existe, sem repetir');
  const y = viagem({ moeda: 'OUT', codigo: 'ars!', cotacao: 0.0061234567, volta: '2029-01-01' });
  assert.equal(y.codigo, 'ARS'); assert.equal(y.cotacao, 0.006123); assert.equal(V.dias(y), V.MAX_DIAS);
  assert.equal(normalizeState({ viagem: { lista: [{ nome: 'Rio', ida: '2027-01-02' }] } }).viagem.lista[0].nome, 'Rio');
  // Lançamento apagado some do vínculo ao gravar de novo
  const s = normalizeState({ tx: [{ id: 't1', date: '2027-03-11', desc: 'Jantar', amount: -5000 }], viagem: { lista: [{ ida: '2027-03-10', gastos: [{ id: 't1' }, { id: 't2' }] }] } });
  assert.deepEqual(s.viagem.lista[0].gastos.map(g => g.id), ['t1']);
});

test('datas: dias da viagem e situação', () => {
  const v = viagem();
  assert.equal(V.dias(v), 7);
  assert.deepEqual(V.situacao(v, '2027-03-01'), { fase: 'antes', faltam: 9, restantes: 7 });
  assert.deepEqual(V.situacao(v, '2027-03-12'), { fase: 'durante', dia: 3, restantes: 5 });
  assert.deepEqual(V.situacao(v, '2027-03-20'), { fase: 'depois', passaram: 4, restantes: 0 });
  assert.equal(V.somaMes('2026-12', 1), '2027-01'); assert.equal(V.mesesEntre('2026-12', '2027-03'), 3);
});

test('orçamento total, por dia e por pessoa, em reais e na moeda', () => {
  const v = viagem({ moeda: 'EUR', cotacao: 6.2, orc: {
    hospedagem: { v: 10000, modo: 'dia' },          // € 100 × 7 dias = € 700
    alimentacao: { v: 3000, modo: 'diapessoa' },    // € 30 × 7 × 2 = € 420
    seguro: { v: 15000, modo: 'pessoa', brl: true }, // R$ 150 × 2 = R$ 300
    compras: { v: 50000, modo: 'total' } } });     // € 500
  assert.equal(V.planejadoBase(v, 'hospedagem'), 70000); assert.equal(V.planejado(v, 'hospedagem'), 434000);
  assert.equal(V.planejado(v, 'alimentacao'), 260400);
  assert.equal(V.planejado(v, 'seguro'), 30000); assert.equal(V.planejadoMoeda(v, 'seguro'), 4839);
  assert.equal(V.planejado(v, 'transporte'), 0);
  assert.equal(V.orcamento(v), 434000 + 260400 + 30000 + 310000);
  assert.equal(V.orcamentoMoeda(v), 70000 + 42000 + 4839 + 50000);
  const b = viagem({ orc: { hospedagem: { v: 20000, modo: 'dia', brl: true } } });
  assert.equal(V.planejado(b, 'hospedagem'), 140000, 'viagem em reais não converte');
});

test('conversão de moeda e IOF', () => {
  assert.deepEqual(V.conversao(5000, 5.4), { reais: 27000, iof: 945, total: 27945 }, 'US$ 50 no cartão: 3,5% de IOF');
  assert.deepEqual(V.conversao(5000, 5.4, 350, 'especie'), { reais: 27000, iof: 0, total: 27000 });
  assert.deepEqual(V.conversao(12345, 5.4, 350, 'brl'), { reais: 12345, iof: 0, total: 12345 });
  assert.deepEqual(V.conversao(10000, 6, 638), { reais: 60000, iof: 3828, total: 63828 }, 'IOF editável');
  assert.equal(V.emReais(333, 0.33), 110);
  assert.equal(V.lerDecimal('5,43'), 5.43); assert.equal(V.lerDecimal('5.4321'), 5.4321); assert.equal(V.lerDecimal('R$ 1.234,56'), 1234.56);
  assert.equal(V.lerDecimal('1,234.5'), 1234.5); assert.equal(V.lerDecimal('abc'), null); assert.equal(V.lerDecimal('1,2,3'), null); assert.equal(V.lerDecimal(''), null);
  assert.equal(V.pctIof(350), 3.5);
});

test('guardar por mês até a data e parcelas das reservas', () => {
  const v = viagem({ guardado: 50000, orc: { hospedagem: { v: 300000 }, alimentacao: { v: 100000 } },
    reservas: [{ tipo: 'passagem', valor: 200000, parcelas: 3, data: '2026-12-05' }] });
  const g = V.guardar(v, '2026-12-30');
  assert.equal(g.total, 400000); assert.equal(g.falta, 150000); assert.equal(g.meses, 3); assert.equal(g.porMes, 50000); assert.equal(g.ate, '2027-02');
  const h = V.guardar(v, '2027-03-02');
  assert.equal(h.meses, 0); assert.equal(h.porMes, 150000, 'no mês da ida falta tudo de uma vez');
  assert.equal(V.guardar({ ...v, guardado: 999999 }, '2026-12-30').falta, 0);
  assert.equal(V.guardar(viagem({ orc: { outros: { v: 100 } } }), '2026-12-30').porMes, 34, 'arredonda para cima');
  assert.deepEqual(V.parcelas({ valor: 1000, parcelas: 3, data: '2026-12-05' }).map(p => [p.ym, p.valor]), [['2026-12', 334], ['2027-01', 333], ['2027-02', 333]]);
  assert.deepEqual(V.parcelasFuturas(v, '2027-01'), [{ ym: '2027-01', valor: 66666 }, { ym: '2027-02', valor: 66666 }]);
  assert.equal(V.totalReservas(v), 200000);
});

test('vínculos: candidatos, marcar, desmarcar e painel', () => {
  const tx = [
    { id: 't1', date: '2027-03-09', desc: 'Antes', amount: -1000, cat: 'outros' },
    { id: 't2', date: '2027-03-10', desc: 'HOTEL CENTRAL', amount: -80000, cat: 'moradia' },
    { id: 't3', date: '2027-03-12', desc: 'Restaurante Tejo', amount: -12000, cat: 'alimentacao' },
    { id: 't4', date: '2027-03-12', desc: 'Salário', amount: 500000, cat: '_receita' },
    { id: 't5', date: '2027-03-13', desc: 'Aplicação', amount: -100000, cat: '_invest' },
    { id: 't6', date: '2027-03-16', desc: 'Uber aeroporto', amount: -6000, cat: 'transporte' },
  ];
  const v = viagem({ orc: { hospedagem: { v: 70000 }, alimentacao: { v: 5000, modo: 'dia' }, transporte: { v: 40000 } },
    reservas: [{ tipo: 'passagem', valor: 30000, data: '2027-01-10' }] });
  assert.deepEqual(V.candidatos(v, tx).map(t => t.id), ['t2', 't3', 't6']);
  assert.equal(V.catSugerida(tx[1]), 'hospedagem'); assert.equal(V.catSugerida(tx[2]), 'alimentacao'); assert.equal(V.catSugerida(tx[5]), 'transporte');
  assert.equal(V.catSugerida({ desc: 'XPTO', cat: 'lazer' }), 'passeios'); assert.equal(V.catSugerida({ desc: 'XPTO', cat: 'saude' }), 'outros');
  V.liga(v, 't2', 'hospedagem'); V.liga(v, 't3', 'alimentacao'); V.liga(v, 't3', 'passeios'); V.liga(v, 't6', 'transporte'); V.liga(v, 'apagado', 'outros');
  assert.equal(v.gastos.length, 4); assert.equal(V.ligado(v, 't3').cat, 'passeios', 'marcar de novo só troca a categoria');
  V.liga(v, 't3', 'alimentacao');
  const P = V.painel(v, tx, '2027-03-12');
  assert.equal(P.orc, 70000 + 35000 + 40000); assert.equal(P.total, 30000 + 80000 + 12000 + 6000); assert.equal(P.reservas, 30000); assert.equal(P.lancamentos, 98000);
  assert.equal(P.porPessoa, 64000); assert.equal(P.sobra, 145000 - 128000); assert.equal(P.porDia, Math.floor(17000 / 5));
  const hosp = P.cats.find(c => c.c === 'hospedagem'); assert.equal(hosp.gasto, 80000); assert.equal(hosp.sobra, -10000);
  const R = V.resumo(v, tx, '2027-03-20');
  assert.equal(R.maior.c, 'hospedagem'); assert.equal(Math.round(R.maior.parte), 63); assert.deepEqual(R.passou.map(x => [x.c, x.excesso]), [['hospedagem', 10000]]);
  assert.equal(R.porDia, 0); assert.equal(R.mediaDia, Math.round(128000 / 7));
  assert.equal(V.desliga(v, 't6').id, 't6'); assert.equal(V.desliga(v, 't6'), null);
  assert.equal(V.gastos(v, tx).por.transporte, 30000);
});

test('gasto novo vira lançamento manual', () => {
  const t = V.lancamento({ date: '2027-03-12', desc: ' Jantar ', total: 27945, cat: 'alimentacao', novoId: () => 'n1' });
  assert.deepEqual(t, { id: 'n1', date: '2027-03-12', desc: 'Jantar', amount: -27945, cat: 'alimentacao', account: 'Manual', fitid: '', importId: '', review: false, manual: true, src: 'manual' });
  assert.throws(() => V.lancamento({ date: 'x', desc: 'a', total: 1 }), /data/);
  assert.throws(() => V.lancamento({ date: '2027-03-12', desc: 'a', total: 0 }), /valor/);
  assert.throws(() => V.lancamento({ date: '2027-03-12', desc: '  ', total: 10 }), /Descreva/);
  const c = [{ id: 'transporte' }, { id: 'alimentacao' }, { id: 'lazer' }, { id: 'outros' }];
  assert.equal(V.centroPara('transporte', c), 'transporte'); assert.equal(V.centroPara('hospedagem', c), 'lazer'); assert.equal(V.centroPara('compras', c), 'outros');
  assert.equal(V.centroPara('passeios', [{ id: 'outros' }]), 'outros');
  // Passa pelo normalizeState sem perder campos
  const s = normalizeState({ tx: [t], viagem: { lista: [{ ida: '2027-03-10', gastos: [{ id: 'n1', cat: 'alimentacao', orig: 5000, forma: 'cartao' }] }] } });
  assert.equal(s.tx[0].src, 'manual'); assert.equal(s.viagem.lista[0].gastos[0].orig, 5000);
});
