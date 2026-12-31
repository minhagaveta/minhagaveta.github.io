// Testes do assistente de configuração dos avisos e da oferta ao instalar: nenhum segredo copiado por pessoas (SQL sem segredo,
// chaves VAPID criadas e guardadas pela função), leitura da chave pública em app_config com reserva, regras do cartão e a
// Edge Function em arquivo único. O SQL num Postgres de verdade fica em tests/avisos-sql.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as K from '../js/avisos-config-calc.js';
import * as C from '../js/config.js';
import * as W from '../supabase/functions/enviar-avisos/webpush.js';
import { arquivoUnico } from '../supabase/gerar-arquivo-unico.mjs';
import { sqlPronto } from '../supabase/gerar-configurar-avisos.mjs';

const ler = p => readFileSync(new URL(p, import.meta.url), 'utf8');
const BASE = ler('../supabase/notificacoes.sql');
const DIA = 864e5;

test('chaves VAPID que a função cria: formato, assinatura que confere e par conferido', async () => {
  const k = await W.gerarVapid();
  assert.ok(K.publicaValida(k.publica), k.publica); assert.ok(W.parValido(k));
  const pub = W.deB64url(k.publica); assert.equal(pub.length, 65); assert.equal(pub[0], 4); assert.equal(W.deB64url(k.privada).length, 32);
  const vapid = await W.importarVapid(k.publica, k.privada), jwt = await W.jwtVapid(vapid, 'https://fcm.googleapis.com', K.ASSUNTO);
  const [cab, corpo, ass] = jwt.split('.'), chave = await crypto.subtle.importKey('raw', pub, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, chave, W.deB64url(ass), new TextEncoder().encode(cab + '.' + corpo)));
  assert.equal(JSON.parse(new TextDecoder().decode(W.deB64url(corpo))).sub, 'mailto:gaveta.financeira@gmail.com');
  const outra = await W.gerarVapid();
  assert.equal(await W.confereVapid(k.publica, k.privada), true);
  assert.equal(await W.confereVapid(k.publica, outra.privada), false, 'privada de outro par não confere');
  assert.equal(await W.confereVapid('lixo', 'lixo'), false);
  assert.notEqual(outra.privada, k.privada);
});

test('valores privados lidos do banco: só o que está no formato', async () => {
  const k = await W.gerarVapid(), s = 'a'.repeat(64);
  assert.deepEqual(W.lerPrivado({ segredo: s, vapid: JSON.stringify(k) }), { segredo: s, vapid: k });
  assert.deepEqual(W.lerPrivado({ vapid: k }), { segredo: '', vapid: k }, 'aceita o par já como objeto');
  assert.deepEqual(W.lerPrivado({}), { segredo: '', vapid: null });
  assert.deepEqual(W.lerPrivado(null), { segredo: '', vapid: null });
  assert.deepEqual(W.lerPrivado({ segredo: 'curto', vapid: '{lixo' }), { segredo: '', vapid: null });
  assert.deepEqual(W.lerPrivado({ segredo: "x'; drop table y; --".repeat(3), vapid: JSON.stringify({ publica: k.publica, privada: 'x' }) }), { segredo: '', vapid: null });
  assert.deepEqual(W.parValido({ ...k, extra: 1 }), k, 'devolve só as duas partes');
});

