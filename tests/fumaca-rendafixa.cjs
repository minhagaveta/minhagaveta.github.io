// Fumaça da tela Renda fixa e CDI: abas, cálculos e as duas situações do Banco Central (sem rede e com resposta simulada).
// Uso: CHROME=/tmp/chromium node tests/fumaca-rendafixa.cjs [pasta-de-imagens|-]   (CELULAR=1 para tela de celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '', PW = 'uma frase bem longa 1';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
const iso = d => d.toISOString().slice(0, 10), br = s => s.split('-').reverse().join('/'), mais = n => iso(new Date(Date.now() + n * 864e5));
// Respostas simuladas do SGS: Selic 15%, CDI 14,9%, IPCA 12m 5%, CDI diário fixo e IPCA mensal fixo.
const SGS = n => { if (n === '432') return [{ data: '10/12/2026', valor: '15.00' }]; if (n === '4389') return [{ data: '28/12/2026', valor: '14.90' }]; if (n === '13522') return [{ data: '01/11/2026', valor: '5.00' }];
  if (n === '12') return Array.from({ length: 200 }, (_, i) => ({ data: br(mais(-400 + i * 2)), valor: '0.055000' })); if (n === '433') return Array.from({ length: 12 }, (_, i) => ({ data: `01/${String(i + 1).padStart(2, '0')}/2026`, valor: '0.40' })); return []; };

