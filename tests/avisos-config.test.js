// Testes do assistente de configuração dos avisos e da oferta ao instalar: chaves VAPID geradas no navegador, SQL único,
// leitura da chave pública em app_config com reserva, regras do cartão e a Edge Function em arquivo único.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as K from '../js/avisos-config-calc.js';
import * as C from '../js/config.js';
import * as W from '../supabase/functions/enviar-avisos/webpush.js';
import { arquivoUnico } from '../supabase/gerar-arquivo-unico.mjs';

const ler = p => readFileSync(new URL(p, import.meta.url), 'utf8');
const BASE = ler('../supabase/notificacoes.sql');
const DIA = 864e5;

test('chaves VAPID geradas no navegador: formato do webpush.js e assinatura que confere', async () => {
  const k = await K.gerarChavesVapid();
  assert.ok(K.publicaValida(k.publica), k.publica); assert.ok(K.privadaValida(k.privada));
  const pub = W.deB64url(k.publica); assert.equal(pub.length, 65); assert.equal(pub[0], 4); assert.equal(W.deB64url(k.privada).length, 32);
  // O mesmo formato do gerador de linha de comando (gerar-chaves-vapid.mjs usa W.gerarVapid).
  const cli = await W.gerarVapid(); assert.ok(K.publicaValida(cli.publica) && K.privadaValida(cli.privada));
  // A Edge Function importa e assina; a assinatura confere com a pública (como o serviço de push confere).
  const vapid = await W.importarVapid(k.publica, k.privada), jwt = await W.jwtVapid(vapid, 'https://fcm.googleapis.com', K.ASSUNTO);
  const [cab, corpo, ass] = jwt.split('.'), chave = await crypto.subtle.importKey('raw', pub, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, chave, W.deB64url(ass), new TextEncoder().encode(cab + '.' + corpo)));
  assert.equal(JSON.parse(new TextDecoder().decode(W.deB64url(corpo))).sub, 'mailto:gaveta.financeira@gmail.com');
  assert.equal(await W.confereVapid(k.publica, k.privada), true);
  assert.equal(await W.confereVapid(k.publica, cli.privada), false, 'privada de outra geração não forma par');
  assert.equal(await W.confereVapid('lixo', 'lixo'), false);
  const outra = await K.gerarChavesVapid(); assert.notEqual(outra.privada, k.privada);
});

test('segredo do agendamento: 32 bytes aleatórios em base64url', () => {
  const a = K.novoSegredo(), b = K.novoSegredo();
  assert.match(a, /^[A-Za-z0-9_-]{43}$/); assert.notEqual(a, b); assert.ok(K.segredoValido(a));
  assert.ok(!K.segredoValido("abc'; drop table x; --")); assert.ok(!K.segredoValido('curto'));
});

test('projeto do Supabase e links do painel', () => {
  assert.equal(K.refDoProjeto('https://qthbeykryvuczjwecbuw.supabase.co'), 'qthbeykryvuczjwecbuw');
  assert.equal(K.refDoProjeto(C.SUPABASE_URL), 'qthbeykryvuczjwecbuw');
  for (const u of ['', 'http://abcdefghij.supabase.co', 'https://evil.com', "https://abcdefghij.supabase.co'--", 'https://abcdefghij.supabase.co.evil.com']) assert.equal(K.refDoProjeto(u), '', u);
  const L = K.linksPainel('abcdefghij');
  assert.equal(L.sql, 'https://supabase.com/dashboard/project/abcdefghij/sql/new'); assert.equal(L.secrets, 'https://supabase.com/dashboard/project/abcdefghij/functions/secrets');
});

