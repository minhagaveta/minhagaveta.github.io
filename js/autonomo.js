// Tela "Autônomo e MEI": três abas com os mesmos lançamentos marcados.
// Salário seguro: renda pessoal de cada mês (entradas − gastos do trabalho − % de impostos informado), três sugestões e o colchão para meses ruins;
// "Minha renda muda todo mês" faz o plano do mês usar esse salário.
// MEI: quanto já usou do teto, DAS do mês com vencimento, DASN-SIMEI e o que acontece se passar do limite.
// Carnê-leão: imposto do mês sobre o que vem de pessoa física, aluguel e exterior, com as deduções e o caminho no site oficial.
// Também exporta as partes do Plano do mês no modo crise (faixa "Modo crise ligado" e o plano só com o essencial).
import { h, brl, dec, dia, plural, toast, campo, janela, confirmar, vibra, mesNome, resumoTela, verDetalhes } from './ui.js';
import { parseMoney } from './parsers.js';
import * as AC from './autonomo-calc.js';
import * as R from './rendavaria-calc.js';
import * as P from './plano.js';
import * as M from './metas-calc.js';

const cab = (t, ...a) => h('div', { class: 'cab' }, h('h1', null, t), a.some(Boolean) && h('div', { class: 'acoes' }, a.filter(Boolean)));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const reais = c => c ? (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
const dinheiro = (name, c, p = {}) => h('input', { name, inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', value: reais(c), ...p });
const lerValor = (v, rotulo) => { const s = String(v ?? '').trim(); if (!s) return 0; const n = parseMoney(s); if (n == null || n < 0) throw new Error(`${rotulo}: informe um valor como 1.250,00.`); return n; };
const hoje = () => R.hojeLocal();
const AU = app => (app.state.autonomo ||= AC.normaliza({}).autonomo);
const RV = app => (app.state.rendaVaria ||= R.normalizaRV({}));
const link = ([nome, url]) => h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', class: 'bt txt' }, nome, ' ↗');
const desfazer = fn => ({ rotulo: 'Desfazer', fn });
const ABAS = [['seguro', 'Salário seguro'], ['mei', 'MEI'], ['carne', 'Carnê-leão']];
const mesCurto = ym => mesNome(ym).replace(/ de \d{4}$/, '');
const aConfirmar = h2 => h('span', { class: 'chip au-confirmar' }, h2 || 'a confirmar');
const trio = itens => h('dl', { class: 'trio' }, itens.filter(Boolean).map(([a, b, cls]) => h('div', null, h('dt', null, a), h('dd', { class: cls || null }, b))));
let mesCarneVisto = ''; // mês aberto na aba Carnê-leão nesta visita (não vai para o cofre)

/* ---------- Primeira vez: o que serve para você ---------- */
const PERGUNTAS = [['mei', 'Sou MEI', 'Microempreendedor individual, com CNPJ e DAS todo mês.'], ['pf', 'Recebo de pessoa física', 'Trabalho por conta própria sem carteira: aulas, consultas, consertos, fretes.'],
  ['aluguel', 'Recebo aluguel de pessoa física', 'Aluguel pago por empresa já tem o imposto retido e não entra aqui.'], ['exterior', 'Recebo do exterior', 'Trabalho, aluguel ou outro rendimento vindo de fora do país.'],
  ['variavel', 'Minha renda muda todo mês', 'Autônomo, comissão, motorista de app, freela: num mês sobra, no outro falta.']];
function perfil(app, { primeira = false } = {}) {
  const a = AU(app), rv = RV(app), marcado = k => k === 'variavel' ? (rv.ativo || (primeira && app.state.profile?.answers?.renda <= 1)) : a.perfil[k];
  return janela('O que serve para você', h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, 'Marque o que faz parte da sua vida. Dá para mudar quando quiser.'),
    PERGUNTAS.map(([k, n, d]) => h('label', { class: 'au-check' }, h('input', { type: 'checkbox', name: k, checked: !!marcado(k) }), h('span', null, n, h('small', { class: 'mudo peq au-dica' }, d))))),
  { ok: 'Continuar', onOk: f => {
    for (const [k] of PERGUNTAS) if (k !== 'variavel') a.perfil[k] = f.get(k) === 'on';
    a.perfil.visto = true; const v = f.get('variavel') === 'on', aba = a.perfil.mei ? 'mei' : (a.perfil.pf || a.perfil.aluguel || a.perfil.exterior) ? 'carne' : 'seguro';
    app.salvar(); setTimeout(() => { app.ir('autonomo', { aba: v && aba !== 'mei' ? 'seguro' : aba }); if (a.perfil.mei && !a.mei.abertura) configMei(app); }, 0);
  } });
}
function boasVindas(app) {
  return h('div', { class: 'pilha' }, folha(null,
    h('p', { class: 'frase' }, 'Trabalha por conta própria? A Gaveta ajuda com três coisas.'),
    h('ul', { class: 'pilha j au-lista-intro' },
      h('li', null, h('strong', null, 'Salário seguro: '), 'um valor fixo para você se pagar todo mês, com um colchão para os meses fracos.'),
      h('li', null, h('strong', null, 'MEI: '), 'quanto já usou do limite do ano, o DAS do mês e a declaração anual.'),
      h('li', null, h('strong', null, 'Carnê-leão: '), 'o imposto do mês sobre o que você recebe de pessoa física, de aluguel ou do exterior.')),
    h('p', { class: 'mudo peq' }, 'Tudo é estimativa, calculado neste aparelho. A Gaveta não emite guia nem pede CNPJ, CPF ou senha: mostra o valor e o caminho no site oficial.'),
    h('div', { class: 'linha' }, h('button', { class: 'bt pri', onclick: () => perfil(app, { primeira: true }) }, 'Começar'), h('button', { class: 'bt txt', onclick: () => { AU(app).perfil.visto = true; app.salvar(); } }, 'Só olhar'))));
}

/* ---------- Marcar as entradas ---------- */
function marcar(app, t, o) {
  const s = app.state; let antes; try { antes = AC.marca(s, t, o); } catch (e) { return toast(e.message, true); }
  app.salvar(); vibra();
  toast(o ? `Marcado como ${AC.ORIGENS_CURTO[o]}. As próximas entradas com o mesmo nome já vêm marcadas.` : 'Marcação tirada.', false, desfazer(() => { AC.desfazMarca(s, t, antes); app.salvar(); }));
}
/** Lista das entradas recentes, cada uma com "De onde veio?". `quais`: origens que interessam nesta aba (as outras aparecem só se já marcadas). */
function entradasFolha(app, titulo, ajuda, quais) {
  const hj = hoje(), de = R.somaMes(hj.slice(0, 7), -3), xs = AC.entradas(app.state, { de, max: 40 }), id = 'au-ent-' + quais.join('');
  if (!xs.length) return folha(titulo, h('p', { class: 'vazio' }, 'Nenhuma entrada nos últimos meses. Importe o extrato ou lance as receitas para marcar de onde veio cada uma.'));
  const opcoes = ['', ...quais, ...Object.keys(AC.ORIGENS).filter(k => !quais.includes(k))];
  return folha(titulo, h('p', { class: 'mudo peq' }, ajuda),
    h('ul', { class: 'au-entradas', id }, xs.map(({ t, origem }) => h('li', { class: 'au-entrada' + (origem ? ' marcada' : '') },
      h('span', { class: 'pilha j' }, h('strong', null, t.desc || 'Entrada'), h('small', { class: 'mudo' }, `${dia(t.date)}${t.account ? ' · ' + t.account : ''}`)),
      h('strong', { class: 'num' }, brl(t.amount)),
      h('select', { 'aria-label': `De onde veio: ${t.desc} de ${dia(t.date)}`, value: origem, onchange: e => marcar(app, t, e.target.value) },
        opcoes.map(k => h('option', { value: k }, k ? AC.ORIGENS_CURTO[k] : 'De onde veio?')))))));
}

/* ---------- Aba Salário seguro ---------- */
function gastosTrabalho(app) {
  const s = app.state, cfg = RV(app), contas = s.accounts.filter(a => !a.demo);
  return janela('Gastos do trabalho e impostos', h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, 'O que você gasta para trabalhar não é salário: combustível do carro de aplicativo, material, aluguel da sala. Marque os centros ou a conta do trabalho.'),
    h('fieldset', { class: 'au-campos' }, h('legend', null, 'Centros de custo do trabalho'), h('div', { class: 'au-grade-checks' }, s.centers.map(c => h('label', { class: 'au-check' }, h('input', { type: 'checkbox', name: 'c-' + c.id, checked: cfg.centrosNegocio.includes(c.id) }), h('span', null, c.name))))),
    contas.length > 0 && h('fieldset', { class: 'au-campos' }, h('legend', null, 'Conta só do trabalho (opcional)'), h('div', { class: 'au-grade-checks' }, contas.map((c, i) => h('label', { class: 'au-check' }, h('input', { type: 'checkbox', name: 'a-' + i, checked: cfg.contasNegocio.includes(c.name) }), h('span', null, c.name))))),
    campo('Separar para impostos (% das entradas, opcional)', h('input', { name: 'imp', type: 'number', min: 0, max: R.IMPOSTO_MAX, step: 1, inputmode: 'numeric', value: cfg.impostoPct || '', placeholder: '0' }), 'Informe você mesmo, de 0 a 50. A Gaveta não calcula o imposto do autônomo aqui: use a aba Carnê-leão ou pergunte ao contador.'),
    campo('Colchão que você já tem guardado (opcional)', dinheiro('ini', cfg.saldoInicial), 'Se já existe um dinheiro separado para os meses ruins, ele conta no colchão.')),
  { ok: 'Salvar', onOk: f => {
    const imp = String(f.get('imp') || '').trim(), n = imp ? +imp : 0;
    if (!(Number.isInteger(n) && n >= 0 && n <= R.IMPOSTO_MAX)) throw new Error('Impostos: um número inteiro de 0 a 50.');
    cfg.centrosNegocio = s.centers.filter(c => f.get('c-' + c.id) === 'on').map(c => c.id);
    cfg.contasNegocio = contas.filter((c, i) => f.get('a-' + i) === 'on').map(c => c.name);
    cfg.impostoPct = n; cfg.saldoInicial = lerValor(f.get('ini'), 'Colchão'); app.salvar(); toast('Gastos do trabalho salvos.');
  } });
}
function outroValor(app) {
  const cfg = RV(app);
  return janela('Seu salário seguro', h('div', { class: 'pilha' },
    campo('Quanto se pagar por mês', dinheiro('v', cfg.salario, { autofocus: true }), 'Em branco, a Gaveta usa a sugestão do jeito escolhido.'),
    campo('Dia de se pagar (opcional)', h('input', { name: 'd', type: 'number', min: 1, max: 31, inputmode: 'numeric', value: cfg.dia || '', placeholder: '5' }), 'O dia de passar o salário para a conta pessoal e mexer no colchão. A Gaveta avisa no celular.')),
  { ok: 'Salvar', onOk: f => {
    const d = String(f.get('d') || '').trim(), n = d ? +d : 0; if (!(Number.isInteger(n) && n >= 0 && n <= 31)) throw new Error('O dia vai de 1 a 31, ou deixe em branco.');
    cfg.salario = lerValor(f.get('v'), 'Salário'); cfg.dia = n; app.salvar(); toast('Salário seguro salvo.');
  } });
}
async function ativar(app) {
  const s = app.state, cfg = RV(app), seg = R.salarioSeguro(s, hoje());
  if (!seg) return outroValor(app);
  if (s.plan.income > 0) {
    if (!await confirmar('Usar o salário seguro no plano', `O plano do mês usa a renda que você digitou (${brl(s.plan.income)}). Para usar o salário seguro de ${brl(seg.valor)}, a Gaveta apaga esse valor digitado. Você pode digitar de novo quando quiser.`, 'Usar o salário seguro', false)) return;
    s.plan.income = 0;
  }
  cfg.ativo = true; if (!cfg.revisado) cfg.revisado = hoje().slice(0, 7); app.salvar(); vibra();
  toast(`Pronto. O plano do mês agora considera ${brl(seg.valor)} de renda.`, false, desfazer(() => { cfg.ativo = false; app.salvar(); }));
}
function guardarOuTirar(app, sinal, valor = 0, ym = '') {
  const cfg = RV(app);
  return janela(sinal > 0 ? 'Guardar no colchão' : 'Tirar do colchão', h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, 'É só uma marcação: o dinheiro continua na sua conta ou aplicação. Serve para você saber quanto do saldo é colchão.'),
    h('div', { class: 'grade' }, campo('Valor', dinheiro('v', valor, { autofocus: true, required: true })), campo('Data', h('input', { type: 'date', name: 'd', required: true, value: hoje(), max: hoje() })))),
  { ok: sinal > 0 ? 'Guardar' : 'Tirar', onOk: f => {
    const v = lerValor(f.get('v'), 'Valor'); if (!v) throw new Error('Informe o valor.');
    const d = R.movimenta(cfg, { date: f.get('d'), value: sinal * v, ym }); app.salvar(); vibra();
    toast(d.value > 0 ? `${brl(d.value)} no colchão.` : `${brl(-d.value)} tirados do colchão.`, false, desfazer(() => { R.desfazMovimento(cfg, d, ym); app.salvar(); }));
  } });
}
function diaFolha(app, seg) {
  const s = app.state, cfg = RV(app), ym = hoje().slice(0, 7), d = R.diaDePagar(s, ym, hoje()); if (!d) return null;
  if (d.semDados) return h('p', { class: 'nota' }, `Ainda não há lançamentos de ${mesCurto(d.de).toLowerCase()} para calcular o dia de se pagar de ${mesCurto(ym).toLowerCase()}.`);
  const quando = cfg.dia ? `No dia ${cfg.dia}` : 'Neste mês';
  const frase = d.D >= 0 ? `${quando}: em ${mesCurto(d.de).toLowerCase()} entraram ${brl(d.renda)} de renda pessoal. Seu salário é ${brl(d.salario)}${d.guardar ? `: guarde ${brl(d.guardar)} no colchão.` : d.excedente ? '. O colchão já está cheio.' : '.'}`
    : `${quando}: em ${mesCurto(d.de).toLowerCase()} entraram ${brl(d.renda)}, menos que o salário de ${brl(d.salario)}. ${d.tirar ? `Tire ${brl(d.tirar)} do colchão para completar.` : ''}`;
  if (d.resolvido) return h('p', { class: 'nota au-feito' }, `Dia de se pagar de ${mesCurto(ym).toLowerCase()}: feito.`);
  const mov = d.guardar || -d.tirar;
  return h('div', { class: 'au-dia pilha j', id: 'au-dia' }, h('p', { class: 'au-dia-frase' }, frase),
    d.excedente > 0 && h('p', { class: 'mudo peq' }, `Sobram ${brl(d.excedente)} além da meta do colchão. Leve para a reserva de emergência ou para uma meta.`),
    d.falta > 0 && h('p', { class: 'nota aviso' }, `Faltam ${brl(d.falta)} que o colchão não cobre: ajuste o plano do mês ou use a reserva de emergência.`),
    h('div', { class: 'linha' }, mov !== 0 && h('button', { class: 'bt pri', onclick: () => { const x = R.movimenta(cfg, { date: hoje(), value: mov, ym }); app.salvar(); vibra(); toast('Feito. O colchão foi atualizado.', false, desfazer(() => { R.desfazMovimento(cfg, x, ym); app.salvar(); })); } }, 'Feito'),
      mov !== 0 && h('button', { class: 'bt', onclick: () => guardarOuTirar(app, mov > 0 ? 1 : -1, Math.abs(mov), ym) }, 'Outro valor'),
      h('button', { class: 'bt txt', onclick: () => { R.pula(cfg, ym); app.salvar(); toast('Pulado neste mês.', false, desfazer(() => { cfg.resolvidos = cfg.resolvidos.filter(x => x !== ym); app.salvar(); })); } }, mov ? 'Pular' : 'Ok')));
}
function abaSeguro(app) {
  const s = app.state, cfg = RV(app), hj = hoje(), sug = R.sugestoes(s, hj), seg = R.salarioSeguro(s, hj), todos = R.mesesFechados(s, hj, true), fora = new Set(cfg.foraDaBase);
  const meses = todos.map(m => R.rendaDoMes(s, m, cfg)), max = Math.max(1, ...meses.map(x => x.L)), nomes = Object.fromEntries(s.centers.map(c => [c.id, c.name]));
  const frase = cfg.ativo && seg ? `Seu salário seguro: ${brl(seg.valor)} por mês. O plano do mês usa esse valor.` : 'Num mês sobra, no outro falta? Escolha um salário fixo para você e guarde o que passar dele num colchão.';
  const essencial = (() => { try { return M.reserva(s).essencial || 0; } catch { return 0; } })();
  const resumoTrab = [cfg.centrosNegocio.length ? `Centros: ${cfg.centrosNegocio.map(c => nomes[c] || c).join(', ')}` : '', cfg.contasNegocio.length ? `Contas: ${cfg.contasNegocio.join(', ')}` : '', cfg.impostoPct ? `${cfg.impostoPct}% separados para impostos` : ''].filter(Boolean);
  const saldo = R.saldoColchao(cfg), rev = R.revisao(s, hj);
  const topo = seg ? resumoTela({ rotulo: 'Salário seguro do mês', valor: brl(seg.valor), tom: 'pos',
    frase: `${cfg.ativo ? 'O plano do mês usa esse valor.' : 'O plano do mês ainda usa as receitas do mês.'} Colchão: ${brl(saldo)} de ${brl(seg.meta)}.`,
    acoes: cfg.ativo ? [['Parar de usar no plano', () => { cfg.ativo = false; app.salvar(); toast('O plano do mês voltou a usar as receitas do mês.', false, desfazer(() => { cfg.ativo = true; app.salvar(); })); }], ['Ver o plano do mês', () => app.ir('plano')]]
      : [['Usar no plano do mês', () => ativar(app), 'pri']] }) : null;
  if (topo && !cfg.ativo) topo.querySelector('.resumo-acoes button').id = 'au-ativar';
  const inicio = topo || folha(null, h('p', { class: 'frase' }, frase),
      h('div', { class: 'linha' }, cfg.ativo ? h('button', { class: 'bt', onclick: () => { cfg.ativo = false; app.salvar(); toast('O plano do mês voltou a usar as receitas do mês.', false, desfazer(() => { cfg.ativo = true; app.salvar(); })); } }, 'Parar de usar no plano')
        : h('button', { class: 'bt pri', id: 'au-ativar', onclick: () => ativar(app) }, 'Usar no plano do mês')));
  const resto = [
    folha('1. Seus meses',
      todos.length ? h('ul', { class: 'au-meses', id: 'au-meses' }, meses.map(x => h('li', { class: 'au-mes' + (fora.has(x.ym) ? ' fora' : '') },
        h('span', { class: 'au-mes-nome' }, mesCurto(x.ym), h('small', { class: 'mudo' }, ' ' + x.ym.slice(0, 4))),
        h('span', { class: 'au-barra', role: 'img', 'aria-label': `${mesNome(x.ym)}: ${brl(x.L)} de renda pessoal` }, h('i', { style: { width: Math.max(1, x.L / max * 100) + '%' } })),
        h('strong', { class: 'num' }, brl(x.L)),
        h('button', { class: 'bt txt', 'aria-label': `${fora.has(x.ym) ? 'Voltar para a conta' : 'Tirar da conta'}: ${mesNome(x.ym)}`, onclick: () => { cfg.foraDaBase = fora.has(x.ym) ? cfg.foraDaBase.filter(m => m !== x.ym) : [...cfg.foraDaBase, x.ym].sort(); app.salvar(); } }, fora.has(x.ym) ? 'Voltar' : 'Tirar'))))
        : h('p', { class: 'vazio' }, 'Ainda não há meses fechados com lançamentos.'),
      h('p', { class: 'mudo peq' }, 'Renda pessoal = entradas − gastos do trabalho − a % de impostos. Tire da conta um mês fora do comum, como um prêmio ou um mês de férias. Só entram meses que já acabaram; o mês atual nunca entra.'),
      sug.n < R.MIN_MESES && h('p', { class: 'nota aviso' }, `São precisos pelo menos ${R.MIN_MESES} meses fechados para sugerir um valor (você tem ${sug.n}). Enquanto isso, digite o seu salário em Outro valor.`)),
    folha('2. Gastos do trabalho e impostos',
      h('p', null, resumoTrab.length ? resumoTrab.join(' · ') + '.' : 'Nenhum gasto do trabalho marcado. Todas as entradas contam como renda pessoal.'),
      h('div', { class: 'linha' }, h('button', { class: 'bt', onclick: () => gastosTrabalho(app) }, 'Escolher gastos do trabalho'))),
    folha('3. Quanto se pagar por mês',
      sug.ok ? h('div', { class: 'au-modos', role: 'radiogroup', 'aria-label': 'Jeito de calcular o salário seguro' }, Object.entries(R.MODOS).map(([k, n]) => {
        const m = sug.modos[k], bloqueado = k === 'media' && saldo < 2 * m.valor, on = !cfg.salario && cfg.modo === k;
        return h('button', { type: 'button', role: 'radio', class: 'au-modo' + (on ? ' on' : ''), 'aria-checked': String(on), disabled: bloqueado || null, onclick: () => { cfg.modo = k; cfg.salario = 0; app.salvar(); } },
          h('span', { class: 'au-modo-nome' }, n, k === 'equilibrado' && h('small', { class: 'mudo' }, ' (padrão)')), h('strong', { class: 'num' }, brl(m.valor)),
          h('small', null, m.faltaria ? `Nos últimos ${plural(sug.n, 'mês', 'meses')}, teria faltado em ${plural(m.faltaria, 'mês', 'meses')}.` : `Nos últimos ${plural(sug.n, 'mês', 'meses')}, não teria faltado.`),
          h('small', { class: 'mudo' }, bloqueado ? `Só com o colchão em ${brl(2 * m.valor)} ou mais.` : R.AJUDA_MODO[k]));
      })) : null,
      cfg.salario > 0 && h('p', { class: 'nota' }, `Você escolheu ${brl(cfg.salario)} por mês.`),
      seg && essencial > 0 && seg.valor < essencial && h('p', { class: 'nota aviso' }, `O salário seguro é menor que o seu gasto essencial (${brl(essencial)}). Reveja os gastos ou use a reserva de emergência nos meses fracos.`),
      h('div', { class: 'linha' }, h('button', { class: 'bt', onclick: () => outroValor(app) }, cfg.salario ? 'Mudar o valor e o dia' : 'Outro valor e dia de se pagar'), cfg.salario > 0 && sug.ok && h('button', { class: 'bt txt', onclick: () => { cfg.salario = 0; app.salvar(); } }, 'Voltar à sugestão'))),
    folha('Colchão para meses ruins',
      seg ? [h('div', { class: 'medidor grande', role: 'progressbar', 'aria-label': 'Colchão', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(Math.min(100, saldo / Math.max(1, seg.meta) * 100)) }, h('i', { class: saldo >= seg.meta ? 'cheio' : null, style: { width: Math.min(100, saldo / Math.max(1, seg.meta) * 100) + '%' } })),
        h('p', null, `Tem ${brl(saldo)} de ${brl(seg.meta)}. A meta é o maior entre 1,5 salário e a pior sequência de meses fracos (${brl(seg.F)}).`),
        diaFolha(app, seg)] : h('p', { class: 'mudo' }, 'Escolha o salário seguro para ver a meta do colchão.'),
      h('div', { class: 'linha' }, h('button', { class: 'bt', onclick: () => guardarOuTirar(app, 1) }, 'Guardar'), saldo > 0 && h('button', { class: 'bt', onclick: () => guardarOuTirar(app, -1) }, 'Tirar')),
      cfg.colchao.deps.length > 0 && h('details', null, h('summary', null, `Movimentos (${cfg.colchao.deps.length})`), h('ul', { class: 'au-movs' }, [...cfg.colchao.deps].reverse().slice(0, 24).map(d => h('li', { class: 'linha' }, h('span', null, dia(d.date)), h('span', { class: 'num empurra' + (d.value < 0 ? ' neg' : '') }, brl(d.value)))))),
      h('p', { class: 'mudo peq' }, 'O colchão é diferente da reserva de emergência: ele só nivela os meses. A reserva, para quem tem renda que varia, costuma ser de 6 a 12 meses de gastos essenciais.')),
    rev && h('p', { class: 'nota' + (rev.tipo === 'baixar' ? ' aviso' : '') }, rev.tipo === 'subir' ? `O colchão está cheio e seus meses melhoraram: dá para subir o salário seguro para ${brl(rev.sugerido)}.` : `O colchão está abaixo de meio salário. Pense em baixar o salário seguro${rev.sugerido ? ` para ${brl(rev.sugerido)}` : ''} até ele se recompor.`,
      ' ', h('button', { class: 'bt txt', onclick: () => { cfg.revisado = hj.slice(0, 7); app.salvar(); } }, 'Ok, revisei')),
    h('details', { class: 'au-como' }, h('summary', null, 'Como a conta é feita'), h('div', { class: 'pilha j' },
      h('p', null, 'Cauteloso: o seu pior mês. Equilibrado: a média dos meses mais fracos (um quarto dos meses; com 12 meses, os 3 piores). Média: todos os meses. Tudo arredondado para baixo em R$ 50.'),
      h('p', null, 'Teria faltado: a Gaveta repete os seus meses passados com o salário escolhido e conta em quantos o colchão não daria conta.'),
      h('p', null, 'Dia de se pagar: usa a renda do mês que já fechou. Se entrou mais que o salário, a diferença vai para o colchão; se entrou menos, sai dele.'),
      h('p', { class: 'mudo peq' }, 'Referências: ', R.FONTES.map(([n, u], i) => [i ? '; ' : '', h('a', { href: u, target: '_blank', rel: 'noopener noreferrer' }, n)]), '. O "Equilibrado" e os limites da revisão são escolhas da Gaveta. Não é recomendação de investimento.'))),
  ];
  const lembrete = resto.find(x => x?.tagName === 'P'); // o aviso de revisão pede ação agora: fica fora do Ver detalhes
  return [inicio, lembrete, seg ? verDetalhes('autonomo-seguro', 'Ver os meses, o jeito de calcular e o colchão', resto.filter(x => x !== lembrete)) : resto];
}

