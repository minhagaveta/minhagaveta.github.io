import { h, brl, brl0, dec, pct, dia, mesNome, plural, toast, campo, janela, confirmar, baixar, barras, colunas, medidor, tabela, vibra, arrastar, icone, resumoTela, verDetalhes } from './ui.js';
import { SPECIAL, CLASSES, RECEITA, uid, normalizeState } from './state.js';
import { readFile, csvToStatement, parseMoney, plain } from './parsers.js';
import * as F from './finance.js'; import * as R from './profile.js'; import { sealBackup, openBackup, openVaultCopy } from './crypto.js';
import * as Drive from './drive.js';
import { senhaValida, mostrarChave, recomecar } from './app.js';
import { PLANEJAR } from './planejar.js';
import { DIA, atalhos, avisosContas, opcoesLancar, CURTO } from './dia.js';
import * as P from './plano.js'; import * as M from './metas-calc.js'; import { caixa as caixaContas } from './patrimonio-calc.js';
import { EXTRAS, avisosExtras, blocosVisaoPorModulo } from './extras.js';
import { termo } from './glossario.js'; import { avisoInvestimento } from './legal.js';
import * as Dup from './duplicados.js'; import * as DC from './duplicados-calc.js';
import { topoVisao } from './previsto.js';
import { seletorModos, modoAtual, embutir } from './fusao.js'; import { ligaImportar, TELAS as TRAZER } from './trazer.js'; import { TELAS as COMPROMISSOS } from './compromissos.js';
import { faixaExplorar } from './navegacao.js'; import { abrirApresentacao } from './videos.js'; import { preparaConsulta, casaTx } from './busca-calc.js'; import { ligacoes } from './alimenta-calc.js';

const cab = (t, ...a) => h('div', { class: 'cab' }, h('h1', null, t), a.some(Boolean) && h('div', { class: 'acoes' }, a.filter(Boolean)));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const irBt = (app, tela, txt, c = '', p) => h('button', { class: 'bt ' + c, onclick: () => app.ir(tela, p) }, txt);
const nomeCentro = (s, id) => [...s.centers, ...SPECIAL].find(c => c.id === id)?.name || 'Outros';
const opcoes = (s, v) => [h('optgroup', { label: 'Centros de custo' }, s.centers.map(c => h('option', { value: c.id, selected: c.id === v }, c.name))), h('optgroup', { label: 'Fora dos gastos' }, SPECIAL.map(c => h('option', { value: c.id, selected: c.id === v }, c.name)))];
const escolha = (o, v, p = {}) => h('select', { ...p, value: v }, Object.entries(o).map(([k, n]) => h('option', { value: k }, n)));
const demoAviso = app => app.state.demo && h('div', { class: 'nota aviso linha nao-print', style: { marginBottom: '16px' } }, 'Há dados fictícios no app.', h('button', { class: 'bt', onclick: async () => { if (!await confirmar('Remover exemplo', 'Isso apaga só os lançamentos, investimentos e o perfil fictícios. O que você importou ou cadastrou continua.', 'Remover exemplo', false)) return; F.removeDemo(app.state); app.salvar(); toast('Exemplo removido. Seus dados continuam.'); } }, 'Remover exemplo'));

function seletorMes(app) {
  const ms = F.months(app.state), i = ms.indexOf(app.mes), vai = m => { app.mes = m; app.tela(); };
  return h('div', { class: 'mes' }, h('button', { class: 'bt', id: 'mes-ant', 'aria-label': 'Mês anterior', disabled: i <= 0, onclick: () => vai(ms[i - 1]) }, '‹'), h('select', { id: 'mes', 'aria-label': 'Mês', value: app.mes, onchange: e => vai(e.target.value) }, [...ms].reverse().map(m => h('option', { value: m }, mesNome(m)))), h('button', { class: 'bt', id: 'mes-prox', 'aria-label': 'Próximo mês', disabled: i >= ms.length - 1, onclick: () => vai(ms[i + 1]) }, '›'));
}
/** Deslizar o quadro para o lado troca o mês (esquerda: próximo; direita: anterior). */
function deslizaMes(app, el) {
  const ms = F.months(app.state), i = ms.indexOf(app.mes); if (ms.length < 2) return el;
  return arrastar(el, { mexe: dx => { const borda = (dx > 0 && i <= 0) || (dx < 0 && i >= ms.length - 1); el.style.transform = `translateX(${dx * (borda ? 0.15 : 0.45)}px)`; },
    solta: dx => { el.style.transform = ''; const n = i + (dx < -70 ? 1 : dx > 70 ? -1 : 0); if (n !== i && ms[n]) { app.mes = ms[n]; vibra(8); app.tela(); } } });
}
const gastos = (app, sm, clica = true) => { const l = Object.entries(sm.byCenter).filter(([, v]) => v).sort((a, b) => b[1] - a[1]); return barras(l.map(([id, v]) => ({ nome: nomeCentro(app.state, id), valor: v, texto: brl0(v), dica: `${nomeCentro(app.state, id)}: ${brl(v)}${sm.spend > 0 ? `\n${pct(v / sm.spend * 100)} dos gastos` : ''}`, onclick: clica && (() => { app.filtro = id; app.ir('lancamentos'); }) }))); };

