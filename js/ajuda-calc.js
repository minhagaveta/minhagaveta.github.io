// Ajuda e tutorial: trilhas guiadas, perguntas frequentes e a busca local do chat de dúvidas.
// Puro (sem DOM), testável no Node. Nada daqui vai para a rede: a busca roda no aparelho.

/** O módulo não guarda nada no cofre: o progresso das trilhas fica só no aparelho (localStorage). */
export function normaliza() { return {}; }

export const AVISO = 'Conteúdo educativo, não é recomendação de investimento.';

/* ---------- Trilhas do tutorial ---------- */
// Cada passo: [tela, título, texto (1–2 frases), alvo (seletores CSS, o primeiro visível vale), params]
// O alvo é só um destaque: se não existir na tela, o balão mostra o texto sozinho.
const ACOES = 'main .cab .acoes', FOLHA = 'main .folha', LANCAR = ['.base .lancar', 'main .atalhos'];
const T = [
  ['comecar', 'Começar do zero', 'Importar o extrato e ver para onde vai o dinheiro.', 'importar', [
    ['importar', 'Escolha o arquivo do banco', 'No app ou no site do banco, baixe o extrato em OFX, Excel ou CSV e toque em Escolher arquivos. A leitura acontece neste aparelho: o arquivo não é enviado.', ['main .solta']],
    ['importar', 'Não sabe onde baixar?', 'Aqui está onde costumam ficar o extrato, a fatura do cartão e a posição da B3. Importe também a fatura: sem ela, os gastos do cartão não aparecem nos centros de custo.', ['main .estudo']],
    ['lancamentos', 'Revise o que ficou em amarelo', 'Em Mostrar, escolha Para revisar e corrija o centro de custo de cada lançamento. O app aprende e acerta sozinho da próxima vez.', ['#filtro']],
    ['lancamentos', 'Ache qualquer lançamento', 'Busque pela descrição ou pela conta. Para procurar em todos os meses, troque o Período.', ['#busca']],
    ['visao', 'Quanto sobrou no mês', 'O resumo mostra receitas, gastos e o que foi investido. No celular, deslize o resumo para o lado para trocar de mês.', ['main .resumo']],
    ['visao', 'Para onde vai o dinheiro', 'As barras mostram os centros de custo mais pesados do mês. Toque num deles para ver os lançamentos.', ['main .barras']],
    ['centros', 'Gavetas do seu jeito', 'Crie, renomeie ou exclua centros de custo. Cada correção que você faz vira uma regra, listada nesta tela.', [ACOES]],
  ]],
  ['plano', 'Montar o plano do mês', 'Escolher um método, informar a renda e acompanhar quanto ainda cabe.', 'plano', [
    ['plano', 'Escolha um método', 'Cada cartão é um jeito de planejar: kakebo, 50/30/20, base zero, envelopes ou seis potes. Toque em Como funciona para ver um exemplo com os seus números.', ['main .metodos'], { escolher: true }],
    ['plano', 'Informe a renda', 'Use o botão Renda do mês (no kakebo, Renda e meta). Sem informar, o app usa as receitas do mês ou a média dos últimos meses.', ['main .faixa-metodo', 'main .metodos'], {}],
    ['plano', 'Acompanhe durante o mês', 'A frase do alto diz quanto ainda cabe gastar ou quanto passou. Trocar de método não apaga nada.', ['main .resumo-tela', 'main .folha .frase', 'main .metodos']],
    ['contas', 'Cadastre as contas fixas', 'Aluguel, luz e internet, com o dia do vencimento: a Visão geral avisa antes de vencer. Também dá para ler o boleto pela câmera.', [ACOES, 'main .vazio']],
    ['anuais', 'Lembre das contas do ano', 'IPVA, IPTU, matrícula e seguro entram num calendário, com quanto guardar por mês para cada um.', ['main .anuais-cal', ACOES]],
    ['recorrentes', 'Deixe pronto o que se repete', 'Salário, aluguel e assinaturas viram regras: na data, o lançamento fica pronto para você confirmar com um toque.', ['main .rec-exemplos', ACOES]],
  ]],
  ['reserva', 'Criar a reserva de emergência', 'Entender para que serve, calcular o tamanho e guardar todo mês.', 'meta', [
    ['glossario', 'Entenda para que serve', 'A reserva paga os imprevistos sem você precisar de empréstimo caro. Leia a explicação com exemplo em reais.', ['#v-reserva-emergencia'], { termo: 'reserva-emergencia' }],
    ['metas', 'Calcule o tamanho', 'O app usa os seus gastos essenciais para sugerir a meta, em meses de gastos. Marque quais centros de custo são essenciais.', ['main .meses-cobertos', FOLHA]],
    ['metas', 'Registre cada depósito', 'Toda vez que guardar, registre o valor. O app mostra quanto falta e quantos meses a reserva já cobre.', ['main .medidor', FOLHA]],
    ['rendafixa', 'Veja as taxas de hoje', 'Selic, CDI e poupança vêm do Banco Central. Na aba Comparar, veja quanto cada aplicação rende já sem o imposto.', ['main .rf-taxas', 'main .rf-abas'], { aba: 'comparar' }, true],
    ['ferramentas', 'Crie o hábito', 'O desafio das 52 semanas faz você guardar um valor que cresce um pouco a cada semana. Marque cada semana guardada.', [FOLHA], { ferramenta: 'semanas' }],
  ]],
  ['cartao', 'Controlar o cartão e as parcelas', 'Saber quanto das próximas faturas já tem dono e quando comprar.', 'cartao', [
    ['cartoes', 'Cadastre seus cartões', 'Em Seus cartões, informe o dia do fechamento e o do vencimento. A Gaveta não precisa do número do cartão.', ['#aba-cartoes', 'main .cartoes-abas'], { aba: 'cartoes' }],
    ['importar', 'Importe a fatura', 'As parcelas são achadas nas faturas importadas, em descrições como "PARC 03/10" ou "Parcela 3 de 10".', ['main .solta']],
    ['cartoes', 'Veja o que já está comprometido', 'A aba Parcelas mostra quanto das próximas 12 faturas já está preso em parcelas e compara com a sua renda.', ['main .cartoes .medidor', '#aba-parcelas'], { aba: 'parcelas' }],
    ['cartoes', 'À vista ou parcelado?', 'Compare o desconto à vista com o rendimento do dinheiro guardado e veja o desconto mínimo que compensa.', ['#aba-avista'], { aba: 'avista' }],
    ['ferramentas', 'Se virou dívida', 'O simulador compara bola de neve e avalanche e mostra quando cada dívida acaba e quanto de juros você paga.', ['#extra', FOLHA], { ferramenta: 'dividas' }],
  ]],
  ['investir', 'Acompanhar investimentos e cotações', 'Trazer a carteira, conhecer o seu perfil e acompanhar preços e proventos.', 'carteira', [
    ['carteira', 'Traga a carteira', 'Importe o relatório de Posição da B3 ou cadastre cada investimento à mão. O app mostra a composição, a liquidez e os avisos de FGC.', [ACOES]],
    ['perfil', 'Responda o perfil', 'São 9 perguntas sobre objetivo, prazo e reação a perdas. A carteira passa a ser comparada com o teto de risco do seu perfil.', ['main form', FOLHA]],
    ['cotacoes', 'Acompanhe as cotações', 'Dólar, euro e outras moedas aparecem para todos, sem cadastro, e se atualizam a cada minuto. Com um token grátis da brapi, veja também o preço do dia dos seus ativos, com pelo menos 15 minutos de atraso.', ['main .cot-lista', 'main .cot-topo', FOLHA], undefined, true],
    ['proventos', 'Registre os proventos', 'Importe o extrato de movimentação da B3 ou lance cada dividendo, JCP e rendimento, e veja a renda passiva por mês.', ['main .prov-lista', ACOES, FOLHA], undefined, true],
    ['relatorio', 'Junte tudo no relatório', 'O relatório compara gastos, reserva, carteira e perfil numa página e pode ser salvo em PDF.', [ACOES], undefined, true],
  ]],
  ['ir', 'IR das ações', 'Calcular o imposto das vendas na bolsa e preparar a declaração.', 'imposto', [
    ['impostos', 'Traga as operações', 'Baixe a planilha de Negociação na Área do Investidor da B3 e importe aqui, ou lance as compras e vendas à mão.', [ACOES, FOLHA]],
    ['impostos', 'Veja mês a mês', 'Para cada mês, o app mostra o total vendido, o lucro e se ficou isento: vendas de ações até R$ 20 mil no mês não pagam imposto sobre o lucro.', ['main .ir-meses', FOLHA]],
    ['impostos', 'Pague o DARF no prazo', 'O app calcula o valor, mas não emite a guia: use o ReVar ou o Sicalc da Receita (código 6015) até o último dia útil do mês seguinte ao das vendas.', [FOLHA]],
    ['proventos', 'Proventos na declaração', 'A tela Proventos traz a conferência dos valores do ano, para comparar com o informe da corretora.', [FOLHA]],
    ['glossario', 'Palavras do imposto', 'Preço médio, DARF, isenção de R$ 20 mil e compensação de prejuízo estão explicados no glossário, com exemplos.', ['#v-darf'], { termo: 'darf' }],
  ]],
  ['dividir', 'Dividir as contas da casa', 'Escolher a regra, ver quem pagou o quê e acertar com Pix.', 'dividir', [
    ['dividir', 'Inclua as pessoas', 'Cadastre quem divide as contas. A renda só é necessária para dividir de forma proporcional.', [FOLHA]],
    ['dividir', 'Escolha a regra', 'Meio a meio, proporcional à renda ou uma divisão combinada. Dá para trocar quando quiser: o app refaz as contas na hora.', ['main .dv-regra', FOLHA]],
    ['dividir', 'Diga quem pagou', 'Os gastos do mês entram sozinhos. Escolha quem pagou cada um, ou de quem é cada cartão, e inclua as despesas avulsas.', ['main .dv-lista', FOLHA]],
    ['dividir', 'Acerte com Pix', 'O app mostra quem deve a quem e monta o Pix copia e cola de quem tem a receber.', ['main .dv-codigo', 'main .dv-qr', FOLHA]],
    ['conta', 'Finanças compartilhadas', 'Com a nuvem ligada, crie um grupo como "Casa" e convide a outra pessoa com um código. As finanças pessoais continuam separadas.', [FOLHA]],
  ]],
  ['sem-digitar', 'Lançar sem digitar', 'Colar, compartilhar, falar, ler boleto e deixar lançamentos automáticos.', 'mic', [
    ['visao', 'O botão de lançar', 'No celular, o botão + no meio da barra de baixo abre todos os jeitos de lançar. No computador, use os atalhos da Visão geral.', LANCAR],
    ['colar', 'Cole a mensagem do banco', 'Copie o SMS, a notificação ou o comprovante de Pix e cole aqui. O app monta os lançamentos para você conferir antes de incluir.', ['#colar-texto']],
    ['colar', 'Compartilhe direto', 'Com a Gaveta instalada no Android, toque em Compartilhar no app do banco e escolha Gaveta. O texto chega nesta tela.', [FOLHA]],
    ['visao', 'Lance falando', 'Toque em Falar e diga, por exemplo, "gastei 68 no mercado". Fale os valores em número e confira a lista antes de incluir.', LANCAR],
    ['boleto', 'Leia o boleto ou o Pix', 'Aponte a câmera para o código de barras ou o QR Code. O app mostra o valor e o vencimento e cria a conta a vencer. Ele não paga nada.', ['main .bl-camera', '#bl-codigo']],
    ['recorrentes', 'Automáticos', 'Crie uma regra uma vez e o lançamento fica pronto na data certa. Para valores fixos, ele pode entrar sozinho.', ['main .rec-exemplos', ACOES]],
  ]],
];
export const TRILHAS = T.map(([id, nome, resumo, icone, passos]) => ({ id, nome, resumo, icone,
  passos: passos.map(([tela, titulo, texto, alvo, params, invest]) => ({ tela, titulo, texto, alvo: alvo || [], ...(params ? { params } : {}), invest: !!invest })) }));
