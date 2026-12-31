// Tela "Benefício do INSS": cadastrar o benefício (apelido, valor bruto e dia do pagamento), trazer o extrato do Meu INSS
// (colar o texto ou abrir o PDF), ver cada desconto em verde, amarelo ou vermelho, seguir o caminho oficial do "Não reconheço"
// e ver a margem consignável e o teto de juros. Letra grande, um botão principal por tela, siglas explicadas.
// A Gaveta não pede CPF, senha do gov.br nem o número completo do benefício, não entra no Meu INSS e não contesta por ninguém.
import { h, brl, dia, mesNome, plural, toast, campo, janela, confirmar, vibra, resumoTela, verDetalhes } from './ui.js';
import { parseMoney } from './parsers.js';
import { lerPDF } from './pdf.js';
import * as C from './inss-calc.js';

const cab = t => h('div', { class: 'cab' }, h('h1', null, t));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const reais = c => c ? (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
const dinheiro = (name, c, p = {}) => h('input', { name, inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', value: reais(c), ...p });
const lerValor = (v, rotulo, obrig = false) => { const s = String(v ?? '').trim(); if (!s) { if (obrig) throw new Error(`${rotulo}: informe o valor.`); return 0; } const n = parseMoney(s); if (n == null || n < 0) throw new Error(`${rotulo}: informe um valor como 1.518,00.`); return n; };
const pctTxt = n => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + '%';
const E = app => app.state.inss;
const hoje = () => C.hojeLocal();
const novoId = () => crypto.randomUUID();
const benef = (app, id) => E(app).beneficios.find(b => b.id === id) || null;
const vai = (app, p = {}) => { vibra(6); app.ir('inss', p); };
const bpcVisita = new Map(); // BPC ou não: só nesta visita (o tipo do benefício não vai para o cofre)
let pendente = null, erroLeitura = '';

/** Link só para endereço oficial fixo no código (INSS no gov.br, Meu INSS e o 135); qualquer outro vira texto. */
const linkOficial = ([url, nome]) => C.urlPermitida(url) ? h('a', { href: url, class: 'bt inss-site', ...(url.startsWith('tel:') ? {} : { target: '_blank', rel: 'noopener noreferrer' }) }, nome, url.startsWith('tel:') ? '' : ' ↗') : h('span', null, nome);
const links = () => h('div', { class: 'linha inss-links' }, [C.LINKS.meuinss, C.LINKS.tel, C.LINKS.inss].map(linkOficial));
const aConfirmar = () => h('span', { class: 'chip inss-confirmar' }, 'a confirmar');
const semGolpe = () => h('p', { class: 'nota aviso' }, h('strong', null, 'O INSS não manda WhatsApp nem SMS e não liga pedindo dados. '), 'Não pague nada a ninguém para "liberar" ou "cancelar" desconto. Entre sempre pelo aplicativo Meu INSS ou pelo 135.');

/* ---------- Cadastro ---------- */
function camposBenef(b = {}) {
  return [
    campo('Como quer chamar este benefício?', h('input', { name: 'apelido', required: true, maxlength: 40, autocomplete: 'off', value: b.apelido || '', placeholder: 'Ex.: Aposentadoria da mãe' }), 'Um apelido só para você reconhecer. Não use o nome completo nem números.'),
    h('div', { class: 'grade' },
      campo('Valor bruto (antes dos descontos)', dinheiro('bruto', b.bruto), 'Está no Meu INSS, em Extrato de pagamento. Pode deixar em branco: o extrato preenche.'),
      campo('Dia em que o dinheiro cai', h('input', { name: 'dia', type: 'number', inputmode: 'numeric', min: 1, max: 31, value: b.diaPagamento || '', placeholder: 'Ex.: 26' }), 'Nesse dia a Gaveta lembra de conferir o extrato.')),
    campo('4 últimos números do benefício (opcional)', h('input', { name: 'final4', inputmode: 'numeric', maxlength: 4, pattern: '\\d{4}', autocomplete: 'off', value: b.final4 || '', placeholder: 'Ex.: 1234' }), 'Só serve para separar dois benefícios no mesmo extrato. A Gaveta não guarda o número completo nem o CPF.'),
  ];
}
function lerBenef(f, b) {
  const apelido = C.mascara(String(f.get('apelido') || '')).trim().slice(0, 40), bruto = lerValor(f.get('bruto'), 'Valor bruto'), d = String(f.get('dia') || '').trim(), dn = d ? +d : 0, f4 = String(f.get('final4') || '').trim();
  if (!apelido) throw new Error('Dê um apelido ao benefício.');
  if (d && !(Number.isInteger(dn) && dn >= 1 && dn <= 31)) throw new Error('O dia do pagamento vai de 1 a 31.');
  if (f4 && !/^\d{4}$/.test(f4)) throw new Error('Informe só os 4 últimos números, ou deixe em branco.');
  Object.assign(b, { apelido, bruto, diaPagamento: dn, final4: f4 });
  return b;
}
function sugestaoGrupo(app) {
  const S = app.session, gs = S?.groups || [];
  if (S?.active) return h('p', { class: 'nota inss-grupo' }, `Você está em ${S.spaceName}: quem está no grupo vê o mesmo quadro e os mesmos avisos na tela.`);
  if (!gs.length) return h('p', { class: 'mudo peq' }, 'Ajuda alguém da família? Crie um grupo em Segurança e dados e guarde o benefício lá: os dois veem o mesmo quadro.');
  return h('div', { class: 'nota inss-grupo pilha j' }, h('p', null, h('strong', null, 'Cuida do benefício junto com alguém? '), 'Guarde no grupo da família: quem está no grupo vê o mesmo quadro. Se guardar aqui, fica só nas suas finanças pessoais.'),
    h('div', { class: 'linha' }, gs.slice(0, 3).map(g => h('button', { type: 'button', class: 'bt', onclick: () => app.trocaEspaco?.(g.id) }, `Guardar no grupo ${g.name}`))));
}
function cadastro(app, t) {
  const e = E(app), primeira = !e.beneficios.length, erro = h('div', { role: 'alert' });
  const form = h('form', { class: 'pilha', id: 'inss-cadastro', onsubmit: ev => { ev.preventDefault();
    try { const b = lerBenef(new FormData(form), { id: novoId(), apelido: '', final4: '', bruto: 0, diaPagamento: 0 }); if (e.beneficios.length >= C.MAX_BENEF) throw new Error(`O limite é de ${C.MAX_BENEF} benefícios.`);
      e.beneficios.push(b); app.params = { v: 'trazer', b: b.id }; app.salvar(); toast(`${b.apelido} cadastrado. Agora traga o extrato do Meu INSS.`); }
    catch (x) { erro.replaceChildren(h('p', { class: 'nota erro' }, x.message)); } } },
  camposBenef(), erro, h('div', { class: 'linha' }, h('button', { class: 'bt pri inss-grande' }, 'Cadastrar'), !primeira && h('button', { type: 'button', class: 'bt txt', onclick: () => vai(app) }, 'Voltar')));
  return [cab(t), h('div', { class: 'pilha inss' },
    primeira && folha(null, h('p', { class: 'frase' }, 'O benefício chegou certo?'),
      h('p', null, 'Todo mês, cole o extrato do Meu INSS e a Gaveta mostra cada desconto em cores: verde está certo, amarelo é para conferir e vermelho parece irregular.'),
      h('p', { class: 'mudo' }, 'A Gaveta não pede CPF, senha do gov.br nem o número completo do benefício, e não entra no Meu INSS por você.')),
    sugestaoGrupo(app),
    folha(primeira ? 'Cadastrar o benefício (uma vez só)' : 'Cadastrar outro benefício', form))];
}
function editar(app, b) {
  const e = E(app);
  return janela(`Editar ${b.apelido}`, h('div', { class: 'pilha' }, camposBenef(b),
    h('button', { type: 'button', class: 'bt txt perigo', onclick: async ev => { ev.target.closest('dialog').close();
      if (!await confirmar('Excluir o benefício', `Sai ${b.apelido}, os meses guardados, os contratos e as contestações anotadas dele.`, 'Excluir')) return;
      const antes = JSON.parse(JSON.stringify(e)); for (const k of ['historico', 'reconhecidos', 'margemOficial', 'contratos', 'contestacoes']) e[k] = e[k].filter(x => x.benef !== b.id);
      e.beneficios = e.beneficios.filter(x => x.id !== b.id); app.params = {}; app.salvar();
      toast(`${b.apelido} excluído.`, false, { rotulo: 'Desfazer', fn: () => { Object.assign(e, antes); app.salvar(); } }); } }, 'Excluir este benefício')),
  { ok: 'Salvar', onOk: f => { lerBenef(f, b); app.salvar(); toast('Benefício atualizado.'); } });
}

/* ---------- Trazer o extrato ---------- */
async function lerArquivo(app, b, file) {
  erroLeitura = '';
  if (!file) return;
  if (file.size > 10 * 1024 * 1024) { erroLeitura = 'Arquivo grande demais. O extrato do Meu INSS tem poucas páginas.'; return app.tela(); }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const tenta = async senha => {
    try { const doc = await lerPDF(bytes, senha); senha = ''; processar(app, b, doc.linhas.map(l => l.texto).join('\n')); }
    catch (x) {
      if (x.codigo === 'senha' || x.codigo === 'senha-errada') return pedeSenha(app, b, tenta, x.codigo === 'senha-errada');
      erroLeitura = x.codigo === 'sem-texto' ? 'Este PDF é uma imagem (foto ou digitalização), e a Gaveta não lê imagem. Abra o extrato no Meu INSS, copie o texto e cole aqui.' : `${x.message} Se não der, copie o texto do extrato e cole aqui.`;
      app.tela();
    }
  };
  await tenta('');
}
function pedeSenha(app, b, tenta, errou) {
  const inp = h('input', { type: 'password', name: 'senha', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', required: true, maxlength: 128 });
  return janela('O PDF tem senha', h('div', { class: 'pilha' }, errou && h('p', { class: 'nota erro' }, 'A senha não abriu o PDF. Tente de novo.'),
    h('p', { class: 'mudo' }, 'A senha só serve para abrir o arquivo agora: a Gaveta não guarda.'), campo('Senha do PDF', inp)),
  { ok: 'Abrir', onOk: f => { const s = String(f.get('senha') || ''); inp.value = ''; setTimeout(() => tenta(s), 0); } });
}
function processar(app, b, texto) {
  const e = E(app), r = C.interpretar(texto);
  if (!r.blocos.length) { erroLeitura = 'Não encontrei os valores do extrato. Copie a parte do Extrato de pagamento que tem a lista de descontos com os valores (ex.: 216 CONSIGNAÇÃO ... 350,00).'; return app.tela(); }
  erroLeitura = '';
  const itens = r.blocos.map(bl => ({ bl, b: r.blocos.length === 1 && b ? b : C.benefDoBloco(e.beneficios, bl) || (r.blocos.length === 1 ? b : null), ym: bl.ym }));
  for (const x of itens) if (x.bl.bpc && x.b) bpcVisita.set(x.b.id, true);
  if (itens.every(x => x.b && x.ym) && new Set(itens.map(x => x.b.id + x.ym)).size === itens.length) return guardar(app, itens);
  pendente = { itens, de: b?.id || '' }; app.ir('inss', { v: 'confirmar', b: b?.id || '' });
}
function guardar(app, itens) {
  const e = E(app), antes = JSON.parse(JSON.stringify({ historico: e.historico, beneficios: e.beneficios }));
  for (const x of itens) {
    C.guardarMes(e, x.b.id, { ...x.bl, ym: x.ym });
    if (!x.b.bruto) x.b.bruto = x.bl.linhas.filter(l => l.tipo === 'beneficio').reduce((a, l) => a + l.valor, 0) || x.bl.bruto;
  }
  pendente = null; const p = itens[0]; app.params = { v: 'conferir', b: p.b.id, ym: p.ym }; app.salvar(); vibra();
  toast(itens.length > 1 ? `${itens.length} meses guardados.` : `Extrato de ${mesNome(p.ym).toLowerCase()} guardado.`, false, { rotulo: 'Desfazer', fn: () => { Object.assign(e, antes); app.params = { v: 'trazer', b: p.b.id }; app.salvar(); } });
}
function trazer(app, t, b) {
  const area = h('textarea', { id: 'inss-texto', rows: 8, maxlength: C.MAX_TEXTO, spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Texto do extrato de pagamento', placeholder: 'Cole aqui o texto do Extrato de pagamento' });
  const arq = h('input', { type: 'file', id: 'inss-pdf', class: 'vh', accept: '.pdf,application/pdf', 'aria-label': 'PDF do extrato do Meu INSS', onchange: ev => { const f = ev.target.files[0]; ev.target.value = ''; lerArquivo(app, b, f); } });
  return [cab(t), h('div', { class: 'pilha inss' },
    folha(`Conferir o extrato: ${b.apelido}`,
      h('ol', { class: 'passos-num inss-passos' },
        h('li', null, 'Abra o aplicativo ', h('strong', null, 'Meu INSS'), ' (ou o site) e entre com a sua conta gov.br.'),
        h('li', null, 'Toque em ', h('strong', null, 'Extrato de pagamento'), ' e escolha o mês.'),
        h('li', null, 'Toque em ', h('strong', null, 'Baixar PDF'), ' e abra aqui. Ou copie o texto da tela e cole abaixo.')),
      links(),
      h('div', { class: 'linha' }, h('label', { for: 'inss-pdf', class: 'bt pri inss-grande', role: 'button', tabindex: 0, onkeydown: ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); arq.click(); } } }, 'Abrir o PDF do Meu INSS'), arq),
      h('p', { class: 'mudo' }, 'Ou cole o texto:'), area,
      erroLeitura && h('p', { class: 'nota erro', role: 'alert', id: 'inss-erro' }, erroLeitura),
      h('div', { class: 'linha' }, h('button', { class: 'bt inss-grande', id: 'inss-ler', onclick: () => processar(app, b, area.value) }, 'Ler o texto'), h('button', { class: 'bt txt', onclick: () => { erroLeitura = ''; vai(app); } }, 'Voltar')),
      h('p', { class: 'mudo peq' }, 'O texto e o PDF são lidos aqui no aparelho. Ficam guardados só os descontos e valores, sem CPF e sem o número do benefício.')),
    semGolpe())];
}
function confirmarBlocos(app, t) {
  const e = E(app), P = pendente; if (!P) return vai(app);
  const sel = P.itens.map(x => ({ x, b: h('select', { name: 'b', value: x.b?.id || '' }, h('option', { value: '' }, 'Escolha…'), e.beneficios.map(b => h('option', { value: b.id }, b.apelido))),
    m: h('input', { type: 'month', name: 'm', value: x.ym || C.competenciaProvavel(hoje()), max: hoje().slice(0, 7), required: true }) }));
  const erro = h('div', { role: 'alert' });
  return [cab(t), h('div', { class: 'pilha inss' }, folha('Confira antes de guardar',
    h('p', null, P.itens.length > 1 ? `Encontrei ${P.itens.length} extratos no texto. Diga de qual benefício e de qual mês é cada um.` : 'Diga de qual mês é este extrato.'),
    h('ul', { class: 'pilha j' }, sel.map(({ x, b, m }, i) => h('li', { class: 'inss-bloco pilha j' },
      h('p', null, h('strong', null, `Extrato ${i + 1}`), x.bl.final4 ? ` · benefício terminado em ${x.bl.final4}` : '', ` · bruto ${brl(x.bl.bruto)} · ${plural(x.bl.linhas.filter(l => !l.credito).length, 'desconto', 'descontos')}`),
      h('div', { class: 'grade' }, campo('Benefício', b), campo('Mês (competência)', m))))),
    erro,
    h('div', { class: 'linha' }, h('button', { class: 'bt pri inss-grande', onclick: () => {
      try { const itens = sel.map(({ x, b, m }) => { const bb = benef(app, b.value); if (!bb) throw new Error('Escolha o benefício de cada extrato.'); if (!/^\d{4}-\d{2}$/.test(m.value)) throw new Error('Escolha o mês de cada extrato.'); return { ...x, b: bb, ym: m.value }; });
        if (new Set(itens.map(x => x.b.id + x.ym)).size !== itens.length) throw new Error('Dois extratos ficaram com o mesmo benefício e o mesmo mês.');
        guardar(app, itens); } catch (x) { erro.replaceChildren(h('p', { class: 'nota erro' }, x.message)); } } }, 'Guardar e conferir'),
    h('button', { class: 'bt txt', onclick: () => { pendente = null; vai(app); } }, 'Cancelar'))))];
}

/* ---------- Semáforo ---------- */
const selo = cor => h('span', { class: `inss-selo inss-selo-${cor}` }, h('span', { 'aria-hidden': 'true' }, cor === 'verde' ? '✓' : cor === 'amarelo' ? '?' : '!'), C.COR[cor]);
function linhaDesconto(app, b, ym, d) {
  const e = E(app), acoes = [];
  if (d.acoes.includes('reconhecer')) acoes.push(h('button', { class: 'bt inss-meu', onclick: () => { const antes = C.reconhecer(e, b.id, d, hoje()); app.salvar(); vibra();
    toast('Marcado como seu.', false, { rotulo: 'Desfazer', fn: () => { C.desmarcar(e, b.id, d.chave); if (antes) e.reconhecidos.push(antes); app.salvar(); } }); } }, 'É meu'));
  if (d.acoes.includes('contestar')) acoes.push(h('button', { class: 'bt inss-nao', onclick: () => vai(app, { v: 'nao', b: b.id, ym, chave: d.chave }) }, 'Não reconheço'));
  if (d.acoes.includes('ver')) acoes.push(h('button', { class: 'bt', onclick: () => vai(app, { v: 'nao', b: b.id, ym, chave: d.chave }) }, 'Ver o caminho'));
  if (d.acoes.includes('desmarcar')) acoes.push(h('button', { class: 'bt txt', onclick: () => { const r = C.desmarcar(e, b.id, d.chave); app.salvar(); toast('Voltou para conferir.', false, { rotulo: 'Desfazer', fn: () => { if (r) e.reconhecidos.push(r); app.salvar(); } }); } }, 'Não é meu, voltar a conferir'));
  return h('li', { class: `inss-linha inss-${d.cor}` },
    h('div', { class: 'inss-linha-cab' }, selo(d.cor), h('strong', { class: 'inss-desc' }, d.desc), h('span', { class: 'num inss-valor' }, brl(d.valor))),
    h('p', null, d.motivo), acoes.length > 0 && h('div', { class: 'linha inss-acoes' }, acoes));
}
function conferir(app, t, b, ymPedido) {
  const e = E(app), ms = C.meses(e, b.id);
  if (!ms.length) return trazer(app, t, b);
  const ym = ms.some(m => m.ym === ymPedido) ? ymPedido : ms[0].ym, A = C.avaliar(e, b.id, ym, { hoje: hoje() }), k = A.conta;
  const frase = k.vermelho ? `${plural(k.vermelho, 'desconto parece irregular', 'descontos parecem irregulares')}. Confira.` : k.amarelo ? `${plural(k.amarelo, 'desconto', 'descontos')} para você conferir.` : 'Tudo certo: nenhum desconto estranho.';
  const ordem = { vermelho: 0, amarelo: 1, verde: 2 }, ds = [...A.descontos].sort((x, y) => ordem[x.cor] - ordem[y.cor]);
  const seletor = ms.length > 1 && campo('Mês', h('select', { id: 'inss-mes', value: ym, onchange: ev => vai(app, { v: 'conferir', b: b.id, ym: ev.target.value }) }, ms.slice(0, 13).map(m => h('option', { value: m.ym }, mesNome(m.ym)))));
  return [cab(t), h('div', { class: 'pilha inss' },
    folha(null, h('p', { class: 'mudo inss-sub' }, `${b.apelido} · ${mesNome(ym)}`), h('p', { class: 'frase', id: 'inss-frase' }, frase),
      h('dl', { class: 'trio' }, [['Bruto', brl(A.mes.bruto)], ['Descontos', brl(A.totalDescontos)], ['Caiu na conta', brl(A.mes.liquido)]].map(([a, v]) => h('div', null, h('dt', null, a), h('dd', null, v)))),
      h('p', { class: 'mudo peq inss-legenda' }, selo('verde'), ' está certo · ', selo('amarelo'), ' confira · ', selo('vermelho'), ' parece irregular'),
      seletor),
    folha(`Descontos (${ds.length})`, ds.length ? h('ul', { class: 'inss-lista', id: 'inss-descontos' }, ds.map(d => linhaDesconto(app, b, ym, d))) : h('p', { class: 'vazio' }, 'Nenhum desconto neste mês.')),
    A.creditos.length > 0 && folha('Entradas', h('ul', { class: 'inss-lista' }, A.creditos.map(c => h('li', { class: 'inss-linha inss-credito' },
      h('div', { class: 'inss-linha-cab' }, h('strong', { class: 'inss-desc' }, c.desc), h('span', { class: 'num inss-valor pos' }, brl(c.valor))), c.tipo !== 'beneficio' && h('p', { class: 'mudo' }, c.motivo)))),
      A.devolucoes > 0 && C.contestacoesAbertas(e).some(c => c.benef === b.id) && h('p', { class: 'nota' }, 'Veio uma devolução. Se for do desconto que você contestou, marque abaixo, em Contestações, que a devolução caiu.')),
    A.terminaram.length > 0 && folha('Não vieram este mês', h('ul', { class: 'inss-lista' }, A.terminaram.map(x => h('li', { class: 'inss-linha inss-verde' },
      h('div', { class: 'inss-linha-cab' }, selo('verde'), h('strong', { class: 'inss-desc' }, x.desc), h('span', { class: 'num inss-valor mudo' }, brl(x.valor))), h('p', { class: 'mudo' }, x.motivo))))),
    contestacoesFolha(app, b),
    h('div', { class: 'linha' }, h('button', { class: 'bt pri inss-grande', onclick: () => vai(app, { v: 'trazer', b: b.id }) }, 'Trazer outro extrato'), h('button', { class: 'bt', onclick: () => vai(app, { v: 'margem', b: b.id }) }, 'Margem e juros'), h('button', { class: 'bt txt', onclick: () => vai(app) }, 'Voltar')))];
}

/* ---------- Não reconheço ---------- */
function situacao(app, c) {
  const P = C.prazos(c), devolver = () => janela('A devolução caiu', h('div', { class: 'pilha' }, campo('Quanto voltou?', dinheiro('v', c.valor, { autofocus: true }))),
    { ok: 'Salvar', onOk: f => { C.encerrar(c, 'devolvida', { devolvido: lerValor(f.get('v'), 'Valor'), hoje: hoje() }); app.salvar(); toast('Anotado: a devolução caiu.'); } });
  return h('li', { class: 'inss-contest pilha j', id: 'inss-c-' + c.id },
    h('p', null, h('strong', null, c.texto), c.valor ? ` · ${brl(c.valor)}` : '', h('br'), h('small', { class: 'mudo' }, `${C.CANAIS[c.canal]} em ${dia(c.data)}${c.protocolo ? ` · protocolo ${c.protocolo}` : ''}`)),
    c.status === 'aberta' ? [h('p', { class: 'mudo peq' }, `Prazo da entidade para mostrar a autorização: ${dia(P.entidade)}. A Gaveta pergunta em ${dia(P.lembrete)} se a devolução caiu.`),
      h('div', { class: 'linha' }, h('button', { class: 'bt', onclick: devolver }, 'A devolução caiu'), h('button', { class: 'bt txt', onclick: () => { C.encerrar(c, 'negada', { hoje: hoje() }); app.salvar(); toast('Anotado. Você pode reclamar de novo pelo 135 ou procurar a Defensoria Pública.'); } }, 'Foi negada'),
        h('button', { class: 'bt txt', onclick: () => { C.encerrar(c, 'desisti', { hoje: hoje() }); app.salvar(); } }, 'Desisti'))]
      : h('p', null, h('span', { class: 'chip' + (c.status === 'devolvida' ? ' paga' : '') }, C.STATUS[c.status]), c.devolvido ? ` ${brl(c.devolvido)} em ${dia(c.fim)}` : c.fim ? ` em ${dia(c.fim)}` : '',
        ' ', h('button', { class: 'bt txt', onclick: () => { C.encerrar(c, 'aberta'); app.salvar(); } }, 'Reabrir')));
}
function contestacoesFolha(app, b) {
  const cs = E(app).contestacoes.filter(c => c.benef === b.id); if (!cs.length) return null;
  return folha(`Contestações (${cs.length})`, h('ul', { class: 'pilha j', id: 'inss-contestacoes' }, cs.map(c => situacao(app, c))));
}
function naoReconheco(app, t, b, ym, chave) {
  const e = E(app), A = C.avaliar(e, b.id, ym, { hoje: hoje() }), d = A?.descontos.find(x => x.chave === chave);
  if (!d) return conferir(app, t, b, ym);
  const c = e.contestacoes.find(x => x.benef === b.id && x.chave === chave && x.status !== 'desisti');
  const erro = h('div', { role: 'alert' });
  const form = h('form', { class: 'pilha', id: 'inss-contestar', onsubmit: ev => { ev.preventDefault(); const f = new FormData(form);
    try { const data = String(f.get('data') || ''); if (data > hoje()) throw new Error('A data não pode ser no futuro.');
      const nc = C.novaContestacao(e, { benef: b.id, ym, linha: d, canal: f.get('canal'), data, protocolo: String(f.get('proto') || '') }, { id: novoId() });
      C.desmarcar(e, b.id, d.chave); app.params = { v: 'conferir', b: b.id, ym }; app.salvar(); vibra();
      toast(`Anotado. Em ${dia(C.prazos(nc).lembrete)} a Gaveta pergunta se a devolução caiu.`, false, { rotulo: 'Desfazer', fn: () => { e.contestacoes = e.contestacoes.filter(x => x !== nc); app.salvar(); } });
    } catch (x) { erro.replaceChildren(h('p', { class: 'nota erro' }, x.message)); } } },
  h('div', { class: 'grade' },
    campo('Por onde você contestou?', h('select', { name: 'canal', value: 'meuinss' }, Object.entries(C.CANAIS).map(([k, n]) => h('option', { value: k }, n)))),
    campo('Em que dia?', h('input', { type: 'date', name: 'data', required: true, max: hoje(), value: hoje() }))),
  campo('Número do protocolo (opcional)', h('input', { name: 'proto', maxlength: 40, autocomplete: 'off', placeholder: 'Ex.: o número que o 135 ou o Meu INSS deu' })),
  erro, h('div', { class: 'linha' }, h('button', { class: 'bt pri inss-grande' }, 'Anotar que contestei'), h('button', { type: 'button', class: 'bt txt', onclick: () => vai(app, { v: 'conferir', b: b.id, ym }) }, 'Ainda vou contestar')));
  return [cab(t), h('div', { class: 'pilha inss' },
    folha('Não reconheço este desconto',
      h('div', { class: `inss-linha inss-${d.cor}` }, h('div', { class: 'inss-linha-cab' }, selo(d.cor), h('strong', { class: 'inss-desc' }, d.desc), h('span', { class: 'num inss-valor' }, brl(d.valor))), h('p', { class: 'mudo' }, `${C.nomeTipo(d.tipo)} · ${mesNome(ym)}`)),
      h('p', null, 'Parece irregular? Confira pelo caminho oficial. Quem contesta é você (ou quem ajuda você): a Gaveta só organiza os passos e lembra das datas.'),
      h('ol', { class: 'passos-num inss-passos', id: 'inss-passos' }, C.passosContestar(d.tipo).map(p => h('li', null, p))),
      links(),
      h('p', { class: 'mudo peq' }, 'A Gaveta não promete prazo nem devolução: quem decide é o INSS, o banco ou a Justiça. Se não resolver, a Defensoria Pública ajuda de graça.')),
    c ? folha('Você já anotou a contestação', h('ul', { class: 'pilha j' }, situacao(app, c)), h('button', { class: 'bt txt', onclick: () => vai(app, { v: 'conferir', b: b.id, ym }) }, 'Voltar ao extrato'))
      : folha('Já contestou? Anote aqui', form),
    semGolpe())];
}

/* ---------- Margem e juros ---------- */
function margemOficial(app, b) {
  const e = E(app), at = e.margemOficial.find(x => x.benef === b.id), area = h('textarea', { name: 'txt', rows: 4, maxlength: C.MAX_TEXTO, spellcheck: 'false', autocomplete: 'off', placeholder: 'Cole aqui a parte do Extrato de Empréstimos com a margem disponível' });
  const v = { emprestimo: dinheiro('emp', at?.emprestimo), rmc: dinheiro('rmc', at?.rmc), rcc: dinheiro('rcc', at?.rcc) };
  area.addEventListener('input', () => { const r = C.lerMargemOficial(area.value, hoje()); if (r) for (const k of ['emprestimo', 'rmc', 'rcc']) if (r[k]) v[k].value = reais(r[k]); });
  return janela('Margem do Extrato de Empréstimos', h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, 'No Meu INSS, abra Extrato de empréstimos e baixe o PDF ou copie a parte da margem. Cole abaixo ou digite os valores.'), area,
    h('div', { class: 'grade' }, campo('Margem livre para empréstimo', v.emprestimo), campo('Livre no cartão de crédito (RMC)', v.rmc), campo('Livre no cartão de benefício (RCC)', v.rcc))),
  { ok: 'Salvar', onOk: f => {
    const m = { benef: b.id, data: hoje(), emprestimo: lerValor(f.get('emp'), 'Empréstimo'), rmc: lerValor(f.get('rmc'), 'RMC'), rcc: lerValor(f.get('rcc'), 'RCC') };
    e.margemOficial = e.margemOficial.filter(x => x.benef !== b.id); e.margemOficial.push(m); app.salvar(); toast('Margem do extrato oficial guardada.');
  } });
}
function editarContrato(app, b, c) {
  const e = E(app), base = c || { banco: '', tipo: 'emprestimo', parcela: 0, n: 0, liberado: 0, taxaInformada: null };
  return janela(c ? 'Editar contrato' : 'Anotar um contrato', h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, 'Os dados estão no Meu INSS, em Extrato de empréstimos. Não anote o número do contrato nem o CPF.'),
    h('div', { class: 'grade' }, campo('Banco', h('input', { name: 'banco', maxlength: 40, autocomplete: 'off', value: base.banco, placeholder: 'Ex.: Banco Exemplo' })),
      campo('Tipo', h('select', { name: 'tipo', value: base.tipo }, Object.entries(C.TIPOS_CONTRATO).map(([k, n]) => h('option', { value: k }, n))))),
    h('div', { class: 'grade' }, campo('Valor que caiu na conta (liberado)', dinheiro('lib', base.liberado)), campo('Parcela por mês', dinheiro('parc', base.parcela)),
      campo('Número de parcelas', h('input', { name: 'n', type: 'number', inputmode: 'numeric', min: 1, max: 120, value: base.n || '' }))),
    campo('Taxa ao mês do contrato (opcional)', h('input', { name: 'taxa', inputmode: 'decimal', autocomplete: 'off', value: base.taxaInformada != null ? String(base.taxaInformada).replace('.', ',') : '', placeholder: 'Ex.: 1,66' }), 'Sem os valores acima, a Gaveta usa esta taxa para comparar com o teto.')),
  { ok: c ? 'Salvar' : 'Anotar', onOk: f => {
    const n = String(f.get('n') || '').trim() ? +f.get('n') : 0, tx = String(f.get('taxa') || '').trim().replace('%', '').replace(',', '.');
    if (n && !(Number.isInteger(n) && n >= 1 && n <= 120)) throw new Error('Número de parcelas: de 1 a 120.');
    const taxa = tx ? Number(tx) : null; if (tx && !(taxa > 0 && taxa < 30)) throw new Error('Taxa: informe ao mês, como 1,66.');
    const x = { banco: C.mascara(String(f.get('banco') || '')).trim().slice(0, 40), tipo: C.TIPOS_CONTRATO[f.get('tipo')] ? f.get('tipo') : 'emprestimo', liberado: lerValor(f.get('lib'), 'Valor liberado'), parcela: lerValor(f.get('parc'), 'Parcela'), n, taxaInformada: taxa };
    if (!(x.liberado && x.parcela && x.n) && taxa == null) throw new Error('Informe o valor liberado, a parcela e o número de parcelas, ou a taxa ao mês.');
    if (c) Object.assign(c, x); else { if (e.contratos.length >= C.MAX_CONTRATOS) throw new Error(`O limite é de ${C.MAX_CONTRATOS} contratos.`); e.contratos.push({ id: novoId(), benef: b.id, ...x }); }
    app.salvar(); toast('Contrato anotado.');
  } });
}
function editarTetos(app) {
  const e = E(app), T = C.tetos(e), inp = (name, v) => h('input', { name, inputmode: 'decimal', autocomplete: 'off', value: String(v).replace('.', ',') });
  return janela('Teto de juros', h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, `O teto oficial muda por decisão do Conselho Nacional de Previdência Social. Se mudar, corrija aqui. Valores da Gaveta: ${pctTxt(C.REGRAS.teto.emprestimo)} no empréstimo e ${pctTxt(C.REGRAS.teto.cartao)} nos cartões, ao mês.`),
    h('div', { class: 'grade' }, campo('Empréstimo (% ao mês)', inp('emp', T.emprestimo)), campo('Cartões RMC e RCC (% ao mês)', inp('car', T.cartao)))),
  { ok: 'Salvar', onOk: f => {
    const n = k => { const v = Number(String(f.get(k) || '').replace(',', '.')); if (!(v > 0 && v < 30)) throw new Error('Informe a taxa ao mês, como 1,85.'); return Math.round(v * 1000) / 1000; };
    const emp = n('emp'), car = n('car');
    e.parametros = { tetoEmp: emp === C.REGRAS.teto.emprestimo ? null : emp, tetoCartao: car === C.REGRAS.teto.cartao ? null : car }; app.salvar(); toast('Teto salvo.');
  } });
}
function margemTela(app, t, b) {
  const e = E(app), ms = C.meses(e, b.id), ym = ms[0]?.ym || C.competenciaProvavel(hoje()), bpc = bpcVisita.get(b.id) === true;
  const M = C.margem(e, b.id, ym, { bpc, bruto: b.bruto }), T = C.tetos(e), of = M.oficial;
  const parte = ([k, nome]) => { const x = M.partes[k]; if (!x) return null; const pc = M.percentuais[k] ?? M.percentuais.total;
    return h('li', { class: 'inss-margem' + (x.passou ? ' inss-passou' : '') }, h('div', { class: 'linha' }, h('strong', null, `${nome} (${pctTxt(pc)})`), h('span', { class: 'num empurra' }, `livre ${brl(x.livre)}`)),
      h('span', { class: 'trilho', 'aria-hidden': 'true' }, h('i', { style: { width: `${Math.min(100, x.limite ? x.usado / x.limite * 100 : 0)}%` } })),
      h('small', { class: 'mudo' }, `Usado ${brl(x.usado)} de ${brl(x.limite)}.${x.passou ? ' Passou do limite: confira no Extrato de empréstimos.' : ''}`)); };
  const nomes = M.percentuais.unificada ? [['total', 'Margem total']] : bpc ? [['emprestimo', 'Empréstimo'], ['cartoes', 'Cartões']] : [['emprestimo', 'Empréstimo'], ['rmc', 'Cartão de crédito (RMC)'], ['rcc', 'Cartão de benefício (RCC)']];
  const cs = e.contratos.filter(c => c.benef === b.id);
  return [cab(t), h('div', { class: 'pilha inss' },
    folha(null, h('p', { class: 'mudo inss-sub' }, b.apelido), h('p', { class: 'frase', id: 'inss-margem-frase' }, 'Margem livre não é dinheiro sobrando.'),
      h('p', null, 'Margem é o pedaço do benefício que o banco pode descontar todo mês. Usar a margem diminui o que cai na conta por anos.'),
      h('fieldset', { class: 'opcoes inss-tipo' }, h('legend', null, 'Que benefício é? (não fica guardado)'),
        h('label', null, h('input', { type: 'radio', name: 'tipo-b', checked: !bpc, onchange: () => { bpcVisita.set(b.id, false); app.tela(); } }), h('span', null, 'Aposentadoria ou pensão')),
        h('label', null, h('input', { type: 'radio', name: 'tipo-b', checked: bpc, onchange: () => { bpcVisita.set(b.id, true); app.tela(); } }), h('span', null, 'BPC (LOAS): benefício assistencial')))),
    folha('Margem livre',
      of ? h('div', { class: 'nota inss-oficial', id: 'inss-oficial' }, h('p', null, h('strong', null, `Do Extrato de empréstimos (${dia(of.data)}): `), `empréstimo ${brl(of.emprestimo)}, cartão RMC ${brl(of.rmc)}, cartão RCC ${brl(of.rcc)}.`), h('p', { class: 'mudo peq' }, 'Este é o valor oficial e vale mais que a estimativa abaixo.'))
        : h('p', { class: 'mudo' }, 'O valor oficial está no Meu INSS, em Extrato de empréstimos. Traga para cá para ter certeza.'),
      h('button', { class: 'bt', id: 'inss-bt-oficial', onclick: () => margemOficial(app, b) }, of ? 'Atualizar a margem oficial' : 'Trazer a margem oficial'),
      h('h3', null, 'Estimativa da Gaveta ', M.aConfirmar && aConfirmar()),
      h('p', { class: 'mudo peq' }, `Sobre ${brl(M.base)} (valor do benefício${M.obrigatorios ? ' menos imposto de renda e pensão alimentícia' : ''}) de ${mesNome(ym).toLowerCase()}. Total ${pctTxt(M.percentuais.total)}.`),
      h('ul', { class: 'pilha j', id: 'inss-partes' }, nomes.map(parte))),
    folha('Juros: o teto do INSS',
      h('p', null, `Empréstimo: até ${pctTxt(T.emprestimo)} ao mês. Cartões consignados: até ${pctTxt(T.cartao)} ao mês. `, !C.REGRAS.teto.confirmado && !T.editado && aConfirmar()),
      h('p', { class: 'mudo peq' }, 'Taxa acima do teto não é permitida: peça a correção ao banco e reclame pelo 135. A Gaveta não indica banco nem simula empréstimo novo.'),
      cs.length ? h('ul', { class: 'pilha j', id: 'inss-contratos' }, cs.map(c => { const A = C.avaliaContrato(c, T);
        return h('li', { class: 'inss-contrato linha' + (A.acima ? ' inss-passou' : '') }, h('span', null, h('strong', null, c.banco || C.TIPOS_CONTRATO[c.tipo]), h('br'),
          h('small', { class: 'mudo' }, [C.TIPOS_CONTRATO[c.tipo], c.n && c.parcela ? `${c.n} × ${brl(c.parcela)}` : '', c.liberado ? `liberado ${brl(c.liberado)}` : ''].filter(Boolean).join(' · '))),
          h('span', { class: 'empurra pilha j inss-taxa' }, A.taxa == null ? h('span', { class: 'chip' }, 'sem taxa')
            : h('span', { class: 'chip ' + (A.acima ? 'inss-chip-verm' : 'paga') }, `${pctTxt(A.taxa)} ao mês: ${A.acima ? 'acima do teto' : 'dentro do teto'}`), A.origem === 'calculada' && h('small', { class: 'mudo' }, 'taxa calculada pelas parcelas')),
          h('span', { class: 'linha' }, h('button', { class: 'bt txt', onclick: () => editarContrato(app, b, c) }, 'Editar'),
            h('button', { class: 'bt txt perigo', onclick: () => { const i = e.contratos.indexOf(c); e.contratos.splice(i, 1); app.salvar(); toast('Contrato excluído.', false, { rotulo: 'Desfazer', fn: () => { e.contratos.splice(i, 0, c); app.salvar(); } }); } }, 'Excluir'))); }))
        : h('p', { class: 'vazio' }, 'Nenhum contrato anotado.'),
      h('div', { class: 'linha' }, h('button', { class: 'bt', id: 'inss-bt-contrato', onclick: () => editarContrato(app, b) }, 'Anotar um contrato'), h('button', { class: 'bt txt', onclick: () => editarTetos(app) }, 'Mudar o teto'))),
    regras(),
    h('div', { class: 'linha' }, h('button', { class: 'bt txt', onclick: () => vai(app, ms.length ? { v: 'conferir', b: b.id } : {}) }, 'Voltar')))];
}
function regras() {
  const R = C.REGRAS;
  return h('details', { class: 'folha inss-regras' }, h('summary', null, 'De onde vêm as regras'),
    h('ul', { class: 'pilha j mudo peq' }, [R.margem[0], R.margem[1]].map(m => h('li', null, m.fonte)), [R.teto, R.cartoesSuspensos, R.associativo, R.devolucao, R.provaEntidade, R.contratacao].map(x => h('li', null, x.fonte, x.confirmado ? '' : ' (a confirmar)')),
      h('li', null, `Conferido em ${dia(C.CONSULTA)}. Os valores de 2027 ainda não saíram: onde está "a confirmar", corrija quando o governo publicar.`)));
}

