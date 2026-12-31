// Projetos de vida (r08): modelos prontos que preenchem um cofrinho de goals.list com itens e valores estimados. Puro (sem DOM), testável no Node.
// Sem chave nova de estado: o projeto é uma meta comum com modelo, nivel, par, itens, ref e alvoManual (validados em metas-calc.normaliza).
// As faixas são referências publicadas, fixas no código e com data. Nada aqui indica banco, financiamento, seguradora ou investimento.
import { MODELOS as IDS, alvoItens, saldo, statusMeta, gastoEssencial, centrosEssenciais, receitaTipica, hojeLocal, dias } from './metas-calc.js';
import { IOF_PADRAO } from './viagem-calc.js';
import { reparte } from './dividir-calc.js';

const R = v => Math.round(v * 100); // reais → centavos
const meio = ([a, b]) => b == null ? a : Math.round((a + b) / 2);
/** IPVA de carro em MG (4%); outros estados variam. Confira no Detran do seu estado. */
export const IPVA_MG = 0.04;
/** Pacote de intercâmbio por semanas (SKEMA, 02/06/2026; material de marketing, com incoerências internas). Reais. */
export const INTERCAMBIO = [[4, 14350, 41700], [12, 31800, 99700], [24, 55500, 184000]];
/** Divisão do pacote feita pelo app (a fonte publica só o total). */
export const PARTES_INTERCAMBIO = { curso: 0.40, moradia: 0.25, vida: 0.20, passagem: 0.10, seguro: 0.05 };
/** Casamento: média nacional e convidados (Casamentos.com.br 2025) e média alta (Casar.com, dez/2025). Valor por convidado derivado pelo app. */
export const CASAMENTO = { media: R(50073), convidados: 124, mediaAlta: R(69000) };
/** Partes da festa sobre o total (Casar.com via IstoÉ Dinheiro, 13/12/2025). */
export const PARTES_CASAMENTO = [['buffet', 'Buffet', 17.51], ['local', 'Local da festa', 10.42], ['decoracao', 'Decoração', 9.63], ['flores', 'Flores', 7.59], ['som', 'Som e luz', 5.69], ['bar', 'Bar', 4.72], ['foto', 'Fotografia', 4.72], ['vestido', 'Vestido e traje', 4.55], ['assessoria', 'Assessoria', 4.29], ['filmagem', 'Filmagem', 4.02], ['outros', 'Outros (convites, doces, lembranças etc.)', 26.86]];
/** Morar sozinho: aluguel por m² (FipeZap, dez/2025) e custos do mês de um adulto (Gazeta do Povo, 27/04/2026). */
export const MORAR = { aluguelM2: 5098, aluguelM2Um: 6837, m2: 40 };
/** Reforma por m² (Serasa, 04/05/2026): leve, média e pesada. Pesada não tem teto publicado. */
export const REFORMA = { eco: [R(500), R(1500)], medio: [R(1500), R(3000)], alto: [R(3000), null], imprevistos: { eco: 0.10, medio: 0.15, alto: 0.20 }, perda: 0.10, sinapi: 193227 };
export const CARRO = { medio: R(152148), minimo: R(70000), transfMG: 15054 + 13317 };
export const VISTO_EUA = { taxa: 185, integridade: 250 };

