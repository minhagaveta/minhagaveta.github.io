// Tela "Declaração do IR": preciso declarar?, despesas dedutíveis achadas nos lançamentos, simplificado ou completo,
// e o checklist de documentos com o que a Gaveta já tem pronto. Ajuda, não declaração: nada é enviado à Receita.
import { h, brl, dia, plural, toast, campo, janela, confirmar, vibra, resumoTela, verDetalhes } from './ui.js';
import { parseMoney } from './parsers.js';
import { termo } from './glossario.js';
import * as C from './irpf-calc.js';

const TELA = 'irpf';
const cab = t => h('div', { class: 'cab' }, h('h1', null, t));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const reais = c => c ? (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
const dinheiro = (name, c, p = {}) => h('input', { name, inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', value: reais(c), ...p });
const lerValor = (v, rotulo) => { const s = String(v ?? '').trim(); if (!s) return 0; const n = parseMoney(s); if (n == null || n < 0) throw new Error(`${rotulo}: informe um valor como 1.250,00.`); return n; };
const hoje = () => C.hojeLocal();
const AVISO = 'É uma ajuda para organizar: a Gaveta não envia nada à Receita e não substitui um contador. A declaração é feita no programa ou no app Meu Imposto de Renda, da Receita Federal.';
const aConfirmar = () => h('span', { class: 'chip irpf-confirmar' }, 'a confirmar');
const LINKS = [['https://www.gov.br/receitafederal/pt-br', 'Receita Federal (site oficial)'], ['https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2025/lei/L15270.htm', 'Lei 15.270/2025 (redução do IR)']];
const ABAS = [['declarar', '1. Declarar?'], ['despesas', '2. Despesas'], ['modelo', '3. Qual modelo?'], ['documentos', '4. Documentos']];
const copiar = async texto => { try { await navigator.clipboard.writeText(texto); toast('Texto copiado.'); } catch { toast('Não consegui copiar. Selecione o texto e copie.', true); } };

/** Estado do exercício atual (começa um novo quando o ano vira; salva sem redesenhar). */
function E(app) {
  const s = app.state, st = (s.irpf ||= C.irpfVazio()), ano = C.anoPadrao(hoje());
  if ((!st.ano || st.ano < ano) && C.garanteAno(st, ano)) app.session?.save?.();
  return st;
}
const R = app => E(app).respostas;

/* ---------- 1. Preciso declarar? ---------- */
function pista(p, x) {
  if (p.id === 'trib' && x.entradas) return `Nos seus lançamentos, as entradas em Receita somam ${brl(x.entradas)} (valor líquido). O informe traz o bruto.`;
  if (p.id === 'bolsa' && (x.vendas || x.lucroTrib)) return `No IR das ações: vendas de ${brl(x.vendas)} no ano${x.lucroTrib ? ', com lucro tributável em algum mês' : ''}.`;
  if (p.id === 'bens' && x.bens) return `A Gaveta soma ${brl(x.bens)} entre carteira, contas e bens, a valor de hoje. Na declaração vale o valor de compra.`;
  return '';
}
function parteDeclarar(app, ano, Rg) {
  const st = E(app), ob = (R(app).obrig ||= {}), x = C.pistas(app.state, Rg.anoCal), res = C.obrigacao(ob);
  const marca = (id, v) => { ob[id] = v; app.salvar(); document.getElementById(`irpf-${id}-${v}`)?.focus(); };
  const frase = res.status === 'sim' ? ['ok', `Você precisa declarar em ${ano}.`, 'Basta um "sim" para ser obrigado. Siga para as despesas e os documentos.']
    : res.status === 'nao' ? ['', `Pelas suas respostas, você não é obrigado a declarar em ${ano}.`, 'Mesmo assim, vale declarar se teve imposto retido na fonte: é o jeito de receber a restituição. Quem tem direito a até R$ 1.000 de volta pode receber sem declarar, pela restituição automática, se a Receita repetir o programa.']
    : res.status === 'talvez' ? ['aviso', 'Falta conferir os itens marcados com "Não sei".', 'Os informes de rendimento, que chegam até o fim de fevereiro, respondem quase todos.']
    : ['', `Responda às ${PERG_N} perguntas.`, 'Basta um "sim" para ser obrigado a declarar.'];
  return [folha(null,
    h('p', { class: 'frase', id: 'irpf-obrig' }, frase[1]), h('p', { class: 'mudo' }, frase[2]),
    !Rg.obrig.confirmado && h('p', { class: 'nota peq' }, aConfirmar(), ` A Receita ainda não publicou os limites de ${ano}. Os valores abaixo são os de ${ano - 1}: confira quando sair a regra nova, em geral em março.`)),
  folha(`Perguntas sobre ${Rg.anoCal}`, h('ol', { class: 'irpf-perg' }, C.PERGUNTAS.map(p => {
    const v = ob[p.id], pi = pista(p, x);
    return h('li', { class: 'irpf-q' + (v === 'sim' ? ' sim' : '') },
      h('fieldset', null, h('legend', null, p.texto(Rg), p.confirmar?.(Rg) ? [' ', aConfirmar()] : null),
        p.dica && h('p', { class: 'mudo peq' }, p.dica), pi && h('p', { class: 'peq irpf-pista' }, pi),
        h('div', { class: 'linha irpf-resp' }, [['sim', 'Sim'], ['nao', 'Não'], ['nsei', 'Não sei']].map(([k, n]) => h('label', { class: 'irpf-op' + (v === k ? ' marcado' : '') },
          h('input', { type: 'radio', name: 'q-' + p.id, id: `irpf-${p.id}-${k}`, value: k, checked: v === k, onchange: () => marca(p.id, k) }), h('span', null, n))))));
  })), h('p', { class: 'mudo peq' }, 'Quem tem renda acima de R$ 600 mil no ano também passa a ter o imposto mínimo (Lei 15.270/2025), apurado nesta declaração.'))];
}
const PERG_N = C.PERGUNTAS.length;

/* ---------- 2. Despesas dedutíveis ---------- */
let mostrar = 30, buscaTxt = '';
const seletorTipo = (name, v) => h('select', { name, value: v, 'aria-label': 'Tipo de despesa' }, Object.entries(C.TIPOS).map(([k, n]) => h('option', { value: k }, n)));
function marcarTx(app, id, tipo, desc) {
  const cf = E(app).confirmados, antes = cf[id];
  cf[id] = tipo; app.salvar(); vibra();
  toast(tipo === 'nao' ? `${desc}: fica de fora.` : `${desc}: entrou em ${C.TIPOS[tipo]}.`, false, { rotulo: 'Desfazer', fn: () => { if (antes) cf[id] = antes; else delete cf[id]; app.salvar(); } });
}
function confirmarGrupo(app, itens, tipo) {
  const cf = E(app).confirmados, antes = Object.fromEntries(itens.map(c => [c.id, cf[c.id]]));
  for (const c of itens) cf[c.id] = tipo; app.salvar(); vibra();
  toast(`${plural(itens.length, 'lançamento entrou', 'lançamentos entraram')} em ${C.TIPOS[tipo]}.`, false, { rotulo: 'Desfazer', fn: () => { for (const [id, v] of Object.entries(antes)) if (v) cf[id] = v; else delete cf[id]; app.salvar(); } });
}
function linhaCand(app, c) {
  const sel = seletorTipo('t', c.tipo);
  return h('li', { class: 'irpf-cand', 'data-id': c.id },
    h('div', { class: 'linha' }, h('span', { class: 'irpf-desc' }, h('strong', null, c.desc), h('br'), h('small', { class: 'mudo' }, `${dia(c.date)}${c.por === 'centro' ? ' · pelo centro de custo' : ''}`)), h('span', { class: 'num empurra' }, brl(c.valor))),
    h('div', { class: 'linha irpf-botoes' }, sel,
      h('button', { class: 'bt', onclick: () => marcarTx(app, c.id, sel.value, c.desc) }, 'É dedutível'),
      h('button', { class: 'bt txt', onclick: () => marcarTx(app, c.id, 'nao', c.desc) }, 'Não é')));
}
function editarExtra(app, ano) {
  const r = R(app), ex = r.extra || {};
  return janela('Gastos que não passaram pela Gaveta', h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, 'Pagou em dinheiro, por outra conta ou o plano de saúde foi descontado no salário? Some aqui. Guarde os recibos.'),
    h('div', { class: 'grade' }, Object.entries(C.TIPOS).map(([k, n]) => campo(n, dinheiro('x-' + k, ex[k] || 0))))),
  { ok: 'Salvar', onOk: f => {
    const novo = {}; for (const [k, n] of Object.entries(C.TIPOS)) { const v = lerValor(f.get('x-' + k), n); if (v) novo[k] = v; }
    if (Object.keys(novo).length) r.extra = novo; else delete r.extra; app.salvar(); toast('Valores salvos.');
  } });
}
function parteDespesas(app, ano, Rg) {
  const s = app.state, st = E(app), so = C.somas(s, ano, st), { lista, fora } = C.candidatos(s, Rg.anoCal, st.confirmados), conf = C.confirmadosDoAno(s, Rg.anoCal, st.confirmados);
  const total = Object.values(so).reduce((a, x) => a + x.entra, 0);
  const resumo = folha(null,
    h('p', { class: 'frase' }, total ? `${brl(total)} em despesas que podem ser deduzidas em ${Rg.anoCal}.` : lista.length ? `A Gaveta achou ${plural(lista.length, 'gasto', 'gastos')} de ${Rg.anoCal} que podem ser dedutíveis. Confira um por um.` : `Nenhuma despesa dedutível marcada em ${Rg.anoCal}.`),
    h('p', { class: 'mudo' }, 'Só conta no modelo completo. Saúde, educação, previdência PGBL e pensão judicial são as despesas que a Receita aceita. Você decide o que entra: a Gaveta só sugere.'),
    h('ul', { class: 'irpf-somas' }, Object.entries(C.TIPOS).map(([k, n]) => { const x = so[k];
      return h('li', { id: 'irpf-soma-' + k }, h('div', { class: 'linha' }, h('strong', null, n), h('span', { class: 'num empurra' }, brl(x.entra))),
        x.passou && h('p', { class: 'peq aviso-txt' }, `Você marcou ${brl(x.total)}, mas o limite é ${brl(x.limite)}.`),
        h('p', { class: 'mudo peq' }, x.obs), (x.n || x.extra) ? h('p', { class: 'mudo peq' }, [x.n && plural(x.n, 'lançamento', 'lançamentos'), x.extra && `${brl(x.extra)} fora da Gaveta`].filter(Boolean).join(' + ')) : null); })),
    h('div', { class: 'linha' }, h('button', { class: 'bt txt', onclick: () => editarExtra(app, ano) }, 'Somar gastos que não passaram pela Gaveta')));
  const porTipo = Object.keys(C.TIPOS).map(k => [k, lista.filter(c => c.tipo === k)]).filter(([, l]) => l.length);
  const visiveis = lista.slice(0, mostrar);
  const pend = folha(`Para conferir (${lista.length})`,
    lista.length ? [h('p', { class: 'mudo peq' }, 'Cada gasto precisa de recibo ou nota com o CPF ou CNPJ de quem recebeu. Mude o tipo se a Gaveta errou.'),
      porTipo.length && h('div', { class: 'linha irpf-grupos' }, porTipo.map(([k, l]) => h('button', { class: 'bt txt', onclick: async () => { if (await confirmar(`Confirmar ${C.TIPOS[k]}`, `Os ${plural(l.length, 'gasto sugerido', 'gastos sugeridos')} como ${C.TIPOS[k].toLowerCase()} (${brl(l.reduce((a, c) => a + c.valor, 0))}) entram de uma vez. Dá para desfazer.`, 'Confirmar todos', false)) confirmarGrupo(app, l, k); } }, `Confirmar os ${l.length} de ${C.TIPOS[k]}`))),
      h('ul', { class: 'irpf-lista', id: 'irpf-cands' }, visiveis.map(c => linhaCand(app, c))),
      lista.length > mostrar && h('button', { class: 'bt txt', onclick: () => { mostrar += 30; app.tela(); } }, `Mostrar mais (${lista.length - mostrar})`)]
      : h('p', { class: 'vazio' }, 'Nada novo para conferir. Quando importar mais extratos de ' + Rg.anoCal + ', a Gaveta procura de novo.'),
    Object.keys(fora).length > 0 && h('details', { class: 'irpf-fora' }, h('summary', null, `Ficaram de fora porque a Receita não aceita (${Object.values(fora).reduce((a, b) => a + b, 0)})`),
      h('ul', null, Object.entries(fora).map(([m, n]) => h('li', null, `${m}: ${plural(n, 'gasto', 'gastos')}`))),
      h('p', { class: 'mudo peq' }, 'Remédio só entra quando vem na conta do hospital. Se algum foi parar aqui por engano, use a busca abaixo.')));
  const res = buscaTxt ? C.busca(s, Rg.anoCal, buscaTxt) : [];
  const caixa = h('input', { type: 'search', name: 'q', value: buscaTxt, placeholder: 'Ex.: nome do médico ou da escola', autocomplete: 'off', 'aria-label': 'Procurar nos gastos do ano' });
  const procurar = folha('Não achou um gasto?',
    h('form', { class: 'linha irpf-busca', onsubmit: e => { e.preventDefault(); buscaTxt = caixa.value.trim(); app.tela(); document.querySelector('.irpf-busca input')?.focus(); } }, caixa, h('button', { class: 'bt' }, 'Procurar')),
    buscaTxt && (res.length ? h('ul', { class: 'irpf-lista' }, res.map(t => { const sel = seletorTipo('t', st.confirmados[t.id] && st.confirmados[t.id] !== 'nao' ? st.confirmados[t.id] : 'medica');
      return h('li', { class: 'irpf-cand' }, h('div', { class: 'linha' }, h('span', null, h('strong', null, t.desc), h('br'), h('small', { class: 'mudo' }, dia(t.date))), h('span', { class: 'num empurra' }, brl(t.valor))),
        h('div', { class: 'linha irpf-botoes' }, sel, h('button', { class: 'bt', onclick: () => marcarTx(app, t.id, sel.value, t.desc) }, st.confirmados[t.id] && st.confirmados[t.id] !== 'nao' ? 'Mudar o tipo' : 'Incluir'))); }))
      : h('p', { class: 'mudo' }, `Nenhum gasto de ${Rg.anoCal} com "${buscaTxt}".`)));
  const ja = conf.length > 0 && folha(`Já confirmados (${conf.length})`, h('ul', { class: 'irpf-lista', id: 'irpf-conf' }, conf.map(c => h('li', { class: 'linha irpf-ok' },
    h('span', null, h('strong', null, c.desc), h('br'), h('small', { class: 'mudo' }, `${dia(c.date)} · ${C.TIPOS[c.tipo]}`)), h('span', { class: 'num empurra' }, brl(c.valor)),
    h('button', { class: 'bt txt', 'aria-label': `Tirar ${c.desc}`, onclick: () => { const cf = st.confirmados, v = cf[c.id]; delete cf[c.id]; app.salvar(); toast(`${c.desc} voltou para conferir.`, false, { rotulo: 'Desfazer', fn: () => { cf[c.id] = v; app.salvar(); } }); } }, 'Tirar')))));
  return [resumo, pend, ja && verDetalhes('irpf-confirmados', `Ver os já confirmados (${conf.length})`, ja), procurar];
}

/* ---------- 3. Simplificado ou completo ---------- */
const resultado = v => v > 0 ? `${brl(v)} a pagar` : v < 0 ? `${brl(-v)} a restituir` : 'nada a pagar nem a restituir';
function colunaModelo(nome, m, melhor) {
  return h('div', { class: 'irpf-modelo' + (melhor ? ' melhor' : ''), 'aria-label': nome },
    h('h3', null, nome, melhor && h('span', { class: 'chip paga' }, 'melhor para você')),
    h('dl', { class: 'irpf-conta' },
      m.itens.length ? m.itens.map(([n, v]) => [h('dt', null, n), h('dd', { class: 'num' }, '− ' + brl(v))]) : [h('dt', null, 'Deduções'), h('dd', { class: 'num' }, brl(0))],
      h('dt', null, 'Base de cálculo'), h('dd', { class: 'num' }, brl(m.base)),
      h('dt', null, 'Imposto pela tabela'), h('dd', { class: 'num' }, brl(m.bruto)),
      m.reducao > 0 && [h('dt', null, 'Redução da Lei 15.270'), h('dd', { class: 'num' }, '− ' + brl(m.reducao))],
      h('dt', null, h('strong', null, 'Imposto do ano')), h('dd', { class: 'num' }, h('strong', null, brl(m.imposto)))),
    h('p', { class: 'irpf-res' }, resultado(m.resultado)));
}
function parteModelo(app, ano, Rg) {
  const s = app.state, r = R(app), so = C.somas(s, ano), x = C.pistas(s, Rg.anoCal);
  const form = h('form', { class: 'pilha', id: 'irpf-form', onsubmit: e => { e.preventDefault(); const f = new FormData(form);
    try {
      const trib = lerValor(f.get('trib'), 'Rendimentos'), inss = lerValor(f.get('inss'), 'INSS'), retido = lerValor(f.get('retido'), 'Imposto retido'), dep = Math.trunc(+f.get('dep') || 0);
      if (dep < 0 || dep > 20) throw new Error('Dependentes: de 0 a 20.');
      for (const [k, v] of [['trib', trib], ['inss', inss], ['retido', retido]]) if (v) r[k] = v; else delete r[k];
      if (dep) r.dependentes = dep; else delete r.dependentes;
      if (f.get('contribui') === 'on') delete r.contribui; else r.contribui = false;
      app.salvar(); document.getElementById('irpf-calc')?.scrollIntoView?.({ block: 'start' });
    } catch (err) { toast(err.message, true); } } },
    h('p', { class: 'mudo' }, 'Use os números do informe de rendimentos. A Gaveta soma as despesas que você confirmou na parte 2.'),
    h('div', { class: 'grade' },
      campo('Rendimentos tributáveis do ano', dinheiro('trib', r.trib, { required: true }), x.entradas ? `Salário, aposentadoria, aluguel. Sem o 13º. Seus lançamentos mostram ${brl(x.entradas)} de entradas (líquido).` : 'Salário, aposentadoria, aluguel. Sem o 13º.'),
      campo('INSS pago no ano (contribuição oficial)', dinheiro('inss', r.inss), 'Vem no informe, junto do salário.'),
      campo('Imposto retido na fonte', dinheiro('retido', r.retido), 'O IR que já foi descontado do salário.'),
      campo('Número de dependentes', h('input', { name: 'dep', type: 'number', min: 0, max: 20, inputmode: 'numeric', value: String(r.dependentes || 0) }), `${brl(Rg.dependente)} por dependente no ano.`)),
    h('label', { class: 'irpf-check' }, h('input', { type: 'checkbox', name: 'contribui', checked: r.contribui !== false }), h('span', null, 'Contribuo para o INSS ou para regime próprio de servidor', h('small', { class: 'mudo peq irpf-dica' }, 'Sem isso, o PGBL não pode ser deduzido.'))),
    h('div', { class: 'linha' }, h('button', { class: 'bt pri' }, 'Calcular')));
  const est = C.estimativa({ trib: r.trib || 0, inss: r.inss || 0, retido: r.retido || 0, dependentes: r.dependentes || 0, deducoes: Object.fromEntries(Object.entries(so).map(([k, v]) => [k, v.entra])) }, ano);
  const resumo = est && folha(null,
    h('p', { class: 'frase', id: 'irpf-calc' }, est.diferenca ? `O modelo ${est.melhor} sai ${brl(est.diferenca)} mais barato.` : 'Os dois modelos dão o mesmo imposto: o simplificado é mais fácil.'),
    h('p', { class: 'mudo' }, `No ${est.melhor}: ${resultado((est.melhor === 'completo' ? est.completo : est.simples).resultado)}. O programa da Receita também mostra os dois e escolhe o melhor; aqui é para você saber antes e juntar os recibos certos.`),
    verDetalhes('irpf-modelo', 'Ver a conta dos dois modelos', h('div', { class: 'irpf-modelos' }, colunaModelo('Simplificado', est.simples, est.melhor === 'simplificado'), colunaModelo('Completo', est.completo, est.melhor === 'completo'))),
    est.aConfirmar && h('p', { class: 'nota peq' }, aConfirmar(), ` A tabela anual e o teto do desconto simplificado (${brl(Rg.simplificado.teto)}) de ${ano} ainda não saíram no site da Receita: a conta usa a tabela mensal de ${Rg.anoCal} vezes 12. A redução de até ${brl(Rg.reducao.max)} (imposto zero até ${brl(Rg.reducao.zeroAte)} de rendimentos) já está na lei.`),
    est.minimo && h('p', { class: 'nota aviso' }, 'Com renda acima de R$ 600 mil, entra o imposto mínimo da Lei 15.270/2025, que esta conta não faz. Procure um contador.'),
    h('p', { class: 'mudo peq' }, 'Estimativa. Não conta aluguel recebido de pessoa física (carnê-leão), livro-caixa, rendimentos do exterior, ganho de capital nem a renda de quem você declara como dependente.'));
  return [folha('Seus números', form), resumo || folha(null, h('p', { class: 'vazio' }, 'Informe os rendimentos tributáveis para ver a comparação.'))];
}

/* ---------- 4. Documentos ---------- */
function editarPrazo(app, ano) {
  const r = R(app), p = r.prazo || {};
  return janela(`Prazo da declaração de ${ano}`, h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, `A Receita ainda não publicou o prazo de ${ano}. ${C.regras(ano).prazo.modelo} Quando sair, informe aqui: a Gaveta avisa na abertura, uma semana antes do fim e no último dia.`),
    h('div', { class: 'grade' }, campo('Começa em', h('input', { type: 'date', name: 'i', required: true, min: `${ano}-01-01`, max: `${ano}-12-31`, value: p.inicio || '' })), campo('Acaba em', h('input', { type: 'date', name: 'f', required: true, min: `${ano}-01-01`, max: `${ano}-12-31`, value: p.fim || '' })))),
  { ok: 'Salvar', onOk: f => { const i = f.get('i'), fim = f.get('f'); if (!/^\d{4}-\d{2}-\d{2}$/.test(i) || !/^\d{4}-\d{2}-\d{2}$/.test(fim) || i > fim) throw new Error('Informe as duas datas, a do começo antes da do fim.'); r.prazo = { inicio: i, fim }; app.salvar(); toast('Prazo salvo. A Gaveta avisa nessas datas.'); } });
}
function blocoPronto(app, ano, Rg) {
  const p = C.pronto(app.state, Rg.anoCal), a = Rg.anoCal, texto = C.textoPronto(p, a);
  const vazio = !p.acoes && !p.proventos && !p.carteira.length && !p.contas.length && !p.bens.length && !p.dividas.length;
  const ir = (t, n) => h('button', { class: 'bt txt', onclick: () => app.ir(t) }, n);
  return folha('O que a Gaveta já tem pronto',
    vazio ? h('p', { class: 'vazio' }, 'Ainda não há investimentos, contas com saldo nem bens na Gaveta. Quando você trouxer a carteira e os extratos, a lista aparece aqui.') : [
      h('p', { class: 'mudo' }, 'Use para conferir com os informes. Na declaração vai o valor do informe, não o da Gaveta.'),
      p.acoes && h('div', { class: 'irpf-bloco', id: 'irpf-acoes' }, h('h3', null, 'Ações, fundos imobiliários e ETFs'),
        h('p', null, p.acoes.bens.length ? `${plural(p.acoes.bens.length, 'ativo', 'ativos')} em 31/12/${a} para ${termo('bens-direitos', 'Bens e Direitos')}, pelo custo.` : `Nenhum ativo em 31/12/${a}.`),
        p.acoes.vendidos.length > 0 && h('p', { class: 'mudo peq' }, `Vendidos no ano (informe com zero): ${p.acoes.vendidos.map(v => v.ticker).join(', ')}.`),
        p.acoes.lucroIsento > 0 && h('p', { class: 'mudo peq' }, `Lucro isento (vendas de até R$ 20 mil no mês): ${brl(p.acoes.lucroIsento)}.`),
        ir('impostos', 'Abrir IR das ações')),
      p.proventos && h('div', { class: 'irpf-bloco' }, h('h3', null, 'Proventos de ' + a),
        h('p', null, `Dividendos e rendimentos isentos: ${brl(p.proventos.isento)}. JCP (tributação exclusiva): ${brl(p.proventos.jcp)}.`), ir('proventos', 'Abrir proventos')),
      p.contas.length > 0 && h('div', { class: 'irpf-bloco' }, h('h3', null, `Saldos em conta em 31/12/${a}`), h('ul', { class: 'pilha j' }, p.contas.map(c => h('li', { class: 'linha' }, h('span', null, c.conta), h('span', { class: 'num empurra' }, brl(c.valor)))))),
      p.carteira.length > 0 && h('div', { class: 'irpf-bloco' }, h('h3', null, 'Investimentos da carteira'), h('p', { class: 'mudo peq' }, `${plural(p.carteira.length, 'investimento', 'investimentos')}, ${brl(p.carteira.reduce((s, c) => s + c.valor, 0))} a valor de mercado. Na declaração vai o valor aplicado, que está no informe do banco ou da corretora.`), ir('carteira', 'Abrir carteira')),
      p.bens.length > 0 && h('div', { class: 'irpf-bloco' }, h('h3', null, 'Outros bens'), h('p', { class: 'mudo peq' }, `${p.bens.map(b => b.nome).join(', ')}. Na declaração vai o valor de compra, não o de hoje.`), ir('patrimonio', 'Abrir patrimônio')),
      p.dividas.some(d => d.valor > 500000) && h('div', { class: 'irpf-bloco' }, h('h3', null, 'Dívidas acima de R$ 5.000'), h('p', { class: 'mudo peq' }, 'Entram em Dívidas e Ônus Reais com o saldo em 31/12.'), h('ul', { class: 'pilha j' }, p.dividas.filter(d => d.valor > 500000).map(d => h('li', { class: 'linha' }, h('span', null, d.nome), h('span', { class: 'num empurra' }, brl(d.valor)))))),
      h('div', { class: 'linha' }, h('button', { class: 'bt', id: 'irpf-copiar', onclick: () => copiar(texto) }, 'Copiar a lista em texto'))]);
}
function parteDocumentos(app, ano, Rg) {
  const r = R(app), docs = (r.docs ||= {}), inf = C.prazoInformes(ano), pz = C.prazo(E(app), ano), n = C.DOCS.filter(d => docs[d.id]).length;
  return [folha(null,
    h('p', { class: 'frase' }, `${n} de ${C.DOCS.length} documentos separados.`),
    h('dl', { class: 'irpf-datas' },
      h('dt', null, 'Informes de rendimento'), h('dd', null, `até ${dia(inf)} (último dia útil de fevereiro)`),
      h('dt', null, 'Prazo de entrega'), h('dd', null, pz.inicio ? [`de ${dia(pz.inicio)} a ${dia(pz.fim)}`, pz.informado ? ' (informado por você)' : ''] : [aConfirmar(), ' ', C.regras(ano).prazo.modelo])),
    !pz.confirmado && h('div', { class: 'linha' }, h('button', { class: 'bt txt', onclick: () => editarPrazo(app, ano) }, pz.informado ? 'Corrigir o prazo' : 'Saiu o prazo? Informe aqui'))),
  folha('Checklist', h('ul', { class: 'irpf-docs' }, C.DOCS.map(d => h('li', null, h('label', { class: 'irpf-check' + (docs[d.id] ? ' feito' : '') },
    h('input', { type: 'checkbox', id: 'irpf-doc-' + d.id, checked: !!docs[d.id], onchange: e => { if (e.target.checked) docs[d.id] = true; else delete docs[d.id]; app.salvar(); document.getElementById('irpf-doc-' + d.id)?.focus(); } }),
    h('span', null, h('strong', null, d.nome), d.quando === 'informes' && h('small', { class: 'mudo peq irpf-dica' }, `Chega até ${dia(inf)}.`), h('small', { class: 'mudo peq irpf-dica' }, d.dica))))))),
  verDetalhes('irpf-pronto', 'Ver o que a Gaveta já tem pronto', blocoPronto(app, ano, Rg)),
  folha('Entregou?', r.entregue ? h('p', null, `Você marcou que entregou a declaração de ${ano} em ${dia(r.entregue)}. Os lembretes de ${ano} pararam. `, h('button', { class: 'bt txt', onclick: () => { delete r.entregue; app.salvar(); } }, 'Desmarcar'))
    : [h('p', { class: 'mudo' }, 'Depois de entregar, marque aqui para a Gaveta parar de lembrar. Guarde o recibo e os documentos por 5 anos.'),
      h('div', { class: 'linha' }, h('button', { class: 'bt', onclick: () => { r.entregue = hoje(); app.salvar(); toast(`Declaração de ${ano} marcada como entregue.`); } }, 'Já entreguei a declaração'))])];
}

