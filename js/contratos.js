// Tela "Contratos e assinaturas": o que sai todo mês de forma fixa. Modos: Aluguel | Plano de saúde | Assinaturas | Banco e cartão.
// O resumo no topo soma o fixo por mês (aluguel pago, plano e assinaturas e contas que se repetem) e mostra os próximos reajustes.
// Assinaturas e Banco e cartão são as partes de js/cobrancas.js (Conferir cobranças), desenhadas aqui direto.
// Aba Aluguel: reajuste pelo índice do contrato (IGP-M e IPCA buscados no Banco Central; IVAR digitado), multa de saída, garantia e base do carnê-leão.
// Aba Plano de saúde: boleto novo comparado com o teto da ANS, retroativo, faixa de idade e prazos de reembolso.
// "Aplicar reajuste" troca o valor do lançamento automático ligado dali em diante (a regra antiga termina na véspera). Tudo é estimativa; confira no contrato.
import { h, brl, dia, mesNome, plural, toast, campo, janela, confirmar, icone, resumoTela, verDetalhes } from './ui.js';
import { parseMoney } from './parsers.js';
import { avisoEstimativa } from './legal.js';
import { indicePeriodo, taxaAtual } from './taxas.js';
import * as R from './recorrentes-calc.js';
import { sugestao, modelo } from './anuais-calc.js';
import * as C from './contratos-calc.js';
import * as AL from './aluguel-calc.js';
import * as SA from './saude-calc.js';
import { abaAssinaturas, abaBanco } from './cobrancas.js';
import * as CB from './cobrancas-calc.js';
import { seletorModos } from './fusao.js';
import { aparece } from './funcoes-calc.js';

const TELA = 'contratos';
const MODOS = [['aluguel', 'Aluguel'], ['plano', 'Plano de saúde'], ['assinaturas', 'Assinaturas'], ['banco', 'Banco e cartão']];
const cab = (t, ...a) => h('div', { class: 'cab' }, h('h1', null, t), a.some(Boolean) && h('div', { class: 'acoes' }, a.filter(Boolean)));
const folha = (t, ...k) => h('section', { class: 'folha pilha' }, t && h('h2', null, t), k);
const reais = c => c ? (Math.abs(c) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
const dinheiro = (name, c, extra = {}) => h('input', { name, inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', value: reais(c), ...extra });
/** "1.250,00" em centavos. Vazio: 0. Inválido: null. */
const le = v => { const s = String(v ?? '').trim(); if (!s) return 0; const n = parseMoney(s); return n == null || n < 0 ? null : n; };
/** "4,5" → 4.5. Vazio ou inválido: null. */
const lePct = (v, min = -50, max = 50) => { const s = String(v ?? '').trim().replace('%', '').replace(/\s/g, '').replace(',', '.'); if (!s || !/^[-−]?\d+(\.\d+)?$/.test(s)) return null; const n = Number(s.replace('−', '-')); return n > min && n < max ? n : null; };
const leInt = (v, a, b) => { const s = String(v ?? '').trim(); const n = Number(s); return s && Number.isInteger(n) && n >= a && n <= b ? n : null; };
const hoje = () => C.hojeLocal();
const MES3 = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const mesBr = ym => `${MES3[+ym.slice(5, 7) - 1]}/${ym.slice(0, 4)}`;
const mesTxt = ym => mesNome(ym).toLowerCase();
const pctTxt = (p, s) => C.fmtPct(p, s);
const E = app => C.estado(app.state);
const mesmo = (app, st) => { try { return app.state === st; } catch { return false; } };
let tSalva;
const guarda = app => { clearTimeout(tSalva); tSalva = setTimeout(() => { try { app.session.save(); } catch {} }, 1200); };
const explica = (titulo, ...ps) => h('details', { class: 'ct-explica' }, h('summary', null, titulo), h('div', { class: 'pilha j' }, ps.flat().filter(Boolean).map(p => typeof p === 'string' ? h('p', null, p) : p)));
const caixa = (name, marcado, texto, extra = {}) => h('label', { class: 'ct-caixa' }, h('input', { type: 'checkbox', name, checked: !!marcado, ...extra }), h('span', null, texto));
const linkOficial = (link, texto) => h('a', { href: link, target: '_blank', rel: 'noopener noreferrer' }, texto);
const copiar = txt => { try { navigator.clipboard.writeText(txt).then(() => toast('Texto copiado. Cole na conversa com quem você quiser.'), () => toast('Não deu para copiar neste aparelho.', true)); } catch { toast('Não deu para copiar neste aparelho.', true); } };
const AVISO = 'Estimativa; confira no contrato.';

/* ---------- Lançamento automático ligado ---------- */
const regraDe = (app, id) => id ? (app.state.recur?.rules || []).find(r => r.id === id) || null : null;
/** Regras mensais ainda livres (não ligadas a outro contrato), as que parecem com o contrato primeiro. */
function candidatas(app, palavras, meu) {
  const e = E(app), usadas = new Set([...e.aluguel.map(c => c.recurId), e.saude.plano?.recurId].filter(x => x && x !== meu));
  const simples = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), hj = hoje();
  return (app.state.recur?.rules || []).filter(r => R.ligavel(r) && !usadas.has(r.id) && !R.terminou(r, hj))
    .map(r => ({ r, ok: palavras.some(p => simples(r.desc).includes(p)) })).sort((a, b) => b.ok - a.ok).map(x => x.r);
}
/** Bloco "lançamento automático" de um contrato. o: { id, nome, valor, sinal, cat, dia, palavras, liga(id) }. */
function blocoLigacao(app, o) {
  const r = regraDe(app, o.id);
  if (r) return h('div', { class: 'ct-liga pilha j' },
    h('p', { class: 'peq' }, icone('repete'), ' Ligado ao lançamento automático ', h('strong', null, r.desc), `: ${brl(Math.abs(r.amount))} por mês. ${R.descreve(r)}`),
    h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt txt', onclick: () => app.ir('recorrentes') }, 'Ver os lançamentos automáticos'),
      h('button', { type: 'button', class: 'bt txt', onclick: async () => { if (!await confirmar('Desligar o lançamento automático', 'O lançamento automático continua como está. Só deixa de ser atualizado no reajuste.', 'Desligar', false)) return; o.liga(''); app.salvar(); toast('Desligado. O lançamento automático continua.'); } }, 'Desligar')));
  const cands = candidatas(app, o.palavras, o.id);
  return h('div', { class: 'ct-liga pilha j' },
    h('p', { class: 'mudo peq' }, 'Ligue a um lançamento automático: no reajuste, a Gaveta troca o valor dali em diante, sem mexer no que já foi lançado.'),
    h('div', { class: 'linha' },
      h('button', { type: 'button', class: 'bt', onclick: () => criarRegra(app, o) }, 'Criar lançamento automático'),
      cands.length > 0 && h('button', { type: 'button', class: 'bt txt', onclick: () => ligarExistente(app, o, cands) }, 'Ligar a um que já existe')));
}
function criarRegra(app, o) {
  const s = app.state, hj = hoje(), d = Math.min(o.dia || 10, 28), estemes = `${hj.slice(0, 7)}-${String(d).padStart(2, '0')}`, start = estemes >= hj ? estemes : `${C.somaMes(hj.slice(0, 7), 1)}-${String(d).padStart(2, '0')}`;
  if (s.recur.rules.length >= R.MAX_REGRAS) return toast(`O limite é de ${R.MAX_REGRAS} lançamentos automáticos.`, true);
  const cat = s.centers.some(c => c.id === o.cat) || o.cat.startsWith('_') ? o.cat : 'outros';
  const r = R.novaRegra({ desc: o.nome, amount: o.sinal * o.valor, cat, freq: 'mensal', day: o.dia || 10, start });
  if (!r) return toast('Confira o valor do contrato.', true);
  s.recur.rules.push(r); o.liga(r.id); app.salvar();
  toast(`Lançamento automático criado: ${r.desc}, todo mês no dia ${r.day}. A primeira data é ${dia(R.proxima(r, C.somaDiasData(hj, -1)) || start)}.`);
}
function ligarExistente(app, o, cands) {
  const sel = h('select', { name: 'regra' }, cands.map(r => h('option', { value: r.id }, `${r.desc} · ${brl(Math.abs(r.amount))} por mês`)));
  return janela('Ligar a um lançamento automático', h('div', { class: 'pilha' }, h('p', { class: 'mudo peq' }, 'Escolha o lançamento automático deste contrato. No reajuste, o valor dele muda a partir da data escolhida.'), campo('Lançamento automático', sel)),
    { ok: 'Ligar', onOk: f => { const id = String(f.get('regra') || ''); if (!cands.some(r => r.id === id)) throw new Error('Escolha um lançamento.'); o.liga(id); app.salvar(); toast('Pronto: ligado.'); } });
}
/** Conta a vencer com a diferença (retroativo), no formato de state.bills. */
function contaDiferenca(app, nome, total, data, cat) {
  const s = app.state; if ((s.bills || []).length >= 100) throw new Error('Há contas a vencer demais (o limite é 100). Apague uma antes.');
  const b = { id: crypto.randomUUID(), name: nome.slice(0, 60), amount: total, kind: 'unica', day: +data.slice(8, 10), date: data, cat: s.centers.some(c => c.id === cat) ? cat : '', paid: [] };
  (s.bills ||= []).push(b); return b.id;
}

/* =================== ALUGUEL =================== */
function editarAluguel(app, c, papel = 'pago') {
  const novo = !c, x = c || AL.contratoVazio(papel), hj = hoje();
  const papelSel = h('div', { class: 'opcoes', role: 'radiogroup', 'aria-label': 'Paga ou recebe' }, Object.entries(AL.PAPEIS).map(([k, n]) => h('label', null, h('input', { type: 'radio', name: 'papel', value: k, checked: x.papel === k }), n)));
  const indice = h('select', { name: 'indice', value: x.indice }, Object.entries(AL.INDICES).map(([k, i]) => h('option', { value: k }, i.nome)));
  const negativo = h('select', { name: 'negativo', value: x.negativo }, h('option', { value: 'manter' }, 'O aluguel fica como está'), h('option', { value: 'aplicar' }, 'O aluguel diminui'));
  return janela(novo ? (papel === 'recebo' ? 'Aluguel que recebo' : 'Meu aluguel') : 'Editar contrato de aluguel', h('div', { class: 'pilha' },
    h('fieldset', null, h('legend', null, 'Você paga ou recebe?'), papelSel),
    campo('Apelido (opcional)', h('input', { name: 'nome', maxlength: 30, autocomplete: 'off', value: x.nome, placeholder: 'Ex.: Apartamento do centro' }), 'Só para você reconhecer. Não precisa de endereço nem de nome de ninguém.'),
    h('div', { class: 'grade' },
      campo('Aluguel por mês', dinheiro('valor', x.valor, { required: true }), 'O valor de hoje, sem condomínio e IPTU.'),
      campo('Início do contrato', h('input', { type: 'date', name: 'inicio', required: true, value: x.inicio }), 'A data que está no contrato. O reajuste vem a cada 12 meses a partir dela.'),
      campo('Prazo em meses', h('input', { name: 'meses', inputmode: 'numeric', autocomplete: 'off', value: String(x.meses), placeholder: '30' }), 'O mais comum é 30 meses.'),
      campo('Dia do pagamento', h('input', { name: 'diaPag', inputmode: 'numeric', autocomplete: 'off', value: String(x.diaPag || ''), placeholder: '10' })),
      campo('Índice de reajuste', indice, 'Está numa cláusula do contrato, como "reajustado anualmente pelo IGP-M".'),
      campo('Se o índice ficar negativo', negativo, 'Depende do que o contrato diz: não há regra na lei. Muitos contratos mantêm o valor.'),
      campo('Multa de saída (em aluguéis)', h('input', { name: 'multa', inputmode: 'decimal', autocomplete: 'off', value: String(x.multa).replace('.', ','), placeholder: '3' }), 'O comum é 3 aluguéis. Use 0 se o contrato não fixa a multa.')),
    novo && caixa('naoVeio', false, 'O valor acima ainda é o de antes do último aniversário do contrato (o reajuste deste ano ainda não foi aplicado)')),
    { ok: novo ? 'Guardar contrato' : 'Salvar', onOk: f => {
      const e = E(app), valor = le(f.get('valor')), inicio = String(f.get('inicio') || ''), meses = leInt(f.get('meses') || '30', 1, AL.MAX_MESES), diaPag = leInt(f.get('diaPag') || inicio.slice(8, 10), 1, 31);
      const multa = lePct(f.get('multa') || '0', -0.0001, 12.0001);
      if (!(valor > 0)) throw new Error('Informe o aluguel por mês, como 2.000,00.');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(inicio) || inicio < '1990-01-01' || inicio > C.somaDiasData(hj, 366)) throw new Error('Informe a data de início do contrato.');
      if (meses == null) throw new Error(`Informe o prazo em meses, de 1 a ${AL.MAX_MESES}.`);
      if (diaPag == null) throw new Error('Informe o dia do pagamento, de 1 a 31.');
      if (multa == null) throw new Error('Informe a multa em aluguéis, de 0 a 12 (como 3).');
      const dados = { papel: AL.PAPEIS[f.get('papel')] ? f.get('papel') : x.papel, nome: String(f.get('nome') || '').trim(), valor, inicio, meses, diaPag, multa: Math.round(multa * 10) / 10, indice: f.get('indice'), negativo: f.get('negativo') };
      if (novo) {
        if (e.aluguel.length >= AL.MAX_CONTRATOS) throw new Error(`O limite é de ${AL.MAX_CONTRATOS} contratos.`);
        const A = C.aniversarios(inicio, hj), y = A.ultimo ? +A.ultimo.slice(0, 4) : 0;
        const base = !A.ultimo ? inicio : f.get('naoVeio') === 'on' ? (y - 1 <= +inicio.slice(0, 4) ? inicio : C.noAno(inicio, y - 1)) : A.ultimo;
        const n = AL.novoContrato({ ...dados, base }); if (!n) throw new Error('Confira os campos.');
        e.aluguel.push(n); app.salvar(); toast(`Contrato guardado. ${AL.situacao(n, hj).pendente ? 'O reajuste deste ano já chegou: confira abaixo.' : `Próximo reajuste em ${dia(AL.situacao(n, hj).proximo)}.`}`);
      } else {
        const n = AL.normalizaContrato({ ...c, ...dados, base: c.base < inicio ? inicio : c.base }); if (!n) throw new Error('Confira os campos.');
        if (n.indice !== c.indice) { n.estimativa = null; if (AL.INDICES[n.indice].serie) { n.pctDigitado = null; n.pctAniv = ''; } }
        Object.assign(c, n); app.salvar(); toast('Contrato atualizado.');
      }
    } });
}

