import test from 'node:test'; import assert from 'node:assert/strict';
import * as C from '../js/dividir-calc.js';

const pessoas = (...rs) => rs.map((r, i) => ({ id: 'p' + i, name: 'Pessoa ' + i, income: r, pix: '', pixType: '' }));
const estado = (sp, tx = []) => ({ tx, split: C.normaliza({ split: sp, tx }).split });

test('normaliza: estado vazio, lixo e limites', () => {
  const v = C.normaliza({}).split;
  assert.deepEqual(v.people, []); assert.equal(v.rule, 'igual'); assert.deepEqual(v.extras, []);
  const lixo = C.normaliza({ split: { people: Array.from({ length: 15 }, (_, i) => ({ id: 'x' + i, name: 'N' + i, income: -5, pix: 'a'.repeat(200), pixType: 'bobo' })), rule: 'xx', fixed: { x0: 20000, x1: 5000, zz: 10 }, extras: [{ date: '2026-12-01', desc: 'Aluguel', amount: 100, payer: 'ninguém' }, { date: 'ontem', desc: 'x', amount: 1 }], settlements: [{ date: '2026-12-02', from: 'x0', to: 'x0', amount: 5 }, { date: '2026-12-02', from: 'x0', to: 'x1', amount: 5 }], closed: [{ ym: '2026-11' }, { ym: '2026-11' }, { ym: 'nov' }] } }).split;
  assert.equal(lixo.people.length, C.MAX_PESSOAS); assert.equal(lixo.people[0].income, 0); assert.equal(lixo.people[0].pix.length, 77); assert.equal(lixo.people[0].pixType, '');
  assert.equal(lixo.rule, 'igual'); assert.deepEqual(lixo.fixed, { x1: 5000 });
  assert.equal(lixo.extras.length, 1); assert.equal(lixo.extras[0].payer, '');
  assert.equal(lixo.settlements.length, 1); assert.equal(lixo.settlements[0].ym, '2026-12'); assert.deepEqual(lixo.closed.map(c => c.ym), ['2026-11']);
  // Referências a lançamentos que não existem mais caem fora.
  const r = C.normaliza({ tx: [{ id: 't1' }], split: { people: pessoas(0, 0), excluded: ['t1', 't9'], payer: { t1: 'p1', t9: 'p1', t2: 'pz' } } }).split;
  assert.deepEqual(r.excluded, ['t1']); assert.deepEqual(r.payer, { t1: 'p1' });
});

test('reparte não perde centavo', () => {
  assert.deepEqual(C.reparte(100, [1, 1, 1]), [34, 33, 33]);
  assert.deepEqual(C.reparte(1001, [1, 3]), [250, 751]);
  assert.deepEqual(C.reparte(500, [0, 0]), [250, 250]);
  for (let t = 0; t < 300; t += 7) assert.equal(C.reparte(t, [3, 5, 7]).reduce((a, b) => a + b, 0), t);
});

test('divisão proporcional à renda: R$ 2.000 e R$ 6.000 dão 25% e 75%', () => {
  const sp = C.normaliza({ split: { people: pessoas(200000, 600000), rule: 'renda' } }).split;
  assert.deepEqual(C.percentuais(sp), [25, 75]);
  assert.deepEqual(C.partesDe({ amount: 100000, mode: 'regra' }, sp), [25000, 75000]);
  const semRenda = C.normaliza({ split: { people: pessoas(0, 0), rule: 'renda' } }).split;
  assert.deepEqual(C.percentuais(semRenda), [50, 50]); assert.match(C.pesosRegra(semRenda).avisos[0], /partes iguais/);
  const fixo = C.normaliza({ split: { people: pessoas(0, 0), rule: 'fixo', fixed: { p0: 4000, p1: 6000 } } }).split;
  assert.deepEqual(C.partesDe({ amount: 50000, mode: 'regra' }, fixo), [20000, 30000]);
});

