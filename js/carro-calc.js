// Diário do carro: veículos, abastecimentos, manutenções e documentos. Puro (sem DOM), testável no Node.
// Não importa state.js nem ui.js. Valores em CENTAVOS inteiros; datas 'AAAA-MM-DD'; litros (ou kWh, m³) com até 3 casas.

export const MAX_VEIC = 10, MAX_ABAST = 3000, MAX_MANUT = 1000;
export const COMBUSTIVEIS = { gasolina: 'Gasolina', etanol: 'Etanol', flex: 'Flex (gasolina ou etanol)', diesel: 'Diesel', gnv: 'GNV', eletrico: 'Elétrico' };
export const TIPOS_VEIC = { carro: 'Carro', moto: 'Moto' };
/** Tipos de manutenção e documento: [nome, centro de custo sugerido, a cada km, a cada meses]. Os intervalos são só sugestão: confira o manual. */
export const TIPOS = {
  oleo: ['Troca de óleo', 'transporte', 10000, 12], pneus: ['Pneus', 'transporte', 40000, 0], revisao: ['Revisão', 'transporte', 10000, 12],
  seguro: ['Seguro', 'transporte', 0, 12], ipva: ['IPVA', 'impostos', 0, 12], licenciamento: ['Licenciamento', 'impostos', 0, 12],
  multa: ['Multa', 'impostos', 0, 0], outro: ['Outra manutenção', 'transporte', 0, 0],
};
export const DOCUMENTOS = new Set(['seguro', 'ipva', 'licenciamento']);
export const PADRAO_CONF = { avisoKm: 1000, avisoDias: 30, lancar: true, conta: 'Manual' };

/* ---------- Validação ---------- */
const O = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const L = v => Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : [];
const S = (v, n = 120) => typeof v === 'string' ? v.trim().slice(0, n) : '';
/** Data real (31/02 não passa). */
export const dataOk = v => { if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false; const d = new Date(v + 'T12:00:00Z'); return !isNaN(d) && d.toISOString().slice(0, 10) === v; };
const D = v => dataOk(v) ? v : '';
const INT = (v, a, b, pad = 0) => Number.isSafeInteger(v) && v >= a && v <= b ? v : pad;
const NUM = (v, a, b, pad = 0) => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b ? Math.round(v * 1000) / 1000 : pad;
const id = v => S(v, 60) || crypto.randomUUID();
const placaOk = v => { const p = S(v, 10).toUpperCase().replace(/[^A-Z0-9]/g, ''); return /^[A-Z0-9]{5,8}$/.test(p) ? p : ''; };
export const carroVazio = () => ({ veiculos: [], abast: [], manut: [], conf: { ...PADRAO_CONF } });

/** Valida as chaves deste módulo. Recebe o estado bruto (pode faltar tudo) e devolve só { carro }. */
export function normaliza(o) {
  const c = O(O(o).carro), out = carroVazio();
  out.veiculos = L(c.veiculos).map(v => ({ id: id(v.id), nome: S(v.nome, 40), tipo: TIPOS_VEIC[v.tipo] ? v.tipo : 'carro', placa: placaOk(v.placa), comb: COMBUSTIVEIS[v.comb] ? v.comb : 'flex',
    km: INT(v.km, 0, 2e6), valor: INT(v.valor, 0, 1e11), deprec: NUM(v.deprec, 0, 100, 10) }))
    .filter((v, i, a) => v.nome && a.findIndex(x => x.id === v.id) === i).slice(0, MAX_VEIC);
  const ids = new Set(out.veiculos.map(v => v.id)), comb = (v, c) => { const veic = out.veiculos.find(x => x.id === v); return combsDe(veic?.comb).includes(c) ? c : combsDe(veic?.comb)[0]; };
  out.abast = L(c.abast).map(a => ({ id: id(a.id), veic: S(a.veic, 60), date: D(a.date), km: INT(a.km, 0, 2e6), litros: NUM(a.litros, 0, 2000), total: INT(a.total, 0, 1e9), cheio: a.cheio !== false,
    comb: '', _c: a.comb, posto: S(a.posto, 60), tx: S(a.tx, 60), criouTx: a.criouTx === true }))
    .filter(a => ids.has(a.veic) && a.date && a.litros > 0 && a.total > 0)
    .map(({ _c, ...a }) => ({ ...a, comb: comb(a.veic, _c) })).sort((a, b) => a.date.localeCompare(b.date) || a.km - b.km).slice(-MAX_ABAST);
  out.manut = L(c.manut).map(m => ({ id: id(m.id), veic: S(m.veic, 60), tipo: TIPOS[m.tipo] ? m.tipo : 'outro', nome: S(m.nome, 60), date: D(m.date), km: INT(m.km, 0, 2e6), valor: INT(m.valor, 0, 1e9),
    cadaKm: INT(m.cadaKm, 0, 200000), cadaMeses: INT(m.cadaMeses, 0, 120), proxKm: INT(m.proxKm, 0, 2e6), proxData: D(m.proxData), semLembrete: m.semLembrete === true,
    nota: S(m.nota, 200), tx: S(m.tx, 60), criouTx: m.criouTx === true }))
    .filter(m => ids.has(m.veic) && m.date).sort((a, b) => a.date.localeCompare(b.date)).slice(-MAX_MANUT);
  const cf = O(c.conf);
  out.conf = { avisoKm: INT(cf.avisoKm, 0, 50000, PADRAO_CONF.avisoKm), avisoDias: INT(cf.avisoDias, 0, 365, PADRAO_CONF.avisoDias), lancar: cf.lancar !== false, conta: S(cf.conta, 80) || 'Manual' };
  return { carro: out };
}

