import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import * as D from '../js/duplicados-calc.js'; import * as P from '../js/parsers.js'; import * as F from '../js/finance.js';
import { acharHora, interpretar } from '../js/colar-calc.js'; import { emptyState, normalizeState } from '../js/state.js';
import * as R from '../js/recorrentes-calc.js';
const file = n => new Uint8Array(readFileSync(new URL('../exemplos/' + n, import.meta.url))), bytes = s => new TextEncoder().encode(s);
let n = 0; const tx = o => ({ id: 't' + ++n, date: '2026-12-10', desc: 'Café', amount: -500, cat: 'alimentacao', account: 'Manual', fitid: '', importId: '', review: false, manual: true, src: 'manual', ...o });
const ext = o => tx({ src: undefined, importId: 'imp1', account: 'Conta X', manual: false, desc: 'PADARIA MODELO', ...o });
const nivel = (a, b) => D.classificaDuplicado(a, b).nivel;

/* ---------- Horário ---------- */
test('hora falada: às 14h, 14h30, da tarde, meia, meio-dia, agora, de manhã', () => {
  const c = [['gastei 68 no mercado às 14h', '14:00'], ['às 14:30 paguei 20 de uber', '14:30'], ['gastei 50 às 2 da tarde', '14:00'], ['gastei 12 às 10 e meia no café', '10:30'], ['paguei 40 ao meio-dia', '12:00'],
    ['gastei 30 no café agora', '11:05'], ['hoje de manhã gastei 15 na padaria', '09:00'], ['ontem à noite gastei 90 no bar', '20:00'], ['gastei 20 às 8 da noite', '20:00'], ['gastei 5 reais às 7h15', '07:15'], ['paguei 10 lá pelas 3 e meia da tarde', '15:30'], ['gastei 9 às 14 horas e 15', '14:15']];
  for (const [f, h] of c) assert.equal(D.horaDaFala(f, '11:05'), h, f);
  for (const f of ['gastei 15 hoje', 'comprei as 2 pizzas por 80', 'gastei 68 no mercado', 'gastei 30 e 40']) assert.equal(D.horaDaFala(f, '11:05'), '', f);
  assert.equal(D.tirarHora(D.marcarHoras('hoje de manhã gastei 15')).aprox, true); assert.equal(D.tirarHora(D.marcarHoras('às 9h gastei 15')).aprox, false);
  assert.match(D.marcarHoras('hoje de manhã gastei 15'), /^hoje /, 'a data dita continua para a leitura da frase');
});
test('hora falada junto com lerFala: cada gasto com a sua hora; hora solta vale para todos', async () => {
  const { lerFala } = await import('../js/plano.js');
  const f = t => { const m = D.marcarHoras(t, '11:05'); return D.aplicarHoras(lerFala(m, '2026-12-30'), m); };
  const a = f('gastei 68 no mercado às 10 e 30 na padaria às 15h');
  assert.deepEqual(a.map(x => [x.desc, x.amount, x.time]), [['Mercado', -6800, '10:00'], ['Padaria', -3000, '15:00']]);
  assert.deepEqual(f('às 14h, gastei 30 no café').map(x => [x.desc, x.time]), [['Café', '14:00']]);
  const b = f('hoje de manhã gastei 15 na padaria e ontem à noite 90 no bar');
  assert.deepEqual(b.map(x => [x.date, x.time, x.aprox]), [['2026-12-30', '09:00', true], ['2026-12-29', '20:00', true]]);
});
test('hora nos arquivos: OFX com hora, OFX com hora de enfeite, CSV com coluna de hora e data com hora', async () => {
  const t = (d, v, id) => `<STMTTRN><DTPOSTED>${d}[-3:BRT]<TRNAMT>${v}<FITID>${id}<MEMO>X${id}</STMTTRN>`;
  const [a] = P.parseOFX(`<OFX><STMTRS><ACCTID>1${t('20261201143512', '-5.00', 1)}${t('20261201090000', '-6.00', 2)}${t('20261202', '-7.00', 3)}</STMTRS></OFX>`);
  assert.deepEqual(a.tx.map(x => x.time), ['14:35', '09:00', undefined]);
  const [b] = await P.readFile('e.ofx', file('extrato-exemplo.ofx')); assert.ok(b.tx.every(x => !x.time), 'todas às 10:00 é hora de enfeite: fica só a data');
  const [c] = await P.readFile('c.csv', bytes('Data;Hora;Descrição;Valor\n01/12/2026;14:22;Padaria;-5,00\n02/12/2026;08:05:10;Uber;-12,00\n'));
  assert.deepEqual(c.tx.map(x => x.time), ['14:22', '08:05']);
  const [d] = await P.readFile('d.csv', bytes('Data e hora;Descrição;Valor\n01/12/2026 14:22;Padaria;-5,00\n2026-12-02T08:05:00;Uber;-12,00\n03/12/2026;Café;-3,00\n'));
  assert.deepEqual(d.tx.map(x => [x.date, x.time]), [['2026-12-01', '14:22'], ['2026-12-02', '08:05'], ['2026-12-03', undefined]]);
  assert.equal(P.parseTime(46091.5), '12:00'); assert.equal(P.parseTime(46091), ''); assert.equal(P.parseTime('00:00'), ''); assert.equal(P.parseTime('25:10'), '');
});
test('hora no texto colado do banco', () => {
  assert.equal(acharHora('Compra aprovada R$ 45,90 em 12/12 as 14:22.'), '14:22'); assert.equal(acharHora('COMPRA DE R$ 47,90 EM 14/12/2026 AS 12:34, POSTO'), '12:34');
  assert.equal(acharHora('Pix de R$ 80,00 às 9h05'), '09:05'); assert.equal(acharHora('Fatura vence em 10/01 às 23:59. Pague R$ 100,00'), ''); assert.equal(acharHora('R$ 12,34'), '');
  assert.equal(interpretar('Nubank: Compra de R$ 45,90 APROVADA em PADARIA às 14h10', { hoje: '2026-12-30' }).itens[0].time, '14:10');
});
test('estado guarda a hora e a origem válidas e descarta o resto', () => {
  const s = normalizeState({ tx: [{ id: 'a', date: '2026-01-01', amount: -1, time: '14:30', src: 'voz' }, { id: 'b', date: '2026-01-01', amount: -1, time: '25:00', src: 'hacker' }, { id: 'c', date: '2026-01-01', amount: -1, time: 1430 }] });
  assert.deepEqual(s.tx.map(t => [t.time, t.src]), [['14:30', 'voz'], [undefined, undefined], [undefined, undefined]]);
  assert.deepEqual(emptyState().dup, { naoDup: [], lixeira: [] });
});

