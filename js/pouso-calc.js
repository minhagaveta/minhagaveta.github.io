// "Se eu perder o emprego" (pista de pouso): quantos meses a pessoa aguenta sem salário, somando reserva, rescisão, saque do FGTS
// e seguro-desemprego contra o gasto do mês, mês a mês; e o "modo crise", que corta o não essencial. Puro (sem DOM), testável no Node.
// Valores em CENTAVOS; datas 'AAAA-MM-DD'; meses 'AAAA-MM'. Tudo é estimativa: o direito de cada um se confere na Carteira de Trabalho Digital e no app FGTS.
import { rescisao, tabela, TIPOS as TIPOS_SAIDA, somaDias } from './clt-calc.js';
import { ehData } from './datas-calc.js';
import { reserva, centrosEssenciais, gastoEssencial, hojeLocal } from './metas-calc.js';
import { todasCompras, mapa, detectaParcela } from './cartoes-calc.js';
import { ocorrencias } from './anuais-calc.js';

export { hojeLocal };
export const TETO_MESES = 36, MAX_EXTRAS = 10;
export const MODOS = ['simula', 'real'], ANIV = ['sim', 'nao', '?'];
export const TIPOS = TIPOS_SAIDA;
const RECEITA = '_receita', TRANSF = '_transf', INVEST = '_invest';

/* ---------- Estado (chave `pouso`) ---------- */
const O = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const V = v => Number.isSafeInteger(v) && v >= 0 && v < 1e11 ? v : 0;
const D = v => ehData(v) ? v : '';
const YM = v => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v) ? v : '';
const S = (v, n = 40) => typeof v === 'string' ? v.trim().slice(0, n) : '';
const INT = (v, a, b, pad) => Number.isInteger(v) && v >= a && v <= b ? v : pad;
const CID = v => typeof v === 'string' && /^[a-z0-9][a-z0-9_-]{0,59}$/i.test(v) && !v.startsWith('_') ? v : '';
export const criseVazia = () => ({ ativo: false, desde: '', cortes: [] });
export const pousoVazio = () => ({ modo: 'simula', tipo: 'semJusta', admissao: '', saida: '', fgts: 0, aniv: '?', retornoPedido: '', antecipou: false, alienado: 0, mesAniv: 0,
  pedido: 1, outrosMeses: 0, media3: 0, outraRenda: false, renda: 0, essencialManual: 0, normalManual: 0, seguroMes2: false, extras: [], crise: criseVazia(), upd: '' });
/** Valida a chave `pouso`. `crise` = { ativo, desde, cortes }: cortes são os centros não essenciais que o plano do mês zera enquanto o modo crise estiver ligado. */
export function normaliza(o) {
  const x = O(O(o).pouso), out = pousoVazio();
  if (x.demo === true) return { pouso: out }; // dado de demonstração não fica
  out.modo = MODOS.includes(x.modo) ? x.modo : 'simula';
  out.tipo = TIPOS_SAIDA[x.tipo] ? x.tipo : 'semJusta';
  out.admissao = D(x.admissao); out.saida = D(x.saida); if (out.admissao && out.saida && out.saida < out.admissao) out.saida = '';
  out.fgts = V(x.fgts); out.aniv = ANIV.includes(x.aniv) ? x.aniv : '?'; out.retornoPedido = YM(x.retornoPedido);
  out.antecipou = x.antecipou === true; out.alienado = V(x.alienado); out.mesAniv = INT(x.mesAniv, 0, 12, 0);
  out.pedido = INT(x.pedido, 1, 3, 1); out.outrosMeses = INT(x.outrosMeses, 0, 36, 0); out.media3 = V(x.media3);
  out.outraRenda = x.outraRenda === true; out.renda = V(x.renda); out.essencialManual = V(x.essencialManual); out.normalManual = V(x.normalManual); out.seguroMes2 = x.seguroMes2 === true;
  out.extras = (Array.isArray(x.extras) ? x.extras : []).map(e => ({ nome: S(O(e).nome, 40), valor: V(O(e).valor) })).filter(e => e.nome && e.valor > 0).slice(0, MAX_EXTRAS);
  const c = O(x.crise);
  out.crise = { ativo: c.ativo === true, desde: c.ativo === true ? D(c.desde) : '', cortes: c.ativo === true ? [...new Set((Array.isArray(c.cortes) ? c.cortes : []).map(CID).filter(Boolean))].slice(0, 40) : [] };
  out.upd = D(x.upd);
  return { pouso: out };
}

