// Telas de: notificacoes. Avisos no celular, inclusive com o app fechado (Web Push pela nuvem).
// O texto de cada aviso é cifrado aqui com a chave de notificação do aparelho (IndexedDB, nunca enviada).
// O servidor guarda só a hora de envio, o tipo e o texto cifrado. Detalhes em NOTIFICACOES.md.
import { h, toast, campo, confirmar, plural, resumoTela, verDetalhes } from './ui.js';
import * as C from './config.js';
import { termo } from './glossario.js';
import * as N from './notificacoes-calc.js';
import * as K from './avisos-config-calc.js';
import './avisos-extras.js'; // lembretes das funções novas (golpe, saldo, dívidas, desejos, garantias, desafios, dinheiro esquecido)

const cab = (t, ...a) => h('div', { class: 'cab' }, h('h1', null, t), a.some(Boolean) && h('div', { class: 'acoes' }, a.filter(Boolean)));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const TEMPO = 8000;
const comPrazo = (p, ms = TEMPO, msg = 'O navegador demorou para responder. Tente de novo.') => Promise.race([p, new Promise((_, n) => setTimeout(() => n(new Error(msg)), ms))]);

/* ---------- O que este aparelho permite ---------- */
const temJanela = typeof window !== 'undefined';
export function suporte() {
  if (!temJanela) return { notif: false, push: false, sw: false, ios: false, instalado: false };
  const ua = navigator.userAgent || '', ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  return { notif: 'Notification' in window, push: 'PushManager' in window && 'serviceWorker' in navigator, sw: 'serviceWorker' in navigator, ios,
    instalado: matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true };
}
const permissao = () => temJanela && 'Notification' in window ? Notification.permission : 'unsupported';
const lerLS = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const gravaLS = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sem armazenamento */ } };

/* ---------- Chave pública VAPID: tabela app_config da nuvem > última lida neste aparelho > js/config.js ----------
   Assim, quando o dono termina a configuração, os aparelhos já instalados passam a funcionar sem nova publicação. */
const CACHE_CHAVE = 'gaveta-vapid-publica'; // pública por natureza: pode ficar no aparelho
let chavePub = K.escolheChave({ linhas: null, cache: lerLS(CACHE_CHAVE), config: C.VAPID_PUBLIC_KEY }).chave, lendo = null;
const vapid = () => N.chaveVapid(chavePub);
export const chavePublicaAtual = () => chavePub;
/** Lê a chave pública da nuvem (uma vez por abertura, ou de novo com `forcar`). Nunca lança. */
export function carregarChave(app, forcar = false) {
  const b = app.session?.backend; if (!b?.push || !b.configPublica) return Promise.resolve(chavePub);
  if (lendo && !forcar) return lendo;
  lendo = K.lerChavePublica(() => b.configPublica(K.CHAVE_CONFIG), { cache: lerLS(CACHE_CHAVE), config: C.VAPID_PUBLIC_KEY }).then(r => {
    const mudou = r.chave !== chavePub; chavePub = r.chave;
    if (r.fonte === 'nuvem') gravaLS(CACHE_CHAVE, r.chave);
    if (mudou && (location.hash === '#notificacoes' || location.hash === '#seguranca')) app.tela();
    return chavePub;
  });
  return lendo;
}
/** A pessoa quer os avisos neste aparelho ('1'), desligou ('0') ou nunca disse (''). Guia a inscrição automática. */
const chaveQuer = uid => 'gaveta-avisos-quer:' + String(uid || '').slice(0, 16);
const quer = uid => lerLS(chaveQuer(uid));
const marcaQuer = (uid, v) => gravaLS(chaveQuer(uid), v);
const mesmaChave = (k, chave) => { if (!k || !chave) return false; const a = new Uint8Array(k); return a.length === chave.length && a.every((x, i) => x === chave[i]); };
const nomeAparelho = () => {
  const ua = navigator.userAgent || '', so = /Android/.test(ua) ? 'Android' : /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Aparelho';
  const nav = /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '';
  return (nav ? `${so} · ${nav}` : so).slice(0, 60);
};
/** Registro do service worker. `esperar` aguarda ele ficar ativo (necessário para inscrever no push). */
async function registro(esperar = false) {
  if (!temJanela || !('serviceWorker' in navigator)) return null;
  try { return await comPrazo(esperar ? navigator.serviceWorker.ready : navigator.serviceWorker.getRegistration().then(r => r || null), esperar ? TEMPO : 3000); } catch { return null; }
}

