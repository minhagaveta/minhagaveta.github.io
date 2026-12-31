// "Meu aluguel" (inquilino ou locador): reajuste anual pelo índice do contrato, multa de saída proporcional, garantia e base do carnê-leão.
// Puro (sem DOM), testável no Node. Valores em CENTAVOS; datas 'AAAA-MM-DD'. Nada de CPF, endereço ou dados do outro lado.
// Fontes: Lei 8.245/1991 (arts. 4º, 6º, 18, 19, 37 e 38), Lei 10.192/2001 (art. 2º), Decreto 9.580/2018 (art. 42). Conferido em 31/12/2026.
import { ehData } from './datas-calc.js';
import { aniversarios, noAno, somaAnos, somaMesesData, somaDiasData, diasEntre, difMes, pct12, novoValor, podeReajustar, fmtPct, janela12 } from './contratos-calc.js';

export const MAX_CONTRATOS = 10, MAX_HIST = 30, MAX_MESES = 120, PRAZO_PADRAO = 30, MULTA_PADRAO = 3, MAX_ADM = 30;
export const PAPEIS = { pago: 'Eu pago aluguel', recebo: 'Eu recebo aluguel' };
/** Índices: série mensal do Banco Central (SGS). IVAR (FGV IBRE) não tem série no Banco Central: o percentual é digitado. */
export const INDICES = {
  igpm: { nome: 'IGP-M', serie: 189, fonte: 'IGP-M da FGV, série 189 do Banco Central' },
  ipca: { nome: 'IPCA', serie: 433, fonte: 'IPCA do IBGE, série 433 do Banco Central' },
  igpdi: { nome: 'IGP-DI', serie: 190, fonte: 'IGP-DI da FGV, série 190 do Banco Central' },
  ivar: { nome: 'IVAR', serie: 0, fonte: 'IVAR da FGV IBRE, digitado por você (veja o de 12 meses no site do FGV IBRE)' },
  outro: { nome: 'Outro ou combinado', serie: 0, fonte: 'percentual digitado por você' },
};
export const GARANTIAS = { caucao: 'Caução em dinheiro', fiador: 'Fiador', seguro: 'Seguro-fiança', titulo: 'Título de capitalização' };
export const FONTES = {
  lei8245: { nome: 'Lei 8.245/1991 (Lei do Inquilinato)', link: 'https://www.planalto.gov.br/ccivil_03/leis/l8245.htm' },
  lei10192: { nome: 'Lei 10.192/2001, art. 2º', link: 'https://www.planalto.gov.br/ccivil_03/leis/leis_2001/l10192.htm' },
  rir: { nome: 'Decreto 9.580/2018 (Regulamento do Imposto de Renda), art. 42', link: 'https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/decreto/d9580.htm' },
  data: '2026-12-31',
};

