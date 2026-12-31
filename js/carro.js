// Tela "Diário do carro": veículos, abastecimentos e consumo, manutenções e documentos com lembrete, e o custo de ter o veículo.
import { h, svg, brl, brl0, dec, pct, dia, plural, toast, campo, janela, vibra, tabela, barras, resumoTela, verDetalhes } from './ui.js';
import { termo } from './glossario.js';
import * as C from './carro-calc.js';
import * as D from './duplicados-calc.js';

const cab = (t, ...a) => h('div', { class: 'cab' }, h('h1', null, t), a.some(Boolean) && h('div', { class: 'acoes' }, a.filter(Boolean)));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const trio = itens => h('dl', { class: 'trio' }, itens.filter(Boolean).map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b))));
const reais = c => c ? (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
const preco = n => 'R$ ' + n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 3 });
const porKm = c => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const km = n => n.toLocaleString('pt-BR') + ' km';
const qtd = (n, comb) => `${dec(n, 2)} ${C.unidadeNome(comb, n === 1 ? 1 : 2)}`;
const kml = (n, comb) => `${dec(n, 1)} ${C.consumoUn(comb)}`;
const hoje = () => C.hojeLocal(), mesAtual = () => hoje().slice(0, 7);
const st = app => (app.state.carro ||= C.normaliza({}).carro);
const veicAtual = app => { const c = st(app); return c.veiculos.find(v => v.id === app.params.veic) || c.veiculos[0]; };
const ir = (app, v, aba) => app.ir('carro', { veic: v?.id, aba });
const artigo = v => v.tipo === 'moto' ? 'a' : 'o';
const centrosDe = s => new Set(s.centers.map(c => c.id));
const doVeic = (l, v) => l.filter(x => x.veic === v.id);
const S = (v, n) => String(v ?? '').trim().slice(0, n);

/* ---------- Lançamento de saída (com a barreira de duplicados) ---------- */
/** Parte do formulário que lança a saída. `ler()` devolve { date, total, desc, centro } ou null enquanto faltar dado. */
function secaoLancar(app, ler, marcado = st(app).conf.lancar) {
  const s = app.state, c = st(app), contas = ['Manual', ...new Set(s.accounts.map(a => a.name).filter(n => n && n !== 'Manual'))];
  const marca = h('input', { type: 'checkbox', name: 'lancar', checked: marcado });
  const conta = h('select', { name: 'conta', value: contas.includes(c.conf.conta) ? c.conf.conta : 'Manual' }, contas.map(n => h('option', { value: n }, n)));
  const centro = h('select', { name: 'centro', value: 'transporte' }, s.centers.map(x => h('option', { value: x.id }, x.name)));
  const detalhes = h('div', { class: 'grade' }, campo('Conta', conta, 'Onde o dinheiro saiu.'), campo('Centro de custo', centro));
  const dup = h('div', { class: 'pilha j', 'aria-live': 'polite' });
  let mexeu = false; centro.addEventListener('change', () => { mexeu = true; });
  const atualiza = () => {
    const n = ler(); detalhes.hidden = !marca.checked;
    if (n?.centro && !mexeu) centro.value = n.centro;
    let ach = [];
    if (marca.checked && n) try { ach = D.procuraParecidos(s, { date: n.date, amount: -n.total, desc: n.desc, account: conta.value, manual: true, src: 'manual' }).slice(0, 3); } catch {}
    const igual = p => p.nivel === 'certo' || p.tx.amount === -n.total;
    dup.replaceChildren(...(ach.length ? [h('p', { class: 'nota aviso' }, 'Parece que este gasto já está nos lançamentos. Lançar de novo duplicaria a saída.'),
      h('div', { class: 'opcoes' }, ach.map((p, i) => h('label', null, h('input', { type: 'radio', name: 'ja', value: p.tx.id, checked: i === 0 && igual(p) }),
        h('span', null, h('strong', null, `Ligar ao que já existe: ${dia(p.tx.date)} ${p.tx.desc}`), h('br'), h('small', { class: 'mudo' }, `${brl(-p.tx.amount)}, ${p.tx.account}. ${D.NIVEIS[p.nivel]}: ${p.motivos.slice(0, 2).join(', ')}.`)))),
      h('label', null, h('input', { type: 'radio', name: 'ja', value: '', checked: !igual(ach[0]) }), h('span', null, h('strong', null, 'Criar um lançamento novo mesmo assim'), h('br'), h('small', { class: 'mudo' }, 'Use se for outro gasto.'))))] : []));
  };
  for (const el of [marca, conta]) el.addEventListener('change', atualiza);
  return { atualiza, el: h('fieldset', { class: 'car-lancar' }, h('legend', null, 'Lançamento de saída'),
    h('label', { class: 'marca-linha' }, marca, h('span', null, 'Lançar também como saída nos lançamentos do mês, para entrar no orçamento sem digitar de novo.')), detalhes, dup) };
}
/** Cria o lançamento ou liga a um que já existe. Só mexe no estado depois de validar. Devolve o lançamento criado (para desfazer). */
function lanca(app, rec, f, n, novo = true) {
  if (!f.has('conta')) return null; // o formulário não tinha a parte de lançar
  const s = app.state, c = st(app), lancar = f.has('lancar'), conta = String(f.get('conta') || 'Manual'), ja = String(f.get('ja') || '');
  if (novo) c.conf.lancar = lancar; if (!lancar || rec.tx || !n.total) return null;
  c.conf.conta = conta;
  if (ja) { if (!s.tx.some(t => t.id === ja)) throw new Error('O lançamento escolhido não existe mais.'); rec.tx = ja; rec.criouTx = false; return null; }
  const t = C.novoLancamento({ id: crypto.randomUUID(), date: n.date, total: n.total, desc: n.desc, cat: String(f.get('centro') || ''), conta, centros: centrosDe(s) });
  s.tx.push(t); rec.tx = t.id; rec.criouTx = true; return t;
}
/** Ao editar, o lançamento que o próprio diário criou acompanha a data e o valor. */
function sincroniza(app, rec, valor) {
  if (!rec.criouTx || !rec.tx) return false;
  const t = app.state.tx.find(x => x.id === rec.tx); if (!t || !valor) return false;
  const mudou = t.date !== rec.date || t.amount !== -valor; t.date = rec.date; t.amount = -valor; return mudou;
}
const txDe = (app, rec) => rec.tx ? app.state.tx.find(t => t.id === rec.tx) : null;
const ligadoTxt = (app, rec) => { const t = txDe(app, rec); return t ? `Ligado ao lançamento de ${dia(t.date)}: ${t.desc}, ${brl(-t.amount)}.` : ''; };