export const trilha = id => TRILHAS.find(t => t.id === id);

/** Progresso das trilhas (só neste aparelho): { trilha: { passo: próximo a ver, feita } }. Aceita qualquer coisa e devolve limpo. */
export function normalizaProgresso(o) {
  const src = o && typeof o === 'object' && !Array.isArray(o) ? o : {}, out = {};
  for (const t of TRILHAS) {
    const x = src[t.id]; if (!x || typeof x !== 'object') continue;
    const passo = Math.max(0, Math.min(t.passos.length, Math.floor(+x.passo) || 0)), feita = x.feita === true;
    if (passo || feita) out[t.id] = { passo: feita ? t.passos.length : passo, feita };
  }
  return out;
}
/** Votos de "Isso ajudou?" (só neste aparelho): { chaveDaResposta: { sim, nao } }. Nunca guarda a pergunta. */
export function normalizaVotos(o) {
  const src = o && typeof o === 'object' && !Array.isArray(o) ? o : {}, out = {};
  for (const [k, v] of Object.entries(src).slice(-300)) {
    if (!/^[a-z]+:[a-z0-9-]{1,60}$/.test(k) || !v || typeof v !== 'object') continue;
    const sim = Math.max(0, Math.min(9999, Math.floor(+v.sim) || 0)), nao = Math.max(0, Math.min(9999, Math.floor(+v.nao) || 0));
    if (sim || nao) out[k] = { sim, nao };
  }
  return out;
}

