// Tela "Renda fixa e CDI": taxas do Banco Central, comparador líquido, marcação a mercado, "Ganhei do CDI?" e vencimentos.
import { h, brl, dec, dia, plural, campo, barras, tabela, resumoTela, verDetalhes } from './ui.js';
import { parseMoney } from './parsers.js';
import { termo } from './glossario.js';
import { avisoInvestimento } from './legal.js';
import { taxaAtual, atualizarTaxas, cdiPeriodo, ipcaPeriodo, buscaEm } from './taxas.js';
import * as C from './rendafixa-calc.js';
import { portfolio } from './profile.js';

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
  const cdi = taxaAtual('cdi'), sel = taxaAtual('selic'), ip = taxaAtual('ipca12'), po = taxaAtual('poupanca');
  const topo = resumoTela({ rotulo: 'CDI hoje', valor: p2(cdi.valor) + ' ao ano', frase: `Selic ${p2(sel.valor)}, poupança ${p2(po.valor)} e inflação (IPCA) de ${p2(ip.valor)} em 12 meses.${[cdi, sel, ip, po].some(x => x.reserva) ? ' Últimos valores guardados no app; confira.' : ''}` });
  return [cab(t), h('div', { class: 'pilha' }, topo, lista, corpo, verDetalhes('rendafixa-taxas', 'Ver as taxas de referência e a fonte', taxasHoje()), rodape())];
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

/* ---------- Comparador de ofertas (2 a 4) ---------- */
const PRAZOS = [[6, '6 meses'], [12, '1 ano'], [24, '2 anos'], [60, '5 anos']];
const somaMeses = (iso, n) => { const t = +iso.slice(0, 4) * 12 + +iso.slice(5, 7) - 1 + n, a = Math.floor(t / 12), m = t % 12 + 1, ult = new Date(Date.UTC(a, m, 0)).getUTCDate(); return `${a}-${String(m).padStart(2, '0')}-${String(Math.min(+iso.slice(8, 10), ult)).padStart(2, '0')}`; };
const RODAPE_OFERTAS = 'Conta educativa com as regras vigentes; não é recomendação de investimento. Confira as condições com a instituição.';
/** O que já está em cada emissor e é coberto pelo FGC, lido da Carteira (para o aviso dos R$ 250 mil). */
const carteiraFgc = app => Object.fromEntries(portfolio(app.state.assets || []).issuers.map(i => [C.chaveEmissor(i.name), i.fgc]));
const novaOferta = (rf, tipo) => ({ id: 'o' + crypto.randomUUID().slice(0, 7), tipo, taxa: C.OFERTAS[tipo].padrao, emissor: '', emitida: '' });

