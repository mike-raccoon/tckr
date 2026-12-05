/* TCKR terminal — основна логіка. Залежності: lightweight-charts 4.1.3, translations.js, analytics.js */
{
const LC=window.LightweightCharts;
const $=q=>document.querySelector(q),$$=q=>document.querySelectorAll(q);
const N=null;
const track=(e,p)=>{try{window.trackEvent&&window.trackEvent(e,p)}catch(_){}};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* ---------- мова ---------- */
const DICT=window.I18N||{en:{}};
let LANG='en';
const t=(k,v)=>{let s=(DICT[LANG]&&DICT[LANG][k])??(DICT.en[k])??k;if(v)for(const x in v)s=s.split('{'+x+'}').join(v[x]);return s};
const ls={get:k=>{try{return localStorage.getItem(k)}catch(e){return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}}};
function detectLang(){
  const q=new URLSearchParams(location.search).get('lang');if(q==='uk'||q==='en')return{lang:q,src:'url'};
  const saved=ls.get('tckr_lang');if(saved==='uk'||saved==='en')return{lang:saved,src:'saved'};
  const langs=[...(navigator.languages||[]),navigator.language||''].map(x=>String(x).toLowerCase());
  let tz='';try{tz=Intl.DateTimeFormat().resolvedOptions().timeZone||''}catch(e){}
  if(langs.some(x=>x==='uk'||x.startsWith('uk-'))||/^Europe\/(Kiev|Kyiv)$/.test(tz))return{lang:'uk',src:'auto'};
  return{lang:'en',src:'geo'};
}
function autoEvent(lang){if(ls.get('tckr_lang_auto')!==lang){ls.set('tckr_lang_auto',lang);track('language_change',{language:lang,detection_method:'auto'})}}
async function geoCountry(){
  try{const c=JSON.parse(ls.get('tckr_geo')||'null');if(c&&Date.now()-c.ts<7*864e5)return c.cc}catch(e){}
  const ac=new AbortController(),tm=setTimeout(()=>ac.abort(),1500);
  try{const r=await fetch('https://ipapi.co/country/',{signal:ac.signal});const cc=(await r.text()).trim().slice(0,2).toUpperCase();
    if(/^[A-Z]{2}$/.test(cc)){ls.set('tckr_geo',JSON.stringify({cc,ts:Date.now()}));return cc}}catch(e){}finally{clearTimeout(tm)}
  return null;
}

/* ---------- ринки Binance ---------- */
const MK={
  spot:{rest:['https://api.binance.com/api/v3','https://data-api.binance.vision/api/v3'],ws:['wss://stream.binance.com:9443/ws/','wss://data-stream.binance.vision/ws/'],tag:'SPOT'},
  futures:{rest:['https://fapi.binance.com/fapi/v1'],ws:['wss://fstream.binance.com/market/ws/','wss://fstream.binance.com/ws/'],tag:'PERP'}
};
const mktOf=x=>x==='futures'?'futures':'spot';
async function api(mkt,path){let err;for(const h of MK[mkt].rest){
  try{const r=await fetch(h+path);if(r.ok)return await r.json();err=new Error(r.status===400?t('err_symbol'):'HTTP '+r.status);if(r.status===400)break}catch(e){err=e}}throw err}
async function klines(mkt,sym,tf){const j=await api(mkt,`/klines?symbol=${encodeURIComponent(sym)}&interval=${tf}&limit=1000`);
  return j.map(k=>({t:k[0]/1000,o:+k[1],h:+k[2],l:+k[3],c:+k[4],v:+k[5]}))}
const dkey=(sym,mkt)=>mktOf(mkt)==='futures'?sym+'.P':sym; // ключ малюнків: спот — як раніше, ф'ючерси окремо
const symLabel=(sym,mkt)=>`${sym} (${MK[mktOf(mkt)].tag})`;

/* ---------- стан ---------- */
const TF={'1m':60,'5m':300,'15m':900,'1h':3600,'4h':14400,'1d':86400,'1w':604800};
const SYMS=['BTCUSDT','ETHUSDT','SOLUSDT','XRPUSDT','LTCUSDT','BNBUSDT','DOGEUSDT','EURUSDT'];
const OSC=['rsi','macd','stoch','atr','obv','none'],OSCN={rsi:'RSI',macd:'MACD',stoch:'Stoch RSI',atr:'ATR',obv:'OBV'};
const EC=['#f0b90b','#42a5f5','#ab47bc','#ff7043'];
const LIQ_L='0,200,83',LIQ_S='255,23,68'; // ліквідації лонгів — зелені, шортів — червоні
const TOOLN={h:'level',trend:'trend',fib:'fibonacci',frvp:'range_profile',measure:'ruler'},ALN={price:'price',rsiA:'rsi_above',rsiB:'rsi_below'};
const SPEC=[
 ['grp_trend'],['ema','ind_ema',[['p','p_periods','text']]],['ma','ind_ma',[['p','p_period']]],['st','ind_st',[['p','p_atr'],['m','p_mult']]],['ichi','ind_ichi',[]],
 ['grp_volat'],['bb','ind_bb',[['p','p_period'],['m','p_sigma']]],['kc','ind_kc',[['p','p_period'],['m','p_atrx']]],
 ['grp_volume'],['vol','ind_vol',[]],['vwap','ind_vwap',[]],['vp','ind_vp',[['n','p_rows']]],
 ['grp_liq'],['fvg','ind_fvg',[]],['liq','ind_liq',[['l','p_lev','text']]]];
const DEF={theme:'light',layout:1,tool:'cursor',side:true,magnet:false,fav:[],
 cells:[{sym:'BTCUSDT',mkt:'spot',tf:'1h',osc:'rsi'},{sym:'ETHUSDT',mkt:'spot',tf:'1h',osc:'macd'},{sym:'EURUSDT',mkt:'spot',tf:'4h',osc:'rsi'},{sym:'SOLUSDT',mkt:'futures',tf:'15m',osc:'stoch'}],
 ind:{ema:{on:true,p:'21,50'},ma:{on:true,p:200},st:{on:false,p:10,m:3},ichi:{on:false},bb:{on:false,p:20,m:2},kc:{on:false,p:20,m:2},vol:{on:true},vwap:{on:true},vp:{on:true,n:48},fvg:{on:true},liq:{on:true,l:'10,25,50,100'}},
 draw:{},alerts:[]};
let S=null;try{S=JSON.parse(localStorage.getItem('myterm1'))}catch(e){}
S=Object.assign(structuredClone(DEF),S||{});
for(const k in DEF.ind)S.ind[k]=Object.assign({},DEF.ind[k],(S.ind||{})[k]);
S.cells=DEF.cells.map((d,i)=>Object.assign({},d,(S.cells||[])[i]||{}));S.cells.forEach(c=>c.mkt=mktOf(c.mkt));
S.alerts.forEach(a=>a.mkt=mktOf(a.mkt));if(!Array.isArray(S.fav))S.fav=[];
if(!['cursor','h','trend','fib','frvp','alert','erase','measure'].includes(S.tool))S.tool='cursor';
const save=()=>{try{localStorage.setItem('myterm1',JSON.stringify(S))}catch(e){}};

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
function liqMap(b,levs){const lv=[],W={5:.5,10:1,20:.9,25:.9,50:.7,75:.55,100:.5,125:.4};
 for(let i=Math.max(0,b.length-500);i<b.length;i++){const x=b[i];
  for(const L of levs){const w=x.v*(W[L]||.6);lv.push({i,p:x.c*(1+1/L),w,s:true});lv.push({i,p:x.c*(1-1/L),w,s:false})}}
 for(const z of lv){z.e=null;for(let j=z.i+1;j<b.length;j++)if(z.s?b[j].h>=z.p:b[j].l<=z.p){z.e=j;break}}
 const ws=lv.map(z=>z.w).sort((a,c)=>a-c);return{lv,max:ws[Math.floor(ws.length*.97)]||1}}
function profile(b,i0,i1,bins){let lo=Infinity,hi=-Infinity;for(let i=i0;i<=i1;i++){lo=Math.min(lo,b[i].l);hi=Math.max(hi,b[i].h)}
 const st=(hi-lo)/bins||1,v=Array(bins).fill(0),up=Array(bins).fill(0);
 for(let i=i0;i<=i1;i++){const x=b[i],a=Math.min(bins-1,Math.floor((x.l-lo)/st)),z=Math.min(bins-1,Math.floor((x.h-lo)/st)),per=x.v/(z-a+1);
  for(let k=a;k<=z;k++){v[k]+=per;if(x.c>=x.o)up[k]+=per}}
 let poc=0;v.forEach((x,k)=>{if(x>v[poc])poc=k});const tot=v.reduce((s,x)=>s+x,0);let a=poc,z=poc,acc=v[poc];
 while(acc<tot*.7&&(a>0||z<bins-1)){const d=a>0?v[a-1]:-1,u=z<bins-1?v[z+1]:-1;if(u>=d){z++;acc+=u}else{a--;acc+=d}}
 return{lo,st,v,up,poc,va:[a,z],max:v[poc]||1}}

const ser=(t,a)=>t.map((time,i)=>a[i]==null||!isFinite(a[i])?{time}:{time,value:a[i]});
const prec=p=>p>=10?2:p>=1?4:p>=.01?5:7;
const fmtNum=(v,d)=>{const a=Math.abs(v);return a>=1e9?(v/1e9).toFixed(2)+'B':a>=1e6?(v/1e6).toFixed(2)+'M':a>=1e3?(v/1e3).toFixed(1)+'K':v.toFixed(d)};
function fmtDur(sec){const w=Math.floor(sec/604800),d=Math.floor(sec%604800/86400),h=Math.floor(sec%86400/3600),m=Math.floor(sec%3600/60);
  const p=[];if(w)p.push(w+t('u_w'));if(d)p.push(d+t('u_d'));if(h&&!w)p.push(h+t('u_h'));if(m&&!w&&!d)p.push(m+t('u_m'));return p.join(' ')||'0'+t('u_m')}

const TH={light:{bg:'#ffffff',txt:'#6b6b66',grid:'#f1f1ed',bd:'#e2e2dc',ma:'#111111',lvl:'#c8c8c2'},dark:{bg:'#111111',txt:'#8a8a85',grid:'#1c1c1c',bd:'#2a2a2a',ma:'#f4f4f0',lvl:'#3a3a3a'}};
const th=()=>TH[S.theme]||TH.light;
const look=()=>{const c=th();return{layout:{background:{type:'solid',color:c.bg},textColor:c.txt},grid:{vertLines:{color:c.grid},horzLines:{color:c.grid}},rightPriceScale:{borderColor:c.bd},timeScale:{borderColor:c.bd},localization:{locale:LANG==='uk'?'uk-UA':'en-US'}}};
const base=()=>{const o=look();o.autoSize=true;o.layout.fontSize=11;o.layout.fontFamily="Inter,'Helvetica Neue',Arial,sans-serif";o.rightPriceScale.minimumWidth=78;
 Object.assign(o.timeScale,{timeVisible:true,secondsVisible:false,rightOffset:10});o.crosshair={mode:0};return o};
const LO={lineWidth:1,priceLineVisible:false,lastValueVisible:false,crosshairMarkerVisible:false};
const FONT="11px Inter,'Helvetica Neue',Arial,sans-serif";

let cells=[],SEL=null,HOV=null,SHIFT=false;

/* ---------- графік ---------- */
class Cell{
 constructor(idx){this.idx=idx;this.cfg=S.cells[idx];this.b=[];this.lines={};this.subs={};this.pr=2;this.wsi=0;
  const el=this.el=document.createElement('div');el.className='cell';
  el.innerHTML=`<div class="ch"><button class="symb" type="button"><b></b><small></small></button>`+
   `<div class="seg mk" role="group"><button type="button" data-m="spot"></button><button type="button" data-m="futures"></button></div>`+
   `<div class="tfs">${Object.keys(TF).map(x=>`<button type="button" data-tf="${x}">${x}</button>`).join('')}</div>`+
   `<select class="osc"></select><span class="leg"></span></div>`+
   `<div class="main"><canvas class="ov"></canvas><button class="rt" type="button" hidden>→</button><div class="msg"></div></div><div class="sub"></div>`;
  const q=s=>el.querySelector(s);
  this.main=q('.main');this.cv=q('.ov');this.subEl=q('.sub');this.leg=q('.leg');this.msgEl=q('.msg');this.rtBtn=q('.rt');this.symBtn=q('.symb');this.oscSel=q('.osc');
  this.symBtn.onclick=()=>openSearch(this);
  el.querySelectorAll('.mk button').forEach(bt=>bt.onclick=()=>{const m=bt.dataset.m;if(m===this.cfg.mkt)return;this.cfg.mkt=m;save();
    track('select_symbol',{symbol:this.cfg.sym,market_type:m});this.load()});
  el.querySelectorAll('.tfs button').forEach(bt=>bt.onclick=()=>{this.cfg.tf=bt.dataset.tf;save();this.load()});
  this.oscSel.onchange=()=>{this.cfg.osc=this.oscSel.value;save();this.resetSub();this.compute()};
  this.rtBtn.onclick=e=>{e.stopPropagation();this.toLatest()};
  this.ch=LC.createChart(this.main,base());
  this.cs=this.ch.addCandlestickSeries({upColor:'#26a69a',downColor:'#ef5350',borderVisible:false,wickUpColor:'#26a69a',wickDownColor:'#ef5350'});
  this.vs=this.ch.addHistogramSeries({priceScaleId:'vol',priceFormat:{type:'volume'},lastValueVisible:false,priceLineVisible:false});
  this.ch.priceScale('vol').applyOptions({scaleMargins:{top:.84,bottom:0}});
  this.sc=LC.createChart(this.subEl,base());
  let lock=false;
  const sync=(a,b)=>a.timeScale().subscribeVisibleLogicalRangeChange(r=>{if(lock||!r)return;lock=true;b.timeScale().setVisibleLogicalRange(r);lock=false});
  sync(this.ch,this.sc);sync(this.sc,this.ch);
  this.ch.timeScale().subscribeVisibleLogicalRangeChange(()=>{this.draw();this.updRt()});
  this.ch.subscribeCrosshairMove(p=>{this.hover=p.point||null;if(p.point)HOV=this;
   if(S.tool==='cursor'&&this.b.length){const c=p.point&&(this.hit(p.point)||(this.badge&&Math.hypot(p.point.x-this.badge.x,p.point.y-this.badge.y)<13))?'pointer':'';if(c!==this.cur){this.cur=c;this.main.querySelectorAll('canvas').forEach(x=>x.style.cursor=c)}}
   this.legend(p.time?p.seriesData.get(this.cs):null);if(this.pending)this.draw()});
  this.main.addEventListener('mouseleave',()=>{this.hover=null;if(this.pending)this.draw()});
  this.main.addEventListener('click',e=>{if(Date.now()-(this.measEnd||0)<350)return;const r=this.main.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;if(x<r.width-this.ch.priceScale('right').width())this.click({x,y})});
  /* лінійка: прозорий шар .ov перехоплює мишу, коли затиснуто Shift або вибрано інструмент */
  this.cv.addEventListener('pointerdown',e=>{if(!(SHIFT||S.tool==='measure')||!this.b.length)return;e.preventDefault();
   const r=this.main.getBoundingClientRect(),P=this.rawPt({x:e.clientX-r.left,y:e.clientY-r.top});if(P.p==null)return;
   this.meas={a:P,b:P,live:true};this.cv.setPointerCapture(e.pointerId);track('use_drawing_tool',{tool_name:'ruler'})});
  this.cv.addEventListener('pointermove',e=>{if(!this.meas||!this.meas.live)return;const r=this.main.getBoundingClientRect(),P=this.rawPt({x:e.clientX-r.left,y:e.clientY-r.top});if(P.p!=null){this.meas.b=P;this.draw()}});
  const endM=()=>{if(this.meas&&this.meas.live){this.meas.live=false;{const m=this.meas,dx=Math.abs((this.X(this.idxOf(m.a.t))??0)-(this.X(this.idxOf(m.b.t))??0)),dy=Math.abs((this.Y(m.a.p)??0)-(this.Y(m.b.p)??0));if(dx<4&&dy<4)this.meas=null}this.measEnd=Date.now();if(S.tool==='measure')setTool('cursor');updMeasureLayer();this.draw()}};
  this.cv.addEventListener('pointerup',endM);this.cv.addEventListener('pointercancel',endM);
  this.ro=new ResizeObserver(()=>{this.draw();this.updRt()});this.ro.observe(this.main);
  this.relabel();this.load();
 }
 get key(){return dkey(this.cfg.sym,this.cfg.mkt)}
 relabel(){this.symBtn.querySelector('b').textContent=this.cfg.sym;this.symBtn.querySelector('small').textContent=MK[this.cfg.mkt].tag;this.symBtn.title=t('sym_btn_title');
  const mk=this.el.querySelector('.mk');mk.setAttribute('aria-label',t('mkt_aria'));mk.querySelectorAll('button').forEach(b=>{b.textContent=t('mkt_'+b.dataset.m);b.classList.toggle('on',b.dataset.m===this.cfg.mkt)});
  this.oscSel.setAttribute('aria-label',t('osc_aria'));this.oscSel.innerHTML=OSC.map(k=>`<option value="${k}">${esc(OSCN[k]||t('osc_none'))}</option>`).join('');this.oscSel.value=this.cfg.osc;
  this.rtBtn.title=t('rt_btn');this.rtBtn.setAttribute('aria-label',t('rt_btn'));
  const o=look();this.ch.applyOptions({localization:o.localization});this.sc.applyOptions({localization:o.localization});
  if(this.msgEl.dataset.k)this.msg(this.msgEl.dataset.k,JSON.parse(this.msgEl.dataset.v||'null'));this.legend(null);this.draw()}
 msg(k,v){this.msgEl.dataset.k=k||'';this.msgEl.dataset.v=v?JSON.stringify(v):'';this.msgEl.textContent=k?t(k,v):'';this.msgEl.style.display=k?'grid':'none'}
 async load(){this.stop();const{sym,tf,mkt}=this.cfg;this.relabel();this.el.querySelectorAll('.tfs button').forEach(x=>x.classList.toggle('on',x.dataset.tf===tf));
  this.b=[];this.pending=null;this.meas=null;this.wsi=0;this.msg('loading',{sym:symLabel(sym,mkt)});const tok=this.tok={};
  try{const b=await klines(mkt,sym,tf);if(tok!==this.tok)return;if(!b.length)throw new Error(t('no_data'));this.b=b;
   this.pr=prec(b[b.length-1].c);this.cs.applyOptions({priceFormat:{type:'price',precision:this.pr,minMove:10**-this.pr}});
   this.cs.setData(b.map(x=>({time:x.t,open:x.o,high:x.h,low:x.l,close:x.c})));this.vs.setData(b.map(this.vb));
   this.compute();const n=b.length;this.ch.timeScale().setVisibleLogicalRange({from:n-160,to:n+10});this.msg('');this.legend(null);this.ws()}
  catch(e){if(tok===this.tok){this.cs.setData([]);this.vs.setData([]);this.resetSub();for(const k in this.lines)this.ch.removeSeries(this.lines[k]);this.lines={};this.draw();this.msg('load_fail',{sym:symLabel(sym,mkt),err:e.message})}}}
 vb=x=>({time:x.t,value:x.v,color:x.c>=x.o?'rgba(38,166,154,.35)':'rgba(239,83,80,.35)'});
 ws(){const{sym,tf,mkt}=this.cfg,bases=MK[mkt].ws,url=bases[this.wsi%bases.length]+`${sym.toLowerCase()}@kline_${tf}`;
  const s=new WebSocket(url);this.sock=s;let got=false;
  const dead=setTimeout(()=>{if(!got&&this.sock===s){this.wsi++;s.close()}},8000); // немає даних — пробуємо запасну адресу
  s.onmessage=e=>{got=true;let k;try{k=JSON.parse(e.data).k}catch(_){return}if(!k)return;const x={t:k.t/1000,o:+k.o,h:+k.h,l:+k.l,c:+k.c,v:+k.v},b=this.b,last=b[b.length-1];
   if(!last||x.t<last.t)return;const prev=last.c;if(x.t===last.t)b[b.length-1]=x;else b.push(x);
   this.cs.update({time:x.t,open:x.o,high:x.h,low:x.l,close:x.c});this.vs.update(this.vb(x));checkAlerts(this,prev,x.c);
   if(!this.pend)this.pend=setTimeout(()=>{this.pend=0;this.compute()},900)};
  s.onclose=()=>{clearTimeout(dead);if(this.sock===s){if(!got)this.wsi++;this.retry=setTimeout(()=>this.ws(),got?3000:500)}}}
 stop(){clearTimeout(this.retry);clearTimeout(this.pend);this.pend=0;if(this.sock){const s=this.sock;this.sock=null;try{s.close()}catch(e){}}}
 retheme(){const o=look();this.ch.applyOptions(o);this.sc.applyOptions(o);for(const k in this.lines)this.ch.removeSeries(this.lines[k]);this.lines={};this.resetSub();this.compute();this.draw()}
 destroy(){this.stop();this.tok={};this.ro.disconnect();this.ch.remove();this.sc.remove();this.el.remove();if(HOV===this)HOV=null}
 resetSub(){for(const k in this.subs)this.sc.removeSeries(this.subs[k]);this.subs={}}
 toLatest(){const ts=this.ch.timeScale(),r=ts.getVisibleLogicalRange(),n=this.b.length;if(!r||!n)return;const w=r.to-r.from,f0=r.from,f1=n+9-w,t0=performance.now(),D=matchMedia('(prefers-reduced-motion: reduce)').matches?0:350;
  const step=now=>{const k=D?1:Math.min(1,(now-t0)/D),e=1-(1-k)**3,f=f0+(f1-f0)*e;ts.setVisibleLogicalRange({from:f,to:f+w});if(k<1)requestAnimationFrame(step)};requestAnimationFrame(step)}
 updRt(){const r=this.ch.timeScale().getVisibleLogicalRange(),n=this.b.length,show=!!(r&&n&&r.to<n-3);this.rtBtn.hidden=!show;
  if(show){this.rtBtn.style.right=(this.ch.priceScale('right').width()+10)+'px';this.rtBtn.style.bottom=(this.cfg.osc==='none'?this.ch.timeScale().height()+10:10)+'px'}}
 compute(){const b=this.b;if(!b.length)return;const t=b.map(x=>x.t),c=b.map(x=>x.c),I=S.ind,used=new Set();
  const L=(key,arr,opt)=>{used.add(key);let s=this.lines[key];if(!s)s=this.lines[key]=this.ch.addLineSeries({...LO,...opt});s.setData(ser(t,arr))};
  if(I.ema.on)String(I.ema.p).split(',').map(Number).filter(x=>x>0).slice(0,4).forEach((p,k)=>L('ema'+k,ema(c,p),{color:EC[k],title:''}));
  if(I.ma.on)L('ma',sma(c,+I.ma.p||200),{color:th().ma,lineWidth:2});
  if(I.st.on){const s=supertrend(b,+I.st.p||10,+I.st.m||3);L('stu',s.up,{color:'#26a69a',lineWidth:2});L('std',s.dn,{color:'#ef5350',lineWidth:2})}
  this.cloud=null;if(I.ichi.on){const s=ichi(b);L('it',s.t,{color:'#42a5f5'});L('ik',s.k,{color:'#ef5350'});L('ia',s.a,{color:'rgba(38,166,154,.7)'});L('ib',s.s,{color:'rgba(239,83,80,.7)'});this.cloud=s}
  const band=(key,mid,dev,col)=>{L(key+'m',mid,{color:col,lineStyle:2});L(key+'u',mid.map((x,i)=>x==null||dev[i]==null?N:x+dev[i]),{color:col});L(key+'l',mid.map((x,i)=>x==null||dev[i]==null?N:x-dev[i]),{color:col})};
  if(I.bb.on){const p=+I.bb.p||20,m=sma(c,p),d=stdev(c,p,m);band('bb',m,d.map(x=>x==null?N:x*(+I.bb.m||2)),'rgba(66,165,245,.8)')}
  if(I.kc.on){const p=+I.kc.p||20,a=atr(b,10);band('kc',ema(c,p),a.map(x=>x==null?N:x*(+I.kc.m||2)),'rgba(171,71,188,.8)')}
  if(I.vwap.on&&TF[this.cfg.tf]<86400)L('vwap',vwap(b),{color:'#ff9800',lineWidth:2});
  for(const k in this.lines)if(!used.has(k)){this.ch.removeSeries(this.lines[k]);delete this.lines[k]}
  this.vs.applyOptions({visible:!!I.vol.on});
  const a14=atr(b,14);this.fvg=I.fvg.on?fvgs(b,a14):null;
  const levs=String(I.liq.l).split(',').map(Number).filter(x=>x>1&&x<=200);this.liq=I.liq.on&&levs.length?liqMap(b,levs):null;
  const r=rsi(c,14);this.lastRsi=r[r.length-1];
  this.subChart(t,c,b,r);this.draw();this.updRt();this.legend(null)}
 subChart(t,c,b,r){const o=this.cfg.osc;this.el.classList.toggle('nosub',o==='none');this.ch.timeScale().applyOptions({visible:o==='none'});
  if(o==='none'){this.resetSub();return}
  const SL=(key,data,opt,lv,hist)=>{let s=this.subs[key];if(!s){s=this.subs[key]=hist?this.sc.addHistogramSeries({...LO,...opt}):this.sc.addLineSeries({...LO,lastValueVisible:true,...opt});
   (lv||[]).forEach(p=>s.createPriceLine({price:p,color:th().lvl,lineStyle:2,lineWidth:1,axisLabelVisible:false}))}s.setData(data)};
  if(o==='rsi')SL('rsi',ser(t,r),{color:'#ab47bc'},[70,50,30]);
  if(o==='macd'){const m=macd(c);SL('h',t.map((time,i)=>m.h[i]==null?{time}:{time,value:m.h[i],color:m.h[i]>=0?'rgba(38,166,154,.6)':'rgba(239,83,80,.6)'}),{},[0],true);SL('m',ser(t,m.m),{color:'#42a5f5'});SL('s',ser(t,m.s),{color:'#ff9800'})}
  if(o==='stoch'){const s=stochRsi(c);SL('k',ser(t,s.K),{color:'#42a5f5'},[80,20]);SL('d',ser(t,s.D),{color:'#ff9800'})}
  if(o==='atr')SL('atr',ser(t,atr(b,14)),{color:'#ef5350'});
  if(o==='obv')SL('obv',ser(t,obv(b)),{color:'#26a69a',priceFormat:{type:'volume'}})}
 legend(d){const b=this.b;if(!b.length){this.leg.textContent='';return}
  const x=d&&d.open!=null?{o:d.open,h:d.high,l:d.low,c:d.close}:b[b.length-1],f=v=>v.toFixed(this.pr),ch=(x.c-x.o)/x.o*100;
  this.leg.innerHTML=`O <i>${f(x.o)}</i> H <i>${f(x.h)}</i> L <i>${f(x.l)}</i> C <i style="color:${ch>=0?'var(--up)':'var(--dn)'}">${f(x.c)} (${ch>=0?'+':''}${ch.toFixed(2)}%)</i>`}
 /* координати */
 idxOf(t){const b=this.b,n=b.length,s=TF[this.cfg.tf];if(t>=b[n-1].t)return n-1+(t-b[n-1].t)/s;if(t<=b[0].t)return(t-b[0].t)/s;
  let lo=0,hi=n-1;while(hi-lo>1){const m=(lo+hi)>>1;if(b[m].t<=t)lo=m;else hi=m}return lo+(t-b[lo].t)/(b[hi].t-b[lo].t)}
 timeOf(i){const b=this.b,n=b.length,s=TF[this.cfg.tf];if(i>=n-1)return b[n-1].t+(i-n+1)*s;if(i<=0)return b[0].t+i*s;const f=Math.floor(i);return b[f].t+(i-f)*(b[f+1].t-b[f].t)}
 X(i){return this.ch.timeScale().logicalToCoordinate(i)}
 Y(p){return this.cs.priceToCoordinate(p)}
 rawPt(p){return{t:this.timeOf(this.ch.timeScale().coordinateToLogical(p.x)),p:this.cs.coordinateToPrice(p.y)}}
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
  if(tool==='alert'){const P=this.rawPt(p);if(P.p==null)return;addAlert(this.cfg.sym,this.cfg.mkt,'price',+P.p.toFixed(this.pr),this.cfg.tf);done();return}
  const P=this.pt(p);if(P.p==null)return;
  if(tool==='h'){D.push({type:'h',p:P.p});done()}
  else if(!this.pending)this.pending={type:tool,a:P};
  else{D.push({...this.pending,b:P});this.pending=null;done()}
  save();redraw(key)}
 hit(p){const key=this.key,D=S.draw[key]||[];let best=null,bd=9;
  const seg=(x1,y1,x2,y2)=>{const dx=x2-x1,dy=y2-y1,l=dx*dx+dy*dy||1,u=Math.max(0,Math.min(1,((p.x-x1)*dx+(p.y-y1)*dy)/l));return Math.hypot(p.x-x1-u*dx,p.y-y1-u*dy)};
  D.forEach(d=>{let dist=99;if(d.type==='h')dist=Math.abs(this.Y(d.p)-p.y);else{const x1=this.X(this.idxOf(d.a.t)),x2=this.X(this.idxOf(d.b.t)),y1=this.Y(d.a.p),y2=this.Y(d.b.p);
    if(d.type==='trend')dist=seg(x1,y1,x2,y2);else if(p.x>=Math.min(x1,x2)-5&&(d.type==='fib'||p.x<=Math.max(x1,x2)+5))dist=d.type==='fib'&&(p.y<Math.min(y1,y2)-5||p.y>Math.max(y1,y2)+5)?99:0}
   if(dist<bd){bd=dist;best={kind:'d',obj:d}}});
  this.myAlerts().forEach(a=>{if(a.kind==='price'&&!a.fired){const d=Math.abs(this.Y(a.v)-p.y);if(d<bd){bd=d;best={kind:'a',obj:a}}}});
  return best}
 myAlerts(){return S.alerts.filter(a=>a.sym===this.cfg.sym&&a.mkt===this.cfg.mkt)}
 /* малювання на полотні */
 draw(){const cv=this.cv,w=this.main.clientWidth,h=this.main.clientHeight,dpr=window.devicePixelRatio||1;
  if(cv.width!==Math.round(w*dpr)||cv.height!==Math.round(h*dpr)){cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr);cv.style.width=w+'px';cv.style.height=h+'px'}
  const g=cv.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h);const b=this.b,n=b.length,r=this.ch.timeScale().getVisibleLogicalRange();if(!n||!r)return;
  const W=w-this.ch.priceScale('right').width(),H=h-(this.cfg.osc==='none'?this.ch.timeScale().height():0),X=i=>this.X(i)??-1e4,Y=p=>this.Y(p),f=v=>v.toFixed(this.pr);
  g.save();g.beginPath();g.rect(0,0,W,H);g.clip();g.font=FONT;
  if(this.liq){const CW=4,RH=3,cols=Math.ceil(W/CW),rows=Math.ceil(H/RH),gs=[new Float32Array(rows*(cols+1)),new Float32Array(rows*(cols+1))],side=[new Float32Array(rows),new Float32Array(rows)];
   for(const z of this.liq.lv){if(z.e!=null&&z.e<r.from)continue;const y=Y(z.p);if(y==null||y<0||y>=H)continue;const c1=Math.max(0,Math.floor(X(z.i)/CW)),c2=z.e==null?cols:Math.min(cols,Math.floor(X(z.e)/CW));if(c2<=c1)continue;
    const row=Math.floor(y/RH),G=gs[z.s?0:1];G[row*(cols+1)+c1]+=z.w;G[row*(cols+1)+c2]-=z.w;if(z.e==null)side[z.s?0:1][row]+=z.w}
   for(const G of gs)for(let rr=0;rr<rows;rr++){let a=0;for(let c=0;c<=cols;c++){a+=G[rr*(cols+1)+c];G[rr*(cols+1)+c]=a}}
   const vals=[];for(const G of gs)for(let i=0;i<G.length;i+=7)if(G[i]>0)vals.push(G[i]);vals.sort((a,c)=>a-c);const mx=vals[Math.floor(vals.length*.985)]||1;
   gs.forEach((G,s)=>{const col=s?LIQ_L:LIQ_S;for(let rr=0;rr<rows;rr++)for(let c=0;c<cols;c++){const q=G[rr*(cols+1)+c]/mx;if(q<.18)continue;g.fillStyle=`rgba(${col},${Math.min(.7,.08+q**1.4*.6).toFixed(3)})`;g.fillRect(c*CW,rr*RH,CW,RH)}});
   const sm=Math.max(...side[0],...side[1])||1;for(let rr=0;rr<rows;rr++){const a=side[0][rr]/sm*64,c=side[1][rr]/sm*64;if(a+c<.5)continue;g.fillStyle=`rgba(${LIQ_S},.9)`;g.fillRect(W-a,rr*RH,a,RH-.5);g.fillStyle=`rgba(${LIQ_L},.9)`;g.fillRect(W-a-c,rr*RH,c,RH-.5)}}
  if(this.cloud){const{a,s}=this.cloud;for(let i=Math.max(1,Math.floor(r.from));i<=Math.min(n-1,Math.ceil(r.to));i++){if(a[i]==null||s[i]==null||a[i-1]==null||s[i-1]==null)continue;
    g.fillStyle=a[i]>=s[i]?'rgba(38,166,154,.13)':'rgba(239,83,80,.13)';g.beginPath();g.moveTo(X(i-1),Y(a[i-1]));g.lineTo(X(i),Y(a[i]));g.lineTo(X(i),Y(s[i]));g.lineTo(X(i-1),Y(s[i-1]));g.fill()}}
  if(this.fvg)for(const z of this.fvg){if(z.e!=null&&z.e<r.from)continue;const x1=X(z.i),x2=z.e==null?W:X(z.e),y1=Y(z.top),y2=Y(z.bot);if(y1==null||y2==null)continue;
   const open=z.e==null;g.fillStyle=z.bull?`rgba(38,166,154,${open?.22:.09})`:`rgba(239,83,80,${open?.22:.09})`;g.fillRect(x1,y1,x2-x1,y2-y1);
   if(open){g.strokeStyle=z.bull?'rgba(38,166,154,.6)':'rgba(239,83,80,.6)';g.strokeRect(x1+.5,y1+.5,x2-x1,y2-y1)}}
  const prof=(P,x0,len,dir,x2)=>{for(let k=0;k<P.v.length;k++){const ya=Y(P.lo+(k+1)*P.st),yb=Y(P.lo+k*P.st);if(ya==null||yb==null)continue;const hh=Math.max(1,yb-ya-1),L=P.v[k]/P.max*len,U=P.up[k]/P.max*len,va=k>=P.va[0]&&k<=P.va[1];
    g.fillStyle=`rgba(41,98,255,${va?.45:.2})`;g.fillRect(dir<0?x0-U:x0,ya,U,hh);g.fillStyle=`rgba(255,152,0,${va?.45:.2})`;g.fillRect(dir<0?x0-L:x0+U,ya,L-U,hh)}
   const yp=Y(P.lo+(P.poc+.5)*P.st);if(yp!=null){g.strokeStyle='#f0b90b';g.setLineDash([4,3]);g.beginPath();g.moveTo(x2??(dir<0?0:x0),yp);g.lineTo(dir<0?x0:x0+len*1.6,yp);g.stroke();g.setLineDash([])}};
  if(S.ind.vp.on){const i0=Math.max(0,Math.floor(r.from)),i1=Math.min(n-1,Math.ceil(r.to));if(i1>i0)prof(profile(b,i0,i1,Math.max(10,Math.min(150,+S.ind.vp.n||48))),W-(this.liq?72:0),W*.2,-1)}
  const items=[...(S.draw[this.key]||[])];if(this.pending&&this.hover)items.push({...this.pending,b:this.pt(this.hover),pv:1});
  const label=(txt,x,y,col)=>{const tw=g.measureText(txt).width+8;g.fillStyle=col;g.fillRect(x-tw,y-8,tw,16);g.fillStyle='#111';g.fillText(txt,x-tw+4,y+4)};
  for(const d of items){g.globalAlpha=d.pv?.7:1;g.lineWidth=1.5;
   if(d.type==='h'){const y=Y(d.p);if(y==null)continue;g.strokeStyle='#42a5f5';g.beginPath();g.moveTo(0,y);g.lineTo(W,y);g.stroke();label(f(d.p),W-4,y,'#42a5f5');continue}
   if(d.b.p==null)continue;const ia=this.idxOf(d.a.t),ib=this.idxOf(d.b.t),x1=X(ia),x2=X(ib),y1=Y(d.a.p),y2=Y(d.b.p);if(y1==null||y2==null)continue;
   if(d.type==='trend'){g.strokeStyle='#f0b90b';g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke()}
   if(d.type==='fib'){const F=[[0,'#9e9e9e'],[.236,'#ef5350'],[.382,'#ff9800'],[.5,'#4caf50'],[.618,'#26a69a'],[.786,'#42a5f5'],[1,'#9e9e9e']],xs=Math.min(x1,x2);
    F.forEach(([lv,col],k)=>{const p=d.b.p+(d.a.p-d.b.p)*lv,y=Y(p);if(y==null)return;if(k){const yp=Y(d.b.p+(d.a.p-d.b.p)*F[k-1][0]);g.fillStyle=col;g.globalAlpha=.07;g.fillRect(xs,yp,W-xs,y-yp);g.globalAlpha=d.pv?.7:1}
     g.strokeStyle=col;g.beginPath();g.moveTo(xs,y);g.lineTo(W,y);g.stroke();g.fillStyle=col;g.fillText(`${lv} (${f(p)})`,xs+4,y-3)})}
   if(d.type==='frvp'){const a=Math.max(0,Math.round(Math.min(ia,ib))),z=Math.min(n-1,Math.round(Math.max(ia,ib)));if(z-a<2)continue;
    const P=profile(b,a,z,40),xa=X(a),xb=X(z),yt=Y(P.lo+40*P.st),yb=Y(P.lo);g.strokeStyle='rgba(66,165,245,.6)';g.setLineDash([3,3]);g.strokeRect(xa,yt,xb-xa,yb-yt);g.setLineDash([]);
    prof(P,xa,(xb-xa)*.4,1);g.fillStyle='#42a5f5';g.fillText('POC '+f(P.lo+(P.poc+.5)*P.st),xa+4,yt-4)}}
  g.globalAlpha=1;
  if(S.magnet&&this.hover&&['h','trend','fib','frvp'].includes(S.tool)){const P=this.pt(this.hover),y=Y(P.p),x=X(this.idxOf(P.t));if(y!=null){g.strokeStyle=th().ma;g.lineWidth=1.5;g.beginPath();g.arc(x,y,5,0,7);g.stroke()}}
  const aw=t('alert_line');
  for(const a of this.myAlerts()){if(a.kind!=='price'||a.fired)continue;const y=Y(a.v);if(y==null)continue;g.strokeStyle='#ff9800';g.lineWidth=1.5;g.setLineDash([6,4]);g.beginPath();g.moveTo(0,y);g.lineTo(W,y);g.stroke();g.setLineDash([]);label(aw+' '+f(a.v),W-4,y,'#ff9800')}
  if(this.liq){const t1=t('liq_long'),t2=t('liq_short'),w1=g.measureText(t1).width,w2=g.measureText(t2).width,bw=w1+w2+56;g.fillStyle=th().bg;g.globalAlpha=.85;g.fillRect(6,6,bw,20);g.globalAlpha=1;
   g.fillStyle=`rgb(${LIQ_L})`;g.fillRect(12,12,8,8);g.fillStyle=th().txt;g.fillText(t1,24,20);g.fillStyle=`rgb(${LIQ_S})`;g.fillRect(34+w1,12,8,8);g.fillStyle=th().txt;g.fillText(t2,46+w1,20)}
  if(this.meas){const m=this.meas,x1=X(this.idxOf(m.a.t)),x2=X(this.idxOf(m.b.t)),y1=Y(m.a.p),y2=Y(m.b.p);
   if(y1!=null&&y2!=null){const up=m.b.p>=m.a.p,col=up?'41,98,255':'242,54,69',dp=m.b.p-m.a.p,pc=dp/m.a.p*100,bars=Math.round(this.idxOf(m.b.t)-this.idxOf(m.a.t)),sec=Math.abs(m.b.t-m.a.t);
    g.fillStyle=`rgba(${col},.14)`;g.fillRect(Math.min(x1,x2),Math.min(y1,y2),Math.abs(x2-x1),Math.abs(y2-y1));g.strokeStyle=`rgba(${col},.8)`;g.lineWidth=1;
    g.beginPath();g.moveTo((x1+x2)/2,y1);g.lineTo((x1+x2)/2,y2);g.moveTo(x1,(y1+y2)/2);g.lineTo(x2,(y1+y2)/2);g.stroke();
    const l1=`${dp>=0?'+':''}${f(dp)} (${pc>=0?'+':''}${pc.toFixed(2)}%)`,l2=`${bars} ${t('bars')}, ${fmtDur(sec)}`,bw=Math.max(g.measureText(l1).width,g.measureText(l2).width)+16;
    let bx=(x1+x2)/2-bw/2,by=up?Math.min(y1,y2)-44:Math.max(y1,y2)+6;bx=Math.max(4,Math.min(W-bw-4,bx));by=Math.max(4,Math.min(H-42,by));
    g.fillStyle=`rgb(${col})`;g.beginPath();g.roundRect?g.roundRect(bx,by,bw,38,6):g.rect(bx,by,bw,38);g.fill();g.fillStyle='#fff';g.fillText(l1,bx+8,by+15);g.fillText(l2,bx+8,by+31)}}
  this.badge=null;
  if(SEL&&SEL.key===this.key){const o=SEL.obj,hd=(x,y)=>{g.fillStyle='#fff';g.strokeStyle='#2962ff';g.lineWidth=2;g.fillRect(x-4,y-4,8,8);g.strokeRect(x-4,y-4,8,8)};let bx=null,by=null;
   g.lineWidth=3;g.strokeStyle='rgba(41,98,255,.45)';
   if(SEL.kind==='a'||o.type==='h'){const v=SEL.kind==='a'?o.v:o.p,y=Y(v);if(y!=null){g.beginPath();g.moveTo(0,y);g.lineTo(W,y);g.stroke();bx=W-g.measureText((SEL.kind==='a'?aw+' ':'')+f(v)).width-26;by=y;hd(W/2,y)}}
   else if(o.b){const x1=X(this.idxOf(o.a.t)),x2=X(this.idxOf(o.b.t)),y1=Y(o.a.p),y2=Y(o.b.p);if(y1!=null&&y2!=null){
    if(o.type==='trend'){g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke();bx=(x1+x2)/2;by=(y1+y2)/2-16}
    else{g.strokeRect(Math.min(x1,x2),Math.min(y1,y2),Math.abs(x2-x1),Math.abs(y2-y1));bx=Math.min(x1,x2)+12;by=Math.min(y1,y2)-14}
    hd(x1,y1);hd(x2,y2)}}
   if(bx!=null){bx=Math.max(12,Math.min(W-12,bx));by=Math.max(12,Math.min(H-12,by));g.fillStyle='#f23645';g.beginPath();g.arc(bx,by,10,0,7);g.fill();g.strokeStyle='#fff';g.lineWidth=2;g.beginPath();g.moveTo(bx-4,by-4);g.lineTo(bx+4,by+4);g.moveTo(bx+4,by-4);g.lineTo(bx-4,by+4);g.stroke();this.badge={x:bx,y:by}}}
  g.restore()}
}

