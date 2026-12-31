// Tela "Desafios e conquistas": um desafio curto por vez (7 a 30 dias), medido sozinho pelos lançamentos, com folgas embutidas;
// o Desafio das 52 semanas; e as conquistas, só por marcos que melhoram a vida financeira. Sem ranking, pontos, confete nem culpa.
import { h, brl, brl0, dia, plural, toast, campo, janela, confirmar, vibra, resumoTela, verDetalhes } from './ui.js';
import { parseMoney } from './parsers.js';
import * as P from './plano.js';
import * as M from './metas-calc.js';
import { planoDoFechamento } from './fechamento-calc.js';
import { somaDias } from './datas-calc.js';
import { reserveTarget } from './profile.js';
import * as C from './desafios-calc.js';
import { termo } from './glossario.js';

const TELA = 'desafios';
const cab = (t, ...a) => h('div', { class: 'cab' }, h('h1', null, t), a.some(Boolean) && h('div', { class: 'acoes' }, a.filter(Boolean)));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const reais = c => c ? (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
const dinheiro = (name, c, p = {}) => h('input', { name, inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', value: reais(c), ...p });
const lerValor = (v, rotulo) => { const s = String(v ?? '').trim(); if (!s) return 0; const n = parseMoney(s); if (n == null || n < 0) throw new Error(`${rotulo}: informe um valor como 5,00.`); return n; };
const hoje = () => C.hojeLocal();
const D = app => (app.state.desafios ||= C.desafiosVazio());
const nomeCentro = (s, c) => (s.centers || []).find(x => x.id === c)?.name || 'Outros';
const lista = nomes => nomes.length < 2 ? nomes.join('') : `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}`;
const faixaDe = s => reserveTarget(s.profile?.answers);

/* ---------- Plano do mês (para "três meses no plano"): a foto do fechamento ou o plano de hoje, como no Fechamento ---------- */
const metodoHoje = s => { try { return (P.metodoAtual ? P.metodoAtual(s) : s.plan.method) || ''; } catch { return s.plan?.method || ''; } };
const planoDe = s => ym => {
  const { plan, foto } = planoDoFechamento(s, ym), k = foto != null ? plan.method : metodoHoje(s);
  if (!k || !P.METODOS[k]) return null;
  try { return P.planoDoMes({ ...s, plan }, ym, k); } catch { return null; }
};
/** Conquistas que valem agora (marcos da reserva e das metas + meses encerrados). */
const valendo = s => { const v = M.marcos(s, faixaDe(s)); try { for (const k of C.conquistasDosMeses(s, { planoDe: planoDe(s) })) v.add(k); } catch (e) { console.warn(e); } return v; };
/** Ao abrir: grava o resultado do desafio que acabou (com o período coberto) e a data das conquistas novas. Salva sem redesenhar. */
function atualiza(app) {
  const s = app.state; let mudou = false;
  try { if (C.conclui(s, hoje())) mudou = true; } catch (e) { console.warn(e); }
  if (!s.demo) { const novos = C.registraConquistas(s, valendo(s)); if (novos.length) mudou = true; }
  if (mudou) app.session?.save?.();
}

/* ---------- Começar ---------- */
function comecar(app, sug) {
  const s = app.state, k = sug.modelo, m = C.MODELOS[k], ops = C.inicios(k, hoje());
  const inicio = h('fieldset', null, h('legend', null, 'Quando começar'), h('div', { class: 'opcoes' }, ops.map(([v, d, rot], i) => h('label', null, h('input', { type: 'radio', name: 'ini', value: d, checked: i === 0 }), h('span', null, h('strong', null, rot), ' ', h('small', { class: 'mudo' }, `(${dia(d)})`))))),
    h('p', { class: 'mudo peq' }, 'Recomeços como segunda-feira ou o dia 1 ajudam a manter o combinado.'));
  const extra = [];
  if (k === 'guardar') extra.push(h('div', { class: 'grade' },
    campo('Quanto por dia', dinheiro('v', sug.valor || 500, { required: true }), 'De R$ 2 a R$ 50. Pode guardar tudo de uma vez.'),
    campo('Por quantos dias', h('select', { name: 'dias', value: '30' }, C.MODELOS.guardar.dias.map(n => h('option', { value: String(n) }, plural(n, 'dia', 'dias')))))),
    h('p', { class: 'mudo peq' }, 'Vale o que você registrar como depósito na reserva, num cofrinho ou numa caixinha das despesas do ano.'));
  if (k === 'pague') extra.push(campo('Quanto separar até o dia 5', dinheiro('v', sug.valor, { required: true }), s.plan?.save ? 'Veio da meta de poupança do seu plano. Pode mudar.' : 'Registre o depósito na reserva ou num cofrinho até o dia 5.'));
  if (k === 'centro') {
    const n = C.normalCentros(s, hoje(), (s.centers || []).map(c => c.id)), cs = (s.centers || []).filter(c => (n.porCentro[c.id] || 0) > 0);
    extra.push(campo('Qual centro de custo', h('select', { name: 'c', value: sug.centro }, cs.map(c => h('option', { value: c.id }, `${c.name} (cerca de ${brl0(n.porCentro[c.id])} por mês)`)))),
      campo('Por quantos dias', h('select', { name: 'dias', value: '30' }, C.MODELOS.centro.dias.map(n => h('option', { value: String(n) }, plural(n, 'dia', 'dias'))))),
      h('p', { class: 'mudo peq' }, `A meta é gastar até ${Math.round(C.LIMITE_CENTRO * 100)}% do seu normal nesse centro durante o período.`));
  }
  if (k === 'semana') extra.push(h('fieldset', null, h('legend', null, 'Em quais centros de custo'), h('div', { class: 'opcoes' },
    (s.centers || []).map(c => h('label', null, h('input', { type: 'checkbox', name: 'cs', value: c.id, checked: sug.centros.includes(c.id) }), h('span', null, c.name))))),
    h('p', { class: 'mudo peq' }, 'Contas a vencer e lançamentos automáticos não contam.'));
  if (k === 'delivery') extra.push(h('p', { class: 'mudo peq' }, `Conta como delivery: ${lista(D(app).delivery)}. Dá para mudar a lista na tela.`));
  return janela(`Começar: ${m.nome}`, h('div', { class: 'pilha' }, h('p', null, m.frase), inicio, extra,
    k !== 'pague' && k !== 'centro' && h('p', { class: 'mudo peq' }, 'Tem folga embutida: um deslize não acaba com o desafio.')),
  { ok: 'Começar', onOk: f => {
    const o = { modelo: k, ini: f.get('ini') };
    if (k === 'guardar') { o.valor = lerValor(f.get('v'), 'Valor por dia'); o.dias = +f.get('dias'); }
    if (k === 'pague') o.valor = lerValor(f.get('v'), 'Valor');
    if (k === 'centro') { o.centros = [f.get('c')].filter(Boolean); o.dias = +f.get('dias'); }
    if (k === 'semana') o.centros = f.getAll('cs');
    if (k === 'delivery' || k === 'semana') o.dias = 0;
    C.comecar(s, o); app.salvar(); vibra();
    toast(o.ini === hoje() ? 'Desafio começou hoje. Nada para marcar: a Gaveta acompanha pelos lançamentos.' : `Desafio marcado para começar em ${dia(o.ini)}.`);
  } });
}
async function encerrar(app) {
  const s = app.state;
  if (!await confirmar('Encerrar o desafio', 'O desafio sai da tela e fica no histórico com os dias que você fez. Dá para começar outro quando quiser.', 'Encerrar', false)) return;
  const x = C.encerra(s, hoje()); app.salvar();
  toast('Desafio encerrado.', false, { rotulo: 'Desfazer', fn: () => { C.desfazEncerra(s, x); app.salvar(); } });
}

/* ---------- Lista de delivery ---------- */
function editarDelivery(app) {
  const d = D(app);
  return janela('O que conta como delivery', h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, 'Um por linha, como aparece na descrição do extrato. Maiúsculas e acentos não importam.'),
    campo('Nomes que contam', h('textarea', { name: 'l', rows: 8, spellcheck: 'false' }, d.delivery.join('\n'))),
    h('label', { class: 'des-check' }, h('input', { type: 'checkbox', name: 'padrao' }), h('span', null, 'Voltar para a lista padrão'))),
  { ok: 'Salvar', onOk: f => {
    const nova = f.get('padrao') === 'on' ? [...C.DELIVERY] : C.normaliza({ desafios: { delivery: String(f.get('l') || '').split(/\n|,/) } }).desafios.delivery;
    if (!nova.length) throw new Error('Deixe pelo menos um nome (com 3 letras ou mais).');
    d.delivery = nova; app.salvar(); toast('Lista de delivery salva.');
  } });
}
function excluir(app, t, sai) {
  const d = D(app), antes = [...d.excluidos];
  d.excluidos = sai ? [...new Set([...d.excluidos, t.id])].slice(-C.MAX_EXCLUIDOS) : d.excluidos.filter(x => x !== t.id); app.salvar();
  toast(sai ? `${t.desc} não conta mais no desafio.` : `${t.desc} volta a contar.`, false, { rotulo: 'Desfazer', fn: () => { d.excluidos = antes; app.salvar(); } });
}

/* ---------- Guardar a economia ---------- */
function guardarEconomia(app, r) {
  const s = app.state, g = s.goals, alvos = [['reserva', 'Reserva de emergência'], ...g.list.filter(m => !M.statusMeta(m).concluida).map(m => [m.id, m.name])];
  return janela(`Guardar ${brl(r.economia)}`, h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, 'A Gaveta registra o depósito. Faça também a transferência no banco, para o dinheiro sair da conta do dia a dia.'),
    campo('Onde guardar', h('select', { name: 'a' }, alvos.map(([v, n]) => h('option', { value: v }, n))))),
  { ok: 'Guardar', onOk: f => {
    const { x, dep } = C.guardaEconomia(s, r, f.get('a'), hoje());
    const novos = s.demo ? [] : M.registraMarcos(s, faixaDe(s)); app.salvar(); vibra();
    toast(`${brl(r.economia)} guardados.${novos.length ? ' Nova conquista na tela.' : ''}`, false, { rotulo: 'Desfazer', fn: () => {
      x.deposits = x.deposits.filter(d => d.id !== dep.id); r.cofre = ''; const vale = M.marcos(s, faixaDe(s)); for (const k of novos) if (!vale.has(k)) delete g.medals[k]; app.salvar(); } });
  } });
}