const fonte = (nome, data, link) => ({ nome, data, link });
/** Itens de cada modelo. faixa(par, nivel) → [mín, máx] em centavos (máx null = "a partir de"). opc: começa desligado. prev(par, nivel, faixa, ja): previsto fora da regra mín/meio/máx. */
const ITENS = {
  bebe: [
    { k: 'enxoval', nome: 'Enxoval (berço, carrinho, bebê conforto, roupinhas)', faixa: () => [R(4000), R(25000)], nota: 'Um enxoval básico sai a partir de R$ 7 mil numa loja de Belém (O Liberal, out/2025): berço desde R$ 550, carrinho e bebê conforto desde R$ 1.000.' },
    { k: 'farmgest', nome: 'Farmácia da gestante', faixa: () => [R(2000), R(2000)] },
    { k: 'parto', nome: 'Parto particular', faixa: () => [R(10000), R(20000)], opc: true, nota: 'Só se não for pelo SUS ou pelo plano de saúde.' },
    { k: 'prenatal', nome: 'Pré-natal particular', faixa: () => [R(5000), R(10000)], opc: true, nota: 'Só se não for pelo SUS ou pelo plano de saúde.' },
    { k: 'fraldas', nome: 'Fraldas', tipo: 'mensal', faixa: () => [R(300), R(450)] },
    { k: 'formula', nome: 'Fórmula infantil', tipo: 'mensal', faixa: () => [R(400), R(400)], opc: true, nota: 'Só se usar, em geral no primeiro ano.' },
    { k: 'farmbebe', nome: 'Farmácia do bebê', tipo: 'mensal', faixa: () => [R(150), R(150)] },
    { k: 'plano', nome: 'Plano de saúde do bebê', tipo: 'mensal', faixa: () => [R(350), R(350)], opc: true },
    { k: 'bercario', nome: 'Berçário', tipo: 'mensal', faixa: () => [R(600), R(3000)], opc: true, nota: 'A creche pública é gratuita.' },
    { k: 'baba', nome: 'Babá', tipo: 'mensal', faixa: () => [R(2500), R(3500)], opc: true },
  ],
  casamento: [
    ...PARTES_CASAMENTO.map(([k, nome, p]) => ({ k, nome, faixa: par => [Math.round(porConvidado('eco') * convidados(par) * p / 100), Math.round(porConvidado('alto') * convidados(par) * p / 100)], nota: `${String(p).replace('.', ',')}% do total da festa (Casar.com, dez/2025).` })),
    { k: 'civil', nome: 'Casamento civil no cartório', faixa: () => [53953, 132025], prev: () => 65938, nota: 'BH R$ 659,38, SP R$ 539,53, RJ R$ 1.320,25 (meutudo, jul/2026). Pergunte no cartório se há gratuidade.' },
    { k: 'luademel', nome: 'Lua de mel', faixa: () => [R(7000), R(8000)] },
  ],
  sozinho: morar(), juntos: morar(),
  reforma: [
    { k: 'obra', nome: 'Obra (material e mão de obra)', faixa: (par, n) => REFORMA[n].map(v => v == null ? null : v * m2(par, 10)), prev: (par, n, f) => n === 'alto' ? f[0] : meio(f), nota: 'Leve R$ 500 a 1.500/m², média R$ 1.500 a 3.000/m², pesada acima de R$ 3.000/m² (Serasa, mai/2026). Obra nova: SINAPI de mar/2026, R$ 1.932,27/m² (IBGE).' },
    { k: 'imprevistos', nome: 'Imprevistos', faixa: (par, n, ja) => [Math.round(ja.obra * 0.10), Math.round(ja.obra * 0.20)], prev: (par, n, f, ja) => Math.round(ja.obra * REFORMA.imprevistos[n]), nota: 'De 10% a 20% da obra.' },
    { k: 'perda', nome: 'Perda de material', faixa: (par, n, ja) => [Math.round(ja.obra * REFORMA.perda), Math.round(ja.obra * REFORMA.perda)], nota: '10%, calculado sobre a obra. Ajuste se a mão de obra for cobrada à parte.' },
    { k: 'cacamba', nome: 'Caçamba de entulho', faixa: () => [0, 0], nota: 'Sem referência confirmada: peça orçamento.' },
    { k: 'projeto', nome: 'Projeto e ART/RRT', faixa: () => [0, 0], nota: 'Sem referência confirmada: peça orçamento.' },
  ],
  intercambio: [
    { k: 'curso', nome: 'Curso', faixa: par => pacote(par).map(v => Math.round(v * PARTES_INTERCAMBIO.curso)), nota: 'Parte do pacote dividida pelo app (a fonte publica só o total).' },
    { k: 'moradia', nome: 'Moradia', faixa: par => pacote(par).map(v => Math.round(v * PARTES_INTERCAMBIO.moradia)), nota: 'Parte do pacote dividida pelo app.' },
    { k: 'vida', nome: 'Custo de vida (comida, transporte)', faixa: par => pacote(par).map(v => Math.round(v * PARTES_INTERCAMBIO.vida)), nota: 'Parte do pacote dividida pelo app.' },
    { k: 'passagem', nome: 'Passagem', faixa: par => pacote(par).map(v => Math.round(v * PARTES_INTERCAMBIO.passagem)), nota: 'Parte do pacote dividida pelo app.' },
    { k: 'seguro', nome: 'Seguro viagem', faixa: par => pacote(par).map(v => Math.round(v * PARTES_INTERCAMBIO.seguro)), nota: 'Parte do pacote dividida pelo app.' },
    { k: 'visto', nome: 'Visto (EUA)', faixa: par => { const v = par.moeda === 'USD' && par.cotacao > 0 ? Math.round((VISTO_EUA.taxa + VISTO_EUA.integridade) * par.cotacao * 100) : 0; return [v, v]; }, opc: true, nota: 'EUA: US$ 185, mais US$ 250 se aprovado (Itatiaia, ago/2025). Precisa da cotação do dólar. Confira no consulado.' },
    { k: 'iof', nome: 'IOF de 3,5% nos gastos em moeda estrangeira', faixa: (par, n, ja) => { const v = Math.round((ja.curso + ja.moradia + ja.vida + ja.seguro) * IOF_PADRAO / 10000); return [v, v]; }, nota: 'Sobre curso, moradia, custo de vida e seguro pagos no cartão, em espécie ou por remessa.' },
    { k: 'reserva', nome: 'Reserva de 2 meses para imprevistos', faixa: (par, n, ja) => { const v = Math.round(2 * (ja.moradia + ja.vida) / Math.max(1, (par.semanas || 4) / 4.345)); return [v, v]; }, nota: 'Dois meses de moradia e custo de vida.' },
  ],
  carro: [
    { k: 'carro', nome: 'Carro (à vista, ou a entrada)', faixa: par => [par.preco || CARRO.medio, par.preco || CARRO.medio], nota: 'Preço médio pago no 0 km em 2026: R$ 152.148 (Bright Consulting). O mais barato passa de R$ 70 mil.' },
    { k: 'documentacao', nome: 'Documentação e transferência', faixa: () => [CARRO.transfMG, CARRO.transfMG], nota: 'Usado, em MG: taxa de R$ 150,54 e vistoria de R$ 133,17 (mg.gov.br, jun/2026). A placa não tem preço tabelado. Outros estados: confira no Detran.' },
    { k: 'ipva', nome: 'IPVA do primeiro ano (proporcional)', faixa: (par, n, ja, due) => { const v = Math.round((par.preco || CARRO.medio) * IPVA_MG * mesesRestantes(due) / 12); return [v, v]; }, nota: 'Conta com 4% (carro em MG) e os meses que faltam no ano. Outros estados variam: confira.' },
    { k: 'seguro', nome: 'Seguro do primeiro ano', faixa: () => [0, 0], nota: 'Sem média confirmada: faça cotações.' },
    { k: 'acessorios', nome: 'Acessórios (tapete, película, alarme)', faixa: () => [0, 0] },
    { k: 'revisao', nome: 'Primeira revisão', faixa: () => [0, 0] },
  ],
};
function morar() {
  return [
    { k: 'aluguel', nome: 'Aluguel', tipo: 'mensal', faixa: par => { const v = m2(par, MORAR.m2) * (par.aluguelM2 || MORAR.aluguelM2); return [v, v]; }, nota: 'Área vezes o aluguel por m². FipeZap, dez/2025: R$ 50,98/m² na média e R$ 68,37/m² em 1 dormitório.' },
    { k: 'condominio', nome: 'Condomínio', tipo: 'mensal', faixa: () => [R(200), R(200)] },
    { k: 'luz', nome: 'Luz', tipo: 'mensal', faixa: () => [R(100), R(100)] },
    { k: 'internet', nome: 'Internet', tipo: 'mensal', faixa: () => [R(150), R(150)] },
    { k: 'mercado', nome: 'Mercado', tipo: 'mensal', pessoa: true, faixa: () => [84595, 84595], nota: 'Cesta básica do DIEESE em São Paulo, por pessoa.' },
    { k: 'transporte', nome: 'Transporte', tipo: 'mensal', pessoa: true, faixa: () => [23320, 23320], nota: 'Por pessoa.' },
    { k: 'agua', nome: 'Água', tipo: 'mensal', faixa: () => [0, 0], nota: 'Sem referência confirmada: preencha com a sua conta.' },
    { k: 'gas', nome: 'Gás', tipo: 'mensal', faixa: () => [0, 0], nota: 'Sem referência confirmada.' },
    { k: 'caucao', nome: 'Caução do aluguel', faixa: (par, n, ja) => [ja.aluguel, ja.aluguel * 3], nota: 'A lei permite até 3 aluguéis de caução, sem somar duas garantias (Lei 8.245/1991, arts. 37 e 38).' },
    { k: 'cozinha', nome: 'Mobiliar a cozinha', faixa: () => [R(7000), R(20000)] },
    { k: 'quarto', nome: 'Mobiliar o quarto', faixa: () => [R(5000), R(15000)] },
    { k: 'sala', nome: 'Mobiliar a sala', faixa: () => [R(4000), R(12000)] },
    { k: 'lavanderia', nome: 'Lavanderia', faixa: () => [R(2000), R(6000)] },
    { k: 'frete', nome: 'Frete e mudança', faixa: () => [0, 0], nota: 'Sem referência confirmada: peça orçamento.' },
  ];
}
const m2 = (par, pad) => par.m2 > 0 ? par.m2 : pad;
const convidados = par => par.convidados > 0 ? par.convidados : CASAMENTO.convidados;
/** Valor por convidado (derivado pelo app: média ÷ 124 convidados; não é número publicado). */
export const porConvidado = n => { const lo = CASAMENTO.media / CASAMENTO.convidados, hi = CASAMENTO.mediaAlta / CASAMENTO.convidados; return n === 'eco' ? lo : n === 'alto' ? hi : (lo + hi) / 2; };
/** Pacote de intercâmbio por semanas, interpolado na tabela da SKEMA (centavos). */
export function pacote(par) {
  const s = par.semanas > 0 ? par.semanas : 4, T = INTERCAMBIO, lin = (a, b, x) => [0, 1].map(i => a[i + 1] + (b[i + 1] - a[i + 1]) * (x - a[0]) / (b[0] - a[0]));
  const v = s <= T[0][0] ? [T[0][1] * s / T[0][0], T[0][2] * s / T[0][0]] : s <= T[1][0] ? lin(T[0], T[1], s) : lin(T[1], T[2], s);
  return v.map(x => Math.round(x * 100));
}
/** Meses que faltam no ano da data, contando o mês da data (para o IPVA proporcional). */
export const mesesRestantes = due => /^\d{4}-\d{2}/.test(due || '') ? 13 - +due.slice(5, 7) : 12;