/* ---------- Tela ---------- */
/** O "Precisa declarar?" do topo, com o prazo (também usado no resumo de "Imposto de renda"). Opções de resumoTela. */
export function resumoDeclaracao(app) {
  const st = E(app), ano = st.ano, Rg = C.regras(ano), ob = C.obrigacao(st.respostas?.obrig || {}), pz = C.prazo(st, ano);
  return { rotulo: 'Precisa declarar?', tom: ob.status === 'sim' ? 'acc' : ob.status === 'nao' ? 'pos' : null,
    valor: st.respostas?.entregue ? 'Entregue' : { sim: 'Sim, precisa', nao: 'Não é obrigado', talvez: 'Falta conferir' }[ob.status] || 'Responda às perguntas',
    frase: `Declaração de ${ano}, sobre o que aconteceu em ${Rg.anoCal}. ${pz.fim ? `Prazo de entrega: ${dia(pz.inicio)} até ${dia(pz.fim)}${pz.informado ? ' (informado por você)' : ''}.` : 'O prazo de entrega ainda não saiu (a confirmar).'}`,
    ano, prazo: pz.fim ? `prazo de ${dia(pz.inicio)} a ${dia(pz.fim)}` : 'prazo a confirmar' };
}
function tela(app, t) {
  const st = E(app), ano = st.ano, Rg = C.regras(ano), parte = ABAS.some(([k]) => k === app.params?.parte) ? app.params.parte : 'declarar';
  const abas = h('div', { class: 'abas irpf-abas', role: 'tablist', 'aria-label': 'Partes da ajuda do IR' }, ABAS.map(([k, n]) => h('button', { type: 'button', role: 'tab', id: 'irpf-aba-' + k, 'aria-selected': String(k === parte), 'aria-controls': 'irpf-painel', onclick: () => { if (k !== parte) { mostrar = 30; app.ir(TELA, { parte: k }); } } }, n)));
  const corpo = parte === 'despesas' ? parteDespesas(app, ano, Rg) : parte === 'modelo' ? parteModelo(app, ano, Rg) : parte === 'documentos' ? parteDocumentos(app, ano, Rg) : parteDeclarar(app, ano, Rg);
  const topo = resumoTela(resumoDeclaracao(app));
  return [cab(t), h('div', { class: 'pilha irpf' }, topo,
    h('p', { class: 'nota irpf-aviso peq', role: 'note' }, AVISO),
    abas, h('div', { class: 'pilha', id: 'irpf-painel', role: 'tabpanel', 'aria-labelledby': 'irpf-aba-' + parte }, corpo),
    h('p', { class: 'mudo peq' }, `Regras conferidas em ${dia(C.CONSULTA)} no site da Receita Federal e na Lei 15.270/2025. Onde está "a confirmar", a Receita ainda não publicou o valor de ${ano}. A Gaveta não guarda CPF nem senha. `,
      LINKS.map(([u, n]) => [h('a', { href: u, target: '_blank', rel: 'noopener noreferrer' }, n, ' ↗'), ' '])))];
}

