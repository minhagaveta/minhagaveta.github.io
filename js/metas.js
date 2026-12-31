// Telas de: reserva de emergência, cofrinhos com prazo e metas de longo prazo em ações e FIIs.
import { h, brl, dec, pct, dia, mesNome, plural, toast, campo, janela, confirmar, vibra, resumoTela, verDetalhes } from './ui.js';
import { parseMoney } from './parsers.js';
import { reserveTarget } from './profile.js';
import { CLASSES } from './state.js';
import { termo } from './glossario.js';
import { avisoInvestimento } from './legal.js';
import * as M from './metas-calc.js';
import { diferencaGuardados, itensDespesas, guardarDespesa, escolherDespesa, TELAS as ANUAIS } from './anuais.js';
import { itensDesafio, escolherDesafio, telaSemanas, TELAS as DESAFIOS } from './desafios.js';
import { seletorModos, modoAtual, embutir } from './fusao.js';
import * as P from './projetos-calc.js';
import { lerDecimal } from './viagem-calc.js';

const cab = (t, ...a) => h('div', { class: 'cab' }, h('h1', null, t), a.some(Boolean) && h('div', { class: 'acoes' }, a.filter(Boolean)));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const reais = c => c ? (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
const dinheiro = (name, c, p = {}) => h('input', { name, inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', value: reais(c), ...p });
const lerValor = (v, rotulo) => { const s = String(v ?? '').trim(); if (!s) return 0; const n = parseMoney(s); if (n == null || n < 0) throw new Error(`${rotulo}: informe um valor como 1.250,00.`); return n; };
const trio = itens => h('dl', { class: 'trio' }, itens.filter(Boolean).map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b))));
const barra = (p, cls = '') => h('div', { class: 'medidor grande ' + cls, role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(p) }, h('i', { style: { width: Math.min(100, p) + '%' } }));
const EDUCATIVO = 'Conteúdo educativo, não é recomendação de investimento.';
/** "1 mês", "1,5 mês", "2,3 meses", "0 meses". */
export const mesesTxt = n => { const r = Math.round(n * 10) / 10; return `${dec(r)} ${r > 0 && r < 2 ? 'mês' : 'meses'}`; };
const faixaDe = s => reserveTarget(s.profile?.answers);
const hoje = () => M.hojeLocal();
/** Marcos só ficam gravados com dados reais: os fictícios do exemplo não dão medalha. */
const marca = s => s.demo ? [] : M.registraMarcos(s, faixaDe(s));

/** Frase com o ritmo: quanto guardar por mês e por dia até a data. */
function textoRitmo(rt, data, falta) {
  if (!falta) return null;
  if (!rt) return h('p', { class: 'mudo' }, 'Escolha uma data para o app calcular quanto guardar por mês e por dia.');
  if (rt.vencida) return h('p', { class: 'nota aviso' }, `A data de ${dia(data)} já passou. Escolha uma nova data para recalcular o ritmo.`);
  if (rt.dias < 45) return h('p', null, `Para chegar até ${dia(data)}, guarde cerca de `, h('strong', null, `${brl(rt.porDia)} por dia`), ` (faltam ${plural(rt.dias, 'dia', 'dias')}).`);
  return h('p', null, `Para chegar até ${dia(data)}, guarde `, h('strong', null, `${brl(rt.porMes)} por mês`), ', ou cerca de ', h('strong', null, `${brl(rt.porDia)} por dia`), '.');
}

/* ---------- Depósitos (reserva e cofrinhos) ---------- */
const listaDe = (g, alvo) => alvo === 'reserva' ? g.reserve : g.list.find(m => m.id === alvo);
const nomeDe = (g, alvo) => alvo === 'reserva' ? 'a reserva de emergência' : listaDe(g, alvo)?.name || 'a meta';
const MEDALHA = Object.fromEntries(M.MEDALHAS.map(([k, n]) => [k, n]));
function tiraDeposito(app, depId) {
  const g = app.state.goals;
  for (const x of [g.reserve, ...g.list]) { const i = x.deposits.findIndex(d => d.id === depId); if (i >= 0) return x.deposits.splice(i, 1)[0]; }
  return null;
}
/** Grava um depósito (ou retirada, valor negativo) e oferece Desfazer. */
function registra(app, alvo, value, date) {
  const s = app.state, g = s.goals, x = listaDe(g, alvo); if (!x) return;
  const d = { id: crypto.randomUUID(), date, value };
  x.deposits.push(d); x.deposits.sort((a, b) => a.date.localeCompare(b.date)); if (x.deposits.length > M.MAX_DEP) x.deposits.shift();
  x.upd = hoje();
  const novos = marca(s);
  app.salvar(); vibra();
  const msg = (value > 0 ? `${brl(value)} guardados em ${nomeDe(g, alvo)}.` : `Retirada de ${brl(-value)} de ${nomeDe(g, alvo)} registrada.`) + (novos.length ? ` Nova conquista: ${novos.map(k => MEDALHA[k]).join(', ')}.` : '');
  toast(msg, false, { rotulo: 'Desfazer', fn: () => {
    tiraDeposito(app, d.id); const vale = M.marcos(s, faixaDe(s));
    for (const k of novos) if (!vale.has(k)) delete g.medals[k];
    app.salvar(); toast('Desfeito.');
  } });
}
function guardar(app, alvo, retirar = false) {
  const g = app.state.goals, x = listaDe(g, alvo); if (!x) return;
  const tem = M.saldo(x.deposits), nome = nomeDe(g, alvo);
  const titulo = retirar ? (alvo === 'reserva' ? 'Usar a reserva' : `Retirar de ${nome}`) : `Guardar em ${nome}`;
  return janela(titulo, h('div', { class: 'pilha' },
    retirar && alvo === 'reserva' && h('p', { class: 'mudo' }, 'É para isso que a reserva existe. Registre quanto saiu para o app recalcular quanto falta.'),
    h('div', { class: 'grade' }, campo(retirar ? 'Valor que saiu' : 'Valor guardado', dinheiro('v', 0, { required: true, autofocus: true })), campo('Data', h('input', { type: 'date', name: 'd', value: hoje(), max: hoje(), required: true }))),
    retirar && h('p', { class: 'mudo peq' }, `Saldo registrado: ${brl(tem)}.`)),
  { ok: retirar ? 'Registrar retirada' : 'Guardar', onOk: f => {
    const v = lerValor(f.get('v'), 'Valor'), d = f.get('d');
    if (!v) throw new Error('Informe o valor.'); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error('Informe a data.');
    if (retirar && v > tem) throw new Error(`O saldo registrado é de ${brl(tem)}.`);
    registra(app, alvo, retirar ? -v : v, d);
  } });
}
function historico(app, deps) {
  if (!deps.length) return null;
  return h('details', null, h('summary', null, `Depósitos e retiradas (${deps.length})`),
    h('ul', { class: 'pilha j hist' }, [...deps].reverse().slice(0, 30).map(d => h('li', { class: 'linha' }, h('span', null, dia(d.date)), h('span', { class: 'num ' + (d.value > 0 ? 'pos' : '') }, (d.value > 0 ? '+' : '−') + brl(Math.abs(d.value))),
      h('button', { class: 'bt txt empurra', 'aria-label': `Desfazer ${brl(Math.abs(d.value))} de ${dia(d.date)}`, onclick: () => { const x = tiraDeposito(app, d.id); app.salvar(); if (x) toast('Registro removido.', false, { rotulo: 'Desfazer', fn: () => { deps.push(x); deps.sort((a, b) => a.date.localeCompare(b.date)); app.salvar(); } }); } }, 'Desfazer')))));
}

