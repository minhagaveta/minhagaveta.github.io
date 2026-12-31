// Tela "Mercado": lista de compras, leitura do cupom fiscal (NFC-e), compras e preços, e vales (refeição e alimentação).
import { h, brl, dec, dia, plural, toast, campo, janela, confirmar, vibra, icone, tabela, resumoTela, verDetalhes } from './ui.js';
import { parseMoney } from './parsers.js';
import * as M from './mercado-calc.js';

const cab = (t, ...a) => h('div', { class: 'cab' }, h('h1', null, t), a.some(Boolean) && h('div', { class: 'acoes' }, a.filter(Boolean)));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const reais = c => c ? (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
const dinheiro = (name, c, p = {}) => h('input', { name, inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', value: reais(c), ...p });
const lerValor = (v, rotulo, obrig = false) => { const s = String(v ?? '').trim(); if (!s) { if (obrig) throw new Error(`${rotulo}: informe o valor.`); return 0; } const n = parseMoney(s); if (n == null || n < 0) throw new Error(`${rotulo}: informe um valor como 1.250,00.`); return n; };
const hoje = () => M.hojeLocal();
const st = app => (app.state.mercado ||= M.normaliza({}).mercado);
const qtdTxt = (q, un) => `${dec(q, 3)} ${un}`;
const SECS = [...M.SECOES.map(([k, n]) => [k, n]), ['outros', 'Outros']];
const NOMES_MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const mesTxt = ym => `${NOMES_MES[+ym.slice(5, 7) - 1]} de ${ym.slice(0, 4)}`;
const nomeVale = (app, id) => st(app).vales.find(v => v.id === id)?.nome || 'Vale';
const contaVale = app => id => `Vale ${nomeVale(app, id)}`.slice(0, 80);

/* ---------- Câmera para o QR code do cupom ---------- */
const temLeitor = () => typeof window !== 'undefined' && 'BarcodeDetector' in window;
const temCamera = () => !!navigator.mediaDevices?.getUserMedia;
let cam = null;
const aoEsconder = () => { if (document.hidden) pararCamera(); };
export function pararCamera() {
  if (!cam) return; const c = cam; cam = null;
  clearTimeout(c.timer); c.stream.getTracks().forEach(t => t.stop()); c.video.srcObject = null;
  removeEventListener('hashchange', pararCamera); document.removeEventListener('visibilitychange', aoEsconder); c.aoParar?.();
}
async function detector() {
  if (!temLeitor()) return null;
  try { const ok = await BarcodeDetector.getSupportedFormats(); return ok.includes('qr_code') ? new BarcodeDetector({ formats: ['qr_code'] }) : null; } catch { return null; }
}
const erroCamera = e => e?.name === 'NotAllowedError' || e?.name === 'SecurityError' ? 'O navegador não liberou a câmera. Toque no cadeado ao lado do endereço, abra Permissões e permita a câmera. Ou cole o texto da nota logo abaixo.'
  : e?.name === 'NotFoundError' ? 'Não achei uma câmera neste aparelho. Cole o texto da nota logo abaixo.' : 'Não consegui ligar a câmera. Cole o texto da nota logo abaixo.';
const qrInvalido = 'Li um QR code, mas ele não é de cupom fiscal (precisa ser o endereço de consulta da Secretaria da Fazenda). Continue apontando para o QR do cupom.';

function blocoCamera(app) {
  if (!temLeitor() || !temCamera()) return h('p', { class: 'nota aviso' }, 'Este navegador não lê QR code pela câmera (funciona no Chrome do Android). Aponte a câmera do celular para o QR do cupom, abra a página da Fazenda, copie o texto e cole logo abaixo.');
  const video = h('video', { class: 'bl-video', playsinline: true, muted: true, autoplay: true, 'aria-label': 'Imagem da câmera' }); video.muted = true;
  const area = h('div', { class: 'bl-camera', hidden: true }, video, h('div', { class: 'bl-mira mc-mira', 'aria-hidden': 'true' }));
  const status = h('p', { class: 'mudo peq', 'aria-live': 'polite' });
  const liga = h('button', { type: 'button', class: 'bt pri' }, icone('camera'), 'Ler o QR code do cupom'), desliga = h('button', { type: 'button', class: 'bt', hidden: true, onclick: () => pararCamera() }, 'Desligar a câmera');
  const parado = () => { area.hidden = true; desliga.hidden = true; liga.hidden = false; };
  liga.onclick = async () => {
    pararCamera(); status.textContent = 'Pedindo a câmera ao navegador…';
    const det = await detector(); if (!det) { status.textContent = 'O leitor deste aparelho não reconhece QR code. Cole o texto da nota logo abaixo.'; return; }
    let stream; try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false }); } catch (e) { status.textContent = erroCamera(e); return; }
    if (!video.isConnected) { stream.getTracks().forEach(t => t.stop()); return; }
    cam = { stream, video, timer: 0, aoParar: parado }; video.srcObject = stream; video.play?.().catch(() => {});
    addEventListener('hashchange', pararCamera); document.addEventListener('visibilitychange', aoEsconder);
    area.hidden = false; desliga.hidden = false; liga.hidden = true; status.textContent = 'Aponte para o QR code no fim do cupom. Segure firme, com boa luz.';
    const passo = async () => {
      if (!cam || cam.video !== video) return; if (!video.isConnected) return pararCamera();
      if (video.readyState >= 2) {
        try { for (const r of await det.detect(video)) { const q = M.lerQR(r.rawValue); if (q) { pararCamera(); vibra(30); return app.ir('mercado', { qr: q.url }); } status.textContent = qrInvalido; } } catch {}
      }
      if (cam) cam.timer = setTimeout(passo, 250);
    };
    passo();
  };
  return h('div', { class: 'pilha j' }, h('div', { class: 'linha' }, liga, desliga), area, status,
    h('p', { class: 'mudo peq' }, 'A imagem é lida neste aparelho e não é gravada. Do QR sai só o endereço da nota no site da Secretaria da Fazenda.'));
}

