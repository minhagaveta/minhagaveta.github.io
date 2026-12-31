// Busca geral (lupa, Ctrl+K): telas e funções, ações rápidas, lançamentos, dúvidas e glossário.
// Puro (sem DOM), testável no Node. Tudo roda no aparelho: nada do que se digita sai daqui.
import { semAcento, palavras, raiz, ehParada, notas, pedeRecomendacao } from './ajuda-calc.js';

/** Outras palavras que levam a cada tela. Chave: id da tela, ou 'tela:aba' / 'tela:ferramenta' para uma parte dela. */
export const SINONIMOS = {
  visao: 'inicio painel resumo home saldo sobrou',
  fechamento: 'fechar mes balanco resumo mensal estourou estouro ano anual retrospectiva planejar 2027 planejamento ano seguinte proximo ano virada',
  patrimonio: 'riqueza bens patrimonio liquido quanto tenho total',
  relatorio: 'pdf imprimir resumo relatorio',
  plano: 'orcamento kakebo 50 30 20 envelopes potes base zero metodo planejamento planejar caixinha',
  anuais: 'ipva iptu matricula seguro anuidade licenciamento ano anual',
  metas: 'cofrinho caixinha bebe gravidez enxoval casar casamento festa morar junto morar sozinho mudanca reforma obra intercambio carro novo projeto de vida modelo reserva emergencia objetivo sonho guardar poupar juntar meta economizar',
  ferramentas: 'calculadora simulador ferramenta',
  lancamentos: 'extrato gasto despesa transacao movimentacao historico compra',
  contas: 'boleto vencimento vencer aluguel luz agua internet lembrete conta pagar',
  recorrentes: 'automatico repetir todo mes assinatura salario fixo recorrente mensalidade',
  cartoes: 'cartao credito fatura parcela parcelado prestacao limite',
  importar: 'ofx csv excel planilha extrato fatura pdf arquivo subir carregar senha upload',
  centros: 'categoria gaveta regra classificar separar',
  carteira: 'investimento acao fii b3 posicao aplicacao',
  cotacoes: 'preco acao dolar euro bitcoin cripto bolsa ibovespa cotacao',
  proventos: 'dividendo jcp rendimento renda passiva',
  impostos: 'imposto ir darf leao irpf receita ganho capital acao venda',
  rendafixa: 'cdb lci oferta ofertas comparar oferta ipca+ tesouro reserva lca lcd lig cri cra debenture tesouro poupanca selic cdi juros taxa lei 15588 fgc',
  perfil: 'suitability questionario risco investidor',
  tutorial: 'ajuda tutorial duvida chat trilha pergunta pergunte aprender',
  glossario: 'dicionario significado palavra termo',
  conta: 'senha seguranca backup copia exportar dados excluir nuvem drive privacidade grupo compartilhar',
  ajuda: 'dica como usar instalar',
  sobre: 'versao sobre contato',
  duplicados: 'duplicado repetido dobrado igual mesmo gasto duas vezes',
  notificacoes: 'aviso alerta lembrete push celular notificacao avisar',
  trava: 'digital biometria rosto pin bloquear trancar tela trava senha',
  bancos: 'exportar extrato banco nubank itau bradesco santander caixa inter baixar ofx onde',
  carro: 'gasolina combustivel abastecer abastecimento posto etanol alcool oleo revisao ipva moto consumo km litro',
  viagem: 'viagem viajar ferias passagem hotel dolar moeda orcamento exterior',
  mercado: 'mercado supermercado compras lista cupom fiscal nota nfce qr preco vale alimentacao refeicao alelo sodexo pluxee ticket vr caju flash feira',
  emprestimos: 'emprestimo emprestei emprestar devolver deve devendo divida amigo cobrar quem',
  colar: 'sms notificacao comprovante pix copiar colar mensagem',
  boleto: 'boleto codigo barras pix qr code camera ler leitor',
  dividir: 'dividir rachar casa republica casal acerto pix acordo meu seu nosso conversa do mes teto combinado conta conjunta regime de bens',
  trazer: 'trazer banco colar sms notificacao comprovante boleto pix copia e cola linha digitavel codigo de barras camera importar extrato fatura ofx csv excel pdf exportar do banco',
  compromissos: 'contas a vencer vencimento lembrete lancamento automatico recorrente repetir todo mes salario aluguel parcelas cartoes fatura compromisso',
  dividas: 'divida dividas devo emprestimo emprestei me deve quem me deve acordo renegociar nome sujo serasa bola de neve avalanche quitar registrato superendividamento',
  simuladores: 'simulador simuladores renda fixa cdi cdb tesouro comparar financiamento sac price consorcio alugar ou comprar independencia financeira viver de renda',
  imposto: 'ir irpf imposto de renda declaracao receita darf acoes bolsa preco medio restituicao deducao',
  trabalho: 'trabalho clt salario liquido holerite fgts ferias 13 decimo terceiro rescisao demissao desemprego seguro desemprego autonomo mei das carne leao freelancer',
  videos: 'video videos aula aulas videoaula curso tutorial tutoriais apresentacao assistir buffett graham bogle munger lynch juros compostos educacao financeira',
  seguranca: 'seguranca protecao senha copia backup restaurar chave de recuperacao trava digital pin avisos notificacoes golpe antigolpe pix grupo compartilhar perfil funcoes privacidade excluir conta',
  mesada: 'mesada semanada filhos filho filha crianca criancas cofrinho potes gastar guardar doar educacao financeira infantil juros dos pais meta da crianca',
  contratos: 'aluguel reajuste igpm igp-m ipca ivar igp-di inquilino locador locacao multa caucao fiador garantia imobiliaria contrato plano de saude convenio ans teto reajuste anual retroativo faixa etaria idade reembolso mensalidade operadora',
  independencia: 'aposentar aposentadoria fire viver renda liberdade',
  imovel: 'casa apartamento financiamento',
  'imovel:sacprice': 'sac price financiamento amortizar amortizacao',
  'imovel:alugar': 'aluguel alugar comprar casa',
  'imovel:consorcio': 'consorcio carta',
  'imovel:carro': 'uber 99 aplicativo carro corrida',
  clt: 'salario holerite contracheque trabalho salario minimo 1743',
  previsto: 'saldo previsto fluxo caixa previsao livre ate salario quanto posso gastar gastar por dia cheque especial negativo quando cai salario 5 dia util previsao mes',
  nota: 'nota saude financeira score pontuacao indice isfb finhealth diagnostico checkup como estou situacao financeira termometro avaliacao',
  cobrancas: 'assinatura streaming netflix cancelar assinatura gasto escondido cacador conta subiu cobranca duplicada tarifa cesta servicos pacote banco juros cheque especial rotativo iof anuidade raio x servicos essenciais gratuitos',
  antigolpe: 'golpe golpes fraude med devolucao pix contestar contestacao estorno falsa central falso gerente conta segura mao fantasma falso advogado falso parente numero novo bo boletim ocorrencia delegacia virtual 145 banco central pix errado pix grande pausa sos deepfake',
  compras: 'desejo desejos quero comprar lista desejos fila desejos compra impulso black friday horas trabalho garantia garantias nota fiscal defeito conserto assistencia tecnica troca devolucao arrependimento 7 dias garantia estendida procon consumidor reclamar',
  desafios: 'desafio desafios conquista conquistas medalha selo mes sem delivery sem ifood semana sem gastar gastar menos economizar guardar por dia poupar todo dia pague se primeiro 52 semanas habito sequencia',
  irpf: 'imposto renda irpf ir 2027 declaracao anual declarar preciso declarar obrigado restituicao malha fina despesas dedutiveis deducao despesa medica recibo plano saude educacao escola faculdade pgbl previdencia privada pensao alimenticia dependente desconto simplificado completo informe rendimentos bens direitos receita federal prazo',
  autonomo: 'autonomo mei microempreendedor das dasn simei pgmei cnpj teto limite faturamento carne leao darf 0190 livro caixa aluguel recebido exterior pessoa fisica freela freelancer uber motorista aplicativo comissao pro labore renda variavel renda varia salario seguro colchao',
  pouso: 'demissao desemprego perdi emprego fui demitido mandado embora pista pouso modo crise seguro desemprego quanto tempo aguento sem salario',
  inss: 'inss meu inss aposentadoria aposentado pensao pensionista bpc loas beneficio extrato pagamento desconto indevido associacao sindicato contribuicao mensalidade consignado emprestimo consignado margem consignavel rmc rcc cartao consignado cartao beneficio juros consignado teto juros contestar nao reconheco 135 devolucao ressarcimento',
  'clt:holerite': 'holerite contracheque folha pagamento desconto errado inss errado irrf fgts nao caiu deposito fgts extrato fgts dependentes conferir',
  esquecido: 'dinheiro esquecido valores receber svr banco central pis pasep pis antigo cotas abono abono salarial fgts inativo conta inativa restituicao restituicao nao resgatada lote nota fiscal paulista gaucha mineira cashback pontos milhas vale cartao presente consorcio dividendos esquecidos acoes esquecidas',
  'clt:salario': 'liquido inss imposto ir holerite',
  'clt:ferias': 'ferias decimo 13 terceiro',
  'clt:rescisao': 'demissao demitido fgts seguro desemprego aviso previo',
  'cartoes:avista': 'desconto vista parcelar',
  'cartoes:cet': 'emprestimo juros cet custo efetivo financiamento',
  'rendafixa:comparar': 'comparar cdb lci lca tesouro',
  'rendafixa:cdi': 'rendeu rendimento comparar',
  'ferramentas:semanas': 'desafio 52 semanas guardar poupar habito',
  'ferramentas:dividas': 'divida quitar bola neve avalanche juros acordo renegociar renegociacao proposta desenrola nome sujo negativado serasa registrato superendividamento repactuacao',
};
/** Palavras com dono: quando a busca é uma delas, a tela dona vem primeiro (ex.: "empréstimo" leva a Quem me deve, antes do CET). */
const DONO = { emprestimo: 'emprestimos', emprestei: 'emprestimos', imposto: 'impostos', boleto: 'boleto', gasolina: 'carro', cofrinho: 'metas', caixinha: 'metas', duplicado: 'duplicados', viagem: 'viagem', mercado: 'mercado', supermercado: 'mercado', cupom: 'mercado' };
const DONO_R = Object.fromEntries(Object.entries(DONO).map(([k, v]) => [raiz(k), v]));
/** Chave de sinônimo de um item: 'tela:aba' (ou ferramenta) quando houver, senão a tela. */
export const chaveItem = (tela, p = {}) => p.aba ? `${tela}:${p.aba}` : p.ferramenta ? `${tela}:${p.ferramenta}` : tela;

