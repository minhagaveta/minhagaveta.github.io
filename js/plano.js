// Planejamento do mês e ferramentas: só cálculos, sem tela. Tudo roda no aparelho, sobre os mesmos lançamentos e centros de custo.
import { RECEITA, TRANSF, INVEST } from './state.js';
import { summary, months, typical, mesLocal } from './finance.js';
import { resumo as resumoAnual } from './anuais-calc.js';
import { separadoNoMes, centrosEssenciais } from './metas-calc.js';
import { rendaSegura } from './rendavaria-calc.js';

/* ---------- Métodos ---------- */
// grupos: [chave, nome, % sugerido ou null, ajuda, cor]. 'sobra' e 'futuro' = dinheiro para o futuro (o que não foi gasto, ou o que foi separado).
export const METODOS = {
  kakebo: {
    nome: 'Kakebo', resumo: 'Diário de gastos japonês: meta no início, quatro grupos e uma reflexão no fim do mês.',
    paraQuem: 'Quem quer entender para onde vai o dinheiro e criar o hábito de pensar antes de gastar.',
    trabalho: 2, trabalhoTxt: 'Médio: uma olhada por semana e a reflexão no fim do mês.',
    divide: 'Você define quanto quer poupar. O resto se divide em sobrevivência, opcionais, cultura e extras, sem percentual fixo.',
    grupos: [['sobrevivencia', 'Sobrevivência', null, 'Moradia, mercado, transporte, saúde', 'g1'], ['opcionais', 'Opcionais', null, 'Restaurante, delivery, compras, lazer', 'g2'], ['cultura', 'Cultura', null, 'Livros, cursos, cinema, museus', 'g3'], ['extras', 'Extras', null, 'Imprevistos e gastos fora do comum', 'g4']],
    padrao: { moradia: 'sobrevivencia', alimentacao: 'sobrevivencia', transporte: 'sobrevivencia', saude: 'sobrevivencia', impostos: 'sobrevivencia', lazer: 'opcionais', assinaturas: 'opcionais', educacao: 'cultura', outros: 'extras' }, resto: 'opcionais',
  },
  r503020: {
    nome: '50/30/20', resumo: 'Uma regra de proporção: metade para o essencial, 30% para desejos e 20% para o futuro.',
    paraQuem: 'Quem quer começar hoje com uma regra fácil de lembrar, sem cuidar de cada categoria.',
    trabalho: 1, trabalhoTxt: 'Baixo: o app compara o seu mês com a regra.',
    divide: 'Percentuais fixos da renda: 50% necessidades, 30% desejos e 20% para poupar, investir ou quitar dívidas.',
    grupos: [['necessidades', 'Necessidades', 50, 'Contas que você teria de pagar de qualquer jeito', 'g1'], ['desejos', 'Desejos', 30, 'O que melhora a vida, mas daria para cortar', 'g2'], ['sobra', 'Poupar e investir', 20, 'O que sobra das receitas depois dos gastos', 'g3']],
    padrao: { moradia: 'necessidades', alimentacao: 'necessidades', transporte: 'necessidades', saude: 'necessidades', educacao: 'necessidades', impostos: 'necessidades', lazer: 'desejos', assinaturas: 'desejos', outros: 'desejos' }, resto: 'desejos',
  },
  basezero: {
    nome: 'Base zero', resumo: 'Cada real da renda recebe um destino, inclusive a poupança, até sobrar zero para distribuir.',
    paraQuem: 'Quem tem renda previsível e quer controle total, decidindo o mês inteiro antes de ele começar.',
    trabalho: 3, trabalhoTxt: 'Alto: você distribui a renda toda no começo do mês.',
    divide: 'Renda menos os valores de cada centro de custo e da poupança tem de dar zero. Nada fica sem destino.',
    grupos: [], valores: true,
  },
  envelopes: {
    nome: 'Envelopes', resumo: 'Um limite para cada categoria. Quando o envelope esvazia, os gastos dele param até o mês seguinte.',
    paraQuem: 'Quem estoura sempre as mesmas categorias, como delivery, compras ou lazer.',
    trabalho: 2, trabalhoTxt: 'Médio: você define os limites e acompanha o que resta.',
    divide: 'Só as categorias que você escolher ganham limite. O resto da renda fica livre, sem obrigação de distribuir tudo.',
    grupos: [], valores: true,
  },
  potes: {
    nome: 'Seis potes', resumo: 'Percentuais fixos para seis objetivos: hoje, futuro, estudo, diversão e doação.',
    paraQuem: 'Quem quer equilibrar o presente e o futuro e reservar espaço para estudar, se divertir e ajudar alguém.',
    trabalho: 1, trabalhoTxt: 'Baixo: o app compara o seu mês com os seis percentuais.',
    divide: 'Percentuais fixos da renda: 55% necessidades, 10% liberdade financeira, 10% educação, 10% longo prazo, 10% diversão e 5% doação.',
    grupos: [['necessidades', 'Necessidades', 55, 'Contas do dia a dia', 'g1'], ['sobra', 'Liberdade financeira e longo prazo', 20, 'Investimentos que geram renda e reservas para metas grandes (10% + 10%)', 'g3'], ['educacao', 'Educação', 10, 'Cursos, livros, formação', 'g5'], ['diversao', 'Diversão', 10, 'Gastar sem culpa com o que dá prazer', 'g2'], ['doacao', 'Doação', 5, 'Ajudar pessoas e causas', 'g4']],
    padrao: { moradia: 'necessidades', alimentacao: 'necessidades', transporte: 'necessidades', saude: 'necessidades', impostos: 'necessidades', outros: 'necessidades', educacao: 'educacao', lazer: 'diversao', assinaturas: 'diversao' }, resto: 'necessidades',
  },
  pague: {
    nome: 'Pague-se primeiro', resumo: 'No dia do salário, uma parte vai direto para o futuro. O resto fica livre para gastar, sem planilha.',
    paraQuem: 'Quem não quer anotar cada gasto, mas quer guardar todo mês sem depender do que sobrar no fim.',
    trabalho: 1, trabalhoTxt: 'Baixo: uma transferência no dia do salário e uma olhada no que sobra.',
    divide: 'Uma porcentagem fixa da renda (20% no modelo) sai primeiro para a reserva, as caixinhas, os cofrinhos e os investimentos. O resto você gasta como quiser.',
    grupos: [['futuro', 'Para o futuro', 20, 'Separado no dia do salário: reserva, caixinhas, cofrinhos e investimentos', 'g6'], ['livre', 'Livre para gastar', 80, 'Todos os gastos do mês, sem divisão por categoria', 'g1']],
    padrao: {}, resto: 'livre',
  },
};
export const ORDEM = ['kakebo', 'r503020', 'basezero', 'envelopes', 'potes', 'pague'];
export const POUPAR = '_poupar';
export const CORES = ['g1', 'g2', 'g3', 'g4', 'g5', 'g6'];
/** Como o método divide: 'pct' (percentual da renda), 'valor' (reais por grupo) ou 'livre' (kakebo: grupos sem alvo). */
export const modoDe = k => METODOS[k].valores ? 'valor' : k === 'kakebo' ? 'livre' : 'pct';
const ehFuturo = id => id === 'sobra' || id === 'futuro';
export { normalizaPersonal, separadoNoMes } from './metas-calc.js';

