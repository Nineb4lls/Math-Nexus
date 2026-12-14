"use strict";
// Offline sample only. Preserve the answer positions used by local progress.
const PLANET_ONE_VERSION="3ano-capitulo1-v1";
const PLANET_ONE_QUESTIONS=[
  {
    "id": "soma-p1-v1",
    "skill": "agrupamento-dezena",
    "level": "inicial",
    "pages": [
      9
    ],
    "story": "Na oficina do Zenith, Lia separou parafusos para prender as asas da nave. Cada caixa tem 10 unidades.",
    "question": "Quantos parafusos Lia separou para as asas?",
    "choices": [
      "10",
      "20",
      "2",
      "30"
    ],
    "correct": 1,
    "hint": "",
    "explanation": "",
    "art": {
      "type": "tens",
      "alt": "2 grupos de 10",
      "count": 2
    }
  },
  {
    "id": "soma-p2-v2",
    "skill": "agrupamento-milhar",
    "level": "inicial",
    "pages": [
      9,
      10
    ],
    "story": "Para contar fotos de Marte, Hugo usou uma placa para cada 100 fotos arquivadas.",
    "question": "Quantas fotos de Marte Hugo arquivou?",
    "choices": [
      "200",
      "30",
      "400",
      "300"
    ],
    "correct": 3,
    "hint": "",
    "explanation": "",
    "art": {
      "type": "hundreds",
      "alt": "3 grupos de 100",
      "count": 3
    }
  },
  {
    "id": "soma-p3-v2",
    "skill": "sucessor-passagem-milhar",
    "level": "inicial",
    "pages": [
      10
    ],
    "story": "Caio organizou as fotos de Saturno em ordem crescente. A numeração aumenta de um em um.",
    "question": "Qual é o número da foto que vem logo depois da foto 1.099?",
    "choices": [
      "1.100",
      "1.099",
      "1.090",
      "1.098"
    ],
    "correct": 0,
    "hint": "",
    "explanation": "",
    "art": {
      "type": "sequence",
      "alt": "1.098   •   1.099   •   ?",
      "values": [
        "1.098",
        "1.099",
        "?"
      ]
    }
  },
  {
    "id": "soma-p4-v4",
    "skill": "valor-posicional",
    "level": "inicial",
    "pages": [
      11,
      12,
      29
    ],
    "story": "No painel da turma, Leo destacou o 7 no total de crateras no mapa lunar.",
    "question": "Quantas crateras o 7 representa nessa posição?",
    "choices": [
      "700",
      "7",
      "70",
      "7.000"
    ],
    "correct": 2,
    "hint": "",
    "explanation": "",
    "art": {
      "type": "place",
      "alt": "1.278",
      "digits": [
        1,
        2,
        7,
        8
      ],
      "highlight": 2
    }
  },
  {
    "id": "soma-p5-v5",
    "skill": "composicao-abaco-zero",
    "level": "intermediario",
    "pages": [
      11,
      14,
      16
    ],
    "story": "A turma contou as amostras do robô de Marte e marcou o total no ábaco.",
    "question": "Quantas amostras a turma contou?",
    "choices": [
      "5.304",
      "5.034",
      "5.043",
      "5.340"
    ],
    "correct": 0,
    "hint": "",
    "explanation": "",
    "art": {
      "type": "abacus",
      "alt": "Peças em UM, C, D e U: [5, 3, 0, 4]",
      "digits": [
        5,
        3,
        0,
        4
      ]
    }
  },
  {
    "id": "soma-p6-v6",
    "skill": "decomposicao-aditiva",
    "level": "intermediario",
    "pages": [
      11,
      16
    ],
    "story": "A turma dividiu a contagem de cristais da missão em três partes.",
    "question": "Quantos cristais a turma registrou no total?",
    "choices": [
      "5.500",
      "6.300",
      "5.080",
      "5.580"
    ],
    "correct": 3,
    "hint": "",
    "explanation": "",
    "art": {
      "type": "expression",
      "alt": "500 + 5.000 + 80",
      "terms": [
        "500",
        "5.000",
        "80"
      ]
    }
  },
  {
    "id": "soma-p7-v7",
    "skill": "leitura-numeros",
    "level": "intermediario",
    "pages": [
      11,
      15
    ],
    "story": "A meta é reunir 4.840 cartões do Sistema Solar. A primeira equipe já conseguiu 4.000.",
    "question": "Quantos cartões ainda faltam para a equipe atingir a meta?",
    "choices": [
      "740",
      "840",
      "850",
      "4.840"
    ],
    "correct": 1,
    "hint": "",
    "explanation": "",
    "art": {
      "type": "expression",
      "alt": "4.000 + ?",
      "terms": [
        "4.000",
        "?"
      ]
    }
  },
  {
    "id": "soma-p8-v8",
    "skill": "escrita-numeros",
    "level": "intermediario",
    "pages": [
      13,
      15
    ],
    "story": "O painel mostra o número de mensagens do satélite. Só o algarismo das centenas mudou. Ele diminuiu uma unidade.",
    "question": "Quantas mensagens do satélite ficaram registradas?",
    "choices": [
      "3.572",
      "3.462",
      "3.372",
      "3.471"
    ],
    "correct": 2,
    "hint": "",
    "explanation": "",
    "art": {
      "type": "place",
      "alt": "3.472",
      "digits": [
        3,
        4,
        7,
        2
      ],
      "highlight": 1
    }
  },
  {
    "id": "soma-p9-v9",
    "skill": "composicao-adicao-multiplicacao",
    "level": "intermediario",
    "pages": [
      13
    ],
    "story": "O robô lunar empilhou peças. Foram 2 caixas de mil, 3 pacotes de cem e 5 grupos de dez.",
    "question": "Quantas peças o robô empilhou?",
    "choices": [
      "2.300",
      "2.350",
      "2.035",
      "2.530"
    ],
    "correct": 1,
    "hint": "",
    "explanation": "",
    "art": {
      "type": "expression",
      "alt": "2 × 1.000 + 3 × 100 + 5 × 10",
      "terms": [
        "2 × 1.000",
        "3 × 100",
        "5 × 10"
      ]
    }
  },
  {
    "id": "soma-p10-v10",
    "skill": "antecessor-passagem-milhar",
    "level": "intermediario",
    "pages": [
      19,
      20,
      27
    ],
    "story": "Caio organizou as caixas de amostras lunares em ordem crescente. A numeração aumenta de um em um.",
    "question": "Qual é o número da caixa que vem logo antes da caixa 9.000?",
    "choices": [
      "8.999",
      "9.009",
      "9.001",
      "9.000"
    ],
    "correct": 0,
    "hint": "",
    "explanation": "",
    "art": {
      "type": "sequence",
      "alt": "?   •   9.000   •   9.001",
      "values": [
        "?",
        "9.000",
        "9.001"
      ]
    }
  },
  {
    "id": "soma-p11-v11",
    "skill": "comparacao-numeros",
    "level": "intermediario",
    "pages": [
      23,
      24,
      26
    ],
    "story": "O painel mostra os totais de quilômetros percorridos em três voos simulados.",
    "question": "Quantos quilômetros a nave percorreu no segundo voo mais longo?",
    "choices": [
      "7.069",
      "6.978",
      "6.968",
      "6.979"
    ],
    "correct": 3,
    "hint": "",
    "explanation": "",
    "art": {
      "type": "cards",
      "alt": "6.979   •   6.968   •   7.069",
      "values": [
        "6.979",
        "6.968",
        "7.069"
      ]
    }
  },
  {
    "id": "soma-p12-v12",
    "skill": "ordenacao-crescente",
    "level": "consolidacao",
    "pages": [
      23,
      24
    ],
    "story": "Ravi vai organizar as amostras da Lua pelo número de cada etiqueta, do maior para o menor.",
    "question": "Qual é o número da terceira amostra nessa ordem?",
    "choices": [
      "4.702",
      "4.692",
      "4.612",
      "4.602"
    ],
    "correct": 2,
    "hint": "",
    "explanation": "",
    "art": {
      "type": "cards",
      "alt": "4.692   •   4.602   •   4.612   •   4.702",
      "values": [
        "4.692",
        "4.602",
        "4.612",
        "4.702"
      ]
    }
  },
  {
    "id": "soma-p13-v13",
    "skill": "sequencia-passo-200",
    "level": "consolidacao",
    "pages": [
      21,
      28
    ],
    "story": "A biblioteca recebe a mesma quantidade de livros por mês.",
    "question": "Quantos livros havia na biblioteca no fim do segundo mês?",
    "choices": [
      "4.383",
      "4.398",
      "4.413",
      "4.353"
    ],
    "correct": 0,
    "hint": "",
    "explanation": "",
    "art": {
      "type": "sequence",
      "alt": "4.353   •   ?   •   4.413   •   4.443",
      "values": [
        "4.353",
        "?",
        "4.413",
        "4.443"
      ]
    }
  },
  {
    "id": "soma-p14-v14",
    "skill": "contagem-decada",
    "level": "consolidacao",
    "pages": [
      21,
      22,
      26
    ],
    "story": "Na história de Ana, a inauguração da biblioteca do bairro aconteceu em 1975. Os preparativos começaram 3 décadas antes.",
    "question": "Em que ano começaram os preparativos para inaugurar a biblioteca?",
    "choices": [
      "1955",
      "1945",
      "1935",
      "1972"
    ],
    "correct": 1,
    "hint": "",
    "explanation": "",
    "art": {
      "type": "cards",
      "alt": "1975   •   1 década   •   10 anos",
      "values": [
        "1975",
        "1 década",
        "10 anos"
      ]
    }
  },
  {
    "id": "soma-p15-v15",
    "skill": "maior-numero-par",
    "level": "consolidacao",
    "pages": [
      18,
      26,
      29
    ],
    "story": "Sofia precisa formar o menor número par de quatro algarismos sem repetir fichas.",
    "question": "Qual número Sofia deve usar para descobrir a senha do baú da turma?",
    "choices": [
      "4.708",
      "8.740",
      "4.078",
      "4.780"
    ],
    "correct": 2,
    "hint": "",
    "explanation": "",
    "art": {
      "type": "digits",
      "alt": "8   •   4   •   7   •   0",
      "values": [
        "8",
        "4",
        "7",
        "0"
      ]
    }
  }
];
