import test from 'node:test'; import assert from 'node:assert/strict';
import * as S from '../js/saida-calc.js';
import { taxaImplicita, valorPresente } from '../js/cartoes-calc.js';
import { simulaDividas } from '../js/plano.js';
import { normalizeState } from '../js/state.js';

const perto = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);

test('taxa embutida: 30 dias é a taxaImplicita; outro prazo desloca as parcelas', () => {
  const a = S.avaliaProposta({ avista: 100000, parcela: 9500, n: 12, saldoCobrado: 150000 });
  assert.equal(a.situacao, 'ok'); assert.equal(a.total, 114000); assert.equal(a.aMais, 14000); assert.equal(a.base, 100000);
  perto(a.juros, taxaImplicita(100000, 9500, 12)); perto(a.juros, 0.020757, 1e-5);
  perto(a.descNominal, 0.24); perto(a.descAvista, 1 / 3);
  for (const dias of [0, 35]) { const j = S.avaliaProposta({ avista: 100000, parcela: 9500, n: 12, diasPrimeira: dias }).juros; perto(S.vpDeslocado(9500, 12, j, dias), 100000, 1e-3); }
  perto(S.avaliaProposta({ avista: 100000, parcela: 9500, n: 12, diasPrimeira: 0 }).juros, 0.024774, 1e-5); // primeira hoje: juros mais altos
  perto(S.avaliaProposta({ avista: 100000, parcela: 9500, n: 12, diasPrimeira: 35 }).juros, 0.020214, 1e-5);
  perto(S.vpDeslocado(1000, 6, 0.02, 30), valorPresente(1000, 6, 0.02));
  // entrada: compara à vista − entrada com as parcelas
  const e = S.avaliaProposta({ avista: 100000, entrada: 20000, parcela: 9000, n: 10 }); perto(e.juros, taxaImplicita(80000, 9000, 10)); assert.equal(e.total, 110000);
  // n = 1: 1.100 em 30 dias contra 1.000 à vista são 10% ao mês
  perto(S.avaliaProposta({ avista: 100000, parcela: 110000, n: 1 }).juros, 0.1, 1e-9);
});
test('casos de borda da proposta', () => {
  assert.equal(S.avaliaProposta({ avista: 100000, parcela: 8000, n: 12 }).situacao, 'mais-barato'); // n·P < A
  assert.equal(S.avaliaProposta({ avista: 100000, parcela: 100000, n: 1, diasPrimeira: 0 }).situacao, 'sem-prazo');
  const ec = S.avaliaProposta({ avista: 100000, entrada: 100000, parcela: 5000, n: 3 }); assert.equal(ec.situacao, 'entrada-cobre'); assert.equal(ec.aMais, 15000);
  assert.equal(S.avaliaProposta({ parcela: 5000, n: 12, saldoCobrado: 90000 }).situacao, 'sem-base');
  const f = S.avaliaProposta({ parcela: 5000, n: 12, financiado: 50000 }); assert.equal(f.situacao, 'ok'); perto(f.juros, taxaImplicita(50000, 5000, 12));
  assert.equal(S.avaliaProposta({ avista: 50000, saldoCobrado: 100000 }).situacao, 'so-avista'); perto(S.avaliaProposta({ avista: 50000, saldoCobrado: 100000 }).descAvista, 0.5);
  assert.equal(S.avaliaProposta({ avista: 1000, parcela: 100, n: 121 }).situacao, 'invalida'); assert.equal(S.avaliaProposta({ avista: 1000, parcela: 100, n: 0 }).situacao, 'invalida'); assert.equal(S.avaliaProposta({}).situacao, 'invalida');
  const caro = S.avaliaProposta({ avista: 100000, parcela: 15000, n: 12, saldoCobrado: 120000 }); assert.ok(caro.descNominal < 0, 'T > S: paga mais do que o saldo cobrado'); perto(caro.descNominal, -0.5);
  // tarifas e IOF: o CET passa os juros
  const c = S.avaliaProposta({ avista: 100000, parcela: 9500, n: 12, custos: 3000 }); assert.ok(c.cet > c.juros); perto(c.cet, 0.025763, 1e-5);
  // centavos: a dívida com acordo tem saldo e taxa inteiros
  const d = S.dividaComAcordo({ id: 'x', name: 'Cartão', balance: 150000, rate: 1200, min: 10000 }, { parcela: 9500, n: 12 }, S.avaliaProposta({ avista: 100000, parcela: 9500, n: 12 }));
  assert.ok(Number.isInteger(d.balance) && Number.isInteger(d.rate)); assert.equal(d.rate, 208); assert.ok(Math.abs(d.balance - 100000) <= 1); assert.equal(d.min, 9500);
});
test('veredito compara com a reserva, a taxa média do BC e o mês, sem indicar produto', () => {
  perto(S.reservaMes(13.65), 0.008415, 1e-6);
  const p = { avista: 100000, parcela: 9500, n: 12, saldoCobrado: 150000 }, av = S.avaliaProposta(p);
  const v = S.veredito(av, p, { cdi: 13.65, bcMes: 0.06, folga: 20000 });
  assert.equal(v.vsReserva, 'maior'); assert.equal(v.vsBC, 'abaixo'); assert.equal(v.cabe, true); assert.equal(v.economiaAvista, 14000);
  assert.match(v.frase, /^Você paga 2,08% ao mês por parcelar; cabe no seu mês\.$/);
  assert.ok(v.linhas.some(l => /à vista economiza R\$ 140,00/.test(l))); assert.ok(v.linhas.some(l => /6% ao mês: esta proposta está abaixo/.test(l)));
  const barato = { avista: 100000, parcela: 8000, n: 12 }, b = S.veredito(S.avaliaProposta(barato), barato, { cdi: 13.65 });
  assert.match(b.frase, /parcelar sai mais barato/);
  const baixo = { avista: 100000, parcela: 8700, n: 12 }, vb = S.veredito(S.avaliaProposta(baixo), baixo, { cdi: 13.65, folga: 5000 });
  assert.equal(vb.vsReserva, 'menor'); assert.equal(vb.cabe, false); assert.match(vb.frase, /não cabe no seu mês \(sobram R\$ 50,00\)/);
  assert.equal(S.veredito(av, p, { cdi: 13.65 }).cabe, null);
  assert.equal(S.folgaMes({ renda: 300000, essenciais: 200000, outras: 50000 }), 50000); assert.equal(S.folgaMes({ renda: null }), null);
  const txt = JSON.stringify(v); assert.doesNotMatch(txt, /aceite|recomend|contrate/i);
});
test('simular com o acordo troca a dívida e refaz a quitação', () => {
  const ds = [{ id: 'a', name: 'Cartão', balance: 300000, rate: 1200, min: 15000 }, { id: 'b', name: 'Loja', balance: 90000, rate: 600, min: 9000 }];
  const p = { avista: 150000, parcela: 12000, n: 15 }, av = S.avaliaProposta(p), l = S.listaComAcordo(ds, 'a', p, av);
  assert.equal(l[1], ds[1]); assert.equal(l[0].min, 12000); assert.equal(l[0].rate, Math.round(av.juros * 10000));
  const antes = simulaDividas(ds, 0, 'avalanche'), depois = simulaDividas(l, 0, 'avalanche');
  assert.ok(depois.ok && depois.juros < antes.juros, 'o acordo reduz os juros');
  const zero = S.dividaComAcordo(ds[0], { parcela: 8000, n: 12 }, S.avaliaProposta({ avista: 100000, parcela: 8000, n: 12 })); assert.equal(zero.rate, 0); assert.equal(zero.balance, 96000);
});
test('5 dias úteis para limpar o nome: fins de semana, feriados nacionais, Carnaval e virada do ano', () => {
  assert.equal(S.limiteLimparNome('2027-02-05'), '2027-02-16'); // sexta antes do Carnaval (8 e 9/2)
  assert.equal(S.limiteLimparNome('2026-12-24'), '2027-01-04'); // 25/12 e 1º/1 não contam
  assert.equal(S.limiteLimparNome('2026-12-31'), '2027-01-08');
  assert.equal(S.limiteLimparNome('2027-05-24'), '2027-06-01'); // Corpus Christi 2027 é 27/5 (quinta)
  assert.equal(S.limiteLimparNome('2027-05-17'), '2027-05-24'); // segunda: 5 úteis até a segunda seguinte
  assert.equal(S.limiteLimparNome('2027-05-21'), '2027-05-31'); // sexta antes do Corpus Christi
  assert.equal(S.limiteLimparNome('x'), '');
});
test('anotação sai do cadastro: dia seguinte ao vencimento + 5 anos', () => {
  assert.equal(S.saiDoCadastro('2022-03-10'), '2027-03-11');
  assert.equal(S.saiDoCadastro('2024-02-28'), '2029-03-01'); // 29/02 + 5 anos
  assert.equal(S.saiDoCadastro('2023-12-31'), '2029-01-01'); assert.equal(S.saiDoCadastro(''), '');
  const fut = S.prazos({ venc: '2027-03-01' }, '2026-12-31'); assert.equal(fut.futuro, true); assert.equal(fut.jaPassou, false);
  const velho = S.prazos({ venc: '2020-05-10' }, '2026-12-31'); assert.equal(velho.jaPassou, true); assert.equal(velho.sai, '2025-05-11');
  // limite dos 5 dias só para quem marcou negativada
  assert.equal(S.prazos({ quitada: '2026-12-01' }, '2026-12-31').limite, '');
  const q = S.prazos({ negativada: true, quitada: '2026-12-01' }, '2026-12-31'); assert.equal(q.limite, '2026-12-08'); assert.equal(q.conferir, true);
  assert.equal(S.prazos({ negativada: true, quitada: '2026-12-01', acordo: { baixaConfirmada: true } }, '2026-12-31').conferir, false);
});
test('mínimo existencial: consignado conta, imóvel e rural não; renda 0 ou baixa', () => {
  const ds = [{ id: 'c', name: 'Cartão', balance: 1, min: 100000, tipo: 'cartao' }, { id: 'g', name: 'Consignado', balance: 1, min: 40000, tipo: 'consignado' }, { id: 'i', name: 'Casa', balance: 1, min: 90000, tipo: 'imovel' }, { id: 'r', name: 'Rural', balance: 1, min: 5000, tipo: 'rural' }, { id: 'q', name: 'Velha', balance: 0, min: 99999, quitada: '2026-01-01' }];
  const m = S.minimoExistencial({ renda: 200000, debts: ds }); assert.equal(m.parcelas, 140000); assert.equal(m.sobra, 60000); assert.equal(m.abaixo, false);
  const m2 = S.minimoExistencial({ renda: 199999, debts: ds }); assert.equal(m2.abaixo, true); assert.equal(m2.falta, 1);
  assert.equal(S.minimoExistencial({ renda: 0, debts: [] }).abaixo, true); assert.equal(S.minimoExistencial({ renda: 50000, debts: [] }).abaixo, true);
  assert.equal(S.minimoExistencial({ renda: null, debts: ds }).semRenda, true);
  assert.equal(S.REGRAS.minimo.valor, 60000);
  assert.equal(S.parcelasQueContam([{ balance: 5, min: 700 }]), 700, 'sem tipo conta como outra');
});
test('plano de repactuação: renda − essenciais, preservando o mínimo, repartido pelo saldo, até 60 meses', () => {
  const ds = [{ id: 'a', name: 'Cartão', balance: 400000, rate: 1200, min: 30000, tipo: 'cartao', credor: 'Banco A' }, { id: 'b', name: 'Pessoal', balance: 800000, rate: 500, min: 50000, tipo: 'pessoal' }, { id: 'c', name: 'Casa', balance: 10000000, rate: 80, min: 120000, tipo: 'imovel' }];
  const p = S.planoRepactuacao({ renda: 250000, essenciais: 150000, debts: ds });
  assert.equal(p.capacidade, 100000); assert.deepEqual(p.itens.map(i => i.parcela), [33333, 66667]); assert.equal(p.saldo, 1200000);
  assert.equal(p.prazo, 12); assert.equal(p.cabeNoPrazo, true); assert.deepEqual(p.fora.map(f => f.nome), ['Casa']);
  const p2 = S.planoRepactuacao({ renda: 100000, essenciais: 20000, debts: ds }); assert.equal(p2.capacidade, 40000, 'não passa de renda − R$ 600');
  const p3 = S.planoRepactuacao({ renda: 50000, essenciais: 30000, debts: ds }); assert.equal(p3.capacidade, 0); assert.equal(p3.prazo, null);
  const p4 = S.planoRepactuacao({ renda: 80000, essenciais: 70000, debts: ds }); assert.equal(p4.capacidade, 10000); assert.equal(p4.cabeNoPrazo, false); assert.equal(p4.pagoEmPrazo, 600000); perto(p4.fracao, 0.5);
  const t = S.textoRoteiro({ renda: 250000, essenciais: 150000, debts: ds, hoje: '2026-12-31' });
  for (const s of ['Lei 14.181/2021', 'Cartão (Banco A)', 'R$ 333,33 por mês', 'Ficam fora do plano', 'Casa', 'até 60 meses', 'Registrato', 'Procon', '180 dias', '2 anos', 'não é parecer jurídico']) assert.ok(t.includes(s), s);
  assert.doesNotMatch(t, /CPF\s*\d|\d{3}\.\d{3}\.\d{3}-\d{2}/);
});
test('Desenrola é dado configurável: encerrado depois de 31/08/2026 vira régua', () => {
  assert.equal(S.programaAberto(S.DESENROLA, '2026-08-31'), true); assert.equal(S.programaAberto(S.DESENROLA, '2026-12-31'), false);
  assert.equal(S.programaAberto({ ...S.DESENROLA, ate: '2027-12-31' }, '2026-12-31'), true);
  assert.equal(S.DESENROLA.rendaMax, 810500); assert.equal(S.DESENROLA.nMax, 48); perto(S.DESENROLA.jurosMax, 0.0199);
  const p = { avista: 100000, parcela: 5000, n: 24, saldoCobrado: 250000, diasPrimeira: 30 }, av = S.avaliaProposta(p);
  const r = S.reguaDesenrola({ tipo: 'cartao', venc: '2026-06-01' }, p, av, { renda: 300000, hoje: '2026-12-31' });
  assert.ok(r.every(x => x.ok === true), JSON.stringify(r));
  const r2 = S.reguaDesenrola({ tipo: 'imovel', venc: '2026-12-01' }, { ...p, n: 60, diasPrimeira: 60 }, av, { renda: 900000, hoje: '2026-12-31' });
  assert.ok(r2.filter(x => x.ok === false).length >= 4);
  assert.equal(S.reguaDesenrola({}, p, av, { hoje: '2026-12-31' })[0].ok, null, 'sem tipo nem renda: a confirmar');
});
test('estado: campos novos opcionais, compatível com dados antigos, quitada e antes', () => {
  const velho = { id: 'v', name: 'Cartão', balance: 100000, rate: 1200, min: 10000 };
  assert.deepEqual(normalizeState({ tools: { debts: [velho] } }).tools.debts, [velho]);
  assert.equal('saida' in normalizeState({ tools: {} }).tools, false);
  const novo = { id: 'n', name: 'Loja', balance: 50000, rate: 600, min: 5000, tipo: 'pessoal', credor: 'Loja X', venc: '2026-05-10', negativada: true, origem: 'registrato',
    propostas: [{ id: 'p1', data: '2026-12-30', saldoCobrado: 80000, avista: 40000, entrada: 0, parcela: 5000, n: 10, diasPrimeira: 30, custos: 0 }], acordo: { propostaId: 'p1', fechadoEm: '2026-12-31', pagoEm: '2026-12-31' } };
  const s = normalizeState({ tools: { debts: [novo], saida: { renda: 300000, essenciais: 150000 } } });
  assert.deepEqual(s.tools.debts, [novo]); assert.deepEqual(s.tools.saida, { renda: 300000, essenciais: 150000 });
  assert.deepEqual(normalizeState(s).tools, s.tools, 'ida e volta igual');
  const lixo = normalizeState({ tools: { debts: [{ ...velho, tipo: 'hack', venc: '2026-13-40', negativada: 'sim', origem: 'x', credor: 5, propostas: [{ id: 'a' }, 'x', ...Array.from({ length: 8 }, (_, i) => ({ id: 'q' + i, avista: 100 + i, n: 500 }))], acordo: { pagoEm: 'ontem' } }], saida: { renda: -5, essenciais: 'x' } } }).tools;
  assert.deepEqual(Object.keys(lixo.debts[0]).sort(), ['balance', 'id', 'min', 'name', 'propostas', 'rate']);
  assert.equal(lixo.debts[0].propostas.length, 5); assert.equal(lixo.debts[0].propostas[0].n, 0); assert.equal(lixo.debts[0].propostas.at(-1).id, 'q7');
  assert.deepEqual(lixo.saida, { renda: null, essenciais: null });
  assert.deepEqual(normalizeState({ tools: { saida: { renda: 0, essenciais: 0 } } }).tools.saida, { renda: 0, essenciais: 0 }, 'renda 0 é válida');
  const q = normalizeState({ tools: { debts: [{ ...novo, balance: 0, quitada: '2026-12-31', antes: 50000 }] } }).tools.debts[0];
  assert.equal(q.quitada, '2026-12-31'); assert.equal(q.antes, 50000); assert.equal(q.tipo, 'pessoal'); assert.equal(q.acordo.pagoEm, '2026-12-31');
});
test('lembretes e avisos: dia seguinte ao limite e o dia dos 5 anos', () => {
  const ds = [{ id: 'a', name: 'Cartão', balance: 0, quitada: '2026-12-21', negativada: true, acordo: { pagoEm: '2026-12-21' } }, { id: 'b', name: 'Loja', balance: 100, min: 10, venc: '2022-02-10' }, { id: 'c', name: 'Antiga', balance: 100, min: 10, venc: '2020-01-01' }];
  const l = S.lembretes(ds, '2026-12-22');
  assert.deepEqual(l.map(x => [x.tag, x.dia, x.tipo]), [['a-limpa', '2026-12-30', 'divida'], ['b-5anos', '2027-02-11', 'divida']]); // segunda 21/12 + 5 úteis (pula o Natal) = 29/12; aviso no dia seguinte
  assert.ok(l.every(x => x.tela === 'ferramentas' && x.texto.length > 10));
  assert.deepEqual(S.avisosVisao(ds, '2026-12-30').length, 1); assert.deepEqual(S.avisosVisao(ds, '2026-12-29'), []);
  assert.deepEqual(S.lembretes([{ ...ds[0], acordo: { pagoEm: '2026-12-21', baixaConfirmada: true } }], '2026-12-22'), []);
});
