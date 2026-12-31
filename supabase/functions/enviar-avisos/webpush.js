// Web Push sem bibliotecas: VAPID (RFC 8292) e cifra da carga aes128gcm (RFC 8291), só com Web Crypto.
// Roda no Deno (Edge Function do Supabase) e no Node 20+ (testes). Não guarda nada.
const enc = new TextEncoder();

export const b64url = buf => { const a = new Uint8Array(buf); let s = ''; for (const x of a) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
export const deB64url = s => { const t = String(s).replace(/-/g, '+').replace(/_/g, '/'); return Uint8Array.from(atob(t + '='.repeat((4 - t.length % 4) % 4)), c => c.charCodeAt(0)); };
const junta = (...partes) => { const out = new Uint8Array(partes.reduce((n, p) => n + p.length, 0)); let i = 0; for (const p of partes) { out.set(p, i); i += p.length; } return out; };
async function hkdf(salt, ikm, info, bytes) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, bytes * 8));
}

/** Servidores de push conhecidos. Endereço fora desta lista não recebe nada (evita usar a função para chamar sites quaisquer). */
export const HOSTS_PUSH = /^https:\/\/(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)\//;
export const endpointValido = u => typeof u === 'string' && u.length <= 1000 && HOSTS_PUSH.test(u);

/** Chave VAPID privada a partir das duas partes em base64url: a pública (65 bytes, 04||x||y) e a privada (32 bytes). */
export async function importarVapid(publica, privada) {
  const pub = deB64url(publica), d = deB64url(privada);
  if (pub.length !== 65 || pub[0] !== 4 || d.length !== 32) throw new Error('Chaves VAPID malformadas: confira o par guardado no banco ou os secrets VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY.');
  const jwk = { kty: 'EC', crv: 'P-256', x: b64url(pub.slice(1, 33)), y: b64url(pub.slice(33)), d: b64url(d), ext: false };
  return { chave: await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']), publica: b64url(pub) };
}
/** Par de chaves VAPID novo (a função gera uma vez e guarda no banco). */
export async function gerarVapid() {
  const par = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', par.privateKey), pub = new Uint8Array(await crypto.subtle.exportKey('raw', par.publicKey));
  return { publica: b64url(pub), privada: jwk.d };
}
/** Confere se a chave privada é par da pública: assina um texto de teste e verifica com a pública. Nunca lança. */
export async function confereVapid(publica, privada) {
  try {
    const v = await importarVapid(publica, privada), txt = enc.encode('gaveta-confere-vapid');
    const ass = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, v.chave, txt);
    const pub = await crypto.subtle.importKey('raw', deB64url(publica), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    return await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, ass, txt);
  } catch { return false; }
}
/** JWT ES256 assinado com a chave VAPID. `aud` é a origem do servidor de push; vale por 12 horas. */
export async function jwtVapid(vapid, aud, sub, agora = Date.now()) {
  const cab = b64url(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))), corpo = b64url(enc.encode(JSON.stringify({ aud, exp: Math.floor(agora / 1000) + 12 * 3600, sub })));
  const ass = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, vapid.chave, enc.encode(cab + '.' + corpo)); // Web Crypto já devolve r||s, o formato do JWT
  return `${cab}.${corpo}.${b64url(ass)}`;
}

/** Cifra a carga para uma inscrição (RFC 8291, um registro só). Devolve os bytes do corpo do pedido. */
export async function cifrarCarga(texto, p256dh, auth) {
  const ua = deB64url(p256dh), segredo = deB64url(auth);
  if (ua.length !== 65 || segredo.length !== 16) throw new Error('Inscrição com chaves malformadas.');
  const par = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const as = new Uint8Array(await crypto.subtle.exportKey('raw', par.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', ua, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, par.privateKey, 256));
  const ikm = await hkdf(segredo, ecdh, junta(enc.encode('WebPush: info\0'), ua, as), 32);
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(sal, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16), nonce = await hkdf(sal, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const claro = junta(enc.encode(texto), new Uint8Array([2])); // 0x02 = último registro, sem enchimento
  if (claro.length > 3993) throw new Error('Carga grande demais para um aviso.');
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']), claro));
  const rs = new Uint8Array(4); new DataView(rs.buffer).setUint32(0, 4096);
  return junta(sal, rs, new Uint8Array([65]), as, ct);
}

/** Pedido HTTP pronto para o servidor de push: { url, init }. */
export async function montarPedido({ inscricao, texto, vapid, assunto, ttl = 12 * 3600, urgencia = 'normal' }) {
  if (!endpointValido(inscricao.endpoint)) throw new Error('Servidor de push desconhecido.');
  const jwt = await jwtVapid(vapid, new URL(inscricao.endpoint).origin, assunto);
  return { url: inscricao.endpoint, init: { method: 'POST', body: await cifrarCarga(texto, inscricao.p256dh, inscricao.auth), headers: {
    TTL: String(ttl), Urgency: urgencia, 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', Authorization: `vapid t=${jwt}, k=${vapid.publica}` } } };
}

/* ---------- Valores privados guardados no banco (tabela avisos_privado) ---------- */
/** Par VAPID no formato certo ({ publica, privada } em base64url) ou null. */
export const parValido = v => v && typeof v === 'object' && /^B[A-Za-z0-9_-]{86}$/.test(v.publica) && /^[A-Za-z0-9_-]{43}$/.test(v.privada) ? { publica: v.publica, privada: v.privada } : null;
/** Lê o que avisos_privado_ler() devolveu ({ segredo, vapid: texto JSON }) e descarta o que estiver fora do formato. */
export function lerPrivado(o) {
  const r = { segredo: '', vapid: null };
  if (!o || typeof o !== 'object') return r;
  if (typeof o.segredo === 'string' && /^[A-Za-z0-9_-]{32,200}$/.test(o.segredo)) r.segredo = o.segredo;
  let v = o.vapid; if (typeof v === 'string') { try { v = JSON.parse(v); } catch { v = null; } }
  r.vapid = parValido(v);
  return r;
}
/** Compara dois textos em tempo constante: compara os SHA-256 (sempre 32 bytes) inteiros, sem parar na primeira diferença. Vazio nunca vale. */
export async function iguais(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  const [x, y] = await Promise.all([a, b].map(async t => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(t)))));
  let d = 0;
  for (let i = 0; i < 32; i++) d |= x[i] ^ y[i];
  return d === 0;
}
