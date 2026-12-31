# Notificações no celular

A Gaveta pode mandar avisos no celular, mesmo com o app fechado: "Luz R$ 230,00 vence amanhã", "A fatura do cartão Nubank fecha amanhã", "O DARF das ações de novembro vence em 5 dias".

A pessoa liga os avisos em **Ferramentas > Notificações** e escolhe o que quer receber: contas a vencer (3 dias antes, 1 dia antes e no dia), fatura do cartão fechando, despesa do ano chegando, DARF do mês, meta da semana e resumo do mês no dia 1. Também escolhe o horário e pode esconder os valores.

Para funcionar com o app fechado, a nuvem (Supabase) precisa estar ligada e o dono do app precisa fazer a configuração abaixo uma vez só. Sem ela, o app oferece só os avisos do dia **ao abrir o app**.

## Configurar em 5 minutos pelo navegador, sem copiar nenhum segredo

Para quem administra a Gaveta. Não precisa de terminal, de editar código nem de criar secrets: **ninguém copia ou cola chave, senha ou segredo**. O segredo do agendamento é sorteado pelo próprio banco quando o SQL roda, e o par de chaves VAPID é criado e guardado pela própria Edge Function na primeira chamada. Os textos que você copia só têm o endereço do projeto, que é público.

Abra **https://minhagaveta.github.io/#config-avisos** e entre com a sua conta da Gaveta (o mesmo assistente abre pelo link discreto "Para quem administra a Gaveta", na tela Notificações, enquanto o servidor de avisos não estiver configurado). São três passos:

1. **SQL Editor:** toque em **Copiar o SQL**, abra o SQL Editor pelo link do assistente (**New query**, se não abrir vazio), cole e clique em **Run**. Se o painel avisar de "operação destrutiva", confirme (são só as regras de acesso, `drop policy`). Deve aparecer "Pronto: avisos configurados no banco". O mesmo SQL está pronto no site: https://minhagaveta.github.io/supabase/configurar-avisos.sql (cópia que abre no navegador: `configurar-avisos.txt`).
2. **Edge Functions:** clique em **Deploy a new function** > **Via Editor**, dê o nome `enviar-avisos`, apague o exemplo, cole o código (botão **Copiar o código**) e clique em **Deploy function**. Depois, nos detalhes da função, desligue **Verify JWT** e salve. O mesmo código está pronto no site: https://minhagaveta.github.io/supabase/functions/enviar-avisos/arquivo-unico.ts (cópia que abre no navegador: `arquivo-unico.txt`).
3. **Testar agora:** o assistente chama a função com `{ "iniciar": true }` (ela cria as chaves na primeira vez e publica a pública na tabela `app_config`), confere se o banco já mostra a chave pública, diz o que falta em linguagem simples e manda um aviso de teste para o aparelho. Se você não tocar, o agendamento do banco faz a mesma inicialização sozinho em até 5 minutos depois de a função existir.

Pronto. Não precisa publicar o app de novo: os aparelhos que já tinham ativado os avisos leem a chave pública em `app_config` e se inscrevem sozinhos na próxima vez que abrirem a Gaveta.

Os dois arquivos prontos são gerados a partir dos originais: `node supabase/gerar-configurar-avisos.mjs` (usa `supabase/notificacoes.sql` e o `SUPABASE_URL` de `js/config.js`) e `node supabase/gerar-arquivo-unico.mjs` (junta `index.ts` e `webpush.js`). O teste `tests/avisos-config.test.js` avisa se algum ficou desatualizado.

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

## Onde ficam o segredo e as chaves

