// Cálculos e dados de: patrimônio, resumo em frases e independência financeira. Puro (sem DOM), testável no Node.
// Não importa state.js nem finance.js (state.js importa este arquivo); quem precisa do resumo do mês recebe a função `summary`.
const RECEITA = '_receita', TRANSF = '_transf', INVEST = '_invest';
const S = (v, n = 80) => typeof v === 'string' ? v.trim().slice(0, n) : '';
const D = v => /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
const YM = v => /^\d{4}-(0[1-9]|1[0-2])$/.test(v) ? v : '';
const V = v => Number.isSafeInteger(v) && v >= 0 && v < 1e13 ? v : 0;         // centavos, sem sinal
const VS = v => Number.isSafeInteger(v) && Math.abs(v) < 1e13 ? v : 0;          // centavos, com sinal (conta no vermelho)
const N = (v, min, max, pad) => Number.isInteger(v) && v >= min && v <= max ? v : pad; // inteiros com faixa (pontos-base: 400 = 4%)
const L = v => Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : [];
const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const opc = v => v === null || v === undefined ? null : Number.isSafeInteger(v) && v >= 0 && v < 1e13 ? v : null; // null = o app preenche

export const TIPOS_BEM = { imovel: 'Imóvel', veiculo: 'Veículo', outro: 'Outro bem' };
export const FIRE_PADRAO = { gasto: null, inss: 0, taxa: 400, base: 'invest', atual: null, aporte: null, juro: 400, media: 400, desvio: 1200, idade: 0, idadeMeta: 0 };

/** Valida as chaves deste módulo: snapshots (fotos mensais), bens, saldos digitados e premissas da independência. */
export function normaliza(o) {
  const src = obj(o), F = obj(src.fire);
  const snaps = new Map();
  for (const x of L(src.snapshots)) { const ym = YM(x.ym); if (ym) snaps.set(ym, { ym, invest: V(x.invest), caixa: VS(x.caixa), bens: V(x.bens), dividas: V(x.dividas), ...(x.manual === true && { manual: true }) }); }
  const snapshots = [...snaps.values()].sort((a, b) => a.ym.localeCompare(b.ym)).slice(-240);
  const bens = L(src.bens).map(b => ({ id: S(b.id, 60) || crypto.randomUUID(), name: S(b.name, 60), kind: TIPOS_BEM[b.kind] ? b.kind : 'outro', value: V(b.value) })).filter(b => b.name && b.value > 0).slice(0, 50);
  const vistos = new Set(), saldos = L(src.saldos).map(x => ({ conta: S(x.conta, 80), value: VS(x.value), date: D(x.date) })).filter(x => x.conta && x.date && !vistos.has(x.conta) && vistos.add(x.conta)).slice(0, 30);
  const fire = { gasto: opc(F.gasto), inss: V(F.inss), taxa: N(F.taxa, 300, 500, 400), base: ['invest', 'liquido', 'manual'].includes(F.base) ? F.base : 'invest', atual: F.atual === null || F.atual === undefined ? null : VS(F.atual),
    aporte: opc(F.aporte), juro: N(F.juro, -500, 1500, 400), media: N(F.media, -500, 1500, 400), desvio: N(F.desvio, 0, 4000, 1200), idade: N(F.idade, 0, 110, 0), idadeMeta: N(F.idadeMeta, 0, 120, 0) };
  return { snapshots, bens, saldos, fire };
}

