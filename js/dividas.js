// Tela "Dívidas e empréstimos": o que eu devo (Sair das dívidas: bola de neve ou avalanche, avaliar a proposta de acordo,
// quando o nome sai do cadastro, Quitei e o pedido de repactuação) e o que me devem (Quem me deve) numa tela só,
// com o total de cada lado no topo e os modos "Eu devo | Me devem".
// A ferramenta Sair das dívidas mora aqui; a rota antiga em Ferramentas (planejar.js) usa a mesma função.
import { h, brl, dec, plural, toast, campo, janela, confirmar, resumoTela, verDetalhes } from './ui.js';
import { parseMoney } from './parsers.js';
import { mesLocal } from './finance.js';
import { uid, dividasAbertas, dividasQuitadas, MAX_DIVIDAS } from './state.js';
import * as P from './plano.js';
import { termo } from './glossario.js';
import * as SC from './saida-calc.js';
import { taxaAtual } from './taxas.js';
import { seletorModos, modoAtual, embutir } from './fusao.js';
import { telaEmprestimos, totaisEmprestimos } from './emprestimos.js';

const cab = (t, ...a) => h('div', { class: 'cab' }, h('h1', null, t), a.some(Boolean) && h('div', { class: 'acoes' }, a.filter(Boolean)));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const reais = c => c ? (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
const dinheiro = (name, c, p = {}) => h('input', { name, inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', value: reais(c), ...p });
const lerValor = (v, rotulo) => { const s = String(v ?? '').trim(); if (!s) return 0; const n = parseMoney(s); if (n == null || n < 0) throw new Error(`${rotulo}: informe um valor como 1.250,00.`); return n; };
const anos = m => m < 12 ? plural(m, 'mês', 'meses') : `${plural(m, 'mês', 'meses')} (${dec(m / 12)} anos)`;
/** O "Como funciona" da bola de neve e da avalanche mora em planejar.js: carregado só no toque, para não mudar a ordem de carga. */
const comoFunciona = app => import('./planejar.js').then(m => m.comoFunciona(app, 'dividas')).catch(e => console.error(e));

/* ---------- Onde a ferramenta está aberta ---------- */
export const TELA = 'dividas';
const ROTA_PADRAO = { tela: 'ferramentas', base: { ferramenta: 'dividas' }, ativo: app => location.hash === '#ferramentas' && app.params.ferramenta === 'dividas', voltar: null, resumo: true };
let rota = ROTA_PADRAO;
const irDividas = (app, extra = {}) => app.ir(rota.tela, { ...rota.base, ...extra });

/* ---------- Sair das dívidas (bola de neve ou avalanche, propostas de acordo, prazos do cadastro e superendividamento) ---------- */
const hojeISO = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const pctF = (f, d = 2) => dec(f * 100, d) + '%';
const dataBR = iso => iso ? iso.split('-').reverse().join('/') : '';
const linkOficial = (href, txt) => h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, txt);
const lerInteiro = (v, rotulo, min, max, pad) => { const s = String(v ?? '').trim(); if (!s) return pad; const n = Number(s); if (!Number.isInteger(n) || n < min || n > max) throw new Error(`${rotulo}: informe um número de ${min} a ${max}.`); return n; };

// Taxa média do crédito pessoal não consignado (BC, série SGS 25464, % ao mês). Dado público: cache fora do cofre, uma busca por dia.
const KEY_BC = 'gaveta-taxa-credito-pessoal', SGS_BC = 'https://api.bcb.gov.br/dados/serie/bcdata.sgs.25464/dados/ultimos/1?formato=json';
let buscandoBC = null;
function taxaBC() { try { const o = JSON.parse(localStorage.getItem(KEY_BC) || 'null'); return o && Number.isFinite(o.valor) && o.valor > 0 && o.valor < 30 && /^\d{4}-\d{2}-\d{2}$/.test(o.data) ? o : null; } catch { return null; } }
function buscaTaxaBC(app) {
  const c = taxaBC(); let tent = ''; try { tent = localStorage.getItem(KEY_BC + '-tentativa') || ''; } catch {}
  if (buscandoBC || c?.busca === hojeISO() || tent === hojeISO() || typeof fetch !== 'function') return;
  try { localStorage.setItem(KEY_BC + '-tentativa', hojeISO()); } catch {}
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 8000);
  buscandoBC = fetch(SGS_BC, { signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer', headers: { accept: 'application/json' } }).then(r => r.ok ? r.json() : null).then(j => {
    const x = Array.isArray(j) ? j.at(-1) : null, m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(x?.data || '')), v = Number(String(x?.valor ?? '').replace(',', '.'));
    if (!m || !(v > 0 && v < 30)) return;
    try { localStorage.setItem(KEY_BC, JSON.stringify({ valor: v, data: `${m[3]}-${m[2]}-${m[1]}`, busca: hojeISO() })); } catch {}
    if (rota.ativo(app) && !document.querySelector('dialog[open]')) app.tela();
  }).catch(() => {}).finally(() => { clearTimeout(t); buscandoBC = null; });
}

/** Renda e gastos do mês para as contas da dívida: o que a pessoa informou aqui, senão a renda do plano do mês. */
function seuMes(app) {
  const T = app.state.tools, sd = T.saida || {}, base = P.rendaBase(app.state, app.mes || mesLocal()).valor;
  return { renda: sd.renda ?? (base > 0 ? base : null), essenciais: sd.essenciais ?? 0, informada: sd.renda != null };
}
const outrasParcelas = (T, d) => dividasAbertas(T.debts).filter(x => x !== d).reduce((s, x) => s + x.min, 0);

