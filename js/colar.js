// Colar do banco: cole SMS, notificação, comprovante de Pix ou linhas do extrato, confira e grave como lançamentos.
// O texto fica só na memória desta aba: não vai para a rede nem para o armazenamento do navegador.
import { h, brl, dia, plural, toast, campo, vibra, verDetalhes } from './ui.js';
import { parseMoney } from './parsers.js';
import { SPECIAL, RECEITA, uid } from './state.js';
import { classify, markDuplicates, recategorize } from './finance.js';
import { termo } from './glossario.js';
import * as C from './colar-calc.js';
import { pareceGolpe } from './esquecido-calc.js';
import { conferirNovos, gravarConferidos, quando } from './duplicados.js'; import { procuraParecidos, horaValida, NIVEIS, ORIGENS, origem } from './duplicados-calc.js';

const cab = (t, ...a) => h('div', { class: 'cab' }, h('h1', null, t), a.some(Boolean) && h('div', { class: 'acoes' }, a.filter(Boolean)));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const reais = c => c ? (Math.abs(c) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
const opcoes = (s, v) => [h('optgroup', { label: 'Centros de custo' }, s.centers.map(c => h('option', { value: c.id, selected: c.id === v }, c.name))), h('optgroup', { label: 'Fora dos gastos' }, SPECIAL.map(c => h('option', { value: c.id, selected: c.id === v }, c.name)))];
const passos = (...l) => h('ol', { class: 'passos-num' }, l.map(x => h('li', null, x)));

/** Texto e prévia em edição: só na memória, e só para o cofre que estava aberto (trancar descarta). */
let mem = null;
/** Abre a tela com um texto já colado (do botão +, do Compartilhar ou de outra tela). */
export const abrirColar = (app, texto) => app.ir('colar', texto != null ? { texto: String(texto) } : {});

/** Monta a prévia: conta sugerida, centro de custo pelo classificador e repetidos marcados por conta. */
function preparar(s, texto) {
  const r = C.interpretar(texto);
  const itens = r.itens.map((x, i) => ({ ...x, i, account: C.sugerirConta(s.accounts, x), ...classify(x.desc, x.amount, s.rules), catSugerido: '', escolhido: null }));
  for (const x of itens) x.catSugerido = x.cat;
  return { ...r, itens };
}
function repetidos(s, itens) {
  const porConta = new Map(); for (const x of itens) porConta.set(x.account, [...(porConta.get(x.account) || []), x]);
  for (const [conta, l] of porConta) markDuplicates(s, conta, l).forEach((d, k) => { l[k].dup = d.dup; });
}
const usa = x => x.escolhido ?? !x.dup;

function cartao(app, x, total) {
  const s = app.state, id = k => `colar-${k}-${x.i}`;
  // Barreira de repetidos: o mesmo gasto já lançado à mão, falando, pelo extrato ou em outra conta. A pergunta vem ao tocar em Incluir.
  const nota = h('div', { class: 'pilha j' }), outro = () => x.date && x.amount ? procuraParecidos(s, { id: 'colar-' + x.i, date: x.date, time: horaValida(x.time), desc: x.desc, amount: x.amount, account: x.account, src: 'colar' }).filter(p => p.nivel !== 'certo') : [];
  const notas = () => nota.replaceChildren(...[
    x.dup && h('p', { class: 'nota' }, 'Este lançamento já foi gravado antes nesta conta, por isso veio desmarcado. Marque se for outro gasto igual.'),
    !x.dup && (p => p && h('p', { class: 'nota aviso' }, `${NIVEIS[p.nivel]}: "${p.tx.desc}", ${quando(p.tx)}, ${brl(p.tx.amount)}${p.tx.account && p.tx.account !== 'Manual' ? `, em ${p.tx.account}` : ''} (${ORIGENS[origem(p.tx)].toLowerCase()}). Ao incluir, a Gaveta pergunta se é o mesmo gasto.`))(outro()[0]),
    !x.dataAchada && h('p', { class: 'nota aviso' }, 'Não achei a data no texto, então usei a de hoje. Confira.'),
    !x.reconhecido && h('p', { class: 'nota aviso' }, 'Não reconheci se é entrada ou saída. Confira o tipo.'),
    x.parcelas > 0 && h('p', { class: 'nota' }, `Compra em ${x.parcelas}x: gravo o valor total na data da compra. Para ver as parcelas mês a mês, cadastre também em Cartões e parcelas.`),
  ].filter(Boolean));
  const ok = h('input', { type: 'checkbox', id: id('ok'), checked: usa(x), onchange: e => { x.escolhido = e.target.checked; caixa.classList.toggle('fora', !e.target.checked); total(); } });
  const caixa = h('article', { class: 'colar-item' + (usa(x) ? '' : ' fora') },
    h('div', { class: 'linha' }, h('label', { class: 'marca-linha', for: id('ok') }, ok, h('strong', null, 'Incluir')), h('span', { class: 'chip' }, C.TIPOS[x.tipo] || 'Lançamento'), x.banco && h('span', { class: 'chip' }, x.banco), x.final && h('span', { class: 'chip' }, `final ${x.final}`), h('span', { class: 'empurra num forte ' + (x.amount > 0 ? 'pos' : '') }, (x.amount > 0 ? '+ ' : '− ') + brl(Math.abs(x.amount)))),
    h('div', { class: 'grade' },
      campo('Descrição', h('input', { id: id('desc'), maxlength: 200, value: x.desc, oninput: e => { x.desc = e.target.value; } })),
      campo('Data', h('input', { id: id('data'), type: 'date', value: x.date, onchange: e => { x.date = e.target.value; x.dataAchada = true; repetidos(s, [x]); notas(); } })),
      campo('Hora', h('input', { id: id('hora'), type: 'time', value: x.time || '', onchange: e => { x.time = e.target.value; repetidos(s, [x]); notas(); } }), x.time ? 'Lida do texto.' : 'O texto não trazia a hora. Opcional.'),
      campo('Valor', h('input', { id: id('valor'), inputmode: 'decimal', autocomplete: 'off', value: reais(x.amount), onchange: e => { const v = parseMoney(e.target.value); if (v > 0) { x.amount = Math.sign(x.amount || -1) * v; repetidos(s, [x]); notas(); total(); caixa.querySelector('.num').textContent = (x.amount > 0 ? '+ ' : '− ') + brl(v); } } })),
      campo('Tipo', h('select', { id: id('dir'), value: x.amount > 0 ? 'in' : 'out', onchange: e => { x.amount = (e.target.value === 'in' ? 1 : -1) * Math.abs(x.amount); x.reconhecido = true; if (e.target.value === 'in' && x.cat === 'outros') x.cat = RECEITA; caixa.querySelector('select[id^="colar-cat"]').value = x.cat; repetidos(s, [x]); notas(); total(); caixa.querySelector('.num').textContent = (x.amount > 0 ? '+ ' : '− ') + brl(Math.abs(x.amount)); } }, h('option', { value: 'out' }, 'Saída'), h('option', { value: 'in' }, 'Entrada'))),
      campo(termo('centro-custo', 'Centro de custo'), h('select', { id: id('cat'), onchange: e => { x.cat = e.target.value; x.review = false; } }, opcoes(s, x.cat))),
      campo('Conta', h('input', { id: id('conta'), maxlength: 60, list: 'colar-contas', value: x.account, onchange: e => { x.account = e.target.value.trim() || 'Manual'; x.escolhido = null; repetidos(s, [x]); ok.checked = usa(x); caixa.classList.toggle('fora', !usa(x)); notas(); total(); } }))),
    nota, x.tipo === 'pix-enviado' && x.amount < 0 && h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt txt colar-golpe', onclick: () => app.ir('antigolpe', { modo: 'sos', colar: { date: x.date, time: x.time || '', amount: Math.abs(x.amount) } }) }, 'Foi golpe?')), // atalho do Kit antigolpe
    x.origem && h('details', { class: 'peq' }, h('summary', null, 'Texto lido'), h('p', { class: 'colar-origem mudo' }, x.origem)));
  notas(); return caixa;
}

async function gravar(app, itens) {
  const s = app.state, sel = itens.filter(usa);
  if (!sel.length) throw new Error('Não há lançamentos marcados para incluir.');
  for (const x of sel) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(x.date)) throw new Error(`Confira a data de "${x.desc || 'um lançamento'}".`);
    if (!x.amount) throw new Error(`Informe o valor de "${x.desc || 'um lançamento'}", como 45,90.`);
    if (!x.desc.trim()) throw new Error('Todo lançamento precisa de uma descrição.');
  }
  const novos = sel.map(x => { const time = horaValida(x.time); return { id: uid(), date: x.date, ...(time && { time }), desc: x.desc.trim().slice(0, 300), amount: x.amount, cat: x.amount > 0 && x.cat === 'outros' ? RECEITA : x.cat, account: (x.account || 'Manual').slice(0, 80), fitid: '', importId: '', review: false, manual: true, src: 'colar' }; });
  const r = await conferirNovos(app, novos, { forcar: new Set(novos.filter((n, k) => sel[k].dup && sel[k].escolhido).map(n => n.id)) }); // pergunta antes, se parecer repetido
  gravarConferidos(app, r, { depois: () => {
    sel.forEach((x, k) => { if (x.cat !== x.catSugerido && r.gravar.includes(novos[k])) recategorize(s, novos[k].id, novos[k].cat); }); // aprende a correção para as próximas vezes
    mem = null; app.params = {};
  } });
}

