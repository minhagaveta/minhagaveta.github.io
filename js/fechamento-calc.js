// Cálculos e dados de: fechamento do mês (resumo do mês que passou, onde estourou, o que foi guardado e sugestões para o próximo).
// Puro (sem DOM), testável no Node. Não importa state.js nem finance.js (state.js importa este arquivo):
// o plano do mês chega por injeção (`planoDe`, que é plano.planoDoMes já com o estado certo).
import { totalSnap } from './patrimonio-calc.js';
import { ocorrencias, MODELOS, modelo, sugestao, achadosNosLancamentos, resumo as resumoAnuais, ipva, calendario, mesesEntre } from './anuais-calc.js';
import { todasCompras, situacao } from './cartoes-calc.js';
import { statusMeta, ultimaAtualizacao } from './metas-calc.js';
import { TABELAS, tabela, decimo, ferias } from './clt-calc.js';

const RECEITA = '_receita', TRANSF = '_transf', INVEST = '_invest'; // iguais aos de state.js
export const MAX_VISTOS = 36, MAX_PLANOS = 12, MAX_APLICADAS = 60;
const POUPAR = '_poupar', MET = /^[a-z0-9]{2,20}$/; // o método é conferido em plano.js (METODOS), que pode ganhar métodos novos
const FIXOS = new Set(['moradia', 'impostos']); // contas fixas não viram envelope
const ATINGIR = new Set(['sobra', 'educacao', 'doacao']); // grupos em que é bom chegar ao valor, não ficar abaixo

/* ---------- Validação ---------- */
const YM = v => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
const D = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
const V = v => Number.isSafeInteger(v) && v >= 0 && v < 1e12 ? v : 0;
const O = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const CH = /^[a-z0-9_][a-z0-9_-]{0,59}$/;
const VS = v => Number.isSafeInteger(v) && Math.abs(v) < 1e12 ? v : 0;
const N = (v, a, b, pad) => Number.isInteger(v) && v >= a && v <= b ? v : pad;
const S = (v, n = 60) => typeof v === 'string' ? v.trim().slice(0, n) : '';
const L = v => Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : [];
const MESES_OK = v => [...new Set(Array.isArray(v) ? v.filter(m => Number.isInteger(m) && m >= 1 && m <= 12) : [])].sort((a, b) => a - b);
const valores = (o, max = 60) => Object.fromEntries(Object.entries(O(o)).filter(([c, v]) => CH.test(c) && Number.isSafeInteger(v) && v >= 0 && v < 1e12).slice(0, max));
const placaOk = v => !!v && (v.uf === 'MG' || v.uf === 'SP') && Number.isInteger(v.final) && v.final >= 0 && v.final <= 9;
/** Rascunho do roteiro do ano seguinte (`fech.prox`) e o registro do que foi aplicado, para desfazer. */
function normalizaProx(p) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return null;
  const ano = N(p.ano, 2000, 2100, 0); if (!ano) return null;
  const ip = O(p.ipva), ap = O(p.aplicado);
  return {
    ano, passo: N(p.passo, 1, PASSOS.length, 1), renda: V(p.renda), reajuste: ['igual', 'minimo', 'pct'].includes(p.reajuste) ? p.reajuste : 'igual', pct: N(p.pct, -5000, 10000, 0),
    mes13: [0, 11, 12].includes(p.mes13) ? p.mes13 : 0, mesFerias: N(p.mesFerias, 0, 12, 0), tetos: valores(p.tetos), usarEnvelopes: p.usarEnvelopes === true,
    metas: L(p.metas).map(m => ({ id: S(m.id, 20), name: S(m.name) || 'Meta', target: V(m.target), due: YM(m.due) ? m.due : '' })).filter(m => /^ano\d{4}-m[1-3]$/.test(m.id) && m.target > 0 && m.due).slice(0, MAX_METAS_ANO),
    despesas: L(p.despesas).map(x => ({ id: S(x.id), modelo: modelo(x.modelo) ? x.modelo : '', name: S(x.name) || 'Despesa', value: V(x.value), months: MESES_OK(x.months), parc: N(x.parc, 1, 12, 1), dia: N(x.dia, 0, 31, 0),
      cat: typeof x.cat === 'string' && CH.test(x.cat) && !x.cat.startsWith('_') ? x.cat : '', on: x.on !== false, novo: x.novo === true, achada: x.achada === true })).filter(x => x.id && x.months.length).slice(0, 40),
    ipva: { uf: ['MG', 'SP', 'outro'].includes(ip.uf) ? ip.uf : '', final: N(ip.final, 0, 9, -1), parc: N(ip.parc, 1, 12, 1) },
    aplicado: D(ap.at) ? {
      at: D(ap.at),
      plan: { method: typeof O(ap.plan).method === 'string' && MET.test(O(ap.plan).method) ? O(ap.plan).method : '', income: V(O(ap.plan).income), save: V(O(ap.plan).save),
        amounts: Object.fromEntries(Object.entries(O(O(ap.plan).amounts)).filter(([m]) => m === 'basezero' || m === 'envelopes').map(([m, x]) => [m, valores(x)])) },
      metas: { criadas: (Array.isArray(O(ap.metas).criadas) ? ap.metas.criadas : []).filter(x => typeof x === 'string' && /^ano\d{4}-m[1-3]$/.test(x)).slice(0, MAX_METAS_ANO),
        antes: L(O(ap.metas).antes).map(m => ({ id: S(m.id), name: S(m.name) || 'Meta', target: V(m.target), due: D(m.due) })).filter(m => m.id && m.target > 0).slice(0, MAX_METAS_ANO) },
      anuais: { criadas: (Array.isArray(O(ap.anuais).criadas) ? ap.anuais.criadas : []).filter(x => typeof x === 'string' && x.length <= 60).slice(0, 40),
        antes: L(O(ap.anuais).antes).map(x => ({ id: S(x.id), name: S(x.name) || 'Despesa', value: V(x.value), months: MESES_OK(x.months), parc: N(x.parc, 1, 12, 1), dia: N(x.dia, 0, 31, 0), ...(placaOk(x.placa) && { placa: { uf: x.placa.uf, final: x.placa.final } }) })).filter(x => x.id && x.value > 0 && x.months.length).slice(0, 40) },
    } : null,
  };
}
export const fechVazio = () => ({ vistos: [], planos: {}, aplicadas: [], anos: {}, prox: null });

/**
 * Chave `fech`: vistos (meses cujo fechamento a pessoa abriu), planos (foto do plano no dia em que o mês foi fechado,
 * para o mês ser comparado com o plano que valia nele) e aplicadas ('AAAA-MM|id' das sugestões já aplicadas).
 */
export function normaliza(o) {
  const f = O(O(o).fech), out = fechVazio();
  out.vistos = [...new Set(Array.isArray(f.vistos) ? f.vistos.filter(YM) : [])].sort().slice(-MAX_VISTOS);
  out.planos = Object.fromEntries(Object.entries(O(f.planos)).filter(([k]) => YM(k)).sort(([a], [b]) => a.localeCompare(b)).slice(-MAX_PLANOS).map(([k, p]) => {
    p = O(p); const am = O(p.amounts);
    return [k, { method: typeof p.method === 'string' && MET.test(p.method) ? p.method : '', income: V(p.income), save: V(p.save), at: D(p.at),
      amounts: Object.fromEntries(Object.entries(am).filter(([m]) => m === 'basezero' || m === 'envelopes').map(([m, x]) => [m, Object.fromEntries(Object.entries(O(x)).filter(([c, v]) => CH.test(c) && V(v) > 0).slice(0, 60))])) }];
  }).filter(([, p]) => p.method));
  out.aplicadas = [...new Set(Array.isArray(f.aplicadas) ? f.aplicadas.filter(x => typeof x === 'string' && /^\d{4}-\d{2}\|[a-z]{3,12}:[a-z0-9_-]{1,60}$/i.test(x)) : [])].slice(-MAX_APLICADAS);
  out.anos = Object.fromEntries(Object.entries(O(f.anos)).filter(([k]) => /^20\d{2}$/.test(k)).sort(([a], [b]) => a.localeCompare(b)).slice(-10).map(([k, a]) => {
    a = O(a); const ft = O(a.foto);
    return [k, { visto: D(a.visto), foto: { entrou: V(ft.entrou), saiu: V(ft.saiu), sobra: VS(ft.sobra), guardou: VS(ft.guardou), meses: N(ft.meses, 0, 12, 0) } }];
  }));
  out.prox = normalizaProx(f.prox);
  return { fech: out };
}

/* ---------- Datas ---------- */
export const hojeLocal = (d = new Date()) => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const idx = ym => +ym.slice(0, 4) * 12 + +ym.slice(5, 7) - 1;
export const somaMes = (ym, n) => { const i = idx(ym) + n; return `${Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, '0')}`; };
export const mesAnterior = ym => somaMes(ym, -1);
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const nomeMes = (ym, ano) => MESES[+ym.slice(5, 7) - 1] + (ano ? ` de ${ym.slice(0, 4)}` : '');

/* ---------- Números ---------- */
const BRL0 = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
export const reais0 = c => BRL0.format(Math.round((c || 0) / 100)).replace(/\u00a0/g, ' ');
const num = (n, d = 1) => n.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: d });
export const mediana = a => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return Math.round(s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2); };
const sobe10 = v => Math.ceil(v / 1000) * 1000, desce10 = v => Math.floor(v / 1000) * 1000; // arredonda em R$ 10
const lista = nomes => nomes.length < 2 ? nomes.join('') : `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}`;

