import { makeBackend } from './backend.js'; import { Session, Digital } from './session.js'; import * as Trava from './trava.js'; import { LOCK_MINUTES } from './config.js';
import { h, toast, campo, icone, janela, confirmar, some, vibra, plural } from './ui.js'; import { TELAS, novoTx } from './telas.js'; import { lancarFalando, opcoesLancar, abrirNovaRegra } from './dia.js'; import { passoAPasso } from './planejar.js'; import * as Drive from './drive.js'; import { pendentes } from './dia.js'; import { summary, months } from './finance.js';
import * as Merc from './mercado-calc.js';
import { abrirBusca, buscaAberta } from './busca.js'; import { abrirDuvidas, botaoDuvidasLigado } from './ajuda.js';
import { AREAS, HUBS, areaDe, cartoes, irmas, conhece, abasDoGrupo, redireciona } from './navegacao.js'; import * as Apr from './apresentacao.js'; import * as Ret from './retomada.js'; import { ganchos as ganchosAvisos } from './notificacoes.js';

if (top !== self) { document.documentElement.replaceChildren(); throw new Error('A Gaveta não abre dentro de outra página.'); }
const root = document.getElementById('app'), backend = makeBackend();
let s = null, status = '', timer, retry, voltando = false; const rolagem = {};
let trancada = false, foraDesde = 0, graca = 0, pausada = 0, foraTimer; // trava rápida da tela (a chave do cofre continua na memória)
export const app = { get state() { return s.state; }, get session() { return s; }, mes: '', filtro: '', periodo: '', params: {}, ir(t, p = {}) { app.params = p; voltando = false; if (location.hash === '#' + t) tela(); else location.hash = t; }, salvar() { s.save(); tela(); }, tela, sair, trancar: () => trancar(), get sessaoAte() { return expira; }, pausaTrava: () => { pausada++; let feito = false; return () => { if (!feito) { feito = true; pausada = Math.max(0, pausada - 1); } }; }, get trancada() { return trancada; } };

/* ---------- Mapa de navegação (js/navegacao.js): 5 áreas + Conta. O menu abre a tela de entrada (hub) de cada área; dentro de uma tela, a migalha volta para ela. ---------- */
const entrada = id => TELAS[id] || HUBS[id];
conhece(id => !!TELAS[id]);
let deOnde = ''; // tela de onde a pessoa veio (para a migalha usar o voltar do navegador quando veio da hub)
/** Grupos para a busca geral: [nome, [[tela, nome, ícone]]]. */
const GRUPOS = AREAS.map(a => [a.nome, cartoes(a).filter((k, i, l) => !k.params && l.findIndex(x => x.tela === k.tela) === i).map(k => [k.tela, TELAS[k.tela]?.[0] || k.nome, a.ic])]);
const buscar = () => { if (s?.state && !trancada) { fechaMenu(); abrirBusca(app, GRUPOS); } };
app.buscar = buscar; app.duvidas = o => abrirDuvidas(app, o);
const kbd = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? '⌘ K' : 'Ctrl K';

/* ---------- Compartilhar para a Gaveta e atalhos do ícone: o pedido espera o login e fica só na memória (nunca no armazenamento). ---------- */
let pedido = null;
{
  const q = new URLSearchParams(location.search), hash = location.hash.slice(1), partes = [...new Set(['title', 'text', 'url'].map(k => (q.get(k) || '').trim()).filter(Boolean))];
  const atalho = { saida: 'saida', colar: 'colar', falar: 'falar' }[q.get('atalho')] || { 'lancar-saida': 'saida', falar: 'falar' }[hash];
  const texto = partes.join('\n'), qr = partes.map(x => x.match(/https:\/\/\S+/)?.[0]).find(u => u && Merc.lerQR(u));
  // Cupom fiscal: o endereço da nota (QR code compartilhado) ou o texto da página da nota vão ao Mercado; o resto vai ao Colar do banco.
  if (qr) pedido = { mercado: { qr: Merc.lerQR(qr).url } }; else if (Merc.pareceNota(texto)) pedido = { mercado: { nota: texto.slice(0, 200000) } };
  else if (q.has('compartilhado') || partes.length) pedido = { texto: texto.slice(0, 20000) }; else if (atalho) pedido = { atalho };
  if (pedido) history.replaceState(null, '', location.pathname); // tira o texto da barra de endereço e do histórico
}
function cumprePedido() {
  const p = pedido; pedido = null; if (!p) return;
  if (p.mercado) app.ir('mercado', p.mercado); else if (p.texto != null) app.ir('colar', { texto: p.texto }); else if (p.atalho === 'colar') app.ir('colar'); else if (p.atalho === 'saida') novoTx(app, 'out'); else if (p.atalho === 'falar') lancarFalando(app);
}

