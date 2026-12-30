// Quem me deve: empréstimos avulsos entre pessoas (amigos e família), recebimentos parciais, parcelas e prazos.
// Puro (sem DOM), testável no Node. Não importa state.js nem ui.js.
import { reparte } from './dividir-calc.js';

export const MAX_PESSOAS = 100, MAX_REGS = 1000, MAX_MOVS = 120, MAX_PARCELAS = 60, TRANSF = '_transf';
/** emprestei e paguei: a pessoa te deve (+). peguei: você deve à pessoa (−). */
export const TIPOS = { emprestei: 'Emprestei', peguei: 'Peguei emprestado', paguei: 'Paguei por alguém' };
export const TIPOS_PIX = ['cpf', 'cnpj', 'celular', 'email', 'aleatoria'];
const S = (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : '';
const D = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v + 'T12:00:00Z')) ? v : '';
const V = v => Number.isSafeInteger(v) && v > 0 && v < 1e12 ? v : 0;
const L = v => Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : [];
const O = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const novoId = () => crypto.randomUUID();

/** Chave `emprestimos`: { pessoas: [{ id, nome }], regs: [registro], chave: { pix, tipo, nome } }.
 * Registro: { id, pessoa, tipo, valor (centavos), data, desc, prazo ('' ou data; com parcelas, a da 1ª), parcelas (0 ou 2 a 60, mensais), txId (lançamento ligado),
 * novo (o app criou o lançamento), encerrado ('' ou data em que se decidiu não cobrar o resto), movs: [{ id, data, valor, txId, novo }] (recebimentos ou pagamentos) }. */
export function normaliza(o) {
  const x = O(o?.emprestimos), vistos = new Set();
  const pessoas = L(x.pessoas).map(p => ({ id: S(p.id, 60) || novoId(), nome: S(p.nome, 40) }))
    .filter(p => p.nome && !vistos.has(p.id) && vistos.add(p.id)).slice(0, MAX_PESSOAS);
  const ids = new Set(pessoas.map(p => p.id));
  // Lançamento ligado que não existe mais: o vínculo cai (o registro fica).
  const txs = Array.isArray(o?.tx) ? new Set(o.tx.map(t => t?.id).filter(Boolean)) : null;
  const tx = v => typeof v === 'string' && v && v.length <= 60 && (!txs || txs.has(v)) ? v : '';
  const usados = new Set();
  const regs = L(x.regs).map(r => {
    const id = S(r.id, 60) || novoId(), valor = V(r.valor), parcelas = Number.isInteger(r.parcelas) && r.parcelas >= 2 && r.parcelas <= MAX_PARCELAS ? r.parcelas : 0;
    const mv = new Set();
    return { id, pessoa: S(r.pessoa, 60), tipo: TIPOS[r.tipo] ? r.tipo : 'emprestei', valor, data: D(r.data), desc: S(r.desc, 120), prazo: D(r.prazo), parcelas: D(r.prazo) ? parcelas : 0,
      txId: tx(r.txId), novo: r.novo === true && !!tx(r.txId), encerrado: D(r.encerrado),
      movs: L(r.movs).map(m => ({ id: S(m.id, 60) || novoId(), data: D(m.data), valor: V(m.valor), txId: tx(m.txId), novo: m.novo === true && !!tx(m.txId) })).filter(m => m.data && m.valor && !mv.has(m.id) && mv.add(m.id)).sort((a, b) => a.data.localeCompare(b.data)).slice(-MAX_MOVS) };
  }).filter(r => r.valor && r.data && ids.has(r.pessoa) && !usados.has(r.id) && usados.add(r.id)).slice(-MAX_REGS);
  const c = O(x.chave), chave = { pix: S(c.pix, 77), tipo: TIPOS_PIX.includes(c.tipo) ? c.tipo : '', nome: S(c.nome, 25) };
  return { emprestimos: { pessoas, regs, chave } };
}

