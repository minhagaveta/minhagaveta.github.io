// SQL dos avisos (supabase/configurar-avisos.sql) num Postgres de verdade: idempotente, sem segredo no texto, segredo sorteado no banco,
// tabela privada fechada para anon/authenticated, par VAPID guardado uma vez só (inclusive com duas chamadas ao mesmo tempo).
// Só roda com um Postgres local de teste: GAVETA_PG="-h /tmp/pgsql -p 5499 -U postgres" npm test   (sem a variável, pula).
// As partes do Supabase (auth, Vault, pg_cron, pg_net) são simuladas por funções mínimas, criadas num banco novo a cada execução.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';
import * as W from '../supabase/functions/enviar-avisos/webpush.js';

const PG = (process.env.GAVETA_PG || '').split(/\s+/).filter(Boolean);
const SQL = readFileSync(new URL('../supabase/configurar-avisos.sql', import.meta.url), 'utf8').replace(/^create extension.*$/gm, '-- (extensão simulada no teste)');
const STUBS = `
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
do $$ begin create role service_role nologin bypassrls; exception when duplicate_object then null; end $$;
create schema auth; create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql as $f$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $f$;
create schema vault; create table vault.secrets (id uuid primary key default gen_random_uuid(), name text unique, secret text);
create view vault.decrypted_secrets as select id, name, secret as decrypted_secret from vault.secrets;
create function vault.create_secret(s text, n text) returns uuid language sql as $f$ insert into vault.secrets (name, secret) values (n, s) returning id $f$;
create function vault.update_secret(i uuid, s text, n text) returns void language sql as $f$ update vault.secrets set secret = s, name = n where id = i $f$;
create schema cron; create table cron.job (jobname text primary key, schedule text, command text);
create function cron.schedule(n text, s text, c text) returns bigint language sql as $f$ insert into cron.job values (n, s, c) on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command returning 1::bigint $f$;
create schema net; create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int) returns bigint language sql as $f$ select 1::bigint $f$;
create schema extensions;
grant usage on schema public to anon, authenticated, service_role;`;

