// Cálculos e dados de: Desafios e conquistas. Um desafio curto por vez (7 a 30 dias), medido sozinho pelos lançamentos,
// com folgas embutidas, e conquistas só por marcos que melhoram a vida financeira. Puro (sem DOM), testável no Node.
// Não importa state.js, finance.js nem plano.js (state.js importa este arquivo pelo extras-estado): o plano do mês chega por injeção.
// O progresso não é guardado: sai sempre de state.tx (extrato importado depois corrige o resultado). Só o resultado final vai para `hist`.
import { ehData, somaDias, diaSemana, diasNoMes } from './datas-calc.js';
import { resumoMes, normal, mesesComDados, estouros, mediana, mesAnterior, somaMes } from './fechamento-calc.js';

const RECEITA = '_receita', TRANSF = '_transf', INVEST = '_invest'; // iguais aos de state.js
export const MAX_HIST = 24, MAX_EXCLUIDOS = 200, MAX_TERMOS = 30;
/** Lista padrão de delivery (editável na tela). Comparação sem acento e sem maiúscula. */
export const DELIVERY = ['ifood', 'rappi', 'ze delivery', 'uber eats', 'aiqfome', '99food', 'keeta'];
/** Os modelos. dias: [mínimo, máximo] ou fixo; valor: só no "guardar por dia" e no "pague-se primeiro". */
export const MODELOS = {
  delivery: { nome: 'Mês sem delivery', curto: 'Sem delivery', dias: [30], frase: 'Trinta dias sem pedir comida por aplicativo.' },
  semana: { nome: 'Semana sem gastar à toa', curto: 'Sem gastar à toa', dias: [7], frase: 'Sete dias sem gastar nos centros de custo que você escolher.' },
  guardar: { nome: 'Guardar um pouco por dia', curto: 'Guardar por dia', dias: [7, 14, 21, 30], frase: 'Guarde um valor pequeno por dia, num cofrinho ou na reserva. Pode ser tudo de uma vez.' },
  centro: { nome: 'Menos em um centro de custo', curto: 'Menos em um centro', dias: [14, 30], frase: 'Gaste até 80% do seu normal em um centro de custo.' },
  pague: { nome: 'Pague-se primeiro', curto: 'Pague-se primeiro', dias: [0], frase: 'Até o dia 5 do mês, separe o valor de guardar antes de gastar.' },
};
export const ORDEM = ['delivery', 'semana', 'guardar', 'centro', 'pague'];
export const VALOR_MIN = 200, VALOR_MAX = 5000; // guardar por dia: de R$ 2 a R$ 50
export const DIA_PAGUE = 5;
/** Quanto do normal o "menos em um centro" permite gastar. */
export const LIMITE_CENTRO = 0.8;

/* ---------- Validação ---------- */
const O = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const L = v => Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : [];
const D = v => ehData(v) ? v : '';
const V = v => Number.isSafeInteger(v) && v >= 0 && v < 1e12 ? v : 0;
const CID = /^[a-z0-9][a-z0-9_-]{0,59}$/;
export const plain = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const ms = iso => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
export const diasEntre = (de, ate) => Math.round((ms(ate) - ms(de)) / 864e5);
export const hojeLocal = (d = new Date()) => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const fimDoMes = ym => `${ym}-${String(diasNoMes(+ym.slice(0, 4), +ym.slice(5, 7))).padStart(2, '0')}`;
/** Folgas embutidas: 1 a cada 7 dias, no máximo 2 (o mês sem delivery tem 2). Só os desafios medidos dia a dia têm folga. */
export const folgasPadrao = (modelo, dias) => ['delivery', 'semana', 'guardar'].includes(modelo) ? Math.min(2, Math.max(1, Math.ceil(dias / 7))) : 0;
/** Duração do desafio. O pague-se primeiro dura o mês de início inteiro. */
export function duracao(modelo, ini, dias) {
  const m = MODELOS[modelo]; if (!m) return 0;
  if (modelo === 'pague') return ehData(ini) ? diasNoMes(+ini.slice(0, 4), +ini.slice(5, 7)) : 0;
  if (m.dias.length === 1) return m.dias[0];
  return m.dias.includes(dias) ? dias : m.dias.at(-1);
}
const termos = v => [...new Set((Array.isArray(v) ? v : []).map(t => plain(t).slice(0, 30)).filter(t => t.length >= 3))].slice(0, MAX_TERMOS);
export const desafiosVazio = () => ({ ativo: null, hist: [], delivery: [...DELIVERY], excluidos: [] });

