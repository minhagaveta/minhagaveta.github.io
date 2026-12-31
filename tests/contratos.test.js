import test from 'node:test'; import assert from 'node:assert/strict';
import * as C from '../js/contratos-calc.js';
import * as A from '../js/aluguel-calc.js';
import * as S from '../js/saude-calc.js';
import * as R from '../js/recorrentes-calc.js';

const meses = (de, n, v) => Array.from({ length: n }, (_, i) => ({ ym: C.somaMes(de, i), valor: v }));
const contrato = (o = {}) => A.novoContrato({ papel: 'pago', valor: 200000, inicio: '2026-01-10', meses: 30, indice: 'igpm', ...o });

test('datas do contrato: aniversário em 29/02 e em 31/01, fim do prazo', () => {
  assert.equal(C.noAno('2024-02-29', 2025), '2025-02-28'); assert.equal(C.noAno('2024-02-29', 2028), '2028-02-29');
  assert.equal(C.noAno('2026-01-31', 2027), '2027-01-31');
  assert.deepEqual(C.aniversarios('2024-02-29', '2026-03-01'), { ultimo: '2026-02-28', proximo: '2027-02-28' });
  assert.deepEqual(C.aniversarios('2026-01-10', '2026-06-01'), { ultimo: '', proximo: '2027-01-10' });
  assert.equal(A.fimContrato(contrato()), '2028-07-10');
  assert.equal(C.somaMesesData('2026-01-31', 1), '2026-02-28');
  assert.deepEqual(C.janela12('2027-01-10'), { de: '2026-01', ate: '2026-12' });
});

test('12 meses de +0,50% dão 6,17% e R$ 2.123,36; negativo mantém ou aplica', () => {
  const r = C.pct12(meses('2026-01', 12, 0.5), '2027-01-10');
  assert.equal(r.exato, true); assert.equal(C.fmtPct(r.pct), '6,17%');
  assert.equal(C.novoValor(200000, r.pct), 212336);
  const n = C.pct12(meses('2026-01', 12, -0.1), '2027-01-10');
  assert.equal(C.fmtPct(n.pct), '−1,19%');
  assert.equal(C.novoValor(200000, n.pct, 'manter'), 200000); assert.equal(C.novoValor(200000, n.pct, 'aplicar'), 197613);
  assert.equal(A.valorReajustado(contrato({ negativo: 'aplicar' }), n.pct), 197613);
});

test('com 11 meses divulgados não estima; a prévia usa os 12 últimos', () => {
  assert.equal(C.pct12(meses('2026-01', 11, 0.5), '2027-01-10'), null);
  assert.equal(C.pct12([...meses('2025-01', 11, 0.4)], '2026-01-10'), null);
  const p = C.pct12(meses('2025-12', 12, 0.5), '2027-01-10', { previa: true });
  assert.equal(p.exato, false); assert.equal(p.de, '2025-12'); assert.equal(p.ate, '2026-11');
  assert.equal(C.pct12([{ ym: '2026-01', valor: 'x' }, null, { ym: 'lixo', valor: 1 }], '2027-01-10', { previa: true }), null, 'resposta estranha');
});

test('percentual digitado (IVAR) e índice sem série', () => {
  const c = contrato({ indice: 'ivar' });
  assert.equal(A.percentual(c, '2027-01-10', meses('2026-01', 12, 1)), null, 'IVAR não usa série');
  c.pctDigitado = 3.2; c.pctAniv = '2027-01-10';
  const r = A.percentual(c, '2027-01-10', null); assert.equal(r.pct, 3.2); assert.equal(r.digitado, true);
  assert.equal(A.percentual(c, '2028-01-10', null), null, 'o digitado é só daquele aniversário');
});

test('multa proporcional, dispensa e fim do prazo', () => {
  const c = contrato();
  const m = A.multaSaida(c, '2027-01-10');
  assert.equal(m.situacao, 'prazo'); assert.equal(m.diasFaltam, 547); assert.equal(m.diasTotal, 912);
  assert.equal(m.multa, 359868); assert.equal(m.porMeses, 360000); assert.equal(m.mesesFaltam, 18);
  assert.equal(A.multaSaida(c, '2027-01-10', { transferencia: true, avisoDias: 30 }).multa, 0);
  assert.equal(A.multaSaida(c, '2027-01-10', { transferencia: true, avisoDias: 30 }).situacao, 'dispensa');
  assert.equal(A.multaSaida(c, '2027-01-10', { transferencia: true, avisoDias: 29 }).multa, 359868);
  const d = A.multaSaida(c, '2028-08-01', { avisoDias: 30 }); assert.equal(d.situacao, 'indeterminado'); assert.equal(d.multa, 0); assert.equal(d.semAviso, 0);
  assert.equal(A.multaSaida(c, '2028-08-01').semAviso, 200000, 'sem aviso, 1 aluguel');
  assert.equal(A.multaSaida(contrato({ multa: 0 }), '2027-01-10').situacao, 'semNumero');
});

