// Teste de interações de Sair das dívidas (Saída do vermelho): incluir dívida com detalhes, Seu mês, avaliar proposta
// (taxa embutida, taxa média do BC, régua do Desenrola), simular com o acordo, fechar o acordo (conta a vencer), Paguei a entrada
// (5 dias úteis), mínimo existencial e o rascunho da repactuação, Copiar do Registrato e Quitei. Data fixa em 31/12/2026.
// Uso: CHROME=/tmp/chromium node tests/fumaca-dividas.cjs /tmp/fotos-dividas   (CELULAR=1 para tela de celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '/tmp/fotos-dividas', PW = 'uma frase bem longa 1', cel = process.env.CELULAR ? '-cel' : '';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
const errs = [], ok = (c, m) => { if (!c) throw new Error('Falhou: ' + m); console.log('ok:', m); };
(async () => {
  fs.mkdirSync(shots, { recursive: true });
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, br = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' });
  const c = await br.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  await c.clock.setFixedTime(new Date('2026-12-31T12:00:00'));
  p.on('pageerror', e => errs.push('pageerror: ' + e.message)); p.on('console', m => m.type() === 'error' && !/ERR_TUNNEL_CONNECTION_FAILED|ERR_NAME_NOT_RESOLVED|Failed to load resource/.test(m.text()) && errs.push('console: ' + m.text()));
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br|api\.coingecko\.com)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' }));
  let pedidosBC = 0;
  await p.route(/^https:\/\/api\.bcb\.gov\.br\/dados\/serie\/bcdata\.sgs\.25464\//, r => { pedidosBC++; r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: '[{"data":"01/11/2026","valor":"5.80"}]' }); });
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); localStorage.setItem('gaveta-visao-mais', '1'); localStorage.setItem('gaveta-detalhes-abertos', '1'); localStorage.setItem('gaveta-sem-redirecionar', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); } catch {} });
  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const x of await p.locator('form input[type=checkbox]').all()) await x.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor();
  await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
  const dlg = () => p.locator('dialog[open]'), espera = () => p.waitForTimeout(350), main = p.locator('main');
  const shot = async (n, full = true) => p.screenshot({ path: path.join(shots, `${n}${cel}.png`), fullPage: full });
  const estado = fn => p.evaluate(fn);
  const abrir = async (params = { ferramenta: 'dividas' }) => { await p.evaluate(async q => { const { app } = await import('/js/app.js'); app.state.tools.debts = []; app.ir('ferramentas', q); }, params); await p.waitForTimeout(600); };

  // 1. Tela nova, sem abas: Sair das dívidas.
  await abrir();
  ok(await main.locator('h1', { hasText: 'Sair das dívidas' }).isVisible(), 'título Sair das dívidas');
  ok((await main.innerText()).includes('Bola de neve'), 'fala da bola de neve');
  ok(await main.getByRole('button', { name: 'Copiar do Registrato' }).isVisible(), 'botão Copiar do Registrato');

  // 2. Incluir dívida com os detalhes novos.
  await main.getByRole('button', { name: 'Incluir dívida' }).click();
  await dlg().getByLabel('Nome', { exact: true }).fill('Cartão'); await dlg().getByLabel('Saldo devedor hoje').fill('3.000,00'); await dlg().getByLabel('Juros ao mês (%)').fill('12'); await dlg().getByLabel('Parcela mínima').fill('150,00');
  await dlg().locator('summary', { hasText: 'Mais detalhes' }).click();
  await dlg().getByLabel('Tipo').selectOption('cartao'); await dlg().getByLabel('Credor (opcional)').fill('Banco A'); await dlg().getByLabel('Primeiro vencimento não pago').fill('2026-06-01');
  await dlg().getByLabel('Meu nome está negativado por esta dívida').check();
  await dlg().getByRole('button', { name: 'Incluir' }).click(); await espera();
  const d0 = await estado(async () => { const { app } = await import('/js/app.js'); return app.state.tools.debts[0]; });
  ok(d0.tipo === 'cartao' && d0.credor === 'Banco A' && d0.venc === '2026-06-01' && d0.negativada === true && d0.balance === 300000, 'campos novos gravados');
  ok(await main.getByText('A anotação no cadastro de devedores sai até 02/06/2031, no máximo.').isVisible(), 'prazo de 5 anos do cadastro');

  // 3. Seu mês: renda e gastos essenciais.
  await main.getByLabel('Renda do mês', { exact: true }).fill('2.000,00'); await main.getByLabel('Renda do mês', { exact: true }).dispatchEvent('change'); await espera();
  await main.getByLabel('Gastos essenciais do mês').fill('1.200,00'); await main.getByLabel('Gastos essenciais do mês').dispatchEvent('change'); await espera();
  const sd = await estado(async () => { const { app } = await import('/js/app.js'); return app.state.tools.saida; });
  ok(sd.renda === 200000 && sd.essenciais === 120000, 'renda e essenciais em tools.saida');
  await shot('1-lista');

  // 4. Avaliar proposta: taxa embutida, BC, régua do Desenrola.
  await main.getByRole('button', { name: 'Avaliar proposta: Cartão' }).click();
  ok(await dlg().getByLabel('Saldo cobrado hoje').inputValue() === '3.000,00', 'saldo cobrado vem do saldo da dívida');
  await dlg().getByLabel('Valor à vista').fill('1.000,00'); await dlg().getByLabel('Valor da parcela').fill('95,00'); await dlg().getByLabel('Número de parcelas').fill('12'); await espera();
  const frase = await dlg().locator('#prop-frase').innerText();
  ok(/Você paga 2,08% ao mês por parcelar; cabe no seu mês\./.test(frase), 'veredito em uma frase: ' + frase);
  ok(await dlg().getByText(/à vista economiza R\$\s140,00/).isVisible(), 'à vista economiza R$ 140,00');
  ok(await dlg().getByText(/R\$\s1\.140,00: 62% a menos do que o saldo cobrado/).isVisible(), 'desconto real sobre o saldo cobrado');
  ok(pedidosBC >= 1 && await dlg().getByText(/5,8% ao mês: esta proposta está abaixo da média/).isVisible(), 'compara com a taxa média do BC (série 25464)');
  await dlg().locator('summary', { hasText: 'Régua do Desenrola Famílias (encerrado)' }).click();
  ok(await dlg().getByText(/A adesão terminou em 31\/08\/2026/).isVisible(), 'Desenrola encerrado vira régua');
  await shot('2-proposta', false);
  await dlg().getByRole('button', { name: 'Guardar proposta' }).click(); await espera();
  ok(await main.getByText(/Proposta de 31\/12\/2026: 12 × R\$\s95,00 · 2,08% ao mês/).isVisible(), 'proposta guardada na dívida');

  // 5. Simular com o acordo.
  await main.getByRole('button', { name: 'Simular proposta de Cartão' }).click(); await espera();
  ok(await main.locator('#sim-acordo').getByText(/Com o acordo, tudo acaba em/).isVisible(), 'simulação com o acordo');
  await shot('3-simulacao');
  await main.getByRole('button', { name: 'Voltar à simulação sem o acordo' }).click(); await espera();
  ok(await main.locator('#sim-acordo').count() === 0, 'volta à simulação normal');

  // 6. Fechei este acordo: a dívida vira as parcelas e entra em Contas a vencer.
  await main.getByRole('button', { name: 'Fechei este acordo: Cartão' }).click();
  await dlg().getByRole('button', { name: 'Confirmar' }).click(); await espera();
  const ac = await estado(async () => { const { app } = await import('/js/app.js'); const d = app.state.tools.debts[0]; return { d, bill: app.state.bills.find(b => b.name === 'Acordo: Cartão') }; });
  ok(ac.d.min === 9500 && ac.d.rate === 208 && Math.abs(ac.d.balance - 100000) <= 1 && ac.d.acordo.fechadoEm === '2026-12-31', 'dívida trocada pelo acordo');
  ok(ac.bill && ac.bill.amount === 9500 && ac.bill.kind === 'mensal', 'parcela do acordo em Contas a vencer');
  ok(await main.getByText(/Acordo fechado de 31\/12\/2026/).isVisible(), 'acordo fechado na lista');

  // 7. Paguei a entrada: 5 dias úteis.
  await main.getByRole('button', { name: 'Paguei a entrada: Cartão' }).click();
  ok(await dlg().getByLabel('Data do pagamento').inputValue() === '2026-12-31', 'data de hoje');
  await dlg().getByRole('button', { name: 'Salvar' }).click(); await espera();
  ok(await main.getByText(/O credor deve pedir a exclusão do seu nome até 08\/01\/2027 \(data estimada\)/).isVisible(), '31/12 + 5 dias úteis = 08/01/2027');

  // 8. Mínimo existencial: outra dívida come a sobra e aparece o pedido de repactuação.
  ok(await main.locator('#saida-minimo').count() === 0, 'sem alerta enquanto sobra o mínimo');
  await main.getByRole('button', { name: 'Incluir dívida' }).click();
  await dlg().getByLabel('Nome', { exact: true }).fill('Empréstimo'); await dlg().getByLabel('Saldo devedor hoje').fill('8.000,00'); await dlg().getByLabel('Juros ao mês (%)').fill('4'); await dlg().getByLabel('Parcela mínima').fill('1.400,00');
  await dlg().getByRole('button', { name: 'Incluir' }).click(); await espera();
  ok(await main.locator('#saida-minimo').getByText(/sobram R\$\s505,00/).isVisible(), 'alerta do mínimo existencial (2.000 − 95 − 1.400)');
  await shot('4-minimo');
  await main.getByRole('button', { name: 'Pedir repactuação (Lei 14.181)' }).click(); await espera();
  ok(await main.locator('h1', { hasText: 'Pedir repactuação' }).isVisible(), 'rascunho do pedido');
  ok(await main.getByText(/Pagar R\$\s800,00 por mês no total, em até 60 meses\./).isVisible(), 'proposta = renda − essenciais (preserva o mínimo)');
  ok(await main.getByRole('button', { name: 'Imprimir ou salvar PDF' }).isVisible() && await main.getByRole('button', { name: 'Copiar texto' }).isVisible(), 'copiar e imprimir');
  const txt = await main.locator('#roteiro-texto').textContent();
  ok(txt.includes('Lei 14.181/2021') && txt.includes('Documentos para levar') && !/\d{3}\.\d{3}\.\d{3}-\d{2}/.test(txt), 'texto do roteiro sem CPF');
  await shot('5-roteiro');
  await main.getByRole('button', { name: 'Voltar às dívidas' }).click(); await espera();

  // 9. Copiar do Registrato: guia com link oficial e inclusão marcada.
  await main.getByRole('button', { name: 'Copiar do Registrato' }).click();
  const href = await dlg().locator('a[href]').first().evaluate(a => [a.href, a.target, a.rel]);
  ok(href[0].startsWith('https://www.gov.br/') && href[1] === '_blank' && href[2].includes('noopener'), 'link oficial em nova aba');
  await dlg().getByRole('button', { name: 'Incluir uma dívida' }).click(); await espera();
  ok(await dlg().locator('h2', { hasText: 'Incluir dívida do Registrato' }).isVisible() && await dlg().getByLabel('Os dados vieram do Registrato').isChecked(), 'inclusão já marcada como Registrato');
  await dlg().getByRole('button', { name: 'Cancelar' }).click(); await espera();

  // 10. Quitei: vai para as quitadas com o prazo para o nome sair.
  await main.getByRole('button', { name: 'Quitei Cartão' }).click();
  await dlg().getByRole('button', { name: 'Marcar como quitada' }).click(); await espera();
  const q = await estado(async () => { const { app } = await import('/js/app.js'); return app.state.tools.debts.find(d => d.name === 'Cartão'); });
  ok(q.quitada === '2026-12-31' && q.balance === 0 && q.acordo.quitadoEm === '2026-12-31', 'quitada com a data');
  if (!await main.locator('summary', { hasText: 'Dívidas quitadas' }).evaluate(s => s.parentElement.open)) await main.locator('summary', { hasText: 'Dívidas quitadas' }).click();
  await main.getByRole('button', { name: 'Meu nome já saiu: Cartão' }).click(); await espera();
  const bx = await estado(async () => { const { app } = await import('/js/app.js'); return app.state.tools.debts.find(d => d.name === 'Cartão').acordo.baixaConfirmada; });
  ok(bx === true, 'baixa confirmada');
  await shot('6-final');

  // 11. Estado antigo sem campos novos continua abrindo.
  await p.evaluate(async () => { const { app } = await import('/js/app.js'); app.state.tools.debts = [{ id: 'v', name: 'Antiga', balance: 50000, rate: 300, min: 5000 }]; delete app.state.tools.saida; app.ir('ferramentas', { ferramenta: 'dividas' }); }); await espera();
  ok(await main.getByText('Antiga', { exact: true }).isVisible() && await main.getByRole('button', { name: 'Avaliar proposta: Antiga' }).isVisible(), 'dívida antiga abre com os botões novos');
  // Tela resumida (dividas): sem a chave que abre tudo, o resumo aparece e o "Ver detalhes" começa fechado.
  await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); for (const k of Object.keys(localStorage)) if (k.startsWith('gaveta-det-')) localStorage.removeItem(k); });
  await p.evaluate(async () => { const { app } = await import('/js/app.js'); app.ir('visao'); }); await p.waitForTimeout(400);
  await p.evaluate(async () => { const { app } = await import('/js/app.js'); app.ir('ferramentas', { ferramenta: 'dividas' }); }); await p.waitForTimeout(600);
  ok(await main.locator('.resumo-tela').count() === 1 && await main.locator('details.ver-detalhes[data-det="dividas"]').evaluate(d => !d.open), 'dívidas abre com o resumo e o Ver detalhes fechado');
  // Desafio das 52 semanas: resumo no topo, progresso do ano recolhido.
  await p.evaluate(async () => { const { app } = await import('/js/app.js'); app.ir('ferramentas', { ferramenta: 'semanas' }); }); await p.waitForTimeout(500);
  if (await main.getByRole('button', { name: 'Começar o desafio' }).count()) { await main.getByRole('button', { name: 'Começar o desafio' }).click(); await dlg().getByRole('button', { name: 'Salvar' }).click(); await espera(); }
  ok(await main.locator('.resumo-tela').count() === 1 && await main.locator('details.ver-detalhes[data-det="semanas"]').evaluate(d => !d.open) && await main.locator('.grade52 button').count() === 52, '52 semanas com o resumo e a grade à vista');
  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); if (errs.length) console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); });
