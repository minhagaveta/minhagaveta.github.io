// Telas de: fechamento do mês e do ano. Todo dia 1º o app mostra o resumo do mês que passou e sugere um ajuste para o seguinte.
// No Ano: o ano em poucos números e um roteiro de 6 passos para montar o ano seguinte, com prévia e Desfazer.
import { h, brl, dec, dia, mesNome, plural, toast, janela, confirmar, vibra, campo, resumoTela, verDetalhes } from './ui.js';
import { parseMoney } from './parsers.js';
import * as A from './anuais-calc.js';
import * as P from './plano.js';
import { termo } from './glossario.js';
import * as C from './fechamento-calc.js';
import { notaDoMes, faixa as faixaNota } from './nota-calc.js';

const cab = (t, ...a) => h('div', { class: 'cab' }, h('h1', null, t), a.some(Boolean) && h('div', { class: 'acoes' }, a.filter(Boolean)));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const trio = itens => h('dl', { class: 'trio' }, itens.filter(Boolean).map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b))));
const hoje = () => C.hojeLocal();
const NOME_METODO = k => P.METODOS[k]?.nome || '';
const TIPO = { reserva: 'Reserva de emergência', cofrinho: 'Cofrinho', caixinha: 'Caixinha', anual: 'Caixinha de despesa do ano' };
const pctTxt = n => `${dec(n)}%`;

/** Plano do mês (a foto guardada no fechamento ou o plano de hoje) já calculado por plano.js. Nunca quebra a tela. */
const metodoHoje = s => { try { return (P.metodoAtual ? P.metodoAtual(s) : s.plan.method) || ''; } catch { return s.plan.method || ''; } };
function planoDe(s, ym) {
  const { plan, foto } = C.planoDoFechamento(s, ym), k = foto != null ? plan.method : metodoHoje(s);
  if (!k || !P.METODOS[k]) return { plano: null, foto, plan };
  try { return { plano: P.planoDoMes({ ...s, plan }, ym, k), foto, plan }; } catch (e) { console.warn(e); return { plano: null, foto, plan }; }
}
/** Ao abrir: marca o mês como fechado e guarda a foto do plano que valia nele (só valores, sem redesenhar). */
function registraAbertura(app, ym) {
  const s = app.state, f = s.fech; let mudou = false;
  if (!f.vistos.includes(ym)) { C.marcaVisto(s, ym); mudou = true; }
  const k = metodoHoje(s); if (k && !f.planos[ym]) { f.planos = Object.fromEntries([...Object.entries(f.planos), [ym, C.fotoDoPlano(s.plan, hoje(), k)]].sort(([a], [b]) => a.localeCompare(b)).slice(-C.MAX_PLANOS)); mudou = true; }
  if (mudou) app.session.save();
}

/* ---------- Partes da tela ---------- */
function seletor(app, meses, ym) {
  if (meses.length < 2) return null;
  const i = meses.indexOf(ym), vai = m => { app.params = { ...app.params, mes: m }; app.tela(); };
  return h('div', { class: 'mes' }, h('button', { class: 'bt', 'aria-label': 'Mês anterior', disabled: i >= meses.length - 1, onclick: () => vai(meses[i + 1]) }, '‹'),
    h('select', { 'aria-label': 'Mês fechado', value: ym, onchange: e => vai(e.target.value) }, meses.map(m => h('option', { value: m }, mesNome(m)))),
    h('button', { class: 'bt', 'aria-label': 'Mês seguinte', disabled: i <= 0, onclick: () => vai(meses[i - 1]) }, '›'));
}

/** Topo do mês: sobrou ou faltou, com Compartilhar e o atalho para os ajustes. */
function resumoMes(app, f) {
  const sm = f.sm, n = f.sug.filter(x => !C.foiAplicada(app.state, f.ym, x.id)).length;
  return resumoTela({ rotulo: `Fechamento de ${mesNome(f.ym).toLowerCase()}`, tom: sm.surplus >= 0 ? 'pos' : 'neg',
    valor: `${sm.surplus >= 0 ? 'Sobrou' : 'Faltou'} ${brl(Math.abs(sm.surplus))}`,
    frase: `Entrou ${brl(sm.income)} e saiu ${brl(sm.spend)}.${sm.taxa != null ? ` Taxa de poupança: ${pctTxt(sm.taxa)}.` : ''}`,
    acoes: [n > 0 && [`Ver ${n === 1 ? 'o ajuste' : 'os ajustes'} para ${mesNome(C.somaMes(f.ym, 1)).toLowerCase()}`, () => document.getElementById('sugestoes')?.scrollIntoView({ behavior: 'smooth' }), 'pri'], ['Compartilhar resumo', () => compartilhar(f)]].filter(Boolean) });
}
function topo(app, f, seq) {
  const sm = f.sm, ym = f.ym;
  return h('section', { class: 'folha pilha fech-topo' },
    h('div', { class: 'linha' }, h('span', { class: 'fech-selo' }, `Fechamento de ${mesNome(ym).toLowerCase()}`), seq.meses > 1 && h('span', { class: 'chip fech-seq', title: 'Meses seguidos em que você abriu o fechamento' }, `${seq.meses} meses seguidos fechados`)),
    h('ul', { class: 'fech-frases' }, f.frases.map((x, i) => h('li', { class: i < 2 ? 'forte' : null }, x))),
    trio([['Entrou', brl(sm.income)], ['Saiu', brl(sm.spend)], [sm.surplus >= 0 ? 'Sobrou' : 'Faltou', brl(Math.abs(sm.surplus))], sm.taxa != null && [termo('taxa-poupanca', 'Taxa de poupança'), pctTxt(sm.taxa)]]),
    h('div', { class: 'linha nao-print' }, h('button', { class: 'bt', onclick: () => print() }, 'Imprimir ou salvar PDF')));
}

/** Linha planejado x real (o marcador é o planejado ou o normal). Só fica vermelha a linha que conta como estouro. */
function linhaComparada(l, refTxt, estourou) {
  const max = Math.max(l.alvo || 0, l.real, 1), dif = l.real - (l.alvo || 0), perto = Math.abs(dif) < 100;
  const estado = !l.alvo ? '' : estourou ? 'passou' : l.atingir ? (dif >= 0 ? 'ok' : 'falta') : dif <= 0 ? 'ok' : '';
  const txt = !l.alvo ? (refTxt === 'Normal' ? 'Sem gasto nos meses anteriores' : 'Sem valor planejado') : l.atingir ? (dif >= 0 ? 'Chegou ao valor' : `Faltaram ${brl(-dif)}`)
    : perto ? `Igual ao ${refTxt.toLowerCase()}` : refTxt === 'Normal' ? `${brl(Math.abs(dif))} ${dif > 0 ? 'acima' : 'abaixo'} do normal` : dif > 0 ? `Passou ${brl(dif)}` : `Sobraram ${brl(-dif)}`;
  return h('li', { class: 'meta-linha ' + estado },
    h('div', { class: 'linha' }, h('strong', null, l.nome, l.pct != null && h('span', { class: 'mudo' }, ` (${l.pct}%)`)), h('span', { class: 'empurra num' }, brl(l.real), l.alvo ? h('span', { class: 'mudo' }, ` de ${brl(l.alvo)}`) : null)),
    h('div', { class: 'medidor' }, h('i', { style: { width: Math.min(100, l.real / max * 100) + '%' } }), l.alvo ? h('b', { style: { left: Math.min(100, l.alvo / max * 100) + '%' }, title: `${refTxt}: ${brl(l.alvo)}` }) : null),
    h('div', { class: 'linha peq' }, h('span', { class: 'mudo' }, l.alvo ? `${refTxt}: ${brl(l.alvo)}` : ''), h('span', { class: 'empurra estado' }, txt)));
}

