// Tela "Conferir cobranças": o que sai sem você ver.
// Aba 1: assinaturas e contas que se repetem, que subiram, que vieram duas vezes ou que você pode ter esquecido.
// Aba 2: banco e cartão (pacote, tarifas, juros do especial, rotativo, IOF, anuidade) em 12 meses, com o texto para pedir os serviços gratuitos.
// O app só calcula e mostra: não envia pedido, não abre o banco e não diz que uma cobrança é ilegal.
// As duas abas também aparecem em "Contratos e assinaturas" (js/contratos.js), nos modos Assinaturas e Banco e cartão.
import { h, brl, dia, plural, toast, campo, janela, vibra, barras, mesNome, resumoTela, verDetalhes } from './ui.js';
import * as C from './cobrancas-calc.js';
import { novaRegra, MAX_REGRAS } from './recorrentes-calc.js';

const TELA = 'cobrancas';
const ABAS = [['assinaturas', 'Assinaturas e contas que subiram'], ['banco', 'Banco e cartão']];
const cab = t => h('div', { class: 'cab' }, h('h1', null, t));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const hoje = () => C.hojeLocal();
const st = app => (app.state.cobrancas ||= C.cobVazio());
const FREQ = { mensal: 'todo mês', anual: 'todo ano' }, TIPO = { assinatura: 'Assinatura', conta: 'Conta da casa', outro: 'Cobrança que se repete' };
const abertos = new Set(); // cartões abertos nesta visita (não vai para o cofre)
let mediaBC = null, taxaDigitada = ''; // média do especial buscada no BC e taxa digitada: só nesta visita

async function copiar(texto, caixa) {
  try { await navigator.clipboard.writeText(texto); toast('Texto copiado. Cole no chat, e-mail ou SAC.'); }
  catch { caixa?.focus(); caixa?.select(); toast('Não consegui copiar sozinho. O texto ficou selecionado: copie e cole.', true); }
}
const caixaTexto = (texto, rotulo) => h('textarea', { name: 'texto', rows: 7, maxlength: 2000, 'aria-label': rotulo, class: 'cob-texto' }, texto);

/* ---------- Ações da aba 1 ---------- */
function naoE(app, i, rotulo = 'Não é assinatura') {
  C.marcaNaoE(app.state, i.chave); app.salvar(); vibra();
  toast(`${i.nome}: ${rotulo.toLowerCase()}. Os parecidos também saem.`, false, { rotulo: 'Desfazer', fn: () => { C.desfazNaoE(app.state, i.chave); app.salvar(); } });
}
function manter(app, i) {
  C.mantem(app.state, i.chave); app.salvar(); vibra();
  toast(`Certo, ${i.nome} fica como conhecida.`, false, { rotulo: 'Desfazer', fn: () => { C.desfazMantem(app.state, i.chave); app.salvar(); } });
}
function virarRecorrente(app, i) {
  const s = app.state, R = s.recur; if (!R) return toast('Não consegui criar a regra agora.', true);
  if (R.rules.length >= MAX_REGRAS) return toast(`O limite é de ${MAX_REGRAS} lançamentos automáticos.`, true);
  const r = novaRegra(C.modeloRegra(i, s.centers.map(c => c.id), hoje())); if (!r) return toast('Não consegui criar a regra com estes dados.', true);
  R.rules.push(r); app.salvar(); vibra();
  toast(`${i.nome} virou lançamento automático (${FREQ[i.freq]}, a partir de ${dia(r.start)}).`, false, { rotulo: 'Desfazer', fn: () => { R.rules = R.rules.filter(x => x.id !== r.id); app.salvar(); } });
}
function cancelar(app, i) {
  const caixa = caixaTexto(C.textoCancelarAssinatura(i.nome), 'Texto do pedido de cancelamento');
  return janela(`Cancelar ${i.nome}`, h('div', { class: 'pilha' },
    h('p', null, 'Cancele pelo app ou site do próprio serviço (em Conta, Assinatura ou Plano). Se não achar, mande este texto pelo chat ou e-mail de atendimento. Você pode mudar o texto antes de copiar.'),
    caixa, h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt', onclick: () => copiar(caixa.value, caixa) }, 'Copiar texto')),
    h('p', { class: 'mudo peq' }, 'A Gaveta não envia nada. Guarde o número de protocolo. Depois de pedir, toque em "Já pedi": se a cobrança voltar, a Gaveta avisa.')),
  { ok: 'Já pedi o cancelamento', cancelar: 'Fechar', onOk: () => {
    C.marcaPedido(app.state, { chave: i.chave, nome: i.nome, valor: i.valor }, hoje()); app.salvar();
    toast(`Anotado: você pediu o cancelamento de ${i.nome} em ${dia(hoje())}.`, false, { rotulo: 'Desfazer', fn: () => { C.desfazPedido(app.state, i.chave); app.salvar(); } });
  } });
}

