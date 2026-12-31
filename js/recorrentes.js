// Telas de: recorrentes. Lançamentos que se repetem (salário, aluguel, academia) e compras parceladas, lançados na data certa.
import { h, brl, dia, plural, toast, campo, janela, confirmar, resumoTela, verDetalhes } from './ui.js';
import { parseMoney } from './parsers.js';
import { SPECIAL, RECEITA } from './state.js';
import { merchantKey } from './finance.js';
import { termo } from './glossario.js';
import * as C from './recorrentes-calc.js';

const cab = (t, ...a) => h('div', { class: 'cab' }, h('h1', null, t), a.some(Boolean) && h('div', { class: 'acoes' }, a.filter(Boolean)));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const reais = c => c ? (Math.abs(c) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
const dinheiro = (name, c, p = {}) => h('input', { name, inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', value: reais(c), ...p });
const lerValor = (v, rotulo) => { const s = String(v ?? '').trim(); if (!s) return 0; const n = parseMoney(s); if (n == null || n < 0) throw new Error(`${rotulo}: informe um valor como 1.250,00.`); return n; };
const lerInt = v => { const n = Number(String(v ?? '').trim()); return String(v ?? '').trim() && Number.isInteger(n) ? n : null; };
const hoje = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const sinal = c => (c > 0 ? '+ ' : '− ') + brl(Math.abs(c));
const nomeCentro = (s, id) => [...s.centers, ...SPECIAL].find(c => c.id === id)?.name || 'Outros';
const nomeConta = a => !a || a === 'Manual' ? 'Lançamento manual' : a;
const opcoesCentro = (s, v) => [h('optgroup', { label: 'Centros de custo' }, s.centers.map(c => h('option', { value: c.id, selected: c.id === v }, c.name))), h('optgroup', { label: 'Fora dos gastos' }, SPECIAL.map(c => h('option', { value: c.id, selected: c.id === v }, c.name)))];
const opcoesConta = (s, v) => [h('option', { value: '' }, 'Lançamento manual'), ...s.accounts.map(a => h('option', { value: a.name, selected: a.name === v }, a.name + (a.type === 'cartao' ? ' (cartão)' : '')))];
const radio = (name, value, atual, texto) => h('label', null, h('input', { type: 'radio', name, value, checked: value === atual }), texto);
const mesmo = (app, st) => { try { return app.state === st; } catch { return false; } };
const lista = nomes => { const u = [...new Set(nomes)]; return u.length <= 3 ? u.join(', ').replace(/, ([^,]*)$/, ' e $1') : u.slice(0, 3).join(', ') + '…'; };
const VER = 5; // regras à vista antes do "Ver detalhes"
/** Nome da regra sem o "x/n" da parcela. */
const nomeRegra = (s, it) => s.recur.rules.find(r => r.id === it.rule)?.desc || it.desc;

/* ---------- Avisos da Visão geral (só leem; nada é gravado aqui) ---------- */
export function avisos(app) {
  const s = app.state; if (!s.recur?.rules.length) return [];
  const p = C.prontos(s, hoje()); if (!p.length) return [];
  const sozinhos = p.every(i => i.auto);
  return [[`${plural(p.length, 'lançamento automático chegou', 'lançamentos automáticos chegaram')}: ${lista(p.map(i => nomeRegra(s, i)))}.${sozinhos ? ' Eles entram sozinhos quando você abrir a tela.' : ''}`, 'Ver e lançar', () => app.ir('recorrentes')]];
}
export function blocoVisao() { return null; }

/* ---------- Ações ---------- */
function desfazLote(app, st, id) {
  if (!mesmo(app, st)) return toast('Não deu para desfazer: você trocou de finanças.', true);
  const r = C.desfazer(st, id); if (!r) return toast('Não há o que desfazer.', true);
  app.salvar(); toast(r.removidos ? `Desfeito: ${plural(r.removidos, 'lançamento saiu', 'lançamentos saíram')}. As datas voltaram para a lista.` : 'Desfeito. As datas voltaram para a lista.');
}
function resultado(app, r, verbo = 'Lançado') {
  const st = app.state, partes = [];
  if (r.lancados.length) partes.push(r.lancados.length === 1 ? `${verbo}: ${r.lancados[0].desc}, ${brl(r.lancados[0].amount)}` : `${plural(r.lancados.length, 'lançamento incluído', 'lançamentos incluídos')}`);
  if (r.extrato.length) partes.push(`${plural(r.extrato.length, 'já estava', 'já estavam')} na Gaveta (pelo extrato ou lançado na mão) e não ${r.extrato.length === 1 ? 'foi lançado' : 'foram lançados'} de novo`);
  if (!partes.length) return;
  toast(partes.join('; ') + '.', false, r.lote && { rotulo: 'Desfazer', fn: () => desfazLote(app, st, r.lote) });
}
const lancarItens = (app, itens, forca) => { const r = C.lancar(app.state, itens, { chave: merchantKey, forca, hoje: hoje() }); app.salvar(); resultado(app, r); };
const pularItens = (app, itens) => { const st = app.state, r = C.pular(st, itens); app.salvar(); if (r.n) toast(r.n === 1 ? `Pulado: ${itens[0].desc} de ${dia(itens[0].date)}. Nada foi lançado.` : `${plural(r.n, 'data pulada', 'datas puladas')}.`, false, { rotulo: 'Desfazer', fn: () => desfazLote(app, st, r.lote) }); };

/** Regras com "lançar sozinho": entram ao abrir esta tela (grava uma vez, sem redesenhar). */
let ultimoAuto = null;
export function autoLanca(app) {
  const s = app.state, itens = C.prontos(s, hoje()).filter(i => i.auto); if (!itens.length) return;
  const r = C.lancar(s, itens, { chave: merchantKey, tipo: 'auto', hoje: hoje() }); if (!r.lote) return;
  app.session.save(); ultimoAuto = { ...r, st: s };
  toast(r.lancados.length ? `${plural(r.lancados.length, 'lançamento automático entrou', 'lançamentos automáticos entraram')} sozinho${r.lancados.length === 1 ? '' : 's'}.` : 'Os lançamentos automáticos de hoje já tinham vindo no extrato.', false, { rotulo: 'Desfazer', fn: () => desfazLote(app, s, r.lote) });
}

/* ---------- Janela: nova regra ---------- */
const MODELOS = {
  salario: { desc: 'Salário', amount: 1, cat: RECEITA, day: 5 },
  aluguel: { desc: 'Aluguel', amount: -1, cat: 'moradia', day: 10 },
  academia: { desc: 'Academia', amount: -1, cat: 'saude', day: 15 },
};
/** Janela de nova regra (ou edição). `modelo`: uma regra existente, um dos MODELOS ou { parc: true } para compra parcelada. */
export function abrirNovaRegra(app, modelo = {}) {
  if (modelo.parc) return abrirParcelada(app, modelo.id ? modelo : null);
  const s = app.state, r = modelo.id ? modelo : null, m = r || modelo, entra = (m.amount || -1) > 0, hj = hoje();
  const cat = s.centers.some(c => c.id === m.cat) || SPECIAL.some(c => c.id === m.cat) ? m.cat : entra ? RECEITA : 'outros';
  const selCat = h('select', { name: 'cat' }, opcoesCentro(s, cat));
  const dir = h('div', { class: 'opcoes', onchange: e => { if (e.target.name !== 'dir') return; if (e.target.value === 'in' && selCat.value === 'outros') selCat.value = RECEITA; if (e.target.value === 'out' && selCat.value === RECEITA) selCat.value = 'outros'; } },
    radio('dir', 'out', entra ? 'in' : 'out', 'Sai dinheiro: uma conta, um gasto fixo'), radio('dir', 'in', entra ? 'in' : 'out', 'Entra dinheiro: salário, aluguel que você recebe, pensão'));
  const freq = r?.freq || 'mensal', fim = r?.endKind || '';
  // Quando no mês: dia fixo (padrão, como antes), o 5º dia útil (prazo do salário), outro dia útil ou o último dia útil.
  const u0 = m.util || 0, quando0 = !u0 ? 'dia' : u0 === 5 ? 'util5' : u0 < 0 ? 'ultimo' : 'utilN';
  const campoDia = campo('Dia do mês', h('input', { name: 'day', inputmode: 'numeric', autocomplete: 'off', placeholder: '5', value: m.day || '' }), 'Nos meses que não têm esse dia (como 31 em abril ou 30 em fevereiro), vale o último dia do mês.');
  const campoN = campo('Qual dia útil', h('input', { name: 'utilN', inputmode: 'numeric', autocomplete: 'off', placeholder: '3', value: u0 > 0 && u0 !== 5 ? u0 : '' }), `Do 1º ao ${C.MAX_UTIL}º. O sábado conta; domingo e feriado nacional, não.`);
  const selQuando = h('select', { name: 'quando', value: quando0, onchange: e => mostraQuando(e.target.value) },
    h('option', { value: 'dia' }, 'Num dia fixo do mês'), h('option', { value: 'util5' }, 'No 5º dia útil (prazo do salário)'), h('option', { value: 'utilN' }, 'Em outro dia útil'), h('option', { value: 'ultimo' }, 'No último dia útil'));
  const mostra = (el, sim) => { el.hidden = !sim; el.style.display = sim ? '' : 'none'; }; // .campo usa display:grid, que venceria o hidden
  const mostraQuando = v => { mostra(campoDia, v === 'dia'); mostra(campoN, v === 'utilN'); };
  const diaMes = h('div', { class: 'grade', hidden: freq !== 'mensal' || null }, campo('Quando no mês', selQuando, 'O salário de carteira sai até o 5º dia útil do mês seguinte: o sábado conta; domingo e feriado, não.'), campoDia, campoN);
  mostraQuando(quando0);
  const dicaFreq = h('p', { class: 'mudo peq rec-dica' });
  const explicaFreq = v => { diaMes.hidden = v !== 'mensal'; dicaFreq.textContent = { mensal: 'Repete uma vez por mês, no dia que você escolher.', semanal: 'Repete a cada 7 dias, no mesmo dia da semana da data de início. Bom para diarista, feira ou mesada semanal.', anual: 'Repete uma vez por ano, no mesmo dia e mês da data de início. Bom para IPVA, seguro do carro ou anuidade.' }[v]; };
  const freqs = h('div', { class: 'opcoes', onchange: e => e.target.name === 'freq' && explicaFreq(e.target.value) }, Object.entries(C.FREQS).map(([k, n]) => radio('freq', k, freq, n)));
  explicaFreq(freq);
  const dataFim = h('input', { type: 'date', name: 'end', value: r?.end || '' }), vezes = h('input', { name: 'times', inputmode: 'numeric', autocomplete: 'off', placeholder: '12', value: r?.times || '' });
  const caixaFim = h('div', { class: 'grade' }, campo('Última data', dataFim), campo('Quantas vezes, contando a primeira', vezes));
  const mostraFim = v => { dataFim.closest('.campo').hidden = v !== 'data'; vezes.closest('.campo').hidden = v !== 'vezes'; caixaFim.hidden = !v; };
  const fins = h('div', { class: 'opcoes', onchange: e => e.target.name === 'endKind' && mostraFim(e.target.value) }, radio('endKind', '', fim, 'Não tem data para acabar'), radio('endKind', 'data', fim, 'Acaba numa data'), radio('endKind', 'vezes', fim, 'Acaba depois de algumas vezes'));
  mostraFim(fim);
  return janela(r ? 'Editar lançamento automático' : 'Novo lançamento automático', h('div', { class: 'pilha' },
    h('p', { class: 'mudo peq' }, 'Uma regra diz à Gaveta: "todo mês (ou semana, ou ano) entra ou sai este valor". Na data, o lançamento fica pronto para você confirmar com um toque, ou entra sozinho, se você preferir.'),
    h('fieldset', null, h('legend', null, 'Entra ou sai?'), dir),
    campo('Descrição', h('input', { name: 'desc', required: true, maxlength: 80, value: m.desc || '', placeholder: 'Ex.: Aluguel' }), 'É o nome que aparece no lançamento. Se puder, use o nome que aparece no extrato do banco: assim a Gaveta reconhece quando ele já veio no extrato e não lança duas vezes.'),
    h('div', { class: 'grade' }, campo('Valor', dinheiro('v', r?.amount), 'Se muda um pouco todo mês, como a conta de luz, use o valor de costume.'),
      campo('Centro de custo', selCat, h('span', null, 'A "gaveta" do gasto, como Moradia ou Saúde. Veja o que é ', termo('centro-custo', 'centro de custo'), '.')),
      campo('Conta', h('select', { name: 'account' }, opcoesConta(s, r?.account || '')), 'Em qual conta ou cartão ele aparece. Se não souber, deixe Lançamento manual.')),
    h('fieldset', null, h('legend', null, 'Repete'), freqs, dicaFreq), diaMes,
    h('div', { class: 'grade' }, campo('Começa em', h('input', { type: 'date', name: 'start', required: true, value: r?.start || hj }), 'A primeira data. Se for no passado, as datas que já passaram aparecem como prontas para lançar (só as do último ano).')),
    h('fieldset', null, h('legend', null, 'Quando termina?'), fins, caixaFim),
    h('label', { class: 'marca-linha' }, h('input', { type: 'checkbox', name: 'auto', checked: !!r?.auto }), h('span', null, h('strong', null, 'Lançar sozinho, sem perguntar'), h('br'), h('small', { class: 'mudo' }, 'Na data, o lançamento entra assim que você abrir esta tela. Sem marcar, ele espera você conferir e tocar em Lançar. Marque só para valores que não mudam, como aluguel e mensalidades.')))),
    { ok: r ? 'Salvar' : 'Criar regra', onOk: f => {
      const desc = String(f.get('desc') || '').trim(), v = lerValor(f.get('v'), 'Valor'), start = String(f.get('start') || ''), fq = f.get('freq') || 'mensal', ek = f.get('endKind') || '';
      if (!desc) throw new Error('Informe a descrição.'); if (!v) throw new Error('Informe o valor, como 1.250,00.');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || start < '2000-01-01') throw new Error('Informe a data em que começa.');
      const qd = fq === 'mensal' ? f.get('quando') || 'dia' : 'dia', nU = lerInt(f.get('utilN'));
      const util = qd === 'util5' ? 5 : qd === 'ultimo' ? -1 : qd === 'utilN' ? nU : 0;
      if (qd === 'utilN' && (nU == null || nU < 1 || nU > C.MAX_UTIL)) throw new Error(`Informe qual dia útil, do 1º ao ${C.MAX_UTIL}º.`);
      const day = fq !== 'mensal' ? +start.slice(8, 10) : qd === 'dia' ? lerInt(f.get('day')) : lerInt(f.get('day')) || +start.slice(8, 10);
      if (fq === 'mensal' && (day == null || day < 1 || day > 31)) throw new Error('Informe o dia do mês, de 1 a 31.');
      const end = String(f.get('end') || ''), times = lerInt(f.get('times'));
      if (ek === 'data' && (!/^\d{4}-\d{2}-\d{2}$/.test(end) || end < start)) throw new Error('Informe a última data, igual ou depois do começo.');
      if (ek === 'vezes' && (times == null || times < 1 || times > C.MAX_VEZES)) throw new Error(`Informe quantas vezes, de 1 a ${C.MAX_VEZES}.`);
      const n = C.novaRegra({ id: r?.id, desc, amount: f.get('dir') === 'in' ? v : -v, cat: f.get('cat'), account: f.get('account'), freq: fq, day, util, start, endKind: ek, end, times: times || 0, auto: f.get('auto') === 'on' });
      if (!n) throw new Error('Confira os campos.');
      salvaRegra(app, r, n);
    } });
}
function salvaRegra(app, antiga, nova) {
  const s = app.state;
  if (antiga) { Object.assign(antiga, nova); if (!nova.util) delete antiga.util; } else if (s.recur.rules.length >= C.MAX_REGRAS) throw new Error(`O limite é de ${C.MAX_REGRAS} regras.`); else s.recur.rules.push(nova);
  const prontas = C.prontos(s, hoje()).filter(i => i.rule === nova.id).length;
  if (location.hash === '#recorrentes' || location.hash === '#compromissos') app.salvar(); // na tela fundida (Contas e automáticos) também fica onde está else { app.session.save(); app.ir('recorrentes'); }
  if (nova.auto && prontas) return; // a tela já lançou e avisou
  toast(antiga ? 'Regra atualizada.' : prontas ? `Regra criada. ${plural(prontas, 'data já chegou e está pronta', 'datas já chegaram e estão prontas')} para lançar.` : `Regra criada. A próxima data é ${dia(C.proxima(nova, hoje()))}.`);
}

/* ---------- Janela: compra parcelada ---------- */
function abrirParcelada(app, r) {
  const s = app.state, hj = hoje(), cartao = s.accounts.find(a => a.type === 'cartao')?.name || '';
  const valor = dinheiro('v', r ? Math.abs(r.amount) : 0), n = h('input', { name: 'n', inputmode: 'numeric', autocomplete: 'off', placeholder: '10', value: r?.parc || '' }), primeira = h('input', { type: 'date', name: 'start', required: true, value: r?.start || hj });
  const tipo = h('div', { class: 'opcoes' }, radio('tipo', 'parcela', 'parcela', 'Sei o valor de cada parcela'), radio('tipo', 'total', 'parcela', 'Sei o valor total da compra'));
  const previa = h('p', { class: 'nota', 'aria-live': 'polite' });
  const calcula = () => {
    let v = 0; try { v = lerValor(valor.value, 'Valor'); } catch { v = 0; }
    const q = lerInt(n.value), porTotal = tipo.querySelector(':checked')?.value === 'total';
    if (!v || q == null || q < 2 || q > C.MAX_PARCELAS || !/^\d{4}-\d{2}-\d{2}$/.test(primeira.value)) return previa.textContent = `Preencha o valor, o número de parcelas (de 2 a ${C.MAX_PARCELAS}) e a data da primeira.`;
    const d = porTotal ? C.divideParcelas(v, q) : { parcela: v, ajuste: 0 }, fim = C.ocorrencias({ freq: 'mensal', start: primeira.value, day: +primeira.value.slice(8, 10), endKind: 'vezes', times: q }, primeira.value, '2099-12-31').at(-1)?.date;
    previa.textContent = `${q} parcelas de ${brl(d.parcela)}${d.ajuste ? ` (a primeira com ${brl(d.parcela + d.ajuste)}, para fechar os centavos)` : ''}, total de ${brl(d.parcela * q + d.ajuste)}. A primeira em ${dia(primeira.value)} e a última em ${dia(fim)}. Cada lançamento leva "1/${q}", "2/${q}"… na descrição.`;
  };
  for (const el of [valor, n, primeira]) el.addEventListener('input', calcula); tipo.addEventListener('change', calcula); calcula();
  return janela(r ? 'Editar compra parcelada' : 'Nova compra parcelada', h('div', { class: 'pilha' },
    h('p', { class: 'mudo peq' }, 'Comprou em várias vezes? Informe a compra uma vez só e a Gaveta lança cada parcela no mês certo, com o número dela na descrição. Veja como funciona o ', termo('parcelamento-sem-juros', 'parcelamento'), '.'),
    campo('Descrição', h('input', { name: 'desc', required: true, maxlength: 70, value: r?.desc || '', placeholder: 'Ex.: Geladeira' }), 'O que você comprou. O número da parcela entra sozinho no fim, como "Geladeira 3/10".'),
    h('fieldset', null, h('legend', null, 'Qual valor você sabe?'), tipo),
    h('div', { class: 'grade' }, campo('Valor', valor), campo('Número de parcelas', n), campo('Data da primeira parcela', primeira, 'As outras caem no mesmo dia dos meses seguintes. No cartão, pode usar a data da compra ou a do vencimento da fatura.')),
    previa,
    h('div', { class: 'grade' }, campo('Conta ou cartão', h('select', { name: 'account' }, opcoesConta(s, r ? r.account : cartao))), campo('Centro de custo', h('select', { name: 'cat' }, opcoesCentro(s, r?.cat || 'outros')))),
    h('label', { class: 'marca-linha' }, h('input', { type: 'checkbox', name: 'auto', checked: !!r?.auto }), h('span', null, h('strong', null, 'Lançar cada parcela sozinha, sem perguntar'), h('br'), h('small', { class: 'mudo' }, 'Se você importa a fatura do cartão, deixe desmarcado: a parcela já vem na fatura, e a Gaveta só confere. Assim nada conta duas vezes.')))),
    { ok: r ? 'Salvar' : 'Criar parcelas', onOk: f => {
      const desc = String(f.get('desc') || '').trim(), v = lerValor(f.get('v'), 'Valor'), q = lerInt(f.get('n')), start = String(f.get('start') || '');
      if (!desc) throw new Error('Informe a descrição.'); if (!v) throw new Error('Informe o valor.');
      if (q == null || q < 2 || q > C.MAX_PARCELAS) throw new Error(`Informe o número de parcelas, de 2 a ${C.MAX_PARCELAS}.`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || start < '2000-01-01') throw new Error('Informe a data da primeira parcela.');
      const d = f.get('tipo') === 'total' ? C.divideParcelas(v, q) : { parcela: v, ajuste: 0 };
      if (!d.parcela) throw new Error('O valor de cada parcela ficou em zero. Confira o valor total.');
      const nova = C.novaRegra({ id: r?.id, desc, amount: -d.parcela, ajuste: -d.ajuste, parc: q, cat: f.get('cat'), account: f.get('account'), freq: 'mensal', day: +start.slice(8, 10), start, auto: f.get('auto') === 'on' });
      if (!nova) throw new Error('Confira os campos.');
      salvaRegra(app, r, nova);
    } });
}

/** Texto de abertura dos lançamentos automáticos (também usado em Contas e automáticos). */
export const introRegras = () => h('p', { class: 'mudo rec-intro' }, 'Muita coisa se repete todo mês: salário, aluguel, academia, a parcela da geladeira. Crie uma regra uma vez e a Gaveta prepara o lançamento na data certa. Assim os seus ', termo('gasto-fixo', 'gastos fixos'), ' entram sem digitar de novo, e você vê antes o que vai entrar e sair.');
/** Exemplos prontos: Salário, Aluguel, Academia, Compra parcelada e Outra. */
export const exemplosFolha = app => folha(app.state.recur.rules.length ? 'Criar outra regra' : 'Comece com um exemplo', h('p', { class: 'mudo peq' }, 'Toque num exemplo, informe o valor e pronto. Dá para mudar tudo depois.'),
  h('div', { class: 'linha rec-exemplos' }, h('button', { class: 'bt', onclick: () => abrirNovaRegra(app, MODELOS.salario) }, 'Salário'), h('button', { class: 'bt', onclick: () => abrirNovaRegra(app, MODELOS.aluguel) }, 'Aluguel'), h('button', { class: 'bt', onclick: () => abrirNovaRegra(app, MODELOS.academia) }, 'Academia'),
    h('button', { class: 'bt', onclick: () => abrirNovaRegra(app, { parc: true }) }, 'Compra parcelada'), h('button', { class: 'bt txt', onclick: () => abrirNovaRegra(app) }, 'Outra')));
/** Aviso do que entrou sozinho agora há pouco, com Desfazer (some quando o lote não existe mais). */
export function notaAuto(app) {
  const s = app.state, R = s.recur;
  if (!(ultimoAuto && ultimoAuto.st === s && R.lotes.some(l => l.id === ultimoAuto.lote))) return null;
  const a = ultimoAuto;
  return h('div', { class: 'nota linha', role: 'status' }, h('span', { style: { flex: '1 1 260px' } }, [a.lancados.length && `Entraram sozinhos agora: ${a.lancados.map(i => `${i.desc} (${brl(i.amount)})`).join(', ')}.`, a.extrato.length && ` ${plural(a.extrato.length, 'já estava', 'já estavam')} na Gaveta (pelo extrato ou lançado na mão) e não ${a.extrato.length === 1 ? 'foi lançado' : 'foram lançados'} de novo.`].filter(Boolean).join('')),
    h('button', { class: 'bt', onclick: () => { ultimoAuto = null; desfazLote(app, s, a.lote); } }, 'Desfazer'));
}

/* ---------- Tela ---------- */
function tela(app, t) {
  autoLanca(app);
  const s = app.state, hj = hoje(), R = s.recur, nova = h('button', { class: 'bt pri', onclick: () => abrirNovaRegra(app) }, 'Nova regra');
  const intro = introRegras(), exemplos = exemplosFolha(app);
  if (!R.rules.length) return [cab(t, nova), h('div', { class: 'pilha recorrentes' }, intro, exemplos, comoFunciona())];
  // Topo: quantas regras estão ativas, o que espera conferência e o próximo lançamento. Previsão, histórico, exemplos e a explicação ficam em "Ver detalhes".
  const ativas = R.rules.filter(r => !C.terminou(r, hj)), esperam = C.prontos(s, hj).length;
  const prox = ativas.map(r => [r, C.proxima(r, hj)]).filter(([, d]) => d).sort((a, b) => a[1].localeCompare(b[1]))[0];
  const topo = resumoTela({ rotulo: 'Lançamentos automáticos', valor: plural(ativas.length, 'regra ativa', 'regras ativas'), tom: esperam ? 'acc' : null,
    frase: [esperam ? `${plural(esperam, 'lançamento espera', 'lançamentos esperam')} você conferir.` : 'Nenhum lançamento esperando conferência.', prox && ` Próximo: ${prox[0].desc}, ${sinal(prox[0].amount)}, em ${dia(prox[1])}.`].filter(Boolean).join(''),
    acoes: [['Nova regra', () => abrirNovaRegra(app), 'pri']] });
  const out = [topo];
  out.push(notaAuto(app)); // o que entrou sozinho agora há pouco
  const pf = prontosFolha(app, hj), temProntos = C.prontos(s, hj).length > 0;
  out.push(temProntos && pf, regrasFolha(app, hj), verDetalhes('recorrentes', 'Ver a previsão, o último lote e os exemplos', intro, !temProntos && pf, previsaoFolha(app, hj), loteFolha(app), exemplos, comoFunciona()));
  return [cab(t), h('div', { class: 'pilha recorrentes' }, out.filter(Boolean))];
}

export function prontosFolha(app, hj) {
  const s = app.state, itens = C.encontraExtrato(s, C.prontos(s, hj), merchantKey);
  if (!itens.length) return folha('Prontos para lançar', h('p', { class: 'mudo' }, 'Nada para lançar hoje. Quando chegar a data de uma regra, o lançamento aparece aqui e na Visão geral.'));
  const linha = it => {
    const semana = s.recur.rules.find(r => r.id === it.rule)?.freq === 'semanal';
    return h('li', { class: 'item-lista rec-item' },
      h('div', { class: 'linha' }, h('strong', null, it.desc), h('span', { class: 'empurra num ' + (it.amount > 0 ? 'pos' : '') }, sinal(it.amount))),
      h('p', { class: 'mudo peq' }, `${dia(it.date)} · ${nomeConta(it.account)} · ${nomeCentro(s, it.cat)}`),
      it.extrato && h('p', { class: 'nota' }, `${it.extrato.origem && it.extrato.origem !== 'extrato' ? 'Parece que já foi lançado' : 'Parece que já veio no extrato'}: "${it.extrato.desc}", ${sinal(it.extrato.amount)} em ${dia(it.extrato.date)}${it.extrato.account && it.extrato.account !== 'Manual' ? `, ${it.extrato.account}` : ''}. Se for o mesmo, a Gaveta só marca e não lança de novo.`),
      h('div', { class: 'linha rec-acoes' }, it.extrato
        ? [h('button', { class: 'bt', onclick: () => lancarItens(app, [it]) }, 'É o mesmo, não lançar'), h('button', { class: 'bt txt', onclick: () => lancarItens(app, [it], true) }, 'Lançar mesmo assim')]
        : h('button', { class: 'bt', 'aria-label': `Lançar ${it.desc} de ${dia(it.date)}`, onclick: () => lancarItens(app, [it]) }, 'Lançar'),
        h('button', { class: 'bt txt', 'aria-label': `Pular ${it.desc} de ${dia(it.date)}`, onclick: () => pularItens(app, [it]) }, semana ? 'Pular esta semana' : 'Pular este mês')));
  };
  const no = itens.filter(i => i.extrato).length, total = itens.filter(i => !i.extrato).reduce((a, i) => a + i.amount, 0);
  return folha('Prontos para lançar', h('p', { class: 'frase' }, `${plural(itens.length, 'lançamento chegou', 'lançamentos chegaram')}.`),
    h('p', { class: 'mudo peq' }, `Lançar põe cada um nos seus lançamentos, na data dele. Pular deixa aquela data de fora (por exemplo, se a academia não foi cobrada neste mês). ${no ? `${plural(no, 'deles parece', 'deles parecem')} já ter vindo no extrato e não ${no === 1 ? 'será lançado' : 'serão lançados'} de novo. ` : ''}`),
    h('div', { class: 'linha' }, h('button', { class: 'bt pri', onclick: () => lancarItens(app, itens) }, itens.length === 1 ? 'Lançar' : 'Lançar todos'), total !== 0 && h('span', { class: 'mudo peq' }, `Somando os que serão lançados: ${sinal(total)}`)),
    h('ul', { class: 'pilha j' }, itens.map(linha)));
}

export function previsaoFolha(app, hj) {
  const s = app.state, p = C.previsao(s, hj, 30);
  return folha('Próximos 30 dias', p.itens.length ? [
    h('dl', { class: 'trio' }, [['Vai entrar', brl(p.entra)], ['Vai sair', brl(p.sai)], ['Saldo das regras', sinal(p.entra - p.sai)]].map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b)))),
    h('ul', { class: 'pilha j rec-prev' }, p.itens.slice(0, 60).map(i => h('li', { class: 'linha' }, h('span', { class: 'mudo num rec-data' }, dia(i.date).slice(0, 5)), h('span', null, i.desc), h('span', { class: 'empurra num ' + (i.amount > 0 ? 'pos' : '') }, sinal(i.amount))))),
    p.itens.length > 60 && h('p', { class: 'mudo peq' }, `Mostrando 60 de ${p.itens.length}.`),
    h('p', { class: 'mudo peq' }, 'É uma previsão feita só com as suas regras. Gastos do dia a dia, como mercado e transporte, não entram aqui.')]
    : h('p', { class: 'mudo' }, 'Nenhuma regra tem data nos próximos 30 dias.'));
}

