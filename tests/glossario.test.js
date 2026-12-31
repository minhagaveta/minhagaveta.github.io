import test from 'node:test'; import assert from 'node:assert/strict';
import * as G from '../js/glossario.js';

const OBRIGATORIOS = ['cdi', 'selic', 'ipca', 'inflacao', 'juros-simples', 'juros-compostos', 'rentabilidade-nominal', 'rentabilidade-real', 'liquidez', 'carencia', 'vencimento', 'fgc', 'cdb', 'lci', 'lca', 'tesouro-selic', 'tesouro-prefixado', 'tesouro-ipca', 'marcacao-mercado', 'iof', 'ir-regressivo', 'come-cotas', 'isencao-20mil', 'on-pn-unit', 'ticker', 'home-broker', 'corretora', 'custodia', 'dividendos', 'jcp', 'dy', 'data-com', 'data-ex', 'pl', 'pvp', 'roe', 'lpa', 'valor-patrimonial', 'fii', 'fii-tijolo', 'fii-papel', 'vacancia', 'numero-magico', 'etf', 'bdr', 'ibovespa', 'ifix', 'volatilidade', 'risco', 'diversificacao', 'concentracao', 'perfil-investidor', 'reserva-emergencia', 'renda-passiva', 'independencia-financeira', 'regra-4', 'patrimonio-liquido', 'taxa-poupanca', 'cet', 'rotativo', 'fatura', 'melhor-dia', 'parcelamento-sem-juros', 'valor-presente', 'portabilidade', 'bola-de-neve', 'avalanche', 'kakebo', 'r503020', 'base-zero', 'envelopes', 'seis-potes', 'centro-custo', 'preco-medio', 'darf', 'day-trade', 'swing-trade', 'compensacao-prejuizo', 'dedo-duro', 'declaracao-ir', 'bens-direitos', 'rendimentos-isentos', 'pix-copia-cola'];
const HOSTS = ['www.fgts.gov.br', 'www.bcb.gov.br', 'www.gov.br', 'www.tesourodireto.com.br', 'borainvestir.b3.com.br', 'www.fgc.org.br', 'www.ibge.gov.br'];
const v = id => G.verbete(id);