function editarDivida(app, d, { registrato = false } = {}) {
  const T = app.state.tools;
  const tipos = h('select', { name: 'tipo', value: d?.tipo || '' }, h('option', { value: '' }, 'Escolha'), Object.entries(SC.TIPOS_DIVIDA).map(([k, t]) => h('option', { value: k }, t.nome)));
  return janela(d ? 'Editar dívida' : registrato ? 'Incluir dívida do Registrato' : 'Incluir dívida', h('div', { class: 'pilha' },
    registrato && h('p', { class: 'mudo peq' }, 'Digite uma linha do relatório por vez. O app não guarda o relatório nem o seu CPF.'),
    campo('Nome', h('input', { name: 'n', required: true, maxlength: 60, value: d?.name || '', placeholder: 'Ex.: Cartão de crédito' })),
    h('div', { class: 'grade' }, campo('Saldo devedor hoje', dinheiro('saldo', d?.balance)), campo('Juros ao mês (%)', h('input', { name: 'juros', inputmode: 'decimal', autocomplete: 'off', placeholder: '2,99', value: d ? dec(d.rate / 100, 2) : '' }), ['Use o ', termo('cet', 'CET'), ' mensal do contrato ou da fatura.']), campo('Parcela mínima', dinheiro('min', d?.min))),
    h('details', { open: registrato || !!(d?.tipo || d?.credor || d?.venc || d?.negativada) || null }, h('summary', null, 'Mais detalhes (para os prazos e as propostas)'),
      h('div', { class: 'pilha j' }, h('div', { class: 'grade' }, campo('Tipo', tipos), campo('Credor (opcional)', h('input', { name: 'credor', maxlength: 60, value: d?.credor || '', placeholder: 'Ex.: Banco ou loja' })),
        campo('Primeiro vencimento não pago', h('input', { type: 'date', name: 'venc', value: d?.venc || '' }), 'Serve para saber quando a anotação sai do cadastro.')),
        h('label', { class: 'linha' }, h('input', { type: 'checkbox', name: 'neg', checked: !!d?.negativada }), 'Meu nome está negativado por esta dívida'),
        h('label', { class: 'linha' }, h('input', { type: 'checkbox', name: 'reg', checked: registrato || d?.origem === 'registrato' }), 'Os dados vieram do Registrato')))),
    { ok: d ? 'Salvar' : 'Incluir', onOk: f => {
      const saldo = lerValor(f.get('saldo'), 'Saldo'), min = lerValor(f.get('min'), 'Parcela mínima'), juros = parseMoney(String(f.get('juros') || '0').replace('%', ''));
      if (!saldo) throw new Error('Informe o saldo devedor.'); if (!min) throw new Error('Informe a parcela mínima.'); if (juros == null || juros < 0 || juros > 10000) throw new Error('Informe os juros ao mês, como 2,99.');
      const venc = String(f.get('venc') || ''); if (venc && !/^\d{4}-\d{2}-\d{2}$/.test(venc)) throw new Error('Informe a data do vencimento.');
      const n = { id: d?.id || uid(), name: f.get('n').trim().slice(0, 60) || 'Dívida', balance: saldo, rate: juros, min,
        ...SC.extrasDivida({ tipo: f.get('tipo'), credor: String(f.get('credor') || ''), venc, negativada: f.get('neg') === 'on', origem: f.get('reg') === 'on' ? 'registrato' : '' }) };
      if (d) { for (const k of ['tipo', 'credor', 'venc', 'negativada', 'origem', 'quitada', 'antes']) delete d[k]; Object.assign(d, n); }
      else if (dividasAbertas(T.debts).length >= MAX_DIVIDAS) throw new Error(`O limite é de ${MAX_DIVIDAS} dívidas em aberto.`); else T.debts.push(n);
      app.salvar(); toast(d ? 'Dívida atualizada.' : 'Dívida incluída.');
    } });
}

