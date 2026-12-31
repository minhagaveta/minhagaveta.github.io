// Dividir despesas: quem paga quanto, quem deve a quem, Pix copia e cola e QR code. Puro (sem DOM), testável no Node.
export const MAX_PESSOAS = 10, REGRAS = ['igual', 'renda', 'fixo'], MODOS = ['regra', 'valores', 'dias'], TIPOS_PIX = ['cpf', 'cnpj', 'celular', 'email', 'aleatoria'];
const S = (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : '';
const D = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
const YM = v => typeof v === 'string' && /^\d{4}-\d{2}$/.test(v) ? v : '';
const V = v => Number.isSafeInteger(v) && v >= 0 && v < 1e12 ? v : 0;
const L = v => Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : [];
const O = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const novoId = () => crypto.randomUUID();

/** Mês fechado: { ym, at } e, quando o app guardou, a regra e os pesos que valiam nele ({ rule, pesos: { id: peso } }). */
function fechadoOk(c, tem) {
  const r = { ym: YM(c.ym), at: D(c.at) };
  if (!REGRAS.includes(c.rule)) return r;
  r.rule = c.rule; r.pesos = Object.fromEntries(Object.entries(O(c.pesos)).filter(([k, v]) => tem(k) && Number.isSafeInteger(v) && v >= 0 && v < 1e12).slice(0, MAX_PESSOAS));
  return r;
}

/** Chave `split`: pessoas, regra, filtros dos lançamentos, despesas avulsas, acertos e meses fechados. */
export function normaliza(o) {
  const x = O(o?.split), vistos = new Set();
  const people = L(x.people).map(p => ({ id: S(p.id, 60) || novoId(), name: S(p.name, 40), income: V(p.income), pix: S(p.pix, 77), pixType: TIPOS_PIX.includes(p.pixType) ? p.pixType : '' }))
    .filter(p => p.name && !vistos.has(p.id) && vistos.add(p.id)).slice(0, MAX_PESSOAS);
  const ids = new Set(people.map(p => p.id)), tem = id => ids.has(id);
  const txs = Array.isArray(o?.tx) ? new Set(o.tx.map(t => t?.id).filter(Boolean)) : null, txOk = id => typeof id === 'string' && id.length <= 60 && (!txs || txs.has(id));
  const mapa = (v, chaveOk, n) => Object.fromEntries(Object.entries(O(v)).filter(([k, p]) => chaveOk(k) && tem(p)).slice(0, n));
  const partes = (v, modo) => Object.fromEntries(Object.entries(O(v)).filter(([k, n]) => tem(k) && (modo === 'dias' ? Number.isInteger(n) && n >= 0 && n <= 31 : V(n) > 0)));
  return { split: {
    people, rule: REGRAS.includes(x.rule) ? x.rule : 'igual',
    fixed: Object.fromEntries(Object.entries(O(x.fixed)).filter(([k, v]) => tem(k) && Number.isInteger(v) && v >= 0 && v <= 10000)),
    centers: [...new Set(Array.isArray(x.centers) ? x.centers.filter(c => typeof c === 'string' && c && c.length <= 60) : [])].slice(0, 60),
    excluded: [...new Set(Array.isArray(x.excluded) ? x.excluded.filter(txOk) : [])].slice(-3000),
    payer: mapa(x.payer, txOk, 3000),
    accountPayer: mapa(x.accountPayer, k => k.length <= 80, 60),
    extras: L(x.extras).map(e => { const mode = MODOS.includes(e.mode) ? e.mode : 'regra'; return { id: S(e.id, 60) || novoId(), date: D(e.date), desc: S(e.desc, 120), amount: V(e.amount), payer: tem(e.payer) ? e.payer : '', mode, parts: mode === 'regra' ? {} : partes(e.parts, mode), ...(e.combinado === true && { combinado: true }) }; })
      .filter(e => e.date && e.desc && e.amount > 0).slice(-300),
    settlements: L(x.settlements).map(a => ({ id: S(a.id, 60) || novoId(), date: D(a.date), ym: YM(a.ym) || D(a.date).slice(0, 7), from: tem(a.from) ? a.from : '', to: tem(a.to) ? a.to : '', amount: V(a.amount) }))
      .filter(a => a.date && a.ym && a.from && a.to && a.from !== a.to && a.amount > 0).slice(-500),
    closed: L(x.closed).map(c => fechadoOk(c, tem)).filter((c, i, a) => c.ym && a.findIndex(y => y.ym === c.ym) === i).sort((a, b) => a.ym.localeCompare(b.ym)).slice(-60),
    acordo: normalizaAcordo(x.acordo, tem, txOk),
  } };
}

/* ---------- Acordo do casal (ou da casa) ---------- */
// Fica no cofre do grupo: o que é "nosso" (os centros e cartões que entram aqui). O "meu" continua nos lançamentos pessoais, que nunca vão para o grupo.
export const MODELOS = ['tudo', 'renda', 'igual', 'conjunta'], MAX_CONVERSAS = 24, MAX_COMBINADOS = 10, EXEMPLO_CASA = 300000;
export const acordoVazio = () => ({ modelo: '', orcCasa: 0, livre: {}, teto: 0, diaConversa: 0, desde: '', rendas: {}, aceito: {}, metas: [], versoes: [], conversas: [], combinadas: [], pauta: [] });
const TXT = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b-\u001f]/g, ' ').trim().slice(0, n) : '';
const valores = (v, tem) => Object.fromEntries(Object.entries(O(v)).filter(([k, n]) => tem(k) && V(n) === n).slice(0, MAX_PESSOAS));
const ids = (v, ok, n) => [...new Set(Array.isArray(v) ? v.filter(ok) : [])].slice(-n);
function conversa(c, tem) {
  const vistos = new Set();
  return { ym: YM(c.ym), at: D(c.at), vitoria: TXT(c.vitoria, 200), notas: TXT(c.notas, 500), ajuste: TXT(c.ajuste, 200),
    combinados: L(c.combinados).map(k => ({ id: S(k.id, 60) || novoId(), txt: TXT(k.txt, 120), quem: tem(k.quem) ? k.quem : '', feito: k.feito === true })).filter(k => k.txt && !vistos.has(k.id) && vistos.add(k.id)).slice(0, MAX_COMBINADOS) };
}
/** Valida `split.acordo`. `versoes` guarda a regra e os pesos de cada vez que o acordo mudou (os meses fechados já guardam a sua). */
export function normalizaAcordo(a, tem = () => true, txOk = () => true) {
  const x = O(a), out = acordoVazio();
  out.modelo = MODELOS.includes(x.modelo) ? x.modelo : '';
  out.orcCasa = V(x.orcCasa); out.livre = valores(x.livre, tem); out.teto = V(x.teto);
  out.diaConversa = Number.isInteger(x.diaConversa) && x.diaConversa >= 1 && x.diaConversa <= 28 ? x.diaConversa : 0;
  out.desde = D(x.desde); out.rendas = valores(x.rendas, tem);
  out.aceito = Object.fromEntries(Object.entries(O(x.aceito)).filter(([k, d]) => tem(k) && D(d)).slice(0, MAX_PESSOAS));
  out.metas = ids(x.metas, m => typeof m === 'string' && m && m.length <= 60, 3);
  out.versoes = L(x.versoes).map(v => ({ desde: YM(v.desde), rule: REGRAS.includes(v.rule) ? v.rule : '', pesos: Object.fromEntries(Object.entries(O(v.pesos)).filter(([k, n]) => Number.isSafeInteger(n) && n >= 0 && n < 1e12 && k.length <= 60).slice(0, MAX_PESSOAS)) }))
    .filter((v, i, l) => v.desde && v.rule && l.findIndex(y => y.desde === v.desde) === i).sort((a, b) => a.desde.localeCompare(b.desde)).slice(-60);
  out.conversas = L(x.conversas).map(c => conversa(c, tem)).filter((c, i, l) => c.ym && l.findIndex(y => y.ym === c.ym) === i).sort((a, b) => a.ym.localeCompare(b.ym)).slice(-MAX_CONVERSAS);
  out.combinadas = ids(x.combinadas, txOk, 300); out.pauta = ids(x.pauta, v => typeof v === 'string' && v.length <= 60, 300);
  return out;
}
/** Regra de divisão que cada modelo usa nos gastos do grupo. */
export const regraDoModelo = m => m === 'igual' ? 'igual' : 'renda';
/**
 * Quanto cada pessoa põe na casa pelo modelo. `casa` = orçamento da casa (ou R$ 3.000 de exemplo).
 * igual: casa/n. renda: casa × renda_i/Σrenda. conjunta: o mesmo aporte da renda, e o livre_i = renda_i − aporte_i.
 * tudo: aporte_i = renda_i − mesada pessoal_i; a casa é a soma dos aportes. Devolve { casa, exemplo, linhas: [{ id, nome, renda, aporte, livre, pct }], erros, avisos }.
 */