/* ---------- Chave de notificação do aparelho (IndexedDB "gaveta-avisos", a mesma que o sw.js lê) ---------- */
function db() {
  return new Promise((ok, erro) => {
    const r = indexedDB.open('gaveta-avisos', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('chaves', { keyPath: 'id' });
    r.onsuccess = () => ok(r.result); r.onerror = () => erro(new Error('Este navegador não deixou guardar a chave de notificação.'));
  });
}
const pedido = (req) => new Promise((ok, erro) => { req.onsuccess = () => ok(req.result); req.onerror = () => erro(req.error); });
async function aparelhoDe(uid, criar = false) {
  if (!temJanela || !('indexedDB' in window) || !uid) return null;
  const d = await db();
  try {
    const todos = await pedido(d.transaction('chaves').objectStore('chaves').getAll()), meu = todos.find(x => x.uid === uid);
    if (meu || !criar) return meu || null;
    const novo = { id: crypto.randomUUID(), uid, key: await N.novaChave(), criado: new Date().toISOString() };
    await pedido(d.transaction('chaves', 'readwrite').objectStore('chaves').put(novo));
    return novo;
  } finally { d.close(); }
}
async function esquecerAparelho(id) { const d = await db(); try { await pedido(d.transaction('chaves', 'readwrite').objectStore('chaves').delete(id)); } finally { d.close(); } }

/* ---------- Situação neste aparelho (guardada na memória para a tela desenhar sem esperar) ---------- */
let info = { uid: '', pronto: false, inscrito: false, aparelho: null, erro: '' };
async function lerSituacao(app) {
  const b = app.session.backend, uid = b.uid, reg = await registro();
  let sub = null; try { sub = await reg?.pushManager?.getSubscription(); } catch { /* sem push */ }
  const ap = await aparelhoDe(uid).catch(() => null);
  return { uid, pronto: true, inscrito: !!(sub && ap && b.push), aparelho: ap?.id || null, registro: !!reg, erro: '' };
}
async function atualizaSituacao(app) {
  const novo = await lerSituacao(app).catch(e => ({ ...info, pronto: true, erro: e.message }));
  const mudou = JSON.stringify(novo) !== JSON.stringify(info); info = novo;
  if (mudou && (location.hash === '#notificacoes' || location.hash === '#seguranca')) app.tela();
}
const pessoal = app => app.session?.personal;
const prefs = app => pessoal(app)?.notificacoes || N.prefsVazias();

/* ---------- Fila no servidor ---------- */
let fila = Promise.resolve(), ultimo = '', espera;
/** Recalcula os avisos dos próximos 30 dias e regrava a fila deste aparelho, só quando a lista mudou. */
export function sincronizar(app, { forcar = false, extra = [] } = {}) {
  fila = fila.then(async () => {
    const b = app.session?.backend, st = pessoal(app); if (!b?.push || !st || permissao() !== 'granted') return;
    const reg = await registro(); const sub = await reg?.pushManager?.getSubscription().catch(() => null); if (!sub) return;
    const ap = await aparelhoDe(b.uid); if (!ap) return;
    const avisos = [...N.planejar(st, st.notificacoes, new Date()), ...extra], r = await N.resumo(avisos, ap.id);
    if (!forcar && r === ultimo) return;
    await b.pushRegravar(ap.id, await N.linhasDaFila(ap.key, ap.id, avisos));
    ultimo = extra.length ? '' : r;
  }).catch(e => { console.warn('Avisos não atualizados:', e.message); if (forcar) throw e; });
  return fila;
}
/** Depois de salvar: espera um pouco para juntar várias alterações seguidas numa gravação só. */
export function aoSalvar(app) { clearTimeout(espera); espera = setTimeout(() => sincronizar(app), 1500); }

/** Ao abrir o app: com a nuvem, regrava a fila; sem ela, mostra os avisos de hoje uma vez por dia (se a pessoa quiser). */
export async function aoAbrir(app) {
  const b = app.session?.backend, st = pessoal(app); if (!b || !st) return;
  await carregarChave(app);
  await atualizaSituacao(app);
  if (await autoLigar(app)) return;
  if (info.inscrito) return sincronizar(app);
  return avisosDeHoje(app);
}
/**
 * Inscrição automática: a pessoa já permitiu e disse que quer (cartão "Ativar avisos" ou botão da tela), mas o servidor de avisos
 * ainda não estava pronto, ou a chave pública mudou. Quando a chave aparece, inscreve sem perguntar de novo.
 */
async function autoLigar(app) {
  const b = app.session?.backend, chave = vapid();
  if (!b?.push || !chave || app.session.active || permissao() !== 'granted' || !suporte().push || quer(b.uid) !== '1') return false;
  if (info.inscrito) { const sub = await (await registro())?.pushManager?.getSubscription().catch(() => null); if (!sub || mesmaChave(sub.options?.applicationServerKey, chave)) return false; }
  try { await ligar(app); toast('Pronto: os avisos com o app fechado foram ligados neste aparelho.'); return true; }
  catch (e) { console.warn('Inscrição automática dos avisos não feita:', e.message); return false; }
}
/** Sem a nuvem de avisos: mostra os avisos de hoje uma vez por dia, ao abrir o app (se a pessoa quiser). */
async function avisosDeHoje(app) {
  const b = app.session?.backend, st = pessoal(app); if (!b || !st) return;
  if (!st.notificacoes.aoAbrir || permissao() !== 'granted') return;
  const chave = 'gaveta-avisos-dia:' + String(b.uid).slice(0, 16), hoje = N.isoLocal(new Date());
  try { if (localStorage.getItem(chave) === hoje) return; localStorage.setItem(chave, hoje); } catch { return; }
  const lista = N.deHoje(st, st.notificacoes).filter(a => a.tipo !== 'renovar');
  for (const a of lista.slice(0, 5)) await mostrarAqui(a.titulo, a.texto, a.tag, a.tela);
}
async function mostrarAqui(titulo, texto, tag, tela = 'visao') {
  const reg = await registro(), op = { body: texto, tag, icon: 'icon-192.png', badge: 'icon-192.png', lang: 'pt-BR', data: { tela } };
  if (reg?.showNotification) return reg.showNotification(titulo, op);
  if ('Notification' in window) new Notification(titulo, op); // sem service worker (ex.: endereço sem https)
}

/** Liga os ganchos uma vez por login: ao abrir e depois de cada gravação. (Ideal: o app.js chamar aoAbrir e aoSalvar.) */
const ligados = new WeakSet();
let appAtual = null;
export function ganchos(app) {
  const s = app.session; if (!s || ligados.has(s)) return; ligados.add(s); appAtual = app;
  const orig = s.onStatus; s.onStatus = (k, m) => { orig?.(k, m); if (k === 'salvo') aoSalvar(app); };
  setTimeout(() => aoAbrir(app).catch(() => {}), 800);
  agendaOferta(app);
}
if (temJanela) {
  navigator.serviceWorker?.addEventListener?.('message', e => { const t = e.data?.gavetaTela; if (typeof t === 'string' && /^[a-z0-9-]{1,30}$/.test(t)) location.hash = t; });
  // Instalou agora (Chrome): marca o aparelho e oferece os avisos (no app aberto pelo ícone, display-mode standalone já basta).
  addEventListener('appinstalled', () => { gravaLS(CHAVE_INSTALADO, '1'); if (appAtual?.session) agendaOferta(appAtual); });
}

/* ---------- Oferta ao instalar: "Quer receber avisos de contas e do resumo do mês?" ----------
   Aparece no primeiro uso como app instalado, depois do login e da apresentação (espera não haver outra janela aberta).
   A permissão do navegador só é pedida no toque em "Ativar avisos". "Agora não" é lembrado: volta uma vez, 14 dias depois, no máximo. */
const CHAVE_OFERTA = 'gaveta-avisos-cartao', CHAVE_INSTALADO = 'gaveta-instalado';
const instaladoAqui = () => { const i = suporte().instalado; if (i) gravaLS(CHAVE_INSTALADO, '1'); return i || lerLS(CHAVE_INSTALADO) === '1'; };
const lerOferta = () => K.lerOferta(lerLS(CHAVE_OFERTA)), gravaOferta = o => gravaLS(CHAVE_OFERTA, JSON.stringify(o));
let ofertaTimer = 0, ofertaAberta = false;
/** Qual cartão cabe agora neste aparelho (ou null). */
export function ofertaAgora(app) {
  const sp = suporte();
  if (!app.session?.state || ['#notificacoes', '#config-avisos'].includes(location.hash)) return null;
  return K.qualOferta({ instalado: instaladoAqui(), ios: sp.ios, notif: sp.notif, permissao: permissao(), oferta: lerOferta(), emGrupo: !!app.session.active });
}
/** Espera o login, a apresentação e qualquer janela aberta (passo a passo, novidades, aviso da sessão) e então oferece. */
export function agendaOferta(app, vez = 0) {
  clearTimeout(ofertaTimer);
  ofertaTimer = setTimeout(() => {
    if (!app.session?.state || ofertaAberta) return;
    if (app.trancada || document.visibilityState === 'hidden' || document.querySelector('dialog[open]')) { if (vez < 400) agendaOferta(app, vez + 1); return; }
    const tipo = ofertaAgora(app); if (tipo) mostrarOferta(app, tipo);
  }, vez ? 1500 : 2500);
}
function mostrarOferta(app, tipo) {
  const o = lerOferta(), sp = suporte(), st = pessoal(app); let decidiu = false;
  const corpo = h('div', { class: 'pilha avisos-oferta-corpo' });
  const d = h('dialog', { class: 'folha-baixo avisos-oferta', 'aria-labelledby': 'oferta-titulo' }, corpo);
  const fecha = () => d.close();
  const agoraNao = () => { if (!decidiu) { decidiu = true; gravaOferta(K.adiar(o)); } fecha(); };
  const final = (titulo, ...k) => corpo.replaceChildren(h('h2', { id: 'oferta-titulo' }, titulo), ...k, h('button', { type: 'button', class: 'bt pri', onclick: fecha }, 'Entendi'));
  const iphone = h('p', { class: 'nota' }, 'No iPhone, os avisos só funcionam com a Gaveta adicionada à Tela de Início e aberta por lá, no iOS 16.4 ou mais novo.');
  if (tipo === 'ios-instalar') {
    corpo.append(h('h2', { id: 'oferta-titulo' }, 'Quer receber avisos de contas no iPhone?'),
      h('p', null, 'A Gaveta pode avisar quando uma conta está para vencer e, no dia 1, convidar para ver o resumo do mês. No iPhone, isso só funciona com o app na Tela de Início (iOS 16.4 ou mais novo):'),
      h('ol', { class: 'passos-num' }, h('li', null, 'No Safari, toque em Compartilhar (o quadrado com a seta para cima).'), h('li', null, 'Toque em Adicionar à Tela de Início e depois em Adicionar.'), h('li', null, 'Abra a Gaveta pelo ícone novo e entre. Lá aparece o botão para ativar os avisos.')),
      h('button', { type: 'button', class: 'bt pri', onclick: agoraNao }, 'Entendi'));
  } else if (tipo === 'ios-atualizar') {
    corpo.append(h('h2', { id: 'oferta-titulo' }, 'Avisos precisam do iOS 16.4 ou mais novo'),
      h('p', null, 'Este iPhone ainda não deixa apps da Tela de Início mandarem avisos. Atualize o iPhone em Ajustes > Geral > Atualização de Software e abra a Gaveta de novo pelo ícone.'),
      h('button', { type: 'button', class: 'bt pri', onclick: agoraNao }, 'Entendi'));
  } else {
    const ativar = h('button', { type: 'button', class: 'bt pri', onclick: async () => {
      ativar.disabled = true; decidiu = true;
      let perm; try { perm = await Notification.requestPermission(); } catch { perm = permissao(); } // pedido só agora, no toque
      if (perm !== 'granted') {
        gravaOferta(K.adiar(o));
        return final('Avisos não ativados', h('p', null, perm === 'denied' ? 'O navegador bloqueou os avisos. Se mudar de ideia, libere nas configurações do site (no Chrome: cadeado ao lado do endereço > Permissões > Notificações) e abra Notificações na Gaveta.' : 'Sem a sua permissão, a Gaveta não manda avisos. Se mudar de ideia, abra Notificações em Conta.'));
      }
      gravaOferta(K.aceitar(o)); marcaQuer(app.session.backend.uid, '1');
      corpo.replaceChildren(h('p', { class: 'mudo', role: 'status' }, 'Ligando os avisos…'));
      const r = await depoisDePermitir(app);
      final(r.titulo, h('p', null, r.texto), h('button', { type: 'button', class: 'bt txt', onclick: () => { fecha(); app.ir('notificacoes'); } }, 'Escolher o que avisar'));
    } }, 'Ativar avisos');
    corpo.append(h('h2', { id: 'oferta-titulo' }, 'Quer receber avisos de contas e do resumo do mês?'),
      h('p', null, 'A Gaveta avisa no celular quando uma conta está para vencer e quando a fatura vai fechar. No dia 1, convida para ver como foi o mês. Veja como fica:'),
      exemploNotif(N.exemplo(st, st?.notificacoes)), sp.ios ? iphone : '',
      h('p', { class: 'mudo peq' }, 'O texto de cada aviso é cifrado neste aparelho: o servidor não vê valores nem nomes. Dá para mudar o horário e o que avisar em Notificações.'),
      h('div', { class: 'linha' }, ativar, h('button', { type: 'button', class: 'bt txt', onclick: agoraNao }, 'Agora não')));
  }
  d.addEventListener('cancel', e => { e.preventDefault(); agoraNao(); }); // voltar do Android ou Esc: o mesmo que "Agora não"
  d.addEventListener('close', () => { ofertaAberta = false; d.remove(); });
  ofertaAberta = true; document.body.append(d); d.showModal();
}
/** Depois da permissão: liga os avisos do jeito que este aparelho e a nuvem permitem e diz, com honestidade, o que ficou ligado. */
async function depoisDePermitir(app) {
  const b = app.session.backend, sp = suporte();
  await carregarChave(app);
  const hoje = () => avisosDeHoje(app).catch(() => {});
  if (!b.push) { hoje(); return { titulo: 'Avisos ativados', texto: 'Os avisos do dia aparecem quando você abrir a Gaveta. Para avisar com o app fechado, a Gaveta precisa da nuvem ligada.' }; }
  if (!sp.push) { hoje(); return { titulo: 'Avisos ativados', texto: 'Os avisos do dia aparecem quando você abrir a Gaveta. Este navegador não recebe avisos com o app fechado; no Android, use o Chrome com a Gaveta instalada.' }; }
  if (!vapid()) { hoje(); return { titulo: 'Avisos ativados', texto: 'Os avisos do dia aparecem quando você abrir a Gaveta. Avisos com o app fechado ficam disponíveis quando a Gaveta terminar de configurar o servidor de avisos. Quando ficar pronto, este aparelho se inscreve sozinho, na próxima vez que você abrir o app.' }; }
  try { await ligar(app); return { titulo: 'Avisos ligados', texto: 'Pronto. Você vai receber os avisos neste aparelho, mesmo com o app fechado.' }; }
  catch (e) { hoje(); return { titulo: 'Avisos ativados ao abrir o app', texto: `Os avisos do dia aparecem quando você abrir a Gaveta, mas não consegui ligar os avisos com o app fechado agora. ${e.message} Tente de novo em Notificações.` }; }
}

/* ---------- Ações ---------- */
async function ligar(app) {
  const b = app.session.backend, chave = vapid(), sp = suporte();
  if (!b.push) throw new Error('Para avisar com o app fechado, a nuvem precisa estar ligada.');
  if (!chave) throw new Error('As notificações ainda não foram configuradas pelo dono do app.');
  if (!sp.push) throw new Error(sp.ios && !sp.instalado ? 'No iPhone, adicione a Gaveta à Tela de Início e abra por lá.' : 'Este navegador não recebe notificações com o app fechado.');
  const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (perm !== 'granted') throw new Error(perm === 'denied' ? 'O navegador bloqueou as notificações. Libere nas configurações do site (cadeado ao lado do endereço) e tente de novo.' : 'Sem a sua permissão, não dá para mandar avisos.');
  const reg = await registro(true); if (!reg?.pushManager) throw new Error('O app ainda não terminou de instalar neste aparelho. Feche e abra de novo, pelo endereço com https.');
  const ap = await aparelhoDe(b.uid, true);
  let sub = await reg.pushManager.getSubscription();
  const mesma = k => { if (!k) return false; const a = new Uint8Array(k); return a.length === chave.length && a.every((x, i) => x === chave[i]); };
  if (sub && !mesma(sub.options?.applicationServerKey)) { await sub.unsubscribe().catch(() => {}); sub = null; }
  sub ||= await comPrazo(reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chave }), 15000, 'O serviço de notificações do navegador não respondeu. Confira a internet e tente de novo.');
  const j = sub.toJSON();
  await b.pushInscrever({ aparelho: ap.id, endpoint: j.endpoint, p256dh: j.keys?.p256dh, auth: j.keys?.auth, nome: nomeAparelho() });
  marcaQuer(b.uid, '1');
  ultimo = ''; await sincronizar(app, { forcar: true });
  await atualizaSituacao(app);
}
async function desligar(app) {
  const b = app.session.backend, ap = await aparelhoDe(b.uid), reg = await registro(), sub = await reg?.pushManager?.getSubscription().catch(() => null);
  if (ap) await b.pushDesligar(ap.id);
  await sub?.unsubscribe().catch(() => {});
  if (ap) await esquecerAparelho(ap.id).catch(() => {}); // a próxima vez cria uma chave nova
  marcaQuer(b.uid, '0'); // não inscreve de novo sozinho
  ultimo = ''; await atualizaSituacao(app);
}
async function teste(app) {
  const aviso = { id: 'teste', tipo: 'teste', quando: new Date(Date.now() - 1000), titulo: 'Aviso de teste', texto: 'Tudo certo: a Gaveta consegue avisar neste aparelho, mesmo com o app fechado.', tela: 'notificacoes', tag: 'teste' };
  if (!info.inscrito) {
    if (permissao() !== 'granted') { const p = await Notification.requestPermission(); if (p !== 'granted') throw new Error('Sem a sua permissão, não dá para mostrar avisos.'); }
    await mostrarAqui(aviso.titulo, 'Assim aparecem os avisos da Gaveta neste aparelho.', 'teste', 'notificacoes');
    return 'Aviso mostrado. Este teste não passa pelo servidor.';
  }
  await sincronizar(app, { forcar: true, extra: [aviso] });
  try { const r = await app.session.backend.pushTeste(); return r?.enviados ? 'Aviso enviado. Ele chega em alguns segundos.' : 'O aviso entrou na fila e deve chegar em até 5 minutos.'; }
  catch { return 'O aviso entrou na fila e deve chegar em até 5 minutos. Se não chegar, peça ao dono do app para conferir a Edge Function (NOTIFICACOES.md).'; }
}
/** Para o assistente de configuração: inscreve este aparelho (se ainda não estiver) e manda o aviso de teste pelo servidor. */
export async function testarAparelho(app) { await ligar(app); return teste(app); } // ligar de novo também troca a inscrição feita com uma chave antiga
const executa = (app, fn, ok) => async e => {
  const bt = e?.currentTarget; if (bt) bt.disabled = true;
  try { const m = await fn(app); toast(typeof m === 'string' ? m : ok); } catch (x) { toast(x.message, true); }
  finally { if (bt) bt.disabled = false; app.tela(); }
};