/** Exclui um abastecimento ou manutenção; o lançamento criado pelo diário pode sair junto. */
async function excluir(app, lista, rec, titulo) {
  const s = app.state, t = txDe(app, rec), nosso = t && rec.criouTx;
  const ok = await janela(titulo, h('div', { class: 'pilha' }, h('p', null, 'O registro sai do diário.'),
    nosso ? h('label', { class: 'marca-linha' }, h('input', { type: 'checkbox', name: 'tx', checked: true }), h('span', null, `Apagar também o lançamento de saída que o diário criou (${dia(t.date)}, ${brl(-t.amount)}).`))
      : t && h('p', { class: 'mudo' }, 'O lançamento ligado a ele continua em Lançamentos.')),
  { ok: 'Excluir', perigo: true, onOk: f => {
    const i = lista.indexOf(rec); if (i < 0) return; lista.splice(i, 1);
    const tiraTx = nosso && f.has('tx'); if (tiraTx) s.tx = s.tx.filter(x => x !== t);
    app.salvar(); toast(tiraTx ? 'Registro e lançamento excluídos.' : 'Registro excluído.', false, { rotulo: 'Desfazer', fn: () => { lista.splice(Math.min(i, lista.length), 0, rec); if (tiraTx) s.tx.push(t); app.salvar(); toast('Desfeito.'); } });
  } });
  return ok;
}

/* ---------- Veículo ---------- */
function veiculo(app, v) {
  const c = st(app), base = v || { nome: '', tipo: 'carro', placa: '', comb: 'flex', km: 0, valor: 0, deprec: 10 };
  const sel = (name, op, val) => h('select', { name, value: val }, Object.entries(op).map(([k, n]) => h('option', { value: k }, n)));
  const apagar = v && h('button', { type: 'button', class: 'bt txt perigo', onclick: async e => {
    const n = doVeic(c.abast, v).length + doVeic(c.manut, v).length; e.target.closest('dialog').close();
    await janela(`Excluir ${v.nome}`, h('p', null, n ? `Saem do diário o veículo e ${plural(n, 'registro', 'registros')} dele. Os lançamentos de saída continuam em Lançamentos.` : 'O veículo sai do diário.'), { ok: 'Excluir', perigo: true, onOk: () => {
      const antes = { veiculos: [...c.veiculos], abast: [...c.abast], manut: [...c.manut] };
      c.veiculos = c.veiculos.filter(x => x !== v); c.abast = c.abast.filter(a => a.veic !== v.id); c.manut = c.manut.filter(m => m.veic !== v.id);
      app.params.veic = ''; app.salvar(); toast(`${v.nome} excluído.`, false, { rotulo: 'Desfazer', fn: () => { Object.assign(c, antes); app.salvar(); } });
    } });
  } }, 'Excluir veículo');
  return janela(v ? `Editar ${v.nome}` : 'Novo veículo', h('div', { class: 'pilha' },
    campo('Nome', h('input', { name: 'nome', required: true, maxlength: 40, value: base.nome, placeholder: 'Ex.: Gol prata, Moto do trabalho' })),
    h('div', { class: 'grade' }, campo('Tipo', sel('tipo', C.TIPOS_VEIC, base.tipo)), campo('Combustível', sel('comb', C.COMBUSTIVEIS, base.comb)),
      campo('Placa (opcional)', h('input', { name: 'placa', maxlength: 8, value: base.placa, autocapitalize: 'characters', placeholder: 'ABC1D23' })),
      campo('Km atual (opcional)', h('input', { name: 'km', inputmode: 'numeric', value: base.km ? String(base.km) : '', placeholder: 'Ex.: 45300' }), 'O que o painel marca hoje. Os abastecimentos atualizam sozinhos.')),
    h('fieldset', null, h('legend', null, 'Perda de valor (opcional)'), h('p', { class: 'mudo peq' }, 'Para incluir a ', termo('depreciacao', 'depreciação'), ' no custo de ter o veículo. Consulte o valor de venda de hoje numa tabela de preços de usados.'),
      h('div', { class: 'grade' }, campo('Valor de venda hoje', h('input', { name: 'valor', inputmode: 'decimal', value: reais(base.valor), placeholder: '0,00' })),
        campo('Perde por ano (%)', h('input', { name: 'deprec', inputmode: 'decimal', value: dec(base.deprec, 2) }), 'Carros costumam perder entre 5% e 15% do valor por ano.'))),
    apagar),
  { ok: v ? 'Salvar' : 'Cadastrar', onOk: f => {
    const nome = S(f.get('nome'), 40), kmv = f.get('km') ? C.numero(f.get('km'), true) : 0, valor = f.get('valor') ? C.numero(f.get('valor')) : 0, dep = C.numero(f.get('deprec') || '0');
    if (!nome) throw new Error('Dê um nome ao veículo.');
    if (kmv == null || kmv > 2e6) throw new Error('Km atual: use só números, como 45300.');
    if (valor == null || valor > 1e9) throw new Error('Valor de venda: informe como 45.000,00.');
    if (dep == null || dep > 100) throw new Error('A perda por ano vai de 0 a 100%.');
    const placa = S(f.get('placa'), 10).toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (placa && !/^[A-Z0-9]{5,8}$/.test(placa)) throw new Error('Confira a placa, como ABC1D23, ou deixe em branco.');
    const dados = { nome, tipo: C.TIPOS_VEIC[f.get('tipo')] ? f.get('tipo') : 'carro', placa, comb: C.COMBUSTIVEIS[f.get('comb')] ? f.get('comb') : 'flex', km: Math.round(kmv), valor: Math.round(valor * 100), deprec: Math.round(dep * 100) / 100 };
    if (v) { Object.assign(v, dados); app.salvar(); return toast(`${nome} atualizado.`); }
    if (c.veiculos.length >= C.MAX_VEIC) throw new Error(`O limite é de ${C.MAX_VEIC} veículos.`);
    const novo = { id: crypto.randomUUID(), ...dados }; c.veiculos.push(novo); app.params.veic = novo.id; app.salvar(); toast(`${nome} cadastrado. Agora anote o próximo abastecimento.`);
  } });
}

