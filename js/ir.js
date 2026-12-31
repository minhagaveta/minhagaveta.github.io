// Tela "IR das ações": operações, DARF do mês, prejuízo a compensar e informe para a declaração. Tudo calculado no aparelho.
import { h, brl, dia, mesNome, plural, toast, campo, janela, confirmar, tabela, resumoTela, verDetalhes } from './ui.js';
import { parseMoney } from './parsers.js';
import { termo } from './glossario.js';
import * as I from './ir-calc.js';

const cab = (t, ...a) => h('div', { class: 'cab' }, h('h1', null, t), a.some(Boolean) && h('div', { class: 'acoes' }, a.filter(Boolean)));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const reais = c => c ? (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
const dinheiro = (name, c, p = {}) => h('input', { name, inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', value: reais(c), ...p });
const lerValor = (v, rotulo) => { const s = String(v ?? '').trim(); if (!s) return 0; const n = parseMoney(s); if (n == null || n < 0) throw new Error(`${rotulo}: informe um valor como 1.250,00.`); return n; };
const hoje = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const sinal = c => c > 0 ? `lucro de ${brl(c)}` : c < 0 ? `prejuízo de ${brl(-c)}` : 'zero';
const dados = s => ({ trades: s.trades, events: s.events, ir: s.ir });
export const AVISO_FIXO = 'Estimativa feita no seu aparelho. Confira no ReVar ou com um contador antes de pagar ou declarar. Não cobre opções, termo, aluguel de ações nem venda a descoberto.';
const GLOS = { comum: ['swing-trade', 'Operações comuns'], day: ['day-trade', 'Day trade'], fii: ['fii', 'Fundos imobiliários'] };

/* ---------- Importação ---------- */
let previa = null; // arquivo lido, esperando confirmação
async function receber(app, f) {
  try { const r = await I.lerArquivo(new Uint8Array(await f.arrayBuffer())); previa = { ...r, file: f.name.slice(0, 160), dono: app.session }; app.params = { ...app.params, erro: '' }; }
  catch (e) { previa = null; app.params = { ...app.params, erro: `${f.name}: ${e.message}` }; }
  app.tela();
}
function desfazer(app, id) {
  const s = app.state, n = s.trades.length; s.trades = s.trades.filter(t => t.imp !== id); s.ir.imports = s.ir.imports.filter(i => i.id !== id);
  app.salvar(); toast(`${plural(n - s.trades.length, 'operação removida', 'operações removidas')}.`);
}
function revisar(app) {
  const s = app.state, linhas = I.marcaRepetidas(s.trades, previa.trades), novas = linhas.filter(t => !t.dup), dup = linhas.length - novas.length, { ign, bad } = previa;
  const ambiguos = [...new Set(novas.map(t => t.ticker).filter(t => I.ambiguo(t) && !s.ir.cls[t]))];
  const importa = () => {
    const id = crypto.randomUUID(); s.trades.push(...novas.map(({ dup: _, ...t }) => ({ ...t, id: crypto.randomUUID(), imp: id }))); s.trades.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
    s.ir.imports.push({ id, file: previa.file, at: new Date().toISOString(), count: novas.length }); previa = null;
    const ano = novas.reduce((a, t) => t.date > a ? t.date : a, '').slice(0, 4); if (ano) app.params = { ano };
    app.salvar(); toast(`${plural(novas.length, 'operação importada', 'operações importadas')}.`, false, { rotulo: 'Desfazer', fn: () => desfazer(app, id) });
  };
  return folha(`Revise antes de importar: ${previa.file}`,
    h('p', null, novas.length ? `Encontrei ${plural(novas.length, 'operação nova', 'operações novas')} de ações, units, ETFs, BDRs e fundos imobiliários.` : 'Nenhuma operação nova neste arquivo.'),
    dup > 0 && h('p', { class: 'nota' }, `${plural(dup, 'operação já estava no app e não será repetida', 'operações já estavam no app e não serão repetidas')}.`),
    (ign.opcoes || ign.termo || ign.outros) > 0 && h('p', { class: 'nota aviso' }, `Ignorei ${[ign.opcoes && plural(ign.opcoes, 'linha de opções', 'linhas de opções'), ign.termo && plural(ign.termo, 'linha de termo', 'linhas de termo'), ign.outros && plural(ign.outros, 'linha de outro mercado', 'linhas de outros mercados')].filter(Boolean).join(', ')}. O app não calcula o imposto dessas operações.`),
    bad > 0 && h('p', { class: 'nota aviso' }, `${plural(bad, 'linha sem data, quantidade ou valor válido foi ignorada', 'linhas sem data, quantidade ou valor válido foram ignoradas')}.`),
    ambiguos.length > 0 && h('p', { class: 'nota' }, `${ambiguos.join(', ')} ${ambiguos.length > 1 ? 'terminam' : 'termina'} em 11 e pode ser fundo imobiliário, ETF ou unit. Depois de importar, confira a classe em Posição atual: ela muda a alíquota.`),
    h('p', { class: 'mudo peq' }, 'A planilha da B3 não traz corretagem nem emolumentos. Se quiser, informe depois o custo de cada nota em Custos da nota.'),
    novas.length > 0 && h('ul', { class: 'ir-ops' }, novas.slice(0, 30).map(opItem)), novas.length > 30 && h('p', { class: 'mudo peq' }, `E mais ${plural(novas.length - 30, 'operação', 'operações')}.`),
    h('div', { class: 'linha' }, h('button', { class: 'bt pri', id: 'ir-confirma', disabled: !novas.length, onclick: importa }, novas.length ? `Importar ${plural(novas.length, 'operação', 'operações')}` : 'Nada para importar'), h('button', { class: 'bt txt', onclick: () => { previa = null; app.tela(); } }, 'Descartar arquivo')));
}
const opItem = t => h('li', { class: 'item-lista' }, h('span', { class: 'ir-lado ' + (t.side === 'V' ? 'v' : 'c') }, t.side === 'V' ? 'Venda' : 'Compra'),
  h('span', { class: 'ir-op' }, h('strong', null, t.ticker), h('small', { class: 'mudo' }, `${dia(t.date)}, ${t.qty.toLocaleString('pt-BR')} a ${brl(Math.round(t.value / t.qty))}${t.inst ? ', ' + t.inst : ''}`)), h('strong', { class: 'num' }, brl(t.value)));

/* ---------- Formulários ---------- */
function novaOperacao(app) {
  const s = app.state, tks = [...new Set(s.trades.map(t => t.ticker))], insts = [...new Set(s.trades.map(t => t.inst).filter(Boolean))];
  return janela('Nova operação', h('div', { class: 'pilha' },
    h('div', { class: 'grade' }, campo('Data do negócio', h('input', { type: 'date', name: 'date', required: true, value: hoje(), max: hoje() })), campo('Tipo', h('select', { name: 'side' }, h('option', { value: 'C' }, 'Compra'), h('option', { value: 'V' }, 'Venda'))),
      campo('Código', h('input', { name: 'ticker', required: true, maxlength: 8, list: 'ir-tks', autocapitalize: 'characters', placeholder: 'PETR4' }), 'O F do fracionário pode ficar de fora.'),
      campo('Quantidade', h('input', { name: 'qty', required: true, inputmode: 'numeric', pattern: '[0-9.]+', placeholder: '100' })), campo('Preço por ação', dinheiro('price', 0)),
      campo('Custos da operação', dinheiro('fees', 0), 'Corretagem e emolumentos. Pode deixar em branco.'), campo('Corretora', h('input', { name: 'inst', maxlength: 80, list: 'ir-insts' }))),
    h('datalist', { id: 'ir-tks' }, tks.map(t => h('option', { value: t }))), h('datalist', { id: 'ir-insts' }, insts.map(t => h('option', { value: t })))),
    { ok: 'Salvar operação', onOk: f => {
      const ticker = I.normTicker(f.get('ticker')), qty = Number(String(f.get('qty')).replace(/\./g, '')), price = lerValor(f.get('price'), 'Preço'), fees = lerValor(f.get('fees'), 'Custos');
      if (!ticker) throw new Error('Código inválido. Use o código de negociação, como PETR4, BOVA11 ou AAPL34. Opções e termo não são calculados.');
      if (!Number.isSafeInteger(qty) || qty < 1) throw new Error('Quantidade: informe um número inteiro, como 100.');
      if (!price) throw new Error('Informe o preço por ação.');
      if (!f.get('date')) throw new Error('Informe a data.');
      s.trades.push({ id: crypto.randomUUID(), date: f.get('date'), side: f.get('side') === 'V' ? 'V' : 'C', ticker, qty, value: Math.round(price * qty), fees, inst: String(f.get('inst') || '').trim().slice(0, 80) });
      s.trades.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0); app.params = { ano: f.get('date').slice(0, 4) }; app.salvar(); toast('Operação salva.');
    } });
}
function custosNota(app) {
  const s = app.state, notas = [...new Map(s.trades.map(t => [t.date + '|' + t.inst, [t.date, t.inst]])).values()].sort((a, b) => a[0] < b[0] ? 1 : -1).slice(0, 200);
  if (!notas.length) return toast('Ainda não há operações.', true);
  return janela('Custos da nota', h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, 'A nota de corretagem traz o total de custos do dia: corretagem, emolumentos e taxa de liquidação. O app divide esse total entre as operações da nota, na proporção do valor de cada uma. Os custos entram no preço médio das compras e saem do valor das vendas.'),
    campo('Nota (dia e corretora)', h('select', { name: 'nota' }, notas.map(([d, i], k) => h('option', { value: k }, `${dia(d)}${i ? ' – ' + i : ''}`)))), campo('Custo total da nota', dinheiro('total', 0))),
    { ok: 'Dividir custos', onOk: f => {
      const [d, inst] = notas[+f.get('nota')], total = lerValor(f.get('total'), 'Custo'), ops = s.trades.filter(t => t.date === d && t.inst === inst), parte = I.rateia(ops.map(t => t.value), total);
      ops.forEach((t, k) => { t.fees = parte[k]; }); app.salvar(); toast(`Custos divididos entre ${plural(ops.length, 'operação', 'operações')}.`);
    } });
}
function novoEvento(app) {
  const s = app.state, tks = [...new Set(s.trades.map(t => t.ticker))].sort(), tipo = h('select', { name: 'kind' }, Object.entries(I.EVENTOS).map(([k, n]) => h('option', { value: k }, n)));
  const dica = h('p', { class: 'nota', 'aria-live': 'polite' }), custo = campo('Custo por ação informado pela empresa', dinheiro('unitCost', 0), 'Está no aviso da empresa ou no informe da B3.');
  const ajusta = () => { const k = tipo.value; custo.hidden = k !== 'bonificacao'; dica.textContent = { desdobramento: 'Cada ação vira mais ações. Ex.: de 1 para 2: quem tinha 100 passa a ter 200. O custo total continua o mesmo e o preço médio cai pela metade.', grupamento: 'Várias ações viram uma. Ex.: de 10 para 1: quem tinha 100 passa a ter 10. O custo total continua o mesmo e o preço médio sobe.', bonificacao: 'A empresa dá ações novas. Ex.: 10 novas para cada 100: quem tinha 100 ganha 10. As novas entram com o custo informado pela empresa.' }[k]; };
  tipo.addEventListener('change', ajusta); ajusta();
  return janela('Desdobramento, grupamento ou bonificação', h('div', { class: 'pilha' }, h('div', { class: 'grade' }, campo('Tipo', tipo), campo('Código', h('input', { name: 'ticker', required: true, list: 'ir-tks2', maxlength: 8 })), campo('Data (a partir de quando vale)', h('input', { type: 'date', name: 'date', required: true })),
    campo('De (quantidade antes)', h('input', { name: 'from', inputmode: 'numeric', required: true, value: '1' }), 'Na bonificação: para cada quantas ações'), campo('Para (quantidade depois)', h('input', { name: 'to', inputmode: 'numeric', required: true, value: '2' }), 'Na bonificação: quantas ações novas'), custo),
    dica, h('datalist', { id: 'ir-tks2' }, tks.map(t => h('option', { value: t })))),
    { ok: 'Salvar', onOk: f => {
      const ticker = I.normTicker(f.get('ticker')), from = +f.get('from'), to = +f.get('to'), kind = f.get('kind');
      if (!ticker) throw new Error('Código inválido.'); if (!f.get('date')) throw new Error('Informe a data.');
      if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from < 1 || to < 1) throw new Error('Use números inteiros maiores que zero.');
      if (kind === 'desdobramento' && to <= from) throw new Error('No desdobramento, a quantidade depois é maior que a de antes.');
      if (kind === 'grupamento' && to >= from) throw new Error('No grupamento, a quantidade depois é menor que a de antes.');
      s.events.push({ id: crypto.randomUUID(), date: f.get('date'), ticker, kind, from, to, unitCost: kind === 'bonificacao' ? lerValor(f.get('unitCost'), 'Custo') : 0 }); app.salvar(); toast('Evento salvo.');
    } });
}
function prejuizoAnterior(app) {
  const s = app.state, p = s.ir.prej;
  return janela('Prejuízo de anos anteriores', h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, 'Se você teve prejuízo antes da primeira operação registrada aqui e ainda não compensou, informe o saldo de cada grupo. Ele está na sua última declaração, na parte de renda variável, no mês de dezembro.'),
    campo('Operações comuns (ações, units, ETFs, BDRs)', dinheiro('comum', p.comum)), campo('Day trade', dinheiro('day', p.day)), campo('Fundos imobiliários', dinheiro('fii', p.fii))),
    { ok: 'Salvar', onOk: f => { s.ir.prej = { comum: lerValor(f.get('comum'), 'Operações comuns'), day: lerValor(f.get('day'), 'Day trade'), fii: lerValor(f.get('fii'), 'Fundos imobiliários') }; app.salvar(); toast('Prejuízo anterior salvo.'); } });
}
const copiar = async texto => { try { await navigator.clipboard.writeText(texto); toast('Texto copiado.'); } catch { toast('Não consegui copiar. Selecione o texto e copie.', true); } };

