import { makeBackend } from './backend.js'; import { Session, Digital } from './session.js'; import * as Trava from './trava.js'; import { LOCK_MINUTES } from './config.js';
import { h, svg, toast, campo, icone, medidor, janela, confirmar, some, vibra } from './ui.js'; import { TELAS, novoTx } from './telas.js'; import { botoesAtalho, lancarFalando } from './dia.js'; import { passoAPasso } from './planejar.js'; import * as Drive from './drive.js'; import { pendentes } from './dia.js'; import { summary, months } from './finance.js';
import { abrirBusca, buscaAberta } from './busca.js'; import { abrirDuvidas, botaoDuvidasLigado } from './ajuda.js';

if (top !== self) { document.documentElement.replaceChildren(); throw new Error('A Gaveta não abre dentro de outra página.'); }
const root = document.getElementById('app'), backend = makeBackend();
let s = null, status = '', timer, retry, voltando = false, ultimoUso = 0; const rolagem = {};
let trancada = false, foraDesde = 0, graca = 0, pausada = 0, foraTimer; // trava rápida da tela (a chave do cofre continua na memória)
export const app = { get state() { return s.state; }, get session() { return s; }, mes: '', filtro: '', periodo: '', params: {}, ir(t, p = {}) { app.params = p; voltando = false; if (location.hash === '#' + t) tela(); else location.hash = t; }, salvar() { s.save(); tela(); }, tela, sair, trancar: () => trancar(), pausaTrava: () => { pausada++; let feito = false; return () => { if (!feito) { feito = true; pausada = Math.max(0, pausada - 1); } }; }, get trancada() { return trancada; } };

const GRUPOS = [['Acompanhar', [['visao', 'Visão geral', 'painel'], ['fechamento', 'Fechamento do mês', 'calendario'], ['patrimonio', 'Patrimônio', 'patrimonio'], ['relatorio', 'Relatório', 'relatorio']]],
  ['Planejar', [['plano', 'Planejamento do mês', 'plano'], ['anuais', 'Despesas do ano', 'calendario'], ['metas', 'Reserva e metas', 'meta'], ['viagem', 'Viagens', 'mala'], ['carro', 'Diário do carro', 'carro'], ['ferramentas', 'Ferramentas', 'ferramentas']]],
  ['Dinheiro', [['lancamentos', 'Lançamentos', 'lista'], ['contas', 'Contas a vencer', 'sino'], ['recorrentes', 'Lançamentos automáticos', 'repetir'], ['cartoes', 'Cartões e parcelas', 'cartao'], ['importar', 'Importar arquivos', 'importar'], ['duplicados', 'Revisar duplicados', 'copia'], ['emprestimos', 'Quem me deve', 'devolver'], ['centros', 'Centros de custo', 'centros']]],
  ['Investimentos', [['carteira', 'Carteira', 'carteira'], ['cotacoes', 'Cotações', 'grafico'], ['proventos', 'Proventos', 'proventos'], ['impostos', 'IR das ações', 'imposto'], ['rendafixa', 'Renda fixa e CDI', 'taxa'], ['perfil', 'Perfil do investidor', 'perfil']]],
  ['Conta e ajuda', [['tutorial', 'Ajuda e tutorial', 'ajuda'], ['glossario', 'Glossário', 'glossario'], ['conta', 'Segurança e dados', 'cadeado'], ['trava', 'Trava com digital', 'cadeado'], ['notificacoes', 'Notificações', 'sino'], ['bancos', 'Como exportar do banco', 'banco'], ['ajuda', 'Como usar', 'ajuda'], ['sobre', 'Sobre', 'sobre']]]];
/* Grupos do menu recolhidos: lembrados só neste aparelho. O grupo da tela aberta sempre aparece aberto. */
const lerRecolhidos = () => { try { const o = JSON.parse(localStorage.getItem('gaveta-menu-grupos') || '{}'); return o && typeof o === 'object' ? o : {}; } catch { return {}; } };
function alternaGrupo(nome, btn, lista) {
  const abre = btn.getAttribute('aria-expanded') !== 'true'; btn.setAttribute('aria-expanded', String(abre)); lista.hidden = !abre;
  const o = lerRecolhidos(); if (abre) delete o[nome]; else o[nome] = 1; try { localStorage.setItem('gaveta-menu-grupos', JSON.stringify(o)); } catch {}
}
const buscar = () => { if (s?.state && !trancada) { fechaMenu(); abrirBusca(app, GRUPOS); } };
app.buscar = buscar; app.duvidas = o => abrirDuvidas(app, o);
const kbd = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? '⌘ K' : 'Ctrl K';