/* ---------- Abastecimento ---------- */
/** Novo abastecimento, edição (`a`) ou vínculo a um lançamento que já existe (`tx`). */
function abastecer(app, v, a, tx) {
  const s = app.state, c = st(app), combs = C.combsDe(v.comb), meus = doVeic(c.abast, v).sort((x, y) => x.date.localeCompare(y.date) || x.km - y.km), ult = meus.filter(x => x !== a).at(-1);
  const data = h('input', { type: 'date', name: 'd', required: true, max: hoje(), value: a?.date || tx?.date || hoje(), readonly: !!tx });
  const kmIn = h('input', { name: 'km', required: true, inputmode: 'numeric', autocomplete: 'off', value: a?.km ? String(a.km) : '', placeholder: ult ? `Último: ${ult.km.toLocaleString('pt-BR')}` : 'Ex.: 45300' });
  const comb = combs.length > 1 && h('select', { name: 'comb', value: a?.comb || ult?.comb || combs[0] }, combs.map(k => h('option', { value: k }, C.COMBUSTIVEIS[k])));
  const un = C.unidadeNome(v.comb), litros = h('input', { name: 'l', inputmode: 'decimal', autocomplete: 'off', value: a ? dec(a.litros, 3) : '', placeholder: '0,000' });
  const precoIn = h('input', { name: 'p', inputmode: 'decimal', autocomplete: 'off', value: a ? dec(C.precoLitro(a), 3) : '', placeholder: '0,000' });
  const total = h('input', { name: 't', inputmode: 'decimal', autocomplete: 'off', value: a ? reais(a.total) : tx ? reais(-tx.amount) : '', placeholder: '0,00', readonly: !!tx });
  const postos = [...new Set(c.abast.map(x => x.posto).filter(Boolean))].slice(-20);
  const posto = h('input', { name: 'posto', maxlength: 60, value: a?.posto || '', list: 'car-postos', placeholder: 'Ex.: Posto da avenida' });
  const info = h('p', { class: 'mudo peq', 'aria-live': 'polite' });
  const valores = () => C.completaAbast({ litros: C.numero(litros.value), preco: C.numero(precoIn.value), total: Math.round((C.numero(total.value) || 0) * 100) });
  const sec = tx || a?.tx ? null : secaoLancar(app, () => { const r = valores(); return r && C.dataOk(data.value) ? { date: data.value, total: r.total, desc: C.descAbast(v, { posto: posto.value.trim() }), centro: C.centroSugerido('combustivel', centrosDe(s)) } : null; }, a ? false : undefined);
  const atualiza = () => { const r = valores(); info.textContent = r ? `${qtd(r.litros, v.comb)} a ${preco(r.preco)} por ${C.unidadeNome(v.comb, 1)}: ${brl(r.total)}.` : `Preencha dois destes três: ${un}, preço por ${C.unidadeNome(v.comb, 1)} e total. O app calcula o terceiro.`; sec?.atualiza(); };
  for (const el of [litros, precoIn, total, data, posto]) el.addEventListener('input', atualiza);
  atualiza();
  return janela(a ? 'Editar abastecimento' : tx ? 'Ligar lançamento a um abastecimento' : `Abastecer ${v.nome}`, h('div', { class: 'pilha' },
    tx && h('p', { class: 'nota' }, `Lançamento de ${dia(tx.date)}: ${tx.desc}, ${brl(-tx.amount)}. Falta só o km e a quantidade; nenhum lançamento novo é criado.`),
    a?.tx && h('p', { class: 'mudo peq' }, ligadoTxt(app, a), a.criouTx ? ' A data e o valor dele acompanham esta edição.' : ''),
    h('div', { class: 'grade' }, campo('Data', data), campo('Km do hodômetro', kmIn, 'O número que o painel mostra na hora de abastecer.'), comb && campo('Combustível', comb)),
    h('div', { class: 'grade' }, campo(un === 'litros' ? 'Litros' : un, litros), campo(`Preço por ${C.unidadeNome(v.comb, 1)}`, precoIn), campo('Total pago', total)), info,
    h('label', { class: 'marca-linha' }, h('input', { type: 'checkbox', name: 'cheio', checked: a ? a.cheio : true }), h('span', null, h('strong', null, 'Enchi o tanque'), h('br'), h('small', { class: 'mudo' }, 'O consumo é medido de um tanque cheio até o próximo. Desmarque quando colocar só uma parte; ela entra na conta do próximo cheio.'))),
    campo('Posto (opcional)', posto), h('datalist', { id: 'car-postos' }, postos.map(p => h('option', { value: p }))), sec?.el),
  { ok: a ? 'Salvar' : tx ? 'Ligar' : 'Anotar', onOk: f => {
    const d = f.get('d'), k = C.numero(f.get('km'), true), r = valores();
    if (!C.dataOk(d)) throw new Error('Informe a data.'); if (d > hoje()) throw new Error('A data não pode ser depois de hoje.');
    if (!k || k > 2e6) throw new Error('Informe o km do hodômetro, só com números, como 45300.');
    if (!r) throw new Error(`Informe dois destes: ${un}, preço por ${C.unidadeNome(v.comb, 1)} e total.`);
    if (r.litros > 2000 || r.total > 1e9) throw new Error('Confira a quantidade e o valor.');
    const antes = meus.filter(x => x !== a && x.date < d).at(-1), depois = meus.find(x => x !== a && x.date > d);
    if (antes && k <= antes.km) throw new Error(`Em ${dia(antes.date)} o hodômetro já marcava ${km(antes.km)}. Confira o km.`);
    if (depois && k >= depois.km) throw new Error(`Em ${dia(depois.date)} o hodômetro marcava ${km(depois.km)}, menos que isso. Confira o km ou a data.`);
    if (!a && c.abast.length >= C.MAX_ABAST) throw new Error('O diário chegou ao limite de abastecimentos. Exclua alguns antigos.');
    if (tx && !s.tx.some(t => t.id === tx.id)) throw new Error('O lançamento não existe mais.');
    const rec = a || { id: crypto.randomUUID(), veic: v.id, tx: '', criouTx: false };
    const dados = { date: d, km: Math.round(k), litros: r.litros, total: tx ? -tx.amount : r.total, cheio: f.has('cheio'), comb: combs.includes(f.get('comb')) ? f.get('comb') : combs[0], posto: S(f.get('posto'), 60) };
    const criado = tx ? null : lanca(app, rec, f, { date: d, total: dados.total, desc: C.descAbast(v, dados) }, !a);
    if (tx) { rec.tx = tx.id; rec.criouTx = false; }
    Object.assign(rec, dados); const sinc = a ? sincroniza(app, rec, rec.total) : false;
    if (!a) { c.abast.push(rec); c.abast.sort((x, y) => x.date.localeCompare(y.date) || x.km - y.km); }
    app.salvar(); vibra();
    const t = C.trechos(c.abast, v.id).find(x => x.ate === rec), msg = t ? `Consumo desde o tanque cheio anterior: ${kml(t.kml, v.comb)}.` : rec.cheio ? 'Anotado. O consumo aparece a partir do próximo tanque cheio.' : 'Anotado. Como foi só uma parte, o consumo sai no próximo tanque cheio.';
    if (a) return toast(`Abastecimento atualizado.${sinc ? ' O lançamento ligado também.' : ''} ${t ? msg : ''}`.trim());
    toast(`${msg}${criado ? ' A saída entrou nos lançamentos.' : rec.tx ? ' Ligado ao lançamento que já existia.' : ''}`, false, { rotulo: 'Desfazer', fn: () => { c.abast = c.abast.filter(x => x !== rec); if (criado) s.tx = s.tx.filter(x => x !== criado); app.salvar(); toast('Desfeito.'); } });
  } });
}

