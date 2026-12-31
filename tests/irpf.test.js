import test from 'node:test'; import assert from 'node:assert/strict';
import * as C from '../js/irpf-calc.js';
import { normalizeState, emptyState } from '../js/state.js';

const tx = (id, date, desc, amount, cat = 'outros') => ({ id, date, desc, amount, cat, account: 'Conta' });
const R = C.regras(2027);

test('regras: 2027 com limites conhecidos e o que falta marcado a confirmar; ano desconhecido herda tudo a confirmar', () => {
  assert.equal(R.anoCal, 2026);
  assert.equal(R.dependente, 227508); assert.equal(R.educacao, 356150); assert.equal(R.pgbl, 0.12);
  assert.equal(R.reducao.confirmado, true); assert.equal(R.obrig.confirmado, false); assert.equal(R.tabela.confirmado, false); assert.equal(R.prazo.confirmado, false);
  const r28 = C.regras(2028);
  assert.equal(r28.anoCal, 2027); assert.equal(r28.reducao.confirmado, false); assert.ok(r28.naoConhecido);
  assert.equal(C.anoPadrao('2026-12-31'), 2027); assert.equal(C.anoPadrao('2027-05-31'), 2027); assert.equal(C.anoPadrao('2027-06-01'), 2028);
});

test('informes: último dia útil de fevereiro (28/02/2027 é domingo)', () => {
  assert.equal(C.prazoInformes(2027), '2027-02-26');
  assert.equal(C.prazoInformes(2026), '2026-02-27');
});

test('tabela anual: isento até R$ 29.145,60 e faixas contínuas', () => {
  assert.equal(C.impostoTabela(2914560, R), 0);
  assert.equal(C.impostoTabela(3000000, R), Math.round(3000000 * 0.075) - 218592); // 6.408
  assert.equal(C.impostoTabela(5000000, R), Math.round(5000000 * 0.225) - 810588); // 3.144,12
  assert.equal(C.impostoTabela(10000000, R), 2750000 - 1090476); // 16.595,24
  for (const [teto] of R.tabela.faixas.slice(0, -1)) assert.ok(Math.abs(C.impostoTabela(teto, R) - C.impostoTabela(teto + 1, R)) <= 10, 'sem degrau em ' + teto); // parcelas = mensais × 12: diferença de centavos
});

test('redução da Lei 15.270: zera até R$ 60 mil, parcial até R$ 88,2 mil, nada acima', () => {
  assert.equal(C.reducaoAnual(6000000, 269412, R), 269412); // não passa do imposto
  assert.equal(C.reducaoAnual(5000000, 999999, R), 269415); // teto
  assert.equal(C.reducaoAnual(7000000, 999999, R), Math.round(842973 - 0.095575 * 7000000)); // 1.739,48
  assert.equal(C.reducaoAnual(8820000, 999999, R), 2); // a fórmula da lei deixa 1,5 centavo no limite
  assert.equal(C.reducaoAnual(9000000, 999999, R), 0);
});

test('estimativa: R$ 60 mil sem deduções zera no simplificado e restitui o retido', () => {
  const e = C.estimativa({ trib: 6000000, retido: 300000 }, 2027);
  assert.equal(e.simples.descontos, 1200000); assert.equal(e.simples.base, 4800000);
  assert.equal(e.simples.imposto, 0); assert.equal(e.simples.resultado, -300000);
  assert.equal(e.melhor, 'simplificado'); assert.equal(e.aConfirmar, true); assert.equal(e.minimo, false);
  assert.equal(C.estimativa({ trib: 0 }, 2027), null);
});

test('estimativa: R$ 120 mil com INSS, 1 dependente, saúde e escola: completo ganha', () => {
  const e = C.estimativa({ trib: 12000000, inss: 988000, retido: 2000000, dependentes: 1, deducoes: { medica: 800000, educacao: 500000 } }, 2027);
  assert.equal(e.simples.descontos, 1764000); // teto do simplificado
  assert.equal(e.simples.imposto, Math.round(10236000 * 0.275) - 1090476); // 17.244,24
  assert.equal(e.completo.descontos, 988000 + 227508 + 800000 + 500000); // 25.155,08
  assert.equal(e.completo.imposto, Math.round(9484492 * 0.275) - 1090476); // 15.177,59
  assert.equal(e.melhor, 'completo'); assert.equal(e.diferenca, e.simples.imposto - e.completo.imposto);
  assert.equal(e.completo.resultado, e.completo.imposto - 2000000);
  assert.ok(C.estimativa({ trib: 70000000 }, 2027).minimo);
});

