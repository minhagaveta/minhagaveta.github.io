// Teste de fumaça da tela Compras grandes: fila de desejos (horas de trabalho, espera, preço anotado, Black Friday, "Ainda quer?",
// cofrinho, desfazer) e garantias (cadastrar a partir do desejo comprado, linha do tempo, deu defeito, texto pronto e o atalho do Mercado).
// Uso: CHROME=/tmp/chromium node tests/fumaca-compras.cjs [pasta-das-fotos|-]   (CELULAR=1 para o tamanho de celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '', PW = 'uma frase bem longa 1';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
(async () => {
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, br = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), errs = [];
  const c = await br.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  await c.clock.setFixedTime(new Date('2026-12-31T23:30:00')); // perto da meia-noite: depois o relógio passa para 01/01 e um desejo de 24 h termina a espera
  p.on('pageerror', e => errs.push('pageerror: ' + e.message)); p.on('console', m => m.type() === 'error' && !/ERR_TUNNEL_CONNECTION_FAILED|Failed to load resource/.test(m.text()) && errs.push('console: ' + m.text()));
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' }));
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); localStorage.setItem('gaveta-visao-mais', '1'); localStorage.setItem('gaveta-detalhes-abertos', '1'); localStorage.setItem('gaveta-sem-redirecionar', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); } catch {} });
  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const x of await p.locator('form input[type=checkbox]').all()) await x.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor();
  await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());

  const shot = async n => { if (shots) await p.screenshot({ path: path.join(shots, n + (process.env.CELULAR ? '-cel' : '') + '.png'), fullPage: true }); };
  const ok = (v, m) => { if (!v) throw new Error('Falhou: ' + m); console.log('ok: ' + m); };
  const dlg = () => p.locator('dialog[open]'), espera = () => p.waitForTimeout(350), ir = async t => { await p.evaluate(t => { location.hash = t; }, t); await p.waitForTimeout(500); };
  const cartao = n => p.locator('.cp-cartao', { hasText: n });
  const desfaz = async () => { await p.locator('#toast button', { hasText: 'Desfazer' }).click(); await espera(); };

  await ir('compras');
  ok(await p.locator('main h1', { hasText: 'Compras grandes' }).count() === 1, 'tela abre por location.hash');
  ok(await p.getByRole('tab', { name: 'Desejos' }).getAttribute('aria-selected') === 'true' && await p.getByRole('tab', { name: 'Garantias' }).count() === 1, 'abas Desejos | Garantias');
  ok(await p.getByText(/Nada na fila/).count() === 1, 'fila vazia com explicação');
  // Desejo 1: com Black Friday e 24 h de espera
  await p.locator('.cab').getByRole('button', { name: 'Desejo' }).click();
  await dlg().getByLabel('O que você quer comprar').fill('Fone sem fio'); await dlg().getByLabel('Preço', { exact: true }).fill('300'); await espera();
  ok(await dlg().getByText(/Sugestão: esperar/).count() === 1, 'sugere a espera pelo preço');
  const comHoras = await dlg().getByText(/h de trabalho/).count() > 0; console.log(comHoras ? 'ok: preço em horas de trabalho no formulário' : 'aviso: sem renda nos dados fictícios (linha de horas escondida)');
  await dlg().getByLabel('Esperar antes de decidir').selectOption('1'); await dlg().getByRole('checkbox', { name: /Black Friday/ }).check();
  await dlg().getByRole('button', { name: 'Pôr na fila' }).click(); await espera();
  ok(await cartao('Fone sem fio').count() === 1, 'desejo entrou na fila');
  ok(await cartao('Fone sem fio').getByText('Black Friday', { exact: true }).count() === 1, 'selo Black Friday');
  ok(await cartao('Fone sem fio').locator('[role=progressbar]').count() === 1 && await cartao('Fone sem fio').getByText(/Falta 1 dia/).count() === 1, 'barra da espera');
  // Desejo 2
  await p.locator('.cab').getByRole('button', { name: 'Desejo' }).click();
  await dlg().getByLabel('O que você quer comprar').fill('Cadeira de escritório'); await dlg().getByLabel('Preço', { exact: true }).fill('900,00'); await dlg().getByLabel('Esperar antes de decidir').selectOption('1');
  await dlg().getByRole('button', { name: 'Pôr na fila' }).click(); await espera();
  ok(await p.locator('.cp-cartao').count() === 2, 'dois desejos na fila');
  // Preço anotado
  await cartao('Fone sem fio').getByRole('button', { name: 'Anotar preço de hoje' }).click();
  await dlg().getByLabel('Preço visto').fill('280'); await dlg().getByLabel('Loja (opcional)').fill('Loja A'); await dlg().getByRole('button', { name: 'Anotar' }).click(); await espera();
  ok(await cartao('Fone sem fio').getByText('Preços anotados (1)').count() === 1, 'histórico de preço');
  ok(await cartao('Fone sem fio').getByText(/R\$\s280,00/).count() >= 1, 'preço atual é o anotado');
  // Filtro da Black Friday
  await p.getByRole('button', { name: 'Black Friday 2027' }).click(); await espera();
  ok(await p.locator('.cp-cartao').count() === 1 && await cartao('Fone sem fio').count() === 1, 'filtro Black Friday 2027');
  ok(await p.getByText(/26\/11\/2027/).count() >= 1, 'data da Black Friday 2027');
  await p.getByRole('button', { name: 'Na fila' }).click(); await espera();
  // Desistir e desfazer
  await cartao('Cadeira').getByRole('button', { name: 'Não quero mais' }).click(); await espera();
  ok(await cartao('Cadeira').count() === 0 && await p.getByText(/R\$\s900,00 ficaram com você/).count() === 1, 'não quero mais');
  await desfaz(); ok(await cartao('Cadeira').count() === 1, 'desfazer a decisão');
  await shot('compras-fila');

  // Passa da meia-noite: a espera de 24 h acabou
  await c.clock.setFixedTime(new Date('2027-01-01T00:10:00')); await ir('visao'); await ir('compras');
  ok(await cartao('Fone sem fio').getByText('A espera acabou. Ainda quer?').count() === 1, '"Ainda quer?" no fim da espera');
  ok(await p.getByText(/2 desejos esperam a sua decisão/).count() === 1, 'resumo da fila');
  // Tela enxuta: sem a chave que abre tudo, a fila fica no topo e o resto começa fechado.
  await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); Object.keys(localStorage).filter(k => k.startsWith('gaveta-det-')).forEach(k => localStorage.removeItem(k)); });
  await ir('visao'); await ir('compras');
  ok(await p.locator('main .resumo-tela .resumo-valor').innerText() === '2' && await p.locator('main .resumo-tela').getByText(/2 desejos esperam a sua decisão/).isVisible() && await cartao('Fone sem fio').isVisible(), 'desejos: resumo da fila com os cartões à vista');
  ok(await p.locator('main details.ver-detalhes').evaluateAll(ds => ds.length === 1 && !ds[0].open) && await p.locator('main .trio').isHidden(), 'desejos: detalhes começam fechados');
  await shot('compras-enxuta');
  await p.evaluate(() => localStorage.setItem('gaveta-detalhes-abertos', '1')); await ir('visao'); await ir('compras');
  await cartao('Fone sem fio').getByRole('button', { name: 'Quero, vou juntar' }).click(); await espera();
  ok(await p.getByText(/Cofrinho "Fone sem fio" criado/).count() === 1, 'virou cofrinho');
  ok(await cartao('Fone sem fio').getByRole('button', { name: 'Ver o cofrinho' }).count() === 1, 'cartão mostra o cofrinho');
  await ir('metas'); ok(await p.getByText('Fone sem fio').count() >= 1, 'cofrinho aparece em Reserva e caixinhas'); await ir('compras');
  // Comprar e guardar a garantia
  await cartao('Cadeira').getByRole('button', { name: 'Quero e já tenho o dinheiro' }).click(); await espera();
  ok(await dlg().getByText(/art\. 49/).count() === 1, 'lembra o arrependimento ao comprar');
  await dlg().getByRole('button', { name: 'Guardar a garantia' }).click(); await p.waitForTimeout(500);
  ok(await dlg().getByLabel('O que você comprou').inputValue() === 'Cadeira de escritório', 'garantia já vem com o nome do desejo');
  ok(await dlg().getByText(/Guarde a nota fiscal/).count() === 1, 'pede para guardar a nota no e-mail ou no celular');
  await dlg().getByLabel('Loja', { exact: true }).fill('Loja Online'); await dlg().getByRole('radio', { name: /internet/ }).check();
  await dlg().getByRole('button', { name: 'Guardar', exact: true }).click(); await p.waitForTimeout(600);
  ok(await p.getByRole('tab', { name: 'Garantias' }).getAttribute('aria-selected') === 'true', 'vai para a aba Garantias');
  const g = cartao('Cadeira de escritório');
  ok(await g.getByText('Pode desistir até').count() === 1 && await g.getByText('Garantia do fabricante até').count() === 1 && await g.getByText('Garantia legal até').count() === 1, 'linha do tempo com os 3 prazos');
  ok(await g.getByText(/07\/01\/2027/).count() >= 1, 'arrependimento até o 6º dia (01/01 + 6)');
  ok(await g.getByText(/31\/03\/2028/).count() >= 1, 'legal de 90 dias depois dos 12 meses do fabricante');
  // Deu defeito
  await g.getByRole('button', { name: 'Deu defeito' }).click();
  await dlg().getByLabel('Entregou para conserto em (opcional)').fill('2027-01-01'); await dlg().getByLabel('Protocolo (opcional)').fill('OS-123');
  await dlg().getByRole('button', { name: 'Anotar' }).click(); await espera();
  ok(await g.getByText(/prazo de 30 dias do conserto vai até 31\/01\/2027/).count() === 1, 'conta os 30 dias do conserto');
  ok(await g.getByRole('button', { name: 'Atualizar conserto' }).count() === 1, 'botão para atualizar o conserto');
  // Texto pronto
  await g.getByRole('button', { name: 'Texto pronto' }).click();
  const tx = await dlg().getByLabel('Texto pronto').inputValue();
  ok(/Cadeira de escritório/.test(tx) && /art\. 49/.test(tx) && !/CPF/.test(tx), 'texto pronto do arrependimento');
  await dlg().getByLabel('Para quê').selectOption('defeito'); ok(/conserto/.test(await dlg().getByLabel('Texto pronto').inputValue()), 'texto pronto do defeito');
  ok(await dlg().locator('a[href="https://www.consumidor.gov.br/"]').count() === 1, 'link oficial do consumidor.gov.br');
  await shot('compras-texto');
  await dlg().getByRole('button', { name: 'Fechar' }).click(); await espera();
  await shot('compras-garantias');
  await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); Object.keys(localStorage).filter(k => k.startsWith('gaveta-det-')).forEach(k => localStorage.removeItem(k)); });
  await ir('visao'); await ir('compras');
  if (await p.getByRole('tab', { name: 'Garantias' }).getAttribute('aria-selected') !== 'true') { await p.getByRole('tab', { name: 'Garantias' }).click(); await espera(); }
  ok(await p.locator('main .resumo-tela .resumo-valor').innerText() === '1 compra' && await cartao('Cadeira de escritório').isVisible(), 'garantias: resumo com as compras na garantia e o cartão à vista');
  ok(await p.locator('main details.ver-detalhes').evaluateAll(ds => ds.length === 1 && !ds[0].open) && await p.getByText('Como os prazos são contados').isHidden(), 'garantias: detalhes começam fechados');
  await shot('garantias-enxuta');
  await p.evaluate(() => localStorage.setItem('gaveta-detalhes-abertos', '1'));
  await p.getByRole('tab', { name: 'Desejos' }).click(); await espera(); await p.getByRole('tab', { name: 'Garantias' }).click(); await espera();
  // Arquivar e desfazer
  await g.getByRole('button', { name: 'Arquivar' }).click(); await espera();
  ok(await p.getByText('Arquivadas (1)').count() === 1, 'arquivar'); await desfaz(); ok(await p.getByText('Arquivadas (1)').count() === 0, 'desarquivar com desfazer');
  // De volta aos desejos: decididos
  await p.getByRole('tab', { name: 'Desejos' }).click(); await espera();
  await p.getByRole('button', { name: 'Decididos' }).click(); await espera();
  ok(await cartao('Cadeira').getByText(/Comprado em 01\/01\/2027/).count() === 1, 'decididos mostra o comprado');
  await p.getByRole('button', { name: 'Na fila' }).click(); await espera();

  // Atalho no Mercado: "Guardar garantia" no detalhe de uma compra
  const NOTA = fs.readFileSync(path.join(__dirname, 'mercado.test.js'), 'utf8').match(/const NOTA = `([\s\S]*?)`;/)[1];
  await ir('mercado'); await p.getByRole('button', { name: /Ler cupom/ }).click(); await espera();
  await p.getByLabel('Texto da nota').fill(NOTA); await p.getByRole('button', { name: 'Ler os itens' }).click(); await espera();
  await p.getByLabel('Data da compra').fill('2027-01-01'); await p.getByRole('button', { name: 'Guardar a compra' }).click(); await espera();
  await p.getByRole('button', { name: 'Guardar garantia' }).click(); await p.waitForTimeout(700);
  ok(await p.locator('main h1', { hasText: 'Compras grandes' }).count() === 1 && await dlg().getByLabel('Loja', { exact: true }).inputValue() !== '', 'Mercado abre a garantia já com a loja');
  ok(await dlg().getByLabel('Data da compra').inputValue() === '2027-01-01', 'e com a data da compra');
  await dlg().getByRole('button', { name: 'Cancelar' }).click(); await espera();

  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); process.exit(1); });
