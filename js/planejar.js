// Telas novas: Planejamento do mês, Ferramentas, Como usar, Sobre e o passo a passo do primeiro acesso.
import { FERR_EXTRAS } from './extras.js';
import * as AU from './autonomo.js';
import { SINONIMOS, chaveItem, montarCatalogo, buscarItens, ehNovo } from './busca-calc.js';
import { blocoPergunte } from './pergunte.js';
import { h, brl, brl0, dec, pct, mesNome, plural, toast, campo, janela, confirmar, icone, resumoTela, verDetalhes } from './ui.js';
import { parseMoney } from './parsers.js';
import { months, mesLocal } from './finance.js';
import { uid, dividasAbertas, dividasQuitadas, MAX_DIVIDAS } from './state.js';
import * as P from './plano.js';
import { termo } from './glossario.js';
import * as SC from './saida-calc.js';
import { taxaAtual } from './taxas.js';
const GID = { kakebo: 'kakebo', r503020: 'r503020', basezero: 'base-zero', envelopes: 'envelopes', potes: 'seis-potes', pague: 'pague-se-primeiro' }; // método → verbete do glossário

const cab = (t, ...a) => h('div', { class: 'cab' }, h('h1', null, t), a.some(Boolean) && h('div', { class: 'acoes' }, a.filter(Boolean)));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const reais = c => c ? (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
const dinheiro = (name, c, p = {}) => h('input', { name, inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', value: reais(c), ...p });
const lerValor = (v, rotulo) => { const s = String(v ?? '').trim(); if (!s) return 0; const n = parseMoney(s); if (n == null || n < 0) throw new Error(`${rotulo}: informe um valor como 1.250,00.`); return n; };
const nivel = n => h('span', { class: 'nivel', 'aria-label': ['', 'Pouco trabalho', 'Trabalho médio', 'Bastante trabalho'][n] }, [1, 2, 3].map(i => h('i', { class: i <= n ? 'on' : null })));
const anos = m => m < 12 ? plural(m, 'mês', 'meses') : `${plural(m, 'mês', 'meses')} (${dec(m / 12)} anos)`;
const mesesDados = s => months(s);

/* ---------- Figuras: como cada método divide o dinheiro ---------- */
function divisao(chave) {
  const seg = (w, cls, txt) => h('span', { class: 'seg ' + cls, style: { flexGrow: String(w) } }, txt);
  const fig = {
    kakebo: [seg(15, 'g6', 'meta'), seg(40, 'g1', 'sobrev.'), seg(22, 'g2', 'opcionais'), seg(12, 'g3', 'cultura'), seg(11, 'g4', 'extras')],
    r503020: [seg(50, 'g1', '50%'), seg(30, 'g2', '30%'), seg(20, 'g3', '20%')],
    basezero: [seg(30, 'g1', ''), seg(18, 'g2', ''), seg(14, 'g3', ''), seg(12, 'g4', ''), seg(10, 'g5', ''), seg(16, 'g6', 'poupar'), h('span', { class: 'zero' }, '= 0')],
    envelopes: null,
    potes: [seg(55, 'g1', '55%'), seg(10, 'g3', '10'), seg(10, 'g5', '10'), seg(10, 'g6', '10'), seg(10, 'g2', '10'), seg(5, 'g4', '5')],
    pague: [seg(20, 'g6', '20%'), seg(80, 'g1', 'livre para gastar')],
  }[chave];
  if (chave === 'envelopes') return h('div', { class: 'envs', 'aria-hidden': 'true' }, [[70, 'g1'], [100, 'g2'], [35, 'g3'], [0, 'g4']].map(([v, c]) => h('span', { class: 'env' }, h('i', { class: c, style: { height: v + '%' } }))), h('span', { class: 'mudo peq' }, 'limite por categoria'));
  return h('div', { class: 'divisao', 'aria-hidden': 'true' }, fig);
}

/* ---------- Conteúdo de "Como funciona" ---------- */
const COMO = {
  kakebo: {
    ideia: ['Kakebo (ou kakeibo) quer dizer "livro de contas da casa" em japonês. A proposta é anotar os gastos com atenção e pensar sobre eles, mais do que cortar tudo.', 'No começo do mês você diz quanto quer poupar. O resto é o que dá para gastar, separado em quatro grupos: sobrevivência, opcionais, cultura e extras.', 'No fim do mês você responde quatro perguntas: quanto dinheiro tem, quanto queria poupar, quanto gastou e como pode melhorar.'],
    app: ['Defina a renda do mês e a meta de poupança em Ajustar renda e meta.', 'Confira em que grupo cada centro de custo entra. O app já sugere uma divisão.', 'Acompanhe semana a semana quanto saiu e quanto ainda cabe.', 'No fim do mês, responda as quatro perguntas e anote o que quer mudar.'],
    historia: 'Criado em 1904 por Motoko Hani, considerada a primeira jornalista mulher do Japão. Ela publicou o primeiro kakebo numa revista feminina para ajudar as donas de casa a controlar o orçamento da família. Mais de cem anos depois, o método segue em uso no Japão e ganhou o mundo com livros e cadernos próprios.',
  },
  r503020: {
    ideia: ['A renda depois dos impostos se divide em três partes: 50% para necessidades, 30% para desejos e 20% para o futuro.', 'Necessidades são as contas que você teria de pagar de qualquer jeito: moradia, mercado, transporte, saúde. Desejos são o que melhora a vida, mas daria para cortar. Os 20% vão para reserva, investimentos ou quitar dívidas.', 'Não precisa planejar cada categoria. Basta olhar se as três partes ficaram perto da regra.'],
    app: ['Confira quais centros de custo contam como necessidade e quais como desejo.', 'O app compara o mês com a regra e mostra onde passou.', 'O que sobra das receitas depois dos gastos conta como os 20%.'],
    historia: 'A regra ficou conhecida com o livro "All Your Worth" (2005), da professora de direito Elizabeth Warren, especialista em falências e mais tarde senadora nos Estados Unidos, escrito com a filha, Amelia Warren Tyagi. Elas buscavam uma divisão simples que funcionasse para famílias de qualquer renda.',
  },
  basezero: {
    ideia: ['Antes de o mês começar, cada real da renda recebe um destino: contas, mercado, lazer, poupança. Você distribui até sobrar zero para distribuir.', 'Zero não quer dizer gastar tudo. A poupança também é um destino e entra na conta.', 'Como nada fica solto, fica fácil ver onde o dinheiro está indo e o que dá para mudar.'],
    app: ['Toque em Distribuir a renda e dê um valor a cada centro de custo e à poupança.', 'O app mostra quanto falta distribuir até chegar a zero.', 'Durante o mês, compare o planejado com o que aconteceu em cada centro.'],
    historia: 'O orçamento base zero nasceu nas empresas. Peter Pyhrr o criou nos anos 1970, quando era gerente de contabilidade da Texas Instruments. Jimmy Carter adotou o método como governador da Geórgia, no orçamento de 1973, e depois o levou ao governo federal dos Estados Unidos. Nas finanças pessoais, a ideia é a mesma: começar do zero todo mês.',
  },
  envelopes: {
    ideia: ['Cada categoria que você quer controlar ganha um envelope com um limite para o mês.', 'Quando o envelope esvazia, os gastos daquele tipo param até o mês seguinte, ou você tira de outro envelope de propósito.', 'Diferente da base zero, você não precisa distribuir a renda toda: só põe limite onde costuma passar do ponto.'],
    app: ['Toque em Definir envelopes e dê um limite às categorias que quer controlar.', 'O app mostra quanto resta em cada envelope e avisa quando um esvazia.', 'Os outros gastos aparecem à parte, como fora dos envelopes.'],
    historia: 'É um dos jeitos mais antigos de organizar dinheiro: quando o salário era pago em espécie, muitas famílias separavam as notas em envelopes para o aluguel, a comida e as contas. O método voltou a ficar popular com o educador financeiro americano Dave Ramsey, que o recomenda para quem gasta mais do que gostaria com o cartão.',
  },
  potes: {
    ideia: ['A renda vai para seis potes, sempre nas mesmas proporções: 55% necessidades, 10% liberdade financeira, 10% educação, 10% poupança de longo prazo, 10% diversão e 5% doação.', 'O pote da liberdade financeira é para investimentos que um dia vão gerar renda. O de longo prazo é para metas grandes, como uma viagem ou a troca do carro.', 'O pote da diversão é para gastar sem culpa. A ideia é cuidar do futuro sem esquecer de viver hoje.'],
    app: ['Confira em que pote entra cada centro de custo. Crie centros como Doações, se quiser acompanhar esse pote.', 'O app mostra quanto cada pote deveria receber com a sua renda e quanto recebeu.', 'Os potes de liberdade financeira e de longo prazo são comparados com o que sobrou das receitas.'],
    historia: 'O sistema dos seis potes ficou conhecido com o livro "Os segredos da mente milionária" (2005), do autor e palestrante T. Harv Eker. Ele propõe separar o dinheiro em potes de verdade, ou em contas diferentes, assim que ele entra.',
  },
  pague: {
    ideia: ['No dia em que o salário cai, antes de pagar qualquer outra coisa, você transfere uma parte para o futuro: a reserva de emergência, as caixinhas das contas do ano, os cofrinhos e os investimentos.', 'O que fica na conta é livre para gastar. Não precisa anotar categoria por categoria: se a parte do futuro já saiu, o resto pode ser gasto sem culpa.', 'Funciona porque inverte a ordem de sempre. Em vez de guardar o que sobra, que muitas vezes é nada, você gasta o que sobra depois de guardar.'],
    app: ['Informe a renda e, se quiser, o dia em que o salário cai, em Renda e dia do salário.', 'Escolha a porcentagem em Personalizar. O modelo usa 20%, mas comece com o que couber, mesmo que seja 5%, e suba aos poucos.', 'No dia do salário, transfira o valor e registre em Reserva e metas ou nas caixinhas das Despesas do ano. O app mostra quanto já foi separado e quanto sobra para gastar.'],
    historia: 'A ideia aparece no livro "O homem mais rico da Babilônia" (1926), de George S. Clason: uma parte de tudo o que você ganha é sua para guardar, e ele sugeria pelo menos um décimo. Décadas depois, David Bach popularizou a versão automática no livro "O milionário automático" (2003): programar a transferência para o dia do salário, para não depender da força de vontade.',
  },
  dividas: {
    ideia: ['Quando há mais de uma dívida, você paga a parcela mínima de todas e coloca todo o dinheiro extra em uma só. Quando ela acaba, a parcela dela passa para a próxima.', 'Na bola de neve, você começa pela dívida de menor saldo. As vitórias rápidas ajudam a manter o ânimo.', 'Na avalanche, você começa pela dívida de juros mais altos. Costuma terminar antes e pagar menos juros.'],
    app: ['Cadastre cada dívida com o saldo, os juros ao mês e a parcela mínima. Para conferir quais dívidas existem no seu CPF, use Copiar do Registrato.', 'Informe quanto consegue pagar a mais por mês, além das mínimas.', 'O app simula os dois jeitos e mostra o prazo, os juros e a ordem de quitação.', 'Recebeu uma proposta de acordo? Toque em Avaliar proposta: o app mostra os juros embutidos, compara com o rendimento da reserva e diz se cabe no mês.', 'Depois de pagar, toque em Quitei: o app mostra até quando o credor deve tirar seu nome do cadastro.'],
    historia: 'A bola de neve foi popularizada por Dave Ramsey, que defende começar pela menor dívida por causa do efeito na motivação. A avalanche é a resposta matemática: atacar primeiro o juro mais caro. Pesquisas sobre comportamento mostram que muita gente persiste mais com a bola de neve, mesmo pagando um pouco mais.',
  },
  semanas: {
    ideia: ['Na semana 1 você guarda R$ 1, na semana 2 guarda R$ 2, e assim até a semana 52. No fim do ano são R$ 1.378,00.', 'Dá para multiplicar o valor base, como R$ 5 por semana, que chega a R$ 6.890,00.', 'Também dá para fazer ao contrário, começando pela semana mais cara, quando o orçamento ainda está folgado.'],
    app: ['Escolha a data de início, o valor base e a ordem.', 'Marque cada semana em que guardou o valor.', 'O app mostra quanto já juntou, quanto falta e se alguma semana ficou para trás.'],
    historia: 'O desafio se espalhou pela internet na última década, sem um criador conhecido. A força dele está no começo leve: os valores crescem aos poucos, e o hábito de guardar se forma antes de pesar no bolso.',
  },
};

/** Exemplo interativo com os números da pessoa. Devolve o nó que se redesenha a cada mudança. */
function exemplo(app, chave) {
  const s = app.state, base = app.mes ? P.rendaBase(s, app.mes).valor : 0, inicial = base || 500000, area = h('div', { class: 'pilha j' });
  const renda = dinheiro('renda', inicial, { id: 'ex-renda', 'aria-label': 'Renda do exemplo' });
  const linhas = itens => h('ul', { class: 'ex-lista' }, itens.map(([n, v, c]) => h('li', null, h('i', { class: 'ponto ' + (c || 'g1') }), h('span', null, n), h('strong', { class: 'num' }, brl(v)))));
  const extra = h('div', { class: 'pilha j' });
  let slider = null, sel = null;
  if (chave === 'kakebo') slider = h('input', { type: 'range', min: 0, max: 40, step: 1, value: 10, id: 'ex-meta', 'aria-label': 'Meta de poupança em porcentagem' });
  if (chave === 'basezero') slider = h('input', { type: 'range', min: 0, max: 40, step: 1, value: 10, id: 'ex-poupar', 'aria-label': 'Quanto poupar, em porcentagem' });
  if (chave === 'pague') slider = h('input', { type: 'range', min: 1, max: 40, step: 1, value: 20, id: 'ex-pague', 'aria-label': 'Quanto separar primeiro, em porcentagem' });
  if (chave === 'envelopes') slider = h('input', { type: 'range', min: 0, max: 120, step: 5, value: 60, id: 'ex-gasto', 'aria-label': 'Quanto já saiu do envelope, em porcentagem' });
  if (chave === 'semanas') sel = h('select', { id: 'ex-base', 'aria-label': 'Valor base' }, [100, 200, 500, 1000].map(v => h('option', { value: v }, `${brl0(v)} por semana`)));
  const sugest = P.sugestaoPorCentro(s), nomes = Object.fromEntries(s.centers.map(c => [c.id, c.name]));
  const desenha = () => {
    let r; try { r = lerValor(renda.value, 'Renda') || 0; } catch { r = 0; }
    const v = +(slider?.value || 0), out = [];
    if (chave === 'kakebo') {
      const meta = Math.round(r * v / 100), livre = r - meta;
      out.push(h('p', null, `Com meta de ${v}%, você guarda ${brl(meta)} e pode gastar ${brl(livre)} no mês, cerca de ${brl(livre / 4.3)} por semana.`), linhas([['Meta de poupança', meta, 'g6'], ['Para os quatro grupos', livre, 'g1']]));
    } else if (chave === 'r503020') out.push(linhas([['Necessidades (50%)', r * .5, 'g1'], ['Desejos (30%)', r * .3, 'g2'], ['Poupar e investir (20%)', r * .2, 'g3']]));
    else if (chave === 'pague') {
      const fut = Math.round(r * v / 100), livre = r - fut;
      out.push(h('p', null, `Separando ${v}% no dia do salário, ${brl(fut)} vão para o futuro e ${brl(livre)} ficam livres, cerca de ${brl(livre / 4.3)} por semana, sem anotar categoria.`), linhas([['Para o futuro', fut, 'g6'], ['Livre para gastar', livre, 'g1']]),
        h('p', { class: 'mudo peq' }, `Em um ano, são ${brl(fut * 12)} guardados, sem contar rendimentos.`));
    } else if (chave === 'potes') out.push(linhas([['Necessidades (55%)', r * .55, 'g1'], ['Liberdade financeira (10%)', r * .1, 'g3'], ['Educação (10%)', r * .1, 'g5'], ['Longo prazo (10%)', r * .1, 'g6'], ['Diversão (10%)', r * .1, 'g2'], ['Doação (5%)', r * .05, 'g4']]));
    else if (chave === 'basezero') {
      const ids = Object.keys(sugest).length ? Object.entries(sugest).sort((a, b) => b[1] - a[1]).slice(0, 4) : [['moradia', r * .3], ['alimentacao', r * .2], ['transporte', r * .1], ['lazer', r * .08]];
      const poupar = Math.round(r * v / 100), soma = ids.reduce((a, [, x]) => a + x, 0) + poupar, falta = r - soma;
      out.push(linhas([...ids.map(([c, x], i) => [nomes[c] || c, x, 'g' + (i + 1)]), [`Poupar (${v}%)`, poupar, 'g6']]), h('p', { class: 'nota ' + (falta === 0 ? '' : falta > 0 ? 'aviso' : 'erro') }, falta > 0 ? `Faltam ${brl(falta)} para distribuir. Dê esse valor a algum destino, até a poupança.` : falta < 0 ? `Você distribuiu ${brl(-falta)} a mais do que a renda. Tire de algum destino.` : 'Cada real tem destino. É isso que o método pede.'));
      if (!Object.keys(sugest).length) out.push(h('p', { class: 'mudo peq' }, 'Valores de exemplo. Com seus lançamentos, o app usa a média dos seus últimos meses.'));
    } else if (chave === 'envelopes') {
      const [c, lim] = Object.entries(sugest).sort((a, b) => b[1] - a[1]).find(([id]) => id !== 'moradia') || ['lazer', Math.round(r * .08)];
      const gasto = Math.round(lim * v / 100), resta = lim - gasto;
      out.push(h('p', null, `Envelope de ${nomes[c] || 'Lazer'} com limite de ${brl(lim)}. Arraste para simular quanto já saiu.`), h('div', { class: 'medidor' }, h('i', { class: resta < 0 ? 'passou' : resta === 0 ? 'cheio' : '', style: { width: Math.min(100, v) + '%' } })), h('p', { class: resta > 0 ? '' : 'nota aviso' }, resta > 0 ? `Saíram ${brl(gasto)}. Ainda restam ${brl(resta)} neste envelope.` : resta === 0 ? 'O envelope esvaziou. Os gastos deste tipo param até o mês que vem.' : `Passou ${brl(-resta)} do limite. Ou você espera o próximo mês, ou tira esse valor de outro envelope de propósito.`));
    } else if (chave === 'dividas') {
      const ds = [{ id: 'a', name: 'Cartão de crédito', balance: 300000, rate: 1200, min: 15000 }, { id: 'b', name: 'Empréstimo pessoal', balance: 800000, rate: 350, min: 40000 }, { id: 'c', name: 'Loja parcelada', balance: 90000, rate: 600, min: 9000 }];
      const bn = P.simulaDividas(ds, 30000, 'bola'), av = P.simulaDividas(ds, 30000, 'avalanche');
      out.push(h('p', null, 'Exemplo com três dívidas e R$ 300,00 a mais por mês:'), linhas(ds.map((d, i) => [`${d.name}, ${dec(d.rate / 100, 2)}% ao mês`, d.balance, 'g' + (i + 1)])),
        h('ul', { class: 'ex-lista' }, h('li', null, h('span', null, 'Bola de neve'), h('strong', { class: 'num' }, `${anos(bn.meses)}, ${brl0(bn.juros)} de juros`)), h('li', null, h('span', null, 'Avalanche'), h('strong', { class: 'num' }, `${anos(av.meses)}, ${brl0(av.juros)} de juros`))),
        h('p', { class: 'mudo peq' }, 'A bola de neve quita a loja primeiro. A avalanche começa pelo cartão, que tem o juro mais caro.'));
    } else if (chave === 'semanas') {
      const b = +sel.value; out.push(linhas([['Semana 1', b, 'g3'], ['Semana 26', b * 26, 'g2'], ['Semana 52', b * 52, 'g1'], ['Total no fim do ano', b * P.TOTAL_52, 'g6']]));
    }
    extra.replaceChildren(...out);
  };
  const usaRenda = !['dividas', 'semanas'].includes(chave);
  for (const el of [renda, slider, sel]) el?.addEventListener('input', desenha);
  desenha();
  area.append(usaRenda && campo(base ? 'Sua renda (pode mudar para testar)' : 'Renda do exemplo', renda), slider && h('label', { class: 'campo' }, h('span', null, { kakebo: 'Meta de poupança', basezero: 'Quanto poupar', envelopes: 'Quanto já saiu do envelope', pague: 'Quanto separar primeiro' }[chave]), slider), sel && campo('Valor base', sel), extra);
  return area;
}

/** "Como funciona": abas com a ideia, um exemplo com os seus números, o passo a passo no app e um pouco de história. */
export function comoFunciona(app, chave, { usar } = {}) {
  const c = COMO[chave], nome = P.METODOS[chave]?.nome || { dividas: 'Bola de neve e avalanche', semanas: 'Desafio das 52 semanas' }[chave];
  const abas = [['ideia', 'A ideia'], ['exemplo', 'Exemplo'], ['app', 'Na Gaveta'], ['historia', 'História']];
  const corpo = h('div', { class: 'aba-corpo' }), botoes = [];
  const mostra = k => {
    botoes.forEach(b => b.setAttribute('aria-selected', String(b.dataset.k === k)));
    corpo.replaceChildren(k === 'ideia' ? h('div', { class: 'pilha j' }, c.ideia.map(p => h('p', null, p))) : k === 'exemplo' ? exemplo(app, chave) : k === 'app' ? h('ol', { class: 'passos-num' }, c.app.map(p => h('li', null, p))) : h('div', { class: 'pilha j' }, h('p', null, c.historia)));
  };
  const lista = h('div', { class: 'abas', role: 'tablist' }, abas.map(([k, n]) => { const b = h('button', { type: 'button', role: 'tab', 'data-k': k, onclick: () => mostra(k) }, n); botoes.push(b); return b; }));
  mostra('ideia');
  return janela(`Como funciona: ${nome}`, h('div', { class: 'pilha' }, lista, corpo), usar ? { ok: 'Usar este método', onOk: usar, cancelar: 'Fechar' } : { ok: 'Fechar', cancelar: null });
}

/* ---------- Planejamento do mês ---------- */
function escolherMetodo(app, t) {
  const s = app.state, dor = app.params.dor || '', atual = P.metodoAtual(s);
  const usa = k => { P.usarMetodo(s, k); app.params = {}; app.salvar(); toast(`Pronto. Seu mês agora segue o método ${P.METODOS[k].nome}.`); };
  const ajuda = h('select', { id: 'dor', 'aria-label': 'O que mais incomoda hoje', value: dor, onchange: e => { app.params = { ...app.params, dor: e.target.value }; app.tela(); document.getElementById('card-' + e.target.value)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } }, h('option', { value: '' }, 'Escolha uma opção'), P.DORES.map(([k, n]) => h('option', { value: k }, n)));
  const cartoes = P.ORDEM.map(k => {
    const m = P.METODOS[k], pers = P.personal(s, k);
    return h('article', { class: 'metodo' + (dor === k ? ' indicado' : '') + (atual === k ? ' atual' : ''), id: 'card-' + k },
      h('div', { class: 'linha' }, h('h2', null, termo(GID[k], m.nome)), dor === k && h('span', { class: 'etiqueta' }, 'Indicado para você'), atual === k && h('span', { class: 'etiqueta neutra' }, 'Em uso'), pers && h('span', { class: 'etiqueta neutra' }, 'Personalizado')),
      h('p', null, m.resumo),
      pers ? divisaoGrupos(pers.grupos, P.modoDe(k)) : divisao(k),
      h('dl', { class: 'fichas' },
        h('div', null, h('dt', null, 'Para quem serve'), h('dd', null, m.paraQuem)),
        h('div', null, h('dt', null, 'Quanto trabalho dá'), h('dd', { class: 'linha' }, nivel(m.trabalho), h('span', null, m.trabalhoTxt))),
        h('div', null, h('dt', null, 'Como divide o dinheiro'), h('dd', null, pers ? `Do seu jeito: ${pers.grupos.map(g => g.nome + (g.pct != null ? ` ${dec(g.pct)}%` : '')).join(', ')}.` : m.divide))),
      h('div', { class: 'linha empurra-baixo' }, atual !== k && h('button', { class: 'bt pri', onclick: () => usa(k) }, 'Usar este'), h('button', { class: 'bt', onclick: () => comoFunciona(app, k, atual === k ? {} : { usar: () => usa(k) }) }, 'Como funciona')));
  });
  return [cab(t, atual && h('button', { class: 'bt', onclick: () => { app.params = {}; app.tela(); } }, 'Voltar ao meu plano')),
    h('div', { class: 'pilha' },
      h('p', { class: 'mudo', style: { maxWidth: '68ch' } }, 'Escolha um jeito de planejar o mês. Todos usam os seus lançamentos e centros de custo, e você pode trocar quando quiser sem perder nada. Depois de escolher, toque em Personalizar para ajustar o modelo à sua realidade.'),
      h('div', { class: 'nota linha' }, h('span', { style: { flex: '1 1 220px' } }, 'Não sabe qual escolher? O que mais te incomoda hoje?'), h('span', { style: { flex: '1 1 260px' } }, ajuda)),
      h('div', { class: 'metodos' }, cartoes))];
}
/** Barra de divisão a partir de grupos personalizados (percentuais ou valores). */
function divisaoGrupos(gs, modo) {
  const peso = g => modo === 'pct' ? g.pct || 0 : modo === 'valor' ? g.valor || 0 : 1, tot = gs.reduce((s, g) => s + peso(g), 0);
  if (!tot) return h('div', { class: 'divisao', 'aria-hidden': 'true' }, gs.map(g => h('span', { class: 'seg ' + g.cor, style: { flexGrow: '1' } })));
  return h('div', { class: 'divisao', 'aria-hidden': 'true' }, gs.filter(g => peso(g) > 0).map(g => { const p = peso(g) / tot * 100; return h('span', { class: 'seg ' + g.cor, style: { flexGrow: String(peso(g)) }, title: g.nome }, modo === 'pct' && p >= 8 ? `${dec(g.pct, 0)}%` : ''); }));
}

/** Linha de comparação: planejado x real, com um marcador no alvo. modo 'limite' (bom ficar abaixo) ou 'atingir' (bom chegar). */
function metaLinha({ nome, ajuda, alvo, real, modo = 'limite', extra }) {
  const max = Math.max(alvo || 0, real, 1), dif = real - (alvo || 0);
  const estado = !alvo ? '' : modo === 'limite' ? (dif > 0 ? 'passou' : 'ok') : (dif >= 0 ? 'ok' : 'falta');
  const txt = !alvo ? 'Sem valor planejado' : modo === 'limite' ? (dif > 0 ? `Passou ${brl(dif)}` : `Restam ${brl(-dif)}`) : (dif >= 0 ? 'Meta atingida' : `Faltam ${brl(-dif)}`);
  return h('li', { class: 'meta-linha ' + estado },
    h('div', { class: 'linha' }, h('strong', null, nome), extra, h('span', { class: 'empurra num' }, `${brl(real)}`, alvo ? h('span', { class: 'mudo' }, ` de ${brl(alvo)}`) : null)),
    h('div', { class: 'medidor' }, h('i', { style: { width: Math.min(100, real / max * 100) + '%' } }), alvo ? h('b', { style: { left: Math.min(100, alvo / max * 100) + '%' }, title: `Planejado: ${brl(alvo)}` }) : null),
    h('div', { class: 'linha peq' }, ajuda && h('span', { class: 'mudo' }, ajuda), h('span', { class: 'empurra estado' }, txt)));
}
/** Caixinhas das despesas do ano dentro do plano: quanto guardar neste mês e quanto já foi. */
function linhaCaixinhas(app, r) {
  const c = r.caixinhas; if (!c.n) return null;
  return metaLinha({ nome: h('span', null, termo('caixinha', 'Caixinhas'), ' das despesas do ano'), alvo: c.alvo, real: c.guardado, modo: 'atingir', extra: h('i', { class: 'ponto g6' }),
    ajuda: c.agora ? `Inclui ${brl(c.agora)} que vencem ainda este mês. Calculado em Despesas do ano.` : 'Para IPVA, IPTU, matrícula e outras contas que não vêm todo mês. Calculado em Despesas do ano.' });
}
const botaoCaixinhas = (app, r) => r.caixinhas.n ? h('button', { class: 'bt', onclick: () => app.ir('anuais') }, 'Abrir as caixinhas') : h('button', { class: 'bt txt', onclick: () => app.ir('anuais') }, 'Criar caixinhas para as despesas do ano');

function ajustarRenda(app) {
  const s = app.state, k = P.metodoAtual(s), kak = k === 'kakebo', pg = k === 'pague', dia = s.planCustom?.pague?.dia || '';
  return janela('Renda e meta do mês', h('div', { class: 'pilha' },
    campo('Renda do mês', dinheiro('renda', s.plan.income), 'Deixe em branco para o app usar as receitas do mês ou, sem elas, a média dos últimos meses.'),
    AU.botaoRendaVaria(app),
    kak && campo('Meta de poupança', dinheiro('meta', s.plan.save), 'Quanto você quer guardar por mês antes de gastar.'),
    pg && campo('Dia em que o salário cai (opcional)', h('input', { name: 'dia', type: 'number', min: 1, max: 31, inputmode: 'numeric', value: dia, placeholder: '5' }), 'É o dia de separar a parte do futuro, antes de gastar.')),
    { ok: 'Salvar', onOk: f => {
      s.plan.income = lerValor(f.get('renda'), 'Renda'); if (kak) s.plan.save = lerValor(f.get('meta'), 'Meta');
      if (pg) { const d = f.get('dia') === '' ? 0 : +f.get('dia'); if (!(Number.isInteger(d) && d >= 0 && d <= 31)) throw new Error('O dia vai de 1 a 31, ou deixe em branco.'); s.planCustom ||= { metodo: 'pague', m: {}, pague: { dia: 0 } }; s.planCustom.pague = { dia: d }; }
      app.salvar(); toast('Plano atualizado.');
    } });
}

function mapear(app, metodo) {
  const s = app.state, pers = P.personal(s, metodo), valor = P.modoDe(metodo) === 'valor', grupos = P.grupos(s, metodo).filter(g => !g.futuro);
  const titulo = metodo === 'potes' ? 'Em que pote entra cada centro' : metodo === 'envelopes' ? 'Em que envelope entra cada centro' : 'Em que grupo entra cada centro';
  return janela(titulo, h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, 'A escolha vale para todos os meses e não muda os seus lançamentos.'),
    h('div', { class: 'grade' }, s.centers.map(c => campo(c.name, h('select', { name: c.id, value: P.grupoDe(s, metodo, c.id) || '' }, valor && h('option', { value: '' }, metodo === 'envelopes' ? 'Fora dos envelopes' : 'Linha própria'), grupos.map(g => h('option', { value: g.id }, g.nome))))))),
    { ok: 'Salvar', onOk: f => {
      if (pers) { let d = P.rascunho(s, metodo); for (const c of s.centers) d = P.op.mapear(d, c.id, f.get(c.id)); P.salvaPersonal(s, metodo, d); }
      else s.plan.maps[metodo] = Object.fromEntries(s.centers.map(c => [c.id, f.get(c.id)]));
      app.salvar(); toast('Divisão salva.');
    } });
}

function definirValores(app, metodo) {
  const s = app.state, pers = P.personal(s, metodo), vals = s.plan.amounts[metodo] || {}, sug = P.sugestaoPorCentro(s), bz = metodo === 'basezero', renda = P.rendaBase(s, app.mes).valor, cx = P.caixinhasDoMes(s, app.mes || mesLocal());
  const status = h('p', { class: 'nota', 'aria-live': 'polite' }), corpo = h('div', { class: 'grade' });
  // Personalizado: um valor por grupo. Modelo: um valor por centro.
  const sugGrupo = g => (pers ? s.centers.filter(c => pers.maps[c.id] === g.id) : [{ id: g.id }]).reduce((a, c) => a + (sug[c.id] || 0), 0);
  const inputs = pers ? pers.grupos.map(g => [g.id, g.nome, dinheiro(g.id, g.valor), g.futuro ? 0 : sugGrupo(g)]) : [...s.centers.map(c => [c.id, c.name, dinheiro(c.id, vals[c.id]), sug[c.id] || 0]), ...(bz ? [[P.POUPAR, 'Poupar e investir', dinheiro(P.POUPAR, vals[P.POUPAR]), 0]] : [])];
  const soma = () => inputs.reduce((a, [, , el]) => { try { return a + lerValor(el.value, 'x'); } catch { return a; } }, 0);
  const conta = () => {
    const t = soma() + (bz ? cx.alvo : 0);
    if (bz) { const falta = renda - t; status.className = 'nota ' + (falta === 0 ? '' : falta > 0 ? 'aviso' : 'erro'); status.textContent = !renda ? `Distribuído: ${brl(t)}. Informe a renda em Renda e meta para o app conferir o zero.` : falta > 0 ? `Faltam ${brl(falta)} para distribuir.` : falta < 0 ? `Passou ${brl(-falta)} da renda de ${brl(renda)}.` : 'Cada real da renda tem destino.'; }
    else { status.className = 'nota'; status.textContent = `Total nos envelopes: ${brl(t)}${renda ? ` de ${brl(renda)} de renda` : ''}.`; }
  };
  corpo.append(...inputs.map(([, n, el]) => campo(n, el)));
  corpo.addEventListener('input', conta); conta();
  const preencher = Object.keys(sug).length > 0 && h('button', { type: 'button', class: 'bt', onclick: () => { for (const [, , el, v] of inputs) if (v) el.value = reais(v); conta(); } }, 'Usar a média dos últimos meses');
  return janela(bz ? 'Distribuir a renda' : 'Definir envelopes', h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, bz ? 'Dê um destino a cada real, inclusive a poupança, até faltar zero.' : 'Dê limite só ao que quer controlar. Deixe em branco o resto.'),
    bz && cx.alvo > 0 && h('p', { class: 'nota' }, `${brl(cx.alvo)} já têm destino: as caixinhas das despesas do ano deste mês. O app conta esse valor sozinho.`),
    preencher, corpo, status),
    { ok: 'Salvar', onOk: f => {
      if (pers) { let d = P.rascunho(s, metodo); for (const [id, n] of inputs) d = P.op.valor(d, id, lerValor(f.get(id), n)); P.salvaPersonal(s, metodo, d); }
      else { const o = {}; for (const [id, n] of inputs) { const v = lerValor(f.get(id), n); if (v > 0) o[id] = v; } s.plan.amounts[metodo] = o; }
      app.salvar(); toast(bz ? 'Distribuição salva.' : 'Envelopes salvos.');
    } });
}