function ondeEstourou(app, f, ctx) {
  const e = f.est, plano = ctx.plano, k = plano?.metodo;
  const ref = e.modo === 'plano' ? 'Planejado' : 'Normal';
  const origem = e.modo === 'plano'
    ? h('p', { class: 'mudo peq' }, `Comparado com o plano pelo método ${NOME_METODO(k)}${ctx.foto ? `, com os valores de quando você abriu este fechamento (${dia(ctx.foto)})` : ', como está hoje'}${plano.personalizado ? ' e os grupos que você personalizou' : ''}. Renda considerada: ${brl(plano.renda?.valor || 0)}.`)
    : f.norm.meses ? h('p', { class: 'mudo peq' }, ['Sem um método de planejamento, cada ', termo('centro-custo', 'centro de custo'), ` é comparado com o seu normal: a mediana de ${f.norm.meses === 1 ? mesNome(f.norm.de).toLowerCase() : `${mesNome(f.norm.de).toLowerCase()} a ${mesNome(f.norm.ate).toLowerCase()}`}. Passar R$ 50 e 15% do normal conta como estouro.`])
      : h('p', { class: 'mudo peq' }, 'Este é o primeiro mês com lançamentos, então ainda não há um normal para comparar.');
  let linhas = e.linhas;
  if (k === 'kakebo') linhas = [...e.linhas, ...(plano.linhas || []).map(l => ({ tipo: 'grupo', chave: l.chave, nome: l.nome, alvo: 0, real: l.real }))];
  if (e.modo === 'normal') linhas = linhas.slice(0, 8);
  return folha('Onde estourou', origem,
    e.itens.length ? h('p', { class: 'nota aviso' }, `${plural(e.itens.length, e.modo === 'plano' ? 'item passou' : 'centro veio', e.modo === 'plano' ? 'itens passaram' : 'centros vieram')} ${e.modo === 'plano' ? 'do planejado' : 'acima do normal'}: ${e.itens.map(i => i.nome).join(', ')}.`)
      : linhas.length ? h('p', { class: 'nota' }, e.modo === 'plano' ? 'Tudo ficou dentro do planejado.' : 'Nenhum centro veio muito acima do normal.') : null,
    e.faltas.map(x => h('p', { class: 'nota aviso' }, `${x.nome}: faltaram ${brl(x.dif)} para chegar a ${brl(x.alvo)}.`)),
    k === 'envelopes' && e.fora > 0 && h('p', { class: 'mudo peq' }, `Fora dos envelopes: ${brl(e.fora)}.`),
    linhas.length ? h('ul', { class: 'pilha j' }, linhas.map(l => linhaComparada(l, ref, e.itens.some(i => i.chave === l.chave && i.tipo === l.tipo)))) : null);
}

function entradasSaidas(f) {
  const sm = f.sm, n = f.norm, a = f.ant, cmp = (v, b, quando) => { const d = v - b; return Math.abs(d) < 100 ? `igual a ${quando}` : `${brl(Math.abs(d))} ${d > 0 ? 'a mais' : 'a menos'} que ${quando}`; };
  return folha('Entradas e saídas',
    trio([['Receitas', brl(sm.income)], ['Gastos', brl(sm.spend)], sm.invested !== 0 && [sm.invested > 0 ? 'Investido' : 'Resgatado', brl(Math.abs(sm.invested))]]),
    h('ul', { class: 'fech-lista' },
      a && h('li', null, `Gastos: ${cmp(sm.spend, a.sm.spend, 'em ' + C.nomeMes(a.ym))}.`),
      a && h('li', null, `Receitas: ${cmp(sm.income, a.sm.income, 'em ' + C.nomeMes(a.ym))}.`),
      n.meses > 1 && h('li', null, `No seu normal (mediana de ${n.meses} meses) entram ${brl(n.income)} e saem ${brl(n.spend)}.`),
      sm.taxa != null && h('li', null, [termo('taxa-poupanca', 'Taxa de poupança'), `: ${pctTxt(sm.taxa)} do que entrou ${sm.taxa >= 0 ? 'ficou' : 'faltou'}. Uma referência comum é guardar de 10% a 20%.`])),
    !a && h('p', { class: 'mudo peq' }, 'Com o mês anterior lançado, o app compara os dois.'));
}

function guardadosFolha(app, f) {
  const g = f.g, sm = f.sm;
  return folha('Reserva, cofrinhos e caixinhas',
    g.itens.length ? [h('p', null, h('strong', null, g.liquido >= 0 ? `${brl(g.liquido)} guardados no mês` : `${brl(-g.liquido)} retirados no mês`), g.tirou > 0 && g.guardou > 0 ? ` (${brl(g.guardou)} guardados e ${brl(g.tirou)} retirados).` : '.'),
      h('ul', { class: 'fech-guardados' }, g.itens.map(i => h('li', null, h('div', null, h('strong', null, i.nome), h('small', { class: 'mudo' }, i.tipo === 'reserva' ? termo('reserva-emergencia', TIPO.reserva) : i.tipo === 'anual' ? termo('caixinha', TIPO.anual) : TIPO[i.tipo])),
        h('span', { class: 'num' + (i.guardou - i.tirou < 0 ? ' neg' : '') }, (i.guardou - i.tirou < 0 ? '- ' : '+ ') + brl(Math.abs(i.guardou - i.tirou))))))]
      : h('p', { class: 'mudo' }, ['Nada foi registrado na ', termo('reserva-emergencia', 'reserva de emergência'), ', nos cofrinhos ou nas ', termo('caixinha', 'caixinhas'), ' neste mês.']),
    sm.invested > 0 && h('p', { class: 'mudo peq' }, `Além disso, ${brl(sm.invested)} foram para aplicações, pelos lançamentos do extrato.`),
    h('div', { class: 'linha nao-print' }, h('button', { class: 'bt', onclick: () => app.ir('metas') }, 'Abrir reserva e metas'), (app.state.anuais?.list || []).length > 0 && h('button', { class: 'bt txt', onclick: () => app.ir('anuais') }, 'Despesas do ano')));
}

function contasFolha(app, f) {
  const c = f.contas; if (!c.total) return null;
  return folha('Contas do mês',
    h('p', null, c.atrasadas.length ? `${c.pagas.length} de ${c.total} contas foram marcadas como pagas.` : `As ${c.total} contas foram pagas.`),
    c.atrasadas.length > 0 && [h('h3', { class: 'peq-titulo' }, 'Atrasadas ou sem marcar como paga'), h('ul', { class: 'fech-guardados' }, c.atrasadas.map(b => h('li', null, h('strong', null, b.nome), h('span', { class: 'num' }, b.valor ? brl(b.valor) : ''))))],
    c.pagas.length > 0 && h('details', null, h('summary', null, `Pagas (${c.pagas.length})`), h('ul', { class: 'fech-guardados' }, c.pagas.map(b => h('li', null, h('span', null, b.nome), h('span', { class: 'num' }, b.valor ? brl(b.valor) : ''))))),
    c.atrasadas.length > 0 && h('div', { class: 'nao-print' }, h('button', { class: 'bt', onclick: () => app.ir('contas') }, 'Abrir contas a vencer')));
}

function investFolha(app, f) {
  const p = f.prov, pt = f.pat; if (!p.total && !pt) return null;
  return folha('Proventos e patrimônio',
    p.total > 0 && h('p', null, `Proventos recebidos: `, h('strong', null, brl(p.total)), ` de ${plural(p.ativos, 'ativo', 'ativos')}.`),
    pt && h('p', null, `Patrimônio no fim do mês: `, h('strong', null, brl(pt.total)), pt.dif != null ? `, ${pt.dif >= 0 ? 'mais' : 'menos'} ${brl(Math.abs(pt.dif))} que em ${C.nomeMes(pt.ant.ym)}.` : '.'),
    h('p', { class: 'mudo peq' }, 'Conteúdo educativo, não é recomendação de investimento.'));
}

