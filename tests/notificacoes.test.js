// Testes do módulo de notificações: cálculo dos avisos, cifra do texto, Web Push (VAPID + aes128gcm) e o service worker.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as N from '../js/notificacoes-calc.js';
import * as W from '../supabase/functions/enviar-avisos/webpush.js';

const conta = (o) => ({ id: o.id || o.name, name: o.name, amount: o.amount ?? 0, kind: o.kind || 'mensal', day: o.day || 1, date: o.date || '', cat: '', paid: o.paid || [] });
const agora = new Date(2026, 11, 30, 10, 0, 0); // 30/12/2026 10h, no fuso do computador
const so = (lista, tipo) => lista.filter(a => a.tipo === tipo);

test('normaliza: padrões e validação', () => {
  assert.deepEqual(N.normaliza({}).notificacoes, N.prefsVazias());
  const n = N.normaliza({ notificacoes: { conta: { d3: true, d1: 'x' }, fatura: false, hora: 30, diaMeta: 3, discreto: true } }).notificacoes;
  assert.equal(n.conta.d3, true); assert.equal(n.conta.d1, true); assert.equal(n.fatura, false);
  assert.equal(n.hora, 9); assert.equal(n.diaMeta, 3); assert.equal(n.discreto, true);
  assert.deepEqual(Object.keys(N.normaliza(null)), ['notificacoes']);
});

test('contas a vencer: D-3, D-1 e no dia, na hora escolhida, só nos próximos 30 dias', () => {
  const st = { bills: [conta({ name: 'Luz', amount: 23000, day: 5 })] };
  const l = so(N.planejar(st, { conta: { d3: true, d1: true, d0: true }, hora: 8 }, agora), 'conta');
  assert.deepEqual(l.map(a => a.quando.getTime()), [N.instante('2027-01-02', 8), N.instante('2027-01-04', 8), N.instante('2027-01-05', 8)].map(d => d.getTime()));
  assert.match(l[0].texto, /^Luz R\$ 230,00 vence em 3 dias \(terça, 05\/01\)\.$/);
  assert.equal(l[1].texto, 'Luz R$ 230,00 vence amanhã.');
  assert.equal(l[2].texto, 'Luz R$ 230,00 vence hoje.'); assert.equal(l[2].titulo, 'Conta vence hoje');
  assert.ok(l.every(a => a.tela === 'contas'));
  assert.ok(N.planejar(st, {}, agora).every(a => a.quando > agora && a.quando - agora <= 30 * 864e5));
});

test('contas: mês pago não avisa; várias no mesmo dia viram um aviso; dia 31 vira o último dia do mês', () => {
  const st = { bills: [conta({ name: 'Aluguel', amount: 150000, day: 31, paid: ['2026-12'] }), conta({ name: 'Água', amount: 8000, day: 31 }), conta({ name: 'Net', amount: 9990, day: 10 }), conta({ name: 'Gás', amount: 4500, day: 10 }), conta({ name: 'IPVA', kind: 'unica', date: '2027-01-12', amount: 50000 })] };
  const l = so(N.planejar(st, { conta: { d3: false, d1: true, d0: false } }, new Date(2026, 11, 29, 10)), 'conta');
  assert.equal(l.find(a => a.id.includes('2026-12-31')).texto, 'Água R$ 80,00 vence amanhã.'); // o aluguel de dezembro já foi pago
  assert.equal(l.find(a => a.id.includes('2027-01-10')).texto, '2 contas vencem amanhã: Net R$ 99,90 e Gás R$ 45,00.');
  assert.ok(l.some(a => a.texto === 'IPVA R$ 500,00 vence amanhã.'));
  assert.equal(l.length, 3);
  const fev = so(N.planejar({ bills: [conta({ name: 'X', day: 31 })] }, { conta: { d0: true, d1: false } }, new Date(2027, 1, 1, 10)), 'conta');
  assert.equal(N.isoLocal(fev[0].quando), '2027-02-28');
});

test('modo discreto esconde os valores; conta sem valor sai sem valor', () => {
  const st = { bills: [conta({ name: 'Luz', amount: 23000, day: 31 }), conta({ name: 'Gás', amount: 0, day: 2 })] };
  const l = N.planejar(st, { discreto: true }, agora);
  assert.ok(l.every(a => !/R\$/.test(a.texto)));
  assert.ok(N.planejar(st, {}, agora).some(a => a.texto === 'Gás vence amanhã.'));
});

