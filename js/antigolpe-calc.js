// Cálculos e dados de: Kit antigolpe. Puro (sem DOM), testável no Node.
// Três ajudas: perguntas de sim/não durante a conversa, uma pausa antes de um Pix grande e o roteiro depois do golpe,
// com a data de cada passo. A Gaveta não fala com o banco, não paga, não trava e não envia nada: só organiza.
// Não guarda senha, código, CPF nem dado do golpista; não guarda as respostas das perguntas nem a pausa.

export const CONSULTA = '2026-12-31';
export const MAX_CASOS = 20, MAX_PROTO = 40, MAX_NOTA = 300;
export const LIMITE_PADRAO = 100000; // R$ 1.000,00 em centavos
export const LIMITE_MIN = 1000, LIMITE_MAX = 100000000; // R$ 10 a R$ 1 milhão

/**
 * Prazos e regras usados na tela. Troque aqui quando o Banco Central mudar.
 * `confirmado: false` aparece como "a confirmar" (só imprensa, ou ainda sem data oficial).
 */
export const REGRAS = {
  med: { dias: 80, analiseDias: 7, devolucaoHoras: 72, bloqueioHoras: 72, confirmado: true,
    fonte: ['https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Guia_MED.pdf', 'Banco Central: Guia do MED, versão 4.4'], consulta: '2026-12-31' },
  contestacao: { desde: '2025-10-01', devolucaoDias: 11, confirmado: true,
    fonte: ['https://agenciagov.ebc.com.br/noticias/202509/pix-tera-botao-de-contestacao', 'Agência Gov: Pix terá botão de contestação (30/09/2025)'], consulta: '2026-12-31' },
  med2: { desde: '2026-02-02', confirmado: true,
    fonte: ['https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Forum_Pix_Plenaria/20260326-Forum_Pix.pdf', 'Banco Central: Fórum Pix de 26/03/2026'], consulta: '2026-12-31' },
  bc: { telefone: '145', horario: 'dias úteis, das 8h às 18h', confirmado: true,
    fonte: ['https://www12.senado.leg.br/verifica/materias-especiais/2026/pix-fui-vitima-de-golpe-como-recuperar-meu-dinheiro', 'Senado Verifica: Pix, fui vítima de golpe (16/04/2026)'], consulta: '2026-12-31' },
  boMG: { dias: 30, telefone: '181', confirmado: true,
    fonte: ['https://www.mg.gov.br/servico/solicitar-registro-de-ocorrencia-de-estelionato', 'Governo de Minas: registro de estelionato pela internet'], consulta: '2026-12-31' },
  noturno: { valor: 100000, de: '20h', ate: '6h', aumentoHoras: '24 a 48', confirmado: true,
    fonte: ['https://catracalivre.com.br/noticias/pix-tem-limite-valor-noite-alterar-limite-aplicativo/', 'Catraca Livre: limite do Pix à noite (10/12/2026)'], consulta: '2026-12-31' },
  // 2027: só imprensa, resolução não lida.
  aviso2027: { desde: '2027-02-01', confirmado: false,
    fonte: ['https://www.correio24horas.com.br/brasil/pix-tera-novas-regras-de-seguranca-em-2027-para-evitar-golpes-veja-limites-prazos-e-mudancas-1226', 'Correio: novas regras do Pix em 2027 (29/12/2026)'], consulta: '2026-12-31' },
  recebidoNoite2027: { desde: '2027-03-01', valor: 700000, confirmado: false,
    fonte: ['https://www.correio24horas.com.br/brasil/pix-tera-novas-regras-de-seguranca-em-2027-para-evitar-golpes-veja-limites-prazos-e-mudancas-1226', 'Correio: novas regras do Pix em 2027 (29/12/2026)'], consulta: '2026-12-31' },
};

