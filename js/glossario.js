// Glossário, trilha do básico e guias passo a passo: explicações para quem nunca estudou finanças.
// Os textos são nossos. As fontes oficiais entram só como link ("Saiba mais").
import { h, icone, verDetalhes } from './ui.js';

export const CATEGORIAS = ['Orçamento', 'Dívidas e crédito', 'Reserva e metas', 'Renda fixa', 'Ações e FIIs', 'Impostos', 'Indicadores', 'Planejamento de longo prazo'];
const [ORC, DIV, RES, RF, ACO, IMP, IND, LP] = CATEGORIAS;
/** Categorias que tratam de investimento: levam o aviso de conteúdo educativo. */
const INVEST = new Set([RF, ACO, IMP, IND, LP]);
export const AVISO = 'Conteúdo educativo, não é recomendação de investimento.';

/** Fontes oficiais: só o endereço e o nome. */
export const FONTES = {
  bc: ['https://www.bcb.gov.br/cidadaniafinanceira', 'Banco Central: cidadania financeira'],
  selic: ['https://www.bcb.gov.br/controleinflacao/taxaselic', 'Banco Central: taxa Selic'],
  pix: ['https://www.bcb.gov.br/estabilidadefinanceira/pix', 'Banco Central: Pix'],
  ibge: ['https://www.ibge.gov.br/explica/inflacao.php', 'IBGE: inflação'],
  pi: ['https://www.gov.br/investidor/pt-br', 'Portal do Investidor (CVM)'],
  cvm: ['https://www.gov.br/cvm/pt-br', 'CVM'],
  td: ['https://www.tesourodireto.com.br/', 'Tesouro Direto'],
  b3: ['https://borainvestir.b3.com.br/', 'B3: Bora Investir'],
  fgc: ['https://www.fgc.org.br/', 'FGC'],
  rf: ['https://www.gov.br/receitafederal/pt-br', 'Receita Federal'],
  inss: ['https://www.gov.br/inss/pt-br', 'INSS'],
  trab: ['https://www.gov.br/trabalho-e-emprego/pt-br', 'Ministério do Trabalho e Emprego'],
  fgts: ['https://www.fgts.gov.br/', 'FGTS (Caixa)'],
  scr: ['https://www.gov.br/pt-br/servicos/obter-relatorio-do-sistema-de-informacoes-de-credito-scr', 'gov.br: relatório do Registrato (SCR)'],
  desenrola: ['https://www.gov.br/fazenda/pt-br/acesso-a-informacao/acoes-e-programas/novo-desenrola-brasil', 'Ministério da Fazenda: Desenrola'],
};