test('garantia: caução até 3 aluguéis, só uma modalidade, devolução estimada', () => {
  assert.equal(A.garantia(contrato({ garantias: ['caucao'], caucao: 600000 }), '2027-01-10').acima, false);
  const g = A.garantia(contrato({ garantias: ['caucao'], caucao: 600001 }), '2027-01-10'); assert.equal(g.acima, true); assert.match(g.avisos[0], /3 aluguéis/);
  const d = A.garantia(contrato({ garantias: ['caucao', 'fiador'], caucao: 600000, caucaoData: '2026-01-10' }), '2027-01-10', 6);
  assert.match(d.avisos[0], /só uma garantia/); assert.equal(d.devolucao, 636000);
});

test('reajuste: aplicar, bloqueio de 1 ano (Lei 10.192) e desfazer', () => {
  const c = contrato();
  assert.equal(A.situacao(c, '2026-12-31').pendente, ''); assert.equal(A.situacao(c, '2026-12-31').proximo, '2027-01-10');
  const s = A.situacao(c, '2027-01-15'); assert.equal(s.pendente, '2027-01-10');
  assert.throws(() => A.aplicar(c, { aniv: '2026-06-10', pct: 5 }), /Lei 10\.192/);
  const h = A.aplicar(c, { aniv: '2027-01-10', data: '2027-01-10', pct: C.pct12(meses('2026-01', 12, 0.5), '2027-01-10').pct, fonte: 'teste' });
  assert.equal(c.valor, 212336); assert.equal(c.base, '2027-01-10'); assert.equal(h.de, 200000);
  assert.equal(A.situacao(c, '2027-02-01').pendente, '');
  assert.throws(() => A.aplicar(c, { aniv: '2027-12-10', pct: 1 }), /menos de 1 ano/);
  assert.equal(A.desfazUltimo(c).para, 212336); assert.equal(c.valor, 200000); assert.equal(c.base, '2026-01-10');
  assert.match(A.textoReajuste(c, { pct: 6.17, de: '2026-01', ate: '2026-12', fonte: 'IGP-M' }, '2027-01-10'), /de R\$ 2\.000,00 para R\$ 2\.123,40/);
});

test('carnê-leão: base do mês e pagador pessoa jurídica', () => {
  const c = contrato({ papel: 'recebo', valor: 300000, iptu: 15000, condominio: 60000, admPct: 10 });
  assert.equal(A.baseCarneLeao(c).base, 195000); assert.equal(A.baseCarneLeao(c).adm, 30000);
  assert.equal(A.baseCarneLeao({ ...c, pagador: 'pj' }), null); assert.equal(A.baseCarneLeao(contrato()), null);
});

