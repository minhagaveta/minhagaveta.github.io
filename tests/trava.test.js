import test from 'node:test'; import assert from 'node:assert/strict';
import * as T from '../js/trava-calc.js'; import * as C from '../js/crypto.js';
import { Session, Digital } from '../js/session.js'; import { Conflict } from '../js/backend.js'; import { emptyState, normalizeState } from '../js/state.js';

const ITER = 1000; // os testes usam poucas iterações; o app usa T.PIN_ITER

test('normaliza: padrão, tipos, PIN obrigatório para ligar e credencial para a digital', async () => {
  assert.deepEqual(T.normaliza({}), { trava: { ativa: false, minutos: 1, credId: '', pinHash: '', pinSal: '', usaDigital: false } });
  assert.deepEqual(T.normaliza(null).trava.ativa, false);
  const { pinHash, pinSal } = await T.hashPin('482915', ITER);
  const ok = T.normaliza({ trava: { ativa: true, minutos: 5, credId: 'AbC-_123xyz', pinHash, pinSal, usaDigital: true, lixo: 1 } }).trava;
  assert.deepEqual(ok, { ativa: true, minutos: 5, credId: 'AbC-_123xyz', pinHash, pinSal, usaDigital: true });
  assert.equal(T.normaliza({ trava: { ativa: true, minutos: 0 } }).trava.ativa, false, 'sem PIN não liga');
  assert.equal(T.normaliza({ trava: { minutos: 0 } }).trava.minutos, 0);
  assert.equal(T.normaliza({ trava: { minutos: 7 } }).trava.minutos, 1, 'tempo fora da lista volta ao padrão');
  assert.equal(T.normaliza({ trava: { usaDigital: true, credId: 'tem espaço' } }).trava.usaDigital, false, 'id inválido derruba a digital');
  assert.equal(T.normaliza({ trava: { ativa: true, pinHash: 'curto', pinSal } }).trava.ativa, false);
  assert.equal(T.normaliza({ trava: { ativa: 'sim', pinHash, pinSal } }).trava.ativa, false, 'só true liga');
  assert.equal(T.normaliza({ trava: { credId: 'a'.repeat(2000) } }).trava.credId, '');
  // passa pelo normalizador geral do estado
  assert.deepEqual(emptyState().trava, T.normaliza({}).trava);
  assert.equal(normalizeState({ ...emptyState(), trava: { ativa: true, minutos: 0, pinHash, pinSal } }).trava.ativa, true);
});

test('PIN: formato, fracos, hash com sal e conferência', async () => {
  for (const p of ['12345', '1234567', 'abcdef', '12 345']) assert.throws(() => T.validaPin(p), /6 números/);
  for (const p of ['000000', '123456', '654321', '121212', '123123', '999999']) assert.ok(T.pinFraco(p), p);
  for (const p of ['482915', '130599', '902741']) assert.equal(T.pinFraco(p), false, p);
  assert.throws(() => T.validaPin('482915', '482916'), /diferentes/);
  const a = await T.hashPin('482915', ITER), b = await T.hashPin('482915', ITER);
  assert.notEqual(a.pinHash, b.pinHash, 'sal novo a cada vez'); assert.equal(a.pinHash.length, 44); assert.equal(a.pinSal.length, 24);
  assert.ok(await T.confereHash('482915', a.pinHash, a.pinSal, ITER));
  assert.equal(await T.confereHash('482916', a.pinHash, a.pinSal, ITER), false);
  assert.equal(await T.confereHash('', a.pinHash, a.pinSal, ITER), false);
  assert.equal(await T.confereHash('482915', '', '', ITER), false);
  assert.equal(await T.confereHash('482915', a.pinHash, b.pinSal, ITER), false, 'sal de outro hash não confere');
  assert.ok(!JSON.stringify(a).includes('482915'));
  await assert.rejects(T.hashPin('111111', ITER), /fácil/);
});

