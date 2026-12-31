// Repetidos: a pergunta antes de gravar (à mão, falando, colado, importado) e a tela Revisar duplicados.
// As regras ficam em duplicados-calc.js; aqui só se mostra e se pergunta. Nada é apagado sem a pessoa escolher, e o que sai pode voltar.
import { h, brl, dia, plural, toast, janela, vibra, resumoTela, verDetalhes } from './ui.js';
import { SPECIAL } from './state.js';
import * as D from './duplicados-calc.js';
import { termo } from './glossario.js';

const cab = (t, ...a) => h('div', { class: 'cab' }, h('h1', null, t), a.some(Boolean) && h('div', { class: 'acoes' }, a.filter(Boolean)));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const nomeCentro = (s, id) => [...s.centers, ...SPECIAL].find(c => c.id === id)?.name || 'Outros';
const mesmo = (app, st) => { try { return app.state === st; } catch { return false; } };
export const quando = t => `${dia(t.date)}${t.time ? ` às ${t.time}` : ''}`;
export const conta = t => t.account && t.account !== 'Manual' ? t.account : 'sem conta (lançamento manual)';
export const motivosFrase = ms => { const l = ms.map((m, i) => i ? m : m[0].toUpperCase() + m.slice(1)); return l.length > 1 ? `${l.slice(0, -1).join('; ')} e ${l.at(-1)}.` : `${l[0] || ''}.`; };

/** Ficha de um lançamento, para pôr dois lado a lado. */
export function ficha(s, t, rotulo, { recomendado, acao } = {}) {
  return h('article', { class: 'dup-ficha' + (recomendado ? ' recomendado' : '') },
    h('div', { class: 'linha' }, h('strong', null, rotulo), recomendado && h('span', { class: 'chip dup-rec' }, 'Recomendado')),
    h('dl', { class: 'dup-dl' },
      [['Data', dia(t.date)], ['Hora', t.time || 'sem hora'], ['Valor', brl(t.amount)], ['Descrição', t.desc], ['Conta', conta(t)], ['Centro de custo', nomeCentro(s, t.cat)], ['De onde veio', D.ORIGENS[D.origem(t)]]]
        .map(([a, b]) => h('div', null, h('dt', null, a), h('dd', { class: a === 'Valor' ? 'num ' + (t.amount > 0 ? 'pos' : '') : null }, b)))),
    acao);
}
export const porque = (c, nivel = c.nivel) => h('p', { class: 'nota' + (nivel === 'talvez' ? '' : ' aviso') }, h('strong', null, `${D.NIVEIS[nivel] || 'Parecido'}. `), 'Por que a Gaveta perguntou: ', motivosFrase(c.motivos));

/**
 * Pergunta se `novo` (ainda não gravado) é o mesmo que `par.tx` (já gravado). Devolve 'existente' (fica o que já estava),
 * 'novo' (fica o novo), 'ambos' (são diferentes) ou null (voltar sem gravar).
 */
