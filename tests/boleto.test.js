// Testes do leitor de boleto e Pix (cálculos puros).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/boleto-calc.js';
import { payloadPix } from '../js/dividir-calc.js';

const HOJE = '2026-12-30';
/** Monta um código de barras bancário válido: banco, fator, valor (centavos) e campo livre de 25 dígitos. */
const barras = (banco, fator, valor, livre) => { const sem = banco + '9' + String(fator).padStart(4, '0') + String(valor).padStart(10, '0') + livre; return sem.slice(0, 4) + C.mod11Banco(sem) + sem.slice(4); };
/** Monta uma linha de convênio de 48 dígitos a partir dos 43 dígitos sem o DV geral. */
const convenio = sem43 => { const dv = +sem43[2] <= 7 ? C.mod10 : C.mod11Arrec, b = sem43.slice(0, 3) + dv(sem43) + sem43.slice(3); return [0, 1, 2, 3].map(k => b.slice(k * 11, k * 11 + 11)).map(x => x + dv(x)).join(''); };

test('módulo 10 e 11 batem com o exemplo do Banco do Brasil', () => {
  // Exemplo público (BB, especificações do boleto): campos com DV 5, 9 e 4; DV geral 3.
  assert.equal(C.mod10('001905009'), 5); assert.equal(C.mod10('4014481606'), 9); assert.equal(C.mod10('0680935031'), 4);
  const b = '00193373700000001000500940144816060680935031';
  assert.equal(C.dvBarras(b), 3);
  assert.equal(C.linhaDasBarras(b), '00190500954014481606906809350314337370000000100');
  assert.equal(C.barrasDaLinha(C.linhaDasBarras(b)), b);
});
test('módulo 11 bancário nunca dá 0', () => {
  for (let i = 0; i < 300; i++) { const n = String(1e12 + i * 7919); assert.ok(C.mod11Banco(n) >= 1 && C.mod11Banco(n) <= 9); }
});
test('módulo 11 de convênio: resto 0 ou 1 vira 0, resto 10 vira 1', () => {
  // soma ponderada de '1' = 2 (resto 2 → 9); de '5' = 10 (resto 10 → 1); de '0' = 0 (→ 0)
  assert.equal(C.mod11Arrec('1'), 9); assert.equal(C.mod11Arrec('5'), 1); assert.equal(C.mod11Arrec('0'), 0);
  assert.equal(C.mod11Arrec('6'), 0); // 6×2 = 12, resto 1 → 0
});

test('fator de vencimento: base antiga e base nova (22/02/2025 volta a 1000)', () => {
  assert.deepEqual(C.datasDoFator(1000), { antiga: '2000-07-03', nova: '2025-02-22' });
  assert.equal(C.datasDoFator(1667).antiga, '2002-05-01'); // exemplo do BB
  assert.equal(C.datasDoFator(4789).antiga, '2010-11-17'); // exemplo do BB
  assert.equal(C.datasDoFator(9999).antiga, '2025-02-21');
  assert.equal(C.datasDoFator(1001).nova, '2025-02-23');
  assert.equal(C.fatorDaData('2025-02-21'), 9999); assert.equal(C.fatorDaData('2025-02-22'), 1000); assert.equal(C.fatorDaData('2027-01-15'), 1692);
  assert.equal(C.datasDoFator(0), null);
  // Escolhe a mais perto de hoje
  assert.equal(C.dataDoFator(1692, HOJE), '2027-01-15');
  assert.equal(C.dataDoFator(9800, HOJE), '2024-08-06');
  assert.equal(C.dataDoFator(9800, '2049-01-01'), C.datasDoFator(9800).nova);
  assert.equal(C.dataDoFator(0, HOJE), '');
});

test('boleto bancário depois de 22/02/2025, pela linha digitável', () => {
  const b = barras('341', C.fatorDaData('2027-01-15'), 13815, '1091234567812345678900000'), l = C.linhaDasBarras(b);
  const r = C.interpreta(l.replace(/^(\d{5})(\d{5})(\d{5})(\d{6})(\d{5})(\d{6})(\d)(\d{14})$/, '$1.$2 $3.$4 $5.$6 $7 $8'), HOJE);
  assert.equal(r.tipo, 'banco'); assert.equal(r.origem, 'linha'); assert.equal(r.banco, '341'); assert.equal(r.nomeBanco, 'Itaú Unibanco (341)');
  assert.equal(r.valor, 13815); assert.equal(r.vencimento, '2027-01-15'); assert.equal(r.sugestao, 'Boleto Itaú Unibanco');
  assert.equal(C.interpreta(b, HOJE).vencimento, '2027-01-15'); // o mesmo pelo código de barras
});
test('boleto bancário antes de 22/02/2025', () => {
  const b = barras('237', C.fatorDaData('2024-11-10'), 50000, '0000000000000000000000001');
  const r = C.interpreta(C.linhaDasBarras(b), HOJE);
  assert.equal(r.vencimento, '2024-11-10'); assert.equal(r.valor, 50000); assert.equal(r.nomeBanco, 'Bradesco (237)');
});
test('fator 0000 e valor zero', () => {
  const r = C.interpreta(C.linhaDasBarras(barras('104', 0, 0, '1'.repeat(25))), HOJE);
  assert.equal(r.semVencimento, true); assert.equal(r.vencimento, ''); assert.equal(r.valorAberto, true); assert.equal(r.valor, 0);
});
test('erros de digitação são pegos', () => {
  const l = C.linhaDasBarras(barras('001', 1693, 100, '1234567890123456789012345'));
  const troca = (s, i) => s.slice(0, i) + ((+s[i] + 1) % 10) + s.slice(i + 1);
  assert.throws(() => C.interpreta(troca(l, 2), HOJE), /1º bloco/);
  assert.throws(() => C.interpreta(troca(l, 12), HOJE), /2º bloco/);
  assert.throws(() => C.interpreta(troca(l, 25), HOJE), /3º bloco/);
  assert.throws(() => C.interpreta(troca(l, 40), HOJE), /verificador geral/);
  assert.throws(() => C.interpreta(l.slice(0, 46), HOJE), /46 números/);
  assert.throws(() => C.interpreta('abc', HOJE), /letras/);
});

