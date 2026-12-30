// Trava com digital: validação da chave `trava`, PIN (hash PBKDF2 com sal), tentativas e conferência da resposta do WebAuthn.
// Puro (sem DOM), testável no Node. O PIN nunca é guardado em claro: só o hash, dentro do cofre cifrado.
const enc = new TextEncoder();
export const MINUTOS = [0, 1, 5];                 // 0 = assim que o app sai da tela
export const MAX_TENTATIVAS = 5;                  // errou 5 vezes: sai da conta e pede a senha completa
export const PIN_ITER = 300000;                   // lento de propósito, mas rápido o bastante no celular
const B64 = /^[A-Za-z0-9+/]+={0,2}$/, B64URL = /^[A-Za-z0-9_-]+$/;

export const PADRAO = () => ({ ativa: false, minutos: 1, credId: '', pinHash: '', pinSal: '', usaDigital: false });

/** Só as chaves do módulo, validadas. Sem PIN válido a trava fica desligada; sem credencial, a digital também. */
export function normaliza(o) {
  const t = o?.trava && typeof o.trava === 'object' ? o.trava : {}, out = PADRAO();
  if (MINUTOS.includes(t.minutos)) out.minutos = t.minutos;
  if (typeof t.credId === 'string' && t.credId.length <= 1400 && B64URL.test(t.credId)) out.credId = t.credId;
  if (typeof t.pinHash === 'string' && t.pinHash.length === 44 && B64.test(t.pinHash) && typeof t.pinSal === 'string' && t.pinSal.length === 24 && B64.test(t.pinSal)) { out.pinHash = t.pinHash; out.pinSal = t.pinSal; }
  out.ativa = t.ativa === true && !!out.pinHash;
  out.usaDigital = t.usaDigital === true && !!out.credId;
  return { trava: out };
}

/* ---------- Base64 (padrão e para endereço) ---------- */
export function b64(buf) { const a = buf instanceof Uint8Array ? buf : new Uint8Array(buf); let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(s); }
export const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export const b64url = buf => b64(buf).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64url = s => unb64(String(s).replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((String(s).length + 3) % 4));

/* ---------- PIN ---------- */
export const pinFormato = p => /^\d{6}$/.test(String(p));
/** PIN fácil demais: tudo igual, sequência (123456, 654321) ou par repetido (121212). */
export function pinFraco(p) {
  const d = [...String(p)].map(Number), passo = d[1] - d[0];
  if (d.every(x => x === d[0])) return true;
  if (Math.abs(passo) === 1 && d.every((x, i) => i === 0 || x - d[i - 1] === passo)) return true;
  if (String(p) === String(p).slice(0, 2).repeat(3) || String(p) === String(p).slice(0, 3).repeat(2)) return true;
  return false;
}
export function validaPin(p, repete) {
  if (!pinFormato(p)) throw new Error('O PIN tem exatamente 6 números.');
  if (pinFraco(p)) throw new Error('Esse PIN é fácil de adivinhar. Evite números iguais, sequências como 123456 e repetições como 121212.');
  if (repete != null && repete !== p) throw new Error('Os dois PINs estão diferentes.');
  return p;
}
async function derivaPin(pin, sal, iter = PIN_ITER) {
  const base = await crypto.subtle.importKey('raw', enc.encode('prumo/pin|' + pin), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: iter }, base, 256));
}
/** Hash novo, com sal aleatório de 16 bytes. Devolve { pinHash, pinSal } em base64. */
export async function hashPin(pin, iter = PIN_ITER) {
  validaPin(pin); const sal = crypto.getRandomValues(new Uint8Array(16));
  return { pinHash: b64(await derivaPin(pin, sal, iter)), pinSal: b64(sal) };
}
/** Confere o PIN contra o hash guardado, comparando todos os bytes (sem sair no primeiro diferente). */
export async function confereHash(pin, pinHash, pinSal, iter = PIN_ITER) {
  if (!pinFormato(pin) || !pinHash || !pinSal) return false;
  const a = await derivaPin(String(pin), unb64(pinSal), iter), b = unb64(pinHash);
  if (a.length !== b.length) return false;
  let x = 0; for (let i = 0; i < a.length; i++) x |= a[i] ^ b[i];
  return x === 0;
}

/* ---------- Tentativas ---------- */
/** Conta um erro. `fim` diz que acabaram as tentativas e a sessão deve ser encerrada. */
export function erro(n) { const e = Math.min(MAX_TENTATIVAS, (n | 0) + 1); return { erros: e, restam: MAX_TENTATIVAS - e, fim: e >= MAX_TENTATIVAS }; }
export const restamTexto = r => r === 1 ? 'Resta 1 tentativa; se errar de novo, o app sai da conta e pede a senha.' : `Restam ${r} tentativas.`;

/* ---------- Extensão PRF ---------- */
/**
 * O que o cadastro diz da PRF: true (o aparelho confirmou ou já devolveu a saída) ou null (não dá para saber ainda).
 * Nunca false no cadastro: alguns aparelhos (como o Samsung Pass) não respondem no cadastro e respondem no primeiro pedido da digital.
 */
export function prfNoCadastro(r) { const p = r?.prf; return p?.enabled === true || !!p?.results?.first ? true : null; }

/* ---------- Tempo fora da tela ---------- */
/** Diz se o app deve trancar ao voltar. `graca`: o app foi para trás para escolher um arquivo ou usar a câmera (espera pelo menos 1 minuto). */
export function deveTrancar(minutos, foraMs, graca = false) {
  const lim = (graca ? Math.max(1, minutos) : minutos) * 60000;
  return foraMs >= lim;
}

/* ---------- Conferência da resposta do WebAuthn (sem servidor, tudo no aparelho) ---------- */
/**
 * authData: bytes do autenticador; cliente: bytes do clientDataJSON; esperado: { desafio (b64url), origem, rpIdHash (bytes do SHA-256 do rpId) }.
 * Exige verificação do usuário (bit UV): digital, rosto ou o bloqueio de tela do aparelho.
 */
export function confereAssercao(authData, cliente, esperado) {
  const a = new Uint8Array(authData); if (a.length < 37) return 'Resposta da digital incompleta.';
  let c; try { c = JSON.parse(new TextDecoder().decode(cliente)); } catch { return 'Resposta da digital ilegível.'; }
  if (c.type !== 'webauthn.get') return 'Resposta da digital de outro tipo.';
  if (c.challenge !== esperado.desafio) return 'A resposta não corresponde a este pedido.';
  if (c.origin !== esperado.origem) return 'A resposta veio de outro endereço.';
  const r = new Uint8Array(esperado.rpIdHash); for (let i = 0; i < 32; i++) if (a[i] !== r[i]) return 'A digital é de outro site.';
  if (!(a[32] & 0x04)) return 'O aparelho não confirmou que é você (sem digital, rosto ou bloqueio de tela).';
  return '';
}
