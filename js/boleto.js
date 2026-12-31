// Ler boleto ou Pix: pela câmera, por foto ou digitando, e criar uma conta a vencer. O app não paga nada.
import { h, brl, dia, toast, campo, icone, vibra, verDetalhes } from './ui.js';
import { parseMoney } from './parsers.js';
import { termo } from './glossario.js';
import * as C from './boleto-calc.js';
import { pausa as pausaPix } from './antigolpe-calc.js';

const cab = (t, ...a) => h('div', { class: 'cab' }, h('h1', null, t), a.some(Boolean) && h('div', { class: 'acoes' }, a.filter(Boolean)));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const reais = c => c ? (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
const hoje = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const MAX_CONTAS = 100;
/** Interpreta e, se for Pix, guarda o texto só na memória para voltar da pausa do Kit antigolpe. */
const lerCodigo = txt => { const r = C.interpreta(txt, hoje()); if (r.tipo === 'pix') r.bruto = String(txt).replace(/[\r\n\t]/g, '').trim(); return r; };

/** Abre a tela do leitor. Para ligar em Contas a vencer: abrirLeitor(app). `codigo` já interpreta um Pix copia e cola ou uma linha. */
export const abrirLeitor = (app, codigo) => app.ir('boleto', codigo ? { codigo: String(codigo) } : {});

/* ---------- Câmera ---------- */
const temLeitor = () => typeof window !== 'undefined' && 'BarcodeDetector' in window;
const temCamera = () => !!navigator.mediaDevices?.getUserMedia;
let cam = null; // { stream, video, timer, aoParar }
const aoEsconder = () => { if (document.hidden) pararCamera(); };
export function pararCamera() {
  if (!cam) return; const c = cam; cam = null;
  clearTimeout(c.timer); c.stream.getTracks().forEach(t => t.stop()); c.video.srcObject = null;
  removeEventListener('hashchange', pararCamera); document.removeEventListener('visibilitychange', aoEsconder); c.aoParar?.();
}
/** Formatos que o leitor do aparelho entende: 'itf' é o código de barras do boleto, 'qr_code' é o do Pix. */
async function detector() {
  if (!temLeitor()) return null;
  try { const ok = await BarcodeDetector.getSupportedFormats(), f = ['itf', 'qr_code'].filter(x => ok.includes(x)); return f.length ? new BarcodeDetector({ formats: f }) : null; } catch { return null; }
}
const erroCamera = e => e?.name === 'NotAllowedError' || e?.name === 'SecurityError' ? 'O navegador não liberou a câmera. Para liberar, toque no cadeado ao lado do endereço do site, abra Permissões e permita a câmera. Ou use uma das outras formas abaixo.'
  : e?.name === 'NotFoundError' || e?.name === 'OverconstrainedError' ? 'Não achei uma câmera neste aparelho. Use uma das outras formas abaixo.'
  : e?.name === 'NotReadableError' ? 'A câmera está sendo usada por outro app. Feche o outro app e tente de novo.' : 'Não consegui ligar a câmera. Use uma das outras formas abaixo.';

function blocoCamera(achou) {
  if (!temLeitor() || !temCamera()) return folha('Pela câmera', h('p', { class: 'nota aviso' }, 'Este navegador não lê códigos pela câmera. Isso funciona no Chrome do Android. Aqui, digite ou cole os números do boleto ou o Pix copia e cola logo abaixo.'));
  const video = h('video', { class: 'bl-video', playsinline: true, muted: true, autoplay: true, 'aria-label': 'Imagem da câmera' }); video.muted = true;
  const area = h('div', { class: 'bl-camera', hidden: true }, video, h('div', { class: 'bl-mira', 'aria-hidden': 'true' }));
  const status = h('p', { class: 'mudo peq', 'aria-live': 'polite' });
  const liga = h('button', { type: 'button', class: 'bt pri bl-liga' }, icone('camera'), 'Ligar a câmera'), desliga = h('button', { type: 'button', class: 'bt bl-desliga', hidden: true, onclick: () => pararCamera() }, 'Desligar a câmera');
  const parado = () => { area.hidden = true; desliga.hidden = true; liga.hidden = false; };
  liga.onclick = async () => {
    pararCamera(); status.textContent = 'Pedindo a câmera ao navegador…';
    const det = await detector(); if (!det) { status.textContent = 'O leitor deste aparelho não reconhece código de barras de boleto nem QR Code. Digite ou cole os números abaixo.'; return; }
    let stream; try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false }); } catch (e) { status.textContent = erroCamera(e); return; }
    if (!video.isConnected) { stream.getTracks().forEach(t => t.stop()); return; }
    cam = { stream, video, timer: 0, aoParar: parado }; video.srcObject = stream; video.play?.().catch(() => {});
    addEventListener('hashchange', pararCamera); document.addEventListener('visibilitychange', aoEsconder);
    area.hidden = false; desliga.hidden = false; liga.hidden = true; status.textContent = 'Aponte para o código de barras (deitado, ocupando a largura) ou para o QR Code do Pix. Segure firme, com boa luz.';
    const passo = async () => {
      if (!cam || cam.video !== video) return; if (!video.isConnected) return pararCamera(); // saiu da tela: desliga
      if (video.readyState >= 2) {
        try {
          for (const r of await det.detect(video)) {
            try { const lido = lerCodigo(r.rawValue); pararCamera(); vibra(30); achou(lido); return; } catch (e) { status.textContent = `Li um código, mas ${e.message.charAt(0).toLowerCase() + e.message.slice(1)} Continue apontando.`; }
          }
        } catch {}
      }
      if (cam) cam.timer = setTimeout(passo, 250);
    };
    passo();
  };
  return folha('Pela câmera',
    h('p', null, 'Por que o app pede a câmera? Para ler o código de barras do boleto ou o QR Code do Pix sem você digitar 47 números. O navegador vai perguntar se pode usar a câmera: toque em Permitir. A imagem é lida neste aparelho, não é gravada e não sai daqui.'),
    h('div', { class: 'linha' }, liga, desliga), area, status);
}

