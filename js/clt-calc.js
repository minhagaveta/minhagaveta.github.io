// Calculadoras do trabalhador com carteira assinada (CLT): salário líquido, férias, 13º e rescisão. Puro (sem DOM), testável no Node.
// Valores em CENTAVOS inteiros; datas 'AAAA-MM-DD'. Contas são simulação: convenção coletiva e casos especiais podem mudar os valores.

/* ---------- Tabelas oficiais por ano (atualizar todo janeiro) ---------- */
// inss.faixas: [limite superior da faixa, alíquota %]. irrf.faixas: [limite superior da base, alíquota %, parcela a deduzir].
export const TABELAS = {
  2026: {
    ano: 2026, salarioMinimo: 162100,
    inss: {
      faixas: [[162100, 7.5], [290284, 9], [435427, 12], [847555, 14]], teto: 847555,
      fonte: 'Portaria Interministerial MPS/MF nº 13, de 9 de janeiro de 2026 (Ministério da Previdência Social, gov.br/previdencia)', data: '2026-01-09',
      link: 'https://www.gov.br/previdencia/pt-br/noticias/2026/janeiro/beneficios-com-valor-acima-do-salario-minimo-sao-reajustados-em-3-9',
    },
    irrf: {
      faixas: [[242880, 0, 0], [282665, 7.5, 18216], [375105, 15, 39416], [466468, 22.5, 67549], [Infinity, 27.5, 90873]], dependente: 18959, simplificado: 60720,
      fonte: 'Receita Federal, "Tributação de 2026" (tabela da Lei 15.191/2025)', data: '2026-04-27',
      link: 'https://www.gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda/tabelas/2026',
    },
    reducao: {
      isentoAte: 500000, maxIsento: 31289, ate: 735000, a: 97862, b: 133145, // redução = R$ 978,62 − 0,133145 × rendimento (b em milionésimos)
      fonte: 'Lei 15.270/2025 (art. 3º-A da Lei 9.250/1995) e exemplos da Receita Federal', data: '2025-12-22',
      link: 'https://www.gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda/tabelas/exemplos-de-aplicacao-da-lei-15-270-2025',
    },
    // Seguro-desemprego: faixas da média dos 3 últimos salários [limite superior, % sobre o que passa do início da faixa, valor no início da faixa].
    // Acima da última faixa paga o teto. Nunca menos que o salário mínimo do ano (Lei 7.998, art. 5º, §2º).
    seguro: {
      faixas: [[222217, 80, 0, 0], [370399, 50, 222217, 177774]], teto: 251865,
      fonte: 'Ministério do Trabalho e Emprego, tabela do seguro-desemprego de 2026 (Agência Gov, 12/01/2026), vigente desde 11/01/2026', data: '2026-01-12',
      link: 'https://agenciagov.ebc.com.br/noticias/202601/mte-reajusta-valores-do-beneficio-seguro-desemprego',
    },
  },
};
/**
 * 2027: o salário mínimo já saiu (Decreto 13.219, de 23/12/2026). As faixas do INSS (portaria de janeiro, depois do INPC) e a tabela do IRRF ainda não:
 * repetem as de 2026 com `provisorio: true`, e a tela mostra "a confirmar". Quando sair a portaria, troque só `inss` (e `irrf`, se mudar) e tire o `provisorio`.
 */
