// Tela "Privacidade e termos", avisos reutilizáveis (investimento, estimativa, fonte das cotações) e o registro do aceite.
// As páginas completas ficam em privacidade.html e termos.html, na raiz, legíveis sem entrar no app.
import { h, dia, resumoTela, verDetalhes } from './ui.js';
import * as L from './legal-calc.js';

const cab = (t, ...a) => h('div', { class: 'cab' }, h('h1', null, t), a.some(Boolean) && h('div', { class: 'acoes' }, a.filter(Boolean)));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const fora = (txt, href, c = 'bt') => h('a', { class: c, href, target: '_blank', rel: 'noopener noreferrer' }, txt);
export const EDUCATIVO = 'Conteúdo educativo, não é recomendação de investimento.';

/* ---------- Avisos reutilizáveis (uma linha discreta no rodapé das telas) ---------- */
/** "Conteúdo educativo, não é recomendação de investimento." com um complemento opcional e o link para a explicação. */
export function avisoInvestimento(extra = '', o = {}) {
  return h('p', { class: ['mudo peq legal-aviso', o.classe].filter(Boolean).join(' ') }, h('strong', null, EDUCATIVO), extra ? ' ' + extra : null, ' ',
    h('a', { href: '#legal', class: 'legal-mais' }, 'Por que este aviso'));
}
/** Para impostos, CLT e outras contas que dependem de regras: "Estimativa; confira com um contador." */
export function avisoEstimativa(texto = 'Estimativa; confira com um contador.', o = {}) {
  return h('p', { class: ['mudo peq legal-aviso', o.classe].filter(Boolean).join(' ') }, h('strong', null, texto), o.extra ? ' ' + o.extra : null);
}
/** Horário em Brasília: "às 14:30" (hoje) ou "de 26/12 às 17:55". Aceita milissegundos, Date ou um texto pronto. */
export function horaCotacao(hora, agora = Date.now()) {
  if (!hora) return '';
  if (typeof hora === 'string') return hora;
  const f = (ms, op) => new Date(ms).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', ...op });
  const ms = +hora; if (!Number.isFinite(ms)) return '';
  const d = f(ms, { day: '2-digit', month: '2-digit' }), hm = f(ms, { hour: '2-digit', minute: '2-digit' });
  return d === f(agora, { day: '2-digit', month: '2-digit' }) ? `às ${hm}` : `de ${d} às ${hm}`;
}
/** Texto da fonte das moedas (também usado na tela Privacidade e termos). */
export const FONTE_MOEDAS = 'Moedas: AwesomeAPI, cotação comercial atualizada no máximo a cada minuto (quase em tempo real, não é tick a tick).';
export const FONTE_PTAX = 'PTAX: Banco Central do Brasil, dados abertos.';
/**
 * Fonte das cotações, com o atraso e o horário. o.moedas, o.ptax e o.cripto acrescentam AwesomeAPI, Banco Central (PTAX) e CoinGecko
 * (exige o "Powered by CoinGecko"). o.soMoedas: sem a parte da brapi (tela só de moedas).
 */
export function fonteCotacoes(hora, o = {}) {
  const q = horaCotacao(hora);
  return h('p', { class: 'mudo peq legal-fonte' }, o.soMoedas ? null : `Cotações de brapi.dev com atraso de pelo menos 15 minutos${q ? `, cotação ${q} (horário de Brasília)` : ''}. Não é tempo real.`,
    o.moedas || o.soMoedas ? ' ' + FONTE_MOEDAS : null, o.ptax ? ' ' + FONTE_PTAX : null, o.cripto ? [' Criptomoedas: ', h('span', { class: 'legal-cg' }, 'Powered by CoinGecko'), '.'] : null,
    ' Dados de terceiros, sem garantia de exatidão.');
}

/* ---------- Aceite ---------- */
/** Registra que a pessoa aceitou a versão atual. Grava sem redesenhar. Chame logo depois de abrir uma conta nova. Só vale nas finanças pessoais. */
export function registrarAceite(app) {
  if (!app?.state || app.session?.active) return false;
  app.state.legal = L.novoAceite(); app.session?.save?.(); return true;
}
export const precisaAceite = app => !!app?.state && !app.session?.active && L.precisaAceite(app.state.legal);

