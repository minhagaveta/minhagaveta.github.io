import test from 'node:test'; import assert from 'node:assert/strict';
import * as C from '../js/clt-calc.js';

const T = C.tabela(2026);

test('tabelas de 2026 guardadas com fonte e data', () => {
  assert.equal(T.ano, 2026); assert.equal(T.outroAno, 0); assert.equal(T.inss.teto, 847555); assert.equal(T.irrf.dependente, 18959); assert.equal(T.irrf.simplificado, 60720);
  for (const k of ['inss', 'irrf', 'reducao']) { assert.ok(T[k].fonte.length > 10, k); assert.match(T[k].data, /^\d{4}-\d{2}-\d{2}$/); }
  assert.equal(T.provisorio, false); assert.equal(T.salarioMinimo, 162100);
  assert.equal(C.tabela(2030).ano, 2027); assert.equal(C.tabela(2030).outroAno, 2030); assert.equal(C.tabela(2030).provisorio, true);
});

test('2027: salário mínimo de R$ 1.743,00; INSS e IRRF repetem 2026 e ficam "a confirmar"', () => {
  const T7 = C.tabela(2027);
  assert.equal(T7.ano, 2027); assert.equal(T7.outroAno, 0); assert.equal(T7.provisorio, true); assert.equal(T7.salarioMinimo, 174300);
  assert.match(T7.minimo.fonte, /Decreto 13\.219/); assert.match(T7.minimo.link, /^https:\/\/portaldalegislacao\.presidencia\.gov\.br\/.*d13219\.htm$/);
  assert.deepEqual(T7.inss.faixas, T.inss.faixas); assert.equal(T7.inss.teto, T.inss.teto); assert.equal(T7.inss.provisorio, true); assert.match(T7.inss.fonte, /^A confirmar/);
  assert.deepEqual(T7.irrf.faixas, T.irrf.faixas); assert.equal(T7.irrf.provisorio, true); assert.match(T7.irrf.fonte, /^A confirmar/); assert.equal(T7.reducao, T.reducao);
  assert.equal(C.TABELAS[2026].inss.provisorio, undefined, 'não mexe na tabela de 2026');
  assert.equal(C.salarioLiquido({ bruto: 700000 }, T7).liquido, 546375); // mesma conta de 2026 enquanto a portaria não sai
  assert.equal(C.inss(174300, T7).valor, 13256); // 7,5% de 1.621 + 9% de 122 (provisório)
});

test('jornada: divisor 220 até 2026, 210 a partir de 1º/1/2027 e 200 a partir de 16/12/2027', () => {
  assert.equal(C.divisorJornada('2026-12-31'), 220); assert.equal(C.divisorJornada('2027-01-01'), 210); assert.equal(C.divisorJornada('2027-12-15'), 210); assert.equal(C.divisorJornada('2027-12-16'), 200); assert.equal(C.divisorJornada('2030-05-01'), 200);
  assert.ok([220, 210, 200].includes(C.divisorJornada())); assert.match(C.JORNADA_FONTE.fonte, /EC 141\/2026/);
  // Hora do salário mínimo de 2027, como no Decreto 13.219: R$ 8,30 (÷ 210) e R$ 8,72 (÷ 200).
  assert.equal(Math.round(174300 / C.divisorJornada('2027-01-04')), 830); assert.equal(Math.round(174300 / C.divisorJornada('2027-12-20')), 872);
  const a = C.salarioLiquido({ bruto: 210000, he50: 10, data: '2027-02-01' }); assert.equal(a.hora, 1000); assert.equal(a.extras, 15000); // hora de R$ 10 com divisor 210
  const b = C.salarioLiquido({ bruto: 200000, he50: 10, data: '2028-01-10' }); assert.equal(b.hora, 1000); assert.equal(b.extras, 15000);
  const c = C.salarioLiquido({ bruto: 220000, he50: 10, data: '2026-12-01' }); assert.equal(c.hora, 1000);
  assert.equal(C.salarioLiquido({ bruto: 220000, he50: 10, data: '2027-02-01', jornada: 220 }).hora, 1000, 'jornada informada vale mais que o padrão');
});

