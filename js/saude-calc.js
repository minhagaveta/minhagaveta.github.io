// "Plano de saúde no bolso": reajuste anual (teto da ANS no plano individual, percentual informado no coletivo), retroativo,
// mudança de faixa de idade e prazo dos reembolsos. Puro (sem DOM), testável no Node. Valores em CENTAVOS; meses 'AAAA-MM'.
// Nada de diagnóstico, exame, remédio ou foto: só apelido, mês de nascimento, valores e o nome do prestador.
// Fontes: ANS (tetos 2025/26 e 2026/27, FAQ 2026, "Entenda o reajuste", faixa etária, reembolso), RN 63/2003, Lei 9.656/1998. Conferido em 31/12/2026.
import { ehData } from './datas-calc.js';
import { ehMes, somaMes, difMes, somaDiasData, variacao, retroativo, hojeLocal } from './contratos-calc.js';

export const MAX_PESSOAS = 10, MAX_REEMBOLSOS = 300, MAX_HIST = 20, ANOS_GUARDA = 6, PRAZO_REEMBOLSO = 30;
export const TIPOS = {
  individual: 'Individual ou familiar',
  empresarial: 'Coletivo empresarial (pela empresa)',
  adesao: 'Coletivo por adesão (por associação ou sindicato)',
  '?': 'Não sei',
};
export const TIPOS_REEMBOLSO = { livre: 'Livre escolha (fora da rede, por opção)', rede: 'Faltou médico ou clínica da rede', urgencia: 'Urgência ou emergência' };
/** Teto da ANS para planos individuais e familiares, em centésimos de % (606 = 6,06%). Ciclo de maio a abril. Editável na tela. */
export const TETOS = {
  2025: { pct: 606, de: '2025-05', ate: '2026-04', fonte: 'ANS, notícia de 23/06/2025', link: 'https://www.gov.br/ans/pt-br/assuntos/noticias/beneficiario/ans-define-teto-de-6-06-para-reajuste-de-planos-individuais-e-familiares' },
  2026: { pct: 511, de: '2026-05', ate: '2027-04', fonte: 'ANS, notícia de 29/05/2026', link: 'https://www.gov.br/ans/pt-br/assuntos/noticias/beneficiario/ans-define-teto-de-5-11-para-reajuste-de-planos-de-saude-individuais-familiares' },
};
export const LINKS = {
  entenda: 'https://www.gov.br/ans/pt-br/assuntos/noticias/beneficiario/entenda-o-reajuste-dos-planos-de-saude',
  faixa: 'https://www.gov.br/ans/pt-br/assuntos/consumidor/reajuste-variacao-de-mensalidade/reajuste-por-mudanca-de-faixa-etaria',
  reembolso: 'https://www.gov.br/ans/pt-br/assuntos/consumidor/o-que-o-seu-plano-de-saude-deve-cobrir-1/reembolso',
};
export const DISQUE_ANS = '0800 701 9656';
/** Textos que dependem de regras ainda em mudança na ANS (Agenda Regulatória 2026–2028): ficam aqui para trocar fácil. */
export const TEXTOS = {
  coletivo: 'No plano coletivo não há teto da ANS. Com 30 vidas ou mais, o percentual é negociado entre a empresa (ou associação) e a operadora. Com até 29 vidas, a operadora junta os contratos pequenos e aplica o mesmo percentual a todos. A contratante recebe a memória de cálculo 30 dias antes; você pode pedir essa explicação, e a resposta vem em até 10 dias.',
  naoSei: 'Para descobrir o tipo, veja a carteirinha ou o contrato: aparece "individual/familiar" ou "coletivo empresarial/por adesão". Plano pago pela empresa ou por uma associação é coletivo.',
  antigo: 'Plano contratado antes de 1999 e não adaptado à Lei 9.656/1998 segue o contrato: a Gaveta só mostra o percentual, sem comparar com o teto.',
  reembolso: 'O prazo é de 30 dias contados do pedido com os documentos (confira no contrato). Se faltou médico ou clínica da rede, o reembolso é integral, inclusive o transporte. Na livre escolha, vale o limite do contrato.',
};