/* ---------- Patrimônio líquido ---------- */
/** Dinheiro em cada conta (cartões ficam de fora): último saldo conhecido (extrato ou digitado) + lançamentos depois dessa data. */
export function caixa(state, ate = '9999-12-31') {
  const contas = [...new Set([...(state.accounts || []).filter(a => a.type !== 'cartao').map(a => a.name), ...(state.imports || []).filter(i => i.kind === 'extrato' && i.balance !== null && i.balanceDate).map(i => i.account), ...(state.saldos || []).map(x => x.conta)])];
  const cartoes = new Set((state.accounts || []).filter(a => a.type === 'cartao').map(a => a.name));
  return contas.filter(c => c && !cartoes.has(c)).map(conta => {
    const ext = (state.imports || []).filter(i => i.kind === 'extrato' && i.account === conta && i.balance !== null && i.balanceDate && i.balanceDate <= ate).sort((a, b) => b.balanceDate.localeCompare(a.balanceDate))[0];
    const dig = (state.saldos || []).find(x => x.conta === conta && x.date <= ate);
    const base = dig && (!ext || dig.date >= ext.balanceDate) ? { fonte: 'digitado', valor: dig.value, data: dig.date } : ext ? { fonte: 'extrato', valor: ext.balance, data: ext.balanceDate } : null;
    if (!base) return { conta, fonte: '', base: 0, data: '', depois: 0, valor: null };
    const depois = (state.tx || []).filter(t => t.account === conta && t.date > base.data && t.date <= ate).reduce((s, t) => s + t.amount, 0);
    return { conta, fonte: base.fonte, base: base.valor, data: base.data, depois, valor: base.valor + depois };
  });
}
/** As quatro partes e o total. `faltam` são contas sem saldo conhecido (a pessoa digita). */
export function patrimonio(state) {
  const contas = caixa(state), invest = (state.assets || []).reduce((s, a) => s + a.value, 0), bens = (state.bens || []).reduce((s, b) => s + b.value, 0), dividas = (state.tools?.debts || []).reduce((s, d) => s + d.balance, 0);
  const cx = contas.reduce((s, c) => s + (c.valor || 0), 0);
  return { invest, caixa: cx, bens, dividas, liquido: invest + cx + bens - dividas, contas, faltam: contas.filter(c => c.valor === null).map(c => c.conta) };
}
export const totalSnap = s => s.invest + s.caixa + s.bens - s.dividas;
/** Grava ou atualiza a foto do mês `ym` com o patrimônio de agora. Devolve true se mudou algo. Não mexe em mês lançado à mão. */
export function registraMes(state, ym, p = patrimonio(state)) {
  if (!YM(ym) || (!p.invest && !p.caixa && !p.bens && !p.dividas)) return false;
  const l = state.snapshots ||= [], i = l.findIndex(x => x.ym === ym), n = { ym, invest: p.invest, caixa: p.caixa, bens: p.bens, dividas: p.dividas };
  if (i >= 0) { const v = l[i]; if (v.manual || (v.invest === n.invest && v.caixa === n.caixa && v.bens === n.bens && v.dividas === n.dividas)) return false; l[i] = n; }
  else { l.push(n); l.sort((a, b) => a.ym.localeCompare(b.ym)); if (l.length > 240) l.splice(0, l.length - 240); }
  return true;
}
/** Série para o gráfico: total de cada mês e variação em relação à foto anterior. */
export const serie = snaps => [...snaps].sort((a, b) => a.ym.localeCompare(b.ym)).map((s, i, a) => { const t = totalSnap(s), ant = i ? totalSnap(a[i - 1]) : null; return { ym: s.ym, total: t, manual: !!s.manual, ant: i ? a[i - 1].ym : '', dif: ant === null ? null : t - ant, difPct: ant ? (t - ant) / Math.abs(ant) * 100 : null }; });

/* ---------- Taxa de poupança ---------- */
export const taxaPoupanca = sm => sm && sm.income > 0 ? (sm.income - sm.spend) / sm.income * 100 : null;
export const mesAntes = (ym, n = 1) => { const [y, m] = ym.split('-').map(Number), d = new Date(Date.UTC(y, m - 1 - n, 15)); return d.toISOString().slice(0, 7); };
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const nomeMes = (ym, ano) => { const [y, m] = ym.split('-').map(Number); return MESES[m - 1] + (ano ? ` de ${y}` : ''); };
const BRL0 = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
export const reais0 = c => BRL0.format(Math.round((c || 0) / 100)).replace(/\u00a0/g, ' ');
const num = (n, d = 0) => n.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: d });
const pontos = d => { const r = Math.round(Math.abs(d)); return `${r} ${r === 1 ? 'ponto' : 'pontos'}`; };

