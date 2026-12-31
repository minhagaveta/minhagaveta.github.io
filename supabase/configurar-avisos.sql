-- Gaveta: configuração dos avisos com o app fechado (supabase/configurar-avisos.sql).
-- Cole tudo no SQL Editor do Supabase e clique em Run. Pode ser executado de novo: não apaga dados nem troca o que já existe.
-- Não tem nenhum segredo: o segredo do agendamento é sorteado pelo próprio banco e as chaves dos avisos são criadas pela
-- Edge Function enviar-avisos. O único valor de fora é o endereço do projeto, que é público.
-- Gerado a partir de supabase/notificacoes.sql e do SUPABASE_URL de js/config.js. Não edite aqui.

-- 1. Endereço do projeto, guardado no Vault do Supabase para o agendamento
create extension if not exists supabase_vault;
do $gaveta$ begin
  if not exists (select 1 from vault.secrets where name = 'gaveta_url') then
    perform vault.create_secret('https://qthbeykryvuczjwecbuw.supabase.co', 'gaveta_url');
  elsif (select decrypted_secret from vault.decrypted_secrets where name = 'gaveta_url' limit 1) is distinct from 'https://qthbeykryvuczjwecbuw.supabase.co' then
    perform vault.update_secret((select id from vault.secrets where name = 'gaveta_url' limit 1), 'https://qthbeykryvuczjwecbuw.supabase.co', 'gaveta_url');
  end if;
end $gaveta$;

-- 2. Tabelas, regras de acesso, segredo do agendamento, funções e agendamento (supabase/notificacoes.sql)
-- Notificações da Gaveta (avisos no celular com o app fechado).
-- Não rode este arquivo sozinho: use supabase/configurar-avisos.sql (este arquivo com o endereço do projeto no começo),
-- que o assistente da tela config-avisos também mostra pronto para copiar. Execute DEPOIS do schema.sql.
-- Pode ser executado de novo: não apaga dados e não troca segredos nem chaves que já existem. Passo a passo em NOTIFICACOES.md.
--
-- Nenhum segredo é escrito aqui nem copiado por pessoas: o segredo do agendamento é sorteado pelo próprio banco (parte 2c)
-- e o par de chaves VAPID é criado pela Edge Function enviar-avisos na primeira chamada. Os dois ficam na tabela privada
-- avisos_privado, que só a chave do servidor alcança (pelas funções da parte 4).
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
-- A chave pública é gravada aqui pela Edge Function (função avisos_vapid_guardar, parte 4), na primeira chamada.

-- ============================================================
-- 2c. Valores privados dos avisos (avisos_privado): o segredo do agendamento e o par de chaves VAPID.
--     Sem acesso nenhum para anon e authenticated (nem para a chave do servidor direto): sem permissões e RLS sem políticas.
--     Só as funções da parte 4 (security definer) leem e gravam, e só a chave do servidor pode chamá-las.
-- ============================================================
create table if not exists public.avisos_privado (
  chave text primary key check (chave in ('segredo', 'vapid')),
  valor text not null check (length(valor) between 32 and 1000),
  criado timestamptz not null default now()
);
alter table public.avisos_privado enable row level security; -- sem políticas: ninguém de fora lê nem grava
revoke all on public.avisos_privado from public, anon, authenticated, service_role;

-- Segredo do agendamento: sorteado aqui uma vez (64 caracteres de gen_random_uuid, gerador forte do Postgres), guardado nesta
-- tabela e no Vault, de onde o pg_cron o lê. Se o Vault já tinha um (configuração antiga, com o secret AVISOS_SEGREDO),
-- ele passa a valer também aqui. Rodar de novo não troca nada.
create extension if not exists supabase_vault;
do $gaveta$
declare s text := (select valor from public.avisos_privado where chave = 'segredo'); antigo text;
begin
  if s is null then
    antigo := (select decrypted_secret from vault.decrypted_secrets where name = 'gaveta_avisos_segredo' limit 1);
    s := case when antigo ~ '^[A-Za-z0-9_-]{32,200}$' then antigo else replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') end;
    insert into public.avisos_privado (chave, valor) values ('segredo', s) on conflict (chave) do nothing;
    s := (select valor from public.avisos_privado where chave = 'segredo');
  end if;
  if not exists (select 1 from vault.secrets where name = 'gaveta_avisos_segredo') then
    perform vault.create_secret(s, 'gaveta_avisos_segredo');
  elsif (select decrypted_secret from vault.decrypted_secrets where name = 'gaveta_avisos_segredo' limit 1) is distinct from s then
    perform vault.update_secret((select id from vault.secrets where name = 'gaveta_avisos_segredo' limit 1), s, 'gaveta_avisos_segredo');
  end if;
