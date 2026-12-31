// Teste de interações da tela Colar do banco: colar vários textos, conferir a prévia, incluir, repetidos, Pix copia e cola,
// texto compartilhado antes do login (Web Share Target) e atalhos do ícone.
// Uso: CHROME=/tmp/chromium node tests/fumaca-colar.cjs /tmp/fotos-colar   (CELULAR=1 para tela de celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = process.argv[2] || '/tmp/fotos-colar', PW = 'uma frase bem longa 1', cel = process.env.CELULAR ? '-cel' : '';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2', ofx: 'text/plain', csv: 'text/csv', xlsx: 'application/octet-stream' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
const ok = (c, m) => { if (!c) throw new Error('Falhou: ' + m); console.log('ok:', m); };
const TEXTO = ['ITAU: Compra aprovada no seu cartao final 1234 - SUPERMERCADO MODELO R$ 123,45 em 12/12 as 14:22.', 'Pix enviado', 'Você enviou R$ 80,00 para João Fictício em 13/12.', 'BRADESCO CARTOES: COMPRA APROVADA NO CARTAO FINAL 9999 DE R$ 47,90 EM 14/12/2026 AS 12:34, POSTO SHELL EXEMPLO.', 'Você recebeu R$ 20,00 de Paula Fictícia no PicPay em 15/12.'].join('\n');
(async () => {
  fs.mkdirSync(shots, { recursive: true });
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
  const nTx = () => p.evaluate(async () => (await import('/js/app.js')).app.state.tx.length);

  // 1. Pela tela Ferramentas.
  await p.evaluate(() => { location.hash = 'ferramentas'; }); await p.waitForTimeout(300);
  await p.locator('article', { hasText: 'Colar do banco' }).getByRole('button', { name: 'Abrir' }).click(); await p.waitForTimeout(300);
  ok(await p.locator('main h1').innerText() === 'Colar do banco', 'abre pela tela Ferramentas');
  ok(await p.getByText('não é enviado para lugar nenhum').isVisible(), 'aviso de privacidade na tela');
  await p.screenshot({ path: path.join(shots, `1-vazio${cel}.png`), fullPage: true });
  // Tela enxuta: sem a chave que abre tudo, o campo fica no topo e as explicações começam fechadas.
  await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); Object.keys(localStorage).filter(k => k.startsWith('gaveta-det-')).forEach(k => localStorage.removeItem(k)); });
  await p.evaluate(() => { location.hash = 'visao'; }); await p.waitForTimeout(300); await p.evaluate(() => { location.hash = 'colar'; }); await p.waitForTimeout(400);
  ok(await p.locator('#colar-texto').isVisible() && await p.locator('main .resumo-tela').count() === 0, 'campo de texto no topo, sem resumo');
  ok(await p.locator('main details.ver-detalhes').evaluateAll(ds => ds.length === 1 && !ds[0].open) && await p.getByRole('heading', { name: 'Como trazer o texto do banco' }).isHidden(), 'explicações começam fechadas');
  await p.screenshot({ path: path.join(shots, `1b-enxuta${cel}.png`), fullPage: false });
  await p.evaluate(() => localStorage.setItem('gaveta-detalhes-abertos', '1'));

  // 2. Cola vários textos e lê.
  await p.locator('#colar-texto').fill(TEXTO); await p.locator('#colar-ler').click(); await p.waitForTimeout(300);
  const itens = p.locator('.colar-item'); ok(await itens.count() === 4, '4 lançamentos na prévia');
  ok(await p.locator('#colar-desc-0').inputValue() === 'SUPERMERCADO MODELO' && await p.locator('#colar-data-0').inputValue() === '2026-12-12', 'descrição e data do SMS do Itaú');
  ok(await p.locator('#colar-cat-0').inputValue() === 'alimentacao', 'centro de custo sugerido pelo classificador');
  ok(await p.locator('#colar-desc-1').inputValue() === 'Pix para João Fictício' && await p.locator('#colar-dir-1').inputValue() === 'out', 'Pix enviado em duas linhas');
  ok(await p.locator('#colar-dir-3').inputValue() === 'in', 'PicPay recebido é entrada');
  ok(await p.locator('#colar-conta-0').inputValue() === 'Cartão Itaú final 1234', 'conta sugerida pelo banco e final do cartão');
  await p.locator('#colar-cat-1').selectOption('lazer'); await p.locator('#colar-valor-2').fill('49,90'); await p.locator('#colar-valor-2').dispatchEvent('change');
  await p.locator('#colar-ok-3').uncheck();
  ok((await p.locator('#colar-confirma').innerText()).includes('3 lançamentos'), 'botão conta só os marcados');
  await p.screenshot({ path: path.join(shots, `2-previa${cel}.png`), fullPage: true });
  const antes = await nTx(); await p.locator('#colar-confirma').click(); await p.waitForTimeout(500);
  ok(await nTx() === antes + 3, 'incluiu 3 lançamentos');
  const gravados = await p.evaluate(async () => (await import('/js/app.js')).app.state.tx.slice(-3).map(t => [t.desc, t.amount, t.cat, t.manual, t.account]));
  ok(gravados[1][2] === 'lazer' && gravados[1][3] === true && gravados[2][1] === -4990, 'centro editado, valor editado e manual: ' + JSON.stringify(gravados));
  ok(await p.locator('#colar-texto').inputValue() === '' && await itens.count() === 0, 'tela limpa depois de incluir');
  ok(await p.evaluate(() => JSON.stringify(localStorage).includes('SUPERMERCADO') === false && JSON.stringify(sessionStorage).includes('SUPERMERCADO') === false), 'texto não aparece no armazenamento do navegador');

  // 3. Os mesmos textos de novo: os gravados vêm desmarcados como repetidos.
  await p.locator('#colar-texto').fill(TEXTO); await p.locator('#colar-ler').click(); await p.waitForTimeout(300);
  ok(!(await p.locator('#colar-ok-0').isChecked()) && await p.getByText('já foi gravado antes').first().isVisible(), 'repetido vem desmarcado');
  ok(await p.locator('#colar-ok-3').isChecked(), 'o que não foi gravado continua marcado');
  await p.getByRole('button', { name: 'Descartar' }).click(); await p.waitForTimeout(200);

  // 4. Pix copia e cola: explica e oferece a tela de boleto e Pix.
  const pix = '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913FULANO MODELO6008BRASILIA62070503***63041D3D';
  await p.locator('#colar-texto').fill(pix); await p.locator('#colar-ler').click(); await p.waitForTimeout(200);
  ok(await p.getByText('Isto é um Pix copia e cola').isVisible(), 'reconhece Pix copia e cola');
  await p.screenshot({ path: path.join(shots, `3-pix${cel}.png`), fullPage: true });
  await p.getByRole('button', { name: 'Abrir a tela de boleto e Pix' }).click(); await p.waitForTimeout(300);
  ok(await p.evaluate(async () => location.hash === '#boleto' && (await import('/js/app.js')).app.params.codigo?.startsWith('000201')), 'vai para a tela boleto com o código');

  // 5. Compartilhado antes do login: o texto espera e chega na tela colar depois de entrar.
  //    O compartilhar abre o app numa aba nova: limpar o sessionStorage simula isso (a sessão de 45 minutos vale só na mesma aba).
  const sms = 'Nubank: Compra de R$ 45,90 APROVADA em PADARIA PAO QUENTE para o cartão com final 4321.';
  const entrar = async () => { await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Senha').fill(PW); await p.getByRole('button', { name: 'Entrar' }).click(); await p.waitForTimeout(800); };
  await p.evaluate(() => sessionStorage.clear()); await p.goto(url + '?compartilhado=1&title=' + encodeURIComponent('Mensagem') + '&text=' + encodeURIComponent(sms)); await p.waitForTimeout(500);
  ok(await p.evaluate(() => location.search === ''), 'endereço limpo antes do login');
  ok(await p.getByRole('button', { name: 'Entrar' }).isVisible(), 'app trancado pede login');
  await p.screenshot({ path: path.join(shots, `4-login-com-pedido${cel}.png`) });
  await entrar();
  ok(await p.evaluate(() => location.hash) === '#colar', 'depois de entrar abre a tela colar');
  ok((await p.locator('#colar-texto').inputValue()).includes('PADARIA PAO QUENTE') && await p.locator('#colar-desc-0').inputValue() === 'PADARIA PAO QUENTE', 'texto compartilhado chegou e foi lido');
  await p.screenshot({ path: path.join(shots, `5-compartilhado${cel}.png`), fullPage: true });

  // 6. Atalhos do ícone.
  await p.evaluate(() => sessionStorage.clear()); await p.goto(url + '?atalho=saida'); await p.waitForTimeout(400); await entrar();
  ok(await p.locator('dialog[open]').getByRole('heading', { name: 'Incluir lançamento' }).isVisible(), 'atalho Nova saída abre o lançamento de saída');
  await p.evaluate(() => sessionStorage.clear()); await p.goto(url + '#falar'); await p.reload(); await p.waitForTimeout(400); await entrar(); // atalho é sempre uma abertura nova
  ok(await p.locator('dialog[open]').getByRole('heading', { name: 'Lançar falando' }).isVisible(), 'atalho Lançar falando abre a janela de voz');
  await p.evaluate(() => sessionStorage.clear()); await p.goto(url + '?atalho=colar'); await p.waitForTimeout(400); await entrar();
  ok(await p.locator('main h1').innerText() === 'Colar do banco' && await p.locator('#colar-texto').inputValue() === '', 'atalho Colar do banco abre a tela vazia');
  const man = await (await fetch(url + 'manifest.webmanifest')).json();
  ok(man.share_target?.method === 'GET' && man.shortcuts?.length === 3, 'manifesto com share_target e 3 atalhos');

  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); process.exit(1); });
