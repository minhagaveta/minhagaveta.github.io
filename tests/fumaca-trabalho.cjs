// Fumaça da tela fundida "Trabalho e renda": CLT e holerite, Se eu perder o emprego e Autônomo e MEI numa tela.
// Confere os modos pelo perfil de funções (quem não escolheu vê todos), cada função antiga (as abas da CLT, a pista de pouso,
// as abas do autônomo), que os botões que levavam a outra tela antiga trocam só o modo, as rotas antigas abrindo, sem rolagem para o lado e sem erros.
// Uso: CHROME=/tmp/chromium node tests/fumaca-trabalho.cjs [pasta-de-imagens|-]   (CELULAR=1 para tela de celular)
const NOME = 'trabalho', FIM = 'Trabalho e renda com CLT, pista de pouso e autônomo, modos pelo perfil, rotas antigas abrindo, sem erros no console.';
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
  const perfil = tem => p.evaluate(tem => import('./js/app.js').then(m => { m.app.state.funcoes = tem ? { resp: '2026-12-31', todas: false, tem: { clt: false, autonomo: false, inss: false, investe: false, casal: false, filhos: false, aluguel: false, plano: false, carro: false, ...tem } } : { resp: '', todas: false, tem: {} }; m.app.salvar(); }), tem);
  await vai('trabalho');
  ok(await titulo() === 'Trabalho e renda', 'tela abre');
  const TODOS = ['CLT e holerite', 'Se eu perder o emprego', 'Autônomo e MEI'];
  ok(JSON.stringify(await modos()) === JSON.stringify(TODOS), 'quem não escolheu vê os três modos: ' + (await modos()).join(', '));
  ok(await atual() === 'CLT e holerite', 'abre em CLT e holerite');
  // Perfil de funções: escolhe o modo inicial e quais modos aparecem.
  await perfil({ autonomo: true }); await vai('visao'); await vai('trabalho', {});
  const soAut = await main.locator('nav.modos').count() ? await modos() : [await titulo()];
  ok(!soAut.includes('CLT e holerite') && await main.locator('#au-aba-seguro, .au, button:has-text("Começar")').count() > 0, 'perfil autônomo: abre em Autônomo e MEI, sem CLT (' + soAut.join(', ') + ')');
  await perfil({ clt: true }); await vai('visao'); await vai('trabalho', {});
  ok(JSON.stringify(await modos()) === JSON.stringify(['CLT e holerite', 'Se eu perder o emprego']) && await atual() === 'CLT e holerite', 'perfil CLT: CLT e pista de pouso, abre na CLT');
  await vai('trabalho', { modo: 'autonomo' }); ok(await atual() === 'Autônomo e MEI' && (await modos()).length === 3, 'o modo pedido aparece mesmo fora do perfil');
  await perfil({ inss: true }); await vai('trabalho', {}); ok(JSON.stringify(await modos()) === JSON.stringify(TODOS), 'perfil sem trabalho marcado: os três modos');
  await perfil(null); await vai('trabalho', {});
  // CLT: as cinco calculadoras, sem sair da tela.
  for (const k of ['salario', 'holerite', 'ferias', 'decimo', 'rescisao']) { await main.locator('#clt-aba-' + k).click(); await p.waitForTimeout(300); ok(await main.locator('#clt-aba-' + k).getAttribute('aria-selected') === 'true' && await atual() === 'CLT e holerite', 'CLT: ' + k); }
  ok(await main.locator('#clt-r-sal').count() === 1, 'CLT: rescisão com os campos');
  await confere('clt');
  await main.locator('#clt-r-sal').fill('4.000,00'); await main.locator('#clt-r-sal').dispatchEvent('input'); await main.locator('#clt-r-adm').fill('2020-01-10'); await main.locator('#clt-r-adm').dispatchEvent('change'); await p.waitForTimeout(400);
  await main.locator('#clt-r-pouso').click(); await p.waitForTimeout(600);
  ok(await atual() === 'Se eu perder o emprego' && await p.evaluate(() => location.hash) === '#trabalho', '"Quanto tempo isso me sustenta?" troca só o modo');
  ok(await main.locator('#po-tipo').count() === 1 && await main.locator('#po-sal').count() === 1 && await main.locator('#po-adm').inputValue() === '2020-01-10', 'pista de pouso com os dados da rescisão');
  ok(await main.locator('.resumo-tela, #po-frase, .po-resumo').count() > 0 || await main.getByText(/Digite quanto você gasta/).count() > 0, 'pista de pouso: resultado ou pedido do gasto');
  ok(await main.getByText('E se eu cortar o não essencial?').count() === 1, 'pista de pouso: modo crise continua');
  await confere('pouso');
  // Autônomo e MEI: primeira vez, perfil e as três abas.
  await modo('Autônomo e MEI'); ok(await atual() === 'Autônomo e MEI', 'modo autônomo');
  if (await main.getByRole('button', { name: 'Começar' }).count()) {
    await main.getByRole('button', { name: 'Começar' }).click(); const dl = p.locator('dialog[open]');
    await dl.locator('input[name=pf]').check(); await dl.getByRole('button', { name: 'Continuar' }).click(); await p.waitForTimeout(700); await fecha();
    ok(await atual() === 'Autônomo e MEI' && await p.evaluate(() => location.hash) === '#trabalho', 'depois do "O que serve para você", continua na tela');
  }
  for (const k of ['seguro', 'mei', 'carne']) { await main.locator('#au-aba-' + k).click(); await p.waitForTimeout(500); await fecha(); ok(await main.locator('#au-aba-' + k).getAttribute('aria-selected') === 'true' && await atual() === 'Autônomo e MEI' && await p.evaluate(() => location.hash) === '#trabalho', 'autônomo: aba ' + k + ' sem sair da tela'); }
  ok(await main.locator('.acoes-embutidas button', { hasText: 'O que serve para mim' }).count() === 1, 'autônomo: botão do título continua');
  await confere('autonomo');
  for (const [k, t] of [['clt', 'Salário, férias, 13º e rescisão'], ['pouso', 'Se eu perder o emprego'], ['autonomo', 'Autônomo e MEI']]) { await vai(k); ok(await titulo() === t, `rota antiga #${k} abre`); }
  await b.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log(`OK${process.env.CELULAR ? ' (celular)' : ''}: ${FIM}`);
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