/* ---------- Sugestões ---------- */
const valorAtual = (s, m) => m.alvo === 'save' ? s.plan.save || 0 : m.alvo === 'income' ? s.plan.income || 0 : s.plan.amounts[m.metodo]?.[m.chave] || 0;
function descreve(s, m, atual) {
  // (só para planos sem personalização: os valores ficam em plan.amounts)
  const nomes = Object.fromEntries(s.centers.map(c => [c.id, c.name])), de = atual ? brl(atual) : 'nenhum valor';
  if (m.alvo === 'save') return `A meta de poupança do kakebo passa de ${de} para ${brl(m.para)} por mês.`;
  if (m.alvo === 'income') return `A renda do plano passa de ${de} para ${brl(m.para)}.`;
  const nome = m.chave === P.POUPAR ? 'Poupar e investir' : nomes[m.chave] || 'o centro';
  return m.metodo === 'envelopes' ? `O envelope de ${nome} passa de ${de} para ${brl(m.para)}.` : `O valor planejado de ${nome} passa de ${de} para ${brl(m.para)}.`;
}
async function aplicarSugestao(app, f, sg, op) {
  const s = app.state, m = { ...op.mudanca, de: valorAtual(s, op.mudanca) }, prox = C.nomeMes(C.somaMes(f.ym, 1));
  if (m.de === m.para) { C.marcaAplicada(s, f.ym, sg.id); app.salvar(); toast('O plano já está com esse valor.'); return; }
  const ok = await confirmar('Aplicar ao plano?', `${descreve(s, m, m.de)} O plano não guarda valores por mês: a mudança vale a partir de agora, para ${prox} e os meses seguintes.`, 'Aplicar', false);
  if (!ok) return;
  C.aplicar(s, m); C.marcaAplicada(s, f.ym, sg.id); vibra(); app.salvar();
  toast('Plano ajustado.', false, { rotulo: 'Desfazer', fn: () => { C.desfazer(app.state, m); C.tiraAplicada(app.state, f.ym, sg.id); app.salvar(); toast('Ajuste desfeito.'); } });
}
function sugestoesFolha(app, f) {
  const s = app.state, prox = mesNome(C.somaMes(f.ym, 1)).toLowerCase(), temAplicar = f.sug.some(x => x.opcoes?.length);
  return h('section', { class: 'folha pilha fech-sug', id: 'sugestoes' }, h('h2', null, `Ajustes para ${prox}`),
    f.sug.length ? h('p', { class: 'mudo peq' }, ['Sugestões por regras simples para o ', termo('orcamento', 'orçamento'), ` de ${prox}, a partir dos seus números.${temAplicar ? ' Nada muda sem você confirmar, e o plano não guarda valores por mês: o que aplicar vale daqui em diante.' : ''}`])
      : h('p', null, `Nenhum ajuste a sugerir: ${f.est.itens.length ? 'os estouros parecem pontuais.' : 'o mês ficou dentro do esperado.'}`),
    h('ul', { class: 'fech-sugs' }, f.sug.map(sg => {
      const feita = C.foiAplicada(s, f.ym, sg.id);
      return h('li', { class: 'sug ' + sg.tipo + (feita ? ' feita' : '') },
        h('div', { class: 'linha' }, h('h3', null, sg.titulo), feita && h('span', { class: 'etiqueta neutra' }, 'Aplicada')),
        h('p', null, sg.texto),
        !feita && (sg.opcoes?.length || sg.navega) && h('div', { class: 'linha nao-print' },
          (sg.opcoes || []).map((op, i) => h('button', { class: 'bt' + (i === 0 ? ' pri' : ''), onclick: () => aplicarSugestao(app, f, sg, op) }, op.rotulo)),
          sg.navega && h('button', { class: 'bt' + (sg.opcoes?.length ? ' txt' : ''), onclick: () => app.ir(sg.navega[0], sg.navega[1]) }, sg.navega[2])));
    })));
}

/* ---------- Anotação do mês (a mesma do kakebo) ---------- */
function anotacao(app, f, ctx) {
  const s = app.state, ym = f.ym, meta = ctx.plan?.method === 'kakebo' ? ctx.plan.save : 0;
  const nota = h('textarea', { id: 'fech-nota', rows: 4, maxlength: 2000, value: s.plan.notes[ym] || '', placeholder: 'Ex.: pedir menos delivery nos dias de semana.' });
  const salvar = () => { const v = nota.value.trim(); if (v) s.plan.notes[ym] = v.slice(0, 2000); else delete s.plan.notes[ym]; app.salvar(); toast('Anotação salva.'); };
  return folha('Anotação do mês',
    h('p', { class: 'mudo peq' }, 'As quatro perguntas do kakebo. A anotação é a mesma do Planejamento do mês.'),
    h('ol', { class: 'perguntas' },
      h('li', null, h('strong', null, 'Quanto dinheiro você tinha?'), h('span', null, brl(f.sm.income))),
      h('li', null, h('strong', null, 'Quanto gostaria de poupar?'), h('span', null, meta ? brl(meta) : 'Sem meta definida')),
      h('li', null, h('strong', null, 'Quanto gastou?'), h('span', null, brl(f.sm.spend))),
      h('li', null, h('strong', null, 'Como pode melhorar?'), h('span', { class: 'mudo' }, 'Anote abaixo.'))),
    h('label', { class: 'campo', for: 'fech-nota' }, h('span', null, `Anotações de ${mesNome(ym).toLowerCase()}`)), nota,
    h('div', { class: 'nao-print' }, h('button', { class: 'bt', onclick: salvar }, 'Salvar anotação')));
}

/* ---------- Compartilhar ---------- */
function compartilhar(f) {
  const texto = C.textoCompartilhar(f), pode = typeof navigator.share === 'function';
  return janela('Compartilhar resumo', h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, 'Confira o texto antes de enviar. Vão só os totais do mês: nenhum lançamento, conta ou centro de custo.'),
    h('pre', { class: 'fech-texto' }, texto)),
    { ok: pode ? 'Compartilhar' : 'Copiar texto', onOk: async () => {
      if (pode) { try { await navigator.share({ title: `Fechamento de ${C.nomeMes(f.ym, true)}`, text: texto }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(texto); toast('Texto copiado.'); } catch { throw new Error('Não deu para copiar. Selecione o texto e copie à mão.'); }
    }, cancelar: 'Fechar' });
}

