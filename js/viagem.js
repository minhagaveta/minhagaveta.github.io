// Tela "Viagens": orçamento por categoria, quanto guardar até a data, reservas, gastos da viagem ligados aos lançamentos e resumo final.
import { h, brl, brl0, dec, pct, dia, plural, toast, campo, janela, confirmar, vibra, tabela, resumoTela, verDetalhes } from './ui.js';
import { uid } from './state.js';
import { parseMoney } from './parsers.js';
import { termo } from './glossario.js';
import * as V from './viagem-calc.js';
import * as D from './duplicados-calc.js';
import * as Cot from './cotacoes.js';

const cab = (t, ...a) => h('div', { class: 'cab' }, h('h1', null, t), a.some(Boolean) && h('div', { class: 'acoes' }, a.filter(Boolean)));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const reais = c => c ? (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
const dinheiro = (name, c, p = {}) => h('input', { name, inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', value: reais(c), ...p });
const lerValor = (v, rotulo) => { const s = String(v ?? '').trim(); if (!s) return 0; const n = parseMoney(s); if (n == null || n < 0) throw new Error(`${rotulo}: informe um valor como 1.250,00.`); return n; };
const trio = itens => h('dl', { class: 'trio' }, itens.filter(Boolean).map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b))));
const barra = (p, cls = '') => h('div', { class: 'medidor grande ' + cls, role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(Math.min(100, p)) }, h('i', { style: { width: Math.min(100, p) + '%' } }));
const hoje = () => V.hojeLocal();
const lista = ns => ns.length < 2 ? ns.join('') : `${ns.slice(0, -1).join(', ')} e ${ns.at(-1)}`;
const NOMES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const mesTxt = ym => `${NOMES[+ym.slice(5, 7) - 1]}${ym.slice(0, 4) !== hoje().slice(0, 4) ? ' de ' + ym.slice(0, 4) : ''}`;
const st = app => (app.state.viagem ||= V.normaliza({}).viagem);
const achar = (app, id) => st(app).lista.find(x => x.id === id);
const centros = app => app.state.centers;
const esc = el => { el?.classList.add('vg-esconde'); return el; }; // .campo e .pilha têm display próprio: sem isto, hidden não esconde

