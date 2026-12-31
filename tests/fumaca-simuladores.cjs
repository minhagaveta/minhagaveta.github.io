// Fumaça da tela fundida "Simuladores": Renda fixa, Imóvel e compras e Independência numa tela, com o cálculo escolhido no topo.
// Confere cada modo, que cada função antiga continua lá (as abas de cada calculadora), as rotas antigas abrindo, sem rolagem para o lado e sem erros.
// Uso: CHROME=/tmp/chromium node tests/fumaca-simuladores.cjs [pasta-de-imagens|-]   (CELULAR=1 para tela de celular)
const NOME = 'simuladores', FIM = 'Simuladores com os três cálculos, todas as abas antigas, rotas antigas abrindo, sem erros no console.';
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
  await vai('simuladores');
  ok(await titulo() === 'Simuladores', 'tela abre');
  ok(JSON.stringify(await modos()) === JSON.stringify(['Renda fixa', 'Imóvel e compras', 'Independência']), 'três modos: ' + (await modos()).join(', '));
  ok(await atual() === 'Renda fixa', 'abre em Renda fixa');
  ok(await main.locator('.resumo-tela', { hasText: 'CDI hoje' }).count() === 1, 'resumo da renda fixa no topo');
  for (const k of ['comparar', 'mercado', 'cdi', 'venc']) { await main.locator('#rf-aba-' + k).click(); await p.waitForTimeout(250); ok(await main.locator('#rf-aba-' + k).getAttribute('aria-selected') === 'true' && await atual() === 'Renda fixa', 'renda fixa: aba ' + k); }
  ok(await p.evaluate(() => location.hash) === '#simuladores', 'trocar a aba não sai da tela');
  await confere('rendafixa');
  await modo('Imóvel e compras'); ok(await atual() === 'Imóvel e compras', 'modo imóvel');
  for (const k of ['sacprice', 'alugar', 'consorcio', 'carro', 'horas']) { await main.locator('#im-aba-' + k).click(); await p.waitForTimeout(250); ok(await main.locator('#im-aba-' + k).getAttribute('aria-selected') === 'true' && await main.locator('.im-corpo .resumo-tela, .im-corpo form, .im-corpo input').count() > 0, 'imóvel: ' + k); }
  ok(await main.getByText('Simulação educativa com premissas constantes').count() >= 1, 'imóvel: aviso educativo');
  await confere('imovel');
  await modo('Independência'); ok(await atual() === 'Independência', 'modo independência');
  ok(await main.locator('#fire-gasto').count() === 1 && await main.locator('#fire-taxa').count() === 1 && await main.locator('#fire-aporte').count() === 1, 'independência: premissas');
  ok(await main.locator('.acoes-embutidas button', { hasText: 'Patrimônio' }).count() === 1 && await main.locator('.acoes-embutidas button', { hasText: 'Todas as ferramentas' }).count() === 1, 'independência: botões do título continuam');
  await main.locator('#fire-gasto').fill('8.000,00'); await main.locator('#fire-gasto').dispatchEvent('change'); await p.waitForTimeout(400);
  ok(await main.locator('.resumo-tela', { hasText: 'Falta para a independência' }).count() === 1, 'independência: resumo calculado');
  await confere('independencia');
  await vai('simuladores', { modo: 'imovel', aba: 'consorcio' }); ok(await atual() === 'Imóvel e compras' && await main.locator('#im-aba-consorcio').getAttribute('aria-selected') === 'true', 'abre direto no modo e na aba pedidos');
  // As telas antigas continuam abrindo pelo endereço.
  for (const [k, t] of [['rendafixa', 'Renda fixa e CDI'], ['imovel', 'Imóvel, carro e grandes compras'], ['independencia', 'Independência financeira']]) { await vai(k); ok(await titulo() === t, `rota antiga #${k} abre`); }
  await b.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log(`OK${process.env.CELULAR ? ' (celular)' : ''}: ${FIM}`);
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
