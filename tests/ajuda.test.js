import test from 'node:test'; import assert from 'node:assert/strict';
import * as A from '../js/ajuda-calc.js';
import * as G from '../js/glossario.js';

// Telas que existem no app (telas.js, planejar.js, dia.js e os módulos extras).
const TELAS = new Set(['visao', 'relatorio', 'lancamentos', 'importar', 'centros', 'carteira', 'perfil', 'conta', 'plano', 'ferramentas', 'ajuda', 'sobre', 'contas', 'glossario', 'metas', 'cartoes', 'rendafixa', 'proventos', 'impostos', 'patrimonio', 'independencia', 'dividir', 'recorrentes', 'colar', 'anuais', 'boleto', 'imovel', 'clt', 'cotacoes', 'tutorial', 'bancos', 'carro', 'viagem', 'emprestimos', 'duplicados', 'fechamento', 'notificacoes', 'trava', 'legal']);
const I = A.montarIndice({ verbetes: G.VERBETES, guias: G.GUIAS, apelidos: G.APELIDOS });
const r = q => A.responder(q, I), id = q => { const x = r(q); return x.melhor ? `${x.melhor.tipo}:${x.melhor.id}` : x.tipo; };
const EMOJI = /\p{Extended_Pictographic}/u;

test('normaliza não guarda nada no cofre', () => { assert.deepEqual(A.normaliza({ qualquer: 1 }), {}); assert.deepEqual(A.normaliza(), {}); });

test('perguntas frequentes: pelo menos 60, ids únicos, telas que existem, texto sem emoji', () => {
  assert.ok(A.FAQ.length >= 60, `só ${A.FAQ.length}`);
  assert.equal(new Set(A.FAQ.map(f => f.id)).size, A.FAQ.length);
  for (const f of A.FAQ) {
    assert.match(f.id, /^[a-z0-9]+(-[a-z0-9]+)*$/, f.id); assert.ok(TELAS.has(f.tela), `${f.id}: ${f.tela}`);
    assert.ok(f.p.endsWith('?') || f.p.endsWith('.'), f.id); assert.ok(f.r.length > 40, f.id);
    assert.doesNotMatch(f.p + f.r + f.chaves, EMOJI, f.id);
  }
});
test('as perguntas frequentes cobrem todas as telas do app', () => {
  const cobertas = new Set(A.FAQ.map(f => f.tela));
  for (const t of TELAS) if (!['ajuda', 'sobre'].includes(t)) assert.ok(cobertas.has(t), `sem pergunta para ${t}`);
  // assuntos que não são telas, mas foram pedidos
  for (const k of ['compartilhar-financas', 'copia', 'local-nuvem', 'instalar', 'seguranca', 'restaurar']) assert.ok(A.FAQ.some(f => f.id === k), k);
});
test('textos de investimento levam o aviso de conteúdo educativo', () => {
  for (const k of ['recomendacao', 'cotacoes', 'proventos', 'ir-acoes', 'rendafixa', 'reserva-onde', 'independencia', 'metas-longo']) assert.ok(A.FAQ.find(f => f.id === k).r.includes(A.AVISO), k);
});

