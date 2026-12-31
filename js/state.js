export const RECEITA = '_receita', TRANSF = '_transf', INVEST = '_invest';
export const SPECIAL = [{ id: RECEITA, name: 'Receita' }, { id: TRANSF, name: 'Transferência entre contas' }, { id: INVEST, name: 'Investimento ou resgate' }];
export const DEFAULT_CENTERS = [
  ['moradia', 'Moradia'], ['alimentacao', 'Alimentação'], ['transporte', 'Transporte'], ['saude', 'Saúde'], ['educacao', 'Educação'],
  ['lazer', 'Lazer'], ['assinaturas', 'Assinaturas'], ['impostos', 'Impostos e taxas'], ['outros', 'Outros'],
].map(([id, name]) => ({ id, name }));
export const CLASSES = {
  posfixado: 'Pós-fixado', prefixado: 'Prefixado', ipca: 'IPCA+', fundos: 'Fundos de investimento', fii: 'Fundos imobiliários',
  etf: 'ETFs', acoes: 'Ações', exterior: 'Exterior e BDRs', cripto: 'Criptoativos', outros: 'Outros',
};
import { normalizaExtras } from './extras-estado.js';
import { extrasDivida, normalizaSaida } from './saida-calc.js';
export const uid = () => crypto.randomUUID();
export const emptyState = () => ({ schema: 1, demo: false, centers: DEFAULT_CENTERS.map(c => ({ ...c })), rules: [], tx: [], accounts: [], imports: [], assets: [], profile: null, consent: null, backupAt: '', groups: [], plan: emptyPlan(), tools: emptyTools(), bills: [], ...normalizaExtras({}) });
export const emptyPlan = () => ({ method: '', income: 0, save: 0, maps: {}, amounts: {}, notes: {} });
export const emptyTools = () => ({ debts: [], extra: 0, desafio: { start: '', base: 100, reverse: false, done: [] } });
const METODOS = ['kakebo', 'r503020', 'basezero', 'envelopes', 'potes'], GRUPOS = ['sobrevivencia', 'opcionais', 'cultura', 'extras', 'necessidades', 'desejos', 'educacao', 'diversao', 'doacao'];

const S = (v, n = 300) => typeof v === 'string' ? v.slice(0, n) : '';
const D = v => /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
const I = v => Number.isSafeInteger(v) ? v : 0;
const L = v => Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : [];
const HORA = v => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v), ORIGENS_TX = ['extrato', 'manual', 'voz', 'colar', 'auto'];

const hojeLocal = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
export const MAX_DIVIDAS = 30;
/** Dívidas em aberto (as quitadas ficam guardadas só para o histórico e as conquistas). */
export const dividasAbertas = debts => (debts || []).filter(d => d.balance > 0 && !d.quitada);
export const dividasQuitadas = debts => (debts || []).filter(d => d.quitada);
/** Dívida com saldo 0 vira quitada com data (a que veio ou hoje), em vez de sumir. Saldo de volta acima de 0 reabre. Até 30 abertas e 30 quitadas. */
function dividas(lista, V) {
  const ds = L(lista).map(d => {
    // Campos novos opcionais (Saída do vermelho): tipo, credor, venc, negativada, origem, propostas, acordo. Só entram se vierem válidos.
    const n = { id: S(d.id, 60) || uid(), name: S(d.name, 60) || 'Dívida', balance: V(d.balance), rate: Number.isInteger(d.rate) && d.rate >= 0 && d.rate <= 10000 ? d.rate : 0, min: V(d.min), ...extrasDivida(d) };
    if (n.balance > 0) return n;
    if ((d.balance !== 0 || !S(d.name, 60)) && !D(d.quitada)) return null; // saldo inválido (lixo): sai, como antes
    return { ...n, quitada: D(d.quitada) || hojeLocal(), ...(V(d.antes) > 0 && { antes: V(d.antes) }) };
  }).filter(Boolean);
  const abertas = ds.filter(d => !d.quitada).slice(0, MAX_DIVIDAS), quitadas = ds.filter(d => d.quitada).sort((a, b) => a.quitada.localeCompare(b.quitada)).slice(-MAX_DIVIDAS);
  return [...abertas, ...quitadas];
}

