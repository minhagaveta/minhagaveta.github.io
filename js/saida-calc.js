// Saída do vermelho: avaliar proposta de acordo, prazos para limpar o nome, mínimo existencial e roteiro do superendividamento.
// Puro (sem DOM), testável no Node. Valores em centavos; taxas em fração (0,014 = 1,4% ao mês), salvo onde o nome diz "pct".
// Fontes (lidas em 30 e 31/12/2026):
// - Súmula 548 do STJ (DJe 19/10/2015): o credor pede a exclusão do nome em até 5 dias úteis do pagamento integral e efetivo.
//   https://scon.stj.jus.br/SCON/sumstj/doc.jsp?b=SUMU&sumula=548
// - CDC art. 43 §1º e Súmula 323 do STJ: a anotação fica no máximo 5 anos, contados do dia seguinte ao vencimento (REsp 1.630.659, 2018).
// - Decreto 11.150/2022, art. 3º (redação do Decreto 11.567/2023): mínimo existencial de R$ 600; art. 4º lista o que não conta.
//   STF, ADPFs 1.005, 1.006 e 1.097 (23/04/2026): o consignado passa a contar; o CMN deve revisar o valor todo ano (segue R$ 600 até lá).
// - Lei 14.181/2021 (CDC arts. 54-A, 104-A a 104-C): plano de pagamento de até 5 anos; ficam fora garantia real, imobiliário e rural.
// - Desenrola Famílias (MP 1.355/2026; Portaria MF 1.243/2026): adesão encerrada em 31/08/2026.
// - Registrato (Meu BC): https://www.gov.br/pt-br/servicos/obter-relatorio-do-sistema-de-informacoes-de-credito-scr
import { valorPresente, taxaImplicita, mensalDeAnual, liquidoCdi } from './cartoes-calc.js';
import { somaDias, somaDiasUteis, pascoa, ehData } from './datas-calc.js';

