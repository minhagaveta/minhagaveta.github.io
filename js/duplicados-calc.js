// Barreira única contra lançamentos repetidos e leitura de horários. Puro (sem DOM), testável no Node.
// Vale para todos os caminhos de entrada: importação, lançamento à mão, falando, colado do banco e automático.
// Não importa state.js nem finance.js (o estado importa este arquivo): a identidade do estabelecimento mora aqui e finance.js a reexporta.
import { plain } from './parsers.js';

export const MAX_NAO_DUP = 3000, MAX_LIXEIRA = 50;
/** De onde veio um lançamento. "extrato" é o registro oficial do banco (arquivo importado). */
export const ORIGENS = { extrato: 'Extrato ou fatura importado', manual: 'Lançado à mão', voz: 'Lançado falando', colar: 'Colado do banco', auto: 'Lançamento automático' };
export const origem = t => ORIGENS[t?.src] ? t.src : t?.importId ? 'extrato' : 'manual';
/** Lançado pela pessoa (ou pelo app), e não pelo arquivo do banco. */
export const naMao = t => origem(t) !== 'extrato';
const digitado = t => ['manual', 'voz'].includes(origem(t)); // a pessoa pode ter errado data, hora ou centavos

/* ---------- Horário ---------- */
export const horaValida = v => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : '';
export const minutos = v => horaValida(v) ? +v.slice(0, 2) * 60 + +v.slice(3) : null;
const hm = (h, m = 0) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
/** Hora atual do aparelho, 'HH:MM'. */
export const horaAgora = (d = new Date()) => hm(d.getHours(), d.getMinutes());
/** Diferença em minutos entre duas horas, ou null se faltar uma. */
export const difHora = (a, b) => { const x = minutos(a), y = minutos(b); return x === null || y === null ? null : Math.abs(x - y); };
const diasEntre = (a, b) => Math.round(Math.abs(Date.parse(a + 'T12:00:00Z') - Date.parse(b + 'T12:00:00Z')) / 864e5);

/* ---------- Horário falado ---------- */
// "às 14h", "14h30", "às 2 da tarde", "10 e meia", "meio-dia", "agora", "de manhã" (aproximado).
const PERIODO = { manha: 9, tarde: 15, noite: 20, madrugada: 3, cedo: 8 };
const ajustaPeriodo = (h, p) => !p ? h : /tarde|noite/.test(p) && h < 12 ? h + 12 : /noite/.test(p) && h === 12 ? 0 : h;
const PRE = '(?:(?:hoje |ontem |anteontem )?(?:[àa]s|l[áa] pel[ao]s|por volta d[ae]s?|perto d[ae]s?|umas|pel[ao]s|[àa]|de)\\s+)';
const POS = '(?:\\s+(?:da|de)\\s+(manh[ãa]|tarde|noite|madrugada))?';
const HORA_RX = [
  // 14:30, 14h30, 14 h 30
  [new RegExp(`${PRE}?\\b(\\d{1,2})\\s*[:h]\\s*(\\d{2})\\b(?:\\s*(?:min|minutos))?${POS}`, 'giu'), m => [+m[1], +m[2], m[3]]],
  // 14h, 14 horas, 2 horas e 15, 10 horas e meia
  [new RegExp(`${PRE}?\\b(\\d{1,2})\\s*(?:h|hs|hrs?|horas?)(?![\\p{L}\\d])(?:\\s+e\\s+(meia|\\d{1,2})(?:\\s*min(?:utos)?)?)?${POS}`, 'giu'), m => [+m[1], m[2] === 'meia' ? 30 : +(m[2] || 0), m[3]]],
  // às 2, às 10 e meia, às 8 da noite (precisa de "às" ou parecido para não confundir com valores)
  [new RegExp(`${PRE}\\b(\\d{1,2})(?:\\s+e\\s+(meia|\\d{1,2}(?=\\s*min)))?(?:\\s*min(?:utos)?)?(?![\\d.,]|\\s*(?:reais|real|conto|contos|pila|mil|centavos))${POS}(?=\\s*$|\\s*[,.;!?]|\\s+(?:e|eu|gastei|paguei|comprei|recebi|ganhei|no|na|em|com|hoje|ontem|anteontem|foi)(?![\\p{L}]))`, 'giu'), m => [+m[1], m[2] === 'meia' ? 30 : +(m[2] || 0), m[3]], true],
  [/(?:(?:[àa]o|por volta do|perto do|lá pelo|la pelo)\s+)?\bmeio[\s-]dia(?:\s+e\s+(meia|\d{1,2}))?/giu, m => [12, m[1] === 'meia' ? 30 : +(m[1] || 0)]],
  [/(?:(?:[àa]|por volta da|perto da)\s+)?\bmeia[\s-]noite(?:\s+e\s+(meia|\d{1,2}))?/giu, m => [0, m[1] === 'meia' ? 30 : +(m[1] || 0)]],
];
const AGORA_RX = /\b(?:agora(?:\s+(?:h[áa]\s+pouco|mesmo|pouco))?|agorinha|neste momento|nesse momento)(?![\p{L}])/giu;
const PERIODO_RX = /\b(?:(?:hoje|ontem|anteontem)\s+)?(?:de|pela|na|[àa]|durante a)\s+(manh[ãa]|tarde|noite|madrugada)(?![\p{L}])|\b(?:hoje|ontem)\s+(cedo)(?![\p{L}])/giu;
const MARCA = 'zqhora', enc = s => s.replace(/\d/g, d => 'abcdefghij'[d]), dec = s => s.replace(/[a-j]/g, c => c.charCodeAt(0) - 97);
const marca = (h, m, aprox) => ` ${MARCA}${aprox ? 'x' : 'y'}${enc(hm(h, m).replace(':', ''))} `;