test('tentativas: 5 erros encerram a sessão', () => {
  let n = 0, r;
  for (let i = 1; i <= 4; i++) { r = T.erro(n); n = r.erros; assert.equal(r.fim, false); assert.equal(r.restam, 5 - i); }
  assert.match(T.restamTexto(1), /Resta 1 tentativa/); assert.match(T.restamTexto(3), /Restam 3/);
  r = T.erro(n); assert.equal(r.fim, true); assert.equal(r.restam, 0);
  assert.equal(T.erro(99).erros, T.MAX_TENTATIVAS);
});

test('tempo fora da tela', () => {
  assert.ok(T.deveTrancar(0, 1)); assert.equal(T.deveTrancar(1, 59000), false); assert.ok(T.deveTrancar(1, 60000)); assert.equal(T.deveTrancar(5, 299000), false);
  assert.equal(T.deveTrancar(0, 30000, true), false, 'escolhendo arquivo espera 1 minuto'); assert.ok(T.deveTrancar(0, 60000, true));
});

test('base64 para endereço vai e volta', () => {
  for (const n of [1, 2, 3, 16, 32, 65]) { const a = crypto.getRandomValues(new Uint8Array(n)), s = T.b64url(a); assert.match(s, /^[A-Za-z0-9_-]+$/); assert.deepEqual(T.unb64url(s), a); }
});

test('conferência da resposta do WebAuthn', async () => {
  const rpIdHash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('minhagaveta.github.io')));
  const auth = flags => { const a = new Uint8Array(37); a.set(rpIdHash); a[32] = flags; return a; };
  const cli = o => new TextEncoder().encode(JSON.stringify({ type: 'webauthn.get', challenge: 'abc', origin: 'https://minhagaveta.github.io', ...o }));
  const esp = { desafio: 'abc', origem: 'https://minhagaveta.github.io', rpIdHash };
  assert.equal(T.confereAssercao(auth(0x05), cli(), esp), '');
  assert.match(T.confereAssercao(auth(0x01), cli(), esp), /não confirmou/, 'sem verificação do usuário');
  assert.match(T.confereAssercao(auth(0x05), cli({ challenge: 'xyz' }), esp), /pedido/);
  assert.match(T.confereAssercao(auth(0x05), cli({ origin: 'https://outro.site' }), esp), /outro endereço/);
  assert.match(T.confereAssercao(auth(0x05), cli({ type: 'webauthn.create' }), esp), /outro tipo/);
  const outro = auth(0x05); outro[0] ^= 1; assert.match(T.confereAssercao(outro, cli(), esp), /outro site/);
  assert.match(T.confereAssercao(new Uint8Array(10), cli(), esp), /incompleta/);
});

test('pacote do aparelho: cifra com a saída PRF e só abre com ela', async () => {
  const prf = crypto.getRandomValues(new Uint8Array(32)), credId = 'credencial-teste_1', obj = { v: 1, email: 'a@b.co', dek: 'AAAA', tag: 'x' };
  const box = await C.sealDevice(prf, credId, obj);
  assert.deepEqual(Object.keys(box).sort(), ['ct', 'iv']); assert.ok(!JSON.stringify(box).includes('a@b.co'));
  assert.deepEqual(await C.openDevice(prf, credId, box), obj);
  const outra = prf.slice(); outra[0] ^= 1;
  await assert.rejects(C.openDevice(outra, credId, box), /não abriu/, 'outra saída PRF');
  await assert.rejects(C.openDevice(prf, 'outra-credencial', box), /não abriu/, 'outra credencial (AAD e HKDF)');
  await assert.rejects(C.sealDevice(new Uint8Array(16), credId, obj), /chave esperada/);
  const mexido = { ...box, ct: box.ct.slice(0, -4) + (box.ct.endsWith('AAA=') ? 'BBB=' : 'AAA=') }; await assert.rejects(C.openDevice(prf, credId, mexido));
});

