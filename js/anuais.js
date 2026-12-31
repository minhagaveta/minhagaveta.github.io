// Telas de: despesas do ano (as contas que não vêm todo mês). Calendário, quanto guardar por mês e o que já está guardado.
import { h, brl, brl0, dia, plural, toast, campo, janela, confirmar, vibra, tabela, resumoTela, verDetalhes } from './ui.js';
import { uid } from './state.js';
import { parseMoney } from './parsers.js';
import { termo } from './glossario.js';
import * as A from './anuais-calc.js';
import * as D from './duplicados-calc.js';

const cab = (t, ...a) => h('div', { class: 'cab' }, h('h1', null, t), a.some(Boolean) && h('div', { class: 'acoes' }, a.filter(Boolean)));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const reais = c => c ? (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
const dinheiro = (name, c, p = {}) => h('input', { name, inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', value: reais(c), ...p });
const lerValor = (v, rotulo) => { const s = String(v ?? '').trim(); if (!s) return 0; const n = parseMoney(s); if (n == null || n < 0) throw new Error(`${rotulo}: informe um valor como 1.250,00.`); return n; };
const trio = itens => h('dl', { class: 'trio' }, itens.filter(Boolean).map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b))));
const barra = (p, cls = '') => h('div', { class: 'medidor grande ' + cls, role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(p) }, h('i', { style: { width: Math.min(100, p) + '%' } }));
const hoje = () => A.hojeLocal(), mesAtual = () => hoje().slice(0, 7);
const NOMES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const nomeMes = m => NOMES[m - 1];
/** "janeiro" quando é deste ano ou do próximo e não confunde; "janeiro de 2028" quando está longe. */
const mesTxt = ym => { const n = nomeMes(+ym.slice(5, 7)); return A.mesesEntre(mesAtual(), ym) < 12 ? n : `${n} de ${ym.slice(0, 4)}`; };
const mesCurto = ym => `${nomeMes(+ym.slice(5, 7)).slice(0, 3)}/${ym.slice(2, 4)}`;
const Mai = s => s[0].toUpperCase() + s.slice(1);
const lista = nomes => nomes.length < 2 ? nomes.join('') : `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}`;
const meses = ms => lista(ms.map(nomeMes));
const st = app => app.state.anuais;
const nomeCentro = (s, c) => s.centers.find(x => x.id === c)?.name || '';

/** "R$ 1.800 em janeiro, em 3 parcelas de R$ 600." */
function comoVem(x) {
  const ps = A.parcelas(x.value, x.parc), cada = x.months.length > 1 ? ' cada vez' : '';
  return `${brl(x.value)}${cada} em ${meses(x.months)}${x.parc > 1 ? `, em ${x.parc} parcelas de ${brl(ps.at(-1))}${ps[0] !== ps.at(-1) ? ' (a primeira de ' + brl(ps[0]) + ')' : ''}` : ', à vista'}.`;
}
/** Nome do vencimento: "janeiro" ou "parcela 2 de 3, em fevereiro". */
const vencTxt = o => o.de > 1 ? `parcela ${o.parcela} de ${o.de}, em ${mesTxt(o.ym)}` : mesTxt(o.ym);

/* ---------- Guardar, retirar e pagar ---------- */
function tira(x, depId) { const i = x.deps.findIndex(d => d.id === depId); return i >= 0 ? x.deps.splice(i, 1)[0] : null; }
function poe(x, d) { x.deps.push(d); x.deps.sort((a, b) => a.date.localeCompare(b.date)); if (x.deps.length > A.MAX_DEP) x.deps.shift(); }
function movimento(app, x, retirar) {
  const tem = A.guardado(x);
  return janela(retirar ? `Retirar de ${x.name}` : `Guardar para ${x.name}`, h('div', { class: 'pilha' },
    !retirar && h('p', { class: 'mudo' }, 'Registre o dinheiro que você separou para esta despesa, numa conta ou aplicação à parte. O app não mexe no seu banco: é só a sua anotação.'),
    h('div', { class: 'grade' }, campo(retirar ? 'Valor que saiu' : 'Valor guardado', dinheiro('v', 0, { required: true, autofocus: true })), campo('Data', h('input', { type: 'date', name: 'd', value: hoje(), max: hoje(), required: true }))),
    retirar && h('p', { class: 'mudo peq' }, `Guardado até agora: ${brl(tem)}.`)),
  { ok: retirar ? 'Registrar retirada' : 'Guardar', onOk: f => {
    const v = lerValor(f.get('v'), 'Valor'), d = f.get('d');
    if (!v) throw new Error('Informe o valor.'); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error('Informe a data.');
    if (retirar && v > tem) throw new Error(`O guardado é de ${brl(tem)}.`);
    const dep = { id: crypto.randomUUID(), date: d, value: retirar ? -v : v }; poe(x, dep); app.salvar(); vibra();
    toast(retirar ? `Retirada de ${brl(v)} registrada em ${x.name}.` : `${brl(v)} guardados para ${x.name}.`, false, { rotulo: 'Desfazer', fn: () => { tira(x, dep.id); app.salvar(); toast('Desfeito.'); } });
  } });
}
/** Marca o próximo vencimento como pago: o valor sai do guardado e a conta a vencer ligada a ele, se houver, fica paga. */
function pagar(app, x, o) {
  const tem = A.guardado(x), usa = Math.min(tem, o.value), conta = contaLigada(app, x, o.ym), ref = conta?.date.slice(0, 7);
  x.pagos = [...new Set([...x.pagos, o.ym])].sort().slice(-36);
  const dep = usa ? { id: crypto.randomUUID(), date: hoje(), value: -usa, ref: o.ym } : null; if (dep) poe(x, dep);
  const marcou = conta && !conta.paid.includes(ref); if (marcou) conta.paid = [...conta.paid, ref].sort();
  app.salvar(); vibra();
  toast(`${x.name}: ${vencTxt(o)} marcado como pago${usa ? `, usando ${brl(usa)} do guardado` : ''}.`, false, { rotulo: 'Desfazer', fn: () => {
    x.pagos = x.pagos.filter(m => m !== o.ym); if (dep) tira(x, dep.id); if (marcou) conta.paid = conta.paid.filter(m => m !== ref); app.salvar(); toast('Desfeito.');
  } });
}