/**
 * Troca as horas faladas por marcas que sobrevivem à leitura da frase (lerFala) e depois são lidas por `tirarHora`.
 * Mantém "hoje", "ontem" e "anteontem" para a data. `agora`: 'HH:MM' (hora do aparelho).
 */
export function marcarHoras(texto, agora = horaAgora()) {
  let t = String(texto ?? '');
  for (const [rx, f, exige] of HORA_RX) t = t.replace(rx, (...a) => {
    const m = a.slice(0, -2), [h, mi, p] = f(m), hh = ajustaPeriodo(h, p ? plain(p) : '');
    if (exige && !/[àa]s|pel|volta|perto|umas/i.test(m[0])) return m[0];
    if (!(hh >= 0 && hh <= 23 && mi >= 0 && mi <= 59)) return m[0];
    return (/\b(hoje|ontem|anteontem)\b/i.exec(m[0])?.[0] || '') + marca(hh, mi, false);
  });
  const [ah, am] = agora.split(':').map(Number);
  t = t.replace(AGORA_RX, () => marca(ah, am, false));
  t = t.replace(PERIODO_RX, (m0, p, cedo) => (/\b(hoje|ontem|anteontem)\b/i.exec(m0)?.[0] || '') + marca(PERIODO[plain(p || cedo)], 0, true));
  return t.replace(/\s+/g, ' ').trim();
}
/** Lê e tira a marca de hora de uma descrição: { desc, time, aprox }. */
export function tirarHora(desc) {
  const rx = new RegExp(`${MARCA}([xy])([a-j]{4})`, 'gi'); let time = '', aprox = false;
  const limpo = String(desc ?? '').replace(rx, (m, x, d) => { if (!time) { const s = dec(d.toLowerCase()); time = horaValida(`${s.slice(0, 2)}:${s.slice(2)}`); aprox = x.toLowerCase() === 'x'; } return ' '; }).replace(/\s+/g, ' ').trim();
  return { desc: limpo.replace(/^./, c => c.toUpperCase()), time, aprox };
}
/** Depois de lerFala: tira as marcas das descrições. Uma hora dita solta (", às 14h, gastei...") vale para quem ficou sem hora. */
export function aplicarHoras(itens, marcado) {
  const out = (itens || []).map(x => ({ ...x, ...tirarHora(x.desc) })), soltas = [...String(marcado ?? '').matchAll(new RegExp(`${MARCA}[xy][a-j]{4}`, 'gi'))];
  if (soltas.length === 1) { const h = tirarHora(soltas[0][0]); for (const x of out) if (!x.time) Object.assign(x, { time: h.time, aprox: h.aprox }); }
  for (const x of out) if (!x.desc) x.desc = x.amount > 0 ? 'Entrada' : 'Gasto';
  return out;
}
/** Atalho para uma frase só: a primeira hora dita, ou ''. */
export const horaDaFala = (texto, agora) => tirarHora(marcarHoras(texto, agora)).time;

