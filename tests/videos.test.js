import { existsSync } from 'node:fs';
// Vídeos: tempo estimado, frases, escolha da voz, preferências e o formato de todos os vídeos (apresentação, tutoriais e aulas).
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import * as V from '../js/video.js';
import { APRESENTACAO, VIDEOS as APR } from '../js/videos-apresentacao.js';
import { VIDEOS as TUT } from '../js/videos-tutoriais.js';
import { VIDEOS as AULAS } from '../js/videos-aulas.js';

// Nomes das ilustrações de js/navegacao.js (lidos do código: o módulo precisa de navegador).
const nav = readFileSync(new URL('../js/navegacao.js', import.meta.url), 'utf8'), bloco = nav.slice(nav.indexOf('const ILU = {'), nav.indexOf('export function ilustra'));
const ILUS = [...bloco.matchAll(/^\s{2}'?([a-z0-9-]+)'?: \[/gm)].map(m => m[1]);
test('tempo: palavras, fala, cena, vídeo e texto', () => {
  assert.equal(V.palavras('  Esta é a Gaveta.  '), 4);
  assert.equal(V.palavras(''), 0);
  assert.equal(V.tempoFala('um dois três quatro cinco seis sete oito nove dez onze doze treze', 1), 5000);
  assert.equal(V.tempoFala('um dois três quatro cinco seis sete oito nove dez onze doze treze', 1.25), 4000);
  assert.equal(V.tempoCena({ texto: 'Oi.' }), 2500, 'cena curta dura pelo menos 2,5 s');
  assert.ok(V.tempoCena({ texto: 'a b c d e f g h i j k l m' }, 1.5) < V.tempoCena({ texto: 'a b c d e f g h i j k l m' }, 1));
  assert.equal(V.duracaoVideo({ cenas: [{ texto: 'Oi.' }, { texto: 'Oi.' }] }), 5000);
  assert.equal(V.duracaoTexto(85392), '1 min 25 s');
  assert.equal(V.duracaoTexto(60000), '1 min');
  assert.equal(V.duracaoTexto(31000), '30 s');
});

test('frases: divide pela pontuação sem cortar valores', () => {
  assert.deepEqual(V.frases('Primeira frase. Segunda? Terceira!'), ['Primeira frase.', 'Segunda?', 'Terceira!']);
  assert.deepEqual(V.frases('Sobrou R$ 1.240 em dezembro. Bom.'), ['Sobrou R$ 1.240 em dezembro.', 'Bom.']);
  assert.deepEqual(V.frases('Sem ponto final'), ['Sem ponto final']);
  assert.deepEqual(V.frases(''), []);
});

test('voz: escolhe a melhor pt-BR e nenhuma quando não há', () => {
  const vozes = [{ name: 'Google US English', lang: 'en-US', localService: false }, { name: 'Joana', lang: 'pt-PT', localService: true },
    { name: 'Luciana', lang: 'pt-BR', localService: true }, { name: 'Google português do Brasil', lang: 'pt-BR', localService: false }, { name: 'Microsoft Francisca Online (Natural) - Portuguese (Brazil)', lang: 'pt-BR', localService: false }];
  assert.equal(V.escolheVoz(vozes).name, 'Microsoft Francisca Online (Natural) - Portuguese (Brazil)');
  assert.equal(V.escolheVoz(vozes, { online: false }).name, 'Luciana', 'sem internet, a voz do próprio aparelho');
  assert.equal(V.escolheVoz([{ name: 'x', lang: 'pt_BR', localService: true }]).name, 'x', 'aceita pt_BR (Android)');
  assert.equal(V.escolheVoz([{ name: 'Joana', lang: 'pt-PT' }, { name: 'Samantha', lang: 'en-US' }]), null, 'sem pt-BR, sem voz');
  assert.equal(V.escolheVoz([]), null); assert.equal(V.escolheVoz(undefined), null);
});

test('preferências e vistos ficam no aparelho, sem dados pessoais', () => {
  const mem = new Map(); globalThis.localStorage = { getItem: k => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) };
  try {
    assert.deepEqual(V.prefs(), { voz: true, legenda: true, vel: 1.25 });
    mem.set('gaveta-video-prefs', JSON.stringify({ voz: false, legenda: false, vel: 1.5 })); assert.deepEqual(V.prefs(), { voz: false, legenda: false, vel: 1.5 });
    mem.set('gaveta-video-prefs', '{quebrado'); assert.deepEqual(V.prefs(), { voz: true, legenda: true, vel: 1.25 });
    mem.set('gaveta-video-prefs', JSON.stringify({ vel: 3 })); assert.equal(V.prefs().vel, 1.25, "velocidade fora da lista volta a 1,25x");
    assert.equal(V.foiVisto('apresentacao'), false); V.marcaVisto('apresentacao'); V.marcaVisto('apresentacao');
    assert.equal(V.foiVisto('apresentacao'), true); assert.deepEqual(JSON.parse(mem.get('gaveta-videos-vistos')), ['apresentacao']);
  } finally { delete globalThis.localStorage; }
});