/* ---------- макет, інструменти, виділення ---------- */
function hintText(){return SEL?t('hint_selected'):t('hint_'+S.tool)}
function select(s){SEL=s;$('#hint').textContent=hintText();redraw()}
function delItem(s){if(!s)return;if(s.kind==='d'){const D=S.draw[s.key]||[],i=D.indexOf(s.obj);if(i>=0)D.splice(i,1)}else{S.alerts=S.alerts.filter(a=>a!==s.obj);renderAlerts()}save();select(null)}
function layout(){const n=S.layout;$('#grid').className='l'+n;while(cells.length>n)cells.pop().destroy();while(cells.length<n){const c=new Cell(cells.length);cells.push(c);$('#grid').append(c.el)}
 $$('#lay button').forEach(b=>b.classList.toggle('on',+b.dataset.l===n));updMeasureLayer()}
function setTool(tl){S.tool=tl;save();if(tl!=='cursor')SEL=null;cells.forEach(c=>{c.pending=null;c.draw()});$$('#tools button[data-t]').forEach(b=>b.classList.toggle('on',b.dataset.t===tl));$('#hint').textContent=hintText();updMeasureLayer()}
function pickTool(tl){if(TOOLN[tl])track('use_drawing_tool',{tool_name:TOOLN[tl]});setTool(tl)}
function done(){if(S.tool!=='erase')setTool('cursor')}
const redraw=key=>cells.forEach(c=>(!key||c.key===key)&&c.draw());
function updMeasureLayer(){$('#grid').classList.toggle('measuring',SHIFT||S.tool==='measure')}
function setMagnet(on){S.magnet=on;save();$('#magBtn').classList.toggle('on',on);$('#magBtn').setAttribute('aria-pressed',on);cells.forEach(c=>c.draw())}
$$('#lay button').forEach(b=>b.onclick=()=>{const l=+b.dataset.l;if(l!==S.layout)track('change_layout',{layout:l});S.layout=l;save();layout()});
$$('#tools button[data-t]').forEach(b=>b.onclick=()=>pickTool(b.dataset.t));
$('#magBtn').onclick=()=>{setMagnet(!S.magnet);track('use_drawing_tool',{tool_name:'magnet',state:S.magnet?'on':'off'})};
$('#sideBtn').onclick=()=>{S.side=!S.side;save();$('#side').classList.toggle('hide',!S.side)};

