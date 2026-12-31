// Telas de: proventos (dividendos, JCP, rendimentos de FII) e renda passiva.
import { h, brl, brl0, dec, pct, dia, mesNome, plural, toast, campo, janela, confirmar, barras, colunas, tabela, resumoTela, verDetalhes } from './ui.js';
import { parseMoney } from './parsers.js';
import { termo } from './glossario.js';
import { avisoInvestimento } from './legal.js';
import * as V from './proventos-calc.js';

const cab = (t, ...a) => h('div', { class: 'cab' }, h('h1', null, t), a.some(Boolean) && h('div', { class: 'acoes' }, a.filter(Boolean)));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const hoje = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const NOMES = { dividendo: 'Dividendo', jcp: 'JCP (juros sobre capital próprio)', rendimento: 'Rendimento de FII', amortizacao: 'Amortização' };
const CURTO = { dividendo: 'Dividendo', jcp: 'JCP', rendimento: 'Rendimento', amortizacao: 'Amortização' };
const mesCurto = ym => new Date(ym + '-15T12:00').toLocaleDateString('pt-BR', { month: 'long' });
const reais = (c, d = 2) => c ? (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: d }) : '';
/** Valor em reais com até 4 casas (rendimento por cota), em centavos com fração. */
const lerFino = (v, rotulo) => { const s = String(v ?? '').replace(/R\$|\s/g, ''); if (!s) return 0; const n = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s); if (!Number.isFinite(n) || n < 0) throw new Error(`${rotulo}: informe um valor como 0,09.`); return Math.round(n * 1e6) / 1e4; };
const lerValor = (v, rotulo) => { const s = String(v ?? '').trim(); if (!s) return 0; const n = parseMoney(s); if (n == null || n < 0) throw new Error(`${rotulo}: informe um valor como 1.250,00.`); return n; };
const rodape = () => avisoInvestimento('Rendimentos passados não garantem rendimentos futuros.', { classe: 'prov-rodape' });
let previa = null; // arquivo lido e ainda não gravado

/* ---------- Importar a Movimentação da B3 ---------- */
async function ler(app, f) {
  try {
    const r = await V.lerArquivo(new Uint8Array(await f.arrayBuffer()));
    previa = { file: f.name.slice(0, 160), ...r, itens: V.marcaRepetidos(app.state.dividends, r.itens) };
    if (!r.itens.length) toast('O arquivo foi lido, mas não tem dividendos, JCP, rendimentos nem amortizações.', true);
  } catch (e) { previa = null; toast(e.message, true); }
  app.tela(); document.getElementById('prov-previa')?.scrollIntoView({ block: 'start' });
}
const entrada = app => h('input', { type: 'file', id: 'prov-arquivo', class: 'vh', accept: '.xlsx,.csv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/octet-stream', onchange: e => { const f = e.target.files[0]; e.target.value = ''; if (f) ler(app, f); } });
const btImportar = (cls = '') => h('button', { class: 'bt ' + cls, onclick: () => document.getElementById('prov-arquivo')?.click() }, 'Importar da B3');

function gravar(app) {
  const s = app.state, novos = previa.itens.filter(i => !i.dup), id = crypto.randomUUID();
  if (s.dividends.length + novos.length > V.MAX_PROV) { toast(`O limite é de ${V.MAX_PROV.toLocaleString('pt-BR')} proventos. Exclua os mais antigos ou importe um período menor.`, true); return; }
  s.dividends.push(...novos.map(({ date, ticker, kind, value, qty }) => ({ id: crypto.randomUUID(), date, ticker, kind, value, qty, importId: id })));
  s.dividends.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  s.provImports.push({ id, file: previa.file, at: new Date().toISOString(), count: novos.length }); s.provImports = s.provImports.slice(-50);
  previa = null; app.salvar();
  toast(`${plural(novos.length, 'provento gravado', 'proventos gravados')}.`, false, { rotulo: 'Desfazer', fn: () => desfazer(app, id) });
}
function desfazer(app, id) { const s = app.state; s.dividends = s.dividends.filter(d => d.importId !== id); s.provImports = s.provImports.filter(i => i.id !== id); app.salvar(); toast('Importação desfeita.'); }

