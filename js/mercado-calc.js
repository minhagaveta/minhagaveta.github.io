// Mercado: lista de compras, cupom fiscal (NFC-e), histórico de preços, reposição e vales (refeição e alimentação).
// Puro (sem DOM), testável no Node. Valores em CENTAVOS inteiros; quantidades com até 3 casas; datas 'AAAA-MM-DD'.
export const MAX_LISTA = 300, MAX_COMPRAS = 400, MAX_ITENS = 250, MAX_VALES = 10, MAX_USOS = 600;

/** Seções do mercado, na ordem em que costumam aparecer nos corredores. */
export const SECOES = [
  ['hortifruti', 'Hortifrúti', /\b(banana|maca|laranja|limao|tomate|cebola|alho|batata|cenoura|alface|couve|repolho|abobor|abobrinha|pepino|pimentao|mamao|melancia|melao|uva|morango|abacaxi|manga|pera|kiwi|beterraba|brocolis|chuchu|mandioca|aipim|inhame|cheiro verde|salsa|coentro|hortel|rucula|agriao|ovos?|legume|verdura|fruta|hort)\w*/],
  ['carnes', 'Carnes e peixes', /\b(carne|bov|frango|file|peito|coxa|sobrecoxa|asa|patinho|alcatra|acem|musculo|picanha|costela|maminha|fraldinha|cupim|linguica|salsicha|bacon|lombo|pernil|suin|bisteca|peixe|tilapia|salmao|sardinha|atum|camarao|merluza|moida|hamburguer|almondega|figado|cox[aã]o)\w*/],
  ['frios', 'Frios e laticínios', /\b(leite|queijo|mussarela|muzzarela|prato|presunto|mortadela|salame|peito de peru|requeijao|iogurte|manteiga|margarina|creme de leite|nata|ricota|cottage|coalhada|danone|petit|bebida lactea|doce de leite)\w*/],
  ['padaria', 'Padaria', /\b(pao|paes|bisnag|torrada|bolo|rosca|broa|croissant|sonho|baguete|pao de queijo|biscoito de polvilho)\w*/],
  ['bebidas', 'Bebidas', /\b(refri|refrigerante|coca|guarana|pepsi|fanta|sprite|suco|agua mineral|agua s\/gas|agua c\/gas|cerveja|chopp|vinho|vodka|cachaca|whisky|energetico|cha pronto|isotonico|nectar|h2oh|skol|brahma|heineken|itaipava|amstel)\w*/],
  ['limpeza', 'Limpeza', /\b(detergente|sabao|amaciante|desinfetante|agua sanitaria|alvejante|limpador|multiuso|esponja|bucha|vassoura|rodo|pano|saco de lixo|saco lixo|lustra|cera|veja|omo|ype|qboa|lysoform|pinho|desengordurante|tira manchas|papel toalha|guardanapo|aluminio|filme pvc)\w*/],
  ['higiene', 'Higiene e beleza', /\b(sabonete|shampoo|xampu|condicionador|creme dental|pasta de dente|escova dental|fio dental|desodorante|papel higienico|absorvente|fralda|lenco umedecido|algodao|cotonete|haste|barbeador|aparelho de barbear|protetor solar|hidratante|enxaguante|colgate|antisseptico)\w*/],
  ['pet', 'Pet', /\b(racao|petisco|areia sanitaria|whiskas|pedigree|golden|premier pet|sache gato|sache cao)\w*/],
  ['mercearia', 'Mercearia', /\b(arroz|feijao|acucar|sal|cafe|oleo|azeite|farinha|fuba|macarrao|massa|molho|extrato|milho|ervilha|aveia|granola|cereal|achocolatado|nescau|toddy|biscoito|bolacha|chocolate|bala|amendoim|tempero|caldo|maionese|ketchup|mostarda|vinagre|fermento|gelatina|leite condensado|enlatado|sardinha em lata|atum em lata|pipoca|sazon|knorr|miojo|lasanha|pizza|congelado|sorvete)\w*/],
];
export const NOME_SECAO = { ...Object.fromEntries(SECOES.map(([k, n]) => [k, n])), outros: 'Outros' };
export const EMISSORAS = ['Alelo', 'Pluxee (Sodexo)', 'VR', 'Ticket', 'Caju', 'Flash', 'iFood Benefícios', 'Swile', 'Ben', 'Outra'];
export const TIPOS_VALE = { va: 'Vale-alimentação', vr: 'Vale-refeição', flex: 'Benefício flexível' };
export const FORMAS = { vale: 'Vale', debito: 'Cartão de débito', credito: 'Cartão de crédito', pix: 'Pix', dinheiro: 'Dinheiro', outro: 'Outra forma' };
export const UNIDADES = ['un', 'kg', 'g', 'l', 'ml', 'pct', 'cx', 'dz', 'fd'];
const ESPECIAIS = ['_receita', '_transf', '_invest'];

