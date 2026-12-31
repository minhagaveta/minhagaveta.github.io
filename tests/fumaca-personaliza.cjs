// Teste de fumaça com interações: personalização dos métodos (renomear, porcentagens, novo grupo, separar, juntar, cor, prévia, voltar ao original),
// método Pague-se primeiro, pagar com a caixinha (com a barreira de duplicados) e a visão "Para onde vai o que eu guardo".
// Data fixa em 22/12/2026. Uso: CHROME=/tmp/chromium node tests/fumaca-personaliza.cjs [pasta-de-imagens|-]   (CELULAR=1 para tela de celular)
// Opção: CELULAR=1 usa tela de celular.
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '', telas = process.argv.slice(3), PW = 'uma frase bem longa 1';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2', ofx: 'text/plain', csv: 'text/csv', xlsx: 'application/octet-stream' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
(async () => {
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, br = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), errs = [];
  const c = await br.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  await c.clock.setFixedTime(new Date('2026-12-22T12:00:00'));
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

  const shot = async n => { if (shots) await p.screenshot({ path: path.join(shots, n + '.png'), fullPage: true }); };
  const ok = (c, m) => { if (!c) throw new Error('Falhou: ' + m); console.log('ok: ' + m); };
  const dlg = () => p.locator('dialog[open]'), espera = () => p.waitForTimeout(300), ir = async t => { await p.evaluate(t => { location.hash = t; }, t); await p.waitForTimeout(500); };
  const g = id => p.locator(`li.pers-grupo[data-g="${id}"]`);
  // 50/30/20
  await ir('plano');
  await p.locator('#card-r503020').getByRole('button', { name: 'Usar este' }).click(); await espera();
  ok(await p.getByText('As três partes').count() === 1, 'plano 50/30/20 em uso');
  await p.getByRole('button', { name: 'Personalizar' }).click(); await espera();
  ok(await p.getByRole('heading', { name: 'Personalizar: 50/30/20' }).count() === 1, 'editor aberto');
  await p.getByLabel('Nome de Desejos').fill('Desejos e lazer'); await p.getByLabel('Porcentagem de Desejos').fill('25'); await espera();
  ok(await p.getByText(/Soma: 95%\. Faltam 5%/).count() === 1, 'soma conferida com aviso');
  await p.getByRole('button', { name: 'Novo grupo', exact: true }).click();
  await dlg().getByLabel('Nome').fill('Pets'); await dlg().getByLabel('Porcentagem da renda').fill('5'); await dlg().getByRole('button', { name: 'Criar' }).click(); await espera();
  ok(await p.getByText('Os percentuais somam 100%. Cada real da renda tem um lugar.').count() === 1, 'novo grupo fecha 100%');
  await g('necessidades').getByRole('button', { name: 'Separar em dois' }).click();
  await dlg().getByLabel('Nome do grupo novo').fill('Moradia e contas'); await dlg().getByLabel(/Quanto da porcentagem/).fill('30');
  await dlg().getByRole('checkbox', { name: 'Moradia' }).check(); await dlg().getByRole('button', { name: 'Separar' }).click(); await espera();
  ok(await g('necessidades').getByLabel('Porcentagem de Necessidades').inputValue() === '20', 'separar tira a porcentagem do original');
  ok(await g('p-moradia-e-contas').getByText('Centros: Moradia.').count() === 1, 'centro escolhido vai para o grupo novo');
  await g('p-pets').getByRole('button', { name: 'Juntar com outro' }).click();
  await dlg().getByLabel('Juntar com').selectOption({ label: 'Desejos e lazer' }); await dlg().getByRole('button', { name: 'Juntar' }).click(); await espera();
  ok(await g('p-pets').count() === 0 && await g('desejos').getByLabel(/Porcentagem/).inputValue() === '30', 'juntar soma as porcentagens');
  await g('desejos').getByRole('button', { name: 'Cor 5' }).click(); await espera();
  ok(await g('desejos').getByRole('button', { name: 'Cor 5' }).getAttribute('aria-pressed') === 'true', 'cor escolhida');
  await p.locator('label', { has: p.locator('span', { hasText: /^Lazer$/ }) }).locator('select').selectOption({ label: 'Necessidades' }); await espera();
  ok(await p.getByText('Desejos passa a se chamar Desejos e lazer.').count() === 1, 'prévia: renomear');
  ok(await p.getByText('Moradia: de Necessidades para Moradia e contas.').count() === 1, 'prévia: separar');
  ok(await p.getByText('Lazer: de Desejos para Necessidades.').count() === 1, 'prévia: mapeamento');
  await shot('personalizar');
  await p.getByRole('button', { name: 'Salvar o meu jeito' }).click(); await espera();
  ok(await p.getByText('As suas partes').count() === 1, 'plano personalizado salvo');
  ok(await p.getByText('Moradia e contas (30%)').count() === 1 && await p.getByText('Desejos e lazer (30%)').count() === 1, 'grupos novos no plano');
  await shot('plano-personalizado');
  // Voltar ao modelo original
  await p.getByRole('button', { name: 'Personalizar' }).click(); await espera();
  await p.getByRole('button', { name: 'Voltar ao modelo original' }).click(); await dlg().getByRole('button', { name: 'Voltar ao original' }).click(); await espera();
  ok(await p.getByText('As três partes').count() === 1 && await p.getByText('Desejos (30%)').count() === 1, 'voltou ao modelo original');
  // Pague-se primeiro
  await p.getByRole('button', { name: 'Trocar método' }).click(); await espera();
  await p.locator('#card-pague').getByRole('button', { name: 'Usar este' }).click(); await espera();
  await p.getByRole('button', { name: 'Renda e dia do salário' }).click(); await dlg().getByLabel('Renda do mês').fill('5.000,00'); await dlg().getByLabel(/Dia em que o salário cai/).fill('5'); await dlg().getByRole('button', { name: 'Salvar' }).click(); await espera();
  ok(await p.getByText(/Em novembro de 2026, você separou R\$\s[\d.,]+ dos R\$\s1\.000,00 planejados/).count() === 1, 'pague-se primeiro: quanto separar (20% de R$ 5.000)');
  await p.reload(); await p.waitForTimeout(1500); // dentro dos 45 minutos, recarregar continua conectado
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
  await ir('plano');
  await p.getByRole('button', { name: 'Renda e dia do salário' }).click(); ok(await dlg().getByLabel(/Dia em que o salário cai/).inputValue() === '5', 'método novo e dia do salário sobrevivem a recarregar'); await dlg().getByRole('button', { name: 'Cancelar' }).click();
  // Caixinha: IPVA, guardar e pagar com a caixinha
  await ir('anuais');
  await p.locator('.anuais-modelos').getByRole('button', { name: 'IPVA', exact: true }).click();
  await dlg().getByLabel('Valor estimado').fill('1.800,00'); await dlg().getByLabel('Como vai pagar').selectOption('1'); await dlg().getByLabel('Dia do vencimento (opcional)').fill('20');
  await dlg().getByRole('button', { name: 'Incluir' }).click(); await espera();
  const ipva = p.locator('li.anuais-item', { hasText: 'IPVA' });
  ok(await ipva.getByText('Caixinha do IPVA').count() === 1, 'nome da caixinha');
  await ipva.getByRole('button', { name: 'Guardar', exact: true }).click(); await dlg().getByLabel('Valor guardado').fill('900'); await dlg().getByRole('button', { name: 'Guardar' }).click(); await espera();
  ok(await ipva.locator('.caixinha-saldo').getByText('R$ 900,00').count() === 1, 'saldo da caixinha');
  await ir('plano');
  ok(await p.getByText(/das despesas do ano/).count() > 0, 'caixinhas entram no plano do mês');
  await shot('plano-pague');
  await ir('anuais');
  await ipva.getByRole('button', { name: 'Pagar com a caixinha' }).click();
  ok(await dlg().getByText('Fica na caixinha').count() === 1 && await dlg().getByText(/Os R\$\s900,00 restantes saem do orçamento do mês/).count() === 1, 'janela explica o que vai acontecer');
  await shot('pagar-caixinha');
  await dlg().getByRole('button', { name: 'Pagar com a caixinha' }).click(); await espera();
  ok(await ipva.getByText('vence em jan/28').count() === 1, 'vencimento marcado como pago');
  ok(await ipva.locator('.caixinha-saldo').getByText('R$ 0,00').count() === 1, 'valor saiu da caixinha');
  await p.locator('#toast button', { hasText: 'Desfazer' }).click(); await espera();
  ok(await ipva.locator('.caixinha-saldo').getByText('R$ 900,00').count() === 1 && await ipva.getByText('vence em jan/27').count() === 1, 'desfazer devolve tudo');
  await ipva.getByRole('button', { name: 'Pagar com a caixinha' }).click(); await dlg().getByRole('button', { name: 'Pagar com a caixinha' }).click(); await espera();
  await ir('lancamentos'); await p.locator('#periodo').selectOption('todos'); await p.getByLabel('Buscar').fill('IPVA'); await p.waitForTimeout(600);
  ok(await p.getByText(/^1 lançamento, saldo de −R\$\s1\.800,00/).count() === 1, 'lançamento de saída criado');
  // Painel "Este lançamento alimenta": mostra a caixinha e a despesa do ano ligadas, com botão para abrir
  await p.locator('main tbody button.abre').first().click(); await p.waitForTimeout(300);
  const alimenta = dlg().locator('section.alimenta');
  ok(await alimenta.getByText(/Caixinha IPVA/).count() === 1 && await alimenta.getByText('Despesas do ano', { exact: true }).count() === 1, 'painel mostra a caixinha e a despesa do ano');
  await alimenta.getByRole('button', { name: /Abrir Caixinha/ }).click(); await espera();
  ok(await p.locator('main h1').first().innerText() === 'Despesas do ano', 'botão do painel abre a tela ligada');
  // Desfaz só a marcação pelo histórico: o lançamento fica, e pagar de novo mostra a barreira de duplicados
  await ir('anuais');
  await ipva.locator('summary').click(); await ipva.getByRole('button', { name: 'Desfazer o pagamento de jan/27' }).click(); await espera();
  await ipva.getByRole('button', { name: 'Pagar com a caixinha' }).click();
  ok(await dlg().getByText(/Parece que este pagamento já está nos lançamentos/).count() === 1, 'aviso de lançamento igual no mês');
  ok(await dlg().getByRole('radio', { name: /Usar o que já existe/ }).isChecked(), 'usar o lançamento existente vem marcado');
  await dlg().getByRole('button', { name: 'Pagar com a caixinha' }).click(); await espera();
  await ir('lancamentos'); await p.locator('#periodo').selectOption('todos'); await p.getByLabel('Buscar').fill('IPVA'); await p.waitForTimeout(600);
  ok(await p.getByText(/^1 lançamento, saldo de −R\$\s1\.800,00/).count() === 1, 'nenhum lançamento duplicado');
  // Para onde vai o que eu guardo
  await ir('metas');
  ok(await p.locator('#para-onde').getByText('Para onde vai o que eu guardo').count() === 1, 'visão das quatro gavetas');
  ok(await p.locator('#para-onde .gaveta.g-caixinhas').getByText('1 caixinha', { exact: false }).count() === 1, 'caixinhas aparecem junto dos cofrinhos');
  await p.getByText('Qual a diferença entre reserva, caixinhas, cofrinhos e longo prazo?').click();
  ok(await p.getByText(/Para contas certas que não vêm todo mês/).count() > 0, 'explicação para leigos');
  await shot('metas-para-onde');
  // Tela resumida (plano): sem a chave que abre tudo, o resumo aparece e o "Ver detalhes" começa fechado.
  await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); for (const k of Object.keys(localStorage)) if (k.startsWith('gaveta-det-')) localStorage.removeItem(k); });
  await p.evaluate(() => { location.hash = 'visao'; }); await p.waitForTimeout(400); await p.evaluate(() => { location.hash = 'plano'; }); await p.waitForTimeout(600);
  if (await p.locator('.resumo-tela').count() !== 1 || await p.locator('details.ver-detalhes[data-det="plano"]').count() !== 1 || await p.locator('details.ver-detalhes[data-det="plano"]').evaluate(d => d.open)) throw new Error('Falhou: tela plano resumida');
  console.log('ok: tela plano abre com o resumo e o Ver detalhes fechado');
  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); process.exit(1); });
