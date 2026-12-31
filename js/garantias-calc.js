// Cálculos das Notas e garantias (r07, sem foto: o dono preferiu não guardar fotos; a nota fica no e-mail ou numa pasta do celular).
// Linha do tempo de cada compra: arrependimento de 7 dias (compra fora da loja), garantia do fabricante, garantia legal de 30/90 dias
// somada depois da do fabricante, garantia estendida, "Deu defeito" com os 30 dias do conserto e o texto pronto para pedir a troca.
// Puro (sem DOM), testável no Node. Valores em centavos; datas 'AAAA-MM-DD' (dia do calendário, sem fuso).
// Não é parecer jurídico: a tela diz "pelo CDC, em geral…", nunca "você tem direito".
import { ehData, somaDias, diaSemana, ehDiaUtil, diaUtilAnterior, feriado } from './datas-calc.js';
import { somaMeses } from './clt-calc.js';
import { hojeLocal, dias } from './metas-calc.js';

export { hojeLocal, dias };
export const MAX_ITENS = 200, MAX_OCORRENCIAS = 20, MESES_FAB = [0, 3, 6, 12, 24], MAX_MESES = 120;
export const CANAIS = { loja: 'Na loja', distancia: 'Pela internet ou telefone' };

/** Prazos, com a fonte e o dia em que foram conferidos. Trocar aqui se a lei mudar. */
export const PRAZOS = {
  arrependimento: { dias: 7, fonte: 'CDC, art. 49; Decreto 7.962/2013, art. 5º', link: 'https://planalto.gov.br/ccivil_03/leis/l8078compilado.htm', data: '2026-12-31',
    nota: 'Vale para compra fora da loja (internet, telefone, catálogo). Conta da assinatura ou do recebimento. Como não está claro se o dia do recebimento entra, a Gaveta mostra até o 6º dia depois dele, para não arriscar.' },
  legal: { naoDuravel: 30, duravel: 90, fonte: 'CDC, art. 26, I e II, e §1º (conta da entrega)', link: 'https://planalto.gov.br/ccivil_03/leis/l8078compilado.htm', data: '2026-12-31' },
  soma: { fonte: 'CDC, art. 50 (garantia contratual é complementar à legal); STJ, REsp 967.623 e AgInt no REsp 2.016.080/SC: a legal começa quando a do fabricante acaba', link: 'https://mpce.mp.br/decon/duvidas/produtos/garantia-contratual/', data: '2026-12-31' },
  reclamacao: { fonte: 'CDC, art. 26, §2º, I: a reclamação comprovada ao fornecedor faz o prazo parar até a resposta negativa', data: '2026-12-31' },
  conserto: { dias: 30, fonte: 'CDC, art. 18, §1º (até 30 dias; depois, a pessoa escolhe troca, devolução corrigida ou abatimento)', link: 'https://planalto.gov.br/ccivil_03/leis/l8078compilado.htm', data: '2026-12-31' },
  estendida: { desistencia: 7, fonte: 'Susep: garantia estendida é seguro; desistência em 7 dias corridos da proposta ou do bilhete', link: 'https://www.gov.br/susep/pt-br/assuntos/meu-futuro-seguro/seguros-previdencia-e-capitalizacao/seguros/seguro-de-garantia-estendida', data: '2026-12-31' },
  meses: { regra: 'Meses contados até o dia de mesmo número; sem esse dia no mês (31/01 + 1 mês), a Gaveta usa o último dia do mês, um dia antes do que diz o Código Civil (art. 132, §3º), para não arriscar.', data: '2026-12-31' },
  fimDeSemana: { regra: 'Prazo que acaba em sábado, domingo ou feriado pode ser prorrogado para o dia útil seguinte (Código Civil, art. 132, §1º), mas a Gaveta mostra o dia útil anterior como data segura.', data: '2026-12-31' },
};
/** Endereços oficiais fixos (os únicos links que a tela abre). */
export const LINKS = {
  consumidor: ['https://www.consumidor.gov.br/', 'consumidor.gov.br'],
  comoReclamar: ['https://www.gov.br/pt-br/servicos/reclamar-contra-servico-ou-produto-de-empresas-privadas', 'gov.br: como reclamar de uma empresa'],
  cdc: ['https://planalto.gov.br/ccivil_03/leis/l8078compilado.htm', 'Código de Defesa do Consumidor'],
};

/* ---------- Validação ---------- */
const O = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const L = v => Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : [];
const S = (v, n = 60) => typeof v === 'string' ? v.trim().slice(0, n) : '';
const D = v => ehData(v) ? v : '';
const V = v => Number.isSafeInteger(v) && v >= 0 && v < 1e11 ? v : 0;
const M = v => Number.isInteger(v) && v >= 0 && v <= MAX_MESES ? v : 0;
const ID = v => typeof v === 'string' && /^[\w-]{1,60}$/.test(v) ? v : '';
const novoId = () => crypto.randomUUID();
export const garantiasVazio = () => ({ itens: [], prefs: { avisar: true } });