/* ---------- Desafio em andamento ---------- */
const ROTULO = { ok: 'no plano', folga: 'folga usada', fora: 'fora do plano', aguarda: 'aguardando o extrato', futuro: 'ainda não chegou' };
function tiraDias(p) {
  return h('ol', { class: 'des-dias', 'aria-label': 'Dias do desafio' }, p.dias.map((d, i) => h('li', { class: 'd-' + d.st, title: `${dia(d.data)}: ${ROTULO[d.st]}`, 'aria-label': `Dia ${i + 1}, ${dia(d.data)}: ${ROTULO[d.st]}` }, h('span', { 'aria-hidden': 'true' }, String(i + 1)))));
}
function legenda(p) {
  const tem = new Set(p.dias.map(d => d.st));
  return h('ul', { class: 'des-legenda mudo peq', 'aria-hidden': 'true' }, ['ok', 'folga', 'fora', 'aguarda'].filter(k => tem.has(k)).map(k => h('li', null, h('i', { class: 'd-' + k }), ROTULO[k])));
}
function lancamentos(app, a, p) {
  const s = app.state, d = D(app), ls = C.lancamentosDoDesafio(s, a, p.terminou ? a.fim : hoje()), fora = new Set(d.excluidos);
  const excluidos = (s.tx || []).filter(t => fora.has(t.id) && t.date >= a.ini && t.date <= a.fim);
  if (!ls.length && !excluidos.length) return null;
  const linha = (t, sai) => h('li', { class: 'linha item-lista' }, h('span', null, h('strong', null, t.desc), h('br'), h('small', { class: 'mudo' }, `${dia(t.date)} · ${brl(Math.abs(t.amount))}${t.amount > 0 ? ' (estorno)' : ''}`)),
    h('button', { class: 'bt txt empurra', onclick: () => excluir(app, t, sai) }, sai ? (a.modelo === 'delivery' ? 'Isto foi mercado' : 'Não conta') : 'Voltar a contar'));
  return h('details', { class: 'des-lanc' }, h('summary', null, `Lançamentos que contaram (${ls.length})`),
    h('p', { class: 'mudo peq' }, a.modelo === 'delivery' ? 'Compra de mercado ou vale (como iFood Mercado ou iFood Benefícios) não é delivery: toque em "Isto foi mercado".' : 'Algo que não devia contar? Toque em "Não conta".'),
    h('ul', { class: 'pilha j' }, ls.map(t => linha(t, true))),
    excluidos.length > 0 && h('ul', { class: 'pilha j des-fora' }, excluidos.map(t => linha(t, false))));
}
function emAndamento(app, a) {
  const s = app.state, p = C.progresso(s, a, hoje()), m = C.MODELOS[a.modelo];
  const corpo = [h('p', { class: 'des-modelo' }, m.nome, a.centros.length > 0 && h('small', { class: 'mudo' }, ` · ${lista(a.centros.map(c => nomeCentro(s, c)))}`)),
    h('p', { class: 'frase' }, C.fraseAgora(p)), h('p', { class: 'mudo peq' }, `De ${dia(a.ini)} a ${dia(a.fim)}.`)];
  if (a.modelo === 'delivery' || a.modelo === 'semana') {
    corpo.push(tiraDias(p), legenda(p));
    corpo.push(h('p', null, p.gasto ? `${brl(p.gasto)} até agora${a.modelo === 'delivery' ? ' com delivery' : ' nesses centros'}.` : `Nenhum gasto${a.modelo === 'delivery' ? ' com delivery' : ' nesses centros'} até agora.`,
      p.mesesNormal > 0 && p.normal > 0 ? ` No seu normal, seriam ${brl(p.normal)} no período.` : ''));
    if (p.fora > 0) corpo.push(h('p', { class: 'mudo' }, 'As folgas acabaram, mas o desafio continua: cada dia no plano conta.'));
  } else if (a.modelo === 'centro') {
    const pct = p.limite > 0 ? Math.min(100, p.gasto / p.limite * 100) : 0;
    corpo.push(h('p', null, `Você gastou ${brl(p.gasto)} de ${brl(p.limite)} em ${nomeCentro(s, a.centros[0])}.`), h('div', { class: 'medidor grande', role: 'img', 'aria-label': `${Math.round(pct)}% do limite` }, h('i', { class: 'des-i', style: { width: pct + '%' } }), p.passados && !p.terminou ? h('b', { style: { left: Math.min(100, p.passados / p.total * 100) + '%' } }) : null),
      h('p', { class: 'mudo peq' }, `O limite é ${Math.round(C.LIMITE_CENTRO * 100)}% do seu normal (${brl(p.normal)} no período). A marca mostra até onde ir hoje: ${brl(p.limiteAteHoje)}.`));
    if (p.mesesNormal < 2) corpo.push(h('p', { class: 'nota' }, 'Para medir este desafio, a Gaveta precisa de 2 meses de lançamentos antes do início.'));
  } else {
    const meta = a.modelo === 'guardar' ? a.valor * Math.max(1, p.passados) : p.meta, pct = meta > 0 ? Math.min(100, p.guardado / meta * 100) : 0;
    corpo.push(h('p', null, a.modelo === 'guardar' ? `Você guardou ${brl(p.guardado)}. No ritmo de ${brl(a.valor)} por dia, até hoje seriam ${brl(a.valor * p.passados)}.` : `Você separou ${brl(p.guardado)} de ${brl(p.meta)}${p.prazoPassou ? ` até o dia ${C.DIA_PAGUE}` : ` (prazo: ${dia(p.prazo)})`}.`),
      h('div', { class: 'medidor grande', role: 'img', 'aria-label': `${Math.round(pct)}%` }, h('i', { class: 'des-i', style: { width: pct + '%' } })),
      a.modelo === 'guardar' && tiraDias(p),
      h('div', { class: 'linha' }, h('button', { class: 'bt', onclick: () => app.ir('metas') }, 'Registrar um depósito')));
  }
  if (p.aguarda > 0 && !p.terminou) corpo.push(h('p', { class: 'nota' }, `${plural(p.aguarda, 'dia está', 'dias estão')} aguardando o extrato. Dia sem dados não conta como cumprido nem como deslize.`, ' ', h('button', { class: 'bt txt', onclick: () => app.ir('importar') }, 'Importar extrato')));
  if (p.terminou && !p.completo) corpo.push(h('p', { class: 'nota' }, `O desafio terminou em ${dia(a.fim)}. Importe o extrato até essa data para ver o resultado.`, ' ', h('button', { class: 'bt txt', onclick: () => app.ir('importar') }, 'Importar extrato')));
  if (a.modelo === 'delivery' || a.modelo === 'semana' || a.modelo === 'centro') corpo.push(lancamentos(app, a, p));
  corpo.push(h('div', { class: 'linha' }, a.modelo === 'delivery' && h('button', { class: 'bt txt', onclick: () => editarDelivery(app) }, 'O que conta como delivery'),
    h('button', { class: 'bt txt', onclick: () => encerrar(app) }, 'Encerrar o desafio')));
  return folha('Desafio em andamento', corpo);
}

