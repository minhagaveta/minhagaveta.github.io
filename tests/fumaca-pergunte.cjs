// Fumaça do "Pergunte à Gaveta": resposta acima dos resultados (busca de Ferramentas e quadro dentro da busca geral), botão para a tela de origem,
// modo discreto (valores escondidos, "Mostrar valores") e exemplos quando não entende.
// Uso: CHROME=/tmp/chromium node tests/fumaca-pergunte.cjs [pasta-de-imagens|-]   (CELULAR=1 para tela de celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '', PW = 'uma frase bem longa 1', cel = !!process.env.CELULAR;
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });

(async () => {
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, b = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), errs = [];
  const c = await b.newContext(cel ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource: net::ERR_(TUNNEL_CONNECTION_FAILED|INTERNET_DISCONNECTED)/.test(m.text())) errs.push('console: ' + m.text()); });
  await p.route('https://api.bcb.gov.br/**', r => r.abort('internetdisconnected'));
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' }));
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); localStorage.setItem('gaveta-visao-mais', '1'); localStorage.setItem('gaveta-detalhes-abertos', '1'); localStorage.setItem('gaveta-sem-redirecionar', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); } catch {} });
  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const c of await p.locator('form input[type=checkbox]').all()) await c.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor(); await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
  const foto = async n => shots && p.screenshot({ path: path.join(shots, `${cel ? 'cel-' : ''}pergunte-${n}.png`) });
  const main = p.locator('main'), largura = async () => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'sem rolagem para o lado');
  const semLixo = async el => assert.ok(!/undefined|NaN|null|\[object|\bfalse\b|\btrue\b/.test(await el.innerText()), 'sem lixo na resposta');
  const calc = (q, discreto = false) => p.evaluate(([q, discreto]) => Promise.all([import('./js/app.js'), import('./js/pergunte-calc.js')]).then(([m, P]) => P.responder(q, m.app.state, { discreto })), [q, discreto]);
  const vai = async h => { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(500); };
  const campo = p.locator('#ferr-busca'), resp = main.locator('#ferr-pergunte .pg-resp');
  const pergunta = async q => { await campo.fill(q); await p.waitForTimeout(250); };

  // 1. As perguntas do pedido respondem com o número calculado pelos módulos.
  await vai('ferramentas');
  const qs = ['Quanto gastei com mercado em novembro?', 'Quanto falta para a reserva?', 'Qual a próxima conta?', 'Quanto sobra até o salário?', 'Quanto gastei no cartão em novembro?', 'Maiores gastos de novembro', 'Quanto recebi de dividendos este ano?', 'Minha nota de saúde financeira'];
  for (const q of qs) {
    await pergunta(q); const r = await calc(q);
    assert.ok(r && r.ok, 'entende: ' + q); assert.equal(await resp.count(), 1, 'um quadro: ' + q);
    assert.equal(await resp.locator('.pg-tit').innerText(), r.titulo, q); assert.equal(await resp.locator('.pg-valor').innerText(), r.valor, q);
    assert.equal(await resp.getByRole('button', { name: r.abrir.rotulo }).count(), 1, 'botão para a tela: ' + q);
    await semLixo(resp); console.log('ok:', q, '→', r.valor);
  }
  const m = await calc('Quanto gastei com mercado em novembro?'); assert.notEqual(m.valor, 'R$ 0,00', 'os dados fictícios têm mercado em novembro');
  await pergunta('Quanto gastei com mercado em novembro?'); await largura(); await foto('ferramentas');
  // 2. O botão abre Lançamentos filtrado pela busca e no mês da pergunta.
  await resp.getByRole('button', { name: 'Ver os lançamentos' }).click(); await p.waitForTimeout(600);
  assert.equal(await p.evaluate(() => location.hash), '#lancamentos'); assert.equal(await p.locator('#busca').inputValue(), 'mercado');
  assert.equal(await p.evaluate(() => import('./js/app.js').then(m => m.app.mes)), m.abrir.mes);
  assert.ok(await main.locator('tbody tr').count() >= 1, 'lançamentos de mercado na lista');
  await vai('ferramentas'); await pergunta('Quanto falta para a reserva?'); await resp.getByRole('button', { name: 'Abrir Reserva e metas' }).click(); await p.waitForTimeout(500);
  assert.equal(await p.evaluate(() => location.hash), '#metas');

  // 3. Não entendeu: exemplos que preenchem a busca; a busca normal continua.
  await vai('ferramentas'); await pergunta('qual é a cor do céu?');
  const nao = main.locator('#ferr-pergunte .pg-nao'); assert.equal(await nao.count(), 1); assert.equal(await nao.locator('.pg-ex').count(), 3);
  assert.ok(await main.locator('.vazio').count() === 1, 'a busca normal mostra o "nenhuma ferramenta"');
  await foto('nao-entendi');
  await nao.locator('.pg-ex').nth(1).click(); await p.waitForTimeout(250);
  assert.equal(await campo.inputValue(), 'Qual a próxima conta?'); assert.match(await resp.locator('.pg-tit').innerText(), /Próxima conta/);
  await pergunta('gasolina'); assert.equal(await main.locator('#ferr-pergunte > *').count(), 0, 'palavra solta: só a busca normal');
  assert.ok((await main.locator('article.metodo h3').allInnerTexts()).includes('Diário do carro'));

  // 4. Modo discreto: valores escondidos até tocar em "Mostrar valores".
  await p.evaluate(() => import('./js/app.js').then(m => { (m.app.session?.personal || m.app.state).notificacoes.discreto = true; }));
  await pergunta('Quanto falta para a reserva?');
  assert.equal(await resp.locator('.pg-valor').innerText(), 'R$ •••'); assert.doesNotMatch(await resp.innerText(), /R\$\s?\d/, 'nenhum valor à mostra');
  await foto('discreto');
  await resp.getByRole('button', { name: 'Mostrar os valores desta resposta' }).click(); await p.waitForTimeout(150);
  assert.equal(await resp.locator('.pg-valor').innerText(), (await calc('Quanto falta para a reserva?')).valor); assert.equal(await resp.getByRole('button', { name: /Mostrar/ }).count(), 0);
  await p.evaluate(() => import('./js/app.js').then(m => { (m.app.session?.personal || m.app.state).notificacoes.discreto = false; }));

  // 5. Dentro da busca geral (lupa): o quadro entra acima da lista, como no patch sugerido para busca.js.
  await vai('visao'); await p.keyboard.press('Control+k'); await p.locator('dialog.busca').waitFor();
  await p.locator('#busca-geral').fill('maiores gastos de novembro'); await p.waitForTimeout(250);
  // busca.js já monta o quadro (sem injeção manual).
  const rb = p.locator('dialog.busca .pg-resp'); assert.equal(await rb.count(), 1); assert.ok(await rb.isVisible()); await semLixo(rb);
  assert.ok(await p.locator('dialog.busca [role=option]').count() >= 0); await largura(); await foto('busca-geral');
  await rb.getByRole('button', { name: 'Ver os lançamentos' }).click(); await p.waitForTimeout(600);
  assert.equal(await p.locator('dialog.busca').count(), 0, 'o botão fecha a busca'); assert.equal(await p.evaluate(() => location.hash), '#lancamentos');

  await b.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log(`OK${cel ? ' (celular)' : ''}: Pergunte à Gaveta respondeu ${qs.length} perguntas, abriu a tela de origem, mostrou exemplos, respeitou o modo discreto e coube na busca geral, sem erros no console.`);
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
