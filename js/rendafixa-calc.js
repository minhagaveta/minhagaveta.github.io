// Cálculos de renda fixa: comparador líquido, IR e IOF, marcação a mercado, "Ganhei do CDI?" e vencimentos. Puro (sem DOM), testável no Node.

/* ---------- Tabelas oficiais ---------- */
/** IOF regressivo sobre o rendimento: dia 1 = 96% ... dia 29 = 3%, a partir do dia 30 = 0% (Decreto 6.306/2007, anexo). */
export const IOF_TAB = [96, 93, 90, 86, 83, 80, 76, 73, 70, 66, 63, 60, 56, 53, 50, 46, 43, 40, 36, 33, 30, 26, 23, 20, 16, 13, 10, 6, 3];
/** Alíquota do IOF (fração) para resgate depois de `dias` corridos. */
export const iofAliquota = dias => dias >= 30 ? 0 : dias < 1 ? 1 : IOF_TAB[dias - 1] / 100;
/** IR regressivo da renda fixa (fração): 22,5% até 180 dias, 20% até 360, 17,5% até 720, 15% acima. */
export const irAliquota = dias => dias <= 180 ? 0.225 : dias <= 360 ? 0.2 : dias <= 720 ? 0.175 : 0.15;
export const CUSTODIA = 0.2, ISENCAO_SELIC = 1000000; // 0,20% ao ano (B3); Tesouro Selic isento até R$ 10 mil
/** O Tesouro Direto diz que a taxa de custódia "não pode ser descontada da base sobre a qual o IR incide" (tesourodireto.com.br, impostos e taxas). */
export const CUSTODIA_ABATE_IR = false;
/**
 * Lei 15.588, de 15/12/2026 (DOU de 16/12, retificada em 17/12), arts. 36, 38 e 40-IV: IR de 5% na fonte, para pessoa física, sobre LCI, LCA, CRI, CRA e LIG
 * emitidas e integralizadas a partir de 1º/1/2027. As emitidas até 31/12/2026 continuam isentas, mesmo se vendidas depois. Não muda LCD, debênture incentivada, poupança nem CDB.
 */
export const LEI_15588 = { aliq: 0.05, desde: '2027-01-01', nome: 'Lei 15.588/2026', link: 'https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2026/lei/l15588.htm', conferido: '2026-12-31' };
export const LCI_IR_2027 = LEI_15588.aliq; // nome antigo, mantido para quem já importa
/**
 * Tipos de título. ir: 'regressivo' (22,5% a 15%), 'isento' ou 'lei15588' (isento se emitido até 31/12/2026; 5% a partir de 2027).
 * fgc: coberto pelo FGC (Res. BCB 441/2024: conta, poupança, CDB, RDB, LC, LH, LCI, LCA e LCD; não cobre LIG, Tesouro, CRI, CRA e debêntures).
 */
export const TIPOS = {
  cdb: { nome: 'CDB', ir: 'regressivo', fgc: true }, rdb: { nome: 'RDB', ir: 'regressivo', fgc: true }, lc: { nome: 'LC', ir: 'regressivo', fgc: true },
  lci: { nome: 'LCI', ir: 'lei15588', fgc: true }, lca: { nome: 'LCA', ir: 'lei15588', fgc: true }, lcd: { nome: 'LCD', ir: 'isento', fgc: true }, // LCD: 0% para pessoa física (Lei 14.937/2024, art. 6º)
  lig: { nome: 'LIG', ir: 'lei15588', fgc: false }, cri: { nome: 'CRI', ir: 'lei15588', fgc: false }, cra: { nome: 'CRA', ir: 'lei15588', fgc: false },
  debentureIncentivada: { nome: 'Debênture incentivada', ir: 'isento', fgc: false }, debenture: { nome: 'Debênture', ir: 'regressivo', fgc: false },
  tesouro: { nome: 'Tesouro Direto', ir: 'regressivo', fgc: false }, poupanca: { nome: 'Poupança', ir: 'isento', fgc: true },
};
const dataOk = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);
/** IR que vale para um título: 'regressivo', 'isento' ou a alíquota fixa (0,05). Decide pela data de emissão; sem ela, pela data da aplicação. */
export function impostoDoTitulo(tipo, emitida = '', aplicacao = '') {
  const t = TIPOS[tipo]; if (!t) return 'regressivo';
  if (t.ir !== 'lei15588') return t.ir;
  const d = dataOk(emitida) ? emitida : aplicacao;
  return dataOk(d) && d >= LEI_15588.desde ? LEI_15588.aliq : 'isento';
}
/** Frase curta do IR de um título para a tela: "isento (aplicado até 31/12/2026)" ou "5% de IR (Lei 15.588)". */
export function textoIR(tipo, emitida = '', aplicacao = '') {
  const i = impostoDoTitulo(tipo, emitida, aplicacao);
  return i === 'isento' ? (TIPOS[tipo]?.ir === 'lei15588' ? 'isento (aplicado até 31/12/2026)' : 'isento de IR') : i === 'regressivo' ? 'IR regressivo, de 22,5% a 15%' : `${String(i * 100).replace('.', ',')}% de IR (Lei 15.588)`;
}