/** Os modelos: nome, parâmetro principal, data da referência e fontes. */
export const MODELOS = {
  bebe: { nome: 'Bebê', titulo: 'Chegada do bebê', data: 'Data prevista do parto', par: [], ref: '2024-04-11', mensalMeses: 24, discreto: true,
    resumo: 'Enxoval, farmácia e os gastos dos dois primeiros anos.', fontes: [fonte('Bora Investir (B3)', '2024-04-11', 'https://borainvestir.b3.com.br/objetivos-financeiros/organizar-as-contas/fraldas-leite-roupinhas-como-planejar-os-gastos-com-um-bebe-ate-os-2-anos/'), fonte('O Liberal', '2025-10-14', 'https://www.oliberal.com/economia/quanto-custa-montar-um-enxoval-de-bebe-especialista-explica-como-economizar-e-evitar-erros-comuns-1.1031294')],
    aviso: 'Não achamos valores de 2026: a referência é de 2024.' },
  casamento: { nome: 'Casamento', titulo: 'Casamento', data: 'Data do casamento', par: [['convidados', 'Quantos convidados', CASAMENTO.convidados]], ref: '2025-12-13',
    resumo: 'A festa dividida em buffet, local, decoração e o resto, mais o civil e a lua de mel.', fontes: [fonte('Casamentos.com.br, Informe 2025', '2025-04-22', 'https://www.casamentos.com.br/artigos/como-sobreviver-organizacao-casamento-tradicoes-curiosidades-informe-setor-nupcial-brasil--c11071'), fonte('Casar.com via IstoÉ Dinheiro', '2025-12-13', 'https://istoedinheiro.com.br/quanto-custa-festa-de-casamento-122025'), fonte('meutudo (cartórios)', '2026-07-02', 'https://meutudo.com.br/blog/casamento-civil-como-funciona/')],
    aviso: 'O valor por convidado (cerca de R$ 404 a R$ 556) é uma conta do app sobre as médias publicadas.' },
  juntos: { nome: 'Morar junto', titulo: 'Morar junto', data: 'Quando vão se mudar', par: [['m2', 'Tamanho do imóvel (m²)', MORAR.m2], ['aluguelM2', 'Aluguel por m² (R$)', MORAR.aluguelM2, 'dinheiro']], ref: '2026-04-27', pessoas: 2,
    resumo: 'Caução, móveis e as contas do mês para duas pessoas, com a parte de cada um.', fontes: fontesMorar() },
  sozinho: { nome: 'Morar sozinho', titulo: 'Morar sozinho', data: 'Quando vai se mudar', par: [['m2', 'Tamanho do imóvel (m²)', MORAR.m2], ['aluguelM2', 'Aluguel por m² (R$)', MORAR.aluguelM2, 'dinheiro']], ref: '2026-04-27',
    resumo: 'Caução, móveis e as contas do mês de quem mora sozinho.', fontes: fontesMorar() },
  reforma: { nome: 'Reforma', titulo: 'Reforma', data: 'Quando quer começar a obra', par: [['m2', 'Área da reforma (m²)', 10]], ref: '2026-05-04', niveis: ['Leve', 'Média', 'Pesada'],
    resumo: 'Obra por m², imprevistos e perda de material.', fontes: [fonte('Serasa', '2026-05-04', 'https://www.serasa.com.br/credito/blog/quanto-custa-uma-reforma/'), fonte('Olhar Digital (banheiro)', '2026-03-24', 'https://olhardigital.com.br/2026/03/24/curiosidades/custo-mao-de-obra-banheiro-2026/'), fonte('IBGE, SINAPI mar/2026', '2026-03-31', 'https://biblioteca.ibge.gov.br/visualizacao/periodicos/242/ind_sinapi_2026_mar.pdf')],
    aviso: 'Só a mão de obra de um banheiro custa de R$ 2.500 a R$ 8.000 (Olhar Digital, mar/2026).' },
  intercambio: { nome: 'Intercâmbio', titulo: 'Intercâmbio', data: 'Data da viagem', par: [['semanas', 'Quantas semanas', 4], ['moeda', 'Moeda do destino', 'USD', 'moeda'], ['cotacao', 'Cotação (R$ por 1 unidade)', 0, 'cotacao']], ref: '2026-06-02',
    resumo: 'Curso, moradia, custo de vida, passagem, seguro, IOF e uma reserva.', fontes: [fonte('SKEMA', '2026-06-02', 'https://www.skema.edu/br/news/quanto-custa-intercambio'), fonte('Selo Belta 2026', '2026-01-01', 'https://www.britishcouncil.org.br/sites/default/files/belta_seal_market_research_2026_eng_compressed.pdf')],
    aviso: 'A média por cliente foi de US$ 8.283 (Belta 2026). A fonte dos pacotes é material de divulgação de uma escola.' },
  carro: { nome: 'Carro', titulo: 'Carro', data: 'Quando quer comprar', par: [['preco', 'Preço do carro (R$)', CARRO.medio, 'dinheiro']], ref: '2026-07-27', semNivel: true,
    resumo: 'Preço, documentação, IPVA do primeiro ano e o que costuma ser esquecido.', fontes: [fonte('Bright Consulting via Garagem 360', '2026-07-27', 'https://garagem360.com.br/preco-do-carro-zero-cai-pela-primeira-vez-em-6-anos-e-comprador-paga-r-5-524-a-menos/'), fonte('Governo de MG (transferência)', '2026-06-08', 'https://www.mg.gov.br/servico/transferir-propriedade-de-veiculo')] },
};
function fontesMorar() { return [fonte('Gazeta do Povo', '2026-04-27', 'https://www.gazetadopovo.com.br/economia/quanto-custa-para-um-adulto-morar-sozinho-no-brasil-em-2026/'), fonte('FipeZap via Bora Investir', '2026-01-08', 'https://borainvestir.b3.com.br/noticias/preco-do-aluguel-subiu-944-em-2025-o-dobro-da-inflacao-aponta-fipezap/'), fonte('Lei 8.245/1991', '1991-10-18', 'https://www.planalto.gov.br/ccivil_03/leis/l8245.htm')]; }
export const NIVEIS = { eco: 'Econômico', medio: 'Médio', alto: 'Caprichado' };
export const nomeNivel = (modelo, n) => MODELOS[modelo]?.niveis?.[['eco', 'medio', 'alto'].indexOf(n)] || NIVEIS[n] || '';
for (const k of IDS) if (!MODELOS[k] || !ITENS[k]) throw new Error('Modelo sem itens: ' + k);

