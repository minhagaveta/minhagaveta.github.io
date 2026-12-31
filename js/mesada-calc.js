// Mesada dos filhos (o "banco de mentira" da família): cada criança por apelido, com potes (gastar, guardar, doar), metas,
// juros dos pais opcionais e o extrato de tudo. Nenhum dinheiro de verdade passa por aqui. Puro (sem DOM), testável no Node.
// Valores em CENTAVOS; datas 'AAAA-MM-DD'; meses 'AAAA-MM'. Da criança só se guarda apelido, emoji, idade e valores:
// nunca nome completo, data de nascimento, foto, escola ou documento.
import { ehData, somaDias, diaSemana, diasNoMes } from './datas-calc.js';
import { reparte } from './dividir-calc.js';

export const MAX_FILHOS = 8, MAX_MOV = 1500, MAX_METAS = 5, MAX_TAREFAS = 20, MAX_PAUSAS = 12, MAX_VERSOES = 12, JANELA_PENDENTE = 62;
export const POTES = ['gastar', 'guardar', 'doar'];
export const NOME_POTE = { gastar: 'Gastar', guardar: 'Guardar', doar: 'Doar' };
export const FREQS = { nenhuma: 'Sem mesada (só cofrinho e metas)', semanal: 'Toda semana', mensal: 'Todo mês' };
export const DIAS_SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
export const EMOJIS = ['🦊', '🐼', '🦁', '🐯', '🐸', '🐙', '🦄', '🐶', '🐱', '🐰', '🐻', '🐨', '🐵', '🐧', '🐢', '🦖', '🚀', '⚽', '🎨', '🌟'];
/** Tipos de movimento do extrato de mentira. pulo não mexe no saldo: só marca uma mesada que não foi paga. */
export const TIPOS = ['mesada', 'pulo', 'gasto', 'guardou', 'extra', 'adiant', 'juros', 'doou', 'meta', 'ajuste'];
export const NOME_TIPO = { mesada: 'Mesada', pulo: 'Mesada pulada', gasto: 'Gastou', guardou: 'Guardou', extra: 'Ganhou extra', adiant: 'Adiantamento', juros: 'Juros dos pais', doou: 'Doou', meta: 'Meta alcançada', ajuste: 'Ajuste' };
/** Juros dos pais: % ao mês guardado em centésimos (100 = 1% ao mês), de 0 a 10%. */
export const JUROS_MAX = 1000;
export const AVISO_VALOR = 'Não existe valor certo: a mesada é a que cabe no seu orçamento. Os números são só sugestão.';