/** Método em uso. "Pague-se primeiro" fica em planCustom.metodo, porque state.js só guarda os cinco métodos antigos em plan.method. */
export const metodoAtual = state => state.planCustom?.metodo === 'pague' ? 'pague' : state.plan.method;
/** Troca o método em uso. */
export function usarMetodo(state, k) {
  if (!METODOS[k]) return;
  state.planCustom ||= { metodo: '', m: {}, pague: { dia: 0 } };
  if (k === 'pague') state.planCustom.metodo = 'pague'; else { state.planCustom.metodo = ''; state.plan.method = k; }
}

/* ---------- Personalização ---------- */
/** Personalização salva para o método, ou null quando usa o modelo original. */
export const personal = (state, k) => state.planCustom?.m?.[k] || null;
/** Grupos do modelo original, no formato da personalização. Nos métodos de valores, cada centro com valor vira um grupo (id = centro). */
export function gruposModelo(state, k) {
  const m = METODOS[k];
  if (!m.valores) return m.grupos.map(([id, nome, pct, ajuda, cor]) => ({ id, nome, ajuda, cor, pct: k === 'kakebo' ? null : pct, valor: 0, futuro: ehFuturo(id) }));
  const vals = state.plan.amounts[k] || {}, cs = state.centers.filter(c => k === 'basezero' || vals[c.id] > 0);
  const gs = cs.map((c, i) => ({ id: c.id, nome: c.name, ajuda: '', cor: CORES[i % 6], pct: null, valor: vals[c.id] || 0, futuro: false }));
  if (k === 'basezero') gs.push({ id: 'poupar', nome: 'Poupar e investir', ajuda: 'O que você decide guardar no começo do mês', cor: 'g6', pct: null, valor: vals[POUPAR] || 0, futuro: true });
  return gs;
}
/** Grupos em uso: os personalizados ou os do modelo. */
export const grupos = (state, k) => personal(state, k)?.grupos || gruposModelo(state, k);
const copia = d => JSON.parse(JSON.stringify(d));
/** Rascunho para começar a personalizar: o que está em uso, com o grupo de cada centro escrito por extenso. */
export function rascunho(state, k) {
  const c = personal(state, k); if (c) return copia(c);
  const gs = gruposModelo(state, k), maps = {};
  if (modoDe(k) === 'valor') { for (const g of gs) if (!g.futuro) maps[g.id] = g.id; }
  else for (const c of state.centers) maps[c.id] = grupoDe(state, k, c.id);
  return { grupos: gs, maps, resto: modoDe(k) === 'valor' ? '' : METODOS[k].resto };
}
const novoGid = (d, nome) => { const base = String(nome || 'grupo').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'grupo'; let id = 'p-' + base, n = 2; while (d.grupos.some(g => g.id === id)) id = `p-${base}-${n++}`; return id; };
const acha = (d, id) => { const g = d.grupos.find(g => g.id === id); if (!g) throw new Error('Grupo não encontrado.'); return g; };
const pct1 = v => Math.round(v * 10) / 10;
/** Operações do editor. Todas recebem um rascunho e devolvem outro (o original não muda). */
export const op = {
  renomear(d, id, nome) { const n = copia(d), g = acha(n, id), t = String(nome || '').trim().slice(0, 40); if (!t) throw new Error('Dê um nome ao grupo.'); g.nome = t; return n; },
  pct(d, id, v) { const n = copia(d), g = acha(n, id); if (!(typeof v === 'number' && v >= 0 && v <= 100)) throw new Error('A porcentagem vai de 0 a 100.'); g.pct = pct1(v); return n; },
  valor(d, id, v) { const n = copia(d), g = acha(n, id); if (!(Number.isSafeInteger(v) && v >= 0)) throw new Error('Informe um valor como 1.250,00.'); g.valor = v; return n; },
  cor(d, id, cor) { const n = copia(d); acha(n, id).cor = CORES.includes(cor) ? cor : 'g1'; return n; },
  /** Grupo novo. centros: os que passam a entrar nele (só nos grupos de gasto). */
  novo(d, { nome, pct = 0, valor = 0, futuro = false, cor, centros = [], apos = '' }, k) {
    const n = copia(d), t = String(nome || '').trim().slice(0, 40); if (!t) throw new Error('Dê um nome ao grupo.');
    if (n.grupos.length >= 12) throw new Error('O limite é de 12 grupos.');
    const id = novoGid(n, t), modo = modoDe(k), usadas = new Set(n.grupos.map(g => g.cor));
    const g = { id, nome: t, ajuda: '', cor: CORES.includes(cor) ? cor : CORES.find(c => !usadas.has(c)) || CORES[n.grupos.length % 6], pct: modo === 'pct' ? pct1(pct) : null, valor: modo === 'valor' ? valor : 0, futuro: !!futuro };
    // Fica logo depois do grupo de origem (ao separar) ou junto dos do mesmo tipo: gastos antes do futuro.
    const i = apos ? n.grupos.findIndex(x => x.id === apos) + 1 : futuro ? n.grupos.length : (n.grupos.findIndex(x => x.futuro) + 1 || n.grupos.length + 1) - 1;
    n.grupos.splice(i, 0, g);
    if (!futuro) for (const c of centros) n.maps[c] = id;
    return n;
  },
  /** Junta b dentro de a: a fica com o nome (ou o novo nome), soma os percentuais e os valores e recebe os centros de b. */
  juntar(d, a, b, nome) {
    if (a === b) throw new Error('Escolha dois grupos diferentes.');
    const n = copia(d), ga = acha(n, a), gb = acha(n, b);
    if (ga.futuro !== gb.futuro) throw new Error('Junte grupos do mesmo tipo: gastos com gastos, futuro com futuro.');
    if (ga.pct != null) ga.pct = pct1((ga.pct || 0) + (gb.pct || 0)); ga.valor += gb.valor;
    if (nome && String(nome).trim()) ga.nome = String(nome).trim().slice(0, 40);
    for (const [c, g] of Object.entries(n.maps)) if (g === b) n.maps[c] = a;
    if (n.resto === b) n.resto = a;
    n.grupos = n.grupos.filter(g => g.id !== b); return n;
  },
  /** Separa um grupo em dois: o novo leva parte do percentual (ou do valor) e os centros escolhidos. */
  separar(d, id, { nome, pct = 0, valor = 0, centros = [] }, k) {
    const n0 = copia(d), g = acha(n0, id), modo = modoDe(k);
    if (modo === 'pct' && pct > (g.pct || 0)) throw new Error(`${g.nome} tem ${g.pct}%. O novo grupo pode levar até isso.`);
    if (modo === 'valor' && valor > g.valor) throw new Error('O novo grupo não pode levar mais do que o valor do grupo original.');
    const dentro = new Set(Object.entries(n0.maps).filter(([, x]) => x === id).map(([c]) => c));
    if (centros.some(c => !dentro.has(c))) throw new Error('Escolha só centros que hoje estão neste grupo.');
    if (!g.futuro && dentro.size && centros.length >= dentro.size) throw new Error('Deixe pelo menos um centro no grupo original. Para mudar tudo de lugar, renomeie o grupo.');
    const n = op.novo(n0, { nome, pct, valor, futuro: g.futuro, centros, apos: id }, k), orig = acha(n, id);
    if (modo === 'pct') orig.pct = pct1((orig.pct || 0) - pct); if (modo === 'valor') orig.valor -= valor;
    return n;
  },
  /** Tira um grupo (métodos de valores): os centros dele ficam sem grupo, ou vão para `destino`. */
  excluir(d, id, destino = '') {
    const n = copia(d); acha(n, id);
    if (n.grupos.filter(g => !g.futuro && g.id !== id).length === 0 && !acha(n, id).futuro) throw new Error('Deixe pelo menos um grupo.');
    for (const [c, g] of Object.entries(n.maps)) if (g === id) { if (destino) n.maps[c] = destino; else delete n.maps[c]; }
    if (n.resto === id) n.resto = destino || n.grupos.find(g => !g.futuro && g.id !== id)?.id || '';
    n.grupos = n.grupos.filter(g => g.id !== id); return n;
  },
  mapear(d, centro, id) { const n = copia(d); if (id) { acha(n, id); n.maps[centro] = id; } else delete n.maps[centro]; return n; },
};
/** Soma dos percentuais e o que falta (ou passa) para 100%. */
export function confereSoma(d) {
  const soma = pct1(d.grupos.reduce((s, g) => s + (g.pct || 0), 0));
  return { soma, falta: pct1(100 - soma), ok: Math.abs(100 - soma) < 0.05 };
}
/** Problemas que impedem salvar (avisos de soma ficam de fora: dá para salvar e ajustar depois). */
export function problemas(d, k) {
  const out = [], modo = modoDe(k), gasto = d.grupos.filter(g => !g.futuro);
  if (!d.grupos.length) out.push('Crie pelo menos um grupo.');
  if (modo !== 'valor' && !gasto.length) out.push('Deixe pelo menos um grupo de gastos.');
  const nomes = d.grupos.map(g => g.nome.trim().toLowerCase()); if (new Set(nomes).size < nomes.length) out.push('Há dois grupos com o mesmo nome.');
  if (d.grupos.some(g => !g.nome.trim())) out.push('Todo grupo precisa de nome.');
  return out;
}
/** O que muda em relação ao que está em uso, em frases curtas, para a prévia. */
export function diferencas(antes, depois, centros = []) {
  const out = [], A = new Map(antes.grupos.map(g => [g.id, g])), nomeC = Object.fromEntries(centros.map(c => [c.id, c.name]));
  const nomeG = (d, id) => d.grupos.find(g => g.id === id)?.nome || 'nenhum grupo';
  for (const g of depois.grupos) {
    const a = A.get(g.id);
    if (!a) { out.push(`Novo grupo: ${g.nome}${g.pct != null ? ` (${g.pct}%)` : ''}.`); continue; }
    if (a.nome !== g.nome) out.push(`${a.nome} passa a se chamar ${g.nome}.`);
    if (a.pct != null && g.pct != null && a.pct !== g.pct) out.push(`${g.nome}: de ${a.pct}% para ${g.pct}%.`);
    if (a.valor !== g.valor && (a.valor || g.valor)) out.push(`${g.nome}: valor de ${(a.valor / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} para ${(g.valor / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}.`);
    if (a.cor !== g.cor) out.push(`${g.nome} mudou de cor.`);
  }
  for (const a of antes.grupos) if (!depois.grupos.some(g => g.id === a.id)) { const para = Object.entries(antes.maps).find(([c, g]) => g === a.id && depois.maps[c]); out.push(para ? `${a.nome} foi juntado a ${nomeG(depois, depois.maps[para[0]])}.` : `${a.nome} sai do plano.`); }
  for (const c of new Set([...Object.keys(antes.maps), ...Object.keys(depois.maps)])) {
    const x = antes.maps[c], y = depois.maps[c]; if (x === y) continue;
    if (x && y && !depois.grupos.some(g => g.id === x)) continue; // já contado na junção
    out.push(`${nomeC[c] || c}: de ${x ? nomeG(antes, x) : 'nenhum grupo'} para ${y ? nomeG(depois, y) : 'nenhum grupo'}.`);
  }
  return out;
}
/** Grava o rascunho e mantém plan.maps com os centros que estão em grupos do modelo original (eles valem se a pessoa voltar ao original). */
export function salvaPersonal(state, k, d) {
  const err = problemas(d, k); if (err.length) throw new Error(err[0]);
  state.planCustom ||= { metodo: '', m: {}, pague: { dia: 0 } };
  state.planCustom.m[k] = copia(d);
  if (modoDe(k) !== 'valor' && k !== 'pague') { const orig = new Set(METODOS[k].grupos.map(g => g[0]).filter(g => !ehFuturo(g))); state.plan.maps[k] = Object.fromEntries(Object.entries(d.maps).filter(([, g]) => orig.has(g))); }
}
/** Volta ao modelo original: apaga só a personalização. Os valores e as escolhas do modelo continuam onde estavam. */
export function voltaOriginal(state, k) { if (state.planCustom?.m) delete state.planCustom.m[k]; }