/* ---------- Início ---------- */
function cartaoBenef(app, x) {
  const { b, av } = x, k = av?.conta;
  const frase = !av ? 'Ainda sem extrato. Traga o do último pagamento.' : k.vermelho ? `${mesNome(av.mes.ym)}: ${plural(k.vermelho, 'desconto parece irregular', 'descontos parecem irregulares')}.` : k.amarelo ? `${mesNome(av.mes.ym)}: ${plural(k.amarelo, 'desconto', 'descontos')} para conferir.` : `${mesNome(av.mes.ym)}: tudo certo.`;
  return h('li', { class: 'folha pilha inss-benef' + (k?.vermelho ? ' inss-tem-verm' : ''), id: 'inss-b-' + b.id },
    h('div', { class: 'linha' }, h('h2', null, b.apelido), h('button', { class: 'bt txt empurra', 'aria-label': `Editar ${b.apelido}`, onclick: () => editar(app, b) }, 'Editar')),
    h('p', { class: 'mudo' }, [b.bruto ? `Valor bruto ${brl(b.bruto)}` : '', b.diaPagamento ? `cai no dia ${b.diaPagamento}` : '', b.final4 ? `final ${b.final4}` : ''].filter(Boolean).join(' · ') || 'Sem valor anotado.'),
    h('p', { class: 'inss-frase-b' }, k && selo(k.vermelho ? 'vermelho' : k.amarelo ? 'amarelo' : 'verde'), ' ', frase),
    av && h('dl', { class: 'trio' }, [['Caiu na conta', brl(av.mes.liquido)], ['Descontos', brl(av.totalDescontos)]].map(([a, v]) => h('div', null, h('dt', null, a), h('dd', null, v)))),
    h('div', { class: 'linha inss-botoes' }, h('button', { class: 'bt pri inss-grande', onclick: () => vai(app, { v: 'trazer', b: b.id }) }, 'Conferir o extrato'),
      av && h('button', { class: 'bt', onclick: () => vai(app, { v: 'conferir', b: b.id }) }, 'Ver os descontos'),
      h('button', { class: 'bt', onclick: () => vai(app, { v: 'margem', b: b.id }) }, 'Margem e juros')),
    contestacoesFolha(app, b));
}
function inicio(app, t) {
  const e = E(app), R = C.resumo(e, hoje());
  const ult = R.filter(x => x.av).sort((a, b) => b.av.mes.ym.localeCompare(a.av.mes.ym))[0], k = ult?.av.conta;
  const topo = ult ? resumoTela({ rotulo: 'Último pagamento conferido', valor: brl(ult.av.mes.liquido), tom: k.vermelho ? 'neg' : k.amarelo ? 'acc' : 'pos',
      frase: `${ult.b.apelido}, ${mesNome(ult.av.mes.ym).toLowerCase()}: ${k.vermelho ? plural(k.vermelho, 'desconto parece irregular', 'descontos parecem irregulares') : k.amarelo ? plural(k.amarelo, 'desconto para conferir', 'descontos para conferir') : 'os descontos conferem'}.` })
    : resumoTela({ rotulo: 'Último pagamento conferido', valor: 'Nenhum ainda', frase: 'Traga o extrato do último pagamento para conferir os descontos.' });
  return [cab(t), h('div', { class: 'pilha inss' }, topo,
    h('ul', { class: 'pilha' }, R.map(x => cartaoBenef(app, x))),
    verDetalhes('inss', 'Ver como fugir de golpes e outras dicas', sugestaoGrupo(app), semGolpe()),
    h('div', { class: 'linha' }, e.beneficios.length < C.MAX_BENEF && h('button', { class: 'bt txt', onclick: () => vai(app, { v: 'novo' }) }, 'Cadastrar outro benefício')),
    h('p', { class: 'mudo peq' }, `Regras conferidas em ${dia(C.CONSULTA)}. A Gaveta não acessa o Meu INSS, não contesta por você e não oferece empréstimo: mostra o caminho oficial.`))];
}