function planoKakebo(app, r) {
  const s = app.state, ym = app.mes, agora = ym === mesLocal(), gs = r.linhas;
  const dia = new Date().getDate(), sem = agora ? Math.min(3, Math.floor((dia - 1) / 7)) : -1;
  const notas = h('textarea', { name: 'nota', rows: 4, maxlength: 2000, id: 'kakebo-nota', value: s.plan.notes[ym] || '', placeholder: 'Ex.: pedir menos delivery nos dias de semana.' });
  const poupou = r.sobra, meta = r.meta, cx = r.caixinhas;
  const frase = !r.renda.valor ? 'Informe a renda do mês para o kakebo calcular quanto dá para gastar.' : r.resta >= 0 ? `Ainda cabem ${brl(r.resta)} em gastos até o fim de ${mesNome(ym).toLowerCase()}${meta ? `, já separando ${brl(meta)} para a meta` : ''}.` : `Os gastos passaram ${brl(-r.resta)} do que cabia em ${mesNome(ym).toLowerCase()}.`;
  const total = r.semanas.map(w => Object.values(w).reduce((a, b) => a + b, 0)), maxSem = Math.max(1, ...total);
  return comFrase(frase, [
    folha(null, h('dl', { class: 'trio' }, [['Renda', brl(r.renda.valor)], ['Meta de poupança', brl(meta)], ['Pode gastar', brl(r.disponivel)], ['Já gastou', brl(r.gasto)]].map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b)))),
      r.disponivel > 0 && h('div', { class: 'medidor grande' + (r.resta < 0 ? ' passou' : '') }, h('i', { style: { width: Math.min(100, r.gasto / r.disponivel * 100) + '%' } })),
      cx.n > 0 && cx.alvo > 0 && h('p', { class: 'nota' + (meta && cx.alvo > meta ? ' aviso' : '') }, meta ? (cx.alvo > meta ? `As caixinhas das despesas do ano pedem ${brl(cx.alvo)} este mês, mais que a meta de poupança de ${brl(meta)}. Suba a meta em Renda e meta para o kakebo já contar esse dinheiro.` : `Da meta de ${brl(meta)}, ${brl(cx.alvo)} vão para as caixinhas das despesas do ano. Sobram ${brl(meta - cx.alvo)} para a reserva e os sonhos.`) : `As caixinhas das despesas do ano pedem ${brl(cx.alvo)} este mês. Inclua esse valor na meta de poupança.`)),
    h('div', { class: 'duas' },
      folha(r.personalizado ? 'Os seus grupos' : 'Os quatro grupos', h('ul', { class: 'pilha j' }, gs.map(l => metaLinha({ nome: l.nome, ajuda: l.ajuda, alvo: 0, real: l.real, extra: h('i', { class: 'ponto ' + l.cor }) }))), h('div', { class: 'linha' }, h('button', { class: 'bt', onclick: () => mapear(app, 'kakebo') }, 'Escolher o grupo de cada centro'))),
      folha('Semana a semana', h('ul', { class: 'semanas' }, r.semanas.map((w, i) => h('li', { class: i === sem ? 'agora' : null }, h('span', null, P.SEMANAS[i], i === sem && h('small', null, ' (esta semana)')), h('span', { class: 'pilhada', role: 'img', 'aria-label': gs.map(g => `${g.nome}: ${brl(w[g.chave])}`).join(', ') }, gs.map(g => w[g.chave] > 0 && h('i', { class: g.cor, style: { width: w[g.chave] / maxSem * 100 + '%' } }))), h('strong', { class: 'num' }, brl0(total[i]))))),
        h('div', { class: 'legenda' }, gs.map(g => h('span', null, h('i', { class: g.cor }), g.nome))),
        r.disponivel > 0 && agora && h('p', { class: 'mudo peq' }, `Para fechar o mês dentro do plano, o ideal é gastar até ${brl(Math.max(0, r.resta) / Math.max(1, 4 - sem))} por semana daqui em diante.`))),
    folha('Fim do mês: as quatro perguntas',
      h('ol', { class: 'perguntas' },
        h('li', null, h('strong', null, 'Quanto dinheiro você tem?'), h('span', null, brl(r.renda.valor))),
        h('li', null, h('strong', null, 'Quanto gostaria de poupar?'), h('span', null, brl(meta))),
        h('li', null, h('strong', null, 'Quanto está gastando?'), h('span', null, brl(r.gasto))),
        h('li', null, h('strong', null, 'Como pode melhorar?'), h('span', { class: 'mudo' }, 'Anote abaixo.'))),
      r.receitas > 0 && h('p', { class: 'nota ' + (poupou >= meta ? '' : 'aviso') }, poupou >= meta ? `Sobraram ${brl(poupou)} das receitas: a meta de ${brl(meta)} foi cumprida.` : `Sobraram ${brl(Math.max(0, poupou))} das receitas. Faltaram ${brl(meta - Math.max(0, poupou))} para a meta.`),
      h('label', { class: 'campo', for: 'kakebo-nota' }, h('span', null, `Anotações de ${mesNome(ym).toLowerCase()}`)), notas,
      h('div', null, h('button', { class: 'bt', onclick: () => { const v = notas.value.trim(); if (v) s.plan.notes[ym] = v.slice(0, 2000); else delete s.plan.notes[ym]; app.salvar(); toast('Anotação salva.'); } }, 'Salvar anotação'))),
  ]);
}
/** A frase do topo vai junto da lista de blocos do método, para o resumo da tela. */
const comFrase = (frase, blocos) => Object.assign(blocos, { frase });

