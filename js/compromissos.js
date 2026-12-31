// Contas e automáticos: as contas a vencer e os lançamentos automáticos numa lista só, pela próxima data, com um formulário só (Novo compromisso).
// Usa os dados que já existem (state.bills e state.recur.rules): nada muda de lugar. Cartões e parcelas ficam como um modo desta tela.
import { h, brl, dia, plural, toast, campo, janela, confirmar, resumoTela, verDetalhes } from './ui.js';
import { seletorModos, modoAtual, embutir } from './fusao.js';
import { parseMoney } from './parsers.js';
import { SPECIAL, RECEITA, uid } from './state.js';
import { linkAgenda, hojeLocal } from './plano.js';
import * as RC from './recorrentes-calc.js';
import * as K from './compromissos-calc.js';
import { editarConta, QUANDO, marcarPaga, desfazerPaga, avisoCelular } from './dia.js';
import { abrirNovaRegra, autoLanca, notaAuto, prontosFolha, previsaoFolha, loteFolha, comoFunciona, exemplosFolha, introRegras } from './recorrentes.js';
import { abrirLeitor } from './boleto.js';
import { telaCartoes } from './cartoes.js';

const cab = (t, ...a) => h('div', { class: 'cab' }, h('h1', null, t), a.some(Boolean) && h('div', { class: 'acoes' }, a.filter(Boolean)));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const sinal = c => (c > 0 ? '+ ' : '− ') + brl(Math.abs(c));
const mesCurto = iso => new Date(iso + 'T12:00').toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
const nomeCentro = (s, id) => [...s.centers, ...SPECIAL].find(c => c.id === id)?.name || 'Outros';
const nomeConta = a => !a || a === 'Manual' ? 'Lançamento manual' : a;
const radio = (name, value, atual, texto, dica) => h('label', null, h('input', { type: 'radio', name, value, checked: value === atual }), dica ? h('span', null, h('strong', null, texto), h('br'), h('small', { class: 'mudo' }, dica)) : texto);
const mostra = (el, sim) => { el.hidden = !sim; el.style.display = sim ? '' : 'none'; }; // .campo usa display:grid, que venceria o hidden
const VER = 6; // compromissos à vista antes do "Ver detalhes"

export const MODOS = [['lista', 'Contas e automáticos'], ['cartoes', 'Cartões e parcelas']];

