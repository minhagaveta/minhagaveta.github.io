// Tela "Compras grandes": duas abas.
// Desejos (antes da compra): anotar o que quer com o preço, ver quanto custa em horas de trabalho, esperar de 24 h a 30 dias e, no fim,
// responder "Ainda quer?" (vira cofrinho, compra ou dinheiro que ficou com você). Histórico de preço manual e filtro da Black Friday.
// Garantias (depois da compra): prazos de cada compra (arrependimento, fabricante, legal, estendida), "Deu defeito" com os 30 dias do
// conserto e o texto pronto para pedir a troca. Sem foto: a nota fica no e-mail ou numa pasta do celular.
import { h, brl, dec, dia, plural, toast, campo, janela, confirmar, vibra, icone, resumoTela, verDetalhes } from './ui.js';
import { parseMoney } from './parsers.js';
import { rendaBase } from './plano.js';
import * as W from './desejos-calc.js';
import * as G from './garantias-calc.js';

const cab = (t, ...a) => h('div', { class: 'cab' }, h('h1', null, t), a.some(Boolean) && h('div', { class: 'acoes' }, a.filter(Boolean)));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const reais = c => c ? (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
const dinheiro = (name, c, p = {}) => h('input', { name, inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', value: reais(c), ...p });
const lerValor = (v, rotulo, obrig = false) => { const s = String(v ?? '').trim(); if (!s) { if (obrig) throw new Error(`${rotulo}: informe o valor.`); return 0; } const n = parseMoney(s); if (n == null || n < 0) throw new Error(`${rotulo}: informe um valor como 1.250,00.`); return n; };
const hoje = () => W.hojeLocal();
const SD = app => (app.state.desejos ||= W.normalizaDesejos({}));
const SG = app => (app.state.garantias ||= G.normalizaGarantias({}));
const ABAS = [['desejos', 'Desejos'], ['garantias', 'Garantias']];
const barra = (p, nome) => h('div', { class: 'medidor cp-barra', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(p), 'aria-label': nome }, h('i', { style: { width: Math.min(100, Math.max(0, p)) + '%' } }));
const linkOficial = ([url, nome]) => h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', class: 'bt txt' }, nome, ' ↗');
const ano = () => +hoje().slice(0, 4);
const desfazer = fn => ({ rotulo: 'Desfazer', fn });
let filtro = 'ativos'; // filtro da fila nesta visita (não vai para o cofre)

/* ---------- Renda e horas ---------- */
function renda(app) {
  let receitas = 0; try { const r = rendaBase(app.state, hoje().slice(0, 7)); receitas = r.valor; } catch {}
  return W.rendaMensal(app.state, { hoje: hoje(), receitas });
}
const horasTxt = x => x ? `= ${dec(x.horas, 1)} h de trabalho${x.dias ? ` (${dec(x.dias, 1)} ${x.dias === 1 ? 'dia' : 'dias'} de 8 h)` : ''}` : '';
function ajustes(app) {
  const c = SD(app).cfg, padrao = W.horasSemana({}, hoje());
  return janela('Horas e renda', h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, 'Servem só para mostrar o preço em horas de trabalho. Nada disso sai do seu aparelho sem cifra.'),
    campo('Renda líquida por mês (opcional)', dinheiro('r', c.rendaManual), 'O que cai na conta. Em branco, a Gaveta usa o salário dos lançamentos automáticos, as suas receitas ou a calculadora da carteira.'),
    h('div', { class: 'grade' },
      campo('Horas de trabalho por semana', h('input', { name: 'hs', type: 'number', min: 1, max: 80, inputmode: 'numeric', value: c.horasSemana || '', placeholder: dec(padrao, 0) }), `Em branco: ${dec(padrao, 0)} h, a jornada da lei hoje.`),
      campo('Deslocamento por dia (minutos)', h('input', { name: 'dl', type: 'number', min: 0, max: 300, inputmode: 'numeric', value: c.deslocamento || '' }), 'Ida e volta. O tempo no trânsito também é custo.')),
    h('label', { class: 'cp-check' }, h('input', { type: 'checkbox', name: 'av', checked: c.aviso }), h('span', null, 'Avisar no celular quando um desejo terminar a espera', h('small', { class: 'mudo peq cp-dica' }, 'O aviso não traz o nome nem o preço do desejo.')))),
  { ok: 'Salvar', onOk: f => {
    const hs = String(f.get('hs') || '').trim(), dl = String(f.get('dl') || '').trim(), nh = hs ? +hs : 0, nd = dl ? +dl : 0;
    if (hs && !(Number.isInteger(nh) && nh >= 1 && nh <= 80)) throw new Error('Horas por semana: de 1 a 80.');
    if (dl && !(Number.isInteger(nd) && nd >= 0 && nd <= 300)) throw new Error('Deslocamento: de 0 a 300 minutos.');
    Object.assign(c, { rendaManual: lerValor(f.get('r'), 'Renda'), horasSemana: nh, deslocamento: nd, aviso: f.get('av') === 'on' }); app.salvar(); toast('Ajustes salvos.');
  } });
}

/* ---------- Desejo: incluir e editar ---------- */
function editarDesejo(app, d) {
  const S = SD(app), R = renda(app), base = d || { name: '', price: 0, loja: '', link: '', wait: 0, bf: false, alvo: 0 };
  const preco = dinheiro('p', base.price, { required: true, autofocus: !d }), espera = h('select', { name: 'w' }), info = h('p', { class: 'nota cp-horas', 'aria-live': 'polite' });
  let mexeu = !!d;
  const atualiza = () => {
    let p = 0; try { p = lerValor(preco.value, 'Preço'); } catch {}
    const x = W.horasDeTrabalho(p, R, S.cfg, hoje()), sug = W.sugereEspera(x, S.cfg, hoje()), atual = mexeu ? +espera.value || base.wait || sug : sug;
    espera.replaceChildren(...W.ESPERAS.map(w => h('option', { value: String(w), selected: w === atual }, W.NOME_ESPERA[w] + (w === sug ? ' (sugerido)' : ''))));
    info.replaceChildren(p ? x ? `${horasTxt(x)}. Sugestão: esperar ${W.NOME_ESPERA[sug]}.` : `Sugestão: esperar ${W.NOME_ESPERA[sug]}. Informe sua renda em Horas e renda para ver o preço em horas de trabalho.` : 'Informe o preço para ver quanto ele custa em horas de trabalho.');
  };
  preco.addEventListener('input', atualiza); espera.addEventListener('change', () => { mexeu = true; }); atualiza();
  return janela(d ? `Editar ${d.name}` : 'Novo desejo', h('div', { class: 'pilha' },
    campo('O que você quer comprar', h('input', { name: 'n', required: true, maxlength: 60, autocomplete: 'off', value: base.name, placeholder: 'Ex.: Fone sem fio' })),
    h('div', { class: 'grade' }, campo('Preço', preco), campo('Esperar antes de decidir', espera)), info,
    h('details', { open: d && (d.loja || d.link || d.alvo) ? true : null }, h('summary', null, 'Loja, link e preço-alvo (opcional)'), h('div', { class: 'pilha j' },
      h('div', { class: 'grade' }, campo('Loja', h('input', { name: 'l', maxlength: 40, autocomplete: 'off', value: base.loja })), campo('Preço-alvo', dinheiro('a', base.alvo), 'Mostra um selo quando o preço anotado chegar nele.')),
      campo('Link do produto', h('input', { name: 'k', type: 'url', maxlength: 300, inputmode: 'url', autocomplete: 'off', value: base.link, placeholder: 'https://' }), 'Só para você abrir depois. A Gaveta não busca preço em loja nenhuma.'))),
    h('label', { class: 'cp-check' }, h('input', { type: 'checkbox', name: 'bf', checked: base.bf }), h('span', null, `Esperar a Black Friday ${dia(W.proximaBlackFriday(hoje())).slice(-4)}`, h('small', { class: 'mudo peq cp-dica' }, `É em ${dia(W.proximaBlackFriday(hoje()))}. Anote os preços nas semanas antes para saber se o desconto é de verdade.`)))),
  { ok: d ? 'Salvar' : 'Pôr na fila', onOk: f => {
    const dados = { name: String(f.get('n') || ''), price: lerValor(f.get('p'), 'Preço', true), loja: String(f.get('l') || ''), link: String(f.get('k') || '').trim(), wait: +f.get('w'), bf: f.get('bf') === 'on', alvo: lerValor(f.get('a'), 'Preço-alvo') };
    if (!dados.price) throw new Error('Informe o preço.');
    const n = W.novoDesejo(dados, d ? d.created : hoje());
    if (d) { Object.assign(d, { name: n.name, price: n.price, loja: n.loja, link: n.link, bf: n.bf, alvo: n.alvo }); if (d.status === 'esperando' && n.wait !== d.wait) W.trocaEspera(d, n.wait); app.salvar(); return toast('Desejo atualizado.'); }
    if (S.list.length >= W.MAX_DESEJOS) throw new Error(`O limite é de ${W.MAX_DESEJOS} desejos. Apague alguns já decididos.`);
    S.list.unshift(n); app.salvar(); vibra(); toast(`${n.name} entrou na fila. Volte em ${dia(n.until)} para decidir.`);
  } });
}
function anotarPreco(app, d) {
  return janela(`Preço de hoje: ${d.name}`, h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, 'Anote o preço que você viu, com a loja. Com alguns preços, dá para ver se subiu, caiu ou se o desconto é de verdade. Inclua o frete, se tiver.'),
    h('div', { class: 'grade' }, campo('Preço visto', dinheiro('v', 0, { autofocus: true, required: true })), campo('Data', h('input', { type: 'date', name: 'd', required: true, max: hoje(), value: hoje() }))),
    campo('Loja (opcional)', h('input', { name: 'l', maxlength: 40, autocomplete: 'off', value: d.precos.at(-1)?.loja || d.loja }))),
  { ok: 'Anotar', onOk: f => { const p = W.anotaPreco(d, { date: f.get('d'), value: lerValor(f.get('v'), 'Preço', true), loja: String(f.get('l') || '') }); app.salvar(); vibra();
    toast(`Preço anotado: ${brl(p.value)}.`, false, desfazer(() => { const i = d.precos.indexOf(p); if (i >= 0) d.precos.splice(i, 1); app.salvar(); })); } });
}
function trocarEspera(app, d) {
  return janela(`Espera de ${d.name}`, h('div', { class: 'pilha' }, h('p', { class: 'mudo' }, `A espera conta desde ${dia(d.created)}, quando você anotou o desejo.`),
    campo('Esperar', h('select', { name: 'w', value: String(d.wait) }, W.ESPERAS.map(w => h('option', { value: String(w) }, W.NOME_ESPERA[w]))))),
  { ok: 'Trocar', onOk: f => { const antes = [d.wait, d.until]; W.trocaEspera(d, +f.get('w')); app.salvar(); toast(`Agora a decisão fica para ${dia(d.until)}.`, false, desfazer(() => { [d.wait, d.until] = antes; app.salvar(); })); } });
}