/** Taxa do mês, do mês anterior e do mesmo mês do ano passado (quando há lançamentos). `tem` diz se o mês tem dados. */
export function comparaPoupanca(summary, state, ym, tem = m => (state.tx || []).some(t => t.date.startsWith(m))) {
  const t = m => tem(m) ? taxaPoupanca(summary(state, m)) : null, taxa = t(ym), a = mesAntes(ym), y = mesAntes(ym, 12);
  return { ym, taxa, ant: { ym: a, taxa: t(a) }, ano: { ym: y, taxa: t(y) } };
}
/** Frases da taxa de poupança: "Você guardou 18% da renda, 4 pontos a mais que em outubro." */
export function frasesPoupanca(c) {
  if (c.taxa === null) return ['Não houve receita neste mês, então não dá para calcular quanto da renda você guardou.'];
  const r = Math.round(c.taxa), cmp = (o, quando) => { if (o.taxa === null) return ''; const d = Math.round(c.taxa) - Math.round(o.taxa); return d === 0 ? `, o mesmo que ${quando}` : `, ${pontos(d)} a ${d > 0 ? 'mais' : 'menos'} que ${quando}`; };
  const out = [r >= 0 ? `Você guardou ${r}% da renda${cmp(c.ant, 'em ' + nomeMes(c.ant.ym))}.` : `Os gastos passaram da renda: a taxa de poupança ficou em ${r}%${cmp(c.ant, 'em ' + nomeMes(c.ant.ym))}.`];
  if (c.ano.taxa !== null) out.push(`Em ${nomeMes(c.ano.ym, true)} a taxa foi de ${Math.round(c.ano.taxa)}%.`);
  return out;
}

/* ---------- Resumo do mês em frases (regras simples, sem IA) ---------- */
const mediana = a => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
/** Centros com gasto bem acima (ou abaixo) da própria mediana dos 6 meses com dados antes de `ym`. */
export function foraDoNormal(summary, state, ym) {
  const ms = [...new Set((state.tx || []).map(t => t.date.slice(0, 7)))].filter(m => m < ym).sort().slice(-6); if (ms.length < 2) return { meses: ms.length, acima: [], abaixo: [] };
  const atual = summary(state, ym).byCenter, ant = ms.map(m => summary(state, m).byCenter), nomes = Object.fromEntries((state.centers || []).map(c => [c.id, c.name]));
  const l = [...new Set([...Object.keys(atual), ...ant.flatMap(o => Object.keys(o))])].map(id => { const med = mediana(ant.map(o => o[id] || 0)), v = atual[id] || 0; return { id, nome: nomes[id] || 'Outros', valor: v, mediana: Math.round(med), dif: Math.round(v - med) }; });
  return { meses: ms.length, acima: l.filter(x => x.mediana > 0 && x.dif >= 5000 && x.valor > x.mediana * 1.25).sort((a, b) => b.dif - a.dif), abaixo: l.filter(x => x.mediana > 0 && -x.dif >= 5000 && x.valor < x.mediana * 0.75).sort((a, b) => a.dif - b.dif) };
}
/** Maior gasto do mês (um lançamento só), fora transferências e aplicações. */
export const maiorGasto = (state, ym) => (state.tx || []).filter(t => t.date.startsWith(ym) && t.amount < 0 && ![RECEITA, TRANSF, INVEST].includes(t.cat)).sort((a, b) => a.amount - b.amount)[0] || null;
/** De 3 a 5 frases sobre o mês `ym`. Usa `summary` (finance.js) por injeção para este arquivo seguir puro. */
export function frasesDoMes(summary, state, ym) {
  if (!ym) return [];
  const sm = summary(state, ym); if (!sm.count) return [];
  const out = [], fora = foraDoNormal(summary, state, ym), n = fora.meses;
  if (sm.income || sm.spend) out.push(sm.surplus >= 0 ? `Entraram ${reais0(sm.income)} e saíram ${reais0(sm.spend)} em gastos: sobraram ${reais0(sm.surplus)}.` : `Os gastos (${reais0(sm.spend)}) passaram das receitas (${reais0(sm.income)}) em ${reais0(-sm.surplus)}.`);
  for (const x of fora.acima.slice(0, 2)) out.push(`Você gastou ${reais0(x.dif)} a mais em ${x.nome} que a sua média dos últimos ${n} meses (${reais0(x.mediana)}).`);
  const c = comparaPoupanca(summary, state, ym); if (c.taxa !== null) out.push(frasesPoupanca(c)[0]);
  const g = maiorGasto(state, ym); if (g) out.push(`O maior gasto do mês foi ${g.desc.trim() || 'sem descrição'}, de ${reais0(-g.amount)}, no dia ${Number(g.date.slice(8))}.`);
  const sr = serie(state.snapshots || []), k = sr.findIndex(x => x.ym === ym), p = k > 0 ? sr[k] : null;
  if (p && p.dif !== null) out.push(p.dif === 0 ? `Seu patrimônio ficou igual ao de ${nomeMes(p.ant)}.` : `Seu patrimônio ${p.dif > 0 ? 'cresceu' : 'diminuiu'} ${reais0(Math.abs(p.dif))}${p.difPct !== null ? ` (${num(Math.abs(p.difPct), 1)}%)` : ''} desde ${nomeMes(p.ant)}.`);
  if (out.length < 5 && fora.abaixo[0]) { const x = fora.abaixo[0]; out.push(`Em ${x.nome} você gastou ${reais0(-x.dif)} a menos que a sua média.`); }
  if (out.length < 3 && n < 2) out.push('Com mais meses lançados, o resumo compara cada centro de custo com a sua média.');
  return out.slice(0, 5);
}