const S = (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : '';
const V = v => Number.isSafeInteger(v) && v >= 0 && v < 1e12 ? v : 0;
const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const D = v => ehData(v) ? v : '';

/** Tipos de dívida. minimo: entra na conta do mínimo existencial; plano: pode entrar no plano da Lei 14.181. */
export const TIPOS_DIVIDA = {
  cartao: { nome: 'Cartão de crédito', minimo: true, plano: true },
  cheque: { nome: 'Cheque especial', minimo: true, plano: true },
  pessoal: { nome: 'Empréstimo pessoal ou crediário', minimo: true, plano: true },
  consignado: { nome: 'Consignado', minimo: true, plano: true },
  veiculo: { nome: 'Financiamento de veículo', minimo: false, plano: false },
  imovel: { nome: 'Financiamento de imóvel', minimo: false, plano: false },
  garantia: { nome: 'Com bem em garantia', minimo: false, plano: false },
  rural: { nome: 'Crédito rural', minimo: false, plano: false },
  outro: { nome: 'Outra', minimo: true, plano: true },
};
// Veículo financiado costuma ter alienação fiduciária (garantia real): fica fora como "garantia".
export const tipoDe = d => TIPOS_DIVIDA[d?.tipo] ? d.tipo : 'outro';

/** Valores legais que mudam: troque aqui. O STF mandou o CMN revisar o mínimo todo ano. */
export const REGRAS = {
  minimo: { valor: 60000, conferido: '2026-12-31', fonte: 'Decreto 11.150/2022, art. 3º, com a redação do Decreto 11.567/2023' },
  diasLimpar: 5, anosCadastro: 5, mesesPlano: 60, maxPropostas: 5, maxN: 120,
};
/** Programa de renegociação como dado: com hoje depois de `ate`, vira só uma régua para comparar. */
export const DESENROLA = {
  nome: 'Desenrola Famílias', ate: '2026-08-31', conferido: '2026-12-30',
  fonte: 'https://www.gov.br/fazenda/pt-br/acesso-a-informacao/acoes-e-programas/novo-desenrola-brasil',
  rendaMax: 810500, contratoAte: '2026-01-31', atrasoMin: 91, atrasoMax: 730, tipos: ['cartao', 'cheque', 'pessoal'],
  jurosMax: 0.0199, nMax: 48, descMin: 0.3, descMax: 0.9, diasPrimeiraMax: 35, limitePorBanco: 1500000,
  regras: [
    'Renda de até 5 salários mínimos (R$ 8.105,00).',
    'Dívida de cartão de crédito, cheque especial ou crédito pessoal (CDC) contratada até 31/01/2026.',
    'Atraso de 91 dias a 2 anos.',
    'Desconto de 30% a 90% sobre o que era cobrado.',
    'Juros de até 1,99% ao mês, em até 48 parcelas, com a primeira em até 35 dias.',
    'Até R$ 15 mil por instituição. Dava para usar o FGTS: 20% do saldo ou R$ 1 mil, o que fosse maior.',
    'Quem aderia tinha o CPF bloqueado em sites de apostas por 12 meses.',
  ],
};
export const programaAberto = (p, hoje) => !p.ate || hoje <= p.ate;

/* ---------- Estado ---------- */
const PROP = p => {
  const n = Number.isInteger(p.n) && p.n >= 1 && p.n <= REGRAS.maxN ? p.n : 0, dias = Number.isInteger(p.diasPrimeira) && p.diasPrimeira >= 0 && p.diasPrimeira <= 365 ? p.diasPrimeira : 30;
  const o = { id: S(p.id, 60), data: D(p.data), saldoCobrado: V(p.saldoCobrado), avista: V(p.avista), entrada: V(p.entrada), parcela: V(p.parcela), n, diasPrimeira: dias, custos: V(p.custos), ...(V(p.financiado) > 0 && { financiado: V(p.financiado) }) };
  return o.id && (o.avista > 0 || (o.parcela > 0 && o.n)) ? o : null;
};
/** Campos opcionais da dívida (tipo, credor, venc, negativada, origem, propostas, acordo). Só devolve o que veio válido, para dados antigos ficarem iguais. */
export function extrasDivida(d) {
  const o = {}, x = obj(d);
  if (TIPOS_DIVIDA[x.tipo]) o.tipo = x.tipo;
  if (S(x.credor, 60)) o.credor = S(x.credor, 60);
  if (D(x.venc)) o.venc = x.venc;
  if (x.negativada === true) o.negativada = true;
  if (x.origem === 'registrato') o.origem = 'registrato';
  const ps = (Array.isArray(x.propostas) ? x.propostas : []).filter(p => p && typeof p === 'object').map(PROP).filter(Boolean).filter((p, i, a) => a.findIndex(q => q.id === p.id) === i).slice(-REGRAS.maxPropostas);
  if (ps.length) o.propostas = ps;
  const a = obj(x.acordo), ac = { ...(S(a.propostaId, 60) && { propostaId: S(a.propostaId, 60) }), ...(D(a.fechadoEm) && { fechadoEm: a.fechadoEm }), ...(D(a.pagoEm) && { pagoEm: a.pagoEm }), ...(D(a.quitadoEm) && { quitadoEm: a.quitadoEm }), ...(a.baixaConfirmada === true && { baixaConfirmada: true }) };
  if (Object.keys(ac).length) o.acordo = ac;
  return o;
}
/** state.tools.saida = { renda, essenciais }: null quando a pessoa não informou (renda 0 é um valor válido). */
export function normalizaSaida(o) {
  const x = obj(o), N = v => Number.isSafeInteger(v) && v >= 0 && v < 1e12 ? v : null;
  return { renda: N(x.renda), essenciais: N(x.essenciais) };
}

/* ---------- a) Taxa embutida do parcelamento ---------- */
/** Valor presente de n parcelas P, a primeira em `dias` dias (mês de 30 dias), com taxa i ao mês. */
export const vpDeslocado = (P, n, i, dias = 30) => i === 0 ? P * n : valorPresente(P, n, i) * (1 + i) ** (1 - dias / 30);
/** Taxa mensal que iguala `recebido` às n parcelas P, a primeira em `dias`. null se as parcelas somam menos (sai mais barato) ou se não há prazo. */
export function taxaDeslocada(recebido, P, n, dias = 30) {
  if (!(recebido > 0 && P > 0 && n >= 1)) return null;
  if (dias === 30) return taxaImplicita(recebido, P, n);
  if (P * n < recebido - 1e-9) return null;
  if (n === 1 && dias === 0) return null; // tudo pago hoje: não há prazo para cobrar juros
  let a = 0, b = 1; while (vpDeslocado(P, n, b, dias) > recebido && b < 1e3) b *= 2;
  for (let k = 0; k < 200; k++) { const m = (a + b) / 2; if (vpDeslocado(P, n, m, dias) > recebido) a = m; else b = m; }
  return (a + b) / 2;
}

/**
 * Avalia uma proposta. p: { saldoCobrado, avista, entrada, parcela, n, diasPrimeira, custos, financiado }.
 * Devolve { total, base, juros, cet, situacao, descNominal, descAvista, aMais }.
 * situacao: 'ok' (tem taxa), 'mais-barato' (parcelas somam menos que a base), 'sem-base' (sem à vista nem valor financiado),
 * 'so-avista' (proposta só à vista), 'entrada-cobre' (entrada ≥ à vista), 'sem-prazo' (1 parcela hoje), 'invalida'.
 */
export function avaliaProposta(p) {
  const x = obj(p), A = V(x.avista), E = V(x.entrada), P = V(x.parcela), n = Number.isInteger(x.n) ? x.n : 0, dias = Number.isInteger(x.diasPrimeira) ? x.diasPrimeira : 30, S0 = V(x.saldoCobrado), custos = V(x.custos);
  const temParc = P > 0 && n >= 1;
  if ((P > 0 || n) && !(temParc && n <= REGRAS.maxN)) return { situacao: 'invalida', erro: `O número de parcelas vai de 1 a ${REGRAS.maxN}.` };
  if (!temParc && !A) return { situacao: 'invalida', erro: 'Informe o valor à vista ou as parcelas.' };
  const total = temParc ? E + n * P : A;
  const desc = t => S0 > 0 ? 1 - t / S0 : null;
  const out = { total, descNominal: desc(total), descAvista: A ? desc(A) : null, juros: null, cet: null, base: null };
  if (!temParc) return { ...out, situacao: 'so-avista' };
  const base = A ? A - E : V(x.financiado);
  if (!base && !A) return { ...out, situacao: 'sem-base' };
  if (base <= 0) return { ...out, situacao: 'entrada-cobre', aMais: total - A };
  out.base = base; out.aMais = A ? total - A : total - E - base;
  const j = taxaDeslocada(base, P, n, dias);
  if (j == null) return { ...out, situacao: n === 1 && dias === 0 ? 'sem-prazo' : 'mais-barato' };
  out.juros = j;
  if (custos > 0 && custos < base) out.cet = taxaDeslocada(base - custos, P, n, dias);
  return { ...out, situacao: 'ok' };
}

/* ---------- c) Veredito ---------- */
const pctTxt = (f, d = 2) => (f * 100).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: d }) + '%';
const reais = c => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' ');
/** Rendimento da reserva ao mês (fração): CDI líquido do IR de 22,5%. cdi em % ao ano. */
export const reservaMes = cdi => mensalDeAnual(liquidoCdi(cdi) / 100);
/** Quanto sobra no mês para a parcela: renda − essenciais − outras parcelas. null sem renda informada. */
export const folgaMes = ({ renda, essenciais, outras = 0 }) => renda == null ? null : renda - (essenciais || 0) - outras;

