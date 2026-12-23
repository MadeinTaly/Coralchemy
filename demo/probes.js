{
const now=()=>Date.now()/1000,it=(v,d=2)=>v==null?'nessuna':v.toFixed(d).replace('.',','),t0=now();
let cal={on:false,left_s:0,stable:false,samples:30,v7:1.512,v4:2.028,toff:0,slope:96.8,offset:1.7,health:0,remind:30,days:16,points:[{ok:false,ph:0,v:0},{ok:false,ph:0,v:0}]},calAt=0,seen=now()-60,ko=false,off=false;
const P=[{key:'ph',name:'pH',unit:'',dec:2,on:true,fault:false,alarm:0,ch:1,lo:null,hi:null,hyst:.05,minutes:10,min:0,max:14},{key:'temp',name:'Temperatura',unit:'°C',dec:1,on:true,fault:false,alarm:0,ch:0,lo:24,hi:27.5,hyst:.3,minutes:15,min:-10,max:80}];
const phAt=t=>8.14+.13*Math.sin((t%86400)/86400*2*Math.PI-1.9)+.012*Math.sin(t/900),tAt=t=>25.4+.45*Math.sin((t%86400)/86400*2*Math.PI-2.2)+.05*Math.sin(t/1300);
const rows=Array.from({length:432},(_,i)=>{const t=Math.round(t0-(431-i)*600);return i>200&&i<212?null:[t,+phAt(t).toFixed(2),+tAt(t).toFixed(2)]}).filter(Boolean);
const slope=()=>(cal.v4-cal.v7)/3,volt=()=>{const b=cal.points[0].ok?10:7;return cal.on?1.5031-(b-7)*.1698:cal.v7-(phAt(now())-7)*slope()};
const state=()=>{const s=Math.min(30,Math.floor(now()-seen)),v=ko?null:volt(),d=new Date();cal.samples=ko?0:s;cal.stable=!ko&&s>=30;cal.left_s=cal.on?Math.max(0,1800-(now()-calAt)):0;P[0].value=ko?null:7+(cal.v7-v)/slope();P[1].value=ko?null:tAt(now())+cal.toff;for(const p of P)p.fault=ko;
return{fw:'1.0.0',time_ok:true,time:d.toLocaleDateString('it',{day:'2-digit',month:'2-digit'})+' '+d.toTimeString().slice(0,5),now:Math.round(now()),adc:!ko,rssi:-61,uptime_s:Math.round(now()-t0+93600),probes:P,v:ko?[null,null,null,null]:[1.641,v,.012,1.6498],span:ko?[null,null,null,null]:[.0011,s<30?.02:.0032,.0009,.0004],cal,nodes:[{node:'doser',title:'Dosatore',ip:'192.168.1.60',fw:'0.3.0',level:0,text:'Prossima dose alle 18:00',age_s:4,uptime_s:9000,via:'entrambe'},{node:'lamp',title:'Lampada',ip:'192.168.1.61',fw:'1.5.1',level:0,text:'Tramonto',age_s:400,uptime_s:9000,via:''}]}};
const J=(o,s=200)=>new Response(JSON.stringify(o),{status:s}),bad=e=>J({error:e},400),q=(question,action,serious=false)=>J({confirm:1,question,action,serious},409);
window.fetch=async(u,o)=>{if(off)throw new TypeError('rete');await new Promise(r=>setTimeout(r,20));if(u.startsWith('/log'))return new Response('23/12 09:00:01 avvio 1.0.0, causa 1\n23/12 09:00:06 WiFi connesso\n23/12 09:00:08 ora acquisita\n');
if(u.startsWith('/api/history')){const s=+u.split('=')[1],e=Math.min(s+60,rows.length);return J({cols:['ph','temp'],seq:rows.length,next:e,rows:rows.slice(s,e)})}
if(!o||!o.body)return J(state());const b=JSON.parse(o.body);state();
if(u=='/api/probe'){const p=P.find(p=>p.key==b.key);if(b.lo!=null&&b.hi!=null&&b.hi-b.lo<=2*b.hyst)return bad('minimo e massimo troppo vicini');if(p.on&&!b.on&&!b.confirm)return q('Spegnere '+p.name+'? Sparisce anche da Home Assistant e dagli altri dispositivi, e non arrivano più avvisi.','Spegni');for(const k of['on','lo','hi','hyst','minutes'])p[k]=b[k]}
if(u=='/api/cal/start'){if(!b.confirm)return q('Iniziare la taratura? Per tutta la durata il pH sparisce da Home Assistant, dal dosatore e dallo storico, e i suoi avvisi tacciono.','Inizia');cal.on=true;calAt=seen=now();cal.points=[{ok:false},{ok:false}]}
if(u=='/api/cal/point'){if(!cal.stable)return bad('lettura non ancora ferma: aspetta 30 secondi');if(!(b.ph>=1&&b.ph<=13))return bad('pH della busta fra 1 e 13');if(b.step==2&&Math.abs(b.ph-cal.points[0].ph)<2)return bad('le due buste devono distare almeno 2 pH');cal.points[b.step-1]={ok:true,ph:b.ph,v:volt()};seen=now()}
if(u=='/api/cal/save'){const[x,y]=cal.points,s=(x.v-y.v)/(y.ph-x.ph);if(!b.confirm)return q('Salvare la taratura? Pendenza '+it(s/.17748*100,0)+'%: sonda in buono stato. Con la taratura nuova la lettura attuale diventa pH '+it(10)+'.','Salva taratura');cal.v7=x.v-s*(7-x.ph);cal.v4=cal.v7+3*s;cal.slope=s/.17748*100;cal.offset=(cal.v7-1.5)*1000;cal.days=0;cal.on=false}
if(u=='/api/cal/cancel')cal.on=false;
if(u=='/api/cal/temp'){if(!b.confirm)return q('Correggere la temperatura da '+it(P[1].value)+' a '+it(b.ref)+' °C?','Correggi');cal.toff+=b.ref-P[1].value}
if(u=='/api/cal/set'){if(!b.confirm)return q('Sostituire la taratura attuale con questi valori?','Sostituisci',true);Object.assign(cal,b.factory?{v7:1.5,v4:2.03244,toff:0}:{v7:b.v7,v4:b.v4,toff:b.toff})}
return J(state())};
window.SIM=(k)=>{if(k=='wait')seen-=30;if(k=='ko')ko=!ko;if(k=='off')off=!off;if(k=='old'){cal.days=cal.days>30?16:41;cal.health=cal.health?0:1;cal.slope=cal.health?90:96.8}if(k=='al')P[0].alarm=P[0].alarm?0:-1};
}