/** Lê os campos da proposta (lança erro com mensagem simples). */
function lerProposta(f, id) {
  const p = { id, data: hojeISO(), saldoCobrado: lerValor(f.get('cobrado'), 'Saldo cobrado'), avista: lerValor(f.get('avista'), 'Valor à vista'), entrada: lerValor(f.get('entrada'), 'Entrada'),
    parcela: lerValor(f.get('parcela'), 'Parcela'), n: lerInteiro(f.get('np'), 'Número de parcelas', 1, SC.REGRAS.maxN, 0), diasPrimeira: lerInteiro(f.get('dias'), 'Dias até a primeira parcela', 0, 365, 30), custos: lerValor(f.get('custos'), 'Tarifas e IOF') };
  const fin = lerValor(f.get('fin'), 'Valor financiado'); if (fin) p.financiado = fin;
  if (!p.parcela !== !p.n) throw new Error('Informe a parcela e o número de parcelas, ou deixe os dois em branco.');
  if (!p.avista && !p.parcela) throw new Error('Informe o valor à vista ou as parcelas.');
  if (p.parcela && !p.n) p.n = 1;
  return p;
}
function avaliarProposta(app, d, prop) {
  const T = app.state.tools, mes = seuMes(app), cdi = taxaAtual('cdi').valor, bc = taxaBC();
  const ctx = { cdi, bcMes: bc ? bc.valor / 100 : null, folga: SC.folgaMes({ renda: mes.renda, essenciais: mes.essenciais, outras: outrasParcelas(T, d) }) };
  const form = h('div', { class: 'pilha' }), res = h('div', { class: 'pilha j', 'aria-live': 'polite', id: 'prop-res' });
  let atual = null;
  const desenha = () => {
    const f = new FormData(form.closest('form') || h('form'));
    let p; try { p = lerProposta(f, prop?.id || 'nova'); } catch (x) { atual = null; return res.replaceChildren(h('p', { class: 'mudo peq' }, x.message)); }
    const av = SC.avaliaProposta(p), v = SC.veredito(av, p, ctx); atual = { p, av };
    const regua = SC.reguaDesenrola(d, p, av, { renda: mes.renda, hoje: hojeISO() });
    res.replaceChildren(h('p', { class: 'frase', id: 'prop-frase' }, v.frase), h('ul', { class: 'pilha j' }, v.linhas.map(l => h('li', null, l))),
      h('details', null, h('summary', null, `Régua do ${SC.DESENROLA.nome}${SC.programaAberto(SC.DESENROLA, hojeISO()) ? '' : ' (encerrado)'}`),
        h('p', { class: 'mudo peq' }, `A adesão terminou em ${dataBR(SC.DESENROLA.ate)}. Use as regras como régua para comparar a proposta.`),
        h('ul', null, regua.map(r => h('li', null, `${r.ok == null ? '?' : r.ok ? '✓' : '✗'} ${r.txt}`)))),
      !bc && h('p', { class: 'mudo peq' }, 'A taxa média do Banco Central aparece quando o app consegue buscá-la (precisa de internet).'),
      h('p', { class: 'mudo peq' }, 'A conta compara números: quem decide é você. Peça a proposta por escrito antes de pagar.'));
  };
  const n = (name, rot, val, dica) => campo(rot, dinheiro(name, val, { oninput: desenha }), dica);
  form.append(
    h('p', { class: 'mudo' }, `O que o credor ofereceu para ${d.name}? Preencha o que tiver: só à vista, só parcelado ou os dois.`),
    h('div', { class: 'grade' }, n('cobrado', 'Saldo cobrado hoje', prop?.saldoCobrado ?? d.balance, 'O valor que aparece no extrato ou na cobrança.'), n('avista', 'Valor à vista', prop?.avista)),
    h('div', { class: 'grade' }, n('entrada', 'Entrada', prop?.entrada), n('parcela', 'Valor da parcela', prop?.parcela),
      campo('Número de parcelas', h('input', { name: 'np', inputmode: 'numeric', autocomplete: 'off', placeholder: '12', value: prop?.n || '', oninput: desenha }))),
    h('details', null, h('summary', null, 'Mais detalhes'), h('div', { class: 'grade' },
      campo('Dias até a primeira parcela', h('input', { name: 'dias', inputmode: 'numeric', autocomplete: 'off', value: prop?.diasPrimeira ?? 30, oninput: desenha })),
      n('custos', 'Tarifas, seguro e IOF', prop?.custos, 'Se o acordo cobra algo à parte.'), n('fin', 'Valor financiado (se não há à vista)', prop?.financiado, 'Aparece no contrato do acordo.'))),
    res, h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt', onclick: e => {
      if (!atual) return desenha();
      const p = guardaProposta(d, atual.p, prop); app.salvar(); e.target.closest('dialog').close();
      irDividas(app, { sim: { id: d.id, prop: p.id } });
    } }, 'Simular com esse acordo')));
  queueMicrotask(desenha);
  return janela('Avaliar proposta', form, { ok: 'Guardar proposta', cancelar: 'Fechar', onOk: f => { guardaProposta(d, lerProposta(f, 'x'), prop); app.salvar(); toast('Proposta guardada.'); } });
}
function guardaProposta(d, p, antiga) {
  const q = { ...p, id: antiga?.id || uid() }, ps = (d.propostas || []).filter(x => x.id !== q.id);
  d.propostas = [...ps, q].slice(-SC.REGRAS.maxPropostas); return q;
}
function fecharAcordo(app, d, p) {
  const av = SC.avaliaProposta(p), so = !p.parcela;
  return janela('Fechei este acordo', h('div', { class: 'pilha' },
    h('p', null, so ? `A dívida ${d.name} passa a ser o pagamento à vista de ${brl(p.avista)}.` : `A dívida ${d.name} passa a ser ${p.entrada ? `${brl(p.entrada)} de entrada e ` : ''}${p.n} parcelas de ${brl(p.parcela)}${av.situacao === 'ok' ? `, com ${pctF(av.juros)} ao mês` : ''}.`),
    !so && h('label', { class: 'linha' }, h('input', { type: 'checkbox', name: 'conta', checked: true }), 'Lembrar das parcelas em Contas a vencer'),
    !so && campo('Dia da parcela no mês', h('input', { name: 'dia', inputmode: 'numeric', value: String(+SC_dia(p) || 10) })),
    h('p', { class: 'mudo peq' }, 'Quando pagar a entrada (ou o valor à vista), toque em Paguei para ver até quando o credor deve tirar seu nome do cadastro.')),
    { ok: 'Confirmar', onOk: f => {
      const x = SC.dividaComAcordo(d, so ? { parcela: p.avista, n: 1 } : p, so ? { situacao: 'x' } : av);
      Object.assign(d, { balance: x.balance || p.avista, rate: x.rate, min: x.min || p.avista, acordo: { propostaId: p.id, fechadoEm: hojeISO() } });
      if (!so && f.get('conta') === 'on') { const dia = lerInteiro(f.get('dia'), 'Dia da parcela', 1, 31, 10); app.state.bills.push({ id: uid(), name: `Acordo: ${d.name}`.slice(0, 60), amount: p.parcela, kind: 'mensal', day: dia, date: '', cat: '', paid: [] }); }
      app.salvar(); toast('Acordo registrado.');
    } });
}
const SC_dia = p => { const d = new Date(Date.now() + (p.diasPrimeira ?? 30) * 864e5); return d.getDate(); };