/* ---------- Classificação ---------- */
test('horário dentro e fora da janela: até 30 min é o mesmo, até 2 h talvez, mais que 2 h são dois gastos', () => {
  const a = tx({ time: '10:00' });
  assert.equal(nivel(a, ext({ desc: 'CAFE', time: '10:25' })), 'provavel');
  assert.equal(nivel(a, ext({ desc: 'CAFE', time: '11:40' })), 'talvez');
  assert.equal(nivel(a, ext({ desc: 'CAFE', time: '12:30' })), '');
  assert.equal(nivel(a, ext({ desc: 'CAFE' })), 'provavel', 'extrato sem hora: compara pelo dia');
  assert.match(D.classificaDuplicado(a, ext({ desc: 'CAFE' })).motivos.join(' '), /pelo dia/);
});
test('dia seguinte do extrato conta (talvez); dois dias não; colado com colado só no mesmo dia', () => {
  assert.equal(nivel(tx({ desc: 'Mercado' }), ext({ desc: 'SUPERMERCADO MODELO', date: '2026-12-11', amount: -500 })), 'talvez');
  assert.equal(nivel(tx(), ext({ date: '2026-12-12' })), '');
  assert.equal(nivel(tx({ src: 'colar', desc: 'X' }), tx({ src: 'colar', desc: 'X', date: '2026-12-11', account: 'Y' })), '');
  assert.match(D.classificaDuplicado(tx(), ext({ date: '2026-12-11', desc: 'CAFE' })).motivos.join(' '), /dia seguinte/);
});
test('contas diferentes: só quando um foi lançado na mão; dois extratos de contas diferentes nunca', () => {
  assert.equal(nivel(tx({ desc: 'Mercado', account: 'Manual' }), ext({ desc: 'SUPERMERCADO MODELO', account: 'Conta Itaú' })), 'provavel');
  assert.equal(nivel(ext({ account: 'A' }), ext({ account: 'B', importId: 'imp2' })), '');
  assert.equal(nivel(tx({ src: 'colar', account: 'Cartão Nubank', time: '14:10', desc: 'PADARIA PAO QUENTE' }), tx({ src: 'voz', desc: 'Padaria', time: '14:00' })), 'provavel');
});
test('dois cafés iguais no mesmo dia: nunca "certo"; com horas distantes nem pergunta', () => {
  const c1 = tx({ src: 'voz' }), c2 = tx({ src: 'voz' });
  assert.equal(nivel(c1, c2), 'provavel', 'sem hora, pergunta');
  assert.equal(nivel(tx({ time: '08:00' }), tx({ time: '15:00' })), '');
  assert.equal(nivel(tx({ time: '08:00' }), tx({ time: '08:00' })), 'provavel', 'digitados nunca são repetidos com certeza');
  assert.equal(nivel(ext({ importId: 'i1' }), ext({ importId: 'i1' })), '', 'dois do mesmo arquivo são dois lançamentos');
});
test('fitid e repetidos com certeza', () => {
  assert.equal(nivel(ext({ fitid: 'F1' }), ext({ fitid: 'F1', importId: 'imp2', desc: 'OUTRA' })), 'certo');
  assert.equal(nivel(ext({ fitid: 'F1' }), ext({ fitid: 'F2', importId: 'imp2' })), '', 'códigos diferentes do banco: são diferentes');
  assert.equal(nivel(ext(), ext({ importId: 'imp2' })), 'certo', 'mesma conta, data, valor e descrição em outro arquivo');
  assert.equal(nivel(tx({ src: 'colar', account: 'Nu', desc: 'PADARIA', time: '14:10' }), tx({ src: 'colar', account: 'Nu', desc: 'PADARIA', time: '14:10' })), 'certo', 'o mesmo SMS colado duas vezes');
  assert.equal(nivel(tx({ amount: 500 }), tx()), '', 'sinais diferentes');
});
test('valor quase igual: só com descrição muito parecida e um digitado', () => {
  assert.equal(nivel(tx({ desc: 'Mercado Modelo', amount: -6800 }), ext({ desc: 'MERCADO MODELO', amount: -6790 })), 'provavel');
  assert.match(D.classificaDuplicado(tx({ desc: 'Mercado Modelo', amount: -6800 }), ext({ desc: 'MERCADO MODELO', amount: -6790 })).motivos[0], /quase igual/);
  assert.equal(nivel(tx({ desc: 'Uber', amount: -6800 }), ext({ desc: 'MERCADO MODELO', amount: -6790 })), '', 'descrição diferente: não');
  assert.equal(nivel(tx({ src: 'colar', desc: 'MERCADO MODELO', amount: -6800 }), ext({ desc: 'MERCADO MODELO', amount: -6790 })), '', 'colado vem do banco: centavos exatos');
  assert.equal(nivel(tx({ desc: 'Mercado Modelo', amount: -10000 }), ext({ desc: 'MERCADO MODELO', amount: -9850 })), '', 'R$ 1,50 de diferença em R$ 100: não');
});