export function aportes(sp, modelo = sp.acordo?.modelo, ac = sp.acordo || acordoVazio()) {
  const ps = sp.people, erros = [], avisos = [], rendas = ps.map(p => p.income || 0), soma = rendas.reduce((a, b) => a + b, 0);
  const exemplo = !(ac.orcCasa > 0) && modelo !== 'tudo', casa0 = ac.orcCasa > 0 ? ac.orcCasa : EXEMPLO_CASA;
  let ap;
  if (modelo === 'tudo') ap = ps.map((p, i) => { const l = ac.livre?.[p.id] || 0; if (l > rendas[i]) erros.push(`${p.name}: o dinheiro pessoal (${reais(l)}) passa da renda (${reais(rendas[i])}).`); return Math.max(0, rendas[i] - l); });
  else if (modelo === 'igual') ap = reparte(casa0, ps.map(() => 1));
  else {
    if (!soma) avisos.push('Ninguém informou a renda. Enquanto isso, a conta fica em partes iguais.');
    else { const sem = ps.filter(p => !p.income).map(p => p.name); if (sem.length) avisos.push(`${sem.join(', ')} ${sem.length > 1 ? 'estão' : 'está'} com renda zero agora e não ${sem.length > 1 ? 'põem' : 'põe'} nada até a renda voltar.`); }
    ap = reparte(casa0, soma ? rendas : ps.map(() => 1));
    if (modelo === 'conjunta') ps.forEach((p, i) => { if (ap[i] > rendas[i]) erros.push(`${p.name}: a parte da casa (${reais(ap[i])}) passa da renda (${reais(rendas[i])}). Diminua o orçamento da casa ou confira a renda.`); });
  }
  const casa = modelo === 'tudo' ? ap.reduce((a, b) => a + b, 0) : casa0;
  const linhas = ps.map((p, i) => ({ id: p.id, nome: p.name, renda: rendas[i], aporte: ap[i], livre: Math.max(0, rendas[i] - ap[i]), pct: rendas[i] ? ap[i] / rendas[i] * 100 : 0 }));
  return { casa, exemplo, linhas, erros, avisos };
}
const reais = c => 'R$ ' + (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/**
 * Grava o acordo. Antes de trocar a regra, congela os meses fechados (o saldo que já passou não muda) e guarda a versão do mês.
 * Mudar o modelo, o orçamento, o dinheiro pessoal ou o teto pede um novo "Concordo" de todos.
 */
export function aplicaAcordo(sp, novo, hoje) {
  const a = sp.acordo || acordoVazio(), n = normalizaAcordo({ ...a, ...novo }, id => sp.people.some(p => p.id === id));
  const muda = !a.modelo || ['modelo', 'orcCasa', 'teto'].some(k => n[k] !== a[k]) || JSON.stringify(n.livre) !== JSON.stringify(a.livre);
  sp.closed = congelaFechados(sp);
  sp.rule = regraDoModelo(n.modelo); if (n.modelo === 'tudo') sp.centers = [];
  if (muda) { n.desde = hoje; n.aceito = {}; n.rendas = Object.fromEntries(sp.people.map(p => [p.id, p.income || 0])); }
  const v = { desde: hoje.slice(0, 7), ...fotoRegra(sp) };
  n.versoes = [...n.versoes.filter(x => x.desde !== v.desde), v].sort((x, y) => x.desde.localeCompare(y.desde)).slice(-60);
  sp.acordo = n; return n;
}
export const concordar = (sp, id, hoje) => { if (sp.people.some(p => p.id === id)) sp.acordo.aceito[id] = hoje; return sp.acordo; };
/** Todos tocaram "Concordo" depois da última mudança. */
export const todosConcordam = sp => !!sp.acordo?.modelo && sp.people.length > 0 && sp.people.every(p => sp.acordo.aceito[p.id] && sp.acordo.aceito[p.id] >= sp.acordo.desde);
/** Despesas do grupo no mês com valor igual ou acima do teto e ainda sem "combinado". Teto 0 = desligado. Nunca bloqueia nada. */
export function acimaDoTeto(state, ym) {
  const sp = state.split, a = sp.acordo; if (!a?.teto) return [];
  const ok = new Set(a.combinadas);
  return gastosDoMes(state, ym).filter(i => !i.fora && i.amount >= a.teto && !(i.origem === 'avulsa' ? i.combinado : ok.has(i.id)));
}
/** Marca uma despesa acima do teto como já combinada entre vocês. */
export function marcaCombinado(sp, item) {
  if (item.origem === 'avulsa') { const e = sp.extras.find(x => x.id === item.id); if (e) e.combinado = true; }
  else sp.acordo.combinadas = [...new Set([...sp.acordo.combinadas, item.id])].slice(-300);
}
/** "Quer revisar a divisão?": uma renda mudou mais de 10% desde o acordo, ou o acordo fez 6 meses. Devolve a lista de motivos. */
export function revisao(sp, hoje) {
  const a = sp.acordo, out = []; if (!a?.modelo || !a.desde) return out;
  for (const p of sp.people) { const antes = a.rendas[p.id]; if (antes == null) continue; const d = Math.abs((p.income || 0) - antes); if (d > 0 && (!antes || d * 10 > antes)) out.push(`A renda de ${p.name} mudou mais de 10% desde o acordo.`); }
  const meses = (+hoje.slice(0, 4) - +a.desde.slice(0, 4)) * 12 + (+hoje.slice(5, 7) - +a.desde.slice(5, 7)) - (hoje.slice(8) < a.desde.slice(8) ? 1 : 0);
  if (meses >= 6) out.push('O acordo já fez 6 meses.');
  return out;
}
/** Grava a conversa do mês (uma por mês; as últimas 24 ficam). */
export function salvaConversa(sp, c) {
  const n = conversa(c, id => sp.people.some(p => p.id === id)); if (!n.ym) throw new Error('Mês inválido.');
  sp.acordo.conversas = [...sp.acordo.conversas.filter(x => x.ym !== n.ym), n].sort((a, b) => a.ym.localeCompare(b.ym)).slice(-MAX_CONVERSAS); return n;
}
/** Combinados da última conversa antes do mês (para lembrar na próxima). */
export const combinadosAnteriores = (sp, ym) => (sp.acordo?.conversas || []).filter(c => c.ym < ym).at(-1) || null;
/**
 * Junta dois acordos (o deste aparelho e o que veio de outro): nenhuma conversa nem combinado se perde.
 * Conversas do mesmo mês juntam os combinados (feito em qualquer um vale), e o texto fica o da conversa gravada por último.
 */
export function mesclaAcordo(local, remoto) {
  const a = normalizaAcordo(local), b = normalizaAcordo(remoto), base = (b.desde || '') >= (a.desde || '') ? b : a, out = { ...base };
  out.aceito = { ...a.aceito }; for (const [k, d] of Object.entries(b.aceito)) if (!out.aceito[k] || d > out.aceito[k]) out.aceito[k] = d;
  const porMes = new Map(); for (const c of [...a.conversas, ...b.conversas]) {
    const x = porMes.get(c.ym); if (!x) { porMes.set(c.ym, { ...c, combinados: c.combinados.map(k => ({ ...k })) }); continue; }
    const novo = c.at > x.at ? { ...x, ...c, combinados: x.combinados } : x;
    for (const k of c.combinados) { const y = novo.combinados.find(z => z.id === k.id); if (y) y.feito = y.feito || k.feito; else novo.combinados.push({ ...k }); }
    novo.combinados = novo.combinados.slice(0, MAX_COMBINADOS); porMes.set(c.ym, novo);
  }
  out.conversas = [...porMes.values()].sort((x, y) => x.ym.localeCompare(y.ym)).slice(-MAX_CONVERSAS);
  out.combinadas = [...new Set([...a.combinadas, ...b.combinadas])].slice(-300); out.pauta = [...new Set([...a.pauta, ...b.pauta])].slice(-300);
  return normalizaAcordo(out);
}
/** Lembrete do aparelho (tipo 'casal'): no dia da conversa de cada mês. Respeita o modo discreto. */
export function lembretes(state, de, ate, { discreto = false } = {}) {
  const a = state?.split?.acordo, out = []; if (!a?.modelo || !a.diaConversa || !D(de) || !D(ate)) return out;
  for (let m = de.slice(0, 7); m <= ate.slice(0, 7); m = mesSeguinte(m)) {
    const d = `${m}-${String(Math.min(a.diaConversa, diasNoMes(m))).padStart(2, '0')}`;
    if (d >= de && d <= ate) out.push({ tipo: 'casal', data: d, titulo: discreto ? 'Gaveta' : 'Conversa do mês', texto: discreto ? 'Hoje tem um combinado marcado na Gaveta.' : 'Hoje é dia da conversa do mês sobre o dinheiro da casa.', tela: 'dividir', tag: 'conversa-' + m });
  }
  return out;
}

/* ---------- Divisão ---------- */
/** Reparte `total` centavos conforme os pesos, sem perder nem sobrar centavo (maiores restos). */
export function reparte(total, pesos) {
  const soma = pesos.reduce((a, b) => a + Math.max(0, b), 0); if (!pesos.length) return [];
  const p = soma > 0 ? pesos.map(w => Math.max(0, w)) : pesos.map(() => 1), s = soma > 0 ? soma : pesos.length;
  const base = p.map(w => Math.floor(total * w / s)), resto = p.map((w, i) => total * w / s - base[i]);
  let falta = total - base.reduce((a, b) => a + b, 0);
  for (const i of resto.map((r, i) => i).sort((a, b) => resto[b] - resto[a] || a - b)) { if (falta <= 0) break; if (p[i] > 0) { base[i]++; falta--; } }
  return base;
}
/** Pesos da regra escolhida e avisos para mostrar na tela. */
export function pesosRegra(sp) {
  const ps = sp.people, avisos = [];
  if (sp.rule === 'renda') {
    const r = ps.map(p => p.income);
    if (!r.some(v => v > 0)) return { pesos: ps.map(() => 1), avisos: ['Ninguém informou a renda. Enquanto isso, a divisão fica em partes iguais.'] };
    const sem = ps.filter(p => !p.income).map(p => p.name); if (sem.length) avisos.push(`${sem.join(', ')} ${sem.length > 1 ? 'estão' : 'está'} sem renda informada e não ${sem.length > 1 ? 'pagam' : 'paga'} nada na divisão proporcional.`);
    return { pesos: r, avisos };
  }
  if (sp.rule === 'fixo') {
    const f = ps.map(p => sp.fixed[p.id] || 0), t = f.reduce((a, b) => a + b, 0);
    if (!t) return { pesos: ps.map(() => 1), avisos: ['Os percentuais ainda não foram definidos. Enquanto isso, a divisão fica em partes iguais.'] };
    if (t !== 10000) avisos.push(`Os percentuais somam ${(t / 100).toLocaleString('pt-BR')}%, não 100%. O app ajusta na proporção até você corrigir.`);
    return { pesos: f, avisos };
  }
  return { pesos: ps.map(() => 1), avisos };
}
/** Percentual de cada pessoa na regra (0 a 100). Com `ym`, usa a regra guardada no mês fechado. */
export const percentuais = (sp, ym) => { const { pesos } = ym ? regraDoMes(sp, ym) : pesosRegra(sp), t = pesos.reduce((a, b) => a + b, 0) || 1; return pesos.map(w => w / t * 100); };
/** Retrato da regra de agora, para guardar no mês que fecha: { rule, pesos: { id: peso } }. */
export function fotoRegra(sp) { const { pesos } = pesosRegra(sp); return { rule: sp.rule, pesos: Object.fromEntries(sp.people.map((p, i) => [p.id, pesos[i]])) }; }
/** Regra que vale num mês: a guardada ao fechar ou, em mês aberto (ou fechado antes desta versão), a de agora. */
export function regraDoMes(sp, ym) {
  const c = sp.closed.find(x => x.ym === ym);
  if (c?.rule && c.pesos) { const w = sp.people.map(p => c.pesos[p.id] || 0); if (w.some(v => v > 0)) return { rule: c.rule, pesos: w, avisos: [], guardada: true }; }
  return { rule: sp.rule, ...pesosRegra(sp), guardada: false };
}
/** Meses fechados sem regra guardada recebem a de agora. Chamar ANTES de trocar a regra, os percentuais, as rendas ou as pessoas. */
export const congelaFechados = sp => sp.closed.map(c => c.rule && c.pesos ? c : { ...c, ...fotoRegra(sp) });
/** Partes de uma despesa, na ordem das pessoas. */
export function partesDe(item, sp, pesos = pesosRegra(sp).pesos) {
  const ps = sp.people;
  if (item.mode === 'valores' || item.mode === 'dias') { const w = ps.map(p => item.parts?.[p.id] || 0); if (w.some(v => v > 0)) return reparte(item.amount, w); }
  return reparte(item.amount, pesos);
}
/** Dias de um mês 'AAAA-MM'. */
export const diasNoMes = ym => new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0).getDate();
export const mesAnterior = ym => { const [a, m] = ym.split('-').map(Number); return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`; };
export const mesSeguinte = ym => { const [a, m] = ym.split('-').map(Number); return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, '0')}`; };

