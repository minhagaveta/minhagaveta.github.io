// Cálculos de imóvel, carro e grandes compras: SAC x Price, amortização extra, alugar ou comprar, consórcio, carro x aplicativo e horas de trabalho.
// Puro (sem DOM), testável no Node. Dinheiro em centavos inteiros; taxas em % (ex.: 11,5 = 11,5% ao ano).

/* ---------- Taxas ---------- */
/** Taxa mensal (fração) equivalente a uma taxa efetiva anual em %. */
export const mensal = aa => (1 + (aa || 0) / 100) ** (1 / 12) - 1;
/** Taxa efetiva anual (%) de uma taxa mensal (fração). */
export const anual = i => ((1 + i) ** 12 - 1) * 100;
/** Parcela fixa da tabela Price (centavos, sem arredondar). pv em centavos, i fração ao mês, n meses. */
export const pmt = (pv, i, n) => n <= 0 ? 0 : i === 0 ? pv / n : pv * i / (1 - (1 + i) ** -n);
export const IR_APLICACAO = 0.15; // IR de aplicações acima de 2 anos
/** Rendimento líquido padrão de uma aplicação que paga 100% do CDI, depois do IR de 15%. */
export const rendLiquido = cdi => Math.round(cdi * (1 - IR_APLICACAO) * 100) / 100;

/* ---------- Financiamento ---------- */
/**
 * Tabela de um financiamento mês a mês.
 * p = { pv (centavos), i (fração ao mês), n (meses), sistema: 'sac'|'price', mip (centavos no 1º mês, cai com o saldo), dfi e adm (centavos fixos por mês),
 *       extra (centavos), extraTipo: 'unico'|'mensal', extraMes (mês do valor único ou do início do mensal), modo: 'prazo'|'parcela' }
 * Cada linha: { m, juros, amort, parcela (juros + amortização), seguros, adm, total (o que sai do bolso no mês, sem o extra), extra, saldo }.
 */
export function financiamento(p) {
  const pv = Math.max(0, Math.round(p.pv || 0)), i = Math.max(0, p.i || 0), n = Math.max(1, Math.min(600, Math.round(p.n || 1))), sac = p.sistema === 'sac';
  const mip = p.mip || 0, dfi = p.dfi || 0, adm = p.adm || 0, extra = Math.max(0, p.extra || 0), mensalX = p.extraTipo === 'mensal', mesX = Math.max(1, p.extraMes || 1), reduzParcela = p.modo === 'parcela';
  let saldo = pv, A = pv / n, P = Math.round(pmt(pv, i, n));
  const linhas = [];
  for (let m = 1; saldo > 0 && m <= n; m++) {
    const juros = Math.round(saldo * i);
    let amort = sac ? Math.round(A) : P - juros;
    if (amort > saldo || m === n) amort = saldo;
    amort = Math.max(0, amort);
    const seguros = Math.round(mip * saldo / (pv || 1)) + dfi;
    saldo -= amort;
    let x = (mensalX ? m >= mesX : m === mesX) ? Math.min(extra, saldo) : 0;
    saldo -= x;
    if (x > 0 && reduzParcela && n - m > 0) { A = saldo / (n - m); P = Math.round(pmt(saldo, i, n - m)); }
    linhas.push({ m, juros, amort, parcela: juros + amort, seguros, adm, total: juros + amort + seguros + adm, extra: x, saldo });
  }
  const soma = k => linhas.reduce((a, l) => a + l[k], 0);
  return { linhas, meses: linhas.length, juros: soma('juros'), encargos: soma('seguros') + soma('adm'), extras: soma('extra'), pago: soma('total') + soma('extra'),
    primeira: linhas[0]?.total || 0, ultima: linhas.at(-1)?.total || 0 };
}
/** Resumo por ano da tabela: [{ ano, total, juros, amort, encargos, extra, saldo }]. */
export function porAno(linhas) {
  const out = [];
  for (const l of linhas) {
    const a = Math.ceil(l.m / 12), r = out[a - 1] ||= { ano: a, total: 0, juros: 0, amort: 0, encargos: 0, extra: 0, saldo: 0 };
    r.total += l.total; r.juros += l.juros; r.amort += l.amort; r.encargos += l.seguros + l.adm; r.extra += l.extra; r.saldo = l.saldo;
  }
  return out;
}
/** Compara o financiamento com e sem a amortização extra: { base, com, economia (juros a menos), mesesAMenos, parcelaAntes, parcelaDepois }. */
export function amortizacaoExtra(p) {
  const base = financiamento({ ...p, extra: 0 }), com = financiamento(p), depois = com.linhas.find(l => l.m > (p.extraMes || 1));
  return { base, com, economia: base.juros - com.juros, mesesAMenos: base.meses - com.meses, parcelaAntes: base.linhas.find(l => l.m > (p.extraMes || 1))?.total || 0, parcelaDepois: depois?.total || 0 };
}