/* ---------- Ler o cupom ---------- */
function telaLer(app, t) {
  const qr = app.params.qr ? M.lerQR(app.params.qr) : null, nota = app.params.nota;
  if (nota) { const n = M.lerNota(nota, qr); if (n) return revisar(app, n, qr); }
  const caixa = h('textarea', { rows: 6, maxlength: 200000, placeholder: 'Cole aqui o texto da página da nota (Selecionar tudo e Copiar, no navegador).', 'aria-label': 'Texto da nota' });
  const status = h('p', { class: 'mudo peq', 'aria-live': 'polite' });
  const ler = h('button', { class: 'bt pri', onclick: () => {
    const n = M.lerNota(caixa.value, qr);
    if (!n) { status.textContent = 'Não achei os itens neste texto. Confira se copiou a página inteira da nota, com a lista de produtos.'; return; }
    app.params = { ...app.params, nota: caixa.value }; app.tela();
  } }, 'Ler os itens');
  const buscar = qr && h('button', { class: 'bt pri', onclick: async () => {
    const b = app.session?.backend; if (!b?.lerNota) { status.textContent = 'Buscar a nota precisa da nuvem ligada. Abra a nota no site da Fazenda e cole o texto abaixo.'; return; }
    buscar.disabled = true; status.textContent = 'Buscando a nota no site da Secretaria da Fazenda…';
    try {
      const html = await b.lerNota(qr.url), n = html && M.lerNota(html, qr);
      if (!n) throw new Error('A página veio sem os itens.');
      app.params = { qr: qr.url, nota: html }; app.tela();
    } catch (e) { buscar.disabled = false; status.textContent = `Não consegui buscar a nota (${e.message.replace(/\.$/, '')}). Abra a nota no site da Fazenda, copie o texto e cole abaixo.`; }
  } }, 'Buscar os itens da nota');
  return [cab(t, h('button', { class: 'bt txt', onclick: () => app.ir('mercado') }, 'Voltar ao Mercado')), h('div', { class: 'pilha' },
    qr ? folha('Cupom lido', h('p', null, `Nota de ${qr.uf || 'outro estado'}, ${String(qr.mes).padStart(2, '0')}/${qr.ano}, loja de CNPJ ${qr.cnpj.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5')}.`),
      h('div', { class: 'linha' }, buscar, h('a', { class: 'bt', href: qr.url, target: '_blank', rel: 'noopener noreferrer' }, 'Abrir a nota no site da Fazenda')),
      h('p', { class: 'mudo peq' }, 'Buscar os itens: a Gaveta pede a página da nota ao site da Fazenda por um serviço da nuvem que não guarda nada. Se preferir, abra a nota e cole o texto abaixo.'))
      : folha('Pelo QR code do cupom', blocoCamera(app)),
    folha(qr ? 'Ou cole o texto da nota' : 'Ou cole o texto da nota',
      h('ol', { class: 'passos-num' }, h('li', null, 'Aponte a câmera do celular para o QR code do cupom e abra o link.'), h('li', null, 'Na página da Fazenda, toque e segure no texto, escolha Selecionar tudo e depois Copiar.'), h('li', null, 'Volte aqui e cole.')),
      caixa, h('div', null, ler), status))];
}