TABELAS[2027] = {
  ano: 2027, salarioMinimo: 174300, provisorio: true,
  minimo: { fonte: 'Decreto 13.219, de 23 de dezembro de 2026', data: '2026-12-23', link: 'https://portaldalegislacao.presidencia.gov.br/ccivil_03/_ato2023-2026/2026/decreto/d13219.htm' },
  inss: { ...TABELAS[2026].inss, provisorio: true, fonte: 'A confirmar: a portaria de 2027 ainda não saiu, então valem as faixas de 2026 (Portaria Interministerial MPS/MF nº 13, de 9 de janeiro de 2026)' },
  irrf: { ...TABELAS[2026].irrf, provisorio: true, fonte: 'A confirmar: sem tabela nova publicada para 2027, vale a de 2026 (Receita Federal, Lei 15.191/2025)' },
  reducao: TABELAS[2026].reducao,
  // As faixas do seguro de 2027 saem em janeiro (corrigidas pelo INPC). Até lá: as de 2026, com o piso novo de R$ 1.743,00 (o salário mínimo).
  seguro: { ...TABELAS[2026].seguro, provisorio: true, fonte: 'A confirmar: as faixas de 2027 ainda não saíram, então valem as de 2026 (MTE), com o piso no salário mínimo de 2027 (Decreto 13.219/2026)' },
};
/**
 * Divisor da jornada mensal (horas por mês) para o valor da hora. A EC 141/2026, regulamentada pelo Decreto 13.173/2026, reduz a jornada máxima:
 * 220 horas até 31/12/2026 (44 h por semana), 210 a partir de 1º/1/2027 (42 h) e 200 a partir de 16/12/2027 (40 h). O Decreto 13.219/2026 usa esses divisores no valor horário do mínimo.
 */
export const JORNADAS = [['2027-12-16', 200], ['2027-01-01', 210], ['0000-01-01', 220]];
export const JORNADA_FONTE = { fonte: 'EC 141/2026, Decreto 13.173/2026 e Decreto 13.219/2026 (art. 1º, §2º)', link: 'https://planalto.gov.br/ccivil_03/_ato2023-2026/2026/decreto/d13173.htm', data: '2026-12-31' };
/** Divisor padrão da jornada na data 'AAAA-MM-DD' (hoje, se faltar). */
export const divisorJornada = (data = hojeISO()) => JORNADAS.find(([d]) => data >= d)[1];
const hojeISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
export const ANOS = Object.keys(TABELAS).map(Number).sort((a, b) => a - b);
/**
 * Tabela do ano pedido; se ainda não houver, a mais recente (com `outroAno` marcado para avisar na tela).
 * `provisorio`: o ano existe, mas parte dos valores repete o ano anterior até sair a norma (mostrar "a confirmar").
 */
export function tabela(ano = new Date().getFullYear()) {
  const a = ANOS.filter(x => x <= ano).at(-1) ?? ANOS[0];
  return { ...TABELAS[a], outroAno: a !== ano ? ano : 0, provisorio: !!TABELAS[a].provisorio || a !== ano };
}

const r = Math.round, pos = v => Math.max(0, v);

/* ---------- INSS do empregado (progressivo por faixas) ---------- */
/** Desconto do INSS sobre `base` (centavos). Cada faixa só vale para a parte do salário dentro dela; acima do teto não cobra mais. */
export function inss(base, T = tabela()) {
  const b = Math.min(pos(base), T.inss.teto), faixas = []; let ini = 0, soma = 0;
  for (const [lim, aliq] of T.inss.faixas) {
    if (b <= ini) break;
    const parte = Math.min(b, lim) - ini, v = parte * aliq / 100;
    faixas.push({ de: ini, ate: Math.min(b, lim), aliq, valor: r(v) }); soma += v; ini = lim;
  }
  return { valor: r(soma), base: b, noTeto: pos(base) >= T.inss.teto, faixas, efetiva: base > 0 ? r(soma) / base * 100 : 0 };
}

/* ---------- Imposto de renda retido na fonte ---------- */
/** Imposto pela tabela progressiva sobre a base de cálculo. */
export function impostoTabela(base, T = tabela()) {
  const f = T.irrf.faixas.find(([lim]) => base <= lim);
  return { valor: pos(r(base * f[1] / 100 - f[2])), aliq: f[1] };
}
/** Redução da Lei 15.270/2025: até R$ 5.000 zera o imposto; de R$ 5.000,01 a R$ 7.350 diminui aos poucos. Usa o rendimento tributável do mês, não a base. */
export function reducao(renda, imposto, T = tabela()) {
  const R = T.reducao; if (!R || imposto <= 0) return 0;
  if (renda <= R.isentoAte) return Math.min(imposto, R.maxIsento);
  if (renda <= R.ate) return Math.min(imposto, pos(r((R.a * 1e6 - R.b * renda) / 1e6))); // conta exata em inteiros antes de arredondar
  return 0;
}
/**
 * IRRF mensal. `renda` = rendimentos tributáveis do mês (bruto); deduções legais = INSS + dependentes + pensão judicial.
 * Como a Receita manda, o app usa o que for melhor para a pessoa: as deduções legais ou o desconto simplificado (R$ 607,20).
 * `simplificado: false` (13º salário) só usa as deduções legais.
 */
