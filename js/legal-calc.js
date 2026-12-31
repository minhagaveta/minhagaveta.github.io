// Módulo legal: versão dos Termos de uso e da Política de Privacidade e o registro do aceite. Puro (roda no Node).
// Chave no estado: legal = { aceito: 'AAAA-MM-DD', versao: '1.0' } ou null (ainda não aceitou nenhuma versão).

/** Versão em vigor. Ao mudar os textos de privacidade.html ou termos.html, suba a versão e acrescente a linha em MUDANCAS. */
export const VERSAO = '1.6', VIGENCIA = '2026-12-31';
/** [versão, data de vigência, o que mudou]. A mais nova por último. */
export const MUDANCAS = [
  ['1.0', '2026-12-30', ['Primeira versão dos Termos de uso e da Política de Privacidade da Gaveta.']],
  ['1.1', '2026-12-30', ['Nova fonte de dados: a PTAX do Banco Central (dados abertos), consultada direto do seu aparelho para mostrar a taxa de câmbio oficial. A AwesomeAPI passa a mostrar também libra, peso argentino, iene, dólar canadense, franco suíço, yuan e dólar australiano.']],
  ['1.2', '2026-12-30', ['A Gaveta passa a identificar quem a criou e mantém: Victor Rodrigues Heringer Ferreira, pessoa física, que é o controlador dos dados na Política de Privacidade.', 'Você continua conectado por 45 minutos, mesmo recarregando a página. Durante esse tempo, a chave para reabrir o cofre fica guardada neste aparelho, cifrada por uma chave que o navegador não deixa ler, e some ao sair, ao fechar a aba ou quando o prazo acaba.']],
  ['1.3', '2026-12-30', ['Cotações: a AwesomeAPI passa a mostrar as 12 moedas mais negociadas do mundo e o peso argentino; quando ela não tem o par direto em reais, o app calcula pelo dólar e avisa "calculado via dólar".', 'A CoinGecko passa a mostrar as criptomoedas que você escolher entre as 12 maiores por valor de mercado (antes, só Bitcoin e Ethereum), com o preço em reais e em dólar. A escolha fica no seu cofre cifrado; a CoinGecko recebe só os códigos consultados.']],
  ['1.4', '2026-12-31', ['Mercado: as compras lidas do cupom fiscal (itens, preços, loja e forma de pagamento), a lista de compras e os vales-refeição e alimentação ficam no seu cofre cifrado.', 'Para ler os itens do cupom, você pode pedir que a Gaveta busque a página da nota no site da Secretaria da Fazenda por uma função do Supabase. A função recebe só o endereço da nota (que tem a chave de acesso), busca a página e a devolve ao seu aparelho, sem guardar nada. Se preferir, você copia o texto da nota e cola no app, sem passar pelo servidor.']],
  ['1.5', '2026-12-31', ['Novas informações no seu cofre cifrado: conferências do holerite e do FGTS (só os números), o benefício do INSS (apelido, valores e descontos, sem CPF nem o número completo do benefício), as despesas que você marca para a declaração do IR, o MEI e o carnê-leão, a fila de desejos e as garantias das compras (sem fotos), os casos do kit antigolpe (sem dados de quem aplicou o golpe), desafios, a nota de saúde financeira e o dinheiro esquecido.', 'Se você registrar dados de outra pessoa, como o benefício de um familiar que você ajuda, faça isso com a autorização dela. A Gaveta não pede CPF.']],
  ['1.6', '2026-12-31', ['Aluguel e plano de saúde: o apelido do contrato, valores, datas, índice, garantia, histórico de reajustes, o mês e ano de nascimento das pessoas do plano e os pedidos de reembolso ficam no seu cofre cifrado. A Gaveta não pede CPF, endereço, diagnóstico, exame ou foto de recibo. Os índices IGP-M, IPCA e IGP-DI vêm dos dados abertos do Banco Central, sem enviar dados seus.', 'Mesada dos filhos: da criança, só apelido, desenho, idade e os valores que você lança. Sem nome completo, data de nascimento, foto, escola ou documento. Você, como responsável, fornece esses dados no melhor interesse da criança. No grupo compartilhado, todos do grupo veem.', 'Acordo do casal, projetos de vida (sem semanas de gestação nem nome do bebê) e as ofertas do comparador de renda fixa também ficam no cofre cifrado. O Pergunte à Gaveta responde só com os dados do seu aparelho.']],
];
export const PAGINAS = { privacidade: 'privacidade.html', termos: 'termos.html' };

const DATA = /^(\d{4})-(\d{2})-(\d{2})$/, VER = /^\d{1,3}(\.\d{1,3}){0,2}$/;
/** Data 'AAAA-MM-DD' que existe no calendário (e não é do futuro distante nem anterior ao app). */
export function dataValida(s) {
  const m = DATA.exec(typeof s === 'string' ? s : ''); if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] && +m[1] >= 2024 && +m[1] <= 2100;
}
export const versaoValida = v => typeof v === 'string' && VER.test(v);
/** Compara versões '1.2.3': negativo se a < b, zero se iguais, positivo se a > b. Versão inválida conta como a mais antiga. */
export function comparaVersao(a, b) {
  if (!versaoValida(a)) return versaoValida(b) ? -1 : 0;
  if (!versaoValida(b)) return 1;
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; }
  return 0;
}
export function normaliza(o) {
  const l = o?.legal;
  if (!l || typeof l !== 'object' || Array.isArray(l) || !dataValida(l.aceito) || !versaoValida(l.versao)) return { legal: null };
  return { legal: { aceito: l.aceito, versao: l.versao } };
}
/** Precisa aceitar (ou rever) quando nunca aceitou ou aceitou uma versão anterior à atual. */
export const precisaAceite = l => !l || comparaVersao(l.versao, VERSAO) < 0;
/** O que mudou depois da versão aceita (todas, se nunca aceitou). */
export const mudancasDesde = versao => MUDANCAS.filter(([v]) => !versaoValida(versao) || comparaVersao(v, versao) > 0);
/** Data de hoje no fuso do aparelho, 'AAAA-MM-DD'. */
export const hojeLocal = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const novoAceite = (d = new Date()) => ({ aceito: hojeLocal(d), versao: VERSAO });