/* ---------- Links: só oficiais e fixos ---------- */
/** Únicos endereços que a tela abre como link (há teste). Fontes de outros sites aparecem só como texto. */
export const HOSTS = ['www.bcb.gov.br', 'www.gov.br', 'www.mg.gov.br'];
export const TELEFONES = ['145', '181'];
export const urlPermitida = u => {
  if (typeof u !== 'string') return false;
  if (u.startsWith('tel:')) return TELEFONES.includes(u.slice(4));
  try { const x = new URL(u); return x.protocol === 'https:' && HOSTS.includes(x.host) && !x.username && !x.password && !x.port; } catch { return false; }
};
export const LINKS = {
  pix: ['https://www.bcb.gov.br/estabilidadefinanceira/pix', 'Banco Central: Pix e devolução (MED)'],
  bc: ['https://www.bcb.gov.br/', 'Site do Banco Central (Fale Conosco)'],
  boMG: ['https://www.mg.gov.br/servico/solicitar-registro-de-ocorrencia-de-estelionato', 'Delegacia Virtual de Minas Gerais'],
};

/* ---------- Golpes (só como exemplos nas perguntas e no caso) ---------- */
export const GOLPES = {
  'falsa-central': 'Falsa central ou falso gerente do banco',
  'conta-segura': 'Golpe da "conta segura" ou do Pix de "teste"',
  'mao-fantasma': 'Mão fantasma (app que controla o celular)',
  'falso-advogado': 'Falso advogado',
  'falso-parente': 'Falso parente ou amigo com número novo',
  'falso-beneficio': 'Falso benefício ou falso INSS',
  'falso-leilao': 'Falso leilão ou loja falsa',
  'falsa-vaga': 'Falsa vaga de emprego ou tarefa paga',
  'pix-agendado': 'Pix agendado falso numa venda',
  outro: 'Outro ou não sei',
};

/** "Estão falando comigo agora": uma por vez. Um "sim" basta para parar. */
export const PERGUNTAS = [
  { id: 'senha', texto: 'Pediram sua senha, um código que chegou por SMS ou os números do cartão?', golpe: 'falsa-central',
    porque: 'Banco nunca pede senha, código, Pix nem estorno. Quem pede isso não é o banco.' },
  { id: 'pix', texto: 'Pediram um Pix, um "teste", um estorno ou para passar o dinheiro para uma "conta segura"?', golpe: 'conta-segura',
    porque: 'Não existe conta segura. Banco nenhum pede Pix para proteger o seu dinheiro.' },
  { id: 'app', texto: 'Pediram para instalar um app, abrir um link ou "atualizar" o celular?', golpe: 'mao-fantasma',
    porque: 'Alguns apps deixam a pessoa do outro lado mexer no seu celular e no app do banco.' },
  { id: 'pressa', texto: 'Estão com pressa, ameaçando ou pedindo segredo ("não conte para ninguém")?', golpe: '',
    porque: 'Pressa e segredo são os sinais mais comuns de golpe. Quem é de verdade espera você conferir.' },
  { id: 'quem', texto: 'A pessoa diz ser do banco, advogado, parente, do INSS ou de um órgão do governo?', golpe: 'falsa-central',
    porque: 'O número na tela pode ser imitado. Só vale o número que você mesmo procura.' },
  { id: 'numero', texto: 'A conversa vem de um número novo ou desconhecido, ou a pessoa diz que trocou de número?', golpe: 'falso-parente',
    porque: 'Foto e nome de perfil são fáceis de copiar. Voz e vídeo também podem ser imitados por inteligência artificial.' },
];
/**
 * Resultado das perguntas. `respostas`: lista de 'sim' | 'nao' na ordem de PERGUNTAS (pode estar incompleta).
 * { parar: true, pergunta } no primeiro "sim"; { fim: true } quando todas foram "não"; senão { proxima: índice }.
 * Nunca devolve "não é golpe": no máximo "parece seguro, mas confira pelo canal oficial".
 */