/* ---------- Tela ---------- */
const SEM = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const quando = d => `${d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', '')} às ${d.getHours()}h`;

function exemploNotif(ex) {
  return h('figure', { class: 'notif-exemplo', 'aria-label': 'Exemplo de aviso' },
    h('div', { class: 'notif-cartao' }, h('div', { class: 'notif-topo' }, h('img', { src: 'icon-192.png', alt: '' }), h('span', null, 'Gaveta'), h('span', { class: 'mudo' }, 'agora')), h('strong', null, ex.titulo), h('p', null, ex.texto)),
    h('figcaption', { class: 'mudo peq' }, ex.ficticio ? 'Exemplo fictício. Os seus avisos usam as suas contas.' : 'Exemplo com as suas contas.'));
}

function situacao(app) {
  const b = app.session.backend, sp = suporte(), perm = permissao(), st = pessoal(app);
  const ex = N.exemplo(st, st?.notificacoes);
  if (!b.push) { // modo local
    return folha('Neste aparelho',
      h('p', { class: 'nota aviso' }, 'Para avisar com o app fechado, a Gaveta precisa da nuvem ligada (veja NUVEM.md). No modo local, os dados existem só neste navegador e nenhum servidor pode mandar um aviso.'),
      h('p', null, 'Mesmo assim, dá para receber os avisos do dia quando você abrir o app.'), exemploNotif(ex),
      perm === 'granted' ? [h('p', { class: 'nota' }, 'Os avisos ao abrir o app estão permitidos neste aparelho.'), h('div', { class: 'linha' }, h('button', { class: 'bt', onclick: executa(app, teste) }, 'Mostrar um aviso de teste aqui'))]
        : perm === 'denied' ? h('p', { class: 'nota erro' }, 'O navegador bloqueou as notificações deste site. Libere nas configurações do site e volte aqui.')
          : sp.notif ? h('button', { class: 'bt pri', onclick: executa(app, async () => { if (await Notification.requestPermission() !== 'granted') throw new Error('Sem a sua permissão, não dá para mostrar avisos.'); marcaQuer(b.uid, '1'); }, 'Pronto. Os avisos do dia aparecem quando você abrir o app.') }, 'Permitir avisos ao abrir o app')
            : h('p', { class: 'nota' }, 'Este navegador não mostra notificações.'));
  }
  const chip = info.inscrito ? h('span', { class: 'chip paga' }, 'Ligadas') : perm === 'denied' ? h('span', { class: 'chip atrasada' }, 'Bloqueadas') : h('span', { class: 'chip' }, 'Desligadas');
  const notas = [
    !vapid() && h('p', { class: 'nota aviso' }, 'Avisos com o app fechado ficam disponíveis quando a Gaveta terminar de configurar o servidor de avisos. Enquanto isso, os avisos do dia aparecem quando você abrir o app.'),
    !vapid() && perm === 'granted' && quer(b.uid) === '1' && h('p', { class: 'nota' }, 'Este aparelho já está na espera: quando o servidor de avisos ficar pronto, ele se inscreve sozinho, na próxima vez que você abrir o app.'),
    sp.ios && !sp.instalado && h('p', { class: 'nota aviso' }, 'No iPhone, os avisos só funcionam com a Gaveta na Tela de Início: toque em Compartilhar, depois em Adicionar à Tela de Início, e abra o app por lá. Precisa do iOS 16.4 ou mais novo.'),
    !sp.push && !(sp.ios && !sp.instalado) && h('p', { class: 'nota' }, 'Este navegador não recebe notificações com o app fechado. No Android, use o Chrome com a Gaveta instalada na tela inicial.'),
    perm === 'denied' && h('p', { class: 'nota erro' }, 'O navegador bloqueou as notificações deste site. Libere nas configurações do site (no Chrome: cadeado ao lado do endereço > Permissões > Notificações) e volte aqui.'),
    info.erro && h('p', { class: 'nota erro' }, info.erro),
  ];
  const podeLigar = vapid() && sp.push && perm !== 'denied' && !info.inscrito;
  const esperar = !vapid() && sp.notif && perm !== 'denied' && !(perm === 'granted' && quer(b.uid) === '1');
  const ativarEspera = async () => { if (perm !== 'granted' && await Notification.requestPermission() !== 'granted') throw new Error('Sem a sua permissão, não dá para mostrar avisos.'); marcaQuer(b.uid, '1'); avisosDeHoje(app).catch(() => {}); };
  return folha(null, h('div', { class: 'linha' }, h('h2', null, 'Neste aparelho'), chip),
    h('p', null, info.inscrito ? 'Você recebe os avisos neste aparelho mesmo com o app fechado. Cada aparelho é ligado à parte.' : 'Receba um aviso no celular quando uma conta estiver para vencer, a fatura for fechar ou um imposto vencer, mesmo com o app fechado. Veja como fica:'),
    !info.inscrito && exemploNotif(ex), ...notas,
    h('div', { class: 'linha' },
      podeLigar && h('button', { class: 'bt pri', onclick: executa(app, ligar, 'Notificações ligadas neste aparelho.') }, 'Ligar notificações neste aparelho'),
      esperar && h('button', { class: 'bt pri', onclick: executa(app, ativarEspera, 'Pronto. Os avisos do dia aparecem ao abrir o app, e este aparelho se inscreve sozinho quando o servidor de avisos ficar pronto.') }, 'Ativar avisos'),
      info.inscrito && h('button', { class: 'bt', onclick: executa(app, teste) }, 'Mandar um aviso de teste agora'),
      !info.inscrito && perm === 'granted' && h('button', { class: 'bt', onclick: executa(app, teste) }, 'Mostrar um aviso de teste aqui'),
      info.inscrito && h('button', { class: 'bt txt perigo', onclick: async e => { if (await confirmar('Desligar neste aparelho?', 'Os avisos pendentes deste aparelho serão apagados do servidor. Os outros aparelhos continuam recebendo.', 'Desligar')) executa(app, desligar, 'Notificações desligadas neste aparelho.')(e); } }, 'Desligar neste aparelho')),
    !vapid() && h('p', { class: 'admin-link' }, h('a', { href: '#config-avisos', class: 'mudo peq' }, 'Para quem administra a Gaveta: configurar o servidor de avisos')));
}