function telaPrevia(app) {
  const p = previa, novos = p.itens.filter(i => !i.dup), rep = p.itens.length - novos.length, ign = Object.entries(p.ignoradas), nIgn = ign.reduce((a, [, n]) => a + n, 0);
  const por = Object.keys(V.KINDS).map(k => [k, novos.filter(i => i.kind === k)]).filter(([, l]) => l.length);
  return h('section', { class: 'folha pilha', id: 'prov-previa' }, h('h2', null, `Revise antes de gravar: ${p.file}`),
    h('p', null, novos.length ? `${plural(novos.length, 'provento novo', 'proventos novos')}, somando ${brl(novos.reduce((a, i) => a + i.value, 0))}.` : 'Nenhum provento novo neste arquivo.'),
    por.length > 0 && h('ul', { class: 'prov-lista' }, por.map(([k, l]) => h('li', null, h('span', null, `${NOMES[k]}: ${l.length}`), h('strong', { class: 'num' }, brl(l.reduce((a, i) => a + i.value, 0)))))),
    rep > 0 && h('p', { class: 'nota' }, `${plural(rep, 'provento já estava gravado e vai ficar', 'proventos já estavam gravados e vão ficar')} de fora, para não contar duas vezes.`),
    nIgn > 0 && h('p', { class: 'nota' }, `${plural(nIgn, 'linha de outro tipo ficou', 'linhas de outros tipos ficaram')} de fora, porque não são proventos: ${ign.map(([t, n]) => `${t} (${n})`).join(', ')}.`),
    p.semValor > 0 && h('p', { class: 'nota aviso' }, `${plural(p.semValor, 'provento sem valor ou sem data ficou', 'proventos sem valor ou sem data ficaram')} de fora. Costuma ser pagamento anunciado e ainda não feito: ele entra quando você importar de novo depois do pagamento.`),
    p.debito > 0 && h('p', { class: 'nota aviso' }, `${plural(p.debito, 'lançamento de saída ficou', 'lançamentos de saída ficaram')} de fora (estorno ou débito de provento).`),
    novos.length > 0 && h('details', { class: 'prov-det' }, h('summary', null, 'Ver os proventos'), h('ul', { class: 'prov-lista' }, novos.slice(0, 200).map(i => h('li', null, h('span', null, `${dia(i.date)} · ${i.ticker} · ${CURTO[i.kind]}`), h('strong', { class: 'num' }, brl(i.value)))))),
    h('div', { class: 'linha' }, novos.length > 0 && h('button', { class: 'bt pri', onclick: () => gravar(app) }, `Gravar ${plural(novos.length, 'provento', 'proventos')}`), h('button', { class: 'bt txt', onclick: () => { previa = null; app.tela(); } }, 'Cancelar')));
}

const comoBaixar = () => h('details', { class: 'prov-det prov-como' }, h('summary', null, 'Como baixar o arquivo na B3'),
  h('ol', { class: 'passos-num' }, ['Entre em investidor.b3.com.br com o seu CPF e a senha da Área do Investidor.', 'Abra Extratos e depois a aba Movimentação.', 'Escolha o período (por exemplo, os últimos 12 meses) e toque em Filtrar.', 'Toque em Baixar e escolha Excel. O arquivo vai para a pasta Downloads.', 'Volte aqui, toque em Importar da B3 e escolha o arquivo. A leitura acontece neste aparelho.'].map(t => h('li', null, t))),
  h('p', { class: 'mudo peq' }, 'A Gaveta usa só as linhas de Dividendo, Juros Sobre Capital Próprio, Rendimento e Amortização. Compras, vendas e transferências ficam de fora. Importar o mesmo período de novo não duplica nada.'));