/* ---------- Reserva de emergência ---------- */
function ajustarReserva(app) {
  const s = app.state, r = s.goals.reserve, R = M.reserva(s, faixaDe(s)), [m1, m2] = R.faixa, marcados = new Set(R.centros);
  return janela('Ajustar a reserva', h('div', { class: 'pilha' },
    campo('Quantos meses de gastos essenciais guardar', h('select', { name: 'meses', value: String(R.meses) }, Array.from({ length: 10 }, (_, i) => i + 3).map(n => h('option', { value: n }, `${n} meses${n === m1 ? ' (mínimo sugerido)' : n === m2 ? ' (máximo sugerido)' : ''}`))), `Faixa sugerida para você: de ${m1} a ${m2} meses.`),
    h('fieldset', null, h('legend', null, 'Quais gastos são essenciais'), h('p', { class: 'mudo peq' }, 'Marque o que você teria de pagar mesmo numa emergência, como perder a renda.'),
      h('div', { class: 'opcoes duas-col' }, s.centers.map(c => h('label', null, h('input', { type: 'checkbox', name: 'c', value: c.id, checked: marcados.has(c.id) }), c.name)))),
    campo('Ou digite o gasto essencial por mês', dinheiro('manual', r.manual), R.calc.valor ? `Pelo extrato, o essencial fica em ${brl(R.calc.valor)} por mês. Deixe em branco para usar esse valor.` : 'Sem extrato importado, digite quanto você gasta por mês com o essencial.'),
    h('fieldset', null, h('legend', null, 'De onde vem o valor que você já tem'),
      h('div', { class: 'opcoes' },
        h('label', null, h('input', { type: 'radio', name: 'fonte', value: 'investimentos', checked: R.fonte === 'investimentos' }), h('span', null, h('strong', null, 'Investimentos com liquidez imediata'), h('br'), h('small', { class: 'mudo' }, `Os marcados assim na Carteira: hoje ${brl(R.investimentos)}.`))),
        h('label', null, h('input', { type: 'radio', name: 'fonte', value: 'cofrinho', checked: R.fonte === 'cofrinho' }), h('span', null, h('strong', null, 'Cofrinho da reserva'), h('br'), h('small', { class: 'mudo' }, `O que você registra aqui com o botão Guardar: hoje ${brl(R.cofrinho)}.`))),
        h('label', null, h('input', { type: 'radio', name: 'fonte', value: 'ambos', checked: R.fonte === 'ambos' }), h('span', null, h('strong', null, 'Os dois somados'), h('br'), h('small', { class: 'mudo' }, 'Só se o cofrinho estiver num lugar que não aparece na Carteira, para não contar duas vezes.'))))),
    campo('Até quando quer completar (opcional)', h('input', { type: 'date', name: 'due', value: r.due, min: hoje() }), 'Com uma data, o app calcula quanto guardar por mês e por dia.')),
  { ok: 'Salvar', onOk: f => {
    const n = +f.get('meses'); if (!(n >= 3 && n <= 12)) throw new Error('Escolha de 3 a 12 meses.');
    r.months = n; r.centers = f.getAll('c').filter(c => s.centers.some(x => x.id === c)); r.manual = lerValor(f.get('manual'), 'Gasto essencial');
    r.source = M.FONTES.includes(f.get('fonte')) ? f.get('fonte') : ''; r.due = /^\d{4}-\d{2}-\d{2}$/.test(f.get('due')) ? f.get('due') : ''; r.upd = hoje();
    app.salvar(); toast('Reserva ajustada.');
  } });
}
/** Um quadrinho por mês da meta, preenchido conforme os meses cobertos. */
const blocos = (cobertos, meses) => h('div', { class: 'meses-cobertos', role: 'img', 'aria-label': `${mesesTxt(cobertos)} cobertos de ${meses}` }, Array.from({ length: meses }, (_, k) => h('span', null, h('i', { style: { width: Math.max(0, Math.min(1, cobertos - k)) * 100 + '%' } }))));

function secaoReserva(app) {
  const s = app.state, R = M.reserva(s, faixaDe(s)), [m1, m2] = R.faixa, nomes = Object.fromEntries(s.centers.map(c => [c.id, c.name])), temPerfil = Number.isInteger(s.profile?.answers?.renda);
  const titulo = h('h2', null, termo('reserva-emergencia', 'Reserva de emergência'));
  const oQue = h('p', { class: 'mudo' }, 'É o dinheiro guardado para imprevistos, como perder o emprego, um problema de saúde ou o carro quebrar. Com ela, você não precisa fazer dívida cara quando algo dá errado.');
  if (!R.essencial) return h('section', { class: 'folha pilha', id: 'reserva' }, titulo, h('p', { class: 'frase' }, 'Comece pela reserva de emergência.'), oQue,
    h('p', null, s.tx.length ? 'Os centros marcados como essenciais não têm gastos nos últimos meses. Escolha outros centros ou digite o gasto essencial por mês.' : 'Para calcular a meta, o app precisa saber quanto você gasta por mês com o essencial. Importe o extrato ou digite o valor.'),
    h('div', { class: 'linha' }, h('button', { class: 'bt pri', onclick: () => ajustarReserva(app) }, 'Informar gasto essencial'), !s.tx.length && h('button', { class: 'bt', onclick: () => app.ir('importar') }, 'Importar extrato')), explicacoes(app, R, temPerfil));
  const cofre = R.fonte !== 'investimentos';
  return h('section', { class: 'folha pilha', id: 'reserva' }, titulo,
    h('p', { class: 'mudo' }, `A meta é de ${R.meses} meses. Cada quadrinho é um mês.`), blocos(R.cobertos, R.meses),
    trio([['Meta da reserva', brl(R.alvo)], ['Você já tem', brl(R.tem)], R.completa ? ['Acima da meta', brl(R.tem - R.alvo)] : ['Falta', brl(R.falta)]]),
    textoRitmo(R.ritmo, s.goals.reserve.due, R.falta),
    !cofre && h('p', { class: 'nota' }, 'O valor vem dos investimentos com ', termo('liquidez', 'liquidez imediata'), ' da Carteira. Para aumentar a reserva, aplique nesse tipo de investimento e atualize o valor na Carteira.'),
    cofre && R.fonte === 'cofrinho' && R.investimentos > 0 && h('p', { class: 'mudo peq' }, `Você tem ${brl(R.investimentos)} em investimentos com liquidez imediata que não entram nesta conta, porque a fonte escolhida é o cofrinho.`),
    h('div', { class: 'linha' },
      cofre ? [h('button', { class: 'bt pri', onclick: () => guardar(app, 'reserva') }, 'Guardar'), R.cofrinho > 0 && h('button', { class: 'bt', onclick: () => guardar(app, 'reserva', true) }, 'Usar a reserva')]
        : [h('button', { class: 'bt pri', onclick: () => app.ir('carteira') }, 'Abrir carteira'), h('button', { class: 'bt', onclick: () => { s.goals.reserve.source = 'cofrinho'; s.goals.reserve.upd = hoje(); app.salvar(); toast('Agora a reserva usa o cofrinho.'); } }, 'Prefiro registrar no cofrinho')],
      h('button', { class: 'bt', onclick: () => ajustarReserva(app) }, 'Ajustar a reserva')),
    h('details', null, h('summary', null, 'Como a meta foi calculada'), h('div', { class: 'pilha j' },
      R.origem === 'manual' ? h('p', null, `Gasto essencial digitado por você: ${brl(R.essencial)} por mês.`) : h('p', null, `Gasto essencial típico: ${brl(R.essencial)} por mês. É a mediana (o valor do meio) dos meses de ${mesNome(R.calc.de).toLowerCase()} a ${mesNome(R.calc.ate).toLowerCase()}, somando só os centros essenciais: ${R.centros.map(c => nomes[c]).join(', ') || 'nenhum'}.`),
      h('p', null, `${brl(R.essencial)} vezes ${R.meses} meses dá ${brl(R.alvo)}.`),
      h('p', null, `Fonte do que você já tem: ${{ investimentos: 'investimentos com liquidez imediata', cofrinho: 'cofrinho da reserva', ambos: 'investimentos com liquidez imediata mais o cofrinho' }[R.fonte]}.`))),
    explicacoes(app, R, temPerfil), cofre && historico(app, s.goals.reserve.deposits));
}
function explicacoes(app, R, temPerfil) {
  const [m1, m2] = R.faixa;
  return [h('details', null, h('summary', null, 'Quantos meses guardar?'), h('div', { class: 'pilha j' },
      h('p', null, 'Quem tem carteira assinada (CLT) conta com aviso prévio, FGTS e seguro-desemprego se perder o emprego. Por isso a faixa mais citada é de 3 a 6 meses de gastos essenciais.'),
      h('p', null, 'Quem é autônomo, MEI, profissional liberal ou tem renda que varia muito não tem essas proteções, e a renda pode cair de um mês para o outro. Por isso a faixa sobe para 6 a 12 meses.'),
      temPerfil ? h('p', null, `Pela sua resposta sobre a renda no perfil do investidor, a faixa sugerida é de ${m1} a ${m2} meses. Comece pelo mínimo e suba depois, se quiser.`)
        : h('p', { class: 'linha' }, h('span', null, 'Responda o perfil do investidor para o app sugerir a faixa da sua renda.'), h('button', { class: 'bt txt', onclick: () => app.ir('perfil') }, 'Responder')))),
    h('details', null, h('summary', null, 'Onde costuma ficar a reserva'), h('div', { class: 'pilha j' },
      h('p', null, 'A reserva precisa estar disponível no mesmo dia em que você precisar e não pode perder valor de repente. Por isso costuma ficar em aplicações de baixo risco com ', termo('liquidez', 'liquidez diária'), ' (resgate no mesmo dia), de preferência separada da conta do dia a dia, para não virar gasto sem querer.'),
      h('p', null, 'Ações, fundos imobiliários e outros ativos que oscilam não servem para a reserva: numa emergência, você pode ter de vender justamente quando o preço caiu.'),
      avisoInvestimento()))];
}

