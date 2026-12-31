// Cálculos e dados de: Dinheiro esquecido (checklist anual). Puro (sem DOM), testável no Node.
// O app não consulta nada sozinho: mostra o que conferir, quando e onde (só sites oficiais fixos aqui no código),
// lembra na época certa e guarda quanto a pessoa recuperou. Não guarda CPF, PIS, senha, chave Pix nem print.
import { plain } from './parsers.js';

const RECEITA = '_receita'; // igual ao de state.js
export const CONSULTA = '2026-12-31';
export const MAX_VENC = 40, MAX_ANOS = 10;

/** Únicos endereços que a tela abre. Cada um tem de ser https e estar nesta lista (há teste). */
export const HOSTS = ['valoresareceber.bcb.gov.br', 'www.bcb.gov.br', 'www.gov.br', 'www.caixa.gov.br', 'www.investidor.b3.com.br', 'www.b3.com.br',
  'portal.fazenda.sp.gov.br', 'www.estado.rs.gov.br', 'notafiscalmineira.fazenda.mg.gov.br'];
/** Domínios oficiais aceitos (ficha R15): todo host da lista acima pertence a um deles. */
export const DOMINIOS = ['bcb.gov.br', 'gov.br', 'caixa.gov.br', 'b3.com.br', 'fazenda.sp.gov.br', 'estado.rs.gov.br', 'fazenda.mg.gov.br'];
export const urlPermitida = u => { try { const x = new URL(u); return x.protocol === 'https:' && HOSTS.includes(x.host) && !x.username && !x.password; } catch { return false; } };

export const ALERTA = 'O BC, a Caixa e a Receita não mandam link nem ligam. Nada é cobrado para resgatar. Ninguém pede sua senha.';

/**
 * Datas e valores por ano. Troque aqui quando sair o calendário oficial.
 * `confirmado: false` aparece na tela como "a confirmar" e a pessoa pode editar a data (fica em esquecido.datas).
 */
export const REGRAS = {
  abono: {
    2027: { anoBase: 2025, teto: 287400, consulta: '2027-02-05', fim: '2027-12-30', confirmado: true,
      // Pagamento pelo mês de nascimento (PIS; o MTE publicou uma tabela só, então o Pasep segue a mesma até sair outra).
      pag: ['2027-02-15', '2027-03-15', '2027-04-15', '2027-04-15', '2027-05-17', '2027-05-17', '2027-06-15', '2027-06-15', '2027-07-15', '2027-07-15', '2027-08-16', '2027-08-16'],
      fonte: ['https://www.gov.br/trabalho-e-emprego/pt-br/servicos/trabalhador/abono-salarial', 'Ministério do Trabalho: abono salarial'], data: '2026-12-12' },
  },
  /** Lotes da restituição do IR. 2027 ainda não saiu: datas no modelo de 2026 (último dia útil de maio a agosto). */
  irLotes: {
    2026: { datas: ['2026-05-29', '2026-06-30', '2026-07-31', '2026-08-31'], confirmado: true },
    2027: { datas: ['2027-05-31', '2027-06-30', '2027-07-30', '2027-08-31'], confirmado: false },
  },
  /** Restituição automática ("cashback do IR"): piloto de 2026. Não se sabe se repete. */
  irAuto: { 2026: { consulta: '2026-07-08', pagamento: '2026-07-15', confirmado: true } },
  pisAntigoAte: '2028-09-30',
  salarioMinimo: { 2027: 174300 },
};

/** Catálogo. janela(ano, ctx) → [{ de, ate }] (vazio = qualquer época do ano). */
const L1 = (url, nome) => [url, nome];
const SVR = L1('https://valoresareceber.bcb.gov.br/', 'Valores a Receber (Banco Central)');
const SVR_GOV = L1('https://www.gov.br/pt-br/servicos/consultar-e-solicitar-a-devolucao-de-valores-a-receber', 'gov.br: como pedir a devolução');
const CAIXA = L1('https://www.caixa.gov.br/', 'Caixa (site oficial)');
const RF_CONSULTA = L1('https://www.gov.br/receitafederal/pt-br/assuntos/restituicoes-e-compensacoes/consultar-restituicao', 'Receita Federal: consultar restituição');
const RF_OBTER = L1('https://www.gov.br/receitafederal/pt-br/assuntos/restituicoes-e-compensacoes/obter-restituicao', 'Receita Federal: obter a restituição');
const CTPS = L1('https://www.gov.br/trabalho-e-emprego/pt-br/servicos/trabalhador/carteira-de-trabalho', 'Carteira de Trabalho Digital');