/* ---------- гарячі клавіші ---------- */
const typing=()=>/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName||'')||document.activeElement?.isContentEditable;
const anyDialog=()=>!!document.querySelector('dialog[open]');
document.addEventListener('keydown',e=>{
 if(e.key==='Shift'&&!typing()){SHIFT=true;updMeasureLayer()}
 if(typing()||anyDialog())return;
 if(e.altKey&&!e.ctrlKey&&!e.metaKey){const c=HOV&&HOV.hover?HOV:null;
  if(e.code==='KeyH'){e.preventDefault();if(c){const P=c.pt(c.hover);if(P.p!=null){(S.draw[c.key]||=[]).push({type:'h',p:P.p});save();redraw(c.key);track('use_drawing_tool',{tool_name:'level',input:'hotkey'})}}return}
  if(e.code==='KeyT'){e.preventDefault();pickTool('trend');return}
  if(e.code==='KeyF'){e.preventDefault();pickTool('fib');return}
  if(e.code==='KeyA'){e.preventDefault();quickAlert(c||cells[0]);return}}
 if(e.key==='Escape'){setTool('cursor');select(null);cells.forEach(c=>{if(c.meas){c.meas=null;c.draw()}})}
 else if((e.key==='Delete'||e.key==='Backspace')&&SEL){e.preventDefault();delItem(SEL)}});
