// Liga os lembretes das funções novas à fila de avisos do aparelho (sem import circular: só a tela de avisos carrega este arquivo).
// Cada tipo segue um interruptor que já existe: contas (golpe, saldo, dívida), metas (desejo, desafio) e despesas do ano (garantia, dinheiro esquecido).
import { registraFonte } from './notificacoes-calc.js';
import { lembretes as golpe } from './antigolpe-calc.js';
import { lembretes as compras } from './compras-calc.js';
import { lembretes as desafios } from './desafios-calc.js';
import { lembretes as esquecido } from './esquecido-calc.js';
import { lembretes as previsto } from './previsto-calc.js';
import { lembretes as saida } from './saida-calc.js';
import { lembretes as holerite } from './holerite-calc.js';
import { lembretes as pouso } from './pouso-calc.js';
import { lembretes as autonomo } from './autonomo-calc.js';
import { lembretes as inss } from './inss-calc.js';
import { lembretes as irpf } from './irpf-calc.js';
import { lembretes as contratos } from './contratos-calc.js';
import { lembretes as mesada } from './mesada-calc.js';
import { lembretes as casal } from './dividir-calc.js';
import { lembretes as projetos } from './projetos-calc.js';

const contaLigada = p => !!(p.conta && (p.conta.d0 || p.conta.d1 || p.conta.d3));
const comTipo = (l, tipo) => ({ ...l, tipo: l.tipo || tipo, data: l.data || l.dia });
registraFonte((s, hoje, fim, p) => {
  const o = { discreto: !!p.discreto }, out = [];
  const junta = (lig, fn, tipo) => { if (!lig) return; try { for (const l of fn() || []) { const x = comTipo(l, tipo); if (o.discreto && x.tipo === 'divida') x.texto = 'Um prazo das suas dívidas chegou. Abra a Gaveta para conferir.'; if (x.data >= hoje && x.data <= fim) out.push(x); } } catch { /* um módulo com dado estranho não derruba os outros */ } };
  junta(contaLigada(p), () => golpe(s, hoje, fim, o), 'golpe');
  junta(contaLigada(p), () => previsto(s, hoje, fim, o), 'saldo');
  junta(contaLigada(p), () => saida(s.tools?.debts || [], hoje), 'divida');
  junta(p.meta, () => compras(s, hoje, fim, o).filter(l => l.tipo !== 'garantia'), 'desejo');
  junta(p.anual, () => compras(s, hoje, fim, o).filter(l => l.tipo === 'garantia'), 'garantia');
  junta(p.meta, () => desafios(s, hoje, fim, o), 'desafio');
  junta(p.anual, () => esquecido(s, hoje, fim, o), 'esquecido');
  junta(contaLigada(p), () => holerite(s, hoje, fim, o), 'fgts');
  junta(contaLigada(p), () => pouso(s, hoje, fim, o), 'pouso');
  junta(p.darf, () => autonomo(s, hoje, fim, o).filter(l => l.tipo !== 'salario'), 'das');
  junta(p.meta, () => autonomo(s, hoje, fim, o).filter(l => l.tipo === 'salario'), 'salario');
  junta(contaLigada(p), () => inss(s, hoje, fim, o), 'inss');
  junta(p.anual, () => irpf(s, hoje, fim, o), 'irpf');
  junta(p.anual, () => contratos(s, hoje, fim, o), 'reajuste');
  junta(p.meta, () => mesada(s, hoje, fim, o), 'mesada');
  junta(p.meta, () => casal(s, hoje, fim, o), 'casal');
  junta(p.meta, () => projetos(s, hoje, fim, o), 'projeto');
  return out;
});
