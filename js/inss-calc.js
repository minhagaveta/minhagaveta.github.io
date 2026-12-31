// Cálculos e dados de: Conferidor do benefício do INSS. Puro (sem DOM), testável no Node.
// Lê o texto do Extrato de pagamento do Meu INSS (colado ou tirado do PDF), separa cada desconto e dá a ele uma cor:
// verde (esperado ou confirmado pela pessoa), amarelo (novo ou mudou: você reconhece?) e vermelho (associação ou sindicato,
// cartão novo depois da suspensão, ou desconto que a pessoa disse não reconhecer). Mostra a margem consignável e o teto de juros.
// A Gaveta não acessa o Meu INSS, não contesta por ninguém, não liga e não oferece empréstimo: só organiza e explica o caminho oficial.
// Não guarda CPF, número completo do benefício, data de nascimento, espécie nem o tipo do benefício (a espécie revela dado de saúde).
import { plain, parseMoney } from './parsers.js';
import { taxaImplicita } from './cartoes-calc.js';
import { ehData, somaDias, somaDiasUteis, diasNoMes } from './datas-calc.js';

export const CONSULTA = '2026-12-31';
export const MAX_BENEF = 4, MAX_MESES = 36, MAX_LINHAS = 40, MAX_RECON = 120, MAX_CONTRATOS = 30, MAX_CONTEST = 60, MAX_TEXTO = 40000;
export const TOLERANCIA = 100; // R$ 1,00: parcela que muda até isso não conta como "mudou"

/**
 * Regras e valores usados na tela. Troque aqui quando a lei ou o INSS mudarem.
 * `confirmado: false` aparece como "a confirmar". Fontes de fora do INSS aparecem só como texto (sem link).
 */
export const REGRAS = {
  // Margem consignável por período (vale o período da data). Percentuais do valor do benefício.
  margem: [
    { desde: '2026-09-01', unificada: false, rgps: { total: 45, emprestimo: 35, rmc: 5, rcc: 5 }, bpc: { total: 35, emprestimo: 30, cartoes: 5 },
      confirmadoAte: '2026-12-31', fonte: 'Lei 10.820/2003, art. 6º, §5º e §5º-A (planalto.gov.br, lida em 31/12/2026). A MP 1.355/2026 perdeu a vigência em 31/08/2026 (Ato do Presidente do Congresso nº 89, de 04/09/2026).' },
    { desde: '2026-05-19', unificada: true, rgps: { total: 40 }, bpc: { total: 35 },
      confirmadoAte: '2026-08-31', fonte: 'MP 1.355/2026: 40% unificados (BPC 35%) de 19/05 a 31/08/2026 (Agência Gov, 19/05/2026).' },
    { desde: '0000-01-01', unificada: false, rgps: { total: 45, emprestimo: 35, rmc: 5, rcc: 5 }, bpc: { total: 35, emprestimo: 30, cartoes: 5 },
      confirmadoAte: '2026-05-18', fonte: 'Lei 10.820/2003, art. 6º, §5º e §5º-A (planalto.gov.br, lida em 31/12/2026).' },
  ],
  // Teto de juros ao mês. Mantido em 2026 só segundo sites de crédito (um cita 2,77% nos cartões): editável na tela.
  teto: { emprestimo: 1.85, cartao: 2.46, desde: '2025-03-25', confirmado: false,
    fonte: 'Conselho Nacional de Previdência Social, decisão de 25/03/2025 (gov.br/inss). A manutenção em 2026 não foi confirmada em fonte oficial.' },
  // Novos cartões consignados (RMC e RCC) suspensos por cautelar do TCU; o empréstimo foi liberado em 08/05/2026.
  cartoesSuspensos: { desde: '2026-04-29', confirmado: false,
    fonte: 'TCU, cautelar de 29/04/2026; empréstimo liberado em 08/05/2026, cartões não (Agência Brasil, 08/05/2026). Não confirmei se a suspensão continua em dezembro.' },
  associativo: { proibidoDesde: '2026-01-07', confirmado: true,
    fonte: 'Lei 15.327, de 06/01/2026 (DOU de 07/01/2026): proíbe desconto de associação e sindicato no benefício, mesmo com autorização (Senado e Agência Brasil, 07/01/2026).' },
  devolucao: { dias: 30, confirmado: true,
    fonte: 'Lei 15.327/2026: a devolução integral do desconto indevido cabe à entidade ou ao banco, em até 30 dias da notificação ou da decisão.' },
  provaEntidade: { diasUteis: 15, confirmado: true,
    fonte: 'INSS: a entidade tem 15 dias úteis para provar a autorização; a prova é dela (Agência Gov, 14/05/2025).' },
  contratacao: { pendenteDias: 5, parcelasMax: 108, confirmado: false,
    fonte: 'Lei 15.327/2026 e Agência Gov (19/05/2026): benefício nasce bloqueado, desbloqueio com biometria a cada operação, proibido por telefone ou procuração; proposta fica pendente 5 dias. Não confirmei se as 108 parcelas continuam após o fim da MP.' },
  telefone: { numero: '135', horario: 'de segunda a sábado, das 7h às 22h', confirmado: true, fonte: 'INSS (Agência Gov, 14/05/2025).' },
};
export const TIPOS_CONTRATO = { emprestimo: 'Empréstimo consignado', rmc: 'Cartão de crédito consignado (RMC)', rcc: 'Cartão consignado de benefício (RCC)' };
export const CANAIS = { meuinss: 'Meu INSS (aplicativo ou site)', telefone: 'Telefone 135', correios: 'Agência dos Correios', banco: 'Banco (empréstimo ou cartão)', outro: 'Outro' };
export const STATUS = { aberta: 'Esperando a resposta', devolvida: 'A devolução caiu', negada: 'Foi negada', desisti: 'Desisti' };