/* ---------- Projetos de vida (modelos que preenchem um cofrinho) ---------- */
const faixaTxt = f => !f ? '' : f[1] == null ? `a partir de ${brl(f[0])}` : !f[0] && !f[1] ? 'sem referência' : f[0] === f[1] ? `cerca de ${brl(f[0])}` : `de ${brl(f[0])} a ${brl(f[1])}`;
const refTxt = iso => iso ? `Referência de ${mesNome(iso.slice(0, 7)).toLowerCase()}, ajuste ao seu caso.` : '';
const filhos = (...k) => k.flat(Infinity).filter(x => x != null && x !== false);
const itensAbertos = new Set(); // listas de itens dos projetos abertas nesta visita (continuam abertas depois de salvar)
const abertos = new Map(); // itens da lista única de metas abertos ou fechados nesta visita (chave -> true/false)
const MOEDAS_PJ = [['USD', 'Dólar americano'], ['EUR', 'Euro'], ['GBP', 'Libra esterlina'], ['CAD', 'Dólar canadense'], ['AUD', 'Dólar australiano'], ['NZD', 'Dólar neozelandês']];
/** Recalcula o alvo pela soma dos itens únicos, a menos que a pessoa tenha digitado outro. */
const recalc = m => { if (!m.alvoManual) m.target = M.alvoItens(m.itens); m.upd = hoje(); };
/** Lê os parâmetros do modelo do formulário. */
function lerPar(modelo, f) {
  const par = {};
  for (const [k, rot, , tipo] of P.MODELOS[modelo].par) {
    const v = String(f.get('par-' + k) ?? '').trim();
    if (tipo === 'dinheiro') par[k] = lerValor(v, rot);
    else if (tipo === 'moeda') par[k] = MOEDAS_PJ.some(([c]) => c === v) ? v : '';
    else if (tipo === 'cotacao') { const n = v ? lerDecimal(v) : 0; if (n == null || n < 0) throw new Error(`${rot}: use um número como 5,43.`); par[k] = n; }
    else { const n = v ? Number(v) : 0; if (!Number.isInteger(n) || n < 0 || n > 100000) throw new Error(`${rot}: use um número inteiro.`); par[k] = n; }
  }
  return par;
}
function campoPar(modelo, [k, rot, pad, tipo]) {
  const nome = 'par-' + k;
  if (tipo === 'moeda') return campo(rot, h('select', { name: nome, value: pad }, MOEDAS_PJ.map(([c, n]) => h('option', { value: c }, `${n} (${c})`))));
  if (tipo === 'cotacao') return campo(rot, h('input', { name: nome, inputmode: 'decimal', autocomplete: 'off', placeholder: 'Ex.: 5,43' }), 'Opcional. Serve para o visto e para mostrar o total na moeda do destino. Confira a cotação do dia.');
  if (tipo === 'dinheiro') return campo(rot, dinheiro(nome, pad));
  return campo(rot, h('input', { name: nome, type: 'number', inputmode: 'numeric', min: 0, max: 100000, step: 1, value: pad }));
}
/** Escolher um modelo e ver os itens antes de criar. */
function usarModelo(app, inicial = '') {
  const g = app.state.goals, chips = h('div', { class: 'linha pj-chips', role: 'group', 'aria-label': 'Modelos' }), corpo = h('div', { class: 'pilha' }), previa = h('div', { class: 'pilha j pj-previa', 'aria-live': 'polite' });
  let sel = '';
  const lerForm = () => { const f = new FormData(corpo.closest('form')); return { nivel: f.get('nivel') || 'medio', due: /^\d{4}-\d{2}-\d{2}$/.test(f.get('due')) ? f.get('due') : '', par: lerPar(sel, f), opcionais: f.getAll('opc') }; };
  const atualiza = () => {
    if (!sel) return previa.replaceChildren();
    let o; try { o = lerForm(); } catch (e) { return previa.replaceChildren(h('p', { class: 'nota erro' }, e.message)); }
    const lig = new Set(o.opcionais), its = P.itensDoModelo(sel, o.nivel, { ...o.par, pessoas: P.MODELOS[sel].pessoas || 0 }, o.due).filter(i => !i.opc || lig.has(i.k));
    const un = its.filter(i => i.tipo !== 'mensal'), ms = its.filter(i => i.tipo === 'mensal'), total = un.reduce((a, i) => a + i.prev, 0), mensal = ms.reduce((a, i) => a + i.prev, 0), rt = M.ritmo(total, hoje(), o.due);
    const lista = l => h('ul', { class: 'pj-itens' }, l.map(i => h('li', null, h('span', null, i.nome, h('small', { class: 'mudo' }, ' · ' + faixaTxt(i.faixa))), h('strong', { class: 'num' }, brl(i.prev)))));
    const cot = o.par.cotacao > 0 && o.par.moeda ? h('p', { class: 'mudo peq' }, `Na moeda do destino: cerca de ${dec(total / 100 / o.par.cotacao, 0)} ${o.par.moeda}, com a cotação de ${dec(o.par.cotacao, 4)}.`) : null;
    previa.replaceChildren(...filhos(h('h3', null, 'Itens previstos'), un.length ? lista(un) : null, h('p', null, 'Total: ', h('strong', null, brl(total)), '.'), cot,
      rt && !rt.vencida && total > 0 ? h('p', null, 'Guarde ', h('strong', null, `${brl(rt.porMes)} por mês`), ` até ${mesNome(o.due.slice(0, 7)).toLowerCase()}.`) : !o.due ? h('p', { class: 'mudo peq' }, 'Escolha a data para ver quanto guardar por mês.') : rt?.vencida ? h('p', { class: 'nota aviso' }, 'A data já passou ou é hoje. Escolha uma data futura.') : null,
      o.due && M.dias(hoje(), o.due) > 3653 ? h('p', { class: 'nota aviso' }, 'A data está a mais de 10 anos. Os preços de hoje vão mudar até lá: revise os valores de tempos em tempos.') : null,
      ms.length ? [h('h3', null, 'Gastos que passam a vir todo mês'), lista(ms), h('p', null, `Depois da data, seu mês fica cerca de `, h('strong', null, `${brl(mensal)} mais caro`), P.MODELOS[sel].mensalMeses ? ` (conta para os primeiros ${P.MODELOS[sel].mensalMeses} meses).` : '.')] : null,
      h('p', { class: 'mudo peq' }, refTxt(P.MODELOS[sel].ref), ' Os valores são estimativas de fontes publicadas, não preços garantidos. Dá para editar, apagar e acrescentar itens depois.')));
  };
  const escolhe = k => {
    sel = k; for (const b of chips.children) b.setAttribute('aria-pressed', String(b.dataset.k === k));
    const Mo = P.MODELOS[k], opc = P.itensDoModelo(k).filter(i => i.opc), dataMin = M.hojeLocal();
    corpo.replaceChildren(...filhos(
      h('p', { class: 'mudo' }, Mo.resumo),
      campo('Nome', h('input', { name: 'n', required: true, maxlength: 60, value: Mo.titulo })),
      h('div', { class: 'grade' }, campo(Mo.data, h('input', { type: 'date', name: 'due', required: true, min: dataMin })),
        !Mo.semNivel && campo('Nível', h('select', { name: 'nivel', value: 'medio' }, ['eco', 'medio', 'alto'].map(n => h('option', { value: n }, P.nomeNivel(k, n))))),
        Mo.par.map(p => campoPar(k, p))),
      opc.length > 0 && h('fieldset', null, h('legend', null, 'Incluir também (opcional)'), h('div', { class: 'opcoes' }, opc.map(i => h('label', null, h('input', { type: 'checkbox', name: 'opc', value: i.k }), h('span', null, i.nome, i.nota && h('small', { class: 'mudo' }, ' ' + i.nota)))))),
      Mo.aviso && h('p', { class: 'mudo peq' }, Mo.aviso), k === 'bebe' && h('p', { class: 'mudo peq' }, 'O app só pede a data prevista. Nos avisos do celular com o modo discreto ligado, o nome do projeto não aparece.'),
      previa));
    atualiza();
  };
  for (const [k, Mo] of Object.entries(P.MODELOS)) chips.append(h('button', { type: 'button', class: 'chip-filtro', 'data-k': k, 'aria-pressed': 'false', onclick: () => escolhe(k) }, Mo.nome));
  chips.append(h('button', { type: 'button', class: 'chip-filtro', onclick: e => { e.target.closest('dialog')?.close(); app.ir('viagem'); } }, 'Viagem ↗'));
  corpo.addEventListener('input', atualiza); corpo.addEventListener('change', atualiza);
  if (inicial) setTimeout(() => escolhe(inicial), 0);
  return janela('Usar um modelo', h('div', { class: 'pilha' }, h('p', { class: 'mudo' }, 'Escolha o projeto. Viagem abre a tela de Viagens, que já faz esse planejamento.'), chips, corpo),
    { ok: 'Criar meta', onOk: f => {
      if (!sel) throw new Error('Escolha um modelo.');
      if (g.list.length >= M.MAX_METAS) throw new Error(`O limite é de ${M.MAX_METAS} metas.`);
      const o = lerForm(); if (!o.due) throw new Error('Informe a data.'); if (o.due <= hoje()) throw new Error('Escolha uma data futura.');
      const nova = P.monta({ modelo: sel, ...o, nome: f.get('n'), hoje: hoje() });
      g.list.push(nova); abertos.set('meta-' + nova.id, true); app.salvar(); toast(`Meta ${nova.name} criada com ${plural(nova.itens.length, 'item', 'itens')}.`);
    } });
}
/** Despesas recentes para ligar a um item (opcional), as de valor mais parecido primeiro. */
const candidatos = (s, alvo) => (s.tx || []).filter(t => t.amount < 0 && !String(t.cat).startsWith('_') && t.date >= M.hojeLocal(new Date(Date.now() - 120 * 864e5))).sort((a, b) => Math.abs(-a.amount - alvo) - Math.abs(-b.amount - alvo) || b.date.localeCompare(a.date)).slice(0, 15);
function pagarItem(app, m, it) {
  const c = candidatos(app.state, it.prev - it.pago || it.prev);
  return janela(`Paguei: ${it.nome}`, h('div', { class: 'pilha' },
    campo('Quanto pagou no total', dinheiro('v', it.pago || it.prev, { required: true, autofocus: true }), it.prev ? `Previsto: ${brl(it.prev)}.` : null),
    h('label', { class: 'marca-linha' }, h('input', { type: 'checkbox', name: 'feito', checked: true }), h('span', null, 'Item resolvido (não falta pagar nada dele)')),
    c.length > 0 && campo('Ligar a um lançamento do extrato (opcional)', h('select', { name: 'tx' }, h('option', { value: '' }, 'Não ligar'), c.map(t => h('option', { value: t.id }, `${dia(t.date)} · ${t.desc} · ${brl(-t.amount)}`))), 'Só para lembrar de onde saiu o dinheiro. O app não lança nada sozinho.')),
  { ok: 'Salvar', onOk: f => {
    const v = lerValor(f.get('v'), 'Valor'), tx = f.get('tx');
    Object.assign(it, { pago: v, feito: f.get('feito') === 'on' }); if (tx && !it.tx.includes(tx)) it.tx = [...it.tx, tx].slice(-20);
    recalc(m); app.salvar(); toast(v > it.prev && it.prev ? `${it.nome}: pago ${brl(v)}, ${brl(v - it.prev)} acima do previsto.` : `${it.nome}: pago ${brl(v)}.`);
  } });
}
function editarItem(app, m, it) {
  return janela(it ? 'Editar item' : 'Acrescentar item', h('div', { class: 'pilha' },
    campo('Nome', h('input', { name: 'n', required: true, maxlength: 60, value: it?.nome || '' })),
    h('div', { class: 'grade' }, campo('Previsto', dinheiro('prev', it?.prev)), campo('Tipo', h('select', { name: 'tipo', value: it?.tipo || 'unico' }, h('option', { value: 'unico' }, 'Uma vez (entra no alvo)'), h('option', { value: 'mensal' }, 'Todo mês, depois da data'))))),
  { ok: it ? 'Salvar' : 'Acrescentar', onOk: f => {
    const nome = String(f.get('n') || '').trim().slice(0, 60), prev = lerValor(f.get('prev'), 'Previsto'), tipo = f.get('tipo') === 'mensal' ? 'mensal' : 'unico';
    if (!nome) throw new Error('Dê um nome ao item.');
    if (it) Object.assign(it, { nome, prev, tipo }); else { if (m.itens.length >= M.MAX_ITENS) throw new Error(`O limite é de ${M.MAX_ITENS} itens.`); m.itens.push({ id: crypto.randomUUID(), nome, tipo, prev, pago: 0, feito: false, tx: [] }); }
    recalc(m); app.salvar(); toast(it ? 'Item atualizado.' : 'Item acrescentado.');
  } });
}
function linhaItem(app, m, it) {
  const ref = P.referenciaDoItem(m, it), mensal = it.tipo === 'mensal', exc = !mensal && it.pago > it.prev ? it.pago - it.prev : 0;
  return h('li', { class: 'pj-item' + (it.feito ? ' feito' : '') },
    h('div', { class: 'pj-nome' }, h('strong', null, it.nome), mensal && h('span', { class: 'chip' }, 'por mês'), it.feito && h('span', { class: 'chip paga' }, 'Pago'),
      ref && h('small', { class: 'mudo' }, 'Faixa: ' + faixaTxt(ref.faixa) + (ref.nota ? '. ' + ref.nota : ''))),
    h('div', { class: 'pj-valores num' }, h('span', null, `Previsto ${brl(it.prev)}`), !mensal && it.pago > 0 && h('span', { class: exc ? 'pj-exc' : 'pos' }, `Pago ${brl(it.pago)}${exc ? ` (${brl(exc)} acima)` : ''}`)),
    h('div', { class: 'linha' }, !mensal && h('button', { class: 'bt', 'aria-label': `Paguei ${it.nome}`, onclick: () => pagarItem(app, m, it) }, 'Paguei'),
      h('button', { class: 'bt txt', 'aria-label': `Editar item ${it.nome}`, onclick: () => editarItem(app, m, it) }, 'Editar'),
      h('button', { class: 'bt txt perigo', 'aria-label': `Apagar item ${it.nome}`, onclick: () => { const i = m.itens.indexOf(it); if (i < 0) return; m.itens.splice(i, 1); recalc(m); app.salvar();
        toast(`${it.nome} apagado. Os depósitos continuam.`, false, { rotulo: 'Desfazer', fn: () => { m.itens.splice(Math.min(i, m.itens.length), 0, it); recalc(m); app.salvar(); } }); } }, 'Apagar')));
}
/** Painel do projeto: previsto x pago, o que falta, o ritmo cabe no mês? e quanto o mês fica mais caro depois. */
function blocoProjeto(app, m, st) {
  const s = app.state, t = P.totais(m), c = P.custoMensalDepois(m), Mo = P.MODELOS[m.modelo], un = m.itens.filter(i => i.tipo !== 'mensal'), ms = m.itens.filter(i => i.tipo === 'mensal');
  const porMes = st.ritmo && !st.ritmo.vencida ? st.ritmo.porMes : 0, cab_ = porMes ? P.cabeNoMes(s, porMes, hoje()) : null;
  const rendas = [h('input', { inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', 'aria-label': 'Renda da pessoa 1' }), h('input', { inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', 'aria-label': 'Renda da pessoa 2' })], partesOut = h('p', { 'aria-live': 'polite' });
  const mostraPartes = () => { const r = rendas.map(x => { try { return lerValor(x.value, 'Renda'); } catch { return 0; } }), igual = !r[0] && !r[1], p = P.partes(t.mensal, igual ? [] : r);
    partesOut.replaceChildren(igual ? `Meio a meio: ${brl(p[0])} para cada um por mês.` : `Pela renda: ${brl(p[0])} para a pessoa 1 e ${brl(p[1])} para a pessoa 2 por mês.`); };
  for (const x of rendas) x.addEventListener('input', mostraPartes);
  if (m.modelo === 'juntos') mostraPartes();
  return h('div', { class: 'pilha j pj-painel' },
    trio([['Previsto', brl(t.previsto)], ['Pago', brl(t.pago)], ['Falta pagar', brl(t.faltaPagar)], t.excesso > 0 && ['Passou do previsto', brl(t.excesso)]]),
    m.alvoManual && h('p', { class: 'mudo peq linha' }, h('span', null, `Alvo digitado por você (${brl(m.target)}). A soma dos itens é ${brl(M.alvoItens(m.itens))}.`), h('button', { class: 'bt txt', onclick: () => { m.alvoManual = false; recalc(m); app.salvar(); toast('O alvo voltou a ser a soma dos itens.'); } }, 'Usar a soma dos itens')),
    cab_ && (cab_.sem ? h('p', { class: 'mudo peq' }, `Sem receita no extrato, o app não tem como dizer se ${brl(porMes)} por mês cabem no seu mês.`)
      : h('p', { class: cab_.cabe ? 'mudo peq' : 'nota aviso' }, cab_.livre > 0 ? `Guardar ${brl(porMes)} por mês usa ${pct(cab_.pct)} do que costuma sobrar depois dos gastos essenciais (receita típica de ${brl(cab_.receita)} menos ${brl(cab_.essencial)} de essenciais).` : `Pelo extrato, os gastos essenciais (${brl(cab_.essencial)}) já usam toda a receita típica (${brl(cab_.receita)}).`,
        cab_.cabe ? '' : ' Pode ficar apertado: dá para mudar a data, o nível ou os itens.')),
    c.porMes > 0 && h('div', { class: 'pj-depois pilha j' }, h('p', null, `Depois de ${dia(c.de)}, seu mês fica `, h('strong', null, `${brl(c.porMes)} mais caro`), c.ate ? `, até ${dia(c.ate)} (os primeiros ${c.meses} meses).` : '.'),
      m.modelo === 'juntos' && h('div', { class: 'pilha j' }, h('p', { class: 'mudo peq' }, 'Parte de cada um nas contas do mês: deixe em branco para meio a meio, ou digite a renda de cada um para dividir na proporção.'), h('div', { class: 'grade' }, campo('Renda da pessoa 1', rendas[0]), campo('Renda da pessoa 2', rendas[1])), partesOut),
      h('div', null, h('button', { class: 'bt', onclick: () => { app.ir('plano'); toast(`Some ${brl(c.porMes)} aos gastos do mês no plano a partir de ${dia(c.de)}.`); } }, 'Levar ao planejamento'))),
    m.modelo === 'carro' && h('p', { class: 'mudo peq linha' }, h('span', null, 'Combustível, seguro e manutenção depois da compra: o Diário do carro calcula o custo por ano.'), h('button', { class: 'bt txt', onclick: () => app.ir('carro') }, 'Abrir o Diário do carro')),
    h('details', { class: 'pj-detalhes', open: itensAbertos.has(m.id), ontoggle: e => e.target.open ? itensAbertos.add(m.id) : itensAbertos.delete(m.id) }, h('summary', null, `Itens do projeto (${t.feitos} de ${t.unicos} pagos${ms.length ? `, ${plural(ms.length, 'gasto mensal', 'gastos mensais')}` : ''})`),
      h('div', { class: 'pilha j' },
        un.length > 0 && h('ul', { class: 'pj-lista' }, un.map(i => linhaItem(app, m, i))),
        ms.length > 0 && [h('h4', null, 'Todo mês, depois da data'), h('ul', { class: 'pj-lista' }, ms.map(i => linhaItem(app, m, i)))],
        h('div', null, m.itens.length < M.MAX_ITENS && h('button', { class: 'bt txt', onclick: () => editarItem(app, m) }, 'Acrescentar item')),
        h('p', { class: 'mudo peq' }, refTxt(m.ref), ' São estimativas, não preços garantidos. O app não corrige pela inflação.'),
        Mo.fontes?.length > 0 && h('p', { class: 'mudo peq' }, 'Fontes: ', Mo.fontes.map((f, i) => [i ? '; ' : '', h('a', { href: f.link, target: '_blank', rel: 'noopener noreferrer' }, f.nome), ` (${dia(f.data)})`]), '.'))));
}