/* ---------- Datas e taxas ---------- */
const ms = iso => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
/** Dias corridos entre duas datas 'AAAA-MM-DD'. */
export const diasEntre = (a, b) => Math.round((ms(b) - ms(a)) / 864e5);
export const somaDias = (iso, n) => new Date(ms(iso) + n * 864e5).toISOString().slice(0, 10);
/** Dias úteis aproximados num prazo em dias corridos (252 úteis por 365 corridos). */
export const diasUteis = dias => Math.max(0, Math.round(dias * 252 / 365));
/** Fator de um pós-fixado que paga `pct`% do CDI (CDI em % ao ano, base 252). */
export const fatorCDI = (pct, cdi, du) => (1 + pct / 100 * ((1 + cdi / 100) ** (1 / 252) - 1)) ** du;
/** Fator de uma taxa prefixada (% ao ano, base 252). */
export const fatorPre = (taxa, du) => (1 + taxa / 100) ** (du / 252);
/** Poupança: com Selic acima de 8,5%, 0,5% ao mês; senão 70% da Selic ao ano, mês a mês. A TR fica de fora. */
export const poupancaMensal = selic => selic > 8.5 ? 0.5 : ((1 + 0.7 * selic / 100) ** (1 / 12) - 1) * 100;
export const poupancaAnual = selic => ((1 + poupancaMensal(selic) / 100) ** 12 - 1) * 100;
/** Quantos "aniversários" mensais cabem no prazo (a poupança só rende no aniversário). */
export const mesesPoupanca = dias => Math.max(0, Math.floor((dias + 0.5) / (365.25 / 12)));
/** Aniversários entre duas datas exatas. */
export function aniversarios(inicio, fim) {
  let n = (+fim.slice(0, 4) - +inicio.slice(0, 4)) * 12 + (+fim.slice(5, 7) - +inicio.slice(5, 7));
  if (+fim.slice(8, 10) < Math.min(+inicio.slice(8, 10), 28)) n--;
  return Math.max(0, n);
}

/* ---------- Valor líquido ---------- */
/**
 * Resultado de uma aplicação. valor em centavos; fator = valor bruto / valor aplicado.
 * imposto: 'regressivo' | 'isento' | número (alíquota fixa, ex.: 0,05). custodia: { taxa % a.a., isento: centavos sem cobrança }.
 * A custódia sai do valor final, mas não da base do IR (regra do Tesouro Direto; veja CUSTODIA_ABATE_IR). A base do IR é o rendimento menos o IOF.
 */
export function liquido({ valor, dias, fator, imposto = 'regressivo', iof = true, custodia = null }) {
  const bruto = valor * fator, rendBruto = bruto - valor;
  const cust = custodia ? custodia.taxa / 100 * (dias / 365) * Math.max(0, (valor + bruto) / 2 - (custodia.isento || 0)) : 0;
  const vIof = iof && rendBruto > 0 ? rendBruto * iofAliquota(dias) : 0;
  const base = Math.max(0, rendBruto - vIof - (CUSTODIA_ABATE_IR ? cust : 0)), aliq = imposto === 'isento' ? 0 : imposto === 'regressivo' ? irAliquota(dias) : imposto;
  const vIr = base * aliq, final = bruto - vIof - cust - vIr;
  return { bruto: Math.round(bruto), rendBruto: Math.round(rendBruto), iof: Math.round(vIof), custodia: Math.round(cust), ir: Math.round(vIr), aliqIr: aliq, liquido: Math.round(final), rendLiq: Math.round(final - valor) };
}
/** Que % do CDI um CDB (com IR regressivo e IOF) precisaria pagar para dar o mesmo rendimento líquido. */
export function equivalenteCDB(rendLiq, valor, dias, cdi) {
  const du = diasUteis(dias); if (!du || !valor) return 0;
  const corte = (1 - iofAliquota(dias)) * (1 - irAliquota(dias)); if (corte <= 0) return 0;
  const fator = 1 + rendLiq / corte / valor, d = (1 + cdi / 100) ** (1 / 252) - 1;
  return fator <= 0 ? 0 : (fator ** (1 / du) - 1) / d * 100;
}