/* ---------- Validação ---------- */
const S = (v, n = 80) => typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '';
const D = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + 'T12:00:00Z')) ? v : '';
const HR = v => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : '';
const V = v => Number.isSafeInteger(v) && v >= 0 && v < 1e11 ? v : 0;
const L = v => Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : [];
const O = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const Q = v => typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 1e5 ? Math.round(v * 1000) / 1000 : 0;
const idOk = v => S(v, 60) || crypto.randomUUID();
const secaoOk = v => NOME_SECAO[v] ? v : 'outros';
const unOk = v => { const u = S(v, 6).toLowerCase(); return UNIDADES.includes(u) ? u : 'un'; };

function normItem(x) {
  const total = V(x.total), qtd = Q(x.qtd) || 1;
  return { desc: S(x.desc, 120), ...(S(x.cod, 20) && { cod: S(x.cod, 20) }), qtd, un: S(x.un, 6).toUpperCase() || 'UN', unit: V(x.unit) || Math.round(total / qtd), total, secao: secaoOk(x.secao) };
}
function normCompra(x, txOk) {
  const itens = L(x.itens).map(normItem).filter(i => i.desc && i.total > 0).slice(0, MAX_ITENS);
  const soma = itens.reduce((a, i) => a + i.total, 0), total = V(x.total) || soma;
  return {
    id: idOk(x.id), data: D(x.data), ...(HR(x.hora) && { hora: x.hora }), loja: S(x.loja, 80) || 'Mercado', cnpj: /^\d{14}$/.test(x.cnpj) ? x.cnpj : '',
    chave: /^\d{44}$/.test(x.chave) ? x.chave : '', itens, desconto: V(x.desconto), total,
    pag: L(x.pag).map(p => ({ forma: FORMAS[p.forma] ? p.forma : 'outro', valor: V(p.valor), ...(S(p.vale, 60) && { vale: S(p.vale, 60) }) })).filter(p => p.valor > 0).slice(0, 6),
    tx: [...new Set((Array.isArray(x.tx) ? x.tx : []).filter(txOk))].slice(0, 6),
  };
}
function normVale(x) {
  return {
    id: idOk(x.id), nome: S(x.nome, 40) || 'Vale', tipo: TIPOS_VALE[x.tipo] ? x.tipo : 'va', emissora: EMISSORAS.includes(x.emissora) ? x.emissora : 'Outra',
    credito: V(x.credito), dia: Number.isInteger(x.dia) && x.dia >= 1 && x.dia <= 31 ? x.dia : 1, saldo: V(x.saldo), saldoData: D(x.saldoData),
    usos: L(x.usos).map(u => ({ id: idOk(u.id), data: D(u.data), valor: V(u.valor), desc: S(u.desc, 80), ...(S(u.compra, 60) && { compra: S(u.compra, 60) }), ...(u.depois === true && { depois: true }) })).filter(u => u.data && u.valor > 0).slice(-MAX_USOS),
  };
}
/** Chave `mercado`: { lista, compras, vales, orcamento }. Os vínculos com lançamentos guardam só o id. */
export function normaliza(o) {
  const src = O(o), M = O(src.mercado), txs = Array.isArray(src.tx) ? new Set(src.tx.map(t => t?.id).filter(Boolean)) : null;
  const txOk = id => typeof id === 'string' && id.length > 0 && id.length <= 60 && (!txs || txs.has(id));
  const vc = new Set(), vv = new Set();
  return { mercado: {
    lista: L(M.lista).map(i => ({ id: idOk(i.id), nome: S(i.nome, 60), qtd: Q(i.qtd) || 1, un: unOk(i.un), secao: secaoOk(i.secao), ...(i.feito === true && { feito: true }) })).filter(i => i.nome).slice(0, MAX_LISTA),
    compras: L(M.compras).map(c => normCompra(c, txOk)).filter(c => c.data && c.total > 0 && !vc.has(c.id) && vc.add(c.id)).sort((a, b) => b.data.localeCompare(a.data)).slice(0, MAX_COMPRAS),
    vales: L(M.vales).map(normVale).filter(v => !vv.has(v.id) && vv.add(v.id)).slice(0, MAX_VALES),
    orcamento: V(M.orcamento),
  } };
}

