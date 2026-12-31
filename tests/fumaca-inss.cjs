// Teste de interações do Benefício do INSS: cadastrar (apelido, bruto, dia), colar o extrato → semáforo (amarelo) → "É meu" (verde),
// abrir o PDF com senha do mês seguinte → vermelho (associação e cartão novo) → "Não reconheço" com passos e links oficiais →
// contestação anotada → lembrete de 30 dias (tipo inss) → margem e juros (oficial, estimada, contrato acima do teto) → Visão geral.
// Extratos inventados. Data fixa em 31/12/2026. Uso: CHROME=/tmp/chromium node tests/fumaca-inss.cjs /tmp/fotos-inss   (CELULAR=1 para celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '/tmp/fotos-inss', PW = 'uma frase bem longa 1', cel = process.env.CELULAR ? '-cel' : '';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
const errs = [], ok = (c, m) => { if (!c) throw new Error('Falhou: ' + m); console.log('ok:', m); };
const NOV = `Extrato de Pagamento
Benefício: 123.456.789-0   CPF: 111.222.333-44
Competência: 11/2026
101 VALOR TOTAL DE MR DO PERIODO R$ 2.500,00
201 IMPOSTO DE RENDA RETIDO NA FONTE R$ 45,30
216 CONSIGNAÇÃO EMPRÉSTIMO BANCÁRIO 0123456789 BANCO EXEMPLO R$ 350,00
217 EMPRÉSTIMO SOBRE A RMC R$ 120,00
Valor Líquido: R$ 1.984,70`;
const DEZ = ['Extrato de Pagamento', 'Benefício: 123.456.789-0', 'Competência: 12/2026', '101 VALOR TOTAL DE MR DO PERIODO R$ 2.500,00', '104 GRATIFICAÇÃO NATALINA R$ 1.250,00',
  '201 IMPOSTO DE RENDA RETIDO NA FONTE R$ 45,30', '216 CONSIGNAÇÃO EMPRÉSTIMO BANCÁRIO 0123456789 BANCO EXEMPLO R$ 350,50', '268 CARTÃO CONSIGNADO DE BENEFÍCIO R$ 60,00',
  'CONTRIB. ASSOC. APOSENTADOS FICTÍCIA R$ 52,90', 'SEGURO PRESTAMISTA R$ 19,90', 'Valor Líquido: R$ 3.221,40'];
