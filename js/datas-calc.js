// Datas do calendário brasileiro: feriados nacionais e bancários, Páscoa, dias úteis, próximo dia útil e N-ésimo dia útil do mês.
// Puro (sem DOM), testável no Node. Datas sempre 'AAAA-MM-DD' (dia do calendário, sem hora nem fuso).
// Fontes (lidas em 31/12/2026): feriados nacionais pela Lei 662/1949, Lei 6.802/1980, Lei 9.093/1995 e Lei 14.759/2023 (20 de novembro, desde 2024);
// calendário oficial de 2026 e 2027 do Ministério da Gestão (Agência Gov); feriados bancários pela Febraban (Carnaval e Corpus Christi; 31/12 sem expediente ao público);
// 5º dia útil do salário: CLT, art. 459, §1º, com o sábado contando como dia útil (IN SRT 1/1989, mantida pela IN MTP 2/2021).
// Feriados estaduais e municipais não entram: quem precisar passa a lista em `extras`.

const z = n => String(n).padStart(2, '0');
const ms = iso => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
const deMs = t => new Date(t).toISOString().slice(0, 10);
export const ehData = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && deMs(ms(s)) === s;
export const iso = (ano, mes, dia) => `${ano}-${z(mes)}-${z(dia)}`;
export const somaDias = (d, n) => deMs(ms(d) + n * 864e5);
export const diasNoMes = (ano, mes) => new Date(Date.UTC(ano, mes, 0)).getUTCDate();
/** Dia da semana: 0 = domingo ... 6 = sábado. */
export const diaSemana = d => new Date(ms(d)).getUTCDay();

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher, calendário gregoriano). */
export function pascoa(Y) {
  const a = Y % 19, b = Math.floor(Y / 100), c = Y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return iso(Y, Math.floor(n / 31), (n % 31) + 1);
}

/** Feriados nacionais de data fixa: [MM-DD, nome, desde o ano]. */
export const FIXOS = [
  ['01-01', 'Confraternização Universal', 0], ['04-21', 'Tiradentes', 0], ['05-01', 'Dia do Trabalho', 0], ['09-07', 'Independência do Brasil', 0],
  ['10-12', 'Nossa Senhora Aparecida', 0], ['11-02', 'Finados', 0], ['11-15', 'Proclamação da República', 0], ['11-20', 'Dia Nacional de Zumbi e da Consciência Negra', 2024], ['12-25', 'Natal', 0],
];
/** Feriado nacional de data fixa (o 20 de novembro é nacional desde 2024). Os móveis, como a Sexta-feira Santa, não entram aqui. */
export const feriadoFixo = d => FIXOS.some(([md, , desde]) => md === d.slice(5) && +d.slice(0, 4) >= desde);

const cache = new Map();
/**
 * Feriados de um ano, como Map de data → nome, em ordem.
 * tipo 'nacional': os fixos + Sexta-feira Santa (Paixão de Cristo).
 * tipo 'bancario': os nacionais + Carnaval (segunda e terça) + Corpus Christi + 31/12 (sem expediente ao público, Febraban).
 * tipo 'b3': os bancários + 24/12 (dias sem pregão na bolsa).
 */
export function feriados(ano, tipo = 'nacional') {
  const k = ano + tipo; if (cache.has(k)) return cache.get(k);
  const p = pascoa(ano), l = FIXOS.filter(([, , desde]) => ano >= desde).map(([md, n]) => [`${ano}-${md}`, n]);
  l.push([somaDias(p, -2), 'Sexta-feira Santa (Paixão de Cristo)']);
  if (tipo === 'bancario' || tipo === 'b3') l.push([somaDias(p, -48), 'Carnaval (segunda-feira)'], [somaDias(p, -47), 'Carnaval (terça-feira)'], [somaDias(p, 60), 'Corpus Christi'], [`${ano}-12-31`, 'Último dia do ano (sem expediente bancário)']);
  if (tipo === 'b3') l.push([`${ano}-12-24`, 'Véspera de Natal (sem pregão)']);
  const m = new Map(l.sort(([a], [b]) => a.localeCompare(b))); cache.set(k, m); return m;
}
/** Quarta-feira de Cinzas (ponto facultativo até as 14h; a B3 abre às 13h). */
export const cinzas = ano => somaDias(pascoa(ano), -46);
/** Nome do feriado na data, ou ''. */
export const feriado = (d, tipo = 'nacional') => feriados(+d.slice(0, 4), tipo).get(d) || '';