function revisar(app, n, qr) {
  const S = st(app), repetida = n.chave && S.compras.find(c => c.chave === n.chave);
  const vales = S.vales, itensEl = h('ul', { class: 'mc-itens' });
  const itens = n.itens.map(i => ({ ...i }));
  itens.forEach((i, k) => {
    const sel = h('select', { 'aria-label': `Seção de ${i.desc}`, value: i.secao, onchange: e => { itens[k].secao = e.target.value; } }, SECS.map(([v, nome]) => h('option', { value: v }, nome)));
    itensEl.append(h('li', null, h('div', { class: 'linha' }, h('strong', null, i.desc), h('span', { class: 'num empurra' }, brl(i.total))),
      h('small', { class: 'mudo' }, `${qtdTxt(i.qtd, i.un)} × ${brl(i.unit)}`), sel));
  });
  // Formas de pagamento: as da nota; o vale escolhe de qual cartão desconta.
  const pagIni = n.pag.length ? n.pag.map(p => ({ forma: p.forma, valor: p.valor })) : [{ forma: vales.length ? 'vale' : 'debito', valor: n.total }];
  const linhasPag = h('div', { class: 'pilha j' });
  const pags = [];
  const addPag = p => {
    const forma = h('select', { 'aria-label': 'Forma de pagamento', value: p.forma }, Object.entries(M.FORMAS).map(([k, nome]) => h('option', { value: k }, nome)));
    const vale = h('select', { 'aria-label': 'Qual vale', hidden: true }, vales.map(v => h('option', { value: v.id }, v.nome)));
    const valor = dinheiro('pag', p.valor, { 'aria-label': 'Valor desta forma' });
    const mostra = () => { vale.hidden = forma.value !== 'vale' || !vales.length; }; forma.addEventListener('change', mostra); mostra();
    const linha = h('div', { class: 'linha mc-pag' }, forma, vale, valor, pags.length ? h('button', { type: 'button', class: 'bt txt', 'aria-label': 'Tirar esta forma', onclick: () => { const i = pags.findIndex(x => x.linha === linha); if (i >= 0) pags.splice(i, 1); linha.remove(); } }, 'Tirar') : null);
    pags.push({ forma, vale, valor, linha }); linhasPag.append(linha);
  };
  pagIni.forEach(addPag);
  const semVale = pagIni.some(p => p.forma === 'vale') && !vales.length;
  const lancar = h('input', { type: 'checkbox', checked: true }), lancarVale = h('input', { type: 'checkbox' });
  const dataEl = h('input', { type: 'date', value: n.data || hoje(), 'aria-label': 'Data da compra' }), lojaEl = h('input', { maxlength: 80, value: n.loja || 'Mercado', 'aria-label': 'Loja' });
  const status = h('div', { role: 'alert' });
  const salvar = h('button', { class: 'bt pri', onclick: () => {
    status.replaceChildren();
    try {
      const pag = pags.map(p => ({ forma: p.forma.value, valor: lerValor(p.valor.value, 'Pagamento', true), ...(p.forma.value === 'vale' && vales.length && { vale: p.vale.value }) })).filter(p => p.valor > 0);
      M.confereDivisao(n.total, pag);
      if (S.compras.length >= M.MAX_COMPRAS) S.compras.splice(M.MAX_COMPRAS - 1);
      const compra = M.normaliza({ mercado: { compras: [{ data: dataEl.value, hora: n.hora, loja: lojaEl.value, cnpj: n.cnpj, chave: n.chave, itens, desconto: n.desconto, total: n.total, pag }] } }).mercado.compras[0];
      if (!compra) throw new Error('Confira a data da compra.');
      const novos = lancar.checked ? M.lancamentos(compra, { lancarVale: lancarVale.checked, contaVale: contaVale(app) }) : [];
      for (const t of novos) app.state.tx.push(t);
      compra.tx = novos.map(t => t.id);
      for (const p of compra.pag) if (p.forma === 'vale' && p.vale) { const v = vales.find(x => x.id === p.vale); if (v) M.usar(v, { data: compra.data, valor: p.valor, desc: compra.loja, compra: compra.id }); }
      S.compras.unshift(compra); S.compras.sort((a, b) => b.data.localeCompare(a.data));
      // Itens da lista que vieram no cupom ficam marcados como pegos.
      let marcados = 0;
      for (const i of S.lista) if (!i.feito && M.buscar([compra], i.nome).length) { i.feito = true; marcados++; }
      app.params = { compra: compra.id }; app.salvar(); vibra(20);
      toast(`Compra de ${brl(compra.total)} guardada com ${plural(compra.itens.length, 'item', 'itens')}${novos.length ? ` e ${plural(novos.length, 'lançamento', 'lançamentos')}` : ''}${marcados ? `. ${plural(marcados, 'item da lista marcado', 'itens da lista marcados')}` : ''}.`);
    } catch (e) { status.replaceChildren(h('p', { class: 'nota erro' }, e.message)); }
  } }, 'Guardar a compra');
  const parecidos = M.parecidos(app.state.tx, { data: n.data, total: n.total, pag: pagIni });
  return [cab('Conferir o cupom', h('button', { class: 'bt txt', onclick: () => app.ir('mercado', { sec: 'ler' }) }, 'Ler outro')), h('div', { class: 'pilha' },
    repetida && h('p', { class: 'nota aviso' }, `Este cupom já foi guardado em ${dia(repetida.data)}. Guardar de novo duplica a compra.`),
    folha(null, h('p', { class: 'frase' }, `${plural(itens.length, 'item', 'itens')}, ${brl(n.total)}`),
      n.desconto > 0 && h('p', { class: 'mudo' }, `Soma dos itens ${brl(n.soma)}, desconto de ${brl(n.desconto)}.`),
      h('div', { class: 'grade' }, campo('Loja', lojaEl), campo('Data', dataEl))),
    folha('Itens', h('p', { class: 'mudo peq' }, 'A seção de cada item foi escolhida pelo nome. Troque se estiver errada: ela separa o gasto por tipo.'), itensEl),
    folha('Como foi pago', linhasPag, h('div', null, h('button', { type: 'button', class: 'bt txt', onclick: () => addPag({ forma: 'debito', valor: 0 }) }, 'Mais uma forma')),
      semVale && h('p', { class: 'nota aviso' }, 'Parte foi paga com vale, mas você ainda não cadastrou seus vales. Cadastre em Vales para o saldo descontar sozinho.'),
      h('label', { class: 'linha mc-marca' }, lancar, h('span', null, 'Lançar nos gastos (cartão, Pix e dinheiro)')),
      vales.length > 0 && h('label', { class: 'linha mc-marca' }, lancarVale, h('span', null, 'Lançar também a parte paga com vale (marque se você lança o crédito do vale como receita)')),
      parecidos.length > 0 && h('p', { class: 'nota aviso' }, `Já existe ${plural(parecidos.length, 'lançamento', 'lançamentos')} de ${dia(n.data)} com este valor. Se for esta compra, desmarque "Lançar nos gastos" para não contar duas vezes.`)),
    status, h('div', { class: 'linha' }, salvar, h('button', { class: 'bt txt', onclick: () => app.ir('mercado') }, 'Cancelar')))];
}