test('república: pro-rata por dias de uso', () => {
  const sp = C.normaliza({ split: { people: pessoas(0, 0, 0) } }).split;
  // Aluguel de R$ 3.000: duas pessoas o mês todo (30 dias) e uma que entrou no dia 16 (15 dias).
  assert.deepEqual(C.partesDe({ amount: 300000, mode: 'dias', parts: { p0: 30, p1: 30, p2: 15 } }, sp), [120000, 120000, 60000]);
  assert.equal(C.diasNoMes('2026-02'), 28); assert.equal(C.diasNoMes('2028-02'), 29); assert.equal(C.mesAnterior('2026-01'), '2025-12'); assert.equal(C.mesSeguinte('2026-12'), '2027-01');
});

test('simplificação de dívidas com o menor número de transferências', () => {
  assert.deepEqual(C.simplifica([{ id: 'a', saldo: 10000 }, { id: 'b', saldo: -3000 }, { id: 'c', saldo: -7000 }]), [{ de: 'c', para: 'a', valor: 7000 }, { de: 'b', para: 'a', valor: 3000 }]);
  const t = C.simplifica([{ id: 'a', saldo: 5000 }, { id: 'b', saldo: 5000 }, { id: 'c', saldo: -5000 }, { id: 'd', saldo: -5000 }]);
  assert.equal(t.length, 2);
  assert.deepEqual(C.simplifica([{ id: 'a', saldo: 0 }]), []);
});

test('saldo do mês: gastos do extrato, avulsas, quem pagou, acertos e mês fechado', () => {
  const tx = [
    { id: 't1', date: '2026-11-03', desc: 'Mercado', amount: -40000, cat: 'alimentacao', account: 'Cartão A' },
    { id: 't2', date: '2026-11-05', desc: 'Luz', amount: -20000, cat: 'moradia', account: 'Conta B' },
    { id: 't3', date: '2026-11-06', desc: 'Salário', amount: 500000, cat: '_receita', account: 'Conta B' },
    { id: 't4', date: '2026-11-07', desc: 'Pagamento fatura', amount: -40000, cat: '_transf', account: 'Conta B' },
    { id: 't5', date: '2026-11-08', desc: 'Presente', amount: -9000, cat: 'lazer', account: 'Conta B' },
  ];
  const s = estado({ people: pessoas(0, 0), accountPayer: { 'Conta B': 'p1' }, excluded: ['t5'], extras: [{ id: 'e1', date: '2026-11-10', desc: 'Gás', amount: 10000, payer: 'p0', mode: 'valores', parts: { p0: 2000, p1: 8000 } }] }, tx);
  let r = C.calcula(s, '2026-11');
  assert.equal(r.total, 70000); assert.deepEqual(r.pago, [50000, 20000]); assert.deepEqual(r.deve, [32000, 38000]); assert.deepEqual(r.saldo, [18000, -18000]);
  assert.deepEqual(r.transf, [{ de: 'p1', para: 'p0', valor: 18000 }]);
  // Filtro de centros: só moradia.
  assert.equal(C.calcula({ ...s, split: { ...s.split, centers: ['moradia'] } }, '2026-11').total, 30000);
  // Acerto parcial e mês fechado levando o saldo para o próximo.
  s.split.settlements.push({ id: 'a1', date: '2026-11-30', ym: '2026-11', from: 'p1', to: 'p0', amount: 8000 });
  r = C.calcula(s, '2026-11'); assert.deepEqual(r.saldo, [10000, -10000]);
  assert.deepEqual(C.calcula(s, '2026-12').saldo, [0, 0]);
  s.split.closed.push({ ym: '2026-11', at: '2026-12-01' });
  assert.deepEqual(C.calcula(s, '2026-12').anterior, [10000, -10000]); assert.deepEqual(C.calcula(s, '2026-12').transf, [{ de: 'p1', para: 'p0', valor: 10000 }]);
});

