// Trava com digital: tranca a tela do app (digital, rosto ou PIN) e, onde o aparelho permite, entra no app com a digital.
// A chave do cofre nunca é guardada protegida só pelo PIN: um PIN de 6 números se quebra em minutos fora do aparelho.
import { h, toast, campo, janela, confirmar, vibra, resumoTela, verDetalhes } from './ui.js';
import * as C from './trava-calc.js';
import { Digital } from './session.js';
import { sealDevice, openDevice } from './crypto.js';

const cab = (t, ...a) => h('div', { class: 'cab' }, h('h1', null, t), a.some(Boolean) && h('div', { class: 'acoes' }, a.filter(Boolean)));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const random = n => crypto.getRandomValues(new Uint8Array(n));
const sha256 = async t => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));
const TEMPOS = { 0: 'Assim que o app sair da tela', 1: 'Depois de 1 minuto fora da tela', 5: 'Depois de 5 minutos fora da tela' };

/** Configuração da conta (sempre do cofre pessoal, mesmo com um grupo aberto). */
export const cfg = app => { const p = app.session.personal; return (p.trava ||= C.normaliza({}).trava); };
const grava = app => app.session.savePersonal('A trava mudou, mas não consegui gravar. Verifique a internet e tente de novo.');

/* ---------- WebAuthn ---------- */
export const temWebAuthn = () => typeof window !== 'undefined' && !!window.PublicKeyCredential && !!navigator.credentials?.get && window.isSecureContext;
async function temBiometria() { try { return temWebAuthn() && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return false; } }
function erroWebAuthn(e) {
  const n = e?.name;
  if (n === 'NotAllowedError' || n === 'AbortError') return new Error('A digital não foi confirmada: o pedido foi cancelado ou o tempo acabou. Tente de novo.');
  if (n === 'InvalidStateError') return new Error('Este aparelho já tem uma digital cadastrada para a Gaveta. Use Testar a digital.');
  if (n === 'NotSupportedError') return new Error('Este aparelho ou navegador não oferece digital nem rosto para sites. Use o PIN.');
  if (n === 'SecurityError') return new Error('Este endereço não permite usar a digital. Abra a Gaveta pelo endereço oficial.');
  return e instanceof Error ? e : new Error('A digital não funcionou neste aparelho.');
}
/**
 * Cadastra a digital deste aparelho (autenticador do próprio aparelho, com verificação obrigatória).
 * Pede uma chave de acesso (residentKey 'required'): no Android, só as chaves de acesso vão para o Gerenciador de Senhas do Google,
 * que tem a extensão PRF; uma credencial "não descobrível" fica presa ao aparelho no sistema antigo do Google Play, sem PRF.
 * O id do usuário é fixo por conta (resumo do id, sem dado pessoal): cadastrar de novo substitui a chave anterior em vez de juntar outra.
 * PRF: `enabled` true no cadastro confirma; indefinido ou false ainda não decide (alguns aparelhos só respondem no primeiro pedido).
 */
