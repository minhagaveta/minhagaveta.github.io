// Preencha os dois campos para usar contas na nuvem (veja README.md).
// Vazios: o app funciona só neste navegador, com o mesmo cofre cifrado.
// A chave "anon" é pública por natureza: quem protege os dados é a RLS do banco e a cifra no aparelho.
export const SUPABASE_URL = 'https://qthbeykryvuczjwecbuw.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_sXCoeah1OvqSQfzsPQDEbw_bXhctIII';
// Sessão: continua aberta por este tempo depois de entrar ou de tocar em Continuar conectado, mesmo recarregando a página (js/retomada.js).
export const LOCK_MINUTES = 45;
// Cópia automática no Google Drive: ID do cliente OAuth (tipo Aplicativo da Web) do projeto no Google Cloud. Vazio: a opção não aparece.
// Passo a passo em GOOGLE-DRIVE.md. O ID do cliente é público por natureza; nunca coloque aqui a chave secreta do cliente.
export const GOOGLE_CLIENT_ID = '';
// Notificações com o app fechado: chave pública VAPID (gerada por node supabase/gerar-chaves-vapid.mjs). Vazio: a tela avisa que falta configurar. Passo a passo em NOTIFICACOES.md.
export const VAPID_PUBLIC_KEY = '';