function normalizaAtivo(a) {
  a = O(a); const modelo = MODELOS[a.modelo] ? a.modelo : '', ini = D(a.ini);
  if (!modelo || !ini) return null;
  let fim = D(a.fim);
  const dias = fim ? diasEntre(ini, fim) + 1 : 0, total = duracao(modelo, ini, dias);
  if (!fim || fim < ini || dias > 31 || (modelo !== 'pague' && !MODELOS[modelo].dias.includes(dias))) fim = somaDias(ini, total - 1);
  if (modelo === 'pague') { const i = ini.slice(0, 7) + '-01'; return { modelo, ini: i, fim: fimDoMes(i.slice(0, 7)), folgas: 0, centros: [], valor: V(a.valor) }; }
  const n = diasEntre(ini, fim) + 1, folgas = Number.isInteger(a.folgas) && a.folgas >= 0 && a.folgas <= 4 ? a.folgas : folgasPadrao(modelo, n);
  const centros = [...new Set((Array.isArray(a.centros) ? a.centros : []).filter(c => typeof c === 'string' && CID.test(c)))].slice(0, 20);
  let valor = V(a.valor); if (modelo === 'guardar') valor = Math.min(VALOR_MAX, Math.max(VALOR_MIN, valor || 500)); else if (modelo !== 'pague') valor = 0;
  if ((modelo === 'centro' || modelo === 'semana') && !centros.length) return null; // sem centro não há o que medir
  return { modelo, ini, fim, folgas: modelo === 'centro' ? 0 : folgas, centros: modelo === 'centro' ? centros.slice(0, 1) : modelo === 'semana' ? centros : [], valor };
}
/** Valida a chave `desafios`. Cópia antiga sem ela vira o vazio. */
export function normaliza(o) {
  const x = O(O(o).desafios), out = desafiosVazio();
  out.ativo = normalizaAtivo(x.ativo);
  out.hist = L(x.hist).map(h => { const modelo = MODELOS[h.modelo] ? h.modelo : '', ini = D(h.ini), fim = D(h.fim);
    return { modelo, ini, fim, ok: h.ok === true, economia: V(h.economia), dias: Number.isInteger(h.dias) && h.dias > 0 && h.dias <= 31 ? h.dias : 0, cumpridos: Number.isInteger(h.cumpridos) && h.cumpridos >= 0 ? Math.min(31, h.cumpridos) : 0,
      gasto: V(h.gasto), normal: V(h.normal), enc: h.enc === true, cofre: ['sim', 'nao'].includes(h.cofre) ? h.cofre : '' }; })
    .filter(h => h.modelo && h.ini && h.fim && h.fim >= h.ini).map(h => ({ ...h, ok: h.ok && !h.enc, cumpridos: Math.min(h.cumpridos, h.dias) })).sort((a, b) => a.fim.localeCompare(b.fim)).slice(-MAX_HIST);
  if (Array.isArray(x.delivery)) out.delivery = termos(x.delivery);
  const txs = Array.isArray(O(o).tx) ? new Set(o.tx.map(t => t?.id).filter(Boolean)) : null;
  out.excluidos = [...new Set((Array.isArray(x.excluidos) ? x.excluidos : []).filter(t => typeof t === 'string' && t && t.length <= 60 && (!txs || txs.has(t))))].slice(-MAX_EXCLUIDOS);
  return { desafios: out };
}