/* ---------- Itens ---------- */
/** O id do item começa pela chave do modelo ("enxoval~a1b2c3d4"): assim a faixa é achada sem campo novo. */
const chaveDe = id => typeof id === 'string' && id.includes('~') ? id.split('~')[0] : '';
const novoId = k => `${k}~${crypto.randomUUID().slice(0, 8)}`;
const parOk = par => ({ convidados: 0, m2: 0, semanas: 0, pessoas: 0, preco: 0, aluguelM2: 0, moeda: '', cotacao: 0, ...(par || {}) });
/** Calcula a faixa e o previsto de todos os itens do modelo para estes parâmetros. Devolve [{ k, nome, tipo, faixa, prev, opc, nota }]. */
export function itensDoModelo(modelo, nivel = 'medio', par = {}, due = '') {
  const p = parOk(par), n = ['eco', 'medio', 'alto'].includes(nivel) ? nivel : 'medio', pessoas = p.pessoas > 0 ? p.pessoas : MODELOS[modelo]?.pessoas || 1, ja = {};
  return (ITENS[modelo] || []).map(d => {
    let f = d.faixa(p, n, ja, due).map(v => v == null ? null : Math.max(0, Math.round(v)));
    if (d.pessoa) f = f.map(v => v == null ? null : v * pessoas);
    const prev = Math.max(0, Math.round(d.prev ? d.prev(p, n, f, ja) : n === 'eco' ? f[0] : n === 'alto' ? (f[1] ?? f[0]) : meio(f)));
    ja[d.k] = prev;
    return { k: d.k, nome: d.nome, tipo: d.tipo || 'unico', faixa: f, prev, opc: !!d.opc, nota: d.nota || '' };
  });
}
/** Faixa e nota de um item já salvo (pelo id), recalculadas com os parâmetros da meta. null para item criado pela pessoa. */
export function referenciaDoItem(m, item) {
  const k = chaveDe(item?.id); if (!k || !m?.modelo) return null;
  return itensDoModelo(m.modelo, m.nivel, m.par, m.due).find(i => i.k === k) || null;
}
/**
 * Monta a meta de um projeto de vida. o: { modelo, nivel, par, due, nome, opcionais: [chaves ligadas], hoje }.
 * Devolve um item de goals.list pronto (o alvo é a soma dos itens únicos).
 */
