// Teste de interações da tela Declaração do IR: preciso declarar?, despesas achadas nos lançamentos (confirmar em grupo,
// descartar, buscar), simplificado x completo, documentos, prazo informado, lembretes e aviso da Visão geral. Data fixa em 10/02/2027.
// Uso: CHROME=/tmp/chromium node tests/fumaca-irpf.cjs /tmp/fotos-irpf   (CELULAR=1 para tela de celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '/tmp/fotos-irpf', PW = 'uma frase bem longa 1', cel = process.env.CELULAR ? '-cel' : '';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
const errs = [], ok = (c, m) => { if (!c) throw new Error('Falhou: ' + m); console.log('ok:', m); };
(async () => {
  fs.mkdirSync(shots, { recursive: true });
  const C = await import('../js/irpf-calc.js');
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, br = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' });
  const c = await br.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  await c.clock.setFixedTime(new Date('2027-02-10T12:00:00'));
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

  const aba = async n => { await main.getByRole('tab', { name: n }).click(); await espera(); };
  const soma = async k => (await main.locator('#irpf-soma-' + k + ' .num').innerText()).replace(/\s/g, ' ');
  const est = () => estado(async () => { const { app } = await import('/js/app.js'); return JSON.parse(JSON.stringify(app.state.irpf)); });

  // 1. Preciso declarar?
  await ir('irpf');
  ok(await main.getByText('Declaração de 2027, sobre o que aconteceu em 2026.').isVisible(), 'exercício 2027, ano-calendário 2026');
  ok(await main.getByText(/não envia nada à Receita e não substitui um contador/).isVisible(), 'aviso fixo: ajuda, não substitui contador');
  ok(await main.getByText('a confirmar', { exact: true }).first().isVisible(), 'limites de 2027 a confirmar');
  ok(await main.getByText(/Responda às 8 perguntas/).isVisible(), 'pede as respostas');
  await main.locator('#irpf-bens-nao').check(); await espera();
  ok(await main.getByText(/Falta|Responda/).first().isVisible(), 'uma resposta não basta');
  await main.locator('#irpf-trib-sim').check(); await espera();
  ok(await main.getByText('Você precisa declarar em 2027.').isVisible(), 'um sim basta');
  await shot('1-declarar');

  // 2. Despesas: candidatos dos lançamentos de 2026.
  // Os gastos de saúde e escola do exemplo ficam de fora (marcados como "Não é"), para a conta só ter os do teste.
  await estado(async () => { const { app } = await import('/js/app.js'); const C = await import('/js/irpf-calc.js'); for (const c of C.candidatos(app.state, 2026, {}).lista) app.state.irpf.confirmados[c.id] = 'nao'; const t = (id, date, desc, amount, cat) => ({ id, date, desc, amount, cat, account: 'Conta', fitid: '', importId: '', review: false, manual: true });
    app.state.tx.push(t('i-u1', '2026-01-10', 'UNIMED BH', -45000, 'saude'), t('i-u2', '2026-02-10', 'UNIMED BH', -45000, 'saude'), t('i-e1', '2026-02-05', 'Escola Pequeno Mundo', -200000, 'educacao'),
      t('i-f1', '2026-02-07', 'DROGASIL', -8000, 'saude'), t('i-p1', '2026-06-01', 'BRASILPREV PGBL', -500000, '_invest'), t('i-d1', '2026-04-01', 'Dentista Ana Souza', -60000, 'outros'), t('i-x1', '2026-04-02', 'Consultório Ana Paula', -60000, 'outros')); app.salvar(); });
  await aba('2. Despesas');
  const cands = main.locator('#irpf-cands');
  ok(await cands.getByText('UNIMED BH').count() === 2 && await cands.getByText('Escola Pequeno Mundo').isVisible() && await cands.getByText('BRASILPREV PGBL').isVisible(), 'achou saúde, escola e PGBL');
  ok(await cands.getByText('DROGASIL').count() === 0, 'farmácia não vira candidato');
  await main.locator('.irpf-fora summary').click();
  ok(await main.getByText(/Remédio de farmácia: \d+ gastos?/).isVisible(), 'explica o que ficou de fora');
  await main.getByRole('button', { name: /Confirmar os 3 de Despesas médicas/ }).click();
  await dlg().getByRole('button', { name: 'Confirmar todos' }).click(); await espera();
  ok(await soma('medica') === 'R$ 1.500,00', 'soma das médicas (plano e dentista): R$ 1.500,00');
  const linha = d => cands.locator('li', { hasText: d });
  ok(await linha('Escola Pequeno Mundo').locator('select').inputValue() === 'educacao', 'tipo sugerido pela escola');
  await linha('Escola Pequeno Mundo').getByRole('button', { name: 'É dedutível' }).click(); await espera();
  ok(await soma('educacao') === 'R$ 2.000,00', 'educação entra');
  await linha('BRASILPREV PGBL').getByRole('button', { name: 'Não é' }).click(); await espera();
  ok(await cands.getByText('BRASILPREV PGBL').count() === 0 && await soma('previdencia') === 'R$ 0,00', 'descartado sai da lista');
  await main.getByRole('searchbox', { name: 'Procurar nos gastos do ano' }).fill('consultório'); await main.getByRole('button', { name: 'Procurar' }).click(); await espera();
  await main.locator('.irpf-busca + ul li', { hasText: 'Consultório Ana Paula' }).getByRole('button', { name: 'Incluir' }).click(); await espera();
  ok(await soma('medica') === 'R$ 2.100,00', 'busca inclui um gasto que a Gaveta não achou');
  ok(await main.locator('#irpf-conf').getByText('Consultório Ana Paula').isVisible(), 'aparece em Já confirmados');
  await shot('2-despesas');

  // 3. Simplificado ou completo.
  await aba('3. Qual modelo?');
  await main.getByLabel('Rendimentos tributáveis do ano').fill('120.000,00'); await main.getByLabel(/INSS pago no ano/).fill('9.880,00');
  await main.getByLabel('Imposto retido na fonte').fill('20.000,00'); await main.getByLabel('Número de dependentes').fill('1');
  await main.getByRole('button', { name: 'Calcular' }).click(); await espera();
  const e = await est(), so = await estado(async () => { const { app } = await import('/js/app.js'); const C = await import('/js/irpf-calc.js'); return C.somas(app.state, 2027); });
  const conta = C.estimativa({ trib: 12000000, inss: 988000, retido: 2000000, dependentes: 1, deducoes: Object.fromEntries(Object.entries(so).map(([k, v]) => [k, v.entra])) }, 2027);
  ok(e.respostas.trib === 12000000 && e.respostas.dependentes === 1, 'respostas guardadas');
  ok(await main.getByText(new RegExp(`O modelo ${conta.melhor} sai`)).isVisible(), `frase com o melhor modelo (${conta.melhor})`);
  ok(await main.locator('.irpf-modelo.melhor').count() === 1 && await main.locator('.irpf-modelo').count() === 2, 'dois modelos lado a lado, um marcado');
  await shot('3-modelo');

  // 4. Visão geral em fevereiro: informes chegando.
  await ir('visao');
  ok(await main.getByText(/Os informes de rendimento chegam até 26\/02\/2027/).isVisible(), 'aviso na Visão geral');

  // 5. Documentos, o que já está pronto, prazo informado e lembretes.
  await ir('irpf'); await aba('4. Documentos');
  ok(await main.getByText(/até 26\/02\/2027 \(último dia útil de fevereiro\)/).isVisible(), 'prazo dos informes');
  await main.getByRole('checkbox', { name: /Informe da B3/ }).check(); await espera();
  ok(await main.getByText('1 de 10 documentos separados.').isVisible(), 'checklist conta os separados');
  ok(await main.getByRole('button', { name: 'Copiar a lista em texto' }).isVisible(), 'lista pronta para copiar');
  await main.getByRole('button', { name: 'Saiu o prazo? Informe aqui' }).click();
  await dlg().getByLabel('Começa em').fill('2027-03-16'); await dlg().getByLabel('Acaba em').fill('2027-05-31'); await dlg().getByRole('button', { name: 'Salvar' }).click(); await espera();
  ok(await main.getByText(/de 16\/03\/2027 a 31\/05\/2027/).isVisible(), 'prazo informado aparece');
  const ls = await estado(async () => { const { app } = await import('/js/app.js'); const C = await import('/js/irpf-calc.js'); return C.lembretes(app.state, '2027-02-10', '2027-12-31').map(l => l.tag); });
  ok(ls.join() === 'irpf-informes-2027,irpf-abre-2027,irpf-fim7-2027,irpf-fim-2027', 'lembretes: informes, abertura, 7 dias antes e fim');
  await shot('4-documentos');
  await main.getByRole('button', { name: 'Já entreguei a declaração' }).click(); await espera();
  ok(await main.getByText(/Os lembretes de 2027 pararam/).isVisible(), 'marcou entregue');
  const fim = await est();
  ok(Object.keys(fim).sort().join() === 'ano,confirmados,respostas' && fim.ano === 2027 && fim.confirmados['i-p1'] === 'nao' && fim.confirmados['i-x1'] === 'medica', 'estado mínimo: ano, confirmados e respostas');
  ok(await estado(async () => { const { app } = await import('/js/app.js'); const C = await import('/js/irpf-calc.js'); return C.lembretes(app.state, '2027-02-10', '2027-12-31').length; }) === 0, 'entregue para os lembretes');
  { // Tela enxuta: sem a chave que abre tudo, o resumo aparece no topo e o "Ver detalhes" começa fechado.
    const assert = require('assert'), vai = async t => { await p.evaluate(t => { location.hash = t; }, t); await p.waitForTimeout(500); };
    await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); for (const k of Object.keys(localStorage)) if (k.startsWith('gaveta-det-')) localStorage.removeItem(k); });
    await vai('legal'); await vai('irpf');
    await p.locator('main .resumo-tela').first().waitFor();
    assert.ok(/Precisa declarar\?/.test(await p.locator('main .resumo-tela').first().textContent()), 'o que fica no topo');
    assert.ok(await p.locator('main details.ver-detalhes').count() > 0, 'tem Ver detalhes'); assert.equal(await p.locator('main details.ver-detalhes[open]').count(), 0, 'Ver detalhes começa fechado');
    await p.evaluate(() => localStorage.setItem('gaveta-detalhes-abertos', '1')); await vai('legal'); await vai('irpf');
  }
  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); if (errs.length) console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); });
