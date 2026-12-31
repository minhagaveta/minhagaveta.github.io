// Teste de interações da tela Nota de saúde financeira: com dados fictícios (mostra a nota, não grava histórico), com dados próprios
// (nota igual à do cálculo, pilares sem dados não contam, histórico guardado, evolução, botão de ação leva à tela certa) e a nota do
// mês no Fechamento. Data fixa em 15/03/2027.
// Uso: CHROME=/tmp/chromium node tests/fumaca-nota.cjs /tmp/fotos-nota   (CELULAR=1 para tela de celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '/tmp/fotos-nota', PW = 'uma frase bem longa 1', cel = process.env.CELULAR ? '-cel' : '';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
const errs = [], ok = (c, m) => { if (!c) throw new Error('Falhou: ' + m); console.log('ok:', m); };
(async () => {
  fs.mkdirSync(shots, { recursive: true });
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, br = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' });
  const c = await br.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  await c.clock.setFixedTime(new Date('2027-03-15T12:00:00'));
  p.on('pageerror', e => errs.push('pageerror: ' + e.message)); p.on('console', m => m.type() === 'error' && !/ERR_TUNNEL_CONNECTION_FAILED|ERR_NAME_NOT_RESOLVED/.test(m.text()) && errs.push('console: ' + m.text()));
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br|api\.coingecko\.com)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' }));
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); localStorage.setItem('gaveta-visao-mais', '1'); localStorage.setItem('gaveta-detalhes-abertos', '1'); localStorage.setItem('gaveta-sem-redirecionar', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); } catch {} });
  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const x of await p.locator('form input[type=checkbox]').all()) await x.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor();
  const main = p.locator('main'), espera = () => p.waitForTimeout(350);
  const ir = async t => { await p.evaluate(t => { location.hash = t; }, t); await p.waitForTimeout(500); };
  const shot = async (n, full = true) => p.screenshot({ path: path.join(shots, `${n}${cel}.png`), fullPage: full });
  const estado = fn => p.evaluate(fn);
  const pilar = id => main.locator('#sf-' + id);

  // 1. Cofre vazio: sem nota, 6 pilares "sem dados ainda", cada um com um botão.
  await ir('nota');
  ok(await main.getByRole('heading', { name: 'Nota de saúde financeira', level: 1 }).isVisible(), 'tela abre por location.hash');
  ok(await main.getByText('Sua nota aparece quando houver dados de pelo menos dois pilares.').isVisible(), 'sem nota quando não há dados');
  ok(await main.locator('.sf-pilar.sem').count() === 6, 'os 6 pilares sem dados ainda');
  ok(await main.locator('.sf-pilar .bt').count() === 6, 'cada pilar tem uma ação');
  ok(await main.getByText(/Financial Health Network/).count() === 1 && await main.getByText(/Febraban/).count() === 1, 'cita as fontes');
  await shot('1-vazio');

  // 2. Dados fictícios: mostra uma nota, avisa e não grava histórico.
  await ir('visao');
  await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
  await ir('nota');
  ok(await main.getByText(/dados fictícios/).first().isVisible(), 'aviso de dados fictícios');
  const demo = await estado(async () => { const { app } = await import('/js/app.js'); const C = await import('/js/nota-calc.js'); return { n: C.calcula(app.state).nota, hist: Object.keys(app.state.nota.hist).length }; });
  ok(demo.hist === 0, `dados fictícios não entram no histórico (nota ${demo.n})`);
  if (demo.n != null) ok(await main.locator('.sf-numero strong').textContent() === String(demo.n), 'nota fictícia na tela igual ao cálculo');
  await shot('2-ficticio');

  // 3. Dados próprios: 3 meses fechados com sobra de 20%, reserva com 1,5 mês de 3, conta de luz vencida sem marca e histórico de fevereiro.
  await estado(async () => {
    const { app } = await import('/js/app.js'); const s = app.state; let k = 0;
    const tx = (date, amount, cat) => ({ id: 'n' + (++k), date, desc: cat === '_receita' ? 'SALARIO' : 'ALUGUEL', amount, cat, account: 'Conta', fitid: '', importId: '', review: false, manual: true });
    s.demo = false; s.tx = ['2026-12', '2027-01', '2027-02'].flatMap(m => [tx(m + '-05', 500000, '_receita'), tx(m + '-10', -400000, 'moradia')]);
    s.assets = []; s.imports = []; s.profile = null; s.snapshots = [];
    s.goals.reserve = { ...s.goals.reserve, manual: 200000, source: 'cofrinho', deposits: [{ id: 'd1', date: '2027-01-10', value: 300000 }] };
    s.bills = [{ id: 'b1', name: 'Luz', amount: 15000, kind: 'mensal', day: 10, date: '', cat: '', paid: ['2027-01', '2027-02'] }];
    s.nota = { hist: { '2027-02': 70 } };
    app.salvar();
  });
  await ir('nota');
  const esperado = await estado(async () => { const { app } = await import('/js/app.js'); const C = await import('/js/nota-calc.js'); return C.calcula(app.state).nota; });
  ok(esperado != null && await main.locator('.sf-numero strong').textContent() === String(esperado), `nota na tela igual ao cálculo (${esperado})`);
  ok(await main.locator('.sf-pilar.sem').count() === 1 && await pilar('patrimonio').locator('.chip', { hasText: 'sem dados ainda' }).count() === 1, 'só patrimônio sem dados');
  ok(await main.getByText(/patrimônio crescendo\. Ninguém perde ponto/).isVisible(), 'explica que o pilar sem dados não conta');
  ok(await pilar('gasto').getByText('25 de 25 pontos').isVisible(), 'gasto com sobra de 20% vale tudo');
  ok(await pilar('reserva').getByText('10 de 20 pontos').isVisible(), 'reserva com metade da meta');
  ok(await pilar('contas').getByText('10 de 15 pontos').isVisible() && await pilar('contas').getByText(/"Luz" venceu/).isVisible(), 'conta vencida sem marca pesa e é citada');
  ok(await main.locator('.resumo-tela .bt.pri').count() === 1, 'um passo principal com botão no resumo');
  const hist = await estado(async () => { const { app } = await import('/js/app.js'); return app.state.nota.hist; });
  ok(hist['2027-03'] === esperado && hist['2027-02'] === 70, 'nota de março guardada no histórico');
  ok(await main.locator('.sf-evol li').count() === 2, 'evolução com 2 meses');
  ok(await main.getByText(new RegExp(`Subiu ${esperado - 70} pontos desde fevereiro`)).isVisible(), 'evolução diz quanto subiu');
  const resumo = await estado(async () => { const { app } = await import('/js/app.js'); const { notaResumo } = await import('/js/nota.js'); return notaResumo(app.state).texto; });
  ok(resumo.includes(`${esperado} de 100`) && resumo.includes('a mais que em fevereiro'), 'notaResumo para a Visão geral: ' + resumo);
  await main.locator('.sf-como > summary').click(); await espera();
  ok(await main.getByText(/Não é recomendação de investimento/).isVisible(), 'como a nota é feita, sem recomendação');
  await shot('3-nota');

  // 3b. Tela enxuta: sem a chave que abre tudo, a nota e o próximo passo ficam no topo e o resto começa fechado.
  await estado(() => { localStorage.removeItem('gaveta-detalhes-abertos'); Object.keys(localStorage).filter(k => k.startsWith('gaveta-det-')).forEach(k => localStorage.removeItem(k)); });
  await ir('visao'); await ir('nota');
  ok(await main.locator('.resumo-tela .sf-numero strong').textContent() === String(esperado) && await main.locator('.resumo-tela .bt.pri').isVisible(), 'resumo: a nota e o próximo passo');
  ok(await main.locator('details.ver-detalhes').count() === 1 && !(await main.locator('details.ver-detalhes').evaluate(d => d.open)) && await main.locator('.sf-pilares').isHidden(), '"Ver detalhes" começa fechado, com os pilares dentro');
  await shot('3b-enxuta', false);
  await estado(() => localStorage.setItem('gaveta-detalhes-abertos', '1'));
  await ir('visao'); await ir('nota');

  // 4. A ação de um pilar leva à tela certa.
  await pilar('contas').getByRole('button', { name: 'Marcar ou pagar as contas' }).click(); await espera();
  ok(await p.evaluate(() => location.hash) === '#contas', 'botão do pilar abre Contas a vencer');
  await ir('nota');
  await pilar('reserva').getByRole('button').click(); await espera();
  ok(await p.evaluate(() => location.hash) === '#metas', 'botão da reserva abre Reserva e metas');

  // 5. Nota do mês no Fechamento (fevereiro tem nota guardada).
  await ir('fechamento');
  const fe = main.locator('section.folha', { has: p.locator('h2', { hasText: 'Nota de saúde financeira' }) });
  ok(await fe.getByText('70 de 100').isVisible(), 'fechamento de fevereiro mostra a nota do mês');
  await fe.getByRole('button', { name: 'Ver a nota e o que melhorar' }).click(); await espera();
  ok(await p.evaluate(() => location.hash) === '#nota', 'do fechamento volta para a nota');
  await shot('4-final', false);

  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); if (errs.length) console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); });