/* ---------- Barra de baixo (celular): Início, Dinheiro, o + dourado, Planejar e Investir. Renda e IR e Ajuda e conta ficam no ícone do perfil. ---------- */
const BASE = ['inicio', 'dinheiro', '+', 'planejar', 'investir'];
// O menu lateral não abre mais por cima no celular; estas funções só limpam um estado antigo.
const menuAberto = () => root.classList.contains('aberto');
function fechaMenu() { if (!menuAberto()) return; root.classList.remove('aberto'); if (history.state?.menu) history.back(); }
/** Folha que sobe de baixo (no computador, um cartão perto do botão Lançar). É um dialog: o voltar do Android também a fecha. */
function folhaBaixo(rotulo, classe, kids) {
  const d = h('dialog', { class: 'folha-baixo ' + classe, 'aria-label': rotulo }, kids(() => d.close()));
  d.addEventListener('click', e => { if (e.target === d) d.close(); }); d.addEventListener('close', () => d.remove());
  document.body.append(d); d.showModal(); return d;
}
function lancar() {
  vibra(8);
  folhaBaixo('Lançar', 'lancar-folha', fecha => [h('h2', null, 'O que você quer lançar?'),
    h('div', { class: 'opcoes-lancar' }, opcoesLancar(app, novoTx).map(([n, sub, ic, tom, f]) => h('button', { type: 'button', class: 'opcao-lancar', onclick: () => { fecha(); f(); } }, h('span', { class: 'ic-tom', 'data-tom': tom }, icone(ic)), h('span', null, h('b', null, n), h('small', null, sub))))),
    h('button', { type: 'button', class: 'bt txt repetir-mes', onclick: () => { fecha(); abrirNovaRegra(app); } }, icone('repete'), 'Algo que se repete todo mês'),
    h('p', { class: 'nota linha peq' }, icone('check'), 'Qualquer caminho confere repetidos e já atualiza plano, caixinhas e relatório.'),
    h('button', { type: 'button', class: 'bt txt fechar-folha', onclick: fecha }, 'Fechar')]);
}
/** Perfil (celular): Renda e IR, Ajuda e conta, aparência, troca Pessoal/grupo e sair. */
function perfil() {
  vibra(6); const id = root.dataset.tela;
  const item = (k, n, ic, fecha) => h('a', { href: '#' + k, 'aria-current': k === id && 'page', onclick: () => { app.params = {}; voltando = false; fecha(); if (k === id) tela(); } }, h('span', { class: 'ic-tom', 'data-tom': 'neu' }, icone(ic)), h('span', null, h('b', null, TELAS[k]?.[0] || n)), icone('direita'));
  folhaBaixo('Renda, ajuda e conta', 'perfil-folha', fecha => [
    h('div', { class: 'perfil-cab' }, h('span', { class: 'perfil-ic', 'aria-hidden': 'true' }, icone('usuario')), h('div', null, h('b', null, s.active ? s.spaceName : 'Finanças pessoais'), h('span', { class: 'mudo peq' }, h('i', { class: 'ponto-status ' + statusClasse(), 'aria-hidden': 'true' }), status)), s.email && h('span', { class: 'vh' }, s.email)),
    s.groups.length > 0 && h('label', { class: 'campo-linha' }, h('span', null, 'Finanças de'), h('select', { value: s.active, onchange: e => { fecha(); trocaEspaco(e.target.value); } }, h('option', { value: '' }, 'Pessoal'), s.groups.map(g => h('option', { value: g.id }, g.name)))),
    ...AREAS.slice(4).map(a => h('div', { class: 'perfil-grupo' }, h('div', { class: 'perfil-grupo-cab' }, h('h3', null, a.nome), h('a', { href: '#' + a.hub, class: 'bt txt', onclick: () => { app.params = {}; voltando = false; fecha(); if (a.hub === id) tela(); } }, 'Ver tudo')),
      h('div', { class: 'perfil-lista' }, cartoes(a).map(k => item(k.tela, k.nome, a.ic, fecha))))),
    seletorTema(),
    h('div', { class: 'linha perfil-acoes' }, travaLigada() && h('button', { type: 'button', class: 'bt', onclick: () => { fecha(); trancar(); } }, icone('cadeado'), 'Trancar a tela'), h('button', { type: 'button', class: 'bt', onclick: () => { fecha(); sairPedido(); } }, backend.remote ? 'Sair da conta' : 'Trancar o cofre')),
    s.email && h('p', { class: 'mudo peq' }, s.email), expira > 0 && h('p', { class: 'mudo peq sessao-ate' }, ateTexto())]);
}
const statusClasse = () => status === 'Salvando…' ? 'salvando' : status === 'Não foi salvo' ? 'erro' : '';
function mostraStatus() { const el = document.getElementById('status'); if (el) el.textContent = status; const p = document.querySelector('.status-lado'); if (p) p.className = 'status-lado ' + statusClasse(); const t = document.getElementById('status-topo'); if (t) { t.className = 'status-topo ' + statusClasse(); t.lastChild.textContent = status === 'Salvando…' ? 'Salvando…' : status === 'Não foi salvo' ? 'Não salvo' : 'Salvo'; } }

/* ---------- Aparência: automático (segue o celular), claro ou escuro. Fica só neste aparelho. ---------- */
const TEMAS = { auto: 'Automático', claro: 'Claro', escuro: 'Escuro' };
const lerTema = () => { try { return TEMAS[localStorage.getItem('prumo-tema')] ? localStorage.getItem('prumo-tema') : 'auto'; } catch { return 'auto'; } };
function aplicaTema(t = lerTema()) {
  document.documentElement.dataset.tema = t;
  const escuro = t === 'escuro' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', escuro ? '#0C1512' : '#F5F3EE');
}
aplicaTema(); matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => aplicaTema());
const guardaTema = t => { try { localStorage.setItem('prumo-tema', t); } catch {} aplicaTema(t); };
const seletorTema = () => h('label', { class: 'tema campo-linha' }, icone('tema'), h('span', null, 'Aparência'), h('select', { value: lerTema(), onchange: e => guardaTema(e.target.value) }, Object.entries(TEMAS).map(([k, n]) => h('option', { value: k }, n))));
/** Botão do menu lateral: troca automático → claro → escuro. */
function botaoTema() {
  const prox = { auto: 'claro', claro: 'escuro', escuro: 'auto' }, t = lerTema();
  return h('button', { type: 'button', id: 'tema', class: 'bt-tema', 'aria-label': `Aparência: ${TEMAS[t].toLowerCase()}. Trocar para ${TEMAS[prox[t]].toLowerCase()}`, title: `Aparência: ${TEMAS[t]}`, onclick: e => { guardaTema(prox[lerTema()]); e.currentTarget.replaceWith(botaoTema()); document.getElementById('tema')?.focus(); } }, icone(t === 'auto' ? 'auto' : t === 'claro' ? 'sol' : 'lua'));
}
const saudacao = () => { const h = new Date().getHours(); return h < 5 ? 'Boa noite' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; };
const hojeExtenso = () => { const t = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).replace('-feira', ''); return t[0].toUpperCase() + t.slice(1); };

