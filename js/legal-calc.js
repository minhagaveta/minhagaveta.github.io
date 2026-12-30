// Módulo legal: versão dos Termos de uso e da Política de Privacidade e o registro do aceite. Puro (roda no Node).
// Chave no estado: legal = { aceito: 'AAAA-MM-DD', versao: '1.0' } ou null (ainda não aceitou nenhuma versão).

/** Versão em vigor. Ao mudar os textos de privacidade.html ou termos.html, suba a versão e acrescente a linha em MUDANCAS. */
export const VERSAO = '1.0', VIGENCIA = '2026-12-30';
/** [versão, data de vigência, o que mudou]. A mais nova por último. */
export const MUDANCAS = [
  ['1.0', '2026-12-30', ['Primeira versão dos Termos de uso e da Política de Privacidade da Gaveta.']],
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