/* ---------- Visão geral ---------- */
/** Lembra a cópia cifrada: a cada 30 dias quando os dados ficam só no navegador, a cada 90 com a nuvem. */
function lembreteCopia(app) {
  const s = app.state, real = [...s.tx, ...s.assets].some(x => !x.demo); if (!real) return '';
  const remoto = app.session.backend.remote, dias = s.backupAt ? Math.floor((Date.now() - new Date(s.backupAt)) / 864e5) : null;
  if (dias !== null && dias < (remoto ? 90 : 30)) return '';
  const onde = remoto ? '' : ' Hoje seus dados ficam só neste navegador.';
  return dias === null ? `Você ainda não fez uma cópia de segurança.${onde}` : `Sua última cópia de segurança tem ${dias} dias.${onde}`;
}
/* ---------- Visão geral (Início): o mês num cartão, um próximo passo claro, atalhos e os resumos das outras áreas. ---------- */
/** Plano do mês só quando há um método escolhido. */
const planoMes = (s, ym) => P.METODOS[P.metodoAtual(s)] ? P.planoDoMes(s, ym) : { linhas: [] };
const mesCurto = iso => new Date(iso + 'T12:00').toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
/** Valor grande: reais em destaque e centavos menores, como no cartão do mês. */
const valorGrande = c => { const t = brl(c), i = t.lastIndexOf(','); return h('span', { class: 'valor-grande' }, t.slice(0, i), h('small', null, t.slice(i))); };
const ESTADO = { atrasada: ['neg', v => `Venceu em ${dia(v.due)}`], hoje: ['acc', () => 'Vence hoje'], breve: ['acc', v => v.dias === 1 ? 'Amanhã' : `Em ${v.dias} dias`], futura: ['neu', v => `Em ${dia(v.due)}`], paga: ['pos', () => 'Paga'] };
/** Linha de cartão com ícone, título, explicação e valor, usada nas listas da Visão geral. */
function contasCartao(app) {
  const vs = P.vencimentos(app.state.bills).filter(v => v.estado !== 'paga').sort((a, b) => a.due.localeCompare(b.due)).slice(0, 4);
  return h('section', { class: 'folha pilha visao-contas', 'aria-labelledby': 'vc-t' }, h('div', { class: 'cartao-cab' }, h('h2', { id: 'vc-t' }, 'Contas que vencem'), irBt(app, 'contas', 'Ver todas', 'txt')),
    vs.length ? h('ul', { class: 'lista-linhas' }, vs.map(v => { const [tom, txt] = ESTADO[v.estado]; return h('li', null, h('span', { class: 'data-caixa', 'aria-hidden': 'true' }, h('b', null, v.due.slice(8)), h('small', null, mesCurto(v.due))), h('span', { class: 'linha-txt' }, h('b', null, v.bill.name), h('span', { class: 'selo-tom', 'data-tom': tom }, txt(v))), h('span', { class: 'num forte' }, v.bill.amount ? brl(v.bill.amount) : '')); }))
      : h('div', { class: 'vazio-mini' }, h('p', { class: 'mudo' }, app.state.bills.length ? 'Nenhuma conta para pagar agora.' : 'Cadastre aluguel, luz e internet: a Gaveta avisa antes de vencer.'), !app.state.bills.length && irBt(app, 'contas', 'Cadastrar contas')));
}
function caixinhasCartao(app) {
  const s = app.state, faixa = R.reserveTarget(s.profile?.answers), V = M.paraOndeVai(s, faixa), Rs = M.reserva(s, faixa);
  const linhas = [...(V.reserva.alvo > 0 || V.reserva.tem > 0 ? [{ nome: 'Reserva de emergência', tem: V.reserva.tem, alvo: V.reserva.alvo, cor: 'g1' }] : []),
    ...V.caixinhas.itens.map(i => ({ nome: i.nome, tem: i.tem, alvo: i.alvo, porMes: i.porMes, cor: 'g2', tipo: 'caixinha' })), ...V.cofrinhos.itens.filter(i => !i.concluida).map(i => ({ nome: i.nome, tem: i.tem, alvo: i.alvo, porMes: i.porMes, cor: 'g3' }))].slice(0, 4);
  const nota = l => [l.alvo > 0 ? `${dec(Math.min(100, l.tem / l.alvo * 100), 0)}% de ${brl0(l.alvo)}` : 'Sem meta definida', l.porMes > 0 && `${brl0(l.porMes)} por mês`].filter(Boolean).join(' · ');
  return h('section', { class: 'folha pilha visao-caixinhas', 'aria-labelledby': 'vx-t' }, h('div', { class: 'cartao-cab' }, h('h2', { id: 'vx-t' }, 'Caixinhas'), irBt(app, 'metas', 'Abrir', 'txt')),
    Rs.essencial ? h('p', { class: 'mudo peq' }, `Sua reserva cobre ${dec(Math.round(Rs.cobertos * 10) / 10)} ${Rs.cobertos >= 2 || Rs.cobertos === 0 ? 'meses' : 'mês'} de gastos essenciais (meta: ${Rs.meses} meses).`) : null,
    linhas.length ? h('ul', { class: 'caixinhas-lista' }, linhas.map(l => h('li', null, h('div', { class: 'linha-entre' }, h('b', null, l.nome), h('span', { class: 'num forte' }, brl(l.tem))), h('div', { class: 'medidor', role: 'img', 'aria-label': l.alvo > 0 ? `${dec(Math.min(100, l.tem / l.alvo * 100), 0)}% da meta` : 'sem meta' }, h('i', { class: l.cor, style: { width: (l.alvo > 0 ? Math.min(100, l.tem / l.alvo * 100) : 0) + '%' } })), h('span', { class: 'mudo peq' }, nota(l)))))
      : h('div', { class: 'vazio-mini' }, h('p', { class: 'mudo' }, 'Separe um pouco por mês para o IPVA, uma viagem ou a reserva.'), irBt(app, 'metas', 'Criar a primeira', 'pri')));
}
function carteiraCartao(app, cot) {
  const s = app.state, p = R.portfolio(s.assets), av = R.evaluate(s.profile?.answers), tip = F.typical(s);
  if (cot) { const t = cot.querySelector('h2'); if (t) t.replaceWith(h('h3', null, t.textContent)); cot.className = 'sub-bloco pilha j'; }
  if (!s.assets.length) return h('section', { class: 'folha pilha visao-carteira' }, h('div', { class: 'cartao-cab' }, h('h2', null, 'Carteira')), h('div', { class: 'vazio-mini' }, h('p', { class: 'mudo' }, 'Traga a carteira para ver o total, a variação do dia e se ela combina com o seu perfil.'), irBt(app, 'carteira', 'Adicionar investimentos')), cot);
  const teto = av && R.PROFILES[av.id].cap;
  return h('section', { class: 'folha pilha visao-carteira', 'aria-labelledby': 'vk-t' }, h('div', { class: 'cartao-cab' }, h('h2', { id: 'vk-t' }, 'Carteira'), irBt(app, 'carteira', 'Detalhes', 'txt')),
    h('p', { class: 'numero-medio' }, brl(p.total)),
    p.byClass.length > 0 && h('div', { class: 'pilhada', role: 'img', 'aria-label': p.byClass.map(c => `${c.name} ${pct(c.pct)}`).join(', ') }, p.byClass.map((c, i) => h('i', { class: 'g' + (i % 6 + 1), style: { width: c.pct + '%' } }))),
    p.byClass.length > 0 && h('p', { class: 'legenda' }, p.byClass.slice(0, 4).map((c, i) => h('span', null, h('i', { class: 'g' + (i + 1) }), `${c.name} ${pct(c.pct)}`))),
    cot, h('p', { class: 'mudo peq' }, `Risco ${dec(p.risk, 1)} de 5${teto ? `, ${p.risk <= teto ? 'dentro' : 'acima'} do teto do perfil ${R.PROFILES[av.id].name.toLowerCase()}` : ''}.${tip.spend > 0 && p.liquid ? ` A parte com liquidez imediata cobre ${dec(p.liquid / tip.spend)} meses de gastos.` : ''}`));
}
/** Gasto de cada centro e, quando o plano tem valor por centro, o traço do limite. */
function gastosCartao(app, sm) {
  const s = app.state, pm = planoMes(s, app.mes), lim = Object.fromEntries((pm.linhas || []).filter(l => !l.sobra && l.alvo > 0 && s.centers.some(c => c.id === l.chave)).map(l => [l.chave, l.alvo]));
  const l = Object.entries(sm.byCenter).filter(([, v]) => v).sort((a, b) => b[1] - a[1]), max = Math.max(1, ...l.map(([, v]) => v), ...Object.values(lim));
  const tem = Object.keys(lim).length > 0;
  return h('section', { class: 'folha pilha visao-gastos', 'aria-labelledby': 'vg-t' }, h('div', { class: 'cartao-cab' }, h('h2', { id: 'vg-t' }, 'Gastos por centro de custo'), tem && h('span', { class: 'legenda' }, h('span', null, h('i'), 'Gasto'), h('span', null, h('i', { class: 'traco-lim' }), 'Limite do plano'))),
    l.length ? barras(l.map(([id, v], i) => ({ nome: nomeCentro(s, id), valor: v, texto: brl0(v) + (lim[id] ? ` de ${brl0(lim[id])}` : ''), limite: lim[id], cor: 'g' + (i % 8 + 1), dica: `${nomeCentro(s, id)}: ${brl(v)}${lim[id] ? `\nLimite do plano: ${brl(lim[id])}` : ''}${sm.spend > 0 ? `\n${pct(v / sm.spend * 100)} dos gastos` : ''}`, onclick: () => { app.filtro = id; app.ir('lancamentos'); } })), max) : h('p', { class: 'mudo' }, 'Nenhum gasto neste mês.'));
}
/** Plano do mês por grupo (50/30/20, kakebo…): quanto foi e quanto o plano previa. */
function planoCartao(app) {
  const s = app.state, pm = planoMes(s, app.mes), ls = (pm.linhas || []).filter(l => !l.sobra && l.alvo > 0 && !s.centers.some(c => c.id === l.chave));
  if (!ls.length) return null;
  const max = Math.max(1, ...ls.flatMap(l => [l.real, l.alvo]));
  return h('section', { class: 'folha pilha visao-plano', 'aria-labelledby': 'vp-t' }, h('div', { class: 'cartao-cab' }, h('h2', { id: 'vp-t' }, `Plano de ${mesNome(app.mes).split(' ')[0].toLowerCase()}`), irBt(app, 'plano', 'Abrir o plano', 'txt')),
    h('p', { class: 'mudo peq' }, `Método: ${P.METODOS[pm.metodo]?.nome || pm.metodo}. O traço é o limite de cada grupo.`),
    barras(ls.map(l => ({ nome: l.nome, valor: l.real, limite: l.alvo, texto: `${brl0(l.real)} de ${brl0(l.alvo)}`, cor: l.cor, dica: `${l.nome}: ${brl(l.real)} de ${brl(l.alvo)}${l.real > l.alvo ? `\nPassou ${brl(l.real - l.alvo)}` : ''}`, onclick: () => app.ir('plano') })), max));
}
const VER_TAMBEM = 3, CHAVE_MAIS = 'gaveta-visao-mais';
/** O resto da Visão geral fica recolhido em "Mostrar mais"; a escolha fica guardada neste aparelho. */
function maisDaVisao(app, filhos) {
  const itens = filhos.filter(Boolean); if (!itens.length) return null;
  let aberto = false; try { aberto = localStorage.getItem(CHAVE_MAIS) === '1'; } catch {}
  return h('details', { class: 'visao-mais', open: aberto, ontoggle: e => { try { localStorage.setItem(CHAVE_MAIS, e.target.open ? '1' : '0'); } catch {} } },
    h('summary', { class: 'visao-mais-t' }, h('span', { class: 'mais-abre' }, 'Mostrar mais da Visão geral'), h('span', { class: 'mais-fecha' }, 'Mostrar menos'), h('small', { class: 'mudo peq' }, 'Patrimônio, gastos por centro, plano do mês e os resumos de cada função')),
    h('div', { class: 'visao-mais-corpo' }, itens));
}
function visao(app, t) {
  const s = app.state;
  if (!s.tx.length && !s.assets.length) return [cab(t), folha('Comece por aqui', h('ol', { class: 'passos', style: { margin: 0, padding: 0 } },
    h('li', null, h('div', null, h('h3', null, 'Importe o extrato do banco'), h('p', { class: 'mudo peq' }, 'Arquivo OFX, Excel ou CSV. Três meses já dão um bom retrato.')), irBt(app, 'importar', 'Importar extrato', 'pri')),
    h('li', null, h('div', null, h('h3', null, 'Traga a carteira de investimentos'), h('p', { class: 'mudo peq' }, 'Relatório de Posição da B3, planilha modelo ou cadastro manual.')), irBt(app, 'carteira', 'Abrir carteira')),
    h('li', null, h('div', null, h('h3', null, 'Responda o perfil do investidor'), h('p', { class: 'mudo peq' }, 'São 9 perguntas de múltipla escolha.')), irBt(app, 'perfil', 'Responder'))),
    h('div', { class: 'linha' }, h('span', { class: 'mudo' }, 'Quer ver como fica antes?'), h('button', { class: 'bt', onclick: () => exemplo(app) }, 'Explorar com dados fictícios'), h('button', { class: 'bt', onclick: () => abrirApresentacao(app) }, 'Ver a apresentação em vídeo'))), atalhosVisao(app), faixaExplorar(app)];
  const avisos = [], sm = F.summary(s, app.mes), p = R.portfolio(s.assets), av = R.evaluate(s.profile?.answers), falta = app.mes && F.missingCard(s, app.mes);
  if (sm.review) avisos.push([`${plural(sm.review, 'lançamento precisa', 'lançamentos precisam')} de revisão neste mês.`, 'Revisar', () => { app.filtro = '?'; app.ir('lancamentos'); }, 45]);
  if (falta) avisos.push([`Há ${brl(falta)} de fatura de cartão paga, mas nenhuma fatura importada. Esses gastos não aparecem nos centros de custo.`, 'Importar fatura', () => app.ir('importar')]);
  for (const i of p.issuers.filter(i => i.fgc > R.FGC_LIMIT)) avisos.push([`${brl0(i.fgc)} em ${i.name}: acima dos R$ 250 mil cobertos pelo FGC por instituição.`, 'Ver carteira', () => app.ir('carteira')]);
  avisos.unshift(...avisosContas(app).map(a => [...a, 20]));
  // Saldo previsto: "Livre até o salário" no topo e os candidatos ao Próximo passo do dia (negativo em 7 dias, salário que não veio, gasto fora do normal...).
  const topo = topoVisao(app); avisos.push(...topo.passos);
  const lembrete = lembreteCopia(app); if (lembrete) avisos.push([lembrete, 'Fazer cópia', () => app.ir('conta')]);
  avisos.push(...avisosExtras(app));
  if (!s.tx.length) avisos.push(['Falta o extrato para calcular gastos e reserva.', 'Importar', () => app.ir('importar')]);
  if (!s.assets.length) avisos.push(['Falta a carteira para comparar com o perfil.', 'Adicionar', () => app.ir('carteira')]);
  if (!av) avisos.push(['Falta responder o perfil do investidor.', 'Responder', () => app.ir('perfil')]);
  avisos.sort((a, b) => (a[3] ?? 50) - (b[3] ?? 50)); // ordem do Próximo passo: o que mais ajuda agora primeiro (a ordenação é estável)
  const blocos = new Map(blocosVisaoPorModulo(app)), cot = blocos.get('cotacoes'), resumo = blocos.get('patrimonio'); for (const k of ['cotacoes', 'patrimonio', 'metas']) blocos.delete(k);
  const nomeMes = app.mes ? mesNome(app.mes).split(' ')[0].toLowerCase() : 'este mês';
  // Cartão do mês: sobrou, entrou, saiu, guardado e o dinheiro nas contas (quando o saldo é conhecido).
  const pm = s.tx.length ? planoMes(s, app.mes) : null, planejado = pm ? (pm.linhas || []).filter(l => !l.sobra && l.alvo > 0).reduce((a, l) => a + l.alvo, 0) : 0, sep = M.separadoNoMes(s, app.mes), contas = caixaContas(s).filter(c => c.valor !== null);
  const stats = [['Entrou', brl(sm.income), plural(s.tx.filter(x => x.date.startsWith(app.mes) && x.amount > 0 && x.cat === RECEITA).length, 'receita', 'receitas')], ['Saiu', brl(sm.spend), sm.review ? `${sm.review} para revisar` : 'gastos do mês'], [sm.invested >= 0 ? 'Guardado' : 'Resgatado', brl(Math.max(sep.total, Math.abs(sm.invested))), sm.invested >= 0 ? 'carteira e caixinhas' : 'saiu da carteira'], contas.length && ['Nas contas agora', brl(contas.reduce((a, c) => a + c.valor, 0)), contas.map(c => c.conta).slice(0, 2).join(' e ')]].filter(Boolean);
  const heroi = s.tx.length && deslizaMes(app, h('section', { class: 'heroi resumo', 'aria-label': `Resumo de ${nomeMes}` },
    h('div', { class: 'heroi-topo' }, h('div', { class: 'pilha j' }, h('span', { class: 'heroi-rot' }, sm.surplus >= 0 ? `Sobrou em ${nomeMes}` : `Faltou em ${nomeMes}`), h('p', { class: 'frase' }, valorGrande(Math.abs(sm.surplus)), h('span', { class: 'vh' }, sm.surplus >= 0 ? ` sobraram em ${nomeMes}.` : ` a mais do que entrou em ${nomeMes}.`))),
      planejado > 0 && h('span', { class: 'heroi-selo' }, icone(sm.spend <= planejado ? 'check' : 'alerta'), sm.spend <= planejado ? `${brl(planejado - sm.spend)} abaixo do plano` : `${brl(sm.spend - planejado)} acima do plano`)),
    h('dl', { class: 'heroi-numeros' }, stats.map(([a, b, c]) => h('div', null, h('dt', null, a), h('dd', null, b), c && h('dd', { class: 'heroi-sub' }, c)))),
    F.months(s).length > 1 && h('p', { class: 'heroi-sub so-toque', 'aria-hidden': 'true' }, 'Deslize para o lado para trocar o mês.')));
  // Próximo passo: o aviso mais urgente em destaque; os outros logo abaixo, cada um com o seu botão.
  const [pri, ...resto] = avisos;
  const proximo = h('section', { class: 'folha proximo-passo', 'aria-labelledby': 'pp-t' }, topo.faixa, h('div', { class: 'cartao-cab' }, h('span', { class: 'olho-ouro', id: 'pp-t' }, 'Próximo passo do dia'), avisos.length > 1 && h('span', { class: 'mudo peq' }, `${avisos.length} avisos`)),
    pri ? h('ul', { class: 'avisos' }, h('li', { class: 'nota aviso proximo' }, h('span', { class: 'ic-tom', 'data-tom': 'acc' }, icone('aviso')), h('span', { class: 'proximo-txt' }, pri[0]), h('button', { class: 'bt pri', onclick: pri[2] }, pri[1])))
      : h('div', { class: 'proximo tudo-certo' }, h('span', { class: 'ic-tom', 'data-tom': 'pos' }, icone('check')), h('div', null, h('h3', null, 'Tudo em dia por aqui'), h('p', { class: 'mudo peq' }, 'Nenhuma conta, revisão ou aviso pendente. Que tal conferir o plano do mês?')), irBt(app, 'plano', 'Ver o plano')),
    resto.length > 0 && h('div', { class: 'tambem' }, h('h3', null, 'Também pede atenção'), h('ul', { class: 'avisos' }, resto.map(([m, b, f]) => h('li', { class: 'nota aviso linha' }, h('span', { class: 'ponto-ouro', 'aria-hidden': 'true' }), h('span', { style: { flex: '1 1 220px' } }, m), h('button', { class: 'bt', onclick: f }, b))))));
  const dir = [];
  if (s.tx.length) { const ms = F.months(s).filter(m => m <= app.mes).slice(-6); dir.push(folha('Receitas e gastos', colunas(ms.map(m => { const x = F.summary(s, m); return { ym: m, a: x.income, b: x.spend }; }), 'Receitas', 'Gastos'))); }
  return [cab(t, s.tx.length && seletorMes(app)), demoAviso(app),
    h('div', { class: 'visao' },
      h('div', { class: 'visao-topo' + (heroi ? '' : ' so-um') }, heroi, proximo),
      atalhosVisao(app),
      h('div', { class: 'visao-trio' }, contasCartao(app), caixinhasCartao(app), carteiraCartao(app, cot)),
      maisDaVisao(app, [novidades(app), s.tx.length > 0 && h('div', { class: 'visao-dupla' }, resumo, gastosCartao(app, sm)),
        h('div', { class: 'visao-blocos' }, planoCartao(app), ...dir, ...blocos.values())]), faixaExplorar(app))].filter(Boolean);
}
/** Os cinco jeitos de lançar, em cartões (computador) ou ícones redondos (celular). */
const atalhosVisao = app => h('section', { class: 'visao-atalhos nao-print', 'aria-label': 'Lançar' }, opcoesLancar(app, novoTx).slice(0, 5).map(([n, sub, ic, tom, f]) => h('button', { type: 'button', class: 'atalho-cartao', onclick: f }, h('span', { class: 'ic-tom', 'data-tom': tom }, icone(ic)), h('span', { class: 'atalho-txt' }, h('b', null, CURTO[n] || n), h('small', null, sub)))));

/* ---------- Novidades da Gaveta (cartão fechável na Visão geral) ---------- */
const VERSAO_NOVIDADES = '2026-12-31', CHAVE_NOVIDADES = 'gaveta-novidades-vistas';
const novidadesVistas = () => { try { return localStorage.getItem(CHAVE_NOVIDADES) === VERSAO_NOVIDADES; } catch { return false; } };
function novidades(app) {
  if (novidadesVistas()) return null;
  const itens = [
    ['Vídeos e aulas', 'Apresentação, tutoriais e videoaulas de finanças, com a voz do celular e legendas.', () => app.ir('videos')],
    ['Aviso de lançamento repetido', 'Ao lançar, a Gaveta avisa se o gasto parece já estar no app.', () => app.ir('duplicados')],
    ['Busca em todo o app', 'Ache telas, lançamentos por valor ou data e respostas, pela lupa ou com Ctrl+K.', () => app.buscar()],
    ['Botão de dúvidas', 'O "?" no canto abre o chat de ajuda sem sair da tela.', () => app.duvidas()],
    ['Plano e caixinhas do seu jeito', 'Ajuste os métodos de planejamento e separe o dinheiro em caixinhas.', () => app.ir('plano')],
    ['Fechamento do mês', 'Resumo do mês que passou e um ajuste sugerido para o próximo.', () => app.ir('fechamento')],
    ['Trava com digital', 'Tranque a tela com a digital, o rosto ou um PIN.', () => app.ir('trava')],
    ['Fatura em PDF com senha', 'Importe a fatura do cartão em PDF, mesmo protegida por senha.', () => app.ir('importar')],
    ['Carro, viagens e quem me deve', 'Diário do carro, orçamento de viagem e empréstimos a amigos, em Ferramentas.', () => app.ir('ferramentas', { novos: true })],
  ];
  return h('section', { class: 'folha pilha novidades nao-print', 'aria-labelledby': 'novidades-t' },
    h('div', { class: 'linha' }, h('h2', { id: 'novidades-t' }, 'Novidades da Gaveta'), h('button', { type: 'button', class: 'bt txt empurra', 'aria-label': 'Fechar as novidades', onclick: () => { try { localStorage.setItem(CHAVE_NOVIDADES, VERSAO_NOVIDADES); } catch {} app.tela(); toast('Pronto. As novidades continuam em Ferramentas, com o selo Novo.'); } }, 'Fechar')),
    h('ul', { class: 'novidades-lista' }, itens.map(([n, d, f]) => h('li', null, h('button', { type: 'button', class: 'novidade', onclick: f }, h('strong', null, n), h('span', { class: 'mudo peq' }, d))))));
}