test('normaliza: lixo, valor negativo, índice desconhecido e 11 contratos', () => {
  assert.deepEqual(C.normaliza({}), { contratos: C.contratosVazio() });
  assert.deepEqual(C.normaliza({ contratos: 'x' }).contratos.aluguel, []);
  const lista = Array.from({ length: 11 }, (_, i) => ({ id: 'c' + i, valor: 100000, inicio: '2026-01-10', indice: i ? 'xpto' : 'ipca' }));
  const n = C.normaliza({ contratos: { aluguel: [...lista, { id: 'neg', valor: -5, inicio: '2026-01-01' }, { id: 'sem', valor: 1 }], prefs: { avisar: false } } }).contratos;
  assert.equal(n.aluguel.length, 10); assert.equal(n.aluguel[0].indice, 'ipca'); assert.equal(n.aluguel[1].indice, 'igpm'); assert.equal(n.prefs.avisar, false);
  assert.ok(!n.aluguel.some(c => c.id === 'neg'));
  const c = C.normaliza({ contratos: { aluguel: [{ id: 'a', valor: 1000, inicio: '2026-01-10', meses: 999, multa: 99, garantias: ['caucao', 'zzz', 'caucao'], caucao: 5, pctDigitado: 3, historico: [{ id: 'h', aniv: 'x' }] }] } }).contratos.aluguel[0];
  assert.equal(c.meses, 30); assert.equal(c.multa, 3); assert.deepEqual(c.garantias, ['caucao']); assert.equal(c.pctDigitado, null, 'percentual sem aniversário sai'); assert.deepEqual(c.historico, []);
  assert.equal(C.normaliza({ contratos: { demo: true, aluguel: lista } }).contratos.aluguel.length, 0);
  // Redondo: normalizar duas vezes dá o mesmo.
  const uma = C.normaliza({ contratos: { aluguel: [contrato({ garantias: ['caucao'], caucao: 6000, caucaoData: '2026-01-10' })], saude: { plano: { tipo: 'individual', contratado: '2020-05', valor: 50000 }, pessoas: [{ id: 'p', apelido: 'Eu', nasc: '1980-03' }] } } });
  assert.deepEqual(C.normaliza(JSON.parse(JSON.stringify(uma))), uma);
});

test('lançamento automático: o reajuste fecha a regra na véspera, a nova começa na data e desfazer volta as duas', () => {
  const st = { recur: { rules: [R.novaRegra({ id: 'r1', desc: 'Aluguel', amount: -200000, cat: 'moradia', freq: 'mensal', day: 10, start: '2026-01-10' })], done: [], lotes: [] }, tx: [] };
  const info = R.reajustaRegra(st, 'r1', '2027-01-10', 212336);
  assert.equal(st.recur.rules.length, 2); const [a, b] = st.recur.rules;
  assert.equal(a.endKind, 'data'); assert.equal(a.end, '2027-01-09'); assert.equal(b.start, '2027-01-10'); assert.equal(b.amount, -212336); assert.equal(b.day, 10); assert.equal(b.desc, 'Aluguel');
  assert.deepEqual(R.ocorrencias(a, '2027-01-01', '2027-03-31'), []); assert.equal(R.ocorrencias(b, '2027-01-01', '2027-03-31').length, 3);
  assert.equal(R.desfazReajusteRegra(st, info), true); assert.equal(st.recur.rules.length, 1); assert.equal(st.recur.rules[0].endKind, ''); assert.equal(st.recur.rules[0].end, '');
  // Já lançado o mês do aniversário com o valor antigo: a nova começa no mês seguinte.
  st.recur.done.push({ r: 'r1', d: '2027-01-10', st: 'lancado', tx: 't', lote: 'l' });
  const i2 = R.reajustaRegra(st, 'r1', '2027-01-10', 212336); assert.equal(i2.desde, '2027-02-01'); assert.equal(st.recur.rules[1].start, '2027-02-01');
  assert.equal(R.prontos(st, '2027-01-31').filter(i => i.date >= '2027-01-01').length, 0, 'janeiro não aparece de novo');
  // Regra que acabava depois de N vezes continua até a mesma última data; regra parcelada não liga.
  const st2 = { recur: { rules: [R.novaRegra({ id: 'r2', desc: 'Plano', amount: -50000, freq: 'mensal', day: 5, start: '2026-01-05', endKind: 'vezes', times: 24 })], done: [], lotes: [] } };
  R.reajustaRegra(st2, 'r2', '2026-05-05', 52555); assert.equal(st2.recur.rules[1].end, '2027-12-05');
  assert.throws(() => R.reajustaRegra({ recur: { rules: [R.novaRegra({ id: 'p', desc: 'TV', amount: -1000, parc: 3, start: '2026-01-01' })], done: [] } }, 'p', '2026-02-01', 2000), /não é mensal/);
  // Regra criada depois da data: só troca o valor.
  const st3 = { recur: { rules: [R.novaRegra({ id: 'r3', desc: 'Aluguel', amount: -1000, freq: 'mensal', day: 10, start: '2027-03-10' })], done: [] } };
  const i3 = R.reajustaRegra(st3, 'r3', '2027-01-10', 1100); assert.equal(st3.recur.rules[0].amount, -1100); R.desfazReajusteRegra(st3, i3); assert.equal(st3.recur.rules[0].amount, -1000);
});

