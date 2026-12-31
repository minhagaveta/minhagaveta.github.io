// Quem me deve: dinheiro emprestado a amigos e família (e o que você pegou emprestado), com recebimentos parciais, parcelas, prazos e lembrete gentil.
// Diferente de Dividir despesas (contas da casa, todo mês): aqui ficam os valores avulsos entre pessoas.
import { h, svg, brl, dia, plural, toast, campo, janela, confirmar, vibra, resumoTela, verDetalhes } from './ui.js';
import { parseMoney } from './parsers.js';
import { SPECIAL, TRANSF } from './state.js';
import { termo } from './glossario.js';
import * as D from './duplicados-calc.js';
import { normalizaChave, payloadPix, qrcode } from './dividir-calc.js';
import * as C from './emprestimos-calc.js';

const cab = (t, ...a) => h('div', { class: 'cab' }, h('h1', null, t), a.some(Boolean) && h('div', { class: 'acoes' }, a.filter(Boolean)));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const reais = c => c ? (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
const dinheiro = (name, c, p = {}) => h('input', { name, inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', value: reais(c), ...p });
const lerValor = (v, rotulo) => { const s = String(v ?? '').trim(); if (!s) return 0; const n = parseMoney(s); if (n == null || n < 0) throw new Error(`${rotulo}: informe um valor como 1.250,00.`); return n; };
const hoje = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const dataOk = v => /^\d{4}-\d{2}-\d{2}$/.test(v || '');
const mesmo = (app, st) => { try { return app.state === st; } catch { return false; } };
const TIPOS_CHAVE = { '': 'Descobrir pelo formato', cpf: 'CPF', cnpj: 'CNPJ', celular: 'Celular', email: 'E-mail', aleatoria: 'Chave aleatória' };
/** Garante a chave mesmo num estado que veio de fora do normalizador. */
const dados = s => (s.emprestimos ||= C.normaliza(s).emprestimos);
const nomeDe = (E, id) => E.pessoas.find(p => p.id === id)?.nome || 'Alguém';
const nomeCentro = (s, id) => [...s.centers, ...SPECIAL].find(c => c.id === id)?.name || 'Outros';
const txDe = (s, id) => id ? s.tx.find(t => t.id === id) : null;
const prazoTxt = p => p.dias < 0 ? `era para ${dia(p.data)}` : p.dias === 0 ? 'vence hoje' : p.dias === 1 ? 'vence amanhã' : `vence em ${dia(p.data)}`;
const POR_QUE = 'Empréstimo não é gasto nem receita: o dinheiro sai e depois volta. Por isso, os lançamentos ligados aqui ficam em Transferência entre contas, que fica fora dos gastos do mês, do planejamento e dos relatórios. Se ficassem como gasto, o mês pareceria mais caro; e a devolução pareceria um dinheiro novo.';

/**
 * Muda o estado e grava, com Desfazer. `fn` altera `E` e devolve { novos: [lançamentos a criar], apagados: [lançamentos a tirar], cats: [[lançamento, {cat, review}]] }.
 * O Desfazer volta o módulo como estava, tira os lançamentos criados, devolve os apagados e os centros de custo trocados.
 */
function aplica(app, fn, msg) {
  const s = app.state, E = dados(s), antes = structuredClone(E), r = fn(E, s) || {}, novos = r.novos || [], cats = r.cats || [], apagados = r.apagados || [];
  if (novos.length) s.tx.push(...novos);
  if (apagados.length) { const ids = new Set(apagados.map(t => t.id)); s.tx = s.tx.filter(t => !ids.has(t.id)); }
  app.salvar(); vibra();
  toast(msg, false, { rotulo: 'Desfazer', fn: () => {
    if (!mesmo(app, s)) return toast('Não deu para desfazer: você trocou de finanças.', true);
    const ids = new Set(novos.map(t => t.id)); s.tx = s.tx.filter(t => !ids.has(t.id));
    for (const [t, o] of cats) Object.assign(t, o);
    s.tx.push(...apagados.filter(t => !s.tx.some(x => x.id === t.id)));
    s.emprestimos = antes; app.salvar(); toast('Desfeito.');
  } });
}
/** Troca o centro de custo de um lançamento existente e guarda o anterior para o Desfazer. */
const trocaCentro = (t, cat, cats) => { if (!t || t.cat === cat) return; cats.push([t, { cat: t.cat, review: t.review }]); t.cat = cat; t.review = false; };
/** Lançamento novo do app (passa pela barreira de repetidos antes de gravar). */
const lancamento = (date, desc, amount, cat) => ({ id: crypto.randomUUID(), date, desc, amount, cat, account: 'Manual', fitid: '', importId: '', review: false, manual: true, src: 'manual' });
const linhaTx = (s, t) => `${dia(t.date)} · ${t.desc} · ${brl(t.amount)} · ${nomeCentro(s, t.cat)}`;

/* ---------- Escolher o lançamento (ligar a um que existe, criar um novo ou só anotar) ---------- */
/**
 * Bloco de opções dentro de uma janela. `novo()` monta o lançamento que seria criado (ou null se faltar valor ou data).
 * Mostra, pela barreira única de repetidos, o que já parece ser este dinheiro, mais os candidatos de `extra()`.
 * Devolve { el, atualiza, escolha(form) → { tipo: 'ligar'|'criar'|'nada', tx, parecidos } }.
 */
function escolhaLancamento(app, { novo, extra = () => [], padrao = 'nada', cat = TRANSF }) {
  const s = app.state, el = h('fieldset', { class: 'emp-lanc' }), troca = h('div', { class: 'pilha j', 'aria-live': 'polite' });
  let lista = [], parecidos = [], escolheu = false; // enquanto a pessoa não escolher, a opção marcada acompanha o que a barreira achar
  const marcaTroca = () => {
    const v = el.querySelector('input[name="lanc"]:checked')?.value || '', t = v.startsWith('tx:') ? txDe(s, v.slice(3)) : null;
    troca.replaceChildren(...(t && t.cat !== cat ? [h('label', { class: 'emp-check' }, h('input', { type: 'checkbox', name: 'transf', checked: cat === TRANSF }),
      h('span', null, `Trocar o centro de custo deste lançamento de ${nomeCentro(s, t.cat)} para ${nomeCentro(s, cat)}`, h('small', { class: 'mudo peq emp-dica' }, cat === TRANSF ? 'Recomendado: assim o empréstimo não conta como gasto nem como receita no mês.' : 'A devolução entra no mesmo centro de custo do gasto e abate a parte que não era sua.')))] : []));
  };
  const atualiza = () => {
    const n = novo(), marcado = el.querySelector('input[name="lanc"]:checked')?.value;
    parecidos = n ? D.procuraParecidos(s, n).slice(0, 4) : [];
    const vistos = new Set(parecidos.map(p => p.tx.id)); lista = [...parecidos.map(p => ({ t: p.tx, nivel: p.nivel })), ...extra().filter(t => !vistos.has(t.id)).slice(0, 5).map(t => ({ t }))];
    const ja = C.ligados(dados(s)); lista = lista.filter(x => !ja.has(x.t.id)); parecidos = parecidos.filter(p => !ja.has(p.tx.id));
    const pad = escolheu && marcado && (marcado === 'criar' || marcado === 'nada' || lista.some(x => 'tx:' + x.t.id === marcado)) ? marcado : parecidos.length && lista[0] ? 'tx:' + lista[0].t.id : padrao;
    const op = (v, titulo, dica) => h('label', null, h('input', { type: 'radio', name: 'lanc', value: v, checked: v === pad, onchange: () => { escolheu = true; marcaTroca(); } }), h('span', null, h('strong', null, titulo), dica && h('small', { class: 'mudo peq emp-dica' }, dica)));
    el.replaceChildren(h('legend', null, 'E nos lançamentos?'),
      parecidos.length > 0 && h('p', { class: 'nota aviso' }, 'Parece que este dinheiro já está nos lançamentos. Ligar ao que existe evita contar duas vezes.'),
      h('div', { class: 'opcoes' },
        lista.map(x => op('tx:' + x.t.id, `Já está nos lançamentos: ${dia(x.t.date)} ${x.t.desc}`, `${brl(x.t.amount)}, ${nomeCentro(s, x.t.cat)}${x.nivel ? `. ${D.NIVEIS[x.nivel]} que este.` : ''} Fica ligado, sem criar outro.`)),
        op('criar', 'Lançar agora', n ? `Entra ${n.amount < 0 ? 'uma saída' : 'uma entrada'} de ${brl(Math.abs(n.amount))} em ${dia(n.date)}, em ${nomeCentro(s, n.cat)}.` : 'Informe o valor e a data.'),
        op('nada', 'Só anotar aqui', 'Para dinheiro em espécie, ou se ainda vai chegar no extrato. Depois dá para ligar ao lançamento.')),
      troca);
    marcaTroca();
  };
  const escolha = f => { const v = f.get('lanc') || 'nada'; return v.startsWith('tx:') ? { tipo: 'ligar', tx: txDe(s, v.slice(3)), transf: f.get('transf') === 'on' } : { tipo: v, parecidos }; };
  return { el, atualiza, escolha };
}
/** Aplica a escolha: liga (e troca o centro de custo, se pedido) ou cria o lançamento. Devolve { txId, novo }. */
function aplicaEscolha(s, esc, n, cat, out) {
  if (esc.tipo === 'ligar' && esc.tx) { if (esc.transf) trocaCentro(esc.tx, cat, out.cats); return { txId: esc.tx.id, novo: false }; }
  if (esc.tipo === 'criar' && n) { out.novos.push(n); for (const p of esc.parecidos || []) D.marcaDiferentes(s, n.id, p.tx.id); return { txId: n.id, novo: true }; }
  return { txId: '', novo: false };
}

/* ---------- Pessoas ---------- */
function editarPessoa(app, p) {
  const E = dados(app.state);
  return janela(p ? `Editar ${p.nome}` : 'Incluir pessoa', h('div', { class: 'pilha' },
    campo('Nome ou apelido', h('input', { name: 'nome', required: true, maxlength: 40, autocomplete: 'off', value: p?.nome || '' }), 'Só para você reconhecer. Não precisa do nome completo.')),
  { ok: p ? 'Salvar' : 'Incluir', onOk: f => {
    const nome = String(f.get('nome') || '').trim().slice(0, 40); if (!nome) throw new Error('Informe o nome.');
    if (E.pessoas.some(x => x !== p && x.nome.toLowerCase() === nome.toLowerCase())) throw new Error(`Já existe ${nome} na lista.`);
    if (!p && E.pessoas.length >= C.MAX_PESSOAS) throw new Error(`O limite é de ${C.MAX_PESSOAS} pessoas.`);
    aplica(app, E2 => { if (p) E2.pessoas.find(x => x.id === p.id).nome = nome; else E2.pessoas.push({ id: crypto.randomUUID(), nome }); }, p ? 'Nome alterado.' : `${nome} incluído na lista.`);
  } });
}
async function excluirPessoa(app, p) {
  if (!await confirmar(`Excluir ${p.nome}`, 'A pessoa sai da lista. Ela não tem registros.', 'Excluir')) return;
  aplica(app, E => { E.pessoas = E.pessoas.filter(x => x.id !== p.id); }, `${p.nome} saiu da lista.`);
}

/* ---------- Registro (emprestei, peguei, paguei por alguém) ---------- */
/** Novo registro ou edição. `tx`: lançamento de onde ele nasce ("Isso foi um empréstimo"). */
function registrar(app, { reg, pessoa, tipo, tx } = {}) {
  const s = app.state, E = dados(s), editando = !!reg;
  const tipoIni = reg?.tipo || tipo || (tx && tx.amount > 0 ? 'peguei' : 'emprestei');
  const sel = h('select', { name: 'pessoa', value: reg?.pessoa || pessoa || E.pessoas[0]?.id || '_nova' }, E.pessoas.map(p => h('option', { value: p.id }, p.nome)), h('option', { value: '_nova' }, 'Outra pessoa (nova)'));
  const nova = h('input', { name: 'nova', maxlength: 40, autocomplete: 'off', placeholder: 'Nome ou apelido' }), caixaNova = campo('Nome da pessoa nova', nova);
  const valor = dinheiro('valor', reg?.valor || (tx ? Math.abs(tx.amount) : 0), { required: true }), data = h('input', { type: 'date', name: 'data', required: true, value: reg?.data || tx?.date || hoje() });
  const desc = h('input', { name: 'desc', maxlength: 120, autocomplete: 'off', value: reg?.desc || '', placeholder: 'Ex.: conserto do carro, aluguel, jantar' });
  const modo = h('select', { name: 'modo', value: reg?.parcelas ? 'parcelas' : reg?.prazo ? 'data' : '' }, h('option', { value: '' }, 'Sem prazo combinado'), h('option', { value: 'data' }, 'Uma data'), h('option', { value: 'parcelas' }, 'Em parcelas, uma por mês'));
  const prazo = h('input', { type: 'date', name: 'prazo', value: reg?.prazo || '' }), parc = h('input', { name: 'parcelas', type: 'number', inputmode: 'numeric', min: 2, max: C.MAX_PARCELAS, value: reg?.parcelas || 2 });
  const caixaPrazo = campo('Data combinada', prazo), caixaParc = campo('Quantas parcelas', parc, 'A data acima vira a da primeira parcela.'), resumoParc = h('p', { class: 'mudo peq', 'aria-live': 'polite' });
  const tipos = h('div', { class: 'opcoes' }, Object.entries({ emprestei: 'A pessoa vai te devolver.', paguei: 'Você pagou algo que era da pessoa (a parte dela no jantar, um ingresso). Ela te deve.', peguei: 'Você vai devolver para a pessoa.' })
    .map(([k, d]) => h('label', null, h('input', { type: 'radio', name: 'tipo', value: k, checked: k === tipoIni }), h('span', null, h('strong', null, C.TIPOS[k]), h('small', { class: 'mudo peq emp-dica' }, d)))));
  const tipoAt = () => tipos.querySelector('input:checked')?.value || 'emprestei';
  const nomeAt = () => sel.value === '_nova' ? nova.value.trim() || 'a pessoa' : nomeDe(E, sel.value);
  const v = () => { try { return lerValor(valor.value, 'Valor'); } catch { return 0; } };
  const parcial = () => tx && tipoAt() === 'paguei' && Math.abs(tx.amount) > v();
  const sentidoErrado = t => tx && C.sinal({ tipo: t }) > 0 !== tx.amount < 0;
  // Lançamento: de onde nasceu (tx), ou escolher entre ligar, criar ou só anotar.
  const esc = editando || tx ? null : escolhaLancamento(app, { novo: () => v() && dataOk(data.value) ? lancamento(data.value, C.descLanc(tipoAt(), nomeAt()), C.sinal({ tipo: tipoAt() }) > 0 ? -v() : v(), TRANSF) : null,
    extra: () => C.candidatos(s.tx, E, C.sinal({ tipo: tipoAt() }) > 0 ? -1 : 1, { valor: v() }).filter(t => v() && Math.abs(t.amount) === v() && Math.abs(C.diasEntre(t.date, data.value || t.date)) <= 7) });
  const origem = h('div', { class: 'pilha j', 'aria-live': 'polite' });
  const atualiza = () => {
    caixaNova.hidden = sel.value !== '_nova'; caixaPrazo.hidden = !modo.value; caixaParc.hidden = modo.value !== 'parcelas';
    const n = Math.max(2, Math.min(C.MAX_PARCELAS, parseInt(parc.value, 10) || 2)), val = v();
    resumoParc.textContent = modo.value === 'parcelas' && val && dataOk(prazo.value) ? (() => { const ps = C.parcelasDe({ valor: val, prazo: prazo.value, parcelas: n, movs: [] }); return `${plural(n, 'parcela', 'parcelas')} de ${brl(ps[0].valor)}${ps.at(-1).valor !== ps[0].valor ? ` (a última de ${brl(ps.at(-1).valor)}, para não sobrar centavo)` : ''}, de ${dia(ps[0].data)} a ${dia(ps.at(-1).data)}.`; })() : '';
    if (tx) { const errado = sentidoErrado(tipoAt());
      origem.replaceChildren(h('p', { class: 'nota' }, h('strong', null, 'Nasce do lançamento: '), linhaTx(s, tx)),
        errado ? h('p', { class: 'nota aviso' }, tx.amount < 0 ? 'Este lançamento é uma saída. Uma saída costuma ser Emprestei ou Paguei por alguém.' : 'Este lançamento é uma entrada. Uma entrada costuma ser Peguei emprestado.')
          : tx.cat === TRANSF ? h('p', { class: 'mudo peq' }, 'Ele já está em Transferência entre contas: não conta como gasto nem como receita.')
          : parcial() ? h('p', { class: 'mudo peq' }, `O lançamento é de ${brl(Math.abs(tx.amount))} e só ${brl(val)} são da outra pessoa, então o centro de custo dele fica como está. Quando ela devolver, a entrada vai para o mesmo centro de custo e abate a parte que não era sua.`)
          : h('label', { class: 'emp-check' }, h('input', { type: 'checkbox', name: 'transf', checked: true }), h('span', null, `Trocar o centro de custo de ${nomeCentro(s, tx.cat)} para Transferência entre contas`, h('small', { class: 'mudo peq emp-dica' }, 'Recomendado: assim o empréstimo não conta como gasto nem como receita no mês.')))); }
    esc?.atualiza();
  };
  for (const el of [sel, valor, data, modo, prazo, parc, tipos]) el.addEventListener('input', atualiza);
  tipos.addEventListener('change', atualiza); sel.addEventListener('change', atualiza); modo.addEventListener('change', atualiza);
  atualiza();
  return janela(editando ? 'Editar registro' : 'Novo registro', h('div', { class: 'pilha' },
    h('div', { class: 'grade' }, campo('Pessoa', sel), caixaNova),
    h('fieldset', null, h('legend', null, 'O que aconteceu?'), tipos),
    h('div', { class: 'grade' }, campo('Valor', valor), campo('Data', data)),
    campo('Para que foi (opcional)', desc),
    h('div', { class: 'grade' }, campo('Prazo combinado (opcional)', modo), caixaPrazo, caixaParc), resumoParc,
    origem, esc && esc.el,
    editando && reg.movs.length > 0 && h('p', { class: 'mudo peq' }, `Já ${C.sinal(reg) > 0 ? 'recebido' : 'pago'}: ${brl(C.pago(reg))}. O valor não pode ficar menor que isso.`)),
  { ok: editando ? 'Salvar' : 'Registrar', onOk: f => {
    const val = lerValor(f.get('valor'), 'Valor'), d = String(f.get('data') || ''), t = f.get('tipo') || 'emprestei';
    if (!val) throw new Error('Informe o valor.'); if (!dataOk(d)) throw new Error('Informe a data.');
    if (sentidoErrado(t)) throw new Error(tx.amount < 0 ? 'O lançamento é uma saída: escolha Emprestei ou Paguei por alguém.' : 'O lançamento é uma entrada: escolha Peguei emprestado.');
    if (editando && val < C.pago(reg)) throw new Error(`O valor não pode ser menor que o que já foi ${C.sinal(reg) > 0 ? 'recebido' : 'pago'} (${brl(C.pago(reg))}).`);
    let pid = f.get('pessoa'), nomeNovo = '';
    if (pid === '_nova') { nomeNovo = String(f.get('nova') || '').trim().slice(0, 40); if (!nomeNovo) throw new Error('Informe o nome da pessoa nova.'); const ja = E.pessoas.find(p => p.nome.toLowerCase() === nomeNovo.toLowerCase()); if (ja) { pid = ja.id; nomeNovo = ''; } else pid = crypto.randomUUID(); }
    const m = f.get('modo'), pz = String(f.get('prazo') || ''), np = parseInt(f.get('parcelas'), 10);
    if (m && !dataOk(pz)) throw new Error('Informe a data combinada.');
    if (m === 'parcelas' && !(np >= 2 && np <= C.MAX_PARCELAS)) throw new Error(`As parcelas vão de 2 a ${C.MAX_PARCELAS}.`);
    if (!editando && E.regs.length >= C.MAX_REGS) throw new Error(`O limite é de ${C.MAX_REGS} registros. Exclua registros antigos já acertados.`);
    const nome = nomeNovo || nomeDe(E, pid), campos = { pessoa: pid, tipo: t, valor: val, data: d, desc: String(f.get('desc') || '').trim().slice(0, 120), prazo: m ? pz : '', parcelas: m === 'parcelas' ? np : 0 };
    const escolha = esc && esc.escolha(f), n = escolha?.tipo === 'criar' ? lancamento(d, C.descLanc(t, nome), C.sinal({ tipo: t }) > 0 ? -val : val, TRANSF) : null;
    aplica(app, (E2, st) => {
      const out = { novos: [], cats: [] };
      if (nomeNovo) E2.pessoas.push({ id: pid, nome: nomeNovo });
      if (editando) { Object.assign(E2.regs.find(r => r.id === reg.id), campos); return out; }
      let lig = { txId: '', novo: false };
      if (tx) { lig = { txId: tx.id, novo: false }; if (f.get('transf') === 'on') trocaCentro(tx, TRANSF, out.cats); }
      else if (escolha) lig = aplicaEscolha(st, escolha, n, TRANSF, out);
      E2.regs.push({ id: crypto.randomUUID(), ...campos, ...lig, encerrado: '', movs: [] });
      return out;
    }, editando ? 'Registro alterado.' : `Registrado: ${C.fraseSaldo(nome, C.sinal({ tipo: t }) * val, brl).replace(/^./, c => c.toUpperCase())} neste registro.`);
  } });
}

/* ---------- Recebimento ou pagamento ---------- */
/** `regs`: registros em aberto da mesma direção (de uma pessoa, ou um só). Divide o valor entre eles, do que vence antes ao mais novo. */
function receber(app, regs, { tx } = {}) {
  const s = app.state, E = dados(s), dir = C.sinal(regs[0]), nome = nomeDe(E, regs[0].pessoa), falta = regs.reduce((a, r) => a + C.restante(r), 0);
  const recebe = dir > 0, desde = regs.map(r => r.data).sort()[0], cat = regs.length === 1 ? C.centroDoMov(regs[0], s.tx) : TRANSF;
  const prox = regs.map(r => C.proximo(r, hoje())).filter(Boolean).sort((a, b) => a.data.localeCompare(b.data))[0];
  const valor = dinheiro('valor', tx ? Math.abs(tx.amount) : prox && prox.total > 1 ? prox.falta : falta, { required: true }), data = h('input', { type: 'date', name: 'data', required: true, value: tx?.date || hoje() });
  const v = () => { try { return lerValor(valor.value, 'Valor'); } catch { return 0; } };
  const divide = h('div', { 'aria-live': 'polite' });
  const esc = tx ? null : escolhaLancamento(app, { cat, novo: () => v() && dataOk(data.value) ? lancamento(data.value, C.descLanc(regs[0].tipo, nome, true), recebe ? v() : -v(), cat) : null,
    extra: () => C.candidatos(s.tx, E, recebe ? 1 : -1, { desde, valor: v() }).filter(t => v() && Math.abs(Math.abs(t.amount) - v()) <= Math.max(100, v() * 0.05)) });
  const atualiza = () => {
    const val = v(), partes = val && val <= falta ? C.distribui(regs, val) : [];
    divide.replaceChildren(...(val > falta ? [h('p', { class: 'nota aviso' }, `O valor passa do que falta (${brl(falta)}). Se ${recebe ? `${nome} pagou` : 'você pagou'} a mais, registre a diferença como um empréstimo no sentido contrário.`)]
      : partes.length > 1 ? [h('p', { class: 'mudo peq' }, 'O valor se divide assim, do que vence antes ao mais novo: ', partes.map(p => `${p.reg.desc || dia(p.reg.data)} ${brl(p.valor)}`).join('; '), '.')] : []));
    esc?.atualiza();
  };
  valor.addEventListener('input', atualiza); data.addEventListener('input', atualiza); atualiza();
  const troca = tx && tx.cat !== cat && h('label', { class: 'emp-check' }, h('input', { type: 'checkbox', name: 'transf', checked: cat === TRANSF }), h('span', null, `Trocar o centro de custo de ${nomeCentro(s, tx.cat)} para ${nomeCentro(s, cat)}`, h('small', { class: 'mudo peq emp-dica' }, 'Recomendado: assim a devolução não aparece como dinheiro novo no mês.')));
  return janela(recebe ? `${nome} devolveu` : `Você devolveu para ${nome}`, h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, `Falta ${brl(falta)}${prox ? `; a próxima parte ${prazoTxt(prox)}` : ''}. Pode ser só uma parte: o resto continua aqui.`),
    h('div', { class: 'grade' }, campo(recebe ? 'Valor recebido' : 'Valor pago', valor), campo('Data', data)), divide,
    tx && h('p', { class: 'nota' }, h('strong', null, 'Ligado ao lançamento: '), linhaTx(s, tx)), troca, esc && esc.el),
  { ok: recebe ? 'Registrar recebimento' : 'Registrar pagamento', onOk: f => {
    const val = lerValor(f.get('valor'), 'Valor'), d = String(f.get('data') || '');
    if (!val) throw new Error('Informe o valor.'); if (!dataOk(d)) throw new Error('Informe a data.');
    if (val > falta) throw new Error(`O valor passa do que falta (${brl(falta)}).`);
    const escolha = esc && esc.escolha(f), n = escolha?.tipo === 'criar' ? lancamento(d, C.descLanc(regs[0].tipo, nome, true), recebe ? val : -val, cat) : null, quitou = val === falta;
    aplica(app, (E2, st) => {
      const out = { novos: [], cats: [] };
      let lig = { txId: '', novo: false };
      if (tx) { lig = { txId: tx.id, novo: false }; if (f.get('transf') === 'on') trocaCentro(tx, cat, out.cats); }
      else if (escolha) lig = aplicaEscolha(st, escolha, n, cat, out);
      for (const p of C.distribui(regs.map(r => E2.regs.find(x => x.id === r.id)), val)) p.reg.movs = [...p.reg.movs, { id: crypto.randomUUID(), data: d, valor: p.valor, ...lig }].sort((a, b) => a.data.localeCompare(b.data)).slice(-C.MAX_MOVS);
      return out;
    }, quitou ? (recebe ? `Tudo certo: ${nome} acertou tudo.` : `Tudo certo: você acertou tudo com ${nome}.`) : `${recebe ? 'Recebimento' : 'Pagamento'} de ${brl(val)} registrado. Falta ${brl(falta - val)}.`);
  } });
}

/* ---------- Ligar depois a um lançamento ---------- */
function ligar(app, reg, mov) {
  const s = app.state, E = dados(s), dir = mov ? (C.sinal(reg) > 0 ? 1 : -1) : (C.sinal(reg) > 0 ? -1 : 1), valor = mov ? mov.valor : reg.valor, data = mov ? mov.data : reg.data;
  const cat = mov ? C.centroDoMov(reg, s.tx) : TRANSF;
  const lista = C.candidatos(s.tx, E, dir, { valor }).filter(t => Math.abs(C.diasEntre(t.date, data)) <= 45).slice(0, 8);
  if (!lista.length) return toast(`Não achei ${dir < 0 ? 'saída' : 'entrada'} parecida perto de ${dia(data)}. Se o extrato ainda não foi importado, importe e volte aqui.`, true);
  const ops = h('div', { class: 'opcoes' }, lista.map((t, i) => h('label', null, h('input', { type: 'radio', name: 'tx', value: t.id, checked: i === 0, required: true }), h('span', null, h('strong', null, `${dia(t.date)} ${t.desc}`), h('small', { class: 'mudo peq emp-dica' }, `${brl(t.amount)}, ${nomeCentro(s, t.cat)}${Math.abs(t.amount) === valor ? ', mesmo valor' : ''}`)))));
  return janela('Ligar a um lançamento', h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, `Escolha o lançamento de ${brl(valor)} de ${dia(data)}. Ligar evita lançar duas vezes e mostra aqui de onde veio o dinheiro.`), ops,
    h('label', { class: 'emp-check' }, h('input', { type: 'checkbox', name: 'transf', checked: cat === TRANSF }), h('span', null, `Trocar o centro de custo para ${nomeCentro(s, cat)}`, h('small', { class: 'mudo peq emp-dica' }, cat === TRANSF ? 'Recomendado: empréstimo não é gasto nem receita.' : 'A devolução abate o gasto que não era seu.')))),
  { ok: 'Ligar', onOk: f => {
    const t = txDe(s, f.get('tx')); if (!t) throw new Error('Escolha um lançamento.');
    aplica(app, E2 => { const out = { cats: [] }, r = E2.regs.find(x => x.id === reg.id), alvo = mov ? r.movs.find(m => m.id === mov.id) : r; Object.assign(alvo, { txId: t.id, novo: false }); if (f.get('transf') === 'on') trocaCentro(t, cat, out.cats); return out; }, 'Ligado ao lançamento.');
  } });
}