export function monta({ modelo, nivel = 'medio', par = {}, due = '', nome = '', opcionais = [], hoje = hojeLocal() }) {
  const M = MODELOS[modelo]; if (!M) throw new Error('Modelo desconhecido.');
  const lig = new Set(opcionais), p = { ...parOk(par), pessoas: M.pessoas || parOk(par).pessoas || 0 };
  const itens = itensDoModelo(modelo, nivel, p, due).filter(i => !i.opc || lig.has(i.k)).map(i => ({ id: novoId(i.k), nome: i.nome, tipo: i.tipo, prev: i.prev, pago: 0, feito: false, tx: [] }));
  return { id: crypto.randomUUID(), name: String(nome || M.titulo).trim().slice(0, 60) || M.titulo, target: alvoItens(itens), due, created: hoje, upd: hoje, deposits: [],
    modelo, nivel: M.semNivel ? 'medio' : nivel, par: p, itens, ref: M.ref, alvoManual: false };
}

/* ---------- Painel ---------- */
const somaMes = (iso, n) => { const t = +iso.slice(0, 4) * 12 + +iso.slice(5, 7) - 1 + n, d = +iso.slice(8, 10), ym = `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`, ult = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate(); return `${ym}-${String(Math.min(d, ult)).padStart(2, '0')}`; };
/** Totais de um projeto: previsto x pago dos itens únicos, quanto falta pagar, excesso, custo mensal e itens em aberto. */
export function totais(m) {
  const it = m?.itens || [], un = it.filter(i => i.tipo !== 'mensal'), ms = it.filter(i => i.tipo === 'mensal'), soma = (l, f) => l.reduce((a, i) => a + f(i), 0);
  const abertos = un.filter(i => !i.feito);
  return { previsto: soma(un, i => i.prev), pago: soma(un, i => i.pago), faltaPagar: soma(abertos, i => Math.max(0, i.prev - i.pago)), excesso: soma(un, i => Math.max(0, i.pago - i.prev)),
    mensal: soma(ms, i => i.prev), abertos: abertos.length, feitos: un.length - abertos.length, unicos: un.length, mensais: ms.length, guardado: saldo(m?.deposits) };
}
/** Quanto o mês fica mais caro depois da data (soma dos itens mensais). Bebê: só por 24 meses a partir da data. */
export function custoMensalDepois(m) {
  const porMes = totais(m).mensal, M = MODELOS[m?.modelo], de = m?.due || '';
  return { porMes, de, ate: porMes && de && M?.mensalMeses ? somaMes(de, M.mensalMeses) : '', meses: M?.mensalMeses || 0 };
}
/** Custo mensal num dia: zero antes da data e depois do fim (bebê). */
export const custoMensalEm = (m, dia) => { const c = custoMensalDepois(m); return !c.porMes || !c.de || dia < c.de || (c.ate && dia >= c.ate) ? 0 : c.porMes; };
/**
 * Guardar `porMes` cabe no mês? Usa a receita típica (mediana dos últimos meses, como em poupeMais) menos o gasto essencial típico.
 * Sem receita no extrato: { sem: true } (nunca diz que cabe sem dados).
 */
