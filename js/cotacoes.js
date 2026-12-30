// Tela "Cotações": preço e variação do dia dos ativos da carteira (brapi.dev, plano grátis), dólar, euro, Bitcoin e Ethereum,
// e o gráfico de 3 meses de cada ativo. As cotações ficam só na memória desta sessão (a lista de códigos revela a carteira);
// o token e o contador de consultas ficam na chave `cot` do cofre cifrado.
import { h, svg, brl, dec, dia, plural, toast, campo, janela, confirmar, tabela } from './ui.js';
import { parseMoney } from './parsers.js';
import { termo } from './glossario.js';
import * as C from './cotacoes-calc.js';
import { avisoInvestimento, fonteCotacoes } from './legal.js';

const API = 'https://brapi.dev/api/quote/', MOEDAS = 'https://economia.awesomeapi.com.br/json/last/USD-BRL,EUR-BRL';
const CRIPTO = 'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum&vs_currencies=brl&include_24hr_change=true&include_last_updated_at=true';
const LIMITE_MS = 10000;
const cab = (t, ...a) => h('div', { class: 'cab' }, h('h1', null, t), a.some(Boolean) && h('div', { class: 'acoes' }, a.filter(Boolean)));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const hojeISO = () => C.brasilia(Date.now()).data;
const menos = '\u2212', p2 = n => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const sinal = n => n > 0 ? '+' : n < 0 ? menos : '';
const reaisDe = v => brl(Math.round(v * 100));
const varTxt = (r, p) => [r != null && sinal(r) + reaisDe(Math.abs(r)), p != null && `${r != null ? '(' : ''}${sinal(p)}${p2(Math.abs(p))}%${r != null ? ')' : ''}`].filter(Boolean).join(' ');
const classeVar = n => n > 0 ? 'cot-sobe' : n < 0 ? 'cot-cai' : 'cot-igual';
const palavraVar = n => n > 0 ? 'subiu' : n < 0 ? 'caiu' : 'ficou estável';
/** "às 14:30" (hoje) ou "de 26/12 às 17:55". */
function quando(ms) { if (!ms) return ''; const b = C.brasilia(ms); return b.data === hojeISO() ? `às ${b.hora}` : `de ${dia(b.data).slice(0, 5)} às ${b.hora}`; }
const cotDe = app => (app.state.cot ||= C.normaliza({}).cot);

/* ---------- Memória da sessão (nada disto vai para o aparelho) ---------- */
const mem = { viaUrl: false, dono: null, q: new Map(), serie: new Map(), err: new Map(), fx: null, fxAt: 0, cr: null, crAt: 0, fxErr: '', bloqueio: null, rodando: false, ibovFora: false };
function confere(app) { if (mem.dono !== app.session) Object.assign(mem, { dono: app.session, q: new Map(), serie: new Map(), err: new Map(), fx: null, fxAt: 0, cr: null, crAt: 0, fxErr: '', bloqueio: null, ibovFora: false, viaUrl: false }); }
/** Cotações já em memória (para outras telas lerem sem gastar consultas). Map ticker → cotação. */
/** Dólar e euro em memória ({ USD: { preco }, EUR: { preco } }) ou null. */
export const fxEmMemoria = () => mem.fx;
export const emMemoria = () => new Map([...mem.q].map(([k, v]) => [k, v.d]));