/**
 * Produtos do comparador. e: { valor (centavos), dias, cdb, lci (% do CDI), pre, cdbPre (% a.a.), emitida (data de emissão da LCI/LCA, 'AAAA-MM-DD' ou ''),
 * aplicacao (data da aplicação, usada quando não há emissão; em geral hoje) }. lci27 (true/false), se vier, força a regra. t: { cdi, selic } em % a.a.
 */
export function comparar(e, t) {
  const du = diasUteis(e.dias), selicEf = Math.max(0, t.selic - 0.1), base = { valor: e.valor, dias: e.dias };
  const impLci = typeof e.lci27 === 'boolean' ? (e.lci27 ? LEI_15588.aliq : 'isento') : impostoDoTitulo('lci', e.emitida, e.aplicacao);
  const notaLci = impLci === 'isento' ? 'Emitida até 31/12/2026: isenta de IR (aplicado até 31/12/2026). Coberta pelo FGC.' : 'Emitida a partir de 1º/1/2027: 5% de IR na fonte (Lei 15.588/2026). Coberta pelo FGC.';
  const itens = [
    { id: 'cdb', nome: `CDB de ${fmt(e.cdb)}% do CDI`, termo: 'cdb', nota: 'IR regressivo. Coberto pelo FGC.', ...liquido({ ...base, fator: fatorCDI(e.cdb, t.cdi, du) }) },
    { id: 'lci', nome: `LCI ou LCA de ${fmt(e.lci)}% do CDI`, termo: 'lci-lca', nota: notaLci, textoIR: impLci === 'isento' ? 'isento (aplicado até 31/12/2026)' : '5% de IR (Lei 15.588)', ...liquido({ ...base, fator: fatorCDI(e.lci, t.cdi, du), imposto: impLci }) },
    { id: 'selic', nome: 'Tesouro Selic', termo: 'tesouro-selic', nota: `Rende a Selic efetiva (cerca de ${fmt(selicEf)}% ao ano). Custódia de 0,2% ao ano sobre o que passar de R$ 10 mil (não diminui o IR).`, ...liquido({ ...base, fator: fatorPre(selicEf, du), custodia: { taxa: CUSTODIA, isento: ISENCAO_SELIC } }) },
    { id: 'pre', nome: `Tesouro Prefixado a ${fmt(e.pre)}% ao ano`, termo: null, nota: 'Custódia de 0,2% ao ano. Taxa garantida só no vencimento.', ...liquido({ ...base, fator: fatorPre(e.pre, du), custodia: { taxa: CUSTODIA, isento: 0 } }) },
    { id: 'cdbpre', nome: `CDB prefixado a ${fmt(e.cdbPre)}% ao ano`, termo: 'cdb', nota: 'IR regressivo. Coberto pelo FGC.', ...liquido({ ...base, fator: fatorPre(e.cdbPre, du) }) },
    { id: 'poup', nome: 'Poupança', termo: 'poupanca', nota: `Rende ${fmt(poupancaMensal(t.selic), 2)}% ao mês, só no aniversário. Isenta de IR. A TR (hoje perto de zero) não entra na conta.`, ...liquido({ ...base, fator: (1 + poupancaMensal(t.selic) / 100) ** mesesPoupanca(e.dias), imposto: 'isento', iof: false }) },
  ];
  for (const i of itens) i.equivCDB = equivalenteCDB(i.rendLiq, e.valor, e.dias, t.cdi);
  return itens.sort((a, b) => b.liquido - a.liquido);
}
const fmt = (n, d = 2) => (Math.round(n * 10 ** d) / 10 ** d).toLocaleString('pt-BR', { maximumFractionDigits: d });