export function irrf({ renda, inss: prev = 0, dependentes = 0, pensao = 0, simplificado = true }, T = tabela()) {
  const deps = dependentes * T.irrf.dependente;
  const legal = pos(renda - prev - deps - pensao), simples = pos(renda - T.irrf.simplificado);
  const tL = impostoTabela(legal, T), tS = impostoTabela(simples, T), usaS = simplificado && tS.valor < tL.valor;
  const base = usaS ? simples : legal, t = usaS ? tS : tL, red = reducao(renda, t.valor, T);
  return { valor: t.valor - red, base, imposto: t.valor, aliq: t.aliq, reducao: red, metodo: usaS ? 'simplificado' : 'legal', legal: { base: legal, imposto: tL.valor }, simples: simplificado ? { base: simples, imposto: tS.valor } : null, deducoes: { inss: prev, dependentes: deps, pensao } };
}

/* ---------- Salário líquido ---------- */
/**
 * bruto: salário de carteira. he50 / he100: horas extras no mês (valor da hora = salário ÷ jornada mensal).
 * jornada: horas por mês; sem ela, o divisor padrão na `data` (220 até 2026, 210 em 2027 e 200 a partir de 16/12/2027).
 * vt: desconta vale-transporte (6% do salário-base, ou o custo do VT se for menor). outros: plano de saúde e afins (não abatem do IR mensal).
 */
export function salarioLiquido({ bruto = 0, dependentes = 0, pensao = 0, outros = 0, vt = false, vtCusto = 0, he50 = 0, he100 = 0, data, jornada = divisorJornada(data) }, T = tabela()) {
  const hora = jornada > 0 ? bruto / jornada : 0, extras = r(hora * 1.5 * he50) + r(hora * 2 * he100), total = bruto + extras;
  const I = inss(total, T), ir = irrf({ renda: total, inss: I.valor, dependentes, pensao }, T);
  const seis = r(bruto * 0.06), vale = vt ? (vtCusto > 0 ? Math.min(seis, vtCusto) : seis) : 0;
  const descontos = I.valor + ir.valor + pensao + vale + outros;
  return { bruto, hora: r(hora), extras, total, inss: I, irrf: ir, vt: vale, pensao, outros, descontos, liquido: total - descontos };
}
/** Frases curtas que dizem quanto cada desconto pesa no salário. */
export function pesos(x) {
  if (!(x.total > 0)) return [];
  const p = v => v / x.total * 100, out = [];
  out.push(`O INSS leva ${fmtPct(p(x.inss.valor))} do seu salário bruto. A alíquota da sua última faixa é ${fmtPct(x.inss.faixas.at(-1)?.aliq || 0)}, mas cada faixa só vale para o pedaço do salário dentro dela, por isso o peso real é menor.`);
  if (x.irrf.valor > 0) out.push(`O imposto de renda leva ${fmtPct(p(x.irrf.valor))} do bruto, mesmo com a sua faixa sendo de ${fmtPct(x.irrf.aliq)}: as deduções e a parcela a deduzir baixam a conta.`);
  else if (x.irrf.imposto > 0) out.push(`Você não paga imposto de renda neste salário: a redução da Lei 15.270/2025 cobre todo o imposto da tabela.`);
  else out.push('Você não paga imposto de renda neste salário: a base de cálculo fica na faixa isenta.');
  if (x.irrf.reducao > 0 && x.irrf.valor > 0) out.push(`A lei nova (Lei 15.270/2025) tirou ${fmtBrl(x.irrf.reducao)} do seu imposto. Sem ela, o desconto seria de ${fmtBrl(x.irrf.imposto)}.`);
  if (x.vt) out.push(`O vale-transporte custa ${fmtPct(p(x.vt))} do bruto. A empresa paga o resto da passagem.`);
  if (x.pensao) out.push(`A pensão alimentícia é ${fmtPct(p(x.pensao))} do bruto e também diminui a base do imposto de renda.`);
  if (x.outros) out.push(`Os outros descontos (como plano de saúde) somam ${fmtPct(p(x.outros))} do bruto.`);
  out.push(`No fim, de cada R$ 100 do bruto, cerca de ${fmtBrl(r(x.liquido / x.total * 10000))} chegam na sua conta.`);
  return out;
}
const fmtPct = n => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%';
const fmtBrl = c => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/* ---------- Férias ---------- */
/**
 * salario + media (média das horas extras, comissões e adicionais dos últimos 12 meses) = remuneração das férias.
 * dias: dias de descanso nesta parcela (5 a 30). vende: vende 10 dias (abono pecuniário, art. 143 da CLT), isento de INSS e IR.
 * O IR das férias é calculado à parte do salário do mês. adiantar13: pede a 1ª parcela do 13º junto (metade do salário, sem descontos).
 */