/* ---------- Textos e números ---------- */
export const plain = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
export const hojeLocal = (d = new Date()) => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
/** "25,90", "1.234,56", "25.9" → centavos; null se não der para ler. */
export function centavos(txt) {
  let s = String(txt ?? '').replace(/R\$|\s|\u00a0/gi, '');
  if (!s || !/^\d[\d.,]*$/.test(s)) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/\.\d{3}$/.test(s) && s.split('.').length > 1 && !/\.\d{1,2}$/.test(s)) s = s.replace(/\./g, '');
  const n = Number(s); return Number.isFinite(n) ? Math.round(n * 100) : null;
}
/** "1,000", "0.456", "2" → número com até 3 casas; null se não der. */
export function quantidade(txt) {
  const s = String(txt ?? '').trim().replace(/\s/g, '');
  if (!/^\d+([.,]\d+)?$/.test(s)) return null;
  const n = Number(s.replace(',', '.')); return n > 0 && n < 1e5 ? Math.round(n * 1000) / 1000 : null;
}
export function secaoDe(desc) {
  const d = plain(desc).replace(/[^a-z0-9/ ]/g, ' ');
  for (const [k, , rx] of SECOES) if (rx.test(d)) return k;
  return 'outros';
}

/* ---------- QR code da NFC-e ---------- */
const UFS = { 11: 'RO', 12: 'AC', 13: 'AM', 14: 'RR', 15: 'PA', 16: 'AP', 17: 'TO', 21: 'MA', 22: 'PI', 23: 'CE', 24: 'RN', 25: 'PB', 26: 'PE', 27: 'AL', 28: 'SE', 29: 'BA', 31: 'MG', 32: 'ES', 33: 'RJ', 35: 'SP', 41: 'PR', 42: 'SC', 43: 'RS', 50: 'MS', 51: 'MT', 52: 'GO', 53: 'DF' };
/** Sites de consulta da NFC-e: só endereços https das Secretarias da Fazenda (gov.br). Fora disso o app não abre nem pede a nota. */
export function siteDaFazenda(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && !u.username && !u.password && !u.port && /\.gov\.br$/.test(u.hostname) && /(^|\.)(fazenda|sefaz|sef|set|sefa|sefin|sefaz-?\w*|economia|fazenda\w*|nfce|nfe|dfe|receita|sefanet)\./.test(u.hostname + '.');
  } catch { return false; }
}
/**
 * Lê o conteúdo do QR code do cupom: o endereço de consulta da Fazenda com a chave de acesso (44 dígitos).
 * Da chave saem o estado, o CNPJ da loja, o mês e o ano. Na versão antiga do QR (e em contingência) vêm também o valor total.
 */
export function lerQR(conteudo) {
  const s = String(conteudo ?? '').trim();
  if (!siteDaFazenda(s)) return null;
  const u = new URL(s), p = u.searchParams.get('p') || u.searchParams.get('chNFe') || s;
  const m = /(?<!\d)(\d{44})(?!\d)/.exec(p.replace(/\s/g, '')) || /(?<!\d)(\d{44})(?!\d)/.exec(s);
  if (!m) return null;
  const chave = m[1], partes = (u.searchParams.get('p') || '').split('|');
  if (chave.slice(20, 22) !== '65' && chave.slice(20, 22) !== '55') return null;
  const vNF = u.searchParams.get('vNF') || (partes.length >= 8 && partes[1] === '2' && partes[4]) || '';
  return { url: s, chave, uf: UFS[+chave.slice(0, 2)] || '', cnpj: chave.slice(6, 20), ano: 2000 + +chave.slice(2, 4), mes: +chave.slice(4, 6), numero: +chave.slice(25, 34),
    ...(centavos(vNF) && { valor: centavos(vNF) }) };
}
export const chaveFormatada = c => c.replace(/(\d{4})(?=\d)/g, '$1 ');