/* ---------- Unidades e números digitados ---------- */
/** Combustíveis que o veículo aceita num abastecimento. */
export const combsDe = c => c === 'flex' ? ['gasolina', 'etanol'] : COMBUSTIVEIS[c] ? [c] : ['gasolina', 'etanol'];
export const unidade = c => c === 'eletrico' ? 'kWh' : c === 'gnv' ? 'm³' : 'l';
export const unidadeNome = (c, n = 2) => c === 'eletrico' ? 'kWh' : c === 'gnv' ? 'm³' : n === 1 ? 'litro' : 'litros';
export const consumoUn = c => 'km/' + unidade(c);
/** Lê "40,5", "40.5", "1.234,567" ou "45.300" (km). `inteiro`: pontos são separador de milhar. Devolve número ou null. */
export function numero(v, inteiro = false) {
  let s = String(v ?? '').replace(/R\$|\s/g, ''); if (!s) return null;
  if (inteiro) s = s.replace(/[.,](?=\d{3}(\D|$))/g, '');
  else if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s) && !/^\d\.\d{3}$/.test(s)) s = s.replace(/\./g, ''); // 1.234.567 é milhar; 5.899 (preço) fica decimal
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = +s; return Number.isFinite(n) ? n : null;
}
/** Completa o abastecimento com dois dos três: litros, preço por litro (reais) e total (centavos). */
export function completaAbast({ litros, preco, total }) {
  litros = litros > 0 ? litros : 0; preco = preco > 0 ? preco : 0; total = total > 0 ? Math.round(total) : 0;
  if (litros && preco && !total) total = Math.round(litros * preco * 100);
  else if (!litros && preco && total) litros = Math.round(total / 100 / preco * 1000) / 1000;
  if (!litros || !total) return null;
  return { litros: Math.round(litros * 1000) / 1000, total, preco: total / 100 / litros };
}
export const precoLitro = a => a.litros > 0 ? a.total / 100 / a.litros : 0;

/* ---------- Datas ---------- */
export const hojeLocal = (d = new Date()) => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const dn = iso => Date.parse(iso + 'T12:00:00Z') / 864e5;
export const diasEntre = (de, ate) => Math.round(dn(ate) - dn(de));
const idx = ym => +ym.slice(0, 4) * 12 + +ym.slice(5, 7) - 1, deIdx = i => `${Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, '0')}`;
export const somaMes = (ym, n) => deIdx(idx(ym) + n);
export const mesesEntre = (de, ate) => idx(ate) - idx(de);
/** Soma meses a uma data; 31/01 + 1 mês = 28 ou 29/02. */
export function somaMeses(iso, n) {
  const ym = somaMes(iso.slice(0, 7), n), ult = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate();
  return `${ym}-${String(Math.min(+iso.slice(8, 10), ult)).padStart(2, '0')}`;
}

/* ---------- Consumo: tanque cheio a tanque cheio ---------- */
const doVeic = (lista, v) => v ? lista.filter(x => x.veic === v) : lista;
const porKm = l => [...l].sort((a, b) => a.km - b.km || a.date.localeCompare(b.date));
/**
 * Trechos entre dois tanques cheios. O consumo de um trecho é a distância entre os dois cheios dividida por tudo o que
 * entrou depois do primeiro cheio até o segundo (os parciais do meio entram na conta). Antes do primeiro cheio não há referência.
 * Devolve [{ de, ate, km, litros, custo, kml, comb ('gasolina' | 'etanol' | ... | 'misto'), date }].
 */
