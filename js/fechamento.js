// Telas de: fechamento do mês. Todo dia 1º o app mostra o resumo do mês que passou e sugere um ajuste para o seguinte.
import { h, brl, dec, dia, mesNome, plural, toast, janela, confirmar, vibra } from './ui.js';
import * as P from './plano.js';
import { termo } from './glossario.js';
import * as C from './fechamento-calc.js';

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

function topo(app, f, seq) {
  const sm = f.sm, ym = f.ym;
  return h('section', { class: 'folha pilha fech-topo' },
    h('div', { class: 'linha' }, h('span', { class: 'fech-selo' }, `Fechamento de ${mesNome(ym).toLowerCase()}`), seq.meses > 1 && h('span', { class: 'chip fech-seq', title: 'Meses seguidos em que você abriu o fechamento' }, `${seq.meses} meses seguidos fechados`)),
    h('ul', { class: 'fech-frases' }, f.frases.map((x, i) => h('li', { class: i < 2 ? 'forte' : null }, x))),
    trio([['Entrou', brl(sm.income)], ['Saiu', brl(sm.spend)], [sm.surplus >= 0 ? 'Sobrou' : 'Faltou', brl(Math.abs(sm.surplus))], sm.taxa != null && [termo('taxa-poupanca', 'Taxa de poupança'), pctTxt(sm.taxa)]]),
    h('div', { class: 'linha nao-print' }, h('button', { class: 'bt pri', onclick: () => compartilhar(f) }, 'Compartilhar resumo'), h('button', { class: 'bt', onclick: () => print() }, 'Imprimir ou salvar PDF')));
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
function tela(app, t) {
  const s = app.state, hj = hoje(), meses = C.mesesFechados(s, hj);
  if (!meses.length) {
    const temAtual = s.tx.some(x => x.date.startsWith(hj.slice(0, 7)));
    return [cab(t), folha(null, h('div', { class: 'vazio' },
      h('p', null, temAtual ? `O primeiro fechamento fica pronto em 1º de ${mesNome(C.somaMes(hj.slice(0, 7), 1)).toLowerCase()}, quando este mês terminar.` : 'O fechamento aparece quando um mês termina com lançamentos.'),
      h('p', { class: 'mudo peq' }, 'Todo dia 1º o app mostra quanto entrou, quanto saiu, onde estourou e quanto foi guardado, e sugere um ajuste para o mês seguinte.'),
      !s.tx.length && h('button', { class: 'bt pri', onclick: () => app.ir('importar') }, 'Importar extrato')))];
  }
  const ym = meses.includes(app.params.mes) ? app.params.mes : C.mesPadrao(s, hj);
  registraAbertura(app, ym);
  const ctx = planoDe(s, ym), f = C.fechamento(s, ym, { plano: ctx.plano, hoje: hj }), seq = C.sequencia(s.fech.vistos, hj);
  return [cab(t, seletor(app, meses, ym)),
    h('p', { class: 'so-print mudo' }, `Gerado em ${dia(hj)}${s.demo ? ', com dados fictícios' : ''}`),
    h('div', { class: 'pilha' },
      topo(app, f, seq),
      sugestoesFolha(app, f),
      h('div', { class: 'duas' }, ondeEstourou(app, f, ctx), h('div', { class: 'pilha' }, entradasSaidas(f), guardadosFolha(app, f))),
      h('div', { class: 'duas' }, anotacao(app, f, ctx), h('div', { class: 'pilha' }, contasFolha(app, f), investFolha(app, f), sequenciaFolha(seq, ym))))];
}
function sequenciaFolha(seq, ym) {
  return folha('Sequência', h('p', null, seq.meses ? h('strong', null, `${plural(seq.meses, 'mês fechado', 'meses fechados')} em seguida`) : 'A sequência começa no próximo fechamento.'),
    h('p', { class: 'mudo peq' }, 'Abrir o fechamento todo começo de mês ajuda a corrigir a rota cedo, enquanto ainda dá tempo de mudar o mês seguinte.'));
}

export const TELAS = { fechamento: ['Fechamento do mês', tela] };
export const FERR = [['fechamento', 'Fechamento do mês', 'Resumo do mês que passou: quanto entrou e saiu, onde estourou, quanto foi guardado e um ajuste sugerido para o mês seguinte.']];

/** Do dia 1 ao dia 7, até a pessoa abrir o fechamento do mês passado. */
export function avisos(app) {
  const j = C.janelaDoFechamento(app.state, hoje()); if (!j?.pendente) return [];
  return [[`O fechamento de ${C.nomeMes(j.ym)} está pronto.`, 'Ver o fechamento', () => app.ir('fechamento', { mes: j.ym })]];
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