/* ---------- Cofrinhos com prazo ---------- */
function editarMeta(app, m) {
  const g = app.state.goals;
  return janela(m ? 'Editar meta' : 'Nova meta', h('div', { class: 'pilha' },
    campo('Nome', h('input', { name: 'n', required: true, maxlength: 60, value: m?.name || '', placeholder: 'Ex.: Viagem de férias' })),
    h('div', { class: 'grade' }, campo('Quanto quer juntar', dinheiro('alvo', m?.target, { required: true })), campo('Até quando (opcional)', h('input', { type: 'date', name: 'due', value: m?.due || '', min: hoje() }))),
    !m && campo('Já tem algum valor guardado para ela? (opcional)', dinheiro('ini', 0))),
  { ok: m ? 'Salvar' : 'Criar meta', onOk: f => {
    const nome = String(f.get('n') || '').trim().slice(0, 60), alvo = lerValor(f.get('alvo'), 'Valor'), due = /^\d{4}-\d{2}-\d{2}$/.test(f.get('due')) ? f.get('due') : '';
    if (!nome) throw new Error('Dê um nome à meta.'); if (!alvo) throw new Error('Informe quanto quer juntar.');
    // Num projeto de vida, digitar outro alvo trava o valor (alvoManual); sem isso, o alvo segue a soma dos itens.
    if (m) { Object.assign(m, { name: nome, target: alvo, due, upd: hoje() }, m.itens?.length && alvo !== M.alvoItens(m.itens) && { alvoManual: true }); app.salvar(); return toast('Meta atualizada.'); }
    if (g.list.length >= M.MAX_METAS) throw new Error(`O limite é de ${M.MAX_METAS} metas.`);
    const ini = lerValor(f.get('ini'), 'Valor guardado'), nova = { id: crypto.randomUUID(), name: nome, target: alvo, due, created: hoje(), upd: hoje(), deposits: ini ? [{ id: crypto.randomUUID(), date: hoje(), value: ini }] : [] };
    g.list.push(nova); abertos.set('meta-' + nova.id, true); marca(app.state); app.salvar(); toast(`Meta ${nome} criada.`);
  } });
}
function cartaoMeta(app, m) {
  const st = M.statusMeta(m, hoje()), g = app.state.goals;
  return h('li', { class: 'cofrinho' + (st.concluida ? ' feito' : ''), id: 'meta-' + m.id },
    h('div', { class: 'linha' }, h('h3', null, m.name), m.modelo && h('span', { class: 'chip projeto' }, P.MODELOS[m.modelo].nome), st.concluida ? h('span', { class: 'chip paga' }, 'Concluída') : st.atrasado ? h('span', { class: 'chip hoje' }, 'Abaixo do ritmo') : m.due && h('span', { class: 'chip' }, `até ${dia(m.due)}`)),
    barra(st.pct, st.concluida ? 'ok' : ''),
    h('p', null, h('strong', null, brl(st.tem)), ` de ${brl(m.target)}`, st.concluida ? '. Meta alcançada.' : `. Faltam ${brl(st.falta)}.`),
    textoRitmo(st.ritmo, m.due, st.falta),
    st.atrasado > 0 && st.ritmo && !st.ritmo.vencida && h('p', { class: 'nota aviso' }, `Pelo ritmo planejado, o esperado até hoje era ${brl(st.esperado)}. Guardando ${brl(st.ritmo.porMes)} por mês daqui em diante, você ainda chega na data. Se ficar apertado, dá para mudar a data.`),
    h('div', { class: 'linha' }, !st.concluida && h('button', { class: 'bt pri', onclick: () => guardar(app, m.id) }, 'Guardar'), st.tem > 0 && h('button', { class: 'bt', onclick: () => guardar(app, m.id, true) }, 'Retirar'),
      h('button', { class: 'bt txt', 'aria-label': `Editar ${m.name}`, onclick: () => editarMeta(app, m) }, 'Editar'),
      h('button', { class: 'bt txt perigo', 'aria-label': `Excluir ${m.name}`, onclick: async () => { if (await confirmar(`Excluir ${m.name}`, 'A meta e o histórico de depósitos saem do app. O dinheiro guardado continua onde está.', 'Excluir')) { g.list = g.list.filter(x => x.id !== m.id); app.salvar(); toast('Meta excluída.'); } } }, 'Excluir')),
    m.modelo && blocoProjeto(app, m, st),
    historico(app, m.deposits));
}
/* ---------- Lista única: reserva, caixinhas com data, projetos de vida, despesas do ano e desafios ---------- */
const todosAbertos = () => { try { return localStorage.getItem('gaveta-detalhes-abertos') === '1'; } catch { return false; } };
/** A reserva e as caixinhas com data (cofrinhos e projetos de vida) como itens da lista. As despesas do ano e os desafios vêm dos módulos deles. */
function itensMetas(app) {
  const s = app.state, R = M.reserva(s, faixaDe(s)), cofre = R.fonte !== 'investimentos';
  const reserva = { chave: 'reserva', tipo: 'reserva', nome: 'Reserva de emergência', chip: 'Reserva', aberto: !R.essencial, pct: R.alvo ? R.tem / R.alvo * 100 : null,
    linha: R.essencial ? `${brl(R.tem)} de ${brl(R.alvo)} · cobre ${mesesTxt(R.cobertos)} de ${R.meses}${R.completa ? '; completa' : ''}.` : 'Informe o gasto essencial para calcular a meta.',
    acao: R.essencial && cofre && !R.completa && ['Guardar', () => guardar(app, 'reserva')], detalhe: () => secaoReserva(app) };
  const metas = s.goals.list.map(m => { const st = M.statusMeta(m, hoje());
    return { chave: 'meta-' + m.id, tipo: m.modelo ? 'projeto' : 'caixinha', nome: m.name, chip: m.modelo ? `Projeto: ${P.MODELOS[m.modelo].nome}` : 'Caixinha com data', feito: st.concluida, pct: st.pct, data: m.due || '',
      linha: st.concluida ? `${brl(st.tem)} guardados. Meta alcançada.` : `${brl(st.tem)} de ${brl(m.target)} · faltam ${brl(st.falta)}${m.due ? ` até ${dia(m.due)}` : ''}${st.ritmo && !st.ritmo.vencida ? `; ${brl(st.ritmo.porMes)} por mês` : ''}.`,
      acao: !st.concluida && ['Guardar', () => guardar(app, m.id)], detalhe: () => h('ul', { class: 'pilha cofrinhos' }, cartaoMeta(app, m)) }; });
  return [reserva, ...metas];
}
/** Uma linha da lista: nome, tipo, barra, uma frase, a ação principal e o detalhe de sempre (aberto aqui mesmo). */
function linhaMeta(app, it) {
  const aberto = abertos.has(it.chave) ? abertos.get(it.chave) : !!it.aberto || todosAbertos(), id = 'det-' + it.chave;
  const corpo = h('div', { class: 'mt-detalhe pilha j', id, hidden: !aberto }, aberto ? it.detalhe() : null);
  const rotulo = a => `${a ? 'Fechar' : 'Abrir'} ${it.nome}`;
  const bt = h('button', { type: 'button', class: 'bt txt mt-abre', 'aria-expanded': String(aberto), 'aria-controls': id, 'aria-label': rotulo(aberto), onclick: () => {
    const abre = corpo.hidden; abertos.set(it.chave, abre); corpo.hidden = !abre; bt.setAttribute('aria-expanded', String(abre)); bt.setAttribute('aria-label', rotulo(abre)); bt.textContent = abre ? 'Fechar' : 'Abrir';
    if (abre && !corpo.childNodes.length) corpo.append(...[it.detalhe()].flat(Infinity).filter(x => x != null && x !== false));
  } }, aberto ? 'Fechar' : 'Abrir');
  return h('li', { class: 'mt-item' + (it.feito ? ' feito' : ''), 'data-tipo': it.tipo, id: 'item-' + it.chave },
    h('div', { class: 'mt-linha' },
      h('div', { class: 'mt-nome' }, h('strong', null, it.nome), h('span', { class: 'chip mt-chip' }, it.chip)),
      it.pct != null && h('div', { class: 'medidor' + (it.pct >= 100 ? ' ok' : ''), role: 'img', 'aria-label': `${Math.round(Math.min(100, it.pct))}%` }, h('i', { style: { width: Math.min(100, Math.max(0, it.pct)) + '%' } })),
      h('p', { class: 'mudo peq mt-frase' }, it.linha),
      h('div', { class: 'linha mt-acoes' }, it.acao && h('button', { type: 'button', class: 'bt', 'aria-label': `${it.acao[0]}: ${it.nome}`, onclick: it.acao[1] }, it.acao[0]), bt)),
    corpo);
}
/** Abre um item da lista (no próximo desenho) e rola até ele. */
function abreItem(app, chave) { abertos.set(chave, true); app.tela(); setTimeout(() => document.getElementById('item-' + chave)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50); }
const ordemData = (a, b) => (!!a.feito - !!b.feito) || (a.data || '9999').localeCompare(b.data || '9999') || a.nome.localeCompare(b.nome);
function secaoLista(app) {
  const s = app.state, [reserva, ...metas] = itensMetas(app), outros = [...metas, ...itensDespesas(app), ...itensDesafio(app)].sort(ordemData), todos = [reserva, ...outros];
  const N = 6, ul = l => h('ul', { class: 'mt-lista' }, l.map(it => linhaMeta(app, it)));
  return h('section', { class: 'folha pilha', id: 'metas-lista' }, h('h2', null, outros.length ? `Suas metas (${outros.length})` : 'Suas metas'),
    !outros.length && h('p', { class: 'mudo' }, 'Além da reserva, guarde para o que tem data: uma viagem, o IPVA do ano que vem, um projeto de vida ou um desafio curto. Toque em Nova meta e escolha o tipo.'),
    ul(todos.slice(0, N)), todos.length > N && verDetalhes('metas-lista', todos.length - N === 1 ? 'Ver mais 1 meta' : `Ver as outras ${todos.length - N} metas`, ul(todos.slice(N))),
    h('p', { class: 'mudo peq' }, 'A lista vai do prazo mais perto ao mais longe. Toque em Abrir para ver o detalhe, guardar, pagar ou editar.'));
}
/** Um botão só: pergunta o tipo e abre o formulário de sempre daquele tipo. */
const TIPOS = [
  ['caixinha', 'Caixinha com data', 'Um valor para juntar até uma data: a viagem, o celular novo, a festa.'],
  ['anual', 'Despesa do ano', 'Uma conta que vem uma vez por ano, como IPVA, IPTU ou matrícula. O app divide pelos meses que faltam.'],
  ['desafio', 'Desafio', 'Um desafio curto, como um mês sem delivery, ou o desafio das 52 semanas.'],
  ['projeto', 'Projeto de vida', 'Bebê, casamento, morar junto ou sozinho, reforma, intercâmbio ou carro, já com os itens e valores de referência.']];