/** Linha do reajuste: o percentual (buscado, prévia ou digitado), o valor novo e o botão Aplicar. Desenha já e completa quando o índice chega. */
function blocoReajuste(app, c, hj) {
  const S = AL.situacao(c, hj), I = AL.INDICES[c.indice], alvo = S.alvo, pend = !!S.pendente, box = h('div', { class: 'pilha j ct-reaj', 'aria-live': 'polite' }), st = app.state;
  if (!alvo) return box;
  const cabeca = h('p', { class: 'ct-grande' }, pend ? `O reajuste de ${dia(alvo)} chegou` : `Próximo reajuste em ${dia(alvo)}`);
  const desenha = (r, res, buscando) => {
    const novo = r ? AL.valorReajustado(c, r.pct) : 0, partes = [cabeca];
    if (buscando) partes.push(h('p', { class: 'mudo peq' }, `Buscando o ${I.nome} no Banco Central…`));
    else if (r) {
      partes.push(h('p', { class: 'ct-valor' }, h('span', { class: 'num' }, pctTxt(r.pct, true)), ' → ', h('strong', { class: 'num' }, brl(novo)), ' por mês', !pend || !r.exato ? h('span', { class: 'chip' }, r.exato ? 'estimativa' : 'prévia') : null));
      partes.push(h('p', { class: 'mudo peq' }, r.digitado ? `Percentual digitado por você (${I.nome}).` : r.exato ? `${I.nome} somado de ${mesBr(r.de)} a ${mesBr(r.ate)} (${r.fonte}).` : `Prévia com os 12 meses já divulgados (${mesBr(r.de)} a ${mesBr(r.ate)}). O número do contrato sai quando o ${I.nome} de ${mesBr(C.janela12(alvo).ate)} for divulgado.`,
        res?.cache ? ' Sem internet agora: usei os números guardados no aparelho.' : ''));
      if (r.pct < 0) partes.push(h('p', { class: 'nota' }, c.negativo === 'aplicar' ? 'O índice ficou negativo e, pelo que você marcou do contrato, o aluguel diminui.' : 'O índice ficou negativo. Pelo que você marcou do contrato, o aluguel fica como está.'));
    } else partes.push(h('p', { class: 'nota aviso' }, I.serie ? (res ? `Ainda não saíram os 12 meses do ${I.nome} que contam para este reajuste. A Gaveta não inventa número: digite o percentual, se já souber.` : `Não deu para buscar o ${I.nome} agora (sem internet?). Digite o percentual de 12 meses, se souber.`)
      : c.indice === 'ivar' ? h('span', null, 'O IVAR não tem série no Banco Central. Veja o IVAR de 12 meses no site do FGV IBRE (', linkOficial('https://portalibre.fgv.br', 'portalibre.fgv.br'), ') e digite aqui.') : 'Digite o percentual combinado no contrato.'));
    const inp = h('input', { id: 'ct-pct-' + c.id, inputmode: 'decimal', autocomplete: 'off', placeholder: '4,50', value: c.pctDigitado != null && c.pctAniv === alvo ? String(c.pctDigitado).replace('.', ',') : '', 'aria-label': 'Percentual de 12 meses' });
    const usar = () => { const n = lePct(inp.value); if (n == null) return toast('Digite o percentual, como 4,5 (ou −1,2).', true); c.pctDigitado = n; c.pctAniv = alvo; app.salvar(); };
    partes.push(h('details', { class: 'ct-digitar', open: !r && !buscando || null }, h('summary', null, r && !r.digitado ? 'Digitar outro percentual' : 'Digitar o percentual'),
      h('div', { class: 'linha' }, campo('Percentual de 12 meses (%)', inp), h('button', { type: 'button', class: 'bt', onclick: usar }, 'Usar este percentual'),
        r?.digitado && I.serie ? h('button', { type: 'button', class: 'bt txt', onclick: () => { c.pctDigitado = null; c.pctAniv = ''; app.salvar(); } }, `Voltar a usar o ${I.nome}`) : null)));
    if (r) partes.push(h('div', { class: 'linha' },
      pend && h('button', { type: 'button', class: 'bt pri', id: 'ct-aplicar-' + c.id, onclick: () => aplicarAluguel(app, c, alvo, r) }, `Aplicar reajuste de ${pctTxt(r.pct)}`),
      h('button', { type: 'button', class: 'bt txt', onclick: () => copiar(AL.textoReajuste(c, r, alvo)) }, icone('copia'), 'Copiar o texto do cálculo')));
    box.replaceChildren(...partes.filter(Boolean));
  };
  const dig = AL.percentual(c, alvo, null);
  if (dig || !I.serie) { desenha(dig, null, false); return box; }
  desenha(null, null, true);
  const J = AL.janelaBusca(alvo, hj);
  indicePeriodo(c.indice, J.de, J.ate).then(res => {
    if (!mesmo(app, st) || !box.isConnected) return;
    const r = AL.percentual(c, alvo, res?.lista, { previa: !pend }); desenha(r, res, false);
    if (r && (!c.estimativa || c.estimativa.aniv !== alvo || Math.abs(c.estimativa.pct - r.pct) > 1e-6 || c.estimativa.exato !== r.exato)) { c.estimativa = { aniv: alvo, pct: r.pct, exato: r.exato, de: r.de, ate: r.ate, em: hj }; guarda(app); }
  }).catch(() => { if (box.isConnected) desenha(null, null, false); });
  return box;
}