/* ---------- Perguntas frequentes ---------- */
// [id, pergunta, resposta, tela, palavras extras para a busca, params]
const F = [
  /* Importar */
  ['importar-fatura', 'Como eu importo a fatura do cartão (Nubank, Itaú, Inter ou outro banco)?', 'No app ou no site do banco, abra a fatura e procure a opção de exportar, baixar ou enviar por e-mail em OFX ou CSV. Depois, em Importar arquivos, toque em Escolher arquivos e confira a prévia antes de confirmar. Sem a fatura, a Gaveta só enxerga o pagamento dela, não cada compra.', 'importar', 'nubank itau inter bradesco santander caixa c6 cartao credito exportar baixar'],
  ['importar-extrato', 'Como importo o extrato da conta?', 'Baixe o extrato no app ou no site do banco em OFX, Excel ou CSV e escolha o arquivo em Importar arquivos. Três meses já dão um bom retrato. A leitura acontece neste aparelho e o arquivo original não é enviado nem guardado.', 'importar', 'conta corrente banco nubank itau inter bradesco santander caixa c6 ofx csv excel'],
  ['formatos', 'Quais arquivos a Gaveta aceita? Aceita PDF?', 'Aceita OFX (de qualquer banco), planilhas Excel (XLS e XLSX) e CSV, até 10 MB cada. PDF também é aceito, inclusive com senha, quando o arquivo tem texto (não foto); OFX continua sendo o melhor.', 'importar', 'pdf formato tipo arquivo ofx csv xls xlsx planilha aceita'],
  ['duplicar-importacao', 'Se eu importar o mesmo extrato duas vezes, os lançamentos duplicam?', 'Não. A Gaveta reconhece os lançamentos que já entraram e não grava de novo. Se precisar tirar tudo o que veio de um arquivo, use Desfazer importação na lista de Arquivos importados.', 'importar', 'duplicado duplicar repetido repetir duas vezes de novo'],
  ['lancamento-repetido', 'Apareceu um lançamento repetido ou duplicado. O que eu faço?', 'A Gaveta tenta evitar repetições: o mesmo arquivo importado de novo não duplica, no Colar do banco o que já foi gravado vem desmarcado e os lançamentos automáticos conferem se o valor já veio no extrato. Se ainda assim sobrar um repetido, abra Lançamentos e exclua um deles (no celular, arraste para a esquerda; o aviso tem Desfazer).', 'lancamentos', 'repetido duplicado duplicou dobrado duas vezes conflito igual voz manual'],
  ['colunas', 'O app não reconheceu as colunas do meu arquivo. E agora?', 'Quando a data, a descrição e o valor não são reconhecidos sozinhos, a Gaveta pergunta qual coluna é cada uma antes de importar. Escolha, confira a prévia e confirme.', 'importar', 'coluna colunas reconheceu erro planilha mapear'],
  ['arquivo-celular', 'Baixei o arquivo no celular. Onde ele fica?', 'Os arquivos baixados do banco costumam ir para a pasta Downloads. Em Importar arquivos, toque em Escolher arquivos e procure lá.', 'importar', 'downloads pasta baixei celular achar encontrar'],
  ['desfazer-importacao', 'Importei o arquivo errado. Como desfaço?', 'Em Importar arquivos, na lista Arquivos importados, toque em Desfazer importação ao lado do arquivo. Saem só os lançamentos que vieram dele.', 'importar', 'errado desfazer apagar arquivo importacao'],
  /* Lançamentos e centros */
  ['revisar', 'O que são os lançamentos em amarelo, para revisar?', 'São lançamentos em que o app não teve certeza do centro de custo. Em Lançamentos, escolha Para revisar em Mostrar e corrija cada um. O app aprende com cada correção e acerta sozinho da próxima vez.', 'lancamentos', 'amarelo revisar revisao certeza'],
  ['mudar-centro', 'Como mudo o centro de custo de um gasto?', 'Em Lançamentos, use a caixa de centro de custo ao lado do lançamento. Os parecidos são corrigidos juntos e a correção vira uma regra para as próximas importações.', 'lancamentos', 'categoria mudar trocar corrigir classificar errado'],
  ['editar-excluir', 'Como edito ou excluo um lançamento?', 'Em Lançamentos, toque na descrição para mudar a data, o valor, a descrição ou o centro de custo. No celular, arraste o lançamento para a esquerda para excluir; o aviso que aparece embaixo tem Desfazer.', 'lancamentos', 'editar excluir apagar alterar deletar arrastar'],
  ['lancar-mao', 'Como lanço um gasto ou uma entrada à mão?', 'Toque no botão + no meio da barra de baixo (no computador, nos atalhos da Visão geral) e escolha Saída ou Entrada. Em Lançamentos também há o botão Incluir lançamento.', 'lancamentos', 'manual mao digitar incluir saida entrada novo'],
  ['buscar', 'Como acho um lançamento antigo?', 'Em Lançamentos, troque o Período para Todos os meses e digite parte da descrição ou o nome da conta na busca.', 'lancamentos', 'achar procurar encontrar antigo pesquisar'],
  ['saldo-negativo', 'Por que meu saldo está negativo?', 'Saldo negativo no mês quer dizer que saiu mais do que entrou naquele mês. Confira se o salário caiu no fim do mês anterior, se falta importar a conta onde entra a renda, se uma transferência entre as suas contas ou uma aplicação ficou como gasto (elas devem estar em Transferência ou Investimento, que ficam fora dos gastos) e se há algum lançamento repetido.', 'lancamentos', 'negativo vermelho faltou deficit gastei mais passou receita'],
  ['transferencia', 'Transferência entre as minhas contas conta como gasto?', 'Não, desde que esteja no centro Transferência, que fica fora dos gastos. Aplicações e resgates vão para Investimento. Se o app errou, troque o centro em Lançamentos.', 'lancamentos', 'transferencia minhas contas poupanca aplicacao resgate'],
  ['regras', 'O app aprende sozinho a separar os gastos?', 'Sim. Cada correção de centro de custo vira uma regra para as próximas importações. Em Centros de custo, a lista Regras aprendidas mostra todas, e dá para excluir as que não servem.', 'centros', 'aprende regra regras automatico separar'],
  ['centros', 'Como crio, renomeio ou excluo um centro de custo?', 'Em Centros de custo, use Novo centro de custo e os botões ao lado de cada um. Ao excluir, os lançamentos dele passam para Outros, marcados para revisão.', 'centros', 'criar renomear excluir categoria gaveta'],
  ['trocar-mes', 'Como vejo outro mês?', 'Use o seletor de mês no alto da Visão geral ou de Lançamentos. No celular, também dá para deslizar o resumo do mês para o lado.', 'visao', 'mes anterior proximo trocar deslizar'],
  ['dados-ficticios', 'Como tiro os dados fictícios de exemplo?', 'Enquanto houver exemplo, aparece o aviso Há dados fictícios no app com o botão Remover exemplo. Ele apaga só o que é fictício; o que você importou ou cadastrou continua.', 'visao', 'ficticio exemplo demonstracao remover teste'],
  /* Planejamento */
  ['qual-metodo', 'Qual método de planejamento eu devo usar?', 'Em Planejamento do mês, cada cartão diz para quem o método serve e quanto trabalho dá. O 50/30/20 é o mais simples; o kakebo ajuda a refletir sobre os gastos; a base zero dá um destino a cada real; os envelopes põem limite por gasto; os seis potes dividem a renda sempre do mesmo jeito. Se tiver dúvida, conte o que mais te incomoda e o app indica um.', 'plano', 'metodo planejamento orcamento kakebo 50 30 20 base zero envelopes potes escolher', { escolher: true }],
  ['envelopes-cofrinhos', 'O método dos envelopes é o mesmo que cofrinhos ou caixinhas?', 'Não exatamente. Os envelopes são limites de gasto do mês por centro de custo, no Planejamento do mês. Os cofrinhos guardam dinheiro para um objetivo com data, em Reserva e metas, e as caixinhas das Despesas do ano juntam aos poucos o dinheiro de IPVA, IPTU e matrícula.', 'plano', 'envelope envelopes cofrinho cofrinhos caixinha caixinhas reserva pagar outras'],
  ['renda-plano', 'Onde informo a minha renda no plano?', 'Em Planejamento do mês, toque em Renda do mês (no kakebo, Renda e meta). Sem informar, o app usa as receitas do mês ou a média dos últimos meses. A calculadora de salário líquido também pode mandar o seu salário para o plano.', 'plano', 'renda salario quanto ganho informar plano'],
  ['trocar-metodo', 'Se eu trocar de método, perco o que fiz?', 'Não. Trocar de método não apaga nada: os lançamentos e o que você definiu em cada método continuam guardados.', 'plano', 'trocar mudar metodo perder apagar'],
  /* Contas, boleto, colar, voz, automáticos */
  ['contas', 'Como cadastro uma conta para não esquecer o vencimento?', 'Em Contas a vencer, toque em Nova conta, informe o nome, o dia do vencimento e, se souber, o valor. Pode ser todo mês, como aluguel e luz, ou uma vez só, como um boleto.', 'contas', 'conta vencimento boleto aluguel luz internet cadastrar esquecer'],
  ['aviso-vencimento', 'A Gaveta avisa quando uma conta vai vencer?', 'Sim: a Visão geral avisa quando uma conta vence hoje, em até 3 dias ou atrasou. Para ser lembrado com o app fechado, toque em Lembrete na agenda em Contas a vencer: o Google Agenda cria o lembrete, e só o nome da conta vai para a agenda.', 'contas', 'avisar aviso lembrete notificacao alerta celular agenda vencer'],
  ['marcar-paga', 'Como marco uma conta como paga?', 'Em Contas a vencer, toque em Marcar como paga. Se marcar por engano, use Desfazer pagamento.', 'contas', 'paga pagar paguei marcar'],
  ['boleto', 'Como leio um boleto ou um Pix pela câmera?', 'Abra Ler boleto ou Pix e aponte a câmera para o código de barras ou o QR Code. Também dá para usar uma foto ou digitar os números. O app mostra o banco, o valor e o vencimento e cria a conta a vencer.', 'boleto', 'boleto pix camera codigo barras qrcode ler foto'],
  ['boleto-paga', 'A Gaveta paga o boleto para mim?', 'Não. Ela só anota a conta para você não esquecer. Para pagar, abra o app do seu banco e leia o mesmo código ou cole o Pix copia e cola.', 'boleto', 'pagar paga boleto pix banco'],
  ['camera', 'A câmera não abre no leitor de boleto. O que faço?', 'O navegador precisa da sua permissão. Toque no cadeado ao lado do endereço do site, abra Permissões e permita a câmera. A leitura pela câmera funciona no Chrome do Android; em outros navegadores, use uma foto ou digite os números.', 'boleto', 'camera permissao abre funciona liberar'],
  ['colar', 'Como lanço uma compra a partir do SMS ou da notificação do banco?', 'Copie a mensagem e abra Colar do banco (no botão + ou em Ferramentas). Cole o texto: o app monta os lançamentos e mostra tudo para você conferir antes de incluir. Pode colar vários de uma vez.', 'colar', 'sms notificacao mensagem comprovante copiar colar texto'],
  ['compartilhar-gaveta', 'Dá para compartilhar o comprovante direto do app do banco para a Gaveta?', 'Sim, no Android, com a Gaveta instalada na tela inicial: toque em Compartilhar no app do banco e escolha Gaveta. Funciona com texto; se o banco compartilhar imagem ou PDF, copie o texto e use Colar do banco.', 'colar', 'compartilhar enviar comprovante banco android direto'],
  ['colar-privacidade', 'O texto que eu colo vai para algum lugar?', 'Não. Ele é lido no aparelho, não vai para a internet e nem fica guardado. Só os lançamentos que você confirmar são gravados, cifrados, no seu cofre.', 'colar', 'privacidade texto enviado guardado seguro colar'],
  ['voz', 'Como lanço falando?', 'Toque no botão + e escolha Falar. Diga, por exemplo, "gastei 68 no mercado e recebi 1.275 de um freela", com os valores em número. O app monta a lista para você conferir. O reconhecimento de voz é do Chrome e passa o áudio pelo Google; se preferir, escreva a frase.', 'visao', 'voz falar falando microfone ditar audio'],
  ['voz-microfone', 'O microfone não funciona para lançar falando.', 'Libere o microfone nas permissões do site (no cadeado ao lado do endereço) e tente de novo. Se o navegador não reconhecer voz, escreva a frase no campo e toque em Ler frase.', 'visao', 'microfone voz funciona permissao ouvir'],
  ['recorrentes', 'Como faço um lançamento se repetir todo mês, como salário ou aluguel?', 'Em Lançamentos automáticos, crie uma regra com o valor, se entra ou sai e quando se repete: todo mês, toda semana ou todo ano. Na data, o lançamento fica pronto para você confirmar com um toque, ou entra sozinho, se você marcar.', 'recorrentes', 'repetir todo mes automatico recorrente salario aluguel assinatura fixo mensal'],
  ['parcelada', 'Como lanço uma compra parcelada?', 'Em Lançamentos automáticos, escolha compra parcelada e informe a compra uma vez: cada parcela entra no mês certo, com "3/10" na descrição. Se você importa a fatura do cartão, deixe o lançamento sozinho desmarcado, porque a parcela já vem na fatura.', 'recorrentes', 'parcelada parcelado parcela parcelas prestacao vezes'],
  ['recorrente-extrato', 'O lançamento automático vai duplicar com o extrato?', 'Antes de lançar, a Gaveta procura no mesmo mês um lançamento parecido que veio do extrato. Use na regra o nome que aparece no extrato do banco: assim ela reconhece e não lança duas vezes.', 'recorrentes', 'duplicar automatico extrato repetido duas vezes'],
  ['desfazer-lote', 'Lancei os automáticos por engano. Como desfaço?', 'Em Lançamentos automáticos, use Desfazer: os lançamentos daquele lote saem e as datas voltam para Prontos para lançar. O que veio do extrato não é apagado.', 'recorrentes', 'desfazer engano automatico lote'],
  ['anuais', 'Como me preparo para IPVA, IPTU e matrícula?', 'Em Despesas do ano, inclua cada conta com o valor e o mês. O app monta o calendário dos próximos 12 meses e diz quanto guardar por mês para cada uma. Ele também procura no extrato as despesas do último ano.', 'anuais', 'ipva iptu matricula material escolar seguro anual ano licenciamento'],
  ['anuais-13', 'Posso usar o 13º para as despesas do ano?', 'Pode. Em Despesas do ano, use o botão Guardar em cada despesa para registrar quanto vai separar do 13º. O calendário passa a mostrar só o que ainda falta.', 'anuais', '13 decimo terceiro despesas ano guardar'],
  ['anuais-conta', 'Como transformo uma despesa do ano em conta a vencer?', 'Em Despesas do ano, use a opção de criar a conta a vencer na despesa. Ela entra em Contas a vencer, que avisa na Visão geral quando estiver perto do dia.', 'anuais', 'conta vencer lembrete despesa anual'],
  /* Reserva, metas e ferramentas */
  ['reserva-quanto', 'Quanto eu preciso ter de reserva de emergência?', 'Em Reserva e metas, o app calcula pelos seus gastos essenciais. A faixa mais citada é de 3 a 6 meses de gastos para quem tem carteira assinada e de 6 a 12 meses para autônomos e quem tem renda que varia.', 'metas', 'reserva emergencia quanto meses tamanho'],
  ['reserva-onde', 'Onde costuma ficar a reserva de emergência?', 'A reserva precisa estar disponível no dia em que você precisar e não pode perder valor de repente, por isso costuma ficar em aplicações de baixo risco com liquidez diária. Ações e fundos imobiliários não servem para ela. O app não indica produto: veja liquidez e FGC no glossário. ' + AVISO, 'metas', 'reserva guardar onde aplicar liquidez'],
  ['cofrinho', 'Como crio um cofrinho para uma viagem ou outro objetivo?', 'Em Reserva e metas, crie um cofrinho com o valor e a data. O app mostra quanto guardar por mês e por dia. Registre cada depósito para acompanhar quanto falta.', 'metas', 'cofrinho caixinha objetivo viagem sonho juntar meta'],
  ['metas-longo', 'Posso ter uma meta de investir em ações e fundos imobiliários?', 'Pode. Em Reserva e metas, as metas de longo prazo acompanham quanto você quer ter em ações, FIIs, ETFs e exterior, ou quanto quer receber de proventos por mês. Elas ficam separadas da reserva de emergência. ' + AVISO, 'metas', 'meta longo prazo acoes fii renda passiva'],
  ['semanas', 'Como funciona o desafio das 52 semanas?', 'Em Ferramentas, abra Desafio das 52 semanas e escolha a data, o valor base e a ordem. Toda semana você guarda um valor um pouco maior e toca na semana para marcar. Com base de R$ 1, são R$ 1.378 no fim do ano.', 'ferramentas', '52 semanas desafio guardar habito', { ferramenta: 'semanas' }],
  ['dividas', 'Tenho várias dívidas. Qual eu pago primeiro?', 'Em Ferramentas, o simulador de dívidas compara a bola de neve (começa pela menor) com a avalanche (começa pelos juros mais altos). Informe saldo, juros e parcela mínima de cada uma e quanto consegue pagar a mais.', 'ferramentas', 'divida dividas quitar pagar primeiro bola neve avalanche juros', { ferramenta: 'dividas' }],
  /* Cartões */
  ['cartoes', 'Como cadastro o meu cartão de crédito?', 'Em Cartões e parcelas, na aba Seus cartões, informe o nome, o dia do fechamento e o do vencimento. A Gaveta não precisa do número do cartão: nunca digite.', 'cartoes', 'cartao credito cadastrar fechamento vencimento', { aba: 'cartoes' }],
  ['melhor-dia', 'Qual é o melhor dia para comprar no cartão?', 'É o dia logo depois do fechamento da fatura: a compra só vence na fatura do mês seguinte. Com o dia do fechamento cadastrado, a Gaveta mostra o melhor dia de cada cartão.', 'cartoes', 'melhor dia comprar fechamento prazo', { aba: 'cartoes' }],
  ['parcelas-futuras', 'Quanto das próximas faturas já está comprometido?', 'A aba Parcelas, em Cartões e parcelas, soma as parcelas que ainda vão cair nos próximos 12 meses e compara com a sua renda. A Visão geral avisa quando elas passam da parte da receita que você escolher.', 'cartoes', 'parcelas comprometido faturas futuras limite', { aba: 'parcelas' }],
  ['avista', 'Vale mais pagar à vista com desconto ou parcelar?', 'Na aba À vista ou parcelado, em Cartões e parcelas, informe o preço à vista, o parcelado e o rendimento do dinheiro guardado. O app mostra qual sai mais barato e o desconto mínimo que compensa.', 'cartoes', 'vista parcelar desconto compensa vale pena', { aba: 'avista' }],
  ['cet-emprestimo', 'Como sei o custo real de um empréstimo?', 'Na aba Custo real (CET), em Cartões e parcelas, informe o valor, as tarifas e as parcelas. O app calcula a taxa que inclui juros, tarifas, seguros e IOF.', 'cartoes', 'emprestimo custo real cet taxa juros financiamento', { aba: 'cet' }],
  ['portabilidade', 'Vale a pena levar a minha dívida para outro banco?', 'Na aba Portabilidade, em Cartões e parcelas, compare as parcelas e os juros atuais com a proposta do outro banco. A portabilidade é um direito seu e não tem custo.', 'cartoes', 'portabilidade levar divida outro banco juros menores', { aba: 'portabilidade' }],
  /* Investimentos */
  ['carteira', 'Como trago os meus investimentos para a Gaveta?', 'Na Área do Investidor da B3, baixe o relatório de Posição em Excel e importe em Importar arquivos. O que não está na B3 entra pela tela Carteira, à mão ou pela planilha modelo.', 'carteira', 'investimentos carteira b3 posicao importar cadastrar'],
  ['perfil', 'Para que serve o perfil do investidor?', 'São 9 perguntas sobre objetivo, prazo e reação a perdas. O resultado diz quanto risco combina com você, e o app compara a sua carteira com o teto desse perfil. Refaça uma vez por ano.', 'perfil', 'perfil investidor suitability questionario risco'],
  ['fgc-aviso', 'O que quer dizer o aviso de FGC na carteira?', 'O FGC cobre até R$ 250 mil por CPF em cada instituição. O aviso aparece quando você tem mais que isso em CDB, LCI, LCA e similares num mesmo emissor. O cálculo é pelo nome do emissor; bancos do mesmo grupo dividem um único limite.', 'carteira', 'fgc garantia limite 250 mil aviso banco'],
  ['cotacoes', 'Como vejo as cotações das minhas ações?', 'Abra Cotações. Com um token grátis da brapi, o app mostra o preço e a variação do dia dos seus ativos, com pelo menos 15 minutos de atraso, e um gráfico de 3 meses. As moedas e as criptomoedas aparecem mesmo sem token, em qualquer espaço. Funciona nas finanças pessoais. ' + AVISO, 'cotacoes', 'cotacao cotacoes preco acoes bolsa dolar euro bitcoin grafico'],
  ['moedas-tempo-real', 'As moedas se atualizam em tempo real?', 'Quase. Em Cotações, as moedas vêm da AwesomeAPI, sem cadastro nem token, e se atualizam sozinhas a cada minuto enquanto a tela está aberta e o app está visível; a fonte renova o número no máximo a cada minuto, então não é tick a tick como numa mesa de câmbio. Em segundo plano, a atualização para. Dá para escolher as moedas em Escolher moedas.', 'cotacoes', 'tempo real ao vivo moedas libra iene peso atualiza sozinho minuto'],
  ['moedas-lista', 'Quais moedas o app mostra?', 'As 12 mais negociadas do mundo, pela pesquisa do BIS (o banco dos bancos centrais) de abril de 2025: dólar americano, euro, iene, libra, yuan, franco suíço, dólar australiano, dólar canadense, dólar de Hong Kong, dólar de Singapura, rupia indiana e won sul-coreano. Também tem o peso argentino. Por padrão aparecem dólar e euro; em Cotações, toque em Escolher moedas para marcar as outras. Quando a AwesomeAPI não tem o par direto em reais, o app calcula pelo dólar e mostra "calculado via dólar".', 'cotacoes', 'quais moedas lista escolher hong kong singapura rupia won yuan franco libra iene mais negociadas via dolar'],
  ['criptomoedas', 'Quais criptomoedas aparecem e de onde vem o preço?', 'Em Cotações, a folha Criptomoedas mostra as que você escolher entre as 12 maiores por valor de mercado na CoinGecko: Bitcoin, Ethereum, Tether, USD Coin, BNB, XRP, Solana, TRON, Zcash, Hyperliquid, LEO Token e USDS. Tether, USD Coin e USDS são stablecoins, que acompanham o dólar. O preço vem em reais e em dólar, com a variação das últimas 24 horas, e se atualiza a cada 10 minutos com a tela aberta. Por padrão aparecem Bitcoin e Ethereum. Criptomoedas são muito voláteis. ' + AVISO, 'cotacoes', 'cripto criptomoeda criptomoedas bitcoin ethereum solana xrp bnb tether usdt usdc stablecoin preco coingecko'],
  ['ptax', 'O que é a PTAX do Banco Central?', 'É a taxa de câmbio oficial do dia. O Banco Central consulta os bancos quatro vezes (perto das 10h, 11h, 12h e 13h) e publica a média depois da última consulta. Ela serve de referência em contratos, no imposto de renda e em algumas faturas de cartão. Em Cotações, a PTAX aparece ao lado da cotação comercial e é usada quando a AwesomeAPI não responde. O Banco Central publica PTAX só de algumas moedas: das que o app mostra, dólar, euro, libra, iene, dólar canadense, franco suíço e dólar australiano.', 'cotacoes', 'ptax banco central oficial taxa cambio media boletim fechamento'],
  ['moedas-conversor', 'Quanto dá em reais uma compra de 100 dólares?', 'Use o Conversor rápido em Cotações: digite o valor na moeda ou em reais e escolha a cotação comercial ou a PTAX. Ele aceita todas as moedas e criptomoedas que você escolheu. É uma conta de referência: no cartão internacional ou na casa de câmbio o valor é maior, porque entra a cotação de turismo ou a do banco (com spread) e o IOF de 3,5%. Para planejar uma viagem com IOF, use Viagens.', 'cotacoes', 'converter conversor reais dolar compra exterior quanto da valor cartao turismo spread iof'],
  ['token-brapi', 'O que é o token da brapi? É seguro?', 'É uma senha de acesso só para cotações, que você cria grátis no site da brapi. Ele fica guardado no seu cofre cifrado e só é enviado para a brapi, para pedir os preços. Sem ele, só aparecem PETR4, MGLU3, VALE3 e ITUB4.', 'cotacoes', 'token brapi seguro chave cotacoes'],
  ['proventos', 'Como registro os dividendos que recebi?', 'Em Proventos, importe o extrato de movimentação da Área do Investidor da B3 ou lance cada pagamento com a data, o código, o tipo e o valor recebido. O app mostra a renda por mês, por ativo e quando deve vir o próximo pagamento. ' + AVISO, 'proventos', 'dividendos dividendo jcp rendimento fii provento registrar receber'],
  ['renda-passiva', 'Quanto das minhas contas os proventos já pagam?', 'Em Proventos, a parte Quanto das contas a renda paga compara a média dos proventos com as contas mensais cadastradas em Contas a vencer. Os proventos variam, então use como referência, não como garantia.', 'proventos', 'renda passiva contas paga proventos'],
  ['ir-acoes', 'Preciso pagar imposto quando vendo ações?', 'Depende. Vendas de ações de até R$ 20 mil no mês têm o lucro isento; acima disso, o lucro paga 15% (20% em day trade e em fundos imobiliários). Em IR das ações, o app calcula o preço médio, o lucro de cada mês e o imposto. ' + AVISO, 'impostos', 'imposto ir vender acoes lucro isento 20 mil darf'],
  ['darf', 'Como emito o DARF?', 'O app calcula o valor, mas não gera a guia. Emita no ReVar (Meu Imposto de Renda, com a conta gov.br) ou no Sicalc Web, com o código 6015, e pague até o último dia útil do mês seguinte ao das vendas. Depois marque o mês como pago em IR das ações.', 'impostos', 'darf guia emitir pagar 6015 sicalc revar'],
  ['declaracao', 'O app ajuda na declaração do imposto de renda?', 'Ajuda a conferir. IR das ações traz o texto de bens e direitos e da renda variável mês a mês, e Proventos traz os valores do ano. Confira sempre com os informes da corretora e da B3.', 'impostos', 'declaracao imposto renda irpf informe bens direitos'],
  ['rendafixa', 'Como comparo CDB, LCI, LCA, Tesouro e poupança?', 'Em Renda fixa e CDI, na aba Comparar, use o mesmo valor e o mesmo prazo para todos. O app desconta imposto e taxas e mostra quanto sobra no bolso em cada um. ' + AVISO, 'rendafixa', 'comparar cdb lci lca tesouro poupanca rende mais renda fixa', { aba: 'comparar' }],
  ['ganhei-cdi', 'O meu investimento rendeu mais que o CDI?', 'Na aba Ganhei do CDI?, em Renda fixa e CDI, informe quanto aplicou, quando e quanto tem hoje. O app compara com o CDI do mesmo período. ' + AVISO, 'rendafixa', 'rendeu ganhei cdi comparar rendimento', { aba: 'cdi' }],
  ['taxas', 'De onde vêm as taxas Selic, CDI e IPCA do app?', 'Vêm do Banco Central. Se o app não conseguir falar com ele, usa os últimos valores guardados e avisa. Confira as taxas antes de decidir.', 'rendafixa', 'selic cdi ipca taxa banco central atualizada'],
  ['recomendacao', 'Em que eu devo investir?', 'A Gaveta não recomenda investimentos: ela mostra cálculos e explica os termos para você decidir com mais segurança. O perfil do investidor mostra quanto risco combina com você, e o glossário explica cada tipo de aplicação. Para uma recomendação, procure um profissional autorizado pela CVM. ' + AVISO, 'perfil', 'investir invisto onde investimento recomenda recomendacao indica aplicar'],
  /* Patrimônio, imóvel, salário */
  ['patrimonio', 'Como vejo quanto eu tenho no total?', 'Em Patrimônio, a Gaveta soma investimentos, dinheiro em conta e bens, menos as dívidas cadastradas no simulador de dívidas. Todo mês em que você abre a tela, ela tira uma foto, para mostrar a evolução.', 'patrimonio', 'patrimonio total tenho bens riqueza evolucao'],
  ['taxa-poupanca', 'Quanto da minha renda eu estou guardando?', 'Em Patrimônio, a taxa de poupança mostra a parte da renda que sobrou depois dos gastos em cada mês: (receitas − gastos) ÷ receitas. Dinheiro aplicado conta como guardado.', 'patrimonio', 'taxa poupanca guardando sobra porcentagem renda'],
  ['independencia', 'Quanto eu preciso juntar para viver de renda?', 'Em Independência financeira (em Ferramentas), informe o gasto mensal desejado, o que já tem e quanto aporta por mês. O app mostra a meta, em quanto tempo chega lá e quanto custa esperar, com premissas que você muda. ' + AVISO, 'independencia', 'viver renda aposentar aposentadoria independencia financeira fire'],
  ['sac-price', 'SAC ou Price: qual financiamento sai mais barato?', 'Em Imóvel, carro e grandes compras, a aba SAC ou Price calcula os dois sistemas com os números da proposta do banco e mostra quanto você economiza pagando um valor a mais.', 'imovel', 'sac price financiamento imovel casa apartamento parcela amortizar', { aba: 'sacprice' }],
  ['alugar-comprar', 'Vale mais a pena alugar ou comprar um imóvel?', 'A aba Alugar ou comprar, em Imóvel, carro e grandes compras, compara o patrimônio de quem compra com o de quem aluga e investe a diferença, com as suas premissas. A conta não decide por você: mude as premissas e veja o resultado.', 'imovel', 'alugar comprar imovel aluguel casa', { aba: 'alugar' }],
  ['consorcio', 'Consórcio compensa?', 'A aba Consórcio compara o custo total, a parcela e quando você recebe o bem no consórcio, no financiamento pelo Price e juntando o dinheiro numa aplicação.', 'imovel', 'consorcio carta credito contemplacao lance', { aba: 'consorcio' }],
  ['carro-app', 'Compensa ter carro ou usar aplicativo?', 'A aba Carro ou aplicativo calcula quanto custa ter um carro por mês e por km (perda de valor, seguro, imposto, combustível e rendimento perdido) e compara com as corridas.', 'imovel', 'carro aplicativo uber 99 corrida custo', { aba: 'carro' }],
  ['horas-trabalho', 'Quantas horas de trabalho custa uma compra?', 'A aba Horas de trabalho troca o preço de uma compra pelas horas e dias que você trabalha para pagar por ela.', 'imovel', 'horas trabalho custa compra preco tempo', { aba: 'horas' }],
  ['salario-liquido', 'Quanto vai cair do meu salário?', 'Em Salário, férias, 13º e rescisão, digite o salário bruto da carteira. O app desconta INSS, imposto de renda e outros descontos e mostra o líquido, explicando cada linha. Dá para usar o resultado como renda do plano do mês.', 'clt', 'salario liquido bruto holerite contracheque inss desconto clt', { aba: 'salario' }],
  ['ferias', 'Como calculo as minhas férias?', 'Na aba Férias, em Salário, férias, 13º e rescisão, informe o salário e os dias. O app soma o terço constitucional, desconta INSS e imposto e lembra que o dinheiro deve ser pago até 2 dias antes das férias.', 'clt', 'ferias terco abono calcular', { aba: 'ferias' }],
  ['decimo', 'Quando e quanto eu recebo de 13º salário?', 'A 1ª parcela vem até 30 de novembro, sem descontos, e a 2ª até 20 de dezembro, com o INSS e o imposto do 13º inteiro. Na aba 13º salário, o app calcula as duas.', 'clt', '13 decimo terceiro salario parcela novembro dezembro', { aba: 'decimo' }],
  ['rescisao', 'Quanto eu recebo se for demitido ou pedir demissão?', 'Na aba Rescisão, em Salário, férias, 13º e rescisão, escolha o tipo de saída e o aviso prévio. O app soma saldo de salário, férias, 13º proporcional e, quando cabe, a multa do FGTS. Convenção coletiva e casos especiais podem mudar os valores.', 'clt', 'rescisao demitido demissao demitir fgts multa aviso previo', { aba: 'rescisao' }],
  /* Dividir */
  ['dividir', 'Como divido as contas da casa com quem mora comigo?', 'Em Dividir despesas (em Ferramentas), inclua as pessoas e escolha a regra: meio a meio, proporcional à renda ou combinada. O app mostra quem pagou o quê e quem deve quanto a quem.', 'dividir', 'dividir casal republica familia contas casa rachar proporcional meio'],
  ['dividir-pix', 'Como gero o Pix para acertar as contas?', 'Em Dividir despesas, cada pessoa informa a própria chave Pix. Em Quem deve a quem, o app monta o Pix copia e cola e o QR Code de quem tem a receber.', 'dividir', 'pix acerto acertar qrcode chave copia cola'],
  /* Conta, segurança e dados */
  ['seguranca', 'Os meus dados estão seguros? Quem consegue ver?', 'Os dados são cifrados neste aparelho com AES-256 antes de serem gravados. Com a nuvem, o servidor guarda só o conteúdo cifrado, o seu e-mail e a data da última gravação. Ninguém abre os dados sem a sua senha ou a chave de recuperação, nem quem administra o app.', 'conta', 'seguro seguranca privacidade cifrado criptografia ver dados hacker'],
  ['esqueci-senha', 'Esqueci a senha. Como recupero?', 'Na tela de entrada, toque em Esqueci a senha e use a chave de recuperação para criar uma senha nova. Sem a chave, ninguém consegue abrir os dados: guarde-a fora do aparelho.', 'conta', 'esqueci senha recuperar perdi entrar'],
  ['trocar-senha', 'Como troco a senha?', 'Em Segurança e dados, toque em Trocar senha. Trocar a senha não afeta os seus dados.', 'conta', 'trocar mudar senha'],
  ['chave', 'O que é a chave de recuperação?', 'É a única forma de abrir os dados se você esquecer a senha. Ela aparece uma vez, quando a conta é criada. Em Segurança e dados dá para gerar outra; a anterior deixa de valer.', 'conta', 'chave recuperacao perdi gerar'],
  ['trancou', 'Por que o app trancou sozinho?', 'Por segurança, você continua conectado por 45 minutos, mesmo recarregando a página. Perto do fim, a Gaveta pergunta se você continua: toque em Continuar conectado para ganhar mais 45 minutos. Sem resposta, ela sai da conta e pede a senha. Ela nunca sai com uma alteração ainda sem salvar: antes, tenta gravar de novo.', 'conta', 'trancou tranca fechou sozinho saiu inatividade'],
  ['compartilhar-financas', 'Como compartilho as finanças com o meu parceiro ou parceira?', 'Com a nuvem ligada, abra Segurança e dados, crie um grupo, como Casa, e toque em Convidar. Envie o código por mensagem privada; ele vale por 7 dias e para uma pessoa. As suas finanças pessoais continuam separadas, e você troca entre elas no alto do menu.', 'conta', 'compartilhar grupo convite casal esposa marido parceiro familia juntos'],
  ['copia', 'Como faço uma cópia de segurança?', 'Em Segurança e dados, toque em Baixar cópia cifrada e guarde o arquivo fora do aparelho, como no e-mail ou no Google Drive. Quando o Google Drive está configurado, a Gaveta também pode guardar a cópia cifrada direto lá.', 'conta', 'copia backup seguranca salvar guardar drive'],
  ['restaurar', 'Como restauro uma cópia?', 'Em Segurança e dados, toque em Escolher cópia e selecione o arquivo. Use a senha que a conta tinha no dia da cópia. A cópia substitui tudo o que está no app.', 'conta', 'restaurar recuperar copia backup voltar'],
  ['local-nuvem', 'Qual a diferença entre o modo local e a nuvem?', 'No modo local, o cofre cifrado fica só neste navegador: limpar os dados do navegador apaga tudo, então faça cópias. Com a nuvem, o conteúdo cifrado fica no servidor, você entra em outros aparelhos com o mesmo e-mail e pode criar grupos compartilhados.', 'conta', 'local nuvem servidor diferenca navegador modo'],
  ['outro-aparelho', 'Como uso a Gaveta no celular e no computador?', 'Com a nuvem ligada, entre com o mesmo e-mail e senha nos dois. No modo local, os dados ficam só no navegador onde foram criados: para levar a outro, baixe a cópia cifrada e restaure lá.', 'conta', 'celular computador outro aparelho sincronizar dois notebook'],
  ['instalar', 'Como instalo a Gaveta no celular?', 'No Chrome do Android, abra o menu de três pontos e toque em Instalar app ou Adicionar à tela inicial. No iPhone, no Safari, toque em Compartilhar e em Adicionar à Tela de Início. Instalada, ela abre como um aplicativo, aparece no menu Compartilhar do Android e, na primeira abertura, oferece os avisos de contas.', 'conta', 'instalar aplicativo tela inicial icone android iphone baixar app'],
  ['csv', 'Consigo levar os meus lançamentos para o Excel?', 'Sim. Em Segurança e dados, toque em Baixar lançamentos em CSV (esse arquivo sai sem criptografia). Em Patrimônio, Copiar para planilha leva o resumo mês a mês.', 'conta', 'excel planilha exportar csv levar baixar'],
  ['excluir-conta', 'Como excluo a minha conta e os meus dados?', 'Em Segurança e dados, toque em Excluir conta, marque que já baixou uma cópia, digite APAGAR e confirme com a senha. Não há como desfazer, então baixe uma cópia antes se quiser guardar algo.', 'conta', 'excluir apagar conta dados deletar cancelar'],
  ['tema', 'Como deixo o app no modo escuro?', 'No menu, embaixo, use Aparência: Automático segue o celular, ou escolha Claro ou Escuro. A escolha fica só neste aparelho.', 'visao', 'escuro claro tema aparencia noturno cor'],
  ['relatorio', 'Como gero um relatório em PDF?', 'Abra Relatório e toque em Imprimir ou salvar PDF. Ele junta gastos, reserva, carteira e perfil e avisa o que falta para ficar completo.', 'relatorio', 'relatorio pdf imprimir resumo'],
  ['glossario', 'Onde vejo o que significa uma palavra, como CDI ou rotativo?', 'No Glossário, cada termo tem uma frase curta, uma explicação simples e um exemplo em reais. Nas telas, o botão i ao lado de uma palavra abre a explicação.', 'glossario', 'significado significa palavra termo glossario explicacao'],
  ['comecar', 'Por onde eu começo a usar a Gaveta?', 'Comece importando o extrato do banco: os gastos se separam sozinhos. Depois escolha um método no Planejamento do mês. A trilha Começar do zero, na Ajuda, mostra cada passo na própria tela.', 'tutorial', 'comecar inicio primeiro passo usar tutorial ajuda'],
  ['sem-internet', 'A Gaveta funciona sem internet?', 'Ela abre sem internet com a última versão baixada. No modo local, os dados ficam no aparelho e dá para usar sem conexão. Com a nuvem, é preciso internet para entrar e para salvar. Cotações e taxas do Banco Central também precisam de conexão.', 'conta', 'internet offline conexao rede wifi dados moveis'],
  ['chat-privacidade', 'As perguntas que eu faço aqui vão para algum lugar?', 'Não. As respostas vêm do próprio conteúdo da Gaveta e são procuradas no aparelho, sem internet e sem inteligência artificial. As perguntas não ficam guardadas: somem ao sair do app.', 'tutorial', 'pergunta chat privacidade enviada guardada ia inteligencia artificial'],
  ['bancos-onde', 'Onde baixo o extrato do meu banco?', 'Em Ferramentas, abra Como exportar do seu banco e busque o banco pelo nome ou apelido, como roxinho, bb ou cef. Cada banco mostra os formatos, os passos no app e no site, a fonte oficial e o botão Importar agora.', 'bancos', 'baixar extrato banco onde exportar nubank itau bradesco caixa santander inter c6 picpay'],
  ['bancos-formato', 'Qual formato de arquivo devo escolher no banco?', 'Prefira OFX: traz data, descrição e valor de cada linha sem nada para ajustar. Se não houver, use CSV ou Excel. PDF é o último recurso, porque nem todo PDF traz as linhas em texto; nesse caso, use Colar do banco.', 'bancos', 'formato ofx csv excel xlsx pdf money quicken qual escolher'],
  ['bancos-nao-achei', 'Meu banco não está na lista. E agora?', 'Procure no app ou no site do banco as palavras Extrato, Exportar, Salvar como, OFX, Money ou Quicken. O internet banking no computador costuma ter mais formatos. Sem arquivo, copie as linhas do extrato e use Colar do banco.', 'bancos', 'nao achei banco lista cooperativa outro banco sem arquivo'],
  ['pdf-senha', 'Minha fatura em PDF tem senha. Consigo importar?', 'Sim. Escolha o PDF em Importar arquivos e, quando o app pedir, digite a senha que o banco usa (muitos usam os primeiros dígitos do CPF). A senha serve só para abrir o arquivo neste aparelho e não é guardada.', 'importar', 'pdf senha protegido cpf fatura abrir bloqueado'],
  ['pdf-nao-leu', 'O app não achou nada no meu PDF. Por quê?', 'PDF que é foto ou digitalização não tem texto, e a Gaveta não faz reconhecimento de texto (OCR). Alguns bancos também montam o PDF de um jeito difícil de ler. Nesses casos, exporte em OFX ou CSV, que funcionam melhor.', 'importar', 'pdf nao leu vazio imagem digitalizado ocr nada encontrado'],
  ['pdf-conferir', 'O que o app ignora no PDF da fatura?', 'Totais, subtotais, saldo anterior, pagamento da fatura anterior e o resumo de encargos ficam de fora; IOF e anuidade entram como lançamentos. A prévia mostra a lista do que ficou de fora e avisa se a soma bate com o total da fatura.', 'importar', 'pdf total pagamento saldo iof anuidade ignorado conferir'],
  ['carro-consumo', 'Como vejo quanto meu carro faz por litro?', 'No Diário do carro (em Ferramentas), anote cada abastecimento com o km do hodômetro e marque quando encher o tanque. Do segundo tanque cheio em diante, o app mostra o consumo, o custo por km e um gráfico. Os abastecimentos parciais do meio entram na conta.', 'carro', 'consumo km litro carro moto gasolina abastecimento media', { aba: 'abast' }],
  ['carro-etanol', 'Etanol ou gasolina: qual compensa?', 'No Diário do carro, aba Abastecimentos, digite os preços do posto. O app aplica a regra dos 70% e, quando você já mediu o consumo com cada combustível, faz a conta pelo seu carro.', 'carro', 'etanol alcool gasolina compensa 70 flex', { aba: 'abast' }],
  ['carro-lembrete', 'Como lembrar da troca de óleo e do licenciamento?', 'No Diário do carro, aba Manutenção, anote o serviço e diga de quanto em quanto tempo ele se repete, por km ou por meses. A Visão geral avisa quando estiver perto.', 'carro', 'oleo troca revisao licenciamento lembrete manutencao pneu', { aba: 'manut' }],
  ['carro-custo', 'Quanto custa ter meu carro por mês?', 'Na aba Custos do Diário do carro, o app soma combustível, manutenção, seguro, IPVA, licenciamento, multas e a perda de valor estimada dos últimos 12 meses e mostra o total por mês e por km.', 'carro', 'custo carro mes ano ipva seguro depreciacao manter', { aba: 'custo' }],
  ['viagem-orcamento', 'Como faço o orçamento de uma viagem?', 'Em Ferramentas, abra Viagens e crie a viagem com as datas, as pessoas e a moeda. No orçamento, digite cada categoria no total, por dia ou por pessoa: o app multiplica pelos dias e pelas pessoas e mostra quanto guardar por mês até a ida.', 'viagem', 'viagem viajar ferias orcamento quanto guardar passagem hotel'],
  ['viagem-gastos', 'Preciso digitar de novo os gastos da viagem?', 'Não. Na viagem, a tela Viagens lista os lançamentos entre a ida e a volta para você marcar como da viagem. Gastos novos podem ser lançados lá mesmo, e o app avisa se o mesmo gasto já estiver nos lançamentos.', 'viagem', 'viagem gastos marcar lancar repetido duplicado'],
  ['viagem-iof', 'Quanto de IOF pago numa compra no exterior?', 'Hoje, 3,5% no cartão de crédito ou débito internacional, no pré-pago e na compra de moeda em espécie (Decreto 6.306/2007, art. 15-B). A tela Viagens soma o IOF ao converter o gasto. É uma estimativa: a alíquota muda por decreto e o banco usa a cotação dele.', 'viagem', 'iof exterior cartao internacional dolar euro compra fora viagem'],
  ['emp-transferencia', 'Por que o empréstimo fica em Transferência entre contas?', 'Empréstimo não é gasto nem receita: o dinheiro sai e depois volta. Em Transferência, ele fica fora dos gastos do mês, do planejamento e dos relatórios. Se ficasse como gasto, o mês pareceria mais caro; e a devolução pareceria um dinheiro novo.', 'emprestimos', 'emprestimo emprestei transferencia gasto receita categoria quem me deve'],
  ['emp-do-pix', 'Já fiz o Pix do empréstimo. Preciso lançar de novo?', 'Não. Em Quem me deve, na parte Isso foi um empréstimo?, toque no Pix que já está nos lançamentos. O registro nasce com o valor e a data dele, e os dois ficam ligados.', 'emprestimos', 'pix enviado emprestimo lancar duas vezes ligar lancamento'],
  ['emp-lembrar', 'Como lembro alguém sem constrangimento?', 'Toque em Lembrar no nome da pessoa. O app monta uma mensagem curta e educada, que você pode mudar, e pode incluir o Pix copia e cola da sua chave. Nada é enviado sozinho: você escolhe o app e confere antes.', 'emprestimos', 'cobrar lembrar mensagem educada pix whatsapp quem me deve'],
  ['dup-como', 'Como a Gaveta evita lançamento repetido?', 'Antes de gravar qualquer lançamento, venha do extrato, digitado, falado, colado ou automático, o app compara valor, data, horário e descrição. Se parecer o mesmo, mostra os dois lado a lado e pergunta: manter só um ou manter os dois. Nada é apagado sem perguntar, e os apagados ficam em Revisar duplicados para devolver.', 'duplicados', 'duplicado repetido duas vezes mesmo lancamento igual dobrado'],
  ['dup-revisar', 'Onde reviso possíveis duplicados que já estão no app?', 'Em Lançamentos, toque em Revisar duplicados (aparece quando há pares parecidos), ou abra pela Visão geral ou em Ferramentas. Para cada par, escolha qual fica ou diga que são diferentes.', 'duplicados', 'revisar duplicados pares parecidos apagar devolver lixeira'],
  ['dup-horario', 'Por que o app pergunta o horário da compra?', 'Com o horário, dá para saber se dois gastos iguais no mesmo dia são o mesmo (até 30 minutos de diferença) ou compras diferentes. Se você não lembra a hora exata, deixe aproximada: o app pergunta antes de juntar.', 'duplicados', 'horario hora compra perguntar voz falar quando'],
  ['fech-o-que', 'O que é o fechamento do mês?', 'No começo de cada mês, a Gaveta mostra um resumo curto do mês que passou: quanto entrou, quanto saiu, onde estourou e quanto foi guardado, com sugestões de ajuste para o mês seguinte. Nada muda no plano sem você confirmar.', 'fechamento', 'fechamento mes resumo dia primeiro estourou sobrou ajuste'],
  ['trava-digital', 'Dá para trancar a Gaveta com a digital?', 'Sim. Em Segurança e dados, abra Trava com digital: crie um PIN de 6 números e, se o aparelho tiver, cadastre a digital ou o rosto. A tela tranca quando você sai do app. Onde o aparelho permite, também dá para entrar com a digital sem digitar a senha.', 'trava', 'trava digital biometria rosto pin bloquear trancar senha'],
  ['notif-como', 'A Gaveta avisa no celular quando uma conta vai vencer?', 'Sim. Ao abrir a Gaveta instalada pela primeira vez, aparece o cartão Quer receber avisos de contas e do resumo do mês?: toque em Ativar avisos e permita. Também dá para ligar em Conta > Notificações, onde você escolhe o horário e o que avisar. O texto do aviso vai cifrado: o servidor não vê valores nem nomes.', 'notificacoes', 'notificacao aviso celular conta vencer lembrete push alerta ativar'],
  ['notif-instalar', 'Instalei a Gaveta. Como passo a receber avisos com o app fechado?', 'Abra a Gaveta pelo ícone e entre. Depois da apresentação, aparece o cartão de avisos com um exemplo: toque em Ativar avisos e permita no aviso do navegador. A permissão só é pedida quando você toca. Se escolheu Agora não, o cartão volta uma vez, 14 dias depois, ou ative quando quiser em Conta > Notificações.', 'notificacoes', 'instalar instalei app icone tela inicial ativar avisos permitir notificacao fechado'],
  ['notif-espera', 'O app disse que os avisos com o app fechado ainda vão ficar disponíveis. O que faço?', 'Nada. Enquanto a Gaveta termina de configurar o servidor de avisos, os avisos do dia aparecem quando você abre o app. Quando o servidor ficar pronto, o aparelho em que você tocou em Ativar avisos se inscreve sozinho, na próxima vez que você abrir a Gaveta, sem perguntar de novo.', 'notificacoes', 'servidor avisos configurar disponivel espera fechado ainda nao chegam'],
  ['notif-configurar', 'Como quem administra a Gaveta liga o servidor de avisos?', 'Pelo assistente em minhagaveta.github.io/#config-avisos, num navegador e uma vez só: rodar no SQL Editor do Supabase o SQL que ele mostra, criar a função enviar-avisos pelo editor com o código que ele mostra (com o Verify JWT desligado) e tocar em Testar agora. Ninguém copia senha, chave ou segredo: o segredo do agendamento é sorteado pelo banco e as chaves dos avisos são criadas e guardadas pela própria função.', 'notificacoes', 'administrar administrador configurar servidor avisos supabase sql funcao chave segredo vapid secrets'],
  ['notif-iphone', 'Os avisos funcionam no iPhone?', 'Sim, no iOS 16.4 ou mais novo e só com a Gaveta na Tela de Início: no Safari, toque em Compartilhar, depois em Adicionar à Tela de Início, abra a Gaveta pelo ícone novo e toque em Ativar avisos. Aberta só no Safari, sem adicionar, o iPhone não deixa mandar avisos.', 'notificacoes', 'iphone ipad ios safari tela de inicio avisos notificacao apple'],
  ['privacidade', 'Quem vê os meus dados?', 'Só você. Lançamentos, carteira e planos são cifrados no aparelho; o servidor guarda só o conteúdo cifrado, o e-mail e dados técnicos. Veja Privacidade e termos.', 'legal', 'privacidade lgpd dados quem ve servidor termos'],
  ['termos', 'Onde leio os termos de uso e a política de privacidade?', 'Na área Conta, abra Privacidade e termos: tem um resumo, a versão que você aceitou e os links para os documentos completos.', 'legal', 'termos politica privacidade lgpd aceite versao'],
  ['fonte-cotacoes', 'De onde vêm as cotações?', 'Ações e FIIs da brapi.dev, com atraso de pelo menos 15 minutos; dólar, euro e outras moedas da AwesomeAPI (atualizadas a cada minuto); a PTAX, a taxa de câmbio oficial, do Banco Central; as criptomoedas da CoinGecko (Powered by CoinGecko); Selic, CDI e IPCA do Banco Central. ' + AVISO, 'legal', 'fonte cotacao atraso brapi coingecko awesomeapi banco central ptax'],
];
export const FAQ = F.map(([id, p, r, tela, chaves, params]) => ({ id, p, r, tela, chaves: chaves || '', params: params || {} }));

