// Teste de fumaça da tela Cartões e parcelas: importa uma fatura com parcelas, configura o cartão e usa cada aba.
// Uso: CHROME=/tmp/chromium node tests/fumaca-cartoes.cjs [pasta-de-imagens|-]   (CELULAR=1 para tela de celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '', PW = 'uma frase bem longa 1';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2', ofx: 'text/plain', csv: 'text/csv', xlsx: 'application/octet-stream' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
const ok = (c, m) => { if (!c) throw new Error('Falhou: ' + m); console.log('ok:', m); };
(async () => {
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, br = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), errs = [];
  const c = await br.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on('pageerror', e => errs.push('pageerror: ' + e.message)); p.on('console', m => m.type() === 'error' && errs.push('console: ' + m.text()));
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' })); // moedas (Visão geral e Cotações) sem rede
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); localStorage.setItem('gaveta-visao-mais', '1'); localStorage.setItem('gaveta-detalhes-abertos', '1'); localStorage.setItem('gaveta-sem-redirecionar', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); } catch {} });
  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const c of await p.locator('form input[type=checkbox]').all()) await c.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor();
  await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
  const foto = async n => { if (shots) await p.screenshot({ path: path.join(shots, n + '.png'), fullPage: true }); };
  const aba = async n => { await p.getByRole('tab', { name: n }).click(); await p.waitForTimeout(300); };
  const hoje = await p.evaluate(() => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); });
  const ym = hoje.slice(0, 7), amanha = await p.evaluate(h => new Date(Date.parse(h + 'T12:00:00Z') + 864e5).getUTCDate(), hoje);

  // 1. Fatura do Nubank com parcelas (mesmo formato do arquivo de exemplo), no mês atual
  const csv = `date,title,amount\n${ym}-02,MAGAZINE LUIZA PARC 03/10,150.00\n${ym}-03,AMAZON 2/6,50.00\n${ym}-04,Loja X - Parcela 3 de 10,89.90\n${ym}-05,Padaria 12/11,12.00\n${ym}-06,Mercado Central,80.00\n`;
  await p.evaluate(() => { location.hash = 'importar'; }); await p.waitForTimeout(400);
  await p.locator('#arquivo').setInputFiles({ name: 'fatura-nubank-parcelas.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) }); await p.waitForTimeout(600);
  await p.getByRole('button', { name: /^Importar \d/ }).first().click(); await p.waitForTimeout(600);

  // 2. Parcelas achadas
  await p.evaluate(() => { location.hash = 'cartoes'; }); await p.waitForTimeout(500);
  ok(await p.getByText('parcela 3 de 10').count() === 2, 'parcela 3 de 10 da fatura deste mês (Magazine Luiza e Loja X)');
  ok(await p.getByText('MAGAZINE LUIZA', { exact: true }).isVisible(), 'nome da compra sem o número da parcela');
  ok(await p.getByText('parcela 2 de 6').count() === 1, 'Amazon 2/6');
  ok(await p.getByText(/^Padaria/).count() === 0, 'Padaria 12/11 não é parcela');
  await p.getByRole('button', { name: 'Nova compra parcelada' }).click();
  await p.getByLabel('Descrição').fill('Geladeira'); await p.getByLabel('Valor de cada parcela').fill('250,00'); await p.getByLabel('Número de parcelas').fill('10');
  await p.getByRole('button', { name: 'Incluir' }).click(); await p.waitForTimeout(500);
  ok(await p.getByText('Geladeira').isVisible(), 'compra manual incluída');
  await foto('cartoes-parcelas');

  // 3. Configurar o cartão com fechamento amanhã
  await aba('Seus cartões');
  await p.getByRole('button', { name: /^Configurar/ }).first().click();
  await p.getByLabel('Dia do fechamento').fill(String(amanha)); await p.getByLabel('Dia do vencimento').fill(String(amanha > 21 ? amanha - 20 : amanha + 7)); await p.getByLabel('Limite total').fill('5.000,00');
  await p.getByRole('button', { name: 'Salvar' }).click(); await p.waitForTimeout(500);
  ok(await p.getByText(/Melhor dia de compra: dia/).first().isVisible(), 'melhor dia de compra');
  ok(await p.getByText(/Cai na fatura que vence em/).isVisible(), 'calculadora de fatura');
  await foto('cartoes-cartoes');
  await aba('Parcelas'); ok(await p.getByText(/do limite de R\$/).first().isVisible(), 'limite preso com o limite informado');

  // 4. À vista ou parcelado
  await aba('À vista ou parcelado');
  await p.getByLabel('Preço à vista').fill('900,00'); await p.getByLabel('Preço total parcelado').fill('1.000,00'); await p.getByLabel('Número de parcelas').fill('10');
  ok(await p.getByText(/sai mais barato|mesmo\./).first().isVisible(), 'veredito à vista ou parcelado');
  await foto('cartoes-avista');

  // 5. CET
  await aba('Custo real (CET)');
  await p.getByLabel('Valor do empréstimo').fill('10.000,00'); await p.getByLabel('Número de parcelas').fill('12'); await p.getByLabel('Valor de cada parcela').fill('1.000,00'); await p.getByLabel(/Tarifas, seguros/).fill('500,00');
  ok(await p.getByText(/^CET de .* ao mês/).isVisible(), 'CET calculado');
  await foto('cartoes-cet');

  // 6. Portabilidade e teto do rotativo
  await aba('Portabilidade');
  await p.getByLabel('Saldo devedor hoje').fill('10.000,00'); await p.getByLabel('Parcelas que faltam').fill('24'); await p.getByLabel('Juros atuais (% ao mês)').fill('3'); await p.getByLabel('Juros da proposta (% ao mês)').fill('1,8');
  await p.getByLabel('Valor que ficou sem pagar na fatura').fill('1.000,00');
  ok(await p.getByText(/Você economizaria/).isVisible(), 'economia da portabilidade');
  ok(await p.getByText(/não pode passar de R\$\s?2\.000,00/).isVisible(), 'teto do rotativo');
  await foto('cartoes-portabilidade');

  // 7. Aviso na Visão geral e atalhos na tela Ferramentas
  await p.evaluate(() => { location.hash = 'visao'; }); await p.waitForTimeout(500);
  ok(await p.getByText(/fecha amanhã/).isVisible(), 'aviso de fatura fechando');
  await foto('cartoes-visao');
  await p.evaluate(() => { location.hash = 'ferramentas'; }); await p.waitForTimeout(400);
  await p.locator('article', { hasText: 'À vista ou parcelado?' }).getByRole('button', { name: 'Abrir' }).click(); await p.waitForTimeout(400);
  ok(await p.getByRole('tab', { name: 'À vista ou parcelado' }).getAttribute('aria-selected') === 'true', 'Ferramentas abre a aba certa');
  ok(await p.getByLabel('Preço à vista').inputValue() === '900,00', 'calculadora lembra o que foi digitado');

  // 8. Tela resumida: sem a chave dos testes, cada aba abre com o resumo (nas calculadoras, o formulário) e o "Ver detalhes" fechado.
  await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); for (const k of Object.keys(localStorage)) if (k.startsWith('gaveta-det-')) localStorage.removeItem(k); });
  const main = p.locator('main'), fechados = async () => (await main.locator('details.ver-detalhes').evaluateAll(ds => ds.map(d => d.open))).every(x => !x);
  const rot = () => main.locator('.resumo-tela .resumo-rot').textContent();
  await p.evaluate(() => { location.hash = 'visao'; }); await p.waitForTimeout(400); await p.evaluate(() => { location.hash = 'cartoes'; }); await p.waitForTimeout(500);
  await aba('Parcelas'); ok(/^Parcelas na fatura de/.test(await rot()) && await fechados(), 'Parcelas: resumo no topo e "Ver detalhes" fechado');
  ok(!await main.getByRole('heading', { name: 'Já comprometido nas próximas faturas' }).isVisible() && await main.getByRole('heading', { name: 'Compras parceladas' }).isVisible(), 'Parcelas: as compras à vista, os 12 meses recolhidos');
  await aba('Seus cartões'); ok(await rot() === 'Vencimento da próxima fatura' && await fechados(), 'Seus cartões: próxima fatura no topo e "Ver detalhes" fechado');
  ok(!await main.getByText(/Cai na fatura que vence em/).isVisible(), 'Seus cartões: calculadora recolhida');
  await aba('Custo real (CET)'); ok(await main.locator('.resumo-tela').count() === 0 && await main.getByLabel('Valor do empréstimo').isVisible() && await fechados(), 'CET: o formulário à vista e a explicação recolhida');
  await foto('cartoes-resumo');

  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(async e => { console.error(e); process.exit(1); });