export function ferias({ salario = 0, media = 0, dias = 30, vende = false, dependentes = 0, adiantar13 = false }, T = tabela()) {
  const rem = salario + media, d = Math.max(1, Math.min(vende ? 20 : 30, dias | 0));
  const valor = r(rem / 30 * d), terco = r(valor / 3), abono = vende ? r(rem / 30 * 10) : 0, tercoAbono = vende ? r(abono / 3) : 0;
  const trib = valor + terco, I = inss(trib, T), ir = irrf({ renda: trib, inss: I.valor, dependentes }, T);
  const adiant = adiantar13 ? r(rem / 2) : 0;
  const bruto = trib + abono + tercoAbono + adiant, descontos = I.valor + ir.valor;
  return { rem, dias: d, valor, terco, abono, tercoAbono, trib, inss: I, irrf: ir, adiant13: adiant, bruto, descontos, liquido: bruto - descontos };
}

/* ---------- 13º salário ---------- */
/** Meses que contam no 13º de `ano`: cada mês com 15 dias ou mais de trabalho entre `inicio` e `fim`. */
export function avos13(inicio, fim, ano) {
  let n = 0;
  for (let m = 0; m < 12; m++) {
    const a = iso(ano, m, 1), b = iso(ano, m, diasNoMes(ano, m)), de = inicio > a ? inicio : a, ate = fim < b ? fim : b;
    if (ate >= de && diasEntre(de, ate) + 1 >= 15) n++;
  }
  return n;
}
/**
 * 13º de `meses` avos. 1ª parcela (até 30/11): metade, sem descontos. 2ª (até 20/12): o resto, com INSS e IR só sobre o 13º
 * (tributação exclusiva na fonte, com a redução da Lei 15.270/2025). No 13º o app usa só as deduções legais.
 */
export function decimo({ salario = 0, media = 0, meses = 12, dependentes = 0, adiantado = null }, T = tabela()) {
  const avos = Math.max(0, Math.min(12, meses | 0)), total = r((salario + media) / 12 * avos), primeira = adiantado ?? r(total / 2);
  const I = inss(total, T), ir = irrf({ renda: total, inss: I.valor, dependentes, simplificado: false }, T);
  const segunda = total - primeira - I.valor - ir.valor;
  return { avos, total, primeira, inss: I, irrf: ir, segunda, liquido: primeira + segunda };
}

