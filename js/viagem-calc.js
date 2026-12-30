// Orçamento de viagem: plano por categoria, quanto guardar até a data, reservas, gastos ligados aos lançamentos e resumo.
// Puro (sem DOM), testável no Node. Não importa state.js nem ui.js. Valores em CENTAVOS inteiros; datas 'AAAA-MM-DD'.
export const MAX_VIAGENS = 30, MAX_RESERVAS = 40, MAX_GASTOS = 500, MAX_PESSOAS = 20, MAX_DIAS = 366;
/** IOF de compras e saques no exterior com cartão, cartão pré-pago e compra de moeda em espécie: 3,5%, em centésimos de ponto (350 = 3,50%).
 *  Decreto 6.306/2007, art. 15-B, na redação do Decreto 12.499/2025. Muda por decreto: fica como premissa editável em cada viagem. */
export const IOF_PADRAO = 350, IOF_FONTE = 'Decreto nº 6.306/2007, art. 15-B, com a redação do Decreto nº 12.499/2025 (planalto.gov.br)';
export const IOF_LINK = 'https://www.planalto.gov.br/ccivil_03/_ato2007-2010/2007/decreto/d6306compilado.htm';
export const CATS = [['transporte', 'Transporte'], ['hospedagem', 'Hospedagem'], ['alimentacao', 'Alimentação'], ['passeios', 'Passeios'], ['compras', 'Compras'], ['seguro', 'Seguro viagem'], ['outros', 'Outros']];
export const NOME_CAT = Object.fromEntries(CATS);
export const MODOS = { total: 'no total', dia: 'por dia', pessoa: 'por pessoa', diapessoa: 'por dia e por pessoa' };
export const MOEDAS = { BRL: ['Real', 'R$'], USD: ['Dólar americano', 'US$'], EUR: ['Euro', '€'], OUT: ['Outra moeda', ''] };
export const TIPOS_RES = { passagem: ['Passagem', 'transporte'], hotel: ['Hospedagem', 'hospedagem'], carro: ['Aluguel de carro', 'transporte'], passeio: ['Passeio ou ingresso', 'passeios'], seguro: ['Seguro viagem', 'seguro'], outro: ['Outra reserva', 'outros'] };
export const FORMAS = { cartao: 'Cartão internacional (crédito ou débito)', especie: 'Dinheiro em espécie já comprado', brl: 'Em reais (Pix, boleto ou cartão no Brasil)' };
const ESPECIAIS = ['_receita', '_transf', '_invest']; // iguais aos de state.js

/* ---------- Validação ---------- */
const S = (v, n = 60) => typeof v === 'string' ? v.trim().slice(0, n) : '';
const D = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + 'T12:00:00Z')) ? v : '';
const V = v => Number.isSafeInteger(v) && v >= 0 && v < 1e12 ? v : 0;
const L = v => Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : [];
const O = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const INT = (v, min, max, pad) => Number.isInteger(v) && v >= min && v <= max ? v : pad;
const idOk = v => S(v, 60) || crypto.randomUUID();
export const cotacaoOk = v => typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 1e5 ? Math.round(v * 1e6) / 1e6 : 0;
const codigoOk = v => { const s = S(v, 12).toUpperCase().replace(/[^A-Z$ ]/g, '').trim(); return s; };

function normViagem(x, txOk) {
  const ida = D(x.ida), volta0 = D(x.volta), moeda = MOEDAS[x.moeda] ? x.moeda : 'BRL';
  let volta = volta0 && volta0 >= ida ? volta0 : ida;
  if (ida && diasEntre(ida, volta) + 1 > MAX_DIAS) volta = somaDias(ida, MAX_DIAS - 1);
  const orc = {};
  for (const [c] of CATS) { const o = O(O(x.orc)[c]), v = V(o.v); if (v) orc[c] = { v, modo: MODOS[o.modo] ? o.modo : 'total', ...(o.brl === true && moeda !== 'BRL' && { brl: true }) }; }
  const vistos = new Set();
  return {
    id: idOk(x.id), nome: S(x.nome) || 'Viagem', destino: S(x.destino, 80), ida, volta, pessoas: INT(x.pessoas, 1, MAX_PESSOAS, 1),
    moeda, codigo: moeda === 'OUT' ? codigoOk(x.codigo) || 'Moeda' : '', cotacao: moeda === 'BRL' ? 1 : cotacaoOk(x.cotacao) || 1,
    iof: INT(x.iof, 0, 2000, IOF_PADRAO), guardado: V(x.guardado), criada: D(x.criada), orc,
    reservas: L(x.reservas).map(r => ({ id: idOk(r.id), tipo: TIPOS_RES[r.tipo] ? r.tipo : 'outro', desc: S(r.desc, 80), valor: V(r.valor), parcelas: INT(r.parcelas, 1, 24, 1), data: D(r.data), cat: NOME_CAT[r.cat] ? r.cat : TIPOS_RES[r.tipo]?.[1] || 'outros' }))
      .filter(r => r.valor > 0).slice(0, MAX_RESERVAS),
    gastos: L(x.gastos).filter(g => txOk(g.id) && !vistos.has(g.id) && vistos.add(g.id))
      .map(g => ({ id: g.id, cat: NOME_CAT[g.cat] ? g.cat : 'outros', ...(V(g.orig) && { orig: V(g.orig) }), ...(FORMAS[g.forma] && { forma: g.forma }) })).slice(-MAX_GASTOS),
  };
}
/** Chave `viagem`: { lista: [viagem] }. Os vínculos com lançamentos guardam só o id (os lançamentos não aceitam campos extras). */
export function normaliza(o) {
  const src = O(o), txs = Array.isArray(src.tx) ? new Set(src.tx.map(t => t?.id).filter(Boolean)) : null;
  const txOk = id => typeof id === 'string' && id.length > 0 && id.length <= 60 && (!txs || txs.has(id)), vistos = new Set();
  const lista = L(O(src.viagem).lista).map(x => normViagem(x, txOk)).filter(v => v.ida && !vistos.has(v.id) && vistos.add(v.id)).slice(0, MAX_VIAGENS);
  return { viagem: { lista } };
}

