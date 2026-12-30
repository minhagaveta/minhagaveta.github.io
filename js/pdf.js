// Leitor mínimo de PDF em JavaScript puro: extrai o texto com posição, inclusive de PDF protegido por senha.
// Roda neste aparelho; nada é enviado. Cobre xref (tabela e stream), object streams, FlateDecode, fontes com
// ToUnicode e WinAnsi, e a criptografia padrão (RC4 40/128, AES-128 e AES-256). Não faz OCR.

/* ---------- Erros com código (a tela decide o que fazer) ---------- */
export class ErroPDF extends Error { constructor(msg, codigo) { super(msg); this.codigo = codigo; } }
const falha = (m, c = 'ilegivel') => { throw new ErroPDF(m, c); };

/* ---------- Bytes ---------- */
const latin1 = b => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return s; };
const junta = (...ps) => { const n = ps.reduce((a, p) => a + p.length, 0), o = new Uint8Array(n); let i = 0; for (const p of ps) { o.set(p, i); i += p.length; } return o; };
const igual = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const le32 = n => new Uint8Array([n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255]);
const acha = (b, txt, de = 0, ate = b.length) => { const t = [...txt].map(c => c.charCodeAt(0)); fora: for (let i = de; i <= ate - t.length; i++) { for (let j = 0; j < t.length; j++) if (b[i + j] !== t[j]) continue fora; return i; } return -1; };
const achaUltimo = (b, txt, de) => { const t = [...txt].map(c => c.charCodeAt(0)); fora: for (let i = b.length - t.length; i >= de; i--) { for (let j = 0; j < t.length; j++) if (b[i + j] !== t[j]) continue fora; return i; } return -1; };

/* ---------- MD5 e RC4 (o Web Crypto não tem) ---------- */
const MD5S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21], MD5K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0);
export function md5(d) {
  const n = ((d.length + 8 >> 6) + 1) * 64, m = new Uint8Array(n); m.set(d); m[d.length] = 0x80;
  const bits = d.length * 8; m.set(le32(bits >>> 0), n - 8); m.set(le32(Math.floor(bits / 2 ** 32)), n - 4);
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476; const w = new Uint32Array(16);
  for (let o = 0; o < n; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = m[o + i * 4] | m[o + i * 4 + 1] << 8 | m[o + i * 4 + 2] << 16 | m[o + i * 4 + 3] << 24;
    let a = a0, b = b0, c = c0, e = d0;
    for (let i = 0; i < 64; i++) {
      let f, g;
      if (i < 16) { f = b & c | ~b & e; g = i; } else if (i < 32) { f = e & b | ~e & c; g = (5 * i + 1) % 16; } else if (i < 48) { f = b ^ c ^ e; g = (3 * i + 5) % 16; } else { f = c ^ (b | ~e); g = 7 * i % 16; }
      const t = e; e = c; c = b; const x = a + f + MD5K[i] + w[g] | 0, s = MD5S[(i >> 4) * 4 + i % 4]; b = b + (x << s | x >>> 32 - s) | 0; a = t;
    }
    a0 = a0 + a | 0; b0 = b0 + b | 0; c0 = c0 + c | 0; d0 = d0 + e | 0;
  }
  return junta(le32(a0), le32(b0), le32(c0), le32(d0));
}
export function rc4(k, d) {
  const s = new Uint8Array(256), o = new Uint8Array(d.length); for (let i = 0; i < 256; i++) s[i] = i;
  for (let i = 0, j = 0; i < 256; i++) { j = j + s[i] + k[i % k.length] & 255; [s[i], s[j]] = [s[j], s[i]]; }
  for (let n = 0, i = 0, j = 0; n < d.length; n++) { i = i + 1 & 255; j = j + s[i] & 255; [s[i], s[j]] = [s[j], s[i]]; o[n] = d[n] ^ s[s[i] + s[j] & 255]; }
  return o;
}

/* ---------- AES e SHA pelo Web Crypto ---------- */
const sub = () => globalThis.crypto?.subtle || falha('Este navegador não tem as funções de criptografia necessárias para abrir PDF protegido.');
const sha = async (alg, d) => new Uint8Array(await sub().digest(alg, d));
const chaveAES = k => sub().importKey('raw', k, 'AES-CBC', false, ['encrypt', 'decrypt']);
/** AES-CBC sem preenchimento: o Web Crypto sempre põe PKCS#7, mas os primeiros blocos são os mesmos. */
async function aesCifra(k, iv, d) { return new Uint8Array(await sub().encrypt({ name: 'AES-CBC', iv }, await chaveAES(k), d)).subarray(0, d.length); }
/** Decifra sem exigir preenchimento: acrescenta um bloco que decifra para um preenchimento válido e o descarta. */
async function aesDecifraCru(k, iv, d) {
  const key = await chaveAES(k), ult = d.length >= 16 ? d.subarray(d.length - 16) : iv, alvo = ult.map(b => b ^ 16);
  const extra = new Uint8Array(await sub().encrypt({ name: 'AES-CBC', iv: new Uint8Array(16) }, key, alvo)).subarray(0, 16);
  return new Uint8Array(await sub().decrypt({ name: 'AES-CBC', iv }, key, junta(d, extra)));
}
/** Decifra stream ou texto em AES (IV nos 16 primeiros bytes, PKCS#7). Tolera preenchimento quebrado. */
export async function aesPDF(k, d) {
  if (d.length < 16) return new Uint8Array(0);
  const iv = d.subarray(0, 16), c = d.subarray(16, 16 + Math.floor((d.length - 16) / 16) * 16); if (!c.length) return new Uint8Array(0);
  try { return new Uint8Array(await sub().decrypt({ name: 'AES-CBC', iv }, await chaveAES(k), c)); } catch {
    const p = await aesDecifraCru(k, iv, c), n = p[p.length - 1];
    return n >= 1 && n <= 16 && p.subarray(p.length - n).every(x => x === n) ? p.subarray(0, p.length - n) : p;
  }
}