/* ---------- Manutenção e documentos ---------- */
function manutencao(app, v, m, tipo0 = 'oleo', base = {}) {
  const s = app.state, c = st(app), b = m || { tipo: tipo0, nome: '', date: hoje(), km: 0, valor: 0, cadaKm: C.TIPOS[tipo0][2], cadaMeses: C.TIPOS[tipo0][3], proxKm: 0, proxData: '', nota: '', ...base };
  const atual = C.kmAtual(c, v.id), int = n => n ? String(n) : '';
  const tipo = h('select', { name: 'tipo', value: b.tipo }, Object.entries(C.TIPOS).map(([k, t]) => h('option', { value: k }, t[0])));
  const nome = h('input', { name: 'nome', maxlength: 60, value: b.nome, placeholder: 'Ex.: filtro de ar, alinhamento' });
  const data = h('input', { type: 'date', name: 'd', required: true, value: b.date }), kmIn = h('input', { name: 'km', inputmode: 'numeric', value: int(b.km), placeholder: atual ? `Hoje: ${atual.toLocaleString('pt-BR')}` : 'Ex.: 45300' });
  const valor = h('input', { name: 'v', inputmode: 'decimal', value: reais(b.valor), placeholder: '0,00' });
  const cadaKm = h('input', { name: 'ck', inputmode: 'numeric', value: int(b.cadaKm), placeholder: 'Ex.: 10000' }), cadaMeses = h('input', { name: 'cm', inputmode: 'numeric', value: int(b.cadaMeses), placeholder: 'Ex.: 12' });
  const proxData = h('input', { type: 'date', name: 'pd', value: b.proxData }), proxKm = h('input', { name: 'pk', inputmode: 'numeric', value: int(b.proxKm) });
  const doc = h('p', { class: 'mudo peq', 'aria-live': 'polite' });
  let mexeu = !!m; for (const el of [cadaKm, cadaMeses]) el.addEventListener('input', () => { mexeu = true; });
  const sec = m?.tx ? null : secaoLancar(app, () => { const val = Math.round((C.numero(valor.value) || 0) * 100); return val > 0 && C.dataOk(data.value) ? { date: data.value, total: val, desc: C.descManut(v, { tipo: tipo.value, nome: nome.value.trim() }), centro: C.centroSugerido(tipo.value, centrosDe(s)) } : null; }, m ? false : undefined);
  const muda = () => {
    const t = C.TIPOS[tipo.value]; if (!mexeu) { cadaKm.value = int(t[2]); cadaMeses.value = int(t[3]); }
    nome.placeholder = tipo.value === 'outro' ? 'Ex.: filtro de ar, alinhamento' : tipo.value === 'multa' ? 'Ex.: velocidade, estacionamento' : 'Opcional';
    doc.textContent = C.DOCUMENTOS.has(tipo.value) ? `Para guardar um pouco por mês para ${{ seguro: 'o seguro', ipva: 'o IPVA', licenciamento: 'o licenciamento' }[tipo.value]}, use também Despesas do ano (botão na aba Manutenção).` : tipo.value === 'multa' ? 'Para lembrar de pagar, ponha o vencimento em "Ou numa data exata".' : '';
    sec?.atualiza();
  };
  tipo.addEventListener('change', muda); for (const el of [valor, data, nome]) el.addEventListener('input', () => sec?.atualiza());
  muda();
  return janela(m ? `Editar ${C.nomeManut(m)}` : 'Manutenção ou documento', h('div', { class: 'pilha' },
    m?.tx && h('p', { class: 'mudo peq' }, ligadoTxt(app, m), m.criouTx ? ' A data e o valor dele acompanham esta edição.' : ''),
    h('div', { class: 'grade' }, campo('O que foi', tipo), campo('Descrição', nome)), doc,
    h('div', { class: 'grade' }, campo('Data', data), campo('Km (opcional)', kmIn, 'Necessário para lembrar por km.'), campo('Valor (opcional)', valor)),
    h('fieldset', null, h('legend', null, 'Lembrar da próxima vez'), h('p', { class: 'mudo peq' }, 'O que vier primeiro. Os valores sugeridos são comuns, mas o manual do seu veículo manda. Deixe em branco para não lembrar.'),
      h('div', { class: 'grade' }, campo('A cada (km)', cadaKm), campo('Ou a cada (meses)', cadaMeses)),
      h('details', null, h('summary', null, 'Ou numa data ou km exatos'), h('div', { class: 'grade' }, campo('Na data', proxData, 'Como o vencimento do licenciamento ou de uma multa.'), campo('No km', proxKm)))),
    campo('Anotação (opcional)', h('input', { name: 'nota', maxlength: 200, value: b.nota, placeholder: 'Ex.: oficina, marca do óleo' })), sec?.el),
  { ok: m ? 'Salvar' : 'Anotar', onOk: f => {
    const tp = C.TIPOS[f.get('tipo')] ? f.get('tipo') : 'outro', nm = S(f.get('nome'), 60), d = f.get('d');
    const n = (k, inteiro, rot) => { const x = f.get(k) ? C.numero(f.get(k), inteiro) : 0; if (x == null) throw new Error(`${rot}: use só números.`); return x; };
    const kmv = Math.round(n('km', true, 'Km')), val = Math.round(n('v', false, 'Valor') * 100), ck = Math.round(n('ck', true, 'A cada km')), cm = Math.round(n('cm', true, 'A cada meses')), pk = Math.round(n('pk', true, 'No km'));
    if (tp === 'outro' && !nm) throw new Error('Descreva a manutenção.');
    if (!C.dataOk(d)) throw new Error('Informe a data.');
    if (kmv > 2e6 || pk > 2e6 || ck > 200000 || cm > 120 || val > 1e9) throw new Error('Confira os números: algum ficou grande demais.');
    if (ck && !kmv) throw new Error('Para lembrar por km, informe o km em que o serviço foi feito.');
    const pd = f.get('pd') || ''; if (pd && !C.dataOk(pd)) throw new Error('Confira a data do lembrete.');
    if (!m && c.manut.length >= C.MAX_MANUT) throw new Error('O diário chegou ao limite de manutenções. Exclua algumas antigas.');
    const rec = m || { id: crypto.randomUUID(), veic: v.id, tx: '', criouTx: false, semLembrete: false };
    const dados = { tipo: tp, nome: nm, date: d, km: kmv, valor: val, cadaKm: ck, cadaMeses: cm, proxKm: pk, proxData: pd, nota: S(f.get('nota'), 200) };
    const criado = lanca(app, rec, f, { date: d, total: val, desc: C.descManut(v, dados) }, !m);
    Object.assign(rec, dados); if (ck || cm || pk || pd) rec.semLembrete = false;
    const sinc = m ? sincroniza(app, rec, val) : false;
    if (!m) { c.manut.push(rec); c.manut.sort((x, y) => x.date.localeCompare(y.date)); }
    app.salvar(); vibra();
    const p = C.proximo(rec), prox = [p.km && `no km ${p.km.toLocaleString('pt-BR')}`, p.data && `em ${dia(p.data)}`].filter(Boolean).join(' ou ');
    if (m) return toast(`${C.nomeManut(rec)} atualizado.${sinc ? ' O lançamento ligado também.' : ''}`);
    toast(`${C.nomeManut(rec)} anotado.${prox ? ` Vou lembrar ${prox}.` : ''}${criado ? ' A saída entrou nos lançamentos.' : rec.tx ? ' Ligado ao lançamento que já existia.' : ''}`, false, { rotulo: 'Desfazer', fn: () => { c.manut = c.manut.filter(x => x !== rec); if (criado) s.tx = s.tx.filter(x => x !== criado); app.salvar(); toast('Desfeito.'); } });
  } });
}

