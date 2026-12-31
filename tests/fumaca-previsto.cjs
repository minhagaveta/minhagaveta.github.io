// Teste de interações do Saldo previsto: cartão "Livre até o salário" no topo da Visão geral, Próximo passo do dia em ordem,
// tela com saldo de hoje, salário no 5º dia útil (vira lançamento automático), gráfico de 90 dias, aviso de saldo negativo com o que pesa,
// lista "o que vem aí" que abre a tela de origem, ajustes (folga) e "Quando no mês" nos lançamentos automáticos. Data fixa em 10/12/2026.
// Uso: CHROME=/tmp/chromium node tests/fumaca-previsto.cjs /tmp/fotos-previsto   (CELULAR=1 para tela de celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '/tmp/fotos-previsto', PW = 'uma frase bem longa 1', cel = process.env.CELULAR ? '-cel' : '';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
const errs = [], ok = (c, m) => { if (!c) throw new Error('Falhou: ' + m); console.log('ok:', m); };
(async () => {
  fs.mkdirSync(shots, { recursive: true });
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, br = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' });
  const c = await br.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  await c.clock.setFixedTime(new Date('2026-12-10T12:00:00'));
  p.on('pageerror', e => errs.push('pageerror: ' + e.message)); p.on('console', m => m.type() === 'error' && !/ERR_TUNNEL_CONNECTION_FAILED|ERR_NAME_NOT_RESOLVED/.test(m.text()) && errs.push('console: ' + m.text()));
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br|api\.coingecko\.com)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' }));
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); localStorage.setItem('gaveta-visao-mais', '1'); localStorage.setItem('gaveta-detalhes-abertos', '1'); localStorage.setItem('gaveta-sem-redirecionar', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); } catch {} });
  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const x of await p.locator('form input[type=checkbox]').all()) await x.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor();
  await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
  const dlg = () => p.locator('dialog[open]'), espera = (ms = 400) => p.waitForTimeout(ms), main = p.locator('main');
  const ir = async t => { await p.evaluate(t => { location.hash = t; }, t); await espera(550); };
  const shot = async (n, full = true) => p.screenshot({ path: path.join(shots, `${n}${cel}.png`), fullPage: full });
  const estado = fn => p.evaluate(fn);
  const semRolarDeLado = async nome => ok(await p.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth + 1), `${nome}: nada passa da largura da tela`);
  // Começa sem saldo conhecido, para ver o convite.
  await estado(async () => { const { app } = await import('/js/app.js'); app.state.imports.forEach(i => { i.balance = null; }); app.state.saldos = []; app.salvar(); });

  // 1. Visão geral: o cartão do topo convida a informar o saldo e mostra a previsão do mês.
  await ir('visao');
  const topo = main.locator('.proximo-passo');
  ok(await topo.getByText('Próximo passo do dia').isVisible(), 'título Próximo passo do dia');
  ok(await topo.locator('.pv-faixa').getByText('Quanto dá para gastar por dia?').isVisible(), 'faixa convida a informar o saldo');
  ok(await topo.locator('.pv-mes').getByText(/No ritmo de agora, dezembro deve fechar (com sobra de|faltando) R\$/).isVisible(), 'linha da previsão do mês');
  await shot('1-visao-sem-saldo', false);
  await topo.getByRole('button', { name: 'Informar o saldo' }).click(); await espera();
  ok(await main.locator('h1').innerText() === 'Saldo previsto', 'botão abre o Saldo previsto');

  // 2. Saldo de hoje e salário no 5º dia útil.
  ok(await main.getByRole('heading', { name: 'Quanto tem na conta hoje?' }).isVisible(), 'pede o saldo de hoje');
  await main.locator('input[name^="s:"]').fill('3.000,00'); await main.getByRole('button', { name: 'Calcular a previsão' }).click(); await espera();
  ok(await estado(async () => { const { app } = await import('/js/app.js'); return app.state.saldos.some(x => x.value === 300000 && x.date === '2026-12-10'); }), 'saldo gravado com a data de hoje');
  const temSalario = await main.getByRole('heading', { name: 'Quando cai seu salário?' }).count();
  if (temSalario) {
    await main.getByLabel('Quanto cai na conta (líquido)').fill('5.000,00');
    ok(await main.getByRole('radio', { name: /5º dia útil/ }).isChecked(), '5º dia útil vem marcado');
    await main.getByRole('button', { name: 'Salvar salário' }).click(); await espera();
    const r = await estado(async () => { const { app } = await import('/js/app.js'); const r = app.state.recur.rules.find(x => x.id === app.state.previsto.salario.regraId); return r && [r.amount, r.util, r.cat]; });
    ok(r && r[0] === 500000 && r[1] === 5 && r[2] === '_receita', 'salário vira lançamento automático no 5º dia útil');
  }
  ok(await main.locator('.pv-resumo').getByText('Livre até o salário (qui, 07/01)').isVisible(), 'livre até o salário de janeiro (5º dia útil = 07/01)');
  ok(await main.locator('.pv-resumo .resumo-valor').getByText(/por dia|Faltam/).isVisible(), 'valor por dia');
  ok(await main.locator('svg.pv-graf').count() === 1 && await main.locator('svg.pv-graf path.pv-fixo').count() === 1, 'gráfico de 90 dias com a linha dos compromissos');
  ok(await main.getByRole('heading', { name: 'O que vem aí' }).isVisible(), 'lista o que vem aí');
  ok(await main.locator('#pv-lista').getByText('Salário', { exact: true }).first().isVisible(), 'salário na lista');
  ok(await main.getByRole('heading', { name: 'Como dezembro deve fechar' }).isVisible(), 'previsão do mês na tela');
  await semRolarDeLado('tela do saldo previsto');
  await shot('2-tela');

  // 3. Conta grande em 3 dias: aviso de negativo, o que pesa e o custo; Próximo passo do dia em primeiro.
  await estado(async () => { const { app } = await import('/js/app.js'); app.state.bills.push({ id: 'iptu', name: 'IPTU à vista', amount: 450000, kind: 'unica', day: 1, date: '2026-12-14', cat: '', paid: [] }); app.salvar(); });
  await espera();
  const neg = main.locator('.pv-neg');
  ok(await neg.getByText(/Na segunda, 14\/12 fica R\$\s[\d.]+,\d\d negativo\./).isVisible(), 'aviso do dia em que fica negativo (14/12 é segunda)');
  ok(await neg.getByText(/Pesam: IPTU à vista/).isVisible(), 'mostra o que pesa');
  ok(await neg.getByText(/pode custar uns R\$/).isVisible() && await neg.getByText(/veja o contrato/).isVisible(), 'custo estimado do cheque especial, com a ressalva');
  await shot('3-negativo');
  await ir('visao');
  const pri = topo.locator('li.proximo .proximo-txt');
  ok(/Na segunda, 14\/12 seu saldo pode ficar/.test(await pri.innerText()), 'Próximo passo do dia: o negativo vem antes dos outros avisos');
  ok(await topo.locator('.pv-faixa').getByText(/Faltam R\$|por dia/).isVisible(), 'faixa mostra o livre');
  await semRolarDeLado('Visão geral');
  await shot('4-visao', false);
  await topo.getByRole('button', { name: 'Ver o que pesa' }).click(); await espera();
  ok(await main.locator('h1').innerText() === 'Saldo previsto', 'Ver o que pesa abre a tela');

  // 4. Tocar num item abre a tela de origem.
  await main.locator('#pv-lista .pv-ev', { hasText: 'IPTU à vista' }).first().click(); await espera();
  ok(await p.evaluate(() => location.hash) === '#contas', 'item da conta abre Contas a vencer');
  await ir('previsto');

  // 5. Ajustes: folga na conta muda o livre; sem dia a dia muda a linha tracejada.
  const antes = await main.locator('.pv-resumo .mudo').first().innerText();
  await main.locator('.pv-ajustes > summary').click();
  ok(await main.getByText(/Salário: R\$\s5\.000,00/).isVisible(), 'ajustes mostram o salário');
  await main.getByLabel('Folga que fica sempre na conta').fill('100,00'); await main.getByRole('button', { name: 'Salvar ajustes' }).click(); await espera();
  ok(await estado(async () => { const { app } = await import('/js/app.js'); return app.state.previsto.colchao === 10000; }), 'folga gravada');
  ok(await main.locator('.pv-resumo .mudo').first().innerText() !== antes, 'o livre muda com a folga');

  // 5b. Tela enxuta: sem a chave que abre tudo, o resumo fica no topo e o "Ver detalhes" começa fechado.
  await estado(() => { localStorage.removeItem('gaveta-detalhes-abertos'); Object.keys(localStorage).filter(k => k.startsWith('gaveta-det-')).forEach(k => localStorage.removeItem(k)); });
  await ir('visao'); await ir('previsto');
  ok(await main.locator('.resumo-tela').first().isVisible() && await main.locator('.resumo-tela .resumo-valor').getByText(/por dia|Faltam/).isVisible(), 'resumo com o livre por dia no topo');
  ok(await main.locator('details.ver-detalhes').count() >= 1 && await main.locator('details.ver-detalhes').evaluateAll(ds => ds.every(d => !d.open)), '"Ver detalhes" começa fechado');
  ok(await main.locator('svg.pv-graf').isHidden(), 'gráfico recolhido');
  await main.locator('details.ver-detalhes > summary').first().click(); await espera();
  ok(await main.locator('svg.pv-graf').isVisible(), 'abrir mostra o gráfico');
  await shot('2b-enxuta', false);
  await estado(() => localStorage.setItem('gaveta-detalhes-abertos', '1'));

  // 6. Lançamentos automáticos: "Quando no mês" com o 5º dia útil e o último dia útil.
  await ir('recorrentes');
  await main.getByRole('button', { name: 'Salário', exact: true }).click(); let d = dlg();
  await d.getByLabel('Valor', { exact: true }).fill('1.000,00'); await d.getByLabel('Descrição').fill('Bolsa estágio');
  await d.getByLabel('Quando no mês').selectOption('ultimo');
  ok(await d.getByLabel('Dia do mês').isHidden(), 'dia fixo some no último dia útil');
  await d.getByLabel('Começa em').fill('2026-12-11'); await d.getByRole('button', { name: 'Criar regra' }).click(); await espera();
  const bolsa = await estado(async () => { const { app } = await import('/js/app.js'); return app.state.recur.rules.find(r => r.desc === 'Bolsa estágio')?.util; });
  ok(bolsa === -1, 'regra no último dia útil');
  ok(await main.getByText(/no último dia útil/).first().isVisible(), 'descrição da regra fala do último dia útil');
  await main.getByRole('button', { name: 'Editar Bolsa estágio' }).click(); d = dlg();
  ok(await d.getByLabel('Quando no mês').inputValue() === 'ultimo', 'editar mantém o último dia útil');
  await d.getByLabel('Quando no mês').selectOption('dia'); await d.getByLabel('Dia do mês').fill('15'); await d.getByRole('button', { name: 'Salvar' }).click(); await espera();
  ok(await estado(async () => { const { app } = await import('/js/app.js'); const r = app.state.recur.rules.find(r => r.desc === 'Bolsa estágio'); return r.day === 15 && !('util' in r); }), 'voltar para dia fixo tira o util');
  await shot('5-recorrentes');

  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); if (errs.length) console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); });
