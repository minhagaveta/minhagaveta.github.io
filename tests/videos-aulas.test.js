import test from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VIDEOS, AVISO } from '../js/videos-aulas.js';
import { problemas, duracaoVideo, AVISO_AULA } from '../js/video.js';

const AVISO_REGRAS = 'Conteúdo educativo. Não é recomendação de investimento. Cada pessoa tem um perfil e objetivos diferentes.';
// Nomes das ilustrações: lidos do texto de js/navegacao.js (o módulo usa o DOM e não é importado no Node).
const nav = readFileSync(new URL('../js/navegacao.js', import.meta.url), 'utf8');
const bloco = nav.slice(nav.indexOf('const ILU = {'), nav.indexOf('\n};', nav.indexOf('const ILU = {')));
const ILU = new Set([...bloco.matchAll(/^ {2}(?:'([a-z0-9-]+)'|([a-z0-9]+)): \[/gm)].map(m => m[1] || m[2]));
const TELAS = new Set(['metas', 'dividas', 'simuladores', 'carteira', 'perfil', 'plano']);
const PROIBIDAS = [/vale a pena/i, /melhor investimento/i, /garantid[oa]/i, /voc[eê] tem direito/i];
const textos = v => [v.titulo, v.resumo, v.aviso, ...v.cenas.flatMap(c => [c.texto, c.grande, c.alt])].filter(Boolean);
// Duas estimativas da narração: a do player (palavras por segundo) e uma por caracteres (os números lidos por extenso alongam a fala).
const duracoes = v => [duracaoVideo(v) / 1000, v.cenas.reduce((s, c) => s + c.texto.length, 0) / 14 + v.cenas.length * 0.6];

test('as ilustrações do app foram lidas', () => { assert.ok(ILU.size > 40, `só ${ILU.size}`); for (const k of ['metas', 'rendafixa', 'carteira', 'a-dinheiro']) assert.ok(ILU.has(k), k); });

test('de 8 a 10 aulas, ids únicos em kebab, tipo aula, título e resumo de uma frase', () => {
  assert.ok(VIDEOS.length >= 8 && VIDEOS.length <= 10, `${VIDEOS.length} aulas`);
  assert.equal(new Set(VIDEOS.map(v => v.id)).size, VIDEOS.length);
  for (const v of VIDEOS) {
    assert.match(v.id, /^[a-z0-9]+(-[a-z0-9]+)*$/, v.id); assert.equal(v.tipo, 'aula', v.id);
    assert.ok(v.titulo?.length > 5, v.id); assert.ok(v.resumo?.endsWith('.'), v.id);
    assert.equal(v.resumo.slice(0, -1).includes('. '), false, `${v.id}: resumo com mais de uma frase`);
  }
});

test('cada aula: 6 a 12 cenas, texto de até 220 caracteres e de 60 a 120 segundos', () => {
  for (const v of VIDEOS) {
    assert.ok(v.cenas.length >= 6 && v.cenas.length <= 12, `${v.id}: ${v.cenas.length} cenas`);
    for (const c of v.cenas) {
      assert.equal(typeof c.texto, 'string', v.id); assert.ok(c.texto.length > 0 && c.texto.length <= 220, `${v.id}: ${c.texto.length} caracteres`);
      assert.ok(/[.!?]$/.test(c.texto), `${v.id}: cena sem ponto final`);
      for (const k of Object.keys(c)) assert.ok(['texto', 'img', 'alt', 'ilu', 'grande', 'destaque', 'abrir'].includes(k), `${v.id}: campo ${k}`);
      if (c.img) assert.match(c.img, /^img\/videos\/[a-z0-9-]+\.(jpg|png|webp)$/, v.id);
    }
    for (const d of duracoes(v)) assert.ok(d >= 60 && d <= 120, `${v.id}: cerca de ${Math.round(d)} s`);
  }
});

test('o formato passa na conferência do player (js/video.js)', () => {
  for (const v of VIDEOS) assert.deepEqual(problemas(v, { ilus: [...ILU] }), [], v.id);
});

test('toda ilustração existe no ILU de js/navegacao.js', () => {
  for (const v of VIDEOS) for (const c of v.cenas) if (c.ilu) assert.ok(ILU.has(c.ilu), `${v.id}: ${c.ilu}`);
});

test('"abrir" leva a uma tela relacionada que existe', () => {
  for (const v of VIDEOS) {
    const abre = v.cenas.filter(c => c.abrir);
    assert.ok(abre.length >= 1, `${v.id}: sem botão para abrir uma tela`);
    for (const { abrir } of abre) {
      assert.ok(Array.isArray(abrir) && TELAS.has(abrir[0]), `${v.id}: ${abrir}`);
      assert.ok(abrir.length === 1 || (abrir.length === 2 && typeof abrir[1] === 'object' && !Array.isArray(abrir[1])), v.id);
      if (abrir[0] === 'simuladores') assert.equal(abrir[1]?.modo, 'rendafixa', v.id);
    }
  }
});

test('toda aula termina com o aviso de conteúdo educativo', () => {
  assert.equal(AVISO, AVISO_REGRAS); assert.equal(AVISO_AULA, AVISO_REGRAS);
  for (const v of VIDEOS) { assert.equal(v.aviso, AVISO_REGRAS, v.id); assert.equal(v.cenas.at(-1).texto, AVISO_REGRAS, v.id); }
});

test('nenhuma frase proibida', () => {
  for (const v of VIDEOS) for (const t of textos(v)) for (const p of PROIBIDAS) assert.doesNotMatch(t, p, `${v.id}: ${t}`);
});

test('os números dos exemplos batem com as contas', () => {
  const tudo = id => VIDEOS.find(v => v.id === id).cenas.map(c => `${c.grande || ''} ${c.texto}`).join(' ');
  const reais = x => Math.round(x).toLocaleString('pt-BR');
  const fv = (p, i, n) => p * ((1 + i) ** n - 1) / i;
  const juros = tudo('aula-juros-compostos');
  for (const n of [1, 2, 10, 30]) assert.ok(juros.includes(`R$ ${reais(1000 * 1.1 ** n)}`), `juros ${n} anos`);
  assert.equal(Math.round(fv(200, 0.005, 480) / 1000), 398); assert.equal(Math.round(fv(200, 0.005, 360) / 1000), 201);
  assert.ok(juros.includes('R$ 398 mil') && juros.includes('R$ 201 mil') && juros.includes('R$ 96 mil') && juros.includes('R$ 72 mil'));
  assert.ok(Math.abs(fv(200, 0.005, 360) / fv(200, 0.005, 480) - 0.5) < 0.02, 'cerca de metade');
  assert.ok(tudo('aula-reserva-emergencia').includes('R$ 18.000') && 18000 / 500 === 36);
  assert.equal(Math.round(fv(300, 0.005, 12) / 100) * 100, 3700);
  const div = tudo('aula-divida-cara'); assert.ok(div.includes(`R$ ${reais(1000 * 1.08 ** 12)}`)); assert.ok(1.08 ** 12 - 1 > 1.5);
  const custos = tudo('aula-custos-indice');
  assert.equal(Math.round(10000 * 1.08 ** 20 / 100) * 100, 46600); assert.equal(Math.round(10000 * 1.077 ** 20 / 100) * 100, 44100); assert.equal(Math.round(10000 * 1.06 ** 20 / 100) * 100, 32100);
  assert.equal(Math.round((10000 * 1.077 ** 20 - 10000 * 1.06 ** 20) / 1000), 12);
  assert.ok(custos.includes('R$ 46.600') && custos.includes('R$ 44.100') && custos.includes('R$ 32.100'));
  assert.equal(Math.round(30 / 70 * 100), 43); assert.ok(tudo('aula-entenda-longo-prazo').includes('43%'));
  const infl = tudo('aula-inflacao-juro-real');
  assert.ok(infl.includes(`R$ ${reais(1000 / 1.05 ** 10)}`)); assert.ok(infl.includes(((1.10 / 1.05 - 1) * 100).toFixed(2).replace('.', ',') + '%'));
  const dobra = Math.log(2) / Math.log(1.05); assert.ok(dobra > 14 && dobra < 14.5);
  assert.ok(tudo('aula-erros-emocoes').includes(((1.05 ** 12 - 1) * 100).toFixed(1).replace('.', ',') + '% ao ano'));
});