/* ---------- Aba MEI ---------- */
function configMei(app) {
  const m = AU(app).mei;
  return janela('Seu MEI', h('div', { class: 'pilha' },
    h('div', { class: 'grade' },
      campo('Mês de abertura (opcional)', h('input', { type: 'month', name: 'ab', value: m.abertura, max: hoje().slice(0, 7) }), 'No ano de abertura, o limite é proporcional aos meses.'),
      campo('Atividade', h('select', { name: 'at', value: m.atividade }, Object.entries(AC.ATIVIDADES).map(([k, n]) => h('option', { value: k }, n))))),
    h('fieldset', { class: 'au-campos' }, h('legend', null, 'Limite a partir de 2027'),
      h('label', { class: 'au-check' }, h('input', { type: 'radio', name: 'teto', value: 'vigente', checked: m.teto2027 !== 'lc238' }), h('span', null, 'R$ 81 mil por ano (vigente)', h('small', { class: 'mudo peq au-dica' }, 'É o limite em vigor hoje. Fica até sair a confirmação do novo.'))),
      h('label', { class: 'au-check' }, h('input', { type: 'radio', name: 'teto', value: 'lc238', checked: m.teto2027 === 'lc238' }), h('span', null, 'R$ 110 mil em 2027 e R$ 140 mil em 2028 (a confirmar)', h('small', { class: 'mudo peq au-dica' }, 'Lei Complementar 238/2026. Só vale quando a lei do orçamento de 2027 for sancionada com essa renúncia. Confira no Portal do Empreendedor antes de contar com ele.')))),
    campo('Parcela de IBS/CBS no DAS em 2027 (opcional)', dinheiro('ibs', m.ibscbs), 'Deixe em branco até a Receita confirmar o valor.')),
  { ok: 'Salvar', onOk: f => {
    const ab = String(f.get('ab') || ''); if (ab && !/^\d{4}-(0[1-9]|1[0-2])$/.test(ab)) throw new Error('Mês de abertura inválido.');
    const ibs = lerValor(f.get('ibs'), 'IBS/CBS'); if (ibs > 10000) throw new Error('IBS/CBS: no máximo R$ 100,00.');
    Object.assign(m, { abertura: ab, atividade: Object.hasOwn(AC.ATIVIDADES, f.get('at')) ? f.get('at') : 'servico', teto2027: f.get('teto') === 'lc238' ? 'lc238' : 'vigente', ibscbs: ibs });
    AU(app).perfil.mei = true; AU(app).perfil.visto = true; app.salvar(); toast('Dados do MEI salvos.');
  } });
}
function faturamentoExtra(app, ano) {
  const m = AU(app).mei, ms = Array.from({ length: 12 }, (_, i) => `${ano}-${String(i + 1).padStart(2, '0')}`).filter(x => x <= hoje().slice(0, 7));
  return janela(`Faturamento fora do extrato em ${ano}`, h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, 'Vendas em dinheiro ou numa conta que não está na Gaveta também contam para o limite. Some o que entrou em cada mês.'),
    h('div', { class: 'grade' }, ms.map(x => campo(mesCurto(x), dinheiro('m-' + x, m.extra[x]))))),
  { ok: 'Salvar', onOk: f => { for (const x of ms) { const v = lerValor(f.get('m-' + x), mesCurto(x)); if (v) m.extra[x] = v; else delete m.extra[x]; } app.salvar(); toast('Faturamento salvo.'); } });
}
function dasLinha(app, d) {
  const m = AU(app).mei, hj = hoje(), atras = !d.pago && d.venc < hj, emBreve = !d.pago && !atras && d.venc <= R.hojeLocal(new Date(Date.now() + 5 * 864e5));
  return h('li', { class: 'au-das' + (d.pago ? ' pago' : atras ? ' atrasado' : '') },
    h('span', { class: 'pilha j' }, h('strong', null, `Competência ${mesCurto(d.ym).toLowerCase()} ${d.ym.slice(0, 4)}`), h('small', { class: 'mudo' }, `Vence ${dia(d.venc)}${d.aConfirmar ? ' · valor a confirmar' : ''}`)),
    h('strong', { class: 'num' }, brl(d.valor)),
    d.pago ? h('span', { class: 'chip paga' }, 'Pago') : atras ? h('span', { class: 'chip atrasada' }, 'Atrasado') : emBreve ? h('span', { class: 'chip hoje' }, d.venc === hj ? 'Vence hoje' : 'Vence logo') : null,
    h('button', { class: 'bt txt', 'aria-label': `${d.pago ? 'Desmarcar pagamento' : 'Paguei'}: DAS de ${mesNome(d.ym)}`, onclick: () => { const ok = AC.alternaPago(m.pagos, d.ym); app.salvar(); vibra(); toast(ok ? `DAS de ${mesCurto(d.ym).toLowerCase()} marcado como pago.` : 'Pagamento desmarcado.'); } }, d.pago ? 'Desmarcar' : 'Paguei'));
}
let anoMei = 0;
function abaMei(app) {
  const s = app.state, a = AU(app), m = a.mei, hj = hoje(), y = +hj.slice(0, 4);
  if (!a.perfil.mei) return [folha(null, h('p', { class: 'frase' }, 'Você é MEI?'),
    h('p', null, 'Aqui você acompanha o limite de faturamento do ano, o DAS de cada mês e a declaração anual. A Gaveta não emite guia: mostra o valor e o caminho no site da Receita.'),
    h('div', { class: 'linha' }, h('button', { class: 'bt pri', onclick: () => configMei(app) }, 'Sou MEI')))];
  const anos = [y - 1, y].filter(x => !m.abertura || x >= +m.abertura.slice(0, 4)), ano = anos.includes(anoMei) ? anoMei : y;
  const T = AC.teto(s, ano, hj), D = AC.das(s, hj.slice(0, 7)), abertos = AC.dasAbertos(s, hj), anterior = AC.dasn(s, y - 1), mostraDasn = !m.abertura || +m.abertura.slice(0, 4) <= y - 1;
  const pct = Math.round(T.pct), largura = Math.min(100, T.pct / 1.2);
  const topoMei = resumoTela({ rotulo: 'DAS do mês', valor: brl(D.valor), tom: T.situacao === 'dentro' ? null : 'neg',
    frase: `Vence em ${dia(D.venc)}${D.pago ? ', já marcado como pago' : ''}. Limite do ano: ${T.limite ? `${pct}% usado` : brl(T.total) + ' faturados'}.${abertos.length ? ` ${plural(abertos.length, 'DAS anterior em aberto', 'DAS anteriores em aberto')}.` : ''}` });
  const limiteFolha = folha(null, h('div', { class: 'linha au-mei-cab' }, h('p', { class: 'mudo peq' }, [AC.ATIVIDADES[m.atividade], m.abertura && `aberto em ${mesNome(m.abertura).toLowerCase()}`].filter(Boolean).join(' · ')), h('button', { class: 'bt txt empurra', onclick: () => configMei(app) }, 'Ajustar')),
      anos.length > 1 && h('div', { class: 'linha', role: 'group', 'aria-label': 'Ano' }, anos.map(x => h('button', { class: 'bt' + (x === ano ? ' pri' : ''), 'aria-pressed': String(x === ano), onclick: () => { anoMei = x; app.tela(); } }, String(x)))),
      h('p', { class: 'frase' }, `Em ${ano}, você faturou ${brl(T.total)} de ${brl(T.limite)}${T.limite ? ` (${pct}%)` : ''}.`),
      h('div', { class: 'au-termo au-' + T.cor, role: 'progressbar', 'aria-label': 'Quanto já usou do limite do MEI', 'aria-valuemin': 0, 'aria-valuemax': 120, 'aria-valuenow': Math.min(120, pct), id: 'au-termometro' },
        h('i', { style: { width: largura + '%' } }), h('b', { class: 'au-marca', style: { left: (100 / 1.2) + '%' } })),
      h('div', { class: 'legenda au-legenda' }, h('span', null, h('i', { class: 'au-verde' }), 'até 80%'), h('span', null, h('i', { class: 'au-amarelo' }), 'até 100%'), h('span', null, h('i', { class: 'au-laranja' }), 'até 120%'), h('span', null, h('i', { class: 'au-vermelho' }), 'acima')),
      T.proporcional && h('p', { class: 'mudo peq' }, `Limite proporcional ao ano de abertura: ${plural(T.meses, 'mês', 'meses')} × ${brl(T.mensal)}.`),
      T.aConfirmar && h('p', { class: 'nota aviso' }, aConfirmar(), ` Limite de ${brl(T.limite)} pela LC 238/2026, que depende da lei do orçamento de 2027. Até a confirmação, o vigente é R$ 81 mil.`),
      h('p', { class: T.situacao === 'dentro' ? 'mudo' : 'nota aviso' }, AC.seEstourar(T)),
      T.situacao === 'dentro' && ano === y && T.restam > 0 && h('p', null, `Para não passar do limite, cabem até ${brl(T.porMes)} por mês até dezembro.`),
      h('div', { class: 'linha' }, h('button', { class: 'bt', onclick: () => faturamentoExtra(app, ano) }, 'Faturamento fora do extrato'), link(AC.REGRAS.teto.fonte)));
  return [topoMei,
    folha('DAS do mês',
      h('p', null, `DAS de ${mesCurto(D.ym).toLowerCase()}: ${brl(D.valor)}, vence em ${dia(D.venc)}.`, D.aConfirmar && [' ', aConfirmar()]),
      h('p', { class: 'mudo peq' }, [`INSS ${brl(D.inss)} (${m.atividade === 'caminhoneiro' ? 12 : 5}% do salário mínimo de ${brl(D.minimo)})`, D.icms && `ICMS ${brl(D.icms)}`, D.iss && `ISS ${brl(D.iss)}`, D.ibscbs && `IBS/CBS ${brl(D.ibscbs)}`].filter(Boolean).join(' + ') + '. Vence no dia 20 do mês seguinte; se cair em fim de semana ou feriado bancário, no dia útil seguinte.'),
      h('ul', { class: 'au-dases', id: 'au-dases' }, [...abertos.filter(x => x.ym !== D.ym).slice(-2), D].map(d => dasLinha(app, d))),
      abertos.length > 2 && h('div', { class: 'nota aviso pilha j' }, h('p', null, `Há mais ${plural(abertos.length - 2, 'DAS anterior', 'DAS anteriores')} sem a marcação de pago. Se já pagou, marque todos de uma vez. Atrasado tem multa e juros: gere a guia atualizada no PGMEI.`),
        h('div', { class: 'linha' }, h('button', { class: 'bt', onclick: () => { const antes = [...m.pagos], novos = abertos.slice(0, -2).map(d => d.ym); m.pagos = [...new Set([...m.pagos, ...novos])].sort(); app.salvar(); toast(`${plural(novos.length, 'DAS marcado', 'DAS marcados')} como pago.`, false, desfazer(() => { m.pagos = antes; app.salvar(); })); } }, 'Já paguei os anteriores'))),
      abertos.length > 0 && abertos.length <= 2 && h('p', { class: 'nota aviso' }, `${plural(abertos.length, 'DAS em aberto', 'DAS em aberto')} de meses anteriores. Atrasado tem multa e juros: gere a guia atualizada no PGMEI.`),
      h('div', { class: 'linha' }, link(AC.LINKS.pgmei))),
    verDetalhes('autonomo-mei', 'Ver o limite do ano, a declaração anual e as entradas', limiteFolha, mostraDasn && folha('Declaração anual (DASN-SIMEI)',
      h('p', null, `A declaração de ${y - 1} vai até ${dia(anterior.prazo)}, sem prorrogação. Faturamento de ${y - 1} pela Gaveta: ${brl(anterior.total)}.`),
      h('p', { class: 'mudo peq' }, 'Atraso: multa de 2% ao mês sobre os impostos declarados, até 20%, com mínimo de R$ 50 (metade, se entregar antes de ser intimado).'),
      h('div', { class: 'linha' }, h('button', { class: 'bt' + (anterior.entregue ? '' : ' pri'), 'aria-pressed': String(anterior.entregue), onclick: () => { if (anterior.entregue) delete m.dasn[y - 1]; else m.dasn[y - 1] = true; app.salvar(); toast(anterior.entregue ? 'Marcação tirada.' : `DASN de ${y - 1} marcada como entregue.`); } }, anterior.entregue ? 'Entregue ✓' : 'Já entreguei'), link(AC.LINKS.dasn))),
    entradasFolha(app, 'Entradas do MEI', 'Marque o que entrou pelo MEI. Só o que for MEI conta para o limite. As próximas com o mesmo nome já vêm marcadas.', ['mei'])),
    h('p', { class: 'mudo peq' }, `Regras conferidas em ${dia(AC.CONSULTA)}. É estimativa: o DAS de excesso, a mudança para microempresa e casos especiais são com o contador.`),
  ];
}

