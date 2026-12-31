import test from 'node:test'; import assert from 'node:assert/strict';
import * as H from '../js/holerite-calc.js';
import * as C from '../js/clt-calc.js';

const T = C.tabela(2026);
const conf = (h, t = T) => H.conferir({ mes: '2026-11', tipo: 'mensal', dependentes: 0, ...h }, t);
const linha = (c, id) => c.linhas.find(l => l.id === id);

test('3.000 com VT: INSS 248,60, IR 0, VT 180,00 e FGTS 240,00, tudo confere', () => {
  const e = H.esperado({ mes: '2026-11', tipo: 'mensal', bruto: 300000, vt: true }, T);
  assert.deepEqual([e.inss, e.ir, e.vt, e.fgts], [24860, 0, 18000, 24000]);
  const c = conf({ bruto: 300000, vt: true, inssVisto: 24860, irVisto: 0, vtVisto: 18000, fgtsMes: 24000 });
  assert.equal(c.status, 'ok'); assert.ok(c.linhas.every(l => l.status === 'ok'));
});

test('1.621 com VT: INSS 121,58, VT 97,26, FGTS 129,68; aprendiz 2% = 32,42', () => {
  const e = H.esperado({ mes: '2026-11', bruto: 162100, vt: true }, T);
  assert.deepEqual([e.inss, e.vt, e.fgts], [12158, 9726, 12968]);
  assert.equal(H.fgtsEsperado({ bruto: 162100, aprendiz: true }), 3242);
  assert.equal(H.fgtsEsperado({ bruto: 300000, outras: 30000 }), 26400, 'horas extras entram no FGTS');
  assert.equal(H.fgtsEsperado({ bruto: 300000, afastado: true }), 0);
  assert.equal(H.fgtsEsperado({ tipo: 'decimo1', bruto: 150000 }), 12000);
});

test('redução da Lei 15.270: 5.000 zera; 5.000,01 zera; 6.000 dá 385,10; 7.350 e 7.350,01 dão 884,13; 15.000 dá 2.944,55', () => {
  const e5 = H.esperado({ mes: '2026-11', bruto: 500000 }, T); assert.equal(e5.irrf.imposto, 31289); assert.equal(e5.irrf.reducao, 31289); assert.equal(e5.ir, 0);
  const e51 = H.esperado({ mes: '2026-11', bruto: 500001 }, T); assert.equal(e51.ir, 0); assert.equal(e51.inss, 50152);
  const e6 = H.esperado({ mes: '2026-11', bruto: 600000 }, T); assert.equal(e6.inss, 64151); assert.equal(e6.irrf.imposto, 56485); assert.equal(e6.irrf.reducao, 17975); assert.equal(e6.ir, 38510);
  assert.equal(H.esperado({ mes: '2026-11', bruto: 600000, dependentes: 2 }, T).ir, 28083);
  for (const b of [735000, 735001]) { const e = H.esperado({ mes: '2026-11', bruto: b }, T); assert.equal(e.irrf.reducao, 0); assert.equal(e.ir, 88413, String(b)); }
  const e15 = H.esperado({ mes: '2026-11', bruto: 1500000 }, T); assert.equal(e15.inss, 98809); assert.equal(e15.ir, 294455);
});

test('dependentes não cadastrados: 385,10 para quem tem 2 dependentes (diferença 104,27)', () => {
  const c = conf({ bruto: 600000, dependentes: 2, inssVisto: 64151, irVisto: 38510 });
  const ir = linha(c, 'ir'); assert.equal(ir.status, 'dif'); assert.equal(ir.dif, 10427); assert.equal(10427, Math.round(2 * 18959 * 0.275));
  assert.equal(ir.motivos[0].id, 'dependentes'); assert.equal(ir.motivos[0].k, 0); assert.match(ir.motivos[0].texto, /nenhum dependente.*cadastrados no RH.*R\$ 104,27/);
  assert.equal(c.status, 'dif'); assert.equal(H.motivos(c.linhas)[0].linha, 'ir');
});

test('INSS chapado: 14% × 6.000 = 840 em vez de 641,51', () => {
  const c = conf({ bruto: 600000, inssVisto: 84000, irVisto: 38510 }), l = linha(c, 'inss');
  assert.equal(l.status, 'dif'); assert.equal(l.motivos[0].id, 'chapado'); assert.match(l.motivos[0].texto, /14% sobre o salário inteiro/);
  assert.ok(linha(c, 'ir').status === 'ok');
});