test('classifica: palavras, centro, e o que a Receita não aceita vem primeiro', () => {
  assert.deepEqual(C.classifica(tx('a', '2026-03-01', 'UNIMED BH MENSALIDADE', -45000)), { tipo: 'medica', por: 'palavra' });
  assert.deepEqual(C.classifica(tx('a', '2026-03-01', 'Colégio Santo Agostinho', -150000)), { tipo: 'educacao', por: 'palavra' });
  assert.deepEqual(C.classifica(tx('a', '2026-03-01', 'BRASILPREV PGBL', -50000, '_invest')), { tipo: 'previdencia', por: 'palavra' });
  assert.deepEqual(C.classifica(tx('a', '2026-03-01', 'Pensão alimentícia', -80000)), { tipo: 'pensao', por: 'palavra' });
  assert.deepEqual(C.classifica(tx('a', '2026-03-01', 'Dr. Silva', -30000, 'saude')), { tipo: 'medica', por: 'centro' });
  assert.deepEqual(C.classifica(tx('a', '2026-03-01', 'DROGARIA ARAUJO', -5000, 'saude')), { nao: 'Remédio de farmácia' });
  assert.deepEqual(C.classifica(tx('a', '2026-03-01', 'Autoescola Rápida', -90000, 'educacao')), { nao: 'Material, uniforme e transporte escolar' });
  assert.deepEqual(C.classifica(tx('a', '2026-03-01', 'Wizard inglês', -30000, 'educacao')), { nao: 'Curso de idiomas e cursinho' });
  assert.deepEqual(C.classifica(tx('a', '2026-03-01', 'Itaú VGBL', -30000, '_invest')), { nao: 'VGBL (só o PGBL deduz)' });
  assert.equal(C.classifica(tx('a', '2026-03-01', 'Hospital (reembolso)', 30000, '_receita')), null); // entrada não
  assert.equal(C.classifica(tx('a', '2026-03-01', 'Clínica', -30000, '_transf')), null);
  assert.equal(C.classifica(tx('a', '2026-03-01', 'Padaria', -1500, 'alimentacao')), null);
  assert.equal(C.classifica(tx('a', '2026-03-01', 'Clinica', -30000, '_invest')), null); // só previdência vem do centro investimento
});

const base = () => ({ ...emptyState(), tx: [
  tx('u1', '2026-01-10', 'UNIMED', -45000, 'saude'), tx('u2', '2026-02-10', 'UNIMED', -45000, 'saude'),
  tx('e1', '2026-02-05', 'Escola Pequeno Mundo', -200000, 'educacao'), tx('e2', '2026-03-05', 'Escola Pequeno Mundo', -200000, 'educacao'),
  tx('f1', '2026-02-07', 'Drogasil', -8000, 'saude'), tx('p1', '2026-06-01', 'Brasilprev PGBL', -1000000, '_invest'),
  tx('v1', '2025-12-10', 'UNIMED', -45000, 'saude'), tx('n1', '2026-04-01', 'Dentista Ana', -60000, 'outros'), tx('s1', '2026-05-01', 'Salário', 800000, '_receita'),
] });

