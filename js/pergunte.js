// Pergunte à Gaveta: o quadro com a resposta que aparece acima dos resultados da busca.
// As contas ficam em pergunte-calc.js; aqui só o desenho. Tudo neste aparelho: nada do que se digita sai daqui nem fica guardado.
import { h } from './ui.js';
import { responder } from './pergunte-calc.js';

/** Modo discreto ligado (Notificações > Esconder os valores)? Vale para a conta, em todos os aparelhos. */
export const discretoLigado = app => { try { return !!(app.session?.personal?.notificacoes ?? app.state?.notificacoes)?.discreto; } catch { return false; } };

/** Abre a tela de onde veio a resposta, já no mês e no filtro certos. */
export function abrirResposta(app, a) {
  if (!a?.tela) return;
  if (a.tela === 'lancamentos') { app.filtro = a.filtro || ''; app.periodo = a.periodo === 'todos' ? 'todos' : 'mes'; }
  if (a.mes) app.mes = a.mes;
  app.ir(a.tela, { ...(a.params || {}) });
}

/**
 * O quadro da resposta para a busca `q`, ou null quando a pergunta não é uma pergunta (a busca normal segue sozinha).
 * aoAbrir: chamado antes de ir para a tela (ex.: fechar o diálogo da busca). preencher(texto): troca a busca por um exemplo.
 * O elemento leva data-fala com uma frase curta para leitores de tela.
 */
export function blocoPergunte(app, q, { aoAbrir, preencher, hoje } = {}) {
  const op = { discreto: discretoLigado(app), ...(hoje && { hoje }) };
  let r; try { r = responder(q, app.state, op); } catch { r = null; }
  if (!r) return null;
  if (!r.ok) {
    const el = h('section', { class: 'pg-resp pg-nao', 'aria-label': 'Pergunte à Gaveta' }, h('p', { class: 'pg-olho' }, 'Pergunte à Gaveta'),
      h('p', { class: 'pg-txt' }, r.erro ? 'Não deu para calcular essa resposta agora. Tente de outro jeito:' : 'Ainda não sei responder essa pergunta. Tente assim:'),
      h('div', { class: 'pg-exemplos', role: 'group', 'aria-label': 'Perguntas de exemplo' }, r.exemplos.map(t => h('button', { type: 'button', class: 'pg-ex', onclick: () => preencher?.(t) }, t))));
    el.dataset.fala = 'Pergunta não entendida. Há três exemplos.';
    return el;
  }
  const desenha = x => {
    const el = h('section', { class: 'pg-resp', 'aria-label': 'Resposta da Gaveta' },
      h('p', { class: 'pg-olho' }, 'Pergunte à Gaveta'),
      h('div', { class: 'pg-cab' }, h('h3', { class: 'pg-tit' }, x.titulo), h('b', { class: 'pg-valor num', tabindex: '-1' }, x.valor)),
      x.texto && h('p', { class: 'pg-txt' }, x.texto),
      x.linhas?.length > 0 && h('div', { class: 'pg-linhas' }, x.rotuloLinhas && h('p', { class: 'pg-sub' }, x.rotuloLinhas),
        h('ul', null, x.linhas.map(([a, b]) => h('li', null, h('span', null, a), h('span', { class: 'num' }, b))))),
      h('div', { class: 'pg-acoes' },
        x.abrir && h('button', { type: 'button', class: 'bt pri', onclick: () => { aoAbrir?.(); abrirResposta(app, x.abrir); } }, x.abrir.rotulo || 'Abrir'),
        x.discreto && h('button', { type: 'button', class: 'bt txt', 'aria-label': 'Mostrar os valores desta resposta', onclick: () => { let y; try { y = responder(q, app.state, { ...op, discreto: false }); } catch { return; } if (y?.ok) { const n = desenha(y); el.replaceWith(n); n.querySelector('.pg-valor')?.focus?.(); } } }, 'Mostrar valores')),
      h('p', { class: 'pg-nota' }, 'Calculado neste aparelho com os seus dados.'));
    el.dataset.fala = `${x.titulo}: ${x.valor}.`;
    return el;
  };
  return desenha(r);
}
