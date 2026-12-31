// Edge Function "enviar-avisos": manda os avisos da Gaveta que chegaram na hora.
// Chamada de três formas (a terceira só confere a configuração):
//  1. pelo agendamento do banco (pg_cron + pg_net), com o cabeçalho x-avisos-segredo igual ao secret AVISOS_SEGREDO;
//  2. pelo app, com o login da pessoa (botão "Mandar um aviso de teste agora"): manda só os avisos dela que já estão na hora;
//  3. pelo assistente de configuração, com { "diagnostico": true }: responde se os secrets existem e se as chaves VAPID formam um par.
// Ela nunca consegue ler os avisos: o texto chega cifrado com uma chave que só o aparelho tem, e segue assim até o celular.
// Segredos (Project Settings > Edge Functions > Secrets), nunca no código:
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (ex.: mailto:voce@exemplo.com), AVISOS_SEGREDO.
// O Supabase já fornece SUPABASE_URL e a chave secreta do projeto (SUPABASE_SECRET_KEYS ou SUPABASE_SERVICE_ROLE_KEY).
import { importarVapid, montarPedido, endpointValido, confereVapid } from './webpush.js';

const env = (k: string) => Deno.env.get(k) ?? '';
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const resposta = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

/** Chave secreta do projeto: o formato novo (SUPABASE_SECRET_KEYS, JSON com a chave "default") ou o antigo (service_role). */
function chaveSecreta(): string {
  try { const k = JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}'); if (k.default) return k.default; const v = Object.values(k)[0]; if (typeof v === 'string') return v; } catch { /* segue para o formato antigo */ }
  return env('SUPABASE_SECRET_KEY') || env('SUPABASE_SERVICE_ROLE_KEY');
}
const cabecalhos = (chave: string) => ({ apikey: chave, 'Content-Type': 'application/json', ...(chave.startsWith('eyJ') ? { Authorization: 'Bearer ' + chave } : {}) });

/** Compara sem vazar o tempo (evita adivinhar o segredo letra por letra). */
function iguais(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b); let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return d === 0 && a.length > 0;
}

async function rpc(nome: string, corpo: unknown) {
  const chave = chaveSecreta(), r = await fetch(`${env('SUPABASE_URL')}/rest/v1/rpc/${nome}`, { method: 'POST', headers: cabecalhos(chave), body: JSON.stringify(corpo), signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error(`Banco recusou ${nome} (${r.status}).`);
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

type Linha = { fila_id: number; endpoint: string; p256dh: string; auth: string; payload: string };

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (req.method !== 'POST') return resposta({ erro: 'Use POST.' }, 405);
  for (const k of ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT', 'AVISOS_SEGREDO']) if (!env(k)) return resposta({ erro: `Falta o secret ${k}.` }, 500);

  // Diagnóstico do assistente de configuração (tela config-avisos): só diz se os secrets estão certos. Não lê nem manda nada.
  let corpo: Record<string, unknown> = {};
  try { corpo = await req.clone().json(); } catch { /* corpo vazio ou sem JSON */ }
  if (corpo?.diagnostico === true) return resposta({ pronto: true, vapid: env('VAPID_PUBLIC_KEY'), par: await confereVapid(env('VAPID_PUBLIC_KEY'), env('VAPID_PRIVATE_KEY')) });

  let dono: string | null = null;
  if (!iguais(req.headers.get('x-avisos-segredo') || '', env('AVISOS_SEGREDO'))) {
    dono = await usuario(req);
    if (!dono) return resposta({ erro: 'Não autorizado.' }, 401);
  }

  const vapid = await importarVapid(env('VAPID_PUBLIC_KEY'), env('VAPID_PRIVATE_KEY'));
  const linhas: Linha[] = await rpc('push_pegar', dono ? { p_limite: 5, p_user: dono } : { p_limite: 300 }) || [];
  const mortas: string[] = []; let enviados = 0, falhas = 0;

  // Manda de 10 em 10 para não estourar o tempo da função.
  for (let i = 0; i < linhas.length; i += 10) {
    await Promise.all(linhas.slice(i, i + 10).map(async l => {
      if (!endpointValido(l.endpoint)) { mortas.push(l.endpoint); return; }
      try {
        const { url, init } = await montarPedido({ inscricao: l, texto: l.payload, vapid, assunto: env('VAPID_SUBJECT'), urgencia: 'normal' });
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
});