/** Aviso quando os percentuais personalizados não fecham 100%. */
const avisoSoma = r => r.soma != null && Math.abs(r.soma - 100) >= 0.05 && h('p', { class: 'nota aviso' }, r.soma < 100 ? `Os percentuais somam ${dec(r.soma)}%: ${dec(100 - r.soma)}% da renda ficam sem destino. Ajuste em Personalizar.` : `Os percentuais somam ${dec(r.soma)}%, mais que a renda toda. Ajuste em Personalizar.`);
/** Nota das caixinhas dentro do dinheiro para o futuro. */
function notaCaixinhasFuturo(r) {
  const c = r.caixinhas; if (!c.n || !c.alvo || !r.futuroAlvo) return null;
  return h('p', { class: 'nota' + (c.alvo > r.futuroAlvo ? ' aviso' : '') }, c.alvo > r.futuroAlvo ? `As caixinhas das despesas do ano pedem ${brl(c.alvo)} este mês, mais que os ${brl(r.futuroAlvo)} para o futuro. Aumente a porcentagem do futuro em Personalizar ou reveja as despesas do ano.` : `Dos ${brl(r.futuroAlvo)} para o futuro, ${brl(c.alvo)} vão para as caixinhas das despesas do ano. Sobram ${brl(r.futuroAlvo - c.alvo)} para a reserva, os cofrinhos e os investimentos.`);
}
function planoPercentuais(app, r) {
  const k = r.metodo, atingir = new Set(['sobra', 'educacao', 'doacao']);
  const regra = r.futuroPct, futuro = r.linhas.filter(l => l.sobra), sobraPct = futuro.reduce((s, l) => s + l.realPct, 0);
  const frase = !r.renda.valor ? 'Informe a renda do mês para comparar com a regra.' : `Sobraram ${pct(sobraPct)} da renda em ${mesNome(app.mes).toLowerCase()}. ${r.personalizado ? 'O seu plano' : 'A regra'} pede ${dec(regra)}%.`;
  const titulo = r.personalizado ? (k === 'potes' ? 'Os seus potes' : 'As suas partes') : k === 'potes' ? 'Os seis potes' : 'As três partes';
  return comFrase(frase, [
    folha(null, divisaoReal(r) || h('p', { class: 'mudo' }, 'Sem renda do mês, não há barra para comparar.')),
    folha(titulo, h('ul', { class: 'pilha j' }, r.linhas.map(l => metaLinha({ nome: `${l.nome} (${dec(l.pct)}%)`, ajuda: l.ajuda, alvo: l.alvo, real: l.real, modo: l.sobra || atingir.has(l.chave) ? 'atingir' : 'limite', extra: h('i', { class: 'ponto ' + l.cor }) })), linhaCaixinhas(app, r)),
      futuro.length > 1 && h('p', { class: 'mudo peq' }, 'O que sobrou das receitas se divide entre os grupos de futuro na proporção de cada um.'),
      notaCaixinhasFuturo(r),
      h('div', { class: 'linha' }, h('button', { class: 'bt', onclick: () => mapear(app, k) }, k === 'potes' ? 'Escolher o pote de cada centro' : 'Escolher o grupo de cada centro'), botaoCaixinhas(app, r))),
  ]);
}
/** Barra com o que aconteceu, ao lado da barra da regra. */
function divisaoReal(r) {
  if (!r.renda.valor) return null;
  const barra = (titulo, itens) => h('div', { class: 'pilha j' }, h('span', { class: 'mudo peq' }, titulo), h('div', { class: 'divisao' }, itens.filter(([, v]) => v > 0).map(([n, v, c]) => h('span', { class: 'seg ' + c, style: { flexGrow: String(v) }, title: `${n}: ${pct(v)}` }, v >= 8 ? `${dec(v, 0)}%` : ''))));
  return h('div', { class: 'pilha j' }, barra(r.personalizado ? 'O seu plano' : 'A regra', r.linhas.map(l => [l.nome, l.pct, l.cor])), barra('O seu mês', r.linhas.map(l => [l.nome, l.realPct, l.cor])));
}

