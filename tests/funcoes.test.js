import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../js/funcoes-calc.js';

test('normaliza: padrão sem resposta mostra tudo', () => {
  const s = F.normaliza({});
  assert.equal(s.funcoes.resp, ''); assert.equal(s.funcoes.todas, false);
  assert.deepEqual(Object.keys(s.funcoes.tem).sort(), [...F.CHAVES].sort());
  assert.equal(F.aparece(s, 'filhos'), true);
});
test('normaliza descarta lixo', () => {
  const s = F.normaliza({ funcoes: { resp: 'ontem', todas: 'sim', tem: { filhos: 1, carro: true, xpto: true } } });
  assert.equal(s.funcoes.resp, ''); assert.equal(s.funcoes.todas, false); assert.equal(s.funcoes.tem.filhos, false); assert.equal(s.funcoes.tem.carro, true); assert.equal('xpto' in s.funcoes.tem, false);
});
test('respondido: esconde o que não marcou, mostra o que marcou', () => {
  const s = { ...F.normaliza({ funcoes: { resp: '2026-12-31', tem: { carro: true } } }) };
  assert.equal(F.aparece(s, 'carro'), true); assert.equal(F.aparece(s, 'filhos'), false); assert.equal(F.aparece(s, ['aluguel', 'carro']), true); assert.equal(F.aparece(s, undefined), true);
});
test('quem já usa continua vendo', () => {
  const s = { ...F.normaliza({ funcoes: { resp: '2026-12-31', tem: {} } }), mesada: { filhos: [{ id: 'a' }] }, split: { people: [{}, {}] }, contratos: { aluguel: [], saude: { plano: { valor: 1 } } }, assets: [{}] };
  assert.equal(F.aparece(s, 'filhos'), true); assert.equal(F.aparece(s, 'casal'), true); assert.equal(F.aparece(s, 'plano'), true); assert.equal(F.aparece(s, 'aluguel'), false); assert.equal(F.aparece(s, 'investe'), true); assert.equal(F.aparece(s, 'inss'), false);
});
test('mostrar todas', () => {
  const s = F.normaliza({ funcoes: { resp: '2026-12-31', todas: true, tem: {} } });
  assert.equal(F.aparece(s, 'filhos'), true);
});