/* ---------- "Isso foi um empréstimo" a partir de um lançamento ---------- */
function daTx(app, t) {
  const s = app.state, E = dados(s), dir = t.amount < 0 ? 1 : -1;
  const soltos = E.regs.filter(r => !r.txId && C.sinal(r) === dir && r.valor === Math.abs(t.amount) && Math.abs(C.diasEntre(r.data, t.date)) <= 30);
  if (!soltos.length) return registrar(app, { tx: t });
  const ops = h('div', { class: 'opcoes' }, soltos.map((r, i) => h('label', null, h('input', { type: 'radio', name: 'r', value: r.id, checked: i === 0 }), h('span', null, h('strong', null, `Ligar ao registro de ${nomeDe(E, r.pessoa)}`), h('small', { class: 'mudo peq emp-dica' }, `${C.TIPOS[r.tipo]} ${brl(r.valor)} em ${dia(r.data)}${r.desc ? `, ${r.desc}` : ''}. Já está anotado e ainda sem lançamento.`)))),
    h('label', null, h('input', { type: 'radio', name: 'r', value: '' }), h('span', null, h('strong', null, 'Criar um registro novo'), h('small', { class: 'mudo peq emp-dica' }, 'É outro empréstimo.'))));
  return janela('Isso foi um empréstimo', h('div', { class: 'pilha' }, h('p', { class: 'nota' }, linhaTx(s, t)), ops,
    t.cat !== TRANSF && h('label', { class: 'emp-check' }, h('input', { type: 'checkbox', name: 'transf', checked: true }), h('span', null, `Trocar o centro de custo de ${nomeCentro(s, t.cat)} para Transferência entre contas`, h('small', { class: 'mudo peq emp-dica' }, 'Recomendado: empréstimo não é gasto nem receita.')))),
  { ok: 'Continuar', onOk: f => {
    const id = f.get('r');
    if (!id) return setTimeout(() => registrar(app, { tx: t }));
    aplica(app, E2 => { const out = { cats: [] }; Object.assign(E2.regs.find(r => r.id === id), { txId: t.id, novo: false }); if (f.get('transf') === 'on') trocaCentro(t, TRANSF, out.cats); return out; }, 'Ligado ao registro.');
  } });
}