/* ---------- Lançar e excluir ---------- */
function lancar(app) {
  const s = app.state, tks = [...new Set(s.dividends.map(d => d.ticker))].sort();
  return janela('Lançar provento', h('div', { class: 'pilha' },
    h('div', { class: 'grade' }, campo('Data do pagamento', h('input', { type: 'date', name: 'date', required: true, value: hoje() })), campo('Ativo', h('input', { name: 'tk', required: true, maxlength: 30, list: 'prov-tks', placeholder: 'Ex.: MXRF11', autocapitalize: 'characters' }), 'O código de negociação, como PETR4 ou MXRF11.'), h('datalist', { id: 'prov-tks' }, tks.map(t => h('option', { value: t })))),
    campo('Tipo', h('select', { name: 'kind' }, Object.entries(NOMES).map(([k, n]) => h('option', { value: k }, n))), 'Fundos imobiliários pagam rendimento. Empresas pagam dividendo ou JCP.'),
    h('div', { class: 'grade' }, campo('Valor recebido', h('input', { name: 'v', required: true, inputmode: 'decimal', placeholder: '0,00' }), 'O que entrou na conta.'), campo('Cotas ou ações na data', h('input', { name: 'q', inputmode: 'decimal', placeholder: 'Opcional' }), 'Ajuda a calcular o rendimento por cota.'))),
  { ok: 'Lançar', onOk: f => {
    const date = String(f.get('date') || ''), ticker = String(f.get('tk') || '').trim().toUpperCase().replace(/\s+/g, ''), value = lerValor(f.get('v'), 'Valor'), q = String(f.get('q') || '').trim(), qty = q ? parseMoney(q) / 100 : 0;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Informe a data do pagamento.');
    if (!/^[A-Z0-9.&-]{2,30}$/.test(ticker)) throw new Error('Informe o código do ativo, como MXRF11.');
    if (!value) throw new Error('Informe o valor recebido.'); if (!(qty >= 0)) throw new Error('Quantidade: informe um número como 100.');
    if (s.dividends.length >= V.MAX_PROV) throw new Error('O limite de proventos foi atingido. Exclua os mais antigos.');
    s.dividends.push({ id: crypto.randomUUID(), date, ticker, kind: V.KINDS[f.get('kind')] ? f.get('kind') : 'dividendo', value, qty });
    s.dividends.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0); app.salvar(); toast('Provento lançado.');
  } });
}
async function excluir(app, d) {
  if (!await confirmar('Excluir provento', `${CURTO[d.kind]} de ${d.ticker} em ${dia(d.date)}, de ${brl(d.value)}. Ele sai das contas de renda passiva.`, 'Excluir')) return;
  app.state.dividends = app.state.dividends.filter(x => x !== d); app.salvar(); toast('Provento excluído.');
}
function historico(app) {
  const s = app.state, todos = [...s.dividends].reverse(), n = app.params.provTodos ? todos.length : 10;
  return folha('Proventos registrados',
    h('ul', { class: 'pilha j' }, todos.slice(0, n).map(d => h('li', { class: 'linha item-lista' }, h('div', { style: { flex: '1 1 180px' } }, h('strong', null, `${d.ticker} · ${CURTO[d.kind]}`), h('p', { class: 'mudo peq' }, `${dia(d.date)}${d.qty ? ` · ${dec(d.qty, 4)} cotas` : ''}${d.importId ? ' · importado' : ' · lançado à mão'}`)), h('strong', { class: 'num' }, brl(d.value)), h('button', { class: 'bt txt perigo', 'aria-label': `Excluir ${CURTO[d.kind]} de ${d.ticker} em ${dia(d.date)}`, onclick: () => excluir(app, d) }, 'Excluir')))),
    todos.length > n && h('div', null, h('button', { class: 'bt', onclick: () => app.ir('proventos', { ...app.params, provTodos: 1 }) }, `Mostrar todos (${todos.length})`)),
    s.provImports.length > 0 && h('div', { class: 'pilha j' }, h('h3', null, 'Arquivos importados'), h('ul', { class: 'pilha j' }, [...s.provImports].reverse().map(i => h('li', { class: 'linha item-lista' }, h('div', { style: { flex: '1 1 180px' } }, h('strong', null, i.file), h('p', { class: 'mudo peq' }, `${new Date(i.at).toLocaleDateString('pt-BR')} · ${plural(i.count, 'provento', 'proventos')}`)),
      h('button', { class: 'bt txt perigo', onclick: async () => { if (await confirmar('Desfazer importação', `Isso remove ${plural(s.dividends.filter(d => d.importId === i.id).length, 'provento', 'proventos')} que vieram de ${i.file}.`, 'Desfazer importação')) desfazer(app, i.id); } }, 'Desfazer'))))));
}

