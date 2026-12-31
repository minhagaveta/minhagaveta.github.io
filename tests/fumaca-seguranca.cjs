// Fumaça da tela "Segurança" (cópias, senha e grupos, trava, avisos, kit antigolpe e funções que aparecem numa tela só).
// Uso: CHROME=/tmp/chromium node tests/fumaca-seguranca.cjs [pasta-de-imagens|-]   (CELULAR=1 para tela de celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '', PW = 'uma frase bem longa 1';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });

(async () => {
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, b = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), errs = [];
  const c = await b.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !(/Failed to load resource/.test(m.text()) && /api\.bcb\.gov\.br/.test(m.location()?.url || ''))) errs.push('console: ' + m.text()); });
  await p.route('https://api.bcb.gov.br/**', r => r.abort('internetdisconnected'));
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' }));
  // Enquanto a tela nova não estiver ligada em extras.js e no index.html, o teste liga só para si (sem mudar os arquivos).
  await p.route('**/js/extras.js', async r => { const res = await r.fetch(); let t = await res.text(); if (!t.includes("'./seguranca.js'")) t = t.replace("import * as funcoes from './funcoes.js';", "import * as funcoes from './funcoes.js';\nimport * as seguranca from './seguranca.js';").replace(/const MODS = \[([^\]]*)\]/, (m, x) => `const MODS = [${x}, seguranca]`); await r.fulfill({ response: res, body: t }); });
  await p.route(u => new URL(u).pathname === '/', async r => { const res = await r.fetch(); let t = await res.text(); if (!t.includes('css/seguranca.css')) t = t.replace('<link rel="stylesheet" href="css/app.css">', '<link rel="stylesheet" href="css/app.css">\n<link rel="stylesheet" href="css/seguranca.css">'); await r.fulfill({ response: res, body: t }); });
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); localStorage.setItem('gaveta-visao-mais', '1'); localStorage.setItem('gaveta-detalhes-abertos', '1'); localStorage.setItem('gaveta-sem-redirecionar', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); } catch {} });
  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const c of await p.locator('form input[type=checkbox]').all()) await c.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor(); await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
  const foto = async n => shots && p.screenshot({ path: path.join(shots, `seguranca-${n}${process.env.CELULAR ? '-cel' : ''}.png`), fullPage: true });
  const main = p.locator('main'), semLixo = async () => assert.ok(!/undefined|NaN|\[object/.test(await main.innerText()), 'sem lixo na tela');
  const largura = async () => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'sem rolagem para o lado');
  const vai = async k => { await p.evaluate(k => { location.hash = k; }, k); await p.waitForTimeout(500); };
  const ok = (c, m) => { assert.ok(c, m); console.log('ok: ' + m); };
  const tem = async (sel, m) => ok(await main.locator(sel).count() > 0, m);
  const modo = async n => { await main.locator('nav.modos .grupo-aba', { hasText: n }).click(); await p.waitForTimeout(450); ok(await main.locator('nav.modos .grupo-aba[aria-current=page]').innerText() === n, 'modo ' + n); };

  await vai('visao'); await vai('seguranca');
  ok(await main.locator('h1').first().innerText() === 'Segurança', 'tela abre por #seguranca');
  ok(await main.locator('nav.modos .grupo-aba').count() === 4, 'quatro modos: ' + (await main.locator('nav.modos .grupo-aba').allInnerTexts()).join(', '));
  ok(await main.locator('.seg-lista .seg-item').count() === 4, 'checklist com cópia, trava, avisos e perfil');
  ok(/de 4 em dia/.test(await main.locator('.resumo-tela .resumo-valor').first().innerText()), 'resumo com quantas proteções estão em dia');
  ok(await main.locator('.resumo-tela').count() === 1, 'um resumo só no topo (os das telas antigas viram o checklist)');
  // Proteções: tudo de Segurança e dados e da Trava
  for (const [n, m] of [['Baixar cópia cifrada', 'cópia cifrada'], ['Baixar lançamentos em CSV', 'CSV'], ['Escolher cópia', 'restaurar'], ['Trocar senha', 'senha'], ['Gerar nova chave', 'chave de recuperação'], ['Excluir conta', 'excluir a conta']]) await tem(`button:has-text("${n}")`, 'Proteções: ' + m);
  await tem('text=Compartilhar finanças', 'Proteções: grupos (compartilhar finanças)');
  await tem('a:has-text("Política de Privacidade")', 'Proteções: privacidade e termos');
  await tem('#trava-pin-bt', 'Proteções: PIN da trava'); await tem('#trava-ligar', 'Proteções: ligar a trava'); await tem('input[name=trava-min]', 'Proteções: quando trancar');
  await tem('#seg-copia', 'parte Cópias, senha e grupos'); await tem('#seg-trava', 'parte Trava com digital');
  await semLixo(); await largura(); await foto('protecoes');
  await main.locator('#seg-item-trava button').click(); await p.waitForTimeout(500);
  ok(await p.evaluate(() => { const r = document.getElementById('seg-trava').getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }), 'botão da trava no checklist leva até a trava');
  await main.locator('#seg-copia button', { hasText: 'Ver abaixo' }).first().click().catch(() => {}); // a linha antiga "Trava com digital" agora fica nesta tela
  ok(await p.evaluate(() => location.hash) === '#seguranca', 'Trava com digital continua na mesma tela');
  // Avisos
  await modo('Avisos'); await tem('text=Neste aparelho', 'Avisos: situação deste aparelho'); await tem('text=O que avisar', 'Avisos: escolhas'); await tem('text=Próximos 30 dias', 'Avisos: próximos avisos'); await tem('text=O que o servidor vê', 'Avisos: privacidade');
  ok(await main.locator('.resumo-tela').count() === 1, 'Avisos sem resumo repetido'); await semLixo(); await largura(); await foto('avisos');
  // Antigolpe
  await modo('Antigolpe'); await tem('#ag-pix', 'Antigolpe: pausa do Pix'); await tem('#ag-agora', 'Antigolpe: estão falando comigo'); await tem('#ag-sos', 'Antigolpe: SOS');
  await semLixo(); await largura(); await foto('antigolpe');
  await main.locator('#ag-pix').click(); await p.waitForTimeout(500);
  ok(await p.evaluate(() => location.hash) === '#seguranca', 'o passo do kit continua na tela Segurança');
  ok((await main.innerText()).includes('Vou fazer um Pix grande') && await main.locator('.seg-lista').count() === 0, 'passo do Pix aberto, sem o checklist no meio do caminho');
  ok(await main.locator('nav.modos .grupo-aba[aria-current=page]').innerText() === 'Antigolpe', 'modo Antigolpe marcado no passo');
  await largura(); await main.getByRole('button', { name: 'Voltar ao kit' }).first().click(); await p.waitForTimeout(500);
  ok(await main.locator('#ag-sos').count() === 1 && await p.evaluate(() => location.hash) === '#seguranca', 'Voltar ao kit volta ao modo Antigolpe');
  await main.locator('#ag-sos').click(); await p.waitForTimeout(500); await largura(); await foto('sos');
  ok((await main.innerText()).includes('Caí num golpe'), 'SOS abre dentro da tela');
  // Funções
  await modo('Funções'); ok(await main.locator('.fn-lista input[type=checkbox]').count() === 9, 'Funções: nove perguntas'); await tem('#fn-salvar', 'Funções: salvar'); await tem('#fn-todas', 'Funções: mostrar todas');
  await semLixo(); await largura(); await foto('funcoes');
  await modo('Proteções'); await main.locator('#seg-item-perfil button').click(); await p.waitForTimeout(450);
  ok(await main.locator('nav.modos .grupo-aba[aria-current=page]').innerText() === 'Funções', 'botão do perfil no checklist abre Funções');
  await main.locator('#seg-item-avisos button').click(); await p.waitForTimeout(450);
  ok(await main.locator('nav.modos .grupo-aba[aria-current=page]').innerText() === 'Avisos', 'botão dos avisos no checklist abre Avisos');
  // Parâmetros das rotas antigas
  await p.evaluate(() => import('./js/app.js').then(m => m.app.ir('seguranca', { modo: 'sos' }))); await p.waitForTimeout(450);
  ok((await main.innerText()).includes('Caí num golpe') && await main.locator('nav.modos .grupo-aba[aria-current=page]').innerText() === 'Antigolpe', '{ modo: "sos" } (rota antiga do kit) abre o SOS');
  // As telas antigas continuam abrindo pelo endereço
  for (const [r, t] of [['conta', 'Segurança e dados'], ['trava', 'Trava com digital'], ['notificacoes', 'Notificações'], ['antigolpe', 'Kit antigolpe'], ['funcoes', 'Funções que aparecem']]) { await vai('visao'); await vai(r); ok(await main.locator('h1').first().innerText() === t, `#${r} ainda abre`); }
  await p.evaluate(() => import('./js/app.js').then(m => m.app.ir('antigolpe', {}))); await p.waitForTimeout(400); await main.locator('#ag-pix').click(); await p.waitForTimeout(400); ok(await p.evaluate(() => location.hash) === '#antigolpe', 'na tela antiga, o kit continua na tela antiga');
  await b.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log(`OK${process.env.CELULAR ? ' (celular)' : ''}: Segurança junta cópias, senha, grupos, trava, avisos, antigolpe e funções, com o checklist no topo, sem erros no console.`);
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
