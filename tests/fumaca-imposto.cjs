// Fumaça da tela fundida "Imposto de renda": Declaração do IR e IR das ações (DARF) numa tela, com o resumo do topo juntando os dois.
// Confere cada modo, que cada função antiga continua lá (as partes da declaração, importar e lançar operações, o ano), que lançar uma
// operação não troca o modo, as rotas antigas abrindo, sem rolagem para o lado e sem erros.
// Uso: CHROME=/tmp/chromium node tests/fumaca-imposto.cjs [pasta-de-imagens|-]   (CELULAR=1 para tela de celular)
const NOME = 'imposto', FIM = 'Imposto de renda com declaração e DARF das ações, um resumo só, rotas antigas abrindo, sem erros no console.';
const iso = d => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '', PW = 'uma frase bem longa 1';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
// Enquanto a tela nova não está em js/extras.js, o teste a inclui na lista de módulos (sem mexer no arquivo). Depois de incluída, nada muda.
const NOVAS = ['simuladores', 'imposto', 'trabalho'];
const comNovas = txt => { const faltam = NOVAS.filter(n => !txt.includes(`'./${n}.js'`)); if (!faltam.length) return txt; return faltam.map(n => `import * as ${n} from './${n}.js';\n`).join('') + txt.replace(/const MODS = \[([^\]]*)\];/, (m, l) => `const MODS = [${l}, ${faltam.join(', ')}];`); };

