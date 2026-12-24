/* TCKR terminal — ядро. Модулі: tf.js (таймфрейми), sources.js (біржі, DEX), book.js (стакан, ліквідації),
   translations.js (EN/UA), analytics.js (dataLayer). Графіки: lightweight-charts 4.1.3 (локальна копія). */
{
const LC=window.LightweightCharts,TK=window.TCKR||{},TFM=TK.tf,SRC=TK.src,BOOK=TK.book,DR=TK.draw;
const $=q=>document.querySelector(q),$$=q=>document.querySelectorAll(q);
const N=null;
const TOUCH=matchMedia('(pointer:coarse)').matches;
const track=(e,p)=>{try{window.trackEvent&&window.trackEvent(e,p)}catch(_){}};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* ---------- мова ---------- */
const DICT=window.I18N||{en:{}};
let LANG='en';
const t=(k,v)=>{let s=(DICT[LANG]&&DICT[LANG][k])??(DICT.en[k])??k;if(v)for(const x in v)s=s.split('{'+x+'}').join(v[x]);return s};
const ls={get:k=>{try{return localStorage.getItem(k)}catch(e){return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}}};
const consent=()=>ls.get('tckr_consent');
function detectLang(){
  const q=new URLSearchParams(location.search).get('lang');if(q==='uk'||q==='en')return{lang:q,src:'url'};
  const saved=ls.get('tckr_lang');if(saved==='uk'||saved==='en')return{lang:saved,src:'saved'};
  const langs=[...(navigator.languages||[]),navigator.language||''].map(x=>String(x).toLowerCase());
  let tz='';try{tz=Intl.DateTimeFormat().resolvedOptions().timeZone||''}catch(e){}
  if(langs.some(x=>x==='uk'||x.startsWith('uk-'))||/^Europe\/(Kiev|Kyiv)$/.test(tz))return{lang:'uk',src:'auto'};
  return{lang:'en',src:'geo'};
}
function autoEvent(lang){if(ls.get('tckr_lang_auto')!==lang){ls.set('tckr_lang_auto',lang);track('language_change',{language:lang,detection_method:'auto'})}}
// GeoIP: лише після згоди на cookies (IP передається ipapi.co)
async function geoCountry(){
  try{const c=JSON.parse(ls.get('tckr_geo')||'null');if(c&&Date.now()-c.ts<7*864e5)return c.cc}catch(e){}
  const ac=new AbortController(),tm=setTimeout(()=>ac.abort(),1500);
  try{const r=await fetch('https://ipapi.co/country/',{signal:ac.signal});const cc=(await r.text()).trim().slice(0,2).toUpperCase();
    if(/^[A-Z]{2}$/.test(cc)){ls.set('tckr_geo',JSON.stringify({cc,ts:Date.now()}));return cc}}catch(e){}finally{clearTimeout(tm)}
  return null;
}

/* ---------- ринки ---------- */
const MK={
  spot:{ws:['wss://stream.binance.com:9443/ws/','wss://data-stream.binance.vision/ws/'],tag:'SPOT'},
  futures:{ws:['wss://fstream.binance.com/market/ws/','wss://fstream.binance.com/ws/'],tag:'PERP'},
  index:{ws:[],tag:'INDEX'}
};
const mktOf=x=>x==='futures'?'futures':x==='index'?'index':'spot';
const IDX=()=>TK.idx;
const capFmt=v=>{const a=Math.abs(v);return a>=1e12?(v/1e12).toFixed(3)+'T':a>=1e9?(v/1e9).toFixed(2)+'B':a>=1e6?(v/1e6).toFixed(2)+'M':v.toFixed(2)};
const dkey=(sym,mkt)=>mktOf(mkt)==='futures'?sym+'.P':mktOf(mkt)==='index'?sym+'.I':sym; // малюнки: спот — як раніше, ф'ючерси окремо
const symLabel=(sym,mkt)=>`${sym} (${MK[mktOf(mkt)].tag})`;

/* ---------- стан ---------- */
const SYMS=['BTCUSDT','ETHUSDT','SOLUSDT','XRPUSDT','LTCUSDT','BNBUSDT','DOGEUSDT','EURUSDT'];
const OSC=['rsi','macd','stoch','atr','obv','none'],OSCN={rsi:'RSI',macd:'MACD',stoch:'Stoch RSI',atr:'ATR',obv:'OBV'};
const EC=['#f0b90b','#42a5f5','#ab47bc','#ff7043'];
const UP='#089981',DN='#F23645';
const LIQ_L='0,200,83',LIQ_S='255,23,68'; // ліквідації лонгів — зелені, шортів — червоні
const TOOLN={h:'level',trend:'trend',fib:'fibonacci',frvp:'range_profile',measure:'ruler'},ALN={price:'price',rsiA:'rsi_above',rsiB:'rsi_below'};
const SPEC=[
 ['grp_trend'],['ema','ind_ema',[['p','p_periods','text']]],['ma','ind_ma',[['p','p_period']]],['st','ind_st',[['p','p_atr'],['m','p_mult']]],['ichi','ind_ichi',[]],
 ['grp_volat'],['bb','ind_bb',[['p','p_period'],['m','p_sigma']]],['kc','ind_kc',[['p','p_period'],['m','p_atrx']]],
 ['grp_volume'],['vol','ind_vol',[]],['vwap','ind_vwap',[]],['vp','ind_vp',[['n','p_rows']]],
 ['grp_liq'],['cmp','ind_cmp',[]],['dexob','ind_dexob',[]],['fvg','ind_fvg',[]],['liq','ind_liq',[['l','p_lev','text']]],['rliq','ind_rliq',[]],['walls','ind_walls',[['s','book_step','sel']]],
 ['grp_deriv'],['fr','ind_fr',[]],
 ['grp_chain'],['hr','ind_hr',[]]];
const DEF={theme:'light',layout:1,tool:'cursor',side:true,sideTab:'ind',magnet:false,fav:[],active:0,
 tfFav:['5m','15m','1h','4h','1D'],tfCustom:[],
 cells:[{sym:'BTCUSDT',mkt:'spot',src:'all',tf:'1h',osc:'none'},{sym:'ETHUSDT',mkt:'spot',src:'all',tf:'1h',osc:'none'},{sym:'EURUSDT',mkt:'spot',src:'all',tf:'4h',osc:'none'},{sym:'SOLUSDT',mkt:'futures',src:'all',tf:'15m',osc:'none'},{sym:'XRPUSDT',mkt:'spot',src:'all',tf:'1h',osc:'none'},{sym:'BNBUSDT',mkt:'spot',src:'all',tf:'1h',osc:'none'},{sym:'DOGEUSDT',mkt:'spot',src:'all',tf:'1h',osc:'none'},{sym:'ADAUSDT',mkt:'spot',src:'all',tf:'1h',osc:'none'},{sym:'TONUSDT',mkt:'spot',src:'all',tf:'1h',osc:'none'},{sym:'LTCUSDT',mkt:'spot',src:'all',tf:'1h',osc:'none'},{sym:'AVAXUSDT',mkt:'spot',src:'all',tf:'1h',osc:'none'},{sym:'LINKUSDT',mkt:'spot',src:'all',tf:'1h',osc:'none'},{sym:'TRXUSDT',mkt:'spot',src:'all',tf:'1h',osc:'none'},{sym:'DOTUSDT',mkt:'spot',src:'all',tf:'1h',osc:'none'},{sym:'SUIUSDT',mkt:'spot',src:'all',tf:'1h',osc:'none'},{sym:'PEPEUSDT',mkt:'spot',src:'all',tf:'1h',osc:'none'}],
 ind:{ema:{on:true,p:'21,50'},ma:{on:true,p:200},st:{on:false,p:10,m:3},ichi:{on:false},bb:{on:false,p:20,m:2},kc:{on:false,p:20,m:2},vol:{on:false},vwap:{on:false},vp:{on:false,n:48},fvg:{on:false},liq:{on:false,l:'10,25,50,100'},rliq:{on:false},walls:{on:false,s:2},hr:{on:false},cmp:{on:false},dexob:{on:false},fr:{on:false}},bookLive:false,
 watch:[{sym:'BTCUSDT',mkt:'spot'},{sym:'ETHUSDT',mkt:'spot'},{sym:'SOLUSDT',mkt:'spot'},{sym:'XRPUSDT',mkt:'spot'},{sym:'BNBUSDT',mkt:'spot'},{sym:'DOGEUSDT',mkt:'spot'}],
 draw:{},alerts:[],drawStay:false,drawLock:false,drawHide:false,grp:{lines:'trend',shapes:'rect'},toolSt:{},tpl:null,dtb:null,tz:'local'};
let S=null;try{S=JSON.parse(localStorage.getItem('myterm1'))}catch(e){}
S=Object.assign(structuredClone(DEF),S||{});
for(const k in DEF.ind)S.ind[k]=Object.assign({},DEF.ind[k],(S.ind||{})[k]);
if(![1,2,4,8,16].includes(S.layout))S.layout=1;
// одноразово (v2): у всіх, хто вже заходив, лишаємо увімкненими тільки MA та EMA; параметри зберігаються
if(S.bookCmp!=null){S.ind.cmp={on:!!S.bookCmp};delete S.bookCmp}
if(S.indV!==2){for(const k in S.ind)if(S.ind[k]&&typeof S.ind[k]==='object')S.ind[k].on=k==='ema'||k==='ma';S.bookLive=false;S.indV=2;try{localStorage.setItem('myterm1',JSON.stringify(S))}catch(e){}}
S.cells=DEF.cells.map((d,i)=>Object.assign({},d,(S.cells||[])[i]||{}));
const XEXS=['bitget','mexc','bingx','whitebit','weex','upbit','kraken','coinbase'],SRCS=['all','binance','bybit','okx',...XEXS,'dex'],SRCN={binance:'Binance',bybit:'Bybit',okx:'OKX',dex:'DEX',bitget:'Bitget',mexc:'MEXC',bingx:'BingX',whitebit:'WhiteBIT',weex:'WEEX',upbit:'Upbit',kraken:'Kraken',coinbase:'Coinbase'},SPOTONLY={upbit:1,kraken:1,coinbase:1},isExSrc=s=>s==='bybit'||s==='okx'||XEXS.includes(s);
S.cells.forEach(c=>{c.mkt=mktOf(c.mkt);c.tf=TFM.norm(c.tf);if(!SRCS.includes(c.src))c.src=c.src==='dex'?'dex':'all'});
S.alerts.forEach(a=>{a.mkt=mktOf(a.mkt);a.tf=TFM.norm(a.tf)});
if(!Array.isArray(S.fav))S.fav=[];if(!Array.isArray(S.tfFav))S.tfFav=DEF.tfFav.slice();if(!Array.isArray(S.tfCustom))S.tfCustom=[];
S.tfFav=S.tfFav.map(TFM.norm);
if(!(['cursor','alert','erase','measure'].includes(S.tool)||DR.TOOLS[S.tool]))S.tool='cursor';
/* старий формат малюнків {a,b}/{p} → {pts,st} */
if(!S.draw||typeof S.draw!=='object')S.draw={};
for(const k in S.draw)S.draw[k]=(Array.isArray(S.draw[k])?S.draw[k]:[]).map(d=>{if(!d||!DR.TOOLS[d.type])return null;if(Array.isArray(d.pts)){if(!d.st)d.st=DR.defSt(d.type);return d}
 if(d.type==='h'&&d.p!=null)return{type:'h',pts:[{t:null,p:d.p}],st:DR.defSt('h')};if(d.a&&d.b)return{type:d.type,pts:[d.a,d.b],st:DR.defSt(d.type)};return null}).filter(Boolean);
if(!S.grp||typeof S.grp!=='object')S.grp={lines:'trend',shapes:'rect'};if(!S.toolSt||typeof S.toolSt!=='object')S.toolSt={};
if(!['ind','book','liq','watch'].includes(S.sideTab))S.sideTab='ind';if(!Array.isArray(S.watch))S.watch=DEF.watch.slice();S.watch=S.watch.filter(w=>w&&(w.g!=null||w.sym));S.watch.forEach(w=>{if(w.g==null)w.mkt=mktOf(w.mkt)});
const UNDO={st:[],rd:[],last:null,t:0,mute:false};
const usnap=()=>{const full=JSON.stringify({d:S.draw,a:S.alerts});return{full,key:JSON.stringify({d:S.draw,a:S.alerts},(k,v)=>k==='fired'?undefined:v)}};
function utrack(){const cur=usnap();if(UNDO.last&&cur.key!==UNDO.last.key&&!UNDO.mute){const now=Date.now();if(now-UNDO.t>200||!UNDO.st.length){UNDO.st.push(UNDO.last);if(UNDO.st.length>100)UNDO.st.shift()}UNDO.t=now;UNDO.rd=[]}UNDO.last=cur;updUndo()}
function updUndo(){const u=document.getElementById('undoBtn'),r=document.getElementById('redoBtn');if(u)u.disabled=!UNDO.st.length;if(r)r.disabled=!UNDO.rd.length}
const save=()=>{try{utrack()}catch(e){}try{localStorage.setItem('myterm1',JSON.stringify(S))}catch(e){}try{TK.onSave&&TK.onSave()}catch(e){}};
UNDO.last=usnap();
const allTfs=()=>{const a=[];TFM.GROUPS.forEach(g=>a.push(...g[1]));S.tfCustom.forEach(x=>{if(!a.includes(x))a.push(x)});return a};

/* ---------- математика ---------- */
const first=a=>{let i=0;while(i<a.length&&a[i]==null)i++;return i};
function sma(a,n){const o=Array(a.length).fill(N),f=first(a);let s=0;for(let i=f;i<a.length;i++){s+=a[i];if(i-f>=n)s-=a[i-n];if(i-f>=n-1)o[i]=s/n}return o}
function xma(a,n,k){const o=Array(a.length).fill(N),f=first(a);let e=null;for(let i=f+n-1;i<a.length;i++){if(e==null){let s=0;for(let j=i-n+1;j<=i;j++)s+=a[j];e=s/n}else e=a[i]*k+e*(1-k);o[i]=e}return o}
const ema=(a,n)=>xma(a,n,2/(n+1)),rma=(a,n)=>xma(a,n,1/n);
function stdev(a,n,m){return m.map((x,i)=>{if(x==null)return N;let s=0;for(let j=i-n+1;j<=i;j++)s+=(a[j]-x)**2;return Math.sqrt(s/n)})}
const tr=b=>b.map((x,i)=>i?Math.max(x.h-x.l,Math.abs(x.h-b[i-1].c),Math.abs(x.l-b[i-1].c)):x.h-x.l);
const atr=(b,n)=>rma(tr(b),n);
function rsi(c,n){const g=c.map((v,i)=>i?Math.max(v-c[i-1],0):N),l=c.map((v,i)=>i?Math.max(c[i-1]-v,0):N),ag=rma(g,n),al=rma(l,n);return ag.map((x,i)=>x==null?N:al[i]===0?100:100-100/(1+x/al[i]))}
function macd(c){const a=ema(c,12),b=ema(c,26),m=a.map((x,i)=>x==null||b[i]==null?N:x-b[i]),s=ema(m,9);return{m,s,h:m.map((x,i)=>x==null||s[i]==null?N:x-s[i])}}
function stochRsi(c){const r=rsi(c,14),k=Array(c.length).fill(N);for(let i=0;i<c.length;i++){if(i<13||r[i-13]==null)continue;let lo=1e18,hi=-1e18;for(let j=i-13;j<=i;j++){lo=Math.min(lo,r[j]);hi=Math.max(hi,r[j])}k[i]=hi===lo?50:(r[i]-lo)/(hi-lo)*100}const K=sma(k,3);return{K,D:sma(K,3)}}
function hl(b,i,n){let h=-Infinity,l=Infinity;for(let j=Math.max(0,i-n+1);j<=i;j++){h=Math.max(h,b[j].h);l=Math.min(l,b[j].l)}return[h,l]}
function ichi(b){const n=b.length,t=Array(n).fill(N),k=Array(n).fill(N),a=Array(n).fill(N),s=Array(n).fill(N);
 for(let i=0;i<n;i++){if(i>=8){const[h,l]=hl(b,i,9);t[i]=(h+l)/2}if(i>=25){const[h,l]=hl(b,i,26);k[i]=(h+l)/2}}
 for(let i=26;i<n;i++){const j=i-26;if(k[j]!=null)a[i]=(t[j]+k[j])/2;if(j>=51){const[h,l]=hl(b,j,52);s[i]=(h+l)/2}}return{t,k,a,s}}
function supertrend(b,n,m){const a=atr(b,n),up=Array(b.length).fill(N),dn=Array(b.length).fill(N);let fu=null,fl=null,dir=1;
 for(let i=0;i<b.length;i++){if(a[i]==null)continue;const mid=(b[i].h+b[i].l)/2;let u=mid+m*a[i],l=mid-m*a[i];const pu=fu,pl=fl;
  if(pu!=null){l=(l>pl||b[i-1].c<pl)?l:pl;u=(u<pu||b[i-1].c>pu)?u:pu;if(dir===1&&b[i].c<pl)dir=-1;else if(dir===-1&&b[i].c>pu)dir=1}
  fu=u;fl=l;if(dir===1)up[i]=l;else dn[i]=u}return{up,dn}}
function vwap(b){let d=-1,pv=0,v=0;return b.map(x=>{const day=Math.floor(x.t/86400);if(day!==d){d=day;pv=0;v=0}pv+=(x.h+x.l+x.c)/3*x.v;v+=x.v;return v?pv/v:N})}
function obv(b){let o=0;return b.map((x,i)=>{if(i){if(x.c>b[i-1].c)o+=x.v;else if(x.c<b[i-1].c)o-=x.v}return o})}
function fvgs(b,a){const out=[];for(let i=Math.max(2,b.length-400);i<b.length;i++){const min=(a[i]||0)*.15;
  if(b[i].l-b[i-2].h>min)out.push({i:i-1,top:b[i].l,bot:b[i-2].h,bull:true});
  else if(b[i-2].l-b[i].h>min)out.push({i:i-1,top:b[i-2].l,bot:b[i].h,bull:false})}
 for(const g of out){g.e=null;for(let j=g.i+2;j<b.length;j++)if(g.bull?b[j].l<=g.bot:b[j].h>=g.top){g.e=j;break}}return out}
/* Оцінка рівнів ліквідацій: кожна свічка "відкриває" лонги й шорти з різними плечима,
   рівень живе, доки ціна його не зачепила. Вага = обʼєм свічки × вага плеча. */
/* як Solo Heatmap: рівні ліквідацій беруться від свінгових екстремумів (там стоять стопи/ліквідації натовпу),
   вага = об'єм навколо екстремуму × вага плеча; рівень живе, доки ціна його не зачепить */
const HR={data:null,p:null};
function loadHr(){if(HR.p)return;HR.p=fetch('/api/hashrate').then(r=>r.ok?r.json():null).then(d=>{HR.data=d&&Array.isArray(d.data)?d.data:[]}).catch(()=>{HR.data=[]}).finally(()=>{try{cells.forEach(c=>c.hrOn&&c.compute())}catch(e){}})}
function liqMap(b,levs){const lv=[],W={5:.5,10:1,20:.9,25:.9,50:.7,75:.55,100:.5,125:.4},K=3,i0=Math.max(K,b.length-1000);
 for(let i=i0;i<b.length;i++){const x=b[i];let ph=true,pl=true;
  for(let k=1;k<=K;k++){const a=b[i-k],c=b[i+k];if(a.h>x.h||(c&&c.h>=x.h))ph=false;if(a.l<x.l||(c&&c.l<=x.l))pl=false}
  if(!ph&&!pl)continue;let v=0;for(let k=-K;k<=K;k++){const y=b[i+k];if(y)v+=y.v*y.c}
  for(const L of levs){const w=v*(W[L]||.6);if(ph)lv.push({i,p:x.h*(1+1/L),w,s:true});if(pl)lv.push({i,p:x.l*(1-1/L),w,s:false})}}
 for(const z of lv){z.e=null;for(let j=z.i+1;j<b.length;j++)if(z.s?b[j].h>=z.p:b[j].l<=z.p){z.e=j;break}}
 return{lv}}
function profile(b,i0,i1,bins){let lo=Infinity,hi=-Infinity;for(let i=i0;i<=i1;i++){lo=Math.min(lo,b[i].l);hi=Math.max(hi,b[i].h)}
 const st=(hi-lo)/bins||1,v=Array(bins).fill(0),up=Array(bins).fill(0);
 for(let i=i0;i<=i1;i++){const x=b[i],a=Math.min(bins-1,Math.floor((x.l-lo)/st)),z=Math.min(bins-1,Math.floor((x.h-lo)/st)),per=x.v/(z-a+1);
  for(let k=a;k<=z;k++){v[k]+=per;if(x.c>=x.o)up[k]+=per}}
 let poc=0;v.forEach((x,k)=>{if(x>v[poc])poc=k});const tot=v.reduce((s,x)=>s+x,0);let a=poc,z=poc,acc=v[poc];
 while(acc<tot*.7&&(a>0||z<bins-1)){const d=a>0?v[a-1]:-1,u=z<bins-1?v[z+1]:-1;if(u>=d){z++;acc+=u}else{a--;acc+=d}}
 return{lo,st,v,up,poc,va:[a,z],max:v[poc]||1}}

const ser=(t,a)=>t.map((time,i)=>a[i]==null||!isFinite(a[i])?{time}:{time,value:a[i]});
const prec=p=>p>=10?2:p>=1?4:p>=.01?5:p>=1e-4?7:9;
const usdS=v=>v>=1e9?'$'+(v/1e9).toFixed(2)+'B':v>=1e6?'$'+(v/1e6).toFixed(1)+'M':v>=1e3?'$'+(v/1e3).toFixed(0)+'K':'$'+v.toFixed(0);
const pxS=v=>v>=1000?v.toLocaleString('en-US',{maximumFractionDigits:2}):v>=1?v.toFixed(4):v.toPrecision(4);
function fmtDur(sec){const w=Math.floor(sec/604800),d=Math.floor(sec%604800/86400),h=Math.floor(sec%86400/3600),m=Math.floor(sec%3600/60);
  const p=[];if(w)p.push(w+t('u_w'));if(d)p.push(d+t('u_d'));if(h&&!w)p.push(h+t('u_h'));if(m&&!w&&!d)p.push(m+t('u_m'));return p.join(' ')||'0'+t('u_m')}

const TH={light:{bg:'#FFFFFF',txt:'#71717A',grid:'#F1F5F9',bd:'#E4E4E7',ma:'#111111',lvl:'#D4D4D8',rsiL:'#9CA3AF'},dark:{bg:'#111111',txt:'#A1A1AA',grid:'#1C1C1F',bd:'#27272A',ma:'#F4F4F5',lvl:'#3F3F46',rsiL:'#71717A'}};
const th=()=>TH[S.theme]||TH.light;
const look=()=>{const c=th();return{layout:{background:{type:'solid',color:c.bg},textColor:c.txt},grid:{vertLines:{color:c.grid},horzLines:{color:c.grid}},rightPriceScale:{borderColor:c.bd},timeScale:{borderColor:c.bd},localization:{locale:LANG==='uk'?'uk-UA':'en-US'}}};
const base=()=>{const o=look();o.autoSize=true;o.layout.fontSize=11;o.layout.fontFamily="Inter,'Helvetica Neue',Arial,sans-serif";o.rightPriceScale.minimumWidth=78;
 Object.assign(o.timeScale,{timeVisible:true,secondsVisible:false,rightOffset:10});o.crosshair={mode:0};return o};
const LO={lineWidth:1,priceLineVisible:false,lastValueVisible:false,crosshairMarkerVisible:false};
const FONT="11px Inter,'Helvetica Neue',Arial,sans-serif";

let cells=[],SEL=null,HOV=null,SHIFT=false;

/* ---------- графік ---------- */
class Cell{
 constructor(idx){this.idx=idx;this.cfg=S.cells[idx];this.b=[];this.lines={};this.subs={};this.pr=2;this.wsi=0;this.xv=new Map();this.autoA=true;this.logL=false;
  const el=this.el=document.createElement('div');el.className='cell';
  const hd=this.chEl=document.createElement('div');hd.className='ch';
  hd.innerHTML=`<button class="symb" type="button"><b></b><small></small></button>`+
   `<div class="seg mk" role="group"><button type="button" data-m="spot"></button><button type="button" data-m="futures"></button></div>`+
   `<div class="seg srcs" role="group"><button type="button" data-s="all"></button><button type="button" data-s="binance"></button><button type="button" data-s="bybit"></button><button type="button" data-s="okx"></button><select class="srcMore"></select></div><select class="srcSel"></select><label class="dexT"><input type="checkbox"><span>DEX</span></label>`+
   `<div class="tfs"></div><button type="button" class="tfm" aria-haspopup="menu">▾</button>`+
   `<select class="osc"></select>`;
  el.innerHTML=`<div class="info"></div>`+
   `<div class="main"><canvas class="ov"></canvas><div class="tl"><button class="cap" type="button"></button><span class="leg"></span></div><button class="rt" type="button" hidden>→</button><div class="cdn" aria-hidden="true"></div><button class="addH" type="button" hidden><svg viewBox="0 0 10 10" aria-hidden="true"><path d="M5 1v8M1 5h8"/></svg></button><div class="msg"></div>`+
   `<div class="scl seg"><button type="button" data-sc="a">A</button><button type="button" data-sc="l">L</button></div></div><div class="split" role="separator" aria-orientation="horizontal"></div><div class="subF"><span class="fleg"></span></div><div class="sub"></div><div class="sub2"><span class="hleg"></span></div>`;
  const q=s=>hd.querySelector(s)||el.querySelector(s);this.capEl=q('.cap');
  el.querySelector('.addH').addEventListener('click',e=>{e.stopPropagation();this.addH()});el.querySelector('.addH').addEventListener('mouseenter',()=>{/* тримаємо стандартний курсор (пунктир + мітка ціни) на рівні «+», щоб лінія не зникала й не стрибала */if(this.plP!=null&&this.plTm!=null)try{this.hz(this.ch,true);this.ch.setCrosshairPosition(this.plP,this.plTm,this.cs)}catch(e){}});el.querySelector('.addH').addEventListener('mouseleave',e=>{if(!(e.relatedTarget&&this.main.contains(e.relatedTarget)))try{this.ch.clearCrosshairPosition()}catch(_){}this.plT=setTimeout(()=>{if(!this.hover)this.addEl.hidden=true},200)});
  this.main=q('.main');this.addEl=q('.addH');this.cdEl=q('.cdn');this.cv=q('.ov');this.subEl=q('.sub');this.leg=el.querySelector('.tl .leg');this.msgEl=q('.msg');this.rtBtn=q('.rt');this.symBtn=q('.symb');this.oscSel=q('.osc');this.infoEl=q('.info');this.tfsEl=q('.tfs');
  el.addEventListener('pointerdown',()=>setActive(this.idx),true);
  this.symBtn.onclick=()=>openSearch(this);
  hd.querySelectorAll('.mk button').forEach(bt=>bt.onclick=()=>{const m=bt.dataset.m;if(m===this.cfg.mkt)return;this.cfg.mkt=m;save();
    track('select_symbol',{symbol:this.cfg.sym,market_type:m});this.load()});
  this.setSrc=s=>{if(s===this.cfg.src)return;this.cfg.src=s;if(s!=='dex')this.cfg.dex=null;save();track('select_source',{symbol:this.cfg.sym,source:s});this.load()};
  hd.querySelectorAll('.srcs button').forEach(bt=>bt.onclick=()=>this.setSrc(bt.dataset.s));hd.querySelector('.srcSel').onchange=e=>this.setSrc(e.target.value);hd.querySelector('.srcMore').onchange=e=>{if(e.target.value)this.setSrc(e.target.value)};
  hd.querySelector('.dexT input').onchange=e=>{const on=e.target.checked;if(this.src==='dex'&&!on){this.cfg.src='all';this.cfg.dex=null}else this.cfg.dx=on;save();track('toggle_dex',{symbol:this.cfg.sym,on});this.load()};
  this.tfsEl.addEventListener('click',e=>{const b=e.target.closest('button[data-tf]');if(b)this.setTf(b.dataset.tf)});
  q('.tfm').onclick=e=>openTfMenu(this,e.currentTarget);
  this.oscSel.onchange=()=>{this.cfg.osc=this.oscSel.value;save();this.resetSub();this.compute()};
  q('.scl [data-sc=a]').onclick=()=>{if(this.autoA)this.setA(false);else this.fit()};
  q('.scl [data-sc=l]').onclick=()=>{this.setL(!this.logL);if(this.logL)this.setA(true)};
  this.rtBtn.onclick=e=>{e.stopPropagation();this.toLatest()};
  this.capEl.onclick=e=>{e.stopPropagation();setActive(this.idx)};
  if(this.cfg.subH)el.style.setProperty('--subh',this.cfg.subH+'%');
  {const sp=q('.split');let st=null;sp.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();sp.setPointerCapture(e.pointerId);st=el.getBoundingClientRect();sp.classList.add('drag')});
   sp.addEventListener('pointermove',e=>{if(!st)return;const top=st.top+(this.infoEl.hidden||this.compact?0:this.infoEl.offsetHeight),H=st.bottom-top,h=Math.max(50,Math.min(H-90,st.bottom-e.clientY));const pct=Math.round(h/st.height*1000)/10;this.cfg.subH=pct;el.style.setProperty('--subh',pct+'%')});
   const up=()=>{if(!st)return;st=null;sp.classList.remove('drag');save();this.draw();this.updRt()};sp.addEventListener('pointerup',up);sp.addEventListener('pointercancel',up);
   sp.addEventListener('dblclick',e=>{e.stopPropagation();delete this.cfg.subH;el.style.removeProperty('--subh');save()})}
  el.addEventListener('dblclick',e=>{if(this.pending&&DR.TOOLS[this.pending.type].n<0){e.preventDefault();finishPending(this);return}if(S.layout<8||S.tool!=='cursor'||e.target.closest('.scl,.rt'))return;e.preventDefault();toggleMax(this)});
  this.ch=LC.createChart(this.main,base());
  this.cs=this.ch.addCandlestickSeries({upColor:UP,downColor:DN,borderVisible:false,wickUpColor:UP,wickDownColor:DN,lastValueVisible:false});
  this.vs=this.ch.addHistogramSeries({priceScaleId:'vol',priceFormat:{type:'volume'},lastValueVisible:false,priceLineVisible:false});
  this.ch.priceScale('vol').applyOptions({scaleMargins:{top:.84,bottom:0}});
  this.sc=LC.createChart(this.subEl,base());this.hrEl=q('.sub2');this.hc=LC.createChart(this.hrEl,base());this.frEl=q('.subF');this.fc=LC.createChart(this.frEl,base());this.fc.applyOptions({rightPriceScale:{scaleMargins:{top:.2,bottom:.08}}});this.hc.applyOptions({rightPriceScale:{scaleMargins:{top:.18,bottom:.32}}});
  /* порожні точки в майбутньому: шкала часу підписана й праворуч від останньої свічки, як на TradingView */
  {const po={visible:false,lastValueVisible:false,priceLineVisible:false,crosshairMarkerVisible:false};this.padM=this.ch.addLineSeries(po);this.padS=this.sc.addLineSeries(po);this.padH=this.hc.addLineSeries(po);this.padF=this.fc.addLineSeries({...po,priceFormat:{type:'custom',formatter:v=>(v>0?'+':'')+v.toFixed(4)+'%',minMove:.0001}})}
  this.applyTz=()=>{const fmt=x=>fmtCross(x,this.tsec),tick=(x,type)=>fmtTick(x,type,this.tsec);this.ch.applyOptions({localization:{timeFormatter:fmt},timeScale:{tickMarkFormatter:tick}});this.sc.applyOptions({localization:{timeFormatter:fmt},timeScale:{tickMarkFormatter:tick}});this.hc.applyOptions({localization:{timeFormatter:fmt},timeScale:{tickMarkFormatter:tick}});this.fc.applyOptions({localization:{timeFormatter:fmt},timeScale:{tickMarkFormatter:tick}})};this.applyTz();
  /* синхронний курсор: графік ціни ↔ нижня панель */
  /* вертикальна лінія курсора одна на всі панелі: графік ціни, нижня панель і Hash Ribbons */
  [[this.main,'main'],[this.subEl,'sub'],[this.hrEl,'hr'],[this.frEl,'fr']].forEach(([e,k])=>{e.addEventListener('pointerenter',()=>{this.over=k});e.addEventListener('pointerdown',()=>{this.over=k},true)});
  /* горизонтальна лінія й мітка ціни — лише в панелі, де мишка/палець; в інших — тільки вертикаль */
  this.hz=(ch,on)=>{if(ch._hz===on)return;ch._hz=on;ch.applyOptions({crosshair:{horzLine:{visible:on,labelVisible:on}}})};
  this.xTo=(ch,ser,map,time)=>{this.hz(ch,false);try{const v=time!=null&&map&&ser?map.get(time):null;if(v!=null)ch.setCrosshairPosition(v,time,ser);else ch.clearCrosshairPosition()}catch(e){}};
  this.xHr=time=>{if(!this.hrOn||!this.hrs||!this.hrs.s30)return;this.xTo(this.hc,this.hrs.s30,this.hrMap,time)};
  this.xFr=time=>{if(!this.frOn||!this.frs||!this.frs.h)return;this.xTo(this.fc,this.frs.h,this.frMap,time)};
  this.fc.subscribeCrosshairMove(p=>{if(this.xsync||this.over!=='fr')return;this.xsync=true;const tm=p.time&&p.point?p.time:null;this.hz(this.fc,true);this.xTo(this.ch,this.cs,this.cmap,tm);if(this.osc!=='none')this.xTo(this.sc,this.subSer,this.subMap,tm);this.xHr(tm);this.xsync=false});
  this.sc.subscribeCrosshairMove(p=>{if(this.xsync||this.over!=='sub')return;this.hz(this.sc,true);this.xsync=true;const tm=p.time&&p.point?p.time:null;this.xTo(this.ch,this.cs,this.cmap,tm);this.xHr(tm);this.xFr(tm);this.xsync=false});
  this.hc.subscribeCrosshairMove(p=>{if(this.xsync||this.over!=='hr')return;this.xsync=true;const tm=p.time&&p.point?p.time:null;this.hz(this.hc,true);this.xTo(this.ch,this.cs,this.cmap,tm);if(this.osc!=='none')this.xTo(this.sc,this.subSer,this.subMap,tm);this.xFr(tm);this.xsync=false});
  let lock=false;
  const ALL=[this.ch,this.sc,this.hc,this.fc],live=c=>c===this.hc?this.hrOn:c===this.fc?this.frOn:true;ALL.forEach(a=>a.timeScale().subscribeVisibleLogicalRangeChange(r=>{if(lock||!r)return;if(!live(a))return;lock=true;for(const b of ALL)if(b!==a&&live(b))try{b.timeScale().setVisibleLogicalRange(r)}catch(e){}lock=false}));
  this.ch.timeScale().subscribeVisibleLogicalRangeChange(()=>this.updRt());
  /* малюнки перемальовуються в тому ж кадрі, що й графік (після автоскейлу), тож не відстають при русі й масштабуванні */
  {let busy=false;const paint=()=>{if(busy)return;busy=true;try{this.draw()}catch(e){}busy=false};this.cs.attachPrimitive({paneViews:()=>[{zOrder:()=>'bottom',renderer:()=>({draw:paint})}]})}
  this.ch.subscribeCrosshairMove(p=>{if(!this.xsync&&this.over==='main'){this.hz(this.ch,true);this.xsync=true;if(this.osc!=='none')this.xTo(this.sc,this.subSer,this.subMap,p.time||null);this.xHr(p.time||null);this.xFr(p.time||null);this.xsync=false}
   this.hover=p.point||null;if(p.point)HOV=this;if(p.time)this.plTm=p.time;this.plus(p.point);
   if(S.tool==='cursor'&&this.b.length){const pp=p.point,c=!pp?'':(this.handleAt(pp)>=0?'move':(this.hit(pp)||(this.badge&&Math.hypot(pp.x-this.badge.x,pp.y-this.badge.y)<13))?'pointer':'');if(c!==this.cur){this.cur=c;this.main.querySelectorAll('canvas').forEach(x=>x.style.cursor=c)}}
   this.legend(p.time?p.seriesData.get(this.cs):null);const lh=this.hover&&(this.liqHits||[]).some(z=>Math.hypot(z.x-this.hover.x,z.y-this.hover.y)<=z.r+3);if(this.pending||(S.magnet&&this.hover&&DR.TOOLS[S.tool])||lh||this.lh){this.lh=lh;this.draw()}});
  this.main.addEventListener('mouseleave',()=>{this.hover=null;if(this.pending)this.draw()});
  this.main.addEventListener('click',e=>{if(Date.now()-(this.measEnd||0)<350)return;const r=this.main.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;if(x<r.width-this.ch.priceScale('right').width())this.click({x,y})});
  /* ручне перетягування або колесо вимикає A і L */
  this.main.addEventListener('pointerdown',e=>{if(e.target===this.cv&&(SHIFT||S.tool==='measure'))return;if(e.target.closest('button'))return;this.pd={x:e.clientX,y:e.clientY}});
  this.main.addEventListener('pointermove',e=>{if(this.pd&&Math.hypot(e.clientX-this.pd.x,e.clientY-this.pd.y)>4){this.pd=null;this.manual()}});
  window.addEventListener('pointerup',()=>{this.pd=null});
  this.main.addEventListener('wheel',()=>this.manual(),{passive:true});
  /* лінійка: прозорий шар .ov перехоплює мишу, коли затиснуто Shift або вибрано інструмент */
  this.cv.addEventListener('pointerdown',e=>{if(!(SHIFT||S.tool==='measure')||!this.b.length)return;e.preventDefault();
   const r=this.main.getBoundingClientRect(),P=this.rawPt({x:e.clientX-r.left,y:e.clientY-r.top});if(P.p==null)return;
   this.meas={a:P,b:P,live:true};this.cv.setPointerCapture(e.pointerId);track('use_drawing_tool',{tool_name:'ruler'})});
  this.cv.addEventListener('pointermove',e=>{if(!this.meas||!this.meas.live)return;const r=this.main.getBoundingClientRect(),P=this.rawPt({x:e.clientX-r.left,y:e.clientY-r.top});if(P.p!=null){this.meas.b=P;this.draw()}});
  const endM=()=>{if(this.meas&&this.meas.live){this.meas.live=false;{const m=this.meas,dx=Math.abs((this.X(this.idxOf(m.a.t))??0)-(this.X(this.idxOf(m.b.t))??0)),dy=Math.abs((this.Y(m.a.p)??0)-(this.Y(m.b.p)??0));if(dx<4&&dy<4)this.meas=null}this.measEnd=Date.now();if(S.tool==='measure')setTool('cursor');updMeasureLayer();this.draw()}};
  this.cv.addEventListener('pointerup',endM);this.cv.addEventListener('pointercancel',endM);
  /* малюнки: перетягування ручок і фігур, пензель — перехоплюємо мишу раніше за графік */
  const loc=e=>{const r=this.main.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top,w:r.width}};
  this.main.addEventListener('pointerdown',e=>{if(e.button!==0||!this.b.length||e.target.closest('button')||SHIFT||S.tool==='measure')return;const p=loc(e);if(p.x>p.w-this.ch.priceScale('right').width())return;
   const def=DR.TOOLS[S.tool];let dr=null;
   if(def&&def.free){if(S.drawHide)setDrawHide(false);const P=this.rawPt(p);if(P.p==null)return;this.pending={type:S.tool,pts:[P]};dr={mode:'free',lp:p}}
   else if(S.tool==='cursor'&&!S.drawHide){let k=-1;if(SEL&&SEL.kind==='d'&&SEL.key===this.key)k=this.handleAt(p);
    if(k>=0){if(S.drawLock)return;dr={mode:'h',k,obj:SEL.obj}}
    else{const h=this.hit(p);if(!h)return;select({...h,key:this.key});if(S.drawLock)return;
     dr=h.kind==='a'?{mode:'a',obj:h.obj}:{mode:'m',obj:h.obj,orig:JSON.parse(JSON.stringify(h.obj.pts)),L0:this.ch.timeScale().coordinateToLogical(p.x),P0:this.cs.coordinateToPrice(p.y)}}}
   if(!dr)return;e.preventDefault();e.stopPropagation();try{this.main.setPointerCapture(e.pointerId)}catch(_){}dr.moved=false;this.drag=dr},true);
  this.main.addEventListener('mousedown',e=>{if(this.drag)e.stopPropagation()},true);
  this.main.addEventListener('pointermove',e=>{const dr=this.drag;if(!dr)return;e.stopPropagation();const p=loc(e);
   if(dr.mode==='free'){if(Math.hypot(p.x-dr.lp.x,p.y-dr.lp.y)<2.5)return;const P=this.rawPt(p);if(P.p==null)return;this.pending.pts.push(P);dr.lp=p}
   else if(dr.mode==='h'){const P=this.pt(p);if(P.p==null||P.t==null)return;const q=dr.obj.pts[dr.k];dr.obj.pts[dr.k]={t:q.t==null?null:P.t,p:q.p==null?null:P.p}}
   else if(dr.mode==='m'){const L=this.ch.timeScale().coordinateToLogical(p.x),Pp=this.cs.coordinateToPrice(p.y);if(Pp==null||L==null)return;const dL=Math.round(L-dr.L0),dP=Pp-dr.P0;
    dr.obj.pts=dr.orig.map(q=>({t:q.t==null?null:this.timeOf(this.idxOf(q.t)+dL),p:q.p==null?null:q.p+dP}))}
   else if(dr.mode==='a'){const v=this.cs.coordinateToPrice(p.y);if(v!=null)dr.obj.v=+v.toFixed(this.pr)}
   dr.moved=true;this.draw()},true);
  const upD=e=>{const dr=this.drag;if(!dr)return;this.drag=null;e.stopPropagation();this.dragEnd=Date.now();
   if(dr.mode==='free'){const d=this.pending;this.pending=null;if(d&&d.pts.length>1)commitDraw(this,{type:d.type,pts:d.pts});else this.draw();return}
   if(dr.moved){save();if(dr.mode==='a')renderAlerts()}else this.dragEnd=0;this.draw();updDtb()};
  this.main.addEventListener('pointerup',upD,true);this.main.addEventListener('pointercancel',upD,true);
  this.ro=new ResizeObserver(()=>{this.draw();this.updRt()});this.ro.observe(this.main);
  this.relabel();this.load();
 }
 $q(x){return this.chEl.querySelector(x)||this.el.querySelector(x)}
 get key(){return dkey(this.cfg.sym,this.cfg.mkt)}
 get osc(){return this.compact?'none':this.cfg.osc}
 setCompact(on){if(on===!!this.compact)return;this.compact=on;this.el.classList.toggle('compact',on);
  this.ch.applyOptions({layout:{fontSize:on?10:11},rightPriceScale:{minimumWidth:on?60:78}});this.sc.applyOptions({layout:{fontSize:on?10:11},rightPriceScale:{minimumWidth:on?60:78}});this.hc.applyOptions({layout:{fontSize:on?10:11},rightPriceScale:{minimumWidth:on?60:78}});this.fc.applyOptions({layout:{fontSize:on?10:11},rightPriceScale:{minimumWidth:on?60:78}});
  this.resetSub();if(this.b.length){this.compute();this.fit()}this.updRt();this.draw()}
 get src(){const c=this.cfg;if(c.mkt==='index')return 'all';if(c.src==='dex'&&(c.mkt!=='spot'||!SRC.isUsd(c.sym)))return 'all';if(SPOTONLY[c.src]&&c.mkt==='futures')return 'all';return SRCS.includes(c.src)?c.src:'all'}
 get dexOn(){const c=this.cfg;return this.src!=='dex'&&c.dx!==false&&c.mkt==='spot'&&SRC.isUsd(c.sym)}
 get tsec(){return TFM.sec(this.cfg.tf)}
 /* «+» біля ціни: горизонтальна лінія в один клік (на телефоні — після довгого тапу) */
 plus(pt){const b=this.addEl;if(!b)return;clearTimeout(this.plT);
  const H=this.main.clientHeight-(this.mainTs?this.ch.timeScale().height():0),ok=pt&&this.b.length&&!this.pending&&S.tool==='cursor'&&this.cfg.mkt!=='index'&&pt.y>=0&&pt.y<=H;
  if(ok){const p=this.cs.coordinateToPrice(pt.y);if(p==null)return;this.plP=p;const W=this.main.clientWidth-this.ch.priceScale('right').width(),sz=b.offsetWidth||18;
   b.style.left=(W-sz-4)+'px';b.style.top=(pt.y-sz/2)+'px';b.title=t('add_h',{p:pxS(p)});b.setAttribute('aria-label',b.title);b.hidden=false;return}
  this.plT=setTimeout(()=>{if(!b.matches(':hover'))b.hidden=true},TOUCH?4000:200)}
 addH(){const p=this.plP;if(p==null||!this.b.length)return;this.addEl.hidden=true;const pr=+p.toFixed(this.pr);
  commitDraw(this,{type:'h',pts:[{t:this.b[this.b.length-1].t,p:pr}]});this.draw();track('quick_hline',{symbol:this.cfg.sym})}
 setTf(tf){if(tf===this.cfg.tf)return;this.cfg.tf=tf;save();track('select_timeframe',{timeframe:tf});this.load()}
 /* масштаб: A — автоскейл ціни, L — логарифмічна шкала */
 setA(on){this.autoA=on;this.ch.priceScale('right').applyOptions({autoScale:on});this.uiScale()}
 setL(on){this.logL=on;this.ch.priceScale('right').applyOptions({mode:on?LC.PriceScaleMode.Logarithmic:LC.PriceScaleMode.Normal});this.uiScale()}
 manual(){if(this.autoA||this.logL){this.autoA=false;this.logL=false;this.ch.priceScale('right').applyOptions({autoScale:false,mode:LC.PriceScaleMode.Normal});this.uiScale()}}
 uiScale(){const a=this.$q('.scl [data-sc=a]'),l=this.$q('.scl [data-sc=l]');a.classList.toggle('on',this.autoA);l.classList.toggle('on',this.logL);a.setAttribute('aria-pressed',this.autoA);l.setAttribute('aria-pressed',this.logL)}
 /* масштаб за замовчуванням: ~7 px на свічку і вільне місце праворуч ~12% ширини (як на референсі) */
 fit(){const ts=this.ch.timeScale(),pw=Math.max(100,this.main.clientWidth-(this.ch.priceScale('right').width()||60)),n=(this.b||[]).length,b0=this.compact?4:4.5,bs=n&&n*b0<pw*.8?Math.min(40,pw*.85/n):b0,ro=Math.max(3,Math.round(pw*.11/bs));ts.applyOptions({barSpacing:bs});/* мало свічок (1M, 1Y, нові монети) — розтягуємо на ширину */
  if(n){const w=Math.max(20,pw/bs),go=()=>ts.setVisibleLogicalRange({from:n-1+ro-w,to:n-1+ro});go();requestAnimationFrame(go)}else ts.scrollToRealTime();this.setA(true)} // ~3× крупніше: остання сотня свічок
 relabel(){const c=this.cfg,dex=this.src==='dex'&&(c.dex||this.pair);
  this.symBtn.querySelector('b').textContent=dex?dex.base:c.sym;this.symBtn.querySelector('small').textContent=dex?SRC.chainName(dex.chainId):this.src==='dex'?'DEX':MK[c.mkt].tag;this.symBtn.title=t('sym_btn_title');
  const mk=this.$q('.mk');mk.hidden=c.mkt==='index';mk.setAttribute('aria-label',t('mkt_aria'));mk.querySelectorAll('button').forEach(b=>{b.innerHTML=`<span class="mkl">${esc(t('mkt_'+b.dataset.m))}</span><span class="mks">${b.dataset.m==='spot'?'S':'F'}</span>`;b.title=t('mkt_'+b.dataset.m);b.classList.toggle('on',b.dataset.m===c.mkt)});
  const sr=this.$q('.srcs'),dexOk=c.mkt==='spot'&&SRC.isUsd(c.sym);{const sm=sr.querySelector('.srcMore'),xs=XEXS.filter(s=>!(SPOTONLY[s]&&c.mkt==='futures')),on=XEXS.includes(this.src);sm.innerHTML=`<option value="">${esc(on?SRCN[this.src]:t('src_more'))}</option>`+xs.filter(s=>s!==this.src).map(s=>`<option value="${s}">${esc(SRCN[s])}</option>`).join('');sm.value='';sm.classList.toggle('on',on);sm.title=t('src_more_t')}sr.hidden=c.mkt==='index';sr.setAttribute('aria-label',t('src_aria'));sr.querySelectorAll('button').forEach(b=>{const s=b.dataset.s;b.textContent=SRCN[s]||t('src_'+s);b.title=t('src_t_'+(s==='all'||s==='dex'?s:'ex'),{ex:SRCN[s]});b.hidden=s==='dex'&&!dexOk;b.classList.toggle('on',s===this.src)});
  {const dt=this.$q('.dexT'),di=dt.querySelector('input');dt.hidden=!dexOk&&this.src!=='dex';di.checked=this.src==='dex'||c.dx!==false;dt.title=t('dex_toggle');
   const ss=this.$q('.srcSel');ss.hidden=c.mkt==='index';ss.setAttribute('aria-label',t('src_aria'));ss.innerHTML=SRCS.filter(s=>(s!=='dex'||this.src==='dex')&&!(SPOTONLY[s]&&c.mkt==='futures')).map(s=>`<option value="${s}">${esc(SRCN[s]||t('src_'+s))}</option>`).join('');ss.value=this.src}
  this.renderTfs();this.$q('.tfm').title=t('tf_menu');this.$q('.tfm').setAttribute('aria-label',t('tf_menu'));
  this.oscSel.setAttribute('aria-label',t('osc_aria'));this.oscSel.innerHTML=OSC.map(k=>`<option value="${k}">${esc(OSCN[k]||t('osc_none'))}</option>`).join('');this.oscSel.value=c.osc;
  this.rtBtn.title=t('rt_btn');this.rtBtn.setAttribute('aria-label',t('rt_btn'));
  this.$q('.scl [data-sc=a]').title=t('scale_auto');this.$q('.scl [data-sc=l]').title=t('scale_log');this.uiScale();
  this.el.title=this.idx===S.active&&cells.length>1?t('active_t'):'';
  this.capEl.innerHTML=`${esc(dex?dex.base:c.sym)}${c.mkt==='futures'?' <span>PERP</span>':''} <span>· ${esc(c.tf)}</span>`;this.capEl.title=S.layout>=8?t('cap_title'):t('active_t');
  const o=look();this.ch.applyOptions({localization:o.localization});this.sc.applyOptions({localization:o.localization});this.hc.applyOptions({localization:o.localization});this.fc.applyOptions({localization:o.localization});
  if(this.msgEl.dataset.k)this.msg(this.msgEl.dataset.k,JSON.parse(this.msgEl.dataset.v||'null'));this.renderInfo();this.legend(null);this.draw();if(this.idx===S.active)mSync()}
 renderTfs(){const cur=this.cfg.tf,list=[...new Set([...S.tfFav,cur])].sort((a,b)=>TFM.sec(a)-TFM.sec(b));
  this.tfsEl.innerHTML=list.map(x=>`<button type="button" data-tf="${esc(x)}" class="${x===cur?'on':''}">${esc(x)}</button>`).join('')}
 msg(k,v){this.msgEl.dataset.k=k||'';this.msgEl.dataset.v=v?JSON.stringify(v):'';this.msgEl.textContent=k?t(k,v):'';this.msgEl.style.display=k?'grid':'none'}
 async load(){this.stop();const c=this.cfg,{sym,tf,mkt}=c,src=this.src;this.relabel();
  this.b=[];this.base=null;this.pending=null;this.meas=null;this.wsi=0;this.xv=new Map();this.xUsed=[];this.dexLine=null;this.info=null;this.pair=null;
  this.msg('loading',{sym:src==='dex'&&c.dex?c.dex.base+'/'+c.dex.quote:symLabel(sym,mkt)});const tok=this.tok={};
  try{let bars;
   if(src==='dex'){const pair=await this.resolveDex();if(tok!==this.tok)return;this.pair=pair;this.relabel();bars=await SRC.geckoBars(pair,tf)}
   else if(mkt==='index'){const pl=TFM.plan(tf),need=pl.k===1?720:Math.min(1500,pl.k*400);this.pl=pl;this.idxQ=[pl.base,need];const raw=await IDX().bars(sym,pl.base,need);if(pl.k>1){this.base=raw;bars=TFM.resample(raw,tf)}else bars=raw}
   else if(isExSrc(src)){const p0=TFM.plan(tf),need=p0.k===1?1000:Math.min(4000,p0.k*700);const r=await SRC.exBars(src,mkt,sym,tf,need);const pl=r.pl,raw=r.bars;this.pl=pl;
    if(pl.k>1){this.base=raw;bars=TFM.resample(raw,tf)}else bars=raw}
   else{const pl=TFM.plan(tf),need=pl.k===1?1000:Math.min(6000,pl.k*700);const raw=await SRC.binanceBars(mkt,sym,pl.base,need);this.pl=pl;
    if(pl.k>1){this.base=raw;bars=TFM.resample(raw,tf)}else bars=raw}
   if(tok!==this.tok)return;if(!bars.length)throw new Error(t('no_data'));this.b=bars;
   this.pr=prec(bars[bars.length-1].c);const capIdx=mkt==='index'&&bars[bars.length-1].c>1e6;if(mkt==='index'&&!capIdx)this.pr=2;
   this.cs.applyOptions({priceFormat:capIdx?{type:'custom',formatter:capFmt,minMove:1e6}:{type:'price',precision:this.pr,minMove:10**-this.pr}});
   this.cs.setData(bars.map(x=>({time:x.t,open:x.o,high:x.h,low:x.l,close:x.c})));this.padK=null;this.padFuture();this.vs.setData(bars.map(this.vb));
   this.compute();this.fit();this.msg('');this.legend(null);
   if(src==='dex')this.timers.push(setInterval(()=>this.pollDex(tok),30000));
   else if(mkt==='index'){this.timers.push(setInterval(()=>this.pollIdx(tok),30000));this.info={idx:sym};this.renderInfo()}
   else if(isExSrc(src)){this.xUsed=[];this.timers.push(setInterval(()=>this.pollEx(tok),XEXS.includes(src)?5000:3000))}
   else{this.ws();if(src==='all'){this.refreshExtra(tok);this.timers.push(setInterval(()=>this.refreshExtra(tok),30000))}}
   if(this.dexOn){setTimeout(()=>this.refreshDexLine(tok),3000);this.timers.push(setInterval(()=>this.refreshDexLine(tok),60000))}
   if(mkt!=='index'){this.refreshInfo(tok);this.timers.push(setInterval(()=>this.refreshInfo(tok),20000))}
   if(this.idx===S.active){bookTarget();renderWatch()}BOOK&&BOOK.setSymbols(cells.map(x=>x.cfg.sym))}
  catch(e){if(tok===this.tok){this.cs.setData([]);this.vs.setData([]);this.padK=null;try{this.padM.setData([]);this.padS.setData([])}catch(_){}this.resetSub();for(const k in this.lines)this.ch.removeSeries(this.lines[k]);this.lines={};this.draw();
   this.msg(e.code==='dex_none'?'dex_none':'load_fail',{sym:src==='dex'?SRC.base(sym):symLabel(sym,mkt),err:e.message})}}}
 async resolveDex(){const c=this.cfg;if(c.dex&&c.dex.pairAddress)return c.dex;
  const ps=SRC.matchPairs(await SRC.dexFind(c.sym),c.sym);if(!ps.length){const e=new Error('dex_none');e.code='dex_none';throw e}
  const p=ps[0];return{chainId:p.chainId,pairAddress:p.pairAddress,base:p.baseToken.symbol,quote:p.quoteToken.symbol,dexId:p.dexId}}
 vb=x=>({time:x.t,value:x.v+(this.xv.get(x.t)||0),color:x.c>=x.o?'rgba(8,153,129,.35)':'rgba(242,54,69,.35)'});
 ws(){const{sym,mkt}=this.cfg,bases=MK[mkt].ws,iv=TFM.bn(this.pl?this.pl.base:this.cfg.tf),url=bases[this.wsi%bases.length]+`${sym.toLowerCase()}@kline_${iv}`;
  const s=new WebSocket(url);this.sock=s;let got=false;
  const dead=setTimeout(()=>{if(!got&&this.sock===s){this.wsi++;s.close()}},8000); // немає даних — пробуємо запасну адресу
  s.onmessage=e=>{if(!got){got=true;this.wsFail=0;this.unpoll()}let k;try{k=JSON.parse(e.data).k}catch(_){return}if(!k)return;this.ingest({t:k.t/1000,o:+k.o,h:+k.h,l:+k.l,c:+k.c,v:+k.v})};
  s.onclose=()=>{clearTimeout(dead);if(this.sock===s){if(!got){this.wsi++;this.wsFail=(this.wsFail||0)+1;if(this.wsFail>=3)this.poll()}this.retry=setTimeout(()=>this.ws(),got?3000:this.wsFail>=3?20000:500)}}}
 /* потік Binance не відповідає → опитуємо REST (а він сам переходить на Bybit/OKX, якщо Binance лежить) */
 poll(){if(this.pollT)return;const{sym,mkt}=this.cfg,iv=TFM.bn(this.pl?this.pl.base:this.cfg.tf),tok=this.tok;
  const go=async()=>{try{const a=await SRC.bn(mkt,`/klines?symbol=${encodeURIComponent(sym)}&interval=${iv}&limit=2`);if(tok!==this.tok)return;for(const k of a)this.ingest({t:k[0]/1000,o:+k[1],h:+k[2],l:+k[3],c:+k[4],v:+k[5]})}catch(e){}};
  go();this.pollT=setInterval(go,3000);this.timers.push(this.pollT)}
 unpoll(){if(this.pollT){clearInterval(this.pollT);this.pollT=0}}
 /* нова базова свічка (з WebSocket або опитування біржі) */
 ingest(x){
   if(this.base){const B=this.base,bl=B[B.length-1];if(!bl||x.t<bl.t)return;if(x.t===bl.t)B[B.length-1]=x;else B.push(x);
    const bt=TFM.bucket(x.t,this.cfg.tf);let o=null;for(let i=B.length-1;i>=0&&TFM.bucket(B[i].t,this.cfg.tf)===bt;i--){const y=B[i];if(!o)o={t:bt,o:y.o,h:y.h,l:y.l,c:y.c,v:y.v};else{o.o=y.o;o.h=Math.max(o.h,y.h);o.l=Math.min(o.l,y.l);o.v+=y.v}}x=o}
   this.apply(x)}
 async pollEx(tok){if(document.hidden)return;try{const a=await SRC.exLast(this.src,this.cfg.mkt,this.cfg.sym,this.pl.base);if(tok!==this.tok)return;a.forEach(x=>this.ingest(x))}catch(e){}}
 /* час до закриття свічки — під міткою ціни на шкалі, як на TradingView */
 /* мітка останньої ціни + час до закриття свічки одним блоком на шкалі (власна мітка замість стандартної) */
 updCd(){const e=this.cdEl;if(!e)return;const b=this.b,n=b&&b.length;if(!n){e.hidden=true;return}
  const L=b[n-1],y=this.Y(L.c),H=this.main.clientHeight-(this.mainTs?this.ch.timeScale().height():0);
  if(y==null||y<-8||y>H+8){e.hidden=true;return}
  let cd='';if(this.cfg.mkt!=='index'&&!this.compact){const tf=String(this.cfg.tf);let end;if(/Y$/.test(tf)){const y=new Date(L.t*1000).getUTCFullYear();end=Date.UTC(y+(parseInt(tf)||1),0,1)/1000}else if(/M$/.test(tf)){const d=new Date(L.t*1000);end=Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+(parseInt(tf)||1),1)/1000}else end=L.t+(this.tsec||60);
   const r=Math.floor(end-Date.now()/1000);if(r>=0){const D=Math.floor(r/86400),h=Math.floor(r%86400/3600),m=Math.floor(r%3600/60),sec=r%60,z=v=>String(v).padStart(2,'0');cd=D?`${D}d ${z(h)}h`:h?`${z(h)}:${z(m)}:${z(sec)}`:`${z(m)}:${z(sec)}`}}
  let px;try{px=this.cs.priceFormatter().format(L.c)}catch(_){px=String(L.c)}
  const k=px+'|'+cd;if(e._k!==k){e._k=k;e.innerHTML=`<b>${esc(px)}</b>`+(cd?`<i>${cd}</i>`:'')}
  const W=this.ch.priceScale('right').width(),top=Math.max(0,Math.min(H-(cd?34:18),Math.round(y-9)));
  e.hidden=false;e.style.width=(W-2)+'px';e.style.top=top+'px';e.style.background=L.c>=L.o?UP:DN}
 padFuture(){const b=this.b;if(!b||!b.length){this.padK=null;this.padM.setData([]);this.padS.setData([]);this.padH.setData([]);this.padF.setData([]);return}const last=b[b.length-1].t,s=this.tsec||3600,tf=String(this.cfg.tf),key=last+'|'+s+'|'+tf;if(this.padK===key)return;this.padK=key;
  const out=[];if(/Y$/.test(tf)){const y=new Date(last*1000).getUTCFullYear(),k=parseInt(tf)||1;for(let i=1;i<=20;i++)out.push({time:Date.UTC(y+i*k,0,1)/1000})}else if(/M$/.test(tf)){const d=new Date(last*1000),k=parseInt(tf)||1;for(let i=1;i<=60;i++)out.push({time:Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+i*k,1)/1000})}else for(let i=1;i<=500;i++)out.push({time:last+i*s});
  try{this.padM.setData(out);this.padS.setData(out);this.padH.setData(out);this.padF.setData(out)}catch(e){}}
 apply(x){const b=this.b,last=b[b.length-1];if(!last||x.t<last.t)return;const prev=last.c;if(x.t===last.t)b[b.length-1]=x;else{b.push(x);this.padFuture()}
  this.cs.update({time:x.t,open:x.o,high:x.h,low:x.l,close:x.c});this.vs.update(this.vb(x));checkAlerts(this,prev,x.c);
  if(!this.pend)this.pend=setTimeout(()=>{this.pend=0;this.compute()},900)}
 async pollDex(tok){try{const bars=await SRC.geckoBars(this.pair,this.cfg.tf);if(tok!==this.tok||!bars.length)return;const last=this.b[this.b.length-1];
  for(const x of bars)if(!last||x.t>=last.t)this.apply(x)}catch(e){}}
 async refreshExtra(tok){try{const r=await SRC.extraVolume(this.cfg.mkt,this.cfg.sym,this.cfg.tf);if(tok!==this.tok)return;this.xv=r.map;this.xUsed=r.used;this.vs.setData(this.b.map(this.vb));this.legend(null)}catch(e){}}
 async refreshDexLine(tok){try{const st=this.info&&this.info.dex;const top=st?st.top:SRC.matchPairs(await SRC.dexFind(this.cfg.sym),this.cfg.sym,this.b.length?this.b[this.b.length-1].c:undefined)[0];if(!top)return;
  const bars=await SRC.geckoBars({chainId:top.chainId,pairAddress:top.pairAddress},this.cfg.tf);if(tok!==this.tok)return;const m=new Map(bars.map(x=>[x.t,x.c]));this.dexLine=m;this.compute()}catch(e){}}
 async pollIdx(tok){try{const [ib,need]=this.idxQ,v=await IDX().live(this.cfg.sym,ib,need);if(tok!==this.tok||!v||!this.b.length)return;
  const b=this.b,L=b[b.length-1],step=this.tsec;if(v.t>L.t&&v.t>=L.t+step){this.load();return}
  L.c=v.c;L.h=Math.max(L.h,v.c);L.l=Math.min(L.l,v.c);this.cs.update({time:L.t,open:L.o,high:L.h,low:L.l,close:L.c});this.legend(null);this.draw()}catch(e){}}
 async refreshInfo(tok){const c=this.cfg,src=this.src,inf={};
  try{if(src==='dex'){const ps=await SRC.dexSearch(this.pair.pairAddress);inf.pool=ps.find(p=>p.pairAddress===this.pair.pairAddress)||ps[0]||null}
   else{inf.cex=await SRC.tickers(c.mkt,c.sym);if(this.dexOn){const ref=(inf.cex.Binance||inf.cex.Bybit||inf.cex.OKX||{}).p;inf.dex=await SRC.dexStats(c.sym,ref)}}}catch(e){}
  if(tok!==this.tok)return;this.info=inf;this.renderInfo()}
 renderInfo(){const inf=this.info,el=this.infoEl;if(!inf){el.textContent='';el.hidden=true;return}el.hidden=false;const p=[];
  if(inf.idx){p.push(`<b>${esc(inf.idx)}</b> ${esc(IDX().name(inf.idx,LANG))}`,`<span class="mute">${esc(t(inf.idx==='DXY'?'dxy_note':'idx_note'))}</span>`)}
  if(inf.pool){const x=inf.pool;p.push(`<b>${esc(x.baseToken.symbol)}/${esc(x.quoteToken.symbol)}</b> ${esc(SRC.chainName(x.chainId))} · ${esc(x.dexId)}`,`$${pxS(+x.priceUsd)}`,`${esc(t('info_liq'))} ${usdS((x.liquidity||{}).usd||0)}`,`${esc(t('info_vol24'))} ${usdS((x.volume||{}).h24||0)}`)}
  let cexV=0,ref=null;
  if(inf.cex){for(const n of Object.keys(inf.cex)){const v=inf.cex[n];if(!v)continue;if(!ref)ref=v.p;cexV+=v.v;p.push(`${n} <b>${pxS(v.p)}</b>`)}if(cexV)p.push(`CEX ${esc(t('info_vol24'))} ${usdS(cexV)}`)}
  if(inf.dex&&ref){const d=inf.dex,sp=(d.price-ref)/ref*100;p.push(`DEX <b>${pxS(d.price)}</b> (${esc(t('info_pools',{n:d.n}))})`,`${esc(t('info_spread'))} <b class="${sp>=0?'up':'dn'}">${sp>=0?'+':''}${sp.toFixed(2)}%</b>`,`DEX ${esc(t('info_vol24'))} ${usdS(d.vol)}`,`CEX+DEX ${usdS(cexV+d.vol)}`)}
  el.innerHTML=p.join('<span class="sep">·</span>');el.hidden=!p.length}
 stop(){this.pollT=0;this.wsFail=0;clearTimeout(this.retry);clearTimeout(this.pend);this.pend=0;(this.timers||[]).forEach(clearInterval);this.timers=[];if(this.sock){const s=this.sock;this.sock=null;try{s.close()}catch(e){}}}
 retheme(){const o=look();this.ch.applyOptions(o);this.sc.applyOptions(o);this.hc.applyOptions(o);this.hc.applyOptions({rightPriceScale:{scaleMargins:{top:.18,bottom:.32}}});this.resetHr();this.fc.applyOptions(o);this.fc.applyOptions({rightPriceScale:{scaleMargins:{top:.2,bottom:.08}}});this.resetFr();for(const k in this.lines)this.ch.removeSeries(this.lines[k]);this.lines={};this.resetSub();this.compute();this.draw()}
 destroy(){this.stop();this.tok={};this.ro.disconnect();this.ch.remove();this.sc.remove();this.hc.remove();this.fc.remove();this.el.remove();this.chEl.remove();if(HOV===this)HOV=null}
 resetSub(){for(const k in this.subs)this.sc.removeSeries(this.subs[k]);this.subs={}}
 resetHr(){for(const k in this.hrs||{})this.hc.removeSeries(this.hrs[k]);this.hrs={};this.hrF=null}
 get hrOn(){return!this.compact&&S.ind.hr.on}
 get frOn(){return!this.compact&&S.ind.fr.on&&this.cfg.mkt!=='index'&&this.src!=='dex'}
 get mainTs(){return this.osc==='none'&&!this.hrOn&&!this.frOn}
 resetFr(){for(const k in this.frs||{})this.fc.removeSeries(this.frs[k]);this.frs={};this.frMap=null}
 toLatest(){const ts=this.ch.timeScale(),r=ts.getVisibleLogicalRange(),n=this.b.length;if(!r||!n)return;const w=r.to-r.from,f0=r.from,f1=n-1+Math.max(3,Math.round(w*.12))-w,t0=performance.now(),D=matchMedia('(prefers-reduced-motion: reduce)').matches?0:350;
  const step=now=>{const k=D?1:Math.min(1,(now-t0)/D),e=1-(1-k)**3,f=f0+(f1-f0)*e;ts.setVisibleLogicalRange({from:f,to:f+w});if(k<1)requestAnimationFrame(step)};requestAnimationFrame(step)}
 updRt(){const r=this.ch.timeScale().getVisibleLogicalRange(),n=this.b.length,show=!!(r&&n&&r.to<n-3);this.rtBtn.hidden=!show;
  if(show){this.rtBtn.style.right=(this.ch.priceScale('right').width()+10)+'px';this.rtBtn.style.bottom=(this.mainTs?this.ch.timeScale().height()+10:10)+'px'}}
 compute(){const b=this.b;if(!b.length)return;const t=b.map(x=>x.t),c=b.map(x=>x.c),I=S.ind,used=new Set();
  const L=(key,arr,opt)=>{used.add(key);let s=this.lines[key];if(!s)s=this.lines[key]=this.ch.addLineSeries({...LO,...opt});s.setData(ser(t,arr))};
  if(I.ema.on)String(I.ema.p).split(',').map(Number).filter(x=>x>0).slice(0,4).forEach((p,k)=>L('ema'+k,ema(c,p),{color:EC[k],title:''}));
  if(I.ma.on)L('ma',sma(c,+I.ma.p||200),{color:th().ma,lineWidth:2});
  if(I.st.on){const s=supertrend(b,+I.st.p||10,+I.st.m||3);L('stu',s.up,{color:UP,lineWidth:2});L('std',s.dn,{color:DN,lineWidth:2})}
  this.cloud=null;if(I.ichi.on){const s=ichi(b);L('it',s.t,{color:'#42a5f5'});L('ik',s.k,{color:DN});L('ia',s.a,{color:'rgba(8,153,129,.7)'});L('ib',s.s,{color:'rgba(242,54,69,.7)'});this.cloud=s}
  const band=(key,mid,dev,col)=>{L(key+'m',mid,{color:col,lineStyle:2});L(key+'u',mid.map((x,i)=>x==null||dev[i]==null?N:x+dev[i]),{color:col});L(key+'l',mid.map((x,i)=>x==null||dev[i]==null?N:x-dev[i]),{color:col})};
  if(I.bb.on){const p=+I.bb.p||20,m=sma(c,p),d=stdev(c,p,m);band('bb',m,d.map(x=>x==null?N:x*(+I.bb.m||2)),'rgba(66,165,245,.8)')}
  if(I.kc.on){const p=+I.kc.p||20,a=atr(b,10);band('kc',ema(c,p),a.map(x=>x==null?N:x*(+I.kc.m||2)),'rgba(171,71,188,.8)')}
  if(I.vwap.on&&this.tsec<86400)L('vwap',vwap(b),{color:'#ff9800',lineWidth:2});
  if(this.dexOn&&this.dexLine)L('dexl',t.map(x=>this.dexLine.get(x)??N),{color:'#7B61FF',lineWidth:2,lineStyle:2,lastValueVisible:true,title:'DEX'});
  for(const k in this.lines)if(!used.has(k)){this.ch.removeSeries(this.lines[k]);delete this.lines[k]}
  this.vs.applyOptions({visible:!!I.vol.on});
  const a14=atr(b,14);this.fvg=I.fvg.on?fvgs(b,a14):null;
  const levs=String(I.liq.l).split(',').map(Number).filter(x=>x>1&&x<=200);this.liq=I.liq.on&&levs.length?liqMap(b,levs):null;
  const r=rsi(c,14);this.lastRsi=r[r.length-1];this.cmap=new Map(b.map(x=>[x.t,x.c]));
  this.subChart(t,c,b,r);this.draw();this.updRt();this.legend(null)}
 /* Hash Ribbons: SMA30/SMA60 хешрейту BTC. 30 < 60 — капітуляція майнерів (червоний), перетин 30 вгору — сигнал Buy */
 hrChart(tt,cc){this.el.classList.toggle('hr',this.hrOn);if(!this.hrOn){this.resetHr();return}
  /* часові точки свічок у нижній панелі — щоб логічні індекси збігались з основним графіком */
  if(!this.hrs)this.hrs={};if(!this.hrs.base)this.hrs.base=this.hc.addLineSeries({visible:false,lastValueVisible:false,priceLineVisible:false,crosshairMarkerVisible:false});this.hrs.base.setData(tt.map(time=>({time})));requestAnimationFrame(()=>{const r=this.ch.timeScale().getVisibleLogicalRange();if(r)try{this.hc.timeScale().setVisibleLogicalRange(r)}catch(e){}});
  const H=HR.data;if(!H){loadHr();this.hrLeg(t('hr_loading'));return}if(!H.length){this.hrLeg(t('hr_fail'));return}
  const n=H.length,s30=[],s60=[];let a30=0,a60=0;for(let i=0;i<n;i++){a30+=H[i][1];a60+=H[i][1];if(i>=30)a30-=H[i-30][1];if(i>=60)a60-=H[i-60][1];s30.push(i>=29?a30/30:null);s60.push(i>=59?a60/60:null)}
  const at=ts=>{let lo=0,hi=n-1;if(ts<H[0][0])return-1;while(lo<hi){const m=(lo+hi+1)>>1;if(H[m][0]<=ts)lo=m;else hi=m-1}return lo};
  /* як у Capriole Hash Ribbons: 1м (SMA30) під 2м (SMA60) — капітуляція (сірий кружок), перетин назад — Recovery (зелений),
     перший позитивний імпульс ціни (SMA10 > SMA20) після відновлення — Buy (синій) */
  const m10=[],m20=[];{let x=0,y=0;for(let i=0;i<cc.length;i++){x+=cc[i];y+=cc[i];if(i>=10)x-=cc[i-10];if(i>=20)y-=cc[i-20];m10.push(i>=9?x/10:null);m20.push(i>=19?y/20:null)}}
  const d30=[],d60=[],mk=[],F=[];let prev=null,wait=false;
  tt.forEach((time,i)=>{const k=at(time);if(k<0||s60[k]==null){d30.push({time});d60.push({time});return}const up=s30[k]>=s60[k],pm=m10[i]!=null&&m20[i]!=null?m10[i]>m20[i]:null;
   if(prev===true&&!up){mk.push({time,position:'aboveBar',color:'#9598a1',shape:'circle',text:'Capitulation'});wait=false}
   if(prev===false&&up){mk.push({time,position:'belowBar',color:'#089981',shape:'circle',text:'Recovery'});wait=true}
   if(wait&&up&&pm){mk.push({time,position:'belowBar',color:'#2962ff',shape:'circle',text:'Buy'});wait=false}
   /* колір 1м: капітуляція — червоний; відновлення — зеленіє в міру того, як 1м відривається від 2м; після Buy — синій */
   const g=Math.max(0,Math.min(1,(s30[k]/s60[k]-1)/.04));
   d30.push({time,value:s30[k],color:!up?'#f23645':wait?`rgb(${Math.round(120-112*g)},${Math.round(190-37*g)},${Math.round(160-31*g)})`:'#2962ff'});d60.push({time,value:s60[k]});
   F.push({i,a:s30[k],b:s60[k],up});prev=up});
  this.hrF=F;this.hrMap=new Map(d30.filter(x=>x.value!=null).map(x=>[x.time,x.value]));
  const P={...LO,priceFormat:{type:'custom',formatter:v=>v.toFixed(0)+' EH/s',minMove:1}};
  if(!this.hrs.s60){this.hrs.s60=this.hc.addLineSeries({...P,color:'#9598a1',lineWidth:1,lastValueVisible:false,priceLineVisible:false});
   /* заливка між стрічками */
   this.hrs.s60.attachPrimitive({paneViews:()=>[{zOrder:()=>'bottom',renderer:()=>({draw:tg=>tg.useMediaCoordinateSpace(({context:g})=>this.hrFill(g))})}]})}
  if(!this.hrs.s30)this.hrs.s30=this.hc.addLineSeries({...P,color:'#089981',lineWidth:2,lastValueVisible:true,priceLineVisible:false});
  this.hrs.s60.setData(d60);this.hrs.s30.setData(d30);this.hrs.s30.setMarkers(mk);
  const lk=at(tt[tt.length-1]);this.hrLeg(lk>=0&&s60[lk]!=null?`Hash Ribbons (BTC) 30D <i style="color:${s30[lk]>=s60[lk]?'var(--up)':'var(--dn)'}">${s30[lk].toFixed(0)}</i> · 60D <i>${s60[lk].toFixed(0)}</i> EH/s · ${esc(s30[lk]>=s60[lk]?t('hr_ok'):t('hr_cap'))}`:'Hash Ribbons (BTC)')}
 hrFill(g){const F=this.hrF,s=this.hrs&&this.hrs.s60;if(!F||!F.length||!s)return;const ts=this.hc.timeScale(),r=ts.getVisibleLogicalRange();if(!r)return;
  for(let k=1;k<F.length;k++){const p=F[k-1],q=F[k];if(q.i<r.from-1||p.i>r.to+1)continue;const x1=ts.logicalToCoordinate(p.i),x2=ts.logicalToCoordinate(q.i);if(x1==null||x2==null)continue;
   const a1=s.priceToCoordinate(p.a),b1=s.priceToCoordinate(p.b),a2=s.priceToCoordinate(q.a),b2=s.priceToCoordinate(q.b);if(a1==null||b1==null||a2==null||b2==null)continue;
   g.fillStyle=q.up?'rgba(8,153,129,.16)':'rgba(242,54,69,.2)';g.beginPath();g.moveTo(x1,a1);g.lineTo(x2,a2);g.lineTo(x2,b2);g.lineTo(x1,b1);g.closePath();g.fill()}}
 /* Фандінг (між графіком і RSI): гістограма % за 8 год, зважена на OI Binance/Bybit/OKX; зелений — лонги платять шортам, червоний — навпаки */
 frChart(tt){this.el.classList.toggle('fr',this.frOn);if(!this.frOn){this.resetFr();return}
  if(!this.frs)this.frs={};if(!this.frs.base)this.frs.base=this.fc.addLineSeries({visible:false,lastValueVisible:false,priceLineVisible:false,crosshairMarkerVisible:false,priceFormat:{type:'custom',formatter:v=>(v>0?'+':'')+v.toFixed(4)+'%',minMove:.0001}});this.frs.base.setData(tt.map(time=>({time})));
  const base=SRC.base(this.cfg.sym),tok=this.tok,leg=h=>{const e=this.el.querySelector('.fleg');if(e)e.innerHTML=h};
  if(!this.frD||this.frD.b!==base){leg(esc(t('fr_loading')));SRC.funding(base).then(d=>{if(tok!==this.tok)return;this.frD={b:base,d};this.compute()}).catch(()=>{if(tok!==this.tok)return;this.frD={b:base,d:{data:[],used:[]}};this.compute()});if(!this.frD||this.frD.b!==base)return}
  const F=this.frD.d.data;if(!F.length){leg(esc(t('fr_none')));if(this.frs.h)this.frs.h.setData([]);return}
  const W8=28800,M=new Map(F),sec=this.tsec||3600,val=time=>{if(sec<=W8)return M.get(Math.floor(time/W8)*W8);let a=0,n=0;for(let x=Math.floor(time/W8)*W8;x<time+sec;x+=W8){const v=M.get(x);if(v!=null){a+=v;n++}}return n?a/n:undefined};
  const data=tt.map(time=>{const v=val(time);return v==null?{time}:{time,value:v*100,color:v>=0?UP:DN}});
  if(!this.frs.h)this.frs.h=this.fc.addHistogramSeries({priceFormat:{type:'custom',formatter:v=>(v>=0?'+':'')+v.toFixed(4)+'%',minMove:.0001},lastValueVisible:true,priceLineVisible:false,base:0});
  this.frs.h.setData(data);this.frMap=new Map(data.filter(x=>x.value!=null).map(x=>[x.time,x.value]));
  const lv=data.filter(x=>x.value!=null),last=lv.length?lv[lv.length-1].value:F[F.length-1][1]*100,ex=this.frD.d.used.map(x=>({bn:'Binance',by:'Bybit',ok:'OKX'})[x]).join('+');
  leg(`${esc(t('fr_name'))} <span class="fm">${esc(t('fr_sub'))} · ${esc(ex)}</span> <i style="color:${last>=0?'var(--up)':'var(--dn)'}">${last>=0?'+':''}${last.toFixed(4)}%</i>`);
  requestAnimationFrame(()=>{const r=this.ch.timeScale().getVisibleLogicalRange();if(r)try{this.fc.timeScale().setVisibleLogicalRange(r)}catch(e){}})}
 hrLeg(h){const e=this.el.querySelector('.hleg');if(e)e.innerHTML=h}
 subChart(t,c,b,r){const o=this.osc;this.el.classList.toggle('nosub',o==='none');this.ch.timeScale().applyOptions({visible:this.mainTs});this.sc.timeScale().applyOptions({visible:!this.hrOn});this.fc.timeScale().applyOptions({visible:o==='none'&&!this.hrOn});this.hrChart(t,c);this.frChart(t);this.subSer=null;this.subMap=null;
  if(o==='none'){this.resetSub();return}
  const prim=(s,arr)=>{this.subSer=s;this.subMap=new Map();t.forEach((x,i)=>{if(arr[i]!=null&&isFinite(arr[i]))this.subMap.set(x,arr[i])})};
  const SL=(key,data,opt,lv,hist)=>{let s=this.subs[key];if(!s){s=this.subs[key]=hist?this.sc.addHistogramSeries({...LO,...opt}):this.sc.addLineSeries({...LO,lastValueVisible:true,...opt});
   (lv||[]).forEach(p=>s.createPriceLine({price:p,color:th().lvl,lineStyle:2,lineWidth:1,axisLabelVisible:false}))}s.setData(data)};
  if(o==='rsi'){if(!this.subs.rsiBand)this.subs.rsiBand=this.sc.addBaselineSeries({...LO,lastValueVisible:false,baseValue:{type:'price',price:30},topFillColor1:'rgba(171,71,188,.09)',topFillColor2:'rgba(171,71,188,.09)',topLineColor:'rgba(0,0,0,0)',bottomFillColor1:'rgba(0,0,0,0)',bottomFillColor2:'rgba(0,0,0,0)',bottomLineColor:'rgba(0,0,0,0)',lineWidth:1,autoscaleInfoProvider:()=>({priceRange:{minValue:30,maxValue:70}})});
   this.subs.rsiBand.setData(t.map(time=>({time,value:70})));
   /* заливка-градієнт там, де RSI виходить за 70 (зелена) або 30 (червона), як на TradingView */
   const NA={autoscaleInfoProvider:()=>null,lastValueVisible:false,priceLineVisible:false,crosshairMarkerVisible:false,lineWidth:1,topLineColor:'rgba(0,0,0,0)',bottomLineColor:'rgba(0,0,0,0)'};
   if(!this.subs.rsiOB)this.subs.rsiOB=this.sc.addBaselineSeries({...LO,...NA,baseValue:{type:'price',price:70},topFillColor1:'rgba(8,153,129,.75)',topFillColor2:'rgba(8,153,129,.05)',bottomFillColor1:'rgba(0,0,0,0)',bottomFillColor2:'rgba(0,0,0,0)'});
   if(!this.subs.rsiOS)this.subs.rsiOS=this.sc.addBaselineSeries({...LO,...NA,baseValue:{type:'price',price:30},topFillColor1:'rgba(0,0,0,0)',topFillColor2:'rgba(0,0,0,0)',bottomFillColor1:'rgba(242,54,69,.05)',bottomFillColor2:'rgba(242,54,69,.75)'});
   this.subs.rsiOB.setData(ser(t,r.map(v=>v==null?null:Math.max(70,v))));this.subs.rsiOS.setData(ser(t,r.map(v=>v==null?null:Math.min(30,v))));
   const fresh=!this.subs.rsi;SL('rsi',ser(t,r),{color:'#7e57c2'});
   {const L=14,ma=r.map((_,i)=>{if(i<L-1)return null;let a=0;for(let k=i-L+1;k<=i;k++){if(r[k]==null)return null;a+=r[k]}return a/L});SL('rsiMa',ser(t,ma),{color:'#f7c948',lineWidth:1,crosshairMarkerVisible:false})}
   if(fresh){const s=this.subs.rsi,c2=th().rsiL;[70,30].forEach(p=>s.createPriceLine({price:p,color:c2,lineStyle:2,lineWidth:1,axisLabelVisible:false}));s.createPriceLine({price:50,color:th().lvl,lineStyle:1,lineWidth:1,axisLabelVisible:false})}
   prim(this.subs.rsi,r)}
  if(o==='macd'){const m=macd(c);SL('h',t.map((time,i)=>m.h[i]==null?{time}:{time,value:m.h[i],color:m.h[i]>=0?'rgba(8,153,129,.6)':'rgba(242,54,69,.6)'}),{},[0],true);SL('m',ser(t,m.m),{color:'#42a5f5'});SL('s',ser(t,m.s),{color:'#ff9800'});prim(this.subs.m,m.m)}
  if(o==='stoch'){const s=stochRsi(c);SL('k',ser(t,s.K),{color:'#42a5f5'},[80,20]);SL('d',ser(t,s.D),{color:'#ff9800'});prim(this.subs.k,s.K)}
  if(o==='atr'){const a=atr(b,14);SL('atr',ser(t,a),{color:DN});prim(this.subs.atr,a)}
  if(o==='obv'){const a=obv(b);SL('obv',ser(t,a),{color:UP,priceFormat:{type:'volume'}});prim(this.subs.obv,a)}}
 legend(d){const b=this.b;if(!b.length){this.leg.textContent='';return}
  const x=d&&d.open!=null?{o:d.open,h:d.high,l:d.low,c:d.close}:b[b.length-1],f=v=>v.toFixed(this.pr),ch=(x.c-x.o)/x.o*100;
  const s=this.src,vx=this.cfg.mkt==='index'||s==='dex'?'':s==='all'?(this.xUsed&&this.xUsed.length?` <em title="${esc(t('agg_title'))}">Vol: Binance+${this.xUsed.join('+')}</em>`:''):` <em>Vol: ${SRCN[s]}</em>`;
  this.leg.innerHTML=`O <i>${f(x.o)}</i> H <i>${f(x.h)}</i> L <i>${f(x.l)}</i> C <i style="color:${ch>=0?'var(--up)':'var(--dn)'}">${f(x.c)} (${ch>=0?'+':''}${ch.toFixed(2)}%)</i>${vx}`}
 /* координати */
 idxOf(t){const b=this.b,n=b.length,s=this.tsec;if(t>=b[n-1].t)return n-1+(t-b[n-1].t)/s;if(t<=b[0].t)return(t-b[0].t)/s;
  let lo=0,hi=n-1;while(hi-lo>1){const m=(lo+hi)>>1;if(b[m].t<=t)lo=m;else hi=m}return lo+(t-b[lo].t)/(b[hi].t-b[lo].t)}
 timeOf(i){const b=this.b,n=b.length,s=this.tsec;if(i>=n-1)return b[n-1].t+(i-n+1)*s;if(i<=0)return b[0].t+i*s;const f=Math.floor(i);return b[f].t+(i-f)*(b[f+1].t-b[f].t)}
 /* logicalToCoordinate у lightweight-charts 4.1 не вміє дробові індекси (повертає 0), тож інтерполюємо між сусідніми свічками */
 X(i){if(i==null||!isFinite(i))return null;const ts=this.ch.timeScale(),f=Math.floor(i),x0=ts.logicalToCoordinate(f);if(x0==null||i===f)return x0;const x1=ts.logicalToCoordinate(f+1);return x1==null?x0:x0+(i-f)*(x1-x0)}
 Y(p){return this.cs.priceToCoordinate(p)}
 /* дробовий логічний індекс під курсором: coordinateToLogical округлює до свічки, через це пензель ішов «сходинками» */
 lgx(x){const ts=this.ch.timeScale(),L=ts.coordinateToLogical(x);if(L==null)return null;const xc=ts.logicalToCoordinate(L),xn=ts.logicalToCoordinate(L+1),bs=xc!=null&&xn!=null&&xn>xc?xn-xc:6;return xc==null?L:L+(x-xc)/bs}
 rawPt(p){return{t:this.timeOf(this.lgx(p.x)),p:this.cs.coordinateToPrice(p.y)}}
 /* магніт: точка прилипає до High або Low найближчої свічки */
 pt(p){const P=this.rawPt(p);if(!S.magnet||P.p==null)return P;const n=this.b.length,i=Math.round(this.ch.timeScale().coordinateToLogical(p.x));
  if(i<0||i>=n)return P;const x=this.b[i],yh=this.Y(x.h),yl=this.Y(x.l);if(yh==null||yl==null)return P;
  return{t:x.t,p:Math.abs(yh-p.y)<=Math.abs(yl-p.y)?x.h:x.l}}
 click(p){const tool=S.tool;if(!this.b.length)return;
  if(this.meas&&!this.meas.live){this.meas=null;this.draw();if(tool==='cursor')return}
  if(tool==='cursor'){if(this.badge&&Math.hypot(p.x-this.badge.x,p.y-this.badge.y)<13){delItem(SEL);return}const h=this.hit(p);select(h?{...h,key:this.key}:null);return}
  if(tool==='measure')return;
  const key=this.key,D=(S.draw[key]||=[]);
  if(tool==='erase'){const h=this.hit(p);if(h)delItem({...h,key});return}
  if(tool==='alert'){const P=this.rawPt(p);if(P.p==null)return;addAlert(this.cfg.sym,this.cfg.mkt,'price',+P.p.toFixed(this.pr),this.cfg.tf);done();save();redraw(key);return}
  const def=DR.TOOLS[tool];if(!def||def.free)return;if(S.drawHide)setDrawHide(false);
  const P=this.pt(p);if(P.p==null)return;
  if(def.n===1){commitDraw(this,{type:tool,pts:[tool==='vline'?{t:P.t,p:null}:tool==='h'?{t:null,p:P.p}:P]});return}
  if(!this.pending)this.pending={type:tool,pts:[P]};else this.pending.pts.push(P);
  if(def.n>0&&this.pending.pts.length>=def.n){const d=this.pending;this.pending=null;commitDraw(this,{type:d.type,pts:d.pts})}else this.draw()}
 dims(){return[this.main.clientWidth-this.ch.priceScale('right').width(),this.main.clientHeight-(this.mainTs?this.ch.timeScale().height():0)]}
 view(W,H){const c=th();return{X:i=>this.X(i)??-1e4,Y:p=>this.Y(p),idx:t=>this.idxOf(t),b:this.b,W,H,f:v=>v.toFixed(this.pr),dur:fmtDur,barsW:t('bars'),bg:c.bg,ink:c.ma,font:FONT}}
 handleAt(p){if(!SEL||SEL.kind!=='d'||SEL.key!==this.key||S.drawHide||!this.b.length)return-1;const[W,H]=this.dims();let k=-1,bd=8;
  for(const[x,y,i]of DR.handles(SEL.obj,this.view(W,H))){const d=Math.hypot(p.x-x,p.y-y);if(d<bd){bd=d;k=i}}return k}
 hit(p){const key=this.key,D=S.draw[key]||[];let best=null,bd=7;if(!this.b.length)return null;
  if(!S.drawHide){const[W,H]=this.dims(),V=this.view(W,H);for(let i=D.length-1;i>=0;i--){const d=D[i],dd=DR.hit(d,V,p);if(dd<bd){bd=dd;best={kind:'d',obj:d}}if(bd<=0)break}}
  this.myAlerts().forEach(a=>{if(a.kind==='price'&&!a.fired){const d=Math.abs(this.Y(a.v)-p.y);if(d<bd){bd=d;best={kind:'a',obj:a}}}});
  return best}
 myAlerts(){return S.alerts.filter(a=>a.sym===this.cfg.sym&&a.mkt===this.cfg.mkt)}
 /* малювання на полотні */
 draw(){const cv=this.cv,w=this.main.clientWidth,h=this.main.clientHeight,dpr=window.devicePixelRatio||1;
  if(cv.width!==Math.round(w*dpr)||cv.height!==Math.round(h*dpr)){cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr);cv.style.width=w+'px';cv.style.height=h+'px'}
  this.updCd();const g=cv.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h);const b=this.b,n=b.length,r=this.ch.timeScale().getVisibleLogicalRange();if(!n||!r)return;
  const W=w-this.ch.priceScale('right').width(),H=h-(this.mainTs?this.ch.timeScale().height():0),X=i=>this.X(i)??-1e4,Y=p=>this.Y(p),f=v=>v.toFixed(this.pr);
  if(W<=0||H<=0)return;
  g.save();g.beginPath();g.rect(0,0,W,H);g.clip();g.font=FONT;
  if(this.liq){/* градієнт: яскравість плавно росте з обсягом (16 відтінків, лінійно від найбільшого скупчення). рівні прив'язані до ціни і барів (а не до пікселів екрана) → рухаються разом з графіком без тремтіння */
   const p0=this.cs.coordinateToPrice(0),p1=this.cs.coordinateToPrice(H);
   if(p0!=null&&p1!=null&&p0>p1){const want=(p0-p1)/(H/3),e=Math.pow(10,Math.floor(Math.log10(want))),m=want/e,nice=(m<1.5?1:m<3.5?2:m<7.5?5:10)*e;
    if(!this.liqStep||this.liqStep/want>2.2||want/this.liqStep>2.2)this.liqStep=nice;
    const st=this.liqStep,i0=Math.max(0,Math.floor(r.from)-1),nb=n-i0,cells=new Map();
    for(const z of this.liq.lv){if(z.e!=null&&z.e<i0)continue;if(z.p<p1-st||z.p>p0+st)continue;const k=Math.floor(z.p/st)*2+(z.s?0:1);let D=cells.get(k);if(!D){D=new Float32Array(nb+1);cells.set(k,D)}
     const a1=Math.max(0,z.i-i0),a2=z.e==null?nb:Math.max(0,z.e-i0);if(a2<=a1)continue;D[a1]+=z.w;D[a2]-=z.w}
    const all=[];for(const D of cells.values()){let a=0;for(let j=0;j<nb;j++){a+=D[j];D[j]=a;if(a>0)all.push(a)}}
    if(all.length){all.sort((x,y)=>x-y);const mn=all[Math.floor(all.length*.35)]||0,mx=all[Math.floor(all.length*.98)]||1,bs=this.ch.timeScale().options().barSpacing,
     tier=v=>v<=0?0:1+Math.round(15*Math.max(0,Math.min(1,(v-mn)/Math.max(1e-9,mx-mn)))),A=[0,...Array.from({length:16},(_,i)=>.07+.73*Math.pow(i/15,1.4))],xe=j=>j>=nb-1?Math.min(W,X(n-1)+bs/2):X(i0+j)+bs/2;
     /* вертикальне розмиття: сусідні рівні зливаються в одну полку з градієнтом до країв (ширше і м'якше) */
     const KR=[1,.55,.22],SM=new Map();for(const[k,D]of cells){const s=k%2,b0=(k-s)/2;for(let d=-2;d<=2;d++){const k2=(b0+d)*2+s,f=KR[Math.abs(d)];let T=SM.get(k2);if(!T){T=new Float32Array(nb);SM.set(k2,T)}for(let j=0;j<nb;j++){if(D[j]<=mn)continue;const v=D[j]*f;if(v>T[j])T[j]=v}}}
     g.save();g.beginPath();g.rect(0,0,W,H);g.clip();
     for(const[k,D]of SM){const s=k%2,b0=(k-s)/2,ya=Y((b0+1)*st),yb=Y(b0*st);if(ya==null||yb==null)continue;const hh=Math.max(1,yb-ya+.5);if(ya>H||yb<0)continue;
      let j=0;while(j<nb){const t0=tier(D[j]);let j2=j;while(j2+1<nb&&tier(D[j2+1])===t0)j2++;
       if(t0){g.fillStyle=t0>=16?(s?'rgb(0,230,90)':'rgb(255,0,55)'):`rgba(${s?LIQ_L:LIQ_S},${A[t0]})`;const xa=X(i0+j)-bs/2;g.fillRect(xa,ya,xe(j2)-xa,hh)}j=j2+1}}
     g.restore()}}}
  if(this.cloud){const{a,s}=this.cloud;for(let i=Math.max(1,Math.floor(r.from));i<=Math.min(n-1,Math.ceil(r.to));i++){if(a[i]==null||s[i]==null||a[i-1]==null||s[i-1]==null)continue;
    g.fillStyle=a[i]>=s[i]?'rgba(8,153,129,.13)':'rgba(242,54,69,.13)';g.beginPath();g.moveTo(X(i-1),Y(a[i-1]));g.lineTo(X(i),Y(a[i]));g.lineTo(X(i),Y(s[i]));g.lineTo(X(i-1),Y(s[i-1]));g.fill()}}
  if(this.fvg)for(const z of this.fvg){if(z.e!=null&&z.e<r.from)continue;const x1=X(z.i),x2=z.e==null?W:X(z.e),y1=Y(z.top),y2=Y(z.bot);if(y1==null||y2==null)continue;
   const open=z.e==null;g.fillStyle=z.bull?`rgba(8,153,129,${open?.22:.09})`:`rgba(242,54,69,${open?.22:.09})`;g.fillRect(x1,y1,x2-x1,y2-y1);
   if(open){g.strokeStyle=z.bull?'rgba(8,153,129,.6)':'rgba(242,54,69,.6)';g.strokeRect(x1+.5,y1+.5,x2-x1,y2-y1)}}
  const prof=(P,x0,len,dir,x2)=>{for(let k=0;k<P.v.length;k++){const ya=Y(P.lo+(k+1)*P.st),yb=Y(P.lo+k*P.st);if(ya==null||yb==null)continue;const hh=Math.max(1,yb-ya-1),L=P.v[k]/P.max*len,U=P.up[k]/P.max*len,va=k>=P.va[0]&&k<=P.va[1];
    g.fillStyle=`rgba(41,98,255,${va?.45:.2})`;g.fillRect(dir<0?x0-U:x0,ya,U,hh);g.fillStyle=`rgba(255,152,0,${va?.45:.2})`;g.fillRect(dir<0?x0-L:x0+U,ya,L-U,hh)}
   const yp=Y(P.lo+(P.poc+.5)*P.st);if(yp!=null){g.strokeStyle='#f0b90b';g.setLineDash([4,3]);g.beginPath();g.moveTo(x2??(dir<0?0:x0),yp);g.lineTo(dir<0?x0:x0+len*1.6,yp);g.stroke();g.setLineDash([])}};
  if(S.ind.vp.on){const i0=Math.max(0,Math.floor(r.from)),i1=Math.min(n-1,Math.ceil(r.to));if(i1>i0)prof(profile(b,i0,i1,Math.max(10,Math.min(150,+S.ind.vp.n||48))),W-(this.liq?72:0),W*.2,-1)}
  /* реальні ліквідації з бірж: кружечки на графіку */
  this.liqHits=[];
  if(S.ind.rliq.on&&BOOK&&this.src!=='dex'&&this.cfg.mkt!=='index'){const t0=b[0].t,agg=new Map();
   // зводимо ліквідації в одну бульбашку на свічку й бік: розмір — сума $, позиція — середньозважена ціна
   for(const e of BOOK.liqFor(this.cfg.sym)){const ts=e.ts/1000;if(ts<t0)continue;const i=Math.max(0,Math.min(n-1,Math.floor(this.idxOf(ts)+1e-6))),k=i+'|'+e.side;
    let a=agg.get(k);if(!a)agg.set(k,a={i,side:e.side,usd:0,pq:0,n:0,ex:new Set(),max:0});a.usd+=e.usd;a.pq+=e.p*e.usd;a.n++;a.ex.add(e.ex);a.max=Math.max(a.max,e.usd)}
   const list=[...agg.values()].sort((p,q)=>q.usd-p.usd);g.save();g.font='600 10.5px Inter,system-ui,sans-serif';
   for(const a of list.slice().reverse()){const x=X(a.i),py=a.pq/a.usd,y=Y(py);if(y==null||x<-30||x>W+30)continue;
    const long=a.side==='long',col=long?LIQ_L:LIQ_S,r=Math.max(4.5,Math.min(24,4+Math.sqrt(a.usd/4000)));
    const gr=g.createRadialGradient(x,y,r*.15,x,y,r);gr.addColorStop(0,`rgba(${col},.55)`);gr.addColorStop(1,`rgba(${col},.18)`);
    g.fillStyle=gr;g.beginPath();g.arc(x,y,r,0,7);g.fill();g.lineWidth=1.25;g.strokeStyle=`rgba(${col},.95)`;g.stroke();
    this.liqHits.push({x,y,r,a,py})}
   // підписи для великих (≥ $100K), без накладань
   const used=[];for(const h of this.liqHits.slice().sort((p,q)=>q.a.usd-p.a.usd)){if(h.a.usd<1e5)continue;const txt=usdS(h.a.usd),tw=g.measureText(txt).width+8,long=h.a.side==='long';
    const lx=Math.max(2,Math.min(W-tw-2,h.x-tw/2)),ly=long?h.y+h.r+3:h.y-h.r-17;if(used.some(u=>lx<u[0]+u[2]&&lx+tw>u[0]&&Math.abs(ly-u[1])<15))continue;used.push([lx,ly,tw]);
    g.fillStyle=`rgba(${long?LIQ_L:LIQ_S},.92)`;g.fillRect(lx,ly,tw,14);g.fillStyle='#fff';g.fillText(txt,lx+4,ly+10.5)}
   // підказка під курсором
   if(this.hover){const hp=this.hover,h=this.liqHits.find(z=>Math.hypot(z.x-hp.x,z.y-hp.y)<=z.r+3);if(h){const L=[`${t(h.a.side==='long'?'liq_long':'liq_short')}: ${usdS(h.a.usd)}`,`${t('liq_orders',{n:h.a.n})} · ${t('liq_avg')} ${f(h.py)}`,[...h.a.ex].join(', ')];
     g.font=FONT;const bw=Math.max(...L.map(s=>g.measureText(s).width))+14,bh=L.length*15+8,bx=Math.min(W-bw-4,h.x+h.r+6),by=Math.max(4,Math.min(H-bh-4,h.y-bh/2));
     g.fillStyle=th().bg;g.globalAlpha=.96;g.fillRect(bx,by,bw,bh);g.globalAlpha=1;g.strokeStyle=`rgb(${h.a.side==='long'?LIQ_L:LIQ_S})`;g.lineWidth=1;g.strokeRect(bx+.5,by+.5,bw-1,bh-1);
     g.fillStyle=th().txt;L.forEach((s,k)=>g.fillText(s,bx+7,by+16+k*15))}}
   g.restore()}
  /* стіни зі зведеного стакану — лише на активному графіку */
  if(this.idx===S.active&&BOOK&&S.ind.walls.on){const tg=BOOK.target;if(tg&&tg.sym===this.cfg.sym&&tg.mkt===this.cfg.mkt&&this.src!=='dex'){g.font=FONT;
   for(const wl of BOOK.walls){const y=Y(wl.p);if(y==null)continue;const col=wl.side==='bid'?UP:DN;g.strokeStyle=col;g.globalAlpha=.75;g.lineWidth=Math.min(4,1+wl.usd/2e6);g.setLineDash([2,3]);g.beginPath();g.moveTo(0,y);g.lineTo(W,y);g.stroke();g.setLineDash([]);g.globalAlpha=1;
    const txt=`${usdS(wl.usd)} ${t('wall_lbl')}`,tw=g.measureText(txt).width+8;g.fillStyle=col;g.fillRect(4,y-8,tw,16);g.fillStyle='#fff';g.fillText(txt,8,y+4)}}}
  /* Spot vs Futures: топ-10 рівнів на продаж і на купівлю з обох ринків, смуги від правого краю (spot + futures) */
  if(this.idx===S.active&&BOOK&&S.ind.cmp.on){const cm=BOOK.cmp,dd=cm&&cm.d;if(dd&&cm.sym===this.cfg.sym&&this.cfg.mkt!=='index'){g.save();g.font=FONT;
   const CF='#3b82f6',mx=Math.max(...dd.levels.map(l=>l.spot+l.fut),1),L=Math.min(260,W*.32);
   const used=[];for(const l of dd.levels.slice().sort((a,b)=>(b.spot+b.fut)-(a.spot+a.fut))){const y=Y(l.p);if(y==null||y<0||y>H)continue;const ls=l.spot/mx*L,lf=l.fut/mx*L,x0=W-ls-lf-2;
    g.globalAlpha=.8;g.fillStyle=l.side==='bid'?UP:DN;g.fillRect(x0,y-4,ls,8);g.fillStyle=CF;g.fillRect(x0+ls,y-4,lf,8);g.globalAlpha=1;
    g.strokeStyle=l.side==='bid'?UP:DN;g.lineWidth=1;g.setLineDash([1,3]);g.beginPath();g.moveTo(0,y);g.lineTo(x0,y);g.stroke();g.setLineDash([]);
    if(used.some(u=>Math.abs(u-y)<13))continue;used.push(y);const txt=`${l.side==='bid'?'▲':'▼'} ${usdS(l.spot+l.fut)}`,tw=g.measureText(txt).width;g.fillStyle=l.side==='bid'?UP:DN;g.fillText(txt,x0-tw-6,y+4)}
   const b=dd.basis,lg=`${t('cmp_spot')} ■   ${t('cmp_fut')} ■   ${t('cmp_basis')} ${b==null?'—':(b>=0?'+':'')+b.toFixed(3)+'%'}   ${t('cmp_bids')} ${usdS(dd.tot.spot.bids)} / ${usdS(dd.tot.fut.bids)}   ${t('cmp_asks')} ${usdS(dd.tot.spot.asks)} / ${usdS(dd.tot.fut.asks)}`;
   const lw=g.measureText(lg).width+16,lx=Math.max(4,W-lw-8),ly=40;g.fillStyle=getComputedStyle(document.body).getPropertyValue('--bg')||'#fff';g.globalAlpha=.92;g.fillRect(lx,ly-12,lw,22);g.globalAlpha=1;g.strokeStyle='rgba(0,0,0,.15)';g.strokeRect(lx,ly-12,lw,22);
   let xx=lx+8;const seg=(s,c)=>{g.fillStyle=c||(getComputedStyle(document.body).getPropertyValue('--ink')||'#111');g.fillText(s,xx,ly+3);xx+=g.measureText(s).width};
   seg(t('cmp_spot')+' ');seg('■',UP);seg('■   ',DN);seg(t('cmp_fut')+' ');seg('■   ',CF);seg(lg.slice(lg.indexOf(t('cmp_basis'))));g.restore()}}
  /* DEX-стакан (Hyperliquid + dYdX): фіолетові смуги праворуч трохи нижче рівня, щоб не перекривати спот/ф'ючерси */
  if(this.idx===S.active&&BOOK&&S.ind.dexob.on){const dx=BOOK.dex,dd=dx&&dx.d;if(dd&&dx.sym===this.cfg.sym&&this.cfg.mkt!=='index'){g.save();g.font=FONT;
   const CV='#8b5cf6',mx=Math.max(...dd.levels.map(l=>l.v),1),L=Math.min(220,W*.26),used=[];
   for(const l of dd.levels.slice().sort((a,b)=>b.v-a.v)){const y0=Y(l.p);if(y0==null||y0<0||y0>H)continue;const y=y0+5,lw=Math.max(2,l.v/mx*L),x0=W-lw-2;
    g.globalAlpha=.85;g.fillStyle=CV;g.fillRect(x0,y-2,lw,5);g.globalAlpha=1;g.strokeStyle=CV;g.lineWidth=1;g.setLineDash([2,4]);g.beginPath();g.moveTo(0,y0);g.lineTo(x0,y0);g.stroke();g.setLineDash([]);
    if(used.some(u=>Math.abs(u-y)<13))continue;used.push(y);const txt=`◆ ${usdS(l.v)}`,tw=g.measureText(txt).width;g.fillStyle=CV;g.fillText(txt,x0-tw-6,y+4)}
   const exn=dd.ex.map(x=>x==='hl'?'Hyperliquid':'dYdX').join(' + '),lg=`DEX ${t('dex_book_t')} (${exn})   ${t('cmp_bids')} ${usdS(dd.tot.bids)}   ${t('cmp_asks')} ${usdS(dd.tot.asks)}`;
   const lw2=g.measureText(lg).width+28,lx=Math.max(4,W-lw2-8),ly=S.ind.cmp.on?64:40;g.fillStyle=getComputedStyle(document.body).getPropertyValue('--bg')||'#fff';g.globalAlpha=.92;g.fillRect(lx,ly-12,lw2,22);g.globalAlpha=1;g.strokeStyle='rgba(0,0,0,.15)';g.strokeRect(lx,ly-12,lw2,22);
   g.fillStyle=CV;g.fillText('◆',lx+8,ly+3);g.fillStyle=getComputedStyle(document.body).getPropertyValue('--ink')||'#111';g.fillText(lg,lx+22,ly+3);g.restore()}}
  const label=(txt,x,y,col)=>{const tw=g.measureText(txt).width+8;g.fillStyle=col;g.fillRect(x-tw,y-8,tw,16);g.fillStyle='#111';g.fillText(txt,x-tw+4,y+4)};
  const V=this.view(W,H);
  if(!S.drawHide||this.pending){const items=S.drawHide?[]:[...(S.draw[this.key]||[])];
   if(this.pending){const pd=this.pending,def=DR.TOOLS[pd.type],pts=[...pd.pts];if(!def.free&&this.hover){const P=this.pt(this.hover);if(P.p!=null)pts.push(P)}items.push({type:pd.type,pts,st:S.toolSt[pd.type]||DR.defSt(pd.type),pv:1})}
   for(const d of items){g.globalAlpha=d.pv?.75:1;
    if(d.type==='frvp'){if(d.pts.length<2)continue;const ia=this.idxOf(d.pts[0].t),ib=this.idxOf(d.pts[1].t),a=Math.max(0,Math.round(Math.min(ia,ib))),z=Math.min(n-1,Math.round(Math.max(ia,ib)));if(z-a<2)continue;
     const P=profile(b,a,z,40),xa=X(a),xb=X(z),yt=Y(P.lo+40*P.st),yb=Y(P.lo);if(yt==null||yb==null)continue;g.strokeStyle=DR.rgba(d.st.c,.6);g.lineWidth=1;g.setLineDash([3,3]);g.strokeRect(xa,yt,xb-xa,yb-yt);g.setLineDash([]);
     prof(P,xa,(xb-xa)*.4,1);g.fillStyle=d.st.c;g.fillText('POC '+f(P.lo+(P.poc+.5)*P.st),xa+4,yt-4);continue}
    if(d.pts.length<(d.type==='h'||d.type==='vline'?1:1))continue;DR.render(g,d,V,{sel:SEL&&SEL.obj===d})}
   g.globalAlpha=1}
  if(S.magnet&&this.hover&&DR.TOOLS[S.tool]&&!DR.TOOLS[S.tool].free){const P=this.pt(this.hover),y=Y(P.p),x=X(this.idxOf(P.t));if(y!=null){g.strokeStyle=th().ma;g.lineWidth=1.5;g.beginPath();g.arc(x,y,5,0,7);g.stroke()}}
  const aw=t('alert_line');
  for(const a of this.myAlerts()){if(a.kind!=='price'||a.fired)continue;const y=Y(a.v);if(y==null)continue;g.strokeStyle='#ff9800';g.lineWidth=1.5;g.setLineDash([6,4]);g.beginPath();g.moveTo(0,y);g.lineTo(W,y);g.stroke();g.setLineDash([]);label(aw+' '+f(a.v),W-4,y,'#ff9800')}
  if(this.liq&&!this.compact){const oy=24,t1=t('liq_long'),t2=t('liq_short'),w1=g.measureText(t1).width,w2=g.measureText(t2).width,bw=w1+w2+56;g.fillStyle=th().bg;g.globalAlpha=.85;g.fillRect(6,6+oy,bw,20);g.globalAlpha=1;
   g.fillStyle=`rgb(${LIQ_L})`;g.fillRect(12,12+oy,8,8);g.fillStyle=th().txt;g.fillText(t1,24,20+oy);g.fillStyle=`rgb(${LIQ_S})`;g.fillRect(34+w1,12+oy,8,8);g.fillStyle=th().txt;g.fillText(t2,46+w1,20+oy)}
  if(this.meas){const m=this.meas,x1=X(this.idxOf(m.a.t)),x2=X(this.idxOf(m.b.t)),y1=Y(m.a.p),y2=Y(m.b.p);
   if(y1!=null&&y2!=null){const up=m.b.p>=m.a.p,col=up?'41,98,255':'242,54,69',dp=m.b.p-m.a.p,pc=dp/m.a.p*100,bars=Math.round(this.idxOf(m.b.t)-this.idxOf(m.a.t)),sec=Math.abs(m.b.t-m.a.t);
    g.fillStyle=`rgba(${col},.14)`;g.fillRect(Math.min(x1,x2),Math.min(y1,y2),Math.abs(x2-x1),Math.abs(y2-y1));g.strokeStyle=`rgba(${col},.8)`;g.lineWidth=1;
    g.beginPath();g.moveTo((x1+x2)/2,y1);g.lineTo((x1+x2)/2,y2);g.moveTo(x1,(y1+y2)/2);g.lineTo(x2,(y1+y2)/2);g.stroke();
    const l1=`${dp>=0?'+':''}${f(dp)} (${pc>=0?'+':''}${pc.toFixed(2)}%)`,l2=`${bars} ${t('bars')}, ${fmtDur(sec)}`,bw=Math.max(g.measureText(l1).width,g.measureText(l2).width)+16;
    let bx=(x1+x2)/2-bw/2,by=up?Math.min(y1,y2)-44:Math.max(y1,y2)+6;bx=Math.max(4,Math.min(W-bw-4,bx));by=Math.max(4,Math.min(H-42,by));
    g.fillStyle=`rgb(${col})`;g.fillRect(bx,by,bw,38);g.fillStyle='#fff';g.fillText(l1,bx+8,by+15);g.fillText(l2,bx+8,by+31)}}
  this.badge=null;
  if(SEL&&SEL.key===this.key){const o=SEL.obj,hd=(x,y)=>{g.fillStyle=th().bg;g.strokeStyle='#2962ff';g.lineWidth=1.5;g.fillRect(x-4.5,y-4.5,9,9);g.strokeRect(x-4.5,y-4.5,9,9)};let bx=null,by=null;
   if(SEL.kind==='a'){const y=Y(o.v);if(y!=null){g.lineWidth=3;g.strokeStyle='rgba(41,98,255,.45)';g.beginPath();g.moveTo(0,y);g.lineTo(W,y);g.stroke();bx=W-g.measureText(aw+' '+f(o.v)).width-26;by=y;hd(W/2,y)}}
   else if(!S.drawHide){for(const[x,y]of DR.handles(o,V))if(isFinite(x)&&y!=null)hd(x,y)}
   if(bx!=null){bx=Math.max(12,Math.min(W-12,bx));by=Math.max(12,Math.min(H-12,by));g.fillStyle='#f23645';g.beginPath();g.arc(bx,by,10,0,7);g.fill();g.strokeStyle='#fff';g.lineWidth=2;g.beginPath();g.moveTo(bx-4,by-4);g.lineTo(bx+4,by+4);g.moveTo(bx+4,by-4);g.lineTo(bx-4,by+4);g.stroke();this.badge={x:bx,y:by}}}
  g.restore()}
}