function novaMeta(app, tipo = '') {
  const s = app.state, cheio = s.goals.list.length >= M.MAX_METAS, grupo = !!app.session?.active;
  const abre = t => {
    if (t === 'caixinha') return editarMeta(app);
    if (t === 'projeto') return usarModelo(app);
    if (t === 'anual') return escolherDespesa(app, x => abertos.set('anual-' + x.id, true));
    if (t === 'desafio') { abertos.set('desafio', true); abertos.set('semanas', true); return escolherDesafio(app); }
  };
  if (tipo) return abre(tipo);
  return janela('Nova meta', h('div', { class: 'pilha' },
    h('fieldset', null, h('legend', null, 'Que tipo de meta?'), h('div', { class: 'opcoes' }, TIPOS.map(([k, n, d], i) => {
      const fora = (cheio && (k === 'caixinha' || k === 'projeto')) || (grupo && k === 'desafio');
      return h('label', null, h('input', { type: 'radio', name: 'tipo', value: k, checked: i === 0 && !fora, disabled: fora || null }), h('span', null, h('strong', null, n), h('br'), h('small', { class: 'mudo' }, fora ? (k === 'desafio' ? 'Os desafios ficam só nas finanças pessoais.' : `Você chegou ao limite de ${M.MAX_METAS} metas.`) : d)));
    })))),
  { ok: 'Continuar', onOk: f => { const t = f.get('tipo'); if (!t) throw new Error('Escolha o tipo de meta.'); setTimeout(() => abre(t), 0); } });
}