/* ---------- Lista de compras ---------- */
function folhaLista(app) {
  const S = st(app), est = M.estimarLista(S.lista, S.compras), faltam = S.lista.filter(i => !i.feito).length;
  const novo = h('input', { maxlength: 60, placeholder: 'Ex.: 2 kg tomate, leite 6, arroz', 'aria-label': 'Item para a lista', enterkeyhint: 'done' });
  const add = () => { const i = M.itemDigitado(novo.value); if (!i) return; if (S.lista.length >= M.MAX_LISTA) return toast(`A lista aceita até ${M.MAX_LISTA} itens.`, true); S.lista.push(i); app.salvar(); setTimeout(() => document.querySelector('.mc-novo input')?.focus(), 0); };
  novo.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
  const precoDe = new Map(est.itens.map(i => [i.id, i.preco]));
  const grupos = M.porSecao(S.lista).map(g => h('li', null, h('h3', { class: 'mc-secao' }, g.nome), h('ul', { class: 'mc-lista' }, g.itens.map(i => h('li', { class: i.feito ? 'feito' : '' },
    h('label', { class: 'linha' }, h('input', { type: 'checkbox', checked: !!i.feito, onchange: e => { i.feito = e.target.checked; vibra(8); app.salvar(); } }), h('span', null, i.nome), h('small', { class: 'mudo' }, qtdTxt(i.qtd, i.un))),
    h('span', { class: 'num empurra mudo peq' }, precoDe.get(i.id) ? '≈ ' + brl(precoDe.get(i.id)) : ''),
    h('button', { class: 'bt txt peq', 'aria-label': `Tirar ${i.nome} da lista`, onclick: () => { S.lista.splice(S.lista.indexOf(i), 1); app.salvar(); } }, '×'))))));
  const sug = M.reposicao(S.compras, S.lista, hoje(), 6);
  const orc = S.orcamento, gastoMes = M.mes(S.compras, hoje().slice(0, 7)).total, resta = orc - gastoMes;
  return folha('Lista de compras',
    h('div', { class: 'linha mc-novo' }, novo, h('button', { class: 'bt pri', onclick: add }, 'Pôr na lista')),
    S.lista.length ? h('ul', { class: 'mc-grupos' }, grupos) : h('p', { class: 'mudo' }, 'A lista está vazia. Escreva um item acima: a Gaveta separa por seção do mercado, na ordem dos corredores.'),
    S.lista.length > 0 && (est.total ? h('p', null, `${plural(faltam, 'item falta', 'itens faltam')} de ${S.lista.length}. Estimativa pelo último preço pago: `, h('strong', null, brl(est.total)),
      est.semPreco.length ? ` (${plural(est.semPreco.length, 'item ainda sem preço', 'itens ainda sem preço')}).` : '.',
      orc > 0 && ` Do orçamento do mercado deste mês ${resta >= 0 ? `restam ${brl(resta)}` : `já passou ${brl(-resta)}`}.`)
      : h('p', null, `${plural(faltam, 'item falta', 'itens faltam')} de ${S.lista.length}. Depois do primeiro cupom guardado, a Gaveta estima quanto a lista vai custar.`)),
    S.lista.length > 0 && h('div', { class: 'linha' },
      S.lista.some(i => i.feito) && h('button', { class: 'bt', onclick: () => { const antes = [...S.lista]; S.lista = S.lista.filter(i => !i.feito); app.salvar(); toast('Itens pegos tirados da lista.', false, { rotulo: 'Desfazer', fn: () => { S.lista = antes; app.salvar(); } }); } }, 'Tirar os pegos'),
      h('button', { class: 'bt txt perigo', onclick: async () => { if (!await confirmar('Esvaziar a lista', 'Todos os itens saem da lista.', 'Esvaziar')) return; const antes = [...S.lista]; S.lista = []; app.salvar(); toast('Lista esvaziada.', false, { rotulo: 'Desfazer', fn: () => { S.lista = antes; app.salvar(); } }); } }, 'Esvaziar')),
    sug.length > 0 && h('div', { class: 'pilha j' }, h('h3', null, 'Talvez esteja na hora de repor'),
      h('p', { class: 'mudo peq' }, 'Pelos seus cupons: itens que você compra com frequência e cujo intervalo costumeiro já passou.'),
      h('ul', { class: 'mc-sug' }, sug.map(s => h('li', { class: 'linha' }, h('span', null, s.desc), h('small', { class: 'mudo' }, `a cada ${s.intervalo} dias, último há ${s.desde}`),
        h('button', { class: 'bt peq empurra', onclick: () => { const i = M.itemDigitado(s.desc.toLowerCase()); if (i) { i.secao = s.secao; S.lista.push(i); app.salvar(); } } }, 'Pôr na lista'))))));
}