/* ---------- Encerrar, excluir, desfazer recebimento ---------- */
async function encerrar(app, r) {
  const E = dados(app.state), nome = nomeDe(E, r.pessoa), resto = C.restante(r);
  if (!await confirmar('Encerrar sem o restante', `Os ${brl(resto)} que faltam deixam de aparecer como ${C.sinal(r) > 0 ? `valor a receber de ${nome}` : `valor a pagar para ${nome}`}. Acontece quando vira presente ou vocês combinam outra coisa. Dá para reabrir depois.`, 'Encerrar', false)) return;
  aplica(app, E2 => { E2.regs.find(x => x.id === r.id).encerrado = hoje(); }, 'Registro encerrado.');
}
function excluir(app, r) {
  const s = app.state, E = dados(s), criados = [r.novo && r.txId, ...r.movs.filter(m => m.novo).map(m => m.txId)].filter(id => id && txDe(s, id));
  return janela('Excluir registro', h('div', { class: 'pilha' }, h('p', null, `O registro de ${brl(r.valor)} com ${nomeDe(E, r.pessoa)} sai da lista, com os recebimentos e pagamentos dele.`),
    criados.length > 0 && h('label', { class: 'emp-check' }, h('input', { type: 'checkbox', name: 'tx', checked: true }), h('span', null, `Apagar também ${plural(criados.length, 'o lançamento que o app criou', 'os lançamentos que o app criou')} para ele`)),
    h('p', { class: 'mudo peq' }, 'Lançamentos do extrato que estavam só ligados continuam nos lançamentos.')),
  { ok: 'Excluir', perigo: true, onOk: f => {
    const tira = f.get('tx') === 'on' ? new Set(criados) : new Set();
    aplica(app, (E2, st) => { E2.regs = E2.regs.filter(x => x.id !== r.id); return { apagados: st.tx.filter(t => tira.has(t.id)) }; }, 'Registro excluído.');
  } });
}
async function desfazMov(app, r, m) {
  const s = app.state, t = m.novo && txDe(s, m.txId);
  if (!await confirmar(`Desfazer ${C.sinal(r) > 0 ? 'recebimento' : 'pagamento'}`, `${brl(m.valor)} de ${dia(m.data)} volta a contar como ${C.sinal(r) > 0 ? 'a receber' : 'a pagar'}.${t ? ' O lançamento que o app criou para ele também sai.' : ''}`, 'Desfazer')) return;
  aplica(app, E2 => { const x = E2.regs.find(y => y.id === r.id); x.movs = x.movs.filter(y => y.id !== m.id); return { apagados: t ? [t] : [] }; }, `${C.sinal(r) > 0 ? 'Recebimento' : 'Pagamento'} desfeito.`);
}

