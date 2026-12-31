import test from 'node:test'; import assert from 'node:assert/strict';
import { createHash, createCipheriv, randomBytes } from 'node:crypto';
import * as PDF from '../js/pdf.js'; import * as P from '../js/parsers.js';
import { geraPDF, faturaExemplo } from './gerador-pdf.js';
const hex = b => Buffer.from(b).toString('hex'), txt = s => new TextEncoder().encode(s), lat = s => Uint8Array.from(s, c => c.charCodeAt(0));

test('MD5: vetores da RFC 1321 e conferência com o node:crypto', () => {
  assert.equal(hex(PDF.md5(txt(''))), 'd41d8cd98f00b204e9800998ecf8427e');
  assert.equal(hex(PDF.md5(txt('abc'))), '900150983cd24fb0d6963f7d28e17f72');
  assert.equal(hex(PDF.md5(txt('12345678901234567890123456789012345678901234567890123456789012345678901234567890'))), '57edf4a22be3c955ac49da2e2107b67a');
  for (const n of [55, 56, 63, 64, 65, 1000]) { const b = randomBytes(n); assert.equal(hex(PDF.md5(new Uint8Array(b))), createHash('md5').update(b).digest('hex'), `tamanho ${n}`); }
});
test('RC4: vetores conhecidos e ida e volta', () => {
  assert.equal(hex(PDF.rc4(txt('Key'), txt('Plaintext'))), 'bbf316e8d940af0ad3');
  assert.equal(hex(PDF.rc4(txt('Wiki'), txt('pedia'))), '1021bf0420');
  assert.equal(hex(PDF.rc4(txt('Secret'), txt('Attack at dawn'))), '45a01f645fc35b383552544b9bf5');
  const k = new Uint8Array(randomBytes(16)), d = new Uint8Array(randomBytes(300)); assert.deepEqual(PDF.rc4(k, PDF.rc4(k, d)), d);
});
test('AES do PDF: decifra com IV na frente, com e sem preenchimento válido', async () => {
  const k = randomBytes(16), iv = randomBytes(16), msg = Buffer.from('BT /F1 9 Tf (Teste) Tj ET');
  const c = createCipheriv('aes-128-cbc', k, iv), cif = Buffer.concat([iv, c.update(msg), c.final()]);
  assert.equal(Buffer.from(await PDF.aesPDF(new Uint8Array(k), new Uint8Array(cif))).toString(), msg.toString());
  const k2 = randomBytes(32), c2 = createCipheriv('aes-256-cbc', k2, iv); c2.setAutoPadding(false); const sem = Buffer.concat([iv, c2.update(Buffer.alloc(32, 65)), c2.final()]);
  assert.deepEqual([...await PDF.aesPDF(new Uint8Array(k2), new Uint8Array(sem))], Array(32).fill(65), 'sem preenchimento: devolve o bloco inteiro');
  assert.equal((await PDF.aesPDF(new Uint8Array(k), new Uint8Array(8))).length, 0);
});
test('ToUnicode: bfchar, bfrange com destino e com lista, códigos de 2 bytes', () => {
  const cm = lat('/CIDInit /ProcSet findresource begin 12 dict begin begincmap\n1 begincodespacerange <0000> <FFFF> endcodespacerange\n2 beginbfchar <0003> <0041> <0004> <00E7>\nendbfchar\n2 beginbfrange <0010> <0012> <0061> <0020> <0021> [<00E3> <20AC>]\nendbfrange endcmap');
  const { mapa, tams } = PDF.lerToUnicode(cm);
  assert.deepEqual(tams, [2]); assert.equal(mapa.get(3), 'A'); assert.equal(mapa.get(4), 'ç');
  assert.equal([0x10, 0x11, 0x12].map(c => mapa.get(c)).join(''), 'abc'); assert.equal(mapa.get(0x20) + mapa.get(0x21), 'ã€');
  assert.equal(PDF.glifo('ccedilla'), 'ç'); assert.equal(PDF.glifo('Atilde'), 'Ã'); assert.equal(PDF.glifo('uni00E9'), 'é'); assert.equal(PDF.glifo('zero'), '0');
});
test('linhas: junta pela altura, ordena por x, põe espaço entre colunas e tira texto duplicado', () => {
  const it = (x, y, s, w = s.length * 5) => ({ x, y, x2: x + w, s, tam: 10 });
  const l = PDF.agrupaLinhas([it(300, 500.5, '45,90'), it(40, 500, '03/12'), it(90, 499.2, 'MERCADO'), it(90, 499.2, 'MERCADO'), it(40, 480, 'Total'), it(70, 480, 'geral', 25), it(40, 700, 'Banco')]);
  assert.deepEqual(l.map(x => x.texto), ['Banco', '03/12 MERCADO 45,90', 'Total geral']);
  assert.deepEqual(PDF.agrupaLinhas([it(10, 10, 'ab', 10), it(20, 10, 'cd', 10)]).map(x => x.texto), ['abcd'], 'pedaços colados não ganham espaço');
});