/* ---------- Datas ---------- */
export const hojeLocal = (d = new Date()) => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const dn = iso => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 864e5;
export const diasEntre = (a, b) => Math.round(dn(b) - dn(a));
export const somaDias = (iso, n) => new Date((dn(iso) + n) * 864e5).toISOString().slice(0, 10);
export const somaMes = (ym, n) => { const t = +ym.slice(0, 4) * 12 + +ym.slice(5, 7) - 1 + n; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`; };
export const mesesEntre = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + +b.slice(5, 7) - +a.slice(5, 7);
/** Dias de viagem contando a ida e a volta: de 10 a 14 são 5 dias. */
export const dias = v => v.ida ? diasEntre(v.ida, v.volta || v.ida) + 1 : 0;
/** Antes, durante ou depois da viagem, com os dias que faltam ou o dia em que está. */
export function situacao(v, hoje = hojeLocal()) {
  if (hoje < v.ida) return { fase: 'antes', faltam: diasEntre(hoje, v.ida), restantes: dias(v) };
  if (hoje <= v.volta) return { fase: 'durante', dia: diasEntre(v.ida, hoje) + 1, restantes: diasEntre(hoje, v.volta) + 1 };
  return { fase: 'depois', passaram: diasEntre(v.volta, hoje), restantes: 0 };
}

/* ---------- Números digitados ---------- */
/** "5,43", "5.43", "1.234,5678" ou "R$ 5,4321" → número; null se não der para ler. Para cotações (mais de 2 casas). */
export function lerDecimal(txt) {
  let s = String(txt ?? '').replace(/R\$|US\$|€|\s|\u00a0/gi, '');
  if (!s || !/^[\d.,]+$/.test(s) || !/\d/.test(s)) return null;
  if (s.includes(',') && s.includes('.')) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (s.includes(',')) { if (s.split(',').length > 2) return null; s = s.replace(',', '.'); }
  else if (s.split('.').length > 2) return null;
  const n = Number(s); return Number.isFinite(n) ? n : null;
}
export const pctIof = bp => bp / 100; // 350 → 3,5

/* ---------- Conversão de moeda ---------- */
/** Valor na moeda da viagem (centavos dela) → centavos de real. */
export const emReais = (valor, cotacao) => Math.round(valor * cotacao);
/**
 * Um gasto na viagem em reais: valor × cotação, mais o IOF quando é cartão internacional.
 * forma 'brl': o valor já está em reais. 'especie': o IOF foi pago na compra da moeda (a cotação digitada deve ser a que você pagou).
 */
export function conversao(valor, cotacao, iofBp = IOF_PADRAO, forma = 'cartao') {
  if (forma === 'brl' || !(cotacao > 0)) return { reais: valor, iof: 0, total: valor };
  const reais = emReais(valor, cotacao), iof = forma === 'cartao' ? Math.round(reais * iofBp / 10000) : 0;
  return { reais, iof, total: reais + iof };
}

/* ---------- Orçamento ---------- */
const mult = (v, modo) => (modo === 'dia' || modo === 'diapessoa' ? dias(v) : 1) * (modo === 'pessoa' || modo === 'diapessoa' ? v.pessoas : 1);
const emBrl = (v, o) => o.brl || v.moeda === 'BRL';
/** Planejado de uma categoria, na unidade em que foi digitado (reais ou moeda da viagem). */
export const planejadoBase = (v, c) => { const o = v.orc[c]; return o ? o.v * mult(v, o.modo) : 0; };
/** Planejado de uma categoria em reais. */
export const planejado = (v, c) => { const o = v.orc[c]; if (!o) return 0; const b = planejadoBase(v, c); return emBrl(v, o) ? b : emReais(b, v.cotacao); };
/** Planejado de uma categoria na moeda da viagem (o que foi digitado em reais é convertido de volta). */
export const planejadoMoeda = (v, c) => { const o = v.orc[c]; if (!o) return 0; const b = planejadoBase(v, c); return emBrl(v, o) && v.moeda !== 'BRL' ? Math.round(b / v.cotacao) : b; };
export const orcamento = v => CATS.reduce((a, [c]) => a + planejado(v, c), 0);
export const orcamentoMoeda = v => CATS.reduce((a, [c]) => a + planejadoMoeda(v, c), 0);

/* ---------- Reservas e parcelas ---------- */
/** Parcelas de uma reserva: a primeira no mês da compra; o resto da divisão vai na primeira. */
export function parcelas(r) {
  const n = r.parcelas || 1, base = Math.floor(r.valor / n), resto = r.valor - base * n, ym = (r.data || '').slice(0, 7);
  return Array.from({ length: n }, (_, i) => ({ ym: ym ? somaMes(ym, i) : '', valor: base + (i === 0 ? resto : 0), n: i + 1, de: n }));
}
/** Parcelas das reservas que ainda vão cair, a partir do mês `ym` (inclusive): [{ ym, valor }] por mês. */
export function parcelasFuturas(v, ym) {
  const m = {};
  for (const r of v.reservas) for (const p of parcelas(r)) if (p.ym && p.ym >= ym) m[p.ym] = (m[p.ym] || 0) + p.valor;
  return Object.entries(m).sort().map(([ym, valor]) => ({ ym, valor }));
}
export const totalReservas = v => v.reservas.reduce((a, r) => a + r.valor, 0);

/* ---------- Quanto guardar ---------- */
/**
 * Quanto guardar por mês até a ida, como um cofrinho com prazo: o orçamento menos as reservas já compradas e o que já guardou,
 * dividido pelos meses que faltam (contando o mês atual e sem contar o mês da ida, para o dinheiro estar pronto antes).
 */
export function guardar(v, hoje = hojeLocal()) {
  const total = orcamento(v), reservas = totalReservas(v), falta = Math.max(0, total - reservas - v.guardado);
  const meses = Math.max(0, mesesEntre(hoje.slice(0, 7), v.ida.slice(0, 7)));
  return { total, reservas, guardado: v.guardado, falta, meses, porMes: meses ? Math.ceil(falta / meses) : falta, ate: meses ? somaMes(v.ida.slice(0, 7), -1) : '', comecou: hoje >= v.ida };
}

/* ---------- Gastos ligados aos lançamentos ---------- */
const semAcento = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const PISTAS = [['hospedagem', /hotel|pousada|airbnb|booking|hostel|resort|hospedagem/], ['transporte', /uber|99 ?pop|taxi|metro|onibus|trem|aere|latam|gol |azul|passagem|combustivel|posto|pedagio|estacionamento|aluguel de carro|localiza|movida|cabify/],
  ['alimentacao', /restaurante|lanche|lanchonete|cafe|padaria|mercado|supermercado|pizza|bar |ifood|sorvete|churrascaria/], ['passeios', /ingresso|museu|passeio|tour|parque|show|teatro|cinema/], ['seguro', /seguro/], ['compras', /shopping|loja|free ?shop|duty/]];
/** Categoria da viagem que um lançamento parece ser, pela descrição e pelo centro de custo. */
export function catSugerida(t) {
  const d = semAcento(t?.desc) + ' ';
  for (const [c, rx] of PISTAS) if (rx.test(d)) return c;
  return t?.cat === 'transporte' ? 'transporte' : t?.cat === 'alimentacao' ? 'alimentacao' : t?.cat === 'lazer' ? 'passeios' : 'outros';
}
/** Lançamentos de saída entre a ida e a volta (inclusive) que podem ser da viagem. Receitas, transferências e investimentos ficam fora. */
export const candidatos = (v, tx) => (tx || []).filter(t => t.date >= v.ida && t.date <= v.volta && t.amount < 0 && !ESPECIAIS.includes(t.cat))
  .sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || '') || a.amount - b.amount);
export const ligado = (v, id) => v.gastos.find(g => g.id === id) || null;
/** Marca um lançamento como da viagem (ou só troca a categoria, se já estava). Devolve o vínculo. */
export function liga(v, id, cat = 'outros', extra = {}) {
  const g = ligado(v, id); if (g) { g.cat = NOME_CAT[cat] ? cat : g.cat; return g; }
  if (v.gastos.length >= MAX_GASTOS) throw new Error(`O limite é de ${MAX_GASTOS} gastos por viagem.`);
  const n = { id, cat: NOME_CAT[cat] ? cat : 'outros', ...extra }; v.gastos.push(n); return n;
}
export function desliga(v, id) { const i = v.gastos.findIndex(g => g.id === id); return i >= 0 ? v.gastos.splice(i, 1)[0] : null; }

/** Gasto por categoria em reais: reservas + lançamentos marcados (um estorno marcado desconta). Vínculos de lançamentos apagados ficam de fora. */
export function gastos(v, tx) {
  const por = Object.fromEntries(CATS.map(([c]) => [c, 0])), idx = new Map((tx || []).map(t => [t.id, t]));
  let reservas = 0, lancamentos = 0; const itens = [];
  for (const r of v.reservas) { por[r.cat] += r.valor; reservas += r.valor; }
  for (const g of v.gastos) { const t = idx.get(g.id); if (!t) continue; const val = -t.amount; por[g.cat] += val; lancamentos += val; itens.push({ t, g, valor: val }); }
  return { por, reservas, lancamentos, total: reservas + lancamentos, itens };
}

/** Painel da viagem: planejado x gasto por categoria, quanto sobra por dia e gasto por pessoa. */
export function painel(v, tx, hoje = hojeLocal()) {
  const G = gastos(v, tx), orc = orcamento(v), sit = situacao(v, hoje), sobra = orc - G.total, d = dias(v);
  const cats = CATS.map(([c, nome]) => ({ c, nome, plan: planejado(v, c), gasto: G.por[c] })).filter(x => x.plan || x.gasto)
    .map(x => ({ ...x, sobra: x.plan - x.gasto, pct: x.plan ? x.gasto / x.plan * 100 : x.gasto ? Infinity : 0 }));
  return { ...G, orc, sobra, sit, dias: d, cats, porDia: sit.restantes ? Math.floor(sobra / sit.restantes) : 0,
    porPessoa: Math.round(G.total / v.pessoas), mediaDia: d ? Math.round(G.total / d) : 0, orcPorPessoa: Math.round(orc / v.pessoas) };
}

/** Dados do resumo final: categoria que mais pesou e as que passaram do planejado. */
export function resumo(v, tx, hoje = hojeLocal()) {
  const P = painel(v, tx, hoje), comGasto = P.cats.filter(x => x.gasto > 0).sort((a, b) => b.gasto - a.gasto);
  const maior = comGasto[0] ? { ...comGasto[0], parte: P.total > 0 ? comGasto[0].gasto / P.total * 100 : 0 } : null;
  return { ...P, maior, passou: P.cats.filter(x => x.plan > 0 && x.gasto > x.plan).map(x => ({ ...x, excesso: x.gasto - x.plan })).sort((a, b) => b.excesso - a.excesso),
    semPlano: P.cats.filter(x => !x.plan && x.gasto > 0) };
}

/* ---------- Gasto novo que vira lançamento ---------- */
/** Centro de custo do lançamento para uma categoria da viagem (só sugestão; a pessoa escolhe). */
export function centroPara(cat, centros) {
  const tem = id => (centros || []).some(c => c.id === id);
  const pref = { transporte: 'transporte', alimentacao: 'alimentacao', seguro: 'outros', compras: 'outros' }[cat] || 'lazer';
  return tem(pref) ? pref : tem('lazer') && cat !== 'compras' ? 'lazer' : 'outros';
}
/** Lançamento de saída lançado à mão (passa pela barreira de duplicados antes, na tela). */
export function lancamento({ date, desc, total, cat = 'outros', time = '', novoId = () => crypto.randomUUID() }) {
  if (!D(date)) throw new Error('Informe a data do gasto.');
  if (!(Number.isSafeInteger(total) && total > 0)) throw new Error('Informe o valor do gasto.');
  const d = String(desc || '').trim().slice(0, 300);
  if (!d) throw new Error('Descreva o gasto, por exemplo: Jantar.');
  return { id: novoId(), date, ...(/^([01]\d|2[0-3]):[0-5]\d$/.test(time) && { time }), desc: d, amount: -total, cat, account: 'Manual', fitid: '', importId: '', review: false, manual: true, src: 'manual' };
}
/** Nova viagem vazia (para a tela preencher). */
export const nova = (hoje = hojeLocal()) => ({ id: crypto.randomUUID(), nome: '', destino: '', ida: '', volta: '', pessoas: 1, moeda: 'BRL', codigo: '', cotacao: 1, iof: IOF_PADRAO, guardado: 0, criada: hoje, orc: {}, reservas: [], gastos: [] });