/* ---------- Decisões ---------- */
const MSG = { nao: d => `${brl(W.precoAtual(d))} ficaram com você.`, juntar: d => `Cofrinho "${d.name}" criado em Reserva e caixinhas.`, tenho: d => `${d.name} marcado como comprado.` };
function decide(app, d, escolha) {
  let r; try { r = W.decide(app.state, d, escolha, hoje()); } catch (e) { return toast(e.message, true); }
  app.salvar(); vibra();
  toast(MSG[escolha === 'comprei' ? 'tenho' : escolha](d), false, desfazer(() => { W.desfaz(app.state, d, r); app.salvar(); toast('Desfeito.'); }));
  if (escolha === 'tenho' || escolha === 'comprei') comprou(app, d);
}
/** Depois de comprar: lembra o arrependimento e oferece guardar a garantia, já com nome, loja, data e valor. */
function comprou(app, d) {
  return janela('Comprou!', h('div', { class: 'pilha' },
    h('p', null, 'Quer guardar a garantia? A Gaveta mostra até quando vai cada prazo e avisa antes de acabar.'),
    h('p', { class: 'nota' }, W.REGRAS.arrependimento.texto),
    h('p', { class: 'mudo peq' }, 'O gasto não é lançado aqui: ele chega pelo extrato ou pelo lançamento que você fizer, para não contar duas vezes.')),
  { ok: 'Guardar a garantia', cancelar: 'Agora não', onOk: () => { setTimeout(() => editarGarantia(app, null, { nome: d.name, loja: d.precos.at(-1)?.loja || d.loja, compra: hoje(), valor: W.precoAtual(d), desejo: d.id }), 0); } });
}
async function excluirDesejo(app, d) {
  const S = SD(app); if (!await confirmar(`Excluir ${d.name}`, d.goalId ? 'O desejo sai da fila. O cofrinho continua em Reserva e caixinhas.' : 'O desejo e os preços anotados saem da fila.', 'Excluir')) return;
  const i = S.list.indexOf(d); if (i < 0) return; S.list.splice(i, 1); app.salvar(); toast('Desejo excluído.', false, desfazer(() => { S.list.splice(i, 0, d); app.salvar(); }));
}