/* ---------- макет, активний графік, інструменти ---------- */
function hintText(){if(SEL)return t(SEL.kind==='a'?'hint_selected':'hint_sel_d');const k='hint_'+S.tool;if(t(k)!==k)return t(k);const d=DR.TOOLS[S.tool];if(!d)return '';return d.free?t('hint_free'):d.n<0?t('hint_path'):t('hint_np',{n:d.n})}
function setHint(){const h=$('#hint'),show=!!SEL||S.tool!=='cursor';h.hidden=!show;h.textContent=show?hintText():'';updDtb()}
function select(s){SEL=s;setHint();redraw();updDtb()}
function delItem(s){if(!s)return;if(s.kind==='d'){const D=S.draw[s.key]||[],i=D.indexOf(s.obj);if(i>=0)D.splice(i,1)}else{S.alerts=S.alerts.filter(a=>a!==s.obj);renderAlerts()}save();select(null)}
function bookTarget(){const c=cells[S.active]||cells[0];if(!c||!BOOK)return;BOOK.setTarget({sym:c.cfg.sym,mkt:c.cfg.mkt,src:c.cfg.mkt==='index'?'dex':c.src,idx:c.cfg.mkt==='index'});try{updBookMk()}catch(e){}}
function setActive(i){if(i>=cells.length)i=0;const ch=S.active!==i;S.active=i;if(cells[i]&&$('#chSlot').firstChild!==cells[i].chEl)$('#chSlot').replaceChildren(cells[i].chEl);cells.forEach((c,k)=>{c.el.classList.toggle('act',k===i&&cells.length>1);c.el.classList.toggle('cur',k===i);c.el.title=k===i&&cells.length>1?t('active_t'):''});if(ch){save();bookTarget();redraw()}if(S.sideTab==='watch')renderWatch()}
function refitSoon(list){requestAnimationFrame(()=>requestAnimationFrame(()=>list.forEach(x=>x.b.length&&x.fit())))}
function toggleMax(c,off){const g=$('#grid'),on=!off&&!c.el.classList.contains('max');cells.forEach(x=>x.el.classList.remove('max'));g.classList.toggle('maxed',on);if(on){c.el.classList.add('max');setActive(c.idx)}cells.forEach(x=>x.setCompact(S.layout>=8&&!(on&&x===c)));refitSoon(on?[c]:cells);track('maximize_chart',{state:on?'on':'off'})}
function layout(){const n=S.layout;$('#grid').className='l'+n;while(cells.length>n)cells.pop().destroy();while(cells.length<n){const c=new Cell(cells.length);cells.push(c);$('#grid').append(c.el)}
 $$('#lay button').forEach(b=>{b.classList.toggle('on',+b.dataset.l===n);b.setAttribute('aria-pressed',+b.dataset.l===n)});cells.forEach(c=>{c.el.classList.remove('max');c.setCompact(n>=8);c.relabel()});$('#grid').classList.remove('maxed');refitSoon(cells);if(S.active>=n)S.active=0;setActive(S.active);bookTarget();updMeasureLayer()}