/* ---------- Moeda ---------- */
const simbolo = v => V.MOEDAS[v.moeda][1] || v.codigo || 'Moeda';
const num2 = c => (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const naMoeda = (v, c) => v.moeda === 'BRL' ? brl(c) : `${simbolo(v)} ${num2(c)}`;
const cotNum = n => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
const cotTxt = v => `1 ${simbolo(v)} = R$ ${cotNum(v.cotacao)}`;
/** "R$ 4.340,00 (€ 700,00)" quando a viagem é em outra moeda. */
const ambos = (v, reaisC, moedaC) => v.moeda === 'BRL' ? brl(reaisC) : `${brl(reaisC)} (${naMoeda(v, moedaC)})`;
const iofTxt = v => pct(V.pctIof(v.iof));
/** Dólar e euro que a tela Cotações já buscou nesta sessão, se ela expuser (só sugestão; nada é buscado daqui). */
function sugestaoCambio() {
  try { const fx = typeof Cot.fxEmMemoria === 'function' ? Cot.fxEmMemoria() : null; return fx && typeof fx === 'object' ? fx : null; } catch { return null; }
}

/* ---------- Criar e editar a viagem ---------- */
function editarViagem(app, v) {
  const base = v || V.nova(hoje()), fx = sugestaoCambio();
  const moeda = h('select', { name: 'moeda', value: base.moeda }, Object.entries(V.MOEDAS).map(([k, [n, s]]) => h('option', { value: k }, k === 'OUT' ? n : `${n}${s ? ` (${s})` : ''}`)));
  const cot = h('input', { name: 'cot', inputmode: 'decimal', autocomplete: 'off', placeholder: '5,40', value: base.moeda !== 'BRL' ? cotNum(base.cotacao) : '' });
  const dicaCot = h('small', { class: 'mudo peq', 'aria-live': 'polite' });
  const cCod = esc(campo('Código ou nome da moeda', h('input', { name: 'cod', maxlength: 12, value: base.codigo, placeholder: 'Ex.: ARS, CLP, GBP' })));
  const cCot = h('div', { class: 'pilha j vg-esconde' }, campo('Cotação: quantos reais vale 1 unidade da moeda', cot, 'Use a cotação que você vai pagar (a de turismo ou a do cartão), que costuma ser maior que a comercial do noticiário.'), dicaCot);
  const cIof = esc(campo('IOF no cartão internacional (%)', h('input', { name: 'iof', inputmode: 'decimal', autocomplete: 'off', value: dec(V.pctIof(base.iof), 2) }), 'Hoje é 3,5% (Decreto 6.306/2007, art. 15-B). Se a lei mudar, troque aqui.'));
  const mostra = () => {
    const m = moeda.value, est = m !== 'BRL'; cCod.hidden = m !== 'OUT'; cCot.hidden = !est; cIof.hidden = !est;
    const s = fx?.[m]?.preco; dicaCot.replaceChildren(...(s ? [`Cotação comercial vista em Cotações: R$ ${cotNum(s)}. `, h('button', { type: 'button', class: 'bt txt', onclick: () => { cot.value = cotNum(s); } }, 'Usar')] : []));
  };
  moeda.addEventListener('change', mostra); mostra();
  return janela(v ? `Editar ${v.nome}` : 'Nova viagem', h('div', { class: 'pilha' },
    h('div', { class: 'grade' }, campo('Nome da viagem', h('input', { name: 'nome', required: true, maxlength: 60, value: base.nome, placeholder: 'Ex.: Férias em Lisboa' })), campo('Destino (opcional)', h('input', { name: 'dest', maxlength: 80, value: base.destino, placeholder: 'Ex.: Lisboa, Portugal' }))),
    h('div', { class: 'grade' }, campo('Ida', h('input', { type: 'date', name: 'ida', required: true, value: base.ida })), campo('Volta', h('input', { type: 'date', name: 'volta', required: true, value: base.volta })),
      campo('Quantas pessoas', h('input', { type: 'number', name: 'pes', min: 1, max: V.MAX_PESSOAS, inputmode: 'numeric', required: true, value: base.pessoas }))),
    campo('Moeda dos gastos no destino', moeda), cCod, cCot, cIof),
  { ok: v ? 'Salvar' : 'Criar viagem', onOk: f => {
    const nome = String(f.get('nome') || '').trim().slice(0, 60), ida = f.get('ida'), volta = f.get('volta'), pes = +f.get('pes'), m = f.get('moeda');
    if (!nome) throw new Error('Dê um nome à viagem.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ida) || !/^\d{4}-\d{2}-\d{2}$/.test(volta)) throw new Error('Informe as datas de ida e de volta.');
    if (volta < ida) throw new Error('A volta não pode ser antes da ida.');
    if (V.diasEntre(ida, volta) + 1 > V.MAX_DIAS) throw new Error('A viagem pode ter até 366 dias.');
    if (!(Number.isInteger(pes) && pes >= 1 && pes <= V.MAX_PESSOAS)) throw new Error(`Quantas pessoas: de 1 a ${V.MAX_PESSOAS}.`);
    let cotacao = 1, iof = V.IOF_PADRAO;
    if (m !== 'BRL') {
      cotacao = V.cotacaoOk(V.lerDecimal(f.get('cot')) ?? 0); if (!cotacao) throw new Error('Informe a cotação, por exemplo 5,40.');
      const i = V.lerDecimal(f.get('iof')); if (i == null || i < 0 || i > 20) throw new Error('IOF: informe um percentual de 0 a 20, como 3,5.'); iof = Math.round(i * 100);
    }
    const cod = String(f.get('cod') || '').trim();
    if (m === 'OUT' && !cod) throw new Error('Informe o código ou o nome da moeda.');
    const dados = V.normaliza({ viagem: { lista: [{ ...base, nome, destino: String(f.get('dest') || ''), ida, volta, pessoas: pes, moeda: m, codigo: cod, cotacao, iof }] } }).viagem.lista[0];
    if (v) { Object.assign(v, { ...dados, orc: m === 'BRL' ? Object.fromEntries(Object.entries(v.orc).map(([c, o]) => [c, { v: o.v, modo: o.modo }])) : v.orc, reservas: v.reservas, gastos: v.gastos }); app.salvar(); return toast('Viagem atualizada.'); }
    const L = st(app).lista; if (L.length >= V.MAX_VIAGENS) throw new Error(`O limite é de ${V.MAX_VIAGENS} viagens. Exclua uma antiga.`);
    L.push({ ...dados, criada: hoje() }); app.params = { viagem: dados.id }; app.salvar(); toast(`Viagem ${nome} criada. Agora monte o orçamento.`);
  } });
}

/* ---------- Orçamento por categoria ---------- */
function editarOrcamento(app, v) {
  const est = v.moeda !== 'BRL', total = h('p', { class: 'nota', 'aria-live': 'polite' }), form = h('div', { class: 'pilha vg-orc' });
  const linhas = V.CATS.map(([c, nome]) => {
    const o = v.orc[c] || { v: 0, modo: 'total' };
    const val = dinheiro('v_' + c, o.v, { 'aria-label': `${nome}: valor` }), modo = h('select', { name: 'm_' + c, value: o.modo, 'aria-label': `${nome}: como conta` }, Object.entries(V.MODOS).map(([k, n]) => h('option', { value: k }, n)));
    const emBrl = est && h('label', { class: 'linha peq' }, h('input', { type: 'checkbox', name: 'b_' + c, checked: !!o.brl }), h('span', null, 'Valor em reais'));
    return { c, nome, val, modo, emBrl, el: h('fieldset', { class: 'vg-orc-linha' }, h('legend', null, nome), h('div', { class: 'linha' }, val, modo), emBrl) };
  });
  const ler = () => { const orc = {}; for (const l of linhas) { let x = 0; try { x = lerValor(l.val.value, l.nome); } catch {} if (x) orc[l.c] = { v: x, modo: l.modo.value, brl: !!(l.emBrl && l.emBrl.querySelector('input').checked) }; } return orc; };
  const atualiza = () => { const t = { ...v, orc: ler() }; total.replaceChildren(h('strong', null, `Total: ${ambos(t, V.orcamento(t), V.orcamentoMoeda(t))}`), ` para ${plural(V.dias(v), 'dia', 'dias')} e ${plural(v.pessoas, 'pessoa', 'pessoas')}.`); };
  form.addEventListener('input', atualiza); form.addEventListener('change', atualiza);
  form.append(...linhas.map(l => l.el)); atualiza();
  return janela('Orçamento por categoria', h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, `Digite quanto pretende gastar em cada categoria${est ? `, em ${simbolo(v)}` : ''}. Escolha se o valor é no total, por dia, por pessoa ou por dia e por pessoa: o app multiplica pelos ${plural(V.dias(v), 'dia', 'dias')} e pelas ${plural(v.pessoas, 'pessoa', 'pessoas')}. Deixe em branco o que não vai usar.`),
    est && h('p', { class: 'mudo peq' }, `Marque "Valor em reais" no que você paga daqui, como a passagem ou o seguro. O resto é convertido pela cotação da viagem (${cotTxt(v)}).`),
    form, total),
  { ok: 'Salvar orçamento', onOk: f => {
    const orc = {}; for (const l of linhas) { const x = lerValor(f.get('v_' + l.c), l.nome); if (x) orc[l.c] = { v: x, modo: V.MODOS[f.get('m_' + l.c)] ? f.get('m_' + l.c) : 'total', ...(est && f.get('b_' + l.c) && { brl: true }) }; }
    v.orc = orc; app.salvar(); toast('Orçamento salvo.');
  } });
}
const comoConta = (v, c) => { const o = v.orc[c]; if (!o) return ''; const val = o.brl || v.moeda === 'BRL' ? brl(o.v) : naMoeda(v, o.v);
  return o.modo === 'total' ? '' : o.modo === 'dia' ? `${val} por dia × ${V.dias(v)}` : o.modo === 'pessoa' ? `${val} por pessoa × ${v.pessoas}` : `${val} por dia e por pessoa × ${V.dias(v)} × ${v.pessoas}`; };