/* ---------- Renda passiva ---------- */
function resumo(app) {
  const ds = app.state.dividends, d0 = hoje(), media = V.rendaMensalMedia(ds, d0), j = V.janelaMedia(ds, d0), ano = d0.slice(0, 4), meses = V.porMes(ds, d0), ult = meses.reduce((a, m) => a + m.renda, 0);
  const jcp = meses.reduce((a, m) => a + m.jcp, 0), amort = meses.reduce((a, m) => a + m.amort, 0);
  return [h('section', { class: 'folha pilha' }, h('p', { class: 'frase' }, `Seus investimentos pagaram em média ${brl(media)} por mês.`),
    h('dl', { class: 'trio' }, [['Média por mês', brl(media)], [`Recebido em ${ano}`, brl(V.totalAno(ds, ano))], ['Últimos 12 meses', brl(ult)]].map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b)))),
    h('p', null, 'Essa média é a sua ', termo('renda-passiva', 'renda passiva'), ': o dinheiro que os investimentos pagam sem você vender nada. ', j && `Ela soma dividendos, JCP e rendimentos de ${j.n === 1 ? mesNome(j.de).toLowerCase() : `${mesNome(j.de).toLowerCase()} a ${mesNome(j.ate).toLowerCase()}`} e divide por ${plural(j.n, 'mês', 'meses')}. O mês atual fica de fora porque ainda não terminou.`),
    h('p', { class: 'mudo' }, 'A ', termo('amortizacao', 'amortização'), ' não entra na média: ela devolve parte do dinheiro que você investiu, não é ganho. Se você gastar a amortização, o investimento fica menor e passa a render menos.')),
  folha('Renda por mês', colunas(meses.map(m => ({ ym: m.ym, a: m.renda, b: m.amort })), 'Proventos', 'Amortização'),
    h('p', { class: 'mudo peq' }, `Nos últimos 12 meses: ${brl(ult)} de proventos, dos quais ${brl(jcp)} em `, termo('jcp', 'JCP'), `, e ${brl(amort)} de amortização.`))];
}
function pesos(app) {
  const p = V.pesoRenda(app.state.dividends, hoje()); if (!p.length) return null;
  return folha('De onde vem a renda', h('p', { class: 'mudo' }, 'Quanto cada ativo pagou nos meses da média. Quando um só ativo responde por boa parte da renda, um corte nele pesa muito no total.'),
    barras(p.slice(0, 15).map(x => ({ nome: x.ticker, valor: x.pct, texto: `${pct(x.pct)} · ${brl(x.mensal)}/mês`, dica: `${x.ticker}: ${brl(x.valor)} no período, ${pct(x.pct)} da renda` })), 100),
    p.length > 15 && h('p', { class: 'mudo peq' }, `E mais ${plural(p.length - 15, 'ativo', 'ativos')}.`));
}
function porAno(app) {
  const ds = app.state.dividends, ano = hoje().slice(0, 4), a = V.porAtivoAno(ds, ano); if (!a.length) return null;
  return folha(`Total por ativo em ${ano}`, h('ul', { class: 'prov-lista' }, a.map(x => h('li', null, h('span', null, x.ticker, x.amort > 0 && h('small', { class: 'mudo' }, ` + ${brl(x.amort)} de amortização`)), h('strong', { class: 'num' }, brl(x.renda))))),
    tabela(['Ativo', 'Dividendos e rendimentos', 'JCP', 'Amortização'], a.map(x => [x.ticker, brl(x.isento), brl(x.jcp), brl(x.amort)])));
}
function cobertura(app) {
  const s = app.state, media = V.rendaMensalMedia(s.dividends, hoje()), c = V.cobertura(media, s.bills);
  if (!c.contas) return folha('Quanto das contas a renda paga', h('p', { class: 'mudo' }, 'Cadastre suas contas mensais em Contas a vencer, com o valor, para ver quanto delas a renda passiva já paga.'), h('div', null, h('button', { class: 'bt', onclick: () => app.ir('contas') }, 'Abrir contas a vencer')));
  return folha('Quanto das contas a renda paga', h('p', { class: 'frase' }, `${pct(c.pct)} das contas do mês`),
    h('div', { class: 'medidor grande' }, h('i', { class: c.pct >= 100 ? 'cheio' : '', style: { width: Math.min(100, c.pct) + '%' } })),
    h('p', null, c.pct >= 100 ? `A renda passiva média (${brl(media)}) já cobre as contas mensais cadastradas (${brl(c.contas)}).` : `A renda passiva média (${brl(media)}) paga ${pct(c.pct)} das contas mensais cadastradas (${brl(c.contas)}). Faltam ${brl(c.contas - media)} por mês para cobrir tudo.`),
    h('p', { class: 'mudo peq' }, 'Conta só as contas mensais com valor. Os proventos variam de mês a mês, então use isso como referência, não como garantia.'));
}

