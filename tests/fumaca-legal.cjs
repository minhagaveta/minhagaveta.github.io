// Fumaça do módulo legal: páginas públicas (sem login, sem erro e sem violação de CSP), tela Privacidade e termos com o aceite,
// aviso na Visão geral, avisos de rodapé nas telas de investimento e a exclusão de conta com confirmação forte.
// Uso: CHROME=/tmp/chromium node tests/fumaca-legal.cjs [pasta-de-imagens|-]   (CELULAR=1 para tela de celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '', PW = 'uma frase bem longa 1';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2', ofx: 'text/plain', csv: 'text/csv', xlsx: 'application/octet-stream' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, accept' };
const quote = tk => ({ results: [{ symbol: tk, shortName: tk, currency: 'BRL', regularMarketPrice: 37.85, regularMarketChange: 0.5, regularMarketChangePercent: 1.3, regularMarketTime: new Date(Date.now() - 20 * 60000).toISOString() }] });
const ts = Math.floor(Date.now() / 1000) - 120;
const AWESOME = { USDBRL: { code: 'USD', bid: '5.60', pctChange: '0.5', varBid: '0.03', high: '5.62', low: '5.55', timestamp: String(ts) }, EURBRL: { code: 'EUR', bid: '6.10', pctChange: '-0.2', varBid: '-0.01', high: '6.15', low: '6.08', timestamp: String(ts) } };
const GECKO = { bitcoin: { brl: 512345.67, brl_24h_change: -2.3, last_updated_at: ts }, ethereum: { brl: 19876.5, brl_24h_change: 1.1, last_updated_at: ts } };
const ok = (c, m) => { assert.ok(c, m); console.log('  ok', m); };