/* ---------- Aba Carnê-leão ---------- */
function lancarMes(app, ym) {
  const a = AU(app), x = a.carne.meses[ym] || {}, p = a.perfil;
  return janela(`Carnê-leão de ${mesNome(ym).toLowerCase()}`, h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, 'As entradas marcadas na lista já contam. Aqui entra o que não passou pelo extrato e as deduções do mês.'),
    h('fieldset', { class: 'au-campos' }, h('legend', null, 'Recebido fora do extrato'), h('div', { class: 'grade' },
      campo('De pessoa física', dinheiro('pf', x.pf)), p.aluguel && campo('Aluguel', dinheiro('aluguel', x.aluguel)), p.exterior && campo('Do exterior, em reais', dinheiro('exterior', x.exterior), 'Converta pelo dólar de compra do Banco Central, como pede o Carnê-Leão Web.'))),
    h('fieldset', { class: 'au-campos' }, h('legend', null, 'Deduções do mês'), h('div', { class: 'grade' },
      campo('INSS que você pagou', dinheiro('inss', x.inss), 'A guia do INSS de autônomo, paga neste mês.'),
      campo('Livro-caixa', dinheiro('livro', x.livro), 'Despesas para trabalhar, com recibo: aluguel do consultório, material, conta de luz da sala.'),
      p.aluguel && campo('Despesas do aluguel', dinheiro('despAluguel', x.despAluguel), 'IPTU, condomínio e taxa da imobiliária, só se pagos por você, o dono.'),
      campo('Pensão alimentícia paga', dinheiro('pensao', x.pensao), 'Só a decidida por juiz ou escritura.'),
      campo('Dependentes', h('input', { name: 'dep', type: 'number', min: 0, max: 20, inputmode: 'numeric', value: a.carne.dependentes || '', placeholder: '0' }), 'Vale para todos os meses.')))),
  { ok: 'Salvar', onOk: f => {
    const d = String(f.get('dep') || '').trim(), n = d ? +d : 0; if (!(Number.isInteger(n) && n >= 0 && n <= 20)) throw new Error('Dependentes: de 0 a 20.');
    const novo = {}; for (const k of ['pf', 'aluguel', 'exterior', 'inss', 'livro', 'despAluguel', 'pensao']) { const v = f.get(k) == null ? x[k] || 0 : lerValor(f.get(k), k); if (v) novo[k] = v; }
    if (Object.keys(novo).length) a.carne.meses[ym] = novo; else delete a.carne.meses[ym];
    a.carne.dependentes = n; app.salvar(); toast('Mês salvo.');
  } });
}
function abaCarne(app) {
  const s = app.state, a = AU(app), p = a.perfil, hj = hoje(), atual = hj.slice(0, 7);
  if (!(p.pf || p.aluguel || p.exterior)) return [folha(null, h('p', { class: 'frase' }, 'Recebe de pessoa física, aluguel ou do exterior?'),
    h('p', null, 'Quem recebe de pessoa física (sem carteira), aluga imóvel para pessoa física ou recebe do exterior paga o imposto todo mês, pelo carnê-leão. A Gaveta calcula o valor de cada mês e lembra o vencimento.'),
    h('div', { class: 'linha' }, h('button', { class: 'bt pri', onclick: () => perfil(app) }, 'Marcar o que recebo')))];
  const ms = Array.from({ length: 13 }, (_, i) => R.somaMes(atual, i - 12));
  const ym = ms.includes(mesCarneVisto) ? mesCarneVisto : R.somaMes(atual, -1), c = AC.carneMes(s, ym), anoC = AC.carneAno(s, +ym.slice(0, 4));
  const metodo = c.metodo === 'simplificado' ? 'desconto simplificado' : 'deduções';
  const frase = !c.bruto ? `Nada recebido de pessoa física, aluguel ou exterior em ${mesNome(ym).toLowerCase()}.`
    : c.gera ? `Carnê-leão de ${mesNome(ym).toLowerCase()}: ${brl(c.aPagar)}, vence em ${dia(c.venc)}.`
    : c.devido > 0 ? `Imposto de ${brl(c.devido)} em ${mesNome(ym).toLowerCase()}: abaixo de R$ 10, não gera DARF e passa para o mês seguinte.`
    : `Sem imposto em ${mesNome(ym).toLowerCase()}.`;
  const seletor = h('div', { class: 'mes' }, h('select', { 'aria-label': 'Mês do carnê-leão', value: ym, onchange: e => { mesCarneVisto = e.target.value; app.tela(); } }, [...ms].reverse().map(x => h('option', { value: x }, mesNome(x)))));
  const topoCarne = resumoTela({ rotulo: `Carnê-leão de ${mesNome(ym).toLowerCase()}`, valor: brl(c.gera ? c.aPagar : 0), tom: c.gera && !c.pago ? 'neg' : null,
    frase: c.gera ? `Vence em ${dia(c.venc)}${c.pago ? ', já marcado como pago' : ''}. Estimativa; confira no Carnê-Leão Web.` : 'Sem DARF neste mês.' });
  return [topoCarne,
    folha(null, seletor, h('p', { class: 'frase' }, frase),
      c.bruto > 0 && trio([['Recebido', brl(c.bruto)], ['Base de cálculo', brl(c.base)], ['Imposto da tabela', brl(c.tabela)], ['Redução da Lei 15.270', brl(c.reducao)], ['A pagar', brl(c.aPagar)]]),
      c.bruto > 0 && h('p', { class: 'mudo peq' }, `A Gaveta usou ${metodo}, o que deu menos imposto. Com ${c.outro.metodo === 'simplificado' ? 'o desconto simplificado' : 'as deduções'}, seriam ${brl(c.outro.imposto)}.`),
      c.acumulado > 0 && h('p', { class: 'mudo peq' }, `Inclui ${brl(c.acumulado)} de meses anteriores que ficaram abaixo de R$ 10.`),
      !!(anoC.provisorio || anoC.outroAno) && h('p', { class: 'nota aviso' }, aConfirmar(), ` Tabela de ${ym.slice(0, 4)} ainda não publicada: a conta usa a de 2026.`),
      h('div', { class: 'linha' }, h('button', { class: 'bt pri', onclick: () => lancarMes(app, ym) }, 'Lançar valores e deduções do mês'),
        c.gera && h('button', { class: 'bt', 'aria-pressed': String(c.pago), onclick: () => { const ok = AC.alternaPago(a.carne.pagos, ym); app.salvar(); vibra(); toast(ok ? 'Carnê-leão marcado como pago.' : 'Pagamento desmarcado.'); } }, c.pago ? 'Pago ✓' : 'Paguei'))),
    verDetalhes('autonomo-carne', 'Ver os números para o site, o ano e as entradas', c.bruto > 0 && folha('Números para o Carnê-Leão Web',
      h('ul', { class: 'au-numeros' }, [c.pf && ['Trabalho não assalariado (pessoa física)', c.pf], c.aluguel && ['Aluguéis', c.aluguel], c.exterior && ['Rendimentos do exterior', c.exterior],
        c.deducoes.inss && ['Previdência oficial (INSS)', c.deducoes.inss], c.deducoes.dependentes && [`Dependentes (${a.carne.dependentes})`, c.deducoes.dependentes], c.deducoes.pensao && ['Pensão alimentícia', c.deducoes.pensao],
        c.deducoes.livro && ['Livro-caixa', c.deducoes.livro], c.deducoes.despAluguel && ['Despesas do aluguel (IPTU, condomínio, administração)', c.deducoes.despAluguel],
        ['Imposto a pagar (DARF, código 0190)', c.aPagar]].filter(Boolean).map(([n, v]) => h('li', { class: 'linha' }, h('span', null, n), h('strong', { class: 'num empurra' }, brl(v))))),
      h('ol', { class: 'passos-num' }, h('li', null, 'Entre no Carnê-Leão Web com a sua conta gov.br.'), h('li', null, 'Em Rendimentos e em Deduções, lance os valores acima no mês certo.'), h('li', null, 'Em DARF, gere a guia do mês e pague até o vencimento.')),
      h('p', { class: 'mudo peq' }, 'O próprio Carnê-Leão Web escolhe entre deduções e desconto simplificado. Se os números diferirem, vale o do site oficial.'),
      h('div', { class: 'linha' }, link(AC.LINKS.carne))),
    folha(`Ano de ${anoC.ano}`, h('ul', { class: 'au-ano', id: 'au-ano' }, anoC.meses.filter(x => x.temDados).map(x => h('li', { class: 'linha' + (x.ym === ym ? ' atual' : '') },
      h('button', { class: 'bt txt', onclick: () => { mesCarneVisto = x.ym; app.tela(); } }, mesCurto(x.ym)), h('span', { class: 'mudo peq' }, `recebido ${brl(x.bruto)}`),
      h('strong', { class: 'num empurra' }, x.gera ? brl(x.aPagar) : x.passa ? 'passa' : 'R$ 0'), x.gera && h('span', { class: 'chip' + (x.pago ? ' paga' : x.venc < hj ? ' atrasada' : '') }, x.pago ? 'pago' : x.venc < hj ? 'atrasado' : `vence ${dia(x.venc).slice(0, 5)}`)))),
      !anoC.meses.some(x => x.temDados) && h('p', { class: 'vazio' }, 'Nenhum mês com valores neste ano.'),
      anoC.total > 0 && h('p', null, `Total do ano: ${brl(anoC.total)}.`)),
    entradasFolha(app, 'De onde veio cada entrada', 'Marque o que veio de pessoa física, aluguel ou exterior. Salário de empresa e aluguel pago por empresa não entram no carnê-leão.', ['pf', 'aluguel', 'exterior'])),
    h('p', { class: 'mudo peq' }, `Cálculo pela tabela mensal e pela redução da Lei 15.270/2025 (IN RFB 1.500/2014, arts. 53 a 56). Do exterior: a lei manda converter pelo dólar de compra do Banco Central do último dia útil da 1ª quinzena do mês anterior. Regras conferidas em ${dia(AC.CONSULTA)}. A Gaveta não emite DARF.`),
  ];
}

