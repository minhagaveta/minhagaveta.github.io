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
import { importarVapid, montarPedido, endpointValido, confereVapid, gerarVapid, iguais, lerPrivado, parValido } from './webpush.js';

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