/* ---------- Tela ---------- */
/** Mês | Ano. Sem params, de 26/12 a 31/1 abre no Ano. */
const vistaDe = (app, hj) => app.params.vista === 'ano' || app.params.vista === 'mes' ? app.params.vista : !app.params.mes && C.janelaDoAno(hj) ? 'ano' : 'mes';
function abasVista(app, vista) {
  return h('div', { class: 'abas fech-vista nao-print', role: 'tablist', 'aria-label': 'Fechar o mês ou o ano' }, [['mes', 'Mês'], ['ano', 'Ano']].map(([k, n]) =>
    h('button', { type: 'button', role: 'tab', id: 'fech-aba-' + k, 'aria-selected': String(k === vista), onclick: () => { if (k !== vista) app.ir('fechamento', { vista: k }); } }, n)));
}
function tela(app, t) {
  const hj = hoje(), vista = vistaDe(app, hj);
  return vista === 'ano' ? telaAno(app, hj) : telaMes(app, t, hj);
}
function telaMes(app, t, hj) {
  const s = app.state, meses = C.mesesFechados(s, hj);
  if (!meses.length) {
    const temAtual = s.tx.some(x => x.date.startsWith(hj.slice(0, 7)));
    return [cab(t), abasVista(app, 'mes'), folha(null, h('div', { class: 'vazio' },
      h('p', null, temAtual ? `O primeiro fechamento fica pronto em 1º de ${mesNome(C.somaMes(hj.slice(0, 7), 1)).toLowerCase()}, quando este mês terminar.` : 'O fechamento aparece quando um mês termina com lançamentos.'),
      h('p', { class: 'mudo peq' }, 'Todo dia 1º o app mostra quanto entrou, quanto saiu, onde estourou e quanto foi guardado, e sugere um ajuste para o mês seguinte.'),
      !s.tx.length && h('button', { class: 'bt pri', onclick: () => app.ir('importar') }, 'Importar extrato')))];
  }
  const ym = meses.includes(app.params.mes) ? app.params.mes : C.mesPadrao(s, hj);
  registraAbertura(app, ym);
  const ctx = planoDe(s, ym), f = C.fechamento(s, ym, { plano: ctx.plano, hoje: hj }), seq = C.sequencia(s.fech.vistos, hj);
  return [cab(t, seletor(app, meses, ym)), abasVista(app, 'mes'),
    h('p', { class: 'so-print mudo' }, `Gerado em ${dia(hj)}${s.demo ? ', com dados fictícios' : ''}`),
    h('div', { class: 'pilha fech-tela' },
      resumoMes(app, f),
      f.sug.length > 0 && sugestoesFolha(app, f),
      verDetalhes('fechamento-mes', 'Ver o mês em detalhes',
        topo(app, f, seq),
        !f.sug.length && sugestoesFolha(app, f),
        h('div', { class: 'duas' }, ondeEstourou(app, f, ctx), h('div', { class: 'pilha' }, entradasSaidas(f), guardadosFolha(app, f))),
        h('div', { class: 'duas' }, anotacao(app, f, ctx), h('div', { class: 'pilha' }, contasFolha(app, f), investFolha(app, f), notaFolha(app, ym), sequenciaFolha(seq, ym)))))];
}
/** A nota de saúde financeira guardada para o mês (só aparece se a pessoa abriu a tela da nota naquele mês). */
function notaFolha(app, ym) {
  const n = notaDoMes(app.state, ym); if (n == null) return null;
  const ant = notaDoMes(app.state, C.mesAnterior(ym)), dif = ant == null ? 0 : n - ant;
  return folha('Nota de saúde financeira', h('p', null, h('strong', null, `${n} de 100`), ` (${faixaNota(n).toLowerCase()})`, dif ? `, ${Math.abs(dif)} ${Math.abs(dif) === 1 ? 'ponto' : 'pontos'} ${dif > 0 ? 'a mais' : 'a menos'} que no mês anterior.` : '.'),
    h('div', { class: 'linha nao-print' }, h('button', { class: 'bt txt', onclick: () => app.ir('nota') }, 'Ver a nota e o que melhorar')));
}
function sequenciaFolha(seq, ym) {
  return folha('Sequência', h('p', null, seq.meses ? h('strong', null, `${plural(seq.meses, 'mês fechado', 'meses fechados')} em seguida`) : 'A sequência começa no próximo fechamento.'),
    h('p', { class: 'mudo peq' }, 'Abrir o fechamento todo começo de mês ajuda a corrigir a rota cedo, enquanto ainda dá tempo de mudar o mês seguinte.'));
}

export const TELAS = { fechamento: ['Fechamento do mês', tela] };
export const FERR = [['fechamento', 'Fechamento do mês', 'Resumo do mês que passou: quanto entrou e saiu, onde estourou, quanto foi guardado e um ajuste sugerido para o mês seguinte. No Ano: o ano em números e o plano do ano seguinte.']];

/** Do dia 1 ao dia 7, até a pessoa abrir o fechamento do mês passado. De 26/12 a 31/1, até abrir o fechamento do ano. */
export function avisos(app) {
  const s = app.state, hj = hoje(), out = [], j = C.janelaDoFechamento(s, hj), a = C.janelaDoAno(hj);
  if (a && !s.fech?.anos?.[a.ano]?.visto && C.anosComDados(s, hj).includes(a.ano)) out.push([`Feche ${a.ano} e planeje ${a.planeja}.`, 'Abrir o fechamento do ano', () => app.ir('fechamento', { vista: 'ano' })]);
  if (j?.pendente) out.push([`O fechamento de ${C.nomeMes(j.ym)} está pronto.`, 'Ver o fechamento', () => app.ir('fechamento', { mes: j.ym })]);
  return out;
}
/** Nos mesmos dias, um cartão curto com as duas frases principais. */
export function blocoVisao(app) {
  const s = app.state, j = C.janelaDoFechamento(s, hoje()); if (!j) return null;
  const f = C.fechamento(s, j.ym, { plano: planoDe(s, j.ym).plano }), seq = C.sequencia(s.fech.vistos, hoje());
  return h('section', { class: 'folha pilha fech-cartao' }, h('h2', null, `Fechamento de ${C.nomeMes(j.ym)}`),
    f.principais.map(x => h('p', null, x)),
    seq.meses > 1 && h('p', { class: 'mudo peq' }, `${seq.meses} meses seguidos fechados.`),
    h('div', null, h('button', { class: 'bt' + (j.pendente ? ' pri' : ''), onclick: () => app.ir('fechamento', { mes: j.ym }) }, j.pendente ? 'Ver o fechamento' : 'Abrir de novo')));
}

/* =====================================================================================================
 * Ano: o ano em números e o roteiro do ano seguinte
 * ===================================================================================================== */
