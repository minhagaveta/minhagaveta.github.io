import test from 'node:test'; import assert from 'node:assert/strict';
import * as C from '../js/esquecido-calc.js';
import { normalizeState, emptyState } from '../js/state.js';

const perfil = (o = {}) => ({ uf: '', mesNasc: 0, antigo: false, semCarteira: '', visto: true, ...o });
const est = (e = {}, tx = []) => ({ tx, esquecido: { ...C.esquecidoVazio(), perfil: perfil(), ...e } });
const ids = l => l.map(x => x.it.id);

test('normaliza: vazio, lixo, status e ano inválidos, valor negativo', () => {
  assert.deepEqual(C.normaliza({}).esquecido, C.esquecidoVazio());
  assert.deepEqual(C.normaliza(null).esquecido, C.esquecidoVazio());
  const x = C.normaliza({ tx: [{ id: 't1' }], esquecido: {
    perfil: { uf: 'XX', mesNasc: 13, antigo: 'sim', semCarteira: '2024-13', cpf: '123' },
    anos: { '2027': { svr: { st: 'nada', em: '2027-01-10' }, abono: { st: 'bobo' }, inventado: { st: 'nada' }, ir: { st: 'recebido', em: '2027-06-01', valor: -5, txId: 't1', novo: true }, fgts: { st: 'recebido', valor: 9000, txId: 'apagado', novo: true } }, '27': { svr: { st: 'nada' } }, 'abc': {} },
    vencimentos: [{ nome: 'Pontos', data: '2027-02-30', valor: 100 }, { nome: 'X', data: '2027-13-45' }, { id: 'a', nome: 'Milhas', data: '2027-03-01', valor: -1, tipo: 'hack' }, { id: 'a', nome: 'Dup', data: '2027-03-02' }],
    datas: { '2027': { irLotes: ['2027-06-30', 'x', '2026-01-01', '2027-06-30'], irAuto: '2028-01-01' }, 'zz': { irLotes: ['2027-01-01'] } } } }).esquecido;
  assert.deepEqual(x.perfil, { uf: '', mesNasc: 0, antigo: false, semCarteira: '', visto: false });
  assert.ok(!('cpf' in x.perfil));
  assert.deepEqual(Object.keys(x.anos), ['2027']);
  assert.deepEqual(Object.keys(x.anos['2027']).sort(), ['fgts', 'ir', 'svr']);
  assert.equal(x.anos['2027'].ir.valor, 0, 'valor negativo vira 0');
  assert.equal(x.anos['2027'].ir.txId, 't1'); assert.equal(x.anos['2027'].ir.novo, true);
  assert.equal(x.anos['2027'].fgts.txId, '', 'lançamento apagado: o vínculo cai'); assert.ok(!x.anos['2027'].fgts.novo);
  assert.deepEqual(x.vencimentos.map(v => [v.nome, v.valor, v.tipo]), [['Milhas', 0, 'outro']], 'data inválida e id repetido saem');
  assert.deepEqual(x.datas, { '2027': { irLotes: ['2027-06-30'] } });
});

test('o estado do app tem a chave esquecido e ela sobrevive ao normalizar', () => {
  assert.deepEqual(emptyState().esquecido, C.esquecidoVazio());
  const s = normalizeState({ ...emptyState(), esquecido: { perfil: { uf: 'MG', mesNasc: 3, antigo: true, visto: true }, anos: { '2027': { svr: { st: 'nada', em: '2027-01-12' } } } } });
  assert.equal(s.esquecido.perfil.uf, 'MG'); assert.equal(s.esquecido.anos['2027'].svr.st, 'nada');
});

test('todo endereço do catálogo é https e de host oficial permitido', () => {
  const urls = [...C.ITENS.flatMap(i => i.links.map(l => l[0])), ...Object.values(C.REGRAS.abono).map(a => a.fonte[0])];
  assert.ok(urls.length >= 10);
  for (const u of urls) { const x = new URL(u); assert.equal(x.protocol, 'https:', u); assert.ok(C.HOSTS.includes(x.host), u); assert.ok(C.urlPermitida(u), u); }
  for (const h of C.HOSTS) assert.ok(C.DOMINIOS.some(d => h === d || h.endsWith('.' + d)), h);
  for (const u of ['http://valoresareceber.bcb.gov.br/', 'https://valoresareceber-bcb.com/', 'https://bcb.gov.br.golpe.com/', 'https://x@www.gov.br/', 'javascript:alert(1)', 'nada'])
    assert.equal(C.urlPermitida(u), false, u);
});

