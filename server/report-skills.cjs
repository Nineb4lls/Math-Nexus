'use strict';

// The IDs of published questions contain the original bank and slot, even when
// the final challenge shuffles them. Each slot groups variants of one skill.
// Keep the teacher's label and one short classroom activity together.
const banks={
  soma:[
    ['dezenas','Contagem de dezenas','Agrupe palitos de dez em dez e conte o total.'],
    ['centenas','Contagem de centenas','Monte três centenas com material dourado e conte as unidades.'],
    ['sucessor','Sucessor de um número','Peça o número que vem logo depois de 999.'],
    ['valor-posicional','Valor posicional dos algarismos','Compare o valor do 4 em 42 e em 420.'],
    ['leitura-do-abaco','Leitura do ábaco','Monte 2.305 no ábaco e peça à turma que leia o número.'],
    ['composicao-aditiva','Composição de números por adição','Junte 2.000, 300 e 5 e escreva o número formado.'],
    ['parcela-desconhecida','Parcela que falta na soma','Complete com a turma a igualdade 3.000 + □ = 3.450.'],
    ['mudanca-de-ordem','Acréscimos e retiradas no quadro de ordens','Mostre no quadro de ordens o que muda ao somar 100 a 2.305.'],
    ['agrupamentos','Composição com milhares, centenas e dezenas','Forme um número com dois milhares, três centenas e cinco dezenas.'],
    ['antecessor','Antecessor de um número','Peça o número que vem logo antes de 1.000.'],
    ['comparacao-de-numeros','Comparação de números','Compare 1.203, 1.230 e 1.302 e identifique o número do meio.'],
    ['ordenacao-de-numeros','Ordenação de números','Distribua quatro cartões com números e peça que a turma os ordene.'],
    ['sequencias-numericas','Sequências numéricas','Peça à turma que complete 200, 400, □, 800 e explique a regra.'],
    ['decadas','Contagem de décadas','Marque na linha do tempo o ano que vem duas décadas depois de 2005.'],
    ['formacao-de-numeros','Formação de números pares e ímpares','Use as fichas 0, 3, 5 e 8 para formar o maior número par de quatro algarismos.']
  ],
  mapas:[
    ['posicao-relativa','Posição relativa dos objetos','Escolha um objeto da sala e peça que indiquem o que está à direita dele.'],
    ['casas-e-referencias','Localização de casas na rua','Desenhe uma rua e peça à turma que identifique as casas que ficam frente a frente.'],
    ['sinalizacao','Leitura de placas e setas','Mostre três setas e peça que a turma siga a direção de cada uma.'],
    ['leitura-de-coordenadas','Leitura de coordenadas','Desenhe uma malha com letras e números e peça que marquem a casa B3.'],
    ['leitura-de-trilhas','Leitura de trilhas','Trace uma trilha no quadriculado e conte os passos com a turma.'],
    ['deslocamento-na-malha','Deslocamento na malha quadriculada','Marque uma partida e avance duas casas à direita e uma para cima.'],
    ['giros-e-orientacao','Giros e mudanças de direção','Peça à turma que siga em frente, vire à esquerda e dê mais dois passos.'],
    ['trajetos-e-pontos-de-referencia','Trajetos e pontos de referência','Trace no mapa um trajeto da escola até a praça usando pontos de referência.'],
    ['congruencia','Figuras de mesma forma e tamanho','Sobreponha duas figuras para conferir se têm a mesma forma e o mesmo tamanho.'],
    ['ampliacao-e-reducao','Ampliação e redução de figuras','Amplie uma figura na malha dobrando a medida de cada lado.'],
    ['pistas-de-vizinhanca','Localização por pistas de vizinhança','Use duas pistas para localizar uma casa no desenho de uma rua.'],
    ['contagem-de-caminhos','Contagem de caminhos','Desenhe uma malha de dois por dois e conte as rotas que só sobem ou vão à direita.'],
    ['cruzamento-de-pistas','Cruzamento de linhas e colunas','Marque na malha o encontro da linha de uma figura com a coluna de outra.'],
    ['programacao-de-rotas','Sequências de instruções para trajetos','Monte uma sequência de setas para levar um robô até a meta sem tocar nos obstáculos.'],
    ['correcao-de-malhas','Correção de figuras na malha','Compare uma figura com sua cópia ampliada e localize o quadradinho que mudou.']
  ],
  adsub:[
    ['fatos-basicos','Fatos básicos da adição e da subtração','Use dez fichas para mostrar como 7 + 3 e 10 − 3 se relacionam.'],
    ['equivalencia','Igualdade entre expressões','Peça à turma que complete 8 + 4 = 7 + □.'],
    ['reta-numerica','Cálculo na reta numérica','Parta do 15 na reta numérica, avance oito casas e volte três.'],
    ['jogos-de-calculo','Cálculo de valores desconhecidos','Esconda uma parcela de uma soma e peça à turma que descubra o valor.'],
    ['dinheiro-equivalente','Equivalência de valores em dinheiro','Forme R$ 20 de duas maneiras usando cédulas de brincadeira.'],
    ['somar-sem-troca','Adição sem reagrupamento','Resolva 123 + 245 alinhando centenas, dezenas e unidades.'],
    ['subtrair-sem-troca','Subtração sem reagrupamento','Resolva 356 − 124 no quadro de ordens.'],
    ['estrategias-mentais','Estratégias de cálculo mental','Compare duas maneiras de calcular 29 + 15 de cabeça.'],
    ['escolha-da-operacao','Escolha entre adição e subtração','Conte uma história de compra e peça à turma que escolha a operação e explique por quê.'],
    ['uma-troca','Cálculo com um reagrupamento','Resolva 28 + 15 trocando dez unidades por uma dezena.'],
    ['duas-trocas','Cálculo com dois reagrupamentos','Resolva 268 + 157 e mostre as trocas nas unidades e nas dezenas.'],
    ['problema-duas-etapas','Problemas de duas etapas','Calcule quantas fichas restam de 30 depois de ganhar 12 e perder 8.'],
    ['comparar-precos','Comparação de preços','Compare dois preços após os descontos e calcule a diferença.'],
    ['medidas-e-pistas','Cálculo de medidas desconhecidas','Desenhe uma fita de 80 cm dividida em duas partes e descubra quanto sobra se uma mede 35 cm.'],
    ['metas-e-diferencas','Diferenças entre quantidades','Compare duas pontuações e calcule quanto falta para o empate.']
  ],
  tempo:[
    ['leitura-do-relogio-digital','Leitura do relógio digital','Mostre 08:05 e 08:50 e peça à turma que leia os dois horários.'],
    ['horas-e-meias-horas','Horas e meias horas','Marque 3 horas e depois 3 e meia em um relógio de ponteiros.'],
    ['minutos-e-segundos-no-mostrador','Leitura de minutos e segundos','Use um cronômetro para identificar os minutos e os segundos no visor.'],
    ['unidades-no-dia-a-dia','Unidades de tempo no dia a dia','Peça exemplos de atividades que duram segundos, minutos e horas.'],
    ['do-dia-ao-milenio','Medidas de tempo do dia ao milênio','Use um calendário para contar quantos meses há em dois anos.'],
    ['horarios-no-formato-de-24-horas','Horários no formato de 24 horas','Registre três da tarde e oito da noite no formato de 24 horas.'],
    ['trocas-entre-unidades','Conversão de unidades de tempo','Converta 2 minutos e 15 segundos em segundos com a turma.'],
    ['intervalos-em-minutos','Intervalos em minutos','Conte no relógio quantos minutos passam das 9h10 às 9h35.'],
    ['a-hora-de-terminar','Cálculo do horário de término','Calcule a hora de saída de uma aula que começa às 8h40 e dura 50 minutos.'],
    ['ordem-dos-compromissos','Ordem dos horários','Organize em ordem de início três compromissos da agenda da turma.'],
    ['duracao-entre-duas-horas','Duração entre dois horários','Marque 8h45 e 10h15 em uma linha do tempo e calcule a duração.'],
    ['a-hora-de-comecar','Cálculo do horário de início','Descubra quando começou um jogo que durou 40 minutos e terminou às 15h10.'],
    ['atividades-em-etapas','Duração de atividades em etapas','Some a duração de três etapas de uma receita para descobrir o tempo total.'],
    ['comparacao-de-trajetos','Comparação do tempo de trajetos','Compare dois trajetos e calcule quantos minutos um leva a mais que o outro.'],
    ['pausas-e-tempo-em-atividade','Duração de atividades com pausas','Calcule quanto tempo a turma jogou em uma aula de 50 minutos com 10 de intervalo.']
  ],
  real:[
    ['leitura-de-valores-em-reais','Leitura de valores em reais','Mostre R$ 5,05 e R$ 5,50 e peça à turma que leia os valores.'],
    ['contagem-de-moedas','Contagem de moedas','Junte moedas de 50, 25 e 10 centavos e peça à turma que calcule o total.'],
    ['soma-de-cedulas','Soma de cédulas','Some os valores de três cédulas diferentes com a turma.'],
    ['trocas-por-valores-iguais','Trocas de notas e moedas','Troque uma nota de R$ 10 por moedas de R$ 1 sem mudar o valor.'],
    ['comparacao-de-quantias','Comparação de quantias','Monte dois grupos de moedas e compare os valores de cada grupo.'],
    ['reais-e-centavos-juntos','Soma de reais e centavos','Some uma nota de R$ 5 e três moedas de 50 centavos.'],
    ['o-valor-que-falta-na-troca','Valor que falta para completar uma troca','Complete R$ 3,50 com moedas até chegar ao valor de uma nota de R$ 5.'],
    ['quanto-falta-para-comprar','Valor que falta para uma compra','Calcule quanto falta para comprar um livro de R$ 20 tendo R$ 12,50.'],
    ['compras-na-feira','Cálculo do total de uma compra','Simule uma feira e some os preços de dois produtos.'],
    ['troco-no-caixa','Cálculo de troco','Simule uma compra de R$ 7,50 paga com R$ 10 e peça à turma que calcule o troco.'],
    ['pedidos-com-itens-repetidos','Compras com itens repetidos','Calcule o preço de dois pães de queijo de R$ 3 cada e um suco de R$ 4.'],
    ['o-preco-escondido','Preço a partir do pagamento e do troco','Descubra o preço de um produto pago com R$ 20 quando o troco foi de R$ 6,50.'],
    ['economias-em-dupla','Comparação de valores economizados','Compare o dinheiro de dois cofrinhos e calcule quanto falta para igualar os valores.'],
    ['escolhas-na-cantina','Combinações de produtos e preços','Use um cardápio para escolher um lanche e uma bebida que juntos custem até R$ 10.'],
    ['planejamento-de-gastos','Planejamento de gastos','Divida R$ 30 entre duas compras e uma quantia para guardar.']
  ]
};
// Before Mapas e figuras, the second planet repeated five subtraction
// scenarios in slots 1–10. Slots 11–15 always involved two withdrawals.
const subtraction=[
  ['subtracao-retirada','Subtração por retirada','Separe 35 fichas, retire 12 e confira quantas sobraram.'],
  ['subtracao-capacidade','Cálculo da capacidade restante','Calcule quantos litros ainda cabem em um tanque de 50 litros que já tem 18.'],
  ['subtracao-distancia','Cálculo da distância restante','Marque 35 km percorridos em uma rota de 80 km e calcule quanto falta.'],
  ['subtracao-comparacao','Subtração por comparação','Compare duas coleções de 35 e 18 peças e calcule a diferença.'],
  ['subtracao-parte','Cálculo da parte desconhecida','Divida 40 peças entre duas caixas e descubra quantas ficam na segunda se a primeira tem 16.'],
  ['subtracoes-sucessivas','Subtrações sucessivas','Comece com 50 fichas, retire 12 e depois mais 8. Calcule quantas restaram.']
];
const legacy=[
  ...subtraction,
  ['multiplicacao','Multiplicação','Represente três grupos de quatro objetos e calcule o total.'],
  ['divisao','Divisão em partes iguais','Distribua doze fichas igualmente entre três grupos.'],
  ['nucleo','Problemas com mais de uma operação','Separe um problema em duas operações e resolva uma de cada vez.']
];
const catalog=new Map([...Object.values(banks).flat(),...legacy].map(([skillKey,skillLabel,reviewSuggestion])=>
  [skillKey,{skillKey,skillLabel,reviewSuggestion}]));