/** Quem pagou um lançamento: escolha do lançamento, depois a da conta ou cartão, depois a primeira pessoa. */
export const pagadorTx = (sp, t) => sp.payer[t.id] || sp.accountPayer[t.account] || sp.people[0]?.id || '';
/** Gastos do mês: saídas dos centros de custo (receitas, transferências e investimentos ficam fora) mais as despesas avulsas. */
export function gastosDoMes(state, ym) {
  const sp = state.split, exc = new Set(sp.excluded), cs = new Set(sp.centers);
  const tx = (state.tx || []).filter(t => t.date.startsWith(ym) && t.amount < 0 && !String(t.cat).startsWith('_') && (!cs.size || cs.has(t.cat)))
    .map(t => ({ id: t.id, origem: 'tx', date: t.date, desc: t.desc, amount: -t.amount, account: t.account, cat: t.cat, payer: pagadorTx(sp, t), mode: 'regra', fora: exc.has(t.id) }));
  const av = sp.extras.filter(e => e.date.startsWith(ym)).map(e => ({ ...e, origem: 'avulsa', payer: e.payer || sp.people[0]?.id || '', fora: false }));
  return [...tx, ...av].sort((a, b) => b.date.localeCompare(a.date) || b.amount - a.amount);
}

/** Saldo de cada pessoa no mês: pagou − devia + acertos feitos − acertos recebidos + o que ficou do mês anterior fechado. */
export function calcula(state, ym, memo = new Map()) {
  if (memo.has(ym)) return memo.get(ym);
  const sp = state.split, ps = sp.people, idx = new Map(ps.map((p, i) => [p.id, i])), z = () => ps.map(() => 0);
  const { rule, pesos, avisos, guardada } = regraDoMes(sp, ym), itens = gastosDoMes(state, ym), pago = z(), deve = z(), acertos = z();
  let total = 0;
  for (const it of itens) { if (it.fora || !idx.has(it.payer)) continue; total += it.amount; pago[idx.get(it.payer)] += it.amount; partesDe(it, sp, pesos).forEach((v, i) => { deve[i] += v; }); }
  const feitos = sp.settlements.filter(a => a.ym === ym && idx.has(a.from) && idx.has(a.to));
  for (const a of feitos) { acertos[idx.get(a.from)] += a.amount; acertos[idx.get(a.to)] -= a.amount; }
  const ant = mesAnterior(ym), anterior = memo.size < 100 && sp.closed.some(c => c.ym === ant) ? calcula(state, ant, memo).saldo : z();
  const saldo = ps.map((_, i) => pago[i] - deve[i] + acertos[i] + anterior[i]);
  const r = { itens, total, pago, deve, acertos, anterior, saldo, feitos, avisos, rule, pesos, guardada, transf: simplifica(ps.map((p, i) => ({ id: p.id, saldo: saldo[i] }))) };
  memo.set(ym, r); return r;
}
/** Quem deve a quem com poucas transferências: o maior devedor paga o maior credor, até zerar. */
export function simplifica(saldos) {
  const ord = l => l.sort((a, b) => b.v - a.v || String(a.id).localeCompare(String(b.id)));
  const cred = ord(saldos.filter(s => s.saldo > 0).map(s => ({ id: s.id, v: s.saldo }))), deb = ord(saldos.filter(s => s.saldo < 0).map(s => ({ id: s.id, v: -s.saldo }))), out = [];
  let i = 0, j = 0;
  while (i < cred.length && j < deb.length) {
    const v = Math.min(cred[i].v, deb[j].v); out.push({ de: deb[j].id, para: cred[i].id, valor: v });
    cred[i].v -= v; deb[j].v -= v; if (!cred[i].v) i++; if (!deb[j].v) j++;
  }
  return out;
}