/* ---------- Compras e preços ---------- */
function folhaMes(app) {
  const S = st(app), ym = hoje().slice(0, 7), m = M.mes(S.compras, ym), orc = S.orcamento;
  return folha(`Mercado em ${mesTxt(ym)}`,
    h('dl', { class: 'trio' }, h('div', null, h('dt', null, 'Gasto nos cupons'), h('dd', null, brl(m.total))), h('div', null, h('dt', null, 'Compras'), h('dd', null, String(m.compras))),
      orc > 0 && h('div', null, h('dt', null, m.total <= orc ? 'Resta do orçamento' : 'Passou do orçamento'), h('dd', null, brl(Math.abs(orc - m.total))))),
    orc > 0 && h('div', { class: 'medidor grande' + (m.total > orc ? ' passou' : ''), role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(Math.min(100, m.total / orc * 100)) }, h('i', { style: { width: Math.min(100, m.total / orc * 100) + '%' } })),
    m.secoes.length > 0 && h('ul', { class: 'mc-secoes' }, m.secoes.map(s => h('li', { class: 'linha' }, h('span', null, s.nome), h('span', { class: 'num empurra' }, brl(s.valor))))),
    h('div', null, h('button', { class: 'bt txt', onclick: () => editarOrcamento(app) }, orc ? 'Mudar o orçamento do mercado' : 'Definir um orçamento para o mercado')));
}
function editarOrcamento(app) {
  const S = st(app);
  return janela('Orçamento do mercado', h('div', { class: 'pilha' }, h('p', { class: 'mudo' }, 'Quanto você quer gastar por mês no mercado. A lista de compras mostra quanto ainda cabe.'), campo('Valor por mês', dinheiro('o', S.orcamento, { autofocus: true }))),
    { ok: 'Salvar', onOk: f => { S.orcamento = lerValor(f.get('o'), 'Orçamento'); app.salvar(); toast('Orçamento do mercado salvo.'); } });
}
function folhaCompras(app) {
  const S = st(app); if (!S.compras.length) return null;
  return folha('Compras guardadas', h('ul', { class: 'mc-compras' }, S.compras.slice(0, 30).map(c => h('li', null,
    h('button', { class: 'linha mc-compra', onclick: () => app.ir('mercado', { compra: c.id }) }, h('span', null, h('strong', null, c.loja), h('small', { class: 'mudo' }, ` ${dia(c.data)} · ${plural(c.itens.length, 'item', 'itens')}`)), h('span', { class: 'num empurra' }, brl(c.total)))))),
    S.compras.length > 30 && h('p', { class: 'mudo peq' }, `Mostrando as 30 mais recentes de ${S.compras.length}.`));
}
function detalheCompra(app, c) {
  const S = st(app);
  return [cab(c.loja, h('button', { class: 'bt txt', onclick: () => app.ir('mercado') }, 'Voltar ao Mercado')), h('div', { class: 'pilha' },
    folha(null, h('p', { class: 'frase' }, `${brl(c.total)} em ${dia(c.data)}${c.hora ? ' às ' + c.hora : ''}`),
      h('p', { class: 'mudo' }, [plural(c.itens.length, 'item', 'itens'), c.desconto > 0 && `desconto de ${brl(c.desconto)}`, c.pag.map(p => `${p.forma === 'vale' ? nomeVale(app, p.vale) : M.FORMAS[p.forma]} ${brl(p.valor)}`).join(' + ')].filter(Boolean).join(' · ')),
      c.chave && h('p', { class: 'mudo peq' }, 'Chave de acesso: ', M.chaveFormatada(c.chave))),
    folha('Itens', h('ul', { class: 'mc-itens' }, c.itens.map(i => h('li', null, h('div', { class: 'linha' }, h('span', null, i.desc), h('span', { class: 'num empurra' }, brl(i.total))),
      h('small', { class: 'mudo' }, `${qtdTxt(i.qtd, i.un)} × ${brl(i.unit)} · ${M.NOME_SECAO[i.secao]}`))))),
    h('div', { class: 'linha' }, h('button', { class: 'bt', onclick: () => app.ir('compras', { aba: 'garantias', nova: { nome: '', loja: c.loja.slice(0, 40), compra: c.data, valor: c.total, compraMercado: c.id } }) }, 'Guardar garantia'), h('button', { class: 'bt txt perigo', onclick: async () => {
      if (!await confirmar('Excluir esta compra', `A compra sai do Mercado e o uso do vale é desfeito.${c.tx.length ? ` ${plural(c.tx.length, 'O lançamento criado com ela continua', 'Os lançamentos criados com ela continuam')} em Lançamentos.` : ''}`, 'Excluir')) return;
      const i = S.compras.indexOf(c); if (i < 0) return; const usos = S.vales.map(v => [v, v.usos.filter(u => u.compra === c.id)]);
      S.compras.splice(i, 1); M.desfazUsos(S.vales, c.id); app.params = {}; app.salvar();
      toast('Compra excluída.', false, { rotulo: 'Desfazer', fn: () => { S.compras.splice(Math.min(i, S.compras.length), 0, c); for (const [v, us] of usos) v.usos.push(...us); app.salvar(); } });
    } }, 'Excluir compra')))];
}
function folhaPrecos(app) {
  const S = st(app); if (!S.compras.length) return null;
  const busca = h('input', { type: 'search', maxlength: 60, placeholder: 'Ex.: arroz, café, leite', 'aria-label': 'Buscar o preço de um produto', value: app.params.preco || '' });
  const saida = h('div', { class: 'pilha j', 'aria-live': 'polite' });
  const mostra = () => {
    const termo = busca.value.trim(); if (!termo) { saida.replaceChildren(); return; }
    const porProd = new Map(); for (const p of M.buscar(S.compras, termo)) { if (!porProd.has(p.chave)) porProd.set(p.chave, []); porProd.get(p.chave).push(p); }
    if (!porProd.size) { saida.replaceChildren(h('p', { class: 'mudo' }, 'Nenhum item com esse nome nos seus cupons.')); return; }
    saida.replaceChildren(...[...porProd.values()].slice(0, 8).map(l => { const r = M.resumoProduto(l); return h('div', { class: 'mc-preco' },
      h('div', { class: 'linha' }, h('strong', null, r.desc), h('span', { class: 'num empurra' }, brl(r.ultimo))),
      h('small', { class: 'mudo' }, [`último em ${dia(r.data)} no ${r.loja}`, r.vezes > 1 && `de ${brl(r.menor)} a ${brl(r.maior)} em ${r.vezes} compras`, r.variacao != null && Math.abs(r.variacao) >= 0.5 && `${r.variacao > 0 ? 'subiu' : 'caiu'} ${dec(Math.abs(r.variacao))}% desde ${dia(r.desde)}`].filter(Boolean).join(' · ')),
      r.lojas.length > 1 && h('small', { class: 'mudo' }, 'Por loja (último preço visto): ' + r.lojas.map(x => `${x.loja} ${brl(x.unit)}`).join(', ') + '.')); }));
  };
  busca.addEventListener('input', mostra); mostra();
  const subiram = M.maisSubiram(S.compras, hoje());
  return folha('Preços', h('p', { class: 'mudo peq' }, 'Compara os preços dos seus próprios cupons: onde e quando você pagou menos.'), busca, saida,
    subiram.length > 0 && h('div', { class: 'pilha j' }, h('h3', null, 'O que mais subiu'), h('ul', { class: 'mc-secoes' }, subiram.map(r => h('li', { class: 'linha' }, h('span', null, r.desc), h('span', { class: 'num empurra' }, `+${dec(r.variacao)}%`))))));
}