/* ---------- Tela ---------- */
function tela(app, t) {
  const p = app.params || {}, a = AU(app), abas = ABAS.map(([k]) => k);
  if (!a.perfil.visto && !p.aba) return [cab(t), boasVindas(app)];
  const padrao = a.perfil.mei ? 'mei' : (a.perfil.pf || a.perfil.aluguel || a.perfil.exterior) ? 'carne' : 'seguro', aba = abas.includes(p.aba) ? p.aba : padrao;
  const nav = h('div', { class: 'abas au-abas', role: 'tablist', 'aria-label': 'Partes desta tela' }, ABAS.map(([k, n]) => h('button', { type: 'button', role: 'tab', id: 'au-aba-' + k, 'aria-selected': String(k === aba), 'aria-controls': 'au-painel', onclick: () => { if (k !== aba) app.ir('autonomo', { aba: k }); } }, n)));
  const corpo = aba === 'mei' ? abaMei(app) : aba === 'carne' ? abaCarne(app) : abaSeguro(app);
  return [cab(t, h('button', { type: 'button', class: 'bt txt', onclick: () => perfil(app) }, 'O que serve para mim')), nav, h('div', { class: 'pilha au', role: 'tabpanel', id: 'au-painel', 'aria-labelledby': 'au-aba-' + aba }, corpo)];
}

