// Fumaça dos vídeos: player (tocar, pausar, cenas, voz, legendas, velocidade, fim, Esc), a apresentação na entrada e a tela "Vídeos e aulas".
// A voz do aparelho é simulada (o Chromium de teste pode não ter vozes). A tela é registrada aqui como o js/extras.js fará.
// Uso: CHROME=/tmp/chromium node tests/fumaca-videos.cjs [pasta-de-imagens|-]   (CELULAR=1 para tela de celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '', PW = 'uma frase bem longa 1';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });

// Voz simulada: cada frase "fala" em 120 ms; cancel interrompe. Com window.__semPtBr só há voz em inglês.
const VOZ_FALSA = () => {
  const log = window.__fala = { falas: [], cancelados: 0 }; let atual = null, fila = [], t = 0;
  const proxima = () => { if (atual || !fila.length) return; atual = fila.shift(); log.falas.push({ texto: atual.text, rate: atual.rate, lang: atual.lang, voz: atual.voice?.name || '' }); atual.onstart?.({});
    t = setTimeout(() => { const u = atual; atual = null; u.onend?.({}); proxima(); }, 120); };
  const vozes = () => window.__semPtBr ? [{ name: 'Samantha', lang: 'en-US', localService: true, default: true }] : [{ name: 'Samantha', lang: 'en-US', localService: true, default: true }, { name: 'Luciana', lang: 'pt-BR', localService: true }];
  const s = { speaking: false, paused: false, pending: false, getVoices: vozes, addEventListener() {}, removeEventListener() {},
    speak(u) { fila.push(u); proxima(); }, cancel() { log.cancelados++; clearTimeout(t); const u = atual; atual = null; fila = []; u?.onerror?.({ error: 'interrupted' }); }, pause() {}, resume() {} };
  Object.defineProperty(window, 'speechSynthesis', { value: s, configurable: true });
  window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; this.rate = 1; this.lang = ''; this.voice = null; } };
};

