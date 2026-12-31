import test from 'node:test'; import assert from 'node:assert/strict';
import * as C from '../js/recorrentes-calc.js';
import { merchantKey } from '../js/finance.js';

const regra = x => C.novaRegra({ desc: 'Aluguel', amount: -150000, cat: 'moradia', freq: 'mensal', day: 10, start: '2026-01-10', ...x });
const estado = (rules, tx = []) => ({ centers: [{ id: 'moradia', name: 'Moradia' }, { id: 'saude', name: 'Saúde' }, { id: 'outros', name: 'Outros' }], tx, recur: C.normaliza({ recur: { rules } }).recur });
const datas = (r, de, ate) => C.ocorrencias(r, de, ate).map(o => o.date);

test('normaliza: vazio, lixo e limites', () => {
  assert.deepEqual(C.normaliza({}), { recur: { rules: [], done: [], lotes: [] } });
  assert.deepEqual(C.normaliza({ recur: 'x' }).recur.rules, []);
  const r = C.normaliza({ recur: { rules: [
    { id: 'a', desc: ' Salário ', amount: 500000, cat: '_receita', freq: 'mensal', day: 40, start: '2026-01-05' },
    { id: 'b', desc: 'Sem valor', amount: 0, start: '2026-01-01' },
    { id: 'c', desc: 'Sem início', amount: -100 },
    { id: 'd', desc: 'Parcela', amount: -10000, parc: 10, freq: 'semanal', endKind: '', start: '2026-02-01', ajuste: 99999 },
    { id: 'e', desc: 'Fim ruim', amount: -1, start: '2026-05-01', endKind: 'data', end: '2026-01-01' },
    { id: 'a', desc: 'Repetida', amount: 1, start: '2026-01-01' },
    { id: 'f', desc: 'X', amount: 1.5, start: '2026-01-01' },
    { id: 'g', desc: 'Cat estranha', amount: -5, start: '2026-01-01', cat: '<b>' },
  ], done: [{ r: 'a', d: '2026-01-05', st: 'lancado', tx: 't1', lote: 'L1' }, { r: 'a', d: '2026-01-05', st: 'pulado', lote: 'L2' }, { r: 'zz', d: '2026-01-05', st: 'pulado', lote: 'L1' }, { r: 'a', d: 'ontem', st: 'pulado' }, { r: 'a', d: '2026-02-05', st: 'bobo' }],
  lotes: [{ id: 'L1', at: 'x', tipo: 'lancar', n: 1 }, { id: 'L9', tipo: 'auto', n: 3 }] } }).recur;
  assert.deepEqual(r.rules.map(x => x.id), ['a', 'd', 'e', 'g']);
  assert.equal(r.rules[0].desc, 'Salário'); assert.equal(r.rules[0].day, 5, 'dia inválido vira o dia do início');
  const d = r.rules[1]; assert.equal(d.freq, 'mensal'); assert.equal(d.endKind, 'vezes'); assert.equal(d.times, 10); assert.equal(d.ajuste, 0);
  assert.equal(r.rules[2].endKind, '', 'fim antes do início é ignorado'); assert.equal(r.rules[3].cat, '');
  assert.equal(r.done.length, 1, 'só uma marca por data, de regra que existe'); assert.deepEqual(r.lotes.map(l => l.id), ['L1']);
  const muitas = C.normaliza({ recur: { rules: Array.from({ length: 130 }, (_, i) => ({ desc: 'R' + i, amount: -1, start: '2026-01-01' })) } }).recur.rules;
  assert.equal(muitas.length, C.MAX_REGRAS);
});

