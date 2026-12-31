# Notificações no celular

A Gaveta pode mandar avisos no celular, mesmo com o app fechado: "Luz R$ 230,00 vence amanhã", "A fatura do cartão Nubank fecha amanhã", "O DARF das ações de novembro vence em 5 dias".

A pessoa liga os avisos em **Ferramentas > Notificações** e escolhe o que quer receber: contas a vencer (3 dias antes, 1 dia antes e no dia), fatura do cartão fechando, despesa do ano chegando, DARF do mês, meta da semana e resumo do mês no dia 1. Também escolhe o horário e pode esconder os valores.

Para funcionar com o app fechado, a nuvem (Supabase) precisa estar ligada e o dono do app precisa fazer a configuração abaixo uma vez só. Sem ela, o app oferece só os avisos do dia **ao abrir o app**.

## Configurar em 10 minutos pelo navegador

Para quem administra a Gaveta. Não precisa de terminal nem de editar código: um assistente dentro do app gera as chaves e monta tudo para copiar e colar no painel do Supabase. De preferência, faça num computador.

1. Abra **https://minhagaveta.github.io/#config-avisos** e entre com a sua conta da Gaveta. (O mesmo assistente abre pelo link discreto "Para quem administra a Gaveta" no fim do quadro "Neste aparelho", na tela Notificações, enquanto o servidor de avisos não estiver configurado.)
2. Toque em **Gerar as chaves**. A chave privada e o segredo são gerados no próprio navegador, não ficam guardados e não vão para a internet: só existem naquela tela até recarregar a página. Não recarregue até terminar.
3. **Passo 1 (SQL Editor):** toque em **Copiar o SQL**, abra o SQL Editor pelo link do assistente, cole e clique em **Run**. Se o painel avisar de "operação destrutiva", confirme (são só as regras de acesso). Deve aparecer "Pronto: avisos configurados no banco".
4. **Passo 2 (Edge Functions):** em **Edge Functions**, clique em **Deploy a new function** > **Via Editor**, dê o nome `enviar-avisos`, apague o exemplo, cole o código (botão **Copiar o código**) e clique em **Deploy function**. Depois, nos detalhes da função, desligue **Verify JWT**.
5. **Passo 3 (Edge Function Secrets):** crie os quatro secrets que o assistente mostra (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `AVISOS_SEGREDO`) e clique em **Save**.
6. **Passo 4:** toque em **Testar agora**. O assistente confere o banco, a função e os secrets, diz o que falta em linguagem simples e manda um aviso de teste para o aparelho.

Pronto. Não precisa publicar o app de novo: a chave pública fica na tabela `app_config` do banco, e os aparelhos que já tinham ativado os avisos se inscrevem sozinhos na próxima vez que abrirem a Gaveta.

O detalhe técnico, para quem quiser conferir ou fazer pela linha de comando, está abaixo.

## Como a pessoa ativa os avisos

Na primeira vez que a Gaveta é aberta como app instalado (pelo ícone na tela inicial), depois do login e da apresentação, aparece o cartão **"Quer receber avisos de contas e do resumo do mês?"**, com um exemplo. A permissão do navegador só é pedida no toque em **Ativar avisos**. **Agora não** fica lembrado: o cartão volta uma única vez, 14 dias depois. No iPhone, quando a Gaveta está aberta no Safari, o cartão explica como adicionar à Tela de Início (iOS 16.4 ou mais novo).

Com a permissão dada, os avisos do dia aparecem ao abrir o app e, se o servidor de avisos estiver configurado, o aparelho se inscreve para os avisos com o app fechado. Se ainda não estiver, o app diz isso e inscreve sozinho quando ficar pronto.

## Como funciona sem quebrar a cifra

Os dados da Gaveta são cifrados no aparelho. O servidor nunca pode ver valores nem nomes de contas, e os avisos seguem a mesma regra.

