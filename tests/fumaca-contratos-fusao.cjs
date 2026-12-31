// Fumaça da tela fundida "Contratos e assinaturas": aluguel, plano de saúde, assinaturas e banco e cartão numa tela.
// Confere o resumo do fixo por mês (sem contar duas vezes), os quatro modos, os modos pelo perfil de funções, que cada função antiga
// continua lá (contratos, plano, assinaturas achadas, tarifas do banco), o endereço antigo com aba, a tela Conferir cobranças, sem rolagem e sem erros.
// Uso: CHROME=/tmp/chromium node tests/fumaca-contratos-fusao.cjs [pasta-de-imagens|-]   (CELULAR=1 para tela de celular)
const NOME = 'contratos-fusao', FIM = 'Contratos e assinaturas com os quatro modos, resumo do fixo por mês, perfil, rotas antigas, sem erros no console.';
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '', PW = 'uma frase bem longa 1';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
// Enquanto a tela nova não está em js/extras.js, o teste a inclui na lista de módulos (sem mexer no arquivo). Depois de incluída, nada muda.
const NOVAS = ['simuladores', 'imposto', 'trabalho'];
const comNovas = txt => { const faltam = NOVAS.filter(n => !txt.includes(`'./${n}.js'`)); if (!faltam.length) return txt; return faltam.map(n => `import * as ${n} from './${n}.js';\n`).join('') + txt.replace(/const MODS = \[([^\]]*)\];/, (m, l) => `const MODS = [${l}, ${faltam.join(', ')}];`); };

