// Tela escondida config-avisos: assistente para quem administra a Gaveta ligar os avisos com o app fechado, só pelo navegador.
// Gera as chaves VAPID e o segredo AQUI, no navegador (Web Crypto). A privada e o segredo ficam só na memória desta página:
// não vão para o armazenamento, para o cofre nem para a rede. O dono copia e cola cada um no painel do Supabase.
// Acesso: link no fim de NOTIFICACOES.md e um link discreto na tela Notificações (só enquanto a chave pública não existe).
import { h, toast, confirmar } from './ui.js';
import * as C from './config.js';
import * as K from './avisos-config-calc.js';
import { carregarChave, chavePublicaAtual, testarAparelho } from './notificacoes.js';

const cab = t => h('div', { class: 'cab' }, h('h1', null, t));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const fora = (href, txt) => h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, txt);

// Só na memória (some ao recarregar ou sair da conta).
let chaves = null, dono = null, sqlBase = '', funcaoTxt = '', erroArquivos = '', resultado = null, testando = false;

async function copiar(txt, rotulo) {
  try { await navigator.clipboard.writeText(txt); toast(`${rotulo} copiado.`); }
  catch { toast('Não consegui copiar. Toque no campo, selecione tudo e copie.', true); }
}
const botaoCopiar = (txt, rotulo, nome = 'Copiar') => h('button', { type: 'button', class: 'bt', onclick: () => copiar(txt(), rotulo) }, nome);
/** Campo só de leitura com o valor e o botão Copiar. */
function valor(rotulo, v, secreto) {
  return h('div', { class: 'cfg-valor' + (secreto ? ' secreto' : '') },
    h('label', null, h('span', null, h('b', null, rotulo), secreto && h('span', { class: 'chip atrasada' }, 'secreto')),
      h('input', { type: 'text', readonly: true, value: v, autocomplete: 'off', spellcheck: 'false', 'data-lpignore': 'true', onfocus: e => e.target.select() })),
    botaoCopiar(() => v, rotulo));
}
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
    [sqlBase, funcaoTxt] = await Promise.all([ler('supabase/notificacoes.sql'), ler('supabase/functions/enviar-avisos/arquivo-unico.ts')]);
    erroArquivos = '';
  } catch { erroArquivos = 'Não consegui ler os arquivos de configuração do site. Confira a internet e recarregue a página.'; }
  if (location.hash === '#config-avisos') app.tela();
}

async function gerar(app) {
  if (chaves && !await confirmar('Gerar chaves novas?', 'As chaves atuais deixam de valer. Se você já colou alguma delas no Supabase, refaça os passos 1 a 3 com as novas.', 'Gerar novas')) return;
  chaves = { ...await K.gerarChavesVapid(), segredo: K.novoSegredo() }; resultado = null;
  app.tela(); toast('Chaves geradas neste navegador.');
}

/** Testar agora: a tabela app_config responde com a chave? A função está publicada com os secrets e sem Verify JWT? Manda um aviso para este aparelho. */
async function testar(app) {
  if (testando) return; testando = true; resultado = [];
  const linha = (ok, texto) => { resultado.push({ ok, texto }); app.tela(); };
  try {
    // A permissão precisa ser pedida logo no toque, antes de qualquer espera.
    if ('Notification' in window && Notification.permission === 'default') await Notification.requestPermission().catch(() => {});
    const b = app.session.backend;
    await carregarChave(app, true); // relê a chave da nuvem: os avisos deste aparelho passam a usá-la
    const linhas = await b.configPublica(K.CHAVE_CONFIG).catch(() => null), naNuvem = Array.isArray(linhas) && linhas.some(l => K.publicaValida(l?.valor));
    if (!naNuvem) { linha(false, 'O banco ainda não responde com a chave pública. Rode o SQL do passo 1 e confira se apareceu "Pronto: avisos configurados no banco".'); return; }
    linha(true, 'O banco responde com a chave pública (tabela app_config). Os aparelhos já conseguem lê-la.');
    if (chaves && linhas.every(l => l.valor !== chaves.publica)) linha(false, 'A chave pública no banco é de outra geração de chaves. Se você gerou chaves novas, rode o SQL do passo 1 de novo.');
    const d = K.explicaDiagnostico(await b.pushDiagnostico(), linhas.find(l => K.publicaValida(l?.valor)).valor);
    linha(d.ok, d.texto); if (!d.ok) return;
    if (!('Notification' in window) || Notification.permission !== 'granted') { linha(false, 'Para mandar o aviso de teste, permita as notificações deste site neste navegador e toque em Testar agora de novo.'); return; }
    try { linha(true, await testarAparelho(app)); } catch (e) { linha(false, `Não consegui mandar o aviso de teste para este aparelho: ${e.message}`); }
  } finally { testando = false; app.tela(); }
}