function aplicarAluguel(app, c, aniv, r) {
  const st = app.state, novo = AL.valorReajustado(c, r.pct), regra = regraDe(app, c.recurId), quem = c.papel === 'pago' ? 'o locador ou a imobiliária' : 'o inquilino';
  const data = h('input', { type: 'date', name: 'data', required: true, value: aniv, min: aniv });
  const retroBox = h('div', { class: 'pilha j', 'aria-live': 'polite' });
  const retroDe = d => C.retroativo({ antes: c.valor, depois: novo, aniv: aniv.slice(0, 7), cobranca: d.slice(0, 7) });
  const desenha = () => {
    const d = /^\d{4}-\d{2}-\d{2}$/.test(data.value) ? data.value : aniv, x = retroDe(d);
    retroBox.replaceChildren(...(x.meses ? [
      h('p', { class: 'nota' }, `${plural(x.meses, 'pagamento foi feito', 'pagamentos foram feitos')} com o valor antigo (${x.lista.map(mesBr).join(', ')}): diferença de cerca de ${brl(x.total)} (${x.meses} × ${brl(x.porMes)}). ${AVISO.replace('no contrato', 'com ' + quem)}`),
      c.papel === 'pago' && caixa('conta', true, `Criar uma conta a vencer com a diferença (${brl(x.total)})`)] : []).filter(Boolean));
  };
  data.addEventListener('change', desenha); desenha();
  return janela('Aplicar o reajuste', h('div', { class: 'pilha' },
    h('p', null, `O aluguel passa de ${brl(c.valor)} para `, h('strong', null, brl(novo)), ` (${pctTxt(r.pct, true)}).`),
    campo('A partir de quando o valor novo é pago', data, 'Normalmente, no primeiro pagamento depois do aniversário. Se vier atrasado, a Gaveta calcula a diferença dos meses que já foram.'),
    retroBox,
    regra ? caixa('regra', true, `Atualizar o lançamento automático "${regra.desc}" a partir dessa data`) : h('p', { class: 'mudo peq' }, 'Sem lançamento automático ligado: só o valor do contrato muda.'),
    h('p', { class: 'mudo peq' }, 'O que já foi lançado não muda. Dá para desfazer depois.')),
    { ok: 'Aplicar reajuste', onOk: f => {
      const d = String(f.get('data') || '');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d < aniv) throw new Error(`Informe uma data a partir de ${dia(aniv)}.`);
      if (!AL.situacao(c, hoje()).pendente) throw new Error('Este reajuste já foi aplicado.');
      if (!C.podeReajustar(c.base, aniv)) throw new Error(`O último reajuste foi em ${dia(c.base)}. Reajuste com menos de 1 ano não vale (Lei 10.192/2001, art. 2º).`);
      const x = retroDe(d);
      let info = null, conta = '';
      if (regra && f.get('regra') === 'on') info = R.reajustaRegra(st, regra.id, d, novo);
      try { if (x.total > 0 && f.get('conta') === 'on') conta = contaDiferenca(app, `Diferença do aluguel (${mesBr(aniv.slice(0, 7))})`, x.total, d, 'moradia'); }
      catch (err) { if (info) R.desfazReajusteRegra(st, info); throw err; }
      AL.aplicar(c, { aniv, data: d, pct: r.pct, fonte: r.fonte, regra: info, conta });
      app.salvar();
      toast(`Reajuste aplicado: ${brl(novo)} por mês a partir de ${dia(d)}.${info ? ' O lançamento automático foi atualizado.' : ''}${conta ? ' A diferença está nas contas a vencer.' : ''}`, false, { rotulo: 'Desfazer', fn: () => desfazAluguel(app, st, c.id) });
    } });
}
function desfazAluguel(app, st, id) {
  if (!mesmo(app, st)) return toast('Não deu para desfazer: você trocou de finanças.', true);
  const c = E(app).aluguel.find(x => x.id === id); const x = c && AL.desfazUltimo(c); if (!x) return toast('Não há reajuste para desfazer.', true);
  if (x.regra) R.desfazReajusteRegra(st, x.regra);
  if (x.conta) st.bills = (st.bills || []).filter(b => b.id !== x.conta);
  app.salvar(); toast(`Desfeito: o aluguel voltou a ${brl(c.valor)}.`);
}

function blocoSaida(c) {
  const sai = h('input', { type: 'date', value: hoje(), 'aria-label': 'Data da saída' }), aviso = h('input', { inputmode: 'numeric', autocomplete: 'off', value: '30', 'aria-label': 'Dias de aviso por escrito', placeholder: '30' });
  const transf = h('input', { type: 'checkbox' }), out = h('div', { class: 'pilha j', 'aria-live': 'polite' });
  const calc = () => {
    const m = AL.multaSaida(c, sai.value, { transferencia: transf.checked, avisoDias: leInt(aviso.value, 0, 3650) ?? 0 });
    out.replaceChildren(...({
      prazo: () => [h('p', { class: 'ct-grande', id: 'ct-multa-' + c.id }, `Multa estimada: ${brl(m.multa)}`),
        h('p', { class: 'mudo peq' }, `São ${String(c.multa).replace('.', ',')} aluguéis (${brl(m.cheia)}) proporcionais aos ${m.diasFaltam} dias que faltam de ${m.diasTotal}. Contando em meses (${m.mesesFaltam} de ${c.meses}), daria ${brl(m.porMeses)}. O contrato pode dizer como contar.`),
        h('p', { class: 'mudo peq' }, 'Se o empregador transferir você para outra cidade e você avisar por escrito com 30 dias ou mais, a lei dispensa a multa (art. 4º, parágrafo único).')],
      semNumero: () => [h('p', { class: 'nota' }, 'O contrato não fixa a multa: sem acordo, quem decide o valor é o juiz. Confira no contrato.')],
      dispensa: () => [h('p', { class: 'nota' }, 'Transferido pelo empregador e com aviso por escrito de 30 dias ou mais: a lei dispensa a multa (art. 4º, parágrafo único). Confira no contrato.')],
      indeterminado: () => [h('p', { class: 'nota' }, `O prazo acabou em ${dia(m.fim)}: o contrato segue sem prazo e não há multa. Basta avisar por escrito com 30 dias.${m.semAviso ? ` Sem esse aviso, o locador pode cobrar 1 mês de aluguel e encargos (cerca de ${brl(m.semAviso)}).` : ''}`)],
      antes: () => [h('p', { class: 'nota erro' }, 'A data de saída é antes do início do contrato.')],
    }[m.situacao])());
  };
  for (const el of [sai, aviso, transf]) el.addEventListener(el.type === 'checkbox' || el.type === 'date' ? 'change' : 'input', calc);
  calc();
  return explica('Quanto pago se sair agora?',
    h('div', { class: 'grade' }, campo('Data da saída', sai), campo('Aviso por escrito (dias antes)', aviso)),
    h('label', { class: 'ct-caixa' }, transf, h('span', null, 'O empregador me transferiu para outra cidade')), out);
}

function blocoGarantia(app, c) {
  const out = h('div', { class: 'pilha j', 'aria-live': 'polite' }), hj = hoje(), poup = taxaAtual('poupanca');
  const val = dinheiro('caucao', c.caucao, { 'aria-label': 'Valor da caução' }), data = h('input', { type: 'date', value: c.caucaoData, 'aria-label': 'Data do depósito da caução' });
  const campos = h('div', { class: 'grade' }, campo('Valor da caução', val), campo('Quando foi depositada', data));
  const desenha = () => {
    campos.hidden = !c.garantias.includes('caucao'); campos.style.display = campos.hidden ? 'none' : '';
    const g = AL.garantia(c, hj, poup.valor);
    out.replaceChildren(...[...g.avisos.map(a => h('p', { class: 'nota aviso' }, a)),
      c.garantias.includes('caucao') && h('p', { class: 'mudo peq' }, `Pela lei, a caução em dinheiro vai no máximo até 3 aluguéis (${brl(g.maximo)}), fica numa poupança e os rendimentos são de quem pagou (art. 38).`),
      g.devolucao > 0 && h('p', null, `Na devolução, com os rendimentos da poupança: cerca de `, h('strong', null, brl(g.devolucao)), ` hoje. Estimativa sem a TR, com a poupança de ${String(poup.valor).replace('.', ',')}% ao ano.`)].filter(Boolean));
  };
  const marca = (k, n) => h('label', { class: 'ct-caixa' }, h('input', { type: 'checkbox', checked: c.garantias.includes(k), onchange: e => { c.garantias = e.target.checked ? [...new Set([...c.garantias, k])] : c.garantias.filter(x => x !== k); if (!c.garantias.includes('caucao')) { c.caucao = 0; c.caucaoData = ''; } guarda(app); desenha(); } }), h('span', null, n));
  val.addEventListener('input', () => { const v = le(val.value); if (v != null) { c.caucao = v; guarda(app); desenha(); } });
  data.addEventListener('change', () => { c.caucaoData = /^\d{4}-\d{2}-\d{2}$/.test(data.value) ? data.value : ''; guarda(app); desenha(); });
  desenha();
  return explica('Garantia do contrato', h('p', { class: 'mudo peq' }, 'Marque a garantia que está no contrato.'), h('div', { class: 'pilha j' }, Object.entries(AL.GARANTIAS).map(([k, n]) => marca(k, n))), campos, out);
}