test('comparação do segredo: certa e em tempo constante (resumos de 32 bytes comparados inteiros)', async () => {
  const s = 'c'.repeat(64);
  assert.equal(await W.iguais(s, s), true);
  assert.equal(await W.iguais(s, 'c'.repeat(63) + 'd'), false, 'diferente só no fim');
  assert.equal(await W.iguais(s, 'd' + 'c'.repeat(63)), false, 'diferente só no começo');
  assert.equal(await W.iguais(s, s + 'c'), false, 'tamanhos diferentes');
  assert.equal(await W.iguais(s, s.slice(0, 32)), false, 'prefixo não vale');
  for (const [a, b] of [['', ''], [s, ''], ['', s], [undefined, undefined], [null, s], [s, 123]]) assert.equal(await W.iguais(a, b), false, `${a} x ${b}`);
  // Sem saída antecipada: o laço percorre os 32 bytes dos dois resumos sempre, qualquer que seja o texto.
  const corpo = W.iguais.toString(), laco = /for \(let i = 0; i < 32; i\+\+\) d \|= x\[i\] \^ y\[i\];/;
  assert.match(corpo, /SHA-256/); assert.match(corpo, laco);
  assert.ok(!/return[^;]*;\s*\}\s*$/.test(corpo.slice(corpo.search(laco), corpo.lastIndexOf('return d === 0'))), 'nenhum return entre o laço e o resultado');
});

test('projeto do Supabase e links do painel', () => {
  assert.equal(K.refDoProjeto('https://qthbeykryvuczjwecbuw.supabase.co'), 'qthbeykryvuczjwecbuw');
  assert.equal(K.refDoProjeto(C.SUPABASE_URL), 'qthbeykryvuczjwecbuw');
  for (const u of ['', 'http://abcdefghij.supabase.co', 'https://evil.com', "https://abcdefghij.supabase.co'--", 'https://abcdefghij.supabase.co.evil.com']) assert.equal(K.refDoProjeto(u), '', u);
  const L = K.linksPainel('abcdefghij');
  assert.equal(L.sql, 'https://supabase.com/dashboard/project/abcdefghij/sql/new'); assert.equal(L.funcoes, 'https://supabase.com/dashboard/project/abcdefghij/functions');
  assert.equal(L.secrets, undefined, 'sem passo de secrets');
});