test('INSS progressivo: faixas e teto', () => {
  assert.equal(C.inss(100000).valor, 7500); // 7,5% de R$ 1.000
  assert.equal(C.inss(162100).valor, 12158); // R$ 121,575 arredonda para R$ 121,58
  assert.equal(C.inss(300000).valor, 24860); // 121,575 + 115,3656 + 11,6592 = 248,5998
  assert.equal(C.inss(500000).valor, 50151);
  assert.equal(C.inss(700000).valor, 78151);
  assert.equal(C.inss(847555).valor, 98809); assert.equal(C.inss(1500000).valor, 98809); assert.ok(C.inss(1500000).noTeto);
  assert.equal(C.inss(300000).faixas.length, 3); assert.equal(C.inss(0).valor, 0);
});

test('IRRF: exemplos oficiais da Receita para a Lei 15.270/2025', () => {
  // Os exemplos da Receita usam o INSS de 2025, por isso o INSS entra digitado.
  assert.equal(C.irrf({ renda: 303600, inss: 25773 }).valor, 0);
  const e2 = C.irrf({ renda: 400000, inss: 37341 }); assert.equal(e2.imposto, 11476); assert.equal(e2.valor, 0); assert.equal(e2.metodo, 'simplificado');
  const e3 = C.irrf({ renda: 500000, inss: 50960 }); assert.equal(e3.imposto, 31289); assert.equal(e3.reducao, 31289); assert.equal(e3.valor, 0);
  const e4 = C.irrf({ renda: 600000, inss: 64960 }); assert.equal(e4.metodo, 'legal'); assert.equal(e4.base, 535040); assert.equal(e4.imposto, 56263); assert.equal(e4.reducao, 17975); assert.equal(e4.valor, 38288);
  const e5 = C.irrf({ renda: 760720, inss: 0 }); assert.equal(e5.base, 700000); assert.equal(e5.valor, 101627); assert.equal(e5.reducao, 0);
});

test('redução: zera até R$ 5.000, diminui até R$ 7.350 e some depois', () => {
  assert.equal(C.reducao(500000, 50000), 31289); assert.equal(C.reducao(500000, 20000), 20000);
  assert.equal(C.reducao(700000, 80135), 4661); // 978,62 − 0,133145 × 7.000 = 46,605 → 46,61
  assert.equal(C.reducao(735000, 100000), 0); assert.equal(C.reducao(735001, 100000), 0); assert.equal(C.reducao(800000, 100000), 0);
});

test('salário líquido de R$ 3.000, R$ 5.000, R$ 7.000 e R$ 15.000 com 0 e 2 dependentes', () => {
  const casos = [ // [bruto, dependentes, INSS, IR, líquido]
    [300000, 0, 24860, 0, 275140], [300000, 2, 24860, 0, 275140],
    [500000, 0, 50151, 0, 449849], [500000, 2, 50151, 0, 449849],
    [700000, 0, 78151, 75474, 546375], [700000, 2, 78151, 65047, 556802],
    [1500000, 0, 98809, 294455, 1106736], [1500000, 2, 98809, 284027, 1117164],
  ];
  for (const [b, d, i, ir, liq] of casos) {
    const x = C.salarioLiquido({ bruto: b, dependentes: d });
    assert.equal(x.inss.valor, i, `INSS ${b} ${d}`); assert.equal(x.irrf.valor, ir, `IR ${b} ${d}`); assert.equal(x.liquido, liq, `líquido ${b} ${d}`);
  }
  // R$ 5.000 sem dependentes: o simplificado dá imposto de R$ 312,89, e a redução zera.
  const c = C.salarioLiquido({ bruto: 500000 }); assert.equal(c.irrf.metodo, 'simplificado'); assert.equal(c.irrf.imposto, 31289);
  // R$ 7.000 com 2 dependentes: base 7.000 − 781,51 − 379,18 = 5.839,31; 27,5% − 908,73 = 697,08; menos 46,61.
  const d = C.salarioLiquido({ bruto: 700000, dependentes: 2 }); assert.equal(d.irrf.base, 583931); assert.equal(d.irrf.imposto, 69708);
});