test('SQL único: Vault com a URL do projeto e o segredo, notificacoes.sql inteiro e a chave em app_config', async () => {
  const k = { ...await K.gerarChavesVapid(), segredo: K.novoSegredo() };
  const sql = K.montarSql({ url: C.SUPABASE_URL, publica: k.publica, segredo: k.segredo, base: BASE });
  assert.ok(sql.includes(BASE.trim()), 'todo o notificacoes.sql');
  assert.ok(sql.includes("vault.create_secret('https://qthbeykryvuczjwecbuw.supabase.co', 'gaveta_url')"));
  assert.ok(sql.includes(`vault.create_secret('${k.segredo}', 'gaveta_avisos_segredo')`));
  assert.ok(sql.includes('vault.update_secret('), 'roda de novo sem erro se o segredo já existe');
  assert.ok(sql.includes(`values ('vapid_public_key', '${k.publica}')`) && sql.includes('on conflict (chave) do update'));
  assert.ok(!sql.includes(k.privada), 'a chave privada nunca entra no SQL');
  assert.ok(sql.indexOf('gaveta_avisos_segredo') < sql.indexOf('cron.schedule'), 'segredos antes do agendamento');
  assert.ok(sql.indexOf('create table if not exists public.app_config') < sql.indexOf("values ('vapid_public_key'"), 'tabela antes da linha');
  // As partes montadas pelo assistente têm aspas equilibradas.
  const montado = sql.replace(BASE.trim(), '').replace(/--.*$/gm, '');
  assert.equal((montado.match(/'/g) || []).length % 2, 0);
  assert.equal((montado.match(/\$gaveta\$/g) || []).length % 2, 0);
  assert.equal(K.sqlTexto("d'água"), "'d''água'");
  // Nada fora do formato entra no SQL.
  assert.throws(() => K.montarSql({ url: "https://abcdefghij.supabase.co'; drop table x; --", publica: k.publica, segredo: k.segredo, base: BASE }), /não parece/);
  assert.throws(() => K.montarSql({ url: C.SUPABASE_URL, publica: k.publica.slice(0, -1) + "'", segredo: k.segredo, base: BASE }), /pública/);
  assert.throws(() => K.montarSql({ url: C.SUPABASE_URL, publica: k.publica, segredo: "x'".repeat(20), base: BASE }), /Segredo/);
  assert.throws(() => K.montarSql({ url: C.SUPABASE_URL, publica: k.publica, segredo: k.segredo, base: '<html>404</html>' }), /notificacoes\.sql/);
});

test('notificacoes.sql: tabela app_config pública só para leitura, idempotente', () => {
  assert.match(BASE, /create table if not exists public\.app_config/);
  assert.match(BASE, /create policy "todos leem a configuracao publica" on public\.app_config for select to anon, authenticated/);
  assert.match(BASE, /drop policy if exists "todos leem a configuracao publica"/);
  assert.match(BASE, /grant select on public\.app_config to anon, authenticated;/);
  assert.ok(!/grant (insert|update|delete|all)[^;]*app_config/i.test(BASE), 'ninguém de fora grava');
  assert.match(BASE, /valor ~ '\^B\[A-Za-z0-9_-\]\{86\}\$'/);
});

test('chave pública: app_config vale; sem resposta, a última lida; por fim, config.js', async () => {
  const a = (await K.gerarChavesVapid()).publica, b = (await K.gerarChavesVapid()).publica, c = (await K.gerarChavesVapid()).publica;
  assert.deepEqual(K.escolheChave({ linhas: [{ valor: a }], cache: b, config: c }), { chave: a, fonte: 'nuvem' });
  assert.deepEqual(K.escolheChave({ linhas: [], cache: b, config: c }), { chave: c, fonte: 'config' }, 'tabela vazia: o que está no app');
  assert.deepEqual(K.escolheChave({ linhas: null, cache: b, config: c }), { chave: b, fonte: 'guardada' }, 'sem internet: a última lida');
  assert.deepEqual(K.escolheChave({ linhas: null, cache: '', config: c }), { chave: c, fonte: 'config' });
  assert.deepEqual(K.escolheChave({ linhas: [{ valor: 'lixo' }], cache: '', config: '' }), { chave: '', fonte: '' });
  assert.deepEqual(K.escolheChave({ linhas: null, cache: 'lixo', config: '' }), { chave: '', fonte: '' });
  assert.deepEqual(await K.lerChavePublica(async () => [{ valor: a }], { config: c }), { chave: a, fonte: 'nuvem' });
  assert.deepEqual(await K.lerChavePublica(async () => { throw new Error('404: tabela não existe'); }, { cache: b, config: c }), { chave: b, fonte: 'guardada' });
  assert.deepEqual(await K.lerChavePublica(async () => { throw new Error('rede'); }, { config: '' }), { chave: '', fonte: '' });
});

test('oferta ao instalar: só no app instalado, só com a permissão por decidir, "Agora não" volta uma vez 14 dias depois', () => {
  const agora = Date.UTC(2026, 11, 31), base = { instalado: true, ios: false, notif: true, permissao: 'default', oferta: K.lerOferta(''), agora };
  assert.equal(K.qualOferta(base), 'pedir');
  assert.equal(K.qualOferta({ ...base, instalado: false }), null, 'no navegador comum, não');
  assert.equal(K.qualOferta({ ...base, permissao: 'granted' }), null);
  assert.equal(K.qualOferta({ ...base, permissao: 'denied' }), null);
  assert.equal(K.qualOferta({ ...base, emGrupo: true }), null);
  assert.equal(K.qualOferta({ ...base, notif: false }), null);
  const um = K.adiar(K.lerOferta(''), agora);
  assert.deepEqual(um, { vezes: 1, em: agora, aceita: false });
  assert.equal(K.qualOferta({ ...base, oferta: um, agora: agora + 13 * DIA }), null);
  assert.equal(K.qualOferta({ ...base, oferta: um, agora: agora + 14 * DIA }), 'pedir', 'volta depois de 14 dias');
  const dois = K.adiar(um, agora + 14 * DIA);
  assert.equal(K.qualOferta({ ...base, oferta: dois, agora: agora + 400 * DIA }), null, 'no máximo duas vezes');
  assert.equal(K.qualOferta({ ...base, oferta: K.aceitar(K.lerOferta(''), agora), agora: agora + 400 * DIA }), null);
  // iPhone: no Safari, explica a Tela de Início; instalado sem notificações (iOS antigo), pede para atualizar.
  assert.equal(K.qualOferta({ ...base, ios: true, instalado: false, notif: false }), 'ios-instalar');
  assert.equal(K.qualOferta({ ...base, ios: true, instalado: true, notif: false }), 'ios-atualizar');
  assert.equal(K.qualOferta({ ...base, ios: true, instalado: true }), 'pedir');
  // Registro estranho no aparelho não quebra.
  assert.deepEqual(K.lerOferta('{lixo'), { vezes: 0, em: 0, aceita: false });
  assert.deepEqual(K.lerOferta(JSON.stringify(K.adiar(null, 5))), { vezes: 1, em: 5, aceita: false });
});

test('teste da função: explica cada resposta em linguagem simples', async () => {
  const pub = (await K.gerarChavesVapid()).publica;
  assert.equal(K.explicaDiagnostico({ erroRede: true }).ok, false);
  assert.match(K.explicaDiagnostico({ status: 404, corpo: null }).texto, /não foi encontrada/);
  assert.match(K.explicaDiagnostico({ status: 500, corpo: { erro: 'Falta o secret AVISOS_SEGREDO.' } }).texto, /Falta o secret AVISOS_SEGREDO/);
  assert.match(K.explicaDiagnostico({ status: 401, corpo: { code: 401, message: 'Missing authorization header' } }).texto, /Verify JWT/);
  assert.match(K.explicaDiagnostico({ status: 200, corpo: { pronto: true, vapid: pub, par: false } }).texto, /não formam um par/);
  assert.match(K.explicaDiagnostico({ status: 200, corpo: { pronto: true, vapid: 'outra', par: true } }, pub).texto, /diferente/);
  assert.deepEqual(K.explicaDiagnostico({ status: 200, corpo: { pronto: true, vapid: pub, par: true } }, pub).ok, true);
  assert.equal(K.explicaDiagnostico({ status: 200, corpo: { enviados: 0 } }).ok, false, 'versão antiga da função');
});

/* ---------- Edge Function em arquivo único: em dia com os originais e com o mesmo comportamento ---------- */
test('arquivo-unico.ts está em dia com index.ts e webpush.js', () => {
  const pasta = '../supabase/functions/enviar-avisos/';
  assert.equal(ler(pasta + 'arquivo-unico.ts'), arquivoUnico(ler(pasta + 'index.ts'), ler(pasta + 'webpush.js')), 'rode node supabase/gerar-arquivo-unico.mjs');
  assert.ok(!/^import /m.test(ler(pasta + 'arquivo-unico.ts')), 'sem import: cabe no editor do painel');
});

async function celular() {
  const par = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']), pub = new Uint8Array(await crypto.subtle.exportKey('raw', par.publicKey));
  return { p256dh: W.b64url(pub), auth: W.b64url(crypto.getRandomValues(new Uint8Array(16))) };
}
/** Carrega uma versão da função com Deno e rede simulados e passa pela mesma bateria de pedidos. */
async function bateria(arquivo, t) {
  const v = await K.gerarChavesVapid(), c = await celular(); let handler; const chamadas = [];
  const envs = { VAPID_PUBLIC_KEY: v.publica, VAPID_PRIVATE_KEY: v.privada, VAPID_SUBJECT: K.ASSUNTO, AVISOS_SEGREDO: 'um-segredo-bem-longo', SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SECRET_KEYS: JSON.stringify({ default: 'sb_secret_abc' }) };
  const antes = { Deno: globalThis.Deno, fetch: globalThis.fetch };
  globalThis.Deno = { env: { get: k => envs[k] }, serve: f => { handler = f; } };
  globalThis.fetch = async (url, init = {}) => {
    chamadas.push([url.replace(/send\/.*/, 'send/…'), init.body && typeof init.body === 'string' ? init.body : '']);
    if (url.endsWith('/rpc/push_pegar')) return new Response(JSON.stringify([{ fila_id: 1, ...c, endpoint: 'https://fcm.googleapis.com/fcm/send/ok', payload: 'carga' }, { fila_id: 2, ...c, endpoint: 'https://fcm.googleapis.com/fcm/send/morta', payload: 'x' }]));
    if (url.endsWith('/rpc/push_apagar_inscricoes')) return new Response(null, { status: 204 });
    if (url.endsWith('/auth/v1/user')) return init.headers.Authorization === 'Bearer eyJbom' ? new Response(JSON.stringify({ id: 'u1' })) : new Response('{}', { status: 401 });
    if (url.endsWith('/send/ok')) return new Response(null, { status: 201 });
    if (url.endsWith('/send/morta')) return new Response(null, { status: 410 });
    return new Response('?', { status: 500 });
  };
  const out = [];
  try {
    try { await import(arquivo); } catch (e) { t.skip('este Node não lê TypeScript: ' + e.message); return null; }
    const pede = async (headers, body = '{}', method = 'POST') => { const r = await handler(new Request('https://f.supabase.co/functions/v1/enviar-avisos', { method, headers, body: method === 'POST' ? body : undefined })); const txt = await r.text(); out.push([r.status, txt.replaceAll(v.publica, 'PUB'), r.headers.get('access-control-allow-origin')]); };
    await pede({ 'x-avisos-segredo': 'errado' });
    await pede({ 'x-avisos-segredo': 'um-segredo-bem-longo' });
    await pede({ Authorization: 'Bearer eyJbom' }, '{"teste":true}');
    await pede({ Authorization: 'Bearer eyJruim' });
    await pede({}, '{"diagnostico":true}');
    await pede({}, null, 'OPTIONS');
    await pede({}, 'isto não é json');
    envs.VAPID_PRIVATE_KEY = (await K.gerarChavesVapid()).privada; await pede({}, '{"diagnostico":true}');
    delete envs.AVISOS_SEGREDO; await pede({}, '{"diagnostico":true}');
    return { out, chamadas };
  } finally { globalThis.Deno = antes.Deno; globalThis.fetch = antes.fetch; }
}

test('arquivo-unico.ts se comporta igual a index.ts + webpush.js (e o diagnóstico responde sem login)', async t => {
  const a = await bateria('../supabase/functions/enviar-avisos/index.ts', t); if (!a) return;
  const b = await bateria('../supabase/functions/enviar-avisos/arquivo-unico.ts', t); if (!b) return;
  assert.deepEqual(b.out, a.out); assert.deepEqual(b.chamadas, a.chamadas);
  const [errado, ok, teste, ruim, diag, opt, semJson, diagRuim, semSegredo] = a.out;
  assert.equal(errado[0], 401); assert.equal(ruim[0], 401); assert.equal(semJson[0], 401);
  assert.deepEqual(JSON.parse(ok[1]), { enviados: 1, falhas: 0, apagadas: 1 }); assert.equal(teste[0], 200);
  assert.deepEqual(JSON.parse(diag[1]), { pronto: true, vapid: 'PUB', par: true }); assert.equal(diag[2], '*');
  assert.equal(opt[2], '*');
  assert.equal(JSON.parse(diagRuim[1]).par, false);
  assert.deepEqual([semSegredo[0], JSON.parse(semSegredo[1])], [500, { erro: 'Falta o secret AVISOS_SEGREDO.' }]);
});