export function avisos(app) {
  if (!precisaAceite(app)) return [];
  const l = app.state.legal;
  return [[l ? `Os Termos de uso ou a Política de Privacidade da Gaveta mudaram (versão ${L.VERSAO}). Veja o que mudou.` : 'Leia o resumo da Política de Privacidade e dos Termos de uso da Gaveta e registre que você os aceita.', l ? 'Ver as mudanças' : 'Ler o resumo', () => app.ir('legal')]];
}

/* ---------- Tela ---------- */
const RESUMO = [
  'A Gaveta é uma ferramenta para organizar as suas finanças, feita por uma pessoa, sem anúncios, sem rastreadores e sem venda de dados. Ela não é banco, corretora, consultoria nem contador, e não movimenta dinheiro.',
  'Lançamentos, carteira, metas e planos são cifrados neste aparelho antes de sair dele. O servidor guarda só esse conteúdo cifrado, o seu e-mail de login e dados técnicos, como a data da última gravação.',
  'Ninguém além de você consegue abrir os seus dados, nem quem administra o app. Por isso, se você perder a senha e também a chave de recuperação, os dados não podem ser recuperados por ninguém.',
  'Cotações, metas, simulações e contas de imposto, CLT ou financiamento são informativas. Não são recomendação de investimento e não substituem um contador ou um profissional autorizado.',
  'As cotações e taxas vêm de serviços de terceiros (brapi.dev, AwesomeAPI, CoinGecko e Banco Central), com atraso e sem garantia. Eles recebem o que é consultado, como os códigos dos ativos, e o endereço de internet do aparelho, nunca o seu e-mail nem os seus valores.',
  'A cópia no Google Drive e as notificações no celular só funcionam se você ligar, e podem ser desligadas quando quiser.',
  'Quem entra num grupo compartilhado vê e altera todas as finanças daquele grupo. As suas finanças pessoais continuam separadas.',
  'Você pode baixar uma cópia dos seus dados e excluir a conta a qualquer momento, em Segurança e dados.',
];
const FONTES = [
  ['brapi.dev', 'Cotações de ações, fundos imobiliários, ETFs e do Ibovespa, com atraso de pelo menos 15 minutos. Cada pessoa usa o próprio token gratuito; a brapi recebe os códigos consultados.'],
  ['Banco Central do Brasil (SGS)', 'Selic, CDI e IPCA, dados públicos do Sistema Gerenciador de Séries Temporais.'],
  ['Banco Central do Brasil (PTAX)', 'Taxa de câmbio oficial (PTAX) do dólar, do euro e de outras moedas, dados abertos do Banco Central.'],
  ['AwesomeAPI', 'Cotação comercial das 12 moedas mais negociadas e do peso argentino, atualizada no máximo a cada minuto (algumas calculadas via dólar). Sem chave; não é tick a tick.'],
  ['CoinGecko', 'Preço das criptomoedas escolhidas, entre as 12 maiores por valor de mercado, em reais e em dólar. Sem chave. Powered by CoinGecko.'],
];

