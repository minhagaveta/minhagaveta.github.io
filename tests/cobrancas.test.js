import test from 'node:test'; import assert from 'node:assert/strict';
import * as C from '../js/cobrancas-calc.js';
import { normalizeState, emptyState } from '../js/state.js';

let n = 0;
const tx = (date, desc, reais, o = {}) => ({ id: 't' + (++n), date, desc, amount: Math.round(reais * 100), cat: o.cat || 'outros', account: o.account || 'Conta Banco', ...o });
const est = (lista, o = {}) => ({ ...emptyState(), tx: lista, ...o });
const HOJE = '2026-12-31';

test('normaliza: vazio, lixo, repetidos e limites', () => {
  assert.deepEqual(C.normaliza({}).cobrancas, C.cobVazio());
  assert.deepEqual(C.normaliza(null).cobrancas, C.cobVazio());
  const x = C.normaliza({ cobrancas: { naoE: ['netflix', 'netflix', 5, '', 'x'.repeat(200)], vistos: 'oi', pedidos: [{ chave: 'spotify', em: '2026-12-01', valor: 2190 }, { chave: 'spotify', em: '2026-12-02' }, { chave: 'sem data' }, { chave: 'pac', em: '2026-13-01' }, { chave: 'b', em: '2026-11-01', valor: -5, tipo: 'banco', agencia: '1234' }] } }).cobrancas;
  assert.deepEqual(x.naoE, ['netflix', 'x'.repeat(80)]);
  assert.deepEqual(x.vistos, []);
  assert.deepEqual(x.pedidos.map(p => [p.chave, p.valor, p.tipo]), [['spotify', 2190, 'assinatura'], ['b', 0, 'banco']]);
  assert.ok(!('agencia' in x.pedidos[1]), 'não guarda agência nem conta');
  const muitos = C.normaliza({ cobrancas: { naoE: Array.from({ length: 400 }, (_, i) => 'k' + i), pedidos: Array.from({ length: 15 }, (_, i) => ({ chave: 'p' + i, em: '2026-01-01' })) } }).cobrancas;
  assert.equal(muitos.naoE.length, 300); assert.equal(muitos.naoE[0], 'k100', 'ficam as 300 mais novas');
  assert.equal(muitos.pedidos.length, 10);
});

test('o estado do app tem a chave cobrancas e ela sobrevive ao normalizar', () => {
  assert.deepEqual(emptyState().cobrancas, C.cobVazio());
  const s = normalizeState({ ...emptyState(), cobrancas: { naoE: ['padaria central'], vistos: ['netflix'], pedidos: [] } });
  assert.deepEqual(s.cobrancas.naoE, ['padaria central']); assert.deepEqual(s.cobrancas.vistos, ['netflix']);
});

test('raio-X: grupos, exclusões, estorno e soma em 12 meses fechados', () => {
  const l = [];
  for (let m = 1; m <= 12; m++) { const ym = `2026-${String(m).padStart(2, '0')}`; l.push(tx(`${ym}-05`, 'TARIFA CESTA DE SERVICOS', -39.90)); }
  l.push(tx('2026-03-10', 'JUROS LIMITE CHEQUE', -82.15), tx('2026-04-10', 'ENC LIS', -17.85));
  l.push(tx('2026-11-15', 'JUROS DO ROTATIVO', -45.30, { account: 'Cartão X' }), tx('2026-11-15', 'IOF COMPRA INTERNACIONAL', -4.20, { account: 'Cartão X' }), tx('2026-11-15', 'ANUIDADE', -39.90, { account: 'Cartão X' }));
  l.push(tx('2026-06-02', 'IOF RESGATE CDB', -1.10), tx('2026-06-03', 'TAR SAQUE TERMINAL', -2.50), tx('2026-06-04', 'ESTORNO TARIFA SAQUE', 2.50));
  // Falsos positivos: não entram
  l.push(tx('2026-05-01', 'JUROS S/CAPITAL', 12.00), tx('2026-05-02', 'RENDIMENTO POUPANCA', 3.00), tx('2026-05-03', 'PACOTE CVC VIAGEM', -2500), tx('2026-05-04', 'DETRAN MULTA', -195.23),
    tx('2026-05-05', 'ANUIDADE CREA', -600), tx('2026-05-06', 'TARIFA ONIBUS', -5.50), tx('2026-05-07', 'LOJA 03/10', -100), tx('2026-05-08', 'NETFLIX', -44.90));
  l.push(tx('2025-12-05', 'TARIFA CESTA DE SERVICOS', -39.90), tx('2027-01-02', 'TARIFA CESTA DE SERVICOS', -39.90)); // fora da janela
  const R = C.raioX(est(l, { accounts: [{ name: 'Cartão X', type: 'cartao' }] }), HOJE);
  assert.equal(R.de, '2025-12'); assert.equal(R.ate, '2026-11');
  const g = Object.fromEntries(R.grupos.map(x => [x.id, x.total]));
  assert.deepEqual(g, { pacote: 11 * 3990 + 3990 /* dez/25 entra: janela começa em 2025-12 */, especial: 10000, cartao: 4530, iof: 420, iofResgate: 110, anuidade: 3990, avulsa: 0 });
  assert.equal(R.estimativa, false); assert.equal(R.meses, 12);
  assert.equal(R.total, 11 * 3990 + 3990 + 10000 + 4530 + 420 + 110 + 3990);
  assert.equal(R.pacote.valor, 3990); assert.equal(R.pacote.anual, 47880); assert.equal(R.pacote.ultima, '2026-11-05');
  assert.equal(R.grupos[0].id, 'pacote', 'maior custo primeiro');
});