function blocoCarne(app, c) {
  const out = h('div', { class: 'pilha j', 'aria-live': 'polite' });
  const iptu = dinheiro('iptu', c.iptu, { 'aria-label': 'IPTU por mês' }), cond = dinheiro('cond', c.condominio, { 'aria-label': 'Condomínio por mês' }), adm = h('input', { inputmode: 'decimal', autocomplete: 'off', value: c.admPct ? String(c.admPct).replace('.', ',') : '', placeholder: '0', 'aria-label': 'Taxa de administração em %' });
  const pag = h('div', { class: 'opcoes', role: 'radiogroup', 'aria-label': 'Quem paga o aluguel' }, [['pf', 'Uma pessoa (pessoa física)'], ['pj', 'Uma empresa (pessoa jurídica)']].map(([v, n]) => h('label', null, h('input', { type: 'radio', name: 'ct-pag-' + c.id, value: v, checked: c.pagador === v, onchange: () => { c.pagador = v; guarda(app); desenha(); } }), n)));
  const desenha = () => {
    const b = AL.baseCarneLeao(c);
    out.replaceChildren(...(b ? [h('p', { class: 'ct-grande', id: 'ct-base-' + c.id }, `Base do carnê-leão do mês: ${brl(b.base)}`),
      h('p', { class: 'mudo peq' }, `Aluguel ${brl(b.bruto)}${b.iptu ? ` − IPTU ${brl(b.iptu)}` : ''}${b.condominio ? ` − condomínio ${brl(b.condominio)}` : ''}${b.adm ? ` − administração ${brl(b.adm)}` : ''}. O imposto (a tabela do mês e o DARF) fica em `, h('a', { href: '#autonomo', onclick: e => { e.preventDefault(); app.ir('autonomo', { aba: 'carne' }); } }, 'Autônomo e MEI, na parte do carnê-leão'), '.')]
      : [h('p', { class: 'nota' }, 'Aluguel pago por empresa: a própria empresa retém o imposto na fonte, sem carnê-leão. Confira no informe de rendimentos que ela manda.')]));
  };
  const muda = () => { const a = le(iptu.value), b = le(cond.value), p = adm.value.trim() ? lePct(adm.value, -0.0001, AL.MAX_ADM + 0.0001) : 0; if (a == null || b == null || p == null) return; Object.assign(c, { iptu: a, condominio: b, admPct: p }); guarda(app); desenha(); };
  for (const el of [iptu, cond, adm]) el.addEventListener('input', muda);
  desenha();
  return explica('Carnê-leão do mês', h('p', { class: 'mudo peq' }, 'Quem recebe aluguel de pessoa física paga o imposto todo mês pelo carnê-leão. Do aluguel saem o IPTU e o condomínio que você paga e a taxa da imobiliária.'),
    pag, h('div', { class: 'grade' }, campo('IPTU por mês (pago por você)', iptu), campo('Condomínio por mês (pago por você)', cond), campo('Taxa de administração (%)', adm, 'A da imobiliária, se houver.')), out);
}

function cartaoAluguel(app, c, hj) {
  const S = AL.situacao(c, hj), I = AL.INDICES[c.indice];
  const hist = c.historico.slice().reverse();
  return h('section', { class: 'folha pilha ct-contrato', id: 'ct-c-' + c.id },
    h('div', { class: 'linha ct-topo' }, h('h2', null, AL.nomeDe(c)), h('span', { class: 'chip' }, c.papel === 'recebo' ? 'Recebo' : 'Pago'), h('span', { class: 'empurra num ct-mensal' }, brl(c.valor), h('small', { class: 'mudo' }, ' por mês'))),
    h('p', { class: 'mudo peq' }, `Reajuste pelo ${I.nome}. Contrato de ${dia(c.inicio)} a ${dia(S.fim)} (${c.meses} meses)${S.venceu ? ', já sem prazo (segue valendo até alguém avisar)' : ''}.`),
    blocoReajuste(app, c, hj),
    verDetalhes('ct-aluguel-' + c.id, c.papel === 'recebo' ? 'Ver o lançamento automático, a garantia, o carnê-leão e o histórico' : 'Ver o lançamento automático, a saída, a garantia e o histórico',
    blocoLigacao(app, { id: c.recurId, nome: c.nome || 'Aluguel', valor: c.valor, sinal: c.papel === 'recebo' ? 1 : -1, cat: c.papel === 'recebo' ? '_receita' : 'moradia', dia: c.diaPag, palavras: ['aluguel', 'locacao', 'imobiliaria'], liga: id => { c.recurId = id; } }),
    c.papel === 'pago' && blocoSaida(c),
    blocoGarantia(app, c),
    c.papel === 'recebo' && blocoCarne(app, c),
    hist.length > 0 && explica(`Reajustes guardados (${hist.length})`, h('ul', { class: 'ct-hist' }, hist.map((x, i) => h('li', null,
      h('span', null, `${dia(x.aniv)}: ${brl(x.de)} → ${brl(x.para)} (${pctTxt(x.pct, true)}, ${AL.INDICES[x.indice].nome})`),
      i === 0 && h('button', { type: 'button', class: 'bt txt', onclick: async () => { if (await confirmar('Desfazer o último reajuste', `O aluguel volta a ${brl(x.de)}.${x.regra ? ' O lançamento automático volta a ser como era.' : ''}${x.conta ? ' A conta da diferença sai das contas a vencer.' : ''}`, 'Desfazer', false)) desfazAluguel(app, app.state, c.id); } }, 'Desfazer')))))),
    h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt txt', onclick: () => editarAluguel(app, c) }, 'Editar'),
      h('button', { type: 'button', class: 'bt txt perigo', onclick: async () => {
        if (!await confirmar('Excluir o contrato', 'Sai o contrato e o histórico de reajustes. O lançamento automático e o que já foi lançado continuam.', 'Excluir')) return;
        const e = E(app), i = e.aluguel.indexOf(c); e.aluguel.splice(i, 1); app.salvar(); toast('Contrato excluído.', false, { rotulo: 'Desfazer', fn: () => { E(app).aluguel.splice(i, 0, c); app.salvar(); } });
      } }, 'Excluir')));
}

function abaAluguel(app) {
  const e = E(app), hj = hoje();
  const novos = h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt pri', onclick: () => editarAluguel(app, null, 'pago') }, 'Eu pago aluguel'), h('button', { type: 'button', class: 'bt', onclick: () => editarAluguel(app, null, 'recebo') }, 'Eu recebo aluguel'));
  const intro = h('p', { class: 'mudo' }, 'Guarde o contrato de aluguel, de quem paga ou de quem recebe. A Gaveta lembra o aniversário do contrato, estima o reajuste pelo índice combinado e, com um toque, atualiza o lançamento automático do aluguel.');
  if (!e.aluguel.length) return [folha(null, intro, novos), ...explicaAluguel()];
  return [resumoAluguel(e.aluguel, hj),
    ...e.aluguel.map(c => cartaoAluguel(app, c, hj)),
    verDetalhes('ct-aluguel', 'Ver como o reajuste funciona e incluir outro contrato', intro,
      e.aluguel.length < AL.MAX_CONTRATOS && folha('Outro contrato', novos), ...explicaAluguel())];
}
/** Topo da aba Aluguel: o reajuste que chegou ou o próximo, do contrato mais perto. */
function resumoAluguel(lista, hj) {
  const xs = lista.map(c => ({ c, S: AL.situacao(c, hj) })).filter(x => x.S.alvo).sort((a, b) => !!b.S.pendente - !!a.S.pendente || a.S.alvo.localeCompare(b.S.alvo)), x = xs[0];
  if (!x) return resumoTela({ rotulo: 'Aluguel', valor: brl(lista[0].valor), frase: `${AL.nomeDe(lista[0])}, por mês.` });
  const { c, S } = x, I = AL.INDICES[c.indice], est = !S.pendente && c.estimativa?.aniv === S.alvo ? c.estimativa : null;
  return resumoTela({ rotulo: S.pendente ? 'Reajuste do aluguel para conferir' : 'Próximo reajuste do aluguel', valor: dia(S.alvo), tom: S.pendente ? 'acc' : null,
    frase: `${AL.nomeDe(c)}: ${brl(c.valor)} por mês, pelo ${I.nome}.${est ? ` Estimativa de ${pctTxt(est.pct, true)}, cerca de ${brl(AL.valorReajustado(c, est.pct))}; confira no contrato.` : ''}${S.pendente ? ' Confira o percentual e aplique abaixo.' : ''}` });
}
function explicaAluguel() {
  return [
    explica('Como o reajuste do aluguel funciona',
      'O aluguel sobe uma vez por ano, no aniversário do contrato. O índice (IGP-M, IPCA, IVAR ou outro) está numa cláusula do contrato. A conta soma a variação dos 12 meses que terminam no mês anterior ao aniversário: para um contrato de 10 de janeiro, de janeiro a dezembro do ano anterior.',
      'Se o índice ficar negativo, depende do que o contrato diz: muitos mantêm o valor. Reajuste com menos de 1 ano do último não vale (Lei 10.192/2001). Depois de 3 anos, dá para rever o valor de mercado, por acordo ou na Justiça (arts. 18 e 19 da Lei do Inquilinato).',
      'A Gaveta só calcula e cita o contrato e a lei: quem combina o valor são você e a outra parte.'),
    h('footer', { class: 'pilha j ct-rodape' }, avisoEstimativa(AVISO),
      h('p', { class: 'mudo peq' }, 'Fontes: ', linkOficial(AL.FONTES.lei8245.link, AL.FONTES.lei8245.nome), ' (multa proporcional no art. 4º, aviso de 30 dias no art. 6º, garantias nos arts. 37 e 38); ', linkOficial(AL.FONTES.lei10192.link, AL.FONTES.lei10192.nome), '; ', linkOficial(AL.FONTES.rir.link, AL.FONTES.rir.nome), '. IGP-M, IPCA e IGP-DI: Banco Central, séries 189, 433 e 190. Conferido em 31/12/2026.')),
  ];
}