// A trailing dash was saved in the first published money bank.
catalog.set('quanto-falta-para-comprar-',catalog.get('quanto-falta-para-comprar'));

// Slots 1–8 reuse original bank IDs. The rest are generated in server/final.cjs.
const finalV2=[
  'equivalencia','subtrair-sem-troca','somar-sem-troca','equivalencia',
  'uma-troca','uma-troca','duas-trocas','problema-duas-etapas',
  'leitura-do-relogio-digital','leitura-do-relogio-digital','horarios-no-formato-de-24-horas','trocas-entre-unidades',
  'intervalos-em-minutos','a-hora-de-terminar','a-hora-de-comecar','pausas-e-tempo-em-atividade',
  'soma-de-cedulas','contagem-de-moedas','trocas-por-valores-iguais','o-valor-que-falta-na-troca',
  'compras-na-feira','troco-no-caixa','quanto-falta-para-comprar','troco-no-caixa'
];

function lookup(q,bankVersion){
  const known=catalog.get(q.skill)??catalog.get(q.skillKey);
  if(known)return known;
  if(typeof q.skillLabel==='string'&&q.skillLabel.trim()){
    const skillLabel=q.skillLabel.trim();
    return {skillKey:q.skillKey||q.skill||skillLabel,skillLabel};
  }
  const match=/^(soma|mapas|adsub|tempo|real)-p(\d+)-v\d+$/.exec(q.id);
  if(match)return catalog.get(banks[match[1]][Number(match[2])-1]?.[0]);
  const final=/^final-q(\d+)$/.exec(q.id);
  if(final&&(q.version||bankVersion)==='final-v2')return catalog.get(finalV2[Number(final[1])-9]);
  // In the original base bank these IDs really meant multiplication or
  // division. They were later reused as planet IDs for unrelated lessons.
  if(bankVersion==='base-v1'){
    const sub=/^subtracao-p([1-9]|1[0-5])-v(?:[1-9]|10)$/.exec(q.id);
    if(sub){
      const slot=Number(sub[1])-1;
      return catalog.get(subtraction[slot<10?slot%5:5][0]);
    }
    const old=/^(multiplicacao|divisao|nucleo)-p\d+-v\d+$/.exec(q.id);
    if(old)return catalog.get(old[1]);
  }
}

