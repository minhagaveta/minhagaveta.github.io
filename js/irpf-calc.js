// Cálculos e dados de: Ajuda da declaração do IR (pessoa física). Puro (sem DOM), testável no Node.
// A Gaveta não envia nada à Receita e não substitui contador: ajuda a saber se precisa declarar, junta as despesas
// dedutíveis que já estão nos lançamentos, compara simplificado e completo e lista os documentos.
// Guarda só state.irpf = { ano, confirmados: { txId: tipo }, respostas }. Valores em centavos.
import { plain } from './parsers.js';
import { ultimoDiaUtil, somaDias, ehData } from './datas-calc.js';
import * as IR from './ir-calc.js';
import { porAtivoAno } from './proventos-calc.js';
import { caixa } from './patrimonio-calc.js';

const RECEITA = '_receita', TRANSF = '_transf', INVEST = '_invest';
export const CONSULTA = '2026-12-31';
export const MAX_CONF = 3000;
export const hojeLocal = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const O = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const S = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
const V = v => Number.isSafeInteger(v) && v >= 0 && v < 1e13 ? v : 0;
const D = v => ehData(v) ? v : '';

/**
 * Regras por exercício (ano da entrega). `confirmado: false` aparece como "a confirmar" na tela.
 * Exercício 2027 (ano-calendário 2026): a Receita ainda não publicou a instrução normativa (conferido em 31/12/2026).
 * - Obrigatoriedade: valores da declaração de 2026 (IN da Receita, coletiva de 16/03/2026) como modelo, a confirmar.
 * - Tabela anual: 12 vezes a tabela mensal vigente desde maio de 2025 (Lei 15.191/2025), a confirmar.
 * - Redução anual de até R$ 2.694,15 (imposto zero até R$ 60 mil de rendimentos tributáveis, some em R$ 88,2 mil):
 *   Lei 15.270/2025, art. 11-A da Lei 9.250/1995, vale a partir do exercício 2027: confirmado.
 * - Dependente R$ 2.275,08 e educação R$ 3.561,50 por pessoa (Lei 9.250/1995, art. 8º): confirmados.
 * - Desconto simplificado 20% com teto de R$ 17.640,00 (noticiado para 2027; a declaração de 2026 usou R$ 16.754,34): a confirmar.
 * - PGBL até 12% dos rendimentos tributáveis (Lei 9.532/1997, art. 11): confirmado. Despesas médicas e pensão judicial: sem limite.
 */
export const REGRAS = {
  2027: {
    anoCal: 2026,
    obrig: { tributaveis: 3558400, isentos: 20000000, bolsa: 4000000, rural: 17792000, bens: 80000000, confirmado: false },
    prazo: { inicio: '', fim: '', confirmado: false, modelo: 'Em 2026 o prazo foi de 23 de março a 29 de maio.' },
    tabela: { faixas: [[2914560, 0, 0], [3391980, 750, 218592], [4501260, 1500, 472992], [5597616, 2250, 810588], [Infinity, 2750, 1090476]], confirmado: false },
    reducao: { zeroAte: 6000000, max: 269415, ate: 8820000, a: 842973, b: 0.095575, confirmado: true },
    dependente: 227508, educacao: 356150, pgbl: 0.12,
    simplificado: { pct: 0.2, teto: 1764000, confirmado: false },
    minimo: 60000000,
  },
};
/** Regras do exercício, ou as do último ano conhecido marcadas como "a confirmar". */
export function regras(ano) {
  if (REGRAS[ano]) return REGRAS[ano];
  const ult = Math.max(...Object.keys(REGRAS).map(Number)), r = REGRAS[ult];
  const nc = x => ({ ...x, confirmado: false });
  return { ...r, anoCal: ano - 1, obrig: nc(r.obrig), prazo: { inicio: '', fim: '', confirmado: false, modelo: r.prazo.modelo }, tabela: nc(r.tabela), reducao: nc(r.reducao), simplificado: nc(r.simplificado), naoConhecido: true };
}
/** Exercício que interessa hoje: de janeiro a maio, o do próprio ano; de junho em diante, o do ano seguinte. */
export const anoPadrao = (hoje = hojeLocal()) => +hoje.slice(5, 7) <= 5 ? +hoje.slice(0, 4) : +hoje.slice(0, 4) + 1;
/** Prazo de entrega: o oficial (REGRAS) ou o que a pessoa informou. */
export function prazo(st, ano) {
  const r = regras(ano).prazo, p = O(O(st?.respostas).prazo);
  if (r.confirmado && r.inicio && r.fim) return { inicio: r.inicio, fim: r.fim, confirmado: true };
  if (st?.ano === ano && p.inicio && p.fim) return { inicio: p.inicio, fim: p.fim, confirmado: false, informado: true };
  return { inicio: '', fim: '', confirmado: false };
}
/** Os informes de rendimento chegam até o último dia útil de fevereiro (IN RFB 2.060/2021 e anteriores). */
export const prazoInformes = ano => ultimoDiaUtil(ano, 2);