/* ---------- Identidade e semelhança da descrição ---------- */
const NOISE = /\b(compra|compras|no|na|de|do|da|dos|das|em|com|cartao|debito|credito|visa|mastercard|elo|pix|enviado|enviada|recebido|recebida|pelo|por|transferencia|transf|ted|doc|pagamento|pagto|pgto|efetuado|parcela|parc|via|qr|code|qrcode|br|bra|ltda|sa|me|eireli|cp|agencia|conta|banco)\b/g;
/** Identidade do estabelecimento: sem números, datas nem termos genéricos. */
export const merchantKey = d => plain(d).replace(/[^a-z ]+/g, ' ').replace(NOISE, ' ').split(/\s+/).filter(w => w.length > 1).slice(0, 4).join(' ');
const palavras = d => plain(d).replace(/[^a-z ]+/g, ' ').replace(NOISE, ' ').split(/\s+/).filter(w => w.length >= 4);
/** 2: mesma identidade; 1: parecida (uma palavra de 4+ letras em comum, ou uma dentro da outra, como mercado e supermercado); 0: nada em comum. */
export function semelhanca(a, b) {
  const ka = merchantKey(a), kb = merchantKey(b);
  if (ka && ka === kb) return 2;
  if (ka && kb && (` ${ka} `.includes(` ${kb} `) || ` ${kb} `.includes(` ${ka} `))) return 2;
  const pa = palavras(a), pb = palavras(b);
  return pa.some(x => pb.some(y => x === y || (x.length >= 5 && y.includes(x)) || (y.length >= 5 && x.includes(y)))) ? 1 : 0;
}
const mesmaDesc = (a, b) => plain(a.desc).replace(/\s+/g, ' ') === plain(b.desc).replace(/\s+/g, ' ');

