// Tela "Dinheiro esquecido": checklist anual do que conferir (Valores a Receber, PIS antigo, abono, FGTS, IR, notas fiscais,
// pontos, vales, consórcio, ações), na época certa, com o passo a passo e o site oficial. A Gaveta não consulta nada sozinha.
import { h, brl, dia, plural, toast, campo, janela, confirmar, vibra, resumoTela, verDetalhes } from './ui.js';
import { parseMoney } from './parsers.js';
import * as D from './duplicados-calc.js';
import { saldo as saldoVale } from './mercado-calc.js';
import * as C from './esquecido-calc.js';

const cab = t => h('div', { class: 'cab' }, h('h1', null, t));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const reais = c => c ? (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
const dinheiro = (name, c, p = {}) => h('input', { name, inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', value: reais(c), ...p });
const lerValor = (v, rotulo) => { const s = String(v ?? '').trim(); if (!s) return 0; const n = parseMoney(s); if (n == null || n < 0) throw new Error(`${rotulo}: informe um valor como 150,00.`); return n; };
const hoje = () => C.hojeLocal();
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const Mai = s => s[0].toUpperCase() + s.slice(1);
const E = app => app.state.esquecido;
const vales = app => app.state.mercado?.vales || [];
const nomeCentro = (s, c) => [...(s.centers || []), { id: '_receita', name: 'Receita' }].find(x => x.id === c)?.name || 'Outros';
let anoVisto = 0; // ano escolhido nesta visita (não vai para o cofre)
const abertos = new Set(); // itens abertos nesta visita, para não fecharem a cada toque

/** Link só para endereço oficial fixo no código; qualquer outro vira texto. */
const linkOficial = ([url, nome]) => C.urlPermitida(url) ? h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', class: 'bt esq-site' }, nome, ' ↗') : h('span', null, nome);
const alerta = () => h('p', { class: 'nota aviso esq-alerta', role: 'note' }, h('strong', null, 'Cuidado com golpes. '), C.ALERTA, ' Entre sempre pelo endereço oficial, nunca por link de SMS, e-mail ou WhatsApp.');

/* ---------- Perfil (3 perguntas opcionais) ---------- */
function camposPerfil(p) {
  return [
    campo('Em que estado você mora?', h('select', { name: 'uf', value: p.uf }, h('option', { value: '' }, 'Prefiro não dizer'), C.UFS.map(u => h('option', { value: u }, u))), 'Serve para mostrar a nota fiscal do seu estado (SP, RS e MG têm programa com prêmio ou crédito).'),
    campo('Mês em que você nasceu', h('select', { name: 'mes', value: String(p.mesNasc) }, h('option', { value: '0' }, 'Prefiro não dizer'), MESES.map((m, i) => h('option', { value: String(i + 1) }, Mai(m)))), 'O abono salarial é pago pelo mês de nascimento. Sem o mês, a tela mostra a tabela toda.'),
    h('label', { class: 'esq-check' }, h('input', { type: 'checkbox', name: 'antigo', checked: p.antigo }), h('span', null, 'Trabalhei de carteira (ou no serviço público) antes de 1988, ou tenho parente falecido que trabalhou', h('small', { class: 'mudo peq esq-dica' }, 'Mostra as cotas do PIS/Pasep antigo, que podem ser pedidas até setembro de 2028.'))),
    campo('Desde quando está sem carteira assinada? (opcional)', h('input', { type: 'month', name: 'sem', value: p.semCarteira, max: hoje().slice(0, 7) }), 'Com 3 anos seguidos sem carteira, dá para sacar o FGTS de contas antigas. Deixe em branco se está trabalhando de carteira.'),
  ];
}
function lerPerfil(f, p) {
  const uf = f.get('uf'), mes = +f.get('mes'), sem = f.get('sem') || '';
  p.uf = C.UFS.includes(uf) ? uf : ''; p.mesNasc = Number.isInteger(mes) && mes >= 0 && mes <= 12 ? mes : 0; p.antigo = f.get('antigo') === 'on';
  p.semCarteira = /^\d{4}-(0[1-9]|1[0-2])$/.test(sem) ? sem : ''; p.visto = true;
}
function boasVindas(app) {
  const p = E(app).perfil;
  const form = h('form', { class: 'pilha', onsubmit: e => { e.preventDefault(); lerPerfil(new FormData(form), p); app.salvar(); toast('Pronto: a lista mostra só o que vale para você.'); } },
    h('p', null, 'Três perguntas, todas opcionais, para mostrar só o que vale para você. Nada disso sai do seu aparelho sem cifra, e o app não pede CPF nem senha.'),
    camposPerfil(p),
    h('div', { class: 'linha' }, h('button', { class: 'bt pri' }, 'Mostrar minha lista'),
      h('button', { type: 'button', class: 'bt txt', onclick: () => { p.visto = true; app.salvar(); } }, 'Pular as perguntas')));
  return folha('Antes de começar', form);
}
function editarPerfil(app) {
  const p = E(app).perfil;
  return janela('Suas respostas', h('div', { class: 'pilha' }, camposPerfil(p)), { ok: 'Salvar', onOk: f => { lerPerfil(f, p); app.salvar(); toast('Respostas salvas.'); } });
}

/* ---------- Marcar ---------- */
function marcar(app, ano, x, st) {
  const s = app.state, e = E(app), id = x.it.id;
  const aplica = valor => {
    const tirou = x.reg?.st === 'recebido' ? C.limpar(s, ano, id) : null, antes = e.anos[ano]?.[id] ? { ...e.anos[ano][id] } : null;
    C.marcar(e, ano, id, st, { valor, em: hoje() }); app.salvar(); vibra();
    toast(`${x.it.nome}: ${C.ST[st].toLowerCase()}.`, false, { rotulo: 'Desfazer', fn: () => {
      C.volta(e, ano, id, tirou ? tirou.reg : antes); if (tirou?.tx) s.tx.push(tirou.tx); app.salvar(); toast('Desfeito.'); } });
  };
  if (st !== 'achei') return aplica(0);
  return janela(`Achei: ${x.it.nome}`, h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, 'Ótimo! Anote quanto apareceu, se quiser. Quando o dinheiro cair na conta, toque em Já recebi.'),
    campo('Valor que apareceu (opcional)', dinheiro('v', x.reg?.valor || 0, { autofocus: true }))),
  { ok: 'Anotar', onOk: f => aplica(lerValor(f.get('v'), 'Valor')) });
}
/** "Já recebi": valor, data e o lançamento de entrada (criar, ligar a um que existe ou só anotar). */
function receber(app, ano, x) {
  const s = app.state, id = x.it.id, r = x.reg, ligado = r?.txId ? s.tx.find(t => t.id === r.txId) : null;
  const valor = dinheiro('v', r?.valor || 0, { required: true, autofocus: true }), data = h('input', { type: 'date', name: 'd', required: true, max: hoje(), value: r?.em && r.st === 'recebido' ? r.em : hoje() });
  const ops = h('fieldset', { class: 'esq-lanc' }); let escolheu = false;
  const atualiza = () => {
    let v = 0; try { v = lerValor(valor.value, 'Valor'); } catch {}
    const d = /^\d{4}-\d{2}-\d{2}$/.test(data.value) ? data.value : '', marcado = ops.querySelector('input[name=lanc]:checked')?.value;
    if (ligado && r.novo) return ops.replaceChildren(h('legend', null, 'E nos lançamentos?'), h('p', { class: 'mudo' }, `A entrada criada antes (${dia(ligado.date)}, ${brl(ligado.amount)}) será atualizada com o valor e a data novos. Nada é lançado de novo.`));
    let ach = []; if (v && d) {
      ach = C.entradasIguais(s.tx, d, v);
      try { for (const p of D.procuraParecidos(s, { date: d, amount: v, desc: C.descRecebido(id), account: 'Manual', manual: true })) if (p.tx.amount > 0 && !ach.some(a => a.t.id === p.tx.id)) ach.push({ t: p.tx, igual: p.tx.amount === v }); } catch {}
      ach = ach.slice(0, 4);
    }
    const pad = escolheu && marcado && (marcado === 'criar' || marcado === 'nada' || ach.some(a => 'tx:' + a.t.id === marcado)) ? marcado : ach[0]?.igual ? 'tx:' + ach[0].t.id : ligado ? 'tx:' + ligado.id : 'criar';
    if (ligado && !ach.some(a => a.t.id === ligado.id)) ach.unshift({ t: ligado, igual: false });
    const op = (val, titulo, dica) => h('label', null, h('input', { type: 'radio', name: 'lanc', value: val, checked: val === pad, onchange: () => { escolheu = true; } }), h('span', null, h('strong', null, titulo), dica && h('small', { class: 'mudo peq esq-dica' }, dica)));
    ops.replaceChildren(h('legend', null, 'E nos lançamentos?'),
      ach.some(a => a.igual) && h('p', { class: 'nota aviso' }, 'Parece que este dinheiro já está nos lançamentos. Ligar ao que existe evita contar duas vezes.'),
      h('div', { class: 'opcoes' },
        ach.map(a => op('tx:' + a.t.id, `Já está nos lançamentos: ${dia(a.t.date)} ${a.t.desc}`, `${brl(a.t.amount)}, ${nomeCentro(s, a.t.cat)}. Fica ligado, sem criar outro.`)),
        op('criar', 'Lançar a entrada agora', v && d ? `Entra uma entrada de ${brl(v)} em ${dia(d)}, em Receita.` : 'Informe o valor e a data.'),
        op('nada', 'Só anotar aqui', 'Se o dinheiro ainda vai aparecer no extrato que você importa.')));
  };
  valor.addEventListener('input', atualiza); data.addEventListener('input', atualiza); atualiza();
  return janela(`Já recebi: ${x.it.nome}`, h('div', { class: 'pilha' },
    h('div', { class: 'grade' }, campo('Valor recebido', valor), campo('Data em que caiu', data)), ops),
  { ok: 'Registrar', onOk: f => {
    const v = lerValor(f.get('v'), 'Valor'), d = f.get('d'), l = f.get('lanc') || '';
    if (!v) throw new Error('Informe o valor recebido.'); if (d > hoje()) throw new Error('A data não pode ser no futuro.');
    const res = C.receber(s, ano, id, { valor: v, data: d, lancar: l === 'criar', jaLancado: l.startsWith('tx:') ? l.slice(3) : '' });
    if (res.criado) for (const p of C.entradasIguais(s.tx.filter(t => t !== res.criado), d, v)) D.marcaDiferentes?.(s, res.criado.id, p.t.id);
    app.salvar(); vibra();
    toast(`${brl(v)} recuperados${res.criado ? ' e lançados em Receita' : ''}.`, false, { rotulo: 'Desfazer', fn: () => { C.desfazer(s, ano, id, res); app.salvar(); toast('Desfeito.'); } });
  } });
}
async function limpar(app, ano, x) {
  const s = app.state, r = x.reg, criado = r?.st === 'recebido' && r.novo;
  if (criado && !await confirmar('Voltar a conferir', 'A marcação sai e a entrada que o app lançou também. Lançamentos que já estavam no extrato continuam.', 'Voltar a conferir')) return;
  const tirou = C.limpar(s, ano, x.it.id); if (!tirou) return; app.salvar();
  toast('Voltou para a lista a conferir.', false, { rotulo: 'Desfazer', fn: () => { C.volta(E(app), ano, x.it.id, tirou.reg); if (tirou.tx) s.tx.push(tirou.tx); app.salvar(); } });
}

/* ---------- Datas "a confirmar" ---------- */
function editarLotes(app, ano, x) {
  const e = E(app), atual = x.lotes.datas, inputs = [0, 1, 2, 3, 4].map(i => h('input', { type: 'date', name: 'd' + i, value: atual[i] || '', min: `${ano}-01-01`, max: `${ano}-12-31` }));
  return janela(`Lotes da restituição de ${ano}`, h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, `A Receita ainda não publicou o calendário de ${ano}. As datas abaixo seguem o modelo do ano passado. Quando sair o oficial, corrija aqui: só então a Gaveta avisa em cada lote.`),
    h('div', { class: 'grade' }, inputs.map((el, i) => campo(`${i + 1}º lote`, el)))),
  { ok: 'Salvar datas', onOk: f => {
    const ds = [...new Set([0, 1, 2, 3, 4].map(i => f.get('d' + i)).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d) && d.startsWith(String(ano))))].sort();
    if (!ds.length) throw new Error(`Informe pelo menos uma data de ${ano}.`);
    e.datas[ano] = { ...(e.datas[ano] || {}), irLotes: ds }; app.salvar(); toast('Datas dos lotes salvas. A Gaveta avisa em cada uma.');
  } });
}
function editarAuto(app, ano) {
  const e = E(app);
  return janela(`Restituição automática de ${ano}`, h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, 'Se a Receita anunciar a restituição automática este ano, informe a data do pagamento para a Gaveta lembrar você.'),
    campo('Data do pagamento', h('input', { type: 'date', name: 'd', required: true, min: `${ano}-01-01`, max: `${ano}-12-31`, value: e.datas[ano]?.irAuto || '' }))),
  { ok: 'Salvar', onOk: f => { const d = f.get('d'); if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !d.startsWith(String(ano))) throw new Error(`Informe uma data de ${ano}.`); e.datas[ano] = { ...(e.datas[ano] || {}), irAuto: d }; app.salvar(); toast('Data salva.'); } });
}

