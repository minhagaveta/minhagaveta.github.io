// Conferir holerite e FGTS: refaz o INSS, o imposto de renda, o vale-transporte e o FGTS do mês com as contas de clt-calc.js,
// diz se bateu e o motivo provável quando não bate, e procura o depósito no extrato do FGTS pela competência.
// Puro (sem DOM), testável no Node. Valores em CENTAVOS. O texto colado só é lido: nada dele é guardado.
import { plain } from './parsers.js';
import { valores } from './colar-calc.js';
import { proximoDiaUtil } from './datas-calc.js';
import { inss, irrf, tabela, TABELAS } from './clt-calc.js';

export const MAX_TEXTO = 30000;
/** Tolerâncias: até R$ 0,05 "confere"; até R$ 1,00 "arredondamento"; acima disso "não bateu". */
export const TOL_OK = 5, TOL_ARRED = 100;
export const TIPOS = {
  mensal: 'Salário do mês',
  decimo1: '1ª parcela do 13º',
  decimo2: '2ª parcela do 13º',
  ferias: 'Mês com férias',
};
export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MES_CURTO = { jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12 };
const r = Math.round, abs = Math.abs, pos = v => Math.max(0, v);
const brl = c => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' ');
const nomeMes = ym => MESES[+ym.slice(5, 7) - 1];
export const somaMes = (ym, n) => { const t = +ym.slice(0, 4) * 12 + +ym.slice(5, 7) - 1 + n; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`; };
export const hojeLocal = (d = new Date()) => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);

/* ---------- Ler o texto do holerite ---------- */
// Campos do rodapé (bases e FGTS do mês) e das linhas de proventos e descontos. A ordem importa: o primeiro que casar vale.
const RODAPE = [
  ['baseInss', /sal(ario|\.)?\s*(de\s*)?contr|base\s*(de\s*)?(calc(ulo)?\.?\s*)?(do\s*)?inss|contrib(uicao)?\.?\s*inss/],
  ['baseFgts', /base\s*(de\s*)?(calc(ulo)?\.?\s*)?(do\s*)?f\.?\s?g\.?\s?t\.?\s?s/],
  ['fgtsMes', /f\.?\s?g\.?\s?t\.?\s?s\.?\s*(do\s*)?mes|deposito\s*(do\s*)?fgts|fgts\s*(depositado|recolhido)/],
  ['baseIrrf', /base\s*(de\s*)?(calc(ulo)?\.?\s*)?(do\s*)?(irrf|i\.?\s?r\.?\s?r?\.?\s?f?\b|imposto)/],
  ['faixaIrrf', /faixa\s*(do\s*)?(irrf|ir\b)/],
  ['salarioBase', /sal(ario|\.)?\s*base/],
  ['totalVenc', /total\s*(de\s*)?(vencimentos|proventos|bruto)/],
  ['totalDesc', /total\s*(de\s*)?descontos/],
  ['liquido', /(valor\s*)?liquido(\s*a\s*receber)?/],
];
const LINHAS = [
  ['decimo', /13\s*o?\s*sal|13o|decimo\s*terceiro|gratificacao\s*natalina|\b13\b/],
  ['ferias', /ferias|abono\s*pecuniario/],
  ['inss', /\binss\b|previd/],
  ['irrf', /\birrf\b|\bi\.?\s?r\.?\s?r\.?\s?f\.?\b|imposto\s*de\s*renda|\bir\b/],
  ['vt', /vale[\s.-]*transp|\bv\.?\s?t\.?\b|transporte/],
  ['outras', /hora?s?\s*extra|h\.?\s?e\.?\s*\d|\bhe\b|adicional|adic\.|\bdsr\b|repouso\s*remun|insalubr|periculos|noturno|comiss|gratifica|premio|quinquenio|anuenio|bonus/],
  ['salario', /sal(ario|\.)?\s*(base|mensal|normal|contratual)?|horas?\s*normais|dias?\s*(normais|trabalhados)|vencimento\s*base|ordenado/],
];
const ehBase = p => /\bbase\b|sal(ario|\.)?\s*(de\s*)?contr|faixa|aliq/.test(p);
/** Valores de dinheiro da linha, incluindo zeros (para casar com os títulos do rodapé por posição). */
const numeros = linha => valores(linha).filter(x => x.v >= 0 && x.sinal >= 0).map(x => x.v);

/**
 * Lê o texto colado do holerite (ou do PDF) e devolve só números. Campos que não achou ficam null.
 * { bruto, outras, inss, irrf, vt, base: { inss, fgts, irrf }, fgtsMes, totalVenc, liquido, dependentes, tipo, mes, achados }
 */
export function lerHolerite(texto) {
  const linhas = String(texto ?? '').slice(0, MAX_TEXTO).split(/\r?\n/).map(l => l.replace(/[\t\u00a0]+/g, ' ').trim()).filter(Boolean);
  const out = { bruto: null, outras: null, inss: null, irrf: null, vt: null, base: { inss: null, fgts: null, irrf: null }, fgtsMes: null, totalVenc: null, liquido: null, salarioBase: null, dependentes: null, tipo: 'mensal', mes: '', achados: 0 };
  const poe = (k, v) => { if (v == null) return; if (k === 'baseInss') out.base.inss ??= v; else if (k === 'baseFgts') out.base.fgts ??= v; else if (k === 'baseIrrf') out.base.irrf ??= v; else if (k in out && out[k] == null) out[k] = v; };
  let ferias = false, decimo = false, outras = 0, temOutras = false;
  for (let i = 0; i < linhas.length; i++) {
    const L = linhas[i], p = plain(L);
    if (!out.mes) out.mes = competencia(p);
    const dep = /dependentes?\s*(de\s*)?(ir|irrf|i\.r\.)?\s*:?\s*(\d{1,2})\b/.exec(p); if (dep && out.dependentes == null) out.dependentes = +dep[3];
    // Rodapé em colunas: uma linha com vários títulos e a de baixo com os valores na mesma ordem.
    const titulos = RODAPE.map(([k, re]) => { const m = re.exec(p); return m ? [k, m.index] : null; }).filter(Boolean)
      .filter(([k, at], j, a) => !a.some(([k2, at2]) => k2 !== k && at2 === at && RODAPE.findIndex(x => x[0] === k2) < RODAPE.findIndex(x => x[0] === k)));
    const nums = numeros(L);
    if (titulos.length >= 2) {
      const ord = titulos.sort((a, b) => a[1] - b[1]), prox = nums.length ? nums : numeros(linhas[i + 1] || '');
      if (prox.length >= ord.length) { ord.forEach(([k], j) => poe(k, prox[prox.length - ord.length + j])); out.achados += ord.length; if (!nums.length) i++; continue; }
    }
    if (titulos.length === 1 && (ehBase(p) || /fgts|total|liquido/.test(p))) {
      const [k] = titulos[0], v = nums.length ? nums.at(-1) : null;
      if (v != null) { poe(k, v); out.achados++; continue; }
      const seg = numeros(linhas[i + 1] || ''); if (seg.length === 1) { poe(k, seg[0]); out.achados++; i++; continue; }
      continue;
    }
    if (!nums.length || ehBase(p)) continue;
    const v = nums.at(-1), tipo = LINHAS.find(([, re]) => re.test(p))?.[0];
    if (!(v > 0) && !(v === 0 && (tipo === 'inss' || tipo === 'irrf' || tipo === 'vt'))) continue;
    if (tipo === 'decimo') { decimo = true; if (/inss|irrf|imposto|\bir\b/.test(p)) { poe(/inss/.test(p) ? 'inss' : 'irrf', v); } else poe('bruto', v); out.achados++; continue; }
    if (tipo === 'ferias') { ferias = true; out.achados++; continue; }
    if (tipo === 'inss' || tipo === 'irrf' || tipo === 'vt') { if (out[tipo] == null) { out[tipo] = v; out.achados++; } continue; }
    if (tipo === 'outras') { outras += v; temOutras = true; out.achados++; continue; }
    if (tipo === 'salario' && out.bruto == null) { out.bruto = v; out.achados++; }
  }
  if (out.bruto == null && out.salarioBase != null) out.bruto = out.salarioBase;
  if (temOutras) out.outras = outras;
  out.tipo = ferias ? 'ferias' : decimo ? 'decimo2' : 'mensal';
  return out;
}
/** Mês de referência escrito no texto ("Referência: 11/2026", "novembro/2026", "nov/26"). '' se não achar. */
export function competencia(p) {
  const s = plain(p).replace(/\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g, ' ');
  let m = /\b(0?[1-9]|1[0-2])\s*[/.-]\s*(20\d{2})\b/.exec(s); if (m) return `${m[2]}-${m[1].padStart(2, '0')}`;
  m = /\b(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-z]*\.?\s*(?:\/|-|de)?\s*(20\d{2}|\d{2})\b/.exec(s);
  if (m) return `${m[2].length === 2 ? '20' + m[2] : m[2]}-${String(MES_CURTO[m[1]]).padStart(2, '0')}`;
  m = /\b(20\d{2})\s*[/.-]\s*(0[1-9]|1[0-2])\b/.exec(s); if (m) return `${m[1]}-${m[2]}`;
  return '';
}

/* ---------- Contas esperadas ---------- */
/** Tabela do ano da competência; o 13º usa a de dezembro do mesmo ano. */
export const tabelaDo = mes => tabela(+String(mes || hojeLocal()).slice(0, 4));
/** Tabela do ano anterior, se for diferente (holerite de janeiro feito com a tabela velha). */
function tabelaAnterior(T) { const a = TABELAS[T.ano - 1]; return a && JSON.stringify([a.inss.faixas, a.irrf.faixas]) !== JSON.stringify([T.inss.faixas, T.irrf.faixas]) ? { ...a, outroAno: 0 } : null; }
/** FGTS esperado do mês: 8% da remuneração (2% para aprendiz). Sem depósito em afastamento por doença acima de 15 dias (exceto acidente de trabalho). */
export function fgtsEsperado(h) {
  if (h.afastado) return 0;
  const pct = h.aprendiz ? 2 : 8, tipo = h.tipo || 'mensal';
  const base = h.base?.fgts > 0 ? h.base.fgts : tipo === 'decimo1' ? pos(h.bruto) : tipo === 'decimo2' ? pos((h.bruto || 0) - (h.primeira || 0)) : pos(h.bruto || 0) + pos(h.outras || 0);
  return r(base * pct / 100);
}
/** Valores esperados de um holerite. h: { tipo, mes, bruto, outras, primeira, dependentes, pensao, vt, vtCusto, base:{inss,fgts,irrf}, aprendiz, afastado } */
export function esperado(h, T = tabelaDo(h.mes)) {
  const tipo = TIPOS[h.tipo] ? h.tipo : 'mensal', bruto = pos(h.bruto || 0), outras = pos(h.outras || 0), dep = h.dependentes || 0, pensao = pos(h.pensao || 0);
  const vt6 = r(bruto * 0.06), vt = h.vt && tipo === 'mensal' ? (h.vtCusto > 0 ? Math.min(vt6, h.vtCusto) : vt6) : 0;
  if (tipo === 'decimo1') return { tipo, tributaveis: bruto, inss: null, ir: null, vt: 0, vt6: 0, fgts: fgtsEsperado({ ...h, tipo }), T };
  if (tipo === 'decimo2') {
    const I = inss(bruto, T), R = irrf({ renda: bruto, inss: I.valor, dependentes: dep, pensao, simplificado: false }, T);
    return { tipo, tributaveis: bruto, inss: I.valor, inssBase: bruto, ir: R.valor, irrf: R, vt: 0, vt6: 0, fgts: fgtsEsperado({ ...h, tipo }), T };
  }
  const trib = bruto + outras, baseI = h.base?.inss > 0 ? h.base.inss : trib, I = inss(baseI, T);
  const R = irrf({ renda: trib, inss: I.valor, dependentes: dep, pensao }, T);
  return { tipo, tributaveis: trib, inss: I.valor, inssBase: baseI, ir: R.valor, irrf: R, vt, vt6, fgts: fgtsEsperado({ ...h, tipo }), T };
}

/* ---------- Conferir ---------- */
const ORDEM = ['ok', 'arred', 'atencao', 'aconfirmar', 'parcial', 'dif'];
export const classifica = dif => abs(dif) <= TOL_OK ? 'ok' : abs(dif) <= TOL_ARRED ? 'arred' : 'dif';
const perto = (a, b) => abs(a - b) <= TOL_ARRED;
const pior = sts => sts.reduce((a, s) => ORDEM.indexOf(s) > ORDEM.indexOf(a) ? s : a, 'ok');

/** Motivos prováveis de um INSS que não bateu. */
export function motivosInss(h, visto, e, T) {
  const out = [], base = e.inssBase;
  for (const [, aliq] of T.inss.faixas) if (perto(r(Math.min(base, T.inss.teto) * aliq / 100), visto) && abs(r(base * aliq / 100) - e.inss) > TOL_ARRED) {
    out.push({ id: 'chapado', texto: `Parece que o INSS foi calculado com ${String(aliq).replace('.', ',')}% sobre o salário inteiro, sem as faixas progressivas. Pela tabela, cada pedaço do salário paga a alíquota da sua faixa, e o desconto seria de ${brl(e.inss)}.` }); break;
  }
  const A = tabelaAnterior(T); if (A && perto(inss(base, A).valor, visto)) out.push({ id: 'anoAnterior', texto: `O valor bate com a tabela de ${A.ano}. Em janeiro é comum a folha sair com a tabela do ano anterior; a diferença costuma ser acertada no mês seguinte.` });
  if (h.outras > 0 && perto(inss(h.bruto, T).valor, visto)) out.push({ id: 'semExtras', texto: 'O valor bate com o INSS só do salário-base: parece que as horas extras ou os adicionais não entraram na base do INSS.' });
  if (!out.length) out.push({ id: 'outro', texto: 'Pode haver uma verba que não aparece aqui, como faltas, um adicional ou um acerto de outro mês. Peça ao RH a memória de cálculo do mês.' });
  return out;
}
/** Motivos prováveis de um imposto de renda que não bateu (ou que veio maior do que precisava). */
export function motivosIr(h, visto, e, T, inssVisto) {
  const out = [], R = e.irrf, dep = h.dependentes || 0, renda = e.tributaveis, simpl = e.tipo !== 'decimo2';
  const ir = (d, prev = e.inss, t = T) => irrf({ renda, inss: prev, dependentes: d, pensao: h.pensao || 0, simplificado: simpl }, t).valor;
  for (let k = 0; k <= Math.max(dep + 3, 3); k++) {
    if (k === dep || !perto(ir(k), visto) || perto(ir(dep), visto)) continue;
    const dif = visto - e.ir;
    out.push({ id: 'dependentes', k, texto: k < dep
      ? `O valor bate com a conta feita com ${k === 0 ? "nenhum dependente" : k === 1 ? "1 dependente" : `${k} dependentes`}, e você informou ${dep}. Confira se os seus dependentes estão cadastrados no RH: a diferença é de ${brl(abs(dif))} por mês e volta na declaração anual.`
      : `O valor bate com a conta feita com ${k} dependentes, e você informou ${dep}. Confira o cadastro de dependentes no RH.` });
    break;
  }
  if (R.reducao > 0 && perto(R.imposto, visto)) out.push({ id: 'semReducao', texto: `O valor bate com o imposto sem a redução da Lei 15.270/2025 (${brl(R.reducao)} a menos). Desde janeiro de 2026 essa redução vale para quem ganha até ${brl(T.reducao.ate)} por mês.` });
  if (simpl && R.metodo === 'simplificado' && R.legal) {
    const viaLegal = R.legal.imposto - Math.min(R.legal.imposto, reducaoDe(renda, R.legal.imposto, T));
    if (perto(viaLegal, visto) && viaLegal > e.ir) out.push({ id: 'simplificado', a_mais: viaLegal - e.ir, texto: `A empresa usou as deduções legais (INSS e dependentes), mas o desconto simplificado de ${brl(T.irrf.simplificado)} era melhor para você: você pagou ${brl(viaLegal - e.ir)} a mais no mês. Não é erro de conta, e isso volta na declaração anual.` });
  }
  if (inssVisto != null && !perto(inssVisto, e.inss) && perto(ir(dep, inssVisto), visto)) out.push({ id: 'segueInss', texto: 'O imposto bate com o INSS que veio no holerite. Quando o INSS for acertado, o imposto se ajusta junto.' });
  const A = tabelaAnterior(T); if (A && perto(irrf({ renda, inss: inss(e.inssBase, A).valor, dependentes: dep, pensao: h.pensao || 0, simplificado: simpl }, A).valor, visto)) out.push({ id: 'anoAnterior', texto: `O valor bate com a tabela de ${A.ano}. Em janeiro é comum a folha sair com a tabela do ano anterior.` });
  if (!out.length) out.push({ id: 'outro', texto: 'Pode haver pensão, dependente ou outra verba que não aparece aqui. A diferença do imposto do mês é acertada na declaração anual; se repetir, peça ao RH a memória de cálculo.' });
  return out;
}
const reducaoDe = (renda, imposto, T) => { const R = T.reducao; if (!R || imposto <= 0) return 0; if (renda <= R.isentoAte) return Math.min(imposto, R.maxIsento); if (renda <= R.ate) return Math.min(imposto, pos(r((R.a * 1e6 - R.b * renda) / 1e6))); return 0; };
/** Junta os motivos de uma lista de linhas que não bateram (para o resumo). */
export const motivos = linhas => linhas.filter(l => l.status !== 'ok').flatMap(l => l.motivos.map(m => ({ linha: l.id, ...m })));

/**
 * Confere um holerite. Devolve { linhas: [{ id, nome, esperado, visto, dif, status, motivos, nota }], status, provisorio, parcial, fgts, tributaveis, ano }.
 * status de cada linha: ok | arred (arredondamento) | atencao (pagou a mais, mas não é erro) | aconfirmar (tabela provisória) | dif (não bateu) | sem (não informado).
 */
export function conferir(h, T = tabelaDo(h.mes)) {
  const e = esperado(h, T), linhas = [], prov = !!(T.provisorio || T.outroAno), parcial = h.tipo === 'ferias';
  const add = (id, nome, esp, visto, fnMotivos, nota) => {
    if (esp == null) return;
    if (visto == null) { linhas.push({ id, nome, esperado: esp, visto: null, dif: 0, status: 'sem', motivos: [], nota }); return; }
    const dif = visto - esp; let st = classifica(dif), ms = st === 'dif' ? fnMotivos?.(visto) || [] : [];
    if (st === 'dif' && ms.some(m => m.id === 'simplificado')) st = 'atencao';
    if (st === 'dif' && prov && (id === 'inss' || id === 'ir')) st = 'aconfirmar';
    if (st === 'dif' && parcial && (id === 'inss' || id === 'ir' || id === 'fgts')) st = 'parcial';
    linhas.push({ id, nome, esperado: esp, visto, dif, status: st, motivos: ms, nota });
  };
  add('inss', 'INSS', e.inss, h.inssVisto, v => motivosInss(h, v, e, T));
  add('ir', 'Imposto de renda', e.ir, h.irVisto, v => motivosIr(h, v, e, T, h.inssVisto), e.irrf?.reducao > 0 ? `Já com a redução da Lei 15.270/2025 (${brl(e.irrf.reducao)}).` : e.tipo === 'decimo2' ? 'No 13º o imposto é calculado à parte, só com as deduções legais.' : null);
  if (e.tipo === 'mensal' || e.tipo === 'ferias') {
    if (h.vtVisto != null && h.vtVisto > 0) {
      const dif = h.vtVisto - e.vt6, st = dif > TOL_ARRED ? 'dif' : 'ok';
      linhas.push({ id: 'vt', nome: 'Vale-transporte', esperado: h.vt ? e.vt : e.vt6, visto: h.vtVisto, dif: h.vtVisto - (h.vt ? e.vt : e.vt6), status: st,
        motivos: st === 'dif' ? [{ id: 'vt6', texto: `O desconto passa de 6% do salário-base (${brl(e.vt6)}), que é o máximo que a empresa pode descontar do vale-transporte.` }] : [],
        nota: h.vtVisto < e.vt6 - TOL_ARRED ? 'Abaixo de 6% do salário-base: é normal quando a passagem custa menos que isso.' : null });
    } else if (h.vt && e.vt > 0) linhas.push({ id: 'vt', nome: 'Vale-transporte', esperado: e.vt, visto: h.vtVisto ?? null, dif: 0, status: 'sem', motivos: [], nota: null });
  }
  add('fgts', 'FGTS do mês (depósito da empresa)', e.fgts, h.fgtsMes ?? null, v => {
    const ms = [];
    if (h.outras > 0 && perto(r(pos(h.bruto) * (h.aprendiz ? 2 : 8) / 100), v)) ms.push({ id: 'semExtras', texto: 'O valor bate com o FGTS só do salário-base: as horas extras e os adicionais também entram na base do FGTS.' });
    if (!h.aprendiz && perto(r((e.tipo === 'mensal' ? e.tributaveis : pos(h.bruto)) * 0.02), v)) ms.push({ id: 'aprendiz', texto: 'O valor é 2% da remuneração, que é a regra do contrato de aprendiz. Se você não é aprendiz, pergunte ao RH.' });
    if (!ms.length) ms.push({ id: 'outro', texto: 'O FGTS é 8% de tudo o que é salário no mês (horas extras e adicionais entram; vale-transporte, vale-refeição e PLR não). Confira no extrato do FGTS o que caiu de fato.' });
    return ms;
  }, h.afastado ? 'Em afastamento por doença de mais de 15 dias não há depósito (o acidente de trabalho é exceção).' : h.aprendiz ? 'Aprendiz: 2% da remuneração.' : 'Não sai do seu salário: é a empresa que deposita, 8% da remuneração.');
  const vistos = linhas.filter(l => l.status !== 'sem');
  let status = vistos.length ? pior(vistos.map(l => l.status)) : 'sem';
  if (parcial && status !== 'sem') status = 'parcial';
  return { linhas, status, provisorio: prov, parcial, tributaveis: e.tributaveis, fgts: e.fgts, ano: T.ano, outroAno: T.outroAno || 0, esperado: e };
}
/** Registro para guardar no cofre (só números). */
export function registro(h, c, fgtsVisto = null) {
  return { mes: h.mes, tipo: TIPOS[h.tipo] ? h.tipo : 'mensal', bruto: pos(h.bruto || 0), tributaveis: c.tributaveis, inssVisto: pos(h.inssVisto || 0), irVisto: pos(h.irVisto || 0), vtVisto: pos(h.vtVisto || 0), fgtsEsperado: c.fgts, fgtsVisto, status: c.status, ano_tabela: c.ano };
}
/** Põe (ou troca) a conferência do mês e tipo na lista, mantendo as 24 mais recentes. */
export function guardar(lista, reg, max = 24) {
  const out = (lista || []).filter(x => !(x.mes === reg.mes && x.tipo === reg.tipo)); out.push(reg);
  return out.sort((a, b) => a.mes.localeCompare(b.mes) || Object.keys(TIPOS).indexOf(a.tipo) - Object.keys(TIPOS).indexOf(b.tipo)).slice(-max);
}

/* ---------- FGTS: prazo e extrato ---------- */
/** Prazo do depósito da competência 'AAAA-MM': até o dia 20 do mês seguinte (art. 15 da Lei 8.036/1990). */
export const prazoFgts = mes => `${somaMes(mes, 1)}-20`;
/** Dia de avisar: o dia 21 do mês seguinte, ou o próximo dia útil. */
export const diaAvisoFgts = mes => proximoDiaUtil(`${somaMes(mes, 1)}-21`);
/** Situação do FGTS de uma conferência: caiu | diferente | nao (não caiu) | aguarda (ainda no prazo) | conferir (passou do prazo e não foi visto) | sem (nada a depositar). */
export function situacaoFgts(reg, hoje = hojeLocal()) {
  if (!(reg.fgtsEsperado > 0)) return 'sem';
  if (reg.fgtsVisto == null) return hoje <= prazoFgts(reg.mes) ? 'aguarda' : 'conferir';
  if (reg.fgtsVisto === 0) return 'nao';
  return perto(reg.fgtsVisto, reg.fgtsEsperado) ? 'caiu' : 'diferente';
}
/** Dois meses seguidos com o depósito não encontrado: o mais recente desses pares, ou null. */
export function semDepositoSeguido(lista) {
  const m = [...new Set((lista || []).filter(x => x.fgtsEsperado > 0 && x.fgtsVisto === 0 && x.tipo !== 'decimo1').map(x => x.mes))].sort();
  for (let i = m.length - 1; i > 0; i--) if (somaMes(m[i - 1], 1) === m[i]) return { de: m[i - 1], ate: m[i] };
  return null;
}
const IGNORA = /\bjam\b|juros\s*e\s*atualiza|atualizacao\s*monet|distribuicao\s*(de\s*)?(do\s*)?(resultado|lucro)|\bsaque\b|transferencia|\bdebito\b|\bmulta\b|rescis/;
/**
 * Lê o extrato do app FGTS colado e procura o depósito da competência 'AAAA-MM'. Casa pela competência escrita na linha, não pela data do crédito.
 * Ignora JAM (juros e atualização), distribuição de resultado, saques e multa. Devolve { valor (soma da competência) | null, linhas, achouDepositos }.
 */
export function lerExtratoFgts(texto, comp) {
  const linhas = String(texto ?? '').slice(0, MAX_TEXTO).split(/\r?\n/).map(l => l.trim()).filter(Boolean), dep = [];
  for (let i = 0; i < linhas.length; i++) {
    const p = plain(linhas[i]); if (IGNORA.test(p)) continue;
    if (!/dep|credito|recolh|fgts|mensal|compet/.test(p) && !competencia(p)) continue;
    let c = competenciaFgts(p), nums = valores(linhas[i].replace(/\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g, ' ').replace(/\b(0?[1-9]|1[0-2])\s*\/\s*20\d{2}\b/g, ' ')).filter(x => x.v > 0 && x.papel !== 'saldo');
    if (!c && /compet|refer/.test(p)) c = competenciaFgts(plain(linhas[i + 1] || ''));
    if (!c || !nums.length) continue;
    dep.push({ competencia: c, valor: nums[0].v });
  }
  const daComp = dep.filter(d => d.competencia === comp);
  return { valor: daComp.length ? daComp.reduce((s, d) => s + d.valor, 0) : null, linhas: dep, achouDepositos: dep.length > 0 };
}
/** Competência numa linha do extrato: "11/2026", "NOV/2026", "novembro de 2026", "112026", "2026-11". */
function competenciaFgts(p) {
  const semData = p.replace(/\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g, ' ');
  const c = competencia(semData); if (c) return c;
  const m = /\b(0[1-9]|1[0-2])(20\d{2})\b/.exec(semData); return m ? `${m[2]}-${m[1]}` : '';
}

/* ---------- Avisos ---------- */
/**
 * Lembretes do aparelho (tipo 'fgts'): no dia 21 do mês seguinte (ou no próximo dia útil), só para conferência salva sem o FGTS visto.
 * Cada um: { tipo, data, titulo, texto, tela, tag }. Com `discreto`, sem valores (aqui nunca há valores).
 */
export function lembretes(state, de, ate, { discreto = false } = {}) {
  const lista = state?.clt?.holerites || [], out = [];
  for (const x of lista) {
    if (!(x.fgtsEsperado > 0) || x.fgtsVisto != null) continue;
    const data = diaAvisoFgts(x.mes); if (data < de || data > ate) continue;
    out.push({ tipo: 'fgts', data, titulo: 'FGTS', texto: discreto ? 'Um depósito do FGTS já deveria estar no extrato. Quer conferir?' : `O FGTS de ${nomeMes(x.mes)} já deveria estar no seu extrato. Quer conferir?`, tela: 'clt', tag: `fgts-${x.mes}` });
  }
  const vistos = new Set(); return out.filter(l => !vistos.has(l.tag) && vistos.add(l.tag)).sort((a, b) => a.data.localeCompare(b.data));
}