/* ---------- Sem desafio: resultado do último e os modelos ---------- */
function resultado(app, r) {
  const fala = C.fraseResultado(r, brl), oferta = C.ofertaCofre(app.state) === r;
  return folha('Resultado do desafio', h('p', { class: 'des-modelo' }, C.MODELOS[r.modelo].nome, h('small', { class: 'mudo' }, ` · ${dia(r.ini)} a ${dia(r.fim)}`)),
    h('p', { class: 'frase' }, fala),
    r.ok && h('p', null, 'Todos os dias no plano, contando as folgas.'),
    oferta && h('p', null, `Que tal guardar os ${brl(r.economia)} que não saíram? Assim a economia vira reserva, em vez de sumir no mês.`),
    h('div', { class: 'linha' }, oferta && h('button', { class: 'bt pri', onclick: () => guardarEconomia(app, r) }, `Guardar os ${brl0(r.economia)} num cofrinho`),
      h('button', { class: 'bt txt', onclick: () => { r.cofre = 'nao'; app.salvar(); } }, oferta ? 'Agora não' : 'Entendi')));
}
function cartaoModelo(app, x) {
  const m = C.MODELOS[x.modelo], s = app.state;
  const quanto = x.modelo === 'guardar' ? `${brl(500)} por dia somam ${brl(15000)} em 30 dias.` : x.modelo === 'pague' ? (x.valor ? `Sua meta de poupança é ${brl(x.valor)} por mês.` : 'Defina quanto separar no começo do mês.')
    : x.meses && x.porMes > 0 ? `Você gasta cerca de ${brl0(x.porMes)} nisso por mês${x.modelo === 'centro' && x.centro ? ` (${nomeCentro(s, x.centro)})` : ''}.` : x.modelo === 'centro' ? 'Precisa de 2 meses de lançamentos.' : 'Ainda sem histórico para comparar.';
  const pode = x.modelo !== 'centro' || x.pode;
  return h('li', { class: 'des-cartao' }, h('div', { class: 'pilha j' }, h('strong', null, m.nome), h('span', { class: 'mudo peq' }, m.frase), h('span', { class: 'peq des-quanto' }, quanto)),
    h('button', { class: 'bt', disabled: !pode || null, 'aria-label': `Começar: ${m.nome}`, onclick: () => comecar(app, x) }, 'Começar'));
}
function escolher(app) {
  const s = app.state, sug = C.sugestoes(s, { hoje: hoje(), grupoDe: P.grupoDe }).filter(x => x.modelo !== 'centro' || x.centro);
  const verm = sug[0]?.vermelho;
  return folha('Escolha um desafio', h('p', null, 'Um desafio curto por vez, com começo e fim. Nada para marcar: a Gaveta acompanha pelos lançamentos e já deixa folgas para um deslize.'),
    verm && h('p', { class: 'nota' }, 'Com o mês no vermelho ou dívida de juros alto, o melhor começo é gastar menos onde mais pesa. ', h('button', { class: 'bt txt', onclick: () => app.ir('dividas', { modo: 'devo' }) }, 'Ver o simulador de dívidas')),
    h('ul', { class: 'des-modelos' }, sug.map(x => cartaoModelo(app, x))));
}
function historico(app) {
  const hs = [...D(app).hist].reverse(); if (!hs.length) return null;
  return h('details', { class: 'folha des-hist' }, h('summary', null, h('h2', null, `Desafios anteriores (${hs.length})`)),
    h('ul', { class: 'pilha j' }, hs.map(r => h('li', { class: 'linha item-lista' }, h('span', null, h('strong', null, C.MODELOS[r.modelo].nome), h('br'),
      h('small', { class: 'mudo' }, `${dia(r.ini)} a ${dia(r.fim)} · ${r.enc ? `encerrado no dia ${r.cumpridos ? r.cumpridos : 1}` : `${r.cumpridos} de ${r.dias} dias no plano`}${r.economia ? ` · ${brl(r.economia)}` : ''}`)),
      r.cofre === 'sim' && h('span', { class: 'chip paga empurra' }, 'guardado')))));
}

