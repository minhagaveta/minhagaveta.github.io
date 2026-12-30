// Leitura de boleto bancário, boleto de convênio (contas de consumo e tributos) e Pix copia e cola. Puro (sem DOM), testável no Node.
// Regras: Febraban (Layout Padrão de Arrecadação/Recebimento com Código de Barras; Anexo do fator de vencimento) e
// Banco Central (Manual de Padrões para Iniciação do Pix, BR Code). Nada aqui guarda o código: só devolve o que ele diz.

/** Este módulo não guarda nada no estado: a conta criada vai para state.bills, que é da tela Contas a vencer. */
export function normaliza() { return {}; }

export const soDigitos = s => String(s ?? '').replace(/\D/g, '');

/* ---------- Dígitos verificadores ---------- */
/** Módulo 10 (pesos 2,1,2,1… da direita para a esquerda; produtos acima de 9 somam os algarismos). Igual no boleto bancário e no de convênio. */
export function mod10(num) {
  let soma = 0, peso = 2;
  for (let i = num.length - 1; i >= 0; i--) { const p = +num[i] * peso; soma += p > 9 ? p - 9 : p; peso = peso === 2 ? 1 : 2; }
  return (10 - soma % 10) % 10;
}
const soma11 = num => { let soma = 0, peso = 2; for (let i = num.length - 1; i >= 0; i--) { soma += +num[i] * peso; peso = peso === 9 ? 2 : peso + 1; } return soma; };
/** Módulo 11 do código de barras do boleto bancário: 11 − resto; se der 0, 10 ou 11, o dígito é 1 (nunca 0). */
export function mod11Banco(num) { const r = 11 - soma11(num) % 11; return r === 0 || r === 10 || r === 11 ? 1 : r; }
/** Módulo 11 do boleto de convênio: resto 0 ou 1 vira 0; resto 10 vira 1; nos outros, 11 − resto. */
export function mod11Arrec(num) { const r = soma11(num) % 11; return r === 0 || r === 1 ? 0 : r === 10 ? 1 : 11 - r; }

/* ---------- Fator de vencimento ---------- */
// O fator conta dias desde 07/10/1997. Chegou a 9999 em 21/02/2025 e voltou a 1000 em 22/02/2025 (Febraban),
// o que equivale a uma nova data-base em 29/05/2022. O mesmo fator vale nas duas bases: fica a data mais perto de hoje.
const DIA = 864e5, BASE_ANTIGA = Date.UTC(1997, 9, 7), BASE_NOVA = Date.UTC(2022, 4, 29);
const iso = ms => new Date(ms).toISOString().slice(0, 10);
const msDe = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
export const dataValida = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && iso(msDe(d)) === d;
/** As duas datas possíveis de um fator (1000 a 9999). */
export function datasDoFator(fator) {
  if (!(Number.isInteger(fator) && fator >= 1000 && fator <= 9999)) return null;
  return { antiga: iso(BASE_ANTIGA + fator * DIA), nova: iso(BASE_NOVA + fator * DIA) };
}
/** Data do vencimento pelo fator, escolhendo a base cuja data fica mais perto de `hoje` ('AAAA-MM-DD'). Fator 0 = sem vencimento (''). */
export function dataDoFator(fator, hoje) {
  const d = datasDoFator(fator); if (!d) return '';
  const h = msDe(hoje); return Math.abs(msDe(d.nova) - h) <= Math.abs(msDe(d.antiga) - h) ? d.nova : d.antiga;
}
/** O fator de uma data (para montar exemplos e conferir): usa a base antiga até 21/02/2025 e a nova depois. */
export function fatorDaData(d) {
  const ms = msDe(d), f = Math.round((ms - (ms <= Date.UTC(2025, 1, 21) ? BASE_ANTIGA : BASE_NOVA)) / DIA);
  return f >= 1000 && f <= 9999 ? f : null;
}

/* ---------- Bancos e segmentos ---------- */
export const BANCOS = {
  '001': 'Banco do Brasil', '003': 'Banco da Amazônia', '004': 'Banco do Nordeste', '021': 'Banestes', '033': 'Santander', '037': 'Banpará', '041': 'Banrisul', '047': 'Banese',
  '070': 'BRB', '077': 'Banco Inter', '084': 'Uniprime', '085': 'Ailos', '097': 'Credisis', '102': 'XP', '104': 'Caixa Econômica Federal', '136': 'Unicred', '197': 'Stone',
  '208': 'BTG Pactual', '212': 'Banco Original', '237': 'Bradesco', '260': 'Nu Pagamentos (Nubank)', '290': 'PagBank (PagSeguro)', '318': 'Banco BMG', '323': 'Mercado Pago',
  '336': 'C6 Bank', '341': 'Itaú Unibanco', '380': 'PicPay', '389': 'Banco Mercantil', '403': 'Cora', '422': 'Banco Safra', '623': 'Banco Pan', '633': 'Banco Rendimento',
  '637': 'Banco Sofisa', '655': 'Banco Votorantim (BV)', '707': 'Banco Daycoval', '745': 'Citibank', '748': 'Sicredi', '756': 'Sicoob',
};
export const nomeBanco = c => BANCOS[c] ? `${BANCOS[c]} (${c})` : `Banco de código ${c}`;
export const SEGMENTOS = {
  1: ['Prefeitura', 'Prefeitura (IPTU, ISS ou taxas)'], 2: ['Saneamento', 'Conta de água e esgoto'], 3: ['Energia elétrica e gás', 'Conta de luz ou gás'],
  4: ['Telecomunicações', 'Conta de telefone ou internet'], 5: ['Órgão do governo', 'Tributo ou taxa do governo'], 6: ['Carnê ou empresa', 'Carnê ou conta de empresa'],
  7: ['Multa de trânsito', 'Multa de trânsito'], 9: ['Uso do banco', 'Conta do banco'],
};

