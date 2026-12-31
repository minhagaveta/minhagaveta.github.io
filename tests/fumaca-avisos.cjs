// Teste de fumaça da oferta de avisos ao instalar e do assistente de configuração (tela config-avisos).
// Nuvem simulada (Supabase falso), app "instalado" (matchMedia display-mode standalone) e Notification/PushManager simulados.
// Parte 1: cartão no primeiro uso instalado, sem pedir permissão sozinho; "Agora não" lembrado; volta depois de 14 dias;
//          "Ativar avisos" com o servidor ainda sem chave; inscrição automática quando app_config passa a ter a chave.
// Parte 2: assistente sem nenhum segredo: SQL só com o endereço do projeto, código da função, links dos arquivos prontos,
//          Testar agora chama { iniciar: true } (a função cria as chaves) e confere app_config.
// Uso: CHROME=/tmp/chromium node tests/fumaca-avisos.cjs [pasta-de-imagens|-]   (CELULAR=1 para tela de celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '', PW = 'uma frase bem longa 1', cel = process.env.CELULAR ? '-cel' : '';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2', sql: 'text/plain', ts: 'text/plain', txt: 'text/plain' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
const NUVEM = 'https://falsoprojeto01.supabase.co', UID = '11111111-2222-3333-4444-555555555555';
const ok = (c, m) => { if (!c) throw new Error('Falhou: ' + m); console.log('  ok: ' + m); };
const DIA = 864e5;

