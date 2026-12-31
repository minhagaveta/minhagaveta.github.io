// Cálculos de: Conferir cobranças. Puro (sem DOM), testável no Node.
// Aba 1 (caçador): assinaturas e contas que se repetem, que subiram, que vieram duas vezes no mês e que a pessoa pode ter esquecido.
// Aba 2 (raio-X): quanto o banco e o cartão cobraram em 12 meses (pacote, tarifas avulsas, juros do especial, rotativo e atraso, IOF, anuidade).
// Tudo sai de state.tx na hora. Só se guarda state.cobrancas = { naoE, vistos, pedidos }. O app não envia nada a ninguém.
import { plain } from './parsers.js';
import { merchantKey, semelhanca } from './duplicados-calc.js';
import { detectaParcela, difMes } from './cartoes-calc.js';

export const CONSULTA = '2026-12-31';
export const MAX_NAO = 300, MAX_VISTOS = 300, MAX_PEDIDOS = 10;
const RECEITA = '_receita', TRANSF = '_transf', INVEST = '_invest'; // iguais aos de state.js (não importo para evitar ciclo)

/**
 * TERMOS DE DETECÇÃO (fáceis de editar). Tudo é comparado com a descrição sem acento e em minúsculas (plain).
 * Para incluir um serviço novo, acrescente o nome na lista certa.
 */
export const TERMOS = {
  /** Assinaturas: streaming, apps, academia, seguros, clubes. */
  assinaturas: ['netflix', 'spotify', 'amazon prime', 'prime video', 'primevideo', 'disney', 'star plus', 'hbo', 'max com', 'globoplay', 'paramount', 'apple com', 'apple tv',
    'icloud', 'google one', 'google storage', 'youtube', 'deezer', 'crunchyroll', 'microsoft', 'office 365', 'xbox', 'game pass', 'playstation', 'psn', 'nintendo',
    'openai', 'chatgpt', 'anthropic', 'claude ai', 'adobe', 'canva', 'dropbox', 'linkedin', 'tinder', 'bumble', 'kindle', 'audible', 'ubook', 'skeelo', 'uol', 'estadao', 'folha de s',
    'smart fit', 'smartfit', 'bluefit', 'selfit', 'academia', 'gympass', 'wellhub', 'totalpass', 'crossfit', 'pilates', 'seguro', 'porto seguro', 'clube', 'socio torcedor',
    'uber one', 'ifood clube', 'rappi prime', 'meli ', 'sky ', 'claro tv', 'assinatura', 'mensalidade', 'premium', 'antivirus', 'norton', 'kaspersky'],
  /** Contas da casa e mensalidades fixas: podem variar um pouco todo mês. */
  contas: ['energia', 'eletric', 'luz', 'cemig', 'enel', 'cpfl', 'copel', 'light', 'celesc', 'neoenergia', 'equatorial', 'agua', 'saneamento', 'sabesp', 'copasa', 'sanepar',
    'gas ', 'gas natural', 'comgas', 'ultragaz', 'internet', 'fibra', 'vivo', 'claro', 'tim ', 'oi ', 'telefon', 'celular', 'condominio', 'aluguel', 'plano de saude', 'unimed', 'amil', 'hapvida',
    'sulamerica', 'bradesco saude', 'odonto', 'escola', 'colegio', 'faculdade', 'curso'],
  /** Centros de custo de compras do dia a dia: sem nome conhecido, o que se repete neles não conta como cobrança fixa. */
  catsDiaADia: ['alimentacao', 'transporte', 'lazer', 'saude'],
  /** Banco e cartão (aba 2). Expressões regulares sobre a descrição sem acento. A ordem decide o grupo. */
  banco: [
    ['pacote', /cesta|pacote (de )?servic|\btar(ifa)? (de )?pac(ote)?\b|mensalidade (do )?pacote|\btar c\/?c\b|manutencao (de )?conta/],
    ['especial', /juros (do )?(limite|lis|cheque|ch esp|saldo devedor|utiliz)|\benc(argos?)? (do )?(lis|limite|ch esp|cheque)|cheq(ue)? esp|\blis\b/],
    ['cartao', /rotativo|juros (de )?(mora|atraso|financ|parcelamento)|encargos? (financ|rotativo|de atraso)|parcelamento (de )?fatura|\bmora\b|multa (por |de )?atraso|retirada[- ](pais|exterior)|saque (no )?credito/],
    ['iof', /\biof\b/],
    ['anuidade', /anuidade/],
    ['avulsa', /\btar(ifa)?s?\b|\btrf tar\b|2a via( de)? cartao|exclusao ccf|sustacao|adiant\.? (a )?depositante|aval\.? emerg|confeccao (de )?cadastro|renovacao (de )?cadastro|folha ?(de )?cheque/],
  ],
  /** Falsos positivos: se casar, não é custo do banco. */
  naoBanco: /juros s\/? ?capital|\bjcp\b|rendimento|juros (de )?poupanca|remuneracao|(pacote|tarifa).*(cvc|viagem|hotel|turismo|aereo)|(cvc|viagem|hotel|turismo).*(pacote|tarifa)|tarifa.*(energia|onibus|metro|cemig|agua|luz|pedagio|transporte|brt)|(energia|onibus|metro|cemig|agua|luz|pedagio).*tarifa|detran|transito|\bder\b|infracao|anuidade.*(crea|oab|crm|crc|cfc|coren|crefito|conselho|sindicato)|(crea|oab|crm|crc|conselho).*anuidade/,
  /** IOF de resgate de investimento: mostrado à parte. */
  iofResgate: /resgate|aplic|invest|\bcdb\b|\brdb\b|fundo|\blci\b|\blca\b|tesouro|poupanca/,
  /** Estorno que desconta do total. */
  estorno: /estorno|estornad|devolu|ressarc|reembols|ajuste a credito/,
  saque: /\bsaque\b(?! (no )?credito)/,
};

