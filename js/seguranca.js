// Tela "Segurança": junta Segurança e dados (senha, chave, cópias, nuvem e grupos), a Trava com digital, as Notificações,
// o Kit antigolpe e as Funções que aparecem. No topo, o estado de cada proteção num checklist, com o botão de cada uma.
// As telas antigas continuam existindo; aqui elas são desenhadas direto (sem passar pelas rotas antigas).
import { h, icone, resumoTela, vibra } from './ui.js';
import { seletorModos, embutir } from './fusao.js';
import * as TL from './telas.js'; // tela antiga 'conta': usar só dentro de funções (telas.js importa extras.js e app.js; há ciclo de carga)
import { TELAS as TRAVA } from './trava.js';
import { TELAS as NOTIF, estadoAvisos } from './notificacoes.js';
import { TELAS as KIT, PASSOS_KIT } from './antigolpe.js';
import { TELAS as FUNCOES, noCadastro } from './funcoes.js';
import * as FC from './funcoes-calc.js';

const TELA = 'seguranca', TITULO = 'Segurança';
const MODOS = [['protecoes', 'Proteções'], ['antigolpe', 'Antigolpe'], ['avisos', 'Avisos'], ['funcoes', 'Funções']];
const cab = t => h('div', { class: 'cab' }, h('h1', null, h('span', { class: 'seg-ic', 'aria-hidden': 'true' }, icone('escudo')), t));

/** O modo pedido. Os passos do kit antigolpe (agora, pix, sos, caso) abrem no modo Antigolpe. */
export function modoSeguranca(p = {}) {
  if (MODOS.some(([k]) => k === p.modo)) return p.modo;
  return PASSOS_KIT.includes(p.modo) ? 'antigolpe' : 'protecoes';
}
const vai = (app, modo, foco) => { vibra(6); app.ir(TELA, foco ? { modo, foco } : { modo }); };

/* ---------- Estado de cada proteção (só leitura) ---------- */
/** Cópia de segurança: a mesma regra do lembrete da Visão geral (30 dias só no navegador, 90 com a nuvem). */
export function estadoCopia(app) {
  const s = app.state, remoto = app.session.backend.remote, real = [...s.tx, ...s.assets].some(x => !x.demo);
  const dias = s.backupAt ? Math.floor((Date.now() - new Date(s.backupAt)) / 864e5) : null, emDia = dias !== null && dias < (remoto ? 90 : 30);
  const onde = remoto ? '' : ' Hoje seus dados ficam só neste navegador.';
  const lembra = !real || emDia ? '' : dias === null ? `Você ainda não fez uma cópia de segurança.${onde}` : `Sua última cópia de segurança tem ${dias} dias.${onde}`;
  return { ok: !!s.backupAt && !lembra, valor: s.backupAt ? `Feita em ${new Date(s.backupAt).toLocaleDateString('pt-BR')}` : 'Nenhuma ainda',
    frase: lembra || (remoto ? 'Os dados ficam cifrados na nuvem e abrem só com a sua senha ou a chave de recuperação.' : 'Os dados ficam cifrados só neste navegador.') };
}
function estadoTrava(app) {
  const t = app.session.personal?.trava, ligada = !!t?.ativa;
  return { ok: ligada, valor: ligada ? 'Ligada' : 'Desligada', frase: ligada ? `Tranca a tela${t.usaDigital ? ' com a digital, o rosto' : ''} ou com o PIN quando o app sai da tela.` : 'Tranca a tela com a digital, o rosto ou um PIN se o celular ficar na mão de outra pessoa.' };
}
function estadoPerfil(app) {
  const f = app.state.funcoes, resp = FC.respondido(app.state), n = FC.CHAVES.filter(k => f?.tem?.[k]).length;
  return { ok: resp, valor: !resp ? 'Ainda não escolhido' : f.todas ? 'Mostrando todas as funções' : `${n} de ${FC.CHAVES.length} marcadas`,
    frase: 'Marque o que faz parte da sua vida: as áreas mostram só os cartões que servem. Nada é apagado.' };
}
function protecoes(app) {
  let av; try { av = estadoAvisos(app); } catch (e) { console.error(e); av = { ligadas: false, valor: 'Não consegui ler agora', frase: '' }; }
  const c = estadoCopia(app), tr = estadoTrava(app), pf = estadoPerfil(app);
  return [
    { id: 'copia', nome: 'Cópia de segurança', ic: 'copia', ...c, bt: [c.ok ? 'Ver as cópias' : 'Fazer cópia', () => vai(app, 'protecoes', 'copia')] },
    { id: 'trava', nome: 'Trava da tela', ic: 'cadeado', ...tr, bt: [tr.ok ? 'Ver a trava' : 'Ligar a trava', () => vai(app, 'protecoes', 'trava')] },
    { id: 'avisos', nome: 'Avisos no celular', ic: 'sino', ok: !!av.ligadas, valor: av.valor, frase: av.frase, bt: [av.ligadas ? 'Ver os avisos' : 'Ligar os avisos', () => vai(app, 'avisos')] },
    { id: 'perfil', nome: 'Funções que aparecem', ic: 'perfil', ...pf, bt: [pf.ok ? 'Mudar as escolhas' : 'Escolher', () => vai(app, 'funcoes')] },
  ];
}
function resumo(app, comLista) {
  const L = protecoes(app), ok = L.filter(x => x.ok).length;
  const r = resumoTela({ rotulo: 'Proteções', valor: `${ok} de ${L.length} em dia`, tom: ok === L.length ? 'pos' : 'acc',
    frase: 'Seus dados são cifrados neste aparelho antes de serem gravados. Cada item abaixo leva ao que falta.' });
  if (comLista) r.append(h('ul', { class: 'seg-lista', 'aria-label': 'Estado de cada proteção' }, L.map(x => h('li', { class: 'seg-item', 'data-ok': x.ok ? '1' : '0', id: 'seg-item-' + x.id },
    h('span', { class: 'ic-tom seg-item-ic', 'data-tom': x.ok ? 'pos' : 'acc' }, icone(x.ok ? 'check' : x.ic)),
    h('div', { class: 'seg-item-txt' }, h('strong', null, x.nome), h('span', { class: 'seg-item-valor' }, h('span', { class: 'vh' }, x.ok ? 'Em dia: ' : 'Falta: '), x.valor), x.frase && h('small', { class: 'mudo peq' }, x.frase)),
    h('button', { type: 'button', class: 'bt' + (x.ok ? '' : ' pri'), onclick: x.bt[1] }, x.bt[0])))));
  return r;
}