export async function perguntar(app, novo, par, mais = 0) {
  const s = app.state, ex = par.tx, sug = D.sugereManter(ex, novo) === ex ? 'existente' : 'novo', provavel = par.nivel !== 'talvez';
  let escolha = null;
  const op = (v, txt, dica) => h('label', null, h('input', { type: 'radio', name: 'esc', value: v, required: true, checked: provavel && v === sug }), h('span', null, txt, dica && h('small', { class: 'mudo peq dup-dica' }, dica)));
  const motivoRec = t => D.origem(t) === 'extrato' ? 'veio do extrato, que é o registro oficial do banco' : 'já estava gravado';
  const ok = await janela(provavel ? 'Este lançamento parece repetido' : 'Este lançamento pode ser repetido', h('div', { class: 'pilha dup-pergunta' },
    h('p', null, provavel ? 'Já existe na Gaveta um lançamento muito parecido. Se for o mesmo gasto, fique com um só para não contar duas vezes.' : 'Existe um lançamento parecido. Confira: pode ser o mesmo gasto lançado de dois jeitos, ou dois gastos iguais de verdade.'),
    h('div', { class: 'dup-lado' }, ficha(s, novo, 'O que você está lançando', { recomendado: provavel && sug === 'novo' }), ficha(s, ex, 'O que já está na Gaveta', { recomendado: provavel && sug === 'existente' })),
    porque(par), mais > 0 && h('p', { class: 'mudo peq' }, `Há mais ${plural(mais, 'lançamento parecido', 'lançamentos parecidos')}. Depois de gravar, confira em Revisar duplicados.`),
    h('fieldset', null, h('legend', null, 'O que fazer?'), h('div', { class: 'opcoes' },
      op('existente', 'É o mesmo gasto: ficar só com o que já está na Gaveta', sug === 'existente' ? `Recomendado: ${motivoRec(ex)}. A hora e o centro de custo que você escolheu passam para ele.` : 'O que você está lançando não é gravado.'),
      op('novo', 'É o mesmo gasto: ficar só com o que você está lançando', sug === 'novo' ? `Recomendado: ${motivoRec(novo)}.` : 'O que já estava sai da lista.'),
      op('ambos', 'São gastos diferentes: manter os dois', 'A Gaveta não pergunta de novo sobre estes dois.'))),
    h('p', { class: 'mudo peq' }, 'O que sair vai para Apagados recentemente, em Revisar duplicados, e pode voltar a qualquer momento.')),
  { ok: 'Confirmar', cancelar: 'Voltar', onOk: f => { escolha = f.get('esc'); if (!escolha) throw new Error('Escolha uma das opções.'); } });
  return ok ? escolha : null;
}

/**
 * A barreira para o que a pessoa lança (à mão, falando, colado). Pergunta antes de gravar e só depois aplica as escolhas.
 * Devolve { gravar: [novos para pôr em state.tx], pulados: [repetidos com certeza, não gravados], mantidos: n }. Lança erro se a pessoa voltar.
 * `forcar`: ids que a pessoa já marcou de propósito como outro gasto igual (entram sem perguntar).
 */
export async function conferirNovos(app, novos, { forcar } = {}) {
  const s = app.state, decisoes = [], gravar = [], pulados = [];
  for (const n of novos) {
    const ach = D.procuraParecidos(s, n), p = ach[0];
    if (forcar?.has(n.id)) { decisoes.push([n]); for (const q of ach) D.marcaDiferentes(s, n.id, q.tx.id); continue; } // a pessoa marcou de propósito um igual
    if (!p) { decisoes.push([n]); continue; }
    if (p.nivel === 'certo') { pulados.push(n); continue; }
    const r = await perguntar(app, n, p, ach.length - 1);
    if (!r) throw new Error('Nada foi gravado. Confira e toque de novo quando quiser.');
    if (!mesmo(app, s)) throw new Error('Você trocou de finanças. Nada foi gravado.');
    decisoes.push([n, r, p.tx]);
  }
  let mantidos = 0;
  for (const [n, r, ex] of decisoes) {
    if (!r) gravar.push(n);
    else if (r === 'ambos') { gravar.push(n); D.marcaDiferentes(s, n.id, ex.id); }
    else if (r === 'novo') { gravar.push(n); D.mantemUm(s, n, ex); mantidos++; }
    else { D.mantemUm(s, ex, n); mantidos++; }
  }
  return { gravar, pulados, mantidos };
}
/** Aviso dos repetidos com certeza que não foram gravados, com a opção de gravar mesmo assim. */
export function avisarPulados(app, pulados, prefixo = '') {
  const st = app.state; if (!pulados.length) return false;
  const um = pulados.length === 1;
  toast(`${prefixo}${um ? `"${pulados[0].desc}" já estava gravado igualzinho e não foi incluído de novo.` : `${plural(pulados.length, 'lançamento já estava gravado', 'lançamentos já estavam gravados')} igualzinho e não ${um ? 'foi incluído' : 'foram incluídos'} de novo.`}`, false,
    { rotulo: 'Incluir mesmo assim', fn: () => { if (!mesmo(app, st)) return toast('Você trocou de finanças.', true); for (const n of pulados) { st.tx.push(n); for (const p of D.procuraParecidos(st, n)) D.marcaDiferentes(st, n.id, p.tx.id); } app.salvar(); toast(um ? 'Incluído.' : 'Incluídos.'); } });
  return true;
}