test('conferência do formato acusa os erros', () => {
  assert.deepEqual(V.problemas({ id: 'ok', tipo: 'tutorial', titulo: 'T', resumo: 'R', cenas: [{ texto: 'Oi.' }] }), []);
  const p = V.problemas({ id: 'Ruim Id', tipo: 'filme', titulo: '', resumo: 'R', cenas: [{ texto: '', img: 'https://x.com/a.jpg', ilu: 'nao-existe', destaque: { x: 10, y: 10, w: 200, h: 5 }, abrir: 'visao' }] }, { ilus: ILUS });
  for (const t of ['id inválido', 'tipo inválido', 'sem título', 'sem texto', 'imagem fora do app', 'imagem sem alt', 'ilustração desconhecida', 'destaque fora', 'abrir inválido']) assert.ok(p.some(x => x.includes(t)), t);
  assert.ok(V.problemas({ id: 'a', tipo: 'aula', titulo: 'T', resumo: 'R', cenas: [{ texto: 'x' }] }).some(x => x.includes('aviso padrão')), 'aula exige o aviso');
  assert.ok(V.problemas({ id: 'a', tipo: 'tutorial', titulo: 'T', resumo: 'R', cenas: [] }).some(x => x.includes('sem cenas')));
});

test('apresentação: curta (6 a 10 cenas, 25 a 50 segundos), imagens e ilustrações que existem (as telas de "Abrir" são conferidas na fumaça)', () => {
  assert.equal(APR[0], APRESENTACAO); assert.equal(APRESENTACAO.tipo, 'apresentacao'); assert.equal(APRESENTACAO.id, 'apresentacao');
  assert.deepEqual(V.problemas(APRESENTACAO, { ilus: ILUS }), []);
  const n = APRESENTACAO.cenas.length, s = V.duracaoVideo(APRESENTACAO) / 1000;
  assert.ok(n >= 6 && n <= 10, `${n} cenas`); assert.ok(s >= 25 && s <= 50, `${s} s`);
  for (const c of APRESENTACAO.cenas) {
    assert.ok(V.frases(c.texto).length <= 3, 'até 3 frases: ' + c.texto);
    assert.ok(V.palavras(c.texto) <= 16, 'frases curtas: ' + c.texto);
    if (c.img) assert.ok(existsSync(new URL('../' + c.img, import.meta.url)), 'imagem existe: ' + c.img);
  }
  const texto = APRESENTACAO.cenas.map(c => c.texto).join(' ');
  for (const t of ['extrato', 'contas', 'caixinhas', 'senha']) assert.ok(texto.includes(t), 'fala de ' + t);
  for (const x of ['vale a pena', 'melhor investimento', 'garantido', 'você tem direito']) assert.ok(!texto.toLowerCase().includes(x), 'sem: ' + x);
});

test('todos os vídeos seguem o formato e não repetem id', () => {
  const todos = [...APR, ...TUT, ...AULAS], ids = todos.map(v => v.id);
  assert.equal(new Set(ids).size, ids.length, 'ids únicos');
  for (const v of todos) assert.deepEqual(V.problemas(v, { ilus: ILUS }), [], v.id);
  for (const v of TUT) assert.equal(v.tipo, 'tutorial', v.id);
  for (const v of AULAS) assert.equal(v.tipo, 'aula', v.id);
});