/**
 * Compara a proposta, sem indicar produto. ctx: { cdi (% a.a.), bcMes (fração ao mês ou null), folga (centavos ou null) }.
 * Devolve { frase, linhas[], cabe (true/false/null), vsReserva ('menor'|'maior'|null), vsBC ('abaixo'|'acima'|null), economiaAvista }.
 */
export function veredito(av, p, { cdi, bcMes = null, folga = null } = {}) {
  const x = obj(p), P = V(x.parcela), linhas = [];
  const cabe = folga == null ? null : P ? folga >= P : folga >= V(x.avista);
  const fraseCabe = cabe == null ? '' : cabe ? 'cabe no seu mês' : `não cabe no seu mês (sobram ${reais(Math.max(0, folga))})`;
  let frase = '', vsReserva = null, vsBC = null, economiaAvista = null;
  if (av.situacao === 'ok') {
    const i = av.cet ?? av.juros, r = cdi != null ? reservaMes(cdi) : null;
    frase = `Você paga ${pctTxt(i)} ao mês por parcelar`;
    if (r != null) {
      vsReserva = i < r ? 'menor' : 'maior';
      if (vsReserva === 'menor') linhas.push(`Parcelar custa menos do que seu dinheiro rende guardado (cerca de ${pctTxt(r)} ao mês, com o CDI menos o IR).`);
      else if (V(x.avista)) { economiaAvista = av.aMais; linhas.push(`Se você tem o dinheiro, à vista economiza ${reais(av.aMais)}: parcelar custa mais do que seu dinheiro rende guardado (cerca de ${pctTxt(r)} ao mês).`); }
      else linhas.push(`Parcelar custa mais do que seu dinheiro rende guardado (cerca de ${pctTxt(r)} ao mês).`);
    }
    if (bcMes != null) { vsBC = i <= bcMes ? 'abaixo' : 'acima'; linhas.push(`A taxa média do crédito pessoal no Banco Central está em ${pctTxt(bcMes)} ao mês: esta proposta está ${vsBC === 'abaixo' ? 'abaixo' : 'acima'} da média.`); }
    if (av.cet != null) linhas.push(`Com as tarifas e o IOF, o custo efetivo é ${pctTxt(av.cet)} ao mês; só de juros, ${pctTxt(av.juros)}.`);
  } else if (av.situacao === 'mais-barato') frase = 'As parcelas somam menos do que o valor à vista: parcelar sai mais barato';
  else if (av.situacao === 'so-avista') frase = `Proposta à vista de ${reais(V(x.avista))}`;
  else if (av.situacao === 'entrada-cobre') frase = 'A entrada já cobre o valor à vista: as parcelas são só custo a mais';
  else if (av.situacao === 'sem-prazo') frase = 'Tudo é pago hoje, então não há juros a calcular';
  else if (av.situacao === 'sem-base') frase = 'Sem o valor à vista ou o valor financiado, não dá para calcular os juros';
  else frase = av.erro || 'Confira os valores da proposta';
  if (av.descNominal != null) linhas.push(av.descNominal >= 0 ? `No total você paga ${reais(av.total)}: ${pctTxt(av.descNominal, 1)} a menos do que o saldo cobrado hoje.` : `No total você paga ${reais(av.total)}: ${pctTxt(-av.descNominal, 1)} a mais do que o saldo cobrado hoje.`);
  if (av.descAvista != null && av.situacao !== 'so-avista') linhas.push(`À vista, o desconto sobre o saldo cobrado é de ${pctTxt(av.descAvista, 1)}.`);
  else if (av.descAvista != null) linhas.push(av.descAvista >= 0 ? `Desconto de ${pctTxt(av.descAvista, 1)} sobre o saldo cobrado hoje.` : `${pctTxt(-av.descAvista, 1)} a mais do que o saldo cobrado hoje.`);
  if (cabe == null) linhas.push('Informe a sua renda e os gastos essenciais para saber se cabe no mês.');
  return { frase: (fraseCabe ? `${frase}; ${fraseCabe}` : frase) + '.', linhas, cabe, vsReserva, vsBC, economiaAvista };
}