/* ---------- Aba 1: assinaturas e contas ---------- */
function chips(i) {
  return [
    i.cobrouDepois && h('span', { class: 'chip atrasada' }, 'cobrou depois do pedido'),
    i.duplicada.length > 0 && h('span', { class: 'chip atrasada' }, `${i.duplicada[0].n} vezes em ${mesNome(i.duplicada[0].ym).toLowerCase()}`),
    i.subiu && h('span', { class: 'chip hoje' }, `subiu ${String(i.subiu.pct).replace('.', ',')}%`),
    i.esquecida && h('span', { class: 'chip cob-esq' }, 'pode ter esquecido'),
    i.pedido && !i.cobrouDepois && h('span', { class: 'chip' }, `cancelamento pedido em ${dia(i.pedido.em)}`),
    !i.esquecida && !i.pedido && (i.acompanhada || i.mantida) && h('span', { class: 'chip paga' }, i.acompanhada === 'recorrente' ? 'já é automático' : i.acompanhada === 'conta' ? 'está nas contas a vencer' : 'você conhece'),
  ].filter(Boolean);
}
function cartao(app, i) {
  const s = app.state, txs = s.tx.filter(t => i.txIds.includes(t.id)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8);
  const explica = [
    i.subiu && h('p', null, `Era ${brl(i.subiu.de)} e passou a ${brl(i.subiu.para)} em ${dia(i.subiu.em)}: ${brl(i.subiu.porAno)} a mais por ano.`),
    i.duplicada.map(d => h('p', null, `Em ${mesNome(d.ym).toLowerCase()} veio ${d.n} vezes (${brl(d.soma)} no total). Se foi engano, peça o estorno do valor a mais ao serviço. Se o lançamento entrou repetido na Gaveta, use `, h('a', { href: '#duplicados' }, 'Repetidos'), '.')),
    i.cobrouDepois && h('p', null, `Você pediu o cancelamento em ${dia(i.pedido.em)}, mas houve cobrança depois. Copie o pedido de novo e cite o protocolo.`),
    i.esquecida && h('p', null, 'Ela se repete e não está nos lançamentos automáticos nem nas contas a vencer. Se ainda usa, deixe automática para entrar na previsão. Se não usa mais, cancele.'),
  ];
  const botoes = [
    !i.acompanhada && h('button', { class: 'bt' + (i.esquecida ? ' pri' : ''), onclick: () => virarRecorrente(app, i) }, 'Virar recorrente'),
    i.esquecida && h('button', { class: 'bt', onclick: () => manter(app, i) }, 'Já sei, manter'),
    h('button', { class: 'bt', onclick: () => cancelar(app, i) }, i.pedido ? 'Ver o pedido' : 'Quero cancelar'),
    i.pedido && h('button', { class: 'bt txt', onclick: () => { C.desfazPedido(s, i.chave); app.salvar(); toast('Pedido de cancelamento tirado.'); } }, 'Não pedi'),
    h('button', { class: 'bt txt', onclick: () => naoE(app, i) }, 'Não é assinatura'),
  ].filter(Boolean);
  return h('li', { class: 'cob-item', id: 'cob-' + i.chave.replace(/[^a-z0-9]+/g, '-') },
    h('details', { open: abertos.has(i.chave) || null, ontoggle: e => { if (e.target !== e.currentTarget) return; if (e.currentTarget.open) abertos.add(i.chave); else abertos.delete(i.chave); } },
      h('summary', null,
        h('span', { class: 'cob-nome' }, h('strong', null, i.nome), h('small', { class: 'mudo' }, `${TIPO[i.tipo]} · ${FREQ[i.freq]} · ${brl(i.valor)}`), h('span', { class: 'linha cob-chips' }, chips(i))),
        h('span', { class: 'cob-ano num' }, h('strong', null, brl(i.porAno)), h('small', { class: 'mudo' }, 'por ano'))),
      h('div', { class: 'pilha j cob-corpo' }, explica,
        h('p', { class: 'mudo peq' }, `${plural(i.vezes, 'cobrança', 'cobranças')}, a última em ${dia(i.ultima)}${i.conta ? ` (${i.conta})` : ''}. Próxima esperada: ${dia(i.proxima)}.`),
        txs.length > 0 && h('ul', { class: 'cob-tx' }, txs.map(t => h('li', { class: 'linha' }, h('span', null, dia(t.date), ' ', t.desc), h('span', { class: 'num empurra' }, brl(t.amount))))))),
    h('div', { class: 'linha cob-botoes' }, botoes));
}
export function abaAssinaturas(app) {
  const K = C.cacador(app.state, hoje()), olhar = K.itens.filter(C.precisaOlhar), resto = K.itens.filter(i => !C.precisaOlhar(i) && i.tipo !== 'outro'), outras = K.itens.filter(i => !C.precisaOlhar(i) && i.tipo === 'outro');
  if (!K.itens.length) return [folha(null,
    h('p', { class: 'frase' }, 'Nenhuma assinatura ou conta que se repete por aqui.'),
    h('p', null, 'A Gaveta procura nos seus lançamentos o que é cobrado todo mês ou todo ano: streaming, apps, academia, seguros, clubes, luz, internet. Com 2 ou 3 meses de extrato ou fatura importados, elas aparecem aqui.'),
    h('div', { class: 'linha' }, h('button', { class: 'bt pri', onclick: () => app.ir('importar') }, 'Importar extrato ou fatura')))];
  // Topo: quanto por mês e o que pede atenção agora. "Tudo em ordem", os outros pagamentos e a explicação ficam recolhidos.
  return [
    resumoTela({ rotulo: 'Assinaturas e contas por mês', valor: brl(Math.round(K.porAno / 12)), tom: olhar.length ? 'acc' : null,
      frase: `Assinaturas e contas que se repetem custam ${brl(K.porAno)} por ano.${olhar.length ? ` ${plural(olhar.length, 'pede', 'pedem')} um olhar agora.` : ''}` }),
    olhar.length > 0 && folha(`Para olhar agora (${olhar.length})`, h('ul', { class: 'cob-lista' }, olhar.map(i => cartao(app, i)))),
    verDetalhes('cobrancas-assinaturas', resto.length ? `Ver tudo em ordem (${resto.length}) e mais detalhes` : 'Ver detalhes',
      folha(null,
        h('dl', { class: 'trio' }, [['Pode ter esquecido', String(K.esquecidas)], ['Subiram', String(K.subiram)], ['Vieram 2 vezes', String(K.duplicadas)]].map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b)))),
        h('p', { class: 'mudo peq' }, 'Por ano = o último valor × 12 (ou × 1, se é anual). Por mês = o valor por ano ÷ 12. O que não é assinatura sai com "Não é assinatura", e os parecidos também. Nada é cancelado pela Gaveta.')),
      resto.length > 0 && folha(`Tudo em ordem (${resto.length})`, h('ul', { class: 'cob-lista' }, resto.map(i => cartao(app, i)))),
      outras.length > 0 && folha(null, h('details', { class: 'cob-outras' }, h('summary', null, h('h2', null, `Outros pagamentos que se repetem (${outras.length})`)),
        h('p', { class: 'mudo peq' }, `Mesmo valor todo mês, sem nome de assinatura conhecido: ${brl(K.outrosPorAno)} por ano. Pode ser diarista, mensalidade ou uma compra parcelada sem o número da parcela. Se não for cobrança fixa, toque em "Não é assinatura".`),
        h('ul', { class: 'cob-lista' }, outras.map(i => cartao(app, i)))))),
  ];
}
/* ---------- Aba 2: banco e cartão ---------- */
function pedirPacote(app, R) {
  const p = R.pacote, caixa = caixaTexto(C.textoCancelarPacote(p.nome), 'Texto do pedido ao banco');
  return janela('Pedir os serviços gratuitos', h('div', { class: 'pilha' },
    h('p', null, 'Mande pelo chat do app do banco, pelo SAC ou leve à agência. Troque [agência e conta] pelos seus dados antes de enviar: a Gaveta não guarda agência nem conta.'),
    caixa, h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt', onclick: () => copiar(caixa.value, caixa) }, 'Copiar texto')),
    h('p', { class: 'mudo peq' }, 'Se o banco disser que não, peça a resposta por escrito com protocolo. A Gaveta não envia nada.')),
  { ok: 'Já pedi', cancelar: 'Fechar', onOk: () => {
    C.marcaPedido(app.state, { chave: 'pacote:' + p.chave, nome: p.nome, valor: p.valor, tipo: 'banco' }, hoje()); app.salvar();
    toast(`Anotado em ${dia(hoje())}. Se o pacote for cobrado de novo, a Gaveta avisa.`, false, { rotulo: 'Desfazer', fn: () => { C.desfazPedido(app.state, 'pacote:' + p.chave); app.salvar(); } });
  } });
}
function folhaPacote(app, R) {
  const p = R.pacote, sq = R.saques;
  return folha('Você precisa do pacote?',
    h('p', null, `O último pacote cobrado foi ${brl(p.valor)} (${dia(p.ultima)}): ${brl(p.anual)} por ano. Os serviços essenciais custam R$ 0, por lei.`),
    h('details', null, h('summary', null, 'O que é grátis em toda conta corrente'), h('ul', { class: 'cob-ess' }, C.NORMAS.essenciais.map(e => h('li', null, e))),
      h('p', { class: 'mudo peq' }, 'Na poupança: 2 saques, 2 transferências para conta do mesmo titular e 2 extratos por mês. Você também pode pagar só os serviços avulsos que usar.')),
    R.meses > 0 && h('p', { class: sq.cabeNosGratis ? 'nota' : 'nota aviso' }, sq.max
      ? `Você fez em média ${String(sq.media).replace('.', ',')} saques por mês (no máximo ${sq.max}). ${sq.cabeNosGratis ? 'Cabe nos 4 saques grátis.' : 'Passa dos 4 grátis em algum mês: compare o pacote com o preço do saque avulso.'}`
      : 'Não achei saques nos seus lançamentos: os 4 saques grátis por mês parecem bastar.'),
    p.cobrouDepois && h('p', { class: 'nota aviso' }, h('strong', null, 'O banco ainda cobrou o pacote. '), `Você pediu em ${dia(p.pedido.em)}. Copie o pedido de novo e cite o protocolo.`),
    p.pedido && !p.cobrouDepois && h('p', { class: 'nota' }, `Você pediu o cancelamento em ${dia(p.pedido.em)}. Se cobrar de novo, a Gaveta avisa.`),
    h('div', { class: 'linha' }, h('button', { class: 'bt pri', onclick: () => pedirPacote(app, R) }, 'Copiar pedido de cancelamento'),
      p.pedido && h('button', { class: 'bt txt', onclick: () => { C.desfazPedido(app.state, p.pedido.chave); app.salvar(); } }, 'Não pedi')));
}
function folhaEspecial(R) {
  const taxa = h('input', { name: 'taxa', inputmode: 'decimal', autocomplete: 'off', placeholder: 'Ex.: 7,9', value: taxaDigitada });
  const res = h('div', { class: 'pilha j', 'aria-live': 'polite' }), status = h('p', { class: 'mudo peq', 'aria-live': 'polite' });
  const mostra = () => {
    taxaDigitada = taxa.value; const v = parseFloat(taxa.value.replace(',', '.')), c = C.comparaEspecial(v, mediaBC?.valor);
    res.replaceChildren(...(c ? [h('p', { class: c.acimaDoTeto ? 'nota aviso' : 'nota' }, `${String(c.taxa).replace('.', ',')}% ao mês dá cerca de ${String(c.anual).replace('.', ',')}% ao ano. `,
      c.acimaDoTeto ? `Passa do teto de ${C.NORMAS.tetoEspecial}% ao mês para pessoa física e MEI: pergunte ao banco e peça revisão.` : `Fica dentro do teto de ${C.NORMAS.tetoEspecial}% ao mês.`,
      c.media ? ` A média dos bancos em ${mediaBC.data.slice(3)} foi ${String(c.media).replace('.', ',')}% ao mês (Banco Central)${c.acimaDaMedia ? ': a sua está acima.' : '.'}` : '')] : []));
  };
  taxa.addEventListener('input', mostra); mostra();
  const busca = h('button', { type: 'button', class: 'bt txt', onclick: async () => {
    busca.disabled = true; status.textContent = 'Buscando no Banco Central…';
    try {
      const r = await fetch(`https://api.bcb.gov.br/dados/serie/bcdata.sgs.${C.NORMAS.serieEspecial}/dados/ultimos/1?formato=json`, { signal: AbortSignal.timeout?.(10000) });
      const x = C.leSerieBC(r.ok ? await r.json() : null); if (!x) throw new Error('resposta vazia');
      mediaBC = x; status.textContent = `Média dos bancos: ${String(x.valor).replace('.', ',')}% ao mês (${x.data.slice(3)}).`; mostra();
    } catch { status.textContent = 'Não consegui buscar a média agora. Tente mais tarde.'; }
    busca.disabled = false;
  } }, 'Ver a média dos bancos');
  return folha('Cheque especial',
    h('p', null, `Você pagou ${brl(R.especial.total)} de juros do cheque especial${R.especial.meses.length ? ` em ${plural(R.especial.meses.length, 'mês', 'meses')}` : ''}. Desde 2020, ele pode cobrar no máximo ${C.NORMAS.tetoEspecial}% ao mês de pessoa física e MEI.`),
    campo('Taxa do seu contrato, em % ao mês (opcional)', taxa, 'Está no app do banco, em Limite da conta ou Cheque especial. Fica só nesta tela.'), res,
    h('div', { class: 'linha' }, busca), status);
}
export function abaBanco(app) {
  const R = C.raioX(app.state, hoje());
  const fontes = h('p', { class: 'mudo peq' }, `Normas conferidas em ${dia(C.NORMAS.consulta)}: `, C.NORMAS.fontes.filter(([u]) => C.urlPermitida(u)).map(([u, n], k) => [k ? '; ' : '', h('a', { href: u, target: '_blank', rel: 'noopener noreferrer' }, n)]),
    '. Os valores são o que veio nos seus extratos e faturas: a Gaveta não recalcula juros nem IOF. Se algo parecer errado, pergunte ao banco.');
  if (!R.grupos.length) return [folha(null,
    h('p', { class: 'frase' }, R.meses ? 'Não achei tarifas nem juros do banco nos últimos 12 meses.' : 'Ainda não há extratos para conferir.'),
    h('p', null, 'Aqui aparecem pacote de serviços, tarifas avulsas, juros do cheque especial, rotativo e atraso do cartão, IOF e anuidade. Importe o extrato da conta e a fatura do cartão (OFX, CSV ou PDF).'),
    h('div', { class: 'linha' }, h('button', { class: 'bt pri', onclick: () => app.ir('importar') }, 'Importar extrato ou fatura'))), fontes];
  const periodo = R.estimativa ? `cerca de ${brl(R.anual)} por ano` : `${brl(R.total)} em 12 meses`, porMes = Math.round((R.estimativa ? R.anual : R.total) / 12), p = R.pacote;
  // Topo: quanto banco e cartões custam por mês e, se houver pacote, o pedido dos serviços gratuitos. O resto fica recolhido.
  return [
    resumoTela({ rotulo: R.estimativa ? 'Banco e cartões por mês (estimativa)' : 'Banco e cartões por mês', valor: brl(porMes), tom: 'acc',
      frase: `Banco e cartões custaram ${periodo}.`,
      acoes: p && !p.pedido ? [['Pedir os serviços gratuitos', () => pedirPacote(app, R)]] : [] }),
    p?.cobrouDepois && h('p', { class: 'nota aviso' }, h('strong', null, 'O banco ainda cobrou o pacote. '), 'Veja em Você precisa do pacote?, nos detalhes.'),
    verDetalhes('cobrancas-banco', 'Ver por tipo, o pacote e os juros',
      folha(null,
        R.estimativa && h('p', { class: 'mudo peq' }, `Estimativa: só há ${plural(R.meses, 'mês', 'meses')} de lançamentos (${brl(R.total)}), então a conta é a média × 12.`),
        barras(R.grupos.map(g => ({ nome: g.nome, valor: g.anual, texto: brl(g.anual), onclick: () => { const d = document.getElementById('cob-g-' + g.id); if (d) { d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'start' }); } } }))),
        h('p', { class: 'mudo peq' }, 'Toque num tipo para ver os lançamentos. Se algum não é custo do banco, toque em "Não é tarifa".')),
      p && folhaPacote(app, R),
      R.especial.total > 0 && folhaEspecial(R),
      R.grupos.some(g => g.id === 'cartao') && folha('Rotativo e atraso do cartão',
        h('p', null, 'Desde 2024, juros e encargos do rotativo e do parcelamento da fatura não podem passar do valor da dívida original (Lei 14.690/2023). Pagar a fatura inteira evita esses juros.'),
        h('p', { class: 'mudo peq' }, 'Se a dívida está difícil, veja Sair das dívidas para comparar propostas.')),
      folha('Lançamentos por tipo', h('div', { class: 'pilha j' }, R.grupos.map(g => h('details', { id: 'cob-g-' + g.id, class: 'cob-grupo' },
        h('summary', null, h('span', null, g.nome), h('span', { class: 'num' }, brl(g.total))),
        h('ul', { class: 'cob-tx' }, g.itens.slice(0, 60).map(t => h('li', { class: 'linha' },
          h('span', null, dia(t.date), ' ', t.desc, t.amount > 0 && h('small', { class: 'mudo' }, ' (estorno)')), h('span', { class: 'num empurra' }, brl(t.amount)),
          h('button', { class: 'bt txt', 'aria-label': `Não é tarifa: ${t.desc}`, onclick: () => naoE(app, { chave: t.chave, nome: t.desc }, 'Não é tarifa') }, 'Não é tarifa')))),
        g.itens.length > 60 && h('p', { class: 'mudo peq' }, `E mais ${g.itens.length - 60}.`))))),
      folha('Extrato anual de tarifas', h('p', null, `Todo ano, até 28 de fevereiro, o banco deve liberar o extrato com as tarifas, juros e multas do ano anterior (art. 19 da Res. CMN 3.919/2010). Peça no app ou na agência e compare com esta tela.`)),
      fontes),
  ];
}