test('retroativo: meses pagos com o valor antigo', () => {
  assert.deepEqual(C.retroativo({ antes: 10000, depois: 10511, aniv: '2026-05', cobranca: '2026-07' }), { meses: 2, porMes: 511, total: 1022, lista: ['2026-05', '2026-06'] });
  assert.equal(C.retroativo({ antes: 10000, depois: 10511, aniv: '2026-05', cobranca: '2026-05' }).total, 0);
  assert.equal(C.retroativo({ antes: 10000, depois: 9000, aniv: '2026-05', cobranca: '2026-07' }).total, 0);
});

/* ---------- Plano de saúde ---------- */
const plano = (o = {}) => S.normalizaPlano({ tipo: 'individual', contratado: '2015-05', aniv: 5, valor: 10000, ...o });

test('teto da ANS: 105,11 dentro, 105,12 acima; ciclo de maio a abril; 2027 aguardando', () => {
  assert.equal(S.confereBoleto(plano(), { depois: 10511, cobranca: '2026-05' }).situacao, 'dentro');
  assert.equal(S.confereBoleto(plano(), { depois: 10512, cobranca: '2026-05' }).situacao, 'acima');
  assert.equal(S.cicloDe('2026-03'), 2025); assert.equal(S.cicloDe('2026-05'), 2026);
  assert.equal(S.confereBoleto(plano({ aniv: 3, contratado: '2015-03' }), { depois: 10606, cobranca: '2026-03' }).situacao, 'dentro', 'março/2026 usa 6,06%');
  assert.equal(S.confereBoleto(plano({ aniv: 3, contratado: '2015-03' }), { depois: 10607, cobranca: '2026-03' }).situacao, 'acima');
  const ag = S.confereBoleto(plano(), { depois: 10400, cobranca: '2027-05' }); assert.equal(ag.situacao, 'aguardando'); assert.equal(ag.teto, null);
  assert.equal(S.confereBoleto(plano(), { depois: 10400, cobranca: '2027-05' }, { 2027: 450 }).situacao, 'dentro', 'teto digitado quando a ANS publicar');
  assert.equal(S.tetoDe(2027), null);
});

test('faixa e reajuste anual no mesmo mês não acusam acima do teto', () => {
  const x = S.confereBoleto(plano(), { depois: Math.round(10000 * 1.0511 * 1.2), cobranca: '2026-05', faixa: 20 });
  assert.equal(x.situacao, 'dentro'); assert.equal(S.confereBoleto(plano(), { depois: 12614, cobranca: '2026-05', faixa: 20 }).situacao, 'acima');
});

test('coletivo, não sei e plano antigo não comparam', () => {
  assert.equal(S.confereBoleto(plano({ tipo: 'empresarial' }), { depois: 13000, cobranca: '2026-05' }).situacao, 'coletivo');
  assert.equal(S.confereBoleto(plano({ tipo: '?' }), { depois: 13000, cobranca: '2026-05' }).situacao, 'naoSei');
  assert.equal(S.confereBoleto(plano({ contratado: '1997-05' }), { depois: 13000, cobranca: '2026-05' }).situacao, 'antigo');
  assert.equal(S.confereBoleto(plano({ contratado: '1997-05', adaptado: true }), { depois: 13000, cobranca: '2026-05' }).situacao, 'acima');
});

test('retroativo do plano: julho = 2 diferenças; setembro passa do prazo', () => {
  const j = S.confereBoleto(plano(), { depois: 10511, cobranca: '2026-07' });
  assert.equal(j.aniv, '2026-05'); assert.equal(j.retro.meses, 2); assert.equal(j.retro.total, 1022); assert.equal(j.foraDoPrazo, false);
  assert.equal(S.confereBoleto(plano(), { depois: 10511, cobranca: '2026-09' }).foraDoPrazo, true);
  assert.equal(S.limiteCobranca('2026-06'), '2026-08'); assert.equal(S.limiteCobranca('2026-10'), '2026-12');
  const p = plano(); assert.equal(S.pendente(p, '2026-06'), '2026-05');
  S.registrar(p, { ym: '2026-05', depois: 10511 }); assert.equal(p.valor, 10511); assert.equal(S.pendente(p, '2026-06'), '');
  assert.equal(S.proximoAniv(p, '2026-06'), '2027-05'); S.desfazUltimo(p); assert.equal(p.valor, 10000); assert.equal(p.baseYm, '2015-05');
  assert.equal(S.pendente(plano({ contratado: '2026-05' }), '2026-06'), '', 'sem 12 meses de contrato');
});