test('mês fechado guarda a regra e os pesos: trocar a regra depois não muda o que já passou', () => {
  const tx = [{ id: 'n1', date: '2026-11-05', desc: 'Mercado', amount: -100000, cat: 'casa', account: 'A' }, { id: 'd1', date: '2026-12-05', desc: 'Mercado', amount: -100000, cat: 'casa', account: 'A' }];
  const s = estado({ people: pessoas(200000, 600000), rule: 'igual', accountPayer: { A: 'p0' } }, tx);
  // Fecha novembro com meio a meio.
  s.split.closed = [{ ym: '2026-11', at: '2026-12-01', ...C.fotoRegra(s.split) }];
  assert.deepEqual(s.split.closed[0].pesos, { p0: 1, p1: 1 });
  assert.deepEqual(C.calcula(s, '2026-11').saldo, [50000, -50000]);
  // Troca para proporcional à renda: novembro continua meio a meio; dezembro (aberto) usa a regra nova.
  s.split.rule = 'renda';
  let nov = C.calcula(s, '2026-11'); assert.deepEqual(nov.saldo, [50000, -50000]); assert.equal(nov.rule, 'igual'); assert.equal(nov.guardada, true); assert.deepEqual(nov.avisos, []);
  assert.deepEqual(C.percentuais(s.split, '2026-11'), [50, 50]); assert.deepEqual(C.percentuais(s.split, '2026-12'), [25, 75]);
  const dez = C.calcula(s, '2026-12'); assert.equal(dez.guardada, false); assert.deepEqual(dez.deve, [25000, 75000]);
  assert.deepEqual(dez.anterior, [50000, -50000]); assert.deepEqual(dez.saldo, [125000, -125000]);
  // Renda mudou e entrou uma terceira pessoa: o mês fechado não muda e quem entrou não paga o passado.
  s.split.people[1].income = 100000; s.split.people.push({ id: 'p2', name: 'Pessoa 2', income: 0, pix: '', pixType: '' });
  nov = C.calcula(s, '2026-11'); assert.deepEqual(nov.saldo, [50000, -50000, 0]);
  // Sobrevive ao normalizador (idempotente) e descarta peso de pessoa que saiu ou inválido.
  const n1 = C.normaliza(s).split; assert.deepEqual(C.normaliza({ ...s, split: n1 }).split, n1);
  assert.deepEqual(n1.closed[0], { ym: '2026-11', at: '2026-12-01', rule: 'igual', pesos: { p0: 1, p1: 1 } });
  const lixo = C.normaliza({ split: { people: pessoas(0, 0), closed: [{ ym: '2026-10', at: '2026-11-01', rule: 'xx', pesos: { p0: 1 } }, { ym: '2026-11', at: '2026-12-01', rule: 'fixo', pesos: { p0: 4000, p1: -1, zz: 5, p9: 1 } }] } }).split;
  assert.deepEqual(lixo.closed, [{ ym: '2026-10', at: '2026-11-01' }, { ym: '2026-11', at: '2026-12-01', rule: 'fixo', pesos: { p0: 4000 } }]);
});

test('mês fechado antes desta versão (sem regra) usa a regra de agora, e congelaFechados guarda a de agora', () => {
  const tx = [{ id: 'n1', date: '2026-11-05', desc: 'Mercado', amount: -100000, cat: 'casa', account: 'A' }];
  const s = estado({ people: pessoas(200000, 600000), rule: 'renda', accountPayer: { A: 'p0' }, closed: [{ ym: '2026-11', at: '2026-12-01' }] }, tx);
  assert.deepEqual(s.split.closed[0], { ym: '2026-11', at: '2026-12-01' });
  let nov = C.calcula(s, '2026-11'); assert.equal(nov.guardada, false); assert.deepEqual(nov.deve, [25000, 75000]);
  // Antes de trocar a regra, a tela congela os meses fechados sem regra.
  s.split.closed = C.congelaFechados(s.split); s.split.rule = 'igual';
  assert.deepEqual(s.split.closed[0], { ym: '2026-11', at: '2026-12-01', rule: 'renda', pesos: { p0: 200000, p1: 600000 } });
  nov = C.calcula(s, '2026-11'); assert.equal(nov.guardada, true); assert.deepEqual(nov.deve, [25000, 75000]);
  // Congelar de novo não muda o que já foi guardado.
  assert.deepEqual(C.congelaFechados(s.split), s.split.closed);
  // Pesos guardados todos zerados (pessoas saíram): volta para a regra de agora em vez de travar.
  s.split.closed = [{ ym: '2026-11', at: '2026-12-01', rule: 'renda', pesos: { p0: 0 } }];
  assert.equal(C.calcula(s, '2026-11').guardada, false);
});

