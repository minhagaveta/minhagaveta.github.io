// Cálculos da Fila de desejos (r02): o desejo com preço, quanto custa em horas de trabalho, a espera de 24 h a 30 dias,
// o "Ainda quer?" (vira cofrinho em goals.list ou entra no que ficou com você), histórico de preço manual e o filtro da Black Friday.
// Puro (sem DOM), testável no Node. Valores em centavos; datas 'AAAA-MM-DD' locais.
// Não importa state.js, finance.js nem plano.js (extras-estado importa este arquivo e viraria um ciclo): a renda das receitas chega por parâmetro.
import { ehData, somaDias, diaSemana, iso } from './datas-calc.js';
import { divisorJornada, salarioLiquido } from './clt-calc.js';
import { normaliza as normalizaMetas, MAX_METAS, statusMeta, hojeLocal, dias } from './metas-calc.js';
import { regrasSalario } from './previsto-calc.js';

export { hojeLocal, dias };
export const MAX_DESEJOS = 150, MAX_PRECOS = 40, ESPERAS = [1, 3, 7, 14, 30];
export const STATUS = ['esperando', 'juntando', 'desistiu', 'comprado'];
export const NOME_ESPERA = { 1: '24 horas', 3: '3 dias', 7: '7 dias', 14: '14 dias', 30: '30 dias' };
/** Regras e fontes da fila (consultadas em 31/12/2026). Trocar aqui se mudarem. */
export const REGRAS = {
  horasSemanaPadrao: null, // null = jornada legal do dia (divisorJornada de clt-calc ÷ 5: 44 h, 42 h em 2027, 40 h a partir de 16/12/2027)
  limiteDia: 8, // até 8 h de trabalho: esperar 24 h; até 1 semana de trabalho: 7 dias; acima: 30 dias
  espera: { fonte: 'Regra 30/30 (The Minimalists) e o app "Wait Before You Buy" (24 h a 30 dias)', link: 'https://www.theminimalists.com/3030rule/md/', data: '2026-12-31' },
  blackFriday: { regra: 'sexta-feira seguinte à 4ª quinta-feira de novembro', fonte: 'Gazeta do Povo (27/11/2026) e calendário (26/11/2027)', avisoAntes: 45, refDe: 60, refAte: 8, data: '2026-12-31',
    dica: 'O Procon-SP recomenda anotar os preços nas semanas anteriores: 69,85% de quem compra na data já se sentiu enganado (relatório Black Friday 2026).' },
  arrependimento: { texto: 'Comprou pela internet ou por telefone? Pelo Código de Defesa do Consumidor (art. 49) e o Decreto 7.962/2013, em geral dá para desistir em até 7 dias a partir do recebimento, com devolução do valor pago.', data: '2026-12-31' },
};