test('faixa de idade: última faixa aos 59, plano de 2001 sem aumento depois dos 60 com 10 anos', () => {
  const f = S.faixaPessoa(S.normalizaPessoa({ id: 'a', apelido: 'Eu', nasc: '1967-08' }), plano(), '2026-12');
  assert.equal(f.situacao, 'ultima'); assert.equal(f.ym, '2026-08'); assert.equal(f.idade, 59); assert.equal(f.nome, '59 anos ou mais');
  const v = S.faixaPessoa(S.normalizaPessoa({ id: 'b', apelido: 'Vó', nasc: '1964-01' }), plano({ contratado: '2015-01' }), '2026-12');
  assert.equal(v.situacao, 'ultima', '62 anos no RN 63 também é a última');
  const g = S.faixaPessoa(S.normalizaPessoa({ id: 'c', apelido: 'Pai', nasc: '1964-01' }), plano({ contratado: '2001-06' }), '2026-12');
  assert.equal(g.regime, 'lei9656'); assert.equal(g.idade, 62); assert.equal(g.situacao, 'semAumento');
  const pcts = [10, 10, 10, 10, 10, 10, 10, 10, 10];
  const k = S.faixaPessoa(S.normalizaPessoa({ id: 'd', apelido: 'Filha', nasc: '2010-03', pcts }), plano(), '2026-12');
  assert.equal(k.situacao, 'proxima'); assert.equal(k.ym, '2029-03'); assert.equal(k.pct, 10); assert.equal(k.novo, 11000, 'com 1 pessoa, usa a mensalidade');
  assert.equal(S.regime('2003-12'), 'lei9656'); assert.equal(S.regime('1998-12'), 'antigo');
});

test('tabela de faixas do contrato', () => {
  assert.equal(S.confereTabela([10, 10, 10, 10, 10, 10, 10, 10, 10], 'rn63').ok, true);
  const x = S.confereTabela([30, 30, 30, 30, 30, 30, 30, 30, 30], 'rn63'); assert.equal(x.ok, false); assert.match(x.motivos[0], /6 vezes/);
  const y = S.confereTabela([5, 5, 5, 5, 5, 5, 20, 20, 20], 'rn63'); assert.equal(y.ok, false); assert.match(y.motivos.join(' '), /7ª à 10ª/);
});

test('reembolso: prazo, parcial, recebido maior que o pago e atraso', () => {
  const r = S.normalizaReembolso({ id: 'r', dataPedido: '2026-12-01', pago: 30000 });
  assert.equal(S.prazoFinal(r), '2026-12-31'); assert.equal(S.statusReembolso(r, '2026-12-31'), 'aberto'); assert.equal(S.statusReembolso(r, '2027-01-01'), 'atrasado');
  assert.throws(() => S.receber(r, 30001, '2026-12-20'), /passa do que você pagou/);
  S.receber(r, 10000, '2026-12-20'); assert.equal(S.statusReembolso(r, '2026-12-21'), 'parcial');
  S.receber(r, 30000, '2026-12-22'); assert.equal(S.statusReembolso(r, '2027-02-01'), 'recebido');
  assert.equal(S.normalizaReembolso({ id: 'x', dataPedido: '2026-12-01', pago: 100, recebido: 900 }).recebido, 100, 'recebido nunca passa do pago');
});

test('normaliza saúde: lixo, datas inválidas, limites de 10 pessoas e 300 pedidos', () => {
  const pessoas = Array.from({ length: 12 }, (_, i) => ({ id: 'p' + i, apelido: 'Pessoa ' + i, nasc: '1990-0' + (i % 9 + 1) }));
  const reemb = Array.from({ length: 305 }, (_, i) => ({ id: 'r' + i, dataPedido: '2026-01-01', pago: 1000, pessoa: 'p0' }));
  const s = S.normalizaSaude({ plano: { valor: 1, contratado: '2026-13' }, pessoas: [...pessoas, { id: 'z', apelido: '', nasc: '1990-01' }], reembolsos: [...reemb, { id: 'm', dataPedido: '2026-02-30', pago: 1 }], tetos: { 2027: 450, abc: 1, 2028: -1 } });
  assert.equal(s.plano, null); assert.equal(s.pessoas.length, 10); assert.equal(s.reembolsos.length, 300); assert.deepEqual(s.tetos, { 2027: 450 });
  assert.equal(S.normalizaSaude('lixo').pessoas.length, 0);
  assert.equal(S.normalizaPessoa({ id: 'a', apelido: 'Ana', nasc: '1990-01', pcts: [1, 2, 3] }).pcts.length, 0, 'tabela incompleta sai');
  const v = { reembolsos: [{ dataPedido: '2019-01-01' }, { dataPedido: '2021-06-01' }] }; S.limpa(v, '2026-12-31'); assert.equal(v.reembolsos.length, 1);
});