/* ---------- Busca, pares e decisões ---------- */
test('procuraParecidos respeita pares confirmados como diferentes e ordena pelo mais provável', () => {
  const s = emptyState(), e1 = ext({ desc: 'CAFE', time: '10:05' }), e2 = ext({ desc: 'CAFE BOM', date: '2026-12-11' }); s.tx.push(e1, e2);
  const novo = tx({ time: '10:00' }), r = D.procuraParecidos(s, novo);
  assert.equal(r[0].tx, e1); assert.equal(r[0].nivel, 'provavel'); assert.equal(r.length, 2);
  D.marcaDiferentes(s, novo.id, e1.id); D.marcaDiferentes(s, e1.id, novo.id);
  assert.equal(s.dup.naoDup.length, 1); assert.deepEqual(D.procuraParecidos(s, novo).map(p => p.tx), [e2]);
  assert.deepEqual(D.procuraParecidos(s, novo, { idx: D.indice(s.tx) }).map(p => p.tx), [e2], 'com índice por data dá o mesmo');
});
test('paresParecidos: cada lançamento num par só; já confirmados ficam de fora', () => {
  const s = emptyState(), m = tx({ desc: 'Mercado', amount: -6800 }), e = ext({ desc: 'SUPERMERCADO', amount: -6800 }), c1 = tx({ time: '08:00', src: 'voz' }), c2 = tx({ time: '16:00', src: 'voz' });
  s.tx.push(m, e, c1, c2, ext({ desc: 'OUTRA', amount: -6800, importId: 'imp1' }));
  const ps = D.paresParecidos(s); assert.equal(ps.length, 1); assert.deepEqual(new Set([ps[0].a, ps[0].b]), new Set([m, e]));
  D.marcaDiferentes(s, m.id, e.id); assert.equal(D.paresParecidos(s).length, 1, 'o outro do mesmo valor no extrato vira o par');
});
test('manter só um: fica o do extrato com a hora e o centro de custo do manual; lixeira devolve tudo como era', () => {
  const s = emptyState(), m = tx({ desc: 'Mercado', amount: -6800, time: '10:00', cat: 'alimentacao' }), e = ext({ desc: 'SUPERMERCADO', amount: -6800, cat: 'outros', review: true });
  s.tx.push(m, e); s.recur.done.push({ r: 'x', d: '2026-12-10', st: 'lancado', tx: m.id, lote: 'l' });
  assert.equal(D.sugereManter(m, e), e);
  D.mantemUm(s, e, m, '2026-12-30T10:00:00Z');
  assert.deepEqual(s.tx, [e]); assert.equal(e.time, '10:00'); assert.equal(e.cat, 'alimentacao'); assert.equal(e.review, false);
  assert.deepEqual(s.recur.done[0], { r: 'x', d: '2026-12-10', st: 'extrato', tx: e.id, lote: 'l' });
  assert.equal(s.dup.lixeira.length, 1); assert.equal(s.dup.lixeira[0].tx.desc, 'Mercado');
  const t = D.devolver(s); assert.equal(t.id, m.id); assert.equal(s.tx.length, 2); assert.equal(e.cat, 'outros'); assert.equal(e.review, true); assert.equal(e.time, undefined); assert.equal(s.dup.lixeira.length, 0);
  assert.equal(D.devolver(s), null, 'nada para devolver');
});
test('manter o digitado: ele passa a ser da conta do extrato e leva o FITID, para a reimportação reconhecer', () => {
  const s = emptyState(), m = tx({ desc: 'Mercado', amount: -6800 }), linha = ext({ desc: 'SUPERMERCADO', amount: -6800, fitid: 'F9', importId: '', src: 'extrato', account: 'Conta X' });
  s.tx.push(m); D.mantemUm(s, m, linha);
  assert.equal(m.account, 'Conta X'); assert.equal(m.fitid, 'F9');
  const again = F.markDuplicates(s, 'Conta X', [{ date: m.date, amount: -6800, desc: 'SUPERMERCADO', fitid: 'F9' }]); assert.equal(again[0].dup, true);
});
test('lixeira guarda só os últimos 50 e desfazer uma inclusão volta ao que era', () => {
  const s = emptyState();
  for (let i = 0; i < 55; i++) { const a = tx(), b = tx(); s.tx.push(a); D.mantemUm(s, a, b); }
  assert.equal(s.dup.lixeira.length, 50);
  const s2 = emptyState(), ex = ext({ desc: 'CAFE' }), novoA = tx(), novoB = tx({ amount: -900, desc: 'Pão' }); s2.tx.push(ex);
  // novoA ficou no lugar de ex; novoB foi incluído normalmente
  s2.tx.push(novoA, novoB); D.mantemUm(s2, novoA, ex);
  assert.equal(D.desfazInclusao(s2, [novoA, novoB], 1), 1); assert.deepEqual(s2.tx.map(t => t.id), [ex.id]);
  const s3 = emptyState(), ex3 = ext({ desc: 'CAFE', cat: 'outros', manual: false }), n3 = tx({ time: '09:00' }); s3.tx.push(ex3); D.mantemUm(s3, ex3, n3);
  assert.equal(ex3.time, '09:00'); D.desfazInclusao(s3, [], 1); assert.deepEqual(s3.tx, [ex3]); assert.equal(ex3.time, undefined, 'o que só ia entrar não entra e o que ficou volta como era');
});
test('importação: só pergunta sobre lançados na mão, cada um casa com uma linha, repetidos do arquivo seguem o markDuplicates', () => {
  const s = emptyState(), m = tx({ desc: 'Supermercado', amount: -57930, date: '2026-09-07', src: 'voz' }); s.tx.push(m, ext({ desc: 'SUPERMERCADO MODELO', amount: -57930, date: '2026-09-07', account: 'Conta Banco Exemplo 45-6', fitid: 'OLD' }));
  const rows = [{ date: '2026-09-07', amount: -57930, desc: 'SUPERMERCADO MODELO', fitid: 'EX0002' }, { date: '2026-09-07', amount: -57930, desc: 'SUPERMERCADO MODELO', fitid: 'EX0099' }, { date: '2026-09-07', amount: -57930, desc: 'SUPERMERCADO MODELO', dup: true }];
  const p = F.parecidosNaImportacao(s, 'Conta Banco Exemplo 45-6', rows);
  assert.equal(p[0].tx, m); assert.equal(p[0].nivel, 'provavel'); assert.equal(p[1], null, 'o manual já casou com a primeira linha'); assert.equal(p[2], null);
});
test('OFX de exemplo depois de um lançamento à mão do mesmo gasto: a barreira acha o par', async () => {
  const [st] = await P.readFile('e.ofx', file('extrato-exemplo.ofx')), s = emptyState(), alvo = st.tx.find(t => t.desc === 'SUPERMERCADO MODELO');
  s.tx.push(tx({ desc: 'Mercado', amount: alvo.amount, date: alvo.date, time: '18:40' }));
  const rows = F.markDuplicates(s, 'Conta Banco Exemplo 45-6', st.tx), p = F.parecidosNaImportacao(s, 'Conta Banco Exemplo 45-6', rows), achou = p.map((x, i) => x && rows[i]).filter(Boolean);
  assert.equal(achou.length, 1); assert.equal(achou[0].fitid, alvo.fitid);
});
test('lançamento automático não duplica o que foi lançado à mão', () => {
  const s = emptyState(); s.recur.rules.push(R.normaliza({ recur: { rules: [{ id: 'r1', desc: 'Aluguel', amount: -150000, cat: 'moradia', start: '2026-12-05', freq: 'mensal' }] } }).recur.rules[0]);
  s.tx.push(tx({ desc: 'aluguel apto', amount: -150000, date: '2026-12-05', src: 'voz' }));
  const r = R.lancar(s, R.prontos(s, '2026-12-06'), { chave: F.merchantKey, hoje: '2026-12-06' });
  assert.equal(r.lancados.length, 0); assert.equal(r.extrato.length, 1); assert.equal(s.tx.length, 1);
});
test('normaliza da chave dup: pares válidos e sem repetir, lixeira validada e com teto', () => {
  const o = { tx: [{ id: 'a' }, { id: 'b' }, { id: 'c' }], dup: { naoDup: [['a', 'b'], ['b', 'a'], ['a', 'a'], ['a', 'z'], ['c', 'b'], 'x', [1, 2]], lixeira: [{ tx: { id: 'q', date: '2026-01-01', amount: -5, desc: 'X', time: '99:99', src: 'voz' }, manteve: 'a', at: 'agora', antes: { cat: 'alimentacao', time: '10:00' } }, { tx: { id: 'w', date: 'x', amount: 1 } }, ...Array.from({ length: 60 }, (_, i) => ({ tx: { id: 'l' + i, date: '2026-01-01', amount: -1 } }))] } };
  const d = D.normaliza(o).dup;
  assert.deepEqual(d.naoDup, [['a', 'b'], ['c', 'b']]); assert.equal(d.lixeira.length, 50); assert.equal(d.lixeira.at(-1).tx.id, 'l59');
  const q = D.normaliza({ dup: { lixeira: [o.dup.lixeira[0]] } }).dup.lixeira[0]; assert.equal(q.tx.time, undefined); assert.equal(q.tx.src, 'voz'); assert.equal(q.antes.time, '10:00');
  assert.deepEqual(D.normaliza({}), { dup: { naoDup: [], lixeira: [] } }); assert.deepEqual(D.normaliza({ dup: 'x' }), { dup: { naoDup: [], lixeira: [] } });
});