/** Grupo de cada centro no método, com o padrão para os centros que a pessoa não mexeu. Nos envelopes personalizados, null = fora dos envelopes. */
export function grupoDe(state, metodo, centro) {
  const m = METODOS[metodo], c = personal(state, metodo);
  if (c) {
    const ok = new Set(c.grupos.filter(g => !g.futuro).map(g => g.id)), esc = c.maps[centro];
    if (ok.has(esc)) return esc; if (m.valores) return null;
    return ok.has(m.padrao?.[centro]) ? m.padrao[centro] : ok.has(c.resto) ? c.resto : [...ok][0];
  }
  const esc = state.plan.maps[metodo]?.[centro];
  if (!m.grupos.length) return null;
  const ok = new Set(m.grupos.map(g => g[0]).filter(g => !ehFuturo(g)));
  return ok.has(esc) ? esc : ok.has(m.padrao[centro]) ? m.padrao[centro] : m.resto;
}

/**
 * Renda usada no plano: a informada, senão o salário seguro ("Minha renda muda todo mês", tela Autônomo e MEI),
 * senão as receitas do mês, senão a mediana dos últimos meses.
 */
export function rendaBase(state, ym) {
  if (state.plan.income > 0) return { valor: state.plan.income, origem: 'informada' };
  const sg = rendaSegura(state, ym); if (sg > 0) return { valor: sg, origem: 'segura' };
  const r = summary(state, ym).income; if (r > 0) return { valor: r, origem: 'mes' };
  const t = typical(state).income; if (t > 0) return { valor: t, origem: 'tipica' };
  return { valor: 0, origem: 'nenhuma' };
}