export function trechos(abast, veic) {
  const l = porKm(doVeic(abast, veic).filter(a => a.km > 0)), out = []; let ini = -1;
  for (let i = 0; i < l.length; i++) {
    if (!l[i].cheio) continue;
    if (ini >= 0) {
      const parte = l.slice(ini + 1, i + 1), km = l[i].km - l[ini].km, litros = parte.reduce((s, a) => s + a.litros, 0), custo = parte.reduce((s, a) => s + a.total, 0);
      const cs = [...new Set(parte.map(a => a.comb))];
      if (km > 0 && litros > 0) out.push({ de: l[ini], ate: l[i], km, litros: Math.round(litros * 1000) / 1000, custo, kml: km / litros, comb: cs.length === 1 ? cs[0] : 'misto', date: l[i].date });
    }
    ini = i;
  }
  return out;
}
/** Resumo do consumo medido: média geral, por combustível e custo de combustível por km (centavos por km, com fração). */
export function consumo(abast, veic) {
  const t = trechos(abast, veic), soma = l => l.reduce((s, x) => ({ km: s.km + x.km, litros: s.litros + x.litros, custo: s.custo + x.custo }), { km: 0, litros: 0, custo: 0 });
  const g = soma(t), por = {};
  for (const c of new Set(t.map(x => x.comb))) if (c !== 'misto') { const s = soma(t.filter(x => x.comb === c)); por[c] = { kml: s.km / s.litros, km: s.km, n: t.filter(x => x.comb === c).length, custoKm: s.custo / s.km }; }
  return { trechos: t, km: g.km, litros: g.litros, kml: g.litros ? g.km / g.litros : 0, custoKm: g.km ? g.custo / g.km : 0, por, ultimo: t.at(-1) || null };
}

/* ---------- Etanol ou gasolina ---------- */
/**
 * pe e pg: preço do litro (reais). kmlE e kmlG: consumo medido (opcional).
 * Regra dos 70%: etanol compensa quando custa até 70% da gasolina. Pelo consumo real, o limite é kmlE ÷ kmlG.
 */
export function etanolOuGasolina({ pe, pg, kmlE = 0, kmlG = 0 }) {
  if (!(pe > 0 && pg > 0)) return null;
  const razao = pe / pg, decide = (r, lim) => Math.abs(r - lim) < 0.005 ? 'empate' : r < lim ? 'etanol' : 'gasolina';
  const out = { razao, regra70: decide(razao, 0.7), real: null };
  if (kmlE > 0 && kmlG > 0) {
    const limite = kmlE / kmlG, custoKmE = pe / kmlE, custoKmG = pg / kmlG;
    out.real = { limite, custoKmE, custoKmG, melhor: decide(razao, limite), economia100: Math.abs(custoKmG - custoKmE) * 100 };
  }
  return out;
}

/* ---------- Km atual e ritmo ---------- */
export function kmAtual(carro, veic) {
  const v = carro.veiculos.find(x => x.id === veic);
  return Math.max(v?.km || 0, ...doVeic(carro.abast, veic).map(a => a.km), ...doVeic(carro.manut, veic).map(m => m.km), 0);
}
/** Km rodados por dia, pelos registros dos últimos `dias` (com pelo menos 7 dias e 2 registros). */
export function kmPorDia(carro, veic, hoje = hojeLocal(), dias = 120) {
  const r = [...doVeic(carro.abast, veic), ...doVeic(carro.manut, veic)].filter(x => x.km > 0 && diasEntre(x.date, hoje) <= dias && x.date <= hoje).sort((a, b) => a.date.localeCompare(b.date) || a.km - b.km);
  if (r.length < 2) return 0;
  const d = diasEntre(r[0].date, r.at(-1).date), km = Math.max(...r.map(x => x.km)) - Math.min(...r.map(x => x.km));
  return d >= 7 && km > 0 ? km / d : 0;
}

