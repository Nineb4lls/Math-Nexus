'use strict';

// Built-in lesson sets for installations without a published Firebase bank.
// Each position has ten fixed variants so IDs remain stable in saved attempts.
const titles={soma:'Números até 9 999',subtracao:'Subtração',multiplicacao:'Multiplicação',divisao:'Divisão',nucleo:'Desafio final'};
const fmt=n=>String(n).replace(/\B(?=(\d{3})+(?!\d))/g,' ');
function numbers(position,v){
  const d=2+v%8,base=1000+v*701, hundreds=1+v%9;
  const n=base+position*13;
  switch(position){
    case 1:return [`A nave transporta ${v+2} caixas com dez cristais em cada uma. Quantos cristais há ao todo?`,(v+2)*10];
    case 2:return [`Cada placa vale 100 unidades. Quantas unidades valem ${v+1} placas juntas?`,(v+1)*100];
    case 3:return [`O contador mostra ${fmt(998+v*100)}. Que número vem logo depois?`,999+v*100];
    case 4:return [`No registro ${fmt(1000+v*100+d*10+1)}, quanto vale o algarismo que ocupa a casa das dezenas?`,d*10];
    case 5:return [`No ábaco há ${d} milhares, ${hundreds} centenas, nenhuma dezena e ${1+v%7} unidades. Que número ele representa?`,1000*d+hundreds*100+1+v%7];
    case 6:return [`A base recebeu ${fmt(d*1000)} + ${hundreds*100} + ${v+1} amostras. Qual é o total?`,d*1000+hundreds*100+v+1];
    case 7:return [`Complete a composição: ${fmt(n)} = ${fmt(Math.floor(n/100)*100)} + ___. Qual é a parcela que falta?`,n%100];
    case 8:return [`O painel marca ${fmt(n)}. Apenas o algarismo das centenas aumenta uma unidade. Que número aparece agora?`,n+100];
    case 9:return [`O código é formado por ${d} × 1 000 + ${hundreds} × 100 + ${v%7+2} × 10. Qual é o código?`,1000*d+100*hundreds+10*(v%7+2)];
    case 10:return [`A próxima caixa tem a etiqueta ${fmt(1000+v*800)}. Qual era a etiqueta imediatamente anterior?`,999+v*800];
    case 11:return [`As sondas registraram ${fmt(n+21)}, ${fmt(n+12)} e ${fmt(n+20)} sinais. Quantos sinais a sonda com o registro intermediário recebeu?`,n+20];
    case 12:return [`As etiquetas são ${fmt(n+90)}, ${fmt(n+9)}, ${fmt(n+99)} e ${fmt(n+19)}. Qual fica em segundo lugar na ordem crescente?`,n+19];
    case 13:return [`O painel segue um padrão: ${fmt(n)}, ${fmt(n+200)}, ___, ${fmt(n+600)}. Qual número falta?`,n+400];
    case 14:return [`Uma sonda passou pela estação em ${2010+v}. Ela volta a cada década. Em que ano será a terceira passagem, contando a primeira?`,2030+v];
    default:{
      const digits=[[0,3,5,8],[0,1,7,4],[0,3,9,2],[0,1,5,6],[0,7,3,6],[0,1,9,8],[0,5,9,4],[0,7,1,2],[0,5,7,6],[0,9,3,4]][v];
      return [`Use cada ficha uma vez: ${digits.join(', ')}. Qual é o maior número par de quatro algarismos que você pode formar?`,Number([...digits].sort((a,b)=>b-a).join(''))];
    }
  }
}

