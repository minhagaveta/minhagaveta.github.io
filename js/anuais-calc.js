// Cálculos e dados de: despesas do ano (as que não vêm todo mês, como IPVA, IPTU e material escolar). Puro (sem DOM), testável no Node.
import { plain } from './parsers.js';

const RECEITA = '_receita', TRANSF = '_transf', INVEST = '_invest'; // iguais aos de state.js
export const MAX_ITENS = 60, MAX_DEP = 200;

/** Modelos prontos: [id, nome, meses, parcelas, centro, palavras para achar nos lançamentos, dica]. */
export const MODELOS = [
  ['ipva', 'IPVA', [1], 3, 'impostos', ['ipva'], 'Imposto do carro ou da moto. Costuma vencer no começo do ano; o número de parcelas e as datas variam por estado.'],
  ['licenciamento', 'Licenciamento do veículo', [1], 1, 'impostos', ['licenciamento', 'detran', 'crlv'], 'Taxa anual do Detran. Em muitos estados, a data depende do final da placa.'],
  ['seguro-carro', 'Seguro do carro', [6], 1, 'transporte', ['seguro auto', 'seguro carro', 'seguro veic'], 'Renova uma vez por ano, no mês em que você contratou.'],
  ['iptu', 'IPTU', [2], 10, 'impostos', ['iptu'], 'Imposto do imóvel, cobrado pela prefeitura. Muitas cidades dão desconto à vista ou dividem em até 10 parcelas.'],
  ['matricula', 'Matrícula escolar', [1], 1, 'educacao', ['matricula', 'rematricula'], 'Costuma ser cobrada entre dezembro e janeiro.'],
  ['material', 'Material escolar', [1], 1, 'educacao', ['material escolar', 'papelaria'], 'A lista chega no fim do ano e a compra pesa em janeiro ou fevereiro.'],
  ['uniforme', 'Uniforme escolar', [1], 1, 'educacao', ['uniforme'], ''],
  ['seguro-casa', 'Seguro residencial', [6], 1, 'moradia', ['seguro resid', 'seguro casa'], 'Renova uma vez por ano, no mês em que você contratou.'],
  ['anuidade', 'Anuidade do cartão', [3], 1, 'outros', ['anuidade'], 'Se o cartão cobra a anuidade de uma vez. Vale perguntar ao banco se dá para negociar ou isentar.'],
  ['assinaturas', 'Assinaturas anuais', [1], 1, 'assinaturas', ['anual', 'amazon prime', 'antivirus'], 'Streaming, aplicativos, antivírus e clubes pagos uma vez por ano.'],
  ['revisao', 'Revisão do carro', [7], 1, 'transporte', ['revisao', 'oficina', 'troca de oleo'], 'Inclua pneus e outras trocas que você já sabe que vêm.'],
  ['natal', 'Presentes de Natal', [12], 1, 'lazer', ['natal'], 'Também vale para a ceia e as festas de fim de ano.'],
  ['maes-pais', 'Dia das Mães e dos Pais', [5, 8], 1, 'lazer', [], 'O valor é de cada data: maio e agosto.'],
  ['aniversarios', 'Aniversários', [], 1, 'lazer', ['aniversario'], 'Marque os meses dos aniversários da família. O valor é de cada mês marcado.'],
  ['ferias', 'Férias e viagem', [7], 1, 'lazer', ['viagem', 'hotel', 'passagem', 'pousada'], 'Passagens, hospedagem e passeios.'],
  ['ir-contador', 'Declaração do IR (contador)', [4], 1, 'impostos', ['contador', 'contabil'], 'Se você paga um contador para fazer a declaração, que costuma ser entregue até o fim de maio.'],
  ['dedetizacao', 'Dedetização', [10], 1, 'moradia', ['dedetiza'], ''],
  ['ar-condicionado', 'Manutenção do ar-condicionado', [9], 1, 'moradia', ['ar condicionado', 'climatiza'], 'A limpeza antes do verão evita conta de luz mais alta e conserto caro.'],
  ['plano-saude', 'Plano de saúde (reajuste)', [5], 1, 'saude', ['plano de saude', 'unimed', 'amil', 'bradesco saude', 'hapvida', 'sulamerica'], 'Os planos individuais costumam ser reajustados a partir de maio, e pode vir cobrança retroativa. Estime a diferença que vai pesar.'],
  ['conselho', 'Conselho de classe (CREA, OAB, CRM etc.)', [3], 1, 'outros', ['crea', 'oab', 'cremesp', 'conselho regional', 'ordem dos advogados'], 'A anuidade do conselho profissional, que costuma vencer no primeiro trimestre.'],
].map(([id, nome, meses, parc, cat, palavras, dica]) => ({ id, nome, meses, parc, cat, palavras, dica }));
export const modelo = id => MODELOS.find(m => m.id === id);