test('tolerâncias: até 5 centavos confere, até R$ 1 é arredondamento', () => {
  assert.equal(H.classifica(5), 'ok'); assert.equal(H.classifica(-6), 'arred'); assert.equal(H.classifica(100), 'arred'); assert.equal(H.classifica(101), 'dif');
  assert.equal(linha(conf({ bruto: 300000, inssVisto: 24900 }), 'inss').status, 'arred');
});

test('empresa usou deduções legais quando o simplificado era melhor: atenção, não erro', () => {
  // 3.500: legal 3.500 − 316,10 = 3.183,90 → 15% − 394,16 = 83,43; simplificado 2.892,80 → 15% − 394,16 = 39,76. Redução zera os dois (até 5 mil).
  // Sem redução para mostrar: usar 7.400 (acima de 7.350), onde a redução não vale.
  const e = H.esperado({ mes: '2026-11', bruto: 740000 }, T);
  assert.equal(e.irrf.metodo, 'legal'); // com salário alto o legal ganha: sem caso aqui
  // Caso real do simplificado: salário 3.200 e 0 dependentes, ano sem redução (tabela de teste sem a lei 15.270).
  const T0 = { ...T, reducao: null }, e2 = H.esperado({ mes: '2026-11', bruto: 320000 }, T0);
  assert.equal(e2.irrf.metodo, 'simplificado');
  const c = H.conferir({ mes: '2026-11', tipo: 'mensal', bruto: 320000, inssVisto: e2.inss, irVisto: e2.irrf.legal.imposto }, T0), l = linha(c, 'ir');
  assert.equal(l.status, 'atencao'); assert.equal(l.motivos[0].id, 'simplificado'); assert.match(l.motivos[0].texto, /pagou R\$ .* a mais.*volta na declaração/);
  assert.equal(c.status, 'atencao');
});

test('redução não aplicada', () => {
  const c = conf({ bruto: 600000, inssVisto: 64151, irVisto: 56485 });
  assert.ok(linha(c, 'ir').motivos.some(m => m.id === 'semReducao'));
});

test('janeiro de 2027 com tabela provisória: nada fica vermelho', () => {
  const T7 = C.tabela(2027), c = H.conferir({ mes: '2027-01', tipo: 'mensal', bruto: 600000, inssVisto: 84000, irVisto: 38510 }, T7);
  assert.equal(c.provisorio, true); assert.equal(linha(c, 'inss').status, 'aconfirmar'); assert.notEqual(c.status, 'dif');
  // 2026 → 2027 sem tabela anterior diferente: o detector do ano anterior não aparece à toa.
  assert.ok(!linha(c, 'inss').motivos.some(m => m.id === 'anoAnterior'));
});

test('holerite de janeiro feito com a tabela do ano anterior (tabela fictícia diferente)', () => {
  const T25 = { ...C.TABELAS[2026], ano: 2025, inss: { ...C.TABELAS[2026].inss, faixas: [[151800, 7.5], [279388, 9], [419083, 12], [815741, 14]], teto: 815741 } };
  C.TABELAS[2025] = T25;
  try {
    const visto = C.inss(600000, T25).valor, c = H.conferir({ mes: '2026-01', tipo: 'mensal', bruto: 600000, inssVisto: visto }, C.tabela(2026));
    assert.ok(linha(c, 'inss').motivos.some(m => m.id === 'anoAnterior'), JSON.stringify(linha(c, 'inss')));
  } finally { delete C.TABELAS[2025]; }
});

test('13º: 2ª parcela de 6.000 com IR à parte (INSS 641,51, IR 385,10, parcela 1.973,39); FGTS da 1ª parcela 1.500 = 120,00', () => {
  const e = H.esperado({ mes: '2026-12', tipo: 'decimo2', bruto: 600000, primeira: 300000 }, T);
  assert.equal(e.inss, 64151); assert.equal(e.ir, 38510); assert.equal(600000 - 300000 - e.inss - e.ir, 197339); assert.equal(e.fgts, 24000);
  assert.equal(C.decimo({ salario: 600000 }, T).segunda, 197339);
  const e1 = H.esperado({ mes: '2026-11', tipo: 'decimo1', bruto: 150000 }, T); assert.equal(e1.fgts, 12000); assert.equal(e1.inss, null);
  const c = H.conferir({ mes: '2026-11', tipo: 'decimo1', bruto: 150000, fgtsMes: 12000 }, T); assert.equal(c.linhas.length, 1); assert.equal(c.status, 'ok');
});

