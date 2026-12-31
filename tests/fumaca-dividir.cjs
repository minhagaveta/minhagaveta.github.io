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
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); localStorage.setItem('gaveta-visao-mais', '1'); localStorage.setItem('gaveta-detalhes-abertos', '1'); localStorage.setItem('gaveta-sem-redirecionar', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); } catch {} });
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
  ok(await p.locator('main').getByText('Acordo de vocês').count() === 0, 'com uma pessoa só, o acordo não aparece');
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
  // Acordo de vocês (em 360 px no celular): montar, conferir o exemplo, Concordo grava a data e a conversa do mês guarda o combinado.
  if (cel) await p.setViewportSize({ width: 360, height: 780 });
  const st = () => p.evaluate(() => import('./js/app.js').then(m => JSON.parse(JSON.stringify(m.app.state.split.acordo))));
  const largura = async m => ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'sem rolagem para o lado: ' + m);
  ok(await p.locator('main').getByText('Acordo de vocês').isVisible(), 'com duas pessoas, o cartão do acordo aparece');
  await p.locator('#dv-ac-montar').click(); { const d = p.locator('dialog[open]');
    await d.locator('label', { hasText: 'Conta da casa + dinheiro livre' }).click(); await d.locator('#dv-ac-casa').fill('3.000,00');
    ok(await d.getByText(/põe R\$\s?750,00/).isVisible() && await d.getByText(/fica livre R\$\s?1\.250,00/).isVisible(), 'exemplo do modelo: R$ 750 de R$ 2.000 e o livre');
    await d.locator('#dv-ac-casa').fill('9.000,00'); ok(await d.getByText(/passa da renda/).first().isVisible(), 'aporte maior que a renda explica o erro');
    await d.getByRole('button', { name: 'Salvar o acordo' }).click(); ok(await d.getByText(/passa da renda/).first().isVisible(), 'não salva com erro');
    await d.locator('label', { hasText: 'Proporcional à renda' }).first().click(); await d.locator('#dv-ac-casa').fill('3.000,00'); await d.locator('#dv-ac-teto').fill('500,00'); await d.locator('#dv-ac-dia').selectOption('5');
    await largura('janela do acordo'); await p.screenshot({ path: path.join(shots, `5-acordo-janela${cel}.png`) });
    await d.getByRole('button', { name: 'Salvar o acordo' }).click(); await p.waitForTimeout(400); }
  let a = await st(); ok(a.modelo === 'renda' && a.orcCasa === 300000 && a.teto === 50000 && a.diaConversa === 5 && /^\d{4}-\d{2}-\d{2}$/.test(a.desde), 'acordo gravado: ' + JSON.stringify({ m: a.modelo, c: a.orcCasa, t: a.teto, d: a.diaConversa }));
  ok(await p.locator('main').getByText('O que é seu fica no seu cofre. Ninguém do grupo vê.').isVisible(), 'texto fixo do meu, seu e nosso');
  await p.locator('#dv-concordo-0').click(); await p.waitForTimeout(300);
  a = await st(); ok(Object.values(a.aceito).length === 1 && /^\d{4}-\d{2}-\d{2}$/.test(Object.values(a.aceito)[0]), 'Concordo grava a data');
  ok(await p.locator('#dv-concordou-0').isVisible() && await p.locator('#dv-concordo-1').isVisible(), 'cada pessoa concorda no próprio aparelho');
  await p.locator('.dv-conversa summary').click(); await p.locator('#dv-cv-vitoria').fill('Pagamos tudo em dia'); await p.locator('#dv-cv-novo').fill('Pesquisar outro plano de celular');
  await p.locator('#dv-cv-incluir').click(); await p.waitForTimeout(300);
  ok(await p.locator('main').getByText(/Pesquisar outro plano de celular · todos/).isVisible(), 'combinado aparece na conversa');
  await p.locator('#dv-cv-notas').fill('Conversa boa.'); await p.locator('#dv-cv-guardar').click(); await p.waitForTimeout(300);
  a = await st(); ok(a.conversas.length === 1 && a.conversas[0].vitoria === 'Pagamos tudo em dia' && a.conversas[0].notas === 'Conversa boa.' && a.conversas[0].combinados.length === 1, 'conversa do mês guardada');
  ok(await p.locator('main').getByText('O grupo todo lê estas notas.', { exact: false }).isVisible(), 'aviso de que o grupo lê as notas');
  const txt = await p.locator('main').innerText(); ok(!/undefined|NaN|\[object/.test(txt), 'sem lixo na tela');
  await largura('cartão do acordo'); await p.screenshot({ path: path.join(shots, `6-acordo${cel}.png`), fullPage: true });
  // Tela resumida (dividir): sem a chave que abre tudo, o resumo aparece e o "Ver detalhes" começa fechado.
  await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); for (const k of Object.keys(localStorage)) if (k.startsWith('gaveta-det-')) localStorage.removeItem(k); });
  await p.evaluate(() => { location.hash = 'visao'; }); await p.waitForTimeout(400); await p.evaluate(() => { location.hash = 'dividir'; }); await p.waitForTimeout(600);
  if (await p.locator('.resumo-tela').count() !== 1 || await p.locator('details.ver-detalhes[data-det="dividir"]').count() !== 1 || await p.locator('details.ver-detalhes[data-det="dividir"]').evaluate(d => d.open)) throw new Error('Falhou: tela dividir resumida');
  console.log('ok: tela dividir abre com o resumo e o Ver detalhes fechado');
  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); process.exit(1); });