async function cadastrar(app) {
  const volta = app.pausaTrava?.(); let c;
  const conta = (await sha256('gaveta/trava|' + (app.session.backend?.uid || app.session.email || ''))).slice(0, 16);
  const pede = rk => navigator.credentials.create({ publicKey: {
    rp: { id: location.hostname, name: 'Gaveta' }, user: { id: conta, name: app.session.email || 'Gaveta', displayName: 'Trava da Gaveta' },
    challenge: random(32), pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: rk, requireResidentKey: rk === 'required' },
    hints: ['client-device'], attestation: 'none', timeout: 60000, extensions: { prf: {}, credProps: true },
  } });
  try {
    // Aparelho sem chave de acesso (raro): tenta de novo deixando a escolha com ele.
    try { c = await pede('required'); } catch (e) { if (e?.name !== 'NotSupportedError' && e?.name !== 'ConstraintError') throw e; c = await pede('preferred'); }
  } catch (e) { throw erroWebAuthn(e); } finally { volta?.(); }
  if (!c) throw new Error('A digital não foi cadastrada.');
  const id = C.b64url(c.rawId), prf = C.prfNoCadastro(c.getClientExtensionResults?.());
  Digital.apagaPacote(); Digital.gravaCred(id, prf, 2);
  return { id, prf };
}
/** Pede a digital e confere a resposta. Com `salPrf`, pede também a saída PRF (para abrir o pacote do aparelho). */
async function pedeDigital(app, ids, salPrf) {
  const desafio = random(32), pk = { challenge: desafio, rpId: location.hostname, allowCredentials: ids.map(id => ({ type: 'public-key', id: C.unb64url(id), transports: ['internal', 'hybrid'] })), userVerification: 'required', timeout: 60000 };
  // Sem saber ainda se o aparelho tem PRF, o primeiro pedido confere, com um sal qualquer (o resultado é descartado).
  const c0 = Digital.cred(), sonda = !salPrf && c0?.prf === null && ids.includes(c0.id);
  if (salPrf || sonda) pk.extensions = { prf: { eval: { first: salPrf || random(32) } } };
  const volta = app?.pausaTrava?.(); let c;
  try { c = await navigator.credentials.get({ publicKey: pk }); } catch (e) { throw erroWebAuthn(e); } finally { volta?.(); }
  if (!c || !ids.includes(C.b64url(c.rawId))) throw new Error('Essa não é a digital cadastrada neste aparelho.');
  const msg = C.confereAssercao(c.response.authenticatorData, c.response.clientDataJSON, { desafio: C.b64url(desafio), origem: location.origin, rpIdHash: await sha256(location.hostname) });
  if (msg) throw new Error(msg);
  const prf = c.getClientExtensionResults?.().prf?.results?.first || null;
  if ((sonda || (salPrf && c0?.id === C.b64url(c.rawId) && c0.prf !== !!prf)) && c0) Digital.gravaCred(c0.id, !!prf, c0.v);
  return { prf: sonda ? null : prf };
}
/** Sem PRF: em linguagem simples, o que o aparelho não permite e o que continua funcionando. */
export const SEM_PRF = 'Este aparelho não permite entrar com a digital depois de fechar o app. A trava da tela com a digital ou o PIN funciona normalmente. E, como você continua conectado por 45 minutos, não precisa digitar a senha ao recarregar a página.';

/* ---------- Entrar com a digital (tela de entrada) ---------- */
/** Há um pacote de entrada com a digital neste aparelho? */
export const entradaDisponivel = () => temWebAuthn() && !!Digital.pacote();
/** Pede a digital e devolve o pacote aberto (para Session.signInDevice). */
export async function abrirComDigital() {
  const d = Digital.pacote(); if (!d) throw new Error('A digital não está ligada neste aparelho.');
  const { prf } = await pedeDigital(null, [d.credId], C.unb64(d.sal));
  if (!prf) throw new Error('A digital foi confirmada, mas este aparelho não devolveu a chave para abrir o cofre. Entre com a senha.');
  try { return await openDevice(prf, d.credId, { iv: d.iv, ct: d.ct }); } catch (e) { e.vencida = true; throw e; }
}
/** Depois de entrar pela digital: se a trava foi desligada em outro aparelho, apaga o que ficou neste. */
export function depoisDeEntrarComDigital(app) {
  if (!cfg(app).ativa) { Digital.apagaTudo(); toast('A trava foi desligada em outro aparelho, então apaguei a digital deste também.'); }
}