/* ---------- Copiar para planilha ---------- */
const dec2 = c => (c / 100).toFixed(2).replace('.', ',');
/** Texto separado por tabulação, para colar no Google Planilhas ou no Excel. */
export function planilha(summary, state) {
  const ms = [...new Set([...(state.tx || []).map(t => t.date.slice(0, 7)), ...(state.snapshots || []).map(s => s.ym)])].sort(), snap = new Map((state.snapshots || []).map(s => [s.ym, totalSnap(s)]));
  const linhas = ms.map(m => { const sm = summary(state, m), t = taxaPoupanca(sm); return [m, dec2(sm.income), dec2(sm.spend), dec2(sm.surplus), t === null ? '' : t.toFixed(1).replace('.', ',') + '%', snap.has(m) ? dec2(snap.get(m)) : ''].join('\t'); });
  return ['Mês\tReceitas\tGastos\tSobra\tTaxa de poupança\tPatrimônio líquido', ...linhas].join('\n') + '\n';
}

/* ---------- Independência financeira (valores em reais de hoje, com juro real) ---------- */
/** Número da independência: gasto anual a cobrir ÷ taxa de retirada. `taxa` em pontos-base (400 = 4%). */
export const numeroIF = (gastoMes, taxa, inss = 0) => Math.round(Math.max(0, gastoMes - inss) * 12 / (taxa / 10000));
export const jurosMes = jAno => (1 + jAno / 10000) ** (1 / 12) - 1;
/** Patrimônio depois de `m` meses com aporte mensal no fim de cada mês. */
export const futuro = (p0, aporte, r, m) => r === 0 ? p0 + aporte * m : p0 * (1 + r) ** m + aporte * (((1 + r) ** m - 1) / r);
/** Meses até chegar ao número (0 se já chegou; null se não chega em 100 anos). */
export function mesesAte(p0, aporte, jAno, alvo, max = 1200) {
  if (p0 >= alvo) return 0; const r = jurosMes(jAno); let p = p0;
  for (let m = 1; m <= max; m++) { p = p * (1 + r) + aporte; if (p >= alvo) return m; }
  return null;
}
/** Projeção ano a ano (para o gráfico). */
export const projecao = (p0, aporte, jAno, anos) => Array.from({ length: anos + 1 }, (_, a) => Math.round(futuro(p0, aporte, jurosMes(jAno), a * 12)));
/** Quanto custa esperar: se só começar a guardar daqui a `atraso` anos, que aporte chega ao número no mesmo mês? */
export function custoEsperar(p0, aporte, jAno, alvo, meses, atrasos = [1, 3, 5]) {
  const r = jurosMes(jAno);
  return atrasos.map(a => {
    if (meses == null) return { anos: a, possivel: false };
    if (meses === 0) return { anos: a, possivel: true, aporte, extra: 0 };
    const resta = meses - a * 12; if (resta <= 0) return { anos: a, possivel: false };
    const falta = alvo - p0 * (1 + r) ** meses, fator = r === 0 ? resta : ((1 + r) ** resta - 1) / r, novo = Math.max(0, Math.ceil(falta / fator));
    return { anos: a, possivel: true, aporte: novo, extra: Math.max(0, novo - aporte) };
  });
}
/** Gerador de números pseudoaleatórios com semente (mesma semente, mesmo resultado). */
export function sorteador(seed = 20261229) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const normal = rnd => { let u = 0; while (!u) u = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd()); };
const percentil = (ord, p) => ord[Math.min(ord.length - 1, Math.max(0, Math.round(p / 100 * (ord.length - 1))))];
/** Sorteio (Monte Carlo): retorno real de cada ano ~ Normal(média, desvio). Aporte do ano entra no meio do ano. */
export function cenarios({ p0, aporte, alvo, media, desvio, anos, ate = anos, n = 1000, seed }) {
  const rnd = sorteador(seed), porAno = Array.from({ length: anos + 1 }, () => []), chegou = [];
  for (let i = 0; i < n; i++) {
    let p = p0, ano = p0 >= alvo ? 0 : null; porAno[0].push(p);
    for (let a = 1; a <= anos; a++) { const r = Math.max(-0.95, media / 10000 + desvio / 10000 * normal(rnd)); p = p * (1 + r) + aporte * 12 * Math.sqrt(1 + r); porAno[a].push(p); if (ano === null && p >= alvo) ano = a; }
    chegou.push(ano);
  }
  const fx = porAno.map(l => l.sort((x, y) => x - y));
  const anosOrd = chegou.map(a => a === null ? Infinity : a).sort((x, y) => x - y), q = p => { const v = percentil(anosOrd, p); return v === Infinity ? null : v; };
  return { anos, p10: fx.map(l => Math.round(percentil(l, 10))), p50: fx.map(l => Math.round(percentil(l, 50))), p90: fx.map(l => Math.round(percentil(l, 90))), chance: chegou.filter(a => a !== null && a <= ate).length / n, anoChega: { p10: q(10), p50: q(50), p90: q(90) } };
}
/** Junta tudo para a tela. `f` são as premissas já resolvidas (gasto, atual e aporte em centavos). */
export function independencia(f) {
  const alvo = numeroIF(f.gasto, f.taxa, f.inss), meses = alvo ? mesesAte(f.atual, f.aporte, f.juro, alvo) : 0;
  const horizonte = f.idade && f.idadeMeta > f.idade ? f.idadeMeta - f.idade : 30;
  const anosGraf = Math.min(60, Math.max(10, horizonte, meses != null ? Math.ceil(meses / 12) + 3 : 30));
  return { alvo, meses, horizonte, anosGraf, falta: Math.max(0, alvo - f.atual), progresso: alvo ? Math.max(0, Math.min(1, f.atual / alvo)) : 1,
    linha: projecao(f.atual, f.aporte, f.juro, anosGraf), esperar: custoEsperar(f.atual, f.aporte, f.juro, alvo, meses),
    sorteio: cenarios({ p0: f.atual, aporte: f.aporte, alvo, media: f.media, desvio: f.desvio, anos: anosGraf, ate: horizonte, seed: f.seed }) };
}