/* ---------- Links: só oficiais e fixos ---------- */
/** Únicos endereços que a tela abre como link (há teste): o site do INSS no gov.br, o Meu INSS e o telefone 135. */
export const TELEFONES = ['135'];
export const urlPermitida = u => {
  if (typeof u !== 'string') return false;
  if (u.startsWith('tel:')) return TELEFONES.includes(u.slice(4));
  try {
    const x = new URL(u);
    if (x.protocol !== 'https:' || x.username || x.password || x.port) return false;
    return x.host === 'meu.inss.gov.br' || (x.host === 'www.gov.br' && /^\/inss(\/|$)/.test(x.pathname));
  } catch { return false; }
};
export const LINKS = {
  meuinss: ['https://meu.inss.gov.br/', 'Abrir o Meu INSS'],
  inss: ['https://www.gov.br/inss/pt-br', 'Site do INSS'],
  tel: ['tel:135', 'Ligar 135'],
};

/* ---------- Limpeza: nada de CPF nem número do benefício ---------- */
/** Troca CPF, número do benefício e qualquer número comprido por •••. Vale para tudo que vai para o cofre. */
export const mascara = s => String(s ?? '')
  .replace(/\d{3}[.\s]?\d{3}[.\s]?\d{3}[-.\s]?\d{1,2}(?!\d)/g, '•••')
  .replace(/\d[\d.\-\s]{5,}\d/g, m => (m.replace(/\D/g, '').length >= 7 ? '•••' : m));
/** Só os 4 últimos dígitos de um número de benefício colado inteiro. */
export const final4De = v => { const d = String(v ?? '').replace(/\D/g, ''); return d.length >= 4 ? d.slice(-4) : ''; };

/* ---------- Normalização ---------- */
const O = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const L = v => Array.isArray(v) ? v : [];
const S = (v, n) => typeof v === 'string' ? mascara(v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n) : '';
/** Protocolo fica como a pessoa anotou (é número do INSS ou do banco), só sem CPF formatado. */
const PROTO = v => typeof v === 'string' ? v.replace(/\d{3}\.\d{3}\.\d{3}-\d{2}/g, '•••').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 40) : '';
const CENT = v => Number.isInteger(v) && v > 0 && v < 1e9 ? v : 0;
const INT = (v, a, b, pad) => Number.isInteger(v) && v >= a && v <= b ? v : pad;
const ID = v => typeof v === 'string' && /^[\w-]{1,40}$/.test(v) ? v : '';
const YM = v => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v) ? v : '';
const DATA = v => ehData(v) ? v : '';
const TAXA = v => typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 30 ? Math.round(v * 1000) / 1000 : null;
export const TIPOS_LINHA = ['beneficio', '13', 'devolucao', 'credito', 'ir', 'pensao', 'debito', 'associativo', 'rcc', 'rmc', 'emprestimo', 'seguro', 'outro'];
export const inssVazio = () => ({ beneficios: [], historico: [], reconhecidos: [], margemOficial: [], contratos: [], contestacoes: [], parametros: { tetoEmp: null, tetoCartao: null } });
const unicos = (xs, k) => xs.filter((x, i) => xs.findIndex(y => k(y) === k(x)) === i);

