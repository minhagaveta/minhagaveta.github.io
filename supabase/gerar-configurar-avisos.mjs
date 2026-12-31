// Monta supabase/configurar-avisos.sql: o SQL único dos avisos (notificacoes.sql com o endereço do projeto de js/config.js no começo).
// Não tem nenhum segredo: o segredo do agendamento é sorteado pelo banco e as chaves VAPID nascem na Edge Function.
// Também grava configurar-avisos.txt (o mesmo texto), que o navegador abre em vez de baixar.
// Uso: node supabase/gerar-configurar-avisos.mjs   (rode de novo depois de mudar notificacoes.sql ou o SUPABASE_URL)
// O teste tests/avisos-config.test.js confere que os dois arquivos estão em dia.
import { readFileSync, writeFileSync } from 'node:fs';
import { montarSql } from '../js/avisos-config-calc.js';
import { SUPABASE_URL } from '../js/config.js';

/** O texto do arquivo, a partir do notificacoes.sql e do endereço do projeto. Puro: também usado pelo teste. */
export const sqlPronto = (base, url = SUPABASE_URL) => montarSql({ url, base });
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const txt = sqlPronto(readFileSync(new URL('notificacoes.sql', import.meta.url), 'utf8'));
  for (const n of ['configurar-avisos.sql', 'configurar-avisos.txt']) writeFileSync(new URL(n, import.meta.url), txt);
  console.log(`configurar-avisos.sql e .txt gerados (${txt.length} caracteres).`);
}
