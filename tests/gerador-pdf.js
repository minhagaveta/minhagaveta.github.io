// Gerador de PDF mínimo para os testes do leitor (js/pdf.js). Independente do leitor: usa node:crypto e node:zlib.
// geraPDF({ paginas: [[{ x, y, texto, tam, modo }]], cifra: 'rc4-40'|'rc4-128'|'aes-128'|'aes-256', senha, dono,
//           comprime, xrefStream, objStm, fonte: 'winansi'|'tounicode' }) → Uint8Array
import { createHash, createCipheriv, randomBytes } from 'node:crypto';
import { deflateSync } from 'node:zlib';

const PAD = Buffer.from('28bf4e5e4e758a4164004e56fffa01082e2e00b6d0683e802f0ca9fe6453697a', 'hex');
const md5 = (...b) => createHash('md5').update(Buffer.concat(b)).digest();
const sha = (alg, ...b) => createHash(alg).update(Buffer.concat(b)).digest();
function rc4(k, d) { const s = [...Array(256).keys()], o = Buffer.alloc(d.length); for (let i = 0, j = 0; i < 256; i++) { j = (j + s[i] + k[i % k.length]) & 255; [s[i], s[j]] = [s[j], s[i]]; } for (let n = 0, i = 0, j = 0; n < d.length; n++) { i = (i + 1) & 255; j = (j + s[i]) & 255; [s[i], s[j]] = [s[j], s[i]]; o[n] = d[n] ^ s[(s[i] + s[j]) & 255]; } return o; }
const aes = (bits, k, iv, d, pad = true) => { const c = createCipheriv(`aes-${bits}-${iv ? 'cbc' : 'ecb'}`, k, iv); c.setAutoPadding(pad); return Buffer.concat([c.update(d), c.final()]); };
const le32 = n => { const b = Buffer.alloc(4); b.writeInt32LE(n); return b; };
const pad32 = s => Buffer.concat([Buffer.from(s, 'latin1'), PAD]).subarray(0, 32);
function hash2B(pw, sal, ud) {
  let K = sha('sha256', pw, sal, ud), E, i = 0;
  while (i < 64 || E[E.length - 1] > i - 32) { const k1 = Buffer.concat([pw, K, ud]); E = aes(128, K.subarray(0, 16), K.subarray(16, 32), Buffer.concat(Array(64).fill(k1)), false); let s = 0; for (let j = 0; j < 16; j++) s += E[j]; K = sha(['sha256', 'sha384', 'sha512'][s % 3], E); i++; }
  return K.subarray(0, 32);
}

/** Monta o /Encrypt e devolve a função que cifra os dados de cada objeto. */
function cofre(tipo, senha, dono, id0) {
  const P = -1044;
  if (tipo === 'aes-256') {
    const key = randomBytes(32), u8 = Buffer.from(senha, 'utf8'), o8 = Buffer.from(dono, 'utf8'), vs = randomBytes(8), ks = randomBytes(8), ovs = randomBytes(8), oks = randomBytes(8);
    const U = Buffer.concat([hash2B(u8, vs, Buffer.alloc(0)), vs, ks]), UE = aes(256, hash2B(u8, ks, Buffer.alloc(0)), Buffer.alloc(16), key, false);
    const O = Buffer.concat([hash2B(o8, ovs, U), ovs, oks]), OE = aes(256, hash2B(o8, oks, U), Buffer.alloc(16), key, false);
    const Perms = aes(256, key, null, Buffer.concat([le32(P), Buffer.from([255, 255, 255, 255]), Buffer.from('Tadb'), randomBytes(4)]), false);
    return { dict: `<< /Filter /Standard /V 5 /R 6 /Length 256 /CF << /StdCF << /CFM /AESV3 /AuthEvent /DocOpen /Length 32 >> >> /StmF /StdCF /StrF /StdCF /P ${P} /O <${O.toString('hex')}> /U <${U.toString('hex')}> /OE <${OE.toString('hex')}> /UE <${UE.toString('hex')}> /Perms <${Perms.toString('hex')}> >>`, cifra: (n, d) => { const iv = randomBytes(16); return Buffer.concat([iv, aes(256, key, iv, d)]); } };
  }
  const R = tipo === 'rc4-40' ? 2 : tipo === 'rc4-128' ? 3 : 4, n = R === 2 ? 5 : 16;
  // Algoritmo 3 (O) e 2 (chave)
  let ok = md5(pad32(dono)); if (R >= 3) for (let i = 0; i < 50; i++) ok = md5(ok); ok = ok.subarray(0, n);
  let O = rc4(ok, pad32(senha)); if (R >= 3) for (let i = 1; i <= 19; i++) O = rc4(ok.map(b => b ^ i), O);
  let key = md5(pad32(senha), O, le32(P), id0); if (R >= 3) for (let i = 0; i < 50; i++) key = md5(key.subarray(0, n)); key = key.subarray(0, n);
  let U; if (R === 2) U = rc4(key, PAD); else { U = rc4(key, md5(PAD, id0)); for (let i = 1; i <= 19; i++) U = rc4(key.map(b => b ^ i), U); U = Buffer.concat([U, Buffer.alloc(16)]); }
  const ak = R === 4, ko = num => md5(key, Buffer.from([num & 255, num >> 8 & 255, num >> 16 & 255, 0, 0]), ak ? Buffer.from('sAlT') : Buffer.alloc(0)).subarray(0, Math.min(n + 5, 16));
  const enc = R === 4 ? '/V 4 /R 4 /Length 128 /CF << /StdCF << /CFM /AESV2 /AuthEvent /DocOpen /Length 16 >> >> /StmF /StdCF /StrF /StdCF' : R === 3 ? '/V 2 /R 3 /Length 128' : '/V 1 /R 2 /Length 40';
  return { dict: `<< /Filter /Standard ${enc} /P ${P} /O <${O.toString('hex')}> /U <${U.toString('hex')}> >>`, cifra: (num, d) => { if (!ak) return rc4(ko(num), d); const iv = randomBytes(16); return Buffer.concat([iv, aes(128, ko(num), iv, d)]); } };
}