/* ---------- Validação ---------- */
const S = (v, n = 60) => typeof v === 'string' ? v.trim().slice(0, n) : '';
const D = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
const YM = v => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
const V = v => Number.isSafeInteger(v) && v > 0 && v < 1e12 ? v : 0;
const VS = v => Number.isSafeInteger(v) && Math.abs(v) < 1e12 ? v : 0;
const L = v => Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : [];
const O = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const id = v => S(v, 60) || crypto.randomUUID();
const inteiro = (v, a, b, pad) => Number.isInteger(v) && v >= a && v <= b ? v : pad;
const deps = v => L(v).map(d => ({ id: id(d.id), date: D(d.date), value: VS(d.value), ...(YM(d.ref) && { ref: d.ref }), ...(S(d.tx, 60) && { tx: S(d.tx, 60) }) })).filter(d => d.date && d.value).sort((a, b) => a.date.localeCompare(b.date)).slice(-MAX_DEP);
export const anuaisVazio = () => ({ list: [], incluiMes: false });
/** Estado e final da placa guardados no IPVA (só isso: nada de placa inteira nem Renavam). */
const placa = v => { const o = O(v); return UFS_IPVA.includes(o.uf) && Number.isInteger(o.final) && o.final >= 0 && o.final <= 9 ? { uf: o.uf, final: o.final } : null; };

/** Valida as chaves deste módulo no estado. Recebe o objeto bruto e devolve só as chaves dele. */
export function normaliza(o) {
  const a = O(O(o).anuais), out = anuaisVazio();
  out.list = L(a.list).map(x => ({ id: id(x.id), name: S(x.name) || 'Despesa', value: V(x.value),
    months: [...new Set(Array.isArray(x.months) ? x.months.filter(m => Number.isInteger(m) && m >= 1 && m <= 12) : [])].sort((p, q) => p - q),
    parc: inteiro(x.parc, 1, 12, 1), dia: inteiro(x.dia, 0, 31, 0), cat: typeof x.cat === 'string' && /^[a-z0-9][a-z0-9_-]{0,59}$/.test(x.cat) ? x.cat : '',
    modelo: modelo(x.modelo) ? x.modelo : '', created: D(x.created), deps: deps(x.deps),
    pagos: [...new Set(Array.isArray(x.pagos) ? x.pagos.filter(YM) : [])].sort().slice(-36),
    contas: L(x.contas).map(c => ({ ref: YM(c.ref) ? c.ref : '', id: S(c.id, 60) })).filter(c => c.ref && c.id).slice(-36),
    ...(placa(x.placa) && { placa: placa(x.placa) }) }))
    .filter(x => x.value > 0 && x.months.length).slice(0, MAX_ITENS);
  out.incluiMes = a.incluiMes === true;
  return { anuais: out };
}

/* ---------- Meses ---------- */
export const hojeLocal = (d = new Date()) => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const idx = ym => +ym.slice(0, 4) * 12 + +ym.slice(5, 7) - 1;
const deIdx = i => `${Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, '0')}`;
export const somaMes = (ym, n) => deIdx(idx(ym) + n);
export const mesesEntre = (de, ate) => idx(ate) - idx(de);
const ultimoDia = ym => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate();
/** Data do vencimento: o dia escolhido (ou o dia 1, para não pegar ninguém de surpresa), ajustado aos meses curtos. */
export const dataVenc = (x, ym) => `${ym}-${String(Math.min(x.dia || 1, ultimoDia(ym))).padStart(2, '0')}`;
const dn = iso => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 864e5;
export const dias = (de, ate) => Math.round(dn(ate) - dn(de));

/** Divide o valor em n parcelas inteiras; o resto dos centavos vai na primeira. */
export function parcelas(v, n) { const b = Math.floor(v / n), r = v - b * n; return Array.from({ length: n }, (_, i) => b + (i ? 0 : r)); }
/** Quanto a despesa custa no ano: o valor de cada vez vezes as vezes que ela vem. */
export const anual = x => x.value * x.months.length;

