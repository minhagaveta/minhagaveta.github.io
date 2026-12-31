// Tela "Ajuda" (id tutorial): junta as trilhas e o chat, o Glossário e guias, o Como usar e o Sobre, com UMA busca no topo
// que procura em tudo ao mesmo tempo. Tudo roda no aparelho: as perguntas não vão para a rede e não ficam guardadas.
// O progresso das trilhas fica no localStorage.
import { h, icone, toast, verDetalhes, resumoTela, plural } from './ui.js';
import { VERBETES, GUIAS, APELIDOS, verbete, TELAS as GLOS } from './glossario.js';
import { seletorModos, embutir } from './fusao.js';
import * as PL from './planejar.js'; // Como usar, Sobre e o passo a passo: usar só dentro de funções (planejar.js importa extras.js, que importa este arquivo)
import * as A from './ajuda-calc.js';

const TELA = 'tutorial', TITULO = 'Ajuda';
/** Telas antigas que agora moram dentro da Ajuda: abre o modo certo sem depender do redirecionamento das rotas. */
const ROTA = { glossario: p => ({ modo: 'glossario', ...p }), ajuda: () => ({ modo: 'comousar' }), sobre: () => ({ modo: 'sobre' }) };
const ir = (app, t, p = {}) => ROTA[t] ? app.ir(TELA, ROTA[t](p)) : app.ir(t, p);
const cab = t => h('div', { class: 'cab' }, h('h1', null, h('span', { class: 'aj-ic', 'aria-hidden': 'true' }, icone('ajuda')), t));
const espera = ms => new Promise(r => setTimeout(r, ms));
const reduzido = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Guardado só no aparelho (não é dado financeiro) ---------- */
const ler = (k, norm) => { try { return norm(JSON.parse(localStorage.getItem(k) || '{}')); } catch { return norm({}); } };
const grava = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const progresso = () => ler('gaveta-tutorial', A.normalizaProgresso);
function anota(id, visto, feita) {
  const p = progresso(), a = p[id] || { passo: 0, feita: false };
  p[id] = { passo: Math.max(a.passo, visto), feita: a.feita || !!feita }; grava('gaveta-tutorial', A.normalizaProgresso(p));
}
const votos = () => ler('gaveta-ajuda-votos', A.normalizaVotos);
function vota(d, sim) { const v = votos(), k = A.chaveDoc(d), a = v[k] || { sim: 0, nao: 0 }; a[sim ? 'sim' : 'nao']++; v[k] = a; grava('gaveta-ajuda-votos', A.normalizaVotos(v)); }

/* ---------- Destaque na tela (coach mark) ---------- */
const visivel = el => !!el && el.isConnected && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
/** O primeiro elemento visível entre os seletores; null se nenhum existir (seletor inválido também conta como ausente). */
export function achar(seletores) {
  for (const s of [].concat(seletores || [])) { let el = null; try { el = document.querySelector(s); } catch {} if (el && !visivel(el)) { for (let d = el.closest('details:not([open])'); d; d = d.parentElement?.closest('details:not([open])')) d.open = true; } if (visivel(el)) return el; }
  return null;
}
const SEM_ALVO = 'Este item não aparece na tela agora, por exemplo quando ainda não há dados. Siga pelo texto.';
let C = null; // o destaque aberto
function montaDestaque() {
  const titulo = h('h2', { id: 'aj-coach-t' }), texto = h('p', { id: 'aj-coach-x' }), rotulo = h('p', { class: 'aj-coach-rot' }), extra = h('div', { class: 'pilha j' }), fala = h('p', { class: 'vh', 'aria-live': 'polite' });
  const voltar = h('button', { type: 'button', class: 'bt txt' }, 'Voltar'), sair = h('button', { type: 'button', class: 'bt txt' }, 'Sair'), prox = h('button', { type: 'button', class: 'bt pri' }, 'Próximo');
  const anel = h('div', { class: 'aj-coach-anel', 'aria-hidden': 'true' });
  const balao = h('div', { class: 'aj-coach-balao' }, rotulo, titulo, texto, extra, h('div', { class: 'linha aj-coach-bts' }, voltar, sair, h('span', { class: 'empurra' }), prox));
  const d = h('dialog', { class: 'aj-coach', 'aria-labelledby': 'aj-coach-t', 'aria-describedby': 'aj-coach-x' }, anel, balao, fala);
  let quadro = 0; const reposiciona = () => { cancelAnimationFrame(quadro); quadro = requestAnimationFrame(posiciona); };
  d.addEventListener('cancel', e => { e.preventDefault(); C?.o.onSair?.(); }); // Esc = Sair
  d.addEventListener('keydown', e => { if (e.key === 'ArrowRight' && !e.altKey) { e.preventDefault(); prox.click(); } else if (e.key === 'ArrowLeft' && !e.altKey && !voltar.disabled) { e.preventDefault(); voltar.click(); } });
  d.addEventListener('close', () => { removeEventListener('scroll', reposiciona, true); removeEventListener('resize', reposiciona); d.remove(); if (C?.d === d) C = null; });
  voltar.onclick = () => C?.o.onVoltar?.(); sair.onclick = () => C?.o.onSair?.(); prox.onclick = () => C?.o.onProximo?.();
  addEventListener('scroll', reposiciona, true); addEventListener('resize', reposiciona);
  document.body.append(d); d.showModal();
  return { d, anel, balao, titulo, texto, rotulo, extra, fala, voltar, prox, el: null, o: {} };
}
function posiciona() {
  if (!C) return; const { d, anel, balao } = C; let el = C.el;
  if (el && !el.isConnected) el = C.el = achar(C.o.alvo); // a tela foi redesenhada
  if (!el) { d.classList.add('sem-alvo'); anel.hidden = true; balao.style.left = balao.style.top = ''; return; }
  d.classList.remove('sem-alvo'); anel.hidden = false;
  const vw = innerWidth, vh = innerHeight, m = 12, p = 6, r = el.getBoundingClientRect();
  const top = Math.max(4, r.top - p), base = Math.min(vh - 4, r.bottom + p), esq = Math.max(4, r.left - p), dir = Math.min(vw - 4, r.right + p);
  Object.assign(anel.style, { top: top + 'px', left: esq + 'px', width: Math.max(0, dir - esq) + 'px', height: Math.max(0, base - top) + 'px' });
  const b = balao.getBoundingClientRect();
  let y = base + m; if (y + b.height > vh - m) y = top - m - b.height; if (y < m) y = Math.max(m, vh - b.height - m);
  const x = Math.min(Math.max(m, r.left + r.width / 2 - b.width / 2), Math.max(m, vw - b.width - m));
  balao.style.top = y + 'px'; balao.style.left = x + 'px';
}
/**
 * Destaque genérico: recebe seletores CSS, rola até o primeiro elemento visível, desenha um contorno e um balão com
 * Voltar, Sair e Próximo. Funciona por teclado (Tab, setas, Esc) e leitor de tela. Sem elemento, mostra só o texto.
 * o: { alvo, titulo, texto, rotulo, aviso, primeiro, ultimo, onProximo, onVoltar, onSair }
 */
