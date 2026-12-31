// Teste de interação da busca geral, do botão de dúvidas, do menu recolhível, das seções de Ferramentas e do cartão Novidades.
// Uso: CHROME=/tmp/chromium node tests/fumaca-busca.cjs [pasta-de-imagens]   (CELULAR=1 para tela de celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '', PW = 'uma frase bem longa 1', cel = !!process.env.CELULAR;
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
(async () => {
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, br = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), errs = [];
  const c = await br.newContext(cel ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on('pageerror', e => errs.push('pageerror: ' + e.message)); p.on('console', m => m.type() === 'error' && !/^Failed to load resource: net::ERR_TUNNEL_CONNECTION_FAILED/.test(m.text()) && errs.push('console: ' + m.text()));
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' })); // moedas (Visão geral e Cotações) sem rede
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); localStorage.setItem('gaveta-visao-mais', '1'); localStorage.setItem('gaveta-detalhes-abertos', '1'); localStorage.setItem('gaveta-sem-redirecionar', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); } catch {} });
  const shot = async n => shots && p.screenshot({ path: path.join(shots, (cel ? 'cel-' : '') + n + '.png') });
  const ok = (v, m) => { if (!v) throw new Error('Falhou: ' + m); console.log('ok:', m); };
  const vai = async h => { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(400); };
  const duvidas = p.locator('.bt-duvidas'), busca = p.locator('dialog.busca'), campo = p.locator('#busca-geral');
  await p.goto(url);
  ok(await duvidas.count() === 0, 'sem botão de dúvidas na tela de entrada');
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const c of await p.locator('form input[type=checkbox]').all()) await c.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor();
  await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
  await vai('visao');

  // 1. cartão Novidades
  const nov = p.locator('section.novidades');
  ok(await nov.isVisible(), 'cartão Novidades na Visão geral'); ok(await nov.locator('button.novidade').count() >= 6, 'seis a oito novidades');
  await shot('busca-visao');
  ok(await duvidas.isVisible(), 'botão de dúvidas visível'); ok(await duvidas.getAttribute('aria-label') === 'Tirar dúvidas', 'rótulo acessível do botão');
  const caixa = await duvidas.boundingBox(), vp = p.viewportSize(); ok(caixa.width >= 44 && caixa.height >= 44 && caixa.x + caixa.width <= vp.width && caixa.y + caixa.height <= vp.height, 'botão de 44 px ou mais, dentro da tela');
  if (cel) { const base = await p.locator('nav.base').boundingBox(); ok(caixa.y + caixa.height <= base.y - 4, 'botão acima da barra de baixo'); }
  await nov.getByRole('button', { name: 'Fechar as novidades' }).click(); await p.waitForTimeout(300);
  ok(await nov.count() === 0, 'Novidades fechadas'); await vai('lancamentos'); await vai('visao'); ok(await nov.count() === 0, 'continua fechado depois de navegar');

  // 2. Ctrl+K, navegação por teclado e abrir uma tela
  await p.keyboard.press('Control+k'); await busca.waitFor(); ok(await campo.evaluate(e => e === document.activeElement), 'Ctrl+K abre a busca com o foco no campo');
  ok(await busca.locator('[role=option]').count() >= 6, 'ações rápidas sem digitar');
  await campo.fill('gasolina'); await p.waitForTimeout(200);
  ok((await busca.locator('[role=option][aria-selected=true]').innerText()).includes('Diário do carro'), 'gasolina leva ao Diário do carro');
  await campo.fill('impost'); await p.waitForTimeout(200);
  const nomes = await busca.locator('[aria-labelledby=busca-g-telas] .busca-op-tit').allInnerTexts();
  ok(nomes.some(n => n.includes('IR das ações')) && nomes.some(n => /Salário líquido|Rescisão|Férias/.test(n)), 'imposto acha IR das ações e CLT');
  const sel = async () => busca.locator('[role=option][aria-selected=true]').getAttribute('id');
  const a0 = await sel(); await p.keyboard.press('ArrowDown'); const a1 = await sel(); ok(a0 !== a1, 'seta para baixo muda a escolha');
  ok(await campo.getAttribute('aria-activedescendant') === a1, 'aria-activedescendant acompanha');
  await p.keyboard.press('ArrowUp'); ok(await sel() === a0, 'seta para cima volta');
  await campo.fill('cofrinho'); await p.waitForTimeout(200); await shot('busca-aberta');
  await p.keyboard.press('Enter'); await p.waitForTimeout(500);
  ok(await busca.count() === 0 && await p.evaluate(() => location.hash) === '#metas', 'Enter abre Reserva e metas');

  // 3. "/" fora de campo de texto, Esc fecha
  await p.locator('main h1').click(); await p.keyboard.press('/'); await busca.waitFor(); ok(true, '"/" abre a busca');
  await p.keyboard.press('Escape'); await p.waitForTimeout(200); ok(await busca.count() === 0, 'Esc fecha a busca');

  // 4. lançamento por valor e por descrição
  const tx = await p.evaluate(async () => { const { app } = await import('/js/app.js'); const x = app.state.tx.find(t => !t.amount.toString().endsWith('00')) || app.state.tx[0]; return { id: x.id, desc: x.desc, v: (Math.abs(x.amount) / 100).toFixed(2).replace('.', ',') }; });
  if (cel) await p.locator('.topo .bt-busca').click(); else await p.locator('.busca-lado').click();
  await busca.waitFor(); ok(true, 'botão de lupa abre a busca');
  await campo.fill(tx.v); await p.waitForTimeout(250);
  const opTx = busca.locator('[aria-labelledby=busca-g-tx] [role=option]', { hasText: tx.desc }).first();
  ok(await opTx.count() === 1, `valor ${tx.v} acha ${tx.desc}`);
  await opTx.click(); await p.waitForTimeout(600);
  ok(await p.evaluate(() => location.hash) === '#lancamentos' && await p.locator('#busca').inputValue() === tx.v, 'Lançamentos abre filtrado pelo valor');
  ok(await p.locator('main tr.destaque').count() === 1, 'lançamento escolhido destacado');
  const desc = tx.desc.split(/\s+/)[0].toLowerCase();
  await p.keyboard.press('Control+k'); await campo.fill(desc); await p.waitForTimeout(250);
  ok(await busca.locator('[aria-labelledby=busca-g-tx] [role=option]').count() >= 1, `descrição "${desc}" acha lançamentos`);

  // 5. dúvidas e glossário na busca
  await campo.fill('reserva de emergencia'); await p.waitForTimeout(250);
  ok(await busca.locator('[aria-labelledby=busca-g-duvidas] [role=option]').count() >= 1, 'grupo Dúvidas'); ok(await busca.locator('[aria-labelledby=busca-g-glossario] [role=option]').count() >= 1, 'grupo Glossário');
  await busca.locator('[aria-labelledby=busca-g-duvidas] [role=option]').first().click(); await p.waitForTimeout(500);
  const painel = p.locator('dialog.aj-painel');
  ok(await painel.isVisible() && (await painel.locator('.aj-app').count()) >= 2, 'a dúvida abre a resposta no chat');
  await painel.getByRole('button', { name: 'Fechar o chat de dúvidas' }).click(); await p.waitForTimeout(250);

  // 6. botão "?" abre o chat sem sair da tela e responde
  await vai('importar'); const antes = await p.evaluate(() => location.hash);
  await duvidas.click(); await painel.waitFor(); await p.waitForTimeout(300);
  ok(!(await duvidas.isVisible()), 'botão escondido com o diálogo aberto');
  ok((await painel.innerText()).includes('PDF'), 'perguntas de exemplo ligadas à tela Importar');
  await painel.locator('#aj-pergunta-painel').fill('como importo o extrato'); await painel.getByRole('button', { name: 'Perguntar' }).click(); await p.waitForTimeout(500);
  ok((await painel.locator('.aj-app h3').last().innerText()).includes('extrato'), 'o chat responde no painel');
  ok(await p.evaluate(() => location.hash) === antes, 'continua na mesma tela');
  ok(await painel.getByRole('button', { name: 'Ver trilhas do tutorial' }).count() === 1, 'link para as trilhas');
  await shot('busca-painel');
  await p.keyboard.press('Escape'); await p.waitForTimeout(250); ok(await painel.count() === 0 && await duvidas.isVisible(), 'Esc fecha o painel e o botão volta');
  // mesma conversa na aba do chat
  await p.evaluate(async () => { const { app } = await import('/js/app.js'); app.ir('tutorial', { aba: 'duvidas' }); }); await p.waitForTimeout(400);
  ok((await p.locator('main .aj-log').innerText()).includes('como importo o extrato'), 'a aba do chat mostra a mesma conversa');
  ok(await duvidas.count() === 0, 'sem botão flutuante na própria aba do chat');
  // interruptor
  await p.locator('#aj-botao-duvidas').uncheck(); await vai('visao'); ok(await duvidas.count() === 0, 'interruptor esconde o botão');
  await vai('tutorial'); await p.locator('#aj-botao-duvidas').check(); await vai('visao'); ok(await duvidas.count() === 1, 'interruptor mostra o botão');

  // 7. navegação por áreas: 5 áreas + Conta no menu; cada área abre a sua tela de entrada; dentro da tela, a migalha volta para a área
  const areas = await p.$$eval('#menu a.area', as => as.map(a => a.querySelector('b').textContent));
  ok(JSON.stringify(areas) === JSON.stringify(['Início', 'Dinheiro', 'Planejar', 'Investir', 'Renda e IR', 'Ajuda e conta']), 'cinco áreas e a conta no menu');
  const migalha = () => p.$eval('main .migalha', a => a.getAttribute('href')).catch(() => '');
  await vai('emprestimos'); ok(await migalha() === '#hub-planejar', 'Quem me deve na área Planejar'); await vai('esquecido'); ok(await migalha() === '#hub-renda', 'Dinheiro esquecido em Renda e IR');
  await vai('viagem'); ok(await migalha() === '#hub-planejar', 'Viagens na área Planejar');
  await vai('trava'); ok(await migalha() === '#hub-conta', 'Trava com digital na área Conta');
  ok(await p.locator('main .segmentos').count() === 0, 'sem abas de texto no topo');
  await vai('cotacoes'); await vai('visao');
  if (cel) {
    ok(JSON.stringify(await p.$$eval('nav.base > *', es => es.map(e => e.querySelector(':scope > span:last-child')?.textContent || e.getAttribute('aria-label').split(':')[0]))) === JSON.stringify(['Início', 'Dinheiro', 'Lançar', 'Planejar', 'Investir']), 'barra de baixo com as áreas e o +');
    await p.locator('nav.base a', { hasText: 'Investir' }).click();
  } else await p.locator('#menu a.area', { hasText: 'Investir' }).click();
  await p.waitForTimeout(400); ok(await p.evaluate(() => location.hash) === '#hub-investir', 'a área abre a tela de entrada');
  await shot('busca-menu');
  if (cel) { await p.locator('.bt-perfil').click(); await p.waitForTimeout(300); ok(await p.locator('dialog.perfil-folha a[href="#seguranca"]').isVisible() && await p.locator('dialog.perfil-folha a[href="#tutorial"]').isVisible(), 'perfil com Ajuda e conta'); await p.keyboard.press('Escape'); await p.waitForTimeout(300); }

  // 8. Ferramentas em seções, com busca
  await vai('ferramentas');
  ok(await p.locator('main .ferr-secao > h2').count() >= 6, 'seções com título'); ok(await p.locator('main .etiqueta.novo').count() >= 3, 'selo Novo');
  await shot('busca-ferramentas');
  await p.locator('#ferr-busca').fill('gasolina'); await p.waitForTimeout(200);
  const vis = await p.locator('main article.metodo h3').allInnerTexts(); ok(vis.length >= 1 && vis.includes('Diário do carro'), 'busca de Ferramentas filtra os cartões');
  await p.locator('#ferr-busca').fill('xyzw'); await p.waitForTimeout(150); ok(await p.getByText('Nenhuma ferramenta com essas palavras').count() === 1, 'mensagem quando nada casa');

  // 9. sem botão depois de sair
  await p.evaluate(async () => { const { app } = await import('/js/app.js'); await app.sair(); }); await p.waitForTimeout(400);
  ok(await duvidas.count() === 0, 'sem botão de dúvidas depois de trancar o app');

  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); process.exit(1); });