/* ---------- Compartilhar para a Gaveta e atalhos do ícone: o pedido espera o login e fica só na memória (nunca no armazenamento). ---------- */
let pedido = null;
{
  const q = new URLSearchParams(location.search), hash = location.hash.slice(1), partes = [...new Set(['title', 'text', 'url'].map(k => (q.get(k) || '').trim()).filter(Boolean))];
  const atalho = { saida: 'saida', colar: 'colar', falar: 'falar' }[q.get('atalho')] || { 'lancar-saida': 'saida', falar: 'falar' }[hash];
  if (q.has('compartilhado') || partes.length) pedido = { texto: partes.join('\n').slice(0, 20000) }; else if (atalho) pedido = { atalho };
  if (pedido) history.replaceState(null, '', location.pathname); // tira o texto da barra de endereço e do histórico
}
function cumprePedido() {
  const p = pedido; pedido = null; if (!p) return;
  if (p.texto != null) app.ir('colar', { texto: p.texto }); else if (p.atalho === 'colar') app.ir('colar'); else if (p.atalho === 'saida') novoTx(app, 'out'); else if (p.atalho === 'falar') lancarFalando(app);
}

/* ---------- Barra de baixo (celular): as telas mais usadas a um toque, o botão + e o resto em Mais. ---------- */
const BASE = [['visao', 'Início', 'inicio'], ['lancamentos', 'Lançamentos', 'lista'], ['+'], ['plano', 'Planejar', 'plano']];
/** Menu lateral: abrir entra no histórico, para o voltar do Android fechar o menu antes de sair da tela. */
const menuAberto = () => root.classList.contains('aberto');
function abreMenu() { if (menuAberto()) return; root.classList.add('aberto'); history.pushState({ menu: 1 }, ''); document.querySelector('#menu a[aria-current]')?.focus({ preventScroll: true }); }
function fechaMenu() { if (!menuAberto()) return; root.classList.remove('aberto'); if (history.state?.menu) history.back(); }
/** Folha que sobe de baixo com os atalhos de lançar. É um dialog: o voltar do Android também a fecha. */
function lancar() {
  vibra(8);
  const d = h('dialog', { class: 'folha-baixo', 'aria-label': 'Lançar' }, h('h2', null, 'O que você quer lançar?'), h('div', { class: 'atalhos grade-atalhos' }, botoesAtalho(app, novoTx, () => d.close())), h('button', { type: 'button', class: 'bt txt', onclick: () => d.close() }, 'Fechar'));
  d.addEventListener('click', e => { if (e.target === d) d.close(); }); d.addEventListener('close', () => d.remove());
  document.body.append(d); d.showModal();
}
const statusClasse = () => status === 'Salvando…' ? 'salvando' : status === 'Não foi salvo' ? 'erro' : '';
function mostraStatus() { const el = document.getElementById('status'); if (el) el.textContent = status; const t = document.getElementById('status-topo'); if (t) { t.className = 'status-topo ' + statusClasse(); t.lastChild.textContent = status === 'Salvando…' ? 'Salvando…' : status === 'Não foi salvo' ? 'Não salvo' : 'Salvo'; } }

/* ---------- Aparência: automático (segue o celular), claro ou escuro. Fica só neste aparelho. ---------- */
const TEMAS = { auto: 'Automático', claro: 'Claro', escuro: 'Escuro' };
const lerTema = () => { try { return TEMAS[localStorage.getItem('prumo-tema')] ? localStorage.getItem('prumo-tema') : 'auto'; } catch { return 'auto'; } };
function aplicaTema(t = lerTema()) {
  document.documentElement.dataset.tema = t;
  const escuro = t === 'escuro' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', escuro ? '#0A1310' : '#1D3B35');
}
aplicaTema(); matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => aplicaTema());
const seletorTema = () => h('label', { class: 'tema' }, icone('tema'), h('span', null, 'Aparência'), h('select', { id: 'tema', value: lerTema(), onchange: e => { try { localStorage.setItem('prumo-tema', e.target.value); } catch {} aplicaTema(e.target.value); } }, Object.entries(TEMAS).map(([k, n]) => h('option', { value: k }, n))));

