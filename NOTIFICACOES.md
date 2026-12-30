# Notificações no celular

A Gaveta pode mandar avisos no celular, mesmo com o app fechado: "Luz R$ 230,00 vence amanhã", "A fatura do cartão Nubank fecha amanhã", "O DARF das ações de novembro vence em 5 dias".

A pessoa liga os avisos em **Ferramentas > Notificações** e escolhe o que quer receber: contas a vencer (3 dias antes, 1 dia antes e no dia), fatura do cartão fechando, despesa do ano chegando, DARF do mês, meta da semana e resumo do mês no dia 1. Também escolhe o horário e pode esconder os valores.

Para funcionar com o app fechado, a nuvem (Supabase) precisa estar ligada e o dono do app precisa fazer a configuração abaixo uma vez só. Sem ela, o app oferece só os avisos do dia **ao abrir o app**.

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

## Passo a passo para o dono do app

Leva uns 20 minutos. Faça depois de ligar a nuvem ([NUVEM.md](NUVEM.md)).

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
3. Numa consulta nova, cole todo o arquivo `supabase/notificacoes.sql` e clique em **Run**. Ele cria as tabelas com as regras de acesso (cada pessoa só vê e mexe no que é seu), as funções e o agendamento a cada 5 minutos. O `schema.sql` não muda.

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
- **Pelo painel:** em **Edge Functions**, crie uma função chamada `enviar-avisos` pelo editor. Cole o `index.ts` e acrescente um segundo arquivo chamado `webpush.js` com o conteúdo do arquivo de mesmo nome. Publique.

Nos dois casos, **desligue a verificação de JWT** da função (nos detalhes da função, no painel, ou com `--no-verify-jwt`). Ela faz a própria checagem: aceita só o agendamento com o `AVISOS_SEGREDO` ou uma pessoa logada pedindo o aviso de teste, e nesse caso manda só os avisos dela. Com a verificação ligada, o agendamento é recusado.

### 5. Colocar a chave pública no app

Acrescente esta linha em `js/config.js` (a chave pública é pública por natureza):

```js
export const VAPID_PUBLIC_KEY = 'a chave pública do passo 1';
```

Publique o app. Sem essa linha, a tela de Notificações avisa que as notificações ainda não foram configuradas.

### 6. Testar

1. No celular Android, instale a Gaveta (Chrome > ⋮ > **Instalar app**) e entre.
2. Abra **Ferramentas > Notificações**, toque em **Ligar notificações neste aparelho** e permita.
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
