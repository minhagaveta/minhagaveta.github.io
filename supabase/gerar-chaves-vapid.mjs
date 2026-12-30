// Gera o par de chaves VAPID das notificações (uma vez só). Uso: node supabase/gerar-chaves-vapid.mjs
// A pública vai em js/config.js (VAPID_PUBLIC_KEY) e nos secrets; a privada vai SÓ nos secrets do Supabase.
import { gerarVapid } from './functions/enviar-avisos/webpush.js';
const v = await gerarVapid(), segredo = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
console.log(`VAPID_PUBLIC_KEY=${v.publica}\nVAPID_PRIVATE_KEY=${v.privada}\nAVISOS_SEGREDO=${segredo}\n\nGuarde a chave privada e o segredo num lugar seguro. Não coloque os dois no código nem no chat.`);