export const ITENS = [
  { id: 'svr', nome: 'Valores a Receber do Banco Central', grupo: 'banco',
    curto: 'Dinheiro esquecido em banco, consórcio, tarifa cobrada a mais ou conta encerrada. Quase todo mundo deveria olhar uma vez por ano.',
    passos: ['Abra o site do Valores a Receber (link abaixo). Ele pede a conta gov.br nível prata ou ouro.', 'Veja se aparece algum valor e de qual instituição.', 'Peça a devolução com a sua chave Pix. O dinheiro cai em até 12 dias úteis.'],
    prazo: 'Sem prazo final publicado.', links: [SVR, SVR_GOV], confirmado: true },
  { id: 'pis-antigo', nome: 'Cotas do PIS/Pasep antigo (1971 a 1988)', grupo: 'trabalho', quem: p => p.antigo,
    curto: 'Quem trabalhou de carteira ou no serviço público entre 1971 e 1988, ou é herdeiro de quem trabalhou, pode ter cotas do fundo PIS/Pasep.',
    passos: ['Baixe o app FGTS, da Caixa, na loja oficial do celular, e entre com a conta gov.br.', 'Procure a parte das cotas do PIS/Pasep (Repis Cidadão) e faça o pedido.', 'Herdeiro: o pedido é com os documentos do falecido; veja no app ou numa agência da Caixa.'],
    prazo: 'Até setembro de 2028. Depois disso o dinheiro vai para o Tesouro.', fim: REGRAS.pisAntigoAte, links: [CAIXA], confirmado: true },
  { id: 'abono', nome: 'Abono salarial (PIS/Pasep)', grupo: 'trabalho',
    curto: 'Quem trabalhou de carteira assinada no ano-base, com média de salário até o teto, pode receber até um salário mínimo.',
    passos: ['A partir da data da consulta, abra a Carteira de Trabalho Digital (app ou gov.br) e veja a aba Benefícios.', 'Confira o valor e a data do seu pagamento, que segue o mês em que você nasceu.', 'Quem tem conta na Caixa ou no Banco do Brasil costuma receber direto nela.'],
    links: [L1('https://www.gov.br/trabalho-e-emprego/pt-br/servicos/trabalhador/abono-salarial', 'Ministério do Trabalho: abono salarial'), CTPS], confirmado: true },
  { id: 'fgts', nome: 'FGTS de conta antiga', grupo: 'trabalho',
    curto: 'Conta de FGTS de um emprego antigo pode ser sacada quando você fica 3 anos seguidos sem carteira assinada (Lei 8.036, art. 20, VIII). E vale ver se há saldo esquecido.',
    passos: ['Abra o app FGTS, da Caixa, e veja todas as contas, inclusive as de empregos antigos.', 'Se você está há 3 anos ou mais sem carteira assinada, peça o saque pelo app.'],
    prazo: 'Sem data no ano: o app avisa quando completar 3 anos sem carteira, se você informar o mês.', links: [CAIXA], confirmado: true },
  { id: 'ir', nome: 'Restituição do Imposto de Renda', grupo: 'imposto',
    curto: 'Restituição que não foi resgatada fica disponível por 5 anos. E vale conferir em que lote a deste ano caiu.',
    passos: ['Consulte a restituição no site da Receita (ou no app Meu Imposto de Renda).', 'Não resgatou em até 1 ano? Peça de novo no Banco do Brasil; depois disso, no e-CAC, em Solicitar restituição não resgatada.', 'Se não caiu em nenhum lote, veja se a declaração ficou presa na malha.'],
    prazo: '5 anos desde a primeira liberação.', links: [RF_CONSULTA, RF_OBTER], confirmado: true },
  { id: 'ir-auto', nome: 'Restituição automática do IR', grupo: 'imposto',
    curto: 'Em 2026 houve um teste: quem não declarou, mas teve imposto retido, recebeu até R$ 1.000 por Pix no CPF. A Receita ainda não disse se repete.',
    passos: ['Fique de olho nas notícias no site da Receita.', 'Se repetir, a consulta é no site da Receita; o dinheiro cai por Pix na chave CPF.'],
    prazo: 'A confirmar.', links: [RF_CONSULTA], confirmado: false },
  { id: 'nota-sp', nome: 'Nota Fiscal Paulista', grupo: 'nota', quem: p => p.uf === 'SP',
    curto: 'Os créditos da Nota Fiscal Paulista vencem 12 meses depois de liberados.',
    passos: ['Entre no site ou no app da Nota Fiscal Paulista.', 'Veja os créditos liberados e transfira para a sua conta.', 'Anote abaixo, em Vencimentos, a data em que os créditos vencem.'],
    prazo: '12 meses após a liberação (regra vista em fonte não oficial: a confirmar).', links: [L1('https://portal.fazenda.sp.gov.br/servicos/nfp', 'Secretaria da Fazenda de SP: Nota Fiscal Paulista')], confirmado: false },
  { id: 'nota-rs', nome: 'Nota Fiscal Gaúcha', grupo: 'nota', quem: p => p.uf === 'RS',
    curto: 'Prêmios da Nota Fiscal Gaúcha precisam ser resgatados em 90 dias, por Pix no CPF ou no Banrisul. O Receita Certa devolve parte do ICMS.',
    passos: ['Abra o app ou o site da Nota Fiscal Gaúcha e veja Meus Prêmios.', 'Resgate dentro do prazo. O que não for resgatado volta para o programa.', 'Anote abaixo, em Vencimentos, a data limite de cada prêmio.'],
    prazo: '90 dias após o resultado.', links: [L1('https://www.estado.rs.gov.br/', 'Governo do Rio Grande do Sul')], confirmado: true },
  { id: 'nota-mg', nome: 'Nota Fiscal Mineira', grupo: 'nota', quem: p => p.uf === 'MG',
    curto: 'A Nota Fiscal Mineira é só sorteio, sem crédito em dinheiro. Vale conferir se algum cupom seu foi sorteado.',
    passos: ['Abra o app ou o site da Nota Fiscal Mineira.', 'Veja se há prêmio sorteado em seu nome e como resgatar.'],
    prazo: 'Prazo do prêmio não informado.', links: [L1('https://notafiscalmineira.fazenda.mg.gov.br/', 'Nota Fiscal Mineira (Secretaria de Fazenda de MG)')], confirmado: true },
  { id: 'pontos', nome: 'Cashback, pontos e milhas', grupo: 'consumo',
    curto: 'Pontos do cartão, milhas e cashback vencem. Anote o programa e a data que o app dele mostra: a Gaveta avisa 30 e 7 dias antes.',
    passos: ['Abra o app do cartão e de cada programa de pontos ou milhas.', 'Procure a data de validade dos pontos e do cashback.', 'Cadastre abaixo, em Vencimentos, cada programa e a data.'],
    prazo: 'Cada programa tem o seu.', links: [], confirmado: true },
  { id: 'vales', nome: 'Saldo de vales e cartões-presente', grupo: 'consumo', janela: ano => [{ de: `${ano}-01-01`, ate: `${ano}-01-31` }, { de: `${ano}-12-01`, ate: `${ano}-12-31` }],
    curto: 'Vale-refeição, vale-alimentação e cartões-presente ou pré-pagos guardam saldo. Uma revisão no começo e no fim do ano evita perder o que sobrou.',
    passos: ['Abra o app de cada vale ou cartão e veja o saldo.', 'Cartão-presente tem validade: cadastre em Vencimentos.'],
    prazo: 'Cada emissor tem o seu (a confirmar no cartão).', links: [], confirmado: true },
  { id: 'consorcio', nome: 'Consórcio encerrado', grupo: 'banco',
    curto: 'Quem desistiu ou não foi sorteado num consórcio que já acabou pode ter dinheiro a receber. A taxa de permanência vai comendo esse saldo.',
    passos: ['Veja no Valores a Receber se aparece a administradora.', 'Se não aparecer, fale com a administradora do consórcio.'],
    prazo: 'Sem prazo limite, mas o saldo diminui com a taxa de permanência.', links: [SVR], confirmado: true },
  { id: 'b3', nome: 'Ações e dividendos esquecidos', grupo: 'invest',
    curto: 'Ações antigas (de herança, de privatização ou de uma corretora que você nem usa) e dividendos não recebidos. O dividendo prescreve em 3 anos (Lei 6.404, art. 287).',
    passos: ['Entre na Área do Investidor da B3 com a conta gov.br e veja posições e proventos.', 'Ações muito antigas, que não aparecem lá: fale com o RI da empresa ou com o banco escriturador.'],
    prazo: 'Dividendo: 3 anos.', links: [L1('https://www.investidor.b3.com.br/', 'Área do Investidor da B3'), L1('https://www.gov.br/investidor/pt-br', 'Portal do Investidor (gov.br)')], confirmado: true },
];
export const item = id => ITENS.find(i => i.id === id);
export const ST = { nada: 'Não tinha nada', achei: 'Achei', recebido: 'Já recebi', pular: 'Não se aplica' };
export const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'];
export const TIPOS_VENC = { pontos: 'Pontos ou milhas', cashback: 'Cashback', nota: 'Prêmio ou crédito de nota fiscal', presente: 'Cartão-presente ou pré-pago', outro: 'Outro' };