function ocorrencias(v, compra) {
  const vistos = new Set();
  return L(v).map(o => { const entregue = D(o.entregue) >= compra ? D(o.entregue) : '', defeito = D(o.defeito) >= compra ? D(o.defeito) : '';
    const fim = x => D(x) && entregue && x >= entregue ? x : '';
    return { id: ID(o.id) || novoId(), defeito, entregue, devolvido: fim(o.devolvido), resposta: fim(o.resposta), protocolo: S(o.protocolo, 40), resolvido: o.resolvido === true }; })
    .filter(o => (o.defeito || o.entregue) && !vistos.has(o.id) && vistos.add(o.id)).slice(-MAX_OCORRENCIAS);
}
function item(x) {
  const compra = D(x.compra), nome = S(x.nome, 60); if (!compra || !nome) return null;
  const entrega = D(x.entrega) >= compra ? D(x.entrega) : compra, estMeses = M(x.estMeses);
  return { id: ID(x.id) || novoId(), nome, loja: S(x.loja, 40), nota: S(x.nota, 40), canal: x.canal === 'distancia' ? 'distancia' : 'loja', duravel: x.duravel !== false,
    compra, entrega, valor: V(x.valor), fabMeses: M(x.fabMeses), estMeses, estTipo: estMeses && x.estTipo === 'complementar' ? 'complementar' : 'estendida',
    estContrato: estMeses && D(x.estContrato) >= compra ? D(x.estContrato) : '', ocorrencias: ocorrencias(x.ocorrencias, compra), arquivado: x.arquivado === true,
    desejo: ID(x.desejo), compraMercado: ID(x.compraMercado) };
}
/** Valida a chave `garantias`: { itens, prefs: { avisar } }. Sem campo de foto. */
export function normalizaGarantias(o) {
  const g = O(O(o).garantias), vistos = new Set();
  return { itens: L(g.itens).map(item).filter(x => x && !vistos.has(x.id) && vistos.add(x.id)).slice(0, MAX_ITENS), prefs: { avisar: O(g.prefs).avisar !== false } };
}
/** Novo item a partir do formulário (valida igual ao cofre). */
export function novoItem(x) {
  const i = item({ ...x, id: novoId() });
  if (!i) throw new Error(!S(x.nome, 60) ? 'Diga o que você comprou.' : 'Informe a data da compra.');
  return i;
}

/* ---------- Datas ---------- */
const NOME_DIA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
/** Se o fim do prazo cai em sábado, domingo ou feriado nacional: { motivo, seguro } (seguro = dia útil anterior). null em dia útil. */
export function fimDeSemana(d) {
  if (!ehData(d) || ehDiaUtil(d)) return null;
  const w = diaSemana(d), f = feriado(d);
  return { motivo: w === 0 || w === 6 ? NOME_DIA[w] : `feriado (${f.replace(/ \(.*\)$/, '')})`, seguro: diaUtilAnterior(d, { antes: true }) };
}
const marco = (chave, titulo, de, ate, extra = {}) => ({ chave, titulo, de, ate, fds: fimDeSemana(ate), ...extra });

/** Pausas do prazo legal: cada reclamação com protocolo, da entrega na assistência até a resposta negativa ou a devolução (aberta = até hoje). */
function pausas(it, hj) {
  return it.ocorrencias.filter(o => o.entregue && o.protocolo).map(o => ({ de: o.entregue, ate: o.resposta || o.devolvido || hj, aberta: !o.resposta && !o.devolvido }))
    .sort((a, b) => a.de.localeCompare(b.de));
}
/**
 * Linha do tempo de um item. Devolve os marcos em ordem (arrependimento, fabricante, legal, estendida), o fim de tudo,
 * a fase de hoje ('arrependimento' | 'fabricante' | 'legal' | 'estendida' | 'vencida') e quantos dias faltam.
 */