function folhaOrcamento(app, v, P) {
  const bt = h('button', { class: 'bt' + (P.orc ? '' : ' pri'), onclick: () => editarOrcamento(app, v) }, P.orc ? 'Editar orçamento' : 'Montar o orçamento');
  if (!P.cats.length) return folha('Planejado e gasto por categoria', h('p', null, 'Monte o orçamento por categoria: transporte, hospedagem, alimentação, passeios, compras, seguro viagem e outros. Dá para digitar o total ou o valor por dia e por pessoa.'), h('div', null, bt));
  return folha('Planejado e gasto por categoria',
    h('ul', { class: 'pilha j vg-cats' }, P.cats.map(x => h('li', { class: x.gasto > x.plan ? 'passou' : '' },
      h('div', { class: 'linha' }, h('strong', null, x.nome), h('span', { class: 'num empurra' }, `${brl(x.gasto)} de ${brl(x.plan)}`)),
      x.plan ? barra(x.pct, x.gasto > x.plan ? 'passou' : '') : null,
      h('small', { class: 'mudo' }, [comoConta(v, x.c) && `Planejado: ${comoConta(v, x.c)}.`, !x.plan ? 'Sem valor planejado.' : x.sobra >= 0 ? `Sobram ${brl(x.sobra)}.` : `Passou ${brl(-x.sobra)} do planejado.`].filter(Boolean).join(' '))))),
    tabela(['Categoria', 'Planejado', 'Gasto', 'Sobra'], P.cats.map(x => [x.nome, brl(x.plan), brl(x.gasto), brl(x.sobra)])),
    h('div', null, bt));
}

/* ---------- Antes da viagem: guardar e reservas ---------- */
function editarGuardado(app, v) {
  return janela('Quanto já guardou para a viagem', h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, 'O total que você já separou para esta viagem, numa conta ou aplicação à parte. O app não mexe no seu banco: é só a sua anotação.'),
    campo('Valor guardado', dinheiro('g', v.guardado, { autofocus: true }))),
  { onOk: f => { v.guardado = lerValor(f.get('g'), 'Valor'); app.salvar(); toast('Valor guardado atualizado.'); } });
}
function cofrinho(app, v, G) {
  const alvo = Math.max(0, G.total - G.reservas), nome = `Viagem: ${v.nome}`.slice(0, 60), ja = app.state.goals?.list?.find(m => m.name === nome);
  const ida = v.ida;
  return janela('Criar cofrinho para a viagem', h('div', { class: 'pilha' },
    h('p', null, 'Um cofrinho com prazo, em Reserva e metas, ajuda a ver quanto guardar por mês e acompanhar os depósitos. Toque em Nova meta e preencha assim:'),
    trio([['Nome', nome], ['Quanto quer juntar', brl(alvo)], ['Até quando', dia(V.somaDias(ida, -1))], v.guardado > 0 && ['Já guardado', brl(v.guardado)]]),
    h('p', { class: 'mudo peq' }, 'O valor é o orçamento menos as reservas já compradas. A data é a véspera da ida, para o dinheiro estar pronto.'),
    ja && h('p', { class: 'nota aviso' }, `Já existe um cofrinho chamado ${nome}. Se for o mesmo, use o que já existe.`)),
  { ok: 'Abrir Reserva e metas', onOk: () => { setTimeout(() => { app.ir('metas'); toast(`Em Nova meta: ${nome}, ${brl(alvo)}, até ${dia(V.somaDias(ida, -1))}.`, false, { rotulo: 'Voltar à viagem', fn: () => app.ir('viagem', { viagem: v.id }) }); }, 0); } });
}
function editarReserva(app, v, r) {
  const base = r || { tipo: 'passagem', desc: '', valor: 0, parcelas: 1, data: hoje(), cat: 'transporte' };
  const cat = h('select', { name: 'cat', value: base.cat }, V.CATS.map(([c, n]) => h('option', { value: c }, n)));
  const tipo = h('select', { name: 'tipo', value: base.tipo, onchange: e => { cat.value = V.TIPOS_RES[e.target.value][1]; } }, Object.entries(V.TIPOS_RES).map(([k, [n]]) => h('option', { value: k }, n)));
  const parc = h('select', { name: 'parc', value: String(base.parcelas) }, Array.from({ length: 24 }, (_, i) => h('option', { value: String(i + 1) }, i ? `Em ${i + 1} parcelas` : 'À vista')));
  return janela(r ? 'Editar reserva' : 'Nova reserva', h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, 'Passagem, hotel, aluguel de carro ou ingresso que você já comprou. O valor entra no gasto da viagem e sai do que falta guardar.'),
    h('div', { class: 'grade' }, campo('Tipo', tipo), campo('Categoria do orçamento', cat)),
    campo('Descrição (opcional)', h('input', { name: 'desc', maxlength: 80, value: base.desc, placeholder: 'Ex.: Voo ida e volta' })),
    h('div', { class: 'grade' }, campo('Valor total pago, em reais', dinheiro('v', base.valor, { required: true })), campo('Como pagou', parc), campo('Data da compra', h('input', { type: 'date', name: 'd', required: true, value: base.data })))),
  { ok: r ? 'Salvar' : 'Incluir reserva', onOk: f => {
    const valor = lerValor(f.get('v'), 'Valor'), d = f.get('d'), p = +f.get('parc');
    if (!valor) throw new Error('Informe o valor pago.'); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error('Informe a data da compra.');
    const dados = { tipo: V.TIPOS_RES[f.get('tipo')] ? f.get('tipo') : 'outro', desc: String(f.get('desc') || '').trim().slice(0, 80), valor, parcelas: Number.isInteger(p) && p >= 1 && p <= 24 ? p : 1, data: d, cat: V.NOME_CAT[f.get('cat')] ? f.get('cat') : 'outros' };
    if (r) { Object.assign(r, dados); app.salvar(); return toast('Reserva atualizada.'); }
    if (v.reservas.length >= V.MAX_RESERVAS) throw new Error(`O limite é de ${V.MAX_RESERVAS} reservas por viagem.`);
    v.reservas.push({ id: crypto.randomUUID(), ...dados }); app.salvar(); toast('Reserva incluída.');
  } });
}
function folhaAntes(app, v, P) {
  const G = V.guardar(v, hoje()), futuras = V.parcelasFuturas(v, hoje().slice(0, 7)), sit = P.sit;
  const frase = !G.total ? 'Monte o orçamento para saber quanto guardar.' : !G.falta ? 'O que falta da viagem já está guardado.' : G.comecou ? `${brl0(G.falta)} do orçamento não estavam guardados nem pagos antes da viagem.` : G.meses ? `Guarde ${brl0(G.porMes)} por mês até ${mesTxt(G.ate)}.` : `Faltam ${brl0(G.falta)}, e a viagem é este mês.`;
  return folha(sit.fase === 'antes' ? 'Antes da viagem' : 'Dinheiro guardado e reservas',
    h('p', { class: 'frase' }, frase),
    G.total > 0 && h('p', { class: 'mudo' }, 'Funciona como um ', termo('meta-financeira', 'cofrinho com prazo'), `: o orçamento (${brl(G.total)}) menos as reservas já compradas (${brl(G.reservas)}) e o que você já guardou (${brl(G.guardado)}), dividido pelos meses até a ida. O mês da ida não entra, para o dinheiro estar pronto antes de embarcar.`),
    trio([['Orçamento', brl(G.total)], ['Reservas compradas', brl(G.reservas)], ['Já guardado', brl(G.guardado)], ['Falta guardar', brl(G.falta)]]),
    h('div', { class: 'linha' }, h('button', { class: 'bt', onclick: () => editarGuardado(app, v) }, 'Atualizar quanto já guardei'),
      sit.fase === 'antes' && G.total > 0 && h('button', { class: 'bt', onclick: () => cofrinho(app, v, G) }, 'Criar cofrinho para a viagem')),
    h('h3', null, 'Reservas'),
    v.reservas.length ? h('ul', { class: 'pilha j vg-res' }, v.reservas.map(r => h('li', { class: 'item-lista linha' },
      h('span', null, h('strong', null, r.desc || V.TIPOS_RES[r.tipo][0]), h('br'), h('small', { class: 'mudo' }, `${V.NOME_CAT[r.cat]} · comprada em ${dia(r.data)} · ${r.parcelas > 1 ? `${r.parcelas} parcelas de ${brl(V.parcelas(r).at(-1).valor)}` : 'à vista'}`)),
      h('strong', { class: 'num empurra' }, brl(r.valor)),
      h('button', { class: 'bt txt', 'aria-label': `Editar reserva ${r.desc || V.TIPOS_RES[r.tipo][0]}`, onclick: () => editarReserva(app, v, r) }, 'Editar'),
      h('button', { class: 'bt txt perigo', 'aria-label': `Excluir reserva ${r.desc || V.TIPOS_RES[r.tipo][0]}`, onclick: () => { const i = v.reservas.indexOf(r); v.reservas.splice(i, 1); app.salvar(); toast('Reserva excluída.', false, { rotulo: 'Desfazer', fn: () => { v.reservas.splice(i, 0, r); app.salvar(); } }); } }, 'Excluir'))))
      : h('p', { class: 'mudo' }, 'Nenhuma reserva ainda. Inclua a passagem, o hotel e o que mais já comprou.'),
    futuras.length > 0 && h('p', { class: 'mudo peq' }, `Parcelas das reservas que ainda vão cair na fatura: ${futuras.slice(0, 4).map(p => `${brl(p.valor)} em ${mesTxt(p.ym)}`).join(', ')}${futuras.length > 4 ? ` e mais ${futuras.length - 4} meses` : ''}. Elas já contam como gasto da viagem; não marque essas parcelas de novo na lista de gastos. O app considera a primeira parcela no mês da compra; no cartão, ela costuma vir na fatura seguinte.`),
    h('div', null, h('button', { class: 'bt', onclick: () => editarReserva(app, v) }, 'Incluir reserva')));
}