function escolhas(app) {
  const p = app.state.notificacoes, push = app.session.backend.push && vapid();
  const muda = fn => e => { fn(e.target); app.salvar(); };
  const marca = (rotulo, ligado, fn, dica) => h('label', null, h('input', { type: 'checkbox', checked: ligado, onchange: muda(fn) }), h('span', null, rotulo, dica && h('small', { class: 'mudo peq notif-dica' }, dica)));
  return folha('O que avisar',
    h('p', { class: 'mudo' }, 'Vale para todos os aparelhos ligados. Os avisos são recalculados sempre que você abre o app ou salva uma alteração.'),
    h('fieldset', null, h('legend', null, 'Contas a vencer'), h('div', { class: 'opcoes duas-col' },
      marca('3 dias antes', p.conta.d3, t => { p.conta.d3 = t.checked; }), marca('1 dia antes', p.conta.d1, t => { p.conta.d1 = t.checked; }), marca('No dia', p.conta.d0, t => { p.conta.d0 = t.checked; }))),
    h('fieldset', null, h('legend', null, 'Outros avisos'), h('div', { class: 'opcoes' },
      marca('Fatura do cartão fechando', p.fatura, t => { p.fatura = t.checked; }, 'Um dia antes de fechar, para você decidir se compra agora ou depois.'),
      marca('Despesa do ano chegando', p.anual, t => { p.anual = t.checked; }, 'IPVA, IPTU, seguro e outras de Despesas do ano: 7 dias e 1 dia antes.'),
      marca(['Imposto das ações (', termo('darf', 'DARF'), ')'], p.darf, t => { p.darf = t.checked; }, '5 dias e 1 dia antes do vencimento, quando houver imposto a pagar no IR das ações.'),
      marca('Meta da semana', p.meta, t => { p.meta = t.checked; }, 'Quanto falta para o cofrinho com prazo mais perto, uma vez por semana.'),
      marca('Resumo do mês', p.resumo, t => { p.resumo = t.checked; }, 'No dia 1, um convite para ver como foi o mês que acabou.'))),
    h('div', { class: 'grade' },
      campo('Horário dos avisos', h('select', { value: String(p.hora), onchange: muda(t => { p.hora = +t.value; }) }, Array.from({ length: 17 }, (_, i) => i + 6).map(x => h('option', { value: String(x) }, `${x}h`))), 'No horário do seu celular.'),
      p.meta && campo('Dia da meta da semana', h('select', { value: String(p.diaMeta), onchange: muda(t => { p.diaMeta = +t.value; }) }, SEM.map((n, i) => h('option', { value: String(i) }, n[0].toUpperCase() + n.slice(1)))))),
    h('div', { class: 'opcoes' },
      marca('Esconder os valores', p.discreto, t => { p.discreto = t.checked; }, 'O aviso diz só o nome ("Luz vence amanhã"), sem o valor. Bom se a tela do celular fica à vista.'),
      !push && marca('Mostrar os avisos do dia ao abrir o app', p.aoAbrir, t => { p.aoAbrir = t.checked; }, 'Funciona sem a nuvem: aparece uma vez por dia, quando você abre a Gaveta.')));
}