/* ---------- Boleto bancário (código de barras 44, linha digitável 47) ---------- */
// Barras: banco(3) moeda(1) DV(1) fator(4) valor(10) campo livre(25).
// Linha: [banco moeda livre1-5 DV10] [livre6-15 DV10] [livre16-25 DV10] [DV geral] [fator valor].
export function barrasDaLinha(l) { return l.slice(0, 4) + l[32] + l.slice(33, 47) + l.slice(4, 9) + l.slice(10, 20) + l.slice(21, 31); }
export function linhaDasBarras(b) {
  const c1 = b.slice(0, 4) + b.slice(19, 24), c2 = b.slice(24, 34), c3 = b.slice(34, 44);
  return c1 + mod10(c1) + c2 + mod10(c2) + c3 + mod10(c3) + b[4] + b.slice(5, 19);
}
/** DV geral (posição 5) de um código de barras bancário. */
export const dvBarras = b => mod11Banco(b.slice(0, 4) + b.slice(5));

function lerBanco(dig, hoje) {
  let b = dig, origem = 'barras';
  if (dig.length === 47) {
    origem = 'linha';
    const campos = [[0, 9], [10, 20], [21, 31]];
    for (const [k, [i, f]] of campos.entries()) if (mod10(dig.slice(i, f)) !== +dig[f]) throw new Error(`O ${k + 1}º bloco da linha digitável não confere. Algum número foi digitado errado: confira com o boleto.`);
    b = barrasDaLinha(dig);
  }
  if (b[3] !== '9') throw new Error('Este código não é de um boleto em reais. Confira se digitou o número certo.');
  if (dvBarras(b) !== +b[4]) throw new Error(origem === 'linha' ? 'O dígito verificador geral (o número sozinho, antes dos últimos 14) não confere. Algum número foi digitado errado.' : 'O código de barras não confere. Tente ler de novo ou digite a linha digitável.');
  const banco = b.slice(0, 3), fator = +b.slice(5, 9), valor = +b.slice(9, 19), datas = datasDoFator(fator);
  return { tipo: 'banco', origem, banco, nomeBanco: nomeBanco(banco), valor, valorAberto: valor === 0, fator, semVencimento: fator === 0,
    vencimento: dataDoFator(fator, hoje), datas, sugestao: `Boleto ${BANCOS[banco] || 'bancário'}`.slice(0, 60) };
}

/* ---------- Boleto de convênio / arrecadação (começa com 8: barras 44, linha 48) ---------- */
// Barras: 8, segmento, identificador do valor (6/7 = módulo 10; 8/9 = módulo 11), DV geral, valor(11), empresa(4) ou raiz do CNPJ(8 no segmento 6), campo livre.
function lerConvenio(dig, hoje) {
  const id = +dig[2]; if (![6, 7, 8, 9].includes(id)) throw new Error('O terceiro número do código não é um tipo conhecido. Confira se digitou certo.');
  const dv = id <= 7 ? mod10 : mod11Arrec;
  let b = dig, origem = 'barras';
  if (dig.length === 48) {
    origem = 'linha';
    for (let k = 0; k < 4; k++) { const bl = dig.slice(k * 12, k * 12 + 11); if (dv(bl) !== +dig[k * 12 + 11]) throw new Error(`O ${k + 1}º bloco da linha digitável não confere. Algum número foi digitado errado: confira com a conta.`); }
    b = [0, 1, 2, 3].map(k => dig.slice(k * 12, k * 12 + 11)).join('');
  }
  if (dv(b.slice(0, 3) + b.slice(4)) !== +b[3]) throw new Error(origem === 'linha' ? 'O dígito verificador geral (o 4º número) não confere. Algum número foi digitado errado.' : 'O código de barras não confere. Tente ler de novo ou digite os números.');
  const seg = +b[1], [segmento, sugestao] = SEGMENTOS[seg] || ['Outro', 'Conta a pagar'], efetivo = id === 6 || id === 8, valor = efetivo ? +b.slice(4, 15) : 0;
  const livre = seg === 6 ? 23 : 19, cand = b.slice(livre, livre + 8), dCand = `${cand.slice(0, 4)}-${cand.slice(4, 6)}-${cand.slice(6, 8)}`;
  // O vencimento quase nunca vem no código. Quando os 8 primeiros números do campo livre formam uma data próxima, é só uma pista.
  const provavel = dataValida(dCand) && Math.abs(msDe(dCand) - msDe(hoje)) <= 400 * DIA ? dCand : '';
  return { tipo: 'convenio', origem, segmento, codSegmento: seg, valor, valorAberto: valor === 0, valorReferencia: !efetivo,
    empresa: seg === 6 ? '' : b.slice(15, 19), cnpjRaiz: seg === 6 ? b.slice(15, 23) : '', vencimento: '', vencimentoProvavel: provavel, sugestao };
}

