import test from 'node:test'; import assert from 'node:assert/strict';
import * as C from '../js/mesada-calc.js';

const H = '2026-12-02'; // quarta-feira
const filho = (x = {}) => C.novoFilho({ apelido: 'Lulu', emoji: '🦊', idade: 7, inicio: H, ...x }, H);
const soma = f => { const s = C.saldos(f); return s.gastar + s.guardar + s.doar; };

test('normaliza: estado vazio, lixo, campos proibidos e limites', () => {
  assert.deepEqual(C.normaliza({}, H), { mesada: { filhos: [], lancar: false, avisoGrupo: '' } });
  for (const lixo of [null, 5, 'x', [], { mesada: 'x' }, { mesada: { filhos: 'x' } }, { mesada: { filhos: [null, 3, [], { apelido: 7 }] } }]) assert.deepEqual(C.normaliza(lixo, H).mesada.filhos, []);
  const m = C.normaliza({ mesada: { lancar: true, filhos: [
    { apelido: 'Um apelido comprido demais para caber', idade: 8, emoji: '💣', nascimento: '2018-03-04', nomeCompleto: 'Fulano de Tal', escola: 'Escola X', foto: 'data:', cpf: '123', freq: 'semanal', valor: 800, dia: 9, potes: { gastar: 70, guardar: 70, doar: 0 } },
    { apelido: 'Bebê', idade: 2 }, { apelido: 'Velho', idade: 18 }, { apelido: 'Teo', idade: 13, freq: 'mensal', valor: 16900, dia: 31, juros: { ligado: true, pct: 5000, teto: -3 } }] } }, H).mesada;
  assert.equal(m.lancar, true); assert.equal(m.filhos.length, 2);
  const [a, b] = m.filhos;
  assert.ok(a.apelido.length <= 20 && a.apelido.startsWith('Um apelido')); assert.equal(a.emoji, C.EMOJIS[0]); assert.equal(a.dia, 6); assert.deepEqual(a.potes, C.potesPadrao());
  for (const k of ['nascimento', 'nomeCompleto', 'escola', 'foto', 'cpf']) assert.ok(!(k in a), k);
  assert.equal(b.dia, 31); assert.equal(b.juros.pct, 100); assert.equal(b.juros.teto, 0); assert.equal(b.juros.desde, H);
  // Idempotente e no máximo 8 crianças.
  assert.deepEqual(C.normaliza({ mesada: m }, H).mesada, m);
  const muitos = C.normaliza({ mesada: { filhos: Array.from({ length: 12 }, (_, i) => ({ apelido: 'C' + i, idade: 6 })) } }, H).mesada.filhos;
  assert.equal(muitos.length, C.MAX_FILHOS);
  // Movimentos acima do limite viram saldo inicial: o saldo não muda.
  const f = filho(); for (let i = 0; i < 1600; i++) C.extra(f, { valor: 100, pote: 'guardar', data: '2026-12-03' });
  assert.equal(f.mov.length, C.MAX_MOV); assert.equal(C.saldos(f).guardar, 160000);
  const f2 = C.normaliza({ mesada: { filhos: [{ ...f, mov: [...f.mov, ...f.mov.slice(0, 200).map(x => ({ ...x, id: 'z' + x.id.slice(1) }))] }] } }, H).mesada.filhos[0];
  assert.equal(f2.mov.length, C.MAX_MOV);
});

test('sugestão por idade e o aviso dos 12 anos', () => {
  assert.equal(C.sugestao(4).freq, 'nenhuma');
  assert.deepEqual([C.sugestao(6).freq, C.sugestao(6).valor], ['semanal', 600]); assert.match(C.sugestao(6).texto, /R\$\s?26,00 por mês/);
  assert.deepEqual([C.sugestao(12).freq, C.sugestao(12).valor], ['mensal', 14400]); assert.equal(C.sugestao(15).valor, 22500);
  const f = filho({ idade: 11 }); assert.equal(f.freq, 'semanal'); assert.equal(C.sugereMensal(f, H), false);
  assert.equal(C.idadeAtual(f, '2027-12-01'), 12); assert.equal(C.sugereMensal(f, '2027-12-01'), true); assert.equal(f.freq, 'semanal', 'não muda sozinho');
});