/* ---------- Rede ---------- */
async function pedir(url, headers = {}) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), LIMITE_MS);
  try {
    const r = await fetch(url, { signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', headers: { accept: 'application/json', ...headers } });
    let j = null; try { j = await r.json(); } catch {}
    return { status: r.status, ok: r.ok, j, retry: r.headers.get('retry-after') };
  } catch { return { status: 0 }; } finally { clearTimeout(t); }
}
/**
 * Uma consulta à brapi (um ativo por vez, como pede o plano grátis). O token vai no cabeçalho Authorization, como manda a documentação;
 * se o navegador não conseguir nem enviar (com internet), tenta uma vez com o token no endereço, o jeito antigo da /api/quote.
 */
async function brapi(app, ticker, comSerie) {
  const cot = cotDe(app), token = cot.token, q = comSerie ? '?range=3mo&interval=1d' : '', url = API + encodeURIComponent(ticker) + q;
  let r = mem.viaUrl ? { status: 0 } : await pedir(url, token ? { authorization: 'Bearer ' + token } : {});
  if (r.status === 0 && token && globalThis.navigator?.onLine !== false) { r = await pedir(url + (q ? '&' : '?') + 'token=' + encodeURIComponent(token)); if (r.status > 0) mem.viaUrl = true; }
  if (token && r.status > 0) C.conta(cot, Date.now());
  if (r.ok) { try { return { ...C.lerBrapi(r.j) }; } catch { return { erro: C.erroBrapi(404, ticker, { token }) }; } }
  return { erro: C.erroBrapi(r.status, ticker, { token, retryAfter: r.retry }) };
}
/** Guarda o que veio e trata os erros que param tudo (token recusado, limite). */
function registra(ticker, res, agora) {
  if (res.erro) {
    mem.err.set(ticker, { ...res.erro, at: agora });
    if (res.erro.tipo === 'limite') mem.bloqueio = { ...res.erro, ate: agora + res.erro.esperaMs };
    if (res.erro.tipo === 'token') mem.bloqueio = { ...res.erro, ate: Infinity };
    if (ticker === C.IBOV && ['plano', 'naoexiste', 'semtoken'].includes(res.erro.tipo)) mem.ibovFora = true;
    return false;
  }
  mem.err.delete(ticker);
  if (res.cotacoes[0]) mem.q.set(ticker, { d: res.cotacoes[0], at: agora }); // um ativo por consulta
  if (res.serie.length) mem.serie.set(ticker, { s: res.serie, at: agora });
  return true;
}
const bloqueado = agora => mem.bloqueio && agora < mem.bloqueio.ate;

async function moedas(agora, forcar) {
  const prazo = forcar ? 60000 : C.INTERVALO_FX_MS, falhas = [], tarefas = [];
  if (C.velho(mem.fxAt, agora, prazo)) tarefas.push(pedir(MOEDAS).then(r => { const v = r.ok ? C.lerMoedas(r.j) : {}; if (Object.keys(v).length) { mem.fx = v; mem.fxAt = agora; } else falhas[0] = 'dólar e euro'; }));
  if (C.velho(mem.crAt, agora, prazo)) tarefas.push(pedir(CRIPTO).then(r => { const v = r.ok ? C.lerCripto(r.j) : {}; if (Object.keys(v).length) { mem.cr = v; mem.crAt = agora; } else falhas[1] = 'Bitcoin e Ethereum'; }));
  if (!tarefas.length) return;
  await Promise.all(tarefas); mem.fxErr = falhas.filter(Boolean).join(', nem ');
}
/** Códigos que a brapi pode responder agora: sem token, só os liberados; o Ibovespa só com token. */
function paraBuscar(app) {
  const cot = cotDe(app), tem = !!cot.token, l = C.acompanhados(app.state.assets, cot).map(i => i.ticker).filter(t => C.liberado(t, tem));
  if (tem && cot.ibov && !mem.ibovFora) l.unshift(C.IBOV);
  return l;
}
/**
 * Atualiza o que estiver velho (30 min por ativo). auto: só com pregão aberto e abaixo do limite do mês.
 * Uma consulta de cada vez (o plano grátis aceita uma por vez). Devolve quantas consultas fez.
 */
let fila = Promise.resolve();
const vez = fn => (fila = fila.then(fn, fn)); // uma consulta de cada vez, inclusive entre a lista e o gráfico
const pinta = () => { if (repinta && document.body.contains(repinta.el)) repinta.fn(); };
function atualiza(app, { auto = false, so } = {}) {
  if (mem.rodando || !app.state || app.session.active) return Promise.resolve(0);
  if (auto) { // nada velho: nem redesenha
    const agora = Date.now(), cot = cotDe(app), fx = C.velho(mem.fxAt, agora, C.INTERVALO_FX_MS) || C.velho(mem.crAt, agora, C.INTERVALO_FX_MS);
    const bolsa = C.pregao(agora).auto && !(cot.token && C.usoMes(cot, agora) >= C.LIMITE_REQ) && paraBuscar(app).some(t => C.velho(Math.max(mem.q.get(t)?.at || 0, mem.err.get(t)?.at || 0), agora));
    if (!fx && !bolsa) return Promise.resolve(0);
  }
  mem.rodando = true; pinta();
  return vez(() => rodada(app, auto, so));
}
async function rodada(app, auto, so) {
  let feitas = 0;
  try {
    const agora = Date.now(), cot = cotDe(app);
    await moedas(agora, !auto); pinta();
    if (auto && (!C.pregao(agora).auto || (cot.token && C.usoMes(cot, agora) >= C.LIMITE_REQ))) return 0;
    const tem = !!cot.token, lista = (so || paraBuscar(app)).filter(t => C.liberado(t, tem) && C.velho(Math.max(mem.q.get(t)?.at || 0, mem.err.get(t)?.at || 0), agora));
    for (const t of lista) {
      if (bloqueado(Date.now()) || !app.state || app.session !== mem.dono) break;
      registra(t, await brapi(app, t, false), Date.now()); feitas++; pinta();
    }
    if (feitas && cot.token && app.state && !app.session.active) app.session.save(); // grava só o contador, sem redesenhar
  } finally { mem.rodando = false; pinta(); }
  return feitas;
}
const pedidosSerie = new Set();
function buscaSerie(app, ticker) {
  if (pedidosSerie.has(ticker)) return fila; pedidosSerie.add(ticker);
  return vez(async () => {
    try { if (!bloqueado(Date.now()) && app.state && app.session === mem.dono) { registra(ticker, await brapi(app, ticker, true), Date.now()); if (cotDe(app).token && !app.session.active) app.session.save(); } }
    finally { pedidosSerie.delete(ticker); pinta(); }
  });
}

/* ---------- Relógio: só com a tela aberta e o app visível ---------- */
let relogio = null, repinta = null, appRef = null;
function tique() {
  const app = appRef;
  if (!app?.state || location.hash !== '#cotacoes' || !repinta || !document.body.contains(repinta.el)) { clearInterval(relogio); relogio = null; return; }
  if (document.visibilityState === 'visible') atualiza(app, { auto: true });
}
function liga(app) { appRef = app; if (!relogio) relogio = setInterval(tique, 60000); }
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (relogio && document.visibilityState === 'visible') tique(); });