(async () => {
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, b = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), errs = [];
  const c = await b.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !(/Failed to load resource/.test(m.text()) && /api\.bcb\.gov\.br/.test(m.location()?.url || ''))) errs.push('console: ' + m.text()); });
  await p.route('https://api.bcb.gov.br/**', r => r.abort('internetdisconnected'));
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p.route('**/js/extras.js', r => r.fulfill({ contentType: 'text/javascript', body: comNovas(fs.readFileSync(path.join(root, 'js/extras.js'), 'utf8')) }));
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' })); // moedas (Visão geral e Cotações) sem rede
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); localStorage.setItem('gaveta-visao-mais', '1'); localStorage.setItem('gaveta-detalhes-abertos', '1'); localStorage.setItem('gaveta-sem-redirecionar', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); } catch {} });
  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const c of await p.locator('form input[type=checkbox]').all()) await c.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor(); await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
  const main = p.locator('main'), semLixo = async () => { const t = await main.innerText(), m = /.{0,60}(undefined|NaN|null|\[object|\bfalse\b|\btrue\b|Infinity).{0,60}/.exec(t); assert.ok(!m, 'sem lixo na tela: ' + (m && m[0])); };
  const largura = async () => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'sem rolagem para o lado');
  const vai = async (k, params) => { if (params) await p.evaluate(([k, params]) => import('./js/app.js').then(m => m.app.ir(k, params)), [k, params]); else await p.evaluate(k => { location.hash = k; }, k); await p.waitForTimeout(600); };
  const ok = (c, m) => { assert.ok(c, m); console.log('ok: ' + m); };
  const modos = () => main.locator('nav.modos .grupo-aba').allInnerTexts();
  const modo = async n => { await main.locator('nav.modos .grupo-aba', { hasText: n }).click(); await p.waitForTimeout(500); };
  const atual = () => main.locator('nav.modos .grupo-aba[aria-current=page]').innerText();
  const titulo = () => main.locator('h1').first().innerText();
  const umTitulo = async () => assert.equal(await main.locator('h1').count(), 1, 'só um título');
  const fecha = async () => { for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close()); };
  const confere = async n => { await semLixo(); await largura(); await umTitulo(); if (shots) await p.screenshot({ path: path.join(shots, `${NOME}-${n}.png`), fullPage: true }); };
  const perfil = tem => p.evaluate(tem => import('./js/app.js').then(m => { m.app.state.funcoes = tem ? { resp: '2026-12-31', todas: false, tem: { clt: false, autonomo: false, inss: false, investe: false, casal: false, filhos: false, aluguel: false, plano: false, carro: false, ...tem } } : { resp: '', todas: false, tem: {} }; m.app.salvar(); }), tem);
  const fixo = () => p.evaluate(() => Promise.all([import('./js/app.js'), import('./js/contratos.js')]).then(([m, C]) => C.fixoMensal(m.app)));
  const TODOS = ['Aluguel', 'Plano de saúde', 'Assinaturas', 'Banco e cartão'];
  await vai('contratos');
  ok(await titulo() === 'Contratos e assinaturas', 'tela abre');
  ok(JSON.stringify(await modos()) === JSON.stringify(TODOS), 'quatro modos: ' + (await modos()).join(', '));
  ok(await atual() === 'Aluguel', 'sem contrato, abre em Aluguel');
  let f = await fixo(), topo = main.locator('.resumo-tela').first();
  ok(/Fixo por mês/i.test(await topo.innerText()) && f.total === f.aluguel + f.plano + f.assin, `resumo do fixo por mês (${JSON.stringify(f)})`);
  ok(await main.locator('#ct-avisar').count() === 1, 'aluguel: avisar no celular');
  await confere('aluguel-vazio');
  // Perfil sem aluguel e sem plano: só assinaturas e banco.
  await perfil({ clt: true }); await vai('visao'); await vai('contratos', {});
  ok(JSON.stringify(await modos()) === JSON.stringify(['Assinaturas', 'Banco e cartão']) && await atual() === 'Assinaturas', 'perfil sem aluguel e plano: abre em Assinaturas');
  await perfil({ plano: true }); await vai('contratos', {}); ok(JSON.stringify(await modos()) === JSON.stringify(['Plano de saúde', 'Assinaturas', 'Banco e cartão']) && await atual() === 'Plano de saúde', 'perfil com plano: abre no plano');
  await perfil(null); await vai('contratos', {});
  // Assinaturas (Conferir cobranças, aba 1).
  await modo('Assinaturas'); ok(await atual() === 'Assinaturas' && await main.locator('#ct-avisar').count() === 0, 'modo assinaturas');
  const temItens = await main.locator('.cob-item').count();
  ok(temItens > 0 ? await main.locator('.resumo-tela', { hasText: /Assinaturas e contas por mês/i }).count() === 1 && await main.locator('.cob-item button', { hasText: 'Não é assinatura' }).count() > 0 : await main.getByRole('button', { name: 'Importar extrato ou fatura' }).count() === 1, `assinaturas achadas (${temItens}) com os botões`);
  if (temItens) { ok(f.nAssin > 0 && f.assin > 0, 'as assinaturas entram no fixo por mês'); }
  await confere('assinaturas');
  // Banco e cartão (Conferir cobranças, aba 2).
  await modo('Banco e cartão'); ok(await atual() === 'Banco e cartão', 'modo banco e cartão');
  ok(await main.locator('.resumo-tela', { hasText: /Banco e cartões por mês/i }).count() === 1 || await main.getByRole('button', { name: 'Importar extrato ou fatura' }).count() === 1, 'banco: tarifas e juros ou o pedido do extrato');
  ok(await main.getByText(/Normas conferidas em/).count() === 1, 'banco: fontes das normas');
  await confere('banco');
  // Contrato de aluguel e plano: entram no fixo; o plano já cadastrado não conta duas vezes como conta que se repete.
  await vai('contratos', { aba: 'aluguel' }); ok(await atual() === 'Aluguel', 'endereço antigo com aba=aluguel');
  await main.getByRole('button', { name: 'Eu pago aluguel' }).click(); const dl = p.locator('dialog[open]');
  await dl.locator('input[name=valor]').fill('2.000,00'); await dl.locator('input[name=inicio]').fill('2026-03-10'); await dl.locator('input[name=nome]').fill('Apartamento');
  await dl.getByRole('button', { name: 'Guardar contrato' }).click(); await p.waitForTimeout(500);
  f = await fixo(); topo = main.locator('.resumo-tela').first();
  ok(f.aluguel === 200000 && /aluguel R\$\s?2\.000,00/.test(await topo.innerText()) && /Próximos reajustes: aluguel \(Apartamento\) em 10\/03\/2027/.test(await topo.innerText()), 'aluguel no fixo e o próximo reajuste no resumo');
  await vai('contratos', { aba: 'plano' }); ok(await atual() === 'Plano de saúde', 'endereço antigo com aba=plano');
  await main.getByRole('button', { name: 'Cadastrar o plano' }).click();
  await dl.locator('select[name=tipo]').selectOption('individual'); await dl.locator('input[name=valor]').fill('500,00'); await dl.locator('input[name=contratado]').fill('2015-05');
  await dl.getByRole('button', { name: 'Cadastrar' }).click(); await p.waitForTimeout(500);
  f = await fixo(); ok(f.plano === 50000 && f.total === f.aluguel + f.plano + f.assin && /plano de saúde em maio de 2027/.test(await main.locator('.resumo-tela').first().innerText()), 'plano no fixo e o reajuste de maio no resumo');
  const dobra = await p.evaluate(() => Promise.all([import('./js/app.js'), import('./js/cobrancas-calc.js')]).then(([m, C]) => C.cacador(m.app.state, C.hojeLocal()).itens.filter(i => /aluguel|unimed|amil|plano de saude/i.test(i.nome.normalize('NFD').replace(/[\u0300-\u036f]/g, ''))).length));
  ok(f.nAssin === (await p.evaluate(() => Promise.all([import('./js/app.js'), import('./js/cobrancas-calc.js')]).then(([m, C]) => { const K = C.cacador(m.app.state, C.hojeLocal()); return K.itens.filter(i => i.tipo !== 'outro' && (!i.pedido || i.cobrouDepois)).length; }))) - dobra, `aluguel e plano cadastrados não contam duas vezes (${dobra} tirados)`);
  await confere('plano');
  // A tela antiga Conferir cobranças continua abrindo, com as duas abas.
  await vai('cobrancas'); ok(await titulo() === 'Conferir cobranças' && await main.getByRole('tab', { name: 'Banco e cartão' }).count() === 1, 'rota antiga #cobrancas abre com as abas');
  await b.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log(`OK${process.env.CELULAR ? ' (celular)' : ''}: ${FIM}`);
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