/* ---------- Tela ---------- */
function tela(app, t) {
  st(app);
  const aba = ABAS.some(([k]) => k === app.params.aba) ? app.params.aba : 'assinaturas';
  const nav = h('div', { class: 'abas cob-abas', role: 'tablist', 'aria-label': 'O que conferir' }, ABAS.map(([k, n]) => h('button', { type: 'button', role: 'tab', id: 'cob-aba-' + k, 'aria-selected': String(k === aba), 'aria-controls': 'cob-painel', onclick: () => { if (k !== aba) app.ir(TELA, { aba: k }); } }, n)));
  return [cab(t), nav, h('div', { class: 'pilha cob', id: 'cob-painel', role: 'tabpanel', 'aria-labelledby': 'cob-aba-' + aba }, (aba === 'banco' ? abaBanco : abaAssinaturas)(app))];
}

export const TELAS = { [TELA]: ['Conferir cobranças', tela] };

/** No máximo 2 avisos: pedido de cancelamento desrespeitado, cobrança dupla, preço que subiu, tarifas do último extrato, especial seguido, extrato anual em fevereiro. */
export function avisos(app) {
  if (!app.state?.tx?.length) return [];
  return C.avisosCobrancas(app.state, hoje()).map(a => [a.texto, a.aba === 'banco' ? 'Ver banco e cartão' : 'Ver cobranças', () => app.ir('contratos', { modo: a.aba === 'banco' ? 'banco' : 'assinaturas' })]);
}
export function blocoVisao() { return null; }
