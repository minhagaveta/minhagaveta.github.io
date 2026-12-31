// Telas de: cartoes. Cartões de crédito, parcelas futuras e calculadoras de crédito.
import { h, brl, brl0, dec, dia, mesNome, plural, toast, campo, janela, confirmar, barras, tabela, resumoTela, verDetalhes } from './ui.js';
import { parseMoney } from './parsers.js';
import { typical, mesLocal } from './finance.js';
import { termo } from './glossario.js';
import { taxaAtual } from './taxas.js';
import * as C from './cartoes-calc.js';

const cab = (t, ...a) => h('div', { class: 'cab' }, h('h1', null, t), a.some(Boolean) && h('div', { class: 'acoes' }, a.filter(Boolean)));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const reais = c => c ? (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
const dinheiro = (name, c, p = {}) => h('input', { name, inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', value: reais(c), ...p });
const lerValor = (v, rotulo) => { const s = String(v ?? '').trim(); if (!s) return 0; const n = parseMoney(s); if (n == null || n < 0) throw new Error(`${rotulo}: informe um valor como 1.250,00.`); return n; };
/** Porcentagem digitada ("1,99" ou "1,99%") como número, ou null se vazia ou inválida. */
const lerPct = v => { const s = String(v ?? '').replace('%', '').trim(); if (!s) return null; const n = parseMoney(s); return n == null || n < 0 ? null : n / 100; };
const lerInt = v => { const n = Number(String(v ?? '').trim()); return Number.isInteger(n) ? n : null; };
const hoje = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const mesCurto = ym => new Date(ym + '-15T12:00').toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }).replace('.', '').replace(' de ', '/');
const diaMes = iso => dia(iso).slice(0, 5);
const percent = (n, d = 2) => dec(n, d) + '%';
const EDU = 'Conteúdo educativo, não é recomendação de investimento.';
const VER = 5; // itens à vista antes do "Ver detalhes"

const nomesCartoes = s => [...new Set([...s.accounts.filter(a => a.type === 'cartao').map(a => a.name), ...Object.keys(s.cards || {}), ...(s.installments || []).map(x => x.card).filter(Boolean)])];
const configurado = c => c && c.close && c.due;

/* ---------- Abas ---------- */
const ABAS = [['parcelas', 'Parcelas'], ['cartoes', 'Seus cartões'], ['avista', 'À vista ou parcelado'], ['cet', 'Custo real (CET)'], ['portabilidade', 'Portabilidade']];
/** A tela, com as abas. `onde`: em qual tela as abas trocam (a tela fundida Contas e automáticos usa a sua, com o modo dela). */
export function telaCartoes(app, t, onde = { tela: 'cartoes', params: {} }) {
  const aba = ABAS.some(([k]) => k === app.params.aba) ? app.params.aba : 'parcelas';
  const nav = h('div', { class: 'abas cartoes-abas', role: 'tablist', 'aria-label': 'Partes desta tela' }, ABAS.map(([k, n]) => h('button', { type: 'button', role: 'tab', id: 'aba-' + k, 'aria-selected': String(k === aba), onclick: () => app.ir(onde.tela, { ...onde.params, aba: k }) }, n)));
  requestAnimationFrame(() => { const b = nav.querySelector('[aria-selected=true]'); if (b) nav.scrollLeft = b.offsetLeft - (nav.clientWidth - b.offsetWidth) / 2; }); // no celular, a aba escolhida fica à vista
  return [cab(t), nav, h('div', { class: 'pilha cartoes', role: 'tabpanel', 'aria-labelledby': 'aba-' + aba }, CORPO[aba](app))];
}

/* ---------- Calculadoras: campos que recalculam enquanto a pessoa digita ---------- */
const memo = {}; // o que foi digitado fica enquanto o app está aberto (não vai para o cofre)
function calculadora(chave, campos, calcula) {
  const m = memo[chave] ||= {}, res = h('div', { class: 'pilha j', 'aria-live': 'polite' });
  const els = Object.fromEntries(campos.map(([n, , el]) => { if (m[n] != null) el.value = m[n]; el.id = `${chave}-${n}`; return [n, el]; }));
  const roda = () => { const v = Object.fromEntries(Object.entries(els).map(([n, el]) => [n, el.value])); Object.assign(m, v); let out; try { out = calcula(v); } catch (x) { out = h('p', { class: 'nota erro' }, x.message); } res.replaceChildren(...[out].flat().filter(Boolean)); };
  for (const el of Object.values(els)) el.addEventListener('input', roda);
  roda();
  return [h('div', { class: 'grade' }, campos.map(([, rot, el, dica]) => campo(rot, el, dica))), res];
}
const pctIn = (name, ph) => h('input', { name, inputmode: 'decimal', autocomplete: 'off', placeholder: ph });
const intIn = (name, ph) => h('input', { name, inputmode: 'numeric', autocomplete: 'off', placeholder: ph });
const resumo = itens => h('dl', { class: 'trio' }, itens.filter(Boolean).map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b))));