function paguei(app, d, { quitar }) {
  const ac = d.acordo || {};
  return janela(quitar ? `Quitei ${d.name}` : `Paguei a entrada de ${d.name}`, h('div', { class: 'pilha' },
    h('p', null, quitar ? 'A dívida sai da simulação e fica guardada em Dívidas quitadas. Dá para desfazer depois.' : 'Informe quando pagou a entrada ou a primeira parcela do acordo.'),
    campo('Data do pagamento', h('input', { type: 'date', name: 'data', value: hojeISO(), max: hojeISO(), required: true })),
    h('label', { class: 'linha' }, h('input', { type: 'checkbox', name: 'neg', checked: !!d.negativada }), 'Meu nome estava negativado por esta dívida')),
    { ok: quitar ? 'Marcar como quitada' : 'Salvar', onOk: f => {
      const dt = String(f.get('data') || ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(dt)) throw new Error('Informe a data do pagamento.'); if (dt > hojeISO()) throw new Error('A data do pagamento não pode ser depois de hoje.');
      if (f.get('neg') === 'on') d.negativada = true; else delete d.negativada;
      d.acordo = { ...ac, pagoEm: ac.pagoEm && ac.pagoEm <= dt ? ac.pagoEm : dt, ...(quitar && { quitadoEm: dt }) };
      if (quitar) Object.assign(d, { antes: d.balance, balance: 0, quitada: dt });
      app.salvar();
      const lim = SC.limiteLimparNome(d.acordo.pagoEm);
      toast(quitar ? `Parabéns: ${d.name} quitada.${d.negativada ? ` O credor deve tirar seu nome até ${dataBR(lim)}.` : ''}` : d.negativada ? `O credor deve tirar seu nome até ${dataBR(lim)} (data estimada).` : 'Pagamento anotado.');
    } });
}

function registrato(app) {
  return janela('Copiar do Registrato', h('div', { class: 'pilha' },
    h('p', null, 'O Registrato é o relatório grátis do Banco Central com as dívidas no seu CPF. Confira por ele quais dívidas existem e o saldo de cada uma.'),
    h('ol', { class: 'passos-num' }, SC.REGISTRATO.passos.map(x => h('li', null, x))),
    h('p', null, linkOficial(SC.REGISTRATO.link, 'Como obter o relatório (gov.br)')),
    h('p', { class: 'mudo peq' }, 'A Gaveta não entra no Meu BC, no gov.br nem no Serasa por você, e não guarda o relatório nem o CPF. Desconfie de quem pede senha ou cobra para "limpar o nome".')),
    { ok: 'Incluir uma dívida', cancelar: 'Fechar' }).then(ok => ok && editarDivida(app, null, { registrato: true }));
}

/** Pedido de repactuação (Lei 14.181/2021): texto para copiar ou imprimir. */
function roteiro(app) {
  const T = app.state.tools, mes = seuMes(app), hj = hojeISO(), arg = { renda: mes.renda ?? 0, essenciais: mes.essenciais, debts: T.debts, hoje: hj };
  const m = SC.minimoExistencial(arg), pl = SC.planoRepactuacao(arg), texto = SC.textoRoteiro(arg);
  const copiar = async () => { try { await navigator.clipboard.writeText(texto); toast('Texto copiado.'); } catch { toast('Não deu para copiar. Selecione o texto e copie à mão.', true); } };
  const voltar = h('button', { class: 'bt txt', onclick: () => irDividas(app) }, 'Voltar às dívidas');
  return [cab('Pedir repactuação', voltar), h('div', { class: 'pilha', style: { maxWidth: '820px' } },
    h('p', { class: 'mudo' }, ['A ', termo('superendividamento', 'Lei do Superendividamento'), ' (Lei 14.181/2021) permite pedir um plano para pagar as dívidas em até 5 anos, sem passar do ', termo('minimo-existencial', 'mínimo existencial'), ` (${brl(SC.REGRAS.minimo.valor)} por mês). Leve este rascunho ao ${SC.ONDE}.`]),
    !mes.informada && h('p', { class: 'nota aviso' }, 'Confira a renda e os gastos essenciais em Seu mês, na tela das dívidas: o rascunho usa esses números.'),
    folha('Seu mês', h('dl', { class: 'trio' }, [['Renda', brl(mes.renda ?? 0)], ['Gastos essenciais', brl(mes.essenciais)], ['Parcelas de dívidas', brl(m.parcelas || 0)], ['Sobra depois das parcelas', brl(m.sobra || 0)]].map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b))))),
    folha('Proposta de plano', h('p', { class: 'frase' }, `Pagar ${brl(pl.capacidade)} por mês no total, em até ${pl.meses} meses.`),
      pl.itens.length ? h('ul', { class: 'pilha j' }, pl.itens.map(i => h('li', { class: 'linha item-lista' }, h('div', { style: { flex: '1 1 220px' } }, h('strong', null, i.nome), h('p', { class: 'mudo peq' }, `${SC.TIPOS_DIVIDA[i.tipo].nome}${i.credor ? ` · ${i.credor}` : ''} · saldo ${brl(i.saldo)} · parcela hoje ${brl(i.parcelaAtual)} · ${dec(i.rate / 100, 2)}% ao mês`)), h('strong', { class: 'num' }, `${brl(i.parcela)}/mês`)))) : h('p', { class: 'mudo' }, 'Nenhuma dívida em aberto que possa entrar no plano.'),
      h('p', { class: pl.cabeNoPrazo ? 'mudo peq' : 'nota aviso' }, pl.capacidade <= 0 ? 'Hoje não sobra nada sem passar do mínimo existencial. Leve os números para a conversa: a conciliação existe para esses casos.' : pl.cabeNoPrazo ? `Nesse ritmo, o saldo de hoje acaba em cerca de ${plural(pl.prazo, 'mês', 'meses')} (sem contar juros).` : `Em ${pl.meses} meses, esse valor paga ${brl(pl.pagoEmPrazo)} de ${brl(pl.saldo)} (sem contar juros). O restante entra na negociação.`),
      pl.fora.length > 0 && h('div', null, h('h3', null, 'Ficam fora do plano pela lei'), h('ul', null, pl.fora.map(f => h('li', null, `${f.nome}: ${SC.TIPOS_DIVIDA[f.tipo].nome}, saldo ${brl(f.saldo)}`))))),
    folha('Documentos para levar', h('ul', null, SC.DOCUMENTOS.map(x => h('li', null, x))), h('p', { class: 'mudo peq' }, 'O plano feito na Justiça tem a primeira parcela em até 180 dias. Depois de quitar o plano, um novo pedido só pode ser feito 2 anos depois.')),
    h('details', { class: 'nao-print' }, h('summary', null, 'Ver o texto completo'), h('pre', { class: 'fech-texto', id: 'roteiro-texto' }, texto)),
    h('p', { class: 'mudo peq' }, `Mínimo existencial de ${brl(SC.REGRAS.minimo.valor)}: ${SC.REGRAS.minimo.fonte}, valor conferido em ${dataBR(SC.REGRAS.minimo.conferido)}. O STF mandou o Conselho Monetário Nacional rever o valor todo ano. Este rascunho organiza os números: não é parecer jurídico.`),
    h('div', { class: 'linha nao-print' }, h('button', { class: 'bt pri', onclick: copiar }, 'Copiar texto'), h('button', { class: 'bt', onclick: () => print() }, 'Imprimir ou salvar PDF')))];
}