const esc = b => { let s = ''; for (const c of b) s += c === 0x28 || c === 0x29 || c === 0x5c ? '\\' + String.fromCharCode(c) : c < 32 || c > 126 ? '\\' + c.toString(8).padStart(3, '0') : String.fromCharCode(c); return s; };

export function geraPDF(o = {}) {
  const { paginas = [[]], cifra, senha = '', dono = 'dono-secreto', comprime = true, xrefStream = false, objStm = false, fonte = 'winansi' } = o;
  const id0 = randomBytes(16), cf = cifra ? cofre(cifra, senha, dono, id0) : null;
  // Fonte com ToUnicode: Type0 Identity-H com códigos de 2 bytes que não são Unicode.
  const cars = [...new Set(paginas.flat().map(i => i.texto).join(''))], cod = new Map(cars.map((c, i) => [c, i + 3]));
  const codifica = t => fonte === 'tounicode' ? Buffer.from([...t].flatMap(c => [cod.get(c) >> 8, cod.get(c) & 255])) : Buffer.from(t, 'latin1');
  const objs = []; // [texto do dicionário ou objeto, dados do stream | null]
  const novo = (v, d = null) => { objs.push([v, d]); return objs.length; };
  const cat = novo(''), pags = novo('');
  let fonteRef;
  if (fonte === 'tounicode') {
    const bfchar = cars.slice(0, Math.ceil(cars.length / 2)).map(c => `<${cod.get(c).toString(16).padStart(4, '0')}> <${Buffer.from(c, 'utf16le').swap16().toString('hex')}>`), resto = cars.slice(bfchar.length);
    // o resto vai em bfrange de um código só (exercita as duas formas)
    const bfrange = resto.map(c => { const h = cod.get(c).toString(16).padStart(4, '0'); return `<${h}> <${h}> <${Buffer.from(c, 'utf16le').swap16().toString('hex')}>`; });
    const cmap = `/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n${bfchar.length} beginbfchar\n${bfchar.join('\n')}\nendbfchar\n${bfrange.length} beginbfrange\n${bfrange.join('\n')}\nendbfrange\nendcmap\nend end\n`;
    const tu = novo('<< >>', Buffer.from(cmap)), desc = novo(`<< /Type /Font /Subtype /CIDFontType2 /BaseFont /Fic /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /DW 556 /W [3 [600 600] 10 20 500] >>`);
    fonteRef = novo(`<< /Type /Font /Subtype /Type0 /BaseFont /Fic /Encoding /Identity-H /DescendantFonts [${desc} 0 R] /ToUnicode ${tu} 0 R >>`);
  } else fonteRef = novo('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const info = novo('<< /Title (Fatura do cart\\343o) /Producer (gerador de teste) >>');
  const kids = paginas.map(itens => {
    const c = itens.map(i => {
      const s = codifica(i.texto), t = i.tam || 10, hx = fonte === 'tounicode';
      const str = hx ? `<${s.toString('hex')}>` : `(${esc(s)})`;
      if (i.modo === 'TJ') { const meio = Math.ceil(s.length / 2 / (hx ? 2 : 1)) * (hx ? 2 : 1), a = s.subarray(0, meio), b = s.subarray(meio); return `BT /F1 ${t} Tf 1 0 0 1 ${i.x} ${i.y} Tm [${hx ? `<${a.toString('hex')}>` : `(${esc(a)})`} -20 ${hx ? `<${b.toString('hex')}>` : `(${esc(b)})`}] TJ ET`; }
      if (i.modo === 'aspas') return `BT /F1 ${t} Tf ${t + 2} TL ${i.x} ${i.y + t + 2} Td ${str} ' ET`;
      if (i.modo === 'form') return `q 1 0 0 1 ${i.x} ${i.y} cm /X1 Do Q`;
      return `q 1 0 0 1 0 0 cm BT /F1 ${t} Tf ${i.x} ${i.y} Td ${str} Tj ET Q`;
    }).join('\n');
    const formItem = itens.find(i => i.modo === 'form'), xo = formItem ? novo(`<< /Type /XObject /Subtype /Form /BBox [0 0 600 50] /Resources << /Font << /F1 ${fonteRef} 0 R >> >> >>`, Buffer.from(`BT /F1 ${formItem.tam || 10} Tf 0 0 Td (${esc(codifica(formItem.texto))}) Tj ET`)) : 0;
    const cs = novo('<< >>', Buffer.from(c + '\n'));
    return novo(`<< /Type /Page /Parent ${pags} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${fonteRef} 0 R >>${xo ? ` /XObject << /X1 ${xo} 0 R >>` : ''} >> /Contents ${cs} 0 R >>`);
  });
  objs[cat - 1][0] = `<< /Type /Catalog /Pages ${pags} 0 R >>`;
  objs[pags - 1][0] = `<< /Type /Pages /Kids [${kids.map(k => k + ' 0 R').join(' ')}] /Count ${kids.length} >>`;
  const enc = cf ? novo(cf.dict) : 0;
  // Cifra strings literais dos dicionários (só a do /Info tem) e os streams.
  const partes = [Buffer.from('%PDF-1.7\n%\xe2\xe3\xcf\xd3\n', 'latin1')], offs = []; let pos = partes[0].length;
  const poe = b => { partes.push(b); pos += b.length; };
  const naStm = [], dentro = new Set();
  if (objStm) objs.forEach(([v, d], i) => { if (!d && i + 1 !== enc) dentro.add(i + 1); });
  objs.forEach(([v, d], i) => {
    const n = i + 1; if (dentro.has(n)) { naStm.push(n); return; }
    if (cf && n !== enc) v = v.replace(/\(([^)]*)\)/g, (m, t) => `<${cf.cifra(n, Buffer.from(t.replace(/\\(\d{3})/g, (x, o) => String.fromCharCode(parseInt(o, 8))), 'latin1')).toString('hex')}>`);
    offs[n] = { t: 1, off: pos };
    if (d) { let dd = comprime ? deflateSync(d) : d; if (cf) dd = cf.cifra(n, dd); poe(Buffer.concat([Buffer.from(`${n} 0 obj\n${v.replace(/>>$/, '')}${comprime ? ' /Filter /FlateDecode' : ''} /Length ${dd.length} >>\nstream\n`), dd, Buffer.from('\nendstream\nendobj\n')])); }
    else poe(Buffer.from(`${n} 0 obj\n${v}\nendobj\n`, 'latin1'));
  });
  let total = objs.length;
  if (naStm.length) {
    const corpos = naStm.map(n => objs[n - 1][0] + '\n'); let a = 0; const cab = naStm.map((n, k) => { const s = `${n} ${a}`; a += Buffer.byteLength(corpos[k], 'latin1'); return s; }).join(' ') + '\n';
    let d = deflateSync(Buffer.concat([Buffer.from(cab), Buffer.from(corpos.join(''), 'latin1')])); const sn = ++total; if (cf) d = cf.cifra(sn, d);
    naStm.forEach((n, k) => { offs[n] = { t: 2, stm: sn, i: k }; });
    offs[sn] = { t: 1, off: pos }; poe(Buffer.concat([Buffer.from(`${sn} 0 obj\n<< /Type /ObjStm /N ${naStm.length} /First ${Buffer.byteLength(cab)} /Filter /FlateDecode /Length ${d.length} >>\nstream\n`), d, Buffer.from('\nendstream\nendobj\n')]));
  }
  const tr = `/Size ${total + 1 + (xrefStream ? 1 : 0)} /Root ${cat} 0 R /Info ${info} 0 R /ID [<${id0.toString('hex')}> <${id0.toString('hex')}>]${enc ? ` /Encrypt ${enc} 0 R` : ''}`;
  const xoff = pos;
  if (xrefStream) {
    const xn = total + 1; offs[xn] = { t: 1, off: xoff }; const linhas = [];
    for (let n = 0; n <= xn; n++) { const e = offs[n], r = Buffer.alloc(7); if (!e) { r[0] = 0; r.writeUInt16BE(65535, 5); } else if (e.t === 1) { r[0] = 1; r.writeUInt32BE(e.off, 1); } else { r[0] = 2; r.writeUInt32BE(e.stm, 1); r.writeUInt16BE(e.i, 5); } linhas.push(r); }
    // Preditor PNG "Up" (12), como os geradores comuns fazem
    const brutos = []; let ant = Buffer.alloc(7); for (const r of linhas) { const f = Buffer.alloc(8); f[0] = 2; for (let i = 0; i < 7; i++) f[i + 1] = (r[i] - ant[i]) & 255; brutos.push(f); ant = r; }
    const d = deflateSync(Buffer.concat(brutos));
    poe(Buffer.concat([Buffer.from(`${xn} 0 obj\n<< /Type /XRef ${tr} /W [1 4 2] /Filter /FlateDecode /DecodeParms << /Predictor 12 /Columns 7 >> /Length ${d.length} >>\nstream\n`), d, Buffer.from('\nendstream\nendobj\n')]));
  } else {
    let x = `xref\n0 ${total + 1}\n0000000000 65535 f \n`; for (let n = 1; n <= total; n++) x += offs[n]?.t === 1 ? `${String(offs[n].off).padStart(10, '0')} 00000 n \n` : '0000000000 65535 f \n';
    poe(Buffer.from(x + `trailer\n<< ${tr} >>\n`));
  }
  poe(Buffer.from(`startxref\n${xoff}\n%%EOF\n`));
  return new Uint8Array(Buffer.concat(partes));
}