/* ---------- Parcelas ---------- */
function parcelas(app) {
  const s = app.state, ym = mesLocal(), r = C.mapa(C.todasCompras(s), ym), nomes = [...new Set([...nomesCartoes(s), ...Object.keys(r.preso)])];
  const novo = h('button', { class: 'bt pri', onclick: () => editarParcelada(app) }, 'Nova compra parcelada');
  const intro = h('p', { class: 'mudo', style: { maxWidth: '68ch' } }, 'Cada compra parcelada prende uma parte do limite e das próximas faturas. Aqui você vê quanto já está comprometido nos próximos 12 meses, antes de fazer uma compra nova. Veja o que é ', termo('parcelamento-sem-juros', 'parcelamento sem juros'), ' e como funciona a ', termo('fatura', 'fatura'), '.');
  if (!r.ativas.length && !r.terminadas.some(c => c.origem === 'manual')) return [intro, folha('Compras parceladas', h('div', { class: 'vazio' },
    h('p', null, 'Nenhuma compra parcelada por enquanto. A Gaveta procura as parcelas nas faturas de cartão importadas, em descrições como "PARC 03/10", "Parcela 3 de 10" ou "AMAZON 2/6".'),
    h('p', { class: 'mudo peq' }, 'Se a fatura não traz o número da parcela, inclua a compra à mão.'), novo))];
  const out = [], det = [intro];
  // Limite preso por cartão
  const comLimite = nomes.filter(n => r.preso[n] || s.cards?.[n]?.limit);
  if (comLimite.length) det.push(folha('Limite preso em parcelas', h('p', { class: 'mudo peq' }, 'É a soma das parcelas que ainda vão cair, incluindo a deste mês. Esse valor fica bloqueado no limite até cada parcela ser paga.'),
    h('ul', { class: 'pilha j' }, comLimite.map(n => {
      const preso = r.preso[n] || 0, lim = s.cards?.[n]?.limit || 0, usado = lim ? preso / lim * 100 : 0;
      return h('li', { class: 'pilha j item-lista' }, h('div', { class: 'linha' }, h('strong', null, n), h('span', { class: 'empurra num' }, brl(preso))),
        lim ? [h('div', { class: 'medidor' }, h('i', { class: usado > 100 ? 'passou' : usado > 70 ? 'cheio' : null, style: { width: Math.min(100, usado) + '%' } })),
          h('p', { class: 'mudo peq' }, preso > lim ? `As parcelas passam do limite de ${brl0(lim)}.` : `${dec(usado, 0)}% do limite de ${brl0(lim)}. Sobram ${brl(lim - preso)} para compras novas, sem contar o que já foi gasto à vista nesta fatura.`)]
          : h('button', { class: 'bt txt', onclick: () => configurar(app, n) }, 'Informar o limite deste cartão'));
    }))));
  // Próximos 12 meses
  const algum = r.meses.some(m => m.total);
  det.push(folha('Já comprometido nas próximas faturas', algum ? [
    barras(r.meses.map(m => ({ nome: mesCurto(m.ym), valor: m.total, texto: brl0(m.total), dica: `${mesNome(m.ym)}: ${brl(m.total)}` + Object.entries(m.porCartao).map(([c, v]) => `\n${c}: ${brl(v)}`).join('') }))),
    h('p', { class: 'mudo peq' }, 'Mês da fatura, ou seja, do vencimento. Compras novas e gastos à vista vêm por cima desses valores.'),
    tabela(['Mês', ...Object.keys(r.preso), 'Total'], r.meses.map(m => [mesNome(m.ym), ...Object.keys(r.preso).map(c => brl(m.porCartao[c] || 0)), brl(m.total)]))
  ] : h('p', { class: 'mudo' }, 'Nenhuma parcela nos próximos 12 meses.')));
  // Lista de compras
  const item = c => h('li', { class: 'linha item-lista' }, h('div', { style: { flex: '1 1 220px' } }, h('strong', null, c.desc),
    h('p', { class: 'mudo peq' }, c.terminou ? `${c.card || 'Sem cartão'} · ${plural(c.n, 'parcela', 'parcelas')} de ${brl(c.value)} · terminou em ${mesNome(c.ultima).toLowerCase()}` : `${c.card || 'Sem cartão'} · ${brl(c.value)} por mês · parcela ${c.prox} de ${c.n} · termina em ${mesNome(c.ultima).toLowerCase()}`),
    !c.terminou && h('p', { class: 'peq' }, `Faltam ${plural(c.faltam, 'parcela', 'parcelas')}: ${brl(c.restante)}.`), c.origem === 'fatura' && h('p', { class: 'mudo peq' }, 'Achada na fatura importada.')),
    c.origem === 'manual' && h('button', { class: 'bt txt', 'aria-label': `Editar ${c.desc}`, onclick: () => editarParcelada(app, s.installments.find(x => x.id === c.id)) }, 'Editar'),
    c.origem === 'manual' && h('button', { class: 'bt txt perigo', 'aria-label': `Excluir ${c.desc}`, onclick: async () => { if (await confirmar(`Excluir ${c.desc}`, 'A compra sai do mapa de parcelas. Seus lançamentos não mudam.', 'Excluir')) { s.installments = s.installments.filter(x => x.id !== c.id); app.salvar(); } } }, 'Excluir'));
  const fim = r.terminadas.filter(c => c.origem === 'manual');
  out.push(folha('Compras parceladas', r.ativas.length ? [h('ul', { class: 'pilha j' }, r.ativas.slice(0, VER).map(item)), r.ativas.length > VER && verDetalhes('cartoes-parcelas-lista', `Ver mais ${plural(r.ativas.length - VER, 'compra', 'compras')}`, h('ul', { class: 'pilha j' }, r.ativas.slice(VER).map(item)))] : h('p', { class: 'mudo' }, 'Nenhuma compra com parcelas a pagar.'),
    fim.length > 0 && h('details', null, h('summary', null, `Compras incluídas à mão que já terminaram (${fim.length})`), h('ul', { class: 'pilha j' }, fim.map(item))),
    h('p', { class: 'mudo peq' }, 'Nas faturas importadas, a Gaveta usa a parcela mais recente de cada compra e projeta as que faltam. Se você incluir à mão uma compra que também aparece na fatura, ela conta duas vezes: exclua a versão manual.')));
  det.push(avisoParcelas(app));
  const doAno = r.meses.reduce((a, m) => a + m.total, 0), passou = nomes.filter(n => s.cards?.[n]?.limit && (r.preso[n] || 0) > s.cards[n].limit);
  const topo = resumoTela({ rotulo: `Parcelas na fatura de ${mesNome(ym).split(' ')[0].toLowerCase()}`, valor: brl(r.meses[0].total), tom: passou.length ? 'neg' : null,
    frase: `${plural(r.ativas.length, 'compra parcelada em andamento', 'compras parceladas em andamento')}. Nos próximos 12 meses: ${brl(doAno)}.${passou.length ? ` As parcelas passam do limite em ${passou.join(', ')}.` : ''}`,
    acoes: [['Nova compra parcelada', () => editarParcelada(app), 'pri']] });
  return [topo, ...out, verDetalhes('cartoes-parcelas', 'Ver o limite preso, os próximos 12 meses e o aviso', det)];
}
function avisoParcelas(app) {
  const s = app.state, prox = C.somaMes(mesLocal(), 1), total = C.mapa(C.todasCompras(s), prox, 1).meses[0].total, renda = typical(s).income;
  const inp = intIn('pct', '30'); inp.value = s.cardsPref.pct; inp.id = 'aviso-pct';
  const salva = () => { const n = lerInt(inp.value); if (n == null || n < 5 || n > 100) return toast('Use um número inteiro de 5 a 100.', true); s.cardsPref.pct = n; app.salvar(); toast('Aviso ajustado.'); };
  return folha('Aviso de parcelas altas', h('p', null, renda > 0 ? `As parcelas de ${mesNome(prox).toLowerCase()} somam ${brl(total)}, ${dec(total / renda * 100)}% da sua receita típica de ${brl0(renda)}.` : 'Para comparar as parcelas com a sua renda, importe o extrato da conta onde o salário cai.'),
    h('p', { class: 'mudo peq' }, 'A Visão geral avisa quando as parcelas do próximo mês passam desta parte da receita típica (a mediana dos últimos meses). Muita gente usa 30% como teto para não apertar o orçamento.'),
    h('div', { class: 'linha' }, campo('Avisar acima de (% da receita)', inp), h('button', { class: 'bt', onclick: salva }, 'Salvar')));
}
function editarParcelada(app, x) {
  const s = app.state, nomes = nomesCartoes(s), lista = h('datalist', { id: 'cartoes-nomes' }, nomes.map(n => h('option', { value: n })));
  return janela(x ? 'Editar compra parcelada' : 'Nova compra parcelada', h('div', { class: 'pilha' },
    campo('Descrição', h('input', { name: 'desc', required: true, maxlength: 80, value: x?.desc || '', placeholder: 'Ex.: Geladeira' })),
    campo('Cartão', h('input', { name: 'card', list: 'cartoes-nomes', maxlength: 80, value: x?.card || nomes[0] || '', placeholder: 'Ex.: Cartão Nubank' }), 'Escolha da lista ou digite outro nome.'), lista,
    h('div', { class: 'grade' }, campo('Valor de cada parcela', dinheiro('valor', x?.value)), campo('Número de parcelas', h('input', { name: 'n', inputmode: 'numeric', autocomplete: 'off', value: x?.n || '', placeholder: '10' })),
      campo('Mês da primeira parcela', h('input', { type: 'month', name: 'first', required: true, value: x?.first || mesLocal() }), 'O mês da fatura em que a primeira parcela vence.'))),
    { ok: x ? 'Salvar' : 'Incluir', onOk: f => {
      const desc = String(f.get('desc') || '').trim().slice(0, 80), value = lerValor(f.get('valor'), 'Valor da parcela'), n = lerInt(f.get('n')), first = String(f.get('first') || '');
      if (!desc) throw new Error('Informe a descrição.'); if (!value) throw new Error('Informe o valor de cada parcela.');
      if (n == null || n < 1 || n > C.MAX_PARCELAS) throw new Error(`Informe o número de parcelas, de 1 a ${C.MAX_PARCELAS}.`); if (!/^\d{4}-\d{2}$/.test(first)) throw new Error('Informe o mês da primeira parcela.');
      const novo = { id: x?.id || crypto.randomUUID(), desc, card: String(f.get('card') || '').trim().slice(0, 80), value, n, first };
      if (x) Object.assign(x, novo); else if (s.installments.length >= C.MAX_PARCELADAS) throw new Error(`O limite é de ${C.MAX_PARCELADAS} compras.`); else s.installments.push(novo);
      app.salvar(); toast(x ? 'Compra atualizada.' : 'Compra parcelada incluída.');
    } });
}

