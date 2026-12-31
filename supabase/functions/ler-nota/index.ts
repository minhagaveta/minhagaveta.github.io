// @ts-nocheck
// Edge Function "ler-nota" da Gaveta: busca a página de consulta da nota fiscal (NFC-e) no site da Secretaria da Fazenda e devolve o HTML.
// Existe só porque o navegador não pode pedir essa página direto (CORS). Não guarda nada, não registra o endereço e não lê o conteúdo:
// o app recebe a página e lê os itens no aparelho. Aceita só endereços https das Fazendas (gov.br) e só com o login de uma pessoa.
// Publicar com "Verify JWT" desligado: a própria função confere o login (assim funciona com as chaves novas e as antigas do Supabase).

const env = (k: string) => Deno.env.get(k) ?? '';
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const resposta = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const MAX = 1_500_000;

/** Igual a siteDaFazenda de js/mercado-calc.js: https, sem usuário, senha nem porta, em gov.br, num host de Fazenda. */
function siteDaFazenda(url: string) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && !u.username && !u.password && !u.port && /\.gov\.br$/.test(u.hostname) && /(^|\.)(fazenda|sefaz|sef|set|sefa|sefin|sefaz-?\w*|economia|fazenda\w*|nfce|nfe|dfe|receita|sefanet)\./.test(u.hostname + '.');
  } catch { return false; }
}
function chaveSecreta(): string {
  try { const k = JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}'); if (k.default) return k.default; const v = Object.values(k)[0]; if (typeof v === 'string') return v; } catch { /* formato antigo */ }
  return env('SUPABASE_SECRET_KEY') || env('SUPABASE_SERVICE_ROLE_KEY');
}
async function logado(req: Request) {
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token.startsWith('eyJ')) return false;
  const r = await fetch(`${env('SUPABASE_URL')}/auth/v1/user`, { headers: { apikey: chaveSecreta(), Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) { await r.body?.cancel(); return false; }
  const u = await r.json(); return typeof u?.id === 'string';
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (req.method !== 'POST') return resposta({ erro: 'Use POST.' }, 405);
  try {
    if (!await logado(req)) return resposta({ erro: 'Entre na Gaveta para buscar a nota.' }, 401);
    let url = ''; try { url = String((await req.json())?.url || ''); } catch { /* sem corpo */ }
    if (url.length > 2000 || !siteDaFazenda(url)) return resposta({ erro: 'Este endereço não é de consulta de nota fiscal de uma Secretaria da Fazenda.' }, 400);
    // Segue até 3 redirecionamentos, cada um conferido de novo (a nota nunca leva a outro site).
    for (let i = 0; i < 4; i++) {
      const r = await fetch(url, { redirect: 'manual', headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Mobile Safari/537.36', Accept: 'text/html,application/xhtml+xml', 'Accept-Language': 'pt-BR,pt;q=0.9' }, signal: AbortSignal.timeout(15000) });
      if (r.status >= 300 && r.status < 400 && r.headers.get('location')) {
        await r.body?.cancel(); const prox = new URL(r.headers.get('location')!, url).href;
        if (!siteDaFazenda(prox)) return resposta({ erro: 'O site da Fazenda mandou para outro endereço.' }, 502);
        url = prox; continue;
      }
      if (!r.ok) { await r.body?.cancel(); return resposta({ erro: `o site da Fazenda respondeu ${r.status}` }, 502); }
      const buf = new Uint8Array(await r.arrayBuffer()); if (buf.length > MAX) return resposta({ erro: 'a página da nota veio grande demais' }, 502);
      const tipo = r.headers.get('content-type') || '', cs = /charset=([\w-]+)/i.exec(tipo)?.[1] || (/<meta[^>]+charset=["']?([\w-]+)/i.exec(new TextDecoder('latin1').decode(buf.slice(0, 4000)))?.[1]) || 'utf-8';
      let html; try { html = new TextDecoder(cs).decode(buf); } catch { html = new TextDecoder('utf-8').decode(buf); }
      return resposta({ html });
    }
    return resposta({ erro: 'redirecionamentos demais' }, 502);
  } catch (e) {
    return resposta({ erro: (e as Error).name === 'TimeoutError' ? 'o site da Fazenda demorou demais' : 'não deu para falar com o site da Fazenda' }, 502);
  }
});