function tela(app, t) {
  const e = E(app), p = app.params || {}, b = p.b ? benef(app, p.b) : e.beneficios[0] || null;
  if (!e.beneficios.length || p.v === 'novo') return cadastro(app, t);
  if (p.v === 'confirmar') return confirmarBlocos(app, t);
  if (p.v === 'trazer' && b) return trazer(app, t, b);
  if (p.v === 'conferir' && b) return conferir(app, t, b, p.ym);
  if (p.v === 'nao' && b) return naoReconheco(app, t, b, p.ym, p.chave);
  if (p.v === 'margem' && b) return margemTela(app, t, b);
  return inicio(app, t);
}

export const TELAS = { inss: ['Benefício do INSS', tela] };

/** Avisos da Visão geral: desconto que parece irregular no último mês e contestação com 30 dias. */
export function avisos(app) {
  const e = E(app); if (!e?.beneficios?.length) return [];
  const out = [], hj = hoje();
  for (const { b, av } of C.resumo(e, hj)) if (av?.conta.vermelho) out.push([`${b.apelido}: ${plural(av.conta.vermelho, 'desconto parece irregular', 'descontos parecem irregulares')}. Confira.`, 'Ver os descontos', () => app.ir('inss', { v: 'conferir', b: b.id, ym: av.mes.ym })]);
  const vencidas = C.contestacoesAbertas(e).filter(c => C.prazos(c).lembrete <= hj);
  if (vencidas.length) out.push([vencidas.length === 1 ? 'Já faz 30 dias da contestação no benefício do INSS. A devolução caiu?' : `${vencidas.length} contestações do INSS com 30 dias. A devolução caiu?`, 'Conferir', () => app.ir('inss', { v: 'conferir', b: vencidas[0].benef })]);
  return out;
}
/** Bloco da Visão geral, só quando há benefício cadastrado. */
export function blocoVisao(app) {
  const e = E(app); if (!e?.beneficios?.length) return null;
  const R = C.resumo(e, hoje());
  return h('section', { class: 'folha pilha inss-visao' }, h('h2', null, 'Benefício do INSS'),
    h('ul', { class: 'pilha j' }, R.map(({ b, av }) => h('li', { class: 'linha' }, av ? selo(av.conta.vermelho ? 'vermelho' : av.conta.amarelo ? 'amarelo' : 'verde') : h('span', { class: 'chip' }, 'sem extrato'),
      h('span', null, h('strong', null, b.apelido), av ? ` · ${mesNome(av.mes.ym)}: caiu ${brl(av.mes.liquido)}` : ''),
      h('button', { class: 'bt txt empurra', onclick: () => app.ir('inss', av ? { v: 'conferir', b: b.id } : { v: 'trazer', b: b.id }) }, av ? 'Ver' : 'Conferir')))));
}