test('salário: vale-transporte, pensão, outros descontos e horas extras', () => {
  const x = C.salarioLiquido({ bruto: 300000, vt: true }); assert.equal(x.vt, 18000); assert.equal(x.liquido, 275140 - 18000);
  assert.equal(C.salarioLiquido({ bruto: 300000, vt: true, vtCusto: 12000 }).vt, 12000);
  const p = C.salarioLiquido({ bruto: 700000, pensao: 100000, outros: 30000 }); // pensão abate da base do IR; plano de saúde não
  assert.equal(p.irrf.base, 700000 - 78151 - 100000); assert.equal(p.liquido, 700000 - p.inss.valor - p.irrf.valor - 100000 - 30000);
  const he = C.salarioLiquido({ bruto: 220000, he50: 10, he100: 2, jornada: 220 }); // hora de R$ 10: 10 × 15 + 2 × 20
  assert.equal(he.extras, 19000); assert.equal(he.total, 239000);
  assert.ok(C.pesos(C.salarioLiquido({ bruto: 700000 })).some(f => /Lei 15\.270/.test(f)));
});

test('férias: terço, abono isento e adiantamento do 13º', () => {
  const v = C.ferias({ salario: 300000, dias: 20, vende: true, adiantar13: true });
  assert.equal(v.valor, 200000); assert.equal(v.terco, 66667); assert.equal(v.abono, 100000); assert.equal(v.tercoAbono, 33333); assert.equal(v.adiant13, 150000);
  assert.equal(v.inss.valor, 21569); assert.equal(v.irrf.valor, 0); assert.equal(v.liquido, 528431);
  const f = C.ferias({ salario: 600000 }); // 30 dias: 6.000 + 2.000 = 8.000; acima de R$ 7.350, sem redução
  assert.equal(f.trib, 800000); assert.equal(f.inss.valor, 92151); assert.equal(f.irrf.valor, 103785); assert.equal(f.liquido, 604064);
  assert.equal(C.ferias({ salario: 300000, dias: 30, vende: true }).dias, 20); // vendendo 10, descansa no máximo 20
});

test('13º: parcelas, desconto só na 2ª e meses de 15 dias', () => {
  const a = C.decimo({ salario: 500000, meses: 12 });
  assert.equal(a.primeira, 250000); assert.equal(a.inss.valor, 50151); assert.equal(a.irrf.imposto, 33667); assert.equal(a.irrf.valor, 2378); assert.equal(a.segunda, 197471);
  const b = C.decimo({ salario: 300000, meses: 6 }); assert.equal(b.total, 150000); assert.equal(b.inss.valor, 11250); assert.equal(b.irrf.valor, 0); assert.equal(b.segunda, 63750);
  assert.equal(C.avos13('2026-03-20', '2026-12-31', 2026), 9); assert.equal(C.avos13('2026-03-17', '2026-12-31', 2026), 10); assert.equal(C.avos13('2020-01-01', '2026-12-31', 2026), 12);
});

test('aviso prévio e férias proporcionais', () => {
  assert.equal(C.diasAviso('2020-05-10', '2026-05-09'), 45); assert.equal(C.diasAviso('2020-05-10', '2026-05-10'), 48); assert.equal(C.diasAviso('2000-01-01', '2026-06-01'), 90); assert.equal(C.diasAviso('2026-01-01', '2026-06-01'), 30);
  assert.equal(C.avosFerias('2022-03-10', '2026-10-01'), 7); assert.equal(C.avosFerias('2025-01-31', '2026-02-27'), 1); assert.equal(C.avosFerias('2026-01-01', '2026-01-10'), 0);
  assert.equal(C.somaMeses('2026-01-31', 1), '2026-02-28'); assert.equal(C.anosCompletos('2020-02-29', '2021-02-28'), 0);
});

