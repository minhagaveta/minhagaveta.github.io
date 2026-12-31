// Fumaça da navegação por áreas e da apresentação na entrada.
// Confere: apresentação (computador e celular), pular, "já tenho conta", lembrança no aparelho, caixas obrigatórias no cadastro,
// cada tela de entrada (hub) abre pelo menu ou pela barra de baixo, os cartões levam às telas, a migalha e o voltar do navegador voltam à hub,
// dados vivos com os dados fictícios, telas irmãs no computador e a faixa "Explore a Gaveta" na Visão geral.
// Uso: CHROME=/tmp/chromium [CELULAR=1] node tests/fumaca-hubs.cjs [pasta-de-imagens]
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), shots = process.argv[2] || '', cel = !!process.env.CELULAR, PW = 'uma frase bem longa 1';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
const ok = (c, m) => { assert.ok(c, m); console.log('  ok: ' + m); };
(async () => {
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, br = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), errs = [];
  const c = await br.newContext(cel ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on('pageerror', e => errs.push('pageerror: ' + e.message)); p.on('console', m => m.type() === 'error' && !/ERR_TUNNEL_CONNECTION_FAILED/.test(m.text()) && errs.push('console: ' + m.text()));
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' })); // moedas (Visão geral e Cotações) sem rede
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); localStorage.setItem('gaveta-detalhes-abertos', '1'); localStorage.setItem('gaveta-novidades-vistas', '2026-12-30'); } catch {} });
  const shot = async n => { if (shots) await p.screenshot({ path: path.join(shots, (cel ? 'cel-' : '') + n + '.png'), fullPage: true }); };
  const h1 = () => p.locator('main h1').first().innerText(), hash = () => p.evaluate(() => location.hash.slice(1)), espera = (ms = 350) => p.waitForTimeout(ms);
  const visivel = s => p.locator(s).first().isVisible();

  // 1. Apresentação na entrada (primeira vez neste aparelho).
  await p.goto(url); await espera(500);
  ok(await p.locator('.apr-slide').count() === 4, 'quatro telas de apresentação');
  ok(await p.getByRole('region', { name: 'Conheça a Gaveta' }).count() === 1 || await p.locator('section.apr[aria-label="Conheça a Gaveta"]').count() === 1, 'carrossel com nome');
  const atual = () => p.locator('.apr-ponto[aria-current=true]').getAttribute('aria-label');
  ok((await atual()).startsWith('Mostrar a tela 1'), 'começa na primeira tela');
  ok(await p.getByRole('button', { name: 'Tela anterior' }).isDisabled(), 'sem voltar na primeira tela');
  await p.getByRole('button', { name: 'Próxima tela' }).click(); await espera(450);
  ok((await atual()).startsWith('Mostrar a tela 2'), 'botão próxima avança');
  ok((await p.locator('.apr p[aria-live]').innerText()).includes('Tela 2 de 4'), 'aviso para leitor de tela');
  await p.keyboard.press('ArrowRight'); await espera(450); ok((await atual()).startsWith('Mostrar a tela 3'), 'seta do teclado avança');
  await p.locator('.apr-ponto').nth(3).click(); await espera(450); ok((await atual()).startsWith('Mostrar a tela 4') && await p.getByRole('button', { name: 'Próxima tela' }).isDisabled(), 'pontos levam à tela e a última não avança');
  ok(await p.locator('.apr-slide[aria-hidden=true]').count() === 3, 'telas escondidas ficam fora do leitor de tela');
  await shot('apresentacao');
  if (cel) {
    ok(await visivel('.apr-lado') && !await visivel('.acesso .quadro'), 'celular: apresentação em tela cheia, formulário escondido');
    await p.getByRole('button', { name: 'Pular' }).click(); await espera();
    ok(!await visivel('.apr-lado') && await p.getByRole('tab', { name: 'Entrar', selected: true }).isVisible(), 'pular leva ao formulário de entrar');
    ok(await p.evaluate(() => localStorage.getItem('gaveta-apresentacao-vista')) === '1', 'lembra que viu a apresentação');
    await p.reload(); await espera(500); ok(!await visivel('.apr-lado') && await p.getByRole('tab', { name: 'Entrar' }).isVisible(), 'quem já viu vai direto ao formulário');
    await p.getByRole('button', { name: 'Conheça a Gaveta' }).click(); await espera(); ok(await visivel('.apr-lado') && (await atual()).startsWith('Mostrar a tela 1'), 'Conheça a Gaveta reabre a apresentação');
    await p.getByRole('button', { name: 'Já tenho conta' }).click(); await espera(); ok(await p.getByRole('tab', { name: 'Entrar', selected: true }).isVisible(), 'Já tenho conta abre Entrar');
    await p.getByRole('button', { name: 'Conheça a Gaveta' }).click(); await espera(); await p.locator('.apr-criar').click(); await espera();
    ok(await p.getByRole('tab', { name: 'Criar conta', selected: true }).isVisible(), 'Criar conta da apresentação abre o cadastro');
  } else {
    ok(await visivel('.apr-lado') && await visivel('.acesso .quadro'), 'computador: apresentação e formulário lado a lado');
    ok(!await visivel('.apr-criar') && !await visivel('.apr-pular') && !await visivel('.conheca'), 'botões do celular escondidos no computador');
    await p.getByRole('tab', { name: 'Criar conta' }).click(); await espera();
    ok((await atual()).startsWith('Mostrar a tela 4'), 'trocar de aba não reinicia a apresentação');
  }

  // 2. Cadastro: as duas caixas são obrigatórias e têm os links.
  const aceite = p.locator('input[name=aceite]'), entendi = p.locator('input[name=entendi]');
  ok(await aceite.count() === 1 && await entendi.count() === 1, 'duas caixas no cadastro');
  ok(await p.locator('.aceites a[href="termos.html"][target=_blank]').count() === 1 && await p.locator('.aceites a[href="privacidade.html"][target=_blank]').count() === 1, 'links para os termos e a privacidade em outra aba');
  ok(await p.getByRole('checkbox', { name: /perder a senha e a chave de recuperação/ }).count() === 1, 'caixa de que ninguém recupera os dados');
  await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW);
  await p.getByRole('button', { name: 'Criar conta' }).click(); await espera();
  ok(await p.locator('.chave').count() === 0 && !(await aceite.evaluate(x => x.validity.valid)), 'sem as caixas, a conta não é criada');
  await aceite.check(); await p.getByRole('button', { name: 'Criar conta' }).click(); await espera();
  ok(await p.locator('.chave').count() === 0 && !(await entendi.evaluate(x => x.validity.valid)), 'com só uma caixa, também não');
  await entendi.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await espera(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
  ok(await h1() === 'Visão geral', 'conta criada e Visão geral aberta');

  // 3. Faixa "Explore a Gaveta" na Visão geral.
  const faixa = p.locator('main .explorar a.explorar-item');
  ok(await faixa.count() === 6, 'faixa com o Início e as quatro áreas');
  await faixa.filter({ hasText: 'Fechamento' }).click(); await espera(); ok(await hash() === 'fechamento', 'faixa abre o Fechamento');
  ok(await p.locator('main .grupo-aba').count() === 3, 'Fechamento com as abas Mês e ano, Nota e Relatório');
  await p.locator('main .grupo-aba', { hasText: 'Relatório' }).click(); await espera(); ok(await h1() === 'Relatório', 'aba abre o Relatório');
  ok(await p.locator('main .grupo-aba[aria-current=page]').innerText() === 'Relatório', 'aba atual marcada');
  ok(await p.locator('main .migalha').getAttribute('href') === '#visao', 'migalha do Relatório volta ao Início');
  await p.locator('main .migalha').click(); await espera(); ok(await h1() === 'Visão geral', 'migalha volta para a Visão geral');

  // 4. Cada área abre a sua tela de entrada; os cartões levam às telas; voltar volta à hub.
  const areas = [['hub-dinheiro', 'Dinheiro'], ['hub-planejar', 'Planejar'], ['hub-investir', 'Investir'], ['hub-renda', 'Renda e IR'], ['hub-conta', 'Ajuda e conta']];
  const abreArea = async ([id, nome]) => {
    if (!cel) await p.locator('#menu a.area', { hasText: nome }).click();
    else if (['Dinheiro', 'Planejar', 'Investir'].includes(nome)) await p.locator('nav.base a', { hasText: nome }).click();
    else { await p.locator('.bt-perfil').click(); await espera(250); await p.locator(`dialog.perfil-folha a[href="#${id}"]`).click(); }
    await espera(); assert.equal(await hash(), id, 'abriu ' + id);
  };
  const telasVistas = new Set();
  for (const a of areas) {
    await p.evaluate(() => { location.hash = 'visao'; }); await espera(250);
    await abreArea(a); ok(await h1() === a[1], `${a[1]}: tela de entrada pelo ${cel ? 'celular' : 'menu'}`);
    ok(await p.locator(cel ? 'nav.base a[aria-current=page], .bt-perfil[aria-current=page]' : '#menu a.area[aria-current=page]').count() === 1, `${a[1]}: área marcada`);
    ok(await p.locator('main .segmentos').count() === 0, `${a[1]}: sem abas de texto no topo`);
    const n = await p.locator('main a.hub-cartao').count(); ok(n >= (a[0] === 'hub-renda' ? 2 : 3), `${a[1]}: ${n} cartões`);
    ok(await p.locator('main a.hub-cartao svg.ilu').count() === n, `${a[1]}: cada cartão com a sua ilustração`);
    await shot(a[0]);
    for (let i = 0; i < n; i++) {
      const card = p.locator('main a.hub-cartao').nth(i), nome = await card.locator('.hub-nome').innerText(), alvo = (await card.getAttribute('href')).slice(1);
      await card.click(); await espera(300);
      assert.equal(await hash(), alvo, `${nome} abre #${alvo}`); assert.equal(await p.locator('main .migalha').getAttribute('href'), '#' + a[0], `${nome}: migalha volta para ${a[1]}`);
      assert.ok((await p.locator('main .migalha').innerText()).includes(a[1].split(' ')[0]), `${nome}: migalha com o nome da área`);
      telasVistas.add(alvo); for (const l of await p.locator('main .grupo-aba').all()) telasVistas.add((await l.getAttribute('href')).slice(1));
      await p.goBack(); await espera(300); assert.equal(await hash(), a[0], `${nome}: voltar do navegador volta para a hub`);
    }
    ok(true, `${a[1]}: os ${n} cartões abrem a tela e o voltar volta para a hub`);
  }
  ok(telasVistas.size >= 48, `${telasVistas.size} telas alcançadas pelos cartões e abas`);
  // A migalha também volta quando a tela foi aberta direto (pela busca, por exemplo).
  await p.evaluate(() => { location.hash = 'anuais'; }); await espera(); await p.locator('main .migalha').click(); await espera();
  ok(await hash() === 'hub-planejar', 'migalha de uma tela aberta direto abre a hub');
  // Cartão com parâmetro: Sair das dívidas abre a ferramenta certa.
  await p.locator('main a.hub-cartao', { hasText: 'Dívidas' }).click(); await espera(); ok((await p.locator('main').innerText()).includes('Bola de neve'), 'cartão Dívidas abre a ferramenta');
  ok(await p.locator('main .grupo-aba[aria-current=page]').innerText() === 'Sair das dívidas', 'aba Sair das dívidas marcada');
  await p.locator('main .grupo-aba', { hasText: 'Quem me deve' }).click(); await espera(); ok(await hash() === 'emprestimos', 'aba Quem me deve');

  // 5. Dados vivos com os dados fictícios.
  const vivo = async (hub, tela) => { await p.evaluate(h => { location.hash = h; }, hub); await espera(); return p.locator(`main a.hub-cartao[data-tela="${tela}"] .hub-vivo`).innerText().catch(() => ''); };
  ok(/lançamento/.test(await vivo('hub-dinheiro', 'lancamentos')), 'Lançamentos: ' + await vivo('hub-dinheiro', 'lancamentos'));
  ok(/Reserva cobre \d/.test(await vivo('hub-planejar', 'metas')), 'Reserva e caixinhas: ' + await vivo('hub-planejar', 'metas'));
  ok(/R\$\s[\d.]+ na carteira/.test(await vivo('hub-investir', 'carteira')), 'Carteira: ' + await vivo('hub-investir', 'carteira'));
  await p.evaluate(() => { location.hash = 'glossario'; }); await espera(); ok(await p.locator('main .grupo-aba').count() === 4 && await p.locator('main .grupo-aba[aria-current=page]').innerText() === 'Glossário', 'Glossário dentro de Ajuda, com 4 abas');

  // 6. Telas irmãs (computador): seletor compacto ao lado da migalha.
  if (!cel) {
    await p.evaluate(() => { location.hash = 'viagem'; }); await espera();
    const bt = p.locator('.irmas-bt'); ok(await bt.getAttribute('aria-expanded') === 'false', 'seletor de telas irmãs fechado');
    await bt.click(); ok(await p.locator('.irmas-lista').isVisible() && await p.locator('.irmas-lista a[aria-current=page]').innerText() === 'Viagem e carro', 'abre com a tela atual marcada');
    await p.keyboard.press('Escape'); ok(!await p.locator('.irmas-lista').isVisible(), 'Esc fecha o seletor');
    await bt.click(); await p.locator('.irmas-lista a', { hasText: 'Plano do mês' }).click(); await espera(); ok(await hash() === 'plano', 'seletor leva à tela irmã');
  } else ok(!await visivel('.irmas'), 'celular: sem o seletor, só voltar e título');

  // 7. Sair e voltar: quem já entrou vai direto ao formulário.
  await p.evaluate(async () => { const { app } = await import('/js/app.js'); await app.sair(); }); await espera(500);
  ok(await p.getByRole('tab', { name: 'Entrar' }).isVisible(), 'depois de sair, o formulário aparece');
  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); process.exit(1); });