function passos(app) {
  const ref = K.refDoProjeto(C.SUPABASE_URL), L = K.linksPainel(ref);
  let sql = '', erroSql = '';
  if (chaves && sqlBase) { try { sql = K.montarSql({ url: C.SUPABASE_URL, publica: chaves.publica, segredo: chaves.segredo, base: sqlBase }); } catch (e) { erroSql = e.message; } }
  const semChaves = h('p', { class: 'mudo' }, 'Gere as chaves acima para montar este passo.');
  const lendo = !sqlBase && h('p', { class: 'mudo', role: 'status' }, erroArquivos && erroArquivos !== 'lendo' ? erroArquivos : 'Carregando os arquivos de configuração…');
  return [
    folha('Passo 1. Banco de dados (SQL Editor)',
      h('ol', { class: 'passos-num' },
        h('li', null, 'Abra o ', fora(L.sql, 'SQL Editor do seu projeto'), ' no painel do Supabase (entre com a sua conta do Supabase, se pedir). Se não abrir uma consulta vazia, clique em New query.'),
        h('li', null, 'Toque em Copiar o SQL, cole tudo na consulta e clique em Run.'),
        h('li', null, 'Se o painel avisar que a consulta tem uma operação destrutiva, confirme. Ela só troca as regras de acesso dos avisos (drop policy); nenhum dado é apagado.'),
        h('li', null, 'No fim deve aparecer "Pronto: avisos configurados no banco".')),
      !chaves ? semChaves : lendo || (erroSql ? h('p', { class: 'nota erro' }, erroSql) : bloco('SQL', sql, 'Copiar o SQL')),
      h('p', { class: 'mudo peq' }, 'O SQL cria as tabelas dos avisos com as regras de acesso, guarda o endereço do projeto e o segredo no Vault do Supabase, agenda a conferência a cada 5 minutos (pg_cron e pg_net) e grava a chave pública na tabela app_config. Se der erro sobre pg_cron ou pg_net, ligue o Cron em Integrations > Cron e a extensão pg_net em Database > Extensions, e clique em Run de novo. Ele contém o segredo: não mande para ninguém.')),
    folha('Passo 2. Função que manda os avisos (Edge Functions)',
      h('ol', { class: 'passos-num' },
        h('li', null, 'Abra ', fora(L.funcoes, 'Edge Functions'), ', clique em Deploy a new function e escolha Via Editor.'),
        h('li', null, 'No nome da função, escreva exatamente ', h('code', null, 'enviar-avisos'), '.'),
        h('li', null, 'Apague o código de exemplo, toque em Copiar o código abaixo, cole no editor e clique em Deploy function.'),
        h('li', null, 'Abra a função enviar-avisos e, nos detalhes dela, desligue a opção Verify JWT (verificação de JWT). Sem isso, o agendamento do banco é recusado. A função faz a própria checagem com o segredo.')),
      lendo || bloco('Código', funcaoTxt, 'Copiar o código', 5),
      h('p', { class: 'mudo peq' }, 'É a função de supabase/functions/enviar-avisos num arquivo só, porque o editor do painel trabalha com um arquivo. Se preferir a linha de comando: supabase functions deploy enviar-avisos --no-verify-jwt.')),
    folha('Passo 3. Segredos da função (Edge Function Secrets)',
      h('ol', { class: 'passos-num' },
        h('li', null, 'Abra a página ', fora(L.secrets, 'Edge Function Secrets'), '.'),
        h('li', null, 'Crie os quatro secrets abaixo: em cada um, cole o nome em Key e o valor em Value. O painel também aceita colar os quatro de uma vez (botão Copiar os quatro).'),
        h('li', null, 'Clique em Save.')),
      !chaves ? semChaves : [
        h('div', { class: 'cfg-secrets' }, K.secretsDaFuncao(chaves).map(([n, v]) => h('div', { class: 'cfg-secret' }, h('div', { class: 'linha' }, h('code', null, n), botaoCopiar(() => n, 'Nome', 'Copiar nome')), valor('Valor de ' + n, v, n === 'VAPID_PRIVATE_KEY' || n === 'AVISOS_SEGREDO')))),
        h('div', { class: 'linha' }, botaoCopiar(() => K.secretsTexto(chaves), 'Os quatro secrets', 'Copiar os quatro de uma vez'))],
      h('p', { class: 'mudo peq' }, 'O endereço do projeto e a chave secreta do servidor já chegam sozinhos na função: não crie nada começando com SUPABASE_.')),
    folha('Passo 4. Testar',
      h('p', null, 'Confere se o banco responde com a chave pública, se a função está publicada com os secrets certos e sem o Verify JWT, e manda um aviso de teste para este aparelho.'),
      h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt pri', disabled: testando, onclick: () => testar(app) }, testando ? 'Testando…' : 'Testar agora')),
      resultado?.length > 0 && h('ul', { class: 'cfg-resultado', 'aria-live': 'polite' }, resultado.map(r => h('li', { class: 'nota' + (r.ok ? '' : ' erro') }, h('b', null, r.ok ? 'Certo: ' : 'Falta: '), r.texto))),
      h('p', { class: 'mudo peq' }, 'Depois disso, cada aparelho que ativou os avisos se inscreve sozinho na próxima vez que abrir a Gaveta. Não precisa publicar o app de novo.')),
  ];
}