export async function destacar(o) {
  C ||= montaDestaque(); const c = C;
  c.o = o; c.rotulo.textContent = o.rotulo || ''; c.titulo.textContent = o.titulo || ''; c.texto.textContent = o.texto || '';
  c.voltar.disabled = !!o.primeiro; c.voltar.hidden = !o.onVoltar; c.prox.textContent = o.ultimo ? 'Concluir' : 'Próximo';
  c.el = achar(o.alvo);
  c.extra.replaceChildren(...[!c.el && h('p', { class: 'nota peq' }, SEM_ALVO), o.aviso && h('p', { class: 'mudo peq' }, o.aviso)].filter(Boolean));
  if (c.el) { c.el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: reduzido() ? 'auto' : 'smooth' }); posiciona(); await espera(reduzido() ? 40 : 360); }
  if (C !== c) return; // fechou enquanto rolava
  posiciona(); c.fala.textContent = `${o.rotulo ? o.rotulo + '. ' : ''}${o.titulo}. ${o.texto}${c.el ? '' : ' ' + SEM_ALVO}`;
  c.prox.focus({ preventScroll: true });
}
export function fecharDestaque() { if (C) C.d.close(); }

/** Percorre uma trilha: abre a tela de cada passo e destaca o elemento. O progresso fica neste aparelho. */
export function guiar(app, t, i0 = 0) {
  const n = t.passos.length; let i = Math.max(0, Math.min(n - 1, i0 | 0)), vez = 0;
  const vai = async k => {
    i = k; const p = t.passos[i], minha = ++vez;
    if ((location.hash.slice(1) || 'visao') !== p.tela || p.params) ir(app, p.tela, { ...(p.params || {}) });
    await espera(180); if (minha !== vez) return; // tocou de novo antes da tela abrir
    anota(t.id, i + 1);
    destacar({ alvo: p.alvo, titulo: p.titulo, texto: p.texto, aviso: p.invest ? A.AVISO : '', rotulo: `${t.nome}: passo ${i + 1} de ${n}`, primeiro: i === 0, ultimo: i === n - 1,
      onVoltar: () => i > 0 && vai(i - 1), onProximo: () => (i < n - 1 ? vai(i + 1) : fim()), onSair: () => { vez++; fecharDestaque(); toast('Trilha pausada. Para continuar, abra a Ajuda.'); } });
  };
  const fim = () => { vez++; anota(t.id, n, true); fecharDestaque(); app.ir(TELA, { aba: 'tutorial', trilha: t.id }); toast(`Trilha concluída: ${t.nome}.`); };
  vai(i);
}