/* ---------- Estado ---------- */
const O = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const L = v => Array.isArray(v) ? v.filter(x => x && typeof x === 'object' && !Array.isArray(x)) : [];
const V = v => Number.isSafeInteger(v) && v >= 0 && v < 1e11 ? v : 0;
const D = v => ehData(v) && v >= '1990-01-01' && v <= '2099-12-31' ? v : '';
const M = v => ehMes(v) ? v : '';
const S = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n) : '';
const ID = v => typeof v === 'string' && /^[A-Za-z0-9_-]{1,60}$/.test(v) ? v : '';
const N = (v, a, b) => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b ? v : null;
const DOC = v => { const s = typeof v === 'string' ? v.replace(/[^\d./-]/g, '').slice(0, 18) : ''; return /\d{11}/.test(s.replace(/\D/g, '')) ? s : ''; };
function regraInfo(x) {
  const r = O(x); if (!ID(r.id) || !['valor', 'regra'].includes(r.modo)) return null;
  const a = O(r.antes);
  return r.modo === 'valor' ? { modo: 'valor', id: r.id, amount: Number.isSafeInteger(r.amount) ? r.amount : 0, desde: D(r.desde) }
    : { modo: 'regra', id: r.id, nova: ID(r.nova), desde: D(r.desde), antes: { endKind: ['data', 'vezes'].includes(a.endKind) ? a.endKind : '', end: D(a.end), times: Number.isInteger(a.times) && a.times >= 0 ? a.times : 0 } };
}
export function saudeVazio() { return { plano: null, pessoas: [], reembolsos: [], tetos: {} }; }
export function normalizaPlano(x) {
  x = O(x); const valor = V(x.valor), contratado = M(x.contratado);
  if (!(valor > 0) || !contratado) return null;
  const aniv = Number.isInteger(x.aniv) && x.aniv >= 1 && x.aniv <= 12 ? x.aniv : +contratado.slice(5, 7);
  const base = M(x.baseYm) && x.baseYm >= contratado ? x.baseYm : contratado;
  return { tipo: TIPOS[x.tipo] ? x.tipo : '?', aniv, contratado, valor, recurId: S(x.recurId, 60), adaptado: x.adaptado === true, baseYm: base,
    historico: L(x.historico).map(h => ({ id: ID(h.id), ym: M(h.ym), cobranca: M(h.cobranca), antes: V(h.antes), depois: V(h.depois), baseAntes: M(h.baseAntes), pct: N(h.pct, -90, 500) ?? 0, faixa: N(h.faixa, 0, 500) ?? 0, retro: V(h.retro), regra: regraInfo(h.regra), conta: S(h.conta, 60) }))
      .filter(h => h.id && h.ym && h.antes > 0 && h.depois > 0).sort((a, b) => a.ym.localeCompare(b.ym)).slice(-MAX_HIST) };
}
export function normalizaPessoa(x) {
  x = O(x); const id = ID(x.id), apelido = S(x.apelido, 20), nasc = M(x.nasc); if (!id || !apelido || !nasc) return null;
  const pcts = Array.isArray(x.pcts) ? x.pcts.map(v => N(v, 0, 500)).filter(v => v != null).slice(0, 9) : [];
  return { id, apelido, nasc, valor: V(x.valor), pcts: pcts.length === 9 || pcts.length === 6 ? pcts : [] };
}
export function normalizaReembolso(x) {
  x = O(x); const id = ID(x.id), dataPedido = D(x.dataPedido), pago = V(x.pago); if (!id || !dataPedido || !(pago > 0)) return null;
  const recebido = Math.min(V(x.recebido), pago);
  return { id, pessoa: ID(x.pessoa), dataPedido, tipo: TIPOS_REEMBOLSO[x.tipo] ? x.tipo : 'livre', pago, recebido, dataRecebido: recebido ? D(x.dataRecebido) : '',
    prestador: S(x.prestador, 60), docPrestador: DOC(x.docPrestador), prazo: Number.isInteger(x.prazo) && x.prazo >= 1 && x.prazo <= 120 ? x.prazo : PRAZO_REEMBOLSO };
}
const unicos = l => { const s = new Set(); return l.filter(x => x && !s.has(x.id) && s.add(x.id)); };
export function normalizaSaude(x) {
  x = O(x); const tetos = {};
  for (const [k, v] of Object.entries(O(x.tetos))) if (/^20\d\d$/.test(k) && Number.isInteger(v) && v >= 0 && v <= 5000) tetos[k] = v;
  const pessoas = unicos(L(x.pessoas).map(normalizaPessoa)).slice(0, MAX_PESSOAS), ids = new Set(pessoas.map(p => p.id));
  const reembolsos = unicos(L(x.reembolsos).map(normalizaReembolso)).map(r => ids.has(r.pessoa) ? r : { ...r, pessoa: '' }).sort((a, b) => a.dataPedido.localeCompare(b.dataPedido)).slice(-MAX_REEMBOLSOS);
  return { plano: normalizaPlano(x.plano), pessoas, reembolsos, tetos };
}
/** Esquece pedidos de reembolso com mais de 6 anos (o prazo de guardar comprovantes do IR é de 5 anos). */
export function limpa(sa, hoje = hojeLocal()) { const corte = `${+hoje.slice(0, 4) - ANOS_GUARDA}${hoje.slice(4)}`; sa.reembolsos = sa.reembolsos.filter(r => r.dataPedido >= corte); return sa; }