/* ---------- 52 semanas ---------- */
function semanas52(app) {
  const s = app.state, Dz = s.tools?.desafio; if (!Dz) return null;
  const r = P.desafio(Dz), abrir = h('button', { class: 'bt', onclick: () => app.ir('metas', { modo: 'semanas' }) }, Dz.start ? 'Abrir as 52 semanas' : 'Conhecer o desafio');
  if (!Dz.start) return folha('Desafio das 52 semanas', h('p', null, `Guarde um valor que cresce toda semana. Com ${brl0(Dz.base)} de base, você junta ${brl(r.total)} em um ano.`), h('div', { class: 'linha' }, abrir));
  // Sugere marcar a semana quando houve depósito que cobre o valor dela. Nunca marca sozinho.
  const feitas = new Set(Dz.done), n = r.atual, val = n ? P.valorSemana(Dz.base, n, Dz.reverse) : 0, semAtual = M.semana(hoje());
  const naSemana = C.depositos(s).filter(d => M.semana(d.date) === semAtual).reduce((t, d) => t + d.value, 0);
  const sugere = n > 0 && !feitas.has(n) && val > 0 && naSemana >= val;
  return folha('Desafio das 52 semanas', h('p', null, `Você já guardou ${brl(r.guardado)} de ${brl(r.total)} · ${r.feitas} de 52 semanas.`),
    h('div', { class: 'medidor grande' }, h('i', { style: { width: r.guardado / r.total * 100 + '%' } })),
    sugere && h('p', { class: 'nota' }, `Você registrou ${brl(naSemana)} em depósitos esta semana, o suficiente para a ${n}ª semana (${brl(val)}). `,
      h('button', { class: 'bt txt', onclick: () => { Dz.done = [...new Set([...Dz.done, n])].sort((a, b) => a - b); app.salvar(); toast(`Semana ${n} marcada.`, false, { rotulo: 'Desfazer', fn: () => { Dz.done = Dz.done.filter(x => x !== n); app.salvar(); } }); } }, `Marcar a semana ${n}`)),
    h('div', { class: 'linha' }, abrir));
}

