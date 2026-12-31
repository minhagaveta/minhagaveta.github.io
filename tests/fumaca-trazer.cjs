// Fumaça de "Trazer do banco": a caixa única descobre o que é (texto, boleto, Pix, arquivo) e cada modo mantém as funções antigas.
// Uso: CHROME=/tmp/chromium node tests/fumaca-trazer.cjs [pasta-de-imagens|-]   (CELULAR=1 para tela de celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '', PW = 'uma frase bem longa 1';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });

(async () => {
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, b = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), errs = [];
  const c = await b.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !(/Failed to load resource/.test(m.text()) && /api\.bcb\.gov\.br/.test(m.location()?.url || ''))) errs.push('console: ' + m.text()); });
  await p.route('https://api.bcb.gov.br/**', r => r.abort('internetdisconnected'));
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' })); // moedas (Visão geral e Cotações) sem rede
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); localStorage.setItem('gaveta-visao-mais', '1'); localStorage.setItem('gaveta-detalhes-abertos', '1'); localStorage.setItem('gaveta-sem-redirecionar', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); } catch {} });
  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const c of await p.locator('form input[type=checkbox]').all()) await c.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor(); await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
  const foto = async n => shots && p.screenshot({ path: path.join(shots, `trazer-${n}.png`), fullPage: true });
  const main = p.locator('main'), semLixo = async () => assert.ok(!/undefined|NaN|null|\[object|\bfalse\b|\btrue\b/.test(await main.innerText()), 'sem lixo na tela');

  for (const css of ['css/trazer.css', 'css/compromissos.css']) await p.addStyleTag({ url: url + css });
  const largura = async () => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'sem rolagem para o lado');
  const vai = async (k, params) => { if (params) await p.evaluate(([k, params]) => import('./js/app.js').then(m => m.app.ir(k, params)), [k, params]); else await p.evaluate(k => { location.hash = k; }, k); await p.waitForTimeout(500); };
  const ok = (c, m) => { assert.ok(c, m); console.log('ok: ' + m); };
  const modoAtual = async () => (await main.locator('nav.modos .grupo-aba[aria-current=page]').innerText()).trim();
  const fecha = async () => { for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close()); };

  const LINHA = '00190.50095 40144.816069 06809.350314 3 37370000000100';
  const PIX = '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D';
  await vai('trazer');
  ok(await main.locator('h1').first().innerText() === 'Trazer do banco', 'tela abre pelo endereço');
  ok((await main.locator('nav.modos .grupo-aba').allInnerTexts()).join('|') === 'Trazer|Texto do banco|Boleto ou Pix|Arquivo do banco|Como exportar do banco', 'cinco modos');
  ok(await modoAtual() === 'Trazer', 'abre na caixa única');
  for (const id of ['#trazer-texto', '#trazer-ler', '#trazer-enviar', '#trazer-camera']) ok(await main.locator(id).isVisible(), 'caixa tem ' + id);
  ok(await main.locator('#trazer-arquivo').count() === 1, 'caixa aceita arquivo');
  ok(await main.locator('details[data-det=trazer]').count() === 1 && /Abrir Texto do banco/.test(await main.locator('details[data-det=trazer]').textContent()), 'explicação em Ver detalhes');
  await semLixo(); await largura(); await foto('caixa');
  // 1) texto do banco -> Colar do banco
  await main.locator('#trazer-texto').fill('Compra de R$ 45,90 APROVADA em PADARIA DO ZE para o cartão com final 1234.'); await main.locator('#trazer-ler').click(); await p.waitForTimeout(500);
  ok(await modoAtual() === 'Texto do banco', 'SMS cai no Texto do banco');
  ok(await main.locator('#colar-confirma').isVisible() && /Confira antes de incluir/.test(await main.innerText()), 'Colar do banco mostra a prévia');
  ok(await main.locator('#colar-texto').inputValue() !== '', 'o texto chegou ao campo do Colar');
  await semLixo(); await largura(); await foto('colar');
  // 2) linha digitável -> Boleto ou Pix
  await vai('trazer', { modo: 'caixa' }); await main.locator('#trazer-texto').fill('Segue o boleto ' + LINHA); await main.locator('#trazer-ler').click(); await p.waitForTimeout(500);
  ok(await modoAtual() === 'Boleto ou Pix', 'linha digitável cai no Boleto ou Pix');
  ok(/O que o código diz/.test(await main.innerText()) && await main.getByRole('button', { name: 'Criar conta a vencer' }).isVisible(), 'leitor mostra o boleto e o botão de criar conta');
  ok(await main.getByRole('button', { name: 'Contas a vencer' }).count() >= 1, 'botão do título do leitor continua (Contas a vencer)');
  await semLixo(); await largura(); await foto('boleto');
  // 3) Pix copia e cola -> Boleto ou Pix
  await vai('trazer', { modo: 'caixa' }); await main.locator('#trazer-texto').fill(PIX); await main.locator('#trazer-ler').click(); await p.waitForTimeout(500);
  ok(await modoAtual() === 'Boleto ou Pix' && /Fulano de Tal/.test(await main.innerText()), 'Pix copia e cola mostra quem recebe');
  // 4) arquivo -> importação, na mesma tela
  await vai('trazer', { modo: 'caixa' }); await main.locator('#trazer-arquivo').setInputFiles(path.join(root, 'exemplos', 'extrato-exemplo.ofx')); await p.waitForTimeout(1200);
  ok(await p.evaluate(() => location.hash) === '#trazer' && await modoAtual() === 'Arquivo do banco', 'arquivo fica na tela, no modo Arquivo do banco');
  ok(/Revise antes de importar/.test(await main.innerText()) && await main.locator('#confirma').isVisible(), 'revisão da importação aparece');
  await semLixo(); await largura(); await foto('arquivo');
  await vai('trazer', { modo: 'caixa' }); ok(await main.locator('#trazer-fila').isVisible(), 'aviso de arquivo esperando conferência na caixa');
  await main.locator('#trazer-fila button').click(); await p.waitForTimeout(400); ok(/Revise antes de importar/.test(await main.innerText()), 'Conferir o arquivo volta à revisão');
  await main.getByRole('button', { name: 'Descartar arquivo' }).click(); await p.waitForTimeout(400);
  ok(await main.locator('#arquivo').count() === 1 && await main.getByRole('button', { name: 'Escolher arquivos' }).isVisible(), 'modo Arquivo do banco tem a tela de importar inteira');
  ok(/Onde encontrar os arquivos no banco e na B3/.test(await main.textContent()), 'dicas da importação continuam');
  // 5) OFX colado como texto -> importação
  const ofx = fs.readFileSync(path.join(root, 'exemplos', 'extrato-exemplo.ofx'), 'latin1');
  await vai('trazer', { modo: 'caixa' }); await main.locator('#trazer-texto').fill(ofx.slice(0, 19000)); await main.locator('#trazer-ler').click(); await p.waitForTimeout(1200);
  ok(await modoAtual() === 'Arquivo do banco', 'OFX colado vai à importação');
  if (await main.getByRole('button', { name: 'Descartar arquivo' }).count()) { await main.getByRole('button', { name: 'Descartar arquivo' }).click(); await p.waitForTimeout(300); }
  // 6) cada modo com as funções antigas
  await vai('trazer', { modo: 'colar' }); ok(await main.locator('#colar-texto').isVisible() && await main.locator('#colar-ler').isVisible(), 'modo Texto do banco: Colar do banco inteiro');
  ok(/Compartilhar direto para a Gaveta/.test(await main.textContent()), 'guia de como trazer o texto continua');
  await semLixo(); await largura();
  await vai('trazer', { modo: 'boleto' }); ok(await main.locator('#bl-codigo').isVisible(), 'modo Boleto ou Pix: digitar ou colar o código');
  ok(/Pela câmera/.test(await main.innerText()), 'bloco da câmera continua'); await semLixo(); await largura();
  await vai('trazer', { modo: 'guia' }); ok(await main.locator('#bancos-busca').isVisible(), 'modo Como exportar do banco: busca de bancos');
  await main.locator('#bancos-busca').fill('nubank'); await p.waitForTimeout(300); ok(await main.locator('.bancos-lista details').count() >= 1, 'guia acha o banco');
  ok(/Não achei meu banco/.test(await main.textContent()), 'dicas de Não achei meu banco continuam'); await semLixo(); await largura(); await foto('guia');
  // 7) texto que chega de fora (Compartilhar, ?text= do MacroDroid) cai no Colar com o texto
  await vai('trazer', { texto: 'Pix enviado R$ 30,00 para JOAO em 10/12' }); ok(await modoAtual() === 'Texto do banco' && await main.locator('#colar-confirma').isVisible(), 'texto de fora sem modo cai no Texto do banco já lido');
  await vai('trazer', { texto: LINHA }); ok(await modoAtual() === 'Boleto ou Pix', 'código de fora cai no Boleto ou Pix');
  await vai('colar', { texto: 'Compra de R$ 9,90 aprovada em CAFE' }); ok(await main.locator('h1').first().innerText() === 'Colar do banco' && await main.locator('#colar-confirma').isVisible(), 'rota antiga colar com texto continua');
  for (const k of ['boleto', 'importar', 'bancos']) { await vai(k); ok(await main.locator('h1').first().isVisible(), `rota antiga ${k} continua abrindo`); }
  await vai('trazer', { modo: 'boleto', camera: true }); ok(await modoAtual() === 'Boleto ou Pix', 'Usar a câmera abre o leitor');

  await b.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log(`OK${process.env.CELULAR ? ' (celular)' : ''}: Trazer do banco descobre o tipo e mantém Colar, Boleto, Importar e o guia dos bancos, sem erros no console.`);
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