function tela() {
  if (!s?.state || trancada) return;
  some();
  let id = location.hash.slice(1); if (!entrada(id)) id = 'visao';
  { let semR = false; try { semR = localStorage.getItem('gaveta-sem-redirecionar') === '1'; } catch {} const r = semR ? null : redireciona(id, app.params || {}); if (r && entrada(r[0])) { const pr = { ...r[1] }; for (const k of Object.keys(pr)) if (pr[k] === undefined) delete pr[k]; app.params = pr; id = r[0]; try { history.replaceState(history.state, '', '#' + id); } catch {} } }
  const ms = months(s.state); if (!ms.includes(app.mes)) app.mes = ms.at(-1) || '';
  const rev = summary(s.state, '').review, venc = pendentes(s.state).length, focus = document.activeElement?.id, y = scrollY, same = root.dataset.tela === id, antes = root.dataset.tela;
  if (antes && !same) { rolagem[antes] = y; deOnde = antes; }
  const area = areaDe(id);
  const alertas = { dinheiro: rev + venc }, txtAlerta = { dinheiro: [rev && `${rev} para revisar`, venc && plural(venc, 'conta para pagar', 'contas para pagar')].filter(Boolean).join(', ') };
  const vai = k => () => { app.params = {}; voltando = false; vibra(6); if (k === id) tela(); };
  const linkArea = a => { const k = a.hub, n = alertas[a.id] || 0; return h('a', { class: 'area', href: '#' + k, 'aria-current': a === area && 'page', onclick: vai(k) }, h('span', { class: 'area-ic' }, icone(a.ic)), h('span', { class: 'area-txt' }, h('b', null, a.nome), h('small', null, a.sub)), n > 0 && h('span', { class: 'selo', title: txtAlerta[a.id] }, n, h('span', { class: 'vh' }, ', ' + txtAlerta[a.id]))); };
  const espaco = s.groups.length > 0 && h('label', { class: 'espaco' }, h('span', null, 'Finanças de'), h('select', { id: 'espaco', value: s.active, onchange: e => trocaEspaco(e.target.value) }, h('option', { value: '' }, 'Pessoal'), s.groups.map(g => h('option', { value: g.id }, g.name))));
  const lado = h('nav', { class: 'lado', id: 'menu', 'aria-label': 'Menu principal' }, h('a', { class: 'logo', href: '#visao', onclick: vai('visao') }, h('img', { src: 'icon.svg', alt: '' }), h('span', null, 'Gaveta')), espaco,
    h('div', { class: 'areas' }, AREAS.slice(0, 5).map(linkArea)),
    h('footer', null, linkArea(AREAS[5]),
      h('div', { class: 'lado-status' }, h('span', { class: 'status-lado ' + statusClasse() }, h('i', { 'aria-hidden': 'true' }), h('span', { id: 'status' }, status)), botaoTema()),
      h('div', { class: 'lado-acoes' }, travaLigada() && h('button', { type: 'button', id: 'trancar-tela', onclick: () => trancar() }, icone('cadeado'), 'Trancar a tela'), h('button', { type: 'button', onclick: () => sairPedido() }, backend.remote ? 'Sair' : 'Trancar')),
      h('span', { class: 'lado-email' }, s.email), expira > 0 && h('span', { class: 'lado-email sessao-ate' }, ateTexto())));
  const [titulo, fn] = entrada(id), main = h('main', { tabindex: -1, class: same ? '' : 'entra' }), miolo = h('div', { class: 'miolo' });
  miolo.append(...[fn(app, titulo)].flat().filter(x => x != null && x !== false));
  main.append(cabecalho(id, area, miolo), miolo);
  try { const ga = abasDoGrupo(app, id); if (ga) miolo.prepend(ga); } catch (e) { console.error(e); }
  const base = h('nav', { class: 'base nao-print', 'aria-label': 'Navegação principal' }, BASE.map(k => { if (k === '+') return h('button', { type: 'button', class: 'lancar', 'aria-label': 'Lançar: saída, entrada, falar, colar, boleto ou extrato', onclick: lancar }, icone('mais2'));
    const a = AREAS.find(x => x.id === k), d = a.hub, n = alertas[k] || 0;
    return h('a', { href: '#' + d, 'aria-current': a === area && 'page', onclick: () => { app.params = {}; voltando = false; vibra(6); if (d === id) scrollTo({ top: 0, behavior: 'smooth' }); } }, h('span', { class: 'base-ic' }, icone(a.ic), n > 0 && h('b', { class: 'ponto' }, h('span', { class: 'vh' }, ', ' + txtAlerta[k]))), h('span', null, a.nome)); }));
  const chip = h('span', { id: 'status-topo', class: 'status-topo ' + statusClasse(), role: 'status' }, h('i', { 'aria-hidden': 'true' }), h('span', null, status === 'Salvando…' ? 'Salvando…' : status === 'Não foi salvo' ? 'Não salvo' : 'Salvo'));
  const noPerfil = AREAS.slice(4).includes(area);
  root.replaceChildren(h('div', { class: 'topo' }, h('a', { class: 'logo', href: '#visao', 'aria-label': 'Gaveta: ir para o Início', onclick: vai('visao') }, h('img', { src: 'icon.svg', alt: '' }), h('span', { 'aria-hidden': 'true' }, 'Gaveta')), s.active && h('span', { class: 'espaco-topo' }, s.spaceName), chip,
    h('button', { type: 'button', class: 'bt-busca', 'aria-label': 'Abrir a busca', title: 'Abrir a busca', onclick: buscar }, icone('lupa2')),
    travaLigada() && h('button', { type: 'button', class: 'bt-trancar', 'aria-label': 'Trancar a tela', title: 'Trancar a tela', onclick: () => trancar() }, icone('cadeado')),
    h('button', { type: 'button', class: 'bt-perfil', 'aria-label': 'Renda e IR, ajuda e conta', 'aria-haspopup': 'dialog', 'aria-current': noPerfil && 'page', onclick: perfil }, icone('usuario'))),
    h('div', { class: 'veu', onclick: fechaMenu }), h('div', { class: 'casca' }, lado, main), base, botaoDuvidas(id));
  root.dataset.tela = id; root.dataset.area = area.id; document.title = `${titulo} | Gaveta`; scrollTo(0, same ? y : voltando ? rolagem[id] || 0 : 0); voltando = false;
  if (same && focus) document.getElementById(focus)?.focus({ preventScroll: true });
}
/** Topo do conteúdo: a migalha de volta para a área (ou a saudação no Início), o título, as ações da tela, a busca e o Lançar (computador). */
function cabecalho(id, area, miolo) {
  const cab = miolo.querySelector(':scope > .cab') || h('div', { class: 'cab' }, h('h1', null, entrada(id)[0])), h1 = cab.querySelector('h1');
  const hub = id === area.hub, olho = id === 'visao' ? h('span', { class: 'olho' }, `${saudacao()} · ${hojeExtenso()}`)
    : hub ? null : h('div', { class: 'olho migalha-linha' }, h('a', { class: 'migalha', href: '#' + area.hub, onclick: voltaArea(area) }, icone('esquerda'), h('span', { class: 'vh' }, 'Voltar para '), area.nome), irmas(app, id, area));
  if (h1 && !h1.parentElement.classList.contains('titulo')) { const w = h('div', { class: 'titulo' }, olho); h1.replaceWith(w); w.append(h1); }
  cab.append(h('div', { class: 'globais nao-print' },
    h('button', { type: 'button', class: 'busca-lado', 'aria-keyshortcuts': 'Control+K Meta+K /', onclick: buscar }, icone('lupa2'), h('span', null, 'Buscar lançamento, ativo ou termo'), h('kbd', { 'aria-hidden': 'true' }, kbd())),
    h('button', { type: 'button', class: 'bt pri bt-lancar', 'aria-haspopup': 'dialog', onclick: lancar }, icone('mais2'), 'Lançar')));
  return h('div', { class: 'cabeca' + (hub ? ' cabeca-hub' : '') }, h('div', { class: 'cabeca-in' }, cab));
}
/** Migalha: se a pessoa veio da tela de entrada da área, usa o voltar (devolve a rolagem); senão, abre a tela de entrada. */
const voltaArea = area => e => { e.preventDefault(); vibra(6); app.params = {}; if (deOnde === area.hub && history.length > 1) history.back(); else { voltando = false; app.ir(area.hub); } };
/** Botão redondo "?" no canto: abre o chat de dúvidas por cima da tela atual. Some na própria aba do chat e se a pessoa desligar. */
function botaoDuvidas(id) {
  if (!botaoDuvidasLigado() || (id === 'tutorial' && app.params.aba === 'duvidas')) return null;
  return h('button', { type: 'button', class: 'bt-duvidas nao-print', 'aria-label': 'Tirar dúvidas', title: 'Tirar dúvidas', 'aria-haspopup': 'dialog', onclick: () => { vibra(6); abrirDuvidas(app); } }, h('span', { 'aria-hidden': 'true' }, '?'));
}
/** Troca entre as finanças pessoais e as de um grupo compartilhado. */
async function trocaEspaco(id) {
  try { await s.switchTo(id); Ret.atualizar({ espaco: s.active }).catch(() => {}); app.mes = app.filtro = app.periodo = ''; app.params = {}; root.classList.remove('aberto'); if (history.state?.menu) history.replaceState(null, ''); tela(); toast(`Você está em: ${s.spaceName}.`); }
  catch (x) { toast(x.message, true); tela(); }
}
app.trocaEspaco = trocaEspaco;
async function sairPedido() { if (s?.unsaved && !await confirmar('Há uma alteração sem salvar', 'A última alteração ainda não foi gravada. Se sair agora, ela se perde.', 'Sair mesmo assim')) return; sair(); }
async function sair(msg) { Drive.esquecer(); clearTimeout(timer); clearTimeout(retry); clearTimeout(foraTimer); fechaAviso(); expira = 0; trancada = false; foraDesde = 0; const x = s; s = null; await Ret.apagar().catch(() => {}); document.querySelectorAll('dialog').forEach(d => d.close()); root.replaceChildren(); history.replaceState(null, '', location.pathname); app.params = {}; app.mes = app.filtro = app.periodo = ''; await x?.lock(); acesso('entrar'); if (msg) toast(msg); }
/* ---------- Sessão de LOCK_MINUTES (45) minutos, contados da entrada ou do último "Continuar conectado".
   Sobrevive a recarregar (js/retomada.js). 5 minutos antes do fim, com o app aberto e visível, pergunta se a pessoa continua.
   Usa o relógio de parede (Date.now): em segundo plano o navegador para os timers, então confere de novo ao voltar. ---------- */