/* ---------- Datas ---------- */
const t0 = iso => Date.parse(iso + 'T12:00:00Z');
export const diasEntre = (de, ate) => Math.round((t0(ate) - t0(de)) / 864e5);
/** Soma meses mantendo o dia (31/01 + 1 mês = 28 ou 29/02). */
export function somaMeses(iso, k) {
  const [a, m, d] = iso.split('-').map(Number), alvo = new Date(Date.UTC(a, m - 1 + k, 1)), ult = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate();
  return `${alvo.getUTCFullYear()}-${String(alvo.getUTCMonth() + 1).padStart(2, '0')}-${String(Math.min(d, ult)).padStart(2, '0')}`;
}

/* ---------- Um registro ---------- */
export const sinal = r => r.tipo === 'peguei' ? -1 : 1;
export const pago = r => (r.movs || []).reduce((s, m) => s + m.valor, 0);
/** O que ainda falta. Registro encerrado (a pessoa decidiu não cobrar o resto) não deixa saldo. */
export const restante = r => r.encerrado ? 0 : Math.max(0, r.valor - pago(r));
export const quitado = r => restante(r) === 0;
/** Parcelas combinadas: valor dividido sem perder centavo, uma por mês desde o prazo. O que foi pago cobre da primeira para a última. */
export function parcelasDe(r) {
  if (!r.prazo) return [];
  const n = r.parcelas >= 2 ? r.parcelas : 1, vals = reparte(r.valor, new Array(n).fill(1));
  let sobra = pago(r);
  return vals.map((v, i) => { const p = Math.min(v, sobra); sobra -= p; return { n: i + 1, data: somaMeses(r.prazo, i), valor: v, pago: p, falta: r.encerrado ? 0 : v - p }; });
}
/** Próximo vencimento em aberto: { n, total, data, falta, dias (negativo = passou) } ou null. */
export function proximo(r, hoje) {
  if (quitado(r)) return null;
  const ps = parcelasDe(r), p = ps.find(x => x.falta > 0); if (!p) return null;
  const atrasadas = ps.filter(x => x.falta > 0 && x.data < hoje);
  return { n: p.n, total: ps.length, data: p.data, falta: p.falta, dias: diasEntre(hoje, p.data), atrasadas: atrasadas.length, faltaAtrasada: atrasadas.reduce((s, x) => s + x.falta, 0) };
}

/* ---------- Pessoas e totais ---------- */
/** Saldo de cada pessoa: positivo, ela te deve; negativo, você deve a ela. Totais a receber e a pagar, já compensados por pessoa. */
export function resumo(E) {
  const pessoas = E.pessoas.map(p => {
    const regs = E.regs.filter(r => r.pessoa === p.id), abertos = regs.filter(r => !quitado(r));
    const receber = abertos.filter(r => sinal(r) > 0).reduce((s, r) => s + restante(r), 0), pagar = abertos.filter(r => sinal(r) < 0).reduce((s, r) => s + restante(r), 0);
    return { p, regs, abertos, receber, pagar, liquido: receber - pagar };
  });
  return { pessoas, receber: pessoas.reduce((s, x) => s + Math.max(0, x.liquido), 0), pagar: pessoas.reduce((s, x) => s + Math.max(0, -x.liquido), 0) };
}
/** Frase de saldo sem julgamento: "Ana te deve R$ 350,00", "Você deve R$ 200,00 a Bruno", "Você e Ana estão quites". */
export function fraseSaldo(nome, liquido, fmt) {
  return liquido > 0 ? `${nome} te deve ${fmt(liquido)}` : liquido < 0 ? `Você deve ${fmt(-liquido)} a ${nome}` : `Você e ${nome} estão quites`;
}
/** Divide um valor recebido (ou pago) entre os registros abertos: primeiro o que vence antes, depois o mais antigo. Sobra vai no último. */
export function distribui(regs, valor) {
  const abertos = regs.filter(r => !quitado(r)).sort((a, b) => (a.prazo || '9999').localeCompare(b.prazo || '9999') || a.data.localeCompare(b.data));
  const out = []; let falta = valor;
  for (const r of abertos) { if (falta <= 0) break; const v = Math.min(falta, restante(r)); out.push({ reg: r, valor: v }); falta -= v; }
  if (falta > 0 && out.length) out[out.length - 1].valor += falta;
  return out;
}