/* ---------- Lembrete gentil (cobrar) ---------- */
function qrSvg(texto) {
  const q = qrcode(texto), n = q.tam + 8; let d = '';
  q.m.forEach((l, y) => l.forEach((c, x) => { if (c) d += `M${x + 4} ${y + 4}h1v1h-1z`; }));
  return h('div', { class: 'emp-qr' }, svg('svg', { viewBox: `0 0 ${n} ${n}`, role: 'img', 'aria-label': 'QR code do Pix', 'shape-rendering': 'crispEdges' }, svg('rect', { width: n, height: n, fill: '#ffffff' }), svg('path', { d, fill: '#000000' })));
}
function cobrar(app, x) {
  const s = app.state, E = dados(s), abertos = x.abertos.filter(r => C.sinal(r) > 0), nome = x.p.nome, temChave = !!E.chave.pix;
  const prox = abertos.map(r => C.proximo(r, hoje())).filter(Boolean).sort((a, b) => a.data.localeCompare(b.data))[0];
  const modos = Object.entries(C.MODOS).filter(([k]) => k !== 'parcela' || prox?.total > 1);
  const modo = h('select', { name: 'modo', value: prox?.total > 1 && prox.dias <= 3 ? 'parcela' : 'gentil' }, modos.map(([k, n]) => h('option', { value: k }, n)));
  const comPix = h('input', { type: 'checkbox', name: 'pix', disabled: !temChave });
  const texto = h('textarea', { name: 'texto', rows: 9, maxlength: 2000, class: 'emp-msg' }), qr = h('div');
  let gerado = '';
  const valorMsg = () => modo.value === 'parcela' && prox ? prox.falta : x.liquido;
  const codigo = () => { if (!comPix.checked) return ''; try { return payloadPix({ chave: E.chave.pix, nome: E.chave.nome || 'Recebedor', valor: valorMsg() }); } catch { return ''; } };
  const monta = () => {
    const cod = codigo(), novo = C.mensagemCobranca({ nome, valor: x.liquido, itens: abertos.map(r => ({ desc: r.desc, data: r.data })), prox, pix: cod, modo: modo.value, fmt: brl, dia });
    if (!texto.value || texto.value === gerado) texto.value = novo; gerado = novo;
    qr.replaceChildren(...(cod ? [h('details', null, h('summary', null, 'Mostrar QR code para a pessoa ler'), (() => { try { return qrSvg(cod); } catch { return h('p', { class: 'nota aviso' }, 'Não consegui desenhar o QR code. Use o Pix copia e cola.'); } })())] : []));
  };
  modo.addEventListener('change', monta); comPix.addEventListener('change', monta); monta();
  const copiar = async () => { try { await navigator.clipboard.writeText(texto.value); toast('Mensagem copiada. Cole na conversa com a pessoa.'); return true; } catch { texto.focus(); texto.select(); toast('Não consegui copiar sozinho. A mensagem ficou selecionada: copie e cole na conversa.', true); return false; } };
  const podeCompartilhar = typeof navigator.share === 'function';
  return janela(`Lembrar ${nome}`, h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, `${C.fraseSaldo(nome, x.liquido, brl)}. Monte uma mensagem curta e educada: você confere, muda o que quiser e escolhe por onde mandar.`),
    campo('Jeito da mensagem', modo),
    h('label', { class: 'emp-check' }, comPix, h('span', null, 'Incluir o ', termo('pix-copia-cola', 'Pix copia e cola'), ` de ${brl(valorMsg())}`, h('small', { class: 'mudo peq emp-dica' }, temChave ? `Para a sua chave ${E.chave.pix}. A pessoa cola no app do banco e confere o seu nome antes de pagar.` : 'Para incluir, cadastre a sua chave Pix na parte de baixo desta tela.'))),
    campo('Texto da mensagem', texto, 'Mude o que quiser antes de mandar.'), qr,
    podeCompartilhar && h('div', null, h('button', { type: 'button', class: 'bt', onclick: copiar }, 'Só copiar')),
    h('p', { class: 'nota peq' }, 'Nada é enviado sozinho. A Gaveta só monta o texto; quem manda é você, pelo app que escolher.')),
  { ok: podeCompartilhar ? 'Compartilhar' : 'Copiar mensagem', cancelar: 'Fechar', onOk: async f => {
    const t = String(f.get('texto') || '').trim(); if (!t) throw new Error('A mensagem está vazia.');
    if (!podeCompartilhar) { if (!await copiar()) throw new Error('Copie a mensagem selecionada e cole na conversa.'); return; }
    try { await navigator.share({ text: t }); } catch (e) { if (e?.name === 'AbortError') throw new Error('Você fechou o compartilhamento. Nada foi enviado.'); if (!await copiar()) throw new Error('Não deu para compartilhar. Copie a mensagem e cole na conversa.'); }
  } });
}
function editarChave(app) {
  const E = dados(app.state), c = E.chave;
  const tipo = h('select', { name: 'tipo', value: c.tipo || '' }, Object.entries(TIPOS_CHAVE).map(([k, n]) => h('option', { value: k }, n)));
  return janela('Sua chave Pix', h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, 'Serve só para montar o Pix copia e cola dos lembretes, para a pessoa te pagar com um toque. Se preferir não mostrar o CPF, use e-mail, celular ou chave aleatória.'),
    h('div', { class: 'grade' }, campo('Tipo da chave', tipo), campo('Chave Pix', h('input', { name: 'pix', maxlength: 80, autocomplete: 'off', value: c.pix, placeholder: 'e-mail, celular ou chave aleatória' }))),
    campo('Seu nome, como aparece no banco', h('input', { name: 'nome', maxlength: 25, autocomplete: 'off', value: c.nome }), 'Até 25 letras. A pessoa vê esse nome no app do banco antes de confirmar.')),
  { ok: 'Salvar', onOk: f => {
    const k = normalizaChave(f.get('pix'), f.get('tipo') || undefined), nome = String(f.get('nome') || '').trim().slice(0, 25);
    if (k.chave && !nome) throw new Error('Informe o seu nome, para a pessoa conferir antes de pagar.');
    aplica(app, E2 => { E2.chave = { pix: k.chave, tipo: k.tipo, nome: k.chave ? nome : '' }; }, k.chave ? 'Chave Pix salva.' : 'Chave Pix apagada.');
  } });
}

