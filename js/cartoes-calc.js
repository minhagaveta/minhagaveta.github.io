// Cálculos e dados de: cartoes. Puro (sem DOM), testável no Node.
const S = (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : '';
const DIA = v => Number.isInteger(v) && v >= 1 && v <= 31 ? v : 0;
const V = v => Number.isSafeInteger(v) && v >= 0 && v < 1e12 ? v : 0;
const YM = v => /^\d{4}-(0[1-9]|1[0-2])$/.test(v) ? v : '';
const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
export const MAX_CARTOES = 30, MAX_PARCELADAS = 200, MAX_PARCELAS = 72;

/** Valida as chaves deste módulo no estado. cards: { nome: { close, due, limit } }; installments: compras parceladas digitadas à mão; cardsPref: { pct }. */
export function normaliza(o) {
  const src = obj(o);
  const cards = Object.fromEntries(Object.entries(obj(src.cards)).map(([k, c]) => [S(k, 80), { close: DIA(obj(c).close), due: DIA(obj(c).due), limit: V(obj(c).limit) }]).filter(([k, c]) => k && (c.close || c.due || c.limit)).slice(0, MAX_CARTOES));
  const installments = (Array.isArray(src.installments) ? src.installments : []).filter(x => x && typeof x === 'object').map(x => ({
    id: S(x.id, 60) || crypto.randomUUID(), desc: S(x.desc, 80), card: S(x.card, 80), value: V(x.value),
    n: Number.isInteger(x.n) && x.n >= 1 && x.n <= MAX_PARCELAS ? x.n : 0, first: YM(x.first) })).filter(x => x.desc && x.value > 0 && x.n && x.first).slice(0, MAX_PARCELADAS);
  const P = obj(src.cardsPref), pct = Number.isInteger(P.pct) && P.pct >= 5 && P.pct <= 100 ? P.pct : 30;
  return { cards, installments, cardsPref: { pct } };
}

/* ---------- Datas ---------- */
export const somaMes = (ym, k) => { const [y, m] = ym.split('-').map(Number), t = y * 12 + m - 1 + k; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`; };
export const difMes = (a, b) => { const [ya, ma] = a.split('-').map(Number), [yb, mb] = b.split('-').map(Number); return (yb - ya) * 12 + mb - ma; };
const fimMes = ym => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate();
const dataNoMes = (ym, d) => `${ym}-${String(Math.min(d, fimMes(ym))).padStart(2, '0')}`;
const ms = iso => Date.parse(iso + 'T00:00:00Z');
export const diasEntre = (a, b) => Math.round((ms(b) - ms(a)) / 864e5);

/** Fatura em que cai uma compra: { fecha, vence } (datas). Compra até o dia do fechamento entra na fatura que fecha naquele mês. */
export function faturaDaCompra(iso, cfg) {
  const ym = iso.slice(0, 7), dia = +iso.slice(8, 10), fecha0 = dataNoMes(ym, cfg.close);
  const mesFecha = iso <= fecha0 ? ym : somaMes(ym, 1), fecha = dataNoMes(mesFecha, cfg.close);
  const mesVence = cfg.due > cfg.close ? mesFecha : somaMes(mesFecha, 1);
  return { fecha, vence: dataNoMes(mesVence, cfg.due), dias: diasEntre(iso, dataNoMes(mesVence, cfg.due)), dia };
}
/** Mês da fatura (mês do vencimento) de uma data. Sem cartão configurado, o próprio mês da data. */
export const mesFatura = (iso, cfg) => cfg?.close && cfg?.due ? faturaDaCompra(iso, cfg).vence.slice(0, 7) : iso.slice(0, 7);

/** Melhor dia de compra: o dia seguinte ao fechamento. Devolve o dia e quantos dias até pagar comprando nele. */
export function melhorDia(cfg, ref = '2026-01-01') {
  const d = cfg.close >= 28 ? 1 : cfg.close + 1, ym = cfg.close >= 28 ? somaMes(ref.slice(0, 7), 1) : ref.slice(0, 7);
  const f = faturaDaCompra(dataNoMes(ym, d), cfg);
  return { dia: d, dias: f.dias, vence: f.vence };
}
/** Quantos dias faltam para o próximo fechamento (0 = fecha hoje). */
export function diasAteFechar(hoje, cfg) { return diasEntre(hoje, faturaDaCompra(hoje, cfg).fecha); }

/* ---------- Parcelas nas descrições ---------- */
const plain = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const ok = (x, y) => x >= 1 && y >= 2 && y <= MAX_PARCELAS && x <= y;
/** Acha "parcela x de y" na descrição. Devolve { x, y, base } ou null. Datas como 12/11 ou 05/11/2026 não contam. */
export function detectaParcela(desc) {
  const o = String(desc ?? ''), s = plain(o); let m;
  const tira = (t, r, i) => (t.slice(0, i) + ' ' + t.slice(i + r[0].length)).replace(/\s+/g, ' ').replace(/^[\s\-–:|]+|[\s\-–:|]+$/g, '');
  const fim = (r, i) => ({ x: +r[1], y: +r[2], base: tira(s, r, i).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim(), nome: o.length === s.length ? tira(o, r, i) || o : o });
  // Com a palavra parcela: "PARC 03/10", "Parcela 3 de 10", "parc. 3/10"
  if ((m = /\bparc(?:ela)?s?\.?\s*(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})(?![\d/])/.exec(s)) && ok(+m[1], +m[2])) return fim(m, m.index);
  // "3 de 10" (só números; "12 de novembro" não casa)
  if ((m = /(?<![\d/])(\d{1,2}) de (\d{1,2})(?![\d/])/.exec(s)) && ok(+m[1], +m[2])) return fim(m, m.index);
  // "03/10" ou "2/6" no fim da descrição, sem estar grudado em outra data ou hora
  if ((m = /(?<![\d/:.])(\d{1,2})\s?\/\s?(\d{1,2})[\s).-]*$/.exec(s)) && ok(+m[1], +m[2])) return fim(m, m.index);
  return null;
}

/** Compras parceladas achadas nas faturas: a ocorrência mais recente de cada compra. tx: lançamentos; cards: config por cartão; contas: nomes dos cartões. */
export function parcelasDasFaturas(tx, cards = {}, contas = null) {
  const ciclo = new Map(); // mês da fatura de cada importação: o da compra mais recente do arquivo
  for (const t of tx) if (t.importId && (!contas || contas.has(t.account))) { const c = ciclo.get(t.importId); if (!c || t.date > c) ciclo.set(t.importId, t.date); }
  const grupos = new Map();
  for (const t of tx) {
    if (t.amount >= 0 || (contas && !contas.has(t.account))) continue;
    const p = detectaParcela(t.desc); if (!p) continue;
    const mes = mesFatura(t.importId && ciclo.get(t.importId) || t.date, cards[t.account]), valor = -t.amount;
    const k = `${t.account}|${p.base}|${p.y}|${valor}`, g = grupos.get(k), ordem = difMes('2000-01', mes) * 100 + p.x;
    if (!g || ordem > g.ordem) grupos.set(k, { ordem, conta: t.account, desc: p.nome, base: p.base, x: p.x, n: p.y, valor, mes, vezes: 1 });
    else if (ordem === g.ordem) g.vezes++; // duas compras iguais na mesma fatura
  }
  return [...grupos.values()].flatMap(g => Array.from({ length: g.vezes }, (_, i) => ({ id: `fat:${g.conta}|${g.base}|${g.n}|${g.valor}|${i}`, origem: 'fatura', desc: g.desc, card: g.conta, value: g.valor, n: g.n, first: somaMes(g.mes, 1 - g.x) })));
}
/** Junta as parcelas das faturas com as digitadas à mão. Cada compra: { id, origem, desc, card, value, n, first (mês da 1ª parcela) }. */
export function todasCompras(state) {
  const contas = new Set((state.accounts || []).filter(a => a.type === 'cartao').map(a => a.name));
  return [...parcelasDasFaturas(state.tx || [], state.cards || {}, contas), ...(state.installments || []).map(x => ({ ...x, origem: 'manual' }))];
}

/** Situação de uma compra no mês de referência: próxima parcela, quantas faltam, quando termina e quanto ainda falta pagar. */
export function situacao(c, ym) {
  const ultima = somaMes(c.first, c.n - 1), prox = Math.max(1, difMes(c.first, ym) + 1);
  if (prox > c.n) return { ...c, prox: c.n, faltam: 0, ultima, restante: 0, terminou: true };
  const faltam = c.n - prox + 1;
  return { ...c, prox, faltam, ultima, restante: faltam * c.value, terminou: false };
}
/** Mapa dos próximos meses: quanto de cada fatura já está comprometido, por cartão, e o limite preso. */
export function mapa(compras, ym, meses = 12) {
  const lista = compras.map(c => situacao(c, ym)), ativas = lista.filter(c => !c.terminou);
  const out = Array.from({ length: meses }, (_, i) => ({ ym: somaMes(ym, i), total: 0, porCartao: {} }));
  for (const c of ativas) for (let k = c.prox; k <= c.n; k++) {
    const i = difMes(ym, somaMes(c.first, k - 1)); if (i < 0 || i >= meses) continue;
    out[i].total += c.value; out[i].porCartao[c.card] = (out[i].porCartao[c.card] || 0) + c.value;
  }
  const preso = {}; for (const c of ativas) preso[c.card] = (preso[c.card] || 0) + c.restante;
  return { meses: out, preso, ativas: ativas.sort((a, b) => a.ultima.localeCompare(b.ultima) || b.value - a.value), terminadas: lista.filter(c => c.terminou) };
}

/* ---------- Matemática financeira ---------- */
/** Taxa ao mês equivalente a uma taxa ao ano (ambas em fração: 0,12 = 12%). */
export const mensalDeAnual = a => (1 + a) ** (1 / 12) - 1;
export const anualDeMensal = i => (1 + i) ** 12 - 1;
/** Valor presente de n parcelas iguais, a primeira daqui a um mês. */
export const valorPresente = (parcela, n, i) => i === 0 ? parcela * n : parcela * (1 - (1 + i) ** -n) / i;
/** Parcela fixa (tabela Price) para quitar `saldo` em n meses com taxa i ao mês. */
export const parcelaPrice = (saldo, n, i) => i === 0 ? saldo / n : saldo * i / (1 - (1 + i) ** -n);
/** Taxa mensal que iguala o valor recebido às parcelas (TIR, por bisseção). null se as parcelas somam menos que o recebido. */
export function taxaImplicita(recebido, parcela, n) {
  if (!(recebido > 0 && parcela > 0 && n >= 1)) return null;
  if (parcela * n < recebido - 1e-9) return null;
  let a = 0, b = 1; while (valorPresente(parcela, n, b) > recebido && b < 1e3) b *= 2;
  for (let k = 0; k < 200; k++) { const m = (a + b) / 2; if (valorPresente(parcela, n, m) > recebido) a = m; else b = m; }
  return (a + b) / 2;
}

/** À vista com desconto ou parcelado sem juros? taxaAno: rendimento líquido em % ao ano. */
export function avistaOuParcelado({ avista, parcelado, n, taxaAno }) {
  const i = mensalDeAnual(taxaAno / 100), parcela = parcelado / n, vp = valorPresente(parcela, n, i);
  const dif = vp - avista, tol = Math.max(1, parcelado * 0.001); // diferença de até 0,1% conta como empate
  return { parcela, vp, dif, melhor: Math.abs(dif) <= tol ? 'empate' : dif > 0 ? 'avista' : 'parcelado',
    descMin: parcelado ? (1 - vp / parcelado) * 100 : 0, descAtual: parcelado ? (1 - avista / parcelado) * 100 : 0, rendimento: parcelado - vp, iMes: i * 100 };
}

/** Custo efetivo total: a taxa que considera juros, tarifas, seguros e IOF pagos na hora. */
export function cet({ valor, n, parcela, custos = 0 }) {
  const liquido = valor - custos, i = taxaImplicita(liquido, parcela, n), j = taxaImplicita(valor, parcela, n);
  if (i == null) return null;
  return { liquido, mensal: i * 100, anual: anualDeMensal(i) * 100, jurosMensal: j == null ? null : j * 100, jurosAnual: j == null ? null : anualDeMensal(j) * 100, totalPago: parcela * n, custoTotal: parcela * n - liquido };
}

/** Portabilidade: mesma dívida, mesmo prazo, taxa nova. Taxas em % ao mês. Se a taxa atual faltar, sai da parcela atual. */
export function portabilidade({ saldo, n, taxa, parcelaAtual, taxaNova }) {
  const iA = taxa != null ? taxa / 100 : taxaImplicita(saldo, parcelaAtual, n); if (iA == null) return null;
  const pA = parcelaAtual || parcelaPrice(saldo, n, iA), pN = parcelaPrice(saldo, n, taxaNova / 100);
  return { taxaAtual: iA * 100, parcelaAtual: pA, parcelaNova: pN, economiaMes: pA - pN, economiaTotal: (pA - pN) * n, totalAtual: pA * n, totalNovo: pN * n };
}

/** Rendimento líquido padrão: CDI menos o IR de 22,5% (alíquota de quem resgata em até 180 dias). */
export const liquidoCdi = cdi => cdi * (1 - 0.225);