/* ---------- Lançamentos ---------- */
const VER_LANC = 5; // lançamentos à vista antes do "Ver detalhes"
/** Modos da tela Lançamentos: a lista, os gastos por centro de custo (antiga tela Centros de custo) e os que parecem repetidos (antiga Revisar duplicados). */
export const modosLancamentos = app => { const n = Dup.pares(app.state).length; return [['lista', 'Lista'], ['centros', 'Por centro'], ['repetidos', n ? `Parecem repetidos (${n})` : 'Parecem repetidos']]; };
function lancamentos(app, t) {
  const modos = modosLancamentos(app), modo = modoAtual(app, modos, 'lista'), nav = seletorModos(app, 'lancamentos', modos, modo, 'Ver lançamentos como');
  if (modo === 'centros') return centros(app, t, nav);
  if (modo === 'repetidos') return [cab(t), nav, ...embutir(app, Dup.TELAS.duplicados[1])];
  return listaLanc(app, t, nav);
}
function listaLanc(app, t, nav) {
  const s = app.state; if (!s.tx.length) return [cab(t), nav, folha(null, h('div', { class: 'vazio' }, h('span', { class: 'ic-tom grande', 'data-tom': 'neu' }, icone('bolsa')), h('h2', null, 'Nenhum lançamento ainda'), h('p', null, 'Importe o extrato do banco ou inclua um lançamento à mão. Tudo o que entra aqui alimenta o plano, as caixinhas e o relatório.'), h('div', { class: 'linha' }, irBt(app, 'importar', 'Importar extrato', 'pri'), h('button', { class: 'bt', onclick: () => novoTx(app) }, 'Incluir lançamento'))))];
  const corpo = h('div'), chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Filtros rápidos' }); let busca = app.params.busca || '', tipo = app.params.tipo || '';
  // Filtros rápidos: tipo (entrada/saída) e de onde veio (extrato, voz, colado, digitado, automático).
  const TIPOS = { '': ['Todos', () => true], in: ['Entradas', x => x.amount > 0], out: ['Saídas', x => x.amount < 0], voz: ['Por voz', x => DC.origem(x) === 'voz'], extrato: ['Do extrato', x => DC.origem(x) === 'extrato'], colar: ['Colados', x => DC.origem(x) === 'colar'], manual: ['Digitados', x => DC.origem(x) === 'manual'], auto: ['Automáticos', x => DC.origem(x) === 'auto'] };
  const ORIGEM_CURTA = { extrato: 'Extrato', manual: 'Digitado', voz: 'Voz', colar: 'Colado', auto: 'Automático' };
  const nomeDia = d => { const hj = hoje(), on = new Date(new Date(hj + 'T12:00') - 864e5).toISOString().slice(0, 10), ext = new Date(d + 'T12:00').toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' }); if (d === hj) return `Hoje · ${ext}`; if (d === on) return `Ontem · ${ext}`; const w = new Date(d + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'long' }).replace('-feira', ''); return `${w[0].toUpperCase() + w.slice(1)}, ${ext}`; };
  const desenha = () => {
    const c = preparaConsulta(busca), todos = app.periodo === 'todos', passa = x => (!app.filtro || (app.filtro === '?' ? x.review : x.cat === app.filtro)) && TIPOS[tipo][1](x) && casaTx(c, x); // busca por descrição, conta, valor (45,90) ou data (10/12)
    const doPeriodo = s.tx.filter(x => todos || x.date.startsWith(app.mes)), l = doPeriodo.filter(passa).sort((a, b) => b.date.localeCompare(a.date) || (b.time || '').localeCompare(a.time || '')), fora = todos || l.length ? 0 : s.tx.filter(passa).length;
    const rev = doPeriodo.filter(x => x.review).length;
    chips.replaceChildren(h('button', { type: 'button', class: 'chip-filtro', 'aria-pressed': String(app.filtro === '?'), onclick: () => { app.filtro = app.filtro === '?' ? '' : '?'; sel.value = app.filtro; desenha(); } }, 'Para revisar', rev > 0 && h('span', { class: 'conta-chip' }, rev)),
      ...Object.entries(TIPOS).filter(([k, [, f]]) => !k || k === 'in' || k === 'out' || k === tipo || doPeriodo.some(f)).map(([k, [n]]) => h('button', { type: 'button', class: 'chip-filtro', 'aria-pressed': String(tipo === k && (!!k || app.filtro !== '?')), onclick: () => { tipo = app.params.tipo = k; if (!k && app.filtro === '?') { app.filtro = ''; sel.value = ''; } desenha(); } }, n)));
    const dias = []; for (const x of l.slice(0, 600)) { const g = dias.at(-1); if (g && g[0] === x.date) g[1].push(x); else dias.push([x.date, [x]]); }
    // Sem busca nem filtro: os primeiros dias ficam à vista (até uns 5 lançamentos) e o resto em "Ver detalhes".
    const livre = !busca.trim() && !app.filtro && !tipo && !app.params.destaque; let k = dias.length;
    if (livre) { let n = 0; k = 0; while (k < dias.length && n < VER_LANC) n += dias[k++][1].length; }
    const nResto = dias.slice(k).reduce((a, [, xs]) => a + xs.length, 0);
    const partes = els => [els.slice(0, k), nResto > 0 && verDetalhes('lancamentos-lista', `Ver mais ${plural(nResto, 'lançamento', 'lançamentos')}`, els.slice(k))];
    corpo.replaceChildren(l.length ? h('div', { class: 'pilha j' }, h('p', { class: 'mudo peq' }, `${plural(l.length, 'lançamento', 'lançamentos')}, saldo de ${brl(l.reduce((a, x) => a + x.amount, 0))}`),
      partes(dias.map(([d, xs]) => h('section', { class: 'dia-grupo', 'aria-label': nomeDia(d) }, h('h3', { class: 'dia-cab' }, h('span', null, nomeDia(d)), h('span', { class: 'num' }, brl(xs.reduce((a, x) => a + x.amount, 0)))),
        h('div', { class: 'rola' }, h('table', { class: 'empilha lanc' }, h('thead', { class: 'vh' }, h('tr', null, h('th', null, 'Hora'), h('th', null, 'Descrição'), h('th', null, 'Centro de custo'), h('th', { class: 'num' }, 'Valor'), h('th', null, 'Ações'))),
          h('tbody', null, xs.map(x => linhaTx(app, x, h('tr', { class: [x.review && 'rev', x.id === app.params.destaque && 'destaque'].filter(Boolean).join(' ') || null },
            h('td', { class: 'hora-cel' }, h('span', { class: 'vh' }, dia(x.date)), x.time ? h('small', { class: 'hora', 'aria-label': `às ${x.time}` }, x.time) : null),
            h('td', { class: 'desc larga' }, h('button', { type: 'button', class: 'abre', 'aria-label': `Editar ${x.desc}, ${brl(x.amount)}`, onclick: () => { app.params.busca = busca; editarTx(app, x); } }, x.desc, h('small', null, h('span', { class: 'selo-tom', 'data-tom': 'neu' }, ORIGEM_CURTA[DC.origem(x)]), x.account && x.account !== 'Manual' && ` ${x.account}`, x.review && h('span', { class: 'selo-tom', 'data-tom': 'acc' }, 'Para revisar')))),
            h('td', { class: 'classe' }, h('select', { id: 'c' + x.id, 'aria-label': `Centro de custo de ${x.desc}`, onchange: e => { const n = F.recategorize(s, x.id, e.target.value); app.params.busca = busca; app.salvar(); toast(n ? `Corrigido, junto com ${plural(n, 'lançamento parecido', 'lançamentos parecidos')}. A regra vale para as próximas importações.` : 'Corrigido. A regra vale para as próximas importações.'); } }, opcoes(s, x.cat))),
            h('td', { class: 'num valor ' + (x.amount > 0 ? 'pos' : '') }, x.amount > 0 ? '+' + brl(x.amount) : brl(x.amount)),
            h('td', { class: 'num del' }, h('button', { class: 'bt txt perigo', 'aria-label': `Excluir ${x.desc}`, onclick: () => { app.params.busca = busca; excluirTx(app, x); } }, 'Excluir'))))))))))),
      l.length > 600 && h('p', { class: 'mudo' }, 'Mostrando os 600 mais recentes. Use a busca para achar os demais.'))
      : h('div', { class: 'vazio' }, h('span', { class: 'ic-tom grande', 'data-tom': 'neu' }, icone('lupa2')), h('h2', null, todos ? 'Nada encontrado' : `Nada encontrado em ${mesNome(app.mes).toLowerCase()}`), h('p', { class: 'mudo' }, todos ? 'Nenhum lançamento com esses filtros.' : 'Nenhum lançamento com esses filtros neste mês. Tente outra palavra ou procure em todos os meses.'),
        h('div', { class: 'linha' }, fora > 0 && h('button', { class: 'bt', onclick: () => { app.periodo = 'todos'; per.value = 'todos'; desenha(); } }, `Ver ${plural(fora, 'lançamento', 'lançamentos')} de outros meses`), h('button', { class: 'bt txt', onclick: () => { busca = ''; inp.value = ''; tipo = app.params.tipo = ''; app.filtro = ''; sel.value = ''; desenha(); } }, 'Limpar busca e filtros'))));
  };
  const per = escolha({ mes: 'Mês escolhido', todos: 'Todos os meses' }, app.periodo === 'todos' ? 'todos' : 'mes', { id: 'periodo', onchange: e => { app.periodo = e.target.value; desenha(); } });
  const sel = h('select', { id: 'filtro', onchange: e => { app.filtro = e.target.value; desenha(); } }, h('option', { value: '' }, 'Todos'), h('option', { value: '?', selected: app.filtro === '?' }, 'Para revisar'), opcoes(s, app.filtro));
  const inp = h('input', { id: 'busca', type: 'search', value: busca, placeholder: 'Descrição, conta, valor ou data', oninput: e => { busca = e.target.value; app.params.destaque = ''; desenha(); } });
  desenha();
  if (app.params.destaque) { app.params.destaque = ''; setTimeout(() => document.querySelector('main tr.destaque')?.scrollIntoView({ block: 'center' }), 60); } // veio da busca geral: destaca uma vez
  const sm = F.summary(s, app.mes), nm = mesNome(app.mes).split(' ')[0].toLowerCase();
  const topo = resumoTela({ rotulo: `${sm.surplus >= 0 ? 'Sobrou' : 'Faltou'} em ${nm}`, valor: brl(sm.surplus), tom: sm.surplus >= 0 ? 'pos' : 'neg',
    frase: `Entrou ${brl(sm.income)} e saiu ${brl(sm.spend)}.${sm.review ? ` ${plural(sm.review, 'lançamento espera', 'lançamentos esperam')} revisão.` : ''}`, acoes: [['Incluir lançamento', () => novoTx(app), 'pri']] });
  return [cab(t, seletorMes(app), !nav && Dup.botaoRevisar(app)), nav, demoAviso(app), topo, h('div', { class: 'pilha lanc-tela' }, h('div', { class: 'lanc-filtros' },
    h('div', { class: 'campo campo-busca' }, h('label', null, h('span', null, 'Buscar'), h('span', { class: 'busca-caixa' }, icone('lupa2'), inp))), campo('Período', per), campo('Centro de custo', sel)), chips, corpo)].filter(Boolean);
}
/** Campo de hora que acompanha a data: hora atual quando a data é hoje, vazio para outros dias (até a pessoa escolher). */
function campoHora(data, inicial) {
  const hj = hoje(); let auto = inicial === undefined ? (data.value === hj ? DC.horaAgora() : '') : inicial;
  const hora = h('input', { type: 'time', name: 'time', value: auto, oninput: () => { auto = null; } });
  data.addEventListener('change', () => { if (auto === null) return; auto = data.value === hj ? DC.horaAgora() : ''; hora.value = auto; });
  return hora;
}
const dicaHora = 'A hora ajuda a não duplicar quando o extrato chegar. Se não lembrar, deixe em branco.';
export const novoTx = (app, dir = 'out') => {
  const data = h('input', { type: 'date', name: 'date', required: true, value: hoje() }), hora = campoHora(data);
  return janela(dir === 'in' ? 'Incluir entrada' : 'Incluir lançamento', h('div', { class: 'pilha' }, h('div', { class: 'grade' }, campo('Data', data), campo('Hora', hora, dicaHora), campo('Tipo', escolha({ out: 'Saída', in: 'Entrada' }, dir, { name: 'dir' }))), campo('Descrição', h('input', { name: 'desc', required: true, maxlength: 200 })), h('div', { class: 'grade' }, campo('Valor', h('input', { name: 'v', required: true, inputmode: 'decimal', placeholder: '0,00' })), campo('Centro de custo', h('select', { name: 'cat' }, opcoes(app.state, dir === 'in' ? RECEITA : 'outros'))))), { ok: 'Incluir', onOk: async f => {
    const v = parseMoney(f.get('v')); if (!(v > 0)) throw new Error('Informe um valor maior que zero, como 45,90.');
    let cat = f.get('cat'); if (f.get('dir') === 'in' && cat === 'outros') cat = RECEITA;
    const time = DC.horaValida(f.get('time')), x = { id: uid(), date: f.get('date'), ...(time && { time }), desc: f.get('desc').trim(), amount: f.get('dir') === 'in' ? v : -v, cat, account: 'Manual', fitid: '', importId: '', review: false, manual: true, src: 'manual' };
    Dup.gravarConferidos(app, await Dup.conferirNovos(app, [x]));
  } });
};
const mesmo = (app, st) => { try { return app.state === st; } catch { return false; } };
/** Exclui na hora e oferece Desfazer no aviso, no lugar da janela de confirmação. */
export function excluirTx(app, x) {
  const st = app.state, i = st.tx.indexOf(x); if (i < 0) return;
  st.tx.splice(i, 1); app.salvar(); vibra();
  toast(`Excluído: ${x.desc}, ${brl(x.amount)}.`, false, { rotulo: 'Desfazer', fn: () => { if (!mesmo(app, st)) return toast('Não deu para desfazer: você trocou de finanças.', true); if (!st.tx.includes(x)) st.tx.splice(Math.min(i, st.tx.length), 0, x); app.salvar(); toast('Lançamento de volta.'); } });
}
/** Arrastar a linha para a esquerda exclui (no toque). */
function linhaTx(app, x, tr) {
  return arrastar(tr, { mexe: dx => { const d = Math.min(0, dx); tr.style.transform = `translateX(${d}px)`; tr.classList.toggle('apagar', d < -100); },
    solta: dx => { tr.classList.remove('apagar'); if (dx < -100) { tr.style.transform = 'translateX(-100%)'; setTimeout(() => excluirTx(app, x), 160); } else tr.style.transform = ''; } });
}
/** Editar um lançamento: data, tipo, descrição, valor e centro de custo. */
export function editarTx(app, x) {
  const st = app.state, dir = x.amount > 0 ? 'in' : 'out';
  const excluir = h('button', { type: 'button', class: 'bt txt perigo', onclick: e => { e.target.closest('dialog').close(); excluirTx(app, x); } }, 'Excluir lançamento');
  return janela('Editar lançamento', h('div', { class: 'pilha' }, h('div', { class: 'grade' }, campo('Data', h('input', { type: 'date', name: 'date', required: true, value: x.date })), campo('Hora', h('input', { type: 'time', name: 'time', value: x.time || '' }), 'Opcional.'), campo('Tipo', escolha({ out: 'Saída', in: 'Entrada' }, dir, { name: 'dir' }))), campo('Descrição', h('input', { name: 'desc', required: true, maxlength: 200, value: x.desc })), h('div', { class: 'grade' }, campo('Valor', h('input', { name: 'v', required: true, inputmode: 'decimal', value: (Math.abs(x.amount) / 100).toFixed(2).replace('.', ',') })), campo('Centro de custo', h('select', { name: 'cat' }, opcoes(st, x.cat)))), h('p', { class: 'mudo peq' }, `${DC.ORIGENS[DC.origem(x)]}${x.account && x.account !== 'Manual' ? `, ${x.account}` : ''}.`), alimentaPainel(app, x), h('div', null, excluir)), { onOk: f => {
    const v = parseMoney(f.get('v')); if (!(v > 0)) throw new Error('Informe um valor maior que zero, como 45,90.');
    if (!mesmo(app, st) || !st.tx.includes(x)) throw new Error('Este lançamento não existe mais. Feche e abra de novo.');
    const cat = f.get('cat'), mudouCat = cat !== x.cat;
    Object.assign(x, { date: f.get('date'), desc: f.get('desc').trim(), amount: f.get('dir') === 'in' ? v : -v, review: false });
    const time = DC.horaValida(f.get('time')); if (time) x.time = time; else delete x.time;
    const n = mudouCat ? F.recategorize(st, x.id, cat) : 0; app.mes = x.date.slice(0, 7); app.salvar(); vibra();
    toast(n ? `Salvo, junto com ${plural(n, 'lançamento parecido', 'lançamentos parecidos')}.` : 'Lançamento salvo.');
  } });
}
/** "Este lançamento alimenta": caixinha, despesa do ano, viagem, carro, empréstimo, plano e conta a vencer ligados a ele. Só leitura. */
const ICONE_LIGA = { caixinha: 'caixa', anuais: 'agenda', viagem: 'mala2', carro: 'carro2', emprestimo: 'pessoas', auto: 'repete', conta: 'aviso', plano: 'alvo' };
export function alimentaPainel(app, x) {
  const s = app.state, ym = x.date.slice(0, 7), met = P.metodoAtual(s), g = P.METODOS[met] && x.amount < 0 ? P.grupoDe(s, met, x.cat) : null;
  const grupo = g && (P.grupos(s, met) || []).find(q => (q.id ?? q[0]) === g), nome = grupo ? grupo.nome || grupo[1] : null;
  const ls = ligacoes(s, x, { grupo: nome, metodo: P.METODOS[met]?.nome || '', nomeMes: mesNome(ym).split(' ')[0].toLowerCase() });
  if (!ls.length) return null;
  const abre = (tela, params) => () => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); app.ir(tela, params); };
  return h('section', { class: 'alimenta', 'aria-labelledby': 'alimenta-t' }, h('h3', { id: 'alimenta-t', class: 'olho-ouro' }, 'Este lançamento alimenta'),
    h('ul', null, ls.map(l => h('li', null, h('span', { class: 'ic-tom', 'data-tom': l.tom }, icone(ICONE_LIGA[l.tipo] || 'ligado')), h('span', { class: 'linha-txt' }, h('b', null, l.titulo), h('span', { class: 'mudo peq' }, l.texto)), h('button', { type: 'button', class: 'bt txt', 'aria-label': `Abrir ${l.titulo}`, onclick: abre(l.tela, l.params) }, 'Abrir')))),
    h('p', { class: 'mudo peq' }, 'Mudou a categoria ou o valor? Plano, caixinhas e relatório se ajustam sozinhos.'));
}
const hoje = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };

/* ---------- Importar ---------- */
let fila = [];
// PDF com senha esperando a senha: só na memória desta tela, apagado ao abrir ou descartar. A senha nunca é guardada.
let senhaPDF = [];
const PDF_DICA = new Set(['sem-texto', 'sem-lancamentos', 'cripto', 'ilegivel']);
async function receber(app, files) {
  const erros = []; let dica = false;
  for (const f of files) { let bytes = null; try { bytes = new Uint8Array(await f.arrayBuffer()); for (const r of await readFile(f.name, bytes)) fila.push({ ...r, file: f.name }); } catch (e) {
    if (e.codigo === 'senha') { senhaPDF.push({ nome: f.name, bytes }); continue; }
    erros.push(`${f.name}: ${e.message}`); dica ||= PDF_DICA.has(e.codigo);
  } }
  senhaPDF.dono = app.session; app.params.erros = erros; app.params.dicaPDF = dica; app.tela();
}
const comoExportar = app => EXTRAS.bancos && h('button', { type: 'button', class: 'bt', id: 'ir-bancos', onclick: () => app.ir('bancos') }, 'Como exportar o extrato do meu banco');
/** Pede a senha do PDF. Ela vai direto para a leitura e some: não fica no estado, no armazenamento nem nesta tela. */
function pedeSenha(app, p) {
  const inp = h('input', { type: 'password', id: 'pdf-senha', name: 'senha', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', required: true, autofocus: true, maxlength: 128 });
  const bt = h('button', { class: 'bt pri', id: 'pdf-abrir' }, 'Abrir PDF'), larga = () => { senhaPDF.shift(); p.bytes = null; };
  return h('form', { class: 'folha pilha', id: 'pdf-senha-form', onsubmit: async e => {
    e.preventDefault(); let senha = inp.value; inp.value = ''; bt.disabled = true; bt.textContent = 'Abrindo…';
    try { const rs = await readFile(p.nome, p.bytes, { senha }); senha = ''; larga(); for (const r of rs) fila.push({ ...r, file: p.nome }); }
    catch (x) { senha = ''; if (x.codigo === 'senha' || x.codigo === 'senha-errada') p.errou = (p.errou || 0) + 1; else { larga(); app.params.erros = [...(app.params.erros || []), `${p.nome}: ${x.message}`]; app.params.dicaPDF ||= PDF_DICA.has(x.codigo); } }
    app.tela();
  } },
  h('h2', null, `Este PDF tem senha: ${p.nome}`),
  h('p', null, 'Digite a senha que o banco usa para abrir a fatura ou o extrato. Muitos bancos usam os primeiros dígitos do CPF; a regra costuma vir no e-mail ou na mensagem que trouxe o arquivo.'),
  p.errou > 0 && h('p', { class: 'nota erro', role: 'alert' }, `A senha não abriu o PDF${p.errou > 1 ? ` (${p.errou} tentativas)` : ''}. Confira maiúsculas, pontos e quantos dígitos o banco pede.`),
  campo('Senha do PDF', inp, 'A senha fica só neste aparelho e não é guardada: serve apenas para abrir este arquivo agora.'),
  h('div', { class: 'linha' }, bt, h('button', { type: 'button', class: 'bt txt', onclick: () => { larga(); app.tela(); } }, 'Descartar arquivo')));
}
/** O que a leitura do PDF achou e o que deixou de fora (totais, pagamentos, saldo). */
function resumoPDF(r) {
  const p = r.pdf; if (!p) return null;
  const nomes = { total: 'total ou subtotal', pagamento: 'pagamento da fatura anterior', saldo: 'saldo', resumo: 'resumo da fatura' };
  return h('div', { class: 'pilha j', id: 'pdf-resumo' },
    h('p', { class: 'nota' }, `Li ${p.paginas === 1 ? '1 página' : `${p.paginas} páginas`} do PDF${p.cifrado ? ' (aberto com senha)' : ''} e achei ${plural(p.lancamentos, 'lançamento', 'lançamentos')}. Confira as linhas abaixo antes de importar: cada banco monta o PDF de um jeito.`),
    p.total !== null && p.total !== undefined && (p.total === p.soma ? h('p', { class: 'nota' }, `A soma dos lançamentos confere com o total da fatura, ${brl(p.total)}.`) : h('p', { class: 'nota aviso' }, `A soma dos lançamentos (${brl(p.soma)}) é diferente do total que aparece no PDF (${brl(p.total)}). Pode ser saldo anterior, encargos ou alguma linha que não consegui ler. Confira com a fatura.`)),
    p.semSinal && h('p', { class: 'nota aviso' }, 'O PDF não mostra se cada valor é entrada ou saída. Considerei entrada só o que parece crédito (salário, depósito, recebido) e saída o resto. Confira.'),
    p.ignorados.length > 0 && h('details', null, h('summary', null, `Deixei de fora ${plural(p.ignorados.length, 'linha de resumo', 'linhas de resumo')} (totais, pagamento da fatura anterior, saldo)`),
      h('ul', { class: 'mudo peq' }, p.ignorados.slice(0, 30).map(i => h('li', null, `${i.texto} (${nomes[i.motivo] || i.motivo})`)))));
}
function importar(app, t) {
  const s = app.state, dono = app.session;
  if (fila.length && fila.dono && fila.dono !== dono) fila = [];
  if (senhaPDF.length && senhaPDF.dono !== dono) senhaPDF = [];
  fila.dono = dono;
  if (senhaPDF.length) return [cab(t), pedeSenha(app, senhaPDF[0])];
  if (fila.length) return [cab(t), fila[0].kind === 'mapear' ? mapear(app, fila[0]) : fila[0].kind === 'carteira' ? revisarCarteira(app, fila[0]) : revisarExtrato(app, fila[0])];
  const toque = matchMedia('(pointer: coarse)').matches; // celular: não há como arrastar arquivos
  const inp = h('input', { type: 'file', id: 'arquivo', class: 'vh', multiple: true, accept: '.ofx,.qfx,.csv,.txt,.xlsx,.xls,.html,.htm,.pdf,application/pdf,text/csv,text/html,application/vnd.ms-excel,text/plain,application/x-ofx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/octet-stream', onchange: e => receber(app, [...e.target.files]) });
  const z = h('div', { class: 'solta', ondragover: e => { e.preventDefault(); z.classList.add('sobre'); }, ondragleave: () => z.classList.remove('sobre'), ondrop: e => { e.preventDefault(); receber(app, [...e.dataTransfer.files]); } }, h('h2', null, toque ? 'Escolha os arquivos' : 'Solte os arquivos aqui'), h('p', { class: 'mudo' }, `Extrato ou fatura em OFX, CSV, Excel ou PDF (também com senha), e carteira na planilha de Posição da B3. Até 10 MB cada.${toque ? ' Os arquivos baixados do banco costumam ficar na pasta Downloads.' : ''}`), h('button', { class: 'bt pri', onclick: () => inp.click() }, 'Escolher arquivos'), inp, h('p', { class: 'peq mudo' }, 'A leitura acontece neste aparelho. O arquivo original não é enviado nem guardado.'));
  return [cab(t), demoAviso(app), h('div', { class: 'pilha' }, app.params.erros?.map(e => h('p', { class: 'nota erro', role: 'alert' }, e)),
    app.params.dicaPDF && h('div', { class: 'nota aviso pilha j', id: 'pdf-dica' }, h('p', { style: { margin: 0 } }, 'O PDF não deu certo. OFX e CSV funcionam melhor: quase todo banco oferece um deles no app ou no site, na tela do extrato ou da fatura.'), h('div', null, comoExportar(app))), z,
    verDetalhes('importar-onde', 'Onde encontrar os arquivos no banco e na B3', folha(null, h('div', { class: 'estudo' }, [['Extrato do banco', 'No aplicativo ou internet banking, abra o extrato e procure exportar, compartilhar ou salvar como OFX. Se não houver, use Excel (XLS ou XLSX), CSV ou o PDF do extrato.'], ['Fatura do cartão', 'Exporte em OFX ou CSV, ou importe o PDF da fatura, mesmo com senha. Sem ela, o app só enxerga o pagamento da fatura, não os gastos.'], ['Carteira de investimentos', 'Em investidor.b3.com.br, baixe o relatório de Posição em Excel. O que não está na B3 entra pela tela Carteira.']].map(([a, b]) => h('div', null, h('h3', null, a), h('p', { class: 'mudo' }, b)))), h('p', { class: 'mudo peq' }, 'PDF: a Gaveta lê o texto do arquivo neste aparelho. PDF que é foto ou digitalização não tem texto e não dá para ler. Se o PDF tiver senha, o app pede na hora e não guarda.'), comoExportar(app))),
    s.imports.length > 0 && verDetalhes('importar-historico', `Ver os arquivos já importados (${s.imports.length})`, folha('Arquivos importados', h('div', { class: 'rola' }, h('table', null, h('thead', null, h('tr', null, ['Arquivo', 'Conta', 'Itens', ''].map((c, i) => h('th', { class: i > 1 ? 'num' : null }, c)))), h('tbody', null, [...s.imports].reverse().map(i => h('tr', null, h('td', { class: 'desc' }, i.file, h('small', null, new Date(i.at).toLocaleDateString('pt-BR'))), h('td', null, i.kind === 'carteira' ? 'Carteira' : i.account), h('td', { class: 'num' }, i.count), h('td', { class: 'num' }, i.kind === 'extrato' && h('button', { class: 'bt txt perigo', onclick: async () => { if (await confirmar('Desfazer importação', `Isso remove ${plural(s.tx.filter(x => x.importId === i.id).length, 'lançamento', 'lançamentos')} de ${i.file}.`, 'Desfazer importação')) { s.tx = s.tx.filter(x => x.importId !== i.id); s.imports = s.imports.filter(x => x !== i); app.salvar(); toast('Importação desfeita.'); } } }, 'Desfazer'))))))))))].filter(Boolean);
}
const pular = app => h('button', { type: 'button', class: 'bt txt', onclick: () => { fila.shift(); app.tela(); } }, 'Descartar arquivo');

function mapear(app, r) {
  const cols = r.rows.reduce((m, x) => Math.max(m, x.length), 0), hi = r.guess?.header ?? 0, o = Object.fromEntries(Array.from({ length: cols }, (_, i) => [i, `${i + 1}. ${r.rows[hi][i] || 'sem título'}`])), op = { '': 'Não tem', ...o }, err = h('div', { role: 'alert' });
  return h('form', { class: 'folha pilha', onsubmit: e => { e.preventDefault(); const f = new FormData(e.target), n = k => f.get(k) === '' ? undefined : +f.get(k); const st = csvToStatement(r.rows, { header: +f.get('header') - 1, date: n('date'), desc: [n('desc')], amount: n('amount'), balance: n('balance'), invert: f.has('inv'), type: f.get('type'), account: '' }); if (!st.tx.length) { err.replaceChildren(h('p', { class: 'nota erro' }, 'Nenhuma linha tem data e valor nessas colunas. Confira a escolha.')); return; } fila[0] = { ...st, file: r.file }; app.tela(); } },
    h('h2', null, `Mostre as colunas de ${r.file}`), h('p', { class: 'mudo' }, 'Não reconheci o formato deste banco. Indique onde está cada informação.'),
    h('div', { class: 'rola' }, h('table', null, h('tbody', null, r.rows.slice(hi, hi + 4).map(x => h('tr', null, Array.from({ length: cols }, (_, i) => h('td', null, x[i] || ''))))))),
    h('div', { class: 'grade' }, campo('Data', escolha(o, r.guess?.date ?? 0, { name: 'date' })), campo('Descrição', escolha(o, r.guess?.desc[0] ?? Math.min(1, cols - 1), { name: 'desc' })), campo('Valor', escolha(o, r.guess?.amount ?? cols - 1, { name: 'amount' })), campo('Saldo', escolha(op, r.guess?.balance ?? '', { name: 'balance' })), campo('Linha do título', h('input', { type: 'number', name: 'header', min: 0, max: 30, value: hi + 1 }), 'Use 0 se não houver título'), campo('Tipo', escolha({ conta: 'Conta', cartao: 'Cartão de crédito' }, 'conta', { name: 'type' }))),
    h('label', { class: 'marca-linha' }, h('input', { type: 'checkbox', name: 'inv' }), 'Os gastos aparecem com valor positivo neste arquivo'), err, h('div', { class: 'linha' }, h('button', { class: 'bt pri' }, 'Continuar'), pular(app)));
}

function revisarExtrato(app, r) {
  const s = app.state, conhecida = r.ext && s.accounts.find(a => a.ext === r.ext)?.name; let conta = conhecida || r.account || 'Conta principal', tipo = r.type;
  const editados = new Map(), escolhidos = new Map(), respostas = new Map(), ids = r.tx.map(() => uid()), res = h('div', { class: 'pilha j' }), corpo = h('tbody'), bt = h('button', { class: 'bt pri', id: 'confirma' }); let rows = [];
  const calc = () => {
    rows = F.markDuplicates(s, conta, r.tx).map((x, i) => ({ ...x, i, id: ids[i], ...F.classify(x.desc, x.amount, s.rules), ...(editados.has(i) && { cat: editados.get(i), review: false }) }));
    F.parecidosNaImportacao(s, conta, rows).forEach((p, k) => { rows[k].par = p; });
  };
  const usa = x => escolhidos.get(x.i) ?? !x.dup;
  const pendentes = () => rows.filter(x => usa(x) && x.par && !respostas.has(x.i));
  const total = () => {
    const u = rows.filter(usa), dup = rows.filter(x => x.dup).length, rev = u.filter(x => x.review).length, ck = F.checkBalance(s, conta, rows.map(x => ({ ...x, dup: !usa(x) })), r.balance ?? null, r.balanceDate);
    const qs = u.filter(x => x.par), falta = pendentes().length, entra = u.filter(x => respostas.get(x.i) !== 'existente').length;
    res.replaceChildren(...[h('dl', { class: 'trio' }, [['Entradas', brl(u.filter(x => x.amount > 0).reduce((a, x) => a + x.amount, 0))], ['Saídas', brl(-u.filter(x => x.amount < 0).reduce((a, x) => a + x.amount, 0))], ['Período', r.tx.length ? `${dia(r.tx.reduce((a, x) => x.date < a ? x.date : a, '9'))} a ${dia(r.tx.reduce((a, x) => x.date > a ? x.date : a, ''))}` : 'vazio']].map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b)))),
      dup > 0 && h('p', { class: 'nota' }, `${plural(dup, 'lançamento já importado foi desmarcado', 'lançamentos já importados foram desmarcados')}.`),
      qs.length > 0 && h('div', { class: 'nota aviso pilha j' }, h('p', { style: { margin: 0 } }, `${plural(qs.length, 'lançamento deste arquivo parece', 'lançamentos deste arquivo parecem')} já ter sido lançado na mão, falando, colado ou pelo lançamento automático. Para cada um, diga se é o mesmo gasto (fica um só) ou outro gasto. ${falta ? `Faltam ${plural(falta, 'resposta', 'respostas')}.` : 'Tudo respondido.'}`),
        falta > 0 && h('div', null, h('button', { type: 'button', class: 'bt', id: 'dup-todos', onclick: () => { for (const x of pendentes()) respostas.set(x.i, 'novo'); desenha(); } }, falta === 1 ? 'É o mesmo: ficar com o do extrato' : 'Para todos: é o mesmo, ficar com o do extrato'))),
      rev > 0 && h('p', { class: 'nota aviso' }, `${plural(rev, 'lançamento não foi reconhecido', 'lançamentos não foram reconhecidos')}. Você pode corrigir agora ou depois.`),
      r.bad > 0 && h('p', { class: 'nota aviso' }, `${plural(r.bad, 'linha sem data ou valor válido foi ignorada', 'linhas sem data ou valor válido foram ignoradas')}.`),
      r.runningOk === true && h('p', { class: 'nota' }, 'Saldo conferido: cada linha do arquivo bate com a anterior.'), r.runningOk === false && h('p', { class: 'nota aviso' }, 'A coluna de saldo não acompanha os lançamentos. Pode faltar alguma linha no arquivo.'),
      ck && (ck.diff === 0 ? h('p', { class: 'nota' }, 'Saldo conferido com a importação anterior.') : h('p', { class: 'nota aviso' }, `Diferença de ${brl(ck.diff)} em relação à importação anterior. Pode faltar um período entre os dois arquivos.`))].filter(Boolean));
    bt.textContent = falta ? `Responda ${plural(falta, 'pergunta', 'perguntas')} sobre repetidos` : entra ? `Importar ${plural(entra, 'lançamento', 'lançamentos')}` : u.length ? 'Confirmar' : 'Nada para importar'; bt.disabled = !u.length || falta > 0;
  };
  // Pergunta embaixo da linha que parece o mesmo que algo lançado na mão.
  const pergunta = x => {
    const ex = x.par.tx, resp = respostas.get(x.i) || '';
    const sel = h('select', { class: 'dup-sel', 'aria-label': `É o mesmo que ${ex.desc}?`, id: 'dup-q-' + x.i, value: resp, onchange: e => { if (e.target.value) respostas.set(x.i, e.target.value); else respostas.delete(x.i); e.target.closest('.dup-q').classList.toggle('respondida', !!e.target.value); total(); } },
      h('option', { value: '' }, 'Escolha o que fazer…'), h('option', { value: 'novo' }, 'É o mesmo: ficar com o do extrato (recomendado)'), h('option', { value: 'existente' }, 'É o mesmo: ficar com o que já estava'), h('option', { value: 'ambos' }, 'São diferentes: importar e manter os dois'));
    return h('tr', { class: 'dup-linha' }, h('td', { colspan: 4 }, h('div', { class: 'dup-q' + (resp ? ' respondida' : '') },
      h('p', null, h('strong', null, `${DC.NIVEIS[x.par.nivel]}: `), `"${ex.desc}", ${DC.ORIGENS[DC.origem(ex)].toLowerCase()}, ${Dup.quando(ex)}, ${brl(ex.amount)}, ${Dup.conta(ex)}.`),
      h('p', { class: 'mudo peq' }, Dup.motivosFrase(x.par.motivos), ' Se for o mesmo e ficar o do extrato, a hora e o centro de custo que você escolheu passam para ele.'), sel)));
  };
  const desenha = () => { calc(); corpo.replaceChildren(...rows.flatMap(x => [h('tr', { class: x.dup ? 'dup' : x.review ? 'rev' : null }, h('td', null, h('input', { type: 'checkbox', checked: usa(x), 'aria-label': `Importar ${x.desc}`, onchange: e => { escolhidos.set(x.i, e.target.checked); desenha(); } })), h('td', { class: 'desc' }, x.desc, h('small', null, dia(x.date), x.time && ` às ${x.time}`, x.dup && ', já importado')), h('td', { class: 'num ' + (x.amount > 0 ? 'pos' : '') }, brl(x.amount)), h('td', { class: 'larga' }, h('select', { 'aria-label': `Centro de custo de ${x.desc}`, onchange: e => { editados.set(x.i, e.target.value); x.cat = e.target.value; x.review = false; e.target.closest('tr').className = ''; total(); } }, opcoes(s, x.cat)))), usa(x) && x.par && pergunta(x)].filter(Boolean))); total(); };
  bt.addEventListener('click', () => {
    if (pendentes().length) return;
    const u = rows.filter(usa), imp = u.filter(x => respostas.get(x.i) !== 'existente');
    F.commitStatement(s, { ...r, account: conta, type: tipo }, imp, r.file);
    for (const x of imp) if (editados.has(x.i)) F.recategorize(s, x.id, editados.get(x.i));
    let n = 0;
    for (const x of u) {
      const resp = x.par && respostas.get(x.i), ex = resp && s.tx.find(t => t.id === x.par.tx.id); if (!ex) continue;
      if (resp === 'ambos') DC.marcaDiferentes(s, x.id, ex.id);
      else if (resp === 'novo') { const novo = s.tx.find(t => t.id === x.id); if (novo) { DC.mantemUm(s, novo, ex); n++; } }
      else { DC.mantemUm(s, ex, { id: x.id, date: x.date, ...(x.time && { time: x.time }), desc: x.desc, amount: x.amount, cat: x.cat, account: conta, fitid: x.fitid || '', importId: '', review: x.review, manual: false, src: 'extrato' }); n++; }
    }
    app.mes = u.reduce((a, x) => x.date > a ? x.date : a, '').slice(0, 7); fila.shift(); app.salvar();
    toast(`${plural(imp.length, 'lançamento importado', 'lançamentos importados')}.${n ? ` ${plural(n, 'repetido resolvido', 'repetidos resolvidos')}: ficou um de cada. O que saiu está em Revisar duplicados, em Apagados recentemente.` : ''}`); if (!fila.length) app.ir('visao');
  });
  desenha();
  return h('div', { class: 'pilha' }, folha(`Revise antes de importar: ${r.file}`, h('div', { class: 'grade' }, campo('Nome da conta', h('input', { value: conta, maxlength: 60, list: 'contas', onchange: e => { conta = e.target.value.trim() || 'Conta principal'; escolhidos.clear(); desenha(); } }), 'Use sempre o mesmo nome para o app reconhecer repetidos'), campo('Tipo', escolha({ conta: 'Conta', cartao: 'Cartão de crédito' }, tipo, { onchange: e => { tipo = e.target.value; } })), h('datalist', { id: 'contas' }, s.accounts.map(a => h('option', { value: a.name })))), resumoPDF(r), res, h('div', { class: 'linha' }, bt, pular(app))),
    folha(null, h('table', { class: 'empilha sel' }, h('thead', null, h('tr', null, h('th', null, h('span', { class: 'vh' }, 'Importar')), h('th', null, 'Lançamento'), h('th', { class: 'num' }, 'Valor'), h('th', null, 'Centro de custo'))), corpo)));
}
function revisarCarteira(app, r) {
  const b3 = r.format === 'Posição B3', antigos = b3 ? app.state.assets.filter(a => a.source === 'b3').length : 0;
  return h('form', { class: 'folha pilha', onsubmit: e => { e.preventDefault(); F.commitAssets(app.state, r.assets, new FormData(e.target).get('ref'), r.file, b3); fila.shift(); app.salvar(); toast(`${plural(r.assets.length, 'investimento importado', 'investimentos importados')}.`); if (!fila.length) app.ir('carteira'); } },
    h('h2', null, `Revise a carteira: ${r.file}`), h('p', null, `${plural(r.assets.length, 'investimento', 'investimentos')}, total de ${brl(r.assets.reduce((a, x) => a + x.value, 0))}.`), antigos > 0 && h('p', { class: 'nota aviso' }, `Esta posição substitui ${plural(antigos, 'investimento importado', 'investimentos importados')} antes da B3. O que você cadastrou à mão continua.`), r.noValue > 0 && h('p', { class: 'nota aviso' }, `${plural(r.noValue, 'linha sem valor foi ignorada', 'linhas sem valor foram ignoradas')}.`),
    h('div', { style: { maxWidth: '220px' } }, campo('Data da posição', h('input', { type: 'date', name: 'ref', required: true, value: hoje() }))), h('div', { class: 'rola' }, h('table', null, h('thead', null, h('tr', null, h('th', null, 'Investimento'), h('th', null, 'Classe'), h('th', { class: 'num' }, 'Valor'))), h('tbody', null, r.assets.map(a => h('tr', null, h('td', { class: 'desc' }, a.name, h('small', null, a.inst)), h('td', null, escolha(CLASSES, a.cls, { 'aria-label': `Classe de ${a.name}`, onchange: e => { a.cls = e.target.value; } })), h('td', { class: 'num' }, brl(a.value))))))),
    h('div', { class: 'linha' }, h('button', { class: 'bt pri', disabled: !r.assets.length }, 'Importar carteira'), pular(app)));
}

