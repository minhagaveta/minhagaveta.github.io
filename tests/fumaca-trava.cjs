// Teste da trava com digital: PIN, digital (WebAuthn simulado pelo Chrome DevTools Protocol, com PRF), trancar ao sair da tela,
// 5 erros de PIN, entrar com a digital depois de fechar, compartilhar antes do login, troca de senha e desligar.
// Uso: CHROME=/tmp/chromium node tests/fumaca-trava.cjs /tmp/fotos-trava   (CELULAR=1 para tela de celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = process.argv[2] || '/tmp/fotos-trava', PW = 'uma frase bem longa 1', PW2 = 'outra frase bem longa 2', PIN = '482915', cel = process.env.CELULAR ? '-cel' : '';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
const ok = (c, m) => { if (!c) throw new Error('Falhou: ' + m); console.log('ok:', m); };
(async () => {
  fs.mkdirSync(shots, { recursive: true });
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, br = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), errs = [];
  const c = await br.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on('pageerror', e => errs.push('pageerror: ' + e.message)); p.on('console', m => m.type() === 'error' && errs.push('console: ' + m.text()));
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' })); // moedas (Visão geral e Cotações) sem rede
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); localStorage.setItem('gaveta-visao-mais', '1'); localStorage.setItem('gaveta-detalhes-abertos', '1'); localStorage.setItem('gaveta-sem-redirecionar', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); } catch {} });

  // Autenticador do aparelho simulado: digital confirmada sempre, com a extensão PRF.
  const cdp = await c.newCDPSession(p); await cdp.send('WebAuthn.enable');
  let prfVirtual = true, auth;
  try { auth = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', ctap2Version: 'ctap2_1', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, hasPrf: true, automaticPresenceSimulation: true } }); }
  catch { prfVirtual = false; auth = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } }); }
  console.log('PRF no autenticador virtual:', prfVirtual);

  const st = () => p.evaluate(async () => { const s = (await import('/js/app.js')).app.session; return s?.personal?.trava || null; });
  const ls = () => p.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
  const vis = v => p.evaluate(v => { Object.defineProperty(document, 'visibilityState', { value: v, configurable: true }); Object.defineProperty(document, 'hidden', { value: v === 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, v);
  const trancada = () => p.locator('.trancada').isVisible();
  const semDados = async () => p.evaluate(() => !document.querySelector('main') && !document.querySelector('dialog') && !document.body.innerText.includes('Visão geral') && !document.body.innerText.includes('R$'));
  const digitaPin = async pin => { await p.locator('#trava-pin').fill(pin); await p.waitForTimeout(450); };
  const fecha = async () => { for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close()); };
  const entrar = async (pw = PW) => { await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Senha', { exact: true }).fill(pw); await p.getByRole('button', { name: 'Entrar', exact: true }).click(); await p.waitForTimeout(800); };

  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const c of await p.locator('form input[type=checkbox]').all()) await c.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor();
  await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500); await fecha();

  // 1. Tela pela Ferramentas.
  await p.evaluate(() => { location.hash = 'ferramentas'; }); await p.waitForTimeout(300);
  await p.locator('article', { has: p.locator('h3, h2, b, strong', { hasText: /^Trava com digital$/ }) }).first().getByRole('button', { name: 'Abrir' }).click(); await p.waitForTimeout(400);
  ok(await p.locator('main h1').innerText() === 'Trava com digital', 'abre pela tela Ferramentas');
  ok(await p.getByText('O que não faz:').first().isVisible() && await p.getByText('iOS 18').isVisible(), 'explica o que faz, o que não faz e onde funciona');
  await p.waitForTimeout(300); await p.screenshot({ path: path.join(shots, `1-tela${cel}.png`), fullPage: true });

  // 2. Ligar exige PIN; PIN fraco recusado.
  await p.locator('#trava-ligar').click(); const dlg = p.locator('dialog[open]');
  await dlg.locator('input[name=pin]').fill('123456'); await dlg.locator('input[name=repete]').fill('123456'); await dlg.getByRole('button', { name: 'Salvar PIN' }).click();
  ok(await dlg.getByText('fácil de adivinhar').isVisible(), 'PIN fraco recusado');
  await dlg.locator('input[name=pin]').fill(PIN); await dlg.locator('input[name=repete]').fill(PIN); await dlg.getByRole('button', { name: 'Salvar PIN' }).click(); await p.waitForTimeout(1500);
  let t = await st(); ok(t.ativa && t.pinHash.length === 44 && t.pinSal.length === 24, 'trava ligada com hash e sal do PIN');
  const guardado = await ls(); ok(!guardado.includes(t.pinHash) && !guardado.includes(PIN) && !guardado.includes('pinHash'), 'PIN e hash não ficam no armazenamento do navegador');

  // 3. Tempo: assim que sair da tela.
  await p.getByLabel('Assim que o app sair da tela').check(); await p.waitForTimeout(500); ok((await st()).minutos === 0, 'tempo imediato gravado');

  // 4. Cadastra e testa a digital.
  await p.locator('#trava-cadastrar').click(); await p.waitForTimeout(800);
  const cred = await p.evaluate(() => JSON.parse(localStorage.getItem('prumo.trava.cred') || 'null'));
  t = await st(); ok(cred && cred.id === t.credId && t.usaDigital, 'digital cadastrada (id no cofre e no aparelho)'); ok(cred.prf === prfVirtual, 'PRF detectada no cadastro: ' + cred.prf);
  await p.locator('#trava-testar').click(); await p.waitForTimeout(600); ok(await p.getByText('A digital funcionou').isVisible(), 'testar a digital: ' + await p.locator('#toast').innerText());
  await p.screenshot({ path: path.join(shots, `2-ligada${cel}.png`), fullPage: true });

  // 5. Trancar agora: conteúdo sai da página; PIN errado conta tentativas; PIN certo volta para a mesma tela.
  await p.evaluate(() => { location.hash = 'lancamentos'; }); await p.waitForTimeout(400);
  if (cel) await p.locator('.topo .bt-trancar').click(); else await p.locator('#trancar-tela').click();
  ok(await trancada() && await semDados(), 'tela trancada, sem conteúdo do app na página');
  await p.screenshot({ path: path.join(shots, `3-trancada${cel}.png`) });
  await digitaPin('111222'); ok(await p.getByText('Restam 4 tentativas').isVisible(), 'PIN errado: restam 4');
  await digitaPin('111223'); await digitaPin('111224'); await digitaPin('111225'); ok(await p.getByText('Resta 1 tentativa').isVisible(), 'aviso da última tentativa');
  await p.screenshot({ path: path.join(shots, `4-pin-errado${cel}.png`) });
  await digitaPin(PIN); ok(!await trancada() && await p.locator('main h1').innerText() === 'Lançamentos', 'PIN certo destranca na mesma tela');

  // 6. A contagem zera depois do acerto; digital destranca.
  await p.evaluate(async () => (await import('/js/app.js')).app.trancar()); await digitaPin('111222'); ok(await p.getByText('Restam 4 tentativas').isVisible(), 'tentativas zeram depois de acertar');
  await p.getByRole('button', { name: 'Usar a digital ou o rosto' }).click(); await p.waitForTimeout(500); ok(!await trancada(), 'digital destranca');

  // 7. Janela aberta some ao trancar; ao sair da tela tranca na hora.
  await p.evaluate(async () => { const { app } = await import('/js/app.js'); app.ir('ferramentas'); }); await p.waitForTimeout(200);
  await p.evaluate(async () => { const { janela, h } = await import('/js/ui.js'); janela('Teste', h('p', null, 'R$ 999,99 conteúdo sigiloso'), {}); });
  await vis('hidden'); ok(await trancada() && await semDados(), 'sair da tela tranca na hora e fecha janelas'); await vis('visible');
  await digitaPin(PIN); ok(!await trancada(), 'volta com o PIN');

  // 8. Escolher arquivo dá 1 minuto de folga; com 1 minuto, voltar antes não tranca.
  await p.evaluate(() => { location.hash = 'importar'; }); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('input[type=file]')?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })));
  await vis('hidden'); await p.waitForTimeout(200); ok(!await trancada(), 'escolhendo arquivo não tranca na hora'); await vis('visible'); ok(!await trancada(), 'voltou logo: continua aberto');
  await p.evaluate(() => { location.hash = 'trava'; }); await p.waitForTimeout(300); await p.getByLabel('Depois de 1 minuto fora da tela').check(); await p.waitForTimeout(400);
  await vis('hidden'); await p.waitForTimeout(300); await vis('visible'); ok(!await trancada(), 'com 1 minuto, voltar em segundos não tranca');
  // simula 2 minutos fora: o relógio do app é Date.now
  await vis('hidden'); await p.evaluate(() => { window.__agora ||= Date.now; Date.now = () => window.__agora() + 120000; }); await vis('visible');
  ok(await trancada(), 'com 1 minuto, voltar depois de 2 minutos tranca');
  await p.evaluate(() => { Date.now = window.__agora; }); await digitaPin(PIN);
  // 45 minutos depois de entrar: sai da conta (senha completa), mesmo com a trava rápida
  await vis('hidden'); await p.evaluate(() => { window.__agora ||= Date.now; Date.now = () => window.__agora() + 46 * 60000; }); await vis('visible'); await p.waitForTimeout(500);
  ok(await p.getByLabel('Senha', { exact: true }).isVisible(), 'depois dos 45 minutos da sessão pede a senha');
  await p.evaluate(() => { Date.now = window.__agora; });
  await entrar();

  // 9. Cinco erros de PIN: sai da conta.
  await p.evaluate(async () => (await import('/js/app.js')).app.trancar());
  for (const x of ['111111', '222333', '333444', '444555', '555666']) await digitaPin(x);
  await p.waitForTimeout(500); ok(await p.getByLabel('Senha', { exact: true }).isVisible() && await p.getByText('errou o PIN 5 vezes').isVisible(), '5 erros: sai da conta e pede a senha');
  await entrar();

  // 10. Entrar com a digital depois de fechar o app (só com PRF).
  await p.evaluate(() => { location.hash = 'trava'; }); await p.waitForTimeout(400);
  if (prfVirtual) {
    await p.locator('#trava-entrada-on').click(); const d2 = p.locator('dialog[open]');
    await d2.locator('input[name=senha]').fill('senha errada demais'); await d2.getByRole('button', { name: 'Continuar' }).click(); await d2.getByText('não confere').waitFor(); ok(true, 'pede a senha certa');
    await d2.locator('input[name=senha]').fill(PW); await d2.getByRole('button', { name: 'Continuar' }).click(); await p.waitForTimeout(1500);
    const pac = await p.evaluate(() => JSON.parse(localStorage.getItem('prumo.digital') || 'null'));
    ok(pac && Object.keys(pac).sort().join() === 'credId,ct,iv,sal,v', 'no aparelho ficam só texto cifrado, id da credencial e sal');
    ok(!(await ls()).includes('teste@exemplo') && !(await ls()).includes(PW), 'e-mail e senha não aparecem no armazenamento');
    await p.screenshot({ path: path.join(shots, `5-entrada-ligada${cel}.png`), fullPage: true });
    // Recarregar dentro dos 45 minutos reabre direto (com a trava ligada, trancada); fechar o app (sessionStorage vazio) pede a entrada.
    await p.reload(); await p.waitForTimeout(800); ok(await trancada() && await semDados(), 'recarregar com a trava ligada reabre trancada');
    await digitaPin('111222'); await p.reload(); await p.waitForTimeout(800); await digitaPin('111223'); ok(await p.getByText('Restam 3 tentativas').isVisible(), 'recarregar não zera as tentativas do PIN');
    await digitaPin(PIN); ok(!await trancada() && await p.locator('main h1').innerText() === 'Trava com digital', 'PIN certo volta para a mesma tela depois de recarregar');
    await p.evaluate(() => sessionStorage.clear()); await p.reload(); await p.waitForTimeout(500);
    ok(await p.getByRole('button', { name: 'Entrar com a digital' }).isVisible() && await p.getByRole('button', { name: 'Usar a senha' }).isVisible() && await p.getByLabel('Senha', { exact: true }).isVisible(), 'entrada mostra a digital e a senha');
    await p.screenshot({ path: path.join(shots, `6-entrada${cel}.png`) });
    await p.getByRole('button', { name: 'Entrar com a digital' }).click(); await p.waitForTimeout(1200);
    ok(await p.evaluate(async () => (await import('/js/app.js')).app.state?.tx.length > 0), 'entrou com a digital e abriu os dados');

    // 11. Compartilhado antes do login + digital: o texto chega na tela colar.
    const sms = 'Nubank: Compra de R$ 45,90 APROVADA em PADARIA PAO QUENTE para o cartão com final 4321.';
    await p.evaluate(() => sessionStorage.clear()); await p.goto(url + '?compartilhado=1&text=' + encodeURIComponent(sms)); await p.waitForTimeout(500);
    await p.getByRole('button', { name: 'Entrar com a digital' }).click(); await p.waitForTimeout(1200);
    ok(await p.evaluate(() => location.hash) === '#colar' && (await p.locator('#colar-texto').inputValue()).includes('PADARIA'), 'compartilhar antes do login funciona com a digital');

    // 12. Trocar a senha desliga a entrada com a digital.
    await p.evaluate(() => { location.hash = 'conta'; }); await p.waitForTimeout(400);
    await p.getByRole('button', { name: 'Trocar senha' }).click(); const d3 = p.locator('dialog[open]');
    await d3.locator('input[name=atual]').fill(PW); await d3.locator('input[name=nova]').fill(PW2); await d3.locator('input[name=rep]').fill(PW2); await d3.getByRole('button', { name: 'Trocar senha' }).click(); await p.waitForTimeout(2500);
    ok(await p.evaluate(() => localStorage.getItem('prumo.digital') === null), 'trocar a senha apaga a entrada com a digital');
    await p.reload(); await p.waitForTimeout(400); ok(!await p.getByRole('button', { name: 'Entrar com a digital' }).isVisible(), 'entrada volta a ser só pela senha');
    // pacote antigo, de antes da troca, é recusado e apagado
    await p.evaluate(p => localStorage.setItem('prumo.digital', p), JSON.stringify(pac)); await p.reload(); await p.waitForTimeout(400);
    await p.getByRole('button', { name: 'Entrar com a digital' }).click(); await p.waitForTimeout(1200);
    ok(await p.getByText('mudou desde que você ligou a digital').isVisible() && await p.evaluate(() => localStorage.getItem('prumo.digital') === null), 'pacote vencido é recusado e apagado');
    await p.screenshot({ path: path.join(shots, `7-vencida${cel}.png`) });
    await entrar(PW2);
  } else {
    ok(await p.getByText('não oferece a extensão PRF').isVisible(), 'sem PRF a opção não é oferecida');
  }

  { // Tela enxuta: sem a chave que abre tudo, o resumo aparece no topo e o "Ver detalhes" começa fechado.
    const assert = require('assert'), vai = async t => { await p.evaluate(t => { location.hash = t; }, t); await p.waitForTimeout(500); };
    await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); for (const k of Object.keys(localStorage)) if (k.startsWith('gaveta-det-')) localStorage.removeItem(k); });
    await vai('legal'); await vai('trava');
    await p.locator('main .resumo-tela').first().waitFor();
    assert.ok(/Trava da tela.*Ligada/.test(await p.locator('main .resumo-tela').first().textContent()), 'o que fica no topo');
    assert.ok(await p.locator('main details.ver-detalhes').count() > 0, 'tem Ver detalhes'); assert.equal(await p.locator('main details.ver-detalhes[open]').count(), 0, 'Ver detalhes começa fechado');
    await p.evaluate(() => localStorage.setItem('gaveta-detalhes-abertos', '1')); await vai('legal'); await vai('trava');
  }
  // 13. Desligar apaga tudo do aparelho e do cofre.
  await p.evaluate(() => { location.hash = 'trava'; }); await p.waitForTimeout(400);
  await p.locator('#trava-desligar').click(); await p.locator('dialog[open]').getByRole('button', { name: 'Desligar' }).click(); await p.waitForTimeout(1200);
  t = await st(); ok(!t.ativa && !t.pinHash && !t.credId && !t.usaDigital, 'desligar limpa a trava no cofre');
  ok(await p.evaluate(() => !localStorage.getItem('prumo.trava.cred') && !localStorage.getItem('prumo.digital')), 'desligar apaga tudo do aparelho');
  ok(!await p.locator('#trancar-tela').count(), 'sem trava não há botão de trancar a tela');
  await p.screenshot({ path: path.join(shots, `8-desligada${cel}.png`), fullPage: true });

  await cdp.send('WebAuthn.removeVirtualAuthenticator', { authenticatorId: auth.authenticatorId });
  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); process.exit(1); });