const psql = (db, sql, extra = []) => execFileSync('psql', [...PG, '-d', db, '-v', 'ON_ERROR_STOP=1', '-qtAX', ...extra, '-c', sql], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const roda = (db, texto) => execFileSync('psql', [...PG, '-d', db, '-v', 'ON_ERROR_STOP=1', '-qtAX', '-f', '-'], { input: texto, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
const falha = (db, sql) => { try { psql(db, sql); return ''; } catch (e) { return String(e.stderr || e.message); } };
function banco(t) {
  const db = 'gaveta_teste_' + Math.random().toString(36).slice(2, 10);
  psql('postgres', `create database ${db}`); t.after(() => psql('postgres', `drop database if exists ${db} with (force)`));
  roda(db, STUBS); return db;
}

test('configurar-avisos.sql no Postgres: idempotente, segredo sorteado no banco, Vault em dia e agendamento com iniciar', { skip: !PG.length && 'defina GAVETA_PG para rodar no Postgres local' }, t => {
  const db = banco(t);
  roda(db, SQL);
  const segredo = psql(db, `select valor from public.avisos_privado where chave = 'segredo'`);
  assert.match(segredo, /^[0-9a-f]{64}$/, 'segredo de 64 caracteres sorteado pelo banco');
  assert.ok(!SQL.includes(segredo), 'o segredo não está no texto do SQL');
  assert.equal(psql(db, `select decrypted_secret from vault.decrypted_secrets where name = 'gaveta_avisos_segredo'`), segredo, 'Vault com o mesmo segredo (o pg_cron lê de lá)');
  assert.match(psql(db, `select decrypted_secret from vault.decrypted_secrets where name = 'gaveta_url'`), /^https:\/\/[a-z0-9]+\.supabase\.co$/);
  const job = psql(db, `select command from cron.job where jobname = 'gaveta-enviar-avisos'`);
  assert.match(job, /'iniciar', not exists \(select 1 from public\.app_config where chave = 'vapid_public_key'\)/);
  assert.match(job, /gaveta_avisos_segredo/);
  // Rodar de novo: nada muda, nada quebra.
  const antes = psql(db, `select string_agg(name || '=' || secret, ',' order by name) from vault.secrets`);
  roda(db, SQL); roda(db, SQL);
  assert.equal(psql(db, `select valor from public.avisos_privado where chave = 'segredo'`), segredo);
  assert.equal(psql(db, `select string_agg(name || '=' || secret, ',' order by name) from vault.secrets`), antes);
  assert.equal(psql(db, `select count(*) from vault.secrets`), '2');
  assert.equal(psql(db, `select count(*) from cron.job`), '1');
});

test('configuração antiga: o segredo que já estava no Vault passa a valer na tabela privada', { skip: !PG.length && 'defina GAVETA_PG' }, t => {
  const db = banco(t), antigo = W.b64url(crypto.getRandomValues(new Uint8Array(32)));
  psql(db, `select vault.create_secret('${antigo}', 'gaveta_avisos_segredo')`);
  roda(db, SQL);
  assert.equal(psql(db, `select valor from public.avisos_privado where chave = 'segredo'`), antigo);
  assert.equal(psql(db, `select decrypted_secret from vault.decrypted_secrets where name = 'gaveta_avisos_segredo'`), antigo);
});

test('tabela privada: anon e authenticated não leem nem chamam; a chave do servidor só pelas funções', { skip: !PG.length && 'defina GAVETA_PG' }, t => {
  const db = banco(t); roda(db, SQL);
  for (const papel of ['anon', 'authenticated']) {
    assert.match(falha(db, `set role ${papel}; select * from public.avisos_privado`), /permission denied/, papel);
    assert.match(falha(db, `set role ${papel}; insert into public.avisos_privado values ('vapid', repeat('x', 40))`), /permission denied/, papel);
    assert.match(falha(db, `set role ${papel}; select public.avisos_privado_ler()`), /permission denied/, papel);
    assert.match(falha(db, `set role ${papel}; select public.avisos_vapid_guardar('B', 'x')`), /permission denied/, papel);
    assert.match(falha(db, `set role ${papel}; select public.avisos_publicar_chave('B')`), /permission denied/, papel);
    assert.match(falha(db, `set role ${papel}; insert into public.app_config values ('vapid_public_key', 'B${'A'.repeat(86)}')`), /permission denied/, papel);
  }
  assert.equal(psql(db, `set role anon; select count(*) from public.app_config`), '0', 'app_config continua legível (vazia)');
  assert.match(falha(db, `set role service_role; select * from public.avisos_privado`), /permission denied/, 'nem a chave do servidor lê a tabela direto');
  assert.equal(JSON.parse(psql(db, `set role service_role; select public.avisos_privado_ler()`)).segredo.length, 64);
  assert.match(psql(db, `select relrowsecurity::text from pg_class where oid = 'public.avisos_privado'::regclass`), /true/);
  assert.equal(psql(db, `select count(*) from pg_policies where tablename = 'avisos_privado'`), '0', 'RLS sem políticas');
});

test('par VAPID: guardado uma vez, a pública vai para app_config, chamadas seguintes e simultâneas recebem o mesmo par', { skip: !PG.length && 'defina GAVETA_PG' }, async t => {
  const db = banco(t); roda(db, SQL);
  const [a, b, c] = [await W.gerarVapid(), await W.gerarVapid(), await W.gerarVapid()];
  const guarda = k => JSON.parse(psql(db, `set role service_role; select public.avisos_vapid_guardar('${k.publica}', '${k.privada}')`));
  assert.deepEqual(guarda(a), a);
  assert.equal(psql(db, `set role anon; select valor from public.app_config where chave = 'vapid_public_key'`), a.publica);
  assert.deepEqual(guarda(b), a, 'a segunda chamada recebe o par que já estava');
  assert.equal(psql(db, `select valor from public.app_config`), a.publica);
  assert.deepEqual(W.lerPrivado(JSON.parse(psql(db, `set role service_role; select public.avisos_privado_ler()`))).vapid, a);
  assert.match(falha(db, `set role service_role; select public.avisos_vapid_guardar('B${'A'.repeat(85)}''', '${a.privada}')`), /fora do formato/);
  // app_config apagada: guardar de novo republica a mesma pública.
  psql(db, `delete from public.app_config`); assert.deepEqual(guarda(c), a); assert.equal(psql(db, `select valor from public.app_config`), a.publica);
  // Corrida: a primeira transação segura a linha; a segunda espera e recebe o par da primeira.
  psql(db, `delete from public.avisos_privado where chave = 'vapid'; delete from public.app_config`);
  const primeira = spawn('psql', [...PG, '-d', db, '-qtAX', '-v', 'ON_ERROR_STOP=1', '-c', `begin; set local role service_role; select public.avisos_vapid_guardar('${b.publica}', '${b.privada}'); select pg_sleep(1.2); commit;`], { stdio: ['ignore', 'pipe', 'pipe'] });
  let saida1 = ''; primeira.stdout.on('data', d => { saida1 += d; });
  const fim1 = new Promise(k => primeira.on('close', k));
  await new Promise(k => setTimeout(k, 400));
  const t0 = Date.now(), segunda = guarda(c), esperou = Date.now() - t0;
  assert.equal(await fim1, 0);
  assert.deepEqual(JSON.parse(saida1.trim().split('\n')[0]), b);
  assert.deepEqual(segunda, b, 'a segunda chamada simultânea recebe o par da primeira');
  assert.ok(esperou > 300, `a segunda esperou a primeira terminar (${esperou} ms)`);
  assert.equal(psql(db, `select count(*) from public.avisos_privado where chave = 'vapid'`), '1');
  assert.equal(psql(db, `select valor from public.app_config`), b.publica);
  // Secrets antigos: a pública deles é publicada.
  psql(db, `set role service_role; select public.avisos_publicar_chave('${c.publica}')`);
  assert.equal(psql(db, `select valor from public.app_config`), c.publica);
});

// Sem Postgres: os tipos que o aparelho manda são exatamente os que o check do SQL aceita, e os tipos novos do aparelho
// (desejo, garantia, saúde, INSS, golpe...) viram um desses, para não precisar de SQL novo nem mostrar palavras sensíveis ao servidor.
test('tipos dos avisos: o aparelho só manda tipos que o check do SQL já aceita', async () => {
  const N = await import('../js/notificacoes-calc.js');
  for (const arq of ['notificacoes.sql', 'configurar-avisos.sql']) {
    const sql = readFileSync(new URL('../supabase/' + arq, import.meta.url), 'utf8'), m = /tipo text not null check \(tipo in \(([^)]*)\)\)/.exec(sql);
    assert.ok(m, `check de tipo em ${arq}`);
    const aceitos = m[1].split(',').map(x => x.trim().replace(/^'|'$/g, ''));
    assert.deepEqual([...aceitos].sort(), [...N.TIPOS].sort(), `TIPOS igual ao check de ${arq}`);
    for (const [k, v] of Object.entries(N.TIPO_SERVIDOR)) assert.ok(aceitos.includes(v), `${k} → ${v} aceito por ${arq}`);
  }
  for (const t of ['desejo', 'garantia', 'saldo', 'esquecido', 'desafio', 'aluguel', 'saude', 'inss', 'golpe', 'casal', 'divida', 'mesada', 'qualquer-coisa', '', undefined, '__proto__', 'constructor'])
    assert.ok(N.TIPOS.includes(N.tipoServidor(t)), String(t));
  const servidor = new Set(Object.values(N.TIPO_SERVIDOR));
  for (const palavra of ['golpe', 'saude', 'inss', 'gravidez', 'divida', 'desejo', 'garantia']) assert.ok(!servidor.has(palavra), `${palavra} não vai para o servidor`);
});
