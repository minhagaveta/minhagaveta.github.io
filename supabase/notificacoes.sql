-- Notificações da Gaveta (avisos no celular com o app fechado).
-- Execute no SQL Editor do Supabase DEPOIS do schema.sql. Pode ser executado de novo: não apaga dados.
-- Passo a passo completo em NOTIFICACOES.md.
--
-- O que o servidor guarda: para cada aparelho, o endereço de push que o navegador deu (endpoint + chaves públicas)
-- e, para cada aviso, só a hora de envio, o tipo e um texto JÁ CIFRADO no aparelho, com uma chave que nunca sai dele.
-- Ninguém no servidor consegue ler nome de conta nem valor.

-- ============================================================
-- 1. Tabelas
-- ============================================================
create table if not exists public.push_subscriptions (
  endpoint text primary key check (length(endpoint) <= 1000 and endpoint ~ '^https://(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)/'),
  user_id uuid not null references auth.users (id) on delete cascade,
  aparelho text not null check (aparelho ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'), -- id aleatório do aparelho (não identifica a pessoa)
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{80,100}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{16,30}$'),
  nome text not null default '' check (length(nome) <= 60), -- ex.: "Android", "iPhone"
  criado timestamptz not null default now(),
  unique (user_id, aparelho)
);
create index if not exists push_subscriptions_user on public.push_subscriptions (user_id);

-- A fila é por aparelho: cada aparelho tem a própria chave, então o texto cifrado de um não abre no outro.
create table if not exists public.push_queue (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  aparelho text not null check (aparelho ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
  send_at timestamptz not null,
  tipo text not null check (tipo in ('conta', 'fatura', 'anual', 'darf', 'meta', 'resumo', 'renovar', 'teste')),
  payload_cifrado text not null check (length(payload_cifrado) <= 3000),
  enviado_em timestamptz
);
create index if not exists push_queue_pendentes on public.push_queue (send_at) where enviado_em is null;
create index if not exists push_queue_dono on public.push_queue (user_id, aparelho);

alter table public.push_subscriptions enable row level security; alter table public.push_subscriptions force row level security;
alter table public.push_queue enable row level security;         alter table public.push_queue force row level security;

-- ============================================================
-- 2. Regras de acesso (RLS): cada pessoa só vê e mexe no que é seu
-- ============================================================
drop policy if exists "dono ve inscricoes" on public.push_subscriptions;
drop policy if exists "dono apaga inscricoes" on public.push_subscriptions;
drop policy if exists "dono ve a fila" on public.push_queue;
drop policy if exists "dono grava a fila" on public.push_queue;
drop policy if exists "dono apaga a fila" on public.push_queue;
create policy "dono ve inscricoes" on public.push_subscriptions for select to authenticated using ((select auth.uid()) = user_id);
create policy "dono apaga inscricoes" on public.push_subscriptions for delete to authenticated using ((select auth.uid()) = user_id);
create policy "dono ve a fila" on public.push_queue for select to authenticated using ((select auth.uid()) = user_id);
create policy "dono grava a fila" on public.push_queue for insert to authenticated with check ((select auth.uid()) = user_id and enviado_em is null);
create policy "dono apaga a fila" on public.push_queue for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.push_subscriptions, public.push_queue from anon, authenticated;
grant select, delete on public.push_subscriptions to authenticated;
grant select, insert, delete on public.push_queue to authenticated;

-- ============================================================
-- 2b. Configuração pública do app (app_config): o app lê daqui a chave pública VAPID, sem precisar publicar de novo.
--     Qualquer um pode LER (são dados públicos por natureza); só o dono (SQL Editor) ou o servidor podem gravar.
-- ============================================================
create table if not exists public.app_config (
  chave text primary key check (chave ~ '^[a-z0-9_]{1,40}$'),
  valor text not null check (length(valor) <= 500),
  atualizado timestamptz not null default now(),
  check (chave <> 'vapid_public_key' or valor ~ '^B[A-Za-z0-9_-]{86}$') -- 65 bytes em base64url, começando por 0x04
);
alter table public.app_config enable row level security; -- sem "force": o dono (SQL Editor) grava direto; anon e authenticated só leem
drop policy if exists "todos leem a configuracao publica" on public.app_config;
create policy "todos leem a configuracao publica" on public.app_config for select to anon, authenticated using (chave in ('vapid_public_key'));
revoke all on public.app_config from anon, authenticated;
grant select on public.app_config to anon, authenticated;
-- Para gravar a chave pública (o assistente da tela config-avisos já monta esta linha):
--   insert into public.app_config (chave, valor) values ('vapid_public_key', 'A-CHAVE-PUBLICA')
--   on conflict (chave) do update set valor = excluded.valor, atualizado = now();

-- ============================================================
-- 3. Funções chamadas pelo app (com o login da pessoa)
-- ============================================================
-- Liga as notificações num aparelho. O endpoint é único: se o aparelho já esteve ligado em outra conta, passa para esta
-- (quem tem o endpoint e as chaves é quem está com o navegador na mão).
create or replace function public.push_inscrever(p_aparelho text, p_endpoint text, p_p256dh text, p_auth text, p_nome text) returns void
language plpgsql security definer set search_path = '' as $$
declare eu uuid := (select auth.uid());
begin
  if eu is null then raise exception 'Entre de novo para ligar as notificações.'; end if;
  delete from public.push_subscriptions where endpoint = p_endpoint or (user_id = eu and aparelho = p_aparelho);
  if (select count(*) from public.push_subscriptions where user_id = eu) >= 10 then raise exception 'Limite de 10 aparelhos com notificações. Desligue em algum.'; end if;
  insert into public.push_subscriptions (endpoint, user_id, aparelho, p256dh, auth, nome) values (p_endpoint, eu, p_aparelho, p_p256dh, p_auth, left(coalesce(p_nome, ''), 60));
end $$;

-- Desliga num aparelho: apaga a inscrição e os avisos pendentes dele.
create or replace function public.push_desligar(p_aparelho text) returns void
language sql security invoker set search_path = '' as $$
  delete from public.push_queue where user_id = (select auth.uid()) and aparelho = p_aparelho and enviado_em is null;
  delete from public.push_subscriptions where user_id = (select auth.uid()) and aparelho = p_aparelho;
$$;

-- Regrava os avisos pendentes de um aparelho de uma vez só (apaga os antigos e grava os novos, numa transação).
-- p_itens: [{ "send_at": "...", "tipo": "conta", "payload_cifrado": "..." }]
create or replace function public.push_regravar(p_aparelho text, p_itens jsonb) returns integer
language plpgsql security invoker set search_path = '' as $$
declare eu uuid := (select auth.uid()); n integer;
begin
  if eu is null then raise exception 'Entre de novo para atualizar os avisos.'; end if;
  if jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) > 200 then raise exception 'Lista de avisos inválida (até 200).'; end if;
  if not exists (select 1 from public.push_subscriptions where user_id = eu and aparelho = p_aparelho) then raise exception 'As notificações não estão ligadas neste aparelho.'; end if;
  delete from public.push_queue where user_id = eu and aparelho = p_aparelho and enviado_em is null;
  insert into public.push_queue (user_id, aparelho, send_at, tipo, payload_cifrado)
    select eu, p_aparelho, (i->>'send_at')::timestamptz, i->>'tipo', i->>'payload_cifrado' from jsonb_array_elements(p_itens) i
    where (i->>'send_at')::timestamptz between now() - interval '1 hour' and now() + interval '40 days';
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.push_inscrever(text, text, text, text, text), public.push_desligar(text), public.push_regravar(text, jsonb) from public, anon;
grant execute on function public.push_inscrever(text, text, text, text, text), public.push_desligar(text), public.push_regravar(text, jsonb) to authenticated;

-- ============================================================
-- 4. Funções usadas só pela Edge Function enviar-avisos (chave secreta do servidor)
-- ============================================================
-- Separa os avisos que chegaram na hora e já os marca como enviados (dois envios ao mesmo tempo não repetem o aviso).
-- Também limpa: enviados há mais de 7 dias e pendentes que passaram da hora há mais de 1 dia.
-- p_user: só os de uma pessoa (botão "Mandar um aviso de teste agora").
create or replace function public.push_pegar(p_limite integer default 300, p_user uuid default null)
returns table (fila_id bigint, endpoint text, p256dh text, auth text, payload text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  delete from public.push_queue q where q.enviado_em < now() - interval '7 days' or (q.enviado_em is null and q.send_at < now() - interval '1 day');
  return query
  with prontos as (
    select q.id from public.push_queue q
    where q.enviado_em is null and q.send_at <= now() and (p_user is null or q.user_id = p_user)
    order by q.send_at limit least(greatest(p_limite, 1), 1000) for update skip locked
  ), marcados as (
    update public.push_queue q set enviado_em = now() from prontos where q.id = prontos.id returning q.id, q.user_id, q.aparelho, q.payload_cifrado
  )
  select m.id, s.endpoint, s.p256dh, s.auth, m.payload_cifrado from marcados m
  join public.push_subscriptions s on s.user_id = m.user_id and s.aparelho = m.aparelho;
end $$;

-- Apaga inscrições que o servidor de push disse que não existem mais (404 ou 410).
create or replace function public.push_apagar_inscricoes(p_endpoints text[]) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_subscriptions where endpoint = any (p_endpoints);
$$;

revoke all on function public.push_pegar(integer, uuid), public.push_apagar_inscricoes(text[]) from public, anon, authenticated;
grant execute on function public.push_pegar(integer, uuid), public.push_apagar_inscricoes(text[]) to service_role;

-- ============================================================
-- 5. Agendamento: a cada 5 minutos o banco chama a Edge Function, MAS só quando há aviso na hora.
--    Assim a função quase não é chamada (poucas vezes por dia), bem abaixo do limite do plano grátis.
--    Antes de executar esta parte, crie os dois segredos no Vault (o assistente da tela config-avisos já monta isso):
--      select vault.create_secret('https://SEU-PROJETO.supabase.co', 'gaveta_url');
--      select vault.create_secret('UM-TEXTO-ALEATORIO-LONGO', 'gaveta_avisos_segredo');
--    O mesmo texto aleatório vai no secret AVISOS_SEGREDO da Edge Function.
-- ============================================================
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

select cron.schedule('gaveta-enviar-avisos', '*/5 * * * *', $job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'gaveta_url') || '/functions/v1/enviar-avisos',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-avisos-segredo', (select decrypted_secret from vault.decrypted_secrets where name = 'gaveta_avisos_segredo')),
    body := '{}'::jsonb,
    timeout_milliseconds := 25000
  )
  where exists (select 1 from public.push_queue where enviado_em is null and send_at <= now());
$job$);

-- Para conferir:    select * from cron.job_run_details order by start_time desc limit 10;
-- Respostas da função (guardadas por 6 horas): select status_code, content from net._http_response order by created desc limit 10;
-- Para parar:       select cron.unschedule('gaveta-enviar-avisos');
