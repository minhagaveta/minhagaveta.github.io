import test from 'node:test'; import assert from 'node:assert/strict';
import * as B from '../js/busca-calc.js';
import * as A from '../js/ajuda-calc.js';
import * as G from '../js/glossario.js';

// Uma amostra das telas do menu e dos cartões de Ferramentas, montada como a busca faz.
const ITENS = [['visao', 'Visão geral'], ['metas', 'Reserva e metas'], ['carro', 'Diário do carro'], ['viagem', 'Viagens'], ['emprestimos', 'Quem me deve'], ['boleto', 'Ler boleto ou Pix'],
  ['contas', 'Contas a vencer'], ['impostos', 'IR das ações'], ['clt', 'Salário líquido', { aba: 'salario' }], ['clt', 'Rescisão', { aba: 'rescisao' }], ['cartoes', 'Custo real de um empréstimo (CET)', { aba: 'cet' }],
  ['importar', 'Importar arquivos'], ['lancamentos', 'Lançamentos'], ['duplicados', 'Revisar duplicados'], ['trava', 'Trava com digital'], ['ferramentas', 'Desafio das 52 semanas', { ferramenta: 'semanas' }]]
  .map(([tela, nome, params = {}]) => ({ tela, nome, params, desc: '', syn: [B.SINONIMOS[B.chaveItem(tela, params)], Object.keys(params).length ? '' : B.SINONIMOS[tela]].filter(Boolean).join(' ') }));
const CAT = B.montarCatalogo(ITENS);
const telas = q => B.buscarItens(q, CAT).map(x => B.chaveItem(x.tela, x.params));

test('telas por sinônimo', () => {
  assert.equal(telas('cofrinho')[0], 'metas');
  assert.equal(telas('gasolina')[0], 'carro');
  assert.equal(telas('boleto')[0], 'boleto');
  assert.equal(telas('empréstimo')[0], 'emprestimos');
  const imp = telas('imposto'); assert.ok(imp.includes('impostos') && imp.includes('clt:salario'), imp.join());
  assert.ok(telas('52 semanas').includes('ferramentas:semanas'));
});
test('telas sem acento, com plural e com a palavra pela metade', () => {
  assert.equal(telas('diario')[0], 'carro');
  assert.equal(telas('DIÁRIO DO CARRO')[0], 'carro');
  assert.equal(telas('viagem')[0], 'viagem');
  assert.equal(telas('duplicado')[0], 'duplicados');
  assert.equal(telas('gaso')[0], 'carro');
  assert.equal(telas('rescisão')[0], 'clt:rescisao');
  assert.deepEqual(telas(''), []); assert.deepEqual(telas('palavraquenaoexiste'), []);
});
test('o nome que começa com a busca vem primeiro', () => { assert.equal(telas('lanc')[0], 'lancamentos'); assert.equal(telas('trava')[0], 'trava'); });

const TX = [
  { id: 'a', date: '2026-12-10', time: '09:00', desc: 'Supermercado Dia', amount: -4590, account: 'Nubank' },
  { id: 'b', date: '2026-11-03', desc: 'Posto Shell', amount: -12000, account: 'Itaú' },
  { id: 'c', date: '2026-12-03', desc: 'Padaria São João', amount: -990, account: 'Manual' },
  { id: 'd', date: '2025-12-10', desc: 'Mercado Livre', amount: -4590, account: 'Nubank' },
  { id: 'e', date: '2026-12-05', desc: 'Salário', amount: 650000, account: 'Itaú' },
];
const ids = q => B.buscarTx(q, TX).itens.map(x => x.id);
test('lançamento por valor', () => {
  assert.deepEqual(ids('45,90'), ['a', 'd']);
  assert.deepEqual(ids('45.9'), ['a', 'd']);
  assert.deepEqual(ids('R$ 45,90'), ['a', 'd']);
  assert.deepEqual(ids('6.500,00'), ['e']);
  assert.deepEqual(ids('120'), ['b']);
  assert.deepEqual(ids('9,9'), ['c']);
});
test('lançamento por descrição, conta e data', () => {
  assert.deepEqual(ids('mercado'), ['a', 'd']);
  assert.deepEqual(ids('mercados'), ['a', 'd'], 'plural acha o singular');
  assert.deepEqual(ids('sao joao'), ['c'], 'sem acento');
  assert.deepEqual(ids('salario itau'), ['e']);
  assert.deepEqual(ids('10/12'), ['a', 'd']);
  assert.deepEqual(ids('10/12/2026'), ['a']);
  assert.deepEqual(ids('10/12/25'), ['d']);
  assert.deepEqual(ids('mercado 45,90 10/12/2026'), ['a']);
  assert.deepEqual(ids('pão'), []);
});
test('lançamentos: mais recentes primeiro, limite e total', () => {
  const r = B.buscarTx('nubank', TX, 1); assert.equal(r.total, 2); assert.deepEqual(r.itens.map(x => x.id), ['a']);
  assert.deepEqual(B.buscarTx('', TX), { itens: [], total: 0 });
  assert.ok(B.casaTx(B.preparaConsulta(''), TX[0]), 'busca vazia não filtra a tela');
});

const IDX = A.montarIndice({ verbetes: G.VERBETES, guias: G.GUIAS, apelidos: G.APELIDOS });
test('dúvidas: as melhores respostas do chat, sem verbetes', () => {
  const d = B.buscarDuvidas('como importo o extrato', IDX);
  assert.ok(d.length >= 1 && d.length <= 3); assert.equal(d[0].id, 'importar-extrato');
  assert.ok(d.every(x => x.tipo !== 'verbete'));
  assert.ok(B.buscarDuvidas('fatura em pdf com senha', IDX).some(x => x.id === 'pdf-senha'));
  assert.equal(B.buscarDuvidas('em que devo investir?', IDX)[0]?.id, 'recomendacao');
  assert.deepEqual(B.buscarDuvidas('xy', IDX), []);
});
const GL = B.catalogoGlossario(G.VERBETES, G.APELIDOS);
test('glossário por nome, apelido e sem acento', () => {
  assert.equal(B.buscarGlossario('cdi', GL)[0].id, 'cdi');
  assert.ok(B.buscarGlossario('reserva de emergencia', GL).some(v => v.id === 'reserva-emergencia'));
  assert.ok(B.buscarGlossario('juros compostos', GL).some(v => v.id === 'juros-compostos'));
  assert.ok(B.buscarGlossario('caixinhas', GL).some(v => v.id === 'caixinha'), 'apelido e plural');
  assert.deepEqual(B.buscarGlossario('palavraquenaoexiste', GL), []);
});
test('perguntas de exemplo da tela têm resposta', () => {
  for (const t of ['importar', 'visao', 'lancamentos', 'ferramentas', 'carro', 'viagem', 'emprestimos', 'contas', 'metas', 'conta', 'impostos', 'trava', 'qualquer']) {
    const ps = A.perguntasDaTela(t); assert.equal(ps.length, 3, t);
    for (const q of ps) assert.equal(A.responder(q, IDX).tipo, 'resposta', `${t}: ${q}`);
  }
  assert.ok(A.perguntasDaTela('importar').some(q => q.includes('PDF')));
});
test('selo Novo some 60 dias depois de 30/12/2026', () => {
  assert.ok(B.ehNovo('carro', '2026-12-30')); assert.ok(B.ehNovo('carro', '2027-02-27'));
  assert.ok(!B.ehNovo('carro', '2027-02-28')); assert.ok(!B.ehNovo('carro', '2026-12-29')); assert.ok(!B.ehNovo('visao', '2026-12-30'));
});