/* ---------- Conquistas ---------- */
function conquistas(app) {
  const s = app.state, g = s.goals, vale = valendo(s);
  return folha('Conquistas', h('p', { class: 'mudo' }, 'Só marcos que melhoram a sua vida financeira. Uma vez alcançada, a conquista fica guardada com a data.'),
    h('ul', { class: 'medalhas' }, M.MEDALHAS.map(([k, n, d]) => { const em = g.medals[k];
      return h('li', { class: em || vale.has(k) ? 'tem' : null }, h('span', { class: 'selo', 'aria-hidden': 'true' }), h('div', null, h('strong', null, n), h('small', { class: 'mudo' }, em ? `Conquistada em ${dia(em)}.` : vale.has(k) ? (s.demo ? 'Alcançada com os dados fictícios.' : 'Conquistada agora.') : d))); })));
}

/* ---------- Tela ---------- */
function tela(app, t) {
  if (app.session?.active) return [cab(t), folha(null, h('p', null, 'Os desafios e as conquistas ficam só nas suas finanças pessoais. Troque para Pessoal no alto da tela para ver.'))];
  atualiza(app);
  const d = D(app), ultimo = !d.ativo && C.resultadoRecente(app.state, hoje());
  return [cab(t), h('div', { class: 'pilha' },
    resumoDesafio(app, d, ultimo),
    d.ativo ? emAndamento(app, d.ativo) : [ultimo && resultado(app, ultimo), escolher(app)],
    verDetalhes('desafios', 'Ver as 52 semanas, as conquistas e os desafios anteriores',
      semanas52(app), conquistas(app), historico(app),
      h('p', { class: 'mudo peq' }, 'Sem ranking, sem pontos e sem prêmio: o objetivo é o dinheiro que fica com você. Se precisar usar a reserva numa emergência, use: é para isso que ela existe.')))];
}
/** Topo: o desafio atual e como ele está. Sem desafio, sem resultado e sem histórico, a tela fica só com a escolha. */
function resumoDesafio(app, d, ultimo) {
  if (d.ativo) { const a = d.ativo, p = C.progresso(app.state, a, hoje()); return resumoTela({ rotulo: 'Desafio atual', valor: C.MODELOS[a.modelo].nome, frase: `${C.fraseAgora(p).replace(/\.$/, '')}. Termina em ${dia(a.fim)}.` }); }
  if (ultimo) return resumoTela({ rotulo: 'Último desafio', valor: C.MODELOS[ultimo.modelo].nome, frase: `De ${dia(ultimo.ini)} a ${dia(ultimo.fim)}. Veja o resultado e escolha o próximo abaixo.` });
  if (!d.hist.length) return null;
  return resumoTela({ rotulo: 'Desafio atual', valor: 'Nenhum agora', frase: `${plural(d.hist.length, 'desafio feito', 'desafios feitos')} até aqui. Escolha o próximo abaixo.` });
}