/* ---------- Desejo: cartão ---------- */
function precosBloco(d) {
  const H = W.historico(d); if (!H.n) return null;
  return h('details', { class: 'cp-precos' }, h('summary', null, `Preços anotados (${H.n})`), h('div', { class: 'pilha j' },
    h('p', { class: 'mudo peq' }, [`último ${brl(H.ultimo)} em ${dia(H.data)}${H.loja ? ' na ' + H.loja : ''}`, H.n > 1 && `de ${brl(H.menor)} a ${brl(H.maior)}`, H.variacao != null && Math.abs(H.variacao) >= 0.5 && `${H.variacao > 0 ? 'subiu' : 'caiu'} ${dec(Math.abs(H.variacao))}% desde ${dia(H.desde)}`].filter(Boolean).join(' · ')),
    h('ul', { class: 'cp-hist' }, [...d.precos].reverse().map(p => h('li', { class: 'linha' }, h('span', null, dia(p.date), p.loja && h('small', { class: 'mudo' }, ' ' + p.loja)), h('span', { class: 'num empurra' }, brl(p.value)))))));
}
function bfBloco(d) {
  if (!d.bf) return null;
  const hj = hoje(), alvo = W.proximaBlackFriday(hj), A = W.analiseBF(d, +alvo.slice(0, 4)), dd = W.dias(hj, A.data);
  const linhas = [dd > 0 ? `Black Friday em ${dia(A.data)} (${plural(dd, 'dia', 'dias')}).` : dd === 0 ? 'Hoje é Black Friday.' : `A Black Friday foi em ${dia(A.data)}.`];
  if (dd > 8 && A.nRef < 2) linhas.push('Anote o preço algumas vezes antes: é a sua referência para saber se o desconto é de verdade.');
  if (A.ref) linhas.push(`Preço de referência (antes): ${brl(A.ref)}.`);
  if (A.desconto != null) linhas.push(A.desconto > 0 ? `Desconto real: ${dec(A.desconto)}%.` : 'Sem desconto real sobre o preço de antes.');
  return h('div', { class: 'cp-bf pilha j' }, h('p', { class: 'mudo peq' }, linhas.join(' ')),
    A.alerta && h('p', { class: 'nota aviso' }, h('strong', null, 'Cuidado: '), 'o preço desta semana não está abaixo do que você já viu antes. Pode ser desconto de mentira ("metade do dobro").'));
}
function cartaoDesejo(app, x, R) {
  const { d, s } = x, cfg = SD(app).cfg, p = W.precoAtual(d), hrs = W.horasDeTrabalho(p, R, cfg, hoje()), H = W.historico(d);
  const selos = [d.bf && h('span', { class: 'chip cp-selo-bf' }, 'Black Friday'), H.bateuAlvo && h('span', { class: 'chip paga' }, 'Bateu o preço-alvo')];
  const corpo = [];
  const bt = (rot, fn, cls = '') => h('button', { type: 'button', class: 'bt ' + cls, onclick: fn }, rot);
  if (s.st === 'esperando') corpo.push(barra(s.pct, `Espera de ${d.name}`), h('p', { class: 'mudo peq' }, `${s.faltam === 1 ? 'Falta 1 dia' : `Faltam ${plural(s.faltam, 'dia', 'dias')}`}: decida em ${dia(d.until)}.`),
    h('div', { class: 'linha cp-botoes' }, bt('Anotar preço de hoje', () => anotarPreco(app, d)), bt('Trocar espera', () => trocarEspera(app, d), 'txt'), bt('Não quero mais', () => decide(app, d, 'nao'), 'txt')));
  if (s.st === 'decidir') corpo.push(h('p', { class: 'cp-pergunta' }, s.metaApagada ? 'O cofrinho deste desejo foi apagado. Ainda quer?' : 'A espera acabou. Ainda quer?'),
    h('div', { class: 'linha cp-botoes' }, bt('Não quero mais', () => decide(app, d, 'nao')), bt('Quero, vou juntar', () => decide(app, d, 'juntar'), 'pri'), bt('Quero e já tenho o dinheiro', () => decide(app, d, 'tenho')), bt('Anotar preço', () => anotarPreco(app, d), 'txt')));
  if (s.st === 'juntando') corpo.push(barra(s.pct, `Cofrinho de ${d.name}`), h('p', { class: 'mudo peq' }, `Juntado ${brl(s.tem)} de ${brl(s.meta.target)}. Faltam ${brl(s.falta)}.`),
    h('div', { class: 'linha cp-botoes' }, bt('Ver o cofrinho', () => app.ir('metas')), bt('Comprei', () => decide(app, d, 'comprei'), 'txt'), bt('Desisti', () => decide(app, d, 'nao'), 'txt')));
  if (s.st === 'pronto') corpo.push(h('p', { class: 'nota' }, h('strong', null, 'Dinheiro juntado: '), 'pode comprar à vista.'), h('div', { class: 'linha cp-botoes' }, bt('Comprei', () => decide(app, d, 'comprei'), 'pri'), bt('Ver o cofrinho', () => app.ir('metas'), 'txt')));
  if (s.st === 'desistiu') corpo.push(h('p', { class: 'mudo peq' }, `Você desistiu em ${dia(d.decided)}: ${brl(p)} ficaram com você.`));
  if (s.st === 'comprado') { const g = SG(app).itens.some(i => i.desejo === d.id);
    corpo.push(h('p', { class: 'mudo peq' }, `Comprado em ${dia(d.decided)}.`), !g && h('div', { class: 'linha cp-botoes' }, bt('Guardar a garantia', () => editarGarantia(app, null, { nome: d.name, loja: d.loja, compra: d.decided, valor: p, desejo: d.id }), 'txt'))); }
  return h('li', { class: 'cp-cartao cp-' + s.st, id: 'desejo-' + d.id },
    h('div', { class: 'linha cp-topo' }, h('h3', null, d.name), h('span', { class: 'num empurra cp-preco' }, brl(p))),
    h('p', { class: 'cp-sub' }, [hrs && h('span', { class: 'cp-hrs' }, horasTxt(hrs)), d.loja && h('span', { class: 'mudo' }, d.loja), ...selos].filter(Boolean)),
    corpo, ['esperando', 'decidir'].includes(s.st) && bfBloco(d), precosBloco(d),
    h('div', { class: 'linha cp-mais' }, d.link && h('a', { href: d.link, target: '_blank', rel: 'noopener noreferrer', class: 'bt txt' }, 'Abrir o link ↗'),
      bt('Editar', () => editarDesejo(app, d), 'txt'), bt('Excluir', () => excluirDesejo(app, d), 'txt perigo')));
}
function abaDesejos(app) {
  const S = SD(app), hj = hoje(), R = renda(app), hrs = R && W.horasDeTrabalho(100, R, S.cfg, hj);
  const todos = W.lista(app.state, { filtro: 'ativos', hoje: hj }), decidir = todos.filter(x => ['decidir', 'pronto'].includes(x.s.st)).length, esperando = todos.filter(x => x.s.st === 'esperando').length;
  const ficou = W.ficouComVoce(S.list, ano()), bf = W.proximaBlackFriday(hj), anoBF = bf.slice(0, 4);
  const filtros = [['ativos', 'Na fila'], ['bf', `Black Friday ${anoBF}`], ['decididos', 'Decididos']];
  const L = W.lista(app.state, { filtro, hoje: hj });
  const vazio = { ativos: 'Nada na fila. Quando bater vontade de comprar algo, anote aqui e dê um tempo antes de decidir.', bf: `Nenhum desejo marcado para a Black Friday ${anoBF}. Ao anotar um desejo, marque "Esperar a Black Friday".`, decididos: 'Nenhum desejo decidido ainda.' }[filtro];
  const VISTOS = 5, cartoes = L.map(x => cartaoDesejo(app, x, R));
  const rendaTxt = h('p', { class: 'mudo peq cp-renda' }, R ? `Sua hora de trabalho vale cerca de ${brl(hrs.valorHora)} (conta feita com ${W.ORIGEM_RENDA[R.origem]} e ${dec(hrs.horasMes, 0)} horas de trabalho no mês).` : 'Informe a sua renda para ver o preço de cada desejo em horas de trabalho.', ' ',
    h('button', { type: 'button', class: 'bt txt', onclick: () => ajustes(app) }, 'Horas e renda'));
  const como = h('details', { class: 'folha' }, h('summary', null, 'Como funciona'), h('div', { class: 'pilha j' },
      h('p', null, 'Horas de trabalho: o preço dividido pelo valor da sua hora (renda líquida do mês ÷ horas trabalhadas no mês, contando o deslocamento). São horas reais, sem o descanso remunerado.'),
      h('p', null, 'Espera sugerida: até 8 horas de trabalho, 24 horas; até uma semana de trabalho, 7 dias; acima disso, 30 dias. Você pode trocar. A ideia vem da regra 30/30 e de apps que dão um tempo antes da compra.'),
      h('p', null, 'Quando a espera acaba: "Não quero mais" conta o preço no dinheiro que ficou com você; "Quero, vou juntar" cria um cofrinho em Reserva e caixinhas; "Quero e já tenho o dinheiro" marca como comprado. Dá para desfazer logo depois.'),
      h('p', null, 'Preços: só os que você anota. A Gaveta não busca preço em loja nenhuma e não recomenda loja nem produto.'),
      h('p', { class: 'mudo peq' }, `Black Friday: ${W.REGRAS.blackFriday.regra}. Regras conferidas em ${dia(W.REGRAS.espera.data)}.`)));
  // Fila vazia (nenhum desejo anotado): o convite para começar, sem resumo.
  const topo = !S.list.length ? folha(null, h('p', { class: 'frase' }, 'Quer comprar algo? Anote e dê um tempo.'), rendaTxt)
    : resumoTela({ rotulo: 'Na fila de desejos', valor: String(todos.length), tom: decidir ? 'acc' : null,
      frase: `${decidir ? `${plural(decidir, 'desejo espera', 'desejos esperam')} a sua decisão.` : esperando ? `${plural(esperando, 'desejo', 'desejos')} na espera.` : 'Nada esperando decisão.'} Ficou com você em ${ano()}: ${brl(ficou)}.` });
  return [
    topo,
    h('div', { class: 'linha chips cp-filtros', role: 'group', 'aria-label': 'Filtrar a fila' }, filtros.map(([k, n]) => h('button', { type: 'button', class: 'chip-filtro', 'aria-pressed': String(k === filtro), onclick: () => { filtro = k; app.tela(); } }, n))),
    filtro === 'bf' && h('p', { class: 'nota' }, `Black Friday ${anoBF}: ${dia(bf)}. `, W.REGRAS.blackFriday.dica),
    L.length ? h('ul', { class: 'cp-lista' }, cartoes.slice(0, VISTOS)) : h('p', { class: 'vazio' }, vazio),
    S.list.length ? verDetalhes('compras-desejos', L.length > VISTOS ? `Ver os outros ${L.length - VISTOS} desejos e mais detalhes` : 'Ver detalhes',
      L.length > VISTOS && h('ul', { class: 'cp-lista' }, cartoes.slice(VISTOS)),
      folha(null, h('dl', { class: 'trio' }, [['Na espera', String(esperando)], ['Para decidir', String(decidir)], [`Ficou com você em ${ano()}`, brl(ficou)]].map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b)))), rendaTxt),
      como) : como];
}