/* ---------- Validação ---------- */
const O = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const L = v => Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : [];
const S = (v, n = 60) => typeof v === 'string' ? v.trim().slice(0, n) : '';
const D = v => ehData(v) ? v : '';
const P = v => Number.isSafeInteger(v) && v > 0 && v < 1e11 ? v : 0;
const N = (v, a, b, pad) => Number.isFinite(v) && v >= a && v <= b ? Math.round(v) : pad;
const ID = v => typeof v === 'string' && /^[\w-]{1,60}$/.test(v) ? v : '';
const novoId = () => crypto.randomUUID();
/** Link só com https e sem espaço; qualquer outro vira vazio. */
export const linkOk = v => { const s = S(v, 300); if (!/^https:\/\/[^\s/?#]+\.[^\s]+$/i.test(s)) return ''; try { return new URL(s).protocol === 'https:' ? s : ''; } catch { return ''; } };
export const cfgVazio = () => ({ horasSemana: 0, deslocamento: 0, rendaManual: 0, aviso: true });
export const desejosVazio = () => ({ list: [], cfg: cfgVazio() });

function precos(v) {
  const vistos = new Set();
  return L(v).map(p => ({ id: ID(p.id) || novoId(), date: D(p.date), value: P(p.value), loja: S(p.loja, 40) }))
    .filter(p => p.date && p.value && !vistos.has(p.id) && vistos.add(p.id)).sort((a, b) => a.date.localeCompare(b.date)).slice(-MAX_PRECOS);
}
function desejo(x) {
  const created = D(x.created), price = P(x.price), name = S(x.name, 60); if (!created || !price || !name) return null;
  const wait = ESPERAS.includes(x.wait) ? x.wait : 7, until = D(x.until) && x.until >= created ? x.until : somaDias(created, wait);
  return { id: ID(x.id) || novoId(), name, price, loja: S(x.loja, 40), link: linkOk(x.link), created, wait, until,
    status: STATUS.includes(x.status) ? x.status : 'esperando', decided: D(x.decided), goalId: ID(x.goalId), bf: x.bf === true, alvo: P(x.alvo), precos: precos(x.precos) };
}
/** Valida a chave `desejos`. `decidir` é calculado (até `until`), nunca gravado. */
export function normalizaDesejos(o) {
  const d = O(O(o).desejos), c = O(d.cfg), vistos = new Set();
  const list = L(d.list).map(desejo).filter(x => x && !vistos.has(x.id) && vistos.add(x.id)).slice(0, MAX_DESEJOS);
  return { list, cfg: { horasSemana: N(c.horasSemana, 1, 80, 0), deslocamento: N(c.deslocamento, 0, 300, 0), rendaManual: Number.isSafeInteger(c.rendaManual) && c.rendaManual > 0 && c.rendaManual < 1e11 ? c.rendaManual : 0, aviso: c.aviso !== false } };
}

/* ---------- Horas de trabalho ---------- */
/** Horas por semana usadas: as informadas ou a jornada legal do dia (divisor da CLT ÷ 5). */
export const horasSemana = (cfg = {}, data = hojeLocal()) => cfg.horasSemana > 0 ? cfg.horasSemana : divisorJornada(data) / 5;
/** Horas de trabalho por mês: (horas por semana + deslocamento × 5 ÷ 60) × 52 ÷ 12. São horas reais (sem o descanso remunerado). */
export const horasMes = (cfg = {}, data = hojeLocal()) => (horasSemana(cfg, data) + (cfg.deslocamento || 0) * 5 / 60) * 52 / 12;
/**
 * Renda líquida do mês para a conta: a informada aqui, o salário dos lançamentos automáticos (salário + adiantamento),
 * as receitas (passadas pela tela, de plano.rendaBase) ou o salário líquido da calculadora CLT. null sem nada.
 */
export function rendaMensal(state, { hoje = hojeLocal(), receitas = 0 } = {}) {
  const s = O(state), c = O(O(s.desejos).cfg);
  if (c.rendaManual > 0) return { valor: c.rendaManual, origem: 'informada' };
  let auto = 0; try { auto = regrasSalario(s, hoje).reduce((a, r) => a + (r.amount > 0 ? r.amount : 0), 0); } catch {}
  if (auto > 0) return { valor: auto, origem: 'automaticos' };
  if (receitas > 0) return { valor: receitas, origem: 'receitas' };
  const clt = O(s.clt); if (clt.salario > 0) { try { const l = salarioLiquido({ bruto: clt.salario, dependentes: clt.dependentes || 0, pensao: clt.pensao || 0, outros: clt.outros || 0, data: hoje }).liquido; if (l > 0) return { valor: l, origem: 'clt' }; } catch {} }
  return null;
}
export const ORIGEM_RENDA = { informada: 'a renda que você informou aqui', automaticos: 'o salário dos lançamentos automáticos', receitas: 'as suas receitas do mês', clt: 'o salário líquido da calculadora da carteira' };
/** Quanto de trabalho custa um preço. null sem renda. horas com 1 casa; dias (de 8 h) só acima de 8 h. */
export function horasDeTrabalho(preco, renda, cfg = {}, data = hojeLocal()) {
  const r = typeof renda === 'object' && renda ? renda.valor : renda; if (!(r > 0) || !(preco > 0)) return null;
  const hm = horasMes(cfg, data), valorHora = r / hm, horas = Math.round(preco / valorHora * 10) / 10;
  return { horas, dias: horas > REGRAS.limiteDia ? Math.round(horas / 8 * 10) / 10 : 0, valorHora: Math.round(valorHora), horasMes: Math.round(hm * 10) / 10 };
}
/** Espera sugerida pelo tamanho do preço: até 8 h de trabalho, 24 h (1 dia); até 1 semana de trabalho, 7 dias; acima, 30 dias. Sem renda, 7 dias. */
export function sugereEspera(horas, cfg = {}, data = hojeLocal()) {
  if (horas == null) return 7;
  const h = typeof horas === 'object' ? horas.horas : horas;
  return h <= REGRAS.limiteDia ? 1 : h <= horasSemana(cfg, data) ? 7 : 30;
}

/* ---------- Preço e histórico ---------- */
/** Preço que vale agora: o último anotado ou o do cadastro. */
export const precoAtual = d => d.precos?.length ? d.precos.at(-1).value : d.price;
/** Último, menor e maior preço anotados, variação desde o primeiro (%) e se bateu o preço-alvo. */
export function historico(d) {
  const ps = d.precos || []; if (!ps.length) return { n: 0, ultimo: d.price, menor: d.price, maior: d.price, variacao: null, bateuAlvo: d.alvo > 0 && d.price <= d.alvo };
  const vs = ps.map(p => p.value), prim = ps[0], ult = ps.at(-1);
  return { n: ps.length, ultimo: ult.value, data: ult.date, loja: ult.loja, menor: Math.min(...vs), maior: Math.max(...vs), primeiro: prim.value, desde: prim.date,
    variacao: ps.length > 1 ? Math.round((ult.value - prim.value) / prim.value * 1000) / 10 : null, bateuAlvo: d.alvo > 0 && ult.value <= d.alvo };
}
/** Anota o preço visto hoje (um por dia e loja: o novo substitui o do mesmo dia e loja). */
export function anotaPreco(d, { date, value, loja = '' }) {
  if (!ehData(date)) throw new Error('Informe a data.'); if (!P(value)) throw new Error('Informe o preço visto.');
  const l = S(loja, 40), i = d.precos.findIndex(p => p.date === date && p.loja.toLowerCase() === l.toLowerCase());
  const p = { id: novoId(), date, value, loja: l };
  if (i >= 0) d.precos.splice(i, 1, p); else d.precos.push(p);
  d.precos.sort((a, b) => a.date.localeCompare(b.date)); if (d.precos.length > MAX_PRECOS) d.precos.splice(0, d.precos.length - MAX_PRECOS);
  return p;
}

/* ---------- Black Friday ---------- */
/** Sexta-feira seguinte à 4ª quinta-feira de novembro: 27/11/2026, 26/11/2027. */
export function blackFriday(ano) { const w = diaSemana(iso(ano, 11, 1)), quinta = 1 + (4 - w + 7) % 7; return iso(ano, 11, quinta + 22); }
/** Black Friday que está por vir (ou a de hoje). */
export const proximaBlackFriday = (hj = hojeLocal()) => { const a = +hj.slice(0, 4), d = blackFriday(a); return hj <= somaDias(d, 3) ? d : blackFriday(a + 1); };
const mediana = a => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return Math.round(s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2); };
/**
 * Análise da Black Friday de `ano` com os preços anotados. ref = mediana entre 60 e 8 dias antes; semana = último preço da data −7 até +3 (Cyber Monday);
 * desconto real = (ref − semana) ÷ ref. Alerta "metade do dobro": preço da semana ≥ menor preço anotado nos 60 dias antes, ou mediana dos 7 dias antes 5% acima da ref.
 */
export function analiseBF(d, ano) {
  const data = blackFriday(ano), R = REGRAS.blackFriday, ps = d.precos || [];
  const em = (a, b) => ps.filter(p => p.date >= somaDias(data, a) && p.date <= somaDias(data, b));
  const refs = em(-R.refDe, -R.refAte).map(p => p.value), ref = mediana(refs), sem = em(-7, 3).at(-1)?.value || 0, antes7 = mediana(em(-7, -1).map(p => p.value));
  const menor60 = em(-R.refDe, -1).length ? Math.min(...em(-R.refDe, -1).map(p => p.value)) : 0;
  const desconto = ref && sem ? Math.round((ref - sem) / ref * 1000) / 10 : null;
  const alerta = !!(ref && ((sem && menor60 && sem >= menor60) || (antes7 && antes7 > ref * 1.05)));
  return { data, ref, nRef: refs.length, semana: sem, desconto, alerta, avisoEm: somaDias(data, -R.avisoAntes) };
}

/* ---------- Situação de cada desejo ---------- */
const metaDe = (state, d) => d.goalId ? (O(state).goals?.list || []).find(m => m.id === d.goalId) || null : null;
/**
 * Situação calculada: 'esperando' (com faltam e pct da espera), 'decidir' (a espera acabou, ou a meta do cofrinho foi apagada),
 * 'juntando' (com o status da meta), 'pronto' (cofrinho completo: pode comprar à vista), 'desistiu' ou 'comprado'.
 */
export function situacao(state, d, hj = hojeLocal()) {
  if (d.status === 'desistiu' || d.status === 'comprado') return { st: d.status };
  if (d.status === 'juntando') {
    const m = metaDe(state, d); if (!m) return { st: 'decidir', metaApagada: true };
    const sm = statusMeta(m, hj); return { st: sm.concluida ? 'pronto' : 'juntando', meta: m, ...sm };
  }
  const total = Math.max(1, dias(d.created, d.until)), passou = Math.max(0, dias(d.created, hj)), faltam = dias(hj, d.until);
  if (faltam <= 0) return { st: 'decidir', desde: d.until };
  return { st: 'esperando', faltam, pct: Math.min(100, passou / total * 100) };
}
/** Novo desejo (sem gravar): valida e calcula a espera. */
export function novoDesejo({ name, price, loja = '', link = '', wait, bf = false, alvo = 0 }, hj = hojeLocal()) {
  const x = desejo({ id: novoId(), name, price, loja, link, created: hj, wait, until: '', status: 'esperando', bf, alvo, precos: [] });
  if (!x) throw new Error(!S(name, 60) ? 'Diga o que você quer comprar.' : 'Informe o preço.');
  if (link && !x.link) throw new Error('O link precisa começar com https://');
  return x;
}
/** Troca a espera de um desejo ainda esperando (conta de novo a partir do cadastro). */
export function trocaEspera(d, wait) { if (!ESPERAS.includes(wait)) throw new Error('Escolha 24 h, 3, 7, 14 ou 30 dias.'); d.wait = wait; d.until = somaDias(d.created, wait); }

/**
 * "Ainda quer?". escolha: 'nao' (fica com você), 'juntar' (cria o cofrinho em goals.list), 'tenho' (já tem o dinheiro: comprado).
 * Devolve o que precisa para desfazer: { antes, metaId }.
 */
export function decide(state, d, escolha, hj = hojeLocal()) {
  const antes = { status: d.status, decided: d.decided, goalId: d.goalId };
  if (escolha === 'nao') Object.assign(d, { status: 'desistiu', decided: hj });
  else if (escolha === 'tenho' || escolha === 'comprei') Object.assign(d, { status: 'comprado', decided: hj });
  else if (escolha === 'juntar') {
    const g = state.goals; if (!g || !Array.isArray(g.list)) throw new Error('Não deu para criar o cofrinho.');
    const existe = metaDe(state, d); if (existe) { Object.assign(d, { status: 'juntando', decided: hj }); return { antes, metaId: '' }; }
    if (g.list.length >= MAX_METAS) throw new Error(`Você já tem ${MAX_METAS} cofrinhos, o máximo. Conclua ou apague um em Reserva e caixinhas para criar este.`);
    const m = normalizaMetas({ goals: { list: [{ id: novoId(), name: d.name, target: precoAtual(d), due: '', created: hj, deposits: [] }] } }).goals.list[0];
    g.list.push(m); Object.assign(d, { status: 'juntando', decided: hj, goalId: m.id });
    return { antes, metaId: m.id };
  } else throw new Error('Escolha inválida.');
  return { antes, metaId: '' };
}
/** Desfaz uma decisão: volta os campos e tira o cofrinho criado nela (se ainda estiver sem depósitos). */
export function desfaz(state, d, { antes, metaId }) {
  Object.assign(d, antes);
  if (metaId) { const l = state.goals?.list || [], i = l.findIndex(m => m.id === metaId); if (i >= 0 && !l[i].deposits.length) l.splice(i, 1); }
}

/** Dinheiro que ficou com você: soma do preço dos desejos que você desistiu no ano. */
export const ficouComVoce = (list, ano) => (list || []).filter(d => d.status === 'desistiu' && d.decided.startsWith(String(ano))).reduce((s, d) => s + precoAtual(d), 0);

/** Lista para a tela, com a situação. filtro: 'ativos' | 'bf' | 'decididos'. Ordem: decidir, pronto, esperando (por data), juntando, depois os decididos. */
export function lista(state, { filtro = 'ativos', hoje: hj = hojeLocal() } = {}) {
  const ordem = { decidir: 0, pronto: 1, esperando: 2, juntando: 3, comprado: 4, desistiu: 5 };
  return (O(state).desejos?.list || []).map(d => ({ d, s: situacao(state, d, hj) }))
    .filter(x => filtro === 'bf' ? x.d.bf && !['desistiu', 'comprado'].includes(x.s.st) : filtro === 'decididos' ? ['desistiu', 'comprado'].includes(x.s.st) : !['desistiu', 'comprado'].includes(x.s.st))
    .sort((a, b) => ordem[a.s.st] - ordem[b.s.st] || (a.d.until || '').localeCompare(b.d.until || '') || (b.d.decided || '').localeCompare(a.d.decided || ''));
}
/** O desejo que espera decisão há mais tempo (para a Visão geral), ou null. */
export function maisAntigoParaDecidir(state, hj = hojeLocal()) {
  return lista(state, { hoje: hj }).filter(x => x.s.st === 'decidir').sort((a, b) => (a.s.desde || a.d.until).localeCompare(b.s.desde || b.d.until))[0] || null;
}

/* ---------- Avisos do aparelho (tipo 'desejo', vira 'meta' no servidor) ---------- */
/**
 * Lembretes entre `de` e `ate` (inclusive), no máximo um por dia: { data, prio, titulo, texto, tela: 'compras', tag, tipo }.
 * Sem nome nem preço do desejo, em nenhum modo: o texto é sempre genérico.
 */
export function lembretes(state, de, ate) {
  const D_ = O(O(state).desejos), out = [], add = (data, prio, titulo, texto, tag) => { if (data >= de && data <= ate) out.push({ data, prio, titulo, texto, tela: 'compras', tag: 'desejo-' + tag, tipo: 'desejo' }); };
  if (O(D_.cfg).aviso === false) return [];
  const l = L(D_.list);
  for (const d of l) if (d.status === 'esperando' && D(d.until)) add(d.until, 1, 'Fila de desejos', 'Um desejo terminou a espera. Ainda quer?', `fim-${d.id}`);
  if (l.some(d => d.bf && !['desistiu', 'comprado'].includes(d.status))) for (let a = +de.slice(0, 4); a <= +ate.slice(0, 4); a++) {
    const bf = blackFriday(a);
    add(somaDias(bf, -REGRAS.blackFriday.avisoAntes), 2, 'Black Friday', 'Faltam 45 dias para a Black Friday. Comece a anotar os preços da sua lista.', `bf-antes-${a}`);
    add(bf, 2, 'Black Friday', 'Hoje é Black Friday. Compare com os preços que você anotou antes de comprar.', `bf-${a}`);
  }
  const porDia = new Map(); for (const x of out) (porDia.get(x.data) || porDia.set(x.data, []).get(x.data)).push(x);
  return [...porDia.values()].map(xs => { xs.sort((a, b) => a.prio - b.prio || a.tag.localeCompare(b.tag)); const [p, ...r] = xs;
    return r.length && p.prio === 1 && r.every(x => x.prio === 1) ? { ...p, texto: `${r.length + 1} desejos terminaram a espera. Ainda quer?` } : p; }).sort((a, b) => a.data.localeCompare(b.data));
}