/* ---------- Estado ---------- */
export const TIPOS = { medica: 'Despesas médicas', educacao: 'Educação', previdencia: 'Previdência privada (PGBL)', pensao: 'Pensão alimentícia' };
export const OBRIG_RESP = ['sim', 'nao', 'nsei'];
export const irpfVazio = () => ({ ano: 0, confirmados: {}, respostas: {} });
export function normaliza(o) {
  const src = O(O(o).irpf), r = O(src.respostas), out = irpfVazio();
  out.ano = Number.isInteger(src.ano) && src.ano >= 2026 && src.ano <= 2100 ? src.ano : 0;
  const existe = Array.isArray(O(o).tx) ? new Set(o.tx.map(t => t?.id)) : null;
  for (const [k, v] of Object.entries(O(src.confirmados)).slice(0, MAX_CONF)) if (S(k, 60) === k && k && (TIPOS[v] || v === 'nao') && (!existe || existe.has(k))) out.confirmados[k] = v;
  const res = {};
  const ob = {}; for (const p of PERGUNTAS) if (OBRIG_RESP.includes(O(r.obrig)[p.id])) ob[p.id] = r.obrig[p.id];
  if (Object.keys(ob).length) res.obrig = ob;
  for (const k of ['trib', 'inss', 'retido']) if (V(r[k])) res[k] = V(r[k]);
  if (Number.isInteger(r.dependentes) && r.dependentes > 0 && r.dependentes <= 20) res.dependentes = r.dependentes;
  if (r.contribui === false) res.contribui = false;
  const ex = {}; for (const k of Object.keys(TIPOS)) if (V(O(r.extra)[k])) ex[k] = V(r.extra[k]);
  if (Object.keys(ex).length) res.extra = ex;
  const docs = {}; for (const d of DOCS) if (O(r.docs)[d.id] === true) docs[d.id] = true;
  if (Object.keys(docs).length) res.docs = docs;
  const pz = O(r.prazo), ini = D(pz.inicio), fim = D(pz.fim);
  if (ini && fim && ini <= fim) res.prazo = { inicio: ini, fim };
  if (D(r.entregue)) res.entregue = r.entregue;
  out.respostas = res;
  return { irpf: out };
}
/** Começa o exercício novo: o que foi confirmado no ano anterior não vale mais. Devolve true se mudou. */
export function garanteAno(st, ano) {
  if (st.ano === ano) return false;
  const dep = st.respostas?.dependentes, contribui = st.respostas?.contribui;
  st.ano = ano; st.confirmados = {}; st.respostas = {};
  if (dep) st.respostas.dependentes = dep; // dependentes costumam ser os mesmos
  if (contribui === false) st.respostas.contribui = false;
  return true;
}