/* ---------- Centros de custo ---------- */
/** `nav`: os modos da tela Lançamentos, quando aberta como modo Por centro (aí cada centro tem Ver lançamentos). */
function centros(app, t, nav) {
  const s = app.state, sm = F.summary(s, app.mes), nome = (c, titulo, ok) => janela(titulo, campo('Nome', h('input', { name: 'n', required: true, maxlength: 40, value: c?.name || '' })), { ok, onOk: f => { const n = f.get('n').trim(); if (!n) throw new Error('Informe um nome.'); if ([...s.centers, ...SPECIAL].some(x => x !== c && plain(x.name) === plain(n))) throw new Error('Já existe um centro de custo com esse nome.'); if (c) c.name = n; else s.centers.push({ id: uid(), name: n }); app.salvar(); toast(c ? 'Nome alterado.' : 'Centro de custo criado.'); } });
  const exclui = async c => { const n = s.tx.filter(x => x.cat === c.id).length; if (await confirmar(`Excluir ${c.name}`, n ? `${plural(n, 'lançamento passa', 'lançamentos passam')} para Outros, marcado${n > 1 ? 's' : ''} para revisão.` : 'Nenhum lançamento usa este centro de custo.', 'Excluir')) { for (const x of s.tx) if (x.cat === c.id) { x.cat = 'outros'; x.review = true; } s.rules = s.rules.filter(r => r.cat !== c.id); s.centers = s.centers.filter(x => x !== c); app.salvar(); toast('Centro de custo excluído.'); } };
  const novoBt = () => nome(null, 'Novo centro de custo', 'Criar'), maior = s.centers.map(c => [c, sm.byCenter[c.id] || 0]).sort((a, b) => b[1] - a[1])[0];
  // Com lançamentos: o total do mês no topo e o centro que mais pesou. Sem lançamentos, a tela continua só com a tabela.
  const topo = s.tx.length > 0 && resumoTela({ rotulo: `Total de gastos em ${mesNome(app.mes).split(' ')[0].toLowerCase()}`, valor: brl(sm.spend),
    frase: maior && maior[1] > 0 ? `O centro que mais pesou foi ${maior[0].name}: ${brl(maior[1])}, ${pct(maior[1] / sm.spend * 100)} dos gastos.` : 'Nenhum gasto neste mês.', acoes: [['Novo centro de custo', novoBt, 'pri']] });
  const verLanc = c => nav && h('button', { class: 'bt txt', 'aria-label': `Ver lançamentos de ${c.name}`, onclick: () => { app.filtro = c.id; app.ir('lancamentos', { modo: 'lista' }); } }, 'Ver lançamentos');
  return [cab(t, s.tx.length && seletorMes(app), !topo && h('button', { class: 'bt pri', onclick: novoBt }, 'Novo centro de custo')), nav, demoAviso(app), topo, h('div', { class: 'pilha' }, folha(app.mes ? `Gastos em ${mesNome(app.mes).toLowerCase()}` : 'Seus centros de custo', h('table', { class: 'empilha' }, h('thead', null, h('tr', null, h('th', null, 'Centro'), h('th', { class: 'num' }, 'Valor'), h('th', { class: 'num' }, 'Parte'), h('th', null, h('span', { class: 'vh' }, 'Ações')))), h('tbody', null, s.centers.map(c => h('tr', null, h('td', null, c.name), h('td', { class: 'num' }, brl(sm.byCenter[c.id] || 0)), h('td', { class: 'num parte' }, sm.spend > 0 ? pct((sm.byCenter[c.id] || 0) / sm.spend * 100) : '0%'), h('td', { class: 'num acao' }, verLanc(c), h('button', { class: 'bt txt', 'aria-label': `Renomear ${c.name}`, onclick: () => nome(c, 'Renomear centro de custo', 'Salvar') }, 'Renomear'), c.id !== 'outros' && h('button', { class: 'bt txt perigo', 'aria-label': `Excluir ${c.name}`, onclick: () => exclui(c) }, 'Excluir')))), h('tr', null, h('td', null, h('strong', null, 'Total')), h('td', { class: 'num' }, h('strong', null, brl(sm.spend))), h('td'), h('td'))))),
    verDetalhes('centros-regras', `Ver as regras aprendidas (${s.rules.length})`, folha('Regras aprendidas', h('p', { class: 'mudo' }, 'Cada correção que você faz em Lançamentos vira uma regra para as próximas importações.'), s.rules.length ? h('ul', { class: 'pilha j' }, s.rules.map(r => h('li', { class: 'linha' }, h('span', null, `“${r.key}” ${r.dir === 'in' ? '(entrada)' : ''} vai para ${nomeCentro(s, r.cat)}`), h('button', { class: 'bt txt perigo empurra', 'aria-label': `Excluir regra ${r.key}`, onclick: () => { s.rules = s.rules.filter(x => x !== r); app.salvar(); toast('Regra excluída. Os lançamentos já corrigidos não mudam.'); } }, 'Excluir')))) : h('p', null, 'Nenhuma regra ainda.'))))].filter(Boolean);
}