function setTool(tl){S.tool=tl;{const d=DR.TOOLS[tl];if(d&&d.g&&S.grp[d.g]!==tl){S.grp[d.g]=tl;renderGroups()}}cells.forEach(c=>{if(c.pending&&c.pending.type!==tl)c.pending=null});save();{const on=tl==='alert',b=$('#alLine');b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);$('#alertsBtn').classList.toggle('on',on)}if(tl!=='cursor')SEL=null;cells.forEach(c=>{c.pending=null;c.draw()});$$('#tools button[data-t]').forEach(b=>{b.classList.toggle('on',b.dataset.t===tl);b.setAttribute('aria-pressed',b.dataset.t===tl)});setHint();updMeasureLayer()}
function pickTool(tl){if(TOOLN[tl]||DR.TOOLS[tl])track('use_drawing_tool',{tool_name:TOOLN[tl]||tl});setTool(tl)}
function done(){if(S.tool!=='erase'&&!(S.drawStay&&DR.TOOLS[S.tool]))setTool('cursor')}
function commitDraw(c,d){d.st={...(S.toolSt[d.type]||DR.defSt(d.type))};(S.draw[c.key]||=[]).push(d);save();track('draw_object',{tool_name:d.type});
 done();select({kind:'d',obj:d,key:c.key})}
