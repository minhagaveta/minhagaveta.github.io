// Tela "Imóvel, carro e grandes compras": SAC x Price, alugar ou comprar, consórcio, carro x aplicativo e horas de trabalho.
import { h, svg, brl, brl0, dec, plural, campo, tabela, barras, resumoTela, verDetalhes } from './ui.js';
import { parseMoney } from './parsers.js';
import { termo } from './glossario.js';
import { avisoInvestimento } from './legal.js';
import { taxaAtual, atualizarTaxas } from './taxas.js';
import * as C from './imovel-calc.js';

const TITULO = 'Imóvel, carro e grandes compras';
const ABAS = [['sacprice', 'SAC ou Price'], ['alugar', 'Alugar ou comprar'], ['consorcio', 'Consórcio'], ['carro', 'Carro ou aplicativo'], ['horas', 'Horas de trabalho']];
const cab = t => h('div', { class: 'cab' }, h('h1', null, t));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const reais = c => c ? (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
const p2 = n => dec(n, 2) + '%';
const meses = m => m < 12 ? plural(m, 'mês', 'meses') : m % 12 === 0 ? `${plural(m / 12, 'ano', 'anos')} (${m} meses)` : `${plural(m, 'mês', 'meses')} (${dec(m / 12)} anos)`;
const dl = pares => h('dl', { class: 'im-dl' }, pares.filter(Boolean).map(([t, d, nota]) => h('div', null, h('dt', null, t), h('dd', null, d), nota && h('dd', { class: 'mudo peq' }, nota))));
const cartao = (titulo, etiqueta, ...k) => h('article', { class: 'im-cartao pilha j' }, h('div', { class: 'linha' }, h('h3', null, titulo), etiqueta && h('span', { class: 'etiqueta neutra' }, etiqueta)), k);

// Dados guardados no cofre: últimas entradas de cada aba. A gravação espera o usuário parar de digitar.
const dados = app => (app.state.imovel ||= C.normaliza({}).imovel);
let tSalva; const guarda = app => { clearTimeout(tSalva); tSalva = setTimeout(() => { try { app.session.save(); } catch {} }, 1200); };
/** Rendimento líquido usado quando o campo fica em branco: CDI de hoje menos IR de 15%. */
const rendPadrao = () => C.rendLiquido(taxaAtual('cdi').valor);
const rendDe = v => v == null ? rendPadrao() : v;

/* ---------- Campos ---------- */
// spec: [chave, rótulo, tipo ('rs' | 'pct' | 'int' | 'dec'), dica, { min, max, neg, vazio, ph }]
const mostra = (tipo, v) => tipo === 'rs' ? reais(v) : v == null ? '' : tipo === 'int' ? String(v) : dec(v, 4);
function le(tipo, s, o = {}) {
  s = String(s ?? '').trim();
  if (!s) return 'vazio' in o ? o.vazio : 0;
  if (tipo === 'int') { s = s.replace(/\./g, ''); if (!/^\d+$/.test(s)) return undefined; const n = +s; return n >= (o.min ?? 0) && n <= (o.max ?? 1e6) ? n : undefined; }
  if (tipo === 'rs') { const c = parseMoney(s); return c != null && c >= 0 && c <= 1e12 ? c : undefined; }
  if (!/^[-−]?\d+([.,]\d+)?%?$/.test(s)) return undefined; // taxas com quantas casas quiser: 11,5 ou 0,9489
  const n = +s.replace('−', '-').replace(',', '.').replace('%', ''); if (n < 0 && !o.neg) return undefined;
  return n >= (o.min ?? (o.neg ? -50 : 0)) && n <= (o.max ?? 100) ? n : undefined;
}
/** Grade de campos ligada a um objeto do estado. `ler()` valida tudo e devolve a lista do que está errado; só grava se estiver tudo certo. */
function campos(alvo, specs) {
  const els = specs.map(([k, rotulo, tipo, dica, o = {}]) => ({ k, rotulo, tipo, o, el: h('input', { id: 'im-' + (o.id || k), inputmode: tipo === 'int' ? 'numeric' : 'decimal', autocomplete: 'off', value: mostra(tipo, alvo[k]), placeholder: o.ph || (tipo === 'rs' ? '0,00' : '') }), dica }));
  return {
    el: h('div', { class: 'grade' }, els.map(x => campo(x.rotulo, x.el, x.dica))),
    ler() { const erros = [], novo = {}; for (const x of els) { const v = le(x.tipo, x.el.value, x.o); if (v === undefined) erros.push(x.rotulo); else novo[x.k] = v; } if (!erros.length) Object.assign(alvo, novo); return erros; },
  };
}
/** Escolha entre opções (rádios grandes). */
const escolha = (nome, rotulo, opcoes, atual, muda) => h('div', { class: 'opcoes im-opcoes', role: 'radiogroup', 'aria-label': rotulo },
  opcoes.map(([v, n]) => h('label', null, h('input', { type: 'radio', name: 'im-' + nome, value: v, checked: v === atual, onchange: () => muda(v) }), n)));
const erroNota = erros => h('p', { class: 'nota erro' }, `Confira: ${erros.join(', ').toLowerCase()}. Use números como 1.250,00 ou 11,5.`);

/** Monta uma aba: o formulário redesenha o resultado a cada mudança. */
function aba(app, { form, calcula }) {
  const saida = h('div', { class: 'pilha', 'aria-live': 'polite' }), erro = h('div', { role: 'alert' });
  const roda = () => { const e = form.flatMap(f => f.ler ? f.ler() : []); if (e.length) { erro.replaceChildren(erroNota(e)); return; } erro.replaceChildren(); guarda(app); saida.replaceChildren(...[calcula()].flat(Infinity).filter(Boolean)); };
  return { roda, saida, erro, ligar: raiz => { raiz.addEventListener('input', e => { if (e.target.matches('input:not([type=radio])')) roda(); }); roda(); return raiz; } };
}

/* ---------- Gráfico de linhas ---------- */
const passoBom = v => { const p = 10 ** Math.floor(Math.log10(v || 1)); return [1, 2, 2.5, 5, 10].map(m => m * p).find(s => s >= v) || p * 10; };
const curto = v => Math.abs(v) >= 1e6 ? dec(v / 1e6) + ' mi' : Math.abs(v) >= 1000 ? dec(v / 1000) + ' mil' : dec(v, 0);
/** series: [{ nome, valores (centavos) }]; xTexto(k) diz o rótulo do ponto k; marcas: índices com rótulo no eixo. */
function grafico(series, { rotulo, xTexto, marcas }) {
  const W = innerWidth < 640 ? 330 : 520, H = 200, L = 52, B = 24, T = 10, R = 10, todos = series.flatMap(s => s.valores);
  const lo = Math.min(0, ...todos) / 100, hi = Math.max(1, ...todos) / 100, passo = passoBom((hi - lo) / 4), min = Math.floor(lo / passo) * passo, max = Math.ceil(hi / passo) * passo;
  const n = Math.max(1, ...series.map(s => s.valores.length - 1)), x = k => L + (W - L - R) * k / n, y = v => T + (H - T - B) * (1 - (v / 100 - min) / (max - min || 1));
  const g = svg('svg', { class: 'graf im-graf', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': rotulo });
  for (let v = min; v <= max + 1e-6; v += passo) g.append(svg('line', { x1: L, x2: W - R, y1: y(v * 100), y2: y(v * 100), stroke: 'var(--linha)' }), svg('text', { x: L - 8, y: y(v * 100) + 4, 'text-anchor': 'end' }, curto(v)));
  for (const k of marcas) g.append(svg('text', { x: x(k), y: H - 6, 'text-anchor': x(k) > W - 30 ? 'end' : 'middle' }, xTexto(k)));
  series.forEach((s, i) => g.append(svg('path', { d: s.valores.map((v, k) => `${k ? 'L' : 'M'}${x(k).toFixed(1)} ${y(v).toFixed(1)}`).join(''), fill: 'none', stroke: i ? 'var(--latao)' : 'var(--traco)', 'stroke-width': 2.4, 'stroke-linejoin': 'round', 'stroke-dasharray': i ? '7 4' : null })));
  return h('div', { class: 'pilha j' }, h('div', { class: 'legenda' }, series.map((s, i) => h('span', null, h('i', { class: i ? 'b' : null }), s.nome))), g);
}
/** Marcas do eixo em anos: até 6 rótulos. */
const marcasAnos = totalMeses => { const anos = Math.ceil(totalMeses / 12), p = [1, 2, 5, 10].find(s => anos / s <= 6) || 10, out = []; for (let a = p; a * 12 <= totalMeses; a += p) out.push(a * 12); return out; };

/* ---------- SAC ou Price ---------- */
const specsFin = () => [
  ['valor', 'Valor do imóvel (R$)', 'rs'], ['entrada', 'Entrada (R$)', 'rs', 'O que você paga à vista. O resto é financiado.'],
  ['juros', 'Juros ao ano (%)', 'pct', 'Taxa efetiva anual do contrato, como 11,5.'], ['prazo', 'Prazo em meses', 'int', '30 anos = 360 meses.', { min: 1, max: 600 }],
];
const specsEncargos = () => [
  ['mip', 'Seguro MIP no 1º mês (R$)', 'rs', 'Seguro de vida do contrato. Cai junto com o saldo devedor.'], ['dfi', 'Seguro DFI por mês (R$)', 'rs', 'Seguro contra danos no imóvel. Fica fixo.'], ['adm', 'Taxa de administração por mês (R$)', 'rs', 'Alguns bancos cobram, em geral uns R$ 25.'],
];
const finParams = (f, sistema, extra) => ({ pv: Math.max(0, f.valor - f.entrada), i: C.mensal(f.juros), n: f.prazo, sistema, mip: f.mip, dfi: f.dfi, adm: f.adm, ...(extra || {}) });

function sacprice(app) {
  const d = dados(app), f = d.fin, x = d.extra, form = campos(f, specsFin()), enc = campos(f, specsEncargos()), fx = campos(x, [['valor', 'Valor extra (R$)', 'rs', null, { id: 'xvalor' }], ['mes', 'A partir de que mês', 'int', 'Mês do pagamento extra, contado do início do contrato.', { min: 1, max: 600, id: 'xmes' }]]);
  const res = h('div', { class: 'pilha', 'aria-live': 'polite' }), A = aba(app, { form: [form, enc, fx], calcula: () => { res.replaceChildren(...resultadoExtra(f, x)); return resultadoSacPrice(f, x); } });
  const tipo = escolha('xtipo', 'Pagamento extra uma vez ou todo mês', [['unico', 'Uma vez só'], ['mensal', 'Todo mês, a partir desse mês']], x.tipo, v => { x.tipo = v; A.roda(); });
  const modo = escolha('xmodo', 'O que fazer com o pagamento extra', [['prazo', 'Reduzir o prazo (a parcela fica igual)'], ['parcela', 'Reduzir a parcela (o prazo fica igual)']], x.modo, v => { x.modo = v; A.roda(); });
  return A.ligar(h('div', { class: 'pilha' },
    folha('Os dados do financiamento', h('p', { class: 'mudo' }, 'Coloque os números da proposta do banco. O app calcula os dois sistemas de ', termo('amortizacao-financiamento', 'amortização'), ' mais usados no Brasil, lado a lado.'), form.el,
      h('details', { class: 'im-mais' }, h('summary', null, 'Seguros e taxa mensal (opcional)'), h('div', { class: 'pilha j' }, h('p', { class: 'mudo peq' }, 'Esses valores entram em todas as parcelas dos dois sistemas. Estão na simulação do banco.'), enc.el)), A.erro),
    A.saida,
    folha('E se eu pagar um valor a mais?', h('p', { class: 'mudo' }, 'Todo valor extra abate direto o saldo devedor. Como os juros de cada mês são calculados sobre o saldo, pagar antes economiza juros. Você escolhe se quer terminar antes ou pagar parcelas menores.'),
      fx.el, tipo, modo, res),
    verDetalhes('imovel-sacprice-explica', 'Qual a diferença entre SAC e Price?', explicaSacPrice())));
}
function resultadoSacPrice(f, x) {
  const pv = Math.max(0, f.valor - f.entrada);
  if (!pv) return folha('Resultado', h('p', { class: 'nota aviso' }, 'A entrada cobre todo o valor do imóvel, então não há nada para financiar.'));
  const sac = C.financiamento(finParams(f, 'sac')), pr = C.financiamento(finParams(f, 'price')), im = C.mensal(f.juros) * 100;
  const lado = (nome, id, r, etq) => cartao(termo(id, nome), etq, dl([['Primeira parcela', brl(r.primeira)], ['Última parcela', brl(r.ultima)], ['Total de juros', brl(r.juros)], ['Total pago', brl(r.pago), r.encargos ? `inclui ${brl(r.encargos)} de seguros e taxa` : null]]));
  const menosJuros = pr.juros - sac.juros, aMais = sac.primeira - pr.primeira, n = sac.linhas.length;
  const resumo = r => tabela(['Ano', 'Pago no ano', 'Juros', 'Amortização', 'Saldo no fim'], C.porAno(r.linhas).map(a => [`${a.ano}º ano`, brl(a.total), brl(a.juros), brl(a.amort), brl(a.saldo)]));
  return [resumoTela({ rotulo: 'Primeira parcela', valor: `SAC ${brl(sac.primeira)} · Price ${brl(pr.primeira)}`,
    frase: menosJuros > 0 ? `No SAC você paga ${brl0(menosJuros)} a menos de juros, mas a primeira parcela é ${brl0(aMais)} maior.` : 'Com esses números, os dois sistemas ficam praticamente iguais.' }),
  verDetalhes('imovel-sacprice', 'Ver juros, gráfico e tabela ano a ano', folha('Resultado',
    h('p', null, `Valor financiado: ${brl(pv)} (imóvel menos a entrada). Juros de ${p2(f.juros)} ao ano equivalem a ${dec(im, 3)}% ao mês, por ${meses(f.prazo)}.`),
    h('div', { class: 'duas im-lados' }, lado('SAC', 'sac', sac, sac.juros <= pr.juros ? 'Menos juros' : null), lado('Price', 'price', pr, 'Parcela fixa')),
    grafico([{ nome: 'SAC', valores: sac.linhas.map(l => l.total) }, { nome: 'Price', valores: pr.linhas.map(l => l.total) }], { rotulo: `Parcela mês a mês: no SAC começa em ${brl(sac.primeira)} e cai até ${brl(sac.ultima)}; no Price fica perto de ${brl(pr.primeira)}`, xTexto: k => `${(k + 1) / 12}º ano`, marcas: marcasAnos(n).map(m => m - 1) }),
    h('p', { class: 'mudo peq' }, 'Parcela de cada mês, com seguros e taxa. A linha cheia é o SAC e a tracejada é o Price.'),
    h('p', { class: 'nota' }, 'Os bancos costumam aceitar parcela de até 30% da renda (', termo('comprometimento-renda', 'comprometimento da renda'), '). Para a primeira parcela do SAC, isso pede renda de uns ', h('strong', null, brl0(sac.primeira / 0.3)), '; no Price, de uns ', h('strong', null, brl0(pr.primeira / 0.3)), '.'),
    h('div', { class: 'pilha j' }, h('p', { class: 'peq' }, h('strong', null, 'SAC, ano a ano')), resumo(sac), h('p', { class: 'peq' }, h('strong', null, 'Price, ano a ano')), resumo(pr))))];
}
function resultadoExtra(f, x) {
  if (!x.valor) return [h('p', { class: 'mudo peq' }, 'Coloque um valor extra para ver quanto de juros você economiza.')];
  if (!(f.valor > f.entrada)) return [];
  const r = ['sac', 'price'].map(s => [s, C.amortizacaoExtra(finParams(f, s, { extra: x.valor, extraTipo: x.tipo, extraMes: x.mes, modo: x.modo }))]);
  if (x.mes > r[0][1].base.meses) return [h('p', { class: 'nota aviso' }, `O contrato tem ${meses(r[0][1].base.meses)}. Escolha um mês dentro desse prazo.`)];
  const quando = x.tipo === 'mensal' ? `${brl(x.valor)} a mais todo mês a partir do ${x.mes}º mês` : `${brl(x.valor)} a mais no ${x.mes}º mês`;
  return [h('p', null, `Pagando ${quando}, e escolhendo ${x.modo === 'prazo' ? 'reduzir o prazo' : 'reduzir a parcela'}:`),
    h('div', { class: 'duas im-lados' }, r.map(([s, e]) => cartao(s === 'sac' ? 'No SAC' : 'No Price', null, dl([
      ['Economia de juros', h('span', { class: 'pos' }, brl(e.economia))],
      x.modo === 'prazo' ? ['Termina antes', e.mesesAMenos > 0 ? meses(e.mesesAMenos) : 'menos de 1 mês'] : ['Parcela depois do extra', brl(e.parcelaDepois), `antes era ${brl(e.parcelaAntes)}`],
      ['Total pago', brl(e.com.pago), `sem o extra: ${brl(e.base.pago)}`]])))),
    h('p', { class: 'mudo peq' }, 'Reduzir o prazo costuma economizar mais juros, porque o saldo some mais rápido. Reduzir a parcela dá mais folga no orçamento todo mês. Peça ao banco o valor exato antes de pagar: ele usa o saldo do dia.')];
}
const explicaSacPrice = () => folha('Qual a diferença entre SAC e Price?', h('ol', { class: 'passos-num' },
  h('li', null, 'Toda parcela tem duas partes: os juros do mês (sobre o que você ainda deve) e a amortização, que é a parte que de fato diminui a dívida.'),
  h('li', null, h('strong', null, 'SAC: '), 'a amortização é sempre igual. No começo você deve mais, então os juros são maiores e a parcela começa alta. Mês a mês o saldo cai, os juros caem e a parcela também.'),
  h('li', null, h('strong', null, 'Price: '), 'a parcela é fixa do começo ao fim (sem contar seguros e correção). No começo quase tudo é juros e a dívida diminui devagar, por isso o total de juros é maior. A parcela é o valor que, pelos ', termo('juros-compostos', 'juros compostos'), ', paga exatamente o ', termo('valor-presente', 'valor presente'), ' da dívida no prazo.'),
  h('li', null, 'Os juros do contrato vêm ao ano. O app transforma em taxa ao mês do jeito certo: 12% ao ano viram 0,949% ao mês, e não 1%.')),
  h('p', { class: 'nota aviso' }, 'É uma simulação. O banco usa o ', termo('cet', 'CET'), ' (custo efetivo total, que soma juros, seguros e tarifas) e, em muitos contratos, corrige o saldo pela ', termo('tr', 'TR'), ' todo mês. A TR não entra aqui. Compare sempre o CET das propostas.'));

/* ---------- Alugar ou comprar ---------- */
function alugar(app) {
  const d = dados(app), f = d.fin, a = d.alugar, rp = rendPadrao();
  const form = campos(f, specsFin().slice(0, 4)), fa = campos(a, [
    ['aluguel', 'Aluguel de um imóvel parecido (R$ por mês)', 'rs'], ['reajuste', 'Reajuste do aluguel ao ano (%)', 'pct', 'Costuma seguir a inflação, perto de 4% a 6%.', { neg: true }],
    ['valoriz', 'Valorização do imóvel ao ano (%)', 'pct', 'Quanto o imóvel sobe de preço por ano. Pode ser negativo.', { neg: true }],
    ['rend', 'Rendimento da aplicação ao ano (%)', 'pct', `Em branco: ${p2(rp)}, o CDI de hoje (${p2(taxaAtual('cdi').valor)}) menos 15% de IR.`, { neg: true, vazio: null, ph: dec(rp, 2) }],
    ['custos', 'Custos da compra (% do valor)', 'pct', 'ITBI, escritura e registro. Em geral de 3% a 5%.', { max: 50 }], ['anos', 'Comparar em quantos anos', 'int', 'De 1 a 50.', { min: 1, max: 50 }]]);
  const A = aba(app, { form: [form, fa], calcula: () => resultadoAlugar(f, a) });
  const sist = escolha('asis', 'Sistema do financiamento', [['price', 'Financiar pelo Price (parcela fixa)'], ['sac', 'Financiar pelo SAC (parcela cai)']], a.sistema, v => { a.sistema = v; A.roda(); });
  return A.ligar(h('div', { class: 'pilha' },
    folha('Os dois caminhos', h('p', { class: 'mudo' }, 'Quem compra dá a entrada, paga os custos de compra e as parcelas, e fica com o imóvel. Quem aluga investe a entrada e os custos, paga o aluguel e investe a diferença sempre que o aluguel sai mais barato que a parcela. Quando a parcela fica menor, é quem comprou que investe a diferença.'),
      form.el, sist, fa.el, h('p', { class: 'mudo peq' }, 'IPTU e condomínio ficam de fora porque costumam ser iguais nos dois caminhos. Os seguros e a taxa mensal da aba SAC ou Price entram nas parcelas.'), A.erro),
    A.saida, verDetalhes('imovel-alugar-explica', 'Ver como a conta é feita', explicaAlugar())));
}
function resultadoAlugar(f, a) {
  const rend = rendDe(a.rend), p = { valor: f.valor, entrada: f.entrada, custos: a.custos, sistema: a.sistema, i: C.mensal(f.juros), n: f.prazo, mip: f.mip, dfi: f.dfi, adm: f.adm, aluguel: a.aluguel, reajuste: a.reajuste, valoriz: a.valoriz, rend, anos: a.anos };
  if (!f.valor) return folha('Resultado', h('p', { class: 'nota aviso' }, 'Coloque o valor do imóvel.'));
  const r = C.alugarComprar(p), N = a.anos * 12, ganhou = r.ganha === 'comprar' ? 'comprar' : 'alugar e investir', perdeu = r.ganha === 'comprar' ? 'alugar e investir' : 'comprar';
  const anoDe = m => Math.ceil(m / 12);
  let virada;
  if (r.virada > 0) virada = r.ganha === 'comprar' ? `Comprar passa à frente no ${anoDe(r.virada)}º ano (mês ${r.virada}) e fica à frente até o fim do prazo.` : `Comprar chegou a ficar à frente, mas alugar e investir passa de novo no ${anoDe(r.virada)}º ano (mês ${r.virada}).`;
  else { const longo = C.alugarComprar({ ...p, anos: 50 }); virada = longo.ganha === 'comprar' && longo.virada > 0 ? `Alugar e investir fica à frente o tempo todo nesses ${plural(a.anos, 'ano', 'anos')}. Mantidas as premissas, comprar só passaria à frente no ${anoDe(longo.virada)}º ano.` : `Nesses ${plural(a.anos, 'ano', 'anos')}, ${ganhou} fica à frente o tempo todo.`; }
  const anuais = r.serie.filter(s => s.m % 12 === 0);
  return [resumoTela({ rotulo: r.ganha === 'comprar' ? 'Comprar fica à frente' : 'Alugar e investir fica à frente', valor: `${brl0(r.diferenca)} a mais`, tom: 'acc',
    frase: `Em ${plural(a.anos, 'ano', 'anos')}, com essas premissas, ${ganhou} termina com ${brl0(r.diferenca)} a mais do que ${perdeu}. Estimativa; confira.` }),
  verDetalhes('imovel-alugar', 'Ver os dois caminhos, o gráfico e a tabela', folha('Resultado',
    h('p', null, virada),
    h('div', { class: 'duas im-lados' },
      cartao('Comprando', r.ganha === 'comprar' ? 'Maior patrimônio' : null, dl([['Patrimônio no fim', h('strong', null, brl0(r.final.comprar))], ['O imóvel valeria', brl0(r.final.imovel)], ['Ainda faltaria pagar', brl0(r.final.saldo)], ['Investido com as sobras', brl0(r.final.comprar - r.final.imovel + r.final.saldo)], ['Custos da compra', brl0(r.custo), 'saem do bolso no início e não voltam']])),
      cartao('Alugando e investindo', r.ganha === 'alugar' ? 'Maior patrimônio' : null, dl([['Patrimônio no fim', h('strong', null, brl0(r.final.alugar))], ['Aplicação', `${p2(rend)} ao ano, líquido`], ['Aluguel no último mês', brl(r.serie.at(-1).aluguel)], ['Primeira parcela do financiamento', brl(r.fin.primeira)]]))),
    grafico([{ nome: 'Comprando', valores: [r.serie[0].comprar, ...anuais.map(s => s.comprar)] }, { nome: 'Alugando e investindo', valores: [r.serie[0].alugar, ...anuais.map(s => s.alugar)] }],
      { rotulo: `Patrimônio ano a ano. No fim: comprando ${brl0(r.final.comprar)}, alugando ${brl0(r.final.alugar)}`, xTexto: k => k === 0 ? 'hoje' : `${k}º`, marcas: [0, ...marcasAnos(N).map(m => m / 12)] }),
    h('p', { class: 'mudo peq' }, 'Patrimônio de cada caminho no fim de cada ano. Comprando: imóvel menos o que falta pagar, mais o que foi investido. Alugando: tudo o que foi investido.'),
    tabela(['Ano', 'Comprando', 'Alugando', 'Aluguel do mês', 'Parcela do mês'], anuais.map(s => [`${s.m / 12}º`, brl0(s.comprar), brl0(s.alugar), brl(s.aluguel), brl(s.parcela)])),
    h('p', { class: 'nota' }, 'Mude as premissas e veja o resultado virar: o que mais pesa costuma ser a valorização do imóvel, o rendimento da aplicação e o aluguel comparado ao preço. A conta não decide por você: comprar traz a segurança de não precisar mudar; alugar traz liberdade para mudar de bairro ou cidade.')))];
}
const explicaAlugar = () => folha('Como a conta é feita', h('ol', { class: 'passos-num' },
  h('li', null, 'Os dois caminhos gastam o mesmo dinheiro por mês: o maior valor entre a parcela e o aluguel. Assim a comparação é justa.'),
  h('li', null, 'O aluguel sobe uma vez por ano pelo reajuste. O imóvel valoriza um pouco todo mês. A aplicação rende ', termo('juros-compostos', 'juros compostos'), ' pela taxa líquida (padrão: ', termo('cdi', 'CDI'), ' menos 15% de IR).'),
  h('li', null, 'Os custos de compra (', termo('itbi', 'ITBI'), ', escritura e registro) saem do bolso de quem compra no início. Quem aluga investe esse mesmo valor.'),
  h('li', null, 'Depois que o financiamento acaba, quem comprou passa a investir o valor do aluguel que não paga.'),
  h('li', null, 'Não entram: manutenção e reformas do imóvel, corretagem, imposto sobre a venda, multa de mudança e a correção do saldo pela TR.')),
  avisoInvestimento());

/* ---------- Consórcio ou financiamento ---------- */
function consorcio(app) {
  const c = dados(app).consorcio, rp = rendPadrao();
  const fc = campos(c, [['carta', 'Valor do bem / carta de crédito (R$)', 'rs'], ['adm', 'Taxa de administração total (%)', 'pct', 'O total do contrato, não por mês. Em geral de 10% a 25%.', { id: 'cadm' }], ['fundo', 'Fundo de reserva (%)', 'pct', 'Costuma ser de 1% a 3%. O que sobrar pode voltar no fim do grupo.', { max: 50 }],
    ['prazo', 'Prazo do consórcio (meses)', 'int', null, { min: 1, max: 600, id: 'cprazo' }], ['contemplacao', 'Mês provável da contemplação', 'int', 'Ninguém garante o mês: depende de sorteio ou de lance.', { min: 1, max: 600 }], ['lance', 'Lance do próprio bolso (R$)', 'rs', 'Opcional. Pago no mês da contemplação; diminui as parcelas que faltam.']]);
  const ff = campos(c, [['juros', 'Juros do financiamento ao ano (%)', 'pct', 'Para carro, perto de 20% a 30% ao ano.', { max: 1000, id: 'cjuros' }], ['prazoFin', 'Prazo do financiamento (meses)', 'int', null, { min: 1, max: 600 }], ['entradaFin', 'Entrada do financiamento (R$)', 'rs'],
    ['rend', 'Rendimento da aplicação ao ano (%)', 'pct', `Em branco: ${p2(rp)}, o CDI de hoje menos 15% de IR.`, { neg: true, vazio: null, ph: dec(rp, 2), id: 'crend' }]]);
  const A = aba(app, { form: [fc, ff], calcula: () => resultadoConsorcio(c) });
  return A.ligar(h('div', { class: 'pilha' },
    folha('Consórcio', h('p', { class: 'mudo' }, 'No ', termo('consorcio', 'consórcio'), ' um grupo de pessoas paga parcelas todo mês e, a cada mês, algumas recebem a carta de crédito para comprar o bem, por sorteio ou por lance. Não há juros, mas há a taxa de administração e a espera.'), fc.el),
    folha('Financiamento e aplicação', h('p', { class: 'mudo' }, 'Para comparar: o mesmo valor financiado pelo sistema Price, e a opção de guardar a parcela do consórcio numa aplicação até juntar o valor e comprar à vista.'), ff.el, A.erro),
    A.saida, verDetalhes('imovel-consorcio-explica', 'O que saber antes', explicaConsorcio())));
}
function resultadoConsorcio(c) {
  if (!c.carta) return folha('Resultado', h('p', { class: 'nota aviso' }, 'Coloque o valor do bem.'));
  if (c.contemplacao > c.prazo) return folha('Resultado', h('p', { class: 'nota aviso' }, 'O mês da contemplação precisa estar dentro do prazo do consórcio.'));
  const r = C.consorcio({ ...c, i: C.mensal(c.juros), rend: rendDe(c.rend) }), k = r.cons, f = r.fin, g = r.guardar;
  const custos = [{ nome: 'Consórcio', valor: k.custo, texto: brl0(k.custo), dica: `Consórcio: ${brl(k.custo)} de taxas` }, { nome: 'Financiamento', valor: f.custo, texto: brl0(f.custo), dica: `Financiamento: ${brl(f.custo)} de juros` }];
  return [resumoTela({ rotulo: 'Custo além do valor do bem', valor: `Consórcio ${brl0(k.custo)} · Financiamento ${brl0(f.custo)}`,
    frase: f.custo > k.custo ? `O financiamento custa ${brl0(f.custo - k.custo)} a mais, em troca de ter o bem já no primeiro mês. No consórcio, a espera estimada é de ${meses(k.recebe)}, e nesse tempo pode haver aluguel ou outro gasto.` : `Com esses números o consórcio sai ${brl0(k.custo - f.custo)} mais caro que o financiamento. Confira a taxa de administração.` }),
  verDetalhes('imovel-consorcio', 'Ver parcelas, prazos e a opção de guardar', folha('Resultado',
    h('div', { class: 'im-tres' },
      cartao('Consórcio', 'Sem juros, com espera', dl([['Parcela', brl(k.parcela), k.lance && k.parcelaDepois !== k.parcela ? `depois do lance: ${brl(k.parcelaDepois)}` : null], ['Total pago', brl(k.total)], ['Custo além do bem', brl(k.custo), `${brl(k.admValor)} de taxa de administração e ${brl(k.fundoValor)} de fundo de reserva`], ['Recebe o bem', `no ${k.recebe}º mês`, `até lá terá pago ${brl(k.antesDeReceber)}`]])),
      cartao('Financiamento', 'Recebe na hora', dl([['Parcela', brl(f.parcela)], ['Total pago', brl(f.total), f.entrada ? `inclui a entrada de ${brl(f.entrada)}` : null], ['Custo além do bem', brl(f.custo), 'juros'], ['Recebe o bem', 'no 1º mês']])),
      cartao('Guardar e comprar à vista', null, dl([['Guardando por mês', brl(g.parcela), 'o mesmo da parcela do consórcio'], ['Junta o valor em', g.meses ? meses(g.meses) : 'mais de 50 anos'], ['Total guardado do bolso', g.meses ? brl(g.total) : '-', 'o resto vem do rendimento']]))),
    h('p', { class: 'peq' }, h('strong', null, 'Custo além do valor do bem')), barras(custos)))];
}
const explicaConsorcio = () => folha('O que saber antes', h('ul', { class: 'im-lista' },
  h('li', null, 'Contemplação é quando você é sorteado ou ganha pelo lance e recebe a carta para comprar o bem. Pode ser no primeiro mês ou no último.'),
  h('li', null, 'Lance é um valor que você oferece adiantado para ser contemplado antes. Quem oferece mais ganha.'),
  h('li', null, 'A carta de crédito costuma ser corrigida uma vez por ano por um índice (como o INCC para imóveis ou o IPCA). As parcelas sobem junto. Isso não entra nesta simulação.'),
  h('li', null, 'No financiamento, compare o ', termo('cet', 'CET'), ' (custo efetivo total), que soma juros, seguros e tarifas. A taxa de juros sozinha não mostra tudo.')),
  avisoInvestimento());

/* ---------- Carro próprio ou aplicativo ---------- */
function carro(app) {
  const c = dados(app).carro, rp = rendPadrao();
  const fc = campos(c, [['valor', 'Valor do carro (R$)', 'rs', 'Quanto ele vale hoje, pela tabela FIPE.', { id: 'cvalor' }], ['deprec', 'Perda de valor ao ano (%)', 'pct', 'Em geral perto de 10% ao ano.'], ['ipva', 'IPVA (% do valor)', 'pct', 'Varia por estado: de 1% a 4%.', { max: 20 }],
    ['seguro', 'Seguro por ano (R$)', 'rs'], ['manut', 'Manutenção e revisões por ano (R$)', 'rs', 'Inclua pneus, óleo e licenciamento.'], ['estac', 'Estacionamento por mês (R$)', 'rs'],
    ['km', 'Quilômetros rodados por mês', 'int', null, { min: 0, max: 100000 }], ['kml', 'Consumo (km por litro)', 'dec', null, { min: 0.1, max: 100 }], ['litro', 'Preço do litro (R$)', 'rs'],
    ['rend', 'Rendimento do dinheiro ao ano (%)', 'pct', `Em branco: ${p2(rp)}, o CDI de hoje menos 15% de IR.`, { neg: true, vazio: null, ph: dec(rp, 2), id: 'carrend' }]]);
  const fa = campos(c, [['appKm', 'Preço médio da corrida por km (R$)', 'rs', 'Divida o valor de algumas corridas pelos km.'], ['appMensal', 'Ou o gasto por mês com corridas (R$)', 'rs']]);
  const A = aba(app, { form: [fc, fa], calcula: () => resultadoCarro(c) });
  const modo = escolha('appmodo', 'Como calcular o aplicativo', [['km', 'Pelos km rodados × preço por km'], ['mensal', 'Por um valor mensal que eu informo']], c.appModo, v => { c.appModo = v; A.roda(); });
  return A.ligar(h('div', { class: 'pilha' },
    folha('Ter um carro', h('p', { class: 'mudo' }, 'O custo de um carro vai além da gasolina. Ele perde valor todo ano, paga imposto e seguro, e o dinheiro parado nele deixa de render. Isso se chama ', termo('custo-oportunidade', 'custo de oportunidade'), '.'), fc.el),
    folha('Andar de aplicativo ou táxi', modo, fa.el, A.erro), A.saida));
}
function resultadoCarro(c) {
  const r = C.carro({ ...c, rend: rendDe(c.rend) }), km = c.km, porKm = v => km ? `${brl(v / km)} por km` : null;
  return [resumoTela({ rotulo: 'Custo por mês', valor: `Carro ${brl(r.total)} · Aplicativo ${brl(r.app)}`,
    frase: r.total === r.app ? 'Com essas premissas, os dois custam o mesmo.' : `Com essas premissas, ${r.maisBarato === 'carro' ? 'o carro próprio' : 'o aplicativo'} sai ${brl0(Math.abs(r.diferenca))} mais barato por mês, ou ${brl0(Math.abs(r.diferenca) * 12)} por ano.` }),
  verDetalhes('imovel-carro', 'Ver para onde vai o dinheiro do carro', folha('Resultado',
    h('div', { class: 'duas im-lados' },
      cartao('Carro próprio', r.maisBarato === 'carro' ? 'Mais barato aqui' : null, dl([['Custo por mês', h('strong', null, brl(r.total)), porKm(r.total)], ['Só os gastos fixos', brl(r.fixo), 'existem mesmo com o carro parado']])),
      cartao('Aplicativo', r.maisBarato === 'app' ? 'Mais barato aqui' : null, dl([['Custo por mês', h('strong', null, brl(r.app)), porKm(r.app)], ['Diferença', brl(Math.abs(r.diferenca)), r.diferenca > 0 ? 'o aplicativo custa mais' : r.diferenca < 0 ? 'o carro custa mais' : 'iguais']]))),
    r.equilibrio != null && c.appModo === 'km' && h('p', { class: 'nota' }, `Ponto de equilíbrio: rodando mais de ${plural(r.equilibrio, 'km', 'km')} por mês, o carro próprio passa a sair mais barato que o aplicativo. Abaixo disso, o aplicativo sai mais barato.`),
    h('p', { class: 'peq' }, h('strong', null, 'Para onde vai o dinheiro do carro, por mês')),
    barras(r.itens.filter(x => x.valor > 0).map(x => ({ nome: x.nome, valor: x.valor, texto: brl(x.valor) }))),
    h('p', { class: 'mudo peq' }, 'A perda de valor e o rendimento perdido são calculados sobre o valor de hoje. Não entram multas, pedágio, financiamento do carro e a comodidade de cada opção.')))];
}

/* ---------- Horas de trabalho ---------- */
function horas(app) {
  const x = dados(app).horas;
  const fh = campos(x, [['preco', 'Preço da compra (R$)', 'rs', null, { id: 'hpreco' }], ['salario', 'Seu salário líquido por mês (R$)', 'rs', 'O que cai na conta, depois dos descontos.'], ['horas', 'Horas trabalhadas no mês', 'dec', '44 horas por semana dão cerca de 176 horas no mês. Conte também o tempo de deslocamento, se quiser.', { min: 1, max: 744, id: 'hhoras' }]]);
  const A = aba(app, { form: [fh], calcula: () => {
    if (!x.salario) return folha('Resultado', h('p', { class: 'nota aviso' }, 'Coloque o seu salário líquido.'));
    const r = C.horasTrabalho(x), hd = x.horas / C.DIAS_UTEIS_MES;
    return [resumoTela({ rotulo: 'Custa em trabalho', valor: `${dec(r.horas, 1)} horas`, frase: `Isso custa ${dec(r.horas, 1)} horas de trabalho, cerca de ${dec(r.dias, 1)} ${r.dias >= 0.95 && r.dias < 1.05 ? 'dia' : 'dias'} de trabalho.` }),
      verDetalhes('imovel-horas', 'Ver a hora de trabalho e a parte do salário', dl([['Sua hora de trabalho vale', brl(r.valorHora)], ['Dias de trabalho', dec(r.dias, 1), `dias de ${dec(hd, 1)} horas`], ['Parte do salário do mês', `${dec(r.meses * 100, 1)}%`]]),
      h('p', { class: 'mudo peq' }, 'Pensar no preço em horas ajuda a decidir se a compra vale o esforço. Não é para deixar de comprar: é para comprar sabendo quanto custou.'))];
  } });
  return A.ligar(h('div', { class: 'pilha' }, folha('Quantas horas de trabalho isso custa?', h('p', { class: 'mudo' }, 'Troque o preço em reais pelo tempo que você trabalha para pagar por ele.'), fh.el, A.erro), A.saida));
}

/* ---------- Tela ---------- */
const FUN = { sacprice, alugar, consorcio, carro, horas };
function tela(app, t) {
  const k0 = ABAS.some(([k]) => k === app.params.aba) ? app.params.aba : 'sacprice';
  atualizarTaxas().then(ok => { if (ok && location.hash === '#imovel' && !document.querySelector('dialog[open]')) app.tela(); }); // uma busca por dia, no máximo
  const corpo = h('div', { class: 'im-corpo' }), botoes = [];
  const mostraAba = k => { app.params = { ...app.params, aba: k }; botoes.forEach(b => b.setAttribute('aria-selected', String(b.dataset.k === k))); corpo.replaceChildren(FUN[k](app)); };
  const lista = h('div', { class: 'abas im-abas', role: 'tablist', 'aria-label': 'Calculadoras' }, ABAS.map(([k, n]) => { const b = h('button', { type: 'button', role: 'tab', id: 'im-aba-' + k, 'data-k': k, onclick: () => mostraAba(k) }, n); botoes.push(b); return b; }));
  mostraAba(k0);
  return [cab(t), h('div', { class: 'pilha' }, lista, corpo, h('footer', { class: 'im-rodape pilha j' }, h('p', null, h('strong', null, 'Simulação educativa com premissas constantes. Confira as condições reais com o banco.')), h('p', { class: 'mudo peq' }, `Rendimento padrão das aplicações: CDI de ${p2(taxaAtual('cdi').valor)} ao ano (${taxaAtual('cdi').reserva ? 'último valor guardado no app' : 'Banco Central'}, ${taxaAtual('cdi').data.split('-').reverse().join('/')}) menos 15% de IR. Conteúdo educativo, não é recomendação de investimento.`)))];
}

export const TELAS = { imovel: [TITULO, tela] };
export const FERR = [
  ['imovel', 'Financiamento SAC ou Price', 'Compare as parcelas e os juros dos dois sistemas e veja quanto economiza pagando um valor a mais.', { aba: 'sacprice' }],
  ['imovel', 'Alugar ou comprar?', 'Compare o patrimônio de quem compra e de quem aluga e investe a diferença, com as suas premissas.', { aba: 'alugar' }],
  ['imovel', 'Consórcio ou financiamento?', 'Custo total, parcela e quando você recebe o bem em cada caminho.', { aba: 'consorcio' }],
  ['imovel', 'Carro próprio ou aplicativo?', 'Quanto custa ter um carro por mês e por km, comparado às corridas.', { aba: 'carro' }],
  ['imovel', 'Quantas horas de trabalho isso custa?', 'Troque o preço de uma compra pelas horas e dias de trabalho que ela pede.', { aba: 'horas' }],
];
export function avisos() { return []; }
export function blocoVisao() { return null; }