test('candidatos, confirmar, descartar e somas com limites', () => {
  const s = base(); s.irpf = { ano: 2027, confirmados: {}, respostas: { trib: 10000000, dependentes: 0 } };
  let c = C.candidatos(s, 2026, s.irpf.confirmados);
  assert.deepEqual(c.lista.map(x => x.id), ['u1', 'e1', 'u2', 'e2', 'n1', 'p1']); // ordem por data; dezembro de 2025 fica de fora
  assert.deepEqual(c.fora, { 'Remédio de farmácia': 1 });
  Object.assign(s.irpf.confirmados, { u1: 'medica', u2: 'medica', e1: 'educacao', e2: 'educacao', p1: 'previdencia', n1: 'nao' });
  c = C.candidatos(s, 2026, s.irpf.confirmados);
  assert.equal(c.lista.length, 0);
  const so = C.somas(s, 2027);
  assert.equal(so.medica.entra, 90000); assert.equal(so.medica.n, 2);
  assert.equal(so.educacao.total, 400000); assert.equal(so.educacao.entra, 356150); assert.ok(so.educacao.passou);
  assert.equal(so.previdencia.limite, 1200000); assert.equal(so.previdencia.entra, 1000000);
  s.irpf.respostas.dependentes = 1; assert.equal(C.somas(s, 2027).educacao.entra, 400000); // limite de 2 pessoas
  s.irpf.respostas.contribui = false; assert.equal(C.somas(s, 2027).previdencia.entra, 0);
  s.irpf.respostas.extra = { medica: 10000 }; assert.equal(C.somas(s, 2027).medica.entra, 100000);
  s.tx = s.tx.filter(t => t.id !== 'u2'); assert.equal(C.somas(s, 2027).medica.nosLanc, 45000); // lançamento apagado sai da soma
  assert.deepEqual(C.busca(s, 2026, 'dent').map(t => t.id), ['n1']); assert.deepEqual(C.busca(s, 2026, 's'), []);
});

test('obrigação: um sim basta; todos não; não sei; faltando', () => {
  assert.equal(C.obrigacao({}).status, 'falta');
  assert.equal(C.obrigacao({ trib: 'sim' }).status, 'sim');
  const todos = v => Object.fromEntries(C.PERGUNTAS.map(p => [p.id, v]));
  assert.equal(C.obrigacao(todos('nao')).status, 'nao');
  assert.equal(C.obrigacao({ ...todos('nao'), bens: 'nsei' }).status, 'talvez');
  assert.equal(C.obrigacao({ trib: 'nao' }).status, 'falta');
  assert.match(C.PERGUNTAS[0].texto(R), /R\$ 35\.584,00/);
});

test('pistas e pronto: receitas, vendas na bolsa, proventos, contas, dívidas e texto', () => {
  const s = base();
  s.trades = [{ id: 't1', date: '2026-02-01', ticker: 'PETR4', side: 'C', qty: 100, value: 300000, fees: 0, inst: 'XP' }, { id: 't2', date: '2026-08-01', ticker: 'PETR4', side: 'V', qty: 40, value: 160000, fees: 0, inst: 'XP' }];
  s.events = []; s.ir = { prej: { comum: 0, day: 0, fii: 0 }, cls: {}, paid: [], imports: [] };
  s.dividends = [{ id: 'd1', date: '2026-05-10', ticker: 'PETR4', kind: 'dividendo', value: 5000, qty: 60 }, { id: 'd2', date: '2026-06-10', ticker: 'PETR4', kind: 'jcp', value: 2000, qty: 60 }];
  s.tools.debts = [{ id: 'x', name: 'Financiamento do carro', balance: 2000000, rate: 150, min: 90000 }, { id: 'y', name: 'Cartão', balance: 30000, rate: 1000, min: 0 }];
  const x = C.pistas(s, 2026);
  assert.equal(x.entradas, 800000); assert.equal(x.vendas, 160000); assert.equal(x.lucroTrib, false);
  const p = C.pronto(s, 2026);
  assert.equal(p.acoes.bens.length, 1); assert.equal(p.acoes.bens[0].agora, 180000);
  assert.equal(p.proventos.isento, 5000); assert.equal(p.proventos.jcp, 2000);
  assert.equal(p.dividas.length, 2);
  const t = C.textoPronto(p, 2026);
  assert.match(t, /declaração de 2027 \(ano-calendário 2026\)/);
  assert.match(t, /60 ações PETR4/); assert.match(t, /Juros sobre capital próprio.*R\$ 20,00/);
  assert.match(t, /Financiamento do carro/); assert.doesNotMatch(t, /Cartão:/); // só dívida acima de R$ 5 mil
  assert.match(t, /não envia nada à Receita/);
});