/* ---------- Reajuste anual ---------- */
/** Ciclo da ANS de um mês: de maio a abril. Março/2026 → 2025; maio/2026 → 2026. */
export function cicloDe(ym) { return +ym.slice(5, 7) >= 5 ? +ym.slice(0, 4) : +ym.slice(0, 4) - 1; }
/** Teto do ciclo em %: o digitado na tela ou o publicado. null: a ANS ainda não publicou (nunca usa o do ciclo anterior). */
export function tetoDe(ciclo, tetos = {}) {
  const k = String(ciclo), d = TETOS[ciclo];
  if (Number.isInteger(tetos[k])) return { pct: tetos[k] / 100, ciclo, de: `${ciclo}-05`, ate: `${ciclo + 1}-04`, fonte: d && tetos[k] === d.pct ? d.fonte : 'valor digitado por você', link: d?.link || '' };
  return d ? { pct: d.pct / 100, ciclo, de: d.de, ate: d.ate, fonte: d.fonte, link: d.link } : null;
}
const mm = n => String(n).padStart(2, '0');
/** Mês do aniversário (o último que chegou até `ym`). */
export function anivAte(plano, ym) { const a = `${ym.slice(0, 4)}-${mm(plano.aniv)}`; return a <= ym ? a : somaMes(a, -12); }
/** Aniversário que já chegou e ainda não foi guardado (depois do mês base e com 12 meses de contrato), ou ''. */
export function pendente(plano, ym) { if (!plano) return ''; const a = anivAte(plano, ym); return a > plano.baseYm && difMes(plano.contratado, a) >= 12 ? a : ''; }
/** Próximo aniversário depois de `ym` (com 12 meses de contrato). */
export function proximoAniv(plano, ym) { let a = anivAte(plano, ym); if (a <= ym) a = somaMes(a, 12); while (difMes(plano.contratado, a) < 12) a = somaMes(a, 12); return a; }
/** Último mês em que a operadora pode começar a cobrar o reajuste do aniversário `aniv`: em maio e junho, até agosto; nos outros meses, até 2 meses depois (FAQ ANS 2026). */
export function limiteCobranca(aniv) { const m = +aniv.slice(5, 7); return m === 5 || m === 6 ? `${aniv.slice(0, 4)}-08` : somaMes(aniv, 2); }
/** O teto da ANS vale para planos individuais contratados depois de 1º/01/1999 ou adaptados à Lei 9.656. */
export const temTeto = p => p.tipo === 'individual' && (p.contratado >= '1999-01' || p.adaptado);
/**
 * Confere o boleto novo. x: { depois (centavos), cobranca ('AAAA-MM', primeiro boleto com o valor novo), faixa (% de mudança de faixa no mesmo mês, opcional) }.
 * situacao: 'dentro' | 'acima' (teto da ANS) | 'aguardando' (teto não publicado) | 'coletivo' | 'antigo' | 'naoSei'. O limite tem tolerância de arredondamento de 1 centavo.
 */
