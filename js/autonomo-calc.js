// Autônomo e MEI: teto do MEI, DAS e DASN-SIMEI; carnê-leão (rendimentos de pessoa física, aluguel e exterior); marcação das entradas.
// O salário seguro (renda que varia) mora em rendavaria-calc.js; a chave dele (rendaVaria) também é validada aqui.
// Puro (sem DOM), testável no Node. Não importa state.js nem finance.js (state.js importa este arquivo pelo extras-estado).
// Valores em CENTAVOS inteiros. A Gaveta não emite DAS, DARF nem DASN: mostra o valor e o caminho no site oficial.
import { tabela, impostoTabela, reducao } from './clt-calc.js';
import { vencimentoBancario, ultimoDiaUtil, somaDias, iso } from './datas-calc.js';
import { normalizaRV, diaDePagar } from './rendavaria-calc.js';

const RECEITA = '_receita';
export const CONSULTA = '2026-12-31';
/**
 * Regras do MEI e do carnê-leão (consultadas em 30–31/12/2026). Troque aqui quando sair norma nova.
 * Teto: R$ 81 mil é o vigente. A LC 238/2026 sobe para R$ 110 mil em 2027 e R$ 140 mil em 2028, mas só vale se a renúncia estiver na lei
 * do orçamento (LOA 2027), aprovada pelo Congresso em dez/2026 e ainda sem sanção confirmada: por isso o padrão continua R$ 81 mil.
 * DAS: 5% do salário mínimo de INSS (12% para o caminhoneiro) + R$ 1 de ICMS e/ou R$ 5 de ISS. Vale a competência (o mês do faturamento).
 */
export const REGRAS = {
  teto: {
    vigente: 8100000,
    lc238: { 2027: 11000000, 2028: 14000000 },
    tolerancia: 20,
    fonte: ['Perguntão do MEI (CGSN), itens 6.4 e 6.8', 'https://www8.receita.fazenda.gov.br/SimplesNacional/Arquivos/manual/PerguntaoMEI.pdf'],
    fonteLc: ['Lei Complementar 238, de 21/10/2026 (arts. 2º, 3º e 10)', 'https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp238.htm'],
  },
  das: {
    2026: { minimo: 162100, fonte: 'Salário mínimo de 2026 (R$ 1.621,00)' },
    2027: { minimo: 174300, fonte: 'Decreto 13.219/2026: salário mínimo de R$ 1.743,00 a partir de 1º/1/2027; Agência Sebrae, 24/12/2026' },
    inss: 5, inssCaminhoneiro: 12, icms: 100, iss: 500, ibscbs: 0, // IBS/CBS no DAS: o Sebrae cita R$ 1 a partir de mar/2027, sem fonte oficial: fica 0 até confirmar.
    fonte: ['Manual do PGMEI, item 1.4 (vencimento no dia 20, ou no dia útil seguinte)', 'https://www8.receita.fazenda.gov.br/simplesnacional/arquivos/manual/manual_pgmei_2018.pdf'],
  },
  dasn: { dia: '05-31', multaPct: 2, multaMax: 20, multaMin: 5000 },
  carne: { codigo: '0190', minimoDarf: 1000, fonte: ['gov.br: Apurar Carnê-Leão (07/07/2026)', 'https://www.gov.br/pt-br/servicos/apurar-carne-leao'] },
};
export const LINKS = {
  pgmei: ['Emitir o DAS no PGMEI (Receita Federal)', 'https://www8.receita.fazenda.gov.br/SimplesNacional/Aplicacoes/ATSPO/pgmei.app/Identificacao'],
  dasn: ['Entregar a DASN-SIMEI (Receita Federal)', 'https://www8.receita.fazenda.gov.br/SimplesNacional/Aplicacoes/ATSPO/dasnsimei.app/Identificacao'],
  carne: ['Carnê-Leão Web (gov.br)', 'https://www.gov.br/pt-br/servicos/apurar-carne-leao'],
  tabela: ['Tabelas do IR de 2026 (Receita Federal)', 'https://www.gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda/tabelas/2026'],
};
export const ATIVIDADES = { comercio: 'Comércio ou indústria', servico: 'Serviços', ambos: 'Comércio e serviços', caminhoneiro: 'Transportador autônomo de cargas (caminhoneiro)' };
export const ORIGENS = { mei: 'MEI', pf: 'Pessoa física (trabalho sem carteira)', aluguel: 'Aluguel recebido', exterior: 'Do exterior', fora: 'Não conta (reembolso, presente, empréstimo)' };
export const ORIGENS_CURTO = { mei: 'MEI', pf: 'Pessoa física', aluguel: 'Aluguel', exterior: 'Exterior', fora: 'Não conta' };
export const MAX_ORIGEM = 3000, MAX_REGRAS = 300;