test('itensDoAno: sem UF não há nota estadual; com UF, só a do estado; PIS antigo só para quem marcou', () => {
  const sem = ids(C.itensDoAno(perfil(), 2027, '2027-01-15'));
  assert.ok(!sem.some(i => i.startsWith('nota-')) && !sem.includes('pis-antigo'));
  assert.ok(['svr', 'abono', 'fgts', 'ir', 'pontos', 'vales', 'consorcio', 'b3'].every(i => sem.includes(i)));
  const sp = ids(C.itensDoAno(perfil({ uf: 'SP', antigo: true }), 2027, '2027-01-15'));
  assert.ok(sp.includes('nota-sp') && !sp.includes('nota-rs') && !sp.includes('nota-mg') && sp.includes('pis-antigo'));
  assert.ok(ids(C.itensDoAno(perfil({ uf: 'MG' }), 2027, '2027-01-15')).includes('nota-mg'));
  // PIS antigo some depois de 30/09/2028.
  assert.ok(ids(C.itensDoAno(perfil({ antigo: true }), 2028, '2028-09-30')).includes('pis-antigo'));
  assert.ok(!ids(C.itensDoAno(perfil({ antigo: true }), 2028, '2028-10-01')).includes('pis-antigo'));
});

test('abono 2027: antes de 05/02 é mais tarde; mês de nascimento dá o dia; depois de 30/12 acabou', () => {
  const ab = (p, hoje, regs) => C.itensDoAno(perfil(p), 2027, hoje, { regs }).find(x => x.it.id === 'abono');
  let x = ab({ mesNasc: 7 }, '2027-01-20');
  assert.equal(x.grupo, 'depois'); assert.equal(x.pagamento, '2027-06-15'); assert.match(x.quando, /05\/02\/2027.*15\/06\/2027/);
  x = ab({ mesNasc: 0 }, '2027-02-05'); assert.equal(x.grupo, 'agora'); assert.equal(x.pagamento, '', 'sem mês, a tela mostra a tabela toda');
  assert.equal(x.calendario.pag.length, 12);
  assert.deepEqual([1, 2, 3, 4, 5, 6, 11, 12].map(m => C.pagamentoAbono(2027, m)), ['2027-02-15', '2027-03-15', '2027-04-15', '2027-04-15', '2027-05-17', '2027-05-17', '2027-08-16', '2027-08-16']);
  assert.equal(ab({}, '2027-12-31').grupo, 'feito');
  assert.equal(ab({}, '2027-12-31', { abono: { st: 'achei', em: '2027-12-01', valor: 151800, txId: '' } }).grupo, 'agora', 'achou e falta receber continua à vista');
  assert.equal(C.REGRAS.abono[2027].teto, 287400);
});

test('ano sem calendário (2028): datas ainda não publicadas e nenhum aviso inventado', () => {
  const x = C.itensDoAno(perfil({ mesNasc: 3 }), 2028, '2028-03-01').find(x => x.it.id === 'abono');
  assert.equal(x.grupo, 'depois'); assert.match(x.quando, /ainda não publicadas/);
  const ir = C.itensDoAno(perfil(), 2028, '2028-03-01').find(x => x.it.id === 'ir'); assert.match(ir.quando, /ainda não publicados/);
  const ls = C.lembretes(est({ perfil: perfil({ mesNasc: 3 }) }), '2028-01-01', '2028-12-31');
  assert.ok(!ls.some(l => /abono|ir-/.test(l.tag)), ls.map(l => l.tag).join());
  assert.ok(ls.some(l => l.tag === 'esquecido-jan-2028'));
});

test('lotes do IR 2027 a confirmar: sem aviso até a pessoa informar as datas', () => {
  let l = C.lotesIR(2027, {}); assert.equal(l.confirmado, false); assert.equal(l.datas.length, 4);
  assert.equal(C.itensDoAno(perfil(), 2027, '2027-03-01').find(x => x.it.id === 'ir').aConfirmar, true);
  assert.ok(!C.lembretes(est(), '2027-05-01', '2027-09-30').some(l => l.tag.includes('ir-lote')));
  const e = est({ datas: { '2027': { irLotes: ['2027-05-29', '2027-06-30'] } } });
  l = C.lotesIR(2027, e.esquecido.datas); assert.ok(l.confirmado && l.informado);
  const ls = C.lembretes(e, '2027-05-01', '2027-11-30').filter(l => l.tag.includes('ir-'));
  assert.deepEqual(ls.map(l => l.data), ['2027-05-29', '2027-06-30', '2027-11-10']);
  assert.ok(C.lotesIR(2026, {}).confirmado);
});