function finishPending(c){const d=c.pending;if(!d)return;c.pending=null;const P=[];for(const q of d.pts){const l=P[P.length-1];if(l&&Math.abs(c.idxOf(l.t)-c.idxOf(q.t))<.5&&Math.abs((c.Y(l.p)??0)-(c.Y(q.p)??0))<4)continue;P.push(q)}
 if(P.length>=2)commitDraw(c,{type:d.type,pts:P});else c.draw()}
function quickPlace(c,type){if(!c||!c.hover)return;const P=c.pt(c.hover);if(P.p==null)return;if(S.drawHide)setDrawHide(false);
 commitDraw(c,{type,pts:[type==='vline'?{t:P.t,p:null}:type==='h'?{t:null,p:P.p}:P]});track('use_drawing_tool',{tool_name:type,input:'hotkey'})}
const redraw=key=>cells.forEach(c=>(!key||c.key===key)&&c.draw());
function updMeasureLayer(){$('#grid').classList.toggle('measuring',SHIFT||S.tool==='measure')}
function setMagnet(on){S.magnet=on;save();$('#magBtn').classList.toggle('on',on);$('#magBtn').setAttribute('aria-pressed',on);cells.forEach(c=>c.draw())}
$$('#lay button').forEach(b=>b.onclick=()=>{const l=+b.dataset.l;if(l!==S.layout)track('change_layout',{layout:l});S.layout=l;save();layout()});
$$('#tools button[data-t]').forEach(b=>b.onclick=()=>pickTool(b.dataset.t));
$('#magBtn').onclick=()=>{setMagnet(!S.magnet);track('use_drawing_tool',{tool_name:'magnet',state:S.magnet?'on':'off'})};
$('#sideBtn').onclick=()=>{S.side=!S.side;save();$('#app').classList.toggle('noside',!S.side);$('#side').classList.toggle('hide',!S.side)};
function setSideTab(tab){S.sideTab=tab;save();BOOK&&BOOK.setVisible(tab==='book');if(tab==='watch'){wlConnect();renderWatch()}if(tab==='liq')setTimeout(()=>loadLiqStats(),0);$$('#sideTabs button').forEach(b=>{b.classList.toggle('on',b.dataset.tab===tab);b.setAttribute('aria-selected',b.dataset.tab===tab)});$$('#side .pane').forEach(p=>p.hidden=p.dataset.pane!==tab)}
$$('#sideTabs button').forEach(b=>b.onclick=()=>{setSideTab(b.dataset.tab);track('side_tab',{tab:b.dataset.tab})});

