// Teste de fumaça com interações do Fechamento do mês (aviso do dia 1º, cartão da Visão geral, sugestão aplicada e desfeita, anotação, compartilhar)
// e do Fechamento do ano (retrospectiva, os 6 passos do plano de 2027, aplicar com prévia, aplicar de novo, desfazer e a lista do começo do ano).
// A data do navegador fica fixa em 01/12/2026 para o aviso aparecer (os dados fictícios têm setembro, outubro e novembro de 2026).
// Baseado em tests/fumaca.cjs: abre o app no modo local, com dados fictícios, visita as telas pedidas e falha se houver erro no console.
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
  await p.clock.setFixedTime(new Date('2026-12-01T10:00:00'));
  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const c of await p.locator('form input[type=checkbox]').all()) await c.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor();
  await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());

  const shot = async n => { if (shots) await p.screenshot({ path: path.join(shots, n + '.png'), fullPage: true }); };
  const ok = (c, m) => { if (!c) { if (shots) p.screenshot({ path: path.join(shots, 'falha.png'), fullPage: true }).catch(() => {}); throw new Error('Falhou: ' + m); } console.log('ok: ' + m); };
  const dlg = () => p.locator('dialog[open]'), vai = async t => { await p.evaluate(t => { location.hash = t; }, t); await p.waitForTimeout(500); };
  await vai('visao');
  ok(await p.getByText('O fechamento de novembro está pronto.').count() === 1, 'aviso do dia 1º na Visão geral');
  ok(await p.locator('section.fech-cartao h2', { hasText: 'Fechamento de novembro' }).count() === 1, 'cartão do fechamento na Visão geral');
  await shot('visao-dia1');
  await p.locator('li.nota', { hasText: 'O fechamento de novembro está pronto.' }).getByRole('button').click(); await p.waitForTimeout(500);
  ok(await p.locator('main h1').first().innerText() === 'Fechamento do mês', 'aviso abre o fechamento');
  ok(await p.getByText(/Em novembro entraram R\$ [\d.]+ e saíram/).count() === 1, 'frase de entradas e saídas');
  ok(await p.locator('.fech-frases li').count() >= 4 && await p.locator('.fech-frases li').count() <= 6, 'de 4 a 6 frases no topo');
  ok(await p.getByText(/Veio acima do normal: Lazer/).count() === 1, 'sem plano, compara com o normal');
  await shot('fechamento-sem-plano');
  await vai('visao');
  ok(await p.getByText('O fechamento de novembro está pronto.').count() === 0, 'aviso some depois de abrir');
  ok(await p.locator('section.fech-cartao').getByRole('button', { name: 'Abrir de novo' }).count() === 1, 'cartão continua nos primeiros dias');
  // Plano por envelopes com um limite baixo para Lazer
  await vai('plano');
  await p.locator('#card-envelopes').getByRole('button', { name: 'Usar este' }).click(); await p.waitForTimeout(400);
  await p.getByRole('button', { name: 'Definir envelopes' }).first().click();
  await dlg().getByLabel('Lazer').fill('100,00'); await dlg().getByRole('button', { name: 'Salvar' }).click(); await p.waitForTimeout(400);
  await vai('fechamento');
  ok(await p.getByText(/Passou do planejado: Lazer/).count() === 1, 'com envelopes, estouro pelo plano');
  const sug = p.locator('li.sug', { hasText: 'Lazer: passou' });
  ok(await sug.count() === 1, 'sugestão de subir o envelope');
  await sug.getByRole('button').first().click();
  ok(await dlg().getByText(/O envelope de Lazer passa de R\$\s100,00 para/).count() === 1, 'confirmação mostra a mudança');
  await dlg().getByRole('button', { name: 'Aplicar' }).click(); await p.waitForTimeout(400);
  ok(await sug.getByText('Aplicada').count() === 1, 'sugestão aplicada');
  ok(await p.getByText(/Passou do planejado: Lazer/).count() === 1, 'o mês segue comparado com o plano que valia nele');
  await shot('fechamento-aplicada');
  await p.locator('#toast button', { hasText: 'Desfazer' }).click(); await p.waitForTimeout(400);
  ok(await sug.getByText('Aplicada').count() === 0, 'desfazer pelo aviso');
  // Anotação do mês (a mesma do kakebo)
  await p.locator('#fech-nota').fill('Menos delivery.'); await p.getByRole('button', { name: 'Salvar anotação' }).click(); await p.waitForTimeout(400);
  await vai('visao'); await vai('fechamento');
  ok(await p.locator('#fech-nota').inputValue() === 'Menos delivery.', 'anotação salva');
  // Compartilhar: a pessoa vê o texto antes
  await p.getByRole('button', { name: 'Compartilhar resumo' }).click();
  const txt = await dlg().locator('pre').innerText();
  ok(/Entrou: R\$/.test(txt) && !/Lazer/.test(txt), 'texto de compartilhar só com totais');
  await dlg().getByRole('button', { name: 'Fechar' }).click();
  // Outro mês
  await p.getByLabel('Mês fechado').selectOption('2026-10'); await p.waitForTimeout(400);
  ok(await p.getByText(/Em outubro entraram/).count() === 1, 'seletor de mês');
  await shot('fechamento-outubro');
  // Tela enxuta: sem a chave que abre tudo, sobrou ou faltou fica no topo e o resto começa fechado.
  await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); Object.keys(localStorage).filter(k => k.startsWith('gaveta-det-')).forEach(k => localStorage.removeItem(k)); });
  await vai('visao'); await vai('fechamento');
  ok(await p.locator('main .resumo-tela .resumo-valor').getByText(/^(Sobrou|Faltou) R\$/).isVisible(), 'resumo do mês: sobrou ou faltou');
  ok(await p.locator('main details.ver-detalhes').count() === 1 && !(await p.locator('main details.ver-detalhes').evaluate(d => d.open)) && await p.locator('.fech-frases').isHidden(), 'detalhes do mês começam fechados');
  await shot('fechamento-enxuta');
  await p.evaluate(() => localStorage.setItem('gaveta-detalhes-abertos', '1'));

  // ---------- Fechamento do ano e planejamento de 2027 (data fixa em 28/12/2026) ----------
  await p.clock.setFixedTime(new Date('2026-12-28T10:00:00'));
  const larg = async m => ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'sem rolagem lateral: ' + m);
  const muda = async (loc, v) => { await loc.fill(v); await loc.dispatchEvent('change'); await p.waitForTimeout(350); };
  const prox = async () => { await p.locator('#fech-prox').click(); await p.waitForTimeout(350); };
  await vai('visao');
  ok(await p.getByText('Feche 2026 e planeje 2027.').count() === 1, 'aviso do ano na Visão geral');
  await p.locator('li.nota', { hasText: 'Feche 2026 e planeje 2027.' }).getByRole('button').click(); await p.waitForTimeout(500);
  ok(await p.locator('main h1').first().innerText() === 'Fechamento do ano', 'aviso abre o fechamento do ano');
  ok(await p.getByRole('tab', { name: 'Ano' }).getAttribute('aria-selected') === 'true', 'aba Ano escolhida');
  ok(await p.getByRole('heading', { name: 'Seu 2026 desde setembro' }).count() === 1, 'ano incompleto: desde setembro');
  ok(await p.locator('.fech-numeros > div').count() >= 4, 'números do ano');
  ok(await p.getByText(/Em 2026 \(desde setembro\) entraram R\$/).count() === 1, 'frase do ano');
  await p.getByText('Ver mês a mês').click(); ok(await p.locator('.fech-meses tbody tr').count() >= 3, 'mês a mês');
  await larg('retrospectiva'); await shot('ano-retrospectiva');
  ok(await p.getByRole('heading', { name: 'Planeje 2027' }).count() === 1, 'roteiro de 2027');
  // Passo 1: renda com o reajuste do mínimo
  ok(await p.getByRole('heading', { name: 'Passo 1 de 6: Renda' }).count() === 1, 'passo 1');
  await muda(p.locator('#fech-renda'), '1.621,00');
  await p.locator('#fech-r-minimo').check(); await p.waitForTimeout(350);
  ok(await p.locator('.fech-resultado').innerText().then(t => /Renda de 2027: R\$\s1\.743,00 por mês/.test(t)), 'reajuste do mínimo: 1.621 vira 1.743');
  ok(await p.getByText('Decreto 13.219', { exact: false }).count() === 1, 'fonte do salário mínimo');
  await muda(p.locator('#fech-renda'), '5.000,00'); await p.locator('#fech-r-igual').check(); await p.waitForTimeout(350);
  await prox();
  // Passo 2: 13º e férias
  await p.locator('#fech-13').selectOption('11'); await p.waitForTimeout(350); await p.locator('#fech-ferias').selectOption('7'); await p.waitForTimeout(350);
  ok(await p.getByText('1ª parcela do 13º', { exact: true }).count() === 1 && await p.getByText('Terço de férias', { exact: true }).count() === 1, '13º em duas parcelas e terço de férias');
  await larg('passo 2'); await prox();
  // Passo 3: despesas do ano com o IPVA pelo final da placa
  ok(await p.getByRole('heading', { name: 'Passo 3 de 6: Despesas do ano' }).count() === 1, 'passo 3');
  if (!await p.locator('#fech-uf').count()) { await p.locator('#fech-incluir').selectOption('ipva'); await p.getByRole('button', { name: 'Incluir', exact: true }).click(); await p.waitForTimeout(400); }
  await p.locator('#fech-uf').selectOption('MG'); await p.waitForTimeout(350); await p.locator('#fech-final').selectOption('7'); await p.waitForTimeout(350);
  ok(await p.getByText('À vista até 18/02/2027.').count() === 1, 'IPVA MG final 7 à vista em 18/02');
  const iv = p.locator('.fech-despesas li', { hasText: 'IPVA' }).locator('input[inputmode=decimal]'); await muda(iv, '1.800,00');
  await p.locator('#fech-ipva-parc').selectOption('3'); await p.waitForTimeout(350);
  ok(await p.getByText('Vencimentos: 18/02/2027, 18/03/2027, 19/04/2027.').count() === 1, 'IPVA em 3 parcelas');
  ok(await p.locator('.fech-resultado').innerText().then(t => /Guardar R\$/.test(t)), 'quanto guardar por mês nas caixinhas');
  await larg('passo 3'); await shot('ano-despesas'); await prox();
  // Passo 4: uma meta
  await p.locator('#fech-nova-meta').click(); await p.waitForTimeout(350);
  await muda(p.locator('#fech-mn-0'), 'Viagem'); await muda(p.locator('#fech-mv-0'), '6.000,00'); await p.locator('#fech-md-0').selectOption('2027-06'); await p.waitForTimeout(350);
  ok(await p.locator('.fech-meta').innerText().then(t => /Guardar R\$\s1\.000,00 por mês por 6 meses/.test(t)), 'meta: R$ 1.000 por mês');
  await larg('passo 4'); await prox();
  // Passo 5: tetos pela mediana
  ok(await p.locator('.fech-tetos li').count() >= 2, 'tetos sugeridos');
  ok(await p.locator('#fech-env').count() === 0 && await p.getByText(/Lazer/).count() >= 1, 'com envelopes (da parte do mês), os tetos viram os envelopes');
  await larg('passo 5'); await prox();
  // Passo 6: cabe? e aplicar com prévia
  ok(await p.locator('.fech-cabe .total').count() === 1, 'conta do cabe');
  await larg('passo 6'); await shot('ano-cabe');
  await p.locator('#fech-aplicar').click();
  ok(await dlg().getByText(/Nova meta: Viagem, R\$ 6\.000 até junho de 2027/).count() === 1, 'prévia mostra a meta');
  ok(await dlg().getByText(/Nova despesa do ano: IPVA, R\$ 1\.800 em 3 parcelas a partir de fevereiro/).count() === 1, 'prévia mostra o IPVA');
  ok(await dlg().getByText(/^Envelope de /).count() >= 1, 'prévia mostra os envelopes');
  await dlg().getByRole('button', { name: 'Aplicar' }).click(); await p.waitForTimeout(500);
  ok(await p.locator('.fech-roteiro .etiqueta', { hasText: 'Aplicado em 28/12/2026' }).count() === 1, 'aplicado');
  await vai('metas'); ok(await p.getByText('Viagem').count() >= 1, 'meta criada em Reserva e caixinhas');
  await vai('anuais'); ok(await p.locator('li.anuais-item h3', { hasText: 'IPVA' }).count() === 1, 'IPVA nas despesas do ano');
  await vai('fechamento'); ok(await p.getByRole('heading', { name: 'Passo 6 de 6: Cabe?' }).count() === 1, 'volta ao passo onde parou');
  // Aplicar de novo não duplica
  await p.locator('#fech-aplicar').click(); await dlg().getByRole('button', { name: 'Aplicar' }).click().catch(() => {}); await p.waitForTimeout(500);
  await vai('anuais'); ok(await p.locator('li.anuais-item h3', { hasText: 'IPVA' }).count() === 1, 'aplicar de novo não duplica');
  await vai('fechamento'); await p.locator('.fech-navega').getByRole('button', { name: 'Desfazer' }).click(); await dlg().getByRole('button', { name: 'Desfazer' }).click(); await p.waitForTimeout(500);
  ok(await p.locator('.fech-roteiro .etiqueta', { hasText: 'Aplicado' }).count() === 0, 'desfeito');
  await vai('anuais'); ok(await p.locator('li.anuais-item h3', { hasText: 'IPVA' }).count() === 0, 'desfazer tira o IPVA criado');
  // Para começar 2027
  await vai('fechamento');
  ok(await p.getByRole('heading', { name: 'Para começar 2027' }).count() === 1, 'lista do começo do ano');
  ok(await p.getByText(/\(MG, final 7\)/).count() === 1, 'IPVA com a data da placa na lista');
  ok(await p.locator('.fech-lembretes .etiqueta', { hasText: 'a confirmar' }).count() >= 2, 'datas não publicadas marcadas');
  ok(await p.locator('.fech-esquecido').getByRole('button', { name: 'Conferir' }).count() === 1, 'passo Dinheiro esquecido');
  await larg('começo do ano'); await shot('ano-comeco');
  await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); Object.keys(localStorage).filter(k => k.startsWith('gaveta-det-')).forEach(k => localStorage.removeItem(k)); });
  await vai('visao'); await vai('fechamento');
  ok(await p.locator('main .resumo-tela .resumo-valor').getByText(/^(Sobrou|Faltou) R\$/).isVisible() && await p.getByRole('heading', { name: 'Planeje 2027' }).isVisible(), 'resumo do ano no topo e o roteiro à vista');
  ok(await p.locator('main details.ver-detalhes').evaluateAll(ds => ds.length === 2 && ds.every(d => !d.open)) && await p.locator('.fech-numeros').isHidden(), 'detalhes do ano começam fechados');
  await shot('ano-enxuta');
  await p.evaluate(() => localStorage.setItem('gaveta-detalhes-abertos', '1'));
  await p.getByRole('tab', { name: 'Mês' }).click(); await p.waitForTimeout(400);
  ok(await p.locator('main h1').first().innerText() === 'Fechamento do mês', 'aba Mês');
  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); process.exit(1); });