test('fatura, despesa do ano, meta da semana, resumo do mês e renovar', () => {
  const st = { cards: { Nubank: { close: 5, due: 12, limit: 0 }, 'Cartão Inter': { close: 20, due: 1, limit: 0 } },
    anuais: { list: [{ id: 'a', name: 'IPVA', value: 120000, months: [1], parc: 1, dia: 20, pagos: [], deps: [] }] },
    goals: { list: [{ id: 'g', name: 'Viagem', target: 300000, due: '2027-06-01', created: '2026-10-01', upd: '', deposits: [{ id: 'd', date: '2026-11-01', value: 50000 }] }], reserve: { deposits: [] } } };
  const l = N.planejar(st, { meta: true, diaMeta: 1 }, agora);
  const f = so(l, 'fatura');
  assert.equal(f[0].texto, 'A fatura do cartão Nubank fecha amanhã (05/01). O que você comprar a partir daí entra na fatura seguinte; a que fecha agora vence em 12/01.');
  assert.equal(N.isoLocal(f[0].quando), '2027-01-04');
  assert.ok(f.some(a => a.texto.startsWith('A fatura do Cartão Inter fecha amanhã (20/01)') && a.texto.includes('vence em 01/02')));
  assert.deepEqual(so(l, 'anual').map(a => N.isoLocal(a.quando)), ['2027-01-13', '2027-01-19']);
  assert.equal(so(l, 'anual')[1].texto, 'IPVA R$ 1.200,00 vence amanhã.');
  const m = so(l, 'meta'); assert.ok(m.length >= 4 && m.every(a => a.quando.getDay() === 1));
  assert.match(m[0].texto, /^Faltam R\$ 2\.500,00 para Viagem\. Guardando R\$ [\d.,]+ por semana, você chega até 01\/06\.$/);
  const r = so(l, 'resumo'); assert.equal(r.length, 1); assert.equal(N.isoLocal(r[0].quando), '2027-01-01'); assert.match(r[0].texto, /^Dezembro acabou/); assert.equal(r[0].tela, 'fechamento');
  const ren = l.at(-1); assert.equal(ren.tipo, 'renovar'); assert.equal(N.isoLocal(ren.quando), N.somaDias('2026-12-30', N.DIAS_RENOVAR));
  assert.ok(!N.planejar(st, { fatura: false, anual: false, meta: false, resumo: false }, agora, { renovar: false }).length);
});

test('DARF: avisa 5 dias e 1 dia antes do último dia útil do mês seguinte', () => {
  const st = { trades: [{ id: '1', date: '2026-11-03', ticker: 'PETR4', side: 'C', qty: 1000, value: 2000000, fees: 0, inst: '' }, { id: '2', date: '2026-11-20', ticker: 'PETR4', side: 'V', qty: 1000, value: 3000000, fees: 0, inst: '' }], events: [], ir: { prej: {}, cls: {}, paid: [] } };
  const l = so(N.planejar(st, {}, new Date(2026, 11, 20, 10)), 'darf');
  assert.deepEqual(l.map(a => N.isoLocal(a.quando)), ['2026-12-26', '2026-12-30']);
  assert.match(l[1].texto, /^O DARF das ações de novembro R\$ [\d.,]+ vence amanhã\. Código 6015\.$/);
  assert.equal(so(N.planejar({ ...st, ir: { ...st.ir, paid: ['2026-11'] } }, {}, new Date(2026, 11, 20, 10)), 'darf').length, 0);
});

test('um tipo com dado estranho não derruba os outros; teto de avisos', () => {
  const st = { bills: [conta({ name: 'Luz', day: 31 })], cards: { X: null }, anuais: { list: [null] }, trades: [{}], goals: 7 };
  assert.ok(so(N.planejar(st, {}, agora), 'conta').length > 0);
  const muitas = { bills: Array.from({ length: 100 }, (_, i) => conta({ id: 'c' + i, name: 'C' + i, day: (i % 28) + 1, amount: i + 1 })) };
  const l = N.planejar(muitas, { conta: { d3: true, d1: true, d0: true } }, agora);
  assert.ok(l.length <= N.MAX_AVISOS); assert.equal(l.at(-1).tipo, 'renovar');
});