/* ---------- Carteira ---------- */
function editarAtivo(app, a) {
  const i = (n, v, p) => h('input', { name: n, value: v || '', maxlength: 120, ...p });
  return janela(a ? 'Editar investimento' : 'Adicionar investimento', h('div', { class: 'pilha' }, campo('Nome', i('name', a?.name, { required: true, placeholder: 'Ex.: LCA Banco X' }), 'Comece por CDB, LCI, LCA, CRI ou CRA quando for o caso, para o app aplicar a regra de imposto e FGC'), h('div', { class: 'grade' }, campo('Classe', escolha(CLASSES, a?.cls || 'posfixado', { name: 'cls' })), campo('Valor atual', i('v', a ? (a.value / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '', { required: true, inputmode: 'decimal', placeholder: '0,00' })), campo('Banco ou emissor', i('issuer', a?.issuer)), campo('Corretora', i('inst', a?.inst)), campo('Emissão', i('issue', a?.issue, { type: 'date' })), campo('Vencimento', i('mat', a?.maturity, { type: 'date' }))), h('label', { class: 'marca-linha' }, h('input', { type: 'checkbox', name: 'liq', checked: !!a?.liquid }), 'Posso resgatar a qualquer dia sem perda relevante (conta como reserva)')), { ok: a ? 'Salvar' : 'Adicionar', onOk: f => {
    const v = parseMoney(f.get('v')); if (!(v > 0)) throw new Error('Informe um valor maior que zero, como 1.500,00.');
    const n = { name: f.get('name').trim(), cls: f.get('cls'), value: v, issuer: f.get('issuer').trim(), inst: f.get('inst').trim(), issue: f.get('issue'), maturity: f.get('mat'), liquid: f.has('liq') };
    if (a) Object.assign(a, n); else app.state.assets.push({ ...n, id: uid(), source: 'manual', refDate: hoje() }); app.salvar(); toast(a ? 'Investimento salvo.' : 'Investimento adicionado.');
  } });
}
function carteira(app, t) {
  const s = app.state, add = c => h('button', { class: 'bt ' + c, onclick: () => editarAtivo(app) }, 'Adicionar investimento');
  if (!s.assets.length) return [cab(t), demoAviso(app), folha(null, h('div', { class: 'vazio' }, h('h2', null, 'Traga sua carteira'), h('p', null, 'Baixe o relatório de Posição em investidor.b3.com.br e importe aqui. Para o que não está na B3, preencha a planilha modelo ou cadastre um a um.'), h('div', { class: 'linha' }, irBt(app, 'importar', 'Importar arquivo', 'pri'), add(''), h('a', { class: 'bt', href: 'exemplos/carteira-modelo.csv', download: 'carteira-modelo.csv' }, 'Baixar planilha modelo'))))].filter(Boolean);
  const p = R.portfolio(s.assets), top = p.issuers[0], fgc = p.issuers.filter(i => i.fgc > R.FGC_LIMIT);
  // Topo: o total investido. Acima do FGC é aviso para agir agora e fica à vista; composição e concentração ficam em "Ver detalhes".
  const topo = resumoTela({ rotulo: 'Total investido', valor: brl(p.total), tom: fgc.length ? 'acc' : null,
    frase: `${plural(s.assets.length, 'investimento', 'investimentos')}. ${brl(p.liquid)} com liquidez imediata.`, acoes: [['Adicionar investimento', () => editarAtivo(app), 'pri'], ['Importar arquivo', () => app.ir('importar')]] });
  const ordem = [...s.assets].sort((a, b) => b.value - a.value), VER = 5;
  const linhaAtivo = a => h('tr', null, h('td', { class: 'desc' }, a.name, h('small', null, [a.issuer || a.inst, a.maturity && `vence em ${dia(a.maturity)}`, a.liquid && 'liquidez imediata'].filter(Boolean).join(', '))), h('td', { class: 'classe' }, CLASSES[a.cls]), h('td', { class: 'mudo peq larga' }, R.taxNote(a)), h('td', { class: 'num valor' }, brl(a.value)), h('td', { class: 'num acao' }, h('button', { class: 'bt txt', 'aria-label': `Editar ${a.name}`, onclick: () => editarAtivo(app, a) }, 'Editar'), h('button', { class: 'bt txt perigo', 'aria-label': `Excluir ${a.name}`, onclick: async () => { if (await confirmar('Excluir investimento', `${a.name}, ${brl(a.value)}. Isso só remove o registro do app.`, 'Excluir')) { s.assets = s.assets.filter(x => x !== a); app.salvar(); toast('Investimento excluído.'); } } }, 'Excluir')));
  const tabelaAtivos = l => h('div', { class: 'rola' }, h('table', { class: 'empilha' }, h('thead', null, h('tr', null, h('th', null, 'Investimento'), h('th', null, 'Classe'), h('th', null, 'Imposto'), h('th', { class: 'num' }, 'Valor'), h('th', null, h('span', { class: 'vh' }, 'Ações')))), h('tbody', null, l.map(linhaAtivo))));
  const fgcAvisos = fgc.map(i => h('p', { class: 'nota aviso' }, `${i.name}: ${brl(i.fgc)} em CDB, LCI, LCA e similares. O `, termo('fgc', 'FGC'), ' cobre até R$ 250 mil por instituição e por CPF.'));
  return [cab(t), demoAviso(app), topo, h('div', { class: 'pilha' }, fgcAvisos,
    folha('Investimentos', tabelaAtivos(ordem.slice(0, VER)), ordem.length > VER && verDetalhes('carteira-lista', `Ver mais ${plural(ordem.length - VER, 'investimento', 'investimentos')}`, tabelaAtivos(ordem.slice(VER)))),
    verDetalhes('carteira', 'Ver a composição, a liquidez e a concentração', h('div', { class: 'duas' }, folha('Composição', h('p', { class: 'frase' }, brl(p.total)), barras(p.byClass.map(c => ({ nome: c.name, valor: c.pct, texto: pct(c.pct), dica: `${c.name}: ${brl(c.value)}, ${pct(c.pct)}` })), Math.max(...p.byClass.map(c => c.pct)))),
    folha('Liquidez e concentração', h('dl', { class: 'trio' }, h('div', null, h('dt', null, termo('liquidez', 'Liquidez imediata')), h('dd', null, brl(p.liquid))), top && h('div', null, h('dt', null, termo('concentracao', 'Maior emissor')), h('dd', null, `${pct(top.value / p.total * 100)}`))), top && h('p', { class: 'mudo' }, `${top.name}, com ${brl(top.value)}.`), h('p', { class: 'mudo peq' }, 'O cálculo é por nome do emissor. Bancos do mesmo grupo dividem um único limite do FGC.'))))),
avisoInvestimento()].filter(Boolean);
}

/* ---------- Perfil ---------- */
function perfil(app, t) {
  const s = app.state, av = R.evaluate(s.profile?.answers);
  if (av && !app.params.refazer) { const p = R.PROFILES[av.id];
    // Topo: o perfil e a data; a explicação e a pontuação ficam em "Ver detalhes".
    const topo = resumoTela({ rotulo: 'Seu perfil do investidor', valor: p.name, frase: ['Seu ', termo('perfil-investidor', 'perfil'), ` é ${p.name.toLowerCase()}. Respondido em ${dia(s.profile.date)}.`],
      acoes: [['Ver relatório', () => app.ir('relatorio'), 'pri'], ['Refazer questionário', () => { app.params = { refazer: true }; app.tela(); }]] });
    return [cab(t), demoAviso(app), topo, av.limits.length > 0 && h('p', { class: 'nota aviso' }, `A pontuação apontava um perfil mais alto, mas ${av.limits.join(' e ')}.`),
      verDetalhes('perfil', 'Ver a explicação e a pontuação', h('div', { class: 'duas' }, folha(null, h('p', null, p.text), h('p', { class: 'mudo peq' }, 'Refaça uma vez por ano ou quando sua vida financeira mudar.')), folha('Como chegamos aqui', barras(Object.entries(R.AXES).map(([k, [n, w]]) => ({ nome: n, valor: av.axes[k], texto: `${av.axes[k]}`, dica: `${n}: ${av.axes[k]} de 100, peso de ${w * 100}%` })), 100), h('p', { class: 'mudo peq' }, `Pontuação final: ${av.score} de 100. Os três temas seguem a Resolução CVM 30. Pesos, cortes e limites são estimativa interna deste app, não uma regra oficial.`)))), avisoInvestimento('O perfil é uma estimativa do app e não substitui a análise de perfil da sua corretora ou do seu banco.')].filter(Boolean); }
  const err = h('div', { role: 'alert' });
  return [cab(t), h('form', { class: 'pilha', style: { maxWidth: '720px' }, onsubmit: e => { e.preventDefault(); const f = new FormData(e.target), a = Object.fromEntries(R.QUESTIONS.filter(q => f.has(q.id)).map(q => [q.id, +f.get(q.id)])), n = R.QUESTIONS.filter(q => a[q.id] === undefined); if (n.length) { err.replaceChildren(h('p', { class: 'nota erro' }, `Falta responder ${plural(n.length, 'pergunta', 'perguntas')}.`)); document.querySelector(`[name=${n[0].id}]`).focus(); return; } s.profile = { answers: a, date: hoje() }; app.params = {}; app.salvar(); toast('Perfil salvo.'); scrollTo(0, 0); } }, h('p', { class: 'mudo' }, 'São 9 perguntas do ', termo('perfil-investidor', 'perfil do investidor'), '. Responda pensando no conjunto dos seus investimentos.'),
    Object.entries(R.AXES).map(([k, [n]]) => folha(n, R.QUESTIONS.filter(q => q.axis === k).map(q => h('fieldset', null, h('legend', null, q.q), h('div', { class: 'opcoes' }, q.o.map((o, i) => h('label', null, h('input', { type: 'radio', name: q.id, value: i, checked: s.profile?.answers[q.id] === i }), o))))))), err, h('div', { class: 'linha' }, h('button', { class: 'bt pri' }, 'Calcular perfil'), av && h('button', { type: 'button', class: 'bt txt', onclick: () => { app.params = {}; app.tela(); } }, 'Cancelar')))];
}

/* ---------- Relatório ---------- */
const link = (t, u) => h('a', { href: u, target: '_blank', rel: 'noopener noreferrer' }, t);
/** Imprime com tudo aberto: o que estava recolhido em "Ver detalhes" abre só para a impressão e volta a fechar depois. */
function imprimir() {
  const fechados = [...document.querySelectorAll('main details.ver-detalhes:not([open])')]; for (const d of fechados) d.open = true;
  try { print(); } finally { for (const d of fechados) d.open = false; }
}
function relatorio(app, t) {
  const s = app.state, av = R.evaluate(s.profile?.answers), P = av && R.PROFILES[av.id], p = R.portfolio(s.assets), tip = F.typical(s), temTx = s.tx.length > 0, res = tip.spend > 0 ? p.liquid / tip.spend : null, [m1, m2] = R.reserveTarget(s.profile?.answers);
  const faltas = [!temTx && ['o extrato', 'importar'], temTx && tip.months < 3 && [`mais ${plural(3 - tip.months, 'mês', 'meses')} de extrato (há ${tip.months})`, 'importar'], !s.assets.length && ['a carteira', 'carteira'], !av && ['o perfil do investidor', 'perfil']].filter(Boolean);
  if (!temTx && !s.assets.length && !av) return [cab(t), folha(null, h('div', { class: 'vazio' }, h('p', null, 'O relatório junta gastos, carteira e perfil. Comece importando um extrato.'), irBt(app, 'importar', 'Importar extrato', 'pri')))];
  const out = h('div', { class: 'pilha' });
  if (faltas.length) out.append(h('div', { class: 'nota aviso linha' }, h('span', null, `Relatório parcial. Falta ${faltas.map(f => f[0]).join(', ').replace(/, ([^,]*)$/, ' e $1')}.`), h('span', { class: 'linha nao-print' }, irBt(app, faltas[0][1], 'Completar'))));

  const pontos = [];
  if (temTx) pontos.push(tip.surplus > 0 ? `Em um mês típico, sobram ${brl(tip.surplus)}, ou ${pct(tip.income > 0 ? tip.surplus / tip.income * 100 : 0)} da receita.` : `Em um mês típico, não sobra dinheiro: a diferença é de ${brl(tip.surplus)}.`);
  if (res !== null) pontos.push(['A ', termo('reserva-emergencia', 'reserva'), ' com ', termo('liquidez', 'liquidez imediata'), ` cobre ${dec(res)} meses de gastos. A faixa mais citada para a sua renda é de ${m1} a ${m2} meses.`]);
  if (av && s.assets.length) pontos.push(['O ', termo('risco', 'risco'), ` médio da carteira é ${dec(p.risk, 2)}. O teto do perfil ${P.name.toLowerCase()} é ${dec(P.cap)}.`]);
  if (p.issuers[0] && p.issuers[0].value / p.total > 0.3) pontos.push([`${pct(p.issuers[0].value / p.total * 100)} da carteira está em um único `, termo('concentracao', 'emissor'), `: ${p.issuers[0].name}.`]);
  const capBaixa = av && av.id !== 'conservador' && ((res !== null && res < 3) || (temTx && tip.surplus <= 0));
  // Topo: o número principal do relatório e a frase-resumo; os pontos, os gráficos e os dados usados ficam em "Ver detalhes".
  const det = [], fraseTopo = av && s.assets.length ? p.risk <= P.cap ? `Sua carteira está dentro do teto do perfil ${P.name.toLowerCase()}.` : `Sua carteira está acima do teto do perfil ${P.name.toLowerCase()}.` : av ? `Seu perfil é ${P.name.toLowerCase()}.` : temTx ? `Seu gasto típico é de ${brl(tip.spend)} por mês.` : `Sua carteira soma ${brl(p.total)}.`;
  out.append(...[resumoTela(temTx ? { rotulo: 'Saldo de um mês típico', valor: brl(tip.surplus), tom: tip.surplus > 0 ? 'pos' : 'neg', frase: fraseTopo }
    : s.assets.length ? { rotulo: 'Carteira', valor: brl(p.total), frase: fraseTopo } : { rotulo: 'Perfil do investidor', valor: P.name, frase: fraseTopo }),
    capBaixa && h('p', { class: 'nota aviso' }, `Você declarou um perfil ${P.name.toLowerCase()}, mas ${tip.surplus <= 0 ? 'o extrato mostra que não sobra dinheiro no mês' : 'sua reserva cobre menos de 3 meses'}. A capacidade de assumir risco hoje parece menor que a disposição.`)].filter(Boolean));
  det.push(folha('Os pontos principais', h('ul', { class: 'pilha j' }, pontos.map(x => h('li', null, x)))));

  if (temTx) { const per = F.months(s).filter(m => m >= tip.from && m <= tip.to), tot = {}; for (const m of per) { const x = F.summary(s, m); for (const k in x.byCenter) tot[k] = (tot[k] || 0) + x.byCenter[k]; } const n = per.length, med = { byCenter: Object.fromEntries(Object.entries(tot).map(([k, v]) => [k, Math.round(v / n)])) }; med.spend = Object.values(med.byCenter).reduce((a, b) => a + b, 0);
    det.push(h('div', { class: 'duas' }, folha('Gasto médio por centro de custo', gastos(app, med, false), h('p', { class: 'mudo peq' }, `Média mensal de ${mesNome(tip.from).toLowerCase()}${tip.to !== tip.from ? ` a ${mesNome(tip.to).toLowerCase()}` : ''}. Total de ${brl(med.spend)}.`)), folha('Receitas e gastos', colunas(per.map(m => { const x = F.summary(s, m); return { ym: m, a: x.income, b: x.spend }; }), 'Receitas', 'Gastos')))); }

  if (s.assets.length) {
    const fx = av && R.RANGES[av.id], cls = [...new Set([...p.byClass.map(c => c.cls), ...Object.keys(fx || {})])], itens = cls.map(c => { const e = p.byClass.find(x => x.cls === c), v = e?.pct || 0, f = fx?.[c]; return { nome: CLASSES[c], valor: v, faixa: f, texto: pct(v), dica: `${CLASSES[c]}: ${pct(v)}, ${brl(e?.value || 0)}${f ? `\nReferências: ${f[0] === f[1] ? pct(f[0]) : `${dec(f[0])}% a ${dec(f[1])}%`}` : ''}` }; }).sort((a, b) => b.valor - a.valor), fixa = p.byClass.filter(c => ['posfixado', 'prefixado', 'ipca'].includes(c.cls)).reduce((a, c) => a + c.pct, 0);
    det.push(h('div', { class: 'duas' }, folha([termo('risco', 'Risco da carteira'), ' e teto do perfil'], medidor({ risco: p.risk, teto: P?.cap, perfil: P?.name }), h('p', { class: 'mudo peq' }, 'O risco é a média ponderada das classes. As notas por classe são estimativa interna; os tetos de 1,5, 3 e 5 são os da ANBIMA.')),
      folha(av ? 'Sua carteira e carteiras publicadas' : 'Composição da carteira', fx && h('div', { class: 'legenda' }, h('span', null, h('i'), 'Sua carteira'), h('span', null, h('i', { class: 'f' }), `Faixa publicada para o perfil ${P.name.toLowerCase()}`)), barras(itens, Math.max(1, ...itens.map(i => Math.max(i.valor, i.faixa?.[1] || 0)))), av && h('p', null, termo('renda-fixa', 'Renda fixa'), `: ${pct(fixa)} da sua carteira. Referência publicada pela Genial para o perfil: ${R.FIXED_TOTAL[av.id].join('% a ')}%.`), fx && tabela(['Classe', 'Sua carteira', 'Publicado'], itens.map(i => [i.nome, i.texto, i.faixa ? `${dec(i.faixa[0])}% a ${dec(i.faixa[1])}%` : 'sem referência'])), av && h('p', { class: 'mudo peq' }, 'As casas divergem bastante. A faixa mostra o menor e o maior valor encontrados, não uma meta. Fontes: ', R.SOURCES.map(([n, u], i) => [i ? '; ' : '', link(n, u)]), '.'))));
  }
  if (av) { const sc = R.studyClasses(av.id), sim = sc.filter(c => c.fits), nao = sc.filter(c => !c.fits);
    det.push(h('section', { class: 'folha longa pilha' }, h('h2', null, `Classes alinhadas ao perfil ${P.name.toLowerCase()} para estudar`), h('p', { class: 'mudo' }, 'A lista é a mesma para todas as pessoas com este perfil. Ela ajuda a saber o que pesquisar, não o que comprar.'), h('div', { class: 'estudo' }, sim.map(c => h('div', null, h('h3', null, c.name), h('p', null, R.STUDY[c.cls][0]), h('p', { class: 'mudo peq' }, `${R.STUDY[c.cls][1]} Risco estimado: ${dec(c.risk, 2)} de 5.`)))), nao.length > 0 && h('p', { class: 'mudo' }, `Acima do teto quando vistas isoladamente: ${nao.map(c => c.name).join(', ')}. Nas regras do mercado, o que conta costuma ser a média da carteira.`))); }
  det.push(folha('Dados de mercado usados', h('div', { class: 'rola' }, h('table', null, h('tbody', null, R.MARKET.map(([a, b, c, u]) => h('tr', null, h('td', null, termo({ Selic: 'selic', 'IPCA em 12 meses': 'ipca', 'Cobertura do FGC': 'fgc' }[a], a)), h('td', null, h('strong', null, b)), h('td', { class: 'mudo' }, link(c, u))))))), h('p', { class: 'mudo peq' }, `Consultados em ${R.REF_DATE} por meio de buscas. Títulos LCI, LCA, CRI, CRA e LIG emitidos a partir de 01/01/2027 pagam 5% de IR (Lei 15.588/2026). Confira na fonte antes de decidir.`)));
  out.append(verDetalhes('relatorio', 'Ver os pontos, os gráficos e os dados usados', det),
    h('p', { class: 'mudo peq' }, 'Conteúdo informativo e educacional. Não é consultoria nem recomendação de investimento e não considera todas as suas circunstâncias. Este aplicativo não é registrado na CVM. Antes de investir, consulte um profissional autorizado.'));
  return [cab(t, h('button', { class: 'bt pri', onclick: imprimir }, 'Imprimir ou salvar PDF')), h('p', { class: 'so-print mudo' }, `Gerado em ${dia(hoje())}${s.demo ? ', com dados fictícios' : ''}`), demoAviso(app), out].filter(Boolean);
}

/* ---------- Segurança e dados ---------- */
function conta(app, t) {
  const s = app.state, S = app.session, remoto = S.backend.remote, pw = (n, a = 'current-password') => h('input', { type: 'password', name: n, required: true, autocomplete: a, maxlength: 200 });
  const item = (a, b, ...bt) => h('div', { class: 'linha', style: { borderTop: '1px solid var(--linha)', paddingTop: '14px' } }, h('div', { style: { flex: '1 1 300px' } }, h('h3', null, a), h('p', { class: 'mudo' }, b)), bt);
  const csv = v => { v = String(v ?? ''); if (/^[=+\-@\t\r]/.test(v) && !/^-?[\d.,]+$/.test(v)) v = "'" + v; return `"${v.replace(/"/g, '""')}"`; };
  const baixaCsv = () => baixar(`gaveta-lancamentos-${hoje()}.csv`, '\ufeff' + [['Data', 'Descrição', 'Centro de custo', 'Conta', 'Valor'], ...[...s.tx].sort((a, b) => a.date.localeCompare(b.date)).map(x => [dia(x.date), x.desc, nomeCentro(s, x.cat), x.account, (x.amount / 100).toFixed(2).replace('.', ',')])].map(l => l.map(csv).join(';')).join('\r\n'), 'text/csv;charset=utf-8');
  const restaura = async n => { n = normalizeState(n); if (await confirmar('Restaurar cópia', `A cópia tem ${plural(n.tx.length, 'lançamento', 'lançamentos')} e ${plural(n.assets.length, 'investimento', 'investimentos')}. Ela substitui tudo o que está no app agora.`, 'Substituir tudo')) { n.consent = s.consent; S.state = n; app.salvar(); toast('Cópia restaurada.'); } };
  const inp = h('input', { type: 'file', accept: '.json,application/json,application/octet-stream', class: 'vh', 'aria-label': 'Cópia para restaurar', onchange: async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return; let j; try { j = JSON.parse(await f.text()); if (j?.app !== 'prumo' || !(j.state || j.enc || j.cofre)) throw 0; } catch { toast('Este arquivo não é uma cópia da Gaveta.', true); return; }
    if (j.cofre) return abreCofre(j);
    if (!j.enc) return restaura(j.state);
    let aberto; if (await janela('Abrir cópia cifrada', h('div', { class: 'pilha' }, h('p', null, `Cópia feita em ${new Date(j.exportedAt).toLocaleDateString('pt-BR')}. Use a senha que a conta tinha nesse dia.`), campo('Senha da cópia', pw('senha'))), { ok: 'Abrir cópia', onOk: async f2 => { aberto = await openBackup(f2.get('senha'), j); } })) restaura(aberto);
  } });
  const abreCofre = async j => {
    if (S.active) { toast('Esta é uma cópia das finanças pessoais. Troque para Pessoal no alto do menu e tente de novo.', true); return; }
    let aberto; if (await janela('Abrir cópia do cofre', h('div', { class: 'pilha' }, h('p', null, `Cópia de ${new Date(j.exportedAt).toLocaleString('pt-BR')}, da conta ${j.email}. Use a senha que a conta tinha nesse dia ou a chave de recuperação.`), campo('Senha', h('input', { type: 'password', name: 'senha', autocomplete: 'current-password', maxlength: 200 })), h('p', { class: 'mudo peq' }, 'Ou, se não lembrar a senha:'), campo('Chave de recuperação', h('input', { name: 'chave', autocomplete: 'off', spellcheck: 'false', placeholder: 'XXXX-XXXX-…' }))), { ok: 'Abrir cópia', onOk: async f2 => { const ch = String(f2.get('chave') || '').trim(); if (!ch && !f2.get('senha')) throw new Error('Informe a senha ou a chave de recuperação.'); aberto = await openVaultCopy(j, ch ? { recovery: ch } : { password: f2.get('senha') }); } })) restaura(aberto);
  };
  const driveBox = () => {
    if (!Drive.driveConfigurado()) return null;
    const info = h('p', { class: 'mudo' }, 'Carregando…'), auto = h('input', { type: 'checkbox', id: 'drive-auto' });
    (async () => { const d = await Drive.ultimaCopia(S.email); info.textContent = d ? `Última cópia feita neste aparelho em ${d.toLocaleString('pt-BR')}.` : 'Nenhuma cópia feita neste aparelho ainda.'; auto.checked = await Drive.automatico(S.email); })();
    auto.addEventListener('change', () => { Drive.automatico(S.email, auto.checked); toast(auto.checked ? 'Cópia automática ligada.' : 'Cópia automática desligada.'); });
    const libera = async () => { if (!Drive.temAcesso()) await Drive.pedirAcesso(S.email); };
    const agora = async e => { const b = e.currentTarget; b.disabled = true; try { await libera(); await Drive.enviarCopia(await S.vaultCopy()); toast('Cópia gravada no seu Google Drive.'); app.tela(); } catch (x) { toast(x.message, true); } finally { b.disabled = false; } };
    const daDrive = async () => { try { await libera(); abreCofre(await Drive.baixarCopia(S.email)); } catch (x) { toast(x.message, true); } };
    return folha('Cópia no Google Drive', h('p', null, 'Guarda uma cópia cifrada no seu próprio Google Drive. A Gaveta só enxerga os arquivos que ele mesmo criou, e o Google não consegue ler o conteúdo. A cópia abre com a sua senha ou com a chave de recuperação.'), info,
      h('div', { class: 'linha' }, h('button', { class: 'bt pri', onclick: agora }, 'Fazer cópia no Drive agora'), h('button', { class: 'bt', onclick: daDrive }, 'Restaurar do Drive')),
      h('label', { class: 'marca-linha' }, auto, h('span', null, 'Atualizar a cópia sozinho depois das alterações, enquanto o app estiver aberto')),
      h('p', { class: 'mudo peq' }, 'Por segurança, o Google pede um toque para liberar o acesso cada vez que você abre o app. A cópia guarda as finanças pessoais; os grupos compartilhados ficam na nuvem com os outros membros.'));
  };
  const copia = () => janela('Baixar cópia cifrada', h('div', { class: 'pilha' }, h('p', null, 'A cópia sai protegida pela senha atual da conta. Guarde o arquivo fora deste aparelho, como no Google Drive ou no e-mail.'), campo('Senha atual', pw('senha'))), { ok: 'Baixar cópia', onOk: async f => {
    await S.checkPassword(f.get('senha')); s.backupAt = new Date().toISOString(); const b = await sealBackup(f.get('senha'), s);
    baixar(`gaveta-copia-${hoje()}.json`, JSON.stringify(b), 'application/json'); app.salvar(); toast('Cópia baixada. Guarde o arquivo fora deste aparelho.');
  } });
  // Topo: o estado da cópia de segurança; o resto (senha, grupos, Google Drive, excluir a conta e privacidade) fica em "Ver detalhes".
  const lembra = lembreteCopia(app);
  const topo = resumoTela({ rotulo: 'Cópia de segurança', valor: s.backupAt ? `Feita em ${new Date(s.backupAt).toLocaleDateString('pt-BR')}` : 'Nenhuma ainda', tom: s.backupAt && !lembra ? 'pos' : 'acc',
    frase: lembra || (remoto ? 'Os dados ficam cifrados na nuvem e abrem só com a sua senha ou a chave de recuperação.' : 'Os dados ficam cifrados só neste navegador.') });
  return [cab(t), topo, h('div', { class: 'pilha' }, folha(S.active ? `Dados do grupo ${S.spaceName}` : 'Seus dados', item('Cópia de segurança', `A cópia completa sai cifrada com a senha da conta e permite restaurar tudo em qualquer aparelho. ${s.backupAt ? `Última cópia em ${new Date(s.backupAt).toLocaleDateString('pt-BR')}.` : 'Você ainda não fez nenhuma cópia.'} O CSV de lançamentos sai sem criptografia.`, h('button', { class: 'bt pri', onclick: copia }, 'Baixar cópia cifrada'), h('button', { class: 'bt', onclick: baixaCsv }, 'Baixar lançamentos em CSV')), item('Restaurar', 'Carrega uma cópia completa baixada deste app.', h('button', { class: 'bt', onclick: () => inp.click() }, 'Escolher cópia'), inp)),
    verDetalhes('conta', 'Ver senha, grupos, Google Drive e privacidade', folha('Acesso', h('p', null, S.email), h('p', { class: 'nota aviso' }, h('strong', null, 'Se você perder a senha e também a chave de recuperação, ninguém consegue recuperar os seus dados'), ', nem quem administra o app. É o preço de os dados serem cifrados neste aparelho.'),
    item('Senha', 'Trocar a senha não afeta seus dados.', h('button', { class: 'bt', onclick: () => janela('Trocar senha', h('div', { class: 'pilha' }, campo('Senha atual', pw('atual')), campo('Nova senha', pw('nova', 'new-password'), 'Pelo menos 12 caracteres.'), campo('Repita a nova senha', pw('rep', 'new-password'))), { ok: 'Trocar senha', onOk: async f => { if (f.get('nova') !== f.get('rep')) throw new Error('As duas senhas estão diferentes.'); await S.changePassword(f.get('atual'), senhaValida(f.get('nova'), S.email)); toast('Senha trocada.'); } }) }, 'Trocar senha')),
    item('Chave de recuperação', 'Abre seus dados se você esquecer a senha. Gerar outra invalida a anterior. Guarde a chave fora deste aparelho.', h('button', { class: 'bt', onclick: async () => { let k; if (await janela('Gerar nova chave', campo('Senha atual', pw('atual')), { ok: 'Gerar nova chave', onOk: async f => { k = await S.newRecovery(f.get('atual')); } })) mostrarChave(k); } }, 'Gerar nova chave')),
    item('Trava com digital', 'Tranca a tela com a digital, o rosto ou um PIN e, onde der, entra com a digital.', h('button', { class: 'bt', onclick: () => app.ir('trava') }, 'Abrir')),
    item('Notificações', 'Avisos no celular de contas a vencer, fatura, despesas do ano e resumo do mês.', h('button', { class: 'bt', onclick: () => app.ir('notificacoes') }, 'Abrir'))),
    compartilhar(app), driveBox(), folha(null, item('Excluir conta', S.groups.length ? 'Apaga a conta e os seus dados pessoais. Você sai dos grupos, e os dados deles continuam com os outros membros. Não há como desfazer.' : 'Apaga a conta e todos os dados. Não há como desfazer.', h('button', { class: 'bt perigo', onclick: () => janela('Excluir conta e dados', h('div', { class: 'pilha' }, h('p', null, `Isso apaga ${remoto ? 'do servidor ' : ''}o seu login, o cofre com as suas finanças pessoais${remoto ? ', as notificações e a sua participação nos grupos' : ''}. Depois de excluir, nem a chave de recuperação traz os dados de volta.`), h('p', { class: 'mudo peq' }, 'Cópias que você baixou e a cópia no seu Google Drive, se houver, continuam com você; apague-as por lá se quiser.'), h('label', { class: 'marca-linha' }, h('input', { type: 'checkbox', name: 'copia', required: true }), h('span', null, 'Já baixei uma cópia em Baixar cópia cifrada, ou não preciso dos dados.')), campo('Para confirmar, digite APAGAR', h('input', { name: 'conf', required: true, autocomplete: 'off', spellcheck: 'false', autocapitalize: 'characters', maxlength: 20 })), campo('Senha atual', pw('atual'))), { ok: 'Excluir conta', perigo: true, onOk: async f => { if (String(f.get('conf') || '').trim() !== 'APAGAR') throw new Error('Digite APAGAR, em letras maiúsculas, para confirmar.'); await S.checkPassword(f.get('atual')); await S.backend.deleteAccount(); recomecar(); toast('Conta e dados excluídos.'); } }) }, 'Excluir conta'))),
    folha('Como seus dados são protegidos', app.sessaoAte > 0 && h('p', { class: 'mudo peq sessao-ate', id: 'conta-sessao-ate' }, `Sessão até ${new Date(app.sessaoAte).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`), h('ul', { class: 'pilha j' }, ['Extrato, carteira e perfil são cifrados neste aparelho com AES-256 antes de serem gravados.', remoto ? 'O servidor guarda só o conteúdo cifrado, o seu e-mail e a data da última gravação. A senha não é enviada.' : 'O cofre cifrado fica só neste navegador. Nada é enviado pela internet.', 'Você continua conectado por 45 minutos, mesmo recarregando a página; perto do fim a Gaveta pergunta se você continua. A chave fica guardada cifrada neste aparelho só durante esse tempo.', 'Ninguém consegue abrir seus dados sem a senha ou a chave de recuperação, nem quem administra o app.'].map(x => h('li', null, x))), s.consent && h('p', { class: 'mudo peq' }, `Consentimento registrado em ${new Date(s.consent.date).toLocaleDateString('pt-BR')}.`), s.legal && h('p', { class: 'mudo peq' }, `Termos e Política de Privacidade, versão ${s.legal.versao}, aceitos em ${dia(s.legal.aceito)}.`)),
    folha('Privacidade e termos', h('p', null, 'Que dados a Gaveta trata, onde ficam, com quem são compartilhados, os seus direitos pela LGPD e as regras de uso.'), h('div', { class: 'linha' }, h('a', { class: 'bt', href: 'privacidade.html', target: '_blank', rel: 'noopener noreferrer' }, 'Política de Privacidade'), h('a', { class: 'bt', href: 'termos.html', target: '_blank', rel: 'noopener noreferrer' }, 'Termos de uso'), irBt(app, 'legal', 'Ver o resumo', 'txt')))))];
}

