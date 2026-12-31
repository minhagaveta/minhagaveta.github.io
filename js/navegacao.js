// Mapa de navegação: 5 áreas + Conta. Cada área abre numa tela de entrada (hub) com cartões ilustrados, um por tela.
// Os cartões trazem um dado vivo lido do que já está no app (sem rede, protegido: se algo falhar, o cartão só fica sem o dado).
import { h, svg, brl0, dec, plural, mesNome, icone, vibra } from './ui.js';
import * as F from './finance.js'; import * as R from './profile.js'; import * as P from './plano.js'; import * as M from './metas-calc.js';
import * as A from './anuais-calc.js'; import * as V from './viagem-calc.js'; import * as K from './carro-calc.js'; import * as E from './emprestimos-calc.js';
import * as RC from './recorrentes-calc.js'; import * as DC from './duplicados-calc.js'; import * as C from './cotacoes-calc.js'; import * as Cot from './cotacoes.js';
import * as ES from './esquecido-calc.js'; import * as NT from './nota-calc.js'; import * as AG from './antigolpe-calc.js'; import { rendaMensalMedia } from './proventos-calc.js'; import { patrimonio } from './patrimonio-calc.js'; import { taxaAtual } from './taxas.js'; import { VERBETES } from './glossario.js';

/* ---------- Dados vivos: cada um devolve texto, [texto, tom] ou nada ---------- */
const hoje = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const mesCurto = ym => mesNome(ym).split(' ')[0].toLowerCase();
const VIVO = {
  lancamentos: (s, app) => { if (!s.tx.length) return null; const rev = F.summary(s, '').review; if (rev) return [plural(rev, 'lançamento para revisar', 'lançamentos para revisar'), 'acc']; const n = s.tx.filter(x => x.date.startsWith(app.mes)).length; return app.mes && `${plural(n, 'lançamento', 'lançamentos')} em ${mesCurto(app.mes)}`; },
  contas: s => { if (!s.bills.length) return null; const vs = P.vencimentos(s.bills).filter(v => v.estado !== 'paga'), ja = vs.filter(v => v.estado === 'atrasada' || v.estado === 'hoje').length, sem = vs.filter(v => v.dias >= 0 && v.dias <= 7).length;
    return ja ? [ja === 1 ? '1 conta vence hoje ou está atrasada' : `${ja} contas vencem hoje ou estão atrasadas`, 'acc'] : sem ? [sem === 1 ? '1 conta vence esta semana' : `${sem} contas vencem esta semana`, 'acc'] : ['Nada vence nos próximos 7 dias', 'pos']; },
  recorrentes: s => { const n = RC.prontos(s, hoje()).length; return n ? [plural(n, 'lançamento pronto para confirmar', 'lançamentos prontos para confirmar'), 'acc'] : s.recur?.rules?.length ? plural(s.recur.rules.length, 'regra ativa', 'regras ativas') : null; },
  duplicados: s => { if (!s.tx.length || s.tx.length > 6000) return null; const n = DC.paresParecidos(s, { niveis: ['certo', 'provavel'] }).length; return n ? [plural(n, 'par parecido para revisar', 'pares parecidos para revisar'), 'acc'] : ['Nada repetido por aqui', 'pos']; },
  emprestimos: s => { const r = E.resumo(s.emprestimos); return r.receber > 0 ? `Te devem ${brl0(r.receber)}` : r.pagar > 0 ? `Você deve ${brl0(r.pagar)}` : null; },
  centros: s => s.centers.length ? plural(s.centers.length, 'centro de custo', 'centros de custo') : null,
  plano: (s, app) => { const m = P.METODOS[P.metodoAtual(s)]; if (!m) return ['Escolha um jeito de planejar', 'acc']; if (!s.tx.length || !app.mes) return `Método: ${m.nome}`;
    const ls = (P.planoDoMes(s, app.mes).linhas || []).filter(l => !l.sobra && l.alvo > 0), alvo = ls.reduce((a, l) => a + l.alvo, 0), real = ls.reduce((a, l) => a + l.real, 0);
    return alvo > 0 ? [`${brl0(real)} de ${brl0(alvo)} em ${mesCurto(app.mes)}`, real <= alvo ? 'pos' : 'acc'] : `Método: ${m.nome}`; },
  fechamento: s => { const d = new Date(), md = (d.getMonth() + 1) * 100 + d.getDate(); if (md >= 1226 || md <= 131) { const a = md >= 1226 ? d.getFullYear() : d.getFullYear() - 1; return [`Feche ${a} e planeje ${a + 1}`, 'acc']; }
    if (!s.tx.length) return null; d.setDate(1); d.setMonth(d.getMonth() - 1); return `Resumo de ${d.toLocaleDateString('pt-BR', { month: 'long' })}`; },
  nota: s => { const r = NT.notaResumo(s, hoje()); return r ? [`Nota ${r.nota} de 100 (${r.faixa})`, r.nota >= 60 ? 'pos' : 'acc'] : null; },
  antigolpe: s => AG.vivo(s),
  esquecido: (s, app) => ES.linhaViva(s.esquecido, hoje(), s.mercado?.vales),
  metas: s => { const Rs = M.reserva(s, R.reserveTarget(s.profile?.answers)); if (!Rs.essencial) return s.goals?.list?.length ? plural(s.goals.list.length, 'meta', 'metas') : null; const c = Math.round(Rs.cobertos * 10) / 10;
    return [`Reserva cobre ${dec(c)} ${c >= 2 || c === 0 ? 'meses' : 'mês'}`, c >= Rs.meses ? 'pos' : 'acc']; },
  anuais: s => { const l = s.anuais?.list || []; if (!l.length) return null; const r = A.resumo(l, hoje().slice(0, 7), s.anuais.incluiMes); return r.atrasadas ? [plural(r.atrasadas, 'despesa pede atenção', 'despesas pedem atenção'), 'acc'] : r.porMes > 0 ? `Guardar ${brl0(r.porMes)} por mês` : null; },
  viagem: s => { const l = (s.viagem?.lista || []).map(v => ({ v, x: V.situacao(v) })).filter(i => i.v.ida && i.x.fase !== 'depois').sort((a, b) => a.v.ida.localeCompare(b.v.ida)); const i = l[0]; if (!i) return null;
    return i.x.fase === 'durante' ? [`${i.v.nome}: dia ${i.x.dia} da viagem`, 'acc'] : `${i.v.nome} em ${plural(i.x.faltam, 'dia', 'dias')}`; },
  carro: s => { const c = s.carro; if (!c?.veiculos?.length) return null; const n = c.veiculos.flatMap(v => K.lembretes(c, v.id, hoje()).filter(l => l.estado !== 'ok')).length;
    return n ? [plural(n, 'lembrete do carro', 'lembretes do carro'), 'acc'] : plural(c.veiculos.length, 'veículo em dia', 'veículos em dia'); },
  carteira: s => s.assets.length ? `${brl0(R.portfolio(s.assets).total)} na carteira` : null,
  cotacoes: s => { const cot = s.cot || {}, itens = C.acompanhados(s.assets, cot); if (!itens.length) return null; const q = Cot.emMemoria?.();
    const t = q?.size ? C.total(itens.map(i => ({ qtd: C.qtdDe(i, cot), q: q.get(i.ticker) })).filter(l => l.q)) : null;
    if (t) return [`Carteira ${t.pct >= 0 ? '+' : '−'}${dec(Math.abs(t.pct), 1)}% hoje`, t.pct >= 0 ? 'pos' : 'neg'];
    return plural(itens.length, 'ativo acompanhado', 'ativos acompanhados'); },
  proventos: s => { const m = rendaMensalMedia(s.dividends); return m > 0 ? `Média de ${brl0(m)} por mês` : null; },
  compromissos: (s, app) => VIVO.contas?.(s, app) ?? null,
  mesada: s => { const n = s.mesada?.filhos?.length; return n ? `${n} ${n === 1 ? 'criança' : 'crianças'}` : null; },
  rendafixa: () => { const t = taxaAtual('cdi'); return t?.valor ? `CDI em ${dec(t.valor, 2)}% ao ano` : null; },
  perfil: s => { const av = R.evaluate(s.profile?.answers); return av ? `Perfil ${R.PROFILES[av.id].name.toLowerCase()}` : ['9 perguntas, uns 3 minutos', 'acc']; },
  glossario: () => `${VERBETES.length} termos explicados`,
  trava: (s, app) => app.session?.personal?.trava?.ativa ? ['Ligada neste aparelho', 'pos'] : 'Desligada',
  patrimonio: s => { const p = patrimonio(s); return p.liquido ? `${brl0(p.liquido)} de patrimônio` : null; },
};
/** Dado vivo de uma tela, protegido: qualquer falha vira "sem dado". */
export function vivo(app, tela) {
  try { const r = VIVO[tela]?.(app.state, app); if (!r) return null; return Array.isArray(r) ? r : [r, 'neu']; } catch { return null; }
}

