// Teste de interações da tela Dinheiro esquecido: 3 perguntas, lista do perfil (só a nota do estado), links só oficiais,
// abono pelo mês de nascimento, Não tinha nada, Achei, Já recebi com lançamento em Receita sem duplicar, Voltar a conferir,
// vencimento próprio e datas "a confirmar" dos lotes do IR. Data fixa em 10/02/2027.
// Uso: CHROME=/tmp/chromium node tests/fumaca-esquecido.cjs /tmp/fotos-esquecido   (CELULAR=1 para tela de celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '/tmp/fotos-esquecido', PW = 'uma frase bem longa 1', cel = process.env.CELULAR ? '-cel' : '';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
const errs = [], ok = (c, m) => { if (!c) throw new Error('Falhou: ' + m); console.log('ok:', m); };
(async () => {
  fs.mkdirSync(shots, { recursive: true });
  const C = await import('../js/esquecido-calc.js');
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
  const item = id => main.locator('#esq-' + id);
  const abre = async id => { const d = item(id).locator(':scope > details'); if (!await d.evaluate(x => x.open)) await d.locator(':scope > summary').click(); await p.waitForTimeout(100); };
  const secao = nome => main.locator('section.folha', { has: p.locator('h2', { hasText: nome }) });

  // 1. Primeira vez: convite, alerta de golpe e as 3 perguntas.
  await ir('esquecido');
  ok(await main.getByText('Tem dinheiro seu parado por aí?').isVisible(), 'tela de entrada');
  ok(await main.getByText(C.ALERTA, { exact: false }).first().isVisible(), 'alerta fixo de golpe');
  await main.getByLabel('Em que estado você mora?').selectOption('SP');
  await main.getByLabel('Mês em que você nasceu').selectOption({ label: 'Fevereiro' });
  await main.getByRole('checkbox', { name: /antes de 1988/ }).check();
  await shot('1-perguntas');
  await main.getByRole('button', { name: 'Mostrar minha lista' }).click(); await espera();

  // 2. Lista do perfil.
  ok(await item('nota-sp').isVisible() && await item('nota-rs').count() === 0 && await item('nota-mg').count() === 0, 'só a nota fiscal de SP');
  ok(await item('pis-antigo').isVisible(), 'PIS antigo para quem marcou');
  ok(await secao('Agora é a época').locator('#esq-abono').count() === 1, 'abono em Agora (consulta abriu em 05/02)');
  ok(await secao('Mais tarde').locator('#esq-vales').count() === 1, 'vales ficam para dezembro');
  const hrefs = await main.locator('.esq-lista a[href]').evaluateAll(as => as.map(a => [a.href, a.target, a.rel]));
  const ruins = hrefs.filter(([h, t, r]) => !(C.urlPermitida(h) && t === '_blank' && r.includes('noopener'))); if (ruins.length) console.log(ruins);
  ok(hrefs.length >= 8 && hrefs.every(([h, t, r]) => C.urlPermitida(h) && t === '_blank' && r.includes('noopener')), `todos os ${hrefs.length} links são oficiais, em nova aba`);
  await abre('abono');
  ok(await item('abono').getByText(/Seu pagamento: 15\/03\/2027/).isVisible(), 'pagamento pelo mês de nascimento (fevereiro)');
  ok(await item('abono').locator('.esq-cal li.meu', { hasText: 'Fevereiro' }).count() === 1, 'calendário marca o mês da pessoa');
  await shot('2-lista');

  // 3. Não tinha nada.
  await item('svr').getByRole('button', { name: 'Não tinha nada' }).click(); await espera();
  ok(await secao('Feito').locator('#esq-svr').count() === 1, 'Valores a Receber vai para Feito');

  // 4. Achei e Já recebi, com lançamento em Receita, sem duplicar.
  await item('abono').getByRole('button', { name: 'Achei' }).click();
  await dlg().getByLabel('Valor que apareceu (opcional)').fill('1.743,00'); await dlg().getByRole('button', { name: 'Anotar' }).click(); await espera();
  ok(await item('abono').getByText('Achei R$ 1.743,00').isVisible(), 'chip Achei com valor');
  ok(await main.getByText(/Você achou R\$\s1\.743,00/).isVisible(), 'resumo mostra o achado a receber');
  await item('abono').getByRole('button', { name: 'Já recebi' }).click();
  ok(await dlg().getByLabel('Valor recebido').inputValue() === '1.743,00', 'valor do Achei preenchido');
  ok(await dlg().getByRole('radio', { name: /Lançar a entrada agora/ }).isChecked(), 'lançar vem marcado sem nada parecido');
  await shot('3-recebi', false);
  await dlg().getByRole('button', { name: 'Registrar' }).click(); await espera();
  ok(await main.getByText('Você recuperou R$ 1.743,00 em 2027.').isVisible(), 'total recuperado no ano');
  const conta = () => estado(async () => { const { app } = await import('/js/app.js'); return app.state.tx.filter(t => t.amount === 174300 && t.cat === '_receita').length; });
  ok(await conta() === 1, 'uma entrada em Receita');
  await item('abono').getByRole('button', { name: 'Corrigir valor' }).click();
  ok(await dlg().getByText(/será atualizada/).isVisible(), 'corrigir avisa que atualiza a mesma entrada');
  await dlg().getByRole('button', { name: 'Registrar' }).click(); await espera();
  ok(await conta() === 1, 'Já recebi de novo não duplica');
  await item('abono').getByRole('button', { name: 'Voltar a conferir' }).click();
  await dlg().getByRole('button', { name: 'Voltar a conferir' }).click(); await espera();
  ok(await conta() === 0, 'voltar a conferir tira a entrada criada pelo app');
  await p.locator('#toast button', { hasText: 'Desfazer' }).click(); await espera();
  ok(await conta() === 1 && await item('abono').getByText('Recebido R$ 1.743,00').isVisible(), 'Desfazer devolve a entrada e a marcação');

  // 5. Barreira: entrada parecida no extrato é oferecida para ligar.
  await estado(async () => { const { app } = await import('/js/app.js'); app.state.tx.push({ id: 'rest', date: '2027-02-08', desc: 'CREDITO RESTITUICAO IRPF', amount: 52000, cat: '_receita', account: 'Conta', fitid: '', importId: 'x', review: false, manual: false }); app.salvar(); });
  await abre('ir'); await item('ir').getByRole('button', { name: 'Já recebi' }).click();
  await dlg().getByLabel('Valor recebido').fill('520,00'); await dlg().getByLabel('Data em que caiu').fill('2027-02-08'); await espera();
  ok(await dlg().getByRole('radio', { name: /Já está nos lançamentos: 08\/02\/2027 CREDITO RESTITUICAO IRPF/ }).isChecked(), 'liga ao lançamento do extrato');
  await dlg().getByRole('button', { name: 'Registrar' }).click(); await espera();
  ok(await estado(async () => { const { app } = await import('/js/app.js'); return app.state.tx.filter(t => t.amount === 52000).length === 1 && app.state.esquecido.anos['2027'].ir.txId === 'rest'; }), 'não lançou de novo');

  // 6. Datas "a confirmar" do IR e vencimento próprio.
  await item('ir').getByRole('button', { name: 'Voltar a conferir' }).click(); await espera();
  await abre('ir');
  ok(await item('ir').getByText('a confirmar', { exact: true }).isVisible(), 'lotes de 2027 a confirmar');
  await item('ir').getByRole('button', { name: 'Informar as datas oficiais dos lotes' }).click();
  await dlg().getByLabel('1º lote').fill('2027-05-29'); await dlg().getByRole('button', { name: 'Salvar datas' }).click(); await espera();
  await abre('ir');
  ok(await item('ir').getByText(/Lotes de 2027: 29\/05\/2027/).isVisible() && await item('ir').getByText('Datas informadas por você.').isVisible(), 'datas informadas aparecem');
  await abre('pontos'); await item('pontos').getByRole('button', { name: 'Anotar um vencimento' }).click();
  await dlg().getByLabel('O que vence').fill('Pontos do cartão'); await dlg().getByLabel('Vence em').fill('2027-02-17'); await dlg().getByRole('button', { name: 'Incluir' }).click(); await espera();
  ok(await main.locator('#esq-venc').getByText('Pontos do cartão').isVisible(), 'vencimento anotado');
  const ls = await estado(async () => { const { app } = await import('/js/app.js'); const C = await import('/js/esquecido-calc.js'); return C.lembretes(app.state, '2027-02-10', '2027-12-31').map(l => l.tag); });
  ok(ls.includes('esquecido-ir-lote-2027-05-29') && ls.some(t => t.includes('venc-')), 'lembretes prontos para o aviso do aparelho');
  await shot('4-final');

  // 7. Aviso na Visão geral (vencimento em 7 dias).
  await ir('visao');
  ok(await main.getByText('Pontos do cartão vence em 7 dias.').isVisible(), 'aviso na Visão geral');
  { // Tela enxuta: sem a chave que abre tudo, o resumo aparece no topo e o "Ver detalhes" começa fechado.
    const assert = require('assert'), vai = async t => { await p.evaluate(t => { location.hash = t; }, t); await p.waitForTimeout(500); };
    await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); for (const k of Object.keys(localStorage)) if (k.startsWith('gaveta-det-')) localStorage.removeItem(k); });
    await vai('legal'); await vai('esquecido');
    await p.locator('main .resumo-tela').first().waitFor();
    assert.ok(/Falta conferir agora/.test(await p.locator('main .resumo-tela').first().textContent()), 'o que fica no topo');
    assert.ok(await p.locator('main details.ver-detalhes').count() > 0, 'tem Ver detalhes'); assert.equal(await p.locator('main details.ver-detalhes[open]').count(), 0, 'Ver detalhes começa fechado');
    await p.evaluate(() => localStorage.setItem('gaveta-detalhes-abertos', '1')); await vai('legal'); await vai('esquecido');
  }
  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); if (errs.length) console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); });