/* ---------- Vales ---------- */
function editarVale(app, v) {
  const S = st(app), base = v || { nome: '', tipo: 'va', emissora: 'Alelo', credito: 0, dia: 1, saldo: 0 };
  const sv = v ? M.saldo(v, hoje()).valor : 0;
  return janela(v ? `Editar ${v.nome}` : 'Novo vale', h('div', { class: 'pilha' },
    h('div', { class: 'grade' }, campo('Nome', h('input', { name: 'nome', maxlength: 40, required: true, value: base.nome, placeholder: 'Ex.: Alimentação Alelo' })),
      campo('Tipo', h('select', { name: 'tipo', value: base.tipo }, Object.entries(M.TIPOS_VALE).map(([k, n]) => h('option', { value: k }, n)))),
      campo('Empresa do cartão', h('select', { name: 'em', value: base.emissora }, M.EMISSORAS.map(e => h('option', { value: e }, e))))),
    h('div', { class: 'grade' }, campo('Crédito por mês', dinheiro('cr', base.credito)), campo('Dia em que cai', h('input', { type: 'number', name: 'dia', min: 1, max: 31, inputmode: 'numeric', value: base.dia }))),
    campo('Saldo de hoje no cartão', dinheiro('saldo', v ? Math.max(0, sv) : 0), 'Veja no app da empresa do vale. A partir dele, a Gaveta soma os créditos do mês e desconta as compras que você guardar.')),
  { ok: v ? 'Salvar' : 'Cadastrar vale', onOk: f => {
    const nome = String(f.get('nome') || '').trim(); if (!nome) throw new Error('Dê um nome ao vale.');
    const d = +f.get('dia'); if (!(Number.isInteger(d) && d >= 1 && d <= 31)) throw new Error('Dia do crédito: de 1 a 31.');
    const dados = { nome, tipo: f.get('tipo'), emissora: f.get('em'), credito: lerValor(f.get('cr'), 'Crédito por mês'), dia: d };
    const saldo = lerValor(f.get('saldo'), 'Saldo');
    if (v) { const n = M.normaliza({ mercado: { vales: [{ ...v, ...dados }] } }).mercado.vales[0]; Object.assign(v, { nome: n.nome, tipo: n.tipo, emissora: n.emissora, credito: n.credito, dia: n.dia }); if (saldo !== Math.max(0, sv)) M.informarSaldo(v, saldo, hoje()); app.salvar(); return toast('Vale atualizado.'); }
    if (S.vales.length >= M.MAX_VALES) throw new Error(`O limite é de ${M.MAX_VALES} vales.`);
    S.vales.push(M.normaliza({ mercado: { vales: [{ ...dados, saldo, saldoData: hoje(), usos: [] }] } }).mercado.vales[0]); app.salvar(); toast(`${nome} cadastrado.`);
  } });
}
function usoManual(app, v) {
  return janela(`Gasto no ${v.nome}`, h('div', { class: 'pilha' }, h('p', { class: 'mudo' }, 'Para uma compra sem cupom guardado, como um almoço pago com o vale-refeição.'),
    h('div', { class: 'grade' }, campo('Valor', dinheiro('v', 0, { autofocus: true })), campo('Data', h('input', { type: 'date', name: 'd', value: hoje() }))), campo('Onde (opcional)', h('input', { name: 'o', maxlength: 80, placeholder: 'Ex.: Restaurante' }))),
  { ok: 'Registrar', onOk: f => { M.usar(v, { data: f.get('d'), valor: lerValor(f.get('v'), 'Valor', true), desc: String(f.get('o') || '') }); app.salvar(); toast('Gasto registrado no vale.'); } });
}
function folhaVales(app) {
  const S = st(app), hj = hoje();
  const cartoes = S.vales.map(v => { const s = M.saldo(v, hj); return h('li', { class: 'vg-cartao' },
    h('div', { class: 'linha' }, h('h3', null, v.nome), h('span', { class: 'chip' }, M.TIPOS_VALE[v.tipo])),
    h('p', { class: 'frase' }, brl(s.valor)),
    h('p', { class: 'mudo' }, [v.credito ? `${brl(v.credito)} caem em ${dia(s.prox)}` : '', s.valor > 0 && v.credito ? `dá ${brl(s.porDia)} por dia até lá` : '', s.mesAtual ? `${brl(s.mesAtual)} usados este mês` : ''].filter(Boolean).join(' · ') || v.emissora),
    s.negativo && h('p', { class: 'nota aviso' }, 'O saldo calculado ficou negativo. Confira o saldo no app do vale e corrija em Editar.'),
    h('div', { class: 'linha' }, h('button', { class: 'bt', onclick: () => usoManual(app, v) }, 'Registrar gasto'), h('button', { class: 'bt txt', onclick: () => editarVale(app, v) }, 'Editar'),
      h('button', { class: 'bt txt perigo', onclick: async () => { if (!await confirmar(`Excluir ${v.nome}`, 'O vale e o histórico de usos saem do app. As compras continuam.', 'Excluir')) return; const i = S.vales.indexOf(v); S.vales.splice(i, 1); app.salvar(); toast('Vale excluído.', false, { rotulo: 'Desfazer', fn: () => { S.vales.splice(i, 0, v); app.salvar(); } }); } }, 'Excluir'))); });
  return folha('Vale-alimentação e vale-refeição',
    S.vales.length ? h('ul', { class: 'pilha vg-lista' }, cartoes) : h('p', { class: 'mudo' }, 'Cadastre seus vales (Alelo, Pluxee, VR, Ticket, Caju, Flash e outros) com o crédito do mês e o saldo de hoje. As compras pagas com vale descontam sozinhas.'),
    S.vales.length < M.MAX_VALES && h('div', null, h('button', { class: 'bt' + (S.vales.length ? '' : ' pri'), onclick: () => editarVale(app) }, 'Cadastrar vale')));
}

