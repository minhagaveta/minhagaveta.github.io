// Cálculos e dados de: fechamento do mês (resumo do mês que passou, onde estourou, o que foi guardado e sugestões para o próximo).
// Puro (sem DOM), testável no Node. Não importa state.js nem finance.js (state.js importa este arquivo):
// o plano do mês chega por injeção (`planoDe`, que é plano.planoDoMes já com o estado certo).
import { totalSnap } from './patrimonio-calc.js';
import { ocorrencias } from './anuais-calc.js';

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
export const fechVazio = () => ({ vistos: [], planos: {}, aplicadas: [] });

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