/* ---------- Lembretes ---------- */
function textoLembrete(l) {
  const p = [];
  if (l.faltaKm != null) p.push(l.faltaKm > 0 ? `faltam ${km(l.faltaKm)} (no km ${l.proxKm.toLocaleString('pt-BR')})` : `passou ${km(-l.faltaKm)} do km ${l.proxKm.toLocaleString('pt-BR')}`);
  if (l.proxData) p.push(l.faltaDias > 0 ? `vence em ${dia(l.proxData)}, daqui a ${plural(l.faltaDias, 'dia', 'dias')}` : l.faltaDias === 0 ? 'vence hoje' : `venceu em ${dia(l.proxData)}`);
  let t = p.join(' ou ');
  if (l.diasEstimados != null && l.faltaKm > 0 && !l.proxData) t += `; no seu ritmo, em cerca de ${plural(l.diasEstimados, 'dia', 'dias')}`;
  return t;
}
const CHIP = { vencido: ['atrasada', 'Passou da hora'], perto: ['hoje', 'Está perto'], ok: ['paga', 'Em dia'] };
function lembretesFolha(app, v, todos) {
  const c = st(app), ls = C.lembretes(c, v.id, hoje()).filter(l => todos || l.estado !== 'ok');
  if (!ls.length) return todos ? folha('Lembretes', h('p', { class: 'mudo' }, 'Nenhum lembrete. Ao anotar uma troca de óleo, revisão ou documento, diga de quanto em quanto tempo ele se repete e o app avisa na Visão geral quando estiver perto.')) : null;
  return folha('Lembretes', h('ul', { class: 'car-lista' }, ls.map(l => h('li', { class: 'car-lembrete ' + l.estado },
    h('div', { class: 'linha' }, h('strong', null, l.nome), h('span', { class: 'chip ' + CHIP[l.estado][0] }, CHIP[l.estado][1])),
    h('p', null, textoLembrete(l), '.'),
    h('div', { class: 'linha' }, h('button', { class: 'bt' + (l.estado !== 'ok' ? ' pri' : ''), onclick: () => manutencao(app, v, null, l.m.tipo, { nome: l.m.nome, cadaKm: l.m.cadaKm, cadaMeses: l.m.cadaMeses, km: C.kmAtual(c, v.id), valor: 0 }) }, 'Registrar que fiz'),
      h('button', { class: 'bt txt', onclick: () => { l.m.semLembrete = true; app.salvar(); toast(`Não vou mais lembrar de ${l.nome}.`, false, { rotulo: 'Desfazer', fn: () => { l.m.semLembrete = false; app.salvar(); } }); } }, 'Parar de lembrar'))))),
    h('p', { class: 'mudo peq' }, `O aviso aparece na Visão geral quando faltam ${km(c.conf.avisoKm)} ou ${plural(c.conf.avisoDias, 'dia', 'dias')}. Ajuste na aba Manutenção.`));
}

/* ---------- Lançamentos que parecem combustível ---------- */
function achados(app, v) {
  const sug = C.sugestoes(app.state, hoje()); if (!sug.length) return null;
  return folha('Achei nos seus lançamentos', h('p', { class: 'mudo' }, `Estes gastos parecem combustível e ainda não estão no diário. Toque em Ligar e informe só o km e a quantidade: o lançamento continua o mesmo, sem duplicar.`),
    h('ul', { class: 'car-lista' }, sug.map(t => h('li', { class: 'linha item-lista' }, h('span', null, h('strong', null, t.desc), h('br'), h('small', { class: 'mudo' }, `${dia(t.date)}, ${brl(-t.amount)}${t.account ? `, ${t.account}` : ''}`)),
      h('button', { class: 'bt empurra', 'aria-label': `Ligar ${t.desc} de ${dia(t.date)} a um abastecimento d${artigo(v)} ${v.nome}`, onclick: () => abastecer(app, v, null, t) }, 'Ligar')))));
}