/** Perguntas de exemplo do botão de dúvidas, ligadas à tela aberta. Telas sem lista usam as perguntas frequentes da própria tela. */
const PERGUNTAS_TELA = {
  importar: ['Como importo o extrato da conta?', 'Minha fatura em PDF tem senha. Consigo importar?', 'Quais arquivos a Gaveta aceita? Aceita PDF?'],
  visao: ['Por onde eu começo a usar a Gaveta?', 'Como vejo outro mês?', 'Como lanço falando?'],
  lancamentos: ['O que são os lançamentos em amarelo, para revisar?', 'Como acho um lançamento antigo?', 'Apareceu um lançamento repetido ou duplicado. O que eu faço?'],
  ferramentas: ['Tenho várias dívidas. Qual eu pago primeiro?', 'Como funciona o desafio das 52 semanas?', 'Como divido as contas da casa com quem mora comigo?'],
  tutorial: ['Por onde eu começo a usar a Gaveta?', 'As perguntas que eu faço aqui vão para algum lugar?', 'Onde vejo o que significa uma palavra, como CDI ou rotativo?'],
  glossario: ['O que é CDI?', 'O que é reserva de emergência?', 'O que é DARF?'],
};
export function perguntasDaTela(tela) {
  if (PERGUNTAS_TELA[tela]) return PERGUNTAS_TELA[tela];
  const l = F.filter(f => f[3] === tela).map(f => f[1]).slice(0, 3);
  return l.length >= 2 ? l : EXEMPLOS.slice(0, 3);
}