/** A dívida como fica com o acordo, para a simulação: { balance: valor presente, rate (centésimos de %), min: parcela }. */
export function dividaComAcordo(d, p, av) {
  const P = V(p.parcela), n = p.n, i = av.situacao === 'ok' ? av.juros : 0;
  if (!(P > 0 && n >= 1)) return { ...d, balance: 0 };
  return { ...d, balance: Math.round(vpDeslocado(P, n, i, 30)), rate: Math.round(i * 10000), min: P };
}
/** Troca a dívida `id` pela versão com acordo. */
export const listaComAcordo = (ds, id, p, av) => ds.map(d => d.id === id ? dividaComAcordo(d, p, av) : d);

/** Régua do Desenrola para uma proposta e uma dívida: itens { txt, ok (true/false/null) }. */
export function reguaDesenrola(d, p, av, { renda = null, hoje, prog = DESENROLA } = {}) {
  const itens = [], tipo = tipoDe(d);
  itens.push({ txt: 'Tipo de dívida do programa (cartão, cheque especial ou crédito pessoal)', ok: d?.tipo ? prog.tipos.includes(tipo) : null });
  itens.push({ txt: `Renda até ${reais(prog.rendaMax)}`, ok: renda == null ? null : renda <= prog.rendaMax });
  const atraso = d?.venc && hoje ? diasEntre(d.venc, hoje) : null;
  itens.push({ txt: 'Atraso de 91 dias a 2 anos', ok: atraso == null ? null : atraso >= prog.atrasoMin && atraso <= prog.atrasoMax });
  if (av?.situacao === 'ok') itens.push({ txt: `Juros de até ${pctTxt(prog.jurosMax)} ao mês`, ok: (av.cet ?? av.juros) <= prog.jurosMax + 1e-9 });
  if (p?.n) itens.push({ txt: `Até ${prog.nMax} parcelas`, ok: p.n <= prog.nMax });
  if (av?.descNominal != null) itens.push({ txt: `Desconto de pelo menos ${pctTxt(prog.descMin, 0)} sobre o saldo cobrado`, ok: av.descNominal >= prog.descMin - 1e-9 });
  if (p?.n) itens.push({ txt: `Primeira parcela em até ${prog.diasPrimeiraMax} dias`, ok: (p.diasPrimeira ?? 30) <= prog.diasPrimeiraMax });
  return itens;
}