/**
 * Vencimentos de uma despesa entre dois meses (inclusive), já com as parcelas espalhadas nos meses seguintes.
 * Dois vencimentos no mesmo mês viram um só. Cada um: { ym, value, ciclo (mês em que a compra começa), parcela, de }.
 */
export function ocorrencias(x, de, ate) {
  const por = new Map(), a0 = +de.slice(0, 4) - 1, a1 = +ate.slice(0, 4);
  for (let a = a0; a <= a1; a++) for (const m of x.months) {
    const ini = `${a}-${String(m).padStart(2, '0')}`, ps = parcelas(x.value, x.parc);
    ps.forEach((v, i) => { const ym = somaMes(ini, i); if (ym < de || ym > ate) return; const o = por.get(ym); if (o) o.value += v; else por.set(ym, { ym, value: v, ciclo: ini, parcela: i + 1, de: x.parc }); });
  }
  return [...por.values()].sort((p, q) => p.ym.localeCompare(q.ym));
}

/** Calendário de 12 meses a partir de `ini`: quanto vence em cada mês e de quais despesas. */
export function calendario(list, ini) {
  const fim = somaMes(ini, 11), meses = Array.from({ length: 12 }, (_, i) => ({ ym: somaMes(ini, i), total: 0, itens: [] }));
  for (const x of list) for (const o of ocorrencias(x, ini, fim)) { const m = meses[mesesEntre(ini, o.ym)]; m.total += o.value; m.itens.push({ id: x.id, name: x.name, value: o.value, parcela: o.parcela, de: o.de, pago: x.pagos.includes(o.ym) }); }
  for (const m of meses) m.itens.sort((p, q) => q.value - p.value);
  const pesado = meses.reduce((b, m) => m.total > (b?.total || 0) ? m : b, null);
  return { meses, pesado, total: meses.reduce((s, m) => s + m.total, 0) };
}

export const guardado = x => Math.max(0, x.deps.reduce((s, d) => s + d.value, 0));

/**
 * Plano de uma despesa no mês `ym`: o que vence nos próximos 12 meses ainda sem pagamento, quanto guardar por mês
 * para cada vencimento estar coberto a tempo, a próxima a vencer e se o guardado está abaixo do ritmo tranquilo (anual ÷ 12).
 * Meses disponíveis para um vencimento: os meses até ele, sem contar o próprio mês (ou contando, com incluiMes).
 */
export function plano(x, ym, incluiMes = false) {
  const tem = guardado(x), todas = ocorrencias(x, ym, somaMes(ym, 24)).filter(o => !x.pagos.includes(o.ym));
  const primeira = todas[0], janela = primeira ? todas.filter(o => mesesEntre(primeira.ym, o.ym) < 12) : [];
  let soma = 0; const passos = janela.map(o => { soma += o.value; return { ...o, acumulado: soma, meses: mesesEntre(ym, o.ym) + (incluiMes ? 1 : 0) }; });
  // O que vence já neste mês (sem meses para juntar) precisa estar guardado agora.
  const agora = Math.max(0, ...passos.filter(p => p.meses <= 0).map(p => p.acumulado - tem)), base = tem + agora;
  const porMes = Math.max(0, ...passos.filter(p => p.meses > 0).map(p => Math.ceil((p.acumulado - base) / p.meses)));
  const ciclo = primeira ? janela.filter(o => o.ciclo === primeira.ciclo) : [], alvo = ciclo.reduce((s, o) => s + o.value, 0);
  const tranquilo = Math.ceil(anual(x) / 12), esperado = Math.max(0, ...passos.map(p => p.acumulado - tranquilo * Math.max(0, p.meses)));
  const dif = esperado - tem, atraso = porMes > tranquilo && dif >= 1000 && dif > x.value * 0.05 ? dif : 0;
  return { tem, proxima: primeira ? { ...passos[0], cobre: tem >= passos[0].acumulado } : null, passos, agora, porMes, alvo, ciclo,
    pct: alvo ? Math.min(100, tem / alvo * 100) : 100, tranquilo, anual: anual(x), esperado, atraso };
}