function tela() {
  if (!s?.state || trancada) return;
  some();
  let id = location.hash.slice(1); if (!TELAS[id]) id = 'visao';
  const ms = months(s.state); if (!ms.includes(app.mes)) app.mes = ms.at(-1) || '';
  const rev = summary(s.state, '').review, venc = pendentes(s.state).length, focus = document.activeElement?.id, y = scrollY, same = root.dataset.tela === id, antes = root.dataset.tela;
  if (antes && !same) rolagem[antes] = y;
  const recolhidos = lerRecolhidos();
  const espaco = s.groups.length > 0 && h('label', { class: 'espaco' }, h('span', null, 'Finanças'), h('select', { id: 'espaco', value: s.active, onchange: e => trocaEspaco(e.target.value) }, h('option', { value: '' }, 'Pessoal'), s.groups.map(g => h('option', { value: g.id }, g.name))));
  const lado = h('nav', { class: 'lado', id: 'menu', 'aria-label': 'Menu principal' }, h('div', { class: 'logo' }, h('img', { src: 'icon.svg', alt: '' }), 'Gaveta'), espaco,
    h('button', { type: 'button', class: 'busca-lado', 'aria-keyshortcuts': 'Control+K Meta+K /', onclick: buscar }, icone('lupa'), h('span', null, 'Buscar'), h('kbd', { 'aria-hidden': 'true' }, kbd())),
    GRUPOS.map(([g, it], gi) => { const aqui = it.some(([k]) => k === id), aberto = aqui || !recolhidos[g], lista = h('div', { id: 'menu-g' + gi, hidden: !aberto || null }), bt = h('button', { type: 'button', class: 'grupo-bt', 'aria-expanded': String(aberto), 'aria-controls': 'menu-g' + gi, onclick: () => alternaGrupo(g, bt, lista) }, h('span', null, g), icone('seta'));
      lista.append(...it.map(([k, n, ic]) => h('a', { href: '#' + k, 'aria-current': k === id && 'page', onclick: e => { app.params = {}; voltando = false; if (history.state?.menu) { e.preventDefault(); root.classList.remove('aberto'); history.replaceState(null, '', '#' + k); tela(); } else { root.classList.remove('aberto'); if (k === id) tela(); } } }, icone(ic), n, k === 'lancamentos' && rev > 0 && h('span', { class: 'selo', title: 'Lançamentos para revisar' }, rev, h('span', { class: 'vh' }, ' para revisar')), k === 'contas' && venc > 0 && h('span', { class: 'selo', title: 'Contas atrasadas ou que vencem hoje' }, venc, h('span', { class: 'vh' }, ' contas para pagar')))));
      return h('div', { class: 'grupo' }, h('h2', null, bt), lista); }),
    h('footer', null, seletorTema(), h('span', null, s.email), h('span', { id: 'status' }, status), travaLigada() && h('button', { id: 'trancar-tela', onclick: () => trancar() }, 'Trancar a tela'), h('button', { onclick: () => sairPedido() }, backend.remote ? 'Sair' : 'Trancar')));
  const [titulo, fn] = TELAS[id], main = h('main', { tabindex: -1, class: same ? '' : 'entra' }); main.append(...[fn(app, titulo)].flat());
  const naBase = BASE.some(([k]) => k === id), alerta = k => (k === 'lancamentos' && rev) || 0;
  const base = h('nav', { class: 'base nao-print', 'aria-label': 'Navegação rápida' }, BASE.map(([k, n, ic]) => k === '+' ? h('button', { type: 'button', class: 'lancar', 'aria-label': 'Lançar: entrada, saída, falar ou importar', onclick: lancar }, icone('somar'))
    : h('a', { href: '#' + k, 'aria-current': k === id && 'page', onclick: () => { app.params = {}; voltando = false; vibra(6); if (k === id) { scrollTo({ top: 0, behavior: 'smooth' }); } } }, icone(ic), h('span', null, n), alerta(k) > 0 && h('b', { class: 'ponto' }, h('span', { class: 'vh' }, `, ${alerta(k)} para revisar`)))),
    h('button', { type: 'button', 'aria-controls': 'menu', 'aria-current': !naBase && 'page', onclick: () => { vibra(6); abreMenu(); } }, icone('mais'), h('span', null, 'Mais'), venc > 0 && h('b', { class: 'ponto' }, h('span', { class: 'vh' }, `, ${venc} contas para pagar`))));
  const chip = h('span', { id: 'status-topo', class: 'status-topo ' + statusClasse(), role: 'status' }, h('i', { 'aria-hidden': 'true' }), h('span', null, status === 'Salvando…' ? 'Salvando…' : status === 'Não foi salvo' ? 'Não salvo' : 'Salvo'));
  root.replaceChildren(h('div', { class: 'topo' }, h('div', { class: 'logo' }, h('img', { src: 'icon.svg', alt: '' }), 'Gaveta'), s.active && h('span', { class: 'espaco-topo' }, s.spaceName), chip, h('button', { type: 'button', class: 'bt-busca', 'aria-label': 'Abrir a busca', title: 'Abrir a busca', onclick: buscar }, icone('lupa')), travaLigada() && h('button', { type: 'button', class: 'bt-trancar', 'aria-label': 'Trancar a tela', title: 'Trancar a tela', onclick: () => trancar() }, icone('cadeado'))), h('div', { class: 'veu', onclick: fechaMenu }), h('div', { class: 'casca' }, lado, main), base, botaoDuvidas(id));
  root.dataset.tela = id; document.title = `${titulo} | Gaveta`; scrollTo(0, same ? y : voltando ? rolagem[id] || 0 : 0); voltando = false;
  if (same && focus) document.getElementById(focus)?.focus({ preventScroll: true });
}
/** Botão redondo "?" no canto: abre o chat de dúvidas por cima da tela atual. Some na própria aba do chat e se a pessoa desligar. */
function botaoDuvidas(id) {
  if (!botaoDuvidasLigado() || (id === 'tutorial' && app.params.aba === 'duvidas')) return null;
  return h('button', { type: 'button', class: 'bt-duvidas nao-print', 'aria-label': 'Tirar dúvidas', title: 'Tirar dúvidas', 'aria-haspopup': 'dialog', onclick: () => { vibra(6); abrirDuvidas(app); } }, h('span', { 'aria-hidden': 'true' }, '?'));
}
/** Troca entre as finanças pessoais e as de um grupo compartilhado. */
async function trocaEspaco(id) {
  try { await s.switchTo(id); app.mes = app.filtro = app.periodo = ''; app.params = {}; root.classList.remove('aberto'); if (history.state?.menu) history.replaceState(null, ''); tela(); toast(`Você está em: ${s.spaceName}.`); }
  catch (x) { toast(x.message, true); tela(); }
}
app.trocaEspaco = trocaEspaco;
async function sairPedido() { if (s?.unsaved && !await confirmar('Há uma alteração sem salvar', 'A última alteração ainda não foi gravada. Se sair agora, ela se perde.', 'Sair mesmo assim')) return; sair(); }
async function sair(msg) { Drive.esquecer(); clearTimeout(timer); clearTimeout(retry); clearTimeout(foraTimer); trancada = false; foraDesde = 0; const x = s; s = null; document.querySelectorAll('dialog').forEach(d => d.close()); root.replaceChildren(); history.replaceState(null, '', location.pathname); app.params = {}; app.mes = app.filtro = app.periodo = ''; await x?.lock(); acesso('entrar'); if (msg) toast(msg); }
/** Tranca por inatividade, mas nunca com alteração sem gravar: tenta gravar de novo e adia um minuto. Com a tela trancada, tocar na tela não conta como uso. */
function vigia() { if (trancada) return; clearTimeout(timer); if (s?.state) { ultimoUso = Date.now(); timer = setTimeout(inativo, LOCK_MINUTES * 60000); } }
function inativo() {
  if (!s?.state) return;
  if (!s.unsaved) return sair('Tranquei o app por inatividade.');
  s.save(); timer = setTimeout(inativo, 60000);
  toast('Não tranquei o app porque há uma alteração sem salvar. Estou tentando gravar de novo.', true);
}
for (const e of ['pointerdown', 'keydown', 'scroll']) addEventListener(e, vigia, { passive: true });

