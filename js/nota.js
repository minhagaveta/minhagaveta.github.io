// Tela "Nota de saúde financeira": uma nota de 0 a 100 feita no aparelho com o que o app já sabe, em 6 pilares simples.
// Cada pilar mostra a sua parte, o porquê e uma ação com botão para a tela certa. Sem comparação com outras pessoas.
import { h, dia, mesNome, resumoTela, verDetalhes } from './ui.js';
import * as C from './nota-calc.js';

const cab = t => h('div', { class: 'cab' }, h('h1', null, t));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const hoje = () => C.hojeLocal();
const pts = n => String(Math.round(n * 10) / 10).replace('.', ',');
const ir = (app, [tela, , params]) => () => app.ir(tela, params || {});
const botao = (app, acao, pri = false) => acao && h('button', { class: 'bt' + (pri ? ' pri' : ''), onclick: ir(app, acao) }, acao[1]);
const tom = f => f >= 0.8 ? 'ok' : f >= 0.5 ? 'meio' : 'baixo';

/** Grava a nota do mês corrente no histórico (sem redesenhar). Dados fictícios não entram no histórico. */
function registraMes(app, nota) {
  const s = app.state; if (nota == null || s.demo) return;
  if (C.registra(s, hoje().slice(0, 7), nota)) { try { app.session.save(); } catch {} }
}

/** Topo: a nota e o passo que mais ajuda agora (com o botão). O medidor e a explicação dos pilares sem dados ficam em "Ver detalhes". */
function topo(app, c) {
  return resumoTela({ rotulo: 'Nota de saúde financeira', tom: c.nota >= 60 ? 'pos' : c.nota < 40 ? 'neg' : 'acc',
    valor: h('span', { class: 'sf-numero', 'aria-label': `Nota ${c.nota} de 100` }, h('strong', null, String(c.nota)), h('span', null, ' de 100')),
    frase: c.melhorar ? `${c.faixa}. O passo que mais ajuda agora: ${c.melhorar.nome.toLowerCase()}.` : `${c.faixa}. Todos os pilares com dados estão no máximo. Agora é manter o ritmo.`,
    acoes: c.melhorar?.acao ? [[c.melhorar.acao[1], ir(app, c.melhorar.acao), 'pri']] : [] });
}
function topoDetalhe(app, c) {
  const sem = c.pilares.filter(p => !p.temDados);
  return h('section', { class: 'folha pilha sf-topo' },
    h('div', { class: 'sf-placar' }, h('span', { class: 'chip sf-faixa sf-' + tom(c.nota / 100) }, c.faixa)),
    h('div', { class: 'medidor grande sf-medidor', role: 'img', 'aria-label': `${c.nota} de 100` }, h('i', { class: 'sf-' + tom(c.nota / 100), style: { width: c.nota + '%' } })),
    h('p', { class: 'mudo peq' }, sem.length
      ? `A nota usa ${c.comDados} de ${c.pilares.length} pilares. ${sem.length === 1 ? 'Um pilar ainda não tem dados e não conta' : `${sem.length} pilares ainda não têm dados e não contam`}: ${sem.map(p => p.nome.toLowerCase()).join(', ')}. Ninguém perde ponto por ter começado agora.`
      : 'A nota usa os 6 pilares.'),
    c.melhorar && h('p', { class: 'sf-dica' }, h('strong', null, 'Por que este passo: '), c.melhorar.porque));
}

function semNota(app, c) {
  return folha(null, h('p', { class: 'frase' }, 'Sua nota aparece quando houver dados de pelo menos dois pilares.'),
    h('p', null, 'A nota olha seis pontos simples: se sobra dinheiro no mês, a reserva de emergência, as dívidas e parcelas, as contas em dia, o planejamento e o patrimônio. Pilar sem dados não conta, então ninguém começa com nota baixa.'),
    c.comDados === 1 && h('p', { class: 'mudo' }, `Já há dados em: ${c.pilares.find(p => p.temDados).nome.toLowerCase()}. Falta mais um.`));
}

function pilar(app, p) {
  const f = p.temDados ? p.f : 0;
  return h('li', { class: 'sf-pilar' + (p.temDados ? '' : ' sem'), id: 'sf-' + p.id },
    h('div', { class: 'linha sf-pilar-cab' }, h('strong', null, p.nome),
      p.temDados ? h('span', { class: 'empurra num sf-pontos' }, `${pts(p.pontos)} de ${p.peso} pontos`) : h('span', { class: 'empurra chip' }, 'sem dados ainda')),
    p.temDados && h('div', { class: 'medidor', role: 'img', 'aria-label': `${pts(p.pontos)} de ${p.peso} pontos` }, h('i', { class: 'sf-' + tom(f), style: { width: Math.round(f * 100) + '%' } })),
    p.temDados && p.resumo && h('p', { class: 'sf-resumo' }, p.resumo),
    h('p', { class: 'mudo' }, p.porque),
    p.itens && h('ul', { class: 'sf-itens' }, p.itens.map(i => h('li', { class: i.ok ? 'ok' : '' }, h('span', { role: 'img', 'aria-label': i.ok ? 'feito' : 'falta' }, i.ok ? '✓' : '○'), ' ', i.nome))),
    h('div', { class: 'linha' }, botao(app, p.acao, !p.temDados ? false : p.f < 1)));
}

