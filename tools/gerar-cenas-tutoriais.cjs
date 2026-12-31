// Gera as capturas de tela dos tutoriais (img/videos/tut-*.jpg) e atualiza os destaques em js/videos-tutoriais.js.
// Abre o app num celular (Pixel 7), cria uma conta, carrega os dados fictícios e faz o que cada cena mostra.
// Uso: CHROME=/tmp/chromium node tools/gerar-cenas-tutoriais.cjs [--so=trazer,contas] [--sem-js] [--depurar=/pasta]
//   --so       gera só os tutoriais com esses prefixos (o cadastro roda sempre, sem salvar as imagens dele se não pedido)
//   --sem-js   não mexe em js/videos-tutoriais.js
//   --depurar  salva também a página inteira em PNG e a lista de botões de cada cena nessa pasta
// Capturas: JPEG qualidade 70, 618 px de largura (412 px de tela × 1,5) e no máximo 900 px de altura.
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), OUT = path.join(root, 'img', 'videos'), PW = 'uma frase bem longa 1';
const arg = n => (process.argv.find(a => a.startsWith(`--${n}=`)) || '').split('=')[1] || '';
const SO = arg('so') ? arg('so').split(',') : null, DEP = arg('depurar'), SEM_JS = process.argv.includes('--sem-js');
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });

const BARRA = 76, LARG = 412, ALT = 600, ESCALA = 1.5; // área capturada em pixels de tela; a imagem sai com ALT × ESCALA = 900 px
const DESTAQUES = {}, FALHAS = [];
/** Um boleto fictício válido que vence 12 dias depois da data fixa das capturas (fator novo, contado a partir de 22/02/2025). */
const BOLETO = (() => {
  const mod10 = n => { let s = 0; [...n].reverse().forEach((d, i) => { let v = +d * (i % 2 ? 1 : 2); if (v > 9) v -= 9; s += v; }); return (10 - s % 10) % 10; };
  const mod11 = n => { let s = 0, f = 2; for (const d of [...n].reverse()) { s += +d * f; f = f === 9 ? 2 : f + 1; } const r = 11 - s % 11; return r === 0 || r === 10 || r === 11 ? 1 : r; };
  const fator = String(1000 + Math.round((Date.UTC(2026, 11, 22) - Date.UTC(2025, 1, 22)) / 864e5)), valor = '0000018990', livre = '0500940144816060680935031';
  const sem = '001' + '9' + fator + valor + livre, dv = mod11(sem), bar = sem.slice(0, 4) + dv + sem.slice(4);
  const c1 = bar.slice(0, 4) + bar.slice(19, 24), c2 = bar.slice(24, 34), c3 = bar.slice(34, 44);
  const l = c1 + mod10(c1) + c2 + mod10(c2) + c3 + mod10(c3) + bar[4] + bar.slice(5, 19);
  return `${l.slice(0, 5)}.${l.slice(5, 10)} ${l.slice(10, 15)}.${l.slice(15, 21)} ${l.slice(21, 26)}.${l.slice(26, 32)} ${l[32]} ${l.slice(33)}`;
})();
const pct = v => Math.round(Math.min(100, Math.max(0, v * 100)) * 10) / 10;