export function cabeNoMes(state, porMes, hoje = hojeLocal()) {
  const rec = receitaTipica(state, hoje); if (!rec.valor || rec.meses < 1) return { sem: true, porMes };
  const ess = gastoEssencial(state, centrosEssenciais(state), hoje).valor, livre = rec.valor - ess;
  return { sem: false, porMes, receita: rec.valor, essencial: ess, livre, cabe: livre > 0 && porMes <= livre, pct: livre > 0 ? porMes / livre * 100 : null, meses: rec.meses };
}
/** Parte de cada um no custo do mês de quem mora junto: igual ou proporcional à renda (dividir-calc.reparte). Renda 0 de todos → partes iguais. */
export const partes = (total, rendas = []) => reparte(total, rendas.length ? rendas.map(r => Math.max(0, r || 0)) : [1, 1]);

/* ---------- Lembretes do aparelho ---------- */
const reais = c => 'R$ ' + (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const D = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const somaDias = (iso, n) => new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10) + n)).toISOString().slice(0, 10);
/**
 * Lembretes dos projetos de vida, de `de` a `ate`: 30 dias antes da data (itens sem pagar) e, no dia 1 seguinte, se o projeto estiver atrás do ritmo.
 * Itens { tipo: 'projeto', data, titulo, texto, tela: 'metas', tag }. Com discreto, o texto não diz o nome nem o modelo (bebê revela gravidez).
 */