/* ---------- Estado ---------- */
const O = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const L = v => Array.isArray(v) ? v.filter(x => x && typeof x === 'object' && !Array.isArray(x)) : [];
const V = v => Number.isSafeInteger(v) && v >= 0 && v < 1e11 ? v : 0;
const D = v => ehData(v) && v >= '1990-01-01' && v <= '2099-12-31' ? v : '';
const S = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n) : '';
const ID = v => typeof v === 'string' && /^[A-Za-z0-9_-]{1,60}$/.test(v) ? v : '';
const N = (v, a, b) => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b ? v : null;
/** Informação para desfazer a mudança no lançamento automático (vem de reajustaRegra). */
function regraInfo(x) {
  const r = O(x); if (!ID(r.id) || !['valor', 'regra'].includes(r.modo)) return null;
  const a = O(r.antes);
  return r.modo === 'valor' ? { modo: 'valor', id: r.id, amount: Number.isSafeInteger(r.amount) ? r.amount : 0, desde: D(r.desde) }
    : { modo: 'regra', id: r.id, nova: ID(r.nova), desde: D(r.desde), antes: { endKind: ['data', 'vezes'].includes(a.endKind) ? a.endKind : '', end: D(a.end), times: Number.isInteger(a.times) && a.times >= 0 ? a.times : 0 } };
}
export function contratoVazio(papel = 'pago') { return { id: '', papel, nome: '', valor: 0, inicio: '', meses: PRAZO_PADRAO, indice: 'igpm', negativo: 'manter', multa: MULTA_PADRAO, diaPag: 10, base: '', garantias: [], caucao: 0, caucaoData: '', recurId: '', pagador: 'pf', iptu: 0, condominio: 0, admPct: 0, pctDigitado: null, pctAniv: '', estimativa: null, historico: [] }; }
/** Um contrato validado, ou null (sem valor ou sem início). */
export function normalizaContrato(x) {
  x = O(x); const c = contratoVazio(PAPEIS[x.papel] ? x.papel : 'pago');
  c.id = ID(x.id); c.nome = S(x.nome, 30); c.valor = V(x.valor); c.inicio = D(x.inicio);
  if (!c.id || !(c.valor > 0) || !c.inicio) return null;
  c.meses = Number.isInteger(x.meses) && x.meses >= 1 && x.meses <= MAX_MESES ? x.meses : PRAZO_PADRAO;
  c.indice = INDICES[x.indice] ? x.indice : 'igpm';
  c.negativo = x.negativo === 'aplicar' ? 'aplicar' : 'manter';
  c.multa = N(x.multa, 0, 12) ?? MULTA_PADRAO;
  c.diaPag = Number.isInteger(x.diaPag) && x.diaPag >= 1 && x.diaPag <= 31 ? x.diaPag : +c.inicio.slice(8, 10);
  c.base = D(x.base) && x.base >= c.inicio ? x.base : c.inicio;
  c.garantias = [...new Set((Array.isArray(x.garantias) ? x.garantias : []).filter(g => GARANTIAS[g]))];
  c.caucao = c.garantias.includes('caucao') ? V(x.caucao) : 0; c.caucaoData = c.caucao ? D(x.caucaoData) : '';
  c.recurId = S(x.recurId, 60);
  c.pagador = x.pagador === 'pj' ? 'pj' : 'pf'; c.iptu = V(x.iptu); c.condominio = V(x.condominio); c.admPct = N(x.admPct, 0, MAX_ADM) ?? 0;
  c.pctDigitado = N(x.pctDigitado, -50, 50); c.pctAniv = c.pctDigitado == null ? '' : D(x.pctAniv); if (!c.pctAniv) c.pctDigitado = null;
  const e = O(x.estimativa), ep = N(e.pct, -50, 50);
  c.estimativa = D(e.aniv) && ep != null ? { aniv: e.aniv, pct: ep, exato: e.exato === true, de: S(e.de, 7), ate: S(e.ate, 7), em: D(e.em) } : null;
  c.historico = L(x.historico).map(h => ({ id: ID(h.id), aniv: D(h.aniv), data: D(h.data), de: V(h.de), para: V(h.para), baseAntes: D(h.baseAntes), indice: INDICES[h.indice] ? h.indice : c.indice,
    pct: N(h.pct, -50, 50) ?? 0, fonte: S(h.fonte, 120), regra: regraInfo(h.regra), conta: S(h.conta, 60) }))
    .filter(h => h.id && h.aniv && h.data && h.de > 0 && h.para > 0).sort((a, b) => a.aniv.localeCompare(b.aniv)).slice(-MAX_HIST);
  return c;
}
/** Lista de contratos: até 10, ids únicos. */
export function normalizaLista(lista) { const ids = new Set(); return L(lista).map(normalizaContrato).filter(c => c && !ids.has(c.id) && ids.add(c.id)).slice(0, MAX_CONTRATOS); }
export function novoContrato(x) { return normalizaContrato({ ...x, id: x.id || crypto.randomUUID() }); }

/* ---------- Prazo e reajuste ---------- */
export function fimContrato(c) { return somaMesesData(c.inicio, c.meses); }
export function nomeDe(c) { return c.nome || (c.papel === 'recebo' ? 'Aluguel que recebo' : 'Meu aluguel'); }
/**
 * Onde o contrato está hoje: { ultimo, proximo, pendente, fim, venceu, alvo }.
 * pendente: aniversário que já chegou e ainda não foi aplicado (depois da data base). alvo: o aniversário a mostrar (o pendente ou o próximo).
 */
export function situacao(c, hoje) {
  const A = aniversarios(c.inicio, hoje), fim = fimContrato(c);
  const pendente = A.ultimo && A.ultimo > c.base && podeReajustar(c.base, A.ultimo) ? A.ultimo : '';
  let proximo = A.proximo;
  if (proximo && !podeReajustar(c.base, proximo)) proximo = noAno(c.inicio, +proximo.slice(0, 4) + 1); // a base é recente demais
  return { ...A, proximo, pendente, fim, venceu: hoje >= fim, alvo: pendente || proximo };
}
/** Janela de busca do índice para o aniversário `aniv`: os 12 meses do contrato, ou os 12 mais recentes já divulgados (para a prévia). */
export function janelaBusca(aniv, hoje) { const J = janela12(aniv), ini = [J.de, somaMesesData(hoje, -14).slice(0, 7)].sort()[0]; return { de: ini + '-01', ate: J.ate + '-28' }; }
/**
 * Percentual do reajuste do aniversário `aniv`: o digitado, se for para esse aniversário; senão, os 12 meses do índice em `lista`.
 * Antes do aniversário (`previa`), aceita os 12 últimos divulgados como prévia. Devolve { pct, exato, de, ate, fonte, digitado } ou null.
 */