test('férias no mês: conferência parcial, sem vermelho', () => {
  const c = conf({ tipo: 'ferias', bruto: 300000, inssVisto: 50000, irVisto: 9000 });
  assert.equal(c.status, 'parcial'); assert.ok(c.linhas.every(l => l.status !== 'dif'));
});

test('VT acima de 6% não bate; abaixo é normal', () => {
  const a = linha(conf({ bruto: 300000, vt: true, vtVisto: 25000 }), 'vt'); assert.equal(a.status, 'dif'); assert.match(a.motivos[0].texto, /6%/);
  const b = linha(conf({ bruto: 300000, vt: true, vtCusto: 12000, vtVisto: 12000 }), 'vt'); assert.equal(b.status, 'ok'); assert.match(b.nota, /passagem custa menos/);
});

test('FGTS do holerite sem as horas extras', () => {
  const l = linha(conf({ bruto: 300000, outras: 30000, fgtsMes: 24000 }), 'fgts'); assert.equal(l.esperado, 26400); assert.equal(l.status, 'dif'); assert.equal(l.motivos[0].id, 'semExtras');
});

test('lerHolerite: linhas de proventos e descontos e o rodapé em colunas', () => {
  const t = `EMPRESA EXEMPLO LTDA   CNPJ 00.000.000/0001-00
Folha mensal   Referência: Novembro/2026
Cód  Descrição            Ref.     Vencimentos   Descontos
001  SALARIO BASE         30,00    3.000,00
050  HORAS EXTRAS 50%     10,00    204,55
901  INSS                 9,05                   271,28
902  IRRF                 7,50                   0,00
910  VALE TRANSPORTE      6,00                   180,00
Total de Vencimentos 3.204,55   Total de Descontos 451,28
Valor Líquido 2.753,27
Salário Base   Sal. Contr. INSS   Base Cálc. FGTS   F.G.T.S do Mês   Base Cálc. IRRF   Faixa IRRF
3.000,00   3.204,55   3.204,55   256,36   2.933,27   7,50`;
  const x = H.lerHolerite(t);
  assert.equal(x.mes, '2026-11'); assert.equal(x.bruto, 300000); assert.equal(x.outras, 20455); assert.equal(x.inss, 27128); assert.equal(x.irrf, 0); assert.equal(x.vt, 18000);
  assert.equal(x.base.inss, 320455); assert.equal(x.base.fgts, 320455); assert.equal(x.fgtsMes, 25636); assert.equal(x.base.irrf, 293327); assert.equal(x.liquido, 275327); assert.equal(x.tipo, 'mensal');
  const c = conf({ bruto: x.bruto, outras: x.outras, base: x.base, inssVisto: x.inss, irVisto: x.irrf, vtVisto: x.vt, vt: true, fgtsMes: x.fgtsMes });
  assert.equal(linha(c, 'inss').esperado, C.inss(320455, T).valor); assert.equal(linha(c, 'fgts').status, 'ok');
});

test('lerHolerite: rótulo e valor na mesma linha, 13º e férias, texto sem números', () => {
  const x = H.lerHolerite('Mês: 12/2026\nDependentes IR: 2\n13º Salário 2ª parcela 3.000,00\nINSS 13º Salário 641,51\nIRRF 13º Salário 385,10\nBase INSS: 6.000,00');
  assert.equal(x.mes, '2026-12'); assert.equal(x.tipo, 'decimo2'); assert.equal(x.dependentes, 2); assert.equal(x.inss, 64151); assert.equal(x.irrf, 38510); assert.equal(x.base.inss, 600000);
  assert.equal(H.lerHolerite('Férias 30 dias 3.000,00\nSalário 3.000,00').tipo, 'ferias');
  const v = H.lerHolerite('olá, sem números aqui'); assert.equal(v.achados, 0); assert.equal(v.bruto, null);
  assert.equal(H.lerHolerite('').achados, 0); assert.equal(H.lerHolerite(null).achados, 0);
  assert.equal(H.lerHolerite('INSS -248,60').inss, null, 'negativo não vira desconto');
});

