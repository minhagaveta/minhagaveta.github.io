// Fumaça da tela "Aluguel e plano de saúde": contrato de aluguel, percentual digitado sem rede, lançamento automático, Aplicar reajuste e Desfazer,
// multa de saída e garantia; plano de saúde com boleto novo (teto da ANS e retroativo), faixa de idade e reembolso.
// Uso: CHROME=/tmp/chromium node tests/fumaca-contratos.cjs [pasta-de-imagens|-]   (CELULAR=1 para tela de celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '', PW = 'uma frase bem longa 1';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
const iso = d => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);

(async () => {
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, b = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), errs = [];
  const c = await b.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  await c.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !(/Failed to load resource/.test(m.text()) && /api\.bcb\.gov\.br/.test(m.location()?.url || ''))) errs.push('console: ' + m.text()); });
  await p.route('https://api.bcb.gov.br/**', r => r.abort('internetdisconnected'));
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' }));
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); localStorage.setItem('gaveta-visao-mais', '1'); localStorage.setItem('gaveta-detalhes-abertos', '1'); localStorage.setItem('gaveta-sem-redirecionar', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); } catch {} });
  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const x of await p.locator('form input[type=checkbox]').all()) await x.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor(); await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
  const foto = async n => shots && p.screenshot({ path: path.join(shots, `contratos-${n}.png`), fullPage: true });
  const main = p.locator('main'), dlg = p.locator('dialog[open]');
  const semLixo = async () => { const t = await main.innerText(), m = /.{0,60}(undefined|NaN|null|\[object|\bfalse\b|\btrue\b|Infinity).{0,60}/.exec(t); assert.ok(!m, "sem lixo na tela: " + (m && m[0])); };
  const largura = async () => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'sem rolagem para o lado');
  const st = () => p.evaluate(() => import('./js/app.js').then(m => JSON.parse(JSON.stringify({ c: m.app.state.contratos, rules: m.app.state.recur.rules, bills: m.app.state.bills }))));

  // Contrato que fez aniversário há 5 dias: o reajuste está pendente.
  const hoje = new Date(), ini = new Date(hoje); ini.setFullYear(ini.getFullYear() - 1); ini.setDate(ini.getDate() - 5);
  const inicio = iso(ini), aniv = iso(new Date(ini.getFullYear() + 1, ini.getMonth(), ini.getDate()));
  await p.evaluate(() => { location.hash = 'contratos'; }); await p.waitForTimeout(600);
  assert.equal(await main.locator('h1').first().innerText(), 'Contratos e assinaturas');
  await main.getByRole('button', { name: 'Eu pago aluguel' }).click();
  await dlg.locator('input[name=valor]').fill('2.000,00'); await dlg.locator('input[name=inicio]').fill(inicio); await dlg.locator('input[name=nome]').fill('Apartamento');
  await dlg.locator('input[name=naoVeio]').check(); // o reajuste deste ano ainda não veio
  await dlg.getByRole('button', { name: 'Guardar contrato' }).click(); await p.waitForTimeout(400);
  // Sem rede: pede o percentual, sem inventar número.
  await main.getByText(/O reajuste de .* chegou/).waitFor();
  await main.getByText(/Não deu para buscar o IGP-M agora/).waitFor();
  let s = await st(); assert.equal(s.c.aluguel.length, 1); assert.equal(s.c.aluguel[0].valor, 200000); assert.equal(s.c.aluguel[0].inicio, inicio);
  await main.getByRole('button', { name: 'Criar lançamento automático' }).click(); await p.waitForTimeout(400);
  await main.getByText(/Ligado ao lançamento automático/).waitFor();
  s = await st(); const rid = s.c.aluguel[0].recurId; assert.ok(rid); assert.equal(s.rules.find(r => r.id === rid).amount, -200000);
  await main.locator('details.ct-digitar[open] input').fill('6,17'); await main.getByRole('button', { name: 'Usar este percentual' }).click(); await p.waitForTimeout(400);
  await main.getByText(/R\$\s?2\.123,40/).first().waitFor();
  await semLixo(); await largura(); await foto('aluguel');
  // Aplicar: o valor do contrato e do lançamento automático mudam; desfazer volta os dois.
  await main.getByRole('button', { name: 'Aplicar reajuste de 6,17%' }).click();
  assert.equal(await dlg.locator('input[name=data]').inputValue(), aniv);
  await dlg.getByRole('button', { name: 'Aplicar reajuste' }).click(); await p.waitForTimeout(500);
  s = await st(); assert.equal(s.c.aluguel[0].valor, 212340); assert.equal(s.c.aluguel[0].base, aniv); assert.equal(s.c.aluguel[0].historico.length, 1);
  assert.ok(s.rules.filter(r => r.desc === 'Apartamento').some(r => r.amount === -212340), 'lançamento automático com o valor novo');
  await main.getByText(/Próximo reajuste em/).waitFor();
  await main.getByText('Reajustes guardados (1)').click(); await main.locator('.ct-hist').getByRole('button', { name: 'Desfazer' }).click(); await dlg.getByRole('button', { name: 'Desfazer' }).click(); await p.waitForTimeout(500);
  s = await st(); assert.equal(s.c.aluguel[0].valor, 200000); assert.equal(s.c.aluguel[0].historico.length, 0); assert.ok(s.rules.filter(r => r.desc === 'Apartamento').every(r => r.amount === -200000), 'lançamento automático voltou');
  // Multa e garantia.
  await main.getByText('Quanto pago se sair agora?').click(); await main.getByText(/Multa estimada: R\$/).waitFor();
  await main.getByText('Garantia do contrato').click();
  await main.locator('label', { hasText: 'Caução em dinheiro' }).locator('input').check(); await main.locator('label', { hasText: 'Fiador' }).locator('input').check();
  await main.getByText(/só uma garantia por contrato/).waitFor();
  await semLixo(); await largura(); await foto('saida');

  // Plano de saúde.
  await main.locator('nav.modos .grupo-aba', { hasText: 'Plano de saúde' }).click(); await p.waitForTimeout(400);
  await main.getByRole('button', { name: 'Cadastrar o plano' }).click();
  await dlg.locator('select[name=tipo]').selectOption('individual'); await dlg.locator('input[name=valor]').fill('100,00'); await dlg.locator('input[name=contratado]').fill('2015-05');
  await dlg.locator('label', { hasText: 'O reajuste deste ano ainda não chegou' }).locator('input').check();
  await dlg.getByRole('button', { name: 'Cadastrar' }).click(); await p.waitForTimeout(400);
  s = await st(); assert.equal(s.c.saude.plano.valor, 10000); assert.equal(s.c.saude.plano.aniv, 5);
  await p.locator('#ct-cobranca').fill('2026-07'); await p.locator('#ct-boleto').fill('105,12');
  await main.locator('#ct-situacao', { hasText: 'Acima do teto da ANS (5,11%)' }).waitFor();
  await p.locator('#ct-boleto').fill('105,11'); await main.locator('#ct-situacao', { hasText: 'Dentro do teto da ANS' }).waitFor();
  await main.locator('#ct-retro', { hasText: /2 boletos vieram com o valor antigo.*R\$\s?10,22/ }).waitFor();
  await p.locator('#ct-cobranca').fill('2026-09'); await main.getByText(/passa desse prazo/).waitFor(); await p.locator('#ct-cobranca').fill('2026-07');
  await main.locator('#ct-retro').waitFor();
  await main.getByRole('button', { name: 'Guardar o valor novo' }).click(); await dlg.getByRole('button', { name: 'Guardar' }).click(); await p.waitForTimeout(500);
  s = await st(); assert.equal(s.c.saude.plano.valor, 10511); assert.ok(s.bills.some(x => x.amount === 1022 && /Diferença do reajuste/.test(x.name)), 'conta da diferença');
  // Faixa de idade.
  await main.getByRole('button', { name: 'Incluir pessoa' }).click();
  await dlg.locator('input[name=apelido]').fill('Filha'); await dlg.locator('input[name=nasc]').fill('2010-03'); await dlg.getByRole('button', { name: 'Incluir' }).click(); await p.waitForTimeout(400);
  await main.getByText(/Muda para 19 a 23 anos em março de 2029/).waitFor();
  // Reembolso: recebido maior que o pago é bloqueado.
  await main.getByRole('button', { name: 'Novo pedido' }).click(); await dlg.locator('input[name=pago]').fill('300,00'); await dlg.locator('input[name=prestador]').fill('Clínica Teste');
  await dlg.getByRole('button', { name: 'Guardar pedido' }).click(); await p.waitForTimeout(400);
  await main.getByText(/Prazo até/).waitFor();
  await main.getByRole('button', { name: 'Recebi' }).click(); await dlg.locator('input[name=valor]').fill('400,00'); await dlg.getByRole('button', { name: 'Guardar' }).click();
  await dlg.getByText(/passa do que você pagou/).waitFor(); await dlg.locator('input[name=valor]').fill('300,00'); await dlg.getByRole('button', { name: 'Guardar' }).click(); await p.waitForTimeout(400);
  await main.locator('.ct-reemb[data-status=recebido]').waitFor();
  await semLixo(); await largura(); await foto('plano');
  // Lembretes do aparelho e modo discreto.
  const l = await p.evaluate(() => Promise.all([import('./js/app.js'), import('./js/contratos-calc.js')]).then(([m, C]) => { const h = C.hojeLocal(), a = C.somaDiasData(h, 400); return { n: C.lembretes(m.app.state, h, a), d: C.lembretes(m.app.state, h, a, { discreto: true }) }; }));
  assert.ok(l.n.some(x => x.tipo === 'reajuste') && l.n.some(x => x.tipo === 'saude' && /plano/i.test(x.texto)), JSON.stringify(l.n.map(x => x.tipo)));
  assert.ok(l.d.every(x => !/R\$|saúde/i.test(x.titulo + x.texto)), 'discreto sem valores nem saúde');
  await main.locator('#ct-avisar').uncheck(); await p.waitForTimeout(300); assert.equal((await st()).c.prefs.avisar, false);

  // Tela resumida (contratos): sem a chave que abre tudo, o resumo aparece e o "Ver detalhes" começa fechado.
  await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); for (const k of Object.keys(localStorage)) if (k.startsWith('gaveta-det-')) localStorage.removeItem(k); });
  await p.evaluate(() => { location.hash = 'visao'; }); await p.waitForTimeout(400); await p.evaluate(() => { location.hash = 'contratos'; }); await p.waitForTimeout(600);
  if (await p.locator('.resumo-tela').count() !== 2 || await p.locator('details.ver-detalhes[data-det="ct-plano"]').count() !== 1 || await p.locator('details.ver-detalhes[data-det="ct-plano"]').evaluate(d => d.open)) throw new Error('Falhou: tela contratos resumida');
  console.log('ok: tela contratos abre com o resumo e o Ver detalhes fechado');
  await b.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK: aluguel (percentual sem rede, lançamento automático, aplicar e desfazer, multa, garantia) e plano de saúde (teto, retroativo, faixa, reembolso), sem erros no console.');
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