export function percentual(c, aniv, lista, { previa = false } = {}) {
  if (c.pctDigitado != null && c.pctAniv === aniv) return { pct: c.pctDigitado, exato: true, de: '', ate: '', fonte: INDICES[c.indice].serie ? 'percentual digitado por você' : INDICES[c.indice].fonte, digitado: true };
  if (!INDICES[c.indice].serie || !lista) return null;
  const r = pct12(lista, aniv, { previa }); return r && { ...r, fonte: INDICES[c.indice].fonte, digitado: false };
}
/** Valor depois do reajuste, com a regra do índice negativo do contrato. */
export function valorReajustado(c, pct) { return novoValor(c.valor, pct, c.negativo); }
/**
 * Guarda o reajuste no contrato (o valor passa a ser o novo e a data base vira o aniversário). Bloqueia se ainda não fez 1 ano do último.
 * x: { aniv, data, pct, fonte, regra, conta }. Devolve o registro do histórico.
 */
export function aplicar(c, x) {
  if (!podeReajustar(c.base, x.aniv)) throw new Error(`O último reajuste foi em ${br(c.base)}. Reajuste com menos de 1 ano não vale (Lei 10.192/2001, art. 2º).`);
  if (!Number.isFinite(x.pct) || x.pct <= -50 || x.pct >= 50) throw new Error('Informe o percentual, como 4,5.');
  const para = valorReajustado(c, x.pct);
  const item = { id: crypto.randomUUID(), aniv: x.aniv, data: x.data || x.aniv, de: c.valor, para, baseAntes: c.base, indice: c.indice, pct: Math.round(x.pct * 1e4) / 1e4, fonte: S(x.fonte, 120), regra: x.regra || null, conta: x.conta || '' };
  c.historico = [...c.historico, item].slice(-MAX_HIST); c.valor = para; c.base = x.aniv; c.pctDigitado = null; c.pctAniv = ''; c.estimativa = null;
  return item;
}
/** Desfaz o último reajuste guardado: volta o valor e a data base. Devolve o registro tirado (com a regra e a conta, para desfazer lá também). */
export function desfazUltimo(c) {
  const h = c.historico.at(-1); if (!h) return null;
  c.historico = c.historico.slice(0, -1); c.valor = h.de; c.base = h.baseAntes || c.inicio; return h;
}
const br = d => d ? d.split('-').reverse().join('/') : '';
const mesBr = ym => { const M = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']; return `${M[+ym.slice(5, 7) - 1]}/${ym.slice(0, 4)}`; };
const real = c => 'R$ ' + (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Texto para a pessoa copiar e mandar ao locador ou ao inquilino (a Gaveta não envia nada). */
export function textoReajuste(c, r, aniv) {
  const novo = valorReajustado(c, r.pct), ind = INDICES[c.indice].nome;
  const periodo = r.de && r.ate ? ` De ${mesBr(r.de)} a ${mesBr(r.ate)}, o ${ind} somou ${fmtPct(r.pct)} (${r.fonte}).` : ` O percentual usado é ${fmtPct(r.pct)} (${r.fonte}).`;
  const neg = r.pct < 0 ? (c.negativo === 'aplicar' ? ' Como o índice ficou negativo, o valor diminui, como combinado no contrato.' : ' Como o índice ficou negativo, o valor fica como está, como combinado no contrato.') : '';
  return `Reajuste do aluguel em ${br(aniv)}. O contrato usa o ${ind} a cada 12 meses.${periodo}${neg} O valor passa de ${real(c.valor)} para ${real(novo)}. É uma estimativa feita na Gaveta; confira no contrato.`;
}

/* ---------- Saída antes do fim ---------- */
/**
 * Multa de quem devolve o imóvel (art. 4º da Lei 8.245, com a Lei 12.744/2012): a multa do contrato, proporcional ao tempo que falta.
 * op: { transferencia (transferido pelo empregador), avisoDias (aviso por escrito, em dias) }.
 * Devolve { multa, porMeses, diasFaltam, diasTotal, mesesFaltam, situacao } com situacao: 'prazo' | 'semNumero' | 'dispensa' | 'indeterminado' | 'antes'.
 */
export function multaSaida(c, saida, { transferencia = false, avisoDias = 0 } = {}) {
  const fim = fimContrato(c), aviso = Number.isFinite(avisoDias) ? avisoDias : 0;
  if (!ehData(saida) || saida < c.inicio) return { multa: 0, situacao: 'antes', fim };
  if (saida >= fim) return { multa: 0, situacao: 'indeterminado', fim, semAviso: aviso >= 30 ? 0 : c.valor };
  if (transferencia && aviso >= 30) return { multa: 0, situacao: 'dispensa', fim };
  const diasTotal = diasEntre(c.inicio, fim), diasFaltam = diasEntre(saida, fim);
  const cumpridos = difMes(c.inicio.slice(0, 7), saida.slice(0, 7)) - (+saida.slice(8, 10) < +c.inicio.slice(8, 10) ? 1 : 0), mesesFaltam = Math.max(0, c.meses - cumpridos);
  if (!(c.multa > 0)) return { multa: 0, situacao: 'semNumero', fim, diasFaltam, diasTotal, mesesFaltam };
  const cheia = Math.round(c.multa * c.valor);
  return { multa: Math.round(cheia * diasFaltam / diasTotal), porMeses: Math.round(cheia * mesesFaltam / c.meses), cheia, diasFaltam, diasTotal, mesesFaltam, situacao: 'prazo', fim };
}

/* ---------- Garantia ---------- */
/**
 * Avisos da garantia (arts. 37 e 38): uma só modalidade por contrato; caução de no máximo 3 aluguéis, depositada na poupança.
 * `poupanca`: % ao ano (taxaAtual('poupanca')). Devolve { avisos, maximo, acima, devolucao (estimativa sem TR) }.
 */
export function garantia(c, hoje, poupanca = 0) {
  const avisos = [], maximo = 3 * c.valor;
  if (c.garantias.length > 1) avisos.push('A lei permite só uma garantia por contrato (art. 37, parágrafo único). Confira no contrato qual vale.');
  const acima = c.garantias.includes('caucao') && c.caucao > maximo;
  if (acima) avisos.push(`A caução em dinheiro passa de 3 aluguéis (${real(maximo)}), o limite do art. 38. Confira no contrato.`);
  let devolucao = 0;
  if (c.caucao > 0 && c.caucaoData && hoje >= c.caucaoData) { const m = Math.max(0, difMes(c.caucaoData.slice(0, 7), hoje.slice(0, 7))); devolucao = Math.round(c.caucao * (1 + Math.max(0, poupanca) / 100) ** (m / 12)); }
  return { avisos, maximo, acima, devolucao };
}

/* ---------- Locador: carnê-leão ---------- */
/**
 * Base do carnê-leão do mês (Decreto 9.580/2018, art. 42): aluguel menos IPTU e condomínio pagos pelo locador e a taxa de administração.
 * Só para quem recebe de pessoa física: de empresa (pessoa jurídica) o imposto é retido na fonte e devolve null. A tabela e o DARF ficam com o carnê-leão.
 */
export function baseCarneLeao(c) {
  if (c.papel !== 'recebo' || c.pagador === 'pj') return null;
  const adm = Math.round(c.valor * c.admPct / 100);
  return { bruto: c.valor, iptu: c.iptu, condominio: c.condominio, adm, base: Math.max(0, c.valor - c.iptu - c.condominio - adm) };
}

/* ---------- Lembretes ---------- */
/** 30 e 7 dias antes do aniversário e no dia (tipo 'reajuste'); 90 dias antes do fim do prazo (tipo 'aluguel'). */
export function lembretes(lista, de, ate, { discreto = false, hoje = de } = {}) {
  const out = [];
  for (const c of lista || []) {
    if (!c?.inicio || !c.id) continue;
    const add = (data, tipo, titulo, texto, tag) => { if (data >= de && data <= ate) out.push({ tipo, data, titulo, texto, tela: 'contratos', tag: `aluguel-${c.id}-${tag}` }); };
    const nome = INDICES[c.indice]?.nome || 'índice';
    for (let y = +de.slice(0, 4); y <= +ate.slice(0, 4) + 1; y++) {
      const a = noAno(c.inicio, y); if (a <= c.base || !podeReajustar(c.base, a)) continue;
      const est = !discreto && c.estimativa?.aniv === a ? ` cerca de ${fmtPct(c.estimativa.pct, true)} (${nome})` : '';
      for (const d of [30, 7]) add(somaDiasData(a, -d), 'reajuste', 'Reajuste do aluguel', discreto ? `Um reajuste de contrato chega em ${br(a).slice(0, 5)}. Abra a Gaveta para conferir.` : `Reajuste do aluguel em ${br(a).slice(0, 5)}:${est || ` confira o ${nome} de 12 meses`}.`, `${a}-d${d}`);
      add(a, 'reajuste', 'Reajuste do aluguel', discreto ? 'Um reajuste de contrato chegou. Abra a Gaveta para conferir.' : 'Chegou o aniversário do contrato: aplique o reajuste do aluguel na Gaveta.', `${a}-d0`);
    }
    const fim = fimContrato(c);
    if (fim > hoje) add(somaDiasData(fim, -90), 'aluguel', 'Contrato de aluguel', discreto ? 'Um contrato seu vence em 90 dias. Abra a Gaveta para conferir.' : `O contrato vence em ${br(fim)}: hora de renovar, negociar ou avisar a saída.`, `fim-${fim}`);
  }
  return out;
}
export { somaAnos };