const tokens = t => palavras(t).map(w => ({ w, r: raiz(w) }));
const casa = (q, d) => d.r.startsWith(q.r) || d.w.startsWith(q.w);
const PESOS = { nome: 4, syn: 2.5, desc: 1 };

/** Prepara itens { nome, desc, syn, ... } para a busca (uma vez só). */
export function montarCatalogo(itens) {
  return itens.map(x => ({ ...x, tok: { nome: tokens(x.nome), syn: tokens(x.syn || ''), desc: tokens(x.desc || '') }, nomeN: semAcento(x.nome) }));
}
/** Itens do catálogo que casam com todas as palavras da busca, do mais parecido para o menos. */
export function buscarItens(q, catalogo, n = 6) {
  const qs = tokens(q); if (!qs.length) return [];
  const inteira = semAcento(q).trim();
  return catalogo.map(x => {
    let s = 0;
    for (const t of qs) {
      let melhor = 0;
      for (const [k, w] of Object.entries(PESOS)) for (const d of x.tok[k]) if (casa(t, d)) melhor = Math.max(melhor, w + (d.r === t.r ? 0.5 : 0));
      if (!melhor) return null; s += melhor;
    }
    if (x.nomeN.startsWith(inteira)) s += 3;
    if (x.tela && qs.some(t => DONO_R[t.r] === x.tela)) s += 5;
    return { x, s };
  }).filter(Boolean).sort((a, b) => b.s - a.s || a.x.nome.localeCompare(b.x.nome)).slice(0, n).map(r => r.x);
}