/* ---------- O mês em números (mesma regra de finance.summary) ---------- */
export function resumoMes(state, ym) {
  const r = { income: 0, spend: 0, invested: 0, byCenter: {}, count: 0 };
  for (const t of state.tx || []) {
    if (!t.date.startsWith(ym)) continue; r.count++;
    if (t.cat === RECEITA) r.income += t.amount; else if (t.cat === INVEST) r.invested -= t.amount;
    else if (t.cat !== TRANSF) { r.spend -= t.amount; r.byCenter[t.cat] = (r.byCenter[t.cat] || 0) - t.amount; }
  }
  r.surplus = r.income - r.spend; r.taxa = r.income > 0 ? r.surplus / r.income * 100 : null; return r;
}
export const mesesComDados = state => [...new Set((state.tx || []).map(t => t.date.slice(0, 7)))].sort();
/** Meses que já acabaram e têm lançamentos, do mais novo para o mais antigo. */
export const mesesFechados = (state, hoje = hojeLocal()) => mesesComDados(state).filter(m => m < hoje.slice(0, 7)).reverse();
/** Mês padrão da tela: o mês passado, ou o último fechado com dados. */
export const mesPadrao = (state, hoje = hojeLocal()) => { const f = mesesFechados(state, hoje), a = mesAnterior(hoje.slice(0, 7)); return f.includes(a) ? a : f[0] || ''; };

/** O normal da pessoa: mediana dos até 6 meses com lançamentos antes de `ym`. */
export function normal(state, ym, n = 6) {
  const ms = mesesComDados(state).filter(m => m < ym).slice(-n), rs = ms.map(m => resumoMes(state, m)), centros = new Set(rs.flatMap(r => Object.keys(r.byCenter)));
  return { meses: ms.length, de: ms[0] || '', ate: ms.at(-1) || '', income: mediana(rs.map(r => r.income)), spend: mediana(rs.map(r => r.spend)),
    byCenter: Object.fromEntries([...centros].map(c => [c, mediana(rs.map(r => r.byCenter[c] || 0))])) };
}

/** Plano que vale para o mês: a foto guardada no fechamento, senão o plano de hoje. */
export function planoDoFechamento(state, ym) {
  const f = state.fech?.planos?.[ym], p = state.plan || {};
  if (f) return { plan: { ...p, method: f.method, income: f.income, save: f.save, amounts: { ...p.amounts, ...f.amounts } }, foto: f.at || '' };
  return { plan: p, foto: null };
}
/** Foto do plano atual para guardar em fech.planos (só os valores; os grupos de cada centro continuam os do plano). */
export const fotoDoPlano = (plan, hoje = hojeLocal(), metodo = plan.method) => ({ method: metodo, income: plan.income || 0, save: plan.save || 0, at: hoje,
  amounts: Object.fromEntries(['basezero', 'envelopes'].filter(m => plan.amounts?.[m]).map(m => [m, { ...plan.amounts[m] }])) });

/* ---------- Onde estourou ---------- */
/**
 * Itens que passaram do planejado. Com método: grupos (50/30/20, seis potes), centros (base zero, envelopes) ou o total (kakebo).
 * Sem método: centros que vieram bem acima do normal. `plano` é o resultado de planoDoMes para o mês (ou null).
 * Cada item: { tipo: 'grupo'|'centro'|'total', chave, nome, alvo, real, dif, ref: 'plano'|'normal' }.
 */
export function estouros(state, ym, { plano = null, norm = normal(state, ym) } = {}) {
  const sm = resumoMes(state, ym), nomes = Object.fromEntries((state.centers || []).map(c => [c.id, c.name])), out = { modo: plano ? 'plano' : 'normal', metodo: plano?.metodo || '', itens: [], faltas: [], linhas: [] };
  if (plano) {
    const k = plano.metodo;
    if (k === 'kakebo') {
      out.linhas = [{ tipo: 'total', chave: 'total', nome: 'Gastos do mês', alvo: plano.disponivel || 0, real: plano.gasto, ref: 'plano' }];
      if (plano.disponivel > 0 && plano.resta < -100) out.itens.push({ ...out.linhas[0], dif: -plano.resta });
      if (plano.meta > 0 && sm.income > 0 && sm.surplus < plano.meta) out.faltas.push({ chave: 'meta', nome: 'Meta de poupança', alvo: plano.meta, real: Math.max(0, sm.surplus), dif: plano.meta - Math.max(0, sm.surplus) });
    } else if (plano.linhas?.some(l => l.pct != null)) { // 50/30/20 e seis potes
      for (const l of plano.linhas) {
        const it = { tipo: 'grupo', chave: l.chave, nome: l.nome, alvo: l.alvo || 0, real: l.real, ref: 'plano', pct: l.pct, atingir: ATINGIR.has(l.chave) || !!l.sobra };
        out.linhas.push(it);
        if (!it.alvo) continue;
        if (!it.atingir && it.real - it.alvo > 100) out.itens.push({ ...it, dif: it.real - it.alvo });
        if (l.sobra && it.real < it.alvo) out.faltas.push({ chave: l.chave, nome: l.nome, alvo: it.alvo, real: it.real, dif: it.alvo - it.real });
      }
    } else { // base zero e envelopes: valor por centro
      for (const l of plano.linhas || []) {
        if (!(l.alvo > 0) && !(l.real > 0)) continue;
        const it = { tipo: plano.personalizado && !l.solto ? 'grupo' : 'centro', chave: l.chave, nome: l.nome, alvo: l.alvo || 0, real: l.real, ref: 'plano', centros: l.centros || [l.chave] };
        out.linhas.push(it); if (it.alvo > 0 && it.real - it.alvo > 100) out.itens.push({ ...it, dif: it.real - it.alvo });
      }
      if (k === 'basezero' && plano.poupar > 0 && plano.poupado < plano.poupar) out.faltas.push({ chave: POUPAR, nome: 'Poupar e investir', alvo: plano.poupar, real: plano.poupado, dif: plano.poupar - plano.poupado });
      if (k === 'envelopes') out.fora = plano.fora || 0;
    }
  } else if (norm.meses) {
    for (const [c, v] of Object.entries(sm.byCenter)) {
      const med = norm.byCenter[c] || 0, it = { tipo: 'centro', chave: c, nome: nomes[c] || 'Outros', alvo: med, real: v, ref: 'normal' };
      out.linhas.push(it); if (med > 0 && v - med >= Math.max(5000, med * 0.15)) out.itens.push({ ...it, dif: v - med });
    }
    out.linhas.sort((a, b) => b.real - a.real);
  }
  out.itens.sort((a, b) => b.dif - a.dif);
  return out;
}

/* ---------- O que foi guardado ---------- */
/** Listas de depósitos com data: reserva, cofrinhos (e qualquer lista de goals com depósitos) e caixinhas das despesas do ano. */
function fontesDeDeposito(state) {
  const g = state.goals || {}, out = [];
  if (Array.isArray(g.reserve?.deposits)) out.push({ tipo: 'reserva', id: 'reserva', nome: 'Reserva de emergência', deps: g.reserve.deposits });
  for (const [k, v] of Object.entries(g)) if (Array.isArray(v)) for (const m of v) if (m && Array.isArray(m.deposits)) out.push({ tipo: k === 'list' ? 'cofrinho' : 'caixinha', id: m.id, nome: m.name || 'Meta', deps: m.deposits });
  for (const x of state.anuais?.list || []) if (Array.isArray(x.deps)) out.push({ tipo: 'anual', id: x.id, nome: x.name, deps: x.deps });
  return out;
}
/** Quanto entrou e saiu de cada reserva, cofrinho e caixinha no mês. */
export function guardados(state, ym) {
  const itens = fontesDeDeposito(state).map(f => {
    const d = f.deps.filter(x => typeof x.date === 'string' && x.date.startsWith(ym));
    return { ...f, deps: undefined, guardou: d.filter(x => x.value > 0).reduce((s, x) => s + x.value, 0), tirou: -d.filter(x => x.value < 0).reduce((s, x) => s + x.value, 0), vezes: d.length };
  }).filter(i => i.vezes);
  const guardou = itens.reduce((s, i) => s + i.guardou, 0), tirou = itens.reduce((s, i) => s + i.tirou, 0), reserva = itens.filter(i => i.tipo === 'reserva').reduce((s, i) => s + i.guardou - i.tirou, 0);
  return { itens: itens.sort((a, b) => (b.guardou - b.tirou) - (a.guardou - a.tirou)), guardou, tirou, liquido: guardou - tirou, reserva };
}

