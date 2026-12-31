// Junta as telas e os ganchos das funções novas.
import * as glossario from './glossario.js';
import * as metas from './metas.js';
import * as cartoes from './cartoes.js';
import * as rendafixa from './rendafixa.js';
import * as proventos from './proventos.js';
import * as ir from './ir.js';
import * as patrimonio from './patrimonio.js';
import * as dividir from './dividir.js';
import * as recorrentes from './recorrentes.js';
import * as colar from './colar.js';
import * as anuais from './anuais.js';
import * as boleto from './boleto.js';
import * as imovel from './imovel.js';
import * as clt from './clt.js';
import * as cotacoes from './cotacoes.js';
import * as duplicados from './duplicados.js';
import * as notificacoes from './notificacoes.js';
import * as trava from './trava.js';
import * as fechamento from './fechamento.js';
import * as ajuda from './ajuda.js';
import * as carro from './carro.js';
import * as viagem from './viagem.js';
import * as emprestimos from './emprestimos.js';
import * as legal from './legal.js';
import * as bancos from './bancos.js';
import * as avisosConfig from './avisos-config.js';
import * as mercado from './mercado.js';
import * as esquecido from './esquecido.js';
import * as previsto from './previsto.js';
import * as cobrancas from './cobrancas.js';
import * as nota from './nota.js';
import * as antigolpe from './antigolpe.js';
import * as compras from './compras.js';
import * as desafios from './desafios.js';
import * as pouso from './pouso.js';
import * as autonomo from './autonomo.js';
import * as inss from './inss.js';
import * as irpf from './irpf.js';
import * as contratos from './contratos.js';
import * as mesada from './mesada.js';
import * as funcoes from './funcoes.js';
import * as dividas from './dividas.js';
import * as simuladores from './simuladores.js';
import * as imposto from './imposto.js';
import * as trabalho from './trabalho.js';
import * as seguranca from './seguranca.js';
import * as videos from './videos.js';

const MODS = [glossario, metas, cartoes, rendafixa, proventos, ir, patrimonio, dividir, recorrentes, colar, anuais, boleto, imovel, clt, cotacoes, duplicados, notificacoes, trava, fechamento, ajuda, carro, viagem, emprestimos, bancos, legal, avisosConfig, mercado, esquecido, previsto, cobrancas, nota, antigolpe, compras, desafios, pouso, autonomo, inss, irpf, contratos, mesada, funcoes, dividas, simuladores, imposto, trabalho, seguranca, videos];
export const EXTRAS = Object.assign({}, ...MODS.map(m => m.TELAS || {}));
/** Cartões extras na tela Ferramentas: [tela, nome, descrição]. */
export const FERR_EXTRAS = MODS.flatMap(m => m.FERR || []);
const seguro = (fn, vazio) => { try { return fn() ?? vazio; } catch (e) { console.error(e); return vazio; } };
/** Avisos extras da Visão geral: [texto, rótulo do botão, ação]. */
export const avisosExtras = app => MODS.flatMap(m => m.avisos ? seguro(() => m.avisos(app), []) : []);
/** Blocos extras da Visão geral (folhas). */
export const blocosVisao = app => MODS.map(m => m.blocoVisao ? seguro(() => m.blocoVisao(app), null) : null).filter(Boolean);
const NOMES = ['glossario', 'metas', 'cartoes', 'rendafixa', 'proventos', 'ir', 'patrimonio', 'dividir', 'recorrentes', 'colar', 'anuais', 'boleto', 'imovel', 'clt', 'cotacoes', 'duplicados', 'notificacoes', 'trava', 'fechamento', 'ajuda', 'carro', 'viagem', 'emprestimos', 'bancos', 'legal', 'avisos-config', 'mercado', 'esquecido', 'previsto', 'cobrancas', 'nota', 'antigolpe', 'compras', 'desafios', 'pouso', 'autonomo', 'inss', 'irpf', 'contratos', 'mesada', 'funcoes', 'dividas', 'simuladores', 'imposto', 'trabalho', 'seguranca', 'videos'];
/** Os mesmos blocos, com o nome do módulo: a Visão geral põe alguns em lugares próprios (carteira, caixinhas, resumo). */
export const blocosVisaoPorModulo = app => MODS.map((m, i) => [NOMES[i], m.blocoVisao ? seguro(() => m.blocoVisao(app), null) : null]).filter(([, b]) => b);
