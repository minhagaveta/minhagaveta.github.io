import test from 'node:test'; import assert from 'node:assert/strict';
import * as K from '../js/compromissos-calc.js';
import * as R from '../js/recorrentes-calc.js';

const HOJE = '2026-12-15';
const conta = x => ({ id: 'b' + Math.random(), name: 'Luz', amount: 15000, kind: 'mensal', day: 20, date: '', cat: '', paid: [], ...x });
const regra = x => R.novaRegra({ desc: 'Salário', amount: 500000, cat: '_receita', freq: 'mensal', day: 18, start: '2026-01-18', ...x });
const estado = (bills = [], rules = []) => ({ centers: [{ id: 'moradia', name: 'Moradia' }, { id: 'outros', name: 'Outros' }], bills, recur: R.normaliza({ recur: { rules } }).recur });

test('lista vazia', () => { const r = K.lista(estado(), HOJE); assert.deepEqual(r.itens, []); assert.deepEqual(r.terminadas, []); assert.equal(K.resumo(r.itens, HOJE).proximo, null); });

test('contas e regras numa lista só, pela próxima data', () => {
  const s = estado([conta({ name: 'Luz', day: 20 }), conta({ name: 'Aluguel', day: 10, amount: 150000 }), conta({ name: 'IPVA', kind: 'unica', date: '2026-12-16', day: 1 })],
    [regra({ desc: 'Salário', day: 18 }), regra({ desc: 'Academia', amount: -9000, day: 17 })]);
  const { itens } = K.lista(s, HOJE);
  assert.deepEqual(itens.map(x => x.nome), ['Aluguel', 'IPVA', 'Academia', 'Salário', 'Luz']);
  assert.deepEqual(itens.map(x => x.tipo), ['conta', 'conta', 'regra', 'regra', 'conta']);
  assert.equal(itens[0].estado, 'atrasada'); assert.equal(itens[0].data, '2026-12-10');
  assert.equal(itens[2].valor, -9000); assert.equal(itens[3].valor, 500000); assert.equal(itens[4].valor, -15000);
  const rs = K.resumo(itens, HOJE);
  assert.equal(rs.atrasadas, 1); assert.equal(rs.sai, 150000 + 15000 + 9000 + 15000); assert.equal(rs.entra, 500000);
  assert.equal(rs.proximo.nome, 'Aluguel'); assert.equal(rs.contas, 3); assert.equal(rs.regras, 2);
});

test('conta paga vai para a próxima data; conta única paga vai para o fim; regra terminada sai da lista', () => {
  const s = estado([conta({ name: 'Luz', day: 10, paid: ['2026-12'] }), conta({ name: 'Boleto', kind: 'unica', date: '2026-12-01', paid: ['2026-12'] }), conta({ name: 'Net', day: 25 })],
    [regra({ desc: 'Curso', amount: -5000, endKind: 'vezes', times: 2, start: '2026-01-05', day: 5 })]);
  const { itens, terminadas } = K.lista(s, HOJE);
  assert.deepEqual(itens.map(x => x.nome), ['Net', 'Luz', 'Boleto']);
  assert.equal(itens[1].data, '2027-01-10'); assert.equal(itens.at(-1).estado, 'paga');
  assert.deepEqual(terminadas.map(r => r.desc), ['Curso']);
  assert.equal(K.resumo(itens, HOJE).proximo.nome, 'Net');
});

test('conta sem valor no período fica marcada no resumo', () => {
  const { itens } = K.lista(estado([conta({ amount: 0, day: 17 })]), HOJE);
  const rs = K.resumo(itens, HOJE); assert.equal(rs.semValor, true); assert.equal(rs.sai, 0); assert.equal(rs.semana, 1);
});

const op = { hoje: HOJE, centros: [{ id: 'moradia' }, { id: 'outros' }], especiais: [{ id: '_receita' }], receita: '_receita', id: 'novo1' };
test('Novo compromisso "só me avisar" vira conta a vencer, com os mesmos campos de antes', () => {
  assert.deepEqual(K.novoCompromisso({ modo: 'avisar', nome: ' Luz ', valor: 13815, repete: 'mensal', dia: '10', cat: 'moradia' }, op).conta,
    { id: 'novo1', name: 'Luz', amount: 13815, kind: 'mensal', day: 10, date: '', cat: 'moradia', paid: [] });
  assert.deepEqual(K.novoCompromisso({ modo: 'avisar', nome: 'IPVA', valor: null, repete: 'unica', data: '2027-01-20', cat: '_receita' }, op).conta,
    { id: 'novo1', name: 'IPVA', amount: 0, kind: 'unica', day: 1, date: '2027-01-20', cat: '', paid: [] });
  assert.throws(() => K.novoCompromisso({ modo: 'avisar', nome: '', dia: 5 }, op), /nome/);
  assert.throws(() => K.novoCompromisso({ modo: 'avisar', nome: 'X', dia: '40' }, op), /dia do vencimento/);
  assert.throws(() => K.novoCompromisso({ modo: 'avisar', nome: 'X', repete: 'unica', data: '' }, op), /data do vencimento/);
  assert.throws(() => K.novoCompromisso({ modo: 'avisar', nome: 'X', dia: 5, valor: -1 }, op), /valor/);
});
test('Novo compromisso "lançar sozinho todo mês" vira regra mensal de lançamento automático', () => {
  const r = K.novoCompromisso({ modo: 'lancar', nome: 'Aluguel', valor: 150000, dir: 'out', cat: 'moradia', dia: '10', conta: '', auto: true }, op).regra;
  assert.equal(r.desc, 'Aluguel'); assert.equal(r.amount, -150000); assert.equal(r.freq, 'mensal'); assert.equal(r.day, 10); assert.equal(r.start, HOJE); assert.equal(r.auto, true); assert.equal(r.cat, 'moradia');
  assert.equal(R.proxima(r, HOJE), '2027-01-10');
  const e = K.novoCompromisso({ modo: 'lancar', nome: 'Salário', valor: 500000, dir: 'in', cat: '', dia: 5 }, op).regra;
  assert.equal(e.amount, 500000); assert.equal(e.cat, '_receita'); assert.equal(e.auto, false);
  assert.equal(K.novoCompromisso({ modo: 'lancar', nome: 'Gasto', valor: 100, dir: 'out', cat: '', dia: 5 }, op).regra.cat, 'outros');
  assert.throws(() => K.novoCompromisso({ modo: 'lancar', nome: 'X', valor: null, dia: 5 }, op), /valor/);
  assert.throws(() => K.novoCompromisso({ modo: 'lancar', nome: 'X', valor: 100, dia: 0 }, op), /dia do mês/);
});
