// Teste de interações da tela Conferir cobranças: aba Assinaturas (achadas no exemplo, subiu, 2 vezes no mês, Não é assinatura e Desfazer,
// Virar recorrente, Quero cancelar e Já pedi) e aba Banco e cartão (estimativa, pacote, pedido dos essenciais, especial com a taxa, Não é tarifa).
// Data fixa em 15/12/2026. Uso: CHROME=/tmp/chromium node tests/fumaca-cobrancas.cjs /tmp/fotos-cobrancas   (CELULAR=1 para tela de celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '/tmp/fotos-cobrancas', PW = 'uma frase bem longa 1', cel = process.env.CELULAR ? '-cel' : '';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
const errs = [], ok = (c, m) => { if (!c) throw new Error('Falhou: ' + m); console.log('ok:', m); };
(async () => {
  fs.mkdirSync(shots, { recursive: true });
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, br = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' });
  const c = await br.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  await c.clock.setFixedTime(new Date('2026-12-15T12:00:00'));
  p.on('pageerror', e => errs.push('pageerror: ' + e.message)); p.on('console', m => m.type() === 'error' && !/ERR_TUNNEL_CONNECTION_FAILED|ERR_NAME_NOT_RESOLVED/.test(m.text()) && errs.push('console: ' + m.text()));
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br|api\.coingecko\.com)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' }));
  await p.route(/^https:\/\/api\.bcb\.gov\.br\/dados\/serie\/bcdata\.sgs\.25463\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: '[{"data":"01/11/2026","valor":"7.41"}]' }));
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); localStorage.setItem('gaveta-visao-mais', '1'); localStorage.setItem('gaveta-detalhes-abertos', '1'); localStorage.setItem('gaveta-sem-redirecionar', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); } catch {} });
  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const x of await p.locator('form input[type=checkbox]').all()) await x.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor();
  await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
  const dlg = () => p.locator('dialog[open]'), espera = () => p.waitForTimeout(350), main = p.locator('main');
  const ir = async t => { await p.evaluate(t => { location.hash = t; }, t); await p.waitForTimeout(500); };
  const shot = async (n, full = true) => p.screenshot({ path: path.join(shots, `${n}${cel}.png`), fullPage: full });
  const estado = fn => p.evaluate(fn);
  const item = k => main.locator('#cob-' + k);
  const abre = async k => { const d = item(k).locator(':scope > details'); if (!await d.evaluate(x => x.open)) await d.locator(':scope > summary').click(); await p.waitForTimeout(100); };
  const semRolarDeLado = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

  // 1. Assinaturas do exemplo: Netflix e Spotify, contas da casa, total por ano.
  await ir('cobrancas');
  ok(await main.getByRole('tab', { name: 'Assinaturas e contas que subiram' }).getAttribute('aria-selected') === 'true', 'abre na aba de assinaturas');
  ok(await item('netflix').isVisible() && await item('spotify').isVisible(), 'acha Netflix e Spotify no exemplo');
  ok(await item('netflix').getByText('R$ 538,80').isVisible(), 'Netflix: R$ 44,90 × 12 = R$ 538,80 por ano');
  ok(await item('netflix').getByText('pode ter esquecido').isVisible(), 'Netflix não está nas recorrentes: pode ter esquecido');
  ok(await main.getByText(/custam R\$\s[\d.]+,\d\d por ano/).isVisible(), 'frase com o custo por ano');
  ok(!await main.locator('.cob-item', { hasText: 'TARIFA CESTA' }).count(), 'tarifa do banco fica na outra aba');
  await shot('1-assinaturas');

  // 2. Preço que subiu e cobrança dupla (lançamentos novos).
  await estado(async () => { const { app } = await import('/js/app.js'); const n = (id, date, desc, amount) => ({ id, date, desc, amount, cat: 'assinaturas', account: 'Conta Corrente', fitid: '', importId: '', review: false, manual: true });
    app.state.tx.push(n('nf12', '2026-12-14', 'NETFLIX.COM', -5590), n('yt1', '2026-10-05', 'YOUTUBE PREMIUM', -2490), n('yt2', '2026-11-05', 'YOUTUBE PREMIUM', -2490), n('yt3', '2026-11-20', 'YOUTUBE PREMIUM', -2490));
    app.state.tx.push({ id: 'jr', date: '2026-11-20', desc: 'JUROS DO ROTATIVO', amount: -4530, cat: 'impostos', account: 'Cartão Nubank', fitid: '', importId: '', review: false, manual: true },
      { id: 'lis1', date: '2026-10-31', desc: 'JUROS LIMITE CHEQUE', amount: -3000, cat: 'impostos', account: 'Conta Corrente', fitid: '', importId: '', review: false, manual: true },
      { id: 'lis2', date: '2026-11-30', desc: 'ENC CH ESP', amount: -4000, cat: 'impostos', account: 'Conta Corrente', fitid: '', importId: '', review: false, manual: true },
      { id: 'pix', date: '2026-11-30', desc: 'TAR PIX AGENDADO', amount: -350, cat: 'impostos', account: 'Conta Corrente', fitid: '', importId: '', review: false, manual: true });
    app.salvar(); });
  ok(await item('netflix').getByText('subiu 24,5%').isVisible(), 'Netflix subiu de 44,90 para 55,90');
  ok(await item('youtube-premium').getByText(/2 vezes em novembro/).isVisible(), 'YouTube cobrado 2 vezes em novembro');
  await abre('netflix');
  ok(await item('netflix').getByText(/Era R\$\s44,90 e passou a R\$\s55,90/).isVisible(), 'explica a subida');

  // 3. Não é assinatura, com Desfazer.
  const alvo = await main.locator('.cob-item').filter({ hasNotText: /netflix|spotify|youtube/i }).first(), alvoId = await alvo.getAttribute('id');
  await alvo.getByRole('button', { name: 'Não é assinatura' }).click(); await espera();
  ok(!await main.locator('#' + alvoId).count(), `"Não é assinatura" tira ${alvoId} da lista`);
  await p.locator('#toast button', { hasText: 'Desfazer' }).click(); await espera();
  ok(await main.locator('#' + alvoId).count() === 1, 'Desfazer devolve');

  // 4. Virar recorrente.
  const regras = () => estado(async () => { const { app } = await import('/js/app.js'); return app.state.recur.rules.map(r => [r.desc, r.amount, r.freq, r.start]); });
  const antes = (await regras()).length;
  await item('spotify').getByRole('button', { name: 'Virar recorrente' }).click(); await espera();
  const rs = await regras();
  ok(rs.length === antes + 1 && rs.at(-1)[0] === 'SPOTIFY' && rs.at(-1)[1] === -2190 && rs.at(-1)[2] === 'mensal' && rs.at(-1)[3] === '2027-01-14', 'Spotify vira lançamento automático na próxima data depois de hoje');
  ok(await item('spotify').getByText('já é automático').isVisible(), 'Spotify agora aparece como automático');

  // 5. Quero cancelar: texto pronto e Já pedi.
  await item('youtube-premium').getByRole('button', { name: 'Quero cancelar' }).click();
  ok(/cancelamento da assinatura YOUTUBE PREMIUM/.test(await dlg().getByLabel('Texto do pedido de cancelamento').inputValue()), 'texto pronto com o nome');
  ok(await dlg().getByText(/A Gaveta não envia nada/).isVisible(), 'deixa claro que não envia');
  await shot('2-cancelar', false);
  await dlg().getByRole('button', { name: 'Já pedi o cancelamento' }).click(); await espera();
  ok(await item('youtube-premium').getByText('cancelamento pedido em 15/12/2026').isVisible(), 'pedido anotado');
  if (cel) ok(await semRolarDeLado(), 'celular: nada vaza para o lado na aba de assinaturas');
  await shot('3-assinaturas-depois');
  // Tela enxuta: sem a chave que abre tudo, quanto por mês e o que olhar agora ficam no topo; o resto começa fechado.
  await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); Object.keys(localStorage).filter(k => k.startsWith('gaveta-det-')).forEach(k => localStorage.removeItem(k)); });
  await ir('visao'); await ir('cobrancas');
  ok(await main.locator('.resumo-tela').getByText('Assinaturas e contas por mês').isVisible() && /^R\$\s[\d.]+,\d\d$/.test(await main.locator('.resumo-tela .resumo-valor').innerText()) && await main.getByRole('heading', { name: /Para olhar agora/ }).isVisible(), 'assinaturas: resumo por mês e o que olhar agora à vista');
  ok(await main.locator('details.ver-detalhes').evaluateAll(ds => ds.length === 1 && !ds[0].open) && await main.getByRole('heading', { name: /Tudo em ordem/ }).isHidden(), 'assinaturas: tudo em ordem começa fechado');
  await shot('3b-enxuta', false);
  await main.getByRole('tab', { name: 'Banco e cartão' }).click(); await espera();
  ok(await main.locator('.resumo-tela').getByText(/Banco e cartões por mês/).isVisible() && await main.locator('.resumo-tela').getByRole('button', { name: 'Pedir os serviços gratuitos' }).isVisible(), 'banco: resumo por mês e o pedido do pacote');
  ok(await main.locator('details.ver-detalhes').evaluateAll(ds => ds.length === 1 && !ds[0].open) && await main.locator('.barras').isHidden(), 'banco: detalhes começam fechados');
  await shot('3c-enxuta-banco', false);
  await p.evaluate(() => localStorage.setItem('gaveta-detalhes-abertos', '1'));
  await main.getByRole('tab', { name: 'Assinaturas e contas que subiram' }).click(); await espera();

  // 6. Aba Banco e cartão.
  await main.getByRole('tab', { name: 'Banco e cartão' }).click(); await espera();
  ok(await main.getByText(/Banco e cartões custaram cerca de R\$\s[\d.]+,\d\d por ano\./).isVisible(), 'estimativa com 3 meses de exemplo');
  ok(await main.getByText(/Estimativa: só há 3 meses/).isVisible(), 'explica a estimativa');
  ok(await main.locator('.barras .barra', { hasText: 'Pacote ou cesta de serviços' }).getByText('R$ 178,80').isVisible(), 'pacote: R$ 14,90 × 12 = R$ 178,80');
  ok(await main.getByText(/O último pacote cobrado foi R\$\s14,90/).isVisible(), 'folha Você precisa do pacote?');
  ok(await main.getByText('Rotativo e atraso do cartão').isVisible(), 'rotativo aparece');
  await main.getByLabel(/Taxa do seu contrato/).fill('9,5');
  ok(await main.getByText(/Passa do teto de 8% ao mês/).isVisible(), 'taxa acima do teto');
  await main.getByRole('button', { name: 'Ver a média dos bancos' }).click(); await espera();
  ok(await main.getByText(/A média dos bancos em 11\/2026 foi 7,41% ao mês/).isVisible(), 'média do BC (série 25463)');
  const links = await main.locator('a[href^="http"]').evaluateAll(as => as.map(a => [a.href, a.target, a.rel]));
  ok(links.length >= 2 && links.every(([h, t, r]) => /^https:\/\/normativos\.bcb\.gov\.br\//.test(h) && t === '_blank' && r.includes('noopener')), 'links só para normas oficiais do BC');
  await shot('4-banco');

  // 7. Pedido dos serviços essenciais.
  await main.getByRole('button', { name: 'Copiar pedido de cancelamento' }).click();
  ok(/Resolução CMN nº 3\.919\/2010/.test(await dlg().getByLabel('Texto do pedido ao banco').inputValue()), 'texto do pedido cita a norma');
  await dlg().getByRole('button', { name: 'Já pedi' }).click(); await espera();
  ok(await main.getByText('Você pediu o cancelamento em 15/12/2026. Se cobrar de novo, a Gaveta avisa.').isVisible(), 'pedido do pacote anotado');

  // 8. Não é tarifa.
  await main.locator('#cob-g-avulsa > summary').click();
  await main.locator('#cob-g-avulsa').getByRole('button', { name: /Não é tarifa/ }).first().click(); await espera();
  ok(!await main.locator('#cob-g-avulsa').count(), '"Não é tarifa" tira a tarifa do Pix da conta');
  if (cel) ok(await semRolarDeLado(), 'celular: nada vaza para o lado na aba do banco');

  // 9. O que fica guardado: só as escolhas.
  const g = await estado(async () => { const { app } = await import('/js/app.js'); return app.state.cobrancas; });
  ok(Object.keys(g).sort().join() === 'naoE,pedidos,vistos', 'state.cobrancas só tem naoE, vistos e pedidos');
  ok(g.naoE.includes('tar agendado') && g.pedidos.length === 2 && g.pedidos.some(x => x.tipo === 'banco'), 'escolhas guardadas');

  // 10. Aviso na Visão geral.
  await ir('visao');
  ok(await main.getByText(/subiu de R\$\s44,90 para R\$\s55,90|veio 2 vezes no mesmo mês|cheque especial em 2 meses seguidos/).first().isVisible(), 'aviso na Visão geral');
  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); if (errs.length) console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); });
