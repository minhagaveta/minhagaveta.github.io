// "Funções que aparecem": a pessoa diz o que faz parte da vida dela e a Gaveta esconde os cartões que não servem.
// Nada é apagado: a busca continua achando tudo, e quem já usa uma função continua vendo o cartão.
const O = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const D = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
/** [chave, pergunta, explicação curta]. */
export const ITENS = [
  ['clt', 'Trabalho com carteira assinada', 'Salário e direitos, holerite e "Se eu perder o emprego".'],
  ['autonomo', 'Sou autônomo, freelancer ou MEI', 'Salário seguro, DAS do MEI e carnê-leão.'],
  ['inss', 'Recebo ou ajudo alguém que recebe do INSS', 'Conferir aposentadoria, pensão ou BPC.'],
  ['investe', 'Tenho ou quero ter investimentos', 'Carteira, proventos e IR das ações.'],
  ['casal', 'Divido as contas da casa com alguém', 'Dividir despesas e o acordo do casal.'],
  ['filhos', 'Tenho filhos que recebem ou vão receber mesada', 'Mesada dos filhos.'],
  ['aluguel', 'Pago ou recebo aluguel', 'Reajuste do aluguel.'],
  ['plano', 'Tenho plano de saúde', 'Reajuste do plano, faixa de idade e reembolsos.'],
  ['carro', 'Tenho carro ou moto', 'Diário do carro.'],
];
export const CHAVES = ITENS.map(i => i[0]);
export function normaliza(src) {
  const f = O(O(src).funcoes), t = O(f.tem);
  return { funcoes: { resp: D(f.resp), todas: f.todas === true, tem: Object.fromEntries(CHAVES.map(k => [k, t[k] === true])) } };
}
const n = v => Array.isArray(v) ? v.length : 0;
/** A pessoa já usa a função: o cartão continua aparecendo, mesmo desmarcado. */
const USA = {
  clt: s => !!(s.clt?.salario || n(s.clt?.holerites)),
  autonomo: s => !!(s.autonomo?.perfil?.mei || s.autonomo?.perfil?.pf || s.autonomo?.mei?.abertura || s.rendaVaria?.ativo),
  inss: s => n(s.inss?.beneficios) > 0,
  investe: s => n(s.assets) > 0,
  casal: s => n(s.split?.people) > 1,
  filhos: s => n(s.mesada?.filhos) > 0,
  aluguel: s => n(s.contratos?.aluguel) > 0,
  plano: s => !!s.contratos?.saude?.plano || n(s.contratos?.saude?.reembolsos) > 0,
  carro: s => n(s.carro?.veiculos) > 0,
};
export const usa = (s, k) => { try { return !!USA[k]?.(s || {}); } catch { return false; } };
/** quando: chave ou lista de chaves (basta uma). Sem resposta ainda, ou "mostrar todas": tudo aparece. */
export function aparece(s, quando) {
  if (!quando) return true;
  const f = s?.funcoes; if (!f?.resp || f.todas) return true;
  return [quando].flat().some(k => f.tem?.[k] || usa(s, k));
}
export const respondido = s => !!s?.funcoes?.resp;