/**
 * A ferramenta Sair das dívidas. A rota diz onde ela está (a tela antiga em Ferramentas ou a tela Dívidas e empréstimos):
 * os botões de simular, do rascunho e de voltar ficam na mesma tela, sem passar por outra rota.
 * opcoes: { tela, base (parâmetros fixos da rota), ativo (app => está aberta?), voltar (app => botão), resumo (false tira o resumo do topo) }
 */
export function telaSairDividas(app, opcoes = {}) {
  rota = { ...ROTA_PADRAO, ...opcoes };
  if (app.params.roteiro) return roteiro(app);
  buscaTaxaBC(app);
  const T = app.state.tools, ds = dividasAbertas(T.debts), qs = dividasQuitadas(T.debts), hj = hojeISO(), mes = seuMes(app);
  const excluir = (d, txt) => h('button', { class: 'bt txt perigo', 'aria-label': `Excluir ${d.name}`, onclick: async () => { if (await confirmar(`Excluir ${d.name}`, txt, 'Excluir')) { T.debts = T.debts.filter(x => x !== d); app.salvar(); } } }, 'Excluir');
  const desfazer = d => { if (!d.antes) return editarDivida(app, d); Object.assign(d, { balance: d.antes }); delete d.quitada; delete d.antes; if (d.acordo) { delete d.acordo.quitadoEm; } app.salvar(); toast(`${d.name} voltou para as dívidas em aberto.`); };
  const prazoTxt = (d, z) => [
    z.venc && (z.futuro ? h('p', { class: 'mudo peq' }, `Vence em ${dataBR(z.venc)}: ainda não está atrasada.`) : z.jaPassou ? h('p', { class: 'peq' }, `Já passaram 5 anos do vencimento: a anotação deveria ter saído do cadastro em ${dataBR(z.sai)}. A dívida não some, mas a prescrita não pode ser cobrada nem fora da Justiça.`) : h('p', { class: 'mudo peq' }, `A anotação no cadastro de devedores sai até ${dataBR(z.sai)}, no máximo.`)),
    z.limite && h('p', { class: z.conferir ? 'nota aviso' : 'mudo peq' }, z.conferir ? `Já passaram 5 dias úteis do pagamento (${dataBR(z.pago)}). Confira se seu nome saiu do cadastro.` : `O credor deve pedir a exclusão do seu nome até ${dataBR(z.limite)} (data estimada).${d.quitada ? '' : ' No acordo parcelado, peça ao credor por escrito a data da baixa.'}`),
  ];
  const quitadas = qs.length > 0 && h('details', { open: qs.some(d => SC.prazos(d, hj).conferir) || null }, h('summary', null, `Dívidas quitadas (${qs.length})`), h('ul', { class: 'pilha j' }, [...qs].reverse().map(d => { const z = SC.prazos(d, hj); return h('li', { class: 'linha item-lista' },
    h('div', { style: { flex: '1 1 200px' } }, h('strong', null, d.name), h('p', { class: 'mudo peq' }, `Quitada em ${dataBR(d.quitada)}${d.antes ? ` · saldo antes: ${brl(d.antes)}` : ''}`), z.limite && !d.acordo?.baixaConfirmada && prazoTxt(d, { ...z, venc: '' }), d.acordo?.baixaConfirmada && h('p', { class: 'mudo peq' }, 'Nome fora do cadastro: confirmado.')),
    z.limite && !d.acordo?.baixaConfirmada && h('button', { class: 'bt txt', 'aria-label': `Meu nome já saiu: ${d.name}`, onclick: () => { d.acordo = { ...d.acordo, baixaConfirmada: true }; app.salvar(); toast('Anotado.'); } }, 'Meu nome já saiu'),
    h('button', { class: 'bt txt', 'aria-label': `Desfazer quitação de ${d.name}`, onclick: () => desfazer(d) }, 'Desfazer'),
    excluir(d, 'A dívida quitada sai do histórico. Seus lançamentos não mudam.')); })));
  const propostas = d => (d.propostas || []).length > 0 && h('ul', { class: 'pilha j peq' }, [...d.propostas].reverse().map(p => { const av = SC.avaliaProposta(p), fechada = d.acordo?.propostaId === p.id;
    return h('li', { class: 'linha' }, h('span', { style: { flex: '1 1 200px' } }, `${fechada ? 'Acordo fechado' : 'Proposta'} de ${dataBR(p.data)}: ${p.parcela ? `${p.entrada ? `${brl(p.entrada)} + ` : ''}${p.n} × ${brl(p.parcela)}` : `${brl(p.avista)} à vista`}${av.situacao === 'ok' ? ` · ${pctF(av.cet ?? av.juros)} ao mês` : ''}`),
      h('button', { class: 'bt txt', 'aria-label': `Ver proposta de ${d.name}`, onclick: () => avaliarProposta(app, d, p) }, 'Ver'),
      p.parcela > 0 && h('button', { class: 'bt txt', 'aria-label': `Simular proposta de ${d.name}`, onclick: () => irDividas(app, { sim: { id: d.id, prop: p.id } }) }, 'Simular'),
      !fechada && h('button', { class: 'bt txt', 'aria-label': `Fechei este acordo: ${d.name}`, onclick: () => fecharAcordo(app, d, p) }, 'Fechei este acordo'),
      !fechada && h('button', { class: 'bt txt perigo', 'aria-label': `Excluir proposta de ${d.name}`, onclick: () => { d.propostas = d.propostas.filter(x => x !== p); if (!d.propostas.length) delete d.propostas; app.salvar(); } }, 'Excluir')); }));
  const lista = ds.length ? h('ul', { class: 'pilha j' }, ds.map(d => { const z = SC.prazos(d, hj), ac = d.acordo; return h('li', { class: 'pilha j item-lista', id: 'div-' + d.id },
    h('div', { class: 'linha' }, h('div', { style: { flex: '1 1 200px' } }, h('strong', null, d.name), (d.tipo || d.credor || d.origem) && h('p', { class: 'mudo peq' }, [d.tipo && SC.TIPOS_DIVIDA[d.tipo].nome, d.credor, d.origem === 'registrato' && 'do Registrato', d.negativada && 'nome negativado'].filter(Boolean).join(' · ')),
      h('p', { class: 'mudo peq' }, `${brl(d.balance)} · ${dec(d.rate / 100, 2)}% ao mês · mínima ${brl(d.min)}`), P.minimoInsuficiente(d) && h('p', { class: 'peq erro-txt' }, 'A parcela mínima não cobre os juros: pagando só ela, a dívida cresce.'), prazoTxt(d, z))),
    propostas(d),
    h('div', { class: 'linha' },
      h('button', { class: 'bt', 'aria-label': `Avaliar proposta: ${d.name}`, onclick: () => avaliarProposta(app, d) }, 'Avaliar proposta'),
      ac?.fechadoEm && !ac.pagoEm && h('button', { class: 'bt txt', 'aria-label': `Paguei a entrada: ${d.name}`, onclick: () => paguei(app, d, { quitar: false }) }, 'Paguei a entrada'),
      h('button', { class: 'bt txt', 'aria-label': `Quitei ${d.name}`, onclick: () => paguei(app, d, { quitar: true }) }, 'Quitei'),
      h('button', { class: 'bt txt', 'aria-label': `Editar ${d.name}`, onclick: () => editarDivida(app, d) }, 'Editar'),
      excluir(d, 'A dívida sai da simulação. Seus lançamentos não mudam.'))); })) : h('p', { class: 'mudo' }, qs.length ? 'Nenhuma dívida em aberto.' : 'Nenhuma dívida cadastrada.');

  // Seu mês: renda, gastos essenciais e o valor extra (ficam no cofre, em tools.saida e tools.extra).
  const rendaIn = dinheiro('renda', mes.renda ?? 0, { id: 'saida-renda', 'aria-label': 'Renda do mês', ...(mes.renda === 0 && { value: '0,00' }) }), essIn = dinheiro('essenciais', mes.essenciais, { id: 'saida-essenciais', 'aria-label': 'Gastos essenciais do mês' });
  const extraIn = dinheiro('extra', T.extra, { id: 'extra', 'aria-label': 'Valor extra por mês' });
  const salvaMes = () => { try { const r = String(rendaIn.value).trim(); T.saida = { renda: r ? lerValor(r, 'Renda') : null, essenciais: lerValor(essIn.value, 'Gastos essenciais') }; T.extra = lerValor(extraIn.value, 'Valor extra'); app.salvar(); } catch (x) { toast(x.message, true); } };
  for (const el of [rendaIn, essIn, extraIn]) el.addEventListener('change', salvaMes);
  const me = SC.minimoExistencial({ renda: mes.renda, debts: T.debts });
  const alerta = ds.length > 0 && me.abaixo && h('section', { class: 'folha pilha', id: 'saida-minimo' }, h('h2', null, 'Não sobra o mínimo para viver'),
    h('p', null, `Depois das parcelas do mês, sobram ${brl(me.sobra)} da sua renda. O `, termo('minimo-existencial', 'mínimo existencial'), ` garantido por lei é ${brl(me.minimo)}.`),
    h('p', { class: 'mudo peq' }, 'Quando as dívidas comem o mínimo, a Lei do Superendividamento permite pedir um plano de pagamento de até 5 anos com todos os credores juntos. Financiamento de imóvel, dívidas com bem em garantia e crédito rural ficam de fora.'),
    h('div', null, h('button', { class: 'bt pri', onclick: () => irDividas(app, { roteiro: true }) }, 'Pedir repactuação (Lei 14.181)')));
  const resumo = {}, detalhes = [h('p', { class: 'mudo', style: { maxWidth: '68ch' } }, 'Bola de neve ou avalanche para escolher a ordem, avaliar a proposta de acordo do credor e saber quando o nome sai do cadastro.')];
  const out = [cab('Sair das dívidas', rota.voltar?.(app), h('button', { class: 'bt', onclick: () => comoFunciona(app) }, 'Como funciona')),
    resumo, alerta,
    h('div', { class: 'duas' }, folha('Suas dívidas', lista, quitadas, h('div', { class: 'linha' }, h('button', { class: 'bt pri', onclick: () => editarDivida(app) }, 'Incluir dívida'), h('button', { class: 'bt', onclick: () => registrato(app) }, 'Copiar do Registrato'))),
      folha('Seu mês', h('p', { class: 'mudo' }, 'Para saber se um acordo cabe no mês e quanto dá para pagar a mais.'), campo(mes.informada ? 'Renda do mês' : 'Renda do mês (do seu plano; pode mudar)', rendaIn), campo('Gastos essenciais', essIn, 'Moradia, mercado, luz, água, transporte e remédios.'),
        campo('Valor extra por mês', extraIn, 'Além das parcelas mínimas, quanto você consegue pôr na quitação.'), h('div', null, h('button', { class: 'bt', onclick: salvaMes }, 'Recalcular'))))];
  if (ds.length) {
    const sim = app.params.sim, dv = sim && ds.find(d => d.id === sim.id), pr = dv && (dv.propostas || []).find(p => p.id === sim.prop);
    const bn = P.simulaDividas(ds, T.extra, 'bola'), av = P.simulaDividas(ds, T.extra, 'avalanche');
    const bloco = (titulo, x, desc) => h('section', { class: 'folha pilha' }, h('h2', null, titulo), h('p', { class: 'mudo peq' }, desc),
      x.ok ? h('dl', { class: 'trio' }, h('div', null, h('dt', null, 'Prazo'), h('dd', null, anos(x.meses))), h('div', null, h('dt', null, 'Juros pagos'), h('dd', null, brl(x.juros)))) : h('p', { class: 'nota erro' }, 'Com esses valores, as dívidas não acabam em 50 anos. Aumente o valor extra ou renegocie os juros.'),
      x.ok && h('ol', { class: 'passos-num' }, x.ordem.map(o => h('li', null, `${o.nome}: quitada no mês ${o.mes}`))));
    if (pr && pr.parcela > 0) {
      const a = SC.avaliaProposta(pr), lista2 = SC.listaComAcordo(ds, dv.id, pr, a), ab = P.simulaDividas(lista2, T.extra, 'avalanche'), dj = av.ok && ab.ok ? av.juros - ab.juros : null;
      out.push(h('section', { class: 'folha pilha', id: 'sim-acordo' }, h('h2', null, `Simulação com o acordo de ${dv.name}`),
        h('p', { class: 'frase' }, !ab.ok ? 'Mesmo com o acordo, as dívidas não acabam em 50 anos.' : dj == null ? `Com o acordo, tudo acaba em ${anos(ab.meses)}.` : `Com o acordo, tudo acaba em ${anos(ab.meses)} e os juros ${dj >= 0 ? `caem ${brl(dj)}` : `sobem ${brl(-dj)}`}.`),
        h('p', { class: 'mudo peq' }, `Avalanche com ${dv.name} trocada por ${pr.n} parcelas de ${brl(pr.parcela)}${a.situacao === 'ok' ? ` a ${pctF(a.juros)} ao mês` : ''}. A entrada não entra na conta.`),
        h('div', null, h('button', { class: 'bt txt', onclick: () => irDividas(app) }, 'Voltar à simulação sem o acordo'))));
    }
    let veredito = '';
    if (bn.ok && av.ok) { const dj = bn.juros - av.juros, dm = bn.meses - av.meses; veredito = dj > 0 ? `A avalanche economiza ${brl(dj)} de juros${dm > 0 ? ` e termina ${plural(dm, 'mês', 'meses')} antes` : ''}. A bola de neve quita a primeira dívida mais cedo, o que ajuda a manter o ânimo.` : dj < 0 ? `Aqui a bola de neve sai mais barata, em ${brl(-dj)}.` : 'Com essas dívidas, os dois jeitos dão o mesmo resultado.'; }
    if (rota.resumo !== false) out[out.indexOf(resumo)] = (resumoTela({ rotulo: 'Em dívidas', valor: brl(ds.reduce((t, d) => t + d.balance, 0)), frase: [av.ok ? `Pela avalanche, tudo acaba em ${anos(av.meses)}, com ${brl(av.juros)} de juros.` : 'Com esses valores, as dívidas não acabam em 50 anos.', veredito].filter(Boolean).join(' ') }));
    detalhes.push(veredito && h('p', { class: 'frase' }, veredito), h('div', { class: 'duas' }, bloco(termo('bola-de-neve', 'Bola de neve'), bn, 'Menor saldo primeiro.'), bloco(termo('avalanche', 'Avalanche'), av, 'Maior juro primeiro.')), h('p', { class: 'mudo peq' }, 'Simulação com juros compostos mensais e pagamento total constante. Não considera multas, IOF nem mudanças de taxa.'));
  }
  const D = SC.DESENROLA, aberto = SC.programaAberto(D, hj);
  detalhes.push(h('div', { class: 'sanfona' },
    h('details', null, h('summary', null, 'Quando o nome sai do cadastro'), h('ul', null,
      h('li', null, 'Depois do pagamento integral, o credor tem 5 dias úteis para pedir a exclusão do seu nome (Súmula 548 do STJ). A data que o app mostra é estimada: não conta feriados da sua cidade.'),
      h('li', null, 'Mesmo sem pagar, a anotação fica no máximo 5 anos, contados do dia seguinte ao vencimento. A dívida não some: só sai do cadastro.'),
      h('li', null, 'No acordo parcelado, peça ao credor, por escrito, a data em que o nome sai.'))),
    h('details', null, h('summary', null, `${D.nome}${aberto ? '' : ` (encerrado em ${dataBR(D.ate)})`}`),
      h('p', { class: 'mudo peq' }, aberto ? 'Regras do programa:' : 'A adesão acabou. As regras servem de régua para comparar a proposta que você recebeu:'), h('ul', null, D.regras.map(r => h('li', null, r))),
      h('p', { class: 'peq' }, linkOficial(D.fonte, 'Página do programa no Ministério da Fazenda'), ` (conferida em ${dataBR(D.conferido)}).`)),
    h('details', null, h('summary', null, 'Não cabe nada no mês?'), h('p', null, ['Se as parcelas deixam menos de ', brl(SC.REGRAS.minimo.valor), ' da renda, a ', termo('superendividamento', 'Lei do Superendividamento'), ' permite pedir um plano com todos os credores. O app monta um rascunho com os seus números.']),
      h('div', null, h('button', { class: 'bt', onclick: () => irDividas(app, { roteiro: true }) }, 'Ver o rascunho do pedido')))),
    h('p', { class: 'mudo peq' }, 'A Gaveta não indica banco, credor nem empréstimo e não dá parecer jurídico. Desconfie de quem cobra para "limpar o nome": use os canais oficiais do credor, o Procon ou a Defensoria.'));
  out.push(verDetalhes('dividas', ds.length ? 'Ver bola de neve e avalanche, prazos do cadastro e a lei' : 'Ver prazos do cadastro e a lei', ...detalhes));
  return out.filter(x => x && x !== resumo);
}

