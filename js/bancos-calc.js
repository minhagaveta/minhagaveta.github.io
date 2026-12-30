// Guia "Como exportar do seu banco": dados de cada banco e a busca. Puro (sem DOM), testável no Node.
// Os passos vêm das páginas de ajuda oficiais, consultadas na data indicada. Onde não achamos a página
// oficial (ou ela não abriu), o banco fica como "não confirmado" e os passos são só o caminho geral, sem nomes de menu inventados.

/** O guia não guarda nada no cofre. */
export function normaliza() { return {}; }

export const CONSULTA = '2026-12-30';
/** Ordem de preferência da Gaveta: OFX é o mais completo; PDF é o último recurso. */
export const FORMATOS = {
  ofx: ['OFX', 'O melhor: traz data, descrição e valor de cada linha, sem nada para ajustar.'],
  csv: ['CSV', 'Muito bom: planilha simples em texto. A Gaveta pode perguntar qual coluna é a data, a descrição e o valor.'],
  xlsx: ['Excel', 'Muito bom: mesma ideia do CSV, em planilha do Excel (XLS ou XLSX).'],
  pdf: ['PDF', 'Último recurso: é feito para ler, não para importar, e nem todo PDF traz as linhas em texto.'],
};
export const ORDEM = ['ofx', 'csv', 'xlsx', 'pdf'];
export const STATUS = {
  confirmado: 'Conferido na ajuda do banco',
  parcial: 'Conferido em parte',
  nao: 'Não confirmado',
};

// Caminho geral para quando não há página oficial que confirme os menus.
const GERAL_APP = ['Abra o app do banco e entre no extrato da conta.', 'Procure um botão com o nome Exportar, Baixar, Compartilhar ou Salvar, ou um ícone de seta para baixo.', 'Escolha o período e, se puder escolher o formato, prefira OFX; depois CSV ou Excel; por último PDF.', 'Salve o arquivo no celular (ou abra o e-mail que o banco mandar) e importe na Gaveta.'];
const GERAL_SITE = ['Entre no internet banking pelo computador.', 'Abra o extrato da conta e escolha o período.', 'Procure Salvar como, Exportar ou um formato com o nome OFX, Money ou Quicken.'];
const GERAL_CARTAO = ['No app, abra o cartão de crédito e escolha a fatura (de preferência a fechada).', 'Procure uma opção de baixar, exportar ou enviar a fatura por e-mail.', 'Se só houver PDF ou nada para baixar, copie as compras e use Colar do banco, ou lance à mão.'];

