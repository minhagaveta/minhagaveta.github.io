// Cálculos de: Nota de saúde financeira (0 a 100), feita no aparelho com o que o app já sabe. Puro (sem DOM), testável no Node.
// Inspirada nos pilares do FinHealth Score (Financial Health Network: gastar, guardar, dívidas, planejar) e no Índice de Saúde
// Financeira do Brasileiro (I-SFB, Febraban com metodologia do Banco Central). Não é nenhum dos dois e não compara com ninguém.
// Não importa state.js nem profile.js (state.js importa este arquivo pelo extras-estado): o que precisaria deles está repetido aqui.
import { resumoMes, mesesComDados, somaMes, mesAnterior, nomeMes, mediana, hojeLocal } from './fechamento-calc.js';
import { reserva } from './metas-calc.js';
import { todasCompras, mapa } from './cartoes-calc.js';
import { totalSnap } from './patrimonio-calc.js';

export { hojeLocal };
export const MAX_HIST = 36;
export const CONSULTA = '2026-12-31';
export const FONTES = [
  ['FinHealth Score', 'Financial Health Network (EUA): 8 indicadores em 4 pilares (gastar, guardar, pegar emprestado e planejar)'],
  ['I-SFB', 'Índice de Saúde Financeira do Brasileiro, da Febraban, com metodologia do Banco Central'],
];

/**
 * Regras da nota. Troque aqui para ajustar: pesos (somam 100) e os cortes de cada pilar.
 * jurosCaro: juros ao mês em centésimos de % (300 = 3% ao mês, cerca de 42% ao ano), mesma unidade de tools.debts[].rate.
 */
export const REGRAS = {
  pesos: { gasto: 25, reserva: 20, dividas: 20, contas: 15, plano: 10, patrimonio: 10 },
  mesesGasto: 3,          // meses fechados olhados no pilar de gasto
  sobraBoa: 0.10,         // sobrar 10% da renda ou mais vale o pilar inteiro
  comprometeOk: 0.15,     // até 15% da renda em parcelas e mínimos: pilar inteiro
  comprometeAlto: 0.30,   // 30%: metade do pilar
  comprometeLimite: 0.50, // 50% ou mais: zero
  jurosCaro: 300,
  mesesContas: 3,
  minimoPilares: 2,       // com menos pilares com dados, a nota não aparece
};
const ORDEM = ['gasto', 'reserva', 'dividas', 'contas', 'plano', 'patrimonio'];
const NOMES = { gasto: 'Gasta menos do que ganha', reserva: 'Reserva de emergência', dividas: 'Dívidas e parcelas', contas: 'Contas em dia', plano: 'Planejamento', patrimonio: 'Patrimônio crescendo' };

/** Faixas próprias da Gaveta (não são as do I-SFB). Texto sem culpa: diz onde está e para onde ir. */
export const FAIXAS = [[80, 'Muito boa'], [60, 'Boa'], [40, 'No caminho'], [0, 'Começando a arrumar']];
export const faixa = n => FAIXAS.find(([m]) => n >= m)[1];

/* ---------- Estado: state.nota = { hist: { 'AAAA-MM': 0..100 } } ---------- */
const O = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const YM = k => /^\d{4}-(0[1-9]|1[0-2])$/.test(k);
export const notaVazio = () => ({ hist: {} });
export function normaliza(o) {
  const h = O(O(O(o).nota).hist);
  const hist = Object.fromEntries(Object.entries(h).filter(([k, v]) => YM(k) && Number.isInteger(v) && v >= 0 && v <= 100).sort(([a], [b]) => a.localeCompare(b)).slice(-MAX_HIST));
  return { nota: { hist } };
}
/** Grava a nota do mês (a do mês corrente vai se atualizando até ele acabar). Devolve true se mudou. */
export function registra(state, ym, n) {
  if (!YM(ym) || !Number.isInteger(n) || n < 0 || n > 100) return false;
  if (!state.nota || typeof state.nota !== 'object') state.nota = notaVazio();
  const h = state.nota.hist || (state.nota.hist = {});
  if (h[ym] === n) return false;
  h[ym] = n;
  state.nota.hist = Object.fromEntries(Object.entries(h).sort(([a], [b]) => a.localeCompare(b)).slice(-MAX_HIST));
  return true;
}
export const notaDoMes = (state, ym) => { const v = state?.nota?.hist?.[ym]; return Number.isInteger(v) ? v : null; };
/** Evolução: até `n` meses com nota, do mais antigo ao mais novo. */
export const evolucao = (state, n = 12) => Object.entries(O(state?.nota?.hist)).filter(([k, v]) => YM(k) && Number.isInteger(v)).sort(([a], [b]) => a.localeCompare(b)).slice(-n).map(([ym, nota]) => ({ ym, nota }));