export const TELAS = { [TELA]: ['Desafios e conquistas', tela] };

/* ---------- 52 semanas (a mesma ferramenta de Ferramentas, para abrir dentro de Reserva e metas) ---------- */
const hojeISO = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
/** O "Como funciona" das 52 semanas mora em planejar.js: carregado só no toque, para não mudar a ordem de carga. */
const comoSemanas = app => import('./planejar.js').then(m => m.comoFunciona(app, 'semanas')).catch(e => console.error(e));
export function configSemanas(app) {
  const Dz = app.state.tools.desafio;
  return janela('Configurar o desafio', h('div', { class: 'pilha' },
    campo('Data de início', h('input', { type: 'date', name: 'inicio', value: Dz.start || hojeISO(), required: true })),
    campo('Valor base', dinheiro('base', Dz.base), 'Semana 1 guarda esse valor; a semana 52 guarda 52 vezes ele.'),
    h('fieldset', null, h('legend', null, 'Ordem'), h('div', { class: 'opcoes' }, h('label', null, h('input', { type: 'radio', name: 'ordem', value: 'c', checked: !Dz.reverse }), 'Crescente: começa pelo menor valor'), h('label', null, h('input', { type: 'radio', name: 'ordem', value: 'd', checked: Dz.reverse }), 'Decrescente: começa pelo maior valor')))),
    { ok: 'Salvar', onOk: f => { const b = lerValor(f.get('base'), 'Valor base'); if (!b) throw new Error('Informe o valor base.'); if (!/^\d{4}-\d{2}-\d{2}$/.test(f.get('inicio'))) throw new Error('Informe a data de início.'); Dz.start = f.get('inicio'); Dz.base = b; Dz.reverse = f.get('ordem') === 'd'; app.salvar(); toast('Desafio configurado.'); } });
}
const marcaSemana = (app, n) => { const Dz = app.state.tools.desafio, tinha = Dz.done.includes(n); Dz.done = tinha ? Dz.done.filter(x => x !== n) : [...Dz.done, n].sort((a, b) => a - b); app.salvar(); };
/** A grade das 52 semanas e o aviso das semanas para trás. */
function gradeSemanas(app) {
  const Dz = app.state.tools.desafio, r = P.desafio(Dz), feitas = new Set(Dz.done);
  return [r.atrasadas > 0 && h('p', { class: 'nota aviso' }, `${plural(r.atrasadas, 'semana ficou', 'semanas ficaram')} para trás. Dá para guardar o valor delas agora ou seguir e compensar depois.`),
    folha('Toque na semana em que guardou', h('div', { class: 'grade52' }, Array.from({ length: 52 }, (_, i) => i + 1).map(n => h('button', { type: 'button', class: n === r.atual ? 'agora' : null, 'aria-pressed': String(feitas.has(n)), 'aria-label': `Semana ${n}, ${brl(P.valorSemana(Dz.base, n, Dz.reverse))}${feitas.has(n) ? ', guardado' : ''}`, onclick: () => marcaSemana(app, n) }, h('small', null, n), h('span', null, brl0(P.valorSemana(Dz.base, n, Dz.reverse)))))))];
}
/** A ferramenta inteira (título, resumo, grade e progresso). voltar: app => botão (ou nada). */
export function telaSemanas(app, { voltar } = {}) {
  const Dz = app.state.tools.desafio, r = P.desafio(Dz), feitas = new Set(Dz.done);
  const topo = [cab(termo('desafio-52', 'Desafio das 52 semanas'), voltar?.(app), h('button', { class: 'bt', onclick: () => comoSemanas(app) }, 'Como funciona'), h('button', { class: 'bt', onclick: () => configSemanas(app) }, Dz.start ? 'Configurar' : 'Começar'))];
  if (!Dz.start) return [...topo, folha(null, h('div', { class: 'vazio' }, h('p', null, `Com ${brl0(Dz.base)} de base, você junta ${brl(r.total)} em um ano.`), h('button', { class: 'bt pri', onclick: () => configSemanas(app) }, 'Começar o desafio')))];
  return [...topo, h('div', { class: 'pilha' },
    resumoTela({ rotulo: 'Guardado no desafio', valor: brl(r.guardado), frase: `De ${brl(r.total)}: ${r.feitas} de 52 semanas feitas${r.atual ? `, esta é a ${r.atual}ª` : ''}.${r.atual && !feitas.has(r.atual) ? ` A semana de agora pede ${brl(P.valorSemana(Dz.base, r.atual, Dz.reverse))}.` : ''}` }),
    gradeSemanas(app),
    verDetalhes('semanas', 'Ver o progresso do ano', folha(null, h('p', { class: 'frase' }, `Você já guardou ${brl(r.guardado)} de ${brl(r.total)}.`), h('div', { class: 'medidor grande' }, h('i', { style: { width: r.guardado / r.total * 100 + '%' } })),
      h('dl', { class: 'trio' }, [['Semanas feitas', `${r.feitas} de 52`], ['Falta guardar', brl(r.falta)], r.atual ? ['Semana atual', `${r.atual}ª`] : null].filter(Boolean).map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b)))))))];
}