function questionSkill(q,bankVersion,parent){
  const skill=lookup(q,bankVersion)??parent;
  return {skillKey:skill?.skillKey??null,skillLabel:skill?.skillLabel??null};
}

class SkillTotals {
  constructor(){this.groups=new Map();}
  add(item,student){
    if(!item.skillKey||!item.isAnswered||typeof item.isCorrect!=='boolean')return;
    const {skillKey,skillLabel}=item;
    if(!this.groups.has(skillKey)){
      this.groups.set(skillKey,{skillKey,skillLabel,correct:0,total:0,students:new Set(),missed:new Set()});
    }
    const row=this.groups.get(skillKey);
    row.total++;
    row.students.add(student);
    if(item.isCorrect)row.correct++;
    else row.missed.add(student);
  }
  rows(){
    // A single student's results stay visible, even across multiple retries.
    // Rank by the unrounded error rate, then breadth of impact and error count.
    return [...this.groups.values()].map(({skillKey,skillLabel,correct,total,students,missed})=>({
      skillKey,skillLabel,correct,total,percent:Math.round(correct*100/total),
      studentCount:students.size,incorrectStudentCount:missed.size,
      isLowSample:students.size<2,needsAttention:correct*100<70*total,
      reviewSuggestion:catalog.get(skillKey)?.reviewSuggestion??null
    })).sort((a,b)=>a.correct*b.total-b.correct*a.total||
      b.incorrectStudentCount-a.incorrectStudentCount||(b.total-b.correct)-(a.total-a.correct)||
      a.skillLabel.localeCompare(b.skillLabel,'pt-BR'));
  }
}

module.exports={questionSkill,SkillTotals};