/* ---------- Seus cartões e melhor dia ---------- */
function configurar(app, nome) {
  const s = app.state, c = s.cards[nome] || {}, diaIn = (name, v) => h('input', { name, inputmode: 'numeric', autocomplete: 'off', placeholder: '1 a 31', value: v || '' });
  return janela(nome ? `Configurar ${nome}` : 'Incluir cartão', h('div', { class: 'pilha' },
    !nome && campo('Nome do cartão', h('input', { name: 'nome', required: true, maxlength: 80, placeholder: 'Ex.: Cartão Itaú' })),
    h('div', { class: 'grade' }, campo('Dia do fechamento', diaIn('close', c.close), 'No app do banco aparece como fechamento ou corte da fatura.'), campo('Dia do vencimento', diaIn('due', c.due), 'O dia em que a fatura precisa ser paga.'), campo('Limite total', dinheiro('limit', c.limit), 'Opcional. Serve para mostrar quanto as parcelas prendem.')),
    h('p', { class: 'mudo peq' }, 'Esses dados ficam só no seu cofre cifrado. Não peça nem digite o número do cartão: a Gaveta não precisa dele.')),
    { ok: 'Salvar', onOk: f => {
      const n = nome || String(f.get('nome') || '').trim().slice(0, 80), close = lerInt(f.get('close')), due = lerInt(f.get('due')), limit = lerValor(f.get('limit'), 'Limite');
      if (!n) throw new Error('Informe o nome do cartão.'); if (!nome && s.cards[n]) throw new Error('Já existe um cartão com esse nome.');
      if (close == null || close < 1 || close > 31) throw new Error('Informe o dia do fechamento, de 1 a 31.'); if (due == null || due < 1 || due > 31) throw new Error('Informe o dia do vencimento, de 1 a 31.');
      if (due === close) throw new Error('O vencimento costuma vir uns 7 a 10 dias depois do fechamento. Confira os dois dias.');
      if (!s.cards[n] && Object.keys(s.cards).length >= C.MAX_CARTOES) throw new Error(`O limite é de ${C.MAX_CARTOES} cartões.`);
      s.cards[n] = { close, due, limit }; app.salvar(); toast('Cartão configurado.');
    } });
}
function seusCartoes(app) {
  const s = app.state, nomes = nomesCartoes(s), hj = hoje(), incluir = h('button', { class: 'bt', onclick: () => configurar(app) }, 'Incluir outro cartão');
  const intro = h('p', { class: 'mudo', style: { maxWidth: '68ch' } }, 'Com o dia do fechamento e o do vencimento, a Gaveta mostra o ', termo('melhor-dia', 'melhor dia de compra'), ', em que fatura cai cada compra e avisa quando a fatura está para fechar.');
  const item = n => {
    const c = s.cards[n];
    if (!configurado(c)) return h('li', { class: 'linha item-lista' }, h('div', { style: { flex: '1 1 220px' } }, h('strong', null, n), h('p', { class: 'mudo peq' }, 'Falta informar o fechamento e o vencimento.')), h('button', { class: 'bt pri', onclick: () => configurar(app, n) }, 'Configurar'));
    const m = C.melhorDia(c, hj), f = C.faturaDaCompra(hj, c), d = C.diasAteFechar(hj, c);
    return h('li', { class: 'linha item-lista' }, h('div', { class: 'pilha j', style: { flex: '1 1 260px' } }, h('strong', null, n),
      h('p', { class: 'peq' }, `Fecha no dia ${c.close} e vence no dia ${c.due}${c.limit ? `. Limite de ${brl0(c.limit)}` : ''}.`),
      h('p', null, `Melhor dia de compra: dia ${m.dia}. Comprando nesse dia, você só paga em cerca de ${m.dias} dias.`),
      h('p', { class: 'mudo peq' }, d === 0 ? `A fatura fecha hoje e vence em ${dia(f.vence)}.` : `Próximo fechamento em ${diaMes(f.fecha)} (${d === 1 ? 'amanhã' : `daqui a ${d} dias`}). Essa fatura vence em ${dia(f.vence)}.`)),
      h('button', { class: 'bt txt', 'aria-label': `Configurar ${n}`, onclick: () => configurar(app, n) }, 'Alterar'),
      h('button', { class: 'bt txt perigo', 'aria-label': `Apagar a configuração de ${n}`, onclick: async () => { if (await confirmar(`Apagar a configuração de ${n}`, 'O fechamento, o vencimento e o limite deste cartão saem da Gaveta. Lançamentos e parcelas não mudam.', 'Apagar')) { delete s.cards[n]; app.salvar(); } } }, 'Apagar'));
  };
  const out = [folha('Seus cartões', nomes.length ? h('ul', { class: 'pilha j' }, nomes.map(item)) : h('p', { class: 'mudo' }, 'Nenhum cartão ainda. Importe uma fatura ou inclua o cartão aqui.'), h('div', null, incluir))];
  const prontos = nomes.filter(n => configurado(s.cards[n])), det = [intro];
  if (prontos.length) {
    const sel = h('select', { name: 'cartao' }, prontos.map(n => h('option', { value: n }, n))), data = h('input', { type: 'date', name: 'data', value: hj });
    det.push(folha('Em que fatura cai esta compra?', ...calculadora('fatura', [['cartao', 'Cartão', sel], ['data', 'Data da compra', data]], v => {
      const c = s.cards[v.cartao]; if (!c || !/^\d{4}-\d{2}-\d{2}$/.test(v.data)) return h('p', { class: 'mudo' }, 'Escolha o cartão e a data.');
      const f = C.faturaDaCompra(v.data, c);
      return [h('p', { class: 'frase' }, `Cai na fatura que vence em ${dia(f.vence)}.`), h('p', null, `Uma compra em ${dia(v.data)} entra na fatura que fecha em ${dia(f.fecha)}. São ${plural(f.dias, 'dia', 'dias')} até pagar.`)];
    }), h('p', { class: 'mudo peq' }, 'Alguns bancos já mandam as compras do próprio dia do fechamento para a fatura seguinte, e compras de fim de semana podem demorar a entrar. Na dúvida, confira o "melhor dia de compra" no app do banco.')));
  }
  const fat = prontos.map(n => ({ n, f: C.faturaDaCompra(hj, s.cards[n]), d: C.diasAteFechar(hj, s.cards[n]) })).sort((a, b) => a.f.vence.localeCompare(b.f.vence))[0];
  const naFatura = fat ? C.mapa(C.todasCompras(s), fat.f.vence.slice(0, 7), 1).meses[0].porCartao[fat.n] || 0 : 0;
  const topo = fat ? resumoTela({ rotulo: 'Vencimento da próxima fatura', valor: dia(fat.f.vence), tom: fat.d <= 2 ? 'acc' : null,
    frase: `${fat.n}: a fatura fecha ${fat.d === 0 ? 'hoje' : fat.d === 1 ? 'amanhã' : `em ${diaMes(fat.f.fecha)}`}.${naFatura ? ` Parcelas que já caem nela: ${brl(naFatura)}.` : ''}${prontos.length > 1 ? ` Mais ${plural(prontos.length - 1, 'cartão', 'cartões')} na lista.` : ''}` })
    : nomes.length ? resumoTela({ rotulo: 'Seus cartões', valor: plural(nomes.length, 'cartão', 'cartões'), frase: 'Informe o fechamento e o vencimento para ver a próxima fatura.' }) : null;
  return [topo, ...out, verDetalhes('cartoes-cartoes', prontos.length ? 'Em que fatura cai uma compra e o melhor dia' : 'Como funciona o melhor dia de compra', det)].filter(Boolean);
}