/* ---------- Partes da tela ---------- */
function barra(r) {
  const p = r.valor ? Math.min(100, C.pago(r) / r.valor * 100) : 0;
  return h('div', { class: 'emp-barra', role: 'img', 'aria-label': `${Math.round(p)}% acertado` }, h('i', { style: { width: p + '%' } }));
}
function cartaoReg(app, r) {
  const s = app.state, E = dados(s), nome = nomeDe(E, r.pessoa), d = C.sinal(r) > 0, pg = C.pago(r), resto = C.restante(r), prox = C.proximo(r, hoje()), t = txDe(s, r.txId);
  const titulo = r.tipo === 'peguei' ? `${nome} te emprestou ${brl(r.valor)}` : r.tipo === 'paguei' ? `Você pagou ${brl(r.valor)} por ${nome}` : `Você emprestou ${brl(r.valor)} para ${nome}`;
  const ps = r.parcelas > 1 ? C.parcelasDe(r) : [];
  return h('li', { class: 'emp-reg pilha j' + (resto ? '' : ' acertado') },
    h('div', null, h('strong', null, titulo), h('p', { class: 'mudo peq' }, [dia(r.data), r.desc].filter(Boolean).join(' · '))),
    barra(r),
    h('p', { class: 'peq' }, r.encerrado ? `Encerrado em ${dia(r.encerrado)}${r.valor - pg > 0 ? `, sem os ${brl(r.valor - pg)} restantes` : ''}.` : resto ? `${d ? 'Recebido' : 'Pago'} ${brl(pg)} de ${brl(r.valor)}. Falta ${brl(resto)}.` : `Tudo acertado${r.movs.length ? ` em ${dia(r.movs.at(-1).data)}` : ''}.`,
      prox && h('span', null, ' ', h('span', { class: 'chip' + (prox.dias < 0 ? ' atrasada' : prox.dias <= 3 ? ' hoje' : '') }, `${prox.total > 1 ? `Parcela ${prox.n} de ${prox.total} ` : 'Prazo '}${prazoTxt(prox)}`))),
    ps.length > 0 && h('details', null, h('summary', { class: 'peq' }, `Parcelas (${ps.filter(p => !p.falta).length} de ${ps.length} acertadas)`),
      h('ul', { class: 'emp-parcelas' }, ps.map(p => h('li', { class: 'linha peq' }, h('span', null, `${p.n}ª · ${dia(p.data)}`), h('span', { class: 'empurra num' }, brl(p.valor)), h('span', { class: 'chip' + (!p.falta ? ' paga' : p.data < hoje() ? ' atrasada' : '') }, !p.falta ? 'acertada' : p.pago ? `falta ${brl(p.falta)}` : p.data < hoje() ? 'em aberto' : 'a vencer'))))),
    h('p', { class: 'mudo peq' }, t ? `Lançamento: ${linhaTx(s, t)}${t.cat === TRANSF ? '' : '. Ele ainda conta como gasto ou receita no mês.'}` : 'Sem lançamento ligado.',
      !t && ' ', !t && h('button', { class: 'bt txt', onclick: () => ligar(app, r) }, 'Ligar a um lançamento')),
    r.movs.length > 0 && h('ul', { class: 'emp-movs pilha j' }, r.movs.map(m => { const mt = txDe(app.state, m.txId); return h('li', { class: 'linha peq' },
      h('span', { style: { flex: '1 1 200px' } }, `${dia(m.data)}: ${d ? `${nome} devolveu` : 'você devolveu'} ${brl(m.valor)}`, h('span', { class: 'mudo' }, mt ? ` · lançamento em ${nomeCentro(s, mt.cat)}` : ' · sem lançamento')),
      !mt && h('button', { class: 'bt txt', onclick: () => ligar(app, r, m) }, 'Ligar'),
      h('button', { class: 'bt txt', 'aria-label': `Desfazer ${d ? 'recebimento' : 'pagamento'} de ${dia(m.data)}`, onclick: () => desfazMov(app, r, m) }, 'Desfazer')); })),
    h('div', { class: 'linha' },
      resto > 0 && h('button', { class: 'bt', onclick: () => receber(app, [r]) }, d ? 'Recebi uma parte' : 'Paguei uma parte'),
      h('button', { class: 'bt txt', onclick: () => registrar(app, { reg: r }) }, 'Editar'),
      resto > 0 ? h('button', { class: 'bt txt', onclick: () => encerrar(app, r) }, 'Encerrar sem o restante') : r.encerrado && h('button', { class: 'bt txt', onclick: () => aplica(app, E2 => { E2.regs.find(x => x.id === r.id).encerrado = ''; }, 'Registro reaberto.') }, 'Reabrir'),
      h('button', { class: 'bt txt perigo', 'aria-label': `Excluir registro de ${brl(r.valor)} com ${nome}`, onclick: () => excluir(app, r) }, 'Excluir')));
}
function cartaoPessoa(app, x) {
  const hj = hoje(), proxs = x.abertos.map(r => C.proximo(r, hj)).filter(Boolean).sort((a, b) => a.data.localeCompare(b.data)), prox = proxs[0];
  const acertados = x.regs.filter(C.quitado), aberto = x.abertos.length > 0;
  const regsOrd = [...x.abertos].sort((a, b) => b.data.localeCompare(a.data));
  return h('li', { class: 'item-lista pilha j emp-pessoa' },
    h('div', { class: 'linha' }, h('strong', { class: 'emp-nome' }, x.p.nome), h('span', { class: 'empurra emp-saldo ' + (x.liquido > 0 ? 'pos' : x.liquido < 0 ? 'neg' : '') }, x.liquido > 0 ? `te deve ${brl(x.liquido)}` : x.liquido < 0 ? `você deve ${brl(-x.liquido)}` : 'quites')),
    h('p', { class: 'mudo peq' }, [aberto ? plural(x.abertos.length, 'registro em aberto', 'registros em aberto') : x.regs.length ? 'Nada em aberto' : 'Sem registros ainda',
      x.receber && x.pagar ? `${brl(x.receber)} a receber e ${brl(x.pagar)} a pagar, compensados` : '', prox ? `próxima parte ${prazoTxt(prox)}` : ''].filter(Boolean).join(' · ')),
    h('div', { class: 'linha' },
      x.receber > 0 && h('button', { class: 'bt pri', onclick: () => receber(app, x.abertos.filter(r => C.sinal(r) > 0)) }, `${x.p.nome} devolveu`),
      x.pagar > 0 && h('button', { class: 'bt' + (x.receber ? '' : ' pri'), onclick: () => receber(app, x.abertos.filter(r => C.sinal(r) < 0)) }, 'Eu devolvi'),
      x.liquido > 0 && h('button', { class: 'bt', onclick: () => cobrar(app, x) }, 'Lembrar'),
      h('button', { class: 'bt txt', onclick: () => registrar(app, { pessoa: x.p.id }) }, 'Novo registro'),
      h('button', { class: 'bt txt', onclick: () => editarPessoa(app, x.p) }, 'Renomear'),
      !x.regs.length && h('button', { class: 'bt txt perigo', onclick: () => excluirPessoa(app, x.p) }, 'Excluir')),
    x.regs.length > 0 && h('details', { class: 'emp-detalhe', open: x.regs.length && aberto && app.params?.pessoa === x.p.id ? true : null },
      h('summary', null, aberto ? `Ver ${plural(x.abertos.length, 'registro', 'registros')}` : `Ver histórico (${x.regs.length})`),
      h('ul', { class: 'pilha' }, regsOrd.map(r => cartaoReg(app, r)),
        acertados.length > 0 && h('li', null, h('details', null, h('summary', { class: 'peq' }, `Já acertados (${acertados.length})`), h('ul', { class: 'pilha' }, [...acertados].sort((a, b) => b.data.localeCompare(a.data)).map(r => cartaoReg(app, r))))))));
}
const vista = { dir: -1, n: 6 };
function deLancamentos(app) {
  const s = app.state, E = dados(s), lista = C.candidatos(s.tx, E, vista.dir, { limite: 60 });
  if (!s.tx.length) return null;
  const mostra = lista.slice(0, vista.n), troca = d => { vista.dir = d; vista.n = 6; app.tela(); };
  return folha('Isso foi um empréstimo?',
    h('p', { class: 'mudo' }, 'Sem digitar de novo: escolha o Pix ou a transferência que já está nos lançamentos e diga que foi um empréstimo. O registro nasce com o valor e a data dele, e os dois ficam ligados.'),
    h('div', { class: 'linha emp-abas', role: 'group', 'aria-label': 'Mostrar' },
      h('button', { class: 'bt' + (vista.dir < 0 ? ' pri' : ''), 'aria-pressed': String(vista.dir < 0), onclick: () => troca(-1) }, 'Saídas'),
      h('button', { class: 'bt' + (vista.dir > 0 ? ' pri' : ''), 'aria-pressed': String(vista.dir > 0), onclick: () => troca(1) }, 'Entradas')),
    mostra.length ? h('ul', { class: 'pilha j' }, mostra.map(t => h('li', { class: 'linha item-lista' },
      h('div', { style: { flex: '1 1 200px' } }, h('strong', null, t.desc), h('p', { class: 'mudo peq' }, `${dia(t.date)} · ${brl(t.amount)} · ${nomeCentro(s, t.cat)}`)),
      h('button', { class: 'bt', 'aria-label': `Isso foi um empréstimo: ${t.desc}, ${dia(t.date)}`, onclick: () => daTx(app, t) }, 'Isso foi um empréstimo')))) : h('p', { class: 'mudo' }, vista.dir < 0 ? 'Nenhuma saída livre nos lançamentos.' : 'Nenhuma entrada livre nos lançamentos.'),
    lista.length > vista.n && h('div', null, h('button', { class: 'bt txt', onclick: () => { vista.n += 12; app.tela(); } }, 'Mostrar mais')),
    h('p', { class: 'mudo peq' }, vista.dir < 0 ? 'Saídas viram Emprestei ou Paguei por alguém.' : 'Entradas viram Peguei emprestado, ou uma devolução: para devolução, use o botão da pessoa.'));
}
function comoFunciona(app) {
  const E = dados(app.state);
  return folha('Como funciona',
    h('details', null, h('summary', null, 'Por que o empréstimo fica fora dos gastos'), h('p', null, POR_QUE),
      h('p', null, 'Em Paguei por alguém, quando só parte do gasto era da outra pessoa (a metade do jantar, por exemplo), o lançamento continua no centro de custo dele. A devolução entra no mesmo centro e abate a parte que não era sua.')),
    h('details', null, h('summary', null, 'Recebimentos em partes e parcelas'), h('p', null, 'Registre cada valor que chegar, mesmo pequeno. O app soma, mostra quanto falta e, se houver parcelas, marca da primeira para a última. Quando a pessoa devolve um valor que cobre mais de um registro, ele se divide do que vence antes ao mais novo.')),
    h('details', null, h('summary', null, 'E a tela Dividir despesas?'), h('p', null, 'Dividir despesas é para as contas da casa, todo mês, entre quem mora junto. Esta tela é para valores avulsos: um empréstimo para um amigo, a parte de alguém num presente, o dinheiro que você pegou com a família.'),
      h('button', { class: 'bt txt', onclick: () => app.ir('dividir') }, 'Abrir Dividir despesas')),
    h('div', { class: 'linha' }, h('span', { class: 'peq', style: { flex: '1 1 220px' } }, E.chave.pix ? `Sua chave Pix para os lembretes: ${E.chave.pix} (${E.chave.nome}).` : 'Cadastre a sua chave Pix para o lembrete já levar o Pix copia e cola.'), h('button', { class: 'bt', onclick: () => editarChave(app) }, E.chave.pix ? 'Trocar chave Pix' : 'Cadastrar chave Pix')));
}