/* ---------- Medição ---------- */
const ehSaida = t => t.amount < 0 && t.cat !== RECEITA && t.cat !== TRANSF && t.cat !== INVEST;
/** Até que dia há dados: o lançamento mais novo ou a importação mais recente. Dia depois disso fica "aguardando o extrato". */
export function cobertoAte(state) {
  let m = '';
  for (const t of state.tx || []) if (t.date > m) m = t.date;
  for (const i of state.imports || []) { const d = typeof i.at === 'string' ? i.at.slice(0, 10) : ''; if (ehData(d) && d > m) m = d; }
  return m;
}
/** O lançamento é delivery? (descrição com um dos termos da lista). */
export const ehDelivery = (t, lista = DELIVERY) => { const d = plain(t.desc); return lista.some(k => d.includes(k)); };
/** Contas a vencer não contam na semana sem gastar à toa: descrição com o nome da conta ou mesmo valor e centro. */
const ehConta = (t, bills) => (bills || []).some(b => { const n = plain(b.name); return (n.length >= 4 && plain(t.desc).includes(n)) || (b.amount > 0 && -t.amount === b.amount && (!b.cat || b.cat === t.cat)); });
/**
 * Filtro do desafio: (lançamento) → true quando ele entra na conta. Saídas e estornos (entrada no mesmo filtro).
 * delivery: termos da lista; semana: centros escolhidos, sem `src: 'auto'` e sem contas a vencer; centro: o centro escolhido.
 */
export function filtro(state, a) {
  const D = state.desafios || desafiosVazio(), fora = new Set(D.excluidos || []), cs = new Set(a.centros || []);
  const base = t => !fora.has(t.id) && t.cat !== TRANSF && t.cat !== INVEST;
  if (a.modelo === 'delivery') { const lista = D.delivery?.length ? D.delivery : DELIVERY; return t => base(t) && ehDelivery(t, lista); }
  if (a.modelo === 'semana') return t => base(t) && t.cat !== RECEITA && cs.has(t.cat) && t.src !== 'auto' && !ehConta(t, state.bills);
  if (a.modelo === 'centro') return t => base(t) && t.cat !== RECEITA && cs.has(t.cat);
  return () => false;
}
/** Gasto líquido de cada dia (saídas menos estornos do mesmo dia; estorno em outro dia não desconta). */
export function gastoPorDia(state, a, de = a.ini, ate = a.fim) {
  const f = filtro(state, a), dias = {};
  for (const t of state.tx || []) {
    if (t.date < de || t.date > ate || !f(t)) continue;
    if (ehSaida(t)) dias[t.date] = (dias[t.date] || 0) - t.amount;
    else if (t.amount > 0) dias[t.date] = (dias[t.date] || 0) - t.amount;
  }
  return Object.fromEntries(Object.entries(dias).map(([d, v]) => [d, Math.max(0, v)]));
}
/** Lançamentos do desafio no período (para a pessoa conferir e tirar o que não é: "isto foi mercado"). */
export function lancamentosDoDesafio(state, a, ate = a.fim) {
  const f = filtro(state, a);
  return (state.tx || []).filter(t => t.date >= a.ini && t.date <= ate && f(t) && (ehSaida(t) || t.amount > 0)).sort((x, y) => y.date.localeCompare(x.date));
}
/** Normal mensal do filtro de delivery: mediana dos até 6 meses com dados antes do mês de início. */
export function normalDelivery(state, ini, lista) {
  const D = { ...(state.desafios || desafiosVazio()), ...(lista ? { delivery: lista } : {}) }, st = { ...state, desafios: D };
  const ms = mesesComDados(state).filter(m => m < ini.slice(0, 7)).slice(-6), a = { modelo: 'delivery' };
  const f = filtro(st, a), v = ms.map(m => (state.tx || []).filter(t => t.date.startsWith(m) && f(t)).reduce((s, t) => s - t.amount, 0));
  return { valor: Math.max(0, mediana(v)), meses: ms.length };
}
/** Normal mensal de um conjunto de centros (mediana mensal de fechamento-calc). */
export function normalCentros(state, ini, centros) {
  const n = normal(state, ini.slice(0, 7)); return { valor: Math.max(0, (centros || []).reduce((s, c) => s + (n.byCenter[c] || 0), 0)), meses: n.meses, porCentro: n.byCenter };
}
/** Depósitos positivos em reserva, cofrinhos e caixinhas das despesas do ano (as transferências do extrato não entram: não conta duas vezes). */
export function depositos(state) {
  const g = state.goals || {}, out = [];
  for (const d of g.reserve?.deposits || []) if (d.value > 0) out.push(d);
  for (const m of g.list || []) for (const d of m.deposits || []) if (d.value > 0) out.push(d);
  for (const x of state.anuais?.list || []) for (const d of x.deps || []) if (d.value > 0) out.push(d);
  return out;
}
const depositadoEntre = (state, de, ate) => depositos(state).filter(d => d.date >= de && d.date <= ate).reduce((s, d) => s + d.value, 0);