/* ---------- Vencimentos próprios ---------- */
function editarVenc(app, v, tipo = 'pontos') {
  const e = E(app), base = v || { nome: '', data: '', valor: 0, tipo };
  return janela(v ? `Editar ${v.nome}` : 'Novo vencimento', h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, 'Anote o programa e a data que o app dele mostra. A Gaveta avisa 30 e 7 dias antes. Não anote número de cartão nem senha.'),
    campo('O que vence', h('input', { name: 'n', required: true, maxlength: 60, autocomplete: 'off', value: base.nome, placeholder: 'Ex.: Pontos do cartão, Nota Fiscal Paulista' })),
    campo('Tipo', h('select', { name: 't', value: base.tipo }, Object.entries(C.TIPOS_VENC).map(([k, n]) => h('option', { value: k }, n)))),
    h('div', { class: 'grade' }, campo('Vence em', h('input', { type: 'date', name: 'd', required: true, value: base.data })), campo('Valor (opcional)', dinheiro('v', base.valor), 'Para pontos, deixe em branco.'))),
  { ok: v ? 'Salvar' : 'Incluir', onOk: f => {
    const nome = String(f.get('n') || '').trim().slice(0, 60), d = f.get('d'), valor = lerValor(f.get('v'), 'Valor'), t = C.TIPOS_VENC[f.get('t')] ? f.get('t') : 'outro';
    if (!nome) throw new Error('Diga o que vence.'); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error('Informe a data.');
    if (v) Object.assign(v, { nome, data: d, valor, tipo: t });
    else { if (e.vencimentos.length >= C.MAX_VENC) throw new Error(`O limite é de ${C.MAX_VENC} vencimentos.`); e.vencimentos.push({ id: crypto.randomUUID(), nome, data: d, valor, tipo: t }); }
    e.vencimentos.sort((a, b) => a.data.localeCompare(b.data)); app.salvar(); toast(`${nome} ${v ? 'atualizado' : 'incluído'}.`);
  } });
}
function vencimentosFolha(app) {
  const e = E(app), hj = hoje();
  const linha = v => { const d = C.dias(hj, v.data);
    return h('li', { class: 'linha item-lista' + (d < 0 ? ' esq-passou' : '') }, h('span', null, h('strong', null, v.nome), h('br'),
      h('small', { class: 'mudo' }, `${C.TIPOS_VENC[v.tipo]} · ${d < 0 ? `venceu em ${dia(v.data)}` : d === 0 ? 'vence hoje' : `vence em ${dia(v.data)} (${plural(d, 'dia', 'dias')})`}${v.valor ? ` · ${brl(v.valor)}` : ''}`)),
      h('span', { class: 'empurra linha' }, h('button', { class: 'bt txt', 'aria-label': `Editar ${v.nome}`, onclick: () => editarVenc(app, v) }, 'Editar'),
        h('button', { class: 'bt txt perigo', 'aria-label': `Excluir ${v.nome}`, onclick: () => { const i = e.vencimentos.indexOf(v); e.vencimentos.splice(i, 1); app.salvar(); toast(`${v.nome} excluído.`, false, { rotulo: 'Desfazer', fn: () => { e.vencimentos.splice(i, 0, v); app.salvar(); } }); } }, 'Excluir'))); };
  return folha('Vencimentos: pontos, créditos e cartões-presente',
    h('p', { class: 'mudo' }, 'Pontos, milhas, cashback, créditos de nota fiscal e cartões-presente vencem. Anote aqui e a Gaveta lembra 30 e 7 dias antes.'),
    e.vencimentos.length ? h('ul', { class: 'pilha j', id: 'esq-venc' }, e.vencimentos.map(linha)) : h('p', { class: 'vazio' }, 'Nenhum vencimento anotado.'),
    h('div', { class: 'linha' }, h('button', { class: 'bt', onclick: () => editarVenc(app) }, 'Anotar vencimento')));
}

