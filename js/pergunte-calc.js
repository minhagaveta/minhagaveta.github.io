// Pergunte à Gaveta: entende perguntas do dia a dia ("quanto gastei com mercado em novembro?") e responde com um número
// calculado pelos módulos que já existem (lançamentos, saldo previsto, metas, nota, proventos, cartões, contas).
// Puro (sem DOM), testável no Node. Sem IA de fora: só regras e expressões, tudo neste aparelho. Nada do que se digita sai daqui.
import { semAcento, raiz } from './ajuda-calc.js';
import { RECEITA, TRANSF, INVEST, dividasAbertas } from './state.js';
import { summary } from './finance.js';
import { preparaConsulta, casaTx } from './busca-calc.js';
import { projecao, proximoSalario, regrasSalario, eventos, saldoBase, reais, quando } from './previsto-calc.js';
import { reserva, statusMeta, hojeLocal } from './metas-calc.js';
import { reserveTarget } from './profile.js';
import { calcula as calculaNota } from './nota-calc.js';
import { totalAno, rendaMensalMedia } from './proventos-calc.js';
import { patrimonio } from './patrimonio-calc.js';
import { normal } from './fechamento-calc.js';
import { somaDias, diaSemana, diasNoMes } from './datas-calc.js';

/** Perguntas de exemplo (a tela mostra 3 quando não entende). */
export const EXEMPLOS = ['Quanto gastei com mercado em novembro?', 'Quanto falta para a reserva?', 'Qual a próxima conta?', 'Quanto sobra até o salário?', 'Quanto gastei no cartão este mês?',
  'Maiores gastos do mês', 'Quanto recebi de dividendos este ano?', 'Minha nota de saúde financeira'];
/** Palavras que, sem nada mais, também levam a um centro de custo (só quando a descrição dos lançamentos não acha nada). */
export const CENTRO_SIN = {
  alimentacao: 'comida restaurante lanche lanches refeicao refeicoes delivery padaria',
  transporte: 'gasolina combustivel uber onibus metro estacionamento pedagio',
  moradia: 'casa aluguel condominio luz agua energia gas',
  saude: 'farmacia remedio remedios medico consulta dentista exame',
  lazer: 'diversao passeio cinema show viagem bar',
  educacao: 'escola faculdade curso cursos livro livros',
  assinaturas: 'streaming netflix spotify assinatura',
  impostos: 'imposto taxa taxas iptu ipva',
};

const MES_N = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MES_T = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const ESPECIAIS = new Set([RECEITA, TRANSF, INVEST]);
/** Texto da pergunta sem acento, sem pontuação, em minúsculas. */
export const textoNormal = q => semAcento(String(q ?? '').slice(0, 200)).replace(/[^a-z0-9]+/g, ' ').trim();
const z = n => String(n).padStart(2, '0');
const fimMes = ym => `${ym}-${z(diasNoMes(+ym.slice(0, 4), +ym.slice(5, 7)))}`;
const somaMes = (ym, k) => { const t = +ym.slice(0, 4) * 12 + +ym.slice(5, 7) - 1 + k; return `${Math.floor(t / 12)}-${z(t % 12 + 1)}`; };
const ddmm = d => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const nomeYm = (ym, hj) => MES_T[+ym.slice(5, 7) - 1] + (ym.slice(0, 4) !== hj.slice(0, 4) ? ` de ${ym.slice(0, 4)}` : '');
const Mai = t => t ? t[0].toUpperCase() + t.slice(1) : t;
const plural = (n, um, varios) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;