/* ---------- Calendário provável ---------- */
function calendario(app) {
  const c = V.calendario(app.state.dividends, hoje()); if (!c.length) return null;
  return folha('Quando deve vir o próximo pagamento', h('p', { class: 'mudo' }, 'Estimativa pelos meses em que cada ativo pagou nos últimos dois anos. Não é um anúncio: quem decide o pagamento é a empresa ou o fundo.'),
    h('ul', { class: 'pilha j' }, c.map(x => h('li', { class: 'linha item-lista' }, h('div', { style: { flex: '1 1 200px' } }, h('strong', null, x.ticker), h('p', { class: 'mudo peq' }, x.mensal ? 'Costuma pagar todo mês' : `Costuma pagar em ${x.meses.map(m => mesCurto(`2000-${String(m).padStart(2, '0')}`)).join(', ')}`, ` · último em ${dia(x.ultimo)}`)), h('span', { class: 'chip' }, x.proximo ? mesNome(x.proximo) : 'Sem padrão')))),
    h('details', { class: 'prov-det' }, h('summary', null, 'O que são data-com e data-ex'),
      h('p', null, 'Antes de pagar, a empresa ou o fundo anuncia a ', termo('data-com', 'data-com'), '. Quem tem a ação ou a cota no fim desse dia tem direito ao provento, mesmo que venda depois.'),
      h('p', null, 'No dia útil seguinte vem a data-ex: quem compra a partir dela já não recebe aquele provento. Por isso o preço costuma cair perto do valor pago nesse dia.'),
      h('p', null, 'O dinheiro cai depois, na data de pagamento. A Gaveta registra a data de pagamento, que é a que aparece na Movimentação da B3.')));
}

/* ---------- Número mágico dos FIIs ---------- */
const fiis = s => { const tk = new Set(s.dividends.filter(d => d.kind === 'rendimento').map(d => d.ticker)); for (const a of s.assets) if (a.cls === 'fii') { const t = V.tickerDe(a.name); if (/^[A-Z]{4}\d{2}$/.test(t)) tk.add(t); } return [...tk].sort(); };
function cartaoFii(app, tk) {
  const s = app.state, cfg = s.provCfg.fii[tk] || {}, ativo = V.ativoDe(s.assets, tk), hist = V.rendPorCota(s.dividends, tk, hoje()), qHist = V.ultimaQtd(s.dividends, tk);
  const ins = { preco: h('input', { inputmode: 'decimal', placeholder: '0,00', value: reais(cfg.preco), 'aria-label': `Preço da cota de ${tk}` }), cotas: h('input', { inputmode: 'decimal', placeholder: '0', value: cfg.cotas ? dec(cfg.cotas, 4) : '', 'aria-label': `Cotas de ${tk}` }), rend: h('input', { inputmode: 'decimal', placeholder: hist ? dec(hist / 100, 4) : '0,00', value: cfg.rend ? dec(cfg.rend / 100, 4) : '', 'aria-label': `Rendimento por cota de ${tk}` }) };
  const res = h('div', { class: 'pilha j' });
  const desenha = grava => {
    let preco, cotas, rend; try { preco = lerValor(ins.preco.value, 'Preço'); cotas = ins.cotas.value.trim() ? lerFino(ins.cotas.value, 'Cotas') / 100 : 0; rend = lerFino(ins.rend.value, 'Rendimento'); } catch (e) { res.replaceChildren(h('p', { class: 'nota erro' }, e.message)); return; }
    const cotasUsadas = cotas || qHist || (ativo && preco ? Math.floor(ativo.value / preco) : 0), rendUsado = rend || hist, origem = cotas ? '' : qHist ? ' (do último provento)' : ativo && preco ? ' (estimadas pelo valor na carteira)' : '';
    const n = V.numeroMagico({ cotas: cotasUsadas, preco, rend: rendUsado });
    if (grava) { if (preco || cotas || rend) s.provCfg.fii[tk] = { preco, cotas, rend }; else delete s.provCfg.fii[tk]; app.session.save(); }
    if (!n) { res.replaceChildren(h('p', { class: 'mudo' }, !preco ? 'Informe o preço atual da cota para calcular.' : 'Falta o rendimento por cota. Importe a Movimentação com a quantidade ou digite o valor.')); return; }
    res.replaceChildren(h('p', null, h('strong', null, `Número mágico: ${plural(n.magico, 'cota', 'cotas')}.`), ` Com essa quantidade, o rendimento de um mês (cerca de ${brl(Math.round(n.magico * rendUsado))}) compra uma cota nova (${brl(preco)}).`),
      h('p', null, n.atingiu ? `Você tem ${dec(cotasUsadas, 4)} cotas${origem}: o rendimento de cada mês já compra pelo menos uma cota.` : `Você tem ${dec(cotasUsadas, 4)} cotas${origem}, que rendem cerca de ${brl(n.rendaMes)} por mês. Faltam ${plural(n.falta, 'cota', 'cotas')}, perto de ${brl(n.aporte)} pelo preço de hoje.`),
      h('p', { class: 'mudo peq' }, `Rendimento por cota usado: R$ ${dec(rendUsado / 100, 4)} por mês, ${rend ? 'digitado por você' : 'média do seu histórico'}.`, h('br'), 'O preço da cota e o rendimento mudam, então o número mágico muda junto.'));
  };
  for (const el of Object.values(ins)) el.addEventListener('input', () => desenha(true));
  desenha();
  return h('article', { class: 'pilha j item-lista' }, h('h3', null, tk), h('div', { class: 'grade' }, campo('Preço da cota hoje', ins.preco), campo('Cotas que você tem', ins.cotas, qHist ? `Em branco, usa ${dec(qHist, 4)} do último provento.` : 'Em branco, estima pelo valor na carteira.'), campo('Rendimento por cota no mês', ins.rend, hist ? `Em branco, usa a média: ${dec(hist / 100, 4)}.` : 'Ex.: 0,09')), res);
}
function magico(app) {
  const lista = fiis(app.state); if (!lista.length) return null;
  return folha('Número mágico dos fundos imobiliários', h('p', null, 'O ', termo('numero-magico', 'número mágico'), ' é a quantidade de cotas de um ', termo('fii', 'FII'), ' a partir da qual o rendimento de um mês paga uma cota nova. Daí em diante, reinvestindo, a carteira cresce sozinha um pouco todo mês.'),
    h('p', { class: 'mudo peq' }, 'Conta: preço da cota ÷ rendimento por cota no mês, arredondado para cima. O preço você confere no app da corretora.'), lista.slice(0, 30).map(t => cartaoFii(app, t)));
}