/** Rótulo da origem da renda, para "Renda considerada: R$ X (…)". */
export const ORIGEM_RENDA = { informada: 'informada por você', segura: 'salário seguro', mes: 'receitas do mês', tipica: 'média dos últimos meses', nenhuma: 'sem receitas ainda' };
/** Gasto do trabalho (renda que varia): centros e contas que a pessoa marcou como do trabalho. Só conta com o salário seguro em uso. */
const trabalhoDoPlano = state => { const rv = state.rendaVaria; if (!rv?.ativo || state.plan.income > 0 || !(rv.centrosNegocio?.length || rv.contasNegocio?.length) || !(rendaSegura(state) > 0)) return null; const cs = new Set(rv.centrosNegocio), ct = new Set(rv.contasNegocio); return t => cs.has(t.cat) || (!!t.account && ct.has(t.account)); };
/**
 * O mês em números para o plano. Com o salário seguro em uso, os gastos do trabalho saem do gasto pessoal e das receitas
 * (já estão descontados do salário seguro). Assim a sobra do mês não muda e o plano compara só os gastos da casa.
 */
export function resumoDoPlano(state, ym) {
  const sm = summary(state, ym), eh = trabalhoDoPlano(state); if (!eh) return sm;
  const r = { ...sm, byCenter: { ...sm.byCenter } }; let n = 0;
  for (const t of state.tx) if (t.date.startsWith(ym) && t.cat !== RECEITA && t.cat !== TRANSF && t.cat !== INVEST && eh(t)) { n -= t.amount; r.byCenter[t.cat] = (r.byCenter[t.cat] || 0) + t.amount; if (!r.byCenter[t.cat]) delete r.byCenter[t.cat]; }
  r.spend -= n; r.income -= n; r.trabalho = n; r.surplus = r.income - r.spend; return r;
}