function proximos(app) {
  const st = app.state, lista = N.planejar(st, st.notificacoes, new Date()).filter(a => a.tipo !== 'renovar');
  if (!lista.length) return folha('Próximos 30 dias', h('p', { class: 'mudo' }, 'Nada para avisar nos próximos 30 dias. Cadastre as contas em Contas a vencer e as despesas do ano para receber avisos.'),
    h('div', { class: 'linha' }, h('button', { class: 'bt', onclick: () => app.ir('contas') }, 'Contas a vencer'), h('button', { class: 'bt txt', onclick: () => app.ir('anuais') }, 'Despesas do ano')));
  const item = a => h('li', { class: 'aviso-item' }, h('span', { class: 'mudo peq' }, quando(a.quando)), h('strong', null, a.titulo), h('span', null, a.texto));
  return folha('Próximos 30 dias', h('p', { class: 'mudo' }, `${plural(lista.length, 'aviso programado', 'avisos programados')} com as suas escolhas.`),
    h('ul', { class: 'avisos-lista' }, lista.slice(0, 8).map(item)),
    lista.length > 8 && h('details', null, h('summary', null, `Ver os outros ${lista.length - 8}`), h('ul', { class: 'avisos-lista' }, lista.slice(8).map(item))));
}

const privacidade = () => folha('O que o servidor vê',
  h('p', null, 'Quase nada. Cada aparelho cria uma chave de notificação própria, que fica guardada só nele. O texto de cada aviso ("Luz R$ 230,00 vence amanhã") é cifrado com essa chave antes de sair do celular.'),
  h('p', null, 'O servidor guarda só a hora de envio, o tipo do aviso (por exemplo, "conta") e o texto embaralhado. Na hora certa, ele repassa o texto como chegou; quem abre é o próprio celular. Se a chave sumir (por exemplo, ao limpar os dados do navegador), aparece só "Você tem um aviso na Gaveta". Basta desligar e ligar de novo.'),
  h('p', { class: 'mudo peq' }, 'Os avisos usam as suas finanças pessoais. Se você não abrir o app por quase um mês, os avisos param: abra a Gaveta para renovar.'));