class Mem { remote = true; users = {}; async signUp(e, a) { e = e.toLowerCase(); this.users[e] = a; this.uid = 'u:' + e; return { session: true }; } async signIn(e, a) { e = e.toLowerCase(); if (this.users[e] !== a) throw Object.assign(new Error('E-mail ou senha incorretos.'), { status: 400 }); this.uid = 'u:' + e; } async load() { return structuredClone(this.rec) ?? null; } async create(p) { this.rec = { payload: p, rev: 1 }; return 1; } async save(p, r) { if (this.rec.rev !== r) throw new Conflict(); this.rec = { payload: structuredClone(p), rev: r + 1 }; return r + 1; } async changeAuth(a) { this.users[this.uid.slice(2)] = a; } async signOut() {} }
const E = 'trava@exemplo.com', PW = 'uma frase bem longa 1';

test('entrar com a digital: pacote abre o cofre; troca de senha ou de chave invalida', async () => {
  const b = new Mem(), s = new Session(b); await s.signUp(E, PW); s.state.rules.push({ key: 'segredo', dir: 'out', cat: 'saude' }); await s.save();
  await assert.rejects(s.devicePack('senha errada qualquer'), /não confere/);
  const prf = crypto.getRandomValues(new Uint8Array(32)), pack = await s.devicePack(PW);
  assert.equal(pack.email, E); assert.ok(pack.auth, 'com a nuvem leva a chave de autenticação'); assert.ok(!JSON.stringify(pack).includes(PW));
  const box = await C.sealDevice(prf, 'cred1', pack), aberto = await C.openDevice(prf, 'cred1', box);
  const s2 = new Session(b); await s2.signInDevice(aberto); assert.equal(s2.state.rules[0].key, 'segredo');
  // depois de trocar a senha, o pacote antigo não entra mais
  await s.changePassword(PW, 'outra frase bem longa 2');
  await assert.rejects(new Session(b).signInDevice(aberto), e => e.vencida === true);
  // modo local: troca da chave de recuperação também invalida (a marca do envelope muda)
  const l = new Mem(); l.remote = false; l.signIn = async e => { l.uid = 'u:' + e.toLowerCase(); if (!l.rec) throw new Error('E-mail ou senha incorretos.'); };
  const sl = new Session(l); await sl.signUp(E, PW); const pl = await sl.devicePack(PW); assert.equal(pl.auth, '', 'modo local não leva chave de autenticação');
  const sl2 = new Session(l); await sl2.signInDevice(pl); assert.ok(sl2.state);
  await sl.newRecovery(PW); await assert.rejects(new Session(l).signInDevice(pl), e => e.vencida === true);
  await assert.rejects(new Session(l).signInDevice({}), e => e.vencida === true);
});

test('Digital sem armazenamento do navegador não quebra (Node)', () => {
  assert.equal(Digital.cred(), null); assert.equal(Digital.pacote(), null); Digital.apagaPacote(); Digital.apagaTudo();
});

test('savePersonal grava o cofre pessoal com um grupo aberto', async () => {
  const b = new Mem(), s = new Session(b); await s.signUp(E, PW);
  s.personal.trava = T.normaliza({ trava: { minutos: 0 } }).trava; await s.savePersonal();
  const s2 = new Session(b); await s2.signIn(E, PW); assert.equal(s2.personal.trava.minutos, 0);
});

test('PRF no cadastro: só confirma com enabled true ou com a saída; o resto fica para conferir no primeiro pedido', () => {
  assert.equal(T.prfNoCadastro({ prf: { enabled: true } }), true);
  assert.equal(T.prfNoCadastro({ prf: { results: { first: new Uint8Array(32) } } }), true);
  for (const r of [{ prf: { enabled: false } }, { prf: {} }, {}, undefined, null, { credProps: { rk: true } }]) assert.equal(T.prfNoCadastro(r), null, JSON.stringify(r));
});