export function confereBoleto(plano, { depois, cobranca, faixa = 0 }, tetos = {}) {
  const antes = plano.valor, aniv = anivAte(plano, cobranca), pct = variacao(antes, depois), f = Number.isFinite(faixa) && faixa > 0 ? faixa : 0;
  const retro = retroativo({ antes, depois, aniv, cobranca }), limite = limiteCobranca(aniv);
  const base = { antes, depois, pct, aniv, cobranca, faixa: f, retro, limiteCobranca: limite, foraDoPrazo: false, teto: null, maximo: 0 };
  if (plano.tipo === '?') return { ...base, situacao: 'naoSei' };
  if (plano.tipo !== 'individual') return { ...base, situacao: 'coletivo' };
  if (!temTeto(plano)) return { ...base, situacao: 'antigo' };
  const t = tetoDe(cicloDe(aniv), tetos), fora = cobranca > limite;
  if (!t) return { ...base, situacao: 'aguardando', foraDoPrazo: fora, ciclo: cicloDe(aniv) };
  const maximo = Math.round(antes * (1 + t.pct / 100) * (1 + f / 100));
  return { ...base, teto: t, maximo, situacao: depois > maximo ? 'acima' : 'dentro', foraDoPrazo: fora };
}
/** Guarda o reajuste: a mensalidade passa a ser a nova. x: { ym, cobranca, depois, faixa, retro, regra, conta }. Devolve o registro. */
export function registrar(plano, x) {
  if (!(x.depois > 0) || !ehMes(x.ym)) throw new Error('Confira o valor novo.');
  const item = { id: crypto.randomUUID(), ym: x.ym, cobranca: x.cobranca || x.ym, antes: plano.valor, depois: x.depois, baseAntes: plano.baseYm, pct: Math.round(variacao(plano.valor, x.depois) * 100) / 100, faixa: x.faixa || 0, retro: x.retro || 0, regra: x.regra || null, conta: x.conta || '' };
  plano.historico = [...plano.historico, item].slice(-MAX_HIST); plano.valor = x.depois; if (x.ym > plano.baseYm) plano.baseYm = x.ym;
  return item;
}
export function desfazUltimo(plano) {
  const h = plano.historico.at(-1); if (!h) return null;
  plano.historico = plano.historico.slice(0, -1); plano.valor = h.antes; plano.baseYm = h.baseAntes || plano.contratado; return h;
}

/* ---------- Faixa de idade ---------- */
/** Idade em que começa cada faixa. RN 63/2003 (contratos desde 1º/01/2004): 10 faixas. De 1999 a 2003: 7 faixas. */
export const FAIXAS = { rn63: [0, 19, 24, 29, 34, 39, 44, 49, 54, 59], lei9656: [0, 18, 30, 40, 50, 60, 70] };
export function regime(contratado) { return contratado >= '2004-01' ? 'rn63' : contratado >= '1999-01' ? 'lei9656' : 'antigo'; }
export function idade(nasc, ym) { return Math.floor(difMes(nasc, ym) / 12); }
export function nomeFaixa(reg, i) { const F = FAIXAS[reg]; return i >= F.length - 1 ? `${F[i]} anos ou mais` : `${F[i]} a ${F[i + 1] - 1} anos`; }
/**
 * Mudança de faixa de uma pessoa. Devolve { regime, idade, faixa, nome, situacao, ym, pct, valor, novo }:
 * 'proxima' (ym: mês da mudança, pct do contrato se informado), 'ultima' (já está na última faixa: depois dela não há mudança por idade; ym: quando entrou),
 * 'semAumento' (plano de 1999 a 2003, 60 anos ou mais e 10 anos ou mais de plano) ou 'contrato' (plano antigo: vale o contrato).
 */