test('raio-X: com 3 meses de dados vira estimativa (média × 12) e conta os saques', () => {
  const l = [];
  for (const ym of ['2026-09', '2026-10', '2026-11']) { l.push(tx(`${ym}-28`, 'TARIFA CESTA DE SERVICOS', -14.90), tx(`${ym}-02`, 'SAQUE 24H', -100), tx(`${ym}-09`, 'SAQUE BANCO', -50)); }
  l.push(tx('2026-10-11', 'SAQUE TERMINAL', -20), tx('2026-10-12', 'SAQUE TERMINAL', -20), tx('2026-10-13', 'SAQUE TERMINAL', -20));
  const R = C.raioX(est(l), HOJE);
  assert.equal(R.estimativa, true); assert.equal(R.meses, 3);
  assert.equal(R.total, 4470); assert.equal(R.anual, 17880, '14,90 × 12');
  assert.equal(R.saques.max, 5); assert.equal(R.saques.media, 3); assert.equal(R.saques.cabeNosGratis, false);
});

test('raio-X: "Não é tarifa" vale para os parecidos; pacote cobrado depois do pedido', () => {
  const l = [tx('2026-10-05', 'TARIFA CESTA DE SERVICOS', -20), tx('2026-11-05', 'TARIFA CESTA DE SERVICOS', -20), tx('2026-11-06', 'TAR DOC', -8)];
  const s = est(l);
  C.marcaNaoE(s, C.chave('TAR DOC'));
  assert.deepEqual(C.raioX(s, HOJE).grupos.map(g => g.id), ['pacote']);
  C.desfazNaoE(s, C.chave('TAR DOC'));
  assert.deepEqual(C.raioX(s, HOJE).grupos.map(g => g.id), ['pacote', 'avulsa']);
  C.marcaPedido(s, { chave: 'pacote', nome: 'Cesta', valor: 2000, tipo: 'banco' }, '2026-10-20');
  const R = C.raioX(s, HOJE); assert.equal(R.pacote.cobrouDepois, true);
  assert.ok(C.avisosCobrancas(s, HOJE).some(a => a.tipo === 'pacote'));
  C.marcaPedido(s, { chave: 'pacote', nome: 'Cesta', valor: 2000, tipo: 'banco' }, '2026-11-10');
  assert.equal(C.raioX(s, HOJE).pacote.cobrouDepois, false, 'pedido novo substitui o antigo');
  assert.equal(s.cobrancas.pedidos.length, 1);
});

test('cheque especial: compara com o teto de 8% e com a média do BC, e avisa em 2 meses seguidos', () => {
  const c = C.comparaEspecial(12, 7.5);
  assert.equal(c.acimaDoTeto, true); assert.equal(c.acimaDaMedia, true); assert.equal(c.anual, 289.6);
  assert.equal(C.comparaEspecial(7.9).acimaDoTeto, false); assert.equal(C.comparaEspecial(0), null); assert.equal(C.comparaEspecial(500), null);
  assert.deepEqual(C.leSerieBC([{ data: '01/10/2026', valor: '7.31' }, { data: '01/11/2026', valor: '7.4' }]), { data: '01/11/2026', valor: 7.4 });
  assert.equal(C.leSerieBC([]), null); assert.equal(C.leSerieBC({}), null);
  const s = est([tx('2026-10-31', 'JUROS LIMITE CHEQUE', -30), tx('2026-11-30', 'ENC CH ESP', -40)]);
  assert.equal(C.raioX(s, HOJE).especial.seguidos, true);
  assert.ok(C.avisosCobrancas(s, HOJE).some(a => a.tipo === 'especial'));
});

