// @ts-nocheck
// Edge Function "enviar-avisos" da Gaveta em ARQUIVO ÚNICO, para colar no editor do painel do Supabase.
// Gerado por supabase/gerar-arquivo-unico.mjs a partir de index.ts e webpush.js. Não edite aqui: edite os originais e gere de novo.

/* ======================== webpush.js ======================== */
// Web Push sem bibliotecas: VAPID (RFC 8292) e cifra da carga aes128gcm (RFC 8291), só com Web Crypto.
// Roda no Deno (Edge Function do Supabase) e no Node 20+ (testes). Não guarda nada.
const enc = new TextEncoder();

const b64url = buf => { const a = new Uint8Array(buf); let s = ''; for (const x of a) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const deB64url = s => { const t = String(s).replace(/-/g, '+').replace(/_/g, '/'); return Uint8Array.from(atob(t + '='.repeat((4 - t.length % 4) % 4)), c => c.charCodeAt(0)); };
const junta = (...partes) => { const out = new Uint8Array(partes.reduce((n, p) => n + p.length, 0)); let i = 0; for (const p of partes) { out.set(p, i); i += p.length; } return out; };
async function hkdf(salt, ikm, info, bytes) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, bytes * 8));
}

/** Servidores de push conhecidos. Endereço fora desta lista não recebe nada (evita usar a função para chamar sites quaisquer). */
const HOSTS_PUSH = /^https:\/\/(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)\//;
const endpointValido = u => typeof u === 'string' && u.length <= 1000 && HOSTS_PUSH.test(u);

/** Chave VAPID privada a partir das duas partes em base64url: a pública (65 bytes, 04||x||y) e a privada (32 bytes). */
async function importarVapid(publica, privada) {
  const pub = deB64url(publica), d = deB64url(privada);
  if (pub.length !== 65 || pub[0] !== 4 || d.length !== 32) throw new Error('Chaves VAPID malformadas: confira o par guardado no banco ou os secrets VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY.');
  const jwk = { kty: 'EC', crv: 'P-256', x: b64url(pub.slice(1, 33)), y: b64url(pub.slice(33)), d: b64url(d), ext: false };
  return { chave: await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']), publica: b64url(pub) };
}
/** Par de chaves VAPID novo (a função gera uma vez e guarda no banco). */
async function gerarVapid() {
  const par = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', par.privateKey), pub = new Uint8Array(await crypto.subtle.exportKey('raw', par.publicKey));
  return { publica: b64url(pub), privada: jwk.d };
}
/** Confere se a chave privada é par da pública: assina um texto de teste e verifica com a pública. Nunca lança. */
async function confereVapid(publica, privada) {
  try {
    const v = await importarVapid(publica, privada), txt = enc.encode('gaveta-confere-vapid');
    const ass = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, v.chave, txt);
    const pub = await crypto.subtle.importKey('raw', deB64url(publica), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    return await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, ass, txt);
  } catch { return false; }
}
/** JWT ES256 assinado com a chave VAPID. `aud` é a origem do servidor de push; vale por 12 horas. */
async function jwtVapid(vapid, aud, sub, agora = Date.now()) {
  const cab = b64url(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))), corpo = b64url(enc.encode(JSON.stringify({ aud, exp: Math.floor(agora / 1000) + 12 * 3600, sub })));
  const ass = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, vapid.chave, enc.encode(cab + '.' + corpo)); // Web Crypto já devolve r||s, o formato do JWT
  return `${cab}.${corpo}.${b64url(ass)}`;
}

