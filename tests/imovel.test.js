import test from 'node:test'; import assert from 'node:assert/strict';
import * as C from '../js/imovel-calc.js';

const perto = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} != ${b}`);

test('taxa anual efetiva vira mensal e volta', () => {
  perto(C.mensal(12.682503013197), 0.01, 1e-12); perto(C.mensal(12), 0.0094888, 1e-6); perto(C.anual(C.mensal(11.5)), 11.5, 1e-9); assert.equal(C.mensal(0), 0);
  assert.equal(C.rendLiquido(13.65), 11.6);
});

test('Price: R$ 100.000 a 1% ao mês em 12 meses dá parcela de R$ 8.884,88', () => {
  const r = C.financiamento({ pv: 10000000, i: 0.01, n: 12, sistema: 'price' });
  assert.equal(r.meses, 12); assert.equal(r.primeira, 888488); perto(r.ultima, 888488, 5);
  assert.equal(r.linhas[0].juros, 100000); assert.equal(r.linhas.at(-1).saldo, 0);
  perto(r.juros, 661856, 5, 'juros ≈ 12 × 8.884,88 − 100.000'); assert.equal(r.linhas.reduce((a, l) => a + l.amort, 0), 10000000);
  assert.equal(Math.round(C.pmt(10000000, 0, 10)), 1000000, 'sem juros: valor ÷ prazo');
});

test('SAC: amortização constante, parcela cai e juros totais = i × PV × (n + 1) / 2', () => {
  const r = C.financiamento({ pv: 10000000, i: 0.01, n: 12, sistema: 'sac' });
  assert.equal(r.primeira, 933333); assert.equal(r.linhas[1].amort, 833333); assert.ok(r.linhas.every((l, k) => !k || l.total < r.linhas[k - 1].total));
  perto(r.juros, 650000, 3); assert.equal(r.linhas.at(-1).saldo, 0); assert.equal(r.linhas.reduce((a, l) => a + l.amort, 0), 10000000);
  const pr = C.financiamento({ pv: 10000000, i: 0.01, n: 12, sistema: 'price' }); assert.ok(r.juros < pr.juros && r.primeira > pr.primeira);
});

test('seguros e taxa entram na parcela; MIP cai com o saldo', () => {
  const r = C.financiamento({ pv: 10000000, i: 0.01, n: 12, sistema: 'sac', mip: 1000, dfi: 500, adm: 2500 });
  assert.equal(r.linhas[0].total, 933333 + 1000 + 500 + 2500); assert.ok(r.linhas.at(-1).seguros < 1500); assert.equal(r.encargos, r.linhas.reduce((a, l) => a + l.seguros + l.adm, 0));
  assert.equal(r.pago, r.juros + 10000000 + r.encargos);
});

test('amortização extra: reduzir prazo e reduzir parcela', () => {
  const base = { pv: 10000000, i: 0.01, n: 12, sistema: 'price', extra: 2000000, extraMes: 3 };
  const prazo = C.amortizacaoExtra({ ...base, modo: 'prazo' }), parc = C.amortizacaoExtra({ ...base, modo: 'parcela' });
  assert.equal(prazo.mesesAMenos, 2); assert.equal(prazo.parcelaDepois, 888488); assert.ok(prazo.economia > 0);
  assert.equal(parc.mesesAMenos, 0); assert.ok(parc.parcelaDepois < 888488 && parc.economia > 0); assert.ok(prazo.economia > parc.economia, 'reduzir prazo economiza mais');
  // A soma das amortizações e extras quita exatamente a dívida.
  for (const e of [prazo, parc]) assert.equal(e.com.linhas.reduce((a, l) => a + l.amort + l.extra, 0), 10000000);
  // Extra mensal no SAC, reduzindo o prazo.
  const sac = C.amortizacaoExtra({ pv: 10000000, i: 0.01, n: 12, sistema: 'sac', extra: 100000, extraTipo: 'mensal', extraMes: 1, modo: 'prazo' });
  assert.ok(sac.com.meses < 12 && sac.economia > 0); assert.equal(sac.com.linhas.at(-1).saldo, 0);
  // Extra maior que o saldo quita tudo.
  const tudo = C.financiamento({ ...base, extra: 1e9, modo: 'prazo' }); assert.equal(tudo.meses, 3); assert.equal(tudo.linhas.at(-1).saldo, 0);
});

test('porAno resume a tabela por ano', () => {
  const r = C.financiamento({ pv: 10000000, i: 0.01, n: 24, sistema: 'price' }), a = C.porAno(r.linhas);
  assert.equal(a.length, 2); assert.equal(a[0].juros + a[1].juros, r.juros); assert.equal(a[1].saldo, 0); assert.equal(a[0].saldo, r.linhas[11].saldo);
});

test('alugar ou comprar: casos simples', () => {
  const zero = { valor: 30000000, custos: 0, sistema: 'price', i: 0, n: 1, reajuste: 0, valoriz: 0, rend: 0, anos: 2 };
  // À vista, sem rendimento e sem valorização: quem compra guarda o aluguel que não paga.
  const a = C.alugarComprar({ ...zero, entrada: 30000000, aluguel: 100000 });
  assert.equal(a.final.comprar, 30000000 + 24 * 100000); assert.equal(a.final.alugar, 30000000); assert.equal(a.ganha, 'comprar'); assert.equal(a.virada, 0, 'empatados no início, comprar à frente desde então');
  // Custos de compra: quem aluga começa à frente pelo valor dos custos.
  const b = C.alugarComprar({ ...zero, entrada: 30000000, aluguel: 100000, custos: 4 });
  assert.equal(b.custo, 1200000); assert.equal(b.serie[0].alugar - b.serie[0].comprar, 1200000); assert.equal(b.virada, 12, 'empata no mês 12 (12 aluguéis = custos)');
  // Rendimento alto, aluguel barato e imóvel parado: alugar fica à frente.
  const c = C.alugarComprar({ ...zero, entrada: 30000000, aluguel: 50000, rend: 12, anos: 10 }); assert.equal(c.ganha, 'alugar'); assert.equal(c.virada, 0);
  // Financiado: o patrimônio de quem compra é imóvel − saldo + investido.
  const d = C.alugarComprar({ valor: 40000000, entrada: 8000000, custos: 4, sistema: 'price', i: C.mensal(11.5), n: 360, aluguel: 200000, reajuste: 5, valoriz: 5, rend: 11.6, anos: 10 }), u = d.serie.at(-1);
  assert.equal(u.comprar, Math.round(u.imovel - u.saldo + u.invC)); assert.equal(d.serie.length, 121); assert.equal(u.parcela, d.fin.linhas[119].total);
});

test('consórcio x financiamento x guardar', () => {
  const r = C.consorcio({ carta: 8000000, adm: 18, fundo: 2, prazo: 80, contemplacao: 40, lance: 0, i: C.mensal(22), prazoFin: 60, rend: 0 });
  assert.equal(r.cons.total, 9600000); assert.equal(r.cons.parcela, 120000); assert.equal(r.cons.custo, 1600000); assert.equal(r.cons.fundoValor, 160000); assert.equal(r.cons.recebe, 40);
  assert.equal(r.fin.parcela, Math.round(C.pmt(8000000, C.mensal(22), 60))); assert.ok(r.fin.custo > r.cons.custo);
  assert.equal(r.guardar.meses, 67, 'sem rendimento: 8.000.000 ÷ 120.000 arredondado para cima');
  const l = C.consorcio({ carta: 8000000, adm: 18, fundo: 2, prazo: 80, contemplacao: 40, lance: 1200000, i: 0, prazoFin: 60, rend: 0 });
  assert.equal(l.cons.parcelaDepois, 90000); assert.equal(l.cons.antesDeReceber, 40 * 120000 + 1200000);
});

test('carro próprio x aplicativo', () => {
  const r = C.carro({ valor: 6000000, deprec: 10, ipva: 4, seguro: 240000, manut: 120000, km: 1000, kml: 10, litro: 600, estac: 0, rend: 0, appModo: 'km', appKm: 200 });
  assert.equal(r.itens.find(x => x.id === 'deprec').valor, 50000); assert.equal(r.itens.find(x => x.id === 'ipva').valor, 20000); assert.equal(r.itens.find(x => x.id === 'comb').valor, 60000);
  assert.equal(r.total, 50000 + 20000 + 20000 + 10000 + 60000); assert.equal(r.app, 200000); assert.equal(r.maisBarato, 'carro'); assert.equal(r.porKm, 160);
  assert.equal(r.equilibrio, Math.ceil(100000 / (200 - 60)));
  const m = C.carro({ valor: 6000000, km: 500, kml: 10, litro: 600, appModo: 'mensal', appMensal: 50000, rend: 0 }); assert.equal(m.app, 50000); assert.equal(m.appPorKm, 100);
});

test('horas de trabalho', () => {
  const r = C.horasTrabalho({ salario: 352000, horas: 176, preco: 100000 });
  assert.equal(r.valorHora, 2000); assert.equal(r.horas, 50); perto(r.dias, 6.25, 1e-9); assert.equal(C.horasTrabalho({ salario: 0, horas: 176, preco: 1 }).horas, 0);
});

test('normaliza: padrões, limites e tipos', () => {
  const vazio = C.normaliza({}).imovel; assert.deepEqual(vazio, C.normaliza(undefined).imovel); assert.equal(vazio.fin.prazo, 360); assert.equal(vazio.alugar.rend, null);
  const s = C.normaliza({ imovel: { fin: { valor: 123.4, juros: 'x', prazo: 9999 }, extra: { tipo: 'outro', modo: 'parcela' }, alugar: { rend: 9.5, anos: 0 }, carro: { kml: 12.34567, appModo: 'mensal' }, horas: [] } }).imovel;
  assert.equal(s.fin.valor, 123); assert.equal(s.fin.juros, 11.5); assert.equal(s.fin.prazo, 360); assert.equal(s.extra.tipo, 'unico'); assert.equal(s.extra.modo, 'parcela');
  assert.equal(s.alugar.rend, 9.5); assert.equal(s.alugar.anos, 10); assert.equal(s.carro.kml, 12.3457); assert.equal(s.carro.appModo, 'mensal'); assert.deepEqual(s.horas, C.PADRAO.horas);
  assert.deepEqual(Object.keys(C.normaliza({ outra: 1 })), ['imovel']);
});