/* ---------- Criptografia padrão do PDF (Standard Security Handler) ---------- */
const PAD = new Uint8Array([0x28, 0xbf, 0x4e, 0x5e, 0x4e, 0x75, 0x8a, 0x41, 0x64, 0x00, 0x4e, 0x56, 0xff, 0xfa, 0x01, 0x08, 0x2e, 0x2e, 0x00, 0xb6, 0xd0, 0x68, 0x3e, 0x80, 0x2f, 0x0c, 0xa9, 0xfe, 0x64, 0x53, 0x69, 0x7a]);
const preenche = pw => junta(pw.subarray(0, 32), PAD).subarray(0, 32);
/** Algoritmo 2.B (PDF 2.0, R6): SHA-256/384/512 e AES-128 em rodadas. */
export async function hash2B(pw, sal, ud) {
  let K = await sha('SHA-256', junta(pw, sal, ud)), E = null, i = 0;
  while (i < 64 || E[E.length - 1] > i - 32) {
    const k1 = junta(pw, K, ud), K1 = new Uint8Array(k1.length * 64); for (let j = 0; j < 64; j++) K1.set(k1, j * k1.length);
    E = await aesCifra(K.subarray(0, 16), K.subarray(16, 32), K1);
    let s = 0; for (let j = 0; j < 16; j++) s += E[j];
    K = await sha(['SHA-256', 'SHA-384', 'SHA-512'][s % 3], E); i++;
  }
  return K.subarray(0, 32);
}
const hashR56 = (R, pw, sal, ud) => R === 5 ? sha('SHA-256', junta(pw, sal, ud)) : hash2B(pw, sal, ud);

/** Monta o decifrador a partir do dicionário /Encrypt. Devolve null se a senha não abre. */
async function abreCofre(E, id0, senha) {
  const R = E.R | 0, V = E.V | 0, O = E.O || new Uint8Array(0), U = E.U || new Uint8Array(0), P = E.P | 0, meta = E.EncryptMetadata !== false;
  const metodo = nome => { if (V < 4) return 'rc4'; if (!nome || nome === '/Identity') return 'nada'; const cfm = E.CF?.[nome.slice(1)]?.CFM; return cfm === '/AESV2' ? 'aes128' : cfm === '/AESV3' ? 'aes256' : cfm === '/V2' ? 'rc4' : cfm === '/None' ? 'nada' : falha('Este PDF usa um tipo de criptografia que o app não conhece.', 'cripto'); };
  const stm = metodo(E.StmF), str = metodo(E.StrF);
  if (R >= 5) {
    const pw = new TextEncoder().encode(senha).subarray(0, 127), u48 = U.subarray(0, 48); let ik = null, ce = null;
    if (igual(await hashR56(R, pw, U.subarray(32, 40), new Uint8Array(0)), U.subarray(0, 32))) { ik = await hashR56(R, pw, U.subarray(40, 48), new Uint8Array(0)); ce = E.UE; }
    else if (igual(await hashR56(R, pw, O.subarray(32, 40), u48), O.subarray(0, 32))) { ik = await hashR56(R, pw, O.subarray(40, 48), u48); ce = E.OE; }
    pw.fill(0); if (!ik || !ce) return null;
    const key = await aesDecifraCru(ik, new Uint8Array(16), ce.subarray(0, 32)); return { stm, str, chave: () => key };
  }
  let n = V === 1 ? 5 : V === 4 ? (E.CF?.[(E.StmF || '/StdCF').slice(1)]?.Length || 16) : (E.Length || 40) / 8; if (n > 16) n /= 8; n = Math.max(5, Math.min(16, n | 0));
  const chave = pwp => { let h = md5(junta(pwp, O.subarray(0, 32), le32(P), id0, R >= 4 && !meta ? new Uint8Array([255, 255, 255, 255]) : new Uint8Array(0))); if (R >= 3) for (let i = 0; i < 50; i++) h = md5(h.subarray(0, n)); return h.subarray(0, n); };
  const confere = k => { if (R === 2) return igual(rc4(k, PAD), U.subarray(0, 32)); let x = rc4(k, md5(junta(PAD, id0))); for (let i = 1; i <= 19; i++) x = rc4(k.map(b => b ^ i), x); return igual(x, U.subarray(0, 16)); };
  const pw = Uint8Array.from(senha, c => c.charCodeAt(0) & 255), pwp = preenche(pw); pw.fill(0);
  let key = chave(pwp);
  if (!confere(key)) { // a mesma senha pode ser a do dono: ela revela a do usuário
    let h = md5(pwp); if (R >= 3) for (let i = 0; i < 50; i++) h = md5(h); const k = h.subarray(0, n); let x = O.subarray(0, 32);
    if (R === 2) x = rc4(k, x); else for (let i = 19; i >= 0; i--) x = rc4(k.map(b => b ^ i), x);
    key = chave(x); x.fill(0); if (!confere(key)) { pwp.fill(0); return null; }
  }
  pwp.fill(0);
  const porObjeto = new Map();
  return { stm, str, chave: (num, gen, aes) => { const id = num + ':' + gen + ':' + aes; if (!porObjeto.has(id)) porObjeto.set(id, md5(junta(key, new Uint8Array([num & 255, num >> 8 & 255, num >> 16 & 255, gen & 255, gen >> 8 & 255]), aes ? new Uint8Array([0x73, 0x41, 0x6c, 0x54]) : new Uint8Array(0))).subarray(0, Math.min(n + 5, 16))); return porObjeto.get(id); } };
}
async function decifra(c, metodo, num, gen, d) {
  if (metodo === 'nada') return d;
  if (metodo === 'rc4') return rc4(c.chave(num, gen, false), d);
  return aesPDF(metodo === 'aes256' ? c.chave() : c.chave(num, gen, true), d);
}

/* ---------- Léxico e objetos ---------- */
export class Ref { constructor(n, g) { this.n = n; this.g = g; } }
class Op { constructor(o) { this.o = o; } }
class Stream { constructor(dict, raw) { this.dict = dict; this.raw = raw; } }
const EOF = { eof: 1 }, AA = { a: 1 }, AF = { a: 0 }, DA = { d: 1 }, DF = { d: 0 };
const ESP = new Uint8Array(256); for (const c of [0, 9, 10, 12, 13, 32]) ESP[c] = 1;
const DEL = new Uint8Array(256); for (const c of '()<>[]{}/%') DEL[c.charCodeAt(0)] = 1;
const NUM = /^[+-]?(\d+\.?\d*|\.\d+)$/;
const hexv = c => c >= 48 && c <= 57 ? c - 48 : c >= 65 && c <= 70 ? c - 55 : c >= 97 && c <= 102 ? c - 87 : -1;

