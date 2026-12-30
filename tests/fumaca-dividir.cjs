// Teste de interações da tela Dividir despesas: pessoas, regra, despesa por dias, Pix (CRC e QR desenhado), acerto e novo período.
// Uso: CHROME=/tmp/chromium node tests/fumaca-dividir.cjs /tmp/fotos-dividir   (CELULAR=1 para tela de celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const root = path.join(__dirname, '..'), shots = process.argv[2] || '/tmp/fotos-dividir', PW = 'uma frase bem longa 1', cel = process.env.CELULAR ? '-cel' : '';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2', ofx: 'text/plain', csv: 'text/csv', xlsx: 'application/octet-stream' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
const ok = (c, m) => { if (!c) throw new Error('Falhou: ' + m); console.log('ok:', m); };
(async () => {
  fs.mkdirSync(shots, { recursive: true });
  const C = await import('../js/dividir-calc.js');
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, br = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), errs = [];
  const c = await br.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  await c.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  p.on('pageerror', e => errs.push('pageerror: ' + e.message)); p.on('console', m => m.type() === 'error' && errs.push('console: ' + m.text()));
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' })); // moedas (Visão geral e Cotações) sem rede
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); } catch {} });
  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const c of await p.locator('form input[type=checkbox]').all()) await c.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor();
  await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
  await p.evaluate(() => { location.hash = 'dividir'; }); await p.waitForTimeout(400);
  await p.screenshot({ path: path.join(shots, `1-vazio${cel}.png`), fullPage: true });
  const pessoa = async (bt, nome, renda, pix) => { await p.getByRole('button', { name: bt }).click(); const d = p.locator('dialog[open]'); await d.getByLabel('Nome ou apelido').fill(nome); await d.getByLabel('Renda mensal (opcional)').fill(renda); await d.getByLabel('Chave Pix (opcional)').fill(pix); await d.getByRole('button', { name: 'Incluir' }).click(); await p.waitForTimeout(300); };
  await pessoa('Incluir a primeira pessoa', 'Ana Conceição', '2.000,00', 'ana@exemplo.com');
  // Chave inválida mostra erro na janela.
  await p.getByRole('button', { name: 'Incluir pessoa' }).click(); { const d = p.locator('dialog[open]'); await d.getByLabel('Nome ou apelido').fill('Bruno'); await d.getByLabel('Chave Pix (opcional)').fill('abc'); await d.getByRole('button', { name: 'Incluir' }).click(); ok(await d.getByText('Não reconheci a chave').isVisible(), 'chave inválida avisa'); await d.getByLabel('Renda mensal (opcional)').fill('6.000,00'); await d.getByLabel('Chave Pix (opcional)').fill('(11) 98765-4321'); await d.getByRole('button', { name: 'Incluir' }).click(); await p.waitForTimeout(300); }
  ok(await p.locator('main').getByText('+5511987654321').isVisible(), 'celular vira +55');
  await p.locator('main label', { hasText: 'Proporcional à renda' }).locator('input').check(); await p.waitForTimeout(300);
  ok(await p.locator('main').getByText('25% de cada gasto').isVisible() && await p.locator('main').getByText('75% de cada gasto').isVisible(), 'renda 2.000 e 6.000 dá 25% e 75%');
  // Muda quem pagou o cartão inteiro para o Bruno.
  const sel = p.locator('select[id^="dv-conta-"]'); const nContas = await sel.count(); ok(nContas > 0, `há ${nContas} contas para escolher quem pagou`);
  await sel.first().selectOption({ label: 'Bruno' }); await p.waitForTimeout(300);
  // Despesa avulsa dividida por dias.
  await p.getByRole('button', { name: 'Incluir despesa avulsa' }).click(); { const d = p.locator('dialog[open]'); await d.getByLabel('Valor', { exact: true }).fill('1.500,00'); await d.getByLabel('Descrição').fill('Aluguel'); await d.getByText('Pelos dias de uso (república)').click(); await d.getByLabel('Bruno', { exact: true }).fill('15'); await d.getByRole('button', { name: 'Incluir' }).click(); await p.waitForTimeout(300); }
  ok(await p.locator('main').getByText(/dividida pelos dias de uso: Ana Conceição \d+, Bruno 15/).isVisible(), 'avulsa por dias aparece');
  // Exclui um lançamento da divisão.
  await p.locator('.dv-lista summary').click(); await p.locator('#dv-entra-0').uncheck(); await p.waitForTimeout(300);
  ok(await p.locator('#dv-entra-0').isChecked() === false, 'lançamento fica fora');
  await p.screenshot({ path: path.join(shots, `2-preenchido${cel}.png`), fullPage: true });
  // Pix.
  const gerar = p.getByRole('button', { name: 'Gerar Pix' });
  ok(await gerar.count() === 1, 'uma transferência com Pix');
  await gerar.click(); const d = p.locator('dialog[open]');
  const codigo = await d.locator('#dv-pix-codigo').inputValue();
  ok(/^000201/.test(codigo) && codigo.slice(-4) === C.crc16(codigo.slice(0, -4)), 'Pix copia e cola com CRC certo: ' + codigo);
  ok(codigo.includes('0014br.gov.bcb.pix0114+5511987654321') && codigo.includes('5905Bruno6006BRASIL'), 'chave e nome do recebedor no código');
  await d.getByRole('button', { name: 'Copiar código' }).click(); await p.waitForTimeout(200);
  await p.screenshot({ path: path.join(shots, `3-pix${cel}.png`) });
  // O QR desenhado na tela bate, módulo a módulo, com a matriz do gerador (lida da imagem pelo Python/PIL).
  const png = path.join(shots, `qr${cel}.png`); await d.locator('.dv-qr svg').screenshot({ path: png });
  const q = C.qrcode(codigo), n = q.tam + 8;
  const lido = execFileSync('python3', ['-I', '-c', `import sys\nfrom PIL import Image\nim=Image.open(sys.argv[1]).convert('L');W,H=im.size;n=int(sys.argv[2])\nprint('\\n'.join(''.join('1' if im.getpixel((int((x+.5)*W/n),int((y+.5)*H/n)))<128 else '0' for x in range(n)) for y in range(n)))`, png, String(n)]).toString().trim().split('\n');
  const esperado = Array.from({ length: n }, (_, y) => Array.from({ length: n }, (_, x) => (q.m[y - 4]?.[x - 4] ? '1' : '0')).join(''));
  ok(lido.join('\n') === esperado.join('\n'), `QR na tela confere com a matriz (versão ${q.versao}, ${q.tam}x${q.tam})`);
  await d.getByRole('button', { name: 'Marcar como acertado' }).click(); await p.waitForTimeout(400);
  ok(await p.locator('main').getByText(/Está tudo certo em/).isVisible(), 'depois do acerto ninguém deve nada');
  ok(await p.locator('main').getByText(/pagou R\$\s.* para/).first().isVisible(), 'acerto no histórico');
  // Desfaz o acerto e fecha o mês: o saldo passa para o mês seguinte.
  await p.getByRole('button', { name: /^Desfazer acerto/ }).click(); await p.locator('dialog[open]').getByRole('button', { name: 'Desfazer' }).click(); await p.waitForTimeout(300);
  const fechar = p.getByRole('button', { name: /e começar novo período/ }); await fechar.click(); await p.locator('dialog[open]').getByRole('button', { name: 'Fechar e começar novo período' }).click(); await p.waitForTimeout(400);
  ok(await p.locator('main').getByText(/saldo anterior/).first().isVisible(), 'mês seguinte mostra saldo anterior');
  await p.screenshot({ path: path.join(shots, `4-novo-periodo${cel}.png`), fullPage: true });
  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); process.exit(1); });
