import test from 'node:test'; import assert from 'node:assert/strict';
import * as M from '../js/mercado-calc.js';
import { emptyState, normalizeState } from '../js/state.js';

// Página de consulta da NFC-e (leiaute usado em quase todos os estados), como sai ao copiar a página no celular.
const NOTA = `Consulta NFC-e
SUPERMERCADO BOA COMPRA LTDA
CNPJ: 12.345.678/0001-90 , Inscrição Estadual: 0012345678
AV BRASIL, 100, CENTRO, IPATINGA, MG
ARROZ TIO JOAO TIPO 1 5KG (Código: 7893500020110 )
Qtde.:1 UN: PCT Vl. Unit.: 27,9 Vl. Total
27,90
FEIJAO CARIOCA KICALDO 1KG (Código: 7896006711155 )
Qtde.:2 UN: UN Vl. Unit.: 8,49 Vl. Total
16,98
BANANA PRATA KG (Código: 2000123 )
Qtde.:1,235 UN: KG Vl. Unit.: 6,99 Vl. Total
8,63
DETERGENTE YPE 500ML (Código: 7896098900208 )
Qtde.:3 UN: UN Vl. Unit.: 2,79 Vl. Total
8,37
Qtd. total de itens: 4
Valor total R$: 61,88
Descontos R$: 1,88
Valor a pagar R$: 60,00
Forma de pagamento: Valor pago R$:
Vale Alimentação 40,00
Cartão de Débito 20,00
Troco 0,00
Chave de acesso:
3126 1212 3456 7800 0190 6500 1000 0123 4511 2345 6789
Número: 12345 Série: 1 Emissão: 30/12/2026 18:22:10 - Via Consumidor`;

test('lê a página de consulta da NFC-e: itens, total, desconto, pagamentos e chave', () => {
  const n = M.lerNota(NOTA);
  assert.equal(n.itens.length, 4);
  assert.deepEqual(n.itens[0], { desc: 'ARROZ TIO JOAO TIPO 1 5KG', cod: '7893500020110', qtd: 1, un: 'PCT', unit: 2790, total: 2790, secao: 'mercearia' });
  assert.equal(n.itens[1].qtd, 2); assert.equal(n.itens[1].total, 1698);
  assert.equal(n.itens[2].qtd, 1.235); assert.equal(n.itens[2].secao, 'hortifruti');
  assert.equal(n.itens[3].secao, 'limpeza');
  assert.equal(n.loja, 'SUPERMERCADO BOA COMPRA LTDA'); assert.equal(n.cnpj, '12345678000190');
  assert.equal(n.data, '2026-12-30'); assert.equal(n.hora, '18:22');
  assert.equal(n.soma, 6188); assert.equal(n.total, 6000); assert.equal(n.desconto, 188);
  assert.deepEqual(n.pag.map(p => [p.forma, p.valor]), [['vale', 4000], ['debito', 2000]]);
  assert.equal(n.chave, '31261212345678000190650010000123451123456789');
  assert.ok(M.pareceNota(NOTA));
  assert.ok(!M.pareceNota('Compra aprovada no cartão final 1234 R$ 50,00 em MERCADO'));
});

test('lê a mesma nota em HTML (como a função busca) e em uma linha só', () => {
  const html = `<html><head><style>x{}</style></head><body><div class="txtTopo">MERCADO BOM PRECO</div><div class="text">CNPJ: 11.222.333/0001-44</div>
  <table id="tabResult"><tr><td><span class="txtTit">LEITE INTEGRAL ITALAC 1L</span><span class="RCod">(Código: 7898080640017 )</span><br>
  <span class="Rqtd"><strong>Qtde.:</strong>12</span><span class="RUN"><strong>UN: </strong>UN</span><span class="RvlUnit"><strong>Vl. Unit.:</strong>&nbsp;4,59</span></td>
  <td><span class="valor">55,08</span></td></tr></table><div><label>Valor a pagar R$:</label><span class="totalNumb txtMax">55,08</span></div>
  <div>Forma de pagamento:</div><div><label class="tx">Cartão de Crédito</label> <span class="totalNumb">55,08</span></div><strong>Emissão: </strong>02/01/2027 09:15:00</body></html>`;
  const n = M.lerNota(html);
  assert.equal(n.itens.length, 1); assert.equal(n.itens[0].desc, 'LEITE INTEGRAL ITALAC 1L'); assert.equal(n.itens[0].qtd, 12); assert.equal(n.itens[0].total, 5508);
  assert.equal(n.itens[0].secao, 'frios'); assert.equal(n.total, 5508); assert.equal(n.data, '2027-01-02'); assert.equal(n.loja, 'MERCADO BOM PRECO');
  assert.deepEqual(n.pag.map(p => p.forma), ['credito']);
});

