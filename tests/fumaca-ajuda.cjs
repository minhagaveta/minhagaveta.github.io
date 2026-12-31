// Teste de interação da Ajuda e tutorial (trilhas com destaque e chat de dúvidas).
// Uso: CHROME=/tmp/chromium node tests/fumaca-ajuda.cjs [pasta-de-imagens]   (CELULAR=1 para tela de celular)
// Abre o app no modo local com dados fictícios e falha se houver erro no console.
// Opção: CELULAR=1 usa tela de celular.
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '', telas = process.argv.slice(3), PW = 'uma frase bem longa 1';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2', ofx: 'text/plain', csv: 'text/csv', xlsx: 'application/octet-stream' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
(async () => {
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, br = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), errs = [];
  const c = await br.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  // Cotações e taxas tentam a rede; no ambiente de teste ela pode estar bloqueada, então só esse erro de rede é ignorado.
  p.on('pageerror', e => errs.push('pageerror: ' + e.message)); p.on('console', m => m.type() === 'error' && !/^Failed to load resource: net::ERR_/.test(m.text()) && errs.push('console: ' + m.text()));
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' })); // moedas (Visão geral e Cotações) sem rede
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); localStorage.setItem('gaveta-visao-mais', '1'); localStorage.setItem('gaveta-detalhes-abertos', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); } catch {} });
  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const c of await p.locator('form input[type=checkbox]').all()) await c.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor();
  await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
  const shot = async n => shots && p.screenshot({ path: path.join(shots, n + '.png') });
  const ok = (c, m) => { if (!c) throw new Error('Falhou: ' + m); console.log('ok:', m); };
  const coach = p.locator('dialog.aj-coach'), prox = coach.locator('.aj-coach-bts .bt.pri');
  const anelVisivel = () => p.evaluate(() => { const a = document.querySelector('.aj-coach-anel'); return !!a && !a.hidden && a.getBoundingClientRect().width > 0; });
  const vai = async (h, aba) => { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(350); if (aba) { await p.getByRole('tab', { name: aba }).click(); await p.waitForTimeout(250); } };
  const lista = async () => { await vai('visao'); await vai('tutorial'); const t = p.getByRole('button', { name: 'Todas as trilhas' }); if (await t.count()) { await t.click(); await p.waitForTimeout(250); } };
  // 1. lista de trilhas
  await vai('visao'); await vai('tutorial');
  ok((await p.locator('main h1').innerText()).includes('Ajuda e tutorial'), 'tela abre pelo endereço #tutorial');
  ok(await p.locator('.aj-trilha').count() === 8, 'oito trilhas'); await shot('ajuda-trilhas');
  // 2. trilha Começar do zero: destaque, teclado e conclusão
  await p.getByRole('button', { name: 'Começar a trilha Começar do zero' }).click(); await coach.waitFor(); await p.waitForTimeout(600);
  ok(await p.evaluate(() => location.hash) === '#importar', 'o passo 1 abre Importar arquivos');
  ok(await anelVisivel(), 'contorno desenhado no elemento'); ok((await coach.innerText()).includes('Escolha o arquivo'), 'balão com o texto do passo');
  ok(await p.evaluate(() => document.activeElement?.textContent === 'Próximo'), 'foco no botão Próximo'); await shot('ajuda-destaque');
  await p.keyboard.press('ArrowRight'); await p.waitForTimeout(700); ok((await coach.innerText()).includes('passo 2 de 7'), 'seta para a direita avança');
  await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(700); ok((await coach.innerText()).includes('passo 1 de 7'), 'seta para a esquerda volta');
  const cobertura = [];
  const percorre = async nome => { for (let k = 0; k < 12; k++) { if (!(await coach.count())) break; const txt = await coach.locator('.aj-coach-rot').innerText(); cobertura.push(`${txt}: ${await anelVisivel() ? 'destaque' : 'só texto'} (${await p.evaluate(() => location.hash)})`); await prox.click(); await p.waitForTimeout(650); } };
  await percorre(); await p.waitForTimeout(300);
  ok(await coach.count() === 0, 'Concluir fecha o destaque'); ok(await p.evaluate(() => location.hash) === '#tutorial', 'volta para a tela da ajuda');
  ok((await p.evaluate(() => localStorage.getItem('gaveta-tutorial'))).includes('"feita":true'), 'progresso guardado no aparelho');
  await shot('ajuda-trilha-feita');
  // 3. todas as outras trilhas, para conferir os seletores
  for (const id of ['plano', 'reserva', 'cartao', 'investir', 'ir', 'dividir', 'sem-digitar']) {
    await lista(); const nome = await p.evaluate(id => document.querySelectorAll('.aj-trilha h2')[['comecar', 'plano', 'reserva', 'cartao', 'investir', 'ir', 'dividir', 'sem-digitar'].indexOf(id)].textContent, id);
    await p.locator('.aj-trilha', { hasText: nome }).locator('.bt.pri').click(); await coach.waitFor(); await p.waitForTimeout(600);
    if (id === 'sem-digitar') await shot('ajuda-destaque-lancar');
    if (id === 'reserva') { await p.waitForTimeout(200); await shot('ajuda-destaque-glossario'); }
    await percorre();
  }
  console.log('Cobertura dos destaques:\n  ' + cobertura.join('\n  '));
  // 4. Esc sai no meio e guarda onde parou; Ir para a tela começa no passo escolhido
  await lista(); await p.getByRole('button', { name: 'Ver os passos da trilha IR das ações' }).click(); await p.waitForTimeout(300); await shot('ajuda-passos');
  await p.getByRole('button', { name: /Ir para a tela do passo 2/ }).click(); await coach.waitFor(); await p.waitForTimeout(600);
  ok((await coach.innerText()).includes('passo 2 de 5'), 'Ir para a tela abre o passo escolhido');
  await p.keyboard.press('Escape'); await p.waitForTimeout(300); ok(await coach.count() === 0, 'Esc sai da trilha');
  // 5. chat
  await vai('tutorial', 'Tire suas dúvidas'); await shot('ajuda-chat-inicio');
  const pergunta = async q => { await p.locator('#aj-pergunta').fill(q); await p.keyboard.press('Enter'); await p.waitForTimeout(250); return p.locator('.aj-log .aj-app').last(); };
  let b = await pergunta('como eu importo a fatura do nubank?'); ok((await b.innerText()).includes('fatura'), 'chat responde sobre a fatura');
  ok(await p.evaluate(() => document.activeElement?.id === 'aj-pergunta'), 'foco continua na caixa de pergunta');
  ok(await p.locator('.aj-log').getAttribute('aria-live') === 'polite', 'respostas anunciadas ao leitor de tela');
  b = await pergunta('o que e cdi'); ok((await b.locator('h3').innerText()).includes('CDI'), 'chat acha o verbete sem acento');
  await b.getByRole('button', { name: 'Sim' }).click(); ok(await b.getByRole('button', { name: 'Sim' }).getAttribute('aria-pressed') === 'true', 'Isso ajudou? marca o voto');
  b = await pergunta('Em que eu devo investir?'); ok((await b.innerText()).includes('não recomenda'), 'não recomenda investimento');
  b = await pergunta('xyzabc qwerty'); ok((await b.innerText()).includes('Não achei'), 'sem resultado explica'); await shot('ajuda-chat');
  await p.locator('.aj-log .aj-chip', { hasText: 'Por que meu saldo está negativo?' }).first().click(); await p.waitForTimeout(250);
  ok((await p.locator('.aj-log .aj-app').last().innerText()).includes('saiu mais do que entrou'), 'pergunta de exemplo clicável');
  ok(!(await p.evaluate(() => JSON.stringify(localStorage))).includes('nubank'), 'a pergunta não fica guardada');
  await p.locator('.aj-log .aj-app').nth(1).getByRole('button', { name: /^Abrir / }).click(); await p.waitForTimeout(400);
  ok(await p.evaluate(() => location.hash) === '#importar', 'Abrir a tela leva à tela certa');
  await vai('tutorial', 'Tire suas dúvidas'); ok(await p.locator('.aj-log .aj-voce').count() === 5, 'a conversa continua ao voltar');
  // 6. ferramentas e guias levam à ajuda
  await vai('ferramentas'); ok(await p.locator('.metodo :is(h2,h3)', { hasText: 'Ajuda e tutorial' }).count() === 1, 'cartão em Ferramentas');
  { // Tela enxuta: sem a chave que abre tudo, o resumo aparece no topo e o "Ver detalhes" começa fechado.
    const assert = require('assert'), vai = async t => { await p.evaluate(t => { location.hash = t; }, t); await p.waitForTimeout(500); };
    await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); for (const k of Object.keys(localStorage)) if (k.startsWith('gaveta-det-')) localStorage.removeItem(k); });
    await vai('legal'); await vai('tutorial');
    await p.locator('main details.ver-detalhes').first().waitFor({ state: 'attached' });
    
    assert.ok(await p.locator('main details.ver-detalhes').count() > 0, 'tem Ver detalhes'); assert.equal(await p.locator('main details.ver-detalhes[open]').count(), 0, 'Ver detalhes começa fechado');
    await p.evaluate(() => localStorage.setItem('gaveta-detalhes-abertos', '1')); await vai('legal'); await vai('tutorial');
  }
  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); process.exit(1); });