test('chave Pix: tipo e formato', () => {
  assert.equal(C.tipoChave('fulano@exemplo.com'), 'email'); assert.equal(C.tipoChave('123E4567-E12B-12D1-A456-426655440000'), 'aleatoria');
  assert.equal(C.tipoChave('529.982.247-25'), 'cpf'); assert.equal(C.tipoChave('11987654321'), 'celular'); assert.equal(C.tipoChave('(11) 98765-4321'), 'celular'); assert.equal(C.tipoChave('12.345.678/0001-95'), 'cnpj');
  assert.equal(C.normalizaChave('(11) 98765-4321').chave, '+5511987654321'); assert.equal(C.normalizaChave('+55 11 98765-4321').chave, '+5511987654321');
  assert.equal(C.normalizaChave(' Fulano@Exemplo.com ').chave, 'fulano@exemplo.com'); assert.equal(C.normalizaChave('529.982.247-25').chave, '52998224725');
  assert.throws(() => C.normalizaChave('abc'), /Não reconheci/); assert.throws(() => C.normalizaChave('123', 'celular'), /DDD/);
});

test('Pix copia e cola: CRC16 e exemplo do Manual de Padrões para Iniciação do Pix (Banco Central)', () => {
  assert.equal(C.crc16('123456789'), '29B1'); // valor de conferência do CRC-16/CCITT-FALSE
  const p = C.payloadPix({ chave: '123e4567-e12b-12d1-a456-426655440000', nome: 'Fulano de Tal', cidade: 'BRASILIA' });
  assert.equal(p, '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D');
  const v = C.payloadPix({ chave: '+5511987654321', nome: 'João Conceição da Silva Araújo', cidade: 'São Paulo', valor: 12345 });
  assert.match(v, /5406123\.45/); assert.match(v, /5925Joao Conceicao da Silva A/); assert.match(v, /6009Sao Paulo/);
  assert.equal(v.slice(-4), C.crc16(v.slice(0, -4)));
});

/* ---------- QR code: vetores da norma e leitura independente ---------- */
test('QR: Reed-Solomon do exemplo HELLO WORLD 1-M e bits de formato e versão', () => {
  assert.deepEqual(C.rsResto([32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17], C.rsDivisor(10)), [196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map(k => C.bitsFormato(k).toString(2).padStart(15, '0')), ['101010000010010', '101000100100101', '101111001111100', '101101101001011', '100010111111001', '100000011001110', '100111110010111', '100101010100000']);
  assert.equal(C.bitsVersao(7), 0x07C94); assert.equal(C.bitsVersao(8), 0x085BC); assert.equal(C.bitsVersao(10), 0x0A4D3);
  assert.deepEqual(C.alinhamentos(2), [6, 18]); assert.deepEqual(C.alinhamentos(7), [6, 22, 38]); assert.deepEqual(C.alinhamentos(10), [6, 28, 50]); assert.deepEqual(C.alinhamentos(14), [6, 26, 46, 66]); assert.deepEqual(C.alinhamentos(15), [6, 26, 48, 70]);
  // Capacidade em bytes no nível M (tabela da norma ISO/IEC 18004).
  const cap = v => Math.floor((C.palavrasDados(v) * 8 - 4 - (v < 10 ? 8 : 16)) / 8);
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15].map(cap), [14, 26, 42, 62, 84, 106, 122, 152, 180, 213, 412]);
});