/* ---------- 1. Preciso declarar? ---------- */
const mil = c => `R$ ${(c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** Perguntas de obrigatoriedade. `confirmar` marca o valor que ainda pode mudar no ano. */
export const PERGUNTAS = [
  { id: 'trib', texto: r => `Recebeu mais de ${mil(r.obrig.tributaveis)} em rendimentos tributáveis no ano (salário, aposentadoria, aluguel, pró-labore)?`, dica: 'Some o que está nos informes de rendimento, sem o 13º. É o valor bruto, antes dos descontos.', confirmar: r => !r.obrig.confirmado },
  { id: 'isentos', texto: r => `Recebeu mais de ${mil(r.obrig.isentos)} em rendimentos isentos ou tributados só na fonte (FGTS, rescisão, poupança, LCI e LCA, dividendos, 13º)?`, dica: 'São valores que não pagam imposto na declaração, mas contam para a obrigação.' },
  { id: 'bolsa', texto: r => `Vendeu ações, fundos imobiliários ou ETFs na bolsa somando mais de ${mil(r.obrig.bolsa)} no ano, ou teve lucro com imposto a pagar?`, dica: 'Conta o total das vendas, não o lucro.' },
  { id: 'ganho', texto: () => 'Vendeu um bem com lucro (imóvel, carro, ouro) ou vendeu um imóvel e usou o dinheiro em outro em até 180 dias?', dica: 'Ganho de capital obriga a declarar, mesmo com valor pequeno.' },
  { id: 'bens', texto: r => `Em 31/12, tinha bens e direitos somando mais de ${mil(r.obrig.bens)} (casa, carro, investimentos, saldo em conta)?`, dica: 'Vale o valor de compra que fica na declaração, não o valor de mercado.' },
  { id: 'rural', texto: r => `Teve atividade rural com receita bruta acima de ${mil(r.obrig.rural)}, ou quer compensar prejuízo rural?`, dica: '' },
  { id: 'exterior', texto: () => 'Tinha dinheiro, investimentos, empresa ou trust no exterior, ou recebeu rendimentos de fora do país?', dica: 'Desde 2024, aplicações e empresas no exterior obrigam a declarar (Lei 14.754/2023).' },
  { id: 'mudou', texto: () => 'Passou a morar no Brasil durante o ano e estava aqui em 31/12?', dica: '' },
];
/** Resultado das respostas: 'sim' (precisa), 'nao' (não precisa), 'talvez' (tem "não sei"), 'falta' (sem resposta). */
export function obrigacao(ob = {}) {
  const sims = PERGUNTAS.filter(p => ob[p.id] === 'sim').map(p => p.id), nsei = PERGUNTAS.filter(p => ob[p.id] === 'nsei').map(p => p.id);
  const resp = PERGUNTAS.filter(p => ob[p.id]).length;
  return { status: sims.length ? 'sim' : !resp ? 'falta' : nsei.length ? 'talvez' : resp < PERGUNTAS.length ? 'falta' : 'nao', sims, nsei, respondidas: resp };
}
/** Pistas que a Gaveta já tem para as perguntas (nada é marcado sozinho). */
export function pistas(state, anoCal) {
  const a = String(anoCal), tx = state.tx || [];
  const entradas = tx.filter(t => t.date?.startsWith(a) && t.amount > 0 && t.cat === RECEITA).reduce((s, t) => s + t.amount, 0);
  const vendas = (state.trades || []).filter(t => t.side === 'V' && t.date?.startsWith(a)).reduce((s, t) => s + t.value, 0);
  let lucroTrib = false; try { if ((state.trades || []).length) lucroTrib = IR.resumoAno(IR.apura({ trades: state.trades, events: state.events, ir: state.ir }), a).meses.some(m => m.irDevido > 0); } catch {}
  let bens = 0; try { bens = (state.assets || []).reduce((s, x) => s + (x.value || 0), 0) + caixa(state, `${a}-12-31`).reduce((s, c) => s + Math.max(0, c.valor || 0), 0) + (state.bens || []).reduce((s, b) => s + b.value, 0); } catch {}
  return { entradas, vendas, lucroTrib, bens };
}

/* ---------- 2. Despesas dedutíveis nos lançamentos ---------- */
// O que a Receita NÃO aceita vem antes, para não virar candidato (ex.: "autoescola" contém "escola").
const NAO = [
  [/farmac|drogaria|droga raia|drogasil|pague menos|panvel|drogao|medicament|remedio/, 'Remédio de farmácia'],
  [/academia|smart ?fit|bluefit|crossfit|pilates/, 'Academia e pilates'],
  [/otica|oculos|lente de contato/, 'Óculos e lentes'],
  [/nutricionist|estetic|massag|\bspa\b|vacina/, 'Nutricionista, estética e vacina'],
  [/idioma|ingles|espanhol|wizard|ccaa|\bfisk\b|\bcna\b|cultura inglesa|kumon|cursinho|pre-? ?vestibular/, 'Curso de idiomas e cursinho'],
  [/material escolar|uniforme|livraria|papelaria|transporte escolar|van escolar|auto ?escola/, 'Material, uniforme e transporte escolar'],
  [/\bvgbl\b/, 'VGBL (só o PGBL deduz)'],
];
const SIM = [
  ['pensao', /pensao aliment|pensao judicial|\balimentos\b/],
  ['previdencia', /\bpgbl\b|previdencia privada|previdencia complementar|brasilprev|icatu|caixa vida e prev|bradesco vida e prev|itau vida e prev|\bprevi\b|petros|funcef|funpresp|mapfre prev|zurich prev|sulamerica prev|porto prev|xp prev|btg prev/],
  ['medica', /medic[oa]s?\b|consulta medica|clinica|hospital|odonto|dentista|ortodont|laborator|exame|psicolog|psiquiatr|psicanal|fisioter|fonoaud|terapia ocupacional|terapeuta ocupacional|plano de saude|unimed|amil|hapvida|notredame|intermedica|sulamerica saude|bradesco saude|porto saude|prevent senior|golden cross|cassi|geap|radiolog|ultrassom|ultrasson|ressonancia|tomografia|cirurg|internacao|protese|ortopedic/],
  ['educacao', /escola|colegio|faculdade|universidade|creche|pre-? ?escola|educacao infantil|ensino|mensalidade escolar|pos-? ?graduacao|\bmba\b|mestrado|doutorado|curso tecnico|senai|senac|\bunip\b|estacio|anhanguera|uninove|unopar|cruzeiro do sul|\bpuc\b|mackenzie|\bfgv\b|unicesumar|uninter|kroton|cogna|newton paiva/],
];
const CENTRO = { saude: 'medica', educacao: 'educacao' };
/** Classifica um lançamento de saída: { tipo, por: 'palavra'|'centro' }, { nao: motivo } ou null. */
export function classifica(t) {
  if (!t || !(t.amount < 0) || t.cat === TRANSF || t.cat === RECEITA) return null;
  const d = plain(t.desc);
  for (const [re, m] of NAO) if (re.test(d)) return { nao: m };
  for (const [tipo, re] of SIM) if (re.test(d) && (tipo === 'previdencia' || t.cat !== INVEST)) return { tipo, por: 'palavra' };
  if (CENTRO[t.cat]) return { tipo: CENTRO[t.cat], por: 'centro' };
  return null;
}
/** Candidatos do ano: os que a pessoa ainda não confirmou nem descartou, e o que ficou de fora por regra da Receita. */
export function candidatos(state, anoCal, confirmados = {}) {
  const a = String(anoCal), lista = [], fora = {};
  for (const t of state.tx || []) {
    if (!t.date?.startsWith(a)) continue;
    const c = classifica(t); if (!c) continue;
    if (c.nao) { if (!confirmados[t.id]) fora[c.nao] = (fora[c.nao] || 0) + 1; continue; }
    if (confirmados[t.id]) continue;
    lista.push({ id: t.id, date: t.date, desc: t.desc, valor: -t.amount, tipo: c.tipo, por: c.por });
  }
  lista.sort((x, y) => x.date.localeCompare(y.date) || x.desc.localeCompare(y.desc));
  return { lista, fora };
}
/** Confirmados do ano (o lançamento ainda existe e é do ano) com valor positivo. */
export function confirmadosDoAno(state, anoCal, confirmados = {}) {
  const a = String(anoCal), porId = new Map((state.tx || []).map(t => [t.id, t]));
  return Object.entries(confirmados).filter(([, v]) => TIPOS[v]).map(([id, tipo]) => ({ t: porId.get(id), tipo }))
    .filter(x => x.t && x.t.date?.startsWith(a) && x.t.amount < 0)
    .map(({ t, tipo }) => ({ id: t.id, date: t.date, desc: t.desc, valor: -t.amount, tipo })).sort((x, y) => x.date.localeCompare(y.date));
}
/** Busca livre entre as saídas do ano, para marcar algo que a Gaveta não achou. */
export function busca(state, anoCal, texto, max = 20) {
  const q = plain(texto); if (q.length < 2) return [];
  const a = String(anoCal);
  return (state.tx || []).filter(t => t.date?.startsWith(a) && t.amount < 0 && t.cat !== TRANSF && plain(t.desc).includes(q)).slice(0, max)
    .map(t => ({ id: t.id, date: t.date, desc: t.desc, valor: -t.amount }));
}
/**
 * Soma por tipo (lançamentos confirmados + o que a pessoa informou fora da Gaveta) e o valor que entra, com os limites:
 * educação até R$ 3.561,50 por pessoa (titular + dependentes); PGBL até 12% dos rendimentos tributáveis e só para quem
 * contribui ao INSS ou regime próprio; médicas e pensão judicial sem limite.
 */
export function somas(state, ano, st = state.irpf) {
  const R = regras(ano), r = O(st?.respostas), ex = O(r.extra), conf = confirmadosDoAno(state, R.anoCal, st?.confirmados);
  const pessoas = 1 + (r.dependentes || 0), trib = r.trib || 0;
  const out = {};
  for (const k of Object.keys(TIPOS)) {
    const nosLanc = conf.filter(x => x.tipo === k).reduce((s, x) => s + x.valor, 0), total = nosLanc + (ex[k] || 0);
    let limite = null, entra = total, obs = '';
    if (k === 'educacao') { limite = R.educacao * pessoas; entra = Math.min(total, limite); obs = `Limite de ${mil(R.educacao)} por pessoa (${pessoas === 1 ? 'só você' : `você e ${pessoas - 1} ${pessoas === 2 ? 'dependente' : 'dependentes'}`}). Cada pessoa tem o próprio limite: se uma passou e outra não, a conta real pode ser menor.`; }
    if (k === 'previdencia') {
      if (r.contribui === false) { limite = 0; entra = 0; obs = 'Só deduz quem também contribui para o INSS ou regime próprio.'; }
      else if (trib) { limite = Math.round(trib * R.pgbl); entra = Math.min(total, limite); obs = `Limite de 12% dos rendimentos tributáveis (${mil(limite)}). VGBL não deduz.`; }
      else { obs = 'Limite de 12% dos rendimentos tributáveis: informe o rendimento para a Gaveta calcular. VGBL não deduz.'; }
    }
    if (k === 'medica') obs = 'Sem limite. Tire o que o plano de saúde reembolsou. Precisa de recibo com o CPF ou CNPJ de quem recebeu.';
    if (k === 'pensao') obs = 'Sem limite, só a pensão fixada pela Justiça ou por escritura. Acordo de boca não deduz.';
    out[k] = { nosLanc, extra: ex[k] || 0, total, limite, entra, passou: limite != null && total > limite, obs, n: conf.filter(x => x.tipo === k).length };
  }
  return out;
}

/* ---------- 3. Simplificado ou completo ---------- */
/** Imposto pela tabela anual progressiva. Faixas: [teto, alíquota em centésimos de %, parcela a deduzir]. */
export function impostoTabela(base, R) {
  const b = Math.max(0, Math.round(base));
  const [, aliq, ded] = R.tabela.faixas.find(([teto]) => b <= teto);
  return Math.max(0, Math.round(b * aliq / 10000) - ded);
}
/** Redução anual da Lei 15.270/2025: imposto zero até R$ 60 mil de rendimentos tributáveis; some aos poucos até R$ 88,2 mil. */
export function reducaoAnual(trib, imposto, R) {
  const x = R.reducao; if (!x) return 0;
  const red = trib <= x.zeroAte ? x.max : trib <= x.ate ? Math.max(0, Math.round(x.a - x.b * trib)) : 0;
  return Math.min(imposto, red);
}
/**
 * Estimativa dos dois modelos. Entradas em centavos: trib (rendimentos tributáveis do ano, sem 13º), inss (contribuição
 * oficial), retido (IR retido na fonte), dependentes, deducoes { medica, educacao, previdencia, pensao } já com os limites.
 * resultado > 0: a pagar; < 0: a restituir.
 */
export function estimativa({ trib = 0, inss = 0, retido = 0, dependentes = 0, deducoes = {} }, ano) {
  const R = regras(ano); if (!(trib > 0)) return null;
  const calc = (descontos, itens) => {
    const base = Math.max(0, trib - descontos), bruto = impostoTabela(base, R), red = reducaoAnual(trib, bruto, R), imposto = bruto - red;
    return { itens, descontos, base, bruto, reducao: red, imposto, resultado: imposto - retido };
  };
  const desc = Math.min(Math.round(trib * R.simplificado.pct), R.simplificado.teto);
  const simples = calc(desc, [['Desconto simplificado (20%)', desc]]);
  const itens = [['Contribuição ao INSS', inss], ['Dependentes', dependentes * R.dependente], ...Object.keys(TIPOS).map(k => [TIPOS[k], deducoes[k] || 0])].filter(([, v]) => v > 0);
  const completo = calc(itens.reduce((s, [, v]) => s + v, 0), itens);
  const melhor = completo.imposto < simples.imposto ? 'completo' : 'simplificado';
  return { simples, completo, melhor, diferenca: Math.abs(completo.imposto - simples.imposto), retido, minimo: trib > R.minimo,
    aConfirmar: !R.tabela.confirmado || !R.simplificado.confirmado };
}

/* ---------- 4. Documentos ---------- */
export const DOCS = [
  { id: 'informe-trabalho', nome: 'Informe de rendimentos do empregador ou do INSS (aposentadoria)', quando: 'informes', dica: 'Traz o salário bruto, o INSS descontado, o IR retido e o 13º. Peça no RH ou baixe no Meu INSS.' },
  { id: 'informe-bancos', nome: 'Informe de rendimentos de cada banco e corretora', quando: 'informes', dica: 'Saldos em 31/12, rendimentos da poupança, CDB, LCI e LCA. Fica no app ou no site de cada um.' },
  { id: 'b3', nome: 'Informe da B3 (Área do Investidor)', quando: 'informes', dica: 'Ações, fundos imobiliários e proventos do ano. Confira com o que a Gaveta já tem pronto abaixo.' },
  { id: 'medicos', nome: 'Recibos e notas de despesas médicas', quando: '', dica: 'Com nome e CPF ou CNPJ de quem recebeu e o nome de quem foi atendido. O plano de saúde manda o próprio informe.' },
  { id: 'escola', nome: 'Comprovantes da escola ou faculdade', quando: '', dica: 'Com o CNPJ da escola e o nome do aluno.' },
  { id: 'previdencia', nome: 'Informe do plano de previdência (PGBL)', quando: 'informes', dica: 'A seguradora ou o banco envia junto com os outros informes.' },
  { id: 'pensao', nome: 'Decisão judicial ou escritura da pensão e os comprovantes', quando: '', dica: 'Só se você paga pensão alimentícia fixada pela Justiça ou por escritura.' },
  { id: 'bens', nome: 'Documentos de compra e venda de imóvel, carro ou outro bem no ano', quando: '', dica: 'Contrato, escritura ou recibo com data e valor.' },
  { id: 'dependentes', nome: 'CPF de cada dependente', quando: '', dica: 'Todo dependente precisa de CPF, mesmo bebê.' },
  { id: 'recibo', nome: 'Recibo da declaração do ano passado', quando: '', dica: 'Para conferir o que mudou. Com a conta gov.br prata ou ouro, dá para usar a declaração pré-preenchida.' },
];

/* ---------- O que a Gaveta já tem pronto ---------- */
const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }), real = c => BRL.format((c || 0) / 100).replace(/\u00a0/g, ' ');
/** Bens e direitos, ações, proventos, contas e dívidas em 31/12 do ano-calendário, a partir do que já está no app. */
export function pronto(state, anoCal) {
  const a = String(anoCal), out = { acoes: null, proventos: null, carteira: [], contas: [], bens: [], dividas: [] };
  try {
    if ((state.trades || []).length) {
      const dados = { trades: state.trades, events: state.events, ir: state.ir }, r = IR.apura(dados), ra = IR.resumoAno(r, a);
      const pos = IR.posicaoEm(dados, `${a}-12-31`), antes = new Map(IR.posicaoEm(dados, `${+a - 1}-12-31`).map(p => [p.ticker, p]));
      const vendidos = [...antes.values()].filter(p => !pos.some(q => q.ticker === p.ticker));
      out.acoes = { bens: pos.map(p => ({ ticker: p.ticker, txt: IR.discriminacao(p, state.ir?.cls), antes: antes.get(p.ticker)?.cost || 0, agora: p.cost })), vendidos: vendidos.map(p => ({ ticker: p.ticker, antes: p.cost })),
        lucroIsento: ra.lucroIsento, prej: ra.prej, irrfSobra: ra.irrfSobra, darf: ra.darf };
    }
  } catch { out.acoes = null; }
  const pa = porAtivoAno(state.dividends || [], a);
  if (pa.length) out.proventos = { isento: pa.reduce((s, x) => s + x.isento, 0), jcp: pa.reduce((s, x) => s + x.jcp, 0), amort: pa.reduce((s, x) => s + x.amort, 0), porAtivo: pa };
  out.carteira = (state.assets || []).filter(x => x.value > 0).map(x => ({ nome: x.name, inst: x.inst || '', cls: x.cls, valor: x.value, ref: x.refDate || '' }));
  try { out.contas = caixa(state, `${a}-12-31`).filter(c => c.valor !== null).map(c => ({ conta: c.conta, valor: c.valor, data: c.data })); } catch {}
  out.bens = (state.bens || []).map(b => ({ nome: b.name, kind: b.kind, valor: b.value }));
  out.dividas = (state.tools?.debts || []).filter(d => d.balance > 0 && !d.quitada).map(d => ({ nome: d.name, valor: d.balance }));
  return out;
}
/** Texto para copiar e conferir com os informes. Não é a declaração: é a lista do que levar. */
export function textoPronto(p, anoCal) {
  const a = +anoCal, L = [`Ajuda para a declaração de ${a + 1} (ano-calendário ${a}) – feita pela Gaveta. Confira tudo com os informes de rendimento.`, ''];
  if (p.acoes) {
    L.push('AÇÕES, FUNDOS IMOBILIÁRIOS E ETFs (Bens e Direitos, pelo custo):');
    for (const b of p.acoes.bens) L.push(`- ${b.txt} Em 31/12/${a - 1}: ${real(b.antes)}. Em 31/12/${a}: ${real(b.agora)}.`);
    for (const v of p.acoes.vendidos) L.push(`- ${v.ticker}: vendido durante ${a}. Em 31/12/${a - 1}: ${real(v.antes)}. Em 31/12/${a}: R$ 0,00.`);
    if (p.acoes.lucroIsento) L.push(`Lucro isento em vendas de ações até R$ 20 mil no mês: ${real(p.acoes.lucroIsento)}.`);
    L.push(`Prejuízo a compensar em 31/12/${a}: operações comuns ${real(p.acoes.prej.comum)}; day trade ${real(p.acoes.prej.day)}; fundos imobiliários ${real(p.acoes.prej.fii)}.`, '');
  }
  if (p.proventos) {
    L.push('PROVENTOS RECEBIDOS:', `- Dividendos e rendimentos de fundos imobiliários (isentos): ${real(p.proventos.isento)}.`, `- Juros sobre capital próprio (tributação exclusiva): ${real(p.proventos.jcp)}.`);
    if (p.proventos.amort) L.push(`- Amortizações (reduzem o custo, não são renda): ${real(p.proventos.amort)}.`);
    L.push('');
  }
  if (p.contas.length) { L.push(`SALDOS EM CONTA EM 31/12/${a} (pela Gaveta; vale o do informe do banco):`); for (const c of p.contas) L.push(`- ${c.conta}: ${real(c.valor)}.`); L.push(''); }
  if (p.carteira.length) { L.push('INVESTIMENTOS NA CARTEIRA (valor de mercado na Gaveta; na declaração vai o valor aplicado, do informe):'); for (const c of p.carteira) L.push(`- ${c.nome}${c.inst ? ` (${c.inst})` : ''}: ${real(c.valor)}.`); L.push(''); }
  if (p.bens.length) { L.push('OUTROS BENS (na declaração vai o valor de compra, não o de hoje):'); for (const b of p.bens) L.push(`- ${b.nome}.`); L.push(''); }
  const div = p.dividas.filter(d => d.valor > 500000);
  if (div.length) { L.push(`DÍVIDAS ACIMA DE R$ 5.000 EM 31/12/${a} (Dívidas e Ônus Reais):`); for (const d of div) L.push(`- ${d.nome}: ${real(d.valor)}.`); L.push(''); }
  L.push('A Gaveta não envia nada à Receita e não substitui um contador.');
  return L.join('\n');
}

/* ---------- Avisos do aparelho (tipo 'irpf') ---------- */
/**
 * Lembretes entre `de` e `ate`, no máximo um por dia: { tipo: 'irpf', data, titulo, texto, tela: 'irpf', tag }.
 * Informes (último dia útil de fevereiro); prazo de entrega só com data oficial ou informada pela pessoa
 * (abertura, 7 dias antes do fim e o último dia); sem data, um lembrete em março para conferir no site da Receita.
 * Nada para quem marcou que entregou ou que, pelas respostas, não precisa declarar. Os textos não têm valores.
 */
export function lembretes(state, de, ate, { discreto = false } = {}) {
  const st = O(O(state).irpf), out = [];
  const add = (data, prio, titulo, texto, tag) => { if (data >= de && data <= ate) out.push({ tipo: 'irpf', data, prio, titulo, texto, tela: 'irpf', tag: 'irpf-' + tag }); };
  const tit = discreto ? 'Lembrete da Gaveta' : 'Imposto de Renda';
  for (let ano = +de.slice(0, 4); ano <= +ate.slice(0, 4) + 1; ano++) {
    const meu = st.ano === ano, r = meu ? O(st.respostas) : {};
    if (r.entregue || (meu && obrigacao(r.obrig).status === 'nao')) continue;
    add(prazoInformes(ano), 2, tit, discreto ? 'Os documentos do ano devem chegar até hoje. Abra a Gaveta para ver a lista.' : `Os informes de rendimento do empregador, do banco e da corretora devem chegar até hoje. Guarde todos para a declaração de ${ano}.`, `informes-${ano}`);
    const pz = prazo(st, ano);
    if (pz.inicio && pz.fim) {
      add(pz.inicio, 1, tit, discreto ? 'Abriu um prazo que você acompanha. Abra a Gaveta.' : `Abriu o prazo da declaração do IR ${ano}. A Gaveta tem a lista do que levar.`, `abre-${ano}`);
      add(somaDias(pz.fim, -7), 1, tit, discreto ? 'Falta uma semana para um prazo que você acompanha.' : `Falta uma semana para acabar o prazo da declaração do IR ${ano}.`, `fim7-${ano}`);
      add(pz.fim, 0, tit, discreto ? 'Hoje acaba um prazo que você acompanha.' : `Hoje é o último dia para entregar a declaração do IR ${ano}. Depois disso há multa.`, `fim-${ano}`);
    } else add(`${ano}-03-02`, 3, tit, discreto ? 'Confira um prazo que você acompanha. Abra a Gaveta.' : `Confira no site da Receita quando abre e acaba o prazo da declaração do IR ${ano}, e informe na Gaveta.`, `prazo-${ano}`);
  }
  const porDia = new Map(); for (const x of out) (porDia.get(x.data) || porDia.set(x.data, []).get(x.data)).push(x);
  return [...porDia.values()].map(xs => { xs.sort((a, b) => a.prio - b.prio); const { prio, ...x } = xs[0]; return x; }).sort((a, b) => a.data.localeCompare(b.data));
}