export function normaliza(o) {
  const x = O(O(o).inss), out = inssVazio();
  out.beneficios = unicos(L(x.beneficios).map(b => O(b)).map(b => ({ id: ID(b.id), apelido: S(b.apelido, 40) || 'Benefício', final4: final4De(b.final4), bruto: CENT(b.bruto), diaPagamento: INT(b.diaPagamento, 1, 31, 0) }))
    .filter(b => b.id), b => b.id).slice(0, MAX_BENEF);
  const ok = id => out.beneficios.some(b => b.id === id);
  const linha = l => { l = O(l); const tipo = TIPOS_LINHA.includes(l.tipo) ? l.tipo : 'outro'; return { cod: /^\d{3}$/.test(l.cod) ? l.cod : '', desc: S(l.desc, 70) || 'Sem descrição', valor: CENT(l.valor), tipo, credito: l.credito === true, chave: S(l.chave, 90) }; };
  const hist = unicos(L(x.historico).map(m => O(m)).filter(m => ok(m.benef) && YM(m.ym)).map(m => ({ benef: m.benef, ym: m.ym, bruto: CENT(m.bruto), liquido: CENT(m.liquido),
    linhas: L(m.linhas).slice(0, MAX_LINHAS).map(linha).filter(l => l.valor && l.chave) })), m => m.benef + m.ym).sort((a, b) => b.ym.localeCompare(a.ym));
  out.historico = out.beneficios.flatMap(b => hist.filter(m => m.benef === b.id).slice(0, MAX_MESES));
  out.reconhecidos = unicos(L(x.reconhecidos).map(r => O(r)).filter(r => ok(r.benef)).map(r => ({ benef: r.benef, chave: S(r.chave, 90), valor: CENT(r.valor), em: DATA(r.em) })).filter(r => r.chave), r => r.benef + '|' + r.chave).slice(0, MAX_RECON);
  out.margemOficial = unicos(L(x.margemOficial).map(m => O(m)).filter(m => ok(m.benef) && DATA(m.data)).map(m => ({ benef: m.benef, data: m.data, emprestimo: CENT(m.emprestimo), rmc: CENT(m.rmc), rcc: CENT(m.rcc) })), m => m.benef);
  out.contratos = unicos(L(x.contratos).map(c => O(c)).filter(c => ID(c.id) && ok(c.benef)).map(c => ({ id: c.id, benef: c.benef, banco: S(c.banco, 40), tipo: TIPOS_CONTRATO[c.tipo] ? c.tipo : 'emprestimo',
    parcela: CENT(c.parcela), n: INT(c.n, 1, 120, 0), liberado: CENT(c.liberado), taxaInformada: TAXA(c.taxaInformada) })), c => c.id).slice(0, MAX_CONTRATOS);
  out.contestacoes = unicos(L(x.contestacoes).map(c => O(c)).filter(c => ID(c.id) && ok(c.benef) && DATA(c.data)).map(c => {
    const status = STATUS[c.status] ? c.status : 'aberta', valor = CENT(c.valor);
    return { id: c.id, benef: c.benef, ym: YM(c.ym), chave: S(c.chave, 90), texto: S(c.texto, 70) || 'Desconto', valor, canal: CANAIS[c.canal] ? c.canal : 'outro', data: c.data, protocolo: PROTO(c.protocolo),
      status, devolvido: status === 'aberta' ? 0 : Math.min(CENT(c.devolvido), valor || CENT(c.devolvido)), fim: status === 'aberta' ? '' : DATA(c.fim) };
  }), c => c.id).sort((a, b) => b.data.localeCompare(a.data)).slice(0, MAX_CONTEST);
  const p = O(x.parametros);
  out.parametros = { tetoEmp: TAXA(p.tetoEmp), tetoCartao: TAXA(p.tetoCartao) };
  return { inss: out };
}

