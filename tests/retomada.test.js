import test from 'node:test'; import assert from 'node:assert/strict';
import * as R from '../js/retomada.js'; import { Session } from '../js/session.js'; import { Conflict } from '../js/backend.js';

// Lojas na memória no lugar do IndexedDB e do sessionStorage. A loja de chaves guarda o objeto CryptoKey como o IndexedDB guardaria.
const lojas = () => {
  const m = new Map(), ss = new Map();
  const chaves = { get: async id => m.get(id), put: async v => { m.set(v.id, v); }, del: async id => { m.delete(id); }, todas: async () => [...m.values()] };
  const sessao = { getItem: k => ss.has(k) ? ss.get(k) : null, setItem: (k, v) => ss.set(k, String(v)), removeItem: k => ss.delete(k) };
  R.usar({ chaves, sessao }); return { m, ss };
};
const MIN = 60000, V = 45 * MIN, T0 = Date.UTC(2026, 11, 30, 12, 0);
const PACK = { v: 1, email: 'ana@exemplo.com', uid: 'u1', auth: 'QXV0aEtleVNlY3JldGE=', dek: 'ZGVrLXNlY3JldGEtMzItYnl0ZXMtYmFzZTY0IQ==', tag: 'dGFn' };

test('cifra e decifra: nada em claro no sessionStorage e a chave não é exportável', async () => {
  const { m, ss } = lojas();
  const exp = await R.guardar({ pack: PACK, tela: 'lancamentos', espaco: 'grupo-casa-teste' }, V, T0);
  assert.equal(exp, T0 + V);
  const bruto = [...ss.values()].join('');
  for (const segredo of [PACK.email, PACK.auth, PACK.dek, 'lancamentos', 'grupo-casa-teste']) assert.ok(!bruto.includes(segredo), 'em claro: ' + segredo);
  const [rec] = m.values(); assert.equal(rec.chave.extractable, false); assert.deepEqual(rec.chave.usages.sort(), ['decrypt', 'encrypt']);
  await assert.rejects(crypto.subtle.exportKey('raw', rec.chave));
  const d = await R.abrir(T0 + MIN);
  assert.deepEqual(d, { pack: PACK, tela: 'lancamentos', espaco: 'grupo-casa-teste', erros: 0, exp: T0 + V });
  assert.equal(R.expiraEm(), T0 + V);
});

test('expiração: depois do prazo não abre e apaga o pacote e a chave', async () => {
  const { m, ss } = lojas();
  await R.guardar({ pack: PACK }, V, T0);
  assert.ok(await R.abrir(T0 + V - 1));
  assert.equal(await R.abrir(T0 + V), null);
  assert.equal(ss.size, 0); assert.equal(m.size, 0);
});

test('adulterado: trocar a expiração em claro, o texto cifrado ou a chave não abre', async () => {
  const { m, ss } = lojas(), K = 'gaveta.sessao';
  await R.guardar({ pack: PACK }, V, T0);
  const orig = ss.get(K), c = JSON.parse(orig);
  ss.set(K, JSON.stringify({ ...c, exp: c.exp + 10 * V })); assert.equal(await R.abrir(T0 + V + MIN), null, 'expiração esticada por fora');
  await R.guardar({ pack: PACK }, V, T0); const c2 = JSON.parse(ss.get(K));
  ss.set(K, JSON.stringify({ ...c2, ct: c2.ct.slice(0, -4) + (c2.ct.endsWith('AAA=') ? 'BBB=' : 'AAA=') })); assert.equal(await R.abrir(T0), null, 'texto cifrado mexido');
  await R.guardar({ pack: PACK }, V, T0); m.clear(); assert.equal(await R.abrir(T0), null, 'sem a chave do IndexedDB');
  assert.equal(ss.size, 0);
  ss.set(K, '{"v":1,"id":"curto"}'); assert.equal(await R.abrir(T0), null, 'formato inválido');
  ss.set(K, 'não é json'); assert.equal(await R.abrir(T0), null);
});

test('renovação: Continuar conectado conta 45 minutos de novo; atualizar muda tela, espaço e erros sem mudar o prazo', async () => {
  const { m } = lojas();
  await R.guardar({ pack: PACK, tela: 'visao' }, V, T0);
  assert.equal(await R.atualizar({ tela: 'cartoes', espaco: 'g2', erros: 2 }, T0 + 5 * MIN), T0 + V);
  let d = await R.abrir(T0 + 6 * MIN); assert.equal(d.tela, 'cartoes'); assert.equal(d.espaco, 'g2'); assert.equal(d.erros, 2); assert.equal(d.exp, T0 + V);
  const novo = await R.renovar(V, T0 + 41 * MIN); assert.equal(novo, T0 + 41 * MIN + V);
  d = await R.abrir(T0 + 50 * MIN); assert.ok(d, 'vale depois dos 45 minutos originais'); assert.equal(d.tela, 'cartoes');
  assert.equal([...m.values()][0].exp, novo, 'a chave no IndexedDB leva o prazo novo');
  assert.equal(await R.renovar(V, novo + 1), 0, 'vencido não renova');
  assert.equal(await R.atualizar({ tela: 'visao' }, T0), 0, 'sem pacote, nada a atualizar');
  // tela inválida não entra; erros ficam entre 0 e 4
  await R.guardar({ pack: PACK, tela: '<script>', erros: 99 }, V, T0); d = await R.abrir(T0); assert.equal(d.tela, ''); assert.equal(d.erros, 4);
});

