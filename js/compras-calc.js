// Compras grandes: junta a Fila de desejos (antes da compra) e as Notas e garantias (depois da compra).
// Este arquivo só reexporta: as contas estão em desejos-calc.js e garantias-calc.js.
import { normalizaDesejos, lembretes as lembretesDesejos } from './desejos-calc.js';
import { normalizaGarantias, lembretes as lembretesGarantias } from './garantias-calc.js';

/** Valida as chaves deste módulo no estado. Devolve só { desejos, garantias }. */
export const normaliza = o => ({ desejos: normalizaDesejos(o), garantias: normalizaGarantias(o) });
/** Lembretes do aparelho dos dois (tipos 'desejo' e 'garantia'), em ordem de data. Para notificacoes-calc.planejar: add(l.tipo, l.data, l.titulo, l.texto, l.tela, l.tag). */
export const lembretes = (state, de, ate, op = {}) => [...lembretesDesejos(state, de, ate), ...lembretesGarantias(state, de, ate, op)].sort((a, b) => a.data.localeCompare(b.data) || a.prio - b.prio);