/* ---------- Datas ---------- */
export const hojeLocal = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
export const somaMes = (ym, k) => { const [y, m] = ym.split('-').map(Number), t = y * 12 + m - 1 + k; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`; };
export const fimDoMes = ym => `${ym}-${String(diasNoMes(+ym.slice(0, 4), +ym.slice(5, 7))).padStart(2, '0')}`;
export const diaNoMes = (ym, d) => `${ym}-${String(Math.min(d, diasNoMes(+ym.slice(0, 4), +ym.slice(5, 7)))).padStart(2, '0')}`;
/** Competência mais provável do extrato que a pessoa tem na mão: até o dia 10, a do mês passado. */
export const competenciaProvavel = (hoje = hojeLocal()) => +hoje.slice(8, 10) <= 10 ? somaMes(hoje.slice(0, 7), -1) : hoje.slice(0, 7);
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/* ---------- Classificação de cada linha ---------- */
const R_ASSOC = [/\bcontrib/, /\bmensalidade\b(?! reajustada)/, /\bassoc/, /\bsind(?:\.|\b(?!ic[oa]s?\b))/, /\bsindica[tl]/, /\bfederacao\b/, /\bconfederacao\b/, /\bclube\b/, /\buniao\b/, /\binstituto\b(?! nacional do seguro)/, /\bentidade/];
/**
 * Tipo de uma linha do extrato, pela rubrica (código de 3 dígitos) e pelas palavras (sem acento).
 * A ordem importa: "cartão consignado de benefício" é cartão (não empréstimo); "SINDICO" de condomínio não é sindicato.
 */
export function classifica(desc, cod = '') {
  const p = ' ' + plain(desc).replace(/\s+/g, ' ') + ' ';
  if (cod === '101' || /valor total de mr|renda mensal|\bbeneficio (do periodo|mensal)\b|\bmr do periodo\b/.test(p)) return 'beneficio';
  if (cod === '104' || cod === '207' || /\b13\s?[oº°]|decimo terceiro|abono anual|gratificacao natalina/.test(p)) return '13';
  if (/devoluc|ressarc|restituic|reembols|estorno/.test(p)) return 'devolucao';
  if (cod === '201' || /imposto de renda|\bi\.?\s?r\.?\s?r?\.?f?\b|\birrf\b/.test(p)) return 'ir';
  if (cod === '202' || /pensao alimenticia|\balimentos\b/.test(p)) return 'pensao';
  if (cod === '912' || /debito com (o )?inss|\bdebito inss\b|consignacao (de )?debito/.test(p)) return 'debito';
  if (R_ASSOC.some(r => r.test(p))) return 'associativo';
  if (cod === '268' || /\brcc\b|cartao consignado de beneficio|cartao (de )?beneficio/.test(p)) return 'rcc';
  if (cod === '217' || /\brmc\b|reserva de margem|cartao de credito/.test(p)) return 'rmc';
  if (cod === '216' || /consignac|consignado|emprestimo/.test(p)) return 'emprestimo';
  if (/\bseguro/.test(p)) return 'seguro';
  return 'outro';
}
export const ehCredito = tipo => tipo === 'beneficio' || tipo === '13' || tipo === 'devolucao' || tipo === 'credito';
export const ESPERADOS = { ir: 'Imposto de renda: desconto previsto em lei.', pensao: 'Pensão alimentícia: desconto por decisão da Justiça.', debito: 'Débito com o INSS: o motivo aparece no Meu INSS, em Extrato de pagamento.' };
const NOME_TIPO = { emprestimo: 'Empréstimo consignado', rmc: 'Cartão de crédito consignado (RMC)', rcc: 'Cartão consignado de benefício (RCC)', associativo: 'Associação ou sindicato', seguro: 'Seguro', ir: 'Imposto de renda', pensao: 'Pensão alimentícia', debito: 'Débito com o INSS', outro: 'Outro desconto' };
export const nomeTipo = t => NOME_TIPO[t] || 'Desconto';
/** Chave estável de um desconto (para comparar meses): tipo + descrição sem números nem sinais. */
export const chaveDe = (tipo, desc) => `${tipo}|${plain(mascara(desc)).replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 70)}`;

/* ---------- Leitura do extrato ---------- */
const DINHEIRO = /(-\s?)?(?:R\$\s?)?(\d{1,3}(?:\.\d{3})+,\d{2}|\d+,\d{2})(?!\d)/g;
const competencia = p => {
  let r = /compet\w*\.?\s*:?\s*(\d{1,2})\s*\/\s*(\d{4})/.exec(p);
  if (r && +r[1] >= 1 && +r[1] <= 12) return `${r[2]}-${String(+r[1]).padStart(2, '0')}`;
  r = /compet\w*\.?\s*:?\s*(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-z]*\.?\s*(?:\/|de|-)?\s*(\d{4})/.exec(p);
  if (r) return `${r[2]}-${String(MESES.indexOf(r[1]) + 1).padStart(2, '0')}`;
  r = /periodo\s*:?\s*(?:de\s*)?\d{2}\/(\d{2})\/(\d{4})\s*a\s*\d{2}\/\d{2}\/\d{4}/.exec(p);
  return r && +r[1] >= 1 && +r[1] <= 12 ? `${r[2]}-${r[1]}` : '';
};
const R_NB = /(?:\bn\.?\s?b\.?\b|numero do beneficio|beneficio\s*(?:n[ou.º°]*)?)\s*:?\s*(\d{3}[.\s]?\d{3}[.\s]?\d{3}[-.\s]?\d)(?!\d)/;
/** Pistas de BPC/LOAS no texto. Servem só para escolher a margem na hora: nunca vão para o cofre. */
export const pareceBPC = texto => /amparo social|\bloas\b|\bbpc\b|prestacao continuada|especie\s*:?\s*8[78]\b/.test(plain(texto));

/**
 * Lê o texto do Extrato de pagamento (Meu INSS). Separa por benefício (pelo número, guardando só os 4 últimos dígitos)
 * e por competência. Devolve { blocos: [{ final4, ym, bruto, liquido, linhas, bpc }], ignoradas }.
 * Linhas: { cod, desc (mascarada), valor (centavos, positivo), tipo, credito, chave }.
 */
export function interpretar(texto) {
  const bruto = String(texto ?? '').slice(0, MAX_TEXTO), blocos = [], ignoradas = [];
  let nb = '', atual = null, bpcGeral = pareceBPC(bruto);
  const novo = (ym = '') => { atual = { final4: nb, ym, bruto: 0, liquido: 0, linhas: [], bpc: bpcGeral }; blocos.push(atual); return atual; };
  for (const cru of bruto.split(/\r?\n|\u2028/)) {
    const l = cru.replace(/[\s\u00a0]+/g, ' ').trim(); if (!l) continue;
    const p = plain(l), rnb = R_NB.exec(p);
    if (rnb) { const f = final4De(rnb[1]); if (f !== nb) { nb = f; if (atual && !atual.linhas.length && !atual.bruto) atual.final4 = nb; else atual = null; } }
    const ym = competencia(p);
    if (ym && atual?.ym !== ym) { const ja = blocos.find(b => b.ym === ym && b.final4 === nb); if (ja) atual = ja; else if (atual && !atual.ym && !atual.linhas.length && !atual.bruto) atual.ym = ym; else novo(ym); }
    if (pareceBPC(p) && atual) atual.bpc = true;
    const vs = [...l.matchAll(DINHEIRO)]; if (!vs.length) continue;
    const ult = vs[vs.length - 1], valor = parseMoney(ult[2]);
    if (!(valor > 0)) continue;
    if (/margem (consignavel )?(disponivel|livre|utilizada)|\blimite\b|saldo devedor|valor (emprestado|liberado)/.test(p)) { ignoradas.push(mascara(l).slice(0, 80)); continue; }
    if (/valor bruto|total bruto|total (de|dos) creditos|creditos totais/.test(p)) { (atual || novo()).bruto = valor; continue; }
    if (/valor liquido|liquido a receber|total liquido|valor a receber|valor creditado|\bliquido\b/.test(p)) { (atual || novo()).liquido = valor; continue; }
    if (/total (de|dos) descontos|descontos totais|^total\b|total geral/.test(p)) continue;
    const mc = /^\s*(\d{3})\b(?![.,/]\d)/.exec(l), cod = mc ? mc[1] : '';
    let desc = l.slice(0, ult.index).replace(/^\s*\d{3}\b\s*[-–:]?\s*/, '').replace(DINHEIRO, ' ').replace(/R\$/g, ' ').replace(/[\s|;:–-]+$/g, '').replace(/\s+/g, ' ').trim();
    if (!desc) desc = l.slice(ult.index + ult[0].length).replace(/\s+/g, ' ').trim();
    if (!/[a-zA-ZÀ-ú]{3}/.test(desc)) { ignoradas.push(mascara(l).slice(0, 80)); continue; }
    const tipo = classifica(desc, cod), b = atual || novo();
    if (b.linhas.length >= MAX_LINHAS) continue;
    const d = mascara(desc).slice(0, 70);
    b.linhas.push({ cod, desc: d, valor, tipo, credito: ehCredito(tipo), chave: '' });
  }
  for (const b of blocos) {
    const vistas = new Map();
    for (const x of b.linhas) { const k = chaveDe(x.tipo, x.desc), n = (vistas.get(k) || 0) + 1; vistas.set(k, n); x.chave = n > 1 ? `${k}#${n}` : k; }
    const cred = b.linhas.filter(x => x.credito).reduce((a, x) => a + x.valor, 0), desc = b.linhas.filter(x => !x.credito).reduce((a, x) => a + x.valor, 0);
    if (!b.bruto) b.bruto = cred;
    if (!b.liquido && b.bruto) b.liquido = Math.max(0, b.bruto - desc);
  }
  return { blocos: blocos.filter(b => b.linhas.length || b.bruto), ignoradas: ignoradas.slice(0, 20) };
}