/* ---------- меню таймфреймів ---------- */
let TFC=null;
function openTfMenu(cell,btn){TFC=cell;const m=$('#tfMenu');renderTfMenu();m.hidden=false;const r=btn.getBoundingClientRect(),mw=m.offsetWidth,mh=m.offsetHeight;
 m.style.left=Math.max(4,Math.min(innerWidth-mw-4,r.left))+'px';m.style.top=Math.max(4,Math.min(innerHeight-mh-4,r.bottom+2))+'px';m.querySelector('button')?.focus()}
function closeTfMenu(){$('#tfMenu').hidden=true;TFC=null}
function renderTfMenu(){const cur=TFC?TFC.cfg.tf:'',fav=new Set(S.tfFav);
 const item=(x,del)=>`<div class="tfi${x===cur?' on':''}"><button type="button" class="tfp" data-tf="${esc(x)}">${esc(x)}</button><button type="button" class="star${fav.has(x)?' on':''}" data-fav="${esc(x)}" aria-label="${esc(fav.has(x)?t('tf_fav_rm'):t('tf_fav_add'))}" aria-pressed="${fav.has(x)}">${fav.has(x)?'★':'☆'}</button>${del?`<button type="button" class="tfx" data-del="${esc(x)}" aria-label="${esc(t('tf_del'))}">×</button>`:''}</div>`;
 const g=TFM.GROUPS.map(([k,l])=>`<h4>${esc(t(k))}</h4><div class="tfg">${l.map(x=>item(x)).join('')}</div>`).join('');
 const cu=S.tfCustom.length?`<div class="tfg">${S.tfCustom.map(x=>item(x,true)).join('')}</div>`:'';
 $('#tfMenu').innerHTML=g+`<h4>${esc(t('tfg_custom'))}</h4>${cu}<form class="tfadd"><input type="number" min="1" max="999" step="1" value="10" aria-label="${esc(t('tf_num'))}"><select aria-label="${esc(t('tf_unit'))}"><option value="m">m</option><option value="h">h</option><option value="D">D</option></select><button type="submit">${esc(t('tf_add'))}</button></form><p class="note tferr" hidden>${esc(t('tf_bad'))}</p>`}
$('#tfMenu').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
 if(b.dataset.tf){const c=TFC;closeTfMenu();c&&c.setTf(b.dataset.tf);return}
 if(b.dataset.fav){const x=b.dataset.fav,i=S.tfFav.indexOf(x);if(i>=0)S.tfFav.splice(i,1);else S.tfFav.push(x);save();renderTfMenu();cells.forEach(c=>c.renderTfs());return}
 if(b.dataset.del){const x=b.dataset.del;S.tfCustom=S.tfCustom.filter(y=>y!==x);S.tfFav=S.tfFav.filter(y=>y!==x);save();renderTfMenu();cells.forEach(c=>c.renderTfs());fillAlertTf()}});
$('#tfMenu').addEventListener('submit',e=>{e.preventDefault();const f=e.target,n=+f.querySelector('input').value,u=f.querySelector('select').value;
 if(!TFM.validCustom(n,u)){f.parentNode.querySelector('.tferr').hidden=false;return}const x=n+u;
 if(!allTfs().includes(x)){S.tfCustom.push(x);S.tfCustom.sort((a,b)=>TFM.sec(a)-TFM.sec(b))}if(!S.tfFav.includes(x))S.tfFav.push(x);save();track('custom_timeframe',{timeframe:x});
 const c=TFC;closeTfMenu();cells.forEach(z=>z.renderTfs());fillAlertTf();c&&c.setTf(x)});
document.addEventListener('pointerdown',e=>{const m=$('#tfMenu');if(!m.hidden&&!m.contains(e.target)&&!e.target.closest('.tfm'))closeTfMenu()});


/* ---------- групи інструментів малювання (як у TradingView) ---------- */
const TGI=DR.icon;
function renderGroups(){$$('#tools .tg').forEach(w=>{const g=w.dataset.g,id=DR.TOOLS[S.grp[g]]&&DR.TOOLS[S.grp[g]].g===g?S.grp[g]:DR.GROUPS[g][0][1][0],b=w.querySelector('.tgm');
 b.dataset.t=id;b.innerHTML=TGI(id);const nm=DR.name(id,LANG)+(DR.TOOLS[id].key?` (${DR.TOOLS[id].key})`:'');b.title=nm;b.setAttribute('aria-label',nm);b.classList.toggle('on',S.tool===id);b.setAttribute('aria-pressed',S.tool===id);
 const a=w.querySelector('.tga');a.title=t('tg_more');a.setAttribute('aria-label',t('tg_more'))})}
let TGO=null;
function openTg(g,btn){const m=$('#tgMenu');if(TGO===g&&!m.hidden){closeTg();return}TGO=g;
 m.innerHTML=DR.GROUPS[g].map(([sec,ids])=>`<div class="tgs">${esc(DR.name('s_'+sec,LANG))}</div>`+ids.map(id=>`<button type="button" role="menuitem" data-t="${id}" class="${S.tool===id?'on':''}">${TGI(id)}<span>${esc(DR.name(id,LANG))}</span>${DR.TOOLS[id].key?`<kbd>${esc(DR.TOOLS[id].key)}</kbd>`:''}</button>`).join('')).join('');
 m.hidden=false;const r=btn.closest('.tg').getBoundingClientRect();if(MQ.matches){m.style.left=Math.max(8,Math.min(r.left,innerWidth-m.offsetWidth-8))+'px';m.style.top=Math.max(8,r.top-m.offsetHeight-6)+'px'}else{m.style.left=(r.right+4)+'px';m.style.top=Math.max(8,Math.min(r.top,innerHeight-m.offsetHeight-8))+'px'}btn.closest('.tg').querySelector('.tga').setAttribute('aria-expanded','true')}
function closeTg(){$('#tgMenu').hidden=true;TGO=null;$$('#tools .tga').forEach(a=>a.setAttribute('aria-expanded','false'))}
$('#tgMenu').addEventListener('click',e=>{const b=e.target.closest('button[data-t]');if(!b)return;const id=b.dataset.t,g=DR.TOOLS[id].g;S.grp[g]=id;closeTg();pickTool(id);renderGroups()});
$$('#tools .tg').forEach(w=>{const g=w.dataset.g,m=w.querySelector('.tgm');let lp=null;
 m.onclick=()=>{if(m.dataset.lp){delete m.dataset.lp;return}pickTool(m.dataset.t)};
 w.querySelector('.tga').onclick=e=>{e.stopPropagation();openTg(g,e.currentTarget)};
 m.addEventListener('contextmenu',e=>{e.preventDefault();openTg(g,m)});
 m.addEventListener('pointerdown',()=>{lp=setTimeout(()=>{m.dataset.lp=1;openTg(g,m)},450)});['pointerup','pointerleave','pointercancel'].forEach(x=>m.addEventListener(x,()=>clearTimeout(lp)))});
document.addEventListener('pointerdown',e=>{if(!$('#tgMenu').hidden&&!e.target.closest('#tgMenu,.tg'))closeTg()});

/* ---------- перемикачі малювання ---------- */
function setDrawHide(on){S.drawHide=on;if(on&&SEL&&SEL.kind==='d')SEL=null;save();updDrawBtns();redraw();updDtb()}
function updDrawBtns(){const set=(id,on,k1,k0)=>{const b=$(id);b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);const s=t(on&&k0?k0:k1);b.title=s;b.setAttribute('aria-label',s)};
 set('#stayBtn',!!S.drawStay,'dt_stay');set('#lockBtn',!!S.drawLock,'dt_lock');set('#hideBtn',!!S.drawHide,'dt_hide','dt_show');
 $('#clrBtn').title=t('dt_clear');$('#clrBtn').setAttribute('aria-label',t('dt_clear'))}