/* ---------- Garantias: incluir e editar ---------- */
function editarGarantia(app, it, pre = {}) {
  const S = SG(app), b = it || { nome: '', loja: '', nota: '', canal: 'loja', duravel: true, compra: hoje(), entrega: '', valor: 0, fabMeses: 12, estMeses: 0, estTipo: 'estendida', estContrato: '', ...pre };
  const radio = (v, t) => h('label', null, h('input', { type: 'radio', name: 'c', value: v, checked: b.canal === v }), h('span', null, t));
  const fabOutro = !G.MESES_FAB.includes(b.fabMeses);
  return janela(it ? `Editar ${it.nome}` : 'Guardar garantia', h('div', { class: 'pilha' },
    h('p', { class: 'nota cp-nota-fiscal' }, h('strong', null, 'Guarde a nota fiscal '), 'no seu e-mail ou numa pasta do celular. A Gaveta não guarda fotos: aqui ficam as datas e os prazos.'),
    campo('O que você comprou', h('input', { name: 'n', required: true, maxlength: 60, autocomplete: 'off', value: b.nome, autofocus: !it, placeholder: 'Ex.: Geladeira, celular, sofá' })),
    h('div', { class: 'grade' }, campo('Loja', h('input', { name: 'l', maxlength: 40, autocomplete: 'off', value: b.loja })), campo('Valor', dinheiro('v', b.valor))),
    h('div', { class: 'grade' }, campo('Data da compra', h('input', { type: 'date', name: 'dc', required: true, max: hoje(), value: b.compra })),
      campo('Data em que recebeu (opcional)', h('input', { type: 'date', name: 'de', value: b.entrega && b.entrega !== b.compra ? b.entrega : '' }), 'Os prazos contam da entrega. Em branco, vale a data da compra.')),
    h('fieldset', { class: 'cp-canal' }, h('legend', null, 'Onde comprou?'), h('div', { class: 'opcoes' }, radio('loja', 'Na loja'), radio('distancia', 'Pela internet, telefone ou catálogo'))),
    h('div', { class: 'grade' }, campo('Garantia do fabricante', h('select', { name: 'f', value: fabOutro ? 'outro' : String(b.fabMeses) }, h('option', { value: '0' }, 'Não sei / não tem'), [3, 6, 12, 24].map(m => h('option', { value: String(m) }, `${m} meses`)), h('option', { value: 'outro' }, 'Outro prazo')), 'Está no termo de garantia ou no manual.'),
      campo('Outro prazo (meses)', h('input', { name: 'fo', type: 'number', min: 1, max: G.MAX_MESES, inputmode: 'numeric', value: fabOutro ? b.fabMeses : '' }))),
    h('label', { class: 'cp-check' }, h('input', { type: 'checkbox', name: 'du', checked: b.duravel }), h('span', null, 'É um produto durável', h('small', { class: 'mudo peq cp-dica' }, 'Eletrodoméstico, celular, móvel, roupa, ferramenta: 90 dias de garantia legal. Comida, cosmético e outros que acabam com o uso: 30 dias.'))),
    campo('Número da nota fiscal (opcional)', h('input', { name: 'nf', maxlength: 40, autocomplete: 'off', value: b.nota }), 'Entra no texto pronto para pedir a troca.'),
    h('details', { open: b.estMeses ? true : null }, h('summary', null, 'Comprou garantia estendida?'), h('div', { class: 'pilha j' },
      h('p', { class: 'mudo peq' }, 'Garantia estendida é um seguro. Pela Susep, dá para desistir em 7 dias corridos da proposta ou do bilhete.'),
      h('div', { class: 'grade' }, campo('Meses de cobertura', h('input', { name: 'em', type: 'number', min: 0, max: G.MAX_MESES, inputmode: 'numeric', value: b.estMeses || '' })),
        campo('Tipo', h('select', { name: 'et', value: b.estTipo }, h('option', { value: 'estendida' }, 'Estendida (começa depois da do fabricante)'), h('option', { value: 'complementar' }, 'Complementação (começa junto)'))),
        campo('Data do bilhete ou da proposta', h('input', { type: 'date', name: 'ec', max: hoje(), value: b.estContrato })))))),
  { ok: it ? 'Salvar' : 'Guardar', onOk: f => {
    const fv = f.get('f'), fab = fv === 'outro' ? +f.get('fo') : +fv;
    if (fv === 'outro' && !(Number.isInteger(fab) && fab >= 1 && fab <= G.MAX_MESES)) throw new Error(`Outro prazo: de 1 a ${G.MAX_MESES} meses.`);
    const em = String(f.get('em') || '').trim() ? +f.get('em') : 0; if (!(Number.isInteger(em) && em >= 0 && em <= G.MAX_MESES)) throw new Error(`Garantia estendida: de 0 a ${G.MAX_MESES} meses.`);
    const dc = f.get('dc'), de = f.get('de') || ''; if (dc > hoje()) throw new Error('A data da compra não pode ser no futuro.'); if (de && de < dc) throw new Error('A entrega não pode ser antes da compra.');
    const dados = { nome: String(f.get('n') || ''), loja: String(f.get('l') || ''), valor: lerValor(f.get('v'), 'Valor'), compra: dc, entrega: de || dc, canal: f.get('c') === 'distancia' ? 'distancia' : 'loja',
      fabMeses: fab, duravel: f.get('du') === 'on', nota: String(f.get('nf') || ''), estMeses: em, estTipo: f.get('et'), estContrato: f.get('ec') || '' };
    if (it) { Object.assign(it, G.novoItem({ ...it, ...dados }), { id: it.id }); app.salvar(); return toast('Garantia atualizada.'); }
    if (S.itens.length >= G.MAX_ITENS) throw new Error(`O limite é de ${G.MAX_ITENS} compras. Exclua algumas arquivadas.`);
    const n = G.novoItem({ ...dados, desejo: pre.desejo || '', compraMercado: pre.compraMercado || '' }); S.itens.unshift(n); app.salvar(); vibra();
    const t = G.linhaDoTempo(n, hoje());
    toast(`Garantia guardada: coberto até ${dia(t.fim)}.`, false, desfazer(() => { const i = S.itens.indexOf(n); if (i >= 0) S.itens.splice(i, 1); app.salvar(); }));
    if (app.params?.aba !== 'garantias') app.ir('compras', { aba: 'garantias' });
  } });
}

