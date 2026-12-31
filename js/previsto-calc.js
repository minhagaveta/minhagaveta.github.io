// Cálculos de: saldo previsto (90 dias), "livre até o salário", previsão do mês, próximo passo do dia e gastos fora do normal.
// Puro (sem DOM), testável no Node. Tudo é calculado no aparelho a cada abertura: a projeção não é guardada nem vai para a nuvem.
// Não importa state.js nem finance.js (o estado importa este arquivo pelo extras-estado.js e viraria um ciclo).
// Valores sempre em centavos inteiros. Datas 'AAAA-MM-DD' no fuso do aparelho.
//
// Fontes (lidas em 31/12/2026):
// - Salário até o 5º dia útil do mês seguinte, sábado conta, domingo e feriado não: CLT, art. 459, §1º; IN SRT 1/1989, mantida pela IN MTP 2/2021 (Econet).
// - Vencimento em dia sem expediente bancário pode ser pago no próximo dia útil sem multa (Febraban, via Santander): datas-calc.vencimentoBancario.
// - Cheque especial: juros de no máximo 8% ao mês (Res. CMN 4.765/2019, art. 3º). IOF de 0,0082% ao dia mais 0,38% (Decreto 6.306/2007, art. 7º, I, a, 2, e §15).
import { somaDias, diasNoMes, diaSemana, vencimentoBancario } from './datas-calc.js';
import { previsao, prontos, encontraExtrato, parecido, proxima, ocorrencias as ocRegra } from './recorrentes-calc.js';
import { vencimentosConta } from './notificacoes-calc.js';
import { todasCompras, mapa, detectaParcela, faturaDaCompra } from './cartoes-calc.js';
import { ocorrencias as ocAnuais, dataVenc, contaLigada, hojeLocal } from './anuais-calc.js';
import { caixa } from './patrimonio-calc.js';
import { merchantKey } from './duplicados-calc.js';
import { separadoNoMes } from './metas-calc.js';