/* ---------- Lançamentos: descrição, valor e data ---------- */
const RE_DATA = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/;
const RE_MIL = /^\d{1,3}(\.\d{3})+(,\d{1,2})?$/, RE_DEC = /^\d+[.,]\d{1,2}$/;
/** Lê a busca: datas (dd/mm ou dd/mm/aaaa), valores (45,90, 45.9, 1.234,56; inteiros valem pelos reais) e palavras. */
export function preparaConsulta(q) {
  const c = { datas: [], valores: [], inteiros: [], textos: [] };
  for (let t of semAcento(q).trim().split(/\s+/)) {
    t = t.replace(/^r\$/, '').replace(/^[-+]/, '').replace(/[,;:!?]+$/, ''); if (!t) continue;
    const d = t.match(RE_DATA);
    if (d && +d[1] >= 1 && +d[1] <= 31 && +d[2] >= 1 && +d[2] <= 12) { c.datas.push({ d: d[1].padStart(2, '0'), m: d[2].padStart(2, '0'), a: d[3] ? (d[3].length === 2 ? '20' + d[3] : d[3]) : '' }); continue; }
    if (RE_MIL.test(t)) { const [r, cs = ''] = t.replace(/\./g, '').split(','); c.valores.push(+r * 100 + +cs.padEnd(2, '0')); continue; }
    if (RE_DEC.test(t)) { const [r, cs] = t.split(/[.,]/); c.valores.push(+r * 100 + +cs.padEnd(2, '0')); continue; }
    if (/^\d+$/.test(t)) { c.inteiros.push(t); continue; }
    if (t.length < 2 || ehParada(t)) continue;
    c.textos.push(t);
  }
  c.vazia = !c.datas.length && !c.valores.length && !c.inteiros.length && !c.textos.length;
  return c;
}
const singular = w => w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w;
/** O lançamento casa com todas as partes da busca? */
export function casaTx(c, x) {
  if (c.vazia) return true;
  const texto = semAcento(`${x.desc || ''} ${x.account || ''}`), abs = Math.abs(x.amount || 0), [a, m, d] = String(x.date || '').split('-');
  return c.datas.every(k => k.d === d && k.m === m && (!k.a || k.a === a))
    && c.valores.every(v => v === abs)
    && c.inteiros.every(i => Math.floor(abs / 100) === +i || texto.includes(i))
    && c.textos.every(w => texto.includes(w) || texto.includes(singular(w)));
}
/** Os n lançamentos mais recentes que casam com a busca, e quantos casam ao todo. */
export function buscarTx(q, tx, n = 8) {
  const c = preparaConsulta(q); if (c.vazia) return { itens: [], total: 0 };
  const l = (tx || []).filter(x => casaTx(c, x)).sort((a, b) => b.date.localeCompare(a.date) || (b.time || '').localeCompare(a.time || ''));
  return { itens: l.slice(0, n), total: l.length };
}

