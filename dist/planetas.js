"use strict";
const MOON_SURFACE={cor:[.51,.55,.63],airless:true};
const WORLDS = [
  {
    id:"soma", nome:"Números", prefixo:"Planeta dos", destino:"ao planeta dos Números", cor:[.29,.71,.86], rot:.44, eixo:-.13, radius:.92, spin:.073,
    moons:[{radius:.23, orbit:1.68, period:40, phase:-2.20, tilt:.21}],
    questionVersion:PLANET_ONE_VERSION,legacyQuestionCount:3,
    perguntas:PLANET_ONE_QUESTIONS.map(q=>[q.story+" "+q.question,q.choices,q.choices[q.correct],q.hint,q.explanation])
  },
  {
    id:"subtracao", nome:"Subtração", prefixo:"Planeta da", destino:"à Subtração", cor:[.38,.80,1], rot:.53, eixo:.18, radius:1.00, spin:.061, ice:true,
    perguntas:[
      ["A nave começou o voo com 63 unidades de energia e usou 28. Quantas restaram?",[45,41,35,31],35,"Retire 20 de 63. Depois retire mais 8.","63 − 20 − 8 = 35 unidades."],
      ["De 90 amostras de gelo, 34 seguiram para análise. Quantas ficaram no compartimento?",[56,64,54,66],56,"Retire primeiro 30 e depois 4.","90 − 34 = 56 amostras."],
      ["O salto até o próximo sinal tem 120 km. A nave já percorreu 47 km. Quantos quilômetros faltam?",[83,67,77,73],73,"De 47 até 50 faltam 3. De 50 até 120 faltam 70.","120 − 47 = 73 km."]
    ]
  },
  {
    id:"multiplicacao", nome:"Multiplicação", prefixo:"Planeta da", destino:"à Multiplicação", cor:[.49,.82,.62], rot:.59, eixo:-.17, radius:1.12, spin:.055,
    moons:[
      {radius:.25, orbit:1.85, period:38, phase:-2.35, tilt:-.15},
      {radius:.18, orbit:2.55, period:58, phase:.38, tilt:.27}
    ],
    perguntas:[
      ["A equipe separou 4 caixas com 6 cristais em cada uma. Quantos cristais serão transportados?",[10,20,24,30],24,"São quatro grupos iguais de seis.","4 × 6 = 24 cristais."],
      ["Cada volta ao planeta rende 7 fotos. Quantas fotos a sonda faz em 3 voltas?",[21,10,24,28],21,"Junte três grupos de sete fotos.","3 × 7 = 21 fotos."],
      ["Há 5 fileiras de sensores, com 8 sensores em cada uma. Quantos sensores existem ao todo?",[35,45,13,40],40,"Conte de oito em oito até a quinta fileira.","5 × 8 = 40 sensores."]
    ]
  },
  {
    id:"divisao", nome:"Divisão", prefixo:"Planeta da", destino:"à Divisão", cor:[.72,.54,1], rot:.62, eixo:-.13, radius:.98, spin:.064, rings:true,
    perguntas:[
      ["A nave distribui 24 sondas igualmente por 4 rotas. Quantas sondas seguem por rota?",[4,5,6,8],6,"Procure o número que, multiplicado por 4, resulta em 24.","24 ÷ 4 = 6 sondas por rota."],
      ["A equipe guarda 35 amostras em 5 caixas iguais. Quantas amostras vão em cada caixa?",[5,7,6,8],7,"Quantos grupos de 5 cabem em 35?","35 ÷ 5 = 7 amostras."],
      ["São 32 minutos de observação divididos igualmente entre 8 setores. Quantos minutos cabem a cada setor?",[3,4,6,8],4,"Que número vezes 8 dá 32?","32 ÷ 8 = 4 minutos por setor."]
    ]
  },
  {
    id:"nucleo", nome:"Desafio final", prefixo:"", destino:"ao desafio final", cor:[.51,.57,.95], rot:.47, eixo:.21, radius:1.10, spin:.050, lava:true,
    moons:[{radius:.29, orbit:1.97, period:46, phase:2.48, tilt:-.22}],
    perguntas:[
      ["A nave trouxe 3 caixas com 8 cristais em cada uma e encontrou mais 6 cristais. Quantos tem agora?",[24,27,30,38],30,"Encontre o total das três caixas antes de juntar os seis cristais.","3 × 8 + 6 = 30 cristais."],
      ["Dos 48 sensores, 12 ficaram na nave. Os demais foram repartidos igualmente entre 6 sondas. Quantos sensores recebeu cada sonda?",[4,6,8,10],6,"Tire os 12 que ficaram e divida o que sobrou por 6.","48 − 12 = 36 e 36 ÷ 6 = 6 sensores."],
      ["A tripulação fez 4 voltas de 9 km e depois percorreu mais 15 km. Qual foi a distância total?",[36,45,51,60],51,"Calcule a distância das quatro voltas e junte os 15 km finais.","4 × 9 + 15 = 36 + 15 = 51 km."]
    ]
  }
];

const WORKSHOP_INDEX=WORLDS.length;
const DESTINATIONS=[...WORLDS,{
  id:"oficina", nome:"Oficina da nave", prefixo:"Asteroide", destino:"à oficina da nave",
  radius:.93, hullFactor:1.62
}];