/* ---------- Contas, proventos e patrimônio ---------- */
/** Contas a vencer do mês: mensais e únicas com data no mês. As não marcadas como pagas contam como atrasadas. */
export function contasDoMes(state, ym) {
  const ls = (state.bills || []).filter(b => b.kind === 'mensal' || (b.date || '').startsWith(ym)).map(b => ({ id: b.id, nome: b.name, valor: b.amount || 0, paga: (b.paid || []).includes(ym) }));
  const pagas = ls.filter(b => b.paga), atrasadas = ls.filter(b => !b.paga);
  return { pagas, atrasadas, total: ls.length, valorAtrasado: atrasadas.reduce((s, b) => s + b.valor, 0) };
}
export function proventosDoMes(state, ym) {
  const ds = (state.dividends || []).filter(d => typeof d.date === 'string' && d.date.startsWith(ym) && d.value > 0), porTipo = {};
  for (const d of ds) porTipo[d.kind] = (porTipo[d.kind] || 0) + d.value;
  return { total: ds.reduce((s, d) => s + d.value, 0), n: ds.length, porTipo, ativos: new Set(ds.map(d => d.ticker)).size };
}
/** Patrimônio do mês (foto mensal) comparado com a foto anterior. */
export function patrimonioDoMes(state, ym) {
  const sn = [...(state.snapshots || [])].filter(s => s.ym <= ym).sort((a, b) => a.ym.localeCompare(b.ym)), at = sn.at(-1);
  if (!at || at.ym !== ym) return null;
  const ant = sn.at(-2), t = totalSnap(at), ta = ant ? totalSnap(ant) : null;
  return { total: t, ant: ant ? { ym: ant.ym, total: ta } : null, dif: ta === null ? null : t - ta };
}

/* ---------- Sugestões para o mês seguinte (regras simples) ---------- */
/** Mediana do gasto de um centro no mês e nos até 5 anteriores com dados. */
function recente(state, ym, c, n = 6) { const cs = [].concat(c), ms = mesesComDados(state).filter(m => m <= ym).slice(-n); return { valor: mediana(ms.map(m => { const b = resumoMes(state, m).byCenter; return cs.reduce((s, x) => s + (b[x] || 0), 0); })), meses: ms.length }; }
function rendaRecente(state, ym) { const ms = mesesComDados(state).filter(m => m <= ym).slice(-3).map(m => resumoMes(state, m).income).filter(v => v > 0); return mediana(ms); }

/**
 * Sugestões: { id, tipo, titulo, texto, opcoes?: [{ rotulo, mudanca }], navega?: [tela, params, rotulo] }.
 * mudanca: { alvo: 'amount'|'save'|'income', metodo?, chave?, de, para } (aplicada com `aplicar` só depois da confirmação).
 */
export function sugestoes(state, ym, { plano = null, est = estouros(state, ym, { plano }), hoje = hojeLocal() } = {}) {
  const sm = resumoMes(state, ym), prox = somaMes(ym, 1), pm = nomeMes(prox), out = [], k = plano?.metodo || '', plan = state.plan || {};
  const nomes = Object.fromEntries((state.centers || []).map(c => [c.id, c.name]));
  // 1) Centros com valor planejado (envelopes e base zero) que estouraram: subir para a média real ou um meio-termo.
  if (k === 'envelopes' || k === 'basezero') {
    // Personalizado (grupos com vários centros): os valores ficam na personalização, então a sugestão leva ao plano.
    const pers = !!plano.personalizado;
    for (const it of est.itens.slice(0, 3)) {
      const r = recente(state, ym, it.centros || it.chave), media = sobe10(r.valor), meio = sobe10((it.alvo + it.real) / 2);
      const opcoes = pers ? [] : [...new Map([[media, `Usar a média real (${reais0(media)})`], [meio, `Meio-termo (${reais0(meio)})`]]).entries()].filter(([v]) => v > it.alvo).sort((a, b) => a[0] - b[0])
        .map(([para, rotulo]) => ({ rotulo, mudanca: { alvo: 'amount', metodo: k, chave: it.chave, de: it.alvo, para } }));
      const env = k === 'envelopes' ? 'do envelope' : 'do planejado';
      const sobe = media > it.alvo;
      out.push({ id: 'subir:' + it.chave, tipo: 'subir', titulo: `${it.nome}: passou ${reais0(it.dif)} ${env}`, ...(pers && { navega: ['plano', {}, 'Ajustar no plano'] }),
        texto: sobe ? `Nos últimos ${r.meses > 1 ? `${r.meses} meses` : 'meses'} ${pers ? 'este grupo' : 'este centro'} ficou em ${reais0(r.valor)} por mês. Um valor mais perto do real evita estourar de novo em ${pm}.${k === 'basezero' ? ' Na base zero, tire o mesmo valor de outro destino para continuar no zero.' : ''}`
          : `Nos outros meses ${it.nome} ficou dentro de ${reais0(it.alvo)}, então ${nomeMes(ym)} parece fora do comum. Manter o valor também é uma boa escolha.`, opcoes });
    }
    // Centros que ficaram bem abaixo do planejado nos últimos meses: baixar e liberar o dinheiro.
    for (const l of pers ? [] : est.linhas.filter(l => l.alvo > 0 && l.real < l.alvo * 0.6).slice(0, 2)) {
      const r = recente(state, ym, l.chave); if (r.meses < 2 || r.valor >= l.alvo * 0.7) continue;
      const para = sobe10(Math.max(l.real, r.valor)); if (para >= l.alvo) continue;
      out.push({ id: 'baixar:' + l.chave, tipo: 'baixar', titulo: `${l.nome}: sobrou ${reais0(l.alvo - l.real)}`, texto: `Faz alguns meses que ${l.nome} gasta menos que ${reais0(l.alvo)}. Baixar o valor libera dinheiro para outro destino ou para guardar.`,
        opcoes: [{ rotulo: `Baixar para ${reais0(para)}`, mudanca: { alvo: 'amount', metodo: k, chave: l.chave, de: l.alvo, para } }] });
    }
    // Envelopes: centro sem envelope que pesou no mês ganha um envelope.
    if (k === 'envelopes' && !pers) {
      const vals = plan.amounts?.envelopes || {}, sem = Object.entries(sm.byCenter).filter(([c, v]) => !(vals[c] > 0) && !FIXOS.has(c) && v >= 20000 && v >= sm.spend * 0.15).sort((a, b) => b[1] - a[1])[0];
      if (sem) { const r = recente(state, ym, sem[0]), para = sobe10(r.valor || sem[1]);
        out.push({ id: 'criar:' + sem[0], tipo: 'criar', titulo: `${nomes[sem[0]] || 'Outros'} ficou fora dos envelopes`, texto: `Foram ${reais0(sem[1])} em ${nomeMes(ym)} sem limite. Um envelope ajuda a ver quando esse gasto passa do ponto.`,
          opcoes: [{ rotulo: `Criar envelope de ${reais0(para)}`, mudanca: { alvo: 'amount', metodo: k, chave: sem[0], de: 0, para } }] }); }
    }
  }
  // 2) Grupos com percentual fixo (50/30/20, seis potes): o percentual não muda, então a sugestão é o teto do mês seguinte.
  if (k !== 'kakebo') for (const it of est.itens.filter(i => i.tipo === 'grupo' && i.pct != null).slice(0, 2))
    out.push({ id: 'teto:' + it.chave, tipo: 'teto', titulo: `${it.nome}: passou ${reais0(it.dif)} dos ${num(it.pct)}%`, texto: `Para caber na regra em ${pm}, o teto de ${it.nome.toLowerCase()} é ${reais0(it.alvo)}, cerca de ${reais0(it.alvo / 4.3)} por semana. Veja no plano quais centros entram neste grupo.`, navega: ['plano', {}, 'Abrir o plano'] });
  // 3) Kakebo que estourou: quanto dá para gastar por semana no mês seguinte.
  if (k === 'kakebo' && est.itens.length && plano.disponivel > 0)
    out.push({ id: 'semana:total', tipo: 'semana', titulo: `Os gastos passaram ${reais0(est.itens[0].dif)} do que cabia`, texto: `Para ${pm} caber no plano, a conta é gastar até ${reais0(plano.disponivel / 4.3)} por semana.`, navega: ['plano', {}, 'Abrir o plano'] });
  // 4) Renda informada no plano bem diferente da real: atualizar.
  if (k && plan.income > 0) { const real = desce10(rendaRecente(state, ym));
    if (real > 0 && Math.abs(real - plan.income) > plan.income * 0.1) out.push({ id: 'renda:plano', tipo: 'renda', titulo: 'A renda do plano está desatualizada', texto: `O plano usa ${reais0(plan.income)}, mas as receitas dos últimos meses ficaram em ${reais0(real)}. Com a renda certa, os limites do plano ficam certos.`,
      opcoes: [{ rotulo: `Usar ${reais0(real)}`, mudanca: { alvo: 'income', de: plan.income, para: real } }] }); }
  // 5) Sobrou bem: aumentar a meta de poupança (kakebo e base zero guardam a meta) ou levar a sobra para uma meta.
  const meta = k === 'kakebo' ? plan.save || 0 : k === 'basezero' ? plan.amounts?.basezero?.[POUPAR] || 0 : 0;
  if (sm.income > 0 && sm.taxa >= 10 && sm.surplus - meta >= Math.max(10000, sm.income * 0.05)) {
    if (k === 'kakebo' || k === 'basezero') { const para = desce10(meta > 0 ? (meta + sm.surplus) / 2 : sm.surplus / 2);
      if (para > meta) out.push({ id: 'poupar:meta', tipo: 'poupar', titulo: `Sobraram ${reais0(sm.surplus)}, acima da meta`, texto: `${meta ? `A meta era ${reais0(meta)}.` : 'Ainda não há meta de poupança.'} Subir para um meio-termo entre a meta e o que sobrou aproveita o bom mês sem apertar demais.${k === 'basezero' ? ' Na base zero, tire esse valor de outros destinos.' : ''}`,
        opcoes: [{ rotulo: `Guardar ${reais0(para)} por mês`, mudanca: k === 'kakebo' ? { alvo: 'save', de: meta, para } : { alvo: 'amount', metodo: 'basezero', chave: POUPAR, de: meta, para } }] }); }
    else if (sm.taxa >= 15 && sm.surplus >= 30000) out.push({ id: 'poupar:sobra', tipo: 'poupar', titulo: `Sobraram ${reais0(sm.surplus)} em ${nomeMes(ym)}`, texto: 'Dar um destino à sobra, como a reserva de emergência ou uma meta com data, evita que ela se perca nos gastos do mês seguinte.', navega: ['metas', {}, 'Abrir reserva e metas'] });
  }
  // 6) Despesa do ano que vence no mês seguinte.
  const anuais = (state.anuais?.list || []).flatMap(x => ocorrencias(x, prox, prox).filter(o => !(x.pagos || []).includes(o.ym)).map(o => ({ x, o, tem: Math.max(0, (x.deps || []).reduce((s, d) => s + d.value, 0)) })));
  if (anuais.length) {
    const tot = anuais.reduce((s, a) => s + a.o.value, 0), uma = anuais.length === 1 ? anuais[0] : null;
    out.push({ id: 'anual:' + prox.replace('-', ''), tipo: 'anual', titulo: uma ? `${uma.x.name} vence em ${pm}` : `${anuais.length} despesas do ano vencem em ${pm}`,
      texto: uma ? `São ${reais0(uma.o.value)}${uma.o.de > 1 ? ` (parcela ${uma.o.parcela} de ${uma.o.de})` : ''}. Você já separou ${reais0(uma.tem)} para ela.` : `${lista(anuais.map(a => a.x.name))}: ${reais0(tot)} no total. Separe esse valor antes de planejar os outros gastos.`, navega: ['anuais', {}, 'Ver despesas do ano'] });
  }
  // 7) Sem método: começar por um.
  if (!k) out.push({ id: 'metodo:escolher', tipo: 'metodo', titulo: 'Planeje o mês que vem', texto: `Com um método, como o kakebo ou o 50/30/20, o fechamento de ${pm} compara o que aconteceu com o que você planejou, e não só com os meses anteriores.`, navega: ['plano', { escolher: true }, 'Escolher um método'] });
  return out;
}

