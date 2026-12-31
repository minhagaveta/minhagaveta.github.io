// Tela "Como exportar do seu banco": onde baixar o extrato e a fatura em cada banco, para leigos.
// Só mostra texto e links; nada é gravado nem enviado.
import { h, dia, verDetalhes } from './ui.js';
import { termo } from './glossario.js';
import * as B from './bancos-calc.js';

const cab = t => h('div', { class: 'cab' }, h('h1', null, t));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const link = ([url, nome]) => h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, nome);
const passos = (titulo, ps) => ps?.length > 0 && [h('h3', null, titulo), h('ol', { class: 'passos-num' }, ps.map(p => h('li', null, p)))];
const nomes = fs => fs.map(f => B.FORMATOS[f][0]).join(', ');
const formatos = ({ formatos: fs, ok }) => !fs.length ? 'não confirmado' : nomes(fs) + (ok ? '' : ' (não confirmado)');

let procura = ''; // o que foi digitado nesta visita (não vai para o cofre)

function cartao(app, b, aberto) {
  const pref = B.preferido(b.conta.formatos);
  const resumo = h('summary', null, h('span', { class: 'bancos-nome' }, b.nome),
    h('span', { class: 'bancos-chips' }, pref && h('span', { class: 'chip' + (b.conta.ok ? '' : ' bancos-incerto'), title: b.conta.ok ? 'Melhor formato conferido' : 'Formato não confirmado' }, 'Melhor: ' + B.FORMATOS[pref][0] + (b.conta.ok ? '' : '?')), h('span', { class: 'chip bancos-st bancos-' + b.status }, B.STATUS[b.status])));
  const botoes = b.telas
    ? b.telas.map(([tela, rot, dica], i) => h('button', { type: 'button', class: 'bt' + (i ? '' : ' pri'), title: dica, onclick: () => app.ir(tela) }, rot))
    : [h('button', { type: 'button', class: 'bt pri', onclick: () => app.ir('importar') }, 'Importar agora')];
  return h('details', { id: 'banco-' + b.id, open: aberto }, resumo, h('div', { class: 'pilha j bancos-corpo' },
    h('dl', { class: 'bancos-fmt' },
      h('dt', null, b.b3 ? 'Relatórios' : 'Extrato da conta'), h('dd', null, formatos(b.conta)),
      !b.b3 && [h('dt', null, 'Fatura do cartão'), h('dd', null, formatos(b.cartao))],
      h('dt', null, 'A Gaveta prefere'), h('dd', null, pref ? `${B.FORMATOS[pref][0]}. ${B.FORMATOS[pref][1]}` : 'OFX; se não houver, CSV ou Excel; por último PDF.')),
    passos(b.b3 ? 'Na Área do Investidor' : 'No app do celular', b.app),
    passos('No site (internet banking)', b.site),
    passos('Fatura do cartão', b.cartaoPassos),
    h('p', null, h('strong', null, 'Quanto tempo dá para baixar: '), b.periodo),
    b.obs && h('p', { class: 'nota' + (b.status === 'nao' ? ' aviso' : '') }, b.obs),
    h('p', { class: 'mudo peq bancos-fonte' }, b.fontes.length > 1 ? 'Fontes: ' : 'Fonte: ', b.fontes.map((f, i) => [i ? '; ' : '', link(f)]), `. Consultada em ${dia(b.data)}.`),
    h('div', { class: 'linha' }, botoes)));
}