/* ---------- e) e f) Prazos ---------- */
const ms = iso => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
export const diasEntre = (a, b) => Math.round((ms(b) - ms(a)) / 864e5);
/** Feriados móveis que valem para o prazo: Carnaval (segunda e terça) e Corpus Christi; a Sexta-feira Santa já é nacional. */
const moveis = ano => { const p = pascoa(ano); return [somaDias(p, -48), somaDias(p, -47), somaDias(p, 60)]; };
/** Data estimada em que o credor deve ter pedido a exclusão: 5 dias úteis depois do pagamento (sem sábado, domingo e feriados nacionais). */
export function limiteLimparNome(pagoEm) {
  if (!ehData(pagoEm)) return '';
  const a = +pagoEm.slice(0, 4), extras = [...moveis(a), ...moveis(a + 1)];
  return somaDiasUteis(pagoEm, REGRAS.diasLimpar, { tipo: 'nacional', extras });
}
/** Data máxima da anotação no cadastro: dia seguinte ao vencimento + 5 anos (29/02 vira 01/03). */
export function saiDoCadastro(venc) {
  if (!ehData(venc)) return '';
  const d1 = somaDias(venc, 1), y = +d1.slice(0, 4) + REGRAS.anosCadastro, md = d1.slice(5);
  const alvo = `${y}-${md}`; return ehData(alvo) ? alvo : `${y}-03-01`;
}
/** Situação dos prazos de uma dívida, para a tela e os avisos. O limite dos 5 dias úteis só vale para dívida marcada como negativada. */
export function prazos(d, hoje) {
  const venc = D(d?.venc), sai = saiDoCadastro(venc), pago = D(d?.acordo?.pagoEm) || D(d?.quitada), limite = d?.negativada === true ? limiteLimparNome(pago) : '';
  return { venc, sai, futuro: !!venc && venc >= hoje, jaPassou: !!sai && sai <= hoje, pago, limite, conferir: !!limite && limite < hoje && !d?.acordo?.baixaConfirmada };
}