/* ---------- Ajudas ---------- */
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const reais0 = c => 'R$ ' + Math.round((c || 0) / 100).toLocaleString('pt-BR');
const pctTxt = x => `${Math.round(x * 100)}%`;
const mesesTxt = x => { const v = Math.round(x * 10) / 10; return `${String(v).replace('.', ',')} ${v === 1 ? 'mês' : 'meses'}`; };
const faixaReserva = state => state?.profile?.answers?.renda <= 1 ? [6, 12] : [3, 6]; // igual a profile.reserveTarget
const dividasAbertas = debts => (debts || []).filter(d => d.balance > 0 && !d.quitada); // igual a state.dividasAbertas
const fimMes = ym => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate();
const vencNoMes = (ym, d) => `${ym}-${String(Math.min(d, fimMes(ym))).padStart(2, '0')}`;
const min1 = t => t[0].toLowerCase() + t.slice(1);
const semDados = (id, nome, porque, acao) => ({ id, nome, temDados: false, porque, acao });

/** Meses que já acabaram, com lançamentos e com alguma entrada em Receita (os últimos `n`). */
export function mesesComRenda(state, hoje = hojeLocal(), n = REGRAS.mesesGasto) {
  const ym = hoje.slice(0, 7);
  return mesesComDados(state).filter(m => m < ym).map(m => ({ ym: m, r: resumoMes(state, m) })).filter(x => x.r.income > 0).slice(-n);
}
/** Renda típica: mediana dos últimos meses fechados com receita; sem eles, a renda do plano do mês. */
export function rendaTipica(state, hoje = hojeLocal()) {
  const ms = mesesComRenda(state, hoje);
  if (ms.length) return { valor: mediana(ms.map(x => x.r.income)), fonte: 'lancamentos' };
  const p = state?.plan?.income || 0;
  return { valor: p, fonte: p > 0 ? 'plano' : '' };
}

/* ---------- Pilares ---------- */
// Cada pilar: { id, nome, temDados, f (0 a 1), resumo, porque, acao: [tela, rótulo, params?] }.

/** 1. Gasta menos do que ganha (últimos 3 meses fechados). */
function pilarGasto(state, hoje) {
  const nome = 'Gasta menos do que ganha', ms = mesesComRenda(state, hoje);
  if (!ms.length) return semDados('gasto', nome, (state.tx || []).length ? 'Ainda não há um mês completo com entradas marcadas como Receita.' : 'Ainda não há lançamentos.', (state.tx || []).length ? ['lancamentos', 'Conferir as entradas'] : ['importar', 'Importar o extrato']);
  const ent = ms.reduce((s, x) => s + x.r.income, 0), sai = ms.reduce((s, x) => s + x.r.spend, 0), sobra = ent - sai, taxa = sobra / ent;
  const positivos = ms.filter(x => x.r.surplus >= 0).length, B = REGRAS.sobraBoa;
  const f = taxa >= B ? 1 : taxa >= 0 ? 0.6 + 0.4 * taxa / B : clamp(0.6 + 3 * taxa);
  const periodo = ms.length === 1 ? `em ${nomeMes(ms[0].ym)}` : `nos últimos ${ms.length} meses fechados`;
  const porque = sobra >= 0
    ? `${periodo[0].toUpperCase() + periodo.slice(1)}, entrou ${reais0(ent)} e saiu ${reais0(sai)}: sobrou ${pctTxt(taxa)} da renda${ms.length > 1 ? ` (${positivos} de ${ms.length} meses fecharam no azul)` : ''}. Guardar e investir não contam como gasto.`
    : `${periodo[0].toUpperCase() + periodo.slice(1)}, saiu ${reais0(-sobra)} a mais do que entrou${ms.length > 1 ? ` (${positivos} de ${ms.length} meses fecharam no azul)` : ''}. Acontece; o fechamento mostra onde foi.`;
  const acao = taxa >= B ? ['plano', 'Dar um destino para a sobra'] : ['fechamento', 'Ver onde o dinheiro foi'];
  return { id: 'gasto', nome, temDados: true, f, resumo: sobra >= 0 ? `Sobrou ${pctTxt(taxa)} da renda` : `Faltou ${pctTxt(-taxa)} da renda`, porque, acao, dados: { meses: ms.length, entrou: ent, saiu: sai, taxa } };
}