/* ---------- Pix copia e cola (BR Code, EMV) ---------- */
/** CRC16-CCITT-FALSE (polinômio 0x1021, início 0xFFFF) sobre os bytes UTF-8. */
export function crc16(txt) {
  let c = 0xFFFF;
  for (const b of new TextEncoder().encode(txt)) { c ^= b << 8; for (let i = 0; i < 8; i++) c = c & 0x8000 ? (c << 1) ^ 0x1021 : c << 1; c &= 0xFFFF; }
  return c.toString(16).toUpperCase().padStart(4, '0');
}
/** Lê campos TLV (id de 2 dígitos, tamanho de 2 dígitos, valor). Devolve null se a estrutura não fecha. */
export function tlv(txt) {
  const out = {}; let i = 0;
  while (i < txt.length) {
    const id = txt.slice(i, i + 2), n = txt.slice(i + 2, i + 4);
    if (!/^\d\d$/.test(id) || !/^\d\d$/.test(n) || i + 4 + +n > txt.length) return null;
    out[id] = txt.slice(i + 4, i + 4 + +n); i += 4 + +n;
  }
  return out;
}
export function tipoChave(k) {
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(k)) return 'Chave aleatória';
  if (/@/.test(k)) return 'E-mail';
  if (/^\+55\d{10,11}$/.test(k)) return 'Celular';
  if (/^\d{11}$/.test(k)) return 'CPF';
  if (/^\d{14}$/.test(k)) return 'CNPJ';
  return 'Chave';
}
export function lerPix(bruto) {
  const t = String(bruto ?? '').replace(/[\r\n\t]/g, '').trim();
  if (!t.startsWith('000201')) throw new Error('Isto não parece um Pix copia e cola: ele sempre começa com 000201.');
  if (!/6304[0-9A-Fa-f]{4}$/.test(t)) throw new Error('O Pix copia e cola está incompleto: faltou o final do código. Copie o código inteiro de novo.');
  if (crc16(t.slice(0, -4)) !== t.slice(-4).toUpperCase()) throw new Error('O Pix copia e cola não confere: parte do código foi perdida ou alterada. Copie o código inteiro de novo.');
  const c = tlv(t); if (!c) throw new Error('Não consegui ler os campos deste Pix copia e cola. Copie o código inteiro de novo.');
  let conta = null;
  for (let id = 26; id <= 51; id++) { const sub = c[String(id)] && tlv(c[String(id)]); if (sub && String(sub['00'] || '').toLowerCase() === 'br.gov.bcb.pix') { conta = sub; break; } }
  if (!conta) throw new Error('Este QR Code não é um Pix (não tem os dados de pagamento do Banco Central).');
  const url = conta['25'] || '', chave = conta['01'] || '', v = c['54'] || '';
  const valor = /^\d{1,13}(\.\d{1,2})?$/.test(v) ? Math.round(parseFloat(v) * 100) : 0;
  const recebedor = (c['59'] || '').trim(), extra = c['62'] ? tlv(c['62']) : null;
  let host = ''; try { host = url ? new URL(/^https?:\/\//i.test(url) ? url : 'https://' + url).hostname : ''; } catch { host = ''; }
  return { tipo: 'pix', dinamico: !!url, url, host, chave, tipoChave: chave ? tipoChave(chave) : '', recebedor, cidade: (c['60'] || '').trim(), valor, valorAberto: valor === 0,
    usoUnico: c['01'] === '12', info: conta['02'] || '', txid: extra?.['05'] || '', vencimento: '', sugestao: recebedor ? `Pix para ${recebedor}`.slice(0, 60) : 'Pagamento por Pix' };
}

/* ---------- Entrada única ---------- */
/** Descobre o tipo pelo formato e interpreta. Lança Error com uma mensagem para leigos. */
export function interpreta(texto, hoje) {
  const t = String(texto ?? '').trim();
  if (!t) throw new Error('Digite ou cole o código.');
  if (t.startsWith('000201')) return lerPix(t);
  if (/[a-z]/i.test(t)) throw new Error('O código tem letras. A linha digitável do boleto só tem números; o Pix copia e cola começa com 000201.');
  const d = soDigitos(t);
  if (d.length === 48 && d[0] === '8') return lerConvenio(d, hoje);
  if (d.length === 44) return d[0] === '8' ? lerConvenio(d, hoje) : lerBanco(d, hoje);
  if (d.length === 47) return lerBanco(d, hoje);
  throw new Error(`Encontrei ${d.length} números. A linha digitável de um boleto tem 47 números, e a de contas de consumo e tributos (começa com 8) tem 48. Confira se faltou algum.`);
}
