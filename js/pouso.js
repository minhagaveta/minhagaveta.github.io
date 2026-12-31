// Tela "Se eu perder o emprego" (pista de pouso): quantos meses o dinheiro dura sem salário e o "modo crise", que corta o não essencial.
// Explicada para leigos e sem pânico. Tudo é calculado no aparelho; a Gaveta não consulta Caixa, FGTS nem gov.br.
import { h, brl, dia, mesNome, toast, campo, confirmar, resumoTela, verDetalhes } from './ui.js';
import { parseMoney } from './parsers.js';
import { avisoEstimativa } from './legal.js';
import { reserveTarget } from './profile.js';
import { reserva } from './metas-calc.js';
import { tabela, somaDias } from './clt-calc.js';
import * as C from './pouso-calc.js';

const TELA = 'pouso';
const cab = t => h('div', { class: 'cab' }, h('h1', null, t));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const reais = c => c ? (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
/** "1.250,00" em centavos. Vazio: 0. Inválido: null. */
const le = v => { const s = String(v ?? '').trim(); if (!s) return 0; const n = parseMoney(s); return n == null || n < 0 ? null : n; };
const dinheiro = (id, c, rotulo, extra = {}) => h('input', { id, inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', value: reais(c), 'aria-label': rotulo, ...extra });
const caixa = (id, marcado, texto, onchange) => h('label', { class: 'po-caixa' }, h('input', { type: 'checkbox', id, checked: marcado, onchange }), h('span', null, texto));
const explica = (titulo, ...ps) => h('details', { class: 'po-explica' }, h('summary', null, titulo), h('div', { class: 'pilha j' }, ps.map(p => typeof p === 'string' ? h('p', null, p) : p)));
const linha = (nome, valor, { sinal = '', cls = '', nota } = {}) => h('li', { class: 'po-l ' + cls }, h('span', { class: 'po-n' }, nome, nota && h('small', { class: 'mudo peq' }, nota)), h('span', { class: 'po-v num' }, sinal + brl(valor)));
const hoje = () => C.hojeLocal();
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const Mai = s => s[0].toUpperCase() + s.slice(1);
const P = app => { const p = app.state.pouso; return p && Array.isArray(p.extras) && p.crise ? p : (app.state.pouso = C.normaliza({ pouso: p }).pouso); };
const faixaDe = s => { try { return reserveTarget(s.profile?.answers); } catch { return [3, 6]; } };
let tSalva;
const guarda = app => { clearTimeout(tSalva); tSalva = setTimeout(() => { try { app.session.save(); } catch {} }, 1200); };
const AVISO = 'Estimativa, não é promessa de direito. Confira na Carteira de Trabalho Digital e no app FGTS.';

function tela(app, t) {
  const s = app.state, p = P(app), saida = h('div', { class: 'pilha', 'aria-live': 'polite' }), erro = h('div', { role: 'alert' });
  if (!p.saida) p.saida = hoje();
  const c = (s.clt ||= { salario: 0, media: 0, dependentes: 0, pensao: 0, outros: 0, vt: false, vtCusto: 0, holerites: [] });
  const R = reserva(s, faixaDe(s));
  const f = {
    sal: dinheiro('po-sal', c.salario, 'Salário bruto', { placeholder: '3.000,00' }),
    tipo: h('select', { id: 'po-tipo', 'aria-label': 'Como seria a saída', value: p.tipo }, Object.entries(C.TIPOS).map(([k, x]) => h('option', { value: k }, x.nome))),
    adm: h('input', { id: 'po-adm', type: 'date', value: p.admissao, 'aria-label': 'Data de admissão' }),
    sai: h('input', { id: 'po-sai', type: 'date', value: p.saida, 'aria-label': 'Data de saída' }),
    fgts: dinheiro('po-fgts', p.fgts, 'Saldo do FGTS'),
    pedido: h('select', { id: 'po-pedido', 'aria-label': 'Qual pedido de seguro', value: String(p.pedido) }, [['1', '1º pedido (nunca pedi)'], ['2', '2º pedido'], ['3', '3º pedido ou mais']].map(([v, n]) => h('option', { value: v }, n))),
    ess: dinheiro('po-ess', p.essencialManual || R.essencial, 'Gasto essencial do mês'),
    retorno: h('input', { id: 'po-retorno', type: 'month', value: p.retornoPedido, 'aria-label': 'Mês do pedido de volta ao saque-rescisão' }),
    mesAniv: h('select', { id: 'po-mesaniv', 'aria-label': 'Mês do aniversário', value: String(p.mesAniv || s.esquecido?.perfil?.mesNasc || 0) }, h('option', { value: '0' }, 'Prefiro não dizer'), MESES.map((m, i) => h('option', { value: String(i + 1) }, Mai(m)))),
    alienado: dinheiro('po-alienado', p.alienado, 'Quanto do saque anual está com o banco'),
    media3: dinheiro('po-media3', p.media3, 'Média dos 3 últimos salários'),
    outros: h('input', { id: 'po-outros', type: 'number', inputmode: 'numeric', min: 0, max: 36, step: 1, value: p.outrosMeses || '', 'aria-label': 'Meses em outros empregos', placeholder: '0' }),
    renda: dinheiro('po-renda', p.renda, 'Dinheiro que continua entrando por mês'),
    normal: dinheiro('po-normal', p.normalManual, 'Gasto normal do mês'),
  };
  const antecipou = caixa('po-antecipou', p.antecipou, 'Fiz antecipação do saque-aniversário com um banco', () => calcula());
  const outraRenda = caixa('po-outrarenda', p.outraRenda, 'Tenho outra renda própria fixa (aposentadoria, outro emprego, empresa)', () => calcula());
  const mes2 = caixa('po-mes2', p.seguroMes2, 'Contar a 1ª parcela do seguro só no 2º mês (mais cauteloso)', () => calcula());
  const aniBox = h('div', { class: 'pilha j po-aniv' });
  const aniv = h('div', { class: 'opcoes', role: 'radiogroup', 'aria-label': 'Está no saque-aniversário?' }, [['sim', 'Sim'], ['nao', 'Não'], ['?', 'Não sei']].map(([v, n]) =>
    h('label', null, h('input', { type: 'radio', name: 'po-aniv', value: v, checked: p.aniv === v, onchange: () => { p.aniv = v; desenhaAniv(); calcula(); } }), n)));
  const desenhaAniv = () => aniBox.replaceChildren(...(p.aniv === 'sim' ? [
    h('div', { class: 'duas' }, campo('Mês do seu aniversário', f.mesAniv, 'O saque anual pode ser feito a partir do 1º dia do mês do aniversário, por 3 meses.'),
      campo('Pediu para voltar ao saque-rescisão? Em que mês? (opcional)', f.retorno, 'A volta só vale no 1º dia do 25º mês depois do pedido. Deixe em branco se não pediu.')),
    antecipou, p.antecipou && campo('Quanto do saque anual já está comprometido com o banco', f.alienado, 'Está no contrato da antecipação. Se não souber, deixe um valor alto: a conta fica mais cautelosa.'),
  ].filter(Boolean) : p.aniv === '?' ? [h('p', { class: 'mudo peq' }, 'Sem saber, a conta usa o saque-rescisão. Abaixo ela mostra quanto muda se você estiver no saque-aniversário.')] : []));
  const criseBox = h('div', { class: 'pilha', 'aria-live': 'polite' }), desenhaCrise = () => criseBox.replaceChildren(...conteudoCrise(app, p));
  const extrasBox = h('div', { class: 'pilha j' });
  const desenhaExtras = () => {
    extrasBox.replaceChildren(
      ...p.extras.map((e, i) => h('div', { class: 'po-extra' }, h('span', null, e.nome), h('span', { class: 'num' }, brl(e.valor)), h('button', { type: 'button', class: 'bt txt', 'aria-label': `Tirar ${e.nome}`, onclick: () => { p.extras.splice(i, 1); desenhaExtras(); calcula(); } }, 'Tirar'))),
      ...(p.extras.length < C.MAX_EXTRAS ? [novoExtra()] : []));
  };
  const novoExtra = () => {
    const nome = h('input', { id: 'po-extra-nome', autocomplete: 'off', maxlength: 40, placeholder: 'Ex.: dinheiro guardado em casa', 'aria-label': 'Nome do dinheiro guardado' }), val = dinheiro('po-extra-valor', 0, 'Valor guardado'), msg = h('div', { role: 'alert' });
    const ok = () => { const v = le(val.value), n = nome.value.trim().slice(0, 40); if (!n || !(v > 0)) { msg.replaceChildren(h('p', { class: 'nota erro' }, 'Escreva um nome e um valor como 500,00.')); return; } p.extras.push({ nome: n, valor: v }); desenhaExtras(); calcula(); };
    return h('div', { class: 'pilha j' }, h('div', { class: 'duas' }, campo('Outro dinheiro guardado (opcional)', nome, 'Que não está na reserva nem nos investimentos do app.'), campo('Valor', val)), h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt', onclick: ok }, 'Somar este valor')), msg);
  };
  const calcula = () => {
    const v = { sal: le(f.sal.value), fgts: le(f.fgts.value), ess: le(f.ess.value), alienado: le(f.alienado.value), media3: le(f.media3.value), renda: le(f.renda.value), normal: le(f.normal.value) }, out = +f.outros.value || 0;
    const falta = [[v.sal != null, 'o salário'], [v.fgts != null, 'o saldo do FGTS'], [v.ess != null, 'o gasto essencial'], [v.alienado != null, 'o valor da antecipação'], [v.media3 != null, 'a média dos salários'], [v.renda != null, 'a renda que continua'], [v.normal != null, 'o gasto normal'], [Number.isInteger(out) && out >= 0 && out <= 36, 'os meses em outros empregos (0 a 36)']].filter(([ok]) => !ok).map(([, n]) => n);
    if (falta.length) { erro.replaceChildren(h('p', { class: 'nota erro' }, `Confira ${falta.join(', ')}. Use valores como 3.000,00.`)); return; }
    erro.replaceChildren();
    c.salario = v.sal;
    Object.assign(p, { tipo: C.TIPOS[f.tipo.value] ? f.tipo.value : 'semJusta', admissao: f.adm.value, saida: f.sai.value || hoje(), fgts: v.fgts, pedido: +f.pedido.value || 1, essencialManual: v.ess === R.essencial && !p.essencialManual ? 0 : v.ess,
      retornoPedido: f.retorno.value, mesAniv: +f.mesAniv.value || 0, antecipou: antecipou.querySelector('input').checked, alienado: v.alienado, media3: v.media3, outrosMeses: out,
      outraRenda: outraRenda.querySelector('input').checked, renda: v.renda, normalManual: v.normal, seguroMes2: mes2.querySelector('input').checked, upd: hoje() });
    if (p.admissao && p.saida < p.admissao) { erro.replaceChildren(h('p', { class: 'nota erro' }, 'A data de saída vem antes da admissão.')); return; }
    guarda(app);
    saida.replaceChildren(...resultado(app, p).filter(Boolean)); desenhaCrise();
  };
  for (const el of Object.values(f)) el.addEventListener(el.tagName === 'SELECT' || el.type === 'date' || el.type === 'month' ? 'change' : 'input', () => { if (el === f.mesAniv || el === f.tipo) desenhaAniv(); calcula(); });
  desenhaAniv(); desenhaExtras(); calcula();

  return [cab(t), h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, 'Sem pânico: aqui você vê quantos meses aguenta sem salário. A conta soma a reserva, a rescisão, o FGTS que dá para sacar e o seguro-desemprego, e tira o gasto de cada mês. Tudo fica no seu aparelho.'),
    saida,
    folha('Seus dados',
      h('div', { class: 'duas' },
        campo('Salário bruto (o da carteira)', f.sal, 'É o mesmo de Salário e direitos.'), campo('Como seria a saída', f.tipo),
        campo('Data de admissão', f.adm, 'O primeiro dia na empresa, como na carteira.'), campo('Data de saída (ou a de hoje, para simular)', f.sai),
        campo('Saldo do FGTS', f.fgts, 'Veja no aplicativo FGTS da Caixa, em "Meus FGTS".'), campo('Pedido de seguro-desemprego', f.pedido, 'Conte as vezes em que já recebeu o seguro.')),
      h('div', { class: 'pilha j' }, h('strong', null, 'Está no saque-aniversário do FGTS?'), aniv,
        explica('Onde vejo isso?', 'No aplicativo FGTS, toque em "Saque-aniversário". Se aparecer a opção ativa (ou a data do próximo saque), você está nele.', 'Quem está no saque-aniversário e é demitido só pode sacar a multa de 40%. O resto do saldo fica preso, e o saque anual continua no mês do aniversário.'),
        aniBox),
      campo('Quanto você gasta por mês com o essencial', f.ess, R.origem === 'extrato' ? `Veio dos seus lançamentos: a mediana dos últimos meses em ${R.centros.length} centros essenciais (moradia, comida, saúde...). Pode mudar.` : 'Moradia, comida, contas da casa, saúde, transporte e escola. Some o que não dá para cortar.'),
      h('details', { class: 'po-mais' }, h('summary', null, 'Mais detalhes (opcional)'), h('div', { class: 'pilha j' },
        h('div', { class: 'duas' },
          campo('Média dos 3 últimos salários', f.media3, 'O seguro usa essa média. Em branco, a conta usa o salário acima.'),
          campo('Meses com carteira em outros empregos nos últimos 3 anos', f.outros, 'Conta para o tempo do seguro-desemprego.'),
          campo('Dinheiro que continua entrando por mês', f.renda, 'Por exemplo, um aluguel que você recebe ou um trabalho por conta.'),
          campo('Gasto normal do mês (com tudo)', f.normal, 'Em branco, a conta usa a mediana de todos os seus lançamentos.')),
        outraRenda, mes2, extrasBox)),
      erro),
    folha('E se eu cortar o não essencial?', criseBox),
    folha('Simulação ou aconteceu?',
      h('div', { class: 'opcoes', role: 'radiogroup', 'aria-label': 'Simulação ou aconteceu' }, [['simula', 'É só uma simulação'], ['real', 'Aconteceu: perdi o emprego']].map(([v, n]) =>
        h('label', null, h('input', { type: 'radio', name: 'po-modo', value: v, checked: p.modo === v, onchange: () => { p.modo = v; p.upd = hoje(); app.salvar(); toast(v === 'real' ? 'Pronto: a Gaveta vai lembrar os prazos do seguro e da rescisão.' : 'Pronto: é só uma simulação, sem lembretes.'); } }), n))),
      h('p', { class: 'mudo peq' }, p.modo === 'real' ? `Com a data de saída ${dia(p.saida)}, a Gaveta lembra: no 7º dia, que já dá para pedir o seguro; no 10º, o prazo para a empresa pagar a rescisão; e 20 dias antes do fim do prazo do seguro (120 dias). Os lembretes no celular seguem os avisos que você ligou.` : 'Na simulação a Gaveta não manda lembretes. Se acontecer, marque "Aconteceu" para ser lembrado dos prazos.')),
    rodape(p))];
}

/* ---------- Resultado ---------- */
function resultado(app, p) {
  const s = app.state, cmp = C.comparar(s, p, { faixa: faixaDe(s) }), x = cmp.normal, E = x.entradas, sg = E.seguro, fg = x.fgts;
  if (x.precisaGasto) return [folha('Quanto tempo você aguenta', h('p', { class: 'vazio' }, 'Digite quanto você gasta por mês com o essencial (moradia, comida, contas e saúde) para ver a conta.'))];
  const nomeFonte = { investimentos: 'investimentos que dá para resgatar', cofrinho: 'cofrinho da reserva', ambos: 'cofrinho e investimentos' }[reserva(s, faixaDe(s)).fonte] || 'cofrinho da reserva';
  const max = Math.max(1, ...x.linhas.map(l => l.caixa));
  const topo = resumoTela({ rotulo: 'Quanto tempo você aguenta', valor: x.teto ? 'Você aguenta mais de 3 anos' : `Você aguenta cerca de ${C.frasePista(x)}`, tom: 'acc',
    frase: `${x.teto ? 'A conta para em 36 meses: o dinheiro passa disso com o gasto de hoje.' : `Com o gasto de hoje, o dinheiro acaba por volta de ${mesNome(x.acaba).toLowerCase()}.`} Estimativa; confira.` });
  topo.querySelector('.resumo-valor').id = 'po-frase';
  return [h('div', { class: 'po-resumo' }, topo), verDetalhes('pouso', 'Ver a conta e o mês a mês', folha('Quanto tempo você aguenta',
    h('ul', { class: 'po-conta' },
      linha(['Reserva de emergência ', h('span', { class: 'mudo peq' }, `(${nomeFonte})`)], E.reserva),
      E.extras > 0 && linha('Outro dinheiro guardado', E.extras, { sinal: '+ ' }),
      linha('Rescisão (o que a empresa paga)', E.rescisao, { sinal: '+ ', nota: x.rescisao ? 'Estimativa com aviso prévio indenizado. A empresa tem até 10 dias para pagar.' : x.erroResc || 'Informe o salário e a data de admissão para incluir a rescisão.' }),
      linha('FGTS que dá para sacar na saída', E.fgts, { sinal: '+ ', nota: fg.regra === 'aniversario' ? 'Você está no saque-aniversário: na demissão sai só a multa. O resto do saldo fica na conta.' : p.tipo === 'pedido' || p.tipo === 'justa' ? 'Nesta saída o FGTS não pode ser sacado.' : null }),
      sg.n > 0 ? linha(`Seguro-desemprego (${sg.n} parcelas de ${brl(sg.valor)})`, sg.total, { sinal: '+ ', nota: `Uma parcela por mês a partir do ${p.seguroMes2 ? '2º' : '1º'} mês. Pedido do 7º ao 120º dia depois da saída.` })
        : linha('Seguro-desemprego', 0, { nota: sg.motivo }),
      E.saqueAnual.length > 0 && linha('Saque-aniversário do FGTS no caminho', E.saqueAnual.reduce((a, q) => a + q.valor, 0), { sinal: '+ ', nota: E.saqueAnual.map(q => `${mesNome(q.ym)}: ${brl(q.valor)}`).join('; ') }),
      E.renda > 0 && linha('Dinheiro que continua entrando, por mês', E.renda, { sinal: '+ ' }),
      linha('Gasto do mês (normal)', x.gasto.porMes(0, false), { sinal: '− ', cls: 'menos', nota: x.gasto.semExtrato ? 'Sem lançamentos para ver o gasto normal, a conta usa o essencial.' : 'A mediana de todos os seus lançamentos dos últimos meses, mais as despesas do ano do mês.' })),
    p.aniv === '?' && fg.regra === 'rescisao' && fg.seAniversario != null && E.fgts !== fg.seAniversario && h('p', { class: 'nota aviso' }, `Se você estiver no saque-aniversário, na demissão só sai a multa: o FGTS da saída cairia de ${brl(E.fgts)} para ${brl(fg.seAniversario)}. Confira no app FGTS.`),
    x.provisorio && h('p', { class: 'nota aviso' }, 'A confirmar: as faixas do seguro-desemprego e as tabelas de 2027 ainda não saíram. A conta usa as de 2026, com o piso no salário mínimo de 2027 (R$ 1.743,00).'),
    h('details', { class: 'po-meses' }, h('summary', null, 'Ver mês a mês'),
      h('ul', { class: 'po-barras', 'aria-label': 'Dinheiro no fim de cada mês' }, x.linhas.map((l, i) => h('li', { class: 'po-barra' + (l.caixa < 0 ? ' acabou' : '') },
        h('span', { class: 'po-mes' }, `${Mai(MESES[+l.ym.slice(5, 7) - 1]).slice(0, 3)}/${l.ym.slice(2, 4)}`),
        h('span', { class: 'po-trilho', 'aria-hidden': 'true' }, h('span', { class: 'po-cheio', style: { width: `${Math.max(0, Math.min(100, l.caixa / max * 100)).toFixed(1)}%` } })),
        h('span', { class: 'po-v num' }, l.caixa < 0 ? 'acabou' : brl(l.caixa)),
        h('small', { class: 'mudo peq po-es' }, i === 0 ? `mês da saída · entram rescisão e FGTS: ${brl(l.entra)}` : `entra ${brl(l.entra)} · sai ${brl(l.sai)}`))))))),
  ];
}

/* ---------- Modo crise ---------- */
function conteudoCrise(app, p) {
  const s = app.state, hj = hoje(), cmp = C.comparar(s, p, { faixa: faixaDe(s) }), k = C.cortes(s, hj), cr = p.crise?.ativo;
  if (cmp.crise.precisaGasto) return [h('p', { class: 'mudo' }, 'Com o gasto essencial preenchido, aqui aparece quanto tempo a mais você ganha cortando o resto.')];
  const gC = cmp.crise.gasto.porMes(0, true), lista = (t, xs, vazio) => h('div', { class: 'po-coluna' }, h('h3', null, t), xs.length ? h('ul', { class: 'po-lista' }, xs.map(c => h('li', null, h('span', null, c.nome), h('span', { class: 'num mudo' }, c.valor ? brl(c.valor) + '/mês' : '—')))) : h('p', { class: 'mudo peq' }, vazio));
  return [
    h('p', { class: 'po-crise-frase', id: 'po-crise-frase' }, cmp.crise.teto ? 'Só com o essencial, o dinheiro passa de 3 anos.' : `Só com o essencial, você aguenta cerca de ${C.frasePista(cmp.crise)}${cmp.ganho >= 0.5 ? `: ${C.frasePista({ meses: cmp.ganho, teto: false })} a mais` : ''}.`),
    h('p', { class: 'mudo' }, `O gasto do mês fica em torno de ${brl(gC)}: o essencial${cmp.crise.gasto.dividas ? `, o mínimo das dívidas (${brl(cmp.crise.gasto.dividas)})` : ''}, as despesas do ano e as parcelas de cartão que já existem.`),
    h('div', { class: 'po-colunas' }, lista('Continua (essencial)', k.essenciais, 'Nenhum centro essencial escolhido.'), lista('Seria cortado', k.cortados, 'Nada para cortar.')),
    h('p', { class: 'mudo peq' }, 'Quer mudar o que é essencial? Escolha os centros em ', h('a', { href: '#metas', onclick: e => { e.preventDefault(); app.ir('metas'); } }, 'Reserva e metas'), '.'),
    cr && h('p', { class: 'nota aviso po-ligado', role: 'status' }, `Modo crise ligado desde ${dia(p.crise.desde)}. O plano do mês mostra só o essencial; nada do seu plano foi apagado.`),
    h('div', { class: 'linha' }, cr
      ? h('button', { type: 'button', class: 'bt', id: 'po-crise', onclick: () => desligar(app) }, 'Desligar modo crise')
      : h('button', { type: 'button', class: 'bt pri', id: 'po-crise', onclick: () => ligar(app, k) }, 'Ligar modo crise')),
  ].filter(Boolean);
}
async function ligar(app, k) {
  const nomes = k.cortados.map(c => c.nome), txt = nomes.length ? nomes.slice(0, 4).join(', ') + (nomes.length > 4 ? ` e mais ${nomes.length - 4}` : '') : 'nenhum centro';
  if (!await confirmar('Ligar o modo crise', `O plano do mês passa a mostrar só o essencial, com limite zero em: ${txt}. Nada do seu plano é apagado: ao desligar, ele volta a ser como era.`, 'Ligar modo crise', false)) return;
  C.ligarCrise(app.state, hoje()); app.salvar(); toast('Modo crise ligado. Você pode desligar quando quiser.');
}
async function desligar(app) {
  if (!await confirmar('Desligar o modo crise', 'O plano do mês volta a ser como era antes do modo crise.', 'Desligar', false)) return;
  C.desligarCrise(app.state); app.salvar(); toast('Modo crise desligado: o plano voltou ao normal.');
}

/* ---------- Fontes ---------- */
function rodape(p) {
  const T = tabela(+String(p.saida || hoje()).slice(0, 4));
  return h('footer', { class: 'pilha j po-rodape' }, avisoEstimativa(AVISO),
    h('p', { class: 'mudo peq' }, 'A Gaveta não recomenda antecipar o saque-aniversário, tomar empréstimo nem resgatar investimentos: a conta só mostra o dinheiro que você já tem. Investimento que não dá para resgatar logo (como imóvel ou previdência) não entra.'),
    h('p', { class: 'mudo peq' }, 'A reserva vem de Reserva e metas. A rescisão segue as mesmas contas de Salário e direitos.'),
    h('p', { class: 'mudo peq' }, `Seguro-desemprego: ${T.seguro.fonte}; teto de ${brl(T.seguro.teto)} e piso de ${brl(T.salarioMinimo)} (o salário mínimo). Parcelas e requisitos: Lei 7.998/1990, arts. 3º a 5º, e gov.br (pedido do 7º ao 120º dia, parcela a cada 30 dias). FGTS: Lei 8.036/1990 (saque na demissão, multa, saque-aniversário e o Anexo com as alíquotas; volta ao saque-rescisão no 25º mês, art. 20-C). Prazo da rescisão: art. 477 da CLT. Conferido em 31/12/2026.`));
}

export const TELAS = { [TELA]: ['Se eu perder o emprego', tela] };
export const FERR = [[TELA, 'Se eu perder o emprego', 'Quantos meses você aguenta sem salário, somando reserva, rescisão, FGTS e seguro-desemprego, e o modo crise que corta o não essencial.']];
/** Visão geral: uma linha enquanto o modo crise estiver ligado ou o prazo do seguro estiver correndo. */
export function avisos(app) {
  if (app.session?.active) return [];
  const p = app.state.pouso; if (!p) return [];
  const ir = () => app.ir(TELA), hj = hoje();
  if (p.modo === 'real' && p.saida && p.tipo === 'semJusta' && !p.outraRenda) {
    const d7 = somaDias(p.saida, 7), d120 = somaDias(p.saida, 120);
    if (hj >= d7 && hj <= d120) return [[`Prazo do seguro-desemprego: até ${dia(d120)}.`, 'Ver a pista', ir, 50]];
  }
  if (p.crise?.ativo) return [[`Modo crise ligado desde ${dia(p.crise.desde)}: o plano mostra só o essencial.`, 'Ver a pista', ir, 70]];
  return [];
}
export function blocoVisao() { return null; }