$('#stayBtn').onclick=()=>{S.drawStay=!S.drawStay;save();updDrawBtns();track('drawing_mode',{stay:S.drawStay?'on':'off'})};
$('#lockBtn').onclick=()=>{S.drawLock=!S.drawLock;save();updDrawBtns();track('drawing_lock',{state:S.drawLock?'on':'off'})};
$('#hideBtn').onclick=()=>{setDrawHide(!S.drawHide);track('drawing_hide',{state:S.drawHide?'on':'off'})};
$('#clrBtn').onclick=()=>{const c=cells[S.active];if(!c)return;const n=(S.draw[c.key]||[]).length;if(!n){toast(t('dt_none'));return}
 if(!confirm(t('dt_clear_q',{n,sym:c.cfg.sym})))return;S.draw[c.key]=[];if(SEL&&SEL.kind==='d')SEL=null;c.pending=null;save();redraw();updDtb();toast(t('dt_cleared'));track('drawing_clear',{count:n})};

/* ---------- плаваюча панель виділеного об'єкта ---------- */
const PAL=['#F23645','#FF9800','#FFD400','#089981','#22AB94','#2962FF','#42A5F5','#7E57C2','#E91E63','#111111','#71717A','#FFFFFF','#B71C1C','#E65100','#827717','#1B5E20','#006064','#0D47A1','#311B92','#880E4F'];
const DTB_IC={grip:'<svg viewBox="0 0 10 20" aria-hidden="true"><g fill="currentColor" stroke="none"><circle cx="3" cy="5" r="1.3"/><circle cx="7" cy="5" r="1.3"/><circle cx="3" cy="10" r="1.3"/><circle cx="7" cy="10" r="1.3"/><circle cx="3" cy="15" r="1.3"/><circle cx="7" cy="15" r="1.3"/></g></svg>',
 tpl:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M17.5 14v7M14 17.5h7"/></svg>',
 pen:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 17l11-11 3 3-11 11H4z"/></svg>',
 fill:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 11l6-6 7 7-6 6z"/><path d="M20 15c0 1.6 1 2.2 1 3.2a1 1 0 0 1-2 0c0-1 1-1.6 1-3.2z"/></svg>',
 del:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>',
 more:'<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></g></svg>'};
$('#dtb .grip').innerHTML=DTB_IC.grip;$('#dtb [data-a=tpl]').innerHTML=DTB_IC.tpl;$('#dtb [data-a=c]').innerHTML=DTB_IC.pen+'<i></i>';$('#dtb [data-a=del]').innerHTML=DTB_IC.del;$('#dtb [data-a=more]').innerHTML=DTB_IC.more;
const styleSvg=s=>`<svg viewBox="0 0 28 8" width="28" height="8" aria-hidden="true"><path d="M1 4h26" stroke-width="2" ${s==='dashed'?'stroke-dasharray="6 3"':s==='dotted'?'stroke-dasharray="1 3" stroke-linecap="round"':''}/></svg>`;
const hasFill=d=>!!(DR.TOOLS[d.type]&&DR.TOOLS[d.type].fill)||d.type==='info';
function selObj(){return SEL&&SEL.kind==='d'&&!S.drawHide?SEL.obj:null}
function updDtb(){const bar=$('#dtb'),d=selObj();if(!d){bar.hidden=true;$('#dtbPop').hidden=true;return}const st=d.st;
 const wasHidden=bar.hidden;bar.hidden=false;
 bar.querySelector('[data-a=c] i').style.background=DR.rgba(st.c,st.co);bar.querySelector('[data-a=f]').hidden=!hasFill(d);
 bar.querySelector('[data-a=f]').innerHTML=(d.type==='info'?'<b class="tt">T</b>':DTB_IC.fill)+'<i></i>';bar.querySelector('[data-a=f] i').style.background=DR.rgba(st.fc,d.type==='info'?1:Math.max(st.fo,.25));
 bar.querySelector('[data-a=w]').innerHTML=`<span class="wl" style="height:${st.w}px"></span>${st.w}px`;bar.querySelector('[data-a=s]').innerHTML=styleSvg(st.s);
 const lbl={grip:'tb_drag',tpl:'tb_tpl',c:'tb_line',f:d.type==='info'?'tb_text':'tb_fill',w:'tb_width',s:'tb_style',del:'tb_del',more:'tb_more'};
 bar.querySelectorAll('[data-a]').forEach(b=>{const k=lbl[b.dataset.a];if(k){b.title=t(k);b.setAttribute('aria-label',t(k))}});
 if(wasHidden)placeDtb()}
function placeDtb(){const bar=$('#dtb');let x,y;if(S.dtb&&isFinite(S.dtb.x)){x=S.dtb.x;y=S.dtb.y}else{const c=cells[S.active],r=(c?c.main:$('#grid')).getBoundingClientRect();x=r.left+r.width/2-bar.offsetWidth/2;y=r.top+34}
 x=Math.max(4,Math.min(innerWidth-bar.offsetWidth-4,x));y=Math.max(4,Math.min(innerHeight-bar.offsetHeight-4,y));bar.style.left=x+'px';bar.style.top=y+'px'}
addEventListener('resize',()=>{if(!$('#dtb').hidden)placeDtb()});
function applySt(patch){const d=selObj();if(!d)return;Object.assign(d.st,patch);S.toolSt[d.type]={...d.st};save();redraw(SEL.key);updDtb();track('drawing_style',{tool_name:d.type,prop:Object.keys(patch).join(',')})}
let POPA=null;
function openPop(a,btn){const pop=$('#dtbPop'),d=selObj();if(!d)return;if(POPA===a&&!pop.hidden){pop.hidden=true;POPA=null;return}POPA=a;const st=d.st;let h='';
 if(a==='c'||a==='f'){const ck=a==='c'?'c':'fc',ok=a==='c'?'co':'fo',cur=st[ck],op=Math.round((st[ok]??1)*100);
  h=`<div class="pal">${PAL.map(c=>`<button type="button" data-col="${c}" style="background:${c}" class="${c.toLowerCase()===String(cur).toLowerCase()?'on':''}" aria-label="${c}"></button>`).join('')}</div>`+
   (a==='f'&&d.type==='info'?'':`<label class="op"><span>${esc(t('tb_opacity'))}</span><input type="range" min="0" max="100" step="5" value="${op}" data-op="${ok}"><b>${op}%</b></label>`);
  pop.dataset.ck=ck}
 else if(a==='w')h=[1,2,3,4].map(w=>`<button type="button" class="li ${st.w===w?'on':''}" data-w="${w}"><span class="wl" style="height:${w}px"></span>${w}px</button>`).join('');
 else if(a==='s')h=['solid','dashed','dotted'].map(s=>`<button type="button" class="li ${st.s===s?'on':''}" data-s="${s}">${styleSvg(s)}${esc(t('tb_'+s))}</button>`).join('');
 else if(a==='more')h=`<button type="button" class="li" data-m="front">${esc(t('tb_front'))}</button><button type="button" class="li" data-m="back">${esc(t('tb_back'))}</button><button type="button" class="li" data-m="clone">${esc(t('tb_clone'))}</button>`;
 else if(a==='tpl'){if(!Array.isArray(S.tpl))S.tpl=[{n:t('tpl_main'),st:{c:'#2962FF',co:1,fc:'#2962FF',fo:.15,w:3,s:'solid'}},{n:t('tpl_zone'),st:{c:'#FF9800',co:1,fc:'#FF9800',fo:.22,w:1,s:'dashed'}}];
  h=(S.tpl.length?S.tpl.map((x,i)=>`<div class="tp"><button type="button" class="li" data-tp="${i}"><i style="background:${DR.rgba(x.st.c,x.st.co)}"></i>${esc(x.n)}</button><button type="button" class="x" data-tpx="${i}" aria-label="${esc(t('tb_del'))}">×</button></div>`).join(''):`<p class="note">${esc(t('tpl_empty'))}</p>`)+
   `<form class="tpf"><input maxlength="32" placeholder="${esc(t('tpl_name'))}" aria-label="${esc(t('tpl_name'))}"><button type="submit">${esc(t('tpl_save'))}</button></form>`}
 pop.innerHTML=h;pop.className='p-'+a;pop.hidden=false;const r=btn.getBoundingClientRect();pop.style.left=Math.max(4,Math.min(innerWidth-pop.offsetWidth-4,r.left))+'px';
 pop.style.top=(r.bottom+4+pop.offsetHeight>innerHeight?r.top-pop.offsetHeight-4:r.bottom+4)+'px'}
$('#dtb').addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a,d=selObj();if(!d)return;
 if(a==='del'){delItem(SEL);return}if(a==='grip')return;openPop(a,b)});
$('#dtbPop').addEventListener('click',e=>{const d=selObj(),pop=$('#dtbPop');if(!d)return;const b=e.target.closest('button');if(!b)return;
 if(b.dataset.col){applySt({[pop.dataset.ck]:b.dataset.col});pop.querySelectorAll('[data-col]').forEach(x=>x.classList.toggle('on',x===b));return}
 if(b.dataset.w){applySt({w:+b.dataset.w});pop.hidden=true;return}
 if(b.dataset.s){applySt({s:b.dataset.s});pop.hidden=true;return}
 if(b.dataset.tp!=null){const x=S.tpl[+b.dataset.tp];if(x)applySt({...x.st});pop.hidden=true;return}
 if(b.dataset.tpx!=null){S.tpl.splice(+b.dataset.tpx,1);save();POPA=null;openPop('tpl',$('#dtb [data-a=tpl]'));return}
 if(b.dataset.m){const D=S.draw[SEL.key]||[],i=D.indexOf(d);if(i<0)return;
  if(b.dataset.m==='front'){D.splice(i,1);D.push(d)}else if(b.dataset.m==='back'){D.splice(i,1);D.unshift(d)}
  else{const c=cells.find(x=>x.key===SEL.key),cp=JSON.parse(JSON.stringify(d));if(c&&c.b.length){const L=c.ch.timeScale().getVisibleLogicalRange(),dl=L?Math.max(2,Math.round((L.to-L.from)*.03)):3,pr=c.Y(0)!=null?0:0;
    const y0=c.Y(d.pts.find(q=>q.p!=null)?.p??0),dp=y0!=null&&c.cs.coordinateToPrice(y0+18)!=null?c.cs.coordinateToPrice(y0+18)-c.cs.coordinateToPrice(y0):0;
    cp.pts=cp.pts.map(q=>({t:q.t==null?null:c.timeOf(c.idxOf(q.t)+dl),p:q.p==null?null:q.p+dp}))}D.push(cp);save();pop.hidden=true;select({kind:'d',obj:cp,key:SEL.key});track('drawing_clone',{tool_name:d.type});return}
  save();redraw(SEL.key);pop.hidden=true;track('drawing_order',{dir:b.dataset.m})}});
$('#dtbPop').addEventListener('input',e=>{const r=e.target.closest('input[data-op]');if(!r)return;r.nextElementSibling.textContent=r.value+'%';applySt({[r.dataset.op]:+r.value/100})});
$('#dtbPop').addEventListener('submit',e=>{e.preventDefault();const d=selObj(),inp=e.target.querySelector('input'),n=inp.value.trim();if(!d||!n)return;S.tpl.push({n,st:{...d.st}});save();POPA=null;openPop('tpl',$('#dtb [data-a=tpl]'));track('drawing_template',{action:'save'})});
document.addEventListener('pointerdown',e=>{const p=$('#dtbPop');if(!p.hidden&&!e.target.closest('#dtbPop,#dtb'))p.hidden=true});
{const grip=$('#dtb .grip');let st=null;grip.addEventListener('pointerdown',e=>{e.preventDefault();const r=$('#dtb').getBoundingClientRect();st={dx:e.clientX-r.left,dy:e.clientY-r.top};grip.setPointerCapture(e.pointerId);$('#dtbPop').hidden=true});
 grip.addEventListener('pointermove',e=>{if(!st)return;S.dtb={x:e.clientX-st.dx,y:e.clientY-st.dy};placeDtb()});
 const up=()=>{if(st){st=null;save()}};grip.addEventListener('pointerup',up);grip.addEventListener('pointercancel',up);
 grip.addEventListener('dblclick',()=>{S.dtb=null;save();placeDtb()})}


/* ---------- гарячі клавіші ---------- */
const typing=()=>/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName||'')||document.activeElement?.isContentEditable;
const anyDialog=()=>!!document.querySelector('dialog[open]');
document.addEventListener('keydown',e=>{
 if((e.metaKey||e.ctrlKey)&&!e.altKey&&(e.code==='KeyZ'||e.code==='KeyY')&&!typing()&&!anyDialog()){e.preventDefault();undo(e.code==='KeyY'||e.shiftKey);return}
 if(e.key==='Escape'&&!$('#tfMenu').hidden){closeTfMenu();return}
 if(e.key==='Shift'&&!typing()){SHIFT=true;updMeasureLayer()}
 if(typing()||anyDialog())return;
 if(e.altKey&&!e.ctrlKey&&!e.metaKey){const c=HOV&&HOV.hover?HOV:null;
  if(e.code==='KeyH'){e.preventDefault();quickPlace(c,'h');return}
  if(e.code==='KeyJ'){e.preventDefault();quickPlace(c,'hray');return}
  if(e.code==='KeyV'){e.preventDefault();quickPlace(c,'vline');return}
  if(e.code==='KeyC'){e.preventDefault();quickPlace(c,'cross');return}
  if(e.code==='KeyR'&&e.shiftKey){e.preventDefault();pickTool('rect');return}
  if(e.code==='KeyT'){e.preventDefault();pickTool('trend');return}
  if(e.code==='KeyF'){e.preventDefault();pickTool('fib');return}
  if(e.code==='KeyA'){e.preventDefault();quickAlert(c||cells[S.active]||cells[0]);return}}
 if(e.key==='Enter'||e.key==='Escape'){const pc=cells.find(c=>c.pending&&DR.TOOLS[c.pending.type].n<0&&c.pending.pts.length>=2);if(pc){e.preventDefault();finishPending(pc);return}}
 if(e.key==='Escape'&&$('#tgMenu')&&!$('#tgMenu').hidden){closeTg();return}
 if(e.key==='Escape'&&!$('#dtbPop').hidden){$('#dtbPop').hidden=true;return}
 if(e.key==='Escape'){if($('#grid').classList.contains('maxed')&&$('#alertsPop').hidden){const m=cells.find(c=>c.el.classList.contains('max'));if(m)toggleMax(m,true)}setTool('cursor');select(null);cells.forEach(c=>{if(c.meas){c.meas=null;c.draw()}})}
 else if((e.key==='Delete'||e.key==='Backspace')&&SEL){e.preventDefault();delItem(SEL)}});
document.addEventListener('keyup',e=>{if(e.key==='Shift'){SHIFT=false;updMeasureLayer()}});
window.addEventListener('blur',()=>{SHIFT=false;updMeasureLayer()});

/* ---------- панель індикаторів ---------- */
function renderInd(){
 /* групи індикаторів згортаються/розгортаються (стан зберігається) */
 {const row=s=>`<div class="row"><label><input type="checkbox" data-k="${s[0]}" ${S.ind[s[0]].on?'checked':''}>${esc(t(s[1]))}</label>${s[2].map(([f,lab,ty])=>ty==='sel'?`<select data-k="${s[0]}" data-f="${f}" title="${esc(t(lab))}" aria-label="${esc(t(s[1])+': '+t(lab))}">${stepOpts()}</select>`:`<input type="${ty||'number'}" data-k="${s[0]}" data-f="${f}" title="${esc(t(lab))}" aria-label="${esc(t(s[1])+': '+t(lab))}">`).join('')}</div>`;const G=[];for(const s of SPEC){if(s.length===1)G.push({g:s[0],r:[]});else G[G.length-1].r.push(s)}
  const C=S.indColl||(S.indColl={});
  $('#ind').innerHTML=G.map(({g,r})=>{const cl=!!C[g];
   return `<section class="ig${cl?' cl':''}" data-g="${g}"><h3><button type="button" class="igh" aria-expanded="${!cl}"><span class="car">${cl?'▸':'▾'}</span>${esc(t(g))}</button></h3><div class="igb">${r.map(row).join('')}</div></section>`}).join('');
  $$('#ind .igh').forEach(b=>b.onclick=()=>{const sec=b.closest('.ig'),g=sec.dataset.g,cl=!C[g];C[g]=cl;save();sec.classList.toggle('cl',cl);b.setAttribute('aria-expanded',!cl);b.querySelector('.car').textContent=cl?'▸':'▾'})}
 $$('#ind input,#ind select').forEach(inp=>{const k=inp.dataset.k,f=inp.dataset.f;if(f)inp.value=S.ind[k][f];
  inp.addEventListener('change',()=>{if(k==='walls'&&f){S.ind.walls.s=+inp.value;save();BOOK&&BOOK.setStep(+inp.value);return}
   if(f)S.ind[k][f]=inp.type==='number'?+inp.value:inp.value;else S.ind[k].on=inp.checked;save();if(k==='walls'){updWalls();return}if(k==='dexob'){BOOK&&BOOK.setDex(S.ind.dexob.on);const c=cells[S.active];c&&c.draw();track('dex_book',{on:S.ind.dexob.on});return}if(k==='cmp'){BOOK&&BOOK.setCompare(S.ind.cmp.on);const c=cells[S.active];c&&c.draw();track('spot_futures_compare',{on:S.ind.cmp.on});return}cells.forEach(c=>c.compute())})})}
const stepOpts=()=>(BOOK?BOOK.stepLabels():['×1','×5','×10','×50','×100']).map((l,i)=>`<option value="${i}">${esc(l)}</option>`).join('');
function updBookMk(){const tg=BOOK&&BOOK.target,m=tg?tg.mkt:'spot';$$('#bookMk button').forEach(b=>{b.classList.toggle('on',b.dataset.m===m);b.setAttribute('aria-pressed',b.dataset.m===m)});$('#bookMk').hidden=!!(tg&&(tg.idx||tg.src==='dex'));}
$('#bookMk').onclick=e=>{const b=e.target.closest('[data-m]');if(!b)return;const c=cells[S.active],m=b.dataset.m;S.bookMkt=c&&c.cfg.mkt===m?null:m;save();BOOK&&BOOK.setMkt(S.bookMkt);updBookMk();track('order_book_market',{market_type:m})};
function updBookLive(){const b=$('#wallsTgl'),on=S.bookLive!==false;$('#bookPaused').hidden=on;$('#bookBody').classList.toggle('paused',!on);b.setAttribute('aria-checked',on);b.title=t(on?'book_live_on':'book_live_off');BOOK&&BOOK.setPaused(!on)}
function updWalls(){const cb=$('#ind input[data-k=walls]:not([data-f])');if(cb)cb.checked=!!S.ind.walls.on;const c=cells[S.active];c&&c.draw()}
function syncStepSel(){const sel=$('#ind select[data-k=walls]');if(sel){sel.innerHTML=stepOpts();sel.value=S.ind.walls.s}}
$('#wallsTgl').onclick=()=>{S.bookLive=S.bookLive===false;save();updBookLive();track('order_book_live',{state:S.bookLive?'on':'off'})};

/* ---------- алерти ---------- */
let actx=null;document.addEventListener('pointerdown',()=>{if(!actx)try{actx=new AudioContext()}catch(e){}},{once:true});
function beep(){try{const o=actx.createOscillator(),g=actx.createGain();o.frequency.value=880;g.gain.setValueAtTime(.2,actx.currentTime);g.gain.exponentialRampToValueAtTime(.001,actx.currentTime+.6);o.connect(g).connect(actx.destination);o.start();o.stop(actx.currentTime+.6)}catch(e){}}
function undo(redo){const A=redo?UNDO.rd:UNDO.st,B=redo?UNDO.st:UNDO.rd;if(!A.length){toast(t(redo?'redo_none':'undo_none'));return}
 const cur=usnap();B.push(cur);const o=JSON.parse(A.pop().full);S.draw=o.d||{};S.alerts=o.a||[];UNDO.mute=true;SEL=null;cells.forEach(c=>{c.pending=null});save();UNDO.mute=false;UNDO.last=usnap();updUndo();
 renderAlerts();setHint();redraw();track('undo',{action:redo?'redo':'undo'})}
setInterval(()=>{try{cells.forEach(c=>c.updCd())}catch(e){}},1000);
window.addEventListener('tckr-fallback',e=>{const v=e.detail&&e.detail.via;if(v)toast(t('fb_on',{via:v}))});
function toast(m){const d=document.createElement('div');d.textContent=m;$('#toast').append(d);setTimeout(()=>d.remove(),8000)}
function addAlert(sym,mkt,kind,v,tf){if(!sym||!isFinite(v))return;mkt=mktOf(mkt);S.alerts.push({id:Date.now()+Math.random(),sym,mkt,kind,v,tf,fired:false});
 track('create_alert',{symbol:sym,market_type:mkt,alert_type:ALN[kind]||kind});save();renderAlerts();redraw(dkey(sym,mkt))}
function alertText(a){return `${symLabel(a.sym,a.mkt)} · ${t('kn_'+a.kind)} ${a.v}${a.kind!=='price'?' · '+a.tf:''}`}
function checkAlerts(c,prev,price){for(const a of S.alerts){if(a.fired||a.sym!==c.cfg.sym||a.mkt!==c.cfg.mkt)continue;let hit=false;
  if(a.kind==='price')hit=(prev<a.v&&price>=a.v)||(prev>a.v&&price<=a.v);
  else{if(a.tf!==c.cfg.tf||c.lastRsi==null)continue;hit=a.kind==='rsiA'?c.lastRsi>=a.v:c.lastRsi<=a.v}
  if(hit){a.fired=true;save();const msg=`${alertText(a)}, ${t('price_word')} ${price.toFixed(c.pr)}`;toast(msg);beep();
   try{if(window.Notification&&Notification.permission==='granted')new Notification(t('alert_title'),{body:msg})}catch(e){}
   const lg=$('#log');if(lg.dataset.e!=='1'){lg.textContent='';lg.dataset.e='1'}const d=document.createElement('div');d.textContent=new Date().toLocaleTimeString(LANG==='uk'?'uk-UA':'en-GB')+' · '+msg;lg.prepend(d);renderAlerts();redraw(c.key)}}}
function renderAlerts(){const box=$('#aList');box.innerHTML='';{const n=S.alerts.filter(a=>!a.fired).length,cEl=$('#alCount');cEl.hidden=!n;cEl.textContent=n;$('#alertsBtn').title=n?t('al_count',{n}):t('alerts_h')}if(!S.alerts.length){const p=document.createElement('p');p.className='note';p.textContent=t('alerts_empty');box.append(p)}
 for(const a of S.alerts){const d=document.createElement('div');d.className='al'+(a.fired?' f':'');const sp=document.createElement('span');
  sp.textContent=alertText(a)+(a.fired?' · '+t('fired'):'');const x=document.createElement('button');x.type='button';x.textContent='×';x.setAttribute('aria-label',t('delete_alert'));
  x.onclick=()=>{if(SEL&&SEL.obj===a)select(null);S.alerts=S.alerts.filter(z=>z!==a);save();renderAlerts();redraw()};d.append(sp,x);box.append(d)}}
function quickAlert(c){if(!c)return;openAlerts(true);
 $('#aSym').value=c.cfg.sym;$('#aMkt').value=c.cfg.mkt;$('#aKind').value='price';$('#aTf').value=c.cfg.tf;
 const P=c.hover?c.rawPt(c.hover):null,v=P&&P.p!=null?P.p:(c.b.length?c.b[c.b.length-1].c:NaN);if(isFinite(v))$('#aVal').value=v.toFixed(c.pr);
 const iv=$('#aVal');iv.focus();iv.select();iv.scrollIntoView({block:'nearest'});toast(t('quick_alert'))}
function fillAlertTf(){const cur=$('#aTf').value||'1h';$('#aTf').innerHTML=allTfs().map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join('');$('#aTf').value=allTfs().includes(cur)?cur:'1h'}
fillAlertTf();
const formAdd=()=>{addAlert($('#aSym').value.trim().toUpperCase().replace(/[^A-Z0-9]/g,''),$('#aMkt').value,$('#aKind').value,parseFloat($('#aVal').value),$('#aTf').value);$('#aVal').value=''};
$('#aAdd').onclick=formAdd;$('#aVal').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();formAdd();e.target.blur()}});
$('#aRe').onclick=()=>{S.alerts.forEach(a=>a.fired=false);save();renderAlerts();redraw()};
$('#aPerm').onclick=async()=>{try{const p=await Notification.requestPermission();toast(p==='granted'?t('notif_on'):t('notif_off'))}catch(e){toast(t('notif_na'))}};
$('#syms').innerHTML=SYMS.map(s=>`<option value="${s}">`).join('');

/* ---------- пошук монет (CEX і DEX) ---------- */
const SR={cell:null,mkt:'spot',tab:'all',q:'',list:{},tick:{},act:0,rows:[],dex:[],dexQ:'',dexT:0};
const SPOT_Q=['USDT','USDC','FDUSD','BTC','ETH','BNB'];
async function symList(mkt){if(SR.list[mkt])return SR.list[mkt];if(mkt==='index')return SR.list.index=IDX().LIST.map(x=>[x.id,x.id,'']);const key='tckr_syms3_'+mkt;
 try{const c=JSON.parse(ls.get(key)||'null');if(c&&Date.now()-c.ts<864e5&&c.l.length){SRC.setQuotes(c.l);return SR.list[mkt]=c.l}}catch(e){}
 let j;if(mkt==='spot'){try{j=await SRC.bn('spot','/exchangeInfo?permissions=SPOT&symbolStatus=TRADING&showPermissionSets=false')}catch(e){j=await SRC.bn('spot','/exchangeInfo')}}
 else j=await SRC.bn('futures','/exchangeInfo');
 const l=j.symbols.filter(s=>s.status==='TRADING'&&(mkt==='spot'?true:s.quoteAsset==='USDT'&&s.contractType==='PERPETUAL')).map(s=>[s.symbol,s.baseAsset,s.quoteAsset]);
 ls.set(key,JSON.stringify({ts:Date.now(),l}));SRC.setQuotes(l);return SR.list[mkt]=l}