export const TELAS = { autonomo: ['Autônomo e MEI', tela] };
export const FERR = [['autonomo', 'Autônomo e MEI', 'Salário seguro para quem tem renda que varia, o limite e o DAS do MEI e o imposto do carnê-leão, com os vencimentos.']];

/** Visão geral: um DAS ou carnê-leão vencendo, o limite do MEI perto do fim e o dia de se pagar. No máximo 2. */
export function avisos(app) {
  const s = app.state, a = s.autonomo; if (!a) return [];
  const hj = hoje(), em = n => R.hojeLocal(new Date(new Date(hj + 'T12:00:00').getTime() + n * 864e5)), out = [], vai = aba => () => app.ir('autonomo', { aba });
  if (a.perfil.mei) {
    const d = [...AC.dasAbertos(s, hj), AC.das(s, R.somaMes(hj.slice(0, 7), -1))].find(x => !x.pago && x.venc <= em(3));
    if (d) out.push([d.venc < hj ? `O DAS de ${mesCurto(d.ym).toLowerCase()} está atrasado.` : `O DAS de ${mesCurto(d.ym).toLowerCase()} vence ${d.venc === hj ? 'hoje' : 'em ' + dia(d.venc)}: ${brl(d.valor)}.`, 'Ver o DAS', vai('mei')]);
    const T = AC.teto(s, +hj.slice(0, 4), hj); if (T.limite && T.pct >= 80) out.push([T.pct > 100 ? 'O faturamento do MEI passou do limite do ano.' : `Você já usou ${Math.round(T.pct)}% do limite do MEI deste ano.`, 'Ver o limite', vai('mei')]);
  }
  if (a.perfil.pf || a.perfil.aluguel || a.perfil.exterior) {
    const c = AC.carneMes(s, R.somaMes(hj.slice(0, 7), -1));
    if (c?.gera && !c.pago && c.venc >= hj && c.venc <= em(5)) out.push([`O carnê-leão de ${mesCurto(c.ym).toLowerCase()} vence ${c.venc === hj ? 'hoje' : 'em ' + dia(c.venc)}: ${brl(c.aPagar)}.`, 'Ver o carnê-leão', vai('carne')]);
  }
  const rv = s.rendaVaria;
  if (rv?.ativo) { let d = null; try { d = R.diaDePagar(s, hj.slice(0, 7), hj); } catch {} if (d && !d.resolvido && !d.semDados && hj >= d.data && (d.guardar || d.tirar)) out.push([d.guardar ? `Dia de se pagar: guarde ${brl(d.guardar)} no colchão.` : `Dia de se pagar: tire ${brl(d.tirar)} do colchão para completar o salário.`, 'Ver o salário seguro', vai('seguro')]); }
  return out.slice(0, 2);
}