/* ---------- Validação ---------- */
const O = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const L = v => Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : [];
const S = (v, n = 60) => typeof v === 'string' ? v.trim().slice(0, n) : '';
const D = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v + 'T12:00:00Z')) && new Date(v + 'T12:00:00Z').toISOString().slice(0, 10) === v ? v : '';
const YM = v => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v) ? v : '';
const V = v => Number.isSafeInteger(v) && v > 0 && v < 1e12 ? v : 0;
const ANO = k => /^20\d{2}$/.test(k);
export const esquecidoVazio = () => ({ perfil: { uf: '', mesNasc: 0, antigo: false, semCarteira: '', visto: false }, anos: {}, vencimentos: [], datas: {} });

/** Valida a chave `esquecido`. O vínculo com um lançamento (txId) cai se o lançamento não existe mais. */
export function normaliza(o) {
  const src = O(o), e = O(src.esquecido), p = O(e.perfil), out = esquecidoVazio();
  const txs = Array.isArray(src.tx) ? new Set(src.tx.map(t => t?.id).filter(Boolean)) : null;
  const tx = v => typeof v === 'string' && v && v.length <= 60 && (!txs || txs.has(v)) ? v : '';
  out.perfil = { uf: UFS.includes(p.uf) ? p.uf : '', mesNasc: Number.isInteger(p.mesNasc) && p.mesNasc >= 0 && p.mesNasc <= 12 ? p.mesNasc : 0,
    antigo: p.antigo === true, semCarteira: YM(p.semCarteira), visto: p.visto === true };
  const ids = new Set(ITENS.map(i => i.id));
  for (const ano of Object.keys(O(e.anos)).filter(ANO).sort().slice(-MAX_ANOS)) {
    const regs = {};
    for (const [k, r0] of Object.entries(O(e.anos[ano]))) {
      const r = O(r0); if (!ids.has(k) || !ST[r.st]) continue;
      const t = tx(r.txId);
      regs[k] = { st: r.st, em: D(r.em), valor: r.st === 'achei' || r.st === 'recebido' ? V(r.valor) : 0, txId: r.st === 'recebido' ? t : '', ...(r.st === 'recebido' && t && r.novo === true && { novo: true }) };
    }
    out.anos[ano] = regs;
  }
  const vv = new Set();
  out.vencimentos = L(e.vencimentos).map(v => ({ id: S(v.id, 60) || crypto.randomUUID(), nome: S(v.nome, 60), data: D(v.data), valor: V(v.valor), tipo: TIPOS_VENC[v.tipo] ? v.tipo : 'outro' }))
    .filter(v => v.nome && v.data && !vv.has(v.id) && vv.add(v.id)).sort((a, b) => a.data.localeCompare(b.data)).slice(0, MAX_VENC);
  for (const [ano, d0] of Object.entries(O(e.datas))) {
    if (!ANO(ano)) continue; const d = O(d0), lotes = Array.isArray(d.irLotes) ? [...new Set(d.irLotes.map(D).filter(x => x.startsWith(ano)))].sort().slice(0, 8) : [];
    const auto = D(d.irAuto).startsWith(ano) ? d.irAuto : '';
    if (lotes.length || auto) out.datas[ano] = { ...(lotes.length && { irLotes: lotes }), ...(auto && { irAuto: auto }) };
  }
  return { esquecido: out };
}