function tela(app, t) {
  if (dono !== app.session) { dono = app.session; chaves = null; resultado = null; } // outra conta: esquece as chaves
  const b = app.session.backend, atual = chavePublicaAtual();
  const intro = folha(null,
    h('p', null, h('b', null, 'Para quem administra a Gaveta. '), 'Se você só usa o app, não precisa fazer nada aqui.'),
    h('p', null, 'Com estes passos, feitos uma vez pelo navegador (de preferência num computador), todos os aparelhos com a Gaveta passam a receber avisos com o app fechado, sem publicar o app de novo. Leva uns 10 minutos.'),
    h('p', { class: 'mudo peq' }, atual ? 'Situação: este aparelho já encontrou a chave pública dos avisos.' : 'Situação: a chave pública dos avisos ainda não foi encontrada.'));
  if (!b.remote) return [cab(t), h('div', { class: 'pilha cfg-avisos' }, intro, folha(null, h('p', { class: 'nota aviso' }, 'Os avisos com o app fechado precisam da nuvem (Supabase) ligada em js/config.js. Ligue a nuvem primeiro (NUVEM.md) e volte aqui.')))];
  carregarArquivos(app);
  const gerarF = folha('Antes de tudo: gerar as chaves',
    h('p', null, 'São três valores: a chave pública (pode ser divulgada), a chave privada e o segredo do agendamento (estes dois são secretos).'),
    h('p', { class: 'nota aviso' }, 'A chave privada e o segredo são gerados aqui, neste navegador. Eles não ficam guardados no aparelho nem vão para a Gaveta ou para a internet: existem só nesta tela, até você recarregar a página. Copie e cole os dois somente no painel do Supabase, nunca em mensagens ou e-mails. Faça os passos 1 a 3 sem recarregar a página; se recarregar antes de terminar, gere de novo e refaça tudo.'),
    h('div', { class: 'linha' }, h('button', { type: 'button', class: chaves ? 'bt' : 'bt pri', onclick: () => gerar(app).catch(e => toast(e.message, true)) }, chaves ? 'Gerar chaves novas' : 'Gerar as chaves')),
    chaves && [valor('Chave pública (VAPID_PUBLIC_KEY)', chaves.publica, false), valor('Chave privada (VAPID_PRIVATE_KEY)', chaves.privada, true), valor('Segredo do agendamento (AVISOS_SEGREDO)', chaves.segredo, true)]);
  return [cab(t), h('div', { class: 'pilha cfg-avisos' }, intro, gerarF, ...passos(app))];
}

export const TELAS = { 'config-avisos': ['Configurar os avisos', tela] };