/** Cifra a carga para uma inscrição (RFC 8291, um registro só). Devolve os bytes do corpo do pedido. */
async function cifrarCarga(texto, p256dh, auth) {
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
async function montarPedido({ inscricao, texto, vapid, assunto, ttl = 12 * 3600, urgencia = 'normal' }) {
  if (!endpointValido(inscricao.endpoint)) throw new Error('Servidor de push desconhecido.');
  const jwt = await jwtVapid(vapid, new URL(inscricao.endpoint).origin, assunto);
  return { url: inscricao.endpoint, init: { method: 'POST', body: await cifrarCarga(texto, inscricao.p256dh, inscricao.auth), headers: {
    TTL: String(ttl), Urgency: urgencia, 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', Authorization: `vapid t=${jwt}, k=${vapid.publica}` } } };
}

/* ---------- Valores privados guardados no banco (tabela avisos_privado) ---------- */
/** Par VAPID no formato certo ({ publica, privada } em base64url) ou null. */
const parValido = v => v && typeof v === 'object' && /^B[A-Za-z0-9_-]{86}$/.test(v.publica) && /^[A-Za-z0-9_-]{43}$/.test(v.privada) ? { publica: v.publica, privada: v.privada } : null;
/** Lê o que avisos_privado_ler() devolveu ({ segredo, vapid: texto JSON }) e descarta o que estiver fora do formato. */
function lerPrivado(o) {
  const r = { segredo: '', vapid: null };
  if (!o || typeof o !== 'object') return r;
  if (typeof o.segredo === 'string' && /^[A-Za-z0-9_-]{32,200}$/.test(o.segredo)) r.segredo = o.segredo;
  let v = o.vapid; if (typeof v === 'string') { try { v = JSON.parse(v); } catch { v = null; } }
  r.vapid = parValido(v);
  return r;
}
/** Compara dois textos em tempo constante: compara os SHA-256 (sempre 32 bytes) inteiros, sem parar na primeira diferença. Vazio nunca vale. */
async function iguais(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  const [x, y] = await Promise.all([a, b].map(async t => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(t)))));
  let d = 0;
  for (let i = 0; i < 32; i++) d |= x[i] ^ y[i];
  return d === 0;
}

/* ======================== index.ts ======================== */
// Edge Function "enviar-avisos": manda os avisos da Gaveta que chegaram na hora.
// Chamada de três formas:
//  1. pelo agendamento do banco (pg_cron + pg_net), com o cabeçalho x-avisos-segredo igual ao segredo que o próprio banco criou;
//  2. pelo app, com o login da pessoa (botão "Mandar um aviso de teste agora"): manda só os avisos dela que já estão na hora;
//  3. sem login, com { "iniciar": true } (botão "Testar agora" do assistente e a primeira rodada do agendamento): cria as chaves
//     VAPID se ainda não existirem, publica a pública em app_config e responde se está tudo pronto. Nunca devolve nada secreto.
//     { "diagnostico": true } responde o mesmo sem criar nada.
// Ela nunca consegue ler os avisos: o texto chega cifrado com uma chave que só o aparelho tem, e segue assim até o celular.
// Nenhum segredo é copiado por pessoas: o segredo do agendamento nasce no banco (supabase/notificacoes.sql) e o par VAPID nasce
// aqui, na primeira chamada; os dois ficam na tabela privada avisos_privado, lida só com a chave do servidor.
// O Supabase já fornece SUPABASE_URL e a chave do servidor (SUPABASE_SECRET_KEYS ou SUPABASE_SERVICE_ROLE_KEY).
// Compatibilidade com a configuração antiga: se existirem os secrets VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY, valem eles;
// se existir AVISOS_SEGREDO, ele também abre o agendamento. VAPID_SUBJECT é opcional.

const ASSUNTO = 'mailto:gaveta.financeira@gmail.com';
const env = (k: string) => Deno.env.get(k) ?? '';
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const resposta = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const SEM_SQL = 'O banco ainda não tem a parte dos avisos (tabela avisos_privado e suas funções). Rode o SQL do passo 1 e teste de novo.';

/** Chave secreta do projeto: o formato novo (SUPABASE_SECRET_KEYS, JSON com a chave "default") ou o antigo (service_role). */
function chaveSecreta(): string {
  try { const k = JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}'); if (k.default) return k.default; const v = Object.values(k)[0]; if (typeof v === 'string') return v; } catch { /* segue para o formato antigo */ }
  return env('SUPABASE_SECRET_KEY') || env('SUPABASE_SERVICE_ROLE_KEY');
}
const cabecalhos = (chave: string) => ({ apikey: chave, 'Content-Type': 'application/json', ...(chave.startsWith('eyJ') ? { Authorization: 'Bearer ' + chave } : {}) });

async function rpc(nome: string, corpo: unknown) {
  const chave = chaveSecreta(), r = await fetch(`${env('SUPABASE_URL')}/rest/v1/rpc/${nome}`, { method: 'POST', headers: cabecalhos(chave), body: JSON.stringify(corpo), signal: AbortSignal.timeout(10000) });
  if (!r.ok) { await r.body?.cancel(); throw Object.assign(new Error(r.status === 404 ? SEM_SQL : `Banco recusou ${nome} (${r.status}).`), { semSql: r.status === 404 }); }
  const t = await r.text(); return t ? JSON.parse(t) : null;
}

/** Id da pessoa dona do login (para o aviso de teste). */
async function usuario(req: Request): Promise<string | null> {
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token.startsWith('eyJ')) return null;
  const r = await fetch(`${env('SUPABASE_URL')}/auth/v1/user`, { headers: { apikey: chaveSecreta(), Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) return null;
  const u = await r.json(); return typeof u?.id === 'string' ? u.id : null;
}

type Par = { publica: string; privada: string };
type Linha = { fila_id: number; endpoint: string; p256dh: string; auth: string; payload: string };

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (req.method !== 'POST') return resposta({ erro: 'Use POST.' }, 405);
  if (!env('SUPABASE_URL') || !chaveSecreta()) return resposta({ erro: 'A função não recebeu o endereço do projeto nem a chave do servidor (o Supabase fornece os dois sozinho).' }, 500);

  // Valores privados (segredo do agendamento e par VAPID), lidos uma vez por chamada e só quando precisa.
  let lido: { segredo: string; vapid: Par | null } | null = null;
  const privado = async () => lido ??= lerPrivado(await rpc('avisos_privado_ler', {}));
  const parDasVariaveis = (): Par | null => env('VAPID_PUBLIC_KEY') && env('VAPID_PRIVATE_KEY') ? { publica: env('VAPID_PUBLIC_KEY'), privada: env('VAPID_PRIVATE_KEY') } : null;

  /**
   * Par VAPID que vale. 'ler': só o que existe. 'garantir': cria e guarda se não existir. 'iniciar': também publica a pública em app_config.
   * Duas chamadas ao mesmo tempo: o banco guarda só o primeiro par (on conflict do nothing) e devolve o que ficou; as duas usam esse.
   */
  async function chaves(modo: 'ler' | 'garantir' | 'iniciar'): Promise<(Par & { origem: string }) | null> {
    const v = parDasVariaveis();
    if (v) { if (modo === 'iniciar' && parValido(v)) await rpc('avisos_publicar_chave', { p_publica: v.publica }); return { ...v, origem: 'variaveis' }; }
    const p = await privado();
    if (p.vapid && modo !== 'iniciar') return { ...p.vapid, origem: 'banco' };
    if (modo === 'ler') return null;
    const novo = p.vapid || await gerarVapid();
    const valendo = parValido(await rpc('avisos_vapid_guardar', { p_publica: novo.publica, p_privada: novo.privada }));
    if (!valendo) throw new Error('O banco devolveu um par de chaves fora do formato.');
    lido = { ...p, vapid: valendo };
    return { ...valendo, origem: 'banco' };
  }

  let corpo: Record<string, unknown> = {};
  try { corpo = await req.clone().json(); } catch { /* corpo vazio ou sem JSON */ }

  try {
    // Iniciar ou conferir (assistente e primeira rodada do agendamento): responde só o que é público.
    if (corpo?.iniciar === true || corpo?.diagnostico === true) {
      const v = await chaves(corpo.iniciar === true ? 'iniciar' : 'ler'), p = await privado();
      return resposta({ pronto: !!v, vapid: v?.publica || '', par: v ? await confereVapid(v.publica, v.privada) : false, origem: v?.origem || '', segredo: !!(p.segredo || env('AVISOS_SEGREDO')) });
    }

    // Autorização: o segredo do agendamento (o do banco ou o secret antigo) ou o login de uma pessoa.
    let dono: string | null = null;
    const dado = req.headers.get('x-avisos-segredo') || '';
    const agenda = !!dado && (await iguais(dado, env('AVISOS_SEGREDO')) || await iguais(dado, (await privado()).segredo));
    if (!agenda) {
      dono = await usuario(req);
      if (!dono) return resposta({ erro: 'Não autorizado.' }, 401);
    }

    const par = await chaves('garantir');
    const vapid = await importarVapid(par!.publica, par!.privada), assunto = env('VAPID_SUBJECT') || ASSUNTO;
    const linhas: Linha[] = await rpc('push_pegar', dono ? { p_limite: 5, p_user: dono } : { p_limite: 300 }) || [];
    const mortas: string[] = []; let enviados = 0, falhas = 0;

    // Manda de 10 em 10 para não estourar o tempo da função.
    for (let i = 0; i < linhas.length; i += 10) {
      await Promise.all(linhas.slice(i, i + 10).map(async l => {
        if (!endpointValido(l.endpoint)) { mortas.push(l.endpoint); return; }
        try {
          const { url, init } = await montarPedido({ inscricao: l, texto: l.payload, vapid, assunto, urgencia: 'normal' });
          const r = await fetch(url, { ...init, signal: AbortSignal.timeout(10000) });
          if (r.status === 404 || r.status === 410) mortas.push(l.endpoint);      // inscrição que não existe mais
          else if (r.ok) enviados++;
          else { falhas++; console.error(`push recusado: ${r.status} ${new URL(url).host}`); }
          await r.body?.cancel();
        } catch (e) { falhas++; console.error(`falha no envio: ${(e as Error).message}`); }
      }));
    }
    if (mortas.length) await rpc('push_apagar_inscricoes', { p_endpoints: [...new Set(mortas)] });
    return resposta({ enviados, falhas, apagadas: new Set(mortas).size });
  } catch (e) {
    console.error(`erro: ${(e as Error).message}`);
    return resposta({ erro: (e as Error).message, codigo: (e as { semSql?: boolean }).semSql ? 'sem-sql' : 'erro' }, 500);
  }
});
