// Teste de fumaça dos proventos: importa exemplos/movimentacao-b3-exemplo.csv pela tela e confere os números. Uso: CHROME=/tmp/chromium node tests/fumaca-proventos.cjs [pasta-de-imagens|-]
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
  // Proventos: importa o arquivo de exemplo pela tela e confere os números com os cálculos.
  const V = await import(path.join(root, 'js/proventos-calc.js')), csv = path.join(root, 'exemplos/movimentacao-b3-exemplo.csv');
  const lido = await V.lerArquivo(new Uint8Array(fs.readFileSync(csv))), hj = await p.evaluate(() => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); });
  const brl = c => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(c / 100), confere = (ok, msg) => { if (!ok) { errs.push('confere: ' + msg); console.log('FALHOU: ' + msg); } else console.log('ok: ' + msg); };
  await p.evaluate(() => { location.hash = 'proventos'; }); await p.waitForTimeout(400);
  if (shots) await p.screenshot({ path: path.join(shots, 'proventos-vazio.png'), fullPage: true });
  await p.locator('#prov-arquivo').setInputFiles(csv); await p.getByText('Revise antes de gravar').waitFor();
  const n = lido.itens.length;
  confere(await p.getByRole('button', { name: `Gravar ${n} proventos` }).isVisible(), `prévia oferece gravar ${n} proventos`);
  confere(await p.getByText(/linhas de outros tipos ficaram de fora/).isVisible(), 'prévia mostra as linhas ignoradas');
  if (shots) await p.screenshot({ path: path.join(shots, 'proventos-previa.png'), fullPage: true });
  await p.getByRole('button', { name: `Gravar ${n} proventos` }).click(); await p.waitForTimeout(600);
  const media = V.rendaMensalMedia(lido.itens, hj), txt = await p.locator('main').innerText();
  confere(txt.includes(`pagaram em média ${brl(media)} por mês`), `renda média ${brl(media)}`);
  confere(txt.includes(brl(V.totalAno(lido.itens, hj.slice(0, 4)))), 'total do ano');
  // reimportar não duplica
  await p.locator('#prov-arquivo').setInputFiles(csv); await p.getByText('Revise antes de gravar').waitFor();
  confere(await p.getByText('Nenhum provento novo neste arquivo.').isVisible(), 'reimportar não duplica');
  await p.getByRole('button', { name: 'Cancelar' }).click(); await p.waitForTimeout(300);
  // número mágico: digita o preço do MXRF11
  await p.getByLabel('Preço da cota de MXRF11').fill('10,00'); await p.waitForTimeout(200);
  const mg = V.numeroMagico({ cotas: 300, preco: 1000, rend: V.rendPorCota(lido.itens, 'MXRF11', hj) });
  confere(await p.getByText(`Número mágico: ${mg.magico} cotas.`).isVisible(), `número mágico ${mg.magico}`);
  // lançamento manual e exclusão
  const antes = await p.evaluate(() => document.querySelectorAll('main li.item-lista').length);
  await p.getByRole('button', { name: 'Lançar provento' }).first().click();
  await p.locator('dialog [name=tk]').fill('TESTE3'); await p.locator('dialog [name=kind]').selectOption('jcp'); await p.locator('dialog [name=v]').fill('12,34');
  await p.locator('dialog').getByRole('button', { name: 'Lançar' }).click(); await p.waitForTimeout(500);
  confere(await p.getByText('TESTE3 · JCP').first().isVisible(), 'lançamento manual aparece');
  await p.getByRole('button', { name: /Excluir JCP de TESTE3/ }).click(); await p.locator('dialog').getByRole('button', { name: 'Excluir' }).click(); await p.waitForTimeout(500);
  confere(!(await p.getByText('TESTE3 · JCP').count()), 'exclusão manual');
  if (shots) await p.screenshot({ path: path.join(shots, 'proventos.png'), fullPage: true });
  await p.evaluate(() => { location.hash = 'visao'; }); await p.waitForTimeout(500);
  confere(await p.getByRole('heading', { name: 'Renda passiva' }).isVisible(), 'bloco na visão geral');
  if (shots) await p.screenshot({ path: path.join(shots, 'visao.png'), fullPage: true });
  { // Tela enxuta: sem a chave que abre tudo, o resumo aparece no topo e o "Ver detalhes" começa fechado.
    const assert = require('assert'), vai = async t => { await p.evaluate(t => { location.hash = t; }, t); await p.waitForTimeout(500); };
    await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); for (const k of Object.keys(localStorage)) if (k.startsWith('gaveta-det-')) localStorage.removeItem(k); });
    await vai('legal'); await vai('proventos');
    await p.locator('main .resumo-tela').first().waitFor();
    assert.ok(/Recebido em \d{4}.*R\$/.test(await p.locator('main .resumo-tela').first().textContent()), 'o que fica no topo');
    assert.ok(await p.locator('main details.ver-detalhes').count() > 0, 'tem Ver detalhes'); assert.equal(await p.locator('main details.ver-detalhes[open]').count(), 0, 'Ver detalhes começa fechado');
    await p.evaluate(() => localStorage.setItem('gaveta-detalhes-abertos', '1')); await vai('legal'); await vai('proventos');
  }
  // desfazer a importação
  await p.evaluate(() => { location.hash = 'proventos'; }); await p.waitForTimeout(400);
  await p.getByRole('button', { name: 'Desfazer', exact: true }).click(); await p.locator('dialog').getByRole('button', { name: 'Desfazer importação' }).click(); await p.waitForTimeout(500);
  confere(await p.getByText('Nenhum provento registrado ainda.').isVisible(), 'desfazer importação');
  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); process.exit(1); });
