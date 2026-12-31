import test from 'node:test'; import assert from 'node:assert/strict';
import { tipoDoTexto, tipoDoArquivo, separaArquivos, ACEITA, ACEITA_IMPORTAR } from '../js/trazer-calc.js';

const LINHA = '00190.50095 40144.816069 06809.350314 3 37370000000100';
const PIX = '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D';

test('texto vazio não tem tipo', () => { assert.equal(tipoDoTexto('').tipo, ''); assert.equal(tipoDoTexto('   \n').tipo, ''); assert.equal(tipoDoTexto(null).tipo, ''); });
test('linha digitável sozinha ou no meio do texto vai ao boleto', () => {
  assert.deepEqual(tipoDoTexto(LINHA), { tipo: 'boleto', codigo: LINHA });
  assert.deepEqual(tipoDoTexto(LINHA.replace(/\D/g, '')), { tipo: 'boleto', codigo: LINHA.replace(/\D/g, '') });
  assert.deepEqual(tipoDoTexto(`Segue o boleto: ${LINHA} vence dia 10`), { tipo: 'boleto', codigo: LINHA });
  const conv = '83640000001 1 33120138000 2 81238503212 5 01000009012 0';
  assert.equal(tipoDoTexto(`Conta de luz ${conv}`).tipo, 'boleto');
});
test('Pix copia e cola, sozinho ou no meio do texto, vai ao boleto e Pix', () => {
  assert.deepEqual(tipoDoTexto(PIX), { tipo: 'pix', codigo: PIX });
  assert.deepEqual(tipoDoTexto(`Paga aqui: ${PIX} obrigado`), { tipo: 'pix', codigo: PIX });
});
test('SMS, notificação e linhas do extrato vão ao Colar do banco', () => {
  assert.equal(tipoDoTexto('Compra de R$ 45,90 APROVADA em PADARIA para o cartão com final 1234.').tipo, 'texto');
  assert.equal(tipoDoTexto('Pix recebido de Maria R$ 100,00 em 10/12').tipo, 'texto');
  assert.equal(tipoDoTexto('12345 678').tipo, 'texto', 'poucos números não são boleto');
});
test('conteúdo de OFX colado vai à importação', () => {
  assert.equal(tipoDoTexto('OFXHEADER:100\nDATA:OFXSGML\n<OFX>').tipo, 'ofx');
  assert.equal(tipoDoTexto('<?xml version="1.0"?><?OFX OFXHEADER="200"?><OFX>').tipo, 'ofx');
  assert.equal(tipoDoTexto('lixo antes <OFX><BANKMSGSRSV1><STMTTRN><TRNAMT>-10</TRNAMT></STMTTRN></OFX>').tipo, 'ofx');
});
test('arquivos: foto vai ao leitor, o resto à importação', () => {
  assert.equal(tipoDoArquivo('boleto.jpg', ''), 'imagem'); assert.equal(tipoDoArquivo('x', 'image/png'), 'imagem'); assert.equal(tipoDoArquivo('print.HEIC'), 'imagem');
  for (const n of ['extrato.ofx', 'fatura.pdf', 'b3.xlsx', 'conta.csv', 'arquivo.txt']) assert.equal(tipoDoArquivo(n, ''), 'importar', n);
  const r = separaArquivos([{ name: 'a.ofx' }, { name: 'b.png', type: 'image/png' }, { name: 'c.pdf' }]);
  assert.deepEqual(r.fotos.map(f => f.name), ['b.png']); assert.deepEqual(r.importar.map(f => f.name), ['a.ofx', 'c.pdf']);
  assert.deepEqual(separaArquivos(), { fotos: [], importar: [] });
});
test('a caixa aceita o mesmo que a importação e mais fotos', () => { assert.ok(ACEITA.startsWith(ACEITA_IMPORTAR)); assert.ok(ACEITA.includes('image/*')); assert.ok(ACEITA_IMPORTAR.includes('.ofx') && ACEITA_IMPORTAR.includes('.pdf')); });
