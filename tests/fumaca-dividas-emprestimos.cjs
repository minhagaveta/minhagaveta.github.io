// Fumaça da tela fundida "Dívidas e empréstimos" (#dividas): o total de cada lado no topo, os modos Eu devo | Me devem,
// e as funções antigas dentro dela: Sair das dívidas (incluir, avaliar proposta, simular, Quitei, Copiar do Registrato,
// rascunho da repactuação, bola de neve e avalanche) e Quem me deve (novo registro, Isso foi um empréstimo?, chave Pix).
// As rotas antigas (Ferramentas > Sair das dívidas e Quem me deve) continuam abrindo. Sem rolagem para o lado e sem erros.
// Uso: CHROME=/tmp/chromium node tests/fumaca-dividas-emprestimos.cjs [pasta-de-imagens|-]   (CELULAR=1 para tela de celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '', PW = 'uma frase bem longa 1', cel = process.env.CELULAR ? '-cel' : '';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });

(async () => {
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, b = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), errs = [];
  const c = await b.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  await c.clock.setFixedTime(new Date('2026-12-31T12:00:00'));
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !/ERR_TUNNEL_CONNECTION_FAILED|ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text())) errs.push('console: ' + m.text()); });
  await p.route('https://api.bcb.gov.br/**', r => r.abort('internetdisconnected'));
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br|api\.coingecko\.com)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' }));
  // Enquanto o coordenador não registra a tela nova em extras.js e o css no index.html, o teste faz isso só aqui (sem mudar os arquivos).
  await p.route('**/js/extras.js', async r => { let t = fs.readFileSync(path.join(root, 'js/extras.js'), 'utf8');
    if (!t.includes("'./dividas.js'")) t = "import * as dividasFus from './dividas.js';\n" + t.replace(/(const MODS = \[[^\]]*)\]/, '$1, dividasFus]').replace(/(const NOMES = \[[^\]]*)\]/, "$1, 'dividas']");
    r.fulfill({ contentType: 'text/javascript', body: t }); });
  await p.route(u => new URL(u).pathname === '/' || new URL(u).pathname.endsWith('/index.html'), async r => { let t = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    if (!t.includes('css/dividas.css')) t = t.replace('</head>', '<link rel="stylesheet" href="css/dividas.css">\n</head>');
    r.fulfill({ contentType: 'text/html', body: t }); });
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); localStorage.setItem('gaveta-visao-mais', '1'); localStorage.setItem('gaveta-detalhes-abertos', '1'); localStorage.setItem('gaveta-sem-redirecionar', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); } catch {} });
  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const x of await p.locator('form input[type=checkbox]').all()) await x.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor(); await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
  const foto = async n => shots && p.screenshot({ path: path.join(shots, `dividas-${n}${cel}.png`), fullPage: true });
  const main = p.locator('main'), dlg = () => p.locator('dialog[open]'), espera = () => p.waitForTimeout(350);
  const semLixo = async () => assert.ok(!/undefined|NaN|null|\[object|\bfalse\b|\btrue\b/.test(await main.innerText()), 'sem lixo na tela');
  const largura = async m => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'sem rolagem para o lado: ' + m);
  const vai = async k => { await p.evaluate(k => { location.hash = k; }, k); await p.waitForTimeout(500); };
  const ok = (cond, m) => { assert.ok(cond, m); console.log('ok: ' + m); };
  const hash = () => p.evaluate(() => location.hash);
  const topo = n => main.locator('.div-topo .resumo-tela', { has: p.locator('.resumo-rot', { hasText: n }) });
  const chip = n => main.locator('nav.modos .grupo-aba', { hasText: n });
  await p.evaluate(async () => { const { app } = await import('/js/app.js'); app.state.tools.debts = []; app.state.emprestimos = { pessoas: [], regs: [], chave: { pix: '', tipo: '', nome: '' } }; app.salvar(); });

  // 1. A tela abre por location.hash, com os dois totais no topo e os dois modos.
  await vai('dividas');
  ok(await main.locator('h1').first().innerText() === 'Dívidas e empréstimos', 'tela abre com o título novo');
  ok(await topo('Eu devo').count() === 1 && await topo('Me devem').count() === 1, 'total de cada lado no topo');
  ok(await chip('Eu devo').count() === 1 && await chip('Me devem').count() === 1, 'modos Eu devo | Me devem');
  ok(await chip('Eu devo').getAttribute('aria-current') === 'page', 'Eu devo é o padrão sem nada anotado');
  // Funções de Sair das dívidas, sem o título antigo e sem o botão de voltar às ferramentas.
  ok(await main.locator('h1', { hasText: 'Sair das dívidas' }).count() === 0 && await main.getByRole('button', { name: 'Todas as ferramentas' }).count() === 0, 'sem o título antigo nem o voltar');
  for (const b of ['Incluir dívida', 'Copiar do Registrato', 'Como funciona', 'Recalcular']) ok(await main.getByRole('button', { name: b, exact: true }).count() >= 1, 'botão ' + b);
  for (const l of ['Renda do mês', 'Gastos essenciais do mês', 'Valor extra por mês']) ok(await main.getByLabel(l, { exact: true }).count() === 1, 'campo ' + l);
  await semLixo(); await largura('vazio'); await foto('1-vazio');

  // 2. Incluir dívida: o total de Eu devo sobe; bola de neve e avalanche aparecem.
  await main.getByRole('button', { name: 'Incluir dívida' }).click();
  await dlg().getByLabel('Nome', { exact: true }).fill('Cartão'); await dlg().getByLabel('Saldo devedor hoje').fill('3.000,00'); await dlg().getByLabel('Juros ao mês (%)').fill('12'); await dlg().getByLabel('Parcela mínima').fill('400,00');
  await dlg().getByRole('button', { name: 'Incluir' }).click(); await espera();
  ok(/R\$\s3\.000,00/.test(await topo('Eu devo').innerText()), 'Eu devo soma a dívida');
  ok(/Pela avalanche/.test(await topo('Eu devo').innerText()), 'previsão da avalanche no topo');
  ok(await main.locator('.resumo-tela').count() === 2, 'sem o resumo repetido da ferramenta');
  ok((await main.innerText()).includes('Bola de neve') && (await main.innerText()).includes('Avalanche'), 'bola de neve e avalanche');

  // 3. Avaliar proposta e simular: continua na mesma tela.
  await main.getByRole('button', { name: 'Avaliar proposta: Cartão' }).click();
  await dlg().getByLabel('Valor à vista').fill('1.000,00'); await dlg().getByLabel('Valor da parcela').fill('95,00'); await dlg().getByLabel('Número de parcelas').fill('12'); await espera();
  ok(await dlg().locator('#prop-frase').isVisible(), 'veredito da proposta');
  await dlg().getByRole('button', { name: 'Simular com esse acordo' }).click(); await espera();
  ok(await hash() === '#dividas' && await main.locator('#sim-acordo').isVisible(), 'simulação com o acordo na própria tela');
  await main.getByRole('button', { name: 'Voltar à simulação sem o acordo' }).click(); await espera();
  ok(await hash() === '#dividas' && await main.locator('#sim-acordo').count() === 0, 'volta sem sair da tela');
  ok(await main.getByRole('button', { name: 'Fechei este acordo: Cartão' }).count() === 1, 'Fechei este acordo');
  await largura('com dívida'); await foto('2-devo');

  // 4. Como funciona (bola de neve e avalanche) abre a janela de sempre.
  await main.getByRole('button', { name: 'Como funciona', exact: true }).first().click(); await espera();
  ok(await dlg().count() === 1, 'Como funciona abre'); await dlg().evaluate(x => x.close()); await espera();

  // 5. Rascunho da repactuação: página própria, volta para Eu devo.
  await p.evaluate(async () => { const { app } = await import('/js/app.js'); app.ir('dividas', { modo: 'devo', roteiro: true }); }); await espera();
  ok(await main.locator('h1', { hasText: 'Pedir repactuação' }).isVisible() && await main.getByRole('button', { name: 'Copiar texto' }).isVisible(), 'rascunho do pedido');
  await main.getByRole('button', { name: 'Voltar às dívidas' }).click(); await espera();
  ok(await hash() === '#dividas' && await main.locator('h1').first().innerText() === 'Dívidas e empréstimos', 'Voltar às dívidas fica na tela nova');

  // 6. Quitei continua.
  await main.getByRole('button', { name: 'Quitei Cartão' }).click(); await dlg().getByRole('button', { name: 'Marcar como quitada' }).click(); await espera();
  ok(await main.getByText('Dívidas quitadas (1)').count() === 1, 'Quitei leva para Dívidas quitadas');
  ok(/R\$\s0,00/.test(await topo('Eu devo').innerText()), 'Eu devo zera depois de quitar');

  // 7. Me devem: Quem me deve dentro da tela, com o total no topo.
  await chip('Me devem').click(); await espera();
  ok(await chip('Me devem').getAttribute('aria-current') === 'page', 'troca para Me devem');
  ok(await main.getByText('Anote quem te deve').isVisible(), 'convite de Quem me deve');
  ok(await main.getByRole('button', { name: 'Registrar o primeiro' }).count() === 1, 'botão Registrar o primeiro');
  ok(await main.getByText('Isso foi um empréstimo?').count() === 1, 'Isso foi um empréstimo?');
  ok(await main.getByRole('button', { name: 'Cadastrar chave Pix' }).count() === 1, 'chave Pix para o lembrete');
  ok(await main.getByRole('button', { name: 'Todas as ferramentas' }).count() === 0, 'sem o voltar às ferramentas');
  await main.getByRole('button', { name: 'Registrar o primeiro' }).click();
  await dlg().getByLabel('Nome da pessoa nova').fill('Ana');
  await dlg().getByLabel('Valor', { exact: true }).fill('500,00'); await dlg().getByLabel('Data', { exact: true }).fill('2026-12-01');
  await dlg().getByRole('button', { name: 'Registrar' }).click(); await espera();
  ok(/R\$\s500,00/.test(await topo('Me devem').innerText()), 'Me devem soma o empréstimo');
  ok(await main.getByRole('button', { name: 'Novo registro' }).count() >= 1, 'botão Novo registro');
  ok(await main.locator('li.emp-pessoa', { hasText: 'Ana' }).getByRole('button', { name: 'Ana devolveu' }).isVisible(), 'Ana devolveu');
  ok(await main.locator('li.emp-pessoa', { hasText: 'Ana' }).getByRole('button', { name: 'Lembrar' }).isVisible(), 'Lembrar (lembrete educado)');
  // Peguei emprestado: entra em Eu devo, com o aviso no modo Eu devo.
  await main.getByRole('button', { name: 'Novo registro' }).first().click();
  await dlg().locator('select[name=pessoa]').selectOption({ label: 'Outra pessoa (nova)' }); await dlg().getByLabel('Nome da pessoa nova').fill('Bia');
  await dlg().locator('label', { hasText: 'Peguei emprestado' }).click();
  await dlg().getByLabel('Valor', { exact: true }).fill('200,00'); await dlg().getByLabel('Data', { exact: true }).fill('2026-12-20');
  await dlg().getByRole('button', { name: 'Registrar' }).click(); await espera();
  ok(/R\$\s200,00/.test(await topo('Eu devo').innerText()) && /com pessoas/.test(await topo('Eu devo').innerText()), 'o que peguei com pessoas entra em Eu devo');
  await semLixo(); await largura('me devem'); await foto('3-medevem');
  await chip('Eu devo').click(); await espera();
  ok(await main.getByText(/Você também deve R\$\s200,00 a pessoas/).isVisible(), 'aviso do que devo a pessoas');
  await main.getByRole('button', { name: 'Ver em Me devem' }).click(); await espera();
  ok(await chip('Me devem').getAttribute('aria-current') === 'page', 'o aviso leva a Me devem');

  // 8. Parâmetro pessoa (aviso da Visão geral) abre o registro da pessoa no modo Me devem.
  const idAna = await p.evaluate(async () => { const { app } = await import('/js/app.js'); return app.state.emprestimos.pessoas.find(x => x.nome === 'Ana').id; });
  await p.evaluate(async id => { const { app } = await import('/js/app.js'); app.ir('dividas', { modo: 'medevem', pessoa: id }); }, idAna); await espera();
  ok(await main.locator('li.emp-pessoa', { hasText: 'Ana' }).locator('details.emp-detalhe').evaluate(d => d.open), 'pessoa aberta pelo parâmetro');

  // 9. As rotas antigas continuam.
  await p.evaluate(async () => { const { app } = await import('/js/app.js'); app.ir('ferramentas', { ferramenta: 'dividas' }); }); await espera();
  ok(await main.locator('h1', { hasText: 'Sair das dívidas' }).isVisible() && await main.getByRole('button', { name: 'Todas as ferramentas' }).isVisible(), 'Ferramentas > Sair das dívidas continua');
  await vai('emprestimos');
  ok(await main.locator('h1', { hasText: 'Quem me deve' }).isVisible() && await main.locator('.resumo-tela').count() === 1, 'Quem me deve continua');

  // 10. Sem a chave que abre tudo, o Ver detalhes da ferramenta começa fechado.
  await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); for (const k of Object.keys(localStorage)) if (k.startsWith('gaveta-det-')) localStorage.removeItem(k); });
  await vai('visao'); await p.evaluate(async () => { const { app } = await import('/js/app.js'); app.ir('dividas', { modo: 'devo' }); }); await espera();
  ok(await main.locator('details.ver-detalhes[data-det="dividas"]').count() === 1 && !await main.locator('details.ver-detalhes[data-det="dividas"]').evaluate(d => d.open), 'Ver detalhes fechado');
  await largura('resumida');

  await b.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); process.exit(1); });