/** Perguntas de exemplo, clicáveis no começo do chat. */
export const EXEMPLOS = ['Como eu importo a fatura do Nubank?', 'O que é CDI?', 'Por que meu saldo está negativo?', 'Como lanço uma compra pelo SMS do banco?', 'Quanto preciso de reserva de emergência?', 'Como divido as contas da casa?'];

/* ---------- Busca local ---------- */
export const semAcento = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const PARADA = new Set(('a o as os e de da do das dos em no na nos nas num numa um uma uns umas para pra pro por pelo pela pelos pelas com sem que se eu me mim meu minha meus minhas seu sua seus suas te voce voces ele ela eles elas '
  + 'isso isto esse essa este esta aquilo aqui ai la ja tem ter tenho ha ao aos mais mas ou como qual quais quando onde porque quem quero queria gostaria posso pode podem consigo fazer faco faz '
   + 'funciona funcionar funcione funcionam eh sao foi ser estar estou ta to nao sim muito tambem so dar coisa coisas oi ola bom boa dia tarde noite favor obrigado sobre algum alguma vou vai entao').split(' '));
// Frases que viram uma palavra só, antes de separar as palavras.
const FRASES = [['codigo de barras', 'boleto'], ['qr code', 'qrcode'], ['todo mes', 'recorrente'], ['toda semana', 'recorrente'], ['renda fixa', 'rendafixa'], ['imposto de renda', 'imposto declaracao'],
  ['viver de renda', 'independencia'], ['cartao de credito', 'cartao'], ['tela inicial', 'instalar'], ['modo escuro', 'tema'], ['banco do brasil', 'banco'], ['mercado pago', 'banco'],
  ['reserva de emergencia', 'reserva'], ['centro de custo', 'centro'], ['centros de custo', 'centro'], ['contas a vencer', 'vencimento'], ['dividir as contas', 'dividir'], ['contas da casa', 'dividir'],
  ['pix copia e cola', 'pix'], ['copia e cola', 'pix'], ['13o', 'decimo'], ['13 salario', 'decimo'], ['decimo terceiro', 'decimo'], ['day trade', 'daytrade'], ['vale a pena', 'compensa'], ['o que significa', 'oquee'], ['o que e', 'oquee'], ['o que sao', 'oquee']];