/* ---------- Tela Dívidas e empréstimos ---------- */
const MODOS = [['devo', 'Eu devo'], ['medevem', 'Me devem']];
/** Os dois lados: dívidas em aberto (com a previsão da avalanche) mais o que você pegou com pessoas, e o que te devem. */
export function totais(app) {
  const T = app.state.tools, ds = dividasAbertas(T.debts || []), emDividas = ds.reduce((t, d) => t + d.balance, 0), E = totaisEmprestimos(app);
  const av = ds.length ? P.simulaDividas(ds, T.extra, 'avalanche') : null;
  return { ds, emDividas, comPessoas: E.pagar, devo: emDividas + E.pagar, medevem: E.receber, pessoas: E.pessoas.filter(x => x.liquido > 0).length, av };
}
function topo(t) {
  const devoFrase = [t.ds.length ? `${brl(t.emDividas)} em ${plural(t.ds.length, 'dívida', 'dívidas')}${t.comPessoas ? ` e ${brl(t.comPessoas)} com pessoas` : ''}.` : t.comPessoas ? `${brl(t.comPessoas)} com pessoas.` : 'Nenhuma dívida anotada.',
    t.av && (t.av.ok ? `Pela avalanche, as dívidas acabam em ${anos(t.av.meses)}.` : 'Com esses valores, as dívidas não acabam em 50 anos.')].filter(Boolean).join(' ');
  const medevemFrase = t.medevem ? `${plural(t.pessoas, 'pessoa te deve', 'pessoas te devem')}.` : 'Ninguém te deve agora.';
  return h('div', { class: 'div-topo' },
    resumoTela({ rotulo: 'Eu devo', valor: brl(t.devo), tom: t.devo ? 'neg' : 'pos', frase: devoFrase }),
    resumoTela({ rotulo: 'Me devem', valor: brl(t.medevem), tom: t.medevem ? 'pos' : null, frase: medevemFrase }));
}
/** Na tela fundida, a ferramenta fica com esta rota: simular, rascunho e voltar continuam aqui. */
const ROTA_FUNDIDA = { tela: TELA, base: { modo: 'devo' }, ativo: app => location.hash === '#' + TELA && modoAtual(app, MODOS, 'devo') === 'devo', voltar: null, resumo: false };
function tela(app, titulo) {
  const t = totais(app), padrao = t.devo || !t.medevem ? 'devo' : 'medevem', modo = modoAtual(app, MODOS, padrao);
  // O rascunho do pedido de repactuação é uma página própria (com o botão de voltar às dívidas).
  if (modo === 'devo' && app.params.roteiro) return telaSairDividas(app, ROTA_FUNDIDA);
  const corpo = modo === 'devo'
    ? [t.comPessoas > 0 && h('p', { class: 'nota linha' }, h('span', { style: { flex: '1 1 220px' } }, `Você também deve ${brl(t.comPessoas)} a pessoas (empréstimos entre amigos e família).`), h('button', { class: 'bt txt', onclick: () => app.ir(TELA, { modo: 'medevem' }) }, 'Ver em Me devem')),
      embutir(app, a => telaSairDividas(a, ROTA_FUNDIDA))]
    : embutir(app, (a, tt) => telaEmprestimos(a, tt, { voltar: false, resumo: false }), 'Quem me deve');
  return [cab(titulo),
    h('div', { class: 'pilha div-fundida' }, topo(t), seletorModos(app, TELA, MODOS, modo, 'Eu devo ou me devem'), corpo)];
}

export const TELAS = { [TELA]: ['Dívidas e empréstimos', tela] };