// Leitor escrito à parte, direto da norma: acha as áreas fixas, lê o formato, tira a máscara, separa os blocos, confere a correção de erro e lê os bytes.
const AL = { 1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50], 11: [6, 30, 54], 12: [6, 32, 58], 13: [6, 34, 62], 14: [6, 26, 46, 66], 15: [6, 26, 48, 70] };
const BL = { 1: [10, [[1, 16]]], 2: [16, [[1, 28]]], 3: [26, [[1, 44]]], 4: [18, [[2, 32]]], 5: [24, [[2, 43]]], 6: [16, [[4, 27]]], 7: [18, [[4, 31]]], 8: [22, [[2, 38], [2, 39]]], 9: [22, [[3, 36], [2, 37]]], 10: [26, [[4, 43], [1, 44]]], 11: [30, [[1, 50], [4, 51]]], 12: [22, [[6, 36], [2, 37]]], 13: [22, [[8, 37], [1, 38]]], 14: [24, [[4, 40], [5, 41]]], 15: [24, [[5, 41], [5, 42]]] };
const EXP = [], LOG = []; { let x = 1; for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11D; } }
const gm = (a, b) => a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0;
function ler(m) {
  const n = m.length, v = (n - 17) / 4, al = AL[v];
  const fixo = (x, y) => (x < 9 && y < 9) || (x >= n - 8 && y < 9) || (x < 9 && y >= n - 8) || x === 6 || y === 6 || (v >= 7 && ((x >= n - 11 && x < n - 8 && y < 6) || (y >= n - 11 && y < n - 8 && x < 6)))
    || al.some(a => al.some(b => !((a === 6 && b === 6) || (a === 6 && b === al.at(-1)) || (a === al.at(-1) && b === 6)) && Math.abs(x - a) <= 2 && Math.abs(y - b) <= 2));
  let f = 0; const pos = [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]];
  pos.forEach(([x, y], i) => { if (m[y][x]) f |= 1 << i; });
  let f2 = 0; for (let i = 0; i < 8; i++) if (m[8][n - 1 - i]) f2 |= 1 << i; for (let i = 8; i < 15; i++) if (m[n - 15 + i][8]) f2 |= 1 << i;
  assert.equal(f, f2, 'as duas cópias do formato batem'); assert.ok(m[n - 8][8], 'módulo escuro fixo');
  const dados = (f ^ 0x5412) >> 10; assert.equal(dados >> 3, 0, 'nível de correção M'); const mask = dados & 7;
  const inv = [(x, y) => (y + x) % 2 === 0, (x, y) => y % 2 === 0, (x, y) => x % 3 === 0, (x, y) => (y + x) % 3 === 0, (x, y) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0, (x, y) => (y * x) % 2 + (y * x) % 3 === 0, (x, y) => ((y * x) % 2 + (y * x) % 3) % 2 === 0, (x, y) => ((y + x) % 2 + (y * x) % 3) % 2 === 0][mask];
  const bits = [];
  for (let c = n - 1, sobe = true; c > 0; c -= 2, sobe = !sobe) { if (c === 6) c--; for (let k = 0; k < n; k++) { const y = sobe ? n - 1 - k : k; for (const x of [c, c - 1]) if (!fixo(x, y)) bits.push(m[y][x] !== inv(x, y) ? 1 : 0); } }
  const cw = []; for (let i = 0; i + 8 <= bits.length; i += 8) cw.push(bits.slice(i, i + 8).reduce((a, b) => a * 2 + b, 0));
  const [ec, grupos] = BL[v], tam = grupos.flatMap(([q, d]) => Array(q).fill(d)), nb = tam.length, max = Math.max(...tam), blocos = tam.map(() => []); let k = 0;
  for (let i = 0; i < max; i++) for (let j = 0; j < nb; j++) if (i < tam[j]) blocos[j].push(cw[k++]);
  for (let i = 0; i < ec; i++) for (let j = 0; j < nb; j++) blocos[j].push(cw[k++]);
  for (const b of blocos) for (let i = 0; i < ec; i++) { let s = 0; for (const c of b) s = gm(s, EXP[i]) ^ c; assert.equal(s, 0, 'síndrome de Reed-Solomon zerada'); }
  const d = blocos.flatMap((b, j) => b.slice(0, tam[j])), db = d.flatMap(x => Array.from({ length: 8 }, (_, i) => (x >> (7 - i)) & 1)), rd = (p, l) => db.slice(p, p + l).reduce((a, b) => a * 2 + b, 0);
  assert.equal(rd(0, 4), 4, 'modo byte'); const lc = v < 10 ? 8 : 16, len = rd(4, lc);
  return { v, mask, texto: new TextDecoder().decode(new Uint8Array(Array.from({ length: len }, (_, i) => rd(4 + lc + i * 8, 8)))) };
}