export function avaliar(respostas) {
  const r = Array.isArray(respostas) ? respostas : [];
  for (let i = 0; i < PERGUNTAS.length; i++) {
    if (r[i] === 'sim') return { parar: true, pergunta: PERGUNTAS[i], nome: PERGUNTAS[i].golpe ? GOLPES[PERGUNTAS[i].golpe] : '' };
    if (r[i] !== 'nao') return { proxima: i };
  }
  return { fim: true };
}
export const PARAR = 'Pare. Desligue. Ligue você para o número oficial.';
export const SEGURO = 'Parece seguro, mas confira pelo canal oficial.';
export const O_QUE_FAZER = [
  'Desligue ou saia da conversa, sem discutir. Você não precisa explicar nada.',
  'Ligue você para o número do verso do seu cartão ou do site oficial, de outro aparelho se puder. Se a pessoa diz ser parente, ligue para o número antigo dela.',
  'Não faça Pix, não passe código e não instale nada enquanto não conferir.',
  'Se já fez um Pix ou passou um código, toque em "Caí num golpe (SOS)" logo abaixo.',
];

/* ---------- Pausa antes de um Pix grande ---------- */
export const CONFERENCIAS = [
  ['canal', 'Confirmei por outro canal (liguei eu para a pessoa ou a empresa, no número que já tinha)'],
  ['nome', 'O nome de quem recebe, no app do banco, é o de quem me cobrou'],
  ['site', 'Vi o valor e o pedido no site ou no app oficial, não só na mensagem'],
  ['calma', 'Ninguém está me apressando nem pedindo segredo'],
];
export const MOTIVOS = {
  pessoa: 'Uma pessoa que eu conheço', empresa: 'Uma loja ou empresa', banco: 'O banco ou uma "conta segura"', governo: 'Governo, INSS ou um benefício',
  advogado: 'Advogado ou processo', parente: 'Parente ou amigo com número novo', outro: 'Outro',
};
const EMPRESA = /\b(ltda|s\.?\s?a\.?|me|epp|eireli|mei|comercio|com[eé]rcio|servi[cç]os|ind[uú]stria|banco|pagamentos|institui[cç][aã]o|associa[cç][aã]o|cooperativa|condom[ií]nio|igreja|loja|mercado|supermercado|farm[aá]cia|restaurante|escrit[oó]rio|advogados|sociedade|holding|tecnologia|digital|com\.?br)\b/i;
/** 'pf' (pessoa), 'pj' (empresa) ou '' (não dá para saber), pelo tipo da chave e pelo nome de quem recebe. */
export function quemRecebe(pix) {
  const k = pix?.tipoChave || '', nome = String(pix?.recebedor || '');
  if (k === 'CNPJ') return 'pj';
  if (k === 'CPF') return 'pf';
  if (EMPRESA.test(nome)) return 'pj';
  if (k === 'Celular' || k === 'E-mail') return 'pf';
  return '';
}
/**
 * Se a pausa aparece para este Pix. `pix`: o resultado de lerPix (ou só { valor, valorAberto, dinamico, recebedor, tipoChave }).
 * Valor igual ao limite também pausa ("a partir de"). Sem valor no código: 'talvez' (a pessoa decide).
 */