test('rescisão sem justa causa: aviso indenizado projeta o contrato', () => {
  const r = C.rescisao({ tipo: 'semJusta', admissao: '2022-03-10', saida: '2026-08-20', salario: 400000, fgts: 1500000, vencidas: 1 });
  const v = Object.fromEntries(r.itens.map(i => [i.id, i.valor]));
  assert.equal(r.avisoDias, 42); assert.equal(r.fimProjetado, '2026-10-01');
  assert.deepEqual(v, { saldo: 266667, aviso: 560000, decimo: 300000, ferVenc: 400000, tercoVenc: 133333, ferProp: 233333, tercoProp: 77778 });
  assert.equal(r.isento, 560000 + 400000 + 133333 + 233333 + 77778);
  assert.equal(r.totalDescontos, 21569 + 24860); assert.equal(r.liquido, r.bruto - 46429);
  assert.equal(r.fgts.deposito, 90133); assert.equal(r.fgts.multa, 636053); assert.equal(r.fgts.saque, 1590133 + 636053); assert.ok(r.seguro);
});

test('rescisão: acordo, pedido, justa causa e experiência', () => {
  const base = { admissao: '2022-03-10', saida: '2026-08-20', salario: 400000, fgts: 1000000 };
  const a = C.rescisao({ ...base, tipo: 'acordo' });
  assert.equal(a.itens.find(i => i.id === 'aviso').valor, 280000); assert.equal(a.fimProjetado, '2026-09-10'); assert.equal(a.itens.find(i => i.id === 'decimo').valor, r12(400000, 8));
  assert.equal(a.fgts.multaPct, 20); assert.equal(a.fgts.saquePct, 80); assert.ok(!a.seguro);
  const p = C.rescisao({ ...base, tipo: 'pedido', aviso: 'naoCumprido' });
  assert.ok(!p.itens.some(i => i.id === 'aviso')); assert.equal(p.descontos.find(d => d.id === 'avisoDesc').valor, 400000); assert.equal(p.fgts.multa, 0); assert.equal(p.fgts.saque, 0);
  assert.equal(p.itens.find(i => i.id === 'decimo').valor, r12(400000, 8)); // sem projeção: jan a ago
  const j = C.rescisao({ ...base, tipo: 'justa', vencidas: 1 });
  assert.deepEqual(j.itens.map(i => i.id), ['saldo', 'ferVenc', 'tercoVenc']); assert.ok(!j.seguro); assert.equal(j.fgts.saque, 0);
  const e = C.rescisao({ ...base, tipo: 'experiencia', admissao: '2026-06-01', saida: '2026-08-29' });
  assert.equal(e.avisoDias, 0); assert.equal(e.fgts.multa, 0); assert.equal(e.fgts.saquePct, 100);
  assert.equal(e.itens.find(i => i.id === 'ferProp').valor, r12(400000, 3)); // 01/06 a 29/08: 2 meses e 29 dias
  assert.equal(C.rescisao({ ...base, vencidas: 2, dobro: true }).itens.find(i => i.id === 'ferVenc').valor, 1200000);
  assert.throws(() => C.rescisao({ ...base, saida: '2020-01-01' }), /antes da admissão/); assert.throws(() => C.rescisao({ salario: 1 }), /data/);
});
const r12 = (s, n) => Math.round(s / 12 * n);

test('normaliza: só guarda o básico e valida', () => {
  assert.deepEqual(C.normaliza({}), { clt: C.vazio() });
  assert.deepEqual(C.normaliza({ clt: { salario: 300000, dependentes: 2, vt: true, vtCusto: 15000, extra: 'x', admissao: '2020-01-01' } }).clt, { ...C.vazio(), salario: 300000, dependentes: 2, vt: true, vtCusto: 15000 });
  assert.deepEqual(C.normaliza({ clt: { salario: -1, media: 1.5, dependentes: 99, pensao: '10', vt: 'sim' } }).clt, C.vazio());
  assert.deepEqual(C.normaliza({ clt: [] }).clt, C.vazio()); assert.deepEqual(C.normaliza(null).clt, C.vazio());
});
