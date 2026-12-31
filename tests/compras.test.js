import test from 'node:test'; import assert from 'node:assert/strict';
import * as C from '../js/compras-calc.js';
import * as W from '../js/desejos-calc.js';
import * as G from '../js/garantias-calc.js';
import { normaliza as normalizaMetas, MAX_METAS } from '../js/metas-calc.js';
import { normalizeState, emptyState } from '../js/state.js';

const est = (o = {}) => ({ ...emptyState(), ...o });
const desejo = (o = {}) => W.normalizaDesejos({ desejos: { list: [{ id: 'd1', name: 'Fone', price: 30000, created: '2026-12-01', wait: 7, ...o }] } }).list[0];

/* ---------- normaliza ---------- */
test('compras-calc.normaliza devolve só { desejos, garantias }', () => {
  const x = C.normaliza({ desejos: { list: 'lixo' }, garantias: 5, goals: { list: [] }, outra: 1 });
  assert.deepEqual(Object.keys(x).sort(), ['desejos', 'garantias']);
  assert.deepEqual(x.desejos, W.desejosVazio()); assert.deepEqual(x.garantias, G.garantiasVazio());
  assert.deepEqual(C.normaliza(null), { desejos: W.desejosVazio(), garantias: G.garantiasVazio() });
  assert.deepEqual(emptyState().desejos, W.desejosVazio()); assert.deepEqual(emptyState().garantias, G.garantiasVazio());
});
test('desejos: lixo, preço ≤ 0, data inválida, link sem https, wait inválido, limites', () => {
  const l = W.normalizaDesejos({ desejos: { list: [
    { name: 'A', price: 0, created: '2026-12-01' }, { name: 'B', price: -5, created: '2026-12-01' }, { name: 'C', price: 100, created: '2026-02-30' }, { name: '', price: 100, created: '2026-12-01' },
    { id: 'ok', name: '  TV  ', price: 250000, created: '2026-12-01', wait: 5, link: 'http://loja.com/tv', status: 'hack', precos: [{ date: '2026-12-02', value: 240000 }, { date: 'x', value: 1 }, { date: '2026-12-01', value: 0 }] },
    { id: 'ok', name: 'Dup', price: 1, created: '2026-12-01' }, 7, null,
    { id: 'l2', name: 'Bike', price: 100000, created: '2026-12-01', wait: 30, link: 'https://loja.com.br/bike?x=1', bf: 'sim', alvo: -1 },
    { id: 'j', name: 'Javascript', price: 1, created: '2026-12-01', link: 'javascript:alert(1)' }] } }).list;
  assert.deepEqual(l.map(d => d.id), ['ok', 'l2', 'j']);
  const tv = l[0];
  assert.equal(tv.name, 'TV'); assert.equal(tv.wait, 7); assert.equal(tv.until, '2026-12-08'); assert.equal(tv.link, ''); assert.equal(tv.status, 'esperando');
  assert.deepEqual(tv.precos.map(p => p.value), [240000]);
  assert.equal(l[1].link, 'https://loja.com.br/bike?x=1'); assert.equal(l[1].bf, false); assert.equal(l[1].alvo, 0); assert.equal(l[1].until, '2026-12-31');
  assert.equal(l[2].link, '');
  const muitos = W.normalizaDesejos({ desejos: { list: Array.from({ length: 200 }, (_, i) => ({ name: 'x' + i, price: 100, created: '2026-12-01', precos: Array.from({ length: 60 }, (_, k) => ({ date: W.hojeLocal(new Date(Date.UTC(2026, 0, 1 + k, 12))), value: 100 + k })) })) } }).list;
  assert.equal(muitos.length, W.MAX_DESEJOS); assert.equal(muitos[0].precos.length, W.MAX_PRECOS); assert.equal(muitos[0].precos.at(-1).value, 159);
  const c = W.normalizaDesejos({ desejos: { cfg: { horasSemana: 0.5, deslocamento: 999, rendaManual: -3, aviso: 0 } } }).cfg;
  assert.deepEqual(c, { horasSemana: 0, deslocamento: 0, rendaManual: 0, aviso: true });
  assert.deepEqual(W.normalizaDesejos({ desejos: { cfg: { horasSemana: 80, deslocamento: 300, rendaManual: 500000, aviso: false } } }).cfg, { horasSemana: 80, deslocamento: 300, rendaManual: 500000, aviso: false });
});
test('o estado completo guarda desejos e garantias (cópia restaurada passa pelo normaliza)', () => {
  const s = normalizeState({ ...emptyState(), desejos: { list: [{ id: 'a', name: 'Fone', price: 100, created: '2026-12-01' }] }, garantias: { itens: [{ id: 'g', nome: 'TV', compra: '2026-12-01', fotos: [{ id: 'f' }] }] } });
  assert.equal(s.desejos.list[0].name, 'Fone'); assert.equal(s.garantias.itens[0].nome, 'TV'); assert.ok(!('fotos' in s.garantias.itens[0]));
});