(async () => {
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, b = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), errs = [];
  const c = await b.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !(/Failed to load resource/.test(m.text()) && /api\.bcb\.gov\.br/.test(m.location()?.url || ''))) errs.push('console: ' + m.text()); });
  await p.route('https://api.bcb.gov.br/**', r => r.abort('internetdisconnected'));
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p.route('**/js/extras.js', r => r.fulfill({ contentType: 'text/javascript', body: comNovas(fs.readFileSync(path.join(root, 'js/extras.js'), 'utf8')) }));
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' })); // moedas (Visão geral e Cotações) sem rede
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); localStorage.setItem('gaveta-visao-mais', '1'); localStorage.setItem('gaveta-detalhes-abertos', '1'); localStorage.setItem('gaveta-sem-redirecionar', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); } catch {} });
  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const c of await p.locator('form input[type=checkbox]').all()) await c.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor(); await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
  const main = p.locator('main'), semLixo = async () => { const t = await main.innerText(), m = /.{0,60}(undefined|NaN|null|\[object|\bfalse\b|\btrue\b|Infinity).{0,60}/.exec(t); assert.ok(!m, 'sem lixo na tela: ' + (m && m[0])); };
  const largura = async () => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'sem rolagem para o lado');
  const vai = async (k, params) => { if (params) await p.evaluate(([k, params]) => import('./js/app.js').then(m => m.app.ir(k, params)), [k, params]); else await p.evaluate(k => { location.hash = k; }, k); await p.waitForTimeout(600); };
  const ok = (c, m) => { assert.ok(c, m); console.log('ok: ' + m); };
  const modos = () => main.locator('nav.modos .grupo-aba').allInnerTexts();
  const modo = async n => { await main.locator('nav.modos .grupo-aba', { hasText: n }).click(); await p.waitForTimeout(500); };
  const atual = () => main.locator('nav.modos .grupo-aba[aria-current=page]').innerText();
  const titulo = () => main.locator('h1').first().innerText();
  const umTitulo = async () => assert.equal(await main.locator('h1').count(), 1, 'só um título');
  const fecha = async () => { for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close()); };
  const confere = async n => { await semLixo(); await largura(); await umTitulo(); if (shots) await p.screenshot({ path: path.join(shots, `${NOME}-${n}.png`), fullPage: true }); };
  await vai('imposto');
  ok(await titulo() === 'Imposto de renda', 'tela abre');
  ok(JSON.stringify(await modos()) === JSON.stringify(['Declaração', 'Ações e DARF']), 'dois modos: ' + (await modos()).join(', '));
  ok(await atual() === 'Declaração', 'sem DARF pendente, abre na Declaração');
  ok(await main.locator('.resumo-tela').count() === 1 && await main.locator('.resumo-tela', { hasText: 'Precisa declarar?' }).count() === 1, 'um resumo só, com o "Precisa declarar?"');
  ok(/Prazo de entrega|prazo de entrega/.test(await main.locator('.resumo-tela').innerText()), 'resumo com o prazo');
  for (const k of ['declarar', 'despesas', 'modelo', 'documentos']) { await main.locator('#irpf-aba-' + k).click(); await p.waitForTimeout(350); ok(await main.locator('#irpf-aba-' + k).getAttribute('aria-selected') === 'true' && await atual() === 'Declaração' && await p.evaluate(() => location.hash) === '#imposto', 'declaração: parte ' + k + ' sem sair da tela'); }
  await confere('declaracao');
  await modo('Ações e DARF'); ok(await atual() === 'Ações e DARF', 'modo ações');
  ok(await main.locator('.acoes-embutidas button', { hasText: 'Importar negociações' }).count() === 1 && await main.locator('.acoes-embutidas button', { hasText: 'Nova operação' }).count() === 1 && await main.locator('#ir-arquivo').count() === 1, 'ações: importar e lançar continuam');
  ok(await main.locator('.resumo-tela').count() === 1, 'ações: um resumo só');
  // Compra e venda com lucro e mais de R$ 20 mil vendidos: DARF a pagar.
  const hoje = new Date(), d1 = new Date(hoje), d2 = new Date(hoje); d1.setDate(d1.getDate() - 70); d2.setDate(d2.getDate() - 35);
  for (const [d, lado, preco] of [[iso(d1), 'C', '30,00'], [iso(d2), 'V', '60,00']]) {
    await main.locator('.acoes-embutidas button', { hasText: 'Nova operação' }).click(); const dl = p.locator('dialog[open]');
    await dl.locator('input[name=date]').fill(d); await dl.locator('select[name=side]').selectOption(lado); await dl.locator('input[name=ticker]').fill('PETR4'); await dl.locator('input[name=qty]').fill('1000'); await dl.locator('input[name=price]').fill(preco);
    await dl.getByRole('button', { name: 'Salvar operação' }).click(); await p.waitForTimeout(500);
    ok(await atual() === 'Ações e DARF' && await p.evaluate(() => location.hash) === '#imposto', `operação ${lado} salva sem trocar de modo`);
  }
  const topo = await main.locator('.resumo-tela').innerText();
  ok(/DARF a pagar/i.test(topo) && /R\$\s?4\.4\d\d,\d\d/.test(topo) && /Declaração de \d{4}: .*prazo/.test(topo), 'resumo: DARF pendente (cerca de R$ 4.500) e declaração juntos');
  ok(await main.locator('.resumo-tela').count() === 1, 'ações com operações: um resumo só');
  ok(await main.locator('.acoes-embutidas #ir-ano').count() === 1, 'ações: escolha do ano continua');
  const anos = await main.locator('#ir-ano option').allInnerTexts();
  if (anos.length > 1) { await main.locator('#ir-ano').selectOption(anos.at(-1)); await p.waitForTimeout(400); ok(await atual() === 'Ações e DARF', 'trocar o ano não troca o modo'); }
  await confere('acoes');
  await vai('visao'); await vai('imposto', {});
  ok(await atual() === 'Ações e DARF', 'com DARF pendente, abre em Ações e DARF');
  await vai('imposto', { modo: 'declaracao', parte: 'documentos' }); ok(await atual() === 'Declaração' && await main.locator('#irpf-aba-documentos').getAttribute('aria-selected') === 'true', 'abre direto na parte pedida');
  for (const [k, t] of [['irpf', 'Declaração do IR'], ['impostos', 'IR das ações']]) { await vai(k); ok(await titulo() === t, `rota antiga #${k} abre`); }
  await b.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log(`OK${process.env.CELULAR ? ' (celular)' : ''}: ${FIM}`);
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