/* ---------- h) Mínimo existencial e superendividamento ---------- */
/** Parcelas do mês que contam para o mínimo existencial (dívidas abertas de tipos que contam). */
export const parcelasQueContam = ds => (ds || []).filter(d => d.balance > 0 && !d.quitada && TIPOS_DIVIDA[tipoDe(d)].minimo).reduce((s, d) => s + V(d.min), 0);
/** sobra = renda − parcelas do mês; abaixo quando a sobra fica menor que o mínimo existencial. */
export function minimoExistencial({ renda, debts, minimo = REGRAS.minimo.valor }) {
  if (renda == null) return { semRenda: true, abaixo: false };
  const parcelas = parcelasQueContam(debts), sobra = renda - parcelas;
  return { parcelas, sobra, minimo, abaixo: sobra < minimo, falta: Math.max(0, minimo - sobra) };
}
/**
 * Proposta de plano de pagamento (Lei 14.181/2021): parcela total = renda − essenciais, sem passar de renda − mínimo,
 * repartida pelo saldo das dívidas que podem entrar, em até 60 meses.
 */
export function planoRepactuacao({ renda, essenciais = 0, debts, minimo = REGRAS.minimo.valor, meses = REGRAS.mesesPlano }) {
  const abertas = (debts || []).filter(d => d.balance > 0 && !d.quitada), dentro = abertas.filter(d => TIPOS_DIVIDA[tipoDe(d)].plano), fora = abertas.filter(d => !TIPOS_DIVIDA[tipoDe(d)].plano);
  const r = renda || 0, capacidade = Math.max(0, Math.min(r - (essenciais || 0), r - minimo)), saldo = dentro.reduce((s, d) => s + d.balance, 0);
  let resto = capacidade;
  const itens = dentro.map((d, k) => { const parc = k === dentro.length - 1 ? resto : Math.round(capacidade * d.balance / (saldo || 1)); resto -= parc; return { id: d.id, nome: d.name, tipo: tipoDe(d), credor: d.credor || '', saldo: d.balance, parcelaAtual: V(d.min), rate: d.rate, parcela: parc }; });
  const prazo = capacidade > 0 ? Math.ceil(saldo / capacidade) : null, pagoEmPrazo = Math.min(saldo, capacidade * meses);
  return { capacidade, saldo, itens, fora: fora.map(d => ({ nome: d.name, tipo: tipoDe(d), saldo: d.balance, parcela: V(d.min) })), prazo, cabeNoPrazo: prazo != null && prazo <= meses, pagoEmPrazo, fracao: saldo ? pagoEmPrazo / saldo : 1, meses, sobraFinal: r - capacidade };
}
export const DOCUMENTOS = ['Contratos ou propostas de cada dívida', 'Extratos e faturas recentes', 'Relatório do Registrato (Meu BC)', 'Comprovantes de renda (holerite, extrato do benefício ou declaração)', 'Contas da casa que você não pode deixar de pagar (aluguel, luz, água, mercado, remédios)', 'Documento com foto'];
export const ONDE = 'Procon, Defensoria Pública ou centro de conciliação (Cejusc) do tribunal da sua cidade';