/* ---------- Partes reaproveitadas das telas antigas ---------- */
/** Tira o primeiro resumo de uma tela antiga: o checklist do topo já mostra o mesmo estado. */
function semResumo(nos) { const caixa = h('div', null, nos); caixa.querySelector('.resumo-tela')?.remove(); return [...caixa.childNodes]; }
/** Troca o botão de uma linha da tela antiga (achada pelo título) por um que fica nesta tela. */
function reaponta(raiz, titulo, rotulo, fn) {
  for (const t of raiz.querySelectorAll('h3')) {
    if (t.textContent !== titulo) continue;
    const b = t.closest('.linha')?.querySelector(':scope > button'); if (!b) continue;
    const n = b.cloneNode(false); n.textContent = rotulo; n.addEventListener('click', fn); b.replaceWith(n);
  }
}
const parte = (id, titulo, ...k) => h('section', { class: 'pilha seg-parte', id: 'seg-' + id, 'aria-labelledby': 'seg-t-' + id }, h('h2', { class: 'seg-tit', id: 'seg-t-' + id }, titulo), k);
function modoProtecoes(app) {
  const conta = h('div', { class: 'pilha' }, semResumo(embutir(app, TL.TELAS.conta[1], 'Segurança e dados')));
  reaponta(conta, 'Trava com digital', 'Ver abaixo', () => document.getElementById('seg-trava')?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
  reaponta(conta, 'Notificações', 'Abrir', () => vai(app, 'avisos'));
  return [parte('copia', 'Cópias, senha e grupos', conta), parte('trava', 'Trava com digital', semResumo(embutir(app, TRAVA.trava[1], 'Trava com digital')))];
}

/* ---------- Tela ---------- */
function tela(app, t) {
  const modo = modoSeguranca(app.params);
  // No cadastro, o último passo ("Seu perfil na Gaveta") aparece sozinho, como antes.
  if (modo === 'funcoes' && noCadastro()) return FUNCOES.funcoes[1](app, 'Funções que aparecem');
  const noKit = PASSOS_KIT.includes(app.params?.modo);
  const corpo = modo === 'antigolpe' ? embutir(app, KIT.antigolpe[1], 'Kit antigolpe')
    : modo === 'avisos' ? semResumo(embutir(app, NOTIF.notificacoes[1], 'Notificações'))
    : modo === 'funcoes' ? embutir(app, FUNCOES.funcoes[1], 'Funções que aparecem')
    : modoProtecoes(app);
  const foco = app.params?.foco;
  if (foco) setTimeout(() => { const el = document.getElementById('seg-' + foco); if (!el) return; el.scrollIntoView({ block: 'start' }); el.querySelector('button.pri, button')?.focus({ preventScroll: true }); }, 60);
  return [cab(t), h('div', { class: 'pilha seguranca-tela', 'data-modo': modo }, resumo(app, !noKit), seletorModos(app, TELA, MODOS, modo, 'Partes da segurança'), h('div', { class: 'pilha seg-modo' }, corpo))];
}

export const TELAS = { [TELA]: [TITULO, tela] };
export const FERR = [[TELA, TITULO, 'Cópias, senha e grupos, trava com digital, avisos no celular, kit antigolpe e as funções que aparecem, com o estado de cada proteção no topo.']];
export function avisos() { return []; }
export function blocoVisao() { return null; }
