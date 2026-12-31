// Deixa a Gaveta abrir sem internet com a última versão baixada.
// Sempre tenta a rede primeiro, para cada atualização publicada chegar na hora; o cache só entra quando não há conexão.
// Não guarda dados: o cofre continua no armazenamento do navegador (ou na nuvem), sempre cifrado.
const CACHE = 'gaveta-arquivos-v5'; // áreas com telas de entrada e apresentação na entrada: trocar o nome faz os aparelhos baixarem tudo de novo
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
  e.respondWith(fetch(r, { cache: 'no-cache' }).then(res => {
    if (res.ok && res.type === 'basic') { const c = res.clone(); e.waitUntil(caches.open(CACHE).then(k => k.put(r, c))); }
    return res;
  }).catch(() => caches.match(r, { ignoreSearch: true }).then(m => m || Response.error())));
});

/* ---------- Notificações (veja NOTIFICACOES.md) ----------
   O aviso chega cifrado com a chave de notificação deste aparelho, guardada só aqui (IndexedDB "gaveta-avisos").
   O servidor nunca vê o texto. Sem a chave (outro aparelho, dados do navegador apagados), mostra um texto genérico. */
const AVISO_GENERICO = { titulo: 'Gaveta', texto: 'Você tem um aviso na Gaveta.', tela: 'visao', tag: 'gaveta-aviso' };
const lerChave = id => new Promise(ok => {
  try {
    const r = indexedDB.open('gaveta-avisos', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('chaves', { keyPath: 'id' });
    r.onerror = () => ok(null);
    r.onsuccess = () => { try { const g = r.result.transaction('chaves').objectStore('chaves').get(id); g.onsuccess = () => ok(g.result?.key || null); g.onerror = () => ok(null); } catch { ok(null); } };
  } catch { ok(null); }
});
const deB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function abrirAviso(texto) {
  try {
    const c = JSON.parse(texto); if (c?.v !== 1 || typeof c.a !== 'string') return AVISO_GENERICO;
    const chave = await lerChave(c.a); if (!chave) return AVISO_GENERICO;
    const claro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(c.iv), additionalData: new TextEncoder().encode('gaveta-aviso|1|' + c.a) }, chave, deB64(c.ct));
    const o = JSON.parse(new TextDecoder().decode(claro));
    return { titulo: String(o.t || 'Gaveta').slice(0, 80), texto: String(o.b || '').slice(0, 300), tela: /^[a-z0-9-]{1,30}$/.test(o.tela) ? o.tela : 'visao', tag: String(o.tag || 'gaveta-aviso').slice(0, 120) };
  } catch { return AVISO_GENERICO; }
}
self.addEventListener('push', e => {
  let texto = ''; try { texto = e.data ? e.data.text() : ''; } catch { /* carga ilegível: mostra o genérico */ }
  e.waitUntil(abrirAviso(texto).then(a => self.registration.showNotification(a.titulo, { body: a.texto, tag: a.tag, icon: 'icon-192.png', badge: 'icon-192.png', lang: 'pt-BR', data: { tela: a.tela } })));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const tela = /^[a-z0-9-]{1,30}$/.test(e.notification.data?.tela || '') ? e.notification.data.tela : 'visao', url = new URL('./#' + tela, self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async cs => {
    const c = cs.find(x => x.url.startsWith(self.registration.scope));
    if (c) { await c.focus(); try { await c.navigate(url); } catch { c.postMessage({ gavetaTela: tela }); } return; }
    return self.clients.openWindow(url);
  }));
});