// [id, nome, categoria, em uma frase, explicado de forma simples, exemplo com números, fonte]
const D = [
  /* ---------- Orçamento ---------- */
  ['orcamento', 'Orçamento', ORC, 'O plano de quanto dinheiro entra e para onde ele vai no mês.',
    'É como decidir o que fazer com a mesada antes de recebê-la. Você anota quanto vai entrar, separa o que precisa pagar e escolhe o que fazer com o resto. Sem orçamento, o dinheiro some e a gente nem sabe para onde foi.',
    'Entram R$ 3.000. Aluguel R$ 1.000, mercado R$ 800, transporte R$ 300 e contas R$ 400 somam R$ 2.500. Sobram R$ 500 para guardar ou para o lazer.', 'bc'],
  ['centro-custo', 'Centro de custo', ORC, 'Uma gaveta com nome onde você junta os gastos do mesmo tipo.',
    'Em vez de olhar 200 compras soltas, você junta tudo que é comida em Alimentação, tudo que é ônibus e gasolina em Transporte, e assim por diante. Fica fácil ver qual gaveta está mais pesada e onde dá para mexer.',
    'Mercado R$ 450 + padaria R$ 80 + restaurante R$ 170 = R$ 700 no centro Alimentação. Com renda de R$ 3.500, isso é 20% dela (700 ÷ 3.500).', 'bc'],
  ['gasto-fixo', 'Gasto fixo', ORC, 'Conta que chega todo mês com valor quase igual.',
    'Aluguel, internet, escola e plano de celular são gastos fixos. Como dá para saber o valor antes, eles são os primeiros a entrar no plano do mês. Diminuir um gasto fixo vale muito, porque a economia se repete todo mês.',
    'Aluguel R$ 1.200 + internet R$ 100 + celular R$ 50 = R$ 1.350 por mês. Em um ano, são R$ 16.200. Trocar o celular por um plano de R$ 30 economiza R$ 240 no ano.', 'bc'],
  ['gasto-variavel', 'Gasto variável', ORC, 'Gasto que muda de valor de um mês para o outro.',
    'Mercado, lazer, roupas e presentes mudam todo mês. Para planejar, o melhor é olhar a média dos últimos meses e não só o último. É aqui que costuma dar para economizar mais rápido.',
    'Mercado: R$ 600 em março, R$ 750 em abril e R$ 690 em maio. A média é R$ 680, porque (600 + 750 + 690) ÷ 3 = 680.', 'bc'],
  ['extrato', 'Extrato bancário', ORC, 'A lista de tudo que entrou e saiu da sua conta num período.',
    'É o histórico da conta, linha por linha: salário, Pix, compras no débito, boletos. O banco deixa baixar esse histórico em arquivo (OFX, Excel ou CSV), e a Gaveta lê o arquivo para separar os gastos sozinha.',
    'Saldo no início do mês: R$ 500. Entrou o salário de R$ 3.000 e saíram R$ 2.700 em gastos. Saldo no fim do mês: 500 + 3.000 − 2.700 = R$ 800.', 'bc'],
  ['ofx', 'OFX (arquivo de extrato)', ORC, 'Um tipo de arquivo que o banco gera com cada linha do extrato, pronto para outro programa ler.',
    'OFX quer dizer Open Financial Exchange, um formato feito para trocar dados de banco entre programas. Cada lançamento vem com data, descrição, valor e um código único, então a Gaveta lê tudo sem perguntar nada e reconhece se um lançamento já foi importado. Alguns bancos chamam a opção de Money ou Quicken, nomes de programas antigos que usavam esse arquivo.',
    'Um extrato de 3 meses com 120 lançamentos vira um arquivo OFX de poucos quilobytes. Ao importar, as 120 linhas entram de uma vez; se você importar o mesmo arquivo de novo, as 120 são reconhecidas e nada se repete.', 'bc'],
  ['csv', 'CSV e Excel (planilha do extrato)', ORC, 'Uma planilha com uma linha por lançamento e colunas como data, descrição e valor.',
    'CSV é uma planilha em texto simples, com as colunas separadas por ponto e vírgula ou vírgula. O Excel (XLS ou XLSX) é a mesma ideia num arquivo de planilha. Como cada banco organiza as colunas do seu jeito, a Gaveta pode perguntar qual coluna é a data, qual é a descrição e qual é o valor. Depois de responder uma vez, fica fácil.',
    'Uma linha do CSV: 05/03/2026;MERCADO BOM PRECO;-87,40. A Gaveta lê a data 5 de março de 2026, a descrição MERCADO BOM PRECO e um gasto de R$ 87,40.', 'bc'],
  ['kakebo', 'Kakebo', ORC, 'Método japonês de anotar os gastos e pensar sobre eles com calma.',
    'No começo do mês você decide quanto quer guardar. O resto é o que pode gastar, dividido em quatro grupos: o essencial, os opcionais, a cultura e os extras. No fim do mês, você responde quatro perguntas e anota o que quer melhorar.',
    'Renda de R$ 4.000 e meta de guardar R$ 400. Sobram R$ 3.600 para o mês, cerca de R$ 837 por semana (3.600 ÷ 4,3 semanas).', 'bc'],
  ['r503020', 'Regra 50/30/20', ORC, 'Divide a renda em 50% para necessidades, 30% para desejos e 20% para o futuro.',
    'Necessidade é o que você teria de pagar de qualquer jeito, como moradia e mercado. Desejo é o que deixa a vida melhor, mas daria para cortar, como streaming e restaurante. O futuro é a reserva, os investimentos ou a quitação de dívidas.',
    'Renda de R$ 4.000: até R$ 2.000 para necessidades, até R$ 1.200 para desejos e pelo menos R$ 800 para o futuro.', 'bc'],
  ['base-zero', 'Orçamento base zero', ORC, 'Cada real da renda ganha um destino antes de o mês começar, até sobrar zero para distribuir.',
    'Zero não quer dizer gastar tudo: guardar também é um destino. O que importa é que nenhum dinheiro fica solto, sem plano. Assim você enxerga cada escolha.',
    'Renda de R$ 3.000: aluguel 1.000, mercado 700, transporte 300, contas 400, lazer 200 e guardar 400. A soma dá 3.000, então a renda menos os destinos é zero.', 'bc'],
  ['envelopes', 'Método dos envelopes', ORC, 'Cada tipo de gasto tem um limite no mês, como um envelope com dinheiro dentro.',
    'Antigamente as famílias separavam as notas do salário em envelopes: aluguel, comida, contas. Quando um envelope esvaziava, aquele gasto parava até o mês seguinte. Na Gaveta, o envelope é um limite por centro de custo.',
    'Envelope Lazer com R$ 300. Já saíram cinema de R$ 60 e pizza de R$ 90. Restam R$ 150 para o resto do mês (300 − 60 − 90).', 'bc'],
  ['seis-potes', 'Seis potes', ORC, 'A renda é dividida sempre nas mesmas proporções entre seis potes.',
    'Os potes são: necessidades (55%), liberdade financeira (10%), educação (10%), longo prazo (10%), diversão (10%) e doação (5%). A ideia é cuidar do futuro sem esquecer de aproveitar hoje.',
    'Renda de R$ 3.000: necessidades R$ 1.650; liberdade financeira, educação, longo prazo e diversão R$ 300 cada; doação R$ 150. Total: R$ 3.000.', 'bc'],
  ['divisao-proporcional', 'Divisão proporcional à renda', ORC, 'Um jeito de dividir as contas da casa em que quem ganha mais paga uma parte maior.',
    'Em vez de cada um pagar metade, cada pessoa paga a mesma fatia da própria renda. Assim, a conta pesa igual para todos, mesmo quando os salários são diferentes.',
    'Rendas de R$ 2.000 e R$ 6.000 somam R$ 8.000. A primeira pessoa paga 25% (2.000 ÷ 8.000) e a segunda, 75%. Num aluguel de R$ 1.600, ficam R$ 400 e R$ 1.200.', 'bc'],
  ['pix-copia-cola', 'Pix copia e cola', ORC, 'Um código em texto com todos os dados de um pagamento por Pix.',
    'É o mesmo que o QR Code, só que em letras e números. Você copia o código, cola na área Pix do app do banco, e ele preenche quem recebe e o valor. Antes de confirmar, confira sempre o nome de quem vai receber: golpistas também criam códigos.',
    'Uma conta de luz de R$ 187,40 traz o código. Você copia, cola no app do banco, confere o nome da empresa de energia e o valor de R$ 187,40 e confirma, sem digitar nada.', 'pix'],

  /* ---------- Dívidas e crédito ---------- */
  ['cet', 'Custo Efetivo Total (CET)', DIV, 'O custo verdadeiro de um empréstimo, somando juros, tarifas, seguros e impostos.',
    'O juro anunciado é só uma parte da conta. O CET junta tudo que você vai pagar a mais. Os bancos são obrigados a informar o CET antes de você contratar, e é ele que serve para comparar duas ofertas.',
    'Dois empréstimos de R$ 1.000 com juros de 3% ao mês. O primeiro cobra ainda uma tarifa e um seguro, e o CET dele fica em 3,8% ao mês. O segundo tem CET de 3,2%. O segundo é mais barato.', 'bc'],
  ['rotativo', 'Rotativo do cartão', DIV, 'O crédito que começa quando você paga menos que o total da fatura.',
    'Se você não paga a fatura inteira, o banco empresta o que faltou e cobra juros muito altos sobre isso. É um dos créditos mais caros do país. Desde 2024, por lei, os juros e encargos do rotativo não podem passar do valor da dívida original.',
    'Fatura de R$ 1.000 e você pagou R$ 300. Os R$ 700 que faltaram vão para o rotativo. Com juros de 12% ao mês, no mês seguinte já são R$ 784 (700 × 1,12), sem contar as compras novas.', 'bc'],
  ['fatura', 'Fatura do cartão', DIV, 'A conta do cartão de crédito, com as compras de um período e a data para pagar.',
    'O cartão junta as compras de um mês e fecha a conta numa data, o fechamento. Alguns dias depois vem o vencimento, que é o último dia para pagar sem juros. As parcelas de compras antigas também aparecem em cada fatura.',
    'Entre um fechamento e o outro você comprou R$ 200 e R$ 150, e tinha uma parcela de R$ 100 de uma compra antiga. A fatura vem com R$ 450 para pagar até o vencimento.', 'bc'],
  ['melhor-dia', 'Melhor dia de compra', DIV, 'O dia logo depois do fechamento da fatura, que dá o maior prazo até pagar.',
    'Uma compra feita logo depois do fechamento só entra na fatura do mês seguinte. Por isso o prazo para pagar fica maior. Uma compra feita um dia antes do fechamento já entra na fatura que vai vencer logo.',
    'A fatura fecha no dia 3 e vence no dia 10. Uma compra no dia 4 só será paga no dia 10 do mês seguinte, cerca de 37 dias depois. Uma compra no dia 2 vence no dia 10 do mesmo mês, só 8 dias depois.', 'bc'],
  ['parcelamento-sem-juros', 'Parcelamento sem juros', DIV, 'Dividir uma compra em parcelas iguais que somam o mesmo preço da compra à vista.',
    'Quando a loja dá desconto para quem paga à vista, o "sem juros" esconde um custo. Compare sempre o preço à vista com a soma das parcelas. E lembre que cada parcela ocupa um pedaço das próximas faturas.',
    'TV em 12 × R$ 200 = R$ 2.400, ou R$ 2.160 à vista, com 10% de desconto. Parcelando, você paga R$ 240 a mais pelo prazo.', 'bc'],
  ['comprometimento-renda', 'Comprometimento da renda', DIV, 'A parte da sua renda que já está presa em parcelas de dívidas.',
    'Se uma parte grande do salário já tem dono antes de chegar, sobra pouco para imprevistos. Quanto menor esse número, mais folga você tem para escolher o que fazer com o dinheiro.',
    'Renda de R$ 4.000 e parcelas que somam R$ 1.200 por mês: 30% da renda está comprometida (1.200 ÷ 4.000).', 'bc'],
  ['cheque-especial', 'Cheque especial', DIV, 'Um limite que deixa o saldo da conta ficar negativo, cobrando juros.',
    'Parece dinheiro seu, mas é um empréstimo do banco. Desde 2020 os juros do cheque especial têm teto de 8% ao mês, o que ainda é muito caro. Se entrar nele, saia o quanto antes.',
    'A conta ficou R$ 500 negativa durante um mês inteiro. Com juros de 8% ao mês, são R$ 40 de juros (500 × 0,08), fora o IOF.', 'bc'],
  ['portabilidade', 'Portabilidade de crédito', DIV, 'Levar uma dívida para outro banco que cobra juros menores.',
    'É um direito seu, garantido pelas regras do Banco Central, e não custa nada. O banco novo paga a dívida no antigo e você passa a pagar o novo, com juros menores. O banco antigo pode fazer uma contraproposta para não perder você.',
    'Saldo de R$ 10.000 a 3% ao mês passa para outro banco a 2% ao mês. Os juros do mês caem de R$ 300 para R$ 200.', 'bc'],
  ['bola-de-neve', 'Bola de neve', DIV, 'Jeito de quitar várias dívidas começando pela de menor saldo.',
    'Você paga a parcela mínima de todas e põe todo o dinheiro extra na menor. Quando ela acaba, a parcela que ia para ela passa a reforçar a próxima, e a bola vai crescendo. As vitórias rápidas ajudam a não desistir.',
    'Dívidas de R$ 500, R$ 2.000 e R$ 6.000. O extra vai todo para a de R$ 500. Quando ela acaba, o que você pagava nela soma no ataque à de R$ 2.000, e depois à de R$ 6.000.', 'bc'],
  ['avalanche', 'Avalanche', DIV, 'Jeito de quitar várias dívidas começando pela de juros mais altos.',
    'Você paga a mínima de todas e põe o extra na dívida mais cara. Costuma terminar antes e pagar menos juros que a bola de neve, mas a primeira vitória pode demorar mais.',
    'Cartão a 12% ao mês, crediário a 6% e empréstimo a 4%. A ordem é cartão, crediário e empréstimo. Cada R$ 1.000 no cartão custam R$ 120 de juros por mês; no empréstimo, R$ 40.', 'bc'],

  ['registrato', 'Registrato', DIV, 'O relatório grátis do Banco Central com os empréstimos e dívidas no seu CPF.',
    'Bancos e financeiras informam ao Banco Central cada operação de crédito. No Registrato, dentro do Meu BC, você entra com a conta gov.br nível prata ou ouro e vê cada dívida com o banco, o tipo, o saldo e se está em dia ou atrasada. Serve para conferir se não esqueceu nenhuma e se não há dívida que você não reconhece.',
    'O relatório mostra: cartão de crédito no banco A, R$ 3.200 vencidos há 120 dias, e crédito pessoal no banco B, R$ 5.000 em dia. São 2 dívidas e R$ 8.200 no total.', 'scr'],
  ['negativacao', 'Nome negativado (nome sujo)', DIV, 'Quando uma dívida atrasada é anotada num cadastro de devedores, como Serasa, SPC ou Boa Vista.',
    'A anotação avisa às lojas e aos bancos que há uma conta atrasada, e isso dificulta conseguir crédito. Depois do pagamento integral, o credor tem 5 dias úteis para pedir a exclusão do nome. Mesmo sem pagar, a anotação fica no máximo 5 anos, contados do dia seguinte ao vencimento. A dívida não some: só sai do cadastro.',
    'Dívida vencida em 10/03/2022: a anotação pode ficar até 11/03/2027. Se você pagar tudo numa segunda-feira sem feriado, o credor tem até a segunda-feira seguinte, 5 dias úteis depois, para pedir a exclusão.', 'bc'],
  ['minimo-existencial', 'Mínimo existencial', DIV, 'A parte da renda que as parcelas de dívidas não podem tomar, para a pessoa conseguir viver.',
    'É o valor que precisa sobrar no mês depois de pagar as parcelas das dívidas. Hoje ele é de R$ 600 por mês (Decreto 11.150/2022, com a redação do Decreto 11.567/2023), e o Conselho Monetário Nacional deve revisar o valor todo ano. Financiamento de imóvel, dívidas com bem em garantia e crédito rural não entram nessa conta; o consignado entra.',
    'Renda de R$ 2.000 e parcelas de R$ 1.500 no mês: sobram R$ 500, menos que os R$ 600 do mínimo existencial. É sinal de superendividamento.', 'bc'],
  ['superendividamento', 'Superendividamento', DIV, 'Quando a pessoa de boa-fé não consegue pagar as dívidas sem comprometer o mínimo para viver.',
    'A Lei 14.181/2021, a Lei do Superendividamento, permite pedir a repactuação: uma conversa com todos os credores juntos para montar um plano de pagamento de até 5 anos, preservando o mínimo existencial. O pedido pode ser feito no Procon, na Defensoria Pública ou no centro de conciliação do tribunal. Financiamento de imóvel, dívidas com garantia real e crédito rural ficam fora do plano.',
    'Renda de R$ 2.500, gastos essenciais de R$ 1.500 e três dívidas que somam R$ 12.000. Um plano de R$ 1.000 por mês quita o saldo em 12 meses, sem contar juros, e preserva mais que R$ 600 da renda.', 'bc'],
  ['desenrola', 'Desenrola', DIV, 'Programa do governo federal para renegociar dívidas com desconto e juros limitados.',
    'O Desenrola Famílias, de 2026, aceitava quem ganhava até 5 salários mínimos e tinha dívida de cartão, cheque especial ou crédito pessoal com 91 dias a 2 anos de atraso. Os juros iam até 1,99% ao mês, em até 48 parcelas. A adesão terminou em 31/08/2026; as regras ainda servem de régua para comparar uma proposta.',
    'Dívida de R$ 4.000 com 60% de desconto vira R$ 1.600. Em 24 parcelas a 1,99% ao mês, a parcela fica perto de R$ 85.', 'desenrola'],

  /* ---------- Reserva e metas ---------- */
  ['reserva-emergencia', 'Reserva de emergência', RES, 'Dinheiro guardado só para imprevistos, que você consegue sacar rápido.',
    'Perder o emprego, o carro quebrar, um problema de saúde. A reserva paga essas surpresas sem você precisar de empréstimo caro. Ela fica num lugar seguro e de resgate rápido: a função dela é estar lá quando precisar, não render muito. Muita gente mira de 3 a 12 meses de gastos, conforme a segurança da renda.',
    'Você gasta R$ 3.000 por mês e quer 6 meses de reserva: a meta é R$ 18.000. Guardando R$ 500 por mês, chega lá em 36 meses, sem contar o rendimento.', 'bc'],
  ['taxa-poupanca', 'Taxa de poupança', RES, 'Quanto da sua renda você consegue guardar, em porcentagem.',
    'É o termômetro do hábito de guardar. Não depende do tamanho do salário: quem ganha pouco e guarda 10% está melhor que quem ganha muito e não guarda nada. Quanto maior a taxa, mais rápido chegam a reserva e as metas.',
    'Renda de R$ 5.000 e você guardou R$ 750 no mês. Taxa de poupança: 750 ÷ 5.000 = 0,15, ou 15%.', 'bc'],
  ['meta-financeira', 'Meta financeira', RES, 'Um objetivo com valor e data para acontecer.',
    '"Quero viajar" é um sonho. "Quero R$ 6.000 para viajar em dezembro do ano que vem" é uma meta. Com valor e data, dá para calcular quanto guardar por mês e acompanhar se está no caminho.',
    'Viagem de R$ 6.000 daqui a 12 meses: R$ 500 por mês. Se começar só daqui a 2 meses, sobram 10 meses e passa a ser R$ 600 por mês.', 'bc'],
  ['aporte', 'Aporte', RES, 'Cada dinheiro novo que você coloca num investimento ou numa meta.',
    'Aportar é depositar mais. Fazer aportes pequenos e frequentes costuma funcionar melhor do que esperar juntar um valor grande, porque o hábito se forma e o dinheiro começa a render antes.',
    'Aporte de R$ 300 todo dia 5. Em um ano, são R$ 3.600 aportados (300 × 12), fora o rendimento.', 'bc'],
  ['desafio-52', 'Desafio das 52 semanas', RES, 'Guardar um valor que cresce um pouco a cada semana, durante um ano.',
    'Na semana 1 você guarda R$ 1, na semana 2 guarda R$ 2, e assim até a semana 52. Começa leve e vai crescendo devagar, para o hábito se formar antes de pesar no bolso.',
    'R$ 1 + R$ 2 + … + R$ 52 = R$ 1.378 no fim do ano. Com base de R$ 5 por semana, o total é R$ 6.890 (1.378 × 5).', 'bc'],

  /* ---------- Renda fixa ---------- */
  ['renda-fixa', 'Renda fixa', RF, 'Investimento em que você empresta dinheiro e a regra do rendimento é combinada antes.',
    'Você empresta para o governo, um banco ou uma empresa, e eles devolvem com juros. "Fixa" quer dizer que a regra é conhecida desde o início, não que o valor nunca muda no caminho.',
    'R$ 1.000 num título que paga 10% ao ano. Depois de um ano, são R$ 1.100 antes do imposto.', 'pi'],
  ['poupanca', 'Poupança', RF, 'A caderneta de poupança: aplicação simples, isenta de IR para pessoas físicas e coberta pelo FGC.',
    'O rendimento segue uma regra do governo: quando a Selic está acima de 8,5% ao ano, rende 0,5% ao mês mais a TR; quando está igual ou abaixo, rende 70% da Selic mais a TR. O rendimento cai uma vez por mês, no aniversário do depósito.',
    'R$ 1.000 a 0,5% ao mês rendem cerca de R$ 5 no primeiro mês, sem contar a TR. Se você sacar um dia antes do aniversário, perde o rendimento daquele mês.', 'bc'],
  ['liquidez', 'Liquidez', RF, 'A rapidez para transformar um investimento em dinheiro na conta sem perder valor.',
    'Alta liquidez é poder pedir o dinheiro hoje e recebê-lo logo, pelo valor justo. Baixa liquidez é ter de esperar ou aceitar um preço pior para vender. Para a reserva de emergência, a liquidez é o mais importante.',
    'Um CDB com liquidez diária: você pede o resgate hoje e o dinheiro cai hoje ou no dia seguinte. Já um apartamento de R$ 300.000 pode levar meses para ser vendido.', 'pi'],
  ['carencia', 'Carência', RF, 'O prazo mínimo que o dinheiro precisa ficar aplicado antes de você poder resgatar.',
    'Durante a carência o dinheiro fica preso, mesmo que você precise dele. Por isso, antes de aplicar, olhe a carência e pense se pode ficar sem esse valor durante todo esse tempo.',
    'Uma LCI de R$ 5.000 com carência de 12 meses: se você precisar do dinheiro no 6º mês, não vai conseguir resgatar.', 'pi'],
  ['vencimento', 'Vencimento', RF, 'A data em que o título termina e devolve o dinheiro com o rendimento combinado.',
    'É o dia em que o empréstimo que você fez acaba. Quem fica até o vencimento recebe exatamente o que foi combinado. Algumas aplicações deixam resgatar antes; outras, não.',
    'CDB de R$ 2.000 a 11% ao ano com vencimento em 2 anos. No fim, cerca de R$ 2.464 antes do IR (2.000 × 1,11 × 1,11).', 'pi'],
  ['fgc', 'Fundo Garantidor de Créditos (FGC)', RF, 'Uma proteção que devolve o seu dinheiro, até um limite, se o banco quebrar.',
    'Cobre poupança, conta corrente, CDB, RDB, LC, LH, LCI, LCA e LCD. Não cobre Tesouro Direto (que é do governo), CRI, CRA, LIG, debêntures, ações nem fundos de investimento. O limite é de R$ 250 mil por CPF em cada instituição ou grupo financeiro, e o total devolvido a uma mesma pessoa tem teto de R$ 1 milhão a cada 4 anos.',
    'R$ 300 mil em CDB de um único banco que quebrou: o FGC devolve R$ 250 mil. Com R$ 150 mil em cada um de dois bancos de grupos diferentes, os R$ 300 mil ficariam cobertos.', 'fgc'],
  ['cdb', 'CDB', RF, 'Certificado de Depósito Bancário: um empréstimo que você faz a um banco.',
    'O banco usa o seu dinheiro para emprestar a outras pessoas e devolve com juros. Pode render uma taxa fixa, uma porcentagem do CDI ou a inflação mais uma taxa. Paga IR pela tabela regressiva e tem a proteção do FGC.',
    'R$ 1.000 num CDB a 100% do CDI, com CDI de 12% ao ano: cerca de R$ 120 de rendimento em um ano. Como ficou mais de 360 dias, o IR é 17,5%: R$ 21. Você fica com R$ 99 de lucro.', 'pi'],
  ['lci', 'LCI', RF, 'Letra de Crédito Imobiliário: um empréstimo a um banco para financiar imóveis.',
    'Para pessoas físicas, as LCI emitidas até 31/12/2026 são isentas de IR até o vencimento, mesmo se vendidas depois. As emitidas a partir de 1º/1/2027 têm 5% de IR descontado na fonte, pela Lei 15.588, de 15/12/2026. A data que vale é a da emissão do título, que aparece na nota da aplicação. Têm FGC e um prazo mínimo de carência.',
    'Uma LCI isenta a 90% do CDI rende o mesmo que um CDB a cerca de 109% do CDI que paga 17,5% de IR (90 ÷ 0,825). Com 5% de IR, a mesma LCI renderia 85,5% do CDI líquido (90 × 0,95).', 'pi'],
  ['lca', 'LCA', RF, 'Letra de Crédito do Agronegócio: um empréstimo a um banco para financiar o campo.',
    'Funciona como a LCI, só que o dinheiro vai para o agronegócio. As emitidas até 31/12/2026 são isentas de IR para pessoas físicas; as emitidas a partir de 1º/1/2027 têm 5% de IR na fonte (Lei 15.588/2026). Têm FGC e carência mínima.',
    'LCA de R$ 10.000 a 92% do CDI, com CDI de 12% ao ano: cerca de R$ 1.104 em um ano. Se for isenta, esse é o lucro. Com 5% de IR, ficariam R$ 1.048,80.', 'pi'],
  ['cri-cra', 'CRI e CRA', RF, 'Títulos de dívida de empresas ligadas a imóveis (CRI) ou ao agronegócio (CRA).',
    'Parecem a LCI e a LCA, mas quem deve é uma empresa, não um banco. Por isso não têm FGC: se a empresa não pagar, você pode perder dinheiro. Costumam pagar mais para compensar esse risco. Para pessoas físicas, os emitidos até 31/12/2026 são isentos de IR; os emitidos a partir de 1º/1/2027 têm 5% de IR na fonte (Lei 15.588/2026).',
    'Um CRI paga IPCA + 7% ao ano. Com inflação de 4%, rende cerca de 11,3% no ano (1,04 × 1,07). R$ 10.000 viram cerca de R$ 11.128.', 'pi'],
  ['lcd', 'LCD', RF, 'Letra de Crédito do Desenvolvimento: um empréstimo a um banco de desenvolvimento, como o BNDES, para financiar empresas e obras.',
    'Funciona parecido com a LCI e a LCA, mas o dinheiro vai para projetos de desenvolvimento. Para pessoas físicas, o rendimento é isento de IR (Lei 14.937/2024), e a Lei 15.588/2026 não mudou isso. Tem a proteção do FGC e prazo mínimo de carência.',
    'LCD de R$ 10.000 a 90% do CDI, com CDI de 12% ao ano: cerca de R$ 1.080 em um ano, sem IR. Um CDB precisaria pagar perto de 109% do CDI para deixar o mesmo no bolso (90 ÷ 0,825).', 'pi'],
  ['lig', 'LIG', RF, 'Letra Imobiliária Garantida: um título de banco ligado a financiamentos de imóveis, com garantia própria.',
    'O banco separa uma carteira de financiamentos de imóveis como garantia do título. Não tem FGC: a proteção é essa carteira separada. Para pessoas físicas, as emitidas até 31/12/2026 são isentas de IR; as emitidas a partir de 1º/1/2027 têm 5% de IR na fonte (Lei 15.588/2026).',
    'LIG de R$ 20.000 emitida em 2027 que rende R$ 2.000 no período: 5% de IR na fonte, R$ 100. Ficam R$ 1.900 de lucro.', 'pi'],
  ['debenture', 'Debênture', RF, 'Um empréstimo que você faz diretamente a uma empresa.',
    'A empresa pega dinheiro emprestado com muitas pessoas para crescer e paga juros. Não tem FGC. As debêntures incentivadas, que financiam obras de infraestrutura, são isentas de IR para pessoas físicas.',
    'Debênture de R$ 5.000 que paga 13% ao ano. Em um ano, rende R$ 650 antes do imposto, se a empresa pagar em dia.', 'pi'],
  ['tesouro-selic', 'Tesouro Selic', RF, 'Título do governo que acompanha a taxa Selic.',
    'Você empresta ao governo federal e recebe juros que seguem a Selic dia a dia. É o título que menos balança de preço, por isso muita gente usa para a reserva de emergência. Paga IR pela tabela regressiva.',
    'R$ 1.000 com a Selic em 12% ao ano rendem cerca de R$ 120 em um ano, antes do IR e das taxas. Resgatando em 3 meses, ficam cerca de R$ 1.029 brutos.', 'td'],
  ['tesouro-prefixado', 'Tesouro Prefixado', RF, 'Título do governo com uma taxa fixa combinada no dia da compra.',
    'Você sabe exatamente quanto vai receber se ficar até o vencimento. Se vender antes, o preço pode estar maior ou menor que o pago, por causa da marcação a mercado.',
    'Você paga R$ 700 por um título que devolve R$ 1.000 daqui a 3 anos. O ganho de R$ 300 é certo se ficar até o fim, cerca de 12,6% ao ano.', 'td'],
  ['tesouro-ipca', 'Tesouro IPCA+', RF, 'Título do governo que paga a inflação mais uma taxa fixa.',
    'Ele protege o poder de compra: qualquer que seja a inflação, você ganha acima dela. É muito usado para metas longas, como aposentadoria. Antes do vencimento, o preço oscila bastante.',
    'IPCA + 6% ao ano com inflação de 4%: rende cerca de 10,2% no ano (1,04 × 1,06). R$ 10.000 viram R$ 11.024 antes do IR.', 'td'],
  ['marcacao-mercado', 'Marcação a mercado', RF, 'O preço de um título muda todo dia, conforme os juros do mercado.',
    'Se os juros sobem depois que você comprou, o seu título, que paga menos, passa a valer menos hoje. Se os juros caem, ele passa a valer mais. Quem fica até o vencimento recebe o combinado; quem vende antes recebe o preço do dia.',
    'Você comprou um prefixado de 10% ao ano por R$ 1.000. Os juros sobem para 13%. Para vender agora, alguém só aceita pagar menos, digamos R$ 950. Se esperar o vencimento, recebe o combinado.', 'td'],

  /* ---------- Ações e FIIs ---------- */
  ['renda-variavel', 'Renda variável', ACO, 'Investimento em que o rendimento não é combinado antes e o valor sobe e desce.',
    'Ações, fundos imobiliários e ETFs são renda variável. Ninguém promete quanto você vai ganhar: depende de como vão a empresa, os imóveis e a economia. Em troca do risco, ao longo de muitos anos ela pode render mais.',
    'R$ 1.000 em ações podem virar R$ 1.300 ou R$ 800 em um ano. Não há valor garantido.', 'b3'],
  ['acao', 'Ação', ACO, 'Um pedacinho de uma empresa que você pode comprar.',
    'Quando uma empresa abre o capital, ela se divide em milhões de pedaços e vende na bolsa. Quem compra vira sócio: ganha se a empresa crescer e der lucro, e perde se ela for mal.',
    'Uma empresa dividida em 1 milhão de ações. Com 100 ações, você é dono de 0,01% dela (100 ÷ 1.000.000).', 'b3'],
  ['on-pn-unit', 'Ação ON, PN e Unit', ACO, 'ON dá direito a voto, PN tem preferência nos proventos e Unit é um pacote de ações.',
    'A ação ordinária (ON) deixa votar nas assembleias da empresa. A preferencial (PN) normalmente não vota, mas tem prioridade para receber proventos. A Unit junta ações de tipos diferentes num pacote só.',
    'No código, o número final costuma dizer o tipo: ABCD3 é ON, ABCD4 é PN e ABCD11 é Unit da mesma empresa. Uma Unit pode ser, por exemplo, 1 ON + 2 PN.', 'b3'],
  ['ticker', 'Ticker', ACO, 'O código curto que identifica uma ação ou um fundo na bolsa.',
    'Em vez do nome inteiro da empresa, a bolsa usa quatro letras e um número. As letras indicam a empresa e o número indica o tipo do papel. É esse código que você digita para comprar ou vender.',
    'ABCD3: ABCD é a empresa e 3 é ação ordinária. WXYZ11: o final 11 costuma ser de fundos imobiliários, ETFs ou Units.', 'b3'],
  ['corretora', 'Corretora', ACO, 'A empresa que leva as suas ordens de compra e venda até a bolsa.',
    'Pessoas não negociam direto na bolsa: é preciso uma corretora autorizada. Ela abre a conta, envia as ordens e manda informes para o imposto de renda. Confira se ela é autorizada pela CVM e pelo Banco Central.',
    'Corretora que cobra R$ 0 de corretagem por ordem: comprar R$ 500 em ações custa R$ 500 mais as pequenas taxas da B3, de centavos.', 'cvm'],
  ['home-broker', 'Home broker', ACO, 'O site ou aplicativo da corretora onde você compra e vende na bolsa.',
    'É a tela em que você digita o código, a quantidade e o preço, e envia a ordem. A ordem só é feita se alguém quiser vender (ou comprar) pelo preço que você pediu.',
    'Ordem: comprar 10 ações ABCD3 a R$ 25,00. Total: R$ 250, mais os custos da corretora e da B3.', 'b3'],
  ['custodia', 'Custódia', ACO, 'A guarda dos seus investimentos, registrados no seu CPF.',
    'Ações e títulos ficam registrados no seu nome na B3, a depositária central, e não num cofre da corretora. Se a corretora fechar, os ativos continuam seus e podem ser levados a outra. Você confere tudo na Área do Investidor da B3.',
    'Alguns lugares cobram taxa de custódia anual. Com uma taxa de 0,2% ao ano, R$ 10.000 custariam R$ 20 por ano.', 'b3'],
  ['proventos', 'Proventos', ACO, 'Nome geral do dinheiro que ações e fundos pagam a quem tem os papéis.',
    'Inclui dividendos, juros sobre capital próprio (JCP), rendimentos de fundos imobiliários e amortizações. Cada tipo tem uma regra de imposto diferente, por isso vale anotar separado.',
    'No mês: R$ 40 de dividendos, R$ 25 de JCP líquido e R$ 90 de rendimentos de FII. Total de proventos: R$ 155.', 'b3'],
  ['dividendos', 'Dividendos', ACO, 'A parte do lucro que a empresa divide com os sócios, em dinheiro.',
    'Quando a empresa lucra, ela pode guardar o dinheiro para crescer ou dividir com os acionistas. Para pessoas físicas, os dividendos são, em regra, isentos de IR. Desde 2026, quando uma mesma empresa paga mais de R$ 50 mil num mês à mesma pessoa, há desconto de 10% na fonte.',
    'Você tem 100 ações e a empresa paga R$ 0,50 por ação. Caem R$ 50 na sua conta (100 × 0,50).', 'b3'],
  ['jcp', 'Juros sobre capital próprio (JCP)', ACO, 'Outra forma de a empresa dividir o lucro com os sócios.',
    'Para a empresa, pagar JCP traz vantagem no imposto dela. Para você, o IR já vem descontado na fonte, então o valor que cai na conta é o líquido. O informe da corretora mostra o valor bruto, o imposto e o líquido.',
    'A empresa anuncia R$ 1,00 bruto de JCP por ação e você tem 100 ações: R$ 100 brutos. Cai na conta um valor menor, porque o imposto é retido antes.', 'b3'],
  ['amortizacao', 'Amortização', ACO, 'Quando um fundo devolve parte do dinheiro que os cotistas investiram.',
    'Não é lucro: é uma parte do próprio capital voltando para você, por exemplo quando o fundo vende um imóvel. Depois disso, o valor da cota costuma cair na mesma medida.',
    'Cota de R$ 100 e o fundo amortiza R$ 5 por cota. Você recebe R$ 5 e a cota passa a valer cerca de R$ 95.', 'b3'],
  ['data-com', 'Data-com', ACO, 'O último dia em que é preciso ter a ação ou a cota para receber o provento anunciado.',
    'A empresa avisa quanto vai pagar e qual é a data-com. Quem termina esse dia com o papel na carteira tem direito ao provento, mesmo que venda no dia seguinte. O dinheiro costuma cair dias ou semanas depois.',
    'A empresa anuncia R$ 1 por ação com data-com em 10/3. Quem terminou o dia 10/3 com 100 ações recebe R$ 100, mesmo vendendo em 11/3.', 'b3'],
  ['data-ex', 'Data-ex', ACO, 'O primeiro dia em que quem compra o papel já não tem direito ao provento anunciado.',
    'É o dia seguinte à data-com. Como o provento vai sair do caixa da empresa, o preço da ação costuma abrir mais baixo, perto do valor que será pago.',
    'A ação fechou a R$ 30 na data-com e vai pagar R$ 1. Na data-ex, tende a abrir perto de R$ 29.', 'b3'],
  ['fii', 'Fundo imobiliário (FII)', ACO, 'Um fundo que junta o dinheiro de muita gente para investir em imóveis ou em títulos ligados a imóveis.',
    'Você compra cotas na bolsa e recebe, em geral todo mês, uma parte dos aluguéis ou dos juros. Os rendimentos mensais são, em regra, isentos de IR para pessoas físicas quando o fundo tem cotas negociadas em bolsa e cumpre as regras da lei, como um número mínimo de cotistas. O lucro na venda das cotas paga 20% de IR, sem a isenção de R$ 20 mil das ações.',
    '100 cotas a R$ 10 custam R$ 1.000. Com rendimento de R$ 0,09 por cota no mês, você recebe R$ 9. Se vender as cotas com R$ 200 de lucro, paga R$ 40 de IR (20%).', 'b3'],
  ['fii-tijolo', 'FII de tijolo', ACO, 'Fundo imobiliário dono de imóveis de verdade, como galpões, shoppings e escritórios.',
    'O dinheiro vem dos aluguéis pagos pelos inquilinos. Se um inquilino sai e o imóvel fica vazio, o rendimento cai. Por isso importam a qualidade dos imóveis e dos contratos.',
    'Fundo com um galpão alugado por R$ 1 milhão por mês e 10 milhões de cotas: cerca de R$ 0,10 por cota de aluguel, antes das despesas.', 'b3'],
  ['fii-papel', 'FII de papel', ACO, 'Fundo imobiliário que empresta dinheiro ao setor de imóveis, comprando títulos como CRI.',
    'Em vez de ser dono dos imóveis, o fundo recebe juros. O rendimento costuma seguir o CDI ou a inflação. O risco é algum devedor não pagar.',
    'Fundo com R$ 100 milhões em CRIs que pagam IPCA + 7%. Com inflação de 4%, rende cerca de 11% no ano antes das despesas, e boa parte disso vai para os cotistas.', 'b3'],
  ['vacancia', 'Vacância', ACO, 'A parte dos imóveis de um fundo que está sem inquilino.',
    'Imóvel vazio não paga aluguel e ainda gera despesas, como condomínio e IPTU. Quanto maior a vacância, menos o fundo tem para distribuir.',
    'Fundo com 10 salas e 2 vazias: vacância de 20%. Se cada sala rende R$ 5.000, entram R$ 40.000 em vez de R$ 50.000.', 'b3'],
  ['numero-magico', 'Número mágico', ACO, 'Quantas cotas de um fundo são precisas para que o rendimento do mês compre uma cota nova.',
    'A partir desse ponto, a quantidade de cotas cresce sozinha todo mês, se você reinvestir. É uma conta de motivação: o número muda sempre que mudam o preço da cota e o rendimento.',
    'Cota a R$ 100 que paga R$ 0,80 por mês: 100 ÷ 0,80 = 125 cotas. Com 125 cotas, o rendimento do mês (R$ 100) compra uma cota nova.', 'b3'],
  ['etf', 'ETF', ACO, 'Um fundo negociado na bolsa que copia um índice, como o Ibovespa.',
    'Comprando uma cota, você leva um pedacinho de todas as empresas do índice de uma vez. É um jeito simples de diversificar. O lucro na venda paga 15% de IR e não tem a isenção de R$ 20 mil das ações.',
    'Cota de um ETF que copia o Ibovespa a R$ 100. Se o índice sobe 10%, a cota vai para cerca de R$ 110, menos a pequena taxa de administração.', 'b3'],
  ['bdr', 'BDR', ACO, 'Um recibo negociado na bolsa brasileira que representa ações de empresas de fora.',
    'Permite investir em empresas estrangeiras sem abrir conta no exterior. O preço acompanha a ação lá fora e também o dólar. O lucro na venda paga 15% de IR, sem a isenção de R$ 20 mil.',
    'Se a ação sobe 5% lá fora e o dólar sobe 2% no mesmo período, o BDR tende a subir cerca de 7% (1,05 × 1,02).', 'b3'],
  ['preco-medio', 'Preço médio', ACO, 'Quanto você pagou, em média, por cada ação ou cota que tem.',
    'Quem compra o mesmo papel várias vezes, a preços diferentes, precisa da média para saber se teve lucro ao vender e quanto declarar no IR. Os custos da compra entram no preço médio. Vender não muda o preço médio do que sobra.',
    'Comprou 10 ações a R$ 20 (R$ 200) e depois 10 a R$ 30 (R$ 300). Preço médio: R$ 500 ÷ 20 = R$ 25. Vendendo 5 a R$ 32, o lucro é (32 − 25) × 5 = R$ 35.', 'rf'],

  /* ---------- Impostos ---------- */
  ['iof', 'IOF', IMP, 'Imposto que, nos investimentos, só aparece quando você resgata antes de 30 dias.',
    'Ele morde uma parte do rendimento e vai diminuindo a cada dia: no primeiro dia leva 96% do rendimento, e do 30º dia em diante é zero. O IOF também é cobrado em empréstimos, compras no exterior e câmbio.',
    'Aplicou R$ 1.000 e resgatou no 15º dia com R$ 5 de rendimento. No 15º dia, o IOF leva 50% do rendimento: R$ 2,50. Esperando 30 dias, não pagaria IOF.', 'rf'],
  ['ir-regressivo', 'IR regressivo', IMP, 'Quanto mais tempo o dinheiro fica aplicado, menor o imposto sobre o rendimento.',
    'Vale para CDB, Tesouro Direto, debêntures comuns e fundos de renda fixa. A tabela é: até 180 dias, 22,5%; de 181 a 360 dias, 20%; de 361 a 720 dias, 17,5%; acima de 720 dias, 15%. O imposto é descontado sozinho no resgate.',
    'Lucro de R$ 1.000. Resgatando em 5 meses, o IR é R$ 225 (22,5%). Depois de 2 anos e um dia, é R$ 150 (15%).', 'rf'],
  ['come-cotas', 'Come-cotas', IMP, 'IR que muitos fundos de investimento cobram adiantado, em maio e novembro.',
    'No último dia útil de maio e de novembro, o fundo separa uma parte do rendimento para o imposto, diminuindo a sua quantidade de cotas. Nos fundos de longo prazo a alíquota é 15%; nos de curto prazo, 20%. Fundos de ações, ETFs e fundos imobiliários não têm come-cotas.',
    'Seu fundo de longo prazo rendeu R$ 400 entre maio e novembro. Em novembro, o come-cotas leva 15%: R$ 60 em cotas. No resgate, só se paga a diferença que faltar pela tabela regressiva.', 'rf'],
  ['isencao-20mil', 'Isenção de R$ 20 mil em ações', IMP, 'O lucro com ações é isento quando a soma das vendas no mês fica até R$ 20 mil.',
    'O que conta é o total vendido no mês, não o lucro. Vale só para ações compradas e vendidas no mercado à vista, em operações comuns. Não vale para day trade, fundos imobiliários, ETFs, BDRs nem opções.',
    'Em março você vendeu R$ 18.000 em ações com R$ 3.000 de lucro: isento. Se tivesse vendido R$ 21.000 com o mesmo lucro, pagaria 15% de R$ 3.000, ou R$ 450.', 'rf'],
  ['ganho-capital', 'Ganho de capital', IMP, 'O lucro quando você vende algo por mais do que pagou.',
    'Vale para ações, cotas de fundos, imóveis e outros bens. Sobre esse lucro pode haver imposto, com regras diferentes para cada tipo de bem. Prejuízo não paga imposto.',
    'Comprou cotas por R$ 5.000 e vendeu por R$ 6.000. O ganho de capital é R$ 1.000.', 'rf'],
  ['swing-trade', 'Swing trade (operação comum)', IMP, 'Comprar e vender ações em dias diferentes.',
    'É a operação normal da bolsa, seja depois de dois dias ou de dez anos. O lucro paga 15% de IR, a menos que as vendas de ações do mês fiquem até R$ 20 mil.',
    'Vendeu R$ 25.000 em ações com R$ 2.000 de lucro: IR de 15% = R$ 300, pagos por DARF no mês seguinte.', 'rf'],
  ['day-trade', 'Day trade', IMP, 'Comprar e vender o mesmo papel no mesmo dia.',
    'O lucro de day trade paga 20% de IR e não tem a isenção de R$ 20 mil. A corretora já retém 1% do lucro na fonte, que você desconta do DARF. Exige muita atenção e o risco é alto.',
    'Comprou 100 ações a R$ 10 e vendeu no mesmo dia a R$ 10,50: lucro de R$ 50. O IR é R$ 10 (20%), e R$ 0,50 já ficam retidos (1%).', 'rf'],
  ['dedo-duro', 'Dedo-duro (IRRF)', IMP, 'Um IR bem pequeno retido na venda de ações, para a Receita saber que você operou.',
    'Nas operações comuns, é 0,005% do valor vendido; no day trade, 1% do lucro. Não é o imposto inteiro: você desconta esse valor do DARF que tiver de pagar no mês.',
    'Vendeu R$ 30.000 em ações numa operação comum: retenção de R$ 1,50 (30.000 × 0,00005).', 'rf'],
  ['darf', 'DARF', IMP, 'A guia para pagar à Receita Federal o imposto que você mesmo calculou.',
    'Nas ações, ninguém desconta o IR por você: você calcula o lucro e paga com DARF. O DARF de bolsa (código 6015) vence no último dia útil do mês seguinte ao da venda. Valor abaixo de R$ 10 não se paga naquele mês: acumula para o próximo.',
    'Lucro tributável de R$ 2.000 em operações comuns em abril: 15% = R$ 300, menos o dedo-duro já retido. O DARF vence no último dia útil de maio.', 'rf'],
  ['compensacao-prejuizo', 'Compensação de prejuízo', IMP, 'Usar o prejuízo de um mês para pagar menos imposto sobre o lucro de outro.',
    'Prejuízo na bolsa não se perde: ele fica guardado, sem prazo, e abate lucros futuros. Prejuízo de day trade só abate lucro de day trade; o de operações comuns abate lucro de operações comuns; o de fundos imobiliários abate lucro de fundos imobiliários.',
    'Em maio, prejuízo de R$ 1.000 em operações comuns. Em junho, lucro de R$ 1.500, com vendas acima de R$ 20 mil. Você paga 15% só sobre R$ 500: R$ 75.', 'rf'],
  ['declaracao-ir', 'Declaração de IR', IMP, 'O relatório anual em que você conta à Receita o que ganhou, o que tem e o que deve.',
    'Todo ano, em geral entre março e maio, quem se encaixa nas regras daquele ano precisa declarar. Quem investe em bolsa costuma estar entre os obrigados. Os informes de rendimentos do banco e da corretora ajudam a preencher.',
    'Você junta o informe do banco, que mostra R$ 2.000 em conta e R$ 10.000 em CDB, o da corretora, com R$ 300 de proventos, e o seu controle de preço médio. Lança cada valor na ficha certa: saldos em Bens e direitos, proventos isentos em Rendimentos isentos.', 'rf'],
  ['bens-direitos', 'Bens e direitos', IMP, 'A parte da declaração de IR onde você lista tudo que tem.',
    'Entram imóveis, carro, saldo em conta, investimentos, ações e cotas. Ações e cotas entram pelo custo de compra (preço médio vezes quantidade), não pelo preço de hoje.',
    '100 ações com preço médio de R$ 25: você declara R$ 2.500, mesmo que hoje valham R$ 4.000.', 'rf'],
  ['rendimentos-isentos', 'Rendimentos isentos', IMP, 'A parte da declaração onde entram os ganhos que não pagam imposto.',
    'Dividendos dentro do limite, rendimentos de fundos imobiliários, poupança, LCI e LCA isentas e lucros com ações nos meses de vendas até R$ 20 mil vão nesta ficha. Não pagam imposto, mas precisam ser informados.',
    'No ano: R$ 600 de dividendos, R$ 1.200 de rendimentos de FII e R$ 300 de LCI. Tudo vai para a ficha de rendimentos isentos, cada um no seu tipo.', 'rf'],

  /* ---------- Indicadores ---------- */
  ['selic', 'Selic', IND, 'A taxa básica de juros do Brasil, decidida pelo Banco Central.',
    'O Copom, um comitê do Banco Central, se reúne oito vezes por ano e decide a Selic. Selic alta deixa os empréstimos caros e faz a renda fixa pagar mais, para segurar a inflação. Selic baixa faz o contrário.',
    'Com a Selic em 12% ao ano, R$ 10.000 no Tesouro Selic rendem cerca de R$ 1.200 brutos em um ano. Se a Selic cair para 9%, o mesmo valor renderia cerca de R$ 900.', 'selic'],
  ['cdi', 'CDI', IND, 'A taxa de juros dos empréstimos de um dia entre os bancos.',
    'É a régua da renda fixa. Quando um CDB paga "100% do CDI", ele rende igual a essa taxa. O CDI anda quase colado na Selic: se uma sobe, a outra sobe junto.',
    'CDI de 12% ao ano. Um CDB a 110% do CDI rende 13,2% ao ano (12 × 1,1). R$ 1.000 viram cerca de R$ 1.132 antes do IR.', 'b3'],
  ['ipca', 'IPCA', IND, 'O índice oficial da inflação no Brasil, medido pelo IBGE.',
    'Todo mês o IBGE pesquisa os preços de uma cesta de produtos e serviços que as famílias compram, como comida, aluguel, energia e transporte. O IPCA mostra quanto essa cesta ficou mais cara. É ele que o Banco Central tenta manter na meta.',
    'IPCA de 5% em 12 meses: uma compra de mercado de R$ 400 passaria a custar cerca de R$ 420 (400 × 1,05).', 'ibge'],
  ['inflacao', 'Inflação', IND, 'A subida geral dos preços, que faz o mesmo dinheiro comprar menos.',
    'Se tudo fica mais caro, a nota de R$ 100 compra menos coisas do que antes. Por isso guardar dinheiro parado em casa é perder um pouco todo ano. Investir pelo menos acima da inflação protege o poder de compra.',
    'Com inflação de 5% ao ano, R$ 1.000 parados compram, um ano depois, o que antes custava cerca de R$ 952 (1.000 ÷ 1,05).', 'ibge'],
  ['ibovespa', 'Ibovespa', IND, 'O principal índice da bolsa brasileira, uma média das ações mais negociadas.',
    'Funciona como um termômetro: quando a maioria das grandes ações sobe, o índice sobe. Ele é medido em pontos e serve para comparar o resultado de uma carteira de ações.',
    'O Ibovespa sobe de 120.000 para 126.000 pontos: alta de 5%. Uma carteira que subiu 3% no mesmo período ficou abaixo do índice.', 'b3'],
  ['ifix', 'IFIX', IND, 'O índice dos fundos imobiliários negociados na bolsa.',
    'É o termômetro dos FIIs: mostra, em média, como foram os preços das cotas somados aos rendimentos distribuídos. Serve para comparar uma carteira de fundos imobiliários.',
    'O IFIX subiu 8% no ano e a sua carteira de FIIs, com os rendimentos, subiu 10%: ficou acima do índice.', 'b3'],
  ['dy', 'Dividend yield (DY)', IND, 'Quanto uma ação ou cota pagou de proventos em 12 meses, comparado ao preço dela.',
    'Mostra o "aluguel" do papel em porcentagem. Cuidado: um DY muito alto pode ser só porque o preço caiu muito, ou por um pagamento que não vai se repetir. Olhe sempre vários anos.',
    'Ação a R$ 40 que pagou R$ 2,80 em 12 meses: DY de 7% (2,80 ÷ 40).', 'b3'],
  ['pl', 'P/L (preço sobre lucro)', IND, 'Quantos anos de lucro, no ritmo atual, pagariam o preço da ação.',
    'Divide o preço da ação pelo lucro que cada ação teve no ano. Um P/L baixo pode indicar ação barata ou uma empresa com problemas; um P/L alto pode indicar ação cara ou muita expectativa de crescimento. Compare empresas do mesmo setor.',
    'Ação a R$ 30 com lucro por ação de R$ 3 no ano: P/L = 10 (30 ÷ 3). Mantido o lucro, levaria 10 anos para ele somar o preço pago.', 'b3'],
  ['pvp', 'P/VP (preço sobre valor patrimonial)', IND, 'Compara o preço de mercado com o valor dos bens que a empresa ou o fundo tem.',
    'P/VP de 1 quer dizer que o mercado paga exatamente o valor do patrimônio. Abaixo de 1, paga menos; acima de 1, paga mais. É muito usado para fundos imobiliários.',
    'Cota de FII a R$ 95 com valor patrimonial de R$ 100 por cota: P/VP de 0,95, ou seja, negociada 5% abaixo do valor dos bens.', 'b3'],
  ['roe', 'ROE', IND, 'Quanto a empresa lucra para cada real que pertence aos sócios.',
    'É a sigla em inglês para retorno sobre o patrimônio líquido. Mostra se a empresa usa bem o dinheiro dos donos. Um ROE alto e constante por vários anos costuma ser um bom sinal.',
    'Empresa com patrimônio líquido de R$ 1 bilhão e lucro de R$ 150 milhões no ano: ROE de 15%.', 'b3'],
  ['lpa', 'LPA (lucro por ação)', IND, 'O lucro da empresa dividido pelo número de ações.',
    'Mostra quanto do lucro cabe a cada ação. É usado no cálculo do P/L. Acompanhar o LPA ao longo dos anos mostra se a empresa está lucrando mais por ação.',
    'Lucro de R$ 50 milhões e 25 milhões de ações: LPA de R$ 2 (50 ÷ 25).', 'b3'],
  ['valor-patrimonial', 'Valor patrimonial por ação (VPA)', IND, 'O patrimônio da empresa ou do fundo dividido pelo número de ações ou cotas.',
    'É quanto cada ação "vale no papel", pelo balanço: o que a empresa tem menos o que deve, dividido pelas ações. É a base do P/VP.',
    'Patrimônio líquido de R$ 500 milhões e 50 milhões de ações: VPA de R$ 10 por ação.', 'b3'],
  ['risco', 'Risco', IND, 'A chance de o resultado ser diferente do esperado, inclusive de perder dinheiro.',
    'Há risco de o preço cair (mercado), de quem deve não pagar (crédito) e de não conseguir vender quando precisa (liquidez). Quem paga mais costuma pagar mais porque o risco é maior.',
    'Um título de um banco grande paga 10% ao ano e outro, de uma empresa pequena, paga 16%. Os 6 pontos a mais pagam pelo risco maior de a empresa não devolver.', 'pi'],
  ['volatilidade', 'Volatilidade', IND, 'O quanto o preço de um investimento sobe e desce no caminho.',
    'Investimento muito volátil balança muito, para cima e para baixo, mesmo que termine no mesmo lugar. Quem pode precisar do dinheiro logo sofre mais com a volatilidade.',
    'Ação A: +2%, −1% e +1% em três dias. Ação B: +8%, −7% e +6%. As duas podem terminar perto, mas B balança muito mais: é mais volátil.', 'pi'],

  /* ---------- Planejamento de longo prazo ---------- */
  ['juros-simples', 'Juros simples', LP, 'Os juros são calculados sempre sobre o valor inicial.',
    'O rendimento de cada período é sempre igual, porque não se cobra juro sobre o juro já ganho. É mais comum em contas de multa por atraso do que em investimentos.',
    'R$ 1.000 a 10% ao ano, em juros simples, por 3 anos: R$ 100 por ano. No fim, R$ 1.300.', 'bc'],
  ['juros-compostos', 'Juros compostos', LP, 'Juros que rendem sobre os juros já ganhos: o famoso efeito bola de neve.',
    'A cada período, o juro entra na conta e passa a render também. No começo a diferença é pequena, mas com muitos anos ela fica enorme. Vale nos investimentos e, do outro lado, nas dívidas.',
    'R$ 1.000 a 10% ao ano: 1.100 no primeiro ano, 1.210 no segundo e 1.331 no terceiro. Em 30 anos, cerca de R$ 17.449, contra R$ 4.000 nos juros simples.', 'bc'],
  ['rentabilidade-nominal', 'Rentabilidade nominal', LP, 'Quanto o investimento rendeu, sem descontar a inflação.',
    'É o número que aparece no extrato. Ele não diz se você ficou mais rico de verdade, porque os preços também subiram no período.',
    'Investiu R$ 1.000 e hoje tem R$ 1.100: rentabilidade nominal de 10%.', 'bc'],
  ['rentabilidade-real', 'Rentabilidade real', LP, 'Quanto o investimento rendeu acima da inflação.',
    'É o ganho de poder de compra de verdade. Se o investimento rendeu menos que a inflação, você perdeu poder de compra, mesmo com o saldo maior.',
    'Rendeu 10% e a inflação foi de 4%: ganho real de cerca de 5,8% (1,10 ÷ 1,04 − 1). A conta de cabeça, 10 − 4 = 6%, é só uma aproximação.', 'bc'],
  ['valor-presente', 'Valor presente', LP, 'Quanto vale hoje um dinheiro que só vai chegar no futuro.',
    'Um real hoje vale mais que um real daqui a um ano, porque hoje ele pode render. Trazer valores futuros para hoje ajuda a comparar à vista com parcelado e a planejar metas.',
    'Receber R$ 1.100 daqui a um ano, com juros de 10% ao ano, vale R$ 1.000 hoje (1.100 ÷ 1,10).', 'bc'],
  ['patrimonio-liquido', 'Patrimônio líquido', LP, 'Tudo que você tem menos tudo que você deve.',
    'É a medida mais honesta da sua situação. Um carro novo financiado aumenta o que você tem, mas também o que você deve. Acompanhar o patrimônio líquido ao longo dos anos mostra se você está avançando.',
    'Casa R$ 300.000, carro R$ 50.000 e investimentos R$ 30.000 somam R$ 380.000. Financiamento de R$ 200.000 e cartão de R$ 5.000 somam R$ 205.000. Patrimônio líquido: R$ 175.000.', 'bc'],
  ['renda-passiva', 'Renda passiva', LP, 'Dinheiro que entra sem você trabalhar diretamente por ele.',
    'Aluguéis, juros e proventos são renda passiva. Ela se forma aos poucos, com aportes e reinvestimento. Não é garantida: pode subir, cair ou parar.',
    'R$ 100.000 em fundos imobiliários que pagam 0,8% ao mês geram cerca de R$ 800 por mês. Esse valor varia e não é garantido.', 'pi'],
  ['independencia-financeira', 'Independência financeira', LP, 'Quando o que seus investimentos rendem paga o seu custo de vida.',
    'A partir desse ponto, trabalhar vira escolha. A conta depende de quanto você gasta por mês e de quanto o patrimônio rende acima da inflação. Gastar menos ajuda duas vezes: você guarda mais e precisa de menos.',
    'Gasto de R$ 4.000 por mês, ou R$ 48.000 por ano. Pela regra dos 4%, seria preciso cerca de R$ 1,2 milhão (48.000 ÷ 0,04).', 'pi'],
  ['regra-4', 'Regra dos 4%', LP, 'Estimativa de quanto dá para retirar por ano de um patrimônio sem que ele acabe tão cedo.',
    'Vem de estudos dos anos 1990 com dados dos Estados Unidos: retirar 4% no primeiro ano e corrigir pela inflação fez o dinheiro durar 30 anos na maioria dos cenários. É uma referência, não uma garantia, e no Brasil juros, inflação e impostos são outros.',
    'Patrimônio de R$ 600.000: 4% são R$ 24.000 no primeiro ano, ou R$ 2.000 por mês. Para viver com R$ 5.000 por mês (R$ 60.000 por ano), a conta pede R$ 1,5 milhão.', 'pi'],
  ['diversificacao', 'Diversificação', LP, 'Espalhar o dinheiro em investimentos diferentes para um tropeço não derrubar tudo.',
    'É o velho conselho de não pôr todos os ovos na mesma cesta. Investimentos diferentes sobem e caem em momentos diferentes. Diversificar não garante lucro, mas diminui o estrago de um erro.',
    'R$ 10.000 numa só ação que cai 50%: sobram R$ 5.000. Divididos em 5 investimentos de R$ 2.000, se só um cai 50%, você perde R$ 1.000 e fica com R$ 9.000, se os outros ficarem parados.', 'pi'],
  ['concentracao', 'Concentração', LP, 'Quando uma parte grande da carteira depende de um só investimento ou emissor.',
    'Se esse único emissor tiver problema, uma parte grande do seu dinheiro sofre junto. Na renda fixa, também é bom olhar o limite do FGC por instituição.',
    'Carteira de R$ 50.000 com R$ 20.000 num só banco: 40% concentrados num emissor (20.000 ÷ 50.000).', 'pi'],
  ['perfil-investidor', 'Perfil do investidor (suitability)', LP, 'Um questionário que mostra quanto risco faz sentido para você.',
    'Bancos e corretoras são obrigados a aplicar (Resolução CVM 30). Ele olha seu objetivo, por quanto tempo pode deixar o dinheiro, sua experiência e como você reage a quedas. Os perfis mais comuns são conservador, moderado e arrojado.',
    'Quem precisa do dinheiro em 1 ano e ficaria nervoso com uma queda de 10% tende a sair conservador. Quem só vai usar daqui a 20 anos e já investe em ações pode sair arrojado.', 'cvm'],
  ['sac', 'SAC (Sistema de Amortização Constante)', DIV, 'Um jeito de pagar financiamento em que a dívida diminui o mesmo valor todo mês.',
    'Como os juros são calculados sobre um saldo cada vez menor, a parcela começa mais alta e vai caindo. No total, paga-se menos juros que na tabela Price.',
    'R$ 120.000 em 120 meses abatem R$ 1.000 por mês. Com juros de 1% ao mês, a primeira parcela é R$ 2.200 (1.000 + 1.200 de juros) e a última fica perto de R$ 1.010.', 'bc'],
  ['price', 'Tabela Price', DIV, 'Um jeito de pagar financiamento com parcelas sempre iguais.',
    'No começo, quase toda a parcela é juros e a dívida cai devagar. Por isso, no total, ela cobra mais juros que o SAC, em troca de uma parcela inicial menor.',
    'R$ 100.000 a 1% ao mês em 12 meses: 12 parcelas de R$ 8.884,88, com R$ 6.618,56 de juros no total.', 'bc'],
  ['amortizacao-financiamento', 'Amortização de dívida', DIV, 'A parte da parcela que realmente abate o que você deve.',
    'Cada parcela tem duas partes: juros, que são o preço do empréstimo, e amortização, que diminui a dívida. Pagar um valor extra vai todo para a amortização e reduz os juros dos meses seguintes.',
    'Parcela de R$ 3.000 com R$ 2.400 de juros: só R$ 600 abatem a dívida naquele mês.', 'bc'],
  ['tr', 'TR (Taxa Referencial)', DIV, 'Um índice que muitos financiamentos de imóvel usam para corrigir o saldo devedor.',
    'Ela é calculada pelo Banco Central. Ficou perto de zero por anos e volta a ser positiva quando os juros estão altos. Quando é positiva, o saldo da dívida sobe um pouco antes dos juros.',
    'Saldo de R$ 300.000 com TR de 0,1% no mês: o saldo sobe R$ 300 antes de calcular os juros.', 'bc'],
  ['itbi', 'ITBI', DIV, 'Imposto da prefeitura pago por quem compra um imóvel.',
    'Cada cidade define o percentual, em geral de 2% a 3% do valor do imóvel. Além dele, há escritura e registro em cartório, que também custam.',
    'Imóvel de R$ 400.000 com ITBI de 3%: R$ 12.000 só de imposto, fora o cartório.', 'rf'],
  ['consorcio', 'Consórcio', DIV, 'Um grupo de pessoas que paga parcelas para, uma por vez, receber o valor de um bem.',
    'Todo mês alguém é sorteado ou oferece um lance e recebe a carta de crédito. Não há juros, mas há taxa de administração e fundo de reserva, e você não sabe quando vai receber.',
    'Carta de R$ 80.000 com 18% de taxa e 2% de fundo de reserva custa R$ 96.000, em 80 parcelas de R$ 1.200.', 'bc'],
  ['custo-oportunidade', 'Custo de oportunidade', LP, 'O que você deixa de ganhar ao usar o dinheiro de um jeito em vez de outro.',
    'Dinheiro parado num bem também tem custo: ele poderia estar rendendo. Comparar escolhas fica mais justo quando se conta esse ganho perdido.',
    'R$ 80.000 num carro, em vez de aplicados a cerca de 11% ao ano, deixam de render perto de R$ 730 por mês.', 'pi'],
  ['linha-digitavel', 'Linha digitável do boleto', ORC, 'Os números impressos em cima do código de barras do boleto.',
    'Ela traz o banco, o valor, o vencimento e números de conferência que pegam erro de digitação. Serve para pagar quando o código de barras não lê.',
    'Num boleto do Itaú, a linha começa com 341 (o código do banco) e os dez últimos números, 0000013815, são R$ 138,15.', 'bc'],
  ['pix-dinamico', 'Pix dinâmico', ORC, 'Um Pix cujo QR Code aponta para um link do banco de quem recebe.',
    'O valor e os dados vêm desse link na hora de pagar e podem mudar, como numa cobrança com juros. Confira sempre o nome de quem recebe antes de confirmar.',
    'Uma loja gera um QR de R$ 100 que vale só para aquele pedido; depois do prazo, ele não funciona mais.', 'pix'],
  ['inss', 'INSS do empregado', IMP, 'A contribuição para a Previdência descontada do salário.',
    'Ela paga aposentadoria, auxílio-doença, salário-maternidade e pensão. O desconto é por faixas de salário, com um teto.',
    'Num salário de R$ 3.000 em 2026, o desconto é de cerca de R$ 249, perto de 8,3% do salário.', 'inss'],
  ['irrf-salario', 'Imposto de renda do salário', IMP, 'O imposto que a empresa desconta do salário todo mês e repassa à Receita.',
    'A declaração anual acerta a diferença: pode haver restituição ou imposto a pagar. Desde 2026, quem ganha até R$ 5.000 por mês fica isento, e há redução até R$ 7.350.',
    'Com salário de R$ 7.000 e 2 dependentes em 2026, o desconto mensal fica perto de R$ 650.', 'rf'],
  ['fgts', 'FGTS', IMP, 'Uma poupança que a empresa deposita para o trabalhador numa conta da Caixa.',
    'São 8% do salário por mês, pagos pela empresa, sem sair do seu salário. Pode ser sacado em casos como demissão sem justa causa, compra da casa própria ou aposentadoria.',
    'Com salário de R$ 3.000, a empresa deposita R$ 240 por mês: R$ 2.880 em um ano, mais a correção.', 'fgts'],
  ['aviso-previo', 'Aviso prévio', IMP, 'A comunicação antecipada de que o contrato de trabalho vai acabar.',
    'São 30 dias, mais 3 dias por ano completo de empresa, até 90 dias. Pode ser trabalhado ou indenizado, quando é pago sem trabalhar.',
    'Quem tem 4 anos de casa e é dispensado tem 42 dias de aviso (30 + 4 × 3).', 'trab'],
  ['13-salario', '13º salário', ORC, 'Um salário a mais por ano, pago em duas parcelas.',
    'A primeira sai até 30 de novembro, sem descontos; a segunda até 20 de dezembro, com INSS e imposto de renda. Quem não trabalhou o ano todo recebe proporcional aos meses.',
    'Quem trabalhou 6 meses com salário de R$ 2.400 recebe R$ 1.200 de 13º, antes dos descontos.', 'trab'],
  ['desconto-simplificado', 'Desconto simplificado mensal', IMP, 'Um valor fixo que pode substituir as deduções no imposto do salário.',
    'Em vez de somar dependentes, INSS e pensão, a fonte pode abater um valor fixo, se for melhor para você. Em 2026 ele é de R$ 607,20.',
    'Num salário de R$ 5.000, a base do imposto fica em R$ 4.392,80 com o desconto simplificado.', 'rf'],
  ['abono-pecuniario', 'Abono pecuniário (vender férias)', IMP, 'A venda de até 10 dias das férias para a empresa.',
    'Você trabalha nesses dias e recebe por eles, mais um terço. Esse valor não tem INSS nem imposto de renda.',
    'Com salário de R$ 3.000, vender 10 dias rende R$ 1.000 mais R$ 333,33 do terço.', 'trab'],
  ['seguro-desemprego', 'Seguro-desemprego', IMP, 'Um benefício pago por alguns meses a quem foi dispensado sem justa causa.',
    'São de 3 a 5 parcelas, conforme o tempo trabalhado. Na primeira vez que se pede, é preciso ter recebido salário em 12 dos últimos 18 meses.',
    'Quem perdeu o emprego e cumpre as regras pede pelo app ou site do governo em até 120 dias.', 'trab'],
  ['estorno', 'Estorno', ORC, 'O dinheiro de uma compra que volta para você.',
    'Quando uma compra é cancelada ou cobrada errado, a loja ou o banco devolve o valor. No cartão de crédito, ele aparece como crédito na fatura.',
    'Você comprou um tênis de R$ 200 e devolveu. O estorno de R$ 200 abate essa compra na fatura.', 'bc'],
  ['pregao', 'Pregão', ACO, 'O período do dia em que a bolsa negocia ações.',
    'Na B3, a negociação vai das 10h às 17h55, de segunda a sexta, menos feriados. Fora desse horário os preços não mudam e vale o último preço.',
    'Uma ação fecha a sexta a R$ 20,00. No sábado e no domingo ela continua valendo R$ 20,00 na tela, até a segunda às 10h.', 'b3'],
  ['despesa-anual', 'Despesa anual (sazonal)', RES, 'Uma conta que não vem todo mês, mas chega todo ano.',
    'IPVA, IPTU, matrícula e material escolar são certos. Guardar um pouco por mês numa caixinha evita aperto quando eles chegam.',
    'IPVA de R$ 1.800 em janeiro: guardando desde março, são R$ 180 por mês durante 10 meses.', 'bc'],
  ['caixinha', 'Caixinha para contas planejadas', RES, 'Dinheiro separado aos poucos para pagar uma conta que você já sabe que vem.',
    'Você guarda um valor por mês para cada conta grande. Quando ela chega, paga com o dinheiro da caixinha e o mês não aperta. É diferente da reserva de emergência, que é para o que ninguém espera.',
    'Material escolar de R$ 900 em fevereiro: R$ 75 por mês durante 12 meses na caixinha do material.', 'bc'],
  ['pague-se-primeiro', 'Pague-se primeiro', ORC, 'Guardar uma parte da renda assim que ela entra, antes de gastar.',
    'Em vez de guardar o que sobra no fim do mês, você separa primeiro a parte do futuro e gasta o resto sem culpa e sem planilha detalhada.',
    'Salário de R$ 4.000: no dia do pagamento, R$ 400 (10%) vão para a reserva; os R$ 3.600 restantes são para o mês.', 'bc'],
  ['custo-por-km', 'Custo por km', ORC, 'Quanto cada quilômetro rodado custa, somando os gastos do veículo.',
    'Divida o que gastou com o carro (só combustível, ou tudo junto) pelos km rodados. Serve para comparar com aplicativo ou transporte público.',
    'R$ 600 de combustível em 1.200 km dão R$ 0,50 por km; com seguro, IPVA e manutenção, R$ 1.400 em 1.200 km dão R$ 1,17 por km.', 'bc'],
  ['depreciacao', 'Depreciação', ORC, 'Quanto um bem perde de valor com o tempo.',
    'O carro vale menos a cada ano. Não sai do bolso agora, mas aparece quando você vende.',
    'Carro de R$ 40.000 que perde 10% ao ano: R$ 4.000 por ano, cerca de R$ 333 por mês.', 'bc'],
  ['transferencia-entre-contas', 'Transferência entre contas', ORC, 'Dinheiro que muda de lugar sem ser gasto nem ganho.',
    'Pagar a fatura com a conta, mandar para a poupança ou emprestar a alguém não muda quanto você tem no total; por isso fica fora dos gastos e das receitas.',
    'Você empresta R$ 200 a uma amiga em dezembro e ela devolve em janeiro: nenhum dos dois meses fica R$ 200 mais caro nem mais rico.', 'bc'],
  ['cambio', 'Câmbio e cotação', ORC, 'O preço de uma moeda estrangeira em reais.',
    'A cotação do noticiário é a comercial, entre bancos. Quem viaja paga a de turismo ou a do cartão, que é mais alta, e ainda paga IOF.',
    'Dólar comercial a R$ 5,40 e turismo a R$ 5,60: US$ 100 custam R$ 560, mais 3,5% de IOF (R$ 19,60), total R$ 579,60.', 'bc'],
];