function naoAchei(app) {
  return folha(null,
    h('p', { class: 'mudo' }, 'Os apps dos bancos se parecem. Estas dicas servem para quase todos.'),
    h('ul', { class: 'bancos-dicas' },
      h('li', null, 'No app ou no site do banco, procure palavras como Extrato, Exportar, Baixar, Salvar como, OFX, Money ou Quicken. Money e Quicken são programas antigos de finanças, e o arquivo deles costuma ser o OFX.'),
      h('li', null, 'Se o celular não tiver a opção, tente o internet banking no computador: ele costuma oferecer mais formatos.'),
      h('li', null, 'Peça ao banco: no chat do app ou na central de atendimento, pergunte se dá para mandar o extrato em OFX ou em planilha.'),
      h('li', null, 'Sem arquivo nenhum? Copie as linhas do extrato, o SMS ou a notificação da compra e use Colar do banco: a Gaveta monta os lançamentos.'),
      h('li', null, 'Existe também o Meu Pluggy, um serviço de outra empresa que junta as contas pelo Open Finance e permite exportar uma planilha. A Gaveta não tem ligação com ele e não o indica: se quiser usar, leia antes os termos e o que ele faz com os seus dados.')),
    h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt pri', onclick: () => app.ir('importar') }, 'Importar agora'), h('button', { type: 'button', class: 'bt', onclick: () => app.ir('colar') }, 'Colar do banco')));
}

function tela(app, t) {
  const alvo = app.params.banco;
  const lista = h('div', { class: 'sanfona bancos-lista' }), conta = h('p', { class: 'mudo peq', 'aria-live': 'polite' });
  const desenha = () => {
    const r = B.busca(procura), so = r.length === 1;
    conta.textContent = procura.trim() ? (r.length ? `${r.length} ${r.length === 1 ? 'banco encontrado' : 'bancos encontrados'}.` : 'Nenhum banco com esse nome.') : '';
    lista.replaceChildren(...(r.length ? r.map(b => cartao(app, b, so || b.id === alvo)) : [h('p', { class: 'vazio' }, 'Não achamos esse banco na lista. Veja as dicas de Não achei meu banco, logo abaixo.')]));
  };
  const busca = h('input', { id: 'bancos-busca', type: 'search', autocomplete: 'off', enterkeyhint: 'search', placeholder: 'Ex.: Nubank, Itaú, roxinho, bb', value: procura, oninput: e => { procura = e.target.value; desenha(); } });
  desenha();
  if (alvo && B.banco(alvo)) setTimeout(() => document.getElementById('banco-' + alvo)?.scrollIntoView({ block: 'start' }), 50);
  // A busca do banco no topo; a explicação dos formatos e as dicas ficam recolhidas.
  return [cab(t), h('div', { class: 'pilha' },
    folha('Escolha o seu banco', h('label', { class: 'vh', for: 'bancos-busca' }, 'Buscar banco pelo nome ou apelido'), busca, conta, lista),
    verDetalhes('bancos-naoachei', 'Não achei meu banco', naoAchei(app)),
    verDetalhes('bancos-formatos', 'Qual arquivo baixar: OFX, CSV ou PDF',
      folha(null,
        h('p', null, 'Importar o arquivo do banco é o jeito mais fácil de lançar tudo de uma vez: os gastos entram com data e valor certos e se separam sozinhos por centro de custo. Baixe o ', termo('extrato', 'extrato'), ' da conta e a ', termo('fatura', 'fatura do cartão'), ' e importe os dois.'),
        h('ul', { class: 'bancos-ordem' },
          h('li', null, h('strong', null, termo('ofx', 'OFX')), ': ', B.FORMATOS.ofx[1]),
          h('li', null, h('strong', null, termo('csv', 'CSV ou Excel')), ': ', B.FORMATOS.csv[1]),
          h('li', null, h('strong', null, 'PDF'), ': ', B.FORMATOS.pdf[1], ' Se a Gaveta não conseguir ler o seu, copie as linhas e use Colar do banco.')),
        h('p', { class: 'mudo peq' }, 'Três meses de extrato já dão um bom retrato. Importar o mesmo arquivo de novo não duplica nada.')),
      h('p', { class: 'mudo peq bancos-rodape' }, `Os bancos mudam os apps com frequência. Conferimos as páginas de ajuda em ${dia(B.CONSULTA)}. Onde está escrito "não confirmado", não achamos a página oficial ou ela não abriu: siga o caminho geral e as dicas de Não achei meu banco. Esta tela só mostra textos; nada é enviado a ninguém.`)))];
}

export const TELAS = { bancos: ['Como exportar do seu banco', tela] };
export const FERR = [['bancos', 'Como exportar do seu banco', 'Onde baixar o extrato e a fatura em OFX, CSV ou PDF no app de cada banco, passo a passo, e da B3.']];
export function avisos() { return []; }
export function blocoVisao() { return null; }