async function rodada(br0, simula) {
  const errs = [], c = await br0.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  // Sem rede, o próprio navegador registra "Failed to load resource" para api.bcb.gov.br: isso é esperado e não é erro do app.
  p.on('console', m => { if (m.type() === 'error' && !(/Failed to load resource/.test(m.text()) && /api\.bcb\.gov\.br/.test(m.location()?.url || ''))) errs.push('console: ' + m.text()); });
  const pedidos = [];
  await p.route('https://api.bcb.gov.br/**', r => { pedidos.push(r.request().url()); if (!simula) return r.abort('internetdisconnected'); r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(SGS(/sgs\.(\d+)/.exec(r.request().url())[1])) }); });
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' })); // moedas (Visão geral e Cotações) sem rede
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); } catch {} });
  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const c of await p.locator('form input[type=checkbox]').all()) await c.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor(); await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
  const nome = simula ? 'simulado' : 'sem-rede', foto = async n => shots && p.screenshot({ path: path.join(shots, `${nome}-${n}.png`), fullPage: true });

  // Um investimento que vence em 10 dias: aparece no aviso da Visão geral e no calendário.
  await p.evaluate(() => { location.hash = 'carteira'; }); await p.waitForTimeout(400);
  await p.getByRole('button', { name: 'Adicionar investimento' }).first().click();
  const dlg = p.locator('dialog[open]'); await dlg.getByLabel('Nome').fill('CDB Banco Teste'); await dlg.getByLabel('Valor atual').fill('5.000,00'); await dlg.getByLabel('Vencimento').fill(mais(10)); await dlg.getByLabel('Emissão').fill(mais(-300));
  await dlg.getByRole('button', { name: 'Adicionar' }).click(); await p.waitForTimeout(400);
  await p.evaluate(() => { location.hash = 'visao'; }); await p.waitForTimeout(400);
  await p.getByText(/CDB Banco Teste vence em/).waitFor();

  await p.evaluate(() => { location.hash = 'rendafixa'; }); await p.waitForTimeout(simula ? 1200 : 900);
  const main = p.locator('main');
  if (simula) { await main.getByText('15%', { exact: true }).first().waitFor(); assert.ok(pedidos.filter(u => u.includes('/ultimos/1')).length === 3, 'três séries buscadas'); await main.getByText(/Buscadas no Banco Central/).waitFor(); }
  else await main.getByText(/Não consegui falar com o Banco Central/).waitFor();
  // Comparador
  assert.equal(await main.getByRole('tab', { name: 'Comparar' }).getAttribute('aria-selected'), 'true');
  await p.locator('#rf-valor').fill('20.000,00'); await p.locator('#rf-dias').fill('730');
  await main.getByText(/Em 730 dias, com R\$\s?20\.000,00/).waitFor();
  assert.equal(await main.locator('.rf-item').count(), 6, 'seis produtos');
  const txt = await main.innerText(); assert.ok(!/falsefalse|undefined|NaN/.test(txt), 'sem lixo na tela'); assert.ok(/Equivale a um CDB de 100% do CDI/.test(txt), 'CDB de 100% equivale a 100%');
  await main.getByRole('button', { name: '1 mês' }).click(); assert.equal(await p.locator('#rf-dias').inputValue(), '30'); await p.locator('#rf-dias').fill('20'); await main.getByText(/Prazo menor que 30 dias/).waitFor();
  await p.locator('#rf-dias').fill('365'); await p.locator('#rf-emitida').fill('2027-01-01'); await main.getByText(/5% de IR na fonte \(Lei 15\.588\/2026\)\. Coberta/).waitFor(); await main.getByText(/emissão em 01\/01\/2027: 5% de IR \(Lei 15\.588\)/).waitFor(); await p.locator('#rf-emitida').fill('2026-12-31'); await main.getByText(/isenta de IR \(aplicado até 31\/12\/2026\)\. Coberta/).waitFor(); await main.getByRole('button', { name: /Vou aplicar agora/ }).click(); assert.equal(await p.locator('#rf-emitida').inputValue(), ''); await main.getByText(/aplicação hoje/).waitFor();
  await p.locator('#rf-cdb').fill('abc'); await main.getByText(/Confira a % do CDI do CDB/).waitFor(); await p.locator('#rf-cdb').fill('110');
  await foto('comparar');
  // Marcação a mercado
  await main.getByRole('tab', { name: 'Sobe e desce do preço' }).click();
  await main.getByText(/a perda só existe se vender antes/).waitFor();
  await p.locator('#rf-face').fill('1.000,00'); await p.locator('#rf-mtaxa').fill('10'); await p.locator('#rf-anos').fill('2'); await p.locator('#rf-delta').fill('1');
  await main.getByText(/vale\s+R\$\s?826,45/).waitFor(); await main.getByText('-1,8%', { exact: false }).first().waitFor().catch(async () => main.getByText(/-1,79%/).first().waitFor());
  await foto('mercado');
  // Ganhei do CDI?
  await main.getByRole('tab', { name: 'Ganhei do CDI?' }).click();
  await p.locator('#rf-ativo').selectOption({ label: 'CDB Banco Teste: R$ 5.000,00' }); assert.equal(await p.locator('#rf-atual').inputValue(), '5.000,00'); assert.equal(await p.locator('#rf-data').inputValue(), mais(-300));
  await p.locator('#rf-aplicado').fill('4.500,00'); await main.getByRole('button', { name: 'Comparar' }).click();
  await main.getByText(/rendeu 11,11%/).first().waitFor();
  const g = await main.innerText();
  if (simula) { assert.ok(!/estimativa com a taxa de hoje/.test(g), 'CDI real, não estimado'); assert.ok(/ganho real foi de/.test(g), 'ganho real com IPCA'); }
  else { assert.ok(/estimativa com a taxa de hoje/.test(g)); assert.ok(/ganho real acima da inflação ficou de fora/.test(g)); }
  await foto('cdi');
  // Vencimentos
  await main.getByRole('tab', { name: 'Vencimentos' }).click();
  await main.getByText('faltam 10 dias').waitFor(); await foto('venc');
  assert.ok(/Conteúdo educativo, não é recomendação de investimento\./.test(await main.innerText()));
  // Cartões da tela Ferramentas abrem a aba certa
  await p.evaluate(() => { location.hash = 'ferramentas'; }); await p.waitForTimeout(400);
  await p.locator('article', { hasText: 'Ganhei do CDI?' }).getByRole('button', { name: 'Abrir' }).click(); await p.waitForTimeout(400);
  assert.equal(await p.getByRole('tab', { name: 'Ganhei do CDI?' }).getAttribute('aria-selected'), 'true');
  assert.equal(await p.locator('#rf-aplicado').inputValue(), '4.500,00', 'últimas entradas guardadas');
  // Voltar à tela não busca de novo no mesmo dia (com sucesso) e não entra em laço.
  const antes = pedidos.length; await p.evaluate(() => { location.hash = 'visao'; }); await p.waitForTimeout(200); await p.evaluate(() => { location.hash = 'rendafixa'; }); await p.waitForTimeout(800);
  if (simula) assert.equal(pedidos.length, antes, 'uma busca por dia');
  else assert.ok(pedidos.length - antes <= 3, 'sem laço de tentativas');
  await c.close();
  return errs;
}
let url;
(async () => {
  await new Promise(k => srv.listen(0, k)); url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' });
  const errs = [...await rodada(b, false), ...await rodada(b, true)];
  await b.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK: abas, cálculos, sem rede e com Banco Central simulado, sem erros no console.');
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