test('lê o cupom impresso (linha com quantidade, unidade, unitário e total)', () => {
  const t = `MERCADINHO DA ESQUINA
CNPJ 98.765.432/0001-10
001 7891000100103 CAFE PILAO 500G 1 UN X 19,90 19,90
002 7894900011517 COCA COLA 2L 2 UN X 10,49 20,98
003 PAO FRANCES 0,450 KG X 15,90 7,16
TOTAL R$ 48,04
30/12/2026 10:05`;
  const n = M.lerNota(t);
  assert.equal(n.itens.length, 3);
  assert.deepEqual(n.itens.map(i => [i.desc, i.qtd, i.total, i.secao]), [['CAFE PILAO 500G', 1, 1990, 'mercearia'], ['COCA COLA 2L', 2, 2098, 'bebidas'], ['PAO FRANCES', 0.45, 716, 'padaria']]);
  assert.equal(n.total, 4804); assert.equal(n.data, '2026-12-30');
  assert.equal(M.lerNota('texto qualquer sem itens'), null);
});

test('QR code da NFC-e: só sites da Fazenda, chave e dados que saem dela', () => {
  const ch = '31261212345678000190650010000123451123456789';
  const q = M.lerQR(`https://portalsped.fazenda.mg.gov.br/portalnfce/sistema/qrcode.xhtml?p=${ch}|2|1|1|ABCDEF0123456789`);
  assert.equal(q.chave, ch); assert.equal(q.uf, 'MG'); assert.equal(q.cnpj, '12345678000190'); assert.equal(q.ano, 2026); assert.equal(q.mes, 12); assert.equal(q.numero, 12345);
  assert.equal(M.lerQR(`https://www.nfce.fazenda.sp.gov.br/NFCeConsultaPublica/Paginas/ConsultaQRCode.aspx?p=${ch.replace(/^31/, '35')}|2|1|1|X`).uf, 'SP');
  assert.equal(M.lerQR(`https://golpe.com/qrcode?p=${ch}|2|1|1|X`), null, 'fora da Fazenda não vale');
  assert.equal(M.lerQR(`http://portalsped.fazenda.mg.gov.br/?p=${ch}`), null, 'só https');
  assert.equal(M.lerQR('https://portalsped.fazenda.mg.gov.br/?p=123'), null);
  assert.equal(M.lerQR(`https://sefaz.fazenda.mg.gov.br.golpe.com/?p=${ch}`), null);
  assert.ok(M.siteDaFazenda('https://www.sefaz.rs.gov.br/NFCE/NFCE-COM.aspx'));
  assert.ok(!M.siteDaFazenda('https://www.gov.br/receitafederal'));
  // QR antigo (contingência) traz o valor
  assert.equal(M.lerQR(`https://nfce.sefaz.ba.gov.br/servicos/nfce/qrcode.aspx?p=${ch.replace(/^31/, '29')}|2|1|30|61,88|abc|1|HASH`).valor, 6188);
});

