// Fumaça da tela Imóvel, carro e grandes compras: as cinco abas, cálculos conhecidos, erros de digitação e os cartões da tela Ferramentas.
// Uso: CHROME=/tmp/chromium node tests/fumaca-imovel.cjs [pasta-de-imagens|-]   (CELULAR=1 para tela de celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '', PW = 'uma frase bem longa 1';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });

(async () => {
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, b = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), errs = [];
  const c = await b.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  // Sem rede: o navegador registra "Failed to load resource" para api.bcb.gov.br. É esperado (o app usa os valores guardados).
  p.on('console', m => { if (m.type() === 'error' && !(/Failed to load resource/.test(m.text()) && /api\.bcb\.gov\.br/.test(m.location()?.url || ''))) errs.push('console: ' + m.text()); });
  await p.route('https://api.bcb.gov.br/**', r => r.abort('internetdisconnected'));
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' })); // moedas (Visão geral e Cotações) sem rede
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); localStorage.setItem('gaveta-visao-mais', '1'); localStorage.setItem('gaveta-detalhes-abertos', '1'); localStorage.setItem('gaveta-sem-redirecionar', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); } catch {} });
  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const c of await p.locator('form input[type=checkbox]').all()) await c.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor(); await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
  const foto = async n => shots && p.screenshot({ path: path.join(shots, `${process.env.CELULAR ? 'cel-' : ''}${n}.png`), fullPage: true });
  const main = p.locator('main'), limpo = async () => assert.ok(!/undefined|NaN|Infinity|\[object/.test(await main.innerText()), 'sem lixo na tela');

  await p.evaluate(() => { location.hash = 'imovel'; }); await p.waitForTimeout(700);
  assert.equal(await main.getByRole('tab', { name: 'SAC ou Price' }).getAttribute('aria-selected'), 'true');
  await main.getByText('Simulação educativa com premissas constantes. Confira as condições reais com o banco.').waitFor();
  await foto('sacprice-padrao');
  // R$ 100.000 a 1% ao mês (12,682503% ao ano) em 12 meses: Price de R$ 8.884,88; SAC começa em R$ 9.333,33.
  await p.locator('#im-valor').fill('100.000,00'); await p.locator('#im-entrada').fill(''); await p.locator('#im-juros').fill('12,682503'); await p.locator('#im-prazo').fill('12');
  await main.getByText('Seguros e taxa mensal (opcional)').click(); await p.locator('#im-adm').fill('');
  await main.getByText(/8\.884,88/).first().waitFor(); await main.getByText(/9\.333,33/).first().waitFor(); await main.getByText(/equivalem a 1% ao mês/).waitFor();
  // Pagamento extra
  await main.getByLabel('Valor extra (R$)').fill('20.000,00'); await p.locator('#im-xmes').fill('3');
  await main.getByText(/Pagando R\$\s?20\.000,00 a mais no 3º mês/).waitFor(); await main.getByText('Termina antes').first().waitFor();
  await main.getByText('Reduzir a parcela (o prazo fica igual)').click(); await main.getByText('Parcela depois do extra').first().waitFor();
  await main.getByText('Todo mês, a partir desse mês').click(); await main.getByText(/a mais todo mês a partir do 3º mês/).waitFor();
  await limpo();
  // Erro de digitação não quebra a tela
  await p.locator('#im-juros').fill('abc'); await main.getByText(/Confira: juros ao ano/).waitFor(); await p.locator('#im-juros').fill('11,5'); await p.locator('#im-valor').fill('400.000,00'); await p.locator('#im-entrada').fill('80.000,00'); await p.locator('#im-prazo').fill('360');
  await main.getByLabel('Valor extra (R$)').fill('');
  await main.getByText('Ver em tabela').first().click(); await main.getByText('1º ano').first().waitFor();
  await foto('sacprice');
  // Alugar ou comprar (usa os mesmos dados do imóvel)
  await main.getByRole('tab', { name: 'Alugar ou comprar' }).click();
  assert.equal(await p.locator('#im-valor').inputValue(), '400.000,00', 'dados do imóvel compartilhados');
  await main.getByText(/Em 10 anos, com essas premissas, .* termina com R\$/).waitFor();
  await p.locator('#im-valoriz').fill('12'); await main.getByText(/comprar termina com/).waitFor();
  await p.locator('#im-valoriz').fill('-2'); await main.getByText(/alugar e investir termina com/).waitFor();
  await p.locator('#im-valoriz').fill('5'); await main.getByText('Financiar pelo SAC (parcela cai)').click(); await main.getByText(/Primeira parcela do financiamento/).waitFor();
  await limpo(); await foto('alugar');
  // Consórcio
  await main.getByRole('tab', { name: 'Consórcio' }).click();
  await main.getByText('no 40º mês').waitFor(); await main.getByText('R$ 1.200,00', { exact: true }).first().waitFor();
  await p.locator('#im-lance').fill('12.000,00'); await main.getByText(/depois do lance: R\$\s?900,00/).waitFor();
  await p.locator('#im-contemplacao').fill('90'); await main.getByText(/precisa estar dentro do prazo/).waitFor(); await p.locator('#im-contemplacao').fill('40');
  await limpo(); await foto('consorcio');
  // Carro ou aplicativo
  await main.getByRole('tab', { name: 'Carro ou aplicativo' }).click();
  await main.getByText(/Ponto de equilíbrio: rodando mais de/).waitFor();
  await main.getByText('Por um valor mensal que eu informo').click(); await main.getByLabel('Ou o gasto por mês com corridas (R$)').fill('500,00'); await main.getByText(/o carro próprio sai|o aplicativo sai/).waitFor();
  await limpo(); await foto('carro');
  // Horas de trabalho
  await main.getByRole('tab', { name: 'Horas de trabalho' }).click();
  await p.locator('#im-hpreco').fill('1.000,00'); await p.locator('#im-salario').fill('3.520,00'); await p.locator('#im-hhoras').fill('176');
  await main.getByText('Isso custa 50 horas de trabalho, cerca de 6,3 dias de trabalho.').waitFor(); await main.getByText('R$ 20,00', { exact: true }).waitFor();
  await limpo(); await foto('horas');
  { // Tela enxuta: sem a chave que abre tudo, o resumo aparece no topo e o "Ver detalhes" começa fechado.
    const assert = require('assert'), vai = async t => { await p.evaluate(t => { location.hash = t; }, t); await p.waitForTimeout(500); };
    await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); for (const k of Object.keys(localStorage)) if (k.startsWith('gaveta-det-')) localStorage.removeItem(k); });
    await vai('legal'); await vai('imovel');
    await p.locator('main .resumo-tela').first().waitFor();
    assert.ok(/Custa em trabalho.*50 horas/.test(await p.locator('main .resumo-tela').first().textContent()), 'o que fica no topo');
    assert.ok(await p.locator('main details.ver-detalhes').count() > 0, 'tem Ver detalhes'); assert.equal(await p.locator('main details.ver-detalhes[open]').count(), 0, 'Ver detalhes começa fechado');
    await p.evaluate(() => localStorage.setItem('gaveta-detalhes-abertos', '1')); await vai('legal'); await vai('imovel');
  }
  // Cartões da tela Ferramentas abrem a aba certa, com as últimas entradas guardadas.
  await p.waitForTimeout(1500);
  for (const [nome, abaNome] of [['Carro próprio ou aplicativo?', 'Carro ou aplicativo'], ['Financiamento SAC ou Price', 'SAC ou Price'], ['Quantas horas de trabalho isso custa?', 'Horas de trabalho']]) {
    await p.evaluate(() => { location.hash = 'ferramentas'; }); await p.waitForTimeout(400);
    await p.locator('article', { hasText: nome }).getByRole('button', { name: 'Abrir' }).click(); await p.waitForTimeout(400);
    assert.equal(await p.getByRole('tab', { name: abaNome }).getAttribute('aria-selected'), 'true', nome);
  }
  assert.equal(await p.locator('#im-hpreco').inputValue(), '1.000,00', 'últimas entradas guardadas');
  await c.close(); await b.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK: cinco abas, cálculos, erros de digitação e Ferramentas, sem erros no console.');
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
