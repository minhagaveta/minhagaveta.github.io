// Tela escondida config-avisos: assistente para quem administra a Gaveta ligar os avisos com o app fechado, só pelo navegador.
// Nenhum segredo passa por aqui nem é copiado por pessoas: o segredo do agendamento é sorteado pelo banco quando o SQL roda,
// e as chaves VAPID são criadas e guardadas pela própria Edge Function na primeira chamada. O SQL só leva o endereço do projeto.
// Acesso: link no fim de NOTIFICACOES.md e um link discreto na tela Notificações (só enquanto a chave pública não existe).
import { h, toast } from './ui.js';
import * as C from './config.js';
import * as K from './avisos-config-calc.js';
import { carregarChave, chavePublicaAtual, testarAparelho } from './notificacoes.js';

const cab = t => h('div', { class: 'cab' }, h('h1', null, t));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const fora = (href, txt) => h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, txt);

// Só na memória da tela.
let dono = null, sqlBase = '', funcaoTxt = '', erroArquivos = '', resultado = null, testando = false;

async function copiar(txt, rotulo) {
  try { await navigator.clipboard.writeText(txt); toast(`${rotulo} copiado.`); }
  catch { toast('Não consegui copiar. Toque no campo, selecione tudo e copie.', true); }
}
const botaoCopiar = (txt, rotulo, nome = 'Copiar') => h('button', { type: 'button', class: 'bt', onclick: () => copiar(txt(), rotulo) }, nome);
/** Texto longo (SQL, código) para copiar. */
const bloco = (rotulo, txt, botao, linhas = 6) => h('div', { class: 'cfg-bloco' },
  h('textarea', { readonly: true, rows: linhas, 'aria-label': rotulo, spellcheck: 'false', value: txt, onfocus: e => e.target.select() }),
  botaoCopiar(() => txt, rotulo, botao));

/** Lê os dois arquivos do próprio site: o SQL das notificações e a Edge Function em arquivo único. */
async function carregarArquivos(app) {
  if ((sqlBase && funcaoTxt) || erroArquivos === 'lendo') return;
  erroArquivos = 'lendo';
  try {
    const ler = async u => { const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok) throw new Error(); return r.text(); };
    [sqlBase, funcaoTxt] = await Promise.all([ler('supabase/notificacoes.sql'), ler(K.ARQUIVOS.funcao)]);
    erroArquivos = '';
  } catch { erroArquivos = 'Não consegui ler os arquivos de configuração do site. Confira a internet e recarregue a página.'; }
  if (location.hash === '#config-avisos') app.tela();
}

/**
 * Testar agora: pede à função que crie as chaves (se ainda não existirem) e diga se está tudo pronto, confere se o banco
 * publica a chave pública em app_config e manda um aviso de teste para este aparelho.
 */
async function testar(app) {
  if (testando) return; testando = true; resultado = [];
  const linha = (ok, texto) => { resultado.push({ ok, texto }); app.tela(); };
  try {
    // A permissão precisa ser pedida logo no toque, antes de qualquer espera.
    if ('Notification' in window && Notification.permission === 'default') await Notification.requestPermission().catch(() => {});
    const b = app.session.backend;
    const d = K.explicaDiagnostico(await b.pushDiagnostico({ iniciar: true }));
    linha(d.ok, d.texto); if (!d.ok) return;
    const linhas = await b.configPublica(K.CHAVE_CONFIG).catch(() => null);
    if (!Array.isArray(linhas) || !linhas.some(l => l?.valor === d.publica)) { linha(false, 'O banco ainda não mostra a chave pública que a função criou (tabela app_config). Espere alguns segundos e toque em Testar agora de novo.'); return; }
    await carregarChave(app, true); // relê a chave da nuvem: os avisos deste aparelho passam a usá-la
    linha(true, 'O banco publica a chave pública (tabela app_config). Os aparelhos já conseguem lê-la.');
    if (!('Notification' in window) || Notification.permission !== 'granted') { linha(false, 'Para mandar o aviso de teste, permita as notificações deste site neste navegador e toque em Testar agora de novo.'); return; }
    try { linha(true, await testarAparelho(app)); } catch (e) { linha(false, `Não consegui mandar o aviso de teste para este aparelho: ${e.message}`); }
  } finally { testando = false; app.tela(); }
}