test('datas: dia 31, semanal começando no meio da semana e pausas', () => {
  const m = filho({ idade: 12, freq: 'mensal', valor: 14400, dia: 31 });
  assert.deepEqual(C.ocorrencias(m, '2027-01-01', '2027-04-30').map(o => o.data), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
  assert.equal(C.ocorrencias({ ...m, inicio: '2028-01-01' }, '2028-02-01', '2028-02-29')[0].data, '2028-02-29');
  const s = filho(); // sábado, começo numa quarta
  assert.deepEqual(C.ocorrencias(s, '2026-12-01', '2026-12-20').map(o => o.data), ['2026-12-05', '2026-12-12', '2026-12-19']);
  s.pausas = [{ de: '2026-12-10', ate: '2026-12-13' }];
  assert.deepEqual(C.ocorrencias(s, '2026-12-01', '2026-12-20').map(o => o.data), ['2026-12-05', '2026-12-19']);
  assert.deepEqual(C.pendentes(s, '2026-12-20').map(o => o.per), ['s:2026-12-05', 's:2026-12-19']);
});

test('pagar não duplica e reparte os potes sem perder centavo', () => {
  const f = filho({ potes: { gastar: 33, guardar: 33, doar: 34 } }), o = C.pendentes(f, '2026-12-06')[0];
  const r = C.pagar(f, o); assert.equal(r.liquido, 700); assert.equal(soma(f), 700);
  assert.deepEqual(C.divide(700, f.potes), { gastar: 231, guardar: 231, doar: 238 });
  assert.equal(C.pagar(f, o), null, 'o mesmo período não paga duas vezes');
  // Dois responsáveis com cópias do mesmo estado: a chave per bate e o segundo não lança.
  const copia = C.normaliza({ mesada: { filhos: [f] } }, H).mesada.filhos[0]; assert.equal(C.pagar(copia, o), null);
  assert.deepEqual(C.pendentes(f, '2026-12-06'), []);
  const p = C.pular(f, C.pendentes(f, '2026-12-13')[0]); assert.ok(p); assert.equal(soma(f), 700); assert.deepEqual(C.pendentes(f, '2026-12-13'), []);
  C.desfazer(f, r.grupo); assert.equal(soma(f), 0); assert.equal(C.pendentes(f, '2026-12-13').length, 1);
});

test('gasto maior que o pote, adiantamento de até uma mesada e o desconto na próxima', () => {
  const f = filho(); C.pagar(f, C.pendentes(f, '2026-12-05')[0]); // 350 gastar, 350 guardar
  assert.throws(() => C.gastar(f, { valor: 500, data: '2026-12-06' }), e => e.falta === 150 && /Falta R\$\s?1,50/.test(e.message));
  assert.equal(C.saldos(f).gastar, 350, 'nada foi lançado');
  assert.throws(() => C.adiantar(f, { valor: 800, data: '2026-12-06' }), /no máximo R\$\s?7,00/);
  C.adiantar(f, { valor: 500, data: '2026-12-06' }); assert.equal(C.adiantAberto(f), 500); assert.equal(C.podeAdiantar(f), 200);
  assert.throws(() => C.adiantar(f, { valor: 300, data: '2026-12-06' }));
  C.gastar(f, { valor: 850, data: '2026-12-06' }); assert.equal(C.saldos(f).gastar, 0);
  const r = C.pagar(f, C.pendentes(f, '2026-12-12')[0]); assert.equal(r.abat, 500); assert.equal(r.liquido, 200); assert.equal(C.adiantAberto(f), 0);
  assert.equal(C.saldos(f).gastar, 100); assert.equal(C.saldos(f).guardar, 450);
  // Adiantamento maior que a mesada seguinte: o resto cai na outra.
  const g = filho(); C.adiantar(g, { valor: 700, data: '2026-12-03' }); const x = C.pagar(g, C.pendentes(g, '2026-12-05')[0]); assert.equal(x.liquido, 0); assert.equal(C.adiantAberto(g), 0);
  assert.throws(() => C.gastar(filho(), { valor: 0, data: H }), /valor/);
  assert.throws(() => C.adiantar(filho({ idade: 4 }), { valor: 100, data: H }), /Sem mesada/);
});

test('guardar entre potes, extra, doação e meta', () => {
  const f = filho({ potes: { gastar: 50, guardar: 40, doar: 10 } }); C.pagar(f, C.pendentes(f, '2026-12-05')[0]);
  C.guardar(f, { valor: 100, data: '2026-12-06' }); assert.deepEqual(C.saldos(f), { gastar: 250, guardar: 380, doar: 70, total: 700 });
  assert.throws(() => C.guardar(f, { valor: 9999, data: '2026-12-06' }));
  C.extra(f, { valor: 1000, data: '2026-12-07', desc: 'Lavou o carro' }); assert.equal(C.saldos(f).total, 1700);
  C.gastar(f, { valor: 170, pote: 'doar', tipo: 'doou', data: '2026-12-07' }); assert.equal(C.saldos(f).doar, 0);
  f.metas.push({ id: 'm1', nome: 'Bola', alvo: 700, criada: H, feita: '' }, { id: 'm2', nome: 'Jogo', alvo: 5000, criada: H, feita: '' });
  const [a, b] = C.statusMetas(f); assert.equal(a.tem, 700); assert.equal(a.falta, 0); assert.equal(b.tem, 80); assert.equal(b.semanas, Math.ceil(4920 / 280));
  C.alcancar(f, 'm1', '2026-12-08'); assert.equal(f.metas[0].feita, '2026-12-08'); assert.equal(C.statusMetas(f).length, 1); assert.throws(() => C.alcancar(f, 'm1', '2026-12-08'));
});

test('mudar valor ou frequência só vale para frente', () => {
  const f = filho(); C.mudaPlano(f, { freq: 'semanal', valor: 1000, dia: 6 }, '2026-12-15');
  const os = C.ocorrencias(f, '2026-12-01', '2026-12-31'); assert.deepEqual(os.map(o => o.valor), [700, 700, 1000, 1000]);
  C.mudaPlano(f, { freq: 'mensal', valor: 5000, dia: 10 }, '2027-01-01');
  assert.deepEqual(C.ocorrencias(f, '2026-12-25', '2027-02-28').map(o => [o.data, o.valor]), [['2026-12-26', 1000], ['2027-01-10', 5000], ['2027-02-10', 5000]]);
  assert.deepEqual(C.normaliza({ mesada: { filhos: [f] } }, H).mesada.filhos[0].antes, f.antes);
  const g = filho(); C.mudaPlano(g, { freq: 'semanal', valor: 900, dia: 6 }, H); assert.deepEqual(g.antes, [], 'mudar no primeiro dia não cria versão vazia');
});

test('juros dos pais: menor saldo, teto, piso, compostos e ligar no meio do mês', () => {
  const f = filho(); f.juros = { ligado: true, pct: 200, teto: 0, desde: '2026-11-01' };
  C.extra(f, { valor: 10000, pote: 'guardar', data: '2026-11-01' }); C.gastar(f, { valor: 4000, pote: 'guardar', data: '2026-11-10' }); C.extra(f, { valor: 50000, pote: 'guardar', data: '2026-11-30' });
  assert.equal(C.menorSaldo(f, '2026-11'), 6000); assert.deepEqual(C.jurosDoMes(f, '2026-11'), { ym: '2026-11', per: 'j:2026-11', menor: 6000, valor: 120 });
  const j = C.jurosPendente(f, '2026-12-01'); assert.equal(j.valor, 120); C.confirmarJuros(f, j, '2026-12-01'); assert.equal(C.jurosPendente(f, '2026-12-01'), null); assert.equal(C.confirmarJuros(f, j, '2026-12-01'), null);
  assert.equal(C.contaJuros(999, 100, 0), 9, 'arredonda para baixo'); assert.equal(C.contaJuros(100000, 1000, 500), 500, 'teto');
  const doze = C.simulaJuros(10000, 100, 0, 12); assert.equal(doze.length, 12); assert.equal(doze[0].saldo, 10100); assert.equal(doze[1].saldo, 10201); assert.ok(doze.at(-1).saldo > 11200 && doze.at(-1).saldo < 11300);
  assert.equal(C.simulaJuros(10000, 1000, 200, 12).at(-1).saldo, 12400, 'o teto segura');
  assert.equal(C.jurosDoMes(filho({ juros: { ligado: true, pct: 100, desde: H } }), '2026-11').valor, 0, 'pote vazio');
  // Ligado no dia 20: só conta do dia 20 em diante.
  const g = filho({ inicio: '2026-11-01' }); C.extra(g, { valor: 100, pote: 'guardar', data: '2026-11-01' }); C.extra(g, { valor: 9900, pote: 'guardar', data: '2026-11-19' }); g.juros = { ligado: true, pct: 100, teto: 0, desde: '2026-11-20' };
  assert.equal(C.menorSaldo(g, '2026-11'), 10000);
  g.juros.ligado = false; assert.equal(C.jurosPendente(g, '2026-12-01'), null, 'desligado no meio do mês não paga');
  assert.equal(C.bancoSeria(100000, 6.17), Math.floor(100000 * (Math.pow(1.0617, 1 / 12) - 1)));
});

test('excluir, lançamento do adulto e desfazer', () => {
  const s = { centers: [{ id: 'educacao', name: 'Educação' }], tx: [], mesada: { filhos: [filho()], lancar: true } }, f = s.mesada.filhos[0];
  const r = C.pagar(f, C.pendentes(f, '2026-12-05')[0]), t = C.lancamento(s, f, r, 'mesada', '2026-12-05');
  assert.deepEqual([t.amount, t.cat, t.desc, t.src], [-700, 'educacao', 'Mesada (Lulu)', 'mesada']); assert.ok(r.movs.every(m => m.tx === t.id));
  assert.equal(C.lancamento({ centers: [] }, f, C.gastar(f, { valor: 100, data: '2026-12-05' }), 'gasto', H), null, 'gasto da criança não vira lançamento');
  assert.deepEqual(C.desfazer(f, r.grupo), [t.id]);
  const r2 = C.pagar(f, C.pendentes(f, '2026-12-05')[0]); r2.movs.forEach(m => { m.tx = 'tx1'; });
  assert.deepEqual(C.excluir(s.mesada, f.id), ['tx1']); assert.deepEqual(s.mesada.filhos, []);
  assert.throws(() => C.confereFilho({ apelido: 'Maria Clara Souza', idade: 7, freq: 'nenhuma', potes: C.potesPadrao() }), /nome completo/);
  assert.throws(() => C.confereFilho({ apelido: 'Lu', idade: 7, freq: 'semanal', valor: 100, potes: { gastar: 50, guardar: 40, doar: 0 } }), /90%/);
  assert.ok(C.confereFilho({ apelido: 'Lu', idade: 7, freq: 'semanal', valor: 100, potes: { gastar: 50, guardar: 50, doar: 0 } }));
});

test('lembretes: dia da mesada, juros no dia 1 e revisão anual, com modo discreto', () => {
  const f = filho({ juros: { ligado: true, pct: 100, desde: H } }), s = { mesada: { filhos: [f] } };
  const l = C.lembretes(s, '2026-12-03', '2027-01-10');
  assert.deepEqual(l.map(x => x.data), ['2026-12-05', '2026-12-12', '2026-12-19', '2026-12-26', '2027-01-01', '2027-01-02', '2027-01-09']);
  assert.ok(l.every(x => x.tipo === 'mesada' && x.tela === 'mesada' && x.tag));
  assert.match(l[0].texto, /Lulu \(R\$\s?7,00\)/); assert.match(l[4].texto, /juros de dezembro/);
  const d = C.lembretes(s, '2026-12-03', '2027-01-10', { discreto: true }); assert.ok(d.every(x => !/Lulu|R\$/.test(x.texto)), 'discreto não mostra apelido nem valor');
  assert.equal(d[0].texto, 'Hoje tem mesada para lançar.');
  const a = C.lembretes(s, '2027-12-01', '2027-12-01'); assert.deepEqual(a.map(x => x.texto).filter(t => /Atualize/.test(t)), ['Atualize a idade e o valor da mesada: Lulu.']);
  assert.deepEqual(C.lembretes({}, '2026-12-01', '2026-12-31'), []); assert.deepEqual(C.lembretes({ mesada: { filhos: [{ lixo: 1 }] } }, '2026-12-01', '2026-12-31'), []);
});