function evolucaoFolha(c, ev, demo) {
  if (!ev.length) return folha('Evolução', h('p', { class: 'mudo' }, c.nota == null ? 'A evolução mês a mês aparece quando a nota existir.' : demo ? 'Com dados fictícios, a nota não é guardada. A evolução começa quando houver só dados seus.' : 'A nota deste mês foi guardada. A evolução aparece a partir do mês que vem.'));
  if (ev.length === 1) return folha('Evolução', h('p', { class: 'mudo' }, `${mesNome(ev[0].ym)}: ${ev[0].nota}. A evolução aparece a partir do mês que vem.`));
  const dif = ev.at(-1).nota - ev[0].nota;
  return folha('Evolução',
    h('p', null, dif > 0 ? `Subiu ${dif} ${dif === 1 ? 'ponto' : 'pontos'} desde ${mesNome(ev[0].ym).toLowerCase()}.` : dif < 0 ? `Caiu ${-dif} ${dif === -1 ? 'ponto' : 'pontos'} desde ${mesNome(ev[0].ym).toLowerCase()}. Os pilares abaixo mostram por onde recuperar.` : `Igual a ${mesNome(ev[0].ym).toLowerCase()}.`),
    h('ol', { class: 'sf-evol', 'aria-label': 'Nota de cada mês' }, ev.map(x => h('li', null,
      h('span', { class: 'sf-barra', role: 'img', 'aria-label': `${mesNome(x.ym)}: ${x.nota}` }, h('i', { class: 'sf-' + tom(x.nota / 100), style: { height: Math.max(4, x.nota) + '%' } })),
      h('b', { class: 'num' }, String(x.nota)), h('small', { class: 'mudo' }, mesNome(x.ym).slice(0, 3).toLowerCase() + '/' + x.ym.slice(2, 4))))),
    h('p', { class: 'mudo peq' }, 'A nota de cada mês é a do último dia em que você abriu esta tela naquele mês.'));
}

function comoFeita() {
  const P = C.REGRAS.pesos;
  return h('details', { class: 'folha sf-como' }, h('summary', null, h('strong', null, 'Como a nota é feita')),
    h('div', { class: 'pilha j' },
      h('ul', { class: 'pilha j' },
        h('li', null, h('strong', null, `Gasta menos do que ganha (${P.gasto} pontos). `), `Entradas e saídas dos últimos ${C.REGRAS.mesesGasto} meses fechados. Sobrar ${Math.round(C.REGRAS.sobraBoa * 100)}% da renda ou mais vale tudo. Guardar e investir não contam como gasto.`),
        h('li', null, h('strong', null, `Reserva de emergência (${P.reserva} pontos). `), 'Quantos meses do gasto essencial a reserva paga, contra a meta mínima do seu perfil (3 ou 6 meses).'),
        h('li', null, h('strong', null, `Dívidas e parcelas (${P.dividas} pontos). `), `Parcelas dos cartões e mínimos das dívidas do mês, divididos pela renda típica. Até ${Math.round(C.REGRAS.comprometeOk * 100)}% vale tudo; ${Math.round(C.REGRAS.comprometeLimite * 100)}% ou mais vale zero. Dívida com juros de ${String(C.REGRAS.jurosCaro / 100).replace('.', ',')}% ao mês ou mais tira um pouco.`),
        h('li', null, h('strong', null, `Contas em dia (${P.contas} pontos). `), 'Contas a vencer dos últimos 3 meses marcadas como pagas. Só conta o que veio depois do primeiro mês em que você marcou a conta.'),
        h('li', null, h('strong', null, `Planejamento (${P.plano} pontos). `), 'Plano do mês, uma meta ou reserva, o fechamento do mês passado e as despesas do ano.'),
        h('li', null, h('strong', null, `Patrimônio crescendo (${P.patrimonio} pontos). `), 'A foto mensal do patrimônio contra a de três meses antes.')),
      h('p', null, 'Pilar sem dados fica de fora e a nota é refeita de 0 a 100 só com os outros. Com menos de dois pilares, não há nota.'),
      h('p', null, 'Faixas: 80 ou mais, muito boa; de 60 a 79, boa; de 40 a 59, no caminho; abaixo de 40, começando a arrumar.'),
      h('p', null, 'A conta é feita neste aparelho, com os seus dados cifrados. Nada sai daqui e não há comparação com outras pessoas. Não é recomendação de investimento.'),
      h('p', { class: 'mudo peq' }, 'Inspirada em: ', C.FONTES.map(([n, d], i) => [i ? '; ' : '', h('strong', null, n), ` (${d})`]), `. A nota da Gaveta é mais simples e usa só o que está no app: não é o mesmo número desses índices. Regras conferidas em ${dia(C.CONSULTA)}.`)));
}

function tela(app, t) {
  const s = app.state, c = C.calcula(s, hoje());
  registraMes(app, c.nota);
  const ev = C.evolucao(s, 12);
  return [cab(t), h('div', { class: 'pilha sf' },
    s.demo && h('p', { class: 'nota aviso' }, 'Há dados fictícios no app: a nota mostra como ficaria, mas não entra no histórico.'),
    c.nota == null ? semNota(app, c) : topo(app, c),
    verDetalhes('nota', c.nota == null ? 'Ver os seis pilares e por onde começar' : 'Ver os pilares e a evolução',
      c.nota != null && topoDetalhe(app, c),
      folha('Os seis pilares', h('ul', { class: 'sf-pilares' }, c.pilares.map(p => pilar(app, p)))),
      evolucaoFolha(c, ev, s.demo),
      comoFeita()))];
}

export const TELAS = { nota: ['Nota de saúde financeira', tela] };
export const FERR = [['nota', 'Nota de saúde financeira', 'Uma nota de 0 a 100 com seis pilares simples: sobra do mês, reserva, dívidas, contas em dia, planejamento e patrimônio. Cada um mostra o que fazer para melhorar.']];
export { notaResumo } from './nota-calc.js';
