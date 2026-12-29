// Dados das funções novas. Cada módulo valida as próprias chaves; aqui só se juntam.
// Regra: tudo que entra no cofre passa por um normalizador, inclusive cópias restauradas.
import { normaliza as metas } from './metas-calc.js';
import { normaliza as cartoes } from './cartoes-calc.js';
import { normaliza as rendafixa } from './rendafixa-calc.js';
import { normaliza as proventos } from './proventos-calc.js';
import { normaliza as ir } from './ir-calc.js';
import { normaliza as patrimonio } from './patrimonio-calc.js';
import { normaliza as dividir } from './dividir-calc.js';

const NORMS = [metas, cartoes, rendafixa, proventos, ir, patrimonio, dividir];
/** Recebe o objeto bruto (pode faltar tudo) e devolve só as chaves novas, já validadas. */
export function normalizaExtras(o) {
  const src = o && typeof o === 'object' ? o : {}, out = {};
  for (const n of NORMS) Object.assign(out, n(src));
  return out;
}
