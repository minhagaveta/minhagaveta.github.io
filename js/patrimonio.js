// Telas de: patrimônio líquido, taxa de poupança, resumo do mês em frases e independência financeira.
import { h, svg, brl, brl0, dec, dia, mesNome, plural, toast, campo, janela, confirmar, baixar, tabela, resumoTela, verDetalhes } from './ui.js';
import * as F from './finance.js';
import { parseMoney } from './parsers.js';
import { termo } from './glossario.js';
import { avisoInvestimento } from './legal.js';
import * as C from './patrimonio-calc.js';
import { uid } from './state.js';

const cab = (t, ...a) => h('div', { class: 'cab' }, h('h1', null, t), a.some(Boolean) && h('div', { class: 'acoes' }, a.filter(Boolean)));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const reais = c => c ? (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
const dinheiro = (name, c, p = {}) => h('input', { name, inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', value: reais(c), ...p });
/** Lê um valor em reais. `neg` aceita valor negativo (conta no vermelho). Vazio vira 0. */
const lerValor = (v, rotulo, neg) => { const s = String(v ?? '').trim(); if (!s) return 0; const n = parseMoney(s); if (n == null || (!neg && n < 0)) throw new Error(`${rotulo}: informe um valor como 1.250,00.`); return n; };
const lerPct = (v, rotulo, min, max) => { const n = parseMoney(String(v ?? '').replace('%', '').trim()); if (n == null || n < min * 100 || n > max * 100) throw new Error(`${rotulo}: use um número entre ${dec(min)} e ${dec(max)}.`); return n; };
const hojeISO = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const sinal = c => (c > 0 ? '+' : c < 0 ? '−' : '') + brl0(Math.abs(c));
const curto = ym => new Date(ym + '-15T12:00').toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '') + (ym.endsWith('-01') ? ' ' + ym.slice(2, 4) : '');

/* ---------- Dica ao tocar (igual à dos outros gráficos) ---------- */
let dicaEl;
const mostra = (e, t) => { dicaEl ||= document.body.appendChild(h('div', { class: 'dica' })); dicaEl.hidden = false; dicaEl.textContent = t; const r = dicaEl.getBoundingClientRect(), b = e.currentTarget.getBoundingClientRect(), x = e.clientX || b.left + b.width / 2, y = e.clientY || b.top; dicaEl.style.left = Math.max(6, Math.min(innerWidth - r.width - 6, x + 12)) + 'px'; dicaEl.style.top = Math.max(6, y - r.height - 10) + 'px'; };
const esconde = () => { if (dicaEl) dicaEl.hidden = true; };
addEventListener('hashchange', esconde);
const comDica = t => ({ onpointermove: e => mostra(e, t), onpointerleave: esconde, onfocus: e => mostra(e, t), onblur: esconde });

/* ---------- Gráfico de linha em SVG ---------- */
const eixo = v => { const a = Math.abs(v) / 100, s = v < 0 ? '−' : ''; return a >= 1e6 ? s + dec(a / 1e6) + ' mi' : a >= 1000 ? s + dec(a / 1000) + ' mil' : s + dec(a, 0); };
/** rotulos: texto de cada ponto no eixo x; series: [{ nome, valores, cls }]; faixa: { de, ate, nome }; ref: { valor, nome }; dica(i) → texto. */
function grafLinha({ rotulos, series, faixa, ref, dica, aria }) {
  const W = innerWidth < 640 ? 330 : 430, H = 210, L = 54, R = 12, B = 26, T = 12, n = rotulos.length;
  const todos = [...series.flatMap(s => s.valores), ...(faixa ? [...faixa.de, ...faixa.ate] : []), ...(ref ? [ref.valor] : [])].filter(Number.isFinite);
  let lo = Math.min(0, ...todos), hi = Math.max(1, ...todos); if (hi === lo) hi = lo + 100;
  const p = 10 ** Math.floor(Math.log10((hi - lo) / 100)), step = ([1, 2, 2.5, 5, 10].map(m => m * p).find(s => (hi - lo) / 100 / s <= 5) || p * 10) * 100;
  lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
  const x = i => n === 1 ? L + (W - L - R) / 2 : L + (W - L - R) * i / (n - 1), y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
  const g = svg('svg', { class: 'graf linhas', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': aria });
  for (let v = lo; v <= hi + 1; v += step) g.append(svg('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: v === 0 && lo < 0 ? 'var(--tinta2)' : 'var(--linha)' }), svg('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, eixo(v)));
  const cada = Math.max(1, Math.ceil(n / (W < 400 ? 6 : 9)));
  rotulos.forEach((r, i) => { if (i % cada === 0 || i === n - 1 && n - 1 - Math.floor((n - 1) / cada) * cada > cada / 2) g.append(svg('text', { x: x(i), y: H - 7, 'text-anchor': i === 0 && n > 1 ? 'start' : i === n - 1 && n > 1 ? 'end' : 'middle' }, r)); });
  const caminho = v => v.map((a, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(a).toFixed(1)}`).join('');
  if (faixa) g.append(svg('path', { class: 'faixa', d: caminho(faixa.ate) + faixa.de.map((a, i) => i).reverse().map(i => `L${x(i).toFixed(1)} ${y(faixa.de[i]).toFixed(1)}`).join('') + 'Z' }));
  if (ref) g.append(svg('line', { class: 'ref', x1: L, x2: W - R, y1: y(ref.valor), y2: y(ref.valor) }), svg('text', { class: 'forte', x: L + 6, y: y(ref.valor) - 6 }, ref.nome));
  for (const s of series) { g.append(svg('path', { class: 'serie ' + (s.cls || ''), d: n > 1 ? caminho(s.valores) : `M${x(0) - 4} ${y(s.valores[0])}h8` })); if (s.pontos && n <= 36) s.valores.forEach((v, i) => g.append(svg('circle', { class: 'ponto ' + (s.cls || ''), cx: x(i), cy: y(v), r: 3.2 }))); }
  const slot = n > 1 ? (W - L - R) / (n - 1) : W - L - R;
  rotulos.forEach((_, i) => g.append(svg('rect', { x: x(i) - slot / 2, y: 0, width: slot, height: H - B, fill: 'transparent', tabindex: 0, 'aria-label': dica(i).replace(/\n/g, ', '), ...comDica(dica(i)) })));
  const leg = [...series.map(s => [s.nome, s.cls || '']), faixa && [faixa.nome, 'faixa'], ref && [ref.nome, 'ref']].filter(Boolean);
  return h('div', { class: 'pilha j' }, leg.length > 1 && h('div', { class: 'legenda' }, leg.map(([t, c]) => h('span', null, h('i', { class: 'pat-' + (c || 'serie') }), t))), g);
}

/* ---------- Formulários ---------- */
function editarBem(app, b) {
  const s = app.state;
  return janela(b ? 'Editar bem' : 'Incluir bem', h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, 'Use um valor realista de venda hoje, não o que você pagou. Para carro e moto, a tabela FIPE é uma boa referência; para imóvel, anúncios parecidos no mesmo bairro.'),
    campo('Nome', h('input', { name: 'n', required: true, maxlength: 60, value: b?.name || '', placeholder: 'Ex.: Apartamento, Carro' })),
    h('div', { class: 'grade' }, campo('Tipo', h('select', { name: 'k', value: b?.kind || 'imovel' }, Object.entries(C.TIPOS_BEM).map(([k, n]) => h('option', { value: k }, n)))), campo('Valor estimado', dinheiro('v', b?.value)))),
    { ok: b ? 'Salvar' : 'Incluir', onOk: f => {
      const v = lerValor(f.get('v'), 'Valor'), name = String(f.get('n') || '').trim().slice(0, 60); if (!name) throw new Error('Dê um nome ao bem.'); if (!v) throw new Error('Informe o valor estimado.');
      const n = { id: b?.id || uid(), name, kind: f.get('k'), value: v };
      if (b) Object.assign(b, n); else if (s.bens.length >= 50) throw new Error('O limite é de 50 bens.'); else s.bens.push(n);
      app.salvar(); toast(b ? 'Bem atualizado.' : 'Bem incluído no patrimônio.');
    } });
}
function informarSaldo(app, conta) {
  const s = app.state, atual = s.saldos.find(x => x.conta === conta), nova = !conta;
  return janela(nova ? 'Incluir outra conta' : `Saldo de ${conta}`, h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, nova ? 'Para contas que você não importa, uma poupança antiga ou dinheiro guardado em casa.' : 'Olhe o saldo no app do banco e informe aqui com a data. Os lançamentos importados depois dessa data entram na conta sozinhos.'),
    nova && campo('Nome', h('input', { name: 'n', required: true, maxlength: 80, placeholder: 'Ex.: Poupança Caixa' })),
    h('div', { class: 'grade' }, campo('Saldo', dinheiro('v', atual?.value), 'No vermelho? Use o sinal de menos, como -150,00.'), campo('Data do saldo', h('input', { type: 'date', name: 'd', required: true, max: hojeISO(), value: atual?.date || hojeISO() })))),
    { ok: 'Salvar', onOk: f => {
      const nome = nova ? String(f.get('n') || '').trim().slice(0, 80) : conta, v = lerValor(f.get('v'), 'Saldo', true), d = f.get('d');
      if (!nome) throw new Error('Dê um nome à conta.'); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error('Informe a data do saldo.');
      if (nova && C.caixa(s).some(c => c.conta === nome)) throw new Error('Já existe uma conta com esse nome.');
      s.saldos = [...s.saldos.filter(x => x.conta !== nome), { conta: nome, value: v, date: d }].slice(-30); app.salvar(); toast('Saldo salvo.');
    } });
}
function lancarMes(app) {
  const s = app.state, ate = C.mesAntes(F.mesLocal());
  return janela('Lançar um mês antigo', h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, 'Para ver a evolução desde antes de usar a Gaveta. Olhe extratos antigos e informe como estavam as contas no fim daquele mês. O mês atual é registrado sozinho.'),
    campo('Mês', h('input', { type: 'month', name: 'm', required: true, max: ate, value: ate })),
    h('div', { class: 'grade' }, campo('Investimentos', dinheiro('i')), campo('Dinheiro em conta', dinheiro('c')), campo('Bens', dinheiro('b')), campo('Dívidas', dinheiro('d')))),
    { ok: 'Lançar', onOk: f => {
      const ym = f.get('m'); if (!/^\d{4}-\d{2}$/.test(ym)) throw new Error('Escolha o mês.'); if (ym > ate) throw new Error('O mês atual é registrado sozinho. Escolha um mês anterior.');
      const n = { ym, invest: lerValor(f.get('i'), 'Investimentos'), caixa: lerValor(f.get('c'), 'Dinheiro em conta', true), bens: lerValor(f.get('b'), 'Bens'), dividas: lerValor(f.get('d'), 'Dívidas'), manual: true };
      if (!n.invest && !n.caixa && !n.bens && !n.dividas) throw new Error('Preencha pelo menos um valor.');
      s.snapshots = [...s.snapshots.filter(x => x.ym !== ym), n].sort((a, b) => a.ym.localeCompare(b.ym)).slice(-240); app.salvar(); toast(`${mesNome(ym)} lançado.`);
    } });
}
async function copiar(app) {
  const txt = C.planilha(F.summary, app.state);
  try { await navigator.clipboard.writeText(txt); toast('Copiado. Abra o Google Planilhas ou o Excel, clique na primeira célula e cole.'); }
  catch { if (await janela('Não deu para copiar', h('p', null, 'O navegador não deixou copiar. Você pode baixar um arquivo .tsv: ele abre no Excel e pode ser importado no Google Planilhas (Arquivo > Importar).'), { ok: 'Baixar arquivo' })) baixar('gaveta-meses.tsv', txt, 'text/tab-separated-values'); }
}

/* ---------- Tela Patrimônio ---------- */
function contaPat(app, p) {
  const linha = (sig, nome, valor, extra) => h('li', { class: sig === '=' ? 'total' : '' }, h('span', { class: 'sig', 'aria-hidden': 'true' }, sig), h('span', { class: 'nome' }, nome, extra && h('small', { class: 'mudo peq' }, extra)), h('strong', { class: 'num' }, brl(valor)));
  return h('ul', { class: 'conta-pat' },
    linha('+', 'Investimentos', p.invest, h('a', { href: '#carteira' }, (app.state.assets.length ? 'ver carteira' : 'cadastrar na carteira'))),
    linha('+', 'Dinheiro em conta', p.caixa, p.contas.length ? plural(p.contas.length, 'conta', 'contas') : 'nenhuma conta'),
    linha('+', 'Bens', p.bens, app.state.bens.length ? plural(app.state.bens.length, 'bem', 'bens') : 'imóvel, veículo'),
    linha('−', 'Dívidas', p.dividas, h('a', { href: '#ferramentas', onclick: e => { e.preventDefault(); app.ir('ferramentas', { ferramenta: 'dividas' }); } }, app.state.tools.debts.length ? 'ver dívidas' : 'cadastrar dívidas')),
    linha('=', termo('patrimonio-liquido', 'Patrimônio líquido'), p.liquido));
}
function blocoContas(app, p) {
  const s = app.state;
  const itens = p.contas.map(c => h('li', { class: 'linha item-lista' },
    h('div', { style: { flex: '1 1 200px' } }, h('strong', null, c.conta),
      h('p', { class: 'mudo peq' }, c.valor === null ? 'Sem saldo conhecido. Informe o saldo para a conta entrar no patrimônio.' : `${c.fonte === 'extrato' ? 'Saldo do extrato' : 'Saldo que você informou'} em ${dia(c.data)}: ${brl(c.base)}${c.depois ? `, ${c.depois > 0 ? 'mais' : 'menos'} ${brl(Math.abs(c.depois))} de lançamentos depois` : ''}.`)),
    h('strong', { class: 'num' + (c.valor < 0 ? ' erro-txt' : '') }, c.valor === null ? '—' : brl(c.valor)),
    h('button', { class: 'bt' + (c.valor === null ? ' pri' : ' txt'), 'aria-label': `Informar saldo de ${c.conta}`, onclick: () => informarSaldo(app, c.conta) }, 'Informar saldo'),
    !s.accounts.some(a => a.name === c.conta) && !s.imports.some(i => i.account === c.conta) && h('button', { class: 'bt txt perigo', 'aria-label': `Excluir ${c.conta}`, onclick: async () => { if (await confirmar(`Excluir ${c.conta}`, 'A conta sai do patrimônio. Seus lançamentos não mudam.', 'Excluir')) { s.saldos = s.saldos.filter(x => x.conta !== c.conta); app.salvar(); } } }, 'Excluir')));
  return folha('Dinheiro em conta', h('p', { class: 'mudo' }, 'Usamos o saldo que vem no extrato importado e somamos o que entrou e saiu depois dele. Cartão de crédito fica de fora: a fatura é paga pela conta, e as compras já aparecem nos gastos.'),
    itens.length ? h('ul', { class: 'pilha j' }, itens) : h('p', { class: 'mudo' }, 'Nenhuma conta ainda. Importe um extrato ou inclua o saldo à mão.'),
    h('div', null, h('button', { class: 'bt', onclick: () => informarSaldo(app) }, 'Incluir outra conta')));
}
function blocoBens(app) {
  const s = app.state;
  return folha('Bens', h('p', { class: 'mudo' }, 'Imóvel, carro, moto ou outro bem de valor. Eles contam no patrimônio, mas não pagam as contas do mês: para isso servem a reserva e os investimentos.'),
    s.bens.length ? h('ul', { class: 'pilha j' }, s.bens.map(b => h('li', { class: 'linha item-lista' }, h('div', { style: { flex: '1 1 200px' } }, h('strong', null, b.name), h('p', { class: 'mudo peq' }, C.TIPOS_BEM[b.kind])), h('strong', { class: 'num' }, brl(b.value)),
      h('button', { class: 'bt txt', 'aria-label': `Editar ${b.name}`, onclick: () => editarBem(app, b) }, 'Editar'),
      h('button', { class: 'bt txt perigo', 'aria-label': `Excluir ${b.name}`, onclick: async () => { if (await confirmar(`Excluir ${b.name}`, 'O bem sai do patrimônio. As fotos dos meses passados não mudam.', 'Excluir')) { s.bens = s.bens.filter(x => x !== b); app.salvar(); } } }, 'Excluir')))) : h('p', { class: 'mudo' }, 'Nenhum bem cadastrado.'),
    h('div', null, h('button', { class: 'bt', onclick: () => editarBem(app) }, 'Incluir bem')));
}
function blocoEvolucao(app) {
  const s = app.state, sr = C.serie(s.snapshots), ult = sr.at(-1), vis = sr.slice(-24);
  const lista = h('details', null, h('summary', null, `Fotos dos meses (${sr.length})`), h('ul', { class: 'pilha j' }, [...sr].reverse().map(x => h('li', { class: 'linha item-lista' },
    h('div', { style: { flex: '1 1 180px' } }, h('strong', null, mesNome(x.ym)), h('p', { class: 'mudo peq' }, x.manual ? 'Lançado à mão' : 'Registrado pelo app')), h('strong', { class: 'num' }, brl(x.total)),
    h('button', { class: 'bt txt perigo', 'aria-label': `Excluir a foto de ${mesNome(x.ym)}`, onclick: async () => { if (await confirmar(`Excluir ${mesNome(x.ym)}`, x.manual ? 'A foto deste mês sai do gráfico.' : 'A foto sai do gráfico. Se for o mês atual, o app tira outra na próxima vez que você abrir esta tela.', 'Excluir')) { s.snapshots = s.snapshots.filter(y => y.ym !== x.ym); app.salvar(); } } }, 'Excluir')))));
  return folha('Evolução do patrimônio',
    h('p', { class: 'mudo' }, 'Todo mês em que você abre esta tela, a Gaveta tira uma foto do patrimônio. Para ver o passado, lance meses antigos à mão.'),
    ult?.dif != null && h('p', { class: 'frase-media' }, ult.dif === 0 ? `Igual a ${mesNome(ult.ant).toLowerCase()}.` : `${sinal(ult.dif)}${ult.difPct != null ? ` (${ult.dif > 0 ? '+' : '−'}${dec(Math.abs(ult.difPct))}%)` : ''} em relação a ${mesNome(ult.ant).toLowerCase()}.`),
    sr.length > 1 ? grafLinha({ rotulos: vis.map(x => curto(x.ym)), series: [{ nome: 'Patrimônio líquido', valores: vis.map(x => x.total), pontos: true }], aria: `Patrimônio líquido em ${vis.length} meses`, dica: i => { const x = vis[i]; return `${mesNome(x.ym)}\n${brl(x.total)}${x.dif != null ? `\n${sinal(x.dif)}${x.difPct != null ? ` (${dec(x.difPct)}%)` : ''} no mês` : ''}`; } })
      : h('p', { class: 'nota' }, sr.length ? 'Há uma foto até agora. Volte no mês que vem ou lance meses antigos para ver a linha.' : 'Ainda não há fotos. Cadastre investimentos, saldos ou bens para começar.'),
    sr.length > 0 && tabela(['Mês', 'Patrimônio', 'Variação'], [...sr].reverse().map(x => [mesNome(x.ym), brl(x.total), x.dif == null ? '' : `${sinal(x.dif)}${x.difPct != null ? ` (${dec(x.difPct)}%)` : ''}`])),
    sr.length > 0 && lista,
    h('div', null, h('button', { class: 'bt', onclick: () => lancarMes(app) }, 'Lançar mês antigo')));
}
function blocoPoupanca(app) {
  const s = app.state, ms = F.months(s);
  if (!ms.length) return folha(termo('taxa-poupanca', 'Taxa de poupança'), h('p', { class: 'mudo' }, 'Importe um extrato para ver quanto da renda você guarda.'), h('div', null, h('a', { class: 'bt', href: '#importar' }, 'Importar extrato')));
  const ym = app.mes || ms.at(-1), sm = F.summary(s, ym), c = C.comparaPoupanca(F.summary, s, ym), fr = C.frasesPoupanca(c);
  const sel = h('select', { id: 'mes-poupanca', 'aria-label': 'Mês da taxa de poupança', value: ym, onchange: e => { app.mes = e.target.value; app.tela(); } }, [...ms].reverse().map(m => h('option', { value: m }, mesNome(m))));
  return folha(null, h('div', { class: 'linha' }, h('h2', null, termo('taxa-poupanca', 'Taxa de poupança')), h('span', { class: 'empurra' }, sel)),
    h('p', { class: 'frase' }, c.taxa === null ? 'Sem receita no mês' : `${dec(c.taxa, 0)}%`),
    c.taxa !== null && h('div', { class: 'medidor grande' }, h('i', { class: c.taxa < 0 ? 'passou' : '', style: { width: Math.max(0, Math.min(100, c.taxa)) + '%' } })),
    fr.map(t => h('p', null, t)),
    h('dl', { class: 'trio' }, [['Receitas', brl(sm.income)], ['Gastos', brl(sm.spend)], ['Sobra', brl(sm.surplus)]].map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b)))),
    h('p', { class: 'mudo peq' }, 'É a parte da renda que sobra depois dos gastos: (receitas − gastos) ÷ receitas. Quem ganha R$ 5.000 e gasta R$ 4.100 guarda R$ 900, ou 18%. Dinheiro aplicado conta como guardado; transferências entre contas não entram.'),
    tabela(['Mês', 'Receitas', 'Gastos', 'Taxa'], [...ms].reverse().map(m => { const x = F.summary(s, m), t = C.taxaPoupanca(x); return [mesNome(m), brl(x.income), brl(x.spend), t === null ? '—' : dec(t) + '%']; })));
}
function patrimonioTela(app, t) {
  const s = app.state, p = C.patrimonio(s), sr0 = C.serie(s.snapshots);
  if (C.registraMes(s, F.mesLocal(), p)) app.session.save(); // foto do mês: grava sem redesenhar
  const ult = sr0.length ? C.serie(s.snapshots).at(-1) : null;
  const vazio = !p.invest && !p.caixa && !p.bens && !p.dividas && !p.contas.length && !sr0.length;
  const abre = id => () => { const el = document.getElementById(id); el?.closest('details.ver-detalhes')?.setAttribute('open', ''); el?.scrollIntoView({ behavior: 'smooth' }); };
  return [cab(t, h('button', { class: 'bt', id: 'copiar-planilha', onclick: () => copiar(app) }, 'Copiar para planilha')),
    h('div', { class: 'pilha pat-tela' },
      vazio ? folha(null, h('p', { class: 'frase' }, `Seu patrimônio líquido é ${brl(p.liquido)}.`),
        h('p', { class: 'mudo' }, 'Cadastre investimentos, o saldo das contas ou um bem para começar. Todo mês a Gaveta tira uma foto do patrimônio e mostra se ele cresce.'),
        h('div', { class: 'linha' }, h('button', { class: 'bt pri', onclick: () => informarSaldo(app) }, 'Informar um saldo'), h('button', { class: 'bt', onclick: () => editarBem(app) }, 'Incluir bem')))
        : resumoTela({ rotulo: 'Patrimônio líquido', valor: brl(p.liquido), tom: p.liquido < 0 ? 'neg' : ult?.dif > 0 ? 'pos' : null,
          frase: ult?.dif != null ? `${ult.dif === 0 ? 'Igual a' : `${sinal(ult.dif)}${ult.difPct != null ? ` (${ult.dif > 0 ? '+' : '−'}${dec(Math.abs(ult.difPct))}%)` : ''} desde`} ${mesNome(ult.ant).toLowerCase()}.` : 'A variação aparece a partir da segunda foto mensal.',
          acoes: [['Ver a evolução', abre('pat-evolucao')], ['Contas e bens', abre('pat-contas')]] }),
      p.faltam.length > 0 && h('p', { class: 'nota aviso' }, `Falta o saldo de ${p.faltam.join(', ').replace(/, ([^,]*)$/, ' e $1')}. Informe em Dinheiro em conta para a conta ficar completa.`),
      verDetalhes('patrimonio', 'Ver a conta, a evolução e a poupança',
        h('div', { class: 'duas' },
          folha(null, h('p', { class: 'frase' }, `Seu patrimônio líquido é ${brl(p.liquido)}.`),
            h('p', { class: 'mudo' }, 'É tudo o que você tem (investimentos, dinheiro em conta e bens) menos tudo o que você deve. É a régua mais honesta da vida financeira: se ele cresce mês a mês, você está construindo algo, mesmo que o salário não mude.'),
            contaPat(app, p),
            ult?.dif != null && h('p', { class: 'mudo peq' }, `Variação desde ${mesNome(ult.ant).toLowerCase()}: ${sinal(ult.dif)}${ult.difPct != null ? ` (${dec(ult.difPct)}%)` : ''}.`)),
          h('div', { id: 'pat-evolucao' }, blocoEvolucao(app))),
        h('div', { class: 'duas' }, blocoPoupanca(app), h('div', { class: 'pilha', id: 'pat-contas' }, blocoContas(app, p), blocoBens(app))),
        folha(termo('independencia-financeira', 'Independência financeira'), h('p', null, 'Quanto você precisaria juntar para viver da renda dos investimentos, e em quanto tempo chega lá no ritmo de hoje.'), h('div', null, h('button', { class: 'bt pri', onclick: () => app.ir('independencia') }, 'Calcular a independência'))),
        h('p', { class: 'mudo peq' }, 'O botão Copiar para planilha copia, mês a mês, receitas, gastos, sobra, taxa de poupança e patrimônio, prontos para colar no Google Planilhas ou no Excel.')))];
}

/* ---------- Independência financeira ---------- */
function premissas(app) {
  const s = app.state, f = s.fire, tip = F.typical(s), p = C.patrimonio(s);
  const base = f.base, atual = base === 'invest' ? p.invest : base === 'liquido' ? p.liquido : f.atual ?? 0;
  return { gasto: f.gasto ?? tip.spend, inss: f.inss, taxa: f.taxa, base, atual, aporte: f.aporte ?? Math.max(0, tip.surplus), juro: f.juro, media: f.media, desvio: f.desvio, idade: f.idade, idadeMeta: f.idadeMeta, tip, p };
}
/** Topo da independência: quanto falta e em quanto tempo, no ritmo de hoje (os mesmos números de resultados()). */
function resumoFire(r, f) {
  const ano0 = new Date().getFullYear(), anos = r.meses != null ? Math.ceil(r.meses / 12) : null;
  const quando = r.meses === 0 ? 'Pelas suas premissas, você já chegou ao número.' : r.meses == null ? 'Com esses números, o patrimônio não chega lá em 100 anos.' : `No ritmo de hoje, chega lá em ${plural(anos, 'ano', 'anos')}, ${f.idade ? `aos ${f.idade + anos} anos` : `em ${ano0 + anos}`}.`;
  return resumoTela({ rotulo: 'Falta para a independência', tom: r.falta ? 'acc' : 'pos', valor: r.falta ? brl0(r.falta) : 'Já chegou',
    frase: `${quando} Número da independência: ${brl0(r.alvo)}; você tem ${dec(r.progresso * 100, 0)}% do caminho.` });
}
function resultados(r, f) {
  const ano0 = new Date().getFullYear(), anos = r.meses != null ? Math.ceil(r.meses / 12) : null, quando = a => f.idade ? `aos ${f.idade + a} anos` : `em ${ano0 + a}`;
  const out = [];
  out.push(folha(null, h('p', { class: 'frase' }, `Seu número da independência é ${brl0(r.alvo)}.`),
    h('p', null, `É quanto você precisaria ter investido para tirar ${dec(f.taxa / 100, 2)}% ao ano, cerca de ${brl0(Math.round(r.alvo * f.taxa / 10000 / 12))} por mês, e cobrir o gasto de ${brl0(f.gasto)}${f.inss ? `, já descontados ${brl0(f.inss)} do INSS` : ''}. A conta é simples: gasto de um ano ÷ ${dec(f.taxa / 100, 2)}%.`),
    h('div', { class: 'medidor grande', role: 'img', 'aria-label': `${dec(r.progresso * 100, 0)}% do caminho` }, h('i', { style: { width: r.progresso * 100 + '%' } })),
    h('p', { class: 'mudo' }, `Você tem ${brl0(f.atual)}, ${dec(r.progresso * 100, 0)}% do caminho.${r.falta ? ` Faltam ${brl0(r.falta)}.` : ''}`),
    h('p', { class: 'frase-media' }, r.meses === 0 ? 'Pelas suas premissas, você já chegou ao número.' : r.meses == null ? 'Com esses números, o patrimônio não chega lá em 100 anos. Aumente o aporte, reduza o gasto desejado ou revise o juro.' : `No ritmo de hoje, você chega lá em ${plural(anos, 'ano', 'anos')}, ${quando(anos)}.`)));
  const rot = r.linha.map((_, a) => f.idade ? String(f.idade + a) : String(ano0 + a)), sg = r.sorteio;
  out.push(folha('Projeção em reais de hoje', grafLinha({ rotulos: rot, aria: 'Projeção do patrimônio até a independência',
      series: [{ nome: 'Juro constante', valores: r.linha }], faixa: { de: sg.p10, ate: sg.p90, nome: '8 de cada 10 sorteios' }, ref: { valor: r.alvo, nome: 'Número da independência' },
      dica: i => `${f.idade ? `Aos ${f.idade + i} anos` : `Em ${ano0 + i}`}\nJuro constante: ${brl0(r.linha[i])}\nSorteios: de ${brl0(sg.p10[i])} a ${brl0(sg.p90[i])}` }),
    h('p', { class: 'mudo peq' }, 'Tudo está em ', termo('rentabilidade-real', 'reais de hoje'), ': o juro usado é o que sobra acima da ', termo('inflacao', 'inflação'), '. Assim, R$ 1 milhão no gráfico compra o mesmo que R$ 1 milhão compra hoje.'),
    tabela([f.idade ? 'Idade' : 'Ano', 'Juro constante', 'Sorteios (10%)', 'Sorteios (90%)'], rot.map((x, i) => [x, brl0(r.linha[i]), brl0(sg.p10[i]), brl0(sg.p90[i])]))));
  if (r.meses > 0) out.push(folha('Quanto custa esperar', h('p', { class: 'mudo' }, 'Se você só começar a guardar mais tarde, que aporte por mês chega ao número na mesma data? Durante a espera, o que você já tem continua rendendo, mas você não guarda nada.'),
    h('ul', { class: 'pilha j esperar' }, h('li', { class: 'linha item-lista' }, h('span', null, 'Começando hoje'), h('strong', { class: 'num empurra' }, `${brl0(f.aporte)} por mês`)),
      r.esperar.map(e => h('li', { class: 'linha item-lista' }, h('span', null, `Daqui a ${plural(e.anos, 'ano', 'anos')}`), h('strong', { class: 'num empurra' }, e.possivel ? `${brl0(e.aporte)} por mês` : 'não dá'), h('small', { class: 'mudo peq', style: { flexBasis: '100%' } }, e.possivel ? (e.extra ? `${brl0(e.extra)} a mais por mês.` : 'O mesmo aporte.') : 'A data em que você chegaria vem antes do fim da espera.')))),
    h('p', { class: 'mudo peq' }, 'É o efeito dos ', termo('juros-compostos', 'juros compostos'), ': o dinheiro guardado cedo rende por mais tempo, e o rendimento também passa a render.')));
  const hz = r.horizonte, ate = f.idade && f.idadeMeta > f.idade ? `até os ${f.idadeMeta} anos` : `em até ${hz} anos`, at = Math.min(hz, sg.anos);
  out.push(folha('Cenários com sorteio', h('p', { class: 'mudo' }, `Na vida real, o rendimento muda de um ano para o outro. O app sorteou 1.000 sequências de rendimentos, com média de ${dec(f.media / 100, 2)}% acima da inflação e variação típica de ${dec(f.desvio / 100, 2)}% por ano, e viu o que acontece com o seu plano.`),
    h('p', { class: 'frase-media' }, `Em ${dec(sg.chance * 100, 0)}% dos sorteios você chega ao número ${ate}.`),
    h('ul', { class: 'pilha j esperar' }, [['Cenário ruim', 'em 9 de cada 10 sorteios você teria pelo menos isso', sg.p10[at]], ['Cenário do meio', 'metade dos sorteios fica acima, metade abaixo', sg.p50[at]], ['Cenário bom', 'só 1 de cada 10 sorteios passa disso', sg.p90[at]]].map(([n, d, v]) => h('li', { class: 'linha item-lista' }, h('span', null, h('strong', null, n), h('small', { class: 'mudo peq', style: { display: 'block' } }, d)), h('strong', { class: 'num empurra' }, brl0(v))))),
    h('p', { class: 'mudo peq' }, `Valores ${f.idade && f.idadeMeta > f.idade ? `aos ${f.idadeMeta} anos` : `daqui a ${at} anos`}. São os percentis 10, 50 e 90. ${sg.anoChega.p50 != null ? `Na metade dos sorteios, você chega ao número em ${plural(sg.anoChega.p50, 'ano', 'anos')} ou menos.` : 'Em mais da metade dos sorteios, o número não é alcançado no período do gráfico.'}`)));
  return out;
}
function independencia(app, t) {
  const s = app.state, f0 = premissas(app), res = h('div', { class: 'pilha', 'aria-live': 'polite' }), topo = h('div', { class: 'pilha', 'aria-live': 'polite' }), err = h('div', { role: 'alert' });
  const ins = {
    gasto: dinheiro('gasto', f0.gasto, { id: 'fire-gasto' }), inss: dinheiro('inss', f0.inss, { id: 'fire-inss' }),
    taxa: h('input', { type: 'range', id: 'fire-taxa', min: 300, max: 500, step: 25, value: f0.taxa }),
    base: h('select', { id: 'fire-base', value: f0.base }, h('option', { value: 'invest' }, `Só os investimentos (${brl0(f0.p.invest)})`), h('option', { value: 'liquido' }, `Patrimônio líquido (${brl0(f0.p.liquido)})`), h('option', { value: 'manual' }, 'Outro valor')),
    atual: dinheiro('atual', f0.atual, { id: 'fire-atual' }), aporte: dinheiro('aporte', f0.aporte, { id: 'fire-aporte' }),
    juro: h('input', { id: 'fire-juro', inputmode: 'decimal', autocomplete: 'off', value: dec(f0.juro / 100, 2) }),
    idade: h('input', { id: 'fire-idade', type: 'number', min: 0, max: 110, inputmode: 'numeric', value: f0.idade || '', placeholder: 'Ex.: 30' }),
    idadeMeta: h('input', { id: 'fire-idade-meta', type: 'number', min: 0, max: 120, inputmode: 'numeric', value: f0.idadeMeta || '', placeholder: 'Ex.: 60' }),
    media: h('input', { id: 'fire-media', inputmode: 'decimal', autocomplete: 'off', value: dec(f0.media / 100, 2) }), desvio: h('input', { id: 'fire-desvio', inputmode: 'decimal', autocomplete: 'off', value: dec(f0.desvio / 100, 2) }),
  };
  const taxaTxt = h('strong', { class: 'num' });
  const le = () => {
    const idade = +ins.idade.value || 0, idadeMeta = +ins.idadeMeta.value || 0;
    if (idade < 0 || idade > 110 || idadeMeta < 0 || idadeMeta > 120) throw new Error('Idade: use um número entre 0 e 120.');
    return { gasto: ins.gasto.value.trim() ? lerValor(ins.gasto.value, 'Gasto mensal') : null, inss: lerValor(ins.inss.value, 'INSS'), taxa: +ins.taxa.value, base: ins.base.value, atual: lerValor(ins.atual.value, 'Patrimônio atual', true),
      aporte: ins.aporte.value.trim() ? lerValor(ins.aporte.value, 'Aporte mensal') : null, juro: lerPct(ins.juro.value, 'Juro real', -5, 15), media: lerPct(ins.media.value, 'Média do sorteio', -5, 15), desvio: lerPct(ins.desvio.value, 'Variação do sorteio', 0, 40), idade: Math.round(idade), idadeMeta: Math.round(idadeMeta) };
  };
  let tm;
  const calcula = (grava) => {
    taxaTxt.textContent = dec(+ins.taxa.value / 100, 2) + '% ao ano';
    let v; try { v = le(); err.replaceChildren(); } catch (x) { err.replaceChildren(h('p', { class: 'nota erro' }, x.message)); return; }
    const f = { ...v, gasto: v.gasto ?? f0.tip.spend, aporte: v.aporte ?? Math.max(0, f0.tip.surplus) };
    if (grava) { s.fire = { ...s.fire, gasto: v.gasto, inss: v.inss, taxa: v.taxa, base: v.base, atual: v.base === 'manual' ? v.atual : null, aporte: v.aporte, juro: v.juro, media: v.media, desvio: v.desvio, idade: v.idade, idadeMeta: v.idadeMeta }; app.session.save(); }
    if (!f.gasto) { topo.replaceChildren(folha(null, h('p', { class: 'nota' }, 'Informe o gasto mensal que você quer ter para calcular o número da independência.'))); res.replaceChildren(); return; }
    const r = C.independencia(f);
    topo.replaceChildren(resumoFire(r, f)); res.replaceChildren(...resultados(r, f));
  };
  ins.base.addEventListener('change', () => { const b = ins.base.value; if (b !== 'manual') ins.atual.value = reais(b === 'invest' ? f0.p.invest : f0.p.liquido); else ins.atual.focus(); calcula(true); });
  ins.atual.addEventListener('input', () => { ins.base.value = 'manual'; });
  for (const el of Object.values(ins)) { el.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => calcula(false), 250); }); if (el !== ins.base) el.addEventListener('change', () => { clearTimeout(tm); calcula(true); }); }
  const form = folha('Suas premissas',
    h('div', { class: 'grade' },
      campo('Gasto mensal desejado', ins.gasto, f0.tip.spend ? `O seu gasto típico é ${brl0(f0.tip.spend)} por mês (o valor do meio dos últimos meses). Mude para o padrão de vida que você quer ter.` : 'Quanto você quer gastar por mês, em reais de hoje.'),
      campo('Renda do INSS (opcional)', ins.inss, 'Confira em Meu INSS > Simular Aposentadoria. Ela reduz o gasto que os investimentos precisam cobrir.'),
      campo('Patrimônio de partida', ins.base, 'Imóvel em que você mora e carro não pagam as contas. Por isso o padrão é só os investimentos.'),
      campo('Valor de partida', ins.atual),
      campo('Aporte por mês', ins.aporte, f0.tip.surplus > 0 ? `A sua sobra típica é ${brl0(f0.tip.surplus)} por mês.` : 'Quanto você consegue guardar por mês.'),
      campo('Juro real por ano (%)', ins.juro, 'Rendimento acima da inflação. O juro real muda muito com o tempo e já foi negativo no Brasil, como em 2021.'),
      campo('Sua idade (opcional)', ins.idade), campo('Idade desejada (opcional)', ins.idadeMeta)),
    h('label', { class: 'campo' }, h('span', null, termo('regra-4', 'Taxa de retirada'), ' ', taxaTxt), ins.taxa),
    h('details', { class: 'fire-regua' }, h('summary', null, 'Por que 4%?'), h('p', { class: 'mudo peq' }, '4% é uma régua, não uma promessa. O número saiu de estudos feitos nos Estados Unidos, com ações e títulos americanos (William Bengen em 1994 e o estudo Trinity em 1998): quem retirou 4% no primeiro ano, corrigindo pela inflação, não ficou sem dinheiro em 30 anos na maior parte do histórico. O Brasil tem juros e inflação diferentes. Quanto menor a taxa, maior o número e maior a folga.')),
    h('details', null, h('summary', null, 'Ajustes do sorteio'), h('div', { class: 'grade' }, campo('Média do rendimento real (%)', ins.media), campo('Variação típica por ano (%)', ins.desvio, 'Quanto o rendimento costuma se afastar da média num ano. Carteira com ações varia mais; só renda fixa, bem menos.'))),
    err);
  calcula(false);
  return [cab(t, h('button', { class: 'bt txt', onclick: () => app.ir('patrimonio') }, 'Patrimônio'), h('button', { class: 'bt txt', onclick: () => app.ir('ferramentas') }, 'Todas as ferramentas')),
    h('div', { class: 'pilha pat-tela' },
      topo, form,
      verDetalhes('independencia', 'Ver o número, a projeção e os cenários',
        h('p', { class: 'mudo', style: { maxWidth: '72ch' } }, 'Independência financeira é ter dinheiro investido suficiente para que o rendimento pague o seu custo de vida, sem depender do salário. Trabalhar vira escolha. Aqui você vê quanto precisa juntar e em quanto tempo chega lá. Mude os números à vontade: nada muda nos seus lançamentos.'),
        res),
      avisoInvestimento('Simulação com premissas constantes.', { classe: 'rodape-fire' }))];
}

/* ---------- Visão geral: resumo do mês em frases ---------- */
export function blocoVisao(app) {
  const s = app.state; if (!s.tx.length || !app.mes) return null;
  const fr = C.frasesDoMes(F.summary, s, app.mes); if (!fr.length) return null;
  return h('section', { class: 'folha pilha' }, h('h2', null, 'Resumo do mês'), h('ul', { class: 'frases-mes' }, fr.map(t => h('li', null, t))),
    fr.some(t => t.includes('sua média')) && h('p', { class: 'mudo peq' }, 'A média de cada centro é o valor do meio dos meses anteriores: um mês fora da curva não a distorce.'),
    h('div', null, h('button', { class: 'bt', onclick: () => app.ir('patrimonio') }, 'Ver patrimônio e poupança')));
}
export const TELAS = { patrimonio: ['Patrimônio', patrimonioTela], independencia: ['Independência financeira', independencia] };
export const FERR = [['independencia', 'Independência financeira', 'Quanto juntar para viver de renda, em quanto tempo você chega lá e quanto custa esperar, com cenários sorteados.']];
export function avisos(app) { return []; }