/* ---------- Marcação a mercado ---------- */
/** Preço hoje de um título prefixado: valor de face trazido a valor presente pela taxa (% a.a.) e pelos anos que faltam. */
export const precoPre = (face, taxa, anos) => face / (1 + taxa / 100) ** anos;
/** Variação do preço (%) se a taxa do mercado mudar `delta` pontos percentuais. */
export const variacaoPreco = (taxa, delta, anos) => (((1 + taxa / 100) / (1 + (taxa + delta) / 100)) ** anos - 1) * 100;

/* ---------- Ganhei do CDI? ---------- */
/** Rentabilidade no período (%). */
export const rentabilidade = (aplicado, atual) => aplicado > 0 ? (atual / aplicado - 1) * 100 : 0;
/** Ganho acima da inflação (%): (1 + r) / (1 + i) - 1. */
export const ganhoReal = (r, i) => ((1 + r / 100) / (1 + i / 100) - 1) * 100;
/** Quanto a carteira rendeu como % do CDI do mesmo período (só faz sentido com CDI positivo). */
export const pctDoCDI = (r, cdi) => cdi > 0 ? r / cdi * 100 : 0;
/** Poupança estimada no período, com a Selic informada constante. */
export const poupancaPeriodo = (inicio, fim, selic) => ((1 + poupancaMensal(selic) / 100) ** aniversarios(inicio, fim) - 1) * 100;
/** Junta taxas diárias (% ao dia) em % acumulado. */
export const acumula = taxas => (taxas.reduce((f, v) => f * (1 + v / 100), 1) - 1) * 100;

/* ---------- Vencimentos ---------- */
/** Investimentos com vencimento de hoje até `meses` à frente, do mais próximo ao mais distante. */
export function vencimentos(assets, hoje, meses = 24) {
  const [a, m] = [+hoje.slice(0, 4), +hoje.slice(5, 7) - 1 + meses], fim = `${a + Math.floor(m / 12)}-${String(m % 12 + 1).padStart(2, '0')}${hoje.slice(7)}`;
  return (assets || []).filter(x => x.maturity && x.maturity >= hoje && x.maturity <= fim).map(x => ({ ...x, dias: diasEntre(hoje, x.maturity) })).sort((x, y) => x.maturity.localeCompare(y.maturity) || y.value - x.value);
}


/* ---------- Comparador de ofertas (r14): 2 a 4 ofertas levadas até o vencimento ---------- */
/** FGC: até R$ 250 mil por CPF por conglomerado (principal + juros), teto de R$ 1 milhão a cada 4 anos. Igual a profile.FGC_LIMIT. */
export const FGC_LIMITE = 25000000;
export const MIN_OFERTAS = 2, MAX_OFERTAS = 4;
/** Carência da LCI e da LCA sem correção por índice de preços: 6 meses (Voto CMN 22/2025). */
export const CARENCIA_LCI_LCA = 180;
/** Ajuste da Selic efetiva sobre a meta, usado no Tesouro Selic (Selic over fica cerca de 0,10 ponto abaixo da meta). */
export const SELIC_OVER = 0.1;
const LIQ = {
  banco: 'Depende do título: alguns resgatam no mesmo dia, outros só no vencimento. Veja na oferta.',
  carencia: 'Só depois da carência (prazo mínimo de 6 meses para LCI e LCA sem correção pela inflação). Veja na oferta.',
  credito: 'Em geral só no vencimento. Vender antes depende de achar comprador e pode dar perda.',
  selic: 'Resgate em qualquer dia útil, com pouca oscilação de preço.',
  mercado: 'Pode vender em qualquer dia útil, mas pelo preço do dia, que pode estar abaixo do que você pagou.',
};
/**
 * Tipos de oferta. idx: indexador ('cdi' % do CDI, 'pre' % ao ano, 'ipca' IPCA + % ao ano, 'selic' Selic + % ao ano). titulo: chave de TIPOS (IR e FGC).
 * custodia: centavos isentos da taxa de custódia da B3 (só Tesouro). padrao: taxa inicial em centésimos de ponto.
 */