export function pausa(pix, limite = LIMITE_PADRAO) {
  if (!pix || typeof pix !== 'object') return { mostrar: false, motivo: 'sem' };
  const lim = Number.isInteger(limite) && limite > 0 ? limite : LIMITE_PADRAO, v = Number.isInteger(pix.valor) && pix.valor > 0 ? pix.valor : 0;
  if (!v) return { mostrar: true, motivo: 'talvez', texto: pix.dinamico ? 'O valor deste Pix vem do banco de quem recebe, na hora de pagar. Se for alto, faça a pausa.' : 'Este Pix não traz o valor: quem paga digita. Se for alto, faça a pausa.' };
  if (v >= lim) return { mostrar: true, motivo: 'acima', valor: v };
  return { mostrar: false, motivo: 'abaixo', valor: v };
}
/** Avisos calmos para a pausa, pelo que o código diz e pelo motivo que a pessoa escolheu. Nunca diz "é golpe". */
export function alertasPix(pix, motivo = '') {
  const out = [], q = pix ? quemRecebe(pix) : '';
  if (pix && !String(pix.recebedor || '').trim()) out.push('O código não traz o nome de quem recebe. No app do banco, confira o nome que aparece antes de confirmar.');
  if (q === 'pf' && ['empresa', 'banco', 'governo'].includes(motivo)) out.push('Você disse que o Pix é para empresa, banco ou governo, mas a chave parece ser de uma pessoa (CPF, celular ou e-mail). Empresas e órgãos recebem no nome deles, com CNPJ. Confirme por outro canal antes.');
  if (motivo === 'banco') out.push('Banco não pede Pix para proteger, testar ou estornar dinheiro. Não existe "conta segura".');
  if (motivo === 'governo') out.push('Benefício do INSS ou do governo não cobra taxa para liberar. Confira no app oficial (Meu INSS ou gov.br).');
  if (motivo === 'advogado') out.push('Honorário de advogado só vai para o CPF do próprio advogado ou para o CNPJ do escritório. Confira o registro dele no site da OAB (cna.oab.org.br) e ligue para o escritório no número que você já tinha.');
  if (motivo === 'parente') out.push('Antes, ligue para o número antigo da pessoa. Se não atender, faça uma pergunta que só ela saberia.');
  return out;
}
export const ESPERA_S = 60;

/* ---------- Datas ---------- */
const ISO = /^\d{4}-\d{2}-\d{2}$/;
export const dataValida = d => typeof d === 'string' && ISO.test(d) && new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) === d;
const dn = iso => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 864e5;
export const somaDias = (iso, n) => new Date((dn(iso) + n) * 864e5).toISOString().slice(0, 10);
export const dias = (de, ate) => Math.round(dn(ate) - dn(de));
/** Data e hora no fuso do aparelho (um Pix às 23h50 continua no mesmo dia). */
export const dataLocal = (d = new Date()) => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
export const horaLocal = (d = new Date()) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
export const hojeLocal = () => dataLocal(new Date());
const br = iso => iso ? iso.split('-').reverse().join('/') : '';
const ddmm = iso => br(iso).slice(0, 5);

/* ---------- Casos ---------- */
export const PASSOS = ['contestou', 'senhas', 'bo', 'avisou', 'banco', 'bc'];
export const PROTOS = ['banco', 'bo', 'bc'];
export const STATUS = { aberto: 'Em andamento', devolvido: 'Devolvido', parcial: 'Devolvido em parte', negado: 'Negado pelo banco', encerrado: 'Encerrado' };
export const antigolpeVazio = () => ({ limitePix: LIMITE_PADRAO, casos: [] });

const O = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const S = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n) : '';
const INT = v => Number.isSafeInteger(v) ? v : 0;

/** Valida a chave `antigolpe` do estado. O vínculo com um lançamento (txId) cai se o lançamento sumiu. */
export function normaliza(src) {
  const s = O(src), a = O(s.antigolpe), ids = new Set((Array.isArray(s.tx) ? s.tx : []).map(t => t?.id).filter(Boolean));
  const lim = INT(a.limitePix), vistos = new Set(), casos = [];
  for (const [i, c0] of (Array.isArray(a.casos) ? a.casos : []).entries()) {
    const c = O(c0); if (!dataValida(c.dataPix)) continue;
    let id = typeof c.id === 'string' && /^[\w-]{1,60}$/.test(c.id) ? c.id : `caso-${c.dataPix}-${i}`;
    if (vistos.has(id)) continue; vistos.add(id);
    const valor = Math.max(0, INT(c.valor)), p = O(c.passos), pr = O(c.protos), status = Object.hasOwn(STATUS, c.status) ? c.status : 'aberto';
    casos.push({
      id, criado: dataValida(c.criado) ? c.criado : c.dataPix, dataPix: c.dataPix, horaPix: typeof c.horaPix === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(c.horaPix) ? c.horaPix : '',
      valor, tipo: Object.hasOwn(GOLPES, c.tipo) ? c.tipo : 'outro', txId: typeof c.txId === 'string' && ids.has(c.txId) ? c.txId : '',
      passos: Object.fromEntries(PASSOS.map(k => [k, dataValida(p[k]) ? p[k] : ''])),
      protos: Object.fromEntries(PROTOS.map(k => [k, S(pr[k], MAX_PROTO)])),
      status, devolvido: status === 'devolvido' || status === 'parcial' ? Math.min(Math.max(0, INT(c.devolvido)), valor || Infinity) : 0,
      fim: status !== 'aberto' && dataValida(c.fim) ? c.fim : '', nota: S(c.nota, MAX_NOTA),
    });
  }
  casos.sort((x, y) => y.dataPix.localeCompare(x.dataPix) || y.criado.localeCompare(x.criado));
  return { antigolpe: { limitePix: lim >= LIMITE_MIN && lim <= LIMITE_MAX ? lim : LIMITE_PADRAO, casos: casos.slice(0, MAX_CASOS) } };
}

