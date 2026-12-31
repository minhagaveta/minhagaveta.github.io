import test from 'node:test'; import assert from 'node:assert/strict';
import * as C from '../js/inss-calc.js';
import { tipoServidor } from '../js/notificacoes-calc.js';
import { normalizeState, emptyState } from '../js/state.js';

// Extratos de exemplo inventados (nomes, números e valores fictícios).
const EXTRATO_NOV = `INSTITUTO NACIONAL DO SEGURO SOCIAL
Extrato de Pagamento
Benefício: 123.456.789-0   CPF: 111.222.333-44
Competência: 11/2026   Período: 01/11/2026 a 30/11/2026
Rubrica Descrição Valor
101 VALOR TOTAL DE MR DO PERIODO R$ 2.500,00
201 IMPOSTO DE RENDA RETIDO NA FONTE R$ 45,30
216 CONSIGNAÇÃO EMPRÉSTIMO BANCÁRIO 0123456789 BANCO EXEMPLO R$ 350,00
217 EMPRÉSTIMO SOBRE A RMC R$ 120,00
Valor Líquido: R$ 1.984,70`;
const EXTRATO_DEZ = `Benefício: 123.456.789-0
Competência: 12/2026
101 VALOR TOTAL DE MR DO PERIODO R$ 2.500,00
104 GRATIFICAÇÃO NATALINA R$ 1.250,00
201 IMPOSTO DE RENDA RETIDO NA FONTE R$ 45,30
216 CONSIGNAÇÃO EMPRÉSTIMO BANCÁRIO 0123456789 BANCO EXEMPLO R$ 350,50
268 CARTÃO CONSIGNADO DE BENEFÍCIO R$ 60,00
CONTRIB. ASSOC. APOSENTADOS FICTÍCIA R$ 52,90
SEGURO PRESTAMISTA R$ 19,90
Valor Líquido: R$ 3.221,40`;

const comBenef = (o = {}) => { const e = C.normaliza({}).inss; e.beneficios.push({ id: 'b1', apelido: 'Benefício da mãe', final4: '7890', bruto: 250000, diaPagamento: 26, ...o }); return e; };
const guarda = (e, txt, benef = 'b1') => { for (const bl of C.interpretar(txt).blocos) C.guardarMes(e, benef, bl); return e; };

test('normaliza: vazio, lixo, e nunca guarda CPF, número completo, espécie ou tipo do benefício', () => {
  assert.deepEqual(C.normaliza({}).inss, C.inssVazio());
  assert.deepEqual(C.normaliza(null).inss, C.inssVazio());
  const x = C.normaliza({ inss: { beneficios: [
    { id: 'b1', apelido: 'Mãe 123.456.789-0', final4: '123.456.789-0', bruto: 250000, diaPagamento: 40, tipo: 'bpc', especie: '32', cpf: '111.222.333-44', nascimento: '1950-01-01' },
    { id: 'b1', apelido: 'repetido' }, { apelido: 'sem id' },
  ], historico: [{ benef: 'b1', ym: '2026-11', bruto: 1, linhas: [{ desc: 'CPF 111.222.333-44 contrato 9876543210', valor: 100, tipo: 'hack', chave: 'outro|x' }] }, { benef: 'zz', ym: '2026-11' }],
  contratos: [{ id: 'c1', benef: 'b1', banco: 'Banco 111.222.333-44', tipo: 'xx', n: 500, taxaInformada: 99 }],
  contestacoes: [{ id: 'k1', benef: 'b1', data: '2026-12-01', protocolo: '20261201123456', status: 'zz', devolvido: 500, valor: 100 }],
  parametros: { tetoEmp: 2.1, tetoCartao: 'x' } } }).inss;
  assert.equal(x.beneficios.length, 1);
  const b = x.beneficios[0];
  assert.deepEqual(Object.keys(b).sort(), ['apelido', 'bruto', 'diaPagamento', 'final4', 'id']);
  assert.equal(b.final4, '7890', 'NB colado inteiro vira só os 4 últimos');
  assert.ok(!/\d{3}\.\d{3}/.test(b.apelido), 'apelido mascarado');
  assert.equal(b.diaPagamento, 0);
  assert.equal(x.historico.length, 1, 'mês de benefício que não existe sai');
  assert.ok(!/111|9876543210/.test(JSON.stringify(x)), 'CPF e números compridos mascarados');
  assert.equal(x.historico[0].linhas[0].tipo, 'outro');
  assert.equal(x.contratos[0].tipo, 'emprestimo'); assert.equal(x.contratos[0].n, 0); assert.equal(x.contratos[0].taxaInformada, null);
  assert.equal(x.contestacoes[0].status, 'aberta'); assert.equal(x.contestacoes[0].devolvido, 0); assert.equal(x.contestacoes[0].protocolo, '20261201123456', 'protocolo fica como anotado');
  assert.deepEqual(x.parametros, { tetoEmp: 2.1, tetoCartao: null });
  const s = normalizeState({ ...emptyState(), inss: { beneficios: [{ id: 'b1', apelido: 'x' }] } });
  assert.equal(s.inss.beneficios.length, 1, 'chave inss passa pelo normalizador do estado');
});