export const GRUPOS = {
  pacote: 'Pacote ou cesta de serviços', avulsa: 'Tarifas avulsas', especial: 'Juros do cheque especial', cartao: 'Cartão: rotativo, atraso e parcelamento da fatura',
  iof: 'IOF de compras e crédito', iofResgate: 'IOF de resgate de investimento', anuidade: 'Anuidade do cartão',
};

/** Normas usadas na aba Banco e cartão (troque aqui se mudarem). Consultadas em 31/12/2026. */
export const NORMAS = {
  consulta: CONSULTA,
  tetoEspecial: 8, // % ao mês, Res. CMN 4.765/2019 (pessoa física e MEI)
  saquesGratis: 4,
  essenciais: ['Cartão de débito (a primeira via)', '4 saques por mês, no caixa ou no terminal', '2 transferências por mês entre contas do mesmo banco', '2 extratos do mês (30 dias) no caixa eletrônico',
    'Consultas pela internet, sem limite', '10 folhas de cheque por mês, para quem pode ter cheque', 'Tudo isso sem pagar nada em conta só eletrônica (app e internet)'],
  fontes: [
    ['https://normativos.bcb.gov.br/Lists/Normativos/Attachments/49514/Res_3919_v7_P.pdf', 'Resolução CMN 3.919/2010 (tarifas e serviços essenciais)'],
    ['https://normativos.bcb.gov.br/Lists/Normativos/Attachments/50875/Res_4765_v2_P.pdf', 'Resolução CMN 4.765/2019 (cheque especial)'],
  ],
  serieEspecial: 25463, // taxa média mensal do cheque especial, pessoa física (BC, SGS)
};
export const HOSTS = ['normativos.bcb.gov.br', 'www.bcb.gov.br'];
export const urlPermitida = u => { try { const x = new URL(u); return x.protocol === 'https:' && HOSTS.includes(x.host) && !x.username && !x.password; } catch { return false; } };

/* ---------- Estado ---------- */
const S = (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : '';
const D = v => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v) ? v : '';
const L = v => Array.isArray(v) ? v : [];
export const cobVazio = () => ({ naoE: [], vistos: [], pedidos: [] });
const chaves = (l, max) => [...new Set(L(l).map(k => S(k, 80)).filter(k => k.length >= 2))].slice(-max);
/** Valida a chave `cobrancas`: naoE (não é cobrança), vistos (a pessoa sabe e mantém), pedidos (pediu o cancelamento). */
export function normaliza(o) {
  const c = o && typeof o === 'object' && o.cobrancas && typeof o.cobrancas === 'object' ? o.cobrancas : {};
  const vistosP = new Set();
  const pedidos = L(c.pedidos).filter(p => p && typeof p === 'object').map(p => ({ chave: S(p.chave, 80), nome: S(p.nome, 80), valor: Number.isSafeInteger(p.valor) && p.valor > 0 && p.valor < 1e11 ? p.valor : 0, em: D(p.em), tipo: p.tipo === 'banco' ? 'banco' : 'assinatura' }))
    .filter(p => p.chave && p.em && !vistosP.has(p.chave) && vistosP.add(p.chave)).slice(-MAX_PEDIDOS);
  return { cobrancas: { naoE: chaves(c.naoE, MAX_NAO), vistos: chaves(c.vistos, MAX_VISTOS), pedidos } };
}
const cob = state => state.cobrancas || cobVazio();