function planoValores(app, r) {
  const bz = r.metodo === 'basezero', temValores = r.linhas.some(l => l.alvo > 0) || r.poupar > 0;
  if (!temValores) return [folha(null, h('div', { class: 'vazio' }, h('p', null, bz ? 'Dê um destino a cada real da renda para começar.' : 'Escolha as categorias que quer controlar e dê um limite a cada uma.'), h('button', { class: 'bt pri', onclick: () => definirValores(app, r.metodo) }, bz ? 'Distribuir a renda' : 'Definir envelopes')))];
  const vazios = bz ? [] : r.linhas.filter(l => l.real >= l.alvo);
  const frase = bz ? (!r.renda.valor ? 'Informe a renda do mês para conferir o zero.' : r.falta > 0 ? `Faltam ${brl(r.falta)} da renda sem destino.` : r.falta < 0 ? `O plano passou ${brl(-r.falta)} da renda.` : 'Cada real da renda tem destino.')
    : vazios.length ? `${plural(vazios.length, 'envelope esvaziou', 'envelopes esvaziaram')} em ${mesNome(app.mes).toLowerCase()}: ${vazios.map(l => l.nome).join(', ')}.` : 'Todos os envelopes ainda têm dinheiro.';
  const linhas = r.linhas.filter(l => bz ? l.alvo > 0 || l.real > 0 : true), nomes = Object.fromEntries(app.state.centers.map(c => [c.id, c.name]));
  const quais = l => r.personalizado && l.centros?.length && !(l.centros.length === 1 && nomes[l.centros[0]] === l.nome) ? `Junta: ${l.centros.map(c => nomes[c]).join(', ')}.` : '';
  const futuros = r.futuros || (bz ? [{ chave: 'poupar', nome: 'Poupar e investir', alvo: r.poupar, real: r.poupado }] : []);
  return comFrase(frase, [
    folha(null, h('dl', { class: 'trio' }, [['Renda', brl(r.renda.valor)], [bz ? 'Planejado' : 'Nos envelopes', brl(r.planejado)], ['Gasto no mês', brl(r.gasto)], !bz && ['Fora dos envelopes', brl(r.fora)]].filter(Boolean).map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b))))),
    folha(bz ? 'Planejado e realizado' : 'Seus envelopes', h('ul', { class: 'pilha j' }, linhas.map(l => metaLinha({ nome: l.nome, alvo: l.alvo, real: l.real, extra: l.cor && h('i', { class: 'ponto ' + l.cor }), ajuda: [!bz && l.real >= l.alvo && l.alvo ? 'Envelope vazio: segure esses gastos até o mês que vem.' : '', quais(l), l.solto ? 'Sem grupo: dê um destino a este centro em Personalizar.' : ''].filter(Boolean).join(' ') })),
      bz && futuros.map(f => metaLinha({ nome: f.nome, alvo: f.alvo, real: f.real, modo: 'atingir', extra: f.cor && h('i', { class: 'ponto ' + f.cor }), ajuda: futuros.length > 1 ? 'Parte do que sobrou das receitas, na proporção do valor planejado.' : 'Comparado com o que sobrou das receitas.' })),
      linhaCaixinhas(app, r)),
      !bz && r.caixinhas.n > 0 && r.caixinhas.alvo > 0 && h('p', { class: 'mudo peq' }, `Fora dos envelopes, separe também ${brl(r.caixinhas.alvo)} para as caixinhas das despesas do ano: é dinheiro guardado, não gasto.`),
      h('div', { class: 'linha' }, h('button', { class: 'bt', onclick: () => definirValores(app, r.metodo) }, bz ? 'Mudar a distribuição' : 'Mudar os envelopes'), r.personalizado && h('button', { class: 'bt', onclick: () => mapear(app, r.metodo) }, bz ? 'Escolher o grupo de cada centro' : 'Escolher o envelope de cada centro'), botaoCaixinhas(app, r))),
  ]);
}