/*
  Campos: id, nome, apelidos (para a busca), status, conta/cartao: { formatos, ok } (ok = formatos conferidos na fonte),
  app, site, cartaoPassos (passos curtos), periodo, obs, fontes: [[endereço https, nome]], data (AAAA-MM-DD da consulta).
  B3: telas (para onde vai cada arquivo).
*/
const B = [
  { id: 'nubank', nome: 'Nubank', apelidos: ['nu', 'roxinho', 'roxo', 'nu pagamentos'], status: 'parcial',
    conta: { formatos: ['ofx', 'pdf'], ok: true }, cartao: { formatos: [], ok: false },
    app: ['Abra o app do Nubank e toque na área da conta, onde aparece o saldo.', 'Nas ações da conta, deslize para o lado e toque em Pedir extrato ou Exportar extrato (o nome muda conforme a versão do app).', 'Escolha o mês e, se o app perguntar, o formato OFX.', 'O arquivo chega no e-mail cadastrado no app. Salve o anexo no celular e importe na Gaveta.'],
    site: [], cartaoPassos: GERAL_CARTAO,
    periodo: 'Um mês por vez, de qualquer mês desde a abertura da conta.',
    obs: 'Pelo site, o acesso de pessoa física foi encerrado: use o app. A ajuda do Nubank não explica como exportar a fatura do cartão em arquivo (não confirmado).',
    fontes: [['https://comunidade.nubank.com.br/novidades/post/exporte-extratos-diretamente-de-sua-conta-nubank-pelo-app-rbRYnw8qndyPd2S', 'Comunidade Nubank: exportar extrato pelo app'], ['https://blog.nubank.com.br/extrato-bancario/', 'Blog do Nubank: extrato bancário'], ['https://blog.nubank.com.br/login-nubank-site/', 'Blog do Nubank: acesso pelo site']] },

  { id: 'itau', nome: 'Itaú', apelidos: ['itau unibanco', 'itaucard', 'iti', 'personnalite'], status: 'parcial',
    conta: { formatos: ['ofx', 'xlsx', 'pdf'], ok: false }, cartao: { formatos: ['pdf'], ok: false },
    app: ['Abra o app Itaú e entre na conta.', 'Na tela inicial, toque em Acessar extrato.', 'Na página do extrato, toque no ícone de seta para baixo.', 'Escolha o período e toque em Gerar extrato.'],
    site: ['Entre no site do Itaú com agência, conta e senha.', 'Abra Saldo e extrato da conta e clique em Ver extrato.', 'Clique em Salvar como e escolha o formato. Se aparecer OFX ou Money, prefira.', 'Clique em Salvar.'],
    cartaoPassos: ['No app: abra o menu, toque em Cartões e depois em Fatura (ou busque "fatura").', 'No site: clique em Cartões, escolha o cartão e abra a fatura.', 'Na fatura do site há a opção de imprimir: escolha Salvar como PDF na impressão. Se não houver arquivo melhor, use Colar do banco.'],
    periodo: 'No app: últimos 30, 60 ou 90 dias, ou o 1º e o 2º semestre do ano. Períodos mais antigos, pelo site.',
    obs: 'A ajuda do Itaú confirma os menus, mas não lista quais formatos aparecem em Salvar como (os formatos aqui não estão confirmados).',
    fontes: [['https://www.itau.com.br/atendimento-itau/para-voce/conta-corrente/como-consultar-o-meu-extrato-itau-e-o-que-significam-as-siglas-do-extrato', 'Itaú: como consultar o meu extrato'], ['https://www.itau.com.br/atendimento-itau/para-voce/cartao-de-credito', 'Itaú: dúvidas sobre cartão de crédito']] },

  { id: 'bradesco', nome: 'Bradesco', apelidos: ['bradesco cartoes', 'bradescard', 'prime'], status: 'nao',
    conta: { formatos: ['ofx', 'pdf'], ok: false }, cartao: { formatos: ['pdf'], ok: false },
    app: GERAL_APP, site: GERAL_SITE, cartaoPassos: GERAL_CARTAO,
    periodo: 'Não confirmado.',
    obs: 'Não achamos uma página de ajuda do Bradesco com os passos atuais. O manual do banco para o programa Money cita, no internet banking, a área Produtos/Serviços e depois Planejamento Financeiro para baixar lançamentos para programas de finanças, mas pode estar desatualizado (não confirmado).',
    fontes: [['https://assets.bradesco/content/dam/portal-bradesco/assets/common/pdf/manual_money.pdf', 'Bradesco: manual do Money'], ['https://banco.bradesco/html/principal/cartoes/servicoseseguros/2-via-da-fatura/', 'Bradesco: 2ª via da fatura']] },

  { id: 'bb', nome: 'Banco do Brasil', apelidos: ['bb', 'brasil', 'ourocard', 'banco brasil'], status: 'nao',
    conta: { formatos: ['ofx', 'pdf'], ok: false }, cartao: { formatos: ['pdf'], ok: false },
    app: GERAL_APP, site: GERAL_SITE,
    cartaoPassos: ['O BB informa que a fatura do cartão e a segunda via ficam no app e no internet banking.', 'Abra o cartão, escolha a fatura e procure baixar ou salvar.', 'Se só houver PDF, a Gaveta pode ter dificuldade: use Colar do banco ou lance à mão.'],
    periodo: 'Não confirmado.',
    obs: 'A página do BB confirma onde ficam o extrato e a fatura, mas não traz os passos de exportação (não confirmado).',
    fontes: [['https://www.bb.com.br/site/pra-voce/contas/todos-os-produtos-e-servicos/', 'Banco do Brasil: boleto, extrato e serviços da conta'], ['https://www.bb.com.br/site/pra-voce/cartoes-de-credito/fatura-digital/', 'Banco do Brasil: fatura do cartão']] },

  { id: 'caixa', nome: 'Caixa', apelidos: ['cef', 'caixa economica', 'caixa economica federal', 'caixa tem'], status: 'nao',
    conta: { formatos: ['ofx', 'pdf'], ok: false }, cartao: { formatos: ['pdf'], ok: false },
    app: GERAL_APP, site: GERAL_SITE, cartaoPassos: GERAL_CARTAO,
    periodo: 'Não confirmado.',
    obs: 'A página de perguntas do app da Caixa não abriu na consulta (não confirmado). O Caixa Tem é um app diferente do app da conta Caixa.',
    fontes: [['https://www.caixa.gov.br/atendimento/aplicativos/nova-app-caixa/perguntas-frequentes/Paginas/default.aspx', 'Caixa: perguntas frequentes do app']] },

  { id: 'santander', nome: 'Santander', apelidos: ['santa', 'select'], status: 'parcial',
    conta: { formatos: ['pdf'], ok: false }, cartao: { formatos: ['pdf'], ok: false },
    app: ['Abra o app Santander e entre na conta.', 'No alto da tela, abaixo do saldo, toque em Acessar Extrato. Ou abra o Menu e toque em Saldo e extrato.', 'Use Filtrar para escolher o período.', 'Procure a opção de compartilhar ou salvar o extrato (não confirmado) e importe na Gaveta.'],
    site: [], cartaoPassos: GERAL_CARTAO,
    periodo: 'No app: até os últimos 90 dias.',
    obs: 'A ajuda do Santander confirma onde fica o extrato no app, mas não fala de arquivo OFX ou CSV. Pela Central de Atendimento dá para pedir o extrato por e-mail.',
    fontes: [['https://www.santander.com.br/blog/para-voce/consulta-saldo-extrato/', 'Santander: consulte saldo e extrato']] },

  { id: 'inter', nome: 'Inter', apelidos: ['banco inter', 'inter&co', 'interco'], status: 'parcial',
    conta: { formatos: ['ofx', 'csv', 'xlsx', 'pdf'], ok: true }, cartao: { formatos: [], ok: false },
    app: GERAL_APP, site: GERAL_SITE, cartaoPassos: GERAL_CARTAO,
    periodo: 'Não confirmado.',
    obs: 'A ajuda do Inter confirma que o extrato da conta pessoa física sai em PDF, OFX, CSV e Excel, pelo app e pelo internet banking. Os menus exatos não abriram na consulta.',
    fontes: [['https://ajuda.inter.co/conta-digital-pessoa-fisica-e-mei/como-visualizo-e-baixo-meu-extrato-conta-digital-pf-ou-mei', 'Inter: como visualizo e baixo meu extrato']] },

  { id: 'c6', nome: 'C6 Bank', apelidos: ['c6', 'c6bank', 'c seis'], status: 'parcial',
    conta: { formatos: ['ofx'], ok: true }, cartao: { formatos: ['pdf'], ok: true },
    app: GERAL_APP, site: GERAL_SITE,
    cartaoPassos: ['No app do C6, abra as faturas do cartão.', 'Peça a fatura em PDF (o C6 tem um passo a passo para isso).', 'Como é PDF, se a Gaveta não ler tudo, use Colar do banco.'],
    periodo: 'Não confirmado.',
    obs: 'A ajuda do C6 tem os artigos Como exportar o extrato? e O que é o extrato em formato OFX?, e o blog ensina a receber a fatura em PDF. As páginas não abriram na consulta, então os menus não estão confirmados. Para empresas, o extrato também sai em CSV e XLS.',
    fontes: [['https://ajuda.c6bank.com.br/s/article/Como-exportar-o-extrato', 'C6 Bank: como exportar o extrato'], ['https://ajuda.c6bank.com.br/s/article/O-que-%C3%A9-o-formato-OFX', 'C6 Bank: extrato em formato OFX'], ['https://www.c6bank.com.br/blog/como-receber-a-fatura-do-meu-cartao-do-c6-bank-em-pdf', 'C6 Bank: fatura do cartão em PDF']] },

  { id: 'picpay', nome: 'PicPay', apelidos: ['pic pay', 'pic'], status: 'confirmado',
    conta: { formatos: ['csv', 'pdf'], ok: true }, cartao: { formatos: [], ok: false },
    app: ['Na tela inicial do PicPay, toque em Ver extrato.', 'Na seção Serviços, toque na opção de baixar o extrato.', 'Toque em Gerar novo extrato e escolha o período.', 'Espere o arquivo ficar pronto, abra e salve. Prefira o CSV.'],
    site: [], cartaoPassos: GERAL_CARTAO,
    periodo: 'No app, períodos a partir de 1º/1/2025. Antes disso, só pedindo ao atendimento, e sem CSV.',
    obs: 'A ajuda do PicPay não cita OFX nem a fatura do cartão em arquivo.',
    fontes: [['https://meajuda.picpay.com/hc/pt-br/articles/4408499088525-Como-eu-baixo-o-meu-extrato-da-conta-PicPay-em-PDF', 'PicPay: como baixar o extrato']] },

  { id: 'mercadopago', nome: 'Mercado Pago', apelidos: ['mp', 'mercado livre', 'mercadopago'], status: 'nao',
    conta: { formatos: ['pdf', 'xlsx'], ok: false }, cartao: { formatos: [], ok: false },
    app: GERAL_APP, site: GERAL_SITE, cartaoPassos: GERAL_CARTAO,
    periodo: 'Não confirmado.',
    obs: 'O Mercado Pago tem um texto oficial sobre como tirar o extrato, mas a página não abriu na consulta (não confirmado).',
    fontes: [['https://www.mercadopago.com.br/blog/como-obter-extrato-mercado-pago', 'Mercado Pago: como tirar o extrato']] },

  { id: 'btg', nome: 'BTG Pactual', apelidos: ['btg', 'btg banking', 'btg mais'], status: 'nao',
    conta: { formatos: ['pdf'], ok: false }, cartao: { formatos: [], ok: false },
    app: GERAL_APP, site: GERAL_SITE, cartaoPassos: GERAL_CARTAO,
    periodo: 'Não confirmado.',
    obs: 'A página de ajuda do extrato do BTG não abriu na consulta (não confirmado). Para os investimentos em bolsa, use a Área do Investidor da B3.',
    fontes: [['https://banking.btgpactual.com/ajuda/contacorrente/extrato', 'BTG Pactual: ajuda sobre o extrato']] },

  { id: 'xp', nome: 'XP', apelidos: ['xp investimentos', 'banco xp', 'xpi'], status: 'nao',
    conta: { formatos: ['pdf'], ok: false }, cartao: { formatos: [], ok: false },
    app: GERAL_APP, site: GERAL_SITE, cartaoPassos: GERAL_CARTAO,
    periodo: 'Não confirmado.',
    obs: 'A XP tem o artigo Como consultar o extrato pelo app, mas ele não abriu na consulta (não confirmado). Para os investimentos em bolsa, use a Área do Investidor da B3.',
    fontes: [['https://atendimento.xpi.com.br/artigo/1695-como-consultar-o-extrato-pelo-app', 'XP: como consultar o extrato pelo app']] },

  { id: 'sicoob', nome: 'Sicoob', apelidos: ['sicoobnet', 'cooperativa', 'bancoob'], status: 'nao',
    conta: { formatos: ['ofx', 'pdf'], ok: false }, cartao: { formatos: [], ok: false },
    app: GERAL_APP, site: GERAL_SITE, cartaoPassos: GERAL_CARTAO,
    periodo: 'Não confirmado.',
    obs: 'A página do app Sicoob não abriu na consulta (não confirmado). Cada cooperativa pode ter detalhes diferentes: na dúvida, pergunte na sua.',
    fontes: [['https://www.sicoob.com.br/web/sicoob/conheca-appsicoob', 'Sicoob: conheça o app']] },

  { id: 'sicredi', nome: 'Sicredi', apelidos: ['sicredi mobi', 'cooperativa'], status: 'nao',
    conta: { formatos: ['pdf'], ok: false }, cartao: { formatos: [], ok: false },
    app: GERAL_APP, site: GERAL_SITE, cartaoPassos: GERAL_CARTAO,
    periodo: 'Não confirmado.',
    obs: 'Não achamos a página oficial de exportação (não confirmado). O Sicredi Extrato, que aparece no site, é um serviço à parte, com tarifa, que manda um extrato mensal detalhado.',
    fontes: [['https://www.sicredi.com.br/site/conta-corrente/', 'Sicredi: conta corrente'], ['https://www.sicredi.com.br/html/para-voce/conta-corrente/sicredi-extrato/', 'Sicredi: Sicredi Extrato']] },

  { id: 'banrisul', nome: 'Banrisul', apelidos: ['banco do estado do rio grande do sul', 'banrisul digital'], status: 'nao',
    conta: { formatos: ['ofx', 'pdf'], ok: false }, cartao: { formatos: [], ok: false },
    app: GERAL_APP, site: GERAL_SITE, cartaoPassos: GERAL_CARTAO,
    periodo: 'Não confirmado.',
    obs: 'O Banrisul tem um tutorial passo a passo do app, mas ele não abriu na consulta (não confirmado).',
    fontes: [['https://www.banrisul.com.br/bob/data/Tutoriais-passo-a-passo-app-Banrisul-Digital.pdf?cache=0', 'Banrisul: tutoriais do app']] },

  { id: 'neon', nome: 'Neon', apelidos: ['banco neon'], status: 'parcial',
    conta: { formatos: ['pdf'], ok: false }, cartao: { formatos: [], ok: false },
    app: ['Na tela inicial do Neon, toque no seu nome.', 'Abra Solicitar documentos e escolha Extrato do período.', 'Outro caminho: toque em Saldo, depois no ícone de download, e escolha o período.', 'Salve o arquivo e importe na Gaveta.'],
    site: [], cartaoPassos: GERAL_CARTAO,
    periodo: 'Últimos 30 dias, 3, 6 ou 9 meses, ou anos anteriores.',
    obs: 'A ajuda do Neon confirma o caminho, mas não diz o formato do arquivo (não confirmado) nem fala da fatura do cartão.',
    fontes: [['https://produtos.neon.com.br/perguntas/artigo/2406024026-como-emito-um-extrato', 'Neon: como emito um extrato']] },

  { id: 'pagbank', nome: 'PagBank', apelidos: ['pagseguro', 'pag bank', 'pag seguro'], status: 'confirmado',
    conta: { formatos: ['ofx', 'csv', 'xlsx', 'pdf'], ok: true }, cartao: { formatos: [], ok: false },
    app: ['Abra o app PagBank e toque em Extratos, no rodapé.', 'No menu de três pontinhos, no canto de cima, toque em Exportar Extrato.', 'Escolha a data inicial e a final.', 'Escolha o formato (prefira OFX) e confirme. Dá para abrir o arquivo no celular ou baixar pelo link que chega no e-mail.'],
    site: ['Entre na conta pelo site do PagBank.', 'No menu lateral, clique em Extratos e Relatórios e depois em Extrato da conta.', 'Escolha o período e clique em Exportar Extrato.', 'Escolha o formato e clique em Exportar.'],
    cartaoPassos: GERAL_CARTAO,
    periodo: 'Você escolhe as datas; a ajuda não informa um limite. O link do e-mail vale por 5 dias.',
    obs: 'A ajuda do PagBank não fala da fatura do cartão em arquivo (não confirmado).',
    fontes: [['https://faq.pagbank.com.br/duvida/como-fazer-o-download-do-extrato-da-conta/1714', 'PagBank: como fazer o download do extrato']] },

  { id: 'next', nome: 'Next', apelidos: ['banco next', 'next me'], status: 'nao',
    conta: { formatos: ['pdf'], ok: false }, cartao: { formatos: [], ok: false },
    app: GERAL_APP, site: [], cartaoPassos: GERAL_CARTAO,
    periodo: 'Não confirmado.',
    obs: 'Não achamos uma página de ajuda do Next sobre exportar o extrato (não confirmado). O Next funciona só pelo app.',
    fontes: [['https://next.me/', 'Next: site oficial']] },

  { id: 'original', nome: 'Original', apelidos: ['banco original'], status: 'nao',
    conta: { formatos: ['pdf'], ok: false }, cartao: { formatos: [], ok: false },
    app: GERAL_APP, site: [], cartaoPassos: GERAL_CARTAO,
    periodo: 'Não confirmado.',
    obs: 'Não achamos uma página de ajuda do Original sobre exportar o extrato (não confirmado).',
    fontes: [['https://www.original.com.br/', 'Banco Original: site oficial']] },

  { id: 'willbank', nome: 'Will Bank', apelidos: ['will', 'willbank', 'banco will'], status: 'parcial',
    conta: { formatos: [], ok: false }, cartao: { formatos: ['pdf'], ok: true },
    app: ['Abra o app do Will Bank.', 'Abra o extrato da conta, com o que entrou e saiu.', 'Procure a opção de baixar ou compartilhar e salve o arquivo.'],
    site: [], cartaoPassos: ['No app, abra a fatura do cartão.', 'Baixe o extrato da fatura em PDF.', 'Se a Gaveta não ler tudo, use Colar do banco.'],
    periodo: 'Não confirmado.',
    obs: 'Segundo notícias de janeiro de 2026, o Banco Central decretou a liquidação do Will Bank, e as páginas de ajuda passaram a levar para o site principal. O app pode não funcionar mais. A ajuda tinha os artigos Onde vejo o extrato da minha conta? e Como baixar o extrato em PDF da minha fatura no app?.',
    fontes: [['https://www.willbank.com.br/', 'Will Bank: site oficial']] },

  { id: 'b3', nome: 'B3 (investimentos)', apelidos: ['area do investidor', 'bolsa', 'investidor b3', 'cei', 'bolsa de valores'], status: 'parcial', b3: true,
    conta: { formatos: ['xlsx', 'pdf'], ok: true }, cartao: { formatos: [], ok: false },
    app: ['Entre em investidor.b3.com.br com o seu CPF e a senha da Área do Investidor. A cada entrada, o site manda um código por e-mail ou SMS.', 'Abra Extratos e escolha a aba: Movimentação (proventos), Negociação (compras e vendas) ou Posição (o que você tem hoje).', 'Escolha o período e filtre.', 'Baixe em Excel e importe na tela certa da Gaveta, pelos botões abaixo.'],
    site: [], cartaoPassos: [],
    periodo: 'Escolha o período no filtro. Para a Negociação, o ideal é desde a sua primeira compra.',
    obs: 'O texto oficial da B3 confirma o endereço e que os relatórios saem em PDF ou Excel; os nomes das abas são os que a Gaveta já usa nas telas Proventos e IR das ações.',
    telas: [['proventos', 'Importar Movimentação', 'Vai para Proventos.'], ['impostos', 'Importar Negociação', 'Vai para IR das ações.'], ['importar', 'Importar Posição', 'Vai para a Carteira.']],
    fontes: [['https://borainvestir.b3.com.br/objetivos-financeiros/organizar-as-contas/o-que-e-a-area-do-investidor-da-b3/', 'B3 Bora Investir: o que é a Área do Investidor'], ['https://www.b3.com.br/pt_br/produtos-e-servicos/central-depositaria/canal-com-investidores/area-do-investidor/', 'B3: Área do Investidor']] },
];
export const BANCOS = B.map(b => ({ ...b, data: b.data || CONSULTA }));
const POR_ID = new Map(BANCOS.map(b => [b.id, b]));
export const banco = id => POR_ID.get(id);

/** Melhor formato da conta pela ordem da Gaveta (OFX > CSV > Excel > PDF); '' se não houver. */
export const preferido = (formatos = []) => ORDEM.find(f => formatos.includes(f)) || '';

/* ---------- Busca ---------- */
export const semAcento = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const limpa = s => semAcento(s).replace(/[^a-z0-9&]+/g, ' ').trim();
const nomes = b => [b.nome, b.id, ...b.apelidos].map(limpa);
/** Busca sem acento por nome e apelido ("roxinho", "bb", "cef"). Quem bate exato vem primeiro, depois o começo, depois o meio. */
export function busca(q = '') {
  const t = limpa(q);
  if (!t) return [...BANCOS];
  const palavras = t.split(' '), nota = b => {
    const ns = nomes(b), tudo = ns.join(' ');
    if (ns.includes(t)) return 0;
    if (ns.some(n => n.startsWith(t))) return 1;
    if (palavras.every(p => ns.some(n => n.split(' ').some(w => w.startsWith(p))))) return 2;
    return palavras.every(p => tudo.includes(p)) ? 3 : 9;
  };
  return BANCOS.map(b => [nota(b), b]).filter(([n]) => n < 9).sort((a, b) => a[0] - b[0]).map(([, b]) => b);
}