// O navegador do celular: app instalado, notificações e push simulados (tudo em window.__push).
function simula() {
  const P = window.__push = { mostradas: [], sub: null, perm: localStorage.getItem('__perm') || 'default', pedidos: 0 };
  window.Notification = class { static get permission() { return P.perm; } static async requestPermission() { P.pedidos++; P.perm = 'granted'; localStorage.setItem('__perm', 'granted'); return 'granted'; } constructor(t, o) { P.mostradas.push([t, o?.body]); } };
  window.PushManager = function () {};
  const mm = window.matchMedia.bind(window);
  window.matchMedia = q => /display-mode:\s*standalone/.test(q) ? { matches: true, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false } : mm(q);
  const reg = { scope: location.origin + '/', showNotification: async (t, o) => { P.mostradas.push([t, o?.body]); },
    pushManager: { getSubscription: async () => P.sub, subscribe: async o => { const k = o.applicationServerKey; P.sub = { options: { applicationServerKey: k.buffer || k }, toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/aparelho-de-teste', keys: { p256dh: 'B' + 'A'.repeat(86), auth: 'abcdefghijklmnopqrstuv' } }), unsubscribe: async () => { P.sub = null; return true; } }; return P.sub; } } };
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { register: async () => reg, getRegistration: async () => reg, ready: Promise.resolve(reg), addEventListener() {}, controller: null } });
}

(async () => {
  if (shots) fs.mkdirSync(shots, { recursive: true });
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, br = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), errs = [];
  // Supabase falso: guarda o cofre, responde app_config com a chave quando `nuvem.chave` existe e simula a Edge Function.
  const nuvem = { chave: '', rpc: [], vault: null, diag: null, fn: 0, pedidos: [], inicios: [] };
  const c = await br.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } });
  await c.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: url });
  const p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on('pageerror', e => errs.push('pageerror: ' + e.message)); p.on('console', m => m.type() === 'error' && !/status of (401|404)/.test(m.text()) && !(nuvem.erro500 && /status of 500/.test(m.text())) && errs.push('console: ' + m.text()));
  p.on('request', q => nuvem.pedidos.push(q.url() + ' ' + (q.postData() || '')));
  await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); localStorage.setItem('gaveta-visao-mais', '1'); localStorage.setItem('gaveta-detalhes-abertos', '1'); localStorage.setItem('gaveta-sem-redirecionar', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); localStorage.setItem('gaveta-novidades-vistas', '2026-12-30'); } catch {} });
  await p.addInitScript(simula);
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: `export const SUPABASE_URL="${NUVEM}",SUPABASE_ANON_KEY="sb_publishable_teste",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="",VAPID_PUBLIC_KEY="";` }));
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br|api\.bcb\.gov\.br|brapi\.dev|api\.coingecko\.com)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' }));
  await p.route(NUVEM + '/**', async r => {
    const u = new URL(r.request().url()), m = r.request().method(), corpo = r.request().postData(), cors = { 'access-control-allow-origin': '*' }, json = (b, s = 200) => r.fulfill({ status: s, contentType: 'application/json', headers: cors, body: JSON.stringify(b) });
    if (m === 'OPTIONS') return r.fulfill({ status: 200, headers: { ...cors, 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (u.pathname === '/auth/v1/signup' || u.pathname === '/auth/v1/token') return json({ access_token: 'eyJfalso', refresh_token: 'r', expires_in: 3600, user: { id: UID } });
    if (u.pathname === '/rest/v1/vaults' && m === 'GET') return json(nuvem.vault ? [nuvem.vault] : []);
    if (u.pathname === '/rest/v1/vaults' && m === 'POST') { const b = JSON.parse(corpo); nuvem.vault = { payload: b.payload, rev: 1 }; return r.fulfill({ status: 201, headers: cors, body: '' }); }
    if (u.pathname === '/rest/v1/vaults' && m === 'PATCH') { const b = JSON.parse(corpo); nuvem.vault = { payload: b.payload, rev: b.rev }; return json([{ rev: b.rev }]); }
    if (u.pathname === '/rest/v1/app_config') return nuvem.chave ? json([{ valor: nuvem.chave }]) : json({ code: 'PGRST205', message: 'tabela não existe' }, 404);
    if (u.pathname.startsWith('/rest/v1/rpc/push_')) { nuvem.rpc.push([u.pathname.slice(13), JSON.parse(corpo || '{}')]); return json(u.pathname.endsWith('regravar') ? JSON.parse(corpo).p_itens.length : null); }
    if (u.pathname === '/functions/v1/enviar-avisos') {
      const b = JSON.parse(corpo || '{}');
      if (b.iniciar || b.diagnostico) { nuvem.inicios.push(b); if (!nuvem.diag) return json({ message: 'not found' }, 404); if (b.iniciar && nuvem.diag[0] === 200) nuvem.chave = nuvem.diag[1].vapid; return json(nuvem.diag[1], nuvem.diag[0]); }
      nuvem.fn++; return json({ enviados: 1, falhas: 0, apagadas: 0 });
    }
    return json({});
  });
  const foto = async nome => { if (shots) await p.screenshot({ path: path.join(shots, nome + cel + '.png'), fullPage: false }); };
  const cartao = () => p.locator('dialog.avisos-oferta');
  const fechaOutras = async () => { for (const d of await p.locator('dialog[open]:not(.avisos-oferta)').all()) await d.evaluate(x => x.close()); };
  const oferta = () => p.evaluate(() => JSON.parse(localStorage.getItem('gaveta-avisos-cartao') || '{}'));

  /* ---------- Parte 1: oferta ao instalar ---------- */
  console.log('Oferta ao instalar' + cel);
  await p.goto(url);
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const x of await p.locator('form input[type=checkbox]').all()) await x.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor(); await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(600); await fechaOutras();
  await cartao().waitFor({ state: 'visible', timeout: 15000 });
  ok(await cartao().getByText('Quer receber avisos de contas e do resumo do mês?').count() === 1, 'cartão aparece no primeiro uso como app instalado');
  ok(await cartao().locator('.notif-exemplo').count() === 1, 'cartão mostra um exemplo de aviso');
  ok(await p.evaluate(() => window.__push.pedidos) === 0 && await p.evaluate(() => Notification.permission) === 'default', 'não pediu a permissão sozinho');
  await foto('oferta');
  await cartao().getByRole('button', { name: 'Agora não' }).click(); await p.waitForTimeout(300);
  ok(await cartao().count() === 0 && (await oferta()).vezes === 1, '"Agora não" fecha e fica lembrado');
  await p.reload(); await p.locator('main h1').waitFor(); await p.waitForTimeout(4500);
  ok(await cartao().count() === 0, 'ao reabrir, não oferece de novo antes de 14 dias');
  await p.evaluate(d => { const o = JSON.parse(localStorage.getItem('gaveta-avisos-cartao')); o.em -= d; localStorage.setItem('gaveta-avisos-cartao', JSON.stringify(o)); }, 15 * DIA);
  await p.reload(); await p.locator('main h1').waitFor(); await fechaOutras();
  await cartao().waitFor({ state: 'visible', timeout: 15000 });
  ok(true, 'volta a oferecer depois de 14 dias');
  await cartao().getByRole('button', { name: 'Ativar avisos' }).click();
  await cartao().getByRole('heading', { name: 'Avisos ativados' }).waitFor();
  ok(await p.evaluate(() => window.__push.pedidos) === 1, 'pediu a permissão só no toque');
  ok(await cartao().getByText('ficam disponíveis quando a Gaveta terminar de configurar o servidor de avisos').count() === 1, 'diz com honestidade que falta o servidor de avisos');
  ok(!nuvem.rpc.some(x => x[0] === 'push_inscrever'), 'sem chave, não tenta inscrever');
  await foto('oferta-sem-servidor');
  await cartao().getByRole('button', { name: 'Entendi' }).click(); await p.waitForTimeout(300);
  const o2 = await oferta(); ok(o2.aceita === true && o2.vezes === 2, 'aceite lembrado');
  await p.evaluate(() => { location.hash = 'notificacoes'; }); await p.waitForTimeout(800);
  ok(await p.getByText('Este aparelho já está na espera').count() === 1, 'tela Notificações: aparelho na espera');
  ok(await p.getByRole('link', { name: /Para quem administra a Gaveta/ }).count() === 1, 'link discreto para quem administra');
  await foto('notif-espera');
  // O dono termina a configuração: app_config passa a ter a chave. Na próxima abertura, o aparelho se inscreve sozinho.
  nuvem.chave = 'BA3OaxsV-SLgixt-7I2COz8EWOz-qCvMgULmTyojFQIacjN-5j5TGJ-htFY7wUwE_NQ3yWZkCP7-LApEN_de87c';
  await p.evaluate(() => { location.hash = 'visao'; }); await p.reload(); await p.locator('main h1').waitFor();
  await p.waitForFunction(() => window.__push.sub !== null, null, { timeout: 10000 }); await p.waitForTimeout(800);
  const insc = nuvem.rpc.find(x => x[0] === 'push_inscrever');
  ok(insc && insc[1].p_endpoint.startsWith('https://fcm.googleapis.com/'), 'inscrição automática quando app_config tem a chave');
  ok(nuvem.rpc.some(x => x[0] === 'push_regravar'), 'fila gravada depois da inscrição automática');
  ok(await p.evaluate(() => window.__push.pedidos) === 0, 'sem pedir a permissão de novo (nesta abertura)');
  ok(await p.evaluate(() => localStorage.getItem('gaveta-vapid-publica')) === nuvem.chave, 'chave pública guardada (é pública)');
  ok(await cartao().count() === 0, 'sem cartão de novo');
  await p.evaluate(() => { location.hash = 'notificacoes'; }); await p.waitForTimeout(800);
  ok(await p.getByText('Ligadas', { exact: true }).count() === 1, 'tela Notificações mostra Ligadas');
  ok(await p.getByRole('link', { name: /Para quem administra a Gaveta/ }).count() === 0, 'com a chave, o link de quem administra some');

  /* ---------- Parte 2: assistente de configuração ---------- */
  console.log('Assistente de configuração' + cel);
  nuvem.pedidos.length = 0;
  await p.evaluate(() => { location.hash = 'config-avisos'; }); await p.waitForTimeout(600);
  ok(await p.locator('main h1', { hasText: 'Configurar os avisos' }).count() === 1, 'tela config-avisos abre');
  ok(await p.getByText('Para quem administra a Gaveta.').count() === 1, 'avisa que é só para quem administra');
  await foto('config-antes');
  ok(await p.getByRole('button', { name: /Gerar/ }).count() === 0 && await p.locator('.cfg-avisos input').count() === 0, 'sem gerar chaves nem campos de valores secretos');
  ok(await p.getByText(/Edge Function Secrets|Passo 4/).count() === 0, 'sem passo de secrets');
  ok((await p.locator('.cfg-avisos h2').allInnerTexts()).join('|') === 'Passo 1. Banco de dados (SQL Editor)|Passo 2. Função que manda os avisos (Edge Functions)|Passo 3. Testar', 'três passos: SQL, função, testar');
  await p.locator('.cfg-bloco textarea').first().waitFor();
  const sql = await p.locator('.cfg-bloco textarea').first().inputValue(), codigo = await p.locator('.cfg-bloco textarea').nth(1).inputValue();
  const literais = (sql.replace(/--.*$/gm, '').match(/'[^']*'/g) || []).filter(t => /^'(?!\/)[A-Za-z0-9_\-+/=]{24,}'$/.test(t));
  ok(sql.includes(`vault.create_secret('${NUVEM}', 'gaveta_url')`) && literais.length === 0 && !/create_secret\('[^']*', 'gaveta_avisos_segredo'\)/.test(sql), 'SQL só com o endereço do projeto, sem nenhum segredo escrito');
  ok(sql.includes('create table if not exists public.avisos_privado') && sql.includes("cron.schedule('gaveta-enviar-avisos'") && sql.includes('gen_random_uuid()'), 'SQL inclui o notificacoes.sql inteiro (segredo sorteado no banco)');
  ok(codigo.includes('Deno.serve') && codigo.includes('avisos_vapid_guardar') && !/^import /m.test(codigo), 'código da função em arquivo único');
  ok(await p.getByRole('link', { name: 'SQL Editor do seu projeto' }).getAttribute('href') === 'https://supabase.com/dashboard/project/falsoprojeto01/sql/new', 'link direto para o SQL Editor do projeto');
  ok(await p.getByRole('link', { name: 'abrir o configurar-avisos.sql' }).getAttribute('href') === 'supabase/configurar-avisos.txt' && await p.getByRole('link', { name: 'abrir o arquivo único da função' }).getAttribute('href') === 'supabase/functions/enviar-avisos/arquivo-unico.txt', 'links para os arquivos prontos no site');
  const estatico = await p.evaluate(async () => (await fetch('supabase/configurar-avisos.txt')).text());
  ok(estatico.includes('create table if not exists public.avisos_privado') && estatico.includes("'gaveta_url'"), 'arquivo pronto abre no site');
  await p.getByRole('button', { name: 'Copiar o SQL' }).click(); await p.waitForTimeout(200);
  ok(await p.evaluate(() => navigator.clipboard.readText()) === sql, 'Copiar põe o SQL na área de transferência');
  await foto('config-passos');
  // Testar: primeiro sem a função, depois com o Verify JWT ligado (o gateway recusa sem login), depois sem o SQL, depois certo.
  await p.getByRole('button', { name: 'Testar agora' }).click(); await p.getByText(/não foi encontrada/).waitFor();
  ok(nuvem.inicios.length === 1 && nuvem.inicios[0].iniciar === true, 'Testar agora chama a função com { iniciar: true }');
  nuvem.diag = [401, { code: 401, message: 'Missing authorization header' }];
  await p.getByRole('button', { name: 'Testar agora' }).click(); await p.getByText(/desligue o Verify JWT/).waitFor();
  ok(await p.getByText(/desligue o Verify JWT/).count() === 1, 'teste: explica o Verify JWT ligado');
  nuvem.diag = [500, { erro: 'O banco ainda não tem a parte dos avisos.', codigo: 'sem-sql' }]; nuvem.erro500 = true; // resposta 500 esperada neste passo
  await p.getByRole('button', { name: 'Testar agora' }).click(); await p.getByText(/Rode o SQL do passo 1/).waitFor();
  ok(true, 'teste: explica que falta rodar o SQL'); nuvem.erro500 = false;
  const novaChave = 'BNxmLFI91bSC1SNmr1I6_8Juu0BcoZg3sj6R0UaLMvTngtfct0kcmbJtVHSYfySz8aerjDXkY2RpSGCJPYYW9a4';
  nuvem.chave = ''; nuvem.diag = [200, { pronto: true, vapid: novaChave, par: true, origem: 'banco', segredo: true }];
  await p.getByRole('button', { name: 'Testar agora' }).click(); await p.getByText(/Aviso enviado|entrou na fila/).waitFor();
  ok(await p.getByText(/criou e guardou as chaves dos avisos sozinha/).count() === 1, 'teste: a função criou as chaves sozinha');
  ok(await p.getByText(/O banco publica a chave pública/).count() === 1 && nuvem.fn >= 1, 'teste: app_config com a chave pública e aviso de teste enviado para este aparelho');
  ok(await p.evaluate(() => localStorage.getItem('gaveta-vapid-publica')) === novaChave, 'o aparelho passou a usar a chave nova');
  await foto('config-teste');
  // Nada secreto foi digitado, guardado ou enviado: a tela não tem campo de valor nem gera chave.
  const guardado = await p.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
  ok(!/privada|AVISOS_SEGREDO|gaveta_avisos_segredo/i.test(guardado), 'nada secreto no armazenamento do navegador');
  ok(!nuvem.pedidos.some(x => /VAPID_PRIVATE|AVISOS_SEGREDO|p_privada/.test(x)), 'nada secreto vai para a rede');

  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); process.exit(1); });
