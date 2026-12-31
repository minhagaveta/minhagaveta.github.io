// Dividir despesas (casal, família, república): regra de divisão, quem pagou, quem deve a quem e o Pix do acerto.
import { h, svg, brl, pct, dia, mesNome, plural, toast, campo, janela, confirmar, tabela } from './ui.js';
import { parseMoney } from './parsers.js';
import { months, mesLocal } from './finance.js';
import { termo } from './glossario.js';
import * as C from './dividir-calc.js';

const cab = (t, ...a) => h('div', { class: 'cab' }, h('h1', null, t), a.some(Boolean) && h('div', { class: 'acoes' }, a.filter(Boolean)));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const reais = c => c ? (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
const dinheiro = (name, c, p = {}) => h('input', { name, inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', value: reais(c), ...p });
const lerValor = (v, rotulo) => { const s = String(v ?? '').trim(); if (!s) return 0; const n = parseMoney(s); if (n == null || n < 0) throw new Error(`${rotulo}: informe um valor como 1.250,00.`); return n; };
const hoje = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const novoId = () => crypto.randomUUID();
const TIPOS = { '': 'Descobrir pelo formato', cpf: 'CPF', cnpj: 'CNPJ', celular: 'Celular', email: 'E-mail', aleatoria: 'Chave aleatória' };
const REGRAS = {
  igual: ['Meio a meio (partes iguais)', 'Cada pessoa paga a mesma parte de cada gasto: metade para cada uma, com duas pessoas; um terço, com três. É o jeito mais simples quando as rendas são parecidas.'],
  renda: ['Proporcional à renda', 'Quem ganha mais paga uma parte maior, na mesma proporção da renda. Exemplo: rendas de R$ 2.000 e R$ 6.000 somam R$ 8.000, então a primeira pessoa paga 25% e a segunda 75%. Assim, todos comprometem a mesma fatia do que ganham.'],
  fixo: ['Percentuais combinados', 'Vocês combinam a parte de cada um, como 40% e 60%, e o app usa sempre esses números. Serve quando a divisão leva em conta outras coisas além da renda.'],
};
/** Garante a chave mesmo num estado que veio de fora do normalizador. */
const dados = s => (s.split ||= C.normaliza(s).split);
const nomes = sp => { const m = Object.fromEntries(sp.people.map(p => [p.id, p.name])); return id => m[id] || 'Alguém'; };
const seletorPessoa = (sp, valor, p = {}) => h('select', { value: valor || sp.people[0]?.id, ...p }, sp.people.map(x => h('option', { value: x.id }, x.name)));
const limpaRefs = s => { s.split = C.normaliza({ ...s, split: s.split }).split; };

/* ---------- Pessoas ---------- */
function editarPessoa(app, p) {
  const s = app.state, sp = dados(s);
  const tipo = h('select', { name: 'tipo', value: p?.pixType || '' }, Object.entries(TIPOS).map(([k, n]) => h('option', { value: k }, n)));
  return janela(p ? `Editar ${p.name}` : 'Incluir pessoa', h('div', { class: 'pilha' },
    campo('Nome ou apelido', h('input', { name: 'nome', required: true, maxlength: 40, autocomplete: 'off', value: p?.name || '', placeholder: 'Ex.: Ana' })),
    campo('Renda mensal (opcional)', dinheiro('renda', p?.income), 'Só é usada na divisão proporcional à renda.'),
    h('div', { class: 'grade' }, campo('Tipo da chave Pix', tipo), campo('Chave Pix (opcional)', h('input', { name: 'pix', maxlength: 80, autocomplete: 'off', value: p?.pix || '', placeholder: 'e-mail, celular ou chave aleatória' }))),
    h('p', { class: 'mudo peq' }, 'A chave serve para o app montar o Pix de quem tem a receber. Cada pessoa deve digitar a própria chave. Se preferir não mostrar o CPF, use e-mail, celular ou chave aleatória.'),
    app.session.active && h('p', { class: 'nota peq' }, 'Todos os membros deste grupo veem a renda e a chave Pix.')),
    { ok: p ? 'Salvar' : 'Incluir', onOk: f => {
      const nome = String(f.get('nome') || '').trim().slice(0, 40); if (!nome) throw new Error('Informe o nome.');
      if (sp.people.some(x => x !== p && x.name.toLowerCase() === nome.toLowerCase())) throw new Error('Já existe uma pessoa com esse nome. Use um apelido diferente.');
      const income = lerValor(f.get('renda'), 'Renda'), k = C.normalizaChave(f.get('pix'), f.get('tipo') || undefined);
      const n = { id: p?.id || novoId(), name: nome, income, pix: k.chave, pixType: k.tipo };
      sp.closed = C.congelaFechados(sp);
      if (p) Object.assign(p, n); else if (sp.people.length >= C.MAX_PESSOAS) throw new Error(`O limite é de ${C.MAX_PESSOAS} pessoas.`); else sp.people.push(n);
      app.salvar(); toast(p ? 'Pessoa atualizada.' : `${nome} entrou na divisão.`);
    } });
}
async function excluirPessoa(app, p) {
  const s = app.state, sp = dados(s);
  if (!await confirmar(`Tirar ${p.name} da divisão`, `Os gastos que ${p.name} pagou passam para ${sp.people.find(x => x !== p)?.name || 'a primeira pessoa'}, e os acertos com essa pessoa saem do histórico. Seus lançamentos não mudam.`, 'Tirar da divisão')) return;
  sp.people = sp.people.filter(x => x !== p); limpaRefs(s); app.salvar(); toast(`${p.name} saiu da divisão.`);
}
function pessoas(app) {
  const sp = dados(app.state);
  return folha('Quem divide as contas',
    h('ul', { class: 'pilha j' }, sp.people.map(p => h('li', { class: 'linha item-lista' },
      h('div', { style: { flex: '1 1 200px' } }, h('strong', null, p.name), h('p', { class: 'mudo peq' }, [p.income ? `Renda ${brl(p.income)}` : 'Renda não informada', p.pix ? `Pix (${TIPOS[p.pixType] || 'chave'}): ${p.pix}` : 'Sem chave Pix'].join(' · '))),
      h('button', { class: 'bt txt', 'aria-label': `Editar ${p.name}`, onclick: () => editarPessoa(app, p) }, 'Editar'),
      h('button', { class: 'bt txt perigo', 'aria-label': `Tirar ${p.name} da divisão`, onclick: () => excluirPessoa(app, p) }, 'Tirar')))),
    sp.people.length < C.MAX_PESSOAS && h('div', null, h('button', { class: 'bt' + (sp.people.length < 2 ? ' pri' : ''), onclick: () => editarPessoa(app) }, 'Incluir pessoa')),
    sp.people.length < 2 && h('p', { class: 'nota aviso' }, 'Inclua pelo menos duas pessoas para dividir.'));
}

/* ---------- Regra ---------- */
function definirPercentuais(app) {
  const sp = dados(app.state), status = h('p', { class: 'nota', 'aria-live': 'polite' });
  const ins = sp.people.map(p => [p, h('input', { name: 'f_' + p.id, inputmode: 'decimal', autocomplete: 'off', placeholder: '0', value: sp.fixed[p.id] ? String(sp.fixed[p.id] / 100).replace('.', ',') : '' })]);
  const soma = () => ins.reduce((a, [, el]) => a + (parseMoney(el.value.replace('%', '') || '0') || 0), 0);
  const conta = () => { const t = soma(); status.className = 'nota ' + (t === 10000 ? '' : 'aviso'); status.textContent = t === 10000 ? 'Somam 100%. Pode salvar.' : `Somam ${pct(t / 100)}. Faltam ${pct((10000 - t) / 100)} para 100%.`; };
  const grade = h('div', { class: 'grade' }, ins.map(([p, el]) => campo(`${p.name} (%)`, el))); grade.addEventListener('input', conta); conta();
  return janela('Percentuais combinados', h('div', { class: 'pilha' }, h('p', { class: 'mudo' }, 'Quanto cada pessoa paga de cada gasto. A soma precisa dar 100%.'), grade, status),
    { ok: 'Salvar', onOk: () => {
      const v = ins.map(([p, el]) => { const n = parseMoney(el.value.replace('%', '') || '0'); if (n == null || n < 0 || n > 10000) throw new Error(`${p.name}: informe um percentual entre 0 e 100.`); return [p.id, n]; });
      const t = v.reduce((a, [, n]) => a + n, 0); if (t !== 10000) throw new Error(`Os percentuais precisam somar 100%. Agora somam ${pct(t / 100)}.`);
      sp.closed = C.congelaFechados(sp); sp.fixed = Object.fromEntries(v); sp.rule = 'fixo'; app.salvar(); toast('Percentuais salvos.');
    } });
}
function regra(app, r) {
  const sp = dados(app.state), pcs = C.percentuais(sp, r.ym);
  const opcoes = h('fieldset', null, h('legend', { class: 'vh' }, 'Como dividir'), h('div', { class: 'opcoes' }, Object.entries(REGRAS).map(([k, [n, d]]) => h('label', { class: 'dv-regra' },
    h('input', { type: 'radio', name: 'regra', value: k, checked: sp.rule === k, onchange: () => { sp.closed = C.congelaFechados(sp); sp.rule = k; app.salvar(); if (k === 'fixo' && !Object.keys(sp.fixed).length) definirPercentuais(app); } }),
    h('span', { class: 'pilha j' }, h('strong', null, k === 'renda' ? termo('divisao-proporcional', n) : n), h('span', { class: 'mudo peq' }, d))))));
  const partes = h('ul', { class: 'pilha j' }, sp.people.map((p, i) => h('li', { class: 'linha item-lista' },
    h('strong', { style: { flex: '1 1 140px' } }, p.name), h('span', { class: 'num' }, `${pct(pcs[i])} de cada gasto`),
    h('span', { class: 'mudo peq', style: { flexBasis: '100%' } }, p.income ? `A parte de ${mesNome(r.ym).toLowerCase()} (${brl(r.deve[i])}) compromete ${pct(r.deve[i] / p.income * 100)} da renda.` : 'Sem renda informada: o app não calcula quanto da renda fica comprometido.'))));
  return folha('Como dividir', h('p', { class: 'mudo' }, 'Escolha a regra que vale para os gastos do mês. Dá para trocar quando quiser: o app refaz as contas na hora.'), opcoes,
    sp.rule === 'fixo' && h('div', null, h('button', { class: 'bt', onclick: () => definirPercentuais(app) }, 'Definir percentuais')),
    r.guardada && h('p', { class: 'nota peq' }, `${mesNome(r.ym)} está fechado e usa a regra que valia quando foi fechado: ${REGRAS[r.rule][0].toLowerCase()}. Trocar a regra ou as rendas agora muda só os meses abertos.`),
    r.avisos.map(a => h('p', { class: 'nota aviso' }, a)), partes);
}

/* ---------- Gastos ---------- */
function escolherCentros(app) {
  const s = app.state, sp = dados(s), todos = !sp.centers.length;
  return janela('Centros de custo que entram', h('div', { class: 'pilha' }, h('p', { class: 'mudo' }, 'Só os gastos destes centros entram na divisão. Ex.: deixe de fora Lazer, se cada um paga o próprio.'),
    h('div', { class: 'opcoes' }, s.centers.map(c => h('label', null, h('input', { type: 'checkbox', name: 'c', value: c.id, checked: todos || sp.centers.includes(c.id) }), c.name)))),
    { ok: 'Salvar', onOk: f => { const sel = f.getAll('c'); if (!sel.length) throw new Error('Escolha pelo menos um centro de custo.'); sp.centers = sel.length === s.centers.length ? [] : sel.slice(0, 60); app.salvar(); toast('Centros de custo atualizados.'); } });
}
function gastos(app, r) {
  const s = app.state, sp = dados(s), nome = nomes(sp), centros = Object.fromEntries(s.centers.map(c => [c.id, c.name]));
  const tx = r.itens.filter(i => i.origem === 'tx'), entram = r.itens.filter(i => !i.fora), contas = [...new Set(tx.map(i => i.account || 'Sem conta'))];
  const porConta = contas.length > 0 && h('div', { class: 'pilha j' }, h('h3', null, 'Quem pagou, por conta ou cartão'), h('p', { class: 'mudo peq' }, 'Se cada cartão ou conta é de uma pessoa, escolha aqui e todos os gastos dele mudam de uma vez. Sem escolha, o app considera que a primeira pessoa pagou.'),
    h('div', { class: 'grade' }, contas.map((a, i) => campo(`${a} (${plural(tx.filter(t => (t.account || 'Sem conta') === a).length, 'gasto', 'gastos')})`, seletorPessoa(sp, sp.accountPayer[a], { id: 'dv-conta-' + i, onchange: e => {
      sp.accountPayer[a] = e.target.value; for (const t of tx) if ((t.account || 'Sem conta') === a) delete sp.payer[t.id];
      if (Object.keys(sp.accountPayer).length > 60) delete sp.accountPayer[Object.keys(sp.accountPayer)[0]];
      app.salvar(); toast(`Os gastos de ${a} agora contam como pagos por ${nome(e.target.value)}.`);
    } })))));
  const lista = r.itens.length > 0 && h('details', { class: 'dv-lista', open: app.params.abreLista || null, ontoggle: e => { app.params.abreLista = e.target.open; } },
    h('summary', null, `Ver os ${plural(r.itens.length, 'gasto', 'gastos')} e escolher um a um`),
    h('ul', { class: 'pilha j' }, r.itens.slice(0, 300).map((it, k) => h('li', { class: 'item-lista dv-item' + (it.fora ? ' fora' : '') },
      h('label', { class: 'marca-linha' }, h('input', { type: 'checkbox', id: 'dv-entra-' + k, checked: !it.fora, disabled: it.origem !== 'tx', onchange: e => {
        sp.excluded = e.target.checked ? sp.excluded.filter(x => x !== it.id) : [...sp.excluded, it.id].slice(-3000); app.params.abreLista = true; app.salvar();
      } }), h('span', { class: 'pilha j' }, h('strong', null, it.desc), h('span', { class: 'mudo peq' }, [dia(it.date), it.origem === 'tx' ? `${centros[it.cat] || 'Outros'} · ${it.account || 'Sem conta'}` : 'Despesa avulsa', it.fora && 'fica fora da divisão'].filter(Boolean).join(' · ')))),
      h('div', { class: 'linha' }, h('strong', { class: 'num' }, brl(it.amount)), h('span', { class: 'empurra' }), it.origem === 'tx'
        ? h('label', { class: 'linha peq' }, h('span', { class: 'mudo' }, 'Pagou'), seletorPessoa(sp, it.payer, { id: 'dv-pagou-' + k, 'aria-label': `Quem pagou ${it.desc}`, onchange: e => { sp.payer[it.id] = e.target.value; const ks = Object.keys(sp.payer); if (ks.length > 3000) delete sp.payer[ks[0]]; app.params.abreLista = true; app.salvar(); } }))
        : h('span', { class: 'mudo peq' }, `Pagou: ${nome(it.payer)}`))))),
    r.itens.length > 300 && h('p', { class: 'mudo peq' }, 'Mostrando os 300 maiores e mais recentes. Use os centros de custo para tirar grupos inteiros.'));
  return folha(`Gastos de ${mesNome(r.ym).toLowerCase()}`,
    h('p', null, entram.length ? `${plural(entram.length, 'gasto entra', 'gastos entram')} na divisão, somando ${brl(r.total)}.` : 'Nenhum gasto entra na divisão neste mês ainda.'),
    h('p', { class: 'mudo peq' }, 'Entram as saídas dos lançamentos do mês neste espaço, mais as despesas avulsas. Receitas, transferências entre contas, aplicações e estornos ficam de fora.'),
    h('div', { class: 'linha' }, h('span', { class: 'mudo' }, `Centros de custo: ${sp.centers.length ? sp.centers.map(c => centros[c] || c).join(', ') : 'todos'}`), h('button', { class: 'bt txt', onclick: () => escolherCentros(app) }, 'Escolher centros')),
    porConta, lista);
}

/* ---------- Despesas avulsas ---------- */
function editarAvulsa(app, ym, e) {
  const sp = dados(app.state), ps = sp.people, mDias = C.diasNoMes(ym);
  const data = h('input', { type: 'date', name: 'data', required: true, value: e?.date || (hoje().startsWith(ym) ? hoje() : ym + '-01') });
  const valor = dinheiro('valor', e?.amount, { required: true }), status = h('p', { class: 'nota peq', 'aria-live': 'polite' }), partes = h('div', { class: 'pilha j' });
  let modo = e?.mode || 'regra';
  const desenha = () => {
    if (modo === 'regra') { partes.replaceChildren(h('p', { class: 'mudo peq' }, 'Usa a mesma regra dos outros gastos.')); return; }
    const dias = modo === 'dias';
    partes.replaceChildren(h('p', { class: 'mudo peq' }, dias ? `Quantos dias cada pessoa usou ou morou no mês (que tem ${mDias} dias). Quem entrou no dia 16, por exemplo, usou ${mDias - 15}. Quem não usou, deixe 0.` : 'Quanto cabe a cada pessoa. A soma precisa dar o valor da despesa.'),
      h('div', { class: 'grade' }, ps.map(p => campo(p.name, dias ? h('input', { name: 'p_' + p.id, type: 'number', min: 0, max: 31, step: 1, inputmode: 'numeric', value: e?.mode === 'dias' ? e.parts[p.id] ?? 0 : mDias }) : dinheiro('p_' + p.id, e?.mode === 'valores' ? e.parts[p.id] : 0)))), status);
    confere();
  };
  const confere = () => {
    if (modo !== 'valores') { status.replaceChildren(); status.hidden = true; return; } status.hidden = false;
    let t = 0, v = 0; try { v = lerValor(valor.value, 'Valor'); t = ps.reduce((a, p) => a + lerValor(partes.querySelector(`[name="p_${p.id}"]`)?.value, p.name), 0); } catch { }
    status.className = 'nota peq ' + (t === v ? '' : 'aviso'); status.textContent = t === v ? 'A soma confere com o valor.' : `As partes somam ${brl(t)}; a despesa é de ${brl(v)}.`;
  };
  const modos = h('fieldset', null, h('legend', null, 'Como dividir esta despesa'), h('div', { class: 'opcoes' }, [['regra', 'Pela regra escolhida'], ['valores', 'Valores diferentes por pessoa'], ['dias', 'Pelos dias de uso (república)']].map(([k, n]) => h('label', null, h('input', { type: 'radio', name: 'modo', value: k, checked: modo === k, onchange: () => { modo = k; desenha(); } }), n))));
  partes.addEventListener('input', confere); valor.addEventListener('input', confere); desenha();
  return janela(e ? 'Editar despesa avulsa' : 'Incluir despesa avulsa', h('div', { class: 'pilha' },
    h('div', { class: 'grade' }, campo('Data', data), campo('Valor', valor)),
    campo('Descrição', h('input', { name: 'desc', required: true, maxlength: 120, value: e?.desc || '', placeholder: 'Ex.: Aluguel de dezembro' })),
    campo('Quem pagou', seletorPessoa(sp, e?.payer, { name: 'pagou' })), modos, partes),
    { ok: e ? 'Salvar' : 'Incluir', onOk: f => {
      const date = String(f.get('data') || ''), desc = String(f.get('desc') || '').trim().slice(0, 120), amount = lerValor(f.get('valor'), 'Valor');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Informe a data.'); if (!desc) throw new Error('Informe a descrição.'); if (!amount) throw new Error('Informe o valor.');
      let parts = {};
      if (modo === 'valores') { for (const p of ps) { const v = lerValor(f.get('p_' + p.id), p.name); if (v) parts[p.id] = v; } const t = Object.values(parts).reduce((a, b) => a + b, 0); if (t !== amount) throw new Error(`As partes somam ${brl(t)}, mas a despesa é de ${brl(amount)}.`); }
      if (modo === 'dias') { const md = C.diasNoMes(date.slice(0, 7)); for (const p of ps) { const n = Number(f.get('p_' + p.id) || 0); if (!Number.isInteger(n) || n < 0 || n > md) throw new Error(`${p.name}: informe de 0 a ${md} dias.`); if (n) parts[p.id] = n; } if (!Object.keys(parts).length) throw new Error('Informe os dias de pelo menos uma pessoa.'); }
      const n = { id: e?.id || novoId(), date, desc, amount, payer: f.get('pagou'), mode: modo, parts };
      if (e) Object.assign(e, n); else { if (sp.extras.length >= 300) throw new Error('O limite é de 300 despesas avulsas. Exclua as de meses antigos.'); sp.extras.push(n); }
      if (!date.startsWith(ym)) app.params.ym = date.slice(0, 7);
      app.salvar(); toast(e ? 'Despesa atualizada.' : 'Despesa incluída na divisão.');
    } });
}
function avulsas(app, r) {
  const sp = dados(app.state), nome = nomes(sp), lista = sp.extras.filter(e => e.date.startsWith(r.ym)).sort((a, b) => b.date.localeCompare(a.date));
  const como = e => e.mode === 'dias' ? 'pelos dias de uso: ' + Object.entries(e.parts).map(([id, n]) => `${nome(id)} ${n}`).join(', ') : e.mode === 'valores' ? 'em valores por pessoa' : 'pela regra';
  return folha('Despesas avulsas', h('p', { class: 'mudo' }, 'Gastos que não estão nos lançamentos, como o aluguel pago por outra pessoa ou uma conta dividida de um jeito diferente. Na república, use a divisão pelos dias de uso para quem entrou ou saiu no meio do mês.'),
    lista.length ? h('ul', { class: 'pilha j' }, lista.map(e => h('li', { class: 'linha item-lista' },
      h('div', { style: { flex: '1 1 200px' } }, h('strong', null, e.desc), h('p', { class: 'mudo peq' }, `${dia(e.date)} · ${brl(e.amount)} · pagou ${nome(e.payer || sp.people[0]?.id)} · dividida ${como(e)}`)),
      h('button', { class: 'bt txt', 'aria-label': `Editar ${e.desc}`, onclick: () => editarAvulsa(app, r.ym, e) }, 'Editar'),
      h('button', { class: 'bt txt perigo', 'aria-label': `Excluir ${e.desc}`, onclick: async () => { if (await confirmar(`Excluir ${e.desc}`, 'A despesa sai da divisão.', 'Excluir')) { sp.extras = sp.extras.filter(x => x !== e); app.salvar(); } } }, 'Excluir')))) : h('p', { class: 'mudo' }, `Nenhuma despesa avulsa em ${mesNome(r.ym).toLowerCase()}.`),
    h('div', null, h('button', { class: 'bt', onclick: () => editarAvulsa(app, r.ym) }, 'Incluir despesa avulsa')));
}

/* ---------- Acerto por Pix ---------- */
/** QR code em SVG, preto no branco nos dois temas (leitores precisam de contraste). */
function qrSvg(texto) {
  const q = C.qrcode(texto), n = q.tam + 8; let d = '';
  q.m.forEach((l, y) => l.forEach((c, x) => { if (c) d += `M${x + 4} ${y + 4}h1v1h-1z`; }));
  return h('div', { class: 'dv-qr' }, svg('svg', { viewBox: `0 0 ${n} ${n}`, role: 'img', 'aria-label': 'QR code do Pix', 'shape-rendering': 'crispEdges' }, svg('rect', { width: n, height: n, fill: '#ffffff' }), svg('path', { d, fill: '#000000' })));
}
const registra = (app, ym, de, para, valor, date = hoje()) => {
  const sp = dados(app.state), a = { id: novoId(), date, ym, from: de, to: para, amount: valor };
  sp.settlements = [...sp.settlements, a].slice(-500); app.salvar();
  toast('Acerto registrado.', false, { rotulo: 'Desfazer', fn: () => { sp.settlements = sp.settlements.filter(x => x.id !== a.id); app.salvar(); } });
};
function pix(app, ym, t) {
  const sp = dados(app.state), nome = nomes(sp), rec = sp.people.find(p => p.id === t.para);
  let codigo, qr = null; try { codigo = C.payloadPix({ chave: rec.pix, nome: rec.name, valor: t.valor }); } catch (x) { return toast(x.message, true); }
  try { qr = qrSvg(codigo); } catch { qr = h('p', { class: 'nota aviso' }, 'Não consegui desenhar o QR code. Use o Pix copia e cola.'); }
  const caixa = h('textarea', { id: 'dv-pix-codigo', class: 'dv-codigo', readonly: true, rows: 4, 'aria-label': 'Código Pix copia e cola', value: codigo, onfocus: e => e.target.select() });
  const copia = async () => { try { await navigator.clipboard.writeText(codigo); toast('Código copiado. Cole no app do banco.'); } catch { caixa.focus(); caixa.select(); toast('Não consegui copiar sozinho. O código ficou selecionado: copie e cole no app do banco.', true); } };
  return janela(`Pix para ${rec.name}`, h('div', { class: 'pilha' },
    h('p', null, h('strong', null, `${nome(t.de)} paga ${brl(t.valor)} para ${rec.name}`), h('br'), h('span', { class: 'mudo peq' }, `Chave: ${rec.pix}`)),
    qr, h('p', null, termo('pix-copia-cola', 'Pix copia e cola')), caixa,
    h('div', null, h('button', { type: 'button', class: 'bt pri', onclick: copia }, 'Copiar código')),
    h('ol', { class: 'passos-num' }, h('li', null, 'Abra o app do seu banco e entre na área Pix.'), h('li', null, 'Escolha Pix copia e cola e cole o código, ou escolha Ler QR code e aponte a câmera para o quadrado.'), h('li', null, 'Confira o nome de quem recebe e o valor antes de confirmar.'), h('li', null, 'Depois de pagar, toque em Marcar como acertado.')),
    h('p', { class: 'nota peq' }, 'A Gaveta só monta o código. Quem paga é a pessoa, no app do banco. O app não acessa conta nenhuma e não fica sabendo se o Pix foi feito.')),
    { ok: 'Marcar como acertado', cancelar: 'Fechar', onOk: () => registra(app, ym, t.de, t.para, t.valor) });
}
function marcar(app, ym, t) {
  const nome = nomes(dados(app.state));
  return janela('Marcar como acertado', h('div', { class: 'pilha' }, h('p', null, `${nome(t.de)} pagou ${nome(t.para)}.`),
    h('div', { class: 'grade' }, campo('Valor pago', dinheiro('valor', t.valor, { required: true }), 'Se pagou só uma parte, troque o valor.'), campo('Data', h('input', { type: 'date', name: 'data', required: true, value: hoje() })))),
    { ok: 'Registrar acerto', onOk: f => { const v = lerValor(f.get('valor'), 'Valor'); if (!v) throw new Error('Informe o valor pago.'); const d = String(f.get('data') || ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error('Informe a data.'); registra(app, ym, t.de, t.para, v, d); } });
}
function resultado(app, r) {
  const sp = dados(app.state), nome = nomes(sp), ps = sp.people, M = mesNome(r.ym).toLowerCase();
  const frase = !r.total && !r.transf.length && !r.anterior.some(Boolean) ? `Ainda não há gastos para dividir em ${M}.` : !r.transf.length ? `Está tudo certo em ${M}: ninguém deve nada a ninguém.` : r.transf.length === 1 ? `Para acertar ${M}, ${nome(r.transf[0].de)} paga ${brl(r.transf[0].valor)} para ${nome(r.transf[0].para)}.` : `Para acertar ${M}, bastam ${plural(r.transf.length, 'transferência', 'transferências')}.`;
  const sinal = v => v > 0 ? `tem ${brl(v)} a receber` : v < 0 ? `tem ${brl(-v)} a pagar` : 'está em dia';
  const temAnt = r.anterior.some(Boolean), temAc = r.acertos.some(Boolean);
  const cada = h('ul', { class: 'pilha j' }, ps.map((p, i) => h('li', { class: 'item-lista pilha j' },
    h('div', { class: 'linha' }, h('strong', null, p.name), h('span', { class: 'empurra dv-saldo ' + (r.saldo[i] > 0 ? 'pos' : r.saldo[i] < 0 ? 'neg' : '') }, sinal(r.saldo[i]))),
    h('span', { class: 'mudo peq' }, [`Pagou ${brl(r.pago[i])}`, `parte que cabe ${brl(r.deve[i])}`, temAc && `acertos ${brl(r.acertos[i])}`, temAnt && `saldo anterior ${brl(r.anterior[i])}`].filter(Boolean).join(' · ')))));
  const transf = r.transf.length > 0 && h('ul', { class: 'pilha j' }, r.transf.map(t => { const rec = ps.find(p => p.id === t.para); return h('li', { class: 'item-lista pilha j dv-transf' },
    h('p', null, h('strong', null, nome(t.de)), ' paga ', h('strong', { class: 'num' }, brl(t.valor)), ' para ', h('strong', null, nome(t.para))),
    h('div', { class: 'linha' }, rec?.pix ? h('button', { class: 'bt pri', onclick: () => pix(app, r.ym, t) }, 'Gerar Pix') : h('span', { class: 'mudo peq', style: { flex: '1 1 200px' } }, `Para gerar o Pix, inclua a chave de ${nome(t.para)} em Quem divide as contas.`), h('button', { class: 'bt', onclick: () => marcar(app, r.ym, t) }, 'Marcar como acertado'))); }));
  return folha('Quem deve a quem', h('p', { class: 'frase' }, frase), transf,
    r.transf.length > 0 && h('p', { class: 'mudo peq' }, 'O app busca o menor número de transferências: quem mais deve paga primeiro a quem mais tem a receber. Saldo é o que cada pessoa pagou menos a parte que cabia a ela.'),
    h('h3', null, 'Saldo de cada pessoa'), cada,
    tabela(['Pessoa', 'Pagou', 'Parte que cabe', 'Acertos', 'Saldo anterior', 'Saldo'], ps.map((p, i) => [p.name, brl(r.pago[i]), brl(r.deve[i]), brl(r.acertos[i]), brl(r.anterior[i]), brl(r.saldo[i])])));
}

/* ---------- Histórico e períodos ---------- */
function historico(app, r) {
  const sp = dados(app.state), nome = nomes(sp), ym = r.ym, fechado = sp.closed.find(c => c.ym === ym), prox = C.mesSeguinte(ym);
  const acertos = [...sp.settlements].sort((a, b) => b.date.localeCompare(a.date) || b.ym.localeCompare(a.ym)).slice(0, 40), memo = new Map();
  const fechar = async () => {
    if (!await confirmar(`Fechar ${mesNome(ym).toLowerCase()}`, `O que ficou por acertar passa como saldo anterior para ${mesNome(prox).toLowerCase()}, e os gastos de lá começam do zero. Dá para reabrir depois.`, 'Fechar e começar novo período', false)) return;
    sp.closed = [...C.congelaFechados(sp).filter(c => c.ym !== ym), { ym, at: hoje(), ...C.fotoRegra(sp) }].sort((a, b) => a.ym.localeCompare(b.ym)).slice(-60); app.params.ym = prox; app.salvar(); toast(`Período novo: ${mesNome(prox)}.`);
  };
  const reabrir = c => { sp.closed = sp.closed.filter(x => x !== c); app.salvar(); toast(`${mesNome(c.ym)} foi reaberto. O saldo dele não passa mais para o mês seguinte.`); };
  return folha('Acertos e períodos',
    fechado ? h('div', { class: 'nota linha' }, h('span', { style: { flex: '1 1 240px' } }, `${mesNome(ym)} foi fechado em ${dia(fechado.at)}. O que ficou por acertar passou para ${mesNome(prox).toLowerCase()}.`), h('button', { class: 'bt', onclick: () => reabrir(fechado) }, 'Reabrir'))
      : h('div', { class: 'pilha j' }, h('p', { class: 'mudo peq' }, 'Quando o mês terminar, feche o período. O que não foi acertado vira saldo anterior do mês seguinte, e ninguém perde a conta.'), h('div', null, h('button', { class: 'bt', onclick: fechar }, `Fechar ${mesNome(ym).toLowerCase()} e começar novo período`))),
    h('h3', null, 'Histórico de acertos'),
    acertos.length ? h('ul', { class: 'pilha j' }, acertos.map(a => h('li', { class: 'linha item-lista' },
      h('div', { style: { flex: '1 1 200px' } }, h('strong', null, `${nome(a.from)} pagou ${brl(a.amount)} para ${nome(a.to)}`), h('p', { class: 'mudo peq' }, `${dia(a.date)} · conta em ${mesNome(a.ym).toLowerCase()}`)),
      h('button', { class: 'bt txt perigo', 'aria-label': `Desfazer acerto de ${nome(a.from)} para ${nome(a.to)}`, onclick: async () => { if (await confirmar('Desfazer acerto', 'O acerto sai do histórico e o saldo volta a mostrar a dívida.', 'Desfazer')) { sp.settlements = sp.settlements.filter(x => x !== a); app.salvar(); } } }, 'Desfazer')))) : h('p', { class: 'mudo' }, 'Nenhum acerto registrado ainda.'),
    sp.closed.length > 0 && h('details', null, h('summary', null, `Períodos fechados (${sp.closed.length})`), h('ul', { class: 'pilha j' }, [...sp.closed].reverse().map(c => { const x = C.calcula(app.state, c.ym, memo), fica = x.saldo.filter(v => v > 0).reduce((a, b) => a + b, 0);
      return h('li', { class: 'linha item-lista' }, h('div', { style: { flex: '1 1 200px' } }, h('strong', null, mesNome(c.ym)), h('p', { class: 'mudo peq' }, `Gastos divididos ${brl(x.total)} · ${fica ? `ficou ${brl(fica)} por acertar` : 'tudo acertado'} · fechado em ${dia(c.at)}`)),
        h('button', { class: 'bt txt', onclick: () => { app.params.ym = c.ym; app.tela(); scrollTo(0, 0); } }, 'Ver'), h('button', { class: 'bt txt', onclick: () => reabrir(c) }, 'Reabrir')); }))));
}

/* ---------- Tela ---------- */
function espaco(app) {
  if (app.session.active) return h('p', { class: 'nota peq' }, `Você está no grupo ${app.session.spaceName}. Todos os membros dele veem as pessoas, as rendas, as chaves Pix, os gastos e os acertos desta tela.`);
  const gs = app.session.groups || [];
  return h('div', { class: 'nota aviso pilha j' }, h('p', null, 'Você está nas finanças pessoais. Para dividir as contas da casa, o melhor é usar esta tela dentro de um grupo compartilhado: assim todos veem os mesmos gastos e acertos.'),
    gs.length ? h('div', { class: 'linha' }, gs.slice(0, 4).map(g => h('button', { class: 'bt', onclick: () => app.trocaEspaco?.(g.id) }, `Abrir no grupo ${g.name}`))) : h('div', { class: 'linha' }, h('span', { class: 'peq' }, 'Para criar um grupo e convidar quem divide as contas, vá em Segurança e dados.'), h('button', { class: 'bt', onclick: () => app.ir('conta') }, 'Criar um grupo')));
}
function seletorMes(app, ym) {
  const s = app.state, sp = dados(s), ms = [...new Set([...months(s), ...sp.extras.map(e => e.date.slice(0, 7)), ...sp.settlements.map(a => a.ym), mesLocal(), ym])].sort(), i = ms.indexOf(ym);
  const vai = x => { app.params = { ...app.params, ym: x }; if (months(s).includes(x)) app.mes = x; app.tela(); };
  return h('div', { class: 'mes' }, h('button', { class: 'bt', 'aria-label': 'Mês anterior', disabled: i <= 0, onclick: () => vai(ms[i - 1]) }, '‹'), h('select', { id: 'dv-mes', 'aria-label': 'Mês', value: ym, onchange: e => vai(e.target.value) }, [...ms].reverse().map(x => h('option', { value: x }, mesNome(x)))), h('button', { class: 'bt', 'aria-label': 'Próximo mês', disabled: i >= ms.length - 1, onclick: () => vai(ms[i + 1]) }, '›'));
}
function dividir(app, t) {
  const s = app.state, sp = dados(s), ym = /^\d{4}-\d{2}$/.test(app.params.ym || '') ? app.params.ym : app.mes || mesLocal();
  const voltar = h('button', { class: 'bt txt', onclick: () => app.ir('ferramentas') }, 'Todas as ferramentas');
  const topo = [cab(t, voltar, sp.people.length >= 2 && seletorMes(app, ym)), espaco(app)];
  if (!sp.people.length) return [...topo, folha(null, h('div', { class: 'vazio' },
    h('p', { class: 'frase' }, 'Divida as contas da casa sem planilha e sem briga.'),
    h('p', null, 'Serve para casal, família ou república. O app soma os gastos do mês, divide pela regra que vocês escolherem e mostra quem deve a quem com o menor número de Pix.'),
    h('ol', { class: 'passos-num' }, h('li', null, 'Cadastre quem divide as contas, com a renda e a chave Pix se quiser.'), h('li', null, 'Escolha a regra: meio a meio, proporcional à renda ou percentuais combinados.'), h('li', null, 'Confira os gastos do mês e quem pagou cada um.'), h('li', null, 'Veja quem deve a quem e gere o Pix do acerto.')),
    h('button', { class: 'bt pri', onclick: () => editarPessoa(app) }, 'Incluir a primeira pessoa')))];
  const r = { ...C.calcula(s, ym), ym };
  if (sp.people.length < 2) return [...topo, pessoas(app)];
  return [...topo, h('div', { class: 'pilha' }, resultado(app, r), h('div', { class: 'duas' }, regra(app, r), pessoas(app)), gastos(app, r), avulsas(app, r), historico(app, r))];
}

export const TELAS = { dividir: ['Dividir despesas', dividir] };
export const FERR = [['dividir', 'Dividir despesas', 'Divide as contas da casa pela renda ou meio a meio, mostra quem deve a quem e gera o Pix do acerto.']];
export function avisos() { return []; }
export function blocoVisao() { return null; }
