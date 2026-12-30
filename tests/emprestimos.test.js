import test from 'node:test'; import assert from 'node:assert/strict';
import * as C from '../js/emprestimos-calc.js';
import { TRANSF, normalizeState, emptyState } from '../js/state.js';
import { summary } from '../js/finance.js';

const fmt = c => 'R$ ' + (c / 100).toFixed(2).replace('.', ','), dia = iso => iso.split('-').reverse().join('/');
const pessoas = [{ id: 'ana', nome: 'Ana' }, { id: 'bia', nome: 'Bia' }];
const reg = (o = {}) => ({ id: 'r' + Math.random(), pessoa: 'ana', tipo: 'emprestei', valor: 50000, data: '2026-12-01', desc: '', prazo: '', parcelas: 0, txId: '', novo: false, encerrado: '', movs: [], ...o });
const mov = (valor, data = '2026-12-10', txId = '') => ({ id: 'm' + Math.random(), data, valor, txId, novo: false });
const E = regs => C.normaliza({ emprestimos: { pessoas, regs } }).emprestimos;

test('normaliza: vazio, lixo e limites', () => {
  assert.deepEqual(C.normaliza({}), { emprestimos: { pessoas: [], regs: [], chave: { pix: '', tipo: '', nome: '' } } });
  assert.deepEqual(C.normaliza(null).emprestimos.regs, []);
  const x = C.normaliza({ emprestimos: {
    pessoas: [...pessoas, { id: 'ana', nome: 'Repetida' }, { nome: '' }, ...Array.from({ length: 120 }, (_, i) => ({ id: 'p' + i, nome: 'P' + i }))],
    regs: [reg({ tipo: 'roubo', valor: -5 }), reg({ valor: 100, tipo: 'xx', prazo: '2026-13-40', parcelas: 99 }), reg({ pessoa: 'fantasma' }), reg({ data: 'ontem' }),
      reg({ valor: 1000, prazo: '2027-01-10', parcelas: 3, movs: [mov(-1), mov(200, 'x'), mov(300, '2026-12-05'), mov(100, '2026-12-02')], desc: 'a'.repeat(300) }),
      reg({ valor: 500, parcelas: 4 })],
    chave: { pix: 'b'.repeat(100), tipo: 'bobo', nome: 'c'.repeat(40) } } }, ).emprestimos;
  assert.equal(x.pessoas.length, C.MAX_PESSOAS); assert.equal(x.pessoas[0].nome, 'Ana');
  assert.equal(x.regs.length, 3);
  assert.equal(x.regs[0].tipo, 'emprestei'); assert.equal(x.regs[0].prazo, ''); assert.equal(x.regs[0].parcelas, 0);
  assert.equal(x.regs[1].parcelas, 3); assert.equal(x.regs[1].desc.length, 120); assert.deepEqual(x.regs[1].movs.map(m => m.valor), [100, 300], 'movimentos válidos, em ordem de data');
  assert.equal(x.regs[2].parcelas, 0, 'parcelas sem prazo caem');
  assert.equal(x.chave.pix.length, 77); assert.equal(x.chave.tipo, ''); assert.equal(x.chave.nome.length, 25);
  // Lançamento que não existe mais perde o vínculo; o registro fica.
  const y = C.normaliza({ tx: [{ id: 't1' }], emprestimos: { pessoas, regs: [reg({ txId: 't1', novo: true, movs: [mov(10, '2026-12-02', 't9')] }), reg({ txId: 't2', novo: true })] } }).emprestimos;
  assert.equal(y.regs[0].txId, 't1'); assert.equal(y.regs[0].novo, true); assert.equal(y.regs[0].movs[0].txId, ''); assert.equal(y.regs[1].txId, ''); assert.equal(y.regs[1].novo, false);
});

test('a chave entra no estado e TRANSF é a mesma de state.js', () => {
  assert.equal(C.TRANSF, TRANSF);
  assert.deepEqual(emptyState().emprestimos.regs, []);
  const s = normalizeState({ tx: [{ id: 'a', date: '2026-12-01', amount: -20000, desc: 'PIX ENVIADO ANA', cat: '_transf' }], emprestimos: { pessoas, regs: [reg({ valor: 20000, txId: 'a' })] } });
  assert.equal(s.emprestimos.regs[0].txId, 'a');
});