/**
 * Procura o código de boleto ou de Pix numa imagem (foto ou print). Devolve o texto do código, já conferido.
 * Lança um erro com a frase para a pessoa quando não acha. Usado aqui e na caixa de Trazer do banco.
 */
export async function lerFoto(f) {
  const det = await detector(); if (!det) throw new Error('O leitor deste aparelho não reconhece esses códigos. Digite os números abaixo.');
  let img; try { img = await createImageBitmap(f); } catch { throw new Error('Não consegui abrir esta imagem. Tente outra foto.'); }
  let rs; try { rs = await det.detect(img); } catch { img.close?.(); throw new Error('Não consegui ler a foto. Digite os números abaixo.'); }
  img.close?.(); let erro = '';
  for (const r of rs) { try { lerCodigo(r.rawValue); return r.rawValue; } catch (x) { erro = x.message; } }
  throw new Error(erro ? `Achei um código, mas ${erro.charAt(0).toLowerCase() + erro.slice(1)}` : 'Não achei código na foto. Tire outra mais de perto, com o código reto e boa luz, ou digite os números.');
}
/** Foto: o mesmo leitor, numa imagem escolhida ou tirada agora. */
function blocoFoto(achou) {
  if (!temLeitor()) return null;
  const status = h('p', { class: 'mudo peq', 'aria-live': 'polite' });
  const entrada = h('input', { type: 'file', accept: 'image/*', capture: 'environment', class: 'bl-arquivo', 'aria-label': 'Escolher foto do boleto ou do QR Code', onchange: async e => {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
    status.textContent = 'Procurando o código na foto…';
    try { achou(lerCodigo(await lerFoto(f))); } catch (x) { status.textContent = x.message; }
  } });
  return folha('Por uma foto', h('p', { class: 'mudo' }, 'Se a câmera não ajudar, tire uma foto do código ou escolha uma imagem da galeria, como o print de um boleto.'), h('label', { class: 'bt bl-foto' }, icone('camera'), 'Escolher ou tirar foto', entrada), status);
}

