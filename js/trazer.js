// Trazer do banco: uma caixa só para colar o texto, enviar o arquivo ou usar a câmera. A Gaveta descobre o que é e abre o caminho certo:
// código de boleto ou Pix copia e cola -> leitor de boleto e Pix; SMS, notificação ou comprovante -> Colar do banco; OFX, CSV, Excel ou PDF -> importação.
// O texto colado fica só na memória desta tela, como no Colar do banco: não vai para a rede nem para o armazenamento.
import { h, toast, icone, verDetalhes, vibra } from './ui.js';
import { seletorModos, modoAtual, embutir } from './fusao.js';
import { TELAS as COLAR } from './colar.js';
import { TELAS as BOLETO, lerFoto } from './boleto.js';
import { TELAS as BANCOS } from './bancos.js';
import { MAX_TEXTO } from './colar-calc.js';
import { tipoDoTexto, separaArquivos, ACEITA } from './trazer-calc.js';

const cab = t => h('div', { class: 'cab' }, h('h1', null, t));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);

/** Modos da tela. 'caixa' é a caixa única; os outros são os caminhos completos de antes, cada um com tudo o que tinha. */
export const MODOS = [['caixa', 'Trazer'], ['colar', 'Texto do banco'], ['boleto', 'Boleto ou Pix'], ['arquivo', 'Arquivo do banco'], ['guia', 'Como exportar do banco']];

/**
 * A importação de arquivos mora em js/telas.js (fila, senha do PDF, revisão). Para não importar telas.js aqui (import circular),
 * telas.js entrega as peças por esta função: { tela(app, t), receber(app, arquivos), pendente(app) }.
 */
let IMP = { tela: null, receber: null, pendente: () => false };
export const ligaImportar = o => { IMP = { ...IMP, ...o }; };

/** Abre a tela já num modo (outras telas podem usar). */
export const abrirTrazer = (app, modo, extra = {}) => app.ir('trazer', modo ? { modo, ...extra } : extra);

/** Arquivos escolhidos ou soltos: fotos vão ao leitor de boleto e Pix; extrato, fatura e planilha, à importação. */
async function receberArquivos(app, arquivos, status) {
  const { fotos, importar } = separaArquivos(arquivos);
  if (!fotos.length && !importar.length) return;
  if (importar.length) {
    if (!IMP.receber) return toast('A importação não abriu agora. Use o modo Arquivo do banco.', true);
    if (fotos.length) toast('As fotos ficaram de fora: para ler um boleto ou Pix pela foto, envie a foto sozinha.');
    app.params = { modo: 'arquivo' }; // a revisão do arquivo aparece no modo Arquivo do banco, nesta mesma tela
    return IMP.receber(app, importar);
  }
  if (typeof window === 'undefined' || !('BarcodeDetector' in window)) { if (status) status.textContent = 'Este navegador não lê códigos em fotos. Para boleto, digite ou cole os números; para Pix, cole o copia e cola. Print de extrato ou de SMS não dá para ler: copie o texto.'; return; }
  if (status) status.textContent = 'Procurando o código na foto…';
  try { const codigo = await lerFoto(fotos[0]); vibra(20); app.ir('trazer', { modo: 'boleto', codigo }); }
  catch (e) { if (status) status.textContent = `${e.message.replace(/ Digite os números abaixo\.$/, ' Cole os números do boleto aqui.')} Se a imagem for um print de extrato ou de SMS, copie o texto e cole.`; }
}

/** Lê o texto colado e abre o caminho certo. */
function lerTexto(app, valor, campoTexto, status) {
  const r = tipoDoTexto(valor);
  if (!r.tipo) { toast('Cole um texto ou um código, ou escolha um arquivo.', true); campoTexto?.focus(); return; }
  if (r.tipo === 'boleto' || r.tipo === 'pix') return app.ir('trazer', { modo: 'boleto', codigo: r.codigo });
  if (r.tipo === 'ofx') return receberArquivos(app, [new File([valor], 'extrato-colado.ofx', { type: 'application/x-ofx' })], status);
  app.ir('trazer', { modo: 'colar', texto: String(valor).slice(0, MAX_TEXTO) });
}