(async () => {
  fs.mkdirSync(shots, { recursive: true });
  const C = await import('../js/inss-calc.js'), { geraPDF } = await import('./gerador-pdf.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'inss-')), pdf = path.join(dir, 'extrato-dezembro.pdf');
  fs.writeFileSync(pdf, geraPDF({ paginas: [DEZ.map((texto, i) => ({ x: 40, y: 800 - i * 18, texto, tam: 10 }))], cifra: 'aes-256', senha: '1234' }));
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, br = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' });
  const c = await br.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  await c.clock.setFixedTime(new Date('2026-12-31T12:00:00'));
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
  const inss = () => estado(async () => JSON.parse(JSON.stringify((await import('/js/app.js')).app.state.inss)));
  const semRolarDeLado = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  const linksOficiais = async () => { const hs = await main.locator('a[href]').evaluateAll(as => as.map(a => [a.getAttribute('href'), a.target, a.rel])); return hs.every(([h, t, r]) => h.startsWith('#') || C.urlPermitida(h) && (h.startsWith('tel:') || (t === '_blank' && r.includes('noopener')))) ? hs.length : -1; };

  // 1. Cadastro (uma vez só), sem CPF nem número do benefício.
  await ir('inss');
  ok(await main.locator('h1').innerText() === 'Benefício do INSS', 'tela abre por location.hash');
  ok(await main.getByText('O benefício chegou certo?').isVisible() && await main.getByText(/Crie um grupo em Segurança e dados/).isVisible(), 'boas-vindas e sugestão do grupo da família');
  ok(await semRolarDeLado(), 'cadastro sem rolagem para o lado');
  await shot('1-cadastro');
  await main.getByLabel('Como quer chamar este benefício?').fill('Benefício da mãe');
  await main.getByLabel('Valor bruto (antes dos descontos)').fill('2.500,00');
  await main.getByLabel('Dia em que o dinheiro cai').fill('26');
  await main.getByRole('button', { name: 'Cadastrar', exact: true }).click(); await espera();
  ok((await inss()).beneficios[0]?.bruto === 250000 && (await inss()).beneficios[0].diaPagamento === 26, 'benefício guardado com bruto e dia');

  // 2. Colar o texto → semáforo amarelo → "É meu" → verde.
  ok(await main.getByRole('heading', { name: 'Conferir o extrato: Benefício da mãe' }).isVisible(), 'abre direto em trazer o extrato');
  const n = await linksOficiais(); ok(n >= 2, `links só oficiais (${n})`);
  await main.locator('#inss-texto').fill(NOV); await main.locator('#inss-ler').click(); await espera();
  ok(await main.locator('#inss-frase').innerText() === '2 descontos para você conferir.', 'primeiro mês: empréstimo e RMC em amarelo');
  ok(await main.locator('.inss-verde').filter({ hasText: 'IMPOSTO DE RENDA' }).isVisible(), 'imposto de renda em verde');
  await shot('2-semaforo');
  while (await main.getByRole('button', { name: 'É meu', exact: true }).count()) { await main.getByRole('button', { name: 'É meu', exact: true }).first().click(); await espera(); }
  ok(await main.locator('#inss-frase').innerText() === 'Tudo certo: nenhum desconto estranho.', '"É meu" deixa verde');
  const s1 = JSON.stringify(await inss());
  ok(!/111\.222|123\.456\.789|0123456789|"tipo":"(rgps|bpc)"|especie|cpf/i.test(s1) && (await inss()).reconhecidos.length === 2, 'cofre sem CPF, sem número do benefício nem do contrato, sem tipo; 2 reconhecidos');

  // 3. PDF com senha do mês seguinte → vermelho.
  await main.getByRole('button', { name: 'Trazer outro extrato' }).click(); await espera();
  await main.locator('#inss-pdf').setInputFiles(pdf); await p.waitForTimeout(600);
  ok(await dlg().getByText('O PDF tem senha').isVisible(), 'PDF com senha pede a senha numa janela');
  await dlg().getByLabel('Senha do PDF').fill('1234'); await dlg().getByRole('button', { name: 'Abrir' }).click(); await p.waitForTimeout(900);
  ok(await main.locator('#inss-frase').innerText() === '2 descontos parecem irregulares. Confira.', 'dezembro: associação e cartão novo em vermelho');
  ok(await main.locator('.inss-vermelho').filter({ hasText: 'CONTRIB. ASSOC' }).getByText(/proibido desde 07\/01\/2026/).isVisible(), 'associação: proibida desde 07/01/2026');
  ok(await main.locator('.inss-vermelho').filter({ hasText: 'CARTÃO CONSIGNADO' }).getByText(/suspensos desde 29\/04\/2026/).isVisible(), 'cartão novo depois da suspensão');
  ok(await main.locator('.inss-amarelo').filter({ hasText: 'SEGURO' }).isVisible() && await main.locator('.inss-verde').filter({ hasText: 'BANCO EXEMPLO' }).isVisible(), 'seguro amarelo; parcela com R$ 0,50 a mais segue verde');
  ok(await main.getByText('GRATIFICAÇÃO NATALINA').isVisible() && await main.locator('#inss-descontos').getByText('GRATIFICAÇÃO NATALINA').count() === 0, '13º aparece em Entradas, não em Descontos');
  ok(await main.getByText('Não vieram este mês').isVisible(), 'RMC que não veio aparece à parte');
  ok(!JSON.stringify(await inss()).includes('1234'), 'a senha do PDF não fica guardada');
  ok(await semRolarDeLado(), 'semáforo sem rolagem para o lado');
  await shot('3-vermelho');

  // 4. "Não reconheço": passos oficiais, protocolo e lembrete de 30 dias.
  await main.locator('.inss-vermelho').filter({ hasText: 'CONTRIB. ASSOC' }).getByRole('button', { name: 'Não reconheço' }).click(); await espera();
  ok(await main.locator('#inss-passos li').count() === 5 && await main.getByText(/15 dias úteis/).isVisible(), 'caminho em 5 passos, com o prazo da entidade');
  ok(await main.getByText(/não manda WhatsApp nem SMS/).first().isVisible(), 'alerta: o INSS não usa WhatsApp nem SMS');
  const n2 = await linksOficiais(); ok(n2 >= 3, `links só oficiais no caminho (${n2}), Meu INSS, 135 e INSS`);
  await shot('4-nao-reconheco');
  await main.getByLabel('Por onde você contestou?').selectOption('telefone');
  await main.getByLabel('Número do protocolo (opcional)').fill('ABC-123');
  await main.getByRole('button', { name: 'Anotar que contestei' }).click(); await espera();
  ok(await main.locator('#inss-contestacoes').getByText(/protocolo ABC-123/).isVisible() && await main.locator('#inss-contestacoes').getByText(/30\/01\/2027/).isVisible(), 'contestação anotada com protocolo e data do lembrete');
  ok(await main.locator('.inss-vermelho').filter({ hasText: 'CONTRIB. ASSOC' }).getByRole('button', { name: 'Ver o caminho' }).isVisible(), 'desconto contestado segue em vermelho, com o caminho');
  const ls = await estado(async () => { const { app } = await import('/js/app.js'); const C = await import('/js/inss-calc.js'); return C.lembretes(app.state, '2026-12-31', '2027-02-28'); });
  ok(ls.some(l => l.tipo === 'inss' && l.data === '2027-01-30' && l.tag.startsWith('inss-dev-')) && ls.some(l => l.data === '2027-01-26' && l.tag.startsWith('inss-pag-')), 'lembretes de 30 dias e do dia do pagamento (tipo inss)');
  await shot('5-contestado');

  // 5. Margem e juros.
  await main.getByRole('button', { name: 'Margem e juros' }).click(); await espera();
  ok(await main.locator('#inss-margem-frase').innerText() === 'Margem livre não é dinheiro sobrando.', 'frase fixa da margem');
  ok(await main.locator('#inss-partes li').count() === 3, 'três partes: empréstimo, RMC e RCC');
  await main.locator('#inss-bt-oficial').click();
  await dlg().locator('textarea').fill('Margem disponível para empréstimo: R$ 500,00\nMargem disponível RMC R$ 0,00\nMargem disponível cartão consignado de benefício R$ 125,00'); await espera();
  ok(await dlg().getByLabel('Margem livre para empréstimo').inputValue() === '500,00', 'colar preenche a margem oficial');
  await dlg().getByRole('button', { name: 'Salvar' }).click(); await espera();
  ok(await main.locator('#inss-oficial').getByText(/empréstimo R\$\s500,00/).isVisible(), 'margem oficial tem prioridade');
  await main.locator('#inss-bt-contrato').click();
  const parcela = Math.round(1000000 * 0.019 / (1 - 1.019 ** -84));
  await dlg().getByLabel('Banco').fill('Banco Exemplo'); await dlg().getByLabel('Valor que caiu na conta (liberado)').fill('10.000,00');
  await dlg().getByLabel('Parcela por mês').fill((parcela / 100).toFixed(2).replace('.', ',')); await dlg().getByLabel('Número de parcelas').fill('84');
  await dlg().getByRole('button', { name: 'Anotar' }).click(); await espera();
  ok(await main.locator('#inss-contratos').getByText(/1,9% ao mês: acima do teto/).isVisible(), 'contrato a 1,90% ao mês acima do teto de 1,85%');
  await main.getByLabel(/BPC \(LOAS\)/).check(); await espera();
  ok(await main.locator('#inss-partes li').count() === 2 && !JSON.stringify(await inss()).includes('bpc'), 'BPC: margem em duas partes, sem guardar o tipo');
  ok(await semRolarDeLado(), 'margem sem rolagem para o lado');
  await shot('6-margem');

  // 6. Visão geral.
  await ir('visao');
  ok(await main.getByText(/Benefício da mãe: 2 descontos parecem irregulares/).first().isVisible(), 'aviso na Visão geral');
  await p.evaluate(async () => (await import('/js/app.js')).app.ir('inss')); await espera();
  ok(await main.locator('.inss-benef').getByText(/2 descontos parecem irregulares/).isVisible(), 'início mostra o resumo do benefício');
  await shot('7-inicio');
  { // Tela enxuta: sem a chave que abre tudo, o resumo aparece no topo e o "Ver detalhes" começa fechado.
    const assert = require('assert'), vai = async t => { await p.evaluate(t => { location.hash = t; }, t); await p.waitForTimeout(500); };
    await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); for (const k of Object.keys(localStorage)) if (k.startsWith('gaveta-det-')) localStorage.removeItem(k); });
    await vai('legal'); await vai('inss');
    await p.locator('main .resumo-tela').first().waitFor();
    assert.ok(/Último pagamento conferido.*R\$/.test(await p.locator('main .resumo-tela').first().textContent()), 'o que fica no topo');
    assert.ok(await p.locator('main details.ver-detalhes').count() > 0, 'tem Ver detalhes'); assert.equal(await p.locator('main details.ver-detalhes[open]').count(), 0, 'Ver detalhes começa fechado');
    await p.evaluate(() => localStorage.setItem('gaveta-detalhes-abertos', '1')); await vai('legal'); await vai('inss');
  }
  await br.close(); srv.close(); fs.rmSync(dir, { recursive: true, force: true });
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); if (errs.length) console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); });
