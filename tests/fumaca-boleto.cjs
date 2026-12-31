// Teste de interações da tela Ler boleto ou Pix: sem câmera cai no modo digitar; linha digitável, Pix e conta criada;
// depois, com leitor e câmera simulados, lê pela câmera, desliga a câmera ao ler e ao sair da tela.
// Uso: CHROME=/tmp/chromium node tests/fumaca-boleto.cjs /tmp/fotos-boleto   (CELULAR=1 para tela de celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = process.argv[2] || '/tmp/fotos-boleto', PW = 'uma frase bem longa 1', cel = process.env.CELULAR ? '-cel' : '';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
const ok = (c, m) => { if (!c) throw new Error('Falhou: ' + m); console.log('ok:', m); };

// Leitor e câmera de mentira: a câmera é um canvas animado; o leitor só "acha" o código depois que window.__acha recebe um texto.
const SIMULA = () => {
  window.__trilhas = [];
  window.BarcodeDetector = class { static async getSupportedFormats() { return ['itf', 'qr_code']; } constructor(o) { window.__formatos = o.formats; } async detect() { return window.__acha ? [{ rawValue: window.__acha, format: 'qr_code' }] : []; } };
  const md = navigator.mediaDevices || {}; Object.defineProperty(navigator, 'mediaDevices', { value: md, configurable: true });
  md.getUserMedia = async () => { const c = document.createElement('canvas'); c.width = 320; c.height = 240; const g = c.getContext('2d'); let i = 0; setInterval(() => { g.fillStyle = i++ % 2 ? '#333' : '#555'; g.fillRect(0, 0, 320, 240); }, 50); const s = c.captureStream(15); window.__trilhas.push(...s.getTracks()); return s; };
};

async function entrar(br, simula) {
  const c = await br.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(), errs = []; p.setDefaultTimeout(8000);
  p.on('pageerror', e => errs.push('pageerror: ' + e.message)); p.on('console', m => m.type() === 'error' && errs.push('console: ' + m.text()));
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' })); // moedas (Visão geral e Cotações) sem rede
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); localStorage.setItem('gaveta-visao-mais', '1'); localStorage.setItem('gaveta-detalhes-abertos', '1'); localStorage.setItem('gaveta-sem-redirecionar', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); } catch {} });
  if (simula) await p.addInitScript(SIMULA);
  await p.goto(srv.url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const c of await p.locator('form input[type=checkbox]').all()) await c.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor();
  await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
  return { c, p, errs };
}

