// Contas e automáticos: junta as contas a vencer (state.bills) e os lançamentos automáticos (state.recur.rules) numa lista só, pela próxima data.
// Só cálculo, sem tela. Não grava nada e não cria chave nova: lê os dados que já existem.
import { vencimentos } from './plano.js';
import * as R from './recorrentes-calc.js';

const dias = (de, ate) => Math.round((Date.parse(ate + 'T12:00:00Z') - Date.parse(de + 'T12:00:00Z')) / 864e5);

/**
 * A lista única. Cada item: { tipo: 'conta', data, dias, estado, v (de vencimentos), valor (centavos, saída negativa) }
 * ou { tipo: 'regra', data, dias, estado: 'futura' | 'breve', regra, valor }.
 * Ordem: pela próxima data; contas já pagas (sem próxima data em aberto) vão para o fim.
 * terminadas: regras que não têm mais datas (ficam fora da lista).
 */
export function lista(state, hoje) {
  const contas = vencimentos(state.bills || [], hoje).map(v => ({ tipo: 'conta', data: v.due, dias: v.dias, estado: v.estado, v, valor: -(v.bill.amount || 0), nome: v.bill.name }));
  const regras = [], terminadas = [];
  for (const r of state.recur?.rules || []) {
    const d = R.proxima(r, hoje);
    if (!d) { terminadas.push(r); continue; }
    const n = dias(hoje, d);
    regras.push({ tipo: 'regra', data: d, dias: n, estado: n <= 5 ? 'breve' : 'futura', regra: r, valor: r.amount, nome: r.desc });
  }
  const fim = x => x.tipo === 'conta' && x.estado === 'paga' && x.v.bill.kind === 'unica' ? 1 : 0;
  const itens = [...contas, ...regras].sort((a, b) => fim(a) - fim(b) || a.data.localeCompare(b.data) || (a.tipo === b.tipo ? 0 : a.tipo === 'conta' ? -1 : 1) || a.nome.localeCompare(b.nome, 'pt-BR'));
  return { itens, terminadas };
}

/**
 * Resumo para o topo: o que sai nos próximos 7 dias (contas em aberto com valor e regras de saída), o que entra pelas regras,
 * atrasadas, contas sem valor nesse período e o próximo compromisso em aberto.
 */
export function resumo(itens, hoje) {
  const abertos = itens.filter(x => !(x.tipo === 'conta' && x.estado === 'paga'));
  const semana = abertos.filter(x => x.dias <= 7);
  const sai = semana.filter(x => x.valor < 0).reduce((a, x) => a - x.valor, 0), entra = semana.filter(x => x.valor > 0).reduce((a, x) => a + x.valor, 0);
  return {
    sai, entra, semana: semana.length,
    atrasadas: abertos.filter(x => x.estado === 'atrasada').length,
    hoje: abertos.filter(x => x.estado === 'hoje').length,
    semValor: semana.some(x => x.tipo === 'conta' && !x.v.bill.amount),
    proximo: abertos.filter(x => x.data >= hoje || x.estado === 'atrasada')[0] || null,
    contas: itens.filter(x => x.tipo === 'conta').length, regras: itens.filter(x => x.tipo === 'regra').length,
  };
}

/**
 * Dados do formulário "Novo compromisso" -> o registro que já existe no app.
 * modo 'avisar': uma conta a vencer ({ id, name, amount, kind, day, date, cat, paid }).
 * modo 'lancar': uma regra de lançamento automático todo mês (R.novaRegra).
 * Lança erro com a frase para a pessoa quando falta algo.
 */
export function novoCompromisso(f, { hoje, centros = [], especiais = [], receita = '_receita', id }) {
  const nome = String(f.nome ?? '').trim();
  if (!nome) throw new Error('Informe o nome.');
  const v = Number.isInteger(f.valor) ? f.valor : 0;
  if (f.valor != null && (!Number.isInteger(f.valor) || f.valor < 0)) throw new Error('Informe o valor como 138,15, ou deixe em branco.');
  const ehCentro = c => centros.some(x => x.id === c);
  if (f.modo === 'lancar') {
    if (!v) throw new Error('Para lançar sozinho, informe o valor, como 1.250,00.');
    const dia = Number(f.dia);
    if (!(Number.isInteger(dia) && dia >= 1 && dia <= 31)) throw new Error('Informe o dia do mês, de 1 a 31.');
    const entra = f.dir === 'in', cat = ehCentro(f.cat) || especiais.some(x => x.id === f.cat) ? f.cat : entra ? receita : 'outros';
    const regra = R.novaRegra({ desc: nome.slice(0, 80), amount: entra ? v : -v, cat, account: f.conta || '', freq: 'mensal', day: dia, util: 0, start: f.inicio || hoje, endKind: '', auto: !!f.auto });
    if (!regra) throw new Error('Confira os campos.');
    return { tipo: 'regra', regra };
  }
  const kind = f.repete === 'unica' ? 'unica' : 'mensal', dia = Number(f.dia), data = String(f.data || '');
  if (kind === 'mensal' && !(Number.isInteger(dia) && dia >= 1 && dia <= 31)) throw new Error('Informe o dia do vencimento, de 1 a 31.');
  if (kind === 'unica' && !/^\d{4}-\d{2}-\d{2}$/.test(data)) throw new Error('Informe a data do vencimento.');
  return { tipo: 'conta', conta: { id, name: nome.slice(0, 60), amount: v, kind, day: kind === 'mensal' ? dia : 1, date: kind === 'unica' ? data : '', cat: ehCentro(f.cat) ? f.cat : '', paid: [] } };
}
