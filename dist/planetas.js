"use strict";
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
      {terrain:"brasa",radius:.25, orbit:1.85, period:38, phase:-2.35, tilt:-.15},
      {terrain:"geada",radius:.18, orbit:2.55, period:58, phase:.38, tilt:.27}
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
    moons:[{terrain:"ouro",radius:.29, orbit:1.97, period:46, phase:2.48, tilt:-.22}],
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
    cor:[.98,.66,.22],rot:.25,eixo:-.26,radius:1.23,spin:.067,moons:[],perguntas:Array(32)});
}
// The three journeys share a texture catalogue, independent of the active orbits.
// A moon without a custom terrain keeps the original cratered rock.
const MOON_SURFACES=new Map([
  {id:"classica",cor:[.51,.55,.63]},
  {id:"brasa",cor:[1,.34,.11],lava:true},
  {id:"geada",cor:[.55,.91,1],ice:true},
  {id:"ouro",cor:[1,.75,.30],ice:true},
  {id:"dunas",cor:[1,.64,.32]},
  {id:"agata",cor:[1,.57,.84],ice:true},
  {id:"prisma",cor:[.28,1,.95],ice:true},
  {id:"jade",cor:[.68,.94,.42]},
  {id:"abissal",cor:[.19,.68,1],ice:true}
].map((surface,index)=>[surface.id,{
  ...surface,airless:true,textureIndex:WORLDS.length+index,file:index?"lua-"+surface.id:"lua"
}]));
const moonSurface=moon=>MOON_SURFACES.get(moon.terrain)??MOON_SURFACES.get("classica");