const FATURA = faturaExemplo({ tj: 1, aspas: 1, form: 1 });
const linhasDe = async (o, senha) => (await PDF.lerPDF(geraPDF({ paginas: FATURA, ...o }), senha)).linhas.map(l => l.texto);
test('leitura sem senha: tabela xref, Tj, TJ, aspas, Form XObject e acentos WinAnsi', async () => {
  const l = await linhasDe({});
  assert.ok(l.includes('03/12 SUPERMERCADO BOM PREÇO 245,30') && l.includes('12/12 FARMÁCIA SÃO JOÃO 37,45'), l.join('\n'));
  assert.ok(l.includes('05/12 POSTO SHELL CENTRO 180,00') && l.includes('07/12 LOJA ROUPAS FINAS 02/05 159,90'));
  assert.ok(l.includes('20/12 MAGAZINE ELETRO 05/10 1.299,00 22/12 RESTAURANTE SABOR CASEIRO 89,70'), 'duas colunas na mesma linha');
  assert.deepEqual(await linhasDe({ comprime: false }), l);
});
test('xref em stream com preditor PNG, object stream e fonte Type0 com ToUnicode', async () => {
  const base = await linhasDe({});
  assert.deepEqual(await linhasDe({ xrefStream: true, objStm: true }), base);
  assert.deepEqual(await linhasDe({ fonte: 'tounicode' }), base);
  assert.deepEqual(await linhasDe({ fonte: 'tounicode', xrefStream: true, objStm: true, cifra: 'aes-256', senha: '1' }, '1'), base);
});
test('criptografia: RC4 40 e 128, AES-128 e AES-256 (R6), senha do usuário e do dono, senha errada', async () => {
  const base = await linhasDe({});
  for (const cifra of ['rc4-40', 'rc4-128', 'aes-128', 'aes-256']) {
    const pdf = geraPDF({ paginas: FATURA, cifra, senha: '12345', dono: 'Dono-9' });
    await assert.rejects(PDF.lerPDF(pdf), e => e.codigo === 'senha', `${cifra}: sem senha pede senha`);
    await assert.rejects(PDF.lerPDF(pdf, '1234'), e => e.codigo === 'senha-errada' && /senha não abriu/.test(e.message), `${cifra}: senha errada`);
    const r = await PDF.lerPDF(pdf, '12345'); assert.equal(r.cifrado, true); assert.deepEqual(r.linhas.map(x => x.texto), base, cifra);
    assert.deepEqual((await PDF.lerPDF(pdf, 'Dono-9')).linhas.map(x => x.texto), base, `${cifra}: senha do dono também abre`);
  }
  for (const cifra of ['rc4-128', 'aes-256']) { // senha de usuário vazia: abre sem perguntar
    const r = await PDF.lerPDF(geraPDF({ paginas: FATURA, cifra, senha: '' })); assert.equal(r.cifrado, true); assert.deepEqual(r.linhas.map(x => x.texto), base);
  }
});
test('honestidade: PDF sem texto pede OCR; arquivo danificado e não PDF dão erro claro', async () => {
  await assert.rejects(PDF.lerPDF(geraPDF({ paginas: [[]] })), e => e.codigo === 'sem-texto' && /OCR/.test(e.message));
  await assert.rejects(PDF.lerPDF(txt('%PDF-1.4 lixo')), e => e.codigo === 'ilegivel');
  await assert.rejects(PDF.lerPDF(txt('oi')), /não é um PDF/);
  const pdf = geraPDF({ paginas: FATURA }), quebrado = Buffer.from(pdf), i = quebrado.lastIndexOf('startxref'); quebrado.write('startxref\n99999999\n', i, 'latin1');
  assert.ok((await PDF.lerPDF(new Uint8Array(quebrado))).linhas.length > 10, 'xref errada: reconstrói varrendo o arquivo');
});

