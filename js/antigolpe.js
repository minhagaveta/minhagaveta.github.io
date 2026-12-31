// Tela "Kit antigolpe": três botões grandes. "Estão falando comigo agora" (perguntas de sim/não), "Vou fazer um Pix grande"
// (pausa com conferências) e "Caí num golpe (SOS)" (roteiro com as datas de cada passo e os protocolos).
// A Gaveta não fala com o banco, não paga, não trava nem envia nada. Tom calmo: sem sirene, sem vermelho.
import { h, brl, dia, plural, toast, campo, janela, confirmar, icone, vibra, resumoTela, verDetalhes } from './ui.js';
import { parseMoney } from './parsers.js';
import * as C from './antigolpe-calc.js';

const cab = t => h('div', { class: 'cab' }, h('h1', null, t));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const reais = c => c ? (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
const hoje = () => C.hojeLocal();
const A = app => app.state.antigolpe;
const uf = app => app.state.esquecido?.perfil?.uf || '';
/** O kit também abre dentro da tela Segurança (modo Antigolpe): cada passo continua lá. Fora dela, na tela antiga. */
export const PASSOS_KIT = ['agora', 'pix', 'sos', 'caso'];
const naSeguranca = () => typeof location !== 'undefined' && location.hash.slice(1).split('?')[0] === 'seguranca';
const inicioKit = () => naSeguranca() ? { modo: 'antigolpe' } : {};
const vai = (app, modo, p = {}) => { vibra(); app.ir(naSeguranca() ? 'seguranca' : 'antigolpe', modo ? { modo, ...p } : inicioKit()); scrollTo?.({ top: 0 }); };

/** Respostas e conferências só na memória desta visita (não vão para o cofre). */
let fluxo = { respostas: [], marcas: new Set(), motivo: '', insistiu: false };
const zera = () => { fluxo = { respostas: [], marcas: new Set(), motivo: '', insistiu: false }; };

/** Link só para endereço oficial fixo (lista em antigolpe-calc); qualquer outro vira texto. */
const link = ([url, nome]) => C.urlPermitida(url) ? h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', class: 'bt txt ag-site' }, nome, ' ↗') : h('span', null, nome);
const tel = n => C.urlPermitida('tel:' + n) ? h('a', { href: 'tel:' + n, class: 'bt ag-tel' }, `Ligar ${n}`) : null;
const voltarKit = app => h('button', { type: 'button', class: 'bt txt', onclick: () => { zera(); vai(app); } }, 'Voltar ao kit');

/* ---------- Avisar alguém (só monta o texto; quem manda é a pessoa) ---------- */
function avisarAlguem(app, caso) {
  const texto = h('textarea', { name: 'texto', rows: 3, maxlength: 300, value: C.TEXTO_AVISO });
  const podeCompartilhar = typeof navigator.share === 'function';
  const marca = () => { if (caso && !caso.passos.avisou) { caso.passos.avisou = hoje(); app.salvar(); } };
  const copiar = async () => { try { await navigator.clipboard.writeText(texto.value); toast('Mensagem copiada. Cole na conversa com a pessoa.'); return true; } catch { texto.focus(); texto.select(); toast('Não consegui copiar sozinho. A mensagem ficou selecionada: copie e cole na conversa.', true); return false; } };
  return janela('Avisar alguém de confiança', h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, 'Uma mensagem curta para alguém da família ou um amigo. Mude o que quiser e escolha para quem mandar.'),
    campo('Mensagem', texto),
    podeCompartilhar && h('div', null, h('button', { type: 'button', class: 'bt', onclick: async () => { if (await copiar()) marca(); } }, 'Só copiar')),
    h('p', { class: 'nota peq' }, 'Nada é enviado sozinho. A Gaveta só monta o texto; quem manda é você, pelo app que escolher.')),
  { ok: podeCompartilhar ? 'Compartilhar' : 'Copiar mensagem', cancelar: 'Fechar', onOk: async f => {
    const t = String(f.get('texto') || '').trim(); if (!t) throw new Error('A mensagem está vazia.');
    if (!podeCompartilhar) { if (!await copiar()) throw new Error('Copie a mensagem selecionada e cole na conversa.'); marca(); return; }
    try { await navigator.share({ text: t }); } catch (e) { if (e?.name === 'AbortError') throw new Error('Você fechou o compartilhamento. Nada foi enviado.'); if (!await copiar()) throw new Error('Não deu para compartilhar. Copie a mensagem e cole na conversa.'); }
    marca();
  } });
}

