import test from 'node:test'; import assert from 'node:assert/strict';
import * as C from '../js/patrimonio-calc.js'; import * as F from '../js/finance.js'; import { emptyState, normalizeState } from '../js/state.js';
const sp = s => s.replace(/\u00a0/g, ' ');
const tx = (date, amount, cat, account = 'Banco', desc = 'X') => ({ id: date + amount + cat, date, desc, amount, cat, account, fitid: '', importId: '', review: false, manual: false });

test('normaliza: estado vazio, lixo e limites', () => {
  const v = C.normaliza({}); assert.deepEqual(v.snapshots, []); assert.deepEqual(v.bens, []); assert.equal(v.fire.taxa, 400); assert.equal(v.fire.gasto, null);
  const n = C.normaliza({ snapshots: [{ ym: '2026-13', invest: 1 }, { ym: '2026-10', invest: 5, caixa: -300, bens: 'x', dividas: 2 }, { ym: '2026-10', invest: 7 }, ...Array.from({ length: 300 }, (_, i) => ({ ym: `${1900 + i}-01`, invest: 1 }))],
    bens: [{ name: 'Carro', kind: 'nave', value: 100 }, { name: '', value: 5 }, { name: 'Casa', value: -1 }], saldos: [{ conta: 'A', value: -50, date: '2026-11-30' }, { conta: 'A', value: 1, date: '2026-11-01' }, { conta: 'B', value: 1 }],
    fire: { taxa: 900, juro: -300, gasto: 500000, aporte: -1, base: 'xx', idade: 300 } });
  assert.equal(n.snapshots.length, 240); assert.equal(n.snapshots.at(-1).ym, '2199-01'); assert.ok(n.snapshots.every((s, i, a) => !i || a[i - 1].ym < s.ym));
  const m = C.normaliza({ snapshots: [{ ym: '2026-10', invest: 5, caixa: -300, dividas: 2 }, { ym: '2026-10', invest: 7 }] }).snapshots; assert.deepEqual(m, [{ ym: '2026-10', invest: 7, caixa: 0, bens: 0, dividas: 0 }]);
  assert.deepEqual(n.bens.map(b => [b.name, b.kind]), [['Carro', 'outro']]); assert.equal(n.saldos.length, 1); assert.equal(n.saldos[0].value, -50);
  assert.equal(n.fire.taxa, 400); assert.equal(n.fire.juro, -300); assert.equal(n.fire.gasto, 500000); assert.equal(n.fire.aporte, null); assert.equal(n.fire.base, 'invest'); assert.equal(n.fire.idade, 0);
  const s = normalizeState({ bens: [{ name: 'Casa', kind: 'imovel', value: 3e7 }] }); assert.equal(s.bens[0].value, 3e7); assert.ok(Array.isArray(emptyState().snapshots));
});

test('patrimônio líquido: saldo do extrato + lançamentos depois, digitado, bens e dívidas', () => {
  const s = emptyState();
  s.accounts = [{ name: 'Banco', type: 'conta' }, { name: 'Cartão', type: 'cartao' }, { name: 'Outro', type: 'conta' }];
  s.imports = [{ kind: 'extrato', account: 'Banco', balance: 100000, balanceDate: '2026-11-30' }, { kind: 'extrato', account: 'Banco', balance: 50000, balanceDate: '2026-10-31' }, { kind: 'extrato', account: 'Cartão', balance: -9000, balanceDate: '2026-11-30' }];
  s.tx = [tx('2026-11-30', -5000, 'outros'), tx('2026-12-02', -2000, 'outros'), tx('2026-12-05', 30000, '_receita'), tx('2026-12-03', -999, 'outros', 'Cartão')];
  s.assets = [{ value: 200000 }, { value: 50000 }]; s.bens = [{ name: 'Carro', value: 4000000 }]; s.tools.debts = [{ balance: 1000000 }];
  s.saldos = [{ conta: 'Poupança antiga', value: 7000, date: '2026-01-10' }];
  const p = C.patrimonio(s), banco = p.contas.find(c => c.conta === 'Banco');
  assert.equal(banco.fonte, 'extrato'); assert.equal(banco.depois, 28000); assert.equal(banco.valor, 128000);
  assert.ok(!p.contas.some(c => c.conta === 'Cartão')); assert.deepEqual(p.faltam, ['Outro']);
  assert.equal(p.caixa, 128000 + 7000); assert.equal(p.invest, 250000); assert.equal(p.liquido, 250000 + 135000 + 4000000 - 1000000);
  s.saldos.push({ conta: 'Banco', value: 90000, date: '2026-12-03' }); // saldo digitado mais novo vence o extrato
  const b2 = C.caixa(s).find(c => c.conta === 'Banco'); assert.equal(b2.fonte, 'digitado'); assert.equal(b2.valor, 120000);
  assert.equal(C.caixa(s, '2026-11-30').find(c => c.conta === 'Banco').valor, 100000);
});