/* ---------- Período: "em novembro", "este mês", "mês passado", "hoje", "esta semana", "este ano", "2025", "últimos 30 dias" ---------- */
const P_MES = (ym, hj, rotulo) => ({ tipo: 'mes', ym, de: `${ym}-01`, ate: fimMes(ym), rotulo: rotulo || `em ${nomeYm(ym, hj)}` });
const P_ANO = (a, rotulo) => ({ tipo: 'ano', ano: a, de: `${a}-01-01`, ate: `${a}-12-31`, rotulo: rotulo || `em ${a}` });
const PERIODOS = [
  [/\bhoje\b/, (m, hj) => ({ tipo: 'dia', de: hj, ate: hj, rotulo: 'hoje' })],
  [/\bontem\b/, (m, hj) => { const d = somaDias(hj, -1); return { tipo: 'dia', de: d, ate: d, rotulo: 'ontem' }; }],
  [/\b(?:na |da )?semana passada\b/, (m, hj) => { const ini = somaDias(hj, -((diaSemana(hj) + 6) % 7) - 7); return { tipo: 'semana', de: ini, ate: somaDias(ini, 6), rotulo: 'na semana passada' }; }],
  [/\b(?:n?esta|n?essa|desta|dessa|da|na) semana\b/, (m, hj) => ({ tipo: 'semana', de: somaDias(hj, -((diaSemana(hj) + 6) % 7)), ate: hj, rotulo: 'nesta semana' })],
  [/\b(?:nos )?ultimos (\d{1,3}) dias\b/, (m, hj) => { const n = Math.max(1, Math.min(366, +m[1])); return { tipo: 'faixa', de: somaDias(hj, 1 - n), ate: hj, rotulo: `nos últimos ${n} dias` }; }],
  [/\b(?:no |do |em )?(?:mes passado|ultimo mes|mes anterior)\b/, (m, hj) => P_MES(somaMes(hj.slice(0, 7), -1), hj)],
  [/\b(?:n?este|n?esse|deste|desse|no|do|nesse|neste) mes\b|\bmes atual\b/, (m, hj) => P_MES(hj.slice(0, 7), hj, 'neste mês')],
  [new RegExp(`\\b(?:em |de |no |do |pra |para )?(${MES_N.join('|')})(?: (?:de )?(20\\d\\d))?\\b`), (m, hj) => {
    const mes = MES_N.indexOf(m[1]) + 1; let a = m[2] ? +m[2] : +hj.slice(0, 4);
    if (!m[2] && mes > +hj.slice(5, 7)) a -= 1; // "em novembro" em março: o novembro que passou
    return P_MES(`${a}-${z(mes)}`, hj);
  }],
  [/\b(?:no |do |em )?(?:ano passado|ultimo ano|ano anterior)\b/, (m, hj) => P_ANO(+hj.slice(0, 4) - 1, 'no ano passado')],
  [/\b(?:n?este|n?esse|deste|desse|no|do) ano\b|\bano atual\b/, (m, hj) => P_ANO(+hj.slice(0, 4), 'neste ano')],
  [/\b(?:em |de |no |do )?(20\d\d)\b/, (m, hj) => P_ANO(+m[1])],
];
/** { per (ou null), resto (a pergunta sem as palavras do período) }. */
export function lerPeriodo(n, hj = hojeLocal()) {
  for (const [re, f] of PERIODOS) { const m = n.match(re); if (m) return { per: f(m, hj), resto: (n.slice(0, m.index) + ' ' + n.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim() }; }
  return { per: null, resto: n };
}
const esteMes = hj => P_MES(hj.slice(0, 7), hj, 'neste mês');

/* ---------- Ajudas sobre os dados ---------- */
const txDe = (state, p) => (state.tx || []).filter(t => t.date >= p.de && t.date <= p.ate);
/** O mesmo resumo da Visão geral (receitas, gastos, por centro), só que para qualquer lista de lançamentos. */
const resumo = tx => summary({ tx }, '');
const nomeCentro = (state, id) => (state.centers || []).find(c => c.id === id)?.name || id;
const cartoesDe = state => [...new Set([...(state.accounts || []).filter(a => a.type === 'cartao').map(a => a.name), ...Object.keys(state.cards || {})])];
const toks = s => textoNormal(s).split(' ').filter(w => w.length >= 2);
const casaPalavra = (a, b) => a === b || raiz(a) === raiz(b) || (a.length >= 4 && b.startsWith(a));
/** O centro de custo cujo nome casa com todas as palavras do assunto (ex.: "alimentação", "impostos"). */
function centroDe(state, assunto) {
  const qs = toks(assunto).filter(w => !VAZIAS.has(w)); if (!qs.length) return null;
  return (state.centers || []).find(c => { const ns = [...toks(c.name), ...toks(c.id)]; return qs.every(q => ns.some(n => casaPalavra(q, n))); })?.id || null;
}
function centroPorSinonimo(state, assunto) {
  const qs = toks(assunto); if (qs.length !== 1) return null;
  const ok = new Set((state.centers || []).map(c => c.id));
  return Object.entries(CENTRO_SIN).find(([id, s]) => ok.has(id) && s.split(' ').some(w => casaPalavra(qs[0], w)))?.[0] || null;
}
/** Cartão nomeado na pergunta: alguma palavra (4+ letras) casa com o nome do cartão. */
function cartaoDe(state, n) {
  const qs = n.split(' ').filter(w => w.length >= 3 && !VAZIAS.has(w) && !/^(cartao|cartoes|fatura|faturas|credito|gastei|gasto|gastos|quanto|qual|esta|veio|vem|vai)$/.test(w));
  return cartoesDe(state).find(c => { const ns = toks(c); return qs.some(q => ns.some(x => casaPalavra(q, x))); }) || null;
}
const LIGA = new Set('a o as os e de da do das dos em no na nos nas um uma com'.split(' '));
const VAZIAS = new Set('a o as os e de da do das dos em no na nos nas num numa um uma com pelo pela pelos pelas pra pro para por eu ja mais total todo toda tudo ate agora meu minha meus minhas ao aos que foi quanto quanta qual quais ai la isso esse essa este esta'.split(' '));
/** O assunto de "quanto gastei com X": as palavras depois do verbo, sem preposições nem artigos. */
export function assuntoDe(resto) {
  const m = resto.match(/\b(?:gastei|gastamos|gastou|gastos?|gastando|paguei|pagamos|despesas?|saiu|sairam|torrei)\b(.*)$/);
  const ws = (m ? m[1] : '').trim().split(' ').filter(Boolean);
  while (ws.length && VAZIAS.has(ws[0])) ws.shift();
  while (ws.length && VAZIAS.has(ws.at(-1))) ws.pop();
  return ws.join(' ');
}

/* ---------- Reconhecimento ---------- */
/** Parece uma pergunta (para decidir se mostra "não entendi" com exemplos ou só a busca normal)? */
export function parecePergunta(q) {
  const n = textoNormal(q);
  return n.split(' ').length >= 2 && (/\?\s*$/.test(String(q)) || /^(quanto|quanta|quantos|quantas|qual|quais|quando|onde|cade|ja|minha|meu|meus|minhas|o que|com o que|me diz|me mostra|mostra|mostre|tenho|devo|estou|to|como esta|como estao)\b/.test(n));
}
/** Qual pergunta é: { tipo, n, per, resto } ou null. Ordem importa: do mais específico para o mais geral. */
export function entender(q, hj = hojeLocal()) {
  const n = textoNormal(q); if (n.length < 4) return null;
  // Uma palavra só ("reserva", "cartão") é busca comum: a lista de telas já responde.
  if (n.split(' ').filter(w => !LIGA.has(w)).length < 2 && !/\?\s*$/.test(String(q))) return null;
  const { per, resto } = lerPeriodo(n, hj), r = { n, per, resto };
  const tem = re => re.test(n);
  const gasto = /\b(gastei|gastamos|gastou|gastos?|gastando|paguei|despesas?|torrei|saiu)\b/;
  if (tem(/\bnota\b/) && tem(/\b(saude|financeira|minha|qual|meu|gaveta)\b/) || tem(/\bsaude financeira\b|\b(meu )?score\b|\bpontuacao\b|\bcomo (eu )?(estou|to|anda|andam|estao) (de |com )?(as |minhas )?financas\b/)) return { ...r, tipo: 'nota' };
  if (tem(/\breserva\b/)) return { ...r, tipo: 'reserva' };
  if (tem(/\b(metas?|cofrinhos?|caixinhas?|objetivos?)\b/) && !tem(gasto)) return { ...r, tipo: 'meta' };
  if (tem(/\b(dividendos?|proventos?|jcp|juros sobre (o )?capital|renda passiva)\b/) || tem(/\brendimentos? (das |dos |de )?(acoes|fiis?|fundos|carteira)\b/)) return { ...r, tipo: 'dividendos' };
  if (tem(/\b(cartao|cartoes|fatura|faturas)\b/)) return { ...r, tipo: tem(gasto) || !tem(/\bfaturas?\b/) ? 'cartao' : 'fatura' };
  if (tem(/\bproxim[ao]s? (conta|contas|boleto|boletos|vencimento|vencimentos|pagamento|pagamentos|despesa|despesas)\b|\bo que vence\b|\b(qual|que|quais) contas? vence|\bcontas? (a|pra|para) (pagar|vencer)\b|\bvence (hoje|amanha|essa semana|esta semana)\b/)) return { ...r, tipo: 'conta' };
  if (tem(/\bsalario\b/) && tem(/\b(quando|que dia|qual dia|qual a data|data|proximo|cai|vem|entra|chega|caiu)\b/) && !tem(/\b(sobra|resta|livre|gastar|falta)\b/)) return { ...r, tipo: 'salario' };
  if (tem(/\b(sobra|sobrar|resta|restam|livre|posso gastar|da pra gastar|da para gastar|consigo gastar|tenho pra gastar|tenho para gastar|por dia)\b/) && !tem(/\b(sobrou|sobraram|gastei|gastamos)\b/)) return { ...r, tipo: 'livre' };
  if (tem(/\b(meu saldo|saldo (de hoje|atual|da conta|das contas|nas contas|em conta)|qual (e )?o saldo|quanto tenho (na|em) conta|quanto (tem|ha) (na|nas) conta)\b/)) return { ...r, tipo: 'saldo' };
  if (tem(/\b(quanto devo|o que devo|minhas dividas|dividas?|devendo)\b/) && !tem(/\bme deve\b/)) return { ...r, tipo: 'dividas' };
  if (tem(/\bpatrimonio\b|\bquanto valho\b|\bquanto (eu )?tenho (ao todo|no total|de dinheiro|ao total)\b|^quanto (eu )?tenho$/)) return { ...r, tipo: 'patrimonio' };
  if (tem(/\bmaior(es)? (gastos?|despesas?|compras?|saidas?)\b|\b(onde|com o que|em que|no que) (eu )?(mais )?gastei\b|\bgastei mais\b|\bmais gastei\b|\btop gastos\b/)) return { ...r, tipo: 'maiores' };
  if (tem(gasto)) return { ...r, tipo: 'gasto', assunto: assuntoDe(resto) };
  if (tem(/\b(recebi|recebemos|entrou|entraram|ganhei|ganhamos|receitas?|entradas?)\b/)) return { ...r, tipo: 'recebi' };
  if (tem(/\b(sobrou|sobraram|economizei|poupei|guardei)\b/)) return { ...r, tipo: 'sobrou' };
  return null;
}

/* ---------- Respostas ---------- */
const abrirTx = (per, extra = {}) => ({ tela: 'lancamentos', rotulo: 'Ver os lançamentos', ...(per?.tipo === 'mes' ? { mes: per.ym, periodo: 'mes' } : { periodo: 'todos' }), ...extra });
const R = (tipo, titulo, valor, texto, abrir, mais = {}) => ({ ok: true, tipo, titulo, valor, texto, abrir, linhas: [], ...mais });

function rGasto(state, e, hj, $) {
  const per = e.per || esteMes(hj), lista = txDe(state, per), a = e.assunto || '';
  const comNormal = (txt, cat) => {
    if (per.tipo !== 'mes') return txt;
    try { const nm = normal(state, per.ym); const v = cat ? nm.byCenter[cat] : nm.spend; return nm.meses >= 2 && v > 0 ? `${txt} Normalmente, ${$(v)} por mês.` : txt; } catch { return txt; }
  };
  if (!a) {
    const sm = resumo(lista), top = Object.entries(sm.byCenter).filter(([, v]) => v > 0).sort((x, y) => y[1] - x[1])[0];
    return R('gasto', `Gastos ${per.rotulo}`, $(sm.spend), comNormal(sm.spend > 0 ? `Quem mais pesou: ${nomeCentro(state, top[0])} (${$(top[1])}).` : 'Nenhum gasto lançado nesse período.'), abrirTx(per));
  }
  let cat = centroDe(state, a);
  if (cat) { const sm = resumo(lista); return R('gasto', `Gastos com ${nomeCentro(state, cat)} ${per.rotulo}`, $(sm.byCenter[cat] || 0), comNormal(`Soma do centro de custo ${nomeCentro(state, cat)}.`, cat), abrirTx(per, { filtro: cat })); }
  const c = preparaConsulta(a), achados = c.vazia ? [] : lista.filter(t => !ESPECIAIS.has(t.cat) && casaTx(c, t));
  if (!achados.length && (cat = centroPorSinonimo(state, a))) { const sm = resumo(lista); return R('gasto', `Gastos com ${nomeCentro(state, cat)} ${per.rotulo}`, $(sm.byCenter[cat] || 0), comNormal(`Nenhum lançamento com "${a}" na descrição; mostrei o centro de custo ${nomeCentro(state, cat)}.`, cat), abrirTx(per, { filtro: cat })); }
  const sm = resumo(achados);
  return R('gasto', `Gastos com "${a}" ${per.rotulo}`, $(sm.spend), achados.length ? `${plural(achados.length, 'lançamento', 'lançamentos')} com "${a}" na descrição ou na conta.` : `Não achei lançamentos com "${a}" ${per.rotulo}.`, abrirTx(per, { params: { busca: a } }));
}

function rMaiores(state, e, hj, $) {
  const per = e.per || esteMes(hj), lista = txDe(state, per), sm = resumo(lista);
  const cs = Object.entries(sm.byCenter).filter(([, v]) => v > 0).sort((x, y) => y[1] - x[1]).slice(0, 3);
  const tx = lista.filter(t => t.amount < 0 && !ESPECIAIS.has(t.cat)).sort((x, y) => x.amount - y.amount).slice(0, 3);
  if (!cs.length) return R('maiores', `Maiores gastos ${per.rotulo}`, $(0), 'Nenhum gasto lançado nesse período.', abrirTx(per));
  return R('maiores', `Maiores gastos ${per.rotulo}`, $(sm.spend), `No total. O que mais pesou: ${cs.map(([id, v]) => `${nomeCentro(state, id)} (${$(v)})`).join(', ')}.`, abrirTx(per),
    { linhas: tx.map(t => [`${t.desc} · ${ddmm(t.date)}`, $(-t.amount)]), rotuloLinhas: 'Maiores lançamentos' });
}

function rRecebi(state, e, hj, $) {
  const per = e.per || esteMes(hj), sm = resumo(txDe(state, per));
  return R('recebi', `Entradas ${per.rotulo}`, $(sm.income), sm.income > 0 ? 'Soma das receitas lançadas (sem transferências entre contas nem resgates).' : 'Nenhuma receita lançada nesse período.', abrirTx(per, { params: { tipo: 'in' } }));
}
function rSobrou(state, e, hj, $) {
  const per = e.per || esteMes(hj), sm = resumo(txDe(state, per));
  return R('sobrou', `Quanto sobrou ${per.rotulo}`, $(sm.surplus), `Entrou ${$(sm.income)} e saiu ${$(sm.spend)} em gastos.${per.ate >= hj ? ' O período ainda não acabou.' : ''}`, per.tipo === 'mes' && per.ym < hj.slice(0, 7) ? { tela: 'fechamento', params: { mes: per.ym, vista: 'mes' }, rotulo: 'Ver o fechamento do mês' } : { tela: 'visao', rotulo: 'Ver o resumo', ...(per.tipo === 'mes' && { mes: per.ym }) });
}

function rCartao(state, e, hj, $) {
  const todos = cartoesDe(state), per = e.per || esteMes(hj);
  if (!todos.length) return R('cartao', 'Cartões', '—', 'Nenhum cartão de crédito por aqui ainda. Importe a fatura ou cadastre o cartão para a Gaveta somar.', { tela: 'cartoes', rotulo: 'Abrir Cartões' });
  const nome = cartaoDe(state, e.resto) || (todos.length === 1 ? todos[0] : null);
  const fatura = c => { try { return eventos(state, hj, 62).itens.find(x => x.tipo === 'fatura' && x.origem === c) || null; } catch { return null; } };
  if (e.tipo === 'fatura' && nome) {
    const f = fatura(nome);
    if (f) return R('fatura', `Fatura ${nome}`, $(-f.valor), `Vence ${quando(f.date, hj)}.${f.estimado ? ' Estimativa pelas parcelas: confira quando a fatura chegar.' : ''}`, { tela: 'cartoes', rotulo: 'Abrir Cartões' });
  }
  const lista = txDe(state, per);
  if (!nome) {
    const ls = todos.map(c => [c, resumo(lista.filter(t => t.account === c)).spend]).sort((a, b) => b[1] - a[1]);
    return R('cartao', `Gastos nos cartões ${per.rotulo}`, $(ls.reduce((s, [, v]) => s + v, 0)), 'Somando todos os cartões. Diga o nome do cartão para ver só um.', { tela: 'cartoes', rotulo: 'Abrir Cartões' }, { linhas: ls.map(([c, v]) => [c, $(v)]) });
  }
  const sm = resumo(lista.filter(t => t.account === nome)), f = fatura(nome);
  return R('cartao', `Gastos no cartão ${nome} ${per.rotulo}`, $(sm.spend), f ? `Próxima fatura: ${$(-f.valor)}, vence ${quando(f.date, hj)}.${f.estimado ? ' (estimativa)' : ''}` : 'Compras lançadas nesse cartão no período.', abrirTx(per, { params: { busca: nome } }));
}

function rConta(state, e, hj, $) {
  let l = [];
  try { l = eventos(state, hj, 60).itens.filter(x => x.valor < 0 && x.tipo !== 'guardar'); } catch { /* sem dados */ }
  if (!l.length) return R('conta', 'Próxima conta', '—', 'Nenhuma conta, fatura ou débito automático nos próximos 60 dias.', { tela: 'contas', rotulo: 'Abrir Contas a vencer' });
  const p = l[0];
  return R('conta', `Próxima conta: ${p.nome}`, $(-p.valor), `${p.atrasado ? 'Está atrasada: venceu antes de hoje.' : `Vence ${quando(p.date, hj)}.`}${p.estimado ? ' Valor estimado pelos meses anteriores.' : ''}`, { tela: p.tela || 'contas', rotulo: 'Ver a conta' },
    { linhas: l.slice(1, 4).map(x => [`${x.nome} · ${ddmm(x.date)}`, $(-x.valor)]), rotuloLinhas: 'Depois' });
}

function rSalario(state, e, hj, $) {
  const d = proximoSalario(state, hj), r = regrasSalario(state, hj)[0];
  if (!d) return R('salario', 'Próximo salário', '—', 'Nenhum salário cadastrado. Cadastre como lançamento automático para a Gaveta saber o dia.', { tela: 'previsto', rotulo: 'Abrir Saldo previsto' });
  return R('salario', 'Próximo salário', ddmm(d), `${Mai(quando(d, hj))}${r ? `: ${$(r.amount)}` : ''}.`, { tela: 'previsto', rotulo: 'Abrir Saldo previsto' });
}

function rLivre(state, e, hj, $) {
  const pr = projecao(state, { hoje: hj }), l = pr.livre, ate = l.salario ? `o salário (${ddmm(l.ate)})` : `o fim do mês (${ddmm(l.ate)})`;
  const abre = { tela: 'previsto', rotulo: 'Abrir Saldo previsto' };
  if (!pr.temSaldo) return R('livre', `Quanto sobra até ${l.salario ? 'o salário' : 'o fim do mês'}`, '—', 'Para calcular, informe o saldo de hoje das suas contas em Saldo previsto.', abre);
  if (l.falta) return R('livre', `Quanto sobra até ${ate}`, `−${$(l.falta)}`, `As contas até lá passam o saldo em ${$(l.falta)}. Estimativa; confira.`, abre);
  return R('livre', `Quanto sobra até ${ate}`, $(l.total), `Dá ${$(l.porDia)} por dia em ${plural(l.dias, 'dia', 'dias')}, já tirando as contas até lá. Estimativa; confira.`, abre);
}

function rSaldo(state, e, hj, $) {
  const b = saldoBase(state, hj), abre = { tela: 'previsto', rotulo: 'Abrir Saldo previsto' };
  if (b.valor === null) return R('saldo', 'Saldo das contas', '—', 'Nenhum saldo conhecido. Importe um extrato com saldo ou digite o saldo de hoje em Saldo previsto.', abre);
  return R('saldo', 'Saldo das contas', $(b.valor), `Soma de ${b.conhecidas.join(', ')}, pelo último saldo conhecido${b.data ? ` (${ddmm(b.data)})` : ''} e o que foi lançado depois.${b.semSaldo.length ? ` Sem saldo: ${b.semSaldo.join(', ')}.` : ''}`, abre);
}

function rReserva(state, e, hj, $) {
  const r = reserva(state, reserveTarget(state.profile?.answers), hj), abre = { tela: 'metas', rotulo: 'Abrir Reserva e metas' };
  if (!r.alvo) return R('reserva', 'Reserva de emergência', '—', 'Para calcular, a Gaveta precisa dos seus gastos essenciais: importe um extrato ou digite quanto gasta por mês com o essencial.', abre);
  if (r.completa) return R('reserva', 'Reserva de emergência', $(r.tem), `Completa: cobre ${r.meses} meses de gastos essenciais (meta de ${$(r.alvo)}).`, abre);
  return R('reserva', 'Quanto falta para a reserva', $(r.falta), `Você tem ${$(r.tem)} de ${$(r.alvo)} (${r.meses} meses de gastos essenciais), ${Math.floor(r.pct)}% do caminho.`, abre);
}

function rMeta(state, e, hj, $) {
  const ms = state.goals?.list || [], abre = { tela: 'metas', rotulo: 'Abrir Reserva e metas' };
  if (!ms.length) return R('meta', 'Metas', '—', 'Nenhuma meta criada ainda. Crie um cofrinho para a Gaveta acompanhar.', abre);
  const qs = e.resto.split(' ').filter(w => w.length >= 3 && !VAZIAS.has(w) && !/^(meta|metas|cofrinho|cofrinhos|caixinha|caixinhas|objetivo|objetivos|falta|faltam|quanto|para|tenho|minha|minhas)$/.test(w));
  const m = qs.length ? ms.find(x => { const ns = toks(x.name); return qs.some(q => ns.some(n => casaPalavra(q, n))); }) : (ms.length === 1 ? ms[0] : null);
  if (m) { const st = statusMeta(m, hj); return R('meta', st.concluida ? `Meta ${m.name}` : `Quanto falta para ${m.name}`, $(st.concluida ? st.tem : st.falta), st.concluida ? `Concluída: ${$(st.tem)} guardados.` : `Guardado ${$(st.tem)} de ${$(m.target)}, ${Math.floor(st.pct)}% do caminho.${m.due ? ` Prazo: ${m.due.split('-').reverse().join('/')}.` : ''}`, abre); }
  const sts = ms.map(x => [x, statusMeta(x, hj)]), falta = sts.reduce((s, [, st]) => s + st.falta, 0);
  return R('meta', 'Quanto falta para as metas', $(falta), `Somando ${plural(ms.length, 'meta', 'metas')}. Diga o nome da meta para ver só uma.`, abre, { linhas: sts.slice(0, 4).map(([x, st]) => [x.name, st.concluida ? 'concluída' : `faltam ${$(st.falta)}`]) });
}

function rNota(state, e, hj) {
  const c = calculaNota(state, hj), abre = { tela: 'nota', rotulo: 'Abrir a nota' };
  if (c.nota == null) return R('nota', 'Nota de saúde financeira', '—', 'Ainda faltam dados para dar a nota: lance alguns meses de gastos e cadastre as contas e a reserva.', abre);
  const nivel = f => f >= 0.8 ? 'bem' : f >= 0.5 ? 'no caminho' : 'pede atenção';
  return R('nota', 'Nota de saúde financeira', `${c.nota} de 100`, `${c.faixa}.${c.melhorar ? ` O que mais ajuda agora: ${c.melhorar.nome.toLowerCase()}.` : ''}`, abre,
    { linhas: c.pilares.filter(p => p.temDados).map(p => [p.nome, nivel(p.f)]) });
}

function rDividendos(state, e, hj, $) {
  const ds = state.dividends || [], abre = { tela: 'proventos', rotulo: 'Abrir Proventos' };
  if (!ds.length) return R('dividendos', 'Dividendos e rendimentos', '—', 'Nenhum provento lançado. Importe a movimentação da B3 para a Gaveta somar.', abre);
  if (/\b(media|por mes|mensal)\b/.test(e.n) && !e.per) { const v = rendaMensalMedia(ds, new Date(hj + 'T12:00:00')); return R('dividendos', 'Renda passiva por mês', $(v), 'Média dos últimos 12 meses completos, sem amortização.', abre); }
  const per = e.per || P_ANO(+hj.slice(0, 4), 'neste ano'), l = ds.filter(d => d.date >= per.de && d.date <= per.ate);
  const v = [...new Set(l.map(d => d.date.slice(0, 4)))].reduce((s, a) => s + totalAno(l, a), 0);
  return R('dividendos', `Dividendos e rendimentos ${per.rotulo}`, $(v), v ? 'Dividendos, JCP e rendimentos, sem amortização. JCP aparece como foi lançado.' : 'Nenhum provento lançado nesse período.', abre);
}

function rDividas(state, e, hj, $) {
  const l = dividasAbertas(state.tools?.debts), abre = { tela: 'ferramentas', params: { ferramenta: 'dividas' }, rotulo: 'Abrir Sair das dívidas' };
  if (!l.length) return R('dividas', 'Dívidas', $(0), 'Nenhuma dívida em aberto cadastrada.', abre);
  return R('dividas', 'Quanto você deve', $(l.reduce((s, d) => s + d.balance, 0)), `Somando ${plural(l.length, 'dívida em aberto cadastrada', 'dívidas em aberto cadastradas')}.`, abre, { linhas: [...l].sort((a, b) => b.balance - a.balance).slice(0, 4).map(d => [d.name, $(d.balance)]) });
}

function rPatrimonio(state, e, hj, $) {
  const p = patrimonio(state);
  return R('patrimonio', 'Patrimônio', $(p.liquido), `Investimentos, contas e bens, menos as dívidas.${p.faltam.length ? ` Sem saldo conhecido: ${p.faltam.join(', ')}.` : ''}`, { tela: 'patrimonio', rotulo: 'Abrir Patrimônio' },
    { linhas: [['Investimentos', $(p.invest)], ['Contas', $(p.caixa)], ['Bens', $(p.bens)], ['Dívidas', p.dividas ? `−${$(p.dividas)}` : $(0)]] });
}

const RESP = { gasto: rGasto, maiores: rMaiores, recebi: rRecebi, sobrou: rSobrou, cartao: rCartao, fatura: rCartao, conta: rConta, salario: rSalario, livre: rLivre, saldo: rSaldo, reserva: rReserva, meta: rMeta, nota: rNota, dividendos: rDividendos, dividas: rDividas, patrimonio: rPatrimonio };
/** Formato de dinheiro. No modo discreto, o valor fica escondido. */
export const formata = discreto => discreto ? () => 'R$ •••' : reais;

/**
 * Responde a pergunta com os dados do app.
 * - entendeu: { ok: true, tipo, titulo, valor (texto), texto, linhas: [[rótulo, valor]], rotuloLinhas?, abrir: { tela, params?, rotulo, mes?, filtro?, periodo? } }
 * - não entendeu mas parece pergunta: { ok: false, exemplos: [3 perguntas] }
 * - senão: null (a busca normal segue sozinha).
 */
export function responder(q, state, { hoje: hj = hojeLocal(), discreto = false } = {}) {
  const e = entender(q, hj), s = state || {};
  if (!e) return parecePergunta(q) ? { ok: false, exemplos: exemplos(hj) } : null;
  try { return { ...RESP[e.tipo](s, e, hj, formata(discreto)), discreto: !!discreto }; }
  catch { return { ok: false, erro: true, exemplos: exemplos(hj) }; }
}
/** Três perguntas de exemplo (o mês do exemplo é o que passou). */
export function exemplos(hj = hojeLocal()) {
  const ant = MES_T[+somaMes(hj.slice(0, 7), -1).slice(5, 7) - 1];
  return [`Quanto gastei com mercado em ${ant}?`, 'Qual a próxima conta?', 'Quanto sobra até o salário?'];
}