/* ---------- Datas ---------- */
const ym = d => d.slice(0, 7);
export const somaMes = (m, n) => { const t = +m.slice(0, 4) * 12 + +m.slice(5, 7) - 1 + n; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`; };
const difMes = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7));
const diasNoMes = m => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).getUTCDate();
/** Meses com salário entre a admissão e a saída, contando só os últimos `janela` meses até a saída: mês com 15 dias ou mais de trabalho conta. */
export function mesesComSalario(admissao, saida, janela = 36) {
  if (!ehData(admissao) || !ehData(saida) || saida < admissao) return 0;
  const fim = ym(saida), ini = somaMes(fim, -(janela - 1)); let n = 0;
  for (let m = ym(admissao) > ini ? ym(admissao) : ini; m <= fim; m = somaMes(m, 1)) {
    const de = m === ym(admissao) ? +admissao.slice(8, 10) : 1, ate = m === fim ? +saida.slice(8, 10) : diasNoMes(m);
    if (ate - de + 1 >= 15) n++;
  }
  return n;
}

/* ---------- Seguro-desemprego ---------- */
/** Valor da parcela pela média dos 3 últimos salários, com a tabela do ano (piso de 1 salário mínimo, teto da tabela). */
export function valorSeguro(media, T = tabela()) {
  const S = T.seguro; if (!(media > 0) || !S) return { valor: 0, provisorio: !!T.provisorio };
  let v = S.teto;
  for (const [lim, pct, ini, base] of S.faixas) if (media <= lim) { v = Math.round(base + (media - ini) * pct / 100); break; }
  return { valor: Math.max(T.salarioMinimo, Math.min(S.teto, v)), piso: T.salarioMinimo, teto: S.teto, provisorio: !!(S.provisorio || T.outroAno) };
}
/**
 * Quantas parcelas (Lei 7.998, arts. 3º e 4º). m: meses com salário nos últimos 36; m18, m12, m6: nos últimos 18, 12 e 6.
 * 1º pedido: 12 dos últimos 18 (12–23 → 4, 24+ → 5). 2º: 9 dos últimos 12 (9–11 → 3, 12–23 → 4, 24+ → 5). 3º em diante: os 6 meses antes da dispensa (6–11 → 3, 12–23 → 4, 24+ → 5).
 */
export function parcelasSeguro({ pedido = 1, m = 0, m18 = Math.min(18, m), m12 = Math.min(12, m), m6 = Math.min(6, m) }) {
  const faixa = (n, min3) => n >= 24 ? 5 : n >= 12 ? 4 : n >= min3 ? 3 : 0;
  if (pedido <= 1) return m18 >= 12 ? { n: faixa(m, 99), elegivel: true } : { n: 0, elegivel: false, motivo: `No 1º pedido é preciso ter recebido salário em 12 dos últimos 18 meses; pelas datas, são ${m18}.` };
  if (pedido === 2) return m12 >= 9 ? { n: faixa(m, 9), elegivel: true } : { n: 0, elegivel: false, motivo: `No 2º pedido é preciso ter recebido salário em 9 dos últimos 12 meses; pelas datas, são ${m12}.` };
  return m6 >= 6 ? { n: faixa(m, 6), elegivel: true } : { n: 0, elegivel: false, motivo: 'Do 3º pedido em diante é preciso ter recebido salário em cada um dos 6 meses antes da dispensa.' };
}
/** Seguro desta saída: tipo, renda própria, tempo de trabalho e valor. */
export function seguro(p, salarioMedio, T = tabela()) {
  if (p.tipo !== 'semJusta') return { n: 0, valor: 0, total: 0, elegivel: false, motivo: { pedido: 'Quem pede demissão não tem seguro-desemprego.', acordo: 'No acordo (art. 484-A da CLT) não há seguro-desemprego.', justa: 'Na justa causa não há seguro-desemprego.', experiencia: 'No fim do contrato de experiência no prazo não há seguro-desemprego.' }[p.tipo] };
  if (p.outraRenda) return { n: 0, valor: 0, total: 0, elegivel: false, motivo: 'Com outra renda própria (como aposentadoria ou outro emprego), o seguro-desemprego não é pago.' };
  if (!p.admissao || !p.saida) return { n: 0, valor: 0, total: 0, elegivel: false, motivo: 'Informe a data de admissão para ver o seguro-desemprego.' };
  // Outros empregos nos últimos 36 meses: a conta supõe que vieram logo antes deste (o caso mais comum).
  const out = p.outrosMeses || 0, em = j => { const a = mesesComSalario(p.admissao, p.saida, j); return Math.min(j, a + out); };
  const m = em(36), pr = parcelasSeguro({ pedido: p.pedido, m, m18: em(18), m12: em(12), m6: em(6) });
  const v = valorSeguro(p.media3 > 0 ? p.media3 : salarioMedio, T);
  return { ...pr, meses: m, valor: pr.n ? v.valor : 0, total: pr.n * v.valor, provisorio: v.provisorio, media: p.media3 > 0 ? p.media3 : salarioMedio };
}

/* ---------- FGTS ---------- */
/** Saque-aniversário (Anexo da Lei 8.036): alíquota sobre o saldo + parcela adicional. */
export const ANEXO = [[50000, 50, 0], [100000, 40, 5000], [500000, 30, 15000], [1000000, 20, 65000], [1500000, 15, 115000], [2000000, 10, 190000], [Infinity, 5, 290000]];
export const saqueAnual = saldo => { if (!(saldo > 0)) return 0; const [, pct, add] = ANEXO.find(([lim]) => saldo <= lim); return Math.round(saldo * pct / 100) + add; };
/** Regra do FGTS na saída: 'aniversario' só se optou e o pedido de volta ao saque-rescisão ainda não valeu (vale no 1º dia do 25º mês depois do pedido). */
export function regraFgts(p) {
  if (p.aniv !== 'sim') return 'rescisao';
  if (p.retornoPedido && p.saida && somaMes(p.retornoPedido, 24) < ym(p.saida)) return 'rescisao';
  return 'aniversario';
}
/** Quanto do FGTS entra no mês da saída e quanto fica preso na conta. r: resultado de rescisao(). */
export function fgtsNaSaida(p, r) {
  if (!r) return { agora: 0, retido: p.fgts || 0, regra: regraFgts(p), multa: 0 };
  const regra = regraFgts(p), conta = r.fgts.saldo + r.fgts.deposito;
  if (regra === 'aniversario') return { agora: r.fgts.multa, retido: conta, regra, multa: r.fgts.multa, seRescisao: r.fgts.saque };
  const agora = r.fgts.saque;
  return { agora, retido: Math.max(0, conta - (agora - r.fgts.multa)), regra, multa: r.fgts.multa, seAniversario: r.fgts.multa };
}

/* ---------- Gastos do mês ---------- */
const centrosDeGasto = s => (s.centers || []).map(c => c.id).filter(c => ![RECEITA, TRANSF, INVEST].includes(c));
/** Mediana mensal de um centro (últimos 6 meses fechados). */
const medianaCentro = (s, c, hoje) => gastoEssencial(s, [c], hoje).valor;
/** Centros essenciais e os que seriam cortados no modo crise, com a mediana de cada um. */
export function cortes(state, hoje = hojeLocal()) {
  const ess = new Set(centrosEssenciais(state)), nome = id => (state.centers || []).find(c => c.id === id)?.name || id;
  const todos = centrosDeGasto(state).map(id => ({ id, nome: nome(id), valor: medianaCentro(state, id, hoje) }));
  const essenciais = todos.filter(c => ess.has(c.id)), cortados = todos.filter(c => !ess.has(c.id));
  return { essenciais, cortados, economia: cortados.reduce((a, c) => a + c.valor, 0), ids: cortados.map(c => c.id) };
}
/** Parcelas de cartão do mês que o gasto essencial não cobre: as digitadas à mão (sem centro) e as das faturas em centro não essencial. */
function parcelasNaoEssenciais(state, ini, meses) {
  const ess = new Set(centrosEssenciais(state)), catDe = new Map();
  for (const t of state.tx || []) { if (t.amount >= 0) continue; const p = detectaParcela(t.desc); if (p) catDe.set(`${t.account}|${p.base}|${p.y}|${-t.amount}`, t.cat); }
  const lista = todasCompras(state).filter(c => c.origem !== 'fatura' || !ess.has(catDe.get(c.id.replace(/^fat:/, '').replace(/\|\d+$/, ''))));
  return mapa(lista, ini, meses).meses.map(m => m.total);
}
/**
 * Gasto de cada mês da pista. Normal: gasto típico de todos os centros (ou o digitado). Crise: essencial + mínimo das dívidas + despesas do ano do mês
 * + parcelas de cartão que o essencial não cobre. Devolve { porMes(i), normal, essencial, dividas, origem, semExtrato }.
 */
export function gastos(state, p, ini, meses = TETO_MESES, hoje = hojeLocal(), faixa) {
  const R = reserva(state, faixa, hoje), essencial = p.essencialManual > 0 ? p.essencialManual : R.essencial;
  const total = gastoEssencial(state, centrosDeGasto(state), hoje).valor, normal = p.normalManual > 0 ? p.normalManual : total > 0 ? total : essencial;
  const dividas = (state.tools?.debts || []).filter(d => d.balance > 0 && !d.quitada).reduce((a, d) => a + (d.min || 0), 0);
  const anuais = Array.from({ length: meses }, (_, i) => { const m = somaMes(ini, i); return (state.anuais?.list || []).reduce((a, x) => a + ocorrencias(x, m, m).reduce((b, o) => b + o.value, 0), 0); });
  const parcelas = parcelasNaoEssenciais(state, ini, meses);
  return { normal, essencial, dividas, anuais, parcelas, origem: p.essencialManual > 0 ? 'manual' : R.origem, semExtrato: !(total > 0) && !(p.normalManual > 0),
    porMes: (i, crise) => crise ? essencial + dividas + (anuais[i] || 0) + (parcelas[i] || 0) : normal + (anuais[i] || 0) };
}

/* ---------- Pista mês a mês ---------- */
/**
 * Quantos meses o dinheiro dura. Mês 0 = mês da saída (entra a rescisão e o saque do FGTS). A partir do mês 1, entram seguro, saque-aniversário e outra renda, e sai o gasto do mês.
 * Devolve { meses (com fração), teto, acaba ('AAAA-MM'), linhas: [{ ym, entra, sai, caixa }], entradas, gasto, precisaGasto, provisorio }.
 */
export function pista(state, p, { hoje = hojeLocal(), crise = false, faixa, T } = {}) {
  const c = state.clt || {}, saida = p.saida || hoje, ini = somaMes(ym(saida), 1), Tab = T || tabela(+saida.slice(0, 4));
  const salario = c.salario || 0, media = c.media || 0;
  let resc = null, erroResc = '';
  if (salario > 0 && p.admissao) { try { resc = rescisao({ tipo: p.tipo, admissao: p.admissao, saida, salario, media, aviso: 'indenizado', fgts: p.fgts || 0, dependentes: c.dependentes || 0 }, Tab); } catch (e) { erroResc = e.message; } }
  const fg = fgtsNaSaida({ ...p, saida }, resc), seg = seguro({ ...p, saida }, salario + media, Tab), G = gastos(state, p, ini, TETO_MESES, hoje, faixa);
  const R = reserva(state, faixa, hoje), extras = (p.extras || []).reduce((a, e) => a + e.valor, 0);
  const entradas = { reserva: R.tem, extras, rescisao: resc ? resc.liquido : 0, fgts: fg.agora, seguro: seg, renda: p.renda || 0, saqueAnual: [] };
  const base = { entradas, fgts: fg, rescisao: resc, erroResc, gasto: G, provisorio: !!(Tab.provisorio || seg.provisorio), saida, ini };
  if (!(G.porMes(0, crise) > 0)) return { ...base, precisaGasto: true, meses: 0, teto: false, linhas: [], acaba: '' };
  const mesAniv = p.mesAniv || state.esquecido?.perfil?.mesNasc || 0, ini1 = p.seguroMes2 ? 2 : 1;
  let caixa = R.tem + extras + entradas.rescisao + fg.agora, retido = fg.retido, meses = TETO_MESES, teto = true;
  const linhas = [{ ym: ym(saida), entra: entradas.rescisao + fg.agora, sai: 0, caixa }];
  for (let i = 1; i <= TETO_MESES; i++) {
    const m = somaMes(ym(saida), i); let entra = entradas.renda;
    if (seg.n && i >= ini1 && i < ini1 + seg.n) entra += seg.valor;
    if (fg.regra === 'aniversario' && mesAniv && +m.slice(5, 7) === mesAniv && retido > 0) {
      // Com a antecipação, a parte do saque que está com o banco não chega à pessoa (saldo todo comprometido: nada).
      const v = p.antecipou && (p.alienado || 0) >= retido ? 0 : Math.max(0, saqueAnual(retido) - (p.antecipou ? p.alienado || 0 : 0));
      if (v > 0) { entra += v; retido -= v; entradas.saqueAnual.push({ ym: m, valor: v }); }
    }
    const sai = G.porMes(i - 1, crise), antes = caixa; caixa = caixa + entra - sai;
    linhas.push({ ym: m, entra, sai, caixa });
    if (caixa < 0) { meses = i - 1 + Math.max(0, Math.min(1, (antes + entra) / sai)); teto = false; break; }
  }
  return { ...base, meses, teto, linhas, acaba: teto ? '' : somaMes(ym(saida), Math.max(1, Math.ceil(meses))), precisaGasto: false };
}
/** As duas pistas: normal e com o modo crise (só o essencial), e os meses ganhos com o corte. */
export function comparar(state, p, op = {}) {
  const normal = pista(state, p, { ...op, crise: false }), crise = pista(state, p, { ...op, crise: true });
  return { normal, crise, ganho: normal.precisaGasto || crise.precisaGasto ? 0 : Math.max(0, crise.meses - normal.meses) };
}
/** "7 meses", "7 meses e meio", "mais de 3 anos". */
export function frasePista(x) {
  if (x.teto) return 'mais de 3 anos';
  const m = Math.floor(x.meses), f = x.meses - m;
  if (m === 0) return f >= 0.5 ? 'menos de um mês (cerca de meio mês)' : 'menos de meio mês';
  return `${m} ${m === 1 ? 'mês' : 'meses'}${f >= 0.75 ? ' (quase ' + (m + 1) + ')' : f >= 0.4 ? ' e meio' : ''}`;
}

/* ---------- Modo crise ---------- */
/** Liga o modo crise guardando os centros cortados. O plano do mês lê state.pouso.crise. Não apaga nada do plano. */
export function ligarCrise(state, hoje = hojeLocal()) {
  const p = state.pouso ||= pousoVazio();
  p.crise = { ativo: true, desde: hoje, cortes: cortes(state, hoje).ids };
  return p.crise;
}
export function desligarCrise(state) { const p = state.pouso ||= pousoVazio(); p.crise = criseVazia(); return p.crise; }

/* ---------- Lembretes do aparelho (tipo 'pouso') ---------- */
/**
 * Só no modo "Aconteceu" com a data de saída: 7º dia (já dá para pedir o seguro), 10º dia (prazo da rescisão), 100º dia (faltam 20 dias para o prazo do seguro).
 * No modo crise, um por mês para revisar a pista; com saque-aniversário, o começo da janela de 3 meses. Cada um: { tipo, data, titulo, texto, tela, tag }.
 */
export function lembretes(state, de, ate, { discreto = false, hoje = hojeLocal() } = {}) {
  const p = state?.pouso, out = []; if (!p) return out;
  const add = (data, titulo, texto, tag) => { if (data >= de && data <= ate) out.push({ tipo: 'pouso', data, titulo, texto, tela: 'pouso', tag: 'pouso-' + tag }); };
  if (p.modo === 'real' && p.saida) {
    const sg = seguro(p, (state.clt?.salario || 0) + (state.clt?.media || 0), tabela(+p.saida.slice(0, 4)));
    if (sg.n) {
      add(somaDias(p.saida, 7), 'Seguro-desemprego', 'Já dá para pedir o seguro-desemprego na Carteira de Trabalho Digital ou no gov.br.', `seguro7-${p.saida}`);
      add(somaDias(p.saida, 100), 'Seguro-desemprego', 'Faltam 20 dias para o fim do prazo de pedir o seguro-desemprego (120 dias depois da saída).', `seguro100-${p.saida}`);
    }
    add(somaDias(p.saida, 10), 'Rescisão', 'Hoje acaba o prazo de 10 dias para a empresa pagar a rescisão. O dinheiro já caiu?', `resc-${p.saida}`);
    const mesAniv = p.mesAniv || state.esquecido?.perfil?.mesNasc || 0;
    if (regraFgts(p) === 'aniversario' && mesAniv) for (let a = +de.slice(0, 4); a <= +ate.slice(0, 4); a++) {
      const d = `${a}-${String(mesAniv).padStart(2, '0')}-01`; if (d > p.saida) add(d, 'FGTS', 'Começou a janela de 3 meses do seu saque-aniversário do FGTS. Veja o valor no app FGTS.', `aniv-${a}`);
    }
  }
  if (p.crise?.ativo && p.crise.desde) {
    let texto = 'Quer revisar a sua pista de pouso?';
    if (!discreto) { try { const x = pista(state, p, { hoje, crise: true }); if (!x.precisaGasto) texto = `Sua pista: ${frasePista(x)}. Quer revisar?`; } catch { /* sem número */ } }
    for (let m = somaMes(ym(p.crise.desde), 1); `${m}-01` <= ate; m = somaMes(m, 1)) add(`${m}-01`, 'Modo crise', texto, `crise-${m}`);
  }
  const vistos = new Set(); return out.filter(l => !vistos.has(l.data) && vistos.add(l.data)).sort((a, b) => a.data.localeCompare(b.data));
}