test('deHoje e exemplo', () => {
  const st = { bills: [conta({ name: 'Luz', amount: 23000, day: 30 })] };
  const h = N.deHoje(st, {}, new Date(2026, 11, 30, 15)); // às 15h ainda mostra o aviso das 9h
  assert.equal(h.length, 1); assert.equal(h[0].texto, 'Luz R$ 230,00 vence hoje.');
  assert.equal(N.exemplo({ bills: [] }, {}, agora).ficticio, true);
  assert.equal(N.exemplo({ bills: [conta({ name: 'Net', amount: 9990, day: 15 })] }, {}, agora).texto, 'Net R$ 99,90 vence em 3 dias (sexta, 15/01).');
});

test('cifra e decifra o texto do aviso com a chave do aparelho', async () => {
  const k = await N.novaChave(), ap = crypto.randomUUID(), a = { titulo: 'Conta a vencer', texto: 'Luz R$ 230,00 vence amanhã.', tela: 'contas', tag: 'conta-x' };
  const c = await N.cifrarAviso(k, ap, a), o = JSON.parse(c);
  assert.equal(o.v, 1); assert.equal(o.a, ap); assert.ok(!c.includes('Luz') && !c.includes('230'));
  assert.deepEqual(await N.decifrarAviso(k, c), a);
  assert.equal(await N.decifrarAviso(await N.novaChave(), c), null);                 // outra chave
  assert.equal(await N.decifrarAviso(k, JSON.stringify({ ...o, a: crypto.randomUUID() })), null); // outro aparelho (AAD)
  assert.equal(await N.decifrarAviso(k, JSON.stringify({ ...o, ct: o.ct.slice(0, -4) + 'AAAA' })), null); // alterado
  assert.equal(await N.decifrarAviso(k, 'lixo'), null);
  await assert.rejects(crypto.subtle.exportKey('raw', k));                            // a chave não sai do aparelho
  const linhas = await N.linhasDaFila(k, ap, N.planejar({ bills: [conta({ name: 'Luz', day: 31 })] }, {}, agora));
  assert.ok(linhas.length && linhas.every(l => l.send_at.endsWith('Z') && N.TIPOS.includes(l.tipo) && l.payload_cifrado.length < 3000));
  assert.notEqual(await N.resumo([{ id: 'a', quando: agora, texto: 'x' }]), await N.resumo([{ id: 'a', quando: agora, texto: 'y' }]));
});

test('chave pública VAPID', async () => {
  const v = await W.gerarVapid(), b = N.chaveVapid(v.publica);
  assert.equal(b.length, 65); assert.equal(b[0], 4);
  assert.equal(N.chaveVapid(''), null); assert.equal(N.chaveVapid(undefined), null); assert.equal(N.chaveVapid('abc'), null);
});

/* ---------- Web Push: o lado do celular, para conferir a cifra ---------- */
async function hkdf(salt, ikm, info, n) { const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']); return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, n * 8)); }
const cat = (...p) => { const o = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of p) { o.set(x, i); i += x.length; } return o; };
async function celular() {
  const par = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']), pub = new Uint8Array(await crypto.subtle.exportKey('raw', par.publicKey)), auth = crypto.getRandomValues(new Uint8Array(16));
  return { par, pub, auth, inscricao: { endpoint: 'https://fcm.googleapis.com/fcm/send/abc123', p256dh: W.b64url(pub), auth: W.b64url(auth) } };
}
async function abrirNoCelular(c, corpo) {
  const sal = corpo.slice(0, 16), rs = new DataView(corpo.buffer, corpo.byteOffset + 16, 4).getUint32(0), n = corpo[20], as = corpo.slice(21, 21 + n), ct = corpo.slice(21 + n);
  assert.equal(rs, 4096); assert.equal(n, 65);
  const asKey = await crypto.subtle.importKey('raw', as, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: asKey }, c.par.privateKey, 256)), te = new TextEncoder();
  const ikm = await hkdf(c.auth, ecdh, cat(te.encode('WebPush: info\0'), c.pub, as), 32);
  const cek = await hkdf(sal, ikm, te.encode('Content-Encoding: aes128gcm\0'), 16), nonce = await hkdf(sal, ikm, te.encode('Content-Encoding: nonce\0'), 12);
  const claro = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']), ct));
  assert.equal(claro.at(-1), 2);
  return new TextDecoder().decode(claro.slice(0, -1));
}

