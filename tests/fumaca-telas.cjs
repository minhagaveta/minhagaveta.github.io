// Teste de fumaça das telas resumidas (Relatório, Lançamentos, Importar, Centros, Carteira, Perfil, Segurança e dados, Contas a vencer):
// sem a chave 'gaveta-detalhes-abertos', cada tela abre com o resumo no topo e o "Ver detalhes" fechado; aberto, fica aberto ao voltar.
// Uso: CHROME=/tmp/chromium node tests/fumaca-telas.cjs [pasta-de-imagens|-]   (CELULAR=1 para tela de celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '', PW = 'uma frase bem longa 1';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2', ofx: 'text/plain', csv: 'text/csv', xlsx: 'application/octet-stream' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
const ok = (c, m) => { if (!c) throw new Error('Falhou: ' + m); console.log('ok:', m); };
(async () => {
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, br = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), errs = [];
  const c = await br.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on('pageerror', e => errs.push('pageerror: ' + e.message)); p.on('console', m => m.type() === 'error' && !/ERR_TUNNEL_CONNECTION_FAILED/.test(m.text()) && errs.push('console: ' + m.text()));
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' }));
  await p.addInitScript(() => { try { if (!sessionStorage.getItem('ja-iniciou')) { sessionStorage.setItem('ja-iniciou', '1'); localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); localStorage.setItem('gaveta-visao-mais', '1'); localStorage.setItem('gaveta-detalhes-abertos', '1'); localStorage.setItem('gaveta-sem-redirecionar', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); } } catch {} });
  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const c of await p.locator('form input[type=checkbox]').all()) await c.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor();
  await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
  const main = p.locator('main'), ir = async t => { await p.evaluate(t => { location.hash = t; }, t); await p.waitForTimeout(450); };
  const foto = async n => { if (shots) await p.screenshot({ path: path.join(shots, n + (process.env.CELULAR ? '-cel' : '') + '.png'), fullPage: true }); };

  // Duas contas a vencer, para Contas a vencer ter o que resumir.
  await ir('contas');
  for (const [n, d, v] of [['Conta de luz', new Date(Date.now() + 2 * 864e5).getDate(), '230,00'], ['Internet', 20, '99,90']]) {
    await main.getByRole('button', { name: 'Nova conta' }).first().click(); const dlg = p.locator('dialog[open]');
    await dlg.getByLabel('Nome').fill(n); await dlg.getByLabel('Dia do vencimento').fill(String(d)); await dlg.getByLabel('Valor (opcional)').fill(v); await dlg.getByRole('button', { name: 'Incluir' }).click(); await p.waitForTimeout(300);
  }

  // Sem a chave dos testes: cada "Ver detalhes" começa fechado.
  // As telas visitadas com a chave dos testes guardaram 'aberto' em gaveta-det-*: limpa também, para valer o começo fechado.
  await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); for (const k of Object.keys(localStorage)) if (k.startsWith('gaveta-det-')) localStorage.removeItem(k); });
  const telas = [['relatorio', 'Saldo de um mês típico', 'Gasto médio por centro de custo'], ['lancamentos', /Sobrou em|Faltou em/, null], ['centros', /Total de gastos em/, 'Regras aprendidas'], ['carteira', 'Total investido', 'Composição'],
    ['perfil', 'Seu perfil do investidor', 'Como chegamos aqui'], ['conta', 'Cópia de segurança', 'Acesso'], ['contas', /Vence nos próximos 7 dias|Atrasadas e as que vencem/, null], ['importar', null, 'Extrato do banco']];
  for (const [t, rot, escondido] of telas) {
    await ir('visao'); await ir(t);
    const resumo = main.locator('.resumo-tela');
    if (process.env.DEPURA) console.log(t, await resumo.allInnerTexts());
    if (rot) ok(await resumo.count() === 1 && await resumo.locator('.resumo-rot').textContent().then(x => typeof rot === 'string' ? x === rot : rot.test(x)), `${t}: resumo no topo`);
    else ok(await resumo.count() === 0, `${t}: sem resumo (a tela é o formulário)`);
    const dets = main.locator('details.ver-detalhes'); ok(await dets.count() >= 1, `${t}: tem "Ver detalhes"`);
    ok((await dets.evaluateAll(ds => ds.map(d => d.open))).every(x => !x), `${t}: "Ver detalhes" começa fechado`);
    if (escondido) ok(!await main.getByRole('heading', { name: escondido }).first().isVisible(), `${t}: "${escondido}" fica recolhido`);
    await foto('telas-' + t);
  }
  // Lançamentos: só os primeiros à vista; o resto dentro do "Ver detalhes".
  await ir('visao'); await ir('lancamentos');
  const fora = await main.locator('section.dia-grupo:not(details section) tbody tr').count(), dentro = await main.locator('details.ver-detalhes tbody tr').count();
  ok(fora >= 1 && fora < 15 && dentro > 0, `lançamentos: ${fora} à vista e ${dentro} recolhidos`);
  await p.locator('#busca').fill('a'); await p.waitForTimeout(300);
  ok(await main.locator('details.ver-detalhes').count() === 0, 'lançamentos: com busca, a lista aparece inteira');
  await p.locator('#busca').fill(''); await p.waitForTimeout(300);
  // Aberto uma vez, fica aberto ao voltar à tela (guardado por tela neste aparelho).
  await ir('carteira'); await main.locator('details[data-det="carteira"] > summary').click(); await p.waitForTimeout(200);
  await ir('visao'); await ir('carteira');
  ok(await main.locator('details[data-det="carteira"]').evaluate(d => d.open), 'carteira: "Ver detalhes" aberto continua aberto');
  ok(await main.getByRole('heading', { name: 'Composição' }).isVisible(), 'carteira: composição à vista depois de abrir');
  ok(await main.locator('.legal-aviso').count() === 1, 'carteira: aviso de investimento continua à vista');

  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); process.exit(1); });
