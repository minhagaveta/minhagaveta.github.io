// Junta index.ts e webpush.js num arquivo só, para criar a Edge Function pelo editor do painel do Supabase (que trabalha com um arquivo).
// Uso: node supabase/gerar-arquivo-unico.mjs   (regrava supabase/functions/enviar-avisos/arquivo-unico.ts e a cópia arquivo-unico.txt,
// que o navegador abre em vez de baixar)
// O teste tests/avisos-config.test.js confere que o arquivo está em dia com os dois originais e se comporta igual.
import { readFileSync, writeFileSync } from 'node:fs';

const pasta = new URL('./functions/enviar-avisos/', import.meta.url);
/** Monta o arquivo único a partir do texto dos dois arquivos. Puro: também usado pelo teste. */
export function arquivoUnico(index, webpush) {
  const imp = /^import \{[^}]*\} from '\.\/webpush\.js';\n/m;
  if (!imp.test(index)) throw new Error('index.ts mudou: não achei o import do webpush.js.');
  const wp = webpush.replace(/^export (const|async function|function) /gm, '$1 ');
  return ['// @ts-nocheck',
    '// Edge Function "enviar-avisos" da Gaveta em ARQUIVO ÚNICO, para colar no editor do painel do Supabase.',
    '// Gerado por supabase/gerar-arquivo-unico.mjs a partir de index.ts e webpush.js. Não edite aqui: edite os originais e gere de novo.',
    '',
    '/* ======================== webpush.js ======================== */', wp.trimEnd(), '',
    '/* ======================== index.ts ======================== */', index.replace(imp, '').trimEnd(), ''].join('\n');
}
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const txt = arquivoUnico(readFileSync(new URL('index.ts', pasta), 'utf8'), readFileSync(new URL('webpush.js', pasta), 'utf8'));
  for (const n of ['arquivo-unico.ts', 'arquivo-unico.txt']) writeFileSync(new URL(n, pasta), txt);
  console.log(`arquivo-unico.ts e .txt gerados (${txt.length} caracteres).`);
}
