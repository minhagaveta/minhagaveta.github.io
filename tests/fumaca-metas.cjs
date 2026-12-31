// Teste de fumaça com interações da tela Reserva e metas (criar meta, guardar, desfazer, retirar, reserva no cofrinho).
// Baseado em tests/fumaca.cjs: abre o app no modo local, com dados fictícios, visita as telas pedidas e falha se houver erro no console.
// Uso: CHROME=/tmp/chromium node tests/fumaca.cjs [pasta-de-imagens|-] tela1 tela2 ...   (sem telas: visita todas do menu)
// Opção: CELULAR=1 usa tela de celular.
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '', telas = process.argv.slice(3), PW = 'uma frase bem longa 1';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2', ofx: 'text/plain', csv: 'text/csv', xlsx: 'application/octet-stream' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
(async () => {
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

  const shot = async n => { if (shots) await p.screenshot({ path: path.join(shots, n + '.png'), fullPage: true }); };
  const ok = (c, m) => { if (!c) throw new Error('Falhou: ' + m); console.log('ok: ' + m); };
  const dlg = () => p.locator('dialog[open]');
  // Nova meta: um botão só, que pergunta o tipo (Caixinha com data, Despesa do ano, Desafio ou Projeto de vida).
  const novaMeta = async tipo => { await p.getByRole('button', { name: 'Nova meta' }).first().click(); if (tipo) await dlg().getByRole('radio', { name: new RegExp(tipo) }).check(); await dlg().getByRole('button', { name: 'Continuar' }).click(); await p.waitForTimeout(150); };
  await p.evaluate(() => { location.hash = 'metas'; }); await p.waitForTimeout(500);
  ok(await p.getByText('Alcançada com os dados fictícios.').count() > 0, 'dados fictícios não gravam medalha');
  // Criar meta
  await novaMeta();
  await dlg().getByLabel('Nome').fill('Viagem'); await dlg().getByLabel('Quanto quer juntar').fill('1.200,00');
  const d = new Date(); d.setMonth(d.getMonth() + 6); await dlg().getByLabel('Até quando (opcional)').fill(d.toISOString().slice(0, 10));
  await dlg().getByRole('button', { name: 'Criar meta' }).click(); await p.waitForTimeout(300);
  ok(await p.locator('#app li.cofrinho h3', { hasText: 'Viagem' }).count() === 1, 'meta criada');
  ok(await p.getByText(/por mês, ou cerca de/).count() > 0, 'mostra quanto guardar por mês e por dia');
  // Guardar
  const card = p.locator('li.cofrinho', { hasText: 'Viagem' });
  await card.getByRole('button', { name: 'Guardar', exact: true }).click();
  await dlg().getByLabel('Valor guardado').fill('300'); await dlg().getByRole('button', { name: 'Guardar' }).click(); await p.waitForTimeout(300);
  ok(await card.getByText('Faltam R$ 900,00.').count() === 1, 'depósito reduz o que falta');
  ok(await p.getByText(/Uma semana guardando/).count() === 1, 'sequência de semanas começa');
  await shot('metas-deposito');
  // Desfazer pelo aviso
  await p.locator('#toast button', { hasText: 'Desfazer' }).click(); await p.waitForTimeout(300);
  ok(await card.getByText('Faltam R$ 1.200,00.').count() === 1, 'desfazer pelo aviso remove o depósito');
  // Guardar de novo e desfazer pelo histórico
  await card.getByRole('button', { name: 'Guardar', exact: true }).click(); await dlg().getByLabel('Valor guardado').fill('1.200,00'); await dlg().getByRole('button', { name: 'Guardar' }).click(); await p.waitForTimeout(300);
  ok(await card.getByText('Concluída').count() === 1, 'meta concluída');
  ok(await p.locator('.medalhas li.tem', { hasText: 'Primeira meta concluída' }).count() === 1, 'medalha da primeira meta');
  await card.getByRole('button', { name: 'Retirar' }).click(); await dlg().getByLabel('Valor que saiu').fill('200'); await dlg().getByRole('button', { name: 'Registrar retirada' }).click(); await p.waitForTimeout(300);
  ok(await card.getByText('Faltam R$ 200,00.').count() === 1, 'retirada registrada');
  await card.locator('summary').click(); await card.getByRole('button', { name: /^Desfazer R\$ 200,00/ }).click(); await p.waitForTimeout(300);
  ok(await card.getByText('Concluída').count() === 1, 'desfazer pelo histórico');
  // Reserva no cofrinho
  await p.getByRole('button', { name: 'Prefiro registrar no cofrinho' }).click(); await p.waitForTimeout(300);
  await p.locator('#reserva').getByRole('button', { name: 'Guardar', exact: true }).click(); await dlg().getByLabel('Valor guardado').fill('1.000,00'); await dlg().getByRole('button', { name: 'Guardar' }).click(); await p.waitForTimeout(300);
  ok(await p.locator('#reserva').getByText('R$ 1.000,00').count() > 0, 'cofrinho da reserva conta');
  // Ajustar a reserva: 6 meses e data
  await p.getByRole('button', { name: 'Ajustar a reserva' }).click(); await dlg().getByLabel('Quantos meses de gastos essenciais guardar').selectOption('6');
  await dlg().getByLabel('Até quando quer completar (opcional)').fill(d.toISOString().slice(0, 10)); await dlg().getByRole('button', { name: 'Salvar' }).click(); await p.waitForTimeout(300);
  ok(await p.getByText('A meta é de 6 meses. Cada quadrinho é um mês.').count() === 1, 'meses da reserva ajustados');
  ok(await p.locator('#reserva').getByText(/por dia/).count() > 0, 'ritmo da reserva por dia');
  // Excluir meta
  await card.getByRole('button', { name: 'Excluir Viagem' }).click(); await dlg().getByRole('button', { name: 'Excluir' }).click(); await p.waitForTimeout(300);
  ok(await p.locator('li.cofrinho').count() === 0, 'meta excluída');
  // Projetos de vida: modelo de casamento (criar, prévia, Paguei, editar, apagar e desfazer, excluir)
  const daqui = n => { const x = new Date(); x.setMonth(x.getMonth() + n); return x.toISOString().slice(0, 10); };
  await novaMeta('Projeto de vida');
  await dlg().getByRole('button', { name: 'Casamento', exact: true }).click();
  ok(await dlg().getByRole('button', { name: 'Casamento', exact: true }).getAttribute('aria-pressed') === 'true', 'modelo escolhido');
  await dlg().getByLabel('Data do casamento').fill(daqui(12)); await dlg().getByLabel('Quantos convidados').fill('100');
  await dlg().getByText(/Guarde\s+R\$/).waitFor();
  ok(await dlg().locator('.pj-previa li', { hasText: 'Buffet' }).count() === 1, 'prévia com os itens');
  ok(await dlg().getByText(/Referência de dezembro de 2025, ajuste ao seu caso/).count() === 1, 'data da referência na prévia');
  await dlg().getByLabel('Nível').selectOption('eco'); await p.waitForTimeout(100);
  await dlg().getByRole('button', { name: 'Criar meta' }).click(); await p.waitForTimeout(300);
  const pj = p.locator('li.cofrinho', { hasText: 'Casamento' });
  ok(await pj.locator('.chip.projeto').count() === 1, 'projeto criado com selo do modelo');
  await pj.locator('summary', { hasText: 'Itens do projeto' }).click();
  ok(await pj.locator('.pj-item').count() === 13, 'treze itens');
  await pj.getByRole('button', { name: 'Paguei Buffet' }).click(); await dlg().getByLabel('Quanto pagou no total').fill('9.000,00'); await dlg().getByRole('button', { name: 'Salvar' }).click(); await p.waitForTimeout(300);
  ok(await pj.locator('.pj-item.feito', { hasText: 'Buffet' }).count() === 1, 'item pago');
  ok(await pj.getByText(/acima\)/).count() === 1, 'pago acima do previsto aparece');
  await pj.getByRole('button', { name: 'Editar item Lua de mel' }).click(); await dlg().getByLabel('Previsto').fill('0'); await dlg().getByRole('button', { name: 'Salvar' }).click(); await p.waitForTimeout(300);
  await pj.getByRole('button', { name: 'Apagar item Filmagem' }).click(); await p.waitForTimeout(200);
  ok(await pj.locator('.pj-item', { hasText: 'Filmagem' }).count() === 0, 'item apagado');
  await p.locator('#toast button', { hasText: 'Desfazer' }).click(); await p.waitForTimeout(300);
  ok(await p.locator('li.cofrinho', { hasText: 'Casamento' }).locator('.pj-item', { hasText: 'Filmagem' }).count() === 1, 'desfazer devolve o item');
  await shot('metas-projeto');
  // Morar junto: custo do mês depois da data e parte de cada um
  await novaMeta('Projeto de vida'); await dlg().getByRole('button', { name: 'Morar junto' }).click();
  await dlg().getByLabel('Quando vão se mudar').fill(daqui(6)); await dlg().getByText(/mais caro/).first().waitFor().catch(async e => { console.log(await dlg().innerText()); throw e; });
  await dlg().getByRole('button', { name: 'Criar meta' }).click(); await p.waitForTimeout(300);
  const mj = p.locator('li.cofrinho', { hasText: 'Morar junto' });
  ok(await mj.getByText(/seu mês fica/).count() === 1, 'mês mais caro depois da data');
  ok(await mj.getByText(/Meio a meio:/).count() === 1, 'parte de cada um');
  await mj.getByLabel('Renda da pessoa 1').fill('6.000,00'); await mj.getByLabel('Renda da pessoa 2').fill('3.000,00');
  ok(await mj.getByText(/Pela renda:/).count() === 1, 'divide pela renda');
  // Bebê com opcional e Viagem leva para Viagens
  await novaMeta('Projeto de vida'); await dlg().getByRole('button', { name: 'Bebê' }).click();
  await dlg().getByLabel('Data prevista do parto').fill(daqui(7)); await dlg().getByRole('checkbox', { name: /Parto particular/ }).check();
  await dlg().locator('.pj-previa li', { hasText: 'Parto particular' }).waitFor();
  await dlg().getByRole('button', { name: 'Criar meta' }).click(); await p.waitForTimeout(300);
  ok(await p.locator('li.cofrinho', { hasText: 'Chegada do bebê' }).getByText(/os primeiros 24 meses/).count() === 1, 'bebê: custo por 24 meses');
  for (const n of ['Casamento', 'Morar junto', 'Chegada do bebê']) { await p.locator('li.cofrinho', { hasText: n }).getByRole('button', { name: 'Excluir ' + n }).click(); await dlg().getByRole('button', { name: 'Excluir' }).click(); await p.waitForTimeout(250); }
  ok(await p.locator('li.cofrinho').count() === 0, 'projetos excluídos');
  await novaMeta('Projeto de vida'); await dlg().getByRole('button', { name: /Viagem/ }).click(); await p.waitForTimeout(500);
  ok(await p.evaluate(() => location.hash) === '#viagem', 'Viagem abre a tela de Viagens');
  await p.evaluate(() => { location.hash = 'metas'; }); await p.waitForTimeout(400);
  await shot('metas-fim');
  await p.evaluate(() => { location.hash = 'visao'; }); await p.waitForTimeout(500);
  ok(await p.getByText(/Sua reserva cobre .* de gastos essenciais/).count() > 0, 'bloco na Visão geral');
  await shot('visao-metas');
  // Tela resumida (metas): sem a chave que abre tudo, o resumo aparece e o "Ver detalhes" começa fechado.
  await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); for (const k of Object.keys(localStorage)) if (k.startsWith('gaveta-det-')) localStorage.removeItem(k); });
  await p.evaluate(() => { location.hash = 'visao'; }); await p.waitForTimeout(400); await p.evaluate(() => { location.hash = 'metas'; }); await p.waitForTimeout(600);
  if (await p.locator('.resumo-tela').count() !== 1 || await p.locator('details.ver-detalhes[data-det="metas"]').count() !== 1 || await p.locator('details.ver-detalhes[data-det="metas"]').evaluate(d => d.open)) throw new Error('Falhou: tela metas resumida');
  console.log('ok: tela metas abre com o resumo e o Ver detalhes fechado');
  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); process.exit(1); });