/* ---------- Tela ---------- */
function tela(app, t) {
  const S = st(app), p = app.params;
  if (p.compra) { const c = S.compras.find(x => x.id === p.compra); if (c) return detalheCompra(app, c); }
  if (p.sec === 'ler' || p.qr || p.nota) return telaLer(app, t);
  return [cab(t, h('button', { class: 'bt txt', onclick: () => app.ir('ferramentas') }, 'Todas as ferramentas'), h('button', { class: 'bt pri', onclick: () => app.ir('mercado', { sec: 'ler' }) }, icone('camera'), 'Ler cupom')),
    h('div', { class: 'pilha mc-tela' }, resumoMercado(app), folhaLista(app),
      verDetalhes('mercado', 'Ver o mês, os vales, os preços e as compras', folhaMes(app), folhaVales(app), folhaPrecos(app), folhaCompras(app),
      h('details', { class: 'folha' }, h('summary', null, 'Como funciona'), h('div', { class: 'pilha j' },
        h('p', null, 'Cupom fiscal: o QR code no fim do cupom leva à nota no site da Secretaria da Fazenda do seu estado. A Gaveta lê os itens dessa página, separa por seção e guarda a compra, cifrada como o resto dos seus dados.'),
        h('p', null, 'Preços: comparados só com os seus cupons. A estimativa da lista usa o último preço que você pagou por um item com o mesmo nome.'),
        h('p', null, 'Vales: o saldo parte do valor que você informou, soma o crédito no dia do mês e desconta as compras pagas com o vale. Se divergir do app do vale, corrija o saldo em Editar.')))))];
}
/** Topo do Mercado: o gasto do mês nos cupons e a lista. Sem compras, lista nem vales, não há resumo (a lista vazia convida a começar). */
function resumoMercado(app) {
  const S = st(app); if (!S.compras.length && !S.lista.length && !S.vales.length) return null;
  const ym = hoje().slice(0, 7), m = M.mes(S.compras, ym), orc = S.orcamento, faltam = S.lista.filter(i => !i.feito).length;
  const partes = [orc > 0 && (m.total <= orc ? `Restam ${brl(orc - m.total)} do orçamento.` : `Passou ${brl(m.total - orc)} do orçamento.`),
    !S.lista.length ? 'A lista está vazia.' : faltam ? `Na lista: ${plural(faltam, 'item falta', 'itens faltam')} de ${S.lista.length}.` : `Na lista: ${S.lista.length === 1 ? 'o item já foi pego' : `os ${S.lista.length} itens já foram pegos`}.`];
  return resumoTela({ rotulo: `Mercado em ${mesTxt(ym)}`, valor: brl(m.total), tom: orc > 0 && m.total > orc ? 'neg' : null,
    frase: [`${plural(m.compras, 'compra', 'compras')} com cupom guardado.`, ...partes].filter(Boolean).join(' ') });
}

export const TELAS = { mercado: ['Mercado', tela] };
export const FERR = [['mercado', 'Mercado', 'Lê o cupom fiscal pelo QR code com todos os itens, monta a lista de compras com preço estimado, compara preços entre mercados e controla o saldo do vale-alimentação e do vale-refeição.']];

/** Só quando importa: saldo do vale acabando antes do crédito, ou lista com itens para repor. */
export function avisos(app) {
  const S = app.state.mercado; if (!S) return [];
  const out = [], hj = hoje();
  for (const v of S.vales) { const s = M.saldo(v, hj); if (v.credito && s.valor < v.credito * 0.1 && s.dias > 5 && !s.negativo) out.push([`${v.nome}: restam ${brl(s.valor)} até ${dia(s.prox)}.`, 'Ver vales', () => app.ir('mercado')]); }
  return out.slice(0, 1);
}
export const blocoVisao = () => null;
