/* Compact TradingView price tape shared by the homepage and tools. */
(()=>{'use strict';
const base=new URL('./',document.currentScript.src);
const symbols=[
 'FX:EURUSD','FX:GBPUSD','FX:USDJPY','FX:USDCHF','FX:USDCAD','FX:AUDUSD','FX:NZDUSD',
 'FOREXCOM:XAUUSD','FOREXCOM:XAGUSD','FOREXCOM:NSXUSD','FOREXCOM:SPXUSD','FOREXCOM:DJI',
 'TVC:USOIL','BITSTAMP:BTCUSD','BITSTAMP:ETHUSD'
];
function createTape(){
 const dock=document.querySelector('body > :is(.mobile-bottom,.ict-unity-dock)');
 if(!dock)return null;
 const stack=document.createElement('div');
 stack.className='ict-bottom-stack ict-tools-bottom-stack';
 stack.setAttribute('aria-label','شريط الأسعار والتنقل');
 const tape=document.createElement('div');
 tape.id='tape';
 tape.className='tape';
 tape.dir='ltr';
 tape.setAttribute('aria-label','شريط الأسواق السفلي');
 dock.before(stack);
 stack.append(tape,dock);
 document.body.classList.add('ict-has-market-tape');
 return tape;
}
function ticker(){
 const host=document.getElementById('tape')||createTape();
 if(!host)return;
 // Do not rebuild and reset the live iframe on every snapshot refresh or theme change.
 if(host.querySelector('#tv-bottom-ticker'))return;
 host.innerHTML=`<div class="bottom-ticker-shell tv-market-bottom glass-bottom-tv">
   <div class="bottom-ticker-label" aria-label="أسعار الأسواق"><span class="bottom-ticker-dot"></span><span class="en">MARKET WATCH</span></div>
   <div class="bottom-ticker-tv" id="tv-bottom-ticker" role="region" aria-label="شريط أسعار TradingView المختصر">
     <tv-ticker-tape class="tv-compact-tape" symbols="${symbols.join(',')}" item-size="compact" theme="dark" transparent="true" dir="ltr"></tv-ticker-tape>
   </div>
   <span class="bottom-ticker-brand" title="ICT بالعربي" aria-label="شعار ICT بالعربي"><img src="${new URL('logo-original.jpeg',base).href}" alt="ICT بالعربي" loading="eager" decoding="async"></span></div>`;
 if(typeof ResizeObserver==='function'){
   const observer=new ResizeObserver(()=>{
     const height=Math.ceil(host.getBoundingClientRect().height);
     document.documentElement.style.setProperty('--ict-market-tape-height',height+'px');
   });
   observer.observe(host);
 }
 // TradingView's current Web Component can render its own compact layout.
 // Do not crop or force a shorter iframe than the widget's internal content.
 if(!document.querySelector('script[data-ict-tv-tape]')){
   const script=document.createElement('script');
   script.type='module';
   script.src='https://widgets.tradingview-widget.com/w/en/tv-ticker-tape.js';
   script.dataset.ictTvTape='yes';
   script.onerror=()=>{
     const slot=host.querySelector('#tv-bottom-ticker');
     if(slot&&slot.querySelector('tv-ticker-tape')){
       slot.innerHTML='<div class="tv-ticker-fallback" role="status">تعذر تحميل أسعار الأسواق الآن — تحقق من الاتصال.</div>';
     }
   };
   document.head.appendChild(script);
 }
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ticker,{once:true});
else ticker();
})();