/* ---------- À vista ou parcelado ---------- */
function avista(app) {
  const cdi = taxaAtual('cdi'), padrao = C.liquidoCdi(cdi.valor), taxa = pctIn('taxa', dec(padrao, 2)); taxa.value = dec(padrao, 2);
  return [folha('Compare', ...calculadora('avista', [['avista', 'Preço à vista', dinheiro('avista')], ['parcelado', 'Preço total parcelado', dinheiro('parcelado'), 'A soma de todas as parcelas.'], ['n', 'Número de parcelas', intIn('n', '10')],
      ['taxa', 'Rendimento do dinheiro guardado (% ao ano)', taxa, `Padrão: CDI de ${dec(cdi.valor, 2)}% ao ano menos 22,5% de IR = ${dec(padrao, 2)}%. Troque pelo rendimento líquido do seu investimento.`]], v => {
      const av = lerValor(v.avista, 'Preço à vista'), pa = lerValor(v.parcelado, 'Preço parcelado'), n = lerInt(v.n), tx = lerPct(v.taxa);
      if (!av || !pa || !n) return h('p', { class: 'mudo' }, 'Preencha o preço à vista, o preço parcelado e o número de parcelas.');
      if (n < 1 || n > C.MAX_PARCELAS) throw new Error(`Use de 1 a ${C.MAX_PARCELAS} parcelas.`); if (tx == null) throw new Error('Informe o rendimento ao ano, como 10,5.');
      const r = C.avistaOuParcelado({ avista: av, parcelado: pa, n, taxaAno: tx });
      const veredito = r.melhor === 'avista' ? `À vista sai mais barato, cerca de ${brl(r.dif)}.` : r.melhor === 'parcelado' ? `Parcelado sai mais barato, cerca de ${brl(-r.dif)}.` : 'Dá praticamente no mesmo.';
      const porque = r.melhor === 'avista' ? `O desconto à vista (${percent(r.descAtual, 1)}) é maior que o que o dinheiro renderia guardado durante as parcelas.` : r.melhor === 'parcelado' ? `Guardando o dinheiro e pagando ${n} parcelas de ${brl(r.parcela)}, o rendimento vale mais que o desconto de ${percent(Math.max(0, r.descAtual), 1)}.` : 'O desconto e o rendimento se equilibram. Escolha pelo que for mais confortável para o seu orçamento.';
      return [h('p', { class: 'frase' }, veredito), h('p', null, porque),
        resumo([['Parcela', brl(r.parcela)], ['Parcelas a valor de hoje', brl(Math.round(r.vp))], ['Desconto mínimo que compensa', percent(Math.max(0, r.descMin), 1)]]),
        h('p', null, `Se a loja der ${percent(Math.max(0, r.descMin), 1)} de desconto ou mais sobre o preço parcelado, pagar à vista vale a pena. Abaixo disso, parcelar sem juros e deixar o dinheiro rendendo sai melhor.`)];
    }),
    h('details', null, h('summary', null, 'Como a conta é feita'), h('div', { class: 'pilha j' },
      h('p', null, 'Cada parcela é dividida pelo rendimento acumulado até o mês em que vence. Exemplo: com 0,85% ao mês, uma parcela de R$ 100 que vence daqui a 2 meses vale hoje R$ 100 ÷ 1,0085², cerca de R$ 98,31. Somando todas, você tem o valor das parcelas hoje.'),
      h('p', null, 'Premissas: a primeira parcela vence daqui a um mês, o rendimento líquido fica igual o tempo todo e o dinheiro está num investimento que você pode resgatar aos poucos. Não entram cashback, pontos nem a tentação de gastar o dinheiro guardado.'),
      h('p', { class: 'mudo peq' }, `Taxa padrão: CDI de ${dec(cdi.valor, 2)}% ao ano (${cdi.fonte}, ${dia(cdi.data)}) menos o IR de 22,5%, a alíquota de quem resgata em até 180 dias. Veja o que é o `, termo('cdi', 'CDI'), '.'))),
      h('p', { class: 'mudo peq' }, EDU)),
    verDetalhes('cartoes-avista', 'O que esta conta compara', h('p', { class: 'mudo', style: { maxWidth: '68ch' } }, 'A loja oferece desconto à vista ou o mesmo produto em parcelas ', termo('parcelamento-sem-juros', 'sem juros'), '? Parcelando, o dinheiro fica guardado rendendo até cada parcela vencer. A conta abaixo traz as parcelas a ', termo('valor-presente', 'valor presente'), ' (quanto elas valem hoje) e compara com o preço à vista.'))];
}