/* ---------- Caixinha: o dinheiro guardado de cada despesa ---------- */
const ARTIGO = { ipva: 'do', licenciamento: 'do', 'seguro-carro': 'do', iptu: 'do', matricula: 'da', material: 'do', uniforme: 'do', 'seguro-casa': 'do', anuidade: 'da', assinaturas: 'das', revisao: 'da', natal: 'dos', 'maes-pais': 'do', aniversarios: 'dos', ferias: 'das', 'ir-contador': 'da', dedetizacao: 'da', 'ar-condicionado': 'da', 'plano-saude': 'do', conselho: 'do' };
/** "Caixinha do IPVA"; numa despesa criada do zero, "Caixinha: Viagem da família" (sem adivinhar o artigo). */
export const nomeCaixinha = x => ARTIGO[x.modelo] && x.name === A.modelo(x.modelo)?.nome ? `Caixinha ${ARTIGO[x.modelo]} ${x.name}` : `Caixinha: ${x.name}`;
/** Lista dos lançamentos do mês que parecem ser este pagamento, para não lançar duas vezes. */
function iguais(app, x, date, value, desc) {
  let out = []; try { out = A.lancamentosIguais(app.state.tx, x, date, value); } catch {}
  // A barreira única de duplicados (módulo duplicados), quando existir: soma o que ela achar, sem repetir.
  if (typeof D.procuraParecidos === 'function') try {
    for (const p of D.procuraParecidos(app.state, { date, amount: -value, desc: desc || x.name, account: 'Manual', manual: true }))
      if (!out.some(a => a.t.id === p.tx.id)) out.push({ t: p.tx, igual: p.nivel === 'certo' || p.tx.amount === -value, nome: false });
  } catch {}
  return out.slice(0, 4);
}
/** Pagar com a caixinha: lança a saída no mês, tira o valor da caixinha e marca como paga a conta a vencer ligada. */
function pagarComCaixinha(app, x, o) {
  const s = app.state, tem = A.guardado(x), hj = hoje(), venc = A.dataVenc(x, o.ym), conta = A.contaLigada(s, x, o.ym);
  const valor = dinheiro('v', o.value, { required: true }), data = h('input', { type: 'date', name: 'd', required: true, value: venc < hj ? venc : hj });
  const desc = h('input', { name: 'desc', required: true, maxlength: 120, value: A.descPagamento(x, o) });
  const centro = h('select', { name: 'c', value: s.centers.some(c => c.id === x.cat) ? x.cat : 'outros' }, s.centers.map(c => h('option', { value: c.id }, c.name)));
  const conta3 = h('dl', { class: 'trio' }), dup = h('div', { class: 'pilha j', 'aria-live': 'polite' }), passos = h('ol', { class: 'passos-num' });
  const atualiza = () => {
    let v = 0; try { v = lerValor(valor.value, 'Valor'); } catch {}
    const usa = Math.min(tem, v), falta = v - usa, ach = /^\d{4}-\d{2}-\d{2}$/.test(data.value) && v ? iguais(app, x, data.value, v, desc.value) : [];
    conta3.replaceChildren(...[['Na caixinha', brl(tem)], ['Valor a pagar', brl(v)], ['Fica na caixinha', brl(tem - usa)]].map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b))));
    dup.replaceChildren(...(ach.length ? [h('p', { class: 'nota aviso' }, `Parece que este pagamento já está nos lançamentos de ${mesTxt(data.value.slice(0, 7))}. Lançar de novo duplicaria a saída.`),
      h('div', { class: 'opcoes' }, ach.map((a, i) => h('label', null, h('input', { type: 'radio', name: 'ja', value: a.t.id, checked: i === 0 && a.igual }), h('span', null, h('strong', null, `Usar o que já existe: ${dia(a.t.date)} ${a.t.desc}`), h('br'), h('small', { class: 'mudo' }, `${brl(-a.t.amount)}. Só tira da caixinha, sem criar outro lançamento.`)))),
        h('label', null, h('input', { type: 'radio', name: 'ja', value: '', checked: !ach[0].igual }), h('span', null, h('strong', null, 'Criar um lançamento novo mesmo assim'), h('br'), h('small', { class: 'mudo' }, 'Use se for outro pagamento.'))))] : []));
    passos.replaceChildren(h('li', null, `Entra um lançamento de saída de ${brl(v)} em ${/^\d{4}-\d{2}-\d{2}$/.test(data.value) ? dia(data.value) : 'data a escolher'}, em ${centro.selectedOptions[0]?.textContent || 'Outros'}. Se ele já existe, nada é lançado de novo.`),
      h('li', null, usa ? `${brl(usa)} saem da caixinha.` : 'A caixinha está vazia: nada sai dela.', falta > 0 && usa ? ` Os ${brl(falta)} restantes saem do orçamento do mês.` : ''),
      h('li', null, conta ? `A conta a vencer de ${dia(conta.date)} fica paga.` : `O vencimento de ${mesTxt(o.ym)} fica marcado como pago.`));
  };
  for (const el of [valor, data, centro]) el.addEventListener('input', atualiza);
  desc.addEventListener('change', atualiza);
  atualiza();
  return janela(`Pagar com a caixinha: ${x.name}`, h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, `Vencimento: ${vencTxt(o)}, ${brl(o.value)}. Confira o valor e a data em que você pagou.`), conta3,
    h('div', { class: 'grade' }, campo('Valor pago', valor), campo('Data do pagamento', data)),
    campo('Descrição do lançamento', desc), campo('Centro de custo', centro), dup,
    h('div', { class: 'pilha j' }, h('strong', null, 'Ao confirmar'), passos)),
  { ok: 'Pagar com a caixinha', onOk: f => {
    const v = lerValor(f.get('v'), 'Valor'), d = f.get('d'); if (!v) throw new Error('Informe o valor pago.');
    const r = A.pagaComCaixinha(s, x, o, { value: v, date: d, desc: f.get('desc'), cat: f.get('c'), jaLancado: f.get('ja') || '', novoId: uid });
    app.salvar(); vibra();
    toast(`${x.name} pago com a caixinha${r.usa ? `: ${brl(r.usa)} saíram dela` : ''}${r.tx ? ' e o lançamento entrou no mês' : ''}.`, false, { rotulo: 'Desfazer', fn: () => { A.desfazPagamento(s, x, r, o.ym); app.salvar(); toast('Desfeito: o lançamento saiu e o valor voltou para a caixinha.'); } });
  } });
}