/**
 * Progresso do desafio ativo, sempre recalculado. Dia: ok, folga (deslize coberto), fora (deslize além das folgas),
 * aguarda (sem extrato até ele: não conta como sucesso) ou futuro.
 */
export function progresso(state, a = state.desafios?.ativo, hoje = hojeLocal()) {
  if (!a) return null;
  const total = diasEntre(a.ini, a.fim) + 1, cob = cobertoAte(state), antes = hoje < a.ini;
  const ultimo = hoje > a.fim ? a.fim : hoje, passados = antes ? 0 : diasEntre(a.ini, ultimo) + 1;
  const out = { modelo: a.modelo, nome: MODELOS[a.modelo].nome, ini: a.ini, fim: a.fim, total, passados, dia: antes ? 0 : passados, antes, cobertoAte: cob, folgas: a.folgas,
    folgasUsadas: 0, folgasRestam: a.folgas, cumpridos: 0, fora: 0, aguarda: 0, terminou: hoje > a.fim, completo: false, ok: false, gasto: 0, economia: 0, normal: 0, mesesNormal: 0, dias: [] };
  const lista = []; for (let d = a.ini, i = 0; d <= a.fim && i < 32; d = somaDias(d, 1), i++) lista.push(d);
  if (a.modelo === 'delivery' || a.modelo === 'semana') {
    const g = gastoPorDia(state, a); let folga = a.folgas;
    for (const d of lista) {
      let st = 'futuro';
      if (d <= ultimo && !antes) {
        if (!cob || d > cob) st = 'aguarda';
        else if ((g[d] || 0) > 0) { if (folga > 0) { folga--; st = 'folga'; } else st = 'fora'; }
        else st = 'ok';
      }
      out.dias.push({ data: d, st, gasto: g[d] || 0 });
    }
    out.gasto = Object.values(g).reduce((s, v) => s + v, 0);
    const n = a.modelo === 'delivery' ? normalDelivery(state, a.ini) : normalCentros(state, a.ini, a.centros);
    out.normal = a.modelo === 'delivery' ? n.valor : Math.round(n.valor * total / 30); out.mesesNormal = n.meses;
    out.economia = out.mesesNormal ? Math.max(0, out.normal - out.gasto) : 0;
  } else if (a.modelo === 'centro') {
    const g = gastoPorDia(state, a), n = normalCentros(state, a.ini, a.centros);
    for (const d of lista) out.dias.push({ data: d, st: d > ultimo || antes ? 'futuro' : !cob || d > cob ? 'aguarda' : 'ok', gasto: g[d] || 0 });
    out.gasto = Object.values(g).reduce((s, v) => s + v, 0); out.mesesNormal = n.meses;
    out.normal = Math.round(n.valor * total / 30); out.limite = Math.round(out.normal * LIMITE_CENTRO);
    out.limiteAteHoje = Math.round(out.limite * passados / total);
    out.economia = Math.max(0, out.normal - out.gasto);
  } else if (a.modelo === 'guardar') {
    out.guardado = antes ? 0 : depositadoEntre(state, a.ini, ultimo); out.meta = a.valor * total;
    const feitos = a.valor > 0 ? Math.min(passados, Math.floor(out.guardado / a.valor)) : 0, falta = passados - feitos;
    out.folgasUsadas = Math.min(a.folgas, falta); out.folgasRestam = a.folgas - out.folgasUsadas;
    lista.forEach((d, i) => out.dias.push({ data: d, st: d > ultimo || antes ? 'futuro' : i < feitos ? 'ok' : i < feitos + out.folgasUsadas ? 'folga' : 'fora', gasto: 0 }));
    out.economia = out.guardado;
  } else if (a.modelo === 'pague') {
    const prazo = somaDias(a.ini, DIA_PAGUE - 1);
    out.prazo = prazo; out.meta = a.valor; out.guardado = antes ? 0 : depositadoEntre(state, a.ini, hoje < prazo ? hoje : prazo);
    out.noMes = antes ? 0 : depositadoEntre(state, a.ini, ultimo);
    for (const d of lista) out.dias.push({ data: d, st: d > ultimo || antes ? 'futuro' : 'ok', gasto: 0 });
    out.economia = out.guardado; out.cumpriuPrazo = out.meta > 0 && out.guardado >= out.meta; out.prazoPassou = hoje > prazo;
  }
  const c = k => out.dias.filter(x => x.st === k).length;
  if (a.modelo !== 'guardar') { out.folgasUsadas = c('folga'); out.folgasRestam = Math.max(0, a.folgas - out.folgasUsadas); }
  out.fora = c('fora'); out.aguarda = c('aguarda'); out.cumpridos = c('ok') + c('folga');
  // Completo: acabou e todo o período tem dados (o guardar por dia e o pague-se primeiro usam os depósitos da Gaveta, sem extrato).
  out.completo = out.terminou && (a.modelo === 'guardar' || a.modelo === 'pague' || (!!cob && cob >= a.fim));
  if (a.modelo === 'centro') out.ok = out.completo && out.mesesNormal >= 2 && out.gasto <= out.limite;
  else if (a.modelo === 'pague') out.ok = out.completo && out.cumpriuPrazo;
  else if (a.modelo === 'guardar') out.ok = out.completo && out.cumpridos >= total;
  else out.ok = out.completo && out.fora === 0 && out.aguarda === 0;
  return out;
}