/* =================== PLANO DE SAÚDE =================== */
const MESES_OPC = (v) => h('select', { name: 'aniv', value: String(v) }, MESES.map((m, i) => h('option', { value: String(i + 1) }, m[0].toUpperCase() + m.slice(1))));
function editarPlano(app) {
  const sa = E(app).saude, p = sa.plano, hj = hoje(), sug = !p && sugestao(app.state.tx, 'Plano de saúde', modelo('plano-saude'), hj);
  const contratado = h('input', { type: 'month', name: 'contratado', required: true, value: p?.contratado || '' });
  const aniv = MESES_OPC(p?.aniv || 5);
  contratado.addEventListener('change', () => { if (/^\d{4}-\d{2}$/.test(contratado.value)) aniv.value = String(+contratado.value.slice(5, 7)); });
  return janela(p ? 'Editar o plano de saúde' : 'Cadastrar o plano de saúde', h('div', { class: 'pilha' },
    campo('Tipo do plano', h('select', { name: 'tipo', value: p?.tipo || '?' }, Object.entries(SA.TIPOS).map(([k, n]) => h('option', { value: k }, n))), SA.TEXTOS.naoSei),
    h('div', { class: 'grade' },
      campo('Mensalidade de hoje', dinheiro('valor', p?.valor || sug?.value || 0, { required: true }), sug ? `Nos seus lançamentos aparece cerca de ${brl(sug.value)} por mês.` : 'Somando todas as pessoas do plano.'),
      campo('Mês e ano da contratação', contratado, 'Está no contrato ou na carteirinha.'),
      campo('Mês do aniversário do contrato', aniv, 'O reajuste anual vem neste mês. Em geral é o mês da contratação.')),
    caixa('adaptado', p?.adaptado, 'Plano de antes de 1999 que foi adaptado à Lei 9.656/1998 (só marque se for o caso)'),
    !p && caixa('naoVeio', false, 'O reajuste deste ano ainda não chegou no boleto')),
    { ok: p ? 'Salvar' : 'Cadastrar', onOk: f => {
      const valor = le(f.get('valor')), ym = String(f.get('contratado') || ''), a = leInt(f.get('aniv'), 1, 12);
      if (!(valor > 0)) throw new Error('Informe a mensalidade, como 650,00.');
      if (!C.ehMes(ym) || ym > hj.slice(0, 7)) throw new Error('Informe o mês e o ano da contratação.');
      const dados = { tipo: f.get('tipo'), valor, contratado: ym, aniv: a || +ym.slice(5, 7), adaptado: f.get('adaptado') === 'on' };
      if (p) { const n = SA.normalizaPlano({ ...p, ...dados, baseYm: p.baseYm < ym ? ym : p.baseYm }); if (!n) throw new Error('Confira os campos.'); Object.assign(p, n); app.salvar(); return toast('Plano atualizado.'); }
      const n = SA.normalizaPlano(dados); if (!n) throw new Error('Confira os campos.');
      const ult = SA.anivAte(n, hj.slice(0, 7));
      n.baseYm = C.difMes(ym, ult) >= 12 ? (f.get('naoVeio') === 'on' ? (C.difMes(ym, C.somaMes(ult, -12)) >= 12 ? C.somaMes(ult, -12) : ym) : ult) : ym;
      sa.plano = n; app.salvar(); toast(SA.pendente(n, hj.slice(0, 7)) ? 'Plano cadastrado. Confira o boleto novo abaixo.' : `Plano cadastrado. Próximo aniversário: ${mesTxt(SA.proximoAniv(n, hj.slice(0, 7)))}.`);
    } });
}

function resumoPlano(app, sa, hj) {
  const p = sa.plano, ym = hj.slice(0, 7), pend = SA.pendente(p, ym), prox = SA.proximoAniv(p, ym), t = SA.temTeto(p) ? SA.tetoDe(SA.cicloDe(pend || ym), sa.tetos) : null;
  const hist = p.historico.slice().reverse();
  return h('section', { class: 'folha pilha ct-contrato', id: 'ct-plano' },
    h('div', { class: 'linha ct-topo' }, h('h2', null, 'Seu plano'), h('span', { class: 'chip' }, SA.TIPOS[p.tipo].split(' (')[0]), h('span', { class: 'empurra num ct-mensal' }, brl(p.valor), h('small', { class: 'mudo' }, ' por mês'))),
    h('p', { class: 'mudo peq' }, `Contratado em ${mesTxt(p.contratado)}. Aniversário em ${MESES[p.aniv - 1]}: o reajuste anual vem nesse mês.`),
    pend ? h('p', { class: 'nota aviso', id: 'ct-plano-pend' }, `Chegou o aniversário (${mesTxt(pend)}): quando vier o boleto com o valor novo, confira abaixo.`) : h('p', null, `Próximo aniversário: ${mesTxt(prox)}.`),
    SA.temTeto(p) && h('p', { class: 'peq' }, t ? `Teto da ANS para planos individuais de ${mesTxt(t.de)} a ${mesTxt(t.ate)}: ${pctTxt(t.pct)} (${t.fonte}).` : `O teto da ANS do ciclo que começa em maio de ${SA.cicloDe(pend || ym)} ainda não saiu (aguardando a ANS).`),
    p.tipo !== 'individual' && p.tipo !== '?' && h('p', { class: 'mudo peq' }, 'Plano coletivo: não há teto da ANS. Veja abaixo como conferir.'),
    p.tipo === 'individual' && !SA.temTeto(p) && h('p', { class: 'mudo peq' }, SA.TEXTOS.antigo),
    verDetalhes('ct-plano-card', 'Ver o lançamento automático e o histórico',
    blocoLigacao(app, { id: p.recurId, nome: 'Plano de saúde', valor: p.valor, sinal: -1, cat: 'saude', dia: 10, palavras: ['plano', 'saude', 'unimed', 'amil', 'hapvida', 'sulamerica', 'bradesco saude'], liga: id => { p.recurId = id; } }),
    hist.length > 0 && explica(`Reajustes guardados (${hist.length})`, h('ul', { class: 'ct-hist' }, hist.map((x, i) => h('li', null,
      h('span', null, `${mesTxt(x.ym)}: ${brl(x.antes)} → ${brl(x.depois)} (${pctTxt(x.pct, true)})${x.retro ? `, diferença de ${brl(x.retro)}` : ''}`),
      i === 0 && h('button', { type: 'button', class: 'bt txt', onclick: async () => { if (await confirmar('Desfazer o último reajuste', `A mensalidade volta a ${brl(x.antes)}.`, 'Desfazer', false)) desfazPlano(app, app.state); } }, 'Desfazer')))))),
    h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt txt', onclick: () => editarPlano(app) }, 'Editar'),
      h('button', { type: 'button', class: 'bt txt perigo', onclick: async () => {
        if (!await confirmar('Excluir o plano', 'Sai o plano e o histórico de reajustes. As pessoas e os reembolsos continuam guardados.', 'Excluir')) return;
        const antes = sa.plano; sa.plano = null; app.salvar(); toast('Plano excluído.', false, { rotulo: 'Desfazer', fn: () => { E(app).saude.plano = antes; app.salvar(); } });
      } }, 'Excluir')));
}