/* ---------- Conta a vencer ---------- */
const contaLigada = (app, x, ym) => A.contaLigada(app.state, x, ym);
function criarConta(app, x, p) {
  const s = app.state, ops = p.passos.slice(0, 12);
  if (!ops.length) return toast('Nenhum vencimento em aberto nos próximos 12 meses.');
  const livre = ops.find(o => !contaLigada(app, x, o.ym)) || ops[0];
  const data = h('input', { type: 'date', name: 'd', required: true, value: A.dataVenc(x, livre.ym) }), valor = dinheiro('v', livre.value, { required: true });
  const aviso = h('p', { class: 'mudo peq', 'aria-live': 'polite' });
  const escolhe = h('select', { name: 'o', value: livre.ym, onchange: e => { const o = ops.find(o => o.ym === e.target.value); data.value = A.dataVenc(x, o.ym); valor.value = reais(o.value); mostra(o); } },
    ops.map(o => h('option', { value: o.ym }, `${Mai(vencTxt(o))}: ${brl(o.value)}`)));
  const mostra = o => aviso.replaceChildren(contaLigada(app, x, o.ym) ? 'Já existe uma conta a vencer para este vencimento. Criar outra vai duplicar o aviso.' : '');
  mostra(livre);
  return janela(`Criar conta a vencer: ${x.name}`, h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, 'A conta entra em Contas a vencer, que avisa na Visão geral quando estiver perto do dia. Você pode criar o lembrete na agenda do celular por lá.'),
    campo('Qual vencimento', escolhe), aviso, h('div', { class: 'grade' }, campo('Data do vencimento', data), campo('Valor', valor))),
  { ok: 'Criar conta', onOk: f => {
    const o = ops.find(o => o.ym === f.get('o')), d = f.get('d'), v = lerValor(f.get('v'), 'Valor');
    if (!o) throw new Error('Escolha o vencimento.'); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error('Informe a data.'); if (!v) throw new Error('Informe o valor.');
    if (s.bills.length >= 100) throw new Error('O limite é de 100 contas a vencer. Exclua alguma já paga em Contas a vencer.');
    const b = A.contaDe(x, o, d, v); b.cat = s.centers.some(c => c.id === x.cat) ? x.cat : '';
    s.bills.push(b); x.contas = [...x.contas.filter(c => c.ref !== o.ym), { ref: o.ym, id: b.id }].slice(-36);
    app.salvar(); toast(`Conta ${b.name} criada para ${dia(d)}.`, false, { rotulo: 'Ver contas', fn: () => app.ir('contas') });
  } });
}