/* ---------- Durante e depois: gastos ---------- */
/** Os parecidos que a barreira única de duplicados acha para um gasto novo. */
function parecidos(app, novo) { try { return D.procuraParecidos(app.state, novo).slice(0, 4); } catch { return []; } }
function lancarGasto(app, v) {
  const s = app.state, est = v.moeda !== 'BRL', hj = hoje(), data0 = hj >= v.ida && hj <= v.volta ? hj : hj > v.volta ? v.volta : v.ida;
  const desc = h('input', { name: 'desc', required: true, maxlength: 120, placeholder: 'Ex.: Jantar' }), data = h('input', { type: 'date', name: 'd', required: true, value: data0 });
  const forma = est && h('select', { name: 'forma', value: 'cartao' }, Object.entries(V.FORMAS).map(([k, n]) => h('option', { value: k }, n)));
  const valor = dinheiro('v', 0, { required: true, autofocus: true }), cot = est && h('input', { name: 'cot', inputmode: 'decimal', autocomplete: 'off', value: cotNum(v.cotacao) });
  const catV = h('select', { name: 'cat', value: 'alimentacao' }, V.CATS.map(([c, n]) => h('option', { value: c }, n)));
  const centro = h('select', { name: 'c', value: V.centroPara('alimentacao', centros(app)) }, centros(app).map(c => h('option', { value: c.id }, c.name)));
  catV.addEventListener('change', () => { centro.value = V.centroPara(catV.value, centros(app)); });
  const lValor = h('span'), cCot = est && esc(campo('Cotação usada (reais por 1 unidade)', cot, 'Veja na fatura ou no app do banco. Começa com a da viagem.'));
  const conta = h('div', { class: 'nota', 'aria-live': 'polite' }), aviso = h('p', { class: 'mudo peq', 'aria-live': 'polite' }), dup = h('div', { class: 'pilha j', 'aria-live': 'polite' });
  const calc = () => {
    const f = est ? forma.value : 'brl'; let val = 0, c = 1; try { val = lerValor(valor.value, 'Valor'); } catch {}
    if (f !== 'brl') c = V.cotacaoOk(V.lerDecimal(cot.value) ?? 0);
    return { f, val, c, r: V.conversao(val, c || 0, v.iof, f) };
  };
  const atualiza = () => {
    const { f, val, c, r } = calc();
    lValor.textContent = f === 'brl' ? 'Valor em reais' : `Valor em ${simbolo(v)}`;
    if (cCot) cCot.hidden = f === 'brl';
    conta.replaceChildren(h('span', null, !val ? 'Digite o valor para ver quanto fica em reais.' : f === 'brl' ? `Entra um lançamento de saída de ${brl(r.total)}.`
      : !c ? 'Informe a cotação para converter.'
      : [h('span', null, `${naMoeda(v, val)} × R$ ${cotNum(c)} = ${brl(r.reais)}`), r.iof ? h('span', null, ' + ', termo('iof', 'IOF'), ` de ${iofTxt(v)} (${brl(r.iof)}) = `, h('strong', null, brl(r.total))) : h('span', null, '. ', h('strong', null, `Total: ${brl(r.total)}`)),
        r.iof ? h('small', { class: 'mudo' }, h('br'), `O IOF de ${iofTxt(v)} é uma estimativa pela lei de hoje e pode mudar por decreto. O valor final depende da cotação do dia em que o banco fecha a compra.`) : f === 'especie' && h('small', { class: 'mudo' }, h('br'), 'No dinheiro em espécie, o IOF foi pago quando você comprou a moeda; use a cotação que pagou.')]));
    const d = data.value; aviso.textContent = /^\d{4}-\d{2}-\d{2}$/.test(d) && (d < v.ida || d > v.volta) ? `A data está fora da viagem (${dia(v.ida)} a ${dia(v.volta)}). Tudo bem se for um gasto de antes ou de depois, como o transfer até o aeroporto.` : '';
    const ach = r.total && /^\d{4}-\d{2}-\d{2}$/.test(d) ? parecidos(app, { date: d, amount: -r.total, desc: desc.value || 'Gasto', account: 'Manual', manual: true, src: 'manual' }) : [];
    const marcado = dup.querySelector('input[name=ja]:checked')?.value;
    dup.replaceChildren(...(ach.length ? [h('p', { class: 'nota aviso' }, 'Parece que este gasto já está nos lançamentos. Lançar de novo duplicaria a saída. O que prefere?'),
      h('div', { class: 'opcoes' }, ach.map((a, i) => h('label', null, h('input', { type: 'radio', name: 'ja', value: a.tx.id, checked: marcado != null ? marcado === a.tx.id : i === 0 && a.nivel === 'certo' }),
        h('span', null, h('strong', null, `Marcar o que já existe: ${dia(a.tx.date)} ${a.tx.desc}`), h('br'), h('small', { class: 'mudo' }, `${brl(-a.tx.amount)} · ${D.NIVEIS[a.nivel] || ''}. Não cria outro lançamento.`)))),
        h('label', null, h('input', { type: 'radio', name: 'ja', value: '', checked: marcado != null ? marcado === '' : ach[0].nivel !== 'certo' }), h('span', null, h('strong', null, 'Criar um lançamento novo mesmo assim'), h('br'), h('small', { class: 'mudo' }, 'Use se for outro gasto.'))))] : []));
  };
  for (const el of [valor, data, cot, forma, desc].filter(Boolean)) el.addEventListener('input', atualiza);
  forma && forma.addEventListener('change', atualiza);
  atualiza();
  return janela(`Lançar gasto: ${v.nome}`, h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, 'O gasto vira um lançamento do mês, como os outros, e já fica marcado como da viagem. Se depois o extrato ou a fatura trouxer o mesmo gasto, o app avisa que pode ser repetido.'),
    h('div', { class: 'grade' }, campo('Descrição', desc), campo('Data', data)),
    est && campo('Como pagou', forma),
    h('div', { class: 'grade' }, h('div', { class: 'campo' }, h('label', null, lValor, valor)), cCot),
    conta, aviso,
    h('div', { class: 'grade' }, campo('Categoria da viagem', catV), campo('Centro de custo do lançamento', centro, 'A gaveta do mês onde o gasto entra, como Lazer ou Alimentação.')),
    dup),
  { ok: 'Lançar gasto', onOk: f => {
    const { f: fp, val, c, r } = calc(), cat = V.NOME_CAT[f.get('cat')] ? f.get('cat') : 'outros', ja = f.get('ja') || '';
    if (!val) throw new Error('Informe o valor do gasto.'); if (fp !== 'brl' && !c) throw new Error('Informe a cotação, por exemplo 5,40.');
    const extra = { forma: fp, ...(fp !== 'brl' && { orig: val }) };
    if (ja) {
      const t = s.tx.find(x => x.id === ja); if (!t) throw new Error('O lançamento escolhido não existe mais.');
      const antes = V.ligado(v, ja) ? { ...V.ligado(v, ja) } : null; V.liga(v, ja, cat); app.salvar(); vibra();
      return toast(`Marcado como da viagem: ${t.desc}. Nada foi lançado de novo.`, false, { rotulo: 'Desfazer', fn: () => { V.desliga(v, ja); if (antes) v.gastos.push(antes); app.salvar(); } });
    }
    const centroOk = centros(app).some(x => x.id === f.get('c')) ? f.get('c') : 'outros';
    const t = V.lancamento({ date: f.get('d'), desc: f.get('desc'), total: r.total, cat: centroOk, novoId: uid });
    s.tx.push(t); V.liga(v, t.id, cat, extra); app.salvar(); vibra();
    toast(`Gasto de ${brl(r.total)} lançado e marcado como da viagem.`, false, { rotulo: 'Desfazer', fn: () => { s.tx = s.tx.filter(x => x.id !== t.id); V.desliga(v, t.id); app.salvar(); toast('Desfeito: o lançamento saiu.'); } });
  } });
}
function linhaGasto(app, v, t) {
  const g = V.ligado(v, t.id), nome = `${dia(t.date)} ${t.desc}`;
  return h('li', { class: 'item-lista vg-gasto' + (g ? ' marcado' : '') },
    h('label', { class: 'marca-linha' }, h('input', { type: 'checkbox', checked: !!g, 'aria-label': `Da viagem: ${nome}`, onchange: e => {
      if (e.target.checked) { try { V.liga(v, t.id, V.catSugerida(t)); } catch (x) { e.target.checked = false; return toast(x.message, true); } } else V.desliga(v, t.id);
      app.salvar();
    } }), h('span', null, h('strong', null, t.desc), h('br'), h('small', { class: 'mudo' }, `${dia(t.date)}${t.time ? ' ' + t.time : ''} · ${t.account || 'sem conta'}${g?.orig ? ` · ${naMoeda(v, g.orig)}` : ''}`))),
    h('span', { class: 'num' }, brl(-t.amount)),
    g && h('select', { class: 'vg-cat', 'aria-label': `Categoria da viagem de ${nome}`, value: g.cat, onchange: e => { V.liga(v, t.id, e.target.value); app.salvar(); } }, V.CATS.map(([c, n]) => h('option', { value: c }, n))));
}
function folhaGastos(app, v, P) {
  const s = app.state, cand = V.candidatos(v, s.tx), ids = new Set(cand.map(t => t.id)), fora = P.itens.filter(i => !ids.has(i.t.id)).map(i => i.t);
  const marcados = cand.filter(t => V.ligado(v, t.id)).length;
  const marcarTodos = cand.length > 1 && marcados < cand.length && h('button', { class: 'bt txt', onclick: () => { let n = 0; try { for (const t of cand) if (!V.ligado(v, t.id)) { V.liga(v, t.id, V.catSugerida(t)); n++; } } catch (x) { toast(x.message, true); } app.salvar(); toast(`${plural(n, 'lançamento marcado', 'lançamentos marcados')} como da viagem.`); } }, 'Marcar todos');
  return folha('Gastos da viagem',
    h('p', { class: 'mudo' }, `Sem redigitar: aqui aparecem os lançamentos de ${dia(v.ida)} a ${dia(v.volta)}. Marque os que foram da viagem e escolha a categoria. Gastos novos podem ser lançados aqui${v.moeda !== 'BRL' ? ', com a conversão da moeda' : ''}.`),
    trio([['Gasto até agora', brl(P.total)], v.pessoas > 1 && ['Por pessoa', brl(P.porPessoa)], P.sit.fase !== 'depois' && P.orc > 0 && ['Sobra por dia', P.sit.restantes ? brl(P.porDia) : '—']]),
    P.sit.fase !== 'depois' && P.orc > 0 && h('p', { class: 'mudo peq' }, P.sobra >= 0 ? `Sobram ${brl(P.sobra)} do orçamento para ${plural(P.sit.restantes, 'dia', 'dias')}${P.sit.fase === 'durante' ? ', contando hoje' : ''}.` : `O gasto passou ${brl(-P.sobra)} do orçamento.`),
    h('div', { class: 'linha' }, h('button', { class: 'bt pri', onclick: () => lancarGasto(app, v) }, 'Lançar gasto'), marcarTodos),
    cand.length ? h('ul', { class: 'pilha j vg-gastos' }, cand.slice(0, 300).map(t => linhaGasto(app, v, t)))
      : h('p', { class: 'mudo' }, P.sit.fase === 'antes' ? 'Durante a viagem, os lançamentos destas datas aparecem aqui para você marcar.' : `Nenhum lançamento de ${dia(v.ida)} a ${dia(v.volta)} ainda. Importe o extrato ou a fatura quando chegar, ou lance os gastos aqui.`),
    cand.length > 300 && h('p', { class: 'mudo peq' }, 'Mostrando os 300 primeiros lançamentos das datas.'),
    fora.length > 0 && h('details', null, h('summary', null, `Marcados com data fora da viagem (${fora.length})`), h('ul', { class: 'pilha j vg-gastos' }, fora.map(t => linhaGasto(app, v, t)))),
    P.reservas > 0 && h('p', { class: 'mudo peq' }, `O gasto inclui ${brl(P.reservas)} das reservas.`));
}