/* ---------- Tela ---------- */
function tela(app, t) {
  confere(app);
  if (app.session.active) return [cab(t), folha(null, h('p', null, 'As cotações usam o seu token da brapi, que fica só no seu cofre pessoal. Para não dividir o token com o grupo, esta tela funciona apenas nas finanças pessoais.'),
    h('div', null, h('button', { class: 'bt pri', onclick: () => app.trocaEspaco?.('') }, 'Ir para as finanças pessoais')))];
  const corpo = h('div', { class: 'pilha cot-corpo' }), tk = app.params.ativo && C.tickerOk(app.params.ativo);
  repinta = { el: corpo, fn: () => corpo.replaceChildren(...(tk ? detalhe(app, tk) : lista(app)).filter(Boolean)) };
  repinta.fn(); liga(app);
  if (tk) { if (!mem.serie.has(tk) && !mem.err.has(tk) && C.liberado(tk, !!cotDe(app).token) && !bloqueado(Date.now())) setTimeout(() => buscaSerie(app, tk), 0); }
  else if (document.visibilityState === 'visible') setTimeout(() => atualiza(app, { auto: true }), 0);
  return [cab(t), corpo];
}

function lista(app) {
  const itens = C.acompanhados(app.state.assets, cotDe(app));
  return [situacao(app, itens), tokenFolha(app), referencias(app), ativos(app, itens), itens.length > 0 && foraFolha(app), rodape()];
}

/** Pregão, última atualização, botão e contador de consultas. */
function situacao(app, itens) {
  const cot = cotDe(app), agora = Date.now(), p = C.pregao(agora), uso = C.usoMes(cot, agora), tem = !!cot.token, ultima = Math.max(0, ...[...mem.q.values()].map(v => v.at));
  const ultimaHora = Math.max(0, ...[...mem.q.values()].map(v => v.d.hora || 0)), buscar = paraBuscar(app), vazio = buscar.length > 0 && !buscar.some(t => mem.q.has(t));
  const ats = buscar.filter(t => mem.q.has(t)).map(t => mem.q.get(t).at), prox = ats.length ? C.proxima(Math.min(...ats)) : 0;
  const bt = h('button', { class: 'bt pri', disabled: mem.rodando, onclick: async () => {
    if (bloqueado(Date.now())) return toast(mem.bloqueio.msg, true);
    const n = await atualiza(app, {});
    if (!n && buscar.length) toast(prox > Date.now() ? `As cotações já são as mais novas que o plano grátis oferece. A próxima atualização fica liberada ${quando(prox)}.` : 'Nada novo para buscar agora.');
  } }, mem.rodando ? 'Atualizando…' : vazio && !p.auto ? 'Buscar a última cotação' : 'Atualizar agora');
  const hTxt = m => m.replace(':00', 'h').replace(':', 'h'), fimReg = p.fecha === '18:00' ? '17:55' : '16:55';
  const estado = p.aberto ? [h('strong', null, 'Pregão aberto.'), ` A bolsa negocia hoje das ${hTxt(p.abre)} às ${hTxt(fimReg)}, com leilão de fechamento até ${hTxt(p.fecha)} (horário de Brasília). Com esta tela aberta, as cotações se atualizam sozinhas a cada 30 minutos.`]
    : [h('strong', null, 'Mercado fechado'), ` (${p.motivo}).${ultimaHora ? ` Última cotação ${quando(ultimaHora)}.` : ''} Fora do pregão o app não atualiza sozinho, para poupar as suas consultas.${vazio ? ' Toque no botão para ver a última cotação.' : ''}`];
  return folha(null, h('p', { class: 'cot-estado' }, estado),
    h('div', { class: 'linha' }, bt, ultima > 0 && h('span', { class: 'mudo peq' }, `Buscadas ${quando(ultima)}.`)),
    mem.bloqueio && bloqueado(agora) && h('p', { class: 'nota erro', role: 'alert' }, mem.bloqueio.msg),
    tem && h('p', { class: 'mudo peq' }, `Consultas à brapi neste mês: ${uso.toLocaleString('pt-BR')} de 1.000 (estimativa deste aparelho). Cada atualização gasta uma consulta por ativo${itens.length ? `: hoje, ${plural(buscar.length, 'consulta', 'consultas')}` : ''}.`),
    tem && uso >= C.AVISO_REQ && h('p', { class: 'nota aviso' }, uso >= C.LIMITE_REQ ? 'O limite estimado de 1.000 consultas do mês acabou. Parei as atualizações automáticas; o botão ainda funciona, mas a brapi pode recusar. No dia 1º o contador volta a zero.'
      : `Você já usou ${uso.toLocaleString('pt-BR')} das 1.000 consultas grátis do mês. Para não acabar antes do fim do mês, abra esta tela menos vezes ou acompanhe menos ativos.`));
}

