import * as C from './crypto.js';
import { Conflict } from './backend.js';
import { emptyState, normalizeState } from './state.js';

/** Junta as listas de grupos sem perder nenhuma chave (por exemplo, ao restaurar uma cópia antiga). */
const juntaGrupos = (atual = [], novo = []) => [...atual, ...novo.filter(g => !atual.some(a => a.id === g.id))];

/**
 * O que a trava com digital guarda NESTE aparelho (nunca dados nem chaves em claro):
 * - prumo.trava.cred: id da credencial da digital cadastrada aqui e se ela tem a extensão PRF;
 * - prumo.digital: pacote cifrado para entrar com a digital (texto cifrado, id da credencial e sal do PRF).
 */
const K_CRED = 'prumo.trava.cred', K_DIG = 'prumo.digital', URL64 = /^[A-Za-z0-9_-]{16,1400}$/, B64 = /^[A-Za-z0-9+/]+={0,2}$/;
const lerLocal = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
export const Digital = {
  /** prf: true (o aparelho devolve a chave), false (não devolve) ou null (ainda não sabemos: confere no primeiro pedido da digital).
   *  v: 2 para o cadastro como chave de acesso (residentKey 'required'), que no Android vai para o Gerenciador de Senhas do Google. */
  cred() { const c = lerLocal(K_CRED); return c && URL64.test(c.id) ? { id: c.id, prf: c.prf === true ? true : c.prf === false ? false : null, v: c.v === 2 ? 2 : 1 } : null; },
  gravaCred(id, prf, v = 2) { localStorage.setItem(K_CRED, JSON.stringify({ id, prf: prf === true ? true : prf === false ? false : null, v })); },
  pacote() { const d = lerLocal(K_DIG); return d && d.v === 1 && URL64.test(d.credId) && B64.test(d.sal) && B64.test(d.iv) && B64.test(d.ct) ? d : null; },
  gravaPacote(d) { localStorage.setItem(K_DIG, JSON.stringify({ v: 1, credId: d.credId, sal: d.sal, iv: d.iv, ct: d.ct })); },
  /** Esquece só o atalho de entrar com a digital (por exemplo, depois de trocar a senha). */
  apagaPacote() { try { localStorage.removeItem(K_DIG); } catch { /* nada a apagar */ } },
  /** Desligar a trava: apaga tudo o que ela pôs neste aparelho. */
  apagaTudo() { try { localStorage.removeItem(K_DIG); localStorage.removeItem(K_CRED); } catch { /* nada a apagar */ } },
};
/** Erro de quem tentou entrar com a digital, mas a senha, a chave de recuperação ou a conta mudou: o pacote do aparelho não vale mais. */
const vencida = () => Object.assign(new Error('A senha ou a chave de recuperação mudou desde que você ligou a digital neste aparelho. Entre com a senha e ligue a digital de novo em Trava com digital.'), { vencida: true });

/**
 * Cofre aberto: chave e dados abertos existem só na memória desta aba. Para continuar conectado ao recarregar, o app guarda um
 * pacote cifrado por uma chave não exportável (js/retomada.js), que vale por 45 minutos e some ao fechar a aba.
 * Além do cofre pessoal, a pessoa pode abrir grupos de finanças compartilhadas. Cada grupo tem um cofre
 * próprio, cifrado com a chave do grupo, que fica guardada dentro do cofre pessoal de cada membro.
 */
export class Session {
  #dek; #env; #rev; #queue = Promise.resolve(); #personal = null; #groups = new Map(); #todo = new Set(); #mat = null;
  pending = 0; dirty = false; active = ''; onStatus = () => {}; onConflict = () => {};
  /** Chamado quando a senha ou a chave de recuperação muda: o app apaga o pacote de retomada da sessão. */
  onChaveMudou = () => {};
  constructor(backend) { this.backend = backend; }
  #id() { return this.backend.uid; }