/* ---------- Lembretes ---------- */
const plain = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const chaveTipo = m => m.tipo === 'outro' || m.tipo === 'multa' ? `${m.tipo}:${plain(m.nome)}` : m.tipo;
export const nomeManut = m => m.tipo === 'outro' ? m.nome || TIPOS.outro[0] : m.nome ? `${TIPOS[m.tipo][0]}: ${m.nome}` : TIPOS[m.tipo][0];
/** Próximo km e próxima data de um registro (0 e '' quando não há lembrete). */
export function proximo(m) {
  if (m.semLembrete) return { km: 0, data: '' };
  return { km: m.proxKm || (m.cadaKm && m.km ? m.km + m.cadaKm : 0), data: m.proxData || (m.cadaMeses ? somaMeses(m.date, m.cadaMeses) : '') };
}
/**
 * Lembretes do veículo: vale o registro mais recente de cada tipo. Estado 'vencido', 'perto' ou 'ok'.
 * Devolve [{ m, nome, proxKm, proxData, faltaKm, faltaDias, estado, porKm, porData, diasEstimados }], do mais urgente ao menos.
 */
export function lembretes(carro, veic, hoje = hojeLocal()) {
  const conf = { ...PADRAO_CONF, ...carro.conf }, km = kmAtual(carro, veic), ritmo = kmPorDia(carro, veic, hoje), ult = new Map();
  for (const m of doVeic(carro.manut, veic)) { const k = chaveTipo(m), a = ult.get(k); if (!a || m.date > a.date || (m.date === a.date && m.km >= a.km)) ult.set(k, m); }
  const out = [];
  for (const m of ult.values()) {
    const p = proximo(m); if (!p.km && !p.data) continue;
    const faltaKm = p.km ? p.km - km : null, faltaDias = p.data ? diasEntre(hoje, p.data) : null;
    const porKm = faltaKm === null ? '' : faltaKm <= 0 ? 'vencido' : faltaKm <= conf.avisoKm ? 'perto' : 'ok';
    const porData = faltaDias === null ? '' : faltaDias < 0 ? 'vencido' : faltaDias <= conf.avisoDias ? 'perto' : 'ok';
    const estado = [porKm, porData].includes('vencido') ? 'vencido' : [porKm, porData].includes('perto') ? 'perto' : 'ok';
    out.push({ m, nome: nomeManut(m), proxKm: p.km, proxData: p.data, faltaKm, faltaDias, estado, porKm, porData, diasEstimados: faltaKm > 0 && ritmo > 0 ? Math.round(faltaKm / ritmo) : null });
  }
  const peso = { vencido: 0, perto: 1, ok: 2 }, urg = x => Math.min(x.faltaDias ?? 1e9, x.diasEstimados ?? (x.faltaKm != null ? x.faltaKm / 30 : 1e9));
  return out.sort((a, b) => peso[a.estado] - peso[b.estado] || urg(a) - urg(b));
}

/* ---------- Gastos ---------- */
const noMes = (l, ym) => l.filter(x => x.date.startsWith(ym));
/** Gasto do mês com o veículo (ou com todos, sem `veic`): combustível + manutenção e documentos. */
export function gastoMes(carro, veic, ym) {
  const comb = noMes(doVeic(carro.abast, veic), ym).reduce((s, a) => s + a.total, 0), manut = noMes(doVeic(carro.manut, veic), ym).reduce((s, m) => s + m.valor, 0);
  return { comb, manut, total: comb + manut };
}
/** Média dos 3 meses antes de `ym`. Conta só os meses desde o primeiro registro (um carro novo no app não puxa a média para baixo). */
export function media3(carro, veic, ym) {
  const datas = [...doVeic(carro.abast, veic), ...doVeic(carro.manut, veic)].map(x => x.date).filter(Boolean).sort();
  if (!datas.length) return null;
  const n = Math.min(3, mesesEntre(datas[0].slice(0, 7), ym)); if (n <= 0) return null;
  let tot = 0; for (let i = 1; i <= n; i++) tot += gastoMes(carro, veic, somaMes(ym, -i)).total;
  return { media: Math.round(tot / n), meses: n };
}

/* ---------- Custo de ter o veículo ---------- */
const ANUAIS_DOC = { ipva: 'ipva', 'seguro-carro': 'seguro', licenciamento: 'licenciamento' };
/**
 * Custo dos últimos 12 meses: combustível, manutenção, seguro, IPVA, licenciamento, multas e depreciação estimada (opcional).
 * Seguro, IPVA e licenciamento sem registro no diário vêm de Despesas do ano (`anuais`), se houver e se for o único veículo.
 * Com menos de 12 meses de registros, o valor por mês é a média dos meses que existem e o ano é estimado.
 */