(async () => {
  fs.mkdirSync(shots, { recursive: true });
  const C = await import('../js/boleto-calc.js'), { payloadPix } = await import('../js/dividir-calc.js');
  await new Promise(k => srv.listen(0, k)); srv.url = `http://localhost:${srv.address().port}/`;
  const br = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), erros = [];
  const hoje = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const venc = new Date(Date.parse(hoje) + 20 * 864e5).toISOString().slice(0, 10);
  const sem = '341' + '9' + C.fatorDaData(venc) + '0000013815' + '1091234567812345678900000', barras = sem.slice(0, 4) + C.mod11Banco(sem) + sem.slice(4), linha = C.linhaDasBarras(barras);
  const contas = async p => (await p.evaluate(async () => (await import('/js/app.js')).app.state.bills.map(b => ({ ...b }))));

  /* 1. Navegador sem leitor de código (o Chromium de teste): cai no modo digitar, sem erro. */
  {
    const { c, p, errs } = await entrar(br, false);
    await p.evaluate(() => { location.hash = 'ferramentas'; }); await p.waitForTimeout(400);
    ok(await p.locator('main article', { hasText: 'Ler boleto ou Pix' }).count() === 1, 'cartão na tela Ferramentas');
    await p.locator('main article', { hasText: 'Ler boleto ou Pix' }).getByRole('button', { name: 'Abrir' }).click(); await p.waitForTimeout(400);
    ok(await p.locator('main h1').innerText() === 'Ler boleto ou Pix', 'tela abre pelo cartão');
    ok(await p.getByText('Este navegador não lê códigos pela câmera').isVisible(), 'sem leitor: explica e oferece digitar');
    ok(!/undefined|null/.test(await p.locator('main').innerText()), 'sem texto undefined/null na tela');
    ok(await p.getByRole('button', { name: 'Ligar a câmera', exact: true }).count() === 0 && await p.getByText('Por uma foto').count() === 0, 'sem botão de câmera nem de foto');
    await p.screenshot({ path: path.join(shots, `1-digitar${cel}.png`), fullPage: true });
    // Tela enxuta: sem a chave que abre tudo, digitar ou colar fica no topo e a explicação começa fechada.
    await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); Object.keys(localStorage).filter(k => k.startsWith('gaveta-det-')).forEach(k => localStorage.removeItem(k)); });
    await p.evaluate(() => { location.hash = 'visao'; }); await p.waitForTimeout(300); await p.evaluate(() => { location.hash = 'boleto'; }); await p.waitForTimeout(400);
    ok(await p.locator('main section.folha h2').first().innerText() === 'Digitar ou colar' && await p.locator('#bl-codigo').isVisible() && await p.locator('main .resumo-tela').count() === 0, 'sem leitor: digitar ou colar no topo, sem resumo');
    ok(await p.locator('main details.ver-detalhes').evaluateAll(ds => ds.length === 1 && !ds[0].open), 'explicação começa fechada');
    await p.screenshot({ path: path.join(shots, `1b-enxuta${cel}.png`), fullPage: false });
    await p.evaluate(() => localStorage.setItem('gaveta-detalhes-abertos', '1'));
    // Linha com erro de digitação
    await p.getByLabel('Código do boleto ou do Pix').fill(linha.slice(0, 12) + ((+linha[12] + 1) % 10) + linha.slice(13)); await p.getByRole('button', { name: 'Ler código' }).click();
    ok(await p.getByText('O 2º bloco da linha digitável não confere').isVisible(), 'erro de digitação avisado');
    // Linha certa, com pontos e espaços
    await p.getByLabel('Código do boleto ou do Pix').fill(linha.replace(/^(\d{5})(\d{5})(\d{5})(\d{6})(\d{5})(\d{6})(\d)(\d{14})$/, '$1.$2 $3.$4 $5.$6 $7 $8')); await p.getByRole('button', { name: 'Ler código' }).click(); await p.waitForTimeout(200);
    const m = p.locator('main');
    ok(await m.getByText('Itaú Unibanco (341)').first().isVisible() && await m.getByText('R$ 138,15').first().isVisible(), 'mostra banco e valor');
    ok(await m.getByText(venc.split('-').reverse().join('/')).first().isVisible(), 'mostra o vencimento pelo fator');
    ok(await m.getByText('Boleto e Pix falsos existem.').isVisible() && await m.getByText(/A Gaveta não paga nada/).isVisible(), 'avisos de segurança e de que não paga');
    ok(await m.getByLabel('Data do vencimento').inputValue() === venc && await m.getByLabel('Valor').inputValue() === '138,15', 'formulário preenchido');
    await p.screenshot({ path: path.join(shots, `2-boleto${cel}.png`), fullPage: true });
    const antes = (await contas(p)).length;
    await m.getByLabel('Nome').fill('Boleto do curso'); await m.getByRole('button', { name: 'Criar conta a vencer' }).click(); await p.waitForTimeout(500);
    ok(await p.locator('main h1').innerText() === 'Contas a vencer', 'vai para Contas a vencer');
    let bs = await contas(p), nova = bs.find(b => b.name === 'Boleto do curso');
    ok(bs.length === antes + 1 && nova && nova.kind === 'unica' && nova.date === venc && nova.amount === 13815, 'conta criada com nome, valor e data');
    ok(!JSON.stringify(bs).includes(linha.slice(10, 30)) && !JSON.stringify(bs).includes(barras.slice(20)), 'o código não foi guardado');
    // Pix vindo de outra tela (params.codigo), sem valor e sem vencimento: pede a data
    const pix = payloadPix({ chave: 'ana@exemplo.com', nome: 'Ana Souza', cidade: 'Recife', valor: 4590 });
    await p.evaluate(async x => (await import('/js/boleto.js')).abrirLeitor((await import('/js/app.js')).app, x), pix); await p.waitForTimeout(400);
    ok(await m.getByText('Ana Souza').first().isVisible() && await m.getByText('ana@exemplo.com').first().isVisible() && await m.getByText('R$ 45,90').first().isVisible(), 'Pix de outra tela já interpretado');
    ok(await m.getByLabel('Nome').inputValue() === 'Pix para Ana Souza', 'nome sugerido pelo recebedor');
    await m.getByRole('button', { name: 'Criar conta a vencer' }).click(); await p.waitForTimeout(200);
    ok(await p.locator('main h1').innerText() === 'Ler boleto ou Pix', 'sem data não cria (campo obrigatório)');
    await m.getByLabel('Data do vencimento').fill(venc); await m.getByRole('button', { name: 'Criar conta a vencer' }).click(); await p.waitForTimeout(500);
    bs = await contas(p); ok(bs.some(b => b.name === 'Pix para Ana Souza' && b.amount === 4590 && b.date === venc), 'conta do Pix criada');
    // Conta de luz (convênio): segmento e aviso de que o vencimento não vem no código
    await p.evaluate(() => { location.hash = 'boleto'; }); await p.waitForTimeout(300);
    await p.getByLabel('Código do boleto ou do Pix').fill('83620000000-5 66780048100-0 18097565731-3 00158963608-1'); await p.getByRole('button', { name: 'Ler código' }).click(); await p.waitForTimeout(200);
    ok(await m.getByText('Energia elétrica e gás').first().isVisible() && await m.getByText(/quase nunca trazem o vencimento/).isVisible(), 'convênio: segmento e aviso do vencimento');
    await p.screenshot({ path: path.join(shots, `3-convenio${cel}.png`), fullPage: true });
    await m.getByRole('button', { name: 'Ler outro código' }).click(); await p.waitForTimeout(200);
    ok(await p.getByLabel('Código do boleto ou do Pix').isVisible(), 'volta para ler outro');
    erros.push(...errs); await c.close();
  }

  /* 2. Leitor e câmera simulados. */
  {
    const { c, p, errs } = await entrar(br, true);
    await p.evaluate(() => { location.hash = 'boleto'; }); await p.waitForTimeout(400);
    ok(await p.getByText('Por que o app pede a câmera?').isVisible() && await p.getByText('Por uma foto').isVisible(), 'com leitor: explica a câmera e oferece foto');
    ok(!/undefined|null/.test(await p.locator('main').innerText()), 'sem texto undefined/null com leitor');
    await p.getByRole('button', { name: 'Ligar a câmera', exact: true }).click(); await p.waitForTimeout(700);
    ok(await p.getByRole('button', { name: 'Desligar a câmera' }).isVisible(), 'câmera ligada');
    ok((await p.evaluate(() => window.__formatos)).join() === 'itf,qr_code', 'pede os formatos itf e qr_code');
    await p.screenshot({ path: path.join(shots, `4-camera${cel}.png`), fullPage: true });
    // Sair da tela desliga a câmera
    await p.evaluate(() => { location.hash = 'contas'; }); await p.waitForTimeout(400);
    ok(await p.evaluate(() => window.__trilhas.every(t => t.readyState === 'ended')), 'sair da tela desliga a câmera');
    // Lê um Pix pela câmera e desliga
    await p.evaluate(() => { location.hash = 'boleto'; }); await p.waitForTimeout(300);
    await p.getByRole('button', { name: 'Ligar a câmera', exact: true }).click(); await p.waitForTimeout(500);
    await p.evaluate(x => { window.__acha = x; }, payloadPix({ chave: '+5511987654321', nome: 'Mercado Bom Preço', cidade: 'Campinas', valor: 23050 })); await p.waitForTimeout(800);
    ok(await p.locator('main').getByText('Mercado Bom Preco').first().isVisible() && await p.locator('main').getByText('R$ 230,50').first().isVisible(), 'Pix lido pela câmera');
    ok(await p.evaluate(() => window.__trilhas.length === 2 && window.__trilhas.every(t => t.readyState === 'ended')), 'câmera desligada depois de ler');
    await p.screenshot({ path: path.join(shots, `5-pix-camera${cel}.png`), fullPage: true });
    // QR que não é Pix: avisa e continua lendo
    await p.getByRole('button', { name: 'Ler outro código' }).click(); await p.evaluate(() => { window.__acha = 'https://exemplo.com'; });
    await p.getByRole('button', { name: 'Ligar a câmera', exact: true }).click(); await p.waitForTimeout(700);
    ok(await p.getByText(/Li um código, mas/).isVisible() && await p.getByRole('button', { name: 'Desligar a câmera' }).isVisible(), 'código que não serve: avisa e segue lendo');
    await p.getByRole('button', { name: 'Desligar a câmera' }).click(); await p.waitForTimeout(200);
    ok(await p.evaluate(() => window.__trilhas.every(t => t.readyState === 'ended')), 'botão desliga a câmera');
    erros.push(...errs); await c.close();
  }
  await br.close(); srv.close();
  if (erros.length) { console.log('ERROS:\n' + [...new Set(erros)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); process.exit(1); });