/* ---------- Alugar ou comprar ---------- */
/**
 * Patrimônio mês a mês de quem compra e de quem aluga, com o mesmo dinheiro por mês.
 * p = { valor, entrada, custos (% de ITBI e cartório), sistema, i (fração ao mês do financiamento), n, mip, dfi, adm,
 *       aluguel (centavos), reajuste (% ao ano), valoriz (% ao ano), rend (% ao ano, líquido), anos }
 * Regra: cada mês os dois gastam o maior valor entre a parcela e o aluguel. Quem gasta menos investe a diferença.
 * Quem aluga começa investindo a entrada e os custos de compra. Quem compra fica com o imóvel (valorizado) menos o saldo devedor.
 */
export function alugarComprar(p) {
  const valor = Math.max(0, p.valor || 0), entrada = Math.min(valor, Math.max(0, p.entrada || 0)), custo = Math.round(valor * (p.custos || 0) / 100);
  const fin = financiamento({ pv: valor - entrada, i: p.i, n: p.n, sistema: p.sistema, mip: p.mip, dfi: p.dfi, adm: p.adm });
  const r = mensal(p.rend), g = mensal(p.valoriz), N = Math.max(1, Math.min(50, Math.round(p.anos || 1))) * 12;
  let invC = 0, invA = entrada + custo, imovel = valor, aluguel = p.aluguel || 0, gastoC = entrada + custo, gastoA = 0;
  const serie = [{ m: 0, comprar: entrada, alugar: invA }];
  for (let m = 1; m <= N; m++) {
    if (m > 1 && (m - 1) % 12 === 0) aluguel *= 1 + (p.reajuste || 0) / 100;
    const l = fin.linhas[m - 1], parcela = l?.total || 0, saldo = l ? l.saldo : 0, orc = Math.max(parcela, aluguel);
    invC = invC * (1 + r) + (orc - parcela); invA = invA * (1 + r) + (orc - aluguel); imovel *= 1 + g; gastoC += parcela; gastoA += aluguel;
    serie.push({ m, comprar: Math.round(imovel - saldo + invC), alugar: Math.round(invA), imovel: Math.round(imovel), saldo, invC: Math.round(invC), aluguel: Math.round(aluguel), parcela });
  }
  const fim = serie.at(-1), ganha = fim.comprar >= fim.alugar ? 'comprar' : 'alugar', lado = x => x.comprar === x.alugar ? ganha : x.comprar > x.alugar ? 'comprar' : 'alugar'; // empate conta para quem termina à frente
  let k = serie.length - 1; while (k > 0 && lado(serie[k - 1]) === ganha) k--;
  return { serie, fin, custo, ganha, diferenca: Math.abs(fim.comprar - fim.alugar), virada: k, gastoComprar: gastoC, gastoAlugar: Math.round(gastoA), final: { comprar: fim.comprar, alugar: fim.alugar, imovel: fim.imovel, saldo: fim.saldo } };
}

/* ---------- Consórcio ou financiamento ---------- */
/**
 * p = { carta (centavos), adm (% total), fundo (% do fundo de reserva), prazo (meses), contemplacao (mês), lance (centavos, do próprio bolso),
 *       i (fração ao mês do financiamento), prazoFin (meses), entradaFin (centavos), rend (% ao ano líquido, para "guardar e comprar à vista") }
 * Sem reajuste da carta (na vida real ela costuma ser corrigida todo ano por um índice).
 */