export function custoAno(carro, veic, hoje = hojeLocal(), anuais = []) {
  const ini = somaMeses(hoje, -12), dentro = x => x.date > ini && x.date <= hoje;
  const ab = doVeic(carro.abast, veic).filter(dentro), ma = doVeic(carro.manut, veic).filter(dentro), v = carro.veiculos.find(x => x.id === veic);
  const soma = f => ma.filter(f).reduce((s, m) => s + m.valor, 0);
  const partes = { combustivel: ab.reduce((s, a) => s + a.total, 0), manutencao: soma(m => !DOCUMENTOS.has(m.tipo) && m.tipo !== 'multa'), seguro: soma(m => m.tipo === 'seguro'), ipva: soma(m => m.tipo === 'ipva'), licenciamento: soma(m => m.tipo === 'licenciamento'), multas: soma(m => m.tipo === 'multa') };
  const previsto = {};
  if (carro.veiculos.length === 1) for (const x of anuais || []) { const k = ANUAIS_DOC[x.modelo]; if (k && !partes[k] && x.value > 0) { const val = x.value * (x.months?.length || 1); partes[k] += val; previsto[k] = val; } }
  const primeira = [...doVeic(carro.abast, veic), ...doVeic(carro.manut, veic)].map(x => x.date).sort()[0];
  const meses = primeira ? Math.max(1, Math.min(12, mesesEntre(primeira.slice(0, 7), hoje.slice(0, 7)) + 1)) : 0;
  const deprec = v?.valor && v.deprec ? Math.round(v.valor * v.deprec / 100) : 0;
  const registrado = Object.entries(partes).reduce((s, [k, x]) => s + (previsto[k] ? 0 : x), 0), fixosPrev = Object.values(previsto).reduce((s, x) => s + x, 0);
  // Registros: média dos meses com dados vezes 12. Previstos (valores anuais) e depreciação já são do ano inteiro.
  const anoReg = meses ? Math.round(registrado / meses * 12) : 0, ano = anoReg + fixosPrev + deprec;
  const kms = [...ab, ...ma].map(x => x.km).filter(k => k > 0), km = kms.length > 1 ? Math.max(...kms) - Math.min(...kms) : 0;
  return { partes, previsto, deprec, registrado, meses, estimado: meses > 0 && meses < 12, ano, porMes: Math.round(ano / 12), km, porKm: km && meses ? (registrado + (fixosPrev + deprec) * meses / 12) / km : 0 };
}

/* ---------- Integração com os lançamentos ---------- */
const COMB_RX = /\b(auto ?)?posto\b|combustive|\bgasolina\b|\betanol\b|\balcool\b|\bdiesel\b|\bgnv\b|\bshell\b|\bipiranga\b|petrobras|\bbr ?mania\b|\bposto br\b|\bbr distrib|\btexaco\b|\braizen\b|\bale combust|eletroposto|\babastec/;
export const pareceCombustivel = desc => COMB_RX.test(plain(desc));
/** Ids de lançamentos já ligados a algum abastecimento ou manutenção. */
export const ligados = carro => new Set([...carro.abast, ...carro.manut].map(x => x.tx).filter(Boolean));
/** Lançamentos de saída que parecem combustível, dos últimos `dias`, ainda sem vínculo. Mais recentes primeiro. */
export function sugestoes(state, hoje = hojeLocal(), dias = 90, max = 8) {
  const usados = ligados(state.carro || carroVazio()), ESPECIAIS = ['_receita', '_transf', '_invest'];
  return (state.tx || []).filter(t => t.amount < 0 && !usados.has(t.id) && !ESPECIAIS.includes(t.cat) && t.date <= hoje && diasEntre(t.date, hoje) <= dias && pareceCombustivel(t.desc))
    .sort((a, b) => b.date.localeCompare(a.date)).slice(0, max);
}
/** Lançamento de saída para um abastecimento ou manutenção (src 'manual'). */
export function novoLancamento({ id, date, total, desc, cat, conta, centros }) {
  return { id, date, desc: String(desc || 'Carro').trim().slice(0, 300), amount: -Math.abs(total), cat: centros.has(cat) ? cat : centros.has('transporte') ? 'transporte' : 'outros', account: String(conta || 'Manual').slice(0, 80), fitid: '', importId: '', review: false, manual: true, src: 'manual' };
}
export const descAbast = (v, a) => `Combustível ${v?.nome || ''}${a.posto ? ' - ' + a.posto : ''}`.trim();
export const descManut = (v, m) => `${nomeManut(m)} ${v?.nome || ''}`.trim();
/** Centro de custo sugerido para um tipo de manutenção, entre os que existem. */
export const centroSugerido = (tipo, centros) => { const c = TIPOS[tipo]?.[1] || 'transporte'; return centros.has(c) ? c : centros.has('transporte') ? 'transporte' : 'outros'; };
