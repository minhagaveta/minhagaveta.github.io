// Teste de interações do Kit antigolpe: três botões, perguntas (um "sim" para), "parece seguro" sem nenhum sim,
// pausa antes de Pix grande vinda de Ler boleto ou Pix (e não abaixo do limite), "Foi golpe?" no Colar do banco (só no Pix enviado),
// alerta de isca com link, SOS com datas, passos, protocolo, Avisar alguém (só compartilhar), desfecho e aviso na Visão geral.
// Data fixa em 10/02/2027. Uso: CHROME=/tmp/chromium node tests/fumaca-antigolpe.cjs /tmp/fotos-antigolpe   (CELULAR=1 para celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '/tmp/fotos-antigolpe', PW = 'uma frase bem longa 1', cel = process.env.CELULAR ? '-cel' : '';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
const errs = [], ok = (c, m) => { if (!c) throw new Error('Falhou: ' + m); console.log('ok:', m); };
(async () => {
  fs.mkdirSync(shots, { recursive: true });
  const C = await import('../js/antigolpe-calc.js'), { payloadPix } = await import('../js/dividir-calc.js');
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, br = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' });
  const c = await br.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  await c.clock.setFixedTime(new Date('2027-02-10T12:00:00'));
  p.on('pageerror', e => errs.push('pageerror: ' + e.message)); p.on('console', m => m.type() === 'error' && !/ERR_TUNNEL_CONNECTION_FAILED|ERR_NAME_NOT_RESOLVED/.test(m.text()) && errs.push('console: ' + m.text()));
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br|api\.coingecko\.com)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' }));
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); localStorage.setItem('gaveta-visao-mais', '1'); localStorage.setItem('gaveta-detalhes-abertos', '1'); localStorage.setItem('gaveta-sem-redirecionar', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); } catch {}
    window.__enviados = []; Object.defineProperty(navigator, 'share', { configurable: true, value: async d => { window.__enviados.push(d.text); } }); });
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
  const semRolarDeLado = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  const linksOficiais = async () => { const hs = await main.locator('a[href]').evaluateAll(as => as.map(a => [a.getAttribute('href'), a.target, a.rel])); return hs.every(([h, t, r]) => h.startsWith('#') || C.urlPermitida(h) && (h.startsWith('tel:') || (t === '_blank' && r.includes('noopener')))) ? hs.length : -1; };

  // 1. Entrada: três botões grandes.
  await ir('antigolpe');
  ok(await main.locator('h1').innerText() === 'Kit antigolpe', 'tela abre por location.hash');
  ok(await main.getByRole('button', { name: /Estão falando comigo agora/ }).isVisible() && await main.getByRole('button', { name: /Vou fazer um Pix grande/ }).isVisible() && await main.getByRole('button', { name: /Caí num golpe \(SOS\)/ }).isVisible(), 'três botões');
  ok(await main.getByText(/Em Ler boleto ou Pix, a Gaveta sugere a pausa a partir de R\$\s1\.000,00/).isVisible(), 'limite padrão de R$ 1.000');
  ok(await semRolarDeLado(), 'sem rolagem para o lado');
  await shot('1-inicio');

  // 2. Perguntas: um "sim" já para (3 toques).
  await main.getByRole('button', { name: /Estão falando comigo agora/ }).click(); await espera();
  ok(await main.getByText('Pergunta 1 de 6').isVisible(), 'uma pergunta por vez');
  await main.getByRole('button', { name: 'Não', exact: true }).click(); await espera();
  await main.getByRole('button', { name: 'Sim', exact: true }).click(); await espera();
  ok(await main.getByText(C.PARAR).isVisible() && await main.getByText(/golpe da "conta segura"/i).isVisible(), 'um sim leva a Pare. Desligue., com o nome do golpe');
  await shot('2-pare');
  await main.getByRole('button', { name: 'Voltar ao kit' }).click(); await espera();
  await main.getByRole('button', { name: /Estão falando comigo agora/ }).click(); await espera();
  for (let i = 0; i < 6; i++) { await main.getByRole('button', { name: 'Não', exact: true }).click(); await p.waitForTimeout(120); }
  ok(await main.getByText(C.SEGURO).isVisible() && await main.getByText(/não é golpe/i).count() === 0, 'sem nenhum sim: "parece seguro, mas confira", nunca "não é golpe"');
  ok(await estado(async () => { const { app } = await import('/js/app.js'); return !JSON.stringify(app.state.antigolpe).includes('nao'); }), 'respostas não ficam guardadas');

  // 3. Pix acima do limite em Ler boleto ou Pix: pausa, alerta pessoa x empresa, conferências e volta.
  const pixGrande = payloadPix({ chave: 'ana@exemplo.com', nome: 'Ana Souza', cidade: 'Recife', valor: 150000 });
  await p.evaluate(async x => (await import('/js/boleto.js')).abrirLeitor((await import('/js/app.js')).app, x), pixGrande); await p.waitForTimeout(400);
  ok(await main.locator('#bl-pausa').getByText(/Pix de R\$\s1\.500,00: vale uma pausa/).isVisible(), 'boleto sugere a pausa acima do limite');
  await main.locator('#bl-pausa').getByRole('button', { name: 'Fazer a pausa' }).click(); await espera();
  ok(await main.getByText('Ana Souza').isVisible() && await main.getByText('R$ 1.500,00').first().isVisible(), 'pausa mostra quem recebe e o valor');
  await main.getByLabel('Para quem é este Pix?').selectOption('empresa'); await espera();
  ok(await main.getByText(/parece ser de uma pessoa/).isVisible(), 'alerta: chave de pessoa para "empresa"');
  await main.getByRole('button', { name: 'Conferi' }).click(); await espera();
  ok(await main.getByText(/faltam conferir 4 itens/).isVisible() && await main.getByRole('button', { name: 'Seguir mesmo assim' }).isVisible(), 'avisa o que falta, sem travar');
  for (const x of await main.locator('.ag-check input').all()) await x.check();
  await main.getByRole('button', { name: 'Esperar 1 minuto' }).click(); await p.waitForTimeout(200);
  ok(await main.getByText(/Respire\. Faltam \d+ s\./).isVisible(), 'espera opcional de 60 s');
  await shot('3-pausa');
  await main.getByRole('button', { name: 'Conferi' }).click(); await p.waitForTimeout(500);
  ok(await main.locator('h1').innerText() === 'Ler boleto ou Pix' && await main.locator('#bl-pausa').count() === 0, 'Conferi volta ao boleto, sem pedir a pausa de novo');
  await p.evaluate(async x => (await import('/js/boleto.js')).abrirLeitor((await import('/js/app.js')).app, x), payloadPix({ chave: 'ana@exemplo.com', nome: 'Ana Souza', cidade: 'Recife', valor: 4590 })); await p.waitForTimeout(400);
  ok(await main.locator('#bl-pausa').count() === 0, 'abaixo do limite: sem pausa');

  // 4. Limite configurável.
  await ir('antigolpe'); await main.getByRole('button', { name: 'Mudar o valor' }).click();
  await dlg().getByLabel('A partir de').fill('2.000,00'); await dlg().getByRole('button', { name: 'Salvar' }).click(); await espera();
  ok(await estado(async () => (await import('/js/app.js')).app.state.antigolpe.limitePix) === 200000, 'limite salvo no cofre');
  await p.evaluate(async x => (await import('/js/boleto.js')).abrirLeitor((await import('/js/app.js')).app, x), pixGrande); await p.waitForTimeout(400);
  ok(await main.locator('#bl-pausa').count() === 0, 'R$ 1.500 abaixo do novo limite de R$ 2.000');

  // 5. Colar do banco: "Foi golpe?" só no Pix enviado; isca com link avisa.
  await ir('colar');
  await main.locator('#colar-texto').fill('Pix enviado\nVocê enviou R$ 800,00 para João Fictício em 08/02 às 21:15.\nVocê recebeu R$ 20,00 de Paula Fictícia no PicPay em 09/02.'); await main.locator('#colar-ler').click(); await espera();
  ok(await main.locator('.colar-golpe').count() === 1, '"Foi golpe?" só no Pix enviado (não no recebido)');
  await main.locator('#colar-texto').fill('Você tem valores a receber! Resgate em www.resgate-agora.com R$ 350,00'); await main.locator('#colar-ler').click(); await espera();
  ok(await main.locator('#colar-isca').isVisible(), 'isca de dinheiro esquecido com link: aviso calmo');
  await main.locator('#colar-texto').fill('Pix enviado\nVocê enviou R$ 800,00 para João Fictício em 08/02 às 21:15.'); await main.locator('#colar-ler').click(); await espera();
  await main.locator('.colar-golpe').click(); await espera();

  // 6. SOS: preenche pelo comprovante, cria o roteiro com datas.
  ok(await main.getByLabel('Valor').inputValue() === '800,00' && await main.getByLabel('Dia do Pix').inputValue() === '2027-02-08' && await main.getByLabel('Hora (opcional)').inputValue() === '21:15', 'SOS preenchido pelo texto colado');
  await shot('4-sos');
  await main.getByLabel('O que aconteceu? (opcional)').selectOption('falsa-central');
  await main.getByRole('button', { name: 'Ver meus prazos' }).click(); await espera();
  ok(await main.getByText('Prazo para pedir a devolução (MED): até 29/04/2027.').isVisible() && await main.getByText(/Faltam 78 dias/).isVisible(), 'MED em 80 dias do Pix');
  ok(await main.locator('#ag-p-contestou.ag-agora').count() === 1, 'primeiro passo em destaque');
  const ls0 = await estado(async () => { const { app } = await import('/js/app.js'); const C = await import('/js/antigolpe-calc.js'); return C.lembretes(app.state, '2027-02-10', '2027-05-01').map(l => [l.tipo, l.data, l.tag.split('-').pop()]); });
  ok(ls0.some(([t, d, k]) => t === 'golpe' && d === '2027-04-19' && k === 'd70'), 'lembrete D+70 pronto para o aviso do aparelho (tipo golpe)');
  ok(await main.locator('#ag-p-bo').getByText(/Em MG, pela internet, até 10\/03\/2027/).isVisible(), 'BO de MG em 30 dias');
  const n = await linksOficiais(); ok(n >= 3, `links só oficiais (${n}), em nova aba ou telefone 145/181`);
  await main.locator('#ag-p-contestou').getByLabel('Protocolo do banco').fill('ABC-123'); await main.locator('#ag-p-contestou').getByLabel('Protocolo do banco').press('Tab'); await espera();
  await main.locator('#ag-p-contestou').getByRole('button', { name: /Marcar como feito/ }).click(); await espera();
  ok(await main.locator('#ag-p-banco').getByText(/Até 21\/02\/2027 \(11 dias depois da contestação\)/).isVisible(), 'resposta do banco em 11 dias da contestação');
  const cs = await estado(async () => (await import('/js/app.js')).app.state.antigolpe.casos[0]);
  ok(cs.protos.banco === 'ABC-123' && cs.passos.contestou === '2027-02-10' && cs.valor === 80000 && !JSON.stringify(cs).includes('João'), 'caso guardado com passos e protocolo, sem dados de quem recebeu');
  await main.locator('#ag-p-avisou').getByRole('button', { name: 'Avisar alguém', exact: true }).click();
  ok(await dlg().getByLabel('Mensagem').inputValue() === C.TEXTO_AVISO, 'texto pronto para avisar');
  await dlg().getByRole('button', { name: 'Compartilhar' }).click(); await espera();
  ok((await estado(() => window.__enviados)).join() === C.TEXTO_AVISO && await estado(async () => (await import('/js/app.js')).app.state.antigolpe.casos[0].passos.avisou) === '2027-02-10', 'só compartilha pelo toque da pessoa e marca o passo');
  await shot('5-caso');
  ok(await semRolarDeLado(), 'caso sem rolagem para o lado');

  // 7. Visão geral e lembretes.
  await ir('visao');
  ok(await main.getByText(/Caso aberto no Kit antigolpe/).isVisible(), 'aviso na Visão geral enquanto há caso aberto');
  const ls = await estado(async () => { const { app } = await import('/js/app.js'); const C = await import('/js/antigolpe-calc.js'); return C.lembretes(app.state, '2027-02-10', '2027-05-01'); });
  ok(ls.every(l => l.tipo === 'golpe') && !ls.some(l => /-(d1|d8|d70)$/.test(l.tag)), 'contestou e anotou o protocolo: sem lembrete de contestar');

  // 8. Desfecho: some da Visão geral.
  await p.evaluate(async () => (await import('/js/app.js')).app.ir('antigolpe')); await espera(); await main.locator('.ag-caso-bt').first().click(); await espera();
  await main.getByRole('button', { name: 'Como terminou?' }).click();
  await dlg().getByLabel('Situação').selectOption('devolvido'); await dlg().getByRole('button', { name: 'Salvar' }).click(); await espera();
  ok(await main.getByText('Voltou R$ 800,00 (10/02/2027).').isVisible(), 'devolvido com o valor todo');
  await ir('visao');
  ok(await main.getByText(/Caso aberto no Kit antigolpe/).count() === 0, 'encerrado: o aviso some');
  await p.evaluate(async () => (await import('/js/app.js')).app.ir('antigolpe')); await espera();
  ok(await main.getByText('Casos encerrados (1)').isVisible(), 'caso vai para encerrados');
  await shot('6-final');
  { // Tela enxuta: sem a chave que abre tudo, o resumo aparece no topo e o "Ver detalhes" começa fechado.
    const assert = require('assert'), vai = async t => { await p.evaluate(t => { location.hash = t; }, t); await p.waitForTimeout(500); };
    await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); for (const k of Object.keys(localStorage)) if (k.startsWith('gaveta-det-')) localStorage.removeItem(k); });
    await vai('legal'); await vai('antigolpe');
    await p.locator('main .resumo-tela').first().waitFor();
    assert.ok(/Calma: aqui você confere antes/.test(await p.locator('main .resumo-tela').first().textContent()), 'o que fica no topo');
    assert.ok(await p.locator('main details.ver-detalhes').count() > 0, 'tem Ver detalhes'); assert.equal(await p.locator('main details.ver-detalhes[open]').count(), 0, 'Ver detalhes começa fechado');
    await p.evaluate(() => localStorage.setItem('gaveta-detalhes-abertos', '1')); await vai('legal'); await vai('antigolpe');
  }
  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); if (errs.length) console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); });
