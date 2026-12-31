// Fumaça da tela fundida "Reserva e metas" (#metas): a lista única (reserva, caixinhas com data, despesas do ano, desafio atual,
// 52 semanas e projetos de vida), o botão único "Nova meta" que pergunta o tipo, cada item abrindo o detalhe de sempre,
// e os modos com as telas completas de Despesas do ano, Desafios e conquistas e 52 semanas. As rotas antigas continuam.
// Sem rolagem para o lado e sem erros. Data fixa em 31/12/2026.
// Uso: CHROME=/tmp/chromium node tests/fumaca-metas-fusao.cjs [pasta-de-imagens|-]   (CELULAR=1 para tela de celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '', PW = 'uma frase bem longa 1', cel = process.env.CELULAR ? '-cel' : '';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });

(async () => {
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, b = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), errs = [];
  const c = await b.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  await c.clock.setFixedTime(new Date('2026-12-31T12:00:00'));
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !/ERR_TUNNEL_CONNECTION_FAILED|ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text())) errs.push('console: ' + m.text()); });
  await p.route('https://api.bcb.gov.br/**', r => r.abort('internetdisconnected'));
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br|api\.coingecko\.com)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' }));
  // Enquanto o coordenador não registra a tela Dívidas e empréstimos (o desafio aponta para ela), o teste faz isso só aqui.
  await p.route('**/js/extras.js', async r => { let t = fs.readFileSync(path.join(root, 'js/extras.js'), 'utf8');
    if (!t.includes("'./dividas.js'")) t = "import * as dividasFus from './dividas.js';\n" + t.replace(/(const MODS = \[[^\]]*)\]/, '$1, dividasFus]').replace(/(const NOMES = \[[^\]]*)\]/, "$1, 'dividas']");
    r.fulfill({ contentType: 'text/javascript', body: t }); });
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); localStorage.setItem('gaveta-visao-mais', '1'); localStorage.setItem('gaveta-detalhes-abertos', '1'); localStorage.setItem('gaveta-sem-redirecionar', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); } catch {} });
  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const x of await p.locator('form input[type=checkbox]').all()) await x.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor(); await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
  const foto = async n => shots && p.screenshot({ path: path.join(shots, `metas-${n}${cel}.png`), fullPage: true });
  const main = p.locator('main'), dlg = () => p.locator('dialog[open]'), espera = () => p.waitForTimeout(350);
  const semLixo = async () => assert.ok(!/undefined|NaN|null|\[object|\bfalse\b|\btrue\b/.test(await main.innerText()), 'sem lixo na tela');
  const largura = async m => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'sem rolagem para o lado: ' + m);
  const vai = async k => { await p.evaluate(k => { location.hash = k; }, k); await p.waitForTimeout(500); };
  const ir = async (t, q) => { await p.evaluate(async ([t, q]) => { const { app } = await import('/js/app.js'); app.ir(t, q); }, [t, q]); await espera(); };
  const ok = (cond, m) => { assert.ok(cond, m); console.log('ok: ' + m); };
  const chip = n => main.locator('nav.modos .grupo-aba', { hasText: n });
  const item = n => main.locator('li.mt-item', { has: p.locator('.mt-nome strong', { hasText: n }) });
  const novaMeta = async tipo => { await main.getByRole('button', { name: 'Nova meta' }).click(); await dlg().getByRole('radio', { name: new RegExp(tipo) }).check(); await dlg().getByRole('button', { name: 'Continuar' }).click(); await espera(); };
  const daqui = n => { const x = new Date('2026-12-31T12:00:00'); x.setMonth(x.getMonth() + n); return x.toISOString().slice(0, 10); };

  // 1. A tela abre por location.hash: resumo da reserva no topo, um botão só "Nova meta" e os modos.
  await vai('metas');
  ok(await main.locator('h1').first().innerText() === 'Reserva e metas', 'tela abre');
  ok(await main.getByRole('button', { name: 'Nova meta' }).count() === 1 && await main.getByRole('button', { name: 'Usar um modelo' }).count() === 0, 'um botão só: Nova meta');
  for (const n of ['Metas', 'Despesas do ano', 'Desafios e conquistas']) ok(await chip(n).count() === 1, 'modo ' + n);
  ok(await chip('Metas').getAttribute('aria-current') === 'page', 'lista única é o padrão');
  ok(await item('Reserva de emergência').count() === 1, 'reserva é o primeiro item da lista');
  await main.getByRole('button', { name: 'Nova meta' }).click();
  for (const t of ['Caixinha com data', 'Despesa do ano', 'Desafio', 'Projeto de vida']) ok(await dlg().getByRole('radio', { name: new RegExp(t) }).count() >= 1, 'tipo ' + t);
  await dlg().evaluate(x => x.close()); await espera();
  await semLixo(); await largura('entrada'); await foto('1-entrada');

  // 2. Um item de cada tipo, pelo mesmo botão.
  await novaMeta('Caixinha com data');
  await dlg().getByLabel('Nome').fill('Viagem'); await dlg().getByLabel('Quanto quer juntar').fill('1.200,00'); await dlg().getByLabel('Até quando (opcional)').fill(daqui(6));
  await dlg().getByRole('button', { name: 'Criar meta' }).click(); await espera();
  ok(await item('Viagem').locator('.mt-chip', { hasText: 'Caixinha com data' }).count() === 1, 'caixinha com data na lista');
  await novaMeta('Despesa do ano');
  ok(await dlg().locator('.anuais-modelos button').count() > 5, 'modelos das despesas do ano');
  await dlg().locator('.anuais-modelos').getByRole('button', { name: 'IPVA', exact: true }).click(); await espera();
  await dlg().getByLabel('Valor estimado').fill('1.800,00'); await dlg().getByLabel('Como vai pagar').selectOption('1'); await dlg().getByLabel('Dia do vencimento (opcional)').fill('20');
  await dlg().getByRole('button', { name: 'Incluir' }).click(); await espera();
  ok(await item('IPVA').locator('.mt-chip', { hasText: 'Despesa do ano' }).count() === 1, 'despesa do ano na lista');
  await novaMeta('Desafio');
  ok(await dlg().getByRole('radio', { name: /Mês sem delivery/ }).count() === 1 && await dlg().getByRole('radio', { name: /Desafio das 52 semanas/ }).count() === 1, 'desafios para escolher, com as 52 semanas');
  await dlg().getByRole('radio', { name: /Mês sem delivery/ }).check(); await dlg().getByRole('button', { name: 'Continuar' }).click(); await espera();
  await dlg().getByRole('button', { name: 'Começar' }).click(); await espera();
  ok(await item('Mês sem delivery').locator('.mt-chip', { hasText: 'Desafio' }).count() === 1, 'desafio atual na lista');
  await novaMeta('Desafio');
  ok(await dlg().getByText(/É um por vez/).isVisible(), 'um desafio curto por vez');
  await dlg().getByRole('radio', { name: /Desafio das 52 semanas/ }).check(); await dlg().getByRole('button', { name: 'Continuar' }).click(); await espera();
  await dlg().getByLabel('Data de início').fill('2026-12-28'); await dlg().getByRole('button', { name: 'Salvar' }).click(); await espera();
  ok(await item('Desafio das 52 semanas').count() === 1, '52 semanas na lista');
  await novaMeta('Projeto de vida');
  await dlg().getByRole('button', { name: 'Casamento', exact: true }).click(); await dlg().getByLabel('Data do casamento').fill(daqui(12)); await dlg().getByLabel('Quantos convidados').fill('100');
  await dlg().getByText(/Guarde\s+R\$/).waitFor(); await dlg().getByRole('button', { name: 'Criar meta' }).click(); await espera();
  ok(await item('Casamento').locator('.mt-chip', { hasText: 'Projeto: Casamento' }).count() === 1, 'projeto de vida na lista');
  // Ordem: do prazo mais perto ao mais longe, depois da reserva.
  const nomes = await main.locator('#metas-lista li.mt-item .mt-nome strong').allInnerTexts();
  ok(nomes[0] === 'Reserva de emergência' && nomes.indexOf('Mês sem delivery') < nomes.indexOf('Viagem') && nomes.indexOf('Viagem') < nomes.indexOf('Casamento'), 'ordem pelo prazo: ' + nomes.join(', '));
  await semLixo(); await largura('lista'); await foto('2-lista');

  // 3. Cada item abre o detalhe de sempre, na própria linha.
  ok(await item('Reserva de emergência').getByRole('button', { name: 'Ajustar a reserva' }).count() === 1, 'reserva: Ajustar a reserva');
  ok(await item('Viagem').locator('li.cofrinho').getByRole('button', { name: 'Retirar' }).count() + await item('Viagem').locator('li.cofrinho').getByRole('button', { name: 'Guardar', exact: true }).count() >= 1, 'caixinha: cartão com Guardar');
  for (const bt of ['Pagar com a caixinha', 'Criar conta a vencer', 'Editar IPVA']) ok(await item('IPVA').getByRole('button', { name: bt }).count() === 1, 'despesa do ano: ' + bt);
  ok(await item('Mês sem delivery').getByRole('button', { name: 'Encerrar o desafio' }).count() === 1 && await item('Mês sem delivery').locator('.des-dias li').count() === 30, 'desafio: andamento com os 30 dias');
  ok(await item('Desafio das 52 semanas').locator('.grade52 button').count() === 52, '52 semanas: a grade');
  ok(await item('Casamento').locator('summary', { hasText: 'Itens do projeto' }).count() === 1, 'projeto: itens do projeto');
  await item('Viagem').getByRole('button', { name: 'Fechar Viagem' }).click();
  ok(await item('Viagem').locator('.mt-detalhe').isHidden(), 'Fechar esconde o detalhe');
  await item('Viagem').getByRole('button', { name: 'Abrir Viagem' }).click();
  ok(await item('Viagem').locator('.mt-detalhe li.cofrinho').isVisible(), 'Abrir mostra o detalhe');
  // Ações da linha: Guardar na caixinha e na despesa do ano, marcar a semana.
  await item('Viagem').getByRole('button', { name: 'Guardar: Viagem' }).click(); await dlg().getByLabel('Valor guardado').fill('300'); await dlg().getByRole('button', { name: 'Guardar' }).click(); await espera();
  ok(/R\$\s300,00 de R\$\s1\.200,00/.test(await item('Viagem').locator('.mt-frase').innerText()), 'Guardar da linha soma na caixinha');
  await item('IPVA').getByRole('button', { name: 'Guardar: IPVA' }).click(); ok(await dlg().getByRole('heading', { name: 'Guardar para IPVA' }).isVisible(), 'Guardar da linha na despesa do ano'); await dlg().evaluate(x => x.close()); await espera();
  await item('Desafio das 52 semanas').getByRole('button', { name: /^Marcar a semana 1/ }).click(); await espera();
  ok(/1 de 52 semanas/.test(await item('Desafio das 52 semanas').locator('.mt-frase').innerText()), 'marcar a semana pela linha');
  // Parâmetro guardar (avisos da Visão geral e rota antiga de Despesas do ano) abre a janela certa.
  const idIpva = await p.evaluate(async () => { const { app } = await import('/js/app.js'); return app.state.anuais.list[0].id; });
  await ir('metas', { guardar: idIpva }); await p.waitForTimeout(200);
  ok(await dlg().getByRole('heading', { name: 'Guardar para IPVA' }).isVisible(), 'guardar=<despesa> abre Guardar'); await dlg().evaluate(x => x.close()); await espera();

  // 4. Modo Despesas do ano: a tela completa, sem o título dela.
  await chip('Despesas do ano').click(); await espera();
  ok(await chip('Despesas do ano').getAttribute('aria-current') === 'page', 'modo Despesas do ano');
  ok(await main.getByRole('button', { name: 'Nova despesa' }).count() === 1, 'Nova despesa');
  for (const t of ['Calendário dos próximos 12 meses', 'Como funciona a conta', 'O 13º salário ajuda']) ok(await main.getByText(t).count() >= 1, t);
  ok(await main.locator('label', { hasText: 'Contar também o mês do vencimento' }).locator('input[type=checkbox]').count() === 1, 'contar o mês do vencimento');
  await ir('metas', { modo: 'anuais', guardar: idIpva }); await p.waitForTimeout(200);
  ok(await dlg().getByRole('heading', { name: 'Guardar para IPVA' }).isVisible(), 'modo anuais com guardar'); await dlg().evaluate(x => x.close()); await espera();
  ok(await chip('Despesas do ano').getAttribute('aria-current') === 'page', 'continua no modo depois de abrir a janela');
  await semLixo(); await largura('anuais'); await foto('3-anuais');

  // 5. Modo Desafios e conquistas e as 52 semanas.
  await chip('Desafios e conquistas').click(); await espera();
  for (const t of ['Desafio em andamento', 'Conquistas', 'Desafio das 52 semanas']) ok(await main.locator('section h2', { hasText: t }).count() >= 1, t);
  ok(await main.getByRole('button', { name: 'O que conta como delivery' }).count() === 1, 'lista de delivery');
  await semLixo(); await largura('desafios'); await foto('4-desafios');
  await main.getByRole('button', { name: 'Abrir as 52 semanas' }).click(); await espera();
  ok(await p.evaluate(() => location.hash) === '#metas' && await main.getByRole('heading', { name: /Desafio das 52 semanas/ }).isVisible(), '52 semanas dentro de Reserva e metas');
  ok(await main.locator('.grade52 button').count() === 52 && await main.getByRole('button', { name: 'Configurar' }).count() === 1 && await main.getByRole('button', { name: 'Como funciona' }).count() === 1, 'grade, Configurar e Como funciona');
  await main.getByRole('button', { name: 'Como funciona' }).click(); await espera(); ok(await dlg().count() === 1, 'Como funciona das 52 semanas abre'); await dlg().evaluate(x => x.close()); await espera();
  await semLixo(); await largura('semanas'); await foto('5-semanas');
  await main.getByRole('button', { name: 'Voltar aos desafios' }).click(); await espera();
  ok(await chip('Desafios e conquistas').getAttribute('aria-current') === 'page', 'Voltar aos desafios');

  // 6. Para onde vai: Abrir as caixinhas leva ao modo Despesas do ano.
  await chip('Metas').click(); await espera();
  await main.locator('.gaveta.g-caixinhas').getByRole('button', { name: 'Abrir as caixinhas' }).click(); await espera();
  ok(await chip('Despesas do ano').getAttribute('aria-current') === 'page', 'Abrir as caixinhas vai ao modo Despesas do ano');

  // 7. As rotas antigas continuam.
  await vai('anuais'); ok(await main.locator('h1', { hasText: 'Despesas do ano' }).isVisible(), '#anuais continua');
  await vai('desafios'); ok(await main.locator('h1', { hasText: 'Desafios e conquistas' }).isVisible(), '#desafios continua');
  await ir('ferramentas', { ferramenta: 'semanas' }); ok(await main.locator('h1', { hasText: 'Desafio das 52 semanas' }).isVisible(), 'Ferramentas > 52 semanas continua');

  // 8. Sem a chave que abre tudo: um resumo só, os itens fechados (menos a reserva sem meta) e o Ver detalhes fechado.
  await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); for (const k of Object.keys(localStorage)) if (k.startsWith('gaveta-det-')) localStorage.removeItem(k); });
  // Uma caixinha que não foi aberta nesta visita (gravada direto no estado) começa fechada.
  await p.evaluate(async () => { const { app } = await import('/js/app.js'); app.state.goals.list.push({ id: 'cel', name: 'Celular novo', target: 200000, due: '2027-03-01', created: '2026-12-31', upd: '2026-12-31', deposits: [] }); app.salvar(); });
  await vai('visao'); await vai('metas');
  ok(await main.locator('.resumo-tela').count() === 1 && !await main.locator('details.ver-detalhes[data-det="metas"]').evaluate(d => d.open), 'tela resumida: um resumo e o Ver detalhes fechado');
  ok(await item('Celular novo').locator('.mt-detalhe').isHidden() && await item('Celular novo').getByRole('button', { name: 'Abrir Celular novo' }).isVisible(), 'item começa fechado');
  await largura('resumida'); await foto('6-resumida');

  await b.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); process.exit(1); });
