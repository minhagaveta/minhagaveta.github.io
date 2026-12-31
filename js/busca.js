// Busca geral: lupa no topo, Ctrl+K (Cmd+K no Mac) ou "/". Procura telas, ações, lançamentos, dúvidas e glossário.
// Tudo roda neste aparelho, sobre os dados já abertos: nada do que se digita sai daqui nem fica guardado.
import { h, brl, dia, icone, plural } from './ui.js';
import * as B from './busca-calc.js';
import { FERR_EXTRAS } from './extras.js';
import { cartoesFerramentas } from './planejar.js';
import { VERBETES, APELIDOS } from './glossario.js';
import { indiceAjuda, abrirDuvidas } from './ajuda.js';
import { novoTx } from './telas.js';
import { lancarFalando } from './dia.js';
import { abrirColar } from './colar.js';
import { abrirLeitor } from './boleto.js';

/** Descrições curtas das telas do menu que não têm cartão em Ferramentas. */
const DESC = {
  visao: 'Resumo do mês: quanto entrou, saiu e sobrou, com os avisos importantes.', fechamento: 'Resumo do mês que passou, onde estourou e um ajuste para o próximo.',
  patrimonio: 'Quanto você tem ao todo, somando contas, investimentos e bens, menos as dívidas.', relatorio: 'Gastos, reserva, carteira e perfil numa página, para salvar em PDF.',
  plano: 'Escolha um método, como o kakebo ou o 50/30/20, e veja quanto ainda cabe no mês.', ferramentas: 'Todas as calculadoras e funções, separadas por assunto.',
  lancamentos: 'Todos os gastos e entradas, com busca, filtro e revisão.', contas: 'Aluguel, luz e boletos com o dia do vencimento e aviso antes de vencer.',
  cartoes: 'Seus cartões, as parcelas das próximas faturas e o melhor dia de compra.', centros: 'Crie e renomeie as gavetas dos gastos e veja as regras aprendidas.',
  carteira: 'Seus investimentos, a composição e a liquidez.', cotacoes: 'Preço do dia das suas ações e fundos, dólar, euro e cripto.',
  proventos: 'Dividendos, JCP e rendimentos recebidos e a renda passiva por mês.', impostos: 'Lucro das vendas na bolsa, isenção e o valor do DARF.',
  rendafixa: 'Taxas de hoje e comparação de CDB, LCI, LCA, Tesouro e poupança.', perfil: 'Nove perguntas para conhecer o seu perfil de investidor.',
  glossario: 'O que significa cada palavra do mundo das finanças, com exemplo.', conta: 'Senha, chave de recuperação, cópia de segurança, nuvem e grupos.',
  ajuda: 'Dicas gerais de uso e como instalar no celular.', sobre: 'O que é a Gaveta e de onde ela veio.', recorrentes: 'Salário, aluguel e assinaturas prontos na data, para confirmar com um toque.',
};

let catTelas = null, catGlos = null; // montados uma vez, na primeira busca
function catalogoTelas(grupos) {
  if (catTelas) return catTelas;
  const vistos = new Map(), add = (tela, nome, desc, params = {}, onde) => {
    const k = tela + JSON.stringify(params), ja = vistos.get(k);
    if (ja) { ja.desc ||= desc; return; }
    vistos.set(k, { tela, nome, desc: desc || DESC[tela] || '', params, onde, syn: [B.SINONIMOS[B.chaveItem(tela, params)], Object.keys(params).length ? '' : B.SINONIMOS[tela]].filter(Boolean).join(' ') });
  };
  for (const [g, it] of grupos) for (const [k, n] of it) add(k, n, '', {}, `Menu: ${g}`);
  for (const c of cartoesFerramentas()) add(c.tela, c.nome, c.desc, c.params, `Ferramentas: ${c.secao}`);
  for (const [t, n, d, p] of FERR_EXTRAS) add(t, n, d, p || {}, 'Ferramentas');
  return catTelas = B.montarCatalogo([...vistos.values()]);
}
const travaLigada = app => { try { return !!app.session.personal?.trava?.ativa; } catch { return false; } };
function acoes(app) {
  return B.montarCatalogo([
    { nome: 'Nova saída', desc: 'Lançar um gasto à mão.', syn: 'gasto despesa compra lancar saida paguei incluir', ic: 'saida', fn: () => novoTx(app, 'out') },
    { nome: 'Nova entrada', desc: 'Lançar um dinheiro que entrou.', syn: 'receita recebi salario entrada lancar incluir', ic: 'entrada', fn: () => novoTx(app, 'in') },
    { nome: 'Lançar falando', desc: 'Diga o que gastou e confira a lista.', syn: 'voz falar microfone ditar audio lancar', ic: 'mic', fn: () => lancarFalando(app) },
    { nome: 'Colar do banco', desc: 'SMS, notificação ou comprovante de Pix.', syn: 'sms notificacao comprovante pix colar copiar mensagem lancar', ic: 'colar', fn: () => abrirColar(app) },
    { nome: 'Ler boleto', desc: 'Código de barras ou QR Code do Pix pela câmera.', syn: 'boleto codigo barras qr pix camera ler leitor', ic: 'camera', fn: () => abrirLeitor(app) },
    { nome: 'Importar extrato', desc: 'Arquivo OFX, Excel, CSV ou a fatura em PDF.', syn: 'importar ofx csv excel arquivo fatura pdf extrato subir', ic: 'importar', fn: () => app.ir('importar') },
    travaLigada(app) && { nome: 'Trancar a tela', desc: 'Cobre o app até você destravar.', syn: 'bloquear trava trancar digital sair', ic: 'cadeado', fn: () => app.trancar() },
  ].filter(Boolean));
}