/** Pague-se primeiro: quanto separar no dia do salário, quanto já foi separado e quanto sobra para gastar. */
function planoPague(app, r) {
  const ym = app.mes, sep = r.separado, alvo = r.alvoSeparar, falta = Math.max(0, alvo - sep.total), fut = r.linhas.filter(l => l.sobra), mes = mesNome(ym).toLowerCase();
  const quando = r.dia ? `No dia ${r.dia}, assim que o salário cair` : 'Assim que a renda cair';
  const passado = ym < mesLocal();
  const frase = !r.renda.valor ? 'Informe a renda do mês para o app calcular quanto separar primeiro.' : passado ? (falta > 0 ? `Em ${mes}, você separou ${brl(sep.total)} dos ${brl(alvo)} planejados para o futuro.` : `Em ${mes}, você separou ${brl(sep.total)} para o futuro: o plano foi cumprido.`) : falta > 0 ? `${quando}, separe ${brl(alvo)} (${dec(r.futuroPct)}%) para o futuro. Faltam ${brl(falta)}.` : `Você já separou ${brl(sep.total)} para o futuro em ${mes}. O resto é livre para gastar sem culpa.`;
  const partes = [['Reserva de emergência', sep.reserva, 'g4'], ['Caixinhas', sep.caixinhas, 'g6'], ['Cofrinhos', sep.cofrinhos, 'g3'], ['Aplicações do extrato', sep.investido, 'g5']];
  return comFrase(frase, [
    folha(null,
      h('dl', { class: 'trio' }, [['Separar primeiro', brl(alvo)], ['Já separado', brl(sep.total)], ['Livre para gastar', brl(r.livre)], ['Ainda pode gastar', brl(r.resta)]].map(([a, b]) => h('div', null, h('dt', null, a), h('dd', { class: a === 'Ainda pode gastar' && r.resta < 0 ? 'neg' : null }, b)))),
      r.livre > 0 && h('div', { class: 'medidor grande' + (r.resta < 0 ? ' passou' : '') }, h('i', { style: { width: Math.min(100, r.gasto / r.livre * 100) + '%' } })),
      r.livre > 0 && h('p', { class: 'mudo peq' }, r.resta >= 0 ? `Gastou ${brl(r.gasto)} dos ${brl(r.livre)} livres em ${mes}.` : `Os gastos passaram ${brl(-r.resta)} do que estava livre. O que foi separado continua guardado.`)),
    h('div', { class: 'duas' },
      folha('Para onde foi o que você separou', h('ul', { class: 'pilha j' }, fut.length > 1 ? fut.map(l => metaLinha({ nome: `${l.nome} (${dec(l.pct)}%)`, ajuda: l.ajuda, alvo: l.alvo, real: l.real, modo: 'atingir', extra: h('i', { class: 'ponto ' + l.cor }) }))
        : metaLinha({ nome: 'Separado no mês', alvo, real: sep.total, modo: 'atingir', extra: h('i', { class: 'ponto ' + (fut[0]?.cor || 'g6') }) }), linhaCaixinhas(app, r)),
        h('ul', { class: 'ex-lista' }, partes.map(([n, v, c]) => h('li', null, h('i', { class: 'ponto ' + c }), h('span', null, n), h('strong', { class: 'num' }, brl(v))))),
        notaCaixinhasFuturo(r),
        h('p', { class: 'mudo peq' }, 'Conta como separado o que você registrou como guardado na reserva, nas caixinhas e nos cofrinhos neste mês, mais as aplicações do extrato. Se o mesmo dinheiro foi registrado nos dois lugares, ele aparece duas vezes.'),
        h('div', { class: 'linha' }, h('button', { class: 'bt pri', onclick: () => app.ir('metas') }, 'Guardar na reserva ou num cofrinho'), botaoCaixinhas(app, r))),
      folha('O resto é livre', h('p', null, 'Neste método você não precisa dividir os gastos por categoria. Se a parte do futuro já foi separada, o que sobra pode ser gasto como você quiser.'),
        h('p', { class: 'mudo' }, 'Quer acompanhar algumas categorias mesmo assim? Em Personalizar, separe o grupo Livre para gastar em dois, como Casa e Lazer, e escolha os centros de cada um.'),
        r.linhas.filter(l => !l.sobra).length > 1 && h('ul', { class: 'pilha j' }, r.linhas.filter(l => !l.sobra).map(l => metaLinha({ nome: `${l.nome} (${dec(l.pct)}%)`, alvo: l.alvo, real: l.real, extra: h('i', { class: 'ponto ' + l.cor }) }))))),
  ]);
}

/* ---------- Personalizar o método ---------- */
let ed = null; // rascunho em edição: { k, d, antes }
function abrirPersonalizar(app, k) { ed = null; app.params = { personalizar: k }; app.tela(); }
function personalizar(app, t, k) {
  const s = app.state, m = P.METODOS[k], modo = P.modoDe(k), renda = P.rendaBase(s, app.mes || mesLocal()).valor || 500000, nomes = Object.fromEntries(s.centers.map(c => [c.id, c.name]));
  if (!ed || ed.k !== k) ed = { k, d: P.rascunho(s, k), antes: P.rascunho(s, k) };
  const sai = () => { ed = null; app.params = {}; app.tela(); };
  const corpo = h('div', { class: 'pilha' }), soma = h('div', { 'aria-live': 'polite' }), previa = h('div', { class: 'pilha j' });
  const nomeGrupo = modo === 'valor' && k === 'envelopes' ? 'envelope' : k === 'potes' ? 'pote' : 'grupo';
  const aplica = (f, redesenha = true) => { try { ed.d = f(ed.d); } catch (x) { toast(x.message, true); return false; } if (redesenha) desenha(); else atualiza(); return true; };
  const centrosDe = id => s.centers.filter(c => ed.d.maps[c.id] === id);
  const marcaCentros = (lista, marcados = []) => h('div', { class: 'opcoes duas-col' }, lista.length ? lista.map(c => h('label', null, h('input', { type: 'checkbox', name: 'c', value: c.id, checked: marcados.includes(c.id) }), c.name)) : h('p', { class: 'mudo peq' }, 'Nenhum centro para mover.'));
  const lerPct = v => { const n = parseMoney(String(v ?? '').replace('%', '').trim() || '0'); if (n == null || n < 0 || n > 10000) throw new Error('A porcentagem vai de 0 a 100.'); return n / 100; };

  // Janelas das operações que mudam a estrutura.
  const novo = futuro => janela(futuro ? 'Novo grupo para o futuro' : `Novo ${nomeGrupo}`, h('div', { class: 'pilha' },
    campo('Nome', h('input', { name: 'n', required: true, maxlength: 40, placeholder: futuro ? 'Ex.: Investimentos' : 'Ex.: Pets' })),
    modo === 'pct' && campo('Porcentagem da renda', h('input', { name: 'p', inputmode: 'decimal', autocomplete: 'off', placeholder: '5' }), 'Tire de outro grupo depois, para a soma fechar 100%.'),
    modo === 'valor' && campo(k === 'envelopes' ? 'Limite do mês' : 'Valor do mês', dinheiro('v', 0)),
    !futuro && h('fieldset', null, h('legend', null, 'Centros que passam a entrar nele'), marcaCentros(s.centers))),
  { ok: 'Criar', onOk: f => { if (!aplica(d => P.op.novo(d, { nome: f.get('n'), pct: modo === 'pct' ? lerPct(f.get('p')) : 0, valor: modo === 'valor' ? lerValor(f.get('v'), 'Valor') : 0, futuro, centros: f.getAll('c') }, k))) throw new Error('Confira os dados.'); } });
  const juntar = g => { const outros = ed.d.grupos.filter(x => x.id !== g.id && x.futuro === g.futuro); if (!outros.length) return toast(`Não há outro ${g.futuro ? 'grupo de futuro' : nomeGrupo} para juntar.`, true);
    return janela(`Juntar ${g.nome} com outro`, h('div', { class: 'pilha' }, h('p', { class: 'mudo' }, `Os centros, ${modo === 'pct' ? 'a porcentagem' : modo === 'valor' ? 'o valor' : 'os gastos'} e o lugar de ${g.nome} passam para o grupo escolhido.`),
      campo('Juntar com', h('select', { name: 'b' }, outros.map(x => h('option', { value: x.id }, x.nome)))), campo('Nome do grupo unido (opcional)', h('input', { name: 'n', maxlength: 40, placeholder: 'Deixe em branco para manter o nome' }))),
    { ok: 'Juntar', onOk: f => { if (!aplica(d => P.op.juntar(d, f.get('b'), g.id, f.get('n')))) throw new Error('Não deu para juntar.'); } }); };
  const separar = g => janela(`Separar ${g.nome} em dois`, h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, `O grupo novo leva parte ${modo === 'pct' ? `dos ${dec(g.pct)}%` : modo === 'valor' ? 'do valor' : 'dos centros'} de ${g.nome}.`),
    campo('Nome do grupo novo', h('input', { name: 'n', required: true, maxlength: 40, placeholder: 'Ex.: Delivery' })),
    modo === 'pct' && campo(`Quanto da porcentagem vai para ele (de ${dec(g.pct)}%)`, h('input', { name: 'p', inputmode: 'decimal', autocomplete: 'off', placeholder: dec((g.pct || 0) / 2) })),
    modo === 'valor' && campo(`Quanto do valor vai para ele (de ${brl(g.valor)})`, dinheiro('v', 0)),
    !g.futuro && h('fieldset', null, h('legend', null, 'Centros que vão para o grupo novo'), marcaCentros(centrosDe(g.id)))),
  { ok: 'Separar', onOk: f => { if (!aplica(d => P.op.separar(d, g.id, { nome: f.get('n'), pct: modo === 'pct' ? lerPct(f.get('p')) : 0, valor: modo === 'valor' ? lerValor(f.get('v'), 'Valor') : 0, centros: f.getAll('c') }, k))) throw new Error('Confira os dados.'); } });

  const cores = g => h('div', { class: 'cor-escolha', role: 'group', 'aria-label': `Cor de ${g.nome}` }, P.CORES.map((c, i) => h('button', { type: 'button', class: c, 'aria-pressed': String(g.cor === c), 'aria-label': `Cor ${i + 1}`, onclick: () => aplica(d => P.op.cor(d, g.id, c)) })));
  const cartao = g => {
    const cs = centrosDe(g.id), nome = h('input', { value: g.nome, maxlength: 40, 'aria-label': `Nome de ${g.nome}`, oninput: e => { if (e.target.value.trim()) aplica(d => P.op.renomear(d, g.id, e.target.value), false); } });
    const num = modo === 'pct' ? h('span', { class: 'pct-campo' }, h('input', { value: dec(g.pct || 0), inputmode: 'decimal', autocomplete: 'off', 'aria-label': `Porcentagem de ${g.nome}`, oninput: e => { try { aplica(d => P.op.pct(d, g.id, lerPct(e.target.value)), false); } catch (x) { toast(x.message, true); } } }), h('span', { 'aria-hidden': 'true' }, '%'))
      : modo === 'valor' ? dinheiro('v-' + g.id, g.valor, { 'aria-label': `${k === 'envelopes' ? 'Limite' : 'Valor'} de ${g.nome}`, oninput: e => { try { aplica(d => P.op.valor(d, g.id, lerValor(e.target.value, 'Valor')), false); } catch {} } }) : null;
    return h('li', { class: 'pers-grupo', 'data-g': g.id },
      h('div', { class: 'linha' }, h('i', { class: 'ponto ' + g.cor }), nome, num),
      cores(g),
      !g.futuro && h('p', { class: 'mudo peq' }, cs.length ? `Centros: ${cs.map(c => c.name).join(', ')}.` : modo === 'valor' ? 'Nenhum centro ainda.' : 'Nenhum centro: recebe os centros novos que não tiverem grupo.'),
      g.futuro && h('p', { class: 'mudo peq' }, h('span', { class: 'etiqueta neutra' }, 'Para o futuro'), ' ', k === 'pague' ? 'Comparado com o que você separou no mês.' : 'Comparado com o que sobra das receitas depois dos gastos.'),
      h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt txt', onclick: () => separar(g) }, 'Separar em dois'), h('button', { type: 'button', class: 'bt txt', onclick: () => juntar(g) }, 'Juntar com outro'),
        modo === 'valor' && h('button', { type: 'button', class: 'bt txt perigo', 'aria-label': `Tirar ${g.nome}`, onclick: () => aplica(d => P.op.excluir(d, g.id)) }, 'Tirar')));
  };
  const atualiza = () => {
    if (modo === 'pct') { const c = P.confereSoma(ed.d); soma.replaceChildren(h('p', { class: 'nota ' + (c.ok ? '' : 'aviso') }, c.ok ? 'Os percentuais somam 100%. Cada real da renda tem um lugar.' : c.falta > 0 ? `Soma: ${dec(c.soma)}%. Faltam ${dec(c.falta)}% para fechar 100%. Dá para salvar assim, mas essa parte da renda fica sem destino.` : `Soma: ${dec(c.soma)}%. Passou ${dec(-c.falta)}% de 100%. Tire de algum grupo.`)); }
    else if (modo === 'valor') { const t = ed.d.grupos.reduce((a, g) => a + g.valor, 0); soma.replaceChildren(h('p', { class: 'nota' }, `Total planejado: ${brl(t)}${P.rendaBase(s, app.mes || mesLocal()).valor ? ` de ${brl(renda)} de renda` : ''}.`)); }
    const difs = P.diferencas(ed.antes, ed.d, s.centers), err = P.problemas(ed.d, k);
    const barra = (titulo, d) => h('div', { class: 'pilha j' }, h('span', { class: 'mudo peq' }, titulo), divisaoGrupos(d.grupos, modo));
    previa.replaceChildren(barra('Como está', ed.antes), barra('Como fica', ed.d),
      modo !== 'livre' && h('ul', { class: 'ex-lista' }, ed.d.grupos.map(g => h('li', null, h('i', { class: 'ponto ' + g.cor }), h('span', null, g.nome + (g.pct != null ? ` (${dec(g.pct)}%)` : '')), h('strong', { class: 'num' }, brl(modo === 'pct' ? Math.round(renda * (g.pct || 0) / 100) : g.valor))))),
      modo === 'pct' && h('p', { class: 'mudo peq' }, `Valores com renda de ${brl(renda)}${P.rendaBase(s, app.mes || mesLocal()).valor ? '' : ' (exemplo)'}.`),
      difs.length ? h('div', { class: 'pilha j' }, h('strong', null, 'O que muda'), h('ul', { class: 'pers-difs' }, difs.map(x => h('li', null, x)))) : h('p', { class: 'mudo' }, 'Nada mudou ainda.'),
      err.map(x => h('p', { class: 'nota erro' }, x)));
  };
  const desenha = () => {
    const gasto = ed.d.grupos.filter(g => !g.futuro);
    corpo.replaceChildren(
      folha(`Seus ${nomeGrupo === 'grupo' ? 'grupos' : nomeGrupo + 's'}`, h('ul', { class: 'pers-lista' }, ed.d.grupos.map(cartao)), soma,
        h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt', onclick: () => novo(false) }, `Novo ${nomeGrupo}`), k !== 'kakebo' && k !== 'envelopes' && h('button', { type: 'button', class: 'bt', onclick: () => novo(true) }, 'Novo grupo para o futuro'))),
      folha('Em que grupo entra cada centro', h('p', { class: 'mudo' }, 'Mude aqui para juntar ou separar categorias. Vale para todos os meses e não muda os seus lançamentos.'),
        h('div', { class: 'grade' }, s.centers.map(c => campo(c.name, h('select', { value: ed.d.maps[c.id] || '', onchange: e => aplica(d => P.op.mapear(d, c.id, e.target.value)) },
          (modo === 'valor' || !ed.d.maps[c.id]) && h('option', { value: '' }, modo === 'valor' ? (k === 'envelopes' ? 'Fora dos envelopes' : 'Linha própria') : `Automático (${ed.d.grupos.find(g => g.id === P.METODOS[k].padrao?.[c.id])?.nome || ed.d.grupos.find(g => g.id === ed.d.resto)?.nome || gasto[0]?.nome})`),
          gasto.map(g => h('option', { value: g.id }, g.nome))))))),
      folha('Prévia', previa));
    atualiza();
  };
  desenha();
  const salvar = () => { try { P.salvaPersonal(s, k, ed.d); } catch (x) { return toast(x.message, true); } const n = m.nome; ed = null; app.params = {}; app.salvar(); toast(`Pronto. O ${n} agora segue o seu jeito.`); };
  const original = async () => { if (!await confirmar('Voltar ao modelo original', `Os grupos voltam a ser os do ${m.nome}. Seus lançamentos não mudam, e as escolhas que você fez nos grupos do modelo continuam valendo.`, 'Voltar ao original', false)) return; P.voltaOriginal(s, k); ed = null; app.params = {}; app.salvar(); toast(`O ${m.nome} voltou ao modelo original.`); };
  return [cab(`Personalizar: ${m.nome}`, h('button', { class: 'bt txt', onclick: sai }, 'Cancelar')),
    h('div', { class: 'pilha' },
      h('p', { class: 'mudo', style: { maxWidth: '70ch' } }, `Comece pelo modelo e ajuste à sua realidade: renomeie, mude ${modo === 'pct' ? 'as porcentagens' : modo === 'valor' ? 'os valores' : 'os grupos'}, crie, junte ou separe ${nomeGrupo}s e escolha as cores. Confira a prévia e salve. Nada muda nos seus lançamentos.`),
      corpo,
      h('div', { class: 'pers-rodape' }, h('button', { class: 'bt pri', onclick: salvar }, 'Salvar o meu jeito'), h('button', { class: 'bt', onclick: sai }, 'Cancelar'),
        (P.personal(s, k) || P.diferencas(P.rascunho({ ...s, planCustom: { m: {} } }, k), ed.d, s.centers).length > 0) && h('button', { class: 'bt txt empurra', onclick: original }, 'Voltar ao modelo original')))];
}