/** Resumo de todas: total por mês a guardar, valor tranquilo (total do ano ÷ 12), quanto já está guardado e a próxima a vencer. */
export function resumo(list, ym, incluiMes = false) {
  const ps = list.map(x => ({ x, p: plano(x, ym, incluiMes) }));
  const proxima = ps.filter(i => i.p.proxima).sort((a, b) => a.p.proxima.ym.localeCompare(b.p.proxima.ym) || b.p.proxima.value - a.p.proxima.value)[0] || null;
  return { itens: ps, porMes: ps.reduce((s, i) => s + i.p.porMes, 0), agora: ps.reduce((s, i) => s + i.p.agora, 0), anual: ps.reduce((s, i) => s + i.p.anual, 0),
    tranquilo: Math.ceil(ps.reduce((s, i) => s + i.p.anual, 0) / 12), guardado: ps.reduce((s, i) => s + i.p.tem, 0), atrasadas: ps.filter(i => i.p.atraso).length, proxima };
}

/** Despesas cujo próximo vencimento chega em até 30 dias (ou já está neste mês) sem o guardado cobrir. */
export function alertas(list, hoje = hojeLocal(), incluiMes = false) {
  const ym = hoje.slice(0, 7);
  return list.map(x => ({ x, p: plano(x, ym, incluiMes) })).filter(({ x, p }) => p.proxima && !p.proxima.cobre)
    .map(({ x, p }) => ({ x, p, data: dataVenc(x, p.proxima.ym), dias: dias(hoje, dataVenc(x, p.proxima.ym)) }))
    .filter(a => a.dias <= 30 && (a.dias >= 0 || a.p.proxima.ym === ym)).sort((a, b) => a.dias - b.dias);
}

/* ---------- IPVA pelo final da placa (MG e SP) ---------- */
// Datas oficiais do ano. Para um ano que ainda não está aqui, a função devolve null e a pessoa escolhe o mês à mão.
// Trocar todo dezembro, quando os estados publicam o calendário do ano seguinte.
export const UFS_IPVA = ['MG', 'SP'];
export const IPVA = {
  2027: {
    MG: {
      // Final da placa -> [cota única ou 1ª parcela, 2ª, 3ª] ('MM-DD').
      datas: { 1: ['02-15', '03-15', '04-14'], 2: ['02-15', '03-15', '04-14'], 3: ['02-16', '03-16', '04-15'], 4: ['02-16', '03-16', '04-15'], 5: ['02-17', '03-17', '04-16'], 6: ['02-17', '03-17', '04-16'],
        7: ['02-18', '03-18', '04-19'], 8: ['02-18', '03-18', '04-19'], 9: ['02-19', '03-19', '04-20'], 0: ['02-19', '03-19', '04-20'] },
      parcelas: [3], desconto: 3,
      texto: 'À vista (cota única) com 3% de desconto na data da 1ª parcela, ou em 3 parcelas. Quem é bom pagador ganha mais 3% de desconto automático. A taxa de licenciamento (R$ 36,09) vence até 31/3.',
      fonte: 'Secretaria de Fazenda de Minas Gerais e Agência Minas', data: '2026-12-15',
      link: 'https://www.fazenda.mg.gov.br/noticias/2026/2026.12.15_IPVA_2027/',
    },
    SP: {
      // Final da placa -> dia de janeiro (à vista com 3% de desconto). Em fevereiro, no mesmo dia, sem desconto. Parcelas mês a mês a partir de janeiro.
      datas: { 1: ['01-11'], 2: ['01-12'], 3: ['01-13'], 4: ['01-14'], 5: ['01-15'], 6: ['01-18'], 7: ['01-19'], 8: ['01-20'], 9: ['01-21'], 0: ['01-22'] },
      parcelas: [3, 4, 5], desconto: 3,
      texto: 'À vista em janeiro com 3% de desconto. Em fevereiro, no mesmo dia, sem desconto. Ou em 3 a 5 parcelas a partir de janeiro, conforme o valor do imposto.',
      fonte: 'Governo de São Paulo, Decreto 70.960', data: '2026-11-09',
      link: 'https://www.agenciasp.sp.gov.br/desenvolvimento/ipva-2027-sp-divulga-calendario-com-desconto-de-3-em-janeiro-e-pagamento-em-ate-cinco-parcelas/',
    },
  },
};
const mesDia = (ano, md) => `${ano}-${md}`;
/**
 * Datas do IPVA pelo estado e pelo final da placa. `parc` 1 = à vista (com o desconto). Devolve as datas de cada parcela,
 * os campos de uma despesa do ano (months, parc, dia) e a fonte; null quando o ano ou o estado não estão na tabela.
 */