/* ---------- Deu defeito e conserto ---------- */
function deuDefeito(app, it) {
  return janela(`Deu defeito: ${it.nome}`, h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, 'Anote quando o defeito apareceu e, se já levou, quando entregou na assistência e o protocolo. A Gaveta conta os 30 dias do conserto.'),
    h('div', { class: 'grade' }, campo('Quando o defeito apareceu', h('input', { type: 'date', name: 'df', required: true, min: it.compra, max: hoje(), value: hoje() })),
      campo('Entregou para conserto em (opcional)', h('input', { type: 'date', name: 'en', min: it.compra, max: hoje() }))),
    campo('Protocolo (opcional)', h('input', { name: 'pr', maxlength: 40, autocomplete: 'off' }), 'Peça sempre um número de protocolo ou a ordem de serviço. Pelo CDC, em geral a reclamação comprovada faz o prazo da garantia parar até a resposta.')),
  { ok: 'Anotar', onOk: f => {
    const df = f.get('df'), en = f.get('en') || ''; if (en && en < df) throw new Error('A entrega para conserto não pode ser antes do defeito.');
    const o = G.normalizaGarantias({ garantias: { itens: [{ ...it, ocorrencias: [{ defeito: df, entregue: en, protocolo: String(f.get('pr') || '') }] }] } }).itens[0].ocorrencias[0];
    if (!o) throw new Error('Confira as datas.');
    it.ocorrencias.push(o); if (it.ocorrencias.length > G.MAX_OCORRENCIAS) it.ocorrencias.shift(); app.salvar(); vibra();
    toast(en ? `Conserto anotado: o prazo de 30 dias vai até ${dia(G.conserto(o, hoje()).limite)}.` : 'Defeito anotado.', false, desfazer(() => { const i = it.ocorrencias.indexOf(o); if (i >= 0) it.ocorrencias.splice(i, 1); app.salvar(); }));
  } });
}
function atualizarConserto(app, it, o) {
  return janela(`Conserto: ${it.nome}`, h('div', { class: 'pilha' },
    h('div', { class: 'grade' }, campo('Entregou para conserto em', h('input', { type: 'date', name: 'en', min: it.compra, max: hoje(), value: o.entregue })),
      campo('Protocolo', h('input', { name: 'pr', maxlength: 40, autocomplete: 'off', value: o.protocolo }))),
    h('div', { class: 'grade' }, campo('Voltou em (opcional)', h('input', { type: 'date', name: 'dv', max: hoje(), value: o.devolvido })),
      campo('Resposta negativa em (opcional)', h('input', { type: 'date', name: 'rn', max: hoje(), value: o.resposta }), 'Se a loja ou o fabricante disse por escrito que não vai resolver.')),
    h('label', { class: 'cp-check' }, h('input', { type: 'checkbox', name: 'ok', checked: o.resolvido }), h('span', null, 'O defeito foi resolvido'))),
  { ok: 'Salvar', onOk: f => {
    const n = G.normalizaGarantias({ garantias: { itens: [{ ...it, ocorrencias: [{ ...o, entregue: f.get('en') || '', protocolo: String(f.get('pr') || ''), devolvido: f.get('dv') || '', resposta: f.get('rn') || '', resolvido: f.get('ok') === 'on' }] }] } }).itens[0].ocorrencias[0];
    if (!n) throw new Error('Confira as datas.'); if ((f.get('dv') && !n.devolvido) || (f.get('rn') && !n.resposta)) throw new Error('A volta e a resposta não podem ser antes da entrega.');
    Object.assign(o, n, { id: o.id }); app.salvar(); toast('Conserto atualizado.');
  } });
}

