// Junta as telas e os ganchos das funções novas.
import * as glossario from './glossario.js';
import * as metas from './metas.js';
import * as cartoes from './cartoes.js';
import * as rendafixa from './rendafixa.js';
import * as proventos from './proventos.js';
import * as ir from './ir.js';
import * as patrimonio from './patrimonio.js';
import * as dividir from './dividir.js';

const MODS = [glossario, metas, cartoes, rendafixa, proventos, ir, patrimonio, dividir];
export const EXTRAS = Object.assign({}, ...MODS.map(m => m.TELAS || {}));
/** Cartões extras na tela Ferramentas: [tela, nome, descrição]. */
export const FERR_EXTRAS = MODS.flatMap(m => m.FERR || []);
const seguro = (fn, vazio) => { try { return fn() ?? vazio; } catch (e) { console.error(e); return vazio; } };
/** Avisos extras da Visão geral: [texto, rótulo do botão, ação]. */
export const avisosExtras = app => MODS.flatMap(m => m.avisos ? seguro(() => m.avisos(app), []) : []);
/** Blocos extras da Visão geral (folhas). */
export const blocosVisao = app => MODS.map(m => m.blocoVisao ? seguro(() => m.blocoVisao(app), null) : null).filter(Boolean);