/* ---------- Resumo final ---------- */
function frases(v, R) {
  const fim = R.sit.fase === 'depois', out = [];
  if (!R.total) return ['Ainda não há gastos marcados nem reservas nesta viagem.'];
  out.push(`${fim ? 'A viagem custou' : 'Até agora, a viagem custou'} ${brl(R.total)}${v.pessoas > 1 ? `, ${brl(R.porPessoa)} por pessoa` : ''}${fim ? ` e ${brl(R.mediaDia)} por dia, em média` : ''}.`);
  if (R.orc) out.push(R.sobra >= 0 ? `${fim ? 'Ficou' : 'Está'} ${brl(R.sobra)} abaixo do planejado, que era de ${brl(R.orc)}.` : `Passou ${brl(-R.sobra)} do planejado, que era de ${brl(R.orc)}.`);
  if (R.maior) out.push(`${R.maior.nome} foi o que mais pesou: ${brl(R.maior.gasto)}, ${pct(R.maior.parte)} do total.`);
  if (R.passou.length) out.push(`Passou do planejado em ${lista(R.passou.slice(0, 3).map(x => `${x.nome.toLowerCase()} (${brl(x.excesso)} a mais)`))}.`);
  if (R.semPlano.length) out.push(`Sem valor planejado: ${lista(R.semPlano.map(x => `${x.nome.toLowerCase()} (${brl(x.gasto)})`))}. Vale prever na próxima viagem.`);
  if (fim && R.orc && R.sobra >= 0 && !R.passou.length) out.push('Todas as categorias ficaram dentro do planejado.');
  return out;
}
function dividirBt(app, v) {
  const ym = v.ida.slice(0, 7), outro = v.volta.slice(0, 7) !== ym;
  return h('button', { class: 'bt', onclick: () => { app.ir('dividir', { ym }); if (outro) toast(`A tela Dividir despesas trabalha por mês: abri ${mesTxt(ym)}. Os gastos de ${mesTxt(v.volta.slice(0, 7))} ficam no mês seguinte.`); } }, 'Dividir com quem foi');
}
function folhaResumo(app, v, R) {
  const fim = R.sit.fase === 'depois';
  return folha(fim ? 'Resumo da viagem' : 'Resumo até agora',
    h('div', { class: 'pilha j' }, frases(v, R).map((t, i) => h('p', { class: i ? '' : 'frase vg-frase' }, t))),
    v.pessoas > 1 && R.total > 0 && [h('p', { class: 'mudo peq' }, 'A tela Dividir despesas reparte os gastos do mês entre as pessoas cadastradas lá e mostra quem deve a quem, com o Pix do acerto. Ela ainda não separa só a viagem: confira a lista de gastos de lá e tire o que não foi da viagem.'), h('div', null, dividirBt(app, v))]);
}