/* ---------- Para a tela Reserva e metas: o desafio atual e as 52 semanas são tipos de meta ---------- */
/** O desafio atual (ou o resultado do último) e as 52 semanas como itens da lista única de metas, com o detalhe de sempre. */
export function itensDesafio(app) {
  if (app.session?.active) return [];
  atualiza(app);
  const s = app.state, d = D(app), out = [];
  if (d.ativo) { const a = d.ativo, p = C.progresso(s, a, hoje());
    out.push({ chave: 'desafio', tipo: 'desafio', nome: C.MODELOS[a.modelo].nome, chip: 'Desafio', data: a.fim, linha: `${C.fraseAgora(p).replace(/\.$/, '')}. Termina em ${dia(a.fim)}.`, detalhe: () => emAndamento(app, a) }); }
  else { const r = C.resultadoRecente(s, hoje()); if (r) out.push({ chave: 'desafio', tipo: 'desafio', nome: C.MODELOS[r.modelo].nome, chip: 'Desafio', data: r.fim, feito: true, linha: `Terminou em ${dia(r.fim)}. Veja o resultado.`, detalhe: () => resultado(app, r) }); }
  const Dz = s.tools?.desafio;
  if (Dz?.start) { const r = P.desafio(Dz), fim = somaDias(Dz.start, 364), n = r.atual, pede = n && !Dz.done.includes(n);
    out.push({ chave: 'semanas', tipo: 'semanas', nome: 'Desafio das 52 semanas', chip: 'Desafio', data: fim, feito: r.feitas >= 52, pct: r.total ? r.guardado / r.total * 100 : 0,
      linha: `Guardado ${brl(r.guardado)} de ${brl(r.total)} · ${r.feitas} de 52 semanas${pede ? `; a ${n}ª pede ${brl(P.valorSemana(Dz.base, n, Dz.reverse))}` : ''}.`,
      acao: pede && [`Marcar a semana ${n}`, () => { marcaSemana(app, n); toast(`Semana ${n} marcada.`, false, { rotulo: 'Desfazer', fn: () => marcaSemana(app, n) }); }],
      detalhe: () => [gradeSemanas(app), h('div', { class: 'linha' }, h('button', { class: 'bt', onclick: () => configSemanas(app) }, 'Configurar'), h('button', { class: 'bt txt', onclick: () => comoSemanas(app) }, 'Como funciona'))] });
  }
  return out;
}
/** "Nova meta > Desafio": um desafio curto (um por vez) ou o desafio das 52 semanas. */
export function escolherDesafio(app) {
  const s = app.state, d = D(app), Dz = s.tools?.desafio;
  if (app.session?.active) return janela('Novo desafio', h('p', null, 'Os desafios ficam só nas suas finanças pessoais. Troque para Pessoal no alto da tela para começar um.'), { ok: 'Entendi', cancelar: '' });
  const sug = d.ativo ? [] : C.sugestoes(s, { hoje: hoje(), grupoDe: P.grupoDe }).filter(x => x.modelo !== 'centro' || x.centro);
  const op = (v, nome, frase, des) => h('label', null, h('input', { type: 'radio', name: 'k', value: v, disabled: des || null }), h('span', null, h('strong', null, nome), h('br'), h('small', { class: 'mudo' }, frase)));
  return janela('Novo desafio', h('div', { class: 'pilha' },
    d.ativo ? h('p', { class: 'nota' }, `Você já está no desafio ${C.MODELOS[d.ativo.modelo].nome}. É um por vez: encerre esse para começar outro.`)
      : h('p', { class: 'mudo' }, 'Um desafio curto por vez, com começo e fim. Nada para marcar: a Gaveta acompanha pelos lançamentos e já deixa folgas para um deslize.'),
    h('fieldset', null, h('legend', null, 'Qual desafio'), h('div', { class: 'opcoes' },
      sug.map((x, i) => op(String(i), C.MODELOS[x.modelo].nome, C.MODELOS[x.modelo].frase, x.modelo === 'centro' && !x.pode)),
      op('52', 'Desafio das 52 semanas', Dz?.start ? 'Já começou: abre a configuração.' : 'Guarde um valor que cresce toda semana e chegue ao fim do ano com uma reserva.')))),
  { ok: 'Continuar', onOk: f => {
    const k = f.get('k'); if (k == null) throw new Error('Escolha um desafio.');
    setTimeout(() => k === '52' ? configSemanas(app) : comecar(app, sug[+k]), 0);
  } });
}
export const FERR = [[TELA, 'Desafios e conquistas', 'Um desafio curto por vez, como um mês sem delivery, medido pelos seus lançamentos, mais o desafio das 52 semanas e as suas conquistas.']];