function tela(app, t) {
  ganchos(app);
  try { localStorage.setItem('gaveta-avisos-oferta', '1'); } catch { /* sem armazenamento */ }
  if (info.uid !== app.session.backend.uid || !info.pronto) info = { ...info, uid: app.session.backend.uid };
  queueMicrotask(() => { carregarChave(app); atualizaSituacao(app); });
  if (app.session.active) return [cab(t), folha(null, h('p', null, `Os avisos usam as suas finanças pessoais, e você está em ${app.session.spaceName}.`), h('button', { class: 'bt pri', onclick: () => app.trocaEspaco?.('') }, 'Ir para as finanças pessoais'))];
  const b = app.session.backend, perm = permissao(), st = app.state, prox = N.planejar(st, st.notificacoes, new Date()).filter(a => a.tipo !== 'renovar')[0];
  const ligadas = b.push ? info.inscrito : perm === 'granted';
  const topo = resumoTela({ rotulo: 'Notificações', tom: ligadas ? 'pos' : perm === 'denied' ? 'neg' : null,
    valor: ligadas ? (b.push ? 'Ligadas neste aparelho' : 'Ligadas ao abrir o app') : perm === 'denied' ? 'Bloqueadas pelo navegador' : 'Desligadas neste aparelho',
    frase: prox ? `Próximo aviso, ${quando(prox.quando)}: ${prox.titulo}.` : 'Nenhum aviso programado para os próximos 30 dias.' });
  return [cab(t), h('div', { class: 'pilha notif' }, topo, situacao(app), verDetalhes('notificacoes', 'Ver o que avisar, os próximos avisos e a privacidade', escolhas(app), proximos(app), privacidade()))];
}