function blocoDigitar(achou, inicial) {
  const texto = h('textarea', { id: 'bl-codigo', name: 'codigo', rows: 3, maxlength: 600, autocomplete: 'off', spellcheck: 'false', placeholder: 'Ex.: 00190.50095 40144.816069 06809.350314 3 37370000000100', value: inicial || '' });
  const err = h('div', { role: 'alert' });
  const ler = () => { err.replaceChildren(); try { achou(lerCodigo(texto.value)); } catch (e) { err.replaceChildren(h('p', { class: 'nota erro' }, e.message)); } };
  return folha('Digitar ou colar',
    h('p', { class: 'mudo' }, 'Digite os números que ficam em cima do código de barras (a ', termo('linha-digitavel', 'linha digitável'), '), ou cole o ', termo('pix-copia-cola', 'Pix copia e cola'), '. Pontos e espaços não importam.'),
    campo('Código do boleto ou do Pix', texto), err, h('div', null, h('button', { type: 'button', class: 'bt pri', onclick: ler }, 'Ler código')));
}

/* ---------- Resultado ---------- */
const item = (rotulo, valor, dica) => h('div', { class: 'bl-item' }, h('dt', null, rotulo), h('dd', null, h('span', null, valor), dica && h('small', { class: 'mudo peq' }, dica)));
function dados(r) {
  const hj = hoje();
  if (r.tipo === 'banco') return [
    item('Tipo', 'Boleto bancário'),
    item('Banco emissor', r.nomeBanco, 'Os três primeiros números da linha digitável dizem o banco. Confira se é o banco que aparece no boleto.'),
    item('Valor', r.valorAberto ? 'Não vem no código: preencha abaixo' : brl(r.valor)),
    item('Vencimento', r.semVencimento ? 'O código não traz vencimento: preencha abaixo' : dia(r.vencimento), !r.semVencimento && 'Calculado pelo código. Confira com a data impressa no boleto.'),
    !r.semVencimento && r.vencimento < hj && h('p', { class: 'nota aviso bl-solta' }, `Este boleto venceu em ${dia(r.vencimento)}. Depois do vencimento pode haver multa e juros; o app do banco mostra o valor atualizado.`)];
  if (r.tipo === 'convenio') return [
    item('Tipo', 'Conta de consumo ou tributo (convênio)'),
    item('Segmento', r.segmento, r.cnpjRaiz ? `Começo do CNPJ de quem cobra: ${r.cnpjRaiz.replace(/^(\d{2})(\d{3})(\d{3})$/, '$1.$2.$3')}.` : r.empresa && `Código da empresa na Febraban: ${r.empresa}.`),
    item('Valor', r.valorAberto ? (r.valorReferencia ? 'O código traz um valor de referência, não em reais: preencha abaixo' : 'Não vem no código: preencha abaixo') : brl(r.valor)),
    item('Vencimento', 'Contas de consumo e tributos quase nunca trazem o vencimento no código. Confira a data na conta e preencha abaixo.')];
  return [
    item('Tipo', [termo('pix-copia-cola', 'Pix'), r.dinamico ? ' dinâmico' : ' estático']),
    item('Quem recebe', r.recebedor || 'Não informado', r.cidade && `Cidade: ${r.cidade}`),
    r.chave && item(`Chave Pix (${r.tipoChave})`, r.chave),
    item('Valor', r.valorAberto ? (r.dinamico ? 'Vem do banco de quem recebe, na hora de pagar' : 'Sem valor definido: quem paga digita') : brl(r.valor)),
    r.info && item('Mensagem', r.info),
    r.dinamico && h('p', { class: 'nota bl-solta' }, `Este é um Pix dinâmico: os dados finais, inclusive o valor, vêm de um link do banco de quem recebe${r.host ? ` (${r.host})` : ''}. A Gaveta não abre esse link. O app do seu banco busca e mostra os dados certos na hora de pagar: confira lá.`)];
}
function seguranca(r) {
  const quem = r.tipo === 'banco' ? `o banco emissor (${r.nomeBanco}) e o nome do beneficiário` : r.tipo === 'pix' ? `o nome de quem recebe${r.recebedor ? ` (${r.recebedor})` : ''}` : 'o nome da empresa ou do órgão que cobra';
  return h('div', { class: 'nota aviso pilha j' }, h('strong', null, 'Boleto e Pix falsos existem.'),
    h('p', null, `Antes de pagar, confira no app do banco ${quem}. Tem que ser quem cobra você. Se o código chegou por e-mail, SMS ou WhatsApp sem você esperar, desconfie e confirme com a empresa por um canal oficial, como o site ou o app dela.`));
}
const opcoesCentro = (s, v) => [h('option', { value: '' }, 'Nenhum'), ...s.centers.map(c => h('option', { value: c.id, selected: c.id === v }, c.name))];