function resultado(app, res) {
  const s = app.state;
  if (!mem?.prev) return res.replaceChildren();
  const r = mem.prev, bt = h('button', { type: 'button', class: 'bt pri', id: 'colar-confirma' }), err = h('div', { role: 'alert' }), resumo = h('p', { 'aria-live': 'polite' });
  const total = () => { const u = r.itens.filter(usa), e = u.filter(x => x.amount > 0).reduce((a, x) => a + x.amount, 0), sd = -u.filter(x => x.amount < 0).reduce((a, x) => a + x.amount, 0);
    resumo.replaceChildren(h('strong', null, plural(u.length, 'lançamento marcado', 'lançamentos marcados')), u.length ? `: ${[sd && `saídas de ${brl(sd)}`, e && `entradas de ${brl(e)}`].filter(Boolean).join(' e ')}.` : '.');
    bt.textContent = u.length ? `Incluir ${plural(u.length, 'lançamento', 'lançamentos')}` : 'Nada para incluir'; bt.disabled = !u.length; };
  bt.addEventListener('click', async () => { err.replaceChildren(); bt.disabled = true; try { await gravar(app, r.itens); } catch (x) { err.replaceChildren(h('p', { class: 'nota erro' }, x.message)); } finally { bt.disabled = false; } });
  if (r.codigo === 'pix' || r.codigo === 'boleto') return res.replaceChildren(folha(r.codigo === 'pix' ? 'Isto é um Pix copia e cola' : 'Isto é um código de boleto',
    h('p', null, r.codigo === 'pix' ? ['O texto é um ', termo('pix-copia-cola', 'Pix copia e cola'), ': um código para pagar alguém, e não o registro de algo que já aconteceu. Por isso ele não vira lançamento aqui.'] : 'Os números são a linha digitável de um boleto: servem para pagar, e não registram algo que já aconteceu. Por isso não viram lançamento aqui.'),
    h('p', { class: 'mudo' }, 'Na tela de boleto e Pix você vê para quem é, o valor e o vencimento antes de pagar no app do banco.'),
    h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt pri', onclick: () => { const codigo = mem.texto; mem = null; app.ir('boleto', { codigo }); } }, 'Abrir a tela de boleto e Pix'))));
  repetidos(s, r.itens);
  // Kit antigolpe: mensagem de "dinheiro esquecido" com link costuma ser golpe. Só avisa, com calma.
  const isca = pareceGolpe(mem.texto) && h('div', { class: 'nota aviso pilha j', id: 'colar-isca' }, h('strong', null, 'Cuidado: esta mensagem tem jeito de golpe.'),
    h('p', null, 'Ela fala de dinheiro a receber e traz um link. Banco, governo e Receita não mandam link assim. Não abra o link; se quiser conferir, entre você mesmo no site oficial.'),
    h('div', null, h('button', { type: 'button', class: 'bt txt', onclick: () => app.ir('antigolpe') }, 'Abrir o Kit antigolpe')));
  const ign = r.ignorados.length > 0 && h('div', { class: 'pilha j' }, r.ignorados.map(g => h('p', { class: 'nota aviso' }, g.motivo, g.origem && h('small', { class: 'colar-origem mudo' }, ` "${g.origem.slice(0, 120)}${g.origem.length > 120 ? '…' : ''}"`))));
  if (!r.itens.length) return res.replaceChildren(...[isca, folha('Nada para incluir', ign || h('p', { class: 'nota aviso' }, 'Não achei valores em reais no texto. Confira se copiou a mensagem inteira, com o valor (por exemplo, R$ 45,90).'))].filter(Boolean));
  total();
  res.replaceChildren(folha(`Confira antes de incluir: ${plural(r.itens.length, 'lançamento encontrado', 'lançamentos encontrados')}`,
    h('p', { class: 'mudo' }, 'Corrija o que precisar. Nada é gravado até você tocar em Incluir. Se mudar o centro de custo, o app aprende para a próxima vez.'),
    h('datalist', { id: 'colar-contas' }, [...new Set(['Manual', ...s.accounts.map(a => a.name)])].map(n => h('option', { value: n }))),
    isca, ign, h('div', { class: 'pilha' }, r.itens.map(x => cartao(app, x, total))), resumo, err, h('div', { class: 'linha' }, bt, h('button', { type: 'button', class: 'bt txt', onclick: () => { mem = null; app.tela(); } }, 'Descartar'))));
}

function guia() {
  return [folha('Como trazer o texto do banco',
    h('h3', null, 'SMS do banco'), passos('Abra o app de Mensagens e encontre o SMS do banco.', 'Toque e segure a mensagem e escolha Copiar. Alguns celulares deixam marcar várias mensagens antes de copiar.', 'Volte aqui, toque e segure o campo de texto e escolha Colar. Ou use o botão Colar da área de transferência.'),
    h('h3', null, 'Notificação do app do banco'), h('p', null, 'A maioria dos celulares não deixa copiar o texto direto da notificação. Toque nela para abrir o app do banco e, no comprovante ou no extrato, use a opção de copiar o texto, quando houver.'),
    h('p', { class: 'mudo peq' }, 'Em alguns Android, a tela de apps recentes ou o Circule para Pesquisar deixam selecionar e copiar o texto que aparece em qualquer tela, inclusive no app do banco.'),
    h('h3', null, 'Linhas do extrato'), h('p', null, ['No app ou no site do banco, selecione as linhas do ', termo('extrato', 'extrato'), ', copie e cole aqui. Cada linha com valor vira um lançamento. As linhas de saldo são ignoradas.'])),
  folha('Compartilhar direto para a Gaveta',
    passos('Instale a Gaveta na tela inicial: no Chrome do Android, abra o menu de três pontos e toque em Instalar app ou Adicionar à tela inicial.', 'No app do banco ou de Mensagens, toque em Compartilhar e escolha Gaveta.', 'Entre com a sua senha. O texto chega nesta tela para você conferir.'),
    h('p', { class: 'nota' }, 'A opção Gaveta só aparece no menu Compartilhar quando o app está instalado na tela inicial do Android. Se o banco compartilhar o comprovante como imagem ou PDF, a Gaveta não consegue ler; nesse caso, copie o texto.'),
    h('p', { class: 'mudo peq' }, 'Atalhos: toque e segure o ícone da Gaveta na tela inicial para ver Nova saída, Colar do banco e Lançar falando.'))];
}

function colar(app, t) {
  const s = app.state;
  if (app.params.texto != null) { mem = { st: s, texto: String(app.params.texto).slice(0, C.MAX_TEXTO) }; mem.prev = preparar(s, mem.texto); delete app.params.texto; }
  if (mem && mem.st !== s) mem = null;
  const res = h('div', { class: 'pilha', id: 'colar-resultado' });
  const campoTexto = h('textarea', { id: 'colar-texto', rows: 7, maxlength: C.MAX_TEXTO, spellcheck: 'false', autocomplete: 'off', value: mem?.texto || '', 'aria-describedby': 'colar-priv',
    placeholder: 'Ex.: Compra de R$ 45,90 APROVADA em PADARIA para o cartão com final 1234.', oninput: e => { mem = { st: s, texto: e.target.value, prev: mem?.prev }; } });
  const ler = () => { const texto = campoTexto.value; if (!texto.trim()) { toast('Cole um texto do banco primeiro.', true); campoTexto.focus(); return; } mem = { st: s, texto, prev: preparar(s, texto) }; resultado(app, res); res.scrollIntoView?.({ behavior: 'smooth', block: 'start' }); };
  const daArea = async () => { try { const tx = await navigator.clipboard.readText(); if (!tx.trim()) return toast('A área de transferência está vazia. Copie o texto no app do banco primeiro.', true); campoTexto.value = tx.slice(0, C.MAX_TEXTO); ler(); } catch { toast('O navegador não deixou ler a área de transferência. Toque e segure o campo e escolha Colar.', true); } };
  const out = [cab(t), h('div', { class: 'pilha' },
    folha(null, h('p', { class: 'frase' }, 'Cole aqui o texto que o banco mandou.'),
      campo('Texto do banco', campoTexto),
      h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt pri', id: 'colar-ler', onclick: ler }, 'Ler texto'), navigator.clipboard?.readText && h('button', { type: 'button', class: 'bt', onclick: daArea }, 'Colar da área de transferência'), h('button', { type: 'button', class: 'bt txt', onclick: () => { mem = null; campoTexto.value = ''; res.replaceChildren(); campoTexto.focus(); } }, 'Limpar')),
      h('p', { class: 'nota peq', id: 'colar-priv' }, 'O texto é lido aqui no aparelho e não é enviado para lugar nenhum. Ele também não fica guardado: só os lançamentos que você confirmar são gravados, cifrados, no seu cofre.')),
    res, verDetalhes('colar', 'Como trazer o texto do banco',
      h('p', { class: 'mudo' }, 'Serve para SMS de compra, notificação, comprovante de Pix ou linhas copiadas do extrato. Pode colar vários de uma vez: o app separa cada lançamento e mostra tudo para você conferir.'),
      guia()))];
  resultado(app, res);
  return out;
}

export const TELAS = { colar: ['Colar do banco', colar] };
export const FERR = [['colar', 'Colar do banco', 'Cole o SMS, a notificação, o comprovante de Pix ou as linhas do extrato, e o app monta os lançamentos para você conferir.']];
export function avisos() { return []; }
export function blocoVisao() { return null; }