async function tickers(mkt){const c=SR.tick[mkt];if(c&&Date.now()-c.ts<30000)return c.m;
 if(mkt==='index'){const m=await IDX().snapshot();SR.tick.index={ts:Date.now(),m};return m}
 const j=await SRC.bn(mkt,mkt==='spot'?'/ticker/24hr?type=MINI':'/ticker/24hr'),m={};
 const px={USDT:1,USDC:1,FDUSD:1};for(const x of j)if(['BTCUSDT','ETHUSDT','BNBUSDT'].includes(x.symbol))px[x.symbol.slice(0,-4)]=+x.lastPrice;
 for(const x of j){const q=SRC.quote(x.symbol),k=px[q]||0;const last=+x.lastPrice,open=+x.openPrice;m[x.symbol]={p:last,c:x.priceChangePercent!=null?+x.priceChangePercent:(open?(last-open)/open*100:0),v:(+x.quoteVolume||0)*k}}
 SR.tick[mkt]={ts:Date.now(),m};return m}
const favKey=(mkt,s)=>mkt+':'+s;
function openSearch(cell,mode){SR.cell=cell;SR.mode=mode||'chart';SR.mkt=SR.mode==='watch'?'spot':cell.src==='dex'?'dex':cell.cfg.mkt;SR.q='';SR.act=0;const d=$('#symDlg');$('#symQ').value='';
 $('#symMk [data-m=dex]').hidden=SR.mode==='watch';$('#symMk [data-m=index]').hidden=false;$('#symT').textContent=SR.mode==='watch'?t('wl_title'):t('search_title');
 try{d.showModal()}catch(e){d.setAttribute('open','')}setTimeout(()=>$('#symQ').focus(),0);renderSearch();loadSearch()}
async function loadSearch(){const mkt=SR.mkt;if(mkt==='dex'){renderSearch();return}$('#symMsg').textContent=SR.list[mkt]?'':t('search_loading');
 try{await symList(mkt);if(SR.mkt===mkt)renderSearch();await tickers(mkt);if(SR.mkt===mkt)renderSearch()}
 catch(e){if(SR.mkt===mkt){$('#symMsg').textContent=t('search_fail')}}}
function dexQuery(){clearTimeout(SR.dexT);const q=SR.q.trim();if(q.length<2){SR.dex=[];renderSearch();return}
 SR.dexT=setTimeout(async()=>{$('#symMsg').textContent=t('search_loading');try{const r=await SRC.dexSearch(q);if(SR.q.trim()!==q)return;SR.dex=r.sort((a,b)=>((b.liquidity||{}).usd||0)-((a.liquidity||{}).usd||0)).slice(0,60);SR.dexQ=q}catch(e){SR.dex=[];$('#symMsg').textContent=t('search_fail');return}renderSearch()},350)}
function renderSearch(){
 $$('#symMk button').forEach(b=>b.classList.toggle('on',b.dataset.m===SR.mkt));$$('#symTabs button').forEach(b=>b.classList.toggle('on',b.dataset.tab===SR.tab));
 $('#symTabs').hidden=SR.mkt==='dex';$('#symQ').placeholder=SR.mkt==='dex'?t('dex_search_ph'):t('search_ph');
 const box=$('#symList');
 if(SR.mkt==='dex'){const rows=SR.dex;SR.rows=rows.map(p=>['dex',p]);if(SR.act>=rows.length)SR.act=Math.max(0,rows.length-1);
  $('#symMsg').textContent=rows.length?'':(SR.q.trim().length<2?t('dex_hint'):t('search_empty'));
  box.innerHTML=rows.map((p,i)=>{const ch=p.priceChange&&p.priceChange.h24!=null?+p.priceChange.h24:null;
   return `<li role="option" data-i="${i}" class="dx ${i===SR.act?'act':''}" aria-selected="${i===SR.act}"><span class="nm"><b>${esc(p.baseToken.symbol)}</b><small>/${esc(p.quoteToken.symbol)} · ${esc(SRC.chainName(p.chainId))} · ${esc(p.dexId)}</small></span><span class="pr">$${pxS(+p.priceUsd)}</span><span class="pc ${ch==null?'':ch>=0?'up':'dn'}">${ch==null?'':(ch>=0?'+':'')+ch.toFixed(2)+'%'}</span><span class="lq">${usdS((p.liquidity||{}).usd||0)}</span></li>`}).join('');return}
 const l=SR.list[SR.mkt];if(!l){box.innerHTML='';return}
 const tk=(SR.tick[SR.mkt]||{}).m||{},q=SR.q.toUpperCase().replace(/[^A-Z0-9]/g,''),fav=new Set(S.fav);
 let rows=l.filter(([s,b])=>!q||b.startsWith(q)||s.startsWith(q)||s.includes(q));
 if(SR.tab==='fav')rows=rows.filter(([s])=>fav.has(favKey(SR.mkt,s)));
 rows.sort((a,b)=>{const fa=fav.has(favKey(SR.mkt,a[0])),fb=fav.has(favKey(SR.mkt,b[0]));if(fa!==fb)return fa?-1:1;
  if(q){const ea=a[1]===q,eb=b[1]===q;if(ea!==eb)return ea?-1:1}return((tk[b[0]]||{}).v||0)-((tk[a[0]]||{}).v||0)});
 rows=rows.slice(0,250);SR.rows=rows;if(SR.act>=rows.length)SR.act=Math.max(0,rows.length-1);
 $('#symMsg').textContent=rows.length?'':(SR.tab==='fav'&&!q?t('fav_empty'):t('search_empty'));
 box.innerHTML=rows.map(([s,b],i)=>{const x=tk[s],on=fav.has(favKey(SR.mkt,s)),pr=x?pxS(x.p):'—',ch=x?x.c:null;
  const inW=SR.mode==='watch'&&S.watch.some(w=>!w.g&&w.sym===s&&w.mkt===SR.mkt);
  return `<li role="option" data-i="${i}" class="${i===SR.act?'act':''}" aria-selected="${i===SR.act}">`+(SR.mode==='watch'?`<button type="button" tabindex="-1" class="wadd${inW?' on':''}" data-w="${esc(s)}" aria-label="${esc(inW?t('wl_rm'):t('wl_add'))}" aria-pressed="${inW}">${inW?'✓':'+'}</button>`:`<button type="button" tabindex="-1" class="star${on?' on':''}" data-s="${esc(s)}" aria-label="${esc(on?t('fav_remove'):t('fav_add'))}" aria-pressed="${on}">${on?'★':'☆'}</button>`)+
  `<span class="nm"><b>${esc(b)}</b><small>${SR.mkt==='index'?esc(IDX().name(s,LANG)):'/'+esc(SRC.quote(s))+(SR.mkt==='futures'?' · PERP':'')}</small></span><span class="pr">${SR.mkt==='index'&&x&&x.p!=null?(x.p>1e6?capFmt(x.p):x.p.toFixed(2)+'%'):pr}</span><span class="pc ${ch==null?'':ch>=0?'up':'dn'}">${ch==null?'':(ch>=0?'+':'')+ch.toFixed(2)+'%'}</span></li>`}).join('')}
function chooseRow(i){const r=SR.rows[i];if(!r)return;if(r[0]==='dex')chooseDex(r[1]);else chooseSym(r[0])}
function chooseSym(s){const c=SR.cell;if(SR.mode==='watch'){if(s){wlToggle(s,SR.mkt);renderSearch();$('#symQ').focus()}return}$('#symDlg').close();if(!c||!s)return;const changed=s!==c.cfg.sym||SR.mkt!==c.cfg.mkt||c.cfg.src==='dex';
 c.cfg.sym=s;c.cfg.mkt=SR.mkt;if(c.cfg.src==='dex')c.cfg.src='all';c.cfg.dex=null;save();if(changed){track('select_symbol',{symbol:s,market_type:SR.mkt});c.load()}}
function chooseDex(p){const c=SR.cell;$('#symDlg').close();if(!c)return;const bs=String(p.baseToken.symbol).toUpperCase().replace(/[^A-Z0-9]/g,'')||'DEX';
 c.cfg.mkt='spot';c.cfg.src='dex';c.cfg.sym=bs+'USDT';c.cfg.dex={chainId:p.chainId,pairAddress:p.pairAddress,base:p.baseToken.symbol,quote:p.quoteToken.symbol,dexId:p.dexId};save();
 track('select_symbol',{symbol:c.cfg.sym,market_type:'dex',chain:p.chainId});c.load()}
$('#symQ').addEventListener('input',e=>{SR.q=e.target.value;SR.act=0;if(SR.mkt==='dex')dexQuery();else renderSearch()});
$('#symQ').addEventListener('keydown',e=>{const n=SR.rows.length;
 if(e.key==='Escape'){e.preventDefault();$('#symDlg').close();return}
 if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(!n)return;SR.act=(SR.act+(e.key==='ArrowDown'?1:-1)+n)%n;renderSearch();$('#symList li.act')?.scrollIntoView({block:'nearest'})}
 else if(e.key==='Enter'){e.preventDefault();if(n)chooseRow(SR.act);else if(SR.mkt!=='dex'){const q=SR.q.toUpperCase().replace(/[^A-Z0-9]/g,'');if(q.length>=5)chooseSym(q)}}});
$('#symList').addEventListener('click',e=>{const wa=e.target.closest('.wadd');if(wa){wlToggle(wa.dataset.w,SR.mkt);renderSearch();$('#symQ').focus();return}const st=e.target.closest('.star');if(st){const k=favKey(SR.mkt,st.dataset.s),i=S.fav.indexOf(k);if(i>=0)S.fav.splice(i,1);else S.fav.push(k);save();renderSearch();$('#symQ').focus();return}
 const li=e.target.closest('li');if(li)chooseRow(+li.dataset.i)});
$$('#symMk button').forEach(b=>b.onclick=()=>{SR.mkt=b.dataset.m;SR.act=0;if(SR.mkt==='dex')dexQuery();renderSearch();loadSearch();$('#symQ').focus()});
$$('#symTabs button').forEach(b=>b.onclick=()=>{SR.tab=b.dataset.tab;SR.act=0;renderSearch();$('#symQ').focus()});
$('#symX').onclick=()=>$('#symDlg').close();
$('#symDlg').addEventListener('click',e=>{if(e.target===e.currentTarget)e.currentTarget.close()});

/* ---------- діалоги, тема ---------- */
function dlgOpen(d){try{d.showModal()}catch(e){d.setAttribute('open','')}}
for(const id of ['about','privacy']){const dlg=$('#'+id);dlg.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>dlg.close());dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close()})}
$('#aboutBtn').onclick=()=>dlgOpen($('#about'));$('#privBtn').onclick=()=>dlgOpen($('#privacy'));
if(location.hash==='#about')dlgOpen($('#about'));if(location.hash==='#privacy')dlgOpen($('#privacy'));
function applyTheme(){document.documentElement.dataset.theme=S.theme;const b=$('#themeBtn');b.classList.toggle('dark',S.theme==='dark');b.title=t('theme_t');b.setAttribute('aria-label',t('theme_t'));b.setAttribute('aria-pressed',S.theme==='dark')}
$('#themeBtn').onclick=()=>{S.theme=S.theme==='dark'?'light':'dark';save();applyTheme();cells.forEach(c=>c.retheme());track('theme_change',{theme:S.theme})};

/* ---------- згода на cookies (GDPR) ---------- */
let DET=null;
function showCookie(on){$('#cookie').hidden=!on}
function grant(){ls.set('tckr_consent','granted');try{window.gtag&&gtag('consent','update',{analytics_storage:'granted'});window.tckrLoadGTM&&tckrLoadGTM()}catch(e){}showCookie(false);track('consent_update',{analytics:'granted'});runGeo()}
function deny(){ls.set('tckr_consent','denied');try{window.gtag&&gtag('consent','update',{analytics_storage:'denied'})}catch(e){}showCookie(false)}
$('#ckAccept').onclick=grant;$('#ckDecline').onclick=deny;$('#ckMore').onclick=()=>dlgOpen($('#privacy'));
$$('[data-cookie-settings]').forEach(b=>b.onclick=()=>{$('#privacy').close();showCookie(true)});
function runGeo(){if(!DET||DET.src!=='geo'||consent()!=='granted'||ls.get('tckr_lang'))return;
 geoCountry().then(cc=>{if(ls.get('tckr_lang'))return;const l=cc==='UA'?'uk':'en';if(cc)autoEvent(l);if(l!==LANG)setLang(l,'auto')})}