function boletoNovo(app, sa, hj) {
  const p = sa.plano, st = app.state, ym = hj.slice(0, 7);
  const novo = h('input', { id: 'ct-boleto', inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00', 'aria-label': 'Valor do boleto novo' });
  const mes = h('input', { id: 'ct-cobranca', type: 'month', value: ym, 'aria-label': 'Mês do primeiro boleto com o valor novo' });
  const faixa = h('input', { id: 'ct-faixa', inputmode: 'decimal', autocomplete: 'off', placeholder: '0', 'aria-label': 'Percentual da mudança de faixa no mesmo mês' });
  const out = h('div', { class: 'pilha j', 'aria-live': 'polite' });
  let ultimo = null;
  const calc = () => {
    ultimo = null; const v = le(novo.value), f = faixa.value.trim() ? lePct(faixa.value, -0.0001, 500) : 0;
    if (!v) return out.replaceChildren(h('p', { class: 'mudo peq' }, 'Digite o valor do boleto novo para ver quanto subiu.'));
    if (v == null || f == null || !C.ehMes(mes.value)) return out.replaceChildren(h('p', { class: 'nota erro' }, 'Confira o valor (como 650,00), o mês e o percentual da faixa.'));
    const x = SA.confereBoleto(p, { depois: v, cobranca: mes.value, faixa: f }, sa.tetos); ultimo = x;
    const sub = x.pct > 0.004 ? `Subiu ${pctTxt(x.pct)}` : x.pct < -0.004 ? `Baixou ${pctTxt(-x.pct)}` : 'Não mudou';
    const frase = {
      dentro: () => h('p', { class: 'nota', id: 'ct-situacao' }, `Dentro do teto da ANS (${pctTxt(x.teto.pct)}${x.faixa ? `, mais ${pctTxt(x.faixa)} da faixa de idade` : ''}): o máximo seria ${brl(x.maximo)}.`),
      acima: () => h('p', { class: 'nota aviso', id: 'ct-situacao' }, `Acima do teto da ANS (${pctTxt(x.teto.pct)}${x.faixa ? `, mais ${pctTxt(x.faixa)} da faixa de idade` : ''}): o máximo seria cerca de ${brl(x.maximo)}. Peça a explicação à operadora ou reclame na ANS (Disque ANS ${SA.DISQUE_ANS}). O boleto deve mostrar o índice autorizado, o registro do plano e o ofício da ANS.`),
      aguardando: () => h('p', { class: 'nota', id: 'ct-situacao' }, `A ANS ainda não publicou o teto do ciclo que começa em maio de ${x.ciclo} (ela costuma anunciar entre maio e junho). Quando sair, digite em "Tetos da ANS", abaixo.`),
      coletivo: () => h('p', { class: 'nota', id: 'ct-situacao' }, SA.TEXTOS.coletivo),
      antigo: () => h('p', { class: 'nota', id: 'ct-situacao' }, SA.TEXTOS.antigo),
      naoSei: () => h('p', { class: 'nota', id: 'ct-situacao' }, 'Sem saber o tipo do plano, a Gaveta não compara com o teto. ' + SA.TEXTOS.naoSei),
    }[x.situacao]();
    out.replaceChildren(...[
      h('p', { class: 'ct-grande', id: 'ct-subiu' }, `${sub}: de ${brl(x.antes)} para ${brl(x.depois)}`), frase,
      x.faixa > 0 && h('p', { class: 'mudo peq' }, 'A mudança de faixa de idade é separada do reajuste anual. A conta acima já junta os dois.'),
      x.retro.meses > 0 && x.depois > x.antes && h('p', { id: 'ct-retro' }, `O valor novo vale desde ${mesTxt(x.aniv)}. ${plural(x.retro.meses, 'boleto veio', 'boletos vieram')} com o valor antigo (${x.retro.lista.map(mesBr).join(', ')}): a diferença (retroativo) é de cerca de `, h('strong', null, brl(x.retro.total)), '. A operadora pode cobrar junto ou dividir; confira no boleto.'),
      x.foraDoPrazo && h('p', { class: 'nota aviso' }, `Pela regra da ANS, o reajuste de ${mesTxt(x.aniv)} pode começar a ser cobrado até ${mesTxt(x.limiteCobranca)}, com retroativo. ${mesNome(x.cobranca)} passa desse prazo: peça a explicação à operadora.`),
      x.aniv <= p.baseYm && h('p', { class: 'mudo peq' }, `O reajuste de ${mesTxt(x.aniv)} já está guardado. Se veio outro aumento, pode ser mudança de faixa de idade.`),
      h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt pri', id: 'ct-guardar', onclick: () => guardarBoleto(app, st, x) }, 'Guardar o valor novo')),
    ].filter(Boolean));
  };
  for (const el of [novo, faixa]) el.addEventListener('input', calc); mes.addEventListener('change', calc);
  calc();
  return folha('Chegou boleto com valor novo?',
    h('p', { class: 'mudo peq' }, 'Digite o valor do boleto. A Gaveta mostra quanto subiu, compara com o teto da ANS (no plano individual) e calcula a diferença dos meses atrasados.'),
    h('div', { class: 'grade' }, campo('Valor do boleto novo', novo), campo('Mês do primeiro boleto com o valor novo', mes)),
    explica('Teve mudança de faixa de idade no mesmo mês?', campo('Percentual da faixa (%)', faixa, 'Está no contrato, na tabela de faixas. Deixe em branco se não teve.')),
    out);
}
function guardarBoleto(app, st, x) {
  const p = E(app).saude.plano, regra = regraDe(app, p.recurId), dataNova = `${x.cobranca}-${String(Math.min(regra?.day || 10, 28)).padStart(2, '0')}`;
  const temRetro = x.retro.total > 0;
  return janela('Guardar o valor novo', h('div', { class: 'pilha' },
    h('p', null, `A mensalidade passa de ${brl(x.antes)} para `, h('strong', null, brl(x.depois)), ` a partir de ${mesTxt(x.cobranca)}.`),
    regra ? caixa('regra', true, `Atualizar o lançamento automático "${regra.desc}" a partir de ${mesTxt(x.cobranca)}`) : h('p', { class: 'mudo peq' }, 'Sem lançamento automático ligado: só o valor do plano muda.'),
    temRetro && caixa('conta', true, `Criar uma conta a vencer com a diferença dos meses atrasados (${brl(x.retro.total)})`),
    h('p', { class: 'mudo peq' }, 'O que já foi lançado não muda. Dá para desfazer depois.')),
    { ok: 'Guardar', onOk: f => {
      let info = null, conta = '';
      if (regra && f.get('regra') === 'on') info = R.reajustaRegra(st, regra.id, `${x.cobranca}-01`, x.depois);
      try { if (temRetro && f.get('conta') === 'on') conta = contaDiferenca(app, `Diferença do reajuste (${mesBr(x.aniv)})`, x.retro.total, dataNova, 'saude'); }
      catch (err) { if (info) R.desfazReajusteRegra(st, info); throw err; }
      SA.registrar(p, { ym: x.aniv, cobranca: x.cobranca, depois: x.depois, faixa: x.faixa, retro: temRetro && conta ? x.retro.total : 0, regra: info, conta });
      app.salvar();
      toast(`Guardado: ${brl(x.depois)} por mês.${info ? ' O lançamento automático foi atualizado.' : ''}${conta ? ' A diferença está nas contas a vencer.' : ''}`, false, { rotulo: 'Desfazer', fn: () => desfazPlano(app, st) });
    } });
}
function desfazPlano(app, st) {
  if (!mesmo(app, st)) return toast('Não deu para desfazer: você trocou de finanças.', true);
  const p = E(app).saude.plano, x = p && SA.desfazUltimo(p); if (!x) return toast('Não há reajuste para desfazer.', true);
  if (x.regra) R.desfazReajusteRegra(st, x.regra);
  if (x.conta) st.bills = (st.bills || []).filter(b => b.id !== x.conta);
  app.salvar(); toast(`Desfeito: a mensalidade voltou a ${brl(p.valor)}.`);
}

/* ---------- Faixa de idade ---------- */
const lePcts = s => { const t = String(s || '').trim(); if (!t) return []; const l = t.split(/\s*;\s*/).map(v => lePct(v, -0.0001, 500)); return l.some(v => v == null) ? null : l; };
function editarPessoa(app, x) {
  const sa = E(app).saude, reg = SA.regime(sa.plano?.contratado || '2004-01'), n = reg === 'antigo' ? 0 : SA.FAIXAS[reg].length - 1;
  return janela(x ? 'Editar pessoa' : 'Pessoa do plano', h('div', { class: 'pilha' },
    h('p', { class: 'nota' }, 'Não anote doença, exame ou remédio: aqui ficam só o apelido e o mês de nascimento.'),
    h('div', { class: 'grade' },
      campo('Apelido', h('input', { name: 'apelido', required: true, maxlength: 20, autocomplete: 'off', value: x?.apelido || '', placeholder: 'Ex.: Eu, Filha' })),
      campo('Mês e ano de nascimento', h('input', { type: 'month', name: 'nasc', required: true, value: x?.nasc || '' })),
      campo('Parte da mensalidade desta pessoa (opcional)', dinheiro('valor', x?.valor || 0), 'Aparece no boleto ou no contrato. Com uma pessoa só, a conta usa a mensalidade toda.')),
    n > 0 && campo(`Percentuais da tabela de faixas (opcional, ${n} números)`, h('input', { name: 'pcts', autocomplete: 'off', value: (x?.pcts || []).map(v => String(v).replace('.', ',')).join('; '), placeholder: Array(n).fill('0').join('; ') }), `Estão no contrato: o aumento de cada mudança de faixa, em ordem, separados por ponto e vírgula. São ${n} mudanças (${SA.FAIXAS[reg].length} faixas).`)),
    { ok: x ? 'Salvar' : 'Incluir', onOk: f => {
      const apelido = String(f.get('apelido') || '').trim(), nasc = String(f.get('nasc') || ''), valor = le(f.get('valor')), pcts = lePcts(f.get('pcts'));
      if (!apelido) throw new Error('Informe um apelido.');
      if (!C.ehMes(nasc) || nasc > hoje().slice(0, 7)) throw new Error('Informe o mês e o ano de nascimento.');
      if (valor == null) throw new Error('Confira a parte da mensalidade, como 300,00.');
      if (pcts == null || (pcts.length && pcts.length !== n)) throw new Error(`Digite os ${n} percentuais separados por ponto e vírgula, ou deixe em branco.`);
      const novo = SA.normalizaPessoa({ id: x?.id || crypto.randomUUID(), apelido, nasc, valor, pcts });
      if (!novo) throw new Error('Confira os campos.');
      if (x) Object.assign(x, novo); else { if (sa.pessoas.length >= SA.MAX_PESSOAS) throw new Error(`O limite é de ${SA.MAX_PESSOAS} pessoas.`); sa.pessoas.push(novo); }
      app.salvar();
    } });
}
function pessoasFolha(app, sa, hj) {
  const p = sa.plano, ym = hj.slice(0, 7), n = sa.pessoas.length;
  const item = x => {
    const f = SA.faixaPessoa(x, p, ym, n), tab = x.pcts.length ? SA.confereTabela(x.pcts, f.regime) : null;
    const txt = {
      proxima: () => `Hoje na faixa de ${f.nome}. Muda para ${f.para} em ${mesTxt(f.ym)}${f.pct != null ? `: o contrato prevê ${pctTxt(f.pct, true)}${f.novo ? `, cerca de ${brl(f.novo)} por mês` : ''}.` : '. Veja no contrato o percentual dessa faixa.'}`,
      ultima: () => `Na última faixa (${f.nome}) desde ${mesTxt(f.ym)}. Depois dela não há mais mudança por idade.`,
      semAumento: () => 'Com 60 anos ou mais e 10 anos ou mais de plano, não há aumento por idade (planos de 1999 a 2003).',
      contrato: () => 'Plano de antes de 1999: as faixas seguem o contrato.',
    }[f.situacao]();
    return h('li', { class: 'ct-pessoa pilha j' }, h('div', { class: 'linha' }, h('strong', null, x.apelido), h('span', { class: 'mudo peq' }, `${f.idade} anos`)), h('p', { class: 'peq' }, txt),
      tab && !tab.ok && h('p', { class: 'nota aviso' }, tab.motivos.join(' ') + ' Pergunte à operadora.'),
      h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt txt', onclick: () => editarPessoa(app, x) }, 'Editar'),
        h('button', { type: 'button', class: 'bt txt perigo', onclick: () => { const i = sa.pessoas.indexOf(x); sa.pessoas.splice(i, 1); app.salvar(); toast(`${x.apelido} saiu.`, false, { rotulo: 'Desfazer', fn: () => { E(app).saude.pessoas.splice(i, 0, x); app.salvar(); } }); } }, 'Tirar')));
  };
  return folha('Faixa de idade',
    h('p', { class: 'mudo peq' }, 'O plano pode subir quando alguém muda de faixa de idade, além do reajuste anual. A Gaveta mostra quando muda e, com a tabela do contrato, quanto.'),
    n ? h('ul', { class: 'ct-lista' }, sa.pessoas.map(item)) : h('p', { class: 'mudo' }, 'Nenhuma pessoa incluída.'),
    n < SA.MAX_PESSOAS && h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt', onclick: () => editarPessoa(app) }, icone('somar'), 'Incluir pessoa')),
    explica('Como as faixas funcionam', 'Contratos desde 2004 têm 10 faixas: até 18, 19 a 23, 24 a 28, 29 a 33, 34 a 38, 39 a 43, 44 a 48, 49 a 53, 54 a 58 e 59 anos ou mais. A última custa no máximo 6 vezes a primeira, e as 3 últimas mudanças juntas não passam das 6 primeiras. Depois dos 59 não há mais mudança por idade.',
      'Contratos de 1999 a 2003 têm 7 faixas (até 17, 18 a 29, 30 a 39, 40 a 49, 50 a 59, 60 a 69 e 70 ou mais). Quem tem 60 anos ou mais e 10 anos ou mais de plano não tem aumento por idade. Antes de 1999, vale o contrato.',
      h('p', { class: 'mudo peq' }, 'Fonte: ', linkOficial(SA.LINKS.faixa, 'ANS, reajuste por mudança de faixa etária'), ' (RN 63/2003).')));
}

/* ---------- Reembolsos ---------- */
function novoReembolso(app) {
  const sa = E(app).saude, hj = hoje();
  return janela('Novo pedido de reembolso', h('div', { class: 'pilha' },
    h('p', { class: 'nota' }, 'Não anote doença, exame ou remédio: aqui ficam só o valor, a data e o nome de quem atendeu.'),
    h('div', { class: 'grade' },
      sa.pessoas.length > 0 && campo('Para quem', h('select', { name: 'pessoa' }, h('option', { value: '' }, '—'), sa.pessoas.map(p => h('option', { value: p.id }, p.apelido)))),
      campo('Data do pedido', h('input', { type: 'date', name: 'data', required: true, value: hj }), 'Quando você mandou o pedido com os documentos.'),
      campo('Valor que você pagou', dinheiro('pago', 0, { required: true })),
      campo('Tipo', h('select', { name: 'tipo' }, Object.entries(SA.TIPOS_REEMBOLSO).map(([k, n]) => h('option', { value: k }, n)))),
      campo('Quem atendeu (opcional)', h('input', { name: 'prestador', maxlength: 60, autocomplete: 'off', placeholder: 'Ex.: Clínica São José' }), 'Nome da clínica ou do profissional.'),
      campo('CNPJ ou CPF de quem atendeu (opcional)', h('input', { name: 'doc', maxlength: 18, inputmode: 'numeric', autocomplete: 'off' }), 'Ajuda na declaração do IR. Está no recibo.'),
      campo('Prazo em dias', h('input', { name: 'prazo', inputmode: 'numeric', autocomplete: 'off', value: '30' }), 'O comum é 30 dias. Confira no contrato.'))),
    { ok: 'Guardar pedido', onOk: f => {
      const d = String(f.get('data') || ''), pago = le(f.get('pago')), prazo = leInt(f.get('prazo') || '30', 1, 120);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d > hj) throw new Error('Informe a data do pedido (até hoje).');
      if (!(pago > 0)) throw new Error('Informe o valor que você pagou, como 300,00.');
      if (prazo == null) throw new Error('Informe o prazo em dias, de 1 a 120.');
      const r = SA.normalizaReembolso({ id: crypto.randomUUID(), pessoa: String(f.get('pessoa') || ''), dataPedido: d, pago, tipo: f.get('tipo'), prestador: String(f.get('prestador') || ''), docPrestador: String(f.get('doc') || ''), prazo });
      if (!r) throw new Error('Confira os campos.');
      if (sa.reembolsos.length >= SA.MAX_REEMBOLSOS) throw new Error(`O limite é de ${SA.MAX_REEMBOLSOS} pedidos. Apague os antigos.`);
      sa.reembolsos.push(r); SA.limpa(sa, hj); app.salvar(); toast(`Pedido guardado. O prazo vai até ${dia(SA.prazoFinal(r))}.`);
    } });
}
function receberJanela(app, r) {
  return janela('Recebi o reembolso', h('div', { class: 'pilha' },
    h('div', { class: 'grade' }, campo('Quanto caiu ao todo', dinheiro('valor', r.recebido || r.pago, { required: true }), `Você pagou ${brl(r.pago)}. Se caiu só uma parte, digite a parte.`), campo('Data em que caiu', h('input', { type: 'date', name: 'data', required: true, value: hoje() })))),
    { ok: 'Guardar', onOk: f => { SA.receber(r, le(f.get('valor')) || 0, String(f.get('data') || '')); app.salvar(); toast(r.recebido >= r.pago ? 'Reembolso recebido.' : `Guardado. Faltam ${brl(r.pago - r.recebido)}.`); } });
}
function reembolsosFolha(app, sa, hj) {
  const nome = new Map(sa.pessoas.map(p => [p.id, p.apelido])), lista = sa.reembolsos.slice().reverse();
  const abertos = lista.filter(r => SA.statusReembolso(r, hj) !== 'recebido'), atrasados = abertos.filter(r => SA.statusReembolso(r, hj) === 'atrasado');
  const item = r => {
    const s = SA.statusReembolso(r, hj), fim = SA.prazoFinal(r), faltam = C.diasEntre(hj, fim);
    const txt = { aberto: `Prazo até ${dia(fim)} (${faltam === 0 ? 'hoje' : plural(faltam, 'dia', 'dias')}).`, parcial: `Caiu ${brl(r.recebido)}; faltam ${brl(r.pago - r.recebido)}. Prazo até ${dia(fim)}.`,
      atrasado: `O prazo terminou em ${dia(fim)}${r.recebido ? ` e faltam ${brl(r.pago - r.recebido)}` : ''}. Você pode reclamar no Disque ANS ${SA.DISQUE_ANS}.`, recebido: `Recebido${r.dataRecebido ? ` em ${dia(r.dataRecebido)}` : ''}.` }[s];
    return h('li', { class: 'ct-reemb pilha j', 'data-status': s },
      h('div', { class: 'linha' }, h('strong', null, r.prestador || 'Reembolso'), nome.get(r.pessoa) && h('span', { class: 'mudo peq' }, nome.get(r.pessoa)), h('span', { class: 'empurra num' }, brl(r.pago))),
      h('p', { class: 'mudo peq' }, `Pedido em ${dia(r.dataPedido)} · ${SA.TIPOS_REEMBOLSO[r.tipo].split(' (')[0]}`),
      h('p', { class: 'peq' + (s === 'atrasado' ? ' ct-atrasado' : '') }, h('span', { class: 'chip' + (s === 'atrasado' ? ' atrasada' : s === 'recebido' ? ' paga' : '') }, { aberto: 'Esperando', parcial: 'Parte recebida', atrasado: 'Passou do prazo', recebido: 'Recebido' }[s]), ' ', txt),
      h('div', { class: 'linha' }, s !== 'recebido' && h('button', { type: 'button', class: 'bt', onclick: () => receberJanela(app, r) }, 'Recebi'),
        h('button', { type: 'button', class: 'bt txt perigo', onclick: () => { const i = sa.reembolsos.indexOf(r); sa.reembolsos.splice(i, 1); app.salvar(); toast('Pedido apagado.', false, { rotulo: 'Desfazer', fn: () => { E(app).saude.reembolsos.splice(i, 0, r); app.salvar(); } }); } }, 'Apagar')));
  };
  return folha('Reembolsos',
    h('p', { class: 'frase' }, abertos.length ? `${plural(abertos.length, 'reembolso esperando', 'reembolsos esperando')}${atrasados.length ? `, ${plural(atrasados.length, 'passou', 'passaram')} do prazo` : ''}.` : 'Pagou uma consulta e pediu reembolso? Anote aqui para não esquecer o prazo.'),
    h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt pri', onclick: () => novoReembolso(app) }, icone('somar'), 'Novo pedido')),
    lista.length > 0 && h('ul', { class: 'ct-lista' }, lista.slice(0, 30).map(item)),
    lista.length > 30 && h('p', { class: 'mudo peq' }, `Mostrando os 30 mais recentes de ${lista.length}.`),
    explica('Como o prazo do reembolso funciona', SA.TEXTOS.reembolso, 'Para pedir, vale o recibo ou a nota fiscal: a operadora não pode exigir extrato do banco (ANS, Despacho 9/2026). Os pedidos ficam guardados por 6 anos e ajudam na declaração do IR.',
      h('p', { class: 'mudo peq' }, 'Fonte: ', linkOficial(SA.LINKS.reembolso, 'ANS, reembolso'), '.')));
}