/** Aplica uma mudança no plano atual (o plano não guarda valores por mês: vale daqui em diante). */
export function aplicar(state, m, valor = m.para) {
  const p = state.plan;
  if (m.alvo === 'save') p.save = valor; else if (m.alvo === 'income') p.income = valor;
  else if (m.alvo === 'amount') { const a = p.amounts[m.metodo] ||= {}; if (valor > 0) a[m.chave] = valor; else delete a[m.chave]; }
}
export const desfazer = (state, m) => aplicar(state, m, m.de);
export const marcaAplicada = (state, ym, id) => { const f = state.fech; f.aplicadas = [...f.aplicadas.filter(x => x !== `${ym}|${id}`), `${ym}|${id}`].slice(-MAX_APLICADAS); };
export const foiAplicada = (state, ym, id) => (state.fech?.aplicadas || []).includes(`${ym}|${id}`);
export const tiraAplicada = (state, ym, id) => { state.fech.aplicadas = state.fech.aplicadas.filter(x => x !== `${ym}|${id}`); };

/* ---------- Hábito ---------- */
/** Meses seguidos fechados (vistos), contando do mês passado para trás. O mês passado ainda sem fechar não quebra a sequência. */
export function sequencia(vistos, hoje = hojeLocal()) {
  const v = new Set(vistos || []), a = mesAnterior(hoje.slice(0, 7));
  let m = v.has(a) ? a : mesAnterior(a), n = 0; while (v.has(m)) { n++; m = mesAnterior(m); }
  return { meses: n, fechouUltimo: v.has(a) };
}
/** Do dia 1 ao dia 7: o mês passado, se tem lançamentos. `pendente` diz se a pessoa ainda não abriu o fechamento dele. */
export function janelaDoFechamento(state, hoje = hojeLocal()) {
  if (+hoje.slice(8, 10) > 7) return null;
  const ym = mesAnterior(hoje.slice(0, 7)); if (!(state.tx || []).some(t => t.date.startsWith(ym))) return null;
  return { ym, pendente: !(state.fech?.vistos || []).includes(ym) };
}
export const marcaVisto = (state, ym) => { const f = state.fech; if (!f.vistos.includes(ym)) f.vistos = [...f.vistos, ym].sort().slice(-MAX_VISTOS); };

/* ---------- Tudo junto ---------- */
/** Fechamento do mês: números, estouros, guardados, contas, proventos, patrimônio, sugestões e 4 a 6 frases curtas. */
export function fechamento(state, ym, { plano = null, hoje = hojeLocal() } = {}) {
  const sm = resumoMes(state, ym), norm = normal(state, ym), nm = nomeMes(ym), ant = mesesComDados(state).filter(m => m < ym).at(-1);
  const base = { ym, sm, norm, vazio: !sm.count, ant: ant ? { ym: ant, sm: resumoMes(state, ant) } : null };
  if (!sm.count) return { ...base, frases: [`Não há lançamentos em ${nm}.`], principais: [`Não há lançamentos em ${nm}.`], est: { itens: [], faltas: [], linhas: [] }, sug: [] };
  const est = estouros(state, ym, { plano, norm }), g = guardados(state, ym), contas = contasDoMes(state, ym), prov = proventosDoMes(state, ym), pat = patrimonioDoMes(state, ym);
  const fr = [];
  fr.push(`Em ${nm} entraram ${reais0(sm.income)} e saíram ${reais0(sm.spend)} em gastos.`);
  fr.push(sm.income <= 0 ? 'Não houve receita no mês, então não dá para calcular a taxa de poupança.' : sm.surplus >= 0 ? `Sobraram ${reais0(sm.surplus)}: a taxa de poupança foi de ${num(sm.taxa)}%.` : `Os gastos passaram das receitas em ${reais0(-sm.surplus)}.`);
  const nomesEst = est.itens.slice(0, 3).map(i => `${i.nome} (${reais0(i.dif)} a mais)`);
  fr.push(est.itens.length ? `${est.modo === 'plano' ? 'Passou do planejado' : 'Veio acima do normal'}: ${lista(nomesEst)}${est.itens.length > 3 ? ` e mais ${est.itens.length - 3}` : ''}.`
    : est.modo === 'plano' ? 'Nada passou do planejado.' : norm.meses ? 'Nenhum centro de custo veio muito acima do normal.' : 'Com mais meses lançados, o fechamento mostra onde o gasto saiu do normal.');
  if (g.itens.length) fr.push(g.liquido >= 0 ? `Foram ${reais0(g.liquido)} para a reserva, os cofrinhos e as caixinhas.` : `Saíram ${reais0(-g.liquido)} da reserva, dos cofrinhos e das caixinhas.`);
  else if (sm.invested > 0) fr.push(`Foram ${reais0(sm.invested)} para investimentos.`);
  if (contas.total) fr.push(contas.atrasadas.length ? `${contas.pagas.length} de ${contas.total} contas foram marcadas como pagas.` : `As ${contas.total} contas do mês foram pagas.`);
  if (pat?.dif != null) fr.push(pat.dif === 0 ? `O patrimônio ficou igual ao de ${nomeMes(pat.ant.ym)}.` : `O patrimônio ${pat.dif > 0 ? 'cresceu' : 'diminuiu'} ${reais0(Math.abs(pat.dif))} desde ${nomeMes(pat.ant.ym)}.`);
  else if (prov.total) fr.push(`Você recebeu ${reais0(prov.total)} de proventos.`);
  const sug = sugestoes(state, ym, { plano, est, hoje });
  return { ...base, est, g, contas, prov, pat, sug, frases: fr.slice(0, 6), principais: [fr[1], fr[2]] };
}

/** Texto para compartilhar: só os totais, sem nomes de lançamentos, contas ou centros. */
export function textoCompartilhar(f) {
  const sm = f.sm, l = [`Meu fechamento de ${nomeMes(f.ym, true)} na Gaveta:`, `Entrou: ${reais0(sm.income)}`, `Saiu: ${reais0(sm.spend)}`, sm.surplus >= 0 ? `Sobrou: ${reais0(sm.surplus)}` : `Faltou: ${reais0(-sm.surplus)}`];
  if (sm.taxa != null && sm.taxa > 0) l.push(`Taxa de poupança: ${num(sm.taxa)}%`);
  if (f.g?.liquido > 0) l.push(`Guardado na reserva e nas metas: ${reais0(f.g.liquido)}`);
  return l.join('\n');
}

/* =====================================================================================================
 * Ano: retrospectiva do ano e roteiro para montar o ano seguinte (renda, 13º e férias, despesas do ano,
 * metas, tetos por categoria e "cabe?"). Tudo fica em `fech.prox` (rascunho) até a pessoa tocar em Aplicar.
 * ===================================================================================================== */