/* ---------- Começar, encerrar e concluir ---------- */
/** Datas de início oferecidas: hoje, a próxima segunda e o dia 1 do mês que vem (recomeços). O pague-se primeiro começa num dia 1. */
export function inicios(modelo, hoje = hojeLocal()) {
  const seg = somaDias(hoje, ((8 - diaSemana(hoje)) % 7) || 7), dia1 = somaMes(hoje.slice(0, 7), 1) + '-01';
  if (modelo === 'pague') { const out = []; if (+hoje.slice(8, 10) <= DIA_PAGUE) out.push(['este', hoje.slice(0, 7) + '-01', 'Este mês']); out.push(['dia1', dia1, 'Dia 1 do mês que vem']); return out; }
  const out = [['hoje', hoje, 'Hoje']]; if (seg !== dia1) out.push(['segunda', seg, 'Na próxima segunda']); out.push(['dia1', dia1, 'No dia 1 do mês que vem']); return out;
}
/** Começa um desafio (substitui nenhum: só um por vez). Devolve o ativo já validado. */
export function comecar(state, { modelo, ini, dias = 0, centros = [], valor = 0 }) {
  const D = state.desafios ||= desafiosVazio();
  if (D.ativo) throw new Error('Já há um desafio em andamento. Encerre ou termine o atual primeiro.');
  if (!MODELOS[modelo]) throw new Error('Escolha um desafio.');
  if (!ehData(ini)) throw new Error('Escolha quando começar.');
  if (modelo === 'guardar' && (!Number.isSafeInteger(valor) || valor < VALOR_MIN || valor > VALOR_MAX)) throw new Error('Escolha um valor por dia entre R$ 2 e R$ 50.');
  if (modelo === 'pague' && !(valor > 0)) throw new Error('Informe quanto guardar até o dia 5.');
  if ((modelo === 'centro' || modelo === 'semana') && !centros.length) throw new Error('Escolha pelo menos um centro de custo.');
  const n = duracao(modelo, ini, dias), a = normalizaAtivo({ modelo, ini, fim: modelo === 'pague' ? '' : somaDias(ini, n - 1), centros, valor });
  if (!a) throw new Error('Não deu para começar este desafio.');
  D.ativo = a; return a;
}
const registro = (a, p, enc) => ({ modelo: a.modelo, ini: a.ini, fim: enc ? (p.passados ? somaDias(a.ini, p.passados - 1) : a.ini) : a.fim, ok: !enc && p.ok, economia: p.economia, dias: p.total, cumpridos: p.cumpridos,
  gasto: p.gasto || p.guardado || 0, normal: p.modelo === 'pague' || p.modelo === 'guardar' ? p.meta || 0 : p.normal, enc, cofre: '' });