function tetosFolha(app, sa) {
  const anos = Object.keys(SA.TETOS).map(Number);
  const alvo = Math.max(...anos) + 1, inp = h('input', { id: 'ct-teto', inputmode: 'decimal', autocomplete: 'off', value: sa.tetos[alvo] != null ? String(sa.tetos[alvo] / 100).replace('.', ',') : '', placeholder: 'aguardando a ANS', 'aria-label': `Teto de ${alvo}/${alvo + 1}` });
  return explica('Tetos da ANS (planos individuais)',
    h('ul', { class: 'ct-hist' }, anos.map(a => { const t = SA.tetoDe(a, sa.tetos); return h('li', null, `De maio de ${a} a abril de ${a + 1}: ${pctTxt(t.pct)} (`, t.link ? linkOficial(t.link, t.fonte) : t.fonte, ')'); }),
      h('li', null, `De maio de ${alvo} a abril de ${alvo + 1}: ${sa.tetos[alvo] != null ? pctTxt(sa.tetos[alvo] / 100) + ' (digitado por você)' : 'aguardando a ANS'}.`)),
    h('div', { class: 'linha' }, campo(`Teto de ${alvo}/${alvo + 1} (%), quando sair`, inp, 'A ANS costuma anunciar entre maio e junho.'),
      h('button', { type: 'button', class: 'bt', onclick: () => { const v = inp.value.trim() ? lePct(inp.value, -0.0001, 50) : null; if (inp.value.trim() && v == null) return toast('Digite o teto como 4,5.', true); if (v == null) delete sa.tetos[alvo]; else sa.tetos[alvo] = Math.round(v * 100); app.salvar(); toast('Teto guardado.'); } }, 'Guardar')),
    h('p', { class: 'mudo peq' }, 'O teto vale só para planos individuais e familiares contratados depois de 1999 (ou adaptados). ', linkOficial(SA.LINKS.entenda, 'ANS: entenda o reajuste'), '.'));
}

