// Cálculos e dados de: notificacoes. Puro (sem DOM), testável no Node.
// Monta os avisos dos próximos dias a partir do estado e cifra o texto de cada um com a chave de notificação do aparelho.
// O servidor recebe só a hora de envio, o tipo e o texto já cifrado: nunca vê nomes nem valores.
import { ocorrencias, dataVenc } from './anuais-calc.js';
import { apura } from './ir-calc.js';
import { statusMeta } from './metas-calc.js';

// TIPOS: os únicos que o servidor aceita (check de push_queue.tipo em supabase/notificacoes.sql e configurar-avisos.sql).
export const TIPOS = ['conta', 'fatura', 'anual', 'darf', 'meta', 'resumo', 'renovar', 'teste'];
/**
 * Tipo do aparelho (o que fica nas preferências cifradas) → tipo genérico do servidor.
 * Assim os avisos novos não pedem SQL novo e o servidor nunca vê palavras como golpe, saúde, INSS, gravidez ou dívida.
 * Regra: data marcada de uma conta ou cobrança → conta; prazo ou reajuste que volta todo ano → anual; imposto → darf;
 * guardar, desejo, desafio ou combinado → meta; dica, resumo, conferência ou alerta geral → resumo.
 */
export const TIPO_SERVIDOR = Object.freeze({
  ...Object.fromEntries(TIPOS.map(t => [t, t])),
  saldo: 'conta', divida: 'conta', cobranca: 'conta', assinatura: 'conta', parcela: 'conta',
  garantia: 'anual', aluguel: 'anual', saude: 'anual', reajuste: 'anual', contrato: 'anual', inss: 'anual', abono: 'anual',
  imposto: 'darf', irpf: 'darf', carneleao: 'darf', mei: 'darf', das: 'darf',
  desejo: 'meta', desafio: 'meta', casal: 'meta', mesada: 'meta', projeto: 'meta', reserva: 'meta',
  esquecido: 'resumo', golpe: 'resumo', fechamento: 'resumo', ano: 'resumo', holerite: 'resumo', fgts: 'resumo', pouso: 'resumo', salario: 'meta', alerta: 'resumo', dica: 'resumo',
});
/** Tipo que vai para a fila do servidor. Tipo desconhecido vira 'resumo' (genérico), nunca o nome do aparelho. */
export const tipoServidor = tipo => Object.hasOwn(TIPO_SERVIDOR, tipo) ? TIPO_SERVIDOR[tipo] : 'resumo';
export const MAX_AVISOS = 150, JANELA_DIAS = 30, DIAS_RENOVAR = 27;
export const prefsVazias = () => ({ conta: { d3: false, d1: true, d0: true }, fatura: true, anual: true, darf: true, meta: false, resumo: true, hora: 9, diaMeta: 1, discreto: false, aoAbrir: true });

const O = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const B = (v, pad) => typeof v === 'boolean' ? v : pad;
const INT = (v, a, b, pad) => Number.isInteger(v) && v >= a && v <= b ? v : pad;

/** Valida as chaves deste módulo no estado: notificacoes = preferências (valem para a conta, em todos os aparelhos). */
export function normaliza(o) {
  const n = O(O(o).notificacoes), p = prefsVazias(), c = O(n.conta);
  return { notificacoes: {
    conta: { d3: B(c.d3, p.conta.d3), d1: B(c.d1, p.conta.d1), d0: B(c.d0, p.conta.d0) },
    fatura: B(n.fatura, p.fatura), anual: B(n.anual, p.anual), darf: B(n.darf, p.darf), meta: B(n.meta, p.meta), resumo: B(n.resumo, p.resumo),
    hora: INT(n.hora, 6, 22, p.hora), diaMeta: INT(n.diaMeta, 0, 6, p.diaMeta), discreto: B(n.discreto, p.discreto), aoAbrir: B(n.aoAbrir, p.aoAbrir) } };
}

