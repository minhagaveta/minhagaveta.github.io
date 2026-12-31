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

/* ---------- Estado: últimas entradas das calculadoras ---------- */
// emitida: data de emissão da LCI/LCA ('AAAA-MM-DD') ou '' (usa a data da aplicação, hoje). Taxas em centésimos de ponto (11000 = 110,00%), valores em centavos, anos em centésimos.
export const RF_PADRAO = { valor: 1000000, dias: 365, cdb: 10000, lci: 9000, emitida: '', pre: 1300, cdbPre: 1350, face: 100000, taxa: 1300, anos: 500, delta: 100, aplicado: 0, data: '', atual: 0 };
const ISO = /^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
/** Data de emissão guardada; o campo antigo `emissao` ('ate2026' | '2027') vira uma data equivalente. */
const emitidaDe = r => ISO.test(r.emitida) ? r.emitida : r.emissao === 'ate2026' ? '2026-12-31' : r.emissao === '2027' ? LEI_15588.desde : '';
const faixa = (v, min, max, pad) => Number.isSafeInteger(v) && v >= min && v <= max ? v : pad;
/** Valida as chaves deste módulo no estado. Recebe o objeto bruto e devolve só as chaves dele. */
export function normaliza(o) {
  const r = o?.rf && typeof o.rf === 'object' && !Array.isArray(o.rf) ? o.rf : {}, P = RF_PADRAO;
  return { rf: { valor: faixa(r.valor, 100, 1e12, P.valor), dias: faixa(r.dias, 1, 36500, P.dias), cdb: faixa(r.cdb, 0, 30000, P.cdb), lci: faixa(r.lci, 0, 30000, P.lci), emitida: emitidaDe(r),
    pre: faixa(r.pre, 0, 10000, P.pre), cdbPre: faixa(r.cdbPre, 0, 10000, P.cdbPre), face: faixa(r.face, 100, 1e12, P.face), taxa: faixa(r.taxa, 0, 10000, P.taxa), anos: faixa(r.anos, 1, 5000, P.anos), delta: faixa(r.delta, 0, 2000, P.delta),
    aplicado: faixa(r.aplicado, 0, 1e12, 0), data: /^\d{4}-\d{2}-\d{2}$/.test(r.data) ? r.data : '', atual: faixa(r.atual, 0, 1e12, 0) } };
}