function plano(app, t) {
  const s = app.state, k = P.metodoAtual(s);
  if (!k || app.params.escolher) return escolherMetodo(app, t);
  if (app.params.personalizar && P.METODOS[app.params.personalizar]) return personalizar(app, t, app.params.personalizar);
  const m = P.METODOS[k], ym = app.mes || mesLocal(), r = P.planoDoMes(s, ym, k);
  if (!app.mes) app.mes = ym;
  const origem = { informada: 'informada por você', segura: 'salário seguro', mes: `receitas de ${mesNome(ym).toLowerCase()}`, tipica: 'média dos últimos meses', nenhuma: 'sem receitas ainda' }[r.renda.origem] || 'renda do mês';
  const seletor = mesesDados(s).length > 0 && h('div', { class: 'mes' }, (() => { const ms = mesesDados(s), i = ms.indexOf(app.mes), vai = x => { app.mes = x; app.tela(); }; return [h('button', { class: 'bt', 'aria-label': 'Mês anterior', disabled: i <= 0, onclick: () => vai(ms[i - 1]) }, '‹'), h('select', { 'aria-label': 'Mês', value: app.mes, onchange: e => vai(e.target.value) }, [...ms].reverse().map(x => h('option', { value: x }, mesNome(x)))), h('button', { class: 'bt', 'aria-label': 'Próximo mês', disabled: i < 0 || i >= ms.length - 1, onclick: () => vai(ms[i + 1]) }, '›')]; })());
  const rotRenda = k === 'kakebo' ? 'Renda e meta' : k === 'pague' ? 'Renda e dia do salário' : 'Renda do mês';
  const faixa = comRenda => h('div', { class: 'faixa-metodo' },
    h('div', { class: 'pilha j', style: { flex: '1 1 260px' } }, h('span', { class: 'mudo peq' }, r.personalizado ? 'Método em uso, do seu jeito' : 'Método em uso'), h('h2', null, termo(GID[k], m.nome)), h('span', { class: 'mudo peq' }, `Renda considerada: ${brl(r.renda.valor)} (${origem})`)),
    h('div', { class: 'linha' }, h('button', { class: 'bt', onclick: () => comoFunciona(app, k) }, 'Como funciona'), comRenda && h('button', { class: 'bt', onclick: () => ajustarRenda(app) }, rotRenda),
      h('button', { class: 'bt', onclick: () => abrirPersonalizar(app, k) }, 'Personalizar'), h('button', { class: 'bt txt', onclick: () => { app.params = { escolher: true }; app.tela(); } }, 'Trocar método')));
  const topo = faixa(true);
  const crise = AU.planoEmCrise(app, ym);
  const corpo = crise || (k === 'kakebo' ? planoKakebo(app, r) : k === 'pague' ? planoPague(app, r) : m.valores ? planoValores(app, r) : planoPercentuais(app, r));
  const semTx = !s.tx.length && h('p', { class: 'nota aviso' }, 'Importe seus lançamentos para comparar o plano com o que aconteceu.');
  if (crise || corpo.frase == null) return [cab(t, seletor), h('div', { class: 'pilha' }, topo, semTx, ...corpo)];
  // Topo enxuto: quanto ainda cabe no mês e a renda; o método, a divisão e o resto ficam em "Ver detalhes".
  const [, principal, ...resto] = corpo;
  return [cab(t, seletor), h('div', { class: 'pilha' }, resumoDoPlano(r, k, corpo.frase, [rotRenda, () => ajustarRenda(app), !r.renda.valor && 'pri']), semTx, avisoSoma(r), principal,
    verDetalhes('plano', `Ver o método (${m.nome}), os números e o resto do mês`, faixa(false), corpo[0], ...resto))];
}
/** Quanto ainda cabe no mês, pelo método em uso. */
function resumoDoPlano(r, k, frase, acao) {
  const cabe = k === 'kakebo' || k === 'pague' ? r.resta : r.linhas.filter(l => !l.sobra && l.alvo > 0).reduce((t, l) => t + l.alvo - l.real, 0);
  const temAlvo = k === 'kakebo' ? r.disponivel > 0 : k === 'pague' ? r.livre > 0 : r.linhas.some(l => !l.sobra && l.alvo > 0);
  return resumoTela({ rotulo: !temAlvo ? 'Ainda cabe no mês' : cabe >= 0 ? (k === 'pague' ? 'Ainda pode gastar' : 'Ainda cabe no mês') : 'Passou do que cabia', valor: temAlvo ? brl(Math.abs(cabe)) : null, tom: temAlvo && cabe < 0 ? 'neg' : null, frase, acoes: [acao] });
}