/* ---------- Ajudas ---------- */
export const hojeLocal = (d = new Date()) => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
/** Chave de um estabelecimento (a mesma dos repetidos), usada em "Não é assinatura" e "Não é tarifa": vale para os parecidos. */
export const chave = desc => merchantKey(desc) || plain(desc).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
const somaMes = (ym, n) => { const [y, m] = ym.split('-').map(Number), t = y * 12 + m - 1 + n; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`; };
const mediana = a => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return Math.round(s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2); };
/** Termo no começo de uma palavra (termo com espaço no fim: a palavra inteira). */
const temTermo = (p, lista) => { const x = ` ${p.replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ')} `; return lista.some(t => x.includes(' ' + t)); };
const ehDebito = t => t.amount < 0 && t.cat !== TRANSF && t.cat !== INVEST && t.cat !== RECEITA;

/** Grupo de custo do banco ou do cartão de uma descrição (ou ''). `cartao`: a conta é de cartão (para a anuidade). */
export function grupoBanco(desc, { cartao = false } = {}) {
  const p = plain(desc).replace(/\s+/g, ' ');
  if (!p || TERMOS.naoBanco.test(p)) return '';
  for (const [g, re] of TERMOS.banco) if (re.test(p)) {
    if (g === 'iof') return TERMOS.iofResgate.test(p) ? 'iofResgate' : 'iof';
    if (g === 'anuidade' && !cartao && !/cartao|card|credito/.test(p)) return '';
    return g;
  }
  return '';
}
const contasCartao = state => new Set((state.accounts || []).filter(a => a.type === 'cartao').map(a => a.name));

/* ---------- Aba 2: Banco e cartão (raio-X) ---------- */
/** Janela dos últimos 12 meses fechados. */
export const janela12 = (hoje = hojeLocal()) => { const ym = hoje.slice(0, 7); return { de: somaMes(ym, -12), ate: somaMes(ym, -1) }; };

/**
 * Raio-X: soma dos custos do banco e do cartão nos últimos 12 meses fechados (ou estimativa com menos meses).
 * Devolve { total, anual, estimativa, meses, grupos: [{ id, nome, total, anual, itens }], pacote, saques, especial, cobrouDepoisDoPedido }.
 */
export function raioX(state, hoje = hojeLocal()) {
  const C = cob(state), nao = new Set(C.naoE), cartoes = contasCartao(state), { de, ate } = janela12(hoje);
  const dentro = t => { const m = t.date.slice(0, 7); return m >= de && m <= ate; };
  let tx = (state.tx || []).filter(dentro), comDados = new Set(tx.map(t => t.date.slice(0, 7)));
  if (!comDados.size) { const atual = hoje.slice(0, 7); tx = (state.tx || []).filter(t => t.date.slice(0, 7) === atual && t.date <= hoje); comDados = new Set(tx.map(t => t.date.slice(0, 7))); }
  const meses = comDados.size, grupos = Object.fromEntries(Object.keys(GRUPOS).map(g => [g, { id: g, nome: GRUPOS[g], total: 0, itens: [] }]));
  const porMes = {}, saques = {};
  for (const t of tx) {
    if (t.amount < 0 && TERMOS.saque.test(plain(t.desc)) && !nao.has(chave(t.desc))) saques[t.date.slice(0, 7)] = (saques[t.date.slice(0, 7)] || 0) + 1;
    if (t.cat === TRANSF || t.cat === INVEST) continue;
    const g = grupoBanco(t.desc, { cartao: cartoes.has(t.account) }); if (!g || nao.has(chave(t.desc))) continue;
    let v;
    if (t.amount < 0) v = -t.amount;
    else if (TERMOS.estorno.test(plain(t.desc))) v = -t.amount; // estorno de tarifa: desconta
    else continue;
    grupos[g].total += v; grupos[g].itens.push({ ...t, valor: v, chave: chave(t.desc) });
    const ym = t.date.slice(0, 7); porMes[ym] = porMes[ym] || {}; porMes[ym][g] = (porMes[ym][g] || 0) + v;
  }
  const estimativa = meses > 0 && meses < 12, fator = estimativa ? 12 / meses : 1;
  const lista = Object.values(grupos).map(g => ({ ...g, total: Math.max(0, g.total), anual: Math.max(0, Math.round(g.total * fator)), itens: g.itens.sort((a, b) => b.date.localeCompare(a.date)) })).filter(g => g.itens.length);
  lista.sort((a, b) => b.anual - a.anual);
  const total = lista.reduce((s, g) => s + g.total, 0), anual = lista.reduce((s, g) => s + g.anual, 0);
  // Pacote: o último valor cobrado × 12, contra R$ 0 dos serviços essenciais.
  const pac = grupos.pacote.itens.filter(i => i.amount < 0).sort((a, b) => b.date.localeCompare(a.date)), ultimoPac = pac[0];
  const pedidoPac = C.pedidos.find(p => p.tipo === 'banco');
  const pacote = ultimoPac ? { nome: ultimoPac.desc, valor: ultimoPac.valor, anual: ultimoPac.valor * 12, ultima: ultimoPac.date, chave: ultimoPac.chave, conta: ultimoPac.account || '',
    pedido: pedidoPac || null, cobrouDepois: !!pedidoPac && (state.tx || []).some(t => t.amount < 0 && t.date > pedidoPac.em && grupoBanco(t.desc) === 'pacote' && !nao.has(chave(t.desc))) } : null;
  const qs = Object.values(saques), mediaSaques = meses ? qs.reduce((a, b) => a + b, 0) / meses : 0;
  const mesesEsp = Object.keys(porMes).filter(m => porMes[m].especial > 0).sort();
  const ult2 = [somaMes(hoje.slice(0, 7), -2), somaMes(hoje.slice(0, 7), -1)];
  return { de, ate, meses, estimativa, total, anual, grupos: lista, pacote,
    saques: { media: Math.round(mediaSaques * 10) / 10, max: qs.length ? Math.max(...qs) : 0, gratis: NORMAS.saquesGratis, cabeNosGratis: (qs.length ? Math.max(...qs) : 0) <= NORMAS.saquesGratis },
    especial: { meses: mesesEsp, seguidos: ult2.every(m => mesesEsp.includes(m)), total: grupos.especial.total } };
}

/** Compara a taxa do contrato do cheque especial com o teto legal (8% ao mês). Só compara: não diz que é ilegal. */
export function comparaEspecial(taxaMes, media = null) {
  if (!(taxaMes > 0) || taxaMes > 100) return null;
  const anual = ((1 + taxaMes / 100) ** 12 - 1) * 100;
  return { taxa: taxaMes, anual: Math.round(anual * 10) / 10, teto: NORMAS.tetoEspecial, acimaDoTeto: taxaMes > NORMAS.tetoEspecial + 1e-9, media: media > 0 ? media : null, acimaDaMedia: media > 0 ? taxaMes > media : null };
}

/** Lê a resposta da série do BC (SGS) e devolve a taxa mais recente { data, valor } ou null. */
export function leSerieBC(json) {
  const ult = Array.isArray(json) ? json.at(-1) : null, v = ult ? parseFloat(String(ult.valor).replace(',', '.')) : NaN;
  return ult && Number.isFinite(v) && v > 0 && v < 100 ? { data: S(ult.data, 10), valor: v } : null;
}

/* ---------- Aba 1: assinaturas e contas que subiram (caçador) ---------- */
const tipoDe = p => temTermo(p, TERMOS.assinaturas) ? 'assinatura' : temTermo(p, TERMOS.contas) ? 'conta' : 'outro';
const parecidoNome = (a, b) => semelhanca(a, b) >= 1;

/**
 * Acha cobranças que se repetem (todo mês ou todo ano) nos lançamentos.
 * Devolve { itens, porAno, esquecidas, subiram, duplicadas, ref }. Cada item:
 * { chave, nome, tipo, freq, cat, conta, valor, porAno, ultima, proxima, vezes, subiu, duplicada, acompanhada, mantida, esquecida, pedido, cobrouDepois, txIds }.
 */
export function cacador(state, hoje = hojeLocal()) {
  const C = cob(state), nao = new Set(C.naoE), vistos = new Set(C.vistos), cartoes = contasCartao(state);
  const txs = (state.tx || []).filter(t => t.date <= hoje), ref = txs.reduce((m, t) => t.date > m ? t.date : m, '') || hoje, refYm = ref.slice(0, 7), corte = somaMes(refYm, -25);
  const grupos = new Map();
  for (const t of txs) {
    if (!ehDebito(t) || t.date.slice(0, 7) < corte) continue;
    if (grupoBanco(t.desc, { cartao: cartoes.has(t.account) }) || detectaParcela(t.desc)) continue;
    const k = chave(t.desc); if (k.length < 3 || nao.has(k)) continue;
    if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(t);
  }
  const regras = (state.recur?.rules || []).filter(r => r.amount < 0), contas = state.bills || [];
  const itens = [];
  for (const [k, lista] of grupos) {
    lista.sort((a, b) => a.date.localeCompare(b.date));
    const p = plain(lista.at(-1).desc), tipo = tipoDe(p);
    const porMes = new Map(); for (const t of lista) { const m = t.date.slice(0, 7); if (!porMes.has(m)) porMes.set(m, []); porMes.get(m).push(t); }
    const ms = [...porMes.keys()].sort(), reps = ms.map(m => Math.max(...porMes.get(m).map(t => -t.amount)));
    const n = ms.length, porMesMedia = lista.length / n;
    const gaps = ms.slice(1).map((m, i) => difMes(ms[i], m)), seguidos = gaps.filter(g => g === 1).length;
    const med = mediana(reps.slice(-6)), perto = f => reps.slice(-6).filter(v => Math.abs(v - med) <= med * f).length / Math.min(6, reps.length);
    // Sem nome conhecido, só entra o que tem valor quase fixo e não é compra do dia a dia (mercado, restaurante, transporte, lazer, farmácia).
    if (tipo === 'outro' && (TERMOS.catsDiaADia.includes(lista.at(-1).cat) || n < 3 || perto(0.05) < 0.8)) continue;
    const regulares = perto(0.25);
    let freq = '';
    const mensalOk = gaps.length > 0 && seguidos / gaps.length >= 0.6 && porMesMedia <= 1.5 && ms.at(-1) >= somaMes(refYm, -2);
    if (mensalOk && (n >= 3 || (n >= 2 && tipo === 'assinatura')) && (tipo === 'conta' || regulares >= 0.66)) freq = 'mensal';
    else if (n >= 2 && gaps.length && gaps.every(g => g >= 10 && g <= 14) && porMesMedia <= 1.5 && difMes(ms.at(-1), refYm) <= 13) {
      const lo = Math.min(...reps), hi = Math.max(...reps); if (hi <= lo * 1.5) freq = 'anual';
    }
    if (!freq) continue;
    const ult = lista.at(-1), valor = reps.at(-1);
    // Subiu? Assinatura e cobrança fixa: contra a cobrança anterior. Conta da casa (varia): contra a mediana das anteriores.
    let subiu = null;
    if (reps.length >= 2) {
      const base = tipo === 'conta' ? mediana(reps.slice(-7, -1)) : reps.at(-2), lim = tipo === 'conta' ? 0.15 : 0.03, minimo = tipo === 'conta' ? 1000 : 100;
      if (base > 0 && valor > base * (1 + lim) && valor - base >= minimo) subiu = { de: base, para: valor, pct: Math.round((valor / base - 1) * 1000) / 10, em: ult.date, porAno: (valor - base) * (freq === 'mensal' ? 12 : 1) };
    }
    // Duas cobranças parecidas no mesmo mês (nos últimos 3 meses).
    const duplicada = freq === 'mensal' ? ms.filter(m => m >= somaMes(refYm, -2)).map(m => { const vs = porMes.get(m).map(t => -t.amount); const iguais = vs.filter(v => Math.abs(v - Math.max(...vs)) <= Math.max(...vs) * 0.1);
      return iguais.length >= 2 ? { ym: m, n: iguais.length, soma: iguais.reduce((a, b) => a + b, 0) } : null; }).filter(Boolean) : [];
    const regra = regras.find(r => parecidoNome(r.desc, ult.desc)), conta = contas.find(b => parecidoNome(b.name, ult.desc));
    const acompanhada = regra ? 'recorrente' : conta ? 'conta' : '', mantida = vistos.has(k);
    const pedido = C.pedidos.find(x => x.chave === k && x.tipo === 'assinatura') || null;
    const proxima = freq === 'mensal' ? `${somaMes(ult.date.slice(0, 7), 1)}-${ult.date.slice(8, 10)}` : `${+ult.date.slice(0, 4) + 1}${ult.date.slice(4)}`;
    itens.push({ chave: k, nome: ult.desc, tipo, freq, cat: ult.cat, conta: ult.account || '', valor, porAno: freq === 'mensal' ? valor * 12 : valor, ultima: ult.date, proxima: validaData(proxima),
      dia: +ult.date.slice(8, 10), vezes: lista.length, meses: n, subiu, duplicada, acompanhada, mantida, esquecida: tipo !== 'outro' && !acompanhada && !mantida && !pedido,
      pedido, cobrouDepois: !!pedido && lista.some(t => t.date > pedido.em), txIds: lista.slice(-24).map(t => t.id) });
  }
  const peso = i => (i.cobrouDepois ? 8 : 0) + (i.duplicada.length ? 4 : 0) + (i.subiu ? 2 : 0) + (i.esquecida ? 1 : 0);
  itens.sort((a, b) => peso(b) - peso(a) || b.porAno - a.porAno || a.nome.localeCompare(b.nome));
  const fixas = itens.filter(i => i.tipo !== 'outro' && (!i.pedido || i.cobrouDepois));
  return { itens, ref, porAno: fixas.reduce((s, i) => s + i.porAno, 0), outrosPorAno: itens.filter(i => i.tipo === 'outro').reduce((s, i) => s + i.porAno, 0),
    esquecidas: itens.filter(i => i.esquecida).length, subiram: itens.filter(i => i.subiu).length, duplicadas: itens.filter(i => i.duplicada.length).length };
}
const validaData = iso => { const [y, m, d] = iso.split('-').map(Number), fim = new Date(Date.UTC(y, m, 0)).getUTCDate(); return `${y}-${String(m).padStart(2, '0')}-${String(Math.min(d, fim)).padStart(2, '0')}`; };
/** Itens que pedem atenção agora (mostrados primeiro). */
export const precisaOlhar = i => i.cobrouDepois || i.duplicada.length > 0 || !!i.subiu || i.esquecida;

/* ---------- Escolhas da pessoa ---------- */
const st = state => (state.cobrancas ||= cobVazio());
const poe = (l, k, max) => [...l.filter(x => x !== k), k].slice(-max);
export function marcaNaoE(state, k) { const c = st(state); c.naoE = poe(c.naoE, k, MAX_NAO); }
export function desfazNaoE(state, k) { const c = st(state); c.naoE = c.naoE.filter(x => x !== k); }
export function mantem(state, k) { const c = st(state); c.vistos = poe(c.vistos, k, MAX_VISTOS); }
export function desfazMantem(state, k) { const c = st(state); c.vistos = c.vistos.filter(x => x !== k); }
export function marcaPedido(state, { chave: k, nome, valor, tipo = 'assinatura' }, em = hojeLocal()) {
  const c = st(state), p = { chave: S(k, 80), nome: S(nome, 80), valor: Number.isSafeInteger(valor) && valor > 0 ? valor : 0, em, tipo: tipo === 'banco' ? 'banco' : 'assinatura' };
  c.pedidos = [...c.pedidos.filter(x => x.chave !== p.chave && !(tipo === 'banco' && x.tipo === 'banco')), p].slice(-MAX_PEDIDOS); return p;
}
export function desfazPedido(state, k) { const c = st(state); c.pedidos = c.pedidos.filter(x => x.chave !== k); }

/** Regra de lançamento automático a partir de uma cobrança achada (começa na próxima data, para não criar lançamentos atrasados). */
/** `centros`: ids dos centros de custo da pessoa (a assinatura em "Outros" vai para "Assinaturas", se existir). */
export function modeloRegra(i, centros = ['assinaturas', 'outros'], hoje = hojeLocal()) {
  const ok = new Set(centros); let cat = ok.has(i.cat) ? i.cat : 'outros';
  if (cat === 'outros' && i.tipo === 'assinatura' && ok.has('assinaturas')) cat = 'assinaturas';
  let start = i.proxima; // a próxima data depois de hoje: nada atrasado para lançar
  for (let k = 0; start <= hoje && k < 60; k++) start = validaData(i.freq === 'anual' ? `${+start.slice(0, 4) + 1}${start.slice(4, 8)}${String(i.dia).padStart(2, '0')}` : `${somaMes(start.slice(0, 7), 1)}-${String(i.dia).padStart(2, '0')}`);
  return { desc: i.nome.slice(0, 80), amount: -i.valor, cat, account: i.conta, freq: i.freq, day: i.dia, start };
}

/* ---------- Textos prontos (a pessoa copia e envia; o app não manda nada) ---------- */
export const textoCancelarAssinatura = nome => `Olá. Peço o cancelamento da assinatura ${nome || '[nome do serviço]'} vinculada ao meu cadastro, a partir de hoje, sem renovação automática. Não autorizo novas cobranças. Por favor, confirmem o cancelamento por escrito, com o número de protocolo e a data da última cobrança.`;
export const textoCancelarPacote = nome => `Olá. Peço o cancelamento do pacote de serviços ${nome || '[nome do pacote]'} da minha conta [agência e conta] e a passagem para os serviços essenciais gratuitos do art. 2º da Resolução CMN nº 3.919/2010, a partir de hoje. Peço também o extrato consolidado de tarifas e encargos do ano passado (art. 19). Por favor, confirmem por escrito com número de protocolo.`;

/* ---------- Avisos (no máximo 2) ---------- */
/** Avisos: { tipo, texto, aba }. Ordem de importância; a tela mostra no máximo 2. */
export function avisosCobrancas(state, hoje = hojeLocal()) {
  const out = [], R = raioX(state, hoje), K = cacador(state, hoje), reais = c => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' ');
  if (R.pacote?.cobrouDepois) out.push({ tipo: 'pacote', aba: 'banco', texto: 'O banco ainda cobrou o pacote depois do seu pedido de cancelamento. Copie o pedido e cite o protocolo.' });
  const volta = K.itens.find(i => i.cobrouDepois); if (volta) out.push({ tipo: 'voltou', aba: 'assinaturas', texto: `${volta.nome} cobrou de novo depois do seu pedido de cancelamento.` });
  const dup = K.itens.find(i => i.duplicada.some(d => d.ym >= somaMes(hoje.slice(0, 7), -1))); if (dup) out.push({ tipo: 'duplicada', aba: 'assinaturas', texto: `${dup.nome} veio ${dup.duplicada[0].n} vezes no mesmo mês. Confira.` });
  const sub = K.itens.find(i => i.subiu && i.subiu.em >= `${somaMes(hoje.slice(0, 7), -1)}-01`); if (sub) out.push({ tipo: 'subiu', aba: 'assinaturas', texto: `${sub.nome} subiu de ${reais(sub.subiu.de)} para ${reais(sub.subiu.para)}.` });
  const imp = [...(state.imports || [])].filter(i => i.kind === 'extrato').sort((a, b) => String(b.at).localeCompare(String(a.at)))[0];
  if (imp && String(imp.at).slice(0, 10) >= somaDias(hoje, -7)) {
    const nao = new Set(cob(state).naoE), soma = (state.tx || []).filter(t => t.importId === imp.id && t.amount < 0 && grupoBanco(t.desc) && !nao.has(chave(t.desc))).reduce((s, t) => s - t.amount, 0);
    if (soma > 0) out.push({ tipo: 'importacao', aba: 'banco', texto: `O último extrato importado tem ${reais(soma)} de tarifas e juros.` });
  }
  if (R.especial.seguidos) out.push({ tipo: 'especial', aba: 'banco', texto: `Você usou o cheque especial em 2 meses seguidos. Ele pode cobrar até ${NORMAS.tetoEspecial}% ao mês. Veja quanto já pagou.` });
  if (hoje.slice(5, 7) === '02' && R.total > 0) out.push({ tipo: 'extrato-anual', aba: 'banco', texto: `Até 28/02 o banco deve liberar o extrato anual de tarifas e juros de ${+hoje.slice(0, 4) - 1}.` });
  return out.slice(0, 2);
}
const somaDias = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