const MINUTOS = Number(LOCK_MINUTES) > 0 ? Number(LOCK_MINUTES) : 45, VALIDADE = MINUTOS * 60000;
let expira = 0, aviso = null;
const ateTexto = () => expira ? `Sessão até ${Ret.horario(expira)}` : '';
const mostraAte = () => { for (const el of document.querySelectorAll('.sessao-ate')) el.textContent = ateTexto(); };
function agendaSessao() {
  clearTimeout(timer); if (!s?.state || !expira) return;
  const falta = expira - Date.now();
  if (falta <= 0) return fimSessao();
  if (falta <= Ret.AVISO_MS) { avisoSessao(); timer = setTimeout(agendaSessao, Math.min(falta, 1000)); return; }
  timer = setTimeout(agendaSessao, Math.min(falta - Ret.AVISO_MS, 30000));
}
function fechaAviso() { const d = aviso; aviso = null; if (d?.open) d.close(); d?.remove(); }
function avisoSessao() {
  if (document.visibilityState === 'hidden' || trancada) return;
  if (!aviso?.isConnected) {
    const sim = h('button', { type: 'button', class: 'bt pri', id: 'sessao-continuar', onclick: continuar }, 'Continuar conectado');
    aviso = h('dialog', { class: 'sessao-aviso', role: 'alertdialog', 'aria-labelledby': 'sessao-titulo', 'aria-describedby': 'sessao-texto' },
      h('h2', { id: 'sessao-titulo' }, 'Você continua aí?'),
      h('p', { id: 'sessao-texto' }, 'Sua sessão termina em ', h('b', { class: 'sessao-conta' }, Ret.contagem(expira - Date.now())), '. Depois disso, a Gaveta pede a senha de novo, para proteger seus dados.'),
      h('div', { class: 'linha' }, sim, h('button', { type: 'button', class: 'bt txt', id: 'sessao-sair', onclick: () => { fechaAviso(); sairPedido(); } }, 'Sair agora')));
    aviso.addEventListener('cancel', e => e.preventDefault()); // o voltar do Android e o Esc não fecham sem escolher
    document.body.append(aviso); aviso.showModal(); sim.focus();
  }
  aviso.querySelector('.sessao-conta').textContent = Ret.contagem(expira - Date.now());
}
async function continuar() {
  if (!s?.state) return;
  const agora = Date.now(); if (agora >= expira) return fimSessao();
  fechaAviso(); expira = agora + VALIDADE; mostraAte(); agendaSessao();
  await Ret.renovar(VALIDADE, agora).catch(() => {});
  toast(`Pronto: você continua conectado até ${Ret.horario(expira)}.`);
}
/** Fim do prazo: sai da conta e apaga o pacote. Nunca com alteração sem gravar: tenta gravar de novo e confere a cada minuto. */
function fimSessao() {
  clearTimeout(timer); fechaAviso(); Ret.apagar().catch(() => {});
  if (!s?.state) return;
  if (s.unsaved) { s.save(); timer = setTimeout(fimSessao, 60000); toast('A sessão terminou, mas há uma alteração sem salvar. Estou tentando gravar antes de sair.', true); return; }
  sair(`A sessão de ${MINUTOS} minutos terminou. Entre de novo com a senha.`);
}

