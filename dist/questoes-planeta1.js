"use strict";

// Original questions aligned to the supplied 3rd-grade chapter, printed pp. 7–30.
// Stable IDs and skill labels describe the content; no analytics is sent here.
const PLANET_ONE_VERSION="3ano-capitulo1-v1";
const PLANET_ONE_QUESTIONS=[
  {
    id:"p1-c1-01",skill:"agrupamento-dezena",level:"inicial",pages:[9],
    story:"A equipe reuniu 10 cristais, representados abaixo.",
    question:"Esse grupo de 10 unidades forma o quê?",
    choices:["1 centena","1 dezena","1 unidade","1 unidade de milhar"],correct:1,
    hint:"No sistema decimal, agrupamos as unidades de 10 em 10.",
    explanation:"10 unidades formam 1 dezena.",
    art:{type:"units",count:10,alt:"10 cristais organizados em duas fileiras de 5."}
  },
  {
    id:"p1-c1-02",skill:"agrupamento-milhar",level:"inicial",pages:[9,10],
    story:"Cada placa representa 1 centena. A equipe juntou as 10 placas abaixo.",
    question:"Quantas unidades elas representam ao todo?",
    choices:["100 unidades","10 unidades","110 unidades","1 000 unidades"],correct:3,
    hint:"Uma centena vale 100 unidades. Conte as dez placas de 100 em 100.",
    explanation:"10 centenas correspondem a 1 000 unidades, ou 1 unidade de milhar.",
    art:{type:"hundreds",count:10,alt:"10 placas, cada uma identificada com o valor 100."}
  },
  {
    id:"p1-c1-03",skill:"sucessor-passagem-milhar",level:"inicial",pages:[10],
    story:"O contador da nave chegou a 999 e vai aumentar uma unidade.",
    question:"Qual será o próximo número do contador?",
    choices:["1 000","990","1 001","9 999"],correct:0,
    hint:"Pense nas trocas que acontecem quando 9 unidades recebem mais 1.",
    explanation:"999 + 1 = 1 000. O sucessor de 999 é 1 000.",
    art:{type:"sequence",values:["997","998","999","?"],alt:"Contador em sequência: 997, 998, 999 e um espaço a completar."}
  },
  {
    id:"p1-c1-04",skill:"valor-posicional",level:"inicial",pages:[11,12,29],
    story:"O painel registra 4 726 amostras. Observe a posição do algarismo 7.",
    question:"Qual é o valor do algarismo 7 nesse número?",
    choices:["7","70","700","7 000"],correct:2,
    hint:"Identifique a ordem em que o 7 está: unidade, dezena, centena ou unidade de milhar.",
    explanation:"O 7 ocupa a ordem das centenas. Por isso, seu valor é 700.",
    art:{type:"place",digits:[4,7,2,6],highlight:1,alt:"Quadro de ordens: unidade de milhar 4, centena 7, dezena 2 e unidade 6. O 7 está destacado."}
  },
  {
    id:"p1-c1-05",skill:"composicao-abaco-zero",level:"intermediario",pages:[11,14,16],
    story:"O ábaco registra a quantidade de peças da estação.",
    question:"Qual número está representado no ábaco?",
    choices:["3 208","3 280","3 028","328"],correct:0,
    hint:"Leia as hastes da esquerda para a direita. Uma haste vazia também ocupa uma ordem.",
    explanation:"São 3 unidades de milhar, 2 centenas, nenhuma dezena e 8 unidades: 3 208.",
    art:{type:"abacus",digits:[3,2,0,8],alt:"Ábaco com 3 peças em UM, 2 em C, nenhuma em D e 8 em U."}
  },
  {
    id:"p1-c1-06",skill:"decomposicao-aditiva",level:"intermediario",pages:[11,16],
    story:"A estação tem 5 604 peças em seu estoque.",
    question:"Qual adição representa a decomposição desse número?",
    choices:["5 000 + 60 + 4","500 + 60 + 4","5 000 + 600 + 40","5 000 + 600 + 4"],correct:3,
    hint:"Observe o valor de cada algarismo. O zero mostra que não há dezenas.",
    explanation:"5 604 = 5 000 + 600 + 4: cinco milhares, seis centenas e quatro unidades.",
    art:{type:"place",digits:[5,6,0,4],alt:"Quadro de ordens do número 5 604: UM 5, C 6, D 0 e U 4."}
  },
  {
    id:"p1-c1-07",skill:"leitura-numeros",level:"intermediario",pages:[11,15],
    story:"Uma mensagem da base mostra o número 2 049.",
    question:"Como se lê esse número?",
    choices:["Duzentos e quarenta e nove","Dois mil e quarenta e nove","Dois mil quatrocentos e nove","Dois mil quatrocentos e noventa"],correct:1,
    hint:"Leia a unidade de milhar e depois as dezenas e unidades. Não há centenas nesse número.",
    explanation:"2 049 é formado por 2 000 + 40 + 9: dois mil e quarenta e nove.",
    art:{type:"number",value:"2 049",alt:"Mensagem da base: 2 049."}
  },
  {
    id:"p1-c1-08",skill:"escrita-numeros",level:"intermediario",pages:[13,15],
    story:"A tripulação recebeu uma mensagem com a quantidade de sinais captados.",
    question:"Como escrever essa quantidade usando algarismos?",
    choices:["6 135","6 305","6 315","6 351"],correct:2,
    hint:"Separe a quantidade em milhares, centenas, dezenas e unidades.",
    explanation:"Seis mil trezentos e quinze corresponde a 6 000 + 300 + 10 + 5, ou 6 315.",
    art:{type:"words",lines:["Seis mil","trezentos e quinze"],alt:"A mensagem diz: seis mil trezentos e quinze."}
  },
  {
    id:"p1-c1-09",skill:"composicao-adicao-multiplicacao",level:"intermediario",pages:[13],
    story:"A equipe organizou um número pela quantidade de unidades de cada ordem.",
    question:"Qual número é formado por essa decomposição?",
    choices:["4 236","4 263","4 623","2 463"],correct:1,
    hint:"Calcule o valor de cada grupo e junte milhares, centenas, dezenas e unidades.",
    explanation:"4 × 1 000 + 2 × 100 + 6 × 10 + 3 × 1 = 4 263.",
    art:{type:"expression",terms:["4 × 1 000","2 × 100","6 × 10","3 × 1"],alt:"Decomposição: 4 vezes 1 000 mais 2 vezes 100 mais 6 vezes 10 mais 3 vezes 1."}
  },
  {
    id:"p1-c1-10",skill:"antecessor-passagem-milhar",level:"intermediario",pages:[19,20,27],
    story:"Os compartimentos são numerados de 1 em 1. Um deles tem o número 3 000.",
    question:"Qual é o número do compartimento imediatamente anterior?",
    choices:["2 999","2 990","3 001","3 999"],correct:0,
    hint:"O antecessor é uma unidade menor. Pense no número que vem antes de completar 3 milhares.",
    explanation:"3 000 − 1 = 2 999. Portanto, o antecessor de 3 000 é 2 999.",
    art:{type:"sequence",values:["?","3 000","3 001"],alt:"Compartimentos em ordem: espaço a completar, 3 000, 3 001."}
  },
  {
    id:"p1-c1-11",skill:"comparacao-numeros",level:"intermediario",pages:[23,24,26],
    story:"Quatro sondas registraram as quantidades abaixo.",
    question:"Qual é a maior quantidade registrada?",
    choices:["4 508","4 058","4 085","4 580"],correct:3,
    hint:"Compare da esquerda para a direita: primeiro os milhares, depois as centenas e as demais ordens.",
    explanation:"4 580 é o maior. Entre 4 508 e 4 580, a dezena 8 vale mais que a dezena 0.",
    art:{type:"cards",values:["4 508","4 058","4 085","4 580"],alt:"Registros das sondas: 4 508, 4 058, 4 085 e 4 580."}
  },
  {
    id:"p1-c1-12",skill:"ordenacao-crescente",level:"consolidacao",pages:[23,24],
    story:"As amostras precisam ser organizadas pelo número de identificação.",
    question:"Qual alternativa mostra os números do menor para o maior?",
    choices:["2 150 → 2 105 → 2 051 → 2 015","2 015 → 2 105 → 2 051 → 2 150","2 015 → 2 051 → 2 105 → 2 150","2 051 → 2 015 → 2 105 → 2 150"],correct:2,
    hint:"Todos começam com 2 milhares. Compare as centenas; se forem iguais, compare as dezenas.",
    explanation:"A ordem crescente é 2 015, 2 051, 2 105 e 2 150.",
    art:{type:"cards",values:["2 105","2 015","2 150","2 051"],alt:"Identificações fora de ordem: 2 105, 2 015, 2 150 e 2 051."}
  },
  {
    id:"p1-c1-13",skill:"sequencia-passo-200",level:"consolidacao",pages:[21,28],
    story:"O painel aumenta sempre a mesma quantidade a cada registro.",
    question:"Qual número completa a sequência?",
    choices:["3 800","3 700","3 900","4 000"],correct:0,
    hint:"Descubra quanto aumenta de um registro para o seguinte e mantenha esse intervalo.",
    explanation:"A sequência aumenta de 200 em 200: 3 200, 3 400, 3 600, 3 800, 4 000.",
    art:{type:"sequence",values:["3 200","3 400","3 600","?","4 000"],alt:"Sequência: 3 200, 3 400, 3 600, espaço a completar, 4 000."}
  },
  {
    id:"p1-c1-14",skill:"contagem-decada",level:"consolidacao",pages:[21,22,26],
    story:"A estação faz uma grande revisão a cada década. A última foi em 2030.",
    question:"Em que ano será a próxima revisão?",
    choices:["2032","2040","2130","3030"],correct:1,
    hint:"Lembre quantos anos formam uma década e acrescente esse intervalo ao ano da última revisão.",
    explanation:"Uma década tem 10 anos. Então, 2030 + 10 = 2040.",
    art:{type:"calendar",year:"2030",interval:"A cada década",alt:"Calendário com o ano 2030. Intervalo entre revisões: uma década."}
  },
  {
    id:"p1-c1-15",skill:"maior-numero-par",level:"consolidacao",pages:[18,26,29],
    story:"Use os algarismos 0, 3, 5 e 8 uma única vez para formar um código de quatro algarismos.",
    question:"Qual é o maior número par que pode ser formado?",
    choices:["8 503","8 350","8 530","5 830"],correct:2,
    hint:"Um número par termina em 0, 2, 4, 6 ou 8. Escolha o maior algarismo possível em cada ordem, começando pelo milhar.",
    explanation:"8 530 é par, pois termina em 0. Com 8 no milhar, 5 na centena e 3 na dezena, formamos o maior número par possível.",
    art:{type:"digits",values:["0","3","5","8"],alt:"Quatro fichas com os algarismos 0, 3, 5 e 8. Cada ficha deve ser usada uma vez."}
  }
];