export const PASSOS = ['Renda', '13º e férias', 'Despesas do ano', 'Metas', 'Tetos por categoria', 'Cabe?'];
export const MAX_METAS_ANO = 3;
/** Valores legais usados aqui. Trocar quando sair o valor oficial. `confirmar` marca o que ainda não foi publicado. */
export const REGRAS_ANO = {
  minimo: { 2026: 162100, 2027: 174300, fonte: 'Decreto 13.219, de 23/12/2026 (salário mínimo de R$ 1.743 a partir de 1º/1/2027)', data: '2026-12-23',
    link: 'https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2026/decreto/d13219.htm' },
  faixaMinimo: 0.05, // o reajuste do mínimo só é sugerido para renda a até 5% do mínimo
};
/** Salário mínimo do ano: o da tabela da CLT, se já estiver lá, senão o de REGRAS_ANO. */
export const minimoDe = ano => TABELAS[ano]?.salarioMinimo || REGRAS_ANO.minimo[ano] || 0;
/** O que costuma vencer no começo do ano. `confirmar`: data ou valor ainda não publicados para o ano. */
export const CALENDARIO = {
  2027: [
    { id: 'ipva', titulo: 'IPVA', quando: 'Em SP, à vista com 3% de desconto de 11/1 a 22/1; em MG, de 15/2 a 19/2, pelo final da placa. Nos outros estados, veja o site da Fazenda.', confirmar: false,
      fonte: 'Fazenda de MG (15/12/2026) e Governo de SP (09/11/2026)', link: 'https://www.fazenda.mg.gov.br/noticias/2026/2026.12.15_IPVA_2027/' },
    { id: 'iptu', titulo: 'IPTU', quando: 'Janeiro ou fevereiro, conforme a prefeitura. Muitas dão desconto à vista: em Juiz de Fora, 10% até 05/02/2027. Confira a data e o desconto da sua cidade.', confirmar: true,
      fonte: 'Tribuna de Minas (24/12/2026), exemplo de Juiz de Fora', link: 'https://tribunademinas.com.br/noticias/cidade/24-12-2026/iptu-2027-em-juiz-de-fora-tera-desconto-de-10-para-pagamento-a-vista.html' },
    { id: 'informes', titulo: 'Informes de rendimento', quando: 'Empregador, bancos e corretoras costumam enviar até o fim de fevereiro. Guarde todos para a declaração do IR.', confirmar: true },
    { id: 'irpf', titulo: 'Declaração do IR', quando: 'Em 2026 o prazo foi de 23/3 a 29/5. A Receita anuncia as datas de 2027 em março.', confirmar: true,
      fonte: 'Receita Federal (17/03/2026), regras de 2026', link: 'https://www.gov.br/fazenda/pt-br/assuntos/noticias/2026/marco/receita-federal-anuncia-regras-para-declaracao-do-imposto-de-renda-da-pessoa-fisica-2026' },
    { id: 'abono', titulo: 'Abono salarial (PIS/Pasep)', quando: 'Para quem trabalhou com carteira em 2025 e ganhou em média até R$ 2.874 por mês: pago de 15/2 a 16/8, conforme o mês de nascimento. Dá para sacar até 30/12/2027.', confirmar: false,
      fonte: 'Ministério do Trabalho (09/12/2026)', link: 'https://www.gov.br/trabalho-e-emprego/pt-br/noticias-e-conteudo/2026/dezembro/abono-salarial-2027-comeca-a-ser-pago-em-15-de-fevereiro-a-25-4-milhoes-de-trabalhadores' },
  ],
};

const ultimoDiaMes = ym => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate();
const dm = iso => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const pctTxt = n => `${num(n)}%`;
const nomesCentros = state => Object.fromEntries((state.centers || []).map(c => [c.id, c.name]));

/* ---------- Qual ano ---------- */
/** Ano mostrado por padrão: em janeiro, o ano que acabou; nos outros meses, o ano corrente (até agora). */
export const anoPadrao = (hoje = hojeLocal()) => +hoje.slice(0, 4) - (hoje.slice(5, 7) === '01' ? 1 : 0);
/** De 26/12 a 31/1: hora de fechar o ano e planejar o seguinte. */
export function janelaDoAno(hoje = hojeLocal()) {
  const md = hoje.slice(5); if (!(md >= '12-26' || md.startsWith('01-'))) return null;
  const ano = anoPadrao(hoje); return { ano, planeja: ano + 1 };
}
/** Anos com lançamentos até hoje, do mais novo para o mais antigo. */
export const anosComDados = (state, hoje = hojeLocal()) => [...new Set(mesesComDados(state).filter(m => m <= hoje.slice(0, 7)).map(m => +m.slice(0, 4)))].sort((a, b) => b - a);

/* ---------- Retrospectiva ---------- */
/**
 * O ano em poucos números: entrou, saiu, sobrou, quanto guardou, onde mais gastou, maiores mudanças em relação ao ano anterior,
 * patrimônio na primeira e na última foto do ano, dívidas a menos e parcelas que acabaram. Só meses com lançamentos, até hoje.
 */
export function resumoAno(state, ano, { hoje = hojeLocal() } = {}) {
  const lim = hoje.slice(0, 7), ms = mesesComDados(state).filter(m => m.startsWith(ano + '-') && m <= lim), nomes = nomesCentros(state);
  const meses = ms.map(ym => { const r = resumoMes(state, ym); return { ym, income: r.income, spend: r.spend, surplus: r.surplus, taxa: r.taxa, invested: r.invested, byCenter: r.byCenter }; });
  const R = { ano, n: ms.length, de: ms[0] || '', ate: ms.at(-1) || '', vazio: !ms.length, meses, incompleto: !!ms.length && ms[0] > `${ano}-01`, parcial: lim <= `${ano}-12` };
  R.titulo = R.incompleto ? `Seu ${ano} desde ${nomeMes(R.de)}` : `Seu ${ano}`;
  if (R.vazio) return { ...R, entrou: 0, saiu: 0, sobra: 0, taxa: null, guardou: 0, reservas: 0, investiu: 0, centros: [], mudancas: [], pat: null, dividasMenos: 0, parcelas: { n: 0, porMes: 0 }, metas: 0, proventos: 0, frases: [`Não há lançamentos em ${ano}.`] };
  const soma = k => meses.reduce((s, m) => s + m[k], 0);
  R.entrou = soma('income'); R.saiu = soma('spend'); R.sobra = R.entrou - R.saiu; R.taxa = R.entrou > 0 ? R.sobra / R.entrou * 100 : null;
  R.investiu = soma('invested'); R.reservas = ms.reduce((s, m) => s + guardados(state, m).liquido, 0); R.guardou = R.reservas + R.investiu;
  const tot = {}; for (const m of meses) for (const [c, v] of Object.entries(m.byCenter)) tot[c] = (tot[c] || 0) + v;
  R.centros = Object.entries(tot).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([c, v]) => ({ c, nome: nomes[c] || 'Outros', total: v, porMes: Math.round(v / ms.length), pct: R.saiu > 0 ? v / R.saiu * 100 : 0 }));
  // Maiores mudanças: média por mês de cada centro neste ano contra o ano anterior (só se o anterior tiver lançamentos).
  const msAnt = mesesComDados(state).filter(m => m.startsWith(ano - 1 + '-')), totAnt = {};
  for (const m of msAnt) for (const [c, v] of Object.entries(resumoMes(state, m).byCenter)) totAnt[c] = (totAnt[c] || 0) + v;
  R.temAnterior = msAnt.length > 0;
  R.mudancas = !R.temAnterior ? [] : [...new Set([...Object.keys(tot), ...Object.keys(totAnt)])].map(c => {
    const agora = Math.round((tot[c] || 0) / ms.length), antes = Math.round((totAnt[c] || 0) / msAnt.length);
    return { c, nome: nomes[c] || 'Outros', antes, agora, dif: agora - antes };
  }).filter(x => Math.abs(x.dif) >= Math.max(5000, x.antes * 0.15)).sort((a, b) => Math.abs(b.dif) - Math.abs(a.dif)).slice(0, 3);
  // Patrimônio pelas fotos mensais do ano.
  const sn = (state.snapshots || []).filter(x => x.ym.startsWith(ano + '-')).sort((a, b) => a.ym.localeCompare(b.ym));
  if (sn.length) {
    const f = s => ({ ym: s.ym, total: totalSnap(s), dividas: s.dividas || 0 }), ini = f(sn[0]), fim = f(sn.at(-1));
    R.pat = { ini, fim, uma: sn.length === 1, dif: sn.length > 1 ? fim.total - ini.total : null, fimDez: fim.ym === `${ano}-12` };
    R.dividasMenos = sn.length > 1 ? Math.max(0, ini.dividas - fim.dividas) : 0;
  } else { R.pat = null; R.dividasMenos = 0; }
  // Compras parceladas cuja última parcela caiu neste ano (até hoje): quanto deixou de sair por mês.
  let compras = []; try { compras = todasCompras(state); } catch { compras = []; }
  const acabaram = compras.map(c => situacao(c, lim)).filter(c => c.ultima.startsWith(ano + '-') && c.ultima <= lim);
  R.parcelas = { n: acabaram.length, porMes: acabaram.reduce((s, c) => s + c.value, 0) };
  R.metas = (state.goals?.list || []).filter(m => { try { return statusMeta(m, hoje).concluida && ultimaAtualizacao(m).startsWith(ano + '-'); } catch { return false; } }).length;
  R.proventos = ms.reduce((s, m) => s + proventosDoMes(state, m).total, 0);
  const desde = R.incompleto ? ` (desde ${nomeMes(R.de)})` : R.parcial ? ' (até agora)' : '';
  const fr = [`Em ${ano}${desde} entraram ${reais0(R.entrou)} e saíram ${reais0(R.saiu)} em gastos.`];
  fr.push(R.entrou <= 0 ? 'Sem receitas lançadas, não dá para calcular a taxa de poupança.' : R.sobra >= 0 ? `Sobraram ${reais0(R.sobra)}: ${pctTxt(R.taxa)} do que entrou.` : `Os gastos passaram das receitas em ${reais0(-R.sobra)}.`);
  if (R.mudancas.length) { const x = R.mudancas[0]; fr.push(`A maior mudança em relação a ${ano - 1}: ${x.nome}, ${reais0(Math.abs(x.dif))} ${x.dif > 0 ? 'a mais' : 'a menos'} por mês.`); }
  else if (R.centros.length) fr.push(`Onde mais foi dinheiro: ${lista(R.centros.slice(0, 3).map(x => `${x.nome} (${pctTxt(x.pct)})`))}.`);
  R.frases = fr;
  return R;
}
/** Guarda os totais do ano (para comparar com o ano seguinte) e a data em que a pessoa abriu. */
export function marcaAnoVisto(state, R, hoje = hojeLocal()) {
  if (R.vazio) return false;
  const f = state.fech, k = String(R.ano), foto = { entrou: R.entrou, saiu: R.saiu, sobra: R.sobra, guardou: R.guardou, meses: R.n }, a = f.anos?.[k];
  if (a && a.visto && JSON.stringify(a.foto) === JSON.stringify(foto)) return false;
  f.anos = Object.fromEntries([...Object.entries(f.anos || {}).filter(([x]) => x !== k), [k, { visto: a?.visto || hoje, foto }]].sort(([x], [y]) => x.localeCompare(y)).slice(-10));
  return true;
}
/** Texto para compartilhar o ano: só os totais. */
export function textoCompartilharAno(R) {
  const l = [`Meu ${R.ano}${R.incompleto ? ` (desde ${nomeMes(R.de)})` : ''} na Gaveta:`, `Entrou: ${reais0(R.entrou)}`, `Saiu: ${reais0(R.saiu)}`, R.sobra >= 0 ? `Sobrou: ${reais0(R.sobra)}` : `Faltou: ${reais0(-R.sobra)}`];
  if (R.taxa != null && R.taxa > 0) l.push(`Taxa de poupança: ${pctTxt(R.taxa)}`);
  if (R.guardou > 0) l.push(`Guardado e aplicado: ${reais0(R.guardou)}`);
  return l.join('\n');
}