/* ---------- Declaração ---------- */
function declaracao(app) {
  const ds = app.state.dividends, anos = [...new Set(ds.map(d => d.date.slice(0, 4)))].sort().reverse(); if (!anos.length) return null;
  const d0 = hoje(), pad = +d0.slice(5, 7) <= 5 ? String(+d0.slice(0, 4) - 1) : d0.slice(0, 4), ano = anos.includes(app.params.provAno) ? app.params.provAno : anos.includes(pad) ? pad : anos[0];
  const a = V.porAtivoAno(ds, ano), isento = a.reduce((s, x) => s + x.isento, 0), jcp = a.reduce((s, x) => s + x.jcp, 0), amort = a.reduce((s, x) => s + x.amort, 0);
  return folha('Conferência para a declaração do IR', campo('Ano dos pagamentos', h('select', { id: 'prov-ano', value: ano, onchange: e => app.ir('proventos', { ...app.params, provAno: e.target.value }) }, anos.map(y => h('option', { value: y }, y)))),
    h('div', { class: 'pilha j' }, h('h3', null, termo('rendimentos-isentos', 'Rendimentos isentos'), `: ${brl(isento)}`), h('p', { class: 'mudo peq' }, 'Dividendos de ações e rendimentos de FII. Na declaração, ficam na ficha Rendimentos Isentos e Não Tributáveis.'),
      h('ul', { class: 'prov-lista' }, a.filter(x => x.isento).map(x => h('li', null, h('span', null, x.ticker), h('strong', { class: 'num' }, brl(x.isento)))))),
    jcp > 0 && h('div', { class: 'pilha j' }, h('h3', null, `JCP, tributação exclusiva: ${brl(jcp)}`), h('p', { class: 'mudo peq' }, 'No JCP o imposto já vem descontado na fonte. Na declaração, fica na ficha Rendimentos Sujeitos à Tributação Exclusiva/Definitiva, pelo valor que consta no informe. A Gaveta mostra o valor que entrou na conta.'),
      h('ul', { class: 'prov-lista' }, a.filter(x => x.jcp).map(x => h('li', null, h('span', null, x.ticker), h('strong', { class: 'num' }, brl(x.jcp)))))),
    amort > 0 && h('p', { class: 'mudo peq' }, `Amortizações no ano: ${brl(amort)}. Não são rendimento: devolvem parte do capital investido. Confira no informe como aparecem.`),
    h('p', { class: 'nota' }, 'O documento oficial é o informe de rendimentos da corretora ou da empresa, e os extratos da B3. Esta tela serve só para conferir se nada ficou de fora.'),
    h('div', { class: 'pilha j' }, h('h3', null, 'Mudanças nas regras'),
      h('p', { class: 'peq' }, 'A partir de 1º de janeiro de 2027, LCI, LCA, CRI, CRA e LIG emitidos dali em diante passam a ter imposto de renda de 5% na fonte, também quando estão dentro dos fundos. Os títulos emitidos até o fim de 2026 seguem as regras antigas. Isso pode reduzir aos poucos a distribuição dos FIIs de papel, que investem nesses títulos.'),
      h('p', { class: 'peq' }, 'A Lei 15.270/2025 criou, a partir de 2026, uma retenção de 10% na fonte sobre os dividendos que uma mesma empresa paga a uma mesma pessoa acima de R$ 50 mil no mês. Abaixo disso, nada muda na retenção.')));
}

