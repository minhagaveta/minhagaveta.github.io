// Teste de fumaça com interações da tela Despesas do ano (modelos, sugestão do extrato, guardar, desfazer, conta a vencer, pagar, excluir).
// Data fixa em 22/12/2026 para os vencimentos de janeiro caírem dentro dos 30 dias do aviso.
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
  await c.clock.setFixedTime(new Date('2026-12-22T12:00:00'));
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

  const shot = async n => { if (shots) await p.screenshot({ path: path.join(shots, n + '.png'), fullPage: true }); };
  const ok = (c, m) => { if (!c) throw new Error('Falhou: ' + m); console.log('ok: ' + m); };
  const dlg = () => p.locator('dialog[open]'), espera = () => p.waitForTimeout(300), ir = async t => { await p.evaluate(t => { location.hash = t; }, t); await p.waitForTimeout(500); };
  await ir('anuais');
  ok(await p.getByText('Monte o calendário das despesas do ano.').count() === 1, 'tela vazia com convite');
  ok(await p.getByText('O 13º salário ajuda').count() === 1, 'texto do 13º');
  // Modelo IPVA, à vista
  await p.locator('.anuais-modelos').getByRole('button', { name: 'IPVA', exact: true }).click();
  ok(await dlg().getByText(/varia por estado|variam por estado/).count() === 1, 'dica do modelo');
  await dlg().getByLabel('Valor estimado').fill('1.800,00'); await dlg().getByLabel('Como vai pagar').selectOption('1'); await dlg().getByLabel('Dia do vencimento (opcional)').fill('20');
  await dlg().getByRole('button', { name: 'Incluir' }).click(); await espera();
  ok(await p.locator('li.anuais-item h3', { hasText: 'IPVA' }).count() === 1, 'IPVA incluído');
  ok((await p.locator('.resumo-tela .resumo-valor').innerText()).replace(/\s/g, ' ') === 'R$ 1.800', 'total por mês: só dezembro até janeiro');
  // Férias pelo achado (Hotel Serra no cartão fictício) no extrato, usando os valores do ano passado
  await p.locator('li.item-lista', { hasText: 'Férias e viagem' }).getByRole('button', { name: 'Incluir' }).click();
  ok(await dlg().getByText(/Pelos seus lançamentos do último ano/).count() === 1, 'sugestão pelos lançamentos');
  await dlg().getByRole('button', { name: 'Usar esses valores' }).click(); await espera();
  ok(await dlg().getByLabel('Valor estimado').inputValue() === '540,00', 'valor do ano passado preenchido');
  await dlg().locator('.anuais-meses label', { hasText: 'Nov' }).click(); await dlg().locator('.anuais-meses label', { hasText: 'Jan' }).click(); // troca novembro por janeiro
  await dlg().getByLabel('Valor estimado').fill('600,00');
  await dlg().getByRole('button', { name: 'Incluir' }).click(); await espera();
  // Dia das Mães e dos Pais: dois meses
  await p.locator('.anuais-modelos').getByRole('button', { name: 'Dia das Mães e dos Pais' }).click();
  await dlg().getByLabel('Valor de cada vez').fill('200'); await dlg().getByRole('button', { name: 'Incluir' }).click(); await espera();
  ok(await p.getByText(/R\$\s200,00 cada vez em maio e agosto/).count() === 1, 'despesa em dois meses');
  ok(await p.getByText(/Janeiro concentra R\$\s2\.400/).count() === 1, 'mês mais pesado destacado');
  ok(await p.locator('.anuais-cal li.pesado').count() === 1, 'barra do mês mais pesado');
  // Guardar e desfazer
  const ipva = p.locator('li.anuais-item', { hasText: 'IPVA' });
  await ipva.getByRole('button', { name: 'Guardar', exact: true }).click(); await dlg().getByLabel('Valor guardado').fill('900'); await dlg().getByRole('button', { name: 'Guardar' }).click(); await espera();
  ok(await ipva.getByText('Guardado R$ 900,00 de R$ 1.800,00. Faltam R$ 900,00.').count() === 1, 'guardado reduz o que falta');
  await p.locator('#toast button', { hasText: 'Desfazer' }).click(); await espera();
  ok(await ipva.getByText(/Guardado R\$\s0,00 de R\$\s1\.800,00/).count() === 1, 'desfazer pelo aviso');
  await ipva.getByRole('button', { name: 'Guardar', exact: true }).click(); await dlg().getByLabel('Valor guardado').fill('900'); await dlg().getByRole('button', { name: 'Guardar' }).click(); await espera();
  await shot('anuais-lista');
  // Visão geral: aviso de 30 dias e bloco
  await ir('visao');
  ok(await p.getByText('IPVA de R$ 1.800 vence em 20/01/2027; você guardou R$ 900.').count() === 1, 'aviso 30 dias antes');
  ok(await p.locator('section.folha h2', { hasText: 'Despesas do ano' }).count() === 1, 'bloco na Visão geral');
  await shot('visao-anuais');
  // Conta a vencer
  await ir('anuais');
  await ipva.getByRole('button', { name: 'Criar conta a vencer' }).click();
  ok(await dlg().getByLabel('Data do vencimento').inputValue() === '2027-01-20', 'data da conta pelo dia escolhido');
  await dlg().getByRole('button', { name: 'Criar conta' }).click(); await espera();
  ok(await ipva.getByText('Conta a vencer criada para 20/01/2027.').count() === 1, 'conta ligada à despesa');
  await ir('contas'); ok(await p.locator('li.conta', { hasText: 'IPVA' }).count() === 1, 'conta aparece em Contas a vencer');
  // Paguei e desfazer pelo histórico
  await ir('anuais');
  await ipva.getByRole('button', { name: 'Paguei jan/27' }).click(); await espera();
  ok(await ipva.getByText('vence em jan/28').count() === 1, 'próximo vencimento no ano seguinte');
  ok(await ipva.getByText(/Guardado R\$\s0,00/).count() === 1, 'pagamento usa o guardado');
  await ipva.locator('summary').click(); await ipva.getByRole('button', { name: 'Desfazer o pagamento de jan/27' }).click(); await espera();
  ok(await ipva.getByText('Guardado R$ 900,00 de R$ 1.800,00. Faltam R$ 900,00.').count() === 1, 'pagamento desfeito');
  // Premissa: contar o mês do vencimento
  await p.getByText('Como o app calcula').click(); await p.getByRole('checkbox', { name: /Contar também o mês do vencimento/ }).click(); await espera();
  ok(await p.getByText(/Guarde R\$\s450,00 por mês até janeiro/).count() === 1, 'premissa editável muda o cálculo');
  // Editar e excluir com desfazer
  await ipva.getByRole('button', { name: 'Editar IPVA' }).click(); await dlg().getByLabel('Como vai pagar').selectOption('3'); await dlg().getByRole('button', { name: 'Salvar' }).click(); await espera();
  ok(await ipva.getByText(/em 3 parcelas de R\$\s600,00/).count() === 1, 'edição para parcelas');
  ok(await p.locator('.anuais-cal li', { hasText: 'IPVA 2/3' }).count() === 1, 'parcelas no calendário');
  await shot('anuais-fim');
  const mat = p.locator('li.anuais-item', { hasText: 'Férias e viagem' });
  await mat.getByRole('button', { name: 'Excluir Férias e viagem' }).click(); await dlg().getByRole('button', { name: 'Excluir' }).click(); await espera();
  ok(await p.locator('li.anuais-item', { hasText: 'Férias e viagem' }).count() === 0, 'despesa excluída');
  await p.locator('#toast button', { hasText: 'Desfazer' }).click(); await espera();
  ok(await p.locator('li.anuais-item', { hasText: 'Férias e viagem' }).count() === 1, 'exclusão desfeita');
  // IPVA pelo final da placa (MG, final 7): fevereiro, dia 18, 3 parcelas
  await ipva.getByRole('button', { name: 'Editar IPVA' }).click();
  await dlg().getByLabel('Estado').selectOption('MG'); await dlg().getByLabel('Final da placa').selectOption('7'); await espera();
  ok(await dlg().getByText(/Vencimentos: 18\/02\/2027, 18\/03\/2027, 19\/04\/2027/).count() === 1, 'datas do IPVA pela placa');
  ok(await dlg().getByLabel('Dia do vencimento (opcional)').inputValue() === '18' && await dlg().getByRole('checkbox', { name: 'Fev' }).isChecked(), 'mês e dia preenchidos pela placa');
  await dlg().getByRole('button', { name: 'Salvar' }).click(); await espera();
  ok(await ipva.getByText(/em fevereiro, em 3 parcelas/).count() === 1, 'IPVA salvo com o mês da placa');
  // Tela resumida (anuais): sem a chave que abre tudo, o resumo aparece e o "Ver detalhes" começa fechado.
  await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); for (const k of Object.keys(localStorage)) if (k.startsWith('gaveta-det-')) localStorage.removeItem(k); });
  await p.evaluate(() => { location.hash = 'visao'; }); await p.waitForTimeout(400); await p.evaluate(() => { location.hash = 'anuais'; }); await p.waitForTimeout(600);
  if (await p.locator('.resumo-tela').count() !== 1 || await p.locator('details.ver-detalhes[data-det="anuais"]').count() !== 1 || await p.locator('details.ver-detalhes[data-det="anuais"]').evaluate(d => d.open)) throw new Error('Falhou: tela anuais resumida');
  console.log('ok: tela anuais abre com o resumo e o Ver detalhes fechado');
  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); process.exit(1); });