/* ---------- Tela ---------- */
/**
 * A tela Quem me deve. Na tela Dívidas e empréstimos ela entra sem o botão de voltar às ferramentas e sem o resumo do topo
 * (o topo de lá já mostra os dois totais): { voltar: false, resumo: false }.
 */
export function telaEmprestimos(app, titulo, { voltar: comVoltar = true, resumo: comResumo = true } = {}) {
  const s = app.state, E = dados(s), r = C.resumo(E);
  const voltar = comVoltar && h('button', { class: 'bt txt', onclick: () => app.ir('ferramentas') }, 'Todas as ferramentas'), novo = h('button', { class: 'bt pri', onclick: () => registrar(app) }, 'Novo registro');
  const grupo = app.session?.active && h('p', { class: 'nota peq' }, `Você está no grupo ${app.session.spaceName}. Todos os membros dele veem esta tela.`);
  if (!E.pessoas.length) return [cab(titulo, voltar), grupo, folha(null, h('div', { class: 'vazio' },
    h('p', { class: 'frase' }, 'Anote quem te deve, e quem você deve, sem constrangimento.'),
    h('p', null, 'Para o dinheiro emprestado a amigos e família, a parte de alguém que você pagou e o que você pegou emprestado. O app soma os recebimentos em partes, lembra dos prazos e ajuda a mandar um lembrete educado.'),
    h('ol', { class: 'passos-num' }, h('li', null, 'Registre o empréstimo, ou escolha o Pix que já está nos lançamentos.'), h('li', null, 'Quando a pessoa devolver, mesmo que uma parte, toque em devolveu.'), h('li', null, 'Se combinaram prazo, o app avisa na Visão geral.')),
    h('div', null, h('button', { class: 'bt pri', onclick: () => registrar(app) }, 'Registrar o primeiro')))), deLancamentos(app), comoFunciona(app)].filter(Boolean);
  const ord = [...r.pessoas].sort((a, b) => (b.abertos.length > 0) - (a.abertos.length > 0) || Math.abs(b.liquido) - Math.abs(a.liquido) || a.p.nome.localeCompare(b.p.nome));
  const alertas = C.alertas(E, hoje());
  const frase = !r.receber && !r.pagar ? 'Está tudo acertado: ninguém te deve e você não deve a ninguém.' : r.receber && r.pagar ? `Te devem ${brl(r.receber)} e você deve ${brl(r.pagar)}.` : r.receber ? `Te devem ${brl(r.receber)} no total.` : `Você deve ${brl(r.pagar)} no total.`;
  return [cab(titulo, voltar, novo), grupo,
    comResumo && resumoTela({ rotulo: r.receber || !r.pagar ? 'A receber' : 'A pagar', valor: brl(r.receber || r.pagar), tom: r.receber ? 'pos' : null, frase }),
    alertas.length > 0 && h('ul', { class: 'pilha j' }, alertas.slice(0, 4).map(a => h('li', { class: 'nota' + (a.passou ? ' aviso' : '') }, textoAlerta(a)))),
    folha('Pessoas', h('ul', { class: 'pilha j' }, ord.slice(0, 5).map(x => cartaoPessoa(app, x))),
      ord.length > 5 && verDetalhes('emp-pessoas', `Ver as outras ${ord.length - 5} pessoas`, h('ul', { class: 'pilha j' }, ord.slice(5).map(x => cartaoPessoa(app, x)))),
      h('div', null, h('button', { class: 'bt txt', onclick: () => editarPessoa(app) }, 'Incluir pessoa'))),
    verDetalhes('emprestimos', 'Ver os totais, os lançamentos e como funciona',
      folha('Totais', h('dl', { class: 'trio' }, [['A receber', brl(r.receber)], ['A pagar', brl(r.pagar)], ['Pessoas com algo em aberto', String(r.pessoas.filter(x => x.liquido).length)]].map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b)))),
        h('p', { class: 'mudo peq' }, 'Cada pessoa aparece com o saldo já compensado: se você emprestou R$ 300 e pegou R$ 100 com a mesma pessoa, ela te deve R$ 200. Os empréstimos ligados aos lançamentos ficam em Transferência entre contas, fora dos gastos do mês.')),
      deLancamentos(app), comoFunciona(app))].filter(Boolean);
}
/** Texto de um prazo, sem julgamento. */
function textoAlerta(a) {
  const p = a.prox, quando = p.dias < 0 ? `era em ${dia(p.data)} e segue em aberto` : p.dias === 0 ? 'vence hoje' : p.dias === 1 ? 'vence amanhã' : `vence em ${dia(p.data)}`;
  const qual = C.sinal(a.reg) > 0 ? (p.total > 1 ? `A parcela ${p.n} de ${p.total} combinada com ${a.pessoa}` : `O prazo combinado com ${a.pessoa}`) : (p.total > 1 ? `A parcela ${p.n} de ${p.total} da sua devolução para ${a.pessoa}` : `A sua devolução para ${a.pessoa}`);
  return `${qual} (${brl(p.falta)}) ${quando}.`;
}