test('FGTS antigo: 3 anos sem carteira', () => {
  assert.equal(C.fgtsLiberaEm('2024-05'), '2027-05-01');
  assert.equal(C.fgtsLiberaEm(''), '');
  const x = C.itensDoAno(perfil({ semCarteira: '2024-05' }), 2027, '2027-01-10').find(x => x.it.id === 'fgts');
  assert.equal(x.grupo, 'depois'); assert.match(x.quando, /01\/05\/2027/);
  assert.equal(C.itensDoAno(perfil({ semCarteira: '2024-05' }), 2027, '2027-05-01').find(x => x.it.id === 'fgts').grupo, 'agora');
  assert.ok(C.lembretes(est({ perfil: perfil({ semCarteira: '2024-05' }) }), '2027-01-01', '2027-12-31').some(l => l.data === '2027-05-01' && /FGTS/.test(l.titulo)));
});

test('ordem: agora › mais tarde › feito; virada do ano começa vazia e guarda o histórico', () => {
  const regs = { svr: { st: 'nada', em: '2027-01-10', valor: 0, txId: '' }, b3: { st: 'achei', em: '2027-01-10', valor: 5000, txId: '' } };
  const l = C.itensDoAno(perfil(), 2027, '2027-01-10', { regs }), g = l.map(x => x.grupo);
  assert.deepEqual(g, [...g].sort((a, b) => ['agora', 'depois', 'feito'].indexOf(a) - ['agora', 'depois', 'feito'].indexOf(b)));
  assert.equal(l.at(-1).it.id, 'svr'); assert.equal(l.find(x => x.it.id === 'b3').grupo, 'agora');
  const e = est({ anos: { '2027': regs } }).esquecido;
  const R28 = C.resumoAno(e, 2028, '2028-01-05');
  assert.equal(R28.feitos, 0); assert.equal(e.anos['2027'].svr.st, 'nada', 'o de 2027 fica');
  assert.equal(C.resumoAno(e, 2027, '2027-01-10').aReceber, 5000);
});

test('anoChecklist: dezembro já é o do ano seguinte', () => {
  assert.equal(C.anoChecklist('2026-12-31'), 2027); assert.equal(C.anoChecklist('2027-01-01'), 2027); assert.equal(C.anoChecklist('2027-11-30'), 2027);
  assert.equal(C.segundaSemanaJaneiro(2027), '2027-01-11'); assert.equal(C.segundaSemanaJaneiro(2028), '2028-01-10');
});

test('Já recebi: cria a entrada em Receita, não duplica ao repetir, e desfazer tira só o que o app criou', () => {
  const s = est({}, [{ id: 'ext', date: '2027-03-02', desc: 'PIX RECEBIDO BCB VALORES A RECEBER', amount: 12345, cat: '_receita' }]); let n = 0;
  const r1 = C.receber(s, 2027, 'abono', { valor: 151800, data: '2027-03-15', lancar: true, novoId: () => 'novo' + ++n });
  assert.equal(s.tx.length, 2); assert.deepEqual([s.tx[1].amount, s.tx[1].cat, s.tx[1].manual, s.tx[1].date], [151800, '_receita', true, '2027-03-15']);
  assert.deepEqual(s.esquecido.anos['2027'].abono, { st: 'recebido', em: '2027-03-15', valor: 151800, txId: 'novo1', novo: true });
  // De novo, com outro valor: atualiza a mesma entrada.
  const r2 = C.receber(s, 2027, 'abono', { valor: 151900, data: '2027-03-16', lancar: true, novoId: () => 'novo' + ++n });
  assert.equal(s.tx.length, 2); assert.equal(s.tx[1].amount, 151900);
  C.desfazer(s, 2027, 'abono', r2); assert.equal(s.tx[1].amount, 151800);
  C.desfazer(s, 2027, 'abono', r1); assert.equal(s.tx.length, 1); assert.equal(s.tx[0].id, 'ext', 'o lançamento do extrato fica'); assert.ok(!s.esquecido.anos['2027'].abono);
  // Ligar ao que já está no extrato: limpar não apaga o lançamento.
  assert.equal(C.entradasIguais(s.tx, '2027-03-05', 12345)[0].t.id, 'ext');
  assert.equal(C.entradasIguais(s.tx, '2027-03-05', 12000)[0].t.id, 'ext', 'palavra típica e valor perto');
  assert.equal(C.entradasIguais(s.tx, '2027-05-05', 12345).length, 0, 'longe na data');
  C.receber(s, 2027, 'svr', { valor: 12345, data: '2027-03-02', jaLancado: 'ext' });
  assert.equal(s.esquecido.anos['2027'].svr.txId, 'ext'); assert.ok(!s.esquecido.anos['2027'].svr.novo);
  const t = C.limpar(s, 2027, 'svr'); assert.equal(t.tx, null); assert.equal(s.tx.length, 1);
  assert.throws(() => C.receber(s, 2027, 'svr', { valor: 0 }), /valor/); assert.throws(() => C.receber(s, 2027, 'svr', { valor: 10, data: 'x' }), /data/);
  assert.throws(() => C.receber(s, 2027, 'svr', { valor: 10, jaLancado: 'nao-existe' }), /não existe/);
});

