import test from 'node:test'; import assert from 'node:assert/strict';
import * as C from '../js/antigolpe-calc.js';
import { lerPix } from '../js/boleto-calc.js';
import { payloadPix } from '../js/dividir-calc.js';
import { tipoServidor } from '../js/notificacoes-calc.js';
import { normalizeState, emptyState } from '../js/state.js';

const caso = (o = {}) => ({ ...C.novoCaso({ dataPix: '2027-01-31', horaPix: '23:50', valor: 150000, tipo: 'falsa-central' }, { id: 'c1', hoje: '2027-01-31' }), ...o });
const est = (casos, extra = {}) => ({ antigolpe: { limitePix: C.LIMITE_PADRAO, casos }, ...extra });

test('normaliza: vazio, lixo, limites, protocolo longo, status desconhecido, txId que sumiu, mais de 20', () => {
  assert.deepEqual(C.normaliza({}).antigolpe, C.antigolpeVazio());
  assert.deepEqual(C.normaliza(null).antigolpe, C.antigolpeVazio());
  assert.equal(C.normaliza({ antigolpe: { limitePix: 5 } }).antigolpe.limitePix, C.LIMITE_PADRAO, 'limite baixo demais volta ao padrão');
  assert.equal(C.normaliza({ antigolpe: { limitePix: 250000 } }).antigolpe.limitePix, 250000);
  const x = C.normaliza({ tx: [{ id: 't1' }], antigolpe: { casos: [
    { id: 'a', dataPix: '2027-02-30', valor: 100 }, // data inválida: sai
    { id: 'b', dataPix: '2027-01-10', valor: -5, status: 'hack', tipo: 'inventado', txId: 'sumiu', horaPix: '25:00',
      passos: { contestou: '2027-01-10', bo: 'ontem', senha: '2027-01-01' }, protos: { banco: 'X'.repeat(80), bo: 12 }, nota: 'n'.repeat(400), devolvido: 9, cpf: '123' },
    { id: 'b', dataPix: '2027-01-11', valor: 100 }, // id repetido: sai
    { id: 'c', dataPix: '2027-01-12', valor: 5000, txId: 't1', status: 'parcial', devolvido: 9000, fim: '2027-02-01' },
  ] } }).antigolpe.casos;
  assert.deepEqual(x.map(c => c.id), ['c', 'b'], 'mais novo primeiro');
  const b = x[1];
  assert.equal(b.valor, 0, 'valor ≤ 0 vira "não anotado"'); assert.equal(b.status, 'aberto'); assert.equal(b.tipo, 'outro');
  assert.equal(b.txId, '', 'lançamento que sumiu: o vínculo cai'); assert.equal(b.horaPix, '');
  assert.deepEqual(b.passos, { contestou: '2027-01-10', senhas: '', bo: '', avisou: '', banco: '', bc: '' });
  assert.equal(b.protos.banco.length, C.MAX_PROTO); assert.equal(b.protos.bo, '');
  assert.equal(b.nota.length, C.MAX_NOTA); assert.equal(b.devolvido, 0, 'aberto não tem devolvido'); assert.ok(!('cpf' in b));
  assert.equal(x[0].txId, 't1'); assert.equal(x[0].devolvido, 5000, 'devolvido não passa do valor'); assert.equal(x[0].fim, '2027-02-01');
  const muitos = Array.from({ length: 25 }, (_, i) => ({ id: 'k' + i, dataPix: C.somaDias('2027-01-01', i), valor: 100 }));
  const n = C.normaliza({ antigolpe: { casos: muitos } }).antigolpe.casos;
  assert.equal(n.length, C.MAX_CASOS); assert.equal(n[0].id, 'k24');
});

test('o estado do app tem a chave antigolpe e ela sobrevive ao normalizar', () => {
  assert.deepEqual(emptyState().antigolpe, C.antigolpeVazio());
  const s = normalizeState({ ...emptyState(), antigolpe: { limitePix: 200000, casos: [caso()] } });
  assert.equal(s.antigolpe.limitePix, 200000); assert.equal(s.antigolpe.casos[0].id, 'c1');
});