class Lexico {
  constructor(b, p = 0) { this.b = b; this.p = p; }
  pula() { const b = this.b; for (;;) { while (this.p < b.length && ESP[b[this.p]]) this.p++; if (b[this.p] === 37) while (this.p < b.length && b[this.p] !== 10 && b[this.p] !== 13) this.p++; else return; } }
  tok() {
    this.pula(); const b = this.b; if (this.p >= b.length) return EOF;
    const c = b[this.p];
    if (c === 40) return this.literal();
    if (c === 60) { if (b[this.p + 1] === 60) { this.p += 2; return DA; } return this.hexa(); }
    if (c === 62) { this.p++; if (b[this.p] === 62) { this.p++; return DF; } return this.tok(); }
    if (c === 91) { this.p++; return AA; } if (c === 93) { this.p++; return AF; }
    if (c === 123 || c === 125 || c === 41) { this.p++; return this.tok(); }
    if (c === 47) { let s = '/'; this.p++; while (this.p < b.length && !ESP[b[this.p]] && !DEL[b[this.p]]) { const x = b[this.p]; if (x === 35 && hexv(b[this.p + 1]) >= 0 && hexv(b[this.p + 2]) >= 0) { s += String.fromCharCode(hexv(b[this.p + 1]) * 16 + hexv(b[this.p + 2])); this.p += 3; } else { s += String.fromCharCode(x); this.p++; } } return s; }
    const s = this.p; while (this.p < b.length && !ESP[b[this.p]] && !DEL[b[this.p]]) this.p++;
    const w = latin1(b.subarray(s, this.p));
    if (NUM.test(w)) return +w; if (w === 'true') return true; if (w === 'false') return false; if (w === 'null') return null;
    return new Op(w);
  }
  literal() {
    const b = this.b, o = []; let n = 1; this.p++;
    while (this.p < b.length) {
      let c = b[this.p++];
      if (c === 40) n++; else if (c === 41 && !--n) break;
      else if (c === 92) {
        c = b[this.p++]; const e = { 110: 10, 114: 13, 116: 9, 98: 8, 102: 12 }[c];
        if (e !== undefined) c = e;
        else if (c === 13) { if (b[this.p] === 10) this.p++; continue; } else if (c === 10) continue;
        else if (c >= 48 && c <= 55) { let v = c - 48; for (let k = 0; k < 2 && b[this.p] >= 48 && b[this.p] <= 55; k++) v = v * 8 + b[this.p++] - 48; c = v & 255; }
      } else if (c === 13) { if (b[this.p] === 10) this.p++; c = 10; }
      o.push(c);
    }
    return Uint8Array.from(o);
  }
  hexa() {
    const b = this.b, o = []; let m = -1; this.p++;
    while (this.p < b.length && b[this.p] !== 62) { const v = hexv(b[this.p++]); if (v < 0) continue; if (m < 0) m = v; else { o.push(m * 16 + v); m = -1; } }
    this.p++; if (m >= 0) o.push(m * 16); return Uint8Array.from(o);
  }
  /** Pula os dados de uma imagem embutida (BI ... ID dados EI). */
  pulaImagem() { const b = this.b; let i = this.p + 1; while (i < b.length - 1) { if (b[i] === 69 && b[i + 1] === 73 && ESP[b[i - 1]] && (i + 2 >= b.length || ESP[b[i + 2]] || DEL[b[i + 2]])) { this.p = i + 2; return; } i++; } this.p = b.length; }
}
class Leitor {
  constructor(lex) { this.l = lex; this.f = []; }
  prox() { return this.f.length ? this.f.shift() : this.l.tok(); }
  olha(i = 0) { while (this.f.length <= i) this.f.push(this.l.tok()); return this.f[i]; }
  obj(prof = 0) {
    const t = this.prox();
    if (prof > 100) return null;
    if (t === AA) { const a = []; for (;;) { const p = this.olha(); if (p === AF) { this.prox(); break; } if (p === EOF || p === DF) break; a.push(this.obj(prof + 1)); } return a; }
    if (t === DA) { const d = {}; for (;;) { const k = this.olha(); if (k === DF) { this.prox(); break; } if (k === EOF) break; this.prox(); if (typeof k !== 'string') continue; if (this.olha() === DF) { d[k.slice(1)] = null; continue; } d[k.slice(1)] = this.obj(prof + 1); } return d; }
    if (Number.isInteger(t) && t >= 0) { const a = this.olha(0); if (Number.isInteger(a) && a >= 0) { const r = this.olha(1); if (r instanceof Op && r.o === 'R') { this.prox(); this.prox(); return new Ref(t, a); } } }
    return t;
  }
}
const ehDict = o => o != null && o.constructor === Object && o !== EOF && o !== AA && o !== AF && o !== DA && o !== DF;