test('recuperado no ano soma os recebidos pela data, de todos os checklists', () => {
  const e = est({ anos: { '2026': { ir: { st: 'recebido', em: '2026-07-31', valor: 40000, txId: '' } }, '2027': { svr: { st: 'recebido', em: '2026-12-28', valor: 1500, txId: '' }, abono: { st: 'recebido', em: '2027-02-15', valor: 151800, txId: '' }, b3: { st: 'achei', em: '2027-01-02', valor: 999, txId: '' } } } }).esquecido;
  assert.equal(C.recuperadoNoAno(e, 2026), 41500); assert.equal(C.recuperadoNoAno(e, 2027), 151800);
});

test('marcar e voltar', () => {
  const e = est().esquecido;
  assert.equal(C.marcar(e, 2027, 'svr', 'achei', { valor: 2500, em: '2027-01-10' }), null);
  assert.deepEqual(e.anos['2027'].svr, { st: 'achei', em: '2027-01-10', valor: 2500, txId: '' });
  const antes = C.marcar(e, 2027, 'svr', 'nada', { em: '2027-01-11' }); assert.equal(antes.st, 'achei'); assert.equal(e.anos['2027'].svr.valor, 0);
  C.volta(e, 2027, 'svr', antes); assert.equal(e.anos['2027'].svr.valor, 2500);
  assert.throws(() => C.marcar(e, 2027, 'svr', 'recebido'), /inválida/); assert.throws(() => C.marcar(e, 2027, 'zzz', 'nada'), /desconhecido/);
  assert.throws(() => C.marcar(e, 2027, 'svr', 'achei', { valor: -1 }), /valor/);
});

test('lembretes: janeiro, abono pelo mês, último mês, vencimentos 30 e 7 dias, discreto e um por dia', () => {
  const s = est({ perfil: perfil({ mesNasc: 1 }), vencimentos: [{ id: 'v1', nome: 'Pontos do cartão', data: '2027-03-17', valor: 5000, tipo: 'pontos' }] });
  const ls = C.lembretes(s, '2027-01-01', '2027-12-31'), d = Object.fromEntries(ls.map(l => [l.data, l]));
  assert.ok(d['2027-01-11'] && d['2027-02-05'] && d['2027-02-15'] && d['2027-12-01'] && d['2027-02-15'] && d['2027-03-10']);
  assert.match(d['2027-02-15'].texto, /E mais 1 lembrete/, 'abono e 30 dias dos pontos no mesmo dia viram um');
  assert.match(d['2027-03-10'].texto, /Pontos do cartão \(R\$ 50,00\) vence em 7 dias/);
  assert.equal(new Set(ls.map(l => l.data)).size, ls.length, 'no máximo um por dia');
  assert.ok(ls.every(l => l.tela === 'esquecido' && l.tag.startsWith('esquecido-')));
  const disc = C.lembretes(s, '2027-03-10', '2027-03-10', { discreto: true }); assert.ok(!/R\$/.test(disc[0].texto));
  // Abono já conferido: sem avisos do abono.
  s.esquecido.anos['2027'] = { abono: { st: 'nada', em: '2027-02-06', valor: 0, txId: '' } };
  assert.ok(!C.lembretes(s, '2027-01-01', '2027-12-31').some(l => l.tag.includes('abono')));
  // PIS antigo: setembro de 2027 e março de 2028, só para quem marcou.
  assert.ok(!C.lembretes(s, '2027-01-01', '2028-12-31').some(l => l.tag.includes('pis')));
  s.esquecido.perfil.antigo = true;
  assert.deepEqual(C.lembretes(s, '2027-01-01', '2028-12-31').filter(l => l.tag.includes('pis')).map(l => l.data), ['2027-09-01', '2028-03-01']);
  assert.deepEqual(C.lembretes({}, '2027-01-01', '2027-12-31'), []);
});

test('linha viva e golpe no texto colado', () => {
  const e = est().esquecido;
  assert.match(C.linhaViva({ ...e, perfil: perfil({ visto: false }) }, '2027-01-10'), /Confira/);
  assert.match(C.linhaViva(e, '2027-01-10'), /^\d+ itens para conferir agora$/);
  assert.ok(C.pareceGolpe('BC: Voce tem VALORES A RECEBER. Acesse https://bc-valores.site/cpf'));
  assert.ok(C.pareceGolpe('Seu PIS liberado! resgate em www.pis-liberado.com'));
  assert.ok(!C.pareceGolpe('PIX RECEBIDO restituição IRPF 1.234,00'));
  assert.ok(!C.pareceGolpe('Compra aprovada R$ 50,00 em https://loja.com'));
});