test('QR: o leitor independente lê de volta o texto em todas as versões e máscaras', () => {
  const pix = C.payloadPix({ chave: 'fulano.de.tal.com.um.email.bem.comprido.para.testar@exemplo-de-dominio.com.br', nome: 'Maria Aparecida dos Santos', cidade: 'Belo Horizonte', valor: 123456789 });
  const textos = ['Gaveta', 'https://minhagaveta.github.io/', C.payloadPix({ chave: '+5511987654321', nome: 'Ana', valor: 5000 }), pix, ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map(v => 'x'.repeat(Math.floor((C.palavrasDados(v) * 8 - 20) / 8)))];
  const vistas = new Set();
  for (const t of textos) for (const mask of [undefined, 0, 1, 2, 3, 4, 5, 6, 7]) {
    const q = C.qrcode(t, mask), r = ler(q.m); vistas.add(q.versao);
    assert.equal(r.texto, t); assert.equal(r.v, q.versao); assert.equal(r.mask, q.mascara);
  }
  assert.equal(vistas.size, 15); assert.ok(C.qrcode(pix).versao <= 10, 'o maior Pix cabe na versão 10');
  assert.throws(() => C.qrcode('x'.repeat(500)), /grande/);
});

/* ---------- Acordo do casal ---------- */
test('acordo: estado antigo ganha os padrões, normaliza é idempotente e limpa ids removidos', () => {
  const v = C.normaliza({ split: { people: pessoas(0, 0) } }).split;
  assert.deepEqual(v.acordo, C.acordoVazio());
  const sujo = { modelo: 'renda', teto: 50000, diaConversa: 40, aceito: { p0: '2027-01-05', px: '2027-01-05', p1: 'ontem' }, livre: { p0: 100, px: 5 }, metas: ['a', 'b', 'c', 'd'],
    conversas: Array.from({ length: 30 }, (_, i) => ({ ym: `20${25 + Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, '0')}`, at: '2027-01-01', notas: 'x'.repeat(900), combinados: [{ id: 'k', txt: 'y'.repeat(300), quem: 'px' }, { id: 'k', txt: 'dup' }] })) };
  const a = C.normaliza({ split: { people: pessoas(0, 0), acordo: sujo } }).split.acordo;
  assert.equal(a.diaConversa, 0); assert.deepEqual(a.aceito, { p0: '2027-01-05' }); assert.deepEqual(a.livre, { p0: 100 }); assert.deepEqual(a.metas, ['b', 'c', 'd']);
  assert.equal(a.conversas.length, C.MAX_CONVERSAS); assert.equal(a.conversas.at(-1).ym, '2027-06'); assert.equal(a.conversas[0].notas.length, 500);
  assert.equal(a.conversas[0].combinados.length, 1); assert.equal(a.conversas[0].combinados[0].txt.length, 120); assert.equal(a.conversas[0].combinados[0].quem, '');
  const sp = C.normaliza({ split: { people: pessoas(0, 0), acordo: sujo } }).split;
  assert.deepEqual(C.normaliza({ split: sp }).split, sp);
  // Avulsa combinada continua combinada; as outras ficam sem a marca.
  const e = C.normaliza({ split: { people: pessoas(0, 0), extras: [{ date: '2027-01-02', desc: 'Sofá', amount: 300000, combinado: true }, { date: '2027-01-02', desc: 'Mesa', amount: 1000, combinado: 'sim' }] } }).split.extras;
  assert.equal(e[0].combinado, true); assert.ok(!('combinado' in e[1]));
});