/* ---------- Texto da nota (página da Fazenda copiada, ou HTML que a função buscou) ---------- */
/** HTML da página de consulta → texto com uma linha por bloco. */
export function textoDoHtml(html) {
  return String(html ?? '').slice(0, 2_000_000)
    .replace(/<(script|style|noscript|head)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/(tr|p|div|li|h\d|table|tbody|thead|section|header|footer)>|<br\s*\/?>/gi, '\n')
    .replace(/<\/(td|th|span|label|strong|b)>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ').replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&quot;/gi, '"').replace(/&#(\d{1,6});/g, (_, n) => String.fromCodePoint(Math.min(+n, 0x10ffff)))
    .replace(/[ \t\r\f\v]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{2,}/g, '\n').trim();
}
const NUM = '(\\d{1,3}(?:\\.\\d{3})*(?:,\\d{1,4})|\\d+(?:[.,]\\d{1,4})?)';
const UNS = '(UN|UND|UNID|KG|G|L|LT|ML|PC|PCT|CX|DZ|FD|M|BD|SC|GF|FR|TB|BJ|PT|PO|BAN|BDJ|ROL|VD|SAC)';
const RX_A = new RegExp(`\\(\\s*C[óo]d(?:igo)?\\.?\\s*:?\\s*([^)]*?)\\s*\\)\\s*Qtde\\.?(?:\\s*total de [íi]tens)?\\s*:?\\s*${NUM}\\s*(?:UN\\s*:\\s*([A-Za-z]{1,6})\\.?)?\\s*(?:Vl\\.?\\s*Unit\\.?\\s*:?\\s*(?:R\\$\\s*)?${NUM})?\\s*(?:(?:Vl\\.?\\s*Total|Valor\\s*total(?:\\s*R\\$)?)\\s*:?\\s*)?(?:R\\$\\s*)?${NUM}`, 'i');
const RX_B = new RegExp(`^(?:\\d{1,3}\\s+)?(?:(\\d{6,14})\\s+)?(.+?)\\s+${NUM}\\s*${UNS}\\.?\\s*(?:[xX]\\s*)?(?:R\\$\\s*)?${NUM}\\s+(?:R\\$\\s*)?(\\d{1,3}(?:\\.\\d{3})*,\\d{2}|\\d+\\.\\d{2})$`, 'i');
const CABECALHO = /cnpj|inscri|endere|documento auxiliar|nota fiscal|consulta|^rua |^av\.? |^avenida|telefone|chave de acesso|protocolo/i;

/** Itens da nota. Entende o leiaute da consulta pelo QR (o mesmo em quase todos os estados) e o do cupom impresso. */
export function itensDaNota(texto) {
  const linhas = String(texto ?? '').split(/\r?\n/).map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean), out = [];
  // Leiaute da consulta: "DESCRIÇÃO (Código: 123) Qtde.: 1 UN: UN Vl. Unit.: 25,9 Vl. Total 25,90", às vezes espalhado em várias linhas.
  for (let i = 0; i < linhas.length; i++) {
    if (!/\(\s*C[óo]d/i.test(linhas[i])) continue;
    const janela = linhas.slice(i, i + 7).join(' '), m = RX_A.exec(janela);
    if (!m) continue;
    let desc = linhas[i].split(/\(\s*C[óo]d/i)[0].trim();
    if (!desc && i > 0 && !CABECALHO.test(linhas[i - 1])) desc = linhas[i - 1];
    desc = desc.replace(/^\d{1,3}\s+(?=\D)/, '').trim();
    const qtd = quantidade(m[2].replace(/\.(?=\d{3}(\D|$))/g, '')) || quantidade(m[2]) || 1, total = centavos(m[5]), unit = m[4] ? centavos(m[4]) : null;
    if (desc && total) out.push({ desc, ...(m[1] && /\d/.test(m[1]) && { cod: m[1].replace(/\s/g, '').slice(0, 20) }), qtd, un: (m[3] || 'UN').toUpperCase(), unit: unit || Math.round(total / qtd), total, secao: secaoDe(desc) });
  }
  if (out.length) return out;
  // Cupom impresso ou tabela: "001 7891234567890 ARROZ TIPO 1 5KG 1 UN X 25,90 25,90".
  for (const l of linhas) {
    const m = RX_B.exec(l); if (!m || CABECALHO.test(l)) continue;
    const desc = m[2].replace(/^\d{1,3}\s+/, '').trim(), qtd = quantidade(m[3]) || 1, unit = centavos(m[5]), total = centavos(m[6]);
    if (!desc || !total || /total|subtotal|troco|desconto|valor a pagar/i.test(desc)) continue;
    out.push({ desc, ...(m[1] && { cod: m[1] }), qtd, un: m[4].toUpperCase(), unit: unit || Math.round(total / qtd), total, secao: secaoDe(desc) });
  }
  return out;
}
const PAG = [['vale', /vale[- ]?(alimenta|refei)|vale\b|ticket|alelo|sodexo|pluxee|\bvr\b|caju|flash|swile/i], ['credito', /cr[ée]dito/i], ['debito', /d[ée]bito/i], ['pix', /\bpix\b/i], ['dinheiro', /dinheiro|esp[ée]cie/i]];
/** Cabeçalho e rodapé: loja, CNPJ, data e hora, total, desconto, formas de pagamento e chave. */
export function dadosDaNota(texto) {
  const t = String(texto ?? ''), linhas = t.split(/\r?\n/).map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean), plano = linhas.join(' ');
  const cnpjM = /CNPJ\s*:?\s*(\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2})/i.exec(plano), cnpj = cnpjM ? cnpjM[1].replace(/\D/g, '') : '';
  let loja = '';
  const iC = linhas.findIndex(l => /CNPJ/i.test(l));
  if (iC > 0) loja = linhas.slice(Math.max(0, iC - 2), iC).filter(l => !/consulta|nota fiscal|documento auxiliar|nfc-?e|^\s*$/i.test(l)).pop() || '';
  else if (iC === 0) loja = linhas[0].split(/CNPJ/i)[0];
  loja = loja.replace(/\s*CNPJ.*$/i, '').trim().slice(0, 80);
  const dt = /(?:Emiss[ãa]o|Data de emiss[ãa]o|Data)\s*:?\s*(\d{2})\/(\d{2})\/(\d{4})(?:\s*(?:-|às)?\s*(\d{2}):(\d{2}))?/i.exec(plano) || /(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})/.exec(plano);
  const data = dt ? D(`${dt[3]}-${dt[2]}-${dt[1]}`) : '', hora = dt && dt[4] ? HR(`${dt[4]}:${dt[5]}`) : '';
  const tot = /Valor\s*a\s*pagar\s*(?:R\$)?\s*:?\s*(?:R\$)?\s*([\d.,]+)/i.exec(plano) || /Valor\s*total\s*(?:R\$)?\s*:?\s*(?:R\$)?\s*([\d.,]+)/i.exec(plano) || /\bTOTAL\s*(?:R\$)?\s*:?\s*([\d.,]+)/i.exec(plano);
  const des = /Descontos?\s*(?:R\$)?\s*:?\s*(?:R\$)?\s*([\d.,]+)/i.exec(plano);
  const chM = /(?<!\d)((?:\d{4}\s?){10}\d{4})(?!\d)/.exec(plano), chave = chM ? chM[1].replace(/\s/g, '') : '';
  // Formas de pagamento: linhas depois de "Forma de pagamento" até "Troco" ou fim, com um valor no fim.
  const pag = [], iP = linhas.findIndex(l => /forma(s)? de pagamento/i.test(l));
  if (iP >= 0) for (const l of linhas.slice(iP + 1, iP + 10)) {
    if (/troco|informa[çc][ãa]o|tributos|consumidor|chave|protocolo/i.test(l)) break;
    const v = /([\d.]*\d,\d{2})\s*$/.exec(l); if (!v) continue;
    const nome = l.slice(0, v.index).trim(), forma = PAG.find(([, rx]) => rx.test(nome))?.[0] || 'outro';
    if (/valor pago/i.test(nome) && !pag.length) continue;
    pag.push({ forma, valor: centavos(v[1]), nome: nome.slice(0, 40) });
  }
  return { loja, cnpj, data, hora, total: tot ? centavos(tot[1]) || 0 : 0, desconto: des ? centavos(des[1]) || 0 : 0, chave: /^\d{44}$/.test(chave) ? chave : '', pag: pag.filter(p => p.valor > 0) };
}
/** Nota inteira a partir do texto. Devolve null se não achou nenhum item. */
export function lerNota(texto, qr = null) {
  const bruto = /<\w+[\s>]/.test(String(texto ?? '')) ? textoDoHtml(texto) : String(texto ?? '');
  const itens = itensDaNota(bruto); if (!itens.length) return null;
  const d = dadosDaNota(bruto), soma = itens.reduce((a, i) => a + i.total, 0);
  const total = d.total && d.total <= soma ? d.total : soma - Math.min(d.desconto, soma);
  return { ...d, cnpj: d.cnpj || qr?.cnpj || '', chave: d.chave || qr?.chave || '', itens, soma, total, desconto: Math.max(0, soma - total) };
}
/** Parece texto de cupom fiscal (para o compartilhar do celular mandar ao Mercado, e não ao colar do banco)? */
export const pareceNota = t => /\(\s*C[óo]digo\s*:/i.test(t) && /Qtde/i.test(t) || /NFC-?e|Documento Auxiliar da Nota Fiscal/i.test(t) && itensDaNota(t).length > 0;

/* ---------- Histórico de preços ---------- */
/** Chave do produto: o código de barras quando a nota traz (EAN de 8 a 14 dígitos), senão a descrição sem acento. */
export const chaveProduto = i => i.cod && /^\d{8,14}$/.test(i.cod) && !/^0+$/.test(i.cod) ? 'ean:' + i.cod : 'd:' + plain(i.desc).replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ');
/** Preço por unidade de cada produto em cada compra, do mais recente para o mais antigo: [{ chave, desc, data, loja, unit, qtd, un }]. */
export function precos(compras) {
  const out = [];
  for (const c of compras || []) for (const i of c.itens) out.push({ chave: chaveProduto(i), desc: i.desc, data: c.data, loja: c.loja, unit: i.unit, qtd: i.qtd, un: i.un, secao: i.secao });
  return out.sort((a, b) => b.data.localeCompare(a.data));
}
const tokens = s => plain(s).replace(/[^a-z0-9 ]/g, ' ').split(' ').filter(w => w.length >= 3 && !/^\d+$/.test(w));
/** Itens já comprados que combinam com o que a pessoa digitou ("arroz" acha "ARROZ TIO JOAO 5KG"). Todas as palavras precisam aparecer. */
export function buscar(compras, termo) {
  const ws = tokens(termo); if (!ws.length) return [];
  return precos(compras).filter(p => { const d = plain(p.desc); return ws.every(w => d.includes(w) || d.includes(w.slice(0, -1))); });
}
/** Resumo de um produto: último preço, menor e maior, variação desde a primeira compra e a loja mais barata (último preço visto em cada loja). */
export function resumoProduto(lista) {
  if (!lista?.length) return null;
  const ult = lista[0], prim = lista.at(-1), units = lista.map(p => p.unit), porLoja = {};
  for (const p of lista) if (!porLoja[p.loja]) porLoja[p.loja] = p;
  const lojas = Object.values(porLoja).sort((a, b) => a.unit - b.unit);
  return { desc: ult.desc, ultimo: ult.unit, data: ult.data, loja: ult.loja, un: ult.un, menor: Math.min(...units), maior: Math.max(...units), vezes: lista.length,
    variacao: prim !== ult && prim.unit > 0 ? (ult.unit - prim.unit) / prim.unit * 100 : null, desde: prim.data, lojas: lojas.length > 1 ? lojas.map(p => ({ loja: p.loja, unit: p.unit, data: p.data })) : [] };
}
/** Produtos que mais subiram (comprados pelo menos duas vezes, a última nos últimos 120 dias). */
export function maisSubiram(compras, hoje = hojeLocal(), n = 5) {
  const por = new Map();
  for (const p of precos(compras)) { if (!por.has(p.chave)) por.set(p.chave, []); por.get(p.chave).push(p); }
  const lim = new Date(Date.parse(hoje + 'T12:00:00Z') - 120 * 864e5).toISOString().slice(0, 10);
  return [...por.values()].filter(l => l.length >= 2 && l[0].data >= lim).map(resumoProduto).filter(r => r.variacao != null && r.variacao > 0.5).sort((a, b) => b.variacao - a.variacao).slice(0, n);
}

/* ---------- Lista de compras ---------- */
/** Custo estimado da lista pelo último preço pago de cada item (busca pelo nome). Itens marcados como pegos também contam. */
export function estimarLista(lista, compras) {
  let total = 0; const semPreco = [], itens = [];
  for (const i of lista || []) {
    const achados = buscar(compras, i.nome), p = achados[0];
    if (!p) { semPreco.push(i); itens.push({ ...i, preco: 0 }); continue; }
    // Se a lista está em kg e o preço da nota também, multiplica; se não, conta a quantidade de embalagens.
    const preco = Math.round(p.unit * (i.qtd || 1)); total += preco; itens.push({ ...i, preco, ref: p });
  }
  return { total, semPreco, itens };
}
/** Lista agrupada por seção, na ordem dos corredores; dentro da seção, o que falta pegar vem primeiro. */
export function porSecao(lista) {
  const ordem = [...SECOES.map(([k]) => k), 'outros'], g = Object.fromEntries(ordem.map(k => [k, []]));
  for (const i of lista || []) (g[i.secao] || g.outros).push(i);
  return ordem.filter(k => g[k].length).map(k => ({ secao: k, nome: NOME_SECAO[k], itens: g[k].sort((a, b) => (a.feito ? 1 : 0) - (b.feito ? 1 : 0) || a.nome.localeCompare(b.nome, 'pt-BR')) }));
}
/** Item novo da lista a partir do que a pessoa digitou: "2 kg tomate", "leite 6", "arroz". */
export function itemDigitado(txt) {
  let s = String(txt ?? '').replace(/\s+/g, ' ').trim().slice(0, 60), qtd = 1, un = 'un', m;
  if ((m = /^(\d+(?:[.,]\d+)?)\s*(kg|g|l|ml|un|pct|cx|dz|fd)?\s+(?:de\s+)?(.+)$/i.exec(s))) { qtd = quantidade(m[1]) || 1; un = (m[2] || 'un').toLowerCase(); s = m[3]; }
  else if ((m = /^(.+?)\s+(\d+(?:[.,]\d+)?)\s*(kg|g|l|ml|un|pct|cx|dz|fd)?$/i.exec(s))) { s = m[1]; qtd = quantidade(m[2]) || 1; un = (m[3] || 'un').toLowerCase(); }
  s = s.trim(); if (!s) return null;
  return { id: crypto.randomUUID(), nome: s[0].toUpperCase() + s.slice(1), qtd, un: UNIDADES.includes(un) ? un : 'un', secao: secaoDe(s) };
}

/* ---------- Reposição ---------- */
const dn = iso => Date.parse(iso + 'T12:00:00Z') / 864e5;
/** Produtos comprados pelo menos 3 vezes cujo intervalo médio já passou (ou está para passar): sugestões para a próxima lista. */
export function reposicao(compras, lista = [], hoje = hojeLocal(), n = 8) {
  const por = new Map();
  for (const c of [...(compras || [])].sort((a, b) => a.data.localeCompare(b.data))) for (const i of c.itens) {
    const k = chaveProduto(i); if (!por.has(k)) por.set(k, { desc: i.desc, secao: i.secao, datas: [] });
    const r = por.get(k); r.desc = i.desc; if (r.datas.at(-1) !== c.data) r.datas.push(c.data);
  }
  const naLista = (lista || []).filter(i => !i.feito).map(i => tokens(i.nome));
  const out = [];
  for (const r of por.values()) {
    if (r.datas.length < 3) continue;
    const inter = (dn(r.datas.at(-1)) - dn(r.datas[0])) / (r.datas.length - 1), desde = dn(hoje) - dn(r.datas.at(-1));
    if (inter < 3 || desde < inter * 0.85) continue;
    const d = plain(r.desc); if (naLista.some(ws => ws.length && ws.every(w => d.includes(w)))) continue;
    out.push({ desc: r.desc, secao: r.secao, intervalo: Math.round(inter), desde: Math.round(desde), ultima: r.datas.at(-1) });
  }
  return out.sort((a, b) => b.desde / b.intervalo - a.desde / a.intervalo).slice(0, n);
}

/* ---------- Gastos do mês ---------- */
export function mes(compras, ym) {
  const doMes = (compras || []).filter(c => c.data.startsWith(ym)), total = doMes.reduce((a, c) => a + c.total, 0), por = {};
  for (const c of doMes) {
    const soma = c.itens.reduce((a, i) => a + i.total, 0) || 1;
    for (const i of c.itens) por[i.secao] = (por[i.secao] || 0) + Math.round(i.total * c.total / soma); // desconto rateado
  }
  return { compras: doMes.length, total, secoes: Object.entries(por).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ secao: k, nome: NOME_SECAO[k] || 'Outros', valor: v })) };
}