export const OFERTAS = {
  cdb: { nome: 'CDB', idx: 'cdi', titulo: 'cdb', padrao: 10000, liq: 'banco' },
  cdbpre: { nome: 'CDB prefixado', idx: 'pre', titulo: 'cdb', padrao: 1350, liq: 'banco' },
  cdbipca: { nome: 'CDB IPCA+', idx: 'ipca', titulo: 'cdb', padrao: 700, liq: 'banco' },
  lci: { nome: 'LCI', idx: 'cdi', titulo: 'lci', padrao: 9000, liq: 'carencia', carencia: CARENCIA_LCI_LCA },
  lca: { nome: 'LCA', idx: 'cdi', titulo: 'lca', padrao: 9000, liq: 'carencia', carencia: CARENCIA_LCI_LCA },
  lcd: { nome: 'LCD', idx: 'cdi', titulo: 'lcd', padrao: 9000, liq: 'banco' },
  cri: { nome: 'CRI', idx: 'ipca', titulo: 'cri', padrao: 700, liq: 'credito' },
  cra: { nome: 'CRA', idx: 'ipca', titulo: 'cra', padrao: 700, liq: 'credito' },
  debinc: { nome: 'Debênture incentivada', idx: 'ipca', titulo: 'debentureIncentivada', padrao: 700, liq: 'credito' },
  selic: { nome: 'Tesouro Selic', idx: 'selic', titulo: 'tesouro', padrao: 0, custodia: ISENCAO_SELIC, liq: 'selic' },
  reserva: { nome: 'Tesouro Reserva', idx: 'selic', titulo: 'tesouro', padrao: 0, custodia: ISENCAO_SELIC, liq: 'selic' },
  ipca: { nome: 'Tesouro IPCA+', idx: 'ipca', titulo: 'tesouro', padrao: 700, custodia: 0, liq: 'mercado' },
  pre: { nome: 'Tesouro Prefixado', idx: 'pre', titulo: 'tesouro', padrao: 1300, custodia: 0, liq: 'mercado' },
};
export const ROTULO_TAXA = { cdi: '% do CDI', pre: '% ao ano', ipca: 'IPCA + % ao ano', selic: 'Selic + % ao ano' };
/** Teto da taxa em centésimos: 300% do CDI ou 100% ao ano. */
export const tetoTaxa = tipo => OFERTAS[tipo]?.idx === 'cdi' ? 30000 : 10000;
/** Fator do IPCA+: ((1 + IPCA) × (1 + taxa)) elevado a du/252. Ambos em % ao ano. O IPCA futuro é uma hipótese. */
export const fatorIPCA = (ipca, taxa, du) => ((1 + ipca / 100) * (1 + taxa / 100)) ** (du / 252);
/** Chave de comparação do nome do emissor (sem acento, minúsculas, espaços simples). */
export const chaveEmissor = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/\s+/g, ' ');
/** Nome da oferta com a taxa: "CDB de 110% do CDI", "Tesouro IPCA+ 7%", "Tesouro Selic". taxa em % (não centésimos). */
export function nomeOferta(tipo, taxa) {
  const o = OFERTAS[tipo]; if (!o) return 'Oferta';
  return o.idx === 'cdi' ? `${o.nome} de ${fmt(taxa)}% do CDI` : o.idx === 'pre' ? `${o.nome} a ${fmt(taxa)}% ao ano` : o.idx === 'ipca' ? (tipo === 'cdbipca' || tipo === 'ipca' ? `${o.nome} ${fmt(taxa)}%` : `${o.nome} IPCA + ${fmt(taxa)}%`) : taxa > 0 ? `${o.nome} + ${fmt(taxa)}%` : o.nome;
}
/** Erros de entrada do comparador. e: { valor, dias, ofertas: [{ tipo, taxa (centésimos) }] }. Lista vazia = tudo certo. */
export function validaOfertas(e) {
  const err = [], ofs = Array.isArray(e?.ofertas) ? e.ofertas : [];
  if (!(Number.isSafeInteger(e?.valor) && e.valor > 0)) err.push('Informe o valor aplicado.');
  if (!(Number.isInteger(e?.dias) && e.dias >= 1 && e.dias <= 36500)) err.push('Informe o prazo, de 1 a 36.500 dias.');
  if (ofs.length < MIN_OFERTAS) err.push('Coloque pelo menos 2 ofertas para comparar.');
  if (ofs.length > MAX_OFERTAS) err.push(`O comparador aceita até ${MAX_OFERTAS} ofertas.`);
  ofs.forEach((o, i) => { if (!OFERTAS[o?.tipo]) err.push(`Escolha o tipo da oferta ${i + 1}.`); else if (!(typeof o.taxa === 'number' && Number.isFinite(o.taxa) && o.taxa >= 0 && o.taxa <= tetoTaxa(o.tipo))) err.push(`Confira a taxa da oferta ${i + 1}.`); });
  return err;
}
/**
 * Compara de 2 a 4 ofertas pelo valor líquido no vencimento. Taxas das ofertas em centésimos de ponto (11000 = 110%).
 * e: { valor (centavos), dias, ofertas: [{ id, tipo, taxa, emissor, emitida }], aplicacao: 'AAAA-MM-DD' (hoje), carteira: { [chaveEmissor]: centavos já cobertos pelo FGC } }.
 * t: { cdi, selic, ipca } em % ao ano. Devolve { itens (do maior para o menor líquido; empate mantém a ordem), empate, poupanca (referência), avisos }.
 * Não escolhe nenhuma: só ordena pelo líquido estimado (CVM: sem recomendação).
 */