function passos(app) {
  const ref = K.refDoProjeto(C.SUPABASE_URL), L = K.linksPainel(ref);
  let sql = '', erroSql = '';
  if (sqlBase) { try { sql = K.montarSql({ url: C.SUPABASE_URL, base: sqlBase }); } catch (e) { erroSql = e.message; } }
  const lendo = !sqlBase && h('p', { class: 'mudo', role: 'status' }, erroArquivos && erroArquivos !== 'lendo' ? erroArquivos : 'Carregando os arquivos de configuração…');
  return [
    folha('Passo 1. Banco de dados (SQL Editor)',
      h('ol', { class: 'passos-num' },
        h('li', null, 'Abra o ', fora(L.sql, 'SQL Editor do seu projeto'), ' no painel do Supabase (entre com a sua conta do Supabase, se pedir). Se não abrir uma consulta vazia, clique em New query.'),
        h('li', null, 'Toque em Copiar o SQL, cole tudo na consulta e clique em Run.'),
        h('li', null, 'Se o painel avisar que a consulta tem uma operação destrutiva, confirme. Ela só troca as regras de acesso dos avisos (drop policy); nenhum dado é apagado.'),
        h('li', null, 'No fim deve aparecer "Pronto: avisos configurados no banco".')),
      lendo || (erroSql ? h('p', { class: 'nota erro' }, erroSql) : bloco('SQL', sql, 'Copiar o SQL')),
      h('p', { class: 'mudo peq' }, 'O mesmo SQL, pronto, também está no site: ', fora(K.ARQUIVOS.sqlTxt, 'abrir o configurar-avisos.sql'), '.'),
      h('p', { class: 'mudo peq' }, 'Não tem nenhum segredo nele: o único valor de fora é o endereço do projeto, que é público. Ele cria as tabelas dos avisos com as regras de acesso, sorteia no próprio banco o segredo do agendamento (guardado numa tabela fechada e no Vault do Supabase) e agenda a conferência a cada 5 minutos (pg_cron e pg_net). Pode rodar de novo: não troca o que já existe. Se der erro sobre pg_cron ou pg_net, ligue o Cron em Integrations > Cron e a extensão pg_net em Database > Extensions, e clique em Run de novo.')),
    folha('Passo 2. Função que manda os avisos (Edge Functions)',
      h('ol', { class: 'passos-num' },
        h('li', null, 'Abra ', fora(L.funcoes, 'Edge Functions'), ', clique em Deploy a new function e escolha Via Editor.'),
        h('li', null, 'No nome da função, escreva exatamente ', h('code', null, 'enviar-avisos'), '.'),
        h('li', null, 'Apague o código de exemplo, toque em Copiar o código abaixo, cole no editor e clique em Deploy function.'),
        h('li', null, 'Abra a função enviar-avisos e, nos detalhes dela, desligue a opção Verify JWT (verificação de JWT) e salve. Sem isso, o agendamento do banco é recusado. A função faz a própria checagem com o segredo do agendamento.')),
      lendo || bloco('Código', funcaoTxt, 'Copiar o código', 5),
      h('p', { class: 'mudo peq' }, 'O mesmo código, pronto, também está no site: ', fora(K.ARQUIVOS.funcaoTxt, 'abrir o arquivo único da função'), '.'),
      h('p', { class: 'mudo peq' }, 'Não crie nenhum secret: na primeira chamada, a função cria sozinha as chaves dos avisos e as guarda no banco. O endereço do projeto e a chave do servidor já chegam nela. Se preferir a linha de comando: ', h('code', null, 'supabase functions deploy enviar-avisos --no-verify-jwt'), '.')),
    folha('Passo 3. Testar',
      h('p', null, 'Pede à função que crie as chaves dos avisos (só na primeira vez), confere se ela está publicada sem o Verify JWT, se o banco já mostra a chave pública e manda um aviso de teste para este aparelho.'),
      h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt pri', disabled: testando, onclick: () => testar(app) }, testando ? 'Testando…' : 'Testar agora')),
      resultado?.length > 0 && h('ul', { class: 'cfg-resultado', 'aria-live': 'polite' }, resultado.map(r => h('li', { class: 'nota' + (r.ok ? '' : ' erro') }, h('b', null, r.ok ? 'Certo: ' : 'Falta: '), r.texto))),
      h('p', { class: 'mudo peq' }, 'Se você não tocar aqui, o agendamento do banco faz a mesma inicialização sozinho em até 5 minutos depois de a função existir. Depois disso, cada aparelho que ativou os avisos se inscreve sozinho na próxima vez que abrir a Gaveta. Não precisa publicar o app de novo.')),
  ];
}

function tela(app, t) {
  if (dono !== app.session) { dono = app.session; resultado = null; } // outra conta: esquece o resultado do teste
  const b = app.session.backend, atual = chavePublicaAtual();
  const intro = folha(null,
    h('p', null, h('b', null, 'Para quem administra a Gaveta. '), 'Se você só usa o app, não precisa fazer nada aqui.'),
    h('p', null, 'Com estes três passos, feitos uma vez pelo navegador (de preferência num computador), todos os aparelhos com a Gaveta passam a receber avisos com o app fechado, sem publicar o app de novo. Você só copia e cola dois textos sem segredo nenhum: as chaves e o segredo nascem sozinhos no servidor. Leva uns 5 minutos.'),
    h('p', { class: 'mudo peq' }, atual ? 'Situação: este aparelho já encontrou a chave pública dos avisos.' : 'Situação: a chave pública dos avisos ainda não foi encontrada.'));
  if (!b.remote) return [cab(t), h('div', { class: 'pilha cfg-avisos' }, intro, folha(null, h('p', { class: 'nota aviso' }, 'Os avisos com o app fechado precisam da nuvem (Supabase) ligada em js/config.js. Ligue a nuvem primeiro (NUVEM.md) e volte aqui.')))];
  carregarArquivos(app);
  return [cab(t), h('div', { class: 'pilha cfg-avisos' }, intro, ...passos(app))];
}

export const TELAS = { 'config-avisos': ['Configurar os avisos', tela] };