/* ---------- Estado ---------- */
const O = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const YM = v => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
const C = v => Number.isSafeInteger(v) && v >= 0 && v < 1e12 ? v : 0;
const B = v => v === true;
const meses = (v, max = 60) => [...new Set(Array.isArray(v) ? v.filter(YM) : [])].sort().slice(-max);
const porMes = (v, f) => Object.fromEntries(Object.entries(O(v)).filter(([k]) => YM(k)).sort(([a], [b]) => a.localeCompare(b)).slice(-36).map(([k, x]) => [k, f(x)]).filter(([, x]) => x));
export const chaveDesc = d => String(d || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
export const autonomoVazio = () => ({ perfil: { visto: false, mei: false, pf: false, aluguel: false, exterior: false },
  mei: { abertura: '', atividade: 'servico', pagos: [], dasn: {}, extra: {}, teto2027: 'vigente', ibscbs: 0 }, origem: {}, regras: {},
  carne: { dependentes: 0, meses: {}, pagos: [] } });
const mesCarne = x => { const o = O(x), r = { pf: C(o.pf), aluguel: C(o.aluguel), exterior: C(o.exterior), inss: C(o.inss), livro: C(o.livro), despAluguel: C(o.despAluguel), pensao: C(o.pensao) }; return Object.values(r).some(Boolean) ? r : null; };
/** Valida as chaves autonomo e rendaVaria. Lixo vira o padrão; nada de dados de exemplo nas marcações. */
export function normaliza(src) {
  const o = O(src), a = O(o.autonomo), p = autonomoVazio(), pf = O(a.perfil), m = O(a.mei), c = O(a.carne);
  const origem = Object.fromEntries(Object.entries(O(a.origem)).filter(([k, v]) => typeof k === 'string' && k.length <= 60 && Object.hasOwn(ORIGENS, v)).slice(-MAX_ORIGEM));
  const regras = Object.fromEntries(Object.entries(O(a.regras)).filter(([k, v]) => k.length >= 3 && k.length <= 40 && k === chaveDesc(k) && Object.hasOwn(ORIGENS, v)).slice(-MAX_REGRAS));
  return {
    autonomo: {
      perfil: { visto: B(pf.visto), mei: B(pf.mei), pf: B(pf.pf), aluguel: B(pf.aluguel), exterior: B(pf.exterior) },
      mei: { abertura: YM(m.abertura) ? m.abertura : '', atividade: Object.hasOwn(ATIVIDADES, m.atividade) ? m.atividade : p.mei.atividade, pagos: meses(m.pagos),
        dasn: Object.fromEntries(Object.entries(O(m.dasn)).filter(([k, v]) => /^\d{4}$/.test(k) && v === true)), extra: porMes(m.extra, C),
        teto2027: m.teto2027 === 'lc238' ? 'lc238' : 'vigente', ibscbs: C(m.ibscbs) <= 10000 ? C(m.ibscbs) : 0 },
      origem, regras,
      carne: { dependentes: Number.isInteger(c.dependentes) && c.dependentes >= 0 && c.dependentes <= 20 ? c.dependentes : 0, meses: porMes(c.meses, mesCarne), pagos: meses(c.pagos) },
    },
    rendaVaria: normalizaRV(o.rendaVaria),
  };
}
const A = state => state?.autonomo || autonomoVazio();

/* ---------- Marcação das entradas ---------- */
/** De onde veio uma entrada: marcada na própria entrada, senão pela regra do mesmo nome, senão ''. */
export function origemDe(state, t) {
  const a = A(state); return a.origem[t.id] || a.regras[chaveDesc(t.desc)] || '';
}
/** Marca uma entrada (e cria a regra para as próximas com o mesmo nome). `o` = '' tira a marcação. Devolve o que havia, para desfazer. */
export function marca(state, t, o, { regra = true } = {}) {
  const a = state.autonomo, k = chaveDesc(t.desc), antes = { origem: a.origem[t.id], regra: a.regras[k], k };
  if (o && !Object.hasOwn(ORIGENS, o)) throw new Error('Escolha de onde veio a entrada.');
  if (o) a.origem[t.id] = o; else delete a.origem[t.id];
  if (regra && k.length >= 3) { if (o) a.regras[k] = o; else delete a.regras[k]; }
  const ks = Object.keys(a.origem); if (ks.length > MAX_ORIGEM) for (const x of ks.slice(0, ks.length - MAX_ORIGEM)) delete a.origem[x];
  return antes;
}
export function desfazMarca(state, t, antes) {
  const a = state.autonomo;
  if (antes.origem) a.origem[t.id] = antes.origem; else delete a.origem[t.id];
  if (antes.regra) a.regras[antes.k] = antes.regra; else delete a.regras[antes.k];
}
/** Entradas (receitas) recentes para marcar, da mais nova para a mais antiga. */
export function entradas(state, { de = '', ate = '9999-12', max = 40 } = {}) {
  return (state.tx || []).filter(t => !t.demo && t.cat === RECEITA && t.amount > 0 && t.date.slice(0, 7) >= de && t.date.slice(0, 7) <= ate)
    .sort((a, b) => b.date.localeCompare(a.date)).slice(0, max).map(t => ({ t, origem: origemDe(state, t), marcada: !!A(state).origem[t.id] }));
}
/** Soma das entradas de uma origem num mês (lançamentos marcados + o que a pessoa digitou à parte). */
export function somaOrigem(state, ym, o) {
  let s = 0; for (const t of state.tx || []) if (!t.demo && t.cat === RECEITA && t.amount > 0 && t.date.startsWith(ym) && origemDe(state, t) === o) s += t.amount;
  return s;
}

/** Somas por mês e origem de um ano inteiro, numa passada só pelos lançamentos: { 'AAAA-MM': { mei, pf, aluguel, exterior } }. */
export function somasAno(state, ano) {
  const out = {}, y = String(ano);
  for (const t of state.tx || []) {
    if (t.demo || t.cat !== RECEITA || t.amount <= 0 || t.date.slice(0, 4) !== y) continue;
    const o = origemDe(state, t); if (!o || o === 'fora') continue;
    const m = (out[t.date.slice(0, 7)] ||= { mei: 0, pf: 0, aluguel: 0, exterior: 0 }); m[o] += t.amount;
  }
  return out;
}

/* ---------- MEI: teto ---------- */
/** Teto do ano e se o valor ainda está "a confirmar" (LC 238 sem a sanção da LOA). */
export function tetoAno(state, ano) {
  const m = A(state).mei, T = REGRAS.teto;
  if (ano >= 2027 && m.teto2027 === 'lc238') { const v = T.lc238[Math.min(ano, 2028)]; return { valor: v, aConfirmar: true, fonte: T.fonteLc }; }
  return { valor: T.vigente, aConfirmar: false, fonte: T.fonte };
}
/** Meses de atividade no ano: no ano de abertura, do mês de abertura a dezembro (fração de mês conta como mês). 0 se abriu depois. */
export function mesesNoAno(abertura, ano) {
  if (!abertura) return 12; const ya = +abertura.slice(0, 4); if (ya < ano) return 12; if (ya > ano) return 0;
  return 13 - +abertura.slice(5, 7);
}
/** Faturamento do MEI no ano, mês a mês (entradas marcadas como MEI + o que foi digitado à parte). */
export function faturamento(state, ano) {
  const m = A(state).mei, out = [], S = somasAno(state, ano);
  for (let i = 1; i <= 12; i++) { const ym = `${ano}-${String(i).padStart(2, '0')}`; out.push({ ym, extrato: S[ym]?.mei || 0, extra: m.extra[ym] || 0 }); }
  for (const x of out) x.total = x.extrato + x.extra;
  return { meses: out, total: out.reduce((s, x) => s + x.total, 0) };
}
/** Termômetro do teto: verde até 80%, amarelo até 100%, laranja até 120% (tolerância de 20%) e vermelho acima. */
export function teto(state, ano, hoje = '') {
  const m = A(state).mei, T = tetoAno(state, ano), n = mesesNoAno(m.abertura, ano);
  const proporcional = n < 12, limite = proporcional ? Math.round(T.valor / 12) * n : T.valor, limite20 = Math.round(limite * (100 + REGRAS.teto.tolerancia) / 100);
  const F = faturamento(state, ano), total = F.total, pct = limite > 0 ? total / limite * 100 : 0;
  const cor = !limite ? 'cinza' : pct <= 80 ? 'verde' : pct <= 100 ? 'amarelo' : pct <= 120 ? 'laranja' : 'vermelho';
  const excesso = Math.max(0, total - limite);
  const situacao = !limite ? 'fora' : total <= limite ? 'dentro' : total <= limite20 ? 'ate20' : 'acima20';
  // Quanto ainda cabe por mês até dezembro (sem contar o mês atual, se já passou).
  const mesHoje = hoje && hoje.slice(0, 4) === String(ano) ? +hoje.slice(5, 7) : hoje && hoje.slice(0, 4) > String(ano) ? 13 : 1;
  const restam = Math.max(0, 12 - mesHoje + 1), cabe = Math.max(0, limite - total);
  return { ano, limite, limite20, mensal: Math.round(T.valor / 12), meses: n, proporcional, total, pct, cor, excesso, situacao, aConfirmar: T.aConfirmar, fonte: T.fonte, F, cabe, restam, porMes: restam ? Math.floor(cabe / restam) : 0 };
}
/** O que acontece se passar do teto (Perguntão do MEI, itens 6.4 e 6.8). Texto simples, sem prometer: quem decide é o contador. */
export function seEstourar(t) {
  const a = t.ano;
  if (t.situacao === 'ate20') return `Passou ${fmt(t.excesso)} do limite, dentro da tolerância de 20%. Você continua MEI até o fim de ${a} e sai em 1º/1/${a + 1}. O excesso paga um DAS a mais, gerado na DASN-SIMEI de ${a}, em janeiro. Fale com um contador sobre a mudança para microempresa.`;
  if (t.situacao === 'acima20') return `Passou mais de 20% do limite (${fmt(t.limite20)}). Nesse caso o desenquadramento volta a 1º/1/${a}${t.proporcional ? ' (ou à data de abertura)' : ''}: os impostos do ano são recalculados como microempresa. Procure um contador logo.`;
  return `Se passar do limite até 20% (até ${fmt(t.limite20)}), você sai do MEI só em 1º/1/${a + 1} e paga um DAS sobre o excesso. Acima disso, sai com data de 1º/1/${a}.`;
}
const fmt = c => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' ');