const reais = c => c ? (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
const lerValor = (v, rotulo) => { const t = String(v ?? '').trim(); if (!t) return 0; const n = parseMoney(t); if (n == null || n < 0) { toast(`${rotulo}: informe um valor como 1.250,00.`, true); return null; } return n; };
const dinheiro = (id, c, rotulo, aoMudar, p = {}) => h('input', { id, inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', value: reais(c), ...p, onchange: e => { const v = lerValor(e.target.value, rotulo); if (v != null) aoMudar(v); } });
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const Mai = t => t[0].toUpperCase() + t.slice(1);
const mesAno = ym => `${MESES[+ym.slice(5, 7) - 1]} de ${ym.slice(0, 4)}`;
const fonte = (txt, link, data) => h('p', { class: 'mudo peq fech-fonte' }, 'Fonte: ', link ? h('a', { href: link, target: '_blank', rel: 'noopener noreferrer' }, txt) : txt, data ? ` (${dia(data)})` : '');
const aConfirmar = () => h('span', { class: 'etiqueta' }, 'a confirmar');
const ctxPlano = s => { const k = metodoHoje(s); let pers = false; try { pers = !!(k && P.personal && P.personal(s, k)); } catch { pers = false; } return { metodo: k, personalizado: pers }; };

function telaAno(app, hj) {
  const s = app.state, anos = C.anosComDados(s, hj), pad = C.anoPadrao(hj);
  const ano = anos.includes(+app.params.ano) ? +app.params.ano : anos.includes(pad) ? pad : anos[0];
  if (!ano) return [cab('Fechamento do ano'), abasVista(app, 'ano'), folha(null, h('div', { class: 'vazio' }, h('p', null, 'O fechamento do ano aparece quando houver lançamentos.'),
    h('p', { class: 'mudo peq' }, 'Ele mostra quanto entrou, quanto saiu e quanto você guardou no ano, e ajuda a montar o ano seguinte em seis passos.'),
    !s.tx.length && h('button', { class: 'bt pri', onclick: () => app.ir('importar') }, 'Importar extrato')))];
  const R = C.resumoAno(s, ano, { hoje: hj });
  if (C.marcaAnoVisto(s, R, hj)) app.session.save();
  const planeja = ano + 1, atual = +hj.slice(0, 4), seletorAno = anos.length > 1 && h('select', { 'aria-label': 'Ano', value: String(ano), onchange: e => app.ir('fechamento', { vista: 'ano', ano: +e.target.value }) }, anos.map(a => h('option', { value: String(a) }, String(a))));
  return [cab('Fechamento do ano', seletorAno), abasVista(app, 'ano'),
    h('p', { class: 'so-print mudo' }, `Gerado em ${dia(hj)}${s.demo ? ', com dados fictícios' : ''}`),
    h('div', { class: 'pilha fech-tela' },
      resumoAno(app, R, planeja >= atual && planeja),
      verDetalhes('fechamento-ano', `Ver ${R.ano} em detalhes`,
        anoTopo(app, R),
        (pat => pat ? h('div', { class: 'duas' }, paraOndeFoi(R), pat) : paraOndeFoi(R))(anoPatrimonio(R))),
      planeja >= atual && roteiro(app, planeja, hj),
      planeja >= atual && verDetalhes('fechamento-comeco', `Para começar ${planeja}: datas e lembretes`, comecoDoAno(app, planeja, hj)))];
}

/* ---------- O ano em números ---------- */
/** Topo do ano: sobrou ou faltou no ano, com Compartilhar e o atalho para planejar o ano seguinte. */
function resumoAno(app, R, planeja) {
  return resumoTela({ rotulo: R.parcial ? `${R.ano} até agora` : `Fechamento de ${R.ano}`, tom: R.sobra >= 0 ? 'pos' : 'neg',
    valor: `${R.sobra >= 0 ? 'Sobrou' : 'Faltou'} ${brl(Math.abs(R.sobra))}`,
    frase: `Entrou ${brl(R.entrou)} e saiu ${brl(R.saiu)}.${R.taxa != null ? ` Taxa de poupança: ${pctTxt(R.taxa)}.` : ''}`,
    acoes: [planeja && [`Planejar ${planeja}`, () => document.getElementById('roteiro')?.scrollIntoView({ behavior: 'smooth' }), 'pri'], ['Compartilhar resumo', () => compartilharAno(R)]].filter(Boolean) });
}
function anoTopo(app, R) {
  const p = R.pat, nums = [
    ['Entrou', brl(R.entrou)], ['Saiu', brl(R.saiu)], [R.sobra >= 0 ? 'Sobrou' : 'Faltou', brl(Math.abs(R.sobra))],
    R.taxa != null && [termo('taxa-poupanca', 'Taxa de poupança'), pctTxt(R.taxa)],
    R.guardou !== 0 && [R.guardou > 0 ? 'Guardou e aplicou' : 'Tirou da reserva e das aplicações', brl(Math.abs(R.guardou))],
    p && !p.uma ? ['Patrimônio', `${brl(p.ini.total)} → ${brl(p.fim.total)}`] : R.dividasMenos > 0 && ['Dívidas a menos', brl(R.dividasMenos)]];
  return h('section', { class: 'folha pilha fech-topo' },
    h('span', { class: 'fech-selo' }, R.parcial ? `${R.ano} até agora` : `Fechamento de ${R.ano}`), h('h2', null, R.titulo),
    h('ul', { class: 'fech-frases' }, R.frases.map((x, i) => h('li', { class: i < 2 ? 'forte' : null }, x))),
    h('dl', { class: 'fech-numeros' }, nums.filter(Boolean).map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b)))),
    R.guardou !== 0 && h('p', { class: 'mudo peq' }, `Guardado e aplicado: o que foi para a reserva, os cofrinhos e as caixinhas (${brl(R.reservas)}) mais as aplicações do extrato (${brl(R.investiu)}).`),
    h('details', { class: 'fech-meses' }, h('summary', null, 'Ver mês a mês'), h('div', { class: 'rola' }, h('table', null,
      h('thead', null, h('tr', null, h('th', null, 'Mês'), h('th', { class: 'num' }, 'Entrou'), h('th', { class: 'num' }, 'Saiu'), h('th', { class: 'num' }, 'Sobrou'))),
      h('tbody', null, R.meses.map(m => h('tr', null, h('td', null, h('a', { href: '#fechamento', onclick: e => { e.preventDefault(); app.ir('fechamento', { vista: 'mes', mes: m.ym }); } }, Mai(MESES[+m.ym.slice(5, 7) - 1]))),
        h('td', { class: 'num' }, brl(m.income)), h('td', { class: 'num' }, brl(m.spend)), h('td', { class: 'num' + (m.surplus < 0 ? ' neg' : '') }, brl(m.surplus)))))))),
    h('div', { class: 'linha nao-print' }, h('button', { class: 'bt txt', onclick: () => print() }, 'Imprimir ou salvar PDF')));
}
function paraOndeFoi(R) {
  const max = Math.max(1, ...R.centros.map(c => c.total));
  return folha('Para onde foi o dinheiro',
    R.centros.length ? h('ul', { class: 'pilha j' }, R.centros.map(c => h('li', { class: 'meta-linha' },
      h('div', { class: 'linha' }, h('strong', null, c.nome), h('span', { class: 'empurra num' }, brl(c.total), h('span', { class: 'mudo' }, ` · ${pctTxt(c.pct)}`))),
      h('div', { class: 'medidor' }, h('i', { style: { width: c.total / max * 100 + '%' } })),
      h('div', { class: 'peq mudo' }, `Cerca de ${brl(c.porMes)} por mês`)))) : h('p', { class: 'mudo' }, 'Sem gastos lançados no ano.'),
    R.mudancas.length ? [h('h3', { class: 'peq-titulo' }, `O que mais mudou desde ${R.ano - 1}`), h('ul', { class: 'fech-lista' }, R.mudancas.map(m => h('li', null, `${m.nome}: ${brl(Math.abs(m.dif))} ${m.dif > 0 ? 'a mais' : 'a menos'} por mês (de ${brl(m.antes)} para ${brl(m.agora)}).`)))]
      : !R.temAnterior && h('p', { class: 'mudo peq' }, `Sem lançamentos de ${R.ano - 1}, não há com o que comparar.`));
}
function anoPatrimonio(R) {
  const p = R.pat, l = [];
  if (p) l.push(p.uma ? h('p', null, `Patrimônio em ${C.nomeMes(p.fim.ym)}: `, h('strong', null, brl(p.fim.total)), '. Com mais uma foto no ano, o app mostra quanto mudou.')
    : h('p', null, `Patrimônio de ${C.nomeMes(p.ini.ym)} a ${C.nomeMes(p.fim.ym)}: `, h('strong', null, `${p.dif >= 0 ? 'mais' : 'menos'} ${brl(Math.abs(p.dif))}`), ` (${brl(p.ini.total)} → ${brl(p.fim.total)}).${p.fimDez ? '' : ` A última foto é de ${C.nomeMes(p.fim.ym)}.`}`));
  if (R.dividasMenos > 0) l.push(h('p', null, 'Dívidas: ', h('strong', null, `${brl(R.dividasMenos)} a menos`), ' entre a primeira e a última foto do ano.'));
  if (R.parcelas.n) l.push(h('p', null, `${plural(R.parcelas.n, 'compra parcelada terminou', 'compras parceladas terminaram')}: `, h('strong', null, `${brl(R.parcelas.porMes)} por mês`), ' a menos na fatura.'));
  if (R.metas) l.push(h('p', null, `${plural(R.metas, 'meta concluída', 'metas concluídas')} no ano.`));
  if (R.proventos) l.push(h('p', null, 'Proventos recebidos: ', h('strong', null, brl(R.proventos)), '.'));
  if (!l.length) return null;
  return folha('Patrimônio e dívidas', l, (p || R.proventos) && h('p', { class: 'mudo peq' }, 'Conteúdo educativo, não é recomendação de investimento.'));
}
function compartilharAno(R) {
  const texto = C.textoCompartilharAno(R), pode = typeof navigator.share === 'function';
  return janela('Compartilhar resumo do ano', h('div', { class: 'pilha' }, h('p', { class: 'mudo' }, 'Confira o texto antes de enviar. Vão só os totais do ano.'), h('pre', { class: 'fech-texto' }, texto)),
    { ok: pode ? 'Compartilhar' : 'Copiar texto', onOk: async () => {
      if (pode) { try { await navigator.share({ title: `Meu ${R.ano}`, text: texto }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(texto); toast('Texto copiado.'); } catch { throw new Error('Não deu para copiar. Selecione o texto e copie à mão.'); }
    }, cancelar: 'Fechar' });
}

/* ---------- Roteiro do ano seguinte ---------- */
function rascunho(app, ano, hj) {
  const s = app.state; if (!s.fech.prox || s.fech.prox.ano !== ano) s.fech.prox = C.rascunhoAno(s, ano, { hoje: hj, metodo: metodoHoje(s) });
  return s.fech.prox;
}
function roteiro(app, ano, hj) {
  const s = app.state, prox = rascunho(app, ano, hj), ctx = { hoje: hj, ...ctxPlano(s) }, Pl = C.planoAno(s, prox, ctx), n = prox.passo;
  const muda = fn => { fn(prox); app.salvar(); };
  const vai = k => muda(p => { p.passo = Math.max(1, Math.min(C.PASSOS.length, k)); });
  const corpo = [passoRenda, passo13, passoDespesas, passoMetas, passoTetos, passoCabe][n - 1](app, prox, Pl, muda, ctx);
  return h('section', { class: 'folha pilha fech-roteiro', id: 'roteiro' },
    h('div', { class: 'linha' }, h('h2', null, `Planeje ${ano}`), prox.aplicado && h('span', { class: 'etiqueta novo' }, `Aplicado em ${dia(prox.aplicado.at)}`)),
    h('p', { class: 'mudo peq' }, `Seis passos curtos. Nada muda no app até você tocar em Aplicar a ${ano}, e dá para desfazer.`),
    h('ol', { class: 'fech-passos nao-print', 'aria-label': 'Passos' }, C.PASSOS.map((t, i) => h('li', { class: i + 1 === n ? 'atual' : i + 1 < n ? 'feito' : null },
      h('button', { type: 'button', 'aria-label': `Passo ${i + 1}: ${t}`, 'aria-current': i + 1 === n ? 'step' : null, onclick: () => vai(i + 1) }, h('b', null, String(i + 1)), h('span', null, t))))),
    h('div', { class: 'fech-passo pilha' }, h('h3', { id: 'fech-passo-h', tabindex: -1 }, `Passo ${n} de ${C.PASSOS.length}: ${C.PASSOS[n - 1]}`), corpo),
    h('div', { class: 'linha nao-print fech-navega' },
      n > 1 && h('button', { type: 'button', class: 'bt', id: 'fech-volta', onclick: () => vai(n - 1) }, 'Voltar'),
      n < C.PASSOS.length ? h('button', { type: 'button', class: 'bt pri empurra', id: 'fech-prox', onclick: () => vai(n + 1) }, 'Próximo')
        : h('div', { class: 'linha empurra' }, prox.aplicado && h('button', { type: 'button', class: 'bt txt', onclick: () => desfazerTudo(app) }, 'Desfazer'),
          h('button', { type: 'button', class: 'bt pri', id: 'fech-aplicar', onclick: () => aplicarTudo(app, ctx) }, prox.aplicado ? `Aplicar de novo` : `Aplicar a ${ano}`))));
}

function passoRenda(app, prox, Pl, muda) {
  const r = Pl.renda, ano = prox.ano, op = (k, rot, extra) => h('label', { class: 'fech-opcao' }, h('input', { type: 'radio', name: 'fech-reajuste', id: 'fech-r-' + k, value: k, checked: prox.reajuste === k, onchange: () => muda(p => { p.reajuste = k; }) }), h('span', null, rot, extra));
  return [
    h('p', null, r.tipica ? ['Pelos seus lançamentos, a renda típica é ', h('strong', null, brl(r.tipica)), ' por mês', r.informada && r.informada !== r.tipica ? `; no Plano do mês está ${brl(r.informada)}.` : '.'] : 'Ainda não há receitas lançadas. Informe quanto você recebe por mês.'),
    campo(`Renda por mês hoje`, dinheiro('fech-renda', prox.renda, 'Renda', v => muda(p => { p.renda = v; })), 'O que cai na conta por mês, já com os descontos. Se a renda varia, use um valor que você recebe na maioria dos meses.'),
    prox.renda > 0 ? h('fieldset', { class: 'pilha j' }, h('legend', null, `Seu salário muda em ${ano}?`),
      op('igual', 'Fica igual'),
      op('minimo', `Sobe com o salário mínimo (+${dec((r.minimo.para / r.minimo.de - 1) * 100, 2)}%)`, r.perto && h('span', { class: 'etiqueta novo' }, ' sugerido')),
      op('pct', 'Outro reajuste', prox.reajuste === 'pct' && h('span', { class: 'fech-pct' }, h('input', { id: 'fech-pct', type: 'number', step: '0.1', min: -50, max: 100, inputmode: 'decimal', 'aria-label': 'Reajuste em %', value: String(prox.pct / 100), onchange: e => { const v = Math.round(parseFloat(String(e.target.value).replace(',', '.')) * 100); if (Number.isFinite(v)) muda(p => { p.pct = Math.max(-5000, Math.min(10000, v)); }); } }), ' %'))) : h('p', { class: 'nota aviso' }, 'Sem a renda, o app não consegue conferir se o plano cabe. Você pode seguir e voltar depois.'),
    prox.renda > 0 && h('p', { class: 'fech-resultado' }, `Renda de ${ano}: `, h('strong', null, `${brl(r.valor)} por mês`), r.valor !== prox.renda ? ` (${r.valor > prox.renda ? '+' : '−'}${brl(Math.abs(r.valor - prox.renda))})` : ''),
    prox.reajuste === 'minimo' && [h('p', { class: 'mudo peq' }, `O salário mínimo vai de ${brl(r.minimo.de)} para ${brl(r.minimo.para)} em 1º de janeiro de ${ano}. Para quem ganha mais que o mínimo, o reajuste depende do acordo da categoria: confira com a empresa.`), fonte(r.minimo.fonte, r.minimo.link, r.minimo.data)],
  ];
}

function passo13(app, prox, Pl, muda) {
  const e = Pl.extras, ano = prox.ano;
  return [
    h('div', { class: 'grade' },
      campo('Você recebe 13º salário?', h('select', { id: 'fech-13', value: String(prox.mes13), onchange: ev => muda(p => { p.mes13 = +ev.target.value; }) },
        h('option', { value: '11' }, 'Sim, em duas parcelas (novembro e dezembro)'), h('option', { value: '12' }, 'Sim, tudo em dezembro'), h('option', { value: '0' }, 'Não recebo'))),
      campo(`Mês das férias em ${ano}`, h('select', { id: 'fech-ferias', value: String(prox.mesFerias), onchange: ev => muda(p => { p.mesFerias = +ev.target.value; }) },
        h('option', { value: '0' }, 'Não tenho ou não sei'), MESES.map((m, i) => h('option', { value: String(i + 1) }, Mai(m)))))),
    e.itens.length ? h('ul', { class: 'fech-guardados' }, e.itens.map(x => h('li', null, h('div', null, h('strong', null, x.nome), h('small', { class: 'mudo' }, Mai(mesAno(x.ym)), x.estimado ? ' · estimativa' : '')), h('span', { class: 'num' }, brl(x.valor)))))
      : h('p', { class: 'mudo' }, 'Sem 13º nem férias marcados.'),
    e.itens.length > 0 && h('p', { class: 'mudo peq' }, 'O 13º e o terço de férias não entram na renda do mês. Dar um destino a eles antes de caírem na conta, como a reserva de emergência, uma meta ou quitar uma dívida, evita que se percam nos gastos.'),
    prox.mesFerias > 0 && h('p', { class: 'mudo peq' }, 'O salário das férias é pago adiantado, e no mês seguinte o salário vem menor. Só o terço é dinheiro a mais.'),
    e.itens.length > 0 && !e.clt && h('p', { class: 'mudo peq' }, 'A estimativa usa a renda do passo anterior. Para uma conta com INSS e IR, informe o salário bruto em Salário e direitos. ', h('button', { type: 'button', class: 'bt txt', onclick: () => app.ir('clt') }, 'Abrir Salário e direitos')),
    e.clt && e.outroAno > 0 && h('p', { class: 'nota' }, aConfirmar(), ` As tabelas de INSS e IR de ${ano} ainda não saíram: a conta usa as de ${ano - 1}.`),
  ];
}

function passoDespesas(app, prox, Pl, muda, ctx) {
  const s = app.state, D = Pl.despesas, ano = prox.ano, usados = new Set(prox.despesas.map(x => x.modelo).filter(Boolean)), livres = A.MODELOS.filter(m => !usados.has(m.id));
  const temIpva = prox.despesas.some(x => x.modelo === 'ipva' && x.on), ip = D.ipva;
  const vem = x => `${Mai(MESES[x.months[0] - 1])}${x.months.length > 1 ? ` e mais ${x.months.length - 1} ${x.months.length > 2 ? 'meses' : 'mês'}` : ''}${x.parc > 1 ? `, em ${x.parc} parcelas` : ', à vista'}`;
  const efetiva = id => D.itens.find(x => x.id === id);
  const incluir = h('select', { id: 'fech-incluir', 'aria-label': 'Incluir outra despesa do ano', value: '' }, h('option', { value: '' }, 'Escolha…'), livres.map(m => h('option', { value: m.id }, m.nome)));
  return [
    h('p', null, 'Contas que não vêm todo mês. O app divide cada uma em parcelas mensais para você guardar numa caixinha e não levar susto.'),
    h('ul', { class: 'fech-despesas' }, prox.despesas.map((x, i) => { const ef = efetiva(x.id) || x;
      return h('li', { class: x.on ? null : 'fora' },
        x.novo ? h('label', { class: 'fech-marca' }, h('input', { type: 'checkbox', id: 'fech-dc-' + i, checked: x.on, onchange: e => muda(p => { p.despesas[i].on = e.target.checked; }) }), h('strong', null, x.name))
          : h('span', { class: 'fech-marca' }, h('strong', null, x.name), h('span', { class: 'etiqueta neutra' }, 'já na lista')),
        h('small', { class: 'mudo' }, x.achada ? 'Achada nos seus lançamentos · ' : x.novo ? 'Nova · ' : '', vem(ef)),
        h('label', { class: 'fech-valor' }, h('span', { class: 'mudo peq' }, ef.months.length > 1 ? 'Cada vez' : 'Valor'), dinheiro('fech-dv-' + i, x.value, x.name, v => muda(p => { p.despesas[i].value = v; }), { 'aria-label': `Valor de ${x.name}`, disabled: !x.on })));
    })),
    temIpva && h('fieldset', { class: 'pilha j fech-ipva' }, h('legend', null, `IPVA ${ano} pelo final da placa`),
      h('div', { class: 'grade' },
        campo('Estado', h('select', { id: 'fech-uf', value: prox.ipva.uf, onchange: e => muda(p => { p.ipva.uf = e.target.value; }) }, h('option', { value: '' }, 'Escolha…'), h('option', { value: 'MG' }, 'Minas Gerais'), h('option', { value: 'SP' }, 'São Paulo'), h('option', { value: 'outro' }, 'Outro estado'))),
        (prox.ipva.uf === 'MG' || prox.ipva.uf === 'SP') && campo('Final da placa', h('select', { id: 'fech-final', value: String(prox.ipva.final), onchange: e => muda(p => { p.ipva.final = +e.target.value; }) }, h('option', { value: '-1' }, 'Escolha…'), [1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(f => h('option', { value: String(f) }, String(f))))),
        ip && campo('Como vai pagar', h('select', { id: 'fech-ipva-parc', value: String(ip.parc), onchange: e => muda(p => { p.ipva.parc = +e.target.value; }) }, ip.opcoes.map(n => h('option', { value: String(n) }, n === 1 ? `À vista, com ${ip.desconto}% de desconto` : `Em ${n} parcelas`))))),
      ip ? [h('p', null, ip.parc > 1 ? `Vencimentos: ${ip.datas.map(dia).join(', ')}.` : `À vista até ${dia(ip.avista)}.`), h('p', { class: 'mudo peq' }, ip.texto), fonte(ip.fonte, ip.link, ip.data)]
        : prox.ipva.uf === 'outro' ? h('p', { class: 'mudo peq' }, 'Confira as datas no site da Secretaria da Fazenda do seu estado. O app usa o mês que está na despesa.')
        : h('p', { class: 'mudo peq' }, 'Só o estado e o último número da placa: o app não pede a placa inteira nem o Renavam.')),
    livres.length > 0 && h('div', { class: 'linha nao-print' }, h('label', { class: 'campo fech-incluir' }, h('span', null, 'Incluir outra'), incluir),
      h('button', { type: 'button', class: 'bt', onclick: () => { const d = C.despesaDoModelo(s, ano, incluir.value, ctx.hoje); if (!d) return toast('Escolha uma despesa na lista.', true); muda(p => { p.despesas.push(d); }); toast(`${d.name} incluída. Confira o valor.`); } }, 'Incluir')),
    h('p', { class: 'fech-resultado' }, 'Guardar ', h('strong', null, `${brl(D.porMes)} por mês`), ` nas caixinhas (${brl(D.anual)} no ano).`),
    h('p', { class: 'mudo peq' }, 'Para mudar o mês ou tirar uma despesa que já está na lista, use a tela Despesas do ano.'),
  ];
}

function passoMetas(app, prox, Pl, muda) {
  const ano = prox.ano, M = Pl.metas, ini = Pl.ini, meses = Array.from({ length: 24 }, (_, i) => C.somaMes(ini, i));
  const livre = () => [1, 2, 3].map(i => `ano${ano}-m${i}`).find(id => !prox.metas.some(m => m.id === id));
  const linha = (m, i) => { const c = M.novas.find(x => x.id === m.id);
    return h('li', { class: 'fech-meta' },
      h('div', { class: 'grade' },
        campo('Nome', h('input', { id: `fech-mn-${i}`, maxlength: 60, value: m.name, placeholder: 'Ex.: viagem de julho', onchange: e => muda(p => { p.metas[i].name = e.target.value.trim().slice(0, 60) || 'Meta'; }) })),
        campo('Valor', dinheiro(`fech-mv-${i}`, m.target, 'Valor da meta', v => muda(p => { p.metas[i].target = v; }))),
        campo('Até', h('select', { id: `fech-md-${i}`, value: m.due, onchange: e => muda(p => { p.metas[i].due = e.target.value; }) }, meses.map(ym => h('option', { value: ym }, Mai(mesAno(ym))))))),
      h('div', { class: 'linha' }, h('span', null, c && c.porMes > 0 ? ['Guardar ', h('strong', null, `${brl(c.porMes)} por mês`), ` por ${plural(c.meses, 'mês', 'meses')}${c.tem ? ` (já tem ${brl(c.tem)})` : ''}.`] : h('span', { class: 'mudo' }, 'Informe o valor.')),
        h('button', { type: 'button', class: 'bt txt empurra', onclick: () => muda(p => { p.metas.splice(i, 1); }) }, 'Tirar')));
  };
  return [
    h('p', null, `Até ${C.MAX_METAS_ANO} metas para ${ano}: o que você quer juntar e até quando. O app calcula quanto guardar por mês.`),
    prox.metas.length ? h('ul', { class: 'pilha' }, prox.metas.map(linha)) : h('p', { class: 'mudo' }, 'Nenhuma meta ainda. Uma meta com data ajuda a guardar todo mês.'),
    prox.metas.length < C.MAX_METAS_ANO && h('div', { class: 'nao-print' }, h('button', { type: 'button', class: 'bt', id: 'fech-nova-meta', onclick: () => muda(p => { p.metas.push({ id: livre(), name: '', target: 0, due: `${ano}-12` }); }) }, prox.metas.length ? 'Mais uma meta' : 'Criar uma meta')),
    M.outras.length > 0 && [h('h4', { class: 'peq-titulo' }, 'Metas com data que você já tem'), h('ul', { class: 'fech-lista' }, M.outras.map(m => h('li', null, `${m.name}: ${brl(m.porMes)} por mês até ${mesAno(m.due)}.`)))],
    h('p', { class: 'fech-resultado' }, 'Metas: ', h('strong', null, `${brl(M.porMes)} por mês`), '.'),
    h('p', { class: 'mudo peq' }, 'As metas novas aparecem em Reserva e caixinhas depois de aplicar.'),
  ];
}

function passoTetos(app, prox, Pl, muda) {
  const s = app.state, T = Pl.tetos, nomes = Object.fromEntries(s.centers.map(c => [c.id, c.name]));
  const tirados = Object.entries(prox.tetos).filter(([, v]) => !(v > 0)).map(([c]) => ({ c, nome: nomes[c] || 'Outros', valor: 0, sugerido: 0, tirado: true }));
  const linhas = [...T.linhas, ...tirados];
  return [
    h('p', null, `Quanto gastar por mês em cada categoria. O app já preencheu com o valor típico ${T.meses ? `de ${C.nomeMes(T.de, true)} a ${C.nomeMes(T.ate, true)}` : ''}: a mediana, que não se deixa levar por um mês fora do comum. Mude só o que quiser.`),
    T.excluidos > 0 && h('p', { class: 'mudo peq' }, `${plural(T.excluidos, 'lançamento das despesas do ano ficou', 'lançamentos das despesas do ano ficaram')} de fora, porque já têm caixinha: assim nada conta duas vezes.`),
    !ctxPlano(s).metodo ? h('label', { class: 'fech-opcao' }, h('input', { type: 'checkbox', id: 'fech-env', checked: prox.usarEnvelopes, onchange: e => muda(p => { p.usarEnvelopes = e.target.checked; }) }), h('span', null, 'Usar estes tetos como envelopes no Plano do mês'))
      : T.texto && h('p', { class: 'nota' }, T.texto),
    linhas.length ? h('ul', { class: 'fech-tetos' }, linhas.map(l => h('li', null, h('span', null, h('strong', null, l.nome), l.mudou && l.sugerido ? h('small', { class: 'mudo' }, `Típico: ${brl(l.sugerido)}`) : l.tirado ? h('small', { class: 'mudo' }, 'Sem teto') : null),
      dinheiro('fech-t-' + l.c, l.valor, l.nome, v => muda(p => { p.tetos[l.c] = v; }), { 'aria-label': `Teto de ${l.nome}` })))) : h('p', { class: 'mudo' }, 'Ainda não há meses fechados com gastos para sugerir os tetos.'),
    Object.keys(prox.tetos).length > 0 && h('div', { class: 'nao-print' }, h('button', { type: 'button', class: 'bt txt', onclick: () => muda(p => { p.tetos = {}; }) }, 'Voltar aos valores típicos')),
    h('p', { class: 'fech-resultado' }, 'Tetos: ', h('strong', null, `${brl(T.soma)} por mês`), '.'),
  ];
}

function passoCabe(app, prox, Pl, muda) {
  const c = Pl.cabe, ano = prox.ano, a = c.adiar, e = Pl.extras;
  const linha = (rot, v, sinal) => h('div', null, h('dt', null, rot), h('dd', { class: 'num' }, `${sinal || ''}${brl(v)}`));
  return [
    h('dl', { class: 'fech-cabe' }, linha('Renda por mês', c.renda), linha('Tetos por categoria', c.tetos, '− '), linha('Caixinhas das despesas do ano', c.caixinhas, '− '), linha('Metas', c.metas, '− '),
      h('div', { class: 'total ' + (c.ok ? 'ok' : 'falta') }, h('dt', null, c.ok ? 'Sobra por mês' : 'Falta por mês'), h('dd', { class: 'num' }, brl(Math.abs(c.folga))))),
    c.renda <= 0 ? h('p', { class: 'nota aviso' }, 'Informe a renda no passo 1 para saber se o plano cabe.')
      : c.ok ? h('p', { class: 'nota fech-ok' }, c.folga > 0 ? `Cabe. Sobram ${brl(c.folga)} por mês para imprevistos ou para guardar mais.` : 'Cabe, sem sobra. Um imprevisto já aperta: se der, deixe uma folga.')
      : h('div', { class: 'nota aviso pilha j' }, h('p', null, `Não cabe: faltam ${brl(c.falta)} por mês.`),
        a ? h('p', null, `Adiar a meta ${a.name} para ${mesAno(a.para)} baixa para ${brl(a.porMes)} por mês.`) : h('p', null, 'Baixe um teto ou o valor de uma meta.'),
        h('div', { class: 'linha nao-print' }, a && h('button', { type: 'button', class: 'bt pri', onclick: () => muda(p => { const m = p.metas.find(x => x.id === a.id); if (m) m.due = a.para; }) }, `Adiar ${a.name} para ${MESES[+a.para.slice(5, 7) - 1]}`),
          h('button', { type: 'button', class: 'bt', onclick: () => muda(p => { p.passo = 5; }) }, 'Rever os tetos'))),
    e.total > 0 && c.renda > 0 && h('p', { class: 'mudo peq' }, `No ano, somando o 13º e o terço de férias (${brl(e.total)}), ${c.ano >= 0 ? `sobram cerca de ${brl(c.ano)}` : `faltam cerca de ${brl(-c.ano)}`}.`),
    h('p', { class: 'mudo peq' }, 'É uma estimativa: confira os valores. Ao aplicar, o app mostra cada mudança antes e você pode desfazer.'),
  ];
}

async function aplicarTudo(app, ctx) {
  const s = app.state, prox = s.fech.prox, base = prox.aplicado ? (() => { const c = JSON.parse(JSON.stringify(s)); C.desfazerAno(c); return c; })() : s;
  const M = C.mudancasAno(base, base.fech.prox, ctx);
  if (!M.textos.length) { toast('Nada a mudar: o plano já está assim.'); return; }
  const ok = await janela(`Aplicar a ${prox.ano}?`, h('div', { class: 'pilha' },
    h('p', null, 'Estas mudanças vão para o Plano do mês, a Reserva e caixinhas e as Despesas do ano:'),
    h('ul', { class: 'fech-lista' }, M.textos.map(t => h('li', null, t))),
    M.aviso && h('p', { class: 'mudo peq' }, M.aviso),
    !M.P.cabe.ok && M.P.cabe.renda > 0 && h('p', { class: 'nota aviso' }, `O plano ainda não cabe: faltam ${brl(M.P.cabe.falta)} por mês.`),
    h('p', { class: 'mudo peq' }, 'O plano não guarda valores por mês: a mudança vale a partir de agora. Os meses já fechados continuam comparados com o plano que valia neles.')),
  { ok: 'Aplicar' });
  if (!ok) return;
  C.aplicarAno(s, ctx, hoje()); vibra(); app.salvar();
  toast(`Planejamento de ${prox.ano} aplicado.`, false, { rotulo: 'Desfazer', fn: () => desfazerTudo(app, true) });
}
async function desfazerTudo(app, direto) {
  const s = app.state; if (!s.fech.prox?.aplicado) return;
  if (!direto && !await confirmar('Desfazer o planejamento?', 'O plano, as metas e as despesas do ano voltam a ser como eram antes de aplicar. O rascunho dos seis passos continua aqui.', 'Desfazer')) return;
  const r = C.desfazerAno(s); app.salvar();
  toast(r.ficaram.length ? `Desfeito. ${r.ficaram.join(', ')} ${r.ficaram.length > 1 ? 'ficaram' : 'ficou'}, porque já ${r.ficaram.length > 1 ? 'têm' : 'tem'} dinheiro guardado.` : 'Planejamento desfeito.');
}

/* ---------- Para começar o ano ---------- */
function comecoDoAno(app, ano, hj) {
  const s = app.state, l = C.lembretesDoAno(s, s.fech.prox?.ano === ano ? s.fech.prox : null, ano);
  return folha(`Para começar ${ano}`,
    h('div', { class: 'fech-esquecido linha' }, h('div', null, h('strong', null, 'Dinheiro esquecido'), h('p', { class: 'mudo peq' }, 'Uma lista do que conferir uma vez por ano para ver se há dinheiro seu parado em algum lugar.')),
      h('button', { type: 'button', class: 'bt empurra nao-print', onclick: () => app.ir('esquecido') }, 'Conferir')),
    l.length ? h('ul', { class: 'fech-lembretes' }, l.map(x => h('li', null, h('div', { class: 'linha' }, h('strong', null, x.titulo), x.confirmar && aConfirmar()), h('p', null, x.quando), x.fonte && fonte(x.fonte, x.link)))) : null,
    h('p', { class: 'mudo peq' }, 'As datas marcadas "a confirmar" ainda não foram publicadas para o ano: confira no site oficial antes de pagar.'));
}