document.addEventListener('keyup',e=>{if(e.key==='Shift'){SHIFT=false;updMeasureLayer()}});
window.addEventListener('blur',()=>{SHIFT=false;updMeasureLayer()});

/* ---------- панель індикаторів ---------- */
function renderInd(){
 $('#ind').innerHTML=SPEC.map(s=>s.length===1?`<h3>${esc(t(s[0]))}</h3>`:`<div class="row"><label><input type="checkbox" data-k="${s[0]}" ${S.ind[s[0]].on?'checked':''}>${esc(t(s[1]))}</label>${s[2].map(([f,lab,ty])=>`<input type="${ty||'number'}" data-k="${s[0]}" data-f="${f}" title="${esc(t(lab))}" aria-label="${esc(t(s[1])+': '+t(lab))}">`).join('')}</div>`).join('');
 $$('#ind input').forEach(inp=>{const k=inp.dataset.k,f=inp.dataset.f;if(f)inp.value=S.ind[k][f];
  inp.addEventListener('change',()=>{if(f)S.ind[k][f]=inp.type==='number'?+inp.value:inp.value;else S.ind[k].on=inp.checked;save();cells.forEach(c=>c.compute())})})}

/* ---------- алерти ---------- */
let actx=null;document.addEventListener('pointerdown',()=>{if(!actx)try{actx=new AudioContext()}catch(e){}},{once:true});
function beep(){try{const o=actx.createOscillator(),g=actx.createGain();o.frequency.value=880;g.gain.setValueAtTime(.2,actx.currentTime);g.gain.exponentialRampToValueAtTime(.001,actx.currentTime+.6);o.connect(g).connect(actx.destination);o.start();o.stop(actx.currentTime+.6)}catch(e){}}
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
function renderAlerts(){const box=$('#aList');box.innerHTML='';if(!S.alerts.length){const p=document.createElement('p');p.className='note';p.textContent=t('alerts_empty');box.append(p)}
 for(const a of S.alerts){const d=document.createElement('div');d.className='al'+(a.fired?' f':'');const sp=document.createElement('span');
  sp.textContent=alertText(a)+(a.fired?' · '+t('fired'):'');const x=document.createElement('button');x.type='button';x.textContent='×';x.setAttribute('aria-label',t('delete_alert'));
  x.onclick=()=>{if(SEL&&SEL.obj===a)select(null);S.alerts=S.alerts.filter(z=>z!==a);save();renderAlerts();redraw()};d.append(sp,x);box.append(d)}}
