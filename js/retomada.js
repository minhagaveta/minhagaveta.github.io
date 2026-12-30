// Continuar conectado por um tempo (LOCK_MINUTES, 45 minutos), mesmo recarregando a página.
// Ao entrar, o app cria uma chave AES-GCM NÃO exportável e guarda o objeto da chave no IndexedDB deste aparelho: o navegador
// usa a chave, mas não deixa ninguém ler os bytes dela. Com ela, cifra o pacote que reabre o cofre (o mesmo que a trava monta para a
// digital: e-mail, chave do cofre, marca da senha e, com a nuvem, a chave de autenticação). O texto cifrado, a data de expiração e o
// id da chave ficam no sessionStorage, que some ao fechar a aba ou o app e sobrevive a recarregar. Nada fica em claro.
// Funciona no Node com lojas na memória (usar()), para os testes.
const K = 'gaveta.sessao', BANCO = 'gaveta-sessao', LOJA = 'chaves';
const enc = new TextEncoder(), dec = new TextDecoder();
const ID = /^[A-Za-z0-9_-]{22}$/, B64 = /^[A-Za-z0-9+/]+={0,2}$/, TELA = /^[a-z0-9-]{1,40}$/;
export const AVISO_MS = 5 * 60000; // o aviso aparece 5 minutos antes do fim

/* ---------- Onde guardar ---------- */
/** Loja de chaves no IndexedDB: { id, chave (CryptoKey), exp } por registro. */
function lojaIdb() {
  let db = null;
  const abre = () => db ||= new Promise((ok, erro) => {
    const r = indexedDB.open(BANCO, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(LOJA, { keyPath: 'id' });
    r.onsuccess = () => ok(r.result); r.onerror = () => { db = null; erro(r.error); };
  });
  const tx = async (modo, f) => { const d = await abre(); return new Promise((ok, erro) => { const t = d.transaction(LOJA, modo), r = f(t.objectStore(LOJA)); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => erro(t.error); }); };
  return { get: id => tx('readonly', s => s.get(id)), put: v => tx('readwrite', s => s.put(v)), del: id => tx('readwrite', s => s.delete(id)), todas: () => tx('readonly', s => s.getAll()) };
}
let chaves = null, aba = null;
/** Troca as lojas (testes): `chaves` como a do IndexedDB e `sessao` com getItem/setItem/removeItem. */
export function usar(o) { chaves = o.chaves; aba = o.sessao; fila = Promise.resolve(); }
const ch = () => chaves ||= lojaIdb();
const ss = () => aba || globalThis.sessionStorage;
// Uma operação por vez: renovar e atualizar leem e regravam o mesmo pacote.
let fila = Promise.resolve();
const emFila = f => { const p = fila.then(f, f); fila = p.catch(() => {}); return p; };

/* ---------- Cifra ---------- */
const b64 = a => { let s = ''; for (const x of a) s += String.fromCharCode(x); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const aad = id => enc.encode(`gaveta|sessao|1|${id}`);
async function selar(chave, id, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return { iv: b64(iv), ct: b64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad(id) }, chave, enc.encode(JSON.stringify(obj))))) };
}
const abrirCaixa = async (chave, c) => JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(c.iv), additionalData: aad(c.id) }, chave, unb64(c.ct))));