test('classifica: palavras e rubricas, SIND. não confunde com SINDICO', () => {
  const k = C.classifica;
  assert.equal(k('CONTRIB. SIND. NAC. APOSENTADOS'), 'associativo');
  assert.equal(k('MENSALIDADE SINDICATO EXEMPLO'), 'associativo');
  assert.equal(k('TAXA DO SINDICO DO CONDOMINIO'), 'outro', 'síndico não é sindicato');
  assert.equal(k('SINDICO'), 'outro');
  assert.equal(k('ASSOCIACAO NACIONAL FICTICIA'), 'associativo');
  assert.equal(k('CONFEDERAÇÃO FICTÍCIA'), 'associativo');
  assert.equal(k('VALOR TOTAL DE MR DO PERIODO', '101'), 'beneficio', 'MR não é mensalidade de associação');
  assert.equal(k('CARTÃO CONSIGNADO DE BENEFÍCIO'), 'rcc');
  assert.equal(k('RESERVA DE MARGEM CONSIGNÁVEL'), 'rmc');
  assert.equal(k('EMPRÉSTIMO SOBRE A RMC'), 'rmc');
  assert.equal(k('CONSIGNAÇÃO EMPRÉSTIMO BANCÁRIO PARC 13/84'), 'emprestimo', '"13" da parcela não é 13º');
  assert.equal(k('GRATIFICAÇÃO NATALINA'), '13');
  assert.equal(k('13º SALÁRIO'), '13');
  assert.equal(k('IMPOSTO DE RENDA RETIDO'), 'ir');
  assert.equal(k('I.R. RETIDO NA FONTE'), 'ir');
  assert.equal(k('PENSÃO ALIMENTÍCIA'), 'pensao');
  assert.equal(k('DÉBITO COM INSS'), 'debito');
  assert.equal(k('SEGURO DE VIDA'), 'seguro');
  assert.equal(k('RESSARCIMENTO DESCONTO INDEVIDO'), 'devolucao');
  assert.equal(k('INSTITUTO NACIONAL DO SEGURO SOCIAL'), 'seguro', 'cabeçalho do INSS não é entidade');
  assert.equal(k('INSTITUTO FICTICIO DE APOIO'), 'associativo');
});

test('interpretar: extrato colado, rubricas, totais, máscara do CPF e do NB', () => {
  const r = C.interpretar(EXTRATO_NOV);
  assert.equal(r.blocos.length, 1);
  const b = r.blocos[0];
  assert.equal(b.ym, '2026-11'); assert.equal(b.final4, '7890'); assert.equal(b.liquido, 198470); assert.equal(b.bruto, 250000);
  assert.deepEqual(b.linhas.map(l => [l.cod, l.tipo, l.valor, l.credito]), [['101', 'beneficio', 250000, true], ['201', 'ir', 4530, false], ['216', 'emprestimo', 35000, false], ['217', 'rmc', 12000, false]]);
  assert.ok(!JSON.stringify(r).includes('0123456789') && !JSON.stringify(r).includes('111.222'), 'número do contrato e CPF não passam');
  assert.equal(b.bpc, false);
  assert.equal(C.interpretar('Amparo Social ao Idoso\nCompetência 11/2026\n101 VALOR TOTAL DE MR DO PERIODO 1.621,00').blocos[0].bpc, true, 'pista de BPC só para a margem');
  assert.equal(C.interpretar('texto sem valores').blocos.length, 0);
});

