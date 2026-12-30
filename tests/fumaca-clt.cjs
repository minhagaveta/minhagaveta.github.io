// Fumaça da tela "Salário, férias, 13º e rescisão": abas, cálculos, botão do planejamento e cartões em Ferramentas.
// Uso: CHROME=/tmp/chromium node tests/fumaca-clt.cjs [pasta-de-imagens|-]   (CELULAR=1 para tela de celular)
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
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' })); // moedas (Visão geral e Cotações) sem rede
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); } catch {} });
  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const c of await p.locator('form input[type=checkbox]').all()) await c.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor(); await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
  const foto = async n => shots && p.screenshot({ path: path.join(shots, `clt-${n}.png`), fullPage: true });
  const main = p.locator('main'), semLixo = async () => assert.ok(!/undefined|NaN|null|\[object/.test(await main.innerText()), 'sem lixo na tela');

  // Ferramentas: os três cartões abrem a aba certa.
  await p.evaluate(() => { location.hash = 'ferramentas'; }); await p.waitForTimeout(400);
  const cartao = n => main.locator('article.metodo', { has: p.getByRole('heading', { name: n, exact: true }) });
  await cartao('Férias e 13º').getByRole('button', { name: 'Abrir' }).click(); await p.waitForTimeout(400);
  assert.equal(await main.locator('h1').first().innerText(), 'Salário, férias, 13º e rescisão');
  assert.equal(await main.getByRole('tab', { name: 'Férias' }).getAttribute('aria-selected'), 'true');
  await p.evaluate(() => { location.hash = 'ferramentas'; }); await p.waitForTimeout(400);
  await cartao('Salário líquido').getByRole('button', { name: 'Abrir' }).click(); await p.waitForTimeout(400);
  assert.equal(await main.getByRole('tab', { name: 'Salário líquido' }).getAttribute('aria-selected'), 'true');

  // Salário líquido: R$ 7.000 com 2 dependentes → INSS 781,51, IR 650,47, líquido 5.568,02.
  await main.getByText(/Digite o salário bruto/).waitFor();
  await p.locator('#clt-bruto').fill('7.000,00'); await p.locator('#clt-dep').fill('2');
  await main.getByText(/líquido fica em torno de R\$\s?5\.568,02/).waitFor();
  await main.getByText(/tirou R\$\s?46,61 do seu imposto/).waitFor();
  await p.locator('#clt-bruto').fill('5.000,00'); await p.locator('#clt-dep').fill('0');
  await main.getByText(/líquido fica em torno de R\$\s?4\.498,49/).waitFor(); await main.getByText(/redução da Lei 15\.270\/2025 cobre todo o imposto/).waitFor();
  await p.locator('#clt-bruto').fill('abc'); await main.getByText(/Confira o salário bruto/).waitFor(); await p.locator('#clt-bruto').fill('3.000,00');
  await main.getByText(/líquido fica em torno de R\$\s?2\.751,40/).waitFor();
  await p.getByText('Desconto de vale-transporte').click(); await main.getByText(/líquido fica em torno de R\$\s?2\.571,40/).waitFor();
  await p.getByText('Desconto de vale-transporte').click();
  await main.getByText('Teve horas extras? (opcional)').click(); await p.locator('#clt-he50').fill('10'); await main.getByText(/Horas extras/).first().waitFor();
  await semLixo(); await foto('salario');
  // Usar no planejamento: confirma e grava a renda.
  await main.getByRole('button', { name: 'Usar este salário no planejamento do mês' }).click();
  await p.locator('dialog[open]').getByRole('button', { name: 'Usar este valor' }).click(); await p.waitForTimeout(500);
  await main.getByText('Este já é o valor usado como renda no planejamento do mês.').waitFor();
  const renda = await p.evaluate(() => import('./js/app.js').then(m => m.app.state.plan.income)); assert.ok(renda > 275140, 'renda gravada com as horas extras: ' + renda);
  const lembrado = await p.evaluate(() => import('./js/app.js').then(m => m.app.state.clt)); assert.equal(lembrado.salario, 300000); assert.equal(lembrado.he50, undefined);

  // Férias: R$ 3.000, vende 10 dias e adianta o 13º → 5.284,31.
  await main.getByRole('tab', { name: 'Férias' }).click();
  assert.equal(await p.locator('#clt-f-sal').inputValue(), '3.000,00', 'salário lembrado entre as abas');
  await p.getByText('Vender 10 dias (abono pecuniário)').click(); assert.equal(await p.locator('#clt-f-dias').inputValue(), '20');
  await p.getByText('Receber a 1ª parcela do 13º junto com as férias').click();
  await main.getByText(/As férias rendem cerca de R\$\s?5\.284,31/).waitFor();
  await p.locator('#clt-f-dias').fill('25'); await main.getByText(/os dias de descanso \(de 5 a 20/).waitFor(); await p.locator('#clt-f-dias').fill('20');
  await semLixo(); await foto('ferias');

  // 13º: R$ 5.000 por 12 meses → 1ª 2.500,00 e 2ª 1.974,71.
  await main.getByRole('tab', { name: '13º salário' }).click();
  await p.locator('#clt-d-sal').fill('5.000,00'); await main.getByText('R$ 1.974,71', { exact: false }).first().waitFor(); await main.getByText('R$ 2.500,00', { exact: false }).first().waitFor();
  await p.locator('#clt-d-meses').fill('13'); await main.getByText(/os meses trabalhados/).waitFor(); await p.locator('#clt-d-meses').fill('12');
  await semLixo(); await foto('decimo');

  // Rescisão sem justa causa: 10/03/2022 a 20/08/2026, R$ 4.000, FGTS 15.000, 1 período vencido.
  await main.getByRole('tab', { name: 'Rescisão' }).click();
  await main.getByText(/Preencha as datas/).waitFor();
  await p.locator('#clt-r-adm').fill('2022-03-10'); await p.locator('#clt-r-sai').fill('2026-08-20'); await p.locator('#clt-r-sal').fill('4.000,00');
  await p.locator('#clt-r-fgts').fill('15.000,00'); await p.locator('#clt-r-venc').selectOption('1');
  await main.getByText(/Aviso prévio indenizado \(42 dias\)/).waitFor(); await main.getByText(/13º salário proporcional \(9\/12\)/).waitFor();
  await main.getByText(/Multa de 40%/).waitFor(); await main.getByText(/Pode sacar: o saldo todo e a multa/).waitFor(); await main.getByText(/1º pedido: ter recebido salário/).waitFor();
  const liq = (1971111 - 46429) / 100; await main.getByText(new RegExp('cerca de R\\$\\s?' + liq.toLocaleString('pt-BR', { minimumFractionDigits: 2 }).replace(/\./g, '\\.'))).first().waitFor();
  await semLixo(); await foto('rescisao');
  await main.getByText('Acordo entre você e a empresa (art. 484-A da CLT)').click(); await main.getByText(/metade no acordo/).waitFor(); await main.getByText(/Pode sacar até 80%/).waitFor(); await main.getByText(/No acordo entre as partes não há seguro-desemprego/).waitFor();
  await main.getByText('Pedido de demissão (você pediu para sair)').click(); await main.getByText('Não vou cumprir (a empresa pode descontar)').click(); await main.getByText('Aviso prévio não cumprido (30 dias)').waitFor();
  await main.getByText('Demissão por justa causa').click(); await main.getByText('Na justa causa não há aviso prévio.').waitFor(); assert.equal(await main.getByText(/13º salário proporcional/).count(), 0);
  await p.locator('#clt-r-sai').fill('2020-01-01'); await main.getByText('A data de saída vem antes da admissão.').waitFor();
  await semLixo(); await foto('rescisao-justa');

  await b.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK: quatro abas, cálculos, planejamento e Ferramentas, sem erros no console.');
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
