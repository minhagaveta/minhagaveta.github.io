// Tutoriais de uso (js/videos-tutoriais.js): formato, imagens no disco, contornos dentro da imagem e duração de cada vídeo.
// As imagens saem de tools/gerar-cenas-tutoriais.cjs.
import test from 'node:test'; import assert from 'node:assert/strict'; import { existsSync, statSync, readdirSync } from 'node:fs';
import { VIDEOS } from '../js/videos-tutoriais.js';
import * as V from '../js/video.js';

const raiz = new URL('../', import.meta.url);
// Telas que o botão "Abrir esta tela" pode abrir (as telas do app hoje).
const TELAS = ['visao', 'lancamentos', 'compromissos', 'trazer', 'contratos', 'mercado', 'plano', 'metas', 'dividas', 'dividir', 'mesada', 'viagem', 'carteira', 'cotacoes',
  'simuladores', 'perfil', 'trabalho', 'imposto', 'esquecido', 'inss', 'tutorial', 'seguranca', 'legal', 'fechamento', 'nota', 'patrimonio', 'previsto'];

test('tutoriais: 8 a 10, ids únicos, tipo, título e resumo', () => {
  assert.ok(VIDEOS.length >= 8 && VIDEOS.length <= 10, `${VIDEOS.length} tutoriais`);
  const ids = VIDEOS.map(v => v.id);
  assert.equal(new Set(ids).size, ids.length, 'ids repetidos');
  for (const v of VIDEOS) {
    assert.match(v.id, /^[a-z0-9]+(-[a-z0-9]+)*$/, v.id);
    assert.equal(v.tipo, 'tutorial', v.id);
    assert.ok(v.titulo?.trim() && v.resumo?.trim(), v.id);
    assert.deepEqual(V.problemas(v), [], v.id);
  }
});

test('tutoriais: 5 a 9 cenas com texto curto e de 45 a 90 segundos', () => {
  for (const v of VIDEOS) {
    assert.ok(v.cenas.length >= 5 && v.cenas.length <= 9, `${v.id}: ${v.cenas.length} cenas`);
    for (const [i, c] of v.cenas.entries()) {
      assert.ok(typeof c.texto === 'string' && c.texto.trim(), `${v.id}, cena ${i + 1}: sem texto`);
      assert.ok(V.frases(c.texto).length <= 3, `${v.id}, cena ${i + 1}: mais de 3 frases`);
      assert.doesNotMatch(c.texto, /você tem direito|melhor investimento|vale a pena/i, `${v.id}, cena ${i + 1}`);
    }
    const s = V.duracaoVideo(v) / 1000;
    assert.ok(s >= 45 && s <= 90, `${v.id}: ${Math.round(s)} s`);
  }
});

test('tutoriais: toda imagem existe, tem alt e o contorno fica dentro dela', () => {
  for (const v of VIDEOS) for (const [i, c] of v.cenas.entries()) {
    const n = `${v.id}, cena ${i + 1}`;
    assert.ok(c.img, `${n}: tutorial usa captura de tela`);
    assert.match(c.img, /^img\/videos\/tut-[a-z0-9-]+\.jpg$/, n);
    assert.ok(existsSync(new URL(c.img, raiz)), `${n}: ${c.img} não existe`);
    assert.ok(c.alt?.trim(), `${n}: sem alt`);
    if (c.destaque) {
      for (const k of ['x', 'y', 'w', 'h']) assert.ok(Number.isFinite(c.destaque[k]) && c.destaque[k] >= 0 && c.destaque[k] <= 100, `${n}: destaque.${k}`);
      assert.ok(c.destaque.w > 0 && c.destaque.h > 0, `${n}: destaque vazio`);
      assert.ok(c.destaque.x + c.destaque.w <= 100.5 && c.destaque.y + c.destaque.h <= 100.5, `${n}: destaque passa da imagem`);
    }
    if (c.abrir) assert.ok(TELAS.includes(c.abrir[0]), `${n}: tela desconhecida ${c.abrir[0]}`);
  }
});

test('tutoriais: imagens somam menos de 4 MB e nenhuma sobra sem uso', () => {
  const pasta = new URL('img/videos/', raiz), arqs = readdirSync(pasta).filter(f => /^tut-.*\.jpg$/.test(f));
  const total = arqs.reduce((a, f) => a + statSync(new URL(f, pasta)).size, 0);
  assert.ok(total < 4 * 1024 * 1024, `${(total / 1048576).toFixed(2)} MB`);
  const usadas = new Set(VIDEOS.flatMap(v => v.cenas.map(c => c.img.split('/').pop())));
  assert.deepEqual(arqs.filter(f => !usadas.has(f)), [], 'imagens sem uso');
});