/* ---------- Analisador de fatura e extrato ---------- */
test('fatura fictícia do Banco Exemplo: 12 lançamentos, ano pela data de vencimento, estorno, IOF, anuidade e parcelas', async () => {
  const [r] = await P.readFile('fatura.pdf', geraPDF({ paginas: FATURA, cifra: 'aes-256', senha: '123' }), { senha: '123' });
  assert.equal(r.kind, 'extrato'); assert.equal(r.format, 'PDF'); assert.equal(r.type, 'cartao'); assert.equal(r.account, 'Cartão de crédito final 1234');
  assert.equal(r.tx.length, 12);
  const por = d => r.tx.find(t => t.desc.startsWith(d));
  assert.deepEqual([por('SUPERMERCADO').date, por('SUPERMERCADO').amount], ['2025-12-03', -24530]);
  assert.deepEqual([por('UBER').date, por('UBER').amount], ['2026-01-02', -2345], 'janeiro fica no ano do vencimento');
  assert.equal(por('ESTORNO').amount, 15990); assert.equal(por('IOF').amount, -420); assert.equal(por('ANUIDADE').amount, -3990);
  assert.equal(por('MAGAZINE').desc, 'MAGAZINE ELETRO 05/10'); assert.equal(por('MAGAZINE').amount, -129900);
  assert.equal(por('RESTAURANTE').amount, -8970, 'segunda coluna da mesma linha');
  assert.equal(r.pdf.total, 209490); assert.equal(r.pdf.soma, 209490);
  assert.deepEqual(r.pdf.ignorados.map(i => i.motivo).sort(), ['pagamento', 'resumo', 'resumo', 'saldo', 'total', 'total', 'total']);
  assert.ok(r.tx.every(t => Object.keys(t).join() === 'date,amount,desc,fitid'), 'mesmo formato da importação de CSV/OFX');
  await assert.rejects(P.readFile('fatura.pdf', geraPDF({ paginas: FATURA, cifra: 'rc4-128', senha: '9' })), e => e.codigo === 'senha');
  await assert.rejects(P.readFile('vazio.pdf', geraPDF({ paginas: [[{ x: 40, y: 800, texto: 'Comprovante de residência' }]] })), e => e.codigo === 'sem-lancamentos' && /OFX ou CSV/.test(e.message));
  await assert.rejects(P.readFile('x.pdf', txt('%PDF-1.7')), /PDF/);
});
test('formato Nubank: "12 OUT", R$ separado, estorno com sinal de menos, pagamento ignorado, IOF e parcela', () => {
  const r = P.parsePDFTexto(['Nubank', 'Esta é a sua fatura de novembro', 'Data de vencimento: 15 NOV 2025', 'TRANSAÇÕES DE 06 OUT A 06 NOV', '12 OUT •••• 4321 Uber *Trip R$ 23,45', '14 OUT •••• 4321 Amazon - Parcela 2/3 R$ 120,00', '15 OUT IOF de "Amazon" R$ 4,20', '20 OUT Estorno de "Loja X" −R$ 50,00', '01 NOV Pagamento em 01 NOV −R$ 900,00', '03 NOV Mercadolivre*Loja 89,90']);
  assert.equal(r.type, 'cartao'); assert.equal(r.account, 'Cartão Nubank');
  assert.deepEqual(r.tx.map(t => [t.date, t.desc, t.amount]), [['2025-10-12', 'Uber *Trip', -2345], ['2025-10-14', 'Amazon - Parcela 2/3', -12000], ['2025-10-15', 'IOF de "Amazon"', -420], ['2025-10-20', 'Estorno de "Loja X"', 5000], ['2025-11-03', 'Mercadolivre*Loja', -8990]]);
  assert.equal(r.pdf.ignorados[0].motivo, 'pagamento');
});
test('formatos Itaú, Bradesco, Santander, Caixa, BB e Inter', () => {
  const um = (ls, h) => P.parsePDFTexto(ls, h).tx.map(t => [t.date, t.desc, t.amount]);
  // Itaú: duas colunas; internacional com US$ antes do R$
  assert.deepEqual(um(['Itaucard', 'Fatura - Vencimento 05/02/2026', '10/01 PADARIA REAL 12,50 11/01 DROGARIA 02/03 33,10', 'DATA ESTABELECIMENTO US$ R$', '12/01 STEAM GAMES 10,00 55,30', 'Total dos lançamentos atuais 100,90']),
    [['2026-01-10', 'PADARIA REAL', -1250], ['2026-01-11', 'DROGARIA 02/03', -3310], ['2026-01-12', 'STEAM GAMES', -5530]]);
  // Bradesco: crédito com o sinal depois do número
  assert.deepEqual(um(['Bradesco Cartões - Fatura', 'Vencimento 20/12/2025', '25/11 PAGTO. POR DEB EM C/C 1.500,00-', '28/11 POSTO IPIRANGA 150,00', '30/11 CRED ESTORNO COMPRA 20,00-']),
    [['2025-11-28', 'POSTO IPIRANGA', -15000], ['2025-11-30', 'CRED ESTORNO COMPRA', 2000]]);
  // Santander e BB: R$ antes do US$
  assert.deepEqual(um(['Santander - Fatura do cartão', 'Vencimento: 10/03/2026', 'Data Descrição Valor R$ Valor US$', '15/02 SPOTIFY 21,90 0,00', '18/02 ANUIDADE 03/12 30,00 0,00']),
    [['2026-02-15', 'SPOTIFY', -2190], ['2026-02-18', 'ANUIDADE 03/12', -3000]]);
  // Caixa: D e C depois do valor
  assert.deepEqual(um(['CAIXA - Fatura', 'Vencimento 15/01/2026', '02/01 SUPERMERCADO 80,00D', '03/01 ESTORNO 10,00C', '05/01 IOF 1,20 D']),
    [['2026-01-02', 'SUPERMERCADO', -8000], ['2026-01-03', 'ESTORNO', 1000], ['2026-01-05', 'IOF', -120]]);
  // Inter: "05 de dez. 2025" e sinal antes do R$
  assert.deepEqual(um(['Banco Inter', 'Fatura do cartão', 'Vencimento 10/01/2026', '05 de dez. 2025 AMAZON - R$ 50,00', '06 de dez. 2025 ESTORNO AMAZON + R$ 50,00', '07 de dez. 2025 RESTAURANTE - R$ 32,00']),
    [['2025-12-05', 'AMAZON', -5000], ['2025-12-06', 'ESTORNO AMAZON', 5000], ['2025-12-07', 'RESTAURANTE', -3200]]);
});
test('extrato de conta: sinal, saldo na coluna da direita, saldo ignorado e data só na primeira linha do dia', () => {
  const r = P.parsePDFTexto(['Extrato de conta corrente', 'Período: 01/12/2025 a 31/12/2025', '01/12 SALDO ANTERIOR 1.000,00', '02/12 PIX ENVIADO FULANO -50,00 950,00', 'TARIFA PACOTE -20,00 930,00', '03/12 SALARIO EMPRESA 3.000,00 3.930,00', '04/12/2025 PAGTO CONTA LUZ -150,00 3.780,00', '31/12 SALDO DO DIA 3.780,00']);
  assert.equal(r.type, 'conta');
  assert.deepEqual(r.tx.map(t => [t.date, t.desc, t.amount]), [['2025-12-02', 'PIX ENVIADO FULANO', -5000], ['2025-12-02', 'TARIFA PACOTE', -2000], ['2025-12-03', 'SALARIO EMPRESA', 300000], ['2025-12-04', 'PAGTO CONTA LUZ', -15000]]);
  assert.equal(r.pdf.ignorados.filter(i => i.motivo === 'saldo').length, 2);
  const s = P.parsePDFTexto(['Extrato', '05/12/2025 DEPOSITO 100,00', '06/12/2025 COMPRA DEBITO 30,00']);
  assert.deepEqual(s.tx.map(t => t.amount), [10000, -3000]); assert.equal(s.pdf.semSinal, true);
});
test('datas e ano: virada dezembro/janeiro, datas inválidas e sem referência usa hoje', () => {
  assert.deepEqual(P.dataPDF(['05/12'], 0), { d: 5, m: 12, y: 0, n: 1 }); assert.deepEqual(P.dataPDF(['05', 'de', 'janeiro', 'de', '2026', 'x'], 0), { d: 5, m: 1, y: 2026, n: 5 });
  assert.equal(P.dataPDF(['32/12'], 0), null); assert.equal(P.dataPDF(['05/13'], 0), null); assert.equal(P.dataPDF(['12', 'LOJA'], 0), null);
  const r = P.parsePDFTexto(['Fatura', 'vencimento 05/01/2026', '30/12 LOJA A 10,00', '31/02 INVALIDA 5,00', '02/01 LOJA B 20,00']);
  assert.deepEqual(r.tx.map(t => t.date), ['2025-12-30', '2026-01-02']);
  assert.deepEqual(P.parsePDFTexto(['Fatura vencimento', '28/12 LOJA 10,00'], '2026-01-03').tx[0].date, '2025-12-28');
});
test('juros e encargos com data entram na fatura; o quadro-resumo sem data continua fora', () => {
  const r = P.parsePDFTexto(['Banco Exemplo', 'Fatura do cartão', 'Vencimento 20/12/2026', 'Pagamento mínimo 150,00', 'Encargos financeiros 57,30', 'Juros do rotativo 14,90',
    '10/11 MERCADO CENTRAL 100,00', '15/11 JUROS DO ROTATIVO 45,30', '16/11 ENCARGOS FINANCEIROS 12,00', '17/11 PARCELAMENTO DE FATURA 02/06 210,00', '18/11 LIMITE DISPONIVEL 3.000,00']);
  assert.deepEqual(r.tx.map(t => [t.date, t.desc, t.amount]), [['2026-11-10', 'MERCADO CENTRAL', -10000], ['2026-11-15', 'JUROS DO ROTATIVO', -4530], ['2026-11-16', 'ENCARGOS FINANCEIROS', -1200], ['2026-11-17', 'PARCELAMENTO DE FATURA 02/06', -21000]]);
  assert.deepEqual(r.pdf.ignorados.map(i => i.motivo), ['resumo', 'resumo', 'resumo', 'resumo'], 'mínimo, encargos e juros sem data, e o limite com data, ficam fora');
});