const dd = iso => iso ? iso.split('-').reverse().join('/') : '';
/** Texto do roteiro para copiar ou imprimir. Sem CPF nem dados de conta. */
export function textoRoteiro({ renda, essenciais, debts, hoje }) {
  const m = minimoExistencial({ renda, debts }), pl = planoRepactuacao({ renda, essenciais, debts });
  const L = [`Pedido de repactuação de dívidas (Lei 14.181/2021) · rascunho feito na Gaveta em ${dd(hoje)}`, '',
    `Renda do mês: ${reais(renda || 0)}`, `Gastos essenciais: ${reais(essenciais || 0)}`, `Parcelas de dívidas no mês: ${reais(m.parcelas || 0)}`,
    `Sobra depois das parcelas: ${reais(m.sobra || 0)} (o mínimo existencial é ${reais(REGRAS.minimo.valor)})`, '', 'Dívidas que entram no plano:'];
  for (const i of pl.itens) L.push(`- ${i.nome}${i.credor ? ` (${i.credor})` : ''}: ${TIPOS_DIVIDA[i.tipo].nome}, saldo ${reais(i.saldo)}, parcela hoje ${reais(i.parcelaAtual)}, juros ${(i.rate / 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}% ao mês. Proposta: ${reais(i.parcela)} por mês.`);
  if (!pl.itens.length) L.push('- Nenhuma.');
  if (pl.fora.length) { L.push('', 'Ficam fora do plano pela lei (garantia real, imóvel e rural):'); for (const f of pl.fora) L.push(`- ${f.nome}: ${TIPOS_DIVIDA[f.tipo].nome}, saldo ${reais(f.saldo)}, parcela ${reais(f.parcela)}.`); }
  L.push('', `Proposta: pagar ${reais(pl.capacidade)} por mês no total, repartidos pelo saldo de cada dívida, em até ${pl.meses} meses, preservando o mínimo existencial.`);
  L.push(pl.capacidade <= 0 ? 'Hoje não sobra nada para pagar sem passar do mínimo existencial: leve os números para a conversa.' : pl.cabeNoPrazo ? `Nesse ritmo, o saldo de hoje acaba em cerca de ${pl.prazo} meses (sem contar juros).` : `Em ${pl.meses} meses, esse valor paga ${reais(pl.pagoEmPrazo)} de ${reais(pl.saldo)} (sem contar juros). O restante entra na negociação.`);
  L.push('', 'Documentos para levar:', ...DOCUMENTOS.map(x => `- ${x}`), '', `Onde pedir: ${ONDE}.`, '',
    'Observações: o plano judicial tem a primeira parcela em até 180 dias. Depois de quitar o plano, um novo pedido só pode ser feito 2 anos depois. Este texto é um rascunho para organizar a conversa: não é parecer jurídico.');
  return L.join('\n');
}

/* ---------- g) Registrato ---------- */
export const REGISTRATO = {
  link: 'https://www.gov.br/pt-br/servicos/obter-relatorio-do-sistema-de-informacoes-de-credito-scr',
  passos: [
    'Entre no Meu BC (meubc.bcb.gov.br) com a sua conta gov.br nível prata ou ouro e a verificação em duas etapas ligada.',
    'Abra o Registrato e peça o relatório de empréstimos e financiamentos (SCR). É grátis.',
    'O relatório mostra cada dívida com o banco, o tipo de operação, o saldo e se está em dia ou atrasada.',
    'Aqui na Gaveta, toque em Incluir dívida e digite cada linha: nome, credor, tipo, saldo e parcela. Marque que veio do Registrato.',
  ],
};

/* ---------- Avisos ---------- */
/** Lembretes com data (tipo 'divida'): dia seguinte ao limite dos 5 dias úteis e o dia em que a anotação deve sair do cadastro. */
export function lembretes(debts, hoje) {
  const out = [];
  for (const d of debts || []) {
    const z = prazos(d, hoje);
    if (z.limite && !d.acordo?.baixaConfirmada) { const dia = somaDias(z.limite, 1); if (dia >= hoje) out.push({ tipo: 'divida', dia, titulo: 'Seu nome no cadastro', texto: `Confira se seu nome já saiu do cadastro de devedores (${d.name}).`, tela: 'ferramentas', tag: `${d.id}-limpa` }); }
    if (z.sai && z.sai >= hoje && !d.quitada) out.push({ tipo: 'divida', dia: z.sai, titulo: 'Prazo do cadastro', texto: `Hoje acaba o prazo de 5 anos da anotação de ${d.name} no cadastro de devedores. Confira se ela saiu.`, tela: 'ferramentas', tag: `${d.id}-5anos` });
  }
  return out;
}
/** Avisos da Visão geral: [texto] para quem já passou do prazo de 5 dias úteis sem confirmar a baixa. */
export const avisosVisao = (debts, hoje) => (debts || []).filter(d => prazos(d, hoje).conferir).map(d => `Já passaram 5 dias úteis do pagamento de ${d.name}. Confira se seu nome saiu do cadastro.`);
