// Cálculos do assistente de configuração dos avisos (tela config-avisos) e da oferta de avisos ao instalar o app.
// Puro (sem DOM), testável no Node. Nada daqui grava no aparelho nem vai para a rede.
// As chaves geradas aqui ficam só na memória da tela: a privada e o segredo vão, por copiar e colar, só para o painel do Supabase.

export const CHAVE_CONFIG = 'vapid_public_key';
export const DIAS_REOFERTA = 14, MAX_OFERTAS = 2;
export const ASSUNTO = 'mailto:gaveta.financeira@gmail.com';

/* ---------- Chaves VAPID (o mesmo formato de supabase/functions/enviar-avisos/webpush.js) ---------- */
export const b64url = buf => { const a = new Uint8Array(buf); let s = ''; for (const x of a) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
/** Par novo: pública = 65 bytes (04||x||y) e privada = o valor d de 32 bytes, ambos em base64url. */
export async function gerarChavesVapid() {
  const par = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', par.privateKey), pub = new Uint8Array(await crypto.subtle.exportKey('raw', par.publicKey));
  return { publica: b64url(pub), privada: jwk.d };
}
/** Segredo do agendamento (AVISOS_SEGREDO): 32 bytes aleatórios em base64url (43 caracteres). */
export const novoSegredo = () => b64url(crypto.getRandomValues(new Uint8Array(32)));

export const publicaValida = t => typeof t === 'string' && /^B[A-Za-z0-9_-]{86}$/.test(t);
export const privadaValida = t => typeof t === 'string' && /^[A-Za-z0-9_-]{43}$/.test(t);
export const segredoValido = t => typeof t === 'string' && /^[A-Za-z0-9_-]{32,128}$/.test(t);

/* ---------- Projeto do Supabase ---------- */
/** Código do projeto a partir de SUPABASE_URL (https://CODIGO.supabase.co). '' se não for um endereço do Supabase. */
export function refDoProjeto(url) { const m = /^https:\/\/([a-z0-9]{10,40})\.supabase\.co\/?$/.exec(String(url || '').trim()); return m ? m[1] : ''; }
/** Páginas do painel, já no projeto certo. */
export function linksPainel(ref) {
  const p = `https://supabase.com/dashboard/project/${ref}`;
  return { sql: `${p}/sql/new`, funcoes: `${p}/functions`, secrets: `${p}/functions/secrets` };
}

/* ---------- SQL único para colar no SQL Editor ---------- */
/** Texto entre aspas simples para o SQL (aspas internas dobradas). */
export const sqlTexto = s => `'${String(s).replace(/'/g, "''")}'`;
/** Grava (ou troca) um segredo do Vault pelo nome, sem erro se ele já existir. */
const segredoVault = (nome, valor) => `do $gaveta$ begin
  if exists (select 1 from vault.secrets where name = ${sqlTexto(nome)}) then
    perform vault.update_secret((select id from vault.secrets where name = ${sqlTexto(nome)}), ${sqlTexto(valor)}, ${sqlTexto(nome)});
  else
    perform vault.create_secret(${sqlTexto(valor)}, ${sqlTexto(nome)});
  end if;
end $gaveta$;`;
/**
 * Monta o SQL que o dono cola uma vez: segredos no Vault (endereço do projeto e AVISOS_SEGREDO), todo o notificacoes.sql
 * (tabelas, regras de acesso, funções, app_config e o agendamento a cada 5 minutos) e a chave pública em app_config.
 * Pode ser executado de novo. Lança se algum valor estiver fora do formato (nada estranho entra no SQL).
 */
export function montarSql({ url, publica, segredo, base }) {
  const ref = refDoProjeto(url);
  if (!ref) throw new Error('O endereço da nuvem em js/config.js não parece um projeto do Supabase.');
  if (!publicaValida(publica)) throw new Error('Chave pública fora do formato. Gere as chaves de novo.');
  if (!segredoValido(segredo)) throw new Error('Segredo fora do formato. Gere as chaves de novo.');
  if (typeof base !== 'string' || !base.includes('create table if not exists public.app_config') || !base.includes('cron.schedule')) throw new Error('Não consegui ler o supabase/notificacoes.sql. Recarregue a página e tente de novo.');
  return [
    '-- Gaveta: configuração dos avisos com o app fechado. Gerado pelo assistente (tela config-avisos).',
    '-- Cole tudo no SQL Editor do Supabase e clique em Run. Pode ser executado de novo: não apaga dados.',
    '-- ATENÇÃO: este texto tem o AVISOS_SEGREDO. Não mande para ninguém.', '',
    '-- 1. Segredos do agendamento, guardados no Vault do Supabase',
    'create extension if not exists supabase_vault;',
    segredoVault('gaveta_url', `https://${ref}.supabase.co`),
    segredoVault('gaveta_avisos_segredo', segredo), '',
    '-- 2. Tabelas, regras de acesso, funções e agendamento (supabase/notificacoes.sql)',
    base.trim(), '',
    '-- 3. Chave pública dos avisos: os aparelhos leem daqui (não é segredo)',
    `insert into public.app_config (chave, valor) values (${sqlTexto(CHAVE_CONFIG)}, ${sqlTexto(publica)})`,
    'on conflict (chave) do update set valor = excluded.valor, atualizado = now();', '',
    `select 'Pronto: avisos configurados no banco.' as resultado;`, ''].join('\n');
}
/** Secrets da Edge Function, na ordem do painel. */
export const secretsDaFuncao = ({ publica, privada, segredo }) => [['VAPID_PUBLIC_KEY', publica], ['VAPID_PRIVATE_KEY', privada], ['VAPID_SUBJECT', ASSUNTO], ['AVISOS_SEGREDO', segredo]];
/** Os quatro de uma vez, no formato CHAVE=valor (o painel aceita colar vários). */
export const secretsTexto = k => secretsDaFuncao(k).map(([n, v]) => `${n}=${v}`).join('\n');

/* ---------- Chave pública: app_config (nuvem) > última lida > config.js ---------- */
/**
 * Escolhe a chave pública VAPID. `linhas`: o que app_config respondeu ([{ valor }]) ou null se a leitura falhou (sem internet,
 * tabela ainda não criada). Com resposta válida, ela vale; sem resposta, vale a última lida neste aparelho e, por fim, a de config.js.
 */
export function escolheChave({ linhas, cache, config }) {
  if (Array.isArray(linhas)) { const v = linhas.find(l => publicaValida(l?.valor))?.valor; if (v) return { chave: v, fonte: 'nuvem' }; }
  if (!Array.isArray(linhas) && publicaValida(cache)) return { chave: cache, fonte: 'guardada' };
  if (publicaValida(String(config || '').trim())) return { chave: String(config).trim(), fonte: 'config' };
  return { chave: '', fonte: '' };
}
/** Lê app_config com a função `buscar` (devolve as linhas ou lança) e escolhe. Nunca lança. */
export async function lerChavePublica(buscar, { cache = '', config = '' } = {}) {
  let linhas = null; try { const r = await buscar(); linhas = Array.isArray(r) ? r : null; } catch { linhas = null; }
  return escolheChave({ linhas, cache, config });
}

/* ---------- Oferta de avisos ao instalar o app ---------- */
/** Lê o registro da oferta guardado no aparelho ({ vezes, em }). */
export function lerOferta(txt) {
  try { const o = JSON.parse(txt || '{}'); return { vezes: Number.isInteger(o.vezes) && o.vezes >= 0 ? Math.min(o.vezes, 9) : 0, em: Number.isFinite(o.em) ? o.em : 0, aceita: o.aceita === true }; }
  catch { return { vezes: 0, em: 0, aceita: false }; }
}
/** "Agora não" (ou fechar): conta uma oferta e guarda quando foi. */
export const adiar = (o, agora = Date.now()) => ({ vezes: (o?.vezes || 0) + 1, em: agora, aceita: false });
export const aceitar = (o, agora = Date.now()) => ({ vezes: (o?.vezes || 0) + 1, em: agora, aceita: true });
/**
 * Qual cartão mostrar (ou null): 'pedir' (pede a permissão), 'ios-instalar' (iPhone no Safari: adicionar à Tela de Início)
 * ou 'ios-atualizar' (iPhone instalado sem notificações: iOS antigo).
 * Regras: só no app instalado (ou iPhone no Safari), nunca com a permissão já decidida, no máximo duas vezes,
 * e a segunda só 14 dias depois do "Agora não".
 */
export function qualOferta({ instalado, ios, notif, permissao, oferta, agora = Date.now(), emGrupo = false }) {
  const o = oferta || { vezes: 0, em: 0 };
  if (emGrupo || o.aceita || o.vezes >= MAX_OFERTAS) return null;
  if (o.vezes > 0 && agora - o.em < DIAS_REOFERTA * 864e5) return null;
  if (ios && !instalado) return 'ios-instalar';
  if (!instalado) return null;
  if (!notif) return ios ? 'ios-atualizar' : null;
  return permissao === 'default' ? 'pedir' : null;
}

/* ---------- Teste da Edge Function (botão Testar agora) ---------- */
/**
 * Explica a resposta do diagnóstico da função: { status, corpo } ou { erroRede: true }.
 * Devolve { ok, texto }, em linguagem simples, com o que fazer.
 */
export function explicaDiagnostico(r, publicaNuvem = '') {
  if (!r || r.erroRede) return { ok: false, texto: 'Não consegui falar com a função enviar-avisos. Confira se ela foi criada com esse nome exato e se o Verify JWT está desligado nos detalhes da função.' };
  const c = r.corpo && typeof r.corpo === 'object' ? r.corpo : {};
  if (r.status === 404) return { ok: false, texto: 'A função enviar-avisos não foi encontrada. Crie a função com esse nome exato (passo 2).' };
  if (r.status === 500 && /Falta o secret (\w+)/.test(c.erro || '')) return { ok: false, texto: `Falta o secret ${/Falta o secret (\w+)/.exec(c.erro)[1]} na função (passo 3).` };
  if (r.status === 401 && !c.erro) return { ok: false, texto: 'A função recusou a chamada antes de rodar: desligue o Verify JWT nos detalhes da função enviar-avisos (passo 2) e teste de novo.' };
  if (r.status !== 200 || c.pronto !== true) return { ok: false, texto: `A função respondeu de um jeito inesperado (código ${r.status}). Publique de novo o arquivo único do passo 2, com Deploy, e teste de novo.` };
  if (!c.par) return { ok: false, texto: 'Os secrets VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY não formam um par. Copie os dois de novo, da mesma geração de chaves (passo 3).' };
  if (publicaNuvem && c.vapid !== publicaNuvem) return { ok: false, texto: 'A chave pública do secret VAPID_PUBLIC_KEY é diferente da que está no banco. Use as chaves da mesma geração no SQL (passo 1) e nos secrets (passo 3).' };
  return { ok: true, texto: 'A função está publicada, com os secrets certos e o Verify JWT desligado.' };
}