function formulario(app, r, voltar) {
  const s = app.state, data = r.vencimento || r.vencimentoProvavel || '';
  const err = h('div', { role: 'alert' });
  const nome = h('input', { name: 'n', required: true, maxlength: 60, value: r.sugestao, autocomplete: 'off' });
  const valor = h('input', { name: 'v', inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', value: reais(r.valor) });
  const venc = h('input', { name: 'd', type: 'date', required: true, value: data });
  const enviar = e => {
    e.preventDefault(); err.replaceChildren();
    try {
      const f = new FormData(e.target), n = String(f.get('n') || '').trim().slice(0, 60), d = String(f.get('d') || '');
      if (!n) throw new Error('Informe o nome da conta.');
      if (!C.dataValida(d)) throw new Error('Informe a data do vencimento.');
      const vt = String(f.get('v') || '').trim(), v = vt ? parseMoney(vt) : 0; if (v == null || v < 0) throw new Error('Informe o valor como 138,15, ou deixe em branco.');
      const cat = s.centers.some(c => c.id === f.get('cat')) ? f.get('cat') : '';
      if (s.bills.some(b => b.kind === 'unica' && b.date === d && b.amount === v && b.name === n)) throw new Error('Essa conta já está em Contas a vencer, com o mesmo nome, valor e data.');
      if (s.bills.length >= MAX_CONTAS) throw new Error(`O limite é de ${MAX_CONTAS} contas. Exclua contas antigas em Contas a vencer para incluir esta.`);
      s.bills.push({ id: crypto.randomUUID(), name: n, amount: v || 0, kind: 'unica', day: 1, date: d, cat, paid: [] }); // só nome, valor e data: o código não é guardado
      app.session.save(); toast(`${n} incluída em Contas a vencer.`); app.ir('contas');
    } catch (x) { err.replaceChildren(h('p', { class: 'nota erro' }, x.message)); }
  };
  return folha('Criar conta a vencer',
    h('p', { class: 'mudo' }, 'A Gaveta avisa na Visão geral quando a conta estiver perto de vencer. Confira e ajuste os dados se precisar.'),
    h('form', { class: 'pilha', onsubmit: enviar },
      campo('Nome', nome),
      h('div', { class: 'grade' },
        campo('Valor', valor, r.valorAberto ? 'Deixe em branco se ainda não sabe.' : null),
        campo('Data do vencimento', venc, r.vencimentoProvavel ? 'Esta data saiu de um trecho do código que costuma trazer o vencimento. Confira na conta.' : !r.vencimento ? 'Veja a data impressa na conta ou no boleto.' : null),
        campo('Centro de custo (opcional)', h('select', { name: 'cat' }, opcoesCentro(s, '')))),
      err,
      h('div', { class: 'linha' }, h('button', { class: 'bt pri' }, 'Criar conta a vencer'), h('button', { type: 'button', class: 'bt txt', onclick: voltar }, 'Ler outro código'))),
    h('p', { class: 'mudo peq' }, 'Só o nome, o valor e a data ficam guardados. O código do boleto não é salvo, porque alguns trazem dados de quem paga.'));
}
/** Kit antigolpe: antes de um Pix a partir do limite (ou sem valor no código), sugere uma pausa. Não trava nada. */
function pausaKit(app, r) {
  if (r.tipo !== 'pix' || (app.params?.pausou && app.params.codigo === r.bruto)) return null;
  const p = pausaPix(r, app.state.antigolpe?.limitePix); if (!p.mostrar) return null;
  const codigo = r.bruto || '';
  return h('div', { class: 'nota pilha j bl-pausa', id: 'bl-pausa' },
    h('strong', null, p.motivo === 'acima' ? `Pix de ${brl(p.valor)}: vale uma pausa de 1 minuto antes de pagar.` : 'Pix sem valor no código: se for alto, vale uma pausa antes de pagar.'),
    h('p', null, 'Quatro conferências rápidas, do Kit antigolpe. Você decide; nada é travado.'),
    h('div', null, h('button', { type: 'button', class: 'bt', onclick: () => app.ir('antigolpe', { modo: 'pix', pix: { recebedor: r.recebedor || '', valor: r.valor || 0, tipoChave: r.tipoChave || '', dinamico: !!r.dinamico, valorAberto: !!r.valorAberto }, volta: 'boleto', codigo }) }, 'Fazer a pausa')));
}
function resultado(app, r, voltar) {
  const ds = dados(r).filter(Boolean), soltas = ds.filter(x => x.classList.contains('bl-solta'));
  return [folha('O que o código diz', h('dl', { class: 'bl-dados' }, ds.filter(x => !soltas.includes(x))), soltas, seguranca(r), pausaKit(app, r),
    h('p', { class: 'nota' }, h('strong', null, 'A Gaveta não paga nada. '), 'Para pagar, abra o app do seu banco e leia o mesmo código ou cole o Pix copia e cola. Aqui você só anota a conta para não esquecer.'),
    r.tipo === 'banco' && h('p', { class: 'mudo peq' }, 'Se for a ', termo('fatura', 'fatura do cartão'), ', você também pode acompanhar as parcelas em Cartões e parcelas.')),
  formulario(app, r, voltar)];
}

function leitor(app, t) {
  pararCamera();
  const corpo = h('div', { class: 'pilha' }), inicial = app.params?.codigo ? String(app.params.codigo).slice(0, 600) : '';
  const entrada = (codigo, erro) => {
    // O campo principal no topo: a câmera onde ela lê códigos; senão, digitar ou colar. A explicação fica recolhida.
    const comCamera = temLeitor() && temCamera();
    corpo.replaceChildren(
      ...[erro && h('p', { class: 'nota erro', role: 'alert' }, erro), ...(comCamera ? [blocoCamera(achou), blocoDigitar(achou, codigo), blocoFoto(achou)] : [blocoDigitar(achou, codigo), blocoCamera(achou), blocoFoto(achou)])].filter(Boolean),
      verDetalhes('boleto', 'Como funciona', h('p', { class: 'mudo', style: { maxWidth: '68ch' } }, 'Leia o código de barras de um boleto, de uma conta de consumo ou o QR Code de um Pix. A Gaveta mostra o banco ou a empresa, o valor e o vencimento, e cria uma conta a vencer para você não esquecer. O pagamento continua sendo no app do seu banco.')));
  };
  const achou = r => { pararCamera(); corpo.replaceChildren(...resultado(app, r, () => { entrada(''); scrollTo({ top: 0 }); })); scrollTo({ top: 0 }); };
  if (inicial) { try { achou(lerCodigo(inicial)); } catch (e) { entrada(inicial, e.message); } } else entrada('');
  return [cab(t, h('button', { class: 'bt txt', onclick: () => app.ir('contas') }, 'Contas a vencer')), corpo];
}

export const TELAS = { boleto: ['Ler boleto ou Pix', leitor] };
export const FERR = [['boleto', 'Ler boleto ou Pix', 'Lê o código de barras do boleto ou o QR Code do Pix pela câmera, mostra banco, valor e vencimento e cria a conta a vencer. Não paga nada.']];
export function avisos() { return []; }
export function blocoVisao() { return null; }