export function faixaPessoa(p, plano, ym, nPessoas = 1) {
  const reg = regime(plano.contratado), id = idade(p.nasc, ym), base = { regime: reg, idade: id };
  if (reg === 'antigo') return { ...base, situacao: 'contrato' };
  const F = FAIXAS[reg]; let i = 0; while (i + 1 < F.length && id >= F[i + 1]) i++;
  const r = { ...base, faixa: i, nome: nomeFaixa(reg, i) };
  const anos = mes => Math.floor(difMes(plano.contratado, mes) / 12);
  if (reg === 'lei9656' && id >= 60 && anos(ym) >= 10) return { ...r, situacao: 'semAumento' };
  if (i === F.length - 1) return { ...r, situacao: 'ultima', ym: somaMes(p.nasc, 12 * F[i]) };
  const quando = somaMes(p.nasc, 12 * F[i + 1]);
  if (reg === 'lei9656' && F[i + 1] >= 60 && anos(quando) >= 10) return { ...r, situacao: 'semAumento', ym: quando };
  const pct = p.pcts.length === F.length - 1 ? p.pcts[i] : null, valor = p.valor || (nPessoas === 1 ? plano.valor : 0);
  return { ...r, situacao: 'proxima', ym: quando, para: nomeFaixa(reg, i + 1), pct, valor, novo: pct != null && valor ? Math.round(valor * (1 + pct / 100)) : 0 };
}
/**
 * Confere a tabela de faixas do contrato: a última faixa custa no máximo 6 vezes a primeira; na RN 63, a soma das 3 últimas mudanças (7ª à 10ª)
 * não passa a soma das 6 primeiras (1ª à 7ª). Devolve { ok, vezes, motivos }.
 */
export function confereTabela(pcts, reg) {
  const F = FAIXAS[reg]; if (!F || pcts.length !== F.length - 1) return { ok: true, vezes: 0, motivos: [] };
  const prod = l => l.reduce((f, v) => f * (1 + v / 100), 1), vezes = prod(pcts), motivos = [];
  if (vezes > 6 + 1e-9) motivos.push(`A última faixa sai ${vezes.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} vezes a primeira; a regra da ANS é no máximo 6 vezes.`);
  if (reg === 'rn63' && prod(pcts.slice(6)) > prod(pcts.slice(0, 6)) + 1e-9) motivos.push('As mudanças da 7ª à 10ª faixa somam mais que as da 1ª à 7ª; a regra da ANS não deixa.');
  return { ok: !motivos.length, vezes, motivos };
}

/* ---------- Reembolsos ---------- */
export function prazoFinal(r) { return somaDiasData(r.dataPedido, r.prazo); }
/** 'recebido' | 'parcial' (recebeu parte) | 'atrasado' (passou do prazo sem receber tudo) | 'aberto'. */
export function statusReembolso(r, hoje = hojeLocal()) {
  if (r.recebido >= r.pago) return 'recebido';
  if (hoje > prazoFinal(r)) return 'atrasado';
  return r.recebido > 0 ? 'parcial' : 'aberto';
}
/** Marca o que chegou. Recebido maior que o pago não entra. */
export function receber(r, valor, data) {
  if (!(Number.isSafeInteger(valor) && valor > 0)) throw new Error('Informe quanto caiu, como 150,00.');
  if (valor > r.pago) throw new Error(`O valor recebido passa do que você pagou (${(r.pago / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}). Confira.`);
  if (!ehData(data) || data < r.dataPedido) throw new Error('Informe a data em que o dinheiro caiu (igual ou depois do pedido).');
  r.recebido = valor; r.dataRecebido = data; return r;
}

