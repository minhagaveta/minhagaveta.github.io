// Textos fictícios no formato típico de SMS, notificações, comprovantes e extratos de bancos brasileiros (nenhum dado real).
import test from 'node:test'; import assert from 'node:assert/strict';
import * as C from '../js/colar-calc.js';
import * as F from '../js/finance.js';
import { emptyState } from '../js/state.js';

const HOJE = '2026-12-30', ler = t => C.interpretar(t, { hoje: HOJE }), um = t => { const r = ler(t); assert.equal(r.itens.length, 1, `um lançamento em: ${t}\n${JSON.stringify(r)}`); return r.itens[0]; };
const confere = (t, e) => { const x = um(t); for (const [k, v] of Object.entries(e)) assert.equal(x[k], v, `${k} em: ${t}`); return x; };

const CASOS = [
  ['Nubank, notificação de compra', 'Nubank\nCompra aprovada\nCompra de R$ 45,90 APROVADA em PADARIA PAO QUENTE para o cartão com final 4321.', { amount: -4590, desc: 'PADARIA PAO QUENTE', tipo: 'compra', banco: 'Nubank', final: '4321', date: HOJE, dataAchada: false }],
  ['Nubank, Pix recebido', 'Transferência recebida\nVocê recebeu uma transferência de R$ 150,00 de MARIA EXEMPLO DA SILVA.', { amount: 15000, desc: 'Transferência de MARIA EXEMPLO DA SILVA', tipo: 'transferencia' }],
  ['Nubank, Pix enviado', 'Pix enviado\nVocê enviou R$ 80,00 para João Fictício ontem.', { amount: -8000, desc: 'Pix para João Fictício', tipo: 'pix-enviado', date: '2026-12-29' }],
  ['Nubank, compra parcelada', 'Compra parcelada aprovada: 3x de R$ 100,00 em LOJA DE MOVEIS MODELO, cartão final 4321.', { amount: -30000, parcelas: 3, desc: 'LOJA DE MOVEIS MODELO (em 3x)' }],
  ['Inter, compra no cartão', 'Inter: Compra de R$ 32,50 aprovada no cartão final 9876 em POSTO EXEMPLO em 12/12.', { amount: -3250, desc: 'POSTO EXEMPLO', banco: 'Inter', final: '9876', date: '2026-12-12' }],
  ['Inter, Pix recebido', 'Pix recebido\nVocê recebeu um Pix de R$ 1.250,00 de EMPRESA FICTICIA LTDA em 05/12/2026.', { amount: 125000, tipo: 'pix-recebido', desc: 'Pix de EMPRESA FICTICIA LTDA', date: '2026-12-05' }],
  ['Itaú, SMS de compra', 'ITAU: Compra aprovada no seu cartao final 1234 - SUPERMERCADO MODELO R$ 123,45 em 12/03 as 14:22.', { amount: -12345, desc: 'SUPERMERCADO MODELO', banco: 'Itaú', final: '1234', date: '2026-03-12' }],
  ['Itaú, compra com limite disponível', 'Itau Personnalite: compra de R$ 89,90 aprovada no cartao final 5555 em FARMACIA EXEMPLO, 10/11 as 19:33. Limite disponivel R$ 4.210,10.', { amount: -8990, desc: 'FARMACIA EXEMPLO', date: '2026-11-10' }],
  ['Bradesco, SMS em maiúsculas', 'BRADESCO CARTOES: COMPRA APROVADA NO CARTAO FINAL 9999 DE R$ 47,90 EM 05/06/2026 AS 12:34, POSTO SHELL EXEMPLO.', { amount: -4790, desc: 'POSTO SHELL EXEMPLO', banco: 'Bradesco', date: '2026-06-05' }],
  ['Bradesco, Pix enviado', 'Bradesco: Pix enviado com sucesso. Valor: R$ 60,00. Para: CARLOS EXEMPLO. Data: 20/12/2026.', { amount: -6000, desc: 'Pix para CARLOS EXEMPLO', date: '2026-12-20' }],
  ['Banco do Brasil, Ourocard', 'BB informa: compra no cartão Ourocard final 2468, R$ 30,00, em LOJA EXEMPLO, 12/11/2026.', { amount: -3000, desc: 'LOJA EXEMPLO', banco: 'Banco do Brasil', final: '2468', date: '2026-11-12' }],
  ['Banco do Brasil, Pix recebido', 'BB: Pix recebido de ANA MODELO, R$ 200,00 em 01/12.', { amount: 20000, desc: 'Pix de ANA MODELO', date: '2026-12-01' }],
  ['Caixa, SMS de compra', 'CAIXA: Compra aprovada LOJA EXEMPLO R$ 25,00 12/03 as 10:00, ELO final 1357.', { amount: -2500, desc: 'LOJA EXEMPLO', banco: 'Caixa', final: '1357' }],
  ['Caixa, débito', 'CAIXA: Compra no debito aprovada, R$ 18,70 em PADARIA MODELO dia 15/12.', { amount: -1870, tipo: 'debito', desc: 'PADARIA MODELO', date: '2026-12-15' }],
  ['Santander, compra', 'Santander: Compra aprovada no cartao final 8642, valor R$ 45,00 em 12/03/26 as 10:00 RESTAURANTE EXEMPLO', { amount: -4500, desc: 'RESTAURANTE EXEMPLO', banco: 'Santander', date: '2026-03-12' }],
  ['C6, compra', 'C6 Bank: Compra aprovada no cartão final 1122 de R$ 40,00 em CINEMA FICTICIO.', { amount: -4000, desc: 'CINEMA FICTICIO', banco: 'C6 Bank' }],
  ['PicPay, pagamento', 'PicPay: Você pagou R$ 15,00 para Lanchonete Exemplo.', { amount: -1500, tipo: 'pagamento', desc: 'Lanchonete Exemplo', banco: 'PicPay' }],
  ['PicPay, recebido', 'Você recebeu R$ 20,00 de Paula Fictícia no PicPay.', { amount: 2000, desc: 'Transferência de Paula Fictícia' }],
  ['Mercado Pago, transferência', 'Mercado Pago\nVocê transferiu R$ 100,00 para Roberto Exemplo.', { amount: -10000, tipo: 'transferencia', desc: 'Transferência para Roberto Exemplo', banco: 'Mercado Pago' }],
  ['Mercado Pago, pagamento aprovado', 'Mercado Pago: Pagamento aprovado de R$ 59,90 em LOJA VIRTUAL MODELO.', { amount: -5990, desc: 'LOJA VIRTUAL MODELO' }],
  ['estorno', 'Nubank: O estorno de R$ 45,90 da compra em PADARIA PAO QUENTE foi feito no seu cartão.', { amount: 4590, tipo: 'estorno', desc: 'Estorno PADARIA PAO QUENTE' }],
  ['valor com ponto decimal e sinal', 'Pix enviado -R$1234.56 para Fornecedor Modelo', { amount: -123456, desc: 'Pix para Fornecedor Modelo' }],
  ['data por extenso', 'Compra de R$ 99,00 aprovada em LIVRARIA EXEMPLO em 3 de dezembro', { amount: -9900, date: '2026-12-03', desc: 'LIVRARIA EXEMPLO' }],
  ['comprovante de Pix em várias linhas', 'Comprovante de transferência\nPix enviado\nR$ 150,00\nData e hora\n12/12/2026 - 10:22:15\nQuem recebeu\nNome\nFulano Fictício de Tal\nCPF\n***.456.789-**\nTarifa R$ 0,00\nID da transação\nE00000000202612121022ABCDEF', { amount: -15000, desc: 'Pix para Fulano Fictício de Tal', date: '2026-12-12' }],
];
for (const [nome, t, e] of CASOS) test(`lê: ${nome}`, () => confere(t, e));