/* ---------- CET ---------- */
function cetTela() {
  return [folha('Calcule o custo real', ...calculadora('cet', [['valor', 'Valor do empréstimo', dinheiro('valor'), 'O valor contratado, antes dos descontos.'], ['n', 'Número de parcelas', intIn('n', '24')], ['parcela', 'Valor de cada parcela', dinheiro('parcela')],
      ['custos', 'Tarifas, seguros e IOF cobrados na hora', dinheiro('custos'), 'O que foi descontado do valor que caiu na conta ou pago à parte na contratação.']], v => {
      const valor = lerValor(v.valor, 'Valor do empréstimo'), n = lerInt(v.n), parcela = lerValor(v.parcela, 'Parcela'), custos = lerValor(v.custos, 'Tarifas');
      if (!valor || !n || !parcela) return h('p', { class: 'mudo' }, 'Preencha o valor do empréstimo, o número de parcelas e o valor da parcela.');
      if (n < 1 || n > 600) throw new Error('Use de 1 a 600 parcelas.'); if (custos >= valor) throw new Error('As tarifas não podem ser maiores que o valor do empréstimo.');
      const r = C.cet({ valor, n, parcela, custos });
      if (!r) return h('p', { class: 'nota aviso' }, 'As parcelas somam menos do que você recebeu. Confira os valores.');
      return [h('p', { class: 'frase' }, `CET de ${percent(r.mensal)} ao mês, ou ${percent(r.anual, 1)} ao ano.`),
        resumo([['Você recebeu de fato', brl(r.liquido)], ['Total das parcelas', brl(r.totalPago)], ['Custo total', brl(r.custoTotal)]]),
        custos > 0 && r.jurosMensal != null && h('p', null, `Só com os juros, a taxa seria ${percent(r.jurosMensal)} ao mês. As tarifas, os seguros e o IOF somam ${dec(r.mensal - r.jurosMensal, 2)} ponto percentual ao mês ao custo.`),
        h('p', { class: 'mudo peq' }, 'A conta acha a taxa que iguala o que você recebeu às parcelas que vai pagar (a taxa interna de retorno). Vale para parcelas iguais e mensais, a primeira daqui a um mês. Com carência ou parcelas diferentes, o resultado é aproximado.')];
    })),
    verDetalhes('cartoes-cet', 'O que é o CET', h('p', { class: 'mudo', style: { maxWidth: '68ch' } }, 'Os juros do contrato não contam a história toda. O ', termo('cet', 'CET (custo efetivo total)'), ' junta juros, tarifas, seguros e IOF e mostra o custo real do empréstimo. O banco é obrigado a informar o CET antes de você assinar. Para comparar ofertas, compare o CET.'), h('p', { class: 'mudo peq' }, 'Seguro "embutido" no empréstimo é opcional: você pode recusar ou escolher outra seguradora.'))];
}