/* ---------- Trava rápida da tela: cobre o app e tira o conteúdo da página; a chave do cofre continua na memória. ---------- */
const travaLigada = () => !!s?.personal?.trava?.ativa;
function trancar() {
  if (!s?.state || trancada || !travaLigada()) return;
  trancada = true; clearTimeout(foraTimer); some();
  document.querySelectorAll('dialog').forEach(d => { d.close(); d.remove(); }); // nada do app fica na página, nem janelas abertas
  root.classList.remove('aberto'); if (history.state?.menu) history.replaceState(null, '');
  delete root.dataset.tela; document.title = 'Gaveta (trancada)'; document.getElementById('toast')?.replaceChildren();
  root.replaceChildren(Trava.telaTrancada(app, { voltar: destrancar, sair: async m => { if (s?.dirty && !s.pending) s.save(); await sair(m); } }));
}
function destrancar() { if (!trancada) return; trancada = false; foraDesde = 0; tela(); vigia(); }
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
  // De volta: se passou do tempo sem uso, tranca de vez (o relógio do navegador pode ter parado em segundo plano).
  if (ultimoUso && Date.now() - ultimoUso >= LOCK_MINUTES * 60000) { foraDesde = 0; return inativo(); }
  if (t?.ativa && !trancada && foraDesde && Trava.deveTrancar(t.minutos, Date.now() - foraDesde, emGraca)) trancar();
  foraDesde = 0;
});
addEventListener('popstate', e => { if (menuAberto() && !e.state?.menu) { root.classList.remove('aberto'); return; } voltando = true; });
addEventListener('hashchange', () => { if (s?.state) tela(); });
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