/* ---------- Glossário e dúvidas ---------- */
/** Verbetes que casam pelo nome, pelo id ou por um apelido (o texto curto só reforça). */
export function catalogoGlossario(verbetes, apelidos = {}) {
  const ap = {}; for (const [a, id] of Object.entries(apelidos)) (ap[id] ||= []).push(a.replace(/-/g, ' '));
  return montarCatalogo(verbetes.map(v => ({ id: v.id, nome: v.nome, frase: v.frase, syn: [v.id.replace(/-/g, ' '), ...(ap[v.id] || [])].join(' '), desc: v.frase })));
}
export function buscarGlossario(q, catalogo, n = 4) {
  const qs = tokens(q); if (!qs.length) return [];
  // pelo menos uma palavra precisa estar no nome ou num apelido
  return buscarItens(q, catalogo, 40).filter(x => qs.some(t => [...x.tok.nome, ...x.tok.syn].some(d => casa(t, d)))).slice(0, n);
}
/** As melhores respostas do chat de dúvidas que não são verbetes (esses aparecem no grupo Glossário). */
export function buscarDuvidas(q, indice, n = 3) {
  if (palavras(q).filter(w => w.length >= 3).length === 0) return [];
  if (pedeRecomendacao(q)) { const r = indice.docs.find(d => d.tipo === 'faq' && d.id === 'recomendacao'); return r ? [r] : []; }
  const l = notas(q, indice).filter(x => x.d.tipo !== 'verbete'), top = l[0]?.nota || 0;
  return l.filter(x => x.cobre >= 0.5 && x.nota >= Math.max(2, top * 0.35)).slice(0, n).map(x => x.d);
}

/* ---------- Funções novas desta versão (selo "Novo") ---------- */
/** Telas novas desta versão e a data em que chegaram. O selo some 60 dias depois. */
export const NOVOS = Object.fromEntries(['duplicados', 'notificacoes', 'trava', 'tutorial', 'bancos', 'carro', 'viagem', 'emprestimos'].map(t => [t, '2026-12-30']).concat([['mercado', '2026-12-31'], ['esquecido', '2026-12-31'], ['fechamento', '2026-12-31'], ['previsto', '2026-12-31'], ['nota', '2026-12-31'], ['cobrancas', '2026-12-31'], ['antigolpe', '2026-12-31'], ['compras', '2026-12-31'], ['desafios', '2026-12-31'], ['irpf', '2026-12-31'], ['autonomo', '2026-12-31'], ['pouso', '2026-12-31'], ['inss', '2026-12-31'], ['mesada', '2026-12-31'], ['contratos', '2026-12-31'], ['trazer', '2026-12-31'], ['compromissos', '2026-12-31'], ['dividas', '2026-12-31'], ['simuladores', '2026-12-31'], ['imposto', '2026-12-31'], ['trabalho', '2026-12-31'], ['seguranca', '2026-12-31'], ['videos', '2026-12-31']]));
export const DIAS_NOVO = 60;
export function ehNovo(tela, hoje = new Date().toISOString().slice(0, 10)) {
  const d = NOVOS[tela]; if (!d) return false;
  const fim = new Date(d + 'T12:00:00Z'); fim.setUTCDate(fim.getUTCDate() + DIAS_NOVO);
  return hoje >= d && hoje < fim.toISOString().slice(0, 10);
}