const RECEITA = '_receita', TRANSF = '_transf', INVEST = '_invest', ESPECIAIS = new Set([RECEITA, TRANSF, INVEST]);
const S = (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : '';
const V = v => Number.isSafeInteger(v) && v >= 0 && v < 1e12 ? v : 0;
const INT = (v, a, b, pad) => Number.isInteger(v) && v >= a && v <= b ? v : pad;
const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const plain = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// merchantKey com memória: o mesmo nome aparece em muitos lançamentos e a projeção roda a cada abertura.
const memo = new Map(), K = d => { let k = memo.get(d); if (k === undefined) { if (memo.size > 20000) memo.clear(); k = merchantKey(d); memo.set(d, k); } return k; };
export const hoje = hojeLocal;

/** Valores que a pessoa pode trocar na tela (ou que mudam com a lei). */
export const REGRAS = {
  dias: 90,
  taxaCheque: 800,        // pontos-base ao mês: 8% (teto legal do cheque especial, Res. CMN 4.765/2019). Seu banco pode cobrar menos.
  iofDia: 0.000082,       // 0,0082% ao dia (Decreto 6.306/2007, art. 7º, I, a, 2)
  iofFixo: 0.0038,        // 0,38% sobre o valor usado (art. 7º, §15)
  alertaDias: 7,          // negativo em até 7 dias vira o Próximo passo
  adiantamento: { dia: 20, pct: 40 }, // costume, não é lei (Serasa)
};

/* ---------- Estado ---------- */
export const previstoVazio = () => ({ salario: { regraId: '', adiantId: '', nenhum: false }, contas: [], ritmo: 'auto', colchao: 0, taxaCheque: REGRAS.taxaCheque, guardar: true, avisoSalario: false });
/**
 * Valida a chave `previsto`. salario: regras de "Lançamentos automáticos" que são o salário (regraId) e o adiantamento (adiantId);
 * nenhum = a pessoa disse que não tem salário fixo. contas: nomes das contas que entram (vazio = todas, menos cartões).
 * ritmo: 'auto' (pelo histórico), 'nenhum' ou centavos por mês. colchao: folga que fica sempre na conta. taxaCheque: pontos-base ao mês.
 */
export function normaliza(o) {
  const p = obj(obj(o).previsto), s = obj(p.salario), pad = previstoVazio();
  const contas = [...new Set((Array.isArray(p.contas) ? p.contas : []).map(c => S(c, 80)).filter(Boolean))].slice(0, 30);
  return { previsto: {
    salario: { regraId: S(s.regraId, 60), adiantId: S(s.adiantId, 60), nenhum: s.nenhum === true },
    contas, ritmo: p.ritmo === 'nenhum' ? 'nenhum' : Number.isSafeInteger(p.ritmo) && p.ritmo >= 0 && p.ritmo < 1e11 ? p.ritmo : 'auto',
    colchao: V(p.colchao), taxaCheque: INT(p.taxaCheque, 0, 3000, pad.taxaCheque), guardar: p.guardar !== false, avisoSalario: p.avisoSalario === true } };
}
const cfg = state => ({ ...previstoVazio(), ...obj(state.previsto), salario: { ...previstoVazio().salario, ...obj(obj(state.previsto).salario) } });

/* ---------- Datas e textos ---------- */
const dn = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5;
export const diasEntre = (a, b) => Math.round(dn(b) - dn(a));
const fimDoMes = d => `${d.slice(0, 7)}-${String(diasNoMes(+d.slice(0, 4), +d.slice(5, 7))).padStart(2, '0')}`;
const somaMes = (ym, k) => { const t = +ym.slice(0, 4) * 12 + +ym.slice(5, 7) - 1 + k; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`; };
const noMes = (ym, d) => `${ym}-${String(Math.min(d, diasNoMes(+ym.slice(0, 4), +ym.slice(5, 7)))).padStart(2, '0')}`;
const SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const nomeMes = ym => MESES[+ym.slice(5, 7) - 1];
/** "qui, 07/01" */
export const diaCurto = d => `${SEM[diaSemana(d)]}, ${d.slice(8, 10)}/${d.slice(5, 7)}`;
const NA = ['no domingo', 'na segunda', 'na terça', 'na quarta', 'na quinta', 'na sexta', 'no sábado'];
/** "hoje", "amanhã" ou "na sexta, 16/01". */
export const quando = (d, hj) => d === hj ? 'hoje' : d === somaDias(hj, 1) ? 'amanhã' : `${NA[diaSemana(d)]}, ${d.slice(8, 10)}/${d.slice(5, 7)}`;
const Mai = t => t[0].toUpperCase() + t.slice(1);
const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }), BRL0 = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
export const reais = c => BRL.format((c || 0) / 100).replace(/\u00a0/g, ' ').replace('-', '−');
export const reais0 = c => BRL0.format(Math.round((c || 0) / 100)).replace(/\u00a0/g, ' ').replace('-', '−');
const lista = a => a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a.at(-1);
export const mediana = a => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return Math.round(s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2); };

/* ---------- Peças ---------- */
const nomesCartoes = state => new Set([...(state.accounts || []).filter(a => a.type === 'cartao').map(a => a.name), ...Object.keys(state.cards || {})]);
const txDaRegra = state => new Set((state.recur?.done || []).map(x => x.tx).filter(Boolean));

/** Regras que são o salário: as escolhidas na tela ou, se ninguém escolheu, a maior receita mensal automática. */
export function regrasSalario(state, hj = hoje()) {
  const P = cfg(state), rules = (state.recur?.rules || []).filter(r => r.amount > 0 && proxima(r, somaDias(hj, -1)));
  if (P.salario.nenhum) return [];
  const por = id => id && rules.find(r => r.id === id);
  const main = por(P.salario.regraId);
  if (main) return [main, por(P.salario.adiantId)].filter(Boolean);
  const sal = r => /salari/.test(plain(r.desc)) ? 1 : 0;
  const cand = rules.filter(r => r.freq === 'mensal' && !r.parc && (r.cat === RECEITA || sal(r))).sort((a, b) => sal(b) - sal(a) || b.amount - a.amount);
  return cand.slice(0, 1);
}

/** Saldo de partida: a soma das contas escolhidas com saldo conhecido (extrato ou digitado) e a data mais antiga das bases. */
export function saldoBase(state, hj = hoje()) {
  const P = cfg(state), todas = caixa(state, hj), usa = P.contas.length ? todas.filter(c => P.contas.includes(c.conta)) : todas;
  const ok = usa.filter(c => c.valor !== null);
  if (!ok.length) return { valor: null, data: '', contas: usa.map(c => c.conta), conhecidas: [], semSaldo: usa.map(c => c.conta) };
  const data = ok.map(c => c.data).sort()[0];
  return { valor: ok.reduce((s, c) => s + c.valor, 0), data, dias: diasEntre(data, hj), contas: usa.map(c => c.conta), conhecidas: ok.map(c => c.conta), semSaldo: usa.filter(c => c.valor === null).map(c => c.conta) };
}

/** Gasto do dia a dia de um lançamento: não é receita, transferência, aplicação, parcela, nem veio de um lançamento automático. */
const variavel = (t, regra, nomesFixos) => { if (ESPECIAIS.has(t.cat) || regra.has(t.id) || detectaParcela(t.desc)) return false; const k = K(t.desc); return !nomesFixos.some(f => parecido(k, f)); };

/**
 * Ritmo do dia a dia: mediana dos 3 últimos meses fechados de (gasto − contas − automáticos − parcelas) ÷ dias do mês.
 * Sem mês fechado, usa o mês atual se já tiver 10 dias. A pessoa pode trocar por um valor por mês ou desligar.
 */
export function ritmo(state, hj = hoje()) {
  const P = cfg(state);
  if (P.ritmo === 'nenhum') return { dia: 0, mes: 0, fonte: 'nenhum', meses: 0 };
  if (Number.isSafeInteger(P.ritmo)) return { dia: Math.round(P.ritmo / 30), mes: P.ritmo, fonte: 'manual', meses: 0 };
  const ym = hj.slice(0, 7), regra = txDaRegra(state), fixos = nomesFixos(state);
  const por = new Map();
  for (const t of state.tx || []) { const m = t.date.slice(0, 7); if (m > ym || !variavel(t, regra, fixos)) continue; por.set(m, (por.get(m) || 0) - t.amount); }
  const fechados = [...por.keys()].filter(m => m < ym).sort().slice(-3);
  if (fechados.length) { const d = mediana(fechados.map(m => Math.max(0, por.get(m)) / diasNoMes(+m.slice(0, 4), +m.slice(5, 7)))); return { dia: d, mes: d * 30, fonte: 'auto', meses: fechados.length }; }
  const decorridos = +hj.slice(8, 10);
  if (decorridos >= 10 && por.has(ym)) { const d = Math.round(Math.max(0, por.get(ym)) / decorridos); return { dia: d, mes: d * 30, fonte: 'auto', meses: 0 }; }
  return { dia: 0, mes: 0, fonte: 'sem-historico', meses: 0 };
}
/** Nomes (chaves) das contas e dos lançamentos automáticos de saída: o que já entra como compromisso não conta no dia a dia. */
const nomesFixos = state => [...(state.bills || []).map(b => b.name), ...(state.recur?.rules || []).filter(r => r.amount < 0).map(r => r.desc)].map(K).filter(Boolean);

/** Saídas por mês, com a chave do nome, para achar contas já pagas e estimar as sem valor sem varrer tudo de novo. */
const saidasPorMes = tx => { const m = new Map(); for (const t of tx) if (t.amount < 0) { const ym = t.date.slice(0, 7); if (!m.has(ym)) m.set(ym, []); m.get(ym).push({ k: K(t.desc), v: -t.amount }); } return m; };
/** Valor de uma conta sem valor: mediana do que saiu com nome parecido nos últimos 4 meses. */
function valorEstimado(idx, nome, hj) {
  const k = K(nome), vs = []; if (!k) return 0;
  for (let i = -4; i <= 0; i++) for (const x of idx.get(somaMes(hj.slice(0, 7), i)) || []) if (parecido(x.k, k)) vs.push(x.v);
  return mediana(vs);
}
/** Já saiu no mês um lançamento com nome parecido (e valor perto, se a conta tem valor)? Então a conta já foi paga. */
const pagoNoMes = (idx, nome, ym, valor) => { const k = K(nome); return !!k && (idx.get(ym) || []).some(x => parecido(x.k, k) && (!valor || Math.abs(x.v - valor) <= Math.max(100, valor * 0.1))); };

/**
 * Tudo o que entra e sai do hoje até `dias` à frente, em ordem: [{ date, valor (+ entra, − sai), nome, tipo, tela, origem, atrasado, estimado }].
 * Junta contas a vencer, lançamentos automáticos (incluindo o salário), faturas dos cartões, despesas do ano e o "Guardar" do pague-se primeiro.
 * Saídas em fim de semana ou feriado bancário vão para o próximo dia útil bancário. O que já venceu e não foi pago entra hoje.
 * O que venceu até a data do saldo de partida (`desde`) já está nesse saldo, se foi pago: não entra de novo.
 * Também devolve o que não deu para contar: cartões sem as datas, contas sem valor e o salário que ainda não apareceu.
 */
export function eventos(state, hj = hoje(), dias = REGRAS.dias, desde = saldoBase(state, hj).data) {
  const ate = somaDias(hj, dias), P = cfg(state), cartoes = nomesCartoes(state), out = [], semData = new Set(), semValor = [], atrasados = [];
  const sal = regrasSalario(state, hj), salIds = new Set(sal.map(r => r.id));
  const add = e => { if (e.valor && e.date <= ate) out.push(e); };
  const saida = d => { const v = vencimentoBancario(d); return v < hj ? hj : v; };
  const chave = K, idx = saidasPorMes(state.tx || []);
  // 1. Lançamentos automáticos que já chegaram e não estão nos lançamentos (nem no extrato).
  const corte = desde && desde > somaDias(hj, -40) ? desde : somaDias(hj, -41), depoisDaBase = d => d > corte;
  const pend = encontraExtrato(state, prontos(state, hj).filter(i => depoisDaBase(i.date) || i.date === hj), chave).filter(i => !i.extrato);
  for (const i of pend) {
    if (i.amount > 0) { if (salIds.has(i.rule)) { if (i.date === hj) add({ date: hj, valor: i.amount, nome: i.desc, tipo: 'salario', tela: 'recorrentes', origem: i.rule }); else atrasados.push({ date: i.date, valor: i.amount, nome: i.desc, regra: i.rule }); } continue; }
    if (cartoes.has(i.account)) continue; // no cartão, aparece na fatura
    add({ date: hj, valor: i.amount, nome: i.desc, tipo: 'recorrente', tela: 'recorrentes', origem: i.rule, atrasado: i.date < hj });
  }
  // 2. Lançamentos automáticos que vêm por aí (os do mês atual que já vieram no extrato ficam de fora).
  const fut = previsao(state, hj, dias).itens, doMes = encontraExtrato(state, fut.filter(i => i.date.startsWith(hj.slice(0, 7))), chave);
  const jaVeio = new Set(doMes.filter(i => i.extrato).map(i => i.rule + i.date)), noCartao = [];
  for (const i of fut) {
    if (jaVeio.has(i.rule + i.date)) continue;
    if (i.amount < 0 && cartoes.has(i.account)) { noCartao.push(i); continue; }
    add({ date: i.amount < 0 ? saida(i.date) : i.date, valor: i.amount, nome: i.desc, tipo: salIds.has(i.rule) ? 'salario' : i.amount > 0 ? 'entrada' : 'recorrente', tela: 'recorrentes', origem: i.rule });
  }
  // 3. Contas a vencer (a mesma conta cadastrada também como automático conta uma vez só).
  const regrasSaida = (state.recur?.rules || []).filter(r => r.amount < 0).map(r => chave(r.desc));
  for (const b of state.bills || []) {
    if (regrasSaida.some(k => parecido(chave(b.name), k))) continue;
    const valor = b.amount || valorEstimado(idx, b.name, hj);
    const datas = [...vencimentosConta(b, somaDias(corte, 1), somaDias(hj, -1)).map(d => [d, true]), ...vencimentosConta(b, hj, ate).map(d => [d, false])];
    for (const [d, atr] of datas) {
      if (pagoNoMes(idx, b.name, d.slice(0, 7), b.amount)) continue;
      if (!valor) { semValor.push(b.name); continue; }
      add({ date: atr ? hj : saida(d), valor: -valor, nome: b.name, tipo: 'conta', tela: 'contas', origem: b.id, atrasado: atr, estimado: !b.amount });
    }
  }
  // 4. Despesas do ano (o mês que virou conta a vencer já entrou acima).
  for (const x of state.anuais?.list || []) for (const o of ocAnuais(x, hj.slice(0, 7), ate.slice(0, 7))) {
    const d = dataVenc(x, o.ym); if (d < hj || x.pagos.includes(o.ym) || contaLigada(state, x, o.ym) || pagoNoMes(idx, x.name, o.ym, o.value)) continue;
    add({ date: saida(d), valor: -o.value, nome: o.de > 1 ? `${x.name} (${o.parcela}/${o.de})` : x.name, tipo: 'anual', tela: 'anuais', origem: x.id });
  }
  // 5. Faturas dos cartões: o que já foi importado no ciclo, ou as parcelas, mais os automáticos no cartão.
  const compras = todasCompras(state), mp = mapa(compras, hj.slice(0, 7), Math.ceil(dias / 30) + 2);
  const ciclo = new Map(); for (const t of state.tx || []) if (t.importId && cartoes.has(t.account)) { const c = ciclo.get(t.importId); if (!c || t.date > c) ciclo.set(t.importId, t.date); }
  const pagamentos = (state.tx || []).filter(t => t.amount < 0 && t.cat === TRANSF && !cartoes.has(t.account) && /fatura|cartao|card/.test(plain(t.desc)));
  for (const nome of cartoes) {
    const c = state.cards?.[nome], temUso = (state.tx || []).some(t => t.account === nome) || compras.some(x => x.card === nome) || noCartao.some(i => i.account === nome);
    if (!c?.close || !c?.due) { if (temUso) semData.add(nome); continue; }
    const imp = new Map();
    for (const t of state.tx || []) if (t.account === nome && t.cat !== TRANSF) { const F = faturaDaCompra(t.importId && ciclo.get(t.importId) || t.date, c).vence.slice(0, 7); imp.set(F, (imp.get(F) || 0) - t.amount); }
    for (let k = 0; k <= Math.ceil(dias / 30) + 1; k++) {
      const F = somaMes(hj.slice(0, 7), k), vence = noMes(F, c.due), fecha = c.due > c.close ? noMes(F, c.close) : noMes(somaMes(F, -1), c.close);
      if (vence < hj || vence > ate) continue;
      const parc = mp.meses.find(m => m.ym === F)?.porCartao[nome] || 0, importado = Math.max(0, imp.get(F) || 0);
      const rec = noCartao.filter(i => i.account === nome && faturaDaCompra(i.date, c).vence.slice(0, 7) === F).reduce((s, i) => s - i.amount, 0);
      const total = Math.max(importado, parc) + rec; if (total <= 0) continue;
      const pago = pagamentos.some(t => t.date >= fecha && t.date <= somaDias(vence, 5) && (cartoes.size === 1 || plain(t.desc).split(/\W+/).some(w => w.length >= 4 && plain(nome).includes(w)) || Math.abs(-t.amount - total) <= Math.max(100, total * 0.05)));
      if (pago) continue;
      add({ date: saida(vence), valor: -total, nome: `Fatura ${nome}`, tipo: 'fatura', tela: 'cartoes', origem: nome, estimado: !importado });
    }
  }
  // 6. Pague-se primeiro: o valor do plano sai no dia do salário (se já não houver um automático de aplicação).
  const save = state.plan?.save || 0, main = sal[0];
  if (P.guardar && save > 0 && main && !(state.recur?.rules || []).some(r => r.amount < 0 && r.cat === INVEST))
    for (const o of ocRegra(main, somaDias(hj, 1), ate)) add({ date: o.date, valor: -save, nome: 'Guardar (pague-se primeiro)', tipo: 'guardar', tela: 'plano', origem: 'plano' });
  out.sort((a, b) => a.date.localeCompare(b.date) || b.valor - a.valor || a.nome.localeCompare(b.nome));
  return { itens: out, semData: [...semData], semValor: [...new Set(semValor)], atrasados };
}

/** Gasto do dia a dia já feito hoje nas contas (cartão de crédito fica de fora: sai na fatura). */
const gastoDeHoje = (state, hj) => { const regra = txDaRegra(state), fixos = nomesFixos(state), cart = nomesCartoes(state); return (state.tx || []).filter(t => t.date === hj && !cart.has(t.account) && variavel(t, regra, fixos)).reduce((s, t) => s - t.amount, 0); };

/** Próxima data do salário depois de hoje (a menor entre salário e adiantamento), ou '' sem salário. */
export function proximoSalario(state, hj = hoje()) {
  const ds = regrasSalario(state, hj).map(r => proxima(r, hj)).filter(Boolean).sort();
  return ds[0] || '';
}

/**
 * A projeção inteira. serie: [{ date, fixo (só os compromissos), ritmo (com o dia a dia), itens }] de hoje (índice 0) até `dias` à frente.
 * livre: quanto dá para gastar até o salário (ou até o fim do mês). negativo: primeiro dia abaixo de zero e o que pesa. mes: como o mês deve fechar.
 */
export function projecao(state, { hoje: hj = hoje(), dias = REGRAS.dias } = {}) {
  const P = cfg(state), base = saldoBase(state, hj), ev = eventos(state, hj, dias, base.data), rit = ritmo(state, hj), gHoje = gastoDeHoje(state, hj);
  const salario = proximoSalario(state, hj), alvo = salario || fimDoMes(hj), porDia = new Map();
  for (const e of ev.itens) { if (!porDia.has(e.date)) porDia.set(e.date, []); porDia.get(e.date).push(e); }
  const S0 = base.valor ?? 0, serie = [];
  let fx = S0, rt = S0;
  for (let i = 0; i <= dias; i++) {
    const d = somaDias(hj, i), its = porDia.get(d) || [], soma = its.reduce((s, e) => s + e.valor, 0);
    fx += soma; rt += soma - (i ? rit.dia : Math.max(0, rit.dia - gHoje));
    serie.push({ date: d, fixo: fx, ritmo: rt, itens: its });
  }
  const r = { hoje: hj, dias, base, temSaldo: base.valor !== null, eventos: ev.itens, semData: ev.semData, semValor: ev.semValor, atrasados: ev.atrasados, ritmo: rit, gastoHoje: gHoje, serie, salario, colchao: P.colchao };
  // Livre até o salário: S0 + outras entradas antes do dia − compromissos até o dia (inclusive) − colchão.
  const nDias = salario ? Math.max(1, diasEntre(hj, alvo)) : diasEntre(hj, alvo) + 1;
  const ateAlvo = ev.itens.filter(e => e.date < alvo || (e.date === alvo && e.tipo !== 'guardar')), entra = ateAlvo.filter(e => e.valor > 0 && e.date < alvo).reduce((s, e) => s + e.valor, 0), sai = ateAlvo.filter(e => e.valor < 0).reduce((s, e) => s - e.valor, 0);
  const livre = S0 + entra - sai - P.colchao, dia = livre > 0 ? Math.floor((livre + gHoje) / nDias) : 0;
  r.livre = { ate: alvo, salario: !!salario, dias: nDias, entra, sai, total: livre, porDia: Math.max(0, dia), falta: livre < 0 ? -livre : 0, hojeResta: livre > 0 ? Math.max(0, dia - gHoje) : 0, gastoHoje: gHoje };
  // Ponto mais baixo e primeiro dia negativo (só compromissos; e no ritmo de sempre).
  const baixo = serie.reduce((m, p) => p.fixo < m.fixo ? p : m, serie[0]), baixoR = serie.reduce((m, p) => p.ritmo < m.ritmo ? p : m, serie[0]);
  r.minimo = { date: baixo.date, valor: baixo.fixo }; r.minimoRitmo = { date: baixoR.date, valor: baixoR.ritmo };
  const neg = (k) => { const i = serie.findIndex(p => p[k] < 0); if (i < 0) return null; const p = serie[i];
    const vistos = new Set(), pesam = serie.slice(0, i + 1).flatMap(x => x.itens).filter(e => e.valor < 0).sort((a, b) => a.valor - b.valor).filter(e => !vistos.has(e.nome) && vistos.add(e.nome)).slice(0, 2);
    return { date: p.date, dias: i, valor: p[k], pesam }; };
  r.negativo = r.temSaldo ? neg('fixo') : null; r.negativoRitmo = r.temSaldo ? neg('ritmo') : null;
  r.custo = r.temSaldo ? custoNegativo(serie.map(p => p.fixo), P.taxaCheque) : { juros: 0, iof: 0, total: 0, dias: 0 };
  r.mes = previsaoMes(state, hj, ev.itens, rit, gHoje);
  return r;
}

/**
 * Custo estimado de ficar no cheque especial: juros = Σ |saldo negativo do dia| × taxa ÷ 30; IOF = Σ |saldo| × 0,0082% + 0,38% sobre o maior uso.
 * taxa em pontos-base ao mês (800 = 8%). Estimativa: o banco pode cobrar menos (veja o contrato).
 */
export function custoNegativo(saldos, taxa = REGRAS.taxaCheque) {
  let juros = 0, iofD = 0, maior = 0, dias = 0;
  for (const v of saldos) if (v < 0) { const a = -v; juros += a * taxa / 10000 / 30; iofD += a * REGRAS.iofDia; maior = Math.max(maior, a); dias++; }
  const iof = Math.round(iofD + maior * REGRAS.iofFixo);
  return { juros: Math.round(juros), iof, total: Math.round(juros) + iof, dias, maior };
}

/**
 * Como o mês deve fechar no ritmo de agora: (o que já entrou + o que ainda deve entrar) − (o que já saiu + contas e automáticos que faltam + o dia a dia dos dias que faltam).
 * Mesma conta da Visão geral: transferências e aplicações não são gasto; compras no cartão contam no dia da compra (a fatura não entra).
 */
export function previsaoMes(state, hj, itens, rit, gHoje = 0) {
  const ym = hj.slice(0, 7), fim = fimDoMes(hj);
  let entrou = 0, saiu = 0, n = 0;
  for (const t of state.tx || []) { if (!t.date.startsWith(ym)) continue; n++; if (t.cat === RECEITA) entrou += t.amount; else if (!ESPECIAIS.has(t.cat)) saiu -= t.amount; }
  if (!n && !itens.length && !rit.dia) return null;
  const regras = new Map((state.recur?.rules || []).map(r => [r.id, r])), doMes = itens.filter(e => e.date >= hj && e.date <= fim);
  const restoEntra = doMes.filter(e => e.valor > 0).reduce((s, e) => s + e.valor, 0);
  const gasto = e => e.valor < 0 && (e.tipo === 'conta' || e.tipo === 'anual' || (e.tipo === 'recorrente' && !ESPECIAIS.has(regras.get(e.origem)?.cat)));
  const restoSai = doMes.filter(gasto).reduce((s, e) => s - e.valor, 0), diasRestantes = diasEntre(hj, fim), diaADia = rit.dia * diasRestantes + Math.max(0, rit.dia - gHoje);
  const sobra = entrou + restoEntra - saiu - restoSai - diaADia;
  return { ym, entrou, saiu, restoEntra, restoSai, diaADia, diasRestantes, sobra };
}

/* ---------- Fora do normal ---------- */
/**
 * Gastos fora do normal no mês `ym`, para o Próximo passo e para outros módulos (contas que subiram, fechamento):
 * - tipo 'categoria': centro de custo bem acima da mediana dos meses anteriores (até 6, mínimo 2): pelo menos 30% e R$ 50 acima.
 *   No mês corrente, compara o que já foi com o mês inteiro de costume (se já passou, já está acima).
 * - tipo 'cobranca': cobrança que se repete uma vez por mês (mesmo nome em 3 dos meses anteriores, valor estável) e veio pelo menos 10% e R$ 3 mais cara.
 * Devolve a lista em ordem de diferença: [{ tipo, id|desc, nome, valor, habitual, dif, tx? }].
 */
export function foraDoNormal(state, ym) {
  const tx = state.tx || [], meses = [...new Set(tx.map(t => t.date.slice(0, 7)))].filter(m => m < ym).sort().slice(-6), out = [];
  if (meses.length >= 2) {
    const por = new Map(), atual = {};
    for (const t of tx) { if (ESPECIAIS.has(t.cat)) continue; const m = t.date.slice(0, 7); if (m === ym) atual[t.cat] = (atual[t.cat] || 0) - t.amount; else if (meses.includes(m)) { const o = por.get(m) || {}; o[t.cat] = (o[t.cat] || 0) - t.amount; por.set(m, o); } }
    const nomes = Object.fromEntries((state.centers || []).map(c => [c.id, c.name]));
    for (const [id, v] of Object.entries(atual)) {
      const med = mediana(meses.map(m => por.get(m)?.[id] || 0)), dif = v - med;
      if (med > 0 && dif >= 5000 && v >= med * 1.3) out.push({ tipo: 'categoria', id, nome: nomes[id] || 'Outros', valor: v, habitual: med, dif });
    }
  }
  // Cobranças que se repetem e vieram mais caras.
  const ant = meses.slice(-6), grupos = new Map();
  for (const t of tx) {
    if (t.amount >= 0 || ESPECIAIS.has(t.cat) || detectaParcela(t.desc)) continue;
    const m = t.date.slice(0, 7); if (m !== ym && !ant.includes(m)) continue;
    const k = K(t.desc); if (!k) continue;
    if (!grupos.has(k)) grupos.set(k, { meses: new Map(), atual: [] });
    const g = grupos.get(k); if (m === ym) g.atual.push(t); else g.meses.set(m, [...(g.meses.get(m) || []), -t.amount]);
  }
  for (const [, g] of grupos) {
    if (g.meses.size < 3 || g.atual.length !== 1 || [...g.meses.values()].some(v => v.length > 1)) continue; // uma por mês, como assinatura e conta
    const vs = [...g.meses.values()].map(v => v[0]), hab = mediana(vs);
    if (!hab || Math.max(...vs) > Math.min(...vs) * 1.3) continue; // valor que muda muito (mercado, posto) não é cobrança fixa
    const t = g.atual.sort((a, b) => a.amount - b.amount)[0], v = -t.amount, dif = v - hab;
    if (dif >= 300 && v >= hab * 1.1) out.push({ tipo: 'cobranca', desc: t.desc, nome: t.desc, valor: v, habitual: hab, dif, tx: t.id, date: t.date });
  }
  return out.sort((a, b) => b.dif - a.dif);
}

/* ---------- Próximo passo do dia ---------- */
/**
 * Candidatos ao Próximo passo, com prioridade (menor = mais urgente). A Visão geral mistura com os avisos dos outros módulos
 * (contas atrasadas ou vencendo = 20; lançamentos para revisar = 45; os demais = 50). Cada um: { prio, id, texto, botao, tela, params?, filtro? }.
 * 10 negativo em até 7 dias · 30 salário que não apareceu · 40 dia a dia da semana acima do ritmo · 41-42 gasto fora do normal ·
 * 47 guardar o que sobrou no mês passado · 48 conferir o saldo (base com mais de 7 dias).
 */
export function candidatos(state, hj = hoje(), pr = projecao(state, { hoje: hj })) {
  const out = [], ym = hj.slice(0, 7);
  if (pr.temSaldo) {
    if (pr.base.valor < 0) out.push({ prio: 10, id: 'negativo-hoje', texto: `Sua conta está negativa hoje (${reais(pr.base.valor)}). O cheque especial cobra juros por dia.`, botao: 'Ver o saldo previsto', tela: 'previsto' });
    else if (pr.negativo && pr.negativo.dias <= REGRAS.alertaDias) out.push({ prio: 10, id: 'negativo', texto: `${Mai(quando(pr.negativo.date, hj))} seu saldo pode ficar ${reais(-pr.negativo.valor)} negativo.${pr.negativo.pesam.length ? ` Pesam: ${lista(pr.negativo.pesam.map(e => e.nome))}.` : ''}`, botao: 'Ver o que pesa', tela: 'previsto' });
    else if (pr.negativoRitmo && pr.negativoRitmo.dias <= REGRAS.alertaDias && pr.negativoRitmo.dias > 0) out.push({ prio: 10, id: 'negativo-ritmo', texto: `No ritmo de gastos de sempre, seu saldo pode ficar negativo ${quando(pr.negativoRitmo.date, hj)}.`, botao: 'Ver o saldo previsto', tela: 'previsto' });
  }
  const atr = pr.atrasados.filter(a => diasEntre(a.date, hj) >= 1 && diasEntre(a.date, hj) <= 15 && (!pr.base.data || a.date > pr.base.data)).sort((a, b) => b.date.localeCompare(a.date))[0];
  if (atr) out.push({ prio: 30, id: 'salario', texto: `Seu ${plain(atr.nome).includes('salari') ? 'salário' : `${atr.nome}`} previsto para ${diaCurto(atr.date)} ainda não apareceu nos lançamentos. Enquanto isso, ele fica fora da previsão.`, botao: 'Conferir', tela: 'recorrentes' });
  // Dia a dia da última semana acima do ritmo.
  if (pr.ritmo.dia > 0 && pr.ritmo.fonte === 'auto') {
    const regra = txDaRegra(state), fixos = nomesFixos(state), de = somaDias(hj, -6);
    const sem = (state.tx || []).filter(t => t.date >= de && t.date <= hj && variavel(t, regra, fixos)).reduce((s, t) => s - t.amount, 0), esperado = pr.ritmo.dia * 7;
    if (sem - esperado >= 5000 && sem >= esperado * 1.3) out.push({ prio: 40, id: 'semana', texto: `Nos últimos 7 dias você gastou ${reais0(sem)} no dia a dia, ${reais0(sem - esperado)} acima do seu ritmo de sempre.`, botao: 'Ver lançamentos', tela: 'lancamentos' });
  }
  const fn = foraDoNormal(state, ym), cat = fn.find(x => x.tipo === 'categoria'), cob = fn.find(x => x.tipo === 'cobranca');
  if (cat) out.push({ prio: 41, id: 'fora-' + cat.id, texto: `${cat.nome}: ${reais0(cat.valor)} em ${nomeMes(ym)}, bem acima do seu normal (${reais0(cat.habitual)} por mês).`, botao: 'Ver lançamentos', tela: 'lancamentos', filtro: cat.id });
  if (cob) out.push({ prio: 42, id: 'cobranca', texto: `${cob.desc} veio ${reais(cob.dif)} mais cara que o de costume (${reais(cob.habitual)}).`, botao: 'Ver o lançamento', tela: 'lancamentos', params: { busca: cob.desc, destaque: cob.tx } });
  // Guardar o que sobrou no mês passado (nos primeiros 10 dias, se nada foi separado ainda e o saldo não aperta).
  const ant = somaMes(ym, -1);
  if (+hj.slice(8, 10) <= 10 && !(pr.negativo && pr.negativo.dias <= 30)) {
    let e = 0, g = 0; for (const t of state.tx || []) { if (!t.date.startsWith(ant)) continue; if (t.cat === RECEITA) e += t.amount; else if (!ESPECIAIS.has(t.cat)) g -= t.amount; }
    const sobrou = e - g;
    if (e > 0 && sobrou >= 5000 && separadoNoMes(state, ym).total === 0 && separadoNoMes(state, ant).total < sobrou / 2)
      out.push({ prio: 47, id: 'guardar', texto: `Sobraram ${reais0(sobrou)} em ${nomeMes(ant)}. Separe uma parte numa caixinha antes que ela se misture com os gastos.`, botao: 'Abrir caixinhas', tela: 'metas' });
  }
  if (pr.temSaldo && pr.base.dias > 7) out.push({ prio: 48, id: 'saldo', texto: `O saldo usado na previsão é de ${pr.base.data.slice(8, 10)}/${pr.base.data.slice(5, 7)}. Confira o saldo de hoje para a conta sair certa.`, botao: 'Atualizar o saldo', tela: 'previsto' });
  return out.sort((a, b) => a.prio - b.prio);
}

/* ---------- Avisos do aparelho (tipo 'saldo', vira 'conta' no servidor) ---------- */
/**
 * Lembretes entre `de` e `ate` para o aviso do aparelho: { data, prio, titulo, texto, tela, tag, tipo }.
 * 1. Três dias antes de o saldo ficar negativo (ou hoje, se faltar menos): uma vez por data de virada (a tag leva a data).
 * 2. Opcional (desligado de início): no dia do salário, quanto fica livre por dia até o próximo.
 * No modo discreto, sem valores.
 */
export function lembretes(state, de, ate, { discreto = false, hoje: hj = hoje(), pr = projecao(state, { hoje: hj }) } = {}) {
  const out = [], P = cfg(state), add = (data, prio, titulo, texto, tag) => { if (data >= de && data <= ate) out.push({ data, prio, titulo, texto, tela: 'previsto', tag: 'saldo-' + tag, tipo: 'saldo' }); };
  const n = pr.negativo;
  if (n && n.dias > 0) { const quando = n.dias <= 3 ? hj : somaDias(n.date, -3), faltam = diasEntre(quando, n.date);
    add(quando, 1, 'Saldo previsto', discreto ? 'Seu saldo pode ficar negativo nos próximos dias. Abra a Gaveta para ver.' : faltam ? `Seu saldo pode ficar negativo em ${faltam} ${faltam === 1 ? 'dia' : 'dias'} (${diaCurto(n.date)}).` : 'Seu saldo pode ficar negativo hoje.', `neg-${n.date}`); }
  if (P.avisoSalario && pr.temSaldo) {
    const sal = regrasSalario(state, hj)[0];
    if (sal) for (const o of ocRegra(sal, somaDias(hj, 1), somaDias(hj, pr.dias))) {
      // Livre do dia do salário até o próximo: saldo no dia do próximo (sem as entradas desse dia) − colchão, dividido pelos dias.
      const i = diasEntre(hj, o.date), prox = proxima(sal, o.date), j = prox ? diasEntre(hj, prox) : -1;
      if (j < 0 || j > pr.dias) continue;
      const antes = pr.serie[j].fixo - pr.serie[j].itens.filter(e => e.valor > 0).reduce((s, e) => s + e.valor, 0) - P.colchao, por = Math.max(0, Math.floor(antes / Math.max(1, j - i)));
      add(o.date, 3, 'Salário previsto hoje', discreto ? 'Salário previsto hoje. Veja na Gaveta quanto fica livre por dia.' : `Salário previsto hoje. Livre até o próximo: ${reais0(por)} por dia.`, `sal-${o.date}`);
    }
  }
  return out;
}

/** Ajuda para a tela de salário: cria (ou atualiza) as regras do salário e do adiantamento em "Lançamentos automáticos". */
export function regrasDoSalario({ valor, quando = 'util', n = 5, dia = 5, adiant = null, start, account = '', desc = 'Salário' }) {
  const util = quando === 'util' ? n : quando === 'ultimoUtil' ? -1 : 0;
  if (!adiant) return [{ desc, amount: valor, cat: RECEITA, freq: 'mensal', day: dia || 5, util, start, account }];
  const parte = Math.round(valor * adiant.pct / 100);
  return [{ desc, amount: valor - parte, cat: RECEITA, freq: 'mensal', day: dia || 5, util, start, account },
    { desc: `${desc} (adiantamento)`, amount: parte, cat: RECEITA, freq: 'mensal', day: adiant.dia, util: 0, start, account }];
}