test('prazos: Pix às 23h50 do dia 31 conta o dia local; MED em 80 dias; BO de MG em 30', () => {
  const c = caso(), R = C.prazos(c, '2027-01-31', { uf: 'MG' });
  assert.equal(R.med, '2027-04-21'); assert.equal(R.faltam, 80); assert.equal(R.bo, '2027-03-02');
  assert.equal(R.proximo.id, 'contestou');
  assert.match(R.passos[0].quando, /até 21\/04\/2027 \(faltam 80 dias\)/);
  // Dia local de um Pix às 23h50 (o fuso do aparelho não empurra para o dia seguinte)
  assert.equal(C.dataLocal(new Date(2027, 0, 31, 23, 50)), '2027-01-31'); assert.equal(C.horaLocal(new Date(2027, 0, 31, 23, 50)), '23:50');
  // Ano bissexto: 2028 tem 29/02
  assert.equal(C.prazoMed({ dataPix: '2028-01-31' }), '2028-04-20');
  assert.equal(C.prazoMed({ dataPix: '2027-12-31' }), '2028-03-20');
  // Último dia e depois do prazo
  assert.match(C.prazos(c, '2027-04-21').passos[0].quando, /Hoje é o último dia/);
  const fora = C.prazos(c, '2027-04-22', { uf: 'MG' });
  assert.ok(fora.medPassou && fora.passos[0].passou); assert.match(fora.passos[0].quando, /passou: ainda vale falar com o banco e fazer o BO/);
  assert.ok(fora.passos.find(x => x.id === 'bo').passou, 'BO de MG fora dos 30 dias'); assert.match(fora.passos.find(x => x.id === 'bo').quando, /numa delegacia/);
  assert.equal(fora.proximo.id, 'senhas', 'próximo passo pula o que passou');
  // Fora de MG: sem prazo de 30 dias nem link de MG
  const sp = C.prazos(c, '2027-02-01', { uf: 'SP' }).passos.find(x => x.id === 'bo');
  assert.equal(sp.ate, ''); assert.deepEqual(sp.links, []); assert.match(sp.texto, /delegacia online do seu estado/);
  // Sem estado: mostra as duas coisas
  assert.match(C.prazos(c, '2027-02-01').passos.find(x => x.id === 'bo').quando, /Em MG, pela internet, até 02\/03\/2027/);
});

test('passos: contestou define a resposta do banco (11 dias); marcar e desmarcar; protocolo até 40', () => {
  const c = caso(); C.marcarPasso(c, 'contestou', '2027-02-01');
  const R = C.prazos(c, '2027-02-02'), banco = R.passos.find(x => x.id === 'banco');
  assert.equal(banco.ate, '2027-02-12'); assert.equal(R.passos[0].feito, '2027-02-01');
  C.marcarPasso(c, 'contestou'); assert.equal(c.passos.contestou, '');
  C.marcarPasso(c, 'inventado'); assert.ok(!('inventado' in c.passos));
  C.protocolo(c, 'banco', '  ' + '9'.repeat(60)); assert.equal(c.protos.banco.length, 40);
  C.protocolo(c, 'senha', 'x'); assert.ok(!('senha' in c.protos));
});

test('desfecho: devolvido, parcial, negado; aberto de novo limpa', () => {
  const c = caso();
  C.desfecho(c, 'devolvido', { hoje: '2027-02-15' }); assert.equal(c.devolvido, 150000); assert.equal(c.fim, '2027-02-15');
  assert.throws(() => C.desfecho(c, 'parcial', { devolvido: 0 }), /quanto voltou/);
  assert.throws(() => C.desfecho(c, 'parcial', { devolvido: 150000 }), /Devolvido/);
  C.desfecho(c, 'parcial', { devolvido: 50000, hoje: '2027-03-01' }); assert.equal(c.devolvido, 50000);
  C.desfecho(c, 'aberto'); assert.equal(c.fim, ''); assert.equal(c.devolvido, 0);
  assert.throws(() => C.desfecho(c, 'xx'), /Escolha/);
  C.desfecho(c, 'negado', { hoje: '2027-03-05' });
  assert.deepEqual(C.desfechosNoMes(est([c]), '2027-03'), { casos: 1, devolvido: 0, perdido: 150000 });
  assert.deepEqual(C.desfechosNoMes(est([c]), '2027-02'), { casos: 0, devolvido: 0, perdido: 0 });
});