// Sinônimos: a palavra continua valendo e ganha também o termo comum.
const SIN = {
  importar: 'importo importar importa importei importacao importando subir subo carregar carrego trazer trago puxar puxo upload',
  arquivo: 'arquivo ofx qfx csv xls xlsx excel planilha pdf',
  banco: 'banco nubank nu itau bradesco santander caixa inter c6 bb sicoob sicredi picpay neon next original pan btg xp rico',
  gasto: 'gasto gastei gastar gasta despesa compra comprei',
  lancar: 'lancar lanco lancei lanca lancamento registrar registro anotar anoto adicionar adiciono incluir incluo inserir colocar coloco botar',
  voz: 'voz falar falando falo fala microfone ditar audio',
  colar: 'colar colo copiar copio sms notificacao mensagem comprovante',
  backup: 'backup copia restaurar restauro drive',
  boleto: 'boleto qrcode leitor',
  recorrente: 'recorrente automatico automatica repetir repete repetindo fixo assinatura mensalidade',
  anual: 'anual ipva iptu matricula licenciamento anuidade',
  imovel: 'imovel apartamento financiamento financiar sac price amortizar amortizacao',
  salario: 'salario holerite contracheque liquido bruto clt',
  decimo: 'decimo',
  rescisao: 'rescisao demitido demissao demitir',
  cotacao: 'cotacao preco dolar euro bitcoin ethereum cripto brapi ibovespa grafico',
  meta: 'meta cofrinho caixinha objetivo sonho viagem',
  guardar: 'guardar guardo poupar poupo economizar economizo juntar junto separar',
  reserva: 'reserva emergencia imprevisto colchao',
  provento: 'provento dividendo jcp rendimento',
  imposto: 'imposto ir darf leao irpf tributo',
  declaracao: 'declaracao declarar informe',
  rendafixa: 'cdb lci lca tesouro poupanca selic cdi rendafixa',
  patrimonio: 'patrimonio riqueza bens',
  independencia: 'independencia aposentar aposentadoria aposento fire',
  dividir: 'dividir divido divisao dividida rachar racha republica',
  compartilhar: 'compartilhar compartilho compartilhamento grupo convite convidar parceiro parceira esposa marido namorado namorada conjuge familia casal',
  seguranca: 'seguranca privacidade cifrado cifrada criptografia criptografado hacker vazamento protegido',
  senha: 'senha',
  nuvem: 'nuvem local servidor sincronizar sincroniza',
  aparelho: 'aparelho celular computador notebook tablet pc',
  instalar: 'instalar instalo instalacao aplicativo icone',
  negativo: 'negativo negativa vermelho deficit faltou',
  sobra: 'sobra sobrou sobrar sobrando',
  investir: 'investir invisto investimento aplicar aplico aplicacao investidor',
  vencimento: 'vencimento vencer vence vencida atrasada atrasado lembrete lembrar avisar aviso alerta notificar',
  tutorial: 'tutorial comecar comeco inicio trilha',
  glossario: 'glossario significado significa palavra termo',
  excluir: 'excluir apagar deletar remover',
  editar: 'editar alterar mudar corrigir trocar',
  relatorio: 'relatorio pdf imprimir',
  tema: 'tema escuro aparencia noturno',
  perfil: 'perfil suitability questionario',
  carteira: 'carteira b3 posicao',
  centro: 'centro categoria',
  revisar: 'revisar revisao amarelo',
  duplicado: 'duplicado duplicar duplicou repetido dobrado',
  parcela: 'parcela parcelado parcelada parcelar prestacao',
  cartao: 'cartao fatura',
  dividas: 'divida emprestimo quitar',
};
const FIXOS = new Set(FRASES.flatMap(([, b]) => b.split(' ')));
const MAPA = new Map(); for (const [k, ws] of Object.entries(SIN)) for (const w of ws.split(' ')) { if (!MAPA.has(w)) MAPA.set(w, []); MAPA.get(w).push('~' + k); }
const plural = w => w.length <= 3 ? w : w.replace(/(oes|aes|aos)$/, 'ao').replace(/ais$/, 'al').replace(/eis$/, 'el').replace(/ns$/, 'm').replace(/(r|z|s)es$/, '$1').replace(/([^s])s$/, '$1');
const SUF = ['ando', 'endo', 'indo', 'amos', 'emos', 'imos', 'aram', 'eram', 'ar', 'er', 'ir', 'ei', 'ou', 'ia', 'o', 'a', 'e', 'i'];
// Palavras parecidas com sentidos diferentes (rende × renda).
const EXCECAO = { rende: 'rendim', rendeu: 'rendim', render: 'rendim', rendem: 'rendim', rendimento: 'rendim', rendimentos: 'rendim', rendendo: 'rendim' };
/** Raiz curta da palavra: tira o plural e a terminação do verbo e fica com até 6 letras. "importo" e "importar" dão "import". */
export function raiz(w) {
  if (EXCECAO[w]) return EXCECAO[w];
  w = plural(w); if (w.length <= 4 || /\d/.test(w)) return w;
  for (const s of SUF) if (w.endsWith(s) && w.length - s.length >= 3) { w = w.slice(0, -s.length); break; }
  return w.slice(0, 6);
}
/** Palavras da busca: sem acento, sem palavras vazias, com raiz e sinônimos. Devolve uma lista sem repetição. */
export function termos(texto) {
  let t = ' ' + semAcento(texto).replace(/[^a-z0-9]+/g, ' ') + ' ';
  for (const [a, b] of FRASES) t = t.split(' ' + a + ' ').join(' ' + b + ' ');
  const out = new Set();
  for (const w of t.split(' ')) {
    if (!w || PARADA.has(w) || (w.length < 2 && !/\d/.test(w))) continue;
    out.add(FIXOS.has(w) ? w : raiz(w)); for (const s of MAPA.get(w) || MAPA.get(plural(w)) || []) out.add(s);
  }
  return [...out];
}
/** É pedido de recomendação de investimento? O app nunca recomenda: responde com o que pode mostrar. */
export function pedeRecomendacao(texto) {
  const t = semAcento(texto).replace(/[^a-z0-9]+/g, ' ');
  const ativo = '(investir|invisto|investimento|investimentos|aplicar|aplico|acao|acoes|fii|fiis|fundo|fundos|cdb|lci|lca|tesouro|cripto|bitcoin|etf|corretora|dinheiro)';
  return new RegExp(`\\b(em que|onde|qual|quais|o que|que)\\b.*\\b(devo|deveria|vale|compensa|melhor|recomenda|indica|sugere)\\b.*\\b${ativo}\\b`).test(t)
    || new RegExp(`\\b(devo|deveria|recomenda|recomendam|indica|indicam|sugere|sugerem)\\b.*\\b${ativo}\\b`).test(t)
    || new RegExp(`\\b(melhor|melhores)\\b (investimento|investimentos|acao|acoes|fii|fiis|fundo|fundos|cdb|aplicacao|corretora|cripto)\\b`).test(t)
    || /\b(em que|onde) (eu )?(invisto|investir|aplico|aplicar)\b/.test(t)
    || new RegExp(`\\b(vale a pena|compensa) (investir|aplicar)\\b|\\b(vale a pena|compensa) comprar ${ativo}`).test(t)
    || /\b(que|qual|quais) (acao|acoes|fii|fiis|cripto) (comprar|compro|vender|vendo)\b/.test(t);
}

