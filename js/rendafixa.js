// Tela "Renda fixa e CDI": taxas do Banco Central, comparador líquido, marcação a mercado, "Ganhei do CDI?" e vencimentos.
import { h, brl, dec, dia, plural, campo, barras, tabela } from './ui.js';
import { parseMoney } from './parsers.js';
import { termo } from './glossario.js';
import { avisoInvestimento } from './legal.js';
import { taxaAtual, atualizarTaxas, cdiPeriodo, ipcaPeriodo, buscaEm } from './taxas.js';
import * as C from './rendafixa-calc.js';

const cab = t => h('div', { class: 'cab' }, h('h1', null, t));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const p2 = n => dec(n, 2) + '%';
const hoje = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const reais = c => c ? (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
const centesimos = c => (c / 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
/** Lê "1.250,00" ou "110,5" em centésimos (centavos ou centésimos de ponto). Vazio ou inválido: null. */
const le = v => { const s = String(v ?? '').trim(); if (!s) return null; const n = parseMoney(s); return n == null || n < 0 ? null : n; };
const entrada = (id, valor, rotulo, extra = {}) => h('input', { id, inputmode: 'decimal', autocomplete: 'off', value: valor, 'aria-label': rotulo, ...extra });
const ABAS = [['comparar', 'Comparar'], ['mercado', 'Sobe e desce do preço'], ['cdi', 'Ganhei do CDI?'], ['venc', 'Vencimentos']];

// Premissas editadas nesta visita (null = usar a taxa de hoje) e o último resultado do "Ganhei do CDI?".
const prem = { cdi: null, selic: null }; let resCDI = null, tSalva;
const guarda = app => { clearTimeout(tSalva); tSalva = setTimeout(() => { try { app.session.save(); } catch {} }, 1200); };
const rfDe = app => (app.state.rf ||= C.normaliza({}).rf);

function tela(app, t) {
  const aba = ABAS.some(([k]) => k === app.params.aba) ? app.params.aba : 'comparar';
  atualizarTaxas().then(ok => { if (ok && location.hash === '#rendafixa' && !document.querySelector('dialog[open]')) app.tela(); }); // no máximo uma busca por dia: não vira laço
  const corpo = h('div', { class: 'pilha rf-corpo' }), botoes = [];
  const mostra = k => {
    app.params = { ...app.params, aba: k };
    botoes.forEach(b => b.setAttribute('aria-selected', String(b.dataset.k === k)));
    corpo.replaceChildren(...[{ comparar, mercado, cdi: ganhei, venc: calendario }[k](app)].flat().filter(Boolean));
  };
  const lista = h('div', { class: 'abas rf-abas', role: 'tablist', 'aria-label': 'Ferramentas de renda fixa' }, ABAS.map(([k, n]) => { const b = h('button', { type: 'button', role: 'tab', id: 'rf-aba-' + k, 'data-k': k, onclick: () => mostra(k) }, n); botoes.push(b); return b; }));
  mostra(aba);
  return [cab(t), h('div', { class: 'pilha' }, taxasHoje(), lista, corpo, rodape())];
}

/* ---------- Taxas de hoje ---------- */
function taxasHoje() {
  const T = ['selic', 'cdi', 'ipca12', 'poupanca'].map(k => [k, taxaAtual(k)]), reserva = T.some(([, x]) => x.reserva), b = buscaEm();
  const nomes = { selic: termo('selic', 'Selic'), cdi: termo('cdi', 'CDI'), ipca12: termo('ipca', 'Inflação (IPCA) em 12 meses'), poupanca: termo('poupanca', 'Poupança') };
  return folha('Taxas de referência', h('p', { class: 'mudo' }, 'São as taxas que servem de régua para a renda fixa. Selic, CDI e poupança estão em % ao ano.'),
    h('dl', { class: 'trio rf-taxas' }, T.map(([k, x]) => h('div', null, h('dt', null, nomes[k]), h('dd', null, p2(x.valor)), h('dd', { class: 'mudo peq' }, k === 'ipca12' ? `até ${dia(x.data).slice(3)}` : `em ${dia(x.data)}`)))),
    reserva ? h('p', { class: 'nota aviso' }, 'Não consegui falar com o Banco Central agora, então uso os últimos valores guardados no app. As contas funcionam do mesmo jeito; confira as taxas antes de decidir.')
      : b && h('p', { class: 'mudo peq' }, `Buscadas no Banco Central em ${dia(b)}. O app procura valores novos uma vez por dia.`));
}
function rodape() {
  const T = ['selic', 'cdi', 'ipca12'].map(k => taxaAtual(k));
  return h('footer', { class: 'pilha j rf-rodape' }, avisoInvestimento(),
    h('p', { class: 'mudo peq' }, `Taxas usadas: Selic ${p2(T[0].valor)} (${T[0].fonte}, ${dia(T[0].data)}); CDI ${p2(T[1].valor)} (${T[1].fonte}, ${dia(T[1].data)}); IPCA em 12 meses ${p2(T[2].valor)} (${T[2].fonte}, ${dia(T[2].data)}). Poupança calculada pela regra oficial, sem a TR.`));
}

/* ---------- Comparador líquido ---------- */
function comparar(app) {
  const rf = rfDe(app), saida = h('div', { class: 'pilha', 'aria-live': 'polite' }), erro = h('div', { role: 'alert' });
  const cdiH = taxaAtual('cdi').valor, selicH = taxaAtual('selic').valor;
  const f = {
    valor: entrada('rf-valor', reais(rf.valor), 'Valor aplicado em reais', { placeholder: '10.000,00' }),
    dias: h('input', { id: 'rf-dias', type: 'number', inputmode: 'numeric', min: 1, max: 36500, step: 1, value: rf.dias, 'aria-label': 'Prazo em dias corridos' }),
    cdb: entrada('rf-cdb', centesimos(rf.cdb), 'CDB: porcentagem do CDI'), lci: entrada('rf-lci', centesimos(rf.lci), 'LCI ou LCA: porcentagem do CDI'),
    pre: entrada('rf-pre', centesimos(rf.pre), 'Tesouro Prefixado: taxa ao ano'), cdbPre: entrada('rf-cdbpre', centesimos(rf.cdbPre), 'CDB prefixado: taxa ao ano'),
    cdi: entrada('rf-p-cdi', dec(prem.cdi ?? cdiH, 2), 'CDI usado na simulação, % ao ano'), selic: entrada('rf-p-selic', dec(prem.selic ?? selicH, 2), 'Selic usada na simulação, % ao ano'),
  };
  const emis = h('input', { id: 'rf-emitida', type: 'date', min: '2000-01-01', max: '2099-12-31', value: rf.emitida, 'aria-label': 'Data de emissão da LCI ou LCA' });
  const emisInfo = h('p', { class: 'mudo peq', 'aria-live': 'polite' });
  const mostraIR = () => emisInfo.replaceChildren(`Com ${rf.emitida ? `emissão em ${dia(rf.emitida)}` : `aplicação hoje (${dia(hoje())})`}: ${C.textoIR('lci', rf.emitida, hoje())}.`);
  emis.addEventListener('change', () => { rf.emitida = /^\d{4}-\d{2}-\d{2}$/.test(emis.value) ? emis.value : ''; guarda(app); calcula(); });
  const emisHoje = h('button', { type: 'button', class: 'bt txt', onclick: () => { emis.value = ''; rf.emitida = ''; guarda(app); calcula(); } }, 'Vou aplicar agora (usar a data de hoje)');
  const prazos = h('div', { class: 'linha rf-prazos' }, [[30, '1 mês'], [180, '6 meses'], [365, '1 ano'], [730, '2 anos'], [1825, '5 anos']].map(([d, n]) => h('button', { type: 'button', class: 'bt', onclick: () => { f.dias.value = d; calcula(); } }, n)));
  const calcula = () => {
    const valor = le(f.valor.value), dias = parseInt(f.dias.value, 10), cdb = le(f.cdb.value), lci = le(f.lci.value), pre = le(f.pre.value), cdbPre = le(f.cdbPre.value), cdi = le(f.cdi.value), selic = le(f.selic.value);
    const falta = [[valor > 0, 'o valor aplicado'], [dias >= 1 && dias <= 36500, 'o prazo em dias (de 1 a 36.500)'], [cdb != null && cdb <= 30000, 'a % do CDI do CDB'], [lci != null && lci <= 30000, 'a % do CDI da LCI ou LCA'], [pre != null && pre <= 10000, 'a taxa do Tesouro Prefixado'], [cdbPre != null && cdbPre <= 10000, 'a taxa do CDB prefixado'], [cdi != null && cdi <= 10000, 'o CDI'], [selic != null && selic <= 10000, 'a Selic']].filter(([ok]) => !ok).map(([, n]) => n);
    if (falta.length) { erro.replaceChildren(h('p', { class: 'nota erro' }, `Confira ${falta.join(', ')}. Use números como 10.000,00 ou 110,5.`)); return; }
    erro.replaceChildren(); mostraIR();
    Object.assign(rf, { valor, dias, cdb, lci, pre, cdbPre }); guarda(app);
    prem.cdi = Math.abs(cdi / 100 - cdiH) > 1e-9 ? cdi / 100 : null; prem.selic = Math.abs(selic / 100 - selicH) > 1e-9 ? selic / 100 : null;
    saida.replaceChildren(...resultado(C.comparar({ valor, dias, cdb: cdb / 100, lci: lci / 100, emitida: rf.emitida, aplicacao: hoje(), pre: pre / 100, cdbPre: cdbPre / 100 }, { cdi: cdi / 100, selic: selic / 100 }), valor, dias, lci / 100).filter(Boolean));
  };
  for (const el of Object.values(f)) el.addEventListener('input', calcula);
  const hojeBt = h('button', { type: 'button', class: 'bt txt', onclick: () => { prem.cdi = prem.selic = null; f.cdi.value = dec(cdiH, 2); f.selic.value = dec(selicH, 2); calcula(); } }, 'Usar as taxas de hoje');
  calcula();
  return [folha('Qual rende mais no fim?', h('p', { class: 'mudo' }, 'Coloque o mesmo valor e o mesmo prazo para todos. O app desconta imposto e taxas e mostra quanto sobra no bolso em cada um. Troque as taxas pelas que o seu banco oferece.'),
      h('div', { class: 'grade' }, campo('Valor aplicado (R$)', f.valor), campo('Prazo em dias corridos', f.dias, 'Quanto tempo até resgatar. 1 ano = 365 dias.')), prazos,
      h('div', { class: 'grade' }, campo('CDB: % do CDI', f.cdb, 'Ex.: 100 ou 110'), campo('LCI ou LCA: % do CDI', f.lci, 'Ex.: 90'), campo('Tesouro Prefixado: % ao ano', f.pre), campo('CDB prefixado: % ao ano', f.cdbPre)),
      campo('LCI ou LCA: data de emissão (opcional)', emis, 'Está no extrato ou na nota da aplicação. Em branco, o app usa a data de hoje, como numa aplicação nova. Emitidas até 31/12/2026 são isentas; a partir de 1º/1/2027, 5% de IR (Lei 15.588/2026).'),
      h('div', { class: 'linha' }, emisHoje), emisInfo,
      h('details', { class: 'rf-premissas' }, h('summary', null, 'Premissas da simulação (CDI e Selic)'), h('div', { class: 'pilha j' }, h('p', { class: 'mudo peq' }, 'Começam com as taxas de hoje. Mude para testar outros cenários: o app supõe a mesma taxa durante todo o prazo.'), h('div', { class: 'grade' }, campo('CDI, % ao ano', f.cdi), campo('Selic, % ao ano', f.selic)), hojeBt)),
      erro),
    folha('Resultado', saida), explicaComparar()];
}
function resultado(itens, valor, dias, lci) {
  const top = itens[0], linhas = itens.map((i, n) => h('article', { class: 'item-lista rf-item' + (n === 0 ? ' rf-primeiro' : '') },
    h('div', { class: 'linha' }, h('h3', null, i.termo ? termo(i.termo, i.nome) : i.nome), n === 0 && h('span', { class: 'etiqueta neutra' }, 'Maior valor nesta simulação')),
    h('p', null, 'Você termina com ', h('strong', null, brl(i.liquido)), `. Rendimento líquido de ${brl(i.rendLiq)} (${p2(i.rendLiq / valor * 100)} no período).`),
    h('p', { class: 'mudo peq' }, `Equivale a um CDB de ${dec(i.equivCDB, 1)}% do CDI. Bruto: ${brl(i.bruto)}` + (i.ir ? `; IR de ${dec(i.aliqIr * 100, 1)}%${i.textoIR ? ' (Lei 15.588)' : ''}: ${brl(i.ir)}` : i.textoIR ? `; ${i.textoIR}` : '; sem IR') + (i.iof ? `; IOF: ${brl(i.iof)}` : '') + (i.custodia ? `; custódia: ${brl(i.custodia)}` : '') + '.'),
    h('p', { class: 'mudo peq' }, i.nota)));
  return [h('p', null, `Em ${plural(dias, 'dia', 'dias')}, com ${brl(valor)}, o maior valor líquido desta simulação é o de ${top.nome}: ${brl(top.liquido)}.`),
    barras(itens.map(i => ({ nome: i.nome.replace(/ (de|a) [\d.,]+% (do CDI|ao ano)$/, ''), valor: Math.max(0, i.rendLiq), texto: brl(i.rendLiq), dica: `${i.nome}: rendimento líquido de ${brl(i.rendLiq)}` }))),
    dias < 30 && h('p', { class: 'nota aviso' }, 'Prazo menor que 30 dias: além do IR, há IOF sobre o rendimento, e a poupança ainda não fez aniversário. Por isso os valores são baixos.'),
    lci > 0 && dias < 365 && h('p', { class: 'nota aviso' }, 'LCI e LCA têm prazo mínimo para resgate (carência), de 6 meses ou mais conforme o título. Confira se esse prazo é possível no título que você está olhando.'),
    h('div', { class: 'pilha j' }, linhas), tabela(['Investimento', 'Valor final', 'Rendimento líquido', 'Equivale a CDB (% do CDI)'], itens.map(i => [i.nome, brl(i.liquido), brl(i.rendLiq), dec(i.equivCDB, 1) + '%'])),
    h('p', { class: 'mudo peq' }, 'É uma simulação com as taxas constantes durante todo o prazo. Na vida real o CDI e a Selic mudam, e o resultado muda junto. Não entram outras taxas que algum banco ou fundo cobre.')];
}
const explicaComparar = () => folha('Como a conta é feita', h('ol', { class: 'passos-num' },
  h('li', null, 'O rendimento bruto sai da taxa: os pós-fixados seguem o ', termo('cdi', 'CDI'), ' ou a ', termo('selic', 'Selic'), '; os prefixados têm a taxa combinada na compra. A conta usa 252 dias úteis por ano.'),
  h('li', null, 'Se o resgate for antes de 30 dias, sai o ', termo('iof', 'IOF'), ', que começa em 96% do rendimento no 1º dia e chega a zero no 30º.'),
  h('li', null, 'No Tesouro Direto sai a taxa de custódia da B3, de 0,2% ao ano. No ', termo('tesouro-selic', 'Tesouro Selic'), ' ela só vale para o que passar de R$ 10 mil. Pela regra do Tesouro, a custódia não diminui a base do imposto.'),
  h('li', null, 'Por fim sai o ', termo('ir-regressivo', 'Imposto de Renda regressivo'), ': 22,5% até 180 dias, 20% até 360, 17,5% até 720 e 15% acima disso. ', termo('lci-lca', 'LCI e LCA'), ' emitidas até 31/12/2026, a ', termo('lcd', 'LCD'), ' e a ', termo('poupanca', 'poupança'), ' não pagam IR. LCI, LCA, ', termo('cri-cra', 'CRI e CRA'), ' emitidos a partir de 1º/1/2027 pagam 5% na fonte (Lei 15.588/2026).'),
  h('li', null, '"Equivale a um CDB de X% do CDI" quer dizer: um ', termo('cdb', 'CDB'), ' precisaria pagar essa porcentagem do CDI para deixar o mesmo valor no bolso, no mesmo prazo.')),
  h('p', { class: 'mudo peq' }, 'Além do rendimento, compare a ', termo('liquidez', 'liquidez'), ' (quando você pode resgatar), o ', termo('vencimento', 'vencimento'), ' e a proteção do ', termo('fgc', 'FGC'), ', que cobre poupança, CDB, LCI, LCA e LCD até R$ 250 mil por instituição. CRI, CRA e LIG não têm FGC. O Tesouro Direto é garantido pelo governo federal.'));

/* ---------- Marcação a mercado ---------- */
function mercado(app) {
  const rf = rfDe(app), saida = h('div', { class: 'pilha j', 'aria-live': 'polite' }), erro = h('div', { role: 'alert' });
  const f = { face: entrada('rf-face', reais(rf.face), 'Valor de face em reais'), taxa: entrada('rf-mtaxa', centesimos(rf.taxa), 'Taxa da compra, % ao ano'), anos: entrada('rf-anos', centesimos(rf.anos), 'Anos até o vencimento'), delta: entrada('rf-delta', centesimos(rf.delta), 'Mudança da taxa em pontos') };
  const calcula = () => {
    const face = le(f.face.value), taxa = le(f.taxa.value), anos = le(f.anos.value), delta = le(f.delta.value);
    if (!(face > 0) || taxa == null || taxa > 10000 || !(anos > 0) || anos > 5000 || delta == null || delta > 2000) { erro.replaceChildren(h('p', { class: 'nota erro' }, 'Confira os campos: valor de face, taxa (até 100%), anos (até 50) e a mudança (até 20 pontos).')); return; }
    erro.replaceChildren(); Object.assign(rf, { face, taxa, anos, delta }); guarda(app);
    const t = taxa / 100, a = anos / 100, d = delta / 100, p0 = C.precoPre(face, t, a), sobe = C.variacaoPreco(t, d, a), desce = C.variacaoPreco(t, -d, a);
    const linha = (dd, v) => [`${dd > 0 ? '+' : ''}${dec(dd, 2)} ponto${Math.abs(dd) === 1 ? '' : 's'} (taxa ${p2(t + dd)})`, brl(C.precoPre(face, t + dd, a)), `${v > 0 ? '+' : ''}${dec(v, 2)}%`];
    saida.replaceChildren(h('p', null, `Hoje, pela taxa da compra (${p2(t)} ao ano), o título que paga ${brl(face)} daqui a ${dec(a, 2)} anos vale `, h('strong', null, brl(p0)), '.'),
      h('dl', { class: 'trio' }, h('div', null, h('dt', null, `Se a taxa do mercado subir ${dec(d, 2)} ponto${d === 1 ? '' : 's'}`), h('dd', { class: 'rf-cai' }, `${dec(sobe, 2)}%`), h('dd', { class: 'mudo peq' }, `preço de ${brl(C.precoPre(face, t + d, a))}`)),
        h('div', null, h('dt', null, `Se a taxa do mercado descer ${dec(d, 2)} ponto${d === 1 ? '' : 's'}`), h('dd', { class: 'pos' }, `+${dec(desce, 2)}%`), h('dd', { class: 'mudo peq' }, `preço de ${brl(C.precoPre(face, t - d, a))}`))),
      h('p', { class: 'nota' }, h('strong', null, 'No vencimento você recebe a taxa combinada; a perda só existe se vender antes. '), 'Quem segura o título até o fim recebe os mesmos ', brl(face), ', não importa o que a taxa do mercado faça no caminho.'),
      tabela(['Mudança na taxa', 'Preço hoje', 'Variação'], [-2, -1, -0.5, 0.5, 1, 2].filter(x => t + x >= 0).map(x => linha(x, C.variacaoPreco(t, x, a)))));
  };
  for (const el of Object.values(f)) el.addEventListener('input', calcula);
  calcula();
  return [folha('Por que o preço de um título muda?', h('p', null, 'Um título prefixado promete pagar um valor fixo (o valor de face) no ', termo('vencimento', 'vencimento'), '. O preço de hoje é esse valor trazido para o presente pela taxa: preço = valor de face ÷ (1 + taxa) elevado aos anos que faltam.'),
      h('p', null, 'Se a taxa do mercado sobe, quem compra hoje quer a taxa nova, maior. Para isso o preço do seu título precisa cair. Se a taxa desce, o seu título, que paga mais, fica mais caro. Isso é a ', termo('marcacao-mercado', 'marcação a mercado'), '. Quanto mais longe o vencimento, maior o sobe e desce.'),
      h('div', { class: 'grade' }, campo('Valor de face (R$)', f.face, 'No Tesouro Prefixado, R$ 1.000,00 por título'), campo('Taxa da compra, % ao ano', f.taxa), campo('Anos até o vencimento', f.anos, 'Pode usar decimais, como 2,5'), campo('Mudança da taxa, em pontos', f.delta, '1 ponto = de 13% para 14%')), erro),
    folha('O que acontece com o preço', saida, h('p', { class: 'mudo peq' }, 'Conta simplificada com juros compostos ao ano, sem cupons, IR e custódia. Títulos atrelados à inflação (IPCA+) também oscilam assim. O Tesouro Selic quase não oscila, porque a taxa dele acompanha a Selic todo dia.'))];
}

/* ---------- Ganhei do CDI? ---------- */
function ganhei(app) {
  const rf = rfDe(app), saida = h('div', { class: 'pilha', 'aria-live': 'polite' }), erro = h('div', { role: 'alert' }), hj = hoje();
  const ativos = [...(app.state.assets || [])].sort((a, b) => b.value - a.value);
  const f = { aplicado: entrada('rf-aplicado', reais(rf.aplicado), 'Valor aplicado em reais', { placeholder: '0,00' }), data: h('input', { id: 'rf-data', type: 'date', max: C.somaDias(hj, -1), min: '2000-01-01', value: rf.data, 'aria-label': 'Data da aplicação' }), atual: entrada('rf-atual', reais(rf.atual), 'Valor atual bruto em reais', { placeholder: '0,00' }) };
  const escolhe = ativos.length > 0 && h('select', { id: 'rf-ativo', 'aria-label': 'Preencher com um investimento da carteira', onchange: e => { const a = ativos.find(x => x.id === e.target.value); if (!a) return; f.atual.value = reais(a.value); if (a.issue && !f.data.value) f.data.value = a.issue; } },
    h('option', { value: '' }, 'Escolha um investimento'), ativos.map(a => h('option', { value: a.id }, `${a.name}: ${brl(a.value)}`)));
  const vai = h('button', { type: 'button', class: 'bt pri', onclick: async () => {
    const aplicado = le(f.aplicado.value), atual = le(f.atual.value), data = f.data.value;
    if (!(aplicado > 0) || !(atual >= 0) || f.atual.value.trim() === '' || !/^\d{4}-\d{2}-\d{2}$/.test(data) || data >= hj || data < '2000-01-01') { erro.replaceChildren(h('p', { class: 'nota erro' }, 'Preencha o valor aplicado, uma data de aplicação anterior a hoje (desde 2000) e o valor atual.')); return; }
    erro.replaceChildren(); Object.assign(rf, { aplicado, atual, data }); guarda(app);
    vai.disabled = true; vai.textContent = 'Buscando o CDI do período…';
    try {
      const [cdi, ipca] = await Promise.all([cdiPeriodo(data, hj), ipcaPeriodo(data, hj)]);
      resCDI = { aplicado, atual, data, fim: hj, cdi, ipca, poup: C.poupancaPeriodo(data, hj, taxaAtual('selic').valor) };
    } finally { vai.disabled = false; vai.textContent = 'Comparar'; }
    saida.replaceChildren(...mostraCDI(resCDI).filter(Boolean));
  } }, 'Comparar');
  if (resCDI && resCDI.aplicado === rf.aplicado && resCDI.atual === rf.atual && resCDI.data === rf.data) saida.replaceChildren(...mostraCDI(resCDI).filter(Boolean));
  return [folha('Meu investimento ganhou do CDI?', h('p', { class: 'mudo' }, 'Informe quanto aplicou, quando e quanto vale hoje. O app compara com o ', termo('cdi', 'CDI'), ', a ', termo('poupanca', 'poupança'), ' e a inflação (', termo('ipca', 'IPCA'), ') do mesmo período.'),
      escolhe && campo('Preencher com um investimento da carteira (opcional)', escolhe, 'Preenche o valor atual e, se houver, a data de emissão. O valor aplicado você informa.'),
      h('div', { class: 'grade' }, campo('Valor aplicado (R$)', f.aplicado), campo('Data da aplicação', f.data), campo('Valor atual, antes do IR (R$)', f.atual, 'Use o valor bruto que o banco mostra, porque o CDI também é bruto.')), erro, h('div', { class: 'linha' }, vai)),
    folha('Comparação', saida.childNodes.length ? saida : (saida.append(h('p', { class: 'mudo' }, 'Preencha os campos e toque em Comparar.')), saida))];
}
function mostraCDI(r) {
  const rent = C.rentabilidade(r.aplicado, r.atual), cdi = r.cdi.valor, dias = C.diasEntre(r.data, r.fim), comCDI = Math.round(r.aplicado * (1 + cdi / 100));
  const ipca = r.ipca && r.ipca.meses ? r.ipca : null, venceu = rent >= cdi;
  const itens = [{ nome: 'Seu investimento', valor: rent }, { nome: 'CDI', valor: cdi }, { nome: 'Poupança (estimada)', valor: r.poup }, ipca && { nome: 'Inflação (IPCA)', valor: ipca.valor }].filter(Boolean);
  return [h('p', { class: 'frase rf-frase' }, venceu ? `Sim: rendeu ${p2(rent)}, contra ${p2(cdi)} do CDI.` : `Não: rendeu ${p2(rent)}, contra ${p2(cdi)} do CDI.`),
    h('p', null, `Em ${plural(dias, 'dia', 'dias')} (desde ${dia(r.data)}), isso é ${dec(C.pctDoCDI(rent, cdi), 1)}% do CDI. Se tivesse rendido 100% do CDI, ${brl(r.aplicado)} teriam virado ${brl(comCDI)}, ${brl(Math.abs(comCDI - r.atual))} ${comCDI > r.atual ? 'a mais' : 'a menos'} do que você tem hoje.`),
    r.cdi.estimado && h('p', { class: 'nota aviso' }, `Não consegui buscar o CDI do período no Banco Central. O valor do CDI é uma estimativa com a taxa de hoje (${p2(r.cdi.taxa)} ao ano) durante todo o período.`),
    barras(itens.map(i => ({ nome: i.nome, valor: Math.max(0, i.valor), texto: p2(i.valor) }))),
    ipca ? h('p', null, `A inflação de ${mes(ipca.de)} a ${mes(ipca.ate)} foi de ${p2(ipca.valor)}. Descontada a inflação, o seu ganho real foi de `, h('strong', null, p2(C.ganhoReal(rent, ipca.valor))), '. ', termo('rentabilidade-real', 'O que é ganho real?'))
      : h('p', { class: 'nota' }, r.ipca ? 'Ainda não há IPCA divulgado para os meses depois da aplicação, então não dá para calcular o ganho real.' : 'Não consegui buscar o IPCA do período no Banco Central agora, então o ganho real acima da inflação ficou de fora. Tente de novo mais tarde.'),
    h('p', { class: 'mudo peq' }, 'A poupança é estimada com a regra de hoje durante todo o período, sem a TR. Os números são brutos, antes do IR. É só uma comparação: o resultado passado não garante o futuro.')];
}
const mes = ym => { const s = new Date(ym + '-15T12:00:00').toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' }).replace('.', '').replace(' de ', '/'); return s; };

/* ---------- Calendário de vencimentos ---------- */
function calendario(app) {
  const hj = hoje(), l = C.vencimentos(app.state.assets, hj, 24), total = l.reduce((s, a) => s + a.value, 0);
  const falta = d => d === 0 ? 'vence hoje' : d === 1 ? 'vence amanhã' : `faltam ${plural(d, 'dia', 'dias')}`;
  const sem = (app.state.assets || []).filter(a => !a.maturity && ['posfixado', 'prefixado', 'ipca'].includes(a.cls)).length;
  return [folha('Vencimentos nos próximos 24 meses', h('p', { class: 'mudo' }, 'No ', termo('vencimento', 'vencimento'), ' o dinheiro volta para a sua conta. Vale saber antes para decidir com calma o que fazer com ele.'),
    l.length ? [h('p', null, `${plural(l.length, 'investimento vence', 'investimentos vencem')} até ${dia(l.at(-1).maturity)}, somando ${brl(total)} no valor de hoje.`),
      h('ul', { class: 'rf-venc' }, l.map(a => h('li', { class: 'item-lista' + (a.dias <= 30 ? ' rf-perto' : '') }, h('div', { class: 'linha' }, h('strong', null, a.name), h('span', { class: 'chip' + (a.dias <= 7 ? ' hoje' : '') }, falta(a.dias)), h('span', { class: 'empurra num' }, brl(a.value))), h('small', { class: 'mudo peq' }, [`vence em ${dia(a.maturity)}`, a.issuer || a.inst].filter(Boolean).join(', '))))),
      tabela(['Investimento', 'Vencimento', 'Dias', 'Valor hoje'], l.map(a => [a.name, dia(a.maturity), String(a.dias), brl(a.value)]))]
      : h('div', { class: 'vazio' }, h('p', null, 'Nenhum investimento da carteira vence nos próximos 24 meses.'), h('button', { class: 'bt', onclick: () => app.ir('carteira') }, 'Abrir a carteira')),
    sem > 0 && h('p', { class: 'nota' }, `${plural(sem, 'título de renda fixa está', 'títulos de renda fixa estão')} sem data de vencimento. Edite na Carteira para aparecerem aqui.`),
    h('p', { class: 'mudo peq' }, 'O valor mostrado é o de hoje, cadastrado na carteira; no vencimento ele costuma ser maior. Alguns títulos permitem resgate antes, conforme a ', termo('liquidez', 'liquidez'), '.'))];
}

export const TELAS = { rendafixa: ['Renda fixa e CDI', tela] };
export const FERR = [
  ['rendafixa', 'Comparador de renda fixa', 'Compara CDB, LCI e LCA, Tesouro e poupança no mesmo prazo, já com IR, IOF e taxas, e mostra quanto sobra no bolso.', { aba: 'comparar' }],
  ['rendafixa', 'Ganhei do CDI?', 'Informe quanto aplicou e quanto tem hoje para comparar com o CDI, a poupança e a inflação do período.', { aba: 'cdi' }],
];
/** Aviso na Visão geral só quando algo da carteira vence em até 15 dias. */
export function avisos(app) {
  const l = C.vencimentos(app.state.assets, hoje(), 24).filter(a => a.dias <= 15); if (!l.length) return [];
  const a = l[0], txt = l.length === 1 ? `${a.name} vence em ${dia(a.maturity)}. Pense com calma no destino desse dinheiro.` : `${plural(l.length, 'investimento vence', 'investimentos vencem')} nos próximos 15 dias, a começar por ${a.name} em ${dia(a.maturity)}.`;
  return [[txt, 'Ver vencimentos', () => app.ir('rendafixa', { aba: 'venc' })]];
}
export function blocoVisao() { return null; }