/** Outros nomes aceitos por termo(), para os ids que outras telas possam usar. */
export const APELIDOS = {
  'sinking-fund': 'caixinha', caixinhas: 'caixinha', '13o': '13-salario', decimo: '13-salario',
  'lci-lca': 'lci', 'divisao-renda': 'divisao-proporcional',
  excel: 'csv', xlsx: 'csv', planilha: 'csv', qfx: 'ofx', money: 'ofx', quicken: 'ofx',
  'centro-de-custo': 'centro-custo', 'acao-on': 'on-pn-unit', 'acao-pn': 'on-pn-unit', unit: 'on-pn-unit', on: 'on-pn-unit', pn: 'on-pn-unit', 'tesouro-ipca-mais': 'tesouro-ipca', suitability: 'perfil-investidor', irrf: 'dedo-duro',
  'semanas-52': 'desafio-52', '52-semanas': 'desafio-52', semanas: 'desafio-52', reserva: 'reserva-emergencia', 'regra-dos-4': 'regra-4', 'dividend-yield': 'dy', 'p-l': 'pl', 'p-vp': 'pvp', 'juros-sobre-capital-proprio': 'jcp',
  basezero: 'base-zero', 'orcamento-base-zero': 'base-zero', potes: 'seis-potes', '50-30-20': 'r503020', rentabilidade: 'rentabilidade-nominal', 'ganho-real': 'rentabilidade-real', 'juro-composto': 'juros-compostos', 'juro-simples': 'juros-simples',
  vpa: 'valor-patrimonial', cri: 'cri-cra', cra: 'cri-cra', 'letra-credito-desenvolvimento': 'lcd', 'lei-15588': 'lci', debentures: 'debenture', 'fundo-imobiliario': 'fii', 'informe-rendimentos': 'declaracao-ir', irpf: 'declaracao-ir', 'imposto-de-renda': 'declaracao-ir', 'tabela-regressiva': 'ir-regressivo',
  'meta': 'meta-financeira', metas: 'meta-financeira', patrimonio: 'patrimonio-liquido', 'cartao-credito': 'fatura', parcelamento: 'parcelamento-sem-juros', 'melhor-dia-compra': 'melhor-dia', 'dia-de-fechamento': 'fatura', fechamento: 'fatura',
  rendimento: 'proventos', 'rendimentos-fii': 'fii', prejuizo: 'compensacao-prejuizo', 'ganho-de-capital': 'ganho-capital', 'renda-fixa-cdi': 'cdi', 'fii-de-papel': 'fii-papel', 'fii-de-tijolo': 'fii-tijolo', fiis: 'fii', 'acoes': 'acao',
  'nome-sujo': 'negativacao', negativado: 'negativacao', scr: 'registrato', 'lei-14181': 'superendividamento', repactuacao: 'superendividamento', 'desenrola-familias': 'desenrola',
};

