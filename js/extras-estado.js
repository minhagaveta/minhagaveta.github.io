// Dados das funções novas. Cada módulo valida as próprias chaves; aqui só se juntam.
// Regra: tudo que entra no cofre passa por um normalizador, inclusive cópias restauradas.
import { normaliza as metas } from './metas-calc.js';
import { normaliza as cartoes } from './cartoes-calc.js';
import { normaliza as rendafixa } from './rendafixa-calc.js';
import { normaliza as proventos } from './proventos-calc.js';
import { normaliza as ir } from './ir-calc.js';
import { normaliza as patrimonio } from './patrimonio-calc.js';
import { normaliza as dividir } from './dividir-calc.js';
import { normaliza as recorrentes } from './recorrentes-calc.js';
import { normaliza as colar } from './colar-calc.js';
import { normaliza as anuais } from './anuais-calc.js';
import { normaliza as boleto } from './boleto-calc.js';
import { normaliza as imovel } from './imovel-calc.js';
import { normaliza as clt } from './clt-calc.js';
import { normaliza as cotacoes } from './cotacoes-calc.js';
import { normaliza as duplicados } from './duplicados-calc.js';
import { normaliza as notificacoes } from './notificacoes-calc.js';
import { normaliza as trava } from './trava-calc.js';
import { normaliza as fechamento } from './fechamento-calc.js';
import { normaliza as ajuda } from './ajuda-calc.js';
import { normaliza as carro } from './carro-calc.js';
import { normaliza as viagem } from './viagem-calc.js';
import { normaliza as emprestimos } from './emprestimos-calc.js';
import { normaliza as legal } from './legal-calc.js';
import { normaliza as bancos } from './bancos-calc.js';
import { normaliza as mercado } from './mercado-calc.js';
import { normaliza as esquecido } from './esquecido-calc.js';
import { normaliza as previsto } from './previsto-calc.js';
import { normaliza as cobrancas } from './cobrancas-calc.js';
import { normaliza as nota } from './nota-calc.js';
import { normaliza as antigolpe } from './antigolpe-calc.js';
import { normaliza as compras } from './compras-calc.js';
import { normaliza as desafios } from './desafios-calc.js';
import { normaliza as pouso } from './pouso-calc.js';
import { normaliza as autonomo } from './autonomo-calc.js';
import { normaliza as inss } from './inss-calc.js';
import { normaliza as irpf } from './irpf-calc.js';
import { normaliza as contratos } from './contratos-calc.js';
import { normaliza as mesada } from './mesada-calc.js';
import { normaliza as funcoes } from './funcoes-calc.js';

const NORMS = [metas, cartoes, rendafixa, proventos, ir, patrimonio, dividir, recorrentes, colar, anuais, boleto, imovel, clt, cotacoes, duplicados, notificacoes, trava, fechamento, ajuda, carro, viagem, emprestimos, bancos, legal, mercado, esquecido, previsto, cobrancas, nota, antigolpe, compras, desafios, pouso, autonomo, inss, irpf, contratos, mesada, funcoes];
/** Recebe o objeto bruto (pode faltar tudo) e devolve só as chaves novas, já validadas. */
export function normalizaExtras(o) {
  const src = o && typeof o === 'object' ? o : {}, out = {};
  for (const n of NORMS) Object.assign(out, n(src));
  return out;
}
