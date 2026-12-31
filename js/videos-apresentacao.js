// Vídeo de apresentação da Gaveta: ilustrações do próprio app e texto grande, sem capturas de tela.
// Narração = legenda. Frases curtas: a voz do celular lê melhor assim.
export const APRESENTACAO = {
  id: 'apresentacao',
  tipo: 'apresentacao',
  titulo: 'Conheça a Gaveta',
  resumo: 'Um passeio rápido pelo app: as áreas, o que dá para fazer e como começar.',
  cenas: [
    { img: 'icon.svg', alt: 'Logo da Gaveta: uma gaveta aberta com uma moeda', grande: 'Gaveta',
      texto: 'Esta é a Gaveta. Um lugar para organizar o seu dinheiro, com cada coisa no seu lugar.' },
    { ilu: 'ferramentas', grande: 'Seis áreas',
      texto: 'O app tem seis áreas. Início, Dinheiro, Planejar, Investir, Renda e IR, e Ajuda e conta.' },
    { ilu: 'patrimonio', grande: 'Início', abrir: ['visao'],
      texto: 'No Início, você vê o mês num relance. Quanto entrou, quanto saiu e o saldo previsto até o salário.' },
    { ilu: 'importar', grande: 'Trazer do banco', abrir: ['trazer'],
      texto: 'Não precisa digitar tudo. Cole o SMS do banco, o código do boleto ou o Pix. Ou envie o extrato.' },
    { ilu: 'contas', grande: 'Contas e automáticos', abrir: ['compromissos'],
      texto: 'Em Dinheiro ficam as contas a vencer, o que se repete todo mês e os cartões. Tudo numa lista só.' },
    { ilu: 'metas', grande: 'Planejar e metas', abrir: ['metas'],
      texto: 'Em Planejar, você decide para onde vai o dinheiro do mês. E guarda em caixinhas, como a reserva e a viagem.' },
    { ilu: 'cotacoes', grande: 'Investir · Renda e IR', abrir: ['carteira'],
      texto: 'Em Investir ficam a carteira, as cotações e os simuladores. Em Renda e IR, o salário e o imposto de renda.' },
    { ilu: 'notificacoes', grande: 'Avisos', abrir: ['seguranca', { modo: 'avisos' }],
      texto: 'Ligue os avisos e a Gaveta lembra você das contas antes do vencimento.' },
    { ilu: 'conta', grande: 'Cifrado no seu aparelho',
      texto: 'Seus dados são trancados neste aparelho com a sua senha, antes de serem gravados. Nem nós conseguimos ler.' },
    { ilu: 'tutorial', grande: 'Ajuda e conta', abrir: ['tutorial'],
      texto: 'Ficou com dúvida? Em Ajuda e conta há trilhas, um glossário e outros vídeos curtos.' },
    { ilu: 'lancamentos', grande: 'Como começar',
      texto: 'Para começar, crie a sua conta e marque o que faz parte da sua vida. Depois traga o extrato do banco. Pronto.' },
  ],
};
export const VIDEOS = [APRESENTACAO];