test('normaliza: vazio, lixo, limites, vínculos com lançamentos e estado do app', () => {
  assert.deepEqual(M.normaliza({}).mercado, { lista: [], compras: [], vales: [], orcamento: 0 });
  assert.deepEqual(emptyState().mercado, { lista: [], compras: [], vales: [], orcamento: 0 });
  const m = M.normaliza({ tx: [{ id: 't1' }], mercado: {
    lista: [{ nome: '  Arroz ', qtd: -1, un: 'xx', secao: 'nada', feito: 'sim' }, { nome: '' }],
    compras: [{ id: 'c1', data: '2026-12-30', loja: '', itens: [{ desc: 'A', qtd: 0, total: 500 }, { desc: '', total: 9 }, { desc: 'B', total: 0 }], pag: [{ forma: 'vale', valor: 500, vale: 'v1' }, { forma: 'x', valor: 0 }], tx: ['t1', 't1', 'zz'] },
      { id: 'c1', data: '2026-12-29', itens: [{ desc: 'X', total: 1 }] }, { data: 'ontem', itens: [{ desc: 'Y', total: 1 }] }],
    vales: [{ id: 'v1', nome: 'Alelo', tipo: 'zz', emissora: 'Alelo', credito: 60000, dia: 40, saldo: 1000, saldoData: '2026-12-01', usos: [{ data: '2026-12-10', valor: 300 }, { data: '', valor: 1 }] }],
    orcamento: -5 } }).mercado;
  assert.deepEqual(m.lista, [{ id: m.lista[0].id, nome: 'Arroz', qtd: 1, un: 'un', secao: 'outros' }]);
  assert.equal(m.compras.length, 1); const c = m.compras[0];
  assert.equal(c.loja, 'Mercado'); assert.equal(c.itens.length, 1); assert.equal(c.itens[0].qtd, 1); assert.equal(c.total, 500);
  assert.deepEqual(c.pag, [{ forma: 'vale', valor: 500, vale: 'v1' }]); assert.deepEqual(c.tx, ['t1']);
  assert.equal(m.vales[0].tipo, 'va'); assert.equal(m.vales[0].dia, 1); assert.equal(m.vales[0].usos.length, 1); assert.equal(m.orcamento, 0);
  const s = normalizeState({ tx: [{ id: 't1', date: '2026-12-30', amount: -500, desc: 'x' }], mercado: { compras: [{ data: '2026-12-30', itens: [{ desc: 'A', total: 500 }], tx: ['t1'] }] } });
  assert.equal(s.mercado.compras.length, 1); assert.deepEqual(s.mercado.compras[0].tx, ['t1']);
});

const compra = (data, loja, itens) => M.normaliza({ mercado: { compras: [{ data, loja, itens }] } }).mercado.compras[0];

test('preços: busca por palavra, resumo do produto, mais subiram e estimativa da lista', () => {
  const cs = [
    compra('2026-12-20', 'Mercado A', [{ desc: 'ARROZ TIO JOAO 5KG', cod: '7893500020110', qtd: 1, unit: 2990, total: 2990 }, { desc: 'LEITE ITALAC 1L', qtd: 6, unit: 459, total: 2754 }]),
    compra('2026-11-20', 'Mercado B', [{ desc: 'ARROZ TIO JOAO 5KG', cod: '7893500020110', qtd: 1, unit: 2590, total: 2590 }]),
    compra('2026-10-20', 'Mercado A', [{ desc: 'Arroz Tio João 5kg', cod: '7893500020110', qtd: 1, unit: 2490, total: 2490 }]),
  ];
  const arroz = M.buscar(cs, 'arroz');
  assert.equal(arroz.length, 3); assert.equal(arroz[0].data, '2026-12-20');
  const r = M.resumoProduto(arroz);
  assert.equal(r.ultimo, 2990); assert.equal(r.menor, 2490); assert.equal(r.maior, 2990); assert.equal(Math.round(r.variacao), 20);
  assert.deepEqual(r.lojas.map(l => l.loja), ['Mercado B', 'Mercado A'], 'último preço visto em cada loja, do mais barato');
  assert.equal(M.maisSubiram(cs, '2026-12-31')[0].desc, 'ARROZ TIO JOAO 5KG');
  const est = M.estimarLista([{ nome: 'Arroz', qtd: 2 }, { nome: 'Leite', qtd: 12 }, { nome: 'Papel toalha', qtd: 1 }], cs);
  assert.equal(est.total, 2990 * 2 + 459 * 12); assert.deepEqual(est.semPreco.map(i => i.nome), ['Papel toalha']);
  assert.deepEqual(M.buscar(cs, 'xy'), []);
});