/* ---------- Roteiro do ano seguinte: peças ---------- */
/** Renda típica: mediana das receitas dos últimos 12 meses fechados que tiveram receita. */
export function rendaTipica(state, hoje = hojeLocal()) {
  const ms = mesesComDados(state).filter(m => m < hoje.slice(0, 7)).slice(-12);
  return desce10(mediana(ms.map(m => resumoMes(state, m).income).filter(v => v > 0)));
}
/** A renda está perto do salário mínimo do ano (a até 5%)? Só então o reajuste do mínimo é sugerido. */
export const pertoDoMinimo = (v, ano) => { const m = minimoDe(ano); return v > 0 && m > 0 && Math.abs(v - m) <= m * REGRAS_ANO.faixaMinimo; };
/** Renda do ano seguinte: igual, com o reajuste do mínimo (de `ano`-1 para `ano`) ou com um percentual (em centésimos: 500 = 5%). */
export function rendaAno(base, reajuste, pct, ano) {
  if (!(base > 0)) return 0;
  const de = minimoDe(ano - 1), para = minimoDe(ano);
  if (reajuste === 'minimo' && de > 0 && para > 0) return base === de ? para : Math.round(base * para / de);
  if (reajuste === 'pct') return Math.max(0, Math.round(base * (1 + pct / 10000)));
  return base;
}
/**
 * 13º e terço de férias previstos no ano: [{ ym, tipo, valor, estimado }]. Com o salário da CLT lembrado (`state.clt`), pelas regras de clt-calc;
 * sem ele, pela renda do plano (13º ≈ uma renda, terço ≈ um terço). O salário das férias é adiantado, então só o terço é dinheiro a mais.
 */
export function extrasDoAno(state, prox, renda) {
  const ano = prox.ano, clt = state.clt || {}, sal = clt.salario || 0, T = tabela(ano), out = [];
  if (prox.mes13) {
    const d = sal ? decimo({ salario: sal, media: clt.media || 0, dependentes: clt.dependentes || 0 }, T) : null, total = d ? d.liquido : renda;
    if (total > 0) {
      if (prox.mes13 === 11) { const p1 = d ? d.primeira : Math.round(total / 2); out.push({ ym: `${ano}-11`, tipo: '13', nome: '1ª parcela do 13º', valor: p1, estimado: !d }, { ym: `${ano}-12`, tipo: '13', nome: '2ª parcela do 13º', valor: total - p1, estimado: !d }); }
      else out.push({ ym: `${ano}-12`, tipo: '13', nome: '13º salário', valor: total, estimado: !d });
    }
  }
  if (prox.mesFerias) {
    const v = sal ? ferias({ salario: sal, media: clt.media || 0 }, T).terco : Math.round(renda / 3);
    if (v > 0) out.push({ ym: `${ano}-${String(prox.mesFerias).padStart(2, '0')}`, tipo: 'ferias', nome: 'Terço de férias', valor: v, estimado: !sal });
  }
  return { itens: out, total: out.reduce((s, x) => s + x.valor, 0), clt: !!sal, outroAno: T.outroAno };
}
/** Lançamentos que já pertencem a uma despesa do ano: os pagos pela caixinha e os achados pelas palavras da despesa. Ficam fora dos tetos. */
export function idsDasDespesas(state, despesas = [], hoje = hojeLocal()) {
  const ids = new Set();
  for (const x of state.anuais?.list || []) for (const d of x.deps || []) if (d.tx) ids.add(d.tx);
  const todas = [...(state.anuais?.list || []).map(x => ({ name: x.name, modelo: x.modelo })), ...despesas.filter(x => x.on !== false)];
  for (const x of todas) { let r = null; try { r = sugestao(state.tx, x.name, modelo(x.modelo), hoje); } catch { r = null; } for (const i of r?.ids || []) ids.add(i); }
  return ids;
}
/** Valor típico de cada centro (mediana dos últimos 12 meses fechados, arredondada para cima em R$ 10), sem os lançamentos de `excluir`. */
export function tetosTipicos(state, { excluir = new Set(), hoje = hojeLocal(), n = 12 } = {}) {
  const ms = mesesComDados(state).filter(m => m < hoje.slice(0, 7)).slice(-n), por = ms.map(() => ({}));
  for (const t of state.tx || []) {
    const i = ms.indexOf(t.date.slice(0, 7)); if (i < 0 || excluir.has(t.id) || t.cat === RECEITA || t.cat === TRANSF || t.cat === INVEST) continue;
    por[i][t.cat] = (por[i][t.cat] || 0) - t.amount;
  }
  const centros = new Set(por.flatMap(o => Object.keys(o))), valores = {};
  for (const c of centros) { const v = mediana(por.map(o => o[c] || 0)); if (v > 0) valores[c] = sobe10(v); }
  return { meses: ms.length, de: ms[0] || '', ate: ms.at(-1) || '', valores };
}
/** IPVA da despesa pelo estado e final da placa, quando a tabela tem o ano. */
const ipvaDe = prox => (prox.ipva?.uf === 'MG' || prox.ipva?.uf === 'SP') && prox.ipva.final >= 0 ? ipva(prox.ipva.uf, prox.ipva.final, { ano: prox.ano, parc: prox.ipva.parc }) : null;
/** Despesas do rascunho com as datas do IPVA já aplicadas. */
export function despesasEfetivas(prox) {
  const ip = ipvaDe(prox);
  return (prox.despesas || []).filter(x => x.on !== false).map(x => x.modelo === 'ipva' && ip ? { ...x, months: ip.months, dia: ip.dia, parc: ip.parc, ipva: ip } : x);
}
/** Lista de despesas do ano como ficaria depois de aplicar (as que o roteiro não toca continuam iguais). */
function listaFinal(state, prox) {
  const ef = despesasEfetivas(prox), por = new Map(ef.map(x => [x.id, x]));
  const atuais = (state.anuais?.list || []).map(x => por.has(x.id) ? { ...x, ...campos(por.get(x.id)) } : x);
  return [...atuais, ...ef.filter(x => !atuais.some(a => a.id === x.id)).map(x => ({ ...campos(x), id: x.id, deps: [], pagos: [], contas: [] }))];
}
const campos = x => ({ name: x.name, value: x.value, months: [...x.months], parc: x.parc, dia: x.dia, ...(x.cat && { cat: x.cat }) });
/** Primeiro mês do plano: janeiro do ano planejado, ou o mês atual se o ano já começou. */
export const inicioDoAno = (ano, hoje = hojeLocal()) => { const j = `${ano}-01`, m = hoje.slice(0, 7); return m > j ? m : j; };
const mesesAte = (ini, due) => Math.max(1, mesesEntre(ini, due) + 1);
/** Metas do roteiro e metas com data que você já tem: quanto guardar por mês para cada uma chegar a tempo. */
export function metasDoAno(state, prox, hoje = hojeLocal()) {
  const ini = inicioDoAno(prox.ano, hoje), lista = state.goals?.list || [], doRoteiro = new Set((prox.metas || []).map(m => m.id));
  const tem = id => { const m = lista.find(x => x.id === id); return m ? Math.max(0, m.deposits.reduce((s, d) => s + d.value, 0)) : 0; };
  const novas = (prox.metas || []).map(m => { const t = tem(m.id), falta = Math.max(0, m.target - t), meses = mesesAte(ini, m.due); return { ...m, nova: true, tem: t, falta, meses, porMes: Math.ceil(falta / meses) }; });
  const outras = lista.filter(m => !doRoteiro.has(m.id) && !/^ano\d{4}-m[1-3]$/.test(m.id) && m.due && m.due.slice(0, 7) >= ini).map(m => {
    let st = null; try { st = statusMeta(m, hoje); } catch { st = null; } if (!st || st.concluida) return null;
    const meses = mesesAte(ini, m.due.slice(0, 7)); return { id: m.id, name: m.name, target: m.target, due: m.due.slice(0, 7), nova: false, tem: st.tem, falta: st.falta, meses, porMes: Math.ceil(st.falta / meses) };
  }).filter(Boolean);
  const itens = [...novas, ...outras];
  return { itens, novas, outras, porMes: itens.reduce((s, m) => s + m.porMes, 0) };
}
/** Como os tetos entram no plano, pelo método em uso (`metodo`, `personalizado` vêm de plano.js). */
export function modoTetos(metodo, personalizado, usarEnvelopes) {
  if ((metodo === 'envelopes' || metodo === 'basezero') && !personalizado) return { modo: metodo, aplica: true };
  if (!metodo) return usarEnvelopes ? { modo: 'novo', aplica: true } : { modo: 'referencia', aplica: false, texto: 'Sem um método no Plano do mês, os tetos ficam só como referência.' };
  if (personalizado) return { modo: 'referencia', aplica: false, texto: 'O seu plano tem grupos personalizados: os tetos ficam como referência e você ajusta os grupos no Plano do mês.' };
  return { modo: 'referencia', aplica: false, texto: metodo === 'kakebo' ? 'No kakebo não há limite por categoria: os tetos ficam como referência. O app aplica a renda e a meta de poupança.' : 'Neste método os limites são percentuais da renda: os tetos ficam como referência. O app aplica só a renda.' };
}