/* ---------- As áreas e os cartões ---------- */
// Cartão: { tela, nome, frase, ilu, params }
import { aparece } from './funcoes-calc.js';
const c = (tela, nome, frase, o = {}) => ({ tela, nome, frase, ilu: o.ilu || tela, params: o.params, quando: o.quando,
  abas: o.abas ? o.abas.map(([t, rotulo, params, quando]) => ({ tela: t, rotulo, params: params || undefined, quando })) : null });
export const AREAS = [
  { id: 'inicio', nome: 'Início', sub: 'Resumo e patrimônio', ic: 'casa', hub: 'visao', ilu: 'patrimonio', vivo: 'patrimonio', blocos: [['', [
    c('visao', 'Visão geral', 'O mês num relance, o saldo previsto até o salário e o próximo passo.', { abas: [['visao', 'Resumo'], ['previsto', 'Saldo previsto']] }),
    c('fechamento', 'Fechamento e nota', 'O mês ou o ano em resumo, a nota de saúde financeira e o relatório para guardar.', { abas: [['fechamento', 'Mês e ano'], ['nota', 'Nota de saúde'], ['relatorio', 'Relatório']] }),
    c('patrimonio', 'Patrimônio', 'Tudo o que você tem menos o que deve, mês a mês, e a taxa de poupança.')]]] },
  { id: 'dinheiro', nome: 'Dinheiro', sub: 'Lançamentos e contas', ic: 'bolsa', hub: 'hub-dinheiro', ilu: 'a-dinheiro', vivo: 'lancamentos', frase: 'Tudo o que entra e sai: lançamentos, contas, cartões, o que é fixo todo mês e o que vem do banco.', blocos: [['', [
    c('lancamentos', 'Lançamentos', 'Cada entrada e saída, por centro de custo, e os que parecem repetidos.'),
    c('compromissos', 'Contas e automáticos', 'Contas a vencer, o que entra sozinho todo mês e os cartões, numa lista só.', { ilu: 'contas' }),
    c('trazer', 'Trazer do banco', 'Cole o SMS, o código do boleto ou o Pix, ou envie o extrato: a Gaveta descobre o que é.', { ilu: 'importar' }),
    c('contratos', 'Contratos e assinaturas', 'O que sai fixo todo mês: aluguel, plano de saúde, assinaturas e tarifas do banco, com os reajustes.'),
    c('mercado', 'Mercado e compras', 'Cupom fiscal, lista e vales, a fila de desejos e as garantias.', { abas: [['mercado', 'Mercado'], ['compras', 'Desejos e garantias']] })]]] },
  { id: 'planejar', nome: 'Planejar', sub: 'Plano e metas', ic: 'alvo', hub: 'hub-planejar', ilu: 'a-planejar', vivo: 'metas', frase: 'Decida para onde vai o dinheiro do mês, guarde para o que importa e cuide da casa e das dívidas.', blocos: [['', [
    c('plano', 'Plano do mês', 'Kakebo, 50/30/20 ou o seu jeito, comparado com o que aconteceu.'),
    c('metas', 'Metas e projetos', 'Reserva, caixinhas com data, despesas do ano, desafios e projetos de vida numa lista só.'),
    c('dividas', 'Dívidas e empréstimos', 'O que você deve e o que te devem: sair das dívidas, avaliar acordo e quem me deve.', { ilu: 'dividas' }),
    c('dividir', 'Casa e família', 'Dividir as contas da casa com o acordo de vocês e a mesada dos filhos.', { abas: [['dividir', 'Dividir', null, 'casal'], ['mesada', 'Mesada', null, 'filhos']] }),
    c('viagem', 'Viagem e carro', 'Orçamento da viagem, o diário do carro e todas as ferramentas de cálculo.', { abas: [['viagem', 'Viagens'], ['carro', 'Carro', null, 'carro'], ['ferramentas', 'Ferramentas']] })]]] },
  { id: 'investir', nome: 'Investir', sub: 'Carteira e simuladores', ic: 'sobe', hub: 'hub-investir', ilu: 'cotacoes', vivo: 'carteira', frase: 'Sua carteira, as cotações, o que ela rende e os simuladores, explicados sem economês.', blocos: [['', [
    c('carteira', 'Carteira e cotações', 'O total e a composição, as moedas e ações ao vivo e os proventos.', { abas: [['carteira', 'Carteira', null, 'investe'], ['cotacoes', 'Cotações'], ['proventos', 'Proventos', null, 'investe']] }),
    c('simuladores', 'Simuladores', 'Renda fixa e comparador, imóvel, financiamento e consórcio, e quanto juntar para viver de renda.', { ilu: 'rendafixa' }),
    c('perfil', 'Perfil do investidor', 'Nove perguntas para saber quanto risco combina com você.')]]] },
  { id: 'renda', nome: 'Renda e IR', sub: 'Trabalho, direitos e imposto', ic: 'recibo', hub: 'hub-renda', ilu: 'clt', vivo: 'esquecido', frase: 'O que você ganha, os seus direitos e o imposto, conferidos sem economês.', blocos: [['', [
    c('trabalho', 'Trabalho e renda', 'Salário, férias, rescisão e holerite, se perder o emprego, e o DAS do MEI e o carnê-leão.', { ilu: 'clt', quando: ['clt', 'autonomo'] }),
    c('imposto', 'Imposto de renda', 'Veja se precisa declarar, junte as despesas que abatem e confira o DARF das ações do mês.', { ilu: 'impostos' }),
    c('esquecido', 'INSS e dinheiro esquecido', 'Confira o benefício do INSS e procure dinheiro parado em seu nome.', { abas: [['esquecido', 'Dinheiro esquecido'], ['inss', 'Benefício do INSS', null, 'inss']] })]]] },
  { id: 'conta', nome: 'Ajuda e conta', sub: 'Ajuda, segurança e privacidade', ic: 'escudo', hub: 'hub-conta', ilu: 'conta', frase: 'Aprenda a usar a Gaveta, proteja o acesso, guarde cópias dos seus dados e escolha os avisos.', blocos: [['', [
    c('tutorial', 'Ajuda', 'Uma busca só para trilhas, perguntas, glossário e Como usar, com o tutorial na própria tela.'),
    c('videos', 'Vídeos e aulas', 'Apresentação, tutoriais e videoaulas de finanças, com voz e legendas.', { ilu: 'tutorial' }),
    c('seguranca', 'Segurança', 'Cópias, senha, trava com digital, avisos, kit antigolpe e as funções que aparecem.', { ilu: 'conta' }),
    c('legal', 'Privacidade e termos', 'O resumo da Política de Privacidade, os Termos de Uso e o seu aceite.')]]] }];