function operation(planet,p,v){
  if(planet==='soma')return numbers(p,v);
  const tier=Math.floor((p-1)/5),a=2+v+p,b=2+(p-1)%5+tier,c=2+v%3;
  const slot=(p-1)%5;
  if(planet==='subtracao'){
    const start=23+p*3+v*2+tier*90,used=b+v+7;
    const reserve=tier===2?c:0;
    const stories=[
      `Havia ${start} amostras. A equipe enviou ${used} para a Terra.`,
      `O tanque comporta ${start} litros e já tem ${used} litros.`,
      `A rota tem ${start} km e a nave percorreu ${used} km.`,
      `A sonda azul recebeu ${start} sinais e a verde recebeu ${used}.`,
      `Das ${start} peças do estoque, ${used} estão na oficina.`];
    const prompts=['Quantas amostras ficaram?','Quantos litros ainda cabem?','Quantos quilômetros faltam?','Quantos sinais a azul recebeu a mais?','Quantas peças estão fora da oficina?'];
    if(reserve)return [`A missão começou com ${start} cristais. Usou ${used} no setor ${slot+1} e mais ${reserve} no retorno. Quantos sobraram?`,start-used-reserve];
    return [stories[slot]+' '+prompts[slot],start-used];
  }
  if(planet==='multiplicacao'){
    const items=['fotos','amostras','peças','baterias','antenas'][slot];
    const total=a*b;
    return tier===2?[`Há ${a} caixas com ${b} ${items} em cada uma. A base recebeu mais ${c} caixas iguais. Quantas ${items} há agora?`,(a+c)*b]:
      [`A equipe separou ${a} grupos de ${b} ${items}. Quantas ${items} foram separadas?`,total];
  }
  if(planet==='divisao'){
    const items=['amostras','peças','baterias','fichas','antenas'][slot];
    return tier===2?[`A equipe tem ${a*b+c} ${items}, reserva ${c} e reparte o restante igualmente entre ${b} bases. Quantas vão para cada base?`,a]:
      [`A nave reparte ${a*b} ${items} igualmente entre ${b} estações. Quantas ${items} recebe cada estação?`,a];
  }
  const total=a*b;
  return [
    [`Há ${a} caixas com ${b} cristais cada. A tripulação encontrou mais ${c} cristais. Quantos há ao todo?`,total+c],
    [`De ${total+c} baterias, a equipe reserva ${c}. As demais vão para ${b} sondas em partes iguais. Quantas ficam em cada sonda?`,a],
    [`A nave faz ${b} viagens de ${a} km e depois percorre mais ${c} km. Qual é a distância total?`,total+c],
    [`Um depósito tinha ${total+c} peças. Foram retiradas ${b} caixas com ${a} peças cada. Quantas peças sobraram?`,c],
    [`Cada sonda leva ${a} sensores. Há ${b+c} sondas, mas ${c} ficam na base. Quantos sensores partem?`,total]
  ][slot];
}

// Diagrams use only quantities visible in the question, never its answer.
function numeracyArt(position,prompt){
  const numbers=(prompt.match(/\d+(?: \d{3})*/g)||[]).map(s=>Number(s.replace(/ /g,'')));
  const [first,second]=numbers;
  const digits=n=>String(n).split('').map(Number);
  const cards=(type,values,label)=>({type,values,alt:label+': '+values.map(v=>v==='?'?'espaço a completar':v).join(', ')+'.'});
  switch(position){
    case 1:return {type:'tens',count:first,alt:first+' caixas com duas fileiras de cinco cristais em cada uma.'};
    case 2:return {type:'hundreds',count:second,alt:second+' placas de cem unidades cada.'};
    case 3:return cards('sequence',[fmt(first-1),fmt(first),'?'],'Contador');
    case 4:return {type:'place',digits:digits(first),highlight:2,alt:'Quadro de ordens do número '+fmt(first)+', com a dezena destacada.'};
    case 5:return {type:'abacus',digits:[first,second,0,numbers[2]],alt:'Ábaco com '+first+' peças no milhar, '+second+' na centena, nenhuma na dezena e '+numbers[2]+' na unidade.'};
    case 6:return {type:'expression',terms:numbers.map(fmt),alt:'Parcelas: '+numbers.map(fmt).join(' mais ')+'.'};
    case 10:return cards('sequence',['?',fmt(first),fmt(first+1)],'Etiquetas de caixas consecutivas');
    case 11:case 12:return cards('cards',numbers.map(fmt),'Registros para comparar');
    case 13:return cards('sequence',[fmt(first),fmt(second),'?',fmt(numbers[2])],'Sequência do painel');
    case 15:return cards('digits',numbers.map(String),'Fichas disponíveis');
    default:return null;
  }
}

function builtInBank(planet){
  if(planet==='soma')return require('./numeros-300.json');
  if(!Object.hasOwn(titles,planet))return null;
  const questions=Array.from({length:150},(_,i)=>{
    const position=Math.floor(i/10)+1,v=i%10;
    const [prompt,answer]=operation(planet,position,v);
    const values=[answer,answer+1,answer+(answer<10?2:10),Math.max(0,answer-1)];
    if(values[3]===answer)values[3]=answer+3;
    const offset=(position+v)%4;
    const art=planet==='soma'?numeracyArt(position,prompt):null;
    return {...(art?{art}:{}),id:planet+'-p'+position+'-v'+(v+1),version:'v1',position,difficulty:['easy','medium','hard'][Math.floor((position-1)/5)],
      prompt,choices:values.map((_,j)=>({id:'c'+j,text:fmt(values[(j+4-offset)%4])})),answerId:'c'+offset};
  });
  return {published:true,version:'base-v1',title:titles[planet],questions};
}
module.exports={builtInBank};