/* ---------- Tela da viagem ---------- */
const fraseTopo = (v, P) => { const s = P.sit, d = P.dias;
  return s.fase === 'antes' ? (s.faltam === 1 ? `Falta 1 dia para ${v.nome}.` : `Faltam ${s.faltam} dias para ${v.nome}.`)
    : s.fase === 'durante' ? (P.orc ? (P.sobra >= 0 ? `Dia ${s.dia} de ${d}: sobram ${brl(P.porDia)} por dia.` : `Dia ${s.dia} de ${d}: o orçamento já passou ${brl0(-P.sobra)}.`) : `Dia ${s.dia} de ${d} da viagem.`)
    : `${v.nome} terminou.`; };
/** Topo da viagem: antes, quanto falta guardar; durante, quanto sobra por dia; depois, quanto custou. */
function resumoViagem(v, P, R) {
  const s = P.sit, G = V.guardar(v, hoje()), frase = fraseTopo(v, P);
  if (s.fase === 'antes') return resumoTela({ rotulo: 'Falta guardar', valor: G.total ? brl0(G.falta) : 'Sem orçamento', tom: G.total && !G.falta ? 'pos' : null,
    frase: [frase, G.total && G.falta && G.meses ? `Guarde ${brl0(G.porMes)} por mês até ${mesTxt(G.ate)}.` : !G.total ? 'Monte o orçamento para saber quanto guardar.' : ''].filter(Boolean).join(' ') });
  if (s.fase === 'durante') return resumoTela({ rotulo: P.orc ? (P.sobra >= 0 ? 'Sobra por dia' : 'Passou do orçamento') : 'Gasto até agora', valor: P.orc ? (P.sobra >= 0 ? brl(P.porDia) : brl0(-P.sobra)) : brl(P.total), tom: P.orc && P.sobra < 0 ? 'neg' : null, frase: `${frase} Gasto até agora: ${brl(P.total)}.` });
  return resumoTela({ rotulo: 'A viagem custou', valor: brl(R.total), tom: R.orc ? (R.sobra >= 0 ? 'pos' : 'neg') : null, frase: R.orc ? (R.sobra >= 0 ? `${brl(R.sobra)} abaixo do planejado.` : `${brl(-R.sobra)} acima do planejado.`) : `${v.nome} terminou.` });
}
function topo(v, P) {
  const d = P.dias;
  return folha(null,
    h('p', { class: 'mudo' }, [v.destino, `${dia(v.ida)} a ${dia(v.volta)} (${plural(d, 'dia', 'dias')}, contando a ida e a volta)`, plural(v.pessoas, 'pessoa', 'pessoas'), v.moeda !== 'BRL' && `${simbolo(v)}, ${cotTxt(v)}`].filter(Boolean).join(' · ')),
    trio([['Orçamento', ambos(v, P.orc, V.orcamentoMoeda(v))], ['Gasto', brl(P.total)], P.orc > 0 && [P.sobra >= 0 ? 'Sobra' : 'Passou', brl(Math.abs(P.sobra))], P.orc > 0 && v.pessoas > 1 && ['Orçamento por pessoa', brl(P.orcPorPessoa)]]),
    P.orc > 0 && barra(P.orc ? P.total / P.orc * 100 : 0, P.total > P.orc ? 'passou' : ''));
}
function premissas(v) {
  return h('details', { class: 'folha' }, h('summary', null, 'Premissas e como o app calcula'), h('div', { class: 'pilha j' },
    h('p', null, `Dias de viagem: ${plural(V.dias(v), 'dia', 'dias')}, contando o dia da ida e o da volta. É por eles que o app multiplica os valores por dia. Para mudar, edite as datas.`),
    v.moeda !== 'BRL' && h('p', null, `Cotação da viagem: ${cotTxt(v)}. Ela converte o orçamento digitado em ${simbolo(v)}. Cada gasto lançado pode usar a cotação do dia.`),
    v.moeda !== 'BRL' && h('p', null, termo('iof', 'IOF'), ` no cartão internacional: ${iofTxt(v)} sobre o valor em reais. É a alíquota de hoje para compras e saques no exterior com cartão, cartão pré-pago e compra de moeda em espécie, pelo `,
      h('a', { href: V.IOF_LINK, target: '_blank', rel: 'noopener noreferrer' }, V.IOF_FONTE), '. É uma estimativa: a alíquota muda por decreto, e o banco ainda usa a cotação dele. Para mudar, edite a viagem.'),
    h('p', null, 'Quanto guardar: orçamento menos reservas compradas e menos o que já guardou, dividido pelos meses que faltam, contando o mês atual e sem contar o mês da ida.'),
    h('p', null, 'Gasto da viagem: reservas mais os lançamentos que você marcou. Um estorno marcado desconta. Sobra por dia: o que sobra do orçamento dividido pelos dias que faltam, contando hoje.')));
}
function detalhe(app, v) {
  const P = V.painel(v, app.state.tx, hoje()), R = V.resumo(v, app.state.tx, hoje()), fase = P.sit.fase;
  const antes = folhaAntes(app, v, P), gastos = folhaGastos(app, v, P), orc = folhaOrcamento(app, v, P), res = fase === 'antes' && !R.total ? null : folhaResumo(app, v, R);
  const ordem = fase === 'antes' ? [orc, antes, gastos, res] : fase === 'durante' ? [gastos, orc, antes, res] : [res, orc, gastos, antes];
  const [primeira, ...resto] = ordem.filter(Boolean);
  return [cab(v.nome, h('button', { class: 'bt txt', onclick: () => app.ir('viagem') }, 'Todas as viagens'), h('button', { class: 'bt', onclick: () => editarViagem(app, v) }, 'Editar viagem')),
    h('div', { class: 'pilha' }, resumoViagem(v, P, R), primeira,
      verDetalhes('viagem', 'Ver orçamento, reservas, gastos e premissas', topo(v, P), ...resto, premissas(v),
      h('div', null, h('button', { class: 'bt txt perigo', onclick: async () => {
        if (!await confirmar(`Excluir ${v.nome}`, 'A viagem sai do app, com o orçamento, as reservas e as marcações. Os lançamentos continuam em Lançamentos.', 'Excluir')) return;
        const L = st(app).lista, i = L.indexOf(v); if (i < 0) return; L.splice(i, 1); app.params = {}; app.salvar();
        toast(`${v.nome} excluída.`, false, { rotulo: 'Desfazer', fn: () => { L.splice(Math.min(i, L.length), 0, v); app.salvar(); } });
      } }, 'Excluir viagem'))))];
}