/* ---------- Tempo ---------- */
/** 'ok', 'aviso' (faltam 5 minutos ou menos) ou 'fim'. */
export function situacao(exp, agora = Date.now()) { if (!exp || agora >= exp) return 'fim'; return exp - agora <= AVISO_MS ? 'aviso' : 'ok'; }
/** Tempo que falta, como no relógio: '5:00', '0:09'. */
export function contagem(ms) { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
/** Horário do fim, 'HH:MM'. */
export const horario = exp => new Date(exp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

/* ---------- Pacote ---------- */
function caixa() {
  let c; try { c = JSON.parse(ss()?.getItem(K) || 'null'); } catch { return null; }
  return c && c.v === 1 && ID.test(c.id) && Number.isSafeInteger(c.exp) && B64.test(c.iv) && B64.test(c.ct) && c.ct.length < 20000 ? c : null;
}
/** Expiração do pacote guardado nesta aba (0 se não houver). Só para mostrar; quem vale é a de dentro do pacote cifrado. */
export const expiraEm = () => caixa()?.exp || 0;
const limpa = d => ({ pack: d.pack, tela: TELA.test(d.tela || '') ? d.tela : '', espaco: typeof d.espaco === 'string' ? d.espaco.slice(0, 80) : '', erros: Math.min(4, Math.max(0, d.erros | 0)) });

async function apagaJa() {
  const c = caixa(); try { ss()?.removeItem(K); } catch { /* nada a apagar */ }
  if (c) { try { await ch().del(c.id); } catch { /* chave já foi embora */ } }
}
/** Apaga o pacote desta aba e a chave dele no IndexedDB. */
export const apagar = () => emFila(apagaJa);

/** Começa um pacote novo (ao entrar). `dados`: { pack, tela, espaco }. Devolve a expiração. */
export const guardar = (dados, validadeMs, agora = Date.now()) => emFila(async () => {
  await apagaJa(); limparVencidas(agora).catch(() => {});
  const id = b64(crypto.getRandomValues(new Uint8Array(16))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), exp = agora + validadeMs;
  const chave = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  await ch().put({ id, chave, exp });
  ss().setItem(K, JSON.stringify({ v: 1, id, exp, ...await selar(chave, id, { v: 1, ...limpa(dados), exp }) }));
  return exp;
});

/** Abre o pacote sem filas (para quem já está dentro da fila). Expirado, adulterado ou sem chave: apaga e devolve null. */
async function abreJa(agora) {
  const c = caixa(); if (!c) return null;
  if (c.exp <= agora) { await apagaJa(); return null; }
  let d = null;
  try { const r = await ch().get(c.id); if (r?.chave) d = await abrirCaixa(r.chave, c); } catch { d = null; }
  if (!d || d.v !== 1 || d.exp !== c.exp || d.exp <= agora || !d.pack || typeof d.pack !== 'object') { await apagaJa(); return null; }
  return { ...limpa(d), exp: d.exp, id: c.id };
}
/** Pacote válido desta aba ({ pack, tela, espaco, erros, exp }) ou null. */
export const abrir = (agora = Date.now()) => emFila(async () => { const d = await abreJa(agora); if (d) delete d.id; return d; });

async function regrava(d, mudanca, exp) {
  const r = await ch().get(d.id); if (!r?.chave) return 0;
  const novo = { v: 1, ...limpa({ ...d, ...mudanca }), exp };
  if (exp !== r.exp) await ch().put({ ...r, exp });
  ss().setItem(K, JSON.stringify({ v: 1, id: d.id, exp, ...await selar(r.chave, d.id, novo) }));
  return exp;
}
/** "Continuar conectado": a validade volta a contar do zero. Devolve a nova expiração (0 se não havia pacote). */
export const renovar = (validadeMs, agora = Date.now()) => emFila(async () => { const d = await abreJa(agora); return d ? regrava(d, {}, agora + validadeMs) : 0; });
/** Atualiza a tela, o espaço (pessoal ou grupo) ou os erros de PIN sem mudar a validade. */
export const atualizar = (mudanca, agora = Date.now()) => emFila(async () => { const d = await abreJa(agora); return d ? regrava(d, mudanca, d.exp) : 0; });

/** Apaga as chaves vencidas que ficaram no IndexedDB (de abas já fechadas). */
export async function limparVencidas(agora = Date.now()) {
  const atual = caixa()?.id;
  for (const r of await ch().todas()) if (r?.id !== atual && !(r?.exp > agora)) await ch().del(r.id);
}