  /** Dados do espaço aberto: '' é o pessoal; outro valor é o id de um grupo. */
  get state() { return this.active ? this.#groups.get(this.active)?.state ?? null : this.#personal; }
  set state(v) {
    if (this.active) { v.groups = []; this.#groups.get(this.active).state = v; }
    else { v.groups = juntaGrupos(this.#personal?.groups, v.groups); this.#personal = v; }
  }
  /** Grupos de que a pessoa participa: [{id, name}]. */
  get groups() { return (this.#personal?.groups || []).map(({ id, name }) => ({ id, name })); }
  get spaceName() { return this.active ? this.groups.find(g => g.id === this.active)?.name || 'Grupo' : 'Pessoal'; }

  async signUp(email, password) {
    const k = await C.deriveFromPassword(email, password);
    const { session } = await this.backend.signUp(email, k.auth);
    return session ? this.#create(email, k.kek, k.auth) : { confirmEmail: true };
  }
  async signIn(email, password) {
    const k = await C.deriveFromPassword(email, password);
    await this.backend.signIn(email, k.auth);
    const rec = await this.backend.load();
    if (!rec) return this.#create(email, k.kek, k.auth);   // primeiro acesso após confirmar o e-mail
    const raw = await C.rawWithPassword(rec.payload, this.#id(), k.kek), raw64 = C.b64(raw); raw.fill(0);
    this.#dek = await C.importDek(raw64);
    await this.#adopt(rec, email); await this.#material(raw64, k.auth); return {};
  }
  /** Entra com o pacote que a digital abriu (ver Digital). Confere se a senha e a chave de recuperação ainda são as mesmas. */
  async signInDevice(p) {
    if (!p || typeof p.email !== 'string' || typeof p.dek !== 'string' || typeof p.tag !== 'string') throw vencida();
    try { if (this.backend.remote) await this.backend.signIn(p.email, p.auth); else await this.backend.signIn(p.email); }
    catch (e) { if (!this.backend.remote || e.status === 400) throw vencida(); throw e; }
    const rec = await this.backend.load();
    if (!rec || (p.uid && p.uid !== this.#id()) || await C.envTag(rec.payload) !== p.tag) { await this.backend.signOut(); throw vencida(); }
    this.#dek = await C.importDek(p.dek); await this.#adopt(rec, p.email); await this.#material(p.dek, p.auth); return {};
  }
  /** Guarda (só na memória, até o app pedir) o pacote para reabrir esta sessão ao recarregar a página. Mesmo formato do pacote da digital. */
  async #material(raw64, auth) { this.#mat = { v: 1, email: this.email, uid: this.#id(), auth: this.backend.remote ? auth || '' : '', dek: raw64, tag: await C.envTag(this.#env) }; }
  /** Entrega o pacote uma vez e o esquece. O app cifra na hora com a chave da sessão (js/retomada.js). */
  pacoteSessao() { const m = this.#mat; this.#mat = null; return m; }
  /** Pacote para entrar com a digital neste aparelho. Pede a senha de novo, porque é ela que libera a chave do cofre. */
  async devicePack(password) {
    await this.#queue;
    const k = await C.deriveFromPassword(this.email, password); let raw;
    try { raw = await C.rawWithPassword(this.#env, this.#id(), k.kek); } catch { throw new Error('A senha não confere.'); }
    try { return { v: 1, email: this.email, uid: this.#id(), auth: this.backend.remote ? k.auth : '', dek: C.b64(raw), tag: await C.envTag(this.#env) }; }
    finally { raw.fill(0); }
  }
  async #create(email, kek, auth) {
    const recoveryKey = C.newRecoveryKey();
    const { env, dek, raw64 } = await C.createEnvelope(this.#id(), kek, recoveryKey);
    this.#dek = dek; this.#env = env; this.email = C.normEmail(email); this.#personal = emptyState();
    this.#personal.consent = { version: '2026-12', date: new Date().toISOString() };
    this.#rev = await this.backend.create({ ...env, data: await C.sealState(dek, this.#id(), this.#personal) });
    await this.#material(raw64, auth); return { recoveryKey };
  }
  async #adopt(rec, email) {
    const { data, ...env } = rec.payload; this.#env = env; this.#rev = rec.rev; this.email = C.normEmail(email);
    this.#personal = normalizeState(await C.openState(this.#dek, this.#id(), data));
  }
  async #write(env = this.#env) { this.#rev = await this.backend.save({ ...env, data: await C.sealState(this.#dek, this.#id(), this.#personal) }, this.#rev); this.#env = env; }
  async #writeGroup(id) {
    const g = this.#groups.get(id); if (!g) return;
    try { g.rev = await this.backend.saveGroup(id, { v: 1, data: await C.sealGroup(g.key, id, g.state) }, g.rev); }
    catch (e) { if (e instanceof Conflict) e.target = id; throw e; }
  }
  async #loadGroup(id) {
    const entry = this.#personal.groups.find(g => g.id === id); if (!entry) throw new Error('Grupo não encontrado.');
    const rec = await this.backend.loadGroup(id); if (!rec) throw new Error('Você não tem mais acesso a este grupo.');
    const key = await C.importGroupKey(entry.key), state = normalizeState(await C.openGroup(key, id, rec.payload.data)); state.groups = [];
    this.#groups.set(id, { key, rev: rec.rev, state });
  }

  /** Há alteração que ainda não chegou ao cofre (gravando agora ou com falha na última tentativa). */
  get unsaved() { return this.pending > 0 || this.dirty; }
  /** Grava em fila, para nunca haver duas gravações simultâneas. Guarda qual cofre mudou, mesmo se a pessoa trocar de espaço. */
  save() {
    this.#todo.add(this.active); this.pending++; this.onStatus('salvando');
    this.#queue = this.#queue.then(async () => {
      try {
        if (this.pending === 1) {
          for (const t of [...this.#todo]) { if (t) await this.#writeGroup(t); else await this.#write(); this.#todo.delete(t); }
          this.dirty = false; this.onStatus('salvo');
        }
      } catch (e) {
        // Um erro aqui não pode quebrar a fila: as próximas gravações precisam continuar rodando.
        if (e instanceof Conflict) {
          const t = e.target || '';
          try { if (t) await this.#loadGroup(t); else await this.#adopt(await this.backend.load(), this.email); this.#todo.delete(t); this.dirty = this.#todo.size > 0; this.onConflict(); this.onStatus(this.dirty ? 'erro' : 'salvo', 'Outra alteração ainda não foi gravada.'); }
          catch (x) { this.dirty = true; this.onStatus('erro', x.message); }
        } else { this.dirty = true; this.onStatus('erro', e.message); }
      } finally { this.pending--; }
    });
    return this.#queue;
  }

  /* ---------- Finanças compartilhadas ---------- */
  #precisaNuvem() { if (!this.backend.shared) throw new Error('Para compartilhar as finanças, a nuvem precisa estar ligada.'); }
  /** Abre o espaço pessoal ('') ou um grupo. */
  async switchTo(id) {
    if (id && !this.#groups.has(id)) await this.#loadGroup(id);
    this.active = id;
  }
  async createGroup(name) {
    this.#precisaNuvem(); await this.#queue;
    const id = crypto.randomUUID(), { raw, key } = await C.newGroupKey(), state = emptyState();
    await this.backend.createGroup(id, { v: 1, data: await C.sealGroup(key, id, state) });
    this.#personal.groups.push({ id, name: String(name).trim().slice(0, 60) || 'Grupo', key: raw });
    this.#groups.set(id, { key, rev: 1, state });
    await this.#salvaPessoal('O grupo foi criado, mas não consegui gravar a chave no seu cofre. Não saia do app e tente de novo.');
    return id;
  }
  /** Grava o cofre pessoal mesmo com um grupo aberto (a trava vale para a conta, não para o grupo). */
  async savePersonal(msg = 'Não consegui gravar. Verifique a internet e tente de novo.') { await this.#salvaPessoal(msg); }
  async #salvaPessoal(msg) { const a = this.active; this.active = ''; try { await this.save(); } finally { this.active = a; } if (this.dirty) throw new Error(msg); }
  /** Gera um convite de uso único. O código vai para a outra pessoa por um canal privado; o servidor só guarda o resumo. */
  async invite(id) {
    this.#precisaNuvem();
    const g = this.#personal.groups.find(x => x.id === id); if (!g) throw new Error('Grupo não encontrado.');
    const code = C.newInviteCode();
    await this.backend.createInvite(id, await C.inviteHash(code), await C.sealInvite(code, { id: g.id, name: g.name, key: g.key }));
    return code;
  }
  async acceptInvite(code) {
    this.#precisaNuvem(); await this.#queue;
    const r = await this.backend.acceptInvite(await C.inviteHash(code)), g = await C.openInvite(code, r.sealed);
    if (g.id !== r.group_id) throw new Error('Convite inválido.');
    if (!this.#personal.groups.some(x => x.id === g.id)) this.#personal.groups.push({ id: g.id, name: String(g.name || 'Grupo').slice(0, 60), key: g.key });
    await this.#salvaPessoal('Você entrou no grupo, mas não consegui gravar a chave no seu cofre. Não saia do app e tente de novo.');
    return g.id;
  }
  async leaveGroup(id) {
    this.#precisaNuvem(); await this.#queue;
    await this.backend.leaveGroup(id);
    this.#personal.groups = this.#personal.groups.filter(g => g.id !== id); this.#groups.delete(id); this.#todo.delete(id);
    if (this.active === id) this.active = '';
    await this.#salvaPessoal('Você saiu do grupo, mas não consegui atualizar o seu cofre. Tente de novo.');
  }
  async renameGroup(id, name) { const g = this.#personal.groups.find(x => x.id === id); if (!g) return; g.name = String(name).trim().slice(0, 60) || g.name; await this.#salvaPessoal('Não consegui gravar o novo nome.'); }
  members(id) { this.#precisaNuvem(); return this.backend.groupPeople(id); }
  removeMember(id, userId) { this.#precisaNuvem(); return this.backend.removeMember(id, userId); }

  /* ---------- Senha e recuperação (sempre do cofre pessoal) ---------- */
  async changePassword(current, next) {
    await this.#queue;
    const old = await C.deriveFromPassword(this.email, current), nw = await C.deriveFromPassword(this.email, next);
    let r; try { r = await C.rewrap(this.#env, this.#id(), { kek: old.kek }, nw.kek); } catch { throw new Error('A senha atual não confere.'); }
    await this.#commitPassword(r, nw.auth); Digital.apagaPacote(); this.#mat = null; this.onChaveMudou();
  }
  async #commitPassword({ env, dek }, auth) {
    this.#dek = dek; await this.#write(env);              // aceita a senha antiga e a nova até o servidor confirmar
    await this.backend.changeAuth(auth);
    const { pwdPrev, ...clean } = env; await this.#write(clean);
  }
  async newRecovery(password) {
    await this.#queue;
    const k = await C.deriveFromPassword(this.email, password), key = C.newRecoveryKey();
    let r; try { r = await C.rewrap(this.#env, this.#id(), { kek: k.kek }, null, key); } catch { throw new Error('A senha não confere.'); }
    await this.#write(r.env); Digital.apagaPacote(); this.#mat = null; this.onChaveMudou(); return key;
  }
  /** Exige uma sessão já aberta pelo link do e-mail (nuvem) ou um cofre local. */
  async recover(email, recoveryKey, next) {
    if (!this.backend.remote) { try { await this.backend.signIn(email); } catch { throw new Error('Não há cofre para este e-mail neste navegador.'); } }
    const rec = await this.backend.load(); if (!rec) throw new Error('Esta conta ainda não tem dados. Entre com a nova senha.');
    const nw = await C.deriveFromPassword(email, next), r = await C.rewrap(rec.payload, this.#id(), { recovery: recoveryKey }, nw.kek);
    this.#dek = r.dek; await this.#adopt(rec, email);
    const { data, ...env } = r.env; await this.#commitPassword({ env, dek: r.dek }, nw.auth); Digital.apagaPacote(); this.onChaveMudou();
    await this.#material(r.raw64, nw.auth); // entrou de novo, já com a senha nova
  }
  /** Cópia do cofre pessoal como ele está agora, cifrada como no servidor. Não precisa da senha. */
  async vaultCopy() {
    await this.#queue; if (!this.#dek || !this.#personal) throw new Error('O app está trancado.');
    return { app: 'prumo', v: 3, kind: 'cofre', exportedAt: new Date().toISOString(), email: this.email, id: this.#id(), cofre: { ...this.#env, data: await C.sealState(this.#dek, this.#id(), this.#personal) } };
  }
  /** Estado pessoal (para guardar marcações que valem para a conta, como a cópia no Drive). */
  get personal() { return this.#personal; }
  async checkPassword(password) { const k = await C.deriveFromPassword(this.email, password); try { await C.unlockWithPassword(this.#env, this.#id(), k.kek); } catch { throw new Error('A senha não confere.'); } }
  async lock() { await this.#queue; this.#mat = null; this.#dek = null; this.#env = null; this.#personal = null; this.#groups.clear(); this.#todo.clear(); this.active = ''; await this.backend.signOut(); }
}