/* ---------- Cada item ---------- */
function extras(app, ano, x) {
  const it = x.it, p = E(app).perfil;
  if (it.id === 'abono' && x.calendario) { const A = x.calendario, sm = C.REGRAS.salarioMinimo[ano];
    return [h('p', { class: 'mudo peq' }, `Ano-base ${A.anoBase}: quem teve carteira assinada por pelo menos 30 dias, com média de até ${brl(A.teto)} por mês, e está no PIS há 5 anos. Cada mês trabalhado vale 1/12 do salário mínimo${sm ? ` (${brl(sm)} em ${ano})` : ''}.`),
      h('details', { open: !p.mesNasc ? true : null }, h('summary', null, 'Calendário de pagamento pelo mês de nascimento'),
        h('ul', { class: 'esq-cal' }, MESES.map((m, i) => h('li', { class: p.mesNasc === i + 1 ? 'meu' : '' }, h('span', null, Mai(m)), h('span', { class: 'num' }, dia(A.pag[i]))))),
        h('p', { class: 'mudo peq' }, `Consulta a partir de ${dia(A.consulta)}; saque até ${dia(A.fim)}. Para o Pasep (servidor público), o governo publicou a mesma tabela.`))]; }
  if (it.id === 'ir' && x.lotes && !x.lotes.informado && !x.lotes.confirmado) return [h('button', { class: 'bt txt', onclick: () => editarLotes(app, ano, x) }, 'Informar as datas oficiais dos lotes')];
  if (it.id === 'ir' && x.lotes?.informado) return [h('p', { class: 'mudo peq' }, 'Datas informadas por você. ', h('button', { class: 'bt txt', onclick: () => editarLotes(app, ano, x) }, 'Corrigir'))];
  if (it.id === 'ir-auto' && !x.auto?.confirmado) return [h('button', { class: 'bt txt', onclick: () => editarAuto(app, ano) }, 'Saiu a data? Informe aqui')];
  if (it.id === 'vales') { const vs = x.vales;
    return [vs.length ? h('ul', { class: 'pilha j' }, vs.map(v => { let sd = null; try { sd = saldoVale(v, hoje()); } catch {}
      return h('li', { class: 'linha' }, h('span', null, v.nome), h('span', { class: 'num empurra' }, sd ? `saldo estimado ${brl(sd.valor)}` : '—')); })) : h('p', { class: 'mudo peq' }, 'Você ainda não cadastrou vales no Mercado.'),
      h('div', { class: 'linha' }, h('button', { class: 'bt txt', onclick: () => app.ir('mercado') }, vs.length ? 'Conferir o saldo no Mercado' : 'Cadastrar vales no Mercado'), h('button', { class: 'bt txt', onclick: () => editarVenc(app, null, 'presente') }, 'Anotar cartão-presente'))]; }
  if (it.id === 'pontos' || it.id.startsWith('nota-')) return [h('button', { class: 'bt txt', onclick: () => editarVenc(app, null, it.id === 'pontos' ? 'pontos' : 'nota') }, 'Anotar um vencimento')];
  return [];
}
function chip(x) {
  const r = x.reg;
  if (r?.st === 'recebido') return h('span', { class: 'chip paga' }, `Recebido ${brl(r.valor)}`);
  if (r?.st === 'achei') return h('span', { class: 'chip hoje' }, r.valor ? `Achei ${brl(r.valor)}` : 'Achei: falta receber');
  if (r) return h('span', { class: 'chip' }, C.ST[r.st]);
  if (x.aConfirmar) return h('span', { class: 'chip esq-confirmar' }, 'a confirmar');
  return x.grupo === 'depois' ? h('span', { class: 'chip' }, 'mais tarde') : h('span', { class: 'chip esq-agora' }, 'agora é a época');
}
function cartao(app, ano, x) {
  const it = x.it, r = x.reg, feito = x.grupo === 'feito';
  const botoes = r && r.st !== 'achei' ? [h('button', { class: 'bt txt', onclick: () => limpar(app, ano, x) }, 'Voltar a conferir'), r.st === 'recebido' && h('button', { class: 'bt txt', onclick: () => receber(app, ano, x) }, 'Corrigir valor')]
    : x.encerrado && !r ? [] : [
      h('button', { class: 'bt', onclick: () => marcar(app, ano, x, 'nada') }, 'Não tinha nada'),
      h('button', { class: 'bt', onclick: () => marcar(app, ano, x, 'achei') }, r?.st === 'achei' ? 'Mudar valor' : 'Achei'),
      h('button', { class: 'bt' + (r?.st === 'achei' ? ' pri' : ''), onclick: () => receber(app, ano, x) }, 'Já recebi'),
      h('button', { class: 'bt txt', onclick: () => marcar(app, ano, x, 'pular') }, 'Não se aplica'),
      r?.st === 'achei' && h('button', { class: 'bt txt', onclick: () => limpar(app, ano, x) }, 'Voltar a conferir')];
  return h('li', { class: 'esq-item' + (feito ? ' feito' : ''), id: 'esq-' + it.id },
    h('details', { open: abertos.has(it.id) || (!feito && app.params?.item === it.id) ? true : null, ontoggle: e => { if (e.target !== e.currentTarget) return; if (e.currentTarget.open) abertos.add(it.id); else abertos.delete(it.id); } },
      h('summary', null, h('span', { class: 'esq-nome' }, it.nome), chip(x)),
      h('div', { class: 'pilha j esq-corpo' },
        h('p', null, it.curto),
        x.quando && h('p', null, h('strong', null, 'Quando: '), x.quando),
        it.prazo && it.id !== 'pis-antigo' && h('p', { class: 'mudo peq' }, h('strong', null, 'Prazo: '), it.prazo),
        h('ol', { class: 'passos-num' }, it.passos.map(p => h('li', null, p))),
        it.links.length > 0 && h('div', { class: 'linha esq-links' }, it.links.map(linkOficial)),
        extras(app, ano, x),
        r?.em && h('p', { class: 'mudo peq' }, `Marcado em ${dia(r.em)}.`))),
    h('div', { class: 'linha esq-botoes' }, botoes.filter(Boolean)));
}