function comparar(app) {
  const rf = rfDe(app), saida = h('div', { class: 'pilha', 'aria-live': 'polite' }), erro = h('div', { role: 'alert' }), listaEl = h('ol', { class: 'rf-ofertas' }), maisEl = h('div', { class: 'pilha j' });
  const cdiH = taxaAtual('cdi').valor, selicH = taxaAtual('selic').valor, ipcaH = taxaAtual('ipca12').valor;
  const valor = entrada('rf-valor', reais(rf.valor), 'Valor aplicado em reais', { placeholder: '10.000,00' });
  const diasEl = h('input', { id: 'rf-dias', type: 'number', inputmode: 'numeric', min: 1, max: 36500, step: 1, value: rf.dias, 'aria-label': 'Prazo em dias corridos' });
  const venc = h('input', { id: 'rf-venc', type: 'date', min: somaMeses(hoje(), 0), max: '2099-12-31', 'aria-label': 'Data de vencimento' });
  const tx = { cdi: entrada('rf-p-cdi', dec(prem.cdi ?? cdiH, 2), 'CDI usado na simulação, % ao ano'), selic: entrada('rf-p-selic', dec(prem.selic ?? selicH, 2), 'Selic usada na simulação, % ao ano'),
    ipca: entrada('rf-p-ipca', dec(rf.ipcaHip != null ? rf.ipcaHip / 100 : ipcaH, 2), 'IPCA suposto, % ao ano') };
  const taxas = []; // campos de taxa das ofertas, na ordem da lista

  const desenhaLista = () => {
    taxas.length = 0;
    listaEl.replaceChildren(...rf.ofertas.map((o, n) => {
      const O = C.OFERTAS[o.tipo], lei = C.TIPOS[O.titulo].ir === 'lei15588', num = n + 1;
      const taxa = entrada('rf-of-taxa-' + num, centesimos(o.taxa), `Taxa da oferta ${num}`); taxas.push(taxa);
      taxa.addEventListener('input', calcula);
      const tipo = h('select', { id: 'rf-of-tipo-' + num, 'aria-label': `Tipo da oferta ${num}`, value: o.tipo, onchange: e => { Object.assign(o, { tipo: e.target.value, taxa: C.OFERTAS[e.target.value].padrao }); if (C.TIPOS[C.OFERTAS[o.tipo].titulo].ir !== 'lei15588') o.emitida = ''; guarda(app); desenhaLista(); calcula(); } },
        Object.entries(C.OFERTAS).map(([k, x]) => h('option', { value: k }, x.nome)));
      const emissor = h('input', { id: 'rf-of-emissor-' + num, maxlength: 60, autocomplete: 'off', value: o.emissor, placeholder: 'Ex.: Banco X', 'aria-label': `Emissor da oferta ${num}`, oninput: e => { o.emissor = e.target.value.slice(0, 60); guarda(app); calcula(); } });
      const irTxt = () => `Imposto: ${C.textoIR(O.titulo, o.emitida, hoje())}. ${C.TIPOS[O.titulo].fgc ? 'Coberto pelo FGC.' : O.titulo === 'tesouro' ? 'Garantido pelo Tesouro Nacional.' : 'Sem FGC.'}`, irEl = h('p', { class: 'mudo peq', 'aria-live': 'polite' }, irTxt());
      const emitida = lei && h('input', { id: 'rf-of-emitida-' + num, type: 'date', min: '2000-01-01', max: '2099-12-31', value: o.emitida, 'aria-label': `Data de emissão da oferta ${num}`, onchange: e => { o.emitida = /^\d{4}-\d{2}-\d{2}$/.test(e.target.value) ? e.target.value : ''; irEl.replaceChildren(irTxt()); guarda(app); calcula(); } });
      return h('li', { class: 'rf-oferta' },
        h('div', { class: 'linha' }, h('strong', null, `Oferta ${num}`), h('button', { type: 'button', class: 'bt txt perigo empurra', 'aria-label': `Tirar a oferta ${num}`, onclick: () => { rf.ofertas.splice(n, 1); guarda(app); desenhaLista(); calcula(); } }, 'Tirar')),
        h('div', { class: 'grade' }, campo('Tipo', tipo), campo(`${O.nome}: ${C.ROTULO_TAXA[O.idx]}`, taxa, O.idx === 'selic' ? 'Em geral perto de 0: o Tesouro Selic rende a Selic do dia.' : O.idx === 'ipca' ? 'Só a parte fixa, a que vem depois de "IPCA +".' : null)),
        h('details', null, h('summary', null, 'Mais detalhes'), h('div', { class: 'pilha j' },
          O.titulo !== 'tesouro' && campo('Emissor (opcional)', emissor, 'O banco ou a empresa. Serve para somar com o que você já tem lá e avisar sobre o limite do FGC.'),
          lei && campo('Emitida em (opcional)', emitida, `Em branco, vale a data de hoje. Até 31/12/2026: isenta de IR; a partir de 1º/1/2027: 5% (${C.LEI_15588.nome}).`),
          irEl)));
    }));
    maisEl.replaceChildren(rf.ofertas.length < C.MAX_OFERTAS ? h('details', { class: 'rf-mais' }, h('summary', { class: 'bt' }, '+ Oferta'),
      h('div', { class: 'linha rf-tipos', role: 'group', 'aria-label': 'Tipo da nova oferta' }, Object.entries(C.OFERTAS).map(([k, x]) => h('button', { type: 'button', class: 'chip-filtro', onclick: () => { rf.ofertas.push(novaOferta(rf, k)); guarda(app); desenhaLista(); calcula(); taxas.at(-1)?.focus(); } }, x.nome))))
      : h('p', { class: 'mudo peq' }, `Até ${C.MAX_OFERTAS} ofertas por vez.`));
  };
  const calcula = () => {
    const v = le(valor.value), d = parseInt(diasEl.value, 10), cdi = le(tx.cdi.value), selic = le(tx.selic.value), ipca = le(tx.ipca.value);
    rf.ofertas.forEach((o, i) => { const t = le(taxas[i]?.value); o._ok = t != null && t <= C.tetoTaxa(o.tipo); if (o._ok) o.taxa = t; });
    const falta = [[v > 0, 'o valor aplicado'], [d >= 1 && d <= 36500, 'o prazo (de 1 a 36.500 dias)'], [cdi != null && cdi <= 10000, 'o CDI'], [selic != null && selic <= 10000, 'a Selic'], [ipca != null && ipca <= 10000, 'o IPCA'],
      ...rf.ofertas.map((o, i) => [o._ok, `a taxa da oferta ${i + 1}`])].filter(([ok]) => !ok).map(([, n]) => n);
    rf.ofertas.forEach(o => delete o._ok);
    if (falta.length) { erro.replaceChildren(h('p', { class: 'nota erro' }, `Confira ${falta.join(', ')}. Use números como 10.000,00 ou 110,5.`)); return; }
    Object.assign(rf, { valor: v, dias: d }); prem.cdi = Math.abs(cdi / 100 - cdiH) > 1e-9 ? cdi / 100 : null; prem.selic = Math.abs(selic / 100 - selicH) > 1e-9 ? selic / 100 : null; rf.ipcaHip = Math.abs(ipca / 100 - ipcaH) > 1e-9 ? ipca : null; guarda(app);
    const problemas = C.validaOfertas({ valor: v, dias: d, ofertas: rf.ofertas });
    if (problemas.length) { erro.replaceChildren(); saida.replaceChildren(h('p', { class: 'nota' }, problemas.join(' ')), h('p', { class: 'mudo peq' }, RODAPE_OFERTAS)); return; }
    erro.replaceChildren();
    const r = C.compararOfertas({ valor: v, dias: d, ofertas: rf.ofertas, aplicacao: hoje(), carteira: carteiraFgc(app) }, { cdi: cdi / 100, selic: selic / 100, ipca: ipca / 100 });
    saida.replaceChildren(...resultado(r, v, d, ipca / 100).flat().filter(Boolean));
  };
  valor.addEventListener('input', calcula);
  diasEl.addEventListener('input', () => { venc.value = ''; calcula(); });
  venc.addEventListener('change', () => { if (/^\d{4}-\d{2}-\d{2}$/.test(venc.value) && venc.value > hoje()) { diasEl.value = C.diasEntre(hoje(), venc.value); calcula(); } });
  for (const el of Object.values(tx)) el.addEventListener('input', calcula);
  const prazos = h('div', { class: 'linha rf-prazos' }, PRAZOS.map(([m, n]) => h('button', { type: 'button', class: 'bt', onclick: () => { const ate = somaMeses(hoje(), m); venc.value = ate; diasEl.value = C.diasEntre(hoje(), ate); calcula(); } }, n)));
  const hojeBt = h('button', { type: 'button', class: 'bt txt', onclick: () => { prem.cdi = prem.selic = null; rf.ipcaHip = null; tx.cdi.value = dec(cdiH, 2); tx.selic.value = dec(selicH, 2); tx.ipca.value = dec(ipcaH, 2); calcula(); } }, 'Usar as taxas de hoje');
  desenhaLista(); calcula();
  return [folha('Comparar ofertas', h('p', { class: 'mudo' }, 'Recebeu ofertas diferentes, como "CDB 110% do CDI", "LCA 92%" ou "IPCA + 7%"? Coloque de 2 a 4 com o mesmo valor e o mesmo prazo. O app leva cada uma até o vencimento, desconta imposto e taxas e mostra quanto sobra no bolso.'),
      h('div', { class: 'grade' }, campo('Valor aplicado (R$)', valor), campo('Prazo em dias corridos', diasEl, 'Quanto tempo até resgatar. 1 ano = 365 dias.'), campo('Ou a data de vencimento', venc)), prazos,
      h('h3', null, 'Ofertas'), listaEl, maisEl,
      h('details', { class: 'rf-premissas' }, h('summary', null, 'Mexer nas taxas (CDI, Selic e IPCA)'), h('div', { class: 'pilha j' },
        h('p', { class: 'mudo peq' }, 'Começam com as taxas de hoje do Banco Central. Mude para testar outros cenários: o app supõe a mesma taxa durante todo o prazo.'),
        h('div', { class: 'grade' }, campo('CDI, % ao ano', tx.cdi), campo('Selic, % ao ano', tx.selic), campo('IPCA suposto, % ao ano', tx.ipca, `Hoje: ${p2(ipcaH)} em 12 meses (IBGE).`)), hojeBt)),
      erro),
    folha('Resultado', saida), verDetalhes('rendafixa-comparar', 'Ver como a conta é feita', explicaComparar())];
}
function cartaoOferta(i, valor, primeiro) {
  const linhas = [['Valor bruto', brl(i.bruto)], i.iof > 0 && ['IOF', '− ' + brl(i.iof)], ['Imposto de Renda', i.ir ? `− ${brl(i.ir)} (${dec(i.aliqIr * 100, 1)}%)` : i.textoIR], i.custodia > 0 && ['Custódia da B3', '− ' + brl(i.custodia)], ['Garantia', i.garantia], ['Liquidez', i.liquidez]].filter(Boolean);
  return h('article', { class: 'item-lista rf-item' + (primeiro ? ' rf-primeiro' : '') },
    h('div', { class: 'linha' }, h('h3', null, i.nome, i.emissor && h('small', { class: 'mudo' }, ` · ${i.emissor}`)), primeiro && h('span', { class: 'etiqueta neutra' }, 'Maior líquido estimado nesta simulação')),
    h('p', null, 'Você termina com ', h('strong', null, brl(i.liquido)), `. Rendimento líquido de ${brl(i.rendLiq)} (${p2(i.rendLiq / valor * 100)} no período).`),
    h('p', { class: 'mudo peq' }, `Equivale a um CDB de ${dec(i.equivCDB, 1)}% do CDI.`),
    i.alerta.map(a => h('p', { class: 'nota aviso' }, a)),
    h('details', null, h('summary', null, 'Ver a conta'), h('dl', { class: 'rf-conta' }, linhas.map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b))))));
}
function resultado(r, valor, dias, ipca) {
  const [top] = r.itens, P_ = r.poupanca, nomes = r.itens.slice(0, r.empatados).map(i => i.nome);
  return [r.empate ? h('p', null, `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)} empatam nesta simulação: ${brl(top.liquido)} no fim.`)
      : h('p', null, `Em ${plural(dias, 'dia', 'dias')}, com ${brl(valor)}, o maior líquido estimado é o de ${top.nome}${top.emissor ? ` (${top.emissor})` : ''}: ${brl(top.liquido)}.`),
    h('div', { class: 'pilha j' }, r.itens.map((i, n) => cartaoOferta(i, valor, n === 0 && !r.empate)),
      h('article', { class: 'item-lista rf-item rf-ref' }, h('h3', null, termo('poupanca', 'Poupança'), h('small', { class: 'mudo' }, ' · referência')),
        h('p', null, `Com o mesmo valor e prazo, a poupança terminaria com ${brl(P_.liquido)} (rendimento de ${brl(P_.rendLiq)}). Rende ${dec(P_.mensal, 4)}% ao mês, só no aniversário; isenta de IR. A TR (hoje perto de zero) fica de fora.`))),
    barras([...r.itens, P_].map(i => ({ nome: i.nome, valor: Math.max(0, i.rendLiq), texto: brl(i.rendLiq), dica: `${i.nome}: rendimento líquido de ${brl(i.rendLiq)}` }))),
    r.avisos.includes('mercado') && h('p', { class: 'nota aviso' }, 'A conta leva cada oferta até o vencimento. Prefixado e IPCA+ podem valer menos se vendidos antes.'),
    r.avisos.includes('ipca') && h('p', { class: 'nota' }, `O IPCA futuro é uma hipótese: a conta usa ${p2(ipca)} ao ano durante todo o prazo (hoje, ${p2(taxaAtual('ipca12').valor)} em 12 meses, do IBGE).`),
    r.avisos.includes('iof') && h('p', { class: 'nota aviso' }, 'Prazo menor que 30 dias: além do IR, há IOF sobre o rendimento, e a poupança ainda não fez aniversário.'),
    tabela(['Oferta', 'Valor final', 'Rendimento líquido', 'Equivale a CDB (% do CDI)'], [...r.itens, P_].map(i => [i.nome, brl(i.liquido), brl(i.rendLiq), dec(i.equivCDB, 1) + '%'])),
    h('p', { class: 'mudo peq' }, 'É uma simulação com as taxas constantes durante todo o prazo. Na vida real o CDI, a Selic e o IPCA mudam, e o resultado muda junto. Não entram outras taxas que alguma instituição cobre.'),
    h('p', { class: 'nota rf-cvm' }, RODAPE_OFERTAS)];
}
const explicaComparar = () => folha('Como a conta é feita', h('ol', { class: 'passos-num' },
  h('li', null, 'O rendimento bruto sai da taxa: os pós-fixados seguem o ', termo('cdi', 'CDI'), ' ou a ', termo('selic', 'Selic'), '; os prefixados têm a taxa combinada na compra. A conta usa 252 dias úteis por ano.'),
  h('li', null, 'Se o resgate for antes de 30 dias, sai o ', termo('iof', 'IOF'), ', que começa em 96% do rendimento no 1º dia e chega a zero no 30º.'),
  h('li', null, 'No Tesouro Direto sai a taxa de custódia da B3, de 0,2% ao ano. No ', termo('tesouro-selic', 'Tesouro Selic'), ' ela só vale para o que passar de R$ 10 mil. Pela regra do Tesouro, a custódia não diminui a base do imposto.'),
  h('li', null, 'Por fim sai o ', termo('ir-regressivo', 'Imposto de Renda regressivo'), ': 22,5% até 180 dias, 20% até 360, 17,5% até 720 e 15% acima disso. ', termo('lci-lca', 'LCI e LCA'), ' emitidas até 31/12/2026, a ', termo('lcd', 'LCD'), ' e a ', termo('poupanca', 'poupança'), ' não pagam IR. LCI, LCA, ', termo('cri-cra', 'CRI e CRA'), ' emitidos a partir de 1º/1/2027 pagam 5% na fonte (Lei 15.588/2026).'),
  h('li', null, 'No ', termo('ipca', 'IPCA'), '+ a conta junta a inflação suposta com a taxa fixa: (1 + IPCA) × (1 + taxa). O IPCA dos próximos anos ninguém sabe: é uma hipótese que você pode mudar.'),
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
      verDetalhes('rendafixa-mercado-tab', 'Ver a tabela com outras mudanças', tabela(['Mudança na taxa', 'Preço hoje', 'Variação'], [-2, -1, -0.5, 0.5, 1, 2].filter(x => t + x >= 0).map(x => linha(x, C.variacaoPreco(t, x, a))))));
  };
  for (const el of Object.values(f)) el.addEventListener('input', calcula);
  calcula();
  return [folha('Por que o preço de um título muda?', verDetalhes('rendafixa-mercado', 'Ler a explicação', h('p', null, 'Um título prefixado promete pagar um valor fixo (o valor de face) no ', termo('vencimento', 'vencimento'), '. O preço de hoje é esse valor trazido para o presente pela taxa: preço = valor de face ÷ (1 + taxa) elevado aos anos que faltam.'),
      h('p', null, 'Se a taxa do mercado sobe, quem compra hoje quer a taxa nova, maior. Para isso o preço do seu título precisa cair. Se a taxa desce, o seu título, que paga mais, fica mais caro. Isso é a ', termo('marcacao-mercado', 'marcação a mercado'), '. Quanto mais longe o vencimento, maior o sobe e desce.')),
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
      ...(() => { const li = a => h('li', { class: 'item-lista' + (a.dias <= 30 ? ' rf-perto' : '') }, h('div', { class: 'linha' }, h('strong', null, a.name), h('span', { class: 'chip' + (a.dias <= 7 ? ' hoje' : '') }, falta(a.dias)), h('span', { class: 'empurra num' }, brl(a.value))), h('small', { class: 'mudo peq' }, [`vence em ${dia(a.maturity)}`, a.issuer || a.inst].filter(Boolean).join(', ')));
        return [h('ul', { class: 'rf-venc' }, l.slice(0, 5).map(li)),
          verDetalhes('rendafixa-venc', l.length > 5 ? `Ver os outros ${l.length - 5} e a tabela` : 'Ver a tabela', l.length > 5 && h('ul', { class: 'rf-venc' }, l.slice(5).map(li)),
            tabela(['Investimento', 'Vencimento', 'Dias', 'Valor hoje'], l.map(a => [a.name, dia(a.maturity), String(a.dias), brl(a.value)])))]; })()]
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