/* ---------- 1. Estão falando comigo agora ---------- */
function telaAgora(app) {
  const r = C.avaliar(fluxo.respostas);
  if (r.parar) return [folha(null, h('div', { class: 'ag-parar pilha j', role: 'status' },
      h('p', { class: 'ag-pare' }, C.PARAR),
      r.nome && h('p', null, 'Isto tem jeito de ', h('strong', null, r.nome.charAt(0).toLowerCase() + r.nome.slice(1)), '.'),
      h('p', null, r.pergunta.porque)),
    h('h3', null, 'O que fazer agora'), h('ol', { class: 'passos-num' }, C.O_QUE_FAZER.map(x => h('li', null, x))),
    h('p', { class: 'mudo peq' }, 'Vídeo, voz e número na tela podem ser imitados. Na dúvida, desligue: quem é de verdade entende e espera você conferir.'),
    h('div', { class: 'linha ag-acoes' }, h('button', { type: 'button', class: 'bt pri', onclick: () => { zera(); vai(app, 'sos'); } }, 'Já fiz um Pix: Caí num golpe (SOS)'), voltarKit(app)))];
  if (r.fim) return [folha(null, h('p', { class: 'ag-seguro' }, C.SEGURO),
    h('p', null, 'Nenhum sinal das perguntas apareceu. Mesmo assim: não passe senha nem código, e, se for pagar, confira o nome de quem recebe no app do banco.'),
    h('div', { class: 'linha ag-acoes' }, h('button', { type: 'button', class: 'bt', onclick: () => { fluxo.respostas = []; app.tela(); } }, 'Responder de novo'), voltarKit(app)))];
  const i = r.proxima, q = C.PERGUNTAS[i];
  const responde = v => () => { fluxo.respostas = [...fluxo.respostas.slice(0, i), v]; vibra(); app.tela(); };
  return [folha(null, h('p', { class: 'mudo peq', 'aria-live': 'polite' }, `Pergunta ${i + 1} de ${C.PERGUNTAS.length}`),
    h('p', { class: 'ag-pergunta', id: 'ag-pergunta' }, q.texto),
    h('div', { class: 'ag-simnao', role: 'group', 'aria-labelledby': 'ag-pergunta' },
      h('button', { type: 'button', class: 'bt ag-sim', onclick: responde('sim') }, 'Sim'),
      h('button', { type: 'button', class: 'bt ag-nao', onclick: responde('nao') }, 'Não')),
    h('div', { class: 'linha' }, i > 0 && h('button', { type: 'button', class: 'bt txt', onclick: () => { fluxo.respostas = fluxo.respostas.slice(0, i - 1); app.tela(); } }, 'Pergunta anterior'), voltarKit(app)),
    h('p', { class: 'mudo peq' }, 'Um "sim" já basta para parar. As respostas não ficam guardadas.'))];
}