test('novoCaso: valida data, futuro e valor; guardarCaso mantém 20 tirando primeiro um encerrado', () => {
  assert.throws(() => C.novoCaso({ dataPix: 'x', valor: 1 }), /data/);
  assert.throws(() => C.novoCaso({ dataPix: '2027-02-02', valor: 1 }, { hoje: '2027-02-01' }), /futuro/);
  assert.throws(() => C.novoCaso({ dataPix: '2027-02-01', valor: 0 }, { hoje: '2027-02-01' }), /valor/);
  const A = { casos: Array.from({ length: 20 }, (_, i) => ({ ...caso({ id: 'k' + i }), status: i === 5 ? 'negado' : 'aberto' })) };
  C.guardarCaso(A, caso({ id: 'novo' }));
  assert.equal(A.casos.length, 20); assert.equal(A.casos[0].id, 'novo'); assert.ok(!A.casos.some(c => c.id === 'k5'));
  assert.equal(C.txDoPix([{ id: 'a', date: '2027-01-31', amount: -150000 }, { id: 'b', date: '2027-01-31', amount: 150000 }], '2027-01-31', 150000).id, 'a');
  assert.equal(C.txDoPix([], '2027-01-31', 150000), null);
});

test('perguntas: um "sim" já para; nenhum "sim" leva a "parece seguro", nunca a "não é golpe"', () => {
  assert.equal(C.PERGUNTAS.length, 6);
  assert.deepEqual(C.avaliar([]), { proxima: 0 });
  assert.deepEqual(C.avaliar(['nao', 'nao']), { proxima: 2 });
  const r = C.avaliar(['sim']); assert.ok(r.parar); assert.equal(r.pergunta.id, 'senha'); assert.match(r.nome, /Falsa central/);
  assert.ok(C.avaliar(['nao', 'nao', 'nao', 'sim']).parar, 'sim no meio para');
  assert.equal(C.avaliar(['nao', 'nao', 'nao', 'sim']).nome, '', 'pressa não tem nome de golpe');
  assert.deepEqual(C.avaliar(Array(6).fill('nao')), { fim: true });
  assert.equal(C.SEGURO, 'Parece seguro, mas confira pelo canal oficial.');
  assert.equal(C.PARAR, 'Pare. Desligue. Ligue você para o número oficial.');
  const tudo = [C.SEGURO, C.PARAR, ...C.O_QUE_FAZER, ...C.PERGUNTAS.flatMap(p => [p.texto, p.porque])].join(' ');
  assert.doesNotMatch(tudo, /não é golpe|é seguro\b|garantid/i);
});

test('pausa: Pix sem valor, dinâmico, sem recebedor, valor igual ao limite; pessoa x empresa', () => {
  const pix = (o = {}) => lerPix(payloadPix({ chave: 'ana@exemplo.com', nome: 'Ana Souza', cidade: 'Recife', valor: 150000, ...o }));
  assert.deepEqual(C.pausa(pix(), 100000), { mostrar: true, motivo: 'acima', valor: 150000 });
  assert.equal(C.pausa(pix({ valor: 100000 }), 100000).motivo, 'acima', 'igual ao limite também pausa');
  assert.equal(C.pausa(pix({ valor: 99999 }), 100000).mostrar, false);
  const sem = C.pausa(pix({ valor: 0 }), 100000); assert.equal(sem.motivo, 'talvez'); assert.match(sem.texto, /quem paga digita/);
  assert.match(C.pausa({ dinamico: true, valor: 0, valorAberto: true }, 100000).texto, /vem do banco de quem recebe/);
  assert.equal(C.pausa(null).mostrar, false);
  assert.equal(C.pausa(pix(), 'lixo').motivo, 'acima', 'limite inválido usa o padrão');
  assert.equal(C.quemRecebe(pix()), 'pf');
  assert.equal(C.quemRecebe(lerPix(payloadPix({ chave: '12345678000199', nome: 'Loja X', cidade: 'Recife', valor: 1 }))), 'pj');
  assert.equal(C.quemRecebe({ tipoChave: 'Chave aleatória', recebedor: 'MERCADO BOM PRECO LTDA' }), 'pj');
  assert.equal(C.quemRecebe({ tipoChave: 'Chave aleatória', recebedor: 'Joana' }), '');
  assert.match(C.alertasPix(pix(), 'empresa').join(' '), /parece ser de uma pessoa/);
  assert.match(C.alertasPix(pix(), 'banco').join(' '), /Não existe "conta segura"/);
  assert.match(C.alertasPix(pix(), 'advogado').join(' '), /CNPJ do escritório/);
  assert.deepEqual(C.alertasPix(pix(), 'pessoa'), []);
  assert.match(C.alertasPix({ recebedor: '', tipoChave: '' }, '').join(' '), /não traz o nome/);
});