test('mensal: dia 31 vira o último dia nos meses curtos', () => {
  const r = regra({ day: 31, start: '2026-01-31' });
  assert.deepEqual(datas(r, '2026-01-01', '2026-05-31'), ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31']);
  assert.deepEqual(datas(regra({ day: 30, start: '2028-01-15' }), '2028-01-01', '2028-03-31'), ['2028-01-30', '2028-02-29', '2028-03-30'], 'bissexto');
  assert.deepEqual(datas(regra({ day: 5, start: '2026-01-20' }), '2026-01-01', '2026-03-31'), ['2026-02-05', '2026-03-05'], 'dia antes do início começa no mês seguinte');
});

test('semanal e anual', () => {
  assert.deepEqual(datas(regra({ freq: 'semanal', start: '2026-12-01' }), '2026-12-01', '2026-12-31'), ['2026-12-01', '2026-12-08', '2026-12-15', '2026-12-22', '2026-12-29']);
  assert.deepEqual(datas(regra({ freq: 'anual', start: '2024-02-29' }), '2024-01-01', '2028-12-31'), ['2024-02-29', '2025-02-28', '2026-02-28', '2027-02-28', '2028-02-29']);
  assert.match(C.descreve(regra({ freq: 'semanal', start: '2026-12-01' })), /^Toda semana, na terça-feira/);
  assert.match(C.descreve(regra({ freq: 'semanal', start: '2026-12-06' })), /^Toda semana, no domingo/);
  assert.match(C.descreve(regra({ freq: 'anual', start: '2026-03-15' })), /^Todo ano, em 15 de março/);
  assert.match(C.descreve(regra({ day: 31 })), /último dia/);
});

test('fim por número de vezes e por data', () => {
  const r = regra({ endKind: 'vezes', times: 3 });
  assert.deepEqual(datas(r, '2026-01-01', '2027-12-31'), ['2026-01-10', '2026-02-10', '2026-03-10']);
  assert.deepEqual(datas(r, '2026-03-01', '2027-12-31'), ['2026-03-10'], 'conta as vezes desde o início');
  assert.deepEqual(datas(regra({ endKind: 'data', end: '2026-03-09' }), '2026-01-01', '2027-12-31'), ['2026-01-10', '2026-02-10']);
  assert.equal(C.proxima(r, '2026-03-10'), ''); assert.equal(C.terminou(r, '2026-03-10'), true); assert.equal(C.proxima(r, '2026-02-15'), '2026-03-10');
});

test('parcelas: x/n na descrição, centavos na primeira e fim depois da última', () => {
  const d = C.divideParcelas(100000, 3); assert.deepEqual(d, { parcela: 33333, ajuste: 1 });
  const r = C.novaRegra({ desc: 'Geladeira', amount: -d.parcela, ajuste: -d.ajuste, parc: 3, cat: 'outros', start: '2026-10-15', account: 'Cartão X' });
  const s = estado([r]), p = C.prontos(s, '2027-06-01');
  assert.deepEqual(p.map(i => [i.date, i.desc, i.amount]), [['2026-10-15', 'Geladeira 1/3', -33334], ['2026-11-15', 'Geladeira 2/3', -33333], ['2026-12-15', 'Geladeira 3/3', -33333]]);
  assert.equal(p.reduce((a, i) => a + i.amount, 0), -100000);
  assert.equal(p[0].account, 'Cartão X');
  C.lancar(s, p, { chave: merchantKey });
  assert.deepEqual(s.tx.map(t => t.desc), ['Geladeira 1/3', 'Geladeira 2/3', 'Geladeira 3/3']);
  assert.equal(C.prontos(s, '2027-06-01').length, 0);
});

test('prontos: só até hoje, no último ano; previsão dos próximos 30 dias', () => {
  const s = estado([regra({ start: '2025-01-10' }), C.novaRegra({ desc: 'Salário', amount: 500000, cat: '_receita', day: 5, start: '2026-12-05' })]);
  const p = C.prontos(s, '2026-12-30');
  assert.equal(p.filter(i => i.desc === 'Aluguel').length, 12, 'aluguel de jan/2026 a dez/2026 (janela de um ano)');
  assert.equal(p.at(-1).date, '2026-12-10');
  const prev = C.previsao(s, '2026-12-30', 30);
  assert.deepEqual(prev.itens.map(i => [i.date, i.desc]), [['2027-01-05', 'Salário'], ['2027-01-10', 'Aluguel']]);
  assert.equal(prev.entra, 500000); assert.equal(prev.sai, 150000);
});

test('lançar: formato de state.tx, marca e não repete; desfazer o lote', () => {
  const s = estado([regra({ start: '2026-11-10' })]), hoje = '2026-12-30';
  const r = C.lancar(s, C.prontos(s, hoje), { chave: merchantKey, hoje });
  assert.equal(r.lancados.length, 2); assert.equal(s.tx.length, 2);
  const t = s.tx[0];
  assert.deepEqual(Object.keys(t).sort(), ['account', 'amount', 'cat', 'date', 'desc', 'fitid', 'id', 'importId', 'manual', 'review', 'src'].sort());
  assert.equal(t.account, 'Manual'); assert.equal(t.manual, true); assert.equal(t.src, 'auto'); assert.equal(t.review, false); assert.equal(t.fitid, ''); assert.equal(t.amount, -150000); assert.equal(t.cat, 'moradia');
  assert.deepEqual(s.recur.done.map(x => x.st), ['lancado', 'lancado']); assert.equal(s.recur.done[0].tx, t.id);
  assert.equal(C.prontos(s, hoje).length, 0);
  assert.equal(C.lancar(s, r.lancados, { chave: merchantKey }).lancados.length, 0, 'itens já lançados não entram de novo');
  // Mudar o dia da regra não lança de novo no mesmo mês.
  s.recur.rules[0].day = 20; assert.equal(C.prontos(s, hoje).length, 0);
  const u = C.desfazer(s); assert.equal(u.removidos, 2); assert.equal(s.tx.length, 0); assert.equal(s.recur.done.length, 0); assert.equal(s.recur.lotes.length, 0);
  assert.equal(C.prontos(s, hoje).length, 2); assert.equal(C.desfazer(s), null);
  // Centro de custo apagado vira Outros (ou Receita, se entra).
  const s2 = estado([regra({ cat: 'sumiu', start: '2026-12-10' }), C.novaRegra({ desc: 'Freela', amount: 1000, cat: 'sumiu', start: '2026-12-01' })]);
  C.lancar(s2, C.prontos(s2, hoje), { chave: merchantKey }); assert.deepEqual(s2.tx.map(x => x.cat).sort(), ['_receita', 'outros']);
  // O que sai do normaliza volta igual.
  assert.deepEqual(C.normaliza({ recur: JSON.parse(JSON.stringify(s.recur)) }).recur, s.recur);
});

test('duplicata com o extrato: mesmo sinal, valor a 2% e descrição parecida', () => {
  const ext = (desc, amount, date = '2026-12-09', id = 'x' + desc + amount) => ({ id, date, desc, amount, cat: 'outros', account: 'Conta', fitid: '', importId: 'i', review: false, manual: false });
  const s = estado([regra({ desc: 'Aluguel apartamento', start: '2026-12-10' })], [ext('PIX ENVIADO ALUGUEL APTO', -151000), ext('Aluguel', 150000), ext('Aluguel', -140000, '2026-12-10', 'longe')]);
  const [it] = C.encontraExtrato(s, C.prontos(s, '2026-12-30'), merchantKey);
  assert.equal(it.extrato?.id, 'xPIX ENVIADO ALUGUEL APTO-151000', 'acha o pix com 0,67% de diferença');
  const r = C.lancar(s, [it], { chave: merchantKey });
  assert.equal(r.lancados.length, 0); assert.equal(r.extrato.length, 1); assert.equal(s.tx.length, 3, 'não lança');
  assert.equal(s.recur.done[0].st, 'extrato'); assert.equal(s.recur.done[0].tx, 'xPIX ENVIADO ALUGUEL APTO-151000');
  // Outro mês, valor 5% diferente, sinal trocado ou nome diferente: não é duplicata.
  for (const t of [ext('Aluguel', -150000, '2026-11-30'), ext('Aluguel', -157500), ext('Aluguel', 150000), ext('Mercado', -150000)]) {
    const s2 = estado([regra({ start: '2026-12-10' })], [t]); assert.equal(C.encontraExtrato(s2, C.prontos(s2, '2026-12-30'), merchantKey)[0].extrato, null, t.desc + ' ' + t.amount + ' ' + t.date);
  }
  // Semanal: cada ocorrência pega um lançamento diferente.
  const s3 = estado([C.novaRegra({ desc: 'Diarista', amount: -15000, freq: 'semanal', start: '2026-12-01' })], [ext('Pix Diarista Maria', -15000, '2026-12-01', 'a'), ext('Pix Diarista Maria', -15000, '2026-12-08', 'b')]);
  const it3 = C.encontraExtrato(s3, C.prontos(s3, '2026-12-30'), merchantKey);
  assert.deepEqual(it3.map(i => i.extrato?.id || ''), ['a', 'b', '', '', '']);
  // Lançar mesmo assim (forca) cria o lançamento.
  const s4 = estado([regra({ start: '2026-12-10' })], [ext('Aluguel', -150000)]);
  assert.equal(C.lancar(s4, C.prontos(s4, '2026-12-30'), { chave: merchantKey, forca: true }).lancados.length, 1); assert.equal(s4.tx.length, 2);
  // Um lançamento criado por uma regra não conta como extrato de outra.
  const s5 = estado([regra({ id: 'r1', start: '2026-12-10' }), regra({ id: 'r2', start: '2026-12-10' })]);
  const p5 = C.prontos(s5, '2026-12-30'); C.lancar(s5, [p5[0]], { chave: merchantKey });
  assert.equal(C.lancar(s5, [p5[1]], { chave: merchantKey }).lancados.length, 1);
  assert.equal(C.parecido('aluguel', 'pix aluguel apto'), true); assert.equal(C.parecido('', 'x'), false); assert.equal(C.parecido('luz', 'luz'), true);
});

test('pular: some da lista, desfazer devolve; excluir regra limpa as marcas', () => {
  const s = estado([regra({ start: '2026-11-10' })]), p = C.prontos(s, '2026-12-30');
  const r = C.pular(s, [p[1]]); assert.equal(r.n, 1); assert.equal(s.tx.length, 0);
  assert.deepEqual(C.prontos(s, '2026-12-30').map(i => i.date), ['2026-11-10']);
  assert.equal(C.pular(s, [p[1]]).n, 0, 'pular de novo não faz nada');
  C.lancar(s, C.prontos(s, '2026-12-30'), { chave: merchantKey });
  C.desfazer(s, r.lote); assert.deepEqual(C.prontos(s, '2026-12-30').map(i => i.date), ['2026-12-10'], 'desfaz um lote que não é o último');
  assert.equal(s.tx.length, 1);
  C.excluirRegra(s, s.recur.rules[0].id); assert.equal(s.recur.rules.length, 0); assert.equal(s.recur.done.length, 0); assert.equal(s.recur.lotes.length, 0); assert.equal(s.tx.length, 1, 'lançamentos ficam');
});

test('limpa: esquece marcas fora da janela', () => {
  const s = estado([regra({ start: '2024-01-10' })]);
  s.recur.done.push({ r: s.recur.rules[0].id, d: '2024-02-10', st: 'pulado', tx: '', lote: 'L' }); s.recur.lotes.push({ id: 'L', at: '', tipo: 'pular', n: 1 });
  C.limpa(s.recur, '2026-12-30'); assert.equal(s.recur.done.length, 0); assert.equal(s.recur.lotes.length, 0);
});

test('util: salário no 5º dia útil (sábado conta) e no último dia útil; dados antigos iguais', () => {
  const s = regra({ desc: 'Salário', amount: 500000, cat: '_receita', util: 5, start: '2026-07-01', day: 5 });
  assert.equal(s.util, 5);
  assert.deepEqual(datas(s, '2026-08-01', '2027-01-31'), ['2026-08-06', '2026-09-05', '2026-10-06', '2026-11-07', '2026-12-05', '2027-01-07']);
  const u = regra({ desc: 'Bolsa', amount: 100000, cat: '_receita', util: -1, start: '2026-07-01' });
  assert.deepEqual(datas(u, '2026-10-01', '2026-12-31'), ['2026-10-30', '2026-11-30', '2026-12-31']);
  const n3 = regra({ desc: 'Comissão', amount: 1000, util: 3, start: '2026-01-01' });
  assert.deepEqual(datas(n3, '2027-01-01', '2027-01-31'), ['2027-01-05'], '3º dia útil de janeiro: 2 (sáb), 4 e 5');
  // Com o começo no meio do mês, a data do mês só entra se não for antes do começo.
  assert.deepEqual(datas(regra({ desc: 'S', amount: 1, util: 5, start: '2026-12-06' }), '2026-12-01', '2027-01-31'), ['2027-01-07']);
  // Uma marca por mês: lançar a ocorrência de janeiro tira ela dos prontos.
  const st = estado([s]);
  assert.deepEqual(C.prontos(st, '2027-01-07').map(i => i.date).slice(-1), ['2027-01-07']);
  C.lancar(st, C.prontos(st, '2027-01-07'), { chave: merchantKey });
  assert.equal(C.prontos(st, '2027-01-07').length, 0); assert.equal(C.previsao(st, '2027-01-07', 40).itens[0].date, '2027-02-05');
  // Normaliza: guarda util válido, ignora o resto e não cria o campo em regra antiga.
  const R = C.normaliza({ recur: { rules: [{ id: 'a', desc: 'A', amount: 1, start: '2026-01-01', util: 5 }, { id: 'b', desc: 'B', amount: 1, start: '2026-01-01', util: 12 }, { id: 'c', desc: 'C', amount: 1, start: '2026-01-01' }, { id: 'd', desc: 'D', amount: 1, start: '2026-01-01', freq: 'anual', util: 5 }] } }).recur.rules;
  assert.deepEqual(R.map(r => r.util), [5, undefined, undefined, undefined]);
  assert.deepEqual(Object.keys(R[2]), Object.keys(regra({ desc: 'X', amount: 1 })), 'regra sem util tem as mesmas chaves de antes');
  assert.equal(C.descreve(s), 'Todo mês, no 5º dia útil (o sábado conta; domingo e feriado, não), sem data para acabar. Começa em 01/07/2026.');
});