/** Palavras do texto, sem acento e sem palavras vazias (sem raiz nem sinônimos). Usada também pela busca geral. */
export const palavras = texto => semAcento(texto).replace(/[^a-z0-9]+/g, ' ').split(' ').filter(w => w && !PARADA.has(w) && (w.length >= 2 || /\d/.test(w)));
export const ehParada = w => PARADA.has(semAcento(w));

const PESO = { titulo: 3, chaves: 2, texto: 1 };
/** Monta o índice com o glossário, os guias, as perguntas frequentes e as trilhas. As fontes chegam por parâmetro para o -calc ficar puro. */
export function montarIndice({ verbetes = [], guias = [], apelidos = {}, faq = FAQ, trilhas = TRILHAS, comoUsar = [] } = {}) {
  const docs = [], ap = {}; for (const [a, b] of Object.entries(apelidos)) (ap[b] ||= []).push(a.replace(/-/g, ' '));
  for (const f of faq) docs.push({ tipo: 'faq', id: f.id, titulo: f.p, texto: f.r, tela: f.tela, params: f.params, campos: { titulo: f.p, chaves: f.chaves, texto: f.r } });
  for (const v of verbetes) docs.push({ tipo: 'verbete', id: v.id, titulo: v.nome, texto: v.frase, simples: v.simples, exemplo: v.exemplo, invest: v.invest, tela: 'glossario', params: { termo: v.id },
    campos: { titulo: v.nome + ' ' + v.id.replace(/-/g, ' '), chaves: (ap[v.id] || []).join(' '), texto: [v.frase, v.simples].join(' ') } });
  guias.forEach((g, i) => docs.push({ tipo: 'guia', id: `${g.tela}-${i}`, titulo: g.nome, texto: g.oque, praque: g.praque, passos: g.passos, termos: g.termos, tela: g.tela, params: g.params || {},
    campos: { titulo: g.nome, chaves: g.tela, texto: [g.oque, g.praque, ...g.passos].join(' ') } }));
  for (const t of trilhas) docs.push({ tipo: 'trilha', id: t.id, titulo: `Trilha: ${t.nome}`, texto: t.resumo, tela: 'tutorial', params: { trilha: t.id },
    campos: { titulo: t.nome, chaves: 'tutorial trilha passo a passo', texto: [t.resumo, ...t.passos.map(p => p.titulo)].join(' ') } });
  // Assuntos de "Como usar" (só na busca única da Ajuda; o chat não os recebe).
  for (const c of comoUsar) docs.push({ tipo: 'comousar', id: c.id, titulo: c.titulo, texto: c.itens[0] || '', itens: c.itens, tela: 'tutorial', params: { modo: 'comousar', assunto: c.id },
    campos: { titulo: c.titulo, chaves: 'como usar', texto: c.itens.join(' ') } });
  const df = new Map();
  for (const d of docs) {
    d.tok = {}; for (const k of Object.keys(PESO)) d.tok[k] = new Set(termos(d.campos[k]));
    for (const t of new Set([...d.tok.titulo, ...d.tok.chaves, ...d.tok.texto])) df.set(t, (df.get(t) || 0) + 1);
    d.nomeTok = d.tipo === 'verbete' ? termos(d.titulo) : null; delete d.campos;
  }
  return { docs, df, n: docs.length };
}
const BONUS = { faq: 1.15, verbete: 1, guia: 0.95, trilha: 0.8, comousar: 0.9 };
/** Procura a pergunta no índice. Devolve { tipo: 'vazio' | 'recomendacao' | 'resposta' | 'sem-resultado', melhor, outros, sugestoes }. */
export function responder(pergunta, indice) {
  const q = String(pergunta ?? '').slice(0, 300), ts = termos(q), defin = ts.includes('oquee');
  const consulta = ts.filter(t => t !== 'oquee');
  if (!consulta.length) return { tipo: 'vazio', melhor: null, outros: [], sugestoes: [] };
  if (pedeRecomendacao(q)) return { tipo: 'recomendacao', melhor: indice.docs.find(d => d.tipo === 'faq' && d.id === 'recomendacao') || null, outros: [], sugestoes: [] };
  const notas = ranquear(consulta, defin, indice);
  const top = notas[0], bom = top && top.cobre >= 0.45 && top.nota >= 4;
  const outros = notas.slice(1).filter(x => x.nota >= top?.nota * 0.45 && x.d.titulo !== top.d.titulo).slice(0, 3).map(x => x.d);
  if (bom) return { tipo: 'resposta', melhor: top.d, outros, sugestoes: [], confianca: Math.min(1, top.cobre) };
  return { tipo: 'sem-resultado', melhor: null, outros: [], sugestoes: notas.slice(0, 4).map(x => x.d) };
}
/** Todas as respostas com nota, da melhor para a pior: [{ d, nota, cobre }]. Usada pelo chat e pela busca geral. */
export function notas(pergunta, indice) {
  const ts = termos(String(pergunta ?? '').slice(0, 300)), consulta = ts.filter(t => t !== 'oquee');
  return consulta.length ? ranquear(consulta, ts.includes('oquee'), indice) : [];
}
/** Identificador curto de um assunto de "Como usar", a partir do nome. */
export const idAssunto = nome => semAcento(nome).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
/** Assuntos de "Como usar" ([nome, itens]) no formato do índice. */
export const assuntosComoUsar = lista => (Array.isArray(lista) ? lista : []).filter(x => Array.isArray(x) && typeof x[0] === 'string' && Array.isArray(x[1]))
  .map(([titulo, itens]) => ({ id: idAssunto(titulo), titulo, itens: itens.map(String) }));
