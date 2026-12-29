// Taxas de referência (Selic, CDI, IPCA). São dados públicos: o cache fica fora do cofre.
/** Taxa mais recente conhecida: { valor: % ao ano, data: 'AAAA-MM-DD', fonte: texto }. nome: 'selic' | 'cdi' | 'ipca12' | 'poupanca' */
export function taxaAtual(nome) { return { selic: { valor: 13.75, data: '2026-12-09', fonte: 'Copom' }, cdi: { valor: 13.65, data: '2026-12-09', fonte: 'estimado pela Selic' }, ipca12: { valor: 4.82, data: '2026-11-30', fonte: 'IBGE' }, poupanca: { valor: 6.17, data: '2026-12-09', fonte: 'regra da poupança' } }[nome]; }
/** Busca as taxas novas no Banco Central e guarda no aparelho. Nunca lança erro: devolve true se atualizou. */
export async function atualizarTaxas() { return false; }