/* ---------- Tela ---------- */
function tela(app, t) {
  const e = E(app), hj = hoje(), padrao = C.anoChecklist(hj);
  const anos = [...new Set([padrao, +hj.slice(0, 4), ...Object.keys(e.anos).map(Number)])].filter(a => a >= 2026).sort();
  const ano = anos.includes(anoVisto) ? anoVisto : padrao;
  if (!e.perfil.visto) return [cab(t), h('div', { class: 'pilha' }, folha(null, h('p', { class: 'frase' }, 'Tem dinheiro seu parado por aí?'),
    h('p', null, 'Uma vez por ano vale conferir: valores esquecidos em banco, PIS antigo, abono, FGTS de emprego antigo, restituição do IR, nota fiscal, pontos que vencem. A Gaveta não consulta nada sozinha: mostra o que conferir, quando e onde, e guarda quanto você recuperou.'), alerta()), boasVindas(app))];
  const R = C.resumoAno(e, ano, hj, vales(app)), rec = C.recuperadoNoAno(e, ano), recAnt = C.recuperadoNoAno(e, ano - 1);
  const grupos = [['agora', 'Agora é a época'], ['depois', 'Mais tarde'], ['feito', 'Feito']];
  const seletor = anos.length > 1 && h('div', { class: 'linha esq-anos', role: 'group', 'aria-label': 'Ano do checklist' }, anos.map(a => h('button', { class: 'bt' + (a === ano ? ' pri' : ''), 'aria-pressed': String(a === ano), onclick: () => { anoVisto = a; app.tela(); } }, String(a))));
  const pend = R.agora + R.achados;
  const topo = resumoTela({ rotulo: 'Falta conferir agora', valor: pend ? plural(pend, 'item', 'itens') : R.depois ? 'Nada por agora' : 'Tudo conferido', tom: pend ? 'acc' : 'pos',
    frase: pend ? `${plural(pend, 'item', 'itens')} para conferir agora no checklist de ${ano}. Feitos: ${R.feitos} de ${R.total}.` : R.depois ? `Por agora está tudo conferido em ${ano}. ${plural(R.depois, 'item fica', 'itens ficam')} para mais tarde.` : `Checklist de ${ano} concluído.` });
  const lista = g => { const nome = grupos.find(x => x[0] === g)[1], xs = R.lista.filter(x => x.grupo === g); return xs.length > 0 && folha(`${nome} (${xs.length})`, h('ul', { class: 'esq-lista' }, xs.map(x => cartao(app, ano, x)))); };
  return [cab(t), h('div', { class: 'pilha' }, topo,
    folha(null, seletor,
      rec > 0 && h('p', { class: 'nota esq-recuperado' }, h('strong', null, `Você recuperou ${brl(rec)} em ${ano}.`), R.aReceber ? ` Ainda há ${brl(R.aReceber)} achados para receber.` : ''),
      !rec && R.aReceber > 0 && h('p', { class: 'nota' }, `Você achou ${brl(R.aReceber)}. Quando cair na conta, toque em Já recebi.`),
      hj.slice(5, 7) === '01' && recAnt > 0 && h('p', { class: 'mudo' }, `Em ${ano - 1}, você recuperou ${brl(recAnt)}.`),
      alerta()),
    lista('agora'),
    verDetalhes('esquecido', 'Ver o que fica para mais tarde, o que já foi feito e os vencimentos', lista('depois'), lista('feito'),
    vencimentosFolha(app),
    folha('Como não cair em golpe', h('ul', { class: 'pilha j esq-golpe' },
      h('li', null, 'Mensagem dizendo que você tem "valores a receber", "PIS liberado" ou "restituição" com um link é golpe. Apague.'),
      h('li', null, 'Ninguém cobra taxa para liberar dinheiro esquecido. Se pedirem pagamento, é golpe.'),
      h('li', null, 'Nunca passe senha, código que chegou por SMS nem foto de documento por telefone ou mensagem.'),
      h('li', null, 'Digite você mesmo o endereço ou use os botões desta tela: eles só abrem sites oficiais do governo, da Caixa e da B3.'))),
    h('div', { class: 'linha' }, h('button', { class: 'bt txt', onclick: () => editarPerfil(app) }, 'Mudar minhas respostas'))),
    h('p', { class: 'mudo peq' }, `Regras e prazos conferidos em ${dia(C.CONSULTA)} nos sites oficiais. Onde está "a confirmar", o órgão ainda não publicou a regra ou a data deste ano: corrija quando sair. A Gaveta não promete valor: só mostra onde conferir.`))];
}

