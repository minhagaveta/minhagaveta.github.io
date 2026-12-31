// Teste de fumaça com interações da tela Viagens: criar viagem, orçamento por dia e por pessoa, marcar lançamentos da viagem,
// lançar gasto em dólar com IOF e barreira de duplicados, reservas, resumo, aviso na Visão geral, Dividir e cofrinho.
// Data fixa em 21/11/2026 (os dados fictícios têm Hotel Serra em 20/11/2026). Uso: CHROME=/tmp/chromium node tests/fumaca-viagem.cjs [pasta-de-imagens|-]  (CELULAR=1 para celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '', telas = process.argv.slice(3), PW = 'uma frase bem longa 1';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2', ofx: 'text/plain', csv: 'text/csv', xlsx: 'application/octet-stream' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
(async () => {
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, br = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), errs = [];
  const c = await br.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  await c.clock.setFixedTime(new Date('2026-11-21T12:00:00'));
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
  const tem = async (t, n = 1) => (await p.getByText(t).count()) >= n;
  const abre = async n => { await ir('viagem'); const b = p.getByRole('button', { name: 'Abrir ' + n }); if (await b.count()) { await b.click(); await espera(); } if (await p.locator('main h1', { hasText: n }).count() !== 1) throw new Error('não abriu ' + n); };
  await ir('viagem');
  ok(await tem('Planeje a viagem sem planilha e sem susto na volta.'), 'tela vazia com convite');
  await shot('viagem-vazia');
  // Criar a viagem em dólar
  await p.getByRole('button', { name: 'Nova viagem' }).click();
  await dlg().getByLabel('Nome da viagem').fill('Serra'); await dlg().getByLabel('Destino (opcional)').fill('Gramado');
  await dlg().getByLabel('Ida', { exact: true }).fill('2026-11-18'); await dlg().getByLabel('Volta', { exact: true }).fill('2026-11-23'); await dlg().getByLabel('Quantas pessoas').fill('2');
  ok(await dlg().getByLabel(/Cotação/).isHidden(), 'cotação escondida em reais');
  await dlg().getByLabel('Moeda dos gastos no destino').selectOption('USD');
  await dlg().getByLabel(/Cotação/).fill('5,40');
  ok(await dlg().getByLabel(/IOF no cartão/).inputValue() === '3,5', 'IOF de 3,5% como premissa');
  await dlg().getByRole('button', { name: 'Criar viagem' }).click(); await espera();
  ok(await p.locator('main h1', { hasText: 'Serra' }).count() === 1, 'viagem criada e aberta');
  ok(await tem('Dia 4 de 6 da viagem.'), 'situação durante a viagem');
  // Orçamento: por dia em reais, por dia e por pessoa em dólar, total em reais
  await p.getByRole('button', { name: 'Montar o orçamento' }).click();
  const linha = n => dlg().locator('fieldset.vg-orc-linha', { hasText: n });
  await linha('Hospedagem').getByLabel('Hospedagem: valor').fill('100'); await linha('Hospedagem').getByLabel('Hospedagem: como conta').selectOption('dia'); await linha('Hospedagem').getByLabel('Valor em reais').check();
  await linha('Alimentação').getByLabel('Alimentação: valor').fill('20'); await linha('Alimentação').getByLabel('Alimentação: como conta').selectOption('diapessoa');
  await linha('Transporte').getByLabel('Transporte: valor').fill('500'); await linha('Transporte').getByLabel('Valor em reais').check();
  ok(await dlg().getByText(/Total: R\$\s2\.396,00 \(US\$ 443,70\)/).count() === 1, 'total do orçamento ao vivo: R$ 600 + US$ 240 × 5,40 + R$ 500');
  await dlg().getByRole('button', { name: 'Salvar orçamento' }).click(); await espera();
  ok(await tem(/Planejado: R\$\s100,00 por dia × 6/), 'explica a conta por dia');
  // Marcar lançamento existente (Hotel Serra, dos dados fictícios)
  const hotel = p.locator('li.vg-gasto', { hasText: 'Hotel Serra' });
  ok(await hotel.count() === 1, 'lançamento entre as datas aparece para marcar');
  await hotel.getByRole('checkbox').check(); await espera();
  ok(await p.locator('li.vg-gasto.marcado', { hasText: 'Hotel Serra' }).getByRole('combobox').inputValue() === 'hospedagem', 'categoria sugerida: hospedagem');
  ok(await tem(/R\$\s540,00 de R\$\s600,00/), 'planejado x gasto da hospedagem');
  await shot('viagem-durante');
  // Lançar gasto em dólar no cartão
  await p.getByRole('button', { name: 'Lançar gasto' }).click();
  await dlg().getByLabel('Descrição').fill('Jantar fondue'); await dlg().getByLabel('Valor em US$').fill('50');
  ok(await dlg().getByText(/US\$ 50,00 × R\$ 5,40 = R\$\s270,00/).count() === 1, 'conversão pela cotação');
  ok(await dlg().getByText(/\(R\$\s9,45\) = R\$\s279,45/).count() === 1, 'IOF de 3,5% somado');
  ok(await dlg().getByText(/estimativa pela lei de hoje/).count() === 1, 'IOF citado como estimativa');
  await dlg().getByLabel('Como pagou').selectOption('especie');
  ok(await dlg().getByText(/Total: R\$\s270,00/).count() === 1, 'em espécie, sem IOF na compra');
  await dlg().getByLabel('Como pagou').selectOption('cartao');
  await dlg().getByRole('button', { name: 'Lançar gasto' }).click(); await espera();
  ok(await p.locator('li.vg-gasto.marcado', { hasText: 'Jantar fondue' }).count() === 1, 'gasto virou lançamento já marcado');
  ok(await tem(/R\$\s279,45 de R\$\s1\.296,00/), 'alimentação: gasto x planejado');
  // De novo: a barreira de duplicados pergunta antes
  await p.getByRole('button', { name: 'Lançar gasto' }).click();
  await dlg().getByLabel('Descrição').fill('Jantar fondue'); await dlg().getByLabel('Valor em US$').fill('50'); await espera();
  ok(await dlg().getByText('Parece que este gasto já está nos lançamentos.', { exact: false }).count() === 1, 'barreira de duplicados avisa');
  await shot('viagem-duplicado');
  await dlg().getByRole('radio', { name: /Marcar o que já existe/ }).check();
  await dlg().getByRole('button', { name: 'Lançar gasto' }).click(); await espera();
  ok(await p.locator('li.vg-gasto', { hasText: 'Jantar fondue' }).count() === 1, 'nada lançado de novo');
  await ir('lancamentos'); ok(await p.locator('main tbody tr', { hasText: 'Jantar fondue' }).count() === 1, 'lançamento aparece em Lançamentos uma vez só');
  // Reserva parcelada
  await abre('Serra');
  await p.getByRole('button', { name: 'Incluir reserva' }).click();
  await dlg().getByLabel('Valor total pago, em reais').fill('1.200'); await dlg().getByLabel('Como pagou').selectOption('3'); await dlg().getByLabel('Data da compra').fill('2026-10-05');
  await dlg().getByRole('button', { name: 'Incluir reserva' }).click(); await espera();
  ok(await tem(/3 parcelas de R\$\s400,00/), 'reserva parcelada');
  ok(await tem(/Parcelas das reservas que ainda vão cair na fatura: R\$\s400,00 em novembro, R\$\s400,00 em dezembro/), 'parcelas futuras');
  ok(await tem(/Gasto\s*R\$\s2\.019,45/) || await p.locator('dl.trio dd', { hasText: 'R$ 2.019,45' }).count() > 0, 'gasto total soma reserva e lançamentos');
  ok(await tem(/Até agora, a viagem custou R\$\s2\.019,45, R\$\s1\.009,73 por pessoa\./), 'resumo em frases com gasto por pessoa');
  ok(await tem(/Transporte foi o que mais pesou/), 'categoria que mais pesou');
  ok(await tem(/Passou do planejado em transporte/), 'categoria que passou do planejado');
  await shot('viagem-resumo');
  // Visão geral: aviso da viagem em andamento
  await ir('visao'); ok(await tem(/Serra: (sobram|o orçamento já passou)/), 'aviso na Visão geral');
  // Dividir com quem foi
  await abre('Serra');
  await p.getByRole('button', { name: 'Dividir com quem foi' }).click(); await p.waitForTimeout(500);
  ok(await p.locator('main h1', { hasText: 'Dividir despesas' }).count() === 1, 'abre Dividir despesas');
  // Segunda viagem, no futuro: quanto guardar e cofrinho
  await ir('viagem'); if (await p.getByRole('button', { name: 'Todas as viagens' }).count()) { await p.getByRole('button', { name: 'Todas as viagens' }).click(); await espera(); }
  await p.getByRole('button', { name: 'Nova viagem' }).click();
  await dlg().getByLabel('Nome da viagem').fill('Praia'); await dlg().getByLabel('Ida', { exact: true }).fill('2027-02-10'); await dlg().getByLabel('Volta', { exact: true }).fill('2027-02-14');
  await dlg().getByRole('button', { name: 'Criar viagem' }).click(); await espera();
  ok(await tem('Faltam 81 dias para Praia.'), 'dias até a viagem');
  await p.getByRole('button', { name: 'Montar o orçamento' }).click();
  await dlg().getByLabel('Hospedagem: valor').fill('3.000'); await dlg().getByRole('button', { name: 'Salvar orçamento' }).click(); await espera();
  ok(await tem('Guarde R$ 1.000 por mês até janeiro de 2027.'), 'quanto guardar por mês até a data');
  await p.getByRole('button', { name: 'Atualizar quanto já guardei' }).click(); await dlg().getByLabel('Valor guardado').fill('600'); await dlg().getByRole('button', { name: 'Salvar' }).click(); await espera();
  ok(await tem('Guarde R$ 800 por mês até janeiro de 2027.'), 'o que já guardou reduz o valor por mês');
  await shot('viagem-antes');
  await p.getByRole('button', { name: 'Criar cofrinho para a viagem' }).click();
  ok(await dlg().getByText('Viagem: Praia').count() === 1, 'dados do cofrinho');
  await dlg().getByRole('button', { name: 'Abrir Reserva e metas' }).click(); await p.waitForTimeout(600);
  ok(await p.locator('main h1', { hasText: 'Reserva e metas' }).count() === 1, 'leva à tela de metas');
  // Lista e exclusão
  await ir('viagem'); if (await p.getByRole('button', { name: 'Todas as viagens' }).count()) { await p.getByRole('button', { name: 'Todas as viagens' }).click(); await espera(); }
  ok(await p.locator('li.vg-cartao').count() === 2, 'lista com duas viagens');
  await shot('viagem-lista');
  await abre('Praia');
  await p.getByRole('button', { name: 'Excluir viagem' }).click(); await dlg().getByRole('button', { name: 'Excluir' }).click(); await espera();
  ok(await p.locator('li.vg-cartao').count() === 1, 'viagem excluída');
  await p.locator('#toast button', { hasText: 'Desfazer' }).click(); await espera();
  ok(await p.locator('li.vg-cartao').count() === 2, 'desfazer a exclusão');

  // Tela resumida (viagem): sem a chave que abre tudo, o resumo aparece e o "Ver detalhes" começa fechado.
  await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); for (const k of Object.keys(localStorage)) if (k.startsWith('gaveta-det-')) localStorage.removeItem(k); });
  await ir('visao'); await ir('viagem');
  ok(await p.locator('.resumo-tela').count() === 1 && /Falta guardar|sobra por dia/.test(await p.locator('.resumo-tela .resumo-rot').textContent()), 'lista abre com o resumo da próxima viagem');
  await abre('Serra');
  ok(await p.locator('.resumo-tela').count() === 1 && await p.locator('details.ver-detalhes[data-det="viagem"]').evaluate(d => !d.open), 'viagem abre com o resumo e o Ver detalhes fechado');
  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); process.exit(1); });