test('várias linhas de extrato copiadas viram vários lançamentos, sem o saldo', () => {
  const r = ler('SALDO ANTERIOR 1.000,00\n10/12/2026 PIX ENVIADO JOAO FICTICIO -150,00 850,00\n11/12/2026 COMPRA CARTAO MERCADO MODELO -82,35 767,65\n12/12/2026 PIX RECEBIDO MARIA MODELO 300,00 1.067,65\nSALDO DO DIA 1.067,65');
  assert.deepEqual(r.itens.map(x => [x.date, x.amount, x.desc]), [['2026-12-10', -15000, 'Pix para JOAO FICTICIO'], ['2026-12-11', -8235, 'MERCADO MODELO'], ['2026-12-12', 30000, 'Pix de MARIA MODELO']]);
});
test('extrato do app com o dia numa linha e o valor em outra', () => {
  const r = ler('Hoje\nPix enviado\nPedro Exemplo\n-R$ 50,00\nCompra no débito\nAcougue Modelo\n-R$ 72,10\nOntem\nPix recebido\nLucia Fictícia\n+R$ 400,00');
  assert.deepEqual(r.itens.map(x => [x.date, x.amount, x.desc]), [[HOJE, -5000, 'Pix para Pedro Exemplo'], [HOJE, -7210, 'Acougue Modelo'], ['2026-12-29', 40000, 'Pix de Lucia Fictícia']]);
});
test('vários SMS colados, um por linha', () => {
  const r = ler('ITAU: Compra aprovada no seu cartao final 1234 - PADARIA MODELO R$ 12,00 em 01/12 as 08:10.\nITAU: Compra aprovada no seu cartao final 1234 - POSTO MODELO R$ 150,00 em 02/12 as 18:00.');
  assert.deepEqual(r.itens.map(x => [x.date, x.amount, x.desc]), [['2026-12-01', -1200, 'PADARIA MODELO'], ['2026-12-02', -15000, 'POSTO MODELO']]);
});
test('compras recusadas, códigos de segurança e avisos de fatura não viram lançamento', () => {
  for (const t of ['Nubank: Compra de R$ 300,00 em LOJA MODELO foi recusada por falta de limite.', 'Seu código de verificação é 482913. Não compartilhe. Valor R$ 10,00', 'Sua fatura de R$ 1.234,56 vence em 10/01.']) {
    const r = ler(t); assert.equal(r.itens.length, 0, t); assert.equal(r.ignorados.length, 1, t);
  }
  assert.equal(ler('Seu código de verificação é 482913. Não compartilhe. Valor R$ 10,00').ignorados[0].origem, '', 'não guarda o texto do código');
});
test('Pix copia e cola e boleto são reconhecidos como códigos, não lançamentos', () => {
  const pix = '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913FULANO MODELO6008BRASILIA62070503***63041D3D';
  assert.equal(C.codigoPagamento(pix), 'pix'); assert.equal(ler(pix).codigo, 'pix'); assert.equal(ler(pix).itens.length, 0);
  assert.equal(C.codigoPagamento('23793.38128 60000.000003 00000.000402 1 84340000010000'), 'boleto');
  assert.equal(C.codigoPagamento('Compra de R$ 10,00'), '');
});
test('valores: R$, sinais, D/C, milhares, e o que não é dinheiro', () => {
  const v = l => C.valores(l).filter(x => x.papel === 'valor').map(x => x.v * (x.sinal || 1));
  assert.deepEqual(v('R$ 1.234,56'), [123456]); assert.deepEqual(v('-R$ 50,00'), [-5000]); assert.deepEqual(v('R$ -50,00'), [-5000]); assert.deepEqual(v('1234.56 D'), [-123456]); assert.deepEqual(v('150,00 C'), [15000]);
  assert.deepEqual(v('R$1.500'), [150000]); assert.deepEqual(v('cartão final 1234 em 12/03 às 14:22, 3x'), []); assert.deepEqual(v('12,5% ao ano'), []); assert.deepEqual(v('CPF ***.456.789-**'), []);
  assert.equal(C.valores('Limite disponivel R$ 4.210,10')[0].papel, 'saldo'); assert.equal(C.valores('3x de R$ 100,00')[0].papel, 'parcela');
});
test('datas sem ano no futuro são do ano passado; parcela 1/3 não é data', () => {
  assert.equal(C.acharData('compra em 15/01', '2026-12-30'), '2026-01-15'); assert.equal(C.acharData('compra em 31/12', '2026-12-30'), '2025-12-31');
  assert.equal(C.acharData('PARCELA 01/03 LOJA', HOJE), ''); assert.equal(C.acharData('12 MAR 2025', HOJE), '2025-03-12'); assert.equal(C.acharData('31/02/2026', HOJE), '');
});
test('conta sugerida pelo final do cartão ou pelo banco', () => {
  const contas = [{ name: 'Cartão NU PAGAMENTOS 4321' }, { name: 'Conta Inter' }];
  assert.equal(C.sugerirConta(contas, { banco: 'Nubank', final: '4321', cartao: true }), 'Cartão NU PAGAMENTOS 4321');
  assert.equal(C.sugerirConta(contas, { banco: 'Inter', final: '', cartao: false }), 'Conta Inter');
  assert.equal(C.sugerirConta([], { banco: 'Itaú', final: '1234', cartao: true }), 'Cartão Itaú final 1234');
  assert.equal(C.sugerirConta([], { banco: '', final: '', cartao: false }), 'Manual');
});
test('gravados uma vez, os mesmos textos colados de novo aparecem como repetidos', () => {
  const s = emptyState(), conta = 'Manual', it = um('Compra de R$ 45,90 aprovada em PADARIA MODELO em 10/12');
  s.tx.push({ id: 'a', date: it.date, desc: it.desc, amount: it.amount, cat: 'alimentacao', account: conta, fitid: '', importId: '', review: false, manual: true });
  assert.equal(F.markDuplicates(s, conta, [it])[0].dup, true); assert.equal(F.markDuplicates(s, 'Outra', [it])[0].dup, false);
  assert.equal(C.parecidos(s.tx, it).length, 1); assert.equal(F.classify(it.desc, it.amount, s.rules).cat, 'alimentacao');
});
test('o módulo não guarda nada no cofre', () => { assert.deepEqual(C.normaliza({ colar: 'x' }), {}); assert.deepEqual(C.normaliza(), {}); });
test('texto sem nada de dinheiro não inventa lançamento', () => { assert.deepEqual(ler('Olá, tudo bem?').itens, []); assert.deepEqual(ler('').itens, []); });
