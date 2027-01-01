// Vídeo de apresentação da Gaveta: curto e direto, com telas reais do app (capturas dos tutoriais) e uma frase por ideia.
// Narração = legenda. Frases curtas: a voz do celular lê melhor assim.
export const APRESENTACAO = {
  id: 'apresentacao',
  tipo: 'apresentacao',
  titulo: 'Conheça a Gaveta',
  resumo: 'Em meio minuto, o que a Gaveta faz pelo seu dinheiro.',
  cenas: [
    { img: 'icon.svg', alt: 'Logo da Gaveta: uma gaveta aberta com uma moeda', grande: 'Pra onde foi o dinheiro?',
      texto: 'O mês acabou e o dinheiro sumiu? A Gaveta mostra pra onde ele foi.' },
    { img: 'img/videos/tut-inicio-7.jpg', alt: 'Visão geral com quanto sobrou no mês', abrir: ['visao'],
      texto: 'Abriu o app, viu quanto sobrou no mês.' },
    { img: 'img/videos/tut-trazer-2.jpg', alt: 'Campo para colar o SMS do banco', abrir: ['trazer'],
      texto: 'Chegou o SMS do banco? Cole aqui. A Gaveta lança pra você.' },
    { img: 'img/videos/tut-contas-5.jpg', alt: 'Contas que vencem nos próximos dias', abrir: ['compromissos'],
      texto: 'As contas aparecem antes de vencer. Com aviso no celular.' },
    { img: 'img/videos/tut-plano-6.jpg', alt: 'Quanto ainda cabe no mês', abrir: ['plano'],
      texto: 'E você sabe quanto ainda pode gastar até o fim do mês.' },
    { img: 'img/videos/tut-metas-1.jpg', alt: 'Reserva de emergência e metas', abrir: ['metas'],
      texto: 'Guarde em caixinhas. Reserva, viagem, o que você quiser.' },
    { ilu: 'conta', grande: 'Só você vê',
      texto: 'Tudo trancado com a sua senha. Nem a gente consegue ler.' },
    { img: 'icon.svg', alt: 'Logo da Gaveta', grande: 'Bora começar?',
      texto: 'Crie a conta e traga o extrato do banco. Em poucos minutos, está tudo no lugar.' },
  ],
};
export const VIDEOS = [APRESENTACAO];