export function ipva(uf, final, { ano = 2027, parc = 1 } = {}) {
  const T = IPVA[ano]?.[uf]; if (!T || !Number.isInteger(final) || final < 0 || final > 9) return null;
  const base = T.datas[final], n = parc > 1 && T.parcelas.includes(parc) ? parc : parc > 1 ? T.parcelas.at(-1) : 1;
  // MG tem as três datas na tabela; SP repete o dia nos meses seguintes.
  const datas = n === 1 ? [mesDia(ano, base[0])] : Array.from({ length: n }, (_, i) => base[i] ? mesDia(ano, base[i]) : mesDia(ano, `${String(+base[0].slice(0, 2) + i).padStart(2, '0')}-${base[0].slice(3)}`));
  return { uf, final, ano, parc: n, datas, avista: mesDia(ano, base[0]), desconto: T.desconto, opcoes: [1, ...T.parcelas], months: [+base[0].slice(0, 2)], dia: +base[0].slice(3), texto: T.texto, fonte: T.fonte, data: T.data, link: T.link };
}

/* ---------- Sugestão pelos lançamentos ---------- */
/** Palavras para procurar: as do modelo ou, numa despesa sua, as palavras do nome com 4 letras ou mais. */
export function palavrasDe(nome, mod) {
  if (mod?.palavras.length) return mod.palavras.map(plain);
  return [...new Set(plain(nome).replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(w => w.length >= 4 && !['conta', 'despesa', 'pagamento', 'anual', 'escolar', 'carro', 'casa'].includes(w)))].slice(0, 4);
}
const palavraNa = (desc, p) => new RegExp(`(^|[^a-z0-9])${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(desc);

/**
 * Procura saídas parecidas nos últimos 12 meses fechados. Lançamentos em meses seguidos viram parcelas;
 * em meses separados, o valor de cada vez é a média. Devolve null sem achados.
 */
export function sugestao(tx, nome, mod, hoje = hojeLocal()) {
  const ws = palavrasDe(nome, mod); if (!ws.length) return null;
  const fim = somaMes(hoje.slice(0, 7), -1), ini = somaMes(fim, -11);
  const todos = (tx || []).filter(t => t.amount < 0 && ![RECEITA, TRANSF, INVEST].includes(t.cat) && t.date.slice(0, 7) >= ini && t.date.slice(0, 7) <= fim)
    .filter(t => { const d = plain(t.desc); return ws.some(w => palavraNa(d, w)); }).sort((a, b) => a.date.localeCompare(b.date));
  // Se alguns já estão no centro de custo do modelo (ex.: IPVA em Impostos e taxas), ficam só esses.
  const noCentro = mod ? todos.filter(t => t.cat === mod.cat) : [], achados = noCentro.length ? noCentro : todos;
  if (!achados.length) return null;
  const porMes = new Map(); for (const t of achados) porMes.set(t.date.slice(0, 7), (porMes.get(t.date.slice(0, 7)) || 0) - t.amount);
  const ms = [...porMes.keys()].sort(), total = achados.reduce((s, t) => s - t.amount, 0);
  const seguidos = ms.length > 1 && ms.every((m, i) => !i || mesesEntre(ms[i - 1], m) === 1) && ms.length <= 12;
  const meses = seguidos ? [+ms[0].slice(5, 7)] : [...new Set(ms.map(m => +m.slice(5, 7)))].sort((a, b) => a - b);
  const centros = {}; for (const t of achados) centros[t.cat] = (centros[t.cat] || 0) - t.amount;
  return { value: seguidos ? total : Math.round(total / ms.length), meses, parc: seguidos ? ms.length : 1, total, n: achados.length, mesesAchados: ms,
    palavras: ws, ids: achados.map(t => t.id), cat: Object.entries(centros).sort((a, b) => b[1] - a[1])[0][0], exemplos: achados.slice(-3).map(t => ({ date: t.date, desc: t.desc, value: -t.amount })) };
}

/** Modelos ainda não incluídos que aparecem nos lançamentos do último ano (para sugerir na tela). */
export const achadosNosLancamentos = (state, hoje = hojeLocal()) => MODELOS.filter(m => m.palavras.length && !(state.anuais?.list || []).some(x => x.modelo === m.id))
  .map(m => ({ m, s: sugestao(state.tx, m.nome, m, hoje) })).filter(a => a.s);

/* ---------- Conta a vencer ---------- */
/** Conta única no formato de state.bills para um vencimento da despesa. */
export function contaDe(x, o, date, value = o.value) {
  return { id: crypto.randomUUID(), name: (o.de > 1 ? `${x.name} (${o.parcela}/${o.de})` : x.name).slice(0, 60), amount: value, kind: 'unica', day: 1, date, cat: x.cat, paid: [] };
}

/* ---------- Caixinha: pagar a despesa com o dinheiro guardado ---------- */
/** Conta a vencer (state.bills) ligada ao vencimento `ym` da despesa, se houver. */
export const contaLigada = (state, x, ym) => { const c = x.contas.find(c => c.ref === ym); return c ? (state.bills || []).find(b => b.id === c.id) || null : null; };
/** Descrição sugerida para o lançamento: "IPVA" ou "IPTU (2/10)". */
export const descPagamento = (x, o) => (o.de > 1 ? `${x.name} (${o.parcela}/${o.de})` : x.name).slice(0, 300);
/**
 * Lançamentos do mesmo mês que parecem ser este pagamento: mesmo valor de saída, ou uma palavra do nome na descrição com valor próximo (até 10%).
 * Serve de barreira contra lançar duas vezes o mesmo pagamento (pelo extrato, pela voz ou à mão).
 */
export function lancamentosIguais(tx, x, date, value) {
  const ym = date.slice(0, 7), ws = palavrasDe(x.name, modelo(x.modelo));
  return (tx || []).filter(t => t.amount < 0 && t.date.startsWith(ym) && ![RECEITA, TRANSF, INVEST].includes(t.cat)).map(t => {
    const igual = -t.amount === value, d = plain(t.desc), nome = ws.some(w => palavraNa(d, w)), perto = Math.abs(-t.amount - value) <= value * 0.1;
    return igual || (nome && perto) ? { t, igual, nome } : null;
  }).filter(Boolean).sort((a, b) => (b.igual + b.nome) - (a.igual + a.nome) || Math.abs(dias(a.t.date, date)) - Math.abs(dias(b.t.date, date)));
}
/**
 * Paga o vencimento `o` com a caixinha: (a) cria o lançamento de saída (manual), salvo se `jaLancado` for o id de um lançamento existente,
 * (b) tira da caixinha o valor (até o que houver guardado) e (c) marca como paga a conta a vencer ligada. Devolve o que mudou, para desfazer.
 */
export function pagaComCaixinha(state, x, o, { value = o.value, date = hojeLocal(), desc = descPagamento(x, o), cat = x.cat, jaLancado = '', novoId = () => crypto.randomUUID() } = {}) {
  if (!(Number.isSafeInteger(value) && value > 0)) throw new Error('Informe o valor pago.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Informe a data do pagamento.');
  const centros = new Set((state.centers || []).map(c => c.id)), existente = jaLancado ? (state.tx || []).find(t => t.id === jaLancado) : null;
  if (jaLancado && !existente) throw new Error('O lançamento escolhido não existe mais.');
  const t = existente ? null : { id: novoId(), date, desc: String(desc || x.name).trim().slice(0, 300) || x.name, amount: -value, cat: centros.has(cat) ? cat : 'outros', account: 'Manual', fitid: '', importId: '', review: false, manual: true };
  if (t) state.tx.push(t);
  const usa = Math.min(guardado(x), value), dep = usa ? { id: novoId(), date, value: -usa, ref: o.ym, tx: (t || existente).id } : null;
  if (dep) { x.deps.push(dep); x.deps.sort((a, b) => a.date.localeCompare(b.date)); if (x.deps.length > MAX_DEP) x.deps.shift(); }
  const jaPago = x.pagos.includes(o.ym); if (!jaPago) x.pagos = [...x.pagos, o.ym].sort().slice(-36);
  const conta = contaLigada(state, x, o.ym), ref = conta ? (conta.kind === 'unica' ? conta.date.slice(0, 7) : o.ym) : '', marcou = !!conta && !conta.paid.includes(ref);
  if (marcou) conta.paid = [...conta.paid, ref].sort().slice(-36);
  return { tx: t, existente, dep, usa, falta: value - usa, jaPago, conta, ref, marcou };
}
/** Desfaz o que pagaComCaixinha mudou. */
export function desfazPagamento(state, x, r, ym) {
  if (r.tx) state.tx = state.tx.filter(t => t.id !== r.tx.id);
  if (r.dep) x.deps = x.deps.filter(d => d.id !== r.dep.id);
  if (!r.jaPago) x.pagos = x.pagos.filter(m => m !== ym);
  if (r.marcou) r.conta.paid = r.conta.paid.filter(m => m !== r.ref);
}
