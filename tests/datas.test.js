import test from 'node:test'; import assert from 'node:assert/strict';
import * as D from '../js/datas-calc.js';
import * as I from '../js/ir-calc.js';
import * as C from '../js/cotacoes-calc.js';

test('Páscoa e feriados móveis de 2026 e 2027', () => {
  assert.equal(D.pascoa(2026), '2026-04-05'); assert.equal(D.pascoa(2027), '2027-03-28'); assert.equal(D.pascoa(2024), '2024-03-31'); assert.equal(D.pascoa(2019), '2019-04-21');
  const b26 = D.feriados(2026, 'bancario'), b27 = D.feriados(2027, 'bancario');
  for (const d of ['2026-02-16', '2026-02-17', '2026-04-03', '2026-06-04']) assert.ok(b26.has(d), d);
  for (const d of ['2027-02-08', '2027-02-09', '2027-03-26', '2027-05-27']) assert.ok(b27.has(d), d);
  assert.equal(D.cinzas(2026), '2026-02-18'); assert.equal(D.cinzas(2027), '2027-02-10');
  assert.equal(D.feriado('2027-03-26'), 'Sexta-feira Santa (Paixão de Cristo)'); assert.equal(D.feriado('2027-02-08'), '', 'Carnaval não é feriado nacional');
  assert.equal(D.feriado('2027-02-08', 'bancario'), 'Carnaval (segunda-feira)');
});

test('listas: 10 nacionais, 13 bancários + 31/12, B3 com 24/12', () => {
  const n = D.feriados(2026); assert.equal(n.size, 10); assert.deepEqual([...n.keys()][0], '2026-01-01');
  assert.equal(D.feriados(2026, 'bancario').size, 14); assert.ok(D.feriados(2026, 'bancario').has('2026-12-31')); assert.ok(!n.has('2026-12-31'));
  assert.equal(D.feriados(2027, 'b3').size, 15); assert.ok(D.feriados(2027, 'b3').has('2027-12-24'));
  assert.equal(D.feriados(2023).has('2023-11-20'), false); assert.equal(D.feriados(2024).has('2024-11-20'), true);
  assert.ok(D.feriadoFixo('2026-11-20')); assert.ok(!D.feriadoFixo('2023-11-20')); assert.ok(!D.feriadoFixo('2026-04-03'));
  const ks = [...D.feriados(2027, 'b3').keys()]; assert.deepEqual(ks, [...ks].sort());
});

test('dia útil, dia útil bancário e próximo dia útil', () => {
  assert.equal(D.ehDiaUtil('2026-12-31'), true, '31/12 é útil fora do banco'); assert.equal(D.ehDiaUtilBancario('2026-12-31'), false);
  assert.equal(D.ehDiaUtil('2027-01-02'), false); assert.equal(D.ehDiaUtil('2027-01-02', { sabado: true }), true); assert.equal(D.ehDiaUtil('2027-01-03', { sabado: true }), false);
  assert.equal(D.ehDiaUtil('2027-02-08'), true); assert.equal(D.ehDiaUtilBancario('2027-02-08'), false);
  assert.equal(D.ehDiaUtil('2027-07-09', { extras: ['2027-07-09'] }), false); assert.equal(D.ehDiaUtil('2027-07-09', { extras: new Set(['2027-07-09']) }), false);
  assert.equal(D.vencimentoBancario('2026-11-15'), '2026-11-16'); assert.equal(D.vencimentoBancario('2026-12-31'), '2027-01-04');
  assert.equal(D.vencimentoBancario('2027-02-08'), '2027-02-10'); assert.equal(D.vencimentoBancario('2027-03-10'), '2027-03-10');
  assert.equal(D.proximoDiaUtil('2027-03-10', { depois: true }), '2027-03-11'); assert.equal(D.proximoDiaUtil('2027-04-02'), '2027-04-02');
  assert.equal(D.diaUtilAnterior('2027-01-03'), '2026-12-31'); assert.equal(D.diaUtilAnterior('2027-01-03', { tipo: 'bancario' }), '2026-12-30');
  assert.equal(D.diaUtilAnterior('2027-03-29', { antes: true }), '2027-03-25');
});

