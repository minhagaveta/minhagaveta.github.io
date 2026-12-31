// Teste de fumaça das notificações, com Notification, PushManager e service worker simulados.
// Parte 1: modo local (sem nuvem). Parte 2: nuvem simulada (Supabase falso) com a chave VAPID: liga, testa, muda escolhas e desliga.
// Uso: CHROME=/tmp/chromium node tests/fumaca-notificacoes.cjs [pasta-de-imagens|-]   (CELULAR=1 para tela de celular)
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '', PW = 'uma frase bem longa 1';
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2', ofx: 'text/plain', csv: 'text/csv', xlsx: 'application/octet-stream' };
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), f = path.join(root, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
const VAPID = 'BA3OaxsV-SLgixt-7I2COz8EWOz-qCvMgULmTyojFQIacjN-5j5TGJ-htFY7wUwE_NQ3yWZkCP7-LApEN_de87c';
const ok = (c, m) => { if (!c) throw new Error('Falhou: ' + m); console.log('  ok: ' + m); };

// Simula o que o navegador do celular oferece. Tudo fica em window.__push para o teste conferir.
function simula() {
  const P = window.__push = { mostradas: [], sub: null, perm: 'default' };
  window.Notification = class { static get permission() { return P.perm; } static async requestPermission() { P.perm = 'granted'; return 'granted'; } constructor(t, o) { P.mostradas.push([t, o?.body]); } };
  window.PushManager = function () {};
  const reg = { scope: location.origin + '/', showNotification: async (t, o) => { P.mostradas.push([t, o?.body]); },
    pushManager: { getSubscription: async () => P.sub, subscribe: async o => { const k = o.applicationServerKey; P.sub = { options: { applicationServerKey: k.buffer || k }, toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/aparelho-de-teste', keys: { p256dh: 'B' + 'A'.repeat(86), auth: 'abcdefghijklmnopqrstuv' } }), unsubscribe: async () => { P.sub = null; return true; } }; return P.sub; } } };
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { register: async () => reg, getRegistration: async () => reg, ready: Promise.resolve(reg), addEventListener() {}, controller: null } });
}

async function criaConta(p) {
  await p.getByRole('tab', { name: 'Criar conta' }).click(); await p.getByLabel('E-mail').fill('teste@exemplo.com'); await p.getByLabel('Crie uma senha').fill(PW); await p.getByLabel('Repita a senha').fill(PW); for (const c of await p.locator('form input[type=checkbox]').all()) await c.check(); await p.getByRole('button', { name: 'Criar conta' }).click();
  await p.getByRole('checkbox', { name: /Guardei/ }).check(); await p.getByRole('button', { name: 'Continuar' }).click();
  await p.getByText('Comece por aqui').waitFor();
  await p.getByRole('button', { name: 'Explorar com dados fictícios' }).click(); await p.waitForTimeout(1500);
  for (const d of await p.locator('dialog[open]').all()) await d.evaluate(x => x.close());
}
const foto = async (p, nome) => { if (shots) await p.screenshot({ path: path.join(shots, nome + '.png'), fullPage: true }); };

(async () => {
  await new Promise(k => srv.listen(0, k)); const url = `http://localhost:${srv.address().port}/`, br = await chromium.launch({ executablePath: process.env.CHROME || '/tmp/chromium' }), errs = [];
  const contexto = async () => { const c = await br.newContext(process.env.CELULAR ? { ...devices['Pixel 7'] } : { viewport: { width: 1280, height: 860 } }); const p = await c.newPage(); p.setDefaultTimeout(8000);
    p.on('pageerror', e => errs.push('pageerror: ' + e.message)); p.on('console', m => m.type() === 'error' && errs.push('console: ' + m.text()));
    await p.addInitScript(() => { try { localStorage.setItem('prumo-passo-a-passo-1', '1'); localStorage.setItem('gaveta-apresentacao-vista', '1'); localStorage.setItem('gaveta-visao-mais', '1'); localStorage.setItem('gaveta-detalhes-abertos', '1'); localStorage.setItem('gaveta-sem-redirecionar', '1'); localStorage.setItem('gaveta-passo-perfil', '1'); } catch {} }); await p.addInitScript(simula); return p; };

  /* ---------- Parte 1: modo local ---------- */
  console.log('Modo local');
  let p = await contexto();
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const SUPABASE_URL="",SUPABASE_ANON_KEY="",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="";' }));
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' })); // moedas (Visão geral e Cotações) sem rede
  await p.goto(url); await criaConta(p);
  await p.evaluate(() => { location.hash = 'ferramentas'; }); await p.waitForTimeout(400);
  ok(await p.getByText('Avisos no celular de contas').count() > 0, 'cartão em Ferramentas');
  await p.evaluate(() => { location.hash = 'notificacoes'; }); await p.waitForTimeout(500);
  ok(await p.getByText('a Gaveta precisa da nuvem ligada').count() === 1, 'explica que precisa da nuvem');
  ok(await p.locator('.notif-exemplo').count() === 1, 'mostra o exemplo antes de pedir permissão');
  ok(await p.evaluate(() => window.__push.perm) === 'default', 'não pediu permissão sozinho');
  await foto(p, 'local-antes');
  await p.getByRole('button', { name: 'Permitir avisos ao abrir o app' }).click(); await p.waitForTimeout(400);
  ok(await p.getByText('estão permitidos neste aparelho').count() === 1, 'permissão concedida');
  await p.getByRole('button', { name: 'Mostrar um aviso de teste aqui' }).click(); await p.waitForTimeout(300);
  ok((await p.evaluate(() => window.__push.mostradas)).some(m => m[0] === 'Aviso de teste'), 'aviso de teste mostrado aqui');
  await p.getByLabel(/3 dias antes/).check(); await p.waitForTimeout(400);
  ok(await p.getByLabel(/3 dias antes/).isChecked(), 'escolha salva');
  await foto(p, 'local-depois'); await p.context().close();

  /* ---------- Parte 2: nuvem simulada ---------- */
  console.log('Nuvem simulada');
  const rpc = []; let rev = 1, fn = 0;
  p = await contexto();
  await p.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: `export const SUPABASE_URL="https://falso.supabase.co",SUPABASE_ANON_KEY="sb_publishable_teste",LOCK_MINUTES=45,GOOGLE_CLIENT_ID="",VAPID_PUBLIC_KEY="${VAPID}";` }));
  await p.route(/^https:\/\/(economia\.awesomeapi\.com\.br|olinda\.bcb\.gov\.br)\//, r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: r.request().url().includes('olinda') ? '{"value":[]}' : '{}' })); // moedas (Visão geral e Cotações) sem rede
  await p.route('https://falso.supabase.co/**', async r => {
    const u = new URL(r.request().url()), m = r.request().method(), corpo = r.request().postData(), json = (b, s = 200) => r.fulfill({ status: s, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(b) });
    if (m === 'OPTIONS') return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (u.pathname === '/auth/v1/signup') return json({ access_token: 'eyJfalso', refresh_token: 'r', expires_in: 3600, user: { id: '11111111-2222-3333-4444-555555555555' } });
    if (u.pathname === '/rest/v1/vaults' && m === 'POST') return r.fulfill({ status: 201, headers: { 'access-control-allow-origin': '*' }, body: '' });
    if (u.pathname === '/rest/v1/vaults' && m === 'PATCH') return json([{ rev: ++rev }]);
    if (u.pathname.startsWith('/rest/v1/rpc/push_')) { rpc.push([u.pathname.slice(13), JSON.parse(corpo || '{}')]); return json(u.pathname.endsWith('regravar') ? JSON.parse(corpo).p_itens.length : null); }
    if (u.pathname === '/functions/v1/enviar-avisos') { fn++; return json({ enviados: 1, falhas: 0, apagadas: 0 }); }
    if (u.pathname === '/auth/v1/logout') return json({});
    return json([], 200);
  });
  await p.goto(url); await criaConta(p);
  // Uma conta a vencer amanhã, para ter o que avisar.
  await p.evaluate(() => { location.hash = 'contas'; }); await p.waitForTimeout(300);
  await p.getByRole('button', { name: 'Nova conta' }).first().click();
  const amanha = new Date(Date.now() + 864e5).getDate();
  await p.getByLabel('Nome').fill('Conta de luz'); await p.getByLabel('Dia do vencimento').fill(String(amanha)); await p.getByLabel('Valor (opcional)').fill('230,00');
  await p.getByRole('button', { name: 'Incluir' }).click(); await p.waitForTimeout(400);
  await p.evaluate(() => { location.hash = 'visao'; }); await p.waitForTimeout(600);
  ok(await p.getByText('Quer um aviso no celular').count() === 1, 'Visão geral oferece as notificações');
  await p.evaluate(() => { location.hash = 'notificacoes'; }); await p.waitForTimeout(600);
  ok(await p.getByText('Desligadas', { exact: true }).count() === 1, 'começa desligado');
  ok(/Conta de luz R\$ 230,00 vence/.test(await p.locator('.notif-exemplo').innerText()), 'exemplo usa a conta de verdade');
  await foto(p, 'nuvem-antes');
  await p.getByRole('button', { name: 'Ligar notificações neste aparelho' }).click(); await p.waitForTimeout(1200);
  const insc = rpc.find(x => x[0] === 'push_inscrever');
  ok(insc && insc[1].p_endpoint.startsWith('https://fcm.googleapis.com/') && /^[0-9a-f-]{36}$/.test(insc[1].p_aparelho), 'inscrição gravada no servidor');
  const reg1 = rpc.filter(x => x[0] === 'push_regravar').at(-1);
  ok(reg1 && reg1[1].p_itens.length > 0 && reg1[1].p_aparelho === insc[1].p_aparelho, 'fila gravada');
  ok(!JSON.stringify(reg1[1]).includes('luz') && !JSON.stringify(reg1[1]).includes('230'), 'servidor não recebe nome nem valor');
  ok(reg1[1].p_itens.every(i => /^\d{4}-\d{2}-\d{2}T/.test(i.send_at) && i.tipo && JSON.parse(i.payload_cifrado).ct), 'cada aviso: hora, tipo e texto cifrado');
  ok(reg1[1].p_itens.some(i => i.tipo === 'conta'), 'aviso da conta de luz na fila');
  // O texto cifrado abre com a chave guardada no IndexedDB deste aparelho.
  const aberto = await p.evaluate(async item => { const N = await import('./js/notificacoes-calc.js'); const db = await new Promise(k => { const r = indexedDB.open('gaveta-avisos', 1); r.onsuccess = () => k(r.result); });
    const reg = await new Promise(k => { const g = db.transaction('chaves').objectStore('chaves').getAll(); g.onsuccess = () => k(g.result[0]); }); return (await N.decifrarAviso(reg.key, item.payload_cifrado))?.texto; }, reg1[1].p_itens.find(i => i.tipo === 'conta'));
  ok(/Conta de luz R\$ 230,00 vence/.test(aberto), 'aparelho decifra: ' + aberto);
  ok(await p.getByText('Ligadas', { exact: true }).count() === 1, 'mostra Ligadas');
  await foto(p, 'nuvem-ligado');
  const antes = rpc.length;
  await p.getByRole('button', { name: 'Mandar um aviso de teste agora' }).click(); await p.waitForTimeout(800);
  ok(rpc.slice(antes).some(x => x[0] === 'push_regravar' && x[1].p_itens.some(i => i.tipo === 'teste')) && fn === 1, 'aviso de teste: fila + Edge Function');
  const n0 = rpc.filter(x => x[0] === 'push_regravar').length;
  await p.getByLabel(/Esconder os valores/).check(); await p.waitForTimeout(2500);
  ok(rpc.filter(x => x[0] === 'push_regravar').length > n0, 'depois de salvar, a fila é regravada');
  await p.getByRole('button', { name: 'Desligar neste aparelho' }).click(); await p.getByRole('dialog').getByRole('button', { name: 'Desligar' }).click(); await p.waitForTimeout(800);
  ok(rpc.some(x => x[0] === 'push_desligar') && await p.evaluate(() => window.__push.sub) === null, 'desligado no servidor e no navegador');
  ok(await p.getByText('Desligadas', { exact: true }).count() === 1, 'mostra Desligadas');
  await foto(p, 'nuvem-desligado');

  { // Tela enxuta: sem a chave que abre tudo, o resumo aparece no topo e o "Ver detalhes" começa fechado.
    const assert = require('assert'), vai = async t => { await p.evaluate(t => { location.hash = t; }, t); await p.waitForTimeout(500); };
    await p.evaluate(() => { localStorage.removeItem('gaveta-detalhes-abertos'); for (const k of Object.keys(localStorage)) if (k.startsWith('gaveta-det-')) localStorage.removeItem(k); });
    await vai('legal'); await vai('notificacoes');
    await p.locator('main .resumo-tela').first().waitFor();
    assert.ok(/Notificações.*Desligadas neste aparelho/.test(await p.locator('main .resumo-tela').first().textContent()), 'o que fica no topo');
    assert.ok(await p.locator('main details.ver-detalhes').count() > 0, 'tem Ver detalhes'); assert.equal(await p.locator('main details.ver-detalhes[open]').count(), 0, 'Ver detalhes começa fechado');
    await p.evaluate(() => localStorage.setItem('gaveta-detalhes-abertos', '1')); await vai('legal'); await vai('notificacoes');
  }
  await br.close(); srv.close();
  if (errs.length) { console.log('ERROS:\n' + [...new Set(errs)].join('\n')); process.exit(1); }
  console.log('OK, sem erros no console.');
})().catch(e => { console.error(e); process.exit(1); });