const guardaHist = (D, r) => { D.hist = [...D.hist, r].sort((x, y) => x.fim.localeCompare(y.fim)).slice(-MAX_HIST); };
/** Se o desafio acabou e o período tem dados, grava o resultado em `hist` e libera o espaço. Devolve o registro (ou null). */
export function conclui(state, hoje = hojeLocal()) {
  const D = state.desafios, a = D?.ativo; if (!a) return null;
  const p = progresso(state, a, hoje); if (!p.completo) return null;
  const r = registro(a, p, false); guardaHist(D, r); D.ativo = null; return r;
}
/** Encerrar antes do fim: fica no histórico como encerrado, sem "fracasso". Devolve o registro (para desfazer). */
export function encerra(state, hoje = hojeLocal()) {
  const D = state.desafios, a = D?.ativo; if (!a) return null;
  const p = progresso(state, a, hoje); D.ativo = null;
  if (p.antes) return { a, r: null };
  const r = registro(a, p, true); guardaHist(D, r); return { a, r };
}
/** Desfaz o encerramento. */
export function desfazEncerra(state, x) { const D = state.desafios; if (!x || D.ativo) return; if (x.r) D.hist = D.hist.filter(h => h !== x.r); D.ativo = x.a; }
/** Último resultado ainda não visto (até 30 dias depois do fim), para a frase do fim do desafio. */
export const resultadoRecente = (state, hoje = hojeLocal()) => { const r = (state.desafios?.hist || []).at(-1); return r && !r.enc && !r.cofre && diasEntre(r.fim, hoje) <= 30 ? r : null; };
/** Último resultado que ainda pode virar depósito num cofrinho (desafios de gasto com economia, sem resposta ainda). */
export const ofertaCofre = state => { const r = (state.desafios?.hist || []).at(-1); return r && !r.enc && r.economia > 0 && !r.cofre && ['delivery', 'semana', 'centro'].includes(r.modelo) ? r : null; };
/** Cria o depósito da economia na reserva ou num cofrinho. Devolve { alvo, dep } para desfazer. */
export function guardaEconomia(state, r, alvoId, hoje = hojeLocal(), id = (globalThis.crypto?.randomUUID?.() || String(Date.now()))) {
  const g = state.goals, x = alvoId === 'reserva' ? g.reserve : g.list.find(m => m.id === alvoId);
  if (!x) throw new Error('Escolha onde guardar.');
  const dep = { id, date: hoje, value: r.economia }; x.deposits.push(dep); x.deposits.sort((p, q) => p.date.localeCompare(q.date)); x.upd = hoje; r.cofre = 'sim';
  return { x, dep };
}