/** Endereços antigos que hoje moram numa tela fundida: [tela, parâmetros extras] ou null. */
export function redireciona(id, p = {}) {
  const m = modo => [modo[0], { ...p, ...modo[1] }];
  switch (id) {
    case 'colar': return m(['trazer', { modo: 'colar' }]);
    case 'boleto': return m(['trazer', { modo: 'boleto' }]);
    case 'importar': return m(['trazer', { modo: 'arquivo' }]);
    case 'bancos': return m(['trazer', { modo: 'guia' }]);
    case 'contas': case 'recorrentes': return m(['compromissos', { modo: 'lista' }]);
    case 'cartoes': return m(['compromissos', { modo: 'cartoes' }]);
    case 'centros': return m(['lancamentos', { modo: 'centros' }]);
    case 'duplicados': return m(['lancamentos', { modo: 'repetidos' }]);
    case 'anuais': return m(['metas', { modo: 'anuais' }]);
    case 'desafios': return m(['metas', { modo: 'desafios' }]);
    case 'emprestimos': return m(['dividas', { modo: 'medevem' }]);
    case 'ferramentas': return p.ferramenta === 'dividas' ? m(['dividas', { modo: 'devo', ferramenta: undefined }]) : p.ferramenta === 'semanas' ? m(['metas', { modo: 'semanas', ferramenta: undefined }]) : null;
    case 'cobrancas': return m(['contratos', { modo: p.aba || 'assinaturas' }]);
    case 'rendafixa': return m(['simuladores', { modo: 'rendafixa' }]);
    case 'imovel': return m(['simuladores', { modo: 'imovel' }]);
    case 'independencia': return m(['simuladores', { modo: 'independencia' }]);
    case 'irpf': return m(['imposto', { modo: 'declaracao' }]);
    case 'impostos': return m(['imposto', { modo: 'acoes' }]);
    case 'clt': return m(['trabalho', { modo: 'clt' }]);
    case 'pouso': return m(['trabalho', { modo: 'pouso' }]);
    case 'autonomo': return m(['trabalho', { modo: 'autonomo' }]);
    case 'glossario': return m(['tutorial', { modo: 'glossario' }]);
    case 'ajuda': return m(['tutorial', { modo: 'comousar' }]);
    case 'sobre': return m(['tutorial', { modo: 'sobre' }]);
    case 'conta': return m(['seguranca', { modo: 'protecoes' }]);
    case 'trava': return m(['seguranca', { modo: 'protecoes', foco: 'trava' }]);
    case 'notificacoes': return m(['seguranca', { modo: 'avisos' }]);
    case 'antigolpe': return m(['seguranca', { modo: 'antigolpe', ...(p.modo ? { modo: p.modo } : {}) }]);
    case 'funcoes': return m(['seguranca', { modo: 'funcoes' }]);
    default: return null;
  }
}
let existe = () => true; // o app informa quais telas existem: um cartão de tela que ainda não existe não aparece
export const conhece = f => { existe = f; };
const doBloco = l => l.filter(k => existe(k.tela));
/** As telas de um cartão: as abas, ou a própria tela. */
export const membros = k => k.abas ? k.abas.filter(a => existe(a.tela)) : [{ tela: k.tela, rotulo: k.nome, params: k.params, quando: k.quando }];
/** O cartão aparece se a pessoa marcou alguma das funções dele (ou ainda não escolheu, ou pediu todas). */
const mostra = (app, k) => !k.quando && !k.abas ? true : (k.quando ? aparece(app.state, k.quando) : true) && membros(k).some(a => aparece(app.state, a.quando));
export const cartoes = a => a.blocos.flatMap(([, l]) => doBloco(l));
/** Área de uma tela (ou da própria hub). Telas fora do mapa ficam no Início. */
export const areaDe = id => AREAS.find(a => a.hub === id) || AREAS.find(a => cartoes(a).some(k => k.tela === id)) || AREAS.find(a => cartoes(a).some(k => membros(k).some(m => m.tela === id))) || ((r => r && r[0] !== id ? areaDe(r[0]) : null)(redireciona(id))) || AREAS[0];
/** O cartão com abas que contém a tela (a ferramenta de dívidas só quando aberta nela). */
export function grupoDe(id, params = {}) {
  for (const a of AREAS) for (const k of cartoes(a)) if (k.abas && membros(k).some(m => m.tela === id && (m.tela !== 'ferramentas' || (m.params?.ferramenta || '') === (params.ferramenta || '')))) return k;
  return null;
}
/** Faixa de abas no topo das telas de um mesmo cartão. */
export function abasDoGrupo(app, id) {
  const k = grupoDe(id, app.params || {}); if (!k) return null;
  const ms = membros(k).filter(m => m.tela === id || aparece(app.state, m.quando)); if (ms.length < 2) return null;
  const atual = m => m.tela === id && (m.tela !== 'ferramentas' || (m.params?.ferramenta || '') === (app.params?.ferramenta || ''));
  return h('nav', { class: 'grupo-abas nao-print', 'aria-label': k.nome }, ms.map(m => h('a', { href: '#' + m.tela, class: 'grupo-aba', 'aria-current': atual(m) ? 'page' : null,
    onclick: e => { e.preventDefault(); if (atual(m)) return; vibra(6); app.ir(m.tela, { ...(m.params || {}) }); } }, m.rotulo)));
}

