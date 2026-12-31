// Tela "Funções que aparecem" (Ajuda e conta) e o convite na Visão geral.
import { h, toast } from './ui.js';
import * as F from './funcoes-calc.js';

const hojeISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const E = app => app.state.funcoes?.tem ? app.state.funcoes : (app.state.funcoes = F.normaliza({}).funcoes);

export const noCadastro = () => { try { return sessionStorage.getItem('gaveta-perfil-cadastro') === '1'; } catch { return false; } };
const fimCadastro = () => { try { sessionStorage.removeItem('gaveta-perfil-cadastro'); } catch {} };
function tela(app, t) {
  const f = E(app), marc = { ...f.tem }, cadastro = noCadastro();
  const caixas = F.ITENS.map(([k, perg, expl]) => h('label', { class: 'fn-item' },
    h('input', { type: 'checkbox', id: 'fn-' + k, checked: marc[k], onchange: e => { marc[k] = e.target.checked; } }),
    h('span', null, h('b', null, perg), h('small', { class: 'mudo peq' }, expl, F.usa(app.state, k) && !marc[k] ? ' Você já usa: o cartão continua aparecendo.' : ''))));
  const salvar = () => { f.tem = { ...marc }; f.resp = hojeISO(); fimCadastro(); app.session.save(); toast('Pronto. Os cartões das áreas seguem as suas escolhas.'); app.ir('visao'); };
  const pular = () => { fimCadastro(); app.ir('visao'); };
  return [h('div', { class: 'cab' }, h('h1', null, cadastro ? 'Seu perfil na Gaveta' : t)),
    h('section', { class: 'folha pilha' },
      cadastro && h('p', { class: 'olho-ouro' }, 'Último passo do cadastro'),
      h('p', null, 'Marque o que faz parte da sua vida. A Gaveta mostra só os cartões que servem para você. Nada é apagado, e a busca continua achando todas as funções.'),
      h('div', { class: 'fn-lista' }, caixas),
      h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt pri', id: 'fn-salvar', onclick: salvar }, cadastro ? 'Começar a usar' : 'Salvar escolhas'), cadastro && h('button', { type: 'button', class: 'bt txt', id: 'fn-pular', onclick: pular }, 'Escolher depois')),
      h('p', { class: 'mudo peq' }, 'Dá para mudar quando quiser em Ajuda e conta, Conta e segurança.')),
    h('section', { class: 'folha pilha' },
      h('label', { class: 'fn-item' }, h('input', { type: 'checkbox', id: 'fn-todas', checked: f.todas, onchange: e => { f.todas = e.target.checked; app.session.save(); toast(f.todas ? 'Todas as funções aparecem.' : 'As áreas voltam a seguir as suas escolhas.'); } }),
        h('span', null, h('b', null, 'Mostrar todas as funções'), h('small', { class: 'mudo peq' }, 'Mostra todos os cartões, mesmo os que você não marcou.'))))];
}
export const TELAS = { funcoes: ['Funções que aparecem', tela] };
export function avisos(app) {
  if (F.respondido(app.state) || app.state.demo) return [];
  return [['Deixe a Gaveta do seu jeito: marque o que faz parte da sua vida e os cartões que não servem somem.', 'Escolher', () => app.ir('funcoes'), 90]];
}