test('links só oficiais (https e na lista) e só os telefones 145 e 181', () => {
  for (const [u] of Object.values(C.LINKS)) assert.ok(C.urlPermitida(u), u);
  for (const u of ['http://www.bcb.gov.br/', 'https://www.bcb.gov.br.golpe.com/', 'https://user@www.gov.br/', 'https://www.gov.br:8443/', 'https://bit.ly/x', 'javascript:alert(1)', 'tel:08001234567', 'tel:190', null])
    assert.equal(C.urlPermitida(u), false, String(u));
  assert.ok(C.urlPermitida('tel:145') && C.urlPermitida('tel:181'));
  assert.ok(C.HOSTS.every(h => /(^|\.)(bcb\.gov\.br|gov\.br)$/.test(h)));
  // Regras com fonte e data de consulta; as de 2027 ainda "a confirmar"
  for (const [k, r] of Object.entries(C.REGRAS)) { assert.ok(r.fonte?.[0]?.startsWith('https://') && r.fonte[1], k); assert.ok(C.dataValida(r.consulta), k); }
  assert.equal(C.REGRAS.aviso2027.confirmado, false); assert.equal(C.REGRAS.recebidoNoite2027.confirmado, false);
});

test('avisos do aparelho: D+1, D+8, D+70, BO de MG em D+25; tipo golpe vira genérico no servidor; sem valor', () => {
  const s = est([caso()], { esquecido: { perfil: { uf: 'MG' } } });
  const l = C.lembretes(s, '2027-01-31', '2027-06-30');
  assert.deepEqual(l.map(x => [x.data, x.tag.split('-').pop()]), [['2027-02-01', 'd1'], ['2027-02-08', 'd8'], ['2027-02-25', 'bo25'], ['2027-04-11', 'd70']]);
  assert.ok(l.every(x => x.tipo === 'golpe' && x.tela === 'antigolpe' && !/R\$|1\.500|golpe/i.test(x.texto + x.titulo)));
  assert.equal(tipoServidor('golpe'), 'resumo');
  assert.deepEqual(C.lembretes(s, '2027-01-31', '2027-06-30', { uf: 'SP' }).map(x => x.tag.split('-').pop()), ['d1', 'd8', 'd70']);
  assert.ok(C.lembretes(s, '2027-01-31', '2027-06-30', { discreto: true }).every(x => x.texto === 'Você tem um passo para conferir na Gaveta.'));
  const c2 = caso(); c2.passos.contestou = '2027-01-31'; c2.protos.banco = '123';
  assert.deepEqual(C.lembretes(est([c2]), '2027-01-31', '2027-06-30', { uf: 'SP' }), [], 'contestou e anotou: nada');
  const c3 = caso(); C.desfecho(c3, 'encerrado', { hoje: '2027-02-01' });
  assert.deepEqual(C.lembretes(est([c3]), '2027-01-31', '2027-06-30'), [], 'encerrado: nada');
  assert.deepEqual(C.lembretes(s, '2027-02-02', '2027-02-07'), [], 'só dentro da janela');
});

test('dado vivo do cartão', () => {
  assert.equal(C.vivo(est([])), null);
  assert.equal(C.vivo(est([caso()]), '2027-02-01'), 'Caso aberto: MED até 21/04');
  assert.equal(C.vivo(est([caso(), caso({ id: 'c2' })]), '2027-02-01'), '2 casos abertos');
  const c = caso(); c.passos.contestou = '2027-02-01'; assert.equal(C.vivo(est([c]), '2027-02-02'), 'Caso aberto');
  assert.equal(C.TEXTO_AVISO, 'Acho que caí num golpe. Pode me ligar?');
});