test('trilhas: as oito pedidas, com passos curtos, telas que existem e seletores válidos', () => {
  assert.deepEqual(A.TRILHAS.map(t => t.id), ['comecar', 'plano', 'reserva', 'cartao', 'investir', 'ir', 'dividir', 'sem-digitar']);
  for (const t of A.TRILHAS) {
    assert.ok(t.passos.length >= 4 && t.passos.length <= 8, t.id); assert.ok(t.nome && t.resumo, t.id);
    for (const p of t.passos) {
      assert.ok(TELAS.has(p.tela), `${t.id}: ${p.tela}`); assert.ok(p.titulo.length > 3 && p.titulo.length < 50, p.titulo);
      const frases = p.texto.split(/[.!?](\s|$)/).filter(x => x && x.trim().length > 2).length; assert.ok(frases >= 1 && frases <= 3, `${p.titulo}: ${frases} frases`);
      assert.ok(Array.isArray(p.alvo)); for (const s of p.alvo) assert.match(s, /^[#.a-z][\w\s.#:>()=[\]"'-]*$/i, s);
      assert.doesNotMatch(p.titulo + p.texto, EMOJI);
    }
  }
  assert.equal(A.trilha('plano').nome, 'Montar o plano do mês'); assert.equal(A.trilha('nada'), undefined);
});
test('progresso e votos aceitam lixo e limitam os números', () => {
  for (const x of [null, 'x', 3, [], { comecar: 'sim' }]) assert.deepEqual(A.normalizaProgresso(x), {});
  assert.deepEqual(A.normalizaProgresso({ comecar: { passo: 99 }, plano: { passo: -2, feita: 'sim' }, reserva: { passo: 2.7, feita: true }, outra: { passo: 1 } }), { comecar: { passo: 7, feita: false }, reserva: { passo: 5, feita: true } });
  assert.deepEqual(A.normalizaVotos({ 'faq:colar': { sim: 2, nao: -1 }, 'x y': { sim: 1 }, 'verbete:cdi': { sim: 0, nao: 0 }, 'guia:importar-0': { nao: 1e9 } }), { 'faq:colar': { sim: 2, nao: 0 }, 'guia:importar-0': { sim: 0, nao: 9999 } });
  assert.equal(A.chaveDoc({ tipo: 'faq', id: 'colar' }), 'faq:colar');
});

test('normalização: sem acento, maiúsculas, plural e verbos chegam à mesma raiz', () => {
  assert.equal(A.semAcento('Ação Ç ÉÃ'), 'acao c ea');
  assert.equal(A.raiz('cartões'.normalize('NFD').replace(/[\u0300-\u036f]/g, '')), A.raiz('cartao'));
  assert.equal(A.raiz('importo'), A.raiz('importar')); assert.equal(A.raiz('parcelas'), A.raiz('parcela')); assert.notEqual(A.raiz('imposto'), A.raiz('importar'));
  assert.notEqual(A.raiz('rende'), A.raiz('renda'));
  const t = A.termos('Como eu IMPORTO a fatura do Nubank?');
  assert.ok(t.includes('~importar') && t.includes('~banco') && t.includes('~cartao')); assert.ok(!t.includes('como') && !t.includes('eu'));
  assert.ok(A.termos('o que é CDI').includes('oquee'));
});
test('busca: as perguntas de exemplo acham a resposta certa', () => {
  assert.equal(id('Como eu importo a fatura do Nubank?'), 'faq:importar-fatura');
  assert.equal(id('O que é CDI?'), 'verbete:cdi');
  assert.equal(id('Por que meu saldo está negativo?'), 'faq:saldo-negativo');
  assert.equal(id('Como lanço uma compra pelo SMS do banco?'), 'faq:colar');
  assert.equal(id('Quanto preciso de reserva de emergência?'), 'faq:reserva-quanto');
  assert.equal(id('Como divido as contas da casa?'), 'faq:dividir');
  for (const q of A.EXEMPLOS) assert.equal(r(q).tipo, 'resposta', q);
});
test('busca: sem acento, com erros de digitação comuns e sinônimos', () => {
  assert.equal(id('como importo a fatura do itau'), 'faq:importar-fatura');
  assert.equal(id('como importar extrato do bradesco'), 'faq:importar-extrato');
  assert.equal(id('o que e rotativo'), 'verbete:rotativo');
  assert.equal(id('meu saldo ficou no vermelho'), 'faq:saldo-negativo');
  assert.equal(id('esqueci minha senha'), 'faq:esqueci-senha');
  assert.equal(id('como faço backup dos dados'), 'faq:copia');
  assert.equal(id('quero lançar por voz'), 'faq:voz');
  assert.equal(id('ler codigo de barras do boleto'), 'faq:boleto');
  assert.equal(id('repetir o aluguel todo mes'), 'faq:recorrentes');
  assert.equal(id('compartilhar as finanças com minha esposa'), 'faq:compartilhar-financas');
  assert.equal(id('instalar no celular'), 'faq:instalar');
  assert.equal(id('aceita PDF?'), 'faq:formatos');
  assert.equal(id('apareceu um lançamento duplicado'), 'faq:lancamento-repetido');
  assert.equal(id('envelopes ou cofrinhos'), 'faq:envelopes-cofrinhos');
  assert.equal(id('fui demitido, quanto recebo?'), 'faq:rescisao');
  assert.equal(id('cotação do dólar'), 'faq:cotacoes');
  assert.equal(id('funciona sem internet?'), 'faq:sem-internet');
  assert.equal(id('modo local ou nuvem'), 'faq:local-nuvem');
  assert.equal(id('SAC ou Price'), 'faq:sac-price');
  assert.equal(id('ipva e iptu'), 'faq:anuais');
});
test('busca: cada verbete do glossário e quase toda pergunta frequente acham a si mesmos', () => {
  for (const v of G.VERBETES) assert.equal(id('o que é ' + v.nome), 'verbete:' + v.id, v.nome);
  const certos = A.FAQ.filter(f => r(f.p).melhor?.id === f.id).length; assert.ok(certos >= A.FAQ.length * 0.95, `${certos} de ${A.FAQ.length}`);
});
test('busca: sem resultado bom traz sugestões; vazio pede mais palavras', () => {
  const x = r('xyzabc qwerty'); assert.equal(x.tipo, 'sem-resultado'); assert.equal(x.melhor, null);
  assert.equal(r('   ').tipo, 'vazio'); assert.equal(r('o que é').tipo, 'vazio'); assert.equal(r(null).tipo, 'vazio');
  assert.ok(r('dinheiro').sugestoes.length > 0); assert.equal(id('cripto'), 'faq:criptomoedas', 'cripto agora tem pergunta própria');
  assert.ok(r('a'.repeat(5000)).tipo); // pergunta enorme não trava
});
test('recomendação de investimento: o app nunca recomenda', () => {
  for (const q of ['Em que eu devo investir?', 'qual o melhor CDB?', 'Qual a melhor corretora', 'devo comprar bitcoin', 'qual ação comprar', 'onde invisto meu dinheiro', 'vale a pena investir em ações?', 'Você recomenda algum fundo imobiliário?']) {
    const x = r(q); assert.equal(x.tipo, 'recomendacao', q); assert.match(x.melhor.texto, /não recomenda/); assert.ok(x.melhor.texto.includes(A.AVISO));
  }
  for (const q of ['Qual é o melhor dia para comprar no cartão?', 'vale a pena alugar ou comprar?', 'onde costuma ficar a reserva de emergência?', 'como comparo CDB e LCI?', 'vale mais pagar à vista ou parcelar?', 'o que é CDB?']) assert.equal(A.pedeRecomendacao(q), false, q);
});
test('índice junta glossário, guias, perguntas e trilhas', () => {
  const tipos = I.docs.reduce((o, d) => ({ ...o, [d.tipo]: (o[d.tipo] || 0) + 1 }), {});
  assert.equal(tipos.verbete, G.VERBETES.length); assert.equal(tipos.guia, G.GUIAS.length); assert.equal(tipos.faq, A.FAQ.length); assert.equal(tipos.trilha, A.TRILHAS.length);
  const x = r('trilha para começar do zero'); assert.ok([x.melhor, ...x.outros].some(d => d.tipo === 'trilha' && d.id === 'comecar'));
  const g = r('guia passo a passo do colar do banco'); assert.ok([g.melhor, ...g.outros].some(d => d.tela === 'colar'));
});
test('guias do glossário cobrem as telas novas e têm 3 a 5 passos', () => {
  const telas = new Set(G.GUIAS.map(g => g.tela));
  for (const t of ['recorrentes', 'colar', 'anuais', 'boleto', 'imovel', 'clt', 'cotacoes', 'tutorial', 'metas', 'cartoes', 'proventos', 'impostos', 'rendafixa', 'patrimonio', 'independencia', 'dividir']) assert.ok(telas.has(t), t);
  for (const g of G.GUIAS) { assert.ok(g.passos.length >= 3 && g.passos.length <= 5, g.nome); for (const t of g.termos) assert.ok(G.existe(t), t); assert.ok(TELAS.has(g.tela), g.tela); }
});

/* ---------- Busca única da Ajuda ---------- */
const CU = A.assuntosComoUsar([['Contas a vencer', ['Cadastre as contas do mês, como aluguel, luz e internet.', 'Toque em Lembrete na agenda para o Google Agenda avisar.']], ['Finanças compartilhadas', ['Em Segurança e dados, crie um grupo, como Casa.']], 'lixo', [1, 2]]);
const IT = A.montarIndice({ verbetes: G.VERBETES, guias: G.GUIAS, apelidos: G.APELIDOS, comoUsar: CU });
const tipos = q => A.buscarTudo(q, IT).map(x => x.d.tipo);
test('assuntos de Como usar: id curto e lixo ignorado', () => {
  assert.deepEqual(CU.map(c => c.id), ['contas-a-vencer', 'financas-compartilhadas']);
  assert.equal(A.idAssunto('Segurança e celular'), 'seguranca-e-celular');
});
test('a busca única mistura os tipos por relevância', () => {
  const r = A.buscarTudo('cdi', IT); assert.equal(r[0].d.tipo, 'verbete'); assert.equal(r[0].d.id, 'cdi');
  for (let i = 1; i < r.length; i++) assert.ok(r[i - 1].nota >= r[i].nota, 'ordem por nota');
  for (const t of ['verbete', 'faq', 'guia']) assert.ok(tipos('cdi').includes(t), t);
  assert.ok(tipos('lembrete agenda').includes('comousar'), 'acha o Como usar');
  assert.ok(tipos('reserva emergencia').includes('trilha'), 'acha a trilha');
  const cu = A.buscarTudo('lembrete agenda', IT).find(x => x.d.tipo === 'comousar').d;
  assert.equal(cu.tela, 'tutorial'); assert.deepEqual(cu.params, { modo: 'comousar', assunto: 'contas-a-vencer' });
});
test('a busca única aceita palavra pela metade, vazio e não recomenda investimento', () => {
  assert.ok(A.buscarTudo('impo', IT).length > 0); assert.ok(A.buscarTudo('reser', IT).some(x => x.d.id === 'reserva-emergencia'));
  assert.deepEqual(A.buscarTudo('', IT), []); assert.deepEqual(A.buscarTudo('xyzq', IT), []);
  assert.equal(A.buscarTudo('em que devo investir?', IT)[0].d.id, 'recomendacao');
});
test('o chat não recebe os assuntos de Como usar', () => { assert.ok(!I.docs.some(d => d.tipo === 'comousar')); });