/* ---------- Horas de trabalho ---------- */
test('horas por semana: jornada da lei pelo divisor da CLT, ou a informada', () => {
  assert.equal(W.horasSemana({}, '2026-12-31'), 44);
  assert.equal(W.horasSemana({}, '2027-01-01'), 42);
  assert.equal(W.horasSemana({}, '2027-12-16'), 40);
  assert.equal(W.horasSemana({ horasSemana: 30 }, '2027-01-01'), 30);
  assert.ok(Math.abs(W.horasMes({ horasSemana: 44 }, '2026-12-31') - 190.667) < 0.01);
  assert.ok(Math.abs(W.horasMes({ horasSemana: 40, deslocamento: 60 }) - (45 * 52 / 12)) < 1e-9);
  assert.ok(Math.abs(W.horasMes({ horasSemana: 1 }) - 52 / 12) < 1e-9);
  assert.ok(Math.abs(W.horasMes({ horasSemana: 80 }) - 80 * 52 / 12) < 1e-9);
});
test('horas do desejo: sem renda é null; arredonda 1 casa; dias acima de 8 h', () => {
  assert.equal(W.horasDeTrabalho(10000, null), null);
  assert.equal(W.horasDeTrabalho(10000, { valor: 0 }), null);
  // 4.000,00 ÷ (40 × 52 ÷ 12 = 173,33 h) = 23,08/h → 300,00 = 13,0 h = 1,6 dia
  const x = W.horasDeTrabalho(30000, { valor: 400000 }, { horasSemana: 40 });
  assert.equal(x.horas, 13); assert.equal(x.dias, 1.6); assert.equal(x.valorHora, 2308);
  const y = W.horasDeTrabalho(5000, 400000, { horasSemana: 40 }); assert.equal(y.horas, 2.2); assert.equal(y.dias, 0);
  const z = W.horasDeTrabalho(30000, 400000, { horasSemana: 40, deslocamento: 60 }); assert.ok(z.horas > x.horas);
});
test('renda: informada > salário dos automáticos > receitas > CLT', () => {
  const regra = { id: 'sal', desc: 'Salário', amount: 350000, cat: '_receita', account: 'Conta', freq: 'mensal', day: 5, start: '2026-01-05' };
  const base = { recur: { rules: [regra], done: [], lotes: [] }, clt: { salario: 500000 } };
  assert.deepEqual(W.rendaMensal({ ...base, desejos: { cfg: { rendaManual: 600000 } } }, { hoje: '2026-12-31', receitas: 1 }), { valor: 600000, origem: 'informada' });
  assert.deepEqual(W.rendaMensal({ ...base, desejos: { cfg: {} } }, { hoje: '2026-12-31', receitas: 1 }), { valor: 350000, origem: 'automaticos' });
  assert.deepEqual(W.rendaMensal({ clt: { salario: 500000 } }, { hoje: '2026-12-31', receitas: 420000 }), { valor: 420000, origem: 'receitas' });
  const clt = W.rendaMensal({ clt: { salario: 500000 } }, { hoje: '2026-12-31' }); assert.equal(clt.origem, 'clt'); assert.ok(clt.valor > 0 && clt.valor < 500000);
  assert.equal(W.rendaMensal({}, { hoje: '2026-12-31' }), null);
});
test('espera sugerida nas fronteiras: 8 h = 24 h; 1 semana exata = 7 dias; acima = 30', () => {
  const cfg = { horasSemana: 40 };
  assert.equal(W.sugereEspera(null, cfg), 7);
  assert.equal(W.sugereEspera(8, cfg), 1); assert.equal(W.sugereEspera(8.1, cfg), 7);
  assert.equal(W.sugereEspera(40, cfg), 7); assert.equal(W.sugereEspera(40.1, cfg), 30);
  assert.equal(W.sugereEspera({ horas: 44 }, {}, '2026-12-31'), 7); assert.equal(W.sugereEspera({ horas: 43 }, {}, '2027-01-02'), 30);
});
test('fim da espera em fevereiro, ano bissexto e virada do ano', () => {
  assert.equal(W.novoDesejo({ name: 'A', price: 100, wait: 30 }, '2027-01-31').until, '2027-03-02');
  assert.equal(W.novoDesejo({ name: 'A', price: 100, wait: 1 }, '2028-02-28').until, '2028-02-29');
  assert.equal(W.novoDesejo({ name: 'A', price: 100, wait: 3 }, '2026-12-30').until, '2027-01-02');
  assert.equal(W.novoDesejo({ name: 'A', price: 100, wait: 9 }, '2026-12-30').wait, 7);
  assert.throws(() => W.novoDesejo({ name: '', price: 100 }), /Diga/); assert.throws(() => W.novoDesejo({ name: 'A', price: 0 }), /preço/);
  assert.throws(() => W.novoDesejo({ name: 'A', price: 1, link: 'http://x.com' }), /https/);
  const d = desejo(); W.trocaEspera(d, 14); assert.equal(d.until, '2026-12-15'); assert.throws(() => W.trocaEspera(d, 2));
});
test('situação: esperando, decidir, juntando, pronto e meta apagada', () => {
  const s = est(), d = desejo(); s.desejos.list.push(d);
  const e = W.situacao(s, d, '2026-12-04'); assert.equal(e.st, 'esperando'); assert.equal(e.faltam, 4); assert.ok(Math.abs(e.pct - 3 / 7 * 100) < 1e-9);
  assert.equal(W.situacao(s, d, '2026-12-08').st, 'decidir');
  const r = W.decide(s, d, 'juntar', '2026-12-08'); assert.equal(d.status, 'juntando'); assert.ok(r.metaId);
  const m = s.goals.list.find(x => x.id === d.goalId); assert.equal(m.name, 'Fone'); assert.equal(m.target, 30000);
  assert.deepEqual(normalizaMetas({ goals: s.goals }).goals.list.find(x => x.id === m.id), m, 'cofrinho passa pela validação das metas');
  assert.equal(W.situacao(s, d, '2026-12-09').st, 'juntando');
  m.deposits.push({ id: 'x', date: '2026-12-20', value: 30000 }); assert.equal(W.situacao(s, d, '2026-12-21').st, 'pronto');
  s.goals.list.splice(s.goals.list.indexOf(m), 1); const ap = W.situacao(s, d, '2026-12-21'); assert.equal(ap.st, 'decidir'); assert.ok(ap.metaApagada);
});
test('"Vou juntar" com metas cheias: mensagem e nada criado; metas antigas intactas', () => {
  const s = est(); s.goals.list = Array.from({ length: MAX_METAS }, (_, i) => ({ id: 'm' + i, name: 'M' + i, target: 100, due: '', created: '2026-01-01', upd: '', deposits: [] }));
  const antes = JSON.stringify(s.goals), d = desejo(); s.desejos.list.push(d);
  assert.throws(() => W.decide(s, d, 'juntar', '2026-12-08'), /máximo/);
  assert.equal(JSON.stringify(s.goals), antes); assert.equal(d.status, 'esperando'); assert.equal(d.goalId, '');
});
test('decidir e desfazer: não quero, tenho o dinheiro, juntar', () => {
  const s = est(), d = desejo(); s.desejos.list.push(d);
  let r = W.decide(s, d, 'nao', '2026-12-08'); assert.equal(d.status, 'desistiu'); assert.equal(d.decided, '2026-12-08');
  assert.equal(W.ficouComVoce(s.desejos.list, 2026), 30000); assert.equal(W.ficouComVoce(s.desejos.list, 2027), 0);
  W.desfaz(s, d, r); assert.equal(d.status, 'esperando'); assert.equal(d.decided, '');
  r = W.decide(s, d, 'tenho', '2026-12-08'); assert.equal(d.status, 'comprado'); W.desfaz(s, d, r);
  r = W.decide(s, d, 'juntar', '2026-12-08'); assert.equal(s.goals.list.length, 1); W.desfaz(s, d, r); assert.equal(s.goals.list.length, 0); assert.equal(d.status, 'esperando'); assert.equal(d.goalId, '');
  assert.throws(() => W.decide(s, d, 'talvez'));
  // a fila na tela: decidir primeiro; decididos só no filtro deles
  const e = desejo({ id: 'd2', name: 'Livro', created: '2026-12-20' }); s.desejos.list.push(e);
  assert.deepEqual(W.lista(s, { hoje: '2026-12-10' }).map(x => x.d.id), ['d1', 'd2']);
  W.decide(s, d, 'nao', '2026-12-10');
  assert.deepEqual(W.lista(s, { hoje: '2026-12-10' }).map(x => x.d.id), ['d2']); assert.deepEqual(W.lista(s, { filtro: 'decididos', hoje: '2026-12-10' }).map(x => x.d.id), ['d1']);
});
test('preço anotado substitui o do mesmo dia e loja; histórico e preço-alvo', () => {
  const d = desejo({ alvo: 25000 });
  assert.deepEqual(W.historico(d).n, 0); assert.equal(W.historico(d).bateuAlvo, false);
  W.anotaPreco(d, { date: '2026-12-02', value: 32000, loja: 'Loja A' }); W.anotaPreco(d, { date: '2026-12-02', value: 31000, loja: 'loja a' }); W.anotaPreco(d, { date: '2026-12-05', value: 24900, loja: 'B' });
  assert.equal(d.precos.length, 2); assert.equal(W.precoAtual(d), 24900);
  const H = W.historico(d); assert.equal(H.menor, 24900); assert.equal(H.maior, 31000); assert.equal(H.variacao, -19.7); assert.equal(H.bateuAlvo, true);
  assert.throws(() => W.anotaPreco(d, { date: 'x', value: 1 })); assert.throws(() => W.anotaPreco(d, { date: '2026-12-06', value: 0 }));
});