/* ---------- Incluir e editar ---------- */
function editar(app, x, mod, aoCriar) {
  const s = app.state, a = st(app), m = mod || A.modelo(x?.modelo);
  const base = x || { name: m?.nome || '', value: 0, months: m?.meses || [], parc: m?.parc || 1, dia: 0, cat: m?.cat && s.centers.some(c => c.id === m.cat) ? m.cat : '' };
  const sug = A.sugestao(s.tx, base.name, m, hoje());
  const nome = h('input', { name: 'n', required: true, maxlength: 60, value: base.name, placeholder: 'Ex.: IPVA da moto' });
  const valor = dinheiro('v', base.value, { required: true }), parc = h('select', { name: 'p', value: String(base.parc) }, h('option', { value: '1' }, 'À vista'), Array.from({ length: 11 }, (_, i) => h('option', { value: String(i + 2) }, `Em ${i + 2} parcelas`)));
  const caixas = h('div', { class: 'anuais-meses' }, NOMES.map((n, i) => h('label', null, h('input', { type: 'checkbox', name: 'm', value: String(i + 1), checked: base.months.includes(i + 1) }), Mai(n.slice(0, 3)))));
  const centro = h('select', { name: 'c', value: base.cat }, h('option', { value: '' }, 'Nenhum'), s.centers.map(c => h('option', { value: c.id }, c.name)));
  const usar = sug && h('div', { class: 'nota' }, h('p', null, h('strong', null, 'Pelos seus lançamentos do último ano: '), `${brl(sug.total)} em ${plural(sug.n, 'lançamento', 'lançamentos')} (${sug.mesesAchados.map(mesCurto).join(', ')}).`,
      sug.parc > 1 ? ` Como vieram em meses seguidos, parecem ${sug.parc} parcelas.` : sug.meses.length > 1 ? ` A média de cada vez foi ${brl(sug.value)}.` : ''),
    h('p', { class: 'mudo peq' }, `Procurei descrições com: ${sug.palavras.join(', ')}. Exemplo: ${sug.exemplos.map(e => `${dia(e.date)} ${e.desc} (${brl(e.value)})`).join('; ')}. Confira, porque os valores podem ter mudado este ano.`),
    h('button', { type: 'button', class: 'bt', onclick: () => { valor.value = reais(sug.value); parc.value = String(Math.min(12, sug.parc)); for (const c of caixas.querySelectorAll('input')) c.checked = sug.meses.includes(+c.value); if (s.centers.some(c => c.id === sug.cat)) centro.value = sug.cat; toast('Valores do ano passado preenchidos. Confira antes de salvar.'); } }, 'Usar esses valores'));
  // IPVA: estado e final da placa preenchem o mês, o dia e as parcelas pelas datas oficiais (MG e SP).
  const ehIpva = (m?.id || x?.modelo) === 'ipva', anoIpva = Object.keys(A.IPVA).map(Number).filter(a => a >= +hoje().slice(0, 4)).sort()[0];
  const ufSel = ehIpva && anoIpva && h('select', { name: 'uf', value: base.placa?.uf || '' }, h('option', { value: '' }, 'Escolha…'), A.UFS_IPVA.map(u => h('option', { value: u }, u === 'MG' ? 'Minas Gerais' : 'São Paulo')));
  const finSel = ufSel && h('select', { name: 'fin', value: base.placa ? String(base.placa.final) : '' }, h('option', { value: '' }, 'Escolha…'), [1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(f => h('option', { value: String(f) }, String(f))));
  const ipvaTxt = ufSel && h('p', { class: 'mudo peq', 'aria-live': 'polite' });
  const preencheIpva = () => {
    const ip = A.ipva(ufSel.value, finSel.value === '' ? -1 : +finSel.value, { ano: anoIpva, parc: +parc.value }); if (!ip) { ipvaTxt.textContent = ''; return; }
    for (const c of caixas.querySelectorAll('input')) c.checked = ip.months.includes(+c.value);
    form().querySelector('[name=d]').value = String(ip.dia); if (+parc.value !== ip.parc) parc.value = String(ip.parc);
    ipvaTxt.textContent = `${ip.parc > 1 ? `Vencimentos: ${ip.datas.map(dia).join(', ')}.` : `À vista até ${dia(ip.avista)}, com ${ip.desconto}% de desconto.`} Fonte: ${ip.fonte} (${dia(ip.data)}).`;
  };
  const form = () => caixas.closest('form');
  if (ufSel && base.placa) { const ip = A.ipva(base.placa.uf, base.placa.final, { ano: anoIpva, parc: base.parc }); if (ip) ipvaTxt.textContent = `${ip.parc > 1 ? `Vencimentos: ${ip.datas.map(dia).join(', ')}.` : `À vista até ${dia(ip.avista)}.`} Fonte: ${ip.fonte}.`; }
  if (ufSel) { ufSel.addEventListener('change', preencheIpva); finSel.addEventListener('change', preencheIpva); parc.addEventListener('change', () => { if (ufSel.value && finSel.value !== '') preencheIpva(); }); }
  return janela(x ? `Editar ${x.name}` : m ? m.nome : 'Nova despesa do ano', h('div', { class: 'pilha' },
    m?.dica && h('p', { class: 'mudo' }, m.dica), usar,
    ufSel && h('fieldset', null, h('legend', null, `Datas de ${anoIpva} pelo final da placa (opcional)`), h('div', { class: 'grade' }, campo('Estado', ufSel), campo('Final da placa', finSel)), ipvaTxt,
      h('p', { class: 'mudo peq' }, 'Só o estado e o último número: o app não pede a placa inteira. Em outros estados, marque o mês abaixo.')),
    campo('Nome', nome),
    campo(base.months.length > 1 || m?.id === 'aniversarios' ? 'Valor de cada vez' : 'Valor estimado', valor, 'Se não sabe o valor exato, use o do ano passado com uma folga.'),
    h('fieldset', null, h('legend', null, 'Em que mês vence'), h('p', { class: 'mudo peq' }, 'Marque mais de um mês se a despesa se repete no ano, como presentes de aniversário. O valor vale para cada mês marcado.'), caixas),
    h('div', { class: 'grade' }, campo('Como vai pagar', parc, 'Com parcelas, o valor se divide pelos meses seguintes ao vencimento.'), campo('Dia do vencimento (opcional)', h('input', { name: 'd', type: 'number', min: 1, max: 31, inputmode: 'numeric', value: base.dia || '', placeholder: '10' }), 'Usado no aviso e na conta a vencer.')),
    campo('Centro de custo', centro, 'A gaveta de gastos onde esta despesa entra, como Impostos e taxas.')),
  { ok: x ? 'Salvar' : 'Incluir', onOk: f => {
    const n = String(f.get('n') || '').trim().slice(0, 60), v = lerValor(f.get('v'), 'Valor'), ms = f.getAll('m').map(Number).filter(k => k >= 1 && k <= 12), p = +f.get('p'), d = f.get('d') === '' ? 0 : +f.get('d'), c = f.get('c');
    if (!n) throw new Error('Dê um nome à despesa.'); if (!v) throw new Error('Informe o valor estimado.'); if (!ms.length) throw new Error('Marque pelo menos um mês.');
    if (!(Number.isInteger(d) && d >= 0 && d <= 31)) throw new Error('O dia vai de 1 a 31, ou deixe em branco.');
    const dados = { name: n, value: v, months: [...new Set(ms)].sort((a, b) => a - b), parc: Number.isInteger(p) && p >= 1 && p <= 12 ? p : 1, dia: d, cat: s.centers.some(k => k.id === c) ? c : '' };
    if (ufSel) { const uf = f.get('uf'), fin = f.get('fin'); if (A.UFS_IPVA.includes(uf) && fin !== '' && fin != null) dados.placa = { uf, final: +fin }; else if (x) delete x.placa; }
    if (x) { Object.assign(x, dados); app.salvar(); return toast(`${n} atualizada.`); }
    if (a.list.length >= A.MAX_ITENS) throw new Error(`O limite é de ${A.MAX_ITENS} despesas.`);
    const nova = { id: crypto.randomUUID(), ...dados, modelo: m?.id || '', created: hoje(), deps: [], pagos: [], contas: [] };
    a.list.push(nova); aoCriar?.(nova);
    app.salvar(); toast(`${n} incluída no calendário.`);
  } });
}

/* ---------- Partes da tela ---------- */
function modelos(app) {
  const usados = new Set(st(app).list.map(x => x.modelo).filter(Boolean)), livres = A.MODELOS.filter(m => !usados.has(m.id));
  if (!livres.length) return null;
  return h('div', { class: 'pilha j' }, h('p', { class: 'mudo' }, 'Toque num modelo para incluir. Você só precisa conferir o valor e o mês.'),
    h('div', { class: 'anuais-modelos' }, livres.map(m => h('button', { type: 'button', class: 'bt', onclick: () => editar(app, null, m) }, m.nome))));
}
function achados(app) {
  const as = A.achadosNosLancamentos(app.state, hoje()); if (!as.length) return null;
  return folha('Achei nos seus lançamentos', h('p', { class: 'mudo' }, 'Estas despesas apareceram no extrato do último ano e ainda não estão no calendário.'),
    h('ul', { class: 'pilha j' }, as.map(({ m, s }) => h('li', { class: 'linha item-lista' }, h('span', null, h('strong', null, m.nome), h('br'), h('small', { class: 'mudo' }, `${brl(s.total)} em ${s.mesesAchados.map(mesCurto).join(', ')}`)),
      h('button', { class: 'bt empurra', onclick: () => editar(app, null, m) }, 'Incluir')))));
}
/** Topo: quanto guardar por mês e a próxima despesa. O aviso do que vence este mês fica fora do "Ver detalhes". */
function topoAnuais(app, R) {
  const px = R.proxima;
  return [resumoTela({ rotulo: 'Guardar por mês', valor: R.porMes ? brl0(R.porMes) : R.agora ? brl0(R.agora) : 'Em dia', tom: !R.porMes && !R.agora ? 'pos' : null,
    frase: [R.porMes ? 'Para as despesas que não vêm todo mês.' : R.agora ? 'Há despesa vencendo este mês sem dinheiro guardado.' : 'As despesas dos próximos meses já estão cobertas pelo que você guardou.',
      px && `Próxima: ${px.x.name}, ${brl(px.p.proxima.value)} em ${mesTxt(px.p.proxima.ym)}. Guardado: ${brl(px.p.tem)}.`].filter(Boolean).join(' '),
    acoes: px ? [[`Guardar em ${px.x.name}`, () => movimento(app, px.x), 'pri']] : [] }),
    R.agora > 0 && h('p', { class: 'nota aviso' }, `${brl(R.agora)} vencem ainda este mês e não estão guardados. Esse valor precisa sair do orçamento deste mês.`)];
}
function resumo(app, R) {
  const a = st(app);
  return folha('Como funciona a conta',
    h('p', { class: 'mudo' }, 'Cada despesa tem a sua ', termo('caixinha', 'caixinha'), ': você guarda um pouco por mês e, quando a conta chega, toca em Pagar com a caixinha. O app lança a saída no mês, tira o valor da caixinha e marca a conta como paga. O valor por mês já entra no Planejamento do mês.'),
    trio([['Total no ano', brl(R.anual)], ['Nas caixinhas', brl(R.guardado)], ['Ritmo tranquilo', `${brl(R.tranquilo)} por mês`]]),
    R.porMes > R.tranquilo && h('p', { class: 'mudo' }, `O valor de agora está acima do ritmo tranquilo porque alguns vencimentos estão perto e ainda falta guardar. Quando todas as despesas estiverem em dia, basta guardar o total do ano dividido por 12: ${brl(R.tranquilo)} por mês.`),
    h('details', null, h('summary', null, 'Como o app calcula'), h('div', { class: 'pilha j' },
      h('p', null, 'Cada despesa é uma pequena ', termo('meta-financeira', 'meta financeira'), ': um valor com data. O app pega o que falta guardar para cada vencimento e divide pelos meses que sobram até lá. O total por mês é a soma de todas.'),
      h('p', null, 'Com parcelas, cada parcela é um vencimento. Com vários meses no ano, vale o vencimento mais apertado.'),
      h('label', { class: 'linha' }, h('input', { type: 'checkbox', checked: a.incluiMes, onchange: e => { a.incluiMes = e.target.checked; app.salvar(); } }),
        h('span', null, 'Contar também o mês do vencimento. Deixe desmarcado para o dinheiro estar pronto antes do mês começar; marque se você recebe antes do dia de pagar.')))));
}
function calendarioFolha(app) {
  const s = app.state, C = A.calendario(st(app).list, mesAtual()), max = Math.max(1, ...C.meses.map(m => m.total));
  const p = C.pesado, nomes = p ? [...new Set(p.itens.map(i => i.name))] : [];
  return folha('Calendário dos próximos 12 meses',
    p && h('p', null, h('strong', null, `${Mai(mesTxt(p.ym))} concentra ${brl0(p.total)}`), `: ${lista(nomes.slice(0, 4))}${nomes.length > 4 ? ` e mais ${nomes.length - 4}` : ''}.`, C.total ? ` São ${brl0(C.total)} nos 12 meses.` : ''),
    h('ol', { class: 'anuais-cal' }, C.meses.map(m => h('li', { class: m === p ? 'pesado' : m.total ? '' : 'vazio-mes' },
      h('span', { class: 'mes' }, mesCurto(m.ym)), h('span', { class: 'trilho' }, m.total > 0 && h('i', { style: { width: Math.max(2, m.total / max * 100) + '%' } })), h('span', { class: 'num' }, m.total ? brl0(m.total) : '—'),
      m.itens.length > 0 && h('small', { class: 'mudo itens' }, m.itens.map(i => `${i.name}${i.de > 1 ? ` ${i.parcela}/${i.de}` : ''}${i.pago ? ' (pago)' : ''}`).join(', '))))),
    tabela(['Mês', 'Vence', 'Despesas'], C.meses.map(m => [mesTxt(m.ym), brl(m.total), m.itens.map(i => `${i.name} ${brl(i.value)}`).join('; ') || '—'])));
}
function cartao(app, x, p) {
  const s = app.state, o = p.proxima, falta = Math.max(0, p.alvo - p.tem), novo = (x.created || hoje()).slice(0, 7) === mesAtual();
  const chip = !o ? h('span', { class: 'chip paga' }, 'Sem vencimento aberto') : o.cobre && p.tem >= p.alvo ? h('span', { class: 'chip paga' }, 'Guardado') : p.atraso && !novo ? h('span', { class: 'chip hoje' }, 'Abaixo do ritmo') : h('span', { class: 'chip' }, `vence em ${mesCurto(o.ym)}`);
  const conta = o && contaLigada(app, x, o.ym), centro = nomeCentro(s, x.cat);
  return h('li', { class: 'anuais-item', id: 'anual-' + x.id },
    h('div', { class: 'linha' }, h('h3', null, x.name), chip),
    h('div', { class: 'caixinha-saldo' }, h('span', { class: 'mudo peq' }, nomeCaixinha(x)), h('strong', { class: 'num' }, brl(p.tem)), h('span', { class: 'mudo peq' }, p.tem ? 'guardados' : 'ainda vazia')),
    h('p', { class: 'mudo' }, comoVem(x), centro && ` Centro: ${centro}.`),
    o && [barra(p.pct, p.tem >= p.alvo ? 'ok' : ''),
      h('p', null, `Guardado ${brl(p.tem)} de ${brl(p.alvo)}${p.ciclo.length > 1 ? ` (as ${p.ciclo.length} parcelas que faltam)` : ''}.`, falta ? ` Faltam ${brl(falta)}.` : ''),
      p.agora > 0 ? h('p', { class: 'nota aviso' }, `Vence este mês${o.de > 1 ? ` (parcela ${o.parcela} de ${o.de})` : ''} e faltam ${brl(p.agora)} guardados.`) :
        p.porMes > 0 && h('p', null, 'Guarde ', h('strong', null, `${brl(p.porMes)} por mês`), ` até ${mesTxt(A.somaMes(o.ym, st(app).incluiMes ? 0 : -1))} para ter o dinheiro quando vencer${o.de > 1 ? ` a parcela ${o.parcela} de ${o.de}` : ''}, em ${mesTxt(o.ym)}.`),
      p.atraso > 0 && !novo && h('p', { class: 'mudo peq' }, `No ritmo tranquilo (${brl(p.tranquilo)} por mês), você já teria ${brl(p.esperado)}. A diferença de ${brl(p.atraso)} é o que deixou o valor por mês mais alto.`),
      conta && h('p', { class: 'mudo peq' }, `Conta a vencer criada para ${dia(conta.date)}.`)],
    h('div', { class: 'linha' },
      o && h('button', { class: 'bt pri', onclick: () => movimento(app, x) }, 'Guardar'),
      p.tem > 0 && h('button', { class: 'bt', onclick: () => movimento(app, x, true) }, 'Retirar'),
      o && h('button', { class: 'bt' + (p.tem > 0 && (p.agora > 0 || A.mesesEntre(mesAtual(), o.ym) <= 0) ? ' pri' : ''), onclick: () => pagarComCaixinha(app, x, o) }, 'Pagar com a caixinha'),
      o && h('button', { class: 'bt', title: 'Marca como pago sem criar lançamento, para quando o pagamento já veio pelo extrato', onclick: () => pagar(app, x, o) }, `Paguei ${mesCurto(o.ym)}`),
      o && h('button', { class: 'bt', onclick: () => criarConta(app, x, p) }, 'Criar conta a vencer'),
      h('button', { class: 'bt txt', 'aria-label': `Editar ${x.name}`, onclick: () => editar(app, x) }, 'Editar'),
      h('button', { class: 'bt txt perigo', 'aria-label': `Excluir ${x.name}`, onclick: async () => {
        if (!await confirmar(`Excluir ${x.name}`, 'A despesa sai do calendário, com o que você registrou como guardado. As contas a vencer criadas a partir dela continuam em Contas a vencer.', 'Excluir')) return;
        const a = st(app), i = a.list.indexOf(x); if (i < 0) return; a.list.splice(i, 1); app.salvar();
        toast(`${x.name} excluída.`, false, { rotulo: 'Desfazer', fn: () => { a.list.splice(Math.min(i, a.list.length), 0, x); app.salvar(); } });
      } }, 'Excluir')),
    historico(app, x));
}
function historico(app, x) {
  const pagos = x.pagos.filter(m => m >= A.somaMes(mesAtual(), -12)).reverse();
  if (!x.deps.length && !pagos.length) return null;
  const desfazPago = ym => { const ds = x.deps.filter(d => d.ref === ym); x.pagos = x.pagos.filter(m => m !== ym); x.deps = x.deps.filter(d => d.ref !== ym); app.salvar();
    toast(`Pagamento de ${mesCurto(ym)} desfeito.`, false, { rotulo: 'Desfazer', fn: () => { x.pagos = [...new Set([...x.pagos, ym])].sort(); ds.forEach(d => poe(x, d)); app.salvar(); } }); };
  return h('details', null, h('summary', null, `Histórico (${x.deps.length + pagos.length})`),
    pagos.length > 0 && h('ul', { class: 'pilha j anuais-hist' }, pagos.map(ym => h('li', { class: 'linha' }, h('span', null, `Vencimento de ${mesCurto(ym)} pago`),
      h('button', { class: 'bt txt empurra', 'aria-label': `Desfazer o pagamento de ${mesCurto(ym)}`, onclick: () => desfazPago(ym) }, 'Desfazer')))),
    h('ul', { class: 'pilha j anuais-hist' }, [...x.deps].reverse().slice(0, 30).map(d => h('li', { class: 'linha' }, h('span', null, dia(d.date)), h('span', { class: 'num ' + (d.value > 0 ? 'pos' : '') }, (d.value > 0 ? '+' : '−') + brl(Math.abs(d.value))),
      d.ref && h('small', { class: 'mudo' }, `pagamento de ${mesCurto(d.ref)}`),
      h('button', { class: 'bt txt empurra', 'aria-label': `Desfazer ${brl(Math.abs(d.value))} de ${dia(d.date)}`, onclick: () => {
        const tirou = tira(x, d.id), pagos = x.pagos; if (d.ref) x.pagos = x.pagos.filter(m => m !== d.ref); app.salvar();
        if (tirou) toast(d.ref ? 'Pagamento desfeito: o valor voltou para o guardado.' : 'Registro removido.', false, { rotulo: 'Desfazer', fn: () => { poe(x, tirou); x.pagos = pagos; app.salvar(); } });
      } }, 'Desfazer')))));
}
const decimoTerceiro = () => folha('O 13º salário ajuda',
  h('p', null, 'Quem tem carteira assinada recebe o 13º em duas parcelas: a primeira até 30 de novembro e a segunda até 20 de dezembro. Ele chega bem antes de janeiro, o mês em que costumam se juntar IPVA, IPTU, matrícula e material escolar.'),
  h('p', null, 'Se for usar o 13º para essas despesas, registre com o botão Guardar em cada uma o quanto vai separar. Assim o calendário mostra o que ainda falta.'),
  h('p', { class: 'mudo' }, 'Despesas do ano não são emergência: você sabe que vão chegar. Guardar para elas à parte evita gastar a ', termo('reserva-emergencia', 'reserva de emergência'), ', que deve ficar para os imprevistos de verdade.'));

/** Caixinha, reserva ou cofrinho? A diferença em poucas palavras. */
export const diferencaGuardados = () => h('dl', { class: 'diferenca' },
  h('div', null, h('dt', null, termo('reserva-emergencia', 'Reserva de emergência')), h('dd', null, 'Para o que ninguém espera: perder a renda, um problema de saúde, o carro quebrar. Fica parada, pronta para o dia ruim.')),
  h('div', null, h('dt', null, termo('caixinha', 'Caixinhas')), h('dd', null, 'Para contas certas que não vêm todo mês, como IPVA, IPTU e matrícula. Você sabe o valor e a data; guarda um pouco por mês e paga com ela.')),
  h('div', null, h('dt', null, termo('meta-financeira', 'Cofrinhos')), h('dd', null, 'Para sonhos com data: a viagem, o celular novo, a festa. Você escolhe o valor e o prazo, e o app mostra quanto guardar.')),
  h('div', null, h('dt', null, termo('renda-variavel', 'Longo prazo')), h('dd', null, 'Para daqui a anos: investimentos que crescem com o tempo, como ações e fundos imobiliários. Não serve para pagar contas do mês.')));
const qualDiferenca = app => h('details', null, h('summary', null, 'Caixinha, reserva ou cofrinho: qual a diferença?'), h('div', { class: 'pilha j' }, diferencaGuardados(),
  h('p', { class: 'linha mudo peq' }, h('span', null, 'Veja tudo o que você guarda num lugar só em Reserva e metas.'), h('button', { class: 'bt txt', onclick: () => app.ir('metas') }, 'Abrir Reserva e metas'))));

function tela(app, t) {
  const s = app.state, a = st(app), novo = h('button', { class: 'bt pri', onclick: () => editar(app) }, 'Nova despesa');
  const intro = h('p', { class: 'mudo' }, 'São as contas que não vêm todo mês, mas chegam todo ano: IPVA, IPTU, matrícula, seguro, presentes. Quando chegam juntas, apertam o mês. Dividindo o valor pelos meses que faltam, você guarda um pouco por mês e paga sem susto.');
  if (!a.list.length) return [cab(t, novo), h('div', { class: 'pilha' },
    folha(null, h('p', { class: 'frase' }, 'Monte o calendário das despesas do ano.'), intro, h('p', { class: 'mudo' }, 'Cada despesa ganha uma ', termo('caixinha', 'caixinha'), ': o dinheiro que você separa aos poucos para pagá-la quando chegar.'), modelos(app), h('div', { class: 'linha' }, h('button', { class: 'bt', onclick: () => editar(app) }, 'Criar uma despesa do zero'))),
    achados(app), decimoTerceiro())];
  const alvo = app.params.guardar; if (alvo) { delete app.params.guardar; const x = a.list.find(x => x.id === alvo); if (x) setTimeout(() => movimento(app, x), 0); }
  const R = A.resumo(a.list, mesAtual(), a.incluiMes), ordem = [...R.itens].sort((p, q) => (p.p.proxima?.ym || '9999').localeCompare(q.p.proxima?.ym || '9999') || q.p.porMes - p.p.porMes);
  return [cab(t, novo), h('div', { class: 'pilha' },
    ...topoAnuais(app, R),
    folha(`Suas despesas (${a.list.length})`, h('ul', { class: 'anuais-lista' }, ordem.slice(0, 5).map(({ x, p }) => cartao(app, x, p))),
      ordem.length > 5 && verDetalhes('anuais-lista', `Ver as outras ${ordem.length - 5} despesas`, h('ul', { class: 'anuais-lista' }, ordem.slice(5).map(({ x, p }) => cartao(app, x, p))))),
    verDetalhes('anuais', 'Ver o calendário, a conta e mais modelos',
      calendarioFolha(app), resumo(app, R), qualDiferenca(app), achados(app),
      a.list.length < A.MAX_ITENS && folha('Incluir mais', intro, modelos(app) || h('p', { class: 'mudo' }, 'Você já usou todos os modelos. Use Nova despesa para incluir outras.')),
      decimoTerceiro()))];
}

export const TELAS = { anuais: ['Despesas do ano', tela] };

/* ---------- Para a tela Reserva e metas: cada despesa do ano é um tipo de meta ---------- */
/** Guardar para uma despesa (a mesma janela do botão Guardar). Devolve false se a despesa não existe. */
export function guardarDespesa(app, id) { const x = st(app)?.list.find(x => x.id === id); if (!x) return false; movimento(app, x); return true; }
/** As despesas como itens da lista única de metas: nome, situação curta, data do próximo vencimento e o cartão de sempre como detalhe. */
export function itensDespesas(app) {
  const a = st(app); if (!a?.list.length) return [];
  return A.resumo(a.list, mesAtual(), a.incluiMes).itens.map(({ x, p }) => { const o = p.proxima;
    return { chave: 'anual-' + x.id, tipo: 'anual', nome: x.name, chip: 'Despesa do ano', feito: !o, pct: o ? p.pct : null,
      data: o ? A.dataVenc(x, o.ym) : '', linha: o ? `Guardado ${brl(p.tem)} de ${brl(p.alvo)} · vence em ${mesTxt(o.ym)}${p.agora > 0 ? `; faltam ${brl(p.agora)} este mês` : p.porMes > 0 ? `; guarde ${brl(p.porMes)} por mês` : ''}.` : 'Sem vencimento em aberto.',
      acao: o && ['Guardar', () => movimento(app, x)], detalhe: () => h('ul', { class: 'anuais-lista' }, cartao(app, x, p)) }; });
}
/** "Nova meta > Despesa do ano": os modelos (IPVA, IPTU, matrícula...) ou uma despesa do zero. aoCriar(despesa) roda antes de salvar. */
export function escolherDespesa(app, aoCriar) {
  const usados = new Set(st(app).list.map(x => x.modelo).filter(Boolean)), livres = A.MODELOS.filter(m => !usados.has(m.id));
  const vai = (e, m) => { e.target.closest('dialog')?.close(); setTimeout(() => editar(app, null, m, aoCriar), 0); };
  return janela('Nova despesa do ano', h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, 'São as contas que não vêm todo mês, mas chegam todo ano. Toque num modelo e confira o valor e o mês, ou crie uma do zero.'),
    livres.length > 0 && h('div', { class: 'anuais-modelos' }, livres.map(m => h('button', { type: 'button', class: 'bt', onclick: e => vai(e, m) }, m.nome)))),
  { ok: 'Criar do zero', onOk: () => { setTimeout(() => editar(app, null, null, aoCriar), 0); } });
}
export const FERR = [['anuais', 'Despesas do ano', 'Calendário de IPVA, IPTU, matrícula e outras contas que vêm uma vez por ano, com quanto guardar por mês para cada uma.']];

