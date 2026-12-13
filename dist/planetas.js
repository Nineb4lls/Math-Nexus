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
    id:"subtracao", nome:"Mapas e figuras", prefixo:"Planeta de", destino:"ao planeta de Mapas e figuras", cor:[.38,.80,1], rot:.53, eixo:.18, radius:1.00, spin:.061, ice:true,
    perguntas:[
      ["Qual casa fica bem em frente à casa 6, do outro lado da rua?",[3,1,7,5],7,"Olhe na mesma coluna.","A casa 7 está na outra calçada, em frente à casa 6."],
      ["Qual placa manda virar à direita, sem oferecer outra opção?",[1,2,3,4],2,"Siga a ponta da seta.","A seta da placa 2 faz a curva à direita."],
      ["A estrela está na linha 3. Qual é o número da linha logo abaixo dela?",[4,2,3,1],2,"Veja os números à esquerda da malha.","A linha 2 fica logo abaixo da linha 3."]
    ]
  },
  {
    id:"multiplicacao", nome:"Adição e subtração", prefixo:"Planeta de", destino:"ao planeta de Adição e subtração", cor:[.49,.82,.62], rot:.59, eixo:-.17, radius:1.12, spin:.055,
    moons:[
      {radius:.25, orbit:1.85, period:38, phase:-2.35, tilt:-.15},
      {radius:.18, orbit:2.55, period:58, phase:.38, tilt:.27}
    ],
    perguntas:[
      ["Quantas estrelas há nas duas fileiras juntas?",[6,7,8,9],8,"Conte as estrelas das duas fileiras.","6 + 2 = 8 estrelas."],
      ["Os dois pratos valem o mesmo. Que número falta no prato da direita?",[2,3,4,5],3,"Calcule primeiro o valor do lado esquerdo.","18 + 9 = 27 e 30 − 3 = 27."],
      ["Qual é a soma depois de fazer as trocas?",[311,321,411,421],421,"Comece somando as unidades.","163 + 258 = 421. Troque 10 unidades por 1 dezena e 10 dezenas por 1 centena."]
    ]
  },
  {
    id:"divisao", nome:"Medidas de tempo", prefixo:"Planeta de", destino:"ao planeta de Medidas de tempo", cor:[.72,.54,1], rot:.62, eixo:-.13, radius:.98, spin:.064, rings:true,
    perguntas:[
      ["A nave distribui 24 sondas igualmente por 4 rotas. Quantas sondas seguem por rota?",[4,5,6,8],6,"Procure o número que, multiplicado por 4, resulta em 24.","24 ÷ 4 = 6 sondas por rota."],
      ["A equipe guarda 35 amostras em 5 caixas iguais. Quantas amostras vão em cada caixa?",[5,7,6,8],7,"Quantos grupos de 5 cabem em 35?","35 ÷ 5 = 7 amostras."],
      ["São 32 minutos de observação divididos igualmente entre 8 setores. Quantos minutos cabem a cada setor?",[3,4,6,8],4,"Que número vezes 8 dá 32?","32 ÷ 8 = 4 minutos por setor."]
    ]
  },
  {
    id:"nucleo", nome:"Calcular para economizar", prefixo:"", destino:"ao planeta Calcular para economizar", cor:[.51,.57,.95], rot:.47, eixo:.21, radius:1.10, spin:.050, lava:true,
    moons:[{radius:.29, orbit:1.97, period:46, phase:2.48, tilt:-.22}],
    perguntas:[
      ["A nave trouxe 3 caixas com 8 cristais em cada uma e encontrou mais 6 cristais. Quantos tem agora?",[24,27,30,38],30,"Encontre o total das três caixas antes de juntar os seis cristais.","3 × 8 + 6 = 30 cristais."],
      ["Dos 48 sensores, 12 ficaram na nave. Os demais foram repartidos igualmente entre 6 sondas. Quantos sensores recebeu cada sonda?",[4,6,8,10],6,"Tire os 12 que ficaram e divida o que sobrou por 6.","48 − 12 = 36 e 36 ÷ 6 = 6 sensores."],
      ["A tripulação fez 4 voltas de 9 km e depois percorreu mais 15 km. Qual foi a distância total?",[36,45,51,60],51,"Calcule a distância das quatro voltas e junte os 15 km finais.","4 × 9 + 15 = 36 + 15 = 51 km."]
    ]
  }
];

// The final challenge uses the authenticated banks and viewing history.
function nexusExpedition(){
  const params=new URLSearchParams(location.hash.slice(1));
  return globalThis.parent!==globalThis||globalThis.MATH_NEXUS_CONFIG?.integrated===true||
    params.has("nexus_code")||params.has("connect")||params.has("nexus");
}
if(typeof location==="undefined"||nexusExpedition()){
  WORLDS.push({id:"final",nome:"Desafio final",prefixo:"Planeta do",destino:"ao desafio final",
    cor:[.98,.66,.22],rot:.25,eixo:-.26,radius:1.23,spin:.067,moons:[],perguntas:Array(24)});
}
const WORKSHOP_INDEX=WORLDS.length;
const DESTINATIONS=[...WORLDS,{
  id:"oficina", nome:"Oficina da nave", prefixo:"Asteroide", destino:"à oficina da nave",
  radius:.93, hullFactor:1.62
}];