/* ---------- Filtros ---------- */
const LIMITE = 80 * 1024 * 1024;
async function inflate(d) {
  const tenta = async fmt => {
    const ds = new DecompressionStream(fmt), w = ds.writable.getWriter(); w.write(d).catch(() => {}); w.close().catch(() => {});
    const r = ds.readable.getReader(), ps = []; let n = 0;
    try { for (;;) { const { done, value } = await r.read(); if (done) break; ps.push(value); n += value.length; if (n > LIMITE) { r.cancel().catch(() => {}); falha('O PDF tem um conteúdo grande demais para ler neste aparelho.'); } } }
    catch (e) { if (e instanceof ErroPDF || !n) throw e; } // lixo depois do fim: fica o que já saiu
    return junta(...ps);
  };
  if ((d[0] & 15) === 8 && ((d[0] << 8) | d[1]) % 31 === 0) try { return await tenta('deflate'); } catch (e) { if (e instanceof ErroPDF) throw e; }
  return tenta('deflate-raw');
}
function preditor(d, p) {
  const P = p?.Predictor || 1; if (P < 2) return d;
  const cores = p.Colors || 1, bpc = p.BitsPerComponent || 8, cols = p.Columns || 1, bpp = Math.max(1, Math.ceil(cores * bpc / 8)), lin = Math.ceil(cores * bpc * cols / 8);
  if (P === 2) { const o = d.slice(); if (bpc === 8) for (let r = 0; r < o.length; r += lin) for (let i = bpp; i < lin && r + i < o.length; i++) o[r + i] = o[r + i] + o[r + i - bpp] & 255; return o; }
  const nl = Math.floor(d.length / (lin + 1)), o = new Uint8Array(nl * lin);
  for (let r = 0; r < nl; r++) {
    const t = d[r * (lin + 1)], s = r * (lin + 1) + 1, q = r * lin;
    for (let i = 0; i < lin; i++) {
      const x = d[s + i], a = i >= bpp ? o[q + i - bpp] : 0, b = r ? o[q - lin + i] : 0, c = r && i >= bpp ? o[q - lin + i - bpp] : 0;
      let v = x; if (t === 1) v = x + a; else if (t === 2) v = x + b; else if (t === 3) v = x + (a + b >> 1); else if (t === 4) { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); v = x + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c); }
      o[q + i] = v & 255;
    }
  }
  return o;
}
function ahx(d) { const o = []; let m = -1; for (const c of d) { if (c === 62) break; const v = hexv(c); if (v < 0) continue; if (m < 0) m = v; else { o.push(m * 16 + v); m = -1; } } if (m >= 0) o.push(m * 16); return Uint8Array.from(o); }
function a85(d) {
  const o = []; let g = [];
  for (let i = 0; i < d.length; i++) {
    const c = d[i]; if (c === 126) break; if (ESP[c]) continue;
    if (c === 122 && !g.length) { o.push(0, 0, 0, 0); continue; }
    if (c < 33 || c > 117) continue; g.push(c - 33);
    if (g.length === 5) { let v = 0; for (const x of g) v = v * 85 + x; o.push(v >>> 24 & 255, v >>> 16 & 255, v >>> 8 & 255, v & 255); g = []; }
  }
  if (g.length > 1) { const n = g.length; while (g.length < 5) g.push(84); let v = 0; for (const x of g) v = v * 85 + x; o.push(...[v >>> 24 & 255, v >>> 16 & 255, v >>> 8 & 255, v & 255].slice(0, n - 1)); }
  return Uint8Array.from(o);
}
function lzw(d, cedo = 1) {
  const o = []; let tab = [], tam = 9, ant = null, buf = 0, nb = 0;
  const reinicia = () => { tab = Array.from({ length: 258 }, (_, i) => i < 256 ? [i] : null); tam = 9; ant = null; }; reinicia();
  for (let i = 0; i < d.length; i++) {
    buf = buf << 8 | d[i]; nb += 8;
    while (nb >= tam) {
      const c = buf >> nb - tam & (1 << tam) - 1; nb -= tam;
      if (c === 256) { reinicia(); continue; } if (c === 257) return Uint8Array.from(o);
      const e = tab[c] ? tab[c] : ant ? [...ant, ant[0]] : null; if (!e) return Uint8Array.from(o);
      o.push(...e); if (ant) tab.push([...ant, e[0]]); ant = e;
      if (tab.length + cedo >= 1 << tam && tam < 12) tam++;
      if (o.length > LIMITE) falha('O PDF tem um conteúdo grande demais para ler neste aparelho.');
    }
  }
  return Uint8Array.from(o);
}