/* ---------- Trava rápida da tela: cobre o app e tira o conteúdo da página; a chave do cofre continua na memória. ---------- */
const travaLigada = () => !!s?.personal?.trava?.ativa;
function trancar() {
  if (!s?.state || trancada || !travaLigada()) return;
  trancada = true; clearTimeout(foraTimer); fechaAviso(); some();
  document.querySelectorAll('dialog').forEach(d => { d.close(); d.remove(); }); // nada do app fica na página, nem janelas abertas
  root.classList.remove('aberto'); if (history.state?.menu) history.replaceState(null, '');
  delete root.dataset.tela; document.title = 'Gaveta (trancada)'; document.getElementById('toast')?.replaceChildren();
  root.replaceChildren(Trava.telaTrancada(app, { voltar: destrancar, sair: async m => { if (s?.dirty && !s.pending) s.save(); await sair(m); }, erros: n => Ret.atualizar({ erros: n }).catch(() => {}) }));
}
function destrancar() { if (!trancada) return; trancada = false; foraDesde = 0; tela(); agendaSessao(); cumprePedido(); }
// Escolher arquivo ou usar a câmera leva o app para trás: nesses casos ele espera pelo menos 1 minuto antes de trancar.
addEventListener('click', e => { const el = e.target instanceof Element ? e.target : null; if (el?.closest('input[type=file]') || el?.closest('label')?.control?.type === 'file') graca = Date.now(); }, true);
document.addEventListener('visibilitychange', () => {
  if (!s?.state) return;
  const t = s.personal?.trava, emGraca = pausada > 0 || Date.now() - graca < 60000; // pausada: pedido de digital aberto
  if (document.visibilityState === 'hidden') {
    foraDesde = Date.now(); if (!t?.ativa || trancada) return;
    if (t.minutos === 0 && !emGraca) return trancar();
    clearTimeout(foraTimer); foraTimer = setTimeout(() => { if (document.visibilityState === 'hidden') trancar(); }, Math.max(1, t.minutos) * 60000); // melhor esforço: o navegador pode atrasar
    return;
  }
  clearTimeout(foraTimer);
  // De volta: se a sessão passou do prazo, sai na hora (o relógio do navegador pode ter parado em segundo plano).
  if (expira && Date.now() >= expira) { foraDesde = 0; return fimSessao(); }
  if (t?.ativa && !trancada && foraDesde && Trava.deveTrancar(t.minutos, Date.now() - foraDesde, emGraca)) trancar();
  foraDesde = 0; agendaSessao();
});
addEventListener('popstate', e => { if (menuAberto() && !e.state?.menu) { root.classList.remove('aberto'); return; } voltando = true; });
addEventListener('hashchange', () => { if (!s?.state) return; tela(); if (expira) Ret.atualizar({ tela: location.hash.slice(1) }).catch(() => {}); });
addEventListener('keydown', e => { if (e.key === 'Escape' && menuAberto()) fechaMenu(); });
// Busca: Ctrl+K ou Cmd+K em qualquer lugar; "/" fora de campos de texto. Com outra janela aberta, não abre por cima.
const digitando = el => !!el?.closest?.('input, textarea, select, [contenteditable=""], [contenteditable=true]');
addEventListener('keydown', e => {
  if (!s?.state || trancada || e.isComposing) return;
  const ctrlK = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k', barra = e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !digitando(e.target);
  if (!ctrlK && !barra) return;
  if (document.querySelector('dialog[open]') && !buscaAberta()) return;
  e.preventDefault(); buscar();
});
addEventListener('beforeunload', e => { if (s?.unsaved) e.preventDefault(); });