/* ---------- Modo crise (Se eu perder o emprego) ---------- */
// Quem liga e desliga é a tela "Se eu perder o emprego" (chave pouso). O plano só lê: com o modo crise ligado, mostra só o essencial
// (limite de cada centro essencial = mediana dos últimos meses) e o que foi gasto fora dele. O método e a personalização continuam guardados.
export const emCrise = state => state?.pouso?.crise?.ativo === true;
/** Desliga o modo crise. Só muda state.pouso.crise.ativo: o plano anterior volta como estava. */
export function desligaCrise(state) { if (state?.pouso?.crise) state.pouso.crise.ativo = false; }
/** Plano do mês no modo crise: essenciais com limite, mínimos das dívidas e o que saiu fora do essencial. */
export function planoCrise(state, ym, hoje = mesLocal()) {
  let ess = []; try { ess = centrosEssenciais(state); } catch { ess = []; }
  const sug = sugestaoPorCentro(state, hoje), sm = resumoDoPlano(state, ym), renda = rendaBase(state, ym), nome = Object.fromEntries(state.centers.map(c => [c.id, c.name])), E = new Set(ess);
  const linhas = ess.map(c => ({ chave: c, nome: nome[c] || c, alvo: sug[c] || 0, real: sm.byCenter[c] || 0 }));
  const fora = Object.entries(sm.byCenter).filter(([c, v]) => !E.has(c) && v > 0).map(([c, v]) => ({ chave: c, nome: nome[c] || c, real: v })).sort((a, b) => b.real - a.real);
  const dividas = (state.tools?.debts || []).filter(d => d.balance > 0 && !d.quitada).reduce((s, d) => s + (d.min || 0), 0);
  const essencial = linhas.reduce((s, l) => s + l.alvo, 0), gastoEss = linhas.reduce((s, l) => s + l.real, 0), foraTotal = fora.reduce((s, l) => s + l.real, 0);
  return { ativo: true, desde: state.pouso?.crise?.desde || '', renda, linhas, fora, foraTotal, essencial, gastoEss, dividas, total: essencial + dividas, gasto: sm.spend, resta: essencial - gastoEss, semHistorico: !Object.keys(sug).length };
}

/** Semanas do mês: 1–7, 8–14, 15–21, 22–28 e 29 em diante. */
export const semanaDoMes = iso => Math.min(3, Math.floor((+iso.slice(8, 10) - 1) / 7));
export const SEMANAS = ['Dias 1 a 7', 'Dias 8 a 14', 'Dias 15 a 21', 'Dia 22 ao fim'];

/**
 * Caixinhas das despesas do ano no mês: quanto guardar (pelo cálculo da tela Despesas do ano) e quanto já foi guardado.
 * O alvo só vale do mês atual em diante; num mês que passou, conta o que foi guardado.
 */
export function caixinhasDoMes(state, ym, hoje = mesLocal()) {
  const a = state.anuais; if (!a?.list?.length) return { porMes: 0, agora: 0, guardado: 0, n: 0, alvo: 0 };
  // O alvo do mês não pode cair conforme a pessoa guarda: calcula como se os depósitos deste mês ainda não tivessem sido feitos.
  const doMes = d => d.value > 0 && d.date.startsWith(ym), R = resumoAnual(a.list.map(x => ({ ...x, deps: x.deps.filter(d => !doMes(d)) })), ym, a.incluiMes), guardado = a.list.reduce((s, x) => s + x.deps.filter(doMes).reduce((t, d) => t + d.value, 0), 0);
  const alvo = ym >= hoje ? R.porMes + R.agora : guardado;
  return { porMes: R.porMes, agora: R.agora, guardado, n: a.list.length, alvo };
}