/* ---------- MEI: DAS e DASN ---------- */
/** Valor do DAS de uma competência 'AAAA-MM' pela atividade. Ano sem tabela usa a mais recente com `aConfirmar`. */
export function das(state, ym) {
  const m = A(state).mei, R = REGRAS.das, ano = +ym.slice(0, 4), anos = Object.keys(R).filter(k => /^\d{4}$/.test(k)).map(Number).sort((a, b) => a - b);
  const usa = anos.filter(x => x <= ano).at(-1) ?? anos[0], min = R[usa].minimo, cam = m.atividade === 'caminhoneiro';
  const inss = Math.round(min * (cam ? R.inssCaminhoneiro : R.inss) / 100), icms = ['comercio', 'ambos', 'caminhoneiro'].includes(m.atividade) ? R.icms : 0, iss = ['servico', 'ambos'].includes(m.atividade) ? R.iss : 0;
  const ibscbs = ano >= 2027 ? m.ibscbs : 0;
  return { ym, inss, icms, iss, ibscbs, valor: inss + icms + iss + ibscbs, minimo: min, aConfirmar: usa !== ano, fonte: R[usa].fonte, venc: vencimentoDAS(ym), pago: m.pagos.includes(ym) };
}
/** Vencimento do DAS: dia 20 do mês seguinte à competência; sem expediente bancário, o dia útil seguinte. */
export const vencimentoDAS = ym => { const [y, m] = ym.split('-').map(Number), n = m === 12 ? [y + 1, 1] : [y, m + 1]; return vencimentoBancario(iso(n[0], n[1], 20)); };
/** Competências do MEI no ano até `ate` (a partir da abertura). */
export function competencias(state, ano, ate = `${ano}-12`) {
  const m = A(state).mei, ini = m.abertura && m.abertura > `${ano}-01` ? m.abertura : `${ano}-01`, out = [];
  if (m.abertura && m.abertura.slice(0, 4) > String(ano)) return out;
  for (let i = 1; i <= 12; i++) { const ym = `${ano}-${String(i).padStart(2, '0')}`; if (ym >= ini && ym <= ate) out.push(ym); }
  return out;
}
/** DAS em aberto até hoje (competências que já fecharam e não estão marcadas como pagas), dos 13 meses anteriores. */
export function dasAbertos(state, hoje) {
  const ym = hoje.slice(0, 7), y = +ym.slice(0, 4), out = [];
  for (const a of [y - 1, y]) for (const c of competencias(state, a)) if (c < ym && c >= `${y - 1}-${ym.slice(5)}`) { const d = das(state, c); if (!d.pago) out.push(d); }
  return out;
}
/** DASN-SIMEI do ano-base: prazo 31/05 do ano seguinte, sem prorrogação. */
export function dasn(state, anoBase) {
  const m = A(state).mei, prazo = `${anoBase + 1}-${REGRAS.dasn.dia}`, t = teto(state, anoBase);
  return { anoBase, prazo, entregue: !!m.dasn[anoBase], total: t.total, situacao: t.situacao };
}

