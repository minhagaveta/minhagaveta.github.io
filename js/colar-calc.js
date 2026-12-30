// Colar do banco: lê SMS, notificações, comprovantes de Pix e linhas de extrato coladas e devolve lançamentos para revisar.
// Puro (sem DOM), testável no Node. Nada aqui guarda o texto: ele só é lido.
import { parseMoney, plain } from './parsers.js';

export const MAX_TEXTO = 20000, MAX_ITENS = 200;
/** Este módulo não guarda nada no cofre: o texto colado fica só na memória até a pessoa confirmar. */
export function normaliza() { return {}; }

export const TIPOS = { compra: 'Compra no cartão', debito: 'Compra no débito', 'pix-enviado': 'Pix enviado', 'pix-recebido': 'Pix recebido', transferencia: 'Transferência', pagamento: 'Pagamento', saque: 'Saque', credito: 'Crédito em conta', estorno: 'Estorno', outro: 'Não identificado' };
const BANCOS = [['Nubank', /\bnubank\b|\bnu pagamentos\b|\bnuconta\b/], ['Inter', /\bbanco inter\b|(^|\n)\s*inter\b/], ['Itaú', /\bitau\b|\bpersonnalite\b|\biti\b/], ['Bradesco', /\bbradesco\b|\bbradescard\b/], ['Banco do Brasil', /\bbanco do brasil\b|\bourocard\b|(^|\n)\s*bb\b|\bbb informa\b/], ['Caixa', /\bcaixa\b|\bcef\b/], ['Santander', /\bsantander\b/], ['C6 Bank', /\bc6( bank)?\b/], ['PicPay', /\bpicpay\b/], ['Mercado Pago', /\bmercado ?pago\b/]];
const MESES = { jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12 };

/* ---------- Códigos que não são lançamentos ---------- */
/** 'pix' para Pix copia e cola (BR Code), 'boleto' para linha digitável ou código de barras, ou ''. */
export function codigoPagamento(texto) {
  const t = String(texto ?? '').trim();
  if (/^000201/.test(t) && t.length >= 50 && /6304[0-9A-F]{4}$/i.test(t.replace(/\s+/g, ''))) return 'pix';
  const d = t.replace(/[\s.\-]/g, '');
  if (/^\d{44,48}$/.test(d)) return 'boleto';
  return '';
}

/* ---------- Valores ---------- */
const NUM = /(?<![\w/.,:*])([+-]\s?)?(R\$\s?|BRL\s?)?([+-]\s?)?(\d[\d.,]*\d|\d)(?:\s?([DC])(?![\wÀ-ú]))?/gi;
const VIRGULA = /^\d{1,3}(\.\d{3})*,\d{2}$|^\d+,\d{2}$/, PONTO = /^\d{1,3}(,\d{3})*\.\d{2}$|^\d+\.\d{2}$/;
/** Todos os valores em dinheiro de uma linha: { v (centavos, positivo), sinal (-1, 1 ou 0), papel, i }. */
export function valores(linha) {
  const out = [];
  for (const m of String(linha).matchAll(NUM)) {
    const [tudo, s1, rs, s2, n, dc] = m, depois = linha[m.index + tudo.length] || '';
    if (/[\d/:%]/.test(depois) || /^[.,]\d/.test(linha.slice(m.index + tudo.length))) continue;
    const sinal = (s1 || s2 || '').trim() === '-' || /d/i.test(dc || '') ? -1 : (s1 || s2 || '').trim() === '+' || /c/i.test(dc || '') ? 1 : 0;
    let v;
    if (rs) v = parseMoney(n);
    else if (VIRGULA.test(n)) v = parseMoney(n);
    else if (PONTO.test(n) && (sinal || dc || n.includes(',') || n.split('.')[0].length >= 3)) v = Math.round(Number(n.replace(/,/g, '')) * 100);
    else continue;
    if (!(v > 0) || v >= 1e11) { if (v === 0) out.push({ v: 0, sinal, papel: 'zero', i: m.index }); continue; }
    const antes = plain(linha.slice(Math.max(0, m.index - 32), m.index));
    const papel = /\b(limite|saldo|disponivel|disponiveis)\b[^\d]*$/.test(antes) ? 'saldo' : /(\d{1,2}\s?x\s?(de)?|parcelas? de|vezes de)\s*$/.test(antes) ? 'parcela' : /\b(tarifa|juros|iof|multa)\b[^\d]*$/.test(antes) ? 'tarifa' : 'valor';
    out.push({ v, sinal, papel, i: m.index });
  }
  return out;
}
const relevantes = l => valores(l).filter(x => x.papel === 'valor');