/* ---------- Finanças compartilhadas ---------- */
function compartilhar(app) {
  const S = app.session;
  if (!S.backend.shared) return folha('Compartilhar finanças', h('p', { class: 'mudo' }, 'Para dividir as finanças com outra pessoa, como num casal, a nuvem precisa estar ligada. Hoje os dados ficam só neste navegador.'));
  const nomeCampo = v => campo('Nome do grupo', h('input', { name: 'n', required: true, maxlength: 60, value: v || '', placeholder: 'Ex.: Casa' }));
  const criar = () => janela('Criar grupo de finanças', h('div', { class: 'pilha' }, h('p', null, 'O grupo tem lançamentos, carteira e relatório próprios, separados das suas finanças pessoais. Depois você convida as pessoas.'), nomeCampo()), { ok: 'Criar grupo', onOk: async f => { await app.trocaEspaco(await S.createGroup(f.get('n'))); } });
  const entrar = () => janela('Entrar com convite', h('div', { class: 'pilha' }, h('p', null, 'Cole o código que a outra pessoa enviou.'), campo('Código do convite', h('input', { name: 'c', required: true, autocomplete: 'off', spellcheck: 'false', placeholder: 'XXXX-XXXX-…' }))), { ok: 'Entrar no grupo', onOk: async f => { await app.trocaEspaco(await S.acceptInvite(f.get('c'))); } });
  const mostrar = (k, nome) => janela('Código do convite', h('div', { class: 'pilha' }, h('p', null, `Envie este código por mensagem privada para quem vai entrar em ${nome}. Ele vale por 7 dias e serve para uma pessoa só. A pessoa cria a conta dela na Gaveta e usa Segurança e dados > Entrar com convite.`), h('div', { class: 'chave' }, k),
    h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt', onclick: async () => { try { await navigator.clipboard.writeText(k); toast('Código copiado.'); } catch { toast('Não consegui copiar. Selecione e copie o código.', true); } } }, 'Copiar código'), navigator.share && h('button', { type: 'button', class: 'bt', onclick: () => navigator.share({ text: `Código do convite para o grupo ${nome} na Gaveta: ${k}` }).catch(() => {}) }, 'Enviar por outro app'))), { ok: 'Pronto', cancelar: null });
  const convidar = async g => { let k; if (await janela(`Convidar para ${g.name}`, h('p', null, 'Vou gerar um código de uso único. Quem entrar com ele vê e altera todas as finanças deste grupo.'), { ok: 'Gerar código', onOk: async () => { k = await S.invite(g.id); } })) mostrar(k, g.name); };
  const pessoas = async g => {
    let lista; try { lista = await S.members(g.id); } catch (x) { toast(x.message, true); return; }
    const dono = lista.some(p => p.me && p.role === 'dono');
    janela(`Pessoas em ${g.name}`, h('ul', { class: 'pilha j' }, lista.map(p => h('li', { class: 'linha' }, h('span', { style: { flex: '1 1 200px', overflowWrap: 'anywhere' } }, p.email, p.me ? ' (você)' : '', p.role === 'dono' ? h('small', { class: 'mudo' }, ' · dono') : null),
      dono && !p.me && h('button', { type: 'button', class: 'bt txt perigo', onclick: async e => { const li = e.target.closest('li'); if (!await confirmar('Remover do grupo', `${p.email} deixa de ver as finanças de ${g.name} a partir de agora. O que essa pessoa já viu pode ter ficado no aparelho dela.`, 'Remover')) return; try { await S.removeMember(g.id, p.user_id); li.remove(); toast('Pessoa removida do grupo.'); } catch (x) { toast(x.message, true); } } }, 'Remover')))), { ok: 'Fechar', cancelar: null });
  };
  const renomear = g => janela('Renomear grupo', h('div', { class: 'pilha' }, h('p', { class: 'mudo' }, 'O nome muda só para você.'), nomeCampo(g.name)), { ok: 'Salvar', onOk: async f => { await S.renameGroup(g.id, f.get('n')); app.tela(); } });
  const sair = async g => { if (!await confirmar(`Sair de ${g.name}`, 'Você deixa de ver as finanças deste grupo. Para voltar, alguém do grupo precisa enviar um novo convite.', 'Sair do grupo')) return; try { await S.leaveGroup(g.id); app.mes = ''; app.tela(); toast('Você saiu do grupo.'); } catch (x) { toast(x.message, true); } };
  return folha('Compartilhar finanças', h('p', { class: 'mudo' }, 'Crie um grupo, como "Casa", para dividir lançamentos e carteira com outra pessoa. Suas finanças pessoais continuam separadas e só você as vê.'),
    S.groups.length > 0 && h('ul', { class: 'pilha j' }, S.groups.map(g => h('li', { class: 'linha', style: { borderTop: '1px solid var(--linha)', paddingTop: '12px' } }, h('strong', { style: { flex: '1 1 160px' } }, g.name, S.active === g.id && h('small', { class: 'mudo' }, ' (aberto agora)')),
      S.active !== g.id && h('button', { class: 'bt', onclick: () => app.trocaEspaco(g.id) }, 'Abrir'), h('button', { class: 'bt', onclick: () => convidar(g) }, 'Convidar'), h('button', { class: 'bt txt', onclick: () => pessoas(g) }, 'Pessoas'), h('button', { class: 'bt txt', onclick: () => renomear(g) }, 'Renomear'), h('button', { class: 'bt txt perigo', onclick: () => sair(g) }, 'Sair do grupo')))),
    h('div', { class: 'linha' }, h('button', { class: 'bt pri', onclick: criar }, 'Criar grupo'), h('button', { class: 'bt', onclick: entrar }, 'Entrar com convite')),
    h('p', { class: 'mudo peq' }, 'Os dados do grupo são cifrados com uma chave do próprio grupo, guardada no cofre de cada membro. O servidor não consegue ler nada.'));
}

/* ---------- Dados fictícios ---------- */
async function exemplo(app) {
  try {
    const s = app.state, antes = { imports: s.imports.length, assets: s.assets.length, accounts: s.accounts.length }, get = async n => { const r = await fetch('exemplos/' + n); if (!r.ok) throw 0; return (await readFile(n, new Uint8Array(await r.arrayBuffer())))[0]; };
    for (const n of ['extrato-exemplo.ofx', 'cartao-nubank-exemplo.csv']) { const r = await get(n); F.commitStatement(s, r, r.tx.map(x => ({ ...x, ...F.classify(x.desc, x.amount) })), n); }
    F.commitAssets(s, (await get('posicao-b3-exemplo.xlsx')).assets, '2026-11-30', 'posicao-b3-exemplo.xlsx', true);
    antes.perfil = !s.profile; if (antes.perfil) s.profile = { answers: { ...F.DEMO_PROFILE }, date: hoje() };
    F.markDemo(s, antes); app.salvar();
  } catch (e) { console.error(e); toast('Não consegui carregar o exemplo.', true); }
}

// Trazer do banco (js/trazer.js) usa a importação daqui sem importar este arquivo.
ligaImportar({ tela: importar, receber, pendente: app => !!((fila.length && (!fila.dono || fila.dono === app.session)) || (senhaPDF.length && senhaPDF.dono === app.session)) });
export const TELAS = { visao: ['Visão geral', visao], relatorio: ['Relatório', relatorio], lancamentos: ['Lançamentos', lancamentos], importar: ['Importar arquivos', importar], centros: ['Centros de custo', centros], carteira: ['Carteira', carteira], perfil: ['Perfil do investidor', perfil], conta: ['Segurança e dados', conta], ...PLANEJAR, ...DIA, ...TRAZER, ...COMPROMISSOS, ...EXTRAS };