function regrasFolha(app, hj) {
  const s = app.state;
  const item = r => {
    const prox = C.proxima(r, hj);
    return h('li', { class: 'item-lista rec-item' },
      h('div', { class: 'linha' }, h('strong', null, r.desc), r.parc > 0 && h('span', { class: 'chip' }, 'Parcelada'), r.auto && h('span', { class: 'chip' }, 'Lança sozinho'), h('span', { class: 'empurra num ' + (r.amount > 0 ? 'pos' : '') }, sinal(r.amount) + (r.freq === 'semanal' ? ' por semana' : r.freq === 'anual' ? ' por ano' : ' por mês'))),
      h('p', { class: 'mudo peq' }, `${C.descreve(r)} ${nomeConta(r.account)} · ${nomeCentro(s, r.cat)}.`),
      h('p', { class: 'peq' }, prox ? `Próxima: ${dia(prox)}.` : 'Terminou: não há mais datas.'),
      h('div', { class: 'linha rec-acoes' }, h('button', { class: 'bt txt', 'aria-label': `Editar ${r.desc}`, onclick: () => abrirNovaRegra(app, r) }, 'Editar'),
        h('button', { class: 'bt txt perigo', 'aria-label': `Excluir ${r.desc}`, onclick: async () => { if (await confirmar(`Excluir ${r.desc}`, 'A regra para de gerar lançamentos. O que já foi lançado continua nos seus lançamentos.', 'Excluir')) { C.excluirRegra(s, r.id); app.salvar(); toast('Regra excluída.'); } } }, 'Excluir')));
  };
  const ativas = s.recur.rules.filter(r => !C.terminou(r, hj)), fim = s.recur.rules.filter(r => C.terminou(r, hj));
  return folha(`Suas regras (${s.recur.rules.length} de ${C.MAX_REGRAS})`, ativas.length ? [h('ul', { class: 'pilha j' }, ativas.slice(0, VER).map(item)), ativas.length > VER && verDetalhes('recorrentes-regras', `Ver mais ${plural(ativas.length - VER, 'regra', 'regras')}`, h('ul', { class: 'pilha j' }, ativas.slice(VER).map(item)))] : h('p', { class: 'mudo' }, 'Todas as regras já terminaram.'),
    fim.length > 0 && h('details', null, h('summary', null, `Regras que já terminaram (${fim.length})`), h('ul', { class: 'pilha j' }, fim.map(item))));
}