/* ---------- Reinvestir ou gastar ---------- */
function simulador(app) {
  const s = app.state, cfg = s.provCfg.sim, media = V.rendaMensalMedia(s.dividends, hoje());
  const tks = [...new Set(s.dividends.map(d => d.ticker))], naCarteira = tks.map(t => V.ativoDe(s.assets, t)).filter(Boolean).reduce((a, x) => a + x.value, 0);
  const taxaPad = cfg.taxa ?? (naCarteira && media ? Math.round(media / naCarteira * 1e4) / 100 : 0.8);
  const ins = { base: h('input', { id: 'prov-base', inputmode: 'decimal', placeholder: '0,00', value: reais(cfg.base || naCarteira || (taxaPad ? Math.round(media / (taxaPad / 100)) : 0)) }), aporte: h('input', { id: 'prov-aporte', inputmode: 'decimal', placeholder: '0,00', value: reais(cfg.aporte) }), taxa: h('input', { id: 'prov-taxa', inputmode: 'decimal', value: dec(taxaPad, 2) }), anos: h('input', { id: 'prov-anos', type: 'number', min: 1, max: 50, value: cfg.anos }) };
  const res = h('div', { class: 'pilha j' });
  const desenha = grava => {
    let base, aporte, taxa, anos; try { base = lerValor(ins.base.value, 'Valor investido'); aporte = lerValor(ins.aporte.value, 'Aporte'); taxa = lerFino(ins.taxa.value.replace('%', ''), 'Rendimento mensal') / 100; anos = Math.round(+ins.anos.value); if (!(anos >= 1 && anos <= 50)) throw new Error('Anos: use de 1 a 50.'); if (taxa > 10) throw new Error('Rendimento mensal: use até 10%.'); } catch (e) { res.replaceChildren(h('p', { class: 'nota erro' }, e.message)); return; }
    if (grava) { Object.assign(cfg, { base, aporte, taxa, anos }); app.session.save(); }
    const r = V.simulaReinvestir({ base, aporte, taxa, anos });
    res.replaceChildren(h('dl', { class: 'duas prov-cenarios' },
      h('div', { class: 'pilha j' }, h('dt', null, 'Reinvestindo os proventos'), h('dd', null, h('strong', null, brl0(r.reinveste.patrimonio)), h('br'), `rendendo ${brl(r.reinveste.renda)} por mês`)),
      h('div', { class: 'pilha j' }, h('dt', null, 'Gastando os proventos'), h('dd', null, h('strong', null, brl0(r.gasta.patrimonio)), h('br'), `rendendo ${brl(r.gasta.renda)} por mês`, h('br'), h('span', { class: 'mudo peq' }, `e você terá gasto ${brl0(r.gasta.gasto)} no caminho`)))),
      h('p', null, `Somando o valor de hoje e os aportes, são ${brl0(r.aportado)} aplicados em ${plural(anos, 'ano', 'anos')}. Reinvestir deixa a renda mensal ${r.gasta.renda ? `${dec(r.reinveste.renda / r.gasta.renda, 1)} vezes maior` : 'maior'} do que gastar, por causa dos `, termo('juros-compostos', 'juros compostos'), ': o provento reinvestido também passa a pagar provento.'));
  };
  for (const el of Object.values(ins)) el.addEventListener('input', () => desenha(true));
  desenha();
  return folha('Reinvestir ou gastar os proventos', h('p', { class: 'mudo' }, 'Compare dois caminhos com as mesmas premissas. Mude os valores para testar.'),
    h('div', { class: 'grade' }, campo('Valor investido que paga proventos', ins.base, naCarteira ? 'Soma dos ativos da carteira que pagaram proventos.' : 'Em branco no começo, estimado pela renda média.'), campo('Aporte por mês', ins.aporte, 'Quanto você investe a mais todo mês.'), campo('Rendimento mensal (%)', ins.taxa, 'Proventos do mês ÷ valor investido, o dividend yield do mês.'), campo('Anos', ins.anos)),
    h('p', { class: 'mudo peq' }, 'O ', termo('dy', 'dividend yield'), ' é quanto um ativo pagou de proventos em relação ao preço. A simulação mantém esse rendimento fixo e não considera valorização das cotas, inflação nem impostos.'), res);
}