test('caçador: assinatura mensal, que subiu, custo por ano, esquecida', () => {
  const l = [];
  for (const [m, v] of [['07', 39.90], ['08', 39.90], ['09', 39.90], ['10', 39.90], ['11', 44.90]]) l.push(tx(`2026-${m}-14`, 'NETFLIX.COM', -v, { cat: 'assinaturas' }));
  for (const m of ['09', '10', '11']) l.push(tx(`2026-${m}-14`, 'SPOTIFY', -21.90));
  for (const m of ['09', '10', '11']) l.push(tx(`2026-${m}-03`, 'SUPERMERCADO MODELO', -(300 + +m * 37)), tx(`2026-${m}-17`, 'SUPERMERCADO MODELO', -180));
  const K = C.cacador(est(l), HOJE);
  const nf = K.itens.find(i => i.chave === 'netflix');
  assert.ok(nf, 'acha a Netflix'); assert.equal(nf.freq, 'mensal'); assert.equal(nf.tipo, 'assinatura');
  assert.equal(nf.valor, 4490); assert.equal(nf.porAno, 53880);
  assert.deepEqual(nf.subiu && [nf.subiu.de, nf.subiu.para, nf.subiu.pct, nf.subiu.porAno], [3990, 4490, 12.5, 6000]);
  assert.equal(nf.esquecida, true); assert.equal(nf.proxima, '2026-12-14');
  const sp = K.itens.find(i => i.chave === 'spotify'); assert.equal(sp.porAno, 26280); assert.equal(sp.subiu, null);
  assert.ok(!K.itens.some(i => i.chave.includes('supermercado')), 'mercado com valores diferentes e 2 vezes por mês não é assinatura');
  assert.equal(K.porAno, 53880 + 26280); assert.equal(K.subiram, 1); assert.equal(K.esquecidas, 2);
  assert.equal(K.itens[0].chave, 'netflix', 'o que subiu vem primeiro');
});

test('caçador: já nas recorrentes ou nas contas a vencer não está esquecida; Manter e Não é assinatura', () => {
  const l = [];
  for (const m of ['08', '09', '10', '11']) l.push(tx(`2026-${m}-10`, 'SMART FIT MENSALIDADE', -119.90), tx(`2026-${m}-12`, 'INTERNET FIBRA', -99.90), tx(`2026-${m}-20`, 'DISNEY PLUS', -33.90));
  const s = est(l, { recur: { rules: [{ id: 'r1', desc: 'Smart Fit', amount: -11990, freq: 'mensal', day: 10, start: '2026-01-10' }], done: [], lotes: [] }, bills: [{ id: 'b1', name: 'Internet fibra', amount: 9990, kind: 'mensal', day: 12, paid: [] }] });
  const K = C.cacador(s, HOJE), por = k => K.itens.find(i => i.chave.startsWith(k));
  assert.equal(por('smart').acompanhada, 'recorrente'); assert.equal(por('smart').esquecida, false);
  assert.equal(por('internet').acompanhada, 'conta'); assert.equal(por('internet').tipo, 'conta');
  assert.equal(por('disney').esquecida, true);
  C.mantem(s, por('disney').chave); assert.equal(C.cacador(s, HOJE).itens.find(i => i.chave.startsWith('disney')).esquecida, false);
  C.desfazMantem(s, 'disney plus'); assert.equal(C.cacador(s, HOJE).itens.find(i => i.chave.startsWith('disney')).esquecida, true);
  C.marcaNaoE(s, 'disney plus'); assert.ok(!C.cacador(s, HOJE).itens.some(i => i.chave === 'disney plus'), 'Não é assinatura tira da lista');
  C.desfazNaoE(s, 'disney plus'); assert.ok(C.cacador(s, HOJE).itens.some(i => i.chave === 'disney plus'), 'e dá para desfazer');
});