- **Tabela privada `avisos_privado`:** guarda o segredo do agendamento (linha `segredo`) e o par VAPID (linha `vapid`). Não tem permissão para `anon` nem `authenticated` (nem para a chave do servidor direto) e tem RLS ligada sem nenhuma política. Só três funções `security definer`, que só a chave do servidor pode chamar, mexem nela: `avisos_privado_ler()`, `avisos_vapid_guardar(publica, privada)` e `avisos_publicar_chave(publica)`.
- **Segredo do agendamento:** o SQL sorteia 64 caracteres com `gen_random_uuid()` (gerador forte do Postgres), guarda na tabela e no Vault (`gaveta_avisos_segredo`, que o pg_cron lê). Rodar o SQL de novo não troca nada. A função compara o cabeçalho `x-avisos-segredo` com o valor da tabela em tempo constante (compara os SHA-256 inteiros).
- **Chaves VAPID:** na primeira chamada (agendamento, `{ "iniciar": true }` ou aviso de teste), a função gera o par P-256 com o Web Crypto do Deno e chama `avisos_vapid_guardar`, que grava com `on conflict do nothing` e devolve o par que ficou. Duas chamadas ao mesmo tempo terminam usando o mesmo par. A chave pública vai para `app_config` (`vapid_public_key`), que qualquer aparelho pode ler.
- **E-mail dos serviços de push** (`VAPID_SUBJECT`): `mailto:gaveta.financeira@gmail.com`, sem precisar de secret.
- **Respostas sem login** (`{ "iniciar": true }` e `{ "diagnostico": true }`, este sem criar nada): só dizem se está pronto, a chave pública, se o par confere, de onde vêm as chaves e se o segredo existe. Nunca devolvem a privada nem o segredo.

### Configuração antiga (com secrets)

Quem já configurou com os secrets `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` e `AVISOS_SEGREDO` não precisa mudar nada: se os dois secrets VAPID existirem, valem eles (e o **Testar agora** publica a pública em `app_config`); `AVISOS_SEGREDO` continua abrindo o agendamento. Ao rodar o SQL novo, o segredo que já estava no Vault passa a valer também na tabela privada. Para passar a usar as chaves que a função cria, apague os secrets `VAPID_PUBLIC_KEY` e `VAPID_PRIVATE_KEY` (os aparelhos se inscrevem de novo sozinhos com a chave nova ao abrir o app).

### Linha de comando (opcional)

Faça depois de ligar a nuvem ([NUVEM.md](NUVEM.md)).

1. Rode `supabase/configurar-avisos.sql` no SQL Editor (ou `psql`). Se der erro sobre `pg_cron` ou `pg_net`, ligue o Cron em **Integrations > Cron** e a extensão `pg_net` em **Database > Extensions** e rode de novo.
2. Publique a função sem a verificação de JWT:
   ```
   supabase login
   supabase link --project-ref SEU-PROJETO
   supabase functions deploy enviar-avisos --no-verify-jwt
   ```
   Ela faz a própria checagem: aceita o agendamento com o segredo, uma pessoa logada pedindo o aviso de teste (e manda só os avisos dela) ou `{ "iniciar": true }`, que não manda nada. Com a verificação ligada, o agendamento é recusado.
3. Inicie: `curl -X POST https://SEU-PROJETO.supabase.co/functions/v1/enviar-avisos -H 'Content-Type: application/json' -d '{"iniciar":true}'` (ou espere a próxima rodada do agendamento).

O app lê a chave pública da tabela `app_config` a cada abertura e guarda a última lida no aparelho, para quando estiver sem internet. Só se a tabela não responder, ele usa `VAPID_PUBLIC_KEY` de `js/config.js`, que pode ficar vazio.

### Testar num celular

1. No Android, instale a Gaveta (Chrome > ⋮ > **Instalar app**) e entre.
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

- **Edge Functions:** o plano grátis inclui 500 mil chamadas por mês, sem cobrança pelo que passar disso (o Supabase pode restringir o projeto se o limite estourar sempre). O agendamento roda a cada 5 minutos, mas **só chama a função quando há aviso na hora** (ou enquanto a chave pública ainda não existe). Mesmo com muita gente, são no máximo 288 chamadas por dia (cerca de 8.600 por mês). Como os avisos saem nos horários escolhidos, na prática são bem menos.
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
- Variáveis que o Supabase já entrega à função (SUPABASE_URL e a chave do servidor): https://supabase.com/docs/guides/functions/secrets
- Agendar uma Edge Function com pg_cron, pg_net e Vault: https://supabase.com/docs/guides/functions/schedule-functions
- Vault (`vault.create_secret`, `vault.update_secret`): https://supabase.com/docs/guides/database/vault
- Cron (`cron.schedule` com o mesmo nome substitui o agendamento): https://supabase.com/docs/guides/cron/quickstart
- Verificação de JWT (opção nos detalhes da função): https://supabase.com/docs/guides/troubleshooting/edge-function-401-error-response e https://supabase.com/docs/guides/functions/function-configuration

**Assistente de configuração:** [abrir a tela config-avisos](https://minhagaveta.github.io/#config-avisos) (é preciso entrar na Gaveta).