/** Qual benefício cadastrado é o do bloco: pelos 4 últimos dígitos; senão, o único; senão, o de valor bruto mais perto. */
export function benefDoBloco(beneficios, b) {
  if (!beneficios.length) return null;
  if (b.final4) { const x = beneficios.find(z => z.final4 === b.final4); if (x) return x; }
  if (beneficios.length === 1) return beneficios[0];
  const comValor = beneficios.filter(z => z.bruto && b.bruto);
  if (!comValor.length) return null;
  const x = comValor.map(z => ({ z, d: Math.abs(z.bruto - b.bruto) })).sort((a, c) => a.d - c.d)[0];
  return x.d <= Math.max(5000, x.z.bruto * 0.1) ? x.z : null;
}

/** Guarda (ou troca) o mês de um benefício no histórico. Devolve o que havia antes, para Desfazer. */
export function guardarMes(e, benef, b) {
  const antes = e.historico.find(m => m.benef === benef && m.ym === b.ym) || null;
  e.historico = e.historico.filter(m => m !== antes);
  e.historico.unshift({ benef, ym: b.ym, bruto: b.bruto, liquido: b.liquido, linhas: b.linhas.slice(0, MAX_LINHAS).map(l => ({ cod: l.cod, desc: mascara(l.desc).slice(0, 70), valor: l.valor, tipo: l.tipo, credito: !!l.credito, chave: l.chave })) });
  e.historico.sort((a, c) => c.ym.localeCompare(a.ym));
  const doBenef = e.historico.filter(m => m.benef === benef);
  if (doBenef.length > MAX_MESES) e.historico = e.historico.filter(m => m.benef !== benef || doBenef.indexOf(m) < MAX_MESES);
  return antes;
}
export const meses = (e, benef) => e.historico.filter(m => m.benef === benef).sort((a, b) => b.ym.localeCompare(a.ym));
export const mes = (e, benef, ym) => e.historico.find(m => m.benef === benef && m.ym === ym) || null;
const anterior = (e, benef, ym) => meses(e, benef).find(m => m.ym < ym) || null;

/* ---------- Semáforo ---------- */
export const COR = { verde: 'Certo', amarelo: 'Confira', vermelho: 'Atenção' };
const brl = c => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const ddmm = iso => iso.split('-').reverse().join('/');

/**
 * Cor de cada linha do mês. Nunca acusa: "parece irregular, confira".
 * Devolve { mes, anterior, descontos: [{ ...linha, cor, motivo, acoes, contestacao }], creditos, terminaram, conta: { verde, amarelo, vermelho }, totalDescontos }.
 */