export const TELAS = { emprestimos: ['Quem me deve', (app, t) => telaEmprestimos(app, t)] };
/** Totais de Quem me deve (a receber, a pagar e por pessoa), para o topo de Dívidas e empréstimos. */
export const totaisEmprestimos = app => C.resumo(dados(app.state));
export const FERR = [['emprestimos', 'Quem me deve', 'Anota o dinheiro emprestado a amigos e família (e o que você pegou), com devoluções em partes, prazos e um lembrete educado.']];
export function avisos(app) {
  const E = app.state?.emprestimos; if (!E?.regs?.length) return [];
  const al = C.alertas(E, hoje()), ver = p => () => app.ir('emprestimos', { pessoa: p });
  const out = al.slice(0, 2).map(a => [textoAlerta(a), 'Ver', ver(a.reg.pessoa)]);
  if (al.length > 2) out.push([`Há mais ${plural(al.length - 2, 'prazo combinado', 'prazos combinados')} para conferir em Quem me deve.`, 'Ver', ver('')]);
  return out;
}
export function blocoVisao(app) {
  const E = app.state?.emprestimos; if (!E?.regs?.length) return null;
  const r = C.resumo(E); if (!r.receber) return null;
  const n = r.pessoas.filter(x => x.liquido > 0).length;
  return h('section', { class: 'folha pilha emp-visao' }, h('div', { class: 'linha' },
    h('span', { style: { flex: '1 1 220px' } }, h('strong', null, `Te devem ${brl(r.receber)}`), h('span', { class: 'mudo' }, ` (${plural(n, 'pessoa', 'pessoas')}).`)),
    h('button', { class: 'bt', onclick: () => app.ir('emprestimos') }, 'Quem me deve')));
}