export const TELAS = { irpf: ['Declaração do IR', tela] };
export const FERR = [['irpf', 'Declaração do IR', 'Descubra se precisa declarar, junte as despesas dedutíveis dos lançamentos, compare simplificado e completo e veja os documentos.']];

/** Avisos da Visão geral: informes chegando (fevereiro) e prazo de entrega acabando (10 dias), se não marcou que entregou. */
export function avisos(app) {
  const st = app.state.irpf; if (!st?.ano) return [];
  const r = st.respostas || {}, hj = hoje(), ano = st.ano, ir = () => app.ir(TELA, { parte: 'documentos' }), out = [];
  if (r.entregue || C.obrigacao(r.obrig).status === 'nao') return out;
  const inf = C.prazoInformes(ano), dias = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  if (hj.slice(0, 4) === String(ano) && hj.slice(5, 7) === '02' && hj <= inf) out.push([`Os informes de rendimento chegam até ${dia(inf)}. Separe para a declaração do IR.`, 'Ver documentos', ir]);
  const pz = C.prazo(st, ano);
  if (pz.fim) { const d = dias(hj, pz.fim); if (d >= 0 && d <= 10) out.push([d ? `Faltam ${plural(d, 'dia', 'dias')} para acabar o prazo da declaração do IR.` : 'Hoje acaba o prazo da declaração do IR.', 'Ver documentos', ir]); }
  return out;
}
export function blocoVisao() { return null; }
