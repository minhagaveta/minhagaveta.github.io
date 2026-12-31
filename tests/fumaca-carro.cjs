// Teste de fumaça com interações do Diário do carro: veículo, abastecimentos (cheio, parcial, km errado), barreira de duplicados,
// lançamento do extrato ligado sem redigitar, etanol x gasolina, excluir e desfazer, lembretes por km e por data, avisos, custos.
// Data fixa em 30/12/2026. Uso: CHROME=/tmp/chromium node tests/fumaca-carro.cjs [pasta-de-imagens]   (CELULAR=1 para celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '', telas = process.argv.slice(3), PW = 'uma frase bem longa 1';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2', ofx: 'text/plain', csv: 'text/csv', xlsx: 'application/octet-stream' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
(async () => {
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, br = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), errs = [];
  const c = await br.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  await c.clock.setFixedTime(new Date('2026-12-30T12:00:00'));
  p.on('pageerror', e => errs.push('pageerror: ' + e.message)); p.on('console', m => m.type() === 'error' && errs.push('console: ' + m.text()));
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' })); // moedas (Visão geral e Cotações) sem rede
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); localStorage.setItem('gaveta-visao-mais', '1'); localStorage.setItem('gaveta-detalhes-abertos', '1'); localStorage.setItem('gaveta-sem-redirecionar', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); } catch {} });
  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const c of await p.locator('form input[type=checkbox]').all()) await c.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor();
  await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());

  const cel = process.env.CELULAR ? '-cel' : '', shot = async n => { if (shots) await p.screenshot({ path: path.join(shots, n + cel + '.png'), fullPage: true }); };
  const ok = (c, m) => { if (!c) throw new Error('Falhou: ' + m); console.log('ok: ' + m); };
  const dlg = () => p.locator('dialog[open]'), espera = () => p.waitForTimeout(300), ir = async t => { await p.evaluate(t => { location.hash = t; }, t); await p.waitForTimeout(500); };
  const aba = async n => { await p.getByRole('tab', { name: n }).click(); await espera(); };
  const toast = () => p.locator('#toast').innerText();

  // Ferramentas leva ao diário; tela vazia convida a cadastrar
  await ir('ferramentas'); ok(await p.getByText('Diário do carro').count() >= 1, 'cartão em Ferramentas');
  await ir('carro'); ok(await p.getByText('Anote o que o carro ou a moto gasta.').count() === 1, 'tela vazia');
  await shot('carro-vazio');
  await p.getByRole('button', { name: 'Cadastrar veículo' }).click();
  await dlg().getByLabel('Nome').fill('Gol'); await dlg().getByLabel('Combustível').selectOption('flex'); await dlg().getByLabel('Valor de venda hoje').fill('40.000,00');
  await dlg().getByRole('button', { name: 'Cadastrar' }).click(); await espera();
  ok(await p.getByRole('tab', { name: 'Resumo' }).count() === 1, 'veículo cadastrado e abas');

  // Três abastecimentos: cheio, parcial e cheio
  const abastece = async (data, km, campos, cheio = true) => {
    await p.locator('.cab').getByRole('button', { name: 'Abastecer' }).click();
    await dlg().getByLabel('Data').fill(data); await dlg().getByLabel('Km do hodômetro').fill(km);
    for (const [k, v] of Object.entries(campos)) await dlg().getByLabel(k).fill(v);
    if (!cheio) await dlg().getByRole('checkbox', { name: /Enchi o tanque/ }).uncheck();
  };
  await abastece('2026-12-05', '10000', { 'Litros': '40', 'Preço por litro': '5,899' });
  ok(await dlg().getByText('40 litros a R$ 5,899 por litro: R$ 235,96.').count() === 1, 'calcula o total pelo preço');
  ok(await dlg().getByRole('checkbox', { name: /Lançar também como saída/ }).isChecked(), 'lançar ligado por padrão');
  await dlg().getByRole('button', { name: 'Anotar' }).click(); await espera();
  ok(/O consumo aparece a partir do próximo tanque cheio/.test(await toast()), 'primeiro cheio sem consumo');
  await abastece('2026-12-12', '10300', { 'Litros': '20', 'Total pago': '120,00' }, false);
  await dlg().getByRole('button', { name: 'Anotar' }).click(); await espera();
  ok(/sai no próximo tanque cheio/.test(await toast()), 'parcial avisa');
  await abastece('2026-12-20', '10600', { 'Litros': '25', 'Preço por litro': '6' });
  await dlg().getByRole('button', { name: 'Anotar' }).click(); await espera();
  ok(/Consumo desde o tanque cheio anterior: 13,3 km\/l/.test(await toast()), 'consumo com o parcial no meio: 600 km / 45 l');
  // km fora de ordem é recusado
  await abastece('2026-12-25', '10500', { 'Litros': '10', 'Total pago': '60' });
  await dlg().getByRole('button', { name: 'Anotar' }).click(); await espera();
  ok(await dlg().getByText(/já marcava 10\.600 km/).count() === 1, 'km menor que o anterior é recusado');
  // barreira de duplicados: mesmo dia e valor de um lançamento que já existe
  await dlg().getByLabel('Data').fill('2026-12-20'); await dlg().getByLabel('Km do hodômetro').fill('10650'); await dlg().getByLabel('Litros').fill('25'); await dlg().getByLabel('Total pago').fill('150,00'); await espera();
  ok(await dlg().getByText('Parece que este gasto já está nos lançamentos. Lançar de novo duplicaria a saída.').count() === 1, 'barreira de duplicados pergunta antes');
  ok(await dlg().getByRole('radio', { name: /Ligar ao que já existe/ }).isChecked(), 'sugere ligar ao que já existe');
  await dlg().getByRole('button', { name: 'Cancelar' }).click(); await espera();

  await ir('lancamentos'); await p.locator('#busca').fill('Combustível Gol'); await espera();
  ok(await p.getByRole('button', { name: 'Ver 3 lançamentos de outros meses' }).count() === 1, 'três saídas entraram nos lançamentos');

  // Um lançamento do extrato que parece combustível é ligado sem redigitar
  await p.locator('#busca').fill('');
  await p.getByRole('button', { name: 'Incluir lançamento' }).first().click();
  await dlg().getByLabel('Descrição').fill('AUTO POSTO SHELL'); await dlg().getByLabel('Valor').fill('180,00'); await dlg().getByRole('button', { name: 'Incluir' }).click(); await espera();
  for (const d of await p.locator('dialog[open]').all()) { const b = d.getByRole('button', { name: /Incluir mesmo assim|Lançar mesmo assim|Incluir/ }); if (await b.count()) await b.first().click(); }
  await ir('carro'); await aba('Abastecimentos');
  ok(await p.getByText('Achei nos seus lançamentos').count() === 1, 'sugere o lançamento do posto');
  await p.locator('li.item-lista', { hasText: 'AUTO POSTO SHELL' }).getByRole('button', { name: /Ligar/ }).click();
  ok(await dlg().getByText(/nenhum lançamento novo é criado/).count() === 1, 'vínculo explica que não duplica');
  await dlg().getByLabel('Km do hodômetro').fill('10900'); await dlg().getByLabel('Litros').fill('30'); await dlg().getByRole('button', { name: 'Ligar' }).click(); await espera();
  ok(/Consumo desde o tanque cheio anterior: 10 km\/l/.test(await toast()), 'consumo do trecho ligado');
  ok(await p.locator('li.item-lista', { hasText: 'AUTO POSTO SHELL' }).count() === 0, 'lançamento ligado sai das sugestões');
  ok(await p.locator('.car-item .chip.paga').count() === 4, 'quatro abastecimentos ligados a lançamentos');
  ok(await p.locator('svg.car-graf').count() === 1, 'gráfico de consumo');
  // Etanol ou gasolina
  await p.getByLabel('Etanol (R$ por litro)').fill('4,09'); await p.getByLabel('Gasolina (R$ por litro)').fill('5,99');
  ok(await p.getByText(/68,3% do preço da gasolina\. Pela regra dos 70%, o etanol compensa/).count() === 1, 'regra dos 70%');
  await shot('carro-abast');
  // Excluir com o lançamento e desfazer
  const ultimo = p.locator('.car-item').first();
  await ultimo.getByRole('button', { name: /Excluir abastecimento/ }).click();
  ok(await dlg().getByText(/O lançamento ligado a ele continua em Lançamentos/).count() === 1, 'lançamento do extrato não é apagado');
  await dlg().getByRole('button', { name: 'Excluir' }).click(); await espera();
  ok(await p.locator('li.item-lista', { hasText: 'AUTO POSTO SHELL' }).count() === 1, 'excluído: volta a ser sugestão');
  await p.locator('#toast button', { hasText: 'Desfazer' }).click(); await espera();
  ok(await p.locator('li.item-lista', { hasText: 'AUTO POSTO SHELL' }).count() === 0, 'exclusão desfeita');

  // Manutenção com lembrete por km e documento com lembrete por data
  await aba('Manutenção');
  await p.locator('.car-tipos').getByRole('button', { name: 'Troca de óleo' }).click();
  ok(await dlg().getByLabel('A cada (km)').inputValue() === '10000', 'intervalo sugerido do óleo');
  await dlg().getByLabel('Data', { exact: true }).fill('2026-08-01'); await dlg().getByLabel('Km (opcional)').fill('1500'); await dlg().getByLabel('Valor (opcional)').fill('250');
  await dlg().getByRole('button', { name: 'Anotar' }).click(); await espera();
  ok(/Vou lembrar no km 11\.500 ou em 01\/08\/2027/.test(await toast()), 'lembrete por km ou data');
  await p.locator('.car-tipos').getByRole('button', { name: 'Licenciamento' }).click();
  await dlg().getByLabel('Data', { exact: true }).fill('2026-01-02'); await dlg().getByLabel('Valor (opcional)').fill('160');
  await dlg().getByRole('button', { name: 'Anotar' }).click(); await espera();
  ok(await p.locator('.car-lembrete.perto').count() === 2, 'dois lembretes perto');
  await shot('carro-manut');
  await ir('visao');
  ok(await p.getByText('Troca de óleo do Gol: faltam 600 km (no km 11.500)', { exact: false }).count() === 1, 'aviso por km na Visão geral');
  ok(await p.getByText('Licenciamento do Gol: vence em 02/01/2027, daqui a 3 dias.').count() === 1, 'aviso por data na Visão geral');
  ok(await p.locator('section.folha h2', { hasText: 'Diário do carro' }).count() === 1, 'bloco na Visão geral');
  await shot('carro-visao');
  await p.getByRole('button', { name: 'Ver diário do carro' }).first().click(); await espera();
  ok(await p.getByRole('tab', { name: 'Manutenção', selected: true }).count() === 1, 'aviso abre a aba Manutenção');
  // Registrar que fiz e parar de lembrar
  await p.locator('.car-lembrete', { hasText: 'Troca de óleo' }).getByRole('button', { name: 'Registrar que fiz' }).click();
  ok(await dlg().getByLabel('Km (opcional)').inputValue() === '10900', 'km atual preenchido');
  await dlg().getByRole('checkbox', { name: /Lançar também/ }).uncheck(); await dlg().getByRole('button', { name: 'Anotar' }).click(); await espera();
  await p.locator('.car-lembrete', { hasText: 'Licenciamento' }).getByRole('button', { name: 'Parar de lembrar' }).click(); await espera();
  ok(await p.locator('.car-lembrete.perto, .car-lembrete.vencido').count() === 0, 'lembretes resolvidos');
  await ir('visao'); ok(await p.getByText(/do Gol:/).count() === 0, 'avisos somem');

  // Custos
  await ir('carro'); await aba('Custos');
  ok(await p.getByText(/por mês, R\$/).count() === 1, 'frase do custo por mês e por ano');
  ok(await p.getByText(/R\$\s40\.000 de valor de venda × 10% ao ano = R\$\s4\.000/).count() === 1, 'depreciação estimada');
  await shot('carro-custo');
  // Segundo veículo
  await aba('Resumo'); await p.getByRole('button', { name: 'Novo veículo' }).click();
  await dlg().getByLabel('Nome').fill('CG 160'); await dlg().getByLabel('Tipo').selectOption('moto'); await dlg().getByLabel('Combustível').selectOption('gasolina');
  await dlg().getByRole('button', { name: 'Cadastrar' }).click(); await espera();
  ok(await p.locator('.car-veics button').count() === 2, 'seletor de veículos');
  ok(await p.getByText('Nenhum gasto com a CG 160 anotado neste mês.').count() === 1, 'troca para a moto');
  await p.locator('.car-veics').getByRole('button', { name: 'Gol' }).click(); await espera();
  ok(await p.getByText(/Neste mês, R\$/).count() === 1, 'volta para o Gol');
  await shot('carro-resumo');
  // Tela resumida (carro): sem a chave que abre tudo, o resumo aparece e o "Ver detalhes" começa fechado.
  await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); for (const k of Object.keys(localStorage)) if (k.startsWith('gaveta-det-')) localStorage.removeItem(k); });
  await p.evaluate(() => { location.hash = 'visao'; }); await p.waitForTimeout(400); await p.evaluate(() => { location.hash = 'carro'; }); await p.waitForTimeout(600);
  if (await p.locator('.resumo-tela').count() !== 1 || await p.locator('details.ver-detalhes[data-det="car-resumo"]').count() !== 1 || await p.locator('details.ver-detalhes[data-det="car-resumo"]').evaluate(d => d.open)) throw new Error('Falhou: tela carro resumida');
  console.log('ok: tela carro abre com o resumo e o Ver detalhes fechado');
  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); process.exit(1); });