/** Rascunho inicial do roteiro: renda típica, 13º se houver salário da CLT, despesas do ano já cadastradas e as achadas nos lançamentos. */
export function rascunhoAno(state, ano, { hoje = hojeLocal(), metodo = state.plan?.method || '' } = {}) {
  const lista = state.anuais?.list || [], ipv = lista.find(x => x.modelo === 'ipva');
  const despesas = lista.map(x => ({ id: x.id, modelo: x.modelo || '', name: x.name, value: x.value, months: [...x.months], parc: x.parc, dia: x.dia, cat: x.cat || '', on: true, novo: false }));
  let achados = []; try { achados = achadosNosLancamentos(state, hoje); } catch { achados = []; }
  for (const { m, s } of achados) despesas.push({ id: `ano${ano}-${m.id}`, modelo: m.id, name: m.nome, value: s.value, months: [...s.meses], parc: Math.min(12, s.parc), dia: 0, cat: (state.centers || []).some(c => c.id === s.cat) ? s.cat : m.cat, on: true, novo: true, achada: true });
  return normalizaProx({ ano, passo: 1, renda: rendaTipica(state, hoje) || state.plan?.income || 0, reajuste: 'igual', pct: 0, mes13: state.clt?.salario > 0 ? 11 : 0, mesFerias: 0,
    tetos: {}, usarEnvelopes: !metodo, metas: [], despesas, ipva: ipv?.placa ? { uf: ipv.placa.uf, final: ipv.placa.final, parc: ipv.parc } : { uf: '', final: -1, parc: 1 } });
}
/** Despesa nova pelo modelo (para incluir no passo 3 uma que não foi achada, como o IPVA). */
export function despesaDoModelo(state, ano, id, hoje = hojeLocal()) {
  const m = modelo(id); if (!m) return null; let s = null; try { s = sugestao(state.tx, m.nome, m, hoje); } catch { s = null; }
  return { id: `ano${ano}-${m.id}`, modelo: m.id, name: m.nome, value: s?.value || 0, months: s ? [...s.meses] : [...(m.meses.length ? m.meses : [1])], parc: s ? Math.min(12, s.parc) : m.parc, dia: 0, cat: (state.centers || []).some(c => c.id === m.cat) ? m.cat : '', on: true, novo: true };
}

/* ---------- Roteiro: tudo junto ---------- */
/**
 * Contas do roteiro para o ano `prox.ano`. `metodo` e `personalizado` dizem como os tetos entram no plano.
 * cabe.folga = renda − tetos − caixinhas das despesas do ano − metas por mês. Os lançamentos das despesas do ano saem dos tetos,
 * para o IPVA (por exemplo) não contar duas vezes: uma na caixinha e outra no teto de Impostos.
 */
export function planoAno(state, prox, { hoje = hojeLocal(), metodo = state.plan?.method || '', personalizado = false } = {}) {
  const ano = prox.ano, ini = inicioDoAno(ano, hoje), tipica = rendaTipica(state, hoje), valor = rendaAno(prox.renda, prox.reajuste, prox.pct, ano);
  const renda = { tipica, informada: state.plan?.income || 0, base: prox.renda, valor, perto: pertoDoMinimo(prox.renda, ano - 1), minimo: { de: minimoDe(ano - 1), para: minimoDe(ano), ...REGRAS_ANO.minimo, confirmar: !minimoDe(ano) } };
  const extras = extrasDoAno(state, prox, valor);
  const ef = despesasEfetivas(prox), lf = listaFinal(state, prox), R = resumoAnuais(lf, ini, !!state.anuais?.incluiMes), cal = calendario(lf, `${ano}-01`);
  const excluir = idsDasDespesas(state, ef, hoje), T = tetosTipicos(state, { excluir, hoje }), sugeridos = T.valores, valores = { ...sugeridos };
  for (const [c, v] of Object.entries(prox.tetos || {})) if (v > 0) valores[c] = v; else delete valores[c];
  const nomes = nomesCentros(state), linhasTetos = Object.entries(valores).filter(([c]) => !c.startsWith('_')).map(([c, v]) => ({ c, nome: nomes[c] || 'Outros', valor: v, sugerido: sugeridos[c] || 0, mudou: (sugeridos[c] || 0) !== v })).sort((a, b) => b.valor - a.valor);
  const somaTetos = linhasTetos.reduce((s, l) => s + l.valor, 0), metas = metasDoAno(state, prox, hoje), mt = modoTetos(metodo, personalizado, prox.usarEnvelopes);
  const folga = valor - somaTetos - R.porMes - metas.porMes;
  let adiar = null;
  if (folga < 0 && metas.novas.length) {
    const m = [...metas.novas].sort((a, b) => b.porMes - a.porMes)[0], cabeMes = m.porMes + folga;
    if (cabeMes > 0 && m.falta > 0) { const meses = Math.ceil(m.falta / cabeMes); adiar = { id: m.id, name: m.name, para: somaMes(ini, meses - 1), porMes: Math.ceil(m.falta / meses) }; }
  }
  return { ano, ini, renda, extras, despesas: { itens: ef, porMes: R.porMes, agora: R.agora, anual: lf.reduce((s, x) => s + x.value * x.months.length, 0), cal, ipva: ipvaDe(prox) },
    tetos: { linhas: linhasTetos, soma: somaTetos, meses: T.meses, de: T.de, ate: T.ate, excluidos: [...excluir].filter(id => (state.tx || []).some(t => t.id === id && t.date.slice(0, 7) >= T.de && t.date.slice(0, 7) <= T.ate)).length, ...mt },
    metas, cabe: { renda: valor, tetos: somaTetos, caixinhas: R.porMes, metas: metas.porMes, folga, ok: folga >= 0, falta: Math.max(0, -folga), adiar, ano: folga * 12 + extras.total } };
}

/* ---------- Aplicar a 2027 (com prévia) e desfazer ---------- */
const copia = o => JSON.parse(JSON.stringify(o));
/**
 * O que muda ao aplicar: { plano: { income?, save?, method?, amounts? }, metas: [...], anuais: [...], textos: [frases da prévia], aviso }.
 * Nada é alterado aqui: aplicarAno usa este resultado.
 */