test('empréstimo em Transferência não distorce gastos nem receitas', () => {
  const tx = [{ date: '2026-12-01', amount: -20000, cat: TRANSF }, { date: '2026-12-15', amount: 20000, cat: TRANSF }, { date: '2026-12-02', amount: -5000, cat: 'lazer' }];
  const r = summary({ tx }, '2026-12'); assert.equal(r.spend, 5000); assert.equal(r.income, 0);
  // Paguei por alguém (metade do jantar): a devolução no mesmo centro abate o gasto.
  const e = E([reg({ tipo: 'paguei', valor: 6000, txId: 'j' })]);
  assert.equal(C.centroDoMov(e.regs[0], [{ id: 'j', cat: 'alimentacao', amount: -12000 }]), 'alimentacao');
  assert.equal(C.centroDoMov(e.regs[0], [{ id: 'j', cat: TRANSF, amount: -6000 }]), TRANSF);
  assert.equal(C.centroDoMov(reg(), []), TRANSF);
  const j = summary({ tx: [{ date: '2026-12-01', amount: -12000, cat: 'alimentacao' }, { date: '2026-12-03', amount: 6000, cat: 'alimentacao' }] }, '2026-12');
  assert.equal(j.spend, 6000); assert.equal(j.income, 0);
});

test('saldos por pessoa, compensados, e totais', () => {
  const e = E([reg({ valor: 30000 }), reg({ tipo: 'peguei', valor: 10000 }), reg({ tipo: 'paguei', valor: 5000, movs: [mov(5000)] }),
    reg({ pessoa: 'bia', tipo: 'peguei', valor: 20000, movs: [mov(5000)] })]);
  const r = C.resumo(e), ana = r.pessoas.find(x => x.p.id === 'ana'), bia = r.pessoas.find(x => x.p.id === 'bia');
  assert.equal(ana.receber, 30000); assert.equal(ana.pagar, 10000); assert.equal(ana.liquido, 20000); assert.equal(ana.abertos.length, 2);
  assert.equal(bia.liquido, -15000);
  assert.equal(r.receber, 20000); assert.equal(r.pagar, 15000);
  assert.equal(C.fraseSaldo('Ana', 35000, fmt), 'Ana te deve R$ 350,00');
  assert.equal(C.fraseSaldo('Bia', -20000, fmt), 'Você deve R$ 200,00 a Bia');
  assert.equal(C.fraseSaldo('Caio', 0, fmt), 'Você e Caio estão quites');
});

test('recebimentos parciais e encerrar sem o restante', () => {
  const r = reg({ valor: 50000, movs: [mov(15000), mov(10000)] });
  assert.equal(C.pago(r), 25000); assert.equal(C.restante(r), 25000); assert.equal(C.quitado(r), false);
  r.movs.push(mov(25000)); assert.equal(C.restante(r), 0); assert.equal(C.quitado(r), true);
  const enc = reg({ valor: 10000, movs: [mov(4000)], encerrado: '2026-12-20' });
  assert.equal(C.restante(enc), 0); assert.equal(C.resumo(E([enc])).receber, 0);
});

test('distribui: do que vence antes ao mais antigo', () => {
  const a = reg({ id: 'a', valor: 10000, data: '2026-11-01' }), b = reg({ id: 'b', valor: 20000, data: '2026-10-01', prazo: '2026-12-20' }), c = reg({ id: 'c', valor: 5000, data: '2026-09-01' }), q = reg({ id: 'q', valor: 100, movs: [mov(100)] });
  const d = C.distribui([a, b, c, q], 25000);
  assert.deepEqual(d.map(x => [x.reg.id, x.valor]), [['b', 20000], ['c', 5000]]);
  assert.deepEqual(C.distribui([a], 4000).map(x => x.valor), [4000]);
  assert.equal(C.distribui([a, b, c], 35000).reduce((s, x) => s + x.valor, 0), 35000);
});

test('parcelas: não perde centavo, mês a mês, pagas da primeira para a última', () => {
  assert.equal(C.somaMeses('2027-01-31', 1), '2027-02-28'); assert.equal(C.somaMeses('2027-11-15', 3), '2028-02-15'); assert.equal(C.somaMeses('2028-01-31', 1), '2028-02-29');
  const r = reg({ valor: 100000, prazo: '2027-01-10', parcelas: 3 }), ps = C.parcelasDe(r);
  assert.deepEqual(ps.map(p => p.valor), [33334, 33333, 33333]); assert.equal(ps.reduce((s, p) => s + p.valor, 0), 100000);
  assert.deepEqual(ps.map(p => p.data), ['2027-01-10', '2027-02-10', '2027-03-10']);
  r.movs = [mov(40000)];
  const p2 = C.parcelasDe(r); assert.deepEqual(p2.map(p => p.falta), [0, 26667, 33333]);
  const prox = C.proximo(r, '2027-02-08'); assert.equal(prox.n, 2); assert.equal(prox.total, 3); assert.equal(prox.falta, 26667); assert.equal(prox.dias, 2); assert.equal(prox.atrasadas, 0);
  const atras = C.proximo(r, '2027-03-12'); assert.equal(atras.dias, -30); assert.equal(atras.atrasadas, 2); assert.equal(atras.faltaAtrasada, 60000);
  assert.deepEqual(C.parcelasDe(reg({ valor: 900, prazo: '2027-01-01' })).map(p => [p.valor, p.data]), [[900, '2027-01-01']], 'prazo único é uma parcela');
  assert.deepEqual(C.parcelasDe(reg()), [], 'sem prazo, sem parcelas');
});