test('normaliza: vazio, lixo, tipos inválidos, tx apagado, respostas mínimas', () => {
  assert.deepEqual(C.normaliza({}).irpf, C.irpfVazio());
  assert.deepEqual(C.normaliza(null).irpf, C.irpfVazio());
  const n = C.normaliza({ tx: [{ id: 'a' }, { id: 'b' }], irpf: { ano: 27, cpf: '123', confirmados: { a: 'medica', b: 'hack', c: 'educacao', ['x'.repeat(70)]: 'medica' },
    respostas: { obrig: { trib: 'sim', bens: 'talvez', inventada: 'sim' }, trib: -5, inss: 98800, retido: 1.5, dependentes: 30, contribui: 'não', extra: { medica: 100, golpe: 5 }, docs: { b3: true, x: true, medicos: 'sim' }, prazo: { inicio: '2027-05-30', fim: '2027-03-01' }, entregue: '2027-02-30', senha: 'x' } } }).irpf;
  assert.equal(n.ano, 0); assert.ok(!('cpf' in n));
  assert.deepEqual(n.confirmados, { a: 'medica' });
  assert.deepEqual(n.respostas, { obrig: { trib: 'sim' }, inss: 98800, extra: { medica: 100 }, docs: { b3: true } });
  const ok = C.normaliza({ irpf: { ano: 2027, confirmados: { z: 'nao' }, respostas: { contribui: false, dependentes: 2, prazo: { inicio: '2027-03-16', fim: '2027-05-29' }, entregue: '2027-04-01' } } }).irpf;
  assert.deepEqual(ok, { ano: 2027, confirmados: { z: 'nao' }, respostas: { dependentes: 2, contribui: false, prazo: { inicio: '2027-03-16', fim: '2027-05-29' }, entregue: '2027-04-01' } });
  const s = normalizeState({ tx: [tx('u1', '2026-01-10', 'UNIMED', -45000, 'saude')], irpf: { ano: 2027, confirmados: { u1: 'medica', sumiu: 'medica' } } });
  assert.deepEqual(s.irpf.confirmados, { u1: 'medica' });
  assert.deepEqual(emptyState().irpf, C.irpfVazio());
});

test('garanteAno: ano novo limpa o que foi confirmado e guarda dependentes', () => {
  const st = { ano: 2026, confirmados: { a: 'medica' }, respostas: { trib: 1, dependentes: 2, contribui: false } };
  assert.equal(C.garanteAno(st, 2027), true);
  assert.deepEqual(st, { ano: 2027, confirmados: {}, respostas: { dependentes: 2, contribui: false } });
  assert.equal(C.garanteAno(st, 2027), false);
});

test('lembretes: informes, conferir o prazo sem data, prazo informado, entregue e não obrigado', () => {
  const s = { irpf: { ano: 2027, confirmados: {}, respostas: {} } };
  let l = C.lembretes(s, '2027-01-01', '2027-12-31');
  assert.deepEqual(l.map(x => [x.data, x.tag]), [['2027-02-26', 'irpf-informes-2027'], ['2027-03-02', 'irpf-prazo-2027']]);
  assert.ok(l.every(x => x.tipo === 'irpf' && x.tela === 'irpf' && x.titulo && x.texto && !('prio' in x)));
  s.irpf.respostas.prazo = { inicio: '2027-03-16', fim: '2027-05-31' };
  l = C.lembretes(s, '2027-01-01', '2027-12-31');
  assert.deepEqual(l.map(x => x.data), ['2027-02-26', '2027-03-16', '2027-05-24', '2027-05-31']);
  assert.ok(!C.lembretes(s, '2027-01-01', '2027-12-31', { discreto: true }).some(x => /IR|declara/i.test(x.texto + x.titulo)), 'discreto não fala de IR');
  assert.deepEqual(C.lembretes(s, '2027-03-01', '2027-03-31').map(x => x.data), ['2027-03-16']);
  s.irpf.respostas.entregue = '2027-04-10'; assert.equal(C.lembretes(s, '2027-01-01', '2027-12-31').length, 0);
  delete s.irpf.respostas.entregue; s.irpf.respostas.obrig = Object.fromEntries(C.PERGUNTAS.map(p => [p.id, 'nao']));
  assert.equal(C.lembretes(s, '2027-01-01', '2027-12-31').length, 0);
  // Sem estado de IR (pessoa nunca abriu a tela), ainda lembra dos informes do ano que vem.
  assert.deepEqual(C.lembretes({}, '2027-01-01', '2027-03-31').map(x => x.tag), ['irpf-informes-2027', 'irpf-prazo-2027']);
});