test('convênio: exemplos públicos (telecom e energia, módulo 10)', () => {
  const a = C.interpreta('846700000017435900240209024050002435842210108119', HOJE);
  assert.equal(a.tipo, 'convenio'); assert.equal(a.segmento, 'Telecomunicações'); assert.equal(a.valor, 14359); assert.equal(a.vencimento, '');
  const b = C.interpreta('83620000000-5 66780048100-0 18097565731-3 00158963608-1', HOJE);
  assert.equal(b.segmento, 'Energia elétrica e gás'); assert.equal(b.valor, 6678); assert.equal(b.sugestao, 'Conta de luz ou gás');
});
test('convênio com módulo 11, pelo código de barras e com data no campo livre', () => {
  const sem = '828' + '00000018740' + '0123' + '20270110' + '12345678901234567', l = convenio(sem);
  const r = C.interpreta(l, HOJE);
  assert.equal(r.segmento, 'Saneamento'); assert.equal(r.valor, 18740); assert.equal(r.vencimentoProvavel, '2027-01-10'); assert.equal(r.empresa, '0123');
  const barras44 = [0, 1, 2, 3].map(k => l.slice(k * 12, k * 12 + 11)).join('');
  assert.equal(C.interpreta(barras44, HOJE).valor, 18740);
  assert.throws(() => C.interpreta(l.slice(0, 20) + ((+l[20] + 1) % 10) + l.slice(21), HOJE), /2º bloco/);
});
test('convênio com valor de referência (identificador 7) fica a preencher', () => {
  const r = C.interpreta(convenio('857' + '00000000000' + '12345678' + '0'.repeat(21)), HOJE);
  assert.equal(r.segmento, 'Órgão do governo'); assert.equal(r.valorAberto, true); assert.equal(r.valorReferencia, true);
});
test('convênio segmento 6 traz a raiz do CNPJ', () => {
  const r = C.interpreta(convenio('866' + '00000005000' + '12345678' + '9'.repeat(21)), HOJE);
  assert.equal(r.cnpjRaiz, '12345678'); assert.equal(r.valor, 5000); assert.equal(r.vencimentoProvavel, '');
});

test('Pix: exemplo do manual do Banco Central (CRC 1D3D)', () => {
  const p = '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D';
  assert.equal(C.crc16(p.slice(0, -4)), '1D3D');
  const r = C.interpreta(p, HOJE);
  assert.equal(r.tipo, 'pix'); assert.equal(r.recebedor, 'Fulano de Tal'); assert.equal(r.cidade, 'BRASILIA'); assert.equal(r.chave, '123e4567-e12b-12d1-a456-426655440000');
  assert.equal(r.tipoChave, 'Chave aleatória'); assert.equal(r.dinamico, false); assert.equal(r.valorAberto, true); assert.equal(r.sugestao, 'Pix para Fulano de Tal');
  assert.equal(C.interpreta(p.slice(0, -4) + '1d3d', HOJE).recebedor, 'Fulano de Tal'); // CRC em minúsculas também vale
  assert.throws(() => C.interpreta(p.replace('Fulano', 'Fulana'), HOJE), /não confere/);
  assert.throws(() => C.interpreta(p.slice(0, -6), HOJE), /incompleto/);
});
test('Pix com valor, montado pelo módulo Dividir', () => {
  const p = payloadPix({ chave: 'ana@exemplo.com', nome: 'Ana Souza', cidade: 'Recife', valor: 12550 });
  const r = C.lerPix(p);
  assert.equal(r.valor, 12550); assert.equal(r.tipoChave, 'E-mail'); assert.equal(r.recebedor, 'Ana Souza');
});
test('Pix dinâmico: URL no campo 26, sem abrir nada', () => {
  const url = 'pix.exemplo.com.br/qr/v2/abc123def456', conta = '0014br.gov.bcb.pix' + '25' + String(url.length).padStart(2, '0') + url;
  const sem = '000201' + '010212' + '26' + String(conta.length).padStart(2, '0') + conta + '52040000530398654041.005802BR5912LOJA EXEMPLO6009SAO PAULO62070503***6304';
  const r = C.lerPix(sem + C.crc16(sem));
  assert.equal(r.dinamico, true); assert.equal(r.host, 'pix.exemplo.com.br'); assert.equal(r.usoUnico, true); assert.equal(r.valor, 100); assert.equal(r.chave, '');
});
test('normaliza não guarda nada', () => { assert.deepEqual(C.normaliza({ bills: [1] }), {}); });