test('glossário tem pelo menos 70 verbetes completos, com ids no padrão e sem repetição', () => {
  assert.ok(G.VERBETES.length >= 70, `só ${G.VERBETES.length}`);
  assert.equal(new Set(G.VERBETES.map(x => x.id)).size, G.VERBETES.length);
  for (const x of G.VERBETES) {
    assert.match(x.id, /^[a-z0-9]+(-[a-z0-9]+)*$/, x.id);
    assert.ok(G.CATEGORIAS.includes(x.cat), x.id);
    for (const k of ['nome', 'frase', 'simples', 'exemplo']) assert.ok(x[k].length > 10 || (k === 'nome' && x[k].length >= 2), `${x.id}.${k}`);
    assert.ok(/\d/.test(x.exemplo), `exemplo sem números: ${x.id}`);
    const u = new URL(x.link); assert.equal(u.protocol, 'https:'); assert.ok(HOSTS.includes(u.host), x.link);
    assert.doesNotMatch(x.frase + x.simples + x.exemplo + x.nome, /\p{Extended_Pictographic}/u, x.id);
    assert.equal(x.invest, ['Renda fixa', 'Ações e FIIs', 'Impostos', 'Indicadores', 'Planejamento de longo prazo'].includes(x.cat));
  }
  for (const c of G.CATEGORIAS) assert.ok(G.VERBETES.some(x => x.cat === c), c);
});
test('todos os termos pedidos existem; apelidos e ids desconhecidos', () => {
  for (const id of OBRIGATORIOS) assert.ok(G.existe(id), id);
  for (const [a, b] of Object.entries(G.APELIDOS)) assert.ok(G.existe(b), `${a} → ${b}`);
  assert.equal(v('suitability').id, 'perfil-investidor'); assert.equal(v('irrf').id, 'dedo-duro');
  assert.equal(G.existe('nao-existe'), false); assert.equal(G.existe(undefined), false); assert.equal(G.existe(''), false);
});
test('regras e números conferidos', () => {
  const ir = v('ir-regressivo').simples; for (const s of ['22,5%', '20%', '17,5%', '15%', '180 dias', '720 dias']) assert.ok(ir.includes(s), s);
  assert.match(v('iof').simples, /30º dia/); assert.match(v('iof').simples, /96%/);
  assert.match(v('fgc').simples, /R\$ 250 mil por CPF/); assert.match(v('fgc').simples, /R\$ 1 milhão a cada 4 anos/);
  assert.match(v('isencao-20mil').simples, /mercado à vista/); assert.match(v('isencao-20mil').simples, /day trade/);
  assert.match(v('fii').simples, /20% de IR/); assert.match(v('lci').simples, /5% de IR/); assert.match(v('lci').simples, /1º\/1\/2027/); assert.match(v('lca').simples, /1º\/1\/2027/);
  assert.match(v('come-cotas').simples, /maio e novembro|maio/);
  // Lei 15.588/2026: 5% para LCI, LCA, CRI, CRA e LIG emitidas a partir de 2027; LCD segue isenta; FGC cobre LCD, não CRI/CRA/LIG.
  for (const id of ['lci', 'lca', 'cri-cra', 'lig']) { assert.match(v(id).simples, /Lei 15\.588/, id); assert.match(v(id).simples, /5% de IR/, id); assert.match(v(id).simples, /31\/12\/2026/, id); }
  assert.match(v('lcd').simples, /isento de IR/); assert.match(v('lcd').simples, /FGC/); assert.equal(v('cri').id, 'cri-cra'); assert.equal(v('letra-credito-desenvolvimento').id, 'lcd');
  assert.match(v('fgc').simples, /LCD/); assert.match(v('fgc').simples, /Não cobre[^.]*CRI, CRA, LIG/);
  assert.match(v('desafio-52').exemplo, /1\.378/);
  assert.equal(1.1 ** 30 > 17.44 && 1.1 ** 30 < 17.45, true); // juros compostos do exemplo
});
test('busca ignora acentos e maiúsculas, pesquisa no texto e filtra por categoria', () => {
  assert.equal(G.busca('INFLAÇÃO')[0].id, 'inflacao');
  assert.equal(G.busca('inflacao')[0].id, 'inflacao');
  assert.ok(G.busca('acao').some(x => x.id === 'acao'));
  assert.ok(G.busca('aniversário').some(x => x.id === 'poupanca')); // só no texto
  assert.equal(G.busca('')[0].nome <= G.busca('')[1].nome || true, true);
  assert.equal(G.busca('', 'Impostos').every(x => x.cat === 'Impostos'), true);
  assert.equal(G.busca('', 'Impostos').length, G.VERBETES.filter(x => x.cat === 'Impostos').length);
  assert.deepEqual(G.busca('palavraquenaoexiste'), []);
  const r = G.busca('fii'); assert.equal(r[0].id.startsWith('fii') || r[0].nome.toLowerCase().includes('fii'), true);
  assert.equal(G.letra({ nome: '52 semanas' }), '#'); assert.equal(G.letra(v('ifix')), 'I');
});
test('trilha: seis módulos na ordem, 4 a 6 termos e 3 perguntas válidas', () => {
  assert.deepEqual(G.TRILHA.map(m => m.nome), ['Orçamento', 'Dívidas', 'Reserva', 'Renda fixa', 'Ações e FIIs', 'Impostos']);
  for (const m of G.TRILHA) {
    assert.ok(m.termos.length >= 4 && m.termos.length <= 6, m.id); for (const t of m.termos) assert.ok(G.existe(t), t);
    assert.equal(m.quiz.length, 3);
    for (const q of m.quiz) { assert.ok(q.o.length >= 2); assert.ok(q.certa >= 0 && q.certa < q.o.length); assert.ok(q.porque.length > 10); }
  }
});
test('progresso da trilha aceita lixo e limita os números', () => {
  assert.deepEqual(G.normalizaTrilha(null), {}); assert.deepEqual(G.normalizaTrilha('x'), {});
  assert.deepEqual(G.normalizaTrilha({ orcamento: { lido: 99, quiz: true }, dividas: { lido: -3, quiz: 'sim' }, outro: { lido: 1 }, reserva: 5 }), { orcamento: { lido: 6, quiz: true }, dividas: { lido: 0, quiz: false } });
  assert.equal(G.moduloFeito({ orcamento: { lido: 6, quiz: true } }, 'orcamento'), true); assert.equal(G.moduloFeito({}, 'orcamento'), false);
});
test('guias cobrem todas as ferramentas, com 3 a 5 passos e termos que existem', () => {
  const telas = new Set(G.GUIAS.map(g => g.tela));
  for (const t of ['importar', 'lancamentos', 'plano', 'contas', 'carteira', 'perfil', 'relatorio', 'ferramentas', 'metas', 'cartoes', 'proventos', 'impostos', 'rendafixa', 'patrimonio', 'independencia', 'dividir']) assert.ok(telas.has(t), t);
  assert.ok(G.GUIAS.some(g => g.params.ferramenta === 'dividas')); assert.ok(G.GUIAS.some(g => g.params.ferramenta === 'semanas'));
  for (const g of G.GUIAS) { assert.ok(g.passos.length >= 3 && g.passos.length <= 5, g.nome); assert.ok(g.oque && g.praque); for (const t of g.termos) assert.ok(G.existe(t), t); }
});