/* ---------- Rescisão ---------- */
export const TIPOS = {
  semJusta: { nome: 'Demissão sem justa causa (a empresa dispensou)', curto: 'sem justa causa' },
  pedido: { nome: 'Pedido de demissão (você pediu para sair)', curto: 'pedido de demissão' },
  acordo: { nome: 'Acordo entre você e a empresa (art. 484-A da CLT)', curto: 'acordo' },
  justa: { nome: 'Demissão por justa causa', curto: 'justa causa' },
  experiencia: { nome: 'Fim do contrato de experiência (no prazo combinado)', curto: 'fim da experiência' },
};
/** Dias de aviso prévio: 30 + 3 por ano completo de casa, até 90 (Lei 12.506/2011). */
export const diasAviso = (admissao, saida) => Math.min(90, 30 + 3 * anosCompletos(admissao, saida));
/**
 * Avos de férias proporcionais: meses do período aquisitivo atual (começa no aniversário da admissão); sobra de 15 dias ou mais conta 1.
 */
export function avosFerias(admissao, fim) {
  const k = anosCompletos(admissao, fim), ini = somaMeses(admissao, 12 * k); let n = 0;
  for (let i = 0; i < 12; i++) {
    const de = somaMeses(ini, i), ate = somaDias(somaMeses(ini, i + 1), -1);
    if (ate <= fim) { n++; continue; }
    if (diasEntre(de, fim) + 1 >= 15) n++;
    break;
  }
  return n;
}
/**
 * Verbas da rescisão. aviso: 'indenizado' | 'trabalhado' (empresa) ou 'trabalhado' | 'dispensado' | 'naoCumprido' (pedido de demissão).
 * vencidas: períodos de férias completos ainda não tirados (0 a 2); dobro: um deles passou do prazo (paga em dobro, art. 137 da CLT).
 * fgts: saldo do FGTS (para a multa e o saque). adiantado13: 1ª parcela do 13º já recebida neste ano.
 */