/* ---------- дата під курсором: «Tue 02 Apr '24 03:00» (UTC, як мітки на осі) ---------- */
/* часовий пояс графіка: свічки ≥ 1D лишаються в UTC (як у бірж і TradingView), внутрішньоденні мітки — у вибраному поясі */
const TZS=['UTC','Pacific/Honolulu','America/Anchorage','America/Los_Angeles','America/Denver','America/Chicago','America/New_York','America/Toronto','America/Sao_Paulo','Europe/London','Europe/Lisbon','Europe/Berlin','Europe/Paris','Europe/Warsaw','Europe/Bratislava','Europe/Kyiv','Europe/Istanbul','Europe/Moscow','Asia/Dubai','Asia/Kolkata','Asia/Bangkok','Asia/Singapore','Asia/Hong_Kong','Asia/Shanghai','Asia/Tokyo','Asia/Seoul','Australia/Sydney','Pacific/Auckland'];
const localTz=()=>{try{return Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC'}catch(e){return 'UTC'}};
const tzName=()=>!S.tz||S.tz==='local'?localTz():S.tz;
const tzOff=(tz,d=new Date())=>{try{const p=new Intl.DateTimeFormat('en-US',{timeZone:tz,timeZoneName:'shortOffset'}).formatToParts(d).find(x=>x.type==='timeZoneName');return (p?p.value:'GMT').replace('GMT','UTC').replace(/^UTC$/,'UTC')}catch(e){return 'UTC'}};
const tzCity=tz=>tz==='UTC'?'UTC':tz.split('/').pop().replace(/_/g,' ');
const tparts=(d,tz)=>{const o={};new Intl.DateTimeFormat('en-GB',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(d).forEach(p=>o[p.type]=p.value);return o};
function fmtTick(x,type,tsec){const d=new Date((typeof x==='number'?x:Date.UTC(x.year,x.month-1,x.day)/1000)*1000),loc=LANG==='uk'?'uk-UA':'en-GB';
 const tz=tsec>=86400?'UTC':tzName(),p=tparts(d,tz);
 if(type===0)return p.year;if(type===1)return d.toLocaleDateString(loc,{timeZone:tz,month:'short'}).replace('.','');if(type===2)return String(+p.day);
 return type===4?`${p.hour}:${p.minute}:${p.second}`:`${p.hour}:${p.minute}`}
function fmtCross(x,tsec){const d=new Date((typeof x==='number'?x:Date.UTC(x.year,x.month-1,x.day)/1000)*1000),loc=LANG==='uk'?'uk-UA':'en-GB',tz=tsec>=86400?'UTC':tzName(),o={timeZone:tz},p=tparts(d,tz);
 const wd=d.toLocaleDateString(loc,{...o,weekday:'short'}).replace('.',''),mo=d.toLocaleDateString(loc,{...o,month:'short'}).replace('.',''),dd=p.day,yy=p.year.slice(2);
 const day=`${wd[0].toUpperCase()+wd.slice(1)} ${dd} ${mo} '${yy}`;return tsec>=86400?day:`${day} ${p.hour}:${p.minute}`}

/* ---------- вікно алертів ---------- */
function openAlerts(on){const p=$('#alertsPop');p.hidden=!on;$('#alertsBtn').setAttribute('aria-expanded',on);if(on){const r=$('#alertsBtn').getBoundingClientRect();p.style.left=(r.right+6)+'px';p.style.top=Math.max(8,Math.min(r.top,innerHeight-p.offsetHeight-8))+'px'}}
$('#alLine').onclick=()=>{const on=S.tool!=='alert';pickTool(on?'alert':'cursor');if(on)openAlerts(false)};
$('#alertsBtn').onclick=()=>openAlerts($('#alertsPop').hidden);$('#alX').onclick=()=>openAlerts(false);
document.addEventListener('pointerdown',e=>{const p=$('#alertsPop');if(!p.hidden&&!p.contains(e.target)&&!e.target.closest('#alertsBtn'))openAlerts(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#alertsPop').hidden){openAlerts(false)}});

/* ---------- Watchlist: живі ціни через miniTicker Binance ---------- */
const WL={q:new Map(),open:new Map(),socks:{},polls:{},fail:{},dirty:false,key:'',day:''};
const utcDay=()=>new Date().toISOString().slice(0,10);
const COIN={BTC:'#F7931A',ETH:'#627EEA',SOL:'#9945FF',XRP:'#23292F',BNB:'#F3BA2F',DOGE:'#C2A633',ADA:'#0033AD',TON:'#0098EA',LTC:'#345D9D',AVAX:'#E84142',LINK:'#2A5ADA',TRX:'#EB0029',DOT:'#E6007A',SUI:'#4DA2FF',PEPE:'#3D8130',EUR:'#003399'};
const coinCol=b=>{if(COIN[b])return COIN[b];let h=0;for(const ch of b)h=(h*31+ch.charCodeAt(0))%360;return `hsl(${h} 55% 42%)`};
const wkey=w=>w.mkt+':'+w.sym;
/* логотипи монет: /api/logo/BTC (кеш Cloudflare 30 днів + кеш браузера); якщо логотипа немає — кольорова літера */
const LOGO_BAD=new Set((()=>{try{return JSON.parse(localStorage.getItem('tckr_logo_bad')||'[]')}catch(e){return[]}})());
function coinIcon(b){const s=String(b).toUpperCase().replace(/^1000+/,'');return `<i class="coin" style="background:${coinCol(b)}">${esc(s.slice(0,1))}${LOGO_BAD.has(s)?'':`<img class="clg" src="/api/logo/${encodeURIComponent(s)}" alt="" loading="lazy" decoding="async" data-s="${esc(s)}">`}</i>`}
document.addEventListener('error',e=>{const im=e.target;if(im&&im.classList&&im.classList.contains('clg')){LOGO_BAD.add(im.dataset.s);try{localStorage.setItem('tckr_logo_bad',JSON.stringify([...LOGO_BAD].slice(-300)))}catch(_){}im.remove()}},true);
/* індекси в списку: значення й зміна за 24 год із CoinGecko, раз на хвилину */
function wlIdx(){const ids=S.watch.filter(w=>!w.g&&w.mkt==='index').map(w=>w.sym);if(!ids.length)return;IDX().snapshot().then(v=>{ids.forEach(id=>{const x=v[id];if(x&&x.p!=null)WL.q.set('index:'+id,{c:x.p,o:x.o!=null?x.o:NaN})});WL.dirty=true;renderWatch()}).catch(()=>{})}
setInterval(wlIdx,60000);
function wlConnect(){wlIdx();const k=S.watch.filter(w=>!w.g).map(wkey).sort().join(',');if(k===WL.key)return;WL.key=k;
 for(const m in WL.socks){try{WL.socks[m].close()}catch(e){}}WL.socks={};for(const m in WL.polls)clearInterval(WL.polls[m]);WL.polls={};WL.fail={};
 for(const mkt of ['spot','futures']){const syms=S.watch.filter(w=>!w.g&&w.mkt===mkt).map(w=>w.sym);if(!syms.length)continue;
  const base=mkt==='spot'?'wss://stream.binance.com:9443/stream?streams=':'wss://fstream.binance.com/market/stream?streams=';
  const open=()=>{const s=new WebSocket(base+syms.map(x=>x.toLowerCase()+'@miniTicker').join('/'));WL.socks[mkt]=s;
   let got=false;s.onmessage=e=>{got=true;WL.fail[mkt]=0;if(WL.polls[mkt]){clearInterval(WL.polls[mkt]);delete WL.polls[mkt]}try{const d=JSON.parse(e.data).data;if(d&&d.s){const k=mkt+':'+d.s,op=WL.open.get(k);WL.q.set(k,{c:+d.c,o:op!=null?op:NaN});WL.dirty=true}}catch(_){}};
   s.onclose=()=>{if(WL.socks[mkt]!==s)return;if(!got){WL.fail[mkt]=(WL.fail[mkt]||0)+1;if(WL.fail[mkt]>=2&&!WL.polls[mkt])WL.polls[mkt]=setInterval(()=>wlPoll(mkt,syms),5000),wlPoll(mkt,syms)}setTimeout(()=>{if(WL.socks[mkt]===s)open()},WL.fail[mkt]>=2?20000:3000)}};open();
  // перше заповнення, поки потік не надіслав даних
  wlOpens(mkt,syms)}}
// зміна як на TradingView і в денних свічках бірж: від відкриття поточного дня (00:00 UTC), а не за ковзні 24 год
/* запасний шлях для списку: ціни раз на 5 с через REST (Binance → Bybit → OKX) */
function wlPoll(mkt,syms){SRC.bn(mkt,'/ticker/price?symbols='+encodeURIComponent(JSON.stringify(syms))).then(a=>{for(const x of [].concat(a||[])){const k=mkt+':'+x.symbol,op=WL.open.get(k),p=+(x.price||x.lastPrice);if(isFinite(p))WL.q.set(k,{c:p,o:op!=null?op:NaN})}WL.dirty=true}).catch(()=>{})}
function wlOpens(mkt,syms){WL.day=utcDay();Promise.allSettled(syms.map(x=>SRC.bn(mkt,`/klines?symbol=${x}&interval=1d&limit=1`))).then(rs=>{rs.forEach((r,i)=>{if(r.status!=='fulfilled'||!r.value[0])return;const k=mkt+':'+syms[i],o=+r.value[0][1],c=+r.value[0][4];WL.open.set(k,o);const q=WL.q.get(k);WL.q.set(k,{c:q&&isFinite(q.c)?q.c:c,o})});renderWatch()})}
setInterval(()=>{if(WL.day&&utcDay()!==WL.day){for(const mkt of ['spot','futures']){const syms=S.watch.filter(w=>!w.g&&w.mkt===mkt).map(w=>w.sym);if(syms.length)wlOpens(mkt,syms)}}},60000);
const DH='<span class="dh" aria-hidden="true"><svg viewBox="0 0 8 14"><circle cx="2" cy="2" r="1.2"/><circle cx="6" cy="2" r="1.2"/><circle cx="2" cy="7" r="1.2"/><circle cx="6" cy="7" r="1.2"/><circle cx="2" cy="12" r="1.2"/><circle cx="6" cy="12" r="1.2"/></svg></span>';
function wlBlock(i){const w=S.watch[i];if(!w||!w.g)return 1;let n=1;while(i+n<S.watch.length&&!S.watch[i+n].g)n++;return n}
/* значення рядка (ціна, зміна, %) — окремо, щоб оновлювати лише текст, без перебудови рядків (інакше на iOS блимають логотипи) */
function wlVals(w){const q=WL.q.get(wkey(w)),ix=w.mkt==='index',ok=q&&isFinite(q.o)&&q.o>0,ch=ok?q.c-q.o:null,pc=ok?ch/q.o*100:null,cls=ch==null?'':ch>=0?'up':'dn';
 if(ix){const dom=/\.D$/.test(w.sym),fv=v=>dom?v.toFixed(2)+'%':capFmt(v);
  return[q?fv(q.c):'—',ch==null?'':(ch>=0?'+':'−')+(dom?Math.abs(ch).toFixed(2):capFmt(Math.abs(ch))),pc==null?'':(pc>=0?'+':'')+pc.toFixed(2)+'%',cls]}
 const d=q?prec(q.c):2;return[q?q.c.toFixed(d):'—',ch==null?'':(ch>=0?'+':'')+ch.toFixed(d),pc==null?'':(pc>=0?'+':'')+pc.toFixed(2)+'%',cls]}
function renderWatch(){const box=$('#wlBody');if(!box)return;const c=cells[S.active],ak=c?c.cfg.mkt+':'+c.cfg.sym:'';
 if(!S.watch.length){box.innerHTML=`<p class="note">${esc(t('wl_empty'))}</p>`;box._sk='';return}
 const sk=JSON.stringify(S.watch)+'|'+ak+'|'+(c&&c.src)+'|'+LANG;
 if(box._sk===sk){for(const r of box.querySelectorAll('.wr[data-i]')){const w=S.watch[+r.dataset.i];if(!w)continue;const v=wlVals(w),sp=r.children;
   for(let k=0;k<3;k++){const e=sp[k+1];if(!e)continue;if(e.textContent!==v[k])e.textContent=v[k];const cl=k?v[3]:'';if(e.className!==cl)e.className=cl}}return}
 box._sk=sk;let hide=false;
 box.innerHTML=S.watch.map((w,i)=>{
  if(w.g!=null){hide=!!w.c;const n=wlBlock(i)-1;
   return `<div class="wg" role="listitem" data-i="${i}" title="${esc(t('wl_drag'))}">${DH}<button type="button" class="gtg" data-tg="${i}" aria-expanded="${!w.c}" aria-label="${esc(t('wl_collapse'))}">${w.c?'▸':'▾'}</button><b class="gnm">${esc(w.g)}</b><span class="gc">${n}</span><button type="button" class="gb" data-ren="${i}" aria-label="${esc(t('wl_rename'))}" title="${esc(t('wl_rename'))}">✎</button><button type="button" class="gb" data-rm="${i}" aria-label="${esc(t('wl_del_group'))}" title="${esc(t('wl_del_group'))}">×</button></div>`}
  if(hide)return '';
  const ix=w.mkt==='index',b=ix?w.sym:SRC.base(w.sym),qt=ix?'':SRC.quote(w.sym),v=wlVals(w),
   nums=`<span>${v[0]}</span><span class="${v[3]}">${v[1]}</span><span class="${v[3]}">${v[2]}</span>`+`<button type="button" class="rm" data-rm="${i}" aria-label="${esc(t('wl_rm'))}" title="${esc(t('wl_rm'))}">×</button></div>`;
  if(ix){const dom=/\.D$/.test(w.sym);
   return `<div class="wr${wkey(w)===ak?' act':''}" role="listitem" tabindex="0" data-i="${i}"><span class="sy">${DH}<i class="coin ix">${dom?'%':'Σ'}</i><b title="${esc(IDX().name(w.sym,LANG))}">${esc(w.sym)}</b><small>INDEX</small></span>`+nums}
  return `<div class="wr${wkey(w)===ak&&c.src!=='dex'?' act':''}" role="listitem" tabindex="0" data-i="${i}"><span class="sy">${DH}${coinIcon(b)}<b title="${esc(w.sym)}">${esc(b)}${qt==='USDT'?'':`<em>/${esc(qt)}</em>`}</b>${w.mkt==='futures'?'<small>PERP</small>':''}</span>`+nums}).join('')}
/* перетягування: за «⋮⋮» (миша й палець); група переїжджає разом зі своїми монетами */
const DG={on:false};
$('#wlBody').addEventListener('pointerdown',e=>{const h=e.target.closest('.dh');if(!h)return;const r=h.closest('[data-i]');if(!r)return;e.preventDefault();
 Object.assign(DG,{on:true,i:+r.dataset.i,el:r,to:null,moved:false,y:e.clientY});r.classList.add('drag');try{h.setPointerCapture(e.pointerId)}catch(_){}});
$('#wlBody').addEventListener('pointermove',e=>{if(!DG.on)return;if(Math.abs(e.clientY-DG.y)>3)DG.moved=true;if(!DG.moved)return;
 const rows=[...$$('#wlBody [data-i]')];rows.forEach(x=>x.classList.remove('dropb','dropa'));let to=null,tgt=null;
 for(const x of rows){const r=x.getBoundingClientRect();if(e.clientY<r.top+r.height/2){to=+x.dataset.i;tgt=x;break}}
 if(to==null){to=S.watch.length;tgt=rows[rows.length-1];tgt&&tgt.classList.add('dropa')}else tgt.classList.add('dropb');DG.to=to;
 const box=$('#wlBody'),br=box.getBoundingClientRect();if(e.clientY<br.top+24)box.scrollTop-=8;else if(e.clientY>br.bottom-24)box.scrollTop+=8});
function dgEnd(){if(!DG.on)return;DG.on=false;$$('#wlBody [data-i]').forEach(x=>x.classList.remove('dropb','dropa','drag'));
 if(!DG.moved||DG.to==null)return;const n=wlBlock(DG.i);let to=DG.to;if(to>=DG.i&&to<=DG.i+n)return;
 const blk=S.watch.splice(DG.i,n);if(to>DG.i)to-=n;S.watch.splice(to,0,...blk);save();renderWatch();track('watchlist_reorder',{})}
$('#wlBody').addEventListener('pointerup',dgEnd);$('#wlBody').addEventListener('pointercancel',dgEnd);
function wlRename(i){const row=$(`#wlBody .wg[data-i="${i}"]`),w=S.watch[i];if(!row||!w)return;const b=row.querySelector('.gnm'),inp=document.createElement('input');
 inp.className='gin';inp.value=w.g;inp.maxLength=40;inp.setAttribute('aria-label',t('wl_rename'));b.replaceWith(inp);inp.focus();inp.select();let done=false;
 const fin=ok=>{if(done)return;done=true;if(ok){const v=inp.value.trim();if(v)w.g=v;save()}renderWatch()};
 inp.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter')fin(true);else if(e.key==='Escape')fin(false)});inp.addEventListener('blur',()=>fin(true))}
function wlNewGroup(){const n=S.watch.filter(w=>w.g!=null).length+1;S.watch.push({g:t('wl_group')+' '+n,c:false});save();renderWatch();wlRename(S.watch.length-1);track('watchlist_group_add',{})}
/* поки кнопка миші/палець натиснуті в списку, не перемальовуємо його — інакше клік губився (рядок підмінявся між натисканням і відпусканням) */
$('#wlBody').addEventListener('pointerdown',()=>{WL.hold=true});
addEventListener('pointerup',()=>{if(WL.hold)setTimeout(()=>{WL.hold=false},0)},true);addEventListener('pointercancel',()=>{WL.hold=false},true);
setInterval(()=>{if(WL.dirty&&!WL.hold&&!DG.on&&S.sideTab==='watch'&&!document.activeElement?.closest?.('#wlBody .gin')){WL.dirty=false;renderWatch()}},500);
function wlOpen(i){const w=S.watch[i],c=cells[S.active];if(!w||w.g!=null||!c)return;const same=c.cfg.sym===w.sym&&c.cfg.mkt===w.mkt&&c.src!=='dex';if(same)return;
 c.cfg.sym=w.sym;c.cfg.mkt=w.mkt;if(c.cfg.src==='dex')c.cfg.src='all';c.cfg.dex=null;save();track('select_symbol',{symbol:w.sym,market_type:w.mkt,source:'watchlist'});c.load();renderWatch()}
$('#wlBody').addEventListener('click',e=>{if(DG.moved){DG.moved=false;return}if(e.target.closest('.gin'))return;
 const rm=e.target.closest('[data-rm]');if(rm){S.watch.splice(+rm.dataset.rm,1);save();wlConnect();renderWatch();return}
 const tg=e.target.closest('[data-tg]');if(tg){const w=S.watch[+tg.dataset.tg];w.c=!w.c;save();renderWatch();return}
 const rn=e.target.closest('[data-ren]');if(rn){wlRename(+rn.dataset.ren);return}
 const g=e.target.closest('.wg');if(g){const w=S.watch[+g.dataset.i];w.c=!w.c;save();renderWatch();return}
 const r=e.target.closest('.wr');if(r)wlOpen(+r.dataset.i)});
$('#wlBody').addEventListener('keydown',e=>{const r=e.target.closest('.wr');if(!r)return;if(e.key==='Enter'){wlOpen(+r.dataset.i)}else if(e.key==='Delete'){e.stopPropagation();S.watch.splice(+r.dataset.i,1);save();wlConnect();renderWatch()}});
$('#wlAdd').onclick=()=>openSearch(cells[S.active]||cells[0],'watch');$('#wlGrp').onclick=wlNewGroup;
function wlAdd(sym,mkt){if(!S.watch.some(w=>!w.g&&w.sym===sym&&w.mkt===mkt)){S.watch.push({sym,mkt});save();track('watchlist_add',{symbol:sym,market_type:mkt})}wlConnect();renderWatch()}
function wlToggle(sym,mkt){const i=S.watch.findIndex(w=>!w.g&&w.sym===sym&&w.mkt===mkt);if(i>=0){S.watch.splice(i,1);save();wlConnect();renderWatch()}else wlAdd(sym,mkt)}

/* ---------- застосування мови ---------- */
const CANON='https://tckr.trade/';
function applyLang(){try{TK.onLang&&TK.onLang()}catch(e){}try{renderFng();mSync()}catch(e){}
 const L=LANG;document.documentElement.lang=L;document.title=t('doc_title');
 const md=$('meta[name="description"]');if(md)md.setAttribute('content',t('meta_desc'));
 const urlLang=new URLSearchParams(location.search).get('lang');const can=$('link[rel="canonical"]');if(can)can.href=urlLang==='uk'?CANON+'?lang=uk':CANON;
 $$('[data-i18n]').forEach(e=>e.textContent=t(e.dataset.i18n));
 $$('[data-i18n-ph]').forEach(e=>e.placeholder=t(e.dataset.i18nPh));
 $$('[data-i18n-title]').forEach(e=>e.title=t(e.dataset.i18nTitle));
 $$('[data-i18n-aria]').forEach(e=>e.setAttribute('aria-label',t(e.dataset.i18nAria)));
 $$('dialog article[lang]').forEach(a=>a.hidden=a.lang!==L);
 $$('#langSw button').forEach(b=>{b.classList.toggle('on',b.dataset.lang===L);b.setAttribute('aria-pressed',b.dataset.lang===L)});
 applyTheme();renderInd();renderAlerts();renderGroups();updDrawBtns();setHint();
 const lg=$('#log');if(lg.dataset.e!=='1')lg.textContent=t('journal_empty');
 cells.forEach(c=>c.relabel());renderWatch();updWalls();updBookLive();syncStepSel();if($('#symDlg').open)renderSearch();if(!$('#tfMenu').hidden)renderTfMenu();BOOK&&BOOK.rerender()}
function setLang(l,method){if(l!=='uk'&&l!=='en')return;const ch=l!==LANG;LANG=l;
 if(method==='manual'){ls.set('tckr_lang',l);const u=new URL(location.href);if(u.searchParams.has('lang')){if(l==='en')u.searchParams.delete('lang');else u.searchParams.set('lang',l);history.replaceState(null,'',u)}
  track('language_change',{language:l,detection_method:'manual'})}
 if(ch||method==='init')applyLang()}
$$('#langSw button').forEach(b=>b.onclick=()=>setLang(b.dataset.lang,'manual'));

/* ---------- старт ---------- */
DET=detectLang();LANG=DET.lang;
$('#side').classList.toggle('hide',!S.side);$('#app').classList.toggle('noside',!S.side);setSideTab(S.sideTab);
setLang(DET.lang,'init');
if(DET.src==='auto')autoEvent(DET.lang);
if(!consent())showCookie(true);else runGeo();
if(LC&&TFM&&SRC){BOOK&&BOOK.init({t,track,step:S.ind.walls.s,onStep:()=>{S.ind.walls.s=BOOK.step;save();syncStepSel()},onWalls:()=>{const c=cells[S.active];c&&c.draw()},onLiq:sym=>{if(!S.ind.rliq.on)return;cells.forEach(c=>{if(c.cfg.sym===sym&&!c.lq){c.lq=setTimeout(()=>{c.lq=0;c.draw()},500)}})}});BOOK&&(BOOK.setMkt(S.bookMkt||null),BOOK.setVisible(S.sideTab==='book'),S.ind.cmp.on&&setTimeout(()=>BOOK.setCompare(true),800),S.ind.dexob.on&&setTimeout(()=>BOOK.setDex(true),900));
 layout();setTool(S.tool==='measure'?'cursor':S.tool);setMagnet(!!S.magnet)}
else $('#grid').textContent=t('lib_fail');
/* ---------- годинник і часовий пояс (як на TradingView) ---------- */
function tzLabel(tz){return `${tzCity(tz)} (${tzOff(tz)})`}
function tickClock(){const tz=tzName(),p=tparts(new Date(),tz);$('#tzBtn').innerHTML=`<b>${p.hour}:${p.minute}:${p.second}</b> <span>${esc(tzOff(tz))}</span><svg viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4"/></svg>`;$('#tzBtn').title=t('tz_title')+': '+tzLabel(tz)}
function renderTzMenu(){const cur=S.tz||'local',lt=localTz(),items=[['local',`${t('tz_local')} — ${tzLabel(lt)}`],...TZS.map(z=>[z,tzLabel(z)])];
 $('#tzMenu').innerHTML=`<div class="tzh">${esc(t('tz_title'))}</div>`+items.map(([v,l])=>`<button type="button" role="menuitemradio" aria-checked="${v===cur}" class="${v===cur?'on':''}" data-tz="${esc(v)}">${esc(l)}</button>`).join('')+`<p class="tzn">${esc(t('tz_note'))}</p>`}
function setTz(v){S.tz=v;save();cells.forEach(c=>{c.applyTz&&c.applyTz();c.draw()});tickClock();if(MS==='acct')renderMAcct();track('timezone_change',{tz:v==='local'?'local':v})}
$('#tzBtn').onclick=e=>{e.stopPropagation();const m=$('#tzMenu');if(!m.hidden){m.hidden=true;return}renderTzMenu();m.hidden=false;const r=$('#tzBtn').getBoundingClientRect();m.style.right=(innerWidth-r.right)+'px';m.style.bottom=(innerHeight-r.top+4)+'px';const on=m.querySelector('.on');on&&on.scrollIntoView({block:'center'})};
$('#tzMenu').onclick=e=>{const b=e.target.closest('[data-tz]');if(!b)return;$('#tzMenu').hidden=true;setTz(b.dataset.tz)};
document.addEventListener('pointerdown',e=>{const m=$('#tzMenu');if(!m.hidden&&!e.target.closest('#tzMenu,#tzBtn'))m.hidden=true});
tickClock();setInterval(tickClock,1000);
/* годинник у футері бокової панелі; якщо панель схована — у правому нижньому куті */
function placeClock(){const b=$('#tzBtn'),ft=$('.side-ft'),on=ft&&getComputedStyle($('#side')).display!=='none'&&!$('#side').classList.contains('hide')&&ft.offsetParent;if(on){if(b.parentElement!==ft)ft.prepend(b)}else if(b.parentElement!==document.body)document.body.append(b)}
placeClock();addEventListener('resize',placeClock);$('#sideBtn').addEventListener('click',()=>setTimeout(placeClock));
/* ---------- мобільна версія: нижня панель, шторки, рядок інструментів ---------- */
const MQ=matchMedia('(max-width:760px)');let MS=null;
function mSync(){const b=$('#mSym'),c=cells[S.active];if(!b||!c)return;b.querySelector('b').textContent=c.symBtn.querySelector('b').textContent;b.querySelector('small').textContent=c.symBtn.querySelector('small').textContent;const tb=$('#mTf b');if(tb)tb.textContent=c.cfg.tf}
function mMarks(){$$('#mbar [data-mk]').forEach(b=>{const k=b.dataset.mk,on=k==='draw'?document.body.classList.contains('m-draw'):k===MS;b.classList.toggle('on',on);b.setAttribute('aria-expanded',on)})}
function mOpen(k){if(MS===k)k=null;MS=k;document.body.classList.toggle('m-side',k==='ind'||k==='watch');document.body.classList.toggle('m-acct',k==='acct');
 if(k==='ind'||k==='watch')setSideTab(k);if(k==='acct')renderMAcct();if(k)$('#tzMenu').hidden=true;mMarks()}
function mDraw(on){document.body.classList.toggle('m-draw',on);if(on)mOpen(null);mMarks()}
function mAva(U){const el=$('#mAcct .mav');if(!el)return;if(!U){el.className='mav';el.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>';return}el.className='mav u';TK.acct.ava(el,U)}
function renderMAcct(){const A=TK.acct,U=A&&A.user,sh=$('#mAcctSheet');
 sh.innerHTML=(U?`<div class="mah"><span class="mav u"></span><div><b>${esc(U.name||U.email.split('@')[0])}</b><small>${esc(U.email)}</small></div></div>
   <button type="button" class="mi" data-a="settings">${esc(t('acct_settings'))}</button>${U.super?`<button type="button" class="mi" data-a="admin">${esc(t('acct_admin'))}</button><button type="button" class="mi" data-a="bubbles">🫧 ${esc(t('bub_title'))}</button>`:''}<hr>`
  :`<div class="mah"><button type="button" class="pri" data-a="login">${esc(t('auth_login'))}</button></div>`)+
  `<div class="mi"><span>${esc(t('m_theme'))}</span><button type="button" class="sw${S.theme==='dark'?' on':''}" role="switch" aria-checked="${S.theme==='dark'}" aria-label="${esc(t('m_theme'))}" data-a="theme"></button></div>
  <div class="mi"><span>${esc(t('m_lang'))}</span><div class="seg"><button type="button" data-a="lang" data-l="en" class="${LANG==='en'?'on':''}">EN</button><button type="button" data-a="lang" data-l="uk" class="${LANG==='uk'?'on':''}">UA</button></div></div>
  <button type="button" class="mi" data-a="app">${esc(t('pwa_app'))}</button>
  <button type="button" class="mi" data-a="tz">${esc(t('tz_title'))}<small>${esc(tzLabel(tzName()))}</small></button><hr>
  <button type="button" class="mi" data-a="about">${esc(t('btn_about'))}</button>
  <button type="button" class="mi" data-open-doc="privacy">${esc(t('btn_privacy'))}</button>
  <button type="button" class="mi" data-open-doc="terms">${esc(t('m_terms'))}</button>
  <button type="button" class="mi" data-a="cookie">${esc(t('privacy_settings'))}</button>`+
  (U?`<hr><button type="button" class="mi warn" data-a="logout">${esc(t('acct_logout'))}</button>`:'');
 const av=sh.querySelector('.mah .mav');if(av&&U)A.ava(av,U)}
$('#mAcctSheet').addEventListener('click',e=>{const b=e.target.closest('[data-a],[data-open-doc]');if(!b)return;const a=b.dataset.a,A=TK.acct;
 if(a==='theme'){$('#themeBtn').click();renderMAcct();return}
 if(a==='lang'){setLang(b.dataset.l,'manual');renderMAcct();return}
 if(a==='tz'){renderTzMenu();const m=$('#tzMenu');m.hidden=false;m.style.bottom=(innerHeight-$('#mAcctSheet').getBoundingClientRect().top+6)+'px';m.style.right='8px';e.stopPropagation();return}
 mOpen(null);
 if(a==='login')A&&A.openAuth('button');else if(a==='settings')A.openSettings();else if(a==='admin')A.admin();else if(a==='bubbles')TK.bubbles&&TK.bubbles.open();else if(a==='app')A&&A.app();else if(a==='logout')A.logout();else if(a==='about')$('#aboutBtn').click();else if(a==='cookie')showCookie(true)});
const MTF=['5m','15m','1h','4h','1W','1M','1Y'];
function mTfMenu(on){const m=$('#mTfMenu');if(on===undefined)on=m.hidden;if(!on){m.hidden=true;$('#mTf').classList.remove('on');return}mOpen(null);const c=cells[S.active];
 m.innerHTML=`<div class="tzh">${esc(t('m_tf'))}</div>`+MTF.map(x=>`<button type="button" data-tf="${x}" class="${c&&c.cfg.tf===x?'on':''}">${esc(x)}</button>`).join('');m.hidden=false;$('#mTf').classList.add('on')}
$('#mTfMenu').addEventListener('click',e=>{const b=e.target.closest('[data-tf]');if(!b)return;mTfMenu(false);const c=cells[S.active];c&&c.setTf(b.dataset.tf);mSync()});
document.addEventListener('pointerdown',e=>{if(!$('#mTfMenu').hidden&&!e.target.closest('#mTfMenu,#mTf'))mTfMenu(false)});
$('#mbar').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
 if(b.id==='mSym'){mOpen(null);mTfMenu(false);openSearch(cells[S.active]);return}
 if(b.id==='mTf'){mTfMenu();return}mTfMenu(false);
 const k=b.dataset.mk;if(k==='draw'){mDraw(!document.body.classList.contains('m-draw'));return}mOpen(k);track('mobile_nav',{item:k})});
$('#mBg').addEventListener('click',()=>mOpen(null));
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&MS)mOpen(null)});
MQ.addEventListener('change',()=>{if(!MQ.matches){mOpen(null);mDraw(false)}cells.forEach(c=>c.draw())});
TK.onAcct=U=>{mAva(U);if(MS==='acct')renderMAcct();try{renderLiqStats()}catch(e){}};
mSync();
/* ---------- Fear & Greed Index (alternative.me) ---------- */
const FNG={d:null,err:false};
const fngCls=v=>v<20?0:v<40?1:v<60?2:v<80?3:4,FNGC=['#ea3943','#ea8c00','#d9b400','#7cb800','#16c784'];
async function loadFng(){try{const r=await fetch('/api/fng');if(!r.ok)throw 0;const j=await r.json();if(!j.data||!j.data.length)throw 0;FNG.d=j.data;FNG.src='cmc';FNG.err=false}
 catch(e){try{const r=await fetch('https://api.alternative.me/fng/?limit=31');const j=await r.json();if(j&&j.data&&j.data.length){FNG.d=j.data.map(x=>({v:+x.value,t:+x.timestamp}));FNG.src='alt';FNG.err=false}}catch(_){FNG.err=true}}renderFng()}
function renderFng(){const d=FNG.d,el=$('#fng');if(!el)return;if(!d){el.innerHTML=`<h3>${esc(t('fng_h'))}</h3><p class="src">${esc(FNG.err?t('fng_err'):'…')}</p>`;return}
 const cur=d[0],lab=v=>t('fng_'+fngCls(v)),col=v=>FNGC[fngCls(v)],at=(i,k)=>d[i]?`<div><small>${esc(t(k))}</small><b style="color:${col(d[i].v)}">${d[i].v}</b><span>${esc(lab(d[i].v))}</span></div>`:'';
 const pts=d.slice(0,30).reverse(),W=280,H=56,x=i=>i/Math.max(1,pts.length-1)*W,y=v=>H-3-v/100*(H-6);
 const line=pts.map((p,i)=>`${i?'L':'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
 const dt=new Date(cur.t*1000).toLocaleString(LANG==='uk'?'uk-UA':'en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:tzName()}),ago=k=>{const x=d.find(z=>z.t<=cur.t-k*86400+3600);return x?d.indexOf(x):-1};
 el.innerHTML=`<h3>${esc(t('fng_h'))}<small>${esc(t('fng_crypto'))}</small></h3>
  <div class="ft"><b class="fv" style="color:${col(cur.v)}">${cur.v}</b><div><span class="fc">${esc(lab(cur.v))}</span><span class="fu">${esc(t('fng_upd',{d:dt}))}</span></div></div>
  <div class="fb" role="img" aria-label="${esc(t('fng_h')+': '+cur.v+' — '+lab(cur.v))}"><i style="left:${cur.v}%"></i></div><div class="fs"><span>0</span><span>50</span><span>100</span></div>
  <div class="fh">${at(ago(1),'fng_y')}${at(ago(7),'fng_w')}${at(ago(30),'fng_m')}</div>
  <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path d="M0,${y(50)}H${W}" stroke="var(--line)" stroke-dasharray="3 3" fill="none" vector-effect="non-scaling-stroke"/><path d="${line}" fill="none" stroke="var(--ink)" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>
  <p class="src">${esc(t('fng_30'))} · ${esc(t('fng_src'))} ${FNG.src==='alt'?'alternative.me':'CoinMarketCap'}</p>`}
renderFng();loadFng();setInterval(loadFng,30*60*1000);
symList('spot').catch(()=>{});
$('#undoBtn').onclick=()=>undo(false);$('#redoBtn').onclick=()=>undo(true);updUndo();
/* ---------- сумарні ліквідації (Coinalyze) внизу вкладки «Ліквідації» ---------- */
const LQS={d:null,err:null,t:0};
const lqU=v=>{const a=Math.abs(v);return '$'+(a>=1e9?(v/1e9).toFixed(2)+'B':a>=1e6?(v/1e6).toFixed(2)+'M':a>=1e3?(v/1e3).toFixed(1)+'K':Math.round(v))};
async function loadLiqStats(force){if(!force&&Date.now()-LQS.t<110000)return renderLiqStats();LQS.t=Date.now();
 try{const r=await fetch('/api/liqstats');const j=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(j.error||'x'),{code:j.error||'x'});LQS.d=j;LQS.err=null}catch(e){LQS.err=e.code||'x'}renderLiqStats()}
function renderLiqStats(){const el=$('#liqStats');if(!el)return;const d=LQS.d,U=TK.acct&&TK.acct.user;
 if(!d){el.hidden=!(LQS.err&&U&&U.super);if(!el.hidden)el.innerHTML=`<h3>${esc(t('lqs_h'))}</h3><p class="src">${esc(t(LQS.err==='not_configured'?'lqs_nokey':LQS.err==='bad_key'?'lqs_badkey':'lqs_err'))}</p>`;return}
 el.hidden=false;const bar=(l,s)=>{const tt=l+s||1;return `<div class="lb"><i style="width:${(l/tt*100).toFixed(1)}%"></i><i style="flex:1"></i></div>`};
 const card=k=>{const w=d.win[k];return `<div class="lc"><div class="h"><span>${k} ${esc(t('lqs_rekt'))}</span><b>${lqU(w.l+w.s)}</b></div><div class="r"><span>Long</span><span class="gl">${lqU(w.l)}</span></div><div class="r"><span>Short</span><span class="rs">${lqU(w.s)}</span></div>${bar(w.l,w.s)}</div>`};
 const w=d.win['24h'],tt=w.l+w.s||1,lp=w.l/tt*100;
 el.innerHTML=`<h3>${esc(t('lqs_h'))}<small>${esc(d.src==='coinglass'?t('lqs_scope_all'):t('lqs_scope',{n:d.n}))}</small></h3><div class="lg4">${['1h','4h','12h','24h'].map(card).join('')}</div>
  <div class="bd"><div class="h"><span><span class="gl">● Long</span> <b class="gl">${lp.toFixed(1)}%</b></span><span><span class="rs">● Short</span> <b class="rs">${(100-lp).toFixed(1)}%</b></span></div>${bar(w.l,w.s).replace('class="lb"','class="lb"')}
  <div class="tc">${d.coins.map(c=>`<span>${esc(c.c)} <b>${lqU(c.l+c.s)}</b></span>`).join('')}</div></div>
  ${d.ex?`<div class="tc"><span>${esc(t('lqs_exshare'))}: ${esc(d.ex.n)} <b>${d.ex.p}%</b></span></div>`:''}<p class="src">${esc(t(d.src==='coinglass'?'lqs_src_cg':'lqs_src'))}</p>`}
setInterval(()=>{if(S.sideTab==='liq'&&!document.hidden)loadLiqStats()},30000);
if(S.sideTab==='liq')setTimeout(()=>loadLiqStats(),500);
TK.app={openSym:(sym,mkt)=>{const c=cells[S.active];if(!c)return;c.cfg.sym=sym;c.cfg.mkt=mktOf(mkt||'spot');if(c.cfg.src==='dex')c.cfg.src='all';c.cfg.dex=null;save();c.load();try{renderWatch()}catch(e){}},redraw:()=>{cells.forEach(c=>c.draw());try{renderAlerts()}catch(e){}},get S(){return S},save,toast,t,applyLang,get LANG(){return LANG},dlgOpen,track,setLang:l=>setLang(l,'user'),consent,grant,deny,showCookie};
}