export function avaliar(e, benef, ym, { hoje = hojeLocal() } = {}) {
  const m = mes(e, benef, ym); if (!m) return null;
  const ant = anterior(e, benef, ym), recs = new Map(e.reconhecidos.filter(r => r.benef === benef).map(r => [r.chave, r]));
  const contest = e.contestacoes.filter(c => c.benef === benef && c.status !== 'desisti');
  const descontos = m.linhas.filter(l => !l.credito).map(l => {
    const prev = ant?.linhas.find(x => x.chave === l.chave && !x.credito) || null, rec = recs.get(l.chave), c = contest.find(x => x.chave === l.chave) || null;
    const base = { ...l, prev: prev?.valor || 0, contestacao: c };
    if (c && (c.status === 'aberta' || ym > c.ym)) return { ...base, cor: 'vermelho', acoes: ['ver'],
      motivo: c.status === 'aberta' ? `Você disse que não reconhece. Anotado em ${ddmm(c.data)}${c.protocolo ? `, protocolo ${c.protocolo}` : ''}.` : 'Continua aparecendo depois da contestação. Confira no Meu INSS e fale de novo pelo 135.' };
    if (l.tipo === 'associativo') return { ...base, cor: 'vermelho', acoes: ['contestar'],
      motivo: ym >= REGRAS.associativo.proibidoDesde.slice(0, 7) ? 'Parece mensalidade de associação ou sindicato: esse desconto é proibido desde 07/01/2026, mesmo com autorização. Confira.' : 'Parece mensalidade de associação ou sindicato. Confira se você autorizou.' };
    if (ESPERADOS[l.tipo]) return { ...base, cor: 'verde', acoes: [], motivo: ESPERADOS[l.tipo] };
    if ((l.tipo === 'rmc' || l.tipo === 'rcc') && !rec && ant && !prev && ym >= REGRAS.cartoesSuspensos.desde.slice(0, 7)) return { ...base, cor: 'vermelho', acoes: ['reconhecer', 'contestar'],
      motivo: `Cartão consignado novo de ${brl(l.valor)}. Novos cartões estão suspensos desde 29/04/2026${REGRAS.cartoesSuspensos.confirmado ? '' : ' (a confirmar)'}. Você pediu este cartão?` };
    if (rec) {
      const ref = prev ? prev.valor : rec.valor;
      if (ref && Math.abs(l.valor - ref) > TOLERANCIA) return { ...base, cor: 'amarelo', acoes: ['reconhecer', 'contestar'], motivo: `Mudou de valor: era ${brl(ref)}, agora é ${brl(l.valor)}. Você reconhece?` };
      return { ...base, cor: 'verde', acoes: ['desmarcar'], motivo: prev ? 'Igual ao mês passado. Você confirmou que é seu.' : 'Você confirmou que é seu.' };
    }
    if (l.tipo === 'seguro') return { ...base, cor: 'amarelo', acoes: ['reconhecer', 'contestar'], motivo: `Seguro de ${brl(l.valor)}: só pode ser descontado se você contratou. Você reconhece?` };
    return { ...base, cor: 'amarelo', acoes: ['reconhecer', 'contestar'],
      motivo: prev ? `${nomeTipo(l.tipo)} de ${brl(l.valor)}, que já vinha antes. Você reconhece?` : ant ? `Desconto novo de ${brl(l.valor)}: você reconhece?` : `${nomeTipo(l.tipo)} de ${brl(l.valor)}: você reconhece?` };
  });
  const creditos = m.linhas.filter(l => l.credito).map(l => ({ ...l, motivo: l.tipo === '13' ? 'Parte do 13º (abono anual): é entrada, não desconto.' : l.tipo === 'devolucao' ? 'Devolução ou ressarcimento: confira se é de um desconto que você contestou.' : l.tipo === 'beneficio' ? 'Valor do benefício.' : 'Entrada.' }));
  const terminaram = (ant?.linhas || []).filter(x => !x.credito && (recs.has(x.chave) || ESPERADOS[x.tipo] || x.tipo === 'emprestimo' || x.tipo === 'rmc' || x.tipo === 'rcc') && !m.linhas.some(l => l.chave === x.chave))
    .map(x => ({ ...x, cor: 'verde', motivo: x.tipo === 'emprestimo' ? 'Não veio este mês: o contrato pode ter sido quitado.' : 'Não veio este mês.' }));
  const conta = { verde: 0, amarelo: 0, vermelho: 0 }; for (const d of descontos) conta[d.cor]++;
  return { mes: m, anterior: ant, descontos, creditos, terminaram, conta, totalDescontos: descontos.reduce((a, d) => a + d.valor, 0),
    devolucoes: creditos.filter(c => c.tipo === 'devolucao').reduce((a, c) => a + c.valor, 0), hoje };
}

/** "É meu": guarda o desconto como reconhecido (com o valor de agora). */
export function reconhecer(e, benef, linha, hoje = hojeLocal()) {
  const i = e.reconhecidos.findIndex(r => r.benef === benef && r.chave === linha.chave), antes = i >= 0 ? { ...e.reconhecidos[i] } : null;
  const r = { benef, chave: linha.chave, valor: linha.valor, em: hoje };
  if (i >= 0) e.reconhecidos[i] = r; else { if (e.reconhecidos.length >= MAX_RECON) e.reconhecidos.shift(); e.reconhecidos.push(r); }
  return antes;
}
export function desmarcar(e, benef, chave) { const i = e.reconhecidos.findIndex(r => r.benef === benef && r.chave === chave); return i >= 0 ? e.reconhecidos.splice(i, 1)[0] : null; }