/* ---------- Datas ---------- */
export const hojeLocal = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const isoValida = (y, m, d) => { const s = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, t = new Date(s + 'T00:00:00Z'); return !isNaN(t) && t.toISOString().slice(0, 10) === s && y > 1990 ? s : ''; };
const menosDias = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') - n * 864e5).toISOString().slice(0, 10);
/** Sem ano, vale o ano de hoje; se a data cair no futuro, é do ano passado. */
const semAno = (d, m, hoje) => { const y = +hoje.slice(0, 4), a = isoValida(y, m, d); return a && a > hoje ? isoValida(y - 1, m, d) : a; };
/** Primeira data do texto (dd/mm/aaaa, dd/mm, 12 de março, 12 MAR, hoje, ontem), ou ''. Ignora "parcela 1/3" e vencimentos. */
export function acharData(texto, hoje = hojeLocal()) {
  const p = plain(texto); let r;
  const rx = /(?<![\d/])(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}|\d{2}))?(?![\d/,]|\.\d)|(?<!\d)(\d{1,2})\s+(?:de\s+)?(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-z]*\.?(?:\s+(?:de\s+)?(\d{4}))?(?![a-z])|\b(anteontem|ontem|hoje)\b/g;
  while ((r = rx.exec(p))) {
    const antes = p.slice(Math.max(0, r.index - 14), r.index);
    if (/parc\w*\.?\s*$|venc\w*\s*(em\s*)?$|\bate\s*$/.test(antes)) continue;
    if (r[7]) return r[7] === 'hoje' ? hoje : menosDias(hoje, r[7] === 'ontem' ? 1 : 2);
    if (r[1]) { if (r[3] == null && r[0].includes('.')) continue; const y = r[3] ? (r[3].length === 2 ? 2000 + +r[3] : +r[3]) : 0, a = y ? isoValida(y, +r[2], +r[1]) : semAno(+r[1], +r[2], hoje); if (a) return a; continue; }
    const m = MESES[r[5]], a = r[6] ? isoValida(+r[6], m, +r[4]) : semAno(+r[4], m, hoje); if (a) return a;
  }
  return '';
}
/** Hora da notificação ou do comprovante ("às 14:22", "14h22", "12/12/2026 - 09:05:31"), ou ''. Ignora horários de vencimento e de agendamento. */
export function acharHora(texto) {
  const p = plain(texto), rx = /(?<![\d:,.])([01]?\d|2[0-3])\s?[:h]\s?([0-5]\d)(?::[0-5]\d)?(?!\d|[,.]\d)/g; let r;
  while ((r = rx.exec(p))) {
    const antes = p.slice(Math.max(0, r.index - 26), r.index);
    if (/venc\w*\s*(em\s*)?[\d/]*\s*(as\s*)?$|\bate\s*(as\s*)?$/.test(antes)) continue;
    if (/r\$\s*$/.test(antes)) continue;
    return `${r[1].padStart(2, '0')}:${r[2]}`;
  }
  return '';
}
const soData = l => !relevantes(l).length && /^(hoje|ontem|anteontem|(seg|ter|qua|qui|sex|sab|dom)[a-z-]*,?\s*)?[\s,]*(\d{1,2}[/.-]\d{1,2}([/.-]\d{2,4})?|\d{1,2}\s+(de\s+)?[a-z]{3,9}\.?(\s+(de\s+)?\d{4})?)?\s*$/.test(plain(l)) && /\d|hoje|ontem/.test(plain(l));