/** Grava o que passou pela barreira de repetidos e avisa, com Desfazer. */
export function gravarConferidos(app, r, { rotulo = '', depois } = {}) {
  const st = app.state; st.tx.push(...r.gravar); depois?.(r);
  const datas = [...r.gravar, ...r.pulados].map(x => x.date).sort(); if (datas.length) app.mes = datas.at(-1).slice(0, 7);
  app.salvar(); vibra();
  if (!r.gravar.length && !r.mantidos) return avisarPulados(app, r.pulados);
  if (r.pulados.length) avisarPulados(app, r.pulados, r.gravar.length ? `${plural(r.gravar.length, 'incluído', 'incluídos')}. ` : '');
  else {
    const txt = r.gravar.length === 1 && !r.mantidos ? `Incluído: ${r.gravar[0].desc}, ${brl(r.gravar[0].amount)}.` : r.gravar.length ? `${rotulo || plural(r.gravar.length, 'lançamento incluído', 'lançamentos incluídos')}.${r.mantidos ? ` ${plural(r.mantidos, 'repetido resolvido', 'repetidos resolvidos')}: ficou um de cada.` : ''}` : 'Não incluí de novo: ficou o que já estava, com a hora e o centro de custo que você escolheu.';
    toast(txt, false, { rotulo: 'Desfazer', fn: () => { if (!mesmo(app, st)) return toast('Não deu para desfazer: você trocou de finanças.', true); D.desfazInclusao(st, r.gravar, r.mantidos); app.salvar(); toast('Desfeito.'); } });
  }
}
/* ---------- Desfazer e lixeira ---------- */
export function desfazerUltimo(app) {
  const st = app.state, t = D.devolver(st); if (!t) return toast('Não há o que desfazer.', true);
  app.salvar(); vibra(); toast(`De volta: ${t.desc}, ${brl(t.amount)}.`);
}
/** Aviso com Desfazer depois de "manter só um". */
export function avisoMantido(app, n, extra = '') {
  const st = app.state;
  toast(`${n === 1 ? 'Ficou só um dos dois.' : `${plural(n, 'par resolvido', 'pares resolvidos')}: ficou um de cada.`}${extra}`, false, { rotulo: 'Desfazer', fn: () => { if (!mesmo(app, st)) return toast('Você trocou de finanças.', true); for (let i = 0; i < n; i++) D.devolver(st); app.salvar(); toast('Desfeito. Os dois lançamentos estão na lista.'); } });
}

/* ---------- Tela Revisar duplicados ---------- */
let cache = { tx: null, n: -1, sig: '', pares: [] };
/** Pares parecidos ainda não revisados (guardados enquanto a lista não muda). */
export function pares(state) {
  const sig = `${state.tx.length}|${state.dup?.naoDup?.length}|${state.dup?.lixeira?.length}|${state.tx.reduce((a, t) => (a + t.amount * 7 + t.date.charCodeAt(9) + (t.time ? t.time.charCodeAt(4) : 0)) % 1e9, 0)}`;
  if (cache.tx !== state.tx || cache.sig !== sig) cache = { tx: state.tx, sig, pares: D.paresParecidos(state) };
  return cache.pares;
}
export const explicacao = () => h('details', { class: 'dup-como' }, h('summary', null, 'Como a Gaveta decide que dois lançamentos são o mesmo'),
  h('ul', { class: 'pilha j' },
    h('li', null, 'Os dois precisam ter o mesmo valor, em centavos, e ser os dois saídas ou os dois entradas. Uma diferença pequena só conta quando a descrição é a mesma e um deles foi digitado por você (por exemplo, "gastei 68" e o extrato diz 67,90).'),
    h('li', null, 'A data precisa ser a mesma. Quando um deles veio do extrato ou foi digitado, aceita um dia de diferença: o banco às vezes registra no dia seguinte, e a gente pode errar o dia.'),
    h('li', null, 'Quando os dois têm hora, até 30 minutos de diferença conta como o mesmo horário e até 2 horas como "pode ser" (ninguém lembra a hora exata). Com mais de 2 horas no mesmo dia, são dois gastos, como dois cafés.'),
    h('li', null, 'Muitos extratos e faturas só trazem a data. Aí a comparação é pelo dia.'),
    h('li', null, 'Descrição parecida (como "Mercado" e "SUPERMERCADO MODELO") aumenta a certeza. Contas diferentes só contam quando um deles foi lançado na mão, falando, colado ou pelo lançamento automático, porque é comum lançar na hora e depois importar o extrato da conta.'),
    h('li', null, ['Dois lançamentos do mesmo arquivo nunca são o mesmo: o banco lista cada um. Já o mesmo código que o banco dá a cada lançamento do ', termo('extrato', 'extrato'), ' (o FITID), na mesma conta, é repetido com certeza, e nem chega a ser gravado de novo.']),
    h('li', null, 'Quando é o mesmo, a sugestão é ficar com o do extrato, que é o registro oficial do banco, levando a hora e o centro de custo que você escolheu. Nada sai sem você escolher, e o que sai fica em Apagados recentemente.')));