/* ---------- "Não reconheço" ---------- */
/** Passos oficiais, em ordem. Sem link de WhatsApp, sem ligação pela Gaveta: a pessoa faz. */
export function passosContestar(tipo) {
  const assoc = tipo === 'associativo', credito = tipo === 'emprestimo' || tipo === 'rmc' || tipo === 'rcc';
  return [
    'Não pague nada a ninguém para cancelar. O INSS não manda WhatsApp nem SMS e não liga pedindo dados.',
    assoc ? 'No aplicativo ou no site Meu INSS, toque no sininho (avisos) ou em "Extrato de benefício" e escolha o desconto para dizer que não autorizou.'
      : credito ? 'No Meu INSS, abra "Extrato de empréstimos" e veja qual banco e qual contrato aparecem. Anote o nome do banco.'
        : 'No Meu INSS, abra "Extrato de pagamento" e veja o nome completo do desconto.',
    `Se preferir, ligue 135 (${REGRAS.telefone.horario}) ou vá a uma agência dos Correios. Peça o número do protocolo e anote aqui.`,
    assoc ? `A entidade tem ${REGRAS.provaEntidade.diasUteis} dias úteis para mostrar a autorização. Se não mostrar, a lei manda devolver tudo em até ${REGRAS.devolucao.dias} dias.`
      : credito ? `Peça ao banco a cópia do contrato e o cancelamento. Desde 2026, a contratação exige a sua biometria; por telefone ou procuração é proibido. Se o desconto for considerado indevido, a lei manda o banco devolver em até ${REGRAS.devolucao.dias} dias.`
        : `Se o desconto for considerado indevido, a lei manda devolver em até ${REGRAS.devolucao.dias} dias da decisão.`,
    'Guarde o protocolo e confira os próximos extratos. A Gaveta lembra você em 30 dias.',
  ];
}
export function novaContestacao(e, { benef, ym = '', linha, canal = 'meuinss', data, protocolo = '' }, { id = globalThis.crypto?.randomUUID?.() || String(Date.now()) } = {}) {
  if (!ehData(data)) throw new Error('Informe a data em que você contestou.');
  const c = { id, benef, ym, chave: linha?.chave || '', texto: mascara(linha?.desc || 'Desconto').slice(0, 70), valor: CENT(linha?.valor), canal: CANAIS[canal] ? canal : 'outro', data, protocolo: PROTO(protocolo), status: 'aberta', devolvido: 0, fim: '' };
  e.contestacoes.unshift(c); if (e.contestacoes.length > MAX_CONTEST) e.contestacoes.length = MAX_CONTEST;
  return c;
}
/** Datas do caminho: lembrete da devolução (30 dias) e prazo da entidade para provar (15 dias úteis). */
export const prazos = c => ({ lembrete: somaDias(c.data, REGRAS.devolucao.dias), entidade: somaDiasUteis(c.data, REGRAS.provaEntidade.diasUteis) });
export function encerrar(c, status, { devolvido = 0, hoje = hojeLocal() } = {}) {
  if (!STATUS[status]) throw new Error('Situação desconhecida.');
  c.status = status; c.devolvido = status === 'aberta' ? 0 : Math.min(CENT(devolvido), c.valor || CENT(devolvido)); c.fim = status === 'aberta' ? '' : hoje;
  return c;
}

/* ---------- Margem consignável e juros ---------- */
/** Regra de margem que vale na data (ISO). */
export function regraMargem(data) {
  const r = REGRAS.margem.find(x => data >= x.desde) || REGRAS.margem[REGRAS.margem.length - 1];
  return { ...r, aConfirmar: data > r.confirmadoAte };
}
/** Percentuais (em %) por modalidade para RGPS ou BPC na data. */
export const percentuais = (data, bpc = false) => { const r = regraMargem(data); return { ...(bpc ? r.bpc : r.rgps), unificada: r.unificada, aConfirmar: r.aConfirmar, fonte: r.fonte }; };
const usadoNoMes = m => {
  const s = t => (m?.linhas || []).filter(l => !l.credito && l.tipo === t).reduce((a, l) => a + l.valor, 0);
  return { emprestimo: s('emprestimo'), rmc: s('rmc'), rcc: s('rcc') };
};
/**
 * Margem estimada do mês (competência `ym`): base = bruto menos imposto de renda e pensão alimentícia.
 * Nunca negativa. A margem oficial (colada do Extrato de Empréstimos) vem junto e tem prioridade na tela.
 */