test('para o IRPF: despesas médicas e mensalidades do ano', () => {
  const st = { contratos: { saude: { plano: plano({ recurId: 'r1' }), pessoas: [{ id: 'a', apelido: 'Eu' }], reembolsos: [S.normalizaReembolso({ id: 'x', pessoa: 'a', dataPedido: '2026-03-01', pago: 20000, recebido: 15000, dataRecebido: '2026-03-20', prestador: 'Clínica', docPrestador: '12.345.678/0001-90' })] } },
    recur: { done: [{ r: 'r1', d: '2026-01-05', st: 'lancado', tx: 't1' }, { r: 'r1', d: '2025-12-05', st: 'lancado', tx: 't0' }] }, tx: [{ id: 't1', date: '2026-01-05', amount: -10000 }, { id: 't0', date: '2025-12-05', amount: -10000 }] };
  assert.deepEqual(S.despesasMedicasDoAno(st, 2026), [{ data: '2026-03-01', pessoa: 'Eu', prestador: 'Clínica', docPrestador: '12.345.678/0001-90', pago: 20000, reembolsado: 15000 }]);
  assert.equal(S.mensalidadesDoAno(st, 2026), 10000);
});

test('lembretes: aluguel 30 e 7 dias antes, no dia e 90 dias antes do fim; plano genérico no discreto', () => {
  const c = contrato({ id: 'c1' }); c.estimativa = { aniv: '2027-01-10', pct: 6.17, exato: false };
  const st = { contratos: { aluguel: [c], saude: { plano: plano(), pessoas: [S.normalizaPessoa({ id: 'k', apelido: 'Filha', nasc: '2008-07' })], reembolsos: [S.normalizaReembolso({ id: 'r', dataPedido: '2026-12-01', pago: 30000 })] }, prefs: { avisar: true } } };
  const l = C.lembretes(st, '2026-12-01', '2028-02-01', { hoje: '2026-12-01' });
  const al = l.filter(x => x.tipo === 'reajuste').map(x => x.data);
  assert.deepEqual(al.slice(0, 3), ['2026-12-11', '2027-01-03', '2027-01-10']);
  assert.match(l.find(x => x.data === '2026-12-11').texto, /cerca de \+6,17% \(IGP-M\)/);
  assert.ok(!l.some(x => x.tipo === 'aluguel'), 'o fim do prazo (10/07/2028) avisa só 90 dias antes');
  const fim = C.lembretes(st, '2028-01-01', '2028-12-31', { hoje: '2028-01-01' }).find(x => x.tipo === 'aluguel'); assert.equal(fim.data, '2028-04-11');
  const sa = l.filter(x => x.tipo === 'saude');
  assert.ok(sa.some(x => x.data === '2027-05-01' && /reajustado este mês/.test(x.texto)));
  assert.ok(sa.some(x => x.data === '2026-12-26' && /reembolso de R\$ 300,00 termina/.test(x.texto)));
  assert.ok(sa.some(x => x.data === '2027-01-01' && /Disque ANS/.test(x.texto)));
  assert.ok(sa.some(x => /Filha muda de faixa de idade em julho de 2027/.test(x.texto) && x.data === '2027-05-02'));
  const d = C.lembretes(st, '2026-12-01', '2028-02-01', { discreto: true, hoje: '2026-12-01' });
  for (const x of d) { assert.ok(!/R\$|saúde|Saúde|\d+,\d+%/.test(x.titulo + ' ' + x.texto), x.texto); assert.equal(x.tela, 'contratos'); }
  st.contratos.prefs.avisar = false; assert.deepEqual(C.lembretes(st, '2026-12-01', '2028-02-01'), []);
  assert.deepEqual(C.lembretes({}, '2026-12-01', '2027-01-01'), []);
});