/* ---------- Constância: sequência e conquistas ---------- */
function secaoConstancia(app, novos) {
  const s = app.state, g = s.goals, sq = M.sequencia(M.datasDeposito(g)), vale = M.marcos(s, faixaDe(s));
  return folha('Constância',
    h('p', { class: 'frase peq-frase' }, sq.semanas ? (sq.semanas === 1 ? 'Uma semana guardando dinheiro.' : `${sq.semanas} semanas seguidas guardando dinheiro.`) : 'Comece uma sequência guardando qualquer valor esta semana.'),
    h('p', { class: 'mudo' }, sq.semanas ? (sq.estaSemana ? 'Esta semana já conta.' : 'Guarde algo até domingo para a sequência continuar.') + (sq.folga ? ' Uma semana sem depósito foi tolerada como folga.' : ' Uma semana sem depósito é tolerada como folga.') : 'Conta toda semana, de segunda a domingo, em que você guardou na reserva ou em algum cofrinho. Uma semana sem depósito é tolerada.'),
    novos.length > 0 && h('p', { class: 'nota' }, `Nova conquista: ${novos.map(k => MEDALHA[k]).join(', ')}.`),
    h('ul', { class: 'medalhas' }, M.MEDALHAS.map(([k, n, d]) => { const em = g.medals[k]; return h('li', { class: em || vale.has(k) ? 'tem' : null }, h('span', { class: 'selo', 'aria-hidden': 'true' }), h('div', null, h('strong', null, n), h('small', { class: 'mudo' }, em ? `Conquistada em ${dia(em)}.` : vale.has(k) ? (s.demo ? 'Alcançada com os dados fictícios.' : 'Conquistada agora.') : d))); })),
    h('label', { class: 'marca-linha' }, h('input', { type: 'checkbox', checked: g.checkin, onchange: e => { g.checkin = e.target.checked; app.salvar(); toast(g.checkin ? 'Lembrete semanal ligado.' : 'Lembrete semanal desligado.'); } }), h('span', null, 'Lembrar na Visão geral quando uma meta ficar mais de uma semana sem novidade')));
}

/* ---------- Poupe mais amanhã ---------- */
function secaoPoupeMais(app) {
  const s = app.state, g = s.goals, pm = M.poupeMais(s); if (!pm || g.smt === pm.mes) return null;
  const sobe = async o => { if (!await confirmar('Subir a meta de poupança', `A meta de poupança do plano passa de ${brl(pm.atual)} para ${brl(o.novo)} por mês. Dá para mudar quando quiser em Planejamento do mês.`, 'Subir a meta', false)) return; s.plan.save = o.novo; g.smt = pm.mes; app.salvar(); toast(`Meta de poupança: ${brl(o.novo)} por mês.`); };
  return h('section', { class: 'folha pilha poupe-mais' }, h('h2', null, 'Poupe mais amanhã'),
    h('p', null, `Sua receita de ${mesNome(pm.mes).toLowerCase()} foi ${pct(pm.alta)} maior que a típica (${brl(pm.ultimo)} contra ${brl(pm.tipica)}).`),
    h('p', { class: 'mudo' }, 'Quando a renda sobe, guardar uma parte do aumento antes de se acostumar com ele é mais fácil do que cortar gastos depois. A ideia vem do programa Poupe Mais Amanhã (Save More Tomorrow), dos economistas Richard Thaler e Shlomo Benartzi.'),
    h('p', null, `Hoje a meta de poupança do plano é de ${brl(pm.atual)} por mês.`),
    h('div', { class: 'linha' }, pm.opcoes.map(o => h('button', { class: 'bt' + (o.pp === 1 ? ' pri' : ''), onclick: () => sobe(o) }, `Subir ${o.pp} ponto${o.pp > 1 ? 's' : ''}: +${brl(o.mais)} por mês`)), h('button', { class: 'bt txt', onclick: () => { g.smt = pm.mes; app.salvar(); } }, 'Agora não')),
    h('p', { class: 'mudo peq' }, `Cada ponto percentual é 1% da receita típica. Nada muda sem a sua confirmação.`));
}