/* ---------- A caixa única ---------- */
function caixa(app) {
  const status = h('p', { class: 'mudo peq trazer-status', id: 'trazer-status', 'aria-live': 'polite' });
  const texto = h('textarea', { id: 'trazer-texto', rows: 6, maxlength: MAX_TEXTO, spellcheck: 'false', autocomplete: 'off', 'aria-describedby': 'trazer-priv',
    placeholder: 'Cole aqui o SMS, a notificação, o comprovante de Pix, as linhas do extrato, o código do boleto ou o Pix copia e cola.' });
  const ler = () => lerTexto(app, texto.value, texto, status);
  const daArea = async () => {
    try { const tx = await navigator.clipboard.readText(); if (!tx.trim()) return toast('A área de transferência está vazia. Copie o texto no app do banco primeiro.', true); texto.value = tx.slice(0, MAX_TEXTO); ler(); }
    catch { toast('O navegador não deixou ler a área de transferência. Toque e segure o campo e escolha Colar.', true); }
  };
  const arquivo = h('input', { type: 'file', id: 'trazer-arquivo', class: 'vh', multiple: true, accept: ACEITA, 'aria-label': 'Escolher arquivo do banco ou foto do boleto', onchange: e => { const fs = [...e.target.files]; e.target.value = ''; receberArquivos(app, fs, status); } });
  const zona = h('section', { class: 'folha pilha trazer-caixa', 'aria-labelledby': 'trazer-t',
    ondragover: e => { e.preventDefault(); zona.classList.add('sobre'); }, ondragleave: () => zona.classList.remove('sobre'),
    ondrop: e => { e.preventDefault(); zona.classList.remove('sobre'); receberArquivos(app, [...(e.dataTransfer?.files || [])], status); } },
    h('h2', { id: 'trazer-t', class: 'frase' }, 'Cole, envie o arquivo ou use a câmera.'),
    h('p', { class: 'mudo peq' }, 'A Gaveta descobre o que é: texto do banco vira lançamento para conferir, código de boleto ou Pix vira conta a vencer, e arquivo do extrato ou da fatura é importado.'),
    h('label', { class: 'vh', for: 'trazer-texto' }, 'Texto ou código do banco'), texto,
    h('div', { class: 'linha trazer-botoes' },
      h('button', { type: 'button', class: 'bt pri', id: 'trazer-ler', onclick: ler }, 'Ler'),
      typeof navigator !== 'undefined' && navigator.clipboard?.readText && h('button', { type: 'button', class: 'bt', id: 'trazer-area', onclick: daArea }, icone('colar'), 'Colar da área de transferência'),
      h('button', { type: 'button', class: 'bt', id: 'trazer-enviar', onclick: () => arquivo.click() }, icone('importar'), 'Enviar arquivo'),
      h('button', { type: 'button', class: 'bt', id: 'trazer-camera', onclick: () => app.ir('trazer', { modo: 'boleto', camera: true }) }, icone('camera'), 'Usar a câmera'),
      arquivo),
    status,
    h('p', { class: 'nota peq', id: 'trazer-priv' }, 'O texto e o arquivo são lidos aqui no aparelho e não são enviados para lugar nenhum. Só o que você confirmar é gravado, cifrado, no seu cofre.'));
  const caminho = (titulo, frase, modo, rot) => h('li', null, h('div', { class: 'linha-txt' }, h('b', null, titulo), h('span', { class: 'mudo peq' }, frase)), h('button', { type: 'button', class: 'bt txt', onclick: () => app.ir('trazer', { modo }) }, rot));
  return [zona, verDetalhes('trazer', 'O que a Gaveta reconhece',
    h('ul', { class: 'trazer-caminhos' },
      caminho('Texto do banco', 'SMS de compra, notificação, comprovante de Pix ou linhas copiadas do extrato. Pode colar vários de uma vez.', 'colar', 'Abrir Texto do banco'),
      caminho('Boleto ou Pix', 'Linha digitável, código de barras pela câmera ou por foto, e Pix copia e cola. Mostra para quem é, o valor e o vencimento e cria a conta a vencer. Não paga nada.', 'boleto', 'Abrir Boleto ou Pix'),
      caminho('Arquivo do banco', 'Extrato ou fatura em OFX, CSV, Excel ou PDF (também com senha), e a planilha de Posição da B3. Até 10 MB cada.', 'arquivo', 'Abrir Arquivo do banco'),
      caminho('Como exportar do banco', 'Onde baixar o extrato e a fatura no app de cada banco, passo a passo.', 'guia', 'Ver o passo a passo')))];
}

/* ---------- Tela ---------- */
function trazer(app, t) {
  // Texto que chegou de fora (Compartilhar, atalho do MacroDroid com ?text=, outra tela) sem modo: vai direto ao caminho certo.
  if (app.params.texto != null && !app.params.modo) {
    const r = tipoDoTexto(app.params.texto);
    if (r.tipo === 'boleto' || r.tipo === 'pix') app.params = { modo: 'boleto', codigo: r.codigo }; else app.params.modo = 'colar';
  }
  const modo = modoAtual(app, MODOS, 'caixa'), espera = !!IMP.pendente(app);
  if (modo === 'boleto' && app.params.camera) { delete app.params.camera; setTimeout(() => document.querySelector('main .bl-liga:not([hidden])')?.click(), 80); } // "Usar a câmera" já liga a câmera
  const nav = seletorModos(app, 'trazer', MODOS, modo, 'Escolha como trazer');
  const fila = espera && modo !== 'arquivo' && h('div', { class: 'nota aviso linha', id: 'trazer-fila' }, h('span', { style: { flex: '1 1 220px' } }, 'Há um arquivo esperando você conferir.'), h('button', { type: 'button', class: 'bt', onclick: () => app.ir('trazer', { modo: 'arquivo' }) }, 'Conferir o arquivo'));
  const corpo = modo === 'colar' ? embutir(app, COLAR.colar[1])
    : modo === 'boleto' ? embutir(app, BOLETO.boleto[1])
    : modo === 'arquivo' ? (IMP.tela ? embutir(app, IMP.tela) : [h('p', { class: 'nota aviso' }, 'A importação não abriu agora. Tente de novo.')])
    : modo === 'guia' ? embutir(app, BANCOS.bancos[1])
    : caixa(app);
  return [cab(t), nav, fila, h('div', { class: 'pilha trazer', 'data-modo': modo }, corpo)].filter(Boolean);
}

export const TELAS = { trazer: ['Trazer do banco', trazer] };
export function avisos() { return []; }
export function blocoVisao() { return null; }