/** Passo a passo do token (fica no cofre cifrado, nunca no navegador solto). */
function tokenFolha(app) {
  const cot = cotDe(app);
  if (cot.token) return h('section', { class: 'folha pilha j' }, h('p', null, 'O seu token da brapi está guardado no cofre cifrado, junto com os seus dados. Com ele, a brapi mostra qualquer ação, fundo imobiliário, ETF ou BDR da B3.'),
    h('div', { class: 'linha' }, h('button', { class: 'bt', onclick: () => pedeToken(app) }, 'Trocar o token'), h('button', { class: 'bt txt', onclick: async () => { if (await confirmar('Apagar o token?', 'Sem o token, a brapi só mostra PETR4, MGLU3, VALE3 e ITUB4. Você pode colar de novo quando quiser.', 'Apagar token')) { cot.token = ''; mem.err.clear(); mem.bloqueio = null; app.salvar(); } } }, 'Apagar o token')));
  const ja = new Set(C.acompanhados(app.state.assets, cot).map(i => i.ticker)), teste = C.LIVRES.filter(t => !ja.has(t));
  return folha('Ver os seus ativos', h('p', null, `Sem token, a brapi só mostra quatro ações de teste: ${C.LIVRES.join(', ')}. Para ver os seus ativos, crie uma conta grátis na brapi e cole aqui o token (uma senha de acesso só para cotações). Leva uns 2 minutos.`),
    h('ol', { class: 'cot-passos' }, h('li', null, 'Abra ', h('a', { href: 'https://brapi.dev', target: '_blank', rel: 'noopener noreferrer' }, 'brapi.dev'), ' e toque em criar conta. O plano grátis basta.'), h('li', null, 'No painel da brapi, copie o seu token.'), h('li', null, 'Volte aqui, toque em Colar meu token e cole.')),
    h('div', null, h('button', { class: 'bt pri', onclick: () => pedeToken(app) }, 'Colar meu token')),
    teste.length > 0 && h('div', { class: 'pilha j' }, h('p', { class: 'mudo peq' }, 'Quer ver como funciona antes? Acompanhe uma das ações de teste:'), h('div', { class: 'linha' }, teste.map(t => h('button', { class: 'bt txt', onclick: () => acompanhaTeste(app, t) }, `Ver ${t}`)))),
    h('p', { class: 'mudo peq' }, 'O plano grátis da brapi dá 1.000 consultas por mês, um ativo por consulta, com preços atualizados a cada 30 minutos e pelo menos 15 minutos de atraso.'));
}
function acompanhaTeste(app, t) {
  const cot = cotDe(app); if (cot.extras.length >= C.MAX_EXTRAS) return toast(`O limite é de ${C.MAX_EXTRAS} ativos extras.`, true);
  cot.fora = cot.fora.filter(x => x !== t); if (!cot.extras.includes(t)) cot.extras = [...cot.extras, t]; app.salvar(); setTimeout(() => atualiza(app, { so: [t] }), 0);
}
function pedeToken(app) {
  const cot = cotDe(app), inp = h('input', { name: 'token', required: true, autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off', maxlength: 200, placeholder: 'Cole o token aqui' });
  return janela('Token da brapi', h('div', { class: 'pilha' }, h('p', null, 'Cole o token que aparece no painel da brapi. Ele fica no seu cofre cifrado e só é enviado para a brapi, para pedir as cotações.'), campo('Token', inp, 'Se colar com espaços no começo ou no fim, o app tira.')),
    { ok: 'Salvar token', onOk: f => { const t = C.tokenOk(f.get('token')); if (!t) throw new Error('Esse texto não parece um token da brapi. Copie de novo do painel, sem aspas.'); cot.token = t; mem.err.clear(); mem.bloqueio = null; mem.ibovFora = false; mem.viaUrl = false; app.salvar(); toast('Token guardado. Buscando as cotações…'); setTimeout(() => atualiza(app, {}), 0); } });
}

/** Ibovespa, dólar, euro, Bitcoin e Ethereum. */
function referencias(app) {
  const cot = cotDe(app), ib = mem.q.get(C.IBOV)?.d, cartoes = [];
  const cartao = (nome, valor, v, hora, extra) => h('div', { class: 'cot-ref' }, h('span', { class: 'mudo peq' }, nome), h('strong', null, valor), v != null ? h('span', { class: classeVar(v) }, v) : null, hora && h('span', { class: 'mudo peq' }, hora), extra);
  if (cot.token && cot.ibov && !mem.ibovFora) cartoes.push(ib ? cartao(termo('ibovespa', 'Ibovespa'), `${dec(ib.preco, 0)} pontos`, null, `${quando(ib.hora)}, com atraso`, h('span', { class: classeVar(ib.varPct) }, `${sinal(ib.varPct)}${p2(Math.abs(ib.varPct || 0))}% hoje`)) : cartao(termo('ibovespa', 'Ibovespa'), '—', null, mem.rodando ? 'buscando…' : 'sem cotação ainda'));
  const fx = mem.fx || {}, cr = mem.cr || {};
  for (const [k, n] of [['USD', 'Dólar comercial'], ['EUR', 'Euro comercial']]) if (fx[k]) cartoes.push(cartao(n, reaisDe(fx[k].preco), null, fx[k].hora && `atualizado ${quando(fx[k].hora)}`, h('span', { class: classeVar(fx[k].varPct) }, `${sinal(fx[k].varPct)}${p2(Math.abs(fx[k].varPct || 0))}% hoje`)));
  for (const [k, n] of [['BTC', 'Bitcoin'], ['ETH', 'Ethereum']]) if (cr[k]) cartoes.push(cartao(n, reaisDe(cr[k].preco), null, cr[k].hora && `atualizado ${quando(cr[k].hora)}`, cr[k].varPct != null && h('span', { class: classeVar(cr[k].varPct) }, `${sinal(cr[k].varPct)}${p2(Math.abs(cr[k].varPct))}% em 24 horas`)));
  return folha('Referências do dia', cartoes.length ? h('div', { class: 'cot-refs' }, cartoes) : h('p', { class: 'mudo' }, mem.fxErr ? `Não consegui buscar ${mem.fxErr} agora. Confira a internet e toque em Atualizar agora.` : 'Buscando…'),
    mem.fxErr && cartoes.length > 0 && h('p', { class: 'mudo peq' }, `Não consegui buscar ${mem.fxErr} agora.`),
    h('p', { class: 'mudo peq' }, 'Dólar e euro: AwesomeAPI (cotação comercial, não é o valor do cartão nem da casa de câmbio). Bitcoin e Ethereum: CoinGecko, mercado que funciona 24 horas por dia, então a variação é das últimas 24 horas.'),
    cot.token && h('label', { class: 'marca-linha' }, h('input', { type: 'checkbox', checked: cot.ibov, onchange: e => { cot.ibov = e.target.checked; mem.ibovFora = false; app.salvar(); } }), 'Mostrar o Ibovespa (gasta 1 consulta por atualização)'));
}

/** Lista dos ativos acompanhados, com a posição de cada um e o total. */
function ativos(app, itens) {
  const cot = cotDe(app), tem = !!cot.token;
  const linhas = itens.map(i => ({ i, qtd: C.qtdDe(i, cot), q: mem.q.get(i.ticker)?.d }));
  const tot = C.total(linhas), trocas = C.trocasCarteira(app.state.assets, emMemoria(), cot.qtd);
  const add = h('button', { class: 'bt', disabled: cot.extras.length >= C.MAX_EXTRAS, onclick: () => adicionar(app) }, 'Acompanhar outro ativo');
  if (!itens.length) return folha('Seus ativos', h('div', { class: 'vazio' }, h('p', null, 'Nenhum ativo com código de negociação na sua carteira ainda. Os que vêm do relatório de Posição da B3 já trazem o código, como PETR4 ou MXRF11. Você também pode acompanhar qualquer ativo da bolsa, mesmo sem tê-lo.'),
    h('div', { class: 'linha' }, add)));
  return folha('Seus ativos',
    h('p', { class: 'mudo' }, 'Cada ativo aparece pelo ', termo('ticker', 'código de negociação'), '. A variação do dia compara o preço de agora com o fechamento do dia anterior. Toque em Ver flutuação para o gráfico dos últimos 3 meses.'),
    tot && h('div', { class: 'cot-total' }, h('span', { class: 'mudo peq' }, `Carteira acompanhada (${plural(tot.n, 'ativo', 'ativos')} com quantidade)`), h('strong', null, brl(tot.valor)),
      h('span', { class: classeVar(tot.varDia) }, `Hoje: ${sinal(tot.varDia)}${brl(Math.abs(tot.varDia))} (${sinal(tot.pct)}${p2(Math.abs(tot.pct))}%)`)),
    h('ul', { class: 'cot-lista' }, linhas.map(l => linha(app, l, tem))),
    h('div', { class: 'linha' }, add, h('span', { class: 'mudo peq' }, `${cot.extras.length} de ${C.MAX_EXTRAS} ativos extras.`)),
    trocas.length > 0 && h('div', { class: 'pilha j' }, h('button', { class: 'bt', onclick: () => atualizaCarteira(app, trocas) }, 'Atualizar valores da carteira com as cotações'),
      h('p', { class: 'mudo peq' }, `Troca o valor de ${plural(trocas.length, 'ativo', 'ativos')} da carteira pela quantidade vezes o preço de agora. Você confere antes.`)));
}
function linha(app, { i, qtd, q }, tem) {
  const cot = cotDe(app), e = mem.err.get(i.ticker), pode = C.liberado(i.ticker, tem), p = C.posicao(qtd, q);
  const nome = q?.nome && q.nome !== i.ticker ? q.nome : i.origem === 'carteira' ? i.nome.replace(new RegExp('^' + i.ticker + '\\s*-\\s*'), '') : '';
  const acoes = h('div', { class: 'linha cot-acoes' },
    pode && h('button', { class: 'bt', onclick: () => app.ir('cotacoes', { ativo: i.ticker }) }, 'Ver flutuação'),
    h('button', { class: 'bt txt', onclick: () => quantidade(app, i) }, qtd ? 'Quantidade' : 'Informar quantidade'),
    h('button', { class: 'bt txt', onclick: () => tirar(app, i) }, 'Tirar da lista'));
  return h('li', { class: 'cot-item' },
    h('div', { class: 'cot-topo' }, h('div', null, h('strong', { class: 'cot-tk' }, i.ticker), nome && h('span', { class: 'mudo peq cot-nome' }, nome)),
      q ? h('div', { class: 'cot-preco' }, h('strong', null, reaisDe(q.preco)), (q.varR != null || q.varPct != null) && h('span', { class: classeVar(q.varPct ?? q.varR) }, varTxt(q.varR, q.varPct))) : h('div', { class: 'cot-preco mudo peq' }, !pode ? 'precisa do token' : e ? 'sem cotação' : mem.rodando ? 'buscando…' : 'toque em Atualizar agora')),
    q && h('p', { class: 'mudo peq' }, [q.min && q.max && `Hoje: mínima ${reaisDe(q.min)} e máxima ${reaisDe(q.max)}.`, q.hora && `Cotação ${quando(q.hora)}, com atraso de pelo menos 15 min.`, q.moeda !== 'BRL' && `Preço em ${q.moeda}.`].filter(Boolean).join(' ')),
    p && h('p', { class: 'peq' }, `${dec(qtd, 6)} ${qtd === 1 ? 'cota' : 'cotas'}: ${brl(p.valor)}`, p.varDia != null && h('span', { class: classeVar(p.varDia) }, ` · hoje ${sinal(p.varDia)}${brl(Math.abs(p.varDia))}`)),
    !pode && h('p', { class: 'mudo peq' }, 'Sem token, a brapi só mostra PETR4, MGLU3, VALE3 e ITUB4. Cole o seu token grátis para ver este ativo.'),
    e && pode && h('p', { class: 'nota erro peq' }, e.msg), acoes);
}
function adicionar(app) {
  const cot = cotDe(app), inp = h('input', { name: 'tk', required: true, maxlength: 12, autocapitalize: 'characters', autocomplete: 'off', placeholder: 'Ex.: PETR4, MXRF11, BOVA11' });
  return janela('Acompanhar um ativo', h('div', { class: 'pilha' }, campo('Código de negociação', inp, 'Quatro letras e um ou dois números, como na corretora.'), !cot.token && h('p', { class: 'nota aviso' }, `Sem token, só ${C.LIVRES.join(', ')} trazem cotação.`)),
    { ok: 'Acompanhar', onOk: f => {
      const t = C.tickerOk(f.get('tk')); if (!t || t === C.IBOV) throw new Error('Código inválido. Use o código de negociação, como PETR4, MXRF11 ou BOVA11.');
      if (C.acompanhados(app.state.assets, cot).some(i => i.ticker === t)) throw new Error(`${t} já está na lista.`);
      if (cot.fora.includes(t)) cot.fora = cot.fora.filter(x => x !== t);
      else { if (cot.extras.length >= C.MAX_EXTRAS) throw new Error(`O limite é de ${C.MAX_EXTRAS} ativos extras. Tire um da lista antes.`); cot.extras = [...cot.extras, t]; }
      mem.err.delete(t); app.salvar(); if (C.liberado(t, !!cot.token)) setTimeout(() => atualiza(app, { so: [t] }), 0);
    } });
}
function quantidade(app, i) {
  const cot = cotDe(app), daCarteira = i.qtdCarteira > 0, inp = h('input', { name: 'q', inputmode: 'decimal', autocomplete: 'off', value: cot.qtd[i.ticker] ? dec(cot.qtd[i.ticker], 6) : '', placeholder: 'Ex.: 100' });
  return janela(`Quantidade de ${i.ticker}`, h('div', { class: 'pilha' }, daCarteira ? h('p', null, `A carteira já informa ${dec(i.qtdCarteira, 6)} cotas de ${i.ticker}. Para mudar, edite o ativo na Carteira ou importe um relatório de Posição mais novo.`)
    : [h('p', null, 'Quantas ações ou cotas você tem? Serve só para calcular o valor da sua posição nesta tela. Deixe em branco para apagar.'), campo('Quantidade', inp)]),
    { ok: daCarteira ? 'Fechar' : 'Salvar', cancelar: daCarteira ? null : 'Cancelar', onOk: f => {
      if (daCarteira) return;
      const s = String(f.get('q') || '').trim(); if (!s) { delete cot.qtd[i.ticker]; app.salvar(); return; }
      const n = parseMoney(s.includes(',') || s.includes('.') ? s : s + ',00'); if (!(n > 0) || n >= 1e14) throw new Error('Informe um número maior que zero, como 100 ou 12,5.');
      cot.qtd[i.ticker] = Math.round(n / 100 * 1e6) / 1e6; app.salvar();
    } });
}
async function tirar(app, i) {
  const cot = cotDe(app);
  if (i.origem === 'extra') { cot.extras = cot.extras.filter(t => t !== i.ticker); delete cot.qtd[i.ticker]; app.salvar(); return; }
  if (!await confirmar(`Tirar ${i.ticker} da lista?`, 'O ativo continua na sua carteira; só deixa de ter a cotação buscada aqui, o que economiza consultas. Você pode voltar a acompanhar quando quiser.', 'Tirar da lista', false)) return;
  cot.fora = [...cot.fora, i.ticker]; app.salvar();
}
function foraFolha(app) {
  const cot = cotDe(app), tks = new Set(app.state.assets.map(a => C.tickerOk(a.ticker)).filter(Boolean)), l = cot.fora.filter(t => tks.has(t));
  if (!l.length) return null;
  return h('section', { class: 'folha pilha j' }, h('p', { class: 'mudo peq' }, 'Ativos da carteira que você tirou da lista:'),
    h('div', { class: 'linha' }, l.map(t => h('button', { class: 'bt txt', onclick: () => { cot.fora = cot.fora.filter(x => x !== t); app.salvar(); } }, `Voltar a acompanhar ${t}`))));
}
async function atualizaCarteira(app, trocas) {
  const corpo = h('div', { class: 'pilha' }, h('p', null, 'O valor destes ativos na carteira vai ser trocado pela quantidade vezes o preço de agora (com atraso de pelo menos 15 minutos). A data de referência passa a ser hoje.'),
    h('ul', { class: 'cot-trocas' }, trocas.map(t => h('li', null, h('strong', null, t.ticker), ` ${dec(t.qtd, 6)} × ${reaisDe(t.preco)}: de ${brl(t.de)} para ${brl(t.para)}`))));
  const ok = await janela('Atualizar valores da carteira?', corpo, { ok: 'Atualizar valores' });
  if (!ok) return;
  const atual = new Map(C.trocasCarteira(app.state.assets, emMemoria(), cotDe(app).qtd).map(t => [t.id, t])), d = hojeISO(); let n = 0;
  for (const a of app.state.assets) { const t = atual.get(a.id); if (t) { a.value = t.para; a.refDate = d; n++; } }
  app.salvar(); toast(`${plural(n, 'ativo atualizado', 'ativos atualizados')} na carteira.`);
}
/** Fonte, atraso e o horário da cotação mais nova em memória, com o aviso de conteúdo educativo (js/legal.js). */
function rodape(tk) {
  const horas = tk ? [mem.q.get(tk)?.d?.hora] : [...mem.q.values()].map(v => v.d?.hora), hora = Math.max(0, ...horas.filter(Number.isFinite));
  return h('footer', { class: 'pilha j cot-rodape' }, fonteCotacoes(hora || null, { moedas: !tk, cripto: !tk }),
    h('p', { class: 'mudo peq' }, 'No plano grátis da brapi, os preços são atualizados a cada 30 minutos.'), avisoInvestimento());
}

/* ---------- Flutuação de um ativo ---------- */
function detalhe(app, tk) {
  const cot = cotDe(app), q = mem.q.get(tk)?.d, se = mem.serie.get(tk), e = mem.err.get(tk), r = se && C.resumoSerie(se.s), voltar = h('button', { class: 'bt txt', onclick: () => app.ir('cotacoes') }, 'Voltar para a lista');
  const nome = tk === C.IBOV ? 'Ibovespa' : tk, pontos = tk === C.IBOV, fmt = v => pontos ? `${dec(v, 0)} pontos` : reaisDe(v);
  const topo = folha(null, h('div', { class: 'linha' }, voltar), h('h2', null, nome, q?.nome && q.nome !== tk ? h('span', { class: 'mudo peq cot-nome' }, ' ', q.nome) : null),
    q && h('p', { class: 'cot-grande' }, h('strong', null, fmt(q.preco)), ' ', h('span', { class: classeVar(q.varPct ?? q.varR) }, pontos ? `${sinal(q.varPct)}${p2(Math.abs(q.varPct || 0))}%` : varTxt(q.varR, q.varPct), ' hoje')),
    q?.hora && h('p', { class: 'mudo peq' }, `Cotação ${quando(q.hora)}, com atraso de pelo menos 15 min.`));
  if (!C.liberado(tk, !!cot.token)) return [topo, folha(null, h('p', null, 'Sem token, a brapi só mostra PETR4, MGLU3, VALE3 e ITUB4. Cole o seu token grátis na lista para ver o gráfico deste ativo.'))];
  if (!r) return [topo, folha('Últimos 3 meses', e ? h('p', { class: 'nota erro' }, e.msg) : bloqueado(Date.now()) ? h('p', { class: 'nota erro' }, mem.bloqueio.msg) : h('p', { class: 'mudo' }, 'Buscando o histórico de 3 meses na brapi (gasta 1 consulta)…'),
    e && h('div', null, h('button', { class: 'bt', onclick: () => { mem.err.delete(tk); buscaSerie(app, tk); } }, 'Tentar de novo'))), rodape(tk)];
  const nivel = C.nivelVol(r.volDia), frase = { pouco: 'balançou pouco', medio: 'balançou de forma moderada', muito: 'balançou bastante' }[nivel];
  return [topo,
    folha('Últimos 3 meses', grafico(se.s, r, fmt, nome),
      h('dl', { class: 'trio' }, [['Primeiro dia', `${fmt(r.ini)} em ${dataCurta(r.iniT)}`], ['Mínima', `${fmt(r.min)} em ${dataCurta(r.minT)}`], ['Máxima', `${fmt(r.max)} em ${dataCurta(r.maxT)}`], ['Último fechamento', `${fmt(r.fim)} em ${dataCurta(r.fimT)}`],
        ['Variação no período', h('span', { class: classeVar(r.varPct) }, `${sinal(r.varPct)}${p2(Math.abs(r.varPct))}%`)]].map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b)))),
      h('p', null, `Em ${plural(r.n, 'pregão', 'pregões')}, ${nome} ${palavraVar(r.varPct)} ${dec(Math.abs(r.varPct), 1)}%: foi de ${fmt(r.ini)} para ${fmt(r.fim)}. Entre a mínima e a máxima, a diferença foi de ${dec((r.max / r.min - 1) * 100, 1)}%.`),
      tabela(['Dia', 'Fechamento'], [...se.s].reverse().map(b => [dataCurta(b.t, true), fmt(b.preco)]))),
    folha('O quanto o preço balança', h('p', null, 'A ', termo('volatilidade', 'volatilidade'), ` mede o sobe e desce do caminho, não se vai subir ou cair. Nestes 3 meses, o preço de ${nome} mudou, em média, ${dec(r.volDia, 2)}% de um dia para o outro, para cima ou para baixo. Em um ano, isso equivale a uma volatilidade de cerca de ${dec(r.volAno, 0)}%.`),
      h('p', { class: 'frase cot-frase' }, `Neste período, ${nome} ${frase}.`),
      h('p', { class: 'mudo peq' }, 'Como leitura simples: até 1,5% por dia é pouco; de 1,5% a 3% é moderado; acima de 3% é bastante. Ações costumam balançar mais que fundos imobiliários, e uma empresa só balança mais que um índice com muitas empresas. Quem pode precisar do dinheiro em pouco tempo sente mais esse balanço.'),
      h('p', { class: 'mudo peq' }, 'O gráfico usa o fechamento de cada dia. Proventos e desdobramentos podem criar degraus no preço; a volatilidade usa o fechamento ajustado quando a brapi envia.')),
    rodape(tk)];
}
const dataCurta = (ms, ano) => { const d = dia(C.brasilia(ms).data); return ano ? d : d.slice(0, 5); };
/** Linha do preço feita à mão, com a mínima e a máxima marcadas. */
function grafico(s, r, fmt, nome) {
  const W = innerWidth < 640 ? 340 : 600, H = 226, L = 8, R = 8, T = 18, B = 42, lo = r.min, hi = r.max === r.min ? r.min * 1.01 : r.max, t0 = s[0].t, t1 = s.at(-1).t;
  const x = t => L + (W - L - R) * (t1 > t0 ? (t - t0) / (t1 - t0) : 0.5), y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
  const d = s.map((b, k) => `${k ? 'L' : 'M'}${x(b.t).toFixed(1)} ${y(b.preco).toFixed(1)}`).join(''), base = H - B;
  const cor = r.varPct >= 0 ? 'var(--ok)' : 'var(--erro)', mn = s.find(b => b.t === r.minT), mx = s.find(b => b.t === r.maxT), meio = s[Math.floor(s.length / 2)];
  const rot = (b, txt, cima) => { const px = x(b.t), anc = px < W * 0.2 ? 'start' : px > W * 0.8 ? 'end' : 'middle'; return [svg('circle', { cx: px, cy: y(b.preco), r: 4, fill: 'var(--folha)', stroke: 'var(--tinta)', 'stroke-width': 2 }), svg('text', { x: px, y: cima ? y(b.preco) - 9 : y(b.preco) + 17, 'text-anchor': anc, class: 'forte' }, txt)]; };
  return svg('svg', { class: 'graf cot-graf', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Preço de ${nome} nos últimos 3 meses: de ${fmt(r.ini)} para ${fmt(r.fim)}; mínima ${fmt(r.min)}, máxima ${fmt(r.max)}.` },
    [lo, (lo + hi) / 2, hi].map(v => svg('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: 'var(--linha)', 'stroke-dasharray': '3 4' })),
    svg('path', { d: `${d}L${x(t1).toFixed(1)} ${base}L${x(t0).toFixed(1)} ${base}Z`, fill: 'var(--faixa)', stroke: 'none' }),
    svg('path', { d, fill: 'none', stroke: cor, 'stroke-width': 2.2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }),
    rot(mx, `máx. ${fmt(r.max)}`, true), mn !== mx && rot(mn, `mín. ${fmt(r.min)}`, false),
    [s[0], meio, s.at(-1)].map((b, k) => svg('text', { x: x(b.t), y: H - 6, 'text-anchor': ['start', 'middle', 'end'][k] }, dataCurta(b.t))));
}

/* ---------- Visão geral ---------- */
export function blocoVisao(app) {
  if (!app.state || app.session?.active || mem.dono !== app.session || !mem.q.size) return null; // nada de consultas aqui: só o que já está na memória
  const cot = cotDe(app), itens = C.acompanhados(app.state.assets, cot).filter(i => C.liberado(i.ticker, !!cot.token));
  const linhas = itens.map(i => ({ qtd: C.qtdDe(i, cot), q: mem.q.get(i.ticker)?.d })).filter(l => l.q), tot = C.total(linhas);
  if (!linhas.length) return null;
  const hora = Math.max(...linhas.map(l => l.q.hora || 0)), sobe = linhas.filter(l => l.q.varPct > 0).length, cai = linhas.filter(l => l.q.varPct < 0).length;
  return h('section', { class: 'folha pilha' }, h('h2', null, 'Cotações'),
    tot ? h('p', { class: 'cot-visao' }, 'Carteira acompanhada hoje: ', h('strong', { class: classeVar(tot.varDia) }, `${sinal(tot.pct)}${dec(Math.abs(tot.pct), 1)}% (${sinal(tot.varDia)}${brl(Math.abs(tot.varDia))})`))
      : h('p', null, `${plural(linhas.length, 'ativo acompanhado', 'ativos acompanhados')} hoje: ${sobe} em alta, ${cai} em queda.`),
    h('p', { class: 'mudo peq' }, `${hora ? `Cotação ${quando(hora)}, ` : ''}com atraso de pelo menos 15 minutos. Não é tempo real.`),
    h('div', null, h('button', { class: 'bt', onclick: () => app.ir('cotacoes') }, 'Ver cotações')));
}
export function avisos() { return []; }
/** Busca o que estiver velho (respeita os 30 min por ativo). auto: só no horário do pregão. Usado também nos testes. */
export const atualizar = (app, o = {}) => { confere(app); return atualiza(app, o); };
/** Histórico de 3 meses de um ativo (1 consulta), guardado na memória da sessão. */
export const buscarSerie = (app, tk) => { confere(app); return buscaSerie(app, tk); };
export const serieEmMemoria = tk => mem.serie.get(tk)?.s || null;
export const erroEmMemoria = tk => mem.err.get(tk) || null;
export const TELAS = { cotacoes: ['Cotações', tela] };
export const FERR = [];