/** Mês planejado: valores por grupo (ou por centro, nos métodos de valores) comparados ao que aconteceu. */
export function planoDoMes(state, ym, metodo = metodoAtual(state)) {
  const m = METODOS[metodo], sm = resumoDoPlano(state, ym), renda = rendaBase(state, ym), meta = state.plan.save, c = personal(state, metodo), modo = modoDe(metodo);
  const out = { metodo, renda, gasto: sm.spend, sobra: sm.income - sm.spend, receitas: sm.income, investido: sm.invested, linhas: [], semanas: null, personalizado: !!c, caixinhas: caixinhasDoMes(state, ym), crise: emCrise(state) ? planoCrise(state, ym) : null, ...(sm.trabalho && { trabalho: sm.trabalho }) };
  if (modo !== 'valor') {
    const gs = grupos(state, metodo), gasto = {}; for (const [k, v] of Object.entries(sm.byCenter)) { const g = grupoDe(state, metodo, k); gasto[g] = (gasto[g] || 0) + v; }
    const livre = metodo === 'kakebo' ? Math.max(0, renda.valor - meta) : 0;
    // Futuro: o que sobrou das receitas (no pague-se primeiro, o que foi separado no mês), dividido entre os grupos de futuro pela porcentagem de cada um.
    const sep = metodo === 'pague' ? separadoNoMes(state, ym) : null, base = sep ? sep.total : Math.max(0, sm.income - sm.spend);
    const fut = gs.filter(g => g.futuro), peso = fut.reduce((s, g) => s + (g.pct || 0), 0); let resto = base;
    const parte = (g, i) => { if (i === fut.length - 1) return resto; const v = Math.round(base * (peso ? (g.pct || 0) / peso : 1 / fut.length)); resto -= v; return v; };
    out.linhas = gs.map(g => {
      const real = g.futuro ? parte(g, fut.indexOf(g)) : gasto[g.id] || 0, alvo = g.pct != null ? Math.round(renda.valor * g.pct / 100) : null;
      return { chave: g.id, nome: g.nome, ajuda: g.ajuda, pct: g.pct, alvo, real, realPct: renda.valor > 0 ? real / renda.valor * 100 : 0, sobra: g.futuro, cor: g.cor, centros: state.centers.filter(x => grupoDe(state, metodo, x.id) === g.id).map(x => x.id) };
    });
    if (modo === 'pct') { const s = confereSoma({ grupos: gs }); out.soma = s.soma; out.futuroPct = pct1(fut.reduce((t, g) => t + (g.pct || 0), 0)); out.futuroAlvo = out.linhas.filter(l => l.sobra).reduce((t, l) => t + (l.alvo || 0), 0); }
    if (sep) { out.separado = sep; out.alvoSeparar = out.futuroAlvo; out.livre = Math.max(0, renda.valor - Math.max(out.futuroAlvo, sep.total)); out.resta = out.livre - sm.spend; out.dia = state.planCustom?.pague?.dia || 0; }
    if (metodo === 'kakebo') {
      out.meta = meta; out.disponivel = livre; out.resta = livre - sm.spend;
      out.semanas = SEMANAS.map(() => Object.fromEntries(gs.map(g => [g.id, 0])));
      const eh = trabalhoDoPlano(state);
      for (const t of state.tx) if (t.date.startsWith(ym) && t.cat !== RECEITA && t.cat !== TRANSF && t.cat !== INVEST && !(eh && eh(t))) out.semanas[semanaDoMes(t.date)][grupoDe(state, metodo, t.cat)] -= t.amount;
    }
  } else if (c) {
    // Envelopes e base zero personalizados: cada grupo junta um ou mais centros e tem um valor.
    const gasto = {}, soltos = {}; let fora = 0;
    for (const [k, v] of Object.entries(sm.byCenter)) { const g = grupoDe(state, metodo, k); if (g) gasto[g] = (gasto[g] || 0) + v; else if (metodo === 'basezero') soltos[k] = v; else fora += v; }
    const fut = c.grupos.filter(g => g.futuro), sobra = Math.max(0, sm.income - sm.spend), peso = fut.reduce((s, g) => s + g.valor, 0);
    out.linhas = [...c.grupos.filter(g => !g.futuro).map(g => ({ chave: g.id, nome: g.nome, ajuda: g.ajuda, alvo: g.valor, real: gasto[g.id] || 0, cor: g.cor, centros: state.centers.filter(x => grupoDe(state, metodo, x.id) === g.id).map(x => x.id) })),
      ...Object.entries(soltos).map(([k, v]) => ({ chave: k, nome: state.centers.find(x => x.id === k)?.name || k, alvo: 0, real: v, solto: true }))];
    out.planejado = out.linhas.reduce((s, l) => s + l.alvo, 0);
    if (metodo === 'basezero') {
      out.futuros = fut.map(g => ({ chave: g.id, nome: g.nome, ajuda: g.ajuda, alvo: g.valor, real: peso ? Math.round(sobra * g.valor / peso) : Math.round(sobra / fut.length), cor: g.cor }));
      out.poupar = peso; out.planejado += out.poupar + out.caixinhas.alvo; out.falta = renda.valor - out.planejado; out.poupado = sobra;
    } else out.fora = fora;
  } else {
    const vals = state.plan.amounts[metodo] || {};
    const centros = state.centers.filter(c => metodo === 'basezero' || vals[c.id] > 0);
    out.linhas = centros.map(c => ({ chave: c.id, nome: c.name, alvo: vals[c.id] || 0, real: sm.byCenter[c.id] || 0 }));
    out.planejado = out.linhas.reduce((s, l) => s + l.alvo, 0);
    if (metodo === 'basezero') { out.poupar = vals[POUPAR] || 0; out.planejado += out.poupar + out.caixinhas.alvo; out.falta = renda.valor - out.planejado; out.poupado = Math.max(0, sm.income - sm.spend); }
    else out.fora = Object.entries(sm.byCenter).filter(([c]) => !(vals[c] > 0)).reduce((s, [, v]) => s + v, 0);
  }
  return out;
}