/* ---------- Carnê-leão ---------- */
/** Rendimentos do mês por tipo: lançamentos marcados + o que a pessoa digitou. */
export function rendimentos(state, ym, S = somasAno(state, +ym.slice(0, 4))) {
  const x = A(state).carne.meses[ym] || {}, e = S[ym] || {};
  const pf = (e.pf || 0) + (x.pf || 0), aluguel = (e.aluguel || 0) + (x.aluguel || 0), exterior = (e.exterior || 0) + (x.exterior || 0);
  return { pf, aluguel, exterior, total: pf + aluguel + exterior };
}
/**
 * Imposto do carnê-leão num mês (IN RFB 1.500/2014, arts. 53 a 56): tabela progressiva mensal e redução da Lei 15.270/2025 (sobre o rendimento bruto).
 * Deduções legais: INSS pago, dependentes, pensão, livro-caixa (só sobre o trabalho de pessoa física; o que sobrar passa para os meses seguintes do ano)
 * e despesas do aluguel pagas pelo dono (IPTU, condomínio, administração). Ou o desconto simplificado, se for melhor: o app escolhe sozinho.
 * `sobraLivro`: livro-caixa que sobrou dos meses anteriores do ano. `acumulado`: imposto de meses anteriores abaixo de R$ 10.
 */