/** Fatura fictícia do "Banco Exemplo": 12 lançamentos (parcelas, estorno, IOF, anuidade), em duas páginas, uma linha em duas colunas. */
export function faturaExemplo(modos = {}) {
  const L = (y, texto, x = 40, extra = {}) => ({ x, y, texto, tam: 9, ...extra });
  const p1 = [
    L(800, 'Banco Exemplo S.A. - Fatura do cartão de crédito', 40, { tam: 14 }),
    L(780, 'Titular: CLIENTE FICTÍCIO     Cartão final 1234'),
    L(765, 'Vencimento: 10/01/2026'), L(765, 'Fechamento: 01/01/2026', 300),
    L(750, 'Total desta fatura R$ 2.094,90'), L(735, 'Pagamento mínimo R$ 209,49'),
    L(715, 'Saldo anterior 1.500,00'),
    L(700, '05/12 PAGAMENTO EFETUADO -1.500,00'),
    L(680, 'DATA'), L(680, 'LANÇAMENTOS', 90), L(680, 'VALOR EM R$', 480),
    L(665, '03/12'), L(665, 'SUPERMERCADO BOM PREÇO', 90), L(665, '245,30', 480),
    L(650, '05/12'), L(650, 'POSTO SHELL CENTRO', 90, modos.tj ? { modo: 'TJ' } : {}), L(650, '180,00', 480),
    L(635, '07/12 LOJA ROUPAS FINAS 02/05 159,90', 40, modos.aspas ? { modo: 'aspas' } : {}),
    L(620, '10/12'), L(620, 'NETFLIX.COM', 90), L(620, '55,90', 480),
    L(605, '12/12 FARMÁCIA SÃO JOÃO 37,45', 40, modos.form ? { modo: 'form' } : {}),
    L(590, '15/12 AMAZON MARKETPLACE US 120,00'),
    L(575, '15/12 IOF COMPRA INTERNACIONAL 4,20'),
    L(560, '18/12 ESTORNO LOJA ROUPAS FINAS -159,90'),
    L(540, 'Subtotal desta página 642,85'),
  ];
  const p2 = [
    L(800, 'Banco Exemplo S.A. - continuação'),
    L(780, '20/12 MAGAZINE ELETRO 05/10 1.299,00'), L(780, '22/12 RESTAURANTE SABOR CASEIRO 89,70', 310),
    L(765, '28/12 ANUIDADE DIFERENCIADA 03/12 39,90'),
    L(750, '02/01 UBER *TRIP 23,45'),
    L(720, 'Total dos lançamentos atuais 2.094,90'),
    L(700, 'Encargos financeiros 0,00'), L(685, 'Juros do rotativo 12,90% a.m.'),
  ];
  return [p1, p2];
}