/** 2. Reserva de emergência, em meses do gasto essencial, contra o mínimo da faixa do perfil. */
function pilarReserva(state, hoje) {
  const nome = 'Reserva de emergência';
  if (!state.goals) return semDados('reserva', nome, 'A reserva ainda não foi configurada.', ['metas', 'Montar a reserva']);
  const fx = faixaReserva(state); let r;
  try { r = reserva(state, fx, hoje); } catch { r = null; }
  if (!r || !(r.essencial > 0)) return semDados('reserva', nome, 'Falta saber quanto custa o seu mês essencial (moradia, mercado, transporte, saúde). Com alguns meses de lançamentos, a Gaveta calcula sozinha, ou você informa em Reserva e metas.', ['metas', 'Informar o gasto essencial']);
  const alvo = r.meses || fx[0], f = clamp(r.cobertos / alvo);
  const porque = r.tem > 0
    ? `A reserva tem ${reais0(r.tem)}, que pagam ${mesesTxt(r.cobertos)} do essencial (${reais0(r.essencial)} por mês). A sua meta é de ${alvo} meses.`
    : `Ainda não há dinheiro separado para emergência. A meta é ter ${alvo} meses do essencial (${reais0(r.essencial)} por mês).`;
  return { id: 'reserva', nome, temDados: true, f, resumo: r.tem > 0 ? `${mesesTxt(r.cobertos)} de ${alvo}` : 'Ainda vazia', porque,
    acao: f >= 1 ? ['metas', 'Ver a reserva'] : ['metas', r.tem > 0 ? 'Guardar mais um pouco' : 'Começar a reserva'], dados: { cobertos: r.cobertos, meta: alvo, tem: r.tem } };
}

/** 3. Dívidas e parcelas: quanto da renda já está comprometido e se há dívida cara. */
function pilarDividas(state, hoje) {
  const nome = 'Dívidas e parcelas', ds = dividasAbertas(state?.tools?.debts), ym = hoje.slice(0, 7);
  let parcelas = 0; try { parcelas = mapa(todasCompras(state), ym, 1).meses[0].total; } catch { parcelas = 0; }
  const minimos = ds.reduce((s, d) => s + (d.min || 0), 0), renda = rendaTipica(state, hoje).valor;
  if (!(renda > 0)) return semDados('dividas', nome, 'Falta saber a sua renda: marque as entradas como Receita ou informe a renda no Planejamento do mês.', ['plano', 'Informar a renda']);
  const peso = (minimos + parcelas) / renda, caras = ds.filter(d => d.rate >= REGRAS.jurosCaro).sort((a, b) => b.rate - a.rate);
  const { comprometeOk: a, comprometeAlto: b, comprometeLimite: c } = REGRAS;
  let f = peso <= a ? 1 : peso <= b ? 1 - 0.5 * (peso - a) / (b - a) : peso < c ? 0.5 - 0.5 * (peso - b) / (c - b) : 0;
  if (caras.length) f = Math.max(0, f - 0.3);
  const partes = [];
  if (!ds.length && !parcelas) partes.push('Nenhuma dívida nem compra parcelada cadastrada neste mês.');
  else partes.push(`Parcelas e mínimos deste mês somam ${reais0(minimos + parcelas)}, ${pctTxt(peso)} da renda típica (${reais0(renda)}).`);
  if (caras.length) partes.push(`${caras.length === 1 ? `A dívida "${caras[0].name}" tem` : `${caras.length} dívidas têm`} juros de ${String(REGRAS.jurosCaro / 100).replace('.', ',')}% ao mês ou mais: costuma ser a primeira a atacar.`);
  else if (ds.length) partes.push(`Nenhuma dívida com juros de ${String(REGRAS.jurosCaro / 100).replace('.', ',')}% ao mês ou mais.`);
  const acao = caras.length || ds.length > 1 ? ['ferramentas', 'Ver qual dívida pagar primeiro', { ferramenta: 'dividas' }] : parcelas ? ['cartoes', 'Ver as parcelas dos cartões'] : ['ferramentas', 'Cadastrar uma dívida', { ferramenta: 'dividas' }];
  return { id: 'dividas', nome, temDados: true, f, resumo: !ds.length && !parcelas ? 'Nada comprometido' : `${pctTxt(peso)} da renda comprometida`, porque: partes.join(' '), acao, dados: { peso, caras: caras.length, abertas: ds.length, parcelas, minimos } };
}

/**
 * 4. Contas em dia (Contas a vencer). Conta só o que dá para saber: mês passado sem marca de paga só vale depois do primeiro
 * mês em que a conta foi marcada (quem cadastrou hoje não leva atraso antigo); no mês corrente, só conta a que já venceu.
 */