(async () => {
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium', args: ['--lang=pt-BR'], env: { ...process.env, LANGUAGE: 'pt_BR', LANG: 'pt_BR.UTF-8' } });
  const c = await b.newContext({ ...devices['Pixel 7'], deviceScaleFactor: ESCALA, bypassCSP: true, serviceWorkers: 'block', permissions: ['notifications'], locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', colorScheme: 'light' });
  const p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on('pageerror', e => console.log('  erro na página: ' + e.message));
  await p.clock.setFixedTime(new Date('2026-12-10T10:00:00-03:00')); // datas iguais a cada geração
  await p.route('https://api.bcb.gov.br/**', r => r.abort('internetdisconnected'));
  await p.route('https://api.coingecko.com/**', r => r.abort('internetdisconnected'));
  await p.route('https://brapi.dev/**', r => r.abort('internetdisconnected'));
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p.route(/^https:\/\/olinda\.bcb\.gov\.br\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: '{"value":[]}' }));
  // Cotações de mentira (valores ilustrativos e fixos) para a tela de Cotações não ficar vazia nas capturas.
  const COT = { 'USD-BRL': 5.4210, 'EUR-BRL': 5.8930, 'GBP-BRL': 6.9120, 'ARS-BRL': 0.0054, 'BTC-BRL': 520400, 'ETH-BRL': 19480, 'JPY-BRL': 0.0361, 'CAD-BRL': 3.9480, 'CHF-BRL': 6.2010, 'AUD-BRL': 3.5530, 'CNY-BRL': 0.7520 };
  await p.route(/^https:\/\/economia\.awesomeapi\.com\.br\//, r => { const pares = decodeURIComponent(r.request().url().split('/last/')[1] || '').split(','), j = {};
    for (const par of pares) { const [a, d] = par.split('-'), v = COT[par] ?? (d === 'BRL' ? 1.2345 : 0.9); j[a + d] = { code: a, codein: d, bid: String(v), ask: String(v * 1.001), high: String(v * 1.006), low: String(v * 0.994), varBid: String(v * 0.003), pctChange: '0.30', timestamp: String(Math.floor(Date.parse('2026-12-10T09:58:00-03:00') / 1000)), create_date: '2026-12-10 09:58:00' }; }
    r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify(j) }); });
  // As telas como a pessoa vê: áreas recolhidas e endereços antigos levados às telas fundidas.
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); localStorage.setItem('gaveta-novidades-vistas', '2099-12-31');
    localStorage.removeItem('gaveta-detalhes-abertos'); localStorage.removeItem('gaveta-sem-redirecionar'); } catch {}
    try { Object.defineProperty(Notification, 'permission', { get: () => 'default' }); } catch {} // o Chromium de teste nega os avisos; no celular a pergunta ainda não foi feita
    // Sem o botão flutuante de dúvidas por cima dos campos, com a chave de recuperação borrada e com espaço no fim da página para rolar até o último cartão.
    addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = '.bt-duvidas{display:none!important}.chave{filter:blur(7px)}.miolo::after{content:"";display:block;height:480px}*,*::before,*::after{transition:none!important;animation-duration:0s!important;caret-color:transparent!important}'; document.head.append(st); }); });

  fs.mkdirSync(OUT, { recursive: true }); if (DEP) fs.mkdirSync(DEP, { recursive: true });
  if (DEP) for (const f of fs.readdirSync(DEP)) fs.unlinkSync(path.join(DEP, f));
  if (!SO && !DEP) for (const f of fs.readdirSync(OUT)) if (/^tut-.*\.jpg$/.test(f)) fs.unlinkSync(path.join(OUT, f));
  const quer = nome => !SO || SO.some(s => nome.startsWith('tut-' + s));
  const espera = (ms = 400) => p.waitForTimeout(ms);
  const main = p.locator('main'), dlg = p.locator('dialog[open]').last();
  const fechaDialogos = async () => { for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close()).catch(() => {}); };
  const ir = async (t, prm = {}) => { await fechaDialogos(); await p.evaluate(([t, prm]) => import('./js/app.js').then(m => { m.app.mes = '2026-11'; m.app.filtro = ''; m.app.ir(t, prm); }), [t, prm]); await espera(700); await p.evaluate(() => scrollTo(0, 0)); await espera(150); };
  const app = fn => p.evaluate(`import('./js/app.js').then(m => (${fn})(m.app))`);

  /** Captura uma cena: rola até o alvo, corta uma janela de até 600 px de tela que o contém e guarda o contorno em %. */
  async function cap(nome, alvo, o = {}) {
    if (!quer(nome)) return;
    try {
      await espera(o.espera ?? 350);
      const vh = p.viewportSize().height, H = Math.min(o.altura || ALT, vh);
      let r = null;
      if (alvo) {
        const els = (Array.isArray(alvo) ? alvo : [alvo]).map(a => a.first()), caixa = async () => { const bs = (await Promise.all(els.map(e => e.boundingBox()))).filter(Boolean); if (!bs.length) throw new Error('alvo sem caixa');
          const x = Math.min(...bs.map(q => q.x)), y = Math.min(...bs.map(q => q.y)); return { x, y, width: Math.max(...bs.map(q => q.x + q.width)) - x, height: Math.max(...bs.map(q => q.y + q.height)) - y }; };
        await els[0].scrollIntoViewIfNeeded(); r = await caixa();
        if (!o.parado) { const quero = Math.max(o.topo ?? 110, Math.min(300, H - 40 - r.height) - (o.acima || 0)); await els[0].evaluate((e, d) => { let n = e.parentElement; while (n && n !== document.body && !(n.scrollHeight > n.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(n).overflowY))) n = n.parentElement; (n && n !== document.body ? n : window).scrollBy(0, d); }, Math.round(r.y - quero)); await espera(150); r = await caixa(); }
      }
      if (!o.toast) await p.evaluate(() => document.getElementById('toast')?.replaceChildren());
      let y0 = o.y0 ?? 0;
      if (o.y0 == null && r && r.y + r.height + 24 > H) y0 = Math.max(0, Math.min(vh - H, r.y + r.height + 24 - H));
      if (!o.embaixo) y0 = Math.min(y0, Math.max(0, vh - BARRA - H)); else y0 = vh - H; // a barra de baixo fica fora, a não ser que a cena seja ela
      const arq = path.join(DEP || OUT, nome + '.jpg');
      // O Chromium de teste desenha o campo de data em inglês (mm/dd/yyyy); na foto ele aparece como num celular em português.
      await p.evaluate(() => { for (const i of document.querySelectorAll('input[type=date]')) { const v = i.value; i.dataset.fotoPh = i.getAttribute('placeholder') ?? '-'; i.type = 'text'; i.value = v ? v.split('-').reverse().join('/') : ''; i.placeholder = 'dd/mm/aaaa'; } });
      await p.screenshot({ path: arq, type: 'jpeg', quality: 70, clip: { x: 0, y: y0, width: LARG, height: H } });
      await p.evaluate(() => { for (const i of document.querySelectorAll('input[data-foto-ph]')) { const v = i.value, ph = i.dataset.fotoPh; i.type = 'date'; i.value = v ? v.split('/').reverse().join('-') : ''; if (ph === '-') i.removeAttribute('placeholder'); else i.placeholder = ph; delete i.dataset.fotoPh; } });
      if (DEP) { await p.screenshot({ path: path.join(DEP, nome + '-inteira.png'), fullPage: true });
        fs.writeFileSync(path.join(DEP, nome + '.txt'), await p.evaluate(() => [...document.querySelectorAll('main h1, main h2, main h3, main button, main a, main label, main summary, main input, main textarea, main select, dialog[open] *:is(h2,h3,button,label,input,select,textarea,p)')].filter(e => e.offsetParent || e.closest('dialog[open]')).map(e => `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}${typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).join('.') : ''}${e.name ? '[name=' + e.name + ']' : ''}: ${(e.innerText || e.placeholder || e.value || e.getAttribute('aria-label') || '').replace(/\s+/g, ' ').slice(0, 90)}`).join('\n'))); }
      if (r) { const m = o.margem ?? 6, x = Math.max(0, r.x - m), y = Math.max(0, r.y - y0 - m);
        DESTAQUES[nome] = { x: pct(x / LARG), y: pct(y / H), w: pct(Math.min(LARG - x, r.width + 2 * m) / LARG), h: pct(Math.min(H - y, r.y - y0 + r.height + m - y) / H) }; }
      else DESTAQUES[nome] = null;
      console.log(`  ${nome}.jpg${r ? ' contorno ' + JSON.stringify(DESTAQUES[nome]) : ''}`);
    } catch (e) { FALHAS.push(`${nome}: ${e.message.split('\n')[0]}`); console.log(`  FALHOU ${nome}: ${e.message.split('\n')[0]}`); }
  }
  /** Um passo que pode falhar sem derrubar o resto. */
  const tenta = async (nome, fn) => { try { await fn(); } catch (e) { FALHAS.push(`${nome}: ${e.message.split('\n')[0]}`); console.log(`  FALHOU passo ${nome}: ${e.message.split('\n')[0]}`); } };

  /* ---------- 1. Primeiros passos: cadastro, chave, perfil de funções, dados fictícios ---------- */
  console.log('Primeiros passos');
  await p.goto(url); await espera(600);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await espera(300);
  await p.getByLabel('E-mail').fill('maria@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW);
  await cap('tut-inicio-1', [p.getByLabel('E-mail'), p.getByLabel('Repita a senha')], { parado: true });
  for (const x of await p.locator('form input[type=checkbox]').all()) await x.check();
  await cap('tut-inicio-2', p.locator('.aceites'));
  await p.getByRole('button', { name: 'Criar conta' }).click(); await espera(600);
  await cap('tut-inicio-3', p.locator('dialog[open] .chave'), { parado: true });
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click(); await espera(900);
  for (const k of ['clt', 'investe', 'casal', 'filhos']) await p.locator('#fn-' + k).check();
  await cap('tut-inicio-4', [main.locator('.fn-item').nth(0), main.locator('.fn-item').nth(4)], { parado: true });
  await cap('tut-inicio-5', main.locator('#fn-salvar'));
  await main.locator('#fn-salvar').click(); await espera(900); await fechaDialogos();
  await cap('tut-inicio-6', p.getByRole('button', { name: 'Explorar com dados fictícios' }));
  await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await espera(1800); await fechaDialogos();
  await app(a => { a.state.funcoes = { ...(a.state.funcoes || {}), todas: true }; a.session.save(); }); // as outras cenas mostram todas as abas
  await ir('visao');
  await cap('tut-inicio-7', main.getByRole('button', { name: 'Remover exemplo' }));

  /* ---------- 2. Trazer do banco ---------- */
  console.log('Trazer do banco');
  await ir('trazer');
  await cap('tut-trazer-1', main.locator('#trazer-texto'));
  await main.locator('#trazer-texto').fill('Compra de R$ 45,90 APROVADA em PADARIA PAO QUENTE para o cartão com final 4321.');
  await cap('tut-trazer-2', main.locator('#trazer-ler'));
  await tenta('trazer-ler', async () => { await main.locator('#trazer-ler').click(); await espera(800); });
  await cap('tut-trazer-3', [main.locator('#colar-desc-0'), main.locator('#colar-cat-0')]);
  await cap('tut-trazer-4', main.locator('#colar-confirma'));
  await ir('trazer', { modo: 'boleto' });
  await main.locator('#bl-codigo').fill(BOLETO);
  await cap('tut-trazer-5', main.locator('#bl-codigo'));
  await tenta('ler-boleto', async () => { await main.getByRole('button', { name: 'Ler código' }).click(); await espera(600); });
  await cap('tut-trazer-6', [main.locator('input[name=n]'), main.getByRole('button', { name: 'Criar conta a vencer' })]);
  await ir('trazer', { modo: 'arquivo' });
  await cap('tut-trazer-7', main.getByRole('button', { name: 'Escolher arquivos' }));
  await ir('trazer', { modo: 'guia' });
  await cap('tut-trazer-8', main.locator('input').first());
  await ir('visao');
  await tenta('lancar', async () => { await p.locator('nav.base .lancar').click(); await espera(500); });
  await cap('tut-trazer-9', [dlg.getByRole('button', { name: /Colar do banco/ }), dlg.getByRole('button', { name: /Importar extrato/ })], { embaixo: true, parado: true, margem: 8 });

  /* ---------- 3. Contas e automáticos ---------- */
  console.log('Contas e automáticos');
  await ir('compromissos');
  await cap('tut-contas-1', main.locator('#comp-novo'));
  await main.locator('#comp-novo').click(); await espera(500);
  const modo = v => dlg.locator('label').filter({ has: p.locator(`input[name=modo][value=${v}]`) });
  await cap('tut-contas-2', [modo('avisar'), modo('lancar')], { parado: true });
  await tenta('contas-form', async () => { await modo('avisar').click(); await dlg.locator('input[name=n]').fill('Internet'); await dlg.locator('input[name=v]').fill('119,90'); await dlg.locator('select[name=cat]').selectOption({ label: 'Moradia' });
    await dlg.locator('input[name=repete][value=mensal]').check(); await dlg.locator('input[name=dia]').fill('15'); });
  await cap('tut-contas-3', [dlg.locator('input[name=n]'), dlg.locator('input[name=v]')]);
  await cap('tut-contas-4', [dlg.locator('label').filter({ has: p.locator('input[name=repete][value=mensal]') }), dlg.locator('input[name=dia]')]);
  await tenta('contas-salvar', async () => { await dlg.getByRole('button', { name: 'Incluir', exact: true }).click(); await espera(700); });
  await cap('tut-contas-5', main.getByText('Internet').first());
  await ir('compromissos', { modo: 'cartoes' });
  await cap('tut-contas-6', [main.locator('#aba-parcelas'), main.locator('#aba-portabilidade')]);
  await ir('contratos');
  await cap('tut-contas-7', [main.getByRole('button', { name: 'Eu pago aluguel' }), main.getByRole('button', { name: 'Eu recebo aluguel' })]);

  /* ---------- 4. Lançamentos ---------- */
  console.log('Lançamentos');
  await ir('lancamentos');
  await cap('tut-lanc-1', main.locator('.chip-filtro', { hasText: 'Para revisar' }));
  await tenta('para-revisar', async () => { await main.locator('.chip-filtro', { hasText: 'Para revisar' }).click(); await espera(500); });
  await cap('tut-lanc-2', [main.locator('button.abre').first(), main.locator('select[id^=c]').first()]);
  await tenta('muda-centro', async () => { await main.locator('select[id^=c]').first().selectOption({ label: 'Moradia' }); await espera(600); });
  await cap('tut-lanc-3', main.locator('.chip-filtro', { hasText: 'Para revisar' }));
  await ir('lancamentos');
  await tenta('busca', async () => { await main.locator('#busca').fill('padaria'); await espera(500); });
  await cap('tut-lanc-4', main.locator('#busca'));
  await ir('lancamentos');
  await tenta('incluir', async () => { await main.getByRole('button', { name: 'Incluir lançamento' }).click(); await espera(500);
    await dlg.locator('input[name=date]').fill('2026-11-26'); await dlg.locator('select[name=dir]').selectOption({ label: 'Saída' });
    await dlg.getByLabel('Descrição').fill('PADARIA CENTRAL'); await dlg.locator('input[name=v]').fill('38,70'); await dlg.locator('select[name=cat]').selectOption({ label: 'Alimentação' }); });
  await cap('tut-lanc-5', [dlg.locator('input[name=date]'), dlg.locator('select[name=cat]')]);
  await tenta('incluir-ok', async () => { await dlg.getByRole('button', { name: 'Incluir', exact: true }).click(); await espera(900); });
  await cap('tut-lanc-6', p.locator('dialog[open]').getByText('O que fazer?').locator('xpath=..'));
  await tenta('repetido-escolha', async () => { await p.locator('dialog[open] label').filter({ hasText: 'São gastos diferentes' }).click(); await p.locator('dialog[open] button.pri').last().click(); await espera(600); });
  await ir('lancamentos', { modo: 'centros' });
  await cap('tut-lanc-7', [main.locator('h2', { hasText: 'Gastos em' }), main.getByRole('button', { name: 'Ver lançamentos' }).nth(2)]);
  await ir('lancamentos', { modo: 'repetidos' });
  await cap('tut-lanc-8', main.getByText('Nenhum lançamento repetido').first());

  /* ---------- 5. Plano do mês ---------- */
  console.log('Plano do mês');
  await ir('plano');
  await cap('tut-plano-1', main.locator('select#dor'));
  await tenta('dor', async () => { await main.locator('select#dor').selectOption({ index: 1 }); await espera(500); });
  await cap('tut-plano-2', main.getByText('Indicado para você').first().locator('xpath=..'));
  await cap('tut-plano-3', main.getByRole('button', { name: 'Usar este' }).first());
  await tenta('usar', async () => { await main.getByRole('button', { name: 'Usar este' }).first().click(); await espera(700); });
  await cap('tut-plano-4', main.getByText('Ainda cabe no mês', { exact: false }).first().locator('xpath=..'));
  await cap('tut-plano-5', main.locator('h2', { hasText: 'Os quatro grupos' }).locator('xpath=..'));
  await cap('tut-plano-6', main.locator('h2', { hasText: 'Semana a semana' }).locator('xpath=..'));
  await tenta('renda-meta', async () => { await main.getByRole('button', { name: 'Renda e meta' }).click(); await espera(500); await dlg.locator('input').first().fill('6.850,00'); });
  await cap('tut-plano-7', dlg.locator('input').first());

  /* ---------- 6. Metas e reserva ---------- */
  console.log('Metas e reserva');
  await ir('metas');
  await cap('tut-metas-1', main.getByText('Reserva de emergência', { exact: false }).first().locator('xpath=..'));
  await main.getByRole('button', { name: 'Nova meta' }).click(); await espera(500);
  await cap('tut-metas-2', dlg.locator('label').filter({ has: p.locator('input[name=tipo][value=caixinha]') }), { parado: true });
  await tenta('meta-continuar', async () => { await dlg.locator('input[name=tipo][value=caixinha]').check(); await dlg.getByRole('button', { name: 'Continuar' }).click(); await espera(600); });
  await tenta('meta-form', async () => { await dlg.locator('input[name=n]').fill('Viagem de férias'); await dlg.locator('input[name=alvo]').fill('6.000,00'); await dlg.locator('input[type=date]').first().fill('2027-07-31'); await dlg.locator('input[name=ini]').fill('500,00'); });
  await cap('tut-metas-3', [dlg.locator('input[name=n]'), dlg.locator('input[name=ini]')]);
  await tenta('meta-criar', async () => { await dlg.getByRole('button', { name: 'Criar meta' }).click(); await espera(700); });
  await cap('tut-metas-4', main.getByText('Viagem de férias').first().locator('xpath=..'));
  await ir('metas', { modo: 'anuais' });
  await cap('tut-metas-5', main.getByRole('button', { name: 'Nova despesa' }));
  await ir('metas', { modo: 'desafios' });
  await cap('tut-metas-6', main.getByText('Mês sem delivery').first().locator('xpath=..'));

  /* ---------- 7. Casa e família ---------- */
  console.log('Casa e família');
  await ir('dividir');
  await cap('tut-casa-1', main.getByRole('button', { name: 'Incluir a primeira pessoa' }));
  await main.getByRole('button', { name: 'Incluir a primeira pessoa' }).click(); await espera(500);
  await tenta('pessoa1', async () => { await dlg.locator('input[name=nome]').fill('Ana'); await dlg.locator('input[name=renda]').fill('4.200,00'); });
  await cap('tut-casa-2', [dlg.locator('input[name=nome]'), dlg.locator('input[name=renda]')]);
  await tenta('pessoa1-ok', async () => { await dlg.getByRole('button', { name: 'Incluir', exact: true }).click(); await espera(600); });
  await tenta('pessoa2', async () => { await main.getByRole('button', { name: 'Incluir pessoa' }).click(); await espera(500); await dlg.locator('input[name=nome]').fill('Bruno'); await dlg.locator('input[name=renda]').fill('2.800,00'); await dlg.getByRole('button', { name: 'Incluir', exact: true }).click(); await espera(600); });
  await cap('tut-casa-3', [main.locator('h2', { hasText: 'Quem deve a quem' }), main.getByRole('button', { name: 'Marcar como acertado' })]);
  await cap('tut-casa-4', [main.locator('h3', { hasText: 'Saldo de cada pessoa' }), main.locator('summary', { hasText: 'Ver em tabela' })]);
  await tenta('regra', async () => { await main.locator('summary', { hasText: 'Ver o acordo' }).click(); await espera(400); await main.locator('input[name=regra][value=renda]').locator('xpath=ancestor::label[1]').click(); await espera(500); });
  const regra = v => main.locator(`input[name=regra][value=${v}]`).locator('xpath=ancestor::label[1]');
  await cap('tut-casa-5', [regra('igual'), regra('fixo')]);
  await ir('mesada');
  await cap('tut-casa-6', main.locator('#ms-incluir'));
  await main.locator('#ms-incluir').click(); await espera(500);
  await tenta('crianca', async () => { await dlg.locator('#ms-apelido').fill('Lulu'); await dlg.locator('label.ms-emoji-op').nth(1).click(); });
  await cap('tut-casa-7', [dlg.locator('#ms-apelido'), dlg.locator('label.ms-emoji-op').last()]);
  await tenta('crianca-resto', async () => { await dlg.locator('#ms-idade').fill('9'); await dlg.locator('#ms-freq').selectOption({ label: 'Toda semana' }); await dlg.locator('#ms-valor').fill('9,00'); await espera(300); });
  await cap('tut-casa-8', [dlg.locator('#ms-idade'), dlg.locator('#ms-valor')]);
  await tenta('crianca-ok', async () => { await dlg.locator('form button.pri').last().click(); await espera(700); });
  await cap('tut-casa-9', [main.getByText('Lulu', { exact: true }).first(), main.getByRole('button', { name: 'Mostrar para a criança' })]);

  /* ---------- 8. Investir ---------- */
  console.log('Investir');
  await ir('carteira');
  await cap('tut-investir-1', main.getByText('Total investido', { exact: false }).first().locator('xpath=..'));
  await tenta('composicao', async () => { await main.locator('summary', { hasText: 'Ver a composição' }).click(); await espera(500); });
  await cap('tut-investir-2', main.getByText('Composição', { exact: true }).locator('xpath=..'));
  await main.getByRole('button', { name: 'Adicionar investimento' }).click(); await espera(500);
  await tenta('invest-form', async () => { await dlg.locator('input').first().fill('CDB Banco Exemplo'); await dlg.getByLabel('Valor atual').fill('5.000,00'); });
  await cap('tut-investir-3', [dlg.locator('input').first(), dlg.getByLabel('Valor atual')]);
  await ir('cotacoes'); await espera(800);
  await cap('tut-investir-4', main.getByText('agora', { exact: false }).first().locator('xpath=..'));
  await ir('simuladores');
  await cap('tut-investir-5', [main.locator('#rf-valor'), main.locator('#rf-dias')]);
  await cap('tut-investir-6', [main.locator('h2', { hasText: 'Resultado' }), main.locator('h3', { hasText: 'CDB de 100% do CDI' })]);
  await ir('perfil');
  await cap('tut-investir-7', main.getByRole('button', { name: 'Refazer questionário' }));

  /* ---------- 9. Imposto de renda ---------- */
  console.log('Imposto de renda');
  await ir('imposto');
  await cap('tut-ir-1', [main.locator('#irpf-aba-declarar'), main.locator('#irpf-aba-documentos')]);
  await tenta('ir-respostas', async () => { const ns = await main.locator('input[id^=irpf-][id$=-nao]').all(); for (const i of ns) { await i.locator('xpath=..').click(); await espera(150); } });
  await cap('tut-ir-2', main.getByText(/precisa declarar/i).first().locator('xpath=..'));
  await tenta('despesas', async () => { await main.locator('#irpf-aba-despesas').click(); await espera(500); });
  await cap('tut-ir-3', [main.locator('h2', { hasText: 'Para conferir' }), main.getByRole('button', { name: 'É dedutível' }).first()]);
  await tenta('modelo', async () => { await main.locator('#irpf-aba-modelo').click(); await espera(500); await main.locator('input[name=trib]').fill('85.000,00'); await main.locator('input[name=inss]').fill('9.800,00'); await main.locator('input[name=retido]').fill('6.900,00'); await main.locator('input[name=dep]').fill('1'); await main.getByRole('button', { name: 'Calcular' }).click(); await espera(600); });
  await cap('tut-ir-4', main.getByText(/mais barato/).first().locator('xpath=..'));
  await tenta('documentos', async () => { await main.locator('#irpf-aba-documentos').click(); await espera(500); });
  await cap('tut-ir-5', main.getByText('documentos separados', { exact: false }).first());
  await ir('imposto', { modo: 'acoes' });
  await cap('tut-ir-6', [main.getByRole('button', { name: 'Escolher a planilha' }), main.getByRole('button', { name: 'Lançar à mão' })]);

  /* ---------- 10. Segurança ---------- */
  console.log('Segurança');
  await ir('seguranca');
  await cap('tut-seg-1', [main.getByText('Proteções', { exact: true }).first(), main.getByRole('button', { name: 'Fazer cópia' })]);
  await cap('tut-seg-2', main.getByRole('button', { name: 'Baixar cópia cifrada' }));
  await cap('tut-seg-3', main.locator('#trava-ligar'));
  await ir('seguranca', { modo: 'avisos' });
  await cap('tut-seg-4', [main.getByText('Exemplo com as suas contas').first().locator('xpath=preceding-sibling::*[1]'), main.getByRole('button', { name: /Permitir avisos/ })]);
  await ir('seguranca', { modo: 'antigolpe' });
  await cap('tut-seg-5', [main.locator('#ag-pix'), main.locator('#ag-sos')]);
  await ir('seguranca', { modo: 'funcoes' });
  await cap('tut-seg-6', [main.locator('.fn-item').nth(0), main.locator('.fn-item').nth(3)]);

  await b.close(); srv.close();
  if (FALHAS.length) console.log('\nFALHAS:\n' + FALHAS.join('\n'));
  const tutor = fs.readdirSync(DEP || OUT).filter(f => /^tut-.*\.jpg$/.test(f)), total = tutor.reduce((a, f) => a + fs.statSync(path.join(DEP || OUT, f)).size, 0);
  console.log(`\n${tutor.length} imagens em img/videos, ${(total / 1024 / 1024).toFixed(2)} MB.`);
  if (DEP) fs.writeFileSync(path.join(DEP, 'destaques.json'), JSON.stringify(DESTAQUES, null, 1));
  if (!SEM_JS && !DEP) atualizaJs();
})().catch(e => { console.error(e); srv.close(); process.exit(1); });

/** Troca o destaque de cada cena (na mesma linha do img) pelo que a captura mediu. */
function atualizaJs() {
  const arq = path.join(root, 'js', 'videos-tutoriais.js'); if (!fs.existsSync(arq)) return;
  let txt = fs.readFileSync(arq, 'utf8'), n = 0;
  txt = txt.split('\n').map(l => { const m = l.match(/img: 'img\/videos\/(tut-[\w-]+)\.jpg'/); if (!m || !(m[1] in DESTAQUES)) return l; const d = DESTAQUES[m[1]];
    const novo = d ? `destaque: { x: ${d.x}, y: ${d.y}, w: ${d.w}, h: ${d.h} }` : '';
    const re = /destaque: (\{[^}]*\}|D0)/;
    if (re.test(l)) { n++; return d ? l.replace(re, novo) : l.replace(/,\s*destaque: (\{[^}]*\}|D0)/, ''); }
    return l; }).join('\n');
  fs.writeFileSync(arq, txt); console.log(`${n} destaques atualizados em js/videos-tutoriais.js.`);
}