/* ---------- Documento ---------- */
class Documento {
  constructor(b) { this.b = b; this.xref = new Map(); this.cache = new Map(); this.stms = new Map(); this.trailer = {}; this.cofre = null; this.numCofre = -1; this.varrido = null; }
  async lerXref() {
    const b = this.b, sx = achaUltimo(b, 'startxref', Math.max(0, b.length - 4096));
    let off = sx >= 0 ? new Lexico(b, sx + 9).tok() : -1; const vistos = new Set();
    try { while (Number.isInteger(off) && off >= 0 && off < b.length && !vistos.has(off)) { vistos.add(off); off = await this.secao(off); } } catch { /* tabela quebrada: varre o arquivo */ }
    if (!this.trailer.Root || !this.xref.size) await this.reconstroi();
    if (!this.trailer.Root) falha('Não consegui ler este PDF: o arquivo parece danificado.');
  }
  guarda(n, e) { if (!this.xref.has(n)) this.xref.set(n, e); }
  mistura(t) { for (const k in t) if (!(k in this.trailer)) this.trailer[k] = t[k]; }
  /** Uma seção da xref (tabela clássica ou stream); devolve o /Prev. As seções mais novas vêm antes e prevalecem. */
  async secao(off) {
    const lx = new Lexico(this.b, off), t = lx.tok();
    if (t instanceof Op && t.o === 'xref') {
      const L = new Leitor(lx);
      for (;;) {
        const a = L.olha(); if (a instanceof Op && a.o === 'trailer') { L.prox(); break; }
        if (!Number.isInteger(a)) throw new Error('xref');
        L.prox(); const qt = L.prox(); if (!Number.isInteger(qt)) throw new Error('xref');
        for (let i = 0; i < qt; i++) { const o = L.prox(), g = L.prox(), k = L.prox(); if (!(k instanceof Op)) throw new Error('xref'); if (k.o === 'n' && o > 0) this.guarda(a + i, { t: 1, off: o, g }); else if (k.o === 'f') this.guarda(a + i, { t: 0 }); }
      }
      const tr = L.obj(); if (!ehDict(tr)) throw new Error('trailer');
      if (Number.isInteger(tr.XRefStm)) try { await this.secao(tr.XRefStm); } catch { /* segue sem ela */ }
      this.mistura(tr); return tr.Prev;
    }
    const o = this.cruAt(off); if (!(o?.v instanceof Stream) || o.v.dict.Type !== '/XRef') throw new Error('xref');
    await this.xrefStream(o.v); this.mistura(o.v.dict); return o.v.dict.Prev;
  }
  async xrefStream(s) {
    const d = await this.decodifica(s, true) || new Uint8Array(0), W = s.dict.W || [1, 2, 1], idx = s.dict.Index || [0, s.dict.Size || 0], tl = W[0] + W[1] + W[2]; let p = 0;
    const campo = (w, def) => { if (!w) return def; let v = 0; for (let i = 0; i < w; i++) v = v * 256 + d[p++]; return v; };
    for (let k = 0; k < idx.length; k += 2) for (let i = 0; i < idx[k + 1] && p + tl <= d.length; i++) {
      const n = idx[k] + i, ty = campo(W[0], 1), a = campo(W[1], 0), c = campo(W[2], 0);
      if (ty === 1) this.guarda(n, { t: 1, off: a, g: c }); else if (ty === 2) this.guarda(n, { t: 2, stm: a, i: c }); else this.guarda(n, { t: 0 });
    }
  }
  /** Sem xref legível: procura "n g obj" no arquivo todo. */
  async reconstroi() {
    this.varrido = this.varre(); this.xref.clear();
    for (const [n, off] of this.varrido) this.xref.set(n, { t: 1, off, g: 0 });
    const s = latin1(this.b);
    for (const m of s.matchAll(/trailer\s*<</g)) { const t = new Leitor(new Lexico(this.b, m.index + 7)).obj(); if (ehDict(t)) for (const k in t) this.trailer[k] = t[k]; }
    for (const [n, off] of this.varrido) {
      const o = this.cruAt(off); if (!o) continue; this.xref.get(n).g = o.g;
      if (o.v instanceof Stream && o.v.dict.Type === '/XRef') { this.mistura(o.v.dict); try { await this.xrefStream(o.v); } catch { /* ignora */ } }
      else if (ehDict(o.v) && o.v.Type === '/Catalog' && !this.trailer.Root) this.trailer.Root = new Ref(o.n, o.g);
    }
  }
  /** Objeto indireto na posição, sem decifrar. */
  cruAt(off) {
    const lx = new Lexico(this.b, off), L = new Leitor(lx), n = L.prox(), g = L.prox(), k = L.prox();
    if (!Number.isInteger(n) || !Number.isInteger(g) || !(k instanceof Op) || k.o !== 'obj') return null;
    const v = L.obj(), s = L.olha();
    if (ehDict(v) && s instanceof Op && s.o === 'stream') {
      let p = lx.p; if (this.b[p] === 13) p++; if (this.b[p] === 10) p++;
      let len = Number.isInteger(v.Length) ? v.Length : -1;
      if (v.Length instanceof Ref) { const e = this.xref.get(v.Length.n); if (e?.t === 1) { const lo = this.cruAt(e.off); if (Number.isInteger(lo?.v)) len = lo.v; } }
      let fim = len >= 0 && p + len <= this.b.length ? p + len : -1;
      if (fim >= 0) { const q = new Lexico(this.b, fim); q.pula(); if (acha(this.b, 'endstream', q.p, q.p + 9) !== q.p) fim = -1; }
      if (fim < 0) { fim = acha(this.b, 'endstream', p); if (fim < 0) fim = this.b.length; while (fim > p && ESP[this.b[fim - 1]]) fim--; }
      return { n, g, v: new Stream(v, this.b.subarray(p, fim)) };
    }
    return { n, g, v };
  }
  async pega(ref, prof = 0) {
    if (!(ref instanceof Ref)) return ref;
    if (this.cache.has(ref.n)) return this.cache.get(ref.n);
    if (prof > 30) return null;
    let e = this.xref.get(ref.n), v = null;
    if (e?.t === 1) {
      let o = this.cruAt(e.off);
      if (!o || o.n !== ref.n) { this.varrido ??= this.varre(); const off = this.varrido.get(ref.n); o = off !== undefined ? this.cruAt(off) : null; }
      v = o ? await this.abre(o.v, ref.n, o.g) : null;
    } else if (e?.t === 2) v = await this.doStm(e.stm, e.i, ref.n);
    else if (!e && !this.varrido) { this.varrido = this.varre(); const off = this.varrido.get(ref.n); if (off !== undefined) { const o = this.cruAt(off); v = o ? await this.abre(o.v, ref.n, o.g) : null; } }
    this.cache.set(ref.n, v); return v;
  }
  varre() { const s = latin1(this.b), m = new Map(), re = /(?:^|[\s>])(\d+)\s+(\d+)\s+obj\b/g; let x; while ((x = re.exec(s))) m.set(+x[1], x.index + x[0].indexOf(x[1])); return m; }
  /** Decifra strings e streams do objeto (o dicionário /Encrypt e a xref nunca são cifrados). */
  async abre(v, n, g) {
    const c = this.cofre; if (!c || n === this.numCofre) return v;
    const anda = async o => { if (o instanceof Uint8Array) return decifra(c, c.str, n, g, o); if (Array.isArray(o)) { for (let i = 0; i < o.length; i++) o[i] = await anda(o[i]); return o; } if (ehDict(o)) { for (const k in o) o[k] = await anda(o[k]); return o; } return o; };
    if (v instanceof Stream) {
      if (v.dict.Type === '/XRef' || (v.dict.Type === '/Metadata' && this.encMeta === false)) return v;
      await anda(v.dict); const f = [].concat(v.dict.Filter || []);
      if (!f.includes('/Crypt')) v.raw = await decifra(c, c.stm, n, g, v.raw);
      return v;
    }
    return anda(v);
  }
  async doStm(num, i, n) {
    let st = this.stms.get(num);
    if (!st) {
      const s = await this.pega(new Ref(num, 0)); if (!(s instanceof Stream)) return null;
      const d = await this.decodifica(s), L = new Leitor(new Lexico(d)), offs = new Map(), N = s.dict.N | 0, first = s.dict.First | 0;
      for (let k = 0; k < N; k++) { const on = L.prox(), oo = L.prox(); if (!Number.isInteger(on)) break; offs.set(on, oo); }
      st = { d, offs, first }; this.stms.set(num, st);
    }
    const off = st.offs.get(n); if (off === undefined) return null;
    return new Leitor(new Lexico(st.d, st.first + off)).obj();
  }
  async decodifica(s, cru = false) {
    if (s.dados) return s.dados;
    const fs = [].concat(cru ? s.dict.Filter || [] : await this.pega(s.dict.Filter) || []), ps = [].concat(cru ? s.dict.DecodeParms ?? [] : await this.pega(s.dict.DecodeParms) ?? []);
    let d = s.raw;
    for (let i = 0; i < fs.length; i++) {
      const p = cru ? ps[i] : await this.pega(ps[i]), f = fs[i];
      if (f === '/FlateDecode' || f === '/Fl') d = preditor(await inflate(d), p);
      else if (f === '/LZWDecode' || f === '/LZW') d = preditor(lzw(d, p?.EarlyChange ?? 1), p);
      else if (f === '/ASCIIHexDecode' || f === '/AHx') d = ahx(d);
      else if (f === '/ASCII85Decode' || f === '/A85') d = a85(d);
      else if (f === '/Crypt') continue;
      else return (s.dados = null); // imagens (DCT, JPX, CCITT...) não interessam
    }
    return (s.dados = d);
  }
  async prepara(senha) {
    const E = await this.pega(this.trailer.Encrypt); if (this.trailer.Encrypt instanceof Ref) this.numCofre = this.trailer.Encrypt.n;
    if (!ehDict(E)) falha('Não consegui ler a proteção deste PDF.');
    if (E.Filter !== '/Standard') falha('Este PDF usa uma proteção por certificado ou programa específico, que o app não consegue abrir. Abra no aplicativo do banco e exporte em OFX ou CSV.', 'cripto');
    this.encMeta = E.EncryptMetadata;
    const id0 = (Array.isArray(this.trailer.ID) && this.trailer.ID[0] instanceof Uint8Array) ? this.trailer.ID[0] : new Uint8Array(0);
    for (const s of ['', ...(senha ? [senha] : [])]) { const c = await abreCofre(E, id0, s); if (c) { this.cofre = c; this.cache.clear(); this.stms.clear(); return; } }
    falha(senha ? 'A senha não abriu o PDF. Confira e tente de novo (muitos bancos usam os primeiros dígitos do CPF).' : 'Este PDF é protegido por senha.', senha ? 'senha-errada' : 'senha');
  }
  async paginas() {
    const raiz = await this.pega(this.trailer.Root), out = [], vistos = new Set();
    const anda = async (r, herda, prof) => {
      if (r instanceof Ref) { if (vistos.has(r.n)) return; vistos.add(r.n); }
      const no = await this.pega(r); if (!ehDict(no) || prof > 40 || out.length >= 300) return;
      const res = no.Resources !== undefined ? no.Resources : herda;
      const kids = await this.pega(no.Kids);
      if (Array.isArray(kids) && no.Type !== '/Page') for (const k of kids) await anda(k, res, prof + 1); else out.push({ no, res });
    };
    if (ehDict(raiz)) await anda(raiz.Pages, null, 0);
    return out;
  }
}