/* ---------- Prazos ---------- */
/** Prazos que passaram ou vencem em até `dias` dias. [{ reg, pessoa, prox, passou }], o mais urgente primeiro. */
export function alertas(E, hoje, dias = 3) {
  const nome = new Map(E.pessoas.map(p => [p.id, p.nome]));
  return E.regs.map(reg => ({ reg, pessoa: nome.get(reg.pessoa) || 'Alguém', prox: proximo(reg, hoje) }))
    .filter(a => a.prox && a.prox.dias <= dias).map(a => ({ ...a, passou: a.prox.dias < 0 }))
    .sort((a, b) => a.prox.dias - b.prox.dias);
}

/* ---------- Lançamentos ligados ---------- */
/** Ids de lançamentos já ligados a algum registro ou recebimento. */
export const ligados = E => new Set(E.regs.flatMap(r => [r.txId, ...r.movs.map(m => m.txId)]).filter(Boolean));
/** Lançamentos que podem ter nascido de um empréstimo: saídas (dir -1) ou entradas (dir 1) ainda não ligadas, mais recentes primeiro. */
export function candidatos(tx, E, dir, { desde = '', valor = 0, limite = 40 } = {}) {
  const ja = ligados(E);
  return (tx || []).filter(t => Math.sign(t.amount) === dir && !ja.has(t.id) && t.date >= desde && t.cat !== '_invest')
    .sort((a, b) => (valor ? (Math.abs(b.amount) === valor) - (Math.abs(a.amount) === valor) : 0) || b.date.localeCompare(a.date) || Math.abs(b.amount) - Math.abs(a.amount)).slice(0, limite);
}
/** Centro de custo do lançamento novo de um recebimento ou pagamento. Em "paguei por alguém" ligado a um gasto que ficou no centro de custo
 * (só parte era da outra pessoa), a devolução entra no mesmo centro e abate o gasto; nos outros casos, Transferência. */
export function centroDoMov(r, tx) {
  if (r.tipo !== 'paguei' || !r.txId) return TRANSF;
  const t = (tx || []).find(x => x.id === r.txId);
  return t && !String(t.cat).startsWith('_') ? t.cat : TRANSF;
}
/** Descrição curta do lançamento que o app cria. */
export function descLanc(tipo, nome, mov) {
  if (!mov) return tipo === 'peguei' ? `Empréstimo de ${nome}` : tipo === 'paguei' ? `Paguei por ${nome}` : `Empréstimo para ${nome}`;
  return tipo === 'peguei' ? `Devolução para ${nome} (empréstimo)` : `${nome} devolveu (empréstimo)`;
}

/* ---------- Cobrança ---------- */
export const MODOS = { gentil: 'Lembrete gentil', data: 'Combinar uma data', parcela: 'Lembrar da parcela' };
/**
 * Mensagem curta e educada para lembrar alguém. `itens`: [{ desc, data }]; `prox`: próximo vencimento; `pix`: código copia e cola (opcional).
 * `fmt` formata centavos e `dia` formata datas (vêm da tela, para o -calc ficar puro).
 */
export function mensagemCobranca({ nome, valor, itens = [], prox = null, pix = '', modo = 'gentil', fmt, dia }) {
  const de = itens.length === 1 ? ` ${itens[0].desc ? `de ${itens[0].desc.replace(/^./, c => c.toLowerCase())}` : 'que te emprestei'} (${dia(itens[0].data)})` : itens.length > 1 ? ' que ficou em aberto entre a gente' : '';
  const linhas = [`Oi, ${nome}! Tudo bem?`];
  if (modo === 'parcela' && prox) linhas.push(`Passando para lembrar da parcela ${prox.n} de ${prox.total}, de ${fmt(prox.falta)}, ${prox.dias < 0 ? `que era para ${dia(prox.data)}` : `para ${dia(prox.data)}`}.`);
  else if (modo === 'data') linhas.push(`Sobre os ${fmt(valor)}${de}: consegue me dizer uma data que fica boa para você acertar? Pode ser em partes, se for mais fácil.`);
  else linhas.push(`Passando só para lembrar dos ${fmt(valor)}${de}${prox && prox.dias < 0 ? `, que a gente tinha combinado para ${dia(prox.data)}` : ''}. Quando der, me avisa.`);
  if (pix) linhas.push('', 'Se ajudar, aqui vai o Pix copia e cola:', pix);
  linhas.push('', 'Um abraço!');
  return linhas.join('\n');
}