/* ---------- Blocos da tela ---------- */
function cartaoMes(app, m) {
  const s = app.state, atrasado = m.darf && !m.pago && m.venc < hoje(), grupos = Object.keys(I.GRUPOS).filter(g => m.res[g] || m.comp[g]);
  const marca = h('input', { type: 'checkbox', checked: m.pago, id: 'pago-' + m.ym, onchange: e => { const set = new Set(s.ir.paid); e.target.checked ? set.add(m.ym) : set.delete(m.ym); s.ir.paid = [...set].sort(); app.salvar(); } });
  return h('li', { class: 'ir-mes folha pilha j' + (m.darf && !m.pago ? ' pendente' : '') },
    h('div', { class: 'linha' }, h('h3', null, mesNome(m.ym)), h('span', { class: 'empurra etiqueta' + (m.darf ? '' : ' neutra') }, m.darf ? m.pago ? 'Pago' : atrasado ? 'Vencido' : 'A pagar' : m.carryOut ? 'Acumula' : 'Sem DARF')),
    h('dl', { class: 'ir-dl' },
      m.vendas.acoes > 0 && h('div', null, h('dt', null, 'Vendas de ações'), h('dd', null, brl(m.vendas.acoes))),
      m.lucroIsento > 0 && h('div', null, h('dt', null, termo('isencao-20mil', 'Lucro isento')), h('dd', null, brl(m.lucroIsento))),
      grupos.map(g => h('div', null, h('dt', null, termo(...GLOS[g])), h('dd', null, sinal(m.res[g]), m.comp[g] > 0 && h('small', { class: 'mudo' }, ` (${brl(m.comp[g])} compensado)`)))),
      m.irDevido > 0 && h('div', null, h('dt', null, 'Imposto do mês'), h('dd', null, brl(m.irDevido))),
      m.irrf.usado > 0 && h('div', null, h('dt', null, termo('dedo-duro', 'IR retido descontado')), h('dd', null, `−${brl(m.irrf.usado)}`)),
      m.carryIn > 0 && h('div', null, h('dt', null, 'Trazido de meses anteriores'), h('dd', null, brl(m.carryIn))),
      h('div', { class: 'forte' }, h('dt', null, termo('darf', 'DARF a pagar')), h('dd', null, brl(m.darf)))),
    !grupos.length && !m.lucroIsento && h('p', { class: 'mudo peq' }, m.vendas.acoes || m.vendas.fii || m.vendas.comum ? 'Vendas sem lucro nem prejuízo.' : 'Só compras neste mês: compras não pagam imposto.'),
    m.isento && m.vendas.acoes > 0 && m.lucroIsento > 0 && h('p', { class: 'mudo peq' }, 'Vendas de ações até R$ 20 mil no mês: o lucro com ações não paga imposto.'),
    grupos.some(g => m.res[g] < 0) && h('p', { class: 'mudo peq' }, `O prejuízo fica guardado para abater lucros futuros do mesmo grupo. Guardado até agora: ${brl(m.prej.comum + m.prej.day + m.prej.fii)}.`),
    m.carryOut > 0 && h('p', { class: 'mudo peq' }, `${brl(m.carryOut)} de imposto ficam para depois: abaixo de R$ 10 não se paga DARF; o valor soma com o dos próximos meses.`),
    m.darf > 0 && h('p', { class: atrasado && !m.pago ? 'nota erro' : 'peq' }, `Vence em ${dia(m.venc)}, código 6015.${atrasado && !m.pago ? ' Passou do prazo: o Sicalc da Receita calcula a multa e os juros.' : ''}`),
    m.darf > 0 && h('label', { class: 'marca-linha' }, marca, 'Já paguei este DARF'));
}
function posicoes(app, r) {
  const s = app.state;
  if (!r.pos.length) return h('p', { class: 'mudo' }, 'Nenhum ativo em carteira pelas operações registradas.');
  return [h('ul', { class: 'pilha j' }, r.pos.map(p => {
    const c = I.classeDe(p.ticker, s.ir.cls);
    return h('li', { class: 'item-lista ir-pos' }, h('span', { class: 'ir-op' }, h('strong', null, p.ticker), h('small', { class: 'mudo' }, `${p.qty.toLocaleString('pt-BR')} ${p.qty === 1 ? 'unidade' : 'unidades'}, `, termo('preco-medio', 'preço médio'), ` ${brl(Math.round(p.cost / p.qty))}`)),
      h('strong', { class: 'num' }, brl(Math.round(p.cost))),
      I.ambiguo(p.ticker) ? h('select', { 'aria-label': `Classe de ${p.ticker}`, id: 'cls-' + p.ticker, value: c, onchange: e => { s.ir.cls[p.ticker] = e.target.value; app.salvar(); toast(`${p.ticker} agora conta como ${I.CLASSES[e.target.value]}.`); } }, ['fii', 'etf', 'unit'].map(k => h('option', { value: k }, I.CLASSES[k])))
        : h('span', { class: 'chip' }, I.CLASSES[c]));
  })),
  r.pos.some(p => I.ambiguo(p.ticker)) && h('p', { class: 'mudo peq' }, 'Códigos com final 11 podem ser fundo imobiliário (20% de imposto), ETF (15%) ou unit, um pacote de ações de uma empresa (15%, como ações). O app sugere FII; troque se for outra coisa. Por cautela, o app não aplica a isenção de R$ 20 mil às units, porque a Receita cita só ações; confirme com um contador.'),
  tabela(['Ativo', 'Quantidade', 'Preço médio', 'Custo total'], r.pos.map(p => [p.ticker, p.qty.toLocaleString('pt-BR'), brl(Math.round(p.cost / p.qty)), brl(Math.round(p.cost))]))];
}
function declaracao(app, r, ano) {
  const s = app.state, pos = I.posicaoEm(dados(s), `${ano}-12-31`), antes = new Map(I.posicaoEm(dados(s), `${+ano - 1}-12-31`).map(p => [p.ticker, p])), ra = I.resumoAno(r, ano);
  const bens = pos.map(p => ({ p, txt: I.discriminacao(p, s.ir.cls), antes: antes.get(p.ticker)?.cost || 0 }));
  const vendidos = [...antes.values()].filter(p => !pos.some(x => x.ticker === p.ticker));
  const mesesTxt = ra.meses.map(m => `${mesNome(m.ym)}: operações comuns ${sinal(m.res.comum)}; day trade ${sinal(m.res.day)}; fundos imobiliários ${sinal(m.res.fii)}; IR retido ${brl(m.irrf.comum + m.irrf.day)}; DARF ${m.darf ? brl(m.darf) + (m.pago ? ' (pago)' : ' (não marcado como pago)') : 'sem DARF'}.`);
  const texto = [`Declaração de ${+ano + 1} (ano-calendário ${ano}) – estimativa da Gaveta`, '', 'BENS E DIREITOS (situação em 31/12):', ...bens.map(b => `- ${b.txt} Em 31/12/${+ano - 1}: ${brl(b.antes)}. Em 31/12/${ano}: ${brl(b.p.cost)}.`), ...vendidos.map(p => `- ${p.ticker}: vendido durante ${ano}. Em 31/12/${+ano - 1}: ${brl(p.cost)}. Em 31/12/${ano}: R$ 0,00.`),
    '', `LUCRO ISENTO COM AÇÕES (vendas até R$ 20 mil no mês): ${brl(ra.lucroIsento)}`, '', 'RENDA VARIÁVEL, MÊS A MÊS:', ...mesesTxt, '',
    `Prejuízo a compensar em 31/12/${ano}: operações comuns ${brl(ra.prej.comum)}; day trade ${brl(ra.prej.day)}; fundos imobiliários ${brl(ra.prej.fii)}.`, ra.irrfSobra ? `IR retido na fonte que sobrou no ano: ${brl(ra.irrfSobra)}.` : '', '', AVISO_FIXO].filter((x, i, a) => x !== '' || a[i - 1] !== '').join('\n');
  return folha(`Declaração de ${+ano + 1} (ano ${ano})`,
    h('p', { class: 'mudo' }, 'O que você precisa levar para a declaração anual. Os textos são sugestões: confira com o informe de rendimentos da corretora e com o da B3, que trazem também o CNPJ de cada empresa ou fundo.'),
    h('h3', null, termo('bens-direitos', 'Bens e Direitos'), ` em 31/12/${ano}`),
    bens.length ? h('ul', { class: 'pilha j' }, bens.map(b => h('li', { class: 'ir-bem' }, h('p', null, b.txt), h('p', { class: 'mudo peq' }, `Situação em 31/12/${+ano - 1}: ${brl(b.antes)}. Em 31/12/${ano}: ${brl(b.p.cost)}.`)))) : h('p', { class: 'mudo' }, `Nenhum ativo em 31/12/${ano}.`),
    vendidos.length > 0 && h('p', { class: 'mudo peq' }, `Vendidos durante o ano (informe com valor zero em 31/12/${ano}): ${vendidos.map(p => p.ticker).join(', ')}.`),
    h('h3', null, 'Lucro isento'), h('p', null, ra.lucroIsento ? `${brl(ra.lucroIsento)} de lucro com ações em meses com vendas de até R$ 20 mil. Vai em rendimentos isentos e não tributáveis.` : 'Nenhum lucro isento com ações neste ano.'),
    h('h3', null, 'Renda variável, mês a mês'),
    ra.meses.length ? tabela(['Mês', 'Comuns', 'Day trade', 'FII', 'IR retido', 'DARF'], ra.meses.map(m => [mesNome(m.ym), brl(m.res.comum), brl(m.res.day), brl(m.res.fii), brl(m.irrf.comum + m.irrf.day), brl(m.darf)])) : h('p', { class: 'mudo' }, 'Nenhuma operação neste ano.'),
    h('p', { class: 'peq' }, `Prejuízo a compensar em 31/12/${ano}: operações comuns ${brl(ra.prej.comum)}, day trade ${brl(ra.prej.day)}, fundos imobiliários ${brl(ra.prej.fii)}.`),
    ra.irrfSobra > 0 && h('p', { class: 'peq' }, `${brl(ra.irrfSobra)} de IR retido na fonte não foram usados nos DARFs do ano e podem ser compensados na declaração.`),
    h('div', { class: 'linha' }, h('button', { class: 'bt', id: 'ir-copiar', onclick: () => copiar(texto) }, 'Copiar texto para a declaração')));
}
function comoPagar() {
  return folha('Como emitir e pagar o DARF', h('p', { class: 'mudo' }, 'O app calcula o valor, mas não gera a guia. Você emite em um destes dois serviços oficiais da Receita:'),
    h('ol', { class: 'passos-num' },
      h('li', null, 'ReVar (calculadora da Receita com dados da B3): entre no site da Receita com a conta gov.br, abra Meu Imposto de Renda e procure Renda Variável. Ele já traz as suas operações; confira os números com os do app e gere o DARF com código de barras e PIX.'),
      h('li', null, 'Sicalc (para preencher à mão): no site da Receita, procure Sicalc Web. Escolha pessoa física, informe o código 6015, o mês de apuração (o mês das vendas) e o valor. Se passou do prazo, o Sicalc calcula sozinho a multa e os juros.'),
      h('li', null, 'Pague no app do banco pelo código de barras ou PIX até o vencimento e volte aqui para marcar o mês como pago.')),
    h('p', { class: 'mudo peq' }, 'O vencimento é o último dia útil do mês seguinte ao das vendas. O app desconta fins de semana e feriados nacionais de data fixa; feriados móveis, como Carnaval e Sexta-feira Santa, podem antecipar o dia. Em 31 de dezembro os bancos não atendem ao público: pague antes.'));
}
function novidades() {
  return h('details', { class: 'folha' }, h('summary', null, h('strong', null, 'O que mudou em 2026 (Lei 15.270/2025)')),
    h('div', { class: 'pilha j', style: { marginTop: '10px' } },
      h('p', null, 'Desde janeiro de 2026, quem ganha até R$ 5 mil por mês de salário não paga imposto na fonte; entre R$ 5 mil e R$ 7.350 o desconto diminui aos poucos.'),
      h('p', null, 'Dividendos acima de R$ 50 mil por mês pagos pela mesma empresa à mesma pessoa têm 10% retidos na fonte. Abaixo disso, continuam sem retenção.'),
      h('p', null, 'Quem tem renda acima de R$ 600 mil no ano passa a ter um imposto mínimo, de até 10%, apurado na declaração de 2027. A regra do imposto sobre a venda de ações, mostrada nesta tela, não mudou.'),
      h('p', { class: 'mudo peq' }, 'Resumo informativo. Fonte: Lei 15.270, de 26 de novembro de 2025.')));
}