/* ---------- Lista de viagens ---------- */
function cartaoViagem(app, v) {
  const P = V.painel(v, app.state.tx, hoje()), s = P.sit;
  const chip = s.fase === 'antes' ? h('span', { class: 'chip' }, s.faltam === 1 ? 'amanhã' : `em ${s.faltam} dias`) : s.fase === 'durante' ? h('span', { class: 'chip hoje' }, 'em andamento') : h('span', { class: 'chip paga' }, 'concluída');
  return h('li', { class: 'vg-cartao' },
    h('div', { class: 'linha' }, h('h3', null, v.nome), chip),
    h('p', { class: 'mudo' }, [v.destino, `${dia(v.ida)} a ${dia(v.volta)}`, plural(v.pessoas, 'pessoa', 'pessoas')].filter(Boolean).join(' · ')),
    P.orc > 0 ? [barra(P.total / P.orc * 100, P.total > P.orc ? 'passou' : ''), h('p', null, `${brl(P.total)} de ${brl(P.orc)}`, P.orc >= P.total ? `, sobram ${brl(P.sobra)}.` : `, passou ${brl(-P.sobra)}.`)] : h('p', { class: 'mudo' }, 'Orçamento ainda não montado.'),
    h('div', null, h('button', { class: 'bt pri', 'aria-label': `Abrir ${v.nome}`, onclick: () => app.ir('viagem', { viagem: v.id }) }, 'Abrir')));
}
function listaViagens(app, t) {
  const L = st(app).lista, hj = hoje();
  const prox = L.filter(v => v.volta >= hj).sort((a, b) => a.ida.localeCompare(b.ida)), foram = L.filter(v => v.volta < hj).sort((a, b) => b.ida.localeCompare(a.ida));
  const novo = L.length < V.MAX_VIAGENS && h('button', { class: 'bt' + (L.length ? '' : ' pri'), onclick: () => editarViagem(app) }, 'Nova viagem');
  const topoL = cab(t, h('button', { class: 'bt txt', onclick: () => app.ir('ferramentas') }, 'Todas as ferramentas'), L.length > 0 && novo);
  if (!L.length) return [topoL, folha(null, h('div', { class: 'vazio' },
    h('p', { class: 'frase' }, 'Planeje a viagem sem planilha e sem susto na volta.'),
    h('p', null, 'O app monta o orçamento por categoria, mostra quanto guardar por mês até a data e, durante a viagem, junta os gastos que já estão nos seus lançamentos, sem redigitar.'),
    h('ol', { class: 'passos-num' }, h('li', null, 'Crie a viagem com as datas, o número de pessoas e a moeda.'), h('li', null, 'Monte o orçamento: transporte, hospedagem, alimentação, passeios, compras, seguro e outros.'), h('li', null, 'Inclua as reservas que já comprou e veja quanto guardar por mês.'), h('li', null, 'Na viagem e na volta, marque os gastos e veja o resumo.')),
    novo))];
  return [topoL, h('div', { class: 'pilha' }, resumoLista(app, prox, foram),
    prox.length > 0 && folha('Próximas e em andamento', h('ul', { class: 'pilha vg-lista' }, prox.map(v => cartaoViagem(app, v)))),
    foram.length > 0 && verDetalhes('viagem-lista', `Ver as viagens que já foram (${foram.length})`, folha('Viagens que já foram', h('ul', { class: 'pilha vg-lista' }, foram.map(v => cartaoViagem(app, v))))))];
}
/** Topo da lista: a próxima viagem e quanto falta guardar (ou quanto sobra por dia, se já começou). */
function resumoLista(app, prox, foram) {
  const v = prox[0];
  if (!v) return resumoTela({ rotulo: 'Próxima viagem', valor: 'Nenhuma marcada', frase: `${plural(foram.length, 'viagem já foi', 'viagens já foram')}. Toque em Nova viagem para planejar a próxima.` });
  const P = V.painel(v, app.state.tx, hoje()), G = V.guardar(v, hoje()), ver = [`Ver ${v.nome}`, () => app.ir('viagem', { viagem: v.id }), 'pri'];
  if (P.sit.fase === 'durante') return resumoTela({ rotulo: `${v.nome}: sobra por dia`, valor: P.orc ? (P.sobra >= 0 ? brl(P.porDia) : `−${brl0(-P.sobra)}`) : brl(P.total), tom: P.orc && P.sobra < 0 ? 'neg' : null, frase: fraseTopo(v, P), acoes: [ver] });
  return resumoTela({ rotulo: `Falta guardar para ${v.nome}`, valor: G.total ? brl0(G.falta) : 'Sem orçamento', tom: G.total && !G.falta ? 'pos' : null,
    frase: [fraseTopo(v, P), G.total && G.falta && G.meses ? `Guarde ${brl0(G.porMes)} por mês até ${mesTxt(G.ate)}.` : ''].filter(Boolean).join(' '), acoes: [ver] });
}