/* ---------- Texto do resultado (sem culpa: nunca "falhou") ---------- */
export function fraseResultado(p, brl) {
  p = { mesesNormal: p.normal > 0 ? 1 : 0, total: p.dias, limite: Math.round((p.normal || 0) * LIMITE_CENTRO), guardado: p.gasto, meta: p.normal, ...p };
  const dias = `${p.cumpridos} de ${p.total} dias`;
  if (p.modelo === 'delivery') return `${p.gasto ? brl(p.gasto) : 'R$ 0'} com delivery${p.mesesNormal ? `; no seu normal seriam ${brl(p.normal)}` : ''}. ${dias} no plano.`;
  if (p.modelo === 'semana') return `${p.gasto ? brl(p.gasto) : 'R$ 0'} nos centros escolhidos${p.mesesNormal ? `; no seu normal seriam ${brl(p.normal)}` : ''}. ${dias} no plano.`;
  if (p.modelo === 'centro') return `Você gastou ${brl(p.gasto)}; o limite era ${brl(p.limite)} e o seu normal, ${brl(p.normal)}.`;
  if (p.modelo === 'guardar') return `Você guardou ${brl(p.guardado)} em ${p.total} dias. ${dias} no ritmo.`;
  return `Até o dia ${DIA_PAGUE}, você separou ${brl(p.guardado)} de ${brl(p.meta)}.`;
}
/** Como está agora, numa linha: "dia 9 de 30 · 1 folga sobrando". */
export function fraseAgora(p) {
  if (p.antes) return `Começa em ${p.ini.split('-').reverse().join('/')}.`;
  const base = `Dia ${p.dia} de ${p.total}`;
  if (p.modelo === 'delivery' || p.modelo === 'semana' || p.modelo === 'guardar') return `${base} · ${p.folgasRestam === 0 ? 'nenhuma folga sobrando' : p.folgasRestam === 1 ? '1 folga sobrando' : `${p.folgasRestam} folgas sobrando`}`;
  return base;
}

/* ---------- Modelos sugeridos ---------- */
/** Centros padrão da semana sem gastar à toa: Desejos (50/30/20), Opcionais (Kakebo) ou Lazer e Outros. grupoDe vem de plano.js. */
export function centrosSemana(state, grupoDe) {
  const ok = new Set((state.centers || []).map(c => c.id)), m = state.plan?.method, alvo = m === 'r503020' ? 'desejos' : m === 'kakebo' ? 'opcionais' : '';
  if (alvo && grupoDe) { try { const cs = (state.centers || []).map(c => c.id).filter(c => grupoDe(state, m, c) === alvo); if (cs.length) return cs; } catch { /* plano estranho: usa o padrão */ } }
  return ['lazer', 'outros'].filter(c => ok.has(c));
}
/** Centro com mais gasto no normal (para sugerir o "menos em um centro"), fora os essenciais fixos. */
export function centroSugerido(state, hoje = hojeLocal()) {
  const n = normal(state, hoje.slice(0, 7)), fixos = new Set(['moradia', 'impostos', 'saude', 'educacao']);
  const cs = Object.entries(n.byCenter).filter(([c, v]) => v > 0 && !fixos.has(c) && !c.startsWith('_')).sort((a, b) => b[1] - a[1]);
  // Prefere o que dá para cortar (lazer, assinaturas, outros) ao essencial do dia a dia (mercado, transporte).
  return (cs.find(([c]) => !['alimentacao', 'transporte'].includes(c)) || cs[0])?.[0] || '';
}
/** Está no vermelho com dívida cara? Então o "menos em um centro" vem antes do "guardar por dia". rate em centésimos de % ao mês. */
export function noVermelho(state, hoje = hojeLocal()) {
  const ant = mesAnterior(hoje.slice(0, 7)), r = resumoMes(state, ant), cara = (state.tools?.debts || []).some(d => d.balance > 0 && !d.quitada && d.rate >= 300);
  return cara || (r.count > 0 && r.income > 0 && r.surplus < 0);
}
/** Os modelos na ordem para esta pessoa, com "você gasta cerca de R$ X nisso por mês". */
export function sugestoes(state, { hoje = hojeLocal(), grupoDe = null } = {}) {
  const verm = noVermelho(state, hoje), ordem = verm ? ['centro', 'delivery', 'semana', 'pague', 'guardar'] : ORDEM;
  const cs = centrosSemana(state, grupoDe), cc = centroSugerido(state, hoje), dl = normalDelivery(state, hoje), sm = normalCentros(state, hoje, cs), nc = cc ? normalCentros(state, hoje, [cc]) : { valor: 0, meses: 0 };
  return ordem.map(k => {
    if (k === 'delivery') return { modelo: k, porMes: dl.valor, meses: dl.meses };
    if (k === 'semana') return { modelo: k, porMes: sm.valor, meses: sm.meses, centros: cs };
    if (k === 'centro') return { modelo: k, porMes: nc.valor, meses: nc.meses, centro: cc, pode: nc.meses >= 2 && nc.valor > 0 };
    if (k === 'pague') return { modelo: k, valor: state.plan?.save || 0 };
    return { modelo: k, valor: 500 };
  }).map(x => ({ ...x, vermelho: verm }));
}