test('foto do mês: grava, atualiza só se mudou e respeita mês lançado à mão', () => {
  const s = emptyState(); s.assets = [{ value: 1000 }];
  assert.equal(C.registraMes(s, '2026-12'), true); assert.equal(C.registraMes(s, '2026-12'), false);
  s.assets[0].value = 2000; assert.equal(C.registraMes(s, '2026-12'), true); assert.equal(s.snapshots[0].invest, 2000);
  s.snapshots.push({ ym: '2026-11', invest: 500, caixa: -100, bens: 0, dividas: 0, manual: true }); s.snapshots.sort((a, b) => a.ym.localeCompare(b.ym));
  assert.equal(C.registraMes(s, '2026-11'), false);
  const sr = C.serie(s.snapshots); assert.equal(sr[0].total, 400); assert.equal(sr[1].dif, 1600); assert.equal(sr[1].difPct, 400);
  assert.equal(C.registraMes(emptyState(), '2026-12'), false); // nada para fotografar
});

test('taxa de poupança e comparação com o mês anterior e o ano passado', () => {
  const s = emptyState();
  s.tx = [tx('2025-11-10', 500000, '_receita'), tx('2025-11-11', -440000, 'moradia'), tx('2026-10-10', 500000, '_receita'), tx('2026-10-11', -430000, 'moradia'), tx('2026-11-10', 500000, '_receita'), tx('2026-11-11', -410000, 'moradia'), tx('2026-11-12', -100000, '_transf')];
  assert.equal(C.taxaPoupanca(F.summary(s, '2026-11')), 18); assert.equal(C.taxaPoupanca({ income: 0, spend: 10 }), null);
  const c = C.comparaPoupanca(F.summary, s, '2026-11'); assert.equal(Math.round(c.ant.taxa), 14); assert.equal(Math.round(c.ano.taxa), 12);
  assert.deepEqual(C.frasesPoupanca(c), ['Você guardou 18% da renda, 4 pontos a mais que em outubro.', 'Em novembro de 2025 a taxa foi de 12%.']);
  assert.match(C.frasesPoupanca({ ...c, taxa: -5, ano: { taxa: null } })[0], /passaram da renda: a taxa de poupança ficou em -5%, 19 pontos a menos/);
  assert.equal(C.mesAntes('2026-01'), '2025-12'); assert.equal(C.mesAntes('2026-03', 12), '2025-03');
});

test('resumo do mês em frases: centro acima da mediana, maior gasto e patrimônio', () => {
  const s = emptyState(), ms = ['2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10'];
  s.tx = ms.flatMap((m, i) => [tx(m + '-05', 600000, '_receita'), tx(m + '-06', -(100000 + i * 1000), 'alimentacao'), tx(m + '-07', -50000, 'lazer')]);
  s.tx.push(tx('2026-11-05', 600000, '_receita'), tx('2026-11-06', -136500, 'alimentacao', 'Banco', 'MERCADO BOM'), tx('2026-11-07', -10000, 'lazer'), tx('2026-11-08', -300000, '_invest'));
  s.snapshots = [{ ym: '2026-10', invest: 1000000, caixa: 0, bens: 0, dividas: 0 }, { ym: '2026-11', invest: 1023000, caixa: 0, bens: 0, dividas: 0 }];
  const fr = C.frasesDoMes(F.summary, s, '2026-11').map(sp);
  assert.ok(fr.length >= 3 && fr.length <= 5, fr.join('\n'));
  assert.ok(fr.includes('Você gastou R$ 340 a mais em Alimentação que a sua média dos últimos 6 meses (R$ 1.025).'), fr.join('\n'));
  assert.ok(fr.some(f => f === 'O maior gasto do mês foi MERCADO BOM, de R$ 1.365, no dia 6.'));
  assert.ok(fr.some(f => f.startsWith('Você guardou 76% da renda')));
  assert.ok(fr.some(f => f === 'Seu patrimônio cresceu R$ 230 (2,3%) desde outubro.'));
  const fora = C.foraDoNormal(F.summary, s, '2026-11'); assert.equal(fora.abaixo[0].id, 'lazer');
  assert.ok(C.frasesDoMes(F.summary, emptyState(), '2026-11').length === 0);
});