/* ---------- Texto pronto ---------- */
function copiar(texto, el) {
  const ok = () => toast('Texto copiado. Cole no chat, no e-mail ou no consumidor.gov.br.');
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(texto).then(ok, () => { el.select(); document.execCommand?.('copy'); ok(); });
  el.select(); document.execCommand?.('copy'); ok();
}
function textoPronto(app, it) {
  const hj = hoje(), t = G.linhaDoTempo(it, hj), o = G.aberta(it) || it.ocorrencias.at(-1), c = o && G.conserto(o, hj);
  const tipos = [t.arrependimento && hj <= t.arrependimento.ate && ['arrependimento', 'Desistir da compra (arrependimento)'], t.coberto && ['defeito', 'Pedir o conserto na garantia'], c?.passou && ['conserto', 'Passou dos 30 dias do conserto']].filter(Boolean);
  if (!tipos.length) tipos.push(['defeito', 'Pedir o conserto na garantia']);
  let tipo = c?.passou ? 'conserto' : tipos[0][0], pedido = 'troca';
  const area = h('textarea', { name: 'tx', rows: 9, readonly: true, class: 'cp-texto', 'aria-label': 'Texto pronto' });
  const pedidoSel = h('select', { name: 'pd', onchange: e => { pedido = e.target.value; mostra(); } }, Object.entries(G.PEDIDOS).map(([k, v]) => h('option', { value: k }, v[0].toUpperCase() + v.slice(1))));
  const pedidoCampo = campo('O que pedir', pedidoSel);
  const mostra = () => { area.value = G.textoPronto(it, tipo, { hoje: hj, pedido }); pedidoCampo.hidden = tipo !== 'conserto'; };
  const sel = h('select', { name: 'tp', onchange: e => { tipo = e.target.value; mostra(); } }, tipos.map(([k, n]) => h('option', { value: k, selected: k === tipo }, n)));
  mostra();
  return janela('Texto pronto', h('div', { class: 'pilha' },
    campo('Para quê', sel), pedidoCampo, area,
    navigator.share && h('button', { type: 'button', class: 'bt', onclick: () => navigator.share({ text: area.value }).catch(() => {}) }, 'Compartilhar'),
    h('p', { class: 'mudo peq' }, 'Mande primeiro para a loja ou o fabricante, pelo canal da compra, e guarde o protocolo. Sem solução, reclame no consumidor.gov.br (precisa de conta gov.br prata ou ouro; anexe a nota fiscal e os comprovantes) ou no Procon da sua cidade.'),
    h('div', { class: 'linha cp-links' }, linkOficial(G.LINKS.consumidor), linkOficial(G.LINKS.comoReclamar)),
    h('p', { class: 'mudo peq' }, 'O texto só leva o produto, a loja, as datas, a nota e o protocolo. Não ponha CPF nem endereço se não pedirem. Isto não é parecer jurídico.')),
  { ok: 'Copiar texto', cancelar: 'Fechar', onOk: () => copiar(area.value, area) });
}