/** Aviso 30 dias antes de uma despesa do ano que o guardado não cobre. No máximo dois; mais que isso vira um só. */
export function avisos(app) {
  const a = st(app); if (!a?.list.length) return [];
  const al = A.alertas(a.list, hoje(), a.incluiMes), ir = () => app.ir('metas', { modo: 'anuais' });
  if (!al.length) return [];
  if (al.length > 2) return [[`${plural(al.length, 'despesa do ano vence', 'despesas do ano vencem')} nos próximos 30 dias sem o valor todo guardado. Faltam ${brl(al.reduce((s, x) => s + Math.max(0, x.p.proxima.acumulado - x.p.tem), 0))}.`, 'Ver despesas do ano', ir]];
  return al.map(({ x, p, data }) => { const o = p.proxima, quando = x.dia ? `em ${dia(data)}` : `em ${mesTxt(o.ym)}`;
    return [`${o.de > 1 ? `A parcela ${o.parcela} de ${o.de} de ${x.name} (${brl0(o.value)})` : `${x.name} de ${brl0(o.value)}`} vence ${quando}; você guardou ${brl0(p.tem)}.`, 'Ver despesas do ano', ir]; });
}

/** Bloco da Visão geral: quanto guardar por mês e a próxima despesa. */
export function blocoVisao(app) {
  const a = st(app); if (!a?.list.length) return null;
  const R = A.resumo(a.list, mesAtual(), a.incluiMes), px = R.proxima;
  return h('section', { class: 'folha pilha' }, h('h2', null, 'Despesas do ano'),
    h('p', null, h('strong', null, R.porMes ? `Guarde ${brl0(R.porMes)} por mês` : 'Os próximos vencimentos estão cobertos'), R.porMes ? ' para as despesas que não vêm todo mês.' : '.'),
    px && h('p', { class: 'mudo' }, `Próxima: ${px.x.name}, ${brl(px.p.proxima.value)} em ${mesTxt(px.p.proxima.ym)}. Guardado: ${brl(px.p.tem)}.`),
    h('div', null, h('button', { class: 'bt', onclick: () => app.ir('metas', { modo: 'anuais' }) }, 'Abrir despesas do ano')));
}
