// Fumaça de "Contas e automáticos": contas a vencer e lançamentos automáticos numa lista só, um formulário só e Cartões e parcelas como modo.
// Uso: CHROME=/tmp/chromium node tests/fumaca-compromissos.cjs [pasta-de-imagens|-]   (CELULAR=1 para tela de celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '', PW = 'uma frase bem longa 1';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });

(async () => {
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, b = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), errs = [];
  const c = await b.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !(/Failed to load resource/.test(m.text()) && /api\.bcb\.gov\.br/.test(m.location()?.url || ''))) errs.push('console: ' + m.text()); });
  await p.route('https://api.bcb.gov.br/**', r => r.abort('internetdisconnected'));
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' })); // moedas (Visão geral e Cotações) sem rede
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); localStorage.setItem('gaveta-visao-mais', '1'); localStorage.setItem('gaveta-detalhes-abertos', '1'); localStorage.setItem('gaveta-sem-redirecionar', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); } catch {} });
  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const c of await p.locator('form input[type=checkbox]').all()) await c.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor(); await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
  const foto = async n => shots && p.screenshot({ path: path.join(shots, `compromissos-${n}.png`), fullPage: true });
  const main = p.locator('main'), semLixo = async () => assert.ok(!/undefined|NaN|null|\[object|\bfalse\b|\btrue\b/.test(await main.innerText()), 'sem lixo na tela');

  for (const css of ['css/trazer.css', 'css/compromissos.css']) await p.addStyleTag({ url: url + css });
  const largura = async () => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'sem rolagem para o lado');
  const vai = async (k, params) => { if (params) await p.evaluate(([k, params]) => import('./js/app.js').then(m => m.app.ir(k, params)), [k, params]); else await p.evaluate(k => { location.hash = k; }, k); await p.waitForTimeout(500); };
  const ok = (c, m) => { assert.ok(c, m); console.log('ok: ' + m); };
  const modoAtual = async () => (await main.locator('nav.modos .grupo-aba[aria-current=page]').innerText()).trim();
  const fecha = async () => { for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close()); };

  const estado = () => p.evaluate(() => import('./js/app.js').then(m => ({ bills: m.app.state.bills.map(b => b.name), regras: m.app.state.recur.rules.map(r => [r.desc, r.amount, r.auto]) })));
  await p.evaluate(() => import('./js/app.js').then(m => { m.app.state.bills = []; m.app.state.recur.rules = []; m.app.salvar(); })); // começa vazio
  await vai('compromissos');
  ok(await main.locator('h1').first().innerText() === 'Contas e automáticos', 'tela abre pelo endereço');
  ok((await main.locator('nav.modos .grupo-aba').allInnerTexts()).join('|') === 'Contas e automáticos|Cartões e parcelas', 'dois modos');
  ok(await main.locator('#comp-novo').isVisible() && await main.getByRole('button', { name: 'Ler boleto ou Pix' }).isVisible(), 'vazio: Novo compromisso e Ler boleto ou Pix');
  ok(/Comece com um exemplo/.test(await main.textContent()) && /Como funciona, passo a passo/.test(await main.textContent()), 'vazio: exemplos e como funciona em Ver detalhes');
  await semLixo(); await largura(); await foto('vazio');
  // 1) Novo compromisso: só me avisar (conta a vencer)
  await main.locator('#comp-novo').click(); const dlg = p.locator('dialog[open]'); await dlg.waitFor();
  ok(await dlg.locator('h2').innerText() === 'Novo compromisso', 'um formulário só: Novo compromisso');
  ok(await dlg.getByText('Só me avisar').isVisible() && await dlg.getByText('Lançar sozinho todo mês').isVisible(), 'pergunta: só me avisar ou lançar sozinho todo mês');
  ok(!(await dlg.locator('input[name=auto]').isVisible()), 'em Só me avisar, os campos do automático ficam escondidos');
  const diaHoje = await p.evaluate(() => String(new Date().getDate())); // vence hoje: o mais urgente
  await dlg.locator('input[name=n]').fill('Conta de luz'); await dlg.locator('input[name=v]').fill('138,15'); await dlg.locator('input[name=dia]').fill(diaHoje);
  await dlg.getByRole('button', { name: 'Incluir' }).click(); await p.waitForTimeout(500);
  ok((await estado()).bills.includes('Conta de luz'), 'gravou em state.bills (conta a vencer)');
  // 2) Novo compromisso: lançar sozinho todo mês (regra automática)
  await main.getByRole('button', { name: 'Novo compromisso' }).first().click(); await dlg.waitFor();
  await dlg.locator('input[name=modo][value=lancar]').check(); await p.waitForTimeout(100);
  ok(await dlg.locator('input[name=auto]').isVisible() && !(await dlg.locator('input[name=repete]').first().isVisible()), 'em Lançar sozinho aparecem conta e "sem perguntar"');
  await dlg.locator('input[name=n]').fill('Aluguel'); await dlg.locator('input[name=v]').fill('1.500,00'); await dlg.locator('input[name=dia]').fill('10');
  await dlg.getByRole('button', { name: 'Incluir' }).click(); await p.waitForTimeout(500);
  const e1 = await estado(); ok(e1.regras.some(([d, v]) => d === 'Aluguel' && v === -150000), 'gravou em state.recur.rules (lançamento automático): ' + JSON.stringify(e1.regras));
  // 3) Uma vez só (boleto, IPVA) e erro de campo
  await main.getByRole('button', { name: 'Novo compromisso' }).first().click(); await dlg.waitFor();
  await dlg.locator('input[name=repete][value=unica]').check(); await dlg.locator('input[name=n]').fill('IPVA');
  await dlg.getByRole('button', { name: 'Incluir' }).click(); await p.waitForTimeout(200);
  ok(/Informe a data do vencimento/.test(await dlg.innerText()), 'erro aparece na janela');
  const amanha = await p.evaluate(() => { const d = new Date(Date.now() + 864e5); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); });
  await dlg.locator('input[name=data]').fill(amanha); await dlg.getByRole('button', { name: 'Incluir' }).click(); await p.waitForTimeout(500);
  // 4) Lista única, pela próxima data
  const itens = main.locator('.comp-lista').first().locator('> li');
  ok(await itens.count() === 3, 'três compromissos numa lista só');
  ok(await main.locator('.comp-item[data-tipo=conta]').count() === 2 && await main.locator('.comp-item[data-tipo=regra]').count() === 1, 'contas e regras juntas');
  const datas = await main.locator('.comp-lista').first().evaluate(ul => [...ul.querySelectorAll(':scope > li')].map(li => li.dataset.data));
  ok(datas.every((d, i) => !i || datas[i - 1] <= d), 'lista pela próxima data: ' + datas.join(', '));
  ok(await main.locator('.comp-lista > li').first().innerText().then(t => /Conta de luz/.test(t) && /Vence hoje/.test(t)), 'a conta que vence hoje vem primeiro');
  ok(await main.getByText('Só avisa').first().isVisible() && await main.getByText('Lança com um toque').isVisible(), 'cada item diz se só avisa ou se lança');
  for (const n of ['Marcar como paga', 'Lembrete na agenda']) ok(await main.locator('.comp-item').getByText(n).first().isVisible(), 'conta tem ' + n);
  ok(await main.getByRole('button', { name: 'Editar Aluguel' }).isVisible() && await main.getByRole('button', { name: 'Excluir Aluguel' }).isVisible(), 'regra tem Editar e Excluir');
  ok(await main.locator('.resumo-tela').count() === 1 && /Próximo: Conta de luz/.test(await main.locator('.resumo-tela').innerText()), 'resumo no topo com o próximo compromisso');
  for (const t of ['Próximos 30 dias', 'Criar outra regra', 'Como receber o aviso no celular', 'Como funciona, passo a passo']) ok((await main.textContent()).includes(t), 'Ver detalhes tem ' + t);
  await semLixo(); await largura(); await foto('lista');
  // marcar como paga e desfazer
  await main.locator('.comp-item', { hasText: 'IPVA' }).getByRole('button', { name: 'Marcar como paga' }).click(); await p.waitForTimeout(400);
  ok(await main.locator('.comp-item', { hasText: 'IPVA' }).getByRole('button', { name: 'Desfazer pagamento' }).isVisible(), 'marcar como paga funciona');
  ok(await main.locator('.comp-lista > li').last().innerText().then(t => /IPVA/.test(t)), 'conta única paga vai para o fim');
  // editar abre os formulários de antes
  await main.getByRole('button', { name: 'Editar Conta de luz' }).click(); await dlg.waitFor(); ok(await dlg.locator('h2').innerText() === 'Editar conta', 'editar conta abre o formulário da conta'); await fecha();
  await main.getByRole('button', { name: 'Editar Aluguel' }).click(); await dlg.waitFor(); ok(await dlg.locator('h2').innerText() === 'Editar lançamento automático', 'editar regra abre o formulário da regra'); await fecha();
  // Mais opções e compra parcelada continuam
  await main.getByRole('button', { name: 'Novo compromisso' }).first().click(); await dlg.waitFor(); await dlg.locator('input[name=modo][value=lancar]').check(); await dlg.locator('input[name=n]').fill('Diarista');
  await dlg.locator('#comp-mais').click(); await p.waitForTimeout(300);
  ok(await p.locator('dialog[open] h2').innerText() === 'Novo lançamento automático' && await p.locator('dialog[open] input[name=desc]').inputValue() === 'Diarista', 'Mais opções abre o formulário completo com o nome');
  ok(await p.locator('dialog[open] input[name=freq][value=semanal]').count() === 1, 'formulário completo tem toda semana'); await fecha();
  await main.getByRole('button', { name: 'Nova compra parcelada' }).click(); await p.waitForTimeout(300); ok(await p.locator('dialog[open] h2').innerText() === 'Nova compra parcelada', 'compra parcelada continua'); await fecha();
  // salvar regra pela janela completa fica nesta tela
  await main.getByRole('button', { name: 'Novo lançamento automático' }).click(); await dlg.waitFor(); await dlg.locator('input[name=modo][value=lancar]').isChecked().then(c => ok(c, 'Novo lançamento automático já vem marcado em Lançar sozinho'));
  await fecha();
  await main.getByRole('button', { name: 'Academia' }).click(); await dlg.waitFor(); await dlg.locator('input[name=v]').fill('90'); await dlg.getByRole('button', { name: 'Criar regra' }).click(); await p.waitForTimeout(500);
  ok(await p.evaluate(() => location.hash) === '#compromissos' && (await estado()).regras.some(([d]) => d === 'Academia'), 'regra criada pelo exemplo continua nesta tela');
  // prontos para lançar aparecem aqui
  const ontem = await p.evaluate(() => { const d = new Date(Date.now() - 864e5); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); });
  await p.evaluate(o => import('./js/app.js').then(async m => { const C = await import('./js/recorrentes-calc.js'); m.app.state.recur.rules.push(C.novaRegra({ desc: 'Salário', amount: 500000, cat: '_receita', freq: 'mensal', day: +o.slice(8), start: o })); m.app.salvar(); }), ontem);
  ok(/Prontos para lançar/.test(await main.innerText()) && await main.getByRole('button', { name: /^Lançar/ }).first().isVisible(), 'prontos para lançar no topo da lista');
  await semLixo(); await largura();
  // modo Cartões e parcelas, com as abas ficando nesta tela
  await vai('compromissos', { modo: 'cartoes' }); ok(await modoAtual() === 'Cartões e parcelas', 'modo Cartões e parcelas');
  ok(await main.locator('.cartoes-abas [role=tab]').count() === 5, 'as cinco abas de cartões');
  await main.locator('#aba-cet').click(); await p.waitForTimeout(400);
  ok(await p.evaluate(() => location.hash) === '#compromissos' && await modoAtual() === 'Cartões e parcelas' && await main.locator('#aba-cet[aria-selected=true]').count() === 1, 'trocar de aba fica nesta tela');
  await semLixo(); await largura(); await foto('cartoes');
  for (const k of ['contas', 'recorrentes', 'cartoes']) { await vai(k); ok(await main.locator('h1').first().isVisible(), `rota antiga ${k} continua abrindo`); }
  await vai('cartoes'); await main.locator('#aba-avista').click(); await p.waitForTimeout(300); ok(await p.evaluate(() => location.hash) === '#cartoes', 'na tela antiga, as abas continuam nela');

  await b.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log(`OK${process.env.CELULAR ? ' (celular)' : ''}: Contas e automáticos junta contas e regras, com um formulário só e cartões como modo, sem erros no console.`);
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