test('Web Push: carga aes128gcm abre no celular e o JWT VAPID confere', async () => {
  const v = await W.gerarVapid(), vapid = await W.importarVapid(v.publica, v.privada), c = await celular();
  const texto = JSON.stringify({ v: 1, a: crypto.randomUUID(), iv: 'AAAA', ct: 'BBBB' });
  const { url, init } = await W.montarPedido({ inscricao: c.inscricao, texto, vapid, assunto: 'mailto:dono@exemplo.com' });
  assert.equal(url, c.inscricao.endpoint);
  assert.equal(init.headers['Content-Encoding'], 'aes128gcm'); assert.equal(init.headers.TTL, '43200');
  assert.equal(await abrirNoCelular(c, init.body), texto);
  const [, t, k] = init.headers.Authorization.match(/^vapid t=([^,]+), k=(.+)$/); assert.equal(k, v.publica);
  const [cab, corpo, ass] = t.split('.'), dados = JSON.parse(new TextDecoder().decode(W.deB64url(corpo)));
  assert.equal(dados.aud, 'https://fcm.googleapis.com'); assert.equal(dados.sub, 'mailto:dono@exemplo.com'); assert.ok(dados.exp > Date.now() / 1000);
  const pub = await crypto.subtle.importKey('raw', W.deB64url(v.publica), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, W.deB64url(ass), new TextEncoder().encode(cab + '.' + corpo)));
});

test('Web Push: só servidores de push conhecidos e chaves válidas', async () => {
  assert.ok(W.endpointValido('https://fcm.googleapis.com/fcm/send/x'));
  assert.ok(W.endpointValido('https://web.push.apple.com/QGx'));
  assert.ok(W.endpointValido('https://updates.push.services.mozilla.com/wpush/v2/x'));
  for (const u of ['http://fcm.googleapis.com/x', 'https://evil.com/fcm.googleapis.com/', 'https://fcm.googleapis.com.evil.com/x', 'https://169.254.169.254/']) assert.ok(!W.endpointValido(u), u);
  const v = await W.gerarVapid(), vapid = await W.importarVapid(v.publica, v.privada);
  await assert.rejects(W.montarPedido({ inscricao: { endpoint: 'https://exemplo.com/x', p256dh: 'a', auth: 'b' }, texto: 'x', vapid, assunto: 'mailto:a@b.c' }));
  await assert.rejects(W.importarVapid('abc', 'def'));
  await assert.rejects(W.cifrarCarga('x', W.b64url(new Uint8Array(10)), W.b64url(new Uint8Array(16))));
});

/* ---------- Service worker: push e clique, num ambiente simulado ---------- */
function carregaSW(chaves) {
  const ev = {}, mostradas = [], abertas = [];
  const idb = { open: () => { const r = {}; setTimeout(() => { r.result = { transaction: () => ({ objectStore: () => ({ get: id => { const g = {}; setTimeout(() => { g.result = chaves[id]; g.onsuccess(); }); return g; } }) }) }; r.onsuccess(); }); return r; } };
  const self = { addEventListener: (t, f) => { ev[t] = f; }, registration: { scope: 'https://minhagaveta.github.io/', showNotification: async (t, o) => mostradas.push([t, o]) }, clients: { matchAll: async () => [], openWindow: async u => abertas.push(u), claim: async () => {} }, skipWaiting: () => {} };
  vm.runInNewContext(readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), { self, indexedDB: idb, crypto, atob, TextEncoder, TextDecoder, URL, caches: {}, fetch, location: { origin: 'https://minhagaveta.github.io' }, Response });
  const dispara = async (tipo, dados) => { let p; ev[tipo]({ ...dados, waitUntil: x => { p = x; } }); await p; };
  return { ev, mostradas, abertas, dispara };
}