/* ---------- 2. Vou fazer um Pix grande ---------- */
function telaPix(app) {
  const pix = app.params.pix && typeof app.params.pix === 'object' ? app.params.pix : null, lim = A(app).limitePix, pz = pix ? C.pausa(pix, lim) : null;
  const avisos = h('div', { class: 'pilha j', 'aria-live': 'polite' }), falta = h('div', { 'aria-live': 'polite' });
  const mostraAvisos = () => avisos.replaceChildren(...C.alertasPix(pix, fluxo.motivo).map(t => h('p', { class: 'nota aviso' }, t)));
  const motivo = h('select', { name: 'motivo', value: fluxo.motivo, onchange: e => { fluxo.motivo = e.target.value; mostraAvisos(); } },
    h('option', { value: '' }, 'Escolha'), Object.entries(C.MOTIVOS).map(([k, n]) => h('option', { value: k }, n)));
  const marcas = C.CONFERENCIAS.map(([k, txt]) => h('label', { class: 'ag-check' }, h('input', { type: 'checkbox', name: k, checked: fluxo.marcas.has(k), onchange: e => { if (e.target.checked) fluxo.marcas.add(k); else fluxo.marcas.delete(k); fluxo.insistiu = false; falta.replaceChildren(); conferi.textContent = 'Conferi'; } }), h('span', null, txt)));
  // Espera opcional de 60 s: só um contador; o app não trava nada.
  const relogio = h('span', { class: 'ag-relogio num', 'aria-live': 'polite' });
  const espera = h('button', { type: 'button', class: 'bt', onclick: () => {
    let n = C.ESPERA_S; espera.disabled = true; relogio.textContent = `Respire. Faltam ${n} s.`;
    const tique = setInterval(() => { if (!relogio.isConnected) return clearInterval(tique); n--; relogio.textContent = n > 0 ? `Respire. Faltam ${n} s.` : 'Pronto. Agora decida com calma.'; if (n <= 0) { clearInterval(tique); espera.disabled = false; vibra(20); } }, 1000);
  } }, icone('relogio'), 'Esperar 1 minuto');
  const conferi = h('button', { type: 'button', class: 'bt pri', id: 'ag-conferi', onclick: () => {
    const faltam = C.CONFERENCIAS.filter(([k]) => !fluxo.marcas.has(k));
    if (faltam.length && !fluxo.insistiu) {
      fluxo.insistiu = true; conferi.textContent = 'Seguir mesmo assim';
      return falta.replaceChildren(h('div', { class: 'nota aviso pilha j' }, h('strong', null, `Ainda ${faltam.length === 1 ? 'falta conferir 1 item' : `faltam conferir ${faltam.length} itens`}:`), h('ul', null, faltam.map(([, t]) => h('li', null, t))), h('p', null, 'Se não der para conferir agora, deixe o Pix para depois. Quem cobra de verdade espera.')));
    }
    toast('Pode pagar no app do seu banco, com calma. A Gaveta não paga nada.');
    const v = app.params.volta; zera();
    if (v === 'boleto' && app.params.codigo) app.ir('boleto', { codigo: app.params.codigo, pausou: true }); else vai(app);
  } }, 'Conferi');
  mostraAvisos();
  const resumo = pix && h('dl', { class: 'ag-dados' },
    h('div', null, h('dt', null, 'Quem recebe'), h('dd', null, pix.recebedor || 'Não vem no código')),
    h('div', null, h('dt', null, 'Valor'), h('dd', null, pix.valor > 0 ? brl(pix.valor) : 'Não vem no código')),
    pix.tipoChave && h('div', null, h('dt', null, 'Tipo de chave'), h('dd', null, pix.tipoChave)));
  return [folha('Antes do Pix, uma pausa',
      h('p', null, 'Golpe quase sempre vem com pressa. Responda com calma: leva menos de um minuto.'),
      resumo, pz?.texto && h('p', { class: 'mudo' }, pz.texto),
      campo('Para quem é este Pix?', motivo), avisos),
    folha('Confira', h('div', { class: 'pilha j ag-checks' }, marcas),
      h('div', { class: 'linha' }, espera, relogio), falta,
      h('div', { class: 'linha ag-acoes' }, conferi, voltarKit(app)),
      h('p', { class: 'mudo peq' }, `A pausa aparece em Ler boleto ou Pix a partir de ${brl(lim)}. Nada disso fica guardado, e a Gaveta não paga nem bloqueia nada.`))];
}

