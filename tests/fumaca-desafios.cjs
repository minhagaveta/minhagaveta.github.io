// Teste de interações da tela Desafios e conquistas: modelos com "você gasta cerca de", começar o Mês sem delivery hoje,
// dia 1 de 30 com folgas, deslize vira folga, "Isto foi mercado", encerrar com Desfazer, resultado com o período coberto,
// guardar a economia num cofrinho, 52 semanas abrindo a ferramenta atual, conquistas sem pontos, lista de delivery editável
// e a linha na Visão geral. Data fixa em 10/12/2026 (os dados fictícios vão de setembro a novembro).
// Uso: CHROME=/tmp/chromium node tests/fumaca-desafios.cjs /tmp/fotos-desafios   (CELULAR=1 para tela de celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '/tmp/fotos-desafios', PW = 'uma frase bem longa 1', cel = process.env.CELULAR ? '-cel' : '';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
const errs = [], ok = (c, m) => { if (!c) throw new Error('Falhou: ' + m); console.log('ok:', m); };
(async () => {
  fs.mkdirSync(shots, { recursive: true });
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, br = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' });
  const c = await br.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  await c.clock.setFixedTime(new Date('2026-12-10T12:00:00'));
  p.on('pageerror', e => errs.push('pageerror: ' + e.message)); p.on('console', m => m.type() === 'error' && !/ERR_TUNNEL_CONNECTION_FAILED|ERR_NAME_NOT_RESOLVED/.test(m.text()) && errs.push('console: ' + m.text()));
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br|api\.coingecko\.com)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' }));
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); localStorage.setItem('gaveta-visao-mais', '1'); localStorage.setItem('gaveta-detalhes-abertos', '1'); localStorage.setItem('gaveta-sem-redirecionar', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); } catch {} });
  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const x of await p.locator('form input[type=checkbox]').all()) await x.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor();
  await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
  const dlg = () => p.locator('dialog[open]'), espera = () => p.waitForTimeout(350), main = p.locator('main');
  const ir = async t => { await p.evaluate(t => { location.hash = t; }, t); await p.waitForTimeout(500); };
  const shot = async (n, full = true) => p.screenshot({ path: path.join(shots, `${n}${cel}.png`), fullPage: full });
  const estado = fn => p.evaluate(fn);
  const secao = nome => main.locator('section.folha', { has: p.locator('h2', { hasText: nome }) });

  // 1. Entrada: modelos com o gasto típico, 52 semanas e conquistas.
  await ir('desafios');
  ok(await main.getByRole('heading', { name: 'Desafios e conquistas' }).isVisible(), 'tela abre pelo endereço');
  const esc = secao('Escolha um desafio');
  ok(await esc.locator('.des-cartao').count() >= 4, 'de 3 a 5 modelos');
  ok(await esc.locator('.des-cartao', { hasText: 'Mês sem delivery' }).getByText(/Você gasta cerca de R\$\s55 nisso por mês/).isVisible(), 'delivery mostra o gasto típico');
  ok(await secao('Desafio das 52 semanas').isVisible() && await secao('Conquistas').locator('.medalhas li').count() === 10, '52 semanas e as 10 conquistas');
  ok(!/pontos|ranking|confete/i.test(await secao('Conquistas').innerText()), 'conquistas sem pontos nem ranking');
  await shot('1-entrada');

  // 2. Começar hoje o Mês sem delivery.
  await esc.getByRole('button', { name: 'Começar: Mês sem delivery' }).click();
  ok(await dlg().getByRole('radio', { name: /Hoje/ }).isChecked() && await dlg().getByRole('radio', { name: /próxima segunda/ }).isVisible(), 'opções de início: hoje, segunda, dia 1');
  await shot('2-comecar', false);
  await dlg().getByRole('button', { name: 'Começar' }).click(); await espera();
  const and = secao('Desafio em andamento');
  ok(await and.getByText('Dia 1 de 30 · 2 folgas sobrando').isVisible(), 'dia 1 de 30 com 2 folgas');
  ok(await and.locator('.des-dias li').count() === 30, 'tira com 30 dias');
  // Deslize hoje vira folga; "Isto foi mercado" devolve.
  await estado(async () => { const { app } = await import('/js/app.js'); app.state.tx.push({ id: 'ifm', date: '2026-12-10', desc: 'IFOOD MERCADO', amount: -8790, cat: 'alimentacao', account: 'Cartão', fitid: '', importId: '', review: false, manual: true }); app.salvar(); });
  ok(await and.getByText('Dia 1 de 30 · 1 folga sobrando').isVisible(), 'deslize usa uma folga, sem vermelho');
  ok(await and.locator('.des-dias li.d-folga').count() === 1, 'dia marcado como folga');
  await and.locator('.des-lanc > summary').click();
  await and.locator('.des-lanc li', { hasText: 'IFOOD MERCADO' }).getByRole('button', { name: 'Isto foi mercado' }).click(); await espera();
  ok(await and.getByText('Dia 1 de 30 · 2 folgas sobrando').isVisible(), '"Isto foi mercado" tira o lançamento');
  ok(await estado(async () => { const { app } = await import('/js/app.js'); return app.state.desafios.excluidos.includes('ifm'); }), 'exclusão gravada');
  await shot('3-andamento');

  // 3. Linha na Visão geral enquanto há desafio.
  await ir('visao');
  ok(await main.getByText(/Hoje começa o seu desafio: Mês sem delivery\./).isVisible(), 'uma linha na Visão geral');
  await ir('desafios');

  // 4. Lista de delivery editável.
  await and.getByRole('button', { name: 'O que conta como delivery' }).click();
  await dlg().getByRole('textbox', { name: 'Nomes que contam' }).fill('ifood\nrappi\nmeu restaurante'); await dlg().getByRole('button', { name: 'Salvar' }).click(); await espera();
  ok(await estado(async () => { const { app } = await import('/js/app.js'); return app.state.desafios.delivery.join('|') === 'ifood|rappi|meu restaurante'; }), 'lista de delivery salva');

  // 5. Encerrar sem culpa, com Desfazer.
  await and.getByRole('button', { name: 'Encerrar o desafio' }).click();
  ok(!/falh|fracass/i.test(await dlg().innerText()), 'texto neutro ao encerrar');
  await dlg().getByRole('button', { name: 'Encerrar' }).click(); await espera();
  ok(await secao('Escolha um desafio').isVisible(), 'encerrado: volta a escolha');
  await p.locator('#toast button', { hasText: 'Desfazer' }).click(); await espera();
  ok(await secao('Desafio em andamento').isVisible(), 'Desfazer volta o desafio');

  // 6. Desafio que já acabou, com o período coberto: resultado e a economia num cofrinho.
  await estado(async () => { const { app } = await import('/js/app.js'); const d = app.state.desafios; d.delivery = ['ifood', 'rappi']; d.ativo = { modelo: 'delivery', ini: '2026-11-09', fim: '2026-12-08', folgas: 2, centros: [], valor: 0 }; d.excluidos = []; app.salvar(); });
  const res = secao('Resultado do desafio');
  ok(await res.isVisible(), 'desafio que acabou vira resultado');
  ok(await res.getByText(/R\$\s54,90 com delivery; no seu normal seriam R\$\s54,90\. 30 de 30 dias no plano\./).isVisible(), 'frase do resultado (deslize do dia 12 coberto pela folga)');
  ok(await res.getByRole('button', { name: /num cofrinho/ }).count() === 0, 'sem economia, sem oferta de cofrinho');
  ok(await estado(async () => { const { app } = await import('/js/app.js'); const h = app.state.desafios.hist.at(-1); return !app.state.desafios.ativo && h.ok && h.cumpridos === 30; }), 'resultado gravado no histórico');
  ok(await secao('Conquistas').getByText('Alcançada com os dados fictícios.').first().isVisible(), 'conquista no exemplo não é gravada');
  await res.getByRole('button', { name: 'Entendi' }).click(); await espera();
  ok(await res.count() === 0, 'Entendi tira o resultado da tela');
  await estado(async () => { const { app } = await import('/js/app.js'); const d = app.state.desafios; d.ativo = { modelo: 'delivery', ini: '2026-11-10', fim: '2026-12-09', folgas: 2, centros: [], valor: 0 }; d.excluidos = app.state.tx.filter(t => /IFOOD/.test(t.desc) && t.date === '2026-11-12').map(t => t.id); app.salvar(); });
  ok(await res.getByText(/R\$ 0 com delivery; no seu normal seriam R\$\s54,90/).isVisible(), 'R$ 0 com delivery depois de "isto foi mercado"');
  await ir('visao');
  ok(await main.getByText(/Seu desafio terminou: R\$\s55 deixaram de sair/).isVisible(), 'Visão geral chama para o resultado');
  await ir('desafios');
  await shot('4-resultado');
  await res.getByRole('button', { name: 'Guardar os R$ 55 num cofrinho' }).click();
  await dlg().getByLabel('Onde guardar').selectOption({ label: 'Reserva de emergência' }); await dlg().getByRole('button', { name: 'Guardar' }).click(); await espera();
  ok(await estado(async () => { const { app } = await import('/js/app.js'); return app.state.goals.reserve.deposits.some(d => d.value === 5490 && d.date === '2026-12-10') && app.state.desafios.hist.at(-1).cofre === 'sim'; }), 'depósito na reserva criado');
  ok(await res.count() === 0, 'oferta some depois de guardar');
  await main.locator('.des-hist > summary').click();
  ok(await main.locator('.des-hist').getByText('guardado').isVisible(), 'histórico mostra que foi guardado');

  // 7. 52 semanas abre a ferramenta atual.
  await secao('Desafio das 52 semanas').getByRole('button', { name: /52 semanas|Conhecer o desafio/ }).click(); await espera();
  ok(await main.getByRole('heading', { name: /Desafio das 52 semanas/ }).isVisible(), 'abre a ferramenta das 52 semanas');
  await ir('desafios');
  await shot('5-final');
  // Tela resumida (desafios): sem a chave que abre tudo, o resumo aparece e o "Ver detalhes" começa fechado.
  await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); for (const k of Object.keys(localStorage)) if (k.startsWith('gaveta-det-')) localStorage.removeItem(k); });
  await p.evaluate(() => { location.hash = 'visao'; }); await p.waitForTimeout(400); await p.evaluate(() => { location.hash = 'desafios'; }); await p.waitForTimeout(600);
  if (await p.locator('.resumo-tela').count() !== 1 || await p.locator('details.ver-detalhes[data-det="desafios"]').count() !== 1 || await p.locator('details.ver-detalhes[data-det="desafios"]').evaluate(d => d.open)) throw new Error('Falhou: tela desafios resumida');
  console.log('ok: tela desafios abre com o resumo e o Ver detalhes fechado');
  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); if (errs.length) console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); });