/* ---------- Fontes e codificações ---------- */
const WIN = { 128: 0x20ac, 130: 0x201a, 131: 0x192, 132: 0x201e, 133: 0x2026, 134: 0x2020, 135: 0x2021, 136: 0x2c6, 137: 0x2030, 138: 0x160, 139: 0x2039, 140: 0x152, 142: 0x17d, 145: 0x2018, 146: 0x2019, 147: 0x201c, 148: 0x201d, 149: 0x2022, 150: 0x2013, 151: 0x2014, 152: 0x2dc, 153: 0x2122, 154: 0x161, 155: 0x203a, 156: 0x153, 158: 0x17e, 159: 0x178 };
const winAnsi = c => c === 127 ? '' : String.fromCharCode(WIN[c] ?? c);
const MAC = 'ÄÅÇÉÑÖÜáàâäãåçéèêëíìîïñóòôöõúùûü†°¢£§•¶ß®©™´¨≠ÆØ∞±≤≥¥µ∂∑∏π∫ªºΩæø¿¡¬√ƒ≈∆«»… ÀÃÕŒœ–—“”‘’÷◊ÿŸ⁄€‹›ﬁﬂ‡·‚„‰ÂÊÁËÈÍÎÏÌÓÔ\uf8ffÒÚÛÙıˆ˜¯˘˙˚¸˝˛ˇ';
const macRoman = c => c < 128 ? String.fromCharCode(c) : MAC[c - 128] || '';
const standard = c => c === 39 ? '’' : c === 96 ? '‘' : c < 128 ? String.fromCharCode(c) : winAnsi(c);
const GLIFOS = { space: ' ', exclam: '!', quotedbl: '"', numbersign: '#', dollar: '$', percent: '%', ampersand: '&', quotesingle: "'", quoteright: '’', quoteleft: '‘', parenleft: '(', parenright: ')', asterisk: '*', plus: '+', comma: ',', hyphen: '-', minus: '−', period: '.', slash: '/', zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', colon: ':', semicolon: ';', less: '<', equal: '=', greater: '>', question: '?', at: '@', bracketleft: '[', backslash: '\\', bracketright: ']', underscore: '_', braceleft: '{', bar: '|', braceright: '}', asciitilde: '~', ordfeminine: 'ª', ordmasculine: 'º', degree: '°', germandbls: 'ß', bullet: '•', endash: '–', emdash: '—', quotedblleft: '“', quotedblright: '”', Euro: '€', nbspace: ' ', periodcentered: '·', section: '§', copyright: '©', registered: '®', ellipsis: '…', fi: 'fi', fl: 'fl' };
const ACENTO = { acute: '\u0301', grave: '\u0300', circumflex: '\u0302', tilde: '\u0303', dieresis: '\u0308', ring: '\u030a', cedilla: '\u0327', caron: '\u030c' };
export function glifo(n) {
  if (GLIFOS[n]) return GLIFOS[n];
  if (/^[A-Za-z]$/.test(n)) return n;
  let m = /^([A-Za-z])(acute|grave|circumflex|tilde|dieresis|ring|cedilla|caron)$/.exec(n); if (m) return (m[1] + ACENTO[m[2]]).normalize('NFC');
  if ((m = /^uni([0-9A-Fa-f]{4})+$/.exec(n))) return n.slice(3).match(/.{4}/g).map(h => String.fromCharCode(parseInt(h, 16))).join('');
  if ((m = /^u([0-9A-Fa-f]{4,6})$/.exec(n))) return String.fromCodePoint(parseInt(m[1], 16));
  return '';
}
const utf16 = b => { let s = ''; for (let i = 0; i + 1 < b.length; i += 2) s += String.fromCharCode(b[i] << 8 | b[i + 1]); if (b.length % 2) s += String.fromCharCode(b[b.length - 1]); return s; };
const numero = b => { let v = 0; for (const x of b) v = v * 256 + x; return v; };

/** Lê um CMap ToUnicode: bfchar, bfrange e o tamanho dos códigos. */
export function lerToUnicode(d) {
  const L = new Leitor(new Lexico(d)), mapa = new Map(), tams = new Set(); let t;
  while ((t = L.prox()) !== EOF) {
    if (!(t instanceof Op)) continue;
    if (t.o === 'begincodespacerange') for (;;) { const a = L.prox(); if (!(a instanceof Uint8Array)) break; L.prox(); tams.add(a.length); }
    else if (t.o === 'beginbfchar') for (;;) { const a = L.prox(); if (!(a instanceof Uint8Array)) break; const b = L.obj(); tams.add(a.length); mapa.set(numero(a), b instanceof Uint8Array ? utf16(b) : typeof b === 'string' ? glifo(b.slice(1)) : ''); }
    else if (t.o === 'beginbfrange') for (;;) {
      const a = L.prox(); if (!(a instanceof Uint8Array)) break; const z = L.prox(), dst = L.obj(); if (!(z instanceof Uint8Array)) break;
      const lo = numero(a), hi = Math.min(numero(z), lo + 65535); tams.add(a.length);
      if (Array.isArray(dst)) dst.forEach((x, i) => { if (lo + i <= hi && x instanceof Uint8Array) mapa.set(lo + i, utf16(x)); });
      else if (dst instanceof Uint8Array) { const base = utf16(dst); for (let c = lo; c <= hi; c++) mapa.set(c, base.slice(0, -1) + String.fromCharCode(base.charCodeAt(base.length - 1) + c - lo)); }
    }
  }
  return { mapa, tams: [...tams].sort((a, b) => a - b) };
}

async function carregaFonte(doc, fref) {
  const f = await doc.pega(fref); if (!ehDict(f)) return { dois: false, txt: c => winAnsi(c), larg: () => 0.5 };
  const tipo = f.Subtype, dois = tipo === '/Type0';
  let tu = null; const tus = await doc.pega(f.ToUnicode);
  if (tus instanceof Stream) { const d = await doc.decodifica(tus); if (d) try { tu = lerToUnicode(d); } catch { tu = null; } }
  // Codificação das fontes simples: base + /Differences
  let base = tipo === '/TrueType' ? winAnsi : standard; const dif = new Map(), enc = await doc.pega(f.Encoding);
  const nomeBase = n => n === '/WinAnsiEncoding' ? winAnsi : n === '/MacRomanEncoding' ? macRoman : n === '/StandardEncoding' ? standard : null;
  if (typeof enc === 'string') base = nomeBase(enc) || base;
  else if (ehDict(enc)) { base = nomeBase(enc.BaseEncoding) || base; let c = 0; for (const x of await doc.pega(enc.Differences) || []) { if (typeof x === 'number') c = x; else if (typeof x === 'string') dif.set(c++, glifo(x.slice(1))); } }
  // Larguras (para saber onde termina cada pedaço de texto)
  let larg;
  if (dois) {
    const dfs = await doc.pega(f.DescendantFonts), df0 = Array.isArray(dfs) ? await doc.pega(dfs[0]) : null, df = ehDict(df0) ? df0 : {}, W = await doc.pega(df.W) || [], dw = df.DW ?? 1000, mw = new Map();
    for (let i = 0; i < W.length;) { const a = W[i], b = await doc.pega(W[i + 1]); if (Array.isArray(b)) { b.forEach((w, k) => mw.set(a + k, w)); i += 2; } else { const w = W[i + 2]; for (let c = a; c <= b && c - a < 65536; c++) mw.set(c, w); i += 3; } }
    larg = c => (mw.get(c) ?? dw) / 1000;
  } else {
    const ws = await doc.pega(f.Widths), fc = f.FirstChar | 0, fd = await doc.pega(f.FontDescriptor), mw = fd?.MissingWidth || 0;
    larg = Array.isArray(ws) ? c => ((ws[c - fc] ?? mw) || 500) / 1000 : c => c === 32 ? 0.278 : c >= 48 && c <= 57 ? 0.556 : 0.5;
  }
  const tams = dois ? (tu?.tams.length ? tu.tams : [2]) : [1];
  const txt = c => { if (tu?.mapa.has(c)) return tu.mapa.get(c); if (dif.has(c)) return dif.get(c); return dois ? (c >= 32 && c < 0xd800 && !tu ? String.fromCharCode(c) : '') : base(c); };
  return { dois, tams, txt, larg, semMapa: dois && !tu };
}
/** Separa a string em códigos conforme o tamanho dos códigos da fonte. */
function codigos(f, b) {
  const o = [], t = f.tams;
  for (let i = 0; i < b.length;) { const n = t.length === 1 ? t[0] : t.find(x => i + x <= b.length) || 1; o.push(numero(b.subarray(i, i + n))); i += n; }
  return o;
}

/* ---------- Conteúdo da página ---------- */
const mul = (m, n) => [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3], m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3], m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5]];
const I = [1, 0, 0, 1, 0, 0];