function aceite(app) {
  const l = app.state.legal, vig = dia(L.VIGENCIA);
  if (app.session?.active) return folha('Seu aceite', h('p', { class: 'mudo' }, 'O aceite fica guardado nas suas finanças pessoais. Troque para Pessoal no alto do menu para ver ou registrar.'));
  if (!L.precisaAceite(l)) return folha('Seu aceite', h('p', null, `Você aceitou a versão ${l.versao} em ${dia(l.aceito)}. É a versão em vigor desde ${vig}.`),
    h('p', { class: 'mudo peq' }, 'Quando os documentos mudarem, um aviso aparece na Visão geral com o resumo das mudanças.'));
  const muda = L.mudancasDesde(l?.versao), erro = h('div', { role: 'alert' });
  const caixa = (n, txt) => h('label', { class: 'marca-linha' }, h('input', { type: 'checkbox', name: n, required: true }), h('span', null, txt));
  return folha(l ? 'O que mudou' : 'Seu aceite',
    l ? h('p', null, `Você aceitou a versão ${l.versao} em ${dia(l.aceito)}. A versão ${L.VERSAO} está em vigor desde ${vig}.`) : h('p', null, `Ainda não há registro de que você aceitou a versão ${L.VERSAO}, em vigor desde ${vig}.`),
    h('ul', { class: 'pilha j legal-mudancas' }, muda.map(([v, d, itens]) => h('li', null, h('strong', null, `Versão ${v}, de ${dia(d)}`), h('ul', null, itens.map(x => h('li', null, x)))))),
    h('form', { class: 'pilha', onsubmit: e => { e.preventDefault(); erro.replaceChildren(); if (!registrarAceite(app)) { erro.append(h('p', { class: 'nota erro' }, 'Não consegui registrar agora. Tente de novo.')); return; } app.tela(); } },
      caixa('termos', ['Li e aceito os ', fora('Termos de uso', L.PAGINAS.termos, ''), ' e a ', fora('Política de Privacidade', L.PAGINAS.privacidade, ''), '.']),
      caixa('chave', 'Entendi que, se eu perder a senha e a chave de recuperação, ninguém consegue recuperar os meus dados.'),
      erro, h('div', null, h('button', { class: 'bt pri' }, `Aceitar a versão ${L.VERSAO}`))));
}

function tela(app, t) {
  const l = app.state?.legal, falta = !app.session?.active && L.precisaAceite(l);
  const topo = resumoTela({ rotulo: 'Privacidade e termos', tom: falta ? 'acc' : 'pos',
    valor: app.session?.active ? `Versão ${L.VERSAO}` : falta ? 'Falta registrar o aceite' : `Versão ${l.versao} aceita`,
    frase: `A versão ${L.VERSAO} está em vigor desde ${dia(L.VIGENCIA)}. Sem anúncios, sem rastreadores e sem venda de dados; os seus dados são cifrados neste aparelho.` });
  return [cab(t), h('div', { class: 'pilha' }, topo,
    falta && aceite(app),
    folha('Em resumo', h('ul', { class: 'pilha j legal-resumo' }, RESUMO.slice(0, 3).map(x => h('li', null, x))),
      verDetalhes('legal-resumo', `Ver os outros ${RESUMO.length - 3} pontos`, h('ul', { class: 'pilha j legal-resumo' }, RESUMO.slice(3).map(x => h('li', null, x)))),
      h('p', { class: 'mudo peq' }, 'O resumo ajuda a entender, mas o que vale são os documentos completos abaixo.')),
    folha('Documentos completos', h('p', null, `Versão ${L.VERSAO}, em vigor desde ${dia(L.VIGENCIA)}. Abrem numa aba nova e podem ser lidos sem entrar no app.`),
      h('div', { class: 'linha' }, fora('Política de Privacidade', L.PAGINAS.privacidade, 'bt pri'), fora('Termos de uso', L.PAGINAS.termos))),
    verDetalhes('legal', 'Ver o seu aceite, os seus dados e de onde vêm as cotações', !falta && aceite(app),
    folha('Seus dados', h('p', null, 'Em Segurança e dados você baixa uma cópia completa (cifrada), baixa os lançamentos em planilha, troca a senha, gera outra chave de recuperação e exclui a conta.'),
      h('div', null, h('button', { class: 'bt', onclick: () => app.ir('conta') }, 'Abrir Segurança e dados'))),
    folha('De onde vêm as cotações e taxas', h('ul', { class: 'pilha j legal-fontes' }, FONTES.map(([n, d]) => h('li', null, h('strong', null, n), ': ', d))),
      h('p', { class: 'mudo peq' }, 'Os dados de terceiros podem atrasar, falhar ou ter erros. Confira na fonte oficial antes de decidir.'))))];
}

export const TELAS = { legal: ['Privacidade e termos', tela] };
export const FERR = [['legal', 'Privacidade e termos', 'Resumo da política de privacidade e dos termos de uso, a versão que você aceitou e de onde vêm as cotações.']];
export const blocoVisao = () => null;