test('copiar para planilha: tabulação, vírgula decimal e patrimônio', () => {
  const s = emptyState(); s.tx = [tx('2026-11-10', 500000, '_receita'), tx('2026-11-11', -410050, 'moradia')]; s.snapshots = [{ ym: '2026-11', invest: 123456, caixa: 0, bens: 0, dividas: 0 }, { ym: '2026-12', invest: 1, caixa: 0, bens: 0, dividas: 0 }];
  const l = C.planilha(F.summary, s).trim().split('\n');
  assert.equal(l[0], 'Mês\tReceitas\tGastos\tSobra\tTaxa de poupança\tPatrimônio líquido');
  assert.equal(l[1], '2026-11\t5000,00\t4100,50\t899,50\t18,0%\t1234,56'); assert.equal(l[2], '2026-12\t0,00\t0,00\t0,00\t\t0,01');
});

test('independência: número, prazo, projeção e quanto custa esperar', () => {
  assert.equal(C.numeroIF(500000, 400), 150000000); assert.equal(C.numeroIF(500000, 400, 200000), 90000000); assert.equal(C.numeroIF(100, 400, 500), 0);
  assert.equal(C.mesesAte(0, 1000, 0, 12000), 12); assert.equal(C.mesesAte(5000, 0, 0, 1000), 0); assert.equal(C.mesesAte(0, 0, 400, 1000), null);
  const r = C.jurosMes(400); assert.ok(Math.abs((1 + r) ** 12 - 1.04) < 1e-12);
  assert.ok(Math.abs(C.futuro(100000, 0, r, 12) - 104000) < 1e-6);
  const m = C.mesesAte(10000000, 200000, 400, 150000000); assert.ok(m > 300 && m < 360);
  const e = C.custoEsperar(10000000, 200000, 400, 150000000, m, [1, 3, 30]);
  assert.ok(e[0].possivel && e[0].extra > 0 && e[1].extra > e[0].extra); assert.equal(e[2].possivel, false);
  // conferência: com o novo aporte depois de 1 ano parado, chega ao número na mesma data
  const depois = C.futuro(C.futuro(10000000, 0, r, 12), e[0].aporte, r, m - 12); assert.ok(depois >= 150000000 && depois < 150000000 + e[0].aporte * 2);
  assert.deepEqual(C.custoEsperar(1, 1, 400, 0, 0, [1])[0].extra, 0);
  const x = C.independencia({ gasto: 500000, inss: 0, taxa: 400, atual: 10000000, aporte: 200000, juro: 400, media: 400, desvio: 1200, idade: 30, idadeMeta: 60 });
  assert.equal(x.alvo, 150000000); assert.equal(x.meses, m); assert.equal(x.horizonte, 30); assert.equal(x.linha.length, x.anosGraf + 1); assert.equal(x.linha[0], 10000000);
});

test('sorteio (Monte Carlo): determinístico com semente, percentis em ordem e chance coerente', () => {
  const a = C.cenarios({ p0: 10000000, aporte: 200000, alvo: 150000000, media: 400, desvio: 1200, anos: 30, seed: 7 }), b = C.cenarios({ p0: 10000000, aporte: 200000, alvo: 150000000, media: 400, desvio: 1200, anos: 30, seed: 7 });
  assert.deepEqual(a, b); assert.equal(a.p10.length, 31);
  assert.ok(a.p10.every((v, i) => v <= a.p50[i] && a.p50[i] <= a.p90[i]));
  assert.ok(a.chance > 0.2 && a.chance < 0.9, String(a.chance));
  const sem = C.cenarios({ p0: 0, aporte: 1000, alvo: 1e9, media: 0, desvio: 0, anos: 5, seed: 1 }); assert.equal(sem.chance, 0); assert.equal(sem.p50[5], 60000);
  const ja = C.cenarios({ p0: 10, aporte: 0, alvo: 5, media: 0, desvio: 1000, anos: 3, ate: 0 }); assert.equal(ja.chance, 1);
});