export function compararOfertas(e, t) {
  const du = diasUteis(e.dias), base = { valor: e.valor, dias: e.dias }, cart = e.carteira || {}, avisos = new Set();
  const itens = (e.ofertas || []).filter(o => OFERTAS[o.tipo]).slice(0, MAX_OFERTAS).map((o, n) => {
    const O = OFERTAS[o.tipo], T = TIPOS[O.titulo], taxa = o.taxa / 100, emitida = dataOk(o.emitida) ? o.emitida : '';
    const fator = O.idx === 'cdi' ? fatorCDI(taxa, t.cdi, du) : O.idx === 'pre' ? fatorPre(taxa, du) : O.idx === 'ipca' ? fatorIPCA(t.ipca, taxa, du) : fatorPre(Math.max(0, t.selic - SELIC_OVER + taxa), du);
    const imposto = impostoDoTitulo(O.titulo, emitida, e.aplicacao);
    const r = liquido({ ...base, fator, imposto, custodia: O.custodia == null ? null : { taxa: CUSTODIA, isento: O.custodia } });
    const emissor = String(o.emissor || '').trim().slice(0, 60), ja = emissor ? cart[chaveEmissor(emissor)] || 0 : 0, alerta = [];
    if (T.fgc && ja + e.valor > FGC_LIMITE) alerta.push(ja > 0 ? `Somando o que você já tem em ${emissor}, passa de R$ 250 mil. O que passar fica sem FGC.` : 'O valor passa de R$ 250 mil. O que passar fica sem FGC.');
    if (!T.fgc && O.titulo !== 'tesouro') alerta.push('Sem FGC: se a empresa não pagar, você pode perder dinheiro.');
    if (O.carencia && e.dias < O.carencia) alerta.push('LCI e LCA têm carência: não dá para resgatar antes de 6 meses.');
    if (O.idx === 'pre' || O.idx === 'ipca') avisos.add('mercado');
    if (O.idx === 'ipca') avisos.add('ipca');
    return { id: o.id || `o${n + 1}`, ordem: n, tipo: o.tipo, nome: nomeOferta(o.tipo, taxa), emissor, taxa, emitida, ...r, imposto, textoIR: textoIR(O.titulo, emitida, e.aplicacao),
      fgc: T.fgc, garantia: O.titulo === 'tesouro' ? 'Garantido pelo Tesouro Nacional (governo federal), não pelo FGC.' : T.fgc ? 'Coberto pelo FGC até R$ 250 mil por instituição.' : 'Sem FGC.',
      liquidez: LIQ[O.liq], alerta, equivCDB: equivalenteCDB(r.rendLiq, e.valor, e.dias, t.cdi) };
  });
  itens.sort((a, b) => b.liquido - a.liquido || a.ordem - b.ordem);
  if (e.dias < 30) avisos.add('iof');
  const poup = liquido({ ...base, fator: (1 + poupancaMensal(t.selic) / 100) ** mesesPoupanca(e.dias), imposto: 'isento', iof: false });
  return { itens, empate: itens.length > 1 && itens[0].liquido === itens[1].liquido, empatados: itens.filter(i => i.liquido === itens[0]?.liquido).length,
    poupanca: { id: 'poup', nome: 'Poupança', ...poup, mensal: poupancaMensal(t.selic), equivCDB: equivalenteCDB(poup.rendLiq, e.valor, e.dias, t.cdi), fgc: true }, avisos: [...avisos] };
}