export function lembretes(state, de, ate, { discreto = false } = {}) {
  const out = [], add = (data, texto, tag) => { if (data >= de && data <= ate) out.push({ tipo: 'projeto', data, titulo: 'Projeto de vida', texto, tela: 'metas', tag: 'projeto-' + tag }); };
  for (const m of state?.goals?.list || []) {
    if (!m?.modelo || !D(m.due)) continue;
    const st = statusMeta(m, de), t = totais(m), nome = discreto ? 'um projeto de vida' : m.name;
    if (st.concluida && !t.abertos) continue;
    if (t.abertos) add(somaDias(m.due, -30), discreto ? 'Um projeto de vida tem itens sem pagar e a data está chegando. Abra a Gaveta para conferir.'
      : `Faltam ${t.abertos} ${t.abertos === 1 ? 'item' : 'itens'} sem pagar em ${m.name} (${reais(t.faltaPagar)}). A data é daqui a 30 dias.`, `itens-${m.id}`);
    const dia1 = somaMes(de.slice(0, 7) + '-01', 1);
    if (st.atrasado > 0 && dia1 < m.due) add(dia1, discreto ? `Que tal guardar um pouco para ${nome} este mês?` : `${m.name} está atrás do ritmo em ${reais(st.atrasado)}. Guardando ${reais(st.ritmo?.porMes || 0)} por mês, ainda dá para chegar na data.`, `ritmo-${m.id}-${dia1.slice(0, 7)}`);
  }
  return out.sort((a, b) => a.data.localeCompare(b.data) || a.tag.localeCompare(b.tag));
}
/** Projeto cuja data chegou há até 30 dias e que deixa o mês mais caro: vira cartão no app (não push). */
export const dataChegou = (state, hoje = hojeLocal()) => (state?.goals?.list || []).filter(m => m.modelo && D(m.due) && m.due <= hoje && dias(m.due, hoje) <= 30 && custoMensalEm(m, hoje) > 0);