/* ---------- Vales ---------- */
const ymDe = iso => iso.slice(0, 7);
const ultimoDia = ym => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate();
const somaMes = (ym, k) => { const t = +ym.slice(0, 4) * 12 + +ym.slice(5, 7) - 1 + k; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`; };
/** Data do crédito no mês (dia 31 vira o último dia de meses curtos). */
export const diaCredito = (v, ym) => `${ym}-${String(Math.min(v.dia, ultimoDia(ym))).padStart(2, '0')}`;
/** Créditos que caíram depois da data do saldo informado e até hoje (inclusive). */
export function creditos(v, hoje = hojeLocal()) {
  if (!v.credito || !v.saldoData) return [];
  const out = [];
  for (let ym = ymDe(v.saldoData), k = 0; ym <= ymDe(hoje) && k < 240; ym = somaMes(ym, 1), k++) { const d = diaCredito(v, ym); if (d > v.saldoData && d <= hoje) out.push(d); }
  return out;
}
/** Próximo crédito a partir de hoje (exclusive). */
export function proximoCredito(v, hoje = hojeLocal()) {
  const este = diaCredito(v, ymDe(hoje)); return este > hoje ? este : diaCredito(v, somaMes(ymDe(hoje), 1));
}
/**
 * Saldo do vale: o último saldo informado, mais os créditos mensais que caíram depois dele, menos os usos registrados depois dele
 * (de datas seguintes, ou do mesmo dia quando lançados depois de informar o saldo).
 * Sem saldo informado, conta desde o primeiro uso, a partir de zero.
 */
export function saldo(v, hoje = hojeLocal()) {
  const base = v.saldoData || '', usos = v.usos.filter(u => (u.data > base || u.data === base && u.depois) && u.data <= hoje), cr = creditos(v, hoje);
  const gasto = usos.reduce((a, u) => a + u.valor, 0), valor = v.saldo + cr.length * v.credito - gasto;
  const prox = proximoCredito(v, hoje), dias = Math.max(1, Math.round(dn(prox) - dn(hoje)));
  const mesAtual = v.usos.filter(u => u.data.startsWith(ymDe(hoje))).reduce((a, u) => a + u.valor, 0);
  return { valor, creditos: cr.length, gasto, prox, dias, porDia: valor > 0 ? Math.floor(valor / dias) : 0, mesAtual, negativo: valor < 0 };
}
/** Registra o uso do vale numa compra (ou à mão). */
export function usar(v, { data, valor, desc = '', compra = '' }) {
  if (!D(data)) throw new Error('Informe a data.');
  if (!(Number.isSafeInteger(valor) && valor > 0)) throw new Error('Informe o valor pago com o vale.');
  if (v.usos.length >= MAX_USOS) v.usos.splice(0, v.usos.length - MAX_USOS + 1);
  // Uso no mesmo dia do saldo informado: registrado depois dele, então desconta (o saldo informado ainda não o incluía).
  const u = { id: crypto.randomUUID(), data, valor, desc: S(desc, 80), ...(compra && { compra }), ...(data === v.saldoData && { depois: true }) }; v.usos.push(u); return u;
}
/** Novo saldo informado hoje: os usos de hoje já registrados passam a estar dentro dele. */
export function informarSaldo(v, valor, hoje = hojeLocal()) {
  v.saldo = V(valor); v.saldoData = hoje; for (const u of v.usos) if (u.data === hoje) delete u.depois;
}
/** Tira os usos ligados a uma compra (quando a compra é excluída). */
export const desfazUsos = (vales, compraId) => { for (const v of vales || []) v.usos = v.usos.filter(u => u.compra !== compraId); };

/* ---------- Compra que vira lançamento ---------- */
/**
 * Lançamentos de uma compra: um para cada forma de pagamento que sai do seu dinheiro (débito, crédito, Pix, dinheiro, outra).
 * A parte paga com vale vira lançamento só se `lancarVale` (para quem lança o crédito do vale como receita); senão fica só no saldo do vale.
 */
export function lancamentos(compra, { cat = 'alimentacao', lancarVale = false, contaVale = v => 'Vale', novoId = () => crypto.randomUUID() } = {}) {
  const pag = compra.pag.length ? compra.pag : [{ forma: 'outro', valor: compra.total }], out = [];
  for (const p of pag) {
    if (p.forma === 'vale' && !lancarVale) continue;
    out.push({ id: novoId(), date: compra.data, ...(compra.hora && { time: compra.hora }), desc: `${compra.loja}${pag.length > 1 ? ` (${p.forma === 'vale' ? 'vale' : FORMAS[p.forma].toLowerCase()})` : ''}`.slice(0, 300),
      amount: -p.valor, cat, account: p.forma === 'vale' ? contaVale(p.vale) : 'Manual', fitid: '', importId: '', review: false, manual: true, src: 'manual' });
  }
  return out;
}
/** Confere a divisão do pagamento: a soma precisa bater com o total da compra. */
export function confereDivisao(total, pag) {
  const soma = pag.reduce((a, p) => a + (p.valor || 0), 0);
  if (soma !== total) throw new Error(`As formas de pagamento somam ${(soma / 100).toFixed(2).replace('.', ',')} e o total é ${(total / 100).toFixed(2).replace('.', ',')}.`);
  return true;
}
/** Lançamento já existente que parece ser esta compra (mesmo dia e mesmo valor), para não lançar duas vezes. */
export const parecidos = (tx, compra) => (tx || []).filter(t => t.date === compra.data && !ESPECIAIS.includes(t.cat) && compra.pag.some(p => -t.amount === p.valor) || (t.date === compra.data && -t.amount === compra.total));