export function contasEmDia(state, hoje = hojeLocal(), n = REGRAS.mesesContas) {
  const ym = hoje.slice(0, 7), ini = somaMes(ym, -n), pagas = [], atrasadas = [];
  for (const b of state?.bills || []) {
    const paid = b.paid || [];
    if (b.kind === 'unica') {
      const m = (b.date || '').slice(0, 7); if (!m || m < ini) continue;
      if (paid.includes(m)) pagas.push({ nome: b.name, ym: m }); else if (b.date < hoje) atrasadas.push({ nome: b.name, ym: m });
      continue;
    }
    const primeiro = [...paid].sort()[0] || ym;
    for (let m = ini; m < ym; m = somaMes(m, 1)) { if (m < primeiro) continue; (paid.includes(m) ? pagas : atrasadas).push({ nome: b.name, ym: m }); }
    if (paid.includes(ym)) pagas.push({ nome: b.name, ym }); else if (vencNoMes(ym, b.day) < hoje) atrasadas.push({ nome: b.name, ym });
  }
  return { pagas, atrasadas, total: pagas.length + atrasadas.length, nomes: [...new Set(atrasadas.map(x => x.nome))] };
}
function pilarContas(state, hoje) {
  const nome = 'Contas em dia', c = contasEmDia(state, hoje);
  if (!c.total) return semDados('contas', nome, (state.bills || []).length ? 'Nenhuma conta venceu ainda desde que você começou a marcar.' : 'Cadastre as contas do mês (luz, água, aluguel, internet) e marque quando pagar.', ['contas', (state.bills || []).length ? 'Ver as contas' : 'Cadastrar as contas']);
  const f = c.pagas.length / c.total;
  const porque = c.atrasadas.length
    ? `${c.pagas.length} de ${c.total} contas dos últimos meses estão marcadas como pagas.${c.nomes.length === 1 ? ` "${c.nomes[0]}" venceu e ainda não foi marcada.` : ` ${c.nomes.length} contas venceram e ainda não foram marcadas.`} Se já pagou, é só marcar.`
    : `Todas as ${c.total} contas dos últimos meses estão marcadas como pagas.`;
  return { id: 'contas', nome, temDados: true, f, resumo: `${c.pagas.length} de ${c.total} pagas`, porque, acao: c.atrasadas.length ? ['contas', 'Marcar ou pagar as contas'] : ['contas', 'Ver as próximas contas'], dados: { pagas: c.pagas.length, total: c.total } };
}

/** 5. Planejamento: plano do mês, metas, fechamento do mês passado e despesas do ano. Só conta depois que há lançamentos. */
function pilarPlano(state, hoje) {
  const nome = 'Planejamento';
  if (!(state.tx || []).length) return semDados('plano', nome, 'Este pilar começa a contar quando houver lançamentos.', ['importar', 'Importar o extrato']);
  const g = state.goals || {}, mesPassado = mesAnterior(hoje.slice(0, 7));
  const itens = [
    ['plano', 'Plano do mês escolhido', !!(state.plan?.method || state.planCustom?.metodo === 'pague'), ['plano', 'Escolher um plano do mês', { escolher: true }]],
    ['metas', 'Meta definida em Reserva e metas', !!((g.list || []).length || g.reserve?.months || (g.reserve?.deposits || []).length), ['metas', 'Criar uma meta']],
    ['fech', `Fechamento de ${nomeMes(mesPassado)} aberto`, (state.fech?.vistos || []).includes(mesPassado) || !mesesComDados(state).includes(mesPassado), ['fechamento', 'Abrir o fechamento do mês']],
    ['anuais', 'Despesas do ano anotadas (IPVA, IPTU, material)', !!(state.anuais?.list || []).length, ['anuais', 'Anotar as despesas do ano']],
  ];
  const feitos = itens.filter(x => x[2]), falta = itens.find(x => !x[2]);
  return { id: 'plano', nome, temDados: true, f: feitos.length / itens.length, resumo: `${feitos.length} de ${itens.length} hábitos`,
    porque: falta ? `Já tem: ${feitos.length ? feitos.map(x => min1(x[1])).join('; ') : 'nada ainda'}. Falta: ${itens.filter(x => !x[2]).map(x => min1(x[1])).join('; ')}.` : 'Plano do mês, metas, fechamento e despesas do ano: tudo em dia.',
    acao: falta ? falta[3] : ['plano', 'Ver o plano do mês'], itens: itens.map(([id, n, ok]) => ({ id, nome: n, ok })) };
}