/** Sugestão de valor por centro: mediana dos últimos meses fechados, arredondada para cima em R$ 10. */
export function sugestaoPorCentro(state, hoje = mesLocal()) {
  const fech = months(state).filter(m => m < hoje), uso = (fech.length ? fech : months(state)).slice(-6), r = {};
  for (const c of state.centers) {
    const v = uso.map(m => summary(state, m).byCenter[c.id] || 0).sort((a, b) => a - b), k = v.length >> 1;
    const med = !v.length ? 0 : v.length % 2 ? v[k] : (v[k - 1] + v[k]) / 2;
    if (med > 0) r[c.id] = Math.ceil(med / 1000) * 1000;
  }
  return r;
}

/** Recomendação pela dor principal, para quem não sabe qual método escolher. */
export const DORES = [
  ['kakebo', 'Não sei para onde vai o meu dinheiro'], ['r503020', 'Quero uma regra simples para começar já'],
  ['envelopes', 'Sempre estouro as mesmas categorias'], ['basezero', 'Quero planejar cada real do mês'], ['potes', 'Quero pensar no futuro sem largar o presente'],
  ['pague', 'Quero guardar primeiro e gastar o resto sem planilha'],
];

/* ---------- Dívidas: bola de neve e avalanche ---------- */
/**
 * Simula a quitação mês a mês com pagamento total constante (mínimos + extra). O que sobra vai para a dívida-alvo:
 * bola de neve = menor saldo primeiro; avalanche = maior juro primeiro. Quando uma dívida acaba, a parcela dela vai para a próxima.
 * Juros em centésimos de ponto percentual ao mês (299 = 2,99% a.m.).
 */
export function simulaDividas(dividas, extra, modo, limite = 600) {
  const ds = dividas.filter(d => d.balance > 0).map(d => ({ ...d, saldo: d.balance, fim: 0, jurosPagos: 0 }));
  if (!ds.length) return { ok: true, meses: 0, juros: 0, ordem: [], total: 0 };
  const orcamento = ds.reduce((s, d) => s + d.min, 0) + Math.max(0, extra);
  let mes = 0, juros = 0, pago = 0;
  const alvo = () => ds.filter(d => d.saldo > 0).sort(modo === 'avalanche' ? (a, b) => b.rate - a.rate || a.saldo - b.saldo : (a, b) => a.saldo - b.saldo || b.rate - a.rate);
  while (ds.some(d => d.saldo > 0) && mes < limite) {
    mes++;
    for (const d of ds) if (d.saldo > 0) { const j = Math.round(d.saldo * d.rate / 10000); d.saldo += j; d.jurosPagos += j; juros += j; }
    let resto = orcamento;
    for (const d of ds) if (d.saldo > 0) { const p = Math.min(d.min, d.saldo, resto); d.saldo -= p; resto -= p; pago += p; }
    for (const d of alvo()) { if (resto <= 0) break; const p = Math.min(d.saldo, resto); d.saldo -= p; resto -= p; pago += p; }
    for (const d of ds) if (d.saldo <= 0 && !d.fim) d.fim = mes;
  }
  const ok = ds.every(d => d.saldo <= 0);
  return { ok, meses: ok ? mes : null, juros, total: pago, ordem: [...ds].sort((a, b) => (a.fim || 1e9) - (b.fim || 1e9)).map(d => ({ id: d.id, nome: d.name, mes: d.fim || null, juros: d.jurosPagos })) };
}
/** Juros do primeiro mês maiores que a parcela mínima: a dívida cresce mesmo pagando o mínimo. */
export const minimoInsuficiente = d => d.balance > 0 && Math.round(d.balance * d.rate / 10000) >= d.min;

/* ---------- Desafio das 52 semanas ---------- */
export const valorSemana = (base, n, invertido) => base * (invertido ? 53 - n : n);
export const TOTAL_52 = 1378; // 1 + 2 + … + 52
export function desafio(d, hoje = new Date()) {
  const feitas = new Set(d.done), guardado = [...feitas].reduce((s, n) => s + valorSemana(d.base, n, d.reverse), 0), total = d.base * TOTAL_52;
  let atual = null; if (d.start) { const ini = new Date(d.start + 'T12:00:00'), dias = Math.floor((hoje - ini) / 864e5); atual = dias < 0 ? 0 : Math.min(52, Math.floor(dias / 7) + 1); }
  const atrasadas = atual ? Array.from({ length: atual }, (_, i) => i + 1).filter(n => !feitas.has(n)).length : 0;
  return { guardado, total, falta: total - guardado, feitas: feitas.size, atual, atrasadas };
}