export function consorcio(p) {
  const carta = Math.max(0, p.carta || 0), n = Math.max(1, Math.min(600, Math.round(p.prazo || 1))), k = Math.max(1, Math.min(n, Math.round(p.contemplacao || 1)));
  const total = Math.round(carta * (1 + ((p.adm || 0) + (p.fundo || 0)) / 100)), parcela = Math.round(total / n);
  const pagoAte = parcela * k, lance = Math.max(0, Math.min(p.lance || 0, total - pagoAte)), resto = total - pagoAte - lance, parcelaDepois = n > k ? Math.round(resto / (n - k)) : 0;
  const mesesDepois = n - k, fundoValor = Math.round(carta * (p.fundo || 0) / 100);
  const entradaFin = Math.min(carta, Math.max(0, p.entradaFin || 0));
  const fin = financiamento({ pv: carta - entradaFin, i: p.i, n: p.prazoFin, sistema: 'price' });
  // Guardar a mesma parcela do consórcio numa aplicação até juntar o valor da carta.
  const r = mensal(p.rend); let s = 0, mesesJuntar = 0;
  while (s < carta && mesesJuntar < 600 && parcela > 0) { s = s * (1 + r) + parcela; mesesJuntar++; }
  return {
    cons: { total, parcela, parcelaDepois, lance, recebe: k, custo: total - carta, fundoValor, admValor: total - carta - fundoValor, meses: n, antesDeReceber: pagoAte + lance, mesesDepois },
    fin: { parcela: fin.primeira, total: fin.pago + entradaFin, juros: fin.juros, entrada: entradaFin, meses: fin.meses, custo: fin.pago + entradaFin - carta, recebe: 1 },
    guardar: { meses: s >= carta ? mesesJuntar : null, parcela, total: parcela * mesesJuntar },
  };
}

/* ---------- Carro próprio ou aplicativo ---------- */
/**
 * Custo mensal de ter um carro e de andar de aplicativo.
 * p = { valor, deprec (% ao ano), ipva (% do valor), seguro e manut (centavos por ano), km (por mês), kml, litro (centavos), estac (centavos por mês),
 *       rend (% ao ano, custo de oportunidade), appModo: 'km'|'mensal', appKm (centavos por km), appMensal (centavos) }
 */
export function carro(p) {
  const v = Math.max(0, p.valor || 0), km = Math.max(0, p.km || 0), r = mensal(p.rend);
  const itens = [
    ['deprec', 'Perda de valor', v * (p.deprec || 0) / 100 / 12],
    ['ipva', 'IPVA', v * (p.ipva || 0) / 100 / 12],
    ['seguro', 'Seguro', (p.seguro || 0) / 12],
    ['manut', 'Manutenção', (p.manut || 0) / 12],
    ['comb', 'Combustível', p.kml > 0 ? km / p.kml * (p.litro || 0) : 0],
    ['estac', 'Estacionamento', p.estac || 0],
    ['oport', 'Rendimento perdido', v * r],
  ].map(([id, nome, x]) => ({ id, nome, valor: Math.round(x) }));
  const total = itens.reduce((a, x) => a + x.valor, 0), fixo = total - itens.find(x => x.id === 'comb').valor, porKmVar = p.kml > 0 ? (p.litro || 0) / p.kml : 0;
  const app = p.appModo === 'mensal' ? Math.round(p.appMensal || 0) : Math.round(km * (p.appKm || 0)), appPorKm = p.appModo === 'mensal' ? (km ? app / km : 0) : (p.appKm || 0);
  const equilibrio = appPorKm > porKmVar ? Math.ceil(fixo / (appPorKm - porKmVar)) : null; // km por mês a partir do qual o carro sai mais barato
  return { itens, total, porKm: km ? total / km : 0, app, appPorKm, diferenca: app - total, maisBarato: total <= app ? 'carro' : 'app', equilibrio, fixo };
}

/* ---------- Horas de trabalho ---------- */
export const DIAS_UTEIS_MES = 22;
/** Quanto de trabalho custa um preço. { valorHora (centavos), horas, dias (de trabalho), meses }. */
export function horasTrabalho({ salario, horas, preco }) {
  if (!(salario > 0) || !(horas > 0)) return { valorHora: 0, horas: 0, dias: 0, meses: 0 };
  const hrs = (preco || 0) * horas / salario;
  return { valorHora: salario / horas, horas: hrs, dias: hrs / (horas / DIAS_UTEIS_MES), meses: (preco || 0) / salario };
}