function quickAlert(c){if(!c)return;S.side=true;save();$('#side').classList.remove('hide');
 $('#aSym').value=c.cfg.sym;$('#aMkt').value=c.cfg.mkt;$('#aKind').value='price';$('#aTf').value=c.cfg.tf;
 const P=c.hover?c.rawPt(c.hover):null,v=P&&P.p!=null?P.p:(c.b.length?c.b[c.b.length-1].c:NaN);if(isFinite(v))$('#aVal').value=v.toFixed(c.pr);
 const iv=$('#aVal');iv.focus();iv.select();iv.scrollIntoView({block:'nearest'});toast(t('quick_alert'))}
$('#aTf').innerHTML=Object.keys(TF).map(x=>`<option ${x==='1h'?'selected':''}>${x}</option>`).join('');
const formAdd=()=>{addAlert($('#aSym').value.trim().toUpperCase().replace(/[^A-Z0-9]/g,''),$('#aMkt').value,$('#aKind').value,parseFloat($('#aVal').value),$('#aTf').value);$('#aVal').value=''};
$('#aAdd').onclick=formAdd;$('#aVal').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();formAdd();e.target.blur()}});
$('#aRe').onclick=()=>{S.alerts.forEach(a=>a.fired=false);save();renderAlerts();redraw()};
$('#aPerm').onclick=async()=>{try{const p=await Notification.requestPermission();toast(p==='granted'?t('notif_on'):t('notif_off'))}catch(e){toast(t('notif_na'))}};
$('#syms').innerHTML=SYMS.map(s=>`<option value="${s}">`).join('');