/** Lançamento de saída com a mesma data e o mesmo valor (para ligar o caso ao Pix já lançado). */
export const txDoPix = (tx, data, valor) => valor > 0 ? (Array.isArray(tx) ? tx : []).find(t => t?.date === data && t.amount === -valor) || null : null;

/** Novo caso a partir do que a pessoa informou (ou do comprovante colado). Lança Error com mensagem para leigos. */
export function novoCaso({ dataPix, horaPix = '', valor, tipo = 'outro', txId = '' }, { id, hoje = hojeLocal() } = {}) {
  if (!dataValida(dataPix)) throw new Error('Informe a data do Pix.');
  if (dataPix > hoje) throw new Error('A data do Pix não pode ser no futuro.');
  if (!Number.isSafeInteger(valor) || valor <= 0) throw new Error('Informe o valor do Pix, como 1.500,00.');
  return { id: id || `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, criado: hoje, dataPix, horaPix: /^([01]\d|2[0-3]):[0-5]\d$/.test(horaPix) ? horaPix : '',
    valor, tipo: Object.hasOwn(GOLPES, tipo) ? tipo : 'outro', txId: String(txId || ''), passos: Object.fromEntries(PASSOS.map(k => [k, ''])),
    protos: Object.fromEntries(PROTOS.map(k => [k, ''])), status: 'aberto', devolvido: 0, fim: '', nota: '' };
}
/** Guarda o caso no começo da lista (no máximo 20: sai o mais antigo já encerrado, senão o mais antigo). */
export function guardarCaso(A, caso) {
  A.casos.unshift(caso);
  while (A.casos.length > MAX_CASOS) { const i = A.casos.findLastIndex(c => c.status !== 'aberto'); A.casos.splice(i >= 0 ? i : A.casos.length - 1, 1); }
  return caso;
}

/** Prazo do MED: o Pix tem de ter sido feito há no máximo 80 dias (conta a data local do Pix). */
export const prazoMed = c => somaDias(c.dataPix, REGRAS.med.dias);
export const prazoBoMG = c => somaDias(c.dataPix, REGRAS.boMG.dias);

/**
 * Roteiro do caso com as datas. `uf`: estado da pessoa (do perfil de Dinheiro esquecido), para o BO de MG.
 * Cada passo: { id, titulo, texto, quando, ate, feito, passou, proto, links }.
 */
export function prazos(c, hoje = hojeLocal(), { uf = '' } = {}) {
  const med = prazoMed(c), medPassou = hoje > med, faltam = dias(hoje, med), bo = prazoBoMG(c), boPassou = hoje > bo, P = c.passos || {};
  const resposta = P.contestou ? somaDias(P.contestou, REGRAS.contestacao.devolucaoDias) : '';
  const mg = uf === 'MG', semUf = !uf;
  const passos = [
    { id: 'contestou', titulo: 'Contestar o Pix no app do banco', proto: 'banco', ate: med, passou: medPassou && !P.contestou,
      texto: 'No app do seu banco, procure a opção de contestar o Pix (desde 01/10/2025 todo banco tem, 100% digital) e escolha golpe ou fraude. Se não achar, ligue para o número do verso do cartão, de outro aparelho. Peça o MED, o mecanismo de devolução do Pix, e anote o protocolo.',
      quando: medPassou ? 'O prazo do MED (80 dias do Pix) passou: ainda vale falar com o banco e fazer o BO.' : faltam === 0 ? `Agora. Hoje é o último dia do prazo do MED (${br(med)}).` : `Agora, quanto antes melhor. Prazo do MED: até ${br(med)} (faltam ${faltam} ${faltam === 1 ? 'dia' : 'dias'}).` },
    { id: 'senhas', titulo: 'Trocar senhas e tirar apps estranhos', ate: '', passou: false,
      texto: 'Troque a senha do app do banco e do seu e-mail. Se instalou algum app a pedido de alguém, desinstale e conte ao banco.', quando: 'Hoje.' },
    { id: 'bo', titulo: 'Fazer o boletim de ocorrência (BO)', proto: 'bo', ate: mg ? bo : '', passou: mg && boPassou && !P.bo,
      texto: mg || semUf ? `Em Minas Gerais, dá para fazer pela Delegacia Virtual ou pelo MG App, se o fato foi em MG, até ${REGRAS.boMG.dias} dias depois e sem saber quem foi. Em outros estados, procure a delegacia online do seu estado. Tenha à mão o comprovante do Pix.` : 'Procure a delegacia online do seu estado (ou uma delegacia). Tenha à mão o comprovante do Pix.',
      quando: mg ? (boPassou ? `Já passou dos ${REGRAS.boMG.dias} dias da Delegacia Virtual de MG: o BO ainda pode ser feito numa delegacia.` : `Pela internet em MG: até ${br(bo)}.`) : semUf ? `Logo. Em MG, pela internet, até ${br(bo)}.` : 'Logo, nos próximos dias.',
      links: mg || semUf ? [LINKS.boMG] : [] },
    { id: 'avisou', titulo: 'Avisar alguém de confiança', ate: '', passou: false,
      texto: 'Conte para alguém da família ou um amigo. Quem aplica golpe costuma tentar de novo, com outra história.', quando: 'Hoje.' },
    { id: 'banco', titulo: 'Ver a resposta do banco', ate: resposta, passou: false,
      texto: `O banco analisa o pedido. Se aprovar, a devolução sai em até ${REGRAS.contestacao.devolucaoDias} dias da contestação, se ainda houver dinheiro na conta de quem recebeu. A devolução não é garantida.`,
      quando: resposta ? `Até ${br(resposta)} (${REGRAS.contestacao.devolucaoDias} dias depois da contestação).` : 'Depois de contestar.' },
    { id: 'bc', titulo: 'Se o banco não resolver: Banco Central', proto: 'bc', ate: '', passou: false,
      texto: `Ligue ${REGRAS.bc.telefone} (${REGRAS.bc.horario}) ou use o Fale Conosco no site do Banco Central. O BC registra a reclamação, mas não resolve casos individuais. Se o banco negar, você pode procurar o Procon ou um advogado.`,
      quando: resposta ? `Se não tiver resposta até ${br(resposta)}, ou se o banco negar.` : 'Só se o banco não resolver.', links: [LINKS.bc], tel: REGRAS.bc.telefone },
  ].map(x => ({ links: [], proto: '', ...x, feito: P[x.id] || '' }));
  const proximo = passos.find(x => !x.feito && !x.passou && x.id !== 'bc' && (x.id !== 'banco' || P.contestou)) || null;
  return { med, medPassou, faltam: medPassou ? 0 : faltam, bo: mg ? bo : '', passos, proximo, feitos: passos.filter(x => x.feito).length };
}

/** Cada passo vale uma marca de data; tocar de novo desmarca. */
export function marcarPasso(c, passo, hoje = hojeLocal()) {
  if (!PASSOS.includes(passo)) return c;
  c.passos[passo] = c.passos[passo] ? '' : hoje; return c;
}
export function protocolo(c, k, txt) { if (PROTOS.includes(k)) c.protos[k] = S(String(txt ?? ''), MAX_PROTO); return c; }
/** Desfecho: devolvido, parcial, negado, encerrado ou aberto de novo. */
export function desfecho(c, status, { devolvido = 0, hoje = hojeLocal() } = {}) {
  if (!Object.hasOwn(STATUS, status)) throw new Error('Escolha como terminou.');
  if (status === 'parcial' && !(devolvido > 0)) throw new Error('Informe quanto voltou.');
  if (status === 'parcial' && c.valor && devolvido >= c.valor) throw new Error('Se voltou tudo, escolha Devolvido.');
  c.status = status; c.fim = status === 'aberto' ? '' : hoje;
  c.devolvido = status === 'devolvido' ? (devolvido > 0 ? Math.min(devolvido, c.valor || devolvido) : c.valor) : status === 'parcial' ? devolvido : 0;
  return c;
}

/* ---------- Resumos para outras telas ---------- */
export const abertos = state => (O(state).antigolpe?.casos || []).filter(c => c.status === 'aberto');
/** Dado vivo do cartão: "Caso aberto: MED até 12/03". */
export function vivo(state, hoje = hojeLocal()) {
  const xs = abertos(state); if (!xs.length) return null;
  const c = xs.map(c => ({ c, med: prazoMed(c) })).sort((a, b) => a.med.localeCompare(b.med))[0];
  if (xs.length > 1) return `${xs.length} casos abertos`;
  return c.c.passos.contestou || hoje > c.med ? 'Caso aberto' : `Caso aberto: MED até ${ddmm(c.med)}`;
}
/** Desfechos do mês `ym` (para o fechamento do mês). */
export function desfechosNoMes(state, ym) {
  const xs = (O(state).antigolpe?.casos || []).filter(c => c.status !== 'aberto' && c.fim.startsWith(ym));
  return { casos: xs.length, devolvido: xs.reduce((a, c) => a + c.devolvido, 0), perdido: xs.reduce((a, c) => a + Math.max(0, c.valor - c.devolvido), 0) };
}

/** Texto para a pessoa mandar a alguém de confiança. Sem valor e sem detalhe: quem manda é a pessoa. */
export const TEXTO_AVISO = 'Acho que caí num golpe. Pode me ligar?';

/* ---------- Avisos do aparelho (tipo 'golpe', que o servidor vê como genérico) ---------- */
/**
 * Lembretes entre `de` e `ate` (inclusive) para cada caso aberto: D+1 (contestou?), D+8 (protocolo do banco),
 * D+70 (10 dias para o MED) e, em MG, D+25 (BO pela internet). Texto sem valor e sem a palavra golpe.
 * Para notificacoes-calc.planejar: add('golpe', l.data, l.titulo, l.texto, l.tela, l.tag).
 */
export function lembretes(state, de, ate, { discreto = false, uf = O(O(state).esquecido).perfil?.uf || '' } = {}) {
  const out = [], add = (c, n, texto, tag) => { const data = somaDias(c.dataPix, n); if (data >= de && data <= ate) out.push({ tipo: 'golpe', data, titulo: 'Lembrete da Gaveta', texto: discreto ? 'Você tem um passo para conferir na Gaveta.' : texto, tela: 'antigolpe', tag: `golpe-${c.id}-${tag}` }); };
  for (const c of abertos(state)) {
    if (!c.passos.contestou) add(c, 1, 'Já contestou o Pix no app do banco? Os passos estão na Gaveta.', 'd1');
    if (!c.protos.banco && !c.passos.banco) add(c, 8, 'Veja o protocolo e a resposta do banco. Anote na Gaveta.', 'd8');
    if (!c.passos.contestou) add(c, REGRAS.med.dias - 10, 'Faltam 10 dias para o prazo de contestação do Pix.', 'd70');
    if (uf === 'MG' && !c.passos.bo) add(c, REGRAS.boMG.dias - 5, 'Faltam 5 dias para o BO pela internet em MG.', 'bo25');
  }
  return out.sort((a, b) => a.data.localeCompare(b.data) || a.tag.localeCompare(b.tag));
}