let aberta = null;
/** Abre a busca. `grupos` são os grupos do menu ([nome, [[tela, nome, ícone]]]). */
import { blocoPergunte } from './pergunte.js';
export function abrirBusca(app, grupos, q0 = '') {
  if (aberta) { aberta.campo.focus(); aberta.campo.select(); return; }
  const campo = h('input', { type: 'search', id: 'busca-geral', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'busca-lista', 'aria-autocomplete': 'list', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'search', maxlength: 120, value: q0,
    placeholder: 'Telas, lançamentos, valores, dúvidas…', 'aria-describedby': 'busca-dica' });
  const lista = h('div', { id: 'busca-lista', role: 'listbox', 'aria-label': 'Resultados da busca', class: 'busca-lista' }), fala = h('p', { class: 'vh', 'aria-live': 'polite', id: 'busca-fala' });
  const resp = h('div', { class: 'pg-lugar-busca' });
  const fechar = h('button', { type: 'button', class: 'bt txt busca-fechar', onclick: () => d.close() }, 'Fechar');
  const d = h('dialog', { class: 'busca', 'aria-label': 'Buscar na Gaveta' },
    h('div', { class: 'busca-topo' }, h('label', { for: 'busca-geral', class: 'busca-campo' }, icone('lupa'), h('span', { class: 'vh' }, 'Buscar na Gaveta'), campo), fechar),
    h('p', { class: 'mudo peq busca-dica', id: 'busca-dica' }, 'Use as setas para escolher e Enter para abrir. A busca acontece neste aparelho.'), resp, lista, fala);
  let opcoes = [], ativa = -1, quadro = 0, pendente = false;
  const marca = i => {
    ativa = opcoes.length ? (i + opcoes.length) % opcoes.length : -1;
    opcoes.forEach((o, k) => o.el.setAttribute('aria-selected', String(k === ativa)));
    if (ativa >= 0) { campo.setAttribute('aria-activedescendant', opcoes[ativa].el.id); opcoes[ativa].el.scrollIntoView({ block: 'nearest' }); } else campo.removeAttribute('aria-activedescendant');
  };
  const executa = o => { d.close(); o.fn(); };
  const opcao = (titulo, sub, fn, extra) => {
    const i = opcoes.length, el = h('div', { role: 'option', id: 'busca-op-' + i, class: 'busca-op', 'aria-selected': 'false', onclick: () => executa(opcoes[i]), onpointermove: () => { if (ativa !== i) marca(i); } },
      h('span', { class: 'busca-op-tit' }, titulo), sub && h('span', { class: 'busca-op-sub' }, sub), extra);
    opcoes.push({ el, fn }); return el;
  };
  const grupo = (id, nome, itens) => itens.length ? h('div', { role: 'group', 'aria-labelledby': 'busca-g-' + id, class: 'busca-grupo' }, h('div', { role: 'presentation', id: 'busca-g-' + id, class: 'busca-g' }, nome), itens) : null;
  function desenha() {
    pendente = false; const q = campo.value.trim().slice(0, 120); opcoes = [];
    let pg = null; try { pg = q ? blocoPergunte(app, q, { aoAbrir: () => d.close(), preencher: t => { campo.value = t; desenha(); campo.focus(); } }) : null; } catch (e) { console.error(e); }
    resp.replaceChildren(...[pg].filter(Boolean));
    const gs = [], cA = acoes(app);
    if (!q) {
      gs.push(grupo('acoes', 'Ações rápidas', cA.map(a => opcao(a.nome, a.desc, a.fn, null))));
      lista.replaceChildren(...gs.filter(Boolean), h('p', { class: 'mudo peq busca-vazio' }, 'Digite para procurar telas e funções, lançamentos por descrição, valor (45,90) ou data (10/12), dúvidas e palavras do glossário.'));
      fala.textContent = ''; marca(0); return;
    }
    const telas = B.buscarItens(q, catalogoTelas(grupos), 7), acs = B.buscarItens(q, cA, 4);
    const tx = (() => { try { return B.buscarTx(q, app.state.tx, 8); } catch { return { itens: [], total: 0 }; } })();
    const nomesTelas = new Set(telas.map(t => t.nome)), duv = B.buscarDuvidas(q, indiceAjuda(), 5).filter(d => !nomesTelas.has(d.titulo)).slice(0, 3), glos = B.buscarGlossario(q, catGlos ||= B.catalogoGlossario(VERBETES, APELIDOS), 4);
    const abreTx = destaque => { app.periodo = 'todos'; app.filtro = ''; app.ir('lancamentos', { busca: q, ...(destaque && { destaque }) }); };
    gs.push(grupo('acoes', 'Ações rápidas', acs.map(a => opcao(a.nome, a.desc, a.fn))));
    gs.push(grupo('telas', 'Telas e funções', telas.map(t => opcao(t.nome, t.desc, () => app.ir(t.tela, { ...t.params }), h('span', { class: 'busca-op-onde' }, t.onde, B.ehNovo(t.tela) && h('span', { class: 'etiqueta novo' }, 'Novo'))))));
    const ltx = tx.itens.map(x => opcao(x.desc, `${dia(x.date)}${x.account ? ` · ${x.account}` : ''}`, () => abreTx(x.id), h('span', { class: 'busca-op-valor num' + (x.amount > 0 ? ' pos' : '') }, brl(x.amount))));
    if (tx.total > tx.itens.length) ltx.push(opcao(`Ver os ${plural(tx.total, 'lançamento', 'lançamentos')}`, 'Abre Lançamentos já filtrado por esta busca, em todos os meses.', () => abreTx()));
    gs.push(grupo('tx', tx.total ? `Lançamentos (${tx.total.toLocaleString('pt-BR')})` : 'Lançamentos', ltx));
    gs.push(grupo('duvidas', 'Dúvidas', duv.map(doc => opcao(doc.titulo, 'Abre a resposta no chat de dúvidas.', () => abrirDuvidas(app, { doc })))));
    gs.push(grupo('glossario', 'Glossário', glos.map(v => opcao(v.nome, v.frase, () => app.ir('glossario', { termo: v.id })))));
    const n = opcoes.length;
    lista.replaceChildren(...gs.filter(Boolean));
    if (!n) lista.append(h('div', { class: 'busca-vazio pilha j' }, h('p', null, `Nada encontrado para "${q}".`), h('p', { class: 'mudo peq' }, 'Tente outra palavra, sem se preocupar com acentos, ou faça a pergunta no chat de dúvidas.'),
      h('div', null, h('button', { type: 'button', class: 'bt', onclick: () => { d.close(); abrirDuvidas(app, { q }); } }, 'Perguntar no chat de dúvidas'))));
    fala.textContent = n ? `${plural(n, 'resultado', 'resultados')}.` : 'Nenhum resultado.';
    marca(0);
  }
  campo.addEventListener('input', () => { pendente = true; cancelAnimationFrame(quadro); quadro = requestAnimationFrame(desenha); });
  campo.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); marca(ativa + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); marca(ativa - 1); }
    else if (e.key === 'Home' && e.ctrlKey) { e.preventDefault(); marca(0); }
    else if (e.key === 'End' && e.ctrlKey) { e.preventDefault(); marca(opcoes.length - 1); }
    else if (e.key === 'Enter') { e.preventDefault(); if (pendente) { cancelAnimationFrame(quadro); desenha(); } if (opcoes[ativa]) executa(opcoes[ativa]); }
  });
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
  d.addEventListener('close', () => { cancelAnimationFrame(quadro); d.remove(); if (aberta?.d === d) aberta = null; });
  aberta = { d, campo };
  document.body.append(d); d.showModal(); desenha(); campo.focus(); if (q0) campo.select();
}
export const buscaAberta = () => !!aberta;