/* ---------- Para a ajuda da declaração do IR ---------- */
/** Despesas médicas do ano com reembolso pedido: { data, pessoa (apelido), prestador, docPrestador, pago, reembolsado }. O IRPF decide o que deduz. */
export function despesasMedicasDoAno(state, ano) {
  const sa = state?.contratos?.saude; if (!sa) return [];
  const nome = new Map((sa.pessoas || []).map(p => [p.id, p.apelido]));
  return (sa.reembolsos || []).filter(r => r.dataPedido.startsWith(String(ano))).map(r => ({ data: r.dataPedido, pessoa: nome.get(r.pessoa) || '', prestador: r.prestador, docPrestador: r.docPrestador, pago: r.pago, reembolsado: r.recebido }));
}
/** Soma do ano dos lançamentos ligados ao plano: os que o lançamento automático do plano gerou (ou achou no extrato), em qualquer versão depois de reajustes. */
export function mensalidadesDoAno(state, ano) {
  const p = state?.contratos?.saude?.plano; if (!p) return 0;
  const regras = new Set([p.recurId, ...p.historico.map(h => h.regra?.nova), ...p.historico.map(h => h.regra?.id)].filter(Boolean));
  const ids = new Set((state.recur?.done || []).filter(x => regras.has(x.r) && x.tx).map(x => x.tx));
  return (state.tx || []).filter(t => ids.has(t.id) && t.date.startsWith(String(ano)) && t.amount < 0).reduce((a, t) => a - t.amount, 0);
}

/* ---------- Lembretes (tipo 'saude') ---------- */
const br = d => d.split('-').reverse().join('/');
const real = c => 'R$ ' + (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const mesTxt = ym => `${MESES[+ym.slice(5, 7) - 1]} de ${ym.slice(0, 4)}`;
/** Mês do aniversário (no dia 1º), reembolso (5 dias antes do prazo e no dia seguinte, se não caiu tudo) e faixa de idade (60 dias antes). */
export function lembretes(sa, de, ate, { discreto = false, hoje = de } = {}) {
  const out = [], add = (data, titulo, texto, tag) => { if (data >= de && data <= ate) out.push({ tipo: 'saude', data, titulo: discreto ? 'Lembrete da Gaveta' : titulo, texto, tela: 'contratos', tag: 'saude-' + tag }); };
  const p = sa?.plano;
  if (p) {
    for (let a = proximoAniv(p, somaMes(de.slice(0, 7), -1)); a <= ate.slice(0, 7); a = somaMes(a, 12)) if (a > p.baseYm)
      add(`${a}-01`, 'Plano de saúde', discreto ? 'Um contrato seu pode ter reajuste este mês. Abra a Gaveta para conferir.' : 'Seu plano pode ser reajustado este mês. Confira o boleto na Gaveta.', `aniv-${a}`);
    const n = (sa.pessoas || []).length;
    for (const x of sa.pessoas || []) {
      const f = faixaPessoa(x, p, hoje.slice(0, 7), n);
      if (f.situacao === 'proxima' && f.ym > hoje.slice(0, 7)) add(somaDiasData(`${f.ym}-01`, -60), 'Plano de saúde', discreto ? 'Um contrato seu muda de valor em breve. Abra a Gaveta para conferir.' : `${x.apelido} muda de faixa de idade em ${mesTxt(f.ym)}: a mensalidade pode subir.`, `faixa-${x.id}-${f.ym}`);
    }
  }
  for (const r of sa?.reembolsos || []) {
    if (r.recebido >= r.pago) continue;
    const fim = prazoFinal(r), falta = r.pago - r.recebido;
    add(somaDiasData(fim, -5), 'Reembolso', discreto ? 'Um prazo que você anotou termina em 5 dias. Abra a Gaveta para conferir.' : `O prazo do reembolso de ${real(falta)} termina em ${br(fim)}.`, `reemb-${r.id}-a`);
    add(somaDiasData(fim, 1), 'Reembolso', discreto ? 'Um prazo que você anotou terminou. Abra a Gaveta para conferir.' : `O prazo do reembolso de ${real(falta)} terminou. Você pode reclamar no Disque ANS ${DISQUE_ANS}.`, `reemb-${r.id}-b`);
  }
  return out;
}