/** Abre o app com a sessão `novo`. o.exp: reabriu pelo pacote da aba (mantém o prazo); o.erros: tentativas de PIN que já tinham errado; o.trancar: começa com a tela trancada. */
function abrir(novo, o = {}) {
  s = novo; status = backend.remote ? 'Salvo na nuvem' : 'Salvo neste navegador';
  s.onStatus = (k, m) => { status = k === 'salvando' ? 'Salvando…' : k === 'salvo' ? (backend.remote ? 'Salvo na nuvem' : 'Salvo neste navegador') : 'Não foi salvo'; if (k === 'salvo') Drive.agendar(s, e => { if (e) toast(`A cópia no Google Drive não foi atualizada. ${e.message}`, true); }); mostraStatus(); if (k === 'erro') { toast(`${m} A última alteração ainda não foi salva. Vou tentar de novo em 30 segundos.`, true); clearTimeout(retry); retry = setTimeout(() => { if (s?.dirty && !s.pending) s.save(); }, 30000); } };
  s.onConflict = () => { tela(); toast('Os dados mudaram em outro aparelho ou aba. Carreguei a versão mais nova; refaça a última alteração.', true); };
  s.onChaveMudou = () => { Ret.apagar().catch(() => {}); }; // trocou a senha ou a chave de recuperação: recarregar volta a pedir a senha
  trancada = false; graca = foraDesde = 0; Trava.novaSessao(o.erros || 0); Apr.marcaVista();
  if (!location.hash) history.replaceState(null, '', '#visao');
  const agora = Date.now();
  if (o.exp) expira = o.exp;
  else { expira = agora + VALIDADE; const m = s.pacoteSessao(); if (m) Ret.guardar({ pack: m, tela: location.hash.slice(1), espaco: s.active }, VALIDADE, agora).catch(() => {}); }
  tela(); if (o.trancar && travaLigada()) trancar(); agendaSessao(); if (!trancada) cumprePedido();
  setTimeout(() => { if (s?.state && !trancada && !document.querySelector('dialog[open]')) passoAPasso(false); }, 300); // uma vez por aparelho
  ganchosAvisos(app); // avisos: ao abrir, depois de cada gravação e a oferta de ativar ao instalar (js/notificacoes.js)
  if (!backend.remote) navigator.storage?.persist?.().catch(() => {}); // pede ao navegador para não apagar o cofre sozinho
}

/* ---------- Cadastro, login e recuperação ---------- */
export function senhaValida(p, email) { if (p.length < 12) throw new Error('Use pelo menos 12 caracteres. Uma frase curta funciona bem.'); if (p.length > 200) throw new Error('Use até 200 caracteres.'); if (new Set(p).size < 5 || p.toLowerCase().includes(email.split('@')[0].toLowerCase()) && email.split('@')[0].length > 3) throw new Error('Senha fácil de adivinhar. Evite repetições e partes do seu e-mail.'); return p; }
const senha = (name, auto) => h('input', { type: 'password', name, required: true, autocomplete: auto, maxlength: 200 });
const mail = v => h('input', { type: 'email', name: 'email', required: true, autocomplete: 'username', maxlength: 200, value: v || '' });
const iguais = f => { if (f.get('nova') !== f.get('repete')) throw new Error('As duas senhas estão diferentes.'); return senhaValida(f.get('nova'), f.get('email') || ''); };

/** Último passo do cadastro: a pessoa escolhe as funções que fazem parte da vida dela (uma vez por aparelho). */
function perfilNoCadastro() {
  try { if (localStorage.getItem('gaveta-passo-perfil') === '1') return; localStorage.setItem('gaveta-passo-perfil', '1'); sessionStorage.setItem('gaveta-perfil-cadastro', '1'); history.replaceState(history.state, '', '#funcoes'); } catch {}
}
export const mostrarChave = k => janela('Guarde sua chave de recuperação', h('div', { class: 'pilha' }, h('p', null, 'Ela é a única forma de abrir seus dados se você esquecer a senha. Não será mostrada de novo e não temos cópia.'), h('div', { class: 'chave' }, k), h('button', { type: 'button', class: 'bt', onclick: async () => { try { await navigator.clipboard.writeText(k); toast('Chave copiada.'); } catch { toast('Não consegui copiar. Selecione e copie a chave.', true); } } }, 'Copiar chave'), h('label', { class: 'marca-linha' }, h('input', { type: 'checkbox', required: true }), 'Guardei a chave em local seguro, fora deste aparelho')), { ok: 'Continuar', cancelar: null });