/* ---------- Tela trancada ---------- */
let erros = 0;
/** Uma sessão nova começa com as tentativas zeradas. Ao recarregar a página, continua de onde parou (os erros vêm do pacote cifrado da sessão). */
export const novaSessao = (n = 0) => { erros = Math.min(C.MAX_TENTATIVAS - 1, Math.max(0, n | 0)); };
/** Tela que cobre o app trancado. `voltar()` destranca; `sair(msg)` encerra a sessão e pede a senha completa; `erros(n)` avisa a contagem. */
export function telaTrancada(app, { voltar, sair, erros: avisa = () => {} }) {
  const t = cfg(app), cred = Digital.cred(), comDigital = t.usaDigital && cred && temWebAuthn();
  const msg = h('div', { role: 'alert', class: 'trava-msg' }), falha = (texto, detalhe) => msg.replaceChildren(h('p', { class: 'nota erro' }, texto, detalhe ? ' ' + detalhe : ''));
  const pin = h('input', { id: 'trava-pin', name: 'pin', type: 'password', inputmode: 'numeric', pattern: '[0-9]{6}', maxlength: 6, autocomplete: 'off', required: true, 'aria-label': 'PIN de 6 números', oninput: e => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6); if (e.target.value.length === 6) form.requestSubmit(); } });
  const ok = h('button', { class: 'bt pri' }, 'Destrancar');
  const form = h('form', { class: 'pilha', onsubmit: async e => {
    e.preventDefault(); if (ok.disabled) return; ok.disabled = true; ok.textContent = 'Conferindo…'; msg.replaceChildren();
    try {
      if (await C.confereHash(pin.value, t.pinHash, t.pinSal)) { erros = 0; avisa(0); voltar(); return; }
      const r = C.erro(erros); erros = r.erros; avisa(erros); vibra(60); pin.value = '';
      if (r.fim) { erros = 0; return sair('Você errou o PIN 5 vezes. Por segurança, saí da conta: entre com a senha.'); }
      falha('PIN incorreto.', C.restamTexto(r.restam)); pin.focus();
    } finally { ok.disabled = false; ok.textContent = 'Destrancar'; }
  } }, campo('PIN de 6 números', pin), ok);
  const digital = comDigital && h('button', { type: 'button', class: 'bt pri trava-digital', onclick: async e => {
    const b = e.currentTarget; b.disabled = true; msg.replaceChildren();
    try { await pedeDigital(app, [cred.id]); erros = 0; avisa(0); voltar(); } catch (x) { falha(x.message); } finally { b.disabled = false; }
  } }, 'Usar a digital ou o rosto');
  const el = h('section', { class: 'trancada', 'aria-labelledby': 'trava-titulo' },
    h('div', { class: 'trancada-caixa pilha' },
      h('div', { class: 'logo' }, h('img', { src: 'icon.svg', alt: '' }), 'Gaveta'),
      h('h1', { id: 'trava-titulo' }, 'A Gaveta está trancada'),
      h('p', { class: 'mudo' }, comDigital ? 'Para ver seus dados de novo, confirme que é você com a digital, o rosto ou o PIN.' : 'Para ver seus dados de novo, digite o seu PIN.'),
      digital, digital && h('p', { class: 'mudo peq ou' }, 'ou'), form, msg,
      h('button', { type: 'button', class: 'bt txt', onclick: () => sair('Você saiu da conta. Entre com a senha.') }, 'Sair e entrar com a senha')));
  if (!comDigital) setTimeout(() => pin.focus({ preventScroll: true }), 50);
  return el;
}

/* ---------- Tela de configuração ---------- */
function janelaPin(app, titulo) {
  const a = h('input', { name: 'pin', type: 'password', inputmode: 'numeric', pattern: '[0-9]{6}', maxlength: 6, autocomplete: 'off', required: true });
  const b = h('input', { name: 'repete', type: 'password', inputmode: 'numeric', pattern: '[0-9]{6}', maxlength: 6, autocomplete: 'off', required: true });
  return janela(titulo, h('div', { class: 'pilha' }, h('p', null, 'O PIN destranca a tela enquanto o app está aberto. Ele não abre seus dados depois que o app fecha; para isso continua valendo a senha.'),
    campo('Novo PIN (6 números)', a, 'Evite datas, números iguais e sequências como 123456.'), campo('Repita o PIN', b)), { ok: 'Salvar PIN', onOk: async f => {
    const p = C.validaPin(String(f.get('pin')), String(f.get('repete'))), { pinHash, pinSal } = await C.hashPin(p), t = cfg(app);
    t.pinHash = pinHash; t.pinSal = pinSal; t.ativa = true; await grava(app);
  } });
}
const situacao = (nome, ligado, texto) => h('li', { class: 'linha item-lista trava-sit' }, h('span', null, nome), h('span', { class: 'empurra chip ' + (ligado ? 'paga' : '') }, texto));

