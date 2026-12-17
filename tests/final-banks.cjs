'use strict';

// Small, self-contained equivalents of the published banks. The checked-in
// legacy multiplication/division sets do not represent the live subjects.
const definitions={
  soma:['soma','Números','place'],
  subtracao:['mapas','Mapas e figuras','mapas'],
  multiplicacao:['adsub','Adição e subtração','operacoes'],
  divisao:['tempo','Medidas de tempo','tempo'],
  nucleo:['real','Calcular para economizar','real']
};
function finalBanks(){
  const banks={};
  for(const [planet,[prefix,title,type]] of Object.entries(definitions)){
    const questions=Array.from({length:300},(_,i)=>{
      const position=1+Math.floor(i/20),variant=1+i%20;
      const id=prefix+'-p'+position+'-v'+variant;
      const pair=planet==='nucleo'&&position===13;
      return {
        id,version:'banco-1',position,difficulty:['easy','medium','hard'][Math.floor(i/100)],
        story:'Contexto '+id,prompt:pair&&variant<=10?'Quanto falta para empatar?':'Pergunta '+id,
        ...(pair?{skill:'economias-em-dupla'}:{}),art:{type,alt:'Figura '+id},
        choices:[0,1,2,3].map(n=>({id:'c'+n,text:String(n+1)})),
        answerId:'c'+i%4,explanation:'Comentário '+id
      };
    });
    banks[planet]={published:true,version:'contexto-v1',title,questions};
  }
  return banks;
}
function installBanks(data,banks=finalBanks()){
  for(const [id,bank] of Object.entries(banks))data.set('banks/'+id,bank);
  return banks;
}
module.exports={finalBanks,installBanks};