async function textoPagina(doc, pg) {
  const itens = [], fontes = new Map();
  const dados = async c => { c = await doc.pega(c); if (c instanceof Stream) return await doc.decodifica(c) || new Uint8Array(0); if (Array.isArray(c)) { const ps = []; for (const x of c) { const s = await doc.pega(x); if (s instanceof Stream) ps.push(await doc.decodifica(s) || new Uint8Array(0), new Uint8Array([10])); } return junta(...ps); } return new Uint8Array(0); };
  const roda = async (d, resRef, ctm0, prof) => {
    const res = await doc.pega(resRef) || {}, fdict = await doc.pega(res.Font) || {}, xobj = await doc.pega(res.XObject) || {};
    const lx = new Lexico(d), L = new Leitor(lx), pilha = []; let ops = [], gs = { ctm: ctm0 };
    let tm = I, tlm = I, fonte = null, tam = 0, tc = 0, tw = 0, th = 1, tl = 0, rise = 0;
    const mostra = s => {
      if (!fonte || !(s instanceof Uint8Array)) return;
      const trm = mul(mul([tam * th, 0, 0, tam, 0, rise], tm), gs.ctm), x = trm[4], y = trm[5], esc = Math.hypot(trm[2], trm[3]) || Math.abs(tam);
      let t = '', adv = 0;
      for (const c of codigos(fonte, s)) { t += fonte.txt(c); adv += (fonte.larg(c) * tam + tc + (!fonte.dois && c === 32 ? tw : 0)) * th; }
      tm = mul([1, 0, 0, 1, adv, 0], tm);
      const fim = mul(mul([tam * th, 0, 0, tam, 0, rise], tm), gs.ctm)[4];
      if (t && itens.length < 200000) itens.push({ x, y, x2: Math.max(fim, x), s: t, tam: esc });
    };
    const td = (x, y) => { tlm = mul([1, 0, 0, 1, x, y], tlm); tm = tlm; };
    for (let t = L.obj(); t !== EOF; t = L.obj()) {
      if (!(t instanceof Op)) { if (t !== AF && t !== DF) ops.push(t); continue; }
      const a = ops; ops = [];
      switch (t.o) {
        case 'q': pilha.push(gs); gs = { ...gs }; break;
        case 'Q': gs = pilha.pop() || gs; break;
        case 'cm': if (a.length >= 6) gs.ctm = mul(a.slice(-6), gs.ctm); break;
        case 'BT': tm = tlm = I; break;
        case 'Tf': { const nome = a[0]; tam = +a[1] || 0; if (typeof nome === 'string') { const k = nome.slice(1), r = fdict[k]; const ch = r instanceof Ref ? r : r ?? k; if (!fontes.has(ch)) fontes.set(ch, await carregaFonte(doc, r)); fonte = fontes.get(ch); } break; }
        case 'Tc': tc = +a[0] || 0; break; case 'Tw': tw = +a[0] || 0; break; case 'Tz': th = (+a[0] || 100) / 100; break; case 'TL': tl = +a[0] || 0; break; case 'Ts': rise = +a[0] || 0; break;
        case 'Td': td(+a[0] || 0, +a[1] || 0); break;
        case 'TD': tl = -(+a[1] || 0); td(+a[0] || 0, +a[1] || 0); break;
        case 'Tm': if (a.length >= 6) { tlm = tm = a.slice(-6).map(Number); } break;
        case 'T*': td(0, -tl); break;
        case 'Tj': mostra(a[0]); break;
        case "'": td(0, -tl); mostra(a[0]); break;
        case '"': tw = +a[0] || 0; tc = +a[1] || 0; td(0, -tl); mostra(a[2]); break;
        case 'TJ': for (const x of Array.isArray(a[0]) ? a[0] : []) { if (typeof x === 'number') tm = mul([1, 0, 0, 1, -x / 1000 * tam * th, 0], tm); else mostra(x); } break;
        case 'BI': for (let k = L.prox(); k !== EOF && !(k instanceof Op && k.o === 'ID'); k = L.prox()); lx.pulaImagem(); L.f = []; break;
        case 'Do': {
          if (prof > 8 || typeof a[0] !== 'string') break;
          const xr = xobj[a[0].slice(1)], x = await doc.pega(xr);
          if (x instanceof Stream && x.dict.Subtype === '/Form') { const dd = await doc.decodifica(x); if (dd) { const mt = Array.isArray(x.dict.Matrix) && x.dict.Matrix.length === 6 ? x.dict.Matrix : I; await roda(dd, x.dict.Resources || resRef, mul(mt, gs.ctm), prof + 1); } }
          break;
        }
      }
    }
  };
  await roda(await dados(pg.no.Contents), pg.res, I, 0);
  return itens;
}

