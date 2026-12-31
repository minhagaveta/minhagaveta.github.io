// Fumaça da tela "Mesada dos filhos": incluir pelo apelido com sugestão por idade, pagar sem duplicar, gasto maior que o pote com adiantamento,
// extra, meta, lançar no extrato, juros dos pais, tela da criança (voltar não sai; sair pede a pergunta para adultos ou o PIN), editar e excluir.
// Uso: CHROME=/tmp/chromium node tests/fumaca-mesada.cjs [pasta-de-imagens|-]   (CELULAR=1 para tela de celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '', PW = 'uma frase bem longa 1';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });

(async () => {
  if (shots) fs.mkdirSync(shots, { recursive: true });
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, b = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), errs = [];
  const c = await b.newContext(process.env.CELULAR ? { ...devices['Pixel 7'], viewport: { width: 360, height: 780 } } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !(/Failed to load resource/.test(m.text()) && /api\.bcb\.gov\.br/.test(m.location()?.url || ''))) errs.push('console: ' + m.text()); });
  await p.route('https://api.bcb.gov.br/**', r => r.abort('internetdisconnected'));
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' })); // moedas sem rede
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); localStorage.setItem('gaveta-visao-mais', '1'); localStorage.setItem('gaveta-detalhes-abertos', '1'); localStorage.setItem('gaveta-sem-redirecionar', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); } catch {} });
  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const c of await p.locator('form input[type=checkbox]').all()) await c.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor(); await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
  const foto = async n => shots && p.screenshot({ path: path.join(shots, `mesada-${n}${process.env.CELULAR ? '-cel' : ''}.png`), fullPage: true });
  const main = p.locator('main'), dlg = p.locator('dialog[open]');
  const semLixo = async () => assert.ok(!/undefined|NaN|null|\[object|\bfalse\b|\btrue\b/.test(await main.innerText()), 'sem lixo na tela');
  const largura = async () => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'sem rolagem para o lado');
  const st = () => p.evaluate(() => import('./js/app.js').then(m => JSON.parse(JSON.stringify(m.app.state.mesada))));
  const saldo = async k => (await p.locator('#ms-pote-' + k + ' .ms-pote-v').innerText()).replace(/\s/g, ' ');

  await p.evaluate(() => { location.hash = 'mesada'; }); await p.waitForTimeout(600);
  assert.equal(await main.locator('h1').first().innerText(), 'Mesada dos filhos');
  await main.getByText('Um banco de mentira para a criança aprender com dinheiro de verdade.').waitFor(); await semLixo(); await largura(); await foto('vazio');
  // Incluir: o app sugere R$ 1 por ano de idade por semana; nome completo é recusado.
  await p.locator('#ms-incluir').click();
  await dlg.locator('#ms-apelido').fill('Maria Clara Souza'); await dlg.locator('#ms-idade').fill('7');
  assert.equal(await dlg.locator('#ms-valor').inputValue(), '7,00'); assert.equal(await dlg.locator('#ms-freq').inputValue(), 'semanal');
  await dlg.getByText(/R\$\s?7,00 por semana/).waitFor(); await dlg.getByText(/Não existe valor certo/).waitFor();
  await dlg.getByRole('button', { name: 'Incluir' }).click(); await dlg.getByText('Use um apelido curto, de até 20 letras.').or(dlg.getByText('Use só o apelido, sem nome completo.')).waitFor();
  await dlg.locator('#ms-apelido').fill('Lulu'); await dlg.locator('.ms-emoji-op').nth(2).click();
  await largura(); await foto('incluir');
  await dlg.getByRole('button', { name: 'Incluir' }).click(); await p.waitForTimeout(400);
  let m = await st(); assert.equal(m.filhos.length, 1); const f0 = m.filhos[0];
  assert.deepEqual([f0.apelido, f0.idade, f0.freq, f0.valor, f0.dia, f0.emoji], ['Lulu', 7, 'semanal', 700, 6, '🦁']);
  for (const k of ['nome', 'nascimento', 'escola', 'foto']) assert.ok(!(k in f0), k);
  // Duas mesadas pendentes desde o começo de dezembro: pagar não duplica.
  await p.evaluate(() => import('./js/app.js').then(x => { const f = x.app.state.mesada.filhos[0]; f.inicio = '2026-12-01'; x.app.tela(); }));
  const pend = await main.locator('[id^="ms-pagar-"]').count(); assert.ok(pend >= 2, 'há mesadas para lançar: ' + pend);
  await p.locator('#ms-pagar-0').click(); await p.waitForTimeout(300);
  assert.equal(await main.locator('[id^="ms-pagar-"]').count(), pend - 1);
  assert.match(await saldo('gastar'), /R\$ 3,50/); assert.match(await saldo('guardar'), /R\$ 3,50/);
  m = await st(); assert.equal(m.filhos[0].mov.filter(x => x.tipo === 'mesada').length, 2, 'um movimento por pote');
  // Gasto maior que o pote: pergunta se quer adiantar (no máximo uma mesada).
  await p.locator('#ms-bt-gastou').click(); await dlg.locator('#ms-mov-valor').fill('5,00'); await dlg.locator('#ms-mov-desc').fill('Figurinhas'); await dlg.getByRole('button', { name: 'Lançar gasto' }).click();
  await dlg.getByText(/Quer adiantar R\$\s?1,50\?/).waitFor(); await dlg.getByRole('button', { name: /Adiantar R\$/ }).click(); await p.waitForTimeout(300);
  await main.locator('#ms-adiant', { hasText: /Adiantamento de R\$\s?1,50/ }).waitFor(); assert.match(await saldo('gastar'), /R\$ 0,00/);
  // Extra dividido como a mesada, lançado no extrato do adulto.
  await p.locator('#ms-lancar').check(); await p.waitForTimeout(300);
  await p.locator('#ms-bt-extra').click(); await dlg.locator('#ms-mov-valor').fill('10,00'); await dlg.locator('#ms-mov-desc').fill('Lavou o carro'); await dlg.getByRole('button', { name: 'Lançar extra' }).click(); await p.waitForTimeout(300);
  assert.match(await saldo('guardar'), /R\$ 8,50/);
  let tx = await p.evaluate(() => import('./js/app.js').then(x => x.app.state.tx.filter(t => t.src === 'mesada').map(t => [t.amount, t.desc, t.cat])));
  assert.deepEqual(tx, [[-1000, 'Ganhou extra (Lulu)', 'educacao']]);
  // Próxima mesada: desconta o adiantamento e vira um lançamento só.
  await p.locator('#ms-pagar-0').click(); await p.waitForTimeout(300);
  tx = await p.evaluate(() => import('./js/app.js').then(x => x.app.state.tx.filter(t => t.src === 'mesada').map(t => t.amount)));
  assert.deepEqual(tx, [-1000, -550]); assert.equal(await main.locator('#ms-adiant').count(), 0);
  // Meta e juros dos pais.
  await p.locator('#ms-bt-meta').click(); await dlg.locator('#ms-meta-nome').fill('Bicicleta'); await dlg.locator('#ms-meta-alvo').fill('100,00'); await dlg.getByRole('button', { name: 'Criar meta' }).click(); await p.waitForTimeout(300);
  await main.getByText(/Faltam R\$\s?88,75: umas \d+ semanas guardando como agora/).waitFor();
  await main.getByText('Juros dos pais (opcional)').click(); await p.locator('#ms-juros-lig').check(); await p.locator('#ms-juros-pct').fill('2'); await p.locator('#ms-juros-salvar').click(); await p.waitForTimeout(300);
  m = await st(); assert.equal(m.filhos[0].juros.ligado, true); assert.equal(m.filhos[0].juros.pct, 200); assert.match(m.filhos[0].juros.desde, /^\d{4}-\d{2}-\d{2}$/);
  await semLixo(); await largura(); await foto('filho');

  // Tela da criança: cobre tudo, voltar e trocar de tela não saem, e sair pede a pergunta para adultos.
  await p.locator('#ms-mostrar').click(); const cr = p.locator('#ms-crianca'); await cr.waitFor();
  await cr.getByText('Oi, Lulu!').waitFor(); await cr.getByText('Sua meta: Bicicleta').waitFor();
  const cobre = await p.evaluate(() => { const o = document.getElementById('ms-crianca'); return [[2, 2], [innerWidth - 3, 2], [2, innerHeight - 3], [innerWidth / 2, innerHeight - 3], [innerWidth - 3, innerHeight - 3]].every(([x, y]) => o.contains(document.elementFromPoint(x, y))); });
  assert.ok(cobre, 'a tela da criança cobre o app inteiro');
  const txtCr = await cr.innerText(); assert.ok(!/extrato|Lançar|Educação|Visão geral|Ajustes|Juros dos pais/i.test(txtCr.replace('banco de mentira', '')), 'nada dos pais aparece: ' + txtCr);
  await largura(); await foto('crianca');
  await p.goBack(); await p.waitForTimeout(400); assert.ok(await cr.isVisible(), 'voltar não sai');
  await p.evaluate(() => { location.hash = 'visao'; }); await p.waitForTimeout(700);
  assert.equal(await p.evaluate(() => location.hash), '#mesada'); assert.ok(await p.locator('#ms-crianca').isVisible(), 'trocar de tela não sai');
  await p.locator('#ms-cr-sair').click(); await dlg.locator('#ms-cr-conta').fill('1'); await dlg.getByRole('button', { name: 'Sair' }).click(); await dlg.getByText('Resposta errada.').waitFor();
  const [x, y] = (await dlg.locator('label').innerText()).match(/(\d+) × (\d+)/).slice(1).map(Number);
  await dlg.locator('#ms-cr-conta').fill(String(x * y)); await dlg.getByRole('button', { name: 'Sair' }).click(); await p.waitForTimeout(400);
  assert.equal(await p.locator('#ms-crianca').count(), 0, 'saiu da tela da criança');
  // Com o PIN da trava, sair pede o PIN.
  await p.evaluate(() => Promise.all([import('./js/app.js'), import('./js/trava-calc.js')]).then(async ([x, T]) => { const h = await T.hashPin('246813', 1000); Object.assign(x.app.session.personal.trava ||= T.normaliza({}).trava, { pinHash: h.pinHash, pinSal: h.pinSal }); }));
  await p.locator('#ms-mostrar').click(); await p.locator('#ms-cr-sair').click(); await dlg.locator('#ms-cr-pin').waitFor();
  await p.evaluate(() => import('./js/app.js').then(x => { x.app.session.personal.trava.pinHash = ''; })); // sem trocar o PIN de verdade: volta para a pergunta
  await dlg.getByRole('button', { name: 'Cancelar' }).click(); assert.ok(await p.locator('#ms-crianca').isVisible(), 'cancelar não sai');
  await p.locator('#ms-cr-sair').click(); const [x2, y2] = (await dlg.locator('label').innerText()).match(/(\d+) × (\d+)/).slice(1).map(Number);
  await dlg.locator('#ms-cr-conta').fill(String(x2 * y2)); await dlg.getByRole('button', { name: 'Sair' }).click(); await p.waitForTimeout(400); assert.equal(await p.locator('#ms-crianca').count(), 0);

  // Tela resumida (mesada): sem a chave que abre tudo, o resumo aparece e o "Ver detalhes" começa fechado.
  await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); for (const k of Object.keys(localStorage)) if (k.startsWith('gaveta-det-')) localStorage.removeItem(k); });
  await p.evaluate(() => { location.hash = 'visao'; }); await p.waitForTimeout(400); await p.evaluate(() => { location.hash = 'mesada'; }); await p.waitForTimeout(600);
  if (await p.locator('.resumo-tela').count() !== 1 || await p.locator('details.ver-detalhes[data-det="mesada"]').count() !== 1 || await p.locator('details.ver-detalhes[data-det="mesada"]').evaluate(d => d.open)) throw new Error('Falhou: tela mesada resumida');
  console.log('ok: tela mesada abre com o resumo e o Ver detalhes fechado');
  // Editar o valor vale só para frente; excluir apaga tudo da criança e avisa das cópias antigas.
  await p.locator('#ms-editar').click(); await dlg.locator('#ms-valor').fill('10,00'); await dlg.getByRole('button', { name: 'Salvar' }).click(); await p.waitForTimeout(300);
  m = await st(); assert.equal(m.filhos[0].valor, 1000); assert.equal(m.filhos[0].antes.length, 1); assert.equal(m.filhos[0].antes[0].valor, 700);
  await semLixo(); await largura();
  await p.locator('#ms-excluir').click(); await dlg.getByText(/Cópias de segurança antigas/).waitFor(); await dlg.getByRole('button', { name: 'Excluir' }).click(); await p.waitForTimeout(300);
  m = await st(); assert.deepEqual(m.filhos, []);
  const sobra = await p.evaluate(() => import('./js/app.js').then(x => x.app.state.tx.filter(t => t.src === 'mesada').length)); assert.equal(sobra, 2, 'os lançamentos do adulto continuam');

  await b.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK: mesada (incluir, pagar, adiantar, extra, meta, juros, tela da criança, editar e excluir), sem erros no console.');
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
