// Teste de interações da tela Quem me deve: registro a partir de um Pix dos lançamentos, registro novo com parcelas e lançamento,
// barreira de repetidos ligando a uma entrada que já existe, recebimento parcial com Desfazer, aviso e bloco da Visão geral, lembrete com Pix.
// Data fixa em 30/12/2026. Uso: CHROME=/tmp/chromium node tests/fumaca-emprestimos.cjs /tmp/fotos-emprestimos   (CELULAR=1 para tela de celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = process.argv[2] || '/tmp/fotos-emprestimos', PW = 'uma frase bem longa 1', cel = process.env.CELULAR ? '-cel' : '';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2', ofx: 'text/plain', csv: 'text/csv', xlsx: 'application/octet-stream' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
const errs = [], ok = (c, m) => { if (!c) throw new Error('Falhou: ' + m); console.log('ok:', m); };
(async () => {
  fs.mkdirSync(shots, { recursive: true });
  const P = await import('../js/dividir-calc.js');
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, br = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' });
  const c = await br.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  await c.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  await c.clock.setFixedTime(new Date('2026-12-30T12:00:00'));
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
  const dlg = () => p.locator('dialog[open]'), espera = () => p.waitForTimeout(300), main = p.locator('main');
  const ir = async t => { await p.evaluate(t => { location.hash = t; }, t); await p.waitForTimeout(500); };
  const shot = async (n, full = true) => p.screenshot({ path: path.join(shots, `${n}${cel}.png`), fullPage: full });
  const cartao = nome => p.locator('li.emp-pessoa', { has: p.locator('.emp-nome', { hasText: nome }) });
  const abre = async nome => { const d = cartao(nome).locator('details.emp-detalhe'); if (!await d.evaluate(x => x.open)) await d.locator('summary').first().click(); };

  // Atalho só para o teste: o mesmo módulo do app, para incluir um Pix recebido "do extrato" e conferir os centros de custo.
  const estado = fn => p.evaluate(fn);
  await ir('emprestimos');
  ok(await main.getByText('Anote quem te deve').isVisible(), 'tela vazia com convite');
  ok(await main.getByText('Dividir despesas é para as contas da casa').count() === 1, 'explica a diferença para Dividir despesas');
  await shot('1-vazio');

  // 1. Registro a partir do Pix enviado que já está nos lançamentos.
  const pix = main.locator('li.item-lista', { hasText: 'PIX ENVIADO JOAO DA SILVA' }).first();
  ok(await pix.getByText('24/11/2026').isVisible(), 'o mais recente primeiro');
  ok(await pix.isVisible(), 'Pix enviado aparece em Isso foi um empréstimo?');
  await pix.getByRole('button', { name: /Isso foi um empréstimo/ }).click();
  ok(await dlg().getByText('Nasce do lançamento:').isVisible(), 'janela mostra de onde nasce');
  ok(await dlg().getByLabel('Valor', { exact: true }).inputValue() === '130,00', 'valor do Pix preenchido');
  await dlg().getByLabel('Nome da pessoa nova').fill('João');
  ok(await dlg().getByRole('checkbox', { name: /Transferência entre contas/ }).isChecked(), 'oferece trocar para Transferência, já marcado');
  await dlg().getByLabel('Prazo combinado (opcional)').selectOption('data'); await dlg().getByLabel('Data combinada').fill('2027-01-02');
  await shot('2-do-pix', false);
  await dlg().getByRole('button', { name: 'Registrar' }).click(); await espera();
  ok(await cartao('João').getByText('te deve R$ 130,00').isVisible(), 'João te deve R$ 130,00');
  await abre('João');
  ok(await cartao('João').getByText(/PIX ENVIADO JOAO DA SILVA · −R\$\s130,00 · Transferência entre contas/).isVisible(), 'lançamento ligado e agora em Transferência');
  ok(await cartao('João').getByText('Prazo vence em 02/01/2027').isVisible(), 'prazo combinado aparece');
  ok(await main.locator('section.folha', { has: p.locator('h2', { hasText: 'Isso foi um empréstimo?' }) }).locator('li', { hasText: '24/11/2026 · −R$ 130,00' }).count() === 0, 'o Pix ligado sai da lista de sugestões');

  // 2. Registro novo com parcelas, lançando agora (passa pela barreira; nada parecido).
  await p.getByRole('button', { name: 'Novo registro' }).first().click();
  await dlg().locator('select[name=pessoa]').selectOption({ label: 'Outra pessoa (nova)' }); await dlg().getByLabel('Nome da pessoa nova').fill('Ana');
  await dlg().getByLabel('Valor', { exact: true }).fill('500,00'); await dlg().getByLabel('Data', { exact: true }).fill('2026-12-01'); await dlg().getByLabel('Para que foi (opcional)').fill('Conserto do carro');
  await dlg().getByLabel('Prazo combinado (opcional)').selectOption('parcelas'); await dlg().getByLabel('Data combinada').fill('2026-12-10'); await dlg().getByLabel('Quantas parcelas').fill('3');
  ok(await dlg().getByText(/3 parcelas de R\$\s166,67 \(a última de R\$\s166,66/).isVisible(), 'parcelas sem perder centavo');
  await dlg().locator('label', { hasText: 'Lançar agora' }).click();
  ok(await dlg().getByText(/Entra uma saída de R\$\s500,00 em 01\/12\/2026, em Transferência entre contas/).isVisible(), 'explica o lançamento que entra');
  await shot('3-novo', false);
  await dlg().getByRole('button', { name: 'Registrar' }).click(); await espera();
  ok(await cartao('Ana').getByText('te deve R$ 500,00').isVisible(), 'Ana te deve R$ 500,00');
  await abre('Ana');
  ok(await cartao('Ana').getByText(/Parcela 1 de 3 era para 10\/12\/2026/).isVisible(), 'parcela atrasada com texto neutro');
  ok(await cartao('Ana').getByText(/Empréstimo para Ana · −R\$\s500,00 · Transferência entre contas/).isVisible(), 'lançamento criado em Transferência');

  // 3. Barreira: um Pix recebido já está nos lançamentos; o registro de Peguei emprestado liga a ele em vez de lançar de novo.
  await estado(async () => { const { app } = await import('/js/app.js'); app.state.tx.push({ id: 'pix-bia', date: '2026-12-28', desc: 'PIX RECEBIDO BIA SOUZA', amount: 30000, cat: '_receita', account: 'Conta corrente', fitid: '', importId: 'x', review: false, manual: false, src: 'extrato' }); app.salvar(); });
  await p.getByRole('button', { name: 'Novo registro' }).first().click();
  await dlg().locator('select[name=pessoa]').selectOption({ label: 'Outra pessoa (nova)' }); await dlg().getByLabel('Nome da pessoa nova').fill('Bia');
  await dlg().locator('label', { hasText: 'Peguei emprestado' }).click();
  await dlg().getByLabel('Valor', { exact: true }).fill('300,00'); await dlg().getByLabel('Data', { exact: true }).fill('2026-12-28'); await espera();
  ok(await dlg().getByText('Parece que este dinheiro já está nos lançamentos').isVisible(), 'barreira de repetidos avisa');
  ok(await dlg().getByRole('radio', { name: /Já está nos lançamentos: 28\/12\/2026 PIX RECEBIDO BIA SOUZA/ }).isChecked(), 'ligar ao que existe vem marcado');
  ok(await dlg().getByRole('checkbox', { name: /de Receita para Transferência entre contas/ }).isChecked(), 'oferece tirar de Receita');
  await shot('4-barreira', false);
  await dlg().getByRole('button', { name: 'Registrar' }).click(); await espera();
  ok(await cartao('Bia').getByText('você deve R$ 300,00').isVisible(), 'você deve R$ 300,00 a Bia');
  const bia = await estado(async () => { const { app } = await import('/js/app.js'); return { n: app.state.tx.filter(t => t.amount === 30000 && t.date === '2026-12-28').length, cat: app.state.tx.find(t => t.id === 'pix-bia').cat }; });
  ok(bia.n === 1 && bia.cat === '_transf', 'não lançou de novo e o Pix virou Transferência');

  // 4. Recebimento parcial, com Desfazer.
  await cartao('Ana').getByRole('button', { name: 'Ana devolveu' }).click();
  ok(await dlg().getByLabel('Valor recebido').inputValue() === '166,67', 'sugere a parcela em aberto');
  await dlg().getByLabel('Valor recebido').fill('200,00'); await dlg().getByLabel('Data').fill('2026-12-15'); await dlg().locator('label', { hasText: 'Lançar agora' }).click();
  await dlg().getByRole('button', { name: 'Registrar recebimento' }).click(); await espera();
  ok(await cartao('Ana').getByText('te deve R$ 300,00').isVisible(), 'recebimento parcial abate o saldo');
  await p.locator('#toast button', { hasText: 'Desfazer' }).click(); await espera();
  ok(await cartao('Ana').getByText('te deve R$ 500,00').isVisible(), 'Desfazer volta o saldo');
  const semTx = await estado(async () => { const { app } = await import('/js/app.js'); return app.state.tx.filter(t => t.desc === 'Ana devolveu (empréstimo)').length; });
  ok(semTx === 0, 'Desfazer tira o lançamento criado');
  await cartao('Ana').getByRole('button', { name: 'Ana devolveu' }).click();
  await dlg().getByLabel('Valor recebido').fill('200,00'); await dlg().getByLabel('Data').fill('2026-12-15'); await dlg().locator('label', { hasText: 'Lançar agora' }).click();
  await dlg().getByRole('button', { name: 'Registrar recebimento' }).click(); await espera();
  await abre('Ana');
  ok(await cartao('Ana').getByText(/Recebido R\$\s200,00 de R\$\s500,00\. Falta R\$\s300,00\./).isVisible(), 'recebido e quanto falta');
  ok(await cartao('Ana').getByText('Parcelas (1 de 3 acertadas)').isVisible(), 'parcelas marcadas da primeira para a última');
  ok(await main.getByText('Te devem R$ 430,00 e você deve R$ 300,00.').isVisible(), 'totais a receber e a pagar');
  await shot('5-lista');

  // 5. Sua chave Pix e o lembrete.
  await p.getByRole('button', { name: 'Cadastrar chave Pix' }).click();
  await dlg().getByLabel('Chave Pix').fill('eu@exemplo.com'); await dlg().getByLabel('Seu nome, como aparece no banco').fill('Pessoa Teste'); await dlg().getByRole('button', { name: 'Salvar' }).click(); await espera();
  await cartao('Ana').getByRole('button', { name: 'Lembrar' }).click();
  const txt = dlg().getByLabel('Texto da mensagem');
  ok(/^Oi, Ana! Tudo bem\?/.test(await txt.inputValue()) && /R\$\s300,00 de conserto do carro/.test(await txt.inputValue()), 'mensagem educada com valor e motivo');
  await dlg().getByRole('checkbox', { name: /Incluir o Pix copia e cola/ }).check(); await espera();
  const msg = await txt.inputValue(), cod = msg.split('\n').find(l => l.startsWith('000201'));
  ok(cod && cod.slice(-4) === P.crc16(cod.slice(0, -4)) && cod.includes('0114eu@exemplo.com') && cod.includes('5406300.00') && cod.includes('5912Pessoa Teste'), 'Pix copia e cola com chave, valor, nome e CRC certos');
  await dlg().locator('summary', { hasText: 'Mostrar QR code' }).click(); ok(await dlg().locator('.emp-qr svg').isVisible(), 'QR code desenhado');
  await txt.fill(msg.replace('Um abraço!', 'Valeu!'));
  await shot('6-lembrete', false);
  const share = await p.evaluate(() => typeof navigator.share === 'function');
  if (share) await dlg().getByRole('button', { name: 'Só copiar' }).click(); else await dlg().getByRole('button', { name: 'Copiar mensagem' }).click();
  await espera();
  const copiado = await p.evaluate(() => navigator.clipboard.readText()).catch(() => '');
  ok(copiado.includes('Valeu!') && copiado.includes(cod), 'copia a mensagem editada');
  if (await dlg().count()) await dlg().getByRole('button', { name: 'Fechar' }).click();

  // 6. Visão geral: aviso do prazo e bloco só com o total a receber.
  await ir('visao');
  ok(await main.getByText('O prazo combinado com João (R$ 130,00) vence em 02/01/2027.').isVisible(), 'aviso de prazo em 3 dias');
  ok(await main.locator('section.emp-visao', { hasText: 'Te devem R$ 430,00' }).isVisible(), 'bloco na Visão geral com o total');
  await shot('7-visao');

  // 7. Excluir o registro da Bia: o Pix do extrato continua nos lançamentos.
  await ir('emprestimos'); await abre('Bia');
  await cartao('Bia').getByRole('button', { name: /Excluir registro/ }).click();
  ok(await dlg().getByText('Lançamentos do extrato que estavam só ligados continuam').isVisible(), 'explica o que acontece com o lançamento');
  await dlg().getByRole('button', { name: 'Excluir' }).click(); await espera();
  ok(await estado(async () => { const { app } = await import('/js/app.js'); return app.state.tx.some(t => t.id === 'pix-bia'); }), 'Pix do extrato continua');
  ok(await cartao('Bia').getByText('quites').isVisible(), 'Bia fica quites');
  // Tela resumida (emprestimos): sem a chave que abre tudo, o resumo aparece e o "Ver detalhes" começa fechado.
  await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); for (const k of Object.keys(localStorage)) if (k.startsWith('gaveta-det-')) localStorage.removeItem(k); });
  await p.evaluate(() => { location.hash = 'visao'; }); await p.waitForTimeout(400); await p.evaluate(() => { location.hash = 'emprestimos'; }); await p.waitForTimeout(600);
  if (await p.locator('.resumo-tela').count() !== 1 || await p.locator('details.ver-detalhes[data-det="emprestimos"]').count() !== 1 || await p.locator('details.ver-detalhes[data-det="emprestimos"]').evaluate(d => d.open)) throw new Error('Falhou: tela emprestimos resumida');
  console.log('ok: tela emprestimos abre com o resumo e o Ver detalhes fechado');
  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); if (errs.length) console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); });