/* ---------- пошук монет ---------- */
const SR={cell:null,mkt:'spot',tab:'all',q:'',list:{},tick:{},act:0,rows:[]};
async function symList(mkt){if(SR.list[mkt])return SR.list[mkt];const key='tckr_syms_'+mkt;
 try{const c=JSON.parse(ls.get(key)||'null');if(c&&Date.now()-c.ts<864e5&&c.l.length){return SR.list[mkt]=c.l}}catch(e){}
 let j;if(mkt==='spot'){try{j=await api('spot','/exchangeInfo?permissions=SPOT&symbolStatus=TRADING&showPermissionSets=false')}catch(e){j=await api('spot','/exchangeInfo')}}
 else j=await api('futures','/exchangeInfo');
 const l=j.symbols.filter(s=>s.status==='TRADING'&&s.quoteAsset==='USDT'&&(mkt==='spot'||s.contractType==='PERPETUAL')).map(s=>[s.symbol,s.baseAsset]);
 ls.set(key,JSON.stringify({ts:Date.now(),l}));return SR.list[mkt]=l}
async function tickers(mkt){const c=SR.tick[mkt];if(c&&Date.now()-c.ts<30000)return c.m;
 const j=await api(mkt,mkt==='spot'?'/ticker/24hr?type=MINI':'/ticker/24hr'),m={};
 for(const x of j){if(!x.symbol.endsWith('USDT'))continue;const last=+x.lastPrice,open=+x.openPrice;m[x.symbol]={p:last,c:x.priceChangePercent!=null?+x.priceChangePercent:(open?(last-open)/open*100:0),v:+x.quoteVolume||0}}
 SR.tick[mkt]={ts:Date.now(),m};return m}
