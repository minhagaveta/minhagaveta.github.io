// Teste de interações da tela Lançamentos automáticos: regra com datas no passado, duplicata com o extrato, lançar todos, desfazer, pular, compra parcelada e regra que lança sozinha.
// Uso: CHROME=/tmp/chromium node tests/fumaca-recorrentes.cjs /tmp/fotos-recorrentes   (CELULAR=1 para tela de celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = process.argv[2] || '/tmp/fotos-recorrentes', PW = 'uma frase bem longa 1', cel = process.env.CELULAR ? '-cel' : '';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2', ofx: 'text/plain', csv: 'text/csv', xlsx: 'application/octet-stream' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
const ok = (c, m) => { if (!c) throw new Error('Falhou: ' + m); console.log('ok:', m); };
const local = d => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
(async () => {
  fs.mkdirSync(shots, { recursive: true });
  const hoje = local(new Date()), umMes = (() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return local(d).slice(0, 8) + '15'; })();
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
  const main = p.locator('main'), dlg = () => p.locator('dialog[open]'), espera = () => p.waitForTimeout(350);
  await p.evaluate(() => { location.hash = 'recorrentes'; }); await espera();
  ok(await main.getByText('Comece com um exemplo').isVisible(), 'tela vazia com exemplos');
  await p.screenshot({ path: path.join(shots, `1-vazio${cel}.png`), fullPage: true });

  // Regra sem valor mostra erro; com valor, as datas de outubro a hoje ficam prontas.
  await main.getByRole('button', { name: 'Aluguel', exact: true }).click(); let d = dlg();
  ok(await d.getByLabel('Descrição').inputValue() === 'Aluguel', 'exemplo preenche a descrição');
  await d.getByRole('button', { name: 'Criar regra' }).click(); ok(await d.getByText('Informe o valor').isVisible(), 'valor em branco avisa');
  await d.getByLabel('Valor', { exact: true }).fill('1.450,00'); await d.getByLabel('Dia do mês').fill('6'); await d.getByLabel('Começa em').fill('2026-10-06');
  await p.screenshot({ path: path.join(shots, `2-janela${cel}.png`) });
  await d.getByRole('button', { name: 'Criar regra' }).click(); await espera();
  const prontos = main.locator('section', { has: p.getByRole('heading', { name: 'Prontos para lançar' }) }), nItens = () => prontos.locator('li.rec-item').count();
  const n0 = await nItens(); ok(n0 >= 2, `${n0} aluguéis prontos`);
  const noExtrato = await prontos.getByText('Parece que já veio no extrato').count(); ok(noExtrato >= 1, `${noExtrato} reconhecido(s) no extrato fictício`);
  await p.screenshot({ path: path.join(shots, `3-prontos${cel}.png`), fullPage: true });
  await prontos.getByRole('button', { name: /^Lançar( todos)?$/ }).first().click(); await espera();
  ok(await main.getByText('Nada para lançar hoje').isVisible(), 'lançar todos esvazia a lista');
  ok(await main.getByText(/Último lote/).isVisible(), 'último lote aparece');
  // Os lançados aparecem em Lançamentos.
  await p.evaluate(() => { location.hash = 'lancamentos'; }); await espera(); await p.locator('#periodo').selectOption('todos'); await p.locator('#busca').fill('Aluguel'); await espera();
  const linhas = await main.locator('tbody tr').count(); ok(linhas === 3 + (n0 - noExtrato), `${linhas} aluguéis nos lançamentos (3 do extrato + ${n0 - noExtrato} lançados)`);
  // Desfazer o último lote devolve as datas.
  await p.evaluate(() => { location.hash = 'recorrentes'; }); await espera();
  await main.getByRole('button', { name: 'Desfazer o último lote' }).click(); await dlg().getByRole('button', { name: 'Desfazer' }).click(); await espera();
  ok(await nItens() === n0, 'desfazer devolve todas as datas');
  // Pular uma data.
  await prontos.getByRole('button', { name: /^Pular/ }).last().click(); await espera();
  ok(await nItens() === n0 - 1, 'pular tira uma data');

  // Compra parcelada pelo total: 1.000,00 em 3, primeira no mês passado.
  await main.getByRole('button', { name: 'Compra parcelada' }).click(); d = dlg();
  await d.getByLabel('Descrição').fill('Geladeira'); await d.getByText('Sei o valor total da compra').click(); await d.getByLabel('Valor', { exact: true }).fill('1.000,00'); await d.getByLabel('Número de parcelas').fill('3'); await d.getByLabel('Data da primeira parcela').fill(umMes);
  ok(await d.getByText(/a primeira com R\$\s?333,34/).isVisible(), 'prévia mostra o ajuste de centavos');
  await p.screenshot({ path: path.join(shots, `4-parcelada${cel}.png`) });
  await d.getByRole('button', { name: 'Criar parcelas' }).click(); await espera();
  ok(await prontos.getByText('Geladeira 1/3').isVisible(), 'parcela 1/3 pronta');
  ok(await main.getByText(/Geladeira 3\/3/).count() >= 1 || await main.getByText(/Geladeira 2\/3/).count() >= 1, 'próximas parcelas aparecem');

  // Regra que lança sozinha: salário hoje.
  await main.getByRole('button', { name: 'Salário', exact: true }).click(); d = dlg();
  await d.getByLabel('Valor', { exact: true }).fill('5.000,00'); await d.getByLabel('Dia do mês').fill(String(+hoje.slice(8, 10))); await d.getByLabel('Começa em').fill(hoje);
  await d.getByRole('checkbox', { name: /Lançar sozinho/ }).check(); await d.getByRole('button', { name: 'Criar regra' }).click(); await espera();
  ok(await main.getByText(/Entraram sozinhos agora: Salário/).isVisible(), 'salário entrou sozinho');
  ok(await main.getByText('Lança sozinho').count() >= 1, 'selo de lançar sozinho');
  await p.screenshot({ path: path.join(shots, `5-auto${cel}.png`), fullPage: true });
  ok(await main.getByText('Próximos 30 dias').isVisible(), 'previsão aparece');

  // Visão geral avisa e não grava nada sozinha.
  await p.evaluate(() => { location.hash = 'visao'; }); await espera();
  ok(await main.getByText(/lançamentos? automáticos? cheg/).isVisible(), 'aviso na Visão geral');
  await p.screenshot({ path: path.join(shots, `6-visao${cel}.png`), fullPage: true });
  await main.getByRole('button', { name: 'Ver e lançar' }).click(); await espera();
  ok(await main.locator('h1').innerText() === 'Lançamentos automáticos', 'botão do aviso abre a tela');

  // Editar e excluir.
  await main.getByRole('button', { name: 'Editar Aluguel' }).click(); d = dlg(); await d.getByText('Acaba depois de algumas vezes').click(); await d.getByLabel('Quantas vezes, contando a primeira').fill('12'); await d.getByRole('button', { name: 'Salvar' }).click(); await espera();
  ok(await main.getByText(/12 vezes/).isVisible(), 'edição muda o fim');
  await main.getByRole('button', { name: 'Excluir Geladeira' }).click(); await dlg().getByRole('button', { name: 'Excluir' }).click(); await espera();
  ok(await main.getByText('Geladeira 1/3').count() === 0, 'regra excluída some');
  // Tela resumida: sem a chave dos testes, o resumo no topo e o "Ver detalhes" fechado.
  await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); for (const k of Object.keys(localStorage)) if (k.startsWith('gaveta-det-')) localStorage.removeItem(k); });
  await p.evaluate(() => { location.hash = 'visao'; }); await espera(); await p.evaluate(() => { location.hash = 'recorrentes'; }); await espera();
  ok(await main.locator('.resumo-tela .resumo-rot').textContent() === 'Lançamentos automáticos' && /regras? ativas?/.test(await main.locator('.resumo-tela .resumo-valor').textContent()), 'resumo: quantas regras ativas');
  ok((await main.locator('details.ver-detalhes').evaluateAll(ds => ds.map(d => d.open))).every(x => !x), '"Ver detalhes" começa fechado');
  ok(!await main.getByText('Próximos 30 dias').isVisible() && await main.getByRole('heading', { name: /^Suas regras/ }).isVisible(), 'regras à vista, previsão recolhida');
  await p.screenshot({ path: path.join(shots, `7-final${cel}.png`), fullPage: true });
  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); process.exit(1); });