function parCard(app, p) {
  const s = app.state, sug = D.sugereManter(p.a, p.b), outro = x => x === p.a ? p.b : p.a;
  const fica = x => () => { if (!s.tx.includes(x) || !s.tx.includes(outro(x))) return app.tela(); D.mantemUm(s, x, outro(x)); app.salvar(); vibra(); avisoMantido(app, 1, ` Ficou: ${x.desc}.`); };
  const rot = (x, i) => `${i ? 'Segundo' : 'Primeiro'}: ${D.ORIGENS[D.origem(x)].toLowerCase()}`;
  return h('article', { class: 'dup-par' }, h('div', { class: 'linha' }, h('span', { class: 'chip ' + (p.nivel === 'talvez' ? '' : 'dup-forte') }, D.NIVEIS[p.nivel]), h('span', { class: 'mudo peq' }, `${quando(p.a)} · ${brl(p.a.amount)}`)),
    h('div', { class: 'dup-lado' }, [p.a, p.b].map((x, i) => ficha(s, x, rot(x, i), { recomendado: p.nivel !== 'talvez' && x === sug, acao: h('button', { class: 'bt' + (x === sug && p.nivel !== 'talvez' ? ' pri' : ''), 'aria-label': `Manter só ${x.desc} de ${quando(x)}`, onclick: fica(x) }, 'É o mesmo: ficar com este') }))),
    porque(p), h('div', { class: 'linha' }, h('button', { class: 'bt txt', onclick: () => { D.marcaDiferentes(s, p.a.id, p.b.id); app.salvar(); toast('Certo: são diferentes. A Gaveta não pergunta de novo sobre estes dois.'); } }, 'São diferentes: manter os dois')));
}
function lixeira(app) {
  const s = app.state, L = s.dup?.lixeira || []; if (!L.length) return null;
  return folha('Apagados recentemente', h('p', { class: 'mudo peq' }, `Os últimos ${L.length === 1 ? 'lançamento que saiu' : `${L.length} lançamentos que saíram`} por "ficar com um só". Guardamos até 50. Toque em Devolver se escolheu errado.`),
    h('ul', { class: 'pilha j dup-lixo' }, [...L].map((x, i) => [x, i]).reverse().map(([x, i]) => h('li', { class: 'linha item-lista' },
      h('span', { class: 'dup-lixo-txt' }, h('strong', null, x.tx.desc), h('small', { class: 'mudo' }, ` ${quando(x.tx)} · ${conta(x.tx)} · ${D.ORIGENS[D.origem(x.tx)].toLowerCase()}`)),
      h('span', { class: 'num empurra ' + (x.tx.amount > 0 ? 'pos' : '') }, brl(x.tx.amount)),
      h('button', { class: 'bt txt', 'aria-label': `Devolver ${x.tx.desc}`, onclick: () => { const t = D.devolver(s, i); app.salvar(); toast(t ? `De volta: ${t.desc}.` : 'Esse lançamento já está na lista.'); } }, 'Devolver')))));
}
function revisar(app, t) {
  const s = app.state, ps = pares(s), nd = s.dup?.naoDup?.length || 0, L = s.dup?.lixeira || [];
  const desfazer = L.length > 0 && h('button', { class: 'bt', onclick: () => desfazerUltimo(app) }, 'Desfazer o último');
  const todos = ps.filter(p => p.nivel !== 'talvez').length > 1 && ({ onclick: () => {
    let n = 0; for (const p of ps.filter(p => p.nivel !== 'talvez')) { const x = D.sugereManter(p.a, p.b), o = x === p.a ? p.b : p.a; if (s.tx.includes(x) && s.tx.includes(o)) { D.mantemUm(s, x, o); n++; } }
    app.salvar(); vibra(); avisoMantido(app, n);
  } });
  const prov = ps.filter(p => p.nivel !== 'talvez').length, VISTOS = 5;
  const naoDup = nd > 0 && folha(null, h('p', { class: 'mudo peq' }, `${plural(nd, 'par foi marcado', 'pares foram marcados')} por você como gastos diferentes e não ${nd === 1 ? 'aparece' : 'aparecem'} mais aqui.`),
    h('div', null, h('button', { class: 'bt txt', onclick: () => { s.dup.naoDup = []; app.salvar(); toast('Pronto: a Gaveta volta a perguntar sobre esses pares.'); } }, 'Voltar a perguntar sobre eles')));
  if (!ps.length) return [cab(t, desfazer), h('div', { class: 'pilha dup-tela' },
    folha(null, h('p', { class: 'frase' }, 'Nenhum lançamento repetido à vista.'),
      h('p', { class: 'mudo' }, 'A Gaveta confere cada lançamento antes de gravar, venha do extrato, da voz, do texto colado ou de um lançamento automático. Quando algo parecer repetido, aparece aqui.')),
    verDetalhes('duplicados', 'Ver apagados e como a Gaveta decide', lixeira(app), naoDup, explicacao()))];
  return [cab(t, desfazer), h('div', { class: 'pilha dup-tela' },
    resumoTela({ rotulo: 'Para revisar', valor: plural(ps.length, 'par', 'pares'), tom: prov ? 'acc' : null,
      frase: `${ps.length === 1 ? 'Parece o mesmo gasto lançado duas vezes' : 'Parecem o mesmo gasto lançado duas vezes'}${prov ? ` (${plural(prov, 'provável', 'prováveis')})` : ''}. Para cada par, escolha com qual ficar, ou diga que são gastos diferentes.`,
      acoes: todos ? [['Aceitar todas as recomendações dos prováveis', todos.onclick, 'pri']] : [] }),
    ...ps.slice(0, VISTOS).map(p => parCard(app, p)),
    verDetalhes('duplicados', ps.length > VISTOS ? `Ver os outros ${Math.min(ps.length, 60) - VISTOS} pares e mais detalhes` : 'Ver apagados e como a Gaveta decide',
      h('p', { class: 'mudo' }, 'O mesmo gasto pode entrar duas vezes: lançado na hora (à mão, falando ou colado) e depois pelo extrato.'),
      ps.slice(VISTOS, 60).map(p => parCard(app, p)), ps.length > 60 && h('p', { class: 'mudo' }, 'Mostrando os 60 mais recentes. Resolva estes para ver os demais.'),
      lixeira(app), naoDup, explicacao()))].filter(Boolean);
}

/** Botão para a tela Lançamentos (só quando há pares). */
export function botaoRevisar(app) {
  const n = pares(app.state).length; if (!n) return null;
  return h('button', { class: 'bt dup-bt', onclick: () => app.ir('duplicados') }, `Revisar duplicados (${n})`);
}

export const TELAS = { duplicados: ['Revisar duplicados', revisar] };
export const FERR = [['duplicados', 'Revisar duplicados', 'Acha lançamentos que parecem o mesmo gasto (lançado na mão e depois no extrato, por exemplo) e deixa você ficar com um só.']];
export function avisos(app) {
  const n = pares(app.state).length; if (!n) return [];
  return [[`${plural(n, 'par de lançamentos parece repetido', 'pares de lançamentos parecem repetidos')}. Confira para não contar o mesmo gasto duas vezes.`, 'Revisar', () => app.ir('duplicados')]];
}
export function blocoVisao() { return null; }
