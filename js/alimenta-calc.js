// "Este lançamento alimenta": a que o lançamento está ligado, lido dos vínculos que cada módulo já guarda. Só leitura.
import { SPECIAL, RECEITA } from './state.js';
import { plain } from './parsers.js';

const soma = l => l.reduce((s, d) => s + d.value, 0);
/**
 * Devolve [{ tipo, tom, titulo, texto, tela, params, medida? }]. `nomes` traz { plano: nome do grupo, metodo, mes }.
 * Os vínculos: anuais deps[].tx, viagem gastos[].id, carro abast/manut tx, emprestimos regs txId e movs txId, recorrentes done[].tx; contas a vencer pelo nome.
 */
export function ligacoes(state, x, { grupo = null, metodo = '', nomeMes = '' } = {}) {
  const out = [], id = x.id, brl = c => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace('-', '−');
  for (const a of state.anuais?.list || []) {
    const d = (a.deps || []).find(d => d.tx === id); if (!d) continue;
    const tem = Math.max(0, soma(a.deps || []));
    out.push({ tipo: 'caixinha', tom: 'acc', titulo: `Caixinha ${a.name}`, texto: d.value < 0 ? `Saíram ${brl(-d.value)} da caixinha; ficam ${brl(tem)}.` : `Entraram ${brl(d.value)} na caixinha; agora tem ${brl(tem)}.`, tela: 'anuais' });
    out.push({ tipo: 'anuais', tom: 'pos', titulo: 'Despesas do ano', texto: `Conta como pagamento de ${a.name}${d.ref ? ` (${d.ref.split('-').reverse().join('/')})` : ''}.`, tela: 'anuais' });
  }
  for (const v of state.viagem?.lista || []) if ((v.gastos || []).some(g => g.id === id)) out.push({ tipo: 'viagem', tom: 'acc', titulo: `Viagem ${v.nome}`, texto: 'Entra nos gastos e no orçamento desta viagem.', tela: 'viagem' });
  const carro = state.carro, veic = vid => carro?.veiculos?.find(v => v.id === vid)?.nome || 'veículo';
  for (const a of carro?.abast || []) if (a.tx === id) out.push({ tipo: 'carro', tom: 'neu', titulo: `Diário do carro: ${veic(a.veic)}`, texto: `Abastecimento de ${String(a.litros).replace('.', ',')} litros: entra no consumo e no custo do veículo.`, tela: 'carro' });
  for (const m of carro?.manut || []) if (m.tx === id) out.push({ tipo: 'carro', tom: 'neu', titulo: `Diário do carro: ${veic(m.veic)}`, texto: `Manutenção${m.nome ? ` (${m.nome})` : ''}: entra no custo do veículo.`, tela: 'carro' });
  for (const r of state.emprestimos?.regs || []) {
    if (r.txId === id) out.push({ tipo: 'emprestimo', tom: 'neu', titulo: `Quem me deve: ${r.pessoa}`, texto: r.tipo === 'paguei' ? 'É o dinheiro que você pegou emprestado.' : 'É o dinheiro que você emprestou: fica fora dos gastos do mês.', tela: 'emprestimos' });
    else if ((r.movs || []).some(m => m.txId === id)) out.push({ tipo: 'emprestimo', tom: 'pos', titulo: `Quem me deve: ${r.pessoa}`, texto: 'É uma devolução (ou pagamento) deste empréstimo.', tela: 'emprestimos' });
  }
  const regras = new Map((state.recur?.rules || []).map(r => [r.id, r]));
  for (const d of state.recur?.done || []) if (d.tx === id) { const r = regras.get(d.r); out.push({ tipo: 'auto', tom: 'neu', titulo: 'Lançamento automático', texto: r ? `Veio da regra "${r.desc}", que se repete sozinha.` : 'Veio de um lançamento automático.', tela: 'recorrentes' }); }
  // Conta a vencer: pelo nome da conta dentro da descrição (ex.: "Energia" em "Pagamento Energia Enel").
  const dx = plain(x.desc || ''), ym = (x.date || '').slice(0, 7);
  for (const b of state.bills || []) { const n = plain(b.name || ''); if (n.length < 3 || x.amount >= 0 || !dx.includes(n)) continue; const paga = (b.paid || []).includes(ym) || (b.paid || []).includes(x.date);
    out.push({ tipo: 'conta', tom: paga ? 'pos' : 'acc', titulo: `Conta a vencer: ${b.name}`, texto: paga ? 'Parece o pagamento desta conta, que já está marcada como paga.' : 'Parece o pagamento desta conta. Se for, marque como paga em Contas a vencer.', tela: 'contas' }); }
  // Plano do mês: em que grupo o gasto pesa, ou por que não pesa.
  const especial = SPECIAL.find(c => c.id === x.cat);
  if (especial) out.push({ tipo: 'plano', tom: 'neu', titulo: `Plano de ${nomeMes}`, texto: x.cat === RECEITA ? 'É receita: entra na renda do mês, não nos gastos.' : `Não pesa nos gastos: está em ${especial.name}.`, tela: 'plano' });
  else if (x.amount < 0) out.push({ tipo: 'plano', tom: 'neu', titulo: `Plano de ${nomeMes}`, texto: `${grupo ? `Conta no grupo ${grupo}${metodo ? ` do método ${metodo}` : ''}` : 'Conta nos gastos do mês e no relatório'}.${out.some(o => o.tipo === 'caixinha') ? ' O dinheiro veio da caixinha, guardado nos meses anteriores.' : ''}`, tela: 'plano' });
  return out;
}