1. **Chave de notificação do aparelho.** Ao ligar os avisos, o aparelho cria uma chave própria (AES-GCM de 256 bits). Ela fica guardada só no armazenamento do navegador (IndexedDB `gaveta-avisos`) e não pode ser exportada nem pelo próprio app. Ela nunca é enviada.
2. **O app calcula os avisos.** Ao ligar, ao abrir o app e depois de cada gravação, o app calcula os avisos dos próximos 30 dias. Ele cifra o texto de cada um com essa chave e regrava a fila deste aparelho no servidor: apaga os pendentes e grava os novos. Se nada mudou, não grava.
3. **O servidor guarda quase nada.** Na tabela `push_queue` ficam só a conta, o aparelho (um código aleatório), a hora de envio, o tipo (`conta`, `fatura`, `anual`, `darf`, `meta`, `resumo`, `renovar`, `teste`) e o texto **já cifrado**. Na tabela `push_subscriptions` fica o endereço de push que o navegador deu (endpoint e duas chaves públicas).
4. **Na hora certa.** A cada 5 minutos, o banco confere se há aviso na hora. Se houver, chama a Edge Function `enviar-avisos`, que repassa o texto cifrado como carga do push (padrão Web Push com VAPID). O caminho até o celular ainda ganha uma segunda cifra, a do próprio Web Push, que o Google ou a Apple não conseguem abrir.
5. **O celular abre.** O service worker (`sw.js`) recebe o push, pega a chave no IndexedDB, decifra e mostra "Luz R$ 230,00 vence amanhã". Se não conseguir decifrar (por exemplo, porque os dados do navegador foram apagados), mostra "Você tem um aviso na Gaveta". Tocar no aviso abre o app na tela certa.

O servidor fica sabendo apenas **que** existe um aviso de um tipo em certo dia e hora, e em quais aparelhos a pessoa ligou os avisos. Ele não sabe de quê, de quanto nem de quem é a conta.

Cada aparelho tem a própria chave, então a fila é separada por aparelho: o texto cifrado para o celular não abre no computador. Os avisos usam as finanças pessoais (não as de grupos compartilhados).

Se a pessoa ficar quase um mês sem abrir o app, os avisos acabam. Por isso, o último aviso da fila, no 27º dia, pede para abrir a Gaveta.

## Passo a passo manual (linha de comando)

O assistente acima faz tudo isto. Use este caminho só se preferir o terminal. Faça depois de ligar a nuvem ([NUVEM.md](NUVEM.md)).

### 1. Gerar as chaves VAPID e o segredo

As chaves VAPID identificam o seu app para os serviços de push do Google, da Apple e da Mozilla. Num computador com Node 20 ou mais novo, na pasta do projeto:

```
node supabase/gerar-chaves-vapid.mjs
```