test('acordo: quanto cada um põe pelos modelos (Gottman 40/60 e partes de 1/3)', () => {
  const sp = C.normaliza({ split: { people: pessoas(400000, 600000), acordo: { orcCasa: 300000 } } }).split;
  assert.deepEqual(C.aportes(sp, 'renda').linhas.map(l => l.aporte), [120000, 180000]);
  assert.deepEqual(C.aportes(sp, 'igual').linhas.map(l => l.aporte), [150000, 150000]);
  const cj = C.aportes(sp, 'conjunta'); assert.deepEqual(cj.linhas.map(l => [l.aporte, l.livre]), [[120000, 280000], [180000, 420000]]); assert.deepEqual(cj.erros, []);
  // Exemplo da ficha: R$ 2.000 e R$ 6.000 numa casa de R$ 3.000 = R$ 750 e R$ 2.250, 37,5% de cada renda.
  const r = C.aportes(C.normaliza({ split: { people: pessoas(200000, 600000), acordo: { orcCasa: 300000 } } }).split, 'renda');
  assert.deepEqual(r.linhas.map(l => [l.aporte, l.pct]), [[75000, 37.5], [225000, 37.5]]);
  const tres = C.normaliza({ split: { people: pessoas(100000, 100000, 100000), acordo: { orcCasa: 100 } } }).split;
  assert.equal(C.aportes(tres, 'igual').linhas.reduce((a, l) => a + l.aporte, 0), 100);
  // Tudo junto: aporte = renda − dinheiro pessoal; a casa é a soma.
  const tj = C.aportes(C.normaliza({ split: { people: pessoas(400000, 600000), acordo: { livre: { p0: 50000, p1: 80000 } } } }).split, 'tudo');
  assert.deepEqual(tj.linhas.map(l => l.aporte), [350000, 520000]); assert.equal(tj.casa, 870000);
  // Erros explicados: aporte > renda e dinheiro pessoal > renda.
  assert.match(C.aportes(C.normaliza({ split: { people: pessoas(100000, 0), acordo: { orcCasa: 300000 } } }).split, 'conjunta').erros[0], /passa da renda/);
  assert.match(C.aportes(C.normaliza({ split: { people: pessoas(100000, 600000), acordo: { livre: { p0: 200000 } } } }).split, 'tudo').erros[0], /dinheiro pessoal/);
  // Renda zero: ninguém fica com parte negativa; sem renda nenhuma, partes iguais com aviso.
  const z = C.aportes(C.normaliza({ split: { people: pessoas(500000, 0), acordo: { orcCasa: 200000 } } }).split, 'renda'); assert.deepEqual(z.linhas.map(l => l.aporte), [200000, 0]); assert.match(z.avisos[0], /renda zero/);
  const nada = C.aportes(C.normaliza({ split: { people: pessoas(0, 0) } }).split, 'renda'); assert.ok(nada.exemplo); assert.deepEqual(nada.linhas.map(l => l.aporte), [150000, 150000]); assert.match(nada.avisos[0], /partes iguais/);
});

test('acordo: fechar janeiro e mudar a regra em fevereiro não muda o saldo de janeiro', () => {
  const tx = [{ id: 'j1', date: '2027-01-10', desc: 'Aluguel', amount: -300000, cat: 'moradia', account: 'A' }, { id: 'f1', date: '2027-02-10', desc: 'Aluguel', amount: -300000, cat: 'moradia', account: 'A' }];
  const s = estado({ people: pessoas(200000, 600000), rule: 'igual' }, tx), sp = s.split;
  const antes = C.calcula(s, '2027-01').saldo;
  sp.closed = [{ ym: '2027-01', at: '2027-02-01', ...C.fotoRegra(sp) }];
  const n = C.aplicaAcordo(sp, { modelo: 'renda', orcCasa: 300000, diaConversa: 5 }, '2027-02-03');
  assert.equal(sp.rule, 'renda'); assert.equal(n.desde, '2027-02-03'); assert.deepEqual(n.versoes.map(v => v.desde), ['2027-02']); assert.deepEqual(n.rendas, { p0: 200000, p1: 600000 });
  assert.deepEqual(C.calcula(s, '2027-01').saldo, antes, 'janeiro fica com a regra de quando fechou');
  assert.deepEqual(C.calcula(s, '2027-02').deve, [75000, 225000]);
  // Mês fechado sem regra guardada (versão antiga) também fica congelado.
  const s2 = estado({ people: pessoas(200000, 600000), rule: 'igual', closed: [{ ym: '2027-01', at: '2027-02-01' }] }, tx), a2 = C.calcula(s2, '2027-01').saldo;
  C.aplicaAcordo(s2.split, { modelo: 'renda' }, '2027-02-03'); assert.deepEqual(C.calcula(s2, '2027-01').saldo, a2);
  // Concordo de cada pessoa; mudar o modelo pede de novo.
  C.concordar(sp, 'p0', '2027-02-03'); assert.equal(C.todosConcordam(sp), false); C.concordar(sp, 'p1', '2027-02-04'); assert.equal(C.todosConcordam(sp), true);
  C.aplicaAcordo(sp, { diaConversa: 9 }, '2027-02-05'); assert.equal(C.todosConcordam(sp), true, 'trocar só o dia não pede novo aceite');
  C.aplicaAcordo(sp, { modelo: 'tudo', livre: { p0: 50000 } }, '2027-03-01'); assert.equal(C.todosConcordam(sp), false); assert.deepEqual(sp.centers, []); assert.equal(sp.rule, 'renda');
});