export function calculaMes({ pf = 0, aluguel = 0, exterior = 0, inss = 0, livro = 0, despAluguel = 0, pensao = 0, dependentes = 0, sobraLivro = 0, acumulado = 0 }, T) {
  const bruto = pf + aluguel + exterior, livroUsa = livro + sobraLivro, livroAbate = Math.min(pf, livroUsa), despAbate = Math.min(aluguel, despAluguel);
  const deps = dependentes * T.irrf.dependente;
  const baseLegal = Math.max(0, bruto - livroAbate - despAbate - inss - deps - pensao), baseSimp = Math.max(0, bruto - T.irrf.simplificado);
  const tL = impostoTabela(baseLegal, T), tS = impostoTabela(baseSimp, T);
  const rL = reducao(bruto, tL.valor, T), rS = reducao(bruto, tS.valor, T), vL = tL.valor - rL, vS = tS.valor - rS;
  const simp = bruto > 0 && vS < vL, imposto = simp ? vS : vL;
  const devido = imposto + acumulado, gera = devido >= REGRAS.carne.minimoDarf;
  return { bruto, pf, aluguel, exterior, metodo: simp ? 'simplificado' : 'deducoes', base: simp ? baseSimp : baseLegal, aliq: simp ? tS.aliq : tL.aliq,
    tabela: simp ? tS.valor : tL.valor, reducao: simp ? rS : rL, imposto, acumulado, devido, gera, aPagar: gera ? devido : 0, passa: gera ? 0 : devido,
    deducoes: { inss, dependentes: deps, pensao, livro: livroAbate, despAluguel: despAbate, simplificado: T.irrf.simplificado },
    outro: { metodo: simp ? 'deducoes' : 'simplificado', base: simp ? baseLegal : baseSimp, imposto: simp ? vL : vS },
    sobraLivro: livroUsa - livroAbate };
}
/** Vencimento do carnê-leão (DARF 0190): último dia útil do mês seguinte. */
export const vencimentoCarne = ym => { const [y, m] = ym.split('-').map(Number), n = m === 12 ? [y + 1, 1] : [y, m + 1]; return ultimoDiaUtil(n[0], n[1]); };
/** O ano inteiro, mês a mês, com a sobra do livro-caixa e o imposto abaixo de R$ 10 passando para o mês seguinte (até dezembro). */
export function carneAno(state, ano, ate = `${ano}-12`) {
  const a = A(state), T = tabela(ano), S = somasAno(state, ano), out = []; let sobraLivro = 0, acumulado = 0;
  for (let i = 1; i <= 12; i++) {
    const ym = `${ano}-${String(i).padStart(2, '0')}`; if (ym > ate) break;
    const x = a.carne.meses[ym] || {}, r = rendimentos(state, ym, S);
    const c = calculaMes({ pf: r.pf, aluguel: r.aluguel, exterior: r.exterior, inss: x.inss || 0, livro: x.livro || 0, despAluguel: x.despAluguel || 0, pensao: x.pensao || 0, dependentes: a.carne.dependentes, sobraLivro, acumulado }, T);
    sobraLivro = c.sobraLivro; acumulado = c.passa;
    out.push({ ym, ...c, venc: vencimentoCarne(ym), pago: a.carne.pagos.includes(ym), temDados: r.total > 0 || !!a.carne.meses[ym] });
  }
  return { ano, meses: out, provisorio: !!T.provisorio, outroAno: T.outroAno, fonte: T.irrf.fonte, total: out.reduce((s, m) => s + m.aPagar, 0), sobraNoFim: acumulado };
}
export const carneMes = (state, ym) => carneAno(state, +ym.slice(0, 4), ym).meses.at(-1);
/** Liga/desliga "paguei" (DAS ou carnê-leão). */
export function alternaPago(lista, ym) { const i = lista.indexOf(ym); if (i >= 0) { lista.splice(i, 1); return false; } lista.push(ym); lista.sort(); return true; }