test('5º dia útil do salário (sábado conta) e último dia útil', () => {
  assert.equal(D.quintoDiaUtil(2027, 1), '2027-01-07'); assert.equal(D.quintoDiaUtil(2026, 11), '2026-11-07'); assert.equal(D.quintoDiaUtil(2026, 8), '2026-08-06');
  assert.equal(D.quintoDiaUtil(2026, 4), '2026-04-07', 'Sexta-feira Santa em 3/4 não conta'); assert.equal(D.quintoDiaUtil(2027, 2), '2027-02-05', 'Carnaval não é feriado do salário');
  assert.equal(D.quintoDiaUtil(2027, 1, ['2027-01-05']), '2027-01-08', 'feriado municipal');
  assert.equal(D.nDiaUtil(2027, 1, 1), '2027-01-04'); assert.equal(D.nDiaUtil(2027, 1, 1, { sabado: true }), '2027-01-02'); assert.equal(D.nDiaUtil(2027, 2, 30), '');
  assert.equal(D.ultimoDiaUtil(2026, 12), '2026-12-31'); assert.equal(D.ultimoDiaUtil(2026, 12, { tipo: 'bancario' }), '2026-12-30');
  assert.equal(D.ultimoDiaUtil(2027, 10), '2027-10-29'); assert.equal(D.ultimoDiaUtil(2027, 7), '2027-07-30');
});

test('contagem e soma de dias úteis', () => {
  assert.equal(D.diasUteisEntre('2026-12-31', '2027-01-08'), 5); assert.equal(D.diasUteisEntre('2027-01-08', '2026-12-31'), -5); assert.equal(D.diasUteisEntre('2027-01-08', '2027-01-08'), 0);
  assert.equal(D.diasUteisEntre('2027-01-01', '2027-12-31', { tipo: 'bancario' }), 250);
  assert.equal(D.diasUteisEntre('2026-01-01', '2026-12-31', { tipo: 'bancario' }), 248);
  assert.equal(D.somaDiasUteis('2026-12-30', 1, { tipo: 'bancario' }), '2027-01-04'); assert.equal(D.somaDiasUteis('2027-01-04', -1), '2026-12-31');
  assert.equal(D.somaDiasUteis('2027-02-05', 1, { tipo: 'bancario' }), '2027-02-10');
});

test('datas: validação e auxiliares', () => {
  assert.ok(D.ehData('2027-02-28')); assert.ok(!D.ehData('2027-02-29')); assert.ok(D.ehData('2028-02-29')); assert.ok(!D.ehData('2027-2-1')); assert.ok(!D.ehData(null));
  assert.equal(D.somaDias('2026-12-31', 1), '2027-01-01'); assert.equal(D.diasNoMes(2028, 2), 29); assert.equal(D.diaSemana('2027-01-01'), 5);
});

test('IR das ações e cotações usam o mesmo calendário sem mudar resultados', () => {
  assert.equal(I.feriadoFixo, D.feriadoFixo);
  assert.equal(I.vencimento('2026-02'), '2026-03-31'); assert.equal(I.vencimento('2026-09'), '2026-10-30'); assert.equal(I.vencimento('2026-11'), '2026-12-31');
  assert.equal(I.vencimento('2027-03'), '2027-04-30'); assert.equal(I.vencimento('2027-08'), '2027-09-30');
  assert.deepEqual([...C.feriadosB3(2026)].sort(), ['2026-01-01', '2026-02-16', '2026-02-17', '2026-04-03', '2026-04-21', '2026-05-01', '2026-06-04', '2026-09-07', '2026-10-12', '2026-11-02', '2026-11-15', '2026-11-20', '2026-12-24', '2026-12-25', '2026-12-31']);
});