/* ---------- Black Friday ---------- */
test('Black Friday: 27/11/2026 e 26/11/2027; próxima a partir de hoje', () => {
  assert.equal(W.blackFriday(2026), '2026-11-27'); assert.equal(W.blackFriday(2027), '2027-11-26'); assert.equal(W.blackFriday(2028), '2028-11-24');
  assert.equal(W.proximaBlackFriday('2026-12-31'), '2027-11-26'); assert.equal(W.proximaBlackFriday('2027-11-29'), '2027-11-26'); assert.equal(W.proximaBlackFriday('2027-12-01'), '2028-11-24');
});
test('Black Friday: sem preços, um preço, desconto real e preço subindo antes (alerta)', () => {
  const vazio = W.analiseBF(desejo({ bf: true }), 2027); assert.equal(vazio.ref, 0); assert.equal(vazio.desconto, null); assert.equal(vazio.alerta, false); assert.equal(vazio.avisoEm, '2027-10-12');
  const um = desejo({ bf: true, precos: [{ date: '2027-10-01', value: 100000 }] }); const a1 = W.analiseBF(um, 2027); assert.equal(a1.ref, 100000); assert.equal(a1.semana, 0); assert.equal(a1.desconto, null);
  const bom = desejo({ bf: true, precos: [{ date: '2027-10-01', value: 100000 }, { date: '2027-10-20', value: 100000 }, { date: '2027-11-26', value: 80000 }] });
  const b = W.analiseBF(bom, 2027); assert.equal(b.desconto, 20); assert.equal(b.alerta, false);
  const falso = desejo({ bf: true, precos: [{ date: '2027-10-01', value: 90000 }, { date: '2027-10-20', value: 100000 }, { date: '2027-11-20', value: 120000 }, { date: '2027-11-26', value: 95000 }] });
  const f = W.analiseBF(falso, 2027); assert.equal(f.ref, 95000); assert.equal(f.desconto, 0); assert.equal(f.alerta, true);
});