test('interpretar: dois benefícios no mesmo texto (separa por bloco) e competência por extenso', () => {
  const t = `NB 111.222.333-4\nCompetência: nov/2026\n101 VALOR TOTAL DE MR DO PERIODO 1.621,00\n216 CONSIGNACAO EMPRESTIMO 200,00\n\nNB 555.666.777-8\nCompetência: nov/2026\n101 VALOR TOTAL DE MR DO PERIODO 3.000,00\n201 IMPOSTO DE RENDA 80,00`;
  const r = C.interpretar(t);
  assert.deepEqual(r.blocos.map(b => [b.final4, b.ym, b.bruto, b.liquido]), [['3334', '2026-11', 162100, 142100], ['7778', '2026-11', 300000, 292000]]);
  const bs = [{ id: 'a', final4: '7778', bruto: 300000 }, { id: 'b', final4: '3334', bruto: 162100 }];
  assert.equal(C.benefDoBloco(bs, r.blocos[0]).id, 'b'); assert.equal(C.benefDoBloco(bs, r.blocos[1]).id, 'a');
  assert.equal(C.benefDoBloco([{ id: 'x', final4: '', bruto: 290000 }, { id: 'y', final4: '', bruto: 160000 }], { final4: '', bruto: 300000 }).id, 'x', 'sem final: pelo valor mais perto');
  const pag2 = C.interpretar('Competência: 11/2026\n101 VALOR TOTAL DE MR DO PERIODO 1.621,00\nCompetência: 11/2026\n216 CONSIGNACAO EMPRESTIMO 200,00');
  assert.equal(pag2.blocos.length, 1, 'cabeçalho repetido na página 2 não divide o mês');
});

test('semáforo: primeiro mês amarelo; depois verde, amarelo, vermelho; 13º e devolução são entrada; quitado some em verde', () => {
  const e = guarda(comBenef(), EXTRATO_NOV);
  let A = C.avaliar(e, 'b1', '2026-11');
  assert.deepEqual(A.descontos.map(d => [d.tipo, d.cor]), [['ir', 'verde'], ['emprestimo', 'amarelo'], ['rmc', 'amarelo']]);
  for (const d of A.descontos.filter(d => d.cor === 'amarelo')) C.reconhecer(e, 'b1', d, '2026-12-01');
  A = C.avaliar(e, 'b1', '2026-11'); assert.equal(A.conta.verde, 3);
  guarda(e, EXTRATO_DEZ);
  A = C.avaliar(e, 'b1', '2026-12');
  const cor = t => A.descontos.find(d => d.tipo === t);
  assert.equal(cor('emprestimo').cor, 'verde', 'parcela que muda até R$ 1 continua verde');
  assert.equal(cor('associativo').cor, 'vermelho'); assert.match(cor('associativo').motivo, /proibido desde 07\/01\/2026/);
  assert.doesNotMatch(cor('associativo').motivo, /golpe|fraude|crime/i, 'não acusa');
  assert.equal(cor('rcc').cor, 'vermelho', 'cartão novo depois de 29/04/2026'); assert.match(cor('rcc').motivo, /a confirmar/);
  assert.equal(cor('seguro').cor, 'amarelo');
  assert.ok(A.creditos.some(c => c.tipo === '13') && !A.descontos.some(d => d.tipo === '13'), '13º não é desconto');
  assert.ok(A.terminaram.some(x => x.tipo === 'rmc' && x.cor === 'verde'), 'RMC que não veio aparece em verde');
  assert.deepEqual(A.conta, { verde: 2, amarelo: 1, vermelho: 2 });
  // Mudou mais de R$ 1: amarelo.
  const e2 = guarda(comBenef(), EXTRATO_NOV); for (const d of C.avaliar(e2, 'b1', '2026-11').descontos) C.reconhecer(e2, 'b1', d);
  guarda(e2, EXTRATO_NOV.replace('11/2026', '12/2026').replace('R$ 350,00', 'R$ 390,00'));
  assert.equal(C.avaliar(e2, 'b1', '2026-12').descontos.find(d => d.tipo === 'emprestimo').cor, 'amarelo');
  // Devolução é entrada.
  const e3 = guarda(comBenef(), 'Competência: 12/2026\n101 VALOR TOTAL DE MR DO PERIODO 2.500,00\nRESSARCIMENTO DE DESCONTO 52,90');
  const A3 = C.avaliar(e3, 'b1', '2026-12'); assert.equal(A3.devolucoes, 5290); assert.equal(A3.descontos.length, 0);
});