const favKey=(mkt,s)=>mkt+':'+s;
function openSearch(cell){SR.cell=cell;SR.mkt=cell.cfg.mkt;SR.q='';SR.act=0;const d=$('#symDlg');$('#symQ').value='';
 try{d.showModal()}catch(e){d.setAttribute('open','')}setTimeout(()=>$('#symQ').focus(),0);renderSearch();loadSearch()}
async function loadSearch(){const mkt=SR.mkt;$('#symMsg').textContent=SR.list[mkt]?'':t('search_loading');
 try{await symList(mkt);if(SR.mkt===mkt)renderSearch();await tickers(mkt);if(SR.mkt===mkt)renderSearch()}
 catch(e){if(SR.mkt===mkt){$('#symMsg').textContent=t('search_fail')}}}
function renderSearch(){
 $$('#symMk button').forEach(b=>b.classList.toggle('on',b.dataset.m===SR.mkt));$$('#symTabs button').forEach(b=>b.classList.toggle('on',b.dataset.tab===SR.tab));
 const l=SR.list[SR.mkt];const box=$('#symList');if(!l){box.innerHTML='';return}
 const tk=(SR.tick[SR.mkt]||{}).m||{},q=SR.q.toUpperCase().replace(/[^A-Z0-9]/g,''),fav=new Set(S.fav);
 let rows=l.filter(([s,b])=>!q||b.startsWith(q)||s.startsWith(q)||s.includes(q));
 if(SR.tab==='fav')rows=rows.filter(([s])=>fav.has(favKey(SR.mkt,s)));
 rows.sort((a,b)=>{const fa=fav.has(favKey(SR.mkt,a[0])),fb=fav.has(favKey(SR.mkt,b[0]));if(fa!==fb)return fa?-1:1;
  if(q){const ea=a[1]===q,eb=b[1]===q;if(ea!==eb)return ea?-1:1}return((tk[b[0]]||{}).v||0)-((tk[a[0]]||{}).v||0)});
 rows=rows.slice(0,250);SR.rows=rows;if(SR.act>=rows.length)SR.act=Math.max(0,rows.length-1);
 $('#symMsg').textContent=rows.length?'':(SR.tab==='fav'&&!q?t('fav_empty'):t('search_empty'));
 box.innerHTML=rows.map(([s,b],i)=>{const x=tk[s],on=fav.has(favKey(SR.mkt,s)),pr=x?(x.p>=10?x.p.toFixed(2):x.p>=1?x.p.toFixed(4):x.p.toPrecision(4)):'—',ch=x?x.c:null;
  return `<li role="option" data-i="${i}" class="${i===SR.act?'act':''}" aria-selected="${i===SR.act}"><button type="button" tabindex="-1" class="star${on?' on':''}" data-s="${esc(s)}" aria-label="${esc(on?t('fav_remove'):t('fav_add'))}" aria-pressed="${on}">${on?'★':'☆'}</button>`+
  `<span class="nm"><b>${esc(b)}</b><small>/USDT${SR.mkt==='futures'?' · PERP':''}</small></span><span class="pr">${pr}</span><span class="pc ${ch==null?'':ch>=0?'up':'dn'}">${ch==null?'':(ch>=0?'+':'')+ch.toFixed(2)+'%'}</span></li>`}).join('')}