/* ---------- Ilustrações: grade de 64, traço e preenchimentos com as cores do tema (classes em css/app.css) ---------- */
// Formas: ['r', x, y, w, h, rx, classe] ['c', cx, cy, r, classe] ['p', d, classe] ['l', x1, y1, x2, y2, classe]
// Classes: b papel, s tom suave, o dourado, k cor principal; l traço, lo traço dourado, w traço cor do papel, lt traço pontilhado; aS/aO/aK arco grosso.
const ILU = {
  lancamentos: [['r', 16, 8, 32, 46, 5, 'b l'], ['r', 22, 15, 6, 6, 2, 's'], ['l', 32, 18, 42, 18, 'l'], ['r', 22, 25, 6, 6, 2, 's'], ['l', 32, 28, 40, 28, 'l'], ['r', 22, 35, 6, 6, 2, 's'], ['l', 32, 38, 38, 38, 'l'], ['c', 46, 47, 9, 'o'], ['c', 46, 47, 4.5, 'w']],
  contas: [['r', 10, 14, 44, 40, 6, 'b'], ['p', 'M10 20a6 6 0 0 1 6-6h32a6 6 0 0 1 6 6v5H10z', 's'], ['r', 10, 14, 44, 40, 6, 'l'], ['l', 22, 9, 22, 18, 'l'], ['l', 42, 9, 42, 18, 'l'], ['r', 17, 31, 7, 6, 2, 's'], ['r', 28.5, 31, 7, 6, 2, 's'], ['r', 40, 31, 7, 6, 2, 's'], ['r', 17, 42, 7, 6, 2, 's'], ['r', 28.5, 42, 7, 6, 2, 's'], ['r', 39, 41, 9, 8, 2.5, 'o']],
  cartoes: [['r', 8, 14, 40, 26, 5, 's'], ['r', 16, 24, 40, 26, 5, 'b l'], ['l', 16, 32, 56, 32, 'l'], ['r', 22, 38, 9, 6, 2, 'o'], ['l', 39, 43, 49, 43, 'l']],
  recorrentes: [['c', 32, 32, 22, 's'], ['p', 'M47 27a16 16 0 0 0-28-7', 'l'], ['p', 'M18 12v8h8', 'l'], ['p', 'M17 37a16 16 0 0 0 28 7', 'l'], ['p', 'M46 52v-8h-8', 'l'], ['c', 32, 32, 8, 'o'], ['c', 32, 32, 3.5, 'w']],
  importar: [['p', 'M14 34l4-8h28l4 8z', 's l'], ['r', 10, 34, 44, 20, 5, 'b l'], ['l', 26, 44, 38, 44, 'l'], ['l', 32, 6, 32, 25, 'lo'], ['p', 'M25 18l7 7 7-7', 'lo']],
  colar: [['r', 12, 12, 32, 42, 5, 'b l'], ['r', 22, 8, 12, 8, 3, 's l'], ['l', 19, 26, 37, 26, 'l'], ['l', 19, 33, 31, 33, 'l'], ['p', 'M36 38h16a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4h-9l-6 5v-5h-1a4 4 0 0 1-4-4v-8a4 4 0 0 1 4-4z', 'o'], ['c', 41, 46, 1.8, 'b'], ['c', 47, 46, 1.8, 'b']],
  boleto: [['r', 8, 16, 48, 32, 5, 'b l'], ...[[15, 3], [20, 2], [24, 4], [30, 2], [34, 3], [39, 2], [43, 4], [49, 2]].map(([x, w]) => ['r', x, 23, w, 18, 0.8, 'k']), ['l', 4, 32, 60, 32, 'lo']],
  bancos: [['p', 'M8 24L32 10l24 14z', 's l'], ['l', 16, 28, 16, 43, 'l'], ['l', 26, 28, 26, 43, 'l'], ['l', 38, 28, 38, 43, 'l'], ['l', 48, 28, 48, 43, 'l'], ['r', 8, 46, 48, 7, 2, 'b l'], ['c', 32, 19, 3.5, 'o']],
  duplicados: [['r', 10, 8, 28, 36, 4, 's'], ['r', 22, 18, 30, 38, 4, 'b l'], ['l', 28, 28, 44, 28, 'l'], ['l', 28, 35, 38, 35, 'l'], ['c', 47, 48, 9, 'o'], ['p', 'M43 48l3 3 5-6', 'w']],
  emprestimos: [['c', 16, 21, 6, 's l'], ['p', 'M6 42a10 10 0 0 1 20 0', 's l'], ['c', 48, 21, 6, 's l'], ['p', 'M38 42a10 10 0 0 1 20 0', 's l'], ['c', 32, 30, 6, 'o'], ['l', 20, 52, 44, 52, 'l'], ['p', 'M40 48l4 4-4 4', 'l']],
  centros: [['c', 32, 32, 21, 's'], ['p', 'M32 32V11a21 21 0 0 1 20 14.5z', 'o'], ['p', 'M32 11v12M52 25.5l-11 3.5M18 48l8-9', 'w'], ['c', 32, 32, 9, 'b'], ['c', 32, 32, 21, 'l'], ['c', 32, 32, 9, 'l']],
  plano: [['r', 10, 12, 44, 40, 6, 'b l'], ['r', 17, 21, 30, 6, 3, 'k'], ['r', 17, 31, 19, 6, 3, 'o'], ['r', 17, 41, 12, 6, 3, 's'], ['l', 41, 44, 47, 44, 'l']],
  fechamento: [['r', 12, 14, 40, 40, 6, 'b'], ['p', 'M12 20a6 6 0 0 1 6-6h28a6 6 0 0 1 6 6v4H12z', 's'], ['r', 12, 14, 40, 40, 6, 'l'], ['l', 23, 9, 23, 18, 'l'], ['l', 41, 9, 41, 18, 'l'], ['c', 32, 38, 10, 'o'], ['p', 'M27.5 38l3.5 3.5 6-7', 'w']],
  metas: [['r', 18, 9, 28, 8, 3, 's l'], ['p', 'M20 17h24v4c4 2 6 6 6 11v16a6 6 0 0 1-6 6H20a6 6 0 0 1-6-6V32c0-5 2-9 6-11z', 'b'], ['p', 'M14 38h36v10a6 6 0 0 1-6 6H20a6 6 0 0 1-6-6z', 's'], ['c', 37, 31, 5, 'o'], ['c', 26, 45, 4, 'o'], ['p', 'M20 17h24v4c4 2 6 6 6 11v16a6 6 0 0 1-6 6H20a6 6 0 0 1-6-6V32c0-5 2-9 6-11z', 'l']],
  anuais: [['r', 8, 12, 48, 40, 6, 'b l'], ...[14, 24, 34, 44].flatMap((x, i) => [19, 29, 39].map((y, j) => ['r', x, y, 7, 7, 2, (i === 1 && j === 0) || (i === 3 && j === 1) || (i === 0 && j === 2) ? 'o' : 's']))],
  semanas: [...[10, 19, 28, 37, 46].map((x, i) => ['r', x, 44 - i * 7, 7, 9 + i * 7, 2, i === 4 ? 'o' : i === 3 ? 'k' : 's']), ['l', 7, 54, 57, 54, 'l']],
  viagem: [['p', 'M25 20v-6a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v6', 'l'], ['r', 12, 20, 40, 30, 6, 'b'], ['r', 12, 31, 40, 6, 0, 's'], ['r', 12, 20, 40, 30, 6, 'l'], ['l', 22, 20, 22, 50, 'l'], ['l', 42, 20, 42, 50, 'l'], ['r', 28, 30, 8, 8, 2, 'o'], ['c', 20, 54, 2.5, 'k'], ['c', 44, 54, 2.5, 'k']],
  previsto: [['l', 8, 54, 56, 54, 'l'], ['p', 'M8 22l10 6 9-10 9 18 10-8 10 4', 'l'], ['c', 36, 36, 4.5, 'o'], ['p', 'M8 22l10 6 9-10 9 18 10-8 10 4V54H8z', 's']],
  nota: [['p', 'M10 44a22 22 0 0 1 44 0', 'aS'], ['p', 'M10 44a22 22 0 0 1 34-18.5', 'aO'], ['l', 32, 44, 42, 30, 'l'], ['c', 32, 44, 4, 'k'], ['l', 8, 52, 56, 52, 'l']],
  cobrancas: [['r', 10, 8, 30, 44, 4, 'b l'], ['l', 16, 18, 34, 18, 'l'], ['l', 16, 26, 30, 26, 'l'], ['l', 16, 34, 26, 34, 'l'], ['c', 42, 40, 10, 's l'], ['l', 49, 47, 56, 54, 'l'], ['c', 42, 40, 4, 'o']],
  compras: [['p', 'M14 22h36l-3 30H17z', 'b l'], ['p', 'M24 22v-4a8 8 0 0 1 16 0v4', 'l'], ['p', 'M44 30l10 4v6c0 6-4 9-10 11-6-2-10-5-10-11v-6z', 'o'], ['p', 'M40 40l3 3 5-6', 'w']],
  antigolpe: [['p', 'M32 8l20 7v14c0 13-9 21-20 25-11-4-20-12-20-25V15z', 'b l'], ['c', 32, 30, 9, 's'], ['p', 'M28 30l3 3 6-7', 'lo']],
  contratos: [['p', 'M10 30L32 12l22 18z', 's'], ['p', 'M15 27v25h34V27', 'b l'], ['p', 'M10 30L32 12l22 18', 'l'], ['c', 32, 40, 9, 'o'], ['p', 'M27 38a5.5 5.5 0 0 1 9.5-2.5', 'w'], ['p', 'M37 42a5.5 5.5 0 0 1-9.5 2.5', 'w']],
  mesada: [['r', 8, 26, 14, 26, 4, 's l'], ['r', 25, 20, 14, 32, 4, 'b l'], ['r', 42, 30, 14, 22, 4, 's l'], ['c', 32, 12, 6, 'o'], ['l', 29, 12, 35, 12, 'w'], ['l', 4, 56, 60, 56, 'l']],
  autonomo: [['r', 10, 22, 44, 30, 5, 'b l'], ['p', 'M24 22v-5a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v5', 'l'], ['c', 32, 37, 7, 'o'], ['l', 10, 30, 54, 30, 'l']],
  pouso: [['p', 'M12 28a20 20 0 0 1 40 0z', 's l'], ['l', 14, 28, 30, 46, 'l'], ['l', 50, 28, 34, 46, 'l'], ['l', 32, 28, 32, 46, 'l'], ['r', 26, 46, 12, 9, 2, 'o'], ['l', 6, 58, 58, 58, 'l']],
  inss: [['r', 12, 8, 32, 46, 5, 'b l'], ['c', 20, 20, 3, 'k'], ['l', 26, 20, 38, 20, 'l'], ['c', 20, 31, 3, 'o'], ['l', 26, 31, 38, 31, 'l'], ['c', 20, 42, 3, 's'], ['l', 26, 42, 36, 42, 'l'], ['c', 46, 46, 8, 's l'], ['l', 52, 52, 58, 58, 'l']],
  esquecido: [['c', 26, 30, 15, 'o'], ['c', 26, 30, 8, 'w'], ['c', 26, 30, 19, 'l'], ['l', 40, 44, 54, 58, 'l'], ['c', 48, 14, 4, 's']],
  mercado: [['p', 'M6 14h8l6 26h28l6-18H17', 'b l'], ['r', 22, 26, 26, 8, 2, 's'], ['c', 24, 48, 4, 'k'], ['c', 44, 48, 4, 'k'], ['c', 40, 15, 4, 'o']],
  carro: [['p', 'M8 44v-7l6-11h26l10 11h4a2 2 0 0 1 2 2v5z', 'b l'], ['p', 'M17 29h10v8H13z', 's'], ['p', 'M31 29h8l7 8H31z', 's'], ['r', 51, 39, 5, 3, 1, 'o'], ['c', 20, 45, 6, 'b l'], ['c', 45, 45, 6, 'b l'], ['c', 20, 45, 2, 'k'], ['c', 45, 45, 2, 'k']],
  dividas: [['l', 4, 54, 60, 54, 'l'], ['c', 11, 50, 4, 's l'], ['c', 24, 46, 8, 's l'], ['c', 45, 41, 13, 'o'], ['p', 'M38 36a8 8 0 0 1 9-4', 'w']],
  dividir: [['p', 'M29 12a20 20 0 0 0 0 40z', 's l'], ['p', 'M35 12a20 20 0 0 1 0 40z', 'o'], ['p', 'M41 32h8', 'w'], ['p', 'M15 32h8', 'l']],
  imovel: [['p', 'M10 30L32 12l22 18z', 's'], ['p', 'M15 27v25h34V27', 'b l'], ['p', 'M10 30L32 12l22 18', 'l'], ['r', 27.5, 38, 9, 14, 2, 'o'], ['r', 18.5, 33, 6, 6, 1.5, 's l'], ['r', 39.5, 33, 6, 6, 1.5, 's l']],
  clt: [['p', 'M24 22v-5a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v5', 'l'], ['r', 10, 22, 44, 30, 5, 'b l'], ['l', 10, 34, 54, 34, 'l'], ['r', 28, 30.5, 8, 7, 2, 'o']],
  independencia: [['c', 45, 19, 7, 'o'], ['p', 'M5 52L23 27l10 14 7-9 19 20z', 's'], ['p', 'M5 52L23 27l10 14 7-9 19 20', 'l'], ['l', 23, 27, 23, 13, 'l'], ['p', 'M23 13h10l-3 3.5 3 3.5H23z', 'o'], ['l', 4, 52, 60, 52, 'l']],
  ferramentas: [['r', 10, 10, 19, 19, 5, 's l'], ['r', 35, 10, 19, 19, 5, 'o'], ['r', 10, 35, 19, 19, 5, 'o'], ['r', 35, 35, 19, 19, 5, 's l'], ['p', 'M44.5 40v9M40 44.5h9', 'l'], ['p', 'M15 19.5h9', 'l']],
  carteira: [['c', 32, 32, 17, 'aS'], ['c', 32, 32, 17, 'aO', { 'stroke-dasharray': '38 107', transform: 'rotate(-90 32 32)' }], ['c', 32, 32, 17, 'aK', { 'stroke-dasharray': '26 107', 'stroke-dashoffset': '-41', transform: 'rotate(-90 32 32)' }], ['c', 32, 32, 7, 'b l']],
  cotacoes: [['r', 8, 10, 48, 44, 6, 'b l'], ['p', 'M14 43l9-8 8 5 10-13 8 4V48H14z', 's'], ['p', 'M14 43l9-8 8 5 10-13 8 4', 'l'], ['c', 49, 31, 4, 'o']],
  proventos: [['c', 22, 43, 11, 'o'], ['c', 22, 43, 5.5, 'w'], ['p', 'M42 54V30', 'l'], ['p', 'M42 39c-8 0-11-5-11-11 7 0 11 4 11 11z', 's l'], ['p', 'M42 33c0-7 4-12 12-12 0 8-5 12-12 12z', 's l']],
  rendafixa: [['r', 10, 45, 14, 6, 3, 'o'], ['r', 25, 45, 14, 6, 3, 'o'], ['r', 25, 38, 14, 6, 3, 'o'], ['r', 40, 45, 14, 6, 3, 'o'], ['r', 40, 38, 14, 6, 3, 'o'], ['r', 40, 31, 14, 6, 3, 'o'], ['p', 'M12 30l12-9 8 4 16-13', 'l'], ['p', 'M41 12h7v7', 'l'], ['l', 7, 54, 57, 54, 'l']],
  impostos: [['r', 12, 8, 32, 44, 5, 'b l'], ['l', 19, 18, 37, 18, 'l'], ['l', 19, 25, 33, 25, 'l'], ['l', 19, 32, 29, 32, 'l'], ['c', 44, 44, 11, 'o'], ['p', 'M40 48l8-8', 'w'], ['c', 40.5, 40.5, 1.8, 'b'], ['c', 47.5, 47.5, 1.8, 'b']],
  perfil: [['p', 'M12 44a20 20 0 0 1 40 0', 'aS'], ['p', 'M12 44a20 20 0 0 1 27-18.7', 'aO'], ['l', 32, 44, 41, 31, 'l'], ['c', 32, 44, 4, 'k'], ['l', 8, 53, 56, 53, 'l']],
  patrimonio: [['r', 10, 42, 44, 11, 3, 's l'], ['r', 16, 30, 32, 11, 3, 'b l'], ['r', 23, 18, 18, 11, 3, 'o'], ['c', 32, 11, 3, 'k']],
  relatorio: [['r', 12, 8, 40, 48, 5, 'b l'], ['l', 19, 17, 35, 17, 'l'], ['c', 44, 17, 3, 'o'], ['r', 19, 36, 5, 13, 1.5, 's'], ['r', 27, 30, 5, 19, 1.5, 's'], ['r', 35, 25, 5, 24, 1.5, 'k'], ['r', 43, 32, 5, 17, 1.5, 'o']],
  tutorial: [['r', 8, 12, 48, 34, 5, 'b l'], ['p', 'M24 54h16M32 46v8', 'l'], ['c', 32, 29, 9, 'o'], ['p', 'M29.5 24.5v9l7.5-4.5z', 'b']],
  glossario: [['p', 'M32 18c-6-4-14-5-22-4v32c8-1 16 0 22 4z', 'b l'], ['p', 'M32 18c6-4 14-5 22-4v32c-8-1-16 0-22 4z', 's l'], ['p', 'M16 24c4-.5 8 0 11 1.5M16 31c4-.5 8 0 11 1.5M16 38c4-.5 8 0 11 1.5', 'l'], ['p', 'M42 15v15l4-3 4 3V14.5', 'o']],
  ajuda: [['p', 'M8 18l14-6 20 6 14-6v34l-14 6-20-6-14 6z', 'b l'], ['l', 22, 12, 22, 46, 'l'], ['l', 42, 18, 42, 52, 'l'], ['p', 'M13 42c6-8 13 1 19-6s9-9 13-10', 'lt'], ['p', 'M48 6a6 6 0 0 1 6 6c0 5-6 11-6 11s-6-6-6-11a6 6 0 0 1 6-6z', 'o'], ['c', 48, 12, 2, 'b']],
  sobre: [['r', 10, 10, 44, 46, 7, 's l'], ['r', 16, 16, 32, 14, 3, 'b l'], ['l', 28, 23, 36, 23, 'l'], ['c', 41, 35, 5, 'o'], ['r', 14, 36, 36, 14, 3, 'b l'], ['l', 28, 43, 36, 43, 'l']],
  conta: [['p', 'M32 8l20 7v14c0 13-9 21-20 25-11-4-20-12-20-25V15z', 'b'], ['p', 'M32 8l20 7v14c0 13-9 21-20 25z', 's'], ['p', 'M32 8l20 7v14c0 13-9 21-20 25-11-4-20-12-20-25V15z', 'l'], ['c', 32, 28, 5, 'o'], ['p', 'M29.5 31h5l1.5 10h-8z', 'o']],
  trava: [['c', 32, 33, 24, 's'], ['p', 'M19 47c-3-4-4-9-4-14a17 17 0 0 1 34 0', 'l'], ['p', 'M26 52c-3-5-4-11-4-19a10 10 0 0 1 20 0c0 4 0 8-1 11', 'l'], ['p', 'M32 33c0 8 1 14 4 20', 'lo'], ['p', 'M49 39c0 4-1 8-2 11', 'l']],
  notificacoes: [['p', 'M20 42V30a12 12 0 0 1 24 0v12l4 4H16z', 'b l'], ['p', 'M28 50a4 4 0 0 0 8 0', 'l'], ['l', 32, 13, 32, 18, 'l'], ['c', 46, 19, 6, 'o']],
  legal: [['r', 12, 8, 32, 44, 5, 'b l'], ['l', 19, 18, 37, 18, 'l'], ['l', 19, 25, 33, 25, 'l'], ['l', 19, 32, 29, 32, 'l'], ['p', 'M45 30l11 4v7c0 7-5 11-11 13-6-2-11-6-11-13v-7z', 'o'], ['p', 'M40.5 42l3 3 5.5-6', 'w']],
  'a-dinheiro': [['r', 15, 11, 30, 12, 3, 's l'], ['r', 10, 19, 44, 33, 6, 'b l'], ['p', 'M54 29H43a6 6 0 0 0 0 12h11', 's l'], ['c', 44, 35, 3, 'o']],
  'a-planejar': [['c', 30, 34, 20, 'b l'], ['c', 30, 34, 13, 's'], ['c', 30, 34, 6, 'o'], ['p', 'M30 34L48 16', 'l'], ['p', 'M44 10v6h6', 'l']],
};
export function ilustra(id) {
  const g = svg('svg', { class: 'ilu', viewBox: '0 0 64 64', 'aria-hidden': 'true', focusable: 'false' });
  for (const [t, ...a] of ILU[id] || ILU.ferramentas) {
    const extra = typeof a.at(-1) === 'object' ? a.pop() : {}, cls = a.pop();
    const p = t === 'r' ? { x: a[0], y: a[1], width: a[2], height: a[3], rx: a[4] } : t === 'c' ? { cx: a[0], cy: a[1], r: a[2] } : t === 'l' ? { x1: a[0], y1: a[1], x2: a[2], y2: a[3] } : { d: a[0] };
    g.append(svg({ r: 'rect', c: 'circle', l: 'line', p: 'path' }[t], { ...p, ...extra, class: cls }));
  }
  return g;
}