/* ---------- 3. Caí num golpe (SOS) ---------- */
function telaSOS(app) {
  const s = app.state, de = app.params.colar && typeof app.params.colar === 'object' ? app.params.colar : {};
  const valor = h('input', { name: 'v', inputmode: 'decimal', autocomplete: 'off', required: true, placeholder: '0,00', value: reais(Math.abs(de.amount || 0)) });
  const form = h('form', { class: 'pilha', onsubmit: e => {
    e.preventDefault(); const f = new FormData(form), err = form.querySelector('[role=alert]'); err.replaceChildren();
    try {
      const v = parseMoney(String(f.get('v') || '').trim()); if (!v || v < 0) throw new Error('Informe o valor do Pix, como 1.500,00.');
      const d = String(f.get('d') || ''), tx = C.txDoPix(s.tx, d, v);
      const c = C.novoCaso({ dataPix: d, horaPix: String(f.get('hr') || ''), valor: v, tipo: String(f.get('tipo') || 'outro'), txId: tx?.id || '' }, { hoje: hoje(), id: crypto.randomUUID() });
      C.guardarCaso(A(app), c); app.salvar(); vibra(20);
      toast('Roteiro pronto. Comece pelo primeiro passo.'); vai(app, 'caso', { id: c.id });
    } catch (x) { err.replaceChildren(h('p', { class: 'nota erro' }, x.message)); }
  } },
    h('div', { class: 'grade' },
      campo('Dia do Pix', h('input', { type: 'date', name: 'd', required: true, max: hoje(), value: C.dataValida(de.date) ? de.date : hoje() })),
      campo('Hora (opcional)', h('input', { type: 'time', name: 'hr', value: /^\d\d:\d\d$/.test(de.time || '') ? de.time : '' })),
      campo('Valor', valor)),
    campo('O que aconteceu? (opcional)', h('select', { name: 'tipo', value: 'outro' }, Object.entries(C.GOLPES).map(([k, n]) => h('option', { value: k }, n)))),
    h('div', { role: 'alert' }),
    h('div', { class: 'linha' }, h('button', { class: 'bt pri' }, 'Ver meus prazos'), voltarKit(app)),
    h('p', { class: 'mudo peq' }, 'Não anote nome, chave ou conta de quem recebeu: o banco já tem tudo pelo comprovante. Fica guardado só a data, o valor e os seus passos.'));
  return [folha('Primeiro, agora', h('p', null, 'Respire. Muita gente cai, e quanto antes você agir, melhor.'),
      h('ol', { class: 'passos-num' },
        h('li', null, 'Abra o app do seu banco e conteste o Pix (golpe ou fraude). Se não achar, ligue do número do verso do cartão, de outro aparelho.'),
        h('li', null, 'Troque a senha do banco e do e-mail. Se instalou algum app a pedido de alguém, desinstale.'),
        h('li', null, 'Avise alguém de confiança.')),
      h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt', onclick: () => avisarAlguem(app) }, 'Avisar alguém'))),
    folha('Anote o Pix para ver os prazos', form)];
}

/* ---------- Um caso ---------- */
function editarDesfecho(app, c) {
  const st = h('select', { name: 'st', value: c.status }, Object.entries(C.STATUS).map(([k, n]) => h('option', { value: k }, n)));
  const dev = h('input', { name: 'dev', inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', value: reais(c.devolvido) });
  return janela('Como terminou?', h('div', { class: 'pilha' },
    campo('Situação', st), campo('Quanto voltou (se voltou)', dev, 'Para "Devolvido", deixe em branco se voltou tudo.'),
    campo('Anotação (opcional)', h('textarea', { name: 'nota', rows: 3, maxlength: C.MAX_NOTA, value: c.nota }), 'Não anote senha, CPF nem dados de quem recebeu.')),
  { ok: 'Salvar', onOk: f => {
    const t = String(f.get('dev') || '').trim(), v = t ? parseMoney(t) : 0; if (v == null || v < 0) throw new Error('Informe o valor como 500,00.');
    C.desfecho(c, String(f.get('st')), { devolvido: v, hoje: hoje() }); c.nota = String(f.get('nota') || '').trim().slice(0, C.MAX_NOTA);
    app.salvar(); toast(c.status === 'aberto' ? 'O caso continua em andamento.' : `Caso marcado: ${C.STATUS[c.status].toLowerCase()}.`);
  } });
}
function chipPasso(x) {
  if (x.feito) return h('span', { class: 'chip paga' }, `Feito em ${dia(x.feito).slice(0, 5)}`);
  if (x.passou) return h('span', { class: 'chip' }, 'prazo passou');
  if (x.ate) return h('span', { class: 'chip ag-ate' }, `até ${dia(x.ate)}`);
  return null;
}
function telaCaso(app) {
  const c = A(app).casos.find(x => x.id === app.params.id);
  if (!c) return [folha(null, h('p', null, 'Este caso não está mais aqui.'), voltarKit(app))];
  const R = C.prazos(c, hoje(), { uf: uf(app) }), aberto = c.status === 'aberto';
  const passo = x => h('li', { class: 'ag-passo' + (x.feito ? ' feito' : '') + (R.proximo === x ? ' ag-agora' : ''), id: 'ag-p-' + x.id },
    h('div', { class: 'linha ag-passo-cab' }, h('strong', null, x.titulo), chipPasso(x)),
    h('p', null, x.texto), h('p', { class: 'mudo' }, h('strong', null, 'Quando: '), x.quando),
    (x.links.length > 0 || x.tel) && h('div', { class: 'linha ag-links' }, x.tel && tel(x.tel), x.links.map(link)),
    x.proto && campo(x.proto === 'bo' ? 'Número do BO' : x.proto === 'bc' ? 'Protocolo do Banco Central' : 'Protocolo do banco',
      h('input', { name: 'proto-' + x.proto, maxlength: C.MAX_PROTO, autocomplete: 'off', value: c.protos[x.proto], onchange: e => { C.protocolo(c, x.proto, e.target.value); app.salvar(); toast('Protocolo anotado.'); } })),
    h('div', { class: 'linha' },
      h('button', { type: 'button', class: 'bt' + (x.feito ? ' txt' : R.proximo === x ? ' pri' : ''), 'aria-label': `${x.feito ? 'Desmarcar' : 'Marcar como feito'}: ${x.titulo}`, onclick: () => { C.marcarPasso(c, x.id, hoje()); app.salvar(); vibra(); } }, x.feito ? 'Desmarcar' : 'Feito'),
      x.id === 'avisou' && !x.feito && h('button', { type: 'button', class: 'bt', onclick: () => avisarAlguem(app, c) }, 'Avisar alguém')));
  return [folha(null,
      h('div', { class: 'linha' }, h('p', { class: 'frase' }, `Pix de ${c.valor ? brl(c.valor) : 'valor não anotado'} em ${dia(c.dataPix)}${c.horaPix ? `, às ${c.horaPix}` : ''}`), h('span', { class: 'chip' + (aberto ? ' hoje' : '') }, C.STATUS[c.status])),
      c.tipo !== 'outro' && h('p', { class: 'mudo' }, C.GOLPES[c.tipo]),
      aberto && h('p', { class: 'nota ag-med' }, R.medPassou ? 'O prazo do MED (80 dias do Pix) passou. Ainda vale falar com o banco, fazer o BO e procurar o Procon ou um advogado.'
        : c.passos.contestou ? `Contestação feita em ${dia(c.passos.contestou)}. Agora é esperar a resposta do banco e anotar o protocolo.`
        : [h('strong', null, `Prazo para pedir a devolução (MED): até ${dia(R.med)}.`), ` Faltam ${plural(R.faltam, 'dia', 'dias')}.`]),
      !aberto && h('p', null, c.status === 'devolvido' || c.status === 'parcial' ? `Voltou ${brl(c.devolvido)}${c.fim ? ` (${dia(c.fim)})` : ''}.` : c.fim ? `Encerrado em ${dia(c.fim)}.` : ''),
      c.nota && h('p', { class: 'mudo peq' }, c.nota),
      h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt', onclick: () => editarDesfecho(app, c) }, aberto ? 'Como terminou?' : 'Mudar o desfecho'))),
    folha(`Seus passos (${R.feitos} de ${R.passos.length})`, h('ol', { class: 'ag-passos' }, R.passos.map(passo)),
      h('p', { class: 'mudo peq' }, 'A Gaveta não tem acesso ao seu banco: ela só organiza os passos. A devolução depende da análise do banco e não é garantida. Isto não é orientação jurídica.')),
    h('div', { class: 'linha' }, voltarKit(app),
      h('button', { type: 'button', class: 'bt txt perigo', onclick: async () => {
        if (!await confirmar('Excluir este caso?', 'Os passos e os protocolos anotados saem da Gaveta. Isto não muda nada no banco.', 'Excluir')) return;
        const L = A(app).casos, i = L.indexOf(c); if (i >= 0) L.splice(i, 1); app.params = inicioKit(); app.salvar();
        toast('Caso excluído.', false, { rotulo: 'Desfazer', fn: () => { L.splice(Math.max(0, i), 0, c); app.salvar(); } });
      } }, 'Excluir caso'))];
}

/* ---------- Início do kit ---------- */
function editarLimite(app) {
  const a = A(app);
  return janela('Pausa antes de um Pix grande', h('div', { class: 'pilha' },
    h('p', { class: 'mudo' }, 'Quando você lê um Pix em Ler boleto ou Pix, a Gaveta sugere a pausa a partir deste valor.'),
    campo('A partir de', h('input', { name: 'v', inputmode: 'decimal', required: true, autocomplete: 'off', value: reais(a.limitePix) }), `Entre ${brl(C.LIMITE_MIN)} e ${brl(C.LIMITE_MAX)}.`)),
  { ok: 'Salvar', onOk: f => {
    const v = parseMoney(String(f.get('v') || '').trim()); if (!v || v < C.LIMITE_MIN || v > C.LIMITE_MAX) throw new Error(`Informe um valor entre ${brl(C.LIMITE_MIN)} e ${brl(C.LIMITE_MAX)}.`);
    a.limitePix = v; app.salvar(); toast(`Pausa a partir de ${brl(v)}.`);
  } });
}
function itemCaso(app, c) {
  const R = C.prazos(c, hoje(), { uf: uf(app) });
  return h('li', { class: 'ag-caso' }, h('button', { type: 'button', class: 'ag-caso-bt', onclick: () => vai(app, 'caso', { id: c.id }) },
    h('span', null, h('strong', null, `Pix de ${c.valor ? brl(c.valor) : '—'} em ${dia(c.dataPix)}`), h('br'),
      h('small', { class: 'mudo' }, c.status !== 'aberto' ? C.STATUS[c.status] : R.proximo ? `Próximo passo: ${R.proximo.titulo.toLowerCase()}` : 'Passos feitos: falta o desfecho')),
    c.status === 'aberto' && !R.medPassou && !c.passos.contestou ? h('span', { class: 'chip ag-ate' }, `MED até ${dia(R.med).slice(0, 5)}`) : h('span', { class: 'chip' }, C.STATUS[c.status]), icone('direita')));
}
function fontes() {
  const lin = (nome, r) => h('li', null, `${nome}: `, C.urlPermitida(r.fonte[0]) ? link(r.fonte) : r.fonte[1], r.confirmado ? '' : ' (a confirmar: só saiu na imprensa)', ` · conferido em ${dia(r.consulta)}`);
  const R = C.REGRAS;
  return h('details', { class: 'ag-fontes' }, h('summary', null, 'De onde vêm os prazos'),
    h('ul', { class: 'pilha j' },
      lin(`Prazo de ${R.med.dias} dias para pedir o MED; análise em ${R.med.analiseDias} dias`, R.med),
      lin(`Botão de contestação desde ${dia(R.contestacao.desde)}; devolução em até ${R.contestacao.devolucaoDias} dias`, R.contestacao),
      lin(`MED 2.0 (rastreia além da primeira conta) desde ${dia(R.med2.desde)}`, R.med2),
      lin(`Banco Central: ${R.bc.telefone}, ${R.bc.horario}`, R.bc),
      lin(`BO de estelionato pela internet em MG: até ${R.boMG.dias} dias`, R.boMG),
      lin('Limite do Pix à noite', R.noturno),
      lin(`A partir de ${dia(R.aviso2027.desde)}, o banco avisa quando marcar suspeita de fraude`, R.aviso2027),
      lin(`A partir de ${dia(R.recebidoNoite2027.desde)}, Pix recebido à noite, no fim de semana ou feriado só sai até ${brl(R.recebidoNoite2027.valor)} na hora`, R.recebidoNoite2027)),
    h('p', { class: 'mudo peq' }, 'O caminho do botão de contestação muda de banco para banco e não foi conferido em cada um.'));
}
function inicio(app) {
  const a = A(app), ab = a.casos.filter(c => c.status === 'aberto'), fim = a.casos.filter(c => c.status !== 'aberto');
  const grande = (ic, titulo, sub, fn, id) => h('button', { type: 'button', class: 'ag-grande', id, onclick: fn }, h('span', { class: 'ag-ic' }, icone(ic)), h('span', null, h('strong', null, titulo), h('small', null, sub)));
  const hj = hoje(), prox = ab.map(c => C.prazos(c, hj, { uf: uf(app) })).filter(R => !R.medPassou).sort((x, y) => x.med.localeCompare(y.med))[0];
  return [
    resumoTela({ rotulo: ab.length ? `${plural(ab.length, 'caso', 'casos')} em andamento` : 'Antes de pagar', tom: ab.length ? 'acc' : null,
      valor: ab.length ? (prox ? `Devolução (MED) até ${dia(prox.med)}` : 'Siga os passos') : 'Confira o Pix',
      frase: 'Calma: aqui você confere antes e sabe o que fazer depois. A Gaveta não fala com o seu banco, não paga e não trava nada.' }),
    h('div', { class: 'ag-botoes' },
      grande('relogio', 'Vou fazer um Pix grande', 'Uma pausa para conferir', () => { zera(); vai(app, 'pix'); }, 'ag-pix'),
      grande('pessoas', 'Estão falando comigo agora', 'Seis perguntas de sim ou não', () => { zera(); vai(app, 'agora'); }, 'ag-agora'),
      grande('escudo', 'Caí num golpe (SOS)', 'O que fazer e até quando', () => { zera(); vai(app, 'sos'); }, 'ag-sos')),
    ab.length > 0 && folha(`Em andamento (${ab.length})`, h('ul', { class: 'ag-casos' }, ab.map(c => itemCaso(app, c)))),
    verDetalhes('antigolpe', 'Ver dicas, a pausa do Pix e os casos encerrados', folha('Para se proteger', h('ul', { class: 'pilha j ag-dicas' },
      h('li', null, 'Banco nunca pede senha, código, Pix nem estorno, nem por telefone nem por mensagem.'),
      h('li', null, 'Quem liga é você: use o número do verso do cartão ou do site oficial, de preferência de outro aparelho. O número que aparece na tela pode ser imitado.'),
      h('li', null, `Baixe o seu limite do Pix à noite (${REGRA_NOITE}). No app do banco, diminuir vale na hora; aumentar leva de ${C.REGRAS.noturno.aumentoHoras} horas.`),
      h('li', null, 'Parente com número novo pedindo dinheiro? Ligue para o número antigo antes.'),
      h('li', null, 'Voz e vídeo podem ser imitados por inteligência artificial. Combine com a família uma palavra secreta.'))),
    folha('Pausa antes de Pix grande', h('p', null, `Em Ler boleto ou Pix, a Gaveta sugere a pausa a partir de ${brl(a.limitePix)}.`),
      h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt', onclick: () => editarLimite(app) }, 'Mudar o valor'))),
    fim.length > 0 && h('details', { class: 'folha ag-fim' }, h('summary', null, `Casos encerrados (${fim.length})`), h('ul', { class: 'ag-casos' }, fim.map(c => itemCaso(app, c)))),
    folha(null, h('p', { class: 'mudo peq' }, `Banco Central: ${C.REGRAS.bc.telefone} (${C.REGRAS.bc.horario}). Em Minas Gerais, denúncia: ${C.REGRAS.boMG.telefone}. A Gaveta não mostra telefone de banco: o número falso é o próprio golpe.`), fontes())),
  ];
}
const REGRA_NOITE = `das ${C.REGRAS.noturno.de} às ${C.REGRAS.noturno.ate}, o padrão é ${brl(C.REGRAS.noturno.valor)}`;

function tela(app, t) {
  const m = app.params?.modo, corpo = m === 'agora' ? telaAgora(app) : m === 'pix' ? telaPix(app) : m === 'sos' ? telaSOS(app) : m === 'caso' ? telaCaso(app) : inicio(app);
  const sub = { agora: 'Estão falando comigo agora', pix: 'Vou fazer um Pix grande', sos: 'Caí num golpe (SOS)' }[m];
  return [cab(t), sub && h('p', { class: 'ag-sub mudo' }, sub), h('div', { class: 'pilha ag' }, corpo)];
}

export const TELAS = { antigolpe: ['Kit antigolpe', tela] };
export const FERR = [['antigolpe', 'Kit antigolpe', 'Perguntas rápidas durante uma ligação suspeita, uma pausa antes de um Pix grande e, se caiu num golpe, os passos com as datas: contestar no banco, MED, BO e Banco Central.']];

/** Atalhos de outras telas. */
export const abrirPausa = (app, pix, volta = {}) => app.ir('antigolpe', { modo: 'pix', pix: { recebedor: pix?.recebedor || '', valor: pix?.valor || 0, tipoChave: pix?.tipoChave || '', dinamico: !!pix?.dinamico, valorAberto: !!pix?.valorAberto }, ...volta });
export const abrirSOS = (app, item) => app.ir('antigolpe', { modo: 'sos', colar: item ? { date: item.date, time: item.time || '', amount: Math.abs(item.amount || 0) } : {} });

/** Avisos da Visão geral: só enquanto há caso aberto. Sem valor. */
export function avisos(app) {
  const xs = C.abertos(app.state); if (!xs.length) return [];
  const hj = hoje(), c = xs.map(c => ({ c, R: C.prazos(c, hj, { uf: uf(app) }) })).sort((a, b) => a.R.med.localeCompare(b.R.med))[0];
  const txt = xs.length > 1 ? `${xs.length} casos abertos no Kit antigolpe.` : !c.c.passos.contestou && !c.R.medPassou ? `Caso aberto no Kit antigolpe: contestar o Pix até ${dia(c.R.med)}.` : c.R.proximo ? `Caso aberto no Kit antigolpe. Próximo passo: ${c.R.proximo.titulo.toLowerCase()}.` : 'Caso aberto no Kit antigolpe: falta marcar como terminou.';
  return [[txt, 'Ver os passos', () => app.ir('antigolpe', xs.length > 1 ? {} : { modo: 'caso', id: c.c.id })]];
}
export function blocoVisao() { return null; }