export function margem(e, benef, ym, { bpc = false, bruto = 0 } = {}) {
  const m = mes(e, benef, ym), b = e.beneficios.find(x => x.id === benef);
  const doBenef = (m?.linhas || []).filter(l => l.tipo === 'beneficio').reduce((a, l) => a + l.valor, 0); // sem o 13º
  const br = doBenef || m?.bruto || bruto || b?.bruto || 0, obrig = (m?.linhas || []).filter(l => !l.credito && (l.tipo === 'ir' || l.tipo === 'pensao')).reduce((a, l) => a + l.valor, 0);
  const base = Math.max(0, br - obrig), data = fimDoMes(ym), P = percentuais(data, bpc), u = usadoNoMes(m);
  const lim = pc => Math.round(base * pc / 100), item = (limite, usado) => ({ limite, usado, livre: Math.max(0, limite - usado), passou: usado > limite + TOLERANCIA });
  const usadoTotal = u.emprestimo + u.rmc + u.rcc;
  const partes = P.unificada ? { total: item(lim(P.total), usadoTotal) }
    : bpc ? { emprestimo: item(lim(P.emprestimo), u.emprestimo), cartoes: item(lim(P.cartoes), u.rmc + u.rcc) }
      : { emprestimo: item(lim(P.emprestimo), u.emprestimo), rmc: item(lim(P.rmc), u.rmc), rcc: item(lim(P.rcc), u.rcc) };
  return { base, bruto: br, obrigatorios: obrig, percentuais: P, partes, total: item(lim(P.total), usadoTotal), oficial: e.margemOficial.find(x => x.benef === benef) || null, aConfirmar: P.aConfirmar };
}
/** Lê a margem do texto do Extrato de Empréstimos (só os três valores de margem disponível). */
export function lerMargemOficial(texto, hoje = hojeLocal()) {
  const out = { data: hoje, emprestimo: 0, rmc: 0, rcc: 0 }; let achou = false;
  for (const cru of String(texto ?? '').slice(0, MAX_TEXTO).split(/\r?\n/)) {
    const p = plain(cru); if (!/margem|disponivel/.test(p)) continue;
    const vs = [...cru.matchAll(DINHEIRO)]; if (!vs.length) continue;
    const v = parseMoney(vs[vs.length - 1][2]); if (v == null || v < 0) continue;
    const k = /\brcc\b|cartao consignado de beneficio|cartao beneficio/.test(p) ? 'rcc' : /\brmc\b|cartao de credito|reserva de margem/.test(p) ? 'rmc' : /emprest|consignavel|consignado/.test(p) ? 'emprestimo' : '';
    if (k && !out[k]) { out[k] = v; achou = true; }
  }
  return achou ? out : null;
}
export const tetos = e => ({ emprestimo: e?.parametros?.tetoEmp ?? REGRAS.teto.emprestimo, cartao: e?.parametros?.tetoCartao ?? REGRAS.teto.cartao, editado: e?.parametros?.tetoEmp != null || e?.parametros?.tetoCartao != null });
/**
 * Taxa do contrato contra o teto. Calcula a taxa pelo valor liberado, parcela e número de parcelas (como em Cartões);
 * se faltar dado, usa a taxa informada. { taxa (% ao mês), origem, teto, acima, folga }.
 */
export function avaliaContrato(c, T = tetos(null)) {
  const teto = c.tipo === 'emprestimo' ? T.emprestimo : T.cartao;
  const i = c.liberado && c.parcela && c.n ? taxaImplicita(c.liberado, c.parcela, c.n) : null;
  const taxa = i != null ? Math.round(i * 1e6) / 1e4 : c.taxaInformada;
  if (taxa == null) return { taxa: null, origem: '', teto, acima: false, folga: null };
  return { taxa, origem: i != null ? 'calculada' : 'informada', teto, acima: taxa > teto + 0.005, folga: Math.round((teto - taxa) * 100) / 100 };
}

/* ---------- Resumos ---------- */
/** Último mês avaliado de cada benefício, para a Visão geral e os avisos. */
export function resumo(e, hoje = hojeLocal()) {
  return (e?.beneficios || []).map(b => { const m = meses(e, b.id)[0]; return { b, av: m ? avaliar(e, b.id, m.ym, { hoje }) : null }; });
}
export const contestacoesAbertas = e => (e?.contestacoes || []).filter(c => c.status === 'aberta');

/* ---------- Avisos do aparelho (tipo 'inss') ---------- */
/**
 * Lembretes entre `de` e `ate` (inclusive): no dia do pagamento de cada benefício ("cole o extrato para conferir")
 * e 30 dias depois de cada contestação aberta ("a devolução caiu?"). Sem valor; no modo discreto, sem o assunto.
 * Para notificacoes-calc.planejar: add('inss', l.data, l.titulo, l.texto, l.tela, l.tag).
 */
export function lembretes(state, de, ate, { discreto = false } = {}) {
  const e = O(state).inss; if (!e || !ehData(de) || !ehData(ate) || de > ate) return [];
  const out = [], push = (data, texto, tag) => { if (data >= de && data <= ate) out.push({ tipo: 'inss', data, titulo: discreto ? 'Lembrete da Gaveta' : 'Benefício do INSS', texto: discreto ? 'Você tem um passo para conferir na Gaveta.' : texto, tela: 'inss', tag }); };
  for (const b of L(e.beneficios)) {
    if (!b.diaPagamento) continue;
    for (let ym = de.slice(0, 7), k = 0; ym <= ate.slice(0, 7) && k < 24; ym = somaMes(ym, 1), k++)
      push(diaNoMes(ym, b.diaPagamento), `Dia do pagamento de ${b.apelido}: cole o extrato do Meu INSS para conferir os descontos.`, `inss-pag-${b.id}-${ym}`);
  }
  for (const c of contestacoesAbertas(e)) push(prazos(c).lembrete, 'Já faz 30 dias da contestação do desconto. A devolução caiu? Confira o extrato.', `inss-dev-${c.id}`);
  return out.sort((a, b) => a.data.localeCompare(b.data) || a.tag.localeCompare(b.tag));
}