/* ---------- Contas a vencer ---------- */
const ultimoDia = ym => new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0).getDate();
const somaMes = (ym, n) => { const d = new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const diasEntre = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);
export const hojeLocal = (d = new Date()) => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
/** Próximo vencimento de cada conta e a situação dela hoje. Mensal: o mês atual, ou o seguinte se já foi paga. */
export function vencimentos(bills, hoje = hojeLocal()) {
  const ym = hoje.slice(0, 7);
  return bills.map(b => {
    let ref = ym, due;
    if (b.kind === 'unica') { due = b.date; ref = due.slice(0, 7); }
    else { if (b.paid.includes(ym)) ref = somaMes(ym, 1); due = `${ref}-${String(Math.min(b.day, ultimoDia(ref))).padStart(2, '0')}`; }
    const pago = b.paid.includes(ref), dias = diasEntre(hoje, due);
    const estado = pago ? 'paga' : dias < 0 ? 'atrasada' : dias === 0 ? 'hoje' : dias <= 5 ? 'breve' : 'futura';
    return { bill: b, due, ref, dias, estado };
  }).sort((a, b) => ({ atrasada: 0, hoje: 1, breve: 2, futura: 3, paga: 4 })[a.estado] - ({ atrasada: 0, hoje: 1, breve: 2, futura: 3, paga: 4 })[b.estado] || a.due.localeCompare(b.due));
}
/** Link para criar o lembrete no Google Agenda (repete todo mês nas contas mensais). Só o nome da conta vai no link. */
export function linkAgenda(b, due) {
  const d = due.replace(/-/g, ''), fim = hojeLocal(new Date(new Date(due + 'T12:00:00').getTime() + 864e5)).replace(/-/g, '');
  const p = new URLSearchParams({ action: 'TEMPLATE', text: `Vence: ${b.name}`, dates: `${d}/${fim}`, details: 'Lembrete criado pela Gaveta.' });
  if (b.kind === 'mensal') p.set('recur', b.day > 28 ? 'RRULE:FREQ=MONTHLY;BYMONTHDAY=-1' : `RRULE:FREQ=MONTHLY;BYMONTHDAY=${b.day}`);
  return 'https://calendar.google.com/calendar/render?' + p;
}

/* ---------- Lançar falando ---------- */
const NUM = /(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+|\d+)(?:[.,](\d{1,2}))?(?:\s*(mil))?(?:\s*(?:reais|real|conto|contos|pila))?(?:\s*e\s*(\d{1,2})\s*centavos)?/i;
const ENTRADA = /\b(recebi|ganhei|entrou|entraram|caiu|ca[ií]ram|depositaram|sal[aá]rio|reembolso|vendi)\b/i;
const VAZIAS = new Set('eu gastei gastou paguei pagou comprei comprou recebi ganhei entrou entraram caiu cairam caíram depositaram vendi hoje ontem anteontem de do da dos das no na nos nas em com um uma uns umas o a os as reais real conto contos pila centavos e pra para por mais foi foram mil r$ meu minha'.split(' '));
/** Transforma uma frase falada em lançamentos: "gastei 68 no mercado e recebi 1.275 de um freela". */
export function lerFala(texto, hoje = hojeLocal()) {
  const ontem = hojeLocal(new Date(new Date(hoje + 'T12:00:00').getTime() - 864e5)), antes = hojeLocal(new Date(new Date(hoje + 'T12:00:00').getTime() - 2 * 864e5));
  const partes = String(texto).replace(/\s+/g, ' ').split(/[;\n]|,(?!\d)|\.(?!\d)|\s+e\s+(?=(?:gastei|paguei|comprei|recebi|ganhei|entrou|caiu|depositaram|vendi|mais|tamb[eé]m|hoje|ontem)\b)|\s+e\s+(?=(?:r\$\s*)?\d)(?!\d{1,2}\s*centavos)/i).map(x => x.trim()).filter(Boolean);
  const out = []; let dirAnterior = 'out', dataAnterior = hoje;
  for (const p of partes) {
    const m = p.match(NUM); if (!m) continue;
    let v = +m[1].replace(/\./g, '') * 100 + (m[2] ? +m[2].padEnd(2, '0') : 0); if (m[3]) v *= 1000; if (m[4]) v += +m[4];
    if (!(v > 0)) continue;
    const dir = ENTRADA.test(p) ? 'in' : /\b(gastei|paguei|comprei|gastou|pagou)\b/i.test(p) ? 'out' : dirAnterior; dirAnterior = dir;
    const date = /\banteontem\b/i.test(p) ? antes : /\bontem\b/i.test(p) ? ontem : /\bhoje\b/i.test(p) ? hoje : dataAnterior; dataAnterior = date;
    const palavras = p.replace(m[0], ' ').toLowerCase().replace(/[^\p{L}\d\s]/gu, ' ').split(/\s+/).filter(w => w && !VAZIAS.has(w));
    const desc = palavras.join(' ').replace(/^./, c => c.toUpperCase()) || (dir === 'in' ? 'Entrada' : 'Gasto');
    out.push({ date, desc, amount: dir === 'in' ? v : -v });
  }
  return out;
}