/* ---------- Longo prazo: ações e FIIs ---------- */
function metaRV(app) {
  const g = app.state.goals;
  return janela('Meta em renda variável', h('div', { class: 'pilha' },
    campo('Quanto quer ter investido em ações, FIIs, ETFs e exterior', dinheiro('alvo', g.rv.target)),
    campo('Até quando (opcional)', h('input', { type: 'date', name: 'due', value: g.rv.due, min: hoje() }))),
  { ok: 'Salvar', onOk: f => { g.rv.target = lerValor(f.get('alvo'), 'Valor'); g.rv.due = /^\d{4}-\d{2}-\d{2}$/.test(f.get('due')) ? f.get('due') : ''; app.salvar(); toast(g.rv.target ? 'Meta salva.' : 'Meta removida.'); } });
}
function metaRenda(app) {
  const g = app.state.goals;
  return janela('Meta de renda passiva', campo('Quanto quer receber por mês em proventos', dinheiro('alvo', g.passive.target), 'Dividendos, JCP e rendimentos de FIIs, já líquidos.'),
    { ok: 'Salvar', onOk: f => { g.passive.target = lerValor(f.get('alvo'), 'Valor'); app.salvar(); toast(g.passive.target ? 'Meta salva.' : 'Meta removida.'); } });
}
function secaoLongoPrazo(app) {
  const s = app.state, g = s.goals, rv = M.rendaVariavel(s.assets), porCls = M.RV.map(c => [CLASSES[c], s.assets.filter(a => a.cls === c).reduce((x, a) => x + a.value, 0)]).filter(([, v]) => v > 0);
  const rp = M.rendaPassiva(s.dividends), cc = M.cobreContas(s.bills, rp.media), rvFalta = Math.max(0, g.rv.target - rv);
  const rendaFii = rv > 0 && rp.media > 0 ? rp.media * 12 / rv * 100 : 0;
  const blocoRV = h('div', { class: 'pilha j' }, h('h3', null, 'Meta de valor investido em ', termo('renda-variavel', 'renda variável')),
    h('p', null, `Hoje você tem ${brl(rv)} em ações, fundos imobiliários, ETFs e exterior.`),
    porCls.length > 0 && h('p', { class: 'mudo peq' }, porCls.map(([n, v]) => `${n}: ${brl(v)}`).join(' · ')),
    g.rv.target > 0 && [barra(rv / g.rv.target * 100, rv >= g.rv.target ? 'ok' : ''), h('p', null, rv >= g.rv.target ? `Meta de ${brl(g.rv.target)} alcançada.` : `${pct(rv / g.rv.target * 100)} da meta de ${brl(g.rv.target)}. Faltam ${brl(rvFalta)}.`),
      textoRitmo(M.ritmo(rvFalta, hoje(), g.rv.due), g.rv.due, rvFalta), g.rv.due && rvFalta > 0 && h('p', { class: 'mudo peq' }, 'O valor por mês é só de aportes: não conta a alta ou a queda dos preços nem os proventos reinvestidos.')],
    h('div', null, h('button', { class: 'bt', onclick: () => metaRV(app) }, g.rv.target ? 'Mudar a meta' : 'Definir meta')));
  const blocoRenda = h('div', { class: 'pilha j' }, h('h3', null, 'Meta de ', termo('renda-passiva', 'renda passiva'), ' mensal'),
    !rp.meses ? [h('p', null, 'Renda passiva é o dinheiro que entra sem você trabalhar por ele, como os ', termo('proventos', 'proventos'), ' de ações e FIIs. Você ainda não registrou nenhum provento, então o app não tem como calcular a média.'), h('div', null, h('button', { class: 'bt pri', onclick: () => app.ir('proventos') }, 'Registrar proventos'))]
      : [h('p', null, `Nos últimos ${plural(rp.meses, 'mês', 'meses')}, seus proventos renderam em média `, h('strong', null, `${brl(rp.media)} por mês`), '.'), h('p', { class: 'mudo peq' }, 'Conta dividendos, JCP e rendimentos. ', termo('amortizacao', 'Amortização'), ' fica de fora, porque é devolução do dinheiro investido, não renda.'),
        g.passive.target > 0 && [barra(rp.media / g.passive.target * 100, rp.media >= g.passive.target ? 'ok' : ''), h('p', null, rp.media >= g.passive.target ? `A média já passa da meta de ${brl(g.passive.target)} por mês.` : `${pct(rp.media / g.passive.target * 100)} da meta de ${brl(g.passive.target)} por mês.`),
          rendaFii > 0 && rp.media < g.passive.target && h('p', { class: 'mudo peq' }, `Estimativa: se a renda variável continuar pagando ${pct(rendaFii)} ao ano em proventos (os últimos meses sobre o valor de hoje), seria preciso ter cerca de ${brl(Math.round(g.passive.target * 12 / (rendaFii / 100)))} investidos. Os proventos mudam de um ano para o outro.`)],
        cc.contas ? h('p', null, `Essa renda cobre ${pct(cc.pct)} das contas mensais cadastradas (${brl(cc.total)} por mês)${cc.pagas.length ? `. Já paga inteiras: ${cc.pagas.join(', ')}.` : '.'}`)
          : h('p', { class: 'linha mudo' }, h('span', null, 'Cadastre as contas a vencer para ver quanto delas essa renda já paga.'), h('button', { class: 'bt txt', onclick: () => app.ir('contas') }, 'Contas a vencer'))],
    h('div', null, h('button', { class: 'bt', onclick: () => metaRenda(app) }, g.passive.target ? 'Mudar a meta' : 'Definir meta')));
  return h('section', { class: 'folha pilha', id: 'longo-prazo' }, h('h2', null, 'Metas de longo prazo em ações e FIIs'),
    h('p', { class: 'nota' }, 'Estas metas ficam separadas da reserva de emergência. A reserva não deve ficar em ativos que oscilam, como ações e FIIs, porque numa emergência você pode ter de vender na baixa. Aqui o prazo é de anos.'),
    h('div', { class: 'duas' }, blocoRV, blocoRenda),
    h('p', { class: 'mudo peq' }, 'No longo prazo, reinvestir os proventos faz os ', termo('juros-compostos', 'juros compostos'), ' trabalharem a seu favor: o que rendeu passa a render também. ', EDUCATIVO));
}

/* ---------- Para onde vai o que eu guardo ---------- */
// Visão de leitura: as caixinhas continuam em anuais, os cofrinhos em goals, a reserva e o longo prazo onde já estão.
function secaoParaOnde(app) {
  const s = app.state, V = M.paraOndeVai(s, faixaDe(s), hoje()), mesTxt = mesNome(hoje().slice(0, 7)).toLowerCase();
  const nomeMes = ym => mesNome(ym).toLowerCase();
  const gavetas = [
    ['reserva', termo('reserva-emergencia', 'Reserva de emergência'), 'Para imprevistos.', V.reserva.tem, V.reserva.alvo, V.reserva.alvo ? (V.reserva.completa ? 'Completa.' : `Meta: ${brl(V.reserva.alvo)}.`) : 'Informe o gasto essencial para ter uma meta.', () => abreItem(app, 'reserva'), 'Ver a reserva'],
    ['caixinhas', termo('caixinha', 'Caixinhas'), 'Para contas certas que não vêm todo mês.', V.caixinhas.tem, V.caixinhas.alvo, V.caixinhas.n ? `${plural(V.caixinhas.n, 'caixinha', 'caixinhas')}${V.caixinhas.porMes ? `, guardar ${brl(V.caixinhas.porMes)} por mês` : ''}.` : 'Nenhuma ainda: crie em Despesas do ano.', () => app.ir('metas', { modo: 'anuais' }), V.caixinhas.n ? 'Abrir as caixinhas' : 'Criar caixinhas'],
    ['cofrinhos', termo('meta-financeira', 'Cofrinhos'), 'Para sonhos com data.', V.cofrinhos.tem, V.cofrinhos.alvo, V.cofrinhos.n ? `${plural(V.cofrinhos.n, 'cofrinho', 'cofrinhos')}${V.cofrinhos.porMes ? `, guardar ${brl(V.cofrinhos.porMes)} por mês` : ''}.` : 'Nenhum ainda.', () => document.getElementById('metas-lista')?.scrollIntoView({ behavior: 'smooth' }), 'Ver os cofrinhos'],
    ['longo', termo('renda-variavel', 'Longo prazo'), 'Para daqui a anos.', V.longo.tem, V.longo.alvo, V.longo.alvo ? `Meta: ${brl(V.longo.alvo)}.` : 'Ações, FIIs, ETFs e exterior da Carteira.', () => document.getElementById('longo-prazo')?.scrollIntoView({ behavior: 'smooth' }), 'Ver o longo prazo'],
  ];
  const cor = { reserva: 'g4', caixinhas: 'g6', cofrinhos: 'g3', longo: 'g5' };
  const barraTotal = V.total > 0 && h('div', { class: 'divisao', role: 'img', 'aria-label': gavetas.map(g => `${g[0]}: ${brl(g[3])}`).join(', ') }, gavetas.filter(g => g[3] > 0).map(g => h('span', { class: 'seg ' + cor[g[0]], style: { flexGrow: String(g[3]) }, title: brl(g[3]) }, g[3] / V.total >= .12 ? `${dec(g[3] / V.total * 100, 0)}%` : '')));
  const mesLinhas = [['Reserva', V.mes.reserva, 'g4'], ['Caixinhas', V.mes.caixinhas, 'g6'], ['Cofrinhos', V.mes.cofrinhos, 'g3'], ['Aplicações do extrato', V.mes.investido, 'g5']];
  return h('section', { class: 'folha pilha', id: 'para-onde' }, h('h2', null, 'Para onde vai o que eu guardo'),
    h('p', { class: 'frase peq-frase' }, V.total ? `Você tem ${brl(V.total)} guardados, em quatro gavetas com propósitos diferentes.` : 'Seu dinheiro guardado vai aparecer aqui, separado pelo que ele vai pagar.'),
    barraTotal, barraTotal && h('div', { class: 'legenda' }, gavetas.map(g => h('span', null, h('i', { class: cor[g[0]] }), g[0] === 'longo' ? 'Longo prazo' : g[0][0].toUpperCase() + g[0].slice(1)))),
    h('div', { class: 'gavetas' }, gavetas.map(([k, titulo, para, tem, alvo, nota, ir, rot]) => h('article', { class: 'gaveta g-' + k },
      h('h3', null, titulo), h('p', { class: 'para-que mudo' }, para), h('span', { class: 'valor' }, brl(tem)),
      alvo > 0 && h('div', { class: 'medidor' + (tem >= alvo ? ' ok' : '') }, h('i', { style: { width: Math.min(100, tem / alvo * 100) + '%' } })),
      h('p', { class: 'mudo peq' }, nota), h('div', null, h('button', { class: 'bt txt', onclick: ir }, rot))))),
    h('div', { class: 'duas' },
      h('div', { class: 'pilha j' }, h('h3', null, `Guardado em ${mesTxt}`), h('ul', { class: 'ex-lista' }, mesLinhas.map(([n, v, c]) => h('li', null, h('i', { class: 'ponto ' + c }), h('span', null, n), h('strong', { class: 'num' }, brl(v))))),
        h('p', { class: 'mudo peq' }, `Total: ${brl(V.mes.total)}. Conta os depósitos registrados aqui e nas caixinhas, mais as aplicações do extrato.`)),
      h('div', { class: 'pilha j' }, h('h3', null, 'Próximos prazos'), V.prazos.length ? h('ul', { class: 'prazos' }, V.prazos.slice(0, 6).map(x => h('li', null, h('span', { class: 'chip' }, x.tipo === 'caixinha' ? 'Caixinha' : 'Cofrinho'), h('span', null, h('strong', null, x.nome), h('br'), h('small', { class: 'mudo' }, `${dia(x.data)} · ${nomeMes(x.data.slice(0, 7))}`)), h('span', { class: 'num' }, `faltam ${brl(x.falta)}`))))
        : h('p', { class: 'mudo' }, 'Nenhum prazo em aberto nas caixinhas e nos cofrinhos.'))),
    h('details', null, h('summary', null, 'Qual a diferença entre reserva, caixinhas, cofrinhos e longo prazo?'), h('div', { class: 'pilha j' }, diferencaGuardados(),
      h('p', { class: 'mudo peq' }, 'Separar o dinheiro pelo que ele vai pagar evita, por exemplo, usar a reserva de emergência para o IPVA, que você já sabia que vinha. Nada é contado duas vezes: as caixinhas ficam em Despesas do ano, os cofrinhos e a reserva aqui, e o longo prazo na Carteira.'),
      avisoInvestimento())));
}