export function mudancasAno(state, prox, ctx = {}) {
  const P = planoAno(state, prox, ctx), plan = state.plan || {}, out = { P, plano: {}, metas: [], anuais: [], textos: [], aviso: P.tetos.texto || '' }, nomes = nomesCentros(state);
  const metodo = ctx.metodo ?? plan.method ?? '', k = P.tetos.modo === 'novo' ? 'envelopes' : P.tetos.aplica ? metodo : '';
  if (P.renda.valor > 0 && P.renda.valor !== (plan.income || 0)) { out.plano.income = [plan.income || 0, P.renda.valor]; out.textos.push(`Renda do plano: de ${reais0(plan.income || 0)} para ${reais0(P.renda.valor)} por mês.`); }
  if (P.tetos.modo === 'novo') { out.plano.method = ['', 'envelopes']; out.textos.push('Plano do mês: passa a usar o método Envelopes, com os tetos como limites.'); }
  if (metodo === 'kakebo' && P.metas.porMes > 0 && P.metas.porMes !== (plan.save || 0)) { out.plano.save = [plan.save || 0, P.metas.porMes]; out.textos.push(`Meta de poupança do kakebo: de ${reais0(plan.save || 0)} para ${reais0(P.metas.porMes)} por mês (as metas do ano).`); }
  if (k === 'envelopes' || k === 'basezero') {
    const atual = plan.amounts?.[k] || {}, novo = { ...atual };
    for (const l of P.tetos.linhas) novo[l.c] = l.valor;
    for (const [c, v] of Object.entries(prox.tetos || {})) if (!(v > 0)) delete novo[c];
    if (k === 'basezero' && P.metas.porMes > 0) novo[POUPAR] = P.metas.porMes;
    const difs = [...new Set([...Object.keys(atual), ...Object.keys(novo)])].filter(c => (atual[c] || 0) !== (novo[c] || 0));
    if (difs.length) {
      out.plano.amounts = { metodo: k, de: { ...atual }, para: novo };
      const nome = c => c === POUPAR ? 'Poupar e investir' : nomes[c] || 'Outros', palavra = k === 'envelopes' ? 'Envelope' : 'Valor planejado';
      for (const c of difs.slice(0, 6)) out.textos.push(`${palavra} de ${nome(c)}: de ${reais0(atual[c] || 0)} para ${reais0(novo[c] || 0)}.`);
      if (difs.length > 6) out.textos.push(`E mais ${difs.length - 6} ${k === 'envelopes' ? 'envelopes' : 'valores'} ajustados pelo valor típico.`);
    }
  }
  for (const m of P.metas.novas) {
    const due = `${m.due}-${String(ultimoDiaMes(m.due)).padStart(2, '0')}`, existe = (state.goals?.list || []).find(x => x.id === m.id);
    if (existe && existe.name === m.name && existe.target === m.target && existe.due === due) continue;
    out.metas.push({ id: m.id, name: m.name, target: m.target, due, novo: !existe });
    out.textos.push(`${existe ? 'Meta atualizada' : 'Nova meta'}: ${m.name}, ${reais0(m.target)} até ${nomeMes(m.due, true)} (${reais0(m.porMes)} por mês).`);
  }
  for (const x of P.despesas.itens) {
    const existe = (state.anuais?.list || []).find(a => a.id === x.id), dados = { ...campos(x), modelo: x.modelo, ...(x.ipva && { placa: { uf: x.ipva.uf, final: x.ipva.final } }) };
    if (!(x.value > 0)) continue;
    if (existe) {
      const igual = existe.value === x.value && existe.parc === x.parc && existe.dia === x.dia && existe.months.join() === x.months.join() && existe.name === x.name;
      if (igual && (!dados.placa || (existe.placa?.uf === dados.placa.uf && existe.placa?.final === dados.placa.final))) continue;
      out.anuais.push({ id: x.id, novo: false, dados }); out.textos.push(`Despesa do ano atualizada: ${x.name}, ${reais0(x.value)}${x.parc > 1 ? ` em ${x.parc} parcelas` : ''} a partir de ${nomeMes(`${prox.ano}-${String(x.months[0]).padStart(2, '0')}`)}.`);
    } else { out.anuais.push({ id: x.id, novo: true, dados }); out.textos.push(`Nova despesa do ano: ${x.name}, ${reais0(x.value)}${x.parc > 1 ? ` em ${x.parc} parcelas` : ''} a partir de ${nomeMes(`${prox.ano}-${String(x.months[0]).padStart(2, '0')}`)}.`); }
  }
  return out;
}
/**
 * Aplica o roteiro ao plano, às metas e às despesas do ano, e guarda em `prox.aplicado` o que havia antes.
 * Aplicar de novo primeiro desfaz o anterior, então o resultado é o mesmo (ids estáveis: nada duplica).
 */
export function aplicarAno(state, ctx = {}, hoje = hojeLocal()) {
  const prox = state.fech.prox; if (!prox) throw new Error('Não há planejamento para aplicar.');
  if (prox.aplicado) desfazerAno(state);
  const M = mudancasAno(state, prox, ctx), plan = state.plan, amounts = plan.amounts || (plan.amounts = {});
  const reg = { at: hoje, plan: { method: plan.method || '', income: plan.income || 0, save: plan.save || 0, amounts: copia(Object.fromEntries(Object.entries(amounts).filter(([m]) => m === 'basezero' || m === 'envelopes'))) }, metas: { criadas: [], antes: [] }, anuais: { criadas: [], antes: [] } };
  if (M.plano.income) plan.income = M.plano.income[1];
  if (M.plano.method) plan.method = M.plano.method[1];
  if (M.plano.save) plan.save = M.plano.save[1];
  if (M.plano.amounts) amounts[M.plano.amounts.metodo] = Object.fromEntries(Object.entries(M.plano.amounts.para).filter(([, v]) => v > 0));
  const goals = state.goals ||= { list: [] }; goals.list ||= [];
  for (const m of M.metas) {
    const x = goals.list.find(g => g.id === m.id);
    if (x) { reg.metas.antes.push({ id: x.id, name: x.name, target: x.target, due: x.due }); Object.assign(x, { name: m.name, target: m.target, due: m.due, upd: hoje }); }
    else if (goals.list.length < 30) { goals.list.push({ id: m.id, name: m.name, target: m.target, due: m.due, created: hoje, upd: hoje, deposits: [] }); reg.metas.criadas.push(m.id); }
  }
  const an = state.anuais ||= { list: [], incluiMes: false };
  for (const d of M.anuais) {
    const x = an.list.find(a => a.id === d.id);
    if (x) { const { cat, modelo: _m, ...dados } = d.dados; reg.anuais.antes.push({ id: x.id, name: x.name, value: x.value, months: [...x.months], parc: x.parc, dia: x.dia, ...(x.placa && { placa: { ...x.placa } }) }); Object.assign(x, dados); }
    else if (an.list.length < 60) { an.list.push({ id: d.id, ...d.dados, cat: d.dados.cat || '', created: hoje, deps: [], pagos: [], contas: [] }); reg.anuais.criadas.push(d.id); }
  }
  prox.aplicado = reg;
  return M;
}
/** Volta o plano, as metas e as despesas do ano ao que eram. Meta ou caixinha criada pelo roteiro que já recebeu dinheiro fica. */
export function desfazerAno(state) {
  const prox = state.fech?.prox, r = prox?.aplicado; if (!r) return { ficaram: [] };
  const plan = state.plan, ficaram = [];
  plan.method = r.plan.method; plan.income = r.plan.income; plan.save = r.plan.save;
  plan.amounts ||= {};
  for (const m of ['envelopes', 'basezero']) { if (r.plan.amounts[m]) plan.amounts[m] = copia(r.plan.amounts[m]); else delete plan.amounts[m]; }
  const gl = state.goals?.list || [];
  for (const id of r.metas.criadas) { const x = gl.find(g => g.id === id); if (x && x.deposits?.length) ficaram.push(x.name); else if (x) gl.splice(gl.indexOf(x), 1); }
  for (const a of r.metas.antes) { const x = gl.find(g => g.id === a.id); if (x) Object.assign(x, { name: a.name, target: a.target, due: a.due }); }
  const al = state.anuais?.list || [];
  for (const id of r.anuais.criadas) { const x = al.find(g => g.id === id); if (x && x.deps?.length) ficaram.push(x.name); else if (x) al.splice(al.indexOf(x), 1); }
  for (const a of r.anuais.antes) { const x = al.find(g => g.id === a.id); if (!x) continue; Object.assign(x, { name: a.name, value: a.value, months: [...a.months], parc: a.parc, dia: a.dia }); if (a.placa) x.placa = { ...a.placa }; else delete x.placa; }
  prox.aplicado = null;
  return { ficaram };
}

/* ---------- Lembretes do começo do ano ---------- */
/** O que fazer em janeiro e fevereiro: IPVA (com a data pelo final da placa, se informado), IPTU, IR, abono e as despesas do ano desses meses. */
export function lembretesDoAno(state, prox, ano = prox?.ano) {
  const base = (CALENDARIO[ano] || []).map(x => ({ ...x })), ip = prox ? ipvaDe({ ...prox, ano }) : null;
  const iv = base.find(x => x.id === 'ipva');
  if (iv && ip) Object.assign(iv, { quando: ip.parc > 1 ? `Em ${ip.parc} parcelas: ${ip.datas.map(dm).join(', ')} (${ip.uf}, final ${ip.final}).` : `À vista com ${ip.desconto}% de desconto até ${dm(ip.avista)} (${ip.uf}, final ${ip.final}).`, fonte: ip.fonte, link: ip.link });
  const lf = prox ? listaFinal(state, prox) : state.anuais?.list || [], cal = calendario(lf, `${ano}-01`), cedo = cal.meses.slice(0, 2).flatMap(m => m.itens.filter(i => !/ipva|iptu/i.test(i.name)).map(i => ({ ...i, ym: m.ym })));
  if (cedo.length) base.push({ id: 'anuais', titulo: 'Despesas do ano em janeiro e fevereiro', quando: `${lista([...new Set(cedo.map(i => i.name))])}: ${reais0(cedo.reduce((s, i) => s + i.value, 0))} no total.`, confirmar: false });
  return base;
}
