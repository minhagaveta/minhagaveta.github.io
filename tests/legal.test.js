import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import * as L from '../js/legal-calc.js';
import { emptyState, normalizeState } from '../js/state.js';
const pagina = n => readFileSync(new URL('../' + n, import.meta.url), 'utf8');

test('normaliza: só aceita data real e versão no formato certo', () => {
  assert.deepEqual(L.normaliza({}), { legal: null });
  assert.deepEqual(L.normaliza(null), { legal: null });
  assert.deepEqual(L.normaliza({ legal: { aceito: '2026-12-30', versao: '1.0', extra: 'x' } }), { legal: { aceito: '2026-12-30', versao: '1.0' } });
  for (const l of [{ aceito: '2026-02-30', versao: '1.0' }, { aceito: '30/12/2026', versao: '1.0' }, { aceito: '2026-12-30', versao: 'v1' }, { aceito: '2026-12-30' }, { aceito: '1999-01-01', versao: '1.0' }, 'texto', ['2026-12-30', '1.0'], { aceito: '2026-12-30', versao: '1.0.0.0' }, { aceito: 20261230, versao: 1 }])
    assert.deepEqual(L.normaliza({ legal: l }), { legal: null }, JSON.stringify(l));
});
test('estado: chave legal entra no estado vazio e sobrevive à normalização', () => {
  assert.equal(emptyState().legal, null);
  const s = normalizeState({ ...emptyState(), legal: { aceito: '2026-12-30', versao: '1.0' } });
  assert.deepEqual(s.legal, { aceito: '2026-12-30', versao: '1.0' });
  assert.equal(normalizeState({ ...emptyState(), legal: { aceito: 'ontem', versao: '1.0' } }).legal, null);
});
test('versão: comparação numérica e aviso só quando a aceita é anterior à atual', () => {
  assert.ok(L.comparaVersao('1.0', '1.1') < 0); assert.ok(L.comparaVersao('1.10', '1.9') > 0); assert.equal(L.comparaVersao('1', '1.0.0'), 0);
  assert.ok(L.comparaVersao('', '1.0') < 0); assert.ok(L.comparaVersao('2.0', 'xx') > 0);
  assert.equal(L.precisaAceite(null), true);
  assert.equal(L.precisaAceite({ aceito: '2026-12-30', versao: L.VERSAO }), false);
  assert.equal(L.precisaAceite({ aceito: '2026-12-30', versao: '0.9' }), true);
  assert.equal(L.precisaAceite({ aceito: '2027-01-01', versao: '99.0' }), false);
});
test('mudanças: todas sem aceite, nenhuma com a versão atual, e a lista termina na versão atual', () => {
  assert.equal(L.mudancasDesde('').length, L.MUDANCAS.length);
  assert.equal(L.mudancasDesde(L.VERSAO).length, 0);
  assert.equal(L.MUDANCAS.at(-1)[0], L.VERSAO); assert.equal(L.MUDANCAS.at(-1)[1], L.VIGENCIA);
  for (const [v, d, itens] of L.MUDANCAS) { assert.ok(L.versaoValida(v)); assert.ok(L.dataValida(d)); assert.ok(itens.length > 0); }
});
test('novo aceite usa a data local e a versão atual', () => {
  const a = L.novoAceite(new Date(2026, 11, 30, 23, 50));
  assert.deepEqual(a, { aceito: '2026-12-30', versao: L.VERSAO });
  assert.deepEqual(L.normaliza({ legal: a }).legal, a);
});
test('páginas públicas: versão e vigência iguais às do app, CSP sem script, sumário com destinos', () => {
  for (const n of ['privacidade.html', 'termos.html']) {
    const t = pagina(n);
    assert.ok(t.includes(`Versão ${L.VERSAO}, em vigor desde ${L.VIGENCIA.split('-').reverse().join('/')}`), n);
    assert.match(t, /Content-Security-Policy" content="default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self'/);
    assert.ok(!/<script|style="|onclick=|fonts\.googleapis/i.test(t), n + ' sem script nem estilo em linha');
    for (const [, id] of t.matchAll(/href="#([a-z-]+)"/g)) assert.ok(t.includes(`id="${id}"`), `${n}: destino #${id}`);
  }
  const p = pagina('privacidade.html'), te = pagina('termos.html');
  assert.match(p, /art\. 18/); assert.match(p, /ANPD/); assert.match(p, /São Paulo/);
  assert.match(te, /Resolução CVM nº 19/); assert.match(te, /Resolução CVM nº 20/); assert.match(te, /Powered by CoinGecko/); assert.match(te, /15 minutos/);
});
test('criador e controlador: Victor Rodrigues Heringer Ferreira nas duas páginas e na tela Sobre', () => {
  const nome = 'Victor Rodrigues Heringer Ferreira', p = pagina('privacidade.html'), te = pagina('termos.html');
  assert.ok(p.includes(nome) && te.includes(nome));
  assert.match(p, /Controlador: Victor Rodrigues Heringer Ferreira/); assert.match(p, /gaveta\.financeira@gmail\.com/); assert.match(te, /criada e é mantida por <strong>Victor Rodrigues Heringer Ferreira<\/strong>, pessoa física/);
  assert.match(pagina('js/planejar.js'), /'Criada e mantida por ', h\('strong', null, 'Victor Rodrigues Heringer Ferreira'\)/);
  assert.match(p, /45 minutos/); assert.ok(L.MUDANCAS.find(([v]) => v === '1.2')[2].some(t => t.includes(nome)), 'a mudança da versão 1.2 cita o criador');
});