/** Junta os pedaços de texto em linhas pela altura (y) e, na linha, pela ordem horizontal. */
export function agrupaLinhas(itens, pagina = 1) {
  const vis = itens.filter(i => i.s.trim()).sort((a, b) => b.y - a.y || a.x - b.x), linhas = [];
  for (const it of vis) {
    const l = linhas[linhas.length - 1];
    if (l && Math.abs(l.y - it.y) <= Math.max(2, Math.min(l.tam, it.tam) * 0.45)) l.itens.push(it); else linhas.push({ y: it.y, tam: it.tam, itens: [it] });
  }
  return linhas.map(l => {
    const its = l.itens.sort((a, b) => a.x - b.x), vistos = new Set(); let t = '', fim = -Infinity;
    for (const it of its) {
      const k = Math.round(it.x) + '|' + it.s; if (vistos.has(k)) continue; vistos.add(k); // texto desenhado duas vezes (negrito falso)
      if (t && it.x - fim > Math.max(1, it.tam * 0.18)) t += ' ';
      t += it.s; fim = Math.max(fim, it.x2);
    }
    return { pagina, y: Math.round(l.y * 10) / 10, x: Math.round(its[0].x * 10) / 10, texto: t.replace(/[\s\u00a0]+/g, ' ').trim() };
  }).filter(l => l.texto);
}

/**
 * Lê o PDF e devolve { paginas, linhas: [{ pagina, y, x, texto }], cifrado }.
 * Erros com `codigo`: 'senha' (precisa de senha), 'senha-errada', 'sem-texto' (imagem: precisaria de OCR), 'cripto', 'ilegivel'.
 */
export async function lerPDF(bytes, senha = '') {
  if (!(bytes instanceof Uint8Array)) bytes = new Uint8Array(bytes);
  if (acha(bytes, '%PDF', 0, Math.min(bytes.length, 1024)) < 0) falha('Este arquivo não é um PDF.');
  if (typeof DecompressionStream === 'undefined') falha('Este navegador não consegue descomprimir PDF. Atualize o Chrome ou use OFX ou CSV.');
  const doc = new Documento(bytes);
  try { await doc.lerXref(); }
  catch (e) { if (e instanceof ErroPDF) throw e; falha('Não consegui ler este PDF: o arquivo parece danificado ou usa um formato incomum.'); }
  if (doc.trailer.Encrypt) await doc.prepara(senha);
  let pags, linhas = [];
  try {
    pags = await doc.paginas();
    for (let i = 0; i < pags.length; i++) linhas.push(...agrupaLinhas(await textoPagina(doc, pags[i]), i + 1));
  } catch (e) { if (e instanceof ErroPDF) throw e; falha('Não consegui ler o conteúdo deste PDF. Ele pode estar danificado ou usar um formato incomum.'); }
  if (!pags.length) falha('Este PDF não tem páginas que eu consiga ler.');
  if (!linhas.some(l => /[\p{L}\d]/u.test(l.texto))) falha('Este PDF não tem texto: parece uma imagem (digitalizada ou foto). Para ler seria preciso reconhecimento de texto (OCR), que o app não faz. Baixe a fatura ou o extrato pelo app do banco, em PDF original, OFX ou CSV.', 'sem-texto');
  return { paginas: pags.length, linhas, cifrado: !!doc.cofre };
}