/* ---------- Ferramentas ---------- */
export const FERRAMENTAS = [
  ['dividas', 'Sair das dívidas', 'Bola de neve ou avalanche, avaliar a proposta de acordo do credor e saber quando o nome sai do cadastro.'],
  ['semanas', 'Desafio das 52 semanas', 'Guarde um valor que cresce toda semana e chegue ao fim do ano com uma reserva.'],
];
// Telas do menu que também ganham cartão aqui, para quem procura pela tela Ferramentas.
const INTERNOS = [
  ['importar', 'Importar extrato e fatura', 'Traga o extrato em OFX, Excel ou CSV e a fatura do cartão, inclusive em PDF com senha. A leitura acontece neste aparelho.'],
  ['recorrentes', 'Lançamentos automáticos', 'Salário, aluguel e assinaturas ficam prontos na data, para você confirmar com um toque.'],
  ['impostos', 'IR das ações', 'Lucro das vendas na bolsa mês a mês, isenção de R$ 20 mil e o valor do DARF.'],
];
/** Seções da tela Ferramentas. Cada cartão cai na primeira seção que lista 'tela:aba' (ou 'tela:ferramenta') ou a própria tela. */
const SECOES = [
  ['Lançar sem digitar', 'Para os lançamentos entrarem sem você digitar um por um.', ['colar', 'boleto', 'importar', 'recorrentes', 'bancos', 'duplicados']],
  ['Planejar e guardar', 'Para organizar o mês, guardar e sair das dívidas.', ['metas', 'anuais', 'fechamento', 'desafios', 'ferramentas:semanas', 'ferramentas:dividas', 'compras', 'nota', 'cartoes:avista', 'cartoes:cet']],
  ['Casa e família', 'Contas da casa, empréstimos entre pessoas e imóvel.', ['dividir', 'emprestimos', 'imovel:sacprice', 'imovel:alugar', 'imovel:consorcio', 'imovel']],
  ['Carro e viagens', 'Gastos com o carro e o orçamento das viagens.', ['carro', 'viagem', 'imovel:carro']],
  ['Trabalho e impostos', 'Salário, férias, rescisão e o imposto das ações.', ['clt', 'impostos']],
  ['Investimentos', 'Comparar aplicações e planejar a independência.', ['rendafixa', 'independencia', 'cotacoes', 'proventos', 'patrimonio']],
  ['Segurança e ajuda', 'Proteger o app, receber avisos e aprender a usar.', ['trava', 'notificacoes', 'tutorial']],
];
/** Todos os cartões de Ferramentas, já com a seção: { tela, nome, desc, params, secao, interno }. Usada também pela busca geral. */
export function cartoesFerramentas() {
  const l = [...FERRAMENTAS.map(([k, n, d]) => ({ tela: 'ferramentas', nome: n, desc: d, params: { ferramenta: k }, interno: k })), ...INTERNOS.map(([t, n, d]) => ({ tela: t, nome: n, desc: d, params: {} })), ...FERR_EXTRAS.map(([t, n, d, p]) => ({ tela: t, nome: n, desc: d, params: p || {} }))];
  for (const c of l) { const k = chaveItem(c.tela, c.params), i = SECOES.findIndex(([, , ks]) => ks.includes(k)), j = i >= 0 ? i : SECOES.findIndex(([, , ks]) => ks.includes(c.tela)); c.secao = j >= 0 ? SECOES[j][0] : 'Outras'; }
  return l;
}
function ferramentas(app, t) {
  const f = app.params.ferramenta;
  if (f === 'dividas') return dividas(app);
  if (f === 'semanas') return semanas(app);
  const cards = cartoesFerramentas(), cat = montarCatalogo(cards.map(c => ({ ...c, syn: SINONIMOS[chaveItem(c.tela, c.params)] || SINONIMOS[c.tela] || '' })));
  const novos = cards.filter(c => ehNovo(c.tela)).length; let soNovos = !!app.params.novos && novos > 0;
  const cartao = c => h('article', { class: 'metodo' }, h('div', { class: 'linha ferr-cab' }, h('h3', null, c.nome), ehNovo(c.tela) && h('span', { class: 'etiqueta novo' }, 'Novo')), h('p', null, c.desc),
    h('div', { class: 'linha empurra-baixo' }, h('button', { class: 'bt pri', 'aria-label': `Abrir ${c.nome}`, onclick: () => app.ir(c.tela, c.params) }, 'Abrir'), c.interno && h('button', { class: 'bt', 'aria-label': `Como funciona: ${c.nome}`, onclick: () => comoFunciona(app, c.interno) }, 'Como funciona')));
  const corpo = h('div', { class: 'pilha ferr-secoes' }), conta = h('p', { class: 'mudo peq', 'aria-live': 'polite', id: 'ferr-conta' }), resposta = h('div', { class: 'pg-lugar', id: 'ferr-pergunte' });
  const busca = h('input', { type: 'search', id: 'ferr-busca', value: app.params.q || '', autocomplete: 'off', placeholder: 'Ex.: gasolina, salário, dívida', oninput: () => desenha() });
  const botaoNovos = novos > 0 && h('button', { type: 'button', class: 'bt', 'aria-pressed': String(soNovos), onclick: () => { soNovos = !soNovos; botaoNovos.setAttribute('aria-pressed', String(soNovos)); botaoNovos.textContent = soNovos ? 'Mostrar todas' : `Só as novidades (${novos})`; desenha(); } }, soNovos ? 'Mostrar todas' : `Só as novidades (${novos})`);
  function desenha() {
    const q = busca.value.trim(), achados = q ? new Set(buscarItens(q, cat, 99).map(x => cards[cat.indexOf(x)])) : null;
    const vis = cards.filter(c => (!achados || achados.has(c)) && (!soNovos || ehNovo(c.tela)));
    // Pergunte à Gaveta: uma pergunta ("quanto falta para a reserva?") ganha a resposta acima dos cartões.
    const pg = q ? blocoPergunte(app, q, { preencher: t => { busca.value = t; desenha(); busca.focus(); } }) : null; resposta.replaceChildren(...[pg].filter(Boolean));
    const secoes = [...SECOES.map(([n, d]) => [n, d]), ['Outras', '']].map(([n, d]) => [n, d, vis.filter(c => c.secao === n)]).filter(([, , l]) => l.length);
    corpo.replaceChildren(...secoes.map(([n, d, l], i) => h('section', { class: 'pilha j ferr-secao', 'aria-labelledby': 'ferr-s' + i }, h('h2', { id: 'ferr-s' + i }, n), d && h('p', { class: 'mudo peq' }, d), h('div', { class: 'metodos' }, l.map(cartao)))));
    if (!vis.length && pg && !pg.classList.contains('pg-nao')) corpo.replaceChildren();
    else if (!vis.length) corpo.replaceChildren(h('div', { class: 'vazio' }, h('p', null, 'Nenhuma ferramenta com essas palavras. Tente outra, sem se preocupar com acentos, ou use a lupa para buscar em todo o app.'), h('button', { type: 'button', class: 'bt', onclick: () => { busca.value = ''; soNovos = false; if (botaoNovos) { botaoNovos.setAttribute('aria-pressed', 'false'); botaoNovos.textContent = `Só as novidades (${novos})`; } desenha(); busca.focus(); } }, 'Mostrar todas')));
    conta.textContent = q || soNovos ? `${vis.length} de ${cards.length} ferramentas.` : `${cards.length} ferramentas.`;
  }
  desenha();
  return [cab(t), h('div', { class: 'pilha' }, h('p', { class: 'mudo', style: { maxWidth: '68ch' } }, 'Calculadoras e funções para o dia a dia, separadas por assunto. Tudo é calculado neste aparelho, e o que você preencher fica salvo no seu cofre cifrado.'),
    h('div', { class: 'linha ferr-busca', role: 'search' }, h('label', { class: 'campo', for: 'ferr-busca' }, h('span', null, 'Procurar uma ferramenta'), busca), botaoNovos), conta, resposta, corpo)];
}
const voltarFerr = app => h('button', { class: 'bt txt', onclick: () => app.ir('ferramentas') }, 'Todas as ferramentas');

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
    if (location.hash === '#ferramentas' && app.params.ferramenta === 'dividas' && !document.querySelector('dialog[open]')) app.tela();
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
      app.ir('ferramentas', { ferramenta: 'dividas', sim: { id: d.id, prop: p.id } });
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
  const voltar = h('button', { class: 'bt txt', onclick: () => app.ir('ferramentas', { ferramenta: 'dividas' }) }, 'Voltar às dívidas');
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

function dividas(app) {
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
      p.parcela > 0 && h('button', { class: 'bt txt', 'aria-label': `Simular proposta de ${d.name}`, onclick: () => app.ir('ferramentas', { ferramenta: 'dividas', sim: { id: d.id, prop: p.id } }) }, 'Simular'),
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
    h('div', null, h('button', { class: 'bt pri', onclick: () => app.ir('ferramentas', { ferramenta: 'dividas', roteiro: true }) }, 'Pedir repactuação (Lei 14.181)')));
  const resumo = {}, detalhes = [h('p', { class: 'mudo', style: { maxWidth: '68ch' } }, 'Bola de neve ou avalanche para escolher a ordem, avaliar a proposta de acordo do credor e saber quando o nome sai do cadastro.')];
  const out = [cab('Sair das dívidas', voltarFerr(app), h('button', { class: 'bt', onclick: () => comoFunciona(app, 'dividas') }, 'Como funciona')),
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
        h('div', null, h('button', { class: 'bt txt', onclick: () => app.ir('ferramentas', { ferramenta: 'dividas' }) }, 'Voltar à simulação sem o acordo'))));
    }
    let veredito = '';
    if (bn.ok && av.ok) { const dj = bn.juros - av.juros, dm = bn.meses - av.meses; veredito = dj > 0 ? `A avalanche economiza ${brl(dj)} de juros${dm > 0 ? ` e termina ${plural(dm, 'mês', 'meses')} antes` : ''}. A bola de neve quita a primeira dívida mais cedo, o que ajuda a manter o ânimo.` : dj < 0 ? `Aqui a bola de neve sai mais barata, em ${brl(-dj)}.` : 'Com essas dívidas, os dois jeitos dão o mesmo resultado.'; }
    out[out.indexOf(resumo)] = (resumoTela({ rotulo: 'Em dívidas', valor: brl(ds.reduce((t, d) => t + d.balance, 0)), frase: [av.ok ? `Pela avalanche, tudo acaba em ${anos(av.meses)}, com ${brl(av.juros)} de juros.` : 'Com esses valores, as dívidas não acabam em 50 anos.', veredito].filter(Boolean).join(' ') }));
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
      h('div', null, h('button', { class: 'bt', onclick: () => app.ir('ferramentas', { ferramenta: 'dividas', roteiro: true }) }, 'Ver o rascunho do pedido')))),
    h('p', { class: 'mudo peq' }, 'A Gaveta não indica banco, credor nem empréstimo e não dá parecer jurídico. Desconfie de quem cobra para "limpar o nome": use os canais oficiais do credor, o Procon ou a Defensoria.'));
  out.push(verDetalhes('dividas', ds.length ? 'Ver bola de neve e avalanche, prazos do cadastro e a lei' : 'Ver prazos do cadastro e a lei', ...detalhes));
  return out.filter(x => x && x !== resumo);
}

function configDesafio(app) {
  const D = app.state.tools.desafio, hoje = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  return janela('Configurar o desafio', h('div', { class: 'pilha' },
    campo('Data de início', h('input', { type: 'date', name: 'inicio', value: D.start || hoje, required: true })),
    campo('Valor base', dinheiro('base', D.base), 'Semana 1 guarda esse valor; a semana 52 guarda 52 vezes ele.'),
    h('fieldset', null, h('legend', null, 'Ordem'), h('div', { class: 'opcoes' }, h('label', null, h('input', { type: 'radio', name: 'ordem', value: 'c', checked: !D.reverse }), 'Crescente: começa pelo menor valor'), h('label', null, h('input', { type: 'radio', name: 'ordem', value: 'd', checked: D.reverse }), 'Decrescente: começa pelo maior valor')))),
    { ok: 'Salvar', onOk: f => { const b = lerValor(f.get('base'), 'Valor base'); if (!b) throw new Error('Informe o valor base.'); if (!/^\d{4}-\d{2}-\d{2}$/.test(f.get('inicio'))) throw new Error('Informe a data de início.'); D.start = f.get('inicio'); D.base = b; D.reverse = f.get('ordem') === 'd'; app.salvar(); toast('Desafio configurado.'); } });
}
function semanas(app) {
  const D = app.state.tools.desafio, r = P.desafio(D), feitas = new Set(D.done);
  const topo = [cab(termo('desafio-52', 'Desafio das 52 semanas'), voltarFerr(app), h('button', { class: 'bt', onclick: () => comoFunciona(app, 'semanas') }, 'Como funciona'), h('button', { class: 'bt', onclick: () => configDesafio(app) }, D.start ? 'Configurar' : 'Começar'))];
  if (!D.start) return [...topo, folha(null, h('div', { class: 'vazio' }, h('p', null, `Com ${brl0(D.base)} de base, você junta ${brl(r.total)} em um ano.`), h('button', { class: 'bt pri', onclick: () => configDesafio(app) }, 'Começar o desafio')))];
  const marca = n => { if (feitas.has(n)) D.done = D.done.filter(x => x !== n); else D.done = [...D.done, n].sort((a, b) => a - b); app.salvar(); };
  return [...topo, h('div', { class: 'pilha' },
    resumoTela({ rotulo: 'Guardado no desafio', valor: brl(r.guardado), frase: `De ${brl(r.total)}: ${r.feitas} de 52 semanas feitas${r.atual ? `, esta é a ${r.atual}ª` : ''}.${r.atual && !feitas.has(r.atual) ? ` A semana de agora pede ${brl(P.valorSemana(D.base, r.atual, D.reverse))}.` : ''}` }),
    r.atrasadas > 0 && h('p', { class: 'nota aviso' }, `${plural(r.atrasadas, 'semana ficou', 'semanas ficaram')} para trás. Dá para guardar o valor delas agora ou seguir e compensar depois.`),
    folha('Toque na semana em que guardou', h('div', { class: 'grade52' }, Array.from({ length: 52 }, (_, i) => i + 1).map(n => h('button', { type: 'button', class: n === r.atual ? 'agora' : null, 'aria-pressed': String(feitas.has(n)), 'aria-label': `Semana ${n}, ${brl(P.valorSemana(D.base, n, D.reverse))}${feitas.has(n) ? ', guardado' : ''}`, onclick: () => marca(n) }, h('small', null, n), h('span', null, brl0(P.valorSemana(D.base, n, D.reverse))))))),
    verDetalhes('semanas', 'Ver o progresso do ano', folha(null, h('p', { class: 'frase' }, `Você já guardou ${brl(r.guardado)} de ${brl(r.total)}.`), h('div', { class: 'medidor grande' }, h('i', { style: { width: r.guardado / r.total * 100 + '%' } })),
      h('dl', { class: 'trio' }, [['Semanas feitas', `${r.feitas} de 52`], ['Falta guardar', brl(r.falta)], r.atual ? ['Semana atual', r.atual === 0 ? 'Ainda não começou' : `${r.atual}ª`] : null].filter(Boolean).map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b)))))))];
}