/* ---------- Tutorial ---------- */
const situacao = (t, p) => p?.feita ? 'Concluída' : p?.passo ? `${Math.min(p.passo, t.passos.length)} de ${t.passos.length} passos vistos` : `${t.passos.length} passos, cerca de ${Math.max(1, Math.round(t.passos.length * 0.4))} min`;
const pct = (t, p) => p?.feita ? 100 : Math.round(Math.min(p?.passo || 0, t.passos.length) / t.passos.length * 100);
const retomar = (t, p) => p?.feita ? 0 : Math.min(Math.max(0, (p?.passo || 1) - 1), t.passos.length - 1);
function barra(v, nome) { return h('div', { class: 'medidor aj-barra', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': v, 'aria-label': nome }, h('i', { style: { width: v + '%' } })); }

function abaTutorial(app) {
  const prog = progresso(), t = A.trilha(app.params.trilha);
  if (t) return detalheTrilha(app, t, prog[t.id]);
  return [h('p', { class: 'mudo aj-intro' }, 'Cada trilha é curta e tem um objetivo. Ao começar, o app abre cada tela e destaca o que importa, com um balão que explica o passo. Você pode voltar, sair e continuar depois: o progresso fica só neste aparelho.'),
    ...(() => { const item = (x, k) => { const p = prog[x.id], v = pct(x, p);
      return h('li', { class: 'aj-trilha' + (p?.feita ? ' feita' : '') },
        h('div', { class: 'linha aj-trilha-cab' }, h('span', { class: 'aj-trilha-ic', 'aria-hidden': 'true' }, icone(x.icone)), h('div', { class: 'aj-trilha-nome' }, h('span', { class: 'mudo peq' }, `Trilha ${k + 1}`), h('h2', null, x.nome))),
        h('p', null, x.resumo), h('p', { class: 'mudo peq' }, situacao(x, p)), barra(v, `Progresso da trilha ${x.nome}`),
        h('div', { class: 'linha empurra-baixo' }, h('button', { type: 'button', class: 'bt pri', 'aria-label': `${p?.feita ? 'Refazer' : p?.passo ? 'Continuar' : 'Começar'} a trilha ${x.nome}`, onclick: () => guiar(app, x, retomar(x, p)) }, p?.feita ? 'Refazer' : p?.passo ? 'Continuar' : 'Começar'),
          h('button', { type: 'button', class: 'bt', 'aria-label': `Ver os passos da trilha ${x.nome}`, onclick: () => app.ir(TELA, { aba: 'tutorial', trilha: x.id }) }, 'Ver os passos'))); };
      // As 3 primeiras trilhas ficam à vista; as outras, recolhidas.
      return [h('ol', { class: 'aj-trilhas' }, A.TRILHAS.slice(0, 3).map(item)),
        A.TRILHAS.length > 3 && verDetalhes('tutorial-trilhas', `Ver as outras ${A.TRILHAS.length - 3} trilhas`, h('ol', { class: 'aj-trilhas', start: 4 }, A.TRILHAS.slice(3).map((x, k) => item(x, k + 3))))]; })(),
    h('p', { class: 'mudo peq' }, 'Prefere ler? Em ', h('a', { href: '#' + TELA, onclick: e => { e.preventDefault(); ir(app, 'glossario', { aba: 'guias' }); } }, 'Glossário'), ' há um guia escrito de cada tela, e o ', h('a', { href: '#' + TELA, onclick: e => { e.preventDefault(); ir(app, 'ajuda'); } }, 'Como usar'), ' reúne as dicas gerais.')];
}
function detalheTrilha(app, t, p) {
  const n = t.passos.length, visto = p?.feita ? n : p?.passo || 0;
  return [h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt txt', onclick: () => app.ir(TELA, { aba: 'tutorial' }) }, 'Todas as trilhas')),
    h('section', { class: 'folha pilha' }, h('div', { class: 'linha aj-trilha-cab' }, h('span', { class: 'aj-trilha-ic', 'aria-hidden': 'true' }, icone(t.icone)), h('div', null, h('h2', null, t.nome), h('p', { class: 'mudo' }, t.resumo))),
      barra(pct(t, p), `Progresso da trilha ${t.nome}`), h('p', { class: 'mudo peq' }, situacao(t, p)),
      h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt pri', onclick: () => guiar(app, t, retomar(t, p)) }, p?.feita ? 'Refazer a trilha' : p?.passo ? 'Continuar a trilha' : 'Começar a trilha'),
        p?.passo > 0 && h('button', { type: 'button', class: 'bt txt', onclick: () => { const g = progresso(); delete g[t.id]; grava('gaveta-tutorial', g); app.tela(); toast('Progresso da trilha apagado.'); } }, 'Recomeçar do zero'))),
    h('ol', { class: 'aj-passos' }, t.passos.map((s, k) => h('li', { class: k < visto ? 'visto' : null },
      h('span', { class: 'aj-num', 'aria-hidden': 'true' }, k + 1),
      h('div', { class: 'pilha j' }, h('h3', null, s.titulo, k < visto && h('span', { class: 'vh' }, ' (visto)')), h('p', null, s.texto), s.invest && h('p', { class: 'mudo peq' }, A.AVISO),
        h('div', null, h('button', { type: 'button', class: 'bt', 'aria-label': `Ir para a tela do passo ${k + 1}: ${s.titulo}`, onclick: () => guiar(app, t, k) }, 'Ir para a tela')))))),
  ];
}

/* ---------- Chat de dúvidas ---------- */
let indice = null; const idx = () => indice ||= A.montarIndice({ verbetes: VERBETES, guias: GUIAS, apelidos: APELIDOS });
// Conversa só na memória e presa à sessão: trancar ou trocar de conta começa outra.
let conversa = { dono: null, itens: [] };
const ROTULO = { faq: 'Pergunta frequente', verbete: 'Glossário', guia: 'Guia passo a passo', trilha: 'Trilha do tutorial' };
const NOME_TELA = { importar: 'Importar arquivos', lancamentos: 'Lançamentos', centros: 'Centros de custo', visao: 'Visão geral', plano: 'Planejamento do mês', contas: 'Contas a vencer', boleto: 'Ler boleto ou Pix', colar: 'Colar do banco', recorrentes: 'Lançamentos automáticos', anuais: 'Despesas do ano', metas: 'Reserva e metas', ferramentas: 'Ferramentas', cartoes: 'Cartões e parcelas', carteira: 'Carteira', perfil: 'Perfil do investidor', cotacoes: 'Cotações', proventos: 'Proventos', impostos: 'IR das ações', rendafixa: 'Renda fixa e CDI', patrimonio: 'Patrimônio', independencia: 'Independência financeira', imovel: 'Imóvel, carro e grandes compras', clt: 'Salário, férias, 13º e rescisão', dividir: 'Dividir despesas', conta: 'Segurança e dados', relatorio: 'Relatório', glossario: 'Glossário', tutorial: 'Ajuda', ajuda: 'Como usar', sobre: 'Sobre a Gaveta', duplicados: 'Revisar duplicados', fechamento: 'Fechamento do mês', notificacoes: 'Notificações', trava: 'Trava com digital', bancos: 'Como exportar do seu banco', carro: 'Diário do carro', viagem: 'Viagens', emprestimos: 'Quem me deve' };
const abrirTela = (app, d) => h('button', { type: 'button', class: 'bt pri', onclick: () => ir(app, d.tela, { ...(d.params || {}) }) }, NOME_TELA[d.tela] ? `Abrir ${NOME_TELA[d.tela]}` : 'Abrir a tela');
/** A palavra mais longa da pergunta, para levar a busca ao glossário. */
const chave = q => A.semAcento(q).replace(/[^a-z0-9 ]/g, ' ').split(' ').filter(w => w.length > 3 && !['como', 'qual', 'quais', 'quanto', 'porque', 'quero', 'posso', 'preciso', 'minha', 'meus', 'minhas', 'para', 'sobre', 'fazer'].includes(w)).sort((a, b) => b.length - a.length)[0] || '';

function corpoDoc(app, d) {
  if (d.tipo === 'verbete') { const v = verbete(d.id);
    return [h('p', null, h('strong', null, 'Em uma frase: '), d.texto), h('p', null, d.simples), h('p', { class: 'aj-ex' }, h('strong', null, 'Exemplo: '), d.exemplo), v?.invest && h('p', { class: 'mudo peq' }, A.AVISO),
      h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt pri', onclick: () => ir(app, 'glossario', { termo: d.id }) }, 'Ver no glossário'))]; }
  if (d.tipo === 'guia') return [h('p', null, d.texto), h('ol', { class: 'passos-num' }, d.passos.map(x => h('li', null, x))), h('div', { class: 'linha' }, abrirTela(app, d))];
  if (d.tipo === 'trilha') { const t = A.trilha(d.id);
    return [h('p', null, d.texto), h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt pri', onclick: () => guiar(app, t, 0) }, 'Começar a trilha'), h('button', { type: 'button', class: 'bt', onclick: () => app.ir(TELA, { aba: 'tutorial', trilha: t.id }) }, 'Ver os passos'))]; }
  return [h('p', null, d.texto), d.tela && d.tela !== TELA && h('div', { class: 'linha' }, abrirTela(app, d))];
}
function bolhaApp(...k) { return h('li', { class: 'aj-msg aj-app' }, h('span', { class: 'vh' }, 'Gaveta respondeu: '), h('div', { class: 'aj-bolha pilha j' }, k)); }
function bolhaVoce(q) { return h('li', { class: 'aj-msg aj-voce' }, h('span', { class: 'vh' }, 'Você perguntou: '), h('div', { class: 'aj-bolha' }, q)); }
const chips = (lista, fn) => h('div', { class: 'aj-chips' }, lista.map(x => h('button', { type: 'button', class: 'aj-chip', onclick: () => fn(x) }, typeof x === 'string' ? x : x.titulo)));

function resposta(app, it, perguntar, mostrarDoc) {
  const r = it.r;
  if (r.tipo === 'vazio') return bolhaApp(h('p', null, 'Escreva a sua dúvida com algumas palavras. Por exemplo:'), chips(A.EXEMPLOS.slice(0, 3), perguntar));
  if (r.tipo === 'recomendacao') return bolhaApp(h('p', { class: 'aj-rot' }, 'Sobre investimentos'), h('p', null, r.melhor?.texto || A.AVISO),
    h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt pri', onclick: () => app.ir('perfil') }, 'Abrir o Perfil do investidor'), h('button', { type: 'button', class: 'bt', onclick: () => ir(app, 'glossario', { aba: 'glossario' }) }, 'Abrir o glossário')));
  if (r.tipo === 'sem-resultado') return bolhaApp(h('p', null, 'Não achei uma resposta boa para isso. Tente com outras palavras, como o nome da tela ou do assunto.'),
    r.sugestoes.length > 0 && [h('p', { class: 'mudo peq' }, 'Talvez seja uma destas:'), chips(r.sugestoes, mostrarDoc)],
    h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt', onclick: () => ir(app, 'glossario', { aba: 'glossario', q: chave(it.q) }) }, 'Procurar no glossário')));
  const d = r.melhor, ajudou = h('div', { class: 'aj-voto', role: 'group', 'aria-label': 'Isso ajudou?' }), retorno = h('div', { class: 'pilha j' });
  const marca = (sim, conta = true) => {
    if (conta) { it.voto = sim; vota(d, sim); } for (const b of ajudou.querySelectorAll('button')) b.setAttribute('aria-pressed', String((b.dataset.v === 's') === sim));
    retorno.replaceChildren(...(sim ? [h('p', { class: 'mudo peq' }, 'Que bom. Obrigado por avisar; isso fica anotado só neste aparelho.')]
      : [h('p', { class: 'mudo peq' }, 'Que pena. Tente perguntar de outro jeito ou veja:'), r.outros.length > 0 && chips(r.outros, mostrarDoc),
        h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt', onclick: () => ir(app, 'glossario', { aba: 'glossario', q: chave(it.q) }) }, 'Procurar no glossário'), h('button', { type: 'button', class: 'bt txt', onclick: () => ir(app, 'glossario', { aba: 'guias' }) }, 'Ver os guias'))].filter(Boolean)));
  };
  ajudou.append(h('span', { class: 'mudo peq' }, 'Isso ajudou?'), ...[['s', 'Sim'], ['n', 'Não']].map(([v, n]) => h('button', { type: 'button', class: 'aj-chip', 'data-v': v, 'aria-pressed': it.voto == null ? 'false' : String((v === 's') === it.voto), onclick: () => marca(v === 's') }, n)));
  const bolha = bolhaApp(h('p', { class: 'aj-rot' }, ROTULO[d.tipo] + (d.tipo === 'verbete' && verbete(d.id) ? `: ${verbete(d.id).cat}` : '')), h('h3', null, d.titulo), corpoDoc(app, d),
    r.outros.length > 0 && it.voto !== false && [h('p', { class: 'mudo peq' }, 'Veja também:'), chips(r.outros, mostrarDoc)], ajudou, retorno);
  if (it.voto != null) marca(it.voto, false);
  return bolha;
}

/**
 * Monta a conversa (lista de mensagens, campo e Limpar). Serve a aba "Tire suas dúvidas" e o painel do botão "?":
 * a conversa é a mesma nos dois, só na memória. `app` pode ser um app cujo ir() fecha o painel antes de navegar.
 */
function montarChat(app, { id = 'aj-pergunta', exemplos = A.EXEMPLOS, intro = 'Experimente:' } = {}) {
  if (conversa.dono !== app.session) conversa = { dono: app.session, itens: [] };
  const log = h('ol', { class: 'aj-log', role: 'log', 'aria-live': 'polite', 'aria-relevant': 'additions', 'aria-label': 'Conversa com a ajuda' });
  const campo = h('input', { type: 'text', id, maxlength: 300, autocomplete: 'off', enterkeyhint: 'send', placeholder: 'Ex.: como importo a fatura do cartão?' });
  const limpar = h('button', { type: 'button', class: 'bt txt', onclick: () => { conversa.itens = []; desenha(); campo.focus(); } }, 'Limpar a conversa');
  const adiciona = it => { const r = resposta(app, it, perguntar, mostrarDoc); log.append(bolhaVoce(it.q), r); limpar.hidden = false; return r; };
  const rola = el => el.scrollIntoView({ block: 'nearest', behavior: reduzido() ? 'auto' : 'smooth' });
  function guarda(it) { conversa.itens.push(it); if (conversa.itens.length > 40) { conversa.itens.shift(); log.querySelector('li:nth-child(2)')?.remove(); log.querySelector('li:nth-child(2)')?.remove(); } }
  function perguntar(q) { q = String(q || '').trim().slice(0, 300); if (!q) { campo.focus(); return; } const it = { q, r: A.responder(q, idx()) }; guarda(it); rola(adiciona(it)); campo.value = ''; }
  function mostrarDoc(d) { const it = { q: d.titulo, r: { tipo: 'resposta', melhor: d, outros: [], sugestoes: [] } }; guarda(it); rola(adiciona(it)); }
  function desenha() {
    log.replaceChildren(bolhaApp(h('p', null, 'Oi! Pergunte do seu jeito sobre qualquer tela ou palavra do app. Eu procuro a resposta no glossário, nos guias e nas perguntas frequentes da Gaveta.'),
      h('p', { class: 'mudo peq' }, intro), chips(exemplos, perguntar)));
    for (const it of conversa.itens) log.append(bolhaVoce(it.q), resposta(app, it, perguntar, mostrarDoc));
    limpar.hidden = !conversa.itens.length;
  }
  desenha();
  const form = h('form', { class: 'aj-form', onsubmit: e => { e.preventDefault(); perguntar(campo.value); campo.focus(); } },
    h('label', { for: id, class: 'aj-form-rot' }, 'Sua dúvida'), h('div', { class: 'aj-form-linha' }, campo, h('button', { class: 'bt pri', type: 'submit' }, 'Perguntar')));
  return { log, form, campo, limpar, perguntar, mostrarDoc };
}
const PRIVADO = 'As respostas vêm do próprio conteúdo da Gaveta, procuradas neste aparelho, sem internet e sem inteligência artificial. O que você digita não sai daqui e não fica guardado.';
function abaChat(app) {
  const c = montarChat(app);
  if (conversa.itens.length) setTimeout(() => c.log.lastElementChild?.scrollIntoView({ block: 'nearest' }), 30);
  return [h('section', { class: 'folha pilha aj-chat' }, h('p', { class: 'mudo' }, PRIVADO), c.log, c.form,
    h('div', { class: 'linha' }, c.limpar, h('span', { class: 'mudo peq empurra' }, 'A Gaveta não recomenda investimentos.')))];
}

/* ---------- Botão "?" e painel de dúvidas (abre sobre qualquer tela, sem sair dela) ---------- */
const CHAVE_BOTAO = 'gaveta-botao-duvidas';
/** O botão flutuante de dúvidas está ligado? Fica só neste aparelho (não é dado financeiro). */
export function botaoDuvidasLigado() { try { return localStorage.getItem(CHAVE_BOTAO) !== '0'; } catch { return true; } }
const ligaBotao = v => { try { localStorage.setItem(CHAVE_BOTAO, v ? '1' : '0'); } catch {} };
/** O índice do chat, montado uma vez. A busca geral usa o mesmo. */
export const indiceAjuda = () => idx();
/**
 * Abre o chat num painel lateral (computador) ou numa folha de baixo (celular), sem sair da tela atual.
 * o: { doc } mostra uma resposta já escolhida (vinda da busca); { q } faz a pergunta.
 */
export function abrirDuvidas(app, o = {}) {
  document.querySelector('dialog.aj-painel')?.close();
  const tela = location.hash.slice(1).split('?')[0] || 'visao';
  const d = h('dialog', { class: 'aj-painel', 'aria-labelledby': 'aj-painel-t' });
  // Navegar a partir de uma resposta fecha o painel primeiro.
  const appP = Object.create(app, { ir: { value: (t, p) => { d.close(); app.ir(t, p); } } });
  const c = montarChat(appP, { id: 'aj-pergunta-painel', exemplos: A.perguntasDaTela(tela), intro: NOME_TELA[tela] ? `Sobre ${NOME_TELA[tela]}, experimente:` : 'Experimente:' });
  d.append(
    h('div', { class: 'aj-painel-cab' }, h('div', { class: 'pilha j' }, h('h2', { id: 'aj-painel-t' }, 'Tire suas dúvidas'), h('p', { class: 'mudo peq' }, 'Sem internet: a resposta é procurada neste aparelho.')),
      h('button', { type: 'button', class: 'bt txt aj-painel-x', 'aria-label': 'Fechar o chat de dúvidas', onclick: () => d.close() }, 'Fechar')),
    h('div', { class: 'aj-painel-corpo' }, c.log), c.form,
    h('div', { class: 'linha aj-painel-pe' }, h('button', { type: 'button', class: 'bt txt', onclick: () => appP.ir(TELA, { aba: 'tutorial' }) }, 'Ver trilhas do tutorial'), c.limpar));
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
  d.addEventListener('close', () => { d.remove(); if (location.hash.slice(1) === TELA) app.tela(); }); // a aba do chat mostra a mesma conversa
  document.body.append(d); d.showModal();
  if (o.doc) c.mostrarDoc(o.doc); else if (o.q) c.perguntar(o.q);
  if (matchMedia('(pointer: fine)').matches) c.campo.focus(); else d.querySelector('.aj-painel-x').focus();
  return d;
}
function interruptor(app) {
  return h('label', { class: 'marca-linha aj-interruptor' }, h('input', { type: 'checkbox', role: 'switch', id: 'aj-botao-duvidas', checked: botaoDuvidasLigado(), onchange: e => { ligaBotao(e.target.checked); app.tela(); } }),
    h('span', { class: 'pilha j' }, h('strong', null, 'Mostrar o botão de dúvidas'), h('span', { class: 'mudo peq' }, 'O botão redondo com "?" fica no canto de todas as telas e abre este chat sem sair de onde você está. A escolha fica só neste aparelho.')));
}

/* ---------- Como usar (os assuntos vêm da tela antiga "Como usar", em planejar.js) ---------- */
let assuntos = null;
/** [[nome, itens]] de "Como usar". Lê a lista exportada, se houver; senão, tira da própria tela antiga (sem mudar o texto). */
function comoUsar(app) {
  if (assuntos?.length) return assuntos;
  if (Array.isArray(PL.AJUDA)) return (assuntos = PL.AJUDA);
  try {
    const caixa = h('div', null, [PL.PLANEJAR.ajuda[1](app, '')].flat(Infinity).filter(x => x != null && x !== false));
    assuntos = [...caixa.querySelectorAll('.sanfona > details')].map(d => [d.querySelector('summary')?.textContent || '', [...d.querySelectorAll('li')].map(li => li.textContent)]).filter(([n]) => n);
  } catch (e) { console.error(e); assuntos = []; }
  return assuntos;
}
function modoComoUsar(app) {
  const lista = comoUsar(app), alvo = app.params.assunto, sanfona = itens => h('div', { class: 'sanfona aj-comousar' }, itens.map(([n, xs]) => {
    const id = A.idAssunto(n); return h('details', { id: 'cu-' + id, open: id === alvo || null }, h('summary', null, n), h('ul', null, xs.map(x => h('li', null, x)))); }));
  if (alvo) setTimeout(() => { const el = document.getElementById('cu-' + alvo); if (el) { el.open = true; el.scrollIntoView({ block: 'start' }); el.querySelector('summary')?.focus({ preventScroll: true }); } }, 60);
  const ab = lista.findIndex(([n]) => A.idAssunto(n) === alvo);
  return [h('div', { class: 'linha acoes-embutidas' }, h('button', { type: 'button', class: 'bt pri', onclick: () => PL.passoAPasso(true) }, 'Ver o passo a passo')),
    h('p', { class: 'mudo' }, 'Toque num assunto para abrir. Os primeiros ajudam a começar; os outros ficam em Ver mais assuntos.'),
    lista.length ? sanfona(lista.slice(0, 4)) : embutir(app, PL.PLANEJAR.ajuda[1]),
    lista.length > 4 && (() => { const v = verDetalhes('ajuda', `Ver mais ${lista.length - 4} assuntos`, sanfona(lista.slice(4))); if (ab >= 4) v.open = true; return v; })(),
    h('p', null, 'Quer entender um método de planejamento? Abra ', h('a', { href: '#plano', onclick: () => { app.params = { escolher: true }; } }, 'Planejamento do mês'), ' e toque em Como funciona.'),
    h('p', null, 'Não conhece uma palavra, como CDI ou rotativo? Abra o ', h('a', { href: '#' + TELA, onclick: e => { e.preventDefault(); app.ir(TELA, { modo: 'glossario' }); } }, 'Glossário'), ': cada termo explicado de forma simples, com exemplo em reais, uma trilha do básico e um passo a passo de cada ferramenta.')];
}

/* ---------- Busca única: trilhas, perguntas frequentes, glossário, guias e Como usar ---------- */
let indiceTudo = null, buscaAtual = '';
const idxTudo = app => { if (indiceTudo) return indiceTudo; const cu = A.assuntosComoUsar(comoUsar(app)), i = A.montarIndice({ verbetes: VERBETES, guias: GUIAS, apelidos: APELIDOS, comoUsar: cu }); if (cu.length) indiceTudo = i; return i; };
const ROTULO_BUSCA = { ...ROTULO, comousar: 'Como usar' };
const trecho = t => { t = String(t || ''); return t.length > 140 ? t.slice(0, 137).replace(/\s+\S*$/, '') + '…' : t; };
function corpoResultado(app, d) {
  if (d.tipo === 'comousar') return [h('ul', { class: 'pilha j' }, d.itens.map(x => h('li', null, x))), h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt', onclick: () => app.ir(TELA, { modo: 'comousar', assunto: d.id }) }, 'Ver em Como usar'))];
  if (d.tipo === 'verbete') { const v = verbete(d.id);
    return [h('p', null, h('strong', null, 'Em uma frase: '), d.texto), h('p', null, d.simples), h('p', { class: 'aj-ex' }, h('strong', null, 'Exemplo: '), d.exemplo), v?.invest && h('p', { class: 'mudo peq' }, A.AVISO),
      h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt pri', onclick: () => app.ir(TELA, { modo: 'glossario', termo: d.id }) }, 'Ver no glossário'))]; }
  return corpoDoc(app, d);
}
function buscaUnica(app) {
  const campo = h('input', { type: 'search', id: 'aj-busca', value: buscaAtual, maxlength: 300, autocomplete: 'off', enterkeyhint: 'search', placeholder: 'Ex.: fatura do cartão, CDI, cópia, grupo' });
  const conta = h('p', { class: 'mudo peq', id: 'aj-busca-conta', 'aria-live': 'polite' }), lista = h('ol', { class: 'aj-res', 'aria-labelledby': 'aj-busca-rot' }), extra = h('div', { class: 'linha' });
  let t = 0;
  const desenha = () => {
    const q = campo.value.trim(); buscaAtual = campo.value;
    if (!q) { conta.textContent = ''; lista.replaceChildren(); extra.replaceChildren(); return; }
    const r = A.buscarTudo(q, idxTudo(app), 12);
    conta.textContent = r.length ? `${plural(r.length, 'resultado', 'resultados')}, do mais para o menos parecido.` : 'Nada encontrado. Tente outra palavra, sem se preocupar com acentos.';
    lista.replaceChildren(...r.map(({ d }, i) => h('li', null, h('details', { class: 'aj-res-item', open: (i === 0 && d.tipo === 'faq' && d.id === 'recomendacao') || null },
      h('summary', null, h('span', { class: 'aj-rot' }, ROTULO_BUSCA[d.tipo] || 'Ajuda'), h('strong', null, d.titulo), d.tipo !== 'comousar' && d.tipo !== 'faq' && h('span', { class: 'mudo peq' }, trecho(d.texto))),
      h('div', { class: 'pilha j aj-res-corpo' }, corpoResultado(app, d))))));
    extra.replaceChildren(h('button', { type: 'button', class: 'bt txt', onclick: () => abrirDuvidas(app, { q }) }, 'Perguntar no chat'), h('button', { type: 'button', class: 'bt txt', onclick: () => { campo.value = ''; desenha(); campo.focus(); } }, 'Limpar a busca'));
  };
  campo.addEventListener('input', () => { clearTimeout(t); t = setTimeout(desenha, 120); });
  const form = h('form', { class: 'aj-busca', role: 'search', onsubmit: e => { e.preventDefault(); clearTimeout(t); desenha(); } },
    h('label', { for: 'aj-busca', id: 'aj-busca-rot', class: 'aj-form-rot' }, 'Procurar na ajuda'), h('div', { class: 'aj-form-linha' }, campo, h('button', { class: 'bt pri', type: 'submit' }, 'Procurar')),
    h('p', { class: 'mudo peq' }, 'Procura ao mesmo tempo nas trilhas, nas perguntas frequentes, no glossário, nos guias e no Como usar, aqui no aparelho.'));
  desenha();
  return h('section', { class: 'folha pilha aj-busca-folha' }, form, conta, lista, extra);
}

/* ---------- Tela ---------- */
const MODOS = [['trilhas', 'Trilhas'], ['glossario', 'Glossário'], ['comousar', 'Como usar'], ['sobre', 'Sobre']];
const ABAS_GLOS = ['glossario', 'trilha', 'guias'];
/** O modo pedido; rotas antigas (aba do glossário, termo, módulo) caem no Glossário; o resto, em Trilhas. */
export function modoAjuda(p = {}) {
  if (MODOS.some(([k]) => k === p.modo)) return p.modo;
  return p.termo || p.modulo || ABAS_GLOS.includes(p.aba) ? 'glossario' : 'trilhas';
}
function modoTrilhas(app) {
  const chat = verDetalhes('tutorial-chat', 'Tire suas dúvidas no chat', abaChat(app));
  if (app.params.aba === 'duvidas') chat.open = true;
  return [abaTutorial(app), chat, verDetalhes('tutorial-botao', 'Botão de dúvidas no canto da tela', h('section', { class: 'folha' }, interruptor(app)))];
}
function resumo(app) {
  const prog = progresso(), feitas = A.TRILHAS.filter(x => prog[x.id]?.feita).length, prox = A.TRILHAS.find(x => !prog[x.id]?.feita);
  const r = resumoTela({ rotulo: 'Trilhas do tutorial', valor: feitas === A.TRILHAS.length ? 'Todas concluídas' : `${feitas} de ${A.TRILHAS.length} concluídas`, tom: feitas === A.TRILHAS.length ? 'pos' : null,
    frase: 'Procure qualquer dúvida na busca abaixo ou aprenda na própria tela com uma trilha curta.',
    acoes: [prox && [prog[prox.id]?.passo ? `Continuar: ${prox.nome}` : feitas ? `Próxima trilha: ${prox.nome}` : 'Começar pela primeira trilha', () => guiar(app, prox, retomar(prox, prog[prox.id])), 'pri'], ['Ver o passo a passo', () => PL.passoAPasso(true)]].filter(Boolean) });
  r.insertBefore(barra(Math.round(feitas / A.TRILHAS.length * 100), 'Trilhas concluídas'), r.querySelector('.resumo-acoes'));
  return r;
}
/** Glossário dentro da Ajuda: a busca de cima vale para ele também (sem uma segunda caixa); ficam o filtro de categoria e a lista de A a Z. */
function modoGlossario(app) {
  if (app.params.q) { buscaAtual = String(app.params.q).slice(0, 300); app.params = { ...app.params, q: '' }; }
  const nos = embutir(app, GLOS.glossario[1]), caixa = h('div', { class: 'pilha' }, nos);
  caixa.querySelector('#glos-busca')?.closest('label')?.remove();
  return [...caixa.childNodes];
}
function tela(app, t) {
  const modo = modoAjuda(app.params);
  const corpo = modo === 'glossario' ? modoGlossario(app) : modo === 'comousar' ? modoComoUsar(app) : modo === 'sobre' ? embutir(app, PL.PLANEJAR.sobre[1]) : modoTrilhas(app);
  return [cab(t), h('div', { class: 'pilha aj', 'data-modo': modo }, resumo(app), buscaUnica(app), seletorModos(app, TELA, MODOS, modo, 'Partes da ajuda'), h('div', { class: 'pilha aj-modo' }, corpo))];
}

export const TELAS = { [TELA]: [TITULO, tela] };
export const FERR = [[TELA, TITULO, 'Uma busca só para trilhas, perguntas, glossário, guias e Como usar, com trilhas que mostram cada passo na própria tela e um chat que tira dúvidas sem internet.']];
export function avisos() { return []; }
export function blocoVisao() { return null; }
