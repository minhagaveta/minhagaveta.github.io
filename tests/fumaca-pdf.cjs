// Teste de interações da importação de PDF: fatura fictícia sem senha, com senha (errada e certa), repetidos,
// PDF sem texto (imagem) e o botão para a tela de como exportar o extrato.
// Uso: CHROME=/tmp/chromium node tests/fumaca-pdf.cjs /tmp/fotos-pdf   (CELULAR=1 para tela de celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const root = path.join(__dirname, '..'), shots = process.argv[2] || '/tmp/fotos-pdf', PW = 'uma frase bem longa 1', cel = process.env.CELULAR ? '-cel' : '', SENHA = 'Cpf#7391';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2', ofx: 'text/plain', csv: 'text/csv', xlsx: 'application/octet-stream' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
const ok = (c, m) => { if (!c) throw new Error('Falhou: ' + m); console.log('ok:', m); };
(async () => {
  fs.mkdirSync(shots, { recursive: true });
  const { geraPDF, faturaExemplo } = await import('./gerador-pdf.js'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pdf-')), arq = (n, b) => { const f = path.join(dir, n); fs.writeFileSync(f, b); return f; };
  const semSenha = arq('fatura-banco-exemplo.pdf', geraPDF({ paginas: faturaExemplo() })), comSenha = arq('fatura-com-senha.pdf', geraPDF({ paginas: faturaExemplo(), cifra: 'aes-256', senha: SENHA }));
  const rc4 = arq('fatura-rc4.pdf', geraPDF({ paginas: faturaExemplo(), cifra: 'rc4-128', senha: SENHA })), imagem = arq('digitalizada.pdf', geraPDF({ paginas: [[]] }));
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, br = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), errs = [];
  const c = await br.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(10000);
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
  const estado = () => p.evaluate(async () => (await import('/js/app.js')).app.state);
  const vai = async () => { await p.evaluate(() => { location.hash = 'importar'; }); await p.waitForTimeout(400); };

  // 1. Tela importar aceita PDF e mostra o caminho para o guia dos bancos.
  await vai();
  ok((await p.locator('#arquivo').getAttribute('accept')).includes('.pdf'), 'campo de arquivo aceita .pdf');
  const temBancos = await p.evaluate(async () => !!(await import('/js/extras.js')).EXTRAS.bancos);
  ok((await p.locator('#ir-bancos').count() > 0) === temBancos, `botão "Como exportar o extrato do meu banco" ${temBancos ? 'aparece' : 'some sem a tela bancos'}`);
  await p.screenshot({ path: path.join(shots, `1-importar${cel}.png`), fullPage: true });

  // 2. PDF sem senha: prévia com 12 lançamentos, resumo do que ficou de fora e total conferido.
  await p.locator('#arquivo').setInputFiles(semSenha); await p.locator('#pdf-resumo').waitFor();
  ok(await p.getByText('achei 12 lançamentos').isVisible(), 'resumo: 12 lançamentos achados');
  ok(await p.getByText('confere com o total da fatura').isVisible(), 'soma confere com o total da fatura');
  ok(await p.locator('#confirma').innerText() === 'Importar 12 lançamentos', 'botão importa os 12');
  await p.locator('#pdf-resumo summary').click(); ok(await p.getByText(/PAGAMENTO EFETUADO.*pagamento da fatura anterior/).isVisible(), 'lista o que ficou de fora');
  ok(await p.locator('select').filter({ has: p.locator('option[value="cartao"]') }).first().inputValue() === 'cartao', 'tipo cartão de crédito');
  await p.screenshot({ path: path.join(shots, `2-previa-pdf${cel}.png`), fullPage: true });
  const antes = (await estado()).tx.length; await p.locator('#confirma').click(); await p.waitForTimeout(600);
  const s1 = await estado(), novos = s1.tx.slice(antes);
  ok(novos.length === 12, 'gravou 12 lançamentos');
  ok(novos.find(t => t.desc.startsWith('ESTORNO')).amount === 15990 && novos.find(t => t.desc.startsWith('UBER')).date === '2026-01-02', 'estorno como entrada e ano de janeiro certo');
  ok(s1.imports.at(-1).file === 'fatura-banco-exemplo.pdf' && s1.imports.at(-1).count === 12, 'importação registrada (pode ser desfeita)');

  // 3. O mesmo PDF de novo: a barreira de repetidos desmarca tudo.
  await vai(); await p.locator('#arquivo').setInputFiles(semSenha); await p.locator('#pdf-resumo').waitFor();
  ok(await p.getByText('12 lançamentos já importados foram desmarcados').isVisible(), 'repetidos desmarcados');
  await p.getByRole('button', { name: 'Descartar arquivo' }).click(); await p.waitForTimeout(300);

  // 4. PDF com senha (AES-256): pede a senha, recusa a errada, abre com a certa e não guarda nada.
  await p.locator('#arquivo').setInputFiles(comSenha); await p.locator('#pdf-senha').waitFor();
  ok(await p.locator('#pdf-senha').getAttribute('type') === 'password' && await p.locator('#pdf-senha').getAttribute('autocomplete') === 'off', 'campo de senha mascarado e sem autocompletar');
  ok(await p.getByText('A senha fica só neste aparelho e não é guardada').isVisible(), 'explica que a senha não é guardada');
  await p.screenshot({ path: path.join(shots, `3-senha${cel}.png`), fullPage: true });
  await p.locator('#pdf-senha').fill('00000'); await p.locator('#pdf-abrir').click(); await p.getByText('A senha não abriu o PDF').waitFor();
  ok(await p.locator('#pdf-senha').inputValue() === '', 'senha errada: avisa e limpa o campo');
  await p.screenshot({ path: path.join(shots, `4-senha-errada${cel}.png`), fullPage: true });
  await p.locator('#pdf-senha').fill(SENHA); await p.locator('#pdf-abrir').click(); await p.locator('#pdf-resumo').waitFor();
  ok(await p.getByText('(aberto com senha)').isVisible(), 'abriu com a senha certa');
  ok(await p.getByText('12 lançamentos já importados foram desmarcados').isVisible(), 'mesma fatura com senha também cai na barreira de repetidos');
  const guardou = await p.evaluate(async s => { const st = JSON.stringify((await import('/js/app.js')).app.state); const ls = JSON.stringify(localStorage) + JSON.stringify(sessionStorage); return st.includes(s) || ls.includes(s) || st.includes('%PDF'); }, SENHA);
  ok(!guardou, 'senha e PDF não aparecem no estado nem no armazenamento');
  await p.getByRole('button', { name: 'Descartar arquivo' }).click(); await p.waitForTimeout(300);

  // 5. RC4 de 128 bits e descarte na tela de senha.
  await p.locator('#arquivo').setInputFiles(rc4); await p.locator('#pdf-senha').waitFor();
  await p.locator('#pdf-senha').fill(SENHA); await p.locator('#pdf-abrir').click(); await p.locator('#pdf-resumo').waitFor();
  ok(await p.getByText('achei 12 lançamentos').isVisible(), 'RC4 de 128 bits abre');
  await p.getByRole('button', { name: 'Descartar arquivo' }).click(); await p.waitForTimeout(300);
  await p.locator('#arquivo').setInputFiles(comSenha); await p.locator('#pdf-senha').waitFor();
  await p.getByRole('button', { name: 'Descartar arquivo' }).click(); await p.waitForTimeout(300);
  ok(await p.locator('#pdf-senha').count() === 0 && await p.locator('#arquivo').count() === 1, 'descartar na tela de senha volta para a importação');

  // 6. PDF que é imagem: diz que precisaria de OCR e sugere OFX/CSV.
  await p.locator('#arquivo').setInputFiles(imagem); await p.locator('#pdf-dica').waitFor();
  ok(await p.getByText(/reconhecimento de texto \(OCR\), que o app não faz/).isVisible(), 'PDF sem texto: explica que precisa de OCR');
  ok(await p.getByText('OFX e CSV funcionam melhor').isVisible(), 'sugere OFX ou CSV');
  await p.screenshot({ path: path.join(shots, `5-sem-texto${cel}.png`), fullPage: true });
  if (temBancos) { await p.locator('#pdf-dica #ir-bancos').click(); await p.waitForTimeout(400); ok(await p.evaluate(() => location.hash) === '#bancos', 'botão leva à tela bancos'); }

  await br.close(); srv.close(); fs.rmSync(dir, { recursive: true, force: true });
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); process.exit(1); });