const O = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const L = v => Array.isArray(v) ? v.filter(x => x && typeof x === 'object' && !Array.isArray(x)) : [];
const S = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n).trim() : '';
const D = v => ehData(v) ? v : '';
const YM = v => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v) ? v : '';
const V = v => Number.isSafeInteger(v) && v >= 0 && v < 1e9 ? v : 0;
const SV = v => Number.isSafeInteger(v) && Math.abs(v) < 1e9 ? v : 0;
const INT = (v, a, b, pad) => Number.isInteger(v) && v >= a && v <= b ? v : pad;
const ID = v => typeof v === 'string' && /^[A-Za-z0-9_-]{1,60}$/.test(v) ? v : '';
const novoId = () => crypto.randomUUID();
export const hojeLocal = (d = new Date()) => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const somaMes = (m, n) => { const t = +m.slice(0, 4) * 12 + +m.slice(5, 7) - 1 + n; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`; };
const difMes = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7));
const ultimoDia = ym => diasNoMes(+ym.slice(0, 4), +ym.slice(5, 7));
/** Dia do mês com o dia 31 caindo no último dia de fevereiro, abril etc. (como o crédito dos vales no Mercado). */
export const diaDoMes = (dia, ym) => `${ym}-${String(Math.min(dia, ultimoDia(ym))).padStart(2, '0')}`;
export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const nomeMes = ym => MESES[+ym.slice(5, 7) - 1];
const R$ = c => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/* ---------- Estado (chave `mesada`) ---------- */
export const potesPadrao = () => ({ gastar: 50, guardar: 50, doar: 0 });
export const jurosPadrao = () => ({ ligado: false, pct: 100, teto: 1000, desde: '' });
export const mesadaVazia = () => ({ filhos: [], lancar: false, avisoGrupo: '' });
const potesOk = p => { const x = O(p), r = Object.fromEntries(POTES.map(k => [k, INT(x[k], 0, 100, -1)])); return POTES.every(k => r[k] >= 0) && POTES.reduce((a, k) => a + r[k], 0) === 100 ? r : potesPadrao(); };
const plano = (x, pad = {}) => { const freq = Object.hasOwn(FREQS, x.freq) ? x.freq : pad.freq || 'nenhuma'; return { freq, valor: freq === 'nenhuma' ? 0 : V(x.valor), dia: freq === 'semanal' ? INT(x.dia, 0, 6, 6) : INT(x.dia, 1, 31, 1) }; };
function filho(x, hoje) {
  const f = { id: ID(x.id) || novoId(), apelido: S(x.apelido, 20), emoji: EMOJIS.includes(x.emoji) ? x.emoji : EMOJIS[0], idade: INT(x.idade, 3, 17, 0), idadeEm: YM(x.idadeEm) || hoje.slice(0, 7),
    ...plano(x), inicio: D(x.inicio) || hoje, potes: potesOk(x.potes) };
  const j = O(x.juros); f.juros = { ligado: j.ligado === true, pct: INT(j.pct, 0, JUROS_MAX, 100), teto: j.teto === undefined ? jurosPadrao().teto : V(j.teto), desde: j.ligado === true ? D(j.desde) || f.inicio : '' };
  // Versões antigas do plano (mudar valor ou frequência só vale para frente): cada uma vale até `ate`.
  f.antes = L(x.antes).map(a => ({ ate: D(a.ate), ...plano(a) })).filter(a => a.ate && a.ate >= f.inicio).sort((a, b) => a.ate.localeCompare(b.ate))
    .filter((a, i, l) => !i || a.ate > l[i - 1].ate).slice(-MAX_VERSOES);
  f.tarefas = L(x.tarefas).map(t => ({ id: ID(t.id) || novoId(), nome: S(t.nome, 40), valor: V(t.valor) })).filter(t => t.nome).slice(0, MAX_TAREFAS);
  f.metas = L(x.metas).map(m => ({ id: ID(m.id) || novoId(), nome: S(m.nome, 40), alvo: V(m.alvo), criada: D(m.criada) || hoje, feita: D(m.feita) })).filter(m => m.nome && m.alvo > 0).slice(0, MAX_METAS);
  f.pausas = L(x.pausas).map(p => ({ de: D(p.de), ate: D(p.ate) })).filter(p => p.de && p.ate && p.ate >= p.de).slice(-MAX_PAUSAS);
  const ini = O(x.inicial); f.inicial = Object.fromEntries(POTES.map(k => [k, V(ini[k])]));
  f.mov = L(x.mov).map(m => ({ id: ID(m.id) || novoId(), data: D(m.data), tipo: TIPOS.includes(m.tipo) ? m.tipo : '', pote: POTES.includes(m.pote) ? m.pote : 'gastar', valor: SV(m.valor), desc: S(m.desc, 60),
    per: S(m.per, 40), grupo: ID(m.grupo), tx: ID(m.tx), abat: V(m.abat) })).filter(m => m.data && m.tipo).sort((a, b) => a.data.localeCompare(b.data));
  enxuga(f);
  return f;
}
/** Valida a chave `mesada`. Campos fora da lista (nome completo, nascimento, foto, escola, CPF…) nunca passam. */
export function normaliza(o, hoje = hojeLocal()) {
  const x = O(O(o).mesada), vistos = new Set();
  const filhos = L(x.filhos).map(f => filho(f, hoje)).filter(f => f.apelido && f.idade && !vistos.has(f.id) && vistos.add(f.id)).slice(0, MAX_FILHOS);
  return { mesada: { filhos, lancar: x.lancar === true, avisoGrupo: D(x.avisoGrupo) } };
}
/** Guarda no máximo MAX_MOV movimentos: os mais antigos viram o saldo inicial de cada pote (o saldo não muda). */
export function enxuga(f) {
  if (f.mov.length <= MAX_MOV) return f;
  const sai = f.mov.slice(0, f.mov.length - MAX_MOV);
  for (const m of sai) if (contaNoSaldo(m)) f.inicial[m.pote] = Math.max(0, f.inicial[m.pote] + m.valor);
  f.mov = f.mov.slice(-MAX_MOV); return f;
}
const contaNoSaldo = m => m.tipo !== 'pulo';

/* ---------- Sugestões por idade (Serasa, guia de 07/10/2025) ---------- */
/** 3–5: sem mesada, só cofrinho e metas. 6–11: R$ 1 por ano de idade por semana. 12–17: idade × idade reais por mês. */
export function sugestao(idade) {
  if (!(idade >= 3 && idade <= 17)) return { freq: 'nenhuma', valor: 0, dia: 1, texto: '' };
  if (idade <= 5) return { freq: 'nenhuma', valor: 0, dia: 1, texto: 'Até os 5 anos, a sugestão é sem mesada: um cofrinho e metas pequenas, como juntar para um brinquedo.' };
  if (idade <= 11) return { freq: 'semanal', valor: idade * 100, dia: 6, texto: `De 6 a 11 anos, uma sugestão é R$ 1 por ano de idade, toda semana: ${R$(idade * 100)} por semana (cerca de ${R$(Math.round(idade * 100 * 52 / 12))} por mês).` };
  return { freq: 'mensal', valor: idade * idade * 100, dia: 5, texto: `De 12 a 17 anos, uma sugestão é a idade vezes a idade, por mês: ${idade} × ${idade} = ${R$(idade * idade * 100)} por mês.` };
}
/** Idade de hoje, estimada pela idade informada e o mês em que foi informada (sem guardar a data de nascimento). */
export const idadeAtual = (f, hoje = hojeLocal()) => f.idade + Math.max(0, Math.floor(difMes(f.idadeEm, hoje.slice(0, 7)) / 12));
/** Aos 12 anos, o app sugere passar de semanal para mensal, mas não muda sozinho. */
export const sugereMensal = (f, hoje = hojeLocal()) => f.freq === 'semanal' && idadeAtual(f, hoje) >= 12;

/* ---------- Datas da mesada ---------- */
export const per = (freq, data) => freq === 'mensal' ? 'm:' + data.slice(0, 7) : 's:' + data;
const emPausa = (f, d) => f.pausas.some(p => d >= p.de && d <= p.ate);
/** Trechos do plano: as versões antigas (cada uma até `ate`) e a de agora, sem fim. */
export function trechos(f) {
  const out = []; let de = f.inicio;
  for (const a of f.antes) { if (a.ate >= de) out.push({ de, ate: a.ate, freq: a.freq, valor: a.valor, dia: a.dia }); de = somaDias(a.ate, 1); }
  out.push({ de, ate: '9999-12-31', freq: f.freq, valor: f.valor, dia: f.dia });
  return out;
}
/** Dias de mesada entre `de` e `ate` (inclusive), sem as pausas: [{ data, per, valor }]. */
export function ocorrencias(f, de, ate) {
  const out = [];
  for (const t of trechos(f)) {
    if (t.freq === 'nenhuma' || !(t.valor > 0)) continue;
    const a = de > t.de ? de : t.de, b = ate < t.ate ? ate : t.ate; if (a > b) continue;
    if (t.freq === 'semanal') { for (let d = somaDias(a, (t.dia - diaSemana(a) + 7) % 7); d <= b; d = somaDias(d, 7)) if (!emPausa(f, d)) out.push({ data: d, per: per('semanal', d), valor: t.valor }); }
    else for (let m = a.slice(0, 7); m <= b.slice(0, 7); m = somaMes(m, 1)) { const d = diaDoMes(t.dia, m); if (d >= a && d <= b && !emPausa(f, d)) out.push({ data: d, per: per('mensal', d), valor: t.valor }); }
  }
  return out;
}
const jaTem = (f, tipos, chave) => f.mov.some(m => tipos.includes(m.tipo) && m.per === chave);
/** Mesadas que já venceram e ainda não foram pagas nem puladas (dos últimos 62 dias). */
export function pendentes(f, hoje = hojeLocal()) {
  const de = somaDias(hoje, -JANELA_PENDENTE);
  return ocorrencias(f, de > f.inicio ? de : f.inicio, hoje).filter(o => !jaTem(f, ['mesada', 'pulo'], o.per));
}
/** Próximo dia de mesada depois de hoje (ou ''). */
export const proxima = (f, hoje = hojeLocal()) => ocorrencias(f, somaDias(hoje, 1), somaDias(hoje, 400))[0] || null;
/** Muda valor, frequência ou dia a partir de hoje: o que já passou continua com o plano antigo. */
export function mudaPlano(f, novo, hoje = hojeLocal()) {
  const p = plano(novo, f); if (p.freq === f.freq && p.valor === f.valor && p.dia === f.dia) return f;
  const ate = somaDias(hoje, -1), ini = f.antes.length ? somaDias(f.antes.at(-1).ate, 1) : f.inicio;
  if (ini <= ate) {
    const todas = [...f.antes, { ate, freq: f.freq, valor: f.valor, dia: f.dia }], sai = todas.slice(0, Math.max(0, todas.length - MAX_VERSOES));
    f.antes = todas.slice(-MAX_VERSOES); if (sai.length) f.inicio = somaDias(sai.at(-1).ate, 1); // o mais antigo sai: o começo anda junto
  }
  Object.assign(f, p); return f;
}

/* ---------- Saldos ---------- */
/** Saldo de cada pote até a data (inclusive; sem data, tudo). */
export function saldos(f, ate = '9999-12-31') {
  const s = { ...f.inicial };
  for (const m of f.mov) if (m.data <= ate && contaNoSaldo(m)) s[m.pote] += m.valor;
  return { ...s, total: POTES.reduce((a, k) => a + s[k], 0) };
}
/** Adiantamento ainda não descontado. */
export const adiantAberto = f => Math.max(0, f.mov.reduce((a, m) => a + (m.tipo === 'adiant' ? m.valor : 0) - (m.tipo === 'mesada' ? m.abat : 0), 0));
/** Valor de uma mesada "cheia" de agora (limite do adiantamento). */
export const mesadaAtual = f => f.freq === 'nenhuma' ? 0 : f.valor;
/** Quanto ainda dá para adiantar: no máximo uma mesada no total. */
export const podeAdiantar = f => Math.max(0, mesadaAtual(f) - adiantAberto(f));

/* ---------- Movimentos ---------- */
const mov = (f, x) => ({ id: novoId(), data: x.data, tipo: x.tipo, pote: x.pote || 'gastar', valor: x.valor, desc: S(x.desc || '', 60), per: x.per || '', grupo: x.grupo || '', tx: '', abat: x.abat || 0 });
const poe = (f, ms) => { f.mov = [...f.mov, ...ms].sort((a, b) => a.data.localeCompare(b.data)); enxuga(f); return ms; };
/** Reparte um valor entre os potes pela porcentagem de cada um, sem perder centavo. */
export const divide = (valor, potes) => Object.fromEntries(POTES.map((k, i) => [k, reparte(valor, POTES.map(p => potes[p]))[i]]));
/**
 * Paga uma mesada (uma ocorrência). Desconta o adiantamento em aberto e reparte o resto nos potes.
 * A chave `per` impede pagar o mesmo período duas vezes (dois responsáveis confirmando juntos no grupo). Devolve { grupo, movs, liquido, abat } ou null se já foi paga.
 */
export function pagar(f, oc, { data = oc.data } = {}) {
  if (jaTem(f, ['mesada', 'pulo'], oc.per)) return null;
  const abat = Math.min(oc.valor, adiantAberto(f)), liquido = oc.valor - abat, grupo = novoId(), partes = divide(liquido, f.potes);
  const desc = abat ? `${R$(oc.valor)} menos ${R$(abat)} do adiantamento` : '';
  const ms = POTES.filter(k => partes[k] > 0 || (k === 'gastar' && !liquido)).map((k, i) => mov(f, { data, tipo: 'mesada', pote: k, valor: partes[k], desc, per: oc.per, grupo, abat: i === 0 ? abat : 0 }));
  return { grupo, movs: poe(f, ms), liquido, abat };
}
/** Pula uma mesada (pausa combinada, viagem…): marca o período sem mexer no saldo. */
export function pular(f, oc, data = oc.data) { if (jaTem(f, ['mesada', 'pulo'], oc.per)) return null; const grupo = novoId(); return { grupo, movs: poe(f, [mov(f, { data, tipo: 'pulo', valor: 0, per: oc.per, grupo })]) }; }
/** Gasto de um pote. Maior que o saldo do pote: erro com `falta` (o app oferece adiantar, se der). */
export function gastar(f, { valor, pote = 'gastar', desc = '', data, tipo = 'gasto' }) {
  if (!(valor > 0)) throw erro('Informe o valor.');
  const tem = saldos(f)[pote];
  if (valor > tem) throw erro(`Falta ${R$(valor - tem)} no pote ${NOME_POTE[pote].toLowerCase()}.`, { falta: valor - tem, pote });
  const grupo = novoId(); return { grupo, movs: poe(f, [mov(f, { data, tipo, pote, valor: -valor, desc, grupo })]) };
}
/** Guardou: passa do pote gastar para o pote guardar (ou entre quaisquer dois potes). */
export function guardar(f, { valor, de = 'gastar', para = 'guardar', desc = '', data }) {
  if (!(valor > 0)) throw erro('Informe o valor.');
  if (de === para) throw erro('Escolha dois potes diferentes.');
  const tem = saldos(f)[de]; if (valor > tem) throw erro(`O pote ${NOME_POTE[de].toLowerCase()} tem só ${R$(tem)}.`, { falta: valor - tem, pote: de });
  const grupo = novoId();
  return { grupo, movs: poe(f, [mov(f, { data, tipo: 'guardou', pote: de, valor: -valor, desc, grupo }), mov(f, { data, tipo: 'guardou', pote: para, valor, desc, grupo })]) };
}
/** Ganhou extra (tarefa extra, presente, venda de um brinquedo): num pote ou dividido como a mesada (pote 'dividir'). */
export function extra(f, { valor, desc = '', data, pote = 'dividir' }) {
  if (!(valor > 0)) throw erro('Informe o valor.');
  const grupo = novoId(), partes = pote === 'dividir' ? divide(valor, f.potes) : { gastar: 0, guardar: 0, doar: 0, [pote]: valor };
  return { grupo, movs: poe(f, POTES.filter(k => partes[k] > 0).map(k => mov(f, { data, tipo: 'extra', pote: k, valor: partes[k], desc, grupo }))) };
}
/** Adiantamento: vai para o pote gastar e é descontado da próxima mesada. No máximo uma mesada em aberto. */
export function adiantar(f, { valor, data, desc = '' }) {
  if (!(valor > 0)) throw erro('Informe o valor.');
  if (f.freq === 'nenhuma') throw erro('Sem mesada combinada não há adiantamento.');
  const lim = podeAdiantar(f); if (valor > lim) throw erro(lim ? `O adiantamento vai até uma mesada: dá para adiantar no máximo ${R$(lim)}.` : 'Já existe um adiantamento do tamanho de uma mesada. Ele precisa ser descontado antes de outro.', { limite: lim });
  const grupo = novoId(); return { grupo, movs: poe(f, [mov(f, { data, tipo: 'adiant', pote: 'gastar', valor, desc: desc || 'Descontado da próxima mesada', grupo })]) };
}
/** Desfaz um grupo de movimentos (um pagamento, um gasto…). Devolve os ids de lançamentos do adulto para apagar. */
export function desfazer(f, grupo) { const sai = f.mov.filter(m => m.grupo === grupo); f.mov = f.mov.filter(m => m.grupo !== grupo); return [...new Set(sai.map(m => m.tx).filter(Boolean))]; }
const erro = (msg, extra = {}) => Object.assign(new Error(msg), extra);

/* ---------- Juros dos pais (opcional) ---------- */
/**
 * Menor saldo do pote guardar no fim de cada dia do mês (a partir do dia em que os juros foram ligados). Usar o menor evita a manobra de guardar no dia 30 e tirar no dia 1.
 * Os juros de um mês não contam para o menor saldo do mesmo mês.
 */
export function menorSaldo(f, ym, pote = 'guardar') {
  const ini = f.juros.desde && f.juros.desde > ym + '-01' ? f.juros.desde : ym + '-01', fim = `${ym}-${ultimoDia(ym)}`;
  if (ini > fim) return 0;
  const conta = m => m.pote === pote && contaNoSaldo(m) && !(m.tipo === 'juros' && m.per === 'j:' + ym);
  let s = f.inicial[pote], menor = Infinity, i = 0; const ms = f.mov.filter(conta);
  for (; i < ms.length && ms[i].data < ini; i++) s += ms[i].valor;
  // Saldo no fim de cada dia, do primeiro ao último dia que conta.
  for (let d = ini; d <= fim; d = somaDias(d, 1)) { for (; i < ms.length && ms[i].data === d; i++) s += ms[i].valor; if (s < menor) menor = s; }
  return Math.max(0, menor);
}
/** Juros do mês: piso(menor saldo × %), limitado ao teto (teto 0 = sem teto). */
export const contaJuros = (menor, pct, teto) => { const j = Math.floor(menor * pct / 10000); return teto > 0 ? Math.min(teto, j) : j; };
/** Juros de um mês já fechado: { ym, per, menor, valor }. */
export function jurosDoMes(f, ym) { const menor = menorSaldo(f, ym); return { ym, per: 'j:' + ym, menor, valor: contaJuros(menor, f.juros.pct, f.juros.teto) }; }
/** Juros prontos para confirmar no dia 1: o mês passado, com os juros ligados agora e desde antes do fim daquele mês, ainda não lançados. */
export function jurosPendente(f, hoje = hojeLocal()) {
  if (!f.juros.ligado || !(f.juros.pct > 0)) return null;
  const ym = somaMes(hoje.slice(0, 7), -1);
  if (!f.juros.desde || f.juros.desde > `${ym}-${ultimoDia(ym)}` || jaTem(f, ['juros'], 'j:' + ym)) return null;
  const j = jurosDoMes(f, ym); return j.valor > 0 ? j : null;
}
export function confirmarJuros(f, j, data) { if (jaTem(f, ['juros'], j.per)) return null; const grupo = novoId(); return { grupo, movs: poe(f, [mov(f, { data, tipo: 'juros', pote: 'guardar', valor: j.valor, desc: `Juros de ${nomeMes(j.ym)}`, per: j.per, grupo })]) }; }
/** 12 meses de juros compostos sobre um saldo parado, com o teto: [{ mes, juros, saldo }]. */
export function simulaJuros(saldo, pct, teto, meses = 12) { const out = []; let s = saldo; for (let i = 1; i <= meses; i++) { const j = contaJuros(s, pct, teto); s += j; out.push({ mes: i, juros: j, saldo: s }); } return out; }
/** Só para comparar: quanto um saldo renderia num mês com uma taxa anual (sem contar a TR nem imposto). */
export const bancoSeria = (saldo, taxaAnual) => taxaAnual > 0 ? Math.floor(saldo * (Math.pow(1 + taxaAnual / 100, 1 / 12) - 1)) : 0;

/* ---------- Metas da criança ---------- */
/** Quanto entra no pote guardar por semana com a mesada de agora. */
export const guardaPorSemana = f => f.freq === 'nenhuma' ? 0 : Math.round(f.valor * f.potes.guardar / 100 / (f.freq === 'mensal' ? 52 / 12 : 1));
/** Metas abertas na ordem: o pote guardar vai enchendo a primeira, depois a segunda… { id, nome, alvo, tem, falta, pct, semanas }. */
export function statusMetas(f) {
  let resta = saldos(f).guardar; const ps = guardaPorSemana(f);
  return f.metas.filter(m => !m.feita).map(m => {
    const tem = Math.min(resta, m.alvo); resta -= tem; const falta = m.alvo - tem;
    return { ...m, tem, falta, pct: m.alvo ? Math.round(tem / m.alvo * 100) : 0, semanas: !falta ? 0 : ps > 0 ? Math.ceil(falta / ps) : null };
  });
}
/** "Comprou a meta": sai do pote guardar e a meta fica marcada como feita (uma comemoração só). */
export function alcancar(f, metaId, data) {
  const m = f.metas.find(x => x.id === metaId && !x.feita); if (!m) throw erro('Meta não encontrada.');
  const r = gastar(f, { valor: m.alvo, pote: 'guardar', desc: m.nome, data, tipo: 'meta' }); m.feita = data; return r;
}

/* ---------- Lançamento do adulto (opcional) ---------- */
/** Lançamento no extrato dos pais para o dinheiro que sai de verdade (mesada, extra, juros, adiantamento): um só por pagamento. */
export function lancamento(state, f, r, tipo, data) {
  const valor = r.movs.reduce((a, m) => a + Math.max(0, m.valor), 0); if (!(valor > 0)) return null;
  const cat = (state.centers || []).some(c => c.id === 'educacao') ? 'educacao' : 'outros';
  const t = { id: novoId(), date: data, desc: `${NOME_TIPO[tipo]} (${f.apelido})`.slice(0, 300), amount: -valor, cat, account: 'Manual', fitid: '', importId: '', review: false, manual: true, src: 'mesada' };
  for (const m of r.movs) m.tx = t.id;
  return t;
}

/* ---------- Filhos ---------- */
export function novoFilho({ apelido, emoji, idade, freq, valor, dia, potes, inicio, juros }, hoje = hojeLocal()) {
  const sug = sugestao(idade);
  return filho({ apelido, emoji, idade, idadeEm: hoje.slice(0, 7), freq: freq ?? sug.freq, valor: valor ?? sug.valor, dia: dia ?? sug.dia, potes, juros, inicio: inicio || hoje }, hoje);
}
/** Valida o que foi digitado para um filho. Lança erro com explicação. */
export function confereFilho({ apelido, idade, freq, valor, potes }) {
  const a = S(apelido, 60);
  if (!a) throw erro('Escreva um apelido.');
  if (a.length > 20) throw erro('Use um apelido curto, de até 20 letras.');
  if (/\s\S+\s\S+/.test(a)) throw erro('Use só o apelido, sem nome completo.');
  if (!(Number.isInteger(idade) && idade >= 3 && idade <= 17)) throw erro('A idade vai de 3 a 17 anos.');
  if (freq !== 'nenhuma' && !(valor > 0)) throw erro('Informe o valor da mesada ou escolha "Sem mesada".');
  const t = POTES.reduce((s, k) => s + (potes?.[k] ?? -1000), 0);
  if (!POTES.every(k => Number.isInteger(potes?.[k]) && potes[k] >= 0) || t !== 100) throw erro(`Os potes precisam somar 100%. Agora somam ${t}%.`);
  return true;
}
/** Exclui um filho e tudo dele. Devolve os ids dos lançamentos do adulto ligados a ele (que continuam no extrato). */
export function excluir(m, id) { const f = m.filhos.find(x => x.id === id); m.filhos = m.filhos.filter(x => x.id !== id); return f ? [...new Set(f.mov.map(x => x.tx).filter(Boolean))] : []; }

/* ---------- Lembretes do aparelho (tipo 'mesada') ---------- */
/**
 * Dia da mesada (no modo discreto, texto genérico); dia 1 com os juros ligados; e uma vez por ano para atualizar idade e valor.
 * Nenhum aviso vai para a criança e não há lembrete diário. Cada um: { tipo, data, titulo, texto, tela, tag }.
 */
export function lembretes(state, de, ate, { discreto = false } = {}) {
  const out = [], fs = state?.mesada?.filhos; if (!Array.isArray(fs) || !ehData(de) || !ehData(ate)) return out;
  const add = (data, texto, tag) => { if (data >= de && data <= ate) out.push({ tipo: 'mesada', data, titulo: 'Mesada', texto, tela: 'mesada', tag }); };
  for (const f of fs) {
    try {
      for (const o of ocorrencias(f, de, ate)) add(o.data, discreto ? 'Hoje tem mesada para lançar.' : `Hoje é dia da mesada: ${f.apelido} (${R$(o.valor)}).`, `${f.id}-${o.per}`);
      if (f.juros?.ligado) for (let m = de.slice(0, 7); m <= ate.slice(0, 7); m = somaMes(m, 1)) if (f.juros.desde && f.juros.desde < m + '-01')
        add(m + '-01', discreto ? 'Tem um lançamento da mesada para confirmar.' : `Os juros de ${nomeMes(somaMes(m, -1))} estão prontos para confirmar (${f.apelido}).`, `${f.id}-j${m}`);
      for (let m = somaMes(f.idadeEm, 12); m <= ate.slice(0, 7); m = somaMes(m, 12)) add(m + '-01', discreto ? 'Hora de revisar a mesada.' : `Atualize a idade e o valor da mesada: ${f.apelido}.`, `${f.id}-a${m}`);
    } catch { /* um filho com dado estranho não derruba os outros */ }
  }
  return out.sort((a, b) => a.data.localeCompare(b.data));
}