Aparecem três linhas: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` e `AVISOS_SEGREDO`. A chave pública pode ser divulgada. **A privada e o segredo não podem**: guarde-os num gerenciador de senhas e nunca os coloque no código nem no chat.

Outra opção é rodar `npx @pushforge/builder vapid`. Se usar outra ferramenta, a chave pública precisa estar no formato base64url de 65 bytes, que começa com `B`. A privada é o valor `d` de 32 bytes, também em base64url.

### 2. Rodar o SQL

1. No Supabase, abra **Integrations > Cron** e ligue o Cron. Depois abra **Database > Extensions**, procure `pg_net` e ligue. Se preferir, o próprio SQL tenta ligar os dois.
2. No **SQL Editor**, crie os dois segredos que o agendamento usa. Troque os valores pelo endereço do seu projeto e pelo `AVISOS_SEGREDO` do passo 1:
   ```sql
   select vault.create_secret('https://SEU-PROJETO.supabase.co', 'gaveta_url');
   select vault.create_secret('O-AVISOS_SEGREDO-DO-PASSO-1', 'gaveta_avisos_segredo');
   ```
3. Numa consulta nova, cole todo o arquivo `supabase/notificacoes.sql` e clique em **Run**. Ele cria as tabelas com as regras de acesso (cada pessoa só vê e mexe no que é seu), a tabela pública `app_config`, as funções e o agendamento a cada 5 minutos. O `schema.sql` não muda.
4. Grave a chave pública em `app_config` (é ela que os aparelhos leem):
   ```sql
   insert into public.app_config (chave, valor) values ('vapid_public_key', 'A-CHAVE-PUBLICA-DO-PASSO-1')
   on conflict (chave) do update set valor = excluded.valor, atualizado = now();
   ```

### 3. Criar os secrets da Edge Function

Abra **Edge Functions > Secrets** (ou **Project Settings > Edge Functions**) e crie:

| Nome | Valor |
|---|---|
| `VAPID_PUBLIC_KEY` | a chave pública do passo 1 |
| `VAPID_PRIVATE_KEY` | a chave privada do passo 1 |
| `VAPID_SUBJECT` | `mailto:` e um e-mail seu, por exemplo `mailto:voce@exemplo.com` (os serviços de push usam para avisar em caso de problema) |
| `AVISOS_SEGREDO` | o mesmo segredo do passo 1 (igual ao do Vault) |

Pela linha de comando: `supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:... AVISOS_SEGREDO=...`.

A URL do projeto e a chave secreta do servidor já chegam sozinhas na função. Não crie esses dois.

### 4. Publicar a Edge Function

A função fica em `supabase/functions/enviar-avisos/` (`index.ts` e `webpush.js`). Ela não usa bibliotecas de fora.

- **Pela linha de comando** (Supabase CLI), na pasta do projeto:
  ```
  supabase login
  supabase link --project-ref SEU-PROJETO
  supabase functions deploy enviar-avisos --no-verify-jwt
  ```
- **Pelo painel:** em **Edge Functions**, clique em **Deploy a new function** > **Via Editor**, com o nome `enviar-avisos`. Cole o arquivo `supabase/functions/enviar-avisos/arquivo-unico.ts` (o `index.ts` e o `webpush.js` juntos, porque o editor do painel trabalha com um arquivo) e clique em **Deploy function**. Depois de mudar `index.ts` ou `webpush.js`, gere o arquivo único de novo com `node supabase/gerar-arquivo-unico.mjs` (o teste `tests/avisos-config.test.js` avisa se ele ficou desatualizado).

Nos dois casos, **desligue a verificação de JWT** da função (a opção **Verify JWT** nos detalhes da função, no painel, ou com `--no-verify-jwt`). Ela faz a própria checagem: aceita só o agendamento com o `AVISOS_SEGREDO` ou uma pessoa logada pedindo o aviso de teste, e nesse caso manda só os avisos dela. Com a verificação ligada, o agendamento é recusado.

### 5. Chave pública no app (não precisa mais editar código)

O app lê a chave pública da tabela `app_config` (passo 2.4) a cada abertura e guarda a última lida no aparelho, para quando estiver sem internet. Só se a tabela não responder, ele usa `VAPID_PUBLIC_KEY` de `js/config.js`, que pode ficar vazio. Sem chave em nenhum dos dois, a tela de Notificações diz que os avisos com o app fechado ficam disponíveis quando a configuração terminar.

A Edge Function também responde a `{ "diagnostico": true }`, sem login: diz se os quatro secrets existem e se a pública e a privada formam um par (é o que o botão **Testar agora** do assistente usa). Ela não lê nem manda avisos nesse caso.

### 6. Testar

1. No celular Android, instale a Gaveta (Chrome > ⋮ > **Instalar app**) e entre.
2. Toque em **Ativar avisos** no cartão que aparece (ou abra **Conta > Notificações** e toque em **Ligar notificações neste aparelho**) e permita.
3. Toque em **Mandar um aviso de teste agora**. O aviso chega em alguns segundos.
4. Feche o app e espere um aviso de verdade. Para conferir no servidor:
   ```sql
   select * from cron.job_run_details order by start_time desc limit 10;
   select status_code, content from net._http_response order by created desc limit 10;
   ```
   Os registros da função ficam em **Edge Functions > enviar-avisos > Logs**. Eles nunca mostram o texto dos avisos.

## Custos

No plano grátis, tudo isto cabe com folga:

- **Edge Functions:** o plano grátis inclui 500 mil chamadas por mês, sem cobrança pelo que passar disso (o Supabase pode restringir o projeto se o limite estourar sempre). O agendamento roda a cada 5 minutos, mas **só chama a função quando há aviso na hora**. Mesmo com muita gente, são no máximo 288 chamadas por dia (cerca de 8.600 por mês). Como os avisos saem nos horários escolhidos, na prática são bem menos.
- **Banco:** cada aparelho guarda no máximo 200 avisos pendentes, de menos de 1 KB cada. Os enviados são apagados depois de 7 dias.
- **Cron e pg_net:** sem custo extra. O pg_net guarda as respostas por 6 horas.
- **Serviços de push** (Google, Apple, Mozilla): gratuitos.

## Limitações

- **iPhone e iPad:** só recebem com a Gaveta adicionada à Tela de Início (Safari > Compartilhar > **Adicionar à Tela de Início**), aberta por lá, e com iOS ou iPadOS 16.4 ou mais novo. No Safari comum, sem instalar, não funciona.
- **Android:** funciona no Chrome, de preferência com o app instalado na tela inicial. Com economia de bateria ou o modo "Não perturbe", o Android pode atrasar o aviso. Alguns fabricantes (como Xiaomi e Samsung) fecham apps em segundo plano: se os avisos atrasarem muito, tire o Chrome da otimização de bateria.
- **Horário:** o aviso sai em até 5 minutos depois do horário escolhido, no fuso do celular no momento em que os avisos foram calculados. Se o aviso não for entregue em 12 horas (celular desligado), o serviço de push descarta.
- **Entrega uma vez só:** a função marca o aviso como enviado antes de mandar. Se o serviço de push falhar naquela hora, aquele aviso se perde, e os próximos continuam.
- **Texto calculado antes:** o texto é montado quando o app regrava a fila. Se a conta for paga em outro aparelho, o aviso some quando este aparelho abrir o app de novo. O resumo do dia 1 é só um convite, porque o mês ainda não acabou quando a fila é gravada.
- **Aparelho com várias contas:** se alguém entrar com outra conta no mesmo navegador e ligar os avisos, o endereço de push passa para a conta nova.
- **Dados do navegador apagados:** a chave some, e os avisos chegam só como "Você tem um aviso na Gaveta". Basta desligar e ligar de novo na tela de Notificações.
- **Até 10 aparelhos por pessoa.**

## Documentação do Supabase usada

- Criar e publicar uma Edge Function pelo painel: https://supabase.com/docs/guides/functions/quickstart-dashboard
- Secrets das Edge Functions (página Edge Function Secrets): https://supabase.com/docs/guides/functions/secrets
- Agendar uma Edge Function com pg_cron, pg_net e Vault: https://supabase.com/docs/guides/functions/schedule-functions
- Vault (`vault.create_secret`, `vault.update_secret`): https://supabase.com/docs/guides/database/vault
- Cron (`cron.schedule` com o mesmo nome substitui o agendamento): https://supabase.com/docs/guides/cron/quickstart
- Verificação de JWT (opção nos detalhes da função): https://supabase.com/docs/guides/troubleshooting/edge-function-401-error-response e https://supabase.com/docs/guides/functions/function-configuration

**Assistente de configuração:** [abrir a tela config-avisos](https://minhagaveta.github.io/#config-avisos) (é preciso entrar na Gaveta).
