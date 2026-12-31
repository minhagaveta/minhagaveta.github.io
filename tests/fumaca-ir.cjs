// Teste de fumaça do IR das ações: importa exemplos/negociacao-b3-exemplo.csv pela tela e confere a tabela. Uso: CHROME=/tmp/chromium node tests/fumaca-ir.cjs [pasta-de-imagens|-]
// Teste de fumaça: abre o app no modo local, com dados fictícios, visita as telas pedidas e falha se houver erro no console.
// Uso: CHROME=/tmp/chromium node tests/fumaca.cjs [pasta-de-imagens|-] tela1 tela2 ...   (sem telas: visita todas do menu)
// Opção: CELULAR=1 usa tela de celular.
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '', telas = process.argv.slice(3), PW = 'uma frase bem longa 1';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2', ofx: 'text/plain', csv: 'text/csv', xlsx: 'application/octet-stream' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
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
  // IR das ações: importa a planilha de exemplo pela tela e confere a tabela com os cálculos.
  const I = await import(path.join(root, 'js/ir-calc.js')), csv = path.join(root, 'exemplos/negociacao-b3-exemplo.csv');
  const lido = await I.lerArquivo(new Uint8Array(fs.readFileSync(csv))), a = I.apura(I.normaliza({ trades: lido.trades }));
  const brl = c => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(c / 100), confere = (ok, msg) => { if (!ok) { errs.push('confere: ' + msg); console.log('FALHOU: ' + msg); } else console.log('ok: ' + msg); };
  await p.evaluate(() => { location.hash = 'impostos'; }); await p.waitForTimeout(400);
  if (shots) await p.screenshot({ path: path.join(shots, 'impostos-vazio.png'), fullPage: true });
  await p.locator('#ir-arquivo').setInputFiles(csv); await p.getByText('Revise antes de importar').waitFor();
  confere(await p.getByRole('button', { name: `Importar ${lido.trades.length} operações` }).isVisible(), `prévia oferece ${lido.trades.length} operações`);
  confere(await p.getByText(/linha de opções, 1 linha de termo/).isVisible(), 'prévia avisa opções e termo ignorados');
  if (shots) await p.screenshot({ path: path.join(shots, 'impostos-previa.png'), fullPage: true });
  await p.locator('#ir-confirma').click(); await p.getByText('Mês a mês em 2026').waitFor();
  const corpo = await p.locator('main').innerText(), tab = await p.locator('main table').first().evaluate(t => t.textContent);
  for (const m of a.meses.filter(m => m.darf)) confere(tab.includes(brl(m.darf)) && corpo.includes(brl(m.darf)), `DARF de ${m.ym}: ${brl(m.darf)}`);
  confere(corpo.includes('Vence em 30/06/2026'), 'vencimento de maio em 30/06/2026');
  confere(corpo.includes('ficam para depois'), 'imposto abaixo de R$ 10 acumula');
  confere(corpo.includes('250 ações EXEM3, preço médio R$ 20,00'.replace(/ R\$ /g, ' R$\u00a0')) || corpo.includes('250 ações EXEM3, preço médio R$ 20,00'), 'bens e direitos com EXEM3');
  if (shots) await p.screenshot({ path: path.join(shots, 'impostos.png'), fullPage: true });
  // reimportar não duplica
  await p.locator('#ir-arquivo').setInputFiles(csv); await p.getByText('Revise antes de importar').waitFor();
  confere(await p.getByRole('button', { name: 'Nada para importar' }).isDisabled(), 'reimportar não duplica');
  await p.getByRole('button', { name: 'Descartar arquivo' }).click();
  // marcar como pago e trocar a classe de INDX11 para ETF (o prejuízo de março compensa o lucro de maio)
  await p.locator('#pago-2026-05').check(); await p.waitForTimeout(300);
  confere(await p.locator('#pago-2026-05').isChecked(), 'maio marcado como pago');
  const b = I.apura(I.normaliza({ trades: lido.trades, ir: { cls: { INDX11: 'etf' } } }));
  confere(b.meses.find(m => m.ym === '2026-05').darf === 0, 'com INDX11 como ETF maio não tem DARF (cálculo)');
  // operação manual, custos da nota e desdobramento pelos formulários
  await p.getByRole('button', { name: 'Nova operação' }).click(); const d = p.locator('dialog[open]');
  await d.locator('[name=date]').fill('2026-12-01'); await d.locator('[name=ticker]').fill('exem3'); await d.locator('[name=qty]').fill('50'); await d.locator('[name=price]').fill('30,00'); await d.getByRole('button', { name: 'Salvar operação' }).click();
  await p.getByText('Operação salva.').waitFor(); confere(true, 'operação manual salva');
  await p.getByRole('button', { name: 'Custos da nota' }).click(); await p.locator('dialog[open] [name=total]').fill('4,90'); await p.getByRole('button', { name: 'Dividir custos' }).click(); await p.getByText(/Custos divididos/).waitFor(); confere(true, 'custos da nota divididos');
  await p.getByRole('button', { name: 'Desdobramento ou bonificação' }).click(); const e = p.locator('dialog[open]');
  await e.locator('[name=ticker]').fill('EXEM3'); await e.locator('[name=date]').fill('2026-12-10'); await e.getByRole('button', { name: 'Salvar' }).click(); await p.getByText('Evento salvo.').waitFor();
  confere((await p.locator('main').innerText()).includes('600 unidades'), 'desdobramento 1 para 2 dobra EXEM3 para 600');
  if (shots) await p.screenshot({ path: path.join(shots, 'impostos-depois.png'), fullPage: true });
  { // Tela enxuta: sem a chave que abre tudo, o resumo aparece no topo e o "Ver detalhes" começa fechado.
    const assert = require('assert'), vai = async t => { await p.evaluate(t => { location.hash = t; }, t); await p.waitForTimeout(500); };
    await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); for (const k of Object.keys(localStorage)) if (k.startsWith('gaveta-det-')) localStorage.removeItem(k); });
    await vai('legal'); await vai('impostos');
    await p.locator('main .resumo-tela').first().waitFor();
    assert.ok(/DARF/.test(await p.locator('main .resumo-tela').first().textContent()), 'o que fica no topo');
    assert.ok(await p.locator('main details.ver-detalhes').count() > 0, 'tem Ver detalhes'); assert.equal(await p.locator('main details.ver-detalhes[open]').count(), 0, 'Ver detalhes começa fechado');
    await p.evaluate(() => localStorage.setItem('gaveta-detalhes-abertos', '1')); await vai('legal'); await vai('impostos');
  }
  // Visão geral continua sem erros
  await p.evaluate(() => { location.hash = 'visao'; }); await p.waitForTimeout(500);
  if (shots) await p.screenshot({ path: path.join(shots, 'visao.png'), fullPage: true });
  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); process.exit(1); });