function abrir(novo) {
  s = novo; status = backend.remote ? 'Salvo na nuvem' : 'Salvo neste navegador';
  s.onStatus = (k, m) => { status = k === 'salvando' ? 'Salvando…' : k === 'salvo' ? (backend.remote ? 'Salvo na nuvem' : 'Salvo neste navegador') : 'Não foi salvo'; if (k === 'salvo') Drive.agendar(s, e => { if (e) toast(`A cópia no Google Drive não foi atualizada. ${e.message}`, true); }); mostraStatus(); if (k === 'erro') { toast(`${m} A última alteração ainda não foi salva. Vou tentar de novo em 30 segundos.`, true); clearTimeout(retry); retry = setTimeout(() => { if (s?.dirty && !s.pending) s.save(); }, 30000); } };
  s.onConflict = () => { tela(); toast('Os dados mudaram em outro aparelho ou aba. Carreguei a versão mais nova; refaça a última alteração.', true); };
  trancada = false; graca = foraDesde = 0; Trava.novaSessao();
  if (!location.hash) history.replaceState(null, '', '#visao'); tela(); vigia(); cumprePedido();
  setTimeout(() => { if (s?.state && !document.querySelector('dialog[open]')) passoAPasso(false); }, 300); // uma vez por aparelho
  if (!backend.remote) navigator.storage?.persist?.().catch(() => {}); // pede ao navegador para não apagar o cofre sozinho
}

/* ---------- Cadastro, login e recuperação ---------- */
export function senhaValida(p, email) { if (p.length < 12) throw new Error('Use pelo menos 12 caracteres. Uma frase curta funciona bem.'); if (p.length > 200) throw new Error('Use até 200 caracteres.'); if (new Set(p).size < 5 || p.toLowerCase().includes(email.split('@')[0].toLowerCase()) && email.split('@')[0].length > 3) throw new Error('Senha fácil de adivinhar. Evite repetições e partes do seu e-mail.'); return p; }
const senha = (name, auto) => h('input', { type: 'password', name, required: true, autocomplete: auto, maxlength: 200 });
const mail = v => h('input', { type: 'email', name: 'email', required: true, autocomplete: 'username', maxlength: 200, value: v || '' });
const iguais = f => { if (f.get('nova') !== f.get('repete')) throw new Error('As duas senhas estão diferentes.'); return senhaValida(f.get('nova'), f.get('email') || ''); };

export const mostrarChave = k => janela('Guarde sua chave de recuperação', h('div', { class: 'pilha' }, h('p', null, 'Ela é a única forma de abrir seus dados se você esquecer a senha. Não será mostrada de novo e não temos cópia.'), h('div', { class: 'chave' }, k), h('button', { type: 'button', class: 'bt', onclick: async () => { try { await navigator.clipboard.writeText(k); toast('Chave copiada.'); } catch { toast('Não consegui copiar. Selecione e copie a chave.', true); } } }, 'Copiar chave'), h('label', { class: 'marca-linha' }, h('input', { type: 'checkbox', required: true }), 'Guardei a chave em local seguro, fora deste aparelho')), { ok: 'Continuar', cancelar: null });

