// Tela "Mesada dos filhos": o banco de mentira da família. Cada criança por apelido, com potes (gastar, guardar, doar), metas,
// juros dos pais opcionais, extrato e a tela "Mostrar para a criança", que só sai com o PIN ou uma pergunta para adultos.
// Nenhum dinheiro de verdade passa por aqui; a Gaveta não cria conta, login nem aparelho para a criança.
import { h, brl, dia, plural, toast, campo, janela, confirmar, resumoTela, verDetalhes } from './ui.js';
import { parseMoney } from './parsers.js';
import { taxaAtual } from './taxas.js';
import { cfg as cfgTrava } from './trava.js';
import { confereHash } from './trava-calc.js';
import * as C from './mesada-calc.js';

const TELA = 'mesada';
const cab = t => h('div', { class: 'cab' }, h('h1', null, t));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const reais = c => c ? (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
const dinheiro = (name, c, p = {}) => h('input', { name, inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', value: reais(c), ...p });
const lerValor = (v, rotulo, obrig = false) => { const s = String(v ?? '').trim(); if (!s) { if (obrig) throw new Error(`${rotulo}: informe o valor.`); return 0; } const n = parseMoney(s); if (n == null || n < 0) throw new Error(`${rotulo}: informe um valor como 7,00.`); if (obrig && !n) throw new Error(`${rotulo}: informe o valor.`); return n; };
const hoje = () => C.hojeLocal();
const explica = (titulo, ...ps) => h('details', { class: 'ms-explica' }, h('summary', null, titulo), h('div', { class: 'pilha j' }, ps.map(p => typeof p === 'string' ? h('p', null, p) : p)));
const M = app => { const m = app.state.mesada; return m && Array.isArray(m.filhos) ? m : (app.state.mesada = C.normaliza({ mesada: m }).mesada); };
const DICAS = ['Guardar um pouco toda vez faz o dinheiro virar algo maior.', 'Antes de comprar, pergunte: eu preciso disso ou só quero agora?', 'Esperar um dia antes de comprar ajuda a escolher melhor.',
  'Comparar preços faz o dinheiro render mais.', 'Quando o pote de gastar esvazia, a gente espera a próxima mesada.', 'Uma meta grande se alcança com passos pequenos.', 'Doar é usar o dinheiro para ajudar alguém.'];
const COR_POTE = { gastar: 'k', guardar: 'o', doar: 's' };
let selecionado = '', crianca = '';

/* ---------- Texto do plano ---------- */
export function textoPlano(f) {
  if (f.freq === 'nenhuma' || !f.valor) return 'sem mesada combinada (cofrinho e metas)';
  return f.freq === 'semanal' ? `${brl(f.valor)} ${f.dia % 6 === 0 ? 'todo' : 'toda'} ${C.DIAS_SEMANA[f.dia].replace('-feira', '')}` : `${brl(f.valor)} todo dia ${f.dia}${f.dia > 28 ? ' (ou o último dia do mês)' : ''}`;
}
const potesTexto = f => C.POTES.filter(k => f.potes[k] > 0).map(k => `${f.potes[k]}% ${C.NOME_POTE[k].toLowerCase()}`).join(', ');

/* ---------- Lançar e desfazer ---------- */
/** Grava os movimentos; com "lançar no extrato" ligado, o dinheiro que sai de verdade vira um lançamento do adulto. Toast com Desfazer. */
function registra(app, f, rs, tipo, msg) {
  const s = app.state, m = M(app), lista = (Array.isArray(rs) ? rs : [rs]).filter(Boolean);
  if (!lista.length) { toast('Isso já foi lançado.'); app.tela(); return; }
  if (m.lancar && ['mesada', 'extra', 'juros', 'adiant'].includes(tipo)) for (const r of lista) { const t = C.lancamento(s, f, r, tipo, r.movs[0]?.data || hoje()); if (t) s.tx.push(t); }
  app.salvar();
  toast(msg, false, { rotulo: 'Desfazer', fn: () => { for (const r of lista) { const ids = new Set(C.desfazer(f, r.grupo)); if (ids.size) s.tx = s.tx.filter(t => !ids.has(t.id)); } app.salvar(); } });
}
function pagarOc(app, f, o) { registra(app, f, C.pagar(f, o, { data: o.data }), 'mesada', `Mesada de ${f.apelido} lançada no extrato de mentira.`); }

/* ---------- Editar a criança ---------- */
function editarFilho(app, f) {
  const m = M(app), novo = !f, base = f || C.novoFilho({ apelido: 'x', idade: 8 }, hoje());
  let mexeu = !novo;
  const apelido = h('input', { name: 'apelido', id: 'ms-apelido', maxlength: 20, autocomplete: 'off', required: true, value: f?.apelido || '', placeholder: 'Ex.: Lulu' });
  const idade = h('input', { name: 'idade', id: 'ms-idade', type: 'number', inputmode: 'numeric', min: 3, max: 17, step: 1, required: true, value: f ? String(C.idadeAtual(f, hoje())) : '' });
  const freq = h('select', { name: 'freq', id: 'ms-freq', value: base.freq }, Object.entries(C.FREQS).map(([k, n]) => h('option', { value: k }, n)));
  const valor = dinheiro('valor', base.valor, { id: 'ms-valor' }), diaSel = h('select', { name: 'dia', id: 'ms-dia' }), sug = h('p', { class: 'nota peq', 'aria-live': 'polite' });
  const potes = C.POTES.map(k => [k, h('input', { name: 'p_' + k, id: 'ms-p-' + k, type: 'number', inputmode: 'numeric', min: 0, max: 100, step: 1, value: String(base.potes[k]) })]);
  const somaPotes = h('p', { class: 'mudo peq', 'aria-live': 'polite' });
  const emojis = h('fieldset', null, h('legend', null, 'Um desenho para a criança reconhecer'), h('div', { class: 'ms-emojis' }, C.EMOJIS.map((e, i) => h('label', { class: 'ms-emoji-op' },
    h('input', { type: 'radio', name: 'emoji', value: e, checked: (f?.emoji || C.EMOJIS[0]) === e, 'aria-label': `Desenho ${i + 1}` }), h('span', { 'aria-hidden': 'true' }, e)))));
  const dias = () => { const v = freq.value === 'semanal' ? Array.from({ length: 7 }, (_, i) => [i, C.DIAS_SEMANA[i]]) : Array.from({ length: 31 }, (_, i) => [i + 1, `Dia ${i + 1}${i + 1 > 28 ? ' (ou o último dia do mês)' : ''}`]);
    const atual = base.freq === freq.value ? base.dia : C.sugestao(+idade.value || 8).dia; diaSel.replaceChildren(...v.map(([k, n]) => h('option', { value: String(k) }, n))); diaSel.value = String(v.some(([k]) => k === atual) ? atual : v[0][0]);
    diaSel.disabled = freq.value === 'nenhuma'; valor.disabled = freq.value === 'nenhuma'; };
  const sugere = () => {
    const n = +idade.value, s = C.sugestao(n);
    if (!(n >= 3 && n <= 17)) { sug.textContent = 'A idade vai de 3 a 17 anos. O app usa só a idade, nunca a data de nascimento.'; return; }
    if (!mexeu) { freq.value = s.freq; valor.value = reais(s.valor); base.freq = s.freq; base.dia = s.dia; dias(); }
    sug.textContent = `${s.texto} ${C.AVISO_VALOR}${n >= 12 && freq.value === 'semanal' ? ' A partir dos 12 anos, uma mesada mensal ajuda a planejar o mês inteiro. Se quiser, mude para Todo mês.' : ''}`;
  };
  const conta = () => { const t = potes.reduce((a, [, el]) => a + (+el.value || 0), 0); somaPotes.textContent = t === 100 ? 'Os potes somam 100%.' : `Os potes somam ${t}%. Precisam somar 100%.`; somaPotes.className = 'peq ' + (t === 100 ? 'mudo' : 'nota aviso'); };
  idade.addEventListener('input', sugere); freq.addEventListener('change', () => { mexeu = true; dias(); sugere(); }); valor.addEventListener('input', () => { mexeu = true; });
  potes.forEach(([, el]) => el.addEventListener('input', conta)); dias(); sugere(); conta();
  return janela(novo ? 'Incluir criança' : `Editar ${f.apelido}`, h('div', { class: 'pilha' },
    campo('Apelido', apelido, 'Só o apelido, como a família chama. Não use nome completo.'), emojis,
    campo('Idade', idade, 'Só a idade. A Gaveta não pede data de nascimento, escola nem foto.'),
    h('div', { class: 'grade' }, campo('Frequência', freq), campo('Valor', valor), campo('Dia', diaSel)), sug,
    !novo && h('p', { class: 'mudo peq' }, 'Mudar o valor, a frequência ou o dia vale de hoje em diante. O que já foi pago continua como estava.'),
    h('fieldset', null, h('legend', null, 'Como a mesada se divide nos potes'), h('div', { class: 'grade' }, potes.map(([k, el]) => campo(`${C.NOME_POTE[k]} (%)`, el))), somaPotes,
      h('p', { class: 'mudo peq' }, 'O comum é metade para gastar e metade para guardar. O pote doar é opcional: deixe 0 para não usar.')),
    app.session.active && h('p', { class: 'nota peq' }, 'Todos os membros deste grupo verão a mesada, os potes e o extrato da criança.')),
    { ok: novo ? 'Incluir' : 'Salvar', onOk: fd => {
      const ps = Object.fromEntries(potes.map(([k, el]) => [k, Number(el.value || 0)]));
      const x = { apelido: String(fd.get('apelido') || '').trim(), idade: Number(fd.get('idade')), freq: String(freq.value), valor: freq.value === 'nenhuma' ? 0 : lerValor(valor.value, 'Valor'), dia: Number(diaSel.value), potes: ps, emoji: String(fd.get('emoji') || C.EMOJIS[0]) };
      C.confereFilho(x);
      if (m.filhos.some(y => y !== f && y.apelido.toLowerCase() === x.apelido.toLowerCase())) throw new Error('Já existe uma criança com esse apelido.');
      if (novo) { if (m.filhos.length >= C.MAX_FILHOS) throw new Error(`O limite é de ${C.MAX_FILHOS} crianças.`); const n = C.novoFilho(x, hoje()); m.filhos.push(n); selecionado = n.id; }
      else { if (x.idade !== C.idadeAtual(f, hoje())) { f.idade = x.idade; f.idadeEm = hoje().slice(0, 7); } f.apelido = x.apelido; f.emoji = C.EMOJIS.includes(x.emoji) ? x.emoji : f.emoji; f.potes = ps; C.mudaPlano(f, x, hoje()); }
      app.salvar(); toast(novo ? `${x.apelido} entrou na mesada.` : 'Mesada atualizada.');
    } });
}
async function excluirFilho(app, f) {
  if (!await confirmar(`Excluir ${f.apelido}`, `Apaga ${f.apelido} e todo o extrato de mentira, as metas e os potes. Os lançamentos que já foram para o seu extrato continuam lá. Cópias de segurança antigas (no aparelho, na nuvem ou no Google Drive) ainda têm esses dados até serem trocadas por uma nova.`, 'Excluir')) return;
  C.excluir(M(app), f.id); if (selecionado === f.id) selecionado = ''; app.salvar(); toast(`${f.apelido} saiu da mesada.`);
}

/* ---------- Movimentos ---------- */
const campoData = () => h('input', { type: 'date', name: 'data', required: true, value: hoje(), max: hoje() });
const lerData = fd => { const d = String(fd.get('data') || ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error('Informe a data.'); return d; };
const potesDe = (f, extra = []) => [...C.POTES.filter(k => f.potes[k] > 0 || C.saldos(f)[k] > 0), ...extra];
async function gastou(app, f) {
  let pedido = null;
  await janela(`${f.apelido} gastou`, h('div', { class: 'pilha' },
    h('div', { class: 'grade' }, campo('Valor', dinheiro('valor', 0, { id: 'ms-mov-valor', required: true })), campo('Data', campoData())),
    campo('Com o quê? (opcional)', h('input', { name: 'desc', id: 'ms-mov-desc', maxlength: 60, autocomplete: 'off', placeholder: 'Ex.: figurinhas' })),
    campo('De qual pote', h('select', { name: 'pote', id: 'ms-mov-pote' }, potesDe(f).map(k => h('option', { value: k }, C.NOME_POTE[k]))))),
    { ok: 'Lançar gasto', onOk: fd => {
      const valor = lerValor(fd.get('valor'), 'Valor', true), pote = String(fd.get('pote') || 'gastar'), x = { valor, pote, desc: String(fd.get('desc') || ''), data: lerData(fd) };
      try { registra(app, f, C.gastar(f, x), 'gasto', `Gasto de ${brl(valor)} lançado.`); }
      catch (e) { if (e.falta && pote === 'gastar' && C.podeAdiantar(f) >= e.falta) { pedido = { ...x, falta: e.falta }; return; } throw e; }
    } });
  if (!pedido) return;
  const tem = C.saldos(f).gastar;
  if (!await confirmar(`Falta ${brl(pedido.falta)}`, `O pote gastar tem ${brl(tem)}. Quer adiantar ${brl(pedido.falta)}? O adiantamento é descontado da próxima mesada.`, `Adiantar ${brl(pedido.falta)}`, false)) return;
  const a = C.adiantar(f, { valor: pedido.falta, data: pedido.data }), g = C.gastar(f, pedido);
  registra(app, f, [a, g], 'adiant', `Adiantamento de ${brl(pedido.falta)} e gasto lançados.`);
}
function guardou(app, f) {
  const ps = potesDe(f);
  return janela(`${f.apelido} guardou`, h('div', { class: 'pilha' }, h('p', { class: 'mudo' }, 'Passa dinheiro de um pote para outro, como do gastar para o guardar.'),
    h('div', { class: 'grade' }, campo('Valor', dinheiro('valor', 0, { id: 'ms-mov-valor', required: true })), campo('Data', campoData())),
    h('div', { class: 'grade' }, campo('Sai do pote', h('select', { name: 'de', value: 'gastar' }, ps.map(k => h('option', { value: k }, C.NOME_POTE[k])))), campo('Vai para o pote', h('select', { name: 'para', value: 'guardar' }, C.POTES.map(k => h('option', { value: k }, C.NOME_POTE[k])))))),
    { ok: 'Guardar', onOk: fd => { const valor = lerValor(fd.get('valor'), 'Valor', true); registra(app, f, C.guardar(f, { valor, de: String(fd.get('de')), para: String(fd.get('para')), data: lerData(fd) }), 'guardou', `${brl(valor)} guardado.`); } });
}
function ganhou(app, f) {
  const valor = dinheiro('valor', 0, { id: 'ms-mov-valor', required: true }), desc = h('input', { name: 'desc', id: 'ms-mov-desc', maxlength: 60, autocomplete: 'off', placeholder: 'Ex.: lavou o carro' });
  const tarefa = f.tarefas.length > 0 && h('select', { name: 'tarefa', onchange: e => { const t = f.tarefas.find(x => x.id === e.target.value); if (t) { valor.value = reais(t.valor); desc.value = t.nome; } } }, h('option', { value: '' }, 'Outro (presente, venda de um brinquedo…)'), f.tarefas.map(t => h('option', { value: t.id }, `${t.nome} (${brl(t.valor)})`)));
  return janela(`${f.apelido} ganhou um extra`, h('div', { class: 'pilha' },
    h('p', { class: 'mudo peq' }, 'Só tarefas extras valem bônus, como lavar o carro. Arrumar a cama e as tarefas de casa de todo dia não se pagam.'),
    tarefa && campo('Tarefa extra', tarefa), h('div', { class: 'grade' }, campo('Valor', valor), campo('Data', campoData())), campo('O que foi? (opcional)', desc),
    campo('Para qual pote', h('select', { name: 'pote', id: 'ms-mov-pote' }, h('option', { value: 'dividir' }, `Dividir como a mesada (${potesTexto(f)})`), C.POTES.map(k => h('option', { value: k }, `Tudo no pote ${C.NOME_POTE[k].toLowerCase()}`))))),
    { ok: 'Lançar extra', onOk: fd => { const v = lerValor(valor.value, 'Valor', true); registra(app, f, C.extra(f, { valor: v, desc: desc.value, pote: String(fd.get('pote') || 'dividir'), data: lerData(fd) }), 'extra', `Extra de ${brl(v)} lançado.`); } });
}
function doou(app, f) {
  return janela(`${f.apelido} doou`, h('div', { class: 'pilha' }, h('div', { class: 'grade' }, campo('Valor', dinheiro('valor', 0, { id: 'ms-mov-valor', required: true })), campo('Data', campoData())),
    campo('Para quem ou para quê? (opcional)', h('input', { name: 'desc', maxlength: 60, autocomplete: 'off', placeholder: 'Ex.: ração para o abrigo' }))),
    { ok: 'Lançar doação', onOk: fd => { const v = lerValor(fd.get('valor'), 'Valor', true); registra(app, f, C.gastar(f, { valor: v, pote: 'doar', desc: String(fd.get('desc') || ''), data: lerData(fd), tipo: 'doou' }), 'doou', `Doação de ${brl(v)} lançada.`); } });
}
function adiantar(app, f) {
  const lim = C.podeAdiantar(f);
  if (!lim) return toast(f.freq === 'nenhuma' ? 'Sem mesada combinada não há adiantamento.' : 'O adiantamento já está no limite de uma mesada.', true);
  return janela('Adiantar a mesada', h('div', { class: 'pilha' }, h('p', null, `Dá para adiantar até ${brl(lim)}. O valor vai para o pote gastar e é descontado da próxima mesada.`),
    h('p', { class: 'mudo peq' }, 'Adiantar no máximo uma mesada ensina que o dinheiro tem limite. Quando o pote acaba, a gente espera.'),
    h('div', { class: 'grade' }, campo('Valor', dinheiro('valor', lim, { id: 'ms-mov-valor', required: true })), campo('Data', campoData()))),
    { ok: 'Adiantar', onOk: fd => { const v = lerValor(fd.get('valor'), 'Valor', true); registra(app, f, C.adiantar(f, { valor: v, data: lerData(fd) }), 'adiant', `Adiantamento de ${brl(v)} lançado.`); } });
}
function novaMeta(app, f) {
  if (f.metas.filter(x => !x.feita).length >= C.MAX_METAS) return toast(`O limite é de ${C.MAX_METAS} metas abertas.`, true);
  return janela(`Nova meta de ${f.apelido}`, h('div', { class: 'pilha' }, h('p', { class: 'mudo peq' }, 'Algo que a criança escolheu e quer muito, como uma bola ou um jogo. O pote guardar vai enchendo a meta.'),
    campo('O que é', h('input', { name: 'nome', id: 'ms-meta-nome', maxlength: 40, required: true, autocomplete: 'off', placeholder: 'Ex.: bicicleta' })), campo('Quanto custa', dinheiro('alvo', 0, { id: 'ms-meta-alvo', required: true }))),
    { ok: 'Criar meta', onOk: fd => { const nome = String(fd.get('nome') || '').trim().slice(0, 40), alvo = lerValor(fd.get('alvo'), 'Valor', true); if (!nome) throw new Error('Escreva o nome da meta.');
      f.metas = [...f.metas, { id: crypto.randomUUID(), nome, alvo, criada: hoje(), feita: '' }].slice(-20); app.salvar(); toast(`Meta ${nome} criada.`); } });
}
async function alcancou(app, f, mt) {
  if (!await confirmar(`${mt.nome}: meta alcançada!`, `Sai ${brl(mt.alvo)} do pote guardar e a meta fica marcada como feita. Parabéns pela paciência!`, 'Marcar como alcançada', false)) return;
  try { registra(app, f, C.alcancar(f, mt.id, hoje()), 'meta', `🎉 ${f.apelido} alcançou a meta ${mt.nome}!`); } catch (e) { toast(e.message, true); }
}
function tarefaNova(app, f) {
  return janela('Tarefa extra que vale bônus', h('div', { class: 'pilha' }, h('p', { class: 'mudo peq' }, 'Só o que vai além do dia a dia, como lavar o carro ou ajudar a vender um brinquedo. A mesada base nunca depende de nota, de tarefa comum nem de comportamento.'),
    campo('Tarefa', h('input', { name: 'nome', maxlength: 40, required: true, autocomplete: 'off', placeholder: 'Ex.: lavar o carro' })), campo('Quanto vale', dinheiro('valor', 0, { required: true }))),
    { ok: 'Incluir', onOk: fd => { const nome = String(fd.get('nome') || '').trim(); if (!nome) throw new Error('Escreva a tarefa.'); if (f.tarefas.length >= C.MAX_TAREFAS) throw new Error(`O limite é de ${C.MAX_TAREFAS} tarefas.`);
      f.tarefas.push({ id: crypto.randomUUID(), nome: nome.slice(0, 40), valor: lerValor(fd.get('valor'), 'Valor', true) }); app.salvar(); } });
}
function pausaNova(app, f) {
  return janela('Pausar a mesada', h('div', { class: 'pilha' }, h('p', { class: 'mudo peq' }, 'Nos dias da pausa não há mesada (por exemplo, numa viagem longa). Combine antes com a criança.'),
    h('div', { class: 'grade' }, campo('De', h('input', { type: 'date', name: 'de', required: true, value: hoje() })), campo('Até', h('input', { type: 'date', name: 'ate', required: true, value: hoje() })))),
    { ok: 'Pausar', onOk: fd => { const de = String(fd.get('de') || ''), ate = String(fd.get('ate') || ''); if (!de || !ate || ate < de) throw new Error('A data final vem depois da inicial.');
      f.pausas = [...f.pausas, { de, ate }].slice(-C.MAX_PAUSAS); app.salvar(); toast('Pausa marcada.'); } });
}

/* ---------- Partes da tela ---------- */
function potesBloco(f, crianca = false) {
  const s = C.saldos(f), frase = { gastar: 'para usar agora', guardar: 'para a meta', doar: 'para ajudar alguém' };
  return h('div', { class: 'ms-potes' }, C.POTES.filter(k => f.potes[k] > 0 || s[k] > 0).map(k => h('div', { class: `ms-pote ms-pote-${COR_POTE[k]}`, id: (crianca ? 'ms-cr-pote-' : 'ms-pote-') + k },
    h('span', { class: 'ms-pote-n' }, C.NOME_POTE[k]), h('strong', { class: 'ms-pote-v num' }, brl(s[k])), h('small', { class: 'mudo peq' }, frase[k]))));
}
function metasBloco(app, f) {
  const ms = C.statusMetas(f), feitas = f.metas.filter(x => x.feita);
  return h('div', { class: 'pilha j' }, h('h3', null, 'Metas'),
    ms.length ? h('ul', { class: 'pilha j' }, ms.map(m => h('li', { class: 'item-lista pilha j ms-meta' },
      h('div', { class: 'linha' }, h('strong', null, m.nome), h('span', { class: 'empurra num' }, `${brl(m.tem)} de ${brl(m.alvo)}`)),
      h('div', { class: 'ms-trilho', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': m.pct, 'aria-label': `${m.nome}: ${m.pct}%` }, h('span', { class: 'ms-cheio', style: { width: m.pct + '%' } })),
      h('p', { class: 'mudo peq' }, !m.falta ? 'Já dá para comprar!' : m.semanas ? `Faltam ${brl(m.falta)}: umas ${plural(m.semanas, 'semana', 'semanas')} guardando como agora.` : `Faltam ${brl(m.falta)}.`),
      h('div', { class: 'linha' }, !m.falta && h('button', { class: 'bt pri', onclick: () => alcancou(app, f, m) }, 'Alcançou!'),
        h('button', { class: 'bt txt perigo', 'aria-label': `Tirar a meta ${m.nome}`, onclick: () => { f.metas = f.metas.filter(x => x.id !== m.id); app.salvar(); } }, 'Tirar'))))) : h('p', { class: 'mudo peq' }, 'Nenhuma meta ainda. Uma meta dá motivo para guardar.'),
    feitas.length > 0 && h('p', { class: 'mudo peq' }, `Metas alcançadas: ${feitas.map(x => x.nome).join(', ')}.`));
}
function jurosBloco(app, f) {
  const j = f.juros, sv = C.saldos(f).guardar, poup = taxaAtual('poupanca'), banco = poup?.valor ? C.bancoSeria(sv, poup.valor) : 0;
  const lig = h('input', { type: 'checkbox', id: 'ms-juros-lig', checked: j.ligado });
  const pct = h('input', { id: 'ms-juros-pct', inputmode: 'decimal', autocomplete: 'off', value: (j.pct / 100).toLocaleString('pt-BR'), 'aria-label': 'Juros ao mês (%)' });
  const teto = dinheiro('teto', j.teto, { id: 'ms-juros-teto', 'aria-label': 'Teto dos juros por mês' });
  const salvar = () => {
    const p = parseMoney(String(pct.value).replace('%', '') || '0'), t = (() => { try { return lerValor(teto.value, 'Teto'); } catch (e) { toast(e.message, true); return null; } })();
    if (p == null || p < 0 || p > C.JUROS_MAX) return toast('Os juros vão de 0 a 10% ao mês.', true); if (t == null) return;
    const liga = lig.checked && !j.ligado; Object.assign(j, { ligado: lig.checked, pct: p, teto: t, desde: lig.checked ? (liga ? hoje() : j.desde || hoje()) : '' }); app.salvar(); toast(lig.checked ? 'Juros dos pais salvos.' : 'Juros dos pais desligados.');
  };
  const sim = C.simulaJuros(sv, j.pct, j.teto, 12).at(-1);
  return explica('Juros dos pais (opcional)',
    'Uma brincadeira que ensina juros: no dia 1, o pote guardar ganha uma porcentagem do menor saldo que teve no mês passado. Usar o menor saldo evita guardar no dia 30 e tirar no dia 1. O teto segura o crescimento.',
    'Os juros dos pais não são investimento: quem paga são vocês. Não indicamos produto financeiro.',
    h('label', { class: 'marca-linha' }, lig, h('span', null, 'Ligar os juros dos pais')),
    h('div', { class: 'grade' }, campo('Juros ao mês (%)', pct, 'De 0 a 10. Ex.: 1 = 1% ao mês.'), campo('Teto por mês', teto, 'Vazio: sem teto.')),
    h('div', null, h('button', { class: 'bt', id: 'ms-juros-salvar', onclick: salvar }, 'Salvar os juros')),
    sv > 0 && j.pct > 0 && h('p', { class: 'peq' }, `Se ${f.apelido} deixar ${brl(sv)} no pote guardar por 12 meses, com ${(j.pct / 100).toLocaleString('pt-BR')}% ao mês${j.teto ? ` e teto de ${brl(j.teto)}` : ''}, fica com ${brl(sim.saldo)} (juros compostos: juros sobre juros).`),
    sv > 0 && banco > 0 && h('p', { class: 'mudo peq' }, `Só para comparar: no banco de verdade, a poupança renderia cerca de ${brl(banco)} por mês sobre ${brl(sv)} (${poup.fonte}).`));
}
function extratoBloco(app, f) {
  const grupos = [], vistos = new Map();
  for (const m of [...f.mov].reverse()) { const k = m.grupo || m.id; if (!vistos.has(k)) { const g = { k, data: m.data, tipo: m.tipo, desc: m.desc, valor: 0, potes: [] }; vistos.set(k, g); grupos.push(g); } const g = vistos.get(k); if (m.tipo !== 'guardou') g.valor += m.valor; g.potes.push(m.pote); }
  const lista = grupos.slice(0, 40);
  return explica(`Extrato de mentira (${plural(grupos.length, 'movimento', 'movimentos')})`,
    lista.length ? h('ul', { class: 'pilha j', id: 'ms-extrato' }, lista.map(g => h('li', { class: 'linha item-lista' },
      h('span', { style: { flex: '1 1 180px' } }, h('strong', null, C.NOME_TIPO[g.tipo]), h('br'), h('small', { class: 'mudo' }, [dia(g.data), g.desc, g.tipo === 'guardou' && `${C.NOME_POTE[g.potes[1]] || ''} ← ${C.NOME_POTE[g.potes[0]] || ''}`].filter(Boolean).join(' · '))),
      h('span', { class: 'num' }, g.tipo === 'guardou' || g.tipo === 'pulo' ? '' : (g.valor > 0 ? '+' : '') + brl(g.valor)),
      h('button', { class: 'bt txt', 'aria-label': `Desfazer ${C.NOME_TIPO[g.tipo]} de ${dia(g.data)}`, onclick: async () => {
        if (!await confirmar('Desfazer', 'O movimento sai do extrato de mentira. Se ele foi para o seu extrato, o lançamento também sai.', 'Desfazer')) return;
        const ids = new Set(C.desfazer(f, g.k)); if (ids.size) app.state.tx = app.state.tx.filter(t => !ids.has(t.id)); const mt = f.metas.find(x => x.feita && g.tipo === 'meta' && x.nome === g.desc); if (mt) mt.feita = ''; app.salvar(); } }, 'Desfazer')))) : h('p', { class: 'mudo peq' }, 'Nada lançado ainda.'),
    grupos.length > 40 && h('p', { class: 'mudo peq' }, 'Mostrando os 40 mais recentes.'));
}
function filhoBloco(app, f) {
  const hj = hoje(), pend = C.pendentes(f, hj), ab = C.adiantAberto(f), jp = C.jurosPendente(f, hj), prox = C.proxima(f, hj), idade = C.idadeAtual(f, hj);
  const revisar = hj.slice(0, 7) >= `${+f.idadeEm.slice(0, 4) + 1}${f.idadeEm.slice(4)}`;
  return h('section', { class: 'folha pilha ms-filho', id: 'ms-filho-' + f.id },
    h('div', { class: 'ms-cab' }, h('span', { class: 'ms-emoji', 'aria-hidden': 'true' }, f.emoji),
      h('div', { class: 'pilha j' }, h('h2', null, f.apelido), h('p', { class: 'mudo peq' }, `${idade} anos · ${textoPlano(f)}${f.freq !== 'nenhuma' ? ` · ${potesTexto(f)}` : ''}`))),
    C.sugereMensal(f, hj) && h('p', { class: 'nota peq' }, `${f.apelido} já tem 12 anos ou mais. Uma mesada mensal ajuda a planejar o mês inteiro. Se combinarem, mude em Editar (nada muda sozinho).`),
    revisar && h('p', { class: 'nota peq' }, `Faz um ano que a idade foi informada. Atualize a idade e o valor da mesada de ${f.apelido} em Editar.`),
    pend.length > 0 && h('div', { class: 'pilha j ms-pendentes' }, h('h3', null, pend.length === 1 ? 'Mesada para lançar' : `${pend.length} mesadas para lançar`),
      h('ul', { class: 'pilha j' }, pend.map((o, i) => h('li', { class: 'linha item-lista' }, h('span', { style: { flex: '1 1 160px' } }, `${dia(o.data)} · ${brl(o.valor)}`),
        h('button', { class: 'bt pri', id: `ms-pagar-${i}`, onclick: () => pagarOc(app, f, o) }, 'Pagar'),
        h('button', { class: 'bt txt', onclick: () => registra(app, f, C.pular(f, o), 'pulo', 'Mesada pulada.') }, 'Pular'))))),
    !pend.length && prox && h('p', { class: 'mudo peq' }, `Próxima mesada: ${dia(prox.data)} (${brl(prox.valor)}).`),
    ab > 0 && h('p', { class: 'nota aviso', id: 'ms-adiant' }, h('strong', null, `Adiantamento de ${brl(ab)}`), ': será descontado da próxima mesada.'),
    jp && h('div', { class: 'nota linha' }, h('span', { style: { flex: '1 1 200px' } }, `Juros dos pais de ${C.MESES[+jp.ym.slice(5, 7) - 1]}: ${brl(jp.valor)} (o menor saldo do pote guardar foi ${brl(jp.menor)}).`),
      h('button', { class: 'bt', id: 'ms-juros-ok', onclick: () => registra(app, f, C.confirmarJuros(f, jp, hj), 'juros', 'Juros dos pais lançados no pote guardar.') }, 'Confirmar')),
    potesBloco(f),
    h('div', { class: 'ms-botoes' },
      h('button', { class: 'bt', id: 'ms-bt-gastou', onclick: () => gastou(app, f) }, 'Gastou'),
      h('button', { class: 'bt', id: 'ms-bt-guardou', onclick: () => guardou(app, f) }, 'Guardou'),
      h('button', { class: 'bt', id: 'ms-bt-extra', onclick: () => ganhou(app, f) }, 'Ganhou extra'),
      h('button', { class: 'bt', id: 'ms-bt-meta', onclick: () => novaMeta(app, f) }, 'Meta'),
      (f.potes.doar > 0 || C.saldos(f).doar > 0) && h('button', { class: 'bt', id: 'ms-bt-doou', onclick: () => doou(app, f) }, 'Doou'),
      f.freq !== 'nenhuma' && h('button', { class: 'bt', id: 'ms-bt-adiantar', onclick: () => adiantar(app, f) }, 'Adiantar')),
    h('div', null, h('button', { class: 'bt pri', id: 'ms-mostrar', onclick: () => entrarCrianca(app, f) }, 'Mostrar para a criança')),
    metasBloco(app, f),
    h('div', { class: 'linha' }, h('button', { class: 'bt txt', id: 'ms-editar', onclick: () => editarFilho(app, f) }, 'Editar'), h('button', { class: 'bt txt perigo', id: 'ms-excluir', onclick: () => excluirFilho(app, f) }, 'Excluir')));
}
/** O que fica em "Ver detalhes": juros dos pais, tarefas extras, pausas e o extrato de mentira. */
function filhoExtras(app, f) {
  return [jurosBloco(app, f),
    explica(`Tarefas extras que valem bônus (${f.tarefas.length})`, 'A mesada base não depende de nota, de tarefa de casa comum nem de comportamento. Pesquisas com o Pisa (USP) mostram que crianças aprendem mais sobre dinheiro com mesada sem obrigação. Só o extra vale bônus.',
      f.tarefas.length ? h('ul', { class: 'pilha j' }, f.tarefas.map(t => h('li', { class: 'linha item-lista' }, h('span', { style: { flex: '1 1 160px' } }, `${t.nome} · ${brl(t.valor)}`),
        h('button', { class: 'bt txt perigo', 'aria-label': `Tirar ${t.nome}`, onclick: () => { f.tarefas = f.tarefas.filter(x => x !== t); app.salvar(); } }, 'Tirar')))) : null,
      h('div', null, h('button', { class: 'bt', onclick: () => tarefaNova(app, f) }, 'Incluir tarefa extra'))),
    f.freq !== 'nenhuma' && explica(`Pausas (${f.pausas.length})`,
      f.pausas.length ? h('ul', { class: 'pilha j' }, f.pausas.map(p => h('li', { class: 'linha item-lista' }, h('span', { style: { flex: '1 1 160px' } }, `${dia(p.de)} a ${dia(p.ate)}`),
        h('button', { class: 'bt txt perigo', onclick: () => { f.pausas = f.pausas.filter(x => x !== p); app.salvar(); } }, 'Tirar')))) : h('p', { class: 'mudo peq' }, 'Nenhuma pausa.'),
      h('div', null, h('button', { class: 'bt', onclick: () => pausaNova(app, f) }, 'Pausar a mesada'))),
    extratoBloco(app, f)];
}
/** Topo: a próxima mesada da criança escolhida (ou as que faltam lançar). */
function resumoMesada(app, f) {
  const hj = hoje(), pend = C.pendentes(f, hj), prox = C.proxima(f, hj), s = C.saldos(f), total = C.POTES.reduce((a, k) => a + (s[k] || 0), 0);
  const nos = `Nos potes de ${f.apelido}: ${brl(total)}.`;
  if (pend.length) return resumoTela({ rotulo: pend.length === 1 ? 'Mesada para lançar' : `${pend.length} mesadas para lançar`, valor: brl(pend.reduce((a, o) => a + o.valor, 0)), tom: 'acc', frase: `${f.apelido}, desde ${dia(pend[0].data)}. ${nos}` });
  if (prox) return resumoTela({ rotulo: `Próxima mesada de ${f.apelido}`, valor: brl(prox.valor), frase: `Em ${dia(prox.data)}. ${nos}` });
  return resumoTela({ rotulo: `Potes de ${f.apelido}`, valor: brl(total), frase: 'Sem mesada combinada: cofrinho e metas.' });
}

/* ---------- Mostrar para a criança ---------- */
// Tela cheia só com os potes e as metas da criança. Voltar e o gesto de voltar não saem; sair pede o PIN da trava ou uma pergunta para adultos.
const prende = () => { if (crianca) history.pushState({ mesadaCrianca: 1 }, '', location.href); };
const naoSai = () => { if (crianca && location.hash !== '#' + TELA) location.replace('#' + TELA); };
if (typeof window !== 'undefined') { addEventListener('popstate', prende); addEventListener('hashchange', naoSai); }
function entrarCrianca(app, f) { crianca = f.id; history.pushState({ mesadaCrianca: 1 }, '', location.href); app.tela(); scrollTo(0, 0); }
function sairCrianca(app) {
  const pinHash = (() => { try { return cfgTrava(app).pinHash; } catch { return ''; } })(), t = pinHash ? cfgTrava(app) : null;
  const a = 6 + Math.floor(Math.random() * 4), b = 6 + Math.floor(Math.random() * 4);
  const campoEl = pinHash ? h('input', { name: 'pin', id: 'ms-cr-pin', type: 'password', inputmode: 'numeric', pattern: '[0-9]{6}', maxlength: 6, autocomplete: 'off', required: true })
    : h('input', { name: 'conta', id: 'ms-cr-conta', type: 'number', inputmode: 'numeric', autocomplete: 'off', required: true });
  return janela('Sair da tela da criança', h('div', { class: 'pilha' }, pinHash ? campo('PIN de 6 números da trava', campoEl) : campo(`Pergunta para adultos: quanto é ${a} × ${b}?`, campoEl),
    !pinHash && h('p', { class: 'mudo peq' }, 'Para mais proteção, crie um PIN em Trava com digital: aí esta tela só sai com o PIN.')),
    { ok: 'Sair', onOk: async fd => {
      if (pinHash) { if (!await confereHash(String(fd.get('pin') || ''), t.pinHash, t.pinSal)) throw new Error('PIN incorreto.'); }
      else if (Number(fd.get('conta')) !== a * b) throw new Error('Resposta errada.');
      crianca = ''; app.tela();
    } });
}
function telaCrianca(app, f) {
  const ms = C.statusMetas(f), dica = DICAS[Math.floor(Date.now() / 864e5) % DICAS.length], meta = ms[0];
  return h('section', { class: 'ms-crianca', id: 'ms-crianca', role: 'dialog', 'aria-modal': 'true', 'aria-label': `Os potes de ${f.apelido}` },
    h('div', { class: 'ms-cr-caixa pilha' },
      h('div', { class: 'ms-cr-oi' }, h('span', { class: 'ms-cr-emoji', 'aria-hidden': 'true' }, f.emoji), h('h1', null, `Oi, ${f.apelido}!`)),
      potesBloco(f, true),
      meta && h('div', { class: 'pilha j ms-cr-meta' }, h('p', { class: 'ms-cr-meta-n' }, `Sua meta: ${meta.nome}`),
        h('div', { class: 'ms-trilho grande', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': meta.pct, 'aria-label': `${meta.pct}% da meta` }, h('span', { class: 'ms-cheio', style: { width: meta.pct + '%' } })),
        h('p', null, !meta.falta ? 'Você conseguiu juntar tudo! Fale com os adultos.' : meta.semanas ? `Faltam ${brl(meta.falta)}. Guardando como agora, umas ${plural(meta.semanas, 'semana', 'semanas')}.` : `Faltam ${brl(meta.falta)}.`)),
      h('p', { class: 'ms-cr-dica' }, dica),
      h('p', { class: 'mudo peq' }, 'Este é o banco de mentira da família: o dinheiro de verdade fica guardado com os adultos.'),
      h('button', { class: 'bt txt ms-cr-sair', id: 'ms-cr-sair', onclick: () => sairCrianca(app) }, 'Sair (só para adultos)')));
}

/* ---------- Tela ---------- */
function avisoGrupo(app, m) {
  if (!app.session.active || m.avisoGrupo) return null;
  return h('div', { class: 'nota aviso linha' }, h('span', { style: { flex: '1 1 240px' } }, `Você está no grupo ${app.session.spaceName}: todos do grupo verão a mesada, os potes e o extrato das crianças.`),
    h('button', { class: 'bt', onclick: () => { m.avisoGrupo = hoje(); app.salvar(); } }, 'Entendi'));
}
const comoFunciona = () => explica('Como funciona a mesada que ensina',
  'A mesada é um valor fixo, numa data fixa, para a criança aprender a escolher. Os potes mostram que o dinheiro tem destinos: gastar agora, guardar para uma meta e, se quiserem, doar.',
  'Combinados que ajudam: a mesada base não depende de nota nem de comportamento; quando o dinheiro acaba, não tem reforço (no máximo um adiantamento, descontado da próxima); e a criança decide o que fazer com o pote de gastar, mesmo errando.',
  'Até 5 anos, um cofrinho e metas pequenas bastam. De 6 a 11, uma mesada semanal é mais fácil de acompanhar. A partir dos 12, a mensal ajuda a planejar o mês.',
  C.AVISO_VALOR);
const fontes = () => h('p', { class: 'mudo peq' }, 'Sugestões por idade: guia da Serasa (07/10/2025). "Tarefa de casa não se paga": Febraban/Meu Bolso em Dia (2022). Metade para guardar: BB Investalk (2026). Textos da tela da criança inspirados na Matriz de Educação Financeira do Banco Central. Consultados em 31/12/2026. Os juros dos pais e o pote doar não têm fonte oficial: por isso são opcionais.');
function tela(app, t) {
  const m = M(app);
  const fc = crianca && m.filhos.find(x => x.id === crianca);
  if (crianca && !fc) crianca = '';
  if (fc) return [cab(t), telaCrianca(app, fc)];
  if (app.params?.filho && m.filhos.some(x => x.id === app.params.filho)) selecionado = app.params.filho;
  const f = m.filhos.find(x => x.id === selecionado) || m.filhos[0];
  const lancar = h('label', { class: 'marca-linha' }, h('input', { type: 'checkbox', id: 'ms-lancar', checked: m.lancar, onchange: e => { m.lancar = e.target.checked; app.salvar(); toast(m.lancar ? 'O que você pagar de mesada vai para o seu extrato.' : 'A mesada não vai mais para o seu extrato.'); } }),
    h('span', null, 'Lançar no meu extrato o que eu pago (mesada, extras, juros e adiantamentos), no centro Educação'));
  if (!m.filhos.length) return [cab(t), h('div', { class: 'pilha' }, avisoGrupo(app, m), folha(null, h('div', { class: 'vazio' },
    h('p', { class: 'frase' }, 'Um banco de mentira para a criança aprender com dinheiro de verdade.'),
    h('p', null, 'Combine a mesada, divida em potes (gastar, guardar e, se quiser, doar) e acompanhe uma meta, como juntar para uma bicicleta. A Gaveta guarda o extrato de cada criança e mostra os potes numa tela só dela.'),
    h('ol', { class: 'passos-num' }, h('li', null, 'Inclua a criança pelo apelido e pela idade. O app sugere o valor e a frequência.'), h('li', null, 'No dia da mesada, toque em Pagar. Nada é cobrado: é só o registro.'), h('li', null, 'No dia a dia, lance o que ela gastou, guardou ou ganhou de extra.'), h('li', null, 'Toque em Mostrar para a criança para ela ver os potes e a meta.')),
    h('p', { class: 'mudo peq' }, 'Da criança, a Gaveta guarda só o apelido, um desenho, a idade e os valores. Sem nome completo, data de nascimento, escola ou foto.'),
    h('button', { class: 'bt pri', id: 'ms-incluir', onclick: () => editarFilho(app) }, 'Incluir criança'))), comoFunciona())];
  return [cab(t), h('div', { class: 'pilha' }, avisoGrupo(app, m),
    m.filhos.length > 1 && h('div', { class: 'linha ms-seletor', role: 'group', 'aria-label': 'Criança' }, m.filhos.map(x => h('button', { class: 'bt' + (x === f ? ' pri' : ''), 'aria-pressed': String(x === f), onclick: () => { selecionado = x.id; app.params = { ...app.params, filho: x.id }; app.tela(); } }, `${x.emoji} ${x.apelido}`))),
    resumoMesada(app, f), filhoBloco(app, f),
    verDetalhes('mesada', 'Ver juros, tarefas, pausas, extrato e ajustes', filhoExtras(app, f),
      folha('Ajustes', m.filhos.length < C.MAX_FILHOS && h('div', null, h('button', { class: 'bt', id: 'ms-incluir', onclick: () => editarFilho(app) }, 'Incluir outra criança')), lancar,
        h('p', { class: 'mudo peq' }, 'Com isso ligado, cada pagamento vira um lançamento só no seu extrato. Desfazer o pagamento apaga o lançamento.')),
      comoFunciona(), fontes()))];
}

export const TELAS = { mesada: ['Mesada dos filhos', tela] };
export const FERR = [['mesada', 'Mesada dos filhos', 'O banco de mentira da família: mesada por idade, potes para gastar, guardar e doar, metas da criança e juros dos pais opcionais.']];

/** Avisos da Visão geral: a mesada do dia ("Pagar a mesada?", um toque confirma), os juros prontos e a revisão anual. */
export function avisos(app) {
  const m = app.state?.mesada; if (!m?.filhos?.length) return [];
  const hj = hoje(), out = [], ir = id => () => app.ir(TELA, { filho: id });
  for (const f of m.filhos) {
    const p = C.pendentes(f, hj);
    if (p.length === 1) out.push([`Dia da mesada: ${f.apelido} (${brl(p[0].valor)}). Pagar agora?`, 'Pagar a mesada', () => pagarOc(app, f, p[0])]);
    else if (p.length > 1) out.push([`${plural(p.length, 'mesada', 'mesadas')} de ${f.apelido} para lançar.`, 'Ver a mesada', ir(f.id)]);
    const j = C.jurosPendente(f, hj); if (j) out.push([`Os juros dos pais de ${C.MESES[+j.ym.slice(5, 7) - 1]} estão prontos para confirmar (${f.apelido}, ${brl(j.valor)}).`, 'Ver a mesada', ir(f.id)]);
  }
  return out;
}
export function blocoVisao() { return null; }