/* ---------- Tipo, banco, cartão e parcelas ---------- */
// [tipo, sinal, padrão]: vale o padrão que aparece primeiro no texto (o título da notificação costuma vir antes).
const REGRAS = [
  ['estorno', 1, /estorn|reembols|devolucao|compra cancelad|cancelamento d[ae] compra/],
  ['pix-recebido', 1, /pix recebid|recebeu (um )?pix|pix de entrada|recebimento de pix|pix (no valor de r\$ [\d.,]+ )?(foi )?recebido/],
  ['transferencia', 1, /transferencia recebid|ted recebid|doc recebid|voce recebeu|recebeu uma transferencia|recebid[oa] de\b/],
  ['credito', 1, /deposito|credito em conta|credito de salario|\bsalario\b|creditad[oa]|\bcashback\b|rendimento/],
  ['pix-enviado', -1, /pix enviad|enviou (um )?pix|pix realizad|pix efetuad|pix feito|pix para\b|pix transf|pagamento (via |com )?pix|pix qr ?code/],
  ['transferencia', -1, /transferencia (enviad|realizad|efetuad|feita)|ted enviad|doc enviad|voce enviou|voce transferiu|\btransferiu\b|transf(erencia)? para\b/],
  ['saque', -1, /\bsaque\b/],
  ['debito', -1, /compra (no |com |a )?debito|debito aprovad|cartao de debito|compra debito|debito em conta|\bdeb(ito)?\.? (aut|automatico)/],
  ['pagamento', -1, /pagamento (de boleto|de conta|efetuad|realizad|aprovad|agendado realizad)|boleto pago|voce pagou|\bpagou\b|pagamento de fatura|pagto|pgto|\bpag\.? (boleto|conta|titulo)|\bpagamento de\b/],
  ['compra', -1, /\bcompras?\b|aprovad[oa]|\bcredito a vista\b/],
  ['debito', -1, /\bdebito\b/],
  ['credito', 1, /\bcredito\b(?! (aprovad|a vista|parcelad|rotativo))/],
];
function tipoDe(p) {
  let melhor = null;
  for (const [tipo, sinal, rx] of REGRAS) { const m = rx.exec(p); if (m && (!melhor || m.index < melhor.i)) melhor = { tipo, sinal, i: m.index }; }
  return melhor || { tipo: 'outro', sinal: -1 };
}
export function bancoDe(texto) {
  const p = plain(texto), ini = p.split('\n').find(Boolean)?.slice(0, 40) || '';
  return (BANCOS.find(([, rx]) => rx.test(ini)) || BANCOS.find(([, rx]) => rx.test(p)) || [''])[0];
}
const finalDe = p => (/\bfina(?:l|is)\s*(?:de\s*)?[:#]?\s*(\d{4})\b|\*{2,}\s?(\d{4})\b|terminad[oa] em\s*(\d{4})\b/.exec(p) || []).slice(1).find(Boolean) || '';
function parcelasDe(p) { const r = /(?:em|parcelad[oa] em)\s*(\d{1,2})\s*(?:x|vezes|parcelas)(?![a-z])|\b(\d{1,2})\s?x\s?(?:de\s*)?r\$|\b(\d{1,2})x\b(?!\s*\d)/.exec(p); const n = r ? +(r[1] || r[2] || r[3]) : 0; return n >= 2 && n <= 72 ? n : 0; }
const IGNORA = [
  [/recusad|negad[oa]|nao (foi )?aprovad|nao autorizad|nao concluid|nao realizad|bloquead[oa]|falhou/, 'Compra ou transferência recusada: nada saiu da conta.'],
  [/\b(codigo|cod\.?|token|senha)\b.{0,30}\d{4,}|\d{4,}.{0,30}\b(codigo|token)\b|nao compartilhe/, 'Parece um código de segurança, não um lançamento. Ele foi descartado; nunca compartilhe esses códigos.'],
  [/\bfatura\b.{0,60}\b(fech|vence|venceu|vencimento|disponivel|em aberto)/, 'Aviso de fatura: o pagamento entra como lançamento quando você pagar.'],
  [/\bagendad[oa]\b(?!.{0,20}realizad)/, 'Agendamento: lance quando o pagamento acontecer.'],
];

/* ---------- Descrição ---------- */
const FIM = '(?=\\s*$|\\s*\\n|[.;!](?:\\s|$)|,\\s|\\s*\\|\\s|\\s+(?:no valor|valor|em \\d|dia \\d|às|as \\d|via\\b|cpf|cnpj|chave|com sucesso|foi |realizad|aprovad|para o cart|no cart|cart[aã]o|final \\d|pelo|pela|R\\$|\\d{1,2}\\/\\d{1,2}|hoje\\b|ontem\\b|anteontem\\b|(?:no|na|pelo|pela) (?:app|aplicativo|banco|picpay|nubank|inter|itau|ita[uú]|bradesco|caixa|santander|c6|mercado ?pago)\\b)|\\s*R\\$|\\s+-\\s)';
const RUIM = /^(r\$|\d|um |uma |o |a |os |as |seu |sua |voce|valor|pix|transfer|compra|cartao|conta|credito|debito|hoje|ontem|sucesso|seu cartao)|cartao|r\$|^(elo|visa|master\w*|ourocard|amex|hipercard)\b/;
const limpa = c => c.replace(/\b(cpf|cnpj)\b[\s:]*[\d*.\-/]+/gi, '').replace(/[*•]{3}[\d.*\-]*/g, '').replace(/\s+/g, ' ').replace(/^[\s:,\-–]+|[\s:,.\-–]+$/g, '').slice(0, 80);
function apos(texto, kw) {
  for (const m of texto.matchAll(new RegExp(kw, 'gi'))) {
    const r = new RegExp('^\\s*:?\\s*(.{2,80}?)' + FIM, 'i').exec(texto.slice(m.index + m[0].length)); if (!r) continue;
    const c = limpa(r[1]); if (c.length >= 2 && !RUIM.test(plain(c)) && !BANCOS.some(([n]) => plain(n) === plain(c))) return c;
  }
  return '';
}
const ROTULOS = { out: /^(para|destino|destinatario|favorecido|recebedor|beneficiario|quem recebeu|dados do recebedor|nome do recebedor|pago a|estabelecimento|loja|local)\b\s*:?\s*/, in: /^(de|origem|pagador|quem pagou|quem enviou|dados do pagador|remetente|enviado por|nome do pagador)\b\s*:?\s*/ };
/** Comprovantes: o rótulo numa linha ("Para", "Quem recebeu") e o nome na mesma linha ou na seguinte. */
function rotulado(linhas, lado) {
  for (let i = 0; i < linhas.length; i++) {
    const p = plain(linhas[i]), m = ROTULOS[lado].exec(p); if (!m) continue;
    let resto = linhas[i].slice(m[0].length).trim();
    for (let j = i + 1; !resto && j < Math.min(linhas.length, i + 4); j++) { const q = plain(linhas[j]); if (/^(nome|instituicao|cpf|cnpj|chave)\b\s*:?\s*$/.test(q)) continue; resto = /^nome\s*:/.test(q) ? linhas[j].replace(/^nome\s*:\s*/i, '') : linhas[j]; }
    const c = limpa(resto); if (c.length >= 2 && !RUIM.test(plain(c)) && !relevantes(c).length && !soData(c)) return c;
  }
  return '';
}
const PALAVRA = /^(compras?|aprovad[oa]s?|no|na|nos|em|de|do|da|seu|sua|cartao|credito|debito|a|vista|pix|enviad[oa]|recebid[oa]|transf\w*|ted|doc|valor|voce|realizad[oa]|efetuad[oa]|com|sucesso|pagamento|pagto|pgto|as|às|final|elo|visa|mastercard|master|ourocard|parcelad[oa]|parcela|e|ao|para|boleto|saque|pag|recebida|enviada|por|via|qr|code|conta|corrente|lancamento|hist\w*|saida|entrada|informa|bb|aviso)$/;
/** Sem padrão conhecido: tira datas, horas, valores e palavras genéricas das pontas. */
function sobra(texto, banco) {
  let t = texto.replace(/\n/g, ' ');
  if (banco) t = t.replace(new RegExp('^\\s*' + banco.replace(/[^\wÀ-ú ]/g, '.?') + '\\w*\\s*[:\\-]?', 'i'), '');
  t = t.replace(/^\s*(nubank|inter|itau|ita[uú]|bradesco|bb|caixa|santander|c6( bank)?|picpay|mercado ?pago)\s*:/i, '')
    .replace(/[+-]?\s?(R\$|BRL)\s?[+-]?\s?[\d.,]+(\s?[DC]\b)?|[+-]?\d[\d.]*,\d{2}(\s?[DC]\b)?|\b\d+\.\d{2}\b/gi, ' ').replace(/\b\d{1,2}[/.-]\d{1,2}([/.-]\d{2,4})?\b|\b\d{1,2}[:h]\d{2}(:\d{2})?h?\b/gi, ' ')
    .replace(/\bfina(l|is)\s*\d{4}\b|\b\d{1,2}\s?x\b|\bhoje\b|\bontem\b/gi, ' ').replace(/[|;]+/g, ' ');
  const w = t.split(/\s+/).filter(Boolean), sw = x => PALAVRA.test(plain(x).replace(/[^a-z0-9]/g, '')) || !/[a-zà-ú0-9]/i.test(x);
  while (w.length && sw(w[0])) w.shift(); while (w.length && sw(w.at(-1))) w.pop();
  return limpa(w.join(' '));
}
function descricao(linhas, texto, tipo, sinal, banco) {
  const fora = sinal < 0, tenta = fs => { for (const f of fs) { const c = f(); if (c) return c; } return ''; };
  const em = () => apos(texto, '\\b(?:em|no estabelecimento|estabelecimento|local)\\b'), hora = () => apos(texto, '\\b(?:a?s|às)\\s*\\d{1,2}[:h]\\d{2}(?::\\d{2})?h?\\s*[,\\-–]?'), traco = () => apos(texto, '\\bfinal\\s*\\d{4}\\s*[-–:]');
  const para = () => apos(texto, '\\b(?:para|pra|a favor de)\\b'), de = () => apos(texto, '\\b(?:de|por|enviad[oa] por)\\b'), resto = () => sobra(texto, banco);
  const rot = () => rotulado(linhas, fora ? 'out' : 'in');
  const nome = tipo === 'compra' || tipo === 'debito' ? tenta([traco, em, hora, rot, resto])
    : tipo === 'estorno' || tipo === 'credito' ? tenta([em, rot, de, resto])
    : fora ? tenta([rot, para, em, resto]) : tenta([rot, de, resto]);
  const sem = TIPOS[tipo] && tipo !== 'outro' ? TIPOS[tipo] : 'Lançamento colado';
  if (!nome) return sem;
  if (tipo === 'pix-enviado') return `Pix para ${nome}`;
  if (tipo === 'pix-recebido') return `Pix de ${nome}`;
  if (tipo === 'transferencia') return `Transferência ${fora ? 'para' : 'de'} ${nome}`;
  if (tipo === 'estorno' && !/estorn/i.test(nome)) return `Estorno ${nome}`;
  if (tipo === 'saque' && !/saque/i.test(nome)) return `Saque ${nome}`;
  return nome;
}

/* ---------- Leitura ---------- */
/** Um trecho (uma notificação, um SMS, um comprovante ou uma linha de extrato) vira um lançamento, ou um motivo para não virar. */
function lerTrecho(linhas, dataFixa, hoje) {
  const texto = linhas.join('\n'), p = plain(texto), origem = texto.slice(0, 400);
  for (const [rx, motivo] of IGNORA) if (rx.test(p)) return { ignorado: true, motivo, origem: rx === IGNORA[1][0] ? '' : origem };
  const vs = linhas.flatMap(valores), v1 = vs.find(x => x.papel === 'valor'), parcelas = parcelasDe(p), pv = vs.find(x => x.papel === 'parcela');
  const valor = v1?.v || (pv && parcelas ? pv.v * parcelas : 0);
  if (!valor) return { ignorado: true, motivo: 'Não achei um valor em reais.', origem };
  const t = tipoDe(p), sinal = (v1 || pv).sinal || t.sinal, banco = bancoDe(texto), final = finalDe(p);
  const dataTexto = acharData(texto, hoje), date = dataTexto || dataFixa || hoje;
  let desc = descricao(linhas, texto, t.tipo, sinal, banco);
  if (parcelas && !/\bem \d+x\b/.test(desc)) desc += ` (em ${parcelas}x)`;
  return { date, time: acharHora(texto), dataAchada: !!(dataTexto || dataFixa), desc: desc.slice(0, 200), amount: sinal * valor, tipo: t.tipo, banco, final, parcelas, cartao: !!final || /\bcartao\b|compra no credito/.test(p) || t.tipo === 'compra', reconhecido: t.tipo !== 'outro', origem };
}
const COMPROVANTE = /comprovante|id da transa|identificador|autenticacao|codigo da transa|dados do (pagador|recebedor)|quem (recebeu|pagou)|end ?to ?end/;
/**
 * Lê o texto colado. Devolve { codigo: 'pix'|'boleto'|'', itens: [lançamento], ignorados: [{ motivo, origem }] }.
 * Um valor só (ou um comprovante) vira um lançamento; vários valores em linhas diferentes viram vários.
 */
export function interpretar(bruto, { hoje = hojeLocal() } = {}) {
  const txt = String(bruto ?? '').slice(0, MAX_TEXTO).replace(/\u00a0/g, ' ').replace(/[−–]/g, '-').replace(/R\s+\$/g, 'R$').replace(/\r/g, '');
  const codigo = codigoPagamento(txt), vazio = { codigo, itens: [], ignorados: [] };
  if (codigo || !txt.trim()) return vazio;
  const linhas = txt.split('\n').map(l => l.replace(/[ \t]+/g, ' ').trim()).filter(Boolean);
  const nValores = linhas.reduce((a, l) => a + relevantes(l).length, 0), trechos = [];
  if (nValores <= 1 || COMPROVANTE.test(plain(txt))) trechos.push({ linhas, data: '' });
  else {
    let buf = [], data = '';
    for (const l of linhas) {
      const vs = valores(l), rel = vs.filter(x => x.papel === 'valor');
      if (!rel.length && soData(l)) { data = acharData(l, hoje) || data; if (!buf.length) continue; }
      if (!rel.length && vs.some(x => x.papel === 'saldo') && !vs.some(x => x.papel === 'parcela')) continue; // linha só de saldo
      buf.push(l);
      if (rel.length) { trechos.push({ linhas: buf, data }); buf = []; }
    }
    if (buf.length && trechos.length) { const ult = trechos.at(-1); if (!/[.!]$/.test(ult.linhas.at(-1)) && buf.length <= 2 && !buf.some(soData)) ult.linhas.push(...buf); }
  }
  const out = { codigo, itens: [], ignorados: [] };
  for (const tr of trechos.slice(0, MAX_ITENS)) { const r = lerTrecho(tr.linhas, tr.data, hoje); if (r.ignorado) out.ignorados.push({ motivo: r.motivo, origem: r.origem }); else out.itens.push(r); }
  return out;
}

/** Conta sugerida: uma conta já cadastrada com o mesmo final ou o mesmo banco; senão, o banco (ou "Manual"). */
export function sugerirConta(contas, item) {
  const nomes = (contas || []).map(a => typeof a === 'string' ? a : a.name).filter(Boolean), pb = plain(item.banco).split(' ')[0];
  const porFinal = item.final && nomes.find(n => n.includes(item.final)), porBanco = pb && nomes.find(n => plain(n).includes(pb) && (!item.cartao || /cart/i.test(n)));
  if (porFinal || porBanco) return porFinal || porBanco;
  if (!item.banco) return 'Manual';
  return item.cartao && item.final ? `Cartão ${item.banco} final ${item.final}` : item.cartao ? `Cartão ${item.banco}` : item.banco;
}
/** Lançamentos já gravados com a mesma data e o mesmo valor, em qualquer conta (para avisar, sem desmarcar). */
export const parecidos = (tx, item) => (tx || []).filter(t => t.date === item.date && t.amount === item.amount);
