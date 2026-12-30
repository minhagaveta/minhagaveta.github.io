# Gaveta

Controle financeiro e de investimentos: importa extrato e carteira, separa os gastos por centro de custo, ajuda a planejar o mês (kakebo, 50/30/20, base zero, envelopes e seis potes), simula a quitação de dívidas, calcula o perfil do investidor e gera um relatório imprimível.

Também tem: reserva de emergência e cofrinhos com prazo, metas em ações e FIIs, cartões e parcelas futuras (melhor dia de compra, à vista ou parcelado, CET, portabilidade), proventos e renda passiva, IR das ações (preço médio, DARF, prejuízo a compensar e Bens e Direitos), renda fixa e CDI (taxas do Banco Central, comparador líquido, "ganhei do CDI?"), patrimônio mês a mês com resumo em frases, independência financeira, divisão de despesas com Pix copia e cola e um glossário com trilha do básico e guias passo a passo para leigos.

Não usa bibliotecas externas nem etapa de compilação.

## Usar pelo navegador

Endereço: **https://minhagaveta.github.io/**

O GitHub Pages publica o ramo `main` deste repositório. O repositório precisa ser público (Settings > General > Change visibility) para o Pages funcionar no plano gratuito.

As contas ficam na nuvem (Supabase). Com `js/config.js` vazio, o app volta ao modo local, em que cada conta existe só no navegador em que foi criada.

Para desenvolver no computador, sirva a pasta com qualquer servidor estático, como `npm start`. Abrir o `index.html` com dois cliques não funciona.

## Instalar no celular

No Chrome do Android, abra o endereço do app, toque no menu (⋮) e em **Adicionar à tela inicial** ou **Instalar app**. A Gaveta abre em tela cheia e funciona sem internet com a última versão baixada.

## Ativar contas na nuvem

Passo a passo em [NUVEM.md](NUVEM.md). Resumo: criar um projeto no Supabase, executar `supabase/schema.sql`, informar o endereço do app em **Authentication > URL Configuration** e copiar a URL do projeto e a chave pública (`publishable`/`anon`) para `js/config.js`. Nunca use a chave `secret`/`service_role`.

Com a nuvem, cada pessoa tem a própria conta, e grupos de finanças compartilhadas (como um casal) podem ser criados em **Segurança e dados > Compartilhar finanças**, com convite por código de uso único.

## Cópia no Google Drive

Opcional. Cada pessoa pode guardar a cópia cifrada no próprio Google Drive. Para ligar a opção, o dono do app cria um projeto no Google Cloud e coloca o ID do cliente em `js/config.js`. Passo a passo em [GOOGLE-DRIVE.md](GOOGLE-DRIVE.md).

## Arquivos aceitos

| Dado | Formato |
|---|---|
| Extrato e fatura | OFX (1.x e 2.x); Excel XLSX; .xls salvo como página (comum em bancos); CSV de Nubank, Inter e outros bancos, com colunas reconhecidas sozinhas ou indicadas à mão |
| Carteira | XLSX de Posição da B3; planilha modelo (`exemplos/carteira-modelo.csv`); cadastro manual |

PDF e .xls no formato binário antigo ainda não são aceitos. Os layouts vieram de documentação e projetos públicos; **nenhum arquivo real de banco ou da B3 foi testado**. Tudo em `exemplos/` é fictício.

## Segurança

- Uma chave aleatória por conta cifra os dados com AES-256-GCM no aparelho. A senha (PBKDF2-SHA256, 600 mil iterações) e a chave de recuperação protegem essa chave.
- O servidor recebe o conteúdo cifrado, o e-mail e uma chave de autenticação derivada. A senha não é enviada.
- Cada grupo compartilhado tem uma chave própria, guardada no cofre cifrado de cada membro. O convite leva essa chave cifrada com um código de 160 bits; o servidor guarda só o resumo do código.
- Chave e dados abertos ficam na memória da aba. Você continua conectado por 45 minutos (`LOCK_MINUTES` em `js/config.js`), mesmo recarregando a página; aos 40 minutos, com o app aberto, a Gaveta pergunta se você continua (Continuar conectado renova os 45 minutos; sem resposta, sai da conta). Para reabrir ao recarregar, o app cria ao entrar uma chave AES-GCM **não exportável** (o navegador usa, mas não deixa ler os bytes), guardada no IndexedDB (`gaveta-sessao`), e cifra com ela o pacote de reabertura (chave do cofre, e-mail e, com a nuvem, a chave de autenticação). O texto cifrado, o prazo e o id da chave ficam no `sessionStorage`, que some ao fechar a aba ou o app. Sair, trocar a senha ou a chave de recuperação, excluir a conta, errar o PIN 5 vezes ou o prazo acabar apagam o pacote e a chave. Ao recarregar com a trava ligada, a tela abre trancada.
- Entrar com a digital depois de fechar o app exige a extensão PRF do WebAuthn. Sem ela, a digital só destranca a tela: guardar a chave do cofre atrás de uma simples confirmação de digital, sem PRF, não protegeria nada (a chave teria de ficar no aparelho legível pelo próprio app).
- Quem perder a senha **e** a chave de recuperação perde os dados.
- A cópia de segurança (Segurança e dados > Baixar cópia cifrada) sai cifrada com a senha da conta. O app lembra de fazer a cópia a cada 30 dias no modo local e a cada 90 com a nuvem.
- Uma alteração que não foi gravada impede o trancamento automático: o app tenta gravar de novo e avisa.
- Limite: quem conseguir alterar os arquivos publicados do app pode capturar senhas. Proteja a conta do GitHub com verificação em duas etapas.

## Manutenção

Taxas, regras de imposto, carteiras publicadas e notas de risco ficam em `js/profile.js`, com fonte e data. Não são atualizadas sozinhas; revise pelo menos a cada trimestre.

## Limites

O relatório é educacional e não é registrado na CVM. Antes de abrir o app ao público, consulte um advogado sobre as Resoluções CVM 19 e 20 e a LGPD.

## Testes

```
npm test                               # leitores, cálculos, perfil e criptografia
node tests/e2e.cjs                     # percurso completo no navegador (exige Playwright)
```