/* ---------- Tela ---------- */
// Modos: a lista única (padrão) e as telas completas de Despesas do ano, Desafios e conquistas e 52 semanas, embutidas sem o título delas.
const MODOS = [['tudo', 'Metas'], ['anuais', 'Despesas do ano'], ['desafios', 'Desafios e conquistas']], MODOS_TODOS = [...MODOS, ['semanas', '52 semanas']];
function metas(app, t) {
  const s = app.state, modo = modoAtual(app, MODOS_TODOS, 'tudo');
  const cabeca = cab(t, h('button', { class: 'bt pri', onclick: () => novaMeta(app) }, 'Nova meta')), chips = seletorModos(app, 'metas', MODOS, modo, 'Metas, despesas do ano ou desafios');
  if (modo === 'anuais') return [cabeca, chips, h('div', { class: 'pilha' }, embutir(app, ANUAIS.anuais[1], ANUAIS.anuais[0]))];
  if (modo === 'desafios') return [cabeca, chips, h('div', { class: 'pilha' }, embutir(app, DESAFIOS.desafios[1], DESAFIOS.desafios[0]))];
  if (modo === 'semanas') return [cabeca, chips, h('div', { class: 'pilha' }, h('h2', { class: 'modo-titulo' }, termo('desafio-52', 'Desafio das 52 semanas')),
    embutir(app, a => telaSemanas(a, { voltar: () => h('button', { class: 'bt txt', onclick: () => app.ir('metas', { modo: 'desafios' }) }, 'Voltar aos desafios') })))];
  const novos = marca(s);
  if (novos.length) app.session.save();
  const alvo = app.params.guardar;
  if (alvo) { delete app.params.guardar; if (listaDe(s.goals, alvo)) setTimeout(() => guardar(app, alvo), 0); else setTimeout(() => guardarDespesa(app, alvo), 0); }
  if (app.params.modelo) { const k = app.params.modelo; delete app.params.modelo; if (s.goals.list.length < M.MAX_METAS) setTimeout(() => usarModelo(app, P.MODELOS[k] ? k : ''), 0); }
  return [cabeca, chips,
    h('div', { class: 'pilha' },
      resumoMetas(app), secaoPoupeMais(app), secaoLista(app),
      verDetalhes('metas', 'Ver para onde vai o que eu guardo, a constância e o longo prazo',
        h('p', { class: 'mudo', style: { maxWidth: '68ch' } }, 'Primeiro a reserva para imprevistos, depois os sonhos com data, e por fim as metas de longo prazo. Tudo fica salvo no seu cofre cifrado.'),
        secaoParaOnde(app), secaoConstancia(app, novos), secaoLongoPrazo(app)))];
}
/** Topo: quantos meses a reserva cobre e a meta mais próxima. Sem reserva calculada e sem metas, a tela fica só com o convite. */
function resumoMetas(app) {
  const s = app.state, R = M.reserva(s, faixaDe(s)), prox = proximaMeta(s);
  if (!R.essencial && !prox) return null;
  const cofre = R.fonte !== 'investimentos';
  return resumoTela({ rotulo: 'Reserva de emergência', tom: R.completa ? 'pos' : null,
    valor: R.essencial ? mesesTxt(R.cobertos) : 'Sem meta ainda',
    frase: [R.essencial ? `Cobre os gastos essenciais por esse tempo; a meta é de ${R.meses} meses. ${R.completa ? 'A reserva está completa.' : `Faltam ${brl(R.falta)}.`}` : 'Informe o gasto essencial para calcular a reserva.',
      prox ? `Meta mais próxima: ${prox.m.name}, faltam ${brl(prox.st.falta)}${prox.m.due ? ` até ${dia(prox.m.due)}` : ''}.` : ''].filter(Boolean).join(' '),
    acoes: [R.essencial && cofre && !R.completa && ['Guardar na reserva', () => guardar(app, 'reserva'), 'pri'], prox && [`Guardar em ${prox.m.name}`, () => guardar(app, prox.m.id), !(R.essencial && cofre && !R.completa) && 'pri']].filter(Boolean) });
}
const proximaMeta = s => s.goals.list.map(m => ({ m, st: M.statusMeta(m) })).filter(x => !x.st.concluida).sort((a, b) => (a.m.due || '9999').localeCompare(b.m.due || '9999'))[0];

export const TELAS = { metas: ['Reserva e metas', metas] };
export const FERR = [['metas', 'Reserva de emergência e cofrinhos', 'Calcula a reserva pelos seus gastos essenciais e acompanha metas com data, mostrando quanto guardar por mês e por dia.']];

/** Check-in semanal: no máximo um aviso, citando a meta e quanto falta. */
export function avisos(app) {
  const out = [], c = M.checkin(app.state, faixaDe(app.state));
  if (c) out.push([`Faltam ${brl(c.falta)} para ${c.nome}. Guardou algo esta semana?`, 'Guardar agora', () => app.ir('metas', { guardar: c.id })]);
  // Projeto de vida cuja data chegou: cartão no app (não vira aviso no celular).
  const pj = P.dataChegou(app.state, hoje())[0];
  if (pj) out.push([`A data de ${pj.name} chegou: a partir de agora, seu mês fica ${brl(P.custoMensalEm(pj, hoje()))} mais caro. Que tal levar isso ao planejamento do mês?`, 'Levar ao planejamento', () => app.ir('plano')]);
  return out;
}

export function blocoVisao(app) {
  const s = app.state, R = M.reserva(s, faixaDe(s)), prox = proximaMeta(s);
  if (!R.essencial && !prox && !s.tx.length) return null;
  return h('section', { class: 'folha pilha' }, h('h2', null, 'Reserva e metas'),
    R.essencial ? [h('p', null, h('strong', null, `Sua reserva cobre ${mesesTxt(R.cobertos)} de gastos essenciais`), ` (meta: ${R.meses} meses).`), blocos(R.cobertos, R.meses)]
      : h('p', null, 'Informe seus gastos essenciais para calcular a reserva de emergência.'),
    prox ? h('p', { class: 'mudo' }, `Próxima meta: ${prox.m.name}, faltam ${brl(prox.st.falta)}${prox.m.due ? ` até ${dia(prox.m.due)}` : ''}.`) : h('p', { class: 'mudo' }, 'Nenhum cofrinho com prazo ainda.'),
    h('div', null, h('button', { class: 'bt', onclick: () => app.ir('metas') }, 'Abrir reserva e metas')));
}