(async () => {
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, br = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), errs = [];
  const c = await br.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  const tam = process.env.CELULAR ? 'cel' : 'pc', foto = async n => shots && p.screenshot({ path: path.join(shots, `${tam}-${n}.png`), fullPage: true });
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !(/Failed to load resource/.test(m.text()) && /api\.bcb\.gov\.br/.test(m.location()?.url || ''))) errs.push('console: ' + m.text()); });
  // Qualquer violação de CSP vira erro (o registro roda antes da página, fora da CSP dela).
  await p.addInitScript(() => { document.addEventListener('securitypolicyviolation', e => console.error('CSP: ' + e.violatedDirective + ' ' + e.blockedURI)); try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); localStorage.setItem('gaveta-detalhes-abertos', '1'); localStorage.setItem('gaveta-sem-redirecionar', '1'); } catch {} });
  await p.route('https://brapi.dev/**', r => r.request().method() === 'OPTIONS' ? r.fulfill({ status: 204, headers: { ...CORS, 'access-control-allow-methods': 'GET' } }) : r.fulfill({ headers: CORS, contentType: 'application/json', body: JSON.stringify(quote(decodeURIComponent(new URL(r.request().url()).pathname.split('/quote/')[1]))) }));
  await p.route('https://economia.awesomeapi.com.br/**', r => r.fulfill({ headers: CORS, contentType: 'application/json', body: JSON.stringify(AWESOME) }));
  await p.route('https://api.coingecko.com/**', r => r.fulfill({ headers: CORS, contentType: 'application/json', body: JSON.stringify(GECKO) }));
  await p.route('https://api.bcb.gov.br/**', r => r.abort('internetdisconnected'));
  await p.route('https://olinda.bcb.gov.br/**', r => r.fulfill({ headers: CORS, contentType: 'application/json', body: JSON.stringify({ value: [{ cotacaoCompra: 5.59, cotacaoVenda: 5.5906, dataHoraCotacao: new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10) + ' 13:04:29.947', tipoBoletim: 'Fechamento' }] }) })); // PTAX (Banco Central)
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));

  // 1. Páginas públicas, sem login.
  for (const n of ['privacidade', 'termos']) {
    await p.goto(url + n + '.html'); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(200);
    ok(await p.locator('h1').count() === 1 && /Versão 1\.6, em vigor desde 31\/12\/2026/.test(await p.locator('.versao').innerText()), `${n}: título e versão`);
    const fontes = await p.evaluate(() => [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family.replace(/"/g, '')));
    ok(fontes.includes('Fraunces') && fontes.includes('Manrope'), `${n}: fontes locais carregadas`);
    const itens = await p.locator('.sumario a').count(); ok(itens >= 12, `${n}: sumário com ${itens} itens`);
    await p.locator('.sumario a').nth(2).click(); await p.waitForTimeout(150); ok((await p.evaluate(() => location.hash)).length > 1, `${n}: link do sumário leva à seção`);
    ok(await p.locator('mark.preencher').count() === 0 && /gaveta\.financeira@gmail\.com/.test(await p.locator('body').innerText()), `${n}: dados do responsável preenchidos`);
    await foto(n);
  }

  // 2. Conta local com dados fictícios.
  await p.goto(url);
  // A tela de entrada pode abrir com a apresentação da Gaveta: o botão Criar conta dela leva ao formulário.
  const aba = p.getByRole('tab', { name: 'Criar conta' }), apr = p.locator('.apr-criar');
  await Promise.race([aba.waitFor(), apr.waitFor()]); if (await apr.isVisible().catch(() => false)) { await apr.click(); await p.waitForTimeout(400); }
  if (await aba.getAttribute('aria-selected') !== 'true') await aba.click();
  await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW);
  for (const cb of await p.locator('form input[type=checkbox]').all()) await cb.check();
  await p.locator('form button.pri', { hasText: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor(); await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
  const main = p.locator('main'), ir = async h => { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(600); }, texto = () => main.innerText();
  const legal = () => p.evaluate(async () => JSON.parse(JSON.stringify((await import('/js/app.js')).app.state.legal)));
  const lixo = async () => { const t = await texto(); assert.ok(!/undefined|NaN|\[object/.test(t), 'sem lixo na tela: ' + (t.match(/.{0,40}(undefined|NaN|\[object).{0,40}/) || [''])[0]); };

  // 3. Sem aceite registrado: aviso na Visão geral leva à tela legal.
  const jaAceito = await legal();
  await ir('visao');
  if (!jaAceito) {
    await main.getByText(/Leia o resumo da Política de Privacidade/).waitFor(); ok(true, 'aviso de aceite na Visão geral');
    await main.getByRole('button', { name: 'Ler o resumo' }).click(); await p.waitForTimeout(500);
  } else { ok(true, 'conta nova já registra o aceite (app.js chama registrarAceite)'); await ir('legal'); }
  await main.getByRole('heading', { name: 'Privacidade e termos', level: 1 }).waitFor();
  ok((await main.locator('.legal-resumo li').count()) >= 6, 'resumo com pelo menos 6 pontos');
  ok(await main.getByRole('link', { name: 'Política de Privacidade' }).first().getAttribute('href') === 'privacidade.html', 'link para a política');
  ok(await main.getByRole('link', { name: 'Termos de uso' }).first().getAttribute('href') === 'termos.html', 'link para os termos');
  await lixo(); await foto('legal-antes');
  if (!jaAceito) {
    await main.getByRole('button', { name: 'Aceitar a versão 1.6' }).click(); await p.waitForTimeout(200);
    ok(await legal() === null, 'sem marcar as caixas, nada é gravado');
    for (const cb of await main.locator('form input[type=checkbox]').all()) await cb.check();
    await main.getByRole('button', { name: 'Aceitar a versão 1.6' }).click(); await main.getByText(/Você aceitou a versão 1\.6 em/).waitFor();
    const l = await legal(); ok(l && l.versao === '1.6' && /^\d{4}-\d{2}-\d{2}$/.test(l.aceito), 'aceite gravado no cofre: ' + JSON.stringify(l));
    await foto('legal-aceito');
    await ir('visao'); ok(!(await texto()).includes('Leia o resumo da Política de Privacidade'), 'aviso some depois do aceite');
  }
  // Versão antiga aceita: o aviso volta com "Ver as mudanças".
  await p.evaluate(async () => { const { app } = await import('/js/app.js'); app.state.legal = { aceito: '2026-01-01', versao: '0.9' }; app.salvar(); });
  await ir('visao'); await main.getByText(/mudaram \(versão 1\.6\)/).waitFor(); ok(true, 'aviso de versão nova');
  await main.getByRole('button', { name: 'Ver as mudanças' }).click(); await main.getByText('O que mudou').waitFor(); await main.getByText(/Versão 1\.6, de 31\/12\/2026/).waitFor(); ok(true, 'lista das mudanças');
  for (const cb of await main.locator('form input[type=checkbox]').all()) await cb.check();
  await main.getByRole('button', { name: 'Aceitar a versão 1.6' }).click(); await main.getByText(/Você aceitou a versão 1\.6 em/).waitFor();
  ok((await legal()).versao === '1.6', 'aceite atualizado');
  { // Tela enxuta: sem a chave que abre tudo, o resumo aparece no topo e o "Ver detalhes" começa fechado.
    const assert = require('assert'), vai = async t => { await p.evaluate(t => { location.hash = t; }, t); await p.waitForTimeout(500); };
    await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); for (const k of Object.keys(localStorage)) if (k.startsWith('gaveta-det-')) localStorage.removeItem(k); });
    await vai('glossario'); await vai('legal');
    await p.locator('main .resumo-tela').first().waitFor();
    assert.ok(/Versão 1\.6 aceita/.test(await p.locator('main .resumo-tela').first().textContent()), 'o que fica no topo');
    assert.ok(await p.locator('main details.ver-detalhes').count() > 0, 'tem Ver detalhes'); assert.equal(await p.locator('main details.ver-detalhes[open]').count(), 0, 'Ver detalhes começa fechado');
    await p.evaluate(() => localStorage.setItem('gaveta-detalhes-abertos', '1')); await vai('glossario'); await vai('legal');
  }
  // Na Ferramentas, o cartão da tela.
  await ir('ferramentas'); ok((await texto()).includes('Privacidade e termos'), 'cartão em Ferramentas');

  // 4. Avisos de rodapé nas telas de investimento (sem duplicar).
  const EDU = 'Conteúdo educativo, não é recomendação de investimento.';
  const telas = [['cotacoes', EDU], ['proventos', EDU], ['rendafixa', EDU], ['metas', EDU], ['independencia', EDU], ['imovel', EDU], ['carteira', EDU], ['perfil', EDU], ['clt', 'não substitui o cálculo da empresa nem de um contador']];
  for (const [t, frase] of telas) {
    await ir(t); if (t === 'cotacoes') await main.getByText(/Cotações de brapi\.dev com atraso de pelo menos 15 minutos/).waitFor();
    const tx = await texto(), n = tx.split(frase).length - 1;
    ok(n >= 1, `${t}: aviso presente`); await lixo(); await foto('tela-' + t);
    if (t === 'cotacoes') { const rod = await main.locator('.legal-fonte').last().innerText(); console.log('   rodapé:', rod);
      await main.getByRole('button', { name: 'Ver PETR4' }).click(); await main.getByText('R$ 37,85').first().waitFor(); await p.waitForTimeout(300);
      const rod2 = await main.locator('.legal-fonte').last().innerText(); console.log('   rodapé do ativo:', rod2); ok(/cotação (às|de) [\d/: às]+ \(horário de Brasília\)/.test(rod2), 'cotações: horário da cotação'); await foto('tela-cotacoes-petr4'); await ir('cotacoes'); ok(tx.includes('Powered by CoinGecko') && tx.includes('AwesomeAPI'), 'cotações: fontes citadas'); ok(tx.includes('Não é tempo real.'), 'cotações: não é tempo real'); }
    if (['cotacoes', 'rendafixa', 'proventos', 'imovel', 'carteira', 'perfil'].includes(t)) ok(n === 1 || t === 'imovel', `${t}: aviso uma vez só (${n})`);
  }
  await ir('perfil'); await main.locator('.legal-aviso a').first().click(); await p.waitForTimeout(500);
  ok(await p.evaluate(() => location.hash) === '#legal', 'link "Por que este aviso" abre a tela legal');

  // 5. Segurança e dados: aviso da senha, links e exclusão com confirmação forte.
  await ir('conta');
  ok(/ninguém consegue recuperar os seus dados/.test(await texto()), 'aviso de senha e chave');
  ok(await main.getByRole('link', { name: 'Termos de uso' }).count() === 1 && await main.getByRole('link', { name: 'Política de Privacidade' }).count() === 1, 'links em Segurança e dados');
  ok(/aceitos em \d{2}\/\d{2}\/\d{4}/.test(await texto()), 'versão aceita em Segurança e dados');
  await foto('conta');
  { const volta = await p.evaluate(() => location.hash); await ir('sobre'); ok((await texto()).includes('Criada e mantida por Victor Rodrigues Heringer Ferreira'), 'tela Sobre mostra o criador'); await foto('sobre'); await ir(volta.slice(1)); }
  await main.getByRole('button', { name: 'Excluir conta' }).click(); const dlg = p.locator('dialog[open]');
  await dlg.getByRole('checkbox').check(); await dlg.getByLabel('Para confirmar, digite APAGAR').fill('apagar'); await dlg.getByLabel('Senha atual').fill(PW);
  await dlg.getByRole('button', { name: 'Excluir conta' }).click(); await dlg.getByText('Digite APAGAR, em letras maiúsculas, para confirmar.').waitFor(); ok(true, 'recusa sem APAGAR');
  await foto('excluir');
  await dlg.getByLabel('Para confirmar, digite APAGAR').fill('APAGAR'); await dlg.getByLabel('Senha atual').fill('senha errada qualquer');
  await dlg.getByRole('button', { name: 'Excluir conta' }).click(); await p.waitForTimeout(1500);
  ok(await p.locator('dialog[open]').count() === 1, 'senha errada não exclui');
  await dlg.getByLabel('Senha atual').fill(PW); await dlg.getByRole('button', { name: 'Excluir conta' }).click();
  await p.getByRole('tab', { name: 'Criar conta' }).waitFor({ timeout: 15000 });
  const cofres = await p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('prumo.cofre.')).length); ok(cofres === 0, 'cofre local apagado');
  await p.waitForTimeout(200); ok(await p.evaluate(() => sessionStorage.getItem('gaveta.sessao') === null), 'excluir a conta apaga o pacote da sessão');

  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console nem violação de CSP.');
})().catch(e => { console.error(e); process.exit(1); });