export function linhaDoTempo(it, hj = hojeLocal()) {
  const out = [], e = it.entrega || it.compra;
  const arr = it.canal === 'distancia' ? marco('arrependimento', 'Pode desistir até', e, somaDias(e, PRAZOS.arrependimento.dias - 1)) : null;
  if (arr) out.push(arr);
  const fab = it.fabMeses ? marco('fabricante', 'Garantia do fabricante até', e, somaMeses(e, it.fabMeses), { meses: it.fabMeses }) : null;
  if (fab) out.push(fab);
  const diasLegal = it.duravel ? PRAZOS.legal.duravel : PRAZOS.legal.naoDuravel, base = fab ? fab.ate : e;
  let fimLegal = somaDias(base, diasLegal), parado = null, pausaDias = 0;
  for (const p of pausas(it, hj)) {
    const de = p.de > base ? p.de : base; if (de > fimLegal || p.ate <= de) continue;
    const n = dias(de, p.ate); fimLegal = somaDias(fimLegal, n); pausaDias += n; if (p.aberta) parado = de;
  }
  const legal = marco('legal', 'Garantia legal até', base, fimLegal, { dias: diasLegal, pausaDias, parado, depoisDoFabricante: !!fab });
  out.push(legal);
  let est = null;
  if (it.estMeses) {
    const ini = it.estTipo === 'complementar' ? e : fab ? fab.ate : e;
    est = marco('estendida', it.estTipo === 'complementar' ? 'Complementação de garantia até' : 'Garantia estendida até', ini, somaMeses(ini, it.estMeses),
      { desistirAte: it.estContrato ? somaDias(it.estContrato, PRAZOS.estendida.desistencia) : '' });
    out.push(est);
  }
  const fim = out.map(m => m.ate).sort().at(-1);
  const fase = arr && hj <= arr.ate ? 'arrependimento' : fab && hj <= fab.ate ? 'fabricante' : hj <= legal.ate || parado ? 'legal' : est && hj <= est.ate ? 'estendida' : 'vencida';
  return { marcos: out, arrependimento: arr, fabricante: fab, legal, estendida: est, fim, fase, faltam: dias(hj, fim), coberto: fase !== 'vencida' };
}
export const FASES = { arrependimento: 'Dá para desistir', fabricante: 'Na garantia do fabricante', legal: 'Na garantia legal', estendida: 'Na garantia estendida', vencida: 'Garantias acabaram' };

/** Situação de um conserto: dias na assistência, até quando vai o prazo de 30 dias e se passou. */
export function conserto(o, hj = hojeLocal()) {
  if (!o.entregue) return null;
  const ate = o.devolvido || hj, n = dias(o.entregue, ate), limite = somaDias(o.entregue, PRAZOS.conserto.dias);
  return { aberto: !o.devolvido, dias: n, limite, fds: fimDeSemana(limite), passou: (o.devolvido || hj) > limite, faltam: dias(hj, limite) };
}
/** Total de dias em conserto no item (soma de todas as vezes, sem afirmar o que isso garante). */
export const diasEmConserto = (it, hj = hojeLocal()) => it.ocorrencias.reduce((s, o) => s + (conserto(o, hj)?.dias || 0), 0);
/** Ocorrência aberta (ainda na assistência ou sem resposta), a mais recente. */
export const aberta = it => [...it.ocorrencias].reverse().find(o => !o.resolvido && !o.devolvido) || null;

/** Lista para a tela: ativos primeiro (pela fase e pelo fim mais perto), depois os arquivados. */
export function itens(state, { arquivados = false, hoje: hj = hojeLocal() } = {}) {
  return (O(state).garantias?.itens || []).filter(i => !!i.arquivado === arquivados).map(i => ({ i, t: linhaDoTempo(i, hj), ab: aberta(i) }))
    .sort((a, b) => (a.t.coberto === b.t.coberto ? 0 : a.t.coberto ? -1 : 1) || (a.t.coberto ? a.t.fim.localeCompare(b.t.fim) : b.t.fim.localeCompare(a.t.fim)));
}

/* ---------- Texto pronto ---------- */
const br = d => d ? d.split('-').reverse().join('/') : '';
const reais = c => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' ');
/** Pedidos possíveis no conserto vencido. */
export const PEDIDOS = { troca: 'a troca do produto por outro igual, em perfeitas condições', devolucao: 'a devolução do valor pago, corrigido', abatimento: 'o abatimento proporcional do preço' };
/**
 * Texto pronto (só nome, loja, datas, nota e protocolo: sem CPF nem endereço). tipo:
 * 'arrependimento' (art. 49), 'defeito' (pedir o conserto na garantia), 'conserto' (passou dos 30 dias: troca, devolução ou abatimento).
 */