/* ---------- Conquistas que dependem dos meses encerrados ---------- */
/** O mês tem lançamentos do começo ao fim: algum na primeira semana e algum na última (ou dados depois do fim do mês). */
export function mesCoberto(state, ym) {
  const fim = fimDoMes(ym), ult = somaDias(fim, -6), tx = (state.tx || []).filter(t => t.date.startsWith(ym));
  return tx.some(t => t.date <= `${ym}-07`) && (tx.some(t => t.date >= ult) || cobertoAte(state) > fim);
}
/** Mês no azul: encerrado, com receita, sobra maior ou igual a zero e lançamentos cobrindo o mês. */
export function mesAzul(state, ym, hoje = hojeLocal()) {
  if (ym >= hoje.slice(0, 7) || !mesCoberto(state, ym)) return false;
  const r = resumoMes(state, ym); return r.income > 0 && r.surplus >= 0;
}
/** Mês dentro do plano: encerrado, coberto, com método e nada estourado. planoDe(ym) devolve plano.planoDoMes do mês (ou null sem método). */
export function mesNoPlano(state, ym, planoDe, hoje = hojeLocal()) {
  if (ym >= hoje.slice(0, 7) || !mesCoberto(state, ym) || !planoDe) return false;
  let plano = null; try { plano = planoDe(ym); } catch { return false; }
  if (!plano) return false;
  return estouros(state, ym, { plano }).itens.length === 0;
}
/** Conquistas de meses encerrados que valem agora: mes-azul e tres-no-plano. */
export function conquistasDosMeses(state, { hoje = hojeLocal(), planoDe = null } = {}) {
  const ok = new Set(), ms = mesesComDados(state).filter(m => m < hoje.slice(0, 7));
  if (ms.some(m => mesAzul(state, m, hoje))) ok.add('mes-azul');
  if (planoDe) { let seguidos = 0, ant = '';
    for (const m of ms) { const bom = mesNoPlano(state, m, planoDe, hoje); seguidos = bom ? (ant && somaMes(ant, 1) === m ? seguidos + 1 : 1) : 0; ant = bom ? m : ''; if (seguidos >= 3) { ok.add('tres-no-plano'); break; } } }
  return ok;
}
/** Grava a data das conquistas novas em goals.medals (nunca em modo exemplo). Devolve as que acabaram de entrar. */
export function registraConquistas(state, ids, hoje = hojeLocal()) {
  if (state.demo || !state.goals?.medals) return [];
  const m = state.goals.medals, novos = [...ids].filter(k => !m[k]); for (const k of novos) m[k] = hoje; return novos;
}

/* ---------- Lembretes para o aviso do aparelho (tipo 'desafio', que o servidor recebe como 'meta') ---------- */
/** No máximo 3 por desafio: no início, na véspera do último dia e no dia seguinte ao fim. Conquista nunca vira push. */
export function lembretes(state, de, ate, { discreto = false } = {}) {
  const a = state?.desafios?.ativo; if (!a) return [];
  const nome = MODELOS[a.modelo].nome, out = [], add = (data, titulo, texto, tag) => { if (data >= de && data <= ate) out.push({ data, prio: 3, tipo: 'desafio', titulo, texto, tela: 'desafios', tag: `desafio-${tag}-${a.ini}` }); };
  add(a.ini, 'Desafio', discreto ? 'Hoje começa o seu desafio.' : `Hoje começa o seu desafio: ${nome}.`, 'ini');
  if (a.fim > a.ini) add(somaDias(a.fim, -1), 'Desafio', 'Falta 1 dia para terminar o desafio.', 'vespera');
  add(somaDias(a.fim, 1), 'Desafio', 'Veja quanto você economizou.', 'fim');
  return out;
}