test('extrato do FGTS: casa pela competência e ignora JAM e distribuição de resultado', () => {
  const t = `Extrato FGTS - Conta vinculada
18/11/2026  DEPOSITO 102026     240,00     5.240,00
10/12/2026  CREDITO DE JAM      10,50      5.250,50
15/12/2026  DEPOSITO 112026     240,00     5.490,50
20/12/2026  DISTRIBUICAO DE RESULTADO 2025   88,00   5.578,50
16/12/2026  Depósito competência 11/2026 R$ 22,00`;
  const x = H.lerExtratoFgts(t, '2026-11'); assert.equal(x.valor, 26200); assert.equal(x.achouDepositos, true);
  assert.equal(H.lerExtratoFgts(t, '2026-10').valor, 24000);
  assert.equal(H.lerExtratoFgts(t, '2026-09').valor, null);
  assert.equal(H.lerExtratoFgts('DEPÓSITO NOV/2026 264,00', '2026-11').valor, 26400);
  assert.equal(H.lerExtratoFgts('nada aqui', '2026-11').achouDepositos, false);
});

test('situação do FGTS, prazo do dia 20 e dois meses sem depósito', () => {
  assert.equal(H.prazoFgts('2026-11'), '2026-12-20'); assert.equal(H.prazoFgts('2026-12'), '2027-01-20');
  assert.equal(H.diaAvisoFgts('2026-11'), '2026-12-21'); assert.equal(H.diaAvisoFgts('2027-01'), '2027-02-22', '21/02/2027 é domingo');
  const r = (mes, fgtsVisto) => ({ mes, tipo: 'mensal', fgtsEsperado: 24000, fgtsVisto });
  assert.equal(H.situacaoFgts(r('2026-11', null), '2026-12-10'), 'aguarda'); assert.equal(H.situacaoFgts(r('2026-11', null), '2026-12-21'), 'conferir');
  assert.equal(H.situacaoFgts(r('2026-11', 24000)), 'caiu'); assert.equal(H.situacaoFgts(r('2026-11', 0)), 'nao'); assert.equal(H.situacaoFgts(r('2026-11', 20000)), 'diferente');
  assert.deepEqual(H.semDepositoSeguido([r('2026-09', 0), r('2026-10', 0), r('2026-11', 24000)]), { de: '2026-09', ate: '2026-10' });
  assert.equal(H.semDepositoSeguido([r('2026-08', 0), r('2026-10', 0)]), null);
});

test('guardar e normaliza: só números, uma por mês e tipo, 24 no máximo', () => {
  const c = conf({ bruto: 300000, inssVisto: 24860, irVisto: 0 }), reg = H.registro({ mes: '2026-11', tipo: 'mensal', bruto: 300000, inssVisto: 24860, irVisto: 0 }, c);
  assert.deepEqual(Object.keys(reg).sort(), ['ano_tabela', 'bruto', 'fgtsEsperado', 'fgtsVisto', 'inssVisto', 'irVisto', 'mes', 'status', 'tipo', 'tributaveis', 'vtVisto']);
  let l = []; for (let i = 0; i < 30; i++) l = H.guardar(l, { ...reg, mes: H.somaMes('2024-01', i) });
  assert.equal(l.length, 24); assert.equal(l[0].mes, '2024-07');
  l = H.guardar(l, { ...reg, mes: '2026-06', status: 'dif' }); assert.equal(l.filter(x => x.mes === '2026-06').length, 1);
  const n = C.normaliza({ clt: { holerites: [...l, { mes: 'xx', bruto: 1 }, { mes: '2026-01', bruto: -5, status: 'lixo', fgtsVisto: 'a', texto: 'segredo', cpf: '123' }, null] } }).clt.holerites;
  assert.equal(n.length, 24); const j = n.find(x => x.mes === '2026-01'); assert.equal(j.bruto, 0); assert.equal(j.status, 'sem'); assert.equal(j.fgtsVisto, null); assert.equal(j.texto, undefined); assert.equal(j.cpf, undefined);
});

test('lembretes do FGTS: dia 21 só sem FGTS visto', () => {
  const s = { clt: { holerites: [{ mes: '2026-11', tipo: 'mensal', fgtsEsperado: 24000, fgtsVisto: null }, { mes: '2026-10', tipo: 'mensal', fgtsEsperado: 24000, fgtsVisto: 24000 }] } };
  const l = H.lembretes(s, '2026-11-01', '2027-01-31');
  assert.equal(l.length, 1); assert.equal(l[0].data, '2026-12-21'); assert.equal(l[0].tipo, 'fgts'); assert.match(l[0].texto, /novembro/);
  assert.doesNotMatch(H.lembretes(s, '2026-11-01', '2027-01-31', { discreto: true })[0].texto, /novembro|R\$/);
  assert.deepEqual(H.lembretes({}, '2026-01-01', '2027-01-01'), []);
});