/** Aceita qualquer objeto (inclusive cópia restaurada) e devolve um estado íntegro. */
export function normalizeState(o) {
  const s = emptyState(); if (!o || typeof o !== 'object') return s;
  const centers = L(o.centers).map(c => ({ id: S(c.id, 60), name: S(c.name, 40) })).filter(c => c.id && c.name && !c.id.startsWith('_'));
  if (centers.length) s.centers = centers;
  if (!s.centers.some(c => c.id === 'outros')) s.centers.push({ id: 'outros', name: 'Outros' });
  const ok = new Set([...s.centers, ...SPECIAL].map(c => c.id)), cat = c => ok.has(c) ? c : 'outros';
  s.demo = o.demo === true;
  // time: hora da compra 'HH:MM' (opcional; extratos e faturas costumam ter só a data). src: de onde veio (extrato, manual, voz, colar, auto).
  s.tx = L(o.tx).map(t => ({ id: S(t.id, 60) || uid(), date: D(t.date), ...(HORA(t.time) && { time: t.time }), desc: S(t.desc), amount: I(t.amount), cat: cat(t.cat), account: S(t.account, 80), fitid: S(t.fitid, 120), importId: S(t.importId, 60), review: t.review === true, manual: t.manual === true, ...(ORIGENS_TX.includes(t.src) && { src: t.src }), ...(t.demo === true && { demo: true }) })).filter(t => t.date && t.amount);
  s.rules = L(o.rules).map(r => ({ key: S(r.key, 80), dir: r.dir === 'in' ? 'in' : 'out', cat: cat(r.cat) })).filter(r => r.key.length >= 3);
  s.accounts = L(o.accounts).map(a => ({ name: S(a.name, 80), type: a.type === 'cartao' ? 'cartao' : 'conta', ext: S(a.ext, 120), ...(a.demo === true && { demo: true }) })).filter(a => a.name);
  s.imports = L(o.imports).map(i => ({ id: S(i.id, 60), file: S(i.file, 160), at: S(i.at, 40), kind: i.kind === 'carteira' ? 'carteira' : 'extrato', account: S(i.account, 80), count: I(i.count), balance: Number.isSafeInteger(i.balance) ? i.balance : null, balanceDate: D(i.balanceDate), ...(i.demo === true && { demo: true }) }));
  s.assets = L(o.assets).map(a => ({ id: S(a.id, 60) || uid(), name: S(a.name, 160), cls: CLASSES[a.cls] ? a.cls : 'outros', issuer: S(a.issuer, 120), inst: S(a.inst, 120), value: I(a.value), issue: D(a.issue), maturity: D(a.maturity), liquid: a.liquid === true, source: a.source === 'b3' ? 'b3' : 'manual', refDate: D(a.refDate), ticker: typeof a.ticker === 'string' && /^[A-Z0-9]{4,12}$/.test(a.ticker) ? a.ticker : '', qty: Number.isFinite(a.qty) && a.qty > 0 && a.qty < 1e12 ? Math.round(a.qty * 1e6) / 1e6 : 0, ...(a.demo === true && { demo: true }) })).filter(a => a.name && a.value > 0);
  if (o.profile && typeof o.profile === 'object' && o.profile.answers && typeof o.profile.answers === 'object')
    s.profile = { answers: Object.fromEntries(Object.entries(o.profile.answers).filter(([k, v]) => /^[a-z]{1,20}$/.test(k) && Number.isInteger(v) && v >= 0 && v <= 3)), date: D(o.profile.date), ...(o.profile.demo === true && { demo: true }) };
  s.backupAt = S(o.backupAt, 40);
  // Grupos de finanças compartilhadas: só existem no cofre pessoal (a chave do grupo é segredo de cada membro).
  s.groups = L(o.groups).map(g => ({ id: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(g.id) ? g.id : '', name: S(g.name, 60) || 'Grupo', key: /^[A-Za-z0-9+/]{43}=$/.test(g.key) ? g.key : '' })).filter((g, i, a) => g.id && g.key && a.findIndex(x => x.id === g.id) === i);
  // Planejamento do mês e ferramentas (ficam no cofre cifrado, como o resto).
  const P = o.plan && typeof o.plan === 'object' ? o.plan : {}, V = v => Number.isSafeInteger(v) && v >= 0 && v < 1e12 ? v : 0, obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  const centros = new Set(s.centers.map(c => c.id));
  s.plan = { method: METODOS.includes(P.method) ? P.method : '', income: V(P.income), save: V(P.save),
    maps: Object.fromEntries(Object.entries(obj(P.maps)).filter(([m]) => METODOS.includes(m)).map(([m, x]) => [m, Object.fromEntries(Object.entries(obj(x)).filter(([c, g]) => centros.has(c) && GRUPOS.includes(g)))])),
    amounts: Object.fromEntries(Object.entries(obj(P.amounts)).filter(([m]) => m === 'basezero' || m === 'envelopes').map(([m, x]) => [m, Object.fromEntries(Object.entries(obj(x)).filter(([c, v]) => (centros.has(c) || c === '_poupar') && V(v) > 0))])),
    notes: Object.fromEntries(Object.entries(obj(P.notes)).filter(([k, v]) => /^\d{4}-\d{2}$/.test(k) && typeof v === 'string' && v.trim()).sort().slice(-24).map(([k, v]) => [k, v.slice(0, 2000)])) };
  const T = obj(o.tools), DS = obj(T.desafio);
  s.tools = { debts: dividas(T.debts, V), extra: V(T.extra), ...(T.saida && typeof T.saida === 'object' && { saida: normalizaSaida(T.saida) }),
    desafio: { start: D(DS.start), base: V(DS.base) || 100, reverse: DS.reverse === true, done: [...new Set(Array.isArray(DS.done) ? DS.done.filter(n => Number.isInteger(n) && n >= 1 && n <= 52) : [])].sort((a, b) => a - b) } };
  // Contas a vencer: mensais (dia do mês) ou únicas (data). paid guarda os meses pagos (AAAA-MM).
  s.bills = L(o.bills).map(b => ({ id: S(b.id, 60) || uid(), name: S(b.name, 60), amount: V(b.amount), kind: b.kind === 'unica' ? 'unica' : 'mensal', day: Number.isInteger(b.day) && b.day >= 1 && b.day <= 31 ? b.day : 1, date: D(b.date), cat: centros.has(b.cat) ? b.cat : '', paid: [...new Set(Array.isArray(b.paid) ? b.paid.filter(m => /^\d{4}-\d{2}$/.test(m)) : [])].sort().slice(-36) })).filter(b => b.name && (b.kind === 'mensal' || b.date)).slice(0, 100);
  Object.assign(s, normalizaExtras(o));
  if (o.consent) s.consent = { version: S(o.consent.version, 20), date: S(o.consent.date, 40) };
  return s;
}
