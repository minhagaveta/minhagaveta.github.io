// Tela "Saldo previsto" e o cartão do topo da Visão geral ("Livre até o salário", previsão do mês e Próximo passo do dia).
// Tudo é calculado no aparelho, a cada abertura; a projeção não é guardada. A edição de cada item é feita na tela de origem.
import { h, svg, brl, brl0, dec, dia, plural, toast, campo, janela, resumoTela, verDetalhes } from './ui.js';
import { parseMoney } from './parsers.js';
import * as C from './previsto-calc.js';
import * as RC from './recorrentes-calc.js';
import { abrirNovaRegra } from './recorrentes.js';

const cab = t => h('div', { class: 'cab' }, h('h1', null, t));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const reais = c => c ? (Math.abs(c) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
const dinheiro = (name, c, p = {}) => h('input', { name, inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', value: reais(c), ...p });
const lerValor = (v, rotulo, neg = false) => { const s = String(v ?? '').trim(); if (!s) return 0; const n = parseMoney(s); if (n == null || (!neg && n < 0)) throw new Error(`${rotulo}: informe um valor como 1.250,00.`); return n; };
const hoje = () => C.hoje();
const Mai = t => t[0].toUpperCase() + t.slice(1);
const cfg = app => app.state.previsto;
const TIPO = { salario: 'Salário', entrada: 'Entrada', conta: 'Conta', recorrente: 'Automático', fatura: 'Fatura', anual: 'Despesa do ano', guardar: 'Guardar' };
const contasDinheiro = s => [...new Set([...(s.accounts || []).filter(a => a.type !== 'cartao').map(a => a.name), ...(s.saldos || []).map(x => x.conta)])];

/* ---------- Saldo de hoje ---------- */
/** Grava o saldo digitado (como na tela de Patrimônio): vale como base a partir de hoje. */
function gravaSaldo(app, conta, valor) {
  const s = app.state;
  s.saldos = [...s.saldos.filter(x => x.conta !== conta), { conta, value: valor, date: hoje() }].slice(-30);
}
function campoSaldo(app, conta, valor) {
  return campo(conta ? `Saldo de ${conta} hoje` : 'Quanto tem na conta hoje?', dinheiro('s:' + (conta || ''), valor, { autofocus: true }), 'Olhe no aplicativo do banco. Se estiver negativo, escreva com o sinal: −250,00.');
}
function lerSaldos(app, f, contas) {
  let n = 0;
  for (const c of contas.length ? contas : ['']) {
    const bruto = String(f.get('s:' + c) ?? '').trim().replace('−', '-'); if (!bruto) continue;
    const v = lerValor(bruto, 'Saldo', true); gravaSaldo(app, c || 'Conta principal', v); n++;
  }
  if (!n) throw new Error('Informe o saldo, como 1.250,00.');
}
function atualizarSaldo(app, pr) {
  const contas = pr.base.contas.length ? pr.base.contas : contasDinheiro(app.state);
  return janela('Saldo de hoje', h('div', { class: 'pilha' }, h('p', { class: 'mudo peq' }, 'A previsão parte deste valor. Deixe em branco a conta que não quiser mudar.'),
    (contas.length ? contas : ['']).map(c => campoSaldo(app, c, 0))),
  { ok: 'Salvar', onOk: f => { lerSaldos(app, f, contas); app.salvar(); toast('Saldo salvo. A previsão foi refeita.'); } });
}
function folhaSaldo(app) {
  const contas = contasDinheiro(app.state), form = h('form', { class: 'pilha', onsubmit: e => { e.preventDefault(); try { lerSaldos(app, new FormData(form), contas.slice(0, 1)); app.salvar(); toast('Saldo salvo.'); } catch (err) { toast(err.message, true); } } },
    campoSaldo(app, contas[0] || '', 0), h('div', { class: 'linha' }, h('button', { class: 'bt pri' }, 'Calcular a previsão')));
  return folha('Quanto tem na conta hoje?', h('p', null, 'A previsão começa no saldo de hoje e soma o que vai entrar e sair: contas, automáticos, faturas, despesas do ano e o salário.'), form);
}

/* ---------- Salário ---------- */
function formSalario(app, ao) {
  const s = app.state, contas = (s.accounts || []).filter(a => a.type !== 'cartao').map(a => a.name);
  const diaFixo = campo('Dia do mês', h('input', { name: 'dia', inputmode: 'numeric', autocomplete: 'off', placeholder: '5' })), partes = h('div', { class: 'grade', hidden: true },
    campo('Dia do adiantamento', h('input', { name: 'adia', inputmode: 'numeric', autocomplete: 'off', value: String(C.REGRAS.adiantamento.dia) })),
    campo('Quanto vem no adiantamento (%)', h('input', { name: 'apct', inputmode: 'numeric', autocomplete: 'off', value: String(C.REGRAS.adiantamento.pct) }), 'Costuma ser 40% do salário, mas a empresa decide. Não é obrigatório.'));
  diaFixo.hidden = true;
  const form = h('form', { class: 'pilha pv-form', onsubmit: e => {
    e.preventDefault();
    try {
      const f = new FormData(form), valor = lerValor(f.get('v'), 'Valor'); if (!valor) throw new Error('Informe o valor que cai na conta, como 3.200,00.');
      const quando = f.get('quando') || 'util', d = +f.get('dia');
      if (quando === 'dia' && !(Number.isInteger(d) && d >= 1 && d <= 31)) throw new Error('Informe o dia do mês, de 1 a 31.');
      let adiant = null;
      if (f.get('duas') === 'on') { const ad = +f.get('adia'), ap = +f.get('apct'); if (!(Number.isInteger(ad) && ad >= 1 && ad <= 31) || !(Number.isInteger(ap) && ap >= 1 && ap <= 90)) throw new Error('Confira o dia (1 a 31) e a parte do adiantamento (1 a 90%).'); adiant = { dia: ad, pct: ap }; }
      const novas = C.regrasDoSalario({ valor, quando, n: 5, dia: quando === 'dia' ? d : 5, adiant, start: hoje(), account: f.get('account') || '' }).map(RC.novaRegra).filter(Boolean);
      if (s.recur.rules.length + novas.length > RC.MAX_REGRAS) throw new Error(`O limite é de ${RC.MAX_REGRAS} lançamentos automáticos.`);
      s.recur.rules.push(...novas);
      cfg(app).salario = { regraId: novas[0].id, adiantId: novas[1]?.id || '', nenhum: false };
      app.salvar(); toast('Salário salvo em Lançamentos automáticos. Quando cair, confirme por lá (ou ele é achado no extrato).'); ao?.();
    } catch (err) { toast(err.message, true); }
  } },
    campo('Quanto cai na conta (líquido)', dinheiro('v', 0), 'O valor depois dos descontos, como aparece no extrato.'),
    h('fieldset', null, h('legend', null, 'Quando cai?'), h('div', { class: 'opcoes', onchange: e => { if (e.target.name === 'quando') diaFixo.hidden = e.target.value !== 'dia'; if (e.target.name === 'duas') partes.hidden = !e.target.checked; } },
      h('label', null, h('input', { type: 'radio', name: 'quando', value: 'util', checked: true }), 'No 5º dia útil (prazo da carteira assinada)'),
      h('label', null, h('input', { type: 'radio', name: 'quando', value: 'dia' }), 'Num dia fixo do mês'),
      h('label', null, h('input', { type: 'radio', name: 'quando', value: 'ultimoUtil' }), 'No último dia útil do mês'),
      h('label', { class: 'marca-linha' }, h('input', { type: 'checkbox', name: 'duas' }), h('span', null, 'Recebo em duas partes (adiantamento)')))),
    diaFixo, partes,
    contas.length > 1 && campo('Cai em qual conta', h('select', { name: 'account' }, contas.map(c => h('option', { value: c }, c)))),
    h('p', { class: 'mudo peq' }, 'O 5º dia útil conta o sábado e pula domingo e feriado (CLT, art. 459). Em janeiro de 2027 cai no dia 7.'),
    h('div', { class: 'linha' }, h('button', { class: 'bt pri' }, 'Salvar salário'),
      h('button', { type: 'button', class: 'bt txt', onclick: () => { cfg(app).salario = { regraId: '', adiantId: '', nenhum: true }; app.salvar(); toast('Certo: a conta vai até o fim de cada mês.'); } }, 'Não tenho salário fixo')));
  return form;
}
function folhaSalario(app) {
  return folha('Quando cai seu salário?', h('p', null, 'Com a data do salário, a Gaveta diz quanto dá para gastar por dia até ele cair.'), formSalario(app));
}
/** Linha do salário que está valendo, com os botões de mudar. */
function linhaSalario(app, sal) {
  const s = app.state, hj = hoje(), P = cfg(app);
  if (!sal.length) return h('div', { class: 'pilha j' }, h('p', null, P.salario.nenhum ? 'Sem salário fixo: o livre vai até o fim de cada mês.' : 'Nenhum salário cadastrado.'),
    h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt', onclick: () => { P.salario.nenhum = false; app.salvar(); } }, 'Cadastrar o salário')));
  const outras = (s.recur.rules || []).filter(r => r.amount > 0 && r.freq === 'mensal' && !r.parc && !sal.some(x => x.id === r.id));
  return h('div', { class: 'pilha j' },
    sal.map(r => h('p', null, h('strong', null, `${r.desc}: ${brl(r.amount)}. `), `${RC.descreve(r).split(',')[0]}${r.util ? `, ${RC.quandoUtil(r.util)}` : `, no dia ${r.day}`}. Próximo: ${C.diaCurto(RC.proxima(r, hj) || hj)}.`)),
    h('div', { class: 'linha' },
      h('button', { type: 'button', class: 'bt', onclick: () => abrirNovaRegra(app, sal[0]) }, 'Mudar valor ou data'),
      outras.length > 0 && h('select', { 'aria-label': 'Qual é o salário', onchange: e => { const v = e.target.value; if (!v) return; P.salario = v === '-' ? { regraId: '', adiantId: '', nenhum: true } : { regraId: v, adiantId: '', nenhum: false }; app.salvar(); } },
        h('option', { value: '' }, 'O salário é outro…'), outras.map(r => h('option', { value: r.id }, `${r.desc} (${brl(r.amount)})`)), h('option', { value: '-' }, 'Não tenho salário fixo')),
      !outras.length && h('button', { type: 'button', class: 'bt txt', onclick: () => { P.salario = { regraId: '', adiantId: '', nenhum: true }; app.salvar(); } }, 'Não é salário fixo')));
}

/* ---------- Gráfico de 90 dias ---------- */
let dicaEl;
const mostra = (e, t) => { dicaEl ||= document.body.appendChild(h('div', { class: 'dica' })); dicaEl.hidden = false; dicaEl.textContent = t; const r = dicaEl.getBoundingClientRect(), b = e.currentTarget.getBoundingClientRect(), x = e.clientX || b.left + b.width / 2, y = e.clientY || b.top; dicaEl.style.left = Math.max(6, Math.min(innerWidth - r.width - 6, x + 12)) + 'px'; dicaEl.style.top = Math.max(6, y - r.height - 10) + 'px'; };
const esconde = () => { if (dicaEl) dicaEl.hidden = true; };
addEventListener('hashchange', esconde);
const comDica = t => ({ onpointermove: e => mostra(e, t), onpointerleave: esconde, onfocus: e => mostra(e, t), onblur: esconde });
const eixo = v => { const a = Math.abs(v) / 100, s = v < 0 ? '−' : ''; return a >= 1e6 ? s + dec(a / 1e6) + ' mi' : a >= 1000 ? s + dec(a / 1000) + ' mil' : s + dec(a, 0); };
function grafico(pr) {
  const W = innerWidth < 640 ? 340 : 640, H = 220, L = 54, R = 10, B = 26, T = 12, n = pr.serie.length, temRitmo = pr.ritmo.dia > 0;
  const vals = pr.serie.flatMap(p => temRitmo ? [p.fixo, p.ritmo] : [p.fixo]);
  let lo = Math.min(0, ...vals), hi = Math.max(100, ...vals); if (hi === lo) hi = lo + 100;
  const p10 = 10 ** Math.floor(Math.log10(Math.max(1, (hi - lo) / 100))), step = ([1, 2, 2.5, 5, 10].map(m => m * p10).find(s => (hi - lo) / 100 / s <= 5) || p10 * 10) * 100;
  lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
  const x = i => L + (W - L - R) * i / (n - 1), y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
  const g = svg('svg', { class: 'graf pv-graf', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Saldo previsto dia a dia nos próximos ${pr.dias} dias. Ponto mais baixo: ${brl(pr.minimo.valor)} em ${dia(pr.minimo.date)}.` });
  if (lo < 0) g.append(svg('rect', { class: 'pv-abaixo', x: L, y: y(0), width: W - L - R, height: Math.max(0, y(lo) - y(0)) }));
  for (let v = lo; v <= hi + 1; v += step) g.append(svg('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: v === 0 ? 'var(--tinta2)' : 'var(--linha)' }), svg('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, eixo(v)));
  const cada = W < 400 ? 30 : 15;
  for (let i = 0; i < n; i += cada) g.append(svg('text', { x: x(i), y: H - 7, 'text-anchor': i === 0 ? 'start' : 'middle' }, i === 0 ? 'hoje' : `${pr.serie[i].date.slice(8, 10)}/${pr.serie[i].date.slice(5, 7)}`));
  const caminho = k => pr.serie.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p[k]).toFixed(1)}`).join('');
  if (temRitmo) g.append(svg('path', { class: 'pv-linha pv-ritmo', d: caminho('ritmo') }));
  g.append(svg('path', { class: 'pv-linha pv-fixo', d: caminho('fixo') }));
  const im = pr.serie.findIndex(p => p.date === pr.minimo.date);
  if (im >= 0) g.append(svg('circle', { class: 'pv-min', cx: x(im), cy: y(pr.minimo.valor), r: 4.5 }));
  const slot = (W - L - R) / (n - 1);
  pr.serie.forEach((p, i) => { const t = `${Mai(C.diaCurto(p.date))}\nSó os compromissos: ${brl(p.fixo)}${temRitmo ? `\nCom o dia a dia: ${brl(p.ritmo)}` : ''}${p.itens.length ? '\n' + p.itens.slice(0, 4).map(e => `${e.nome}: ${brl(e.valor)}`).join('\n') : ''}`;
    g.append(svg('rect', { x: x(i) - slot / 2, y: 0, width: slot, height: H - B, fill: 'transparent', ...comDica(t) })); });
  return h('div', { class: 'pilha j' }, h('div', { class: 'legenda' }, h('span', null, h('i', { class: 'pv-l-fixo' }), 'Só os compromissos'), temRitmo && h('span', null, h('i', { class: 'pv-l-ritmo' }), `Com o dia a dia (${brl0(pr.ritmo.dia)} por dia)`)), g);
}

/* ---------- Frases ---------- */
const rotuloLivre = l => (l.falta ? 'Até ' : 'Livre até ') + (l.salario ? `o salário (${C.diaCurto(l.ate)})` : 'o fim do mês');
const textoCurto = l => l.falta ? `Faltam ${brl0(l.falta)}` : `${brl0(l.porDia)} por dia`;
export function fraseMes(m) {
  if (!m) return '';
  const nome = C.nomeMes(m.ym);
  return m.sobra >= 0 ? `No ritmo de agora, ${nome} deve fechar com sobra de ${brl0(m.sobra)}.` : `No ritmo de agora, ${nome} deve fechar faltando ${brl0(-m.sobra)}.`;
}

/* ---------- Visão geral: faixa do topo e Próximo passo ---------- */
/**
 * Para a Visão geral: { faixa, passos }. faixa: o "Livre até o salário" com a previsão do mês (ou o convite para informar o saldo).
 * passos: candidatos ao Próximo passo no formato dos avisos ([texto, botão, ação, prioridade]).
 */
export function topoVisao(app) {
  const s = app.state, hj = hoje();
  let pr; try { pr = C.projecao(s, { hoje: hj }); } catch (e) { console.error(e); return { faixa: null, passos: [] }; }
  const passos = C.candidatos(s, hj, pr).map(c => [c.texto, c.botao, () => { if (c.filtro) app.filtro = c.filtro; app.ir(c.tela, c.params); }, c.prio]);
  const l = pr.livre, mes = fraseMes(pr.mes), ir = () => app.ir('previsto');
  const faixa = h('div', { class: 'pv-faixa', role: 'group', 'aria-label': 'Quanto dá para gastar' },
    pr.temSaldo ? h('div', { class: 'pv-livre' }, h('span', { class: 'pv-rot' }, rotuloLivre(l)), h('b', { class: 'pv-valor' + (l.falta ? ' neg' : '') }, textoCurto(l)),
      !l.falta && h('span', { class: 'mudo peq' }, `${brl0(l.total)} no total${l.gastoHoje ? ` · hoje ainda dá ${brl0(l.hojeResta)}` : ''}`))
      : h('div', { class: 'pv-livre' }, h('span', { class: 'pv-rot' }, 'Quanto dá para gastar por dia?'), h('span', { class: 'mudo peq' }, 'Informe o saldo de hoje e a Gaveta calcula até o salário.')),
    mes && h('p', { class: 'pv-mes mudo peq' }, mes),
    h('button', { type: 'button', class: 'bt txt pv-ir', onclick: ir }, pr.temSaldo ? 'Ver saldo previsto' : 'Informar o saldo'));
  return { faixa, passos };
}

/* ---------- Lista "o que vem aí" ---------- */
function itemEvento(app, e) {
  return h('li', null, h('button', { type: 'button', class: 'pv-ev', 'aria-label': `${e.nome}, ${brl(e.valor)}, ${dia(e.date)}. Abrir ${TIPO[e.tipo] || ''}`, onclick: () => app.ir(e.tela) },
    h('span', { class: 'data-caixa', 'aria-hidden': 'true' }, h('b', null, e.date.slice(8)), h('small', null, new Date(e.date + 'T12:00').toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''))),
    h('span', { class: 'linha-txt' }, h('b', null, e.nome), h('span', { class: 'mudo peq' }, [TIPO[e.tipo], e.atrasado && 'venceu e não foi lançado', e.estimado && 'valor estimado'].filter(Boolean).join(' · '))),
    h('span', { class: 'num forte ' + (e.valor > 0 ? 'pos' : '') }, (e.valor > 0 ? '+' : '') + brl(e.valor))));
}
function listaEventos(app, pr) {
  const ate30 = pr.eventos.filter(e => C.diasEntre(pr.hoje, e.date) <= 30), resto = pr.eventos.filter(e => C.diasEntre(pr.hoje, e.date) > 30);
  if (!pr.eventos.length) return folha('O que vem aí', h('p', { class: 'mudo' }, 'Nada cadastrado para os próximos dias. Cadastre contas a vencer, o salário e os automáticos para a previsão ficar completa.'),
    h('div', { class: 'linha' }, h('button', { class: 'bt', onclick: () => app.ir('contas') }, 'Contas a vencer'), h('button', { class: 'bt', onclick: () => app.ir('recorrentes') }, 'Automáticos')));
  return h('section', { class: 'folha pilha', id: 'pv-lista', 'aria-labelledby': 'pv-lista-t' }, h('h2', { id: 'pv-lista-t' }, 'O que vem aí'),
    h('p', { class: 'mudo peq' }, 'Toque num item para mudar o valor ou a data na tela de origem.'),
    ate30.length ? h('ul', { class: 'pv-eventos' }, ate30.map(e => itemEvento(app, e))) : h('p', { class: 'mudo' }, 'Nada nos próximos 30 dias.'),
    resto.length > 0 && h('details', null, h('summary', null, `Depois disso, até ${dia(pr.serie.at(-1).date)} (${resto.length})`), h('ul', { class: 'pv-eventos' }, resto.map(e => itemEvento(app, e)))));
}

/* ---------- Ajustes ---------- */
function ajustes(app, pr, sal) {
  const s = app.state, P = cfg(app), contas = contasDinheiro(s), rit = C.ritmo({ ...s, previsto: { ...P, ritmo: 'auto' } }, pr.hoje);
  const modo = P.ritmo === 'nenhum' ? 'nenhum' : Number.isSafeInteger(P.ritmo) ? 'manual' : 'auto';
  const manual = h('div', { class: 'grade pv-form', hidden: modo !== 'manual' || null }, campo('Dia a dia por mês', dinheiro('rv', Number.isSafeInteger(P.ritmo) ? P.ritmo : rit.mes)));
  const form = h('form', { class: 'pilha', onsubmit: e => {
    e.preventDefault();
    try {
      const f = new FormData(form), m = f.get('ritmo');
      P.ritmo = m === 'nenhum' ? 'nenhum' : m === 'manual' ? lerValor(f.get('rv'), 'Dia a dia') : 'auto';
      P.colchao = lerValor(f.get('colchao'), 'Folga');
      const tx = String(f.get('taxa') || '').trim().replace(',', '.'), t = tx ? Math.round(+tx * 100) : C.REGRAS.taxaCheque;
      if (!Number.isFinite(t) || t < 0 || t > 3000) throw new Error('Taxa do cheque especial: informe de 0 a 30 (% ao mês).');
      P.taxaCheque = t;
      if (contas.length > 1) { const marcadas = contas.filter(c => f.get('c:' + c) === 'on'); if (!marcadas.length) throw new Error('Marque pelo menos uma conta.'); P.contas = marcadas.length === contas.length ? [] : marcadas; }
      P.guardar = f.get('guardar') === 'on'; P.avisoSalario = f.get('avisoSal') === 'on';
      app.salvar(); toast('Ajustes salvos. A previsão foi refeita.');
    } catch (err) { toast(err.message, true); }
  } },
    h('fieldset', null, h('legend', null, 'Gasto do dia a dia (mercado, transporte, lanches)'), h('div', { class: 'opcoes', onchange: e => { if (e.target.name === 'ritmo') manual.hidden = e.target.value !== 'manual'; } },
      h('label', null, h('input', { type: 'radio', name: 'ritmo', value: 'auto', checked: modo === 'auto' }), rit.fonte === 'auto' ? `Pelo meu histórico: ${brl0(rit.mes)} por mês` : 'Pelo meu histórico (ainda sem meses suficientes)'),
      h('label', null, h('input', { type: 'radio', name: 'ritmo', value: 'manual', checked: modo === 'manual' }), 'Eu digo quanto'),
      h('label', null, h('input', { type: 'radio', name: 'ritmo', value: 'nenhum', checked: modo === 'nenhum' }), 'Não contar (só os compromissos)'))), manual,
    h('div', { class: 'grade' },
      campo('Folga que fica sempre na conta', dinheiro('colchao', P.colchao), 'Sai do "livre até o salário". Bom para imprevistos pequenos.'),
      campo('Juros do cheque especial (% ao mês)', h('input', { name: 'taxa', inputmode: 'decimal', autocomplete: 'off', value: dec(P.taxaCheque / 100, 2) }), 'O teto legal é 8% ao mês. Seu banco pode cobrar menos: veja o contrato.')),
    contas.length > 1 && h('fieldset', null, h('legend', null, 'Contas que entram na previsão'), h('div', { class: 'opcoes' }, contas.map(c => h('label', null, h('input', { type: 'checkbox', name: 'c:' + c, checked: !P.contas.length || P.contas.includes(c) }), c)))),
    (s.plan?.save || 0) > 0 && h('label', { class: 'marca-linha' }, h('input', { type: 'checkbox', name: 'guardar', checked: P.guardar }), h('span', null, `Separar ${brl(s.plan.save)} (pague-se primeiro) no dia do salário`)),
    sal.length > 0 && h('label', { class: 'marca-linha' }, h('input', { type: 'checkbox', name: 'avisoSal', checked: P.avisoSalario }), h('span', null, 'No dia do salário, avisar no celular quanto fica livre por dia (se os avisos estiverem ligados)')),
    h('div', { class: 'linha' }, h('button', { class: 'bt pri' }, 'Salvar ajustes')));
  return h('details', { class: 'folha pv-ajustes' }, h('summary', null, h('h2', null, 'Salário e ajustes')), h('div', { class: 'pilha' }, linhaSalario(app, sal), h('hr'), form));
}

/* ---------- Tela ---------- */
function tela(app, t) {
  const s = app.state, hj = hoje(), P = cfg(app), sal = C.regrasSalario(s, hj), pr = C.projecao(s, { hoje: hj }), l = pr.livre;
  const pedeSalario = !sal.length && !P.salario.nenhum;
  const partes = [cab(t)];
  if (!pr.temSaldo) partes.push(folhaSaldo(app));
  if (pedeSalario) partes.push(folhaSalario(app));
  // Fora do "Ver detalhes": o resumo (livre por dia), o aviso de negativo e o que falta cadastrar. O resto fica recolhido.
  const det = [];
  const abreLista = () => { const el = document.getElementById('pv-lista'); el?.closest('details.ver-detalhes')?.setAttribute('open', ''); el?.scrollIntoView({ behavior: 'smooth' }); };
  if (pr.temSaldo) {
    const n = pr.negativo, maior = n?.pesam[0];
    partes.push(h('div', { class: 'pilha pv-resumo' },
      resumoTela({ rotulo: rotuloLivre(l), valor: textoCurto(l), tom: l.falta ? 'neg' : 'pos',
        frase: l.falta ? `Os compromissos até ${dia(l.ate)} passam o saldo em ${brl(l.falta)}.` : `${brl(l.total)} livres em ${plural(l.dias, 'dia', 'dias')}${l.gastoHoje ? `. Hoje você já gastou ${brl(l.gastoHoje)} e ainda dá ${brl(l.hojeResta)}` : ''}.`,
        acoes: [['Atualizar o saldo', () => atualizarSaldo(app, pr)], !n && pr.eventos.length > 0 && ['Ver o que vem aí', abreLista]].filter(Boolean) }),
      n && h('div', { class: 'nota aviso pilha j pv-neg', role: 'note' },
        h('p', null, h('strong', null, `${Mai(C.quando(n.date, hj))} fica ${brl(-n.valor)} negativo.`), n.pesam.length ? ` Pesam: ${n.pesam.map(e => e.nome).join(' e ')}.` : ''),
        pr.custo.total > 0 && h('p', { class: 'peq' }, `Se ficar no cheque especial, pode custar uns ${brl(pr.custo.total)} (juros de ${brl(pr.custo.juros)} e IOF de ${brl(pr.custo.iof)}) nos ${pr.dias} dias. Estimativa com ${dec(P.taxaCheque / 100, 2)}% ao mês; seu banco pode cobrar menos: veja o contrato.`),
        h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt', onclick: abreLista }, 'Ver o que pesa'),
          maior && h('button', { type: 'button', class: 'bt txt', onclick: () => app.ir(maior.tela) }, 'Mudar a data')))));
    det.push(h('p', { class: 'mudo peq' }, `Saldo de partida: ${brl(pr.base.valor)} (${pr.base.conhecidas.join(' e ')}, de ${dia(pr.base.data)}).`),
      !n && (pr.negativoRitmo ? h('p', { class: 'nota pv-neg' }, `Só com os compromissos, o saldo não fica negativo. No ritmo de gastos de sempre, ficaria negativo ${C.quando(pr.negativoRitmo.date, hj)}.`)
        : h('p', { class: 'nota pv-ok' }, `O saldo não fica negativo nos próximos ${pr.dias} dias. Ponto mais baixo: ${brl(pr.minimo.valor)} ${C.quando(pr.minimo.date, hj)}.`)),
      folha(`Próximos ${pr.dias} dias`, grafico(pr),
        h('p', { class: 'mudo peq' }, `Ponto mais baixo: ${brl(pr.minimo.valor)} em ${dia(pr.minimo.date)}${pr.ritmo.dia ? `; com o dia a dia, ${brl(pr.minimoRitmo.valor)} em ${dia(pr.minimoRitmo.date)}` : ''}. A linha cheia soma só o que está cadastrado; a tracejada desconta também o gasto do dia a dia de costume.`)));
  }
  const m = pr.mes;
  if (m) det.push(folha(`Como ${C.nomeMes(m.ym)} deve fechar`,
    h('p', { class: 'frase' }, fraseMes(m)),
    h('dl', { class: 'trio pv-mes-num' }, [['Já entrou', brl(m.entrou)], ['Já saiu', brl(m.saiu)], ['Ainda deve entrar', brl(m.restoEntra)], ['Ainda deve sair', brl(m.restoSai + m.diaADia)]].map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b)))),
    h('p', { class: 'mudo peq' }, `"Ainda deve sair" junta contas, automáticos e despesas do ano que vencem até o fim do mês${m.diaADia ? ` e uns ${brl0(m.diaADia)} de dia a dia nos ${plural(m.diasRestantes + 1, 'dia', 'dias')} que faltam` : ''}. Fatura de cartão não entra: a compra já contou no dia em que foi feita.`)));
  det.push(listaEventos(app, pr));
  const pend = [
    ...pr.semData.map(c => [`O cartão ${c} está sem o dia de fechamento e de vencimento, então a fatura não entra na previsão.`, 'Informar as datas', 'cartoes']),
    ...pr.semValor.map(c => [`A conta ${c} está sem valor e não achei pagamentos parecidos: ela não entra na previsão.`, 'Pôr o valor', 'contas']),
  ];
  if (pend.length) partes.push(folha('Para a previsão ficar completa', h('ul', { class: 'avisos' }, pend.map(([m2, b, tl]) => h('li', { class: 'nota aviso linha' }, h('span', { style: { flex: '1 1 220px' } }, m2), h('button', { class: 'bt', onclick: () => app.ir(tl) }, b))))));
  det.push(ajustes(app, pr, sal));
  det.push(h('p', { class: 'mudo peq' }, 'É uma estimativa feita no seu aparelho com o que está cadastrado e com o seu gasto de costume. Não é garantia: confira sempre o saldo no banco. Vencimento em fim de semana ou feriado bancário aparece no dia útil seguinte, quando pode ser pago sem multa.'));
  partes.push(verDetalhes('previsto', pr.temSaldo ? 'Ver o gráfico, o mês e o que vem aí' : 'Ver detalhes', det));
  return partes;
}

export const TELAS = { previsto: ['Saldo previsto', tela] };
export const FERR = [['previsto', 'Saldo previsto', 'O saldo dia a dia nos próximos 90 dias, quanto dá para gastar por dia até o salário e como o mês deve fechar.']];
export function blocoVisao() { return null; }
