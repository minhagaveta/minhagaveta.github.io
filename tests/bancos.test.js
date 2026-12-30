import test from 'node:test'; import assert from 'node:assert/strict';
import * as B from '../js/bancos-calc.js';
import * as G from '../js/glossario.js';

const PEDIDOS = ['nubank', 'itau', 'bradesco', 'bb', 'caixa', 'santander', 'inter', 'c6', 'picpay', 'mercadopago', 'btg', 'xp', 'sicoob', 'sicredi', 'banrisul', 'neon', 'pagbank', 'next', 'original', 'willbank', 'b3'];
const primeiro = q => B.busca(q)[0]?.id;

test('normaliza não guarda nada no cofre', () => {
  assert.deepEqual(B.normaliza(), {}); assert.deepEqual(B.normaliza({ bancos: [1, 2], qualquer: 'x' }), {}); assert.deepEqual(B.normaliza(null), {});
});

test('todos os bancos pedidos estão na lista, sem repetição', () => {
  const ids = B.BANCOS.map(b => b.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of PEDIDOS) assert.ok(B.banco(id), id);
  assert.equal(B.banco('nao-existe'), undefined);
});

test('cada banco tem passos, período, status, data e fonte https', () => {
  for (const b of B.BANCOS) {
    assert.ok(b.nome.length >= 2 && b.apelidos.length >= 1, b.id);
    assert.ok(b.app.length >= 3 && b.app.length <= 6, `passos do app: ${b.id}`);
    for (const p of [...b.app, ...b.site, ...b.cartaoPassos]) { assert.ok(p.length > 10, b.id); assert.doesNotMatch(p, /\p{Extended_Pictographic}/u, b.id); }
    assert.ok(b.periodo.length > 5, b.id);
    assert.ok(Object.keys(B.STATUS).includes(b.status), b.id);
    assert.match(b.data, /^\d{4}-\d{2}-\d{2}$/, b.id);
    assert.ok(b.fontes.length >= 1, b.id);
    for (const [url, nome] of b.fontes) { const u = new URL(url); assert.equal(u.protocol, 'https:', url); assert.ok(nome.length > 3, url); }
    for (const k of ['conta', 'cartao']) { assert.equal(typeof b[k].ok, 'boolean'); for (const f of b[k].formatos) assert.ok(B.ORDEM.includes(f), `${b.id}.${k}: ${f}`); }
    if (b.status === 'nao') assert.match(b.obs, /não confirmado/i, `banco sem fonte confirmada precisa dizer: ${b.id}`);
  }
});

test('a fonte de cada banco é o site do próprio banco', () => {
  const dominio = { nubank: 'nubank.com.br', itau: 'itau.com.br', bradesco: 'bradesco', bb: 'bb.com.br', caixa: 'caixa.gov.br', santander: 'santander.com.br', inter: 'inter.co', c6: 'c6bank.com.br', picpay: 'picpay.com', mercadopago: 'mercadopago.com.br', btg: 'btgpactual.com', xp: 'xpi.com.br', sicoob: 'sicoob.com.br', sicredi: 'sicredi.com.br', banrisul: 'banrisul.com.br', neon: 'neon.com.br', pagbank: 'pagbank.com.br', next: 'next.me', original: 'original.com.br', willbank: 'willbank.com.br', b3: 'b3.com.br' };
  for (const b of B.BANCOS) for (const [url] of b.fontes) assert.ok(new URL(url).host.endsWith(dominio[b.id]) || new URL(url).host.includes(dominio[b.id]), `${b.id}: ${url}`);
});

test('B3 leva para as telas que já importam cada relatório', () => {
  const t = B.banco('b3').telas.map(x => x[0]);
  assert.deepEqual(t, ['proventos', 'impostos', 'importar']);
});

test('formato preferido segue OFX > CSV > Excel > PDF', () => {
  assert.equal(B.preferido(['pdf', 'csv', 'ofx']), 'ofx');
  assert.equal(B.preferido(['pdf', 'xlsx', 'csv']), 'csv');
  assert.equal(B.preferido(['pdf', 'xlsx']), 'xlsx');
  assert.equal(B.preferido(['pdf']), 'pdf');
  assert.equal(B.preferido([]), ''); assert.equal(B.preferido(), '');
  assert.equal(B.preferido(B.banco('pagbank').conta.formatos), 'ofx');
});

test('busca por nome sem acento, maiúsculas e apelidos', () => {
  assert.equal(primeiro('roxinho'), 'nubank');
  assert.equal(primeiro('bb'), 'bb');
  assert.equal(primeiro('BB'), 'bb');
  assert.equal(primeiro('cef'), 'caixa');
  assert.equal(primeiro('caixa econômica'), 'caixa');
  assert.equal(primeiro('ITAÚ'), 'itau');
  assert.equal(primeiro('itau'), 'itau');
  assert.equal(primeiro('banco do brasil'), 'bb');
  assert.equal(primeiro('pagseguro'), 'pagbank');
  assert.equal(primeiro('mercado'), 'mercadopago');
  assert.equal(primeiro('c6'), 'c6');
  assert.equal(primeiro('area do investidor'), 'b3');
  assert.equal(primeiro('  Nubank  '), 'nubank');
  assert.equal(primeiro('nu'), 'nubank');
  assert.equal(primeiro('will'), 'willbank');
  assert.ok(B.busca('cooperativa').map(b => b.id).includes('sicoob'));
  assert.ok(B.busca('cooperativa').map(b => b.id).includes('sicredi'));
  assert.equal(B.busca('').length, B.BANCOS.length);
  assert.deepEqual(B.busca('bancoquenaoexiste'), []);
});

test('glossário tem OFX, CSV e o guia da tela', () => {
  for (const id of ['ofx', 'csv', 'extrato', 'fatura', 'excel', 'qfx']) assert.ok(G.existe(id), id);
  const g = G.GUIAS.find(x => x.tela === 'bancos');
  assert.ok(g); assert.ok(g.passos.length >= 3 && g.passos.length <= 5);
  for (const t of g.termos) assert.ok(G.existe(t), t);
});