/* ---------- Estado: últimas entradas das calculadoras ---------- */
// ofertas: [{ id, tipo, taxa (centésimos de ponto: 11000 = 110,00%), emissor (até 60), emitida ('AAAA-MM-DD' ou '') }], de 0 a 4. ipcaHip: IPCA suposto (centésimos) ou null (usar o de hoje).
export const OFERTAS_PADRAO = [{ id: 'cdb', tipo: 'cdb', taxa: 10000, emissor: '', emitida: '' }, { id: 'lci', tipo: 'lci', taxa: 9000, emissor: '', emitida: '' }, { id: 'selic', tipo: 'selic', taxa: 0, emissor: '', emitida: '' }];
export const RF_PADRAO = { valor: 1000000, dias: 365, ofertas: OFERTAS_PADRAO, ipcaHip: null, face: 100000, taxa: 1300, anos: 500, delta: 100, aplicado: 0, data: '', atual: 0 };
const ISO = /^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
/** Data de emissão guardada; o campo antigo `emissao` ('ate2026' | '2027') vira uma data equivalente. */
const emitidaDe = r => ISO.test(r.emitida) ? r.emitida : r.emissao === 'ate2026' ? '2026-12-31' : r.emissao === '2027' ? LEI_15588.desde : '';
const faixa = (v, min, max, pad) => Number.isSafeInteger(v) && v >= min && v <= max ? v : pad;
const S60 = v => typeof v === 'string' ? v.trim().slice(0, 60) : '';
/** Uma oferta guardada; null se o tipo não existe. */
const oferta = (o, n) => { if (!o || typeof o !== 'object' || !OFERTAS[o.tipo]) return null; const id = typeof o.id === 'string' && /^[\w-]{1,40}$/.test(o.id) ? o.id : `o${n + 1}`;
  return { id, tipo: o.tipo, taxa: faixa(o.taxa, 0, tetoTaxa(o.tipo), OFERTAS[o.tipo].padrao), emissor: S60(o.emissor), emitida: ISO.test(o.emitida) ? o.emitida : '' }; };
/** Formato antigo (cdb, lci, emitida, pre, cdbPre): vira CDB, LCI, Tesouro Selic e, se havia, Tesouro Prefixado. O CDB prefixado sai (limite de 4). */
function migra(r) {
  const out = [{ id: 'cdb', tipo: 'cdb', taxa: faixa(r.cdb, 0, 30000, 10000), emissor: '', emitida: '' }, { id: 'lci', tipo: 'lci', taxa: faixa(r.lci, 0, 30000, 9000), emissor: '', emitida: emitidaDe(r) }, { id: 'selic', tipo: 'selic', taxa: 0, emissor: '', emitida: '' }];
  if (Number.isSafeInteger(r.pre)) out.push({ id: 'pre', tipo: 'pre', taxa: faixa(r.pre, 0, 10000, 1300), emissor: '', emitida: '' });
  return out;
}
/** Valida as chaves deste módulo no estado. Recebe o objeto bruto e devolve só as chaves dele. */
export function normaliza(o) {
  const r = o?.rf && typeof o.rf === 'object' && !Array.isArray(o.rf) ? o.rf : {}, P = RF_PADRAO, antigo = ['cdb', 'lci', 'pre', 'cdbPre', 'emitida', 'emissao'].some(k => k in r);
  let ofertas = Array.isArray(r.ofertas) ? r.ofertas.map(oferta).filter(Boolean) : antigo ? migra(r) : OFERTAS_PADRAO.map(x => ({ ...x }));
  const vistos = new Set(); ofertas = ofertas.map((x, n) => vistos.has(x.id) ? { ...x, id: `o${n + 1}x` } : (vistos.add(x.id), x)).slice(0, MAX_OFERTAS);
  if (Array.isArray(r.ofertas) && !ofertas.length) ofertas = OFERTAS_PADRAO.map(x => ({ ...x }));
  return { rf: { valor: faixa(r.valor, 100, 1e12, P.valor), dias: faixa(r.dias, 1, 36500, P.dias), ofertas, ipcaHip: faixa(r.ipcaHip, 0, 10000, null),
    face: faixa(r.face, 100, 1e12, P.face), taxa: faixa(r.taxa, 0, 10000, P.taxa), anos: faixa(r.anos, 1, 5000, P.anos), delta: faixa(r.delta, 0, 2000, P.delta),
    aplicado: faixa(r.aplicado, 0, 1e12, 0), data: /^\d{4}-\d{2}-\d{2}$/.test(r.data) ? r.data : '', atual: faixa(r.atual, 0, 1e12, 0) } };
}