/** 6. Patrimônio crescendo: a foto mensal mais nova contra a de 3 meses antes (ou a anterior). */
function pilarPatrimonio(state, hoje) {
  const nome = 'Patrimônio crescendo', ym = hoje.slice(0, 7);
  const sn = [...(state.snapshots || [])].filter(s => s.ym <= ym).sort((a, b) => a.ym.localeCompare(b.ym));
  if (sn.length < 2) return semDados('patrimonio', nome, 'São precisas fotos de pelo menos dois meses do patrimônio. A tela Patrimônio tira uma por mês, sozinha, quando você abre.', ['patrimonio', 'Abrir o Patrimônio']);
  const at = sn.at(-1), alvo = somaMes(at.ym, -3), base = [...sn.slice(0, -1)].reverse().find(s => s.ym <= alvo) || sn.at(-2);
  const t = totalSnap(at), t0 = totalSnap(base), dif = t - t0, rel = dif / Math.max(Math.abs(t0), 100000);
  const f = dif > 0 ? 1 : dif === 0 ? 0.7 : rel >= -0.05 ? 0.5 : rel >= -0.15 ? 0.25 : 0;
  const porque = dif >= 0
    ? `De ${nomeMes(base.ym, true)} a ${nomeMes(at.ym, true)}, o patrimônio ${dif ? `subiu ${reais0(dif)}` : 'ficou igual'} (${reais0(t)} hoje). Conta investimentos, contas, bens e dívidas.`
    : `De ${nomeMes(base.ym, true)} a ${nomeMes(at.ym, true)}, o patrimônio caiu ${reais0(-dif)}. Pode ser um gasto planejado ou o sobe e desce do mercado: vale olhar com calma.`;
  return { id: 'patrimonio', nome, temDados: true, f, resumo: dif > 0 ? `Subiu ${reais0(dif)}` : dif ? `Caiu ${reais0(-dif)}` : 'Igual', porque, acao: ['patrimonio', 'Ver o patrimônio'], dados: { de: base.ym, ate: at.ym, dif } };
}

const PILARES = { gasto: pilarGasto, reserva: pilarReserva, dividas: pilarDividas, contas: pilarContas, plano: pilarPlano, patrimonio: pilarPatrimonio };

/**
 * A nota: { nota (0..100 ou null), faixa, pilares: [...com peso e pontos], comDados, vale (soma dos pesos com dados) }.
 * Pilar sem dados não entra na conta; a nota é refeita em 0 a 100 só com os que têm. Com menos de 2 pilares, nota null.
 */
export function calcula(state, hoje = hojeLocal()) {
  const s = state || {}, P = REGRAS.pesos;
  const pilares = ORDEM.map(id => {
    let p; try { p = PILARES[id](s, hoje); } catch (e) { p = semDados(id, NOMES[id], 'Não deu para calcular este pilar agora.', ['visao', 'Voltar']); }
    const peso = P[id];
    return p.temDados ? { ...p, peso, pontos: Math.round(peso * clamp(p.f) * 10) / 10 } : { ...p, peso, pontos: 0 };
  });
  const com = pilares.filter(p => p.temDados), vale = com.reduce((t, p) => t + p.peso, 0);
  const nota = com.length >= REGRAS.minimoPilares && vale > 0 ? Math.round(com.reduce((t, p) => t + p.peso * clamp(p.f), 0) / vale * 100) : null;
  // A ação principal: o pilar com dados que mais pontos deixa na mesa (peso × o que falta).
  const melhorar = com.filter(p => p.f < 1).sort((a, b) => b.peso * (1 - b.f) - a.peso * (1 - a.f))[0] || null;
  return { nota, faixa: nota == null ? '' : faixa(nota), pilares, comDados: com.length, vale, melhorar };
}

/**
 * Uma linha para a Visão geral: { nota, faixa, texto, dif (contra o mês anterior guardado, ou null), acao } ou null sem dados.
 * Não grava nada.
 */
export function notaResumo(state, hoje = hojeLocal()) {
  const c = calcula(state, hoje); if (c.nota == null) return null;
  const ant = notaDoMes(state, mesAnterior(hoje.slice(0, 7))), dif = ant == null ? null : c.nota - ant;
  const evol = dif == null || dif === 0 ? '' : dif > 0 ? ` · ${dif} ${dif === 1 ? 'ponto' : 'pontos'} a mais que em ${nomeMes(mesAnterior(hoje.slice(0, 7)))}` : ` · ${-dif} ${dif === -1 ? 'ponto' : 'pontos'} a menos que em ${nomeMes(mesAnterior(hoje.slice(0, 7)))}`;
  return { nota: c.nota, faixa: c.faixa, dif, texto: `Nota de saúde financeira: ${c.nota} de 100 (${c.faixa.toLowerCase()})${evol}.`, acao: c.melhorar ? c.melhorar.acao : null };
}
