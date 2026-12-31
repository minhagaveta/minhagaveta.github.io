// Teste de fumaça com interações do patrimônio e da independência. Baseado em fumaca.cjs: abre o app no modo local, com dados fictícios, visita as telas pedidas e falha se houver erro no console.
// Uso: CHROME=/tmp/chromium node tests/fumaca.cjs [pasta-de-imagens|-] tela1 tela2 ...   (sem telas: visita todas do menu)
// Opção: CELULAR=1 usa tela de celular.
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '', telas = process.argv.slice(3), PW = 'uma frase bem longa 1';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2', ofx: 'text/plain', csv: 'text/csv', xlsx: 'application/octet-stream' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
(async () => {
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, br = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), errs = [];
  const c = await br.newContext({ ...(process.env.CELULAR ? devices['Pixel 7'] : { viewport: { width: 1280, height: 860 } }), permissions: ['clipboard-read', 'clipboard-write'] }), p = await c.newPage(); p.setDefaultTimeout(8000);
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
  // Sem telas na linha de comando: as telas de entrada (hubs) do menu e todas as telas que os cartões delas abrem.
  const todas = async () => { const vistas = new Set(); for (const a of await p.$$eval('#menu a.area', as => as.map(a => a.getAttribute('href').slice(1)))) { await p.evaluate(id => { location.hash = id; }, a); await p.waitForTimeout(300); vistas.add(a); for (const t of await p.$$eval('main a.hub-cartao, main a.explorar-item', as => as.map(a => a.getAttribute('href').slice(1)))) vistas.add(t); } return [...vistas]; };
  const lista = telas.length ? telas : await todas();
  for (const t of lista) {
    const [id, q] = t.split('?'); await p.evaluate(([id]) => { location.hash = id; }, [id]); await p.waitForTimeout(500);
    const h1 = await p.locator('main h1').first().innerText().catch(() => '(sem h1)');
    console.log(`${id}: ${h1}`);
    if (shots) await p.screenshot({ path: path.join(shots, id + '.png'), fullPage: true });
  }

  // ---------- Interações ----------
  const ok = (cond, msg) => { if (!cond) throw new Error('Falhou: ' + msg); console.log('  ok: ' + msg); };
  const vai = async h => { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(400); };
  const dlg = () => p.locator('dialog[open]');
  const frase = () => p.locator('main .resumo-tela .resumo-valor').first().innerText();
  await vai('patrimonio');
  const antes = await frase();
  await p.getByRole('button', { name: 'Incluir bem' }).click(); await dlg().getByLabel('Nome').fill('Carro'); await dlg().getByLabel('Tipo').selectOption('veiculo'); await dlg().getByLabel('Valor estimado').fill('40.000,00'); await dlg().getByRole('button', { name: 'Incluir' }).click(); await p.waitForTimeout(300);
  ok((await frase()) !== antes && (await p.getByText('Carro', { exact: true }).count()) > 0, 'incluir bem muda o patrimônio');
  await p.getByRole('button', { name: 'Incluir outra conta' }).click(); await dlg().getByLabel('Nome').fill('Poupança antiga'); await dlg().getByLabel('Saldo', { exact: true }).fill('1.000,00'); await dlg().getByRole('button', { name: 'Salvar' }).click(); await p.waitForTimeout(300);
  ok(await p.getByText('Poupança antiga').count() > 0, 'saldo digitado de outra conta');
  await p.getByRole('button', { name: 'Lançar mês antigo' }).click(); await dlg().getByLabel('Mês').fill('2026-10'); await dlg().getByLabel('Investimentos').fill('50.000,00'); await dlg().getByLabel('Dinheiro em conta').fill('-500,00'); await dlg().getByRole('button', { name: 'Lançar' }).click(); await p.waitForTimeout(300);
  ok(await p.locator('svg.graf.linhas').count() === 1, 'mês antigo lançado desenha a linha');
  ok(/em relação a outubro|em relação a novembro/.test(await p.locator('main').innerText()), 'variação do mês aparece');
  await p.locator('svg.graf.linhas rect').first().hover(); await p.waitForTimeout(150); ok(await p.locator('.dica:not([hidden])').count() > 0, 'dica ao tocar no gráfico');
  await p.locator('#mes-poupanca').selectOption('2026-10'); await p.waitForTimeout(300); ok(/outubro|setembro/i.test(await p.locator('main').innerText()), 'trocar mês da taxa de poupança');
  if (shots) await p.screenshot({ path: path.join(shots, 'patrimonio-depois.png'), fullPage: true });
  await p.locator('#copiar-planilha').click(); await p.waitForTimeout(300);
  const clip = await p.evaluate(() => navigator.clipboard.readText()).catch(() => '');
  ok(clip.startsWith('Mês\tReceitas') && clip.includes('2026-10\t'), 'copiar para planilha põe TSV na área de transferência');
  await p.getByText(/Fotos dos meses/).click(); await p.getByRole('button', { name: /Excluir a foto de Outubro/ }).click(); await dlg().getByRole('button', { name: 'Excluir' }).click(); await p.waitForTimeout(300);
  ok(await p.locator('svg.graf.linhas').count() === 0, 'excluir foto do mês');
  await vai('ferramentas'); await p.getByRole('article').filter({ hasText: 'Independência financeira' }).getByRole('button', { name: 'Abrir' }).click(); await p.waitForTimeout(300);
  ok((await p.locator('main h1').innerText()) === 'Independência financeira', 'cartão em Ferramentas abre a independência');
  await p.locator('#fire-gasto').fill('5.000,00'); await p.locator('#fire-gasto').dispatchEvent('change');
  await p.locator('#fire-idade').fill('30'); await p.locator('#fire-idade').dispatchEvent('change'); await p.locator('#fire-idade-meta').fill('60'); await p.locator('#fire-idade-meta').dispatchEvent('change'); await p.waitForTimeout(200);
  const txt = (await p.locator('main').innerText()).replace(/\u00a0/g, ' ');
  ok(txt.includes('R$ 1.500.000') && /aos \d+ anos|já chegou|não chega/.test(txt) && txt.includes('até os 60 anos'), 'número, idade e chance até a idade desejada');
  await p.locator('#fire-juro').fill('abc'); await p.locator('#fire-juro').dispatchEvent('input'); await p.waitForTimeout(400); ok(await p.locator('main .nota.erro').count() === 1, 'juro inválido mostra erro');
  await p.locator('#fire-juro').fill('3'); await p.locator('#fire-juro').dispatchEvent('change');
  await p.locator('#fire-base').selectOption('liquido'); await p.waitForTimeout(200);
  await vai('visao'); await vai('independencia');
  ok((await p.locator('#fire-gasto').inputValue()) === '5.000,00' && (await p.locator('#fire-base').inputValue()) === 'liquido' && (await p.locator('#fire-juro').inputValue()) === '3', 'premissas ficam salvas');
  if (shots) await p.screenshot({ path: path.join(shots, 'independencia-depois.png'), fullPage: true });
  // Telas enxutas: sem a chave que abre tudo, o número principal fica no topo e o "Ver detalhes" começa fechado.
  await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); Object.keys(localStorage).filter(k => k.startsWith('gaveta-det-')).forEach(k => localStorage.removeItem(k)); });
  await vai('visao'); await vai('patrimonio');
  ok(await p.locator('main .resumo-tela').getByText('Patrimônio líquido').isVisible() && /R\$/.test(await frase()), 'patrimônio: resumo com o patrimônio líquido');
  ok(await p.locator('main details.ver-detalhes').evaluateAll(ds => ds.length === 1 && !ds[0].open) && await p.locator('ul.conta-pat').isHidden(), 'patrimônio: detalhes começam fechados');
  await p.locator('main .resumo-tela').getByRole('button', { name: 'Contas e bens' }).click(); await p.waitForTimeout(300);
  ok(await p.getByRole('button', { name: 'Incluir bem' }).isVisible(), 'patrimônio: Contas e bens abre os detalhes');
  if (shots) await p.screenshot({ path: path.join(shots, 'patrimonio-enxuta.png'), fullPage: false });
  await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); Object.keys(localStorage).filter(k => k.startsWith('gaveta-det-')).forEach(k => localStorage.removeItem(k)); });
  await vai('visao'); await vai('independencia');
  ok(await p.locator('main .resumo-tela').getByText('Falta para a independência').isVisible() || await p.locator('main .resumo-tela .resumo-valor', { hasText: 'Já chegou' }).isVisible(), 'independência: resumo com quanto falta');
  ok(await p.locator('#fire-gasto').isVisible() && await p.locator('main details.ver-detalhes').evaluateAll(ds => ds.length === 1 && !ds[0].open), 'independência: premissas à vista e detalhes fechados');
  ok((await p.locator('main').innerText()).includes('Conteúdo educativo, não é recomendação de investimento.'), 'independência: aviso fora dos detalhes');
  if (shots) await p.screenshot({ path: path.join(shots, 'independencia-enxuta.png'), fullPage: true });
  await p.evaluate(() => localStorage.setItem('gaveta-detalhes-abertos', '1'));
  await vai('visao'); ok(await p.getByRole('heading', { name: 'Resumo do mês' }).count() === 1, 'resumo do mês na Visão geral');
  if (shots) await p.screenshot({ path: path.join(shots, 'visao-depois.png'), fullPage: true });
  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); process.exit(1); });