/* ---------- Garantias: cartão ---------- */
const FASE_CLS = { arrependimento: 'hoje', fabricante: 'paga', legal: 'paga', estendida: 'paga', vencida: '' };
function linhaTempo(t, hj) {
  const avisaFds = m => m.chave === 'arrependimento' || m.ate === t.fim; // o fim do fabricante não é prazo para agir: a legal vem depois
  return h('ol', { class: 'cp-tempo' }, t.marcos.map(m => { const passou = hj > m.ate, falta = W.dias(hj, m.ate);
    return h('li', { class: passou ? 'passou' : hj >= m.de ? 'agora' : '' },
      h('span', { class: 'cp-marco' }, h('strong', null, m.titulo), ' ', dia(m.ate)),
      h('small', { class: 'mudo peq' }, [passou ? 'acabou' : falta === 0 ? 'acaba hoje' : falta === 1 ? 'falta 1 dia' : `faltam ${plural(falta, 'dia', 'dias')}`,
        m.chave === 'legal' && `${m.dias} dias${m.depoisDoFabricante ? ', contados depois da do fabricante' : ''}`, m.chave === 'legal' && m.parado && `parada desde ${dia(m.parado)} pela reclamação com protocolo`,
        m.chave === 'legal' && m.pausaDias > 0 && !m.parado && `${plural(m.pausaDias, 'dia', 'dias')} a mais pela reclamação`,
        m.chave === 'estendida' && m.desistirAte && hj <= m.desistirAte && `dá para desistir do seguro até ${dia(m.desistirAte)}`].filter(Boolean).join(' · ')),
      !passou && m.fds && avisaFds(m) && h('small', { class: 'cp-fds' }, `Cai num ${m.fds.motivo}: para não arriscar, resolva até ${dia(m.fds.seguro)}.`)); }));
}
function cartaoGarantia(app, x) {
  const { i: it, t, ab } = x, hj = hoje(), c = ab && G.conserto(ab, hj), S = SG(app);
  const bt = (rot, fn, cls = '') => h('button', { type: 'button', class: 'bt ' + cls, onclick: fn }, rot);
  return h('li', { class: 'cp-cartao cp-garantia' + (t.coberto ? '' : ' cp-vencida'), id: 'garantia-' + it.id },
    h('div', { class: 'linha cp-topo' }, h('h3', null, it.nome), h('span', { class: 'chip ' + (FASE_CLS[t.fase] || '') }, G.FASES[t.fase])),
    h('p', { class: 'mudo peq' }, [it.loja, `comprado em ${dia(it.compra)}`, it.valor && brl(it.valor), G.CANAIS[it.canal].toLowerCase()].filter(Boolean).join(' · ')),
    linhaTempo(t, hj),
    ab && h('div', { class: 'nota' + (c?.passou ? ' aviso' : '') }, ab.entregue
      ? [h('strong', null, c.aberto ? c.dias ? `Na assistência há ${plural(c.dias, 'dia', 'dias')}. ` : 'Entregue na assistência hoje. ' : ''), c.passou ? 'Passou dos 30 dias. Pelo CDC, em geral dá para pedir a troca, a devolução do valor corrigido ou o abatimento. Use o texto pronto.' : `O prazo de 30 dias do conserto vai até ${dia(c.limite)}.`, ab.protocolo ? ` Protocolo ${ab.protocolo}.` : ' Peça o número de protocolo.']
      : [h('strong', null, `Defeito anotado em ${dia(ab.defeito)}. `), 'Leve para a assistência ou fale com a loja e anote a data da entrega.']),
    G.diasEmConserto(it, hj) > 30 && h('p', { class: 'mudo peq' }, `No total, ${plural(G.diasEmConserto(it, hj), 'dia', 'dias')} em conserto, somando todas as vezes.`),
    h('div', { class: 'linha cp-botoes' }, ab ? bt(ab.entregue ? 'Atualizar conserto' : 'Entregou para conserto?', () => atualizarConserto(app, it, ab), 'pri') : t.coberto && bt('Deu defeito', () => deuDefeito(app, it)),
      bt('Texto pronto', () => textoPronto(app, it)), bt('Editar', () => editarGarantia(app, it), 'txt'),
      bt(it.arquivado ? 'Desarquivar' : 'Arquivar', () => { it.arquivado = !it.arquivado; app.salvar(); toast(it.arquivado ? 'Arquivada. Fica em Arquivadas, no fim da lista.' : 'Voltou para a lista.', false, desfazer(() => { it.arquivado = !it.arquivado; app.salvar(); })); }, 'txt'),
      bt('Excluir', async () => { if (!await confirmar(`Excluir ${it.nome}`, 'A compra e os prazos saem da Gaveta. A nota fiscal que você guardou fora continua lá.', 'Excluir')) return; const k = S.itens.indexOf(it); if (k < 0) return; S.itens.splice(k, 1); app.salvar(); toast('Excluída.', false, desfazer(() => { S.itens.splice(k, 0, it); app.salvar(); })); }, 'txt perigo')));
}
function abaGarantias(app) {
  const S = SG(app), hj = hoje(), L = G.itens(app.state, { hoje: hj }), arq = G.itens(app.state, { arquivados: true, hoje: hj });
  const cobertos = L.filter(x => x.t.coberto).length, conserto = L.filter(x => x.ab?.entregue).length, acabando = L.filter(x => x.t.coberto && x.t.faltam <= 30).length;
  const VISTOS = 5, cartoes = L.map(x => cartaoGarantia(app, x));
  const notaFiscal = h('p', { class: 'nota cp-nota-fiscal' }, h('strong', null, 'Guarde a nota fiscal no seu e-mail ou numa pasta do celular. '), 'A Gaveta não guarda fotos: aqui ficam as datas, os prazos e o texto pronto para pedir a troca.');
  const como = h('details', { class: 'folha' }, h('summary', null, 'Como os prazos são contados'), h('div', { class: 'pilha j' },
      h('p', null, `Arrependimento: ${G.PRAZOS.arrependimento.nota} Na loja física, troca por gosto é política da loja, não da lei.`),
      h('p', null, 'Garantia legal: 30 dias para produto que acaba com o uso e 90 dias para durável, contados da entrega. Quando há garantia do fabricante, a legal começa depois que ela acaba. Defeito escondido (que só aparece depois) conta de quando aparece.'),
      h('p', null, 'Conserto: a assistência tem até 30 dias. Se não resolver, pelo CDC, em geral a pessoa escolhe entre a troca, a devolução do valor corrigido ou o abatimento. Produto essencial pode permitir escolher na hora.'),
      h('p', null, 'Garantia estendida é seguro: não precisa comprar, e dá para desistir em 7 dias corridos.'),
      h('p', null, G.PRAZOS.meses.regra, ' ', G.PRAZOS.fimDeSemana.regra),
      h('p', { class: 'mudo peq' }, `Fontes: ${[G.PRAZOS.arrependimento, G.PRAZOS.legal, G.PRAZOS.soma, G.PRAZOS.conserto, G.PRAZOS.estendida].map(p => p.fonte).join('; ')}. Conferidas em ${dia(G.PRAZOS.legal.data)}. Isto não é parecer jurídico.`),
      h('div', { class: 'linha cp-links' }, linkOficial(G.LINKS.cdc), linkOficial(G.LINKS.consumidor))));
  const avisar = h('div', { class: 'linha' }, h('label', { class: 'cp-check' }, h('input', { type: 'checkbox', checked: S.prefs.avisar, onchange: e => { S.prefs.avisar = e.target.checked; app.salvar(); } }), h('span', null, 'Avisar no celular antes de os prazos acabarem')));
  const arquivadas = arq.length > 0 && h('details', { class: 'folha' }, h('summary', null, `Arquivadas (${arq.length})`), h('ul', { class: 'cp-lista' }, arq.map(x => cartaoGarantia(app, x))));
  // Nenhuma compra guardada: o convite para começar, sem resumo.
  if (!L.length) return [
    folha(null, h('p', { class: 'frase' }, 'Guarde a garantia das compras grandes.'), notaFiscal,
      h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt pri', onclick: () => editarGarantia(app) }, icone('somar'), 'Guardar garantia'))),
    h('p', { class: 'vazio' }, 'Nenhuma compra guardada. Comece pela última compra grande: geladeira, celular, TV, sofá.'),
    arquivadas, avisar, como];
  return [
    resumoTela({ rotulo: 'Na garantia', valor: plural(cobertos, 'compra', 'compras'), tom: conserto || acabando ? 'acc' : null,
      frase: [acabando && `${plural(acabando, 'acaba', 'acabam')} em até 30 dias.`, conserto && `${plural(conserto, 'está', 'estão')} no conserto.`].filter(Boolean).join(' ') || 'Nenhum prazo acabando nos próximos 30 dias.',
      acoes: [['Guardar garantia', () => editarGarantia(app), 'pri']] }),
    h('ul', { class: 'cp-lista' }, cartoes.slice(0, VISTOS)),
    verDetalhes('compras-garantias', L.length > VISTOS ? `Ver as outras ${L.length - VISTOS} compras e mais detalhes` : 'Ver detalhes',
      L.length > VISTOS && h('ul', { class: 'cp-lista' }, cartoes.slice(VISTOS)),
      folha(null, h('dl', { class: 'trio' }, [['Na garantia', String(cobertos)], ['Acabando em 30 dias', String(acabando)], ['No conserto', String(conserto)]].map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b)))), notaFiscal),
      arquivadas, avisar, como)];
}