/* ---------- Plano do mês: modo crise e renda que varia ---------- */
/**
 * Partes do Plano do mês para planejar.js. Com o modo crise ligado (state.pouso.crise.ativo), devolve a faixa "Modo crise ligado"
 * com o botão para desligar e o plano só com o essencial; senão null (o plano normal segue como está).
 */
export function planoEmCrise(app, ym) {
  const s = app.state; if (!P.emCrise(s)) return null;
  const r = P.planoCrise(s, ym), met = P.METODOS[P.metodoAtual(s)]?.nome;
  const desliga = () => { P.desligaCrise(s); app.salvar(); toast('Modo crise desligado. O plano voltou ao que era.', false, desfazer(() => { if (s.pouso?.crise) s.pouso.crise.ativo = true; app.salvar(); })); };
  const faixa = h('div', { class: 'au-crise', role: 'status', id: 'faixa-crise' }, h('div', { class: 'pilha j' }, h('strong', null, 'Modo crise ligado'),
    h('span', { class: 'peq' }, `O plano mostra só o essencial${r.desde ? `, desde ${dia(r.desde)}` : ''}.${met ? ` O seu método (${met}) e o que você personalizou continuam guardados.` : ''}`)),
    h('button', { type: 'button', class: 'bt', onclick: desliga }, 'Desligar o modo crise'));
  const linhas = r.linhas.map(l => { const p = l.alvo ? l.real / l.alvo * 100 : l.real ? 100 : 0;
    return h('li', { class: 'au-crise-linha' }, h('div', { class: 'linha' }, h('span', null, l.nome), h('span', { class: 'num empurra' }, l.alvo ? `${brl(l.real)} de ${brl(l.alvo)}` : `${brl(l.real)} (sem limite)`)),
      h('div', { class: 'medidor' + (l.alvo && l.real > l.alvo ? ' passou' : '') }, h('i', { style: { width: Math.min(100, p) + '%' } }))); });
  return [faixa,
    folha(null, h('p', { class: 'frase' }, r.resta >= 0 ? `No essencial, ainda cabem ${brl(r.resta)} este mês.` : `O essencial passou ${brl(-r.resta)} do limite este mês.`),
      trio([['Essencial', brl(r.essencial)], r.dividas > 0 && ['Mínimo das dívidas', brl(r.dividas)], ['Total do mês na crise', brl(r.total)], ['Renda considerada', brl(r.renda.valor)]])),
    folha('Só o essencial', r.linhas.length ? h('ul', { class: 'pilha j', id: 'crise-linhas' }, linhas) : h('p', { class: 'vazio' }, 'Nenhum centro essencial escolhido. Escolha os essenciais em Reserva e caixinhas.'),
      r.semHistorico && h('p', { class: 'mudo peq' }, 'Sem meses anteriores para calcular o limite de cada centro: os limites aparecem quando houver lançamentos.'),
      h('p', { class: 'mudo peq' }, 'Limite de cada centro: o valor do meio dos últimos meses, arredondado para cima em R$ 10.'),
      r.fora.length > 0 ? h('div', { class: 'pilha j' }, h('p', { class: 'nota aviso' }, `Fora do essencial saíram ${brl(r.foraTotal)} este mês. No modo crise, o ideal é segurar esses gastos.`),
        h('ul', { class: 'ex-lista' }, r.fora.slice(0, 6).map(l => h('li', null, h('span', null, l.nome), h('strong', { class: 'num' }, brl(l.real))))))
        : h('p', { class: 'mudo' }, 'Nada saiu fora do essencial este mês.'),
      h('div', { class: 'linha' }, h('button', { class: 'bt txt', onclick: () => app.ir('pouso') }, 'Ver a pista de pouso'))),
  ];
}
/** Botão "Minha renda muda todo mês" para a janela de renda do plano (abre o salário seguro). */
export const botaoRendaVaria = app => h('button', { type: 'button', class: 'bt txt', onclick: () => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); app.ir('autonomo', { aba: 'seguro' }); } }, 'Minha renda muda todo mês');
