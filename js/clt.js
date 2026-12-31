// Tela "Salário, férias, 13º e rescisão": calculadoras do trabalhador com carteira assinada, explicadas para quem nunca viu um holerite por dentro.
import { h, brl, dec, dia, plural, toast, campo, confirmar, tabela, resumoTela, verDetalhes } from './ui.js';
import { parseMoney } from './parsers.js';
import { termo } from './glossario.js';
import { avisoEstimativa } from './legal.js';
import * as C from './clt-calc.js';
import * as H from './holerite-calc.js';

const cab = t => h('div', { class: 'cab' }, h('h1', null, t));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const reais = c => c ? (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
const p1 = n => dec(n, 1) + '%';
const hoje = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
/** Lê "1.250,00" em centavos. Vazio: 0. Inválido: null. */
const le = v => { const s = String(v ?? '').trim(); if (!s) return 0; const n = parseMoney(s); return n == null || n < 0 ? null : n; };
const dinheiro = (id, c, rotulo, extra = {}) => h('input', { id, inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', value: reais(c), 'aria-label': rotulo, ...extra });
const numero = (id, v, min, max, rotulo) => h('input', { id, type: 'number', inputmode: 'numeric', min, max, step: 1, value: v, 'aria-label': rotulo });
const caixa = (id, marcado, texto, onchange) => h('label', { class: 'clt-caixa' }, h('input', { type: 'checkbox', id, checked: marcado, onchange }), texto);
/** "O que é isso?" que abre uma explicação curta no lugar. */
const explica = (titulo, ...ps) => h('details', { class: 'clt-explica' }, h('summary', null, titulo), h('div', { class: 'pilha j' }, ps.map(p => typeof p === 'string' ? h('p', null, p) : p)));
/** Linha da conta: nome, valor e uma etiqueta (isento, desconto...). */
const linha = (nome, valor, { sinal = '', cls = '', etiqueta, nota } = {}) => h('li', { class: 'clt-l ' + cls },
  h('span', { class: 'clt-n' }, nome, etiqueta && h('span', { class: 'clt-tag' }, etiqueta), nota && h('small', { class: 'mudo peq' }, nota)), h('span', { class: 'clt-v num' }, sinal + brl(valor)));
const conta = (...ls) => h('ul', { class: 'clt-conta' }, ls.flat().filter(Boolean));
const ABAS = [['salario', 'Salário líquido'], ['holerite', 'Conferir holerite'], ['ferias', 'Férias'], ['decimo', '13º salário'], ['rescisao', 'Rescisão']];
const AVISO = 'Simulação com as regras gerais da CLT. Convenção coletiva, acordo da empresa, faltas, afastamentos e outros casos especiais podem mudar os valores. Confira sempre o seu holerite ou o termo de rescisão.';

// Entradas lembradas no cofre (state.clt) e as desta visita (memória da tela, não gravadas).
const mem = { he50: '', he100: '', jornada: C.divisorJornada(), dias: 30, vende: false, adiantar: false, meses: 12, tipo: 'semJusta', admissao: '', saida: '', aviso: 'indenizado', vencidas: 0, dobro: false, fgts: 0, adiant13: 0 };
let tSalva;
const guarda = app => { clearTimeout(tSalva); tSalva = setTimeout(() => { try { app.session.save(); } catch {} }, 1200); };
const base = app => (app.state.clt ||= C.normaliza({}).clt);

function tela(app, t) {
  const aba = ABAS.some(([k]) => k === app.params.aba) ? app.params.aba : 'salario', T = C.tabela();
  const corpo = h('div', { class: 'pilha clt-corpo' }), botoes = [];
  const mostra = k => {
    app.params = { ...app.params, aba: k };
    botoes.forEach(b => b.setAttribute('aria-selected', String(b.dataset.k === k)));
    corpo.replaceChildren(...[{ salario, holerite, ferias, decimo, rescisao }[k](app, T)].flat().filter(Boolean));
  };
  const lista = h('div', { class: 'abas clt-abas', role: 'tablist', 'aria-label': 'Calculadoras do trabalhador' }, ABAS.map(([k, n]) => { const b = h('button', { type: 'button', role: 'tab', id: 'clt-aba-' + k, 'data-k': k, onclick: () => mostra(k) }, n); botoes.push(b); return b; }));
  mostra(aba);
  return [cab(t), h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, 'Para quem trabalha com carteira assinada (CLT). Digite o salário que está na carteira e veja quanto cai na conta, quanto vêm as férias e o 13º e o que entra numa rescisão. Tudo é calculado aqui no aparelho.'),
    T.outroAno > 0 ? h('p', { class: 'nota aviso' }, `A confirmar: as tabelas de ${T.outroAno} ainda não estão no app. As contas usam as de ${T.ano}, então os valores podem mudar um pouco.`)
      : T.provisorio && h('p', { class: 'nota aviso clt-provisorio' }, `A confirmar: o salário mínimo de ${T.ano} (${brl(T.salarioMinimo)}) já está no app, mas as faixas do INSS e a tabela do imposto de renda de ${T.ano} ainda não saíram. Até sair, as contas usam as de ${T.ano - 1}, e o resultado pode mudar alguns reais.`),
    lista, corpo, rodape(T))];
}

/* ---------- Salário líquido ---------- */
/** Topo de cada aba: o número principal, redesenhado a cada conta. */
const topoAba = () => h('div', { class: 'clt-topo', 'aria-live': 'polite' });
function salario(app, T) {
  const b = base(app), saida = h('div', { class: 'pilha', 'aria-live': 'polite' }), erro = h('div', { role: 'alert' }), topo = topoAba();
  const f = {
    bruto: dinheiro('clt-bruto', b.salario, 'Salário bruto', { placeholder: '3.000,00' }), dep: numero('clt-dep', b.dependentes, 0, 20, 'Dependentes'),
    pensao: dinheiro('clt-pensao', b.pensao, 'Pensão alimentícia'), outros: dinheiro('clt-outros', b.outros, 'Outros descontos'), vtCusto: dinheiro('clt-vtcusto', b.vtCusto, 'Custo do vale-transporte no mês'),
    he50: numero('clt-he50', mem.he50, 0, 200, 'Horas extras a 50%'), he100: numero('clt-he100', mem.he100, 0, 200, 'Horas extras a 100%'), jornada: numero('clt-jornada', mem.jornada, 1, 300, 'Jornada mensal em horas'),
  };
  const vt = caixa('clt-vt', b.vt, 'Desconto de vale-transporte (até 6% do salário)', () => calcula());
  const calcula = () => {
    const v = { bruto: le(f.bruto.value), pensao: le(f.pensao.value), outros: le(f.outros.value), vtCusto: le(f.vtCusto.value) }, dep = +f.dep.value || 0, he50 = +f.he50.value || 0, he100 = +f.he100.value || 0, jornada = +f.jornada.value || C.divisorJornada();
    const falta = [[v.bruto != null, 'o salário bruto'], [v.pensao != null, 'a pensão'], [v.outros != null, 'os outros descontos'], [v.vtCusto != null, 'o custo do vale-transporte'], [Number.isInteger(dep) && dep >= 0 && dep <= 20, 'os dependentes (0 a 20)'], [he50 >= 0 && he100 >= 0 && he50 <= 200 && he100 <= 200, 'as horas extras (0 a 200)'], [jornada >= 1 && jornada <= 300, 'a jornada mensal']].filter(([ok]) => !ok).map(([, n]) => n);
    if (falta.length) { erro.replaceChildren(h('p', { class: 'nota erro' }, `Confira ${falta.join(', ')}. Use valores como 3.000,00.`)); return; }
    erro.replaceChildren();
    Object.assign(b, { salario: v.bruto, dependentes: dep, pensao: v.pensao, outros: v.outros, vt: vt.querySelector('input').checked, vtCusto: v.vtCusto }); Object.assign(mem, { he50: f.he50.value, he100: f.he100.value, jornada }); guarda(app);
    if (!v.bruto) { topo.replaceChildren(); saida.replaceChildren(h('p', { class: 'vazio' }, 'Digite o salário bruto, o valor da carteira antes dos descontos, para ver a conta.')); return; }
    const x = C.salarioLiquido({ bruto: v.bruto, dependentes: dep, pensao: v.pensao, outros: v.outros, vt: b.vt, vtCusto: v.vtCusto, he50, he100, jornada }, T);
    topo.replaceChildren(resumoTela({ rotulo: 'Salário líquido estimado', valor: brl(x.liquido), tom: 'pos', frase: `De ${brl(x.bruto + (x.extras || 0))} bruto saem ${brl(x.bruto + (x.extras || 0) - x.liquido)} de descontos. Estimativa; confira o holerite.` }));
    saida.replaceChildren(...resultadoSalario(app, x, T).filter(Boolean));
  };
  for (const el of Object.values(f)) el.addEventListener('input', calcula);
  calcula();
  return [topo, folha('Seus dados',
    h('div', { class: 'duas' },
      campo('Salário bruto (o da carteira)', f.bruto, 'O valor antes de qualquer desconto, como está no contrato.'),
      campo('Dependentes para o imposto de renda', f.dep, 'Filhos, cônjuge e outros que você declara. Cada um baixa a base do imposto em ' + brl(T.irrf.dependente) + '.'),
      campo('Pensão alimentícia paga (se houver)', f.pensao, 'Só a fixada pela Justiça ou em escritura. Também abate do imposto.'),
      campo('Outros descontos do holerite', f.outros, 'Plano de saúde, odontológico, refeição, empréstimo consignado. Não mudam o imposto do mês.')),
    vt, campo('Custo da passagem no mês (opcional)', f.vtCusto, 'Se a passagem custar menos que 6% do salário, o desconto é só o custo dela.'),
    h('details', { class: 'clt-extra' }, h('summary', null, 'Teve horas extras? (opcional)'), h('div', { class: 'trio' },
      campo('Horas a 50%', f.he50, 'Dias de semana. A hora vale 1,5 vez a normal.'), campo('Horas a 100%', f.he100, 'Domingos e feriados, em geral.'), campo('Jornada mensal (horas)', f.jornada, `Hoje o padrão é ${C.divisorJornada()}: 220 até 2026 (44 horas por semana), 210 a partir de 1º/1/2027 (42 horas) e 200 a partir de 16/12/2027 (40 horas), pela EC 141/2026. Se o seu contrato tem outra jornada, use a dele.`)),
      h('p', { class: 'mudo peq' }, 'O valor da hora é o salário dividido pela jornada mensal. O reflexo das horas extras no descanso semanal remunerado (DSR) não entra nesta conta, então o holerite pode vir um pouco maior.')),
    erro), saida];
}

function resultadoSalario(app, x, T) {
  const I = x.inss, R = x.irrf, s = app.state;
  return [folha('Quanto cai na conta',
    h('p', { class: 'frase' }, `Seu salário líquido fica em torno de ${brl(x.liquido)}.`),
    conta(linha('Salário bruto', x.bruto), x.extras > 0 && linha('Horas extras', x.extras, { sinal: '+ ' }),
      linha(['INSS ', h('span', { class: 'mudo peq' }, '(aposentadoria e benefícios)')], I.valor, { sinal: '− ', cls: 'menos' }),
      linha(['Imposto de renda ', h('span', { class: 'mudo peq' }, '(retido na fonte)')], R.valor, { sinal: '− ', cls: 'menos' }),
      x.vt > 0 && linha('Vale-transporte', x.vt, { sinal: '− ', cls: 'menos' }), x.pensao > 0 && linha('Pensão alimentícia', x.pensao, { sinal: '− ', cls: 'menos' }),
      x.outros > 0 && linha('Outros descontos', x.outros, { sinal: '− ', cls: 'menos' }), linha('Salário líquido', x.liquido, { cls: 'total' })),
    h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt pri', onclick: () => usarNoPlano(app, x.liquido) }, 'Usar este salário no planejamento do mês')),
    s.plan.income === x.liquido && h('p', { class: 'mudo peq' }, 'Este já é o valor usado como renda no planejamento do mês.')),
  verDetalhes('clt-salario', 'Ver quanto cada desconto pesa e como foram calculados', folha('Quanto cada desconto pesa', h('ul', { class: 'pilha j clt-pesos' }, C.pesos(x).map(t => h('li', null, t)))),
  folha('Como o INSS foi calculado',
    h('p', null, 'O INSS é a contribuição para a Previdência Social. É ela que garante aposentadoria, auxílio-doença, salário-maternidade e pensão para a família. A empresa desconta do salário e repassa ao governo.'),
    h('p', null, `A tabela é progressiva: o salário é cortado em faixas e cada pedaço paga a alíquota da sua faixa. ${I.noTeto ? `Seu salário passa do teto (${brl(T.inss.teto)}), então o desconto para no valor máximo.` : 'Assim ninguém paga 14% sobre o salário inteiro.'}`),
    conta(I.faixas.map(fx => linha(`De ${brl(fx.de)} a ${brl(fx.ate)}: ${p1(fx.aliq)}`, fx.valor)), linha('INSS do mês', I.valor, { cls: 'total' })),
    h('p', { class: 'mudo peq' }, `Alíquota efetiva: ${p1(I.efetiva)} do salário bruto.`)),
  folha('Como o imposto de renda foi calculado',
    h('p', null, 'O imposto de renda do salário é descontado todo mês pela empresa, por isso se chama retido na fonte. Ele é uma antecipação: em abril do ano seguinte, a ', termo('declaracao-ir', 'declaração anual'), ' acerta as contas e pode devolver ou cobrar uma diferença.'),
    h('p', null, `A Receita deixa a empresa usar o que for melhor para você entre dois caminhos: abater as deduções legais (INSS, ${brl(T.irrf.dependente)} por dependente e a pensão) ou um desconto simplificado fixo de ${brl(T.irrf.simplificado)}.`),
    conta(linha('Base com deduções legais', R.legal.base, { etiqueta: R.metodo === 'legal' ? 'usada' : null, nota: `Imposto pela tabela: ${brl(R.legal.imposto)}` }), linha('Base com desconto simplificado', R.simples.base, { etiqueta: R.metodo === 'simplificado' ? 'usada' : null, nota: `Imposto pela tabela: ${brl(R.simples.imposto)}` })),
    h('p', null, R.imposto > 0 ? `Na base de ${brl(R.base)}, a faixa é de ${p1(R.aliq)} e o imposto pela tabela dá ${brl(R.imposto)}.` : `A base de ${brl(R.base)} fica na faixa isenta (até ${brl(T.irrf.faixas[0][0])}).`),
    R.reducao > 0 && h('p', null, `Desde janeiro de 2026, a Lei 15.270/2025 dá uma redução para quem ganha até ${brl(T.reducao.ate)} por mês. Até ${brl(T.reducao.isentoAte)} o imposto zera; acima disso a redução vai diminuindo. No seu caso ela tira ${brl(R.reducao)}, e o imposto fica em ${brl(R.valor)}.`),
    R.reducao === 0 && R.imposto > 0 && x.total > T.reducao.ate && h('p', { class: 'mudo' }, `A redução da Lei 15.270/2025 só vale para quem ganha até ${brl(T.reducao.ate)} por mês, então não entra no seu caso.`),
    tabela(['Base de cálculo', 'Alíquota', 'Parcela a deduzir'], T.irrf.faixas.map(([lim, a, d], i) => [i === 0 ? `Até ${brl(lim)}` : lim === Infinity ? `Acima de ${brl(T.irrf.faixas[i - 1][0])}` : `De ${brl(T.irrf.faixas[i - 1][0] + 1)} a ${brl(lim)}`, a ? p1(a) : 'Isento', d ? brl(d) : '—'])),
    explica('O que é a parcela a deduzir?', 'É um valor fixo que a tabela tira do imposto para que cada alíquota só pese sobre a parte da base que está dentro da faixa. É o mesmo efeito das faixas do INSS, só que numa conta só.', 'Exemplo: com base de R$ 4.000,00, a faixa é 22,5%. 22,5% de R$ 4.000,00 dá R$ 900,00; menos a parcela de R$ 675,49, o imposto pela tabela é R$ 224,51.'))),
  ];
}

async function usarNoPlano(app, valor) {
  const s = app.state, atual = s.plan.income;
  if (!await confirmar('Usar no planejamento do mês', `A renda do planejamento do mês passa a ser ${brl(valor)}, o salário líquido calculado aqui. ${atual ? `Hoje ela está em ${brl(atual)}.` : 'Hoje ela está em branco, e o app usa as receitas lançadas no mês.'} Você pode mudar quando quiser em Planejamento do mês.`, 'Usar este valor', false)) return;
  s.plan.income = valor; app.salvar(); toast('Pronto: o planejamento do mês usa este salário como renda.');
}

/* ---------- Férias ---------- */
function ferias(app, T) {
  const b = base(app), saida = h('div', { class: 'pilha', 'aria-live': 'polite' }), erro = h('div', { role: 'alert' }), topo = topoAba();
  const f = { sal: dinheiro('clt-f-sal', b.salario, 'Salário bruto', { placeholder: '3.000,00' }), media: dinheiro('clt-f-media', b.media, 'Média de horas extras e adicionais'), dep: numero('clt-f-dep', b.dependentes, 0, 20, 'Dependentes'), dias: numero('clt-f-dias', mem.dias, 5, 30, 'Dias de descanso') };
  const vende = caixa('clt-f-vende', mem.vende, 'Vender 10 dias (abono pecuniário)', () => { if (vende.querySelector('input').checked && +f.dias.value > 20) f.dias.value = 20; calcula(); });
  const adiant = caixa('clt-f-13', mem.adiantar, 'Receber a 1ª parcela do 13º junto com as férias', () => calcula());
  const calcula = () => {
    const sal = le(f.sal.value), media = le(f.media.value), dep = +f.dep.value || 0, dias = +f.dias.value, vd = vende.querySelector('input').checked, max = vd ? 20 : 30;
    const falta = [[sal != null, 'o salário'], [media != null, 'a média'], [Number.isInteger(dep) && dep >= 0 && dep <= 20, 'os dependentes (0 a 20)'], [Number.isInteger(dias) && dias >= 5 && dias <= max, `os dias de descanso (de 5 a ${max}${vd ? ', porque 10 foram vendidos' : ''})`]].filter(([ok]) => !ok).map(([, n]) => n);
    if (falta.length) { erro.replaceChildren(h('p', { class: 'nota erro' }, `Confira ${falta.join(', ')}.`)); return; }
    erro.replaceChildren();
    Object.assign(b, { salario: sal, media, dependentes: dep }); Object.assign(mem, { dias, vende: vd, adiantar: adiant.querySelector('input').checked }); guarda(app);
    if (!sal) { topo.replaceChildren(); saida.replaceChildren(h('p', { class: 'vazio' }, 'Digite o salário bruto para ver quanto vêm as férias.')); return; }
    const x = C.ferias({ salario: sal, media, dias, vende: vd, dependentes: dep, adiantar13: mem.adiantar }, T);
    topo.replaceChildren(resumoTela({ rotulo: 'Férias líquidas estimadas', valor: brl(x.liquido), tom: 'pos', frase: `${plural(x.dias, 'dia', 'dias')} de descanso${x.abono > 0 ? ', com 10 dias vendidos' : ''}. Pagas até 2 dias antes de começarem. Estimativa; confira.` }));
    saida.replaceChildren(folha('Quanto você recebe',
      h('p', { class: 'frase' }, `As férias rendem cerca de ${brl(x.liquido)} líquidos.`),
      conta(linha(`Férias (${plural(x.dias, 'dia', 'dias')} de descanso)`, x.valor, { nota: x.dias < 30 && !vd ? 'Férias divididas: esta é só uma das partes.' : null }), linha('1/3 constitucional', x.terco, { sinal: '+ ', nota: 'A Constituição garante um terço a mais sobre as férias.' }),
        x.abono > 0 && linha('Abono pecuniário (10 dias vendidos)', x.abono, { sinal: '+ ', etiqueta: 'sem INSS e sem IR' }), x.tercoAbono > 0 && linha('1/3 sobre o abono', x.tercoAbono, { sinal: '+ ', etiqueta: 'sem INSS e sem IR' }),
        x.adiant13 > 0 && linha('1ª parcela do 13º', x.adiant13, { sinal: '+ ', etiqueta: 'sem descontos agora' }),
        linha('INSS sobre férias + 1/3', x.inss.valor, { sinal: '− ', cls: 'menos' }), linha('Imposto de renda sobre férias + 1/3', x.irrf.valor, { sinal: '− ', cls: 'menos', nota: x.irrf.reducao > 0 ? `Já com a redução da Lei 15.270/2025 (${brl(x.irrf.reducao)}).` : null }),
        linha('Total líquido', x.liquido, { cls: 'total' })),
      verDetalhes('clt-ferias', 'Ver as regras e os avisos', h('p', { class: 'mudo' }, 'O dinheiro das férias deve ser pago até 2 dias antes de elas começarem (art. 145 da CLT). Lembre que ele adianta o salário desse período: no mês seguinte o holerite vem menor, porque os dias de férias já foram pagos.'),
      x.adiant13 > 0 && h('p', { class: 'mudo' }, 'A 1ª parcela do 13º vem sem desconto agora. O INSS e o imposto do 13º inteiro saem da 2ª parcela, em dezembro.'),
      h('p', { class: 'nota aviso' }, 'O imposto das férias é calculado à parte do salário do mês, como mostra a conta acima. A Receita não diz nas páginas que consultei como a redução da Lei 15.270/2025 entra nas férias; o app aplica a redução sobre o valor das férias + 1/3. A empresa pode juntar as férias com o salário do mês no INSS, então o holerite pode vir alguns reais diferente.'))));
  };
  for (const el of Object.values(f)) el.addEventListener('input', calcula);
  calcula();
  return [topo, folha('Suas férias',
    h('div', { class: 'duas' }, campo('Salário bruto', f.sal), campo('Média de horas extras, comissões e adicionais', f.media, 'A média do que variou nos últimos 12 meses. Deixe em branco se o salário é fixo.'),
      campo('Dependentes para o imposto de renda', f.dep), campo('Dias de descanso', f.dias, 'Até 30. As férias podem ser divididas em até 3 partes: uma com 14 dias ou mais e as outras com 5 ou mais.')),
    h('div', { class: 'pilha j' }, vende, adiant), erro,
    explica('O que é vender 10 dias?', 'A lei deixa trocar um terço das férias por dinheiro: você descansa 20 dias, trabalha os outros 10 e recebe esses 10 dias a mais, com o terço deles. Esse valor se chama abono pecuniário.', 'O pedido tem de ser feito até 15 dias antes de completar o ano de trabalho que dá direito às férias (art. 143 da CLT). O abono não tem desconto de INSS nem de imposto de renda.', h('p', null, 'Por isso ele entra como ', termo('rendimentos-isentos', 'rendimento isento'), ' na declaração.'))),
  saida];
}

/* ---------- 13º salário ---------- */
function decimo(app, T) {
  const b = base(app), saida = h('div', { class: 'pilha', 'aria-live': 'polite' }), erro = h('div', { role: 'alert' }), topo = topoAba();
  const f = { sal: dinheiro('clt-d-sal', b.salario, 'Salário bruto', { placeholder: '3.000,00' }), media: dinheiro('clt-d-media', b.media, 'Média de horas extras e adicionais'), dep: numero('clt-d-dep', b.dependentes, 0, 20, 'Dependentes'), meses: numero('clt-d-meses', mem.meses, 1, 12, 'Meses trabalhados no ano') };
  const calcula = () => {
    const sal = le(f.sal.value), media = le(f.media.value), dep = +f.dep.value || 0, meses = +f.meses.value;
    const falta = [[sal != null, 'o salário'], [media != null, 'a média'], [Number.isInteger(dep) && dep >= 0 && dep <= 20, 'os dependentes (0 a 20)'], [Number.isInteger(meses) && meses >= 1 && meses <= 12, 'os meses trabalhados (1 a 12)']].filter(([ok]) => !ok).map(([, n]) => n);
    if (falta.length) { erro.replaceChildren(h('p', { class: 'nota erro' }, `Confira ${falta.join(', ')}.`)); return; }
    erro.replaceChildren(); Object.assign(b, { salario: sal, media, dependentes: dep }); mem.meses = meses; guarda(app);
    if (!sal) { topo.replaceChildren(); saida.replaceChildren(h('p', { class: 'vazio' }, 'Digite o salário bruto para ver o 13º.')); return; }
    const x = C.decimo({ salario: sal, media, meses, dependentes: dep }, T);
    topo.replaceChildren(resumoTela({ rotulo: '13º líquido estimado', valor: brl(x.liquido), tom: 'pos', frase: `Em duas parcelas: até 30 de novembro e até 20 de dezembro. Estimativa; confira.` }));
    saida.replaceChildren(folha('Quanto você recebe',
      h('p', { class: 'frase' }, `Seu 13º é de ${brl(x.total)} bruto, e chegam cerca de ${brl(x.liquido)} na conta.`),
      h('div', { class: 'clt-parcelas' },
        h('article', { class: 'clt-parcela' }, h('h3', null, '1ª parcela'), h('p', { class: 'clt-grande num' }, brl(x.primeira)), h('p', { class: 'mudo peq' }, 'Paga até 30 de novembro, ou nas férias se você pediu. Vem sem nenhum desconto: é metade do 13º.')),
        h('article', { class: 'clt-parcela' }, h('h3', null, '2ª parcela'), h('p', { class: 'clt-grande num' }, brl(x.segunda)), h('p', { class: 'mudo peq' }, 'Paga até 20 de dezembro. Dela saem o INSS e o imposto de renda do 13º inteiro, por isso é menor.'))),
      verDetalhes('clt-decimo', 'Ver a conta da 2ª parcela e as regras', conta(linha(`13º bruto (${x.avos}/12 do salário${media ? ' com a média' : ''})`, x.total), linha('1ª parcela, já paga', x.primeira, { sinal: '− ', cls: 'menos' }), linha('INSS sobre o 13º', x.inss.valor, { sinal: '− ', cls: 'menos' }),
        linha('Imposto de renda sobre o 13º', x.irrf.valor, { sinal: '− ', cls: 'menos', nota: x.irrf.reducao > 0 ? `Já com a redução da Lei 15.270/2025 (${brl(x.irrf.reducao)}).` : null }), linha('2ª parcela', x.segunda, { cls: 'total' })),
      h('p', null, 'O imposto do 13º é cobrado à parte, só sobre ele, e não entra no acerto da ', termo('declaracao-ir', 'declaração anual'), ': o que foi retido é definitivo. Por isso se diz que o 13º tem tributação exclusiva na fonte.'),
      h('p', { class: 'nota aviso' }, `No 13º o app abate só as deduções legais (INSS e ${brl(T.irrf.dependente)} por dependente), sem o desconto simplificado, que a lei prevê para os rendimentos do mês. Não encontrei nas páginas da Receita uma confirmação de que o simplificado vale ou não para o 13º; se a empresa usar, o imposto pode vir menor.`))));
  };
  for (const el of Object.values(f)) el.addEventListener('input', calcula);
  calcula();
  return [topo, folha('Seu 13º salário',
    h('div', { class: 'duas' }, campo('Salário bruto', f.sal), campo('Média de horas extras, comissões e adicionais', f.media, 'A média do que variou no ano. Deixe em branco se o salário é fixo.'),
      campo('Meses trabalhados no ano', f.meses, 'Conte cada mês em que trabalhou 15 dias ou mais. O ano inteiro: 12.'), campo('Dependentes para o imposto de renda', f.dep)), erro,
    explica('O que é o 13º salário?', 'É um salário a mais por ano, pago em duas parcelas no fim do ano. Quem trabalhou o ano todo recebe um salário inteiro; quem entrou no meio do ano recebe 1/12 por mês trabalhado.', 'Exemplo: entrou em julho, com salário de R$ 2.400,00. De julho a dezembro são 6 meses, então o 13º é 6/12 de R$ 2.400,00 = R$ 1.200,00.')),
  saida];
}

/* ---------- Rescisão ---------- */
const AVISOS = {
  empresa: [['indenizado', 'Indenizado: a empresa paga e você não trabalha'], ['trabalhado', 'Trabalhado: você cumpre o aviso trabalhando']],
  pedido: [['trabalhado', 'Vou cumprir o aviso trabalhando'], ['dispensado', 'A empresa me dispensou de cumprir'], ['naoCumprido', 'Não vou cumprir (a empresa pode descontar)']],
};
function rescisao(app, T) {
  const b = base(app), saida = h('div', { class: 'pilha', 'aria-live': 'polite' }), erro = h('div', { role: 'alert' }), topo = topoAba();
  if (!mem.saida) mem.saida = hoje();
  const f = {
    adm: h('input', { id: 'clt-r-adm', type: 'date', value: mem.admissao, 'aria-label': 'Data de admissão' }), sai: h('input', { id: 'clt-r-sai', type: 'date', value: mem.saida, 'aria-label': 'Data de saída' }),
    sal: dinheiro('clt-r-sal', b.salario, 'Salário bruto', { placeholder: '3.000,00' }), media: dinheiro('clt-r-media', b.media, 'Média de horas extras e adicionais'),
    venc: h('select', { id: 'clt-r-venc', 'aria-label': 'Férias vencidas', value: String(mem.vencidas) }, [['0', 'Nenhuma'], ['1', '1 período'], ['2', '2 períodos']].map(([v, n]) => h('option', { value: v }, n))),
    fgts: dinheiro('clt-r-fgts', mem.fgts, 'Saldo do FGTS'), a13: dinheiro('clt-r-a13', mem.adiant13, '1ª parcela do 13º já recebida'), dep: numero('clt-r-dep', b.dependentes, 0, 20, 'Dependentes'),
  };
  const dobro = caixa('clt-r-dobro', mem.dobro, 'Um desses períodos já passou do prazo de 12 meses para tirar (paga em dobro)', () => calcula());
  const avisoBox = h('div', { class: 'opcoes', role: 'radiogroup', 'aria-label': 'Aviso prévio' });
  const desenhaAviso = () => {
    const op = mem.tipo === 'pedido' ? AVISOS.pedido : ['semJusta', 'acordo'].includes(mem.tipo) ? AVISOS.empresa : null;
    if (!op) { avisoBox.replaceChildren(h('p', { class: 'mudo peq' }, mem.tipo === 'justa' ? 'Na justa causa não há aviso prévio.' : 'No fim do contrato de experiência, na data combinada, não há aviso prévio.')); return; }
    if (!op.some(([v]) => v === mem.aviso)) mem.aviso = op[0][0];
    avisoBox.replaceChildren(...op.map(([v, n]) => h('label', null, h('input', { type: 'radio', name: 'clt-r-aviso', value: v, checked: v === mem.aviso, onchange: () => { mem.aviso = v; calcula(); } }), n)));
  };
  const tipos = h('div', { class: 'opcoes', role: 'radiogroup', 'aria-label': 'Como foi a saída' }, Object.entries(C.TIPOS).map(([k, t]) => h('label', null, h('input', { type: 'radio', name: 'clt-r-tipo', value: k, checked: k === mem.tipo, onchange: () => { mem.tipo = k; desenhaAviso(); calcula(); } }), t.nome)));
  const calcula = () => {
    const sal = le(f.sal.value), media = le(f.media.value), fgts = le(f.fgts.value), a13 = le(f.a13.value), dep = +f.dep.value || 0;
    Object.assign(mem, { admissao: f.adm.value, saida: f.sai.value, vencidas: +f.venc.value, dobro: dobro.querySelector('input').checked });
    const falta = [[sal != null, 'o salário'], [media != null, 'a média'], [fgts != null, 'o saldo do FGTS'], [a13 != null, 'a 1ª parcela do 13º'], [Number.isInteger(dep) && dep >= 0 && dep <= 20, 'os dependentes (0 a 20)']].filter(([ok]) => !ok).map(([, n]) => n);
    if (falta.length) { erro.replaceChildren(h('p', { class: 'nota erro' }, `Confira ${falta.join(', ')}.`)); return; }
    erro.replaceChildren(); Object.assign(b, { salario: sal, media, dependentes: dep }); Object.assign(mem, { fgts, adiant13: a13 }); guarda(app);
    topo.replaceChildren();
    if (!sal || !mem.admissao || !mem.saida) { saida.replaceChildren(h('p', { class: 'vazio' }, 'Preencha as datas de admissão e de saída e o salário para ver a conta.')); return; }
    try { saida.replaceChildren(...resultadoRescisao(app, C.rescisao({ tipo: mem.tipo, admissao: mem.admissao, saida: mem.saida, salario: sal, media, aviso: mem.aviso, vencidas: mem.vencidas, dobro: mem.dobro, fgts, adiantado13: a13, dependentes: dep }, T), T, topo).filter(Boolean)); }
    catch (e) { saida.replaceChildren(h('p', { class: 'nota erro' }, e.message)); }
  };
  for (const el of Object.values(f)) el.addEventListener(el.tagName === 'SELECT' || el.type === 'date' ? 'change' : 'input', calcula);
  desenhaAviso(); calcula();
  return [topo, folha('Como foi a saída', tipos),
    folha('Seus dados',
      h('div', { class: 'duas' }, campo('Data de admissão', f.adm, 'O primeiro dia na empresa, como na carteira.'), campo('Data de saída', f.sai, 'O último dia de trabalho.'),
        campo('Salário bruto', f.sal), campo('Média de horas extras, comissões e adicionais', f.media, 'Deixe em branco se o salário é fixo.')),
      h('div', { class: 'pilha j' }, h('strong', null, 'Aviso prévio'), avisoBox),
      h('div', { class: 'duas' }, campo('Férias vencidas que você não tirou', f.venc, 'Cada ano completo de trabalho dá direito a 30 dias de férias.'), campo('Saldo do FGTS', f.fgts, 'Veja no aplicativo FGTS da Caixa. Serve para a multa e o saque.'),
        campo('1ª parcela do 13º já recebida neste ano', f.a13, 'Se recebeu nas férias ou em novembro, ela é descontada.'), campo('Dependentes para o imposto de renda', f.dep)),
      dobro, erro),
    saida];
}

function resultadoRescisao(app, x, T, topo) {
  const tag = i => i.inc === 'isento' ? 'isento de IR' : i.inc === 'exclusivo' ? 'IR à parte' : 'INSS e IR', t = C.TIPOS[x.tipo];
  const fg = x.fgts, sim = x.tipo === 'semJusta', acordo = x.tipo === 'acordo';
  topo?.replaceChildren(resumoTela({ rotulo: 'Rescisão líquida estimada', valor: brl(x.liquido), tom: 'pos', frase: `Saída por ${t.curto}.${fg.saque > 0 ? ` FGTS para sacar: cerca de ${brl(fg.saque)}.` : ''} Estimativa; confira o termo de rescisão.` }));
  return [folha('O que você recebe',
    h('p', { class: 'frase' }, `Na rescisão por ${t.curto}, você recebe cerca de ${brl(x.liquido)} da empresa.`),
    h('p', { class: 'mudo' }, `${plural(x.anos, 'ano completo', 'anos completos')} de casa.${x.projecao ? ` Com o aviso indenizado, o contrato conta até ${dia(x.fimProjetado)} para o 13º e as férias.` : ''}`),
    conta(x.itens.map(i => linha(i.nome, i.valor, { etiqueta: tag(i), nota: i.nota })), linha('Total bruto', x.bruto, { cls: 'subtotal' }),
      x.descontos.map(d => linha(d.nome, d.valor, { sinal: '− ', cls: 'menos', nota: d.nota })), linha('Total líquido', x.liquido, { cls: 'total' })),
    x.isento > 0 && h('p', null, `Desse valor, ${brl(x.isento)} são `, termo('rendimentos-isentos', 'isentos de imposto de renda'), ': aviso prévio indenizado e férias pagas na rescisão, com o terço. O 13º tem imposto calculado à parte, e o saldo de salário segue a tabela do mês.'),
    h('p', { class: 'mudo' }, 'A empresa tem até 10 dias depois do fim do contrato para pagar a rescisão e entregar os documentos (art. 477 da CLT). Se atrasar, deve uma multa de um salário.')),
  verDetalhes('clt-rescisao', 'Ver FGTS, seguro-desemprego e cada tipo de saída', folha('FGTS',
    h('p', null, 'O FGTS é uma poupança que a empresa deposita todo mês em seu nome na Caixa: 8% do salário. Ele não sai do seu salário.'),
    conta(linha('Saldo informado', fg.saldo), fg.deposito > 0 && linha('Depósito de 8% sobre as verbas da rescisão', fg.deposito, { sinal: '+ ', nota: 'Sobre saldo de salário, aviso prévio e 13º.' }),
      fg.multaPct > 0 && linha(`Multa de ${fg.multaPct}% paga pela empresa`, fg.multa, { sinal: '+ ', etiqueta: 'isenta de IR', nota: 'Calculada sobre todo o saldo, inclusive o depósito da rescisão.' })),
    h('p', null, sim ? `Pode sacar: o saldo todo e a multa, cerca de ${brl(fg.saque)}.` : acordo ? `Pode sacar até 80% do saldo e a multa de 20%, cerca de ${brl(fg.saque)}.` : x.tipo === 'experiencia' ? `Pode sacar o saldo, cerca de ${brl(fg.saque)}. Não há multa no fim do prazo combinado.` : 'Não pode sacar agora. O dinheiro continua rendendo na conta do FGTS e pode ser usado depois, por exemplo na compra da casa própria ou na aposentadoria.'),
    fg.saquePct > 0 && h('p', { class: 'mudo peq' }, 'Se você tinha optado pelo saque-aniversário, na demissão só a multa pode ser sacada; o saldo fica preso até o fim do prazo da opção.')),
  folha('Seguro-desemprego',
    sim ? [h('p', null, 'Quem é dispensado sem justa causa pode pedir o seguro-desemprego, desde que cumpra as regras de tempo de trabalho:'),
      h('ul', { class: 'pilha j' }, h('li', null, '1º pedido: ter recebido salário em pelo menos 12 dos últimos 18 meses.'), h('li', null, '2º pedido: pelo menos 9 dos últimos 12 meses.'), h('li', null, 'Do 3º pedido em diante: pelo menos os 6 meses antes da dispensa.')),
      h('p', { class: 'mudo' }, 'São de 3 a 5 parcelas, conforme o tempo trabalhado, e não dá para receber tendo outra renda. O pedido é feito no aplicativo Carteira de Trabalho Digital ou no portal gov.br, do 7º ao 120º dia depois da dispensa.')]
      : h('p', null, acordo ? 'No acordo entre as partes não há seguro-desemprego (art. 484-A da CLT).' : x.tipo === 'pedido' ? 'Quem pede demissão não tem direito ao seguro-desemprego.' : x.tipo === 'justa' ? 'Na demissão por justa causa não há seguro-desemprego.' : 'No fim do contrato de experiência, na data combinada, não há seguro-desemprego.'),
    h('p', null, 'Enquanto procura outro trabalho, a ', termo('reserva-emergencia', 'reserva de emergência'), ' e o FGTS sacado ajudam a pagar as contas do mês sem dívidas.')),
  folha('O que muda em cada tipo de saída', h('ul', { class: 'pilha j clt-tipos' },
    h('li', null, h('strong', null, 'Sem justa causa: '), 'aviso prévio (30 dias + 3 por ano, até 90), saldo, 13º e férias proporcionais com 1/3, multa de 40% do FGTS, saque do FGTS e seguro-desemprego.'),
    h('li', null, h('strong', null, 'Pedido de demissão: '), 'saldo, 13º e férias proporcionais com 1/3. Sem multa, sem saque e sem seguro. Você deve 30 dias de aviso.'),
    h('li', null, h('strong', null, 'Acordo (art. 484-A): '), 'metade do aviso indenizado e multa de 20%; as outras verbas inteiras; saque de até 80% do FGTS; sem seguro-desemprego.'),
    h('li', null, h('strong', null, 'Justa causa: '), 'só o saldo de salário e as férias vencidas com 1/3.'),
    h('li', null, h('strong', null, 'Fim da experiência no prazo: '), 'saldo, 13º e férias proporcionais com 1/3, e saque do FGTS sem multa. Se a experiência for encerrada antes do prazo, há uma indenização própria (arts. 479 e 480 da CLT) que esta conta não inclui.'))),
  h('p', { class: 'nota aviso' }, 'Para simplificar, nesta conta todo o 13º proporcional tem INSS (mesmo a parte do aviso indenizado), o saldo de salário não inclui a média de variáveis e o desconto do aviso não cumprido não tem limite. Adicionais como insalubridade e periculosidade entram na média.'),
  ),
  folha('E depois da saída?', h('p', null, 'Veja quantos meses a rescisão, o FGTS, o seguro-desemprego e a sua reserva sustentam o gasto do mês.'),
    h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt pri', id: 'clt-r-pouso', onclick: () => irPouso(app, x) }, 'Quanto tempo isso me sustenta?'))),
  ];
}
/** Leva a rescisão simulada para a tela "Se eu perder o emprego" (mesmas datas, tipo e FGTS). */
function irPouso(app, x) {
  const p = app.state.pouso; if (p && typeof p === 'object') Object.assign(p, { tipo: x.tipo, admissao: x.admissao, saida: x.saida, fgts: x.fgts.saldo });
  else app.state.pouso = { tipo: x.tipo, admissao: x.admissao, saida: x.saida, fgts: x.fgts.saldo };
  try { app.session.save(); } catch {}
  app.ir('pouso');
}

/* ---------- Conferir holerite e FGTS ---------- */
const ST = { ok: ['Confere', 'ok'], arred: ['Arredondamento', 'ok'], atencao: ['Atenção', 'amarelo'], aconfirmar: ['A confirmar', 'amarelo'], parcial: ['Conferência parcial', 'amarelo'], dif: ['Não bateu', 'vermelho'], sem: ['Não informado', 'cinza'] };
const SF = { caiu: ['Caiu', 'ok'], diferente: ['Caiu valor diferente', 'vermelho'], nao: ['Não caiu', 'vermelho'], aguarda: ['Ainda no prazo', 'cinza'], conferir: ['Falta conferir', 'amarelo'], sem: ['Sem depósito', 'cinza'] };
const selo = ([t, c]) => h('span', { class: 'clt-selo ' + c }, t);
const mesPassado = () => H.somaMes(hoje().slice(0, 7), -1);
const nomeMes = ym => H.MESES[+ym.slice(5, 7) - 1] + ' de ' + ym.slice(0, 4);
// Memória desta visita (não vai para o cofre): os campos digitados e o que foi lido.
const hol = { mes: '', tipo: 'mensal', aprendiz: false, afastado: false, v: {}, base: null, depLido: null, lidoMsg: '', fgtsMsg: null };
const CAMPOS_H = [['bruto', 'Salário bruto (o da carteira)', 'O salário-base, antes dos descontos.'], ['outras', 'Outras entradas com desconto', 'Horas extras, adicionais, comissões, DSR. Deixe em branco se não teve.'], ['inss', 'INSS descontado'], ['irrf', 'Imposto de renda descontado', 'Pode estar como IRRF. Se veio zero, digite 0.'], ['vt', 'Vale-transporte descontado (opcional)'], ['fgtsMes', 'FGTS do mês (opcional)', 'Fica no rodapé, como "FGTS do mês". Não é desconto.'], ['primeira', '1ª parcela do 13º já recebida', 'Só para a 2ª parcela.'], ['liquido', 'Líquido a receber (opcional)', 'Para usar no planejamento.']];

function holerite(app, T0) {
  const b = base(app); b.holerites ||= [];
  if (!hol.mes) hol.mes = mesPassado();
  const saida = h('div', { class: 'pilha', 'aria-live': 'polite' }), erro = h('div', { role: 'alert' }), lidoBox = h('div', { 'aria-live': 'polite' });
  const mes = h('input', { id: 'clt-h-mes', type: 'month', value: hol.mes, max: hoje().slice(0, 7), 'aria-label': 'Mês do holerite' });
  const tipo = h('select', { id: 'clt-h-tipo', 'aria-label': 'Tipo de holerite', value: hol.tipo }, Object.entries(H.TIPOS).map(([k, n]) => h('option', { value: k }, n)));
  const dep = numero('clt-h-dep', b.dependentes, 0, 20, 'Dependentes para o imposto de renda');
  const vt = caixa('clt-h-vtsim', b.vt, 'Tenho desconto de vale-transporte', () => calcula());
  const apr = caixa('clt-h-aprendiz', hol.aprendiz, 'Sou aprendiz (FGTS de 2%)', () => calcula()), afa = caixa('clt-h-afastado', hol.afastado, 'Fiquei afastado por doença mais de 15 dias neste mês', () => calcula());
  const f = Object.fromEntries(CAMPOS_H.map(([k, n]) => [k, dinheiro('clt-h-' + k, hol.v[k] ?? 0, n)]));
  for (const k of ['inss', 'irrf']) if (hol.v[k] === 0) f[k].value = '0,00';
  const linhaCampo = k => { const [, n, d] = CAMPOS_H.find(x => x[0] === k); return campo(n, f[k], d); };
  const camposBox = h('div', { class: 'duas' });
  const desenhaCampos = () => camposBox.replaceChildren(...['bruto', 'outras', 'inss', 'irrf', 'vt', 'fgtsMes', 'primeira', 'liquido'].filter(k => k !== 'primeira' || hol.tipo === 'decimo2').filter(k => hol.tipo === 'mensal' || hol.tipo === 'ferias' || !['outras', 'vt'].includes(k)).filter(k => hol.tipo !== 'decimo1' || !['inss', 'irrf'].includes(k)).map(linhaCampo));
  const lerCampo = k => { const s = String(f[k].value ?? '').trim(); if (!s) return null; const n = parseMoney(s); return n == null || n < 0 ? NaN : n; };
  const entrada = () => {
    const v = Object.fromEntries(CAMPOS_H.map(([k]) => [k, lerCampo(k)])), d = +dep.value || 0;
    const ruins = CAMPOS_H.filter(([k]) => Number.isNaN(v[k])).map(([, n]) => n.toLowerCase());
    if (!Number.isInteger(d) || d < 0 || d > 20) ruins.push('os dependentes (0 a 20)');
    if (!/^\d{4}-\d{2}$/.test(mes.value)) ruins.push('o mês');
    return { ruins, h: { mes: mes.value, tipo: hol.tipo, bruto: v.bruto || 0, outras: v.outras || 0, primeira: v.primeira || 0, dependentes: d, pensao: b.pensao || 0, vt: vt.querySelector('input').checked, vtCusto: b.vtCusto || 0,
      base: hol.base, aprendiz: hol.aprendiz, afastado: hol.afastado, inssVisto: v.inss, irVisto: v.irrf, vtVisto: v.vt, fgtsMes: v.fgtsMes }, liquido: v.liquido };
  };
  let atual = null;
  const calcula = () => {
    Object.assign(hol, { mes: mes.value, tipo: H.TIPOS[tipo.value] ? tipo.value : 'mensal', aprendiz: apr.querySelector('input').checked, afastado: afa.querySelector('input').checked, v: Object.fromEntries(CAMPOS_H.map(([k]) => [k, lerCampo(k)])) });
    const { ruins, h: x, liquido } = entrada(); atual = null;
    if (ruins.length) { erro.replaceChildren(h('p', { class: 'nota erro' }, `Confira ${ruins.join(', ')}. Use valores como 3.000,00.`)); return; }
    erro.replaceChildren(); b.dependentes = x.dependentes; b.vt = x.vt; guarda(app);
    if (!x.bruto && !(x.base?.inss > 0)) { saida.replaceChildren(h('p', { class: 'vazio' }, 'Cole o texto do holerite ou digite o salário bruto e os descontos para conferir.')); return; }
    const c = H.conferir(x, H.tabelaDo(x.mes)); atual = { x, c, liquido };
    saida.replaceChildren(...resultadoHolerite(app, x, c, liquido).filter(Boolean));
  };
  tipo.addEventListener('change', () => { hol.tipo = tipo.value; desenhaCampos(); calcula(); });
  for (const el of [mes, dep]) el.addEventListener(el === mes ? 'change' : 'input', calcula);
  for (const el of Object.values(f)) el.addEventListener('input', calcula);
  // Ler o texto colado ou o PDF: só os números entram nos campos; o texto não é guardado.
  const area = h('textarea', { id: 'clt-h-texto', rows: 5, maxlength: H.MAX_TEXTO, spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Texto do holerite', placeholder: 'Cole aqui o texto do holerite (do app da empresa, do e-mail ou do PDF)' });
  const preenche = (lido, origem) => {
    if (!lido.achados) { lidoBox.replaceChildren(h('p', { class: 'nota erro' }, `Não achei valores de holerite ${origem}. Digite os campos abaixo.`)); return; }
    const novo = { bruto: lido.bruto, outras: lido.outras, inss: lido.inss, irrf: lido.irrf, vt: lido.vt, fgtsMes: lido.fgtsMes, liquido: lido.liquido };
    if (lido.tipo !== 'mensal' || hol.tipo === 'mensal') { hol.tipo = lido.tipo; tipo.value = lido.tipo; desenhaCampos(); }
    if (lido.tipo === 'decimo2' && lido.bruto != null && !(lido.base.inss > 0)) { novo.primeira = null; }
    if (lido.tipo === 'decimo2' && lido.base.inss > 0) { novo.bruto = lido.base.inss; novo.primeira = lido.bruto != null && lido.bruto < lido.base.inss ? lido.base.inss - lido.bruto : null; }
    for (const [k, v] of Object.entries(novo)) if (f[k]) f[k].value = v == null ? '' : v === 0 ? '0,00' : reais(v);
    if (lido.mes) mes.value = lido.mes;
    hol.base = lido.tipo === 'mensal' && (lido.base.inss || lido.base.fgts) ? { inss: lido.base.inss || 0, fgts: lido.base.fgts || 0, irrf: lido.base.irrf || 0 } : null; hol.depLido = lido.dependentes;
    area.value = '';
    lidoBox.replaceChildren(...[h('p', { class: 'nota' }, `Li ${lido.achados} ${lido.achados === 1 ? 'valor' : 'valores'} ${origem}${lido.mes ? ` (referência ${nomeMes(lido.mes)})` : ''}. Confira os campos abaixo. O texto foi descartado.`),
      hol.base && h('p', { class: 'mudo peq' }, `Do rodapé: base do INSS ${brl(hol.base.inss)}${hol.base.fgts ? `, base do FGTS ${brl(hol.base.fgts)}` : ''}. A conta parte delas.`),
      lido.dependentes != null && lido.dependentes !== +dep.value && h('p', { class: 'nota aviso' }, `O holerite diz ${lido.dependentes} ${lido.dependentes === 1 ? 'dependente' : 'dependentes'} para o imposto de renda, e aqui está ${dep.value || 0}. A conta usa o número daqui.`)].filter(Boolean));
    calcula();
  };
  const senhaBox = h('div', { class: 'pilha j' });
  const abrePDF = async (bytes, senha = '') => {
    try {
      const { lerPDF } = await import('./pdf.js'), doc = await lerPDF(bytes, senha);
      senhaBox.replaceChildren(); preenche(H.lerHolerite(doc.linhas.map(l => l.texto).join('\n')), 'no PDF');
    } catch (e) {
      if (e.codigo === 'senha' || e.codigo === 'senha-errada') {
        const pw = h('input', { id: 'clt-h-senha', type: 'password', autocomplete: 'off', 'aria-label': 'Senha do PDF' });
        senhaBox.replaceChildren(campo('Senha do PDF', pw, e.codigo === 'senha-errada' ? 'Essa senha não abriu. Tente de novo.' : 'O holerite em PDF costuma ter senha (muitas empresas usam parte do CPF). A senha não é guardada.'),
          h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt', onclick: () => abrePDF(bytes, pw.value) }, 'Abrir o PDF')));
        pw.focus?.();
      } else { senhaBox.replaceChildren(); lidoBox.replaceChildren(h('p', { class: 'nota erro' }, e.message || 'Não consegui ler este PDF.')); }
    }
  };
  const arq = h('input', { type: 'file', id: 'clt-h-pdf', class: 'vh', accept: '.pdf,application/pdf', 'aria-label': 'PDF do holerite', onchange: async ev => { const fl = ev.target.files[0]; ev.target.value = ''; if (!fl) return; if (fl.size > 10 * 1024 * 1024) { lidoBox.replaceChildren(h('p', { class: 'nota erro' }, 'O arquivo passa de 10 MB.')); return; } abrePDF(new Uint8Array(await fl.arrayBuffer())); } });
  desenhaCampos(); calcula();
  return [folha('Qual holerite',
    h('p', { class: 'mudo' }, 'Refaça as contas do seu holerite: a Gaveta confere o INSS, o imposto de renda, o vale-transporte e o FGTS do mês com as tabelas oficiais e diz se bateu.'),
    h('div', { class: 'duas' }, campo('Mês do holerite', mes, 'O padrão é o mês passado.'), campo('Que holerite é', tipo), campo('Dependentes para o imposto de renda', dep, 'Os que você declarou ao RH.')),
    vt, h('details', { class: 'clt-extra' }, h('summary', null, 'Casos especiais (opcional)'), h('div', { class: 'pilha j' }, apr, afa))),
  folha('Copie do holerite',
    h('div', { class: 'linha' }, h('label', { for: 'clt-h-pdf', class: 'bt', role: 'button', tabindex: 0, onkeydown: ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); arq.click(); } } }, 'Abrir o PDF do holerite'), arq),
    senhaBox, area, h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt', id: 'clt-h-ler', onclick: () => preenche(H.lerHolerite(area.value), 'no texto') }, 'Ler o texto')),
    h('p', { class: 'mudo peq' }, 'O texto e o PDF são lidos aqui no aparelho e descartados. Ficam guardados só os números da conferência, sem nome, CPF, PIS ou empresa.'),
    lidoBox, h('p', { class: 'mudo' }, 'Ou digite os valores:'), camposBox, erro),
  saida, verDetalhes('clt-holerite', 'Ver o FGTS dos meses e as conferências guardadas', fgtsHolerite(app), historicoHolerites(app))];
}

function resultadoHolerite(app, x, c, liquido) {
  const conta = c.linhas, ruins = conta.filter(l => l.status === 'dif').length, frase = {
    ok: 'Bateu: os descontos conferem com as tabelas oficiais.', arred: 'Bateu: a diferença é só de arredondamento (centavos).',
    atencao: 'Bateu, mas você pagou mais imposto do que precisava neste mês. Isso volta na declaração anual.',
    aconfirmar: `Conferência provisória: as tabelas de ${c.outroAno || c.ano} ainda não saíram, então nada fica vermelho.`,
    parcial: 'Conferência parcial: no mês de férias o imposto das férias é calculado à parte, e o abono não tem INSS, IR nem FGTS.',
    dif: `Não bateu em ${ruins === 1 ? '1 linha' : ruins + ' linhas'}. Veja abaixo o motivo provável.`, sem: 'Digite os descontos do holerite para conferir.',
  }[c.status];
  return [folha('Resultado',
    h('p', { class: 'frase clt-h-frase', id: 'clt-h-frase' }, frase),
    h('ul', { class: 'clt-sem' }, conta.map(l => h('li', { class: 'clt-sem-l ' + ST[l.status][1] },
      h('span', { class: 'clt-ponto ' + ST[l.status][1], 'aria-hidden': 'true' }),
      h('div', { class: 'pilha j' },
        h('div', { class: 'clt-sem-t' }, h('strong', null, l.nome), selo(ST[l.status])),
        h('span', { class: 'mudo' }, l.visto == null ? `Esperado ${brl(l.esperado)}.` : `Esperado ${brl(l.esperado)}, veio ${brl(l.visto)}${l.status !== 'ok' && l.dif ? ` (${l.dif > 0 ? 'a mais' : 'a menos'}: ${brl(Math.abs(l.dif))})` : ''}.`),
        l.motivos.map(m => h('p', { class: 'clt-motivo' }, h('strong', null, 'Motivo provável: '), m.texto)),
        l.nota && h('small', { class: 'mudo peq' }, l.nota))))),
    c.status === 'dif' && h('p', { class: 'mudo' }, 'Isso não quer dizer erro da empresa: pode ser um dado de cadastro ou uma verba que não aparece aqui. Se a diferença repetir, mostre esta conta ao RH e peça a memória de cálculo.'),
    h('div', { class: 'linha' },
      h('button', { type: 'button', class: 'bt pri', id: 'clt-h-salvar', onclick: () => salvarHolerite(app, x, c) }, 'Guardar esta conferência'),
      liquido > 0 && h('button', { type: 'button', class: 'bt', onclick: () => usarNoPlano(app, liquido) }, 'Usar o líquido no planejamento')),
    h('p', { class: 'mudo peq' }, `Tabelas de ${c.ano}${c.provisorio ? ' (a confirmar)' : ''}. Tolerância: até R$ 0,05 confere; até R$ 1,00 é arredondamento.`))];
}
function salvarHolerite(app, x, c) {
  const b = base(app), antes = b.holerites.find(r => r.mes === x.mes && r.tipo === x.tipo);
  b.holerites = H.guardar(b.holerites, H.registro(x, c, antes?.fgtsVisto ?? null), C.MAX_HOLERITES);
  hol.fgtsSel = x.mes + '|' + x.tipo; app.salvar(); toast(`Conferência de ${nomeMes(x.mes)} guardada (só os números).`);
}

function fgtsHolerite(app) {
  const b = base(app), lista = (b.holerites || []).filter(r => r.fgtsEsperado > 0);
  if (!lista.length) return folha('Conferir o FGTS', h('p', { class: 'mudo' }, 'Guarde uma conferência de holerite para ver se o FGTS daquele mês caiu. A empresa deposita 8% do salário até o dia 20 do mês seguinte.'));
  const k = r => r.mes + '|' + r.tipo, sel = h('select', { id: 'clt-h-fsel', 'aria-label': 'Qual conferência', value: lista.some(r => k(r) === hol.fgtsSel) ? hol.fgtsSel : k(lista.at(-1)) }, [...lista].reverse().map(r => h('option', { value: k(r) }, `${nomeMes(r.mes)} · ${H.TIPOS[r.tipo]}`)));
  const box = h('div', { class: 'pilha', 'aria-live': 'polite' }), msg = h('div', { role: 'alert' });
  const ext = h('textarea', { id: 'clt-h-extrato', rows: 4, maxlength: H.MAX_TEXTO, spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Texto do extrato do FGTS', placeholder: 'Cole aqui o extrato do app FGTS' });
  const caiu = dinheiro('clt-h-caiu', 0, 'Valor que caiu no FGTS');
  const reg = () => lista.find(r => k(r) === sel.value);
  const grava = v => { const r = reg(); if (!r) return; r.fgtsVisto = v; hol.fgtsSel = k(r); app.salvar(); };
  const desenha = () => {
    const r = reg(); if (!r) return; const st = H.situacaoFgts(r, hoje()), prazo = H.prazoFgts(r.mes);
    box.replaceChildren(...[h('div', { class: 'clt-sem-t' }, h('strong', null, `FGTS de ${nomeMes(r.mes)}`), selo(SF[st])),
      h('p', { class: 'mudo' }, `Esperado ${brl(r.fgtsEsperado)}${r.fgtsVisto != null ? `, caiu ${brl(r.fgtsVisto)}` : ''}. Prazo da empresa: até ${dia(prazo)}.`),
      st === 'aguarda' && h('p', { class: 'mudo peq' }, `Ainda está no prazo. A Gaveta lembra de conferir no dia ${dia(H.diaAvisoFgts(r.mes))}, se os avisos estiverem ligados.`),
      st === 'nao' && h('p', null, 'O depósito não apareceu no extrato. Às vezes ele cai com alguns dias de atraso; se passar mais um mês, vale perguntar ao RH.'),
      st === 'diferente' && h('p', null, 'Caiu um valor diferente do esperado. Confira se horas extras ou adicionais entraram na base, ou se o depósito veio em duas partes.'),
      hol.fgtsMsg && h('p', { class: 'nota' }, hol.fgtsMsg)].filter(Boolean));
  };
  sel.addEventListener('change', () => { hol.fgtsSel = sel.value; hol.fgtsMsg = null; desenha(); });
  const procura = () => {
    const r = reg(); if (!r) return; const x = H.lerExtratoFgts(ext.value, r.mes); ext.value = '';
    if (!x.achouDepositos) { msg.replaceChildren(h('p', { class: 'nota erro' }, 'Não achei depósitos no texto. Copie a lista de lançamentos do app FGTS, com a competência (como 11/2026), ou digite o valor que caiu.')); return; }
    msg.replaceChildren(); hol.fgtsMsg = x.valor == null ? `Li ${x.linhas.length} ${x.linhas.length === 1 ? 'depósito' : 'depósitos'}, nenhum da competência ${r.mes.slice(5)}/${r.mes.slice(0, 4)}.` : `Achei ${brl(x.valor)} na competência ${r.mes.slice(5)}/${r.mes.slice(0, 4)}. O texto foi descartado.`;
    grava(x.valor == null ? 0 : x.valor);
  };
  const seguido = H.semDepositoSeguido(b.holerites);
  desenha();
  return folha('Conferir o FGTS',
    h('p', { class: 'mudo' }, 'A empresa deposita o FGTS até o dia 20 do mês seguinte. No extrato, o depósito aparece com o mês de competência (o do salário), que é o que a Gaveta procura.'),
    campo('Conferência', sel), box,
    seguido && h('p', { class: 'nota aviso' }, `Nos meses de ${nomeMes(seguido.de)} e ${nomeMes(seguido.ate)} o depósito não apareceu no extrato. Vale conversar com o RH ou conferir no app FGTS se a empresa está em dia.`),
    explica('Como copiar o extrato do app FGTS?', 'No aplicativo FGTS, abra a conta do emprego atual e toque em "Ver extrato". Selecione o texto, copie e cole aqui. Juros (JAM) e distribuição de resultado são ignorados.', 'A Gaveta não entra no app FGTS nem na Caixa: você copia e cola.'),
    ext, h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt', id: 'clt-h-procurar', onclick: procura }, 'Procurar o depósito')),
    h('div', { class: 'duas' }, campo('Ou digite o valor que caiu', caiu)), msg,
    h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt', id: 'clt-h-gravar', onclick: () => { const v = le(caiu.value); if (v == null) { msg.replaceChildren(h('p', { class: 'nota erro' }, 'Use um valor como 240,00.')); return; } hol.fgtsMsg = null; grava(v); } }, 'Guardar o valor'),
      h('button', { type: 'button', class: 'bt txt', onclick: () => { hol.fgtsMsg = null; grava(0); } }, 'Não caiu')));
}

function historicoHolerites(app) {
  const b = base(app), lista = [...(b.holerites || [])].reverse();
  if (!lista.length) return null;
  return folha('Suas conferências', h('ul', { class: 'clt-hist' }, lista.map(r => h('li', null,
    h('span', null, h('strong', null, nomeMes(r.mes)), ' · ', H.TIPOS[r.tipo]), selo(ST[r.status] || ST.sem), r.fgtsEsperado > 0 && h('span', { class: 'mudo peq' }, 'FGTS: ', SF[H.situacaoFgts(r, hoje())][0].toLowerCase()),
    h('button', { type: 'button', class: 'bt txt', 'aria-label': `Apagar a conferência de ${nomeMes(r.mes)}`, onclick: async () => { if (!await confirmar('Apagar conferência', `Apagar a conferência de ${nomeMes(r.mes)}? Só os números dela estão guardados.`, 'Apagar')) return; b.holerites = b.holerites.filter(x => x !== r); app.salvar(); } }, 'Apagar')))),
    h('p', { class: 'mudo peq' }, `Ficam as ${C.MAX_HOLERITES} conferências mais recentes.`));
}

/* ---------- Fontes ---------- */
function rodape(T) {
  return h('footer', { class: 'pilha j clt-rodape' }, avisoEstimativa('Simulação, não substitui o cálculo da empresa nem de um contador.'), h('p', { class: 'mudo peq' }, AVISO),
    h('p', { class: 'mudo peq' }, `Tabelas de ${T.ano}${T.provisorio ? ' (a confirmar)' : ''}.${T.minimo ? ` Salário mínimo de ${brl(T.salarioMinimo)}: ${T.minimo.fonte}.` : ''} INSS: ${T.inss.fonte}, de ${dia(T.inss.data)}; teto de ${brl(T.inss.teto)}. Imposto de renda: ${T.irrf.fonte}, página atualizada em ${dia(T.irrf.data)}; dependente ${brl(T.irrf.dependente)}; desconto simplificado ${brl(T.irrf.simplificado)}. Redução: ${T.reducao.fonte}, de ${dia(T.reducao.data)}. FGTS: 8% até o dia 20 do mês seguinte (art. 15 da Lei 8.036/1990). Regras de aviso prévio: Lei 12.506/2011; férias, 13º e rescisão: CLT e Lei 4.090/1962; seguro-desemprego: Ministério do Trabalho e Emprego. Jornada mensal padrão (divisor da hora): ${C.JORNADA_FONTE.fonte}. Tabelas conferidas em 31/12/2026.`));
}

export const TELAS = { clt: ['Salário, férias, 13º e rescisão', tela] };
export const FERR = [
  ['clt', 'Salário líquido', 'Quanto cai na conta depois do INSS e do imposto de renda, com a isenção de até R$ 5 mil de 2026.', { aba: 'salario' }],
  ['clt', 'Férias e 13º', 'Quanto vêm as férias com o terço, a venda de 10 dias e as duas parcelas do 13º.', { aba: 'ferias' }],
  ['clt', 'Rescisão', 'O que você recebe ao sair do emprego, a multa do FGTS e se pode pedir o seguro-desemprego.', { aba: 'rescisao' }],
  ['clt', 'Conferir holerite', 'Refaz o INSS, o imposto e o vale-transporte do holerite, diz se bateu e confere se o FGTS do mês caiu.', { aba: 'holerite' }],
];
/** Visão geral: FGTS que passou do prazo sem ser conferido, ou dois meses seguidos sem depósito. */
export function avisos(app) {
  if (app.session?.active) return [];
  const l = app.state.clt?.holerites || []; if (!l.length) return [];
  const ir = () => app.ir('clt', { aba: 'holerite' }), seguido = H.semDepositoSeguido(l);
  if (seguido) return [[`Em dois meses seguidos o depósito do FGTS não apareceu no extrato. Vale conferir com o RH.`, 'Conferir o FGTS', ir, 60]];
  const p = l.filter(r => H.situacaoFgts(r, hoje()) === 'conferir').at(-1);
  return p ? [[`O FGTS de ${H.MESES[+p.mes.slice(5, 7) - 1]} já deveria estar no seu extrato. Quer conferir?`, 'Conferir o FGTS', ir, 75]] : [];
}
export function blocoVisao() { return null; }