/* ---------- Datas (no fuso do aparelho) ---------- */
export const isoLocal = d => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
/** Instante local de um dia às `hora` horas. */
export const instante = (iso, hora) => new Date(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10), hora, 0, 0, 0);
const dn = iso => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 864e5;
export const somaDias = (iso, n) => new Date((dn(iso) + n) * 864e5).toISOString().slice(0, 10);
const somaMes = (ym, k) => { const [y, m] = ym.split('-').map(Number), t = y * 12 + m - 1 + k; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`; };
const ultimoDia = ym => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate();
const noMes = (ym, d) => `${ym}-${String(Math.min(d, ultimoDia(ym))).padStart(2, '0')}`;
const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const diaSemana = iso => SEMANA[new Date(dn(iso) * 864e5).getUTCDay()];
const ddmm = iso => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const nomeMes = ym => MESES[+ym.slice(5, 7) - 1];
const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const reais = c => BRL.format((c || 0) / 100).replace(/\u00a0/g, ' ');
const quandoTxt = (d, due) => d === 0 ? 'hoje' : d === 1 ? 'amanhã' : `em ${d} dias (${diaSemana(due)}, ${ddmm(due)})`;
const juntar = a => a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a.at(-1);

/* ---------- Avisos ---------- */
/** Datas de vencimento de uma conta (state.bills) entre dois dias, sem os meses já pagos. */
export function vencimentosConta(b, de, ate) {
  if (b.kind === 'unica') return b.date >= de && b.date <= ate && !b.paid.includes(b.date.slice(0, 7)) ? [b.date] : [];
  const out = [];
  for (let ym = de.slice(0, 7); ym <= ate.slice(0, 7); ym = somaMes(ym, 1)) { const d = noMes(ym, b.day); if (d >= de && d <= ate && !b.paid.includes(ym)) out.push(d); }
  return out;
}
/** Datas de fechamento de um cartão ({close}) entre dois dias. */
export function fechamentos(cfg, de, ate) {
  const out = [];
  for (let ym = de.slice(0, 7); ym <= ate.slice(0, 7); ym = somaMes(ym, 1)) { const d = noMes(ym, cfg.close); if (d >= de && d <= ate) out.push(d); }
  return out;
}
const vencFatura = (fecha, cfg) => cfg.due ? noMes(cfg.due > cfg.close ? fecha.slice(0, 7) : somaMes(fecha.slice(0, 7), 1), cfg.due) : '';

/**
 * Avisos dos próximos `dias` dias, em ordem de envio: [{ id, tipo, quando (Date), titulo, texto, tela, tag }].
 * Só entram os que ainda não passaram. Cada tipo é calculado à parte: um erro num tipo não derruba os outros.
 */
/** Outras fontes de avisos (cada módulo registra a sua em js/avisos-extras.js): fn(state, hoje, fim, prefs) -> [{ tipo, data, titulo, texto, tela, tag }]. */
const FONTES = [];
export const registraFonte = fn => { if (typeof fn === 'function' && !FONTES.includes(fn)) FONTES.push(fn); };
export function planejar(state, prefs = state?.notificacoes, agora = new Date(), { dias = JANELA_DIAS, renovar = true } = {}) {
  const p = normaliza({ notificacoes: prefs }).notificacoes, s = O(state), hoje = isoLocal(agora), fim = somaDias(hoje, dias), limite = agora.getTime() + dias * 864e5;
  const out = [], v = (txt, valor) => p.discreto || !valor ? txt : `${txt} ${reais(valor)}`;
  const add = (tipo, dia, titulo, texto, tela, tag) => { const q = instante(dia, p.hora); if (q.getTime() > agora.getTime() && q.getTime() <= limite) out.push({ id: `${tipo}:${tag}`, tipo, quando: q, titulo, texto, tela, tag: `${tipo}-${tag}` }); };
  const tenta = fn => { try { fn(); } catch { /* um tipo com dado estranho não impede os outros */ } };

  // Contas a vencer: as do mesmo dia e antecedência viram um aviso só.
  tenta(() => {
    const offs = [[3, p.conta.d3], [1, p.conta.d1], [0, p.conta.d0]].filter(x => x[1]).map(x => x[0]); if (!offs.length) return;
    const porDia = new Map();
    for (const b of Array.isArray(s.bills) ? s.bills : []) for (const due of vencimentosConta(b, hoje, somaDias(fim, 3))) for (const d of offs) {
      const envio = somaDias(due, -d), k = envio + '|' + d; (porDia.get(k) || porDia.set(k, { envio, d, due, itens: [] }).get(k)).itens.push(b);
    }
    for (const { envio, d, due, itens } of porDia.values()) {
      const nomes = itens.map(b => v(b.name, b.amount));
      const texto = itens.length === 1 ? `${nomes[0]} vence ${quandoTxt(d, due)}.` : `${itens.length} contas vencem ${quandoTxt(d, due)}: ${juntar(nomes)}.`;
      add('conta', envio, d === 0 ? 'Conta vence hoje' : 'Conta a vencer', texto, 'contas', `${due}-d${d}`);
    }
  });
  // Fatura do cartão: um dia antes de fechar.
  tenta(() => { if (!p.fatura) return;
    for (const [nome, cfg] of Object.entries(O(s.cards))) if (cfg?.close) for (const f of fechamentos(cfg, somaDias(hoje, 1), somaDias(fim, 1))) {
      const vence = vencFatura(f, cfg);
      add('fatura', somaDias(f, -1), 'Fatura fechando', `A fatura do ${/^cart/i.test(nome) ? '' : 'cartão '}${nome} fecha amanhã (${ddmm(f)}). O que você comprar a partir daí entra na fatura seguinte${vence ? `; a que fecha agora vence em ${ddmm(vence)}` : ''}.`, 'cartoes', `${nome}-${f}`);
    }
  });
  // Despesas do ano (IPVA, IPTU, seguro...): 7 dias e 1 dia antes.
  tenta(() => { if (!p.anual) return;
    for (const x of O(s.anuais).list || []) for (const o of ocorrencias(x, hoje.slice(0, 7), fim.slice(0, 7))) {
      if (x.pagos?.includes(o.ym)) continue;
      const due = dataVenc(x, o.ym); if (due < hoje) continue;
      const nome = o.de > 1 ? `${x.name} (parcela ${o.parcela} de ${o.de})` : x.name;
      for (const d of [7, 1]) add('anual', somaDias(due, -d), 'Despesa do ano chegando', `${v(nome, o.value)} vence ${quandoTxt(d, due)}.`, 'anuais', `${x.id}-${o.ym}-d${d}`);
    }
  });
  // DARF das ações: 5 dias e 1 dia antes do vencimento (último dia útil do mês seguinte).
  tenta(() => { if (!p.darf || !s.trades?.length) return;
    for (const m of apura({ trades: s.trades, events: s.events, ir: s.ir }).meses) if (m.darf && !m.pago && m.venc >= hoje && m.venc <= somaDias(fim, 5))
      for (const d of [5, 1]) add('darf', somaDias(m.venc, -d), 'DARF do mês', `${v(`O DARF das ações de ${nomeMes(m.ym)}`, m.darf)} vence ${quandoTxt(d, m.venc)}. Código 6015.`, 'impostos', `${m.ym}-d${d}`);
  });
  // Meta da semana: no dia escolhido, a meta com prazo mais perto (ou a primeira sem prazo).
  tenta(() => { if (!p.meta) return;
    const metas = (O(s.goals).list || []).map(m => ({ m, st: statusMeta(m, hoje) })).filter(x => !x.st.concluida).sort((a, b) => (a.m.due || '9999').localeCompare(b.m.due || '9999'));
    for (let d = hoje; d <= fim; d = somaDias(d, 1)) {
      if (new Date(dn(d) * 864e5).getUTCDay() !== p.diaMeta) continue;
      if (!metas.length) return;
      const { m, st } = metas[0], semanas = m.due ? Math.max(1, Math.ceil((dn(m.due) - dn(d)) / 7)) : 0;
      const texto = p.discreto ? `Que tal guardar um pouco para ${m.modelo ? 'um projeto de vida' : m.name} esta semana?` : `Faltam ${reais(st.falta)} para ${m.name}.${semanas ? ` Guardando ${reais(Math.ceil(st.falta / semanas))} por semana, você chega até ${ddmm(m.due)}.` : ' Um depósito por semana mantém o ritmo.'}`;
      add('meta', d, 'Meta da semana', texto, 'metas', d);
    }
  });
  // Resumo do mês: no dia 1, convite para ver o mês que acabou (o texto é sempre genérico: o mês ainda não acabou quando o aviso é gravado).
  tenta(() => { if (!p.resumo) return;
    for (let ym = somaMes(hoje.slice(0, 7), 1); ym <= fim.slice(0, 7); ym = somaMes(ym, 1)) { const ant = somaMes(ym, -1);
      add('resumo', ym + '-01', 'Resumo do mês', `${nomeMes(ant)[0].toUpperCase() + nomeMes(ant).slice(1)} acabou. Veja quanto entrou, quanto saiu e quanto sobrou.`, 'fechamento', ant); }
  });
  for (const f of FONTES) tenta(() => { for (const l of f(s, hoje, fim, p) || []) if (l?.tipo && l.data) add(l.tipo, l.data, l.titulo, l.texto, l.tela, l.tag); });
  out.sort((a, b) => a.quando - b.quando || a.id.localeCompare(b.id));
  const lista = out.slice(0, MAX_AVISOS - (renovar ? 1 : 0));
  // Se a pessoa não abrir o app por quase um mês, a fila acaba: um último aviso pede para abrir e renovar.
  if (renovar) { const d = somaDias(hoje, DIAS_RENOVAR), q = instante(d, p.hora); if (q > agora) lista.push({ id: 'renovar:' + d, tipo: 'renovar', quando: q, titulo: 'Gaveta', texto: 'Faz tempo que você não abre a Gaveta. Abra para manter os avisos em dia.', tela: 'visao', tag: 'renovar' }); }
  return lista;
}
/** Avisos de hoje (para mostrar ao abrir o app, sem a nuvem). */
export function deHoje(state, prefs, agora = new Date()) {
  const ini = instante(isoLocal(agora), 0), hoje = isoLocal(agora);
  return planejar(state, prefs, new Date(ini.getTime() - 1), { dias: 1, renovar: false }).filter(a => isoLocal(a.quando) === hoje);
}
/** Exemplo para mostrar antes de pedir a permissão: o próximo aviso de conta de verdade ou um fictício. */
export function exemplo(state, prefs, agora = new Date()) {
  const a = planejar(state, { ...prefsVazias(), ...prefs, conta: { d3: true, d1: true, d0: true } }, agora, { renovar: false }).find(x => x.tipo === 'conta');
  return a ? { titulo: a.titulo, texto: a.texto, ficticio: false } : { titulo: 'Conta a vencer', texto: `Conta de luz${prefs?.discreto ? '' : ' ' + reais(23000)} vence amanhã.`, ficticio: true };
}

/* ---------- Cifra do texto (AES-GCM, chave só do aparelho) ---------- */
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = buf => { const a = new Uint8Array(buf); let s = ''; for (const x of a) s += String.fromCharCode(x); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const aad = aparelho => enc.encode('gaveta-aviso|1|' + aparelho);
/** Chave nova de notificação: não exportável (nem o próprio app consegue ler os bytes depois de criada). */
export const novaChave = () => crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
/** Texto cifrado que vai para o servidor: JSON { v, a (aparelho), iv, ct }. */
export async function cifrarAviso(chave, aparelho, a) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), corpo = enc.encode(JSON.stringify({ t: a.titulo, b: a.texto, tela: a.tela, tag: a.tag }));
  return JSON.stringify({ v: 1, a: aparelho, iv: b64(iv), ct: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad(aparelho) }, chave, corpo)) });
}
/** Abre o texto cifrado. Devolve null se não for deste aparelho ou estiver corrompido. (O sw.js faz o mesmo, sem importar este arquivo.) */
export async function decifrarAviso(chave, carga) {
  try {
    const c = typeof carga === 'string' ? JSON.parse(carga) : carga;
    if (c?.v !== 1 || typeof c.a !== 'string') return null;
    const o = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(c.iv), additionalData: aad(c.a) }, chave, unb64(c.ct))));
    return { titulo: String(o.t || 'Gaveta').slice(0, 80), texto: String(o.b || '').slice(0, 300), tela: /^[a-z0-9-]{1,30}$/.test(o.tela) ? o.tela : 'visao', tag: String(o.tag || '').slice(0, 120) };
  } catch { return null; }
}
/** Linhas para a fila do servidor: { send_at, tipo, payload_cifrado }. */
export async function linhasDaFila(chave, aparelho, avisos) {
  return Promise.all(avisos.map(async a => ({ send_at: a.quando.toISOString(), tipo: tipoServidor(a.tipo), payload_cifrado: await cifrarAviso(chave, aparelho, a) })));
}
/** Resumo (SHA-256) da lista, para só regravar a fila quando algo mudou. Fica só na memória do aparelho. */
export async function resumo(avisos, extra = '') {
  const t = JSON.stringify(avisos.map(a => [a.id, +a.quando, a.texto])) + '|' + extra;
  return b64(await crypto.subtle.digest('SHA-256', enc.encode(t)));
}
/** Chave pública VAPID (base64url) em bytes, para o PushManager. Devolve null se estiver malformada. */
export function chaveVapid(txt) {
  if (typeof txt !== 'string' || !/^[A-Za-z0-9_-]{80,100}$/.test(txt.trim())) return null;
  const s = txt.trim().replace(/-/g, '+').replace(/_/g, '/'), b = unb64(s + '='.repeat((4 - s.length % 4) % 4));
  return b.length === 65 && b[0] === 4 ? b : null;
}
