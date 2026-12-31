// Cálculos do assistente de configuração dos avisos (tela config-avisos) e da oferta de avisos ao instalar o app.
// Puro (sem DOM), testável no Node. Nada daqui grava no aparelho nem vai para a rede.
// Nenhum segredo passa por aqui: o segredo do agendamento nasce no banco (supabase/notificacoes.sql) e as chaves VAPID
// nascem na Edge Function enviar-avisos. O SQL montado aqui só leva o endereço do projeto, que é público.

export const CHAVE_CONFIG = 'vapid_public_key';
export const DIAS_REOFERTA = 14, MAX_OFERTAS = 2;
export const ASSUNTO = 'mailto:gaveta.financeira@gmail.com';
/** Arquivos prontos no site, para abrir e copiar (os .txt abrem no navegador em vez de baixar). */
export const ARQUIVOS = { sql: 'supabase/configurar-avisos.sql', sqlTxt: 'supabase/configurar-avisos.txt', funcao: 'supabase/functions/enviar-avisos/arquivo-unico.ts', funcaoTxt: 'supabase/functions/enviar-avisos/arquivo-unico.txt' };

export const publicaValida = t => typeof t === 'string' && /^B[A-Za-z0-9_-]{86}$/.test(t);

/* ---------- Projeto do Supabase ---------- */
/** Código do projeto a partir de SUPABASE_URL (https://CODIGO.supabase.co). '' se não for um endereço do Supabase. */
export function refDoProjeto(url) { const m = /^https:\/\/([a-z0-9]{10,40})\.supabase\.co\/?$/.exec(String(url || '').trim()); return m ? m[1] : ''; }
/** Páginas do painel, já no projeto certo. */
export function linksPainel(ref) {
  const p = `https://supabase.com/dashboard/project/${ref}`;
  return { sql: `${p}/sql/new`, funcoes: `${p}/functions` };
}

/* ---------- SQL único para colar no SQL Editor ---------- */
/** Texto entre aspas simples para o SQL (aspas internas dobradas). */
export const sqlTexto = s => `'${String(s).replace(/'/g, "''")}'`;
/** Grava (ou acerta) um valor público no Vault pelo nome, sem erro se ele já existir. */
const valorVault = (nome, valor) => `do $gaveta$ begin
  if not exists (select 1 from vault.secrets where name = ${sqlTexto(nome)}) then
    perform vault.create_secret(${sqlTexto(valor)}, ${sqlTexto(nome)});
  elsif (select decrypted_secret from vault.decrypted_secrets where name = ${sqlTexto(nome)} limit 1) is distinct from ${sqlTexto(valor)} then
    perform vault.update_secret((select id from vault.secrets where name = ${sqlTexto(nome)} limit 1), ${sqlTexto(valor)}, ${sqlTexto(nome)});
  end if;
end $gaveta$;`;
/**
 * Monta o SQL que o dono cola uma vez: o endereço do projeto no Vault (público) e todo o notificacoes.sql (tabelas, regras de acesso,
 * segredo do agendamento sorteado pelo banco, funções, app_config e o agendamento a cada 5 minutos). É o mesmo texto de
 * supabase/configurar-avisos.sql (gerado por supabase/gerar-configurar-avisos.mjs). Pode ser executado de novo.
 * Lança se o endereço não for de um projeto do Supabase (nada estranho entra no SQL).
 */
export function montarSql({ url, base }) {
  const ref = refDoProjeto(url);
  if (!ref) throw new Error('O endereço da nuvem em js/config.js não parece um projeto do Supabase.');
  if (typeof base !== 'string' || !base.includes('create table if not exists public.avisos_privado') || !base.includes('cron.schedule')) throw new Error('Não consegui ler o supabase/notificacoes.sql. Recarregue a página e tente de novo.');
  return [
    '-- Gaveta: configuração dos avisos com o app fechado (supabase/configurar-avisos.sql).',
    '-- Cole tudo no SQL Editor do Supabase e clique em Run. Pode ser executado de novo: não apaga dados nem troca o que já existe.',
    '-- Não tem nenhum segredo: o segredo do agendamento é sorteado pelo próprio banco e as chaves dos avisos são criadas pela',
    '-- Edge Function enviar-avisos. O único valor de fora é o endereço do projeto, que é público.',
    '-- Gerado a partir de supabase/notificacoes.sql e do SUPABASE_URL de js/config.js. Não edite aqui.', '',
    '-- 1. Endereço do projeto, guardado no Vault do Supabase para o agendamento',
    'create extension if not exists supabase_vault;',
    valorVault('gaveta_url', `https://${ref}.supabase.co`), '',
    '-- 2. Tabelas, regras de acesso, segredo do agendamento, funções e agendamento (supabase/notificacoes.sql)',
    base.trim(), '',
    `select 'Pronto: avisos configurados no banco.' as resultado;`, ''].join('\n');
}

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
 * Explica a resposta de { iniciar: true } (ou { diagnostico: true }): { status, corpo } ou { erroRede: true }.
 * Devolve { ok, texto, publica }, em linguagem simples, com o que fazer. `publica` é a chave pública que a função usa.
 */
export function explicaDiagnostico(r) {
  const nao = texto => ({ ok: false, texto, publica: '' });
  if (!r || r.erroRede) return nao('Não consegui falar com a função enviar-avisos. Confira se ela foi criada com esse nome exato (passo 2) e se o Verify JWT está desligado nos detalhes da função.');
  const c = r.corpo && typeof r.corpo === 'object' ? r.corpo : {};
  if (r.status === 404) return nao('A função enviar-avisos não foi encontrada. Crie a função com esse nome exato (passo 2).');
  if (r.status === 401 && !c.erro) return nao('A função recusou a chamada antes de rodar: desligue o Verify JWT nos detalhes da função enviar-avisos (passo 2) e teste de novo.');
  if (c.codigo === 'sem-sql') return nao('O banco ainda não tem a parte dos avisos. Rode o SQL do passo 1 (deve aparecer "Pronto: avisos configurados no banco") e teste de novo.');
  if (/Falta o secret/.test(c.erro || '')) return nao('A função publicada é a versão antiga, que pedia secrets. Publique de novo o código do passo 2 (Deploy) e teste de novo. Não precisa criar secrets.');
  if (r.status === 500 && typeof c.erro === 'string' && c.erro) return nao(`A função respondeu com um erro: ${c.erro.slice(0, 200)}`);
  if (r.status !== 200 || typeof c.pronto !== 'boolean') return nao(`A função respondeu de um jeito inesperado (código ${r.status}). Publique de novo o código do passo 2, com Deploy, e teste de novo.`);
  if (!c.pronto || !publicaValida(c.vapid)) return nao('A função ainda não criou as chaves dos avisos. Toque em Testar agora de novo.');
  if (!c.par) return nao(c.origem === 'variaveis'
    ? 'Os secrets antigos VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY não formam um par. Apague os dois em Edge Functions > Secrets: a função passa a usar as chaves que ela mesma cria.'
    : 'As chaves dos avisos guardadas no banco não conferem. Avise quem mantém a Gaveta.');
  if (!c.segredo) return nao('O segredo do agendamento ainda não está no banco. Rode o SQL do passo 1 de novo e teste de novo.');
  return { ok: true, texto: c.origem === 'variaveis' ? 'A função está publicada, sem o Verify JWT, e usa as chaves dos secrets antigos (continuam valendo).' : 'A função está publicada, sem o Verify JWT, e criou e guardou as chaves dos avisos sozinha.', publica: c.vapid };
}