test('"Não reconheço": contestação deixa vermelho, prazos de 30 dias e 15 dias úteis, encerrar', () => {
  const e = guarda(comBenef(), EXTRATO_DEZ), d = C.avaliar(e, 'b1', '2026-12').descontos.find(x => x.tipo === 'seguro');
  const c = C.novaContestacao(e, { benef: 'b1', ym: '2026-12', linha: d, canal: 'telefone', data: '2026-12-31', protocolo: 'PROT 123.456.789-00 x' }, { id: 'k1' });
  assert.equal(c.protocolo, 'PROT ••• x', 'CPF formatado não entra no protocolo');
  assert.equal(C.avaliar(e, 'b1', '2026-12').descontos.find(x => x.tipo === 'seguro').cor, 'vermelho');
  assert.deepEqual(C.prazos(c), { lembrete: '2027-01-30', entidade: '2027-01-22' }, '1º de janeiro é feriado');
  assert.throws(() => C.novaContestacao(e, { benef: 'b1', linha: d, data: 'ontem' }));
  assert.ok(C.passosContestar('associativo').some(p => /15 dias úteis/.test(p)) && C.passosContestar('emprestimo').some(p => /biometria/.test(p)));
  assert.ok(C.passosContestar('outro').every(p => !/whatsapp\.com|wa\.me/i.test(p)));
  C.encerrar(c, 'devolvida', { devolvido: 99999, hoje: '2027-01-20' });
  assert.equal(c.devolvido, d.valor, 'devolvido não passa do valor'); assert.equal(C.contestacoesAbertas(e).length, 0);
});

test('margem pela data: 45% / 40% de 19/05 a 31/08/2026 / 45%; BPC 35%; 2027 a confirmar; nunca negativa', () => {
  assert.equal(C.percentuais('2026-05-18').total, 45); assert.equal(C.percentuais('2026-05-19').total, 40); assert.equal(C.percentuais('2026-08-31').total, 40); assert.equal(C.percentuais('2026-09-01').total, 45);
  assert.equal(C.percentuais('2026-05-19').unificada, true);
  assert.deepEqual([C.percentuais('2026-10-01').emprestimo, C.percentuais('2026-10-01').rmc, C.percentuais('2026-10-01').rcc], [35, 5, 5]);
  assert.equal(C.percentuais('2026-06-01', true).total, 35); assert.equal(C.percentuais('2026-10-01', true).total, 35); assert.equal(C.percentuais('2026-10-01', true).emprestimo, 30);
  assert.equal(C.percentuais('2026-12-31').aConfirmar, false); assert.equal(C.percentuais('2027-01-31').aConfirmar, true);
  const e = guarda(comBenef(), EXTRATO_NOV), M = C.margem(e, 'b1', '2026-11');
  assert.equal(M.base, 250000 - 4530, 'base = benefício menos imposto de renda');
  assert.equal(M.partes.emprestimo.limite, Math.round(245470 * 0.35)); assert.equal(M.partes.emprestimo.livre, Math.round(245470 * 0.35) - 35000);
  assert.equal(M.partes.rmc.usado, 12000); assert.equal(M.partes.rmc.livre, 12274 - 12000);
  const cheio = C.margem(guarda(comBenef(), EXTRATO_NOV.replace('R$ 120,00', 'R$ 150,00')), 'b1', '2026-11');
  assert.equal(cheio.partes.rmc.livre, 0, 'nunca negativa'); assert.equal(cheio.partes.rmc.passou, true);
  const e2 = guarda(comBenef(), EXTRATO_NOV.replace('11/2026', '06/2026')), M2 = C.margem(e2, 'b1', '2026-06');
  assert.ok(M2.partes.total && M2.partes.total.limite === Math.round(245470 * 0.4), '40% unificados no período da MP');
  const M3 = C.margem(e, 'b1', '2026-11', { bpc: true }); assert.ok(M3.partes.cartoes && M3.partes.emprestimo.limite === Math.round(245470 * 0.3));
  const dez = guarda(comBenef(), EXTRATO_DEZ); assert.equal(C.margem(dez, 'b1', '2026-12').base, 250000 - 4530, '13º fica fora da base');
  assert.deepEqual(C.lerMargemOficial('Margem disponível para empréstimo: R$ 500,00\nMargem disponível RMC R$ 0,00\nMargem disponível cartão consignado de benefício R$ 125,00', '2026-12-31'), { data: '2026-12-31', emprestimo: 50000, rmc: 0, rcc: 12500 });
  assert.equal(C.lerMargemOficial('nada aqui'), null);
});