test('lista: item digitado, seções na ordem dos corredores e reposição', () => {
  assert.deepEqual((({ nome, qtd, un, secao }) => ({ nome, qtd, un, secao }))(M.itemDigitado('2 kg tomate')), { nome: 'Tomate', qtd: 2, un: 'kg', secao: 'hortifruti' });
  assert.deepEqual((({ nome, qtd, un }) => ({ nome, qtd, un }))(M.itemDigitado('leite 6')), { nome: 'Leite', qtd: 6, un: 'un' });
  assert.equal(M.itemDigitado('   '), null);
  const g = M.porSecao([{ nome: 'Sabão', secao: 'limpeza' }, { nome: 'Banana', secao: 'hortifruti', feito: true }, { nome: 'Alface', secao: 'hortifruti' }, { nome: 'Coisa', secao: 'outros' }]);
  assert.deepEqual(g.map(x => x.secao), ['hortifruti', 'limpeza', 'outros']); assert.deepEqual(g[0].itens.map(i => i.nome), ['Alface', 'Banana']);
  const cs = ['2026-10-01', '2026-10-15', '2026-11-01', '2026-11-15'].map(d => compra(d, 'A', [{ desc: 'CAFE PILAO 500G', total: 1990 }]));
  const sug = M.reposicao(cs, [], '2026-12-01');
  assert.equal(sug.length, 1); assert.equal(sug[0].intervalo, 15);
  assert.equal(M.reposicao(cs, [{ nome: 'Café' }], '2026-12-01').length, 0, 'já está na lista');
  assert.equal(M.reposicao(cs, [], '2026-11-20').length, 0, 'ainda não deu o intervalo');
});

test('vales: créditos mensais, saldo, próximo crédito, uso e desfazer', () => {
  const v = M.normaliza({ mercado: { vales: [{ id: 'v', nome: 'VA', credito: 80000, dia: 31, saldo: 12000, saldoData: '2026-11-15' }] } }).mercado.vales[0];
  assert.deepEqual(M.creditos(v, '2027-02-10'), ['2026-11-30', '2026-12-31', '2027-01-31']);
  assert.equal(M.diaCredito(v, '2027-02'), '2027-02-28');
  M.usar(v, { data: '2026-12-02', valor: 15000, compra: 'c1' }); M.usar(v, { data: '2026-11-10', valor: 99999 }); // antes do saldo informado: não conta
  const s = M.saldo(v, '2026-12-10');
  assert.equal(s.valor, 12000 + 80000 - 15000); assert.equal(s.prox, '2026-12-31'); assert.equal(s.dias, 21); assert.equal(s.porDia, Math.floor(77000 / 21));
  assert.throws(() => M.usar(v, { data: '2026-12-02', valor: 0 }));
  M.desfazUsos([v], 'c1'); assert.equal(M.saldo(v, '2026-12-10').valor, 92000);
});

test('lançamentos da compra: vale fica fora (ou entra com conta própria), divisão confere', () => {
  const c = M.normaliza({ mercado: { compras: [{ data: '2026-12-30', hora: '18:22', loja: 'Boa Compra', itens: [{ desc: 'A', total: 6000 }], total: 6000, pag: [{ forma: 'vale', valor: 4000, vale: 'v1' }, { forma: 'debito', valor: 2000 }] }] } }).mercado.compras[0];
  const l = M.lancamentos(c, { novoId: () => 'id' });
  assert.equal(l.length, 1); assert.equal(l[0].amount, -2000); assert.equal(l[0].desc, 'Boa Compra (cartão de débito)'); assert.equal(l[0].time, '18:22'); assert.equal(l[0].cat, 'alimentacao');
  const l2 = M.lancamentos(c, { lancarVale: true, contaVale: id => 'Vale ' + id, novoId: () => 'id' });
  assert.deepEqual(l2.map(x => [x.amount, x.account]), [[-4000, 'Vale v1'], [-2000, 'Manual']]);
  assert.ok(M.confereDivisao(6000, c.pag)); assert.throws(() => M.confereDivisao(6001, c.pag), /somam 60,00/);
  assert.equal(M.mes([c], '2026-12').total, 6000);
  assert.equal(M.parecidos([{ date: '2026-12-30', amount: -2000, cat: 'alimentacao' }, { date: '2026-12-30', amount: -1, cat: 'x' }], c).length, 1);
});

test('números: centavos e quantidades no formato brasileiro', () => {
  assert.equal(M.centavos('1.234,56'), 123456); assert.equal(M.centavos('27,9'), 2790); assert.equal(M.centavos('R$ 5'), 500); assert.equal(M.centavos('8.63'), 863);
  assert.equal(M.centavos('abc'), null); assert.equal(M.quantidade('1,235'), 1.235); assert.equal(M.quantidade('0'), null);
  assert.equal(M.secaoDe('PAPEL HIGIENICO NEVE 12UN'), 'higiene'); assert.equal(M.secaoDe('Picanha bovina'), 'carnes'); assert.equal(M.secaoDe('Parafuso'), 'outros');
});