/** Literais entre aspas simples que parecem segredo (texto aleatório longo). */
const parecemSegredo = sql => (sql.replace(/--.*$/gm, '').match(/'[^']*'/g) || []).filter(t => /^'(?!\/)[A-Za-z0-9_\-+/=]{24,}'$/.test(t));

test('SQL único: só o endereço do projeto de fora, notificacoes.sql inteiro, nenhum segredo', () => {
  const sql = K.montarSql({ url: C.SUPABASE_URL, base: BASE });
  assert.ok(sql.includes(BASE.trim()), 'todo o notificacoes.sql');
  assert.ok(sql.includes("vault.create_secret('https://qthbeykryvuczjwecbuw.supabase.co', 'gaveta_url')"));
  assert.ok(sql.includes('vault.update_secret('), 'acerta o endereço se mudou, sem erro se já existe');
  assert.deepEqual(parecemSegredo(sql), [], 'nenhum valor aleatório escrito no SQL');
  assert.ok(!/vault\.create_secret\('[^']*', 'gaveta_avisos_segredo'\)/.test(sql), 'o segredo do agendamento não é escrito: o banco sorteia');
  assert.ok(!/VAPID_PRIVATE_KEY|privada'?\s*,\s*'[A-Za-z0-9_-]{43}'/.test(sql.replace(/--.*$/gm, '')), 'nenhuma chave privada');
  assert.ok(sql.indexOf("'gaveta_url'") < sql.indexOf('cron.schedule'), 'endereço antes do agendamento');
  // As partes montadas pelo assistente têm aspas equilibradas.
  const montado = sql.replace(BASE.trim(), '').replace(/--.*$/gm, '');
  assert.equal((montado.match(/'/g) || []).length % 2, 0);
  assert.equal((montado.match(/\$gaveta\$/g) || []).length % 2, 0);
  assert.equal(K.sqlTexto("d'água"), "'d''água'");
  assert.throws(() => K.montarSql({ url: "https://abcdefghij.supabase.co'; drop table x; --", base: BASE }), /não parece/);
  assert.throws(() => K.montarSql({ url: C.SUPABASE_URL, base: '<html>404</html>' }), /notificacoes\.sql/);
});

test('arquivos prontos no site: configurar-avisos.sql e .txt em dia com notificacoes.sql e js/config.js', () => {
  const pronto = sqlPronto(BASE);
  assert.equal(pronto, K.montarSql({ url: C.SUPABASE_URL, base: BASE }), 'o mesmo texto que o assistente mostra');
  assert.equal(ler('../' + K.ARQUIVOS.sql), pronto, 'rode node supabase/gerar-configurar-avisos.mjs');
  assert.equal(ler('../' + K.ARQUIVOS.sqlTxt), pronto, 'rode node supabase/gerar-configurar-avisos.mjs');
  assert.ok(pronto.includes(C.SUPABASE_URL));
});

test('notificacoes.sql: idempotente, segredo sorteado no banco, tabela privada fechada, app_config só leitura para fora', () => {
  // Pode rodar de novo.
  assert.ok(!/create table (?!if not exists)/.test(BASE), 'create table if not exists');
  assert.ok(!/create (function|index) (?!if not exists)/.test(BASE.replace(/create or replace function/g, '')), 'create or replace function / create index if not exists');
  for (const [, nome] of BASE.matchAll(/create policy "([^"]+)"/g)) assert.ok(BASE.includes(`drop policy if exists "${nome}"`), 'drop policy if exists ' + nome);
  assert.match(BASE, /on conflict \(chave\) do nothing/);
  assert.match(BASE, /select cron\.schedule\('gaveta-enviar-avisos'/, 'cron.schedule com o mesmo nome substitui');
  // Segredo sorteado no banco, guardado na tabela e no Vault (só cria se não existir).
  assert.match(BASE, /replace\(gen_random_uuid\(\)::text \|\| gen_random_uuid\(\)::text, '-', ''\)/);
  assert.match(BASE, /if not exists \(select 1 from vault\.secrets where name = 'gaveta_avisos_segredo'\) then\s+perform vault\.create_secret\(s, 'gaveta_avisos_segredo'\)/);
  assert.deepEqual(parecemSegredo(BASE), []);
  assert.ok(!/https:\/\/[a-z0-9]+\.supabase\.co/.test(BASE.replace(/--.*$/gm, '')), 'nem o endereço do projeto: vai no começo do configurar-avisos.sql');
  // Tabela privada: sem acesso de fora, RLS sem políticas; as funções só para a chave do servidor.
  assert.match(BASE, /create table if not exists public\.avisos_privado/);
  assert.match(BASE, /alter table public\.avisos_privado enable row level security;/);
  assert.match(BASE, /revoke all on public\.avisos_privado from public, anon, authenticated, service_role;/);
  assert.ok(!/create policy[^;]*avisos_privado/.test(BASE) && !/grant [^;]*avisos_privado(?!_ler)[^;]*;/.test(BASE.replace(/grant execute on function[^;]*;/g, '')), 'sem políticas nem permissões na tabela');
  for (const f of ['avisos_privado_ler()', 'avisos_vapid_guardar(text, text)', 'avisos_publicar_chave(text)']) {
    assert.ok(new RegExp(`revoke all on function [^;]*public\\.${f.replace(/[()]/g, '\\$&')}[^;]* from public, anon, authenticated;`).test(BASE), 'revoke ' + f);
    assert.ok(new RegExp(`grant execute on function [^;]*public\\.${f.replace(/[()]/g, '\\$&')}[^;]* to service_role;`).test(BASE), 'grant ' + f);
  }
  // app_config.
  assert.match(BASE, /create policy "todos leem a configuracao publica" on public\.app_config for select to anon, authenticated/);
  assert.match(BASE, /grant select on public\.app_config to anon, authenticated;/);
  assert.ok(!/grant (insert|update|delete|all)[^;]*app_config/i.test(BASE), 'ninguém de fora grava');
  assert.match(BASE, /valor ~ '\^B\[A-Za-z0-9_-\]\{86\}\$'/);
  // Agendamento pede a inicialização enquanto a chave pública não existe.
  assert.match(BASE, /body := jsonb_build_object\('iniciar', not exists \(select 1 from public\.app_config where chave = 'vapid_public_key'\)\)/);
});

test('chave pública: app_config vale; sem resposta, a última lida; por fim, config.js', async () => {
  const a = (await W.gerarVapid()).publica, b = (await W.gerarVapid()).publica, c = (await W.gerarVapid()).publica;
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
  const pub = (await W.gerarVapid()).publica, ok = { pronto: true, vapid: pub, par: true, origem: 'banco', segredo: true };
  assert.equal(K.explicaDiagnostico({ erroRede: true }).ok, false);
  assert.match(K.explicaDiagnostico({ erroRede: true }).texto, /Verify JWT/);
  assert.match(K.explicaDiagnostico({ status: 404, corpo: null }).texto, /não foi encontrada/);
  assert.match(K.explicaDiagnostico({ status: 401, corpo: { code: 401, message: 'Missing authorization header' } }).texto, /Verify JWT/);
  assert.match(K.explicaDiagnostico({ status: 500, corpo: { erro: 'x', codigo: 'sem-sql' } }).texto, /Rode o SQL do passo 1/);
  assert.match(K.explicaDiagnostico({ status: 500, corpo: { erro: 'Falta o secret AVISOS_SEGREDO.' } }).texto, /versão antiga/, 'função antiga, que pedia secrets');
  assert.match(K.explicaDiagnostico({ status: 500, corpo: { erro: 'Banco recusou push_pegar (503).', codigo: 'erro' } }).texto, /Banco recusou push_pegar/);
  assert.match(K.explicaDiagnostico({ status: 200, corpo: { enviados: 0 } }).texto, /inesperado/);
  assert.match(K.explicaDiagnostico({ status: 200, corpo: { ...ok, pronto: false, vapid: '' } }).texto, /ainda não criou/);
  assert.match(K.explicaDiagnostico({ status: 200, corpo: { ...ok, par: false, origem: 'variaveis' } }).texto, /Apague os dois/);
  assert.match(K.explicaDiagnostico({ status: 200, corpo: { ...ok, segredo: false } }).texto, /segredo do agendamento/);
  assert.deepEqual(K.explicaDiagnostico({ status: 200, corpo: ok }), { ok: true, texto: 'A função está publicada, sem o Verify JWT, e criou e guardou as chaves dos avisos sozinha.', publica: pub });
  assert.match(K.explicaDiagnostico({ status: 200, corpo: { ...ok, origem: 'variaveis' } }).texto, /secrets antigos/);
});

/* ---------- Edge Function em arquivo único: em dia com os originais e com o mesmo comportamento ---------- */
test('arquivo-unico.ts (e a cópia .txt) estão em dia com index.ts e webpush.js', () => {
  const pasta = '../supabase/functions/enviar-avisos/', txt = arquivoUnico(ler(pasta + 'index.ts'), ler(pasta + 'webpush.js'));
  assert.equal(ler('../' + K.ARQUIVOS.funcao), txt, 'rode node supabase/gerar-arquivo-unico.mjs');
  assert.equal(ler('../' + K.ARQUIVOS.funcaoTxt), txt, 'rode node supabase/gerar-arquivo-unico.mjs');
  assert.ok(!/^import /m.test(txt), 'sem import: cabe no editor do painel');
  assert.ok(!/AVISOS_SEGREDO\s*=|VAPID_PRIVATE_KEY\s*=/.test(txt), 'nenhum segredo no código');
});

async function celular() {
  const par = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']), pub = new Uint8Array(await crypto.subtle.exportKey('raw', par.publicKey));
  return { p256dh: W.b64url(pub), auth: W.b64url(crypto.getRandomValues(new Uint8Array(16))) };
}
/** Confere que o pedido de push foi assinado pela chave privada do par cuja pública é `pub`. */
async function assinadoPor(init, pub) {
  const [, t, k] = init.headers.Authorization.match(/^vapid t=([^,]+), k=(.+)$/);
  const [cab, corpo, ass] = t.split('.'), chave = await crypto.subtle.importKey('raw', W.deB64url(pub), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  return k === pub && await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, chave, W.deB64url(ass), new TextEncoder().encode(cab + '.' + corpo)) ? JSON.parse(new TextDecoder().decode(W.deB64url(corpo))).sub : false;
}
const tira = s => String(s).replace(/B[A-Za-z0-9_-]{86}/g, 'PUB').replace(/"(p_privada|privada)":"[A-Za-z0-9_-]{43}"/g, '"$1":"PRIV"');

/**
 * Carrega uma versão da função com Deno, rede e banco simulados (o banco segue as regras do SQL: o primeiro par guardado fica)
 * e passa pela mesma bateria de pedidos.
 */
async function bateria(arquivo, t) {
  const c = await celular(), SEGREDO = 'f'.repeat(64); let handler; const chamadas = [], push = [];
  const banco = { privado: { segredo: SEGREDO }, config: {}, semSql: false };
  const envs = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SECRET_KEYS: JSON.stringify({ default: 'sb_secret_abc' }) };
  const antes = { Deno: globalThis.Deno, fetch: globalThis.fetch };
  globalThis.Deno = { env: { get: k => envs[k] }, serve: f => { handler = f; } };
  const json = (o, status = 200) => new Response(JSON.stringify(o), { status });
  globalThis.fetch = async (url, init = {}) => {
    chamadas.push([url.replace(/send\/.*/, 'send/…'), init.body && typeof init.body === 'string' ? tira(init.body) : '']);
    const rpc = url.split('/rest/v1/rpc/')[1], corpo = typeof init.body === 'string' ? JSON.parse(init.body) : {};
    if (rpc && init.headers.apikey !== 'sb_secret_abc') return json({ message: 'sem permissão' }, 401);
    if (rpc && banco.semSql) return json({ code: 'PGRST202' }, 404);
    if (rpc === 'avisos_privado_ler') return json(banco.privado);
    if (rpc === 'avisos_vapid_guardar') { await new Promise(k => setTimeout(k, 5)); banco.privado.vapid ??= JSON.stringify({ publica: corpo.p_publica, privada: corpo.p_privada }); const v = JSON.parse(banco.privado.vapid); banco.config.vapid_public_key = v.publica; return json(v); }
    if (rpc === 'avisos_publicar_chave') { banco.config.vapid_public_key = corpo.p_publica; return new Response(null, { status: 204 }); }
    if (rpc === 'push_pegar') return json([{ fila_id: 1, ...c, endpoint: 'https://fcm.googleapis.com/fcm/send/ok', payload: 'carga' }, { fila_id: 2, ...c, endpoint: 'https://fcm.googleapis.com/fcm/send/morta', payload: 'x' }]);
    if (rpc === 'push_apagar_inscricoes') return new Response(null, { status: 204 });
    if (url.endsWith('/auth/v1/user')) return init.headers.Authorization === 'Bearer eyJbom' ? json({ id: 'u1' }) : json({}, 401);
    if (url.includes('/send/')) push.push(init);
    if (url.endsWith('/send/ok')) return new Response(null, { status: 201 });
    if (url.endsWith('/send/morta')) return new Response(null, { status: 410 });
    return new Response('?', { status: 500 });
  };
  const out = [], achados = {};
  try {
    try { await import(arquivo); } catch (e) { t.skip('este Node não lê TypeScript: ' + e.message); return null; }
    const chama = async (headers, body = '{}', method = 'POST') => { const r = await handler(new Request('https://f.supabase.co/functions/v1/enviar-avisos', { method, headers, body: method === 'POST' ? body : undefined })); return [r.status, await r.text(), r.headers.get('access-control-allow-origin')]; };
    const pede = async (...a) => { const r = await chama(...a); out.push([r[0], tira(r[1]), r[2]]); return r; };
    const conta = nome => chamadas.filter(x => x[0].endsWith('/rpc/' + nome)).length;

    // Antes de iniciar: o diagnóstico não cria nada.
    await pede({}, '{"diagnostico":true}');
    achados.diagAntes = [conta('avisos_vapid_guardar'), banco.privado.vapid];
    // Sem segredo nem login: nem chega no banco. Segredo errado: confere o do banco e recusa.
    chamadas.length = 0; await pede({}); achados.semNada = chamadas.length;
    chamadas.length = 0; await pede({ 'x-avisos-segredo': 'errado' }); achados.errado = [conta('avisos_privado_ler'), conta('push_pegar')];
    // Duas inicializações ao mesmo tempo, sem login: as duas recebem o mesmo par; só um fica guardado.
    const [i1, i2] = await Promise.all([chama({}, '{"iniciar":true}'), chama({}, '{"iniciar":true}')]);
    out.push([i1[0], tira(i1[1]), i1[2]], [i2[0], tira(i2[1]), i2[2]]);
    const guardado = JSON.parse(banco.privado.vapid);
    achados.corrida = { r1: JSON.parse(i1[1]), r2: JSON.parse(i2[1]), guardado, config: banco.config.vapid_public_key, tentativas: conta('avisos_vapid_guardar'), segredoNaResposta: i1[1].includes(SEGREDO) || i1[1].includes(guardado.privada) || i2[1].includes(guardado.privada) };
    // Chamadas seguintes reusam o par guardado.
    await pede({}, '{"iniciar":true}');
    achados.reuso = banco.privado.vapid === JSON.stringify(guardado) && banco.config.vapid_public_key === guardado.publica;
    // Agendamento com o segredo do banco: manda assinado com a chave guardada e apaga a inscrição morta.
    push.length = 0; await pede({ 'x-avisos-segredo': SEGREDO });
    achados.envio = await assinadoPor(push[0], guardado.publica);
    // Login da pessoa (aviso de teste) e login inválido.
    await pede({ Authorization: 'Bearer eyJbom' }, '{"teste":true}');
    achados.teste = JSON.parse(chamadas.filter(x => x[0].endsWith('/rpc/push_pegar')).at(-1)[1]);
    await pede({ Authorization: 'Bearer eyJruim' });
    await pede({}, null, 'OPTIONS');
    await pede({}, 'isto não é json');
    // Primeira execução pelo agendamento, sem chaves ainda: cria, guarda e já manda com elas.
    delete banco.privado.vapid; delete banco.config.vapid_public_key; push.length = 0;
    await pede({ 'x-avisos-segredo': SEGREDO });
    achados.primeira = banco.privado.vapid ? await assinadoPor(push[0], JSON.parse(banco.privado.vapid).publica) : false;
    // Compatibilidade: com os secrets antigos, valem eles; a pública vai para app_config; o segredo antigo abre o agendamento.
    const antigo = await W.gerarVapid();
    Object.assign(envs, { VAPID_PUBLIC_KEY: antigo.publica, VAPID_PRIVATE_KEY: antigo.privada, VAPID_SUBJECT: 'mailto:dono@exemplo.com', AVISOS_SEGREDO: 'um-segredo-bem-longo' });
    const comp = await chama({}, '{"iniciar":true}'); out.push([comp[0], tira(comp[1]), comp[2]]);
    achados.compat = { corpo: JSON.parse(comp[1]), antigo, config: banco.config.vapid_public_key };
    chamadas.length = 0; push.length = 0; await pede({ 'x-avisos-segredo': 'um-segredo-bem-longo' });
    achados.compatEnvio = { sub: await assinadoPor(push[0], antigo.publica), leuPrivado: conta('avisos_privado_ler') };
    await pede({ 'x-avisos-segredo': SEGREDO }); // o segredo do banco continua valendo
    envs.VAPID_PRIVATE_KEY = (await W.gerarVapid()).privada; await pede({}, '{"diagnostico":true}');
    // SQL ainda não rodado.
    delete envs.VAPID_PUBLIC_KEY; delete envs.VAPID_PRIVATE_KEY; banco.semSql = true;
    await pede({}, '{"iniciar":true}');
    return { out, chamadas: chamadas.map(x => [x[0], x[1]]), achados };
  } finally { globalThis.Deno = antes.Deno; globalThis.fetch = antes.fetch; }
}

test('Edge Function: cria e guarda as chaves na primeira chamada, reusa, resiste a corrida, aceita os secrets antigos; arquivo único igual', async t => {
  const a = await bateria('../supabase/functions/enviar-avisos/index.ts', t); if (!a) return;
  const b = await bateria('../supabase/functions/enviar-avisos/arquivo-unico.ts', t); if (!b) return;
  assert.deepEqual(b.out, a.out, 'arquivo-unico.ts responde igual'); assert.deepEqual(b.chamadas, a.chamadas, 'e faz as mesmas chamadas');
  const A = a.achados, [diag, semNada, errado, i1, i2, i3, agenda, teste, ruim, opt, semJson, primeira, compat, compatEnvio, segredoBanco, diagRuim, semSql] = a.out;
  assert.deepEqual(JSON.parse(diag[1]), { pronto: false, vapid: '', par: false, origem: '', segredo: true }); assert.deepEqual(A.diagAntes, [0, undefined], 'diagnóstico não cria');
  assert.equal(semNada[0], 401); assert.equal(A.semNada, 0, 'sem segredo nem login, nem chega no banco');
  assert.equal(errado[0], 401); assert.deepEqual(A.errado, [1, 0]);
  // Corrida.
  assert.equal(i1[0], 200); assert.equal(i2[0], 200);
  assert.deepEqual(A.corrida.r1, { pronto: true, vapid: A.corrida.guardado.publica, par: true, origem: 'banco', segredo: true });
  assert.deepEqual(A.corrida.r2, A.corrida.r1, 'as duas chamadas simultâneas recebem o mesmo par');
  assert.equal(A.corrida.config, A.corrida.guardado.publica, 'a pública foi para app_config');
  assert.equal(A.corrida.tentativas, 2, 'as duas tentaram guardar; o banco ficou com o primeiro');
  assert.equal(A.corrida.segredoNaResposta, false, 'nada secreto na resposta');
  assert.equal(i3[0], 200); assert.ok(A.reuso, 'chamada seguinte reusa o par guardado');
  // Envio e login.
  assert.deepEqual(JSON.parse(agenda[1]), { enviados: 1, falhas: 0, apagadas: 1 });
  assert.equal(A.envio, 'mailto:gaveta.financeira@gmail.com', 'assinado com a chave guardada e o e-mail padrão, sem secret');
  assert.equal(teste[0], 200); assert.deepEqual(A.teste, { p_limite: 5, p_user: 'u1' });
  assert.equal(ruim[0], 401); assert.equal(semJson[0], 401); assert.equal(opt[2], '*'); assert.equal(diag[2], '*');
  // Primeira execução pelo agendamento.
  assert.deepEqual(JSON.parse(primeira[1]), { enviados: 1, falhas: 0, apagadas: 1 }); assert.equal(A.primeira, 'mailto:gaveta.financeira@gmail.com');
  // Compatibilidade.
  assert.deepEqual(A.compat.corpo, { pronto: true, vapid: A.compat.antigo.publica, par: true, origem: 'variaveis', segredo: true });
  assert.equal(A.compat.config, A.compat.antigo.publica, 'a pública dos secrets antigos vai para app_config');
  assert.deepEqual(JSON.parse(compatEnvio[1]), { enviados: 1, falhas: 0, apagadas: 1 });
  assert.deepEqual(A.compatEnvio, { sub: 'mailto:dono@exemplo.com', leuPrivado: 0 }, 'secrets antigos: nem lê a tabela privada');
  assert.equal(segredoBanco[0], 200);
  assert.equal(JSON.parse(diagRuim[1]).par, false, 'secrets antigos que não formam par');
  assert.deepEqual([semSql[0], JSON.parse(semSql[1]).codigo], [500, 'sem-sql']);
});
