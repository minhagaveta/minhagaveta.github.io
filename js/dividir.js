// Dividir despesas (casal, família, república): regra de divisão, quem pagou, quem deve a quem e o Pix do acerto.
import { h, svg, brl, pct, dia, mesNome, plural, toast, campo, janela, confirmar, tabela, resumoTela, verDetalhes } from './ui.js';
import { parseMoney } from './parsers.js';
import { months, mesLocal } from './finance.js';
import { termo } from './glossario.js';
import { statusMeta } from './metas-calc.js';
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
async function fecharMes(app, ym) {
  const sp = dados(app.state), prox = C.mesSeguinte(ym);
  if (!await confirmar(`Fechar ${mesNome(ym).toLowerCase()}`, `O que ficou por acertar passa como saldo anterior para ${mesNome(prox).toLowerCase()}, e os gastos de lá começam do zero. Dá para reabrir depois.`, 'Fechar e começar novo período', false)) return;
  sp.closed = [...C.congelaFechados(sp).filter(c => c.ym !== ym), { ym, at: hoje(), ...C.fotoRegra(sp) }].sort((a, b) => a.ym.localeCompare(b.ym)).slice(-60); app.params.ym = prox; app.salvar(); toast(`Período novo: ${mesNome(prox)}.`);
}
function historico(app, r) {
  const sp = dados(app.state), nome = nomes(sp), ym = r.ym, fechado = sp.closed.find(c => c.ym === ym), prox = C.mesSeguinte(ym);
  const acertos = [...sp.settlements].sort((a, b) => b.date.localeCompare(a.date) || b.ym.localeCompare(a.ym)).slice(0, 40), memo = new Map();
  const fechar = () => fecharMes(app, ym);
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

/* ---------- Acordo de vocês (casal ou casa) ---------- */
const MODELO = {
  renda: ['Proporcional à renda', 'Cada um paga uma parte das contas da casa do tamanho da própria renda. Quem ganha mais põe mais, e todos comprometem a mesma fatia do que ganham.'],
  igual: ['Meio a meio', 'Cada um paga a mesma parte de cada conta. É o jeito mais simples quando as rendas são parecidas.'],
  conjunta: ['Conta da casa + dinheiro livre', 'Todo mês, cada um põe na conta ou caixinha da casa um valor pela renda. O que sobra é de cada um, para decidir sozinho.'],
  tudo: ['Tudo junto', 'O dinheiro de todos paga a casa, e cada um separa um valor pessoal por mês para gastar sem dar explicação.'],
};
const quem = sp => sp.people.length === 2 ? 'casal' : 'casa';
const concordou = (ac, p) => ac.aceito[p.id] && ac.aceito[p.id] >= ac.desde;
const metasDoGrupo = s => (s.goals?.list || []).filter(m => m.target > 0);
function linhasAporte(a, modelo) {
  return h('ul', { class: 'pilha j dv-aportes' }, a.linhas.map(l => h('li', { class: 'linha item-lista' },
    h('strong', { style: { flex: '1 1 120px' } }, l.nome),
    h('span', { class: 'num' }, `põe ${brl(l.aporte)}`),
    h('span', { class: 'mudo peq', style: { flexBasis: '100%' } }, l.renda ? `${pct(l.pct)} da renda${modelo === 'conjunta' || modelo === 'tudo' ? ` · fica livre ${brl(l.livre)}` : ''}` : 'Sem renda informada.'))));
}
function editarAcordo(app) {
  const s = app.state, sp = dados(s), ac = sp.acordo, metas = metasDoGrupo(s);
  let modelo = ac.modelo || 'renda';
  const casa = dinheiro('casa', ac.orcCasa, { id: 'dv-ac-casa' }), teto = dinheiro('teto', ac.teto, { id: 'dv-ac-teto' });
  const livres = sp.people.map(p => [p, dinheiro('livre_' + p.id, ac.livre[p.id], { id: 'dv-ac-livre-' + p.id })]);
  const diaSel = h('select', { name: 'dia', id: 'dv-ac-dia', value: String(ac.diaConversa || 0) }, h('option', { value: '0' }, 'Sem dia marcado'), Array.from({ length: 28 }, (_, i) => h('option', { value: String(i + 1) }, `Todo dia ${i + 1}`)));
  const exemplo = h('div', { class: 'pilha j', 'aria-live': 'polite' }), campoCasa = h('div'), campoLivre = h('div', { class: 'pilha j' });
  const ler = () => { const v = (el, n) => { try { return lerValor(el.value, n); } catch { return 0; } }; return { modelo, orcCasa: v(casa, 'Orçamento'), teto: v(teto, 'Teto'), livre: Object.fromEntries(livres.map(([p, el]) => [p.id, v(el, p.name)]).filter(([, n]) => n > 0)) }; };
  const desenha = () => {
    const x = ler(), a = C.aportes(sp, modelo, { ...ac, ...x });
    campoCasa.replaceChildren(...(modelo === 'tudo' ? [] : [campo('Quanto custa a casa por mês (opcional)', casa, 'Aluguel, contas, mercado e o que mais for de vocês. Vazio: o exemplo usa R$ 3.000.')]));
    campoLivre.replaceChildren(...(modelo === 'tudo' ? [h('p', { class: 'mudo peq' }, 'Dinheiro pessoal de cada um por mês (o resto da renda vai para a casa):'), h('div', { class: 'grade' }, livres.map(([p, el]) => campo(p.name, el)))] : []));
    exemplo.replaceChildren(h('p', { class: 'peq' }, h('strong', null, a.exemplo ? `Exemplo numa casa de ${brl(a.casa)}:` : `Numa casa de ${brl(a.casa)}:`)), linhasAporte(a, modelo),
      ...a.avisos.map(t => h('p', { class: 'nota aviso peq' }, t)), ...a.erros.map(t => h('p', { class: 'nota erro peq' }, t)));
  };
  const opcoes = h('fieldset', null, h('legend', null, 'Como vocês dividem'), h('div', { class: 'opcoes dv-modelos' }, Object.entries(MODELO).map(([k, [n, d]]) => h('label', { class: 'dv-regra' },
    h('input', { type: 'radio', name: 'modelo', value: k, checked: modelo === k, onchange: () => { modelo = k; desenha(); } }),
    h('span', { class: 'pilha j' }, h('strong', null, k === 'renda' ? termo('divisao-proporcional', n) : n), h('span', { class: 'mudo peq' }, d))))));
  const corpo = h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, `Combinem juntos. O acordo vale para o que entra nesta divisão (os centros de custo escolhidos e as despesas avulsas). O que é de cada um continua no próprio cofre.`),
    opcoes, campoCasa, campoLivre, exemplo,
    h('p', { class: 'mudo peq' }, 'Para dividir pela renda, use a renda líquida (o que cai na conta). Ela está em Quem divide as contas; para calcular o líquido do salário, veja Salário e direitos. Renda que varia: use a média dos últimos 3 meses.'),
    campo('Teto para combinar antes de comprar (opcional)', teto, 'Gasto do grupo a partir deste valor vocês conversam antes. Vazio: sem teto. O app só lembra, nunca bloqueia.'),
    campo('Dia da conversa do mês', diaSel, 'Uma conversa curta, de 20 a 30 minutos, para olhar os números juntos.'),
    metas.length > 0 && h('fieldset', null, h('legend', null, 'Metas de vocês (até 3)'), h('div', { class: 'opcoes' }, metas.slice(0, 12).map(m => h('label', null, h('input', { type: 'checkbox', name: 'meta', value: m.id, checked: ac.metas.includes(m.id) }), m.name)))));
  for (const el of [casa, teto, ...livres.map(([, el]) => el)]) el.addEventListener('input', desenha);
  desenha();
  return janela(ac.modelo ? 'Editar o acordo' : `Acordo do ${quem(sp)}`, corpo, { ok: 'Salvar o acordo', onOk: f => {
    const x = { modelo, orcCasa: lerValor(f.get('casa'), 'Orçamento da casa'), teto: lerValor(f.get('teto'), 'Teto'), diaConversa: +f.get('dia') || 0, metas: f.getAll('meta').slice(0, 3),
      livre: modelo === 'tudo' ? Object.fromEntries(sp.people.map(p => [p.id, lerValor(f.get('livre_' + p.id), p.name)]).filter(([, n]) => n > 0)) : ac.livre };
    if (f.getAll('meta').length > 3) throw new Error('Escolha no máximo 3 metas.');
    const a = C.aportes(sp, modelo, { ...ac, ...x }); if (a.erros.length) throw new Error(a.erros[0]);
    const antes = ac.desde; C.aplicaAcordo(sp, x, hoje()); app.salvar();
    toast(sp.acordo.desde !== antes ? 'Acordo salvo. Agora cada pessoa toca em Concordo.' : 'Acordo atualizado.');
  } });
}
function conversaDoMes(app, r) {
  const s = app.state, sp = dados(s), ac = sp.acordo, ym = r.ym, nome = nomes(sp), c = ac.conversas.find(x => x.ym === ym) || { ym, vitoria: '', notas: '', ajuste: '', combinados: [] };
  const vitoria = h('input', { id: 'dv-cv-vitoria', maxlength: 200, autocomplete: 'off', value: c.vitoria, placeholder: 'Ex.: pagamos o cartão sem juros' });
  const ajuste = h('input', { id: 'dv-cv-ajuste', maxlength: 200, autocomplete: 'off', value: c.ajuste, placeholder: 'Ex.: cozinhar mais em casa nas semanas de jogo' });
  const notas = h('textarea', { id: 'dv-cv-notas', maxlength: 500, rows: 3, value: c.notas });
  const novo = h('input', { id: 'dv-cv-novo', maxlength: 120, autocomplete: 'off', placeholder: 'Ex.: pesquisar outro plano de celular' });
  const quemSel = h('select', { id: 'dv-cv-quem', 'aria-label': 'Quem faz' }, h('option', { value: '' }, 'Todos'), sp.people.map(p => h('option', { value: p.id }, p.name)));
  const grava = (extra = {}) => { C.salvaConversa(sp, { ...c, vitoria: vitoria.value, ajuste: ajuste.value, notas: notas.value, at: hoje(), ...extra }); app.params.abreConversa = true; app.salvar(); };
  const altos = C.acimaDoTeto(s, ym), ant = C.combinadosAnteriores(sp, ym), metas = metasDoGrupo(s).filter(m => ac.metas.includes(m.id));
  const passo = (letra, titulo, ...k) => h('li', { class: 'dv-passo pilha j' }, h('h4', null, `${letra}) ${titulo}`), k);
  return h('details', { class: 'dv-conversa', open: app.params.abreConversa || null, ontoggle: e => { app.params.abreConversa = e.target.open; } },
    h('summary', null, `Conversa de ${mesNome(ym).toLowerCase()} (uns 20 a 30 minutos)`),
    h('p', { class: 'mudo peq' }, 'Um roteiro para conversar sem briga. Qualquer passo pode ser pulado. Comecem pelo que deu certo.'),
    h('ol', { class: 'pilha dv-roteiro' },
      passo('a', 'Uma vitória do mês', campo('O que deu certo?', vitoria)),
      passo('b', 'Os números', h('p', null, `Entraram na divisão ${brl(r.total)} em ${mesNome(ym).toLowerCase()}.`),
        h('p', null, !r.transf.length ? 'Ninguém deve nada a ninguém.' : r.transf.map(t => `${nome(t.de)} paga ${brl(t.valor)} para ${nome(t.para)}`).join('; ') + '.')),
      passo('c', 'Compras acima do teto e o que vem pela frente',
        !ac.teto ? h('p', { class: 'mudo peq' }, 'Vocês não marcaram teto.') : altos.length ? h('ul', { class: 'pilha j' }, altos.map(i => h('li', { class: 'linha item-lista' },
          h('span', { style: { flex: '1 1 180px' } }, `${i.desc} · ${dia(i.date)} · ${brl(i.amount)}`),
          h('button', { class: 'bt txt', onclick: () => { C.marcaCombinado(sp, i); app.params.abreConversa = true; app.salvar(); toast('Marcado como combinado.'); } }, 'Já combinamos')))) : h('p', { class: 'mudo peq' }, `Nenhuma compra do grupo a partir de ${brl(ac.teto)} sem combinar.`),
        h('p', { class: 'mudo peq' }, 'Alguma conta grande nos próximos meses? IPVA, matrícula, viagem? Anote como combinado.')),
      passo('d', 'Metas', metas.length ? h('ul', { class: 'pilha j' }, metas.map(m => { const st = statusMeta(m); return h('li', null, `${m.name}: ${brl(st.tem)} de ${brl(m.target)} (${pct(st.pct)})`); }))
        : h('p', { class: 'mudo peq' }, 'Nenhuma meta escolhida no acordo.'), h('div', null, h('button', { class: 'bt txt', onclick: () => app.ir('metas') }, 'Abrir Reserva e caixinhas'))),
      passo('e', 'Um ajuste, quem faz o quê e a próxima data',
        campo('Um ajuste para o próximo mês', ajuste),
        ant?.combinados.length > 0 && h('div', { class: 'pilha j' }, h('p', { class: 'peq' }, h('strong', null, `Combinados de ${mesNome(ant.ym).toLowerCase()}:`)), h('ul', { class: 'pilha j' }, ant.combinados.map((k, i) => h('li', null, h('label', { class: 'marca-linha' },
          h('input', { type: 'checkbox', id: 'dv-cv-ant-' + i, checked: k.feito, onchange: e => { k.feito = e.target.checked; app.params.abreConversa = true; app.salvar(); } }), `${k.txt}${k.quem ? ` (${nome(k.quem)})` : ''}`))))),
        c.combinados.length > 0 && h('ul', { class: 'pilha j' }, c.combinados.map(k => h('li', { class: 'linha item-lista' }, h('span', { style: { flex: '1 1 180px' } }, `${k.txt}${k.quem ? ` · ${nome(k.quem)}` : ' · todos'}`),
          h('button', { class: 'bt txt perigo', 'aria-label': `Tirar ${k.txt}`, onclick: () => grava({ combinados: c.combinados.filter(x => x !== k) }) }, 'Tirar')))),
        c.combinados.length < C.MAX_COMBINADOS && h('div', { class: 'grade' }, campo('Novo combinado', novo), campo('Quem faz', quemSel)),
        c.combinados.length < C.MAX_COMBINADOS && h('div', null, h('button', { class: 'bt', id: 'dv-cv-incluir', onclick: () => { const t = novo.value.trim(); if (!t) return toast('Escreva o combinado.', true); grava({ combinados: [...c.combinados, { id: novoId(), txt: t, quem: quemSel.value, feito: false }] }); } }, 'Incluir combinado')),
        h('p', { class: 'mudo peq' }, ac.diaConversa ? `Próxima conversa: dia ${ac.diaConversa} de ${mesNome(C.mesSeguinte(ym)).toLowerCase()}.` : 'Marquem o dia da próxima conversa em Editar o acordo.'))),
    campo('Notas da conversa (opcional)', notas, 'O grupo todo lê estas notas. Não escreva nada que alguém não queira compartilhar.'),
    h('div', { class: 'linha' }, h('button', { class: 'bt pri', id: 'dv-cv-guardar', onclick: () => { grava(); toast('Conversa guardada.'); } }, 'Guardar a conversa'),
      !sp.closed.some(x => x.ym === ym) && h('button', { class: 'bt', onclick: () => { grava(); fecharMes(app, ym); } }, 'Fechar o mês')));
}
function acordo(app, r) {
  const s = app.state, sp = dados(s), ac = sp.acordo, Q = quem(sp);
  const fixos = [h('p', { class: 'mudo peq' }, 'O que é seu fica no seu cofre. Ninguém do grupo vê.'),
    h('details', { class: 'dv-explica' }, h('summary', null, 'Isto muda o regime de bens?'), h('p', { class: 'peq' }, 'Não. O "meu, seu e nosso" daqui só organiza o dia a dia: não muda quem é dono dos bens nem o regime de bens do casamento ou da união estável. Em geral, sem pacto ou contrato escrito, vale a comunhão parcial: o que se compra durante a união é dos dois; o que era de antes, herança e doação são de cada um (Código Civil, arts. 1.640 e 1.725). Para mudar ou registrar isso, procure um cartório ou um advogado. A Gaveta não faz pacto nem contrato.')),
    h('details', { class: 'dv-explica' }, h('summary', null, 'Ninguém deve ficar sem acesso ao próprio dinheiro'), h('p', { class: 'peq' }, 'Um acordo é feito para ajudar os dois, não para controlar. Tomar, reter ou controlar o dinheiro, os documentos ou os cartões de alguém contra a vontade da pessoa pode ser violência patrimonial (Lei Maria da Penha, art. 7º, IV). Se isso acontece com você ou com alguém próximo, ligue 180 (Central de Atendimento à Mulher, ligação gratuita) ou procure a Defensoria Pública.'))];
  if (!ac.modelo) return folha(`Acordo de vocês`, h('p', null, 'Combinar as regras do dinheiro evita briga. Escolham juntos como dividir as contas da casa, um teto para conversar antes de uma compra grande e um dia por mês para olhar os números.'),
    h('div', null, h('button', { class: 'bt pri', id: 'dv-ac-montar', onclick: () => editarAcordo(app) }, 'Montar o acordo')), ...fixos);
  const a = C.aportes(sp), rev = C.revisao(sp, hoje()), altos = C.acimaDoTeto(s, r.ym), todos = C.todosConcordam(sp);
  return folha('Acordo de vocês',
    h('p', { class: 'frase' }, MODELO[ac.modelo][0]), h('p', { class: 'mudo peq' }, MODELO[ac.modelo][1]),
    h('p', { class: 'peq' }, h('strong', null, a.exemplo ? `Num exemplo de casa de ${brl(a.casa)}:` : `Para a casa de ${brl(a.casa)} por mês:`)), linhasAporte(a, ac.modelo),
    a.erros.map(t => h('p', { class: 'nota erro peq' }, t)), a.avisos.map(t => h('p', { class: 'nota aviso peq' }, t)),
    h('p', { class: 'peq' }, ac.teto ? `Gastos do grupo a partir de ${brl(ac.teto)}: vocês combinam antes de comprar.` : 'Sem teto para combinar antes de comprar.', ' ', ac.diaConversa ? `Conversa do mês: todo dia ${ac.diaConversa}.` : 'Sem dia marcado para a conversa do mês.'),
    altos.length > 0 && h('p', { class: 'nota aviso' }, `${plural(altos.length, 'compra acima do teto', 'compras acima do teto')} para a conversa.`),
    rev.length > 0 && h('div', { class: 'nota aviso pilha j' }, h('p', null, h('strong', null, 'Quer revisar a divisão? '), rev.join(' ')), h('div', null, h('button', { class: 'bt', onclick: () => editarAcordo(app) }, 'Revisar o acordo'))),
    h('div', { class: 'pilha j' }, h('p', { class: 'peq' }, todos ? `Todos concordaram com o acordo do ${Q}.` : 'Cada pessoa toca em Concordo no próprio aparelho.'),
      h('ul', { class: 'pilha j' }, sp.people.map((p, i) => h('li', { class: 'linha item-lista' }, h('span', { style: { flex: '1 1 140px' } }, p.name),
        concordou(ac, p) ? h('span', { class: 'chip paga', id: 'dv-concordou-' + i }, `Concordou em ${dia(ac.aceito[p.id])}`)
          : h('button', { class: 'bt', id: 'dv-concordo-' + i, 'aria-label': `Concordo (${p.name})`, onclick: () => { C.concordar(sp, p.id, hoje()); app.salvar(); toast(`${p.name} concordou com o acordo.`); } }, 'Concordo'))))),
    conversaDoMes(app, r),
    h('div', { class: 'linha' }, h('button', { class: 'bt txt', id: 'dv-ac-editar', onclick: () => editarAcordo(app) }, 'Editar o acordo')),
    ...fixos,
    app.session.active && h('p', { class: 'mudo peq' }, 'As notas e os combinados ficam com o grupo, mesmo se alguém sair dele.'));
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
  return [...topo, h('div', { class: 'pilha' }, resumoDividir(app, r), avisoAcordo(app), resultado(app, r),
    verDetalhes('dividir', 'Ver o acordo, a regra, os gastos e o histórico', acordo(app, r), h('div', { class: 'duas' }, regra(app, r), pessoas(app)), gastos(app, r), avulsas(app, r), historico(app, r)))];
}
/** Topo: quem deve quanto a quem no mês. */
function resumoDividir(app, r) {
  const nome = nomes(dados(app.state)), M = mesNome(r.ym).toLowerCase(), n = r.transf.length, soma = r.transf.reduce((a, t) => a + t.valor, 0);
  return resumoTela({ rotulo: `Acerto de ${M}`, tom: n ? null : 'pos',
    valor: !n ? 'Nada a acertar' : brl(soma),
    frase: !n ? (r.total ? `Gastos divididos: ${brl(r.total)}. Ninguém deve nada a ninguém.` : 'Ainda sem gastos para dividir neste mês.') : n === 1 ? `${nome(r.transf[0].de)} para ${nome(r.transf[0].para)}. Gastos divididos: ${brl(r.total)}.` : `Em ${plural(n, 'transferência', 'transferências')}. Gastos divididos: ${brl(r.total)}.` });
}
/** O pedido de revisão do acordo pede ação: fica fora do "Ver detalhes". */
function avisoAcordo(app) {
  const sp = dados(app.state); if (!sp.acordo?.modelo) return null;
  const rev = C.revisao(sp, hoje()); if (!rev.length) return null;
  return h('div', { class: 'nota aviso linha' }, h('span', { style: { flex: '1 1 220px' } }, 'Uma renda mudou ou o acordo já fez 6 meses.'), h('button', { class: 'bt', onclick: () => editarAcordo(app) }, 'Rever o acordo'));
}

export const TELAS = { dividir: ['Dividir despesas', dividir] };
export const FERR = [['dividir', 'Dividir despesas', 'Divide as contas da casa pela renda ou meio a meio, com o acordo de vocês, a conversa do mês, quem deve a quem e o Pix do acerto.']];
/** Avisos da Visão geral (só no espaço onde está o acordo): compras acima do teto e "quer revisar a divisão?". Nada sobre gastos pessoais de ninguém. */
export function avisos(app) {
  const s = app.state, sp = s?.split; if (!sp?.acordo?.modelo || sp.people.length < 2) return [];
  const out = [], ir = () => app.ir('dividir'), altos = C.acimaDoTeto(s, mesLocal()).length;
  if (altos) out.push([`${plural(altos, 'compra acima do teto', 'compras acima do teto')} para a conversa do mês.`, 'Ver o acordo', ir]);
  if (C.revisao(sp, hoje()).length) out.push(['Quer revisar a divisão das contas da casa? Uma renda mudou ou o acordo já fez 6 meses.', 'Ver o acordo', ir]);
  return out;
}
export function blocoVisao() { return null; }