test('sw.js: decifra o aviso, mostra genérico sem a chave e abre a tela certa', async () => {
  const k = await N.novaChave(), ap = crypto.randomUUID(), c = await N.cifrarAviso(k, ap, { titulo: 'Conta a vencer', texto: 'Luz R$ 230,00 vence amanhã.', tela: 'contas', tag: 'conta-1' });
  const sw = carregaSW({ [ap]: { id: ap, key: k } });
  assert.ok(sw.ev.fetch && sw.ev.install && sw.ev.activate, 'o cache continua no lugar');
  await sw.dispara('push', { data: { text: () => c } });
  assert.deepEqual([sw.mostradas[0][0], sw.mostradas[0][1].body, sw.mostradas[0][1].tag, sw.mostradas[0][1].data.tela], ['Conta a vencer', 'Luz R$ 230,00 vence amanhã.', 'conta-1', 'contas']);
  await sw.dispara('push', { data: { text: () => c.replace(ap, crypto.randomUUID()) } });
  assert.deepEqual([sw.mostradas[1][0], sw.mostradas[1][1].body], ['Gaveta', 'Você tem um aviso na Gaveta.']);
  await sw.dispara('push', { data: null });
  assert.equal(sw.mostradas[2][1].body, 'Você tem um aviso na Gaveta.');
  let fechou = false;
  await sw.dispara('notificationclick', { notification: { close: () => { fechou = true; }, data: { tela: 'contas' } } });
  assert.ok(fechou); assert.deepEqual(sw.abertas, ['https://minhagaveta.github.io/#contas']);
  await sw.dispara('notificationclick', { notification: { close() {}, data: { tela: '../../evil' } } });
  assert.equal(sw.abertas[1], 'https://minhagaveta.github.io/#visao');
});

/* ---------- Edge Function enviar-avisos com Deno e rede simulados (o Node 22.18+ lê o .ts tirando os tipos) ---------- */
test('Edge Function: exige o segredo ou um login, manda, apaga inscrições mortas e atende o teste', async t => {
  const v = await W.gerarVapid(), c = await celular(); let handler; const chamadas = [];
  const envs = { VAPID_PUBLIC_KEY: v.publica, VAPID_PRIVATE_KEY: v.privada, VAPID_SUBJECT: 'mailto:dono@exemplo.com', AVISOS_SEGREDO: 'um-segredo-bem-longo', SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SECRET_KEYS: JSON.stringify({ default: 'sb_secret_abc' }) };
  const antes = { Deno: globalThis.Deno, fetch: globalThis.fetch };
  globalThis.Deno = { env: { get: k => envs[k] }, serve: f => { handler = f; } };
  globalThis.fetch = async (url, init = {}) => {
    chamadas.push({ url, init });
    if (url.endsWith('/rpc/push_pegar')) return new Response(JSON.stringify([{ fila_id: 1, ...c.inscricao, endpoint: 'https://fcm.googleapis.com/fcm/send/ok', payload: 'carga-cifrada' }, { fila_id: 2, ...c.inscricao, endpoint: 'https://fcm.googleapis.com/fcm/send/morta', payload: 'x' }]));
    if (url.endsWith('/rpc/push_apagar_inscricoes')) return new Response(null, { status: 204 });
    if (url.endsWith('/rpc/avisos_privado_ler')) return new Response(JSON.stringify({ segredo: 'b'.repeat(64) }));
    if (url.endsWith('/auth/v1/user')) return init.headers.Authorization === 'Bearer eyJbom' ? new Response(JSON.stringify({ id: 'u1' })) : new Response('{}', { status: 401 });
    if (url.endsWith('/send/ok')) return new Response(null, { status: 201 });
    if (url.endsWith('/send/morta')) return new Response(null, { status: 410 });
    return new Response('?', { status: 500 });
  };
  try {
    try { await import('../supabase/functions/enviar-avisos/index.ts'); } catch (e) { t.skip('este Node não lê TypeScript: ' + e.message); return; }
    const pede = (headers, body = '{}', method = 'POST') => handler(new Request('https://f.supabase.co/functions/v1/enviar-avisos', { method, headers, body: method === 'POST' ? body : undefined }));
    assert.equal((await pede({})).status, 401);
    assert.equal(chamadas.filter(x => x.url.includes('/rest/')).length, 0, 'sem segredo nem login, nem chega no banco');
    assert.equal((await pede({ 'x-avisos-segredo': 'errado' })).status, 401);
    assert.deepEqual(chamadas.map(x => x.url.split('/rest/v1/')[1]).filter(Boolean), ['rpc/avisos_privado_ler'], 'segredo errado: só confere o do banco, não pega avisos');
    chamadas.length = 0;
    assert.equal((await pede({ 'x-avisos-segredo': 'b'.repeat(64) })).status, 200, 'o segredo sorteado pelo banco também abre');
    chamadas.length = 0;
    const r = await pede({ 'x-avisos-segredo': 'um-segredo-bem-longo' });
    assert.ok(!chamadas.some(x => x.url.endsWith('/rpc/avisos_privado_ler')), 'com os secrets antigos, nem lê a tabela privada');
    assert.deepEqual(await r.json(), { enviados: 1, falhas: 0, apagadas: 1 });
    const pegar = chamadas.find(x => x.url.endsWith('/rpc/push_pegar'));
    assert.equal(pegar.init.headers.apikey, 'sb_secret_abc'); assert.equal(pegar.init.headers.Authorization, undefined); assert.deepEqual(JSON.parse(pegar.init.body), { p_limite: 300 });
    const ok = chamadas.find(x => x.url.endsWith('/send/ok'));
    assert.equal(await abrirNoCelular(c, ok.init.body), 'carga-cifrada'); // repassa o texto como veio, sem abrir
    assert.deepEqual(JSON.parse(chamadas.find(x => x.url.endsWith('/rpc/push_apagar_inscricoes')).init.body), { p_endpoints: ['https://fcm.googleapis.com/fcm/send/morta'] });
    chamadas.length = 0;
    assert.equal((await pede({ Authorization: 'Bearer eyJbom' }, '{"teste":true}')).status, 200);
    assert.deepEqual(JSON.parse(chamadas.find(x => x.url.endsWith('/rpc/push_pegar')).init.body), { p_limite: 5, p_user: 'u1' });
    assert.equal((await pede({ Authorization: 'Bearer eyJruim' })).status, 401);
    assert.equal((await pede({}, null, 'OPTIONS')).headers.get('access-control-allow-origin'), '*');
  } finally { globalThis.Deno = antes.Deno; globalThis.fetch = antes.fetch; }
});