/**
 * Estado dos avisos para o resumo da tela Segurança: { ligadas, bloqueadas, grupo, valor, frase }. Só leitura;
 * pede ao navegador a situação deste aparelho (a tela redesenha se ela mudar).
 */
export function estadoAvisos(app) {
  if (app.session.active) return { ligadas: false, bloqueadas: false, grupo: true, valor: 'Nas finanças pessoais', frase: `Os avisos usam as finanças pessoais, e você está em ${app.session.spaceName}.` };
  if (info.uid !== app.session.backend.uid || !info.pronto) { info = { ...info, uid: app.session.backend.uid }; queueMicrotask(() => { carregarChave(app); atualizaSituacao(app); }); }
  const b = app.session.backend, perm = permissao(), st = app.state, prox = N.planejar(st, st.notificacoes, new Date()).filter(a => a.tipo !== 'renovar')[0];
  const ligadas = b.push ? info.inscrito : perm === 'granted';
  return { ligadas, bloqueadas: !ligadas && perm === 'denied', grupo: false,
    valor: ligadas ? (b.push ? 'Ligadas neste aparelho' : 'Ligadas ao abrir o app') : perm === 'denied' ? 'Bloqueadas pelo navegador' : 'Desligadas neste aparelho',
    frase: prox ? `Próximo aviso, ${quando(prox.quando)}: ${prox.titulo}.` : 'Nenhum aviso programado para os próximos 30 dias.' };
}
export const TELAS = { notificacoes: ['Notificações', tela] };
export const FERR = [['notificacoes', 'Notificações', 'Avisos no celular de contas, fatura, impostos e metas, mesmo com o app fechado.']];
/** Na Visão geral: liga os ganchos e, uma vez, oferece as notificações a quem já tem contas cadastradas. */
export function avisos(app) {
  ganchos(app);
  const s = app.state, b = app.session.backend;
  if (app.session.active || !s.bills?.length || !b.push || !vapid() || !suporte().push || permissao() !== 'default') return [];
  try { if (localStorage.getItem('gaveta-avisos-oferta')) return []; } catch { return []; }
  return [['Quer um aviso no celular quando uma conta estiver para vencer, mesmo com o app fechado?', 'Ver notificações', () => app.ir('notificacoes')]];
}
export function blocoVisao() { return null; }