/* ---------- Estado ---------- */
// Últimas entradas de cada aba. Valores em centavos; taxas em %; rend null = usar o CDI de hoje menos IR.
export const PADRAO = {
  fin: { valor: 40000000, entrada: 8000000, juros: 11.5, prazo: 360, mip: 0, dfi: 0, adm: 2500 },
  extra: { valor: 0, tipo: 'unico', mes: 12, modo: 'prazo' },
  alugar: { sistema: 'price', aluguel: 200000, reajuste: 5, valoriz: 5, rend: null, custos: 4, anos: 10 },
  consorcio: { carta: 8000000, adm: 18, fundo: 2, prazo: 80, contemplacao: 40, lance: 0, juros: 22, prazoFin: 60, entradaFin: 0, rend: null },
  carro: { valor: 8000000, deprec: 10, ipva: 4, seguro: 300000, manut: 200000, km: 1000, kml: 11, litro: 619, estac: 0, rend: null, appModo: 'km', appKm: 250, appMensal: 0 },
  horas: { salario: 300000, horas: 176, preco: 50000 },
};
// [mínimo, máximo] de cada campo numérico; 'texto' lista as opções; os que aceitam null estão em NULOS.
const LIM = {
  fin: { valor: [0, 1e12], entrada: [0, 1e12], juros: [0, 100], prazo: [1, 600], mip: [0, 1e9], dfi: [0, 1e9], adm: [0, 1e9] },
  extra: { valor: [0, 1e12], tipo: ['unico', 'mensal'], mes: [1, 600], modo: ['prazo', 'parcela'] },
  alugar: { sistema: ['price', 'sac'], aluguel: [0, 1e10], reajuste: [-50, 100], valoriz: [-50, 100], rend: [-50, 100], custos: [0, 50], anos: [1, 50] },
  consorcio: { carta: [0, 1e12], adm: [0, 100], fundo: [0, 50], prazo: [1, 600], contemplacao: [1, 600], lance: [0, 1e12], juros: [0, 1000], prazoFin: [1, 600], entradaFin: [0, 1e12], rend: [-50, 100] },
  carro: { valor: [0, 1e11], deprec: [0, 100], ipva: [0, 20], seguro: [0, 1e9], manut: [0, 1e9], km: [0, 100000], kml: [0.1, 100], litro: [0, 1e6], estac: [0, 1e9], rend: [-50, 100], appModo: ['km', 'mensal'], appKm: [0, 1e6], appMensal: [0, 1e9] },
  horas: { salario: [0, 1e11], horas: [1, 744], preco: [0, 1e12] },
};
const NULOS = new Set(['rend']);
// Campos com casas decimais (taxas e consumo); os outros são inteiros (centavos, meses, km).
const DEC = new Set(['fin.juros', 'alugar.reajuste', 'alugar.valoriz', 'alugar.rend', 'alugar.custos', 'consorcio.adm', 'consorcio.fundo', 'consorcio.juros', 'consorcio.rend', 'carro.deprec', 'carro.ipva', 'carro.kml', 'carro.rend', 'horas.horas']);
const obj = x => x && typeof x === 'object' && !Array.isArray(x) ? x : {};
const num = (v, [a, b], d, dec) => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b ? (dec ? Math.round(v * 1e4) / 1e4 : Math.round(v)) : d;
/** Valida a chave `imovel` (últimas entradas das calculadoras). */
export function normaliza(o) {
  const src = obj(obj(o).imovel), out = {};
  for (const [aba, campos] of Object.entries(LIM)) {
    const s = obj(src[aba]), d = PADRAO[aba], r = out[aba] = {};
    for (const [k, lim] of Object.entries(campos)) {
      if (typeof lim[0] === 'string') r[k] = lim.includes(s[k]) ? s[k] : d[k];
      else if (NULOS.has(k) && (s[k] === null || s[k] === undefined)) r[k] = null;
      else r[k] = num(s[k], lim, d[k], DEC.has(aba + '.' + k));
    }
  }
  return { imovel: out };
}