/* ---------- Classificação de um par ---------- */
export const NIVEIS = { certo: 'Repetido com certeza', provavel: 'Provavelmente o mesmo', talvez: 'Pode ser o mesmo' };
const ORDEM = { certo: 3, provavel: 2, talvez: 1, '': 0 };
/** Valor quase igual: arredondamento de quem digitou ("gastei 68" para 67,90) ou diferença de até 1%. */
function quaseIgual(a, b) {
  const d = Math.abs(Math.abs(a.amount) - Math.abs(b.amount)); if (!d) return true;
  const dig = [a, b].find(digitado); if (!dig) return false;
  return d <= Math.round(Math.max(Math.abs(a.amount), Math.abs(b.amount)) * 0.01) || (d < 100 && Math.abs(dig.amount) % 100 === 0);
}
const fmt = c => (Math.abs(c) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * Compara dois lançamentos. Devolve { nivel: 'certo'|'provavel'|'talvez'|'', pontos, motivos: [frases] }.
 * Regras: mesmo sinal; valor igual em centavos (quase igual só com descrição muito parecida e um dos dois digitado);
 * mesma data, ou um dia de diferença quando um veio do extrato ou foi digitado; hora até 30 min é "mesma", até 2 h "talvez", mais que isso são gastos diferentes;
 * contas diferentes só quando um foi lançado na mão. Dois do mesmo arquivo nunca são o mesmo (o banco lista cada um).
 */
export function classificaDuplicado(a, b) {
  const nada = { nivel: '', pontos: 0, motivos: [] };
  if (!a || !b || a === b || (a.id && a.id === b.id)) return nada;
  if (!a.amount || Math.sign(a.amount) !== Math.sign(b.amount) || !a.date || !b.date) return nada;
  const oa = origem(a), ob = origem(b), mesmaConta = a.account === b.account;
  if (oa === 'extrato' && ob === 'extrato') {
    if (a.importId && a.importId === b.importId) return nada;
    if (!mesmaConta) return nada;
    if (a.fitid && b.fitid) return a.fitid === b.fitid ? { nivel: 'certo', pontos: 9, motivos: ['mesmo código do banco (FITID) na mesma conta'] } : nada;
  }
  if (a.fitid && a.fitid === b.fitid && mesmaConta) return { nivel: 'certo', pontos: 9, motivos: ['mesmo código do banco (FITID) na mesma conta'] };
  const motivos = [], dias = diasEntre(a.date, b.date), umDia = [a, b].some(t => origem(t) === 'extrato' || digitado(t));
  if (dias > 1 || (dias === 1 && !umDia)) return nada;
  const sim = semelhanca(a.desc, b.desc), igualValor = a.amount === b.amount;
  if (!igualValor && !(sim === 2 && quaseIgual(a, b))) return nada;
  let pontos = 0;
  motivos.push(igualValor ? `mesmo valor (R$ ${fmt(a.amount)})` : `valor quase igual (R$ ${fmt(a.amount)} e R$ ${fmt(b.amount)}), o que acontece quando alguém arredonda os centavos ao lançar`);
  if (!igualValor) pontos -= 1;
  if (dias === 0) { pontos += 3; motivos.push('mesma data'); } else motivos.push('um dia de diferença: o banco às vezes registra no dia seguinte, e quem lança na mão pode errar o dia');
  const dh = dias === 0 ? difHora(a.time, b.time) : null;
  if (dh !== null) {
    if (dh > 120) return nada; // mesma data, horários bem diferentes: dois gastos (como dois cafés)
    if (dh <= 30) { pontos += 2; motivos.push(dh ? `horários próximos (${dh} min de diferença)` : 'mesmo horário'); }
    else motivos.push(`horários um pouco diferentes (${Math.floor(dh / 60) ? `${Math.floor(dh / 60)} h ` : ''}${dh % 60 ? `${dh % 60} min` : ''}`.trim() + ' de diferença): pode ser só a lembrança da hora');
  } else if (dias === 0 && (a.time || b.time)) motivos.push('só um dos dois tem hora, então a comparação foi pelo dia');
  if (sim === 2) { pontos += 2; motivos.push('mesma descrição'); } else if (sim === 1) { pontos += 1; motivos.push('descrições parecidas'); } else { pontos -= 1; motivos.push('descrições diferentes'); }
  if (mesmaConta) pontos += 1; else motivos.push('contas diferentes: quem lança na mão costuma usar outra conta antes de importar o extrato');
  // Repetido com certeza: o mesmo registro do banco gravado duas vezes, nunca algo digitado (dois cafés iguais existem).
  if (mesmaConta && dias === 0 && igualValor && mesmaDesc(a, b) && !digitado(a) && !digitado(b)) {
    const duasImport = oa === 'extrato' && ob === 'extrato';
    const mesmaHora = horaValida(a.time) && a.time === b.time;
    if (duasImport || mesmaHora) return { nivel: 'certo', pontos: 9, motivos: [duasImport ? 'mesma conta, data, valor e descrição de outro arquivo já importado' : 'mesma conta, data, hora, valor e descrição'] };
  }
  const nivel = pontos >= 4 && !(dh > 30) ? 'provavel' : pontos >= 1 ? 'talvez' : ''; // de 30 min a 2 h de diferença: no máximo "talvez"
  return { nivel, pontos, motivos };
}

/* ---------- Busca ---------- */
const chavePar = (a, b) => a < b ? a + '|' + b : b + '|' + a;
const conjuntoNaoDup = state => new Set((state.dup?.naoDup || []).map(([a, b]) => chavePar(a, b)));
/** Já confirmados como diferentes pela pessoa. */
export const confirmadoDiferente = (state, a, b) => conjuntoNaoDup(state).has(chavePar(a, b));
const somaDia = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
/** Índice por data, para comparar muitos de uma vez (importação). */
export function indice(tx) { const m = new Map(); for (const t of tx || []) { if (!m.has(t.date)) m.set(t.date, []); m.get(t.date).push(t); } return m; }

/**
 * A barreira: lançamentos já gravados que parecem o mesmo que `novo`, do mais certo ao menos.
 * Use em qualquer caminho de entrada, antes de gravar. Devolve [{ tx, nivel, pontos, motivos }].
 * opções: { idx (de `indice`), ignorar: Set de ids }.
 */
export function procuraParecidos(state, novo, { idx, ignorar } = {}) {
  if (!novo?.date || !novo.amount) return [];
  const nd = conjuntoNaoDup(state), out = [], pool = idx ? [-1, 0, 1].flatMap(n => idx.get(somaDia(novo.date, n)) || []) : (state.tx || []);
  for (const t of pool) {
    if (t === novo || (novo.id && t.id === novo.id) || ignorar?.has(t.id)) continue;
    if (novo.id && nd.has(chavePar(novo.id, t.id))) continue;
    const c = classificaDuplicado(novo, t); if (c.nivel) out.push({ tx: t, ...c });
  }
  return out.sort((x, y) => ORDEM[y.nivel] - ORDEM[x.nivel] || y.pontos - x.pontos || difDia(x.tx, novo) - difDia(y.tx, novo));
}
const difDia = (a, b) => diasEntre(a.date, b.date) * 1440 + (difHora(a.time, b.time) ?? 720);

/** Pares parecidos entre os lançamentos já gravados (para a tela Revisar duplicados). Cada lançamento aparece em um par só, o mais provável. */
export function paresParecidos(state, { niveis = ['certo', 'provavel', 'talvez'] } = {}) {
  const tx = [...(state.tx || [])].filter(t => t.date && t.amount).sort((a, b) => a.date.localeCompare(b.date)), nd = conjuntoNaoDup(state), cand = [];
  for (let i = 0; i < tx.length; i++) for (let j = i + 1; j < tx.length && diasEntre(tx[i].date, tx[j].date) <= 1; j++) {
    const a = tx[i], b = tx[j]; if (nd.has(chavePar(a.id, b.id))) continue;
    const c = classificaDuplicado(a, b); if (c.nivel && niveis.includes(c.nivel)) cand.push({ a, b, ...c });
  }
  cand.sort((x, y) => ORDEM[y.nivel] - ORDEM[x.nivel] || y.pontos - x.pontos);
  const usados = new Set(), out = [];
  for (const p of cand) { if (usados.has(p.a.id) || usados.has(p.b.id)) continue; usados.add(p.a.id); usados.add(p.b.id); out.push(p); }
  return out.sort((x, y) => y.a.date.localeCompare(x.a.date) || ORDEM[y.nivel] - ORDEM[x.nivel]);
}
/**
 * Importação: para cada linha nova (sem `dup`), o lançamento feito na mão (à mão, falando, colado ou automático) que parece o mesmo.
 * Os repetidos do próprio extrato na mesma conta continuam com markDuplicates (conta por ocorrência). Cada lançamento existente casa com uma linha só.
 * Devolve uma lista paralela a `rows`: { tx, nivel, motivos } ou null.
 */
export function parecidosImportacao(state, rows, conta) {
  const idx = indice((state.tx || []).filter(naMao)), usados = new Set();
  return (rows || []).map(r => {
    if (r.dup) return null;
    const novo = { id: r.id, date: r.date, time: r.time || '', desc: r.desc, amount: r.amount, account: conta, fitid: r.fitid || '', src: 'extrato', importId: '(novo)' };
    const p = procuraParecidos(state, novo, { idx, ignorar: usados })[0];
    if (p) usados.add(p.tx.id);
    return p || null;
  });
}
/** Qual fica, em geral: o do extrato (registro oficial); entre dois lançados na mão, o que já estava (ou o primeiro). */
export function sugereManter(a, b) { return naMao(a) && !naMao(b) ? b : a; }

/* ---------- Manter só um ---------- */
const CAMPOS_TX = ['id', 'date', 'time', 'desc', 'amount', 'cat', 'account', 'fitid', 'importId', 'review', 'manual', 'src', 'demo'];
const copia = t => Object.fromEntries(CAMPOS_TX.filter(k => t[k] !== undefined && t[k] !== '').map(k => [k, t[k]]));
/** Junta no que fica o que só o outro tinha: a hora e o centro de custo escolhido na mão; se o que fica foi digitado, ele passa a ser da conta do extrato. */
export function mescla(manter, apagar) {
  if (!horaValida(manter.time) && horaValida(apagar.time)) manter.time = apagar.time;
  if (naMao(apagar) && !naMao(manter) && apagar.cat && (!manter.manual || manter.review)) { manter.cat = apagar.cat; manter.review = false; manter.manual = true; }
  if (!naMao(apagar) && naMao(manter)) { manter.account = apagar.account; if (!manter.fitid && apagar.fitid) manter.fitid = apagar.fitid; }
  return manter;
}
/**
 * Fica `manter`, sai `apagar` (que pode ainda nem ter sido gravado). O que sai vai para a lixeira curta (últimos 50) e pode voltar.
 * Também passa para `manter` as marcas dos lançamentos automáticos que apontavam para o que saiu.
 */
export function mantemUm(state, manter, apagar, agora = new Date().toISOString()) {
  state.dup ||= { naoDup: [], lixeira: [] };
  const antes = { id: manter.id, cat: manter.cat, time: manter.time || '', review: manter.review, manual: manter.manual, account: manter.account, fitid: manter.fitid || '' };
  mescla(manter, apagar);
  state.tx = state.tx.filter(t => t !== apagar && t.id !== apagar.id);
  for (const d of state.recur?.done || []) if (d.tx === apagar.id) { d.tx = manter.id; if (d.st === 'lancado' && !naMao(manter)) d.st = 'extrato'; }
  state.dup.naoDup = state.dup.naoDup.filter(([a, b]) => a !== apagar.id && b !== apagar.id);
  const item = { tx: copia(apagar), manteve: manter.id, antes, at: agora };
  state.dup.lixeira = [...state.dup.lixeira, item].slice(-MAX_LIXEIRA);
  return item;
}
/** "São diferentes, manter os dois": guarda o par para não perguntar de novo. */
export function marcaDiferentes(state, a, b) {
  state.dup ||= { naoDup: [], lixeira: [] };
  if (!a || !b || a === b || confirmadoDiferente(state, a, b)) return;
  state.dup.naoDup = [...state.dup.naoDup, [a, b]].slice(-MAX_NAO_DUP);
}
/** Devolve um lançamento da lixeira (o último, sem índice) e desfaz o que a junção mudou no que ficou. Devolve o lançamento ou null. */
export function devolver(state, i = (state.dup?.lixeira?.length ?? 0) - 1) {
  const L = state.dup?.lixeira || [], item = L[i]; if (!item) return null;
  state.dup.lixeira = L.filter((_, k) => k !== i);
  if (state.tx.some(t => t.id === item.tx.id)) return null;
  const t = { ...item.tx, time: item.tx.time || '', fitid: item.tx.fitid || '', importId: item.tx.importId || '', review: item.tx.review === true, manual: item.tx.manual === true };
  if (!t.time) delete t.time;
  state.tx.push(t);
  const k = state.tx.find(x => x.id === item.manteve);
  if (k && item.antes) { for (const c of ['cat', 'review', 'manual', 'account', 'fitid']) if (item.antes[c] !== undefined) k[c] = item.antes[c]; if (item.antes.time) k.time = item.antes.time; else delete k.time; }
  for (const d of state.recur?.done || []) if (d.tx === item.manteve && d.st === 'extrato' && origem(t) === 'auto') { d.tx = t.id; d.st = 'lancado'; }
  return t;
}

/**
 * Desfaz uma inclusão feita pela barreira: tira os `gravados` e volta as `n` últimas escolhas de "ficar com um só"
 * (o que já estava volta para a lista; o que só ia entrar não entra). Devolve quantos lançamentos voltaram.
 */
export function desfazInclusao(state, gravados, n = 0) {
  const ids = new Set(gravados.map(t => t.id)); state.tx = state.tx.filter(t => !ids.has(t.id));
  let voltou = 0;
  for (let k = 0; k < n; k++) {
    const L = state.dup?.lixeira || [], i = L.length - 1, item = L[i]; if (!item) break;
    const t = devolver(state, i); if (!t) continue;
    if (ids.has(item.manteve)) voltou++; else state.tx = state.tx.filter(x => x !== t); // o novo descartado não entra
  }
  return voltou;
}

/* ---------- Estado ---------- */
const S = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
const D = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
const ID = v => typeof v === 'string' && v.length > 0 && v.length <= 60 ? v : '';
const CAT = v => typeof v === 'string' && /^[a-z0-9_-]{1,60}$/.test(v) ? v : 'outros';
function txLixeira(t) {
  if (!t || typeof t !== 'object' || !ID(t.id) || !D(t.date) || !Number.isSafeInteger(t.amount) || !t.amount) return null;
  return { id: t.id, date: t.date, ...(horaValida(t.time) && { time: t.time }), desc: S(t.desc, 300), amount: t.amount, cat: CAT(t.cat), account: S(t.account, 80), fitid: S(t.fitid, 120), importId: S(t.importId, 60), review: t.review === true, manual: t.manual === true, ...(ORIGENS[t.src] && { src: t.src }), ...(t.demo === true && { demo: true }) };
}
/** Chave `dup`: { naoDup: [[id, id]] (pares confirmados como diferentes), lixeira: [{ tx, manteve, antes, at }] (últimos 50 apagados por "manter só um") }. */
export function normaliza(o) {
  const d = o?.dup && typeof o.dup === 'object' && !Array.isArray(o.dup) ? o.dup : {};
  const ids = Array.isArray(o?.tx) ? new Set(o.tx.map(t => t?.id).filter(x => typeof x === 'string')) : null, vale = x => ID(x) && (!ids || ids.has(x)), vistos = new Set();
  const naoDup = (Array.isArray(d.naoDup) ? d.naoDup : []).filter(p => Array.isArray(p) && p.length === 2 && vale(p[0]) && vale(p[1]) && p[0] !== p[1])
    .map(p => [p[0], p[1]]).filter(([a, b]) => { const k = chavePar(a, b); return !vistos.has(k) && vistos.add(k); }).slice(-MAX_NAO_DUP);
  const lixeira = (Array.isArray(d.lixeira) ? d.lixeira : []).map(x => {
    const tx = txLixeira(x?.tx); if (!tx) return null;
    const a = x.antes && typeof x.antes === 'object' ? x.antes : null;
    return { tx, manteve: ID(x.manteve), at: S(x.at, 40), antes: a ? { id: ID(a.id), cat: CAT(a.cat), time: horaValida(a.time), review: a.review === true, manual: a.manual === true, account: S(a.account, 80), fitid: S(a.fitid, 120) } : null };
  }).filter(Boolean).slice(-MAX_LIXEIRA);
  return { dup: { naoDup, lixeira } };
}