test('prazos: passou ou vence em até 3 dias', () => {
  const e = E([reg({ id: 'longe', prazo: '2027-01-20' }), reg({ id: 'logo', prazo: '2027-01-03' }), reg({ id: 'passou', prazo: '2026-12-20', movs: [mov(10000)] }), reg({ id: 'hoje', pessoa: 'bia', tipo: 'peguei', prazo: '2026-12-31' }),
    reg({ id: 'pago', prazo: '2026-12-01', movs: [mov(50000)] }), reg({ id: 'semprazo' }), reg({ id: 'enc', prazo: '2026-12-01', encerrado: '2026-12-05' })]);
  const al = C.alertas(e, '2026-12-31');
  assert.deepEqual(al.map(a => a.reg.id), ['passou', 'hoje', 'logo']);
  assert.equal(al[0].passou, true); assert.equal(al[0].prox.falta, 40000); assert.equal(al[0].pessoa, 'Ana');
  assert.equal(al[1].prox.dias, 0); assert.equal(al[2].prox.dias, 3); assert.equal(al[1].pessoa, 'Bia');
  assert.equal(C.alertas(e, '2026-12-31', 0).length, 2);
});

test('lançamentos: ligados, candidatos e descrição', () => {
  const e = E([reg({ txId: 't1', movs: [mov(100, '2026-12-10', 't2')] })]);
  assert.deepEqual([...C.ligados(e)].sort(), ['t1', 't2']);
  const tx = [{ id: 't1', date: '2026-12-01', amount: -50000 }, { id: 't2', date: '2026-12-10', amount: 100 }, { id: 't3', date: '2026-12-05', amount: -20000 }, { id: 't4', date: '2026-12-20', amount: -7000 },
    { id: 't5', date: '2026-12-21', amount: -20000, cat: '_invest' }, { id: 't6', date: '2026-12-22', amount: 30000 }];
  assert.deepEqual(C.candidatos(tx, e, -1).map(t => t.id), ['t4', 't3']);
  assert.deepEqual(C.candidatos(tx, e, -1, { valor: 20000 }).map(t => t.id), ['t3', 't4'], 'mesmo valor primeiro');
  assert.deepEqual(C.candidatos(tx, e, 1).map(t => t.id), ['t6']);
  assert.deepEqual(C.candidatos(tx, e, -1, { desde: '2026-12-10' }).map(t => t.id), ['t4']);
  assert.equal(C.descLanc('emprestei', 'Ana'), 'Empréstimo para Ana'); assert.equal(C.descLanc('peguei', 'Bia'), 'Empréstimo de Bia');
  assert.equal(C.descLanc('emprestei', 'Ana', true), 'Ana devolveu (empréstimo)'); assert.equal(C.descLanc('peguei', 'Bia', true), 'Devolução para Bia (empréstimo)');
});

test('mensagem de lembrete: curta, educada e com Pix opcional', () => {
  const m = C.mensagemCobranca({ nome: 'Ana', valor: 35000, itens: [{ desc: 'Conserto do carro', data: '2026-12-01' }], fmt, dia });
  assert.match(m, /^Oi, Ana! Tudo bem\?/); assert.match(m, /R\$ 350,00 de conserto do carro \(01\/12\/2026\)/); assert.match(m, /Quando der, me avisa\./); assert.doesNotMatch(m, /Pix/);
  const p = C.mensagemCobranca({ nome: 'Ana', valor: 35000, itens: [{ desc: '', data: '2026-12-01' }, { desc: 'x', data: '2026-12-02' }], pix: '000201XYZ', modo: 'data', fmt, dia });
  assert.match(p, /ficou em aberto entre a gente/); assert.match(p, /data que fica boa/); assert.match(p, /Pix copia e cola:\n000201XYZ/);
  const q = C.mensagemCobranca({ nome: 'Ana', valor: 100000, prox: { n: 2, total: 3, falta: 33333, data: '2027-02-10', dias: -2 }, modo: 'parcela', fmt, dia });
  assert.match(q, /parcela 2 de 3, de R\$ 333,33, que era para 10\/02\/2027/);
  for (const t of [m, p, q]) assert.doesNotMatch(t, /calote|atras|dívida|devendo/i, 'sem palavras de julgamento');
});