function abaPlano(app) {
  const sa = E(app).saude, hj = hoje();
  const intro = h('p', { class: 'mudo' }, 'Guarde o seu plano de saúde: a Gaveta confere o boleto novo do reajuste anual, calcula a diferença dos meses atrasados, mostra quando alguém muda de faixa de idade e lembra o prazo dos reembolsos.');
  const comum = [
    sa.plano && pessoasFolha(app, sa, hj),
    reembolsosFolha(app, sa, hj),
    sa.plano && tetosFolha(app, sa),
    h('footer', { class: 'pilha j ct-rodape' }, avisoEstimativa(AVISO),
      h('p', { class: 'mudo peq' }, 'A Gaveta não busca nada na operadora: tudo fica no seu aparelho. Fontes: ANS (tetos de 6,06% para maio de 2025 a abril de 2026 e de 5,11% para maio de 2026 a abril de 2027; FAQ do reajuste 2026; ', linkOficial(SA.LINKS.entenda, 'Entenda o reajuste'), '; faixa etária; reembolso), Lei 9.656/1998 e RN 63/2003. Conferido em 31/12/2026.')),
  ];
  if (!sa.plano) return [folha(null, intro, h('div', { class: 'linha' }, h('button', { type: 'button', class: 'bt pri', id: 'ct-cad-plano', onclick: () => editarPlano(app) }, 'Cadastrar o plano'))), ...comum].filter(Boolean);
  const atrasados = sa.reembolsos.filter(r => SA.statusReembolso(r, hj) === 'atrasado').length;
  return [topoPlano(sa, hj), atrasados > 0 && h('p', { class: 'nota aviso' }, `${plural(atrasados, 'reembolso passou', 'reembolsos passaram')} do prazo. Veja em Reembolsos, abaixo.`),
    resumoPlano(app, sa, hj), boletoNovo(app, sa, hj), verDetalhes('ct-plano', 'Ver faixa de idade, reembolsos e tetos da ANS', intro, ...comum)].filter(Boolean);
}
/** Topo da aba Plano: o mês do próximo reajuste anual e a mensalidade de hoje. */
function topoPlano(sa, hj) {
  const p = sa.plano, ym = hj.slice(0, 7), pend = SA.pendente(p, ym), prox = SA.proximoAniv(p, ym), alvo = pend || prox;
  return resumoTela({ rotulo: pend ? 'Reajuste do plano para conferir' : 'Próximo reajuste do plano', valor: alvo ? mesNome(alvo) : MESES[p.aniv - 1], tom: pend ? 'acc' : null,
    frase: `Mensalidade de hoje: ${brl(p.valor)}.${pend ? ' Quando vier o boleto novo, confira abaixo.' : ''}` });
}

/* ---------- Resumo do topo: o fixo por mês ---------- */
const simples = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const PAL_ALUGUEL = ['aluguel', 'locacao', 'imobiliaria'];
const PAL_PLANO = ['plano de saude', 'unimed', 'amil', 'hapvida', 'sulamerica', 'bradesco saude', 'notredame', 'golden cross', 'prevent senior'];
/** Aluguel pago + plano + assinaturas e contas que se repetem (sem contar de novo o aluguel e o plano já cadastrados). Em centavos por mês. */
export function fixoMensal(app) {
  const e = E(app), pagos = e.aluguel.filter(c => c.papel === 'pago'), plano = e.saude.plano?.valor || 0;
  let K = null; try { K = CB.cacador(app.state, CB.hojeLocal()); } catch { K = null; }
  const repete = i => (pagos.length && PAL_ALUGUEL.some(p => simples(i.nome).includes(p))) || (plano && PAL_PLANO.some(p => simples(i.nome).includes(p)));
  const fixas = (K?.itens || []).filter(i => i.tipo !== 'outro' && (!i.pedido || i.cobrouDepois) && !repete(i));
  const aluguel = pagos.reduce((a, c) => a + c.valor, 0), assin = Math.round(fixas.reduce((a, i) => a + i.porAno, 0) / 12);
  return { aluguel, plano, assin, nAssin: fixas.length, recebe: e.aluguel.filter(c => c.papel === 'recebo').reduce((a, c) => a + c.valor, 0), total: aluguel + plano + assin };
}
/** Os próximos reajustes: aluguel (o mais perto primeiro) e plano. [{ quando, texto, pendente }] */
function proximosReajustes(app, hj) {
  const e = E(app), out = [];
  for (const c of e.aluguel) { const S = AL.situacao(c, hj); if (S.alvo) out.push({ quando: S.alvo, pendente: !!S.pendente, texto: S.pendente ? `aluguel (${AL.nomeDe(c)}) para conferir, desde ${dia(S.alvo)}` : `aluguel (${AL.nomeDe(c)}) em ${dia(S.alvo)}` }); }
  const p = e.saude.plano;
  if (p) { const ym = hj.slice(0, 7), pend = SA.pendente(p, ym), prox = SA.proximoAniv(p, ym), alvo = pend || prox; if (alvo) out.push({ quando: alvo + (alvo.length === 7 ? '-01' : ''), pendente: !!pend, texto: pend ? `plano de saúde para conferir (${mesTxt(pend)})` : `plano de saúde em ${mesTxt(prox)}` }); }
  return out.sort((a, b) => b.pendente - a.pendente || a.quando.localeCompare(b.quando)).slice(0, 3);
}
function resumoFixo(app, hj) {
  const f = fixoMensal(app), rj = proximosReajustes(app, hj);
  const partes = [f.aluguel && `aluguel ${brl(f.aluguel)}`, f.plano && `plano de saúde ${brl(f.plano)}`, f.nAssin && `${plural(f.nAssin, 'assinatura ou conta que se repete', 'assinaturas e contas que se repetem')} ${brl(f.assin)}`].filter(Boolean);
  const frase = [partes.length ? `${partes.join(' + ')}.` : 'Cadastre o aluguel ou o plano de saúde, ou importe o extrato para achar as assinaturas.',
    f.recebe ? `Você recebe ${brl(f.recebe)} de aluguel por mês.` : '',
    rj.length ? `Próximos reajustes: ${rj.map(x => x.texto).join('; ')}.` : ''].filter(Boolean).join(' ');
  return resumoTela({ rotulo: 'Fixo por mês', valor: brl(f.total), tom: rj.some(x => x.pendente) ? 'acc' : null, frase });
}

/* ---------- Tela ---------- */
/** Modos que aparecem: Aluguel e Plano seguem as funções escolhidas no perfil; o modo pedido sempre aparece. */
function modosDe(app, pedido) {
  const s = app.state;
  return MODOS.filter(([k]) => k === pedido || (k === 'aluguel' ? aparece(s, 'aluguel') : k === 'plano' ? aparece(s, 'plano') : true));
}
function tela(app, t) {
  const p = app.params || {}, e = E(app), hj = hoje();
  app.state.cobrancas ||= CB.cobVazio();
  const pedido = MODOS.some(([k]) => k === p.modo) ? p.modo : MODOS.some(([k]) => k === p.aba) ? p.aba : '', modos = modosDe(app, pedido);
  const padrao = e.aluguel.length ? 'aluguel' : e.saude.plano ? 'plano' : modos[0][0];
  const modo = pedido || (modos.some(([k]) => k === padrao) ? padrao : modos[0][0]);
  const contrato = modo === 'aluguel' || modo === 'plano';
  const avisar = contrato && h('label', { class: 'ct-caixa ct-avisar' }, h('input', { type: 'checkbox', id: 'ct-avisar', checked: e.prefs.avisar, onchange: ev => { e.prefs.avisar = ev.target.checked; guarda(app); toast(ev.target.checked ? 'Pronto: a Gaveta avisa no celular, conforme os avisos que você ligou.' : 'Pronto: sem avisos no celular desta tela.'); } }),
    h('span', null, 'Avisar no celular: reajuste e fim do contrato de aluguel, aniversário do plano, faixa de idade e prazo do reembolso'));
  const corpo = contrato ? h('div', { class: 'pilha ct', id: 'ct-painel', 'data-modo': modo }, modo === 'plano' ? abaPlano(app) : abaAluguel(app), avisar)
    : h('div', { class: 'pilha cob', id: 'cob-painel', 'data-modo': modo }, (modo === 'banco' ? abaBanco : abaAssinaturas)(app));
  return [cab(t), resumoFixo(app, hj), seletorModos(app, TELA, modos, modo, 'Partes desta tela'), corpo];
}

export const TELAS = { [TELA]: ['Contratos e assinaturas', tela] };
export const FERR = [[TELA, 'Contratos e assinaturas', 'O que sai fixo todo mês: aluguel e plano de saúde com reajuste, retroativo e reembolsos, as assinaturas e as tarifas e juros do banco.']];

/** Visão geral: reajuste do aluguel que chegou, mês do aniversário do plano e reembolso que passou do prazo. */
export function avisos(app) {
  const c = app.state.contratos; if (!c || app.session?.active) return [];
  const hj = hoje(), out = [], ir = modo => () => app.ir(TELA, { modo });
  for (const x of c.aluguel || []) { const s = AL.situacao(x, hj); if (s.pendente) { out.push([`Chegou o reajuste do aluguel (${AL.nomeDe(x)}): confira o percentual e aplique.`, 'Ver o reajuste', ir('aluguel'), 60]); break; } }
  const sa = c.saude;
  if (sa?.plano && SA.pendente(sa.plano, hj.slice(0, 7)) === hj.slice(0, 7)) out.push(['Mês do aniversário do plano de saúde: confira o boleto novo.', 'Conferir', ir('plano'), 65]);
  const at = (sa?.reembolsos || []).find(r => SA.statusReembolso(r, hj) === 'atrasado' && C.diasEntre(SA.prazoFinal(r), hj) <= 60);
  if (at) out.push([`O prazo de um reembolso terminou em ${dia(SA.prazoFinal(at))}.`, 'Ver', ir('plano'), 62]);
  return out.slice(0, 2);
}
export function blocoVisao() { return null; }
