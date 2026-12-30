import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import * as C from '../js/cartoes-calc.js'; import * as P from '../js/parsers.js';
const perto = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} esperado ${b}, veio ${a}`);

test('normaliza: estado vazio, lixo e limites', () => {
  assert.deepEqual(C.normaliza({}), { cards: {}, installments: [], cardsPref: { pct: 30 } });
  assert.deepEqual(C.normaliza(null), { cards: {}, installments: [], cardsPref: { pct: 30 } });
  const n = C.normaliza({ cards: { Nubank: { close: 5, due: 12, limit: 500000 }, Ruim: { close: 40, due: 'x', limit: -1 }, Vazio: {} }, cardsPref: { pct: 300 },
    installments: [{ desc: 'Geladeira', card: 'Nubank', value: 25000, n: 10, first: '2026-11' }, { desc: 'x', value: 100, n: 0, first: '2026-11' }, { desc: 'y', value: 100, n: 3, first: '2026-13' }, 'lixo'] });
  assert.deepEqual(n.cards, { Nubank: { close: 5, due: 12, limit: 500000 } });
  assert.equal(n.installments.length, 1); assert.ok(n.installments[0].id); assert.equal(n.cardsPref.pct, 30);
  assert.equal(C.normaliza({ installments: Array.from({ length: 500 }, () => ({ desc: 'a', value: 1, n: 2, first: '2026-01' })) }).installments.length, C.MAX_PARCELADAS);
});

test('detecta parcelas nas descrições e não confunde com datas', () => {
  for (const [d, x, y, base] of [['MAGAZINE LUIZA PARC 03/10', 3, 10, 'magazine luiza'], ['Loja X - Parcela 3/10', 3, 10, 'loja x'], ['AMAZON 2/6', 2, 6, 'amazon'], ['Casas Bahia 3 de 10', 3, 10, 'casas bahia'], ['PARCELA 01/12 NETSHOES', 1, 12, 'netshoes'], ['Mercado Livre parc. 4/5', 4, 5, 'mercado livre'], ['CENTAURO 10/10', 10, 10, 'centauro']])
    { const p = C.detectaParcela(d); assert.ok(p, d); assert.ok(!/\d+\s*(\/|de)\s*\d+/.test(p.nome), p.nome); assert.equal(p.x, x, d); assert.equal(p.y, y, d); assert.equal(p.base, base, d); }
  for (const d of ['Pagamento 12/11', 'Compra em 05/11/2026 loja', 'Uber Trip', 'Hotel 12 de novembro', 'Posto 14:30 10/12/26', 'Loja 0/5', 'Loja 3/1', 'Loja 3/99'])
    assert.equal(C.detectaParcela(d), null, d);
});

test('a fatura de exemplo do Nubank não tem parcelas', async () => {
  const [st] = await P.readFile('n.csv', new Uint8Array(readFileSync(new URL('../exemplos/cartao-nubank-exemplo.csv', import.meta.url))));
  assert.ok(st.tx.length > 0); assert.equal(st.tx.filter(t => C.detectaParcela(t.desc)).length, 0);
});

test('fechamento, vencimento e melhor dia de compra', () => {
  const cfg = { close: 5, due: 12 };
  assert.deepEqual([C.faturaDaCompra('2026-11-05', cfg).vence, C.faturaDaCompra('2026-11-06', cfg).vence], ['2026-11-12', '2026-12-12']);
  assert.equal(C.faturaDaCompra('2026-11-06', cfg).dias, 36);
  const m = C.melhorDia(cfg); assert.equal(m.dia, 6); assert.equal(m.dias, 37); // 6/jan a 12/fev
  const virado = { close: 28, due: 5 }; // vence no mês seguinte ao fechamento
  assert.equal(C.faturaDaCompra('2026-11-20', virado).vence, '2026-12-05'); assert.equal(C.faturaDaCompra('2026-11-29', virado).vence, '2027-01-05');
  assert.equal(C.faturaDaCompra('2026-02-28', { close: 31, due: 10 }).fecha, '2026-02-28');
  assert.equal(C.diasAteFechar('2026-12-03', cfg), 2); assert.equal(C.diasAteFechar('2026-12-06', cfg), 30);
  assert.equal(C.mesFatura('2026-11-20', null), '2026-11'); assert.equal(C.mesFatura('2026-11-20', cfg), '2026-12');
});

test('projeta as parcelas que faltam a partir da fatura mais recente', () => {
  const tx = [
    { date: '2026-10-02', desc: 'MAGAZINE LUIZA PARC 02/10', amount: -15000, account: 'Nu', importId: 'a' },
    { date: '2026-11-02', desc: 'MAGAZINE LUIZA PARC 03/10', amount: -15000, account: 'Nu', importId: 'b' },
    { date: '2026-11-03', desc: 'AMAZON 2/6', amount: -5000, account: 'Nu', importId: 'b' },
    { date: '2026-11-03', desc: 'AMAZON 2/6', amount: -5000, account: 'Nu', importId: 'b' }, // duas compras iguais
    { date: '2026-11-04', desc: 'Pagamento recebido 1/2', amount: 30000, account: 'Nu', importId: 'b' }, // crédito não conta
    { date: '2026-11-04', desc: 'Loja 1/2', amount: -100, account: 'Conta', importId: 'c' }, // não é cartão
  ];
  const cs = C.parcelasDasFaturas(tx, {}, new Set(['Nu']));
  assert.equal(cs.length, 3);
  const mag = cs.find(c => c.desc === 'MAGAZINE LUIZA'); assert.equal(mag.first, '2026-09'); assert.equal(mag.n, 10);
  const r = C.mapa([...cs, { id: 'm', origem: 'manual', desc: 'Sofá', card: 'Itaú', value: 40000, n: 4, first: '2027-01' }], '2026-12');
  assert.equal(r.meses.length, 12);
  assert.equal(r.meses[0].ym, '2026-12'); assert.equal(r.meses[0].total, 15000 + 2 * 5000); // parcela 4/10 e duas 3/6
  assert.equal(r.meses[1].porCartao['Itaú'], 40000);
  assert.equal(r.preso.Nu, 7 * 15000 + 2 * 4 * 5000); assert.equal(r.preso['Itaú'], 160000);
  const s = C.situacao(mag, '2026-12'); assert.equal(s.prox, 4); assert.equal(s.ultima, '2027-06'); assert.equal(s.faltam, 7);
  assert.equal(C.situacao(mag, '2027-07').terminou, true);
  // Com o fechamento configurado, a compra do dia 20 vai para a fatura do mês seguinte
  const cs2 = C.parcelasDasFaturas([{ date: '2026-11-20', desc: 'Loja 1/3', amount: -900, account: 'Nu' }], { Nu: { close: 5, due: 12 } }, new Set(['Nu']));
  assert.equal(cs2[0].first, '2026-12');
});

test('valor presente: à vista com desconto ou parcelado sem juros', () => {
  const r = C.avistaOuParcelado({ avista: 90000, parcelado: 100000, n: 10, taxaAno: 12 });
  perto(r.parcela, 10000, 0.01); assert.ok(r.vp < 100000 && r.vp > 94000);
  assert.equal(r.melhor, 'avista'); perto(r.descMin, (1 - r.vp / 100000) * 100, 1e-9); assert.ok(r.descMin > 4 && r.descMin < 6);
  assert.equal(C.avistaOuParcelado({ avista: 99500, parcelado: 100000, n: 10, taxaAno: 12 }).melhor, 'parcelado');
  assert.equal(C.avistaOuParcelado({ avista: 100000, parcelado: 100000, n: 1, taxaAno: 0 }).melhor, 'empate');
  perto(C.mensalDeAnual(0.12) * 100, 0.9489, 1e-3); perto(C.liquidoCdi(14), 10.85, 1e-9);
});

test('CET e taxa implícita', () => {
  // 10.000 em 12 parcelas de 1.000: cerca de 2,92% ao mês
  perto(C.taxaImplicita(10000, 1000, 12) * 100, 2.9229, 1e-3);
  const r = C.cet({ valor: 1000000, n: 12, parcela: 100000, custos: 50000 });
  perto(r.jurosMensal, 2.9229, 1e-3); assert.ok(r.mensal > r.jurosMensal); perto(r.anual, C.anualDeMensal(r.mensal / 100) * 100, 1e-9);
  assert.equal(C.cet({ valor: 1000, n: 2, parcela: 100 }), null);
  perto(C.cet({ valor: 1200, n: 12, parcela: 100 }).mensal, 0, 1e-6);
  perto(C.parcelaPrice(10000, 12, C.taxaImplicita(10000, 1000, 12)), 1000, 1e-6);
});

test('portabilidade: mesma dívida e prazo com taxa menor', () => {
  const r = C.portabilidade({ saldo: 1000000, n: 24, taxa: 3, taxaNova: 1.8 });
  perto(r.parcelaAtual, C.parcelaPrice(1000000, 24, 0.03), 1e-6); assert.ok(r.economiaMes > 0); perto(r.economiaTotal, r.economiaMes * 24, 1e-6);
  const p = C.portabilidade({ saldo: 1000000, n: 24, parcelaAtual: r.parcelaAtual, taxaNova: 1.8 }); perto(p.taxaAtual, 3, 1e-6);
  assert.equal(C.portabilidade({ saldo: 1000000, n: 24, parcelaAtual: 100, taxaNova: 1 }), null);
});