/**
 * Busca única da Ajuda: tudo do índice (trilhas, perguntas, glossário, guias e Como usar) numa lista só, da mais para a menos relevante.
 * A última palavra pode estar pela metade (a busca roda enquanto a pessoa digita). Devolve [{ d, nota }].
 */
export function buscarTudo(pergunta, indice, max = 12) {
  const q = String(pergunta ?? '').slice(0, 300), ts = termos(q), defin = ts.includes('oquee'), consulta = ts.filter(t => t !== 'oquee');
  if (!consulta.length) return [];
  const melhor = new Map(), junta = lista => { for (const x of lista) { const a = melhor.get(x.d); if (!a || x.nota > a.nota) melhor.set(x.d, x); } };
  junta(ranquear(consulta, defin, indice));
  const ws = palavras(q), ult = ws[ws.length - 1];
  if (ult && ult.length >= 3 && !/\d/.test(ult) && !indice.df.has(raiz(ult))) {
    const tira = new Set([raiz(ult), ...(MAPA.get(ult) || [])]), resto = consulta.filter(t => !tira.has(t)), pre = ult.slice(0, 6);
    const cands = [...indice.df.keys()].filter(t => t[0] !== '~' && t !== pre && t.startsWith(pre)).sort((a, b) => indice.df.get(b) - indice.df.get(a) || a.localeCompare(b)).slice(0, 4);
    for (const c of cands) junta(ranquear([...resto, c], defin, indice).map(x => ({ ...x, nota: x.nota * 0.9 })));
  }
  let r = [...melhor.values()].sort((a, b) => b.nota - a.nota || a.d.titulo.localeCompare(b.d.titulo));
  if (pedeRecomendacao(q)) { const rec = indice.docs.find(d => d.tipo === 'faq' && d.id === 'recomendacao'); if (rec) r = [{ d: rec, nota: Infinity }, ...r.filter(x => x.d !== rec)]; }
  const topo = r.find(x => x.nota !== Infinity)?.nota || 0, fica = r.filter(x => x.nota >= topo * 0.2).slice(0, max);
  // Mistura de verdade: o melhor de cada tipo (trilha, pergunta, glossário, guia, Como usar) entra se tiver alguma relação com a busca.
  for (const tipo of Object.keys(BONUS)) { if (fica.some(x => x.d.tipo === tipo)) continue; const m = r.find(x => x.d.tipo === tipo && x.nota >= topo * 0.1); if (m) fica.push(m); }
  return fica.sort((a, b) => b.nota - a.nota || a.d.titulo.localeCompare(b.d.titulo)).slice(0, max + 3).map(({ d, nota }) => ({ d, nota }));
}
function ranquear(consulta, defin, indice) {
  const idf = t => Math.log(1 + indice.n / (indice.df.get(t) || 0.5)), massa = consulta.reduce((a, t) => a + idf(t) * (t[0] === '~' ? 0.6 : 1), 0);
  return indice.docs.map(d => {
    let s = 0, achou = 0;
    for (const t of consulta) {
      const w = d.tok.titulo.has(t) ? PESO.titulo : d.tok.chaves.has(t) ? PESO.chaves : d.tok.texto.has(t) ? PESO.texto : 0;
      if (!w) continue; const peso = idf(t) * (t[0] === '~' ? 0.6 : 1); s += peso * w; achou += peso;
    }
    const cobre = massa ? achou / massa : 0;
    let nota = s * (0.4 + cobre) * BONUS[d.tipo];
    if (d.tipo === 'verbete' && d.nomeTok.length && d.nomeTok.filter(t => t[0] !== '~').every(t => consulta.includes(t))) nota *= defin ? 2.2 : 1.5;
    else if (d.tipo === 'verbete' && defin) nota *= 1.2;
    return { d, nota, cobre };
  }).filter(x => x.nota > 0).sort((a, b) => b.nota - a.nota || a.d.titulo.localeCompare(b.d.titulo));
}
/** Chave estável de uma resposta, para os votos de "Isso ajudou?". */
export const chaveDoc = d => `${d.tipo}:${String(d.id).toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 60)}`;