function tela(app, t) {
  const v = app.params.viagem && achar(app, app.params.viagem);
  return v ? detalhe(app, v) : listaViagens(app, t);
}

export const TELAS = { viagem: ['Viagens', tela] };
export const FERR = [['viagem', 'Viagens', 'Orçamento da viagem por categoria, quanto guardar por mês até a data e os gastos da viagem juntados a partir dos seus lançamentos, com conversão de moeda.']];

/** Só quando importa: viagem em andamento, ou que acabou sem nenhum gasto marcado. */
export function avisos(app) {
  const hj = hoje(), out = [];
  for (const v of st(app).lista) {
    const s = V.situacao(v, hj);
    if (s.fase === 'durante') { const P = V.painel(v, app.state.tx, hj); out.push([P.orc ? (P.sobra >= 0 ? `${v.nome}: sobram ${brl(P.porDia)} por dia até a volta.` : `${v.nome}: o orçamento já passou ${brl0(-P.sobra)}.`) : `${v.nome} está em andamento. Marque os gastos para acompanhar.`, 'Abrir viagem', () => app.ir('viagem', { viagem: v.id })]); }
    else if (s.fase === 'depois' && s.passaram <= 10 && !v.gastos.length) out.push([`${v.nome} terminou. Marque os gastos da viagem para ver o resumo.`, 'Marcar gastos', () => app.ir('viagem', { viagem: v.id })]);
  }
  return out.slice(0, 2);
}
export const blocoVisao = () => null;