function quadro(form) {
  root.className = ''; root.removeAttribute('data-tela'); document.title = 'Gaveta: finanças e investimentos';
  root.replaceChildren(h('div', { class: 'acesso' }, h('aside', null, h('div', { class: 'logo' }, h('img', { src: 'icon.svg', alt: '' }), 'Gaveta'), h('p', { class: 'frase' }, 'Veja para onde vai o dinheiro e guarde cada coisa no seu lugar.'), h('p', null, 'Seus dados são cifrados neste aparelho antes de serem gravados. Só a sua senha ou a sua chave de recuperação os abre.'), medidor({ risco: 2.2, teto: 3, perfil: 'Moderado', claro: true })), h('main', { class: 'quadro' }, form)));
}
function formulario(kids, botao, fn) {
  const err = h('div', { role: 'alert' }), b = h('button', { class: 'bt pri', style: { justifyContent: 'center' } }, botao);
  return h('form', { onsubmit: async e => { e.preventDefault(); err.replaceChildren(); b.disabled = true; b.textContent = 'Aguarde…'; try { await fn(new FormData(e.target)); } catch (x) { err.replaceChildren(h('p', { class: 'nota erro' }, x.message)); } finally { b.disabled = false; b.textContent = botao; } } }, kids, err, b);
}
function acesso(aba, email, aviso) {
  const abas = h('div', { class: 'abas', role: 'tablist' }, [['entrar', 'Entrar'], ['criar', 'Criar conta']].map(([k, n]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(k === aba), onclick: () => acesso(k) }, n)));
  const local = !backend.remote && h('p', { class: 'nota' }, 'Modo local: a conta existe só neste navegador. Limpar os dados do navegador apaga o cofre, então exporte uma cópia de vez em quando.');
  if (aba === 'entrar') quadro(formulario([abas, aviso && h('p', { class: 'nota' }, aviso), campo('E-mail', mail(email)), campo('Senha', senha('senha', 'current-password'))].concat(local || []), 'Entrar', async f => {
    const n = new Session(backend), r = await n.signIn(f.get('email'), f.get('senha')); if (r.recoveryKey) await mostrarChave(r.recoveryKey); abrir(n);
  }));
  else quadro(formulario([abas, campo('E-mail', mail(email)), campo('Crie uma senha', senha('nova', 'new-password'), 'Pelo menos 12 caracteres. Prefira uma frase.'), campo('Repita a senha', senha('repete', 'new-password')), h('label', { class: 'marca-linha peq' }, h('input', { type: 'checkbox', required: true }), h('span', null, 'Concordo com o uso dos meus dados financeiros para gerar os relatórios deste app. Eles ficam cifrados, não são compartilhados, e posso exportar ou excluir tudo quando quiser.'))].concat(local || []), 'Criar conta', async f => {
    iguais(f); const n = new Session(backend), r = await n.signUp(f.get('email'), f.get('nova'));
    if (r.confirmEmail) return acesso('entrar', f.get('email'), 'Enviamos um link para o seu e-mail. Confirme e depois entre com a sua senha.');
    await mostrarChave(r.recoveryKey); abrir(n);
  }));
  if (aba === 'entrar') root.querySelector('form').append(h('button', { type: 'button', class: 'bt txt', onclick: () => esqueci() }, 'Esqueci a senha'));
  if (aba === 'entrar' && Trava.entradaDisponivel()) root.querySelector('form .abas').after(entradaDigital());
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
  root.querySelector('form').append(voltar());
}
async function inicio() {
  const p = new URLSearchParams(location.hash.slice(1));
  if (p.has('access_token') || p.has('error_code')) {
    history.replaceState(null, '', location.pathname);
    if (!backend.remote || p.has('error_code')) return acesso('entrar', '', 'O link expirou ou já foi usado. Peça outro em Esqueci a senha.');
    if (p.get('type') !== 'recovery') return acesso('entrar', '', 'E-mail confirmado. Entre com a sua senha.');
    try {
      const email = await backend.adoptLink(p);
      quadro(formulario([h('h1', null, 'Definir nova senha'), h('p', { class: 'mudo' }, email), ...camposNova()], 'Redefinir senha', async f => { f.set('email', email); iguais(f); const n = new Session(backend); await n.recover(email, f.get('chave'), f.get('nova')); abrir(n); toast('Senha redefinida.'); }));
      root.querySelector('form').append(h('button', { type: 'button', class: 'bt txt perigo', onclick: () => janela('Apagar tudo e recomeçar', h('p', null, 'Sem a chave de recuperação, seus dados não podem ser abertos por ninguém. Esta opção exclui a conta e os dados para você criar outra.'), { ok: 'Excluir conta', perigo: true, onOk: async () => { await backend.deleteAccount(); acesso('criar', email); } }) }, 'Não tenho a chave'));
    } catch (e) { acesso('entrar', '', e.message); }
    return;
  }
  acesso('entrar');
}
export const recomecar = () => { s = null; clearTimeout(timer); history.replaceState(null, '', location.pathname); acesso('criar'); };
inicio();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