test('acordo: teto, revisão, conversa, mescla entre aparelhos e lembrete', () => {
  const tx = [{ id: 't1', date: '2027-01-03', desc: 'TV', amount: -50000, cat: 'lazer', account: 'A' }, { id: 't2', date: '2027-01-04', desc: 'Pão', amount: -1000, cat: 'alimentacao', account: 'A' }];
  const s = estado({ people: pessoas(400000, 600000), extras: [{ id: 'e1', date: '2027-01-05', desc: 'Sofá', amount: 80000, payer: 'p0' }] }, tx), sp = s.split;
  assert.deepEqual(C.acimaDoTeto(s, '2027-01'), [], 'teto 0 = desligado');
  C.aplicaAcordo(sp, { modelo: 'renda', teto: 50000 }, '2027-01-02');
  assert.deepEqual(C.acimaDoTeto(s, '2027-01').map(i => i.id), ['e1', 't1'], 'igual ao teto conta');
  C.marcaCombinado(sp, C.acimaDoTeto(s, '2027-01').find(i => i.id === 't1')); C.marcaCombinado(sp, C.acimaDoTeto(s, '2027-01').find(i => i.id === 'e1'));
  assert.deepEqual(C.acimaDoTeto(s, '2027-01'), []); assert.equal(sp.extras[0].combinado, true);
  assert.deepEqual(C.revisao(sp, '2027-03-01'), []);
  sp.people[0].income = 450000; assert.match(C.revisao(sp, '2027-03-01')[0], /mudou mais de 10%/);
  sp.people[0].income = 430000; assert.deepEqual(C.revisao(sp, '2027-03-01'), []); assert.match(C.revisao(sp, '2027-07-02')[0], /6 meses/);
  C.salvaConversa(sp, { ym: '2027-01', at: '2027-01-05', vitoria: 'Sem juros no cartão', notas: 'n'.repeat(600), combinados: [{ id: 'c1', txt: 'Trocar o plano de celular', quem: 'p1' }] });
  assert.equal(sp.acordo.conversas[0].notas.length, 500); assert.equal(C.combinadosAnteriores(sp, '2027-02').combinados[0].txt, 'Trocar o plano de celular');
  // Dois aparelhos gravaram a mesma conversa com combinados diferentes: nenhum se perde.
  const outro = JSON.parse(JSON.stringify(sp.acordo)); outro.conversas[0].combinados = [{ id: 'c1', txt: 'Trocar o plano de celular', quem: 'p1', feito: true }, { id: 'c2', txt: 'Ver o IPVA', quem: '' }]; outro.conversas[0].at = '2027-01-06';
  sp.acordo.conversas.push({ ym: '2027-02', at: '2027-02-05', vitoria: '', notas: '', ajuste: '', combinados: [{ id: 'c3', txt: 'Mercado no sábado', quem: '', feito: false }] });
  const m = C.mesclaAcordo(sp.acordo, outro);
  assert.deepEqual(m.conversas.map(c => c.ym), ['2027-01', '2027-02']); assert.deepEqual(m.conversas[0].combinados.map(k => [k.id, k.feito]), [['c1', true], ['c2', false]]);
  assert.deepEqual(m.combinadas, ['t1']);
  // Lembrete da conversa, no modo discreto sem detalhes.
  sp.acordo.diaConversa = 28;
  const l = C.lembretes(s, '2027-02-01', '2027-04-30'); assert.deepEqual(l.map(x => x.data), ['2027-02-28', '2027-03-28', '2027-04-28']); assert.ok(l.every(x => x.tipo === 'casal' && x.tela === 'dividir'));
  assert.equal(C.lembretes(s, '2027-02-01', '2027-02-28', { discreto: true })[0].texto, 'Hoje tem um combinado marcado na Gaveta.');
  assert.deepEqual(C.lembretes({ split: { acordo: {} } }, '2027-02-01', '2027-02-28'), []);
});