/* ---------- Tela ---------- */
function impostos(app, t) {
  const s = app.state, dono = app.session; if (previa && previa.dono !== dono) previa = null;
  const inp = h('input', { type: 'file', id: 'ir-arquivo', class: 'vh', accept: '.xlsx,.csv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/octet-stream', 'aria-label': 'Planilha de Negociação da B3', onchange: e => { const f = e.target.files[0]; if (f) receber(app, f); } });
  const btImp = h('button', { class: 'bt pri', onclick: () => inp.click() }, 'Importar negociações'), btNova = h('button', { class: 'bt', onclick: () => novaOperacao(app) }, 'Nova operação');
  const aviso = h('p', { class: 'nota aviso' }, AVISO_FIXO), erro = app.params.erro && h('p', { class: 'nota erro', role: 'alert' }, app.params.erro);
  if (previa) return [cab(t), h('div', { class: 'pilha' }, aviso, revisar(app))];
  const ondeAchar = folha('Onde achar a planilha', h('ol', { class: 'passos-num' },
    h('li', null, 'Entre na Área do Investidor da B3 (investidor.b3.com.br) com a conta gov.br.'), h('li', null, 'Abra Extratos e depois Negociação. Escolha o período, de preferência desde a sua primeira compra.'), h('li', null, 'Baixe em Excel e importe aqui. Ao importar de novo um período repetido, o app não duplica as operações.')),
    h('p', { class: 'mudo peq' }, 'Quer ver antes como funciona? ', h('a', { href: 'exemplos/negociacao-b3-exemplo.csv', download: 'negociacao-b3-exemplo.csv' }, 'Baixe a planilha de exemplo'), ', com dados fictícios, e importe.'));
  if (!s.trades.length) return ligar([cab(t, btNova, btImp), inp, h('div', { class: 'pilha' }, aviso, erro,
    folha(null, h('div', { class: 'vazio' }, h('h2', null, 'Calcule o imposto das suas vendas na bolsa'), h('p', null, 'Importe a planilha de Negociação da B3 ou lance as operações à mão. O app calcula o ', termo('preco-medio', 'preço médio'), ', o ', termo('darf', 'DARF'), ' de cada mês, o prejuízo que pode ser ', termo('compensacao-prejuizo', 'compensado'), ' e o informe para a declaração.'),
      h('div', { class: 'linha' }, h('button', { class: 'bt pri', onclick: () => inp.click() }, 'Escolher a planilha'), h('button', { class: 'bt', onclick: () => novaOperacao(app) }, 'Lançar à mão')))),
    ondeAchar, regras(), novidades())]);

  const r = I.apura(dados(s)), anos = [...new Set([...s.trades.map(x => x.date.slice(0, 4)), hoje().slice(0, 4)])].sort();
  const ano = anos.includes(app.params.ano) ? app.params.ano : (s.trades.some(x => x.date.startsWith(hoje().slice(0, 4))) ? hoje().slice(0, 4) : s.trades.at(-1).date.slice(0, 4));
  const ra = I.resumoAno(r, ano), meses = ra.meses.filter(m => m.ops || m.darf || m.carryIn);
  const sel = h('select', { id: 'ir-ano', 'aria-label': 'Ano', value: ano, onchange: e => { app.params = { ano: e.target.value }; app.tela(); } }, [...anos].reverse().map(a => h('option', { value: a }, a)));
  const pend = ra.meses.filter(m => m.darf && !m.pago), frase = pend.length ? `${brl(ra.aPagar)} em ${plural(pend.length, 'DARF a pagar', 'DARFs a pagar')} em ${ano}.` : ra.darf ? `Todos os DARFs de ${ano} estão marcados como pagos.` : `Nenhum DARF a pagar em ${ano} pelas operações registradas.`;
  const ops = s.trades.filter(x => x.date.startsWith(ano)), evs = s.events.filter(e => e.date.startsWith(ano));
  const avisosVenda = r.avisos.filter(a => a.date.startsWith(ano));
  const ymHoje = hoje().slice(0, 7), mHoje = ra.meses.find(m => m.ym === ymHoje), p0 = pend[0];
  const topo = p0 ? resumoTela({ rotulo: 'DARF a pagar', valor: brl(p0.darf), tom: 'neg', frase: `${mesNome(p0.ym)}${p0.venc ? `, vence em ${dia(p0.venc)}` : ''}.${pend.length > 1 ? ` Ao todo, ${brl(ra.aPagar)} em ${plural(pend.length, 'DARF', 'DARFs')} de ${ano}.` : ''} Estimativa; confira.` })
    : resumoTela({ rotulo: ano === hoje().slice(0, 4) ? `DARF de ${mesNome(ymHoje).toLowerCase()}` : `DARFs de ${ano}`, valor: brl(ano === hoje().slice(0, 4) ? mHoje?.darf || 0 : ra.darf), tom: 'pos', frase: ra.darf ? `Nada pendente: os DARFs de ${ano} estão marcados como pagos.` : 'Nada a pagar pelas operações registradas. Estimativa; confira.' });
  return ligar([cab(t, sel, btNova, btImp), inp, h('div', { class: 'pilha' }, topo, aviso, erro,
    avisosVenda.length > 0 && h('div', { class: 'nota aviso' }, `Há ${plural(avisosVenda.length, 'venda maior', 'vendas maiores')} que a quantidade em carteira (${avisosVenda.map(a => `${a.ticker} em ${dia(a.date)}`).join(', ')}). Falta alguma compra antiga ou um desdobramento. A parte que passou ficou com resultado zero.`),
    verDetalhes('impostos', 'Ver mês a mês, posição, declaração e operações', folha(null, h('p', { class: 'frase' }, frase), h('dl', { class: 'trio' }, [['Imposto em DARFs', brl(ra.darf)], ['Lucro isento com ações', brl(ra.lucroIsento)], ['Prejuízo a compensar', brl(ra.prej.comum + ra.prej.day + ra.prej.fii)]].map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b)))),
      h('p', { class: 'mudo peq' }, 'Como o app calcula: o lucro de cada venda é o valor vendido menos o ', termo('preco-medio', 'preço médio'), ' de compra. Há três grupos, cada um com o próprio prejuízo: ', termo('swing-trade', 'operações comuns'), ' de ações, units, ', termo('etf', 'ETFs'), ' e ', termo('bdr', 'BDRs'), ' (15%), ', termo('day-trade', 'day trade'), ' (20%) e ', termo('fii', 'fundos imobiliários'), ' (20%).')),
    folha(`Mês a mês em ${ano}`, meses.length ? [h('ul', { class: 'ir-meses' }, meses.map(m => cartaoMes(app, m))), tabela(['Mês', 'Vendas de ações', 'Comuns', 'Day trade', 'FII', 'Isento', 'Compensado', 'Prejuízo acumulado', 'Imposto', 'IR retido', 'DARF', 'Vencimento', 'Pago'],
      meses.map(m => [mesNome(m.ym), brl(m.vendas.acoes), brl(m.res.comum), brl(m.res.day), brl(m.res.fii), brl(m.lucroIsento), brl(m.comp.comum + m.comp.day + m.comp.fii), brl(m.prej.comum + m.prej.day + m.prej.fii), brl(m.irDevido), brl(m.irrf.usado), brl(m.darf), m.venc ? dia(m.venc) : '–', m.darf ? (m.pago ? 'Sim' : 'Não') : '–']))]
      : h('p', { class: 'mudo' }, `Nenhuma operação em ${ano}.`)),
    h('div', { class: 'duas' }, folha('Posição atual', posicoes(app, r)), comoPagar()),
    declaracao(app, r, ano),
    folha(`Operações de ${ano}`, h('div', { class: 'linha' }, h('button', { class: 'bt', onclick: () => custosNota(app) }, 'Custos da nota'), h('button', { class: 'bt', onclick: () => novoEvento(app) }, 'Desdobramento ou bonificação'), h('button', { class: 'bt', onclick: () => prejuizoAnterior(app) }, 'Prejuízo de anos anteriores')),
      (s.ir.prej.comum + s.ir.prej.day + s.ir.prej.fii) > 0 && h('p', { class: 'peq' }, `Prejuízo anterior informado: comuns ${brl(s.ir.prej.comum)}, day trade ${brl(s.ir.prej.day)}, FII ${brl(s.ir.prej.fii)}.`),
      evs.length > 0 && h('ul', { class: 'pilha j' }, evs.map(e => h('li', { class: 'item-lista' }, h('span', { class: 'ir-op' }, h('strong', null, `${I.EVENTOS[e.kind]} de ${e.ticker}`), h('small', { class: 'mudo' }, `${dia(e.date)}, ${e.kind === 'bonificacao' ? `${e.to} novas para cada ${e.from}, custo ${brl(Math.round(e.unitCost))} por ação` : `de ${e.from} para ${e.to}`}`)),
        h('button', { class: 'bt txt perigo', 'aria-label': `Excluir evento de ${e.ticker}`, onclick: async () => { if (!await confirmar('Excluir evento', 'O preço médio e a quantidade voltam a ser calculados sem ele.', 'Excluir')) return; s.events = s.events.filter(x => x.id !== e.id); app.salvar(); } }, 'Excluir')))),
      h('details', null, h('summary', null, `Ver as ${plural(ops.length, 'operação', 'operações')}`), h('ul', { class: 'ir-ops' }, ops.slice().reverse().map(o => { const li = opItem(o); li.append(h('button', { class: 'bt txt perigo', 'aria-label': `Excluir operação de ${o.ticker} em ${dia(o.date)}`, onclick: async () => { if (!await confirmar('Excluir operação', `${o.side === 'V' ? 'Venda' : 'Compra'} de ${o.qty} ${o.ticker} em ${dia(o.date)}.`, 'Excluir')) return; s.trades = s.trades.filter(x => x.id !== o.id); app.salvar(); } }, 'Excluir')); if (o.fees) li.querySelector('small').append(`, custos ${brl(o.fees)}`); return li; }))),
      s.ir.imports.length > 0 && h('div', { class: 'pilha j' }, h('h3', null, 'Arquivos importados'), h('ul', { class: 'pilha j' }, [...s.ir.imports].reverse().map(i => h('li', { class: 'item-lista' }, h('span', { class: 'ir-op' }, h('strong', null, i.file), h('small', { class: 'mudo' }, `${new Date(i.at).toLocaleDateString('pt-BR')}, ${plural(i.count, 'operação', 'operações')}`)),
        h('button', { class: 'bt txt perigo', onclick: async () => { if (await confirmar('Desfazer importação', `Remove as ${plural(s.trades.filter(x => x.imp === i.id).length, 'operação', 'operações')} que vieram de ${i.file}.`, 'Desfazer')) desfazer(app, i.id); } }, 'Desfazer')))))),
    ondeAchar, regras(), novidades()))]);
}
const ligar = x => x.flat(Infinity).filter(Boolean);
/** DARFs ainda não pagos, de todos os anos (para o resumo de "Imposto de renda"). { lista: [{ ym, darf, venc }], total } */
export function darfPendentes(s) {
  if (!s?.trades?.length) return { lista: [], total: 0 };
  const lista = I.apura(dados(s)).meses.filter(m => m.darf && !m.pago).map(m => ({ ym: m.ym, darf: m.darf, venc: m.venc }));
  return { lista, total: lista.reduce((a, m) => a + m.darf, 0) };
}
function regras() {
  return h('details', { class: 'folha' }, h('summary', null, h('strong', null, 'As regras, em linguagem simples')), h('ul', { class: 'pilha j ir-regras', style: { marginTop: '10px' } },
    h('li', null, termo('preco-medio', 'Preço médio'), ': a soma de tudo que você pagou pelas ações (com corretagem e emolumentos) dividida pela quantidade. Vender não muda o preço médio do que fica.'),
    h('li', null, termo('isencao-20mil', 'Isenção de R$ 20 mil'), ': se o total vendido em ações no mês, em operações comuns, for de até R$ 20 mil, o lucro com ações não paga imposto. Não vale para ETFs, BDRs, fundos imobiliários nem day trade. Pelo entendimento usual, o prejuízo de um mês assim continua podendo ser guardado.'),
    h('li', null, termo('compensacao-prejuizo', 'Compensar prejuízo'), ': o prejuízo de um mês abate o lucro dos meses seguintes do mesmo grupo, sem prazo. Day trade só compensa com day trade, e fundo imobiliário só com fundo imobiliário.'),
    h('li', null, termo('day-trade', 'Day trade'), ': comprar e vender a mesma ação no mesmo dia, na mesma corretora. O app identifica sozinho; o que sobra entra como operação comum.'),
    h('li', null, termo('dedo-duro', 'Dedo-duro'), ': a corretora retém 0,005% do valor das vendas comuns (quando passa de R$ 1 no mês) e 1% do lucro do day trade. Esse valor é descontado do imposto do mês e, se sobrar, dos meses seguintes do ano.'),
    h('li', null, termo('darf', 'DARF'), ': a guia de pagamento, código 6015, que vence no último dia útil do mês seguinte. Imposto abaixo de R$ 10 não se paga na hora: soma com o dos próximos meses.'),
    h('li', null, 'Desdobramento e grupamento mudam a quantidade e o preço médio, mas não o custo total. Na bonificação, as ações novas entram com o custo informado pela empresa.')));
}

export const TELAS = { impostos: ['IR das ações', impostos] };
export const FERR = [];
/** Na Visão geral: o DARF do mês anterior, se ainda não foi marcado como pago. */
export function avisos(app) {
  const s = app.state; if (!s.trades?.length) return [];
  const ant = I.somaMes(hoje().slice(0, 7), -1), m = I.apura(dados(s)).meses.find(x => x.ym === ant);
  if (!m || !m.darf || m.pago) return [];
  const venceu = m.venc < hoje();
  return [[`DARF do imposto das ações de ${mesNome(ant).toLowerCase()}: ${brl(m.darf)}, ${venceu ? `venceu em ${dia(m.venc)}` : `vence em ${dia(m.venc)}`}.`, 'Ver IR das ações', () => app.ir('impostos', { ano: ant.slice(0, 4) })]];
}
export function blocoVisao() { return null; }