export const TELAS = { esquecido: ['Dinheiro esquecido', tela] };
export const FERR = [['esquecido', 'Dinheiro esquecido', 'Checklist anual do dinheiro que pode estar parado em seu nome: Valores a Receber, PIS antigo, abono, FGTS, restituição do IR, nota fiscal e pontos que vencem.']];

/** Avisos da Visão geral: vencimento próprio nos próximos 7 dias e o fim do saque do abono (30 dias), se não conferido. */
export function avisos(app) {
  const e = E(app); if (!e?.perfil?.visto) return [];
  const hj = hoje(), ir = () => app.ir('esquecido'), out = [];
  const vs = C.proximosVencimentos(e, hj, 7);
  if (vs.length) out.push([vs.length === 1 ? `${vs[0].nome} vence ${vs[0].dias ? `em ${plural(vs[0].dias, 'dia', 'dias')}` : 'hoje'}.` : `${vs.length} vencimentos de pontos ou créditos nos próximos 7 dias.`, 'Ver dinheiro esquecido', ir]);
  const ano = +hj.slice(0, 4), A = C.abono(ano), r = e.anos[ano]?.abono;
  if (A && (!r || r.st === 'achei')) { const d = C.dias(hj, A.fim); if (d >= 0 && d <= 30) out.push([`O saque do abono salarial ${ano} acaba em ${dia(A.fim)}. Já conferiu se tem direito?`, 'Ver dinheiro esquecido', ir]); }
  return out;
}
export function blocoVisao() { return null; }