/** Entrada: a apresentação da Gaveta (montada uma vez, para a sequência não recomeçar a cada troca de aba) e o formulário ao lado. */
function quadro(form, o = {}) {
  root.className = ''; root.removeAttribute('data-tela'); delete root.dataset.area; document.title = 'Gaveta: finanças e investimentos';
  let ac = root.querySelector(':scope > .acesso');
  if (!ac) { ac = Apr.casca({ criar: () => acesso('criar'), entrar: () => acesso('entrar') }, o); root.replaceChildren(ac); }
  else if (o.direto) ac.dataset.modo = 'form';
  ac.querySelector('main.quadro').replaceChildren(h('div', { class: 'quadro-in' },
    h('div', { class: 'quadro-topo' }, h('div', { class: 'logo' }, h('img', { src: 'icon.svg', alt: '' }), h('span', null, 'Gaveta')), h('button', { type: 'button', class: 'bt txt conheca', onclick: () => ac.rever() }, 'Conheça a Gaveta')),
    o.titulo && h('div', { class: 'quadro-cab' }, h('h1', null, o.titulo), o.sub && h('p', { class: 'mudo' }, o.sub)), form));
}
function formulario(kids, botao, fn) {
  const err = h('div', { role: 'alert' }), b = h('button', { class: 'bt pri', style: { justifyContent: 'center' } }, botao);
  return h('form', { onsubmit: async e => { e.preventDefault(); err.replaceChildren(); b.disabled = true; b.textContent = 'Aguarde…'; try { await fn(new FormData(e.target)); } catch (x) { err.replaceChildren(h('p', { class: 'nota erro' }, x.message)); } finally { b.disabled = false; b.textContent = botao; } } }, kids, err, b);
}
let aceitePendente = false; // conta criada que ainda espera a confirmação do e-mail: o aceite é registrado no primeiro login
const registraAceite = () => { aceitePendente = false; import('./legal.js').then(m => m.registrarAceite?.(app)).catch(() => {}); };
function acesso(aba, email, aviso, o = {}) {
  const abas = h('div', { class: 'abas', role: 'tablist', 'aria-label': 'Entrar ou criar conta' }, [['entrar', 'Entrar'], ['criar', 'Criar conta']].map(([k, n]) => h('button', { type: 'button', role: 'tab', id: 'aba-' + k, 'aria-selected': String(k === aba), onclick: () => { if (k !== aba) { acesso(k); document.getElementById('aba-' + k)?.focus(); } } }, n)));
  const local = !backend.remote && h('p', { class: 'nota' }, 'Modo local: a conta existe só neste navegador. Limpar os dados do navegador apaga o cofre, então exporte uma cópia de vez em quando.');
  const novaAba = (href, txt) => h('a', { href, target: '_blank', rel: 'noopener' }, txt);
  if (aba === 'entrar') quadro(formulario([abas, aviso && h('p', { class: 'nota' }, aviso), campo('E-mail', mail(email)), campo('Senha', senha('senha', 'current-password'))].concat(local || []), 'Entrar', async f => {
    const n = new Session(backend), r = await n.signIn(f.get('email'), f.get('senha')); if (r.recoveryKey) { await mostrarChave(r.recoveryKey); perfilNoCadastro(); } abrir(n); if (aceitePendente) registraAceite();
  }), { titulo: 'Entrar na Gaveta', sub: 'Use o e-mail e a senha da sua conta.', ...o });
  else quadro(formulario([abas, campo('E-mail', mail(email)), campo('Crie uma senha', senha('nova', 'new-password'), 'Pelo menos 12 caracteres. Prefira uma frase.'), campo('Repita a senha', senha('repete', 'new-password')),
    h('div', { class: 'aceites' },
      h('label', { class: 'marca-linha peq' }, h('input', { type: 'checkbox', name: 'aceite', required: true }), h('span', null, 'Li e aceito os ', novaAba('termos.html', 'Termos de Uso'), ' e a ', novaAba('privacidade.html', 'Política de Privacidade'), ', inclusive o uso dos meus dados financeiros para gerar os relatórios do app. Eles ficam cifrados e não são compartilhados.')),
      h('label', { class: 'marca-linha peq' }, h('input', { type: 'checkbox', name: 'entendi', required: true }), h('span', null, 'Entendi que, se eu perder a senha e a chave de recuperação, ninguém consegue recuperar meus dados.')))].concat(local || []), 'Criar conta', async f => {
    if (!f.get('aceite') || !f.get('entendi')) throw new Error('Para criar a conta, marque as duas caixas.');
    iguais(f); const n = new Session(backend), r = await n.signUp(f.get('email'), f.get('nova'));
    if (r.confirmEmail) { aceitePendente = true; return acesso('entrar', f.get('email'), 'Enviamos um link para o seu e-mail. Confirme e depois entre com a sua senha.'); }
    await mostrarChave(r.recoveryKey); perfilNoCadastro(); abrir(n); registraAceite();
  }), { titulo: 'Crie sua conta', sub: 'Leva um minuto. Seus dados são cifrados antes de sair deste aparelho.', ...o });
  if (aba === 'entrar') root.querySelector('.quadro form').append(h('button', { type: 'button', class: 'bt txt', onclick: () => esqueci() }, 'Esqueci a senha'));
  if (aba === 'entrar' && Trava.entradaDisponivel()) root.querySelector('.quadro form .abas').after(entradaDigital());
}
/** Entrar com a digital (só onde o aparelho tem a extensão PRF e a pessoa ligou a opção). A senha continua logo abaixo. */
function entradaDigital() {
  const err = h('div', { role: 'alert' }), b = h('button', { type: 'button', class: 'bt pri', id: 'entrar-digital', onclick: async () => {
    err.replaceChildren(); b.disabled = true; b.textContent = 'Aguarde…'; let ok = false;
    try { const n = new Session(backend); await n.signInDevice(await Trava.abrirComDigital()); ok = true; abrir(n); Trava.depoisDeEntrarComDigital(app); }
    catch (x) { if (x.vencida) { Digital.apagaPacote(); acesso('entrar', '', x.message); return; } err.replaceChildren(h('p', { class: 'nota erro' }, x.message)); }
    finally { if (!ok) { b.disabled = false; b.textContent = 'Entrar com a digital'; } }
  } }, 'Entrar com a digital');
  return h('div', { class: 'entrada-digital pilha' }, b, err, h('div', { class: 'linha' }, h('span', { class: 'mudo peq' }, 'Prefere digitar?'), h('button', { type: 'button', class: 'bt txt', onclick: () => document.querySelector('.quadro input[name=email]')?.focus() }, 'Usar a senha')));
}
const camposNova = () => [campo('Chave de recuperação', h('input', { name: 'chave', required: true, autocomplete: 'off', spellcheck: 'false', placeholder: 'XXXX-XXXX-…' })), campo('Nova senha', senha('nova', 'new-password'), 'Pelo menos 12 caracteres.'), campo('Repita a nova senha', senha('repete', 'new-password'))];
const voltar = () => h('button', { type: 'button', class: 'bt txt', onclick: () => acesso('entrar') }, 'Voltar para Entrar');
function esqueci() {
  if (backend.remote) { quadro(formulario([h('h1', null, 'Redefinir a senha'), h('p', null, 'Enviaremos um link para o seu e-mail. Tenha a chave de recuperação em mãos: sem ela, não há como abrir os dados.'), campo('E-mail', mail())], 'Enviar link', async f => { await backend.requestRecovery(f.get('email')); acesso('entrar', f.get('email'), 'Se houver uma conta com esse e-mail, o link chega em alguns minutos.'); })); }
  else quadro(formulario([h('h1', null, 'Redefinir a senha'), campo('E-mail', mail()), ...camposNova()], 'Redefinir senha', async f => { iguais(f); const n = new Session(backend); await n.recover(f.get('email'), f.get('chave'), f.get('nova')); abrir(n); toast('Senha redefinida.'); }));
  root.querySelector('.quadro form').append(voltar());
}
async function inicio() {
  const p = new URLSearchParams(location.hash.slice(1));
  if (p.has('access_token') || p.has('error_code')) {
    history.replaceState(null, '', location.pathname);
    if (!backend.remote || p.has('error_code')) return acesso('entrar', '', 'O link expirou ou já foi usado. Peça outro em Esqueci a senha.', { direto: true });
    if (p.get('type') !== 'recovery') return acesso('entrar', '', 'E-mail confirmado. Entre com a sua senha.', { direto: true });
    try {
      const email = await backend.adoptLink(p);
      quadro(formulario([h('h1', null, 'Definir nova senha'), h('p', { class: 'mudo' }, email), ...camposNova()], 'Redefinir senha', async f => { f.set('email', email); iguais(f); const n = new Session(backend); await n.recover(email, f.get('chave'), f.get('nova')); abrir(n); toast('Senha redefinida.'); }), { direto: true });
      root.querySelector('.quadro form').append(h('button', { type: 'button', class: 'bt txt perigo', onclick: () => janela('Apagar tudo e recomeçar', h('p', null, 'Sem a chave de recuperação, seus dados não podem ser abertos por ninguém. Esta opção exclui a conta e os dados para você criar outra.'), { ok: 'Excluir conta', perigo: true, onOk: async () => { await backend.deleteAccount(); acesso('criar', email); } }) }, 'Não tenho a chave'));
    } catch (e) { acesso('entrar', '', e.message, { direto: true }); }
    return;
  }
  if (await retomar()) return;
  acesso('entrar');
}
/**
 * Recarregou dentro do prazo: reabre direto, na mesma tela e no mesmo espaço (pessoal ou grupo), sem pedir a senha.
 * Com a trava ligada, a tela abre trancada (recarregar não pode ser um jeito de pular o PIN). Devolve false se não havia pacote válido.
 */
async function retomar() {
  let d = null; try { d = await Ret.abrir(); } catch { d = null; }
  if (!d) return false;
  root.replaceChildren(h('p', { class: 'mudo abrindo', role: 'status' }, 'Abrindo a Gaveta…'));
  const n = new Session(backend);
  try { await n.signInDevice(d.pack); n.pacoteSessao(); }
  catch (x) {
    if (x.vencida) { await Ret.apagar().catch(() => {}); acesso('entrar', '', 'A senha ou a chave de recuperação mudou. Entre de novo com a senha.'); }
    else acesso('entrar', '', `Não consegui reabrir a sessão. ${x.message} Recarregue a página para tentar de novo, ou entre com a senha.`);
    return true;
  }
  if (d.espaco) { try { await n.switchTo(d.espaco); } catch { /* sem acesso ao grupo: fica no pessoal */ } }
  if (!location.hash.slice(1) && d.tela) history.replaceState(null, '', '#' + d.tela);
  abrir(n, { exp: d.exp, erros: d.erros, trancar: true });
  return true;
}
export const recomecar = () => { s = null; clearTimeout(timer); fechaAviso(); expira = 0; Ret.apagar().catch(() => {}); history.replaceState(null, '', location.pathname); acesso('criar'); };
inicio();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