/* ---------- Telas de entrada (hub) ---------- */
const vaiPara = (app, k) => e => { e.preventDefault(); vibra(6); app.ir(k.tela, { ...(k.params || {}) }); };
const linhaVivo = (app, tela) => { const v = vivo(app, tela); return v && h('span', { class: 'hub-vivo', 'data-tom': v[1] }, h('i', { 'aria-hidden': 'true' }), v[0]); };
function cartao(app, k) {
  return h('a', { class: 'hub-cartao', href: '#' + k.tela, onclick: vaiPara(app, k), 'data-tela': k.tela + (k.params?.ferramenta ? ':' + k.params.ferramenta : '') },
    h('span', { class: 'hub-ilu' }, ilustra(k.ilu)), h('span', { class: 'hub-txt' }, h('b', { class: 'hub-nome' }, k.nome), h('span', { class: 'hub-desc' }, k.frase), linhaVivo(app, (k.ilu === 'semanas' && k.tela !== 'desafios') || k.ilu === 'dividas' ? '' : k.tela)),
    h('span', { class: 'hub-seta', 'aria-hidden': 'true' }, icone('direita')));
}
function hubTela(app, a, t) {
  return [h('div', { class: 'cab' }, h('h1', null, t)), h('p', { class: 'hub-intro' }, a.frase),
    h('div', { class: 'hub' }, a.blocos.map(([nome, ks], i) => [nome, doBloco(ks), i]).filter(([, ks]) => ks.length).map(([nome, ks, i]) => h('section', { class: 'hub-bloco', 'aria-labelledby': nome ? `hb-${a.id}-${i}` : null, 'aria-label': nome ? null : `Telas de ${a.nome}` },
      nome && h('h2', { class: 'hub-bloco-t', id: `hb-${a.id}-${i}` }, nome), h('div', { class: 'hub-grade' }, ks.filter(k => mostra(app, k)).map(k => cartao(app, k)))))),
    a.id === 'conta' && h('p', { class: 'hub-rodape mudo peq' }, 'Leia também os ', h('a', { href: 'termos.html', target: '_blank', rel: 'noopener' }, 'Termos de Uso'), ' e a ', h('a', { href: 'privacidade.html', target: '_blank', rel: 'noopener' }, 'Política de Privacidade'), ' (abrem em outra aba).')];
}
/** { 'hub-dinheiro': ['Dinheiro', fn], … } no mesmo formato de TELAS. */
export const HUBS = Object.fromEntries(AREAS.filter(a => a.hub.startsWith('hub-')).map(a => [a.hub, [a.nome, (app, t) => hubTela(app, a, t)]]));