/** Visão geral: uma linha só, enquanto houver desafio em andamento (ou um resultado para ver). */
export function avisos(app) {
  if (app.session?.active) return [];
  const s = app.state, d = s.desafios; if (!d) return [];
  const ir = () => app.ir(TELA), hj = hoje();
  if (d.ativo) {
    const a = d.ativo, p = C.progresso(s, a, hj), nome = C.MODELOS[a.modelo].nome;
    if (p.terminou) return [[p.completo ? `O desafio ${nome} terminou. Veja quanto você economizou.` : `O desafio ${nome} terminou. Importe o extrato até ${dia(a.fim)} para ver o resultado.`, 'Ver o resultado', ir, 60]];
    if (p.antes) return a.ini === somaDias(hj, 1) ? [[`Amanhã começa o seu desafio: ${nome}.`, 'Ver desafio', ir, 70]] : [];
    if (a.ini === hj) return [[`Hoje começa o seu desafio: ${nome}.`, 'Ver desafio', ir, 60]];
    return [[`${nome}: ${C.fraseAgora(p).replace(/^Dia/, 'dia')}.`, 'Ver desafio', ir, 70]];
  }
  const r = C.ofertaCofre(s);
  return r && C.resultadoRecente(s, hj) === r ? [[`Seu desafio terminou: ${brl0(r.economia)} deixaram de sair. Quer guardar num cofrinho?`, 'Ver o resultado', ir, 60]] : [];
}
export function blocoVisao() { return null; }