(async () => {
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, b = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), errs = [];
  const extras = fs.readFileSync(path.join(root, 'js/extras.js'), 'utf8');
  const comVideos = /videos\.js/.test(extras) ? extras : "import * as videos from './videos.js';\n" + extras.replace('const MODS = [', 'const MODS = [videos, ').replace("const NOMES = [", "const NOMES = ['videos', ");
  const contexto = async (o = {}) => {
    const c = await b.newContext({ ...(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }), ...(o.reduz ? { reducedMotion: 'reduce' } : {}) }), p = await c.newPage(); p.setDefaultTimeout(8000);
    p.on('pageerror', e => errs.push('pageerror: ' + e.message));
    p.on('console', m => { if (m.type() === 'error' && !(/Failed to load resource/.test(m.text()) && /api\.bcb\.gov\.br/.test(m.location()?.url || ''))) errs.push('console: ' + m.text()); });
    await p.route('https://api.bcb.gov.br/**', r => r.abort('internetdisconnected'));
    await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
    await p.route('**/js/extras.js', r => r.fulfill({ contentType: 'text/javascript', body: comVideos }));
    await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' }));
    await p.addInitScript(VOZ_FALSA);
    if (o.semPtBr) await p.addInitScript(() => { window.__semPtBr = true; });
    if (o.vista) await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); } catch {} });
    return [c, p];
  };
  const ok = (c, m) => { assert.ok(c, m); console.log('ok: ' + m); };
  const dlg = p => p.locator('dialog.vid-player[open]');
  const estado = p => p.evaluate(() => document.querySelector('dialog.vid-player')?.player?.estado);
  const contador = p => dlg(p).locator('.vid-contador').innerText();
  const fala = p => p.evaluate(() => window.__fala);
  const largura = async (p, m) => ok(await p.evaluate(() => { const d = document.querySelector('dialog.vid-player[open]'), w = innerWidth;
    return document.documentElement.scrollWidth <= w + 1 && (!d || (d.scrollWidth <= d.clientWidth + 1 && [...d.querySelectorAll('*')].every(e => { const r = e.getBoundingClientRect(); return !r.width || (r.right <= w + 1 && r.left >= -1); }))); }), 'sem rolagem para o lado' + (m ? ': ' + m : ''));
  const foto = async (p, n) => shots && await p.waitForTimeout(450) === undefined && p.screenshot({ path: path.join(shots, `videos-${n}.png`) });
  const espera = async (p, f, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await p.waitForTimeout(100); } return false; };

  /* ---------- 1. Tela de entrada: apresentação em vídeo antes do login ---------- */
  let [c, p] = await contexto();
  await p.goto(url);
  const btApr = p.getByRole('button', { name: 'Ver a apresentação em vídeo' });
  await btApr.waitFor(); ok(await btApr.isVisible(), 'botão "Ver a apresentação em vídeo" na entrada'); await foto(p, 'entrada');
  await btApr.click(); await dlg(p).waitFor();
  ok(await dlg(p).locator('.vid-titulo').innerText() === 'Conheça a Gaveta', 'player abre com o título');
  ok(await contador(p) === 'Cena 1 de 8', 'começa na cena 1 de 8');
  const leg1 = await dlg(p).locator('.vid-legenda').innerText();
  ok(/O mês acabou/.test(leg1) && await dlg(p).locator('.vid-legenda').getAttribute('aria-live') === 'polite', 'legenda da cena com aria-live');
  ok(await dlg(p).locator('.vid-abrir').isHidden(), 'sem "Abrir esta tela" antes do login');
  ok(await espera(p, async () => (await fala(p)).falas.length > 0), 'a voz começa a falar');
  let f = await fala(p); ok(f.falas[0].lang === 'pt-BR' && f.falas[0].voz === 'Luciana' && f.falas[0].texto === 'O mês acabou e o dinheiro sumiu?', 'fala em pt-BR com a voz pt-BR, frase por frase');
  ok(await espera(p, async () => await contador(p) === 'Cena 2 de 8'), 'ao terminar a fala, passa sozinho para a cena 2');
  await largura(p, 'player'); await foto(p, 'player');
  // pausa
  await dlg(p).getByRole('button', { name: 'Pausar', exact: true }).click();
  let e = await estado(p); ok(e.tocando === false, 'Pausar para'); const canc = (await fala(p)).cancelados, n0 = (await fala(p)).falas.length;
  ok(canc >= 1, 'pausar cancela a fala'); await p.waitForTimeout(1500);
  ok(await contador(p) === 'Cena 2 de 8' && (await fala(p)).falas.length === n0, 'pausado não fala nem avança');
  await dlg(p).getByRole('button', { name: 'Tocar', exact: true }).click(); ok((await estado(p)).tocando, 'Tocar continua');
  ok(await espera(p, async () => (await fala(p)).falas.length > n0), 'volta a falar depois do Tocar');
  // próxima e anterior (botões e setas)
  await dlg(p).getByRole('button', { name: 'Pausar', exact: true }).click();
  const cn = async () => (await estado(p)).cena;
  let antes = await cn(); await dlg(p).getByRole('button', { name: 'Próxima cena' }).click(); ok(await cn() === antes + 1, 'Próxima cena');
  await dlg(p).getByRole('button', { name: 'Voltar cena' }).click(); ok(await cn() === antes, 'Voltar cena');
  await p.keyboard.press('ArrowRight'); ok(await cn() === antes + 1, 'seta para a direita avança');
  await p.keyboard.press('ArrowLeft'); ok(await cn() === antes, 'seta para a esquerda volta');
  await p.evaluate(() => document.activeElement?.blur()); await p.keyboard.press(' '); ok((await estado(p)).tocando, 'espaço toca'); await p.keyboard.press(' '); ok(!(await estado(p)).tocando, 'espaço pausa');
  // foco preso no player
  let dentro = true; for (let i = 0; i < 14; i++) { await p.keyboard.press(i % 5 === 4 ? 'Shift+Tab' : 'Tab'); dentro &&= await p.evaluate(() => !!document.activeElement?.closest('dialog.vid-player')); }
  ok(dentro, 'Tab não sai do player');
  // Esc fecha e cancela a fala
  await dlg(p).getByRole('button', { name: 'Tocar', exact: true }).click(); await espera(p, async () => (await fala(p)).falas.length > n0 + 2);
  const c0 = (await fala(p)).cancelados; await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  ok(await p.locator('dialog.vid-player').count() === 0, 'Esc fecha o player e tira da página');
  const nEsc = (await fala(p)).falas.length; ok((await fala(p)).cancelados > c0, 'fechar cancela a fala');
  await p.waitForTimeout(900); ok((await fala(p)).falas.length === nEsc, 'depois de fechado, nada mais é falado');
  ok(await p.evaluate(() => document.activeElement?.textContent.includes('Ver a apresentação em vídeo')), 'o foco volta ao botão que abriu');

  // voz desligada, legendas desligadas, velocidade
  await btApr.click(); await dlg(p).waitFor();
  await dlg(p).getByRole('button', { name: 'Voz ligada' }).click();
  ok(await dlg(p).locator('.vid-voz').getAttribute('aria-pressed') === 'false', 'Voz desligada');
  ok(await dlg(p).locator('.vid-vel').innerText() === '1,25x', 'velocidade padrão 1,25x');
  await dlg(p).getByRole('button', { name: /^Velocidade/ }).click(); ok(await dlg(p).locator('.vid-vel').innerText() === '1,5x', 'velocidade 1,5x');
  const nSem = (await fala(p)).falas.length, cSem = await cn();
  ok(await espera(p, async () => await cn() > cSem, 9000), 'com a voz desligada avança pelo tempo estimado');
  ok((await fala(p)).falas.length === nSem, 'com a voz desligada nada é falado');
  await dlg(p).getByRole('button', { name: 'Legendas ligadas' }).click();
  ok(await dlg(p).locator('.vid-legenda-caixa').evaluate(x => getComputedStyle(x).visibility === 'hidden'), 'Legendas desligadas somem da tela');
  ok(await dlg(p).locator('.vid-leg').getAttribute('aria-pressed') === 'false', 'botão de legendas marca desligado');
  await dlg(p).getByRole('button', { name: 'Voz desligada' }).click();
  ok(await espera(p, async () => (await fala(p)).falas.length > nSem), 'voz religada volta a falar');
  ok((await fala(p)).falas.at(-1).rate === 1.5, 'a fala segue a velocidade (1,5x)');
  const prefs = await p.evaluate(() => JSON.parse(localStorage.getItem('gaveta-video-prefs')));
  ok(prefs.voz === true && prefs.legenda === false && prefs.vel === 1.5, 'preferências guardadas: ' + JSON.stringify(prefs));
  await dlg(p).getByRole('button', { name: 'Legendas desligadas' }).click(); await dlg(p).getByRole('button', { name: /^Velocidade/ }).click();
  ok((await p.evaluate(() => JSON.parse(localStorage.getItem('gaveta-video-prefs')))).vel === 1, 'velocidade volta a 1x');
  // até o fim
  await dlg(p).getByRole('button', { name: 'Pausar', exact: true }).click();
  const ultima = await p.evaluate(() => import('./js/videos-apresentacao.js').then(m => m.APRESENTACAO.cenas.length - 1)); while ((await cn()) < ultima) await p.keyboard.press('ArrowRight');
  await dlg(p).getByRole('button', { name: 'Próxima cena' }).click();
  ok(await dlg(p).locator('.vid-fim').isVisible() && /Fim do vídeo/.test(await dlg(p).locator('.vid-fim').innerText()), 'fim do vídeo');
  ok(await dlg(p).getByRole('button', { name: 'Ver de novo' }).first().isVisible() && await dlg(p).locator('.vid-fim').getByRole('button', { name: 'Fechar' }).isVisible(), 'botões "Ver de novo" e "Fechar" no fim');
  ok(await dlg(p).locator('.vid-fim-aviso').isHidden(), 'a apresentação não tem aviso');
  ok(await p.evaluate(() => JSON.parse(localStorage.getItem('gaveta-videos-vistos')).includes('apresentacao')), 'vídeo marcado como visto (só o id)');
  ok(await dlg(p).locator('.vid-progresso').getAttribute('aria-valuenow') === '100', 'barra de progresso em 100%');
  await largura(p, 'fim'); await foto(p, 'fim');
  await dlg(p).locator('.vid-fim').getByRole('button', { name: 'Ver de novo' }).click();
  ok(await contador(p) === 'Cena 1 de 8' && (await estado(p)).tocando, '"Ver de novo" recomeça tocando');
  await dlg(p).getByRole('button', { name: 'Fechar o vídeo' }).click(); await p.waitForTimeout(300); ok(await p.locator('dialog.vid-player').count() === 0, 'Fechar fecha');
  await c.close();

  /* ---------- 2. Aparelho sem voz em português: só legendas, com aviso ---------- */
  [c, p] = await contexto({ semPtBr: true, reduz: true });
  await p.goto(url); await p.getByRole('button', { name: 'Ver a apresentação em vídeo' }).click(); await dlg(p).waitFor();
  ok(/não tem voz em português/.test(await dlg(p).locator('.vid-aviso').innerText()), 'aviso curto quando não há voz pt-BR');
  ok(await espera(p, async () => (await estado(p)).cena === 1, 9000), 'sem voz, avança pelo tempo');
  ok((await fala(p)).falas.length === 0, 'sem voz pt-BR, nada é falado (nem em inglês)');
  ok(await dlg(p).locator('.vid-cena').evaluate(x => getComputedStyle(x).animationName === 'none'), 'movimento reduzido: sem animação de cena');
  await p.keyboard.press('Escape'); await c.close();

  /* ---------- 3. Dentro do app: tela "Vídeos e aulas" ---------- */
  [c, p] = await contexto({ vista: true });
  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const x of await p.locator('form input[type=checkbox]').all()) await x.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click(); await p.waitForTimeout(800);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
  const main = p.locator('main'), vai = async (k, params) => { await p.evaluate(([k, params]) => import('./js/app.js').then(m => m.app.ir(k, params || {})), [k, params]); await p.waitForTimeout(500); };
  // as telas dos botões "Abrir esta tela" existem
  const faltam = await p.evaluate(async () => { const [{ TELAS }, { EXTRAS }, { APRESENTACAO }, { VIDEOS: T }, { VIDEOS: A }, { redireciona }] = await Promise.all(['telas', 'extras', 'videos-apresentacao', 'videos-tutoriais', 'videos-aulas', 'navegacao'].map(m => import(`./js/${m}.js`)));
    return [APRESENTACAO, ...T, ...A].flatMap(v => v.cenas.filter(c => c.abrir).map(c => c.abrir[0])).filter(t => !TELAS[t] && !EXTRAS[t] && !redireciona(t)); });
  ok(faltam.length === 0, 'todas as telas de "Abrir esta tela" existem' + (faltam.length ? ': faltam ' + faltam : ''));
  await vai('videos');
  ok(await main.locator('h1').first().innerText() === 'Vídeos e aulas', 'tela "Vídeos e aulas" abre');
  const grupos = await main.locator('.vids-grupo h2').allInnerTexts(); ok(grupos.join('|') === 'Apresentação|Tutoriais|Videoaulas', 'três grupos: ' + grupos.join(', '));
  const qtd = await p.evaluate(() => import('./js/videos.js').then(m => m.todos().length));
  ok(await main.locator('.vids-cartao').count() === qtd, `um cartão por vídeo (${qtd})`);
  ok(/\d+ (s|min)/.test(await main.locator('.vids-cartao').first().innerText()), 'cartão com a duração estimada');
  ok(!/undefined|NaN|null|\[object/.test(await main.innerText()), 'sem lixo na tela');
  await largura(p, 'tela de vídeos'); await p.waitForTimeout(300); await foto(p, 'tela');
  // apresentação pelo resumo do topo; "Abrir esta tela" leva à tela
  await main.getByRole('button', { name: /Ver a apresentação/ }).click(); await dlg(p).waitFor();
  await dlg(p).getByRole('button', { name: 'Pausar', exact: true }).click();
  await p.keyboard.press('ArrowRight');
  ok(await dlg(p).locator('.vid-abrir').isVisible(), '"Abrir esta tela" aparece na cena com tela');
  await dlg(p).getByRole('button', { name: 'Abrir esta tela' }).click(); await p.waitForTimeout(500);
  ok(await p.locator('dialog.vid-player').count() === 0 && await p.evaluate(() => location.hash) === '#visao', '"Abrir esta tela" fecha o player e abre a tela (Início)');
  // uma videoaula até o fim: aviso
  await vai('videos');
  const aula = await p.evaluate(() => import('./js/videos.js').then(m => m.todos().find(v => v.tipo === 'aula')));
  if (aula) {
    await main.locator(`.vids-cartao[data-video="${aula.id}"]`).click(); await dlg(p).waitFor();
    await dlg(p).getByRole('button', { name: 'Pausar', exact: true }).click();
    for (let i = 0; i < aula.cenas.length; i++) await p.keyboard.press('ArrowRight');
    await dlg(p).getByRole('button', { name: 'Próxima cena' }).click().catch(() => {});
    ok(await dlg(p).locator('.vid-fim-aviso').innerText() === aula.aviso, 'videoaula mostra o aviso no fim');
    await largura(p, 'fim da aula'); await foto(p, 'aula-fim');
    await dlg(p).locator('.vid-fim').getByRole('button', { name: 'Fechar' }).click(); await p.waitForTimeout(400);
    ok(await main.locator(`.vids-cartao[data-video="${aula.id}"] .vids-visto`).count() === 1, 'cartão marca "Visto" depois de assistir');
  } else console.log('(sem videoaulas ainda: parte da aula pulada)');
  // abrir pelo endereço com params
  await vai('videos', { video: 'apresentacao' }); await dlg(p).waitFor(); ok(await dlg(p).locator('.vid-titulo').innerText() === 'Conheça a Gaveta', 'app.ir("videos", { video }) abre o vídeo');
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => import('./js/videos.js').then(m => typeof m.abrirApresentacao === 'function')), 'abrirApresentacao exportado');
  await c.close();

  await b.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log(`OK${process.env.CELULAR ? ' (celular)' : ''}: player de vídeo (voz, legendas, velocidade, cenas, fim, Esc), apresentação na entrada e tela de vídeos, sem erros no console.`);
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
