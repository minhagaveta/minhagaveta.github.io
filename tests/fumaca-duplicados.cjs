// Teste de interações da barreira de repetidos e do horário: lançar à mão um gasto que está no extrato fictício e reimportar o OFX,
// lançar falando com hora, colar o mesmo gasto, a tela Revisar duplicados (desfazer, são diferentes, ficar com um) e os avisos.
// Uso: CHROME=/tmp/chromium node tests/fumaca-duplicados.cjs /tmp/fotos-dup   (CELULAR=1 para tela de celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = process.argv[2] || '/tmp/fotos-dup', PW = 'uma frase bem longa 1', cel = process.env.CELULAR ? '-cel' : '';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2', ofx: 'text/plain', csv: 'text/csv', xlsx: 'application/octet-stream' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
const ok = (c, m) => { if (!c) throw new Error('Falhou: ' + m); console.log('ok:', m); };
(async () => {
  fs.mkdirSync(shots, { recursive: true });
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
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
  const st = () => p.evaluate(async () => { const s = (await import('/js/app.js')).app.state; return JSON.parse(JSON.stringify({ tx: s.tx, dup: s.dup })); });
  const ir = async h => { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(350); };
  const dlg = p.locator('dialog[open]').last();

  // 1. Lança à mão um gasto que está no extrato fictício (Supermercado, 07/09/2026), com hora.
  await ir('lancamentos'); await p.getByRole('button', { name: 'Incluir lançamento' }).first().click();
  ok(await dlg.getByLabel('Hora').inputValue() !== '', 'data de hoje: hora já vem com a hora atual');
  await dlg.getByLabel('Data').fill('2026-09-07'); await dlg.getByLabel('Data').dispatchEvent('change');
  ok(await dlg.getByLabel('Hora').inputValue() === '', 'outra data: hora fica vazia');
  await dlg.getByLabel('Hora').fill('18:40'); await dlg.getByLabel('Descrição').fill('Mercado do mês'); await dlg.getByLabel('Valor').fill('579,30'); await dlg.getByLabel('Centro de custo').selectOption('alimentacao');
  await p.screenshot({ path: path.join(shots, `1-manual${cel}.png`) });
  await dlg.getByRole('button', { name: 'Incluir' }).click(); await p.waitForTimeout(400);
  let s = await st(); ok(s.tx.length === 1 && s.tx[0].time === '18:40' && s.tx[0].src === 'manual', 'gravado com hora e origem manual');
  ok(await p.locator('td small.hora', { hasText: '18:40' }).count() === 1, 'hora aparece na lista de lançamentos');

  // 2. Importa o OFX de exemplo: a linha do supermercado vem com a pergunta.
  await ir('importar'); await p.locator('#arquivo').setInputFiles(path.join(root, 'exemplos/extrato-exemplo.ofx')); await p.waitForTimeout(500);
  const q = p.locator('.dup-q'); ok(await q.count() === 1, 'uma pergunta de repetido na prévia');
  ok((await q.innerText()).includes('Mercado do mês') && (await q.innerText()).includes('lançado à mão'), 'mostra o lançamento manual e de onde veio');
  ok(await p.locator('#confirma').isDisabled() && (await p.locator('#confirma').innerText()).includes('Responda 1 pergunta'), 'importar espera a resposta');
  await q.scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(shots, `2-importar-pergunta${cel}.png`) });
  await q.locator('select').selectOption('novo'); await p.waitForTimeout(150);
  ok((await p.locator('#confirma').innerText()).includes('Importar 60'), 'respondido: importa as 60 linhas');
  await p.locator('#confirma').click(); await p.waitForTimeout(500);
  s = await st(); const sup = s.tx.filter(t => t.amount === -57930);
  ok(s.tx.length === 60 && sup.length === 1, 'ficou um só: 60 lançamentos');
  ok(sup[0].importId && sup[0].time === '18:40' && sup[0].cat === 'alimentacao' && sup[0].desc === 'SUPERMERCADO MODELO', 'fica o do extrato com a hora e o centro de custo do manual: ' + JSON.stringify(sup[0]));
  ok(s.dup.lixeira.length === 1 && s.dup.lixeira[0].tx.desc === 'Mercado do mês', 'o manual foi para a lixeira');

  // 3. Reimportar o mesmo OFX não duplica nada nem pergunta de novo.
  await ir('importar'); await p.locator('#arquivo').setInputFiles(path.join(root, 'exemplos/extrato-exemplo.ofx')); await p.waitForTimeout(500);
  ok(await p.locator('.dup-q').count() === 0 && (await p.locator('#confirma').innerText()) === 'Nada para importar', 'reimportação: tudo já importado, sem perguntas');
  await p.getByRole('button', { name: 'Descartar arquivo' }).click(); await p.waitForTimeout(300);

  // 4. Revisar duplicados: desfazer, o par aparece, "são diferentes", voltar a perguntar, ficar com um.
  await ir('duplicados'); ok(await p.getByText('Nenhum lançamento repetido à vista.').isVisible(), 'sem pares');
  ok(await p.getByRole('heading', { name: 'Apagados recentemente' }).isVisible(), 'lista de apagados recentemente');
  await p.getByRole('button', { name: 'Desfazer o último' }).click(); await p.waitForTimeout(400);
  s = await st(); ok(s.tx.length === 61 && s.tx.find(t => t.amount === -57930 && t.importId).time === undefined, 'desfeito: os dois de volta e a hora tirada do extrato');
  ok(await p.locator('.dup-par').count() === 1, 'o par aparece para revisar');
  await p.locator('.dup-como summary').click(); await p.screenshot({ path: path.join(shots, `3-revisar${cel}.png`), fullPage: true });
  await ir('lancamentos'); ok(await p.locator('main nav.modos .grupo-aba', { hasText: 'Parecem repetidos (1)' }).isVisible(), 'modo Parecem repetidos (1) no topo de Lançamentos');
  await ir('visao'); ok(await p.getByText('par de lançamentos parece repetido').isVisible(), 'aviso na Visão geral');
  await p.locator('li', { hasText: 'parece repetido' }).getByRole('button', { name: 'Revisar' }).click(); await p.waitForTimeout(300);
  await p.getByRole('button', { name: 'São diferentes: manter os dois' }).click(); await p.waitForTimeout(300);
  s = await st(); ok(s.dup.naoDup.length === 1 && await p.locator('.dup-par').count() === 0, 'são diferentes: par guardado e some da lista');
  await p.getByRole('button', { name: 'Voltar a perguntar sobre eles' }).click(); await p.waitForTimeout(300);
  ok(await p.locator('.dup-par').count() === 1, 'voltou a perguntar');
  // Tela enxuta: sem a chave que abre tudo, quantos para revisar fica no topo, o par à vista e o resto fechado.
  await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); Object.keys(localStorage).filter(k => k.startsWith('gaveta-det-')).forEach(k => localStorage.removeItem(k)); });
  await ir('visao'); await ir('duplicados');
  ok(await p.locator('main .resumo-tela .resumo-valor').innerText() === '1 par' && await p.locator('.dup-par').isVisible(), 'resumo: 1 par para revisar, com o par à vista');
  ok(await p.locator('main details.ver-detalhes').evaluateAll(ds => ds.length === 1 && !ds[0].open) && await p.locator('.dup-como').isHidden(), '"Ver detalhes" começa fechado');
  await p.screenshot({ path: path.join(shots, `3b-enxuta${cel}.png`), fullPage: false });
  await p.evaluate(() => localStorage.setItem('gaveta-detalhes-abertos', '1'));
  await ir('visao'); await ir('duplicados');
  await p.locator('.dup-ficha.recomendado').getByRole('button').click(); await p.waitForTimeout(300);
  s = await st(); ok(s.tx.length === 60 && s.tx.find(t => t.amount === -57930).time === '18:40', 'ficou o recomendado (extrato) com a hora do manual');

  // 5. Lançar falando com hora; depois o mesmo gasto sem hora pergunta a hora e, perto do primeiro, pergunta se é o mesmo.
  const falar = () => p.evaluate(async () => { const { app } = await import('/js/app.js'); (await import('/js/dia.js')).lancarFalando(app); });
  await falar(); await dlg.locator('#fala').fill('gastei 45,90 na padaria às 14h'); await dlg.getByRole('button', { name: 'Ler frase' }).click();
  ok(await dlg.locator('.fala-hora input').inputValue() === '14:00', 'hora dita na frase: 14:00');
  await dlg.getByRole('button', { name: 'Incluir lançamentos' }).click(); await p.waitForTimeout(400);
  s = await st(); const voz = s.tx.find(t => t.src === 'voz'); ok(voz && voz.time === '14:00' && voz.amount === -4590, 'lançado falando com hora');
  await falar(); await dlg.locator('#fala').fill('gastei 45,90 na padaria'); await dlg.getByRole('button', { name: 'Ler frase' }).click();
  ok(await dlg.getByText('Que horas foi? Confira:').isVisible() && await dlg.locator('.fala-hora input').inputValue() !== '', 'sem hora: pergunta com a hora atual preenchida');
  await dlg.locator('.fala-hora input').fill('14:20');
  await p.screenshot({ path: path.join(shots, `4-falar-hora${cel}.png`) });
  await dlg.getByRole('button', { name: 'Incluir lançamentos' }).click(); await p.waitForTimeout(300);
  const pergunta = p.locator('dialog[open]', { hasText: 'Este lançamento parece repetido' });
  ok(await pergunta.isVisible(), 'mesmo gasto 20 min depois: pergunta antes de gravar');
  ok((await pergunta.innerText()).includes('horários próximos (20 min de diferença)'), 'explica o porquê');
  await p.screenshot({ path: path.join(shots, `5-pergunta${cel}.png`), fullPage: true });
  await pergunta.getByText('São gastos diferentes: manter os dois').click(); await pergunta.getByRole('button', { name: 'Confirmar' }).click(); await p.waitForTimeout(400);
  s = await st(); ok(s.tx.filter(t => t.src === 'voz').length === 2 && s.dup.naoDup.length === 1, 'dois cafés de verdade: os dois ficam e o par é lembrado');

  // 6. Colar o SMS do mesmo gasto: aviso na prévia e pergunta ao incluir; fica o que já estava.
  await ir('colar'); await p.locator('#colar-texto').fill('Nubank: Compra de R$ 45,90 APROVADA em PADARIA PAO QUENTE às 14h10'); await p.locator('#colar-ler').click(); await p.waitForTimeout(300);
  ok(await p.locator('#colar-hora-0').inputValue() === '14:10', 'hora lida da notificação');
  ok(await p.getByText('Ao incluir, a Gaveta pergunta se é o mesmo gasto').isVisible(), 'aviso de provável repetido na prévia');
  await p.locator('#colar-confirma').click(); await p.waitForTimeout(300);
  ok(await pergunta.isVisible(), 'pergunta antes de gravar o colado');
  await pergunta.getByText('É o mesmo gasto: ficar só com o que já está na Gaveta').click(); await pergunta.getByRole('button', { name: 'Confirmar' }).click(); await p.waitForTimeout(400);
  s = await st(); ok(s.tx.filter(t => t.amount === -4590).length === 2 && !s.tx.some(t => t.src === 'colar') && s.dup.lixeira.at(-1).tx.src === 'colar', 'não gravou o colado; ficou na lixeira');
  await p.locator('#colar-texto').fill('Nubank: Compra de R$ 45,90 APROVADA em PADARIA PAO QUENTE às 14h10'); await p.locator('#colar-ler').click(); await p.waitForTimeout(200);
  await p.locator('#colar-confirma').click(); await p.waitForTimeout(300);
  await pergunta.getByRole('button', { name: 'Voltar' }).click(); await p.waitForTimeout(200);
  ok(await p.getByText('Nada foi gravado').isVisible(), 'voltar na pergunta não grava nada');
  await p.getByRole('button', { name: 'Descartar' }).click();

  // 7. Lançamento automático do mesmo valor no mesmo dia de um lançado à mão: não lança de novo.
  const r = await p.evaluate(async () => {
    const { app } = await import('/js/app.js'), C = await import('/js/recorrentes-calc.js'), { merchantKey } = await import('/js/finance.js'), s = app.state, hoje = (await import('/js/plano.js')).hojeLocal();
    s.tx.push({ id: crypto.randomUUID(), date: hoje, desc: 'Academia', amount: -9990, cat: 'saude', account: 'Manual', fitid: '', importId: '', review: false, manual: true, src: 'manual' });
    s.recur.rules.push(C.novaRegra({ desc: 'Academia Smart', amount: -9990, cat: 'saude', account: '', freq: 'mensal', day: +hoje.slice(8), start: hoje, auto: true }));
    const x = C.lancar(s, C.prontos(s, hoje), { chave: merchantKey, tipo: 'auto', hoje }); app.salvar(); return { l: x.lancados.length, e: x.extrato.length, n: s.tx.filter(t => t.amount === -9990).length };
  });
  ok(r.l === 0 && r.e === 1 && r.n === 1, 'automático reconhece o lançado à mão: ' + JSON.stringify(r));

  // 8. Telas sem erro e com a lista de apagados.
  await ir('duplicados'); await p.screenshot({ path: path.join(shots, `6-duplicados-fim${cel}.png`), fullPage: true });
  await ir('lancamentos'); await p.screenshot({ path: path.join(shots, `7-lancamentos${cel}.png`) });

  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); process.exit(1); });
