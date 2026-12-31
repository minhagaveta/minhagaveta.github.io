// Percorre o app em um navegador real, no modo local e com um Supabase simulado. Uso: node tests/e2e.cjs [pasta-de-imagens] [local|nuvem|celular]
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), shots = process.argv[2] || '', parte = process.argv[3], PW = 'uma frase bem longa 1', mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2' };
let users = {}, vault = null, posts = [];
const srv = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x'); let b = ''; q.on('data', c => b += c); q.on('end', () => {
    const j = (c, o) => { r.writeHead(c, { 'content-type': 'application/json' }); r.end(o === undefined ? '' : JSON.stringify(o)); };
    if (b) posts.push(b); const d = b ? JSON.parse(b) : {};
    if (u.pathname === '/auth/v1/signup') { users[d.email] = d.password; return j(200, { id: 'u1', email: d.email }); }
    if (u.pathname === '/auth/v1/token') return users[d.email] === d.password ? j(200, { access_token: 't', refresh_token: 'r', expires_in: 3600, user: { id: 'u1' } }) : j(400, { error_code: 'invalid_credentials' });
    if (u.pathname === '/auth/v1/user') { if (q.method === 'PUT') for (const k in users) users[k] = d.password; return j(200, { id: 'u1', email: Object.keys(users)[0] }); }
    if (u.pathname.startsWith('/auth/v1/')) return j(200, {});
    if (u.pathname === '/rest/v1/vaults') { assert.equal(q.headers.authorization, 'Bearer t'); if (q.method === 'GET') return j(200, vault ? [vault] : []); if (q.method === 'POST') { vault = { payload: d.payload, rev: 1 }; return j(201); } const ok = u.searchParams.get('rev') === 'eq.' + vault.rev; if (ok) vault = { payload: d.payload, rev: d.rev }; return j(200, ok ? [{ rev: d.rev }] : []); }
    if (u.pathname === '/rest/v1/rpc/delete_me') { vault = null; users = {}; return j(204); }
    const f = path.join(root, u.pathname === '/' ? 'index.html' : u.pathname); if (!f.startsWith(root) || !fs.existsSync(f)) return j(404);
    r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
  });
});
(async () => {
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, br = await chromium.launch({ executablePath: process.env.CHROME || undefined }), errs = [];
  const nova = async (o = {}) => { const c = await br.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: shots ? 2 : 1, ...o }), p = await c.newPage(); await c.addInitScript(() => { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); localStorage.setItem('gaveta-visao-mais', '1'); localStorage.setItem('gaveta-detalhes-abertos', '1'); localStorage.setItem('gaveta-sem-redirecionar', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); localStorage.setItem('gaveta-novidades-vistas', '2026-12-30'); }); p.setDefaultTimeout(7000); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/400/.test(m.text()) && errs.push(m.text())); return p; };
  const foto = async (p, n, full = true) => { if (shots) await p.screenshot({ path: path.join(shots, n + '.png'), fullPage: full }); }, cartao = (p, n) => p.locator('main a.hub-cartao, main a.explorar-item').filter({ has: p.locator(`b:text-is("${n}")`) }),
    // Navega como a pessoa: pela área do menu (ou da barra de baixo, no celular), que abre a tela de entrada, e depois pelo cartão da tela; Aprender e Conta ficam no perfil do celular.
    vai = async (p, n, areas = '#menu a.area', titulo = n) => {
      const pronto = async () => (await p.locator('main h1').first().innerText().catch(() => '')).includes(titulo);
      if (!await cartao(p, n).count()) for (const a of await p.locator(areas).all()) { await a.click(); await p.waitForTimeout(200); if (await cartao(p, n).count() || await pronto()) break; }
      if (await cartao(p, n).count()) await cartao(p, n).first().click(); else if (!await pronto()) { await p.locator('.bt-perfil').click(); await p.locator('dialog.perfil-folha').getByRole('link', { name: n }).click(); }
      await p.locator('main h1', { hasText: titulo }).waitFor(); };
  const criar = async (p, em) => { await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill(em); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const c of await p.locator('form input[type=checkbox]').all()) await c.check(); await p.getByRole('button', { name: 'Criar conta' }).click(); };
  const chave = async p => { const k = await p.locator('.chave').innerText(); await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click(); return k; };
  const entrar = async (p, em, s) => { await p.getByLabel('E-mail').fill(em); await p.getByLabel('Senha', { exact: true }).fill(s); await p.getByRole('button', { name: 'Entrar' }).click(); };

  let p;
  if (!parte || parte === 'local') {
  p = await nova(); await p.goto(url); await foto(p, '01-entrar'); await criar(p, 'ana@exemplo.com'); const k = await chave(p);
  await p.getByText('Comece por aqui').waitFor(); await foto(p, '02-inicio');
  const ex = n => path.join(root, 'exemplos', n), manda = async (...f) => { await vai(p, 'Importar extrato', undefined, 'Importar'); await p.setInputFiles('#arquivo', f.map(ex)); };
  await manda('extrato-exemplo.ofx'); await p.getByText('Revise antes de importar').waitFor(); await foto(p, '03-revisao', false); await p.getByRole('button', { name: 'Importar 60 lançamentos' }).click(); await p.getByText('Gastos por centro de custo').waitFor();
  await manda('extrato-exemplo.ofx'); await p.getByText('60 lançamentos já importados').waitFor(); assert(await p.locator('#confirma').isDisabled()); await p.getByRole('button', { name: 'Descartar' }).click();
  await manda('cartao-nubank-exemplo.csv', 'posicao-b3-exemplo.xlsx'); await p.getByRole('button', { name: 'Importar 4 lançamentos' }).click(); await p.getByRole('button', { name: 'Importar carteira' }).click(); await p.getByRole('heading', { name: 'Composição' }).waitFor();
  await p.getByRole('button', { name: 'Adicionar investimento' }).click(); await p.getByLabel('Nome').fill('<img src=x onerror=alert(1)>'); await p.getByLabel('Valor atual').fill('1.500,00'); await p.getByRole('button', { name: 'Adicionar', exact: true }).click(); await p.getByText('Investimento adicionado').waitFor(); assert.equal(await p.locator('main img').count(), 0);
  await p.getByRole('button', { name: 'Excluir <img' }).click(); await p.getByRole('dialog').getByRole('button', { name: 'Excluir' }).click(); await foto(p, '04-carteira');
  await vai(p, 'Perfil do investidor'); await p.getByRole('button', { name: 'Calcular perfil' }).click(); await p.getByText('Falta responder 9').waitFor(); for (const f of await p.locator('fieldset').all()) await f.locator('input').nth(2).check(); await foto(p, '05-questionario'); await p.getByRole('button', { name: 'Calcular perfil' }).click(); await p.getByText('Seu perfil é moderado').waitFor(); await foto(p, '06-perfil');
  await vai(p, 'Visão geral'); await foto(p, '07-visao'); await vai(p, 'Relatório'); await p.getByText('para estudar').waitFor(); await foto(p, '08-relatorio'); if (shots) { await p.pdf({ path: path.join(shots, 'relatorio.pdf'), format: 'A4' }); }
  await vai(p, 'Lançamentos'); await p.getByLabel('Buscar').fill('marcenaria'); await p.locator('tbody select').first().selectOption({ label: 'Moradia' }); await p.getByText('junto com 2').waitFor(); await foto(p, '09-lancamentos'); await vai(p, 'Centros de custo'); await foto(p, '10-centros'); await vai(p, 'Segurança e dados'); await foto(p, '11-conta');
  const raw = await p.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }])); for (const t of ['ana@', 'MARCENARIA', 'SALARIO', 'moderado', PW, k]) assert(!raw.includes(t), 'vazou ' + t);
  await p.waitForFunction(() => document.getElementById('status').textContent.startsWith('Salvo')); await p.getByRole('button', { name: 'Trancar' }).click(); await p.reload(); await entrar(p, 'ana@exemplo.com', 'senha totalmente errada'); await p.getByText('E-mail ou senha incorretos').waitFor(); await entrar(p, 'ana@exemplo.com', PW); await p.getByText('Gastos por centro de custo').waitFor();
  await p.getByRole('button', { name: 'Trancar' }).click(); await p.getByRole('button', { name: 'Esqueci' }).click(); await p.getByLabel('E-mail').fill('ana@exemplo.com'); await p.getByLabel('Chave de recuperação').fill(k); await p.getByLabel('Nova senha', { exact: true }).fill(PW + 'x'); await p.getByLabel('Repita').fill(PW + 'x'); await p.getByRole('button', { name: 'Redefinir senha' }).click(); await p.getByText('Gastos por centro de custo').waitFor();
  await vai(p, 'Segurança e dados'); await p.getByRole('button', { name: 'Baixar cópia cifrada' }).click(); await p.getByRole('dialog').getByLabel('Senha atual').fill(PW + 'x');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('dialog').getByRole('button', { name: 'Baixar cópia', exact: true }).click()]), copia = await dl.path(), cifrada = fs.readFileSync(copia, 'utf8'); assert(JSON.parse(cifrada).enc && !cifrada.includes('MARCENARIA'), 'cópia sem cifra');
  await p.setInputFiles('input[aria-label="Cópia para restaurar"]', copia); await p.getByRole('dialog').getByLabel('Senha da cópia').fill(PW + 'x'); await p.getByRole('button', { name: 'Abrir cópia' }).click(); await p.getByText('64 lançamentos').waitFor(); await p.getByRole('button', { name: 'Substituir tudo' }).click(); await p.getByText('Cópia restaurada').waitFor();
  await p.getByRole('button', { name: 'Excluir conta' }).click(); await p.getByLabel('Senha atual').fill(PW + 'x'); await p.getByRole('dialog').getByRole('button', { name: 'Excluir conta' }).click(); await p.getByText('Conta e dados excluídos').waitFor(); assert.equal(await p.evaluate(() => localStorage.length), 0);
  }
  if (!parte || parte === 'nuvem') {
  p = await nova(); await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL=location.origin,SUPABASE_ANON_KEY="anon",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="",VAPID_PUBLIC_KEY="";' })); await p.goto(url); await criar(p, 'bia@exemplo.com'); await p.getByText('Enviamos um link').waitFor(); await entrar(p, 'bia@exemplo.com', PW); const k2 = await chave(p);
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' })); // moedas (Visão geral e Cotações) sem rede
  await p.getByRole('button', { name: 'fictícios' }).click(); await p.getByText('Há dados fictícios no app').waitFor(); await p.waitForFunction(() => document.getElementById('status').textContent === 'Salvo na nuvem'); assert(vault.rev >= 2);
  await p.getByRole('button', { name: 'Sair', exact: true }).click(); await p.goto(url + '#access_token=t&refresh_token=r&expires_in=3600&type=recovery'); await p.reload(); await p.getByText('Definir nova senha').waitFor(); assert(!p.url().includes('access_token')); await p.getByLabel('Chave de recuperação').fill(k2); await p.getByLabel('Nova senha', { exact: true }).fill(PW + 'y'); await p.getByLabel('Repita').fill(PW + 'y'); await p.getByRole('button', { name: 'Redefinir senha' }).click(); await p.getByText('Gastos por centro de custo').waitFor();
  assert.equal(vault.payload.pwdPrev, undefined); for (const t of [PW, 'SALARIO', 'MARCENARIA', k2]) assert(!posts.some(b => b.includes(t)), 'enviou ' + t);
  // Sessão de 45 minutos com a nuvem: recarregar entra de novo no servidor com o pacote cifrado da aba e volta à mesma tela.
  await p.evaluate(() => { location.hash = 'lancamentos'; }); await p.locator('main h1', { hasText: 'Lançamentos' }).waitFor(); await p.waitForTimeout(300);
  const antes = posts.length; await p.reload(); await p.locator('main h1', { hasText: 'Lançamentos' }).waitFor(); assert(!await p.getByLabel('Senha', { exact: true }).isVisible());
  assert(posts.slice(antes).some(b => b.includes('"password"')), 'reabriu com a chave de autenticação guardada no pacote');
  const guard = await p.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }])); for (const t of ['bia@', PW + 'y', 'SALARIO']) assert(!guard.includes(t), 'vazou ' + t);
  }
  if (!parte || parte === 'celular') {
  p = await nova(devices['iPhone 13']); await p.goto(url); await foto(p, 'm1-entrar'); await criar(p, 'cel@exemplo.com'); await chave(p); await p.getByRole('button', { name: 'fictícios' }).click(); await p.getByText('Há dados fictícios').waitFor(); await foto(p, 'm2-visao');
  await p.locator('.bt-perfil').click(); await p.waitForTimeout(250); await foto(p, 'm0-menu', false); await p.keyboard.press('Escape');
  for (const [t, n] of [['Relatório', 'm3-relatorio'], ['Lançamentos', 'm4-lancamentos'], ['Carteira', 'm5-carteira'], ['Centros de custo', 'm6-centros'], ['Segurança e dados', 'm7-conta']]) { await vai(p, t, 'nav.base a'); await p.waitForTimeout(250); await foto(p, n); assert(await p.evaluate(() => document.documentElement.scrollWidth <= screen.width), 'rolagem lateral em ' + t); }
  }
  assert.deepEqual(errs, []); await br.close(); srv.close(); console.log('e2e ' + (parte || 'completo') + ': tudo certo');
})().catch(e => { console.error(e); process.exit(1); });