/* ---------- Lembretes do aparelho ---------- */
/**
 * Avisos com data entre `de` e `ate` ('AAAA-MM-DD'): DAS (3 dias antes e no dia), carnê-leão (5 dias e 1 dia antes, só com imposto de R$ 10 ou mais),
 * DASN-SIMEI (15/05 e 30/05) e o dia de se pagar do salário seguro. Itens { tipo, data, titulo, texto, tela, tag }. Discreto: sem valores.
 */
export function lembretes(state, de, ate, { discreto = false } = {}) {
  const a = state?.autonomo, out = []; if (!a || !de || !ate) return out;
  const add = (data, tipo, titulo, texto, tag) => { if (data >= de && data <= ate && !out.some(x => x.tag === tag)) out.push({ tipo, data, titulo, texto, tela: 'autonomo', tag }); };
  const ano0 = +de.slice(0, 4) - 1, ano1 = +ate.slice(0, 4);
  if (a.perfil.mei) {
    for (let y = ano0; y <= ano1; y++) for (const ym of competencias(state, y)) {
      const d = das(state, ym); if (d.pago) continue;
      const v = discreto ? '' : `: ${fmt(d.valor)}`;
      add(somaDias(d.venc, -3), 'das', 'DAS do MEI', `O DAS vence em 3 dias${v}.`, `das-${ym}-d3`);
      add(d.venc, 'das', 'DAS do MEI', `O DAS vence hoje${v}. Gere a guia no PGMEI.`, `das-${ym}-d0`);
    }
    for (let y = ano0; y <= ano1; y++) {
      const D = dasn(state, y - 1); if (D.entregue || (a.mei.abertura && a.mei.abertura.slice(0, 4) > String(y - 1))) continue;
      add(`${y}-05-15`, 'mei', 'Declaração do MEI', `A DASN-SIMEI de ${y - 1} vence em 31/05. Não tem prorrogação.`, `dasn-${y - 1}-15`);
      add(`${y}-05-30`, 'mei', 'Declaração do MEI', `Amanhã acaba o prazo da DASN-SIMEI de ${y - 1}.`, `dasn-${y - 1}-30`);
    }
  }
  if (a.perfil.pf || a.perfil.aluguel || a.perfil.exterior) {
    for (let y = ano0; y <= ano1; y++) for (const m of carneAno(state, y).meses) {
      if (m.pago || !m.gera) continue;
      const v = discreto ? '' : ` (${fmt(m.aPagar)}, código ${REGRAS.carne.codigo})`;
      add(somaDias(m.venc, -5), 'carneleao', 'Carnê-leão', `O carnê-leão de ${nomeMes(m.ym)} vence em 5 dias${v}.`, `carne-${m.ym}-d5`);
      add(somaDias(m.venc, -1), 'carneleao', 'Carnê-leão', `O carnê-leão de ${nomeMes(m.ym)} vence amanhã${v}.`, `carne-${m.ym}-d1`);
    }
  }
  const rv = state.rendaVaria;
  if (rv?.ativo && rv.dia > 0) {
    let ym = de.slice(0, 7);
    while (ym <= ate.slice(0, 7)) {
      const ult = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate(), data = `${ym}-${String(Math.min(rv.dia, ult)).padStart(2, '0')}`;
      if (!rv.resolvidos.includes(ym)) add(data, 'salario', 'Dia de se pagar', discreto ? 'Hoje é o dia de se pagar o salário seguro.' : textoDia(state, ym), `salario-${ym}`);
      const [y, m] = ym.split('-').map(Number); ym = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
    }
  }
  return out.sort((x, y) => x.data.localeCompare(y.data));
}
const NOMES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const nomeMes = ym => `${NOMES[+ym.slice(5, 7) - 1]} de ${ym.slice(0, 4)}`;
function textoDia(state, ym) {
  let d = null; try { d = diaDePagar(state, ym); } catch { d = null; }
  if (!d) return 'Hoje é o dia de se pagar o salário seguro.';
  const base = `Dia de se pagar: ${fmt(d.salario)} para a conta pessoal`;
  return d.guardar ? `${base}; guarde ${fmt(d.guardar)} no colchão.` : d.tirar ? `${base}; tire ${fmt(d.tirar)} do colchão.` : `${base}.`;
}