/** Faixa no fim da Visão geral: o resto do Início e as outras áreas, cada um com o seu dado vivo. */
export function faixaExplorar(app) {
  const ini = AREAS[0], itens = [...cartoes(ini).filter(k => k.tela !== 'visao').map(k => [k.tela, k.nome, k.ilu, k.tela]), ...AREAS.slice(1, 5).map(a => [a.hub, a.nome, a.ilu, a.vivo])];
  return h('section', { class: 'explorar nao-print', 'aria-labelledby': 'explorar-t' }, h('h2', { class: 'olho-ouro', id: 'explorar-t' }, 'Explore a Gaveta'),
    h('div', { class: 'explorar-grade' }, itens.map(([tela, nome, ilu, v]) => h('a', { class: 'explorar-item', href: '#' + tela, onclick: e => { e.preventDefault(); vibra(6); app.ir(tela); } },
      h('span', { class: 'hub-ilu' }, ilustra(ilu)), h('span', { class: 'hub-txt' }, h('b', null, nome), linhaVivo(app, v))))));
}

/* ---------- Telas irmãs (computador): seletor compacto ao lado da migalha ---------- */
export function irmas(app, id, a) {
  const ks = cartoes(a).filter((k, i, l) => !k.params && l.findIndex(x => x.tela === k.tela && !x.params) === i);
  if (ks.length < 2) return null;
  const lista = h('div', { class: 'irmas-lista', hidden: true, id: 'irmas-' + a.id }, h('a', { href: '#' + a.hub, class: 'irmas-hub', onclick: e => { e.preventDefault(); fecha(); app.ir(a.hub); } }, icone('esquerda'), `Tudo de ${a.nome}`),
    ks.map(k => h('a', { href: '#' + k.tela, 'aria-current': k.tela === id && 'page', onclick: e => { e.preventDefault(); fecha(); if (k.tela !== id) app.ir(k.tela); } }, h('span', { class: 'irmas-ilu' }, ilustra(k.ilu)), k.nome)));
  const bt = h('button', { type: 'button', class: 'irmas-bt', 'aria-expanded': 'false', 'aria-controls': lista.id, onclick: () => (bt.getAttribute('aria-expanded') === 'true' ? fecha() : abre()) }, 'Outras telas', icone('baixo'));
  const caixa = h('div', { class: 'irmas nao-print', onkeydown: e => { if (e.key === 'Escape' && !lista.hidden) { e.stopPropagation(); fecha(); bt.focus(); } }, onfocusout: e => { if (!caixa.contains(e.relatedTarget)) fecha(); } }, bt, lista);
  function abre() { bt.setAttribute('aria-expanded', 'true'); lista.hidden = false; (lista.querySelector('[aria-current]') || lista.querySelector('a'))?.focus(); }
  function fecha() { bt.setAttribute('aria-expanded', 'false'); lista.hidden = true; }
  return caixa;
}
addEventListener('click', e => { for (const c of document.querySelectorAll('.irmas')) if (!c.contains(e.target)) { const b = c.querySelector('.irmas-bt'); b?.setAttribute('aria-expanded', 'false'); const l = c.querySelector('.irmas-lista'); if (l) l.hidden = true; } });