/* ---------- Chave Pix ---------- */
const cpfOk = d => { if (!/^\d{11}$/.test(d) || /^(\d)\1+$/.test(d)) return false; const dv = n => { let s = 0; for (let i = 0; i < n; i++) s += +d[i] * (n + 1 - i); return (s * 10) % 11 % 10; }; return dv(9) === +d[9] && dv(10) === +d[10]; };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** Adivinha o tipo da chave pelo formato. */
export function tipoChave(txt) {
  const t = String(txt || '').trim(), d = t.replace(/\D/g, '');
  if (t.includes('@')) return 'email'; if (UUID.test(t.toLowerCase())) return 'aleatoria'; if (t.startsWith('+') || /\(/.test(t)) return 'celular';
  if (d.length === 14) return 'cnpj'; if (d.length === 11) return cpfOk(d) ? 'cpf' : 'celular'; if (d.length === 10 || d.length === 13 || d.length === 12) return 'celular';
  return '';
}
/** Deixa a chave no formato que o Pix pede (celular com +55, e-mail em minúsculas). Lança erro com explicação. */
export function normalizaChave(txt, tipo = tipoChave(txt)) {
  const t = String(txt || '').trim(), d = t.replace(/\D/g, '');
  if (!t) return { chave: '', tipo: '' };
  if (tipo === 'cpf') { if (d.length !== 11) throw new Error('O CPF tem 11 números.'); return { chave: d, tipo }; }
  if (tipo === 'cnpj') { if (d.length !== 14) throw new Error('O CNPJ tem 14 números.'); return { chave: d, tipo }; }
  if (tipo === 'celular') { const n = t.startsWith('+') ? d : d.length === 12 || d.length === 13 ? d : '55' + d; if (!/^55\d{10,11}$/.test(n)) throw new Error('Informe o celular com DDD, como (11) 98765-4321.'); return { chave: '+' + n, tipo }; }
  if (tipo === 'email') { const e = t.toLowerCase(); if (e.length > 77 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new Error('Confira o e-mail da chave Pix.'); return { chave: e, tipo }; }
  if (tipo === 'aleatoria') { const k = t.toLowerCase(); if (!UUID.test(k)) throw new Error('A chave aleatória tem 32 letras e números separados por hífens, como 123e4567-e89b-12d3-a456-426614174000.'); return { chave: k, tipo }; }
  throw new Error('Não reconheci a chave. Escolha o tipo: CPF, CNPJ, celular, e-mail ou chave aleatória.');
}

/* ---------- Pix copia e cola (BR Code estático, padrão EMV) ---------- */
/** CRC16-CCITT-FALSE: polinômio 0x1021, valor inicial 0xFFFF. */
export function crc16(txt) {
  let c = 0xFFFF;
  for (const b of new TextEncoder().encode(txt)) { c ^= b << 8; for (let i = 0; i < 8; i++) c = c & 0x8000 ? (c << 1) ^ 0x1021 : c << 1; c &= 0xFFFF; }
  return c.toString(16).toUpperCase().padStart(4, '0');
}
const tlv = (id, v) => id + String(v.length).padStart(2, '0') + v;
/** Texto sem acento e só com caracteres que todo banco aceita. */
export const semAcento = (t, n) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9 .,\-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n).trim();
/** Monta o código. `valor` em centavos (0 deixa o valor em aberto). */
export function payloadPix({ chave, nome, cidade = 'BRASIL', valor = 0, txid = '***' }) {
  if (!chave || chave.length > 77) throw new Error('Chave Pix inválida.');
  const conta = tlv('00', 'br.gov.bcb.pix') + tlv('01', chave);
  const p = tlv('00', '01') + tlv('26', conta) + tlv('52', '0000') + tlv('53', '986') + (valor > 0 ? tlv('54', (valor / 100).toFixed(2)) : '') + tlv('58', 'BR')
    + tlv('59', semAcento(nome, 25) || 'RECEBEDOR') + tlv('60', semAcento(cidade, 15) || 'BRASIL') + tlv('62', tlv('05', txid)) + '6304';
  return p + crc16(p);
}

/* ---------- QR code (modo byte, correção M, versões 1 a 15) ---------- */
const ECC_M = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24], BLOCOS_M = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10];
export const modulosBrutos = v => { let r = (16 * v + 128) * v + 64; if (v >= 2) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; } return r; };
export const palavrasDados = v => Math.floor(modulosBrutos(v) / 8) - ECC_M[v] * BLOCOS_M[v];
const gmul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z; };
export function rsDivisor(grau) { const r = new Array(grau).fill(0); r[grau - 1] = 1; let raiz = 1; for (let i = 0; i < grau; i++) { for (let j = 0; j < grau; j++) { r[j] = gmul(r[j], raiz); if (j + 1 < grau) r[j] ^= r[j + 1]; } raiz = gmul(raiz, 2); } return r; }
export function rsResto(dados, div) { const r = div.map(() => 0); for (const b of dados) { const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => { r[i] ^= gmul(c, f); }); } return r; }
export function alinhamentos(v) {
  if (v === 1) return []; const n = Math.floor(v / 7) + 2, tam = v * 4 + 17, passo = Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2, r = [6];
  for (let p = tam - 7; r.length < n; p -= passo) r.splice(1, 0, p); return r;
}
/** Bits do formato (correção M = 00) com BCH e a máscara 0x5412. */
export const bitsFormato = mask => { let r = mask; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537); return ((mask << 10) | r) ^ 0x5412; };
export const bitsVersao = v => { let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25); return (v << 12) | r; };
/** Palavras de dados com correção de erro, já intercaladas por bloco. */
export function codewords(bytes, v) {
  const cap = palavrasDados(v), bits = [], put = (n, len) => { for (let i = len - 1; i >= 0; i--) bits.push((n >>> i) & 1); };
  put(4, 4); put(bytes.length, v < 10 ? 8 : 16); for (const b of bytes) put(b, 8);
  put(0, Math.min(4, cap * 8 - bits.length)); put(0, (8 - bits.length % 8) % 8);
  const dados = []; for (let i = 0; i < bits.length; i += 8) dados.push(bits.slice(i, i + 8).reduce((a, b) => a * 2 + b, 0));
  for (let p = 0xEC; dados.length < cap; p ^= 0xEC ^ 0x11) dados.push(p);
  const nb = BLOCOS_M[v], ecc = ECC_M[v], brutos = Math.floor(modulosBrutos(v) / 8), curtos = nb - brutos % nb, lenCurto = Math.floor(brutos / nb), div = rsDivisor(ecc), blocos = [];
  for (let i = 0, k = 0; i < nb; i++) { const d = dados.slice(k, k += lenCurto - ecc + (i < curtos ? 0 : 1)), e = rsResto(d, div); if (i < curtos) d.push(0); blocos.push([...d, ...e]); }
  const out = []; for (let i = 0; i < blocos[0].length; i++) blocos.forEach((b, j) => { if (i !== lenCurto - ecc || j >= curtos) out.push(b[i]); });
  return out;
}
const MASCARAS = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, x => x % 3 === 0, (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => x * y % 2 + x * y % 3 === 0, (x, y) => (x * y % 2 + x * y % 3) % 2 === 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0];
/** Pontuação de penalidade da norma (blocos, sequências, padrões parecidos com o localizador e equilíbrio de cor). */
export function penalidade(m) {
  const n = m.length; let p = 0, escuros = 0;
  const linha = get => { let run = 1; for (let i = 1; i < n; i++) { if (get(i) === get(i - 1)) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1; } const s = Array.from({ length: n }, (_, i) => get(i) ? '1' : '0').join(''), r = /(?=(10111010000|00001011101))/g; p += 40 * (s.match(r) || []).length; };
  for (let y = 0; y < n; y++) { linha(x => m[y][x]); linha(x => m[x][y]); }
  for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) { const c = m[y][x]; if (c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) p += 3; }
  for (const r of m) for (const c of r) if (c) escuros++;
  return p + 10 * Math.floor(Math.abs(escuros * 100 / (n * n) - 50) / 5);
}
/** Gera a matriz do QR code. Devolve { versao, mascara, tam, m } com m[linha][coluna] true para módulo escuro. */
export function qrcode(texto, mascaraFixa) {
  const bytes = [...new TextEncoder().encode(texto)];
  let v = 1; while (v <= 15 && 4 + (v < 10 ? 8 : 16) + bytes.length * 8 > palavrasDados(v) * 8) v++;
  if (v > 15) throw new Error('Texto grande demais para o QR code.');
  const tam = v * 4 + 17, m = Array.from({ length: tam }, () => new Array(tam).fill(false)), fun = m.map(r => r.map(() => false));
  const set = (x, y, c) => { m[y][x] = c; fun[y][x] = true; };
  for (let i = 0; i < tam; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [tam - 4, 3], [3, tam - 4]]) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy)); if (x >= 0 && x < tam && y >= 0 && y < tam) set(x, y, d !== 2 && d !== 4); }
  const al = alinhamentos(v), u = al.length - 1;
  al.forEach((a, i) => al.forEach((b, j) => { if ((i === 0 && j === 0) || (i === 0 && j === u) || (i === u && j === 0)) return; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(a + dx, b + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }));
  const formato = mask => {
    const b = bitsFormato(mask), bit = i => ((b >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i)); set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8)); for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(tam - 1 - i, 8, bit(i)); for (let i = 8; i < 15; i++) set(8, tam - 15 + i, bit(i)); set(8, tam - 8, true);
  };
  formato(0);
  if (v >= 7) { const b = bitsVersao(v); for (let i = 0; i < 18; i++) { const c = ((b >>> i) & 1) === 1, a = tam - 11 + i % 3, k = Math.floor(i / 3); set(a, k, c); set(k, a, c); } }
  const cw = codewords(bytes, v); let i = 0;
  for (let dir = tam - 1; dir >= 1; dir -= 2) { if (dir === 6) dir = 5; for (let k = 0; k < tam; k++) for (let j = 0; j < 2; j++) { const x = dir - j, sobe = ((dir + 1) & 2) === 0, y = sobe ? tam - 1 - k : k; if (!fun[y][x] && i < cw.length * 8) { m[y][x] = ((cw[i >>> 3] >>> (7 - (i & 7))) & 1) === 1; i++; } } }
  const aplica = mask => { for (let y = 0; y < tam; y++) for (let x = 0; x < tam; x++) if (!fun[y][x] && MASCARAS[mask](x, y)) m[y][x] = !m[y][x]; };
  let melhor = mascaraFixa ?? -1;
  if (melhor < 0) { let menor = Infinity; for (let k = 0; k < 8; k++) { aplica(k); formato(k); const p = penalidade(m); if (p < menor) { menor = p; melhor = k; } aplica(k); } }
  aplica(melhor); formato(melhor);
  return { versao: v, mascara: melhor, tam, m };
}