/* ---------- Tela ---------- */
let novaAberta = null; // o pedido de "Guardar garantia" vindo de outra tela abre a janela uma vez só
function tela(app, t) {
  const p = app.params || {}, aba = ABAS.some(([k]) => k === p.aba) ? p.aba : 'desejos';
  if (p.nova && p.nova !== novaAberta) { novaAberta = p.nova; const pre = p.nova; setTimeout(() => editarGarantia(app, null, pre), 0); }
  const nav = h('div', { class: 'abas cp-abas', role: 'tablist', 'aria-label': 'Partes desta tela' }, ABAS.map(([k, n]) => h('button', { type: 'button', role: 'tab', id: 'aba-' + k, 'aria-selected': String(k === aba), onclick: () => app.ir('compras', { aba: k }) }, n)));
  const acao = aba === 'desejos' ? h('button', { type: 'button', class: 'bt pri', onclick: () => editarDesejo(app) }, icone('somar'), 'Desejo') : h('button', { type: 'button', class: 'bt pri', onclick: () => editarGarantia(app) }, icone('somar'), 'Garantia');
  return [cab(t, acao), nav, h('div', { class: 'pilha cp', role: 'tabpanel', 'aria-labelledby': 'aba-' + aba }, aba === 'desejos' ? abaDesejos(app) : abaGarantias(app))];
}

export const TELAS = { compras: ['Compras grandes', tela] };
export const FERR = [['compras', 'Compras grandes', 'Fila de desejos com espera e preço em horas de trabalho, e as garantias de cada compra com os prazos e o texto pronto para pedir a troca.']];

/** Visão geral: o desejo que espera decisão há mais tempo e, se houver, um conserto que passou dos 30 dias ou um arrependimento acabando. */
export function avisos(app) {
  const out = [], hj = hoje();
  if (app.state.desejos) { const x = W.maisAntigoParaDecidir(app.state, hj); if (x) out.push([`${x.d.name} terminou a espera. Ainda quer?`, 'Decidir', () => app.ir('compras', { aba: 'desejos' })]); }
  if (app.state.garantias) for (const { i, t, ab } of G.itens(app.state, { hoje: hj })) {
    const c = ab && G.conserto(ab, hj);
    if (c?.aberto && c.passou) { out.push([`${i.nome} está há ${plural(c.dias, 'dia', 'dias')} na assistência. Veja o texto pronto para pedir a troca.`, 'Ver garantia', () => app.ir('compras', { aba: 'garantias' })]); break; }
    if (t.arrependimento && hj <= t.arrependimento.ate && W.dias(hj, t.arrependimento.ate) <= 2) { out.push([`Ainda dá para desistir de ${i.nome} até ${dia(t.arrependimento.ate)}.`, 'Ver garantia', () => app.ir('compras', { aba: 'garantias' })]); break; }
  }
  return out.slice(0, 2);
}
export const blocoVisao = () => null;