function chooseSym(s){const c=SR.cell;$('#symDlg').close();if(!c||!s)return;const changed=s!==c.cfg.sym||SR.mkt!==c.cfg.mkt;
 c.cfg.sym=s;c.cfg.mkt=SR.mkt;save();if(changed){track('select_symbol',{symbol:s,market_type:SR.mkt});c.load()}}
$('#symQ').addEventListener('input',e=>{SR.q=e.target.value;SR.act=0;renderSearch()});
$('#symQ').addEventListener('keydown',e=>{const n=SR.rows.length;
 if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(!n)return;SR.act=(SR.act+(e.key==='ArrowDown'?1:-1)+n)%n;renderSearch();$('#symList li.act')?.scrollIntoView({block:'nearest'})}
 else if(e.key==='Enter'){e.preventDefault();const q=SR.q.toUpperCase().replace(/[^A-Z0-9]/g,'');chooseSym(n?SR.rows[SR.act][0]:(q.endsWith('USDT')?q:''))}});
$('#symList').addEventListener('click',e=>{const st=e.target.closest('.star');if(st){const k=favKey(SR.mkt,st.dataset.s),i=S.fav.indexOf(k);if(i>=0)S.fav.splice(i,1);else S.fav.push(k);save();renderSearch();$('#symQ').focus();return}
 const li=e.target.closest('li');if(li)chooseSym(SR.rows[+li.dataset.i][0])});
$$('#symMk button').forEach(b=>b.onclick=()=>{SR.mkt=b.dataset.m;SR.act=0;renderSearch();loadSearch();$('#symQ').focus()});
$$('#symTabs button').forEach(b=>b.onclick=()=>{SR.tab=b.dataset.tab;SR.act=0;renderSearch();$('#symQ').focus()});
$('#symX').onclick=()=>$('#symDlg').close();
$('#symDlg').addEventListener('click',e=>{if(e.target===e.currentTarget)e.currentTarget.close()});

/* ---------- про термінал, тема ---------- */
{const dlg=$('#about'),open=()=>{try{dlg.showModal()}catch(e){dlg.setAttribute('open','')}};$('#aboutBtn').onclick=open;$$('#about [data-close]').forEach(b=>b.onclick=()=>dlg.close());
 dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close()});if(location.hash==='#about')open()}
function applyTheme(){document.documentElement.dataset.theme=S.theme;$('#themeBtn').textContent=S.theme==='dark'?t('btn_theme_light'):t('btn_theme_dark')}
$('#themeBtn').onclick=()=>{S.theme=S.theme==='dark'?'light':'dark';save();applyTheme();cells.forEach(c=>c.retheme())};

/* ---------- застосування мови ---------- */
const CANON='https://tckr.trade/';
function applyLang(){
 const L=LANG;document.documentElement.lang=L;document.title=t('doc_title');
 const md=$('meta[name="description"]');if(md)md.setAttribute('content',t('meta_desc'));
 const urlLang=new URLSearchParams(location.search).get('lang');const can=$('link[rel="canonical"]');if(can)can.href=urlLang==='uk'?CANON+'?lang=uk':CANON;
 $$('[data-i18n]').forEach(e=>e.textContent=t(e.dataset.i18n));
 $$('[data-i18n-ph]').forEach(e=>e.placeholder=t(e.dataset.i18nPh));
 $$('[data-i18n-title]').forEach(e=>e.title=t(e.dataset.i18nTitle));
 $$('[data-i18n-aria]').forEach(e=>e.setAttribute('aria-label',t(e.dataset.i18nAria)));
 $$('#about article[lang]').forEach(a=>a.hidden=a.lang!==L);
 $$('#langSw button').forEach(b=>{b.classList.toggle('on',b.dataset.lang===L);b.setAttribute('aria-pressed',b.dataset.lang===L)});
 applyTheme();renderInd();renderAlerts();$('#hint').textContent=hintText();
 const lg=$('#log');if(lg.dataset.e!=='1')lg.textContent=t('journal_empty');
 cells.forEach(c=>c.relabel());if($('#symDlg').open)renderSearch()}
function setLang(l,method){if(l!=='uk'&&l!=='en')return;const ch=l!==LANG;LANG=l;
 if(method==='manual'){ls.set('tckr_lang',l);const u=new URL(location.href);if(u.searchParams.has('lang')){if(l==='en')u.searchParams.delete('lang');else u.searchParams.set('lang',l);history.replaceState(null,'',u)}
  track('language_change',{language:l,detection_method:'manual'})}
 if(ch||method==='init')applyLang()}
$$('#langSw button').forEach(b=>b.onclick=()=>setLang(b.dataset.lang,'manual'));

/* ---------- старт ---------- */
const det=detectLang();LANG=det.lang;
$('#side').classList.toggle('hide',!S.side);
setLang(det.lang,'init');
if(det.src==='auto')autoEvent(det.lang);
if(det.src==='geo')geoCountry().then(cc=>{if(ls.get('tckr_lang'))return;const l=cc==='UA'?'uk':'en';if(cc)autoEvent(l);if(l!==LANG)setLang(l,'auto')});
if(LC){layout();setTool(S.tool==='measure'?'cursor':S.tool);setMagnet(!!S.magnet)}else $('#grid').textContent=t('lib_fail');
}
