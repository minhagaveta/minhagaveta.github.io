// Teste de fumaça da tela Autônomo e MEI: primeira vez (o que serve para você), MEI (termômetro do limite, DAS, DASN, marcar entradas),
// carnê-leão (lançar o mês, escolha entre deduções e simplificado, números para o site oficial), salário seguro (meses, jeitos, colchão,
// dia de se pagar, plano do mês com a renda "segura") e a faixa do modo crise do Plano do mês.
// Uso: CHROME=/tmp/chromium node tests/fumaca-autonomo.cjs [pasta-das-fotos|-]   (CELULAR=1 para o tamanho de celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '', PW = 'uma frase bem longa 1';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
(async () => {
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, br = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), errs = [];
  const c = await br.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  await c.clock.setFixedTime(new Date('2027-01-15T10:00:00'));
  p.on('pageerror', e => errs.push('pageerror: ' + e.message)); p.on('console', m => m.type() === 'error' && !/ERR_TUNNEL_CONNECTION_FAILED|Failed to load resource/.test(m.text()) && errs.push('console: ' + m.text()));
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br|api\.coingecko\.com)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' }));
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); localStorage.setItem('gaveta-visao-mais', '1'); localStorage.setItem('gaveta-detalhes-abertos', '1'); localStorage.setItem('gaveta-sem-redirecionar', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); } catch {} });
  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const x of await p.locator('form input[type=checkbox]').all()) await x.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor();
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());

  const shot = async n => { if (shots) await p.screenshot({ path: path.join(shots, n + (process.env.CELULAR ? '-cel' : '') + '.png'), fullPage: true }); };
  const ok = (v, m) => { if (!v) throw new Error('Falhou: ' + m); console.log('ok: ' + m); };
  const dlg = () => p.locator('dialog[open]'), espera = () => p.waitForTimeout(350), ir = async t => { await p.evaluate(t => { location.hash = t; }, t); await p.waitForTimeout(500); };
  const estado = fn => p.evaluate(fn);
  const semRolagem = async n => ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `sem rolagem para o lado (${n})`);

  // Um ano de entradas que variam, com gastos da casa e do trabalho (lançamentos de verdade, não de exemplo)
  await estado(async () => {
    const { app } = await import('/js/app.js'), s = app.state, L = [300000, 420000, 250000, 500000, 380000, 310000, 220000, 450000, 290000, 360000, 400000, 330000];
    const t = (date, amount, cat, desc) => ({ id: crypto.randomUUID(), date, desc, amount, cat, account: 'Banco', fitid: '', importId: '', review: false, manual: true });
    L.forEach((v, i) => { const ym = `2026-${String(i + 1).padStart(2, '0')}`; s.tx.push(t(ym + '-10', v, '_receita', 'PIX RECEBIDO CLIENTE ANA'), t(ym + '-12', -30000, 'transporte', 'POSTO SHELL'), t(ym + '-05', -150000, 'moradia', 'ALUGUEL CASA'), t(ym + '-15', -40000, 'lazer', 'CINEMA')); });
    s.tx.push(t('2027-01-08', 280000, '_receita', 'PIX RECEBIDO CLIENTE ANA'), t('2027-01-09', 50000, '_receita', 'REEMBOLSO AMIGO'), t('2027-01-10', -60000, 'lazer', 'BAR'), t('2027-01-05', -150000, 'moradia', 'ALUGUEL CASA'));
    s.plan.method = 'r503020'; app.salvar();
  });

  await ir('autonomo');
  ok(await p.locator('main h1', { hasText: 'Autônomo e MEI' }).count() === 1, 'tela abre por location.hash');
  ok(await p.getByText('Trabalha por conta própria? A Gaveta ajuda com três coisas.').count() === 1, 'primeira vez explica as três partes');
  await p.getByRole('button', { name: 'Começar' }).click();
  await dlg().getByRole('checkbox', { name: /Sou MEI/ }).check(); await dlg().getByRole('checkbox', { name: /Recebo de pessoa física/ }).check(); await dlg().getByRole('checkbox', { name: /Minha renda muda todo mês/ }).check();
  await dlg().getByRole('button', { name: 'Continuar' }).click(); await p.waitForTimeout(600);
  ok(await dlg().getByRole('heading', { name: 'Seu MEI' }).count() === 1, 'pede os dados do MEI');
  ok(await dlg().getByRole('radio', { name: /R\$ 81 mil por ano \(vigente\)/ }).isChecked(), 'limite vigente de R$ 81 mil é o padrão');
  ok(await dlg().getByText(/R\$ 110 mil em 2027.*a confirmar/).count() === 1, 'R$ 110 mil da LC 238 marcado "a confirmar"');
  await dlg().getByLabel('Atividade').selectOption('servico'); await dlg().getByRole('button', { name: 'Salvar' }).click(); await espera();
  ok(await p.getByRole('tab', { name: 'MEI' }).getAttribute('aria-selected') === 'true' && await p.getByRole('tab', { name: 'Salário seguro' }).count() === 1 && await p.getByRole('tab', { name: 'Carnê-leão' }).count() === 1, 'abas Salário seguro | MEI | Carnê-leão');
  ok(await p.getByText(/Em 2027, você faturou R\$\s0,00 de R\$\s81\.000,00/).count() === 1, 'termômetro começa vazio');
  ok(await p.locator('#au-termometro[role=progressbar]').count() === 1, 'termômetro do limite');
  // Marcar as entradas
  const sel = p.locator('.au-entrada', { hasText: 'PIX RECEBIDO CLIENTE ANA' }).first().locator('select');
  await sel.selectOption('mei'); await espera();
  ok(await p.getByText(/Marcado como MEI/).count() === 1, 'marca a entrada como MEI');
  ok(await p.getByText(/Em 2027, você faturou R\$\s2\.800,00/).count() === 1, 'entrada marcada conta no limite');
  ok(await p.locator('.au-entrada.marcada').count() >= 3, 'as entradas com o mesmo nome já vêm marcadas');
  await p.locator('.au-entrada', { hasText: 'REEMBOLSO AMIGO' }).locator('select').selectOption('fora'); await espera();
  await p.getByRole('button', { name: '2026', exact: true }).click(); await espera();
  ok(await p.getByText(/Em 2026, você faturou R\$\s42\.100,00 de R\$\s81\.000,00 \(52%\)/).count() === 1, 'ano anterior soma as entradas da regra');
  await p.getByRole('button', { name: '2027', exact: true }).click(); await espera();
  // DAS
  ok(await p.getByText(/DAS de janeiro: R\$\s92,15, vence em 22\/02\/2027/).count() === 1, 'DAS de serviços 2027 (R$ 92,15) com vencimento ajustado');
  const dez = p.locator('.au-das', { hasText: 'dezembro 2026' });
  ok(await dez.getByText(/R\$\s86,05/).count() === 1 && await dez.getByText('Vence logo').count() + await dez.getByText(/Vence/).count() > 0, 'DAS de dezembro de 2026 ainda pelo mínimo de 2026');
  await dez.getByRole('button', { name: /Paguei/ }).click(); await espera();
  ok(await p.locator('.au-das', { hasText: 'dezembro 2026' }).count() === 0 || await p.locator('.au-das.pago', { hasText: 'dezembro 2026' }).count() === 1, 'marca o DAS como pago');
  ok(await p.locator('#au-dases li').count() === 3, 'mostra só os 2 DAS em aberto mais recentes e o do mês');
  await p.getByRole('button', { name: 'Já paguei os anteriores' }).click(); await espera();
  ok(await p.getByText(/9 DAS marcados como pago/).count() === 1 && await p.getByRole('button', { name: 'Já paguei os anteriores' }).count() === 0, 'marca os anteriores de uma vez');
  ok(await p.getByText(/A declaração de 2026 vai até 31\/05\/2027/).count() === 1, 'prazo da DASN-SIMEI');
  await p.getByRole('button', { name: 'Já entreguei' }).click(); await espera();
  ok(await p.getByRole('button', { name: 'Entregue ✓' }).count() === 1, 'DASN marcada como entregue');
  ok(await p.locator('a[href^="https://www8.receita.fazenda.gov.br/SimplesNacional/Aplicacoes/ATSPO/pgmei"]').count() === 1, 'caminho oficial do PGMEI');
  await shot('autonomo-mei'); await semRolagem('MEI');

  // Carnê-leão
  await p.getByRole('tab', { name: 'Carnê-leão' }).click(); await espera();
  ok(await p.getByLabel('Mês do carnê-leão').inputValue() === '2026-12', 'abre no mês que vence agora');
  await p.getByRole('button', { name: 'Lançar valores e deduções do mês' }).click();
  await dlg().getByLabel('De pessoa física').fill('6.000,00'); await dlg().getByLabel('INSS que você pagou').fill('1200'); await dlg().getByLabel('Livro-caixa').fill('800'); await dlg().getByLabel('Dependentes').fill('1');
  await dlg().getByRole('button', { name: 'Salvar' }).click(); await espera();
  ok(await p.getByText(/Imposto de R\$\s2,10 em dezembro de 2026: abaixo de R\$ 10/).count() === 1, 'R$ 2,10: não gera DARF e passa para o mês seguinte');
  ok(await p.getByText(/usou deduções.*seriam R\$\s394,54/).count() === 1, 'escolhe as deduções, melhores que o simplificado');
  await p.getByLabel('Mês do carnê-leão').selectOption('2026-11'); await espera();
  await p.getByRole('button', { name: 'Lançar valores e deduções do mês' }).click();
  await dlg().getByLabel('De pessoa física').fill('8000'); await dlg().getByRole('button', { name: 'Salvar' }).click(); await espera();
  ok(await p.getByText(/Carnê-leão de novembro de 2026: R\$\s1\.124,29, vence em 31\/12\/2026/).count() === 1, 'R$ 8.000: simplificado, R$ 1.124,29');
  ok(await p.getByText('Números para o Carnê-Leão Web').count() === 1 && await p.locator('a[href="https://www.gov.br/pt-br/servicos/apurar-carne-leao"]').count() >= 1, 'números e caminho no site oficial');
  await p.getByRole('button', { name: 'Paguei' }).click(); await espera(); ok(await p.getByRole('button', { name: 'Pago ✓' }).count() === 1, 'carnê-leão marcado como pago');
  ok(await p.locator('#au-ano li').count() === 2, 'resumo do ano com os meses lançados');
  await shot('autonomo-carne'); await semRolagem('Carnê-leão');

  // Salário seguro
  await p.getByRole('tab', { name: 'Salário seguro' }).click(); await espera();
  ok(await p.locator('#au-meses li').count() === 12, 'os 12 meses fechados (o mês atual não entra)');
  ok(await p.getByRole('radio', { name: /Equilibrado/ }).getAttribute('aria-checked') === 'true', 'Equilibrado é o padrão');
  ok(await p.getByRole('radio', { name: /Média/ }).isDisabled(), 'Média só com colchão cheio');
  await p.getByRole('button', { name: 'Escolher gastos do trabalho' }).click();
  await dlg().getByRole('checkbox', { name: 'Transporte' }).check(); await dlg().getByLabel(/Separar para impostos/).fill('10'); await dlg().getByRole('button', { name: 'Salvar' }).click(); await espera();
  ok(await p.getByText(/Centros: Transporte · 10% separados para impostos/).count() === 1, 'gastos do trabalho e % de impostos');
  // Menor mês: julho, (2.200 − 300) × 0,9 = 1.710 → R$ 1.700,00
  await p.getByRole('radio', { name: /Cauteloso/ }).click(); await espera();
  ok(await p.getByRole('radio', { name: /Cauteloso/ }).getAttribute('aria-checked') === 'true' && await p.getByRole('radio', { name: /Cauteloso/ }).getByText(/R\$\s1\.700,00/).count() === 1, 'Cauteloso = o menor mês, arredondado em R$ 50');
  await p.locator('#au-meses li', { hasText: 'Julho' }).getByRole('button', { name: /Tirar da conta/ }).click(); await espera();
  ok(await p.locator('#au-meses li.fora').count() === 1 && await p.getByRole('radio', { name: /Cauteloso/ }).getByText(/R\$\s1\.950,00/).count() === 1, "tirar um mês muda a sugestão (março: (2.500 − 300) × 0,9 = 1.980)");
  await p.getByRole('button', { name: 'Usar no plano do mês' }).click(); await espera();
  ok(await p.getByText(/O plano do mês agora considera R\$\s1\.950,00/).count() === 1, 'liga "Minha renda muda todo mês"');
  ok(await estado(async () => { const { app } = await import('/js/app.js'), P = await import('/js/plano.js'); const r = P.rendaBase(app.state, '2027-01'); return r.origem === 'segura' && r.valor === 195000; }), 'plano do mês usa a renda "segura"');
  ok(await estado(async () => { const { app } = await import('/js/app.js'), P = await import('/js/plano.js'); return P.planoDoMes(app.state, '2026-12').trabalho === 30000; }), 'gasto do trabalho sai do gasto pessoal do plano');
  ok(await p.locator('#au-dia').getByText(/em dezembro entraram/).count() === 1, 'dia de se pagar com a renda do mês que fechou');
  await p.locator('#au-dia').getByRole('button', { name: 'Feito' }).click(); await espera();
  ok(await p.getByText(/Dia de se pagar de janeiro: feito/).count() === 1, 'Feito registra no colchão');
  ok(await estado(async () => { const { app } = await import('/js/app.js'), R = await import('/js/rendavaria-calc.js'); return R.saldoColchao(app.state.rendaVaria) > 0; }), 'colchão com saldo');
  await shot('autonomo-seguro'); await semRolagem('Salário seguro');
  ok(await estado(async () => { const { app } = await import('/js/app.js'), A = await import('/js/autonomo-calc.js'); const l = A.lembretes(app.state, '2027-01-15', '2027-02-28'); return l.some(x => x.tipo === 'das') && l.every(x => x.tela === 'autonomo' && x.tag); }), 'lembretes do aparelho (DAS, carnê-leão)');

  { // Tela enxuta: sem a chave que abre tudo, o resumo aparece no topo e o "Ver detalhes" começa fechado.
    const assert = require('assert'), vai = async t => { await p.evaluate(t => { location.hash = t; }, t); await p.waitForTimeout(500); };
    await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); for (const k of Object.keys(localStorage)) if (k.startsWith('gaveta-det-')) localStorage.removeItem(k); });
    await vai('legal'); await vai('autonomo');
    await p.locator('main .resumo-tela').first().waitFor();
    assert.ok(/DAS do mês|Salário seguro|Carnê-leão/.test(await p.locator('main .resumo-tela').first().textContent()), 'o que fica no topo');
    assert.ok(await p.locator('main details.ver-detalhes').count() > 0, 'tem Ver detalhes'); assert.equal(await p.locator('main details.ver-detalhes[open]').count(), 0, 'Ver detalhes começa fechado');
    await p.evaluate(() => localStorage.setItem('gaveta-detalhes-abertos', '1')); await vai('legal'); await vai('autonomo');
  }
  // Plano do mês: faixa do modo crise (a tela "Se eu perder o emprego" grava state.pouso.crise.ativo)
  await ir('plano');
  await estado(async () => {
    const { app } = await import('/js/app.js'), { planoEmCrise } = await import('/js/autonomo.js');
    app.state.pouso = { ...(app.state.pouso || {}), crise: { ...(app.state.pouso?.crise || {}), ativo: true, desde: '2027-01-10' } };
    const box = document.createElement('div'); box.id = 'teste-crise'; box.append(...planoEmCrise(app, '2027-01')); document.querySelector('main').prepend(box);
  });
  ok(await p.locator('#faixa-crise').getByText('Modo crise ligado').count() === 1, 'faixa "Modo crise ligado"');
  ok(await p.locator('#crise-linhas li', { hasText: 'Moradia' }).count() === 1 && await p.locator('#crise-linhas li', { hasText: 'Lazer' }).count() === 0, 'plano só com o essencial');
  ok(await p.getByText(/Fora do essencial saíram R\$\s600,00/).count() === 1, 'mostra o que saiu fora do essencial');
  await shot('autonomo-crise'); await semRolagem('modo crise');
  await p.locator('#faixa-crise').getByRole('button', { name: 'Desligar o modo crise' }).click(); await espera();
  ok(await estado(async () => { const { app } = await import('/js/app.js'); return app.state.pouso?.crise?.ativo !== true && app.state.plan.method === 'r503020'; }), 'desligar só muda pouso.crise.ativo e o plano volta');
  ok(await p.locator('#faixa-crise').count() === 0, 'faixa some ao desligar');

  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('fumaça autonomo ok');
})().catch(async e => { console.error(e); process.exit(1); });