export function textoPronto(it, tipo, { hoje: hj = hojeLocal(), pedido = 'troca' } = {}) {
  const loja = it.loja ? ` na ${it.loja}` : '', nota = it.nota ? ` (nota fiscal nº ${it.nota})` : '', valor = it.valor ? `, no valor de ${reais(it.valor)}` : '';
  const compra = `Comprei ${it.nome}${loja} em ${br(it.compra)}${nota}${valor}`, o = aberta(it) || it.ocorrencias.at(-1), t = linhaDoTempo(it, hj);
  if (tipo === 'arrependimento') { const rec = it.entrega !== it.compra ? ` e recebi o produto em ${br(it.entrega)}` : '';
    return `${compra}${rec}. A compra foi feita fora da loja física. Quero desistir da compra, como prevê o art. 49 do Código de Defesa do Consumidor e o art. 5º do Decreto 7.962/2013. Peço o cancelamento, a devolução imediata de todo o valor pago (com o estorno no cartão, se for o caso) e a confirmação deste pedido.`; }
  if (tipo === 'conserto' && o?.entregue) {
    const c = conserto(o, hj);
    return `${compra}. Entreguei o produto para conserto em ${br(o.entregue)}${o.protocolo ? `, protocolo ${o.protocolo}` : ''}. O prazo de 30 dias do art. 18, §1º, do Código de Defesa do Consumidor terminou em ${br(c.limite)} sem que o defeito fosse resolvido. Peço ${PEDIDOS[pedido] || PEDIDOS.troca}, como prevê o mesmo artigo. Aguardo a resposta por escrito.`;
  }
  const quando = o?.defeito ? ` Em ${br(o.defeito)}, o produto apresentou defeito.` : ' O produto apresentou defeito.';
  return `${compra}.${quando} Ele está dentro da garantia (${t.fabricante && hj <= t.fabricante.ate ? `do fabricante, até ${br(t.fabricante.ate)}` : `legal, até ${br(t.legal.ate)}`}). Peço o conserto, como prevê o art. 18 do Código de Defesa do Consumidor, e o número de protocolo deste atendimento.`;
}

/* ---------- Avisos do aparelho (tipo 'garantia', vira 'anual' no servidor) ---------- */
/**
 * Lembretes entre `de` e `ate`, no máximo um por dia: { data, prio, titulo, texto, tela: 'compras', tag, tipo: 'garantia' }.
 * 1. arrependimento: 2 dias antes do fim (só compra a distância); 2. garantia acabando: 30 dias antes do fim de tudo;
 * 3. conserto: no 25º e no 31º dia na assistência; 4. estendida: 1 dia antes de acabar o prazo para desistir.
 * Com `discreto`, sem o nome do produto.
 */
export function lembretes(state, de, ate, { discreto = false, hoje: hj = hojeLocal() } = {}) {
  const G = O(O(state).garantias); if (O(G.prefs).avisar === false) return [];
  const out = [], add = (data, prio, titulo, texto, tag) => { if (data >= de && data <= ate) out.push({ data, prio, titulo, texto, tela: 'compras', tag: 'garantia-' + tag, tipo: 'garantia' }); };
  for (const it of L(G.itens)) { if (it.arquivado || !it.compra) continue;
    let t; try { t = linhaDoTempo(it, hj); } catch { continue; }
    const n = discreto ? 'uma compra' : it.nome;
    if (t.arrependimento) add(somaDias(t.arrependimento.ate, -2), 1, 'Arrependimento', `Faltam 2 dias para desistir de ${n} sem precisar de motivo.`, `arr-${it.id}`);
    if (!t.legal.parado) add(somaDias(t.fim, -30), 3, 'Garantia acabando', `A garantia de ${n} acaba em 30 dias. Teste o produto agora.`, `fim-${it.id}-${t.fim}`);
    for (const o of it.ocorrencias) if (o.entregue && !o.devolvido) {
      add(somaDias(o.entregue, 25), 2, 'Conserto', `${discreto ? 'Um produto' : it.nome} está há 25 dias na assistência. O prazo de 30 dias acaba em ${br(somaDias(o.entregue, 30))}.`, `c25-${o.id}`);
      add(somaDias(o.entregue, 31), 1, 'Conserto', `Passaram 30 dias do conserto de ${n}. Pelo CDC, em geral dá para pedir a troca, a devolução ou o abatimento. A Gaveta tem o texto pronto.`, `c31-${o.id}`);
    }
    if (t.estendida?.desistirAte) add(somaDias(t.estendida.desistirAte, -1), 2, 'Garantia estendida', `Amanhã acaba o prazo para desistir da garantia estendida de ${n}.`, `est-${it.id}`);
  }
  const porDia = new Map(); for (const x of out) (porDia.get(x.data) || porDia.set(x.data, []).get(x.data)).push(x);
  return [...porDia.values()].map(xs => { xs.sort((a, b) => a.prio - b.prio || a.tag.localeCompare(b.tag)); const [p, ...r] = xs;
    return r.length ? { ...p, texto: `${p.texto} E mais ${r.length} ${r.length === 1 ? 'aviso' : 'avisos'} de garantia.` } : p; }).sort((a, b) => a.data.localeCompare(b.data));
}