/**
 * Se a data é dia útil. Opções:
 * - sabado: conta o sábado como útil (true para o prazo do salário; false, o padrão, para bancos e prazos de pagamento);
 * - tipo: 'nacional' (padrão), 'bancario' ou 'b3', a lista de feriados que vale;
 * - extras: datas a mais sem expediente (feriado estadual ou municipal), lista ou Set de 'AAAA-MM-DD'.
 */
export function ehDiaUtil(d, { sabado = false, tipo = 'nacional', extras = null } = {}) {
  const w = diaSemana(d);
  if (w === 0 || (w === 6 && !sabado)) return false;
  if (feriados(+d.slice(0, 4), tipo).has(d)) return false;
  return !(extras && (extras instanceof Set ? extras.has(d) : extras.includes(d)));
}
/** Dia útil bancário: sem sábado, domingo, feriado nacional, Carnaval, Corpus Christi e 31/12. */
export const ehDiaUtilBancario = (d, extras = null) => ehDiaUtil(d, { tipo: 'bancario', extras });

/** A própria data, se for dia útil; senão, o próximo dia útil. Com `depois: true`, sempre um dia útil depois da data. */
export function proximoDiaUtil(d, { depois = false, ...op } = {}) {
  let x = depois ? somaDias(d, 1) : d;
  for (let i = 0; i < 400 && !ehDiaUtil(x, op); i++) x = somaDias(x, 1);
  return x;
}
/** A própria data, se for dia útil; senão, o dia útil anterior. Com `antes: true`, sempre um dia útil antes. */
export function diaUtilAnterior(d, { antes = false, ...op } = {}) {
  let x = antes ? somaDias(d, -1) : d;
  for (let i = 0; i < 400 && !ehDiaUtil(x, op); i++) x = somaDias(x, -1);
  return x;
}
/** Vencimento que cai em dia sem expediente bancário vai para o próximo dia útil bancário (pode ser pago nesse dia sem multa). */
export const vencimentoBancario = (d, extras = null) => proximoDiaUtil(d, { tipo: 'bancario', extras });

/** N-ésimo dia útil do mês (mes de 1 a 12). n = -1 dá o último dia útil. Devolve '' se o mês não tiver tantos dias úteis. */
export function nDiaUtil(ano, mes, n, op = {}) {
  const fim = diasNoMes(ano, mes);
  if (n < 0) { const u = diaUtilAnterior(iso(ano, mes, fim), op); return u.slice(0, 7) === iso(ano, mes, 1).slice(0, 7) ? u : ''; }
  let c = 0;
  for (let dd = 1; dd <= fim; dd++) { const x = iso(ano, mes, dd); if (ehDiaUtil(x, op) && ++c === n) return x; }
  return '';
}
/** Prazo do salário mensal: 5º dia útil do mês, contando o sábado (CLT, art. 459, §1º). Domingo e feriado não contam. */
export const quintoDiaUtil = (ano, mes, extras = null) => nDiaUtil(ano, mes, 5, { sabado: true, extras });
/** Último dia útil do mês (sem sábado), pela lista de feriados pedida. */
export const ultimoDiaUtil = (ano, mes, op = {}) => nDiaUtil(ano, mes, -1, op);

/** Dias úteis de `a` (exclusive) até `b` (inclusive), como contam os prazos e o CDI. Negativo se b vier antes de a. */
export function diasUteisEntre(a, b, op = {}) {
  if (a === b) return 0;
  const [de, ate, s] = a < b ? [a, b, 1] : [b, a, -1];
  let n = 0; for (let x = somaDias(de, 1); x <= ate; x = somaDias(x, 1)) if (ehDiaUtil(x, op)) n++;
  return n * s;
}
/** Soma N dias úteis a uma data (N negativo volta). */
export function somaDiasUteis(d, n, op = {}) {
  let x = d, f = n < 0 ? -1 : 1;
  for (let k = Math.abs(n); k > 0;) { x = somaDias(x, f); if (ehDiaUtil(x, op)) k--; }
  return x;
}