end $gaveta$;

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

-- Valores privados para a função: { "segredo": "...", "vapid": "{\"publica\":...,\"privada\":...}" } (o que existir).
create or replace function public.avisos_privado_ler() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(chave, valor), '{}'::jsonb) from public.avisos_privado;
$$;

-- Guarda o par VAPID se ainda não houver um (o primeiro que chegar fica: duas chamadas ao mesmo tempo não criam dois),
-- publica a chave pública em app_config e devolve o par que vale ({ publica, privada }).
create or replace function public.avisos_vapid_guardar(p_publica text, p_privada text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  if coalesce(p_publica, '') !~ '^B[A-Za-z0-9_-]{86}$' or coalesce(p_privada, '') !~ '^[A-Za-z0-9_-]{43}$' then raise exception 'Par de chaves VAPID fora do formato.'; end if;
  insert into public.avisos_privado (chave, valor) values ('vapid', jsonb_build_object('publica', p_publica, 'privada', p_privada)::text) on conflict (chave) do nothing;
  v := (select valor::jsonb from public.avisos_privado where chave = 'vapid');
  insert into public.app_config (chave, valor) values ('vapid_public_key', v->>'publica')
  on conflict (chave) do update set valor = excluded.valor, atualizado = now() where public.app_config.valor is distinct from excluded.valor;
  return v;
end $$;

-- Publica uma chave pública que a função recebeu pelos secrets antigos (VAPID_PUBLIC_KEY).
create or replace function public.avisos_publicar_chave(p_publica text) returns void
language sql security definer set search_path = '' as $$
  insert into public.app_config (chave, valor) values ('vapid_public_key', p_publica)
  on conflict (chave) do update set valor = excluded.valor, atualizado = now() where public.app_config.valor is distinct from excluded.valor;
$$;

revoke all on function public.push_pegar(integer, uuid), public.push_apagar_inscricoes(text[]), public.avisos_privado_ler(), public.avisos_vapid_guardar(text, text), public.avisos_publicar_chave(text) from public, anon, authenticated;
grant execute on function public.push_pegar(integer, uuid), public.push_apagar_inscricoes(text[]), public.avisos_privado_ler(), public.avisos_vapid_guardar(text, text), public.avisos_publicar_chave(text) to service_role;

-- ============================================================
-- 5. Agendamento: a cada 5 minutos o banco chama a Edge Function, MAS só quando há aviso na hora
--    (ou enquanto a chave pública ainda não existe: aí pede { "iniciar": true } para a função criar as chaves).
--    Assim a função quase não é chamada (poucas vezes por dia), bem abaixo do limite do plano grátis.
--    O endereço do projeto (gaveta_url, público) e o segredo (gaveta_avisos_segredo, parte 2c) vêm do Vault.
-- ============================================================
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

select cron.schedule('gaveta-enviar-avisos', '*/5 * * * *', $job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'gaveta_url') || '/functions/v1/enviar-avisos',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-avisos-segredo', (select decrypted_secret from vault.decrypted_secrets where name = 'gaveta_avisos_segredo')),
    body := jsonb_build_object('iniciar', not exists (select 1 from public.app_config where chave = 'vapid_public_key')),
    timeout_milliseconds := 25000
  )
  where exists (select 1 from public.push_queue where enviado_em is null and send_at <= now())
     or not exists (select 1 from public.app_config where chave = 'vapid_public_key');
$job$);

-- Para conferir:    select * from cron.job_run_details order by start_time desc limit 10;
-- Respostas da função (guardadas por 6 horas): select status_code, content from net._http_response order by created desc limit 10;
-- Para parar:       select cron.unschedule('gaveta-enviar-avisos');

select 'Pronto: avisos configurados no banco.' as resultado;