/* ---------- Portabilidade e teto do rotativo ---------- */
function portab() {
  return [folha('Quanto você economiza', ...calculadora('portab', [['saldo', 'Saldo devedor hoje', dinheiro('saldo'), 'Peça ao banco o valor atualizado.'], ['n', 'Parcelas que faltam', intIn('n', '36')],
      ['taxa', 'Juros atuais (% ao mês)', pctIn('taxa', '2,5'), 'Está no contrato. Se não souber, deixe vazio e informe a parcela.'], ['parcela', 'Parcela atual', dinheiro('parcela'), 'Opcional se você informou os juros.'], ['nova', 'Juros da proposta (% ao mês)', pctIn('nova', '1,8')]], v => {
      const saldo = lerValor(v.saldo, 'Saldo devedor'), n = lerInt(v.n), taxa = lerPct(v.taxa), parcelaAtual = lerValor(v.parcela, 'Parcela atual'), taxaNova = lerPct(v.nova);
      if (!saldo || !n || taxaNova == null || (taxa == null && !parcelaAtual)) return h('p', { class: 'mudo' }, 'Preencha o saldo, as parcelas que faltam, os juros da proposta e os juros atuais ou a parcela atual.');
      if (n < 1 || n > 600) throw new Error('Use de 1 a 600 parcelas.');
      const r = C.portabilidade({ saldo, n, taxa, parcelaAtual: taxa == null ? parcelaAtual : 0, taxaNova });
      if (!r) return h('p', { class: 'nota aviso' }, 'Com essa parcela, a dívida não acaba no prazo informado. Confira os valores.');
      return [h('p', { class: 'frase' }, r.economiaMes > 0 ? `Você economizaria ${brl(r.economiaTotal)} até o fim da dívida.` : 'A proposta não reduz a parcela.'),
        resumo([['Parcela atual', brl(r.parcelaAtual)], ['Parcela nova', brl(r.parcelaNova)], ['Diferença por mês', brl(r.economiaMes)]]),
        taxa == null && h('p', { class: 'mudo peq' }, `Pela parcela, os juros atuais são de cerca de ${percent(r.taxaAtual)} ao mês.`),
        h('p', { class: 'mudo peq' }, 'Conta com parcelas iguais (tabela Price) e o mesmo prazo. Compare as propostas pelo CET, que inclui seguros e tarifas.')];
    })),
    verDetalhes('cartoes-portabilidade', 'Passo a passo e teto do rotativo do cartão', h('p', { class: 'mudo', style: { maxWidth: '68ch' } }, 'Na ', termo('portabilidade', 'portabilidade de crédito'), ' você leva a dívida para outro banco que cobre juros menores. O valor e o prazo continuam os mesmos ou menores; muda a taxa, e por isso a parcela cai.'),
    folha('Passo a passo', h('ol', { class: 'passos-num' },
      h('li', null, 'Peça ao seu banco o saldo devedor atualizado e os dados do contrato, como a taxa e o número de parcelas que faltam.'),
      h('li', null, 'Leve esses dados a outro banco e peça uma proposta de portabilidade com o mesmo prazo ou menor. Compare pelo CET.'),
      h('li', null, 'Aceitando, o banco novo pede a transferência ao atual. Pelas regras do Banco Central, o banco atual tem até 5 dias úteis para responder e pode fazer uma contraproposta nesse período.'),
      h('li', null, 'O banco novo quita a dívida antiga direto com o atual, e você passa a pagar as parcelas novas. Os custos dessa troca entre os bancos não podem ser cobrados de você.')),
      h('p', { class: 'nota aviso' }, 'Não confunda com refinanciamento com troco. Nele você pega dinheiro a mais e a dívida cresce. Na portabilidade, o valor e o prazo não podem passar do saldo e do prazo que faltam (Resolução CMN 5.057/2022).')),
    folha('Teto do rotativo do cartão', h('p', null, 'Quem não paga a fatura inteira cai no ', termo('rotativo', 'rotativo'), ', o crédito mais caro do mercado. Desde janeiro de 2024, os juros e encargos do rotativo e do parcelamento da fatura, somados, não podem passar de 100% do valor original da dívida (Lei 14.690/2023).'),
      ...calculadora('teto', [['divida', 'Valor que ficou sem pagar na fatura', dinheiro('divida')]], v => {
        const d = lerValor(v.divida, 'Valor'); if (!d) return null;
        return h('p', null, `Numa dívida de ${brl(d)}, os juros e encargos podem chegar, no máximo, a ${brl(d)}. O total cobrado não pode passar de ${brl(d * 2)}.`);
      }), h('p', { class: 'mudo peq' }, 'O teto não torna o rotativo barato: ele só impede que a dívida cresça sem fim. Se não der para pagar a fatura toda, compare o parcelamento da fatura e um empréstimo mais barato pelo CET.')))];
}

