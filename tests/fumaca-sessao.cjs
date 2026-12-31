// Teste da sessão de 45 minutos: recarregar continua dentro, na mesma tela; nada sensível em claro; aviso aos 40 minutos
// (relógio simulado com page.clock); Continuar renova; sem resposta sai aos 45; voltar do segundo plano depois do prazo sai;
// sair e trocar a senha apagam o pacote. No fim, a digital sem PRF: explicação simples, sem erro técnico.
// Uso: CHROME=/tmp/chromium node tests/fumaca-sessao.cjs /tmp/fotos-sessao   (CELULAR=1 para tela de celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = process.argv[2] || '/tmp/fotos-sessao', PW = 'uma frase bem longa 1', PW2 = 'outra frase bem longa 2', PIN = '482915', cel = process.env.CELULAR ? '-cel' : '';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
const ok = (c, m) => { if (!c) throw new Error('Falhou: ' + m); console.log('ok:', m); };
const MIN = 60000;
(async () => {
  fs.mkdirSync(shots, { recursive: true });
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, br = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), errs = [];
  const c = await br.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  await p.clock.install(); // relógio simulado: corre normal; fastForward pula minutos disparando os timers; setSystemTime muda a hora sem dispará-los
  p.on('pageerror', e => errs.push('pageerror: ' + e.message)); p.on('console', m => m.type() === 'error' && errs.push('console: ' + m.text()));
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br|api\.bcb\.gov\.br|brapi\.dev|api\.coingecko\.com)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' }));
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); localStorage.setItem('gaveta-visao-mais', '1'); localStorage.setItem('gaveta-detalhes-abertos', '1'); localStorage.setItem('gaveta-sem-redirecionar', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); localStorage.setItem('gaveta-novidades-vistas', '2026-12-30'); } catch {} });

  const app = k => p.evaluate(async k => { const { app } = await import('/js/app.js'); return { desc: () => app.state.tx.find(t => t.desc.length > 6).desc, tx: () => app.state.tx.length, ate: () => app.sessaoAte }[k](); }, k);
  const guardado = () => p.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
  const pacote = () => p.evaluate(() => JSON.parse(sessionStorage.getItem('gaveta.sessao') || 'null'));
  const chaves = () => p.evaluate(() => new Promise(ok => { const r = indexedDB.open('gaveta-sessao', 1); r.onupgradeneeded = () => r.result.createObjectStore('chaves', { keyPath: 'id' }); r.onsuccess = () => { const d = r.result, q = d.transaction('chaves').objectStore('chaves').getAll(); q.onsuccess = () => { ok(q.result.map(x => ({ id: x.id, exp: x.exp, tipo: Object.prototype.toString.call(x.chave), extraivel: x.chave?.extractable }))); d.close(); }; }; r.onerror = () => ok(null); }));
  const vis = v => p.evaluate(v => { Object.defineProperty(document, 'visibilityState', { value: v, configurable: true }); Object.defineProperty(document, 'hidden', { value: v === 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, v);
  const login = () => p.getByLabel('Senha', { exact: true }).isVisible();
  const fecha = async () => { for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close()); };
  const entrar = async (pw = PW) => { await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Senha', { exact: true }).fill(pw); await p.getByRole('button', { name: 'Entrar', exact: true }).click(); await p.locator('main h1').waitFor(); await p.waitForTimeout(300); await fecha(); };
  const ir = async t => { await p.evaluate(t => { location.hash = t; }, t); await p.waitForTimeout(300); };
  const titulo = () => p.locator('main h1').first().innerText();
  const aviso = p.locator('dialog.sessao-aviso[open]');
  const limpo = async m => { await p.waitForTimeout(200); ok(!await pacote() && (await chaves()).length === 0, m); };

  // 1. Cria a conta com dados fictícios.
  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const x of await p.locator('form input[type=checkbox]').all()) await x.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor(); await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500); await fecha();
  const desc = await app('desc');

  // 2. Recarregar continua dentro, na mesma tela, e nada sensível fica em claro.
  await ir('lancamentos'); await p.waitForTimeout(300);
  const pk = await pacote(), ks = await chaves();
  ok(pk && Object.keys(pk).sort().join() === 'ct,exp,id,iv,v', 'no sessionStorage só texto cifrado, iv, id e prazo');
  ok(ks.length === 1 && ks[0].id === pk.id && ks[0].tipo === '[object CryptoKey]' && ks[0].extraivel === false, 'chave da sessão no IndexedDB, não exportável');
  const g = await guardado(); for (const t of ['teste@exemplo.com', PW, desc, '"dek"', '"auth"']) ok(!g.includes(t), 'não aparece no armazenamento: ' + t);
  await p.reload(); await p.locator('main h1').waitFor(); await p.waitForTimeout(400);
  ok(!await login() && await titulo() === 'Lançamentos' && await app('tx') > 0, 'recarregou e continuou dentro, na mesma tela');
  ok((await pacote()).exp === pk.exp, 'recarregar não estica o prazo');
  await p.screenshot({ path: path.join(shots, `1-recarregou${cel}.png`) });

  // 3. "Sessão até HH:MM" e o texto em Segurança e dados.
  await ir('conta');
  const ate = await p.locator('#conta-sessao-ate').innerText(); ok(/^Sessão até \d\d:\d\d$/.test(ate), 'Segurança e dados mostra ' + ate);
  ok(await p.getByText('Você continua conectado por 45 minutos, mesmo recarregando a página').isVisible(), 'explica os 45 minutos em linguagem simples');
  if (!cel) ok(await p.locator('#menu .sessao-ate').innerText() === ate, 'rodapé do menu mostra o mesmo horário');
  else { await p.locator('.bt-perfil').click(); ok(await p.locator('dialog.perfil-folha .sessao-ate').innerText() === ate, 'perfil do celular mostra o horário'); await fecha(); }
  await p.screenshot({ path: path.join(shots, `2-conta${cel}.png`), fullPage: true });

  // 4. Aos 40 minutos aparece o aviso, com o foco em Continuar; Esc não fecha.
  const fim1 = await app('ate'), agora = await p.evaluate(() => Date.now());
  await p.clock.fastForward(fim1 - agora - 5 * MIN - 2000); await p.waitForTimeout(300); ok(!await aviso.count(), 'antes dos 40 minutos, nada');
  await p.clock.fastForward(3000); await aviso.waitFor();
  ok(/Sua sessão termina em [45]:\d\d/.test(await aviso.innerText()), 'aviso com contagem: ' + (await aviso.locator('p').innerText()));
  ok(await p.evaluate(() => document.activeElement?.id) === 'sessao-continuar', 'foco no botão Continuar conectado');
  ok(await aviso.getAttribute('role') === 'alertdialog', 'aviso acessível (alertdialog)');
  await p.clock.fastForward(10000); await p.waitForTimeout(200); ok(/termina em 4:[45]\d/.test(await aviso.innerText()), 'contagem regressiva anda');
  await p.keyboard.press('Escape'); await p.waitForTimeout(200); ok(await aviso.count() === 1, 'Esc não fecha o aviso');
  await p.screenshot({ path: path.join(shots, `3-aviso${cel}.png`) });

  // 5. Continuar conectado renova 45 minutos e regrava o prazo do pacote.
  await aviso.getByRole('button', { name: 'Continuar conectado' }).click(); await p.waitForTimeout(400);
  const fim2 = await app('ate'), t2 = await p.evaluate(() => Date.now());
  ok(!await aviso.count() && Math.abs(fim2 - t2 - 45 * MIN) < 3000, 'renovou para mais 45 minutos');
  ok((await pacote()).exp === fim2 && (await chaves())[0].exp === fim2, 'prazo novo gravado no pacote e na chave');
  await p.reload(); await p.locator('main h1').waitFor(); ok(!await login() && await titulo() === 'Segurança e dados', 'depois de renovar, recarregar continua dentro');

  // 6. Sem resposta, sai aos 45 minutos e apaga o pacote.
  await p.clock.fastForward(fim2 - t2 - 5 * MIN + 1000); await aviso.waitFor(); ok(true, 'aviso de novo aos 40 minutos');
  await p.clock.fastForward(5 * MIN); await p.waitForTimeout(500);
  ok(await login() && !await aviso.count() && await p.getByText('A sessão de 45 minutos terminou').isVisible(), 'sem resposta: saiu da conta e pediu a senha');
  await limpo('pacote e chave apagados ao expirar');
  await p.reload(); await p.waitForTimeout(400); ok(await login(), 'recarregar depois do prazo pede a senha');

  // 7. Voltar do segundo plano depois do prazo sai na hora (o navegador para os timers em segundo plano).
  await entrar(); await ir('visao');
  await vis('hidden'); await p.clock.setSystemTime((await p.evaluate(() => Date.now())) + 46 * MIN); await vis('visible'); await p.waitForTimeout(500);
  ok(await login(), 'voltou ao app depois dos 45 minutos: saiu na hora'); await limpo('pacote apagado ao voltar depois do prazo');

  // 8. Sair apaga o pacote.
  await entrar(); ok(!!await pacote(), 'entrar cria o pacote');
  if (cel) { await p.locator('.bt-perfil').click(); await p.locator('dialog.perfil-folha').getByRole('button', { name: 'Trancar o cofre' }).click(); }
  else await p.locator('#menu .lado-acoes').getByRole('button', { name: 'Trancar', exact: true }).click();
  await p.waitForTimeout(400); ok(await login(), 'saiu'); await limpo('sair apaga o pacote e a chave');
  await p.reload(); await p.waitForTimeout(400); ok(await login(), 'depois de sair, recarregar pede a senha');

  // 9. Trocar a senha apaga o pacote.
  await entrar(); await ir('conta'); ok(!!await pacote(), 'pacote antes da troca');
  await p.getByRole('button', { name: 'Trocar senha' }).click(); const d = p.locator('dialog[open]');
  await d.locator('input[name=atual]').fill(PW); await d.locator('input[name=nova]').fill(PW2); await d.locator('input[name=rep]').fill(PW2); await d.getByRole('button', { name: 'Trocar senha' }).click(); await p.getByText('Senha trocada').waitFor();
  await limpo('trocar a senha apaga o pacote e a chave');
  await p.reload(); await p.waitForTimeout(400); ok(await login(), 'depois de trocar a senha, recarregar pede a senha nova');
  await entrar(PW2); ok(!!await pacote(), 'entrar com a senha nova cria outro pacote');

  // 10. Digital sem a extensão PRF: cadastro como chave de acesso, conferência no primeiro pedido e explicação simples.
  const cdp = await c.newCDPSession(p); await cdp.send('WebAuthn.enable');
  const au = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  await ir('trava'); await p.locator('#trava-ligar').click(); const dl = p.locator('dialog[open]');
  await dl.locator('input[name=pin]').fill(PIN); await dl.locator('input[name=repete]').fill(PIN); await dl.getByRole('button', { name: 'Salvar PIN' }).click(); await p.waitForTimeout(1500);
  await p.locator('#trava-cadastrar').click(); await p.waitForTimeout(800);
  let cred = await p.evaluate(() => JSON.parse(localStorage.getItem('prumo.trava.cred') || 'null'));
  ok(cred && cred.prf === null && cred.v === 2, 'sem PRF no cadastro: ainda não decide (' + JSON.stringify(cred) + ')');
  const { credentials } = await cdp.send('WebAuthn.getCredentials', { authenticatorId: au.authenticatorId });
  ok(credentials.length === 1 && credentials[0].isResidentCredential === true, 'cadastro como chave de acesso (credencial descobrível)');
  ok(await p.locator('#trava-entrada-on').isVisible() && await p.getByText('Ainda não sei se este aparelho permite').isVisible(), 'oferece conferir no primeiro pedido');
  await p.locator('#trava-testar').click(); await p.waitForTimeout(800);
  cred = await p.evaluate(() => JSON.parse(localStorage.getItem('prumo.trava.cred') || 'null'));
  ok(cred.prf === false, 'primeiro pedido conferiu: sem PRF');
  const semPrf = await p.locator('#trava-sem-prf').innerText();
  ok(/não permite entrar com a digital depois de fechar o app/.test(semPrf) && /trava da tela/.test(semPrf) && /45 minutos/.test(semPrf) && !/PRF|extensão/.test(semPrf), 'explica sem termo técnico: ' + semPrf);
  ok(!await p.locator('#trava-entrada-on').count(), 'não oferece ligar a entrada sem PRF');
  await p.screenshot({ path: path.join(shots, `4-sem-prf${cel}.png`), fullPage: true });
  // A trava da tela continua funcionando com a digital.
  await p.evaluate(async () => (await import('/js/app.js')).app.trancar()); await p.getByRole('button', { name: 'Usar a digital ou o rosto' }).click(); await p.waitForTimeout(500);
  ok(!await p.locator('.trancada').count(), 'digital sem PRF destranca a tela');
  await cdp.send('WebAuthn.removeVirtualAuthenticator', { authenticatorId: au.authenticatorId });

  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); process.exit(1); });