test('taxa implícita contra o teto, nos dois lados de 1,85%', () => {
  const parcelaCom = (i, pv, n) => Math.round(pv * i / (1 - (1 + i) ** -n));
  const abaixo = C.avaliaContrato({ tipo: 'emprestimo', liberado: 1000000, n: 84, parcela: parcelaCom(0.0180, 1000000, 84) });
  const acima = C.avaliaContrato({ tipo: 'emprestimo', liberado: 1000000, n: 84, parcela: parcelaCom(0.0190, 1000000, 84) });
  assert.equal(abaixo.acima, false); assert.equal(acima.acima, true); assert.equal(abaixo.origem, 'calculada');
  assert.ok(Math.abs(abaixo.taxa - 1.80) < 0.01 && Math.abs(acima.taxa - 1.90) < 0.01);
  assert.equal(C.avaliaContrato({ tipo: 'rmc', taxaInformada: 2.5 }).acima, true, 'cartão: teto 2,46%');
  assert.equal(C.avaliaContrato({ tipo: 'rcc', taxaInformada: 2.4 }).acima, false);
  assert.equal(C.avaliaContrato({ tipo: 'emprestimo' }).taxa, null);
  assert.equal(C.avaliaContrato({ tipo: 'emprestimo', taxaInformada: 1.9 }, C.tetos({ parametros: { tetoEmp: 2.0, tetoCartao: null } })).acima, false, 'teto editável');
});

test('links: só INSS no gov.br, Meu INSS e telefone 135', () => {
  for (const [u] of Object.values(C.LINKS)) assert.ok(C.urlPermitida(u), u);
  for (const u of ['https://www.gov.br/inss/pt-br', 'https://meu.inss.gov.br/', 'tel:135']) assert.ok(C.urlPermitida(u), u);
  for (const u of ['http://meu.inss.gov.br/', 'https://www.gov.br/receitafederal', 'https://www.gov.br/inssfalso', 'https://meu.inss.gov.br.golpe.com/', 'https://user:x@meu.inss.gov.br/', 'https://meu.inss.gov.br:8443/', 'https://wa.me/5561999999999', 'tel:0800123', 'javascript:alert(1)', 'https://www.planalto.gov.br/ccivil_03/leis/2003/l10.820.htm', 42])
    assert.equal(C.urlPermitida(u), false, String(u));
});

test('lembretes: dia do pagamento e 30 dias da contestação, tipo inss, discreto sem assunto', () => {
  const e = guarda(comBenef(), EXTRATO_DEZ), d = C.avaliar(e, 'b1', '2026-12').descontos.find(x => x.tipo === 'associativo');
  C.novaContestacao(e, { benef: 'b1', ym: '2026-12', linha: d, data: '2027-01-05' }, { id: 'k1' });
  e.beneficios.push({ id: 'b2', apelido: 'Pensão do pai', final4: '', bruto: 0, diaPagamento: 31 });
  const s = { inss: e }, ls = C.lembretes(s, '2027-01-01', '2027-02-28');
  assert.ok(ls.every(l => l.tipo === 'inss' && l.tela === 'inss' && l.titulo && l.texto && l.tag));
  assert.deepEqual(ls.map(l => [l.data, l.tag]), [['2027-01-26', 'inss-pag-b1-2027-01'], ['2027-01-31', 'inss-pag-b2-2027-01'], ['2027-02-04', 'inss-dev-k1'], ['2027-02-26', 'inss-pag-b1-2027-02'], ['2027-02-28', 'inss-pag-b2-2027-02']]);
  assert.ok(!ls.some(l => /R\$/.test(l.texto)), 'sem valor');
  const disc = C.lembretes(s, '2027-01-01', '2027-02-28', { discreto: true });
  assert.ok(disc.every(l => !/INSS|devolu|Pensão|mãe/i.test(l.titulo + l.texto)), 'discreto não diz o assunto');
  assert.deepEqual(C.lembretes({}, '2027-01-01', '2027-02-28'), []);
  assert.deepEqual(C.lembretes(s, '2027-03-01', '2027-01-01'), []);
  assert.equal(typeof tipoServidor('inss'), 'string');
});

test('grupo: o benefício fica no estado do espaço aberto (grupo), não no pessoal', () => {
  const pessoal = normalizeState(emptyState()), grupo = normalizeState(emptyState());
  grupo.inss.beneficios.push({ id: 'g1', apelido: 'Benefício da mãe', final4: '', bruto: 162100, diaPagamento: 25 });
  guarda(grupo.inss, EXTRATO_NOV, 'g1');
  assert.equal(normalizeState(JSON.parse(JSON.stringify(grupo))).inss.historico.length, 1, 'sobrevive à volta pelo cofre do grupo');
  assert.equal(pessoal.inss.beneficios.length, 0); assert.equal(pessoal.inss.historico.length, 0);
});