test('caçador: cobrada duas vezes no mesmo mês, anual, parcela e tarifa ficam fora, cancelada que voltou', () => {
  const l = [];
  for (const m of ['09', '10', '11']) l.push(tx(`2026-${m}-05`, 'YOUTUBE PREMIUM', -24.90));
  l.push(tx('2026-11-19', 'YOUTUBE PREMIUM', -24.90));
  l.push(tx('2025-03-02', 'SEGURO RESIDENCIAL PORTO', -480), tx('2026-03-02', 'SEGURO RESIDENCIAL PORTO', -520));
  for (const m of ['08', '09', '10', '11']) l.push(tx(`2026-${m}-07`, `LOJA ROUPAS 0${+m - 7}/06`, -159.90), tx(`2026-${m}-28`, 'TARIFA CESTA DE SERVICOS', -14.90));
  const s = est(l), K = C.cacador(s, HOJE), yt = K.itens.find(i => i.chave === 'youtube premium');
  assert.deepEqual(yt.duplicada, [{ ym: '2026-11', n: 2, soma: 4980 }]); assert.equal(yt.valor, 2490);
  const seg = K.itens.find(i => i.chave.startsWith('seguro')); assert.equal(seg.freq, 'anual'); assert.equal(seg.porAno, 52000); assert.equal(seg.proxima, '2027-03-02');
  assert.ok(!K.itens.some(i => /loja|tarifa/.test(i.chave)), 'parcela e tarifa do banco não são assinatura');
  C.marcaPedido(s, { chave: 'youtube premium', nome: 'YouTube', valor: 2490 }, '2026-11-10');
  const y2 = C.cacador(s, HOJE).itens.find(i => i.chave === 'youtube premium');
  assert.equal(y2.cobrouDepois, true); assert.equal(y2.esquecida, false);
  assert.equal(C.avisosCobrancas(s, HOJE)[0].tipo, 'voltou');
  assert.equal(C.avisosCobrancas(s, HOJE).length, 2, 'no máximo 2 avisos');
});

test('caçador: conta da casa varia e só "subiu" acima de 15%; parou de cobrar sai da lista', () => {
  const l = [];
  for (const [m, v] of [['06', 180], ['07', 175], ['08', 190], ['09', 185], ['10', 182], ['11', 240]]) l.push(tx(`2026-${m}-10`, 'CEMIG ENERGIA', -v, { cat: 'moradia' }));
  for (const m of ['03', '04', '05', '06']) l.push(tx(`2026-${m}-15`, 'GLOBOPLAY', -22.90));
  const K = C.cacador(est(l), HOJE), luz = K.itens.find(i => i.chave.startsWith('cemig'));
  assert.equal(luz.tipo, 'conta'); assert.equal(luz.subiu.de, 18200); assert.equal(luz.subiu.para, 24000);
  assert.ok(!K.itens.some(i => i.chave === 'globoplay'), 'sem cobrança há 5 meses: não está ativa');
});

test('regra automática a partir da cobrança começa na próxima data', () => {
  const K = C.cacador(est(['09', '10', '11'].map(m => tx(`2026-${m}-31`.replace('-09-31', '-09-30').replace('-11-31', '-11-30'), 'SPOTIFY', -21.90))), HOJE);
  const r = C.modeloRegra(K.itens[0], ['assinaturas', 'outros'], '2026-12-15');
  assert.deepEqual([r.amount, r.freq, r.start, r.cat, r.day], [-2190, 'mensal', '2026-12-30', 'assinaturas', 30]);
  assert.equal(C.modeloRegra(K.itens[0], ['outros'], '2027-01-31').start, '2027-02-28', 'pula o que já passou; fevereiro fica no último dia');
  assert.equal(C.modeloRegra(K.itens[0], ['outros'], HOJE).cat, 'outros', 'sem o centro Assinaturas, fica em Outros');
  assert.match(C.textoCancelarAssinatura('Spotify'), /cancelamento da assinatura Spotify/);
  assert.match(C.textoCancelarPacote('Cesta Fácil'), /Resolução CMN nº 3\.919\/2010/);
  assert.ok(C.NORMAS.fontes.every(([u]) => C.urlPermitida(u)), 'fontes só oficiais');
  assert.equal(C.urlPermitida('https://bcb.gov.br.golpe.com/x'), false);
});

test('desempenho: 6.000 lançamentos em menos de 50 ms', () => {
  const l = [], lojas = ['PADARIA', 'POSTO', 'MERCADO', 'FARMACIA', 'UBER', 'IFOOD', 'LOJA', 'BAR'];
  for (let i = 0; i < 6000; i++) { const d = new Date(Date.UTC(2025, 0, 1) + (i % 700) * 864e5).toISOString().slice(0, 10); l.push(tx(d, `${lojas[i % 8]} ${i % 97}`, -(10 + (i % 50)))); }
  for (let m = 1; m <= 11; m++) l.push(tx(`2026-${String(m).padStart(2, '0')}-05`, 'NETFLIX', -44.90), tx(`2026-${String(m).padStart(2, '0')}-06`, 'TARIFA PACOTE', -30));
  const s = est(l); C.cacador(s, HOJE); C.raioX(s, HOJE);
  const t0 = performance.now(); const K = C.cacador(s, HOJE), R = C.raioX(s, HOJE), dt = performance.now() - t0;
  assert.ok(K.itens.some(i => i.chave === 'netflix')); assert.ok(R.pacote);
  assert.ok(dt < 50, `levou ${dt.toFixed(1)} ms`);
});