test('tipo do aparelho vira um tipo genérico do servidor (a fila nunca leva golpe, saúde ou INSS)', async () => {
  for (const t of N.TIPOS) assert.equal(N.tipoServidor(t), t);
  assert.equal(N.tipoServidor('desejo'), 'meta'); assert.equal(N.tipoServidor('desafio'), 'meta'); assert.equal(N.tipoServidor('casal'), 'meta');
  assert.equal(N.tipoServidor('garantia'), 'anual'); assert.equal(N.tipoServidor('aluguel'), 'anual'); assert.equal(N.tipoServidor('saude'), 'anual'); assert.equal(N.tipoServidor('inss'), 'anual');
  assert.equal(N.tipoServidor('saldo'), 'conta'); assert.equal(N.tipoServidor('divida'), 'conta');
  assert.equal(N.tipoServidor('golpe'), 'resumo'); assert.equal(N.tipoServidor('esquecido'), 'resumo'); assert.equal(N.tipoServidor('mei'), 'darf');
  assert.equal(N.tipoServidor('nao-existe'), 'resumo'); assert.equal(N.tipoServidor('toString'), 'resumo'); assert.equal(N.tipoServidor(undefined), 'resumo');
  assert.ok(Object.isFrozen(N.TIPO_SERVIDOR));
  const k = await N.novaChave(), ap = crypto.randomUUID(), quando = new Date(Date.now() + 864e5);
  const linhas = await N.linhasDaFila(k, ap, [{ id: 'golpe:1', tipo: 'golpe', quando, titulo: 'Kit antigolpe', texto: 'x', tela: 'visao', tag: 'golpe-1' }, { id: 'saude:1', tipo: 'saude', quando, titulo: 'Plano de saúde', texto: 'y', tela: 'visao', tag: 'saude-1' }]);
  assert.deepEqual(linhas.map(l => l.tipo), ['resumo', 'anual']);
  assert.ok(linhas.every(l => !/golpe|sa[uú]de/i.test(l.tipo + l.payload_cifrado)));
  // O texto continua com o tipo de verdade, só que cifrado.
  assert.equal((await N.decifrarAviso(k, linhas[0].payload_cifrado)).tag, 'golpe-1');
});