export function rescisao({ tipo = 'semJusta', admissao, saida, salario = 0, media = 0, aviso = 'indenizado', vencidas = 0, dobro = false, fgts = 0, adiantado13 = 0, dependentes = 0 }, T = tabela()) {
  if (!TIPOS[tipo]) tipo = 'semJusta';
  if (!ehData(admissao) || !ehData(saida)) throw new Error('Informe a data de admissão e a data de saída.');
  if (saida < admissao) throw new Error('A data de saída vem antes da admissão.');
  const rem = salario + media, dia = rem / 30, anos = anosCompletos(admissao, saida), itens = [], descontos = [];
  const add = (id, nome, valor, inc, nota) => valor > 0 && itens.push({ id, nome, valor, inc, nota });
  // Aviso prévio
  let avisoDias = 0, avisoValor = 0, projecao = 0;
  if (tipo === 'semJusta' || tipo === 'acordo') {
    avisoDias = diasAviso(admissao, saida);
    if (aviso === 'indenizado') { const d = tipo === 'acordo' ? Math.floor(avisoDias / 2) : avisoDias; avisoValor = r(dia * d); projecao = d; }
  }
  const fim = somaDias(saida, projecao), ano = +saida.slice(0, 4), fim13 = fim.slice(0, 4) > saida.slice(0, 4) ? `${ano}-12-31` : fim;
  // Saldo de salário: dias trabalhados no mês da saída (mês comercial de 30 dias).
  const diasMes = Math.min(30, +saida.slice(8, 10)), saldo = r(salario / 30 * diasMes);
  add('saldo', `Saldo de salário (${diasMes} ${diasMes === 1 ? 'dia' : 'dias'} trabalhados no mês)`, saldo, 'mensal', 'Os dias do último mês que você trabalhou e ainda não recebeu.');
  if (avisoValor) add('aviso', `Aviso prévio indenizado (${projecao} dias${tipo === 'acordo' ? ', metade no acordo' : ''})`, avisoValor, 'isento', `A empresa paga os dias de aviso em vez de você trabalhar. ${tipo === 'acordo' ? 'No acordo, só metade.' : `São 30 dias mais 3 por ano completo de casa (você tem ${anos}).`}`);
  // 13º proporcional
  const avos = tipo === 'justa' ? 0 : avos13(admissao > `${ano}-01-01` ? admissao : `${ano}-01-01`, fim13, ano);
  const dec13 = r(rem / 12 * avos);
  add('decimo', `13º salário proporcional (${avos}/12)`, dec13, 'exclusivo', 'Cada mês do ano com 15 dias ou mais de trabalho vale 1/12 do salário' + (projecao ? ', contando os dias do aviso indenizado.' : '.'));
  // Férias
  const venc = Math.max(0, Math.min(2, vencidas | 0)), fv = rem * venc + (dobro && venc ? rem : 0);
  if (fv) { add('ferVenc', `Férias vencidas (${venc} ${venc === 1 ? 'período' : 'períodos'}${dobro ? ', um em dobro' : ''})`, r(fv), 'isento', 'Férias de um ano completo que você não tirou. Na rescisão são pagas em dinheiro.'); add('tercoVenc', '1/3 sobre as férias vencidas', r(fv / 3), 'isento', 'O terço constitucional: um terço a mais sobre as férias.'); }
  const avF = tipo === 'justa' ? 0 : avosFerias(admissao, fim), fp = r(rem / 12 * avF);
  if (fp) { add('ferProp', `Férias proporcionais (${avF}/12)`, fp, 'isento', 'A parte das férias do ano em curso, contada desde o último aniversário de admissão.'); add('tercoProp', '1/3 sobre as férias proporcionais', r(fp / 3), 'isento', 'O terço constitucional também vale para as férias proporcionais.'); }
  // Descontos
  const iS = inss(saldo, T), iD = inss(dec13, T);
  const irS = irrf({ renda: saldo, inss: iS.valor, dependentes }, T), irD = irrf({ renda: dec13, inss: iD.valor, dependentes, simplificado: false }, T);
  const des = (id, nome, valor, nota) => valor > 0 && descontos.push({ id, nome, valor, nota });
  des('inssSaldo', 'INSS sobre o saldo de salário', iS.valor); des('irSaldo', 'Imposto de renda sobre o saldo de salário', irS.valor);
  des('inss13', 'INSS sobre o 13º', iD.valor); des('ir13', 'Imposto de renda sobre o 13º (calculado à parte)', irD.valor);
  des('adiant13', '1ª parcela do 13º já recebida', Math.min(dec13, adiantado13), 'Você já recebeu esta parte em novembro ou nas férias.');
  if (tipo === 'pedido' && aviso === 'naoCumprido') des('avisoDesc', 'Aviso prévio não cumprido (30 dias)', r(dia * 30), 'Quem pede demissão e não trabalha o aviso pode ter 30 dias de salário descontados (art. 487 da CLT).');
  const bruto = itens.reduce((s, i) => s + i.valor, 0), totDesc = descontos.reduce((s, d) => s + d.valor, 0);
  // FGTS: depósito de 8% sobre as verbas que têm FGTS e a multa sobre o saldo todo.
  const fgtsMes = r((saldo + avisoValor + dec13) * 0.08), baseMulta = pos(fgts) + fgtsMes;
  const multaPct = tipo === 'semJusta' ? 40 : tipo === 'acordo' ? 20 : 0, multa = r(baseMulta * multaPct / 100);
  const saque = { semJusta: 100, acordo: 80, experiencia: 100 }[tipo] || 0;
  return {
    tipo, admissao, saida, anos, avisoDias, avisoValor, projecao, fimProjetado: fim, itens, descontos, bruto, totalDescontos: totDesc, liquido: bruto - totDesc,
    isento: itens.filter(i => i.inc === 'isento').reduce((s, i) => s + i.valor, 0),
    fgts: { saldo: pos(fgts), deposito: fgtsMes, multaPct, multa, saquePct: saque, saque: saque ? r(baseMulta * saque / 100) + multa : 0 },
    seguro: tipo === 'semJusta', irSaldo: irS, ir13: irD,
  };
}