/* ---------- Como usar ---------- */
const AJUDA = [
  ['Primeiros passos', ['Importe o extrato do banco em Importar arquivos. Três meses já mostram um bom retrato.', 'Revise os lançamentos marcados em amarelo e corrija o centro de custo quando precisar. O app aprende com cada correção.', 'Escolha um método em Planejamento do mês para ter uma meta.']],
  ['Importar extrato e fatura', ['Aceita OFX de qualquer banco, planilhas Excel (XLS e XLSX) e CSV. As colunas de data, descrição e valor são reconhecidas sozinhas; quando não forem, você indica quais são.', 'Importe também a fatura do cartão. Sem ela, os gastos do cartão não aparecem nos centros de custo.', 'Importar o mesmo arquivo de novo não duplica lançamentos.']],
  ['Lançamentos e centros de custo', ['Cada gasto cai num centro de custo, como Moradia ou Lazer. Você pode criar, renomear e excluir centros.', 'Receitas, transferências entre contas e aplicações ficam fora dos gastos.', 'Em Lançamentos, use a busca e o filtro de período para achar qualquer coisa.']],
  ['Navegar pelo celular', ['A barra de baixo leva a Início, Lançamentos e Planejar com um toque. As outras telas ficam em Mais. O voltar do Android fecha o menu ou a janela aberta antes de sair da tela.', 'Em Lançamentos, toque num lançamento para editar a data, o valor, a descrição ou o centro de custo. Arraste para a esquerda para excluir; o aviso que aparece embaixo tem Desfazer.', 'Na Visão geral, deslize o resumo do mês para o lado para ver o mês anterior ou o seguinte. O selo no alto mostra quando o que você fez foi salvo.']],
  ['Lançar falando e atalhos', ['Toque no botão + no meio da barra de baixo (no computador, nos atalhos da Visão geral), escolha Falar e diga, por exemplo, "gastei 68 no mercado e recebi 1.275 de um freela". O app monta os lançamentos para você conferir.', 'Fale os valores em número. O reconhecimento de voz é do Chrome e passa o áudio pelo Google; se preferir, escreva a frase.', 'Os atalhos Entrada e Saída incluem um lançamento à mão.']],
  ['Contas a vencer', ['Cadastre as contas do mês, como aluguel, luz e internet, com o dia do vencimento.', 'A Visão geral avisa quando uma conta vence hoje, está perto de vencer ou atrasou. Marque como paga quando pagar.', 'Toque em Lembrete na agenda para o Google Agenda avisar no celular todo mês, mesmo com o app fechado.']],
  ['Planejamento do mês', ['Escolha entre kakebo, 50/30/20, base zero, envelopes, seis potes e pague-se primeiro. Os cartões mostram para quem cada um serve e quanto trabalho dá.', 'Toque em Como funciona para ver a ideia, um exemplo com os seus números e a história do método.', 'Toque em Personalizar para deixar o método do seu jeito: renomear, mudar as porcentagens, criar, juntar ou separar grupos e escolher as cores. Voltar ao modelo original desfaz tudo isso.', 'As caixinhas das despesas do ano entram no plano sozinhas, como dinheiro para o futuro.', 'Trocar de método não apaga nada.']],
  ['Ferramentas', ['O simulador de dívidas compara a bola de neve com a avalanche.', 'O desafio das 52 semanas acompanha a sua reserva semana a semana.']],
  ['Carteira e perfil do investidor', ['Importe o relatório de Posição da B3 ou cadastre os investimentos à mão.', 'Responda as 9 perguntas do perfil para ver se a carteira está dentro do teto do seu perfil.', 'O Relatório junta tudo e pode ser salvo em PDF.']],
  ['Finanças compartilhadas', ['Em Segurança e dados, crie um grupo, como Casa, e convide outra pessoa com um código.', 'O grupo tem lançamentos, plano e carteira próprios. Troque entre Pessoal e o grupo no alto do menu.']],
  ['Segurança e celular', ['Seus dados são cifrados neste aparelho antes de serem gravados. Nem quem administra o app consegue lê-los.', 'Guarde a chave de recuperação e baixe uma cópia cifrada de vez em quando.', 'No Chrome do Android, toque em ⋮ e em Instalar app para ter a Gaveta na tela inicial.']],
];
function ajuda(app, t) {
  return [cab(t, h('button', { class: 'bt', onclick: () => app.ir('tutorial') }, 'Trilhas e dúvidas'), h('button', { class: 'bt', onclick: () => app.ir('glossario') }, 'Glossário e guias'), h('button', { class: 'bt pri', onclick: () => passoAPasso(true) }, 'Ver o passo a passo')), h('div', { class: 'pilha', style: { maxWidth: '760px' } },
    resumoTela({ rotulo: 'Como usar', frase: 'Toque num assunto para abrir. Os primeiros ajudam a começar; os outros ficam em Ver mais assuntos.' }),
    h('div', { class: 'sanfona' }, AJUDA.slice(0, 4).map(([n, itens], i) => h('details', { open: i === 0 || null }, h('summary', null, n), h('ul', null, itens.map(x => h('li', null, x)))))),
    verDetalhes('ajuda', `Ver mais ${AJUDA.length - 4} assuntos`, h('div', { class: 'sanfona' }, AJUDA.slice(4).map(([n, itens]) => h('details', null, h('summary', null, n), h('ul', null, itens.map(x => h('li', null, x))))))),
    h('p', null, 'Quer entender um método de planejamento? Abra ', h('a', { href: '#plano', onclick: () => { app.params = { escolher: true }; } }, 'Planejamento do mês'), ' e toque em Como funciona.'),
    h('p', null, 'Não conhece uma palavra, como CDI ou rotativo? Abra o ', h('a', { href: '#glossario', onclick: () => { app.params = {}; } }, 'Glossário e guias'), ': cada termo explicado de forma simples, com exemplo em reais, uma trilha do básico e um passo a passo de cada ferramenta.'))];
}

/* ---------- Passo a passo do primeiro acesso ---------- */
const TOUR = [
  ['Bem-vindo à Gaveta', 'Cada coisa no seu lugar: os gastos, o plano do mês e a reserva guardada. A Gaveta organiza o dinheiro como uma boa gaveta organiza a casa.', 'logo'],
  ['Traga os seus dados', 'Importe o extrato e a fatura do cartão, ou lance falando. Os gastos se separam sozinhos por centro de custo, e você corrige o que precisar.', 'importar'],
  ['Planeje o mês', 'Escolha um método, como o kakebo ou o 50/30/20, e acompanhe semana a semana quanto ainda cabe.', 'plano'],
  ['Tudo em seis áreas', 'Início, Dinheiro, Planejar, Investir, Renda e IR e Ajuda e conta. Cada área abre com cartões ilustrados: toque no que quer fazer. Para voltar, use a seta ao lado do título ou o voltar do celular.', 'casa'],
  ['Contas e ferramentas', 'Receba aviso das contas que vencem, simule a quitação das dívidas e acompanhe o desafio das 52 semanas.', 'sino'],
  ['Seus dados, só seus', 'Tudo é cifrado neste aparelho. Guarde a chave de recuperação e faça uma cópia de vez em quando.', 'cadeado'],
];
const TOUR_KEY = 'prumo-passo-a-passo-1';
export function passoAPasso(forcar) {
  try { if (!forcar && localStorage.getItem(TOUR_KEY)) return; localStorage.setItem(TOUR_KEY, '1'); } catch { if (!forcar) return; }
  let i = 0; const corpo = h('div', { class: 'tour-corpo', 'aria-live': 'polite' }), pontos = h('div', { class: 'pontos', 'aria-hidden': 'true' }), voltar = h('button', { type: 'button', class: 'bt txt' }, 'Voltar'), prox = h('button', { type: 'button', class: 'bt pri' }, 'Próximo');
  const d = h('dialog', { class: 'tour', 'aria-label': 'Passo a passo da Gaveta' }, h('button', { type: 'button', class: 'bt txt pular', onclick: () => d.close() }, 'Pular'), corpo, pontos, h('div', { class: 'linha' }, voltar, h('span', { class: 'empurra' }), prox));
  const mostra = () => {
    const [t, txt, ic] = TOUR[i];
    corpo.replaceChildren(h('div', { class: 'tour-fig' }, ic === 'logo' ? h('img', { src: 'icon.svg', alt: '' }) : icone(ic)), h('h2', null, t), h('p', null, txt), h('p', { class: 'mudo peq' }, `Passo ${i + 1} de ${TOUR.length}`));
    pontos.replaceChildren(...TOUR.map((_, k) => h('i', { class: k === i ? 'on' : null })));
    voltar.disabled = i === 0; prox.textContent = i === TOUR.length - 1 ? 'Começar' : 'Próximo';
  };
  voltar.onclick = () => { if (i > 0) { i--; mostra(); } };
  prox.onclick = () => { if (i < TOUR.length - 1) { i++; mostra(); } else d.close(); };
  d.addEventListener('close', () => d.remove()); document.body.append(d); mostra(); d.showModal();
}

/* ---------- Sobre ---------- */
function sobre(app, t) {
  return [cab(t), h('div', { class: 'pilha', style: { maxWidth: '720px' } },
    h('section', { class: 'folha pilha sobre' }, h('img', { src: 'icon.svg', alt: '', width: 72, height: 72 }),
      h('p', { class: 'frase' }, 'Cada coisa no seu lugar.'),
      h('p', null, 'É na gaveta que a gente guarda as contas, os recibos e aquela reserva do mês. A Gaveta faz o mesmo com o dinheiro: junta extrato, fatura e investimentos, separa os gastos, ajuda a planejar o mês e compara a carteira com o seu perfil de investidor.'),
      h('p', null, 'Ela nasceu como um projeto pessoal e foi aberto para mais pessoas, com contas separadas e a opção de dividir as finanças da casa. Os dados são cifrados no aparelho antes de saírem dele, e ninguém além de você consegue lê-los.'),
      h('p', { class: 'sobre-criador' }, 'Criada e mantida por ', h('strong', null, 'Victor Rodrigues Heringer Ferreira'), '.'),
      h('p', { class: 'mudo peq' }, 'A Gaveta é educacional. Ela não recomenda investimentos e não substitui um profissional certificado.'))),
  ];
}

export const PLANEJAR = { plano: ['Planejamento do mês', plano], ferramentas: ['Ferramentas', ferramentas], ajuda: ['Como usar', ajuda], sobre: ['Sobre', sobre] };