/* ---------- Avisos dos desejos ---------- */
test('lembretes de desejo: genéricos, ligam/desligam, decidido sai, Black Friday só com item marcado', () => {
  const s = est(), d = desejo({ name: 'Segredo caro', until: '2026-12-08' }); s.desejos.list.push(d, desejo({ id: 'd2', until: '2026-12-08' }));
  let l = W.lembretes(s, '2026-12-01', '2026-12-31');
  assert.equal(l.length, 1); assert.equal(l[0].data, '2026-12-08'); assert.equal(l[0].tipo, 'desejo'); assert.ok(!/Segredo|300/.test(l[0].texto)); assert.match(l[0].texto, /2 desejos/);
  d.status = 'desistiu'; s.desejos.list[1].status = 'comprado'; assert.equal(W.lembretes(s, '2026-12-01', '2026-12-31').length, 0);
  d.status = 'esperando'; s.desejos.cfg.aviso = false; assert.equal(W.lembretes(s, '2026-12-01', '2026-12-31').length, 0); s.desejos.cfg.aviso = true;
  assert.equal(W.lembretes(s, '2027-10-01', '2027-11-30').length, 0);
  d.bf = true; l = W.lembretes(s, '2027-10-01', '2027-11-30'); assert.deepEqual(l.map(x => x.data), ['2027-10-12', '2027-11-26']);
  assert.ok(C.lembretes(s, '2026-12-01', '2026-12-31').every(x => x.tela === 'compras'));
});