export const VERBETES = D.map(([id, nome, cat, frase, simples, exemplo, f]) => ({ id, nome, cat, frase, simples, exemplo, link: FONTES[f][0], fonte: FONTES[f][1], invest: INVEST.has(cat) }));
const POR_ID = new Map(VERBETES.map(v => [v.id, v]));
/** Verbete pelo id ou apelido; undefined se não existir. */
export const verbete = id => POR_ID.get(id) || POR_ID.get(APELIDOS[id]);
export const existe = id => !!verbete(id);

/* ---------- Busca ---------- */
export const semAcento = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const porNome = (a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' });
/** Busca sem acento por nome e texto; quem tem o termo no nome vem primeiro. */
export function busca(q = '', cat = '') {
  const t = semAcento(q).trim(), lista = VERBETES.filter(v => !cat || v.cat === cat);
  if (!t) return [...lista].sort(porNome);
  const palavras = t.split(/\s+/), noNome = [], noTexto = [];
  for (const v of lista) {
    const n = semAcento(v.nome + ' ' + v.id.replace(/-/g, ' ')), tx = n + ' ' + semAcento([v.frase, v.simples, v.exemplo, v.cat].join(' '));
    if (palavras.every(p => n.includes(p))) noNome.push(v); else if (palavras.every(p => tx.includes(p))) noTexto.push(v);
  }
  return [...noNome.sort(porNome), ...noTexto.sort(porNome)];
}
/** Letra do índice A–Z ('#' para quem começa com número). */
export const letra = v => { const c = semAcento(v.nome)[0].toUpperCase(); return /[A-Z]/.test(c) ? c : '#'; };

/* ---------- Trilha do básico ---------- */
export const TRILHA = [
  { id: 'orcamento', nome: 'Orçamento', resumo: 'Saber quanto entra, para onde vai e quanto sobra.', termos: ['orcamento', 'centro-custo', 'gasto-fixo', 'gasto-variavel', 'r503020', 'taxa-poupanca'], quiz: [
    ['Sua renda é R$ 4.000 e você guardou R$ 600. Qual é a sua taxa de poupança?', ['6%', '15%', '60%'], 1, '600 ÷ 4.000 = 0,15, ou seja, 15% da renda.'],
    ['Pela regra 50/30/20, com renda de R$ 3.000, quanto vai para o futuro?', ['R$ 300', 'R$ 600', 'R$ 900'], 1, 'O futuro fica com 20% da renda: 20% de R$ 3.000 = R$ 600.'],
    ['Qual destes é um gasto fixo?', ['Aluguel', 'Restaurante no fim de semana', 'Presente de aniversário'], 0, 'O aluguel chega todo mês com valor quase igual. Os outros mudam de um mês para o outro.']] },
  { id: 'dividas', nome: 'Dívidas', resumo: 'Entender o que custa caro e como sair das dívidas.', termos: ['fatura', 'rotativo', 'cet', 'melhor-dia', 'bola-de-neve', 'avalanche'], quiz: [
    ['A fatura é de R$ 1.000 e você só pode pagar R$ 400. O que acontece com os R$ 600?', ['Somem da conta', 'Vão para o rotativo, com juros altos', 'Ficam sem juros até o mês seguinte'], 1, 'O que não é pago vira crédito rotativo, um dos mais caros do país.'],
    ['Dois empréstimos têm o mesmo juro anunciado. Qual número mostra qual é o mais barato?', ['O valor da parcela', 'O CET', 'O prazo'], 1, 'O CET soma juros, tarifas, seguros e impostos. É ele que se compara.'],
    ['No método avalanche, qual dívida você ataca primeiro?', ['A de menor saldo', 'A de juros mais altos', 'A mais antiga'], 1, 'A avalanche começa pela dívida mais cara. Começar pela menor é a bola de neve.']] },
  { id: 'reserva', nome: 'Reserva', resumo: 'Montar o colchão para os imprevistos e criar metas.', termos: ['reserva-emergencia', 'liquidez', 'meta-financeira', 'aporte', 'desafio-52'], quiz: [
    ['Você gasta R$ 2.500 por mês e quer uma reserva de 6 meses. Qual é a meta?', ['R$ 2.500', 'R$ 15.000', 'R$ 25.000'], 1, 'São 6 meses de gastos: 6 × R$ 2.500 = R$ 15.000.'],
    ['O que é mais importante na reserva de emergência?', ['Render o máximo possível', 'Poder sacar rápido sem perder valor', 'Ficar presa por anos'], 1, 'A reserva precisa estar disponível quando o imprevisto chegar. Por isso a liquidez vem antes do rendimento.'],
    ['No desafio das 52 semanas com base de R$ 1, quanto você junta no ano?', ['R$ 52', 'R$ 520', 'R$ 1.378'], 2, 'É a soma de 1 + 2 + … + 52, que dá R$ 1.378.']] },
  { id: 'rendafixa', nome: 'Renda fixa', resumo: 'Os juros da economia e os investimentos mais conhecidos.', termos: ['selic', 'cdi', 'cdb', 'tesouro-selic', 'lci', 'fgc'], quiz: [
    ['Um CDB paga 100% do CDI e o CDI está em 12% ao ano. Quanto rendem R$ 1.000 em um ano, antes do IR?', ['R$ 12', 'R$ 120', 'R$ 1.200'], 1, '12% de R$ 1.000 são R$ 120.'],
    ['Quanto o FGC garante por CPF em cada instituição financeira?', ['R$ 25 mil', 'R$ 250 mil', 'Não há limite'], 1, 'O limite é de R$ 250 mil por CPF em cada instituição ou grupo financeiro.'],
    ['Quem decide a taxa Selic?', ['A B3', 'O Copom, do Banco Central', 'Cada banco'], 1, 'O Copom, comitê do Banco Central, decide a Selic nas reuniões ao longo do ano.']] },
  { id: 'acoes', nome: 'Ações e FIIs', resumo: 'Ser sócio de empresas e de imóveis pela bolsa.', termos: ['acao', 'ticker', 'dividendos', 'dy', 'fii', 'diversificacao'], quiz: [
    ['Uma ação custa R$ 50 e pagou R$ 3 de proventos em 12 meses. Qual é o dividend yield?', ['3%', '6%', '15%'], 1, '3 ÷ 50 = 0,06, ou seja, 6%.'],
    ['Você tem 100 cotas de um FII que paga R$ 0,10 por cota no mês. Quanto recebe?', ['R$ 1', 'R$ 10', 'R$ 100'], 1, '100 cotas × R$ 0,10 = R$ 10.'],
    ['Por que diversificar?', ['Para garantir lucro', 'Para que um único tropeço não derrube tudo', 'Para não pagar imposto'], 1, 'Diversificar não garante lucro, mas diminui o estrago quando um investimento vai mal.']] },
  { id: 'impostos', nome: 'Impostos', resumo: 'Quando o investimento paga imposto e como acertar as contas.', termos: ['ir-regressivo', 'iof', 'isencao-20mil', 'preco-medio', 'darf', 'declaracao-ir'], quiz: [
    ['Um CDB ficou aplicado 2 anos e meio. Qual é a alíquota do IR?', ['22,5%', '17,5%', '15%'], 2, 'Acima de 720 dias, a tabela regressiva cobra 15%.'],
    ['Num mês, você vendeu R$ 15.000 em ações com R$ 2.000 de lucro, sem day trade. Paga IR?', ['Não: vendas de ações até R$ 20 mil no mês são isentas', 'Sim, 15% do lucro', 'Sim, 20% do lucro'], 0, 'O que conta é o total vendido no mês. R$ 15.000 está dentro do limite de R$ 20 mil.'],
    ['Você comprou 10 ações a R$ 10 e depois 10 a R$ 20. Qual é o preço médio?', ['R$ 10', 'R$ 15', 'R$ 30'], 1, 'Pagou R$ 100 + R$ 200 = R$ 300 por 20 ações: R$ 300 ÷ 20 = R$ 15.']] },
].map(m => ({ ...m, quiz: m.quiz.map(([p, o, certa, porque]) => ({ p, o, certa, porque })) }));

/** Progresso da trilha (só neste aparelho): { modulo: { lido: n, quiz: bool } }. Aceita qualquer coisa e devolve limpo. */
export function normalizaTrilha(o) {
  const src = o && typeof o === 'object' ? o : {}, out = {};
  for (const m of TRILHA) { const x = src[m.id]; if (!x || typeof x !== 'object') continue; const lido = Math.max(0, Math.min(m.termos.length, Math.floor(+x.lido) || 0)); out[m.id] = { lido, quiz: x.quiz === true }; }
  return out;
}
export const moduloFeito = (prog, id) => !!prog[id]?.quiz;
const CHAVE = 'gaveta-trilha';
const lerTrilha = () => { try { return normalizaTrilha(JSON.parse(localStorage.getItem(CHAVE) || '{}')); } catch { return {}; } };
const gravaTrilha = p => { try { localStorage.setItem(CHAVE, JSON.stringify(p)); } catch {} };

/* ---------- Guias passo a passo ---------- */
// [tela, nome, o que é, para que serve, passos, termos, params]
export const GUIAS = [
  ['importar', 'Importar extrato e fatura', 'A porta de entrada dos seus dados: lê o arquivo que o banco deixa baixar.', 'Para não digitar compra por compra. Os gastos se separam sozinhos por centro de custo.', ['No app ou site do banco, baixe o extrato da conta em OFX, Excel ou CSV. Três meses já dão um bom retrato.', 'Faça o mesmo com a fatura do cartão de crédito.', 'Na Gaveta, abra Importar arquivos e escolha os arquivos.', 'Confira a prévia. Se o app pedir, diga qual coluna é a data, a descrição e o valor.', 'Confirme. Importar o mesmo arquivo de novo não duplica nada.'], ['extrato', 'fatura']],
  ['bancos', 'Como exportar do seu banco', 'O passo a passo para baixar o extrato e a fatura no app ou no site de cada banco, e os relatórios da B3.', 'Para trazer tudo de uma vez pelo arquivo do banco, sem digitar compra por compra.', ['Abra Ferramentas e escolha Como exportar do seu banco, ou busque o banco pelo nome ou apelido, como roxinho, bb ou cef.', 'Veja em quais formatos o banco exporta. A Gaveta prefere OFX; se não houver, CSV ou Excel; por último PDF.', 'Siga os passos no app do celular ou no site e salve o arquivo do extrato e o da fatura do cartão.', 'Toque em Importar agora e escolha os arquivos. Se o seu banco não estiver na lista, veja as dicas de Não achei meu banco.'], ['ofx', 'csv', 'extrato', 'fatura']],
  ['lancamentos', 'Lançamentos e centros de custo', 'A lista de tudo que entrou e saiu, separado em gavetas por tipo de gasto.', 'Para ver para onde vai o dinheiro e corrigir o que o app separou errado.', ['Abra Lançamentos e escolha o mês.', 'Os lançamentos em amarelo precisam de revisão: toque e escolha o centro de custo certo.', 'O app aprende com cada correção e acerta sozinho da próxima vez.', 'Em Centros de custo, crie, renomeie ou junte gavetas do jeito que fizer sentido para você.'], ['centro-custo', 'gasto-fixo', 'gasto-variavel']],
  ['plano', 'Planejamento do mês', 'Um plano para o mês, num dos cinco métodos: kakebo, 50/30/20, base zero, envelopes ou seis potes.', 'Para ter uma meta e saber, durante o mês, quanto ainda cabe gastar.', ['Abra Planejamento do mês e leia os cartões dos métodos. Se tiver dúvida, diga o que mais te incomoda e o app indica um.', 'Toque em Como funciona para ver um exemplo com os seus números.', 'Toque em Usar este.', 'Informe a renda do mês e, se pedir, a meta de poupança ou os limites.', 'Volte ao longo do mês para acompanhar. Trocar de método não apaga nada.'], ['orcamento', 'kakebo', 'r503020', 'base-zero', 'envelopes', 'seis-potes']],
  ['contas', 'Contas a vencer', 'A lista das contas do mês, como aluguel, luz e internet, com o dia do vencimento.', 'Para não esquecer nenhum boleto e não pagar multa.', ['Abra Contas a vencer e toque em Nova conta, ou em Ler boleto ou Pix para preencher pela câmera.', 'Informe o nome, o dia do vencimento (todo mês ou uma vez só) e, se souber, o valor.', 'A Visão geral avisa quando uma conta vence hoje, em até 3 dias ou atrasou. Lembrete na agenda cria o aviso no Google Agenda do celular.', 'Quando pagar, toque em Marcar como paga.'], ['gasto-fixo', 'pix-copia-cola', 'linha-digitavel']],
  ['carteira', 'Carteira de investimentos', 'O retrato de tudo que você tem investido, por tipo, emissor e liquidez.', 'Para ver se o dinheiro está espalhado, quanto está disponível rápido e se algum banco passou do limite do FGC.', ['Na Área do Investidor da B3, baixe o relatório de Posição.', 'Abra Carteira e importe o arquivo, ou cadastre cada investimento à mão.', 'Marque como liquidez imediata o que você pode resgatar a qualquer dia.', 'Confira a composição, a concentração e os avisos de FGC.'], ['liquidez', 'concentracao', 'fgc', 'custodia']],
  ['perfil', 'Perfil do investidor', 'Um questionário de 9 perguntas sobre seus objetivos, prazo e reação a perdas.', 'Para saber quanto risco faz sentido para você e comparar com a carteira.', ['Abra Perfil do investidor.', 'Responda pensando no conjunto dos seus investimentos, não num só.', 'Toque em Calcular perfil e leia como o app chegou ao resultado.', 'Refaça uma vez por ano ou quando sua vida financeira mudar.'], ['perfil-investidor', 'risco', 'volatilidade']],
  ['relatorio', 'Relatório', 'Um resumo que junta gastos, reserva, carteira e perfil numa página.', 'Para ter uma visão geral e guardar em PDF ou levar a um profissional.', ['Antes, importe o extrato, a carteira e responda o perfil. O relatório avisa o que falta.', 'Abra Relatório e leia os pontos principais no alto.', 'Compare a sua carteira com as faixas publicadas para o seu perfil.', 'Toque em Imprimir ou salvar PDF para guardar.'], ['reserva-emergencia', 'risco', 'renda-fixa']],
  ['ferramentas', 'Sair das dívidas', 'O simulador que compara bola de neve e avalanche, avalia propostas de acordo e mostra quando o nome sai do cadastro.', 'Para descobrir qual ordem termina antes, se um acordo vale a pena e o que fazer quando nada cabe no mês.', ['Abra Ferramentas e escolha Sair das dívidas. Para conferir as dívidas no seu CPF, use Copiar do Registrato.', 'Inclua cada dívida com o saldo, os juros ao mês e a parcela mínima, e informe a renda e os gastos essenciais em Seu mês.', 'Recebeu uma proposta? Toque em Avaliar proposta para ver os juros embutidos e se cabe no mês; Simular mostra o efeito na quitação.', 'Depois de pagar, toque em Quitei: o app mostra até quando o credor deve tirar seu nome do cadastro.', 'Se as parcelas comem o mínimo existencial, o app monta o rascunho do pedido de repactuação.'], ['bola-de-neve', 'avalanche', 'cet', 'negativacao', 'superendividamento'], { ferramenta: 'dividas' }],
  ['ferramentas', 'Desafio das 52 semanas', 'Um desafio de guardar um valor que cresce um pouco a cada semana.', 'Para criar o hábito de guardar e chegar ao fim do ano com uma reserva.', ['Abra Ferramentas e escolha Desafio das 52 semanas.', 'Toque em Começar e escolha a data, o valor base e a ordem.', 'Toda semana, guarde o valor e toque na semana para marcar.', 'Acompanhe quanto já juntou e se alguma semana ficou para trás.'], ['desafio-52', 'aporte'], { ferramenta: 'semanas' }],
  ['metas', 'Reserva e metas', 'Três partes numa tela: a reserva de emergência, os cofrinhos com prazo e as metas de longo prazo em ações e FIIs.', 'Para saber o tamanho da reserva pelos seus gastos essenciais, quanto guardar por mês e por dia para cada objetivo e quanto ainda falta.', ['Abra Reserva e metas e comece pela reserva: marque quais centros de custo são essenciais (ou digite o gasto essencial por mês) e escolha quantos meses quer cobrir.', 'Registre o que já tem guardado e cada depósito. Se a reserva estiver em investimentos com liquidez imediata da Carteira, o app pode usar esse valor.', 'Crie cofrinhos para objetivos com data, como uma viagem: o app mostra quanto guardar por mês e por dia.', 'Se quiser, crie metas de longo prazo de valor investido ou de proventos por mês, separadas da reserva.', 'Acompanhe a sequência de semanas guardando e o lembrete na Visão geral quando uma meta ficar parada.'], ['reserva-emergencia', 'liquidez', 'meta-financeira', 'aporte', 'caixinha']],
  ['cartoes', 'Cartões e parcelas', 'Cinco partes: as parcelas futuras, os seus cartões e três calculadoras (à vista ou parcelado, custo real do empréstimo e portabilidade).', 'Para saber quanto das próximas faturas já está preso em parcelas, qual é o melhor dia de compra de cada cartão e se um crédito vale a pena.', ['Em Seus cartões, inclua cada cartão com o dia do fechamento e o do vencimento. O número do cartão não é necessário.', 'Importe as faturas: o app acha as parcelas em descrições como "PARC 03/10" e projeta as que faltam. O que a fatura não mostrar, inclua à mão.', 'Na aba Parcelas, veja quanto cada uma das próximas 12 faturas já tem de parcelas e compare com a sua renda típica.', 'Use À vista ou parcelado, Custo real (CET) e Portabilidade antes de fechar uma compra ou um empréstimo.'], ['fatura', 'melhor-dia', 'parcelamento-sem-juros', 'cet', 'portabilidade']],
  ['proventos', 'Proventos', 'O registro dos dividendos, JCP, rendimentos de FII e amortizações que você recebe, com a renda passiva por mês.', 'Para acompanhar a renda que entra sem trabalhar, saber quanto das contas ela já paga e ter os valores do ano na hora do IR.', ['Abra Proventos e toque em Importar da B3: na Área do Investidor, baixe o extrato de movimentação em Excel e escolha o arquivo. Importar o mesmo período de novo não duplica.', 'Ou lance cada pagamento à mão, com a data, o código, o tipo e o valor líquido recebido.', 'Veja a renda por mês, o total por ativo e de onde vem a renda, para notar quando um só ativo pesa muito.', 'Confira quando deve vir o próximo pagamento, quanto das contas a renda paga e a conferência do ano para a declaração.'], ['proventos', 'dividendos', 'jcp', 'data-com', 'renda-passiva']],
  ['impostos', 'IR das ações', 'O cálculo do imposto das vendas de ações, ETFs, BDRs e fundos imobiliários, mês a mês, com o DARF e o texto para a declaração.', 'Para saber se um mês ficou isento, quanto pagar e até quando, guardar os prejuízos para abater depois e preencher a declaração.', ['Na Área do Investidor da B3, baixe a planilha de Negociação em Excel e importe em IR das ações, ou lance as compras e vendas à mão. Desdobramentos e bonificações também entram.', 'Se quiser, informe os custos de cada nota de corretagem e o prejuízo de anos anteriores.', 'Veja, mês a mês, o total vendido, o lucro e se as vendas de ações ficaram até R$ 20 mil, que deixam o lucro isento.', 'Se houver imposto, emita o DARF no ReVar ou no Sicalc (código 6015), pague até o último dia útil do mês seguinte e marque o mês como pago.', 'No fim do ano, copie o texto de bens e direitos e da renda variável para a declaração e confira com os informes.'], ['preco-medio', 'isencao-20mil', 'darf', 'dedo-duro', 'compensacao-prejuizo']],
  ['rendafixa', 'Renda fixa e CDI', 'As taxas do Banco Central e quatro ferramentas: comparar aplicações, o sobe e desce do preço de um título, "Ganhei do CDI?" e os vencimentos.', 'Para saber quanto uma aplicação rende de verdade, já sem imposto e taxas, e entender por que o preço de um título muda antes do vencimento.', ['Abra Renda fixa e CDI e confira as taxas de referência: Selic, CDI, IPCA e poupança, buscadas no Banco Central.', 'Na aba Comparar, use o mesmo valor e prazo para CDB, LCI, LCA, Tesouro e poupança e troque as taxas pelas que o seu banco oferece.', 'Em Sobe e desce do preço, veja quanto um título prefixado ganha ou perde se os juros mudarem e você vender antes.', 'Em Ganhei do CDI?, compare o que você aplicou com o CDI do mesmo período. Em Vencimentos, veja o que vence nos próximos 24 meses.'], ['cdi', 'cdb', 'lci', 'ir-regressivo', 'marcacao-mercado']],
  ['patrimonio', 'Patrimônio', 'O retrato de tudo que você tem menos o que deve, com a taxa de poupança e uma foto por mês.', 'Para acompanhar, mês a mês, se o patrimônio líquido está crescendo e quanto da renda você guarda.', ['Abra Patrimônio. Os investimentos vêm da Carteira.', 'Em Dinheiro em conta, confira o saldo de cada conta com a data. Os lançamentos importados depois dessa data entram sozinhos.', 'Inclua os bens, como imóvel e carro, pelo valor de venda de hoje. As dívidas vêm do simulador de dívidas.', 'Veja a evolução e a taxa de poupança. Para ver o passado, lance meses antigos; Copiar para planilha leva tudo para o Excel.'], ['patrimonio-liquido', 'taxa-poupanca', 'concentracao']],
  ['independencia', 'Independência financeira', 'Uma calculadora de quanto juntar para que os rendimentos paguem o custo de vida, com cenários sorteados.', 'Para ver a meta, quando você chega lá no ritmo de hoje, quanto custa esperar para começar e o efeito de guardar um pouco mais.', ['Abra Ferramentas e escolha Independência financeira.', 'Informe o gasto mensal que quer ter, quanto já tem investido e quanto aporta por mês. Se for o caso, informe o benefício do INSS esperado.', 'Ajuste as premissas, como o rendimento acima da inflação e a taxa de retirada.', 'Veja a meta, a projeção em reais de hoje, os cenários sorteados e quanto custa esperar.'], ['independencia-financeira', 'regra-4', 'rentabilidade-real', 'juros-compostos']],
  ['carro', 'Diário do carro', 'Abastecimentos, consumo, manutenções e quanto custa ter o carro.', 'Para saber quanto o carro custa de verdade e não esquecer revisão nem documentos.', ['Abra Ferramentas e escolha Diário do carro. Cadastre o veículo com o km atual.', 'A cada abastecimento, anote o km e a quantidade, e marque quando encher o tanque. Gastos de posto que já estão nos lançamentos podem ser só ligados.', 'Na aba Manutenção, anote óleo, pneus e revisão com o intervalo: a Visão geral avisa quando estiver perto.', 'Na aba Custos, veja o total por mês e por km.'], ['custo-por-km', 'depreciacao']],
  ['viagem', 'Viagens', 'O orçamento de uma viagem, quanto guardar até ela e os gastos durante.', 'Para viajar sem voltar com a fatura apertada.', ['Abra Ferramentas e escolha Viagens. Crie a viagem com datas, pessoas e moeda.', 'Preencha o orçamento por categoria; o app mostra quanto guardar por mês até a ida.', 'Durante e depois, marque os lançamentos da viagem ou lance gastos lá mesmo, já convertidos com IOF.', 'No fim, veja o resumo e, se foi em grupo, use Dividir com quem foi.'], ['cambio', 'iof']],
  ['emprestimos', 'Quem me deve', 'Dinheiro emprestado a amigos e família, e o que você pegou emprestado.', 'Para ninguém esquecer e ninguém se constranger.', ['Abra Ferramentas e escolha Quem me deve. Registre o empréstimo, ou toque em Isso foi um empréstimo no Pix que já está nos lançamentos.', 'Se combinaram prazo ou parcelas, informe: a Visão geral avisa três dias antes.', 'Quando a pessoa devolver, mesmo que uma parte, toque em devolveu. O saldo dela diminui.', 'Para lembrar alguém, toque em Lembrar: a mensagem sai pronta e educada, com o Pix copia e cola se quiser.'], ['pix-copia-cola', 'transferencia-entre-contas']],
  ['dividir', 'Dividir despesas', 'A divisão das contas da casa, do casal ou da república, com quem pagou o quê, quem deve a quem e o Pix do acerto.', 'Para dividir de forma justa, sem planilha e sem briga.', ['Abra Ferramentas e escolha Dividir despesas. Inclua as pessoas e, se quiser dividir pela renda, a renda de cada uma.', 'Escolha a regra: meio a meio, proporcional à renda ou uma divisão combinada. Escolha também quais centros de custo entram.', 'Os gastos do mês entram sozinhos: diga quem pagou cada um, ou de quem é cada cartão, e inclua as despesas avulsas.', 'Em Quem deve a quem, veja o acerto e use o Pix copia e cola ou o QR Code de quem tem a receber. Registre o acerto para fechar o período.'], ['divisao-proporcional', 'pix-copia-cola']],
  ['recorrentes', 'Lançamentos automáticos', 'Regras para o que se repete, como salário, aluguel e academia, e para compras parceladas.', 'Para não digitar todo mês: na data, o lançamento fica pronto para confirmar com um toque, ou entra sozinho.', ['Abra Lançamentos automáticos e toque num exemplo ou crie uma regra: o que é, o valor, se entra ou sai e quando se repete (todo mês, toda semana ou todo ano).', 'Use o nome que aparece no extrato: assim a Gaveta reconhece quando o valor já veio importado e não lança duas vezes.', 'Para uma compra parcelada, informe a compra uma vez: cada parcela entra no seu mês, com "3/10" na descrição.', 'Na data, confira em Prontos para lançar e toque em Lançar ou Pular. Se errar, Desfazer tira o lote.'], ['gasto-fixo', 'parcelamento-sem-juros']],
  ['colar', 'Colar do banco', 'Uma caixa onde você cola o SMS, a notificação, o comprovante de Pix ou linhas do extrato, e o app monta os lançamentos.', 'Para lançar uma compra em segundos, sem digitar valor nem data.', ['No app de Mensagens ou do banco, copie o texto da compra ou do Pix. Dá para copiar várias mensagens de uma vez.', 'Abra Colar do banco (no botão + ou em Ferramentas) e cole o texto.', 'Confira cada lançamento: data, valor, tipo e centro de custo. O que já foi gravado vem desmarcado.', 'Toque em Incluir. Com a Gaveta instalada no Android, também dá para usar Compartilhar no app do banco e escolher Gaveta.'], ['extrato', 'centro-custo']],
  ['anuais', 'Despesas do ano', 'Um calendário das contas que vêm uma vez por ano, como IPVA, IPTU, matrícula e seguro, com quanto guardar por mês para cada uma.', 'Para que janeiro e os outros meses pesados não apertem: você guarda um pouco por mês e paga sem susto.', ['Abra Despesas do ano e toque num modelo, ou em Nova despesa. Confira o valor e o mês; com parcelas, o valor se divide pelos meses.', 'Veja as despesas que o app achou no extrato do último ano e inclua as que fizerem sentido.', 'Acompanhe o calendário dos próximos 12 meses e quanto guardar por mês. Use Guardar para registrar o que separou, inclusive do 13º.', 'Perto do vencimento, crie a conta a vencer e, depois de pagar, marque a despesa como paga.'], ['despesa-anual', 'caixinha', '13-salario']],
  ['boleto', 'Ler boleto ou Pix', 'Um leitor do código de barras do boleto e do QR Code do Pix, pela câmera, por foto ou digitando os números.', 'Para anotar a conta com banco, valor e vencimento certos e não esquecer de pagar. O app não paga nada.', ['Abra Ler boleto ou Pix (em Contas a vencer ou no botão +) e toque para ligar a câmera. O navegador pede permissão: toque em Permitir.', 'Aponte para o código de barras deitado ou para o QR Code. Sem câmera, use uma foto ou digite a linha digitável.', 'Confira o que o código diz: banco ou empresa, valor e vencimento. Contas de consumo quase nunca trazem a data: preencha.', 'Toque para criar a conta a vencer. Para pagar, use o app do seu banco.'], ['linha-digitavel', 'pix-copia-cola', 'pix-dinamico']],
  ['imovel', 'Imóvel, carro e grandes compras', 'Cinco calculadoras: SAC ou Price, alugar ou comprar, consórcio, carro ou aplicativo e horas de trabalho.', 'Para comparar caminhos de uma compra grande com os seus números antes de assinar.', ['Abra Imóvel, carro e grandes compras e escolha a aba.', 'Em SAC ou Price, coloque os números da proposta do banco e veja quanto economiza com um pagamento extra.', 'Em Alugar ou comprar e em Consórcio, ajuste as premissas e veja como o resultado muda.', 'Em Carro ou aplicativo e Horas de trabalho, veja o custo por mês e quanto do seu tempo uma compra pede.'], ['sac', 'price', 'consorcio', 'custo-oportunidade']],
  ['clt', 'Salário, férias, 13º e rescisão', 'Calculadoras para quem tem carteira assinada: salário líquido, férias, 13º salário e rescisão.', 'Para saber quanto cai na conta e conferir o holerite, explicado linha por linha.', ['Abra Salário, férias, 13º e rescisão e digite o salário bruto da carteira.', 'Em Salário líquido, informe dependentes e outros descontos. Se quiser, use o resultado como renda do plano do mês.', 'Em Férias e em 13º salário, veja cada parcela com os descontos e quando o dinheiro deve cair.', 'Em Rescisão, escolha o tipo de saída e o aviso prévio. Convenção coletiva e casos especiais podem mudar os valores.'], ['inss', 'irrf-salario', '13-salario', 'aviso-previo', 'fgts']],
  ['cotacoes', 'Cotações', 'O preço e a variação do dia dos seus ativos, as principais moedas e criptomoedas, e um gráfico de 3 meses de cada ativo.', 'Para acompanhar a carteira sem abrir outro app. Os preços têm pelo menos 15 minutos de atraso.', ['Abra Cotações. Sem token, dá para testar com PETR4, MGLU3, VALE3 e ITUB4.', 'Crie uma conta grátis na brapi, copie o token e cole aqui. Ele fica no seu cofre cifrado e só vai para a brapi.', 'Os ativos com código da Carteira aparecem sozinhos; dá para acompanhar outros e informar a quantidade.', 'Toque num ativo para ver o gráfico e quanto o preço balança. O plano grátis dá cerca de 1.000 consultas por mês.'], ['ticker', 'volatilidade', 'ibovespa']],
  ['tutorial', 'Ajuda', 'Trilhas curtas que mostram cada passo na própria tela e um chat de dúvidas que responde com o conteúdo do app.', 'Para aprender a usar a Gaveta no seu ritmo e tirar dúvidas na hora, sem que nada saia do aparelho.', ['Abra a Ajuda e escolha uma trilha, como Começar do zero.', 'Toque em Começar: o app abre cada tela e destaca o que importa, com um balão. Use Próximo, Voltar ou Sair.', 'Na busca do topo, escreva do seu jeito, como "fatura do cartão": ela procura em trilhas, perguntas, glossário, guias e Como usar. O chat, em Trilhas, responde perguntas como "como importo a fatura?".', 'Cada resposta traz um botão para abrir a tela certa. O progresso das trilhas fica só neste aparelho.'], []],
].map(([tela, nome, oque, praque, passos, termos, params]) => ({ tela, nome, oque, praque, passos, termos, params: params || {} }));

/* ---------- Interface ---------- */
const abrirApp = (t, p) => import('./app.js').then(m => m.app.ir(t, p)); // só no clique: evita o laço de importação
/** O glossário também abre dentro da Ajuda (tela tutorial, modo Glossário): a navegação interna fica onde a pessoa está. */
const naAjuda = () => typeof location !== 'undefined' && location.hash.slice(1).split('?')[0] === 'tutorial';
const base = () => naAjuda() ? { modo: 'glossario' } : {};
const vaiGlos = (app, p = {}) => app.ir(naAjuda() ? 'tutorial' : 'glossario', { ...base(), ...p });
const fonteLink = v => h('a', { href: v.link, target: '_blank', rel: 'noopener noreferrer' }, `Saiba mais: ${v.fonte}`);
const rodape = () => h('p', { class: 'glos-rodape mudo peq' }, AVISO);

/** Balão curto com o termo: nome, "Em uma frase" e o caminho para o glossário. É um dialog: Esc, toque fora e o voltar do Android fecham. */
function balao(v) {
  const d = h('dialog', { class: 'glos-balao', 'aria-labelledby': 'glos-balao-t' },
    h('span', { class: 'mudo peq' }, v.cat), h('h2', { id: 'glos-balao-t' }, v.nome),
    h('p', null, h('strong', null, 'Em uma frase: '), v.frase), v.invest && rodape(),
    h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt pri', onclick: () => { d.close(); abrirApp('tutorial', { modo: 'glossario', termo: v.id }); } }, 'Ver no glossário'), h('button', { type: 'button', class: 'bt txt', onclick: () => d.close() }, 'Fechar')));
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
  d.addEventListener('close', () => d.remove());
  document.body.append(d); d.showModal();
}
/** Termo com botão ⓘ que explica em linguagem simples. `id` é a chave do glossário; `texto` o que aparece na tela. Id desconhecido: só o texto. */
export function termo(id, texto) {
  const v = verbete(id); if (!v) return h('span', null, texto ?? id);
  return h('span', { class: 'termo' }, texto ?? v.nome, h('button', { type: 'button', class: 'termo-i nao-print', 'aria-label': `O que é ${v.nome}?`, 'aria-haspopup': 'dialog', title: `O que é ${v.nome}?`,
    onclick: e => { e.preventDefault(); e.stopPropagation(); balao(v); } }, h('span', { 'aria-hidden': 'true' }, 'i')));
}

/** As três camadas de um verbete. */
const corpo = v => [
  h('div', { class: 'glos-camada' }, h('h4', null, 'Em uma frase'), h('p', null, v.frase)),
  h('div', { class: 'glos-camada' }, h('h4', null, 'Explicado de forma simples'), h('p', null, v.simples)),
  h('div', { class: 'glos-camada glos-ex' }, h('h4', null, 'Exemplo com números'), h('p', null, v.exemplo)),
  h('p', { class: 'peq' }, fonteLink(v)), v.invest && rodape()];

function abaGlossario(app) {
  const alvo = verbete(app.params.termo), q0 = app.params.q || '', c0 = CATEGORIAS.includes(app.params.cat) ? app.params.cat : '';
  const lista = h('div', { class: 'glos-lista', 'aria-live': 'polite' }), letras = h('nav', { class: 'glos-letras', 'aria-label': 'Índice de A a Z' }), contagem = h('p', { class: 'mudo peq' });
  const campoBusca = h('input', { type: 'search', id: 'glos-busca', value: q0, autocomplete: 'off', placeholder: 'Ex.: CDI, fatura, dividendos', 'aria-label': 'Buscar no glossário' });
  const filtro = h('select', { id: 'glos-cat', 'aria-label': 'Categoria', value: c0 }, h('option', { value: '' }, 'Todas as categorias'), CATEGORIAS.map(c => h('option', { value: c }, c)));
  // Sem busca, a lista de A a Z fica recolhida; com busca, filtro ou um termo pedido, os achados aparecem direto.
  const area = h('div', { class: 'pilha' }), todos = verDetalhes('glossario-lista', `Ver todos os ${VERBETES.length} termos de A a Z`), corpoTodos = todos.querySelector('.ver-detalhes-corpo');
  const desenha = () => {
    const achados = busca(campoBusca.value, filtro.value), grupos = new Map();
    if (campoBusca.value.trim() || filtro.value || alvo) area.replaceChildren(lista); else { corpoTodos.replaceChildren(letras, lista); area.replaceChildren(todos); }
    for (const v of achados) { const l = campoBusca.value.trim() ? 'Resultados' : letra(v); if (!grupos.has(l)) grupos.set(l, []); grupos.get(l).push(v); }
    contagem.textContent = achados.length === VERBETES.length ? `${VERBETES.length} termos explicados.` : achados.length ? `${achados.length} ${achados.length === 1 ? 'termo encontrado' : 'termos encontrados'}.` : '';
    const presentes = new Set(achados.map(letra));
    letras.replaceChildren(...['#', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(l => h('button', { type: 'button', disabled: !presentes.has(l) || !!campoBusca.value.trim(), 'aria-label': l === '#' ? 'Termos que começam com número' : `Letra ${l}`, onclick: () => document.getElementById('glos-l-' + l)?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }, l)));
    lista.replaceChildren(...(achados.length ? [...grupos].map(([l, vs]) => h('section', { class: 'glos-grupo' }, h('h3', { id: 'glos-l-' + l }, l), h('div', { class: 'sanfona' }, vs.map(v => h('details', { id: 'v-' + v.id, open: v === alvo || null }, h('summary', null, v.nome, h('small', { class: 'mudo' }, v.cat)), h('div', { class: 'pilha j glos-verbete' }, corpo(v)))))))
      : [h('div', { class: 'vazio' }, h('p', null, 'Nenhum termo encontrado. Tente outra palavra, sem se preocupar com acentos.'), h('button', { type: 'button', class: 'bt', onclick: () => { campoBusca.value = ''; filtro.value = ''; desenha(); } }, 'Limpar a busca'))]));
  };
  // guarda a busca nos params, para o voltar e o redesenho manterem o que foi digitado
  campoBusca.addEventListener('input', () => { app.params = { ...base(), aba: 'glossario', q: campoBusca.value, cat: filtro.value }; desenha(); });
  filtro.addEventListener('change', () => { app.params = { ...base(), aba: 'glossario', q: campoBusca.value, cat: filtro.value }; desenha(); });
  desenha();
  if (alvo) setTimeout(() => { const el = document.getElementById('v-' + alvo.id); if (el) { el.open = true; el.scrollIntoView({ block: 'start' }); el.querySelector('summary')?.focus({ preventScroll: true }); } }, 60);
  return [h('section', { class: 'folha pilha' }, h('p', { class: 'mudo' }, 'Cada termo tem três partes: uma frase curta, uma explicação simples e um exemplo com números. Toque num termo para abrir.'),
    h('div', { class: 'glos-filtros' }, campo2('Buscar', campoBusca), campo2('Categoria', filtro)), contagem), area,
    h('p', { class: 'mudo peq' }, `${AVISO} Os textos são explicações simplificadas; as regras podem mudar. Confira sempre na fonte oficial.`)];
}
const campo2 = (rotulo, el) => h('label', { class: 'campo' }, h('span', null, rotulo), el);

function abaTrilha(app) {
  const prog = lerTrilha(), mod = TRILHA.find(m => m.id === app.params.modulo);
  if (mod) return moduloTrilha(app, mod, prog);
  const feitos = TRILHA.filter(m => moduloFeito(prog, m.id)).length, proximo = TRILHA.find(m => !moduloFeito(prog, m.id));
  return [h('section', { class: 'folha pilha' }, h('p', { class: 'frase' }, feitos === TRILHA.length ? 'Você terminou a trilha do básico.' : feitos ? `Você concluiu ${feitos} de ${TRILHA.length} módulos.` : 'Comece pelo primeiro módulo e siga na ordem.'),
    h('p', { class: 'mudo' }, 'São seis módulos curtos. Cada um explica alguns termos, um de cada vez, e termina com três perguntas que corrigem na hora. Não há nota: o objetivo é aprender. O progresso fica guardado só neste aparelho.'),
    h('div', { class: 'medidor grande' }, h('i', { style: { width: feitos / TRILHA.length * 100 + '%' } })),
    proximo && h('div', null, h('button', { type: 'button', class: 'bt pri', onclick: () => vaiGlos(app, { aba: 'trilha', modulo: proximo.id }) }, feitos ? `Continuar: ${proximo.nome}` : 'Começar a trilha'))),
    verDetalhes('glossario-trilha', `Ver os ${TRILHA.length} módulos`, h('ol', { class: 'glos-modulos' }, TRILHA.map((m, i) => { const p = prog[m.id], feito = moduloFeito(prog, m.id);
      return h('li', { class: 'folha linha' + (feito ? ' feito' : '') }, h('span', { class: 'glos-num', 'aria-hidden': 'true' }, i + 1),
        h('div', { style: { flex: '1 1 200px' } }, h('h3', null, m.nome), h('p', { class: 'mudo peq' }, m.resumo), h('p', { class: 'peq' }, feito ? 'Concluído.' : p?.lido ? `${p.lido} de ${m.termos.length} termos lidos.` : `${m.termos.length} termos e 3 perguntas.`)),
        h('button', { type: 'button', class: 'bt' + (feito ? '' : ' pri'), onclick: () => vaiGlos(app, { aba: 'trilha', modulo: m.id }) }, feito ? 'Rever' : p?.lido ? 'Continuar' : 'Abrir')); })))];
}

function moduloTrilha(app, m, prog) {
  const n = m.termos.length, area = h('div', { class: 'pilha' }), i0 = prog[m.id]?.quiz ? 0 : Math.min(prog[m.id]?.lido || 0, n);
  let passo = app.params.passo != null ? Math.max(0, Math.min(n, +app.params.passo || 0)) : i0;
  const salva = () => { const p = lerTrilha(), atual = p[m.id] || { lido: 0, quiz: false }; p[m.id] = { ...atual, lido: Math.max(atual.lido, Math.min(n, passo)) }; gravaTrilha(p); };
  const vai = k => { passo = k; app.params = { ...base(), aba: 'trilha', modulo: m.id, passo }; salva(); desenha(); area.scrollIntoView({ block: 'start', behavior: 'smooth' }); };
  const desenha = () => {
    const barra = h('div', { class: 'glos-passos', 'aria-hidden': 'true' }, [...m.termos, 'quiz'].map((_, k) => h('i', { class: k < passo ? 'on' : k === passo ? 'agora' : null })));
    if (passo < n) {
      const v = verbete(m.termos[passo]);
      area.replaceChildren(barra, h('section', { class: 'folha pilha' }, h('p', { class: 'mudo peq' }, `${m.nome}: termo ${passo + 1} de ${n}`), h('h2', null, v.nome), corpo(v),
        h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt txt', disabled: passo === 0, onclick: () => vai(passo - 1) }, 'Anterior'), h('span', { class: 'empurra' }), h('button', { type: 'button', class: 'bt pri', onclick: () => vai(passo + 1) }, passo === n - 1 ? 'Ir para as perguntas' : 'Próximo'))));
    } else area.replaceChildren(barra, quiz(app, m, () => vai(n - 1)));
  };
  desenha();
  return [h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt txt', onclick: () => vaiGlos(app, { aba: 'trilha' }) }, 'Todos os módulos'), h('h2', { class: 'glos-mod-tit' }, m.nome)), area];
}

/** Três perguntas que corrigem na hora e explicam o porquê. Sem nota. */
function quiz(app, m, voltar) {
  const respondidas = new Set(), fim = h('div', { class: 'pilha j' });
  const perguntas = m.quiz.map((q, k) => {
    const retorno = h('p', { class: 'glos-retorno', 'aria-live': 'polite' }), nome = `q-${m.id}-${k}`;
    const opcoes = q.o.map((o, i) => h('label', null, h('input', { type: 'radio', name: nome, value: i, onchange: () => {
      const certo = i === q.certa; respondidas.add(k);
      for (const l of opcoes) l.classList.remove('certo', 'errado');
      opcoes[i].classList.add(certo ? 'certo' : 'errado'); if (!certo) opcoes[q.certa].classList.add('certo');
      retorno.className = 'glos-retorno nota ' + (certo ? '' : 'aviso'); retorno.textContent = (certo ? 'Isso mesmo. ' : `Quase. A resposta é: ${q.o[q.certa]}. `) + q.porque;
      if (respondidas.size === m.quiz.length) terminou();
    } }), h('span', null, o)));
    return h('fieldset', { class: 'glos-pergunta' }, h('legend', null, `${k + 1}. ${q.p}`), h('div', { class: 'opcoes' }, opcoes), retorno);
  });
  const terminou = () => {
    const p = lerTrilha(); p[m.id] = { lido: m.termos.length, quiz: true }; gravaTrilha(p);
    const idx = TRILHA.indexOf(m), prox = TRILHA[idx + 1];
    fim.replaceChildren(h('p', { class: 'frase' }, `Módulo ${m.nome} concluído.`), h('div', { class: 'linha' }, prox ? h('button', { type: 'button', class: 'bt pri', onclick: () => vaiGlos(app, { aba: 'trilha', modulo: prox.id }) }, `Próximo módulo: ${prox.nome}`) : h('p', null, 'Você terminou a trilha do básico. Os guias passo a passo mostram como usar cada tela do app.'),
      h('button', { type: 'button', class: 'bt', onclick: () => vaiGlos(app, { aba: 'trilha' }) }, 'Todos os módulos'), !prox && h('button', { type: 'button', class: 'bt', onclick: () => vaiGlos(app, { aba: 'guias' }) }, 'Ver os guias')));
  };
  const educa = m.termos.some(id => verbete(id)?.invest);
  return h('section', { class: 'folha pilha' }, h('h2', null, 'Três perguntas'), h('p', { class: 'mudo' }, 'Escolha uma resposta. A correção aparece na hora, com a explicação.'), perguntas, fim,
    h('div', null, h('button', { type: 'button', class: 'bt txt', onclick: voltar }, 'Rever o último termo')), educa && rodape());
}

function abaGuias(app) {
  return [h('h2', null, 'Guias passo a passo'), h('p', { class: 'mudo', style: { maxWidth: '68ch' } }, 'Um guia curto para cada ferramenta da Gaveta: o que é, para que serve e o passo a passo. Toque num guia para abrir.'),
    h('p', { class: 'nota linha' }, h('span', { style: { flex: '1 1 240px' } }, 'Prefere ver na própria tela? As trilhas da Ajuda destacam cada passo, e o chat responde dúvidas.'), h('button', { type: 'button', class: 'bt', onclick: () => app.ir('tutorial', { modo: 'trilhas' }) }, 'Abrir as trilhas')),
    h('div', { class: 'sanfona' }, GUIAS.map(g => h('details', null, h('summary', null, g.nome),
      h('div', { class: 'pilha j glos-verbete' }, h('p', null, h('strong', null, 'O que é: '), g.oque), h('p', null, h('strong', null, 'Para que serve: '), g.praque),
        h('ol', { class: 'passos-num' }, g.passos.map(p => h('li', null, p))),
        g.termos.length > 0 && h('p', { class: 'peq glos-palavras' }, h('span', { class: 'mudo' }, 'Palavras desta tela: '), g.termos.filter(existe).map((id, i) => [i ? ', ' : '', termo(id)])),
        h('div', null, h('button', { type: 'button', class: 'bt pri', onclick: () => app.ir(g.tela, g.params) }, 'Abrir')))))),
    h('p', { class: 'mudo peq' }, AVISO)];
}

const ABAS = [['glossario', 'Glossário'], ['trilha', 'Trilha do básico'], ['guias', 'Guias']];
function tela(app, t) {
  const p = app.params, aba = p.termo ? 'glossario' : ABAS.some(([k]) => k === p.aba) ? p.aba : 'glossario';
  const abas = h('div', { class: 'abas glos-abas', role: 'tablist', 'aria-label': 'Partes do glossário' }, ABAS.map(([k, n]) => h('button', { type: 'button', role: 'tab', id: 'aba-' + k, 'aria-selected': String(k === aba), onclick: () => { if (k !== aba) vaiGlos(app, { aba: k }); } }, n)));
  const conteudo = aba === 'trilha' ? abaTrilha(app) : aba === 'guias' ? abaGuias(app) : abaGlossario(app);
  return [h('div', { class: 'cab' }, h('h1', null, h('span', { class: 'glos-ic', 'aria-hidden': 'true' }, icone('glossario')), t)), h('div', { class: 'pilha glos' }, abas, h('div', { class: 'pilha', role: 'tabpanel', 'aria-labelledby': 'aba-' + aba }, conteudo))];
}

export const TELAS = { glossario: ['Glossário e guias', tela] };
