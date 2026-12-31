// Trazer do banco: descobre o que a pessoa colou ou enviou (texto do banco, código de boleto, Pix copia e cola, extrato OFX, arquivo ou foto). Só cálculo, sem tela.
import { codigoPagamento } from './colar-calc.js';
import { crc16 } from './boleto-calc.js';

/** Tipos de arquivo que a importação entende (o mesmo da tela Importar arquivos). */
export const ACEITA_IMPORTAR = '.ofx,.qfx,.csv,.txt,.xlsx,.xls,.html,.htm,.pdf,application/pdf,text/csv,text/html,application/vnd.ms-excel,text/plain,application/x-ofx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/octet-stream';
/** A caixa também aceita foto (do boleto ou do QR Code do Pix). */
export const ACEITA = ACEITA_IMPORTAR + ',image/*';

// Linha digitável do boleto bancário (47 números em 5 blocos) e de conta de consumo ou tributo (48 números em 4 blocos, começa com 8), mesmo no meio de um texto.
const LINHA_BANCO = /\b\d{5}[.\s]?\d{5}\s+\d{5}[.\s]?\d{6}\s+\d{5}[.\s]?\d{6}\s+\d\s+\d{14}\b/;
const LINHA_CONVENIO = /\b8\d{10}[-\s]?\d(?:\s+\d{11}[-\s]?\d){3}\b/;
/** Pix copia e cola (BR Code) no meio de um texto: começa com 000201 e termina no CRC (6304 + 4 caracteres) que confere. */
function pixNoTexto(t) {
  for (let i = t.indexOf('000201'); i >= 0; i = t.indexOf('000201', i + 1)) {
    for (let j = t.indexOf('6304', i + 40); j >= 0 && j - i < 600; j = t.indexOf('6304', j + 1)) {
      const c = t.slice(i, j + 8);
      if (/^[0-9A-F]{4}$/i.test(c.slice(-4)) && crc16(c.slice(0, -4)) === c.slice(-4).toUpperCase()) return c;
    }
  }
  return '';
}

/**
 * O que é o texto colado.
 * { tipo: 'boleto' | 'pix', codigo } — vai ao leitor de boleto e Pix;
 * { tipo: 'ofx' } — o conteúdo de um arquivo OFX colado: vai à importação;
 * { tipo: 'texto' } — SMS, notificação, comprovante ou linhas do extrato: vai ao Colar do banco;
 * { tipo: '' } — vazio.
 */
export function tipoDoTexto(texto) {
  const t = String(texto ?? '').trim();
  if (!t) return { tipo: '' };
  const c = codigoPagamento(t); if (c) return { tipo: c, codigo: t };
  if (/^(OFXHEADER|<\?OFX|<\?xml[^>]*>\s*<\?OFX|<OFX>)/i.test(t) || (/<OFX>/i.test(t) && /<STMTTRN>/i.test(t))) return { tipo: 'ofx' };
  const pix = pixNoTexto(t.replace(/[\r\n]+/g, '')); if (pix && codigoPagamento(pix) === 'pix') return { tipo: 'pix', codigo: pix };
  const lb = t.match(LINHA_BANCO) || t.match(LINHA_CONVENIO); if (lb && codigoPagamento(lb[0]) === 'boleto') return { tipo: 'boleto', codigo: lb[0] };
  return { tipo: 'texto' };
}

/** Um arquivo enviado: 'imagem' (foto do boleto ou do QR Code) ou 'importar' (extrato, fatura, planilha da B3). */
export const tipoDoArquivo = (nome = '', tipo = '') => /^image\//i.test(tipo) || /\.(png|jpe?g|webp|gif|bmp|heic|heif|avif)$/i.test(nome) ? 'imagem' : 'importar';

/** Separa os arquivos escolhidos: fotos vão ao leitor; o resto, à importação. */
export function separaArquivos(arquivos = []) {
  const fotos = [], importar = [];
  for (const f of arquivos) (tipoDoArquivo(f?.name, f?.type) === 'imagem' ? fotos : importar).push(f);
  return { fotos, importar };
}