/* ---------- Gráfico de consumo ---------- */
function grafico(ts, v) {
  const l = ts.slice(-12), W = innerWidth < 640 ? 330 : 520, H = 190, Lm = 8, R = 8, T = 22, B = 26, max = Math.max(...l.map(x => x.kml)) * 1.15 || 1;
  const med = l.reduce((s, x) => s + x.km, 0) / l.reduce((s, x) => s + x.litros, 0), slot = (W - Lm - R) / l.length, w = Math.min(34, slot * 0.6), y = n => T + (H - T - B) * (1 - n / max);
  const cor = c => c === 'etanol' ? 'var(--latao)' : c === 'misto' ? 'var(--tinta2)' : 'var(--traco)';
  const g = svg('svg', { class: 'graf car-graf', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Consumo nos últimos ${plural(l.length, 'trecho', 'trechos')}: média de ${kml(med, v.comb)}.` },
    svg('line', { x1: Lm, x2: W - R, y1: y(0), y2: y(0), stroke: 'var(--linha)' }));
  l.forEach((x, i) => { const cx = Lm + slot * (i + 0.5); g.append(svg('g', null, svg('title', null, `${dia(x.date)}: ${kml(x.kml, v.comb)} em ${km(x.km)}`),
    svg('rect', { x: cx - w / 2, y: y(x.kml), width: w, height: Math.max(1, y(0) - y(x.kml)), rx: 3, fill: cor(x.comb) }),
    (l.length <= 8 || (l.length - 1 - i) % 2 === 0) && svg('text', { x: cx, y: y(x.kml) - 5, 'text-anchor': 'middle', class: 'forte' }, dec(x.kml, 1)),
    svg('text', { x: cx, y: H - 7, 'text-anchor': 'middle' }, dia(x.date).slice(0, 5)))); });
  g.append(svg('line', { x1: Lm, x2: W - R, y1: y(med), y2: y(med), stroke: 'var(--tinta)', 'stroke-dasharray': '6 4', 'stroke-width': 1.4 }), svg('text', { x: W - R, y: y(med) - 5, 'text-anchor': 'end' }, `média ${dec(med, 1)}`));
  const flex = v.comb === 'flex';
  return h('div', { class: 'pilha j' }, flex && h('div', { class: 'legenda' }, h('span', null, h('i'), 'Gasolina'), h('span', null, h('i', { class: 'b' }), 'Etanol'), l.some(x => x.comb === 'misto') && h('span', null, h('i', { class: 'car-misto' }), 'Os dois no mesmo tanque')), g);
}

/* ---------- Etanol ou gasolina ---------- */
function etanolFolha(app, v) {
  const c = st(app), cons = C.consumo(c.abast, v.id), ult = k => { const a = c.abast.filter(x => x.comb === k).at(-1); return a ? C.precoLitro(a) : 0; };
  const pe = h('input', { inputmode: 'decimal', autocomplete: 'off', value: ult('etanol') ? dec(ult('etanol'), 3) : '', placeholder: '0,000' });
  const pg = h('input', { inputmode: 'decimal', autocomplete: 'off', value: ult('gasolina') ? dec(ult('gasolina'), 3) : '', placeholder: '0,000' });
  const kE = cons.por.etanol?.kml || 0, kG = cons.por.gasolina?.kml || 0, res = h('div', { class: 'pilha j', 'aria-live': 'polite' });
  const nome = { etanol: 'o etanol', gasolina: 'a gasolina' };
  const calcula = () => {
    const r = C.etanolOuGasolina({ pe: C.numero(pe.value), pg: C.numero(pg.value), kmlE: kE, kmlG: kG });
    if (!r) return res.replaceChildren(h('p', { class: 'mudo' }, 'Digite o preço do litro de cada um, como 4,19 e 5,89.'));
    const regra = r.regra70 === 'empate' ? 'tanto faz' : r.regra70 === 'etanol' ? 'o etanol compensa' : 'a gasolina compensa';
    res.replaceChildren(h('p', { class: 'car-veredito' }, `O etanol custa ${pct(r.razao * 100)} do preço da gasolina. Pela regra dos 70%, ${regra}.`),
      h('p', { class: 'mudo' }, 'A regra dos 70% vem do fato de o etanol render, em média, cerca de 70% do que rende a gasolina. Cada motor é diferente, por isso a conta pelo seu consumo medido é mais justa.'),
      r.real ? h('p', null, h('strong', null, `Pelo consumo medido d${artigo(v)} ${v.nome}`), ` (etanol ${kml(kE, 'etanol')}, gasolina ${kml(kG, 'gasolina')}), o etanol compensa até ${pct(r.real.limite * 100)} do preço da gasolina. `,
        `Com esses preços, o etanol sai a ${porKm(r.real.custoKmE * 100)} por km e a gasolina a ${porKm(r.real.custoKmG * 100)}. `,
        r.real.melhor === 'empate' ? 'Dá praticamente no mesmo.' : `${nome[r.real.melhor][0].toUpperCase() + nome[r.real.melhor].slice(1)} sai ${brl(Math.round(r.real.economia100 * 100))} mais barat${r.real.melhor === 'etanol' ? 'o' : 'a'} a cada 100 km.`)
        : h('p', { class: 'mudo peq' }, `Para a conta pelo seu consumo real, anote pelo menos um trecho de tanque cheio a tanque cheio só com etanol e outro só com gasolina.${kE || kG ? ` Já medido: ${kE ? `etanol ${kml(kE, 'etanol')}` : `gasolina ${kml(kG, 'gasolina')}`}.` : ''}`));
  };
  for (const el of [pe, pg]) el.addEventListener('input', calcula);
  calcula();
  return folha('Etanol ou gasolina?', h('p', { class: 'mudo' }, 'Os preços vêm dos seus últimos abastecimentos. Troque pelos do posto de hoje.'),
    h('div', { class: 'grade' }, campo('Etanol (R$ por litro)', pe), campo('Gasolina (R$ por litro)', pg)), res);
}

/* ---------- Abas ---------- */
const ABAS = [['resumo', 'Resumo'], ['abast', 'Abastecimentos'], ['manut', 'Manutenção'], ['custo', 'Custos']];

function abaResumo(app, v) {
  const c = st(app), ym = mesAtual(), g = C.gastoMes(c, v.id, ym), m3 = C.media3(c, v.id, ym), cons = C.consumo(c.abast, v.id), kmv = C.kmAtual(c, v.id);
  return [resumoTela(cons.kml ? { rotulo: 'Combustível por km', valor: porKm(cons.custoKm), frase: `${g.total ? `Neste mês, ${brl(g.total)} com ${artigo(v)} ${v.nome}.` : `Nenhum gasto com ${artigo(v)} ${v.nome} anotado neste mês.`} Consumo médio: ${kml(cons.kml, v.comb)}.` }
      : { rotulo: 'Gasto do mês', valor: brl(g.total), frase: g.total ? `Neste mês, ${brl(g.total)} com ${artigo(v)} ${v.nome}.` : `Nenhum gasto com ${artigo(v)} ${v.nome} anotado neste mês.` }),
  lembretesFolha(app, v, false),
  verDetalhes('car-resumo', 'Ver o mês por tipo, o consumo e os veículos', folha('O mês',
    trio([['Combustível', brl(g.comb)], ['Manutenção e documentos', brl(g.manut)], m3 && [`Média dos últimos ${plural(m3.meses, 'mês', 'meses')}`, brl(m3.media)], kmv > 0 && ['Hodômetro', km(kmv)]]),
    m3 && g.total > m3.media * 1.3 && m3.media > 0 && h('p', { class: 'mudo' }, `Este mês já passou da média em ${brl(g.total - m3.media)}.`),
    cons.kml ? h('p', null, `Consumo médio: `, h('strong', null, kml(cons.kml, v.comb)), `. O combustível custa `, h('strong', null, porKm(cons.custoKm)), ' por km rodado (', termo('custo-por-km', 'custo por km'), ').')
      : h('p', { class: 'mudo' }, 'O consumo aparece depois de dois abastecimentos com o tanque cheio. Anote o km do hodômetro em cada um.')),
  achados(app, v), veiculosFolha(app, v))];
}
function veiculosFolha(app, v) {
  const c = st(app);
  return folha(c.veiculos.length > 1 ? 'Seus veículos' : 'Seu veículo', h('ul', { class: 'car-lista' }, c.veiculos.map(x => h('li', { class: 'linha item-lista' },
    h('span', null, h('strong', null, x.nome), h('br'), h('small', { class: 'mudo' }, [C.TIPOS_VEIC[x.tipo], C.COMBUSTIVEIS[x.comb], x.placa].filter(Boolean).join(', '))),
    h('button', { class: 'bt txt empurra', 'aria-label': `Editar ${x.nome}`, onclick: () => veiculo(app, x) }, 'Editar')))),
  h('div', null, h('button', { class: 'bt', onclick: () => veiculo(app) }, 'Novo veículo')));
}

function abaAbast(app, v) {
  const c = st(app), cons = C.consumo(c.abast, v.id), lista = doVeic(c.abast, v).reverse(), ts = cons.trechos;
  const item = a => h('li', { class: 'car-item' },
    h('div', { class: 'linha' }, h('strong', null, `${dia(a.date)}, ${km(a.km)}`), !a.cheio && h('span', { class: 'chip' }, 'parcial'), a.tx && h('span', { class: 'chip paga' }, 'no lançamento')),
    h('p', null, `${qtd(a.litros, v.comb)}${v.comb === 'flex' ? ` de ${a.comb}` : ''} a ${preco(C.precoLitro(a))}: ${brl(a.total)}${a.posto ? `, ${a.posto}` : ''}.`),
    h('div', { class: 'linha' }, h('button', { class: 'bt txt', 'aria-label': `Editar abastecimento de ${dia(a.date)}`, onclick: () => abastecer(app, v, a) }, 'Editar'),
      h('button', { class: 'bt txt perigo', 'aria-label': `Excluir abastecimento de ${dia(a.date)}`, onclick: () => excluir(app, c.abast, a, 'Excluir abastecimento') }, 'Excluir')));
  const topo = !lista.length ? null : ts.length ? resumoTela({ rotulo: 'Consumo médio', valor: kml(cons.kml, v.comb), frase: `Combustível: ${porKm(cons.custoKm)} por km, em ${km(cons.km)} medidos.${cons.ultimo ? ` Último trecho: ${kml(cons.ultimo.kml, v.comb)}.` : ''}` })
    : resumoTela({ rotulo: 'Abastecimentos', valor: String(lista.length), frase: 'O consumo aparece depois de dois abastecimentos com o tanque cheio, com o km do hodômetro.' });
  return [topo,
    folha(`Abastecimentos (${lista.length})`, lista.length ? [h('ul', { class: 'car-lista' }, lista.slice(0, 5).map(item)),
      lista.length > 5 && verDetalhes('car-abast-lista', `Ver os outros ${lista.length - 5}`, h('ul', { class: 'car-lista' }, lista.slice(5, 300).map(item)))]
      : h('p', { class: 'mudo' }, 'Nenhum abastecimento ainda. Toque em Abastecer.'),
    h('div', null, h('button', { class: 'bt pri', onclick: () => abastecer(app, v) }, 'Abastecer'))),
    verDetalhes('car-abast', 'Ver o gráfico do consumo, etanol ou gasolina e sugestões',
    folha('Consumo', ts.length ? [
      h('p', null, `Média de `, h('strong', null, kml(cons.kml, v.comb)), ` em ${km(cons.km)} medidos. Combustível: `, h('strong', null, porKm(cons.custoKm)), ' por km.',
        cons.ultimo ? ` Último trecho: ${kml(cons.ultimo.kml, v.comb)}.` : ''),
      grafico(ts, v),
      h('details', null, h('summary', null, 'Como o consumo é medido'), h('p', null, 'Do primeiro tanque cheio ao seguinte, o app divide os km rodados por tudo o que entrou no tanque nesse meio, inclusive os abastecimentos parciais. Antes do primeiro tanque cheio não há como medir. Se esquecer de anotar um abastecimento, o consumo daquele trecho sai alto demais.')),
      tabela(['Até', 'Km rodados', C.unidadeNome(v.comb), 'Consumo', 'Custo por km'], [...ts].reverse().map(t => [dia(t.date), km(t.km), dec(t.litros, 2), kml(t.kml, t.comb === 'misto' ? v.comb : t.comb), porKm(t.custo / t.km)]))]
      : h('p', { class: 'mudo' }, 'Anote dois abastecimentos com o tanque cheio, com o km do hodômetro, para ver o consumo. Os parciais do meio entram na conta.')),
    v.comb === 'flex' && etanolFolha(app, v),
    achados(app, v))];
}

function abaManut(app, v) {
  const s = app.state, c = st(app), lista = doVeic(c.manut, v).reverse(), an = s.anuais?.list || [];
  const noAno = an.filter(x => ['ipva', 'seguro-carro', 'licenciamento'].includes(x.modelo));
  const item = m => h('li', { class: 'car-item' },
    h('div', { class: 'linha' }, h('strong', null, C.nomeManut(m)), m.tx && h('span', { class: 'chip paga' }, 'no lançamento')),
    h('p', null, [dia(m.date), m.km && km(m.km), m.valor && brl(m.valor)].filter(Boolean).join(', '), '.', m.nota ? ` ${m.nota}` : ''),
    h('div', { class: 'linha' }, h('button', { class: 'bt txt', 'aria-label': `Editar ${C.nomeManut(m)} de ${dia(m.date)}`, onclick: () => manutencao(app, v, m) }, 'Editar'),
      h('button', { class: 'bt txt perigo', 'aria-label': `Excluir ${C.nomeManut(m)} de ${dia(m.date)}`, onclick: () => excluir(app, c.manut, m, 'Excluir registro') }, 'Excluir')));
  const conf = (k, rot, max) => campo(rot, h('input', { inputmode: 'numeric', value: String(c.conf[k]), onchange: e => { const n = C.numero(e.target.value, true); if (n == null || n > max) { toast('Use só números.', true); e.target.value = String(c.conf[k]); return; } c.conf[k] = Math.round(n); app.salvar(); toast('Premissa do aviso atualizada.'); } }));
  const ls = C.lembretes(c, v.id, hoje()), l = ls[0];
  return [
    l ? resumoTela({ rotulo: 'Próximo serviço', valor: l.nome, tom: l.estado === 'vencido' ? 'neg' : l.estado === 'perto' ? 'acc' : null, frase: textoLembrete(l)[0].toUpperCase() + textoLembrete(l).slice(1) + '.' })
      : lista.length ? resumoTela({ rotulo: 'Manutenção', valor: plural(lista.length, 'registro', 'registros'), frase: `Último: ${C.nomeManut(lista[0])}, em ${dia(lista[0].date)}. Sem lembrete marcado.` }) : null,
    lembretesFolha(app, v, true),
    folha('Anotar', h('p', { class: 'mudo' }, 'Escolha o que foi feito. O app sugere de quanto em quanto tempo lembrar.'),
      h('div', { class: 'car-tipos' }, Object.entries(C.TIPOS).map(([k, t]) => h('button', { class: 'bt', onclick: () => manutencao(app, v, null, k) }, t[0])))),
    verDetalhes('car-manut', 'Ver o histórico, IPVA e seguro e quando avisar',
    folha('IPVA, seguro e licenciamento', h('p', null, 'Eles vêm uma vez por ano. Em Despesas do ano, o app divide o valor pelos meses que faltam e mostra quanto guardar por mês, sem susto no começo do ano. Aqui no diário, anote quando pagar, para entrar no custo do carro.'),
      noAno.length ? h('p', { class: 'mudo' }, `Já estão em Despesas do ano: ${noAno.map(x => `${x.name} (${brl0(x.value)})`).join(', ')}.`) : h('p', { class: 'mudo' }, 'Em Despesas do ano, use os modelos IPVA, Seguro do carro e Licenciamento.'),
      h('div', null, h('button', { class: 'bt', onclick: () => app.ir('anuais') }, 'Abrir Despesas do ano'))),
    folha(`Histórico (${lista.length})`, lista.length ? [h('ul', { class: 'car-lista' }, lista.slice(0, 20).map(item)), lista.length > 20 && h('details', null, h('summary', null, `Ver os outros ${lista.length - 20}`), h('ul', { class: 'car-lista' }, lista.slice(20, 300).map(item)))]
      : h('p', { class: 'mudo' }, 'Nenhuma manutenção ou documento anotado ainda.')),
    folha('Quando avisar', h('p', { class: 'mudo' }, 'O aviso aparece na Visão geral quando o próximo serviço estiver perto por km ou por data.'),
      h('div', { class: 'grade' }, conf('avisoKm', 'Faltando quantos km', 50000), conf('avisoDias', 'Faltando quantos dias', 365))))];
}

function abaCusto(app, v) {
  const s = app.state, c = st(app), r = C.custoAno(c, v.id, hoje(), s.anuais?.list || []), p = r.partes;
  if (!r.meses && !r.ano) return [folha('Custo de ter ' + artigo(v) + ' ' + v.nome, h('p', { class: 'mudo' }, 'Anote abastecimentos, manutenções e documentos para ver quanto custa ter o veículo. Informe também o valor de venda para incluir a perda de valor.'), h('div', null, h('button', { class: 'bt', onclick: () => veiculo(app, v) }, 'Informar o valor do veículo')))];
  const itens = [['Combustível', p.combustivel], ['Manutenção', p.manutencao], ['Seguro', p.seguro], ['IPVA', p.ipva], ['Licenciamento', p.licenciamento], ['Multas', p.multas], ['Perda de valor', r.deprec]].filter(([, x]) => x > 0);
  const prev = Object.keys(r.previsto).map(k => ({ seguro: 'seguro', ipva: 'IPVA', licenciamento: 'licenciamento' })[k]);
  return [resumoTela({ rotulo: r.porKm > 0 ? 'Custo por km, com tudo' : `Custo de ter ${artigo(v)} ${v.nome}`, valor: r.porKm > 0 ? porKm(r.porKm) : brl0(r.porMes),
    frase: `Cerca de ${brl0(r.porMes)} por mês, ${brl0(r.ano)} por ano. Estimativa pelos seus registros; confira.` }),
    verDetalhes('car-custo', 'Ver de onde vem o custo e a perda de valor', folha(`Custo de ter ${artigo(v)} ${v.nome}`,
    h('p', null, r.estimado ? `Você anota ${artigo(v)} ${v.nome} há ${plural(r.meses, 'mês', 'meses')}. O ano foi estimado pela média desses meses: ${brl0(Math.round(r.registrado / r.meses))} por mês em gastos anotados.` : `Conta dos últimos 12 meses: ${brl0(r.registrado)} em gastos anotados no diário.`,
      prev.length ? ` ${prev.join(', ').replace(/, ([^,]*)$/, ' e $1')} ${prev.length > 1 ? 'vêm' : 'vem'} de Despesas do ano, porque não há pagamento anotado aqui.` : ''),
    barras(itens.map(([n, x]) => ({ nome: n, valor: x, texto: brl0(x) }))),
    r.porKm > 0 && h('p', null, 'Cada km rodado custou cerca de ', h('strong', null, porKm(r.porKm)), ` (${km(r.km)} nos registros). É o `, termo('custo-por-km', 'custo por km'), ' com tudo junto, não só o combustível.'),
    r.deprec ? h('p', { class: 'mudo' }, 'A ', termo('depreciacao', 'perda de valor (depreciação)'), ` é uma estimativa: ${brl0(v.valor)} de valor de venda × ${pct(v.deprec)} ao ano = ${brl0(r.deprec)}. Não sai do bolso agora, mas aparece quando você vende.`)
      : h('p', { class: 'mudo' }, 'A ', termo('depreciacao', 'perda de valor (depreciação)'), ' ficou de fora. Informe o valor de venda de hoje para incluí-la.'),
    h('div', { class: 'linha' }, h('button', { class: 'bt', onclick: () => veiculo(app, v) }, r.deprec ? 'Mudar valor e perda por ano' : 'Informar o valor do veículo'),
      h('button', { class: 'bt txt', onclick: () => app.ir('imovel', { aba: 'carro' }) }, 'Comparar com aplicativo')),
    tabela(['Item', 'No ano'], [...itens.map(([n, x]) => [n, brl(x)]), ['Total', brl(r.ano)]])))];
}

/* ---------- Tela ---------- */
function tela(app, t) {
  const c = st(app);
  if (!c.veiculos.length) {
    const sug = C.sugestoes(app.state, hoje());
    return [cab(t), folha(null, h('p', { class: 'frase' }, 'Anote o que o carro ou a moto gasta.'),
      h('p', null, 'Em cada abastecimento, anote o km do hodômetro e os litros. O app mede o consumo, o custo por km e o gasto do mês, e lembra da troca de óleo, da revisão e dos documentos.'),
      h('p', { class: 'mudo' }, 'Cada abastecimento pode virar um lançamento de saída sozinho, sem digitar duas vezes. E o que já veio no extrato pode ser ligado ao diário.'),
      sug.length > 0 && h('p', { class: 'nota' }, `Achei ${plural(sug.length, 'gasto', 'gastos')} com cara de combustível nos seus lançamentos. Cadastre o veículo para ligá-los ao diário.`),
      h('div', null, h('button', { class: 'bt pri', onclick: () => veiculo(app) }, 'Cadastrar veículo')))];
  }
  const v = veicAtual(app), aba = ABAS.some(([k]) => k === app.params.aba) ? app.params.aba : 'resumo';
  const corpo = { resumo: abaResumo, abast: abaAbast, manut: abaManut, custo: abaCusto }[aba](app, v);
  return [cab(t, h('button', { class: 'bt pri', onclick: () => abastecer(app, v) }, 'Abastecer'), h('button', { class: 'bt', onclick: () => manutencao(app, v) }, 'Manutenção')),
    c.veiculos.length > 1 && h('div', { class: 'car-veics', role: 'group', 'aria-label': 'Veículo' }, c.veiculos.map(x => h('button', { class: 'bt' + (x === v ? ' pri' : ''), 'aria-pressed': String(x === v), onclick: () => ir(app, x, aba) }, x.nome))),
    h('div', { class: 'abas car-abas', role: 'tablist' }, ABAS.map(([k, n]) => h('button', { role: 'tab', 'aria-selected': String(k === aba), onclick: () => ir(app, v, k) }, n))),
    h('div', { class: 'pilha car-corpo' }, corpo.filter(Boolean))].filter(Boolean);
}

export const TELAS = { carro: ['Diário do carro', tela] };
export const FERR = [['carro', 'Diário do carro', 'Abastecimentos e consumo, troca de óleo, revisão e documentos com lembrete, e quanto custa ter o carro ou a moto.']];

/** Lembretes vencidos ou perto, de todos os veículos. Até dois; mais que isso vira um só. */
export function avisos(app) {
  const c = app.state?.carro; if (!c?.veiculos.length) return [];
  const al = c.veiculos.flatMap(v => C.lembretes(c, v.id, hoje()).filter(l => l.estado !== 'ok').map(l => ({ v, l })));
  if (!al.length) return [];
  if (al.length > 2) return [[`${plural(al.length, 'manutenção ou documento do carro está', 'manutenções ou documentos do carro estão')} perto da hora ou atrasados.`, 'Ver diário do carro', () => ir(app, al[0].v, 'manut')]];
  return al.map(({ v, l }) => [`${l.nome} d${artigo(v)} ${v.nome}: ${textoLembrete(l)}.`, 'Ver diário do carro', () => ir(app, v, 'manut')]);
}

/** Bloco da Visão geral: só quando há gasto com o veículo no mês. */
export function blocoVisao(app) {
  const c = app.state?.carro; if (!c?.veiculos.length) return null;
  const ym = mesAtual(), g = C.gastoMes(c, null, ym); if (!g.total) return null;
  const v = c.veiculos[0], cons = c.veiculos.length === 1 ? C.consumo(c.abast, v.id) : null;
  return h('section', { class: 'folha pilha' }, h('h2', null, 'Diário do carro'),
    h('p', null, h('strong', null, `${brl(g.total)} neste mês`), c.veiculos.length > 1 ? ' com os veículos.' : ` com ${artigo(v)} ${v.nome}.`, cons?.kml ? ` Consumo médio: ${kml(cons.kml, v.comb)}.` : ''),
    h('div', null, h('button', { class: 'bt', onclick: () => app.ir('carro') }, 'Abrir diário do carro')));
}