/* ---------- Tela ---------- */
function proventos(app, t) {
  const s = app.state, inp = entrada(app), acoes = [btImportar('pri'), h('button', { class: 'bt', onclick: () => lancar(app) }, 'Lançar provento')];
  const intro = h('p', { class: 'mudo' }, 'Proventos são o dinheiro que ações e fundos pagam a quem tem as cotas: dividendos, ', termo('jcp', 'JCP'), ' e rendimentos de ', termo('fii', 'FII'), '. Aqui você acompanha quanto entra e quanto isso já paga das suas contas.');
  const topo = [cab(t, ...acoes), inp, previa && telaPrevia(app)];
  if (!s.dividends.length) return [...topo, folha(null, h('div', { class: 'vazio' }, intro, h('p', null, 'Nenhum provento registrado ainda. O jeito mais rápido é importar a Movimentação da Área do Investidor da B3, que traz tudo o que foi pago nas suas contas de corretora.'), h('div', { class: 'linha' }, btImportar('pri'), h('button', { class: 'bt', onclick: () => lancar(app) }, 'Lançar provento'))), comoBaixar()), rodape()].filter(Boolean);
  const d0 = hoje(), ano = d0.slice(0, 4), media = V.rendaMensalMedia(s.dividends, d0);
  const topoResumo = resumoTela({ rotulo: `Recebido em ${ano}`, valor: brl(V.totalAno(s.dividends, ano)), frase: `Média de ${brl(media)} por mês (dividendos, JCP e rendimentos de FII; os últimos 12 meses completos).`, tom: 'pos' });
  return [...topo, topoResumo, verDetalhes('proventos', 'Ver gráficos, calendário, simulador e histórico', intro, ...resumo(app), h('div', { class: 'duas' }, pesos(app) || h('div'), h('div', { class: 'pilha' }, cobertura(app), porAno(app))), calendario(app), magico(app), declaracao(app), simulador(app), historico(app), folha(null, comoBaixar())), rodape()].filter(Boolean);
}
export const TELAS = { proventos: ['Proventos', proventos] };
export const FERR = [];

/** Lembra de atualizar quando o último provento importado ficou velho. */
export function avisos(app) {
  const s = app.state; if (!s.provImports.length || !s.dividends.length) return [];
  const ult = s.dividends.at(-1).date, dias = (Date.parse(hoje()) - Date.parse(ult)) / 864e5;
  return dias > 45 ? [[`Os proventos registrados vão até ${dia(ult)}. Importe a Movimentação nova da B3 para a renda passiva ficar em dia.`, 'Atualizar proventos', () => app.ir('proventos')]] : [];
}
export function blocoVisao(app) {
  const ds = app.state.dividends; if (!ds.length) return null;
  const d0 = hoje(), ano = d0.slice(0, 4);
  return h('section', { class: 'folha pilha' }, h('h2', null, 'Renda passiva'), h('dl', { class: 'trio' }, h('div', null, h('dt', null, 'Média por mês'), h('dd', null, brl(V.rendaMensalMedia(ds, d0)))), h('div', null, h('dt', null, `Proventos em ${ano}`), h('dd', null, brl(V.totalAno(ds, ano))))),
    h('p', { class: 'mudo peq' }, 'Dividendos, JCP e rendimentos de FII. A média usa os últimos 12 meses completos.'), h('div', null, h('button', { class: 'bt', onclick: () => app.ir('proventos') }, 'Ver proventos')));
}