function tela(app, titulo) {
  const t = cfg(app), cred = Digital.cred(), pac = Digital.pacote(), wa = temWebAuthn(), re = () => app.tela();
  const acao = fn => async e => { const b = e.currentTarget; b.disabled = true; try { await fn(); } catch (x) { toast(x.message, true); } finally { b.disabled = false; } };
  const bio = h('p', { class: 'mudo peq', id: 'trava-bio' }, wa ? 'Verificando se este aparelho tem digital ou rosto…' : 'Este navegador não oferece digital nem rosto para sites. Você pode usar o PIN.');
  if (wa) temBiometria().then(ok => { bio.textContent = ok ? 'Este aparelho tem digital, rosto ou bloqueio de tela que sites podem usar.' : 'Não encontrei digital nem rosto configurados neste aparelho. Configure no aparelho ou use só o PIN.'; });

  const ligar = acao(async () => { if (!t.pinHash) return janelaPin(app, 'Crie um PIN para ligar a trava').then(ok => ok && (toast('Trava ligada.'), re())); t.ativa = true; await grava(app); toast('Trava ligada.'); re(); });
  const desligarTudo = acao(async () => {
    if (!await confirmar('Desligar a trava', 'A tela deixa de trancar sozinha, o PIN é apagado e a digital deixa de valer neste aparelho. Seus dados não mudam.', 'Desligar')) return;
    Object.assign(t, C.PADRAO(), { minutos: t.minutos }); Digital.apagaTudo(); await grava(app); toast('Trava desligada.'); re();
  });
  const tempo = h('fieldset', null, h('legend', null, 'Quando trancar'), h('div', { class: 'opcoes' }, C.MINUTOS.map(m => h('label', null, h('input', { type: 'radio', name: 'trava-min', value: m, checked: t.minutos === m, onchange: acao(async () => { t.minutos = m; await grava(app); toast('Tempo da trava salvo.'); }) }), TEMPOS[m]))));

  const blocoTela = folha('Trancar a tela',
    h('p', null, 'Com a trava ligada, a tela do app é coberta quando você sai dele por um tempo ou toca em Trancar a tela. O conteúdo é retirado da página, não só escondido. Para voltar, use a digital, o rosto ou um PIN de 6 números.'),
    h('ul', { class: 'pilha j trava-lista' },
      h('li', null, h('strong', null, 'O que faz: '), 'impede que outra pessoa veja suas finanças se pegar o celular com o app aberto.'),
      h('li', null, h('strong', null, 'O que não faz: '), 'não troca a senha. Você continua conectado por 45 minutos, mesmo recarregando a página; depois disso, ou quando o app fecha, ele pede a senha completa. Ao recarregar com a trava ligada, a tela abre trancada.'),
      h('li', null, h('strong', null, 'PIN errado: '), `depois de ${C.MAX_TENTATIVAS} erros seguidos, o app sai da conta e pede a senha.`)),
    tempo,
    h('p', { class: 'mudo peq' }, 'Ao escolher um arquivo ou usar a câmera, o app espera pelo menos 1 minuto antes de trancar, para não perder o que você estava fazendo.'),
    h('div', { class: 'linha' },
      t.ativa ? h('button', { class: 'bt', id: 'trava-trancar', onclick: () => app.trancar() }, 'Trancar a tela agora') : h('button', { class: 'bt pri', id: 'trava-ligar', onclick: ligar }, 'Ligar a trava'),
      h('button', { class: 'bt', id: 'trava-pin-bt', onclick: () => janelaPin(app, t.pinHash ? 'Trocar o PIN' : 'Criar o PIN').then(ok => ok && (toast('PIN salvo.'), re())) }, t.pinHash ? 'Trocar o PIN' : 'Criar o PIN')));

  const cadastra = acao(async () => {
    const r = await cadastrar(app); t.credId = r.id; t.usaDigital = true; await grava(app);
    toast(r.prf ? 'Digital cadastrada. Este aparelho também pode entrar no app com a digital.' : 'Digital cadastrada neste aparelho. Toque em Testar a digital para conferir se ela também serve para entrar no app.'); re();
  });
  const testar = acao(async () => { await pedeDigital(app, [cred.id]); const p = Digital.cred()?.prf; toast(p === true ? 'A digital funcionou. Ela também serve para entrar no app.' : p === false ? 'A digital funcionou para destrancar a tela. ' + SEM_PRF : 'A digital funcionou.'); re(); });
  const usa = h('input', { type: 'checkbox', id: 'trava-usa', checked: t.usaDigital, disabled: !t.credId, onchange: acao(async () => { t.usaDigital = usa.checked && !!t.credId; await grava(app); re(); }) });
  const blocoDigital = folha('Digital ou rosto',
    h('p', null, 'A digital ou o rosto são conferidos pelo próprio aparelho, pelo sistema do celular. A Gaveta não recebe nem guarda a sua digital: recebe só a confirmação de que deu certo.'),
    bio,
    cred ? h('p', { class: 'nota' }, 'A digital já está cadastrada neste aparelho.') : t.credId ? h('p', { class: 'nota' }, 'A digital foi cadastrada em outro aparelho. Neste, use o PIN ou cadastre a digital daqui também.') : null,
    wa && h('div', { class: 'linha' }, h('button', { class: cred ? 'bt' : 'bt pri', id: 'trava-cadastrar', onclick: cadastra }, cred ? 'Cadastrar de novo' : 'Cadastrar a digital neste aparelho'), cred && h('button', { class: 'bt', id: 'trava-testar', onclick: testar }, 'Testar a digital')),
    h('label', { class: 'marca-linha' }, usa, h('span', null, 'Destrancar a tela com a digital ou o rosto (o PIN continua valendo)')));

  const ligaEntrada = acao(async () => {
    const senha = h('input', { name: 'senha', type: 'password', autocomplete: 'current-password', required: true, maxlength: 200 });
    await janela('Entrar com a digital neste aparelho', h('div', { class: 'pilha' }, h('p', null, 'Digite a senha da conta uma vez. Ela libera a chave do cofre, que fica guardada neste aparelho cifrada por uma chave que só a sua digital consegue gerar.'), campo('Senha da conta', senha)), { ok: 'Continuar', onOk: async f => {
      const pack = await app.session.devicePack(String(f.get('senha'))), sal = random(32), c = Digital.cred();
      const { prf } = await pedeDigital(app, [c.id], sal);
      if (!prf) { setTimeout(re, 0); throw new Error(SEM_PRF); }
      const box = await sealDevice(prf, c.id, pack); await openDevice(prf, c.id, box); // confere antes de gravar
      Digital.gravaPacote({ credId: c.id, sal: C.b64(sal), ...box }); toast('Pronto: na próxima vez, toque em Entrar com a digital.'); re();
    } });
  });
  const desligaEntrada = acao(async () => { Digital.apagaPacote(); toast('Entrar com a digital foi desligado neste aparelho.'); re(); });
  const blocoEntrada = folha('Entrar com a digital depois de fechar o app',
    h('p', null, 'Opcional. Em vez de digitar a senha toda vez que abrir o app, você entra com a digital ou o rosto. A chave do cofre fica guardada neste aparelho, cifrada com uma chave que só a digital deste aparelho gera (extensão PRF do WebAuthn).'),
    h('ul', { class: 'pilha j trava-lista' },
      h('li', null, h('strong', null, 'O que não faz: '), 'não funciona em outro aparelho e não substitui a senha: "Usar a senha" continua sempre disponível na entrada.'),
      h('li', null, 'Trocar a senha ou gerar outra chave de recuperação desliga esta opção, e você liga de novo aqui.'),
      h('li', null, 'Por segurança, ela não existe com o PIN: um PIN de 6 números pode ser descoberto por tentativa fora do aparelho.')),
    !t.ativa ? h('p', { class: 'mudo peq' }, 'Ligue a trava primeiro.')
      : !cred ? h('p', { class: 'mudo peq' }, 'Cadastre a digital neste aparelho primeiro.')
      : cred.prf === false ? h('div', { class: 'pilha' }, h('p', { class: 'nota aviso', id: 'trava-sem-prf' }, SEM_PRF),
        cred.v !== 2 && h('p', { class: 'mudo peq' }, 'Se você cadastrou a digital antes de 30/12/2026, toque em Cadastrar de novo: o cadastro novo usa uma chave de acesso, que mais celulares Android aceitam para entrar com a digital.'))
      : pac ? h('div', { class: 'linha' }, h('span', { class: 'chip paga' }, 'Ligado neste aparelho'), h('button', { class: 'bt', id: 'trava-entrada-off', onclick: desligaEntrada }, 'Desligar'))
      : h('div', { class: 'pilha' }, cred.prf === null && h('p', { class: 'mudo peq' }, 'Ainda não sei se este aparelho permite. Ao ligar, ele pede a digital uma vez e confere.'),
        h('button', { class: 'bt pri', id: 'trava-entrada-on', onclick: ligaEntrada }, 'Ligar Entrar com a digital')));

  const onde = folha('Onde funciona',
    h('ul', { class: 'pilha j trava-lista' },
      h('li', null, h('strong', null, 'Android: '), 'no Chrome e no app instalado, com digital, rosto ou bloqueio de tela configurado no celular. Entrar com a digital depois de fechar o app usa uma chave de acesso guardada no Gerenciador de Senhas do Google; em alguns celulares, ou com outro gerenciador escolhido no Android, isso não está disponível.'),
      h('li', null, h('strong', null, 'iPhone: '), 'no Safari e no app adicionado à tela de início. Entrar com a digital depois de fechar o app exige iOS 18 ou mais novo e pode não funcionar em todos os aparelhos.'),
      h('li', null, h('strong', null, 'Sem digital nem rosto: '), 'só o PIN.'),
      h('li', null, 'A digital cadastrada pode aparecer na lista de chaves de acesso do aparelho (Google ou iCloud). Se desligar a trava, pode apagá-la lá também.')));

  const topo = resumoTela({ rotulo: 'Trava da tela', valor: t.ativa ? 'Ligada' : 'Desligada', tom: t.ativa ? 'pos' : null,
    frase: `Digital neste aparelho: ${cred ? (t.usaDigital ? 'cadastrada' : 'cadastrada, sem uso') : 'não cadastrada'}. Entrar com a digital: ${pac ? 'ligado' : cred?.prf === false ? 'não disponível neste aparelho' : 'desligado'}. Uma camada a mais para quando o celular fica na mão de outra pessoa.` });
  return [cab(titulo), topo,
    h('div', { class: 'duas trava-duas' }, blocoTela, blocoDigital),
    verDetalhes('trava', 'Ver como funciona, onde funciona e como desligar',
    h('p', { class: 'mudo' }, 'A senha da conta continua sendo a chave dos seus dados. A trava só protege a tela enquanto o app está aberto e, se você quiser, deixa entrar com a digital neste aparelho.'),
    folha('Situação', h('ul', { class: 'pilha j' },
      situacao('Trava da tela', t.ativa, t.ativa ? 'Ligada' : 'Desligada'),
      situacao('Digital neste aparelho', !!cred && t.usaDigital, cred ? (t.usaDigital ? 'Cadastrada' : 'Cadastrada, sem uso') : 'Não cadastrada'),
      situacao('Entrar com a digital', !!pac, pac ? 'Ligado' : cred?.prf === false ? 'Não disponível neste aparelho' : 'Desligado'))),
    blocoEntrada, onde,
    (t.ativa || cred || pac) && folha('Desligar a trava', h('p', null, 'Apaga o PIN, a digital deste aparelho e o atalho de entrar com a digital. Seus dados não mudam.'), h('button', { class: 'bt perigo', id: 'trava-desligar', onclick: desligarTudo }, 'Desligar a trava')))];
}

export const deveTrancar = C.deveTrancar;
export const TELAS = { trava: ['Trava com digital', tela] };
export const FERR = [['trava', 'Trava com digital', 'Tranque a tela do app com a digital, o rosto ou um PIN.']];
export function avisos(app) { return []; }
export function blocoVisao(app) { return null; }