const CORPO = { parcelas, cartoes: seusCartoes, avista, cet: cetTela, portabilidade: portab };
const tela = (app, t) => telaCartoes(app, t);
export const TELAS = { cartoes: ['Cartões e parcelas', tela] };
export const FERR = [
  ['cartoes', 'À vista ou parcelado?', 'Compare o desconto à vista com parcelar sem juros e deixar o dinheiro rendendo.', { aba: 'avista' }],
  ['cartoes', 'Custo real de um empréstimo (CET)', 'Descubra quanto um empréstimo custa de verdade, com tarifas, seguros e IOF.', { aba: 'cet' }],
];

/** Avisos da Visão geral: fatura fechando e parcelas altas no próximo mês. No máximo dois. */
export function avisos(app) {
  const s = app.state, out = [], hj = hoje();
  for (const [n, c] of Object.entries(s.cards || {})) {
    if (!configurado(c)) continue;
    const d = C.diasAteFechar(hj, c); if (d > 2) continue;
    const m = C.melhorDia(c, hj);
    out.push([`A fatura do ${n} fecha ${d === 0 ? 'hoje' : d === 1 ? 'amanhã' : 'em 2 dias'}. Compras a partir do dia ${m.dia} só entram na fatura seguinte.`, 'Ver cartões', () => app.ir('cartoes', { aba: 'cartoes' })]);
    break;
  }
  const prox = C.somaMes(mesLocal(), 1), total = C.mapa(C.todasCompras(s), prox, 1).meses[0].total, renda = typical(s).income, lim = s.cardsPref?.pct || 30;
  if (renda > 0 && total > renda * lim / 100) out.push([`As parcelas de ${mesNome(prox).toLowerCase()} somam ${brl(total)}, ${dec(total / renda * 100, 0)}% da sua receita típica. O limite que você definiu é ${lim}%.`, 'Ver parcelas', () => app.ir('cartoes', { aba: 'parcelas' })]);
  return out.slice(0, 2);
}
export function blocoVisao() { return null; }