/* ---------- Datas ---------- */
const ms = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
const iso = (a, m, d) => `${a}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const diasNoMes = (a, m) => new Date(Date.UTC(a, m + 1, 0)).getUTCDate();
export const ehData = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(ms(s));
export const diasEntre = (a, b) => Math.round((ms(b) - ms(a)) / 864e5);
export const somaDias = (s, n) => new Date(ms(s) + n * 864e5).toISOString().slice(0, 10);
/** Soma meses mantendo o dia (31/01 + 1 mês = 28 ou 29/02). */
export function somaMeses(s, n) { const a = +s.slice(0, 4), m = +s.slice(5, 7) - 1 + n, y = a + Math.floor(m / 12), mm = ((m % 12) + 12) % 12; return iso(y, mm, Math.min(+s.slice(8, 10), diasNoMes(y, mm))); }
/** Anos completos entre duas datas. */
export function anosCompletos(a, b) { let n = +b.slice(0, 4) - +a.slice(0, 4); if (b.slice(5) < a.slice(5)) n--; return Math.max(0, n); }

/* ---------- Estado: entradas lembradas (chave `clt`) ---------- */
const V = v => Number.isSafeInteger(v) && v >= 0 && v < 1e11 ? v : 0;
const N = (v, max) => Number.isInteger(v) && v >= 0 && v <= max ? v : 0;
export const vazio = () => ({ salario: 0, media: 0, dependentes: 0, pensao: 0, outros: 0, vt: false, vtCusto: 0, holerites: [] });
export const MAX_HOLERITES = 24, TIPOS_HOLERITE = ['mensal', 'decimo1', 'decimo2', 'ferias'], STATUS_HOLERITE = ['ok', 'arred', 'atencao', 'aconfirmar', 'dif', 'parcial', 'sem'];
const YM = v => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v) ? v : '';
/** Conferências de holerite: só números (centavos), nunca o texto colado, nome, CPF, PIS ou empresa. Uma por mês e tipo, as 24 mais recentes. */
function holerites(v) {
  const vistos = new Map();
  for (const x of Array.isArray(v) ? v : []) {
    if (!x || typeof x !== 'object' || !YM(x.mes)) continue;
    const tipo = TIPOS_HOLERITE.includes(x.tipo) ? x.tipo : 'mensal';
    const fv = x.fgtsVisto === null || x.fgtsVisto === undefined ? null : Number.isSafeInteger(x.fgtsVisto) && x.fgtsVisto >= 0 && x.fgtsVisto < 1e11 ? x.fgtsVisto : null;
    const ano = Number.isInteger(x.ano_tabela) && x.ano_tabela >= 2000 && x.ano_tabela <= 2100 ? x.ano_tabela : +x.mes.slice(0, 4);
    vistos.set(x.mes + '|' + tipo, { mes: x.mes, tipo, bruto: V(x.bruto), tributaveis: V(x.tributaveis), inssVisto: V(x.inssVisto), irVisto: V(x.irVisto), vtVisto: V(x.vtVisto), fgtsEsperado: V(x.fgtsEsperado), fgtsVisto: fv, status: STATUS_HOLERITE.includes(x.status) ? x.status : 'sem', ano_tabela: ano });
  }
  return [...vistos.values()].sort((a, b) => a.mes.localeCompare(b.mes) || TIPOS_HOLERITE.indexOf(a.tipo) - TIPOS_HOLERITE.indexOf(b.tipo)).slice(-MAX_HOLERITES);
}
/** Só guarda o básico para não ter de digitar de novo: salário, média de variáveis, dependentes, pensão, outros descontos e VT; e as conferências de holerite (só números). */
export function normaliza(o) {
  const x = o && typeof o.clt === 'object' && o.clt && !Array.isArray(o.clt) ? o.clt : {};
  return { clt: { salario: V(x.salario), media: V(x.media), dependentes: N(x.dependentes, 20), pensao: V(x.pensao), outros: V(x.outros), vt: x.vt === true, vtCusto: V(x.vtCusto), holerites: holerites(x.holerites) } };
}