/* ---------- Datas ---------- */
export const hojeLocal = (d = new Date()) => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const dn = iso => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 864e5;
export const dias = (de, ate) => Math.round(dn(ate) - dn(de));
export const somaDias = (iso, n) => new Date((dn(iso) + n) * 864e5).toISOString().slice(0, 10);
const somaMeses = (ym, n) => { const t = +ym.slice(0, 4) * 12 + +ym.slice(5, 7) - 1 + n; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`; };
/** O checklist de dezembro já é o do ano seguinte (entra no fechamento do ano); de janeiro a novembro, o do ano corrente. */
export const anoChecklist = (hoje = hojeLocal()) => +hoje.slice(0, 4) + (hoje.slice(5, 7) === '12' ? 1 : 0);
/** Segunda segunda-feira de janeiro: o lembrete "Confira seu dinheiro esquecido". */
export function segundaSemanaJaneiro(ano) { let d = `${ano}-01-01`; while (new Date(dn(d) * 864e5).getUTCDay() !== 1) d = somaDias(d, 1); return somaDias(d, 7); }

/** Calendário do abono de um ano, ou null se ainda não publicado. */
export const abono = ano => REGRAS.abono[ano] || null;
/** Dia de pagamento do abono pelo mês de nascimento (1–12). */
export const pagamentoAbono = (ano, mes) => abono(ano)?.pag[mes - 1] || '';
/** Lotes do IR do ano: os que a pessoa informou, senão os da tabela. `confirmado` diz se dá para avisar. */
export function lotesIR(ano, datas = {}) {
  const meus = O(datas[ano]).irLotes, r = REGRAS.irLotes[ano];
  if (meus?.length) return { datas: meus, confirmado: true, informado: true };
  return r ? { datas: r.datas, confirmado: r.confirmado, informado: false } : { datas: [], confirmado: false, informado: false };
}
export function irAuto(ano, datas = {}) {
  const meu = O(datas[ano]).irAuto, r = REGRAS.irAuto[ano];
  if (meu) return { pagamento: meu, confirmado: true, informado: true };
  return r ? { ...r, informado: false } : null;
}
/** Quando completa 3 anos sem carteira (primeiro dia do mês), a partir de "AAAA-MM". */
export const fgtsLiberaEm = semCarteira => YM(semCarteira) ? somaMeses(semCarteira, 36) + '-01' : '';

/* ---------- O checklist do ano ---------- */
/**
 * Itens do ano para este perfil, cada um com o grupo ('agora' | 'depois' | 'feito'), o texto de quando e o registro.
 * ctx: { regs (registros do ano), datas, vales (mercado.vales) }. Ordem: agora › depois › feito, e dentro de cada um a ordem do catálogo.
 */
export function itensDoAno(perfil, ano, hoje = hojeLocal(), { regs = {}, datas = {}, vales = [] } = {}) {
  const p = { uf: '', mesNasc: 0, antigo: false, semCarteira: '', ...O(perfil) }, out = [];
  for (const it of ITENS) {
    if (it.quem && !it.quem(p)) continue;
    if (it.fim && hoje > it.fim) continue; // ex.: PIS antigo some depois de 30/09/2028
    const r = regs[it.id] || null, x = { it, reg: r, grupo: 'agora', quando: '', aConfirmar: !it.confirmado, prazoData: it.fim || '' };
    if (it.id === 'abono') {
      const A = abono(ano);
      if (!A) Object.assign(x, { grupo: 'depois', quando: `Datas do abono de ${ano} ainda não publicadas.`, semCalendario: true });
      else {
        const pg = p.mesNasc ? A.pag[p.mesNasc - 1] : '';
        Object.assign(x, { prazoData: A.fim, pagamento: pg, calendario: A });
        if (hoje > A.fim) { x.grupo = 'feito'; x.quando = `O saque acabou em ${br(A.fim)}.`; x.encerrado = true; }
        else if (hoje < A.consulta) { x.grupo = 'depois'; x.quando = `A consulta abre em ${br(A.consulta)}.${pg ? ` Seu pagamento: ${br(pg)}.` : ''}`; }
        else x.quando = `${pg ? `Seu pagamento: ${br(pg)}. ` : ''}Saque até ${br(A.fim)}.`;
      }
    } else if (it.id === 'fgts') {
      const lib = fgtsLiberaEm(p.semCarteira);
      if (lib && hoje < lib) { x.grupo = 'depois'; x.quando = `Você completa 3 anos sem carteira em ${br(lib)}. Até lá, dá para ver o saldo no app.`; x.libera = lib; }
      else if (lib) x.quando = 'Você já tem 3 anos sem carteira: pode pedir o saque das contas antigas.';
    } else if (it.id === 'ir') {
      const l = lotesIR(ano, datas);
      x.lotes = l; x.aConfirmar = !l.confirmado;
      x.quando = l.datas.length ? `Lotes de ${ano}: ${l.datas.map(br).join(', ')}${l.confirmado ? '' : ' (a confirmar)'}.` : `Lotes de ${ano} ainda não publicados.`;
    } else if (it.id === 'ir-auto') {
      const a = irAuto(ano, datas); x.auto = a;
      if (a?.confirmado) { x.aConfirmar = false; x.quando = `Pagamento em ${br(a.pagamento)}.`; if (hoje < somaDias(a.pagamento, -30)) x.grupo = 'depois'; }
      else { x.grupo = 'depois'; x.quando = `Ainda não se sabe se haverá em ${ano} (a confirmar).`; }
    } else if (it.id === 'pis-antigo') {
      x.quando = `Prazo: até ${br(it.fim)}.`;
    } else if (it.id === 'vales') {
      x.vales = vales || [];
      const js = it.janela(ano), dentro = js.some(j => hoje >= j.de && hoje <= j.ate), prox = js.find(j => hoje < j.de);
      if (!dentro) { x.grupo = 'depois'; x.quando = prox ? `Revisão em ${MESES[+prox.de.slice(5, 7) - 1]}.` : ''; }
    }
    if (r && x.grupo !== 'feito') x.grupo = r.st === 'achei' ? 'agora' : 'feito';
    else if (r && r.st === 'achei' && x.encerrado) x.grupo = 'agora';
    out.push(x);
  }
  const ordem = { agora: 0, depois: 1, feito: 2 };
  return out.map((x, i) => ({ x, i })).sort((a, b) => ordem[a.x.grupo] - ordem[b.x.grupo] || a.i - b.i).map(a => a.x);
}
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const br = iso => iso ? iso.split('-').reverse().join('/') : '';

/** Resumo do ano: quantos para agora, depois, feitos, achado ainda a receber e recuperado. */
export function resumoAno(E, ano, hoje = hojeLocal(), vales = []) {
  const lista = itensDoAno(E.perfil, ano, hoje, { regs: E.anos[ano] || {}, datas: E.datas, vales });
  const n = g => lista.filter(x => x.grupo === g).length;
  const regs = Object.values(E.anos[ano] || {});
  return { lista, agora: lista.filter(x => x.grupo === 'agora' && x.reg?.st !== 'achei').length, achados: lista.filter(x => x.reg?.st === 'achei').length,
    depois: n('depois'), feitos: n('feito'), total: lista.length,
    aReceber: regs.filter(r => r.st === 'achei').reduce((s, r) => s + r.valor, 0), recuperado: recuperadoNoAno(E, ano) };
}
/** Quanto a pessoa recebeu num ano civil (pela data do "Já recebi"), somando todos os checklists. */
export function recuperadoNoAno(E, ano) {
  let s = 0; for (const regs of Object.values(E.anos || {})) for (const r of Object.values(regs)) if (r.st === 'recebido' && (r.em || '').startsWith(String(ano))) s += r.valor;
  return s;
}
/** Para o passo do fechamento do ano e para a linha viva do cartão: "2 itens para conferir agora". */
export function linhaViva(E, hoje = hojeLocal(), vales = []) {
  const R = resumoAno(E, anoChecklist(hoje), hoje, vales), n = R.agora + R.achados;
  if (!E.perfil.visto) return 'Confira se tem dinheiro parado em seu nome.';
  return n ? `${n} ${n === 1 ? 'item' : 'itens'} para conferir agora` : R.depois ? 'Em dia por agora' : 'Checklist do ano concluído';
}

/* ---------- Marcar ---------- */
/** Marca o item no ano. 'achei' guarda o valor (opcional). Para 'recebido', use receber(). Devolve o registro anterior (para desfazer). */
export function marcar(E, ano, id, st, { valor = 0, em = hojeLocal() } = {}) {
  if (!item(id)) throw new Error('Item desconhecido.');
  if (!ST[st] || st === 'recebido') throw new Error('Situação inválida.');
  if (valor && !(Number.isSafeInteger(valor) && valor > 0)) throw new Error('Informe um valor como 150,00.');
  const regs = E.anos[ano] ||= {}, antes = regs[id] ? { ...regs[id] } : null;
  if (antes?.st === 'recebido' && antes.novo) throw new Error('Desfaça o "Já recebi" antes, para tirar o lançamento criado.');
  regs[id] = { st, em, valor: st === 'achei' ? valor : 0, txId: '' };
  return antes;
}
/** Volta o registro ao que era (ou apaga). */
export function volta(E, ano, id, antes) { const regs = E.anos[ano] ||= {}; if (antes) regs[id] = antes; else delete regs[id]; }

const PALAVRAS = ['valores a receber', 'bcb', 'banco central', 'pis', 'pasep', 'abono', 'fgts', 'restitui', 'receita federal', 'irpf', 'nota fiscal', 'nfp', 'cashback', 'consorcio', 'dividendo', 'provento'];
/** Entradas já lançadas que parecem este dinheiro: mesmo valor até 15 dias de distância, ou palavra típica com valor perto (10%). */
export function entradasIguais(tx, data, valor) {
  return (tx || []).filter(t => t.amount > 0 && Math.abs(dias(t.date, data)) <= 15).map(t => {
    const igual = t.amount === valor, d = plain(t.desc), nome = PALAVRAS.some(w => d.includes(w)), perto = Math.abs(t.amount - valor) <= valor * 0.1;
    return igual || (nome && perto) ? { t, igual, nome } : null;
  }).filter(Boolean).sort((a, b) => (b.igual + b.nome) - (a.igual + a.nome) || Math.abs(dias(a.t.date, data)) - Math.abs(dias(b.t.date, data)));
}
export const descRecebido = id => `${item(id)?.nome || 'Dinheiro esquecido'} (recuperado)`.slice(0, 300);

/**
 * "Já recebi": grava valor e data e, se pedido, cria a entrada em Receita (manual) ou liga a uma que já existe.
 * Chamar de novo não duplica: se já há lançamento ligado, ele é atualizado em vez de criar outro.
 * Devolve o que mudou, para desfazer().
 */
export function receber(state, ano, id, { valor, data = hojeLocal(), lancar = false, jaLancado = '', novoId = () => crypto.randomUUID(), desc } = {}) {
  if (!item(id)) throw new Error('Item desconhecido.');
  if (!(Number.isSafeInteger(valor) && valor > 0)) throw new Error('Informe o valor recebido.');
  if (!D(data)) throw new Error('Informe a data em que o dinheiro caiu.');
  const E = state.esquecido, regs = E.anos[ano] ||= {}, antes = regs[id] ? { ...regs[id] } : null;
  const ligado = antes?.txId ? (state.tx || []).find(t => t.id === antes.txId) : null;
  let txId = '', novo = false, criado = null, mudou = null;
  if (ligado && antes.novo) { mudou = { t: ligado, amount: ligado.amount, date: ligado.date }; ligado.amount = valor; ligado.date = data; txId = ligado.id; novo = true; }
  else if (jaLancado) { const t = (state.tx || []).find(t => t.id === jaLancado); if (!t) throw new Error('O lançamento escolhido não existe mais.'); txId = t.id; }
  else if (lancar) {
    criado = { id: novoId(), date: data, desc: String(desc || descRecebido(id)).trim().slice(0, 300), amount: valor, cat: RECEITA, account: 'Manual', fitid: '', importId: '', review: false, manual: true, src: 'manual' };
    state.tx.push(criado); txId = criado.id; novo = true;
  } else if (ligado) txId = ligado.id;
  regs[id] = { st: 'recebido', em: data, valor, txId, ...(novo && { novo: true }) };
  return { antes, criado, mudou };
}
/** Desfaz o "Já recebi": tira só o lançamento que o app criou e volta o registro anterior. */
export function desfazer(state, ano, id, r) {
  if (r.criado) state.tx = state.tx.filter(t => t.id !== r.criado.id);
  if (r.mudou) Object.assign(r.mudou.t, { amount: r.mudou.amount, date: r.mudou.date });
  volta(state.esquecido, ano, id, r.antes);
}
/** Limpa a marcação do item (volta a "a conferir"). Se o app criou o lançamento, ele sai também. Devolve o que tirou. */
export function limpar(state, ano, id) {
  const regs = state.esquecido.anos[ano] || {}, r = regs[id]; if (!r) return null;
  const t = r.st === 'recebido' && r.novo && r.txId ? (state.tx || []).find(x => x.id === r.txId) : null;
  if (t) state.tx = state.tx.filter(x => x !== t);
  delete regs[id];
  return { reg: r, tx: t };
}

/* ---------- Vencimentos próprios (pontos, créditos, prêmios, cartões-presente) ---------- */
export function proximosVencimentos(E, hoje = hojeLocal(), ate = 60) {
  return E.vencimentos.map(v => ({ ...v, dias: dias(hoje, v.data) })).filter(v => v.dias >= 0 && v.dias <= ate);
}

/* ---------- Avisos (tipo 'esquecido' do aparelho) ---------- */
/**
 * Lembretes entre `de` e `ate` (inclusive), no máximo um por dia. Cada um: { data, titulo, texto, tela: 'esquecido', tag }.
 * Nenhum aviso com data "a confirmar": só calendário oficial ou data que a pessoa informou. Com `discreto`, sem valores.
 * Para notificacoes-calc.planejar: add('esquecido', l.data, l.titulo, l.texto, l.tela, l.tag).
 */
export function lembretes(state, de, ate, { discreto = false } = {}) {
  const E = O(O(state).esquecido); if (!E.perfil) return [];
  const brl = c => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' ');
  const out = [], add = (data, prio, titulo, texto, tag) => { if (data >= de && data <= ate) out.push({ data, prio, titulo, texto, tela: 'esquecido', tag: 'esquecido-' + tag }); };
  const feito = (ano, id) => { const r = O(E.anos?.[ano])[id]; return !!r && r.st !== 'achei'; };
  for (let ano = +de.slice(0, 4); ano <= +ate.slice(0, 4); ano++) {
    add(segundaSemanaJaneiro(ano), 5, 'Dinheiro esquecido', `Comece ${ano} conferindo se tem dinheiro parado em seu nome: Valores a Receber, abono, FGTS e restituição.`, `jan-${ano}`);
    const A = abono(ano);
    if (A && !feito(ano, 'abono')) {
      add(A.consulta, 2, 'Abono salarial', `A consulta do abono salarial ${ano} abriu. Veja na Carteira de Trabalho Digital se você tem direito.`, `abono-consulta-${ano}`);
      const pg = E.perfil.mesNasc ? A.pag[E.perfil.mesNasc - 1] : '';
      if (pg) add(pg, 1, 'Abono salarial', `Hoje é o dia do pagamento do abono para quem nasceu no seu mês. Confira se caiu.`, `abono-pag-${ano}`);
      add(`${ano}-12-01`, 1, 'Abono salarial', `Dezembro é o último mês para sacar o abono salarial ${ano}: o prazo acaba em ${br(A.fim)}.`, `abono-fim-${ano}`);
    }
    const l = lotesIR(ano, E.datas || {});
    if (l.confirmado && !feito(ano, 'ir')) {
      l.datas.forEach((d, i) => add(d, 3, 'Restituição do IR', `Saiu um lote da restituição do IR ${ano}. Veja no site da Receita se a sua está nele.`, `ir-lote-${d}`));
      add(`${ano}-11-10`, 4, 'Restituição do IR', 'A sua restituição não caiu? Veja no site da Receita se a declaração ficou presa na malha.', `ir-malha-${ano}`);
    }
    if (E.perfil.antigo) {
      if (ano === 2027 && !feito(2027, 'pis-antigo')) add('2027-09-01', 3, 'PIS/Pasep antigo', 'Falta um ano para o fim do prazo das cotas do PIS/Pasep de 1971 a 1988 (setembro de 2028).', 'pis-2027');
      if (ano === 2028 && !feito(2028, 'pis-antigo') && !feito(2027, 'pis-antigo')) add('2028-03-01', 2, 'PIS/Pasep antigo', 'O prazo das cotas do PIS/Pasep de 1971 a 1988 acaba em setembro de 2028.', 'pis-2028');
    }
  }
  const lib = fgtsLiberaEm(E.perfil.semCarteira);
  if (lib) add(lib, 2, 'FGTS antigo', 'Você completou 3 anos sem carteira assinada: já pode pedir o saque das contas antigas do FGTS no app FGTS.', `fgts-${lib}`);
  for (const v of E.vencimentos || []) for (const d of [30, 7])
    add(somaDias(v.data, -d), d === 7 ? 1 : 2, 'Vence em breve', `${discreto || !v.valor ? v.nome : `${v.nome} (${brl(v.valor)})`} vence em ${d} dias (${br(v.data).slice(0, 5)}).`, `venc-${v.id}-d${d}`);
  // No máximo um por dia: fica o mais importante; os outros viram "e mais N".
  const porDia = new Map(); for (const x of out) (porDia.get(x.data) || porDia.set(x.data, []).get(x.data)).push(x);
  return [...porDia.values()].map(xs => { xs.sort((a, b) => a.prio - b.prio || a.tag.localeCompare(b.tag)); const [p, ...r] = xs; const { prio, ...x } = p;
    return r.length ? { ...x, texto: `${x.texto} E mais ${r.length} ${r.length === 1 ? 'lembrete' : 'lembretes'} de dinheiro esquecido.` } : x; }).sort((a, b) => a.data.localeCompare(b.data));
}

/* ---------- Golpe ---------- */
const ISCA = /valores? a receber|dinheiro esquecido|pis(\/pasep)? liberado|pasep liberado|abono liberado|restitui[cç][aã]o|fgts liberado|saque (do )?fgts|cotas? do pis/i;
const LINK = /https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|info|xyz|top|site|online|br|ly|me|io)(\/|\b)|bit\.ly|wa\.me/i;
/** Texto colado que fala de dinheiro esquecido e traz um link: tratar como golpe (para o Colar do banco). */
export const pareceGolpe = texto => { const t = String(texto || ''); return ISCA.test(t) && LINK.test(t); };