/* ---------- Formulário único: Novo compromisso ---------- */
/** `inicial`: 'avisar' (conta a vencer) ou 'lancar' (lançamento automático todo mês). */
export function novoCompromisso(app, inicial = 'avisar') {
  const s = app.state, hj = hojeLocal();
  const selCat = h('select', { name: 'cat' }, h('option', { value: '' }, 'Nenhum'), h('optgroup', { label: 'Centros de custo' }, s.centers.map(c => h('option', { value: c.id }, c.name))), h('optgroup', { label: 'Fora dos gastos' }, SPECIAL.map(c => h('option', { value: c.id }, c.name))));
  const campoDia = campo('Dia do mês', h('input', { name: 'dia', inputmode: 'numeric', autocomplete: 'off', placeholder: '10' }), 'Nos meses que não têm esse dia, vale o último dia do mês.');
  const campoData = campo('Data do vencimento', h('input', { name: 'data', type: 'date' }));
  const repete = h('fieldset', { class: 'comp-repete' }, h('legend', null, 'Repete?'), h('div', { class: 'opcoes', onchange: () => ajusta() }, radio('repete', 'mensal', 'mensal', 'Todo mês, como aluguel, luz e internet'), radio('repete', 'unica', 'mensal', 'Uma vez só, como IPVA ou um boleto')));
  const dir = h('fieldset', { class: 'comp-lancar' }, h('legend', null, 'Entra ou sai?'), h('div', { class: 'opcoes', onchange: e => { if (e.target.name !== 'dir') return; if (e.target.value === 'in' && (!selCat.value || selCat.value === 'outros')) selCat.value = RECEITA; if (e.target.value === 'out' && selCat.value === RECEITA) selCat.value = ''; } },
    radio('dir', 'out', 'out', 'Sai dinheiro: uma conta, um gasto fixo'), radio('dir', 'in', 'out', 'Entra dinheiro: salário, aluguel que você recebe, pensão')));
  const conta = campo('Conta', h('select', { name: 'conta' }, h('option', { value: '' }, 'Lançamento manual'), s.accounts.map(a => h('option', { value: a.name }, a.name + (a.type === 'cartao' ? ' (cartão)' : '')))), 'Em qual conta ou cartão ele aparece. Se não souber, deixe Lançamento manual.');
  const auto = h('label', { class: 'marca-linha comp-lancar' }, h('input', { type: 'checkbox', name: 'auto' }), h('span', null, h('strong', null, 'Lançar sem perguntar'), h('br'), h('small', { class: 'mudo' }, 'Na data, o lançamento entra assim que você abrir o app nesta tela. Sem marcar, ele fica pronto e espera um toque seu. Marque só para valores que não mudam, como aluguel e mensalidades.')));
  const dicaValor = h('small', { class: 'mudo peq' });
  const mais = h('div', { class: 'linha comp-lancar' },
    h('button', { type: 'button', class: 'bt txt', id: 'comp-mais', onclick: e => { const f = new FormData(e.target.closest('form')), v = parseMoney(String(f.get('v') || '')) || 1; e.target.closest('dialog').close(); abrirNovaRegra(app, { desc: String(f.get('n') || '').trim(), amount: f.get('dir') === 'in' ? v : -v, cat: f.get('cat') || undefined, day: +f.get('dia') || undefined }); } }, 'Mais opções: toda semana, todo ano, dia útil ou data para acabar'),
    h('button', { type: 'button', class: 'bt txt', id: 'comp-parcelada', onclick: e => { e.target.closest('dialog').close(); abrirNovaRegra(app, { parc: true }); } }, 'Compra parcelada'));
  const qual = h('fieldset', null, h('legend', null, 'O que a Gaveta faz?'), h('div', { class: 'opcoes', onchange: () => ajusta() },
    radio('modo', 'avisar', inicial, 'Só me avisar', 'Conta a vencer: a Gaveta avisa antes de vencer e você marca como paga.'),
    radio('modo', 'lancar', inicial, 'Lançar sozinho todo mês', 'Lançamento automático: na data, o lançamento entra nos seus lançamentos, como salário ou aluguel.')));
  const corpo = h('div', { class: 'pilha comp-form' }, qual,
    campo('Nome', h('input', { name: 'n', required: true, maxlength: 60, placeholder: 'Ex.: Conta de luz' })), dir,
    h('div', { class: 'grade' }, campo('Valor', h('input', { name: 'v', inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00' }), dicaValor), campo('Centro de custo', selCat)),
    repete, h('div', { class: 'grade' }, campoDia, campoData), h('div', { class: 'grade comp-lancar' }, conta), auto, mais);
  function ajusta() {
    const lanca = corpo.querySelector('input[name=modo]:checked')?.value === 'lancar', unica = !lanca && corpo.querySelector('input[name=repete]:checked')?.value === 'unica';
    for (const el of corpo.querySelectorAll('.comp-lancar')) mostra(el, lanca);
    mostra(repete, !lanca); mostra(campoDia, !unica); mostra(campoData, unica);
    dicaValor.textContent = lanca ? 'Se muda um pouco todo mês, use o valor de costume.' : 'Opcional. Deixe em branco se muda todo mês.';
  }
  ajusta();
  return janela('Novo compromisso', corpo, { ok: 'Incluir', onOk: f => {
    const vt = String(f.get('v') || '').trim(), valor = vt ? parseMoney(vt) : null;
    const r = K.novoCompromisso({ modo: f.get('modo'), nome: f.get('n'), valor: vt ? (valor == null ? -1 : valor) : null, dir: f.get('dir'), cat: f.get('cat'), repete: f.get('repete'), dia: f.get('dia'), data: f.get('data'), conta: f.get('conta'), auto: f.get('auto') === 'on' },
      { hoje: hj, centros: s.centers, especiais: SPECIAL, receita: RECEITA, id: uid() });
    if (r.tipo === 'conta') {
      if (s.bills.length >= 100) throw new Error('O limite é de 100 contas.');
      s.bills.push(r.conta); app.salvar(); toast(`${r.conta.name} incluída. A Gaveta avisa antes de vencer.`);
      return;
    }
    if (s.recur.rules.length >= RC.MAX_REGRAS) throw new Error(`O limite é de ${RC.MAX_REGRAS} regras.`);
    s.recur.rules.push(r.regra);
    const prontas = RC.prontos(s, hj).filter(i => i.rule === r.regra.id).length;
    app.salvar();
    if (r.regra.auto && prontas) return; // a tela já lançou e avisou
    toast(prontas ? `Lançamento automático criado. ${plural(prontas, 'data já chegou e está pronta', 'datas já chegaram e estão prontas')} para lançar.` : `Lançamento automático criado. A próxima data é ${dia(RC.proxima(r.regra, hj))}.`);
  } });
}

/* ---------- Lista única ---------- */
function itemConta(app, x) {
  const s = app.state, v = x.v, b = v.bill;
  return h('li', { class: 'comp-item conta ' + v.estado, 'data-tipo': 'conta', 'data-data': x.data },
    h('div', { class: 'comp-linha' }, h('span', { class: 'data-caixa', 'aria-hidden': 'true' }, h('b', null, x.data.slice(8)), h('small', null, mesCurto(x.data))),
      h('span', { class: 'linha-txt' }, h('strong', null, b.name), h('span', { class: 'comp-chips' }, h('span', { class: 'chip comp-avisa' }, 'Só avisa'), h('span', { class: 'chip ' + v.estado }, QUANDO[v.estado](v)))),
      b.amount > 0 && h('span', { class: 'num forte comp-valor' }, brl(b.amount))),
    b.cat && h('p', { class: 'mudo peq' }, `${b.kind === 'mensal' ? `Todo mês, dia ${b.day}` : 'Uma vez só'} · ${nomeCentro(s, b.cat)}.`),
    h('div', { class: 'linha acoes-conta' },
      v.estado !== 'paga' ? h('button', { class: 'bt', onclick: () => marcarPaga(app, v) }, 'Marcar como paga') : h('button', { class: 'bt txt', onclick: () => desfazerPaga(app, b) }, 'Desfazer pagamento'),
      h('a', { class: 'bt txt', href: linkAgenda(b, v.due), target: '_blank', rel: 'noopener noreferrer' }, 'Lembrete na agenda'),
      h('button', { class: 'bt txt', 'aria-label': `Editar ${b.name}`, onclick: () => editarConta(app, b) }, 'Editar'),
      h('button', { class: 'bt txt perigo', 'aria-label': `Excluir ${b.name}`, onclick: async () => { if (await confirmar(`Excluir ${b.name}`, 'A conta sai da lista. Seus lançamentos não mudam.', 'Excluir')) { s.bills = s.bills.filter(c => c !== b); app.salvar(); } } }, 'Excluir')));
}
function itemRegra(app, x, hj) {
  const s = app.state, r = x.regra, prox = x.data || RC.proxima(r, hj);
  return h('li', { class: 'comp-item regra ' + (x.estado || ''), 'data-tipo': 'regra', 'data-data': prox || null },
    h('div', { class: 'comp-linha' }, prox ? h('span', { class: 'data-caixa', 'aria-hidden': 'true' }, h('b', null, prox.slice(8)), h('small', null, mesCurto(prox))) : h('span', { class: 'data-caixa vazia', 'aria-hidden': 'true' }, h('b', null, '–')),
      h('span', { class: 'linha-txt' }, h('strong', null, r.desc), h('span', { class: 'comp-chips' }, h('span', { class: 'chip comp-lanca' }, r.auto ? 'Lança sozinho' : 'Lança com um toque'), r.parc > 0 && h('span', { class: 'chip' }, 'Parcelada'))),
      h('span', { class: 'num forte comp-valor ' + (r.amount > 0 ? 'pos' : '') }, sinal(r.amount), h('small', { class: 'mudo' }, r.freq === 'semanal' ? ' por semana' : r.freq === 'anual' ? ' por ano' : ' por mês'))),
    h('p', { class: 'mudo peq' }, `${RC.descreve(r)} ${nomeConta(r.account)} · ${nomeCentro(s, r.cat)}.`),
    h('p', { class: 'peq' }, prox ? `Próxima: ${dia(prox)}.` : 'Terminou: não há mais datas.'),
    h('div', { class: 'linha rec-acoes' }, h('button', { class: 'bt txt', 'aria-label': `Editar ${r.desc}`, onclick: () => abrirNovaRegra(app, r) }, 'Editar'),
      h('button', { class: 'bt txt perigo', 'aria-label': `Excluir ${r.desc}`, onclick: async () => { if (await confirmar(`Excluir ${r.desc}`, 'A regra para de gerar lançamentos. O que já foi lançado continua nos seus lançamentos.', 'Excluir')) { RC.excluirRegra(s, r.id); app.salvar(); toast('Regra excluída.'); } } }, 'Excluir')));
}
const item = (app, x, hj) => x.tipo === 'conta' ? itemConta(app, x) : itemRegra(app, x, hj);

function lista(app, t, nav) {
  autoLanca(app); // regras com "lançar sem perguntar" entram ao abrir a tela, como em Lançamentos automáticos
  const s = app.state, hj = hojeLocal(), { itens, terminadas } = K.lista(s, hj), rs = K.resumo(itens, hj), nProntos = RC.prontos(s, hj).length;
  const novo = (m = 'avisar') => () => novoCompromisso(app, m);
  const detalhes = () => verDetalhes('compromissos', 'Ver a previsão, o último lote, os exemplos e como funciona',
    introRegras(), !nProntos && prontosFolha(app, hj), previsaoFolha(app, hj), loteFolha(app), exemplosFolha(app),
    folha('Como receber o aviso no celular', avisoCelular()), comoFunciona());
  if (!itens.length && !terminadas.length) return [cab(t), nav, h('div', { class: 'pilha compromissos' },
    folha(null, h('div', { class: 'vazio' }, h('p', null, 'Cadastre as contas que vencem e o que se repete todo mês, como aluguel, luz, internet e salário. A Gaveta avisa antes de vencer ou lança sozinha na data.'),
      h('div', { class: 'linha' }, h('button', { class: 'bt pri', id: 'comp-novo', onclick: novo() }, 'Novo compromisso'), h('button', { class: 'bt', onclick: () => abrirLeitor(app) }, 'Ler boleto ou Pix')))),
    detalhes())];
  const p = rs.proximo;
  const frase = [
    p ? `Próximo: ${p.nome}${p.valor ? ` (${p.tipo === 'regra' ? sinal(p.valor) : brl(Math.abs(p.valor))})` : ''}, ${p.tipo === 'conta' ? QUANDO[p.estado](p.v).toLowerCase() : `em ${dia(p.data)}`}.` : 'Nada em aberto por agora.',
    rs.entra > 0 && ` Entra ${brl(rs.entra)} pelos lançamentos automáticos.`,
    rs.semValor && ' Há conta sem valor definido nesse total.',
    nProntos > 0 && ` ${plural(nProntos, 'lançamento espera', 'lançamentos esperam')} você conferir.`].filter(Boolean).join('');
  const topo = resumoTela({ rotulo: rs.atrasadas ? 'Atrasadas e o que sai em 7 dias' : 'Sai nos próximos 7 dias', valor: brl(rs.sai), tom: rs.atrasadas || rs.hoje ? 'neg' : rs.semana || nProntos ? 'acc' : 'pos', frase,
    acoes: [['Novo compromisso', novo(), 'pri'], ['Ler boleto ou Pix', () => abrirLeitor(app)]] });
  const atencao = rs.atrasadas + rs.hoje;
  return [cab(t), nav, topo, h('div', { class: 'pilha compromissos' },
    notaAuto(app),
    atencao > 0 && h('p', { class: 'nota aviso' }, `${plural(atencao, 'conta precisa', 'contas precisam')} de atenção hoje.`),
    nProntos > 0 && prontosFolha(app, hj),
    folha(`Seus compromissos (${itens.length})`,
      h('p', { class: 'mudo peq' }, `${plural(rs.contas, 'conta a vencer', 'contas a vencer')} e ${plural(rs.regras, 'lançamento automático', 'lançamentos automáticos')}, pela próxima data. Regras: ${s.recur.rules.length} de ${RC.MAX_REGRAS}.`),
      h('ul', { class: 'pilha j comp-lista' }, itens.slice(0, VER).map(x => item(app, x, hj))),
      itens.length > VER && verDetalhes('compromissos-lista', `Ver mais ${plural(itens.length - VER, 'compromisso', 'compromissos')}`, h('ul', { class: 'pilha j comp-lista' }, itens.slice(VER).map(x => item(app, x, hj)))),
      h('div', { class: 'linha' }, h('button', { class: 'bt', id: 'comp-novo-lancar', onclick: novo('lancar') }, 'Novo lançamento automático'), h('button', { class: 'bt txt', onclick: () => abrirNovaRegra(app, { parc: true }) }, 'Nova compra parcelada'))),
    terminadas.length > 0 && h('details', { class: 'folha' }, h('summary', null, `Regras que já terminaram (${terminadas.length})`), h('ul', { class: 'pilha j comp-lista' }, terminadas.map(r => itemRegra(app, { regra: r, data: '' }, hj)))),
    detalhes())];
}

/* ---------- Tela ---------- */
function tela(app, t) {
  const modo = modoAtual(app, MODOS, 'lista'), nav = seletorModos(app, 'compromissos', MODOS, modo, 'Escolha o que ver');
  if (modo === 'cartoes') return [cab(t), nav, ...embutir(app, (a, tt) => telaCartoes(a, tt, { tela: 'compromissos', params: { modo: 'cartoes' } }))];
  return lista(app, t, nav);
}

export const TELAS = { compromissos: ['Contas e automáticos', tela] };
export function avisos() { return []; }
export function blocoVisao() { return null; }