// The authenticated journey and the renderer's texture catalog keep their original
// indices. Travel changes only the destinations drawn on the current chart.
const SECOND_SYSTEM_WORLDS=[
  {
    id:"e2-reta",nome:"Ao infinito e além",prefixo:"Planeta",destino:"ao planeta Ao infinito e além",
    activities:["ordem","saltos","sequencia"],
    surface:"soma",cor:[.25,.98,.87],palette:[.04,.91,.79, .49,.05,.10, .47,.11,.16],rot:.64,eixo:.22,radius:1.10,spin:.063,
    moons:[
      {id:"e2-saltos",terrain:"dunas",label:"Cálculos na reta",activities:["saltos"],radius:.26,orbit:1.92,period:46,phase:-.64,tilt:.22},
      {id:"e2-sequencia",terrain:"agata",label:"Sequências numéricas",activities:["sequencia"],radius:.22,orbit:2.54,period:62,phase:2.51,tilt:-.14}
    ]
  },
  {
    id:"e2-formas",nome:"Meu projeto de papel",prefixo:"Planeta",destino:"ao planeta Meu projeto de papel",
    activities:["solido","molde","plana"],
    surface:"subtracao",cor:[1,.61,.37],palette:[0,.06,.92, 0,.82,.12, 1.09,.02,0],rot:.28,eixo:-.26,radius:1.04,spin:.076,ice:true,
    moons:[
      {id:"e2-solidos",terrain:"prisma",label:"Sólidos e planificações",activities:["solido","molde"],radius:.24,orbit:1.8,period:42,phase:-1.65,tilt:.14},
      {id:"e2-planas",label:"Figuras planas",activities:["plana"],radius:.26,orbit:2.46,period:58,phase:1.49,tilt:-.22}
    ]
  },
  {
    id:"e2-medidas",nome:"Ao redor e dentro das figuras",prefixo:"Planeta",destino:"ao planeta Ao redor e dentro das figuras",
    activities:["comprimento","perimetro","area"],
    surface:"multiplicacao",cor:[.89,.59,1],palette:[.21,0,.17, .80,0,.94, .02,.84,0],rot:.15,eixo:.29,radius:1.16,spin:.052,
    moons:[
      {id:"e2-comprimento",terrain:"jade",label:"Medidas de comprimento",activities:["comprimento"],radius:.27,orbit:1.98,period:48,phase:-.89,tilt:.26},
      {id:"e2-malha",terrain:"abissal",label:"Área e perímetro",activities:["perimetro","area"],radius:.23,orbit:2.64,period:66,phase:2.36,tilt:-.29}
    ]
  },
  {
    id:"e2-final",nome:"Desafio final",prefixo:"Planeta do",destino:"ao desafio final da Etapa 2",
    final:true,
    surface:"nucleo",cor:[1,.75,.29],palette:[1,.29,0, .06,.81,0, 0,0,.77],rot:.32,eixo:-.18,radius:1.32,spin:.044,rings:true,lava:true,moons:[]
  }
].map(world=>({...world,textureIndex:WORLDS.findIndex(source=>source.id===world.surface)}));
// The third system uses the connected question banks.
const THIRD_SYSTEM_WORLDS=[
  {
    id:"e3-p1",nome:"Adicionando muitas vezes",prefixo:"Planeta",destino:"ao planeta Adicionando muitas vezes",
    surface:"soma",cor:[1,.49,.56],palette:[1.06,.16,.38, .06,.55,.20, 0,.03,.74],rot:.31,eixo:.18,radius:1.06,spin:.068,
    moons:[{id:"e3-p1-l1",label:"Problemas de multiplicação",radius:.26,orbit:1.93,period:42,phase:-.74,tilt:.23}]
  },
  {
    id:"e3-p2",nome:"Distribuir ou agrupar, vamos tentar?",prefixo:"Planeta",destino:"ao planeta Distribuir ou agrupar, vamos tentar?",
    surface:"multiplicacao",cor:[.35,1,.81],palette:[.18,.24,.15, .26,1.13,.32, .06,.02,1.12],rot:.51,eixo:-.25,radius:1.12,spin:.052,
    moons:[{id:"e3-p2-l1",label:"Partes e problemas de divisão",terrain:"dunas",radius:.27,orbit:2.04,period:47,phase:2.47,tilt:-.26}]
  },
  {
    id:"e3-p3",nome:"Comidas, bebidas e medidas",prefixo:"Planeta",destino:"ao planeta Comidas, bebidas e medidas",
    surface:"divisao",cor:[.68,.54,1],palette:[.32,.05,.64, .08,.71,.15, .52,.04,.68],rot:.43,eixo:.24,radius:1.18,spin:.058,
    moons:[
      {id:"e3-p3-l1",label:"Medidas de massa",terrain:"ouro",radius:.25,orbit:1.97,period:45,phase:-.81,tilt:.22},
      {id:"e3-p3-l2",label:"Medidas de capacidade",terrain:"prisma",radius:.22,orbit:2.65,period:63,phase:2.36,tilt:-.21}
    ]
  },
  {
    id:"e3-p4",nome:"Jogando dados",prefixo:"Planeta",destino:"ao planeta Jogando dados",
    surface:"subtracao",cor:[.43,.67,1],palette:[.53,.04,.06, .05,.48,.06, 0,.18,1.05],rot:.62,eixo:-.16,radius:1.03,spin:.072,ice:true,
    moons:[{id:"e3-p4-l1",label:"Tabelas e gráficos",terrain:"brasa",radius:.25,orbit:1.92,period:44,phase:-.69,tilt:.25}]
  },
  {
    id:"e3-final",nome:"Desafio final",prefixo:"Planeta do",destino:"ao desafio final da Etapa 3",final:true,
    surface:"nucleo",cor:[1,.74,.40],palette:[1.18,.28,.02, .42,.91,.22, .24,.09,.61],rot:.36,eixo:-.31,radius:1.36,spin:.045,
    lava:true,rings:true,moons:[]
  }
].map(world=>({...world,textureIndex:WORLDS.findIndex(source=>source.id===world.surface)}));
const WORKSHOP_DESTINATION={
  id:"oficina", nome:"Oficina da nave", prefixo:"Asteroide", destino:"à oficina da nave",
  radius:.93, hullFactor:1.62
};
let WORKSHOP_INDEX=WORLDS.length;
let DESTINATIONS=[...WORLDS,WORKSHOP_DESTINATION];