test('limpeza: apagar tira o pacote e a chave; entrar de novo troca a chave; vencidas de abas fechadas somem', async () => {
  const { m, ss } = lojas();
  await R.guardar({ pack: PACK }, V, T0); const id1 = [...m.keys()][0];
  await R.guardar({ pack: PACK }, V, T0 + MIN); assert.equal(m.size, 1); assert.notEqual([...m.keys()][0], id1, 'entrar de novo usa chave nova e apaga a antiga');
  m.set('aba-fechada-vencida000', { id: 'aba-fechada-vencida000', chave: null, exp: T0 - 1 }); m.set('outra-aba-valida000000', { id: 'outra-aba-valida000000', chave: null, exp: T0 + V });
  await R.limparVencidas(T0); assert.ok(!m.has('aba-fechada-vencida000')); assert.ok(m.has('outra-aba-valida000000'), 'a de outra aba ainda no prazo fica');
  await R.apagar(); assert.equal(ss.size, 0); assert.equal(m.size, 1); assert.equal(R.expiraEm(), 0); assert.equal(await R.abrir(T0), null);
});

test('tempo: situação e contagem regressiva', () => {
  const exp = T0 + V;
  assert.equal(R.situacao(exp, T0), 'ok'); assert.equal(R.situacao(exp, T0 + 40 * MIN - 1), 'ok');
  assert.equal(R.situacao(exp, T0 + 40 * MIN), 'aviso'); assert.equal(R.situacao(exp, exp - 1), 'aviso');
  assert.equal(R.situacao(exp, exp), 'fim'); assert.equal(R.situacao(0, T0), 'fim');
  assert.equal(R.contagem(5 * MIN), '5:00'); assert.equal(R.contagem(4 * MIN + 1), '4:01'); assert.equal(R.contagem(9000), '0:09'); assert.equal(R.contagem(-5), '0:00');
});

// Mesmo backend simulado dos testes da trava.
class Mem { remote = true; users = {}; async signUp(e, a) { e = e.toLowerCase(); this.users[e] = a; this.uid = 'u:' + e; return { session: true }; } async signIn(e, a) { e = e.toLowerCase(); if (this.users[e] !== a) throw Object.assign(new Error('E-mail ou senha incorretos.'), { status: 400 }); this.uid = 'u:' + e; } async load() { return structuredClone(this.rec) ?? null; } async create(p) { this.rec = { payload: p, rev: 1 }; return 1; } async save(p, r) { if (this.rec.rev !== r) throw new Conflict(); this.rec = { payload: structuredClone(p), rev: r + 1 }; return r + 1; } async changeAuth(a) { this.users[this.uid.slice(2)] = a; } async signOut() {} }
const E = 'sessao@exemplo.com', PW = 'uma frase bem longa 1';

test('sessão: todo jeito de entrar entrega o pacote uma vez; ele reabre o cofre; trocar a senha avisa e invalida', async () => {
  lojas();
  const b = new Mem(), s = new Session(b), { recoveryKey } = await s.signUp(E, PW); s.state.rules.push({ key: 'segredo', dir: 'out', cat: 'saude' }); await s.save();
  const p1 = s.pacoteSessao(); assert.ok(p1 && p1.dek && p1.auth && p1.email === E && p1.uid === 'u:' + E); assert.equal(s.pacoteSessao(), null, 'só uma vez');
  assert.ok(!JSON.stringify(p1).includes(PW));
  const s2 = new Session(b); await s2.signIn(E, PW); const p2 = s2.pacoteSessao(); assert.equal(p2.dek, p1.dek); assert.equal(p2.tag, p1.tag);
  // reabre como o app faz ao recarregar: pacote cifrado na aba, chave no IndexedDB
  await R.guardar({ pack: p2, tela: 'visao' }, V, T0); const d = await R.abrir(T0 + MIN);
  const s3 = new Session(b); await s3.signInDevice(d.pack); assert.equal(s3.state.rules[0].key, 'segredo'); assert.ok(s3.pacoteSessao(), 'digital e retomada também entregam');
  // trocar a senha chama onChaveMudou (o app apaga o pacote) e o pacote antigo não entra mais
  let avisou = 0; s3.onChaveMudou = () => avisou++;
  await s3.changePassword(PW, 'outra frase bem longa 2'); assert.equal(avisou, 1);
  await assert.rejects(new Session(b).signInDevice(d.pack), e => e.vencida === true);
  const chave2 = await s3.newRecovery('outra frase bem longa 2'); assert.equal(avisou, 2);
  // recuperar com a chave de recuperação também entrega um pacote novo, já com a senha nova
  const s4 = new Session(b); await assert.rejects(s4.recover(E, recoveryKey, 'terceira frase longa'), /incorreta/); // a chave antiga foi trocada
  await s4.recover(E, chave2, 'terceira frase longa'); const p4 = s4.pacoteSessao();
  await R.guardar({ pack: p4 }, V, T0); const s5 = new Session(b); await s5.signInDevice((await R.abrir(T0)).pack); assert.equal(s5.state.rules[0].key, 'segredo');
  await s5.lock(); assert.equal(s5.pacoteSessao(), null, 'trancar esquece o pacote da memória');
});