/* ---------- Garantias ---------- */
const gi = (o = {}) => G.normalizaGarantias({ garantias: { itens: [{ id: 'g1', nome: 'Geladeira', loja: 'Loja X', compra: '2026-03-10', valor: 300000, fabMeses: 12, ...o }] } }).itens[0];
test('garantias.normaliza: ids inválidos, excessos, datas e sem fotos', () => {
  const x = G.normalizaGarantias({ garantias: { prefs: { avisar: 0 }, itens: [
    { id: 'a b<', nome: 'TV', compra: '2026-01-10', entrega: '2026-01-05', fabMeses: 999, canal: 'x', duravel: 'nao', estMeses: 0, estTipo: 'complementar', fotos: [1], ocorrencias: [{ entregue: '2025-01-01' }, { defeito: '2026-05-01', entregue: '2026-05-02', devolvido: '2026-04-01', protocolo: 'P1' }] },
    { nome: '', compra: '2026-01-10' }, { nome: 'Sem data', compra: '2026-13-01' }, { id: 'ok', nome: 'Dup', compra: '2026-01-01' }, { id: 'ok', nome: 'Dup2', compra: '2026-01-01' }] } });
  assert.equal(x.prefs.avisar, true); assert.equal(x.itens.length, 2);
  const t = x.itens[0]; assert.notEqual(t.id, 'a b<'); assert.equal(t.entrega, '2026-01-10'); assert.equal(t.fabMeses, 0); assert.equal(t.canal, 'loja'); assert.equal(t.duravel, true); assert.equal(t.estTipo, 'estendida');
  assert.ok(!('fotos' in t)); assert.equal(t.ocorrencias.length, 1); assert.equal(t.ocorrencias[0].devolvido, ''); assert.equal(t.ocorrencias[0].protocolo, 'P1');
  assert.equal(G.normalizaGarantias({ garantias: { itens: Array.from({ length: 250 }, (_, i) => ({ nome: 'x' + i, compra: '2026-01-01' })) } }).itens.length, G.MAX_ITENS);
  assert.throws(() => G.novoItem({ nome: '', compra: '2026-01-01' }), /Diga/); assert.throws(() => G.novoItem({ nome: 'A', compra: '' }), /data/);
});
test('linha do tempo: fabricante de 12 meses e a legal de 90 dias somada depois', () => {
  const t = G.linhaDoTempo(gi(), '2026-12-31');
  assert.equal(t.arrependimento, null);
  assert.equal(t.fabricante.ate, '2027-03-10'); assert.equal(t.legal.de, '2027-03-10'); assert.equal(t.legal.ate, '2027-06-08'); assert.equal(t.fim, '2027-06-08');
  assert.equal(t.fase, 'fabricante'); assert.equal(t.faltam, 159);
  assert.equal(G.linhaDoTempo(gi(), '2027-04-01').fase, 'legal'); assert.equal(G.linhaDoTempo(gi(), '2027-06-09').fase, 'vencida');
});
test('meses a partir de 31/01 e de 29/02 (conservador: último dia do mês)', () => {
  assert.equal(G.linhaDoTempo(gi({ compra: '2027-01-31', fabMeses: 1 })).fabricante.ate, '2027-02-28');
  assert.equal(G.linhaDoTempo(gi({ compra: '2028-01-31', fabMeses: 1 })).fabricante.ate, '2028-02-29');
  assert.equal(G.linhaDoTempo(gi({ compra: '2028-02-29', fabMeses: 12 })).fabricante.ate, '2029-02-28');
  assert.equal(G.linhaDoTempo(gi({ compra: '2028-02-29', fabMeses: 3 })).fabricante.ate, '2028-05-29');
});
test('entrega diferente da compra, fabricante "não sei" (só a legal), durável e não durável', () => {
  const t = G.linhaDoTempo(gi({ compra: '2026-12-01', entrega: '2026-12-05', fabMeses: 0 }));
  assert.equal(t.fabricante, null); assert.equal(t.legal.de, '2026-12-05'); assert.equal(t.legal.ate, '2027-03-05');
  assert.equal(G.linhaDoTempo(gi({ compra: '2026-12-01', fabMeses: 0, duravel: false })).legal.ate, '2026-12-31');
});
test('arrependimento: só fora da loja, conta do recebimento, até o 6º dia', () => {
  const t = G.linhaDoTempo(gi({ canal: 'distancia', compra: '2026-12-20', entrega: '2026-12-23' }), '2026-12-24');
  assert.equal(t.arrependimento.ate, '2026-12-29'); assert.equal(t.fase, 'arrependimento');
  assert.equal(G.linhaDoTempo(gi({ compra: '2026-12-20' }), '2026-12-21').arrependimento, null);
});
test('prazo que cai no fim de semana ou feriado: mostra o dia útil anterior como seguro', () => {
  // 90 dias da entrega 2027-01-01 (sem fabricante) = 2027-04-01 (quinta, dia útil)
  assert.equal(G.linhaDoTempo(gi({ compra: '2027-01-01', fabMeses: 0 })).legal.fds, null);
  // entrega 2027-01-04 + 90 = 2027-04-04 (domingo) → sexta 02/04
  const t = G.linhaDoTempo(gi({ compra: '2027-01-04', fabMeses: 0 }));
  assert.equal(t.legal.ate, '2027-04-04'); assert.equal(t.legal.fds.motivo, 'domingo'); assert.equal(t.legal.fds.seguro, '2027-04-02');
  // Sexta-feira Santa de 2027 (26/03) → quinta 25/03
  assert.deepEqual(G.fimDeSemana('2027-03-26'), { motivo: 'feriado (Sexta-feira Santa)', seguro: '2027-03-25' });
  // arrependimento que acaba num sábado: recebido em 2027-01-03 (domingo) + 6 = 2027-01-09 (sábado) → sexta 08/01
  const a = G.linhaDoTempo(gi({ canal: 'distancia', compra: '2027-01-03' })).arrependimento;
  assert.equal(a.ate, '2027-01-09'); assert.equal(a.fds.motivo, 'sábado'); assert.equal(a.fds.seguro, '2027-01-08');
  // feriado: 2027-11-15 (segunda, Proclamação da República)
  const f = G.fimDeSemana('2027-11-15'); assert.match(f.motivo, /feriado/); assert.equal(f.seguro, '2027-11-12');
  // conserto: entregue 2027-01-06 + 30 = 2027-02-05 (sexta) → dia útil
  assert.equal(G.conserto({ entregue: '2027-01-06' }, '2027-01-10').fds, null);
  assert.equal(G.conserto({ entregue: '2027-01-07' }, '2027-01-10').fds.motivo, 'sábado');
});
test('estendida começa depois do fabricante; complementação começa junto; prazo para desistir', () => {
  const e = G.linhaDoTempo(gi({ estMeses: 12, estContrato: '2026-03-10' }));
  assert.equal(e.estendida.de, '2027-03-10'); assert.equal(e.estendida.ate, '2028-03-10'); assert.equal(e.estendida.desistirAte, '2026-03-17'); assert.equal(e.fim, '2028-03-10');
  const c = G.linhaDoTempo(gi({ estMeses: 24, estTipo: 'complementar' }));
  assert.equal(c.estendida.de, '2026-03-10'); assert.equal(c.estendida.ate, '2028-03-10'); assert.equal(c.estendida.desistirAte, '');
});
test('reclamação com protocolo para o prazo legal; sem protocolo não; conserto acima de 30 dias', () => {
  const base = { compra: '2026-01-10', fabMeses: 0 }; // legal até 2026-04-10
  const aberta = gi({ ...base, ocorrencias: [{ id: 'o1', defeito: '2026-04-01', entregue: '2026-04-01', protocolo: 'OS-1' }] });
  const t = G.linhaDoTempo(aberta, '2026-04-20'); assert.equal(t.legal.parado, '2026-04-01'); assert.equal(t.legal.ate, '2026-04-29'); assert.equal(t.fase, 'legal');
  const resp = gi({ ...base, ocorrencias: [{ id: 'o1', entregue: '2026-04-01', protocolo: 'OS-1', resposta: '2026-04-11' }] });
  const r = G.linhaDoTempo(resp, '2026-05-01'); assert.equal(r.legal.parado, null); assert.equal(r.legal.pausaDias, 10); assert.equal(r.legal.ate, '2026-04-20');
  const sem = gi({ ...base, ocorrencias: [{ id: 'o1', entregue: '2026-04-01' }] }); assert.equal(G.linhaDoTempo(sem, '2026-04-20').legal.ate, '2026-04-10');
  const c = G.conserto(aberta.ocorrencias[0], '2026-05-05'); assert.equal(c.dias, 34); assert.equal(c.limite, '2026-05-01'); assert.equal(c.passou, true); assert.equal(c.aberto, true);
  const ok = G.conserto({ entregue: '2026-04-01', devolvido: '2026-04-20' }, '2026-06-01'); assert.equal(ok.passou, false); assert.equal(ok.dias, 19);
  const dois = gi({ ...base, ocorrencias: [{ id: 'a', entregue: '2026-02-01', devolvido: '2026-02-21' }, { id: 'b', entregue: '2026-03-01', devolvido: '2026-03-16' }] });
  assert.equal(G.diasEmConserto(dois, '2026-06-01'), 35); assert.equal(G.aberta(dois), null);
});
test('texto pronto: só produto, loja, datas, nota e protocolo; link oficial fixo', () => {
  const it = gi({ nota: '12345', canal: 'distancia', compra: '2026-12-20', entrega: '2026-12-23', ocorrencias: [{ id: 'o', defeito: '2026-12-24', entregue: '2026-12-24', protocolo: 'OS-9' }] });
  const a = G.textoPronto(it, 'arrependimento', { hoje: '2026-12-24' });
  assert.match(a, /Geladeira na Loja X em 20\/12\/2026 \(nota fiscal nº 12345\)/); assert.match(a, /recebi o produto em 23\/12\/2026/); assert.match(a, /art\. 49/); assert.match(a, /Decreto 7\.962/);
  const c = G.textoPronto(it, 'conserto', { hoje: '2027-02-01', pedido: 'devolucao' });
  assert.match(c, /protocolo OS-9/); assert.match(c, /terminou em 23\/01\/2027/); assert.match(c, /devolução do valor pago/);
  const d = G.textoPronto(gi(), 'defeito', { hoje: '2026-12-31' }); assert.match(d, /do fabricante, até 10\/03\/2027/);
  assert.match(G.textoPronto(gi({ canal: 'distancia', compra: '2026-12-30' }), 'defeito', { hoje: '2026-12-31' }), /do fabricante, até 30\/12\/2027/, 'no prazo de arrependimento, ainda cita a do fabricante');
  assert.match(G.textoPronto(gi(), 'defeito', { hoje: '2027-04-01' }), /legal, até 08\/06\/2027/);
  for (const t of [a, c, d]) assert.ok(!/CPF|endereço|você tem direito/i.test(t));
  assert.equal(G.LINKS.consumidor[0], 'https://www.consumidor.gov.br/');
  for (const p of Object.values(G.PRAZOS)) assert.equal(p.data, '2026-12-31');
});
test('lembretes de garantia: arrependimento, garantia acabando, conserto 25º e 31º dia, estendida; discreto; desligado', () => {
  const s = est({ garantias: { itens: [
    gi({ id: 'a', canal: 'distancia', compra: '2026-12-20', fabMeses: 0, duravel: false }),
    gi({ id: 'b', compra: '2026-01-10', fabMeses: 0, ocorrencias: [{ id: 'o', entregue: '2026-12-01', protocolo: 'X' }] }),
    gi({ id: 'c', compra: '2026-12-01', fabMeses: 12, estMeses: 12, estContrato: '2026-12-21' }),
    gi({ id: 'z', compra: '2026-12-20', canal: 'distancia', arquivado: true })], prefs: { avisar: true } } });
  const l = G.lembretes(s, '2026-12-01', '2027-01-31', { hoje: '2026-12-21' });
  const tags = l.map(x => x.tag).join(' ');
  assert.match(tags, /garantia-arr-a/); assert.match(tags, /garantia-c25-o/); assert.match(tags, /garantia-c31-o/); assert.match(tags, /garantia-est-c/); assert.match(tags, /garantia-fim-a/);
  assert.ok(!/garantia-\w+-z/.test(tags), 'arquivada não avisa');
  assert.equal(l.find(x => x.tag === 'garantia-arr-a').data, '2026-12-24');
  assert.equal(l.find(x => x.tag === 'garantia-c25-o').data, '2026-12-26'); assert.equal(l.find(x => x.tag === 'garantia-c31-o').data, '2027-01-01');
  assert.equal(l.find(x => x.tag === 'garantia-est-c').data, '2026-12-27');
  assert.ok(l.every(x => x.tipo === 'garantia'));
  assert.ok(G.lembretes(s, '2026-12-01', '2027-01-31', { discreto: true, hoje: '2026-12-21' }).every(x => !/Geladeira/.test(x.texto)));
  assert.equal(new Set(l.map(x => x.data)).size, l.length, 'no máximo um por dia');
  s.garantias.prefs.avisar = false; assert.equal(G.lembretes(s, '2026-12-01', '2027-01-31').length, 0);
});