export function loteFolha(app) {
  const s = app.state, l = s.recur.lotes.at(-1); if (!l) return null;
  const quando = new Date(l.at), txt = isNaN(quando) ? '' : ` em ${quando.toLocaleDateString('pt-BR')}, às ${quando.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
  const o = { lancar: 'lançada ou conferida por você', auto: 'lançada sozinha', pular: 'pulada' }[l.tipo].replace(/(\w+a)\b/g, w => l.n === 1 ? w : w + 's');
  return folha('Desfazer', h('p', null, `Último lote: ${plural(l.n, 'data', 'datas')} ${o}${txt}.`),
    h('p', { class: 'mudo peq' }, 'Desfazer tira os lançamentos que esse lote criou e devolve as datas para a lista de prontos. Lançamentos que vieram do extrato não são apagados.'),
    h('div', null, h('button', { class: 'bt', onclick: async () => { if (await confirmar('Desfazer o último lote', 'Os lançamentos criados nesse lote saem e as datas voltam para Prontos para lançar.', 'Desfazer', false)) desfazLote(app, s, l.id); } }, 'Desfazer o último lote')));
}

export function comoFunciona() {
  const p = (...k) => h('p', null, ...k);
  return h('details', { class: 'folha rec-ajuda' }, h('summary', null, h('strong', null, 'Como funciona, passo a passo')), h('div', { class: 'pilha j' },
    h('ol', { class: 'passos-num' },
      h('li', null, 'Crie uma regra: o que é, o valor, se entra ou sai e quando se repete.'),
      h('li', null, 'Na data, o lançamento aparece em Prontos para lançar e a Visão geral avisa.'),
      h('li', null, 'Confira e toque em Lançar, ou em Pular se naquele mês não houve cobrança.'),
      h('li', null, 'Se errar, use Desfazer: os lançamentos daquele lote saem e as datas voltam para a lista.')),
    p(h('strong', null, 'Todo mês, toda semana ou todo ano. '), 'Mensal repete no dia escolhido; se o mês não tiver esse dia (31 em abril, por exemplo), vale o último dia do mês. Semanal repete a cada 7 dias. Anual repete na mesma data todo ano.'),
    p(h('strong', null, 'Quando termina. '), 'Pode não ter fim (salário), acabar numa data (um contrato de aluguel) ou depois de um número de vezes (um curso de 6 meses).'),
    p(h('strong', null, 'Compra parcelada. '), 'Informe a compra uma vez e cada parcela vira um lançamento no seu mês, com "3/10" na descrição para você saber em qual está. Se você só sabe o total, a Gaveta divide e acerta os centavos na primeira parcela.'),
    p(h('strong', null, 'Lançar sozinho. '), 'Para valores que não mudam, a regra pode lançar sem perguntar: entra quando você abrir esta tela. Para contas que variam, como luz e água, é melhor conferir antes.'),
    p(h('strong', null, 'Sem lançar duas vezes. '), 'Antes de lançar, a Gaveta procura no mesmo mês um lançamento do ', termo('extrato', 'extrato'), ' com o mesmo tipo (entrada ou saída), valor parecido (até 2% de diferença) e nome parecido. Se achar, só marca que "já veio no extrato". Por isso vale usar na regra o mesmo nome que o banco mostra.'),
    p(h('strong', null, 'Conta. '), 'É onde o lançamento aparece. Use Lançamento manual quando o dinheiro não passa por uma conta que você importa, como um aluguel pago em dinheiro.'),
    h('p', { class: 'mudo peq' }, 'Datas com mais de um ano não aparecem em Prontos para lançar, para a lista não crescer sem fim.')));
}

export const TELAS = { recorrentes: ['Lançamentos automáticos', tela] };
export const FERR = [];
