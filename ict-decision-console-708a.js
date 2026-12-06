/* ICT بالعربي 8A — user-invoked multi-market decision research center */
(function(){'use strict';const root=document.getElementById('ict-decision-8a');if(!root)return;
const $=id=>document.getElementById(id),marketSelect=$('dc-market'),symbol=$('dc-symbol'),frame=$('dc-frame'),modelType=$('dc-model-type'),modelPhase=$('dc-model-phase'),roll=$('dc-roll'),run=$('dc-run'),monitor=$('dc-monitor'),status=$('dc-status'),output=$('dc-output'),archive=$('dc-archive');
const api=window.ICTDecisionEngine708A,live=window.ICTLiveFeed,structure=window.ICTStructureEngine,signal=window.ICTSignalEngine,context=window.ICTContextEngine,scenario=window.ICTScenarioEngine,econ=window.ICTEconomicLink706A;
const catalog=window.ICTMarketCatalog;
const traditional=window.ICTPublicMarkets;
const selectedMarket=()=>marketSelect.value;
const searchSettingsKey='ict-decision-search-settings-v1';
let searchSettings={};
try{
 const saved=JSON.parse(localStorage.getItem(searchSettingsKey));
 if(saved&&typeof saved==='object'&&!Array.isArray(saved))searchSettings=saved;
}catch{}
function saveSearchSettings(){
 try{localStorage.setItem(searchSettingsKey,JSON.stringify(searchSettings))}catch{}
}
function restoreChoice(select,value){
 if(typeof value==='string'&&[...select.options].some(option=>option.value===value))select.value=value;
}
function saveScanChoices(){
 searchSettings.scan={market:selectedMarket(),frame:frame.value,type:modelType.value,phase:modelPhase.value};
 saveSearchSettings();
}
const entryFrames=['5','15','60','240'];
const traditionalStatus=$('dc-traditional-status');
function displayTraditionalCatalog(preselected){
 const market=selectedMarket();
 if(market==='crypto')return;
 const term=bybitSearch.value.trim().toUpperCase();
 const items=traditional.listed(market).filter(row=>row.some(value=>value.includes(term))).map(([symbol])=>symbol);
 const selected=preselected??symbol.value;
 selectOptions(symbol,[...items,'all'],selected);
 if(!items.length&&selected!=='all')symbol.value='';

}
async function loadTraditionalCatalog(preselected){
 const requestedMarket=selectedMarket();
 traditionalStatus.textContent='جارٍ تحديث دليل Biquote…';
 try{
  const expanded=await catalog.loadTraditional();
  const market=selectedMarket();
  if(market!==requestedMarket)return;
  const old=symbol.value;
  if(!busy)displayTraditionalCatalog(preselected&&old===traditional.MARKETS[market][0]?.[0]?preselected:old);
  if(old!==symbol.value)selectionChanged();
  traditionalStatus.textContent=expanded[market].length
   ? expanded[market].length+' أصلًا في دليل Biquote بأسعار مسجلة خلال آخر 7 أيام.'
   : 'لم يُرجع دليل Biquote أصولًا حديثة لهذه الفئة. تظهر القائمة الأساسية.';
 }catch{
  if(selectedMarket()===requestedMarket)traditionalStatus.textContent='تعذر تحديث دليل Biquote. تظهر القائمة الأساسية.';
 }
}
const cancelBatch=$('dc-cancel-batch');
let batchController=null;
const bybitSearch=$('dc-bybit-search'),bybitStatus=$('dc-bybit-status');
let crypto=[...live.SYMBOLS],catalogLoaded=false,catalogLoading=false;
const STORAGE='ict-8a-observation-archive-v1';let active=false,busy=false,timer=null,expiry=null,quoteExpiry=null,cardQuoteExpiry=null,generation=0;
const streamEngine=window.ICTEntryStream,streamPanel=$('dc-live-entry'),streamPrice=$('dc-live-entry-price'),
 streamStatus=$('dc-live-entry-status'),streamEvents=$('dc-live-entry-events');
let stream=null;
const reported=new Set();
function closeStream(message){
 if(stream)stream.close();
 stream=null;
 if(streamPrice)streamPrice.textContent='';
 if(message&&streamStatus)streamStatus.textContent=message;
}
function showReferenceQuotes(res){
 if(!streamPanel||!active||document.hidden)return;
 streamPanel.hidden=false;
 $('dc-live-entry-title').textContent='متابعة أسعار Biquote المرجعية';
 const instrument=traditional.resolve(res.market,res.symbol);
 const controller=new AbortController();
 let pending,expires;
 stream={close(){controller.abort();clearTimeout(pending);clearTimeout(expires)}};
 const label='Biquote · تحديث دوري للأسعار المرجعية أثناء فتح الصفحة.';
 const unavailable='Biquote · تعذر التحقق من Bid/Ask حديث للسوق المختار.';
 streamStatus.textContent=label;
 async function refresh(){
  const quote=await traditional.getQuote(instrument,{signal:controller.signal}).catch(()=>null);
  if(controller.signal.aborted)return;
  clearTimeout(expires);
  res.updateCardQuotes(quote);
  streamStatus.textContent=quote?label:unavailable;
  streamPrice.textContent=quote?res.symbol+' · Bid '+money(quote.bid)+' | Ask '+money(quote.ask)+' · '+new Date(quote.at).toISOString():'';
  if(quote)expires=setTimeout(()=>{
   streamPrice.textContent='';
   streamStatus.textContent=unavailable;
  },Math.max(0,quote.at+15000-Date.now()));
  pending=setTimeout(refresh,5000);
 }
 refresh();
}
function showEntryStream(res,news){
 if(!streamPanel||!streamEngine||!streamEngine.subscription(res.market,res.symbol,live.contract(res.symbol))||document.hidden){
  if(streamPanel)streamPanel.hidden=true;
  return;
 }
 streamPanel.hidden=false;
 $('dc-live-entry-title').textContent='مراقبة شرط الدخول لحظيًا';
 const keyFor=plan=>[res.market,res.symbol,res.frame,plan.id].join(':');
 const plans=res.opportunities.filter(plan=>api.qualifiesFocused(plan)&&!reported.has(keyFor(plan)));
 if(!(res.entryFreshUntil>res.checkedAt)){
  closeStream('الشمعة المطلوبة غير حديثة؛ أعد الفحص قبل بدء تنبيه الدخول.');
  return;
 }
 const watch=streamEngine.watch(plans,{observedAt:res.checkedAt,until:res.entryFreshUntil,allowed:now=>
  econ.scheduleCovers(news.parts||[],now)&&!api.nearNews(news.events,res.market,res.symbol,now).length
 });
 let lastPaint=0;
 const ready=plans.length?plans.length+' خطة تستوفي شروط المراقبة اللحظية.':'لا توجد خطة مستوفية لتنبيه الدخول في هذا الفحص.';
 const feedLabel='الأسعار العام';
 streamStatus.textContent='جارٍ الاتصال بتدفق '+feedLabel+'. '+ready;
 try{
  const callbacks={
   failed(reason){
    watch.pause();
    res.updateCardQuotes(null);
    closeStream(reason==='closed'?'الأداة غير قابلة للتداول حاليًا؛ توقفت التنبيهات.':reason==='wide'?'السبريد واسع؛ توقفت التنبيهات حتى فحص جديد.':
     'انقطع التدفق أو فقد حداثته؛ توقفت التنبيهات حتى فحص جديد.');
   },
   quote(quote,now){
    if(document.hidden||now>=res.entryFreshUntil){
     res.updateCardQuotes(null);
     closeStream('توقفت مراقبة الدخول؛ يلزم فحص جديد.');
     return;
    }
    if(now-lastPaint>=250){
     lastPaint=now;
     res.updateCardQuotes(quote);
     streamPrice.textContent=res.symbol+' · Bid '+money(quote.bid)+' | Ask '+money(quote.ask)+' · '+new Date(quote.at).toISOString();
    }
    const message='تدفق '+feedLabel+' متصل. '+ready+' القراءة مرجعية ولا تؤكد تنفيذ أمر.';
    if(streamStatus.textContent!==message)streamStatus.textContent=message;
    for(const event of watch.push(quote,now)){
     const key=keyFor(event.plan);
     if(reported.has(key))continue;
     reported.add(key);
     if(reported.size>500)reported.delete(reported.values().next().value);
     if(event.kind==='entry')root.dispatchEvent(new CustomEvent('ict:live-entry',{detail:{
      plan:{...event.plan,market:res.market,symbol:res.symbol,frame:res.frame},
      observedAt:now,quote:event.quote,source:res.source
     }}));
     const label=event.kind==='entry'?'تنبيه بحثي: تحقق شرط سعر الدخول':
      event.kind==='invalidated'?'أُلغي النموذج عند رصد تجاوز الوقف':'لم يمكن تأكيد عبور الدخول؛ أعد الفحص';
     const row=document.createElement('li');
     row.textContent=[label,res.symbol,res.frame+' د',event.plan.side,'السعر '+money(event.price),
      'الدخول '+money(event.plan.entry),'الوقف '+money(event.plan.stop),'الهدف '+money(event.plan.target),
      new Date(event.quote.at).toISOString()].join(' · ');
     streamEvents.prepend(row);
     if(streamEvents.children.length>6)streamEvents.lastElementChild.remove();
    }
   }
  };
  stream=streamEngine.connect(res.market,res.symbol,callbacks,{bybitContract:live.contract(res.symbol)});
  if(!stream)closeStream('التدفق اللحظي غير متاح في هذا المتصفح.');
 }catch{closeStream('تعذّر بدء تدفق الأسعار؛ أعد الفحص لاحقًا.')}
}
function labelTime(ts,zone){return new Intl.DateTimeFormat('ar-EG',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(ts))}
function dual(t){return 'نيويورك: '+labelTime(t,'America/New_York')+' | فلسطين: '+labelTime(t,'Asia/Gaza')}
function money(n){return Number.isFinite(n)?n.toLocaleString('en-US',Math.abs(n)<0.01?{maximumSignificantDigits:10}:{maximumFractionDigits:6}):'غير متاح'}
function node(tag,value,parent,cls){const e=document.createElement(tag);if(cls)e.className=cls;e.textContent=value;parent.append(e);return e}
function clear(el){el.replaceChildren()}
function clearScan(){
 clearTimeout(expiry);clearTimeout(quoteExpiry);clearTimeout(cardQuoteExpiry);
 closeStream('أُوقفت مراقبة الأسعار إلى أن يكتمل الفحص.');
 clear(output);
 node('p','ستظهر هنا نتائج الفحص اليدوي.',output);
 root.dispatchEvent(new CustomEvent('ict:decision-cleared'));
}
function setState(v,bad=false){status.textContent=v;status.dataset.bad=bad?'1':'0'}
function selectOptions(select,items,choose){clear(select);for(const item of items){const opt=document.createElement('option');opt.value=item;opt.textContent=item==='all'?(selectedMarket()==='crypto'?'جميع عقود Bybit USDT':'جميع أصول الفئة'):item;select.append(opt)}if(choose&&items.includes(choose))select.value=choose}
function initCatalog(preselected){
 const market=selectedMarket();
 bybitSearch.value='';
 bybitSearch.placeholder=market==='crypto'?'مثال: BTC أو SOL':'ابحث برمز الأصل';
 bybitStatus.hidden=market!=='crypto';
 traditionalStatus.hidden=market==='crypto';
 selectOptions(symbol,market==='crypto'?crypto:[...traditional.listed(market).map(row=>row[0]),'all'],preselected??(market==='crypto'?'BTCUSDT':undefined));
 roll.value='0';
 selectionChanged();
 if(market==='crypto')loadBybitCatalog(preselected);
 else loadTraditionalCatalog(preselected);
}
function displayBybitSymbols(preselected){
 if(selectedMarket()!=='crypto')return;
 const query=bybitSearch.value.trim().toUpperCase();
 const items=crypto.filter(item=>item.includes(query));
 const selection=preselected==='all'&&catalogLoaded||items.includes(preselected)?preselected:items[0];
 selectOptions(symbol,catalogLoaded?['all',...items]:items,selection);
 if(!selection)symbol.value='';
 if(preselected!==symbol.value)selectionChanged();
 bybitStatus.textContent=catalogLoaded?items.length+' عقدًا من '+crypto.length+' في قائمة Bybit لـ USDT':
  catalogLoading?'جارٍ جلب قائمة العقود الدائمة من Bybit…':'تعذّر جلب القائمة الكاملة. تظهر قائمة محدودة. أعد تحميل الصفحة للمحاولة.';
}
async function loadBybitCatalog(preselected){
 if(catalogLoaded||catalogLoading){displayBybitSymbols(symbol.value);return}
 catalogLoading=true;
 displayBybitSymbols(symbol.value);
 const initial=symbol.value;
 try{
  const contracts=await catalog.loadCrypto();
  const preferred=symbol.value===initial?preselected||symbol.value:symbol.value;
  crypto=contracts.map(item=>item.symbol);
  catalogLoaded=true;
  displayBybitSymbols(preferred);
 }catch{
  catalogLoading=false;
  displayBybitSymbols(symbol.value);
 }finally{catalogLoading=false}
}
bybitSearch.addEventListener('input',()=>{
 const previous=symbol.value;
 if(selectedMarket()==='crypto')displayBybitSymbols(previous);
 else{
  displayTraditionalCatalog(previous);
  if(previous!==symbol.value)selectionChanged();
 }
});

function strip(res){return {market:res.market,symbol:res.symbol,frame:res.frame,checkedAt:res.checkedAt,source:res.source,opportunities:res.opportunities.map(o=>({id:o.id,side:o.side,formedAt:o.formedAt,status:o.status,entry:o.entry,stop:o.stop,target:o.target,blocks:o.blocks})),warnings:res.warnings,blocks:res.blocks}}
function archiveRows(){try{const x=JSON.parse(localStorage.getItem(STORAGE)||'[]');return Array.isArray(x)?x:[]}catch{return []}}
const marketRow=row=>row?.market===selectedMarket()&&(row.market==='crypto'?/^[A-Z0-9]{1,31}USDT$/.test(row.symbol):row.source===traditional.SOURCE);
function saved(){return archiveRows().filter(marketRow).slice(0,30)}
function record(res){try{let arr=saved();arr=arr.filter(x=>!(x.symbol===res.symbol&&x.market===res.market&&x.frame===res.frame&&x.checkedAt===res.checkedAt));arr.unshift(strip(res));localStorage.setItem(STORAGE,JSON.stringify([...arr.slice(0,30),...archiveRows().filter(row=>!marketRow(row))]))}catch{}showArchive()}
function showArchive(){clear(archive);const arr=saved().slice(0,8);if(!arr.length){node('p','لا يوجد سجل فحوص محلي بعد.',archive);return}for(const x of arr){const b=node('div','',archive,'dc-archive-row');node('strong',x.symbol+' · '+x.opportunities.length+' نموذج/فرصة',b);node('small',dual(x.checkedAt)+' · فحص تاريخي محفوظ وليس عرضًا حيًا',b)}}
const savedPlanKey='ict-saved-opportunities-v1';
const outcomeEngine=window.ICTSavedOpportunities;
function savedPlans(){
 try{
  const rows=JSON.parse(localStorage.getItem(savedPlanKey)||'[]');
  return Array.isArray(rows)?rows.filter(row=>row&&typeof row.id==='string'&&outcomeEngine?.levelsValid(row)).slice(0,30):[];
 }catch{return []}
}
function writePlans(plans){localStorage.setItem(savedPlanKey,JSON.stringify(plans))}
function renderSavedPlans(){
 const panel=$('dc-saved-plans');
 if(!panel)return;
 panel.replaceChildren();
 const plans=savedPlans();
 if(!plans.length){node('p','احفظ فرصة من بطاقة النتائج لتراجع مآلها هنا.',panel);return;}
 const labels={
  waiting:'بانتظار لمس الدخول المرجعي',entered:'لامس الدخول المرجعي والمآل غير محسوم',
  invalidated:'وصل السعر إلى مستوى الإبطال قبل لمس الدخول المرجعي',
  expired:'انتهت نافذة المتابعة دون لمس الدخول المرجعي',
  target:'وصل السعر إلى مستوى الهدف بعد لمس الدخول المرجعي',
  stop:'وصل السعر إلى مستوى الوقف بعد لمس الدخول المرجعي',
  ambiguous:'غير محسومة: لا تكشف الشمعة ترتيب لمس المستويات',
  gap:'غير محسومة: شموع الفترة ناقصة أو غير متصلة',
  unresolved:'غير محسومة: البيانات غير كافية'
 };
 for(const plan of plans){
  const item=node('article','',panel,'dc-card');
  node('h3',plan.symbol+' · '+plan.frame+' د · '+plan.side,item);
  node('p','الرصد '+dual(plan.detectedAt)+' · '+plan.source,item);
  node('p','الدخول '+money(plan.entry)+' · الوقف '+money(plan.stop)+' · الهدف '+money(plan.target),item);
  const describe=outcome=>labels[outcome.status]+(Number.isSafeInteger(outcome.at)?' · حتى إغلاق '+dual(outcome.at):'');
  const previous=plan.outcome;
  const status=node('p',previous&&Object.hasOwn(labels,previous.status)?describe(previous):'لم تُراجع الشموع اللاحقة بعد.',item);
  status.setAttribute('role','status');
  const actions=node('div','',item,'dc-actions');
  const review=node('button','راجع الشموع اللاحقة',actions,'secondary');
  review.type='button';
  const resolved=['invalidated','expired','target','stop','ambiguous'];
  review.hidden=resolved.includes(previous?.status);
  review.addEventListener('click',async()=>{
   review.disabled=true;status.textContent='جارٍ جلب الشموع المكتملة…';
   try{
    const ms=structure.FRAME_MS[plan.frame];
    const rows=plan.market==='crypto'
     ?await live.fetchHistory({symbol:plan.symbol,interval:plan.frame,limit:1000})
     :await traditional.get(traditional.resolve(plan.market,plan.symbol),traditional.FRAME_BY_MINUTES[plan.frame],{limit:1000});
    const now=Date.now();
    const outcome=outcomeEngine.evaluate(plan,structure.normalize(rows,plan.frame,now).rows,ms,now);
    status.textContent=describe(outcome);
    try{
     writePlans(savedPlans().map(row=>row.id===plan.id?{...row,outcome}:row));
     review.hidden=resolved.includes(outcome.status);
    }
    catch{status.textContent+=' · تعذّر حفظ المراجعة.';}
   }catch{status.textContent='غير محسومة: تعذّر الحصول على الشموع من المزوّد.';}
   finally{review.disabled=false;}
  });
  const remove=node('button','إزالة من السجل',actions,'secondary');
  remove.type='button';
  remove.addEventListener('click',()=>{
   try{writePlans(savedPlans().filter(row=>row.id!==plan.id));renderSavedPlans();}
   catch{status.textContent='تعذّرت إزالة الفرصة من المتصفح.';}
  });
 }
}
function modelResources(plan){
 const type=plan.modelMatches?.find(match=>match.type!=='composite')?.type||plan.modelType||'composite';
 return ({
  composite:['structure','ict-cases-4b'],ifvg:['fvg','ict-cases-4b'],
  'turtle-soup':['liq','ict-cases-4b'],'silver-bullet':['sb','ict-cases-4b'],
  '2022':['structure','ict-cases-4b'],ote:['ote','ict-playbooks-4a'],
  amd:['kz','ict-playbooks-4a'],breaker:['ob','ict-playbooks-4a']
 })[type]||['structure','ict-playbooks-4a'];
}
function block(title,parent=output){const c=document.createElement('section');c.className='dc-card';node('h3',title,c);parent.append(c);return c}
const phases={observed:'مرصودة',awaiting_confirmation:'بانتظار التأكيد',confirmed_research:'مؤكدة بحثيًا'};
const types={SPOT_RESEARCH:'Spot · سوق فوري',SPOT_RESEARCH_PROXY:'Spot · سوق فوري',PERPETUAL:'عقد دائم',PROVIDER_NATIVE:'أداة المزود'};
const modelLabels={composite:'Sweep → MSS → FVG',ifvg:'IFVG','turtle-soup':'Turtle Soup',
 ote:'OTE',amd:'Power of Three (AMD)',breaker:'Breaker Block'};
function matchingModels(plan,bars,index,tf){
 if(plan.modelType)return [{type:plan.modelType,label:modelLabels[plan.modelType],evidence:plan.model}];
 const matches=[{type:'composite',label:modelLabels.composite, evidence:plan.model}];
 const [,mssAt,fvgAt]=plan.modelEvidence;
 const rules=window.ICTModelValidation4C3;
 const gap=index.get(fvgAt),displacement=bars[gap-1];
 if(!rules||!displacement||!['5','15'].includes(tf)||fvgAt<mssAt)return matches;
 const bullish=plan.direction==='bull';
 if(!(bullish?displacement.close>displacement.open:displacement.close<displacement.open))return matches;
 const hour=rules.nyParts(fvgAt).h;
 const lastMinute=fvgAt+structure.FRAME_MS[tf]-1;
 if(rules.RULES.silverBulletWindows.some(([start])=>start===hour)&&
    rules.nyParts(mssAt).h===hour&&rules.nyParts(lastMinute).h===hour){
  matches.push({type:'silver-bullet',label:'Silver Bullet',evidence:'MSS وFVG في نافذة نيويورك '+hour+':00–'+(hour+1)+':00'});
 }
 if(((hour>=3&&hour<5)||(hour>=8&&hour<11))&&rules.nyParts(mssAt).h===hour){
  matches.push({type:'2022',label:'2022 Model · نسخة FVG',evidence:'سحب وMSS وفجوة بإزاحة اتجاهية خلال نافذة لندن أو نيويورك'});
 }
 return matches;
}
function confirmationDistanceLabel(o){
 const distance=o.confirmationDistanceR;
 return Number.isFinite(distance)?'المسافة إلى الدخول عند التأكيد · '+distance.toFixed(2)+'R':null;
}
// White export-size PNG derived from logo-transparent.png, embedded for offline downloads.
const cardLogoData='data:image/png;base64,'+
 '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' +
 'oPw/ZN6rxpger/YAAAAASUVORK5CYII=';
let cardLogoRequest;
function loadCardLogo(){
 return cardLogoRequest??=new Promise((resolve,reject)=>{
  const logo=new Image();
  logo.onload=()=>resolve(logo);
  logo.onerror=()=>{cardLogoRequest=null;reject(Error('Card logo unavailable'));};
  logo.src=cardLogoData;
 });
}
async function saveCardImage(o,source,levelRows,status,evidence,zoneRow,reason){
 const styles=getComputedStyle(document.documentElement);
 const token=name=>styles.getPropertyValue(name).trim();
 const colors={
  canvas:token('--preview-canvas'),surface:token('--preview-surface'),
  field:token('--preview-tint'),edge:token('--preview-line'),
  ink:token('--preview-ink'),muted:token('--preview-muted'),
  accent:token('--preview-accent-ink'),action:token('--preview-action')
 };
 const logo=await loadCardLogo();
 await document.fonts?.ready;
 const canvas=document.createElement('canvas');
 const ctx=canvas.getContext('2d');
 if(!ctx)throw Error('Canvas unavailable');
 const width=1080, margin=56, contentWidth=width-2*margin;
 const family=getComputedStyle(root).fontFamily;
 const wrap=(text,max)=>{
  const lines=[];
  let line='';
  for(const word of String(text).split(/\s+/)){
   if(line&&ctx.measureText(line+' '+word).width>max){lines.push(line);line=word;}
   else line=line?line+' '+word:word;
  }
  if(line)lines.push(line);
  return lines;
 };
 const groups=[
  ['المصدر والأوقات',[source,'تكوّن النموذج · '+dual(o.formedAt),'وقت الرصد · '+dual(o.detectedAt),
   o.lastCompleteAt?'آخر إغلاق · '+dual(o.lastCompleteAt):null,confirmationDistanceLabel(o)]],
  ['أدلة النموذج',[zoneRow.join(' · '),...(o.modelMatches||[]).map(m=>[m.label,m.evidence].filter(Boolean).join(' · ')),...evidence,...(o.evidence||[])]],
  ['حالة التحقق',[...new Set([reason,...(o.blocks||[]),...(o.waiting||[])])]]
 ];
 ctx.font='25px '+family;
 const details=groups.map(([title,texts])=>[title,texts.filter(Boolean).flatMap(text=>wrap(text,contentWidth-12))])
  .filter(([,lines])=>lines.length);
 canvas.width=width;
 canvas.height=545+details.reduce((sum,[,lines])=>sum+57+lines.length*38,0);
 const bg=ctx.createLinearGradient(0,0,width,canvas.height);
 bg.addColorStop(0,colors.surface);bg.addColorStop(1,colors.canvas);
 ctx.fillStyle=bg;ctx.fillRect(0,0,width,canvas.height);
 ctx.fillStyle=colors.action;ctx.fillRect(width-margin-80,48,80,5);
 const print=(str,x,y,size,color,{bold=false,dir='rtl',max=contentWidth}={})=>{
  ctx.font=(bold?'700 ':'')+size+'px '+family;ctx.fillStyle=color;
  ctx.direction=dir;ctx.textAlign='right';ctx.fillText(str,x,y,max);
 };
 const logoScale=136/Math.max(logo.naturalWidth,logo.naturalHeight);
 ctx.drawImage(logo,margin,56,logo.naturalWidth*logoScale,logo.naturalHeight*logoScale);
 const right=width-margin;
 print('ICT بالعربي  ·  مركز فرص التداول الذكي',right,99,30,colors.accent,{bold:true});
 print(o.symbol,right,178,64,colors.ink,{bold:true,dir:'ltr'});
 const side=o.side==='BUY'?'شراء':o.side==='SELL'?'بيع':o.side;
 print([side,o.frame+' دقيقة',status].join('  ·  '),right,230,32,colors.muted,{bold:true});
 const col=(contentWidth-22)/2;
 levelRows.forEach(([label,value],i)=>{
  const x=i%2===0?right-col:margin,y=264+Math.floor(i/2)*100;
  ctx.beginPath();ctx.roundRect(x,y,col,84,14);
  ctx.fillStyle=colors.field;ctx.fill();
  ctx.strokeStyle=colors.edge;ctx.lineWidth=1.5;ctx.stroke();
  print(label,x+col-22,y+30,22,colors.muted,{max:col-44});
  print(value,x+col-22,y+65,31,colors.ink,{bold:true,dir:value==='غير متاح'?'rtl':'ltr',max:col-44});
 });
 let y=495;
 for(const [title,lines] of details){
  print(title,right,y,26,colors.accent,{bold:true});
  y+=37;
  for(const line of lines){print(line,right,y,25,colors.ink);y+=38;}
  y+=20;
 }
 print('قراءة بحثية من الشموع · الأسعار مرجعية · لا تصدر المنصة أوامر تداول',right,y,23,colors.muted);
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
 if(!blob)throw Error('PNG unavailable');
 const url=URL.createObjectURL(blob);
 const link=document.createElement('a');
 link.href=url;
 link.download=['ICT',o.symbol,o.frame+'m',o.formedAt].join('-').replace(/[^a-z0-9-]/gi,'-')+'.png';
 document.body.append(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),60000);
}
const quoteFreshMs=15000;
function freshCardQuote(quote,now){
 return quote&&Number.isSafeInteger(quote.at)&&quote.at<=now&&now-quote.at<quoteFreshMs&&
  Number.isFinite(quote.bid)&&Number.isFinite(quote.ask)&&quote.bid>0&&quote.ask>quote.bid;
}
function writeCardQuote({element,plan,risk},market,quote){
 if(!quote){
  element.textContent='لا يتوفر سعر Bid/Ask حديث؛ تبقى مستويات البطاقة مرجعية.';
  return;
 }
 const buy=plan.side==='BUY';
 const price=buy?quote.ask:quote.bid;
 const distance=Math.abs(price-plan.entry)/risk;
 const relative=price===plan.entry?'عند الدخول':price>plan.entry?'فوق الدخول':'تحت الدخول';
 element.textContent=[
  'المسافة الحالية إلى الدخول · '+distance.toFixed(2)+'R '+relative,
  (buy?'Ask ':'Bid ')+money(price),market==='crypto'?'Bybit':'Biquote',
  new Date(quote.at).toISOString().slice(0,19).replace('T',' ')+' UTC'
 ].join(' · ');
}
function updateCardQuoteRows(rows,market,quote){
 clearTimeout(cardQuoteExpiry);
 const now=Date.now(),fresh=freshCardQuote(quote,now);
 for(const row of rows)writeCardQuote(row,market,fresh?quote:null);
 if(fresh&&rows.length)cardQuoteExpiry=setTimeout(()=>updateCardQuoteRows(rows,market,null),quote.at+quoteFreshMs-now);
}
function fetchCardQuote(market,symbol){
 return market==='crypto'?live.fetchBook(symbol):traditional.getQuote(traditional.resolve(market,symbol));
}
function addBatchQuoteButton(actions,row){
 const button=node('button','تحديث السعر',actions,'secondary');button.type='button';button.dataset.ictIcon='refresh';
 let expiry;
 button.addEventListener('click',async()=>{
  button.disabled=true;
  clearTimeout(expiry);
  row.element.textContent='جارٍ تحديث السعر…';
  const {market,symbol}=row.plan;
  try{
   const quote=await fetchCardQuote(market,symbol);
   const now=Date.now(),fresh=freshCardQuote(quote,now);
   writeCardQuote(row,market,fresh?quote:null);
   if(fresh&&row.element.isConnected)expiry=setTimeout(()=>writeCardQuote(row,market,null),quote.at+quoteFreshMs-now);
  }catch{writeCardQuote(row,market,null);}
  finally{button.disabled=false;}
 });
}
const chartSnapshots=new WeakMap();

function drawEvidenceCandles(canvas,slots,{marks,zone,stop,pivot}){
 const bars=slots.filter(Boolean);
 const ctx=canvas.getContext('2d');
 if(!ctx||!bars.length)return;
 const style=getComputedStyle(canvas);
 const color=key=>style.getPropertyValue(key).trim();
 const width=canvas.width,height=canvas.height,plotWidth=width-76;
 const values=bars.flatMap(bar=>[bar.low,bar.high]);
 for(const level of [zone?.low,zone?.high,stop,pivot])if(Number.isFinite(level))values.push(level);
 const min=Math.min(...values),max=Math.max(...values),span=max-min||max*.002;
 const y=value=>18+(max-value)*(height-36)/span;
 const step=(plotWidth-18)/slots.length,x=i=>10+step*(i+.5);
 ctx.clearRect(0,0,width,height);
 ctx.font='15px sans-serif';
 for(let i=0;i<4;i++){
  const value=max-span*i/3;
  ctx.strokeStyle=color('--preview-line');
  ctx.beginPath();ctx.moveTo(8,y(value));ctx.lineTo(plotWidth,y(value));ctx.stroke();
  ctx.fillStyle=color('--preview-muted');
  ctx.fillText(Number(value.toPrecision(6)).toString(),plotWidth+5,y(value)+5,69);
 }
 if(zone&&Number.isFinite(zone.low)&&Number.isFinite(zone.high)){
  ctx.globalAlpha=.17;ctx.fillStyle=color('--preview-accent-ink');
  const start=x(Math.max(0,slots.findIndex(bar=>bar?.start>=zone.from)));
  ctx.fillRect(start,y(zone.high),plotWidth-start,Math.max(2,y(zone.low)-y(zone.high)));
  ctx.globalAlpha=1;
 }
 for(const [level,ink] of [[stop,color('--preview-down')||'#e65f76'],[pivot,color('--preview-muted')]]){
  if(!Number.isFinite(level))continue;
  ctx.strokeStyle=ink;ctx.setLineDash([5,4]);
  ctx.beginPath();ctx.moveTo(8,y(level));ctx.lineTo(plotWidth,y(level));ctx.stroke();ctx.setLineDash([]);
 }
 slots.forEach((bar,i)=>{
  if(!bar)return;
  const marked=marks.has(bar.start);
  ctx.fillStyle=ctx.strokeStyle=marked?color('--preview-accent-ink'):
   bar.close>=bar.open?color('--preview-muted'):color('--preview-down')||'#e65f76';
  ctx.beginPath();ctx.moveTo(x(i),y(bar.high));ctx.lineTo(x(i),y(bar.low));ctx.stroke();
  const body=Math.min(10,step*.65);
  ctx.fillRect(x(i)-body/2,y(Math.max(bar.open,bar.close)),body,Math.max(2,Math.abs(y(bar.open)-y(bar.close))));
  if(marked)ctx.fillRect(x(i)-2,5,4,5);
 });
}

function addEvidenceChart(parent,plan,snapshot){
 if(!snapshot?.segments.length)return;
 const ms=structure.FRAME_MS[plan.frame];
 const ownMarks=(plan.modelEvidence||[]).filter(Number.isFinite);
 const matches=(plan.smt?.status==='matched'?(plan.smt.matches||[plan.smt]):[])
  .filter(match=>snapshot.references.has(match.symbol));
 const detail=node('details','',parent,'dc-evidence-chart');
 node('summary','شاهد الدليل على الشارت',detail);
 const content=node('div','',detail,'dc-evidence-content');
 let selected=0;
 const render=()=>{
  if(!detail.open)return;
  const match=matches[selected];
  const anchor=match?match.at-ms:ownMarks[0]??plan.formedAt-ms;
  const segment=snapshot.segments.find(group=>group.some(bar=>bar.start===anchor))||snapshot.segments.at(-1);
  const index=segment.findIndex(bar=>bar.start===anchor);
  const start=index<0?Math.max(0,segment.length-40):Math.max(0,index-27);
  const bars=segment.slice(start,start+40);
  content.replaceChildren();
  node('p',plan.source+' · '+plan.frame+' د · شموع مغلقة وقت الفحص',content,'dc-muted');
  if(matches.length>1){
   const label=node('label','الأصل المقارن ',content);
   const select=node('select','',label);
   matches.forEach((entry,i)=>{const option=node('option',entry.symbol,select);option.value=String(i)});
   select.value=String(selected);
   select.addEventListener('change',()=>{selected=Number(select.value);render();content.querySelector('select')?.focus()});
  }
  const plots=node('div','',content,'dc-evidence-plots');
  const addPlot=(symbol,slots,options)=>{
   const figure=node('figure','',plots);
   node('figcaption',symbol,figure);
   const canvas=node('canvas','',figure);
   canvas.width=520;canvas.height=214;
   canvas.setAttribute('role','img');
   canvas.setAttribute('aria-label','شموع '+symbol+' على إطار '+plan.frame+' دقيقة');
   drawEvidenceCandles(canvas,slots,options);
   const time=new Intl.DateTimeFormat('ar-EG',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Gaza'});
   node('small',time.format(bars[0].start)+' – '+time.format(bars.at(-1).start+ms)+' · توقيت فلسطين',figure,'dc-muted');
  };
  const marks=new Set(ownMarks);
  if(match)marks.add(anchor);
  if(plan.research?.phase==='confirmed_research')marks.add(plan.research.at-ms);
  const zone=plan.zone&&plan.formedAt<=bars.at(-1).start+ms?{...plan.zone,from:plan.formedAt-ms}:null;
  addPlot(plan.symbol,bars,{marks,zone,stop:plan.stop,pivot:match?.level});
  if(match){
   const byTime=snapshot.references.get(match.symbol);
   const peer=bars.map(bar=>byTime.get(bar.start));
   if(peer.some(Boolean))addPlot(match.symbol,peer,{marks:new Set([anchor]),pivot:match.peerLevel});
   const ownSide=plan.side==='BUY'?'القاع':'القمة';
   const peerSide=(plan.side==='BUY')!==Boolean(match.inverse)?'القاع':'القمة';
   node('p',match.peerBroke?
    match.symbol+' تجاوز '+peerSide+'، بينما حافظ '+plan.symbol+' على '+ownSide+'.':
    plan.symbol+' تجاوز '+ownSide+'، بينما حافظ '+match.symbol+' على '+peerSide+'.',content);
  }
  const legend=[
   bars.some(bar=>marks.has(bar.start))?'النقاط الليمونية تحدد شموع الأدلة في النافذة.':'',
   zone?'المنطقة المظللة هي منطقة إعادة الاختبار.':'',
   Number.isFinite(plan.stop)?'الخط الأحمر مستوى الإبطال '+money(plan.stop)+'.':'',
   match?'الخط الرمادي هو القاع أو القمة المرجعية لكل أصل.':''
  ].filter(Boolean);
  node('p',legend.join(' '),content,'dc-muted');
 };
 detail.addEventListener('toggle',render);
 detail.addEventListener('ict:redraw-evidence',render);
}
document.documentElement.addEventListener('ict:themechange',()=>{
 for(const detail of root.querySelectorAll('.dc-evidence-chart[open]'))detail.dispatchEvent(new Event('ict:redraw-evidence'));
});

function card(parent,o,origin,{quoteRows,batchQuote=false,freshUntil,chartSnapshot}={}){
 const status=phases[o.research?.phase]||'رصد بحثي';
 const c=block('',parent);
 c.classList.add('dc-wide','dc-result-card');
 const heading=c.querySelector('h3');
 const identity=node('span','',heading,'dc-result-identity');
 node('bdi',o.symbol,identity);
 node('span',o.frame+' د · '+(o.side==='BUY'?'شراء':o.side==='SELL'?'بيع':o.side),identity);
 const badge=node('span',status,heading,'dc-result-phase');
 badge.dataset.phase=o.research?.phase||'observed';
 const source=[origin,types[o.marketType],o.source].filter(Boolean).join(' · ');
 const match=o.modelMatches?.find(item=>item.type!=='composite')||o.modelMatches?.[0];
 const model=match?.label||modelLabels[o.modelType];
 const summary=node('dl','',c,'dc-opportunity-summary');
 const reason=model||'نموذج بحثي رُصد في الشموع المفحوصة';
 const why=node('div','',summary);
 node('dt','سبب الظهور',why);
 const reasonValue=node('dd',reason,why);
 if(o.smt?.status==='matched'){
  const peers=(o.smt.matches||[o.smt]).map(item=>item.symbol).join('، ');
  node('small','SMT '+(o.side==='BUY'?'صعودي':'هبوطي')+' مع '+peers,reasonValue);
 }
 const next=node('div','',summary);
 node('dt','بانتظار',next);
 node('dd',o.research?.phase==='awaiting_confirmation'
  ?'تحقّق شرط التأكيد في شمعة مغلقة.'
  :o.waiting?.[0]||'الشرط التالي غير متاح ضمن هذه النتيجة.',next);
 const invalidation=node('div','',summary);
 node('dt','الإبطال',invalidation);
 const invalidationValue=node('dd','',invalidation);
 if(Number.isFinite(o.stop)){
  node('span',o.side==='BUY'?'هبوط دون ':o.side==='SELL'?'صعود فوق ':'المستوى المرجعي ',invalidationValue);
  node('bdi',money(o.stop),invalidationValue);
 }else invalidationValue.textContent='مستوى الإبطال غير متاح.';
 if(o.blocks?.[0])node('p',o.blocks[0],c,'dc-result-caution');
 const freshness=node('p','',c,'dc-result-freshness dc-muted');
 if(Number.isFinite(freshUntil)&&freshUntil>Date.now()){
  freshness.dataset.freshUntil=freshUntil;
  freshness.hidden=true;
 }else{
  freshness.textContent=Number.isFinite(freshUntil)?'شموع الدخول قديمة؛ هذه النتيجة تخص وقت الفحص.':'حداثة شموع الدخول غير متاحة.';
 }
 addEvidenceChart(c,o,chartSnapshot);
 const details=node('details','',c,'dc-result-details');
 node('summary','الأدلة والتوقيت والمصدر',details);
 node('p',source,details,'dc-result-source');
 if(match?.evidence)node('p','دليل النموذج: '+match.evidence,details,'dc-muted');
 const tradingView=traditional.tradingViewLink(o.market,o.symbol,o.frame);
 if(tradingView){
  const label=tradingView.ticker?'فتح الشارت على TradingView · '+tradingView.ticker:'صفحة الرمز على TradingView · '+o.symbol;
  const row=node('p','',details,'dc-result-chart'),link=node('a',label,row);
  link.dataset.ictIcon='markets';
  link.href=tradingView.url;
  link.target='_blank';
  link.rel='noopener noreferrer';
 }
 node('p','الرصد: '+dual(o.detectedAt)+(o.lastCompleteAt?' | آخر إغلاق: '+dual(o.lastCompleteAt):''),details);
 if(o.research)node('p','وقت الحالة: '+dual(o.research.at)+' | تكوّن: '+dual(o.formedAt),details);
 if(o.research?.phase==='confirmed_research')node('p','التنفيذ يتطلب تحققًا مستقلًا.',details);
 const risk=Math.abs(o.entry-o.stop);
 const canQuote=(quoteRows||batchQuote)&&Number.isFinite(o.entry)&&o.entry>0&&Number.isFinite(risk)&&risk>0&&['BUY','SELL'].includes(o.side);
 const quoteRow=canQuote?{element:node('p','Bid/Ask حديث غير متاح؛ المستويات مرجعية.',c,'dc-muted dc-result-quote'),plan:o,risk}:null;
 if(quoteRow&&quoteRows)quoteRows.push(quoteRow);
 if(quoteRow&&batchQuote)quoteRow.element.setAttribute('role','status');
 const confirmationDistance=confirmationDistanceLabel(o);
 if(confirmationDistance)node('p',confirmationDistance,details,'dc-muted');
 const levels=node('div','',c,'dc-levels');
 const zoneRow=[o.modelType==='turtle-soup'?'المستوى المسترد':o.modelType==='ifvg'?'منطقة IFVG':o.modelType==='ote'?'منطقة OTE':o.modelType==='breaker'?'منطقة Breaker':o.modelType==='amd'?'حد التراكم':'منطقة FVG',o.modelType==='turtle-soup'?money(o.entry):o.zone?money(o.zone.low)+' — '+money(o.zone.high):'غير متاحة'];
 const levelRows=[
  ['دخول مرجعي',money(o.entry)],['وقف هيكلي مرجعي',money(o.stop)],
  [o.liquidity?'هدف السيولة':'هدف مرجعي',money(o.target)],
  ['العائد إلى المخاطرة',Number.isFinite(o.rr)?o.rr.toFixed(2)+'R':'غير متاح']
 ];
 c.insertBefore(levels,details);
 if(quoteRow)c.insertBefore(quoteRow.element,details);
 for(const [name,value] of levelRows){
  const el=node('div','',levels);node('small',name,el);node('strong',value,el);
 }

 node('p',zoneRow.join(' · '),details,'dc-muted');
 if(o.smt?.status==='matched'){
  const bullish=o.side==='BUY';
  for(const match of o.smt.matches||[o.smt]){
   const peerExtreme=(bullish!==Boolean(match.inverse))?'القاع':'القمة';
   node('p','SMT '+(bullish?'صعودي':'هبوطي')+' مع '+match.symbol+' · '+o.frame+' د · '+dual(match.at),details);
   const ownExtreme=bullish?'القاع':'القمة';
   const comparison=match.peerBroke
    ?match.symbol+' تجاوز '+peerExtreme+' عند '+money(match.peerLevel)+'، وحافظ '+o.symbol+' على '+ownExtreme+' عند '+money(match.level)
    :o.symbol+' تجاوز '+ownExtreme+' عند '+money(match.level)+'، وحافظ '+match.symbol+' على '+peerExtreme+' عند '+money(match.peerLevel);
   node('p',comparison+(match.inverse?' · مقارنة عكسية.':'.'),details,'dc-muted');
  }
  if(o.smt.partial)node('p','تعذّر تقييم بعض أزواج المقارنة بسبب نقص الشموع المتزامنة.',details,'dc-muted');
 }else if(o.smt?.status==='none')node('p','لم تُرصد مطابقة SMT وفق شروط المقارنة.',details,'dc-muted');
 else if(o.smt?.status==='unavailable'){
  const reasons={
   no_sweep:'هذا النموذج لا يتضمن شمعة سحب سيولة صالحة للمقارنة.',
   asset_history:'الشموع السابقة للأصل غير كافية أو غير متصلة.',
   reference_history:'شموع المقارنة من مزوّد الأصل غير متاحة أو غير متزامنة.',
   weak_correlation:'الأزواج المتاحة لم تحقق حد الارتباط المطلوب خلال نافذة الفحص.',
   no_peer:'لا يتوفر أصل مقارن لهذه الأداة في دليل الفئة.'
  };
  node('p','تعذّر تقييم SMT. '+reasons[o.smt.reason],details,'dc-muted');
 }
 if(o.stopLiquidity)node('p',
  (o.side==='BUY'?'الوقف أسفل ':'الوقف أعلى ')+(o.stopLiquidity.type==='sweep'?'ذيل سحب السيولة':o.side==='BUY'?'قاع مؤكّد':'قمة مؤكّدة')+
  ' · '+money(o.stopLiquidity.level)+' · '+dual(o.stopLiquidity.at),details);
 if(o.liquidity)node('p',
  (o.side==='BUY'?'سيولة فوق قمة مؤكدة':'سيولة تحت قاع مؤكد')+' · '+(o.liquidity.frame==='D'?'يومي':o.liquidity.frame+' د')+
   ' · '+dual(o.liquidity.at)+' | منتصف النطاق '+money(o.midpoint),details);
 if(o.dealingRange)node('p',(o.modelType==='turtle-soup'?'نطاق السحب إلى MSS ':o.modelType==='ifvg'?'نطاق انقلاب الفجوة ':'نطاق حركة السحب والإزاحة ')+money(o.dealingRange.low)+' — '+money(o.dealingRange.high)+' · إغلاق MSS '+dual(o.dealingRange.displacementAt+structure.FRAME_MS[o.frame]),details);
 if(o.interveningLiquidity)node('p','سيولة أقرب قبل الهدف: '+money(o.interveningLiquidity.level)+' · '+o.interveningLiquidity.rr.toFixed(2)+'R',details);
 const evidence=(o.modelEvidence||[]).map((at,i)=>Number.isFinite(at)?['سحب السيولة','MSS',o.modelType==='ifvg'?'الفجوة الأصلية':'FVG'][i]+' · '+dual(at):null).filter(Boolean);
 if(evidence.length)node('p',evidence.join(' | '),details);
 if(o.modelMatches?.length){
  node('h4','النماذج المطابقة',details);
  const list=document.createElement('ul');details.append(list);
  for(const match of o.modelMatches)node('li',[match.label,match.evidence].filter(Boolean).join(' · '),list);
 }
 if(o.evidence?.length){node('h4','أدلة السياق الأعلى',details);const ul=document.createElement('ul');details.append(ul);o.evidence.forEach(s=>node('li',s,ul))}
 const notes=[...(o.blocks||[]),...(o.waiting||[])].filter(text=>text!==reason&&text!==o.blocks?.[0]);
 if(notes.length){const list=node('ul','',details);for(const text of notes)node('li',text,list);}
 const footer=node('footer','',c,'dc-result-footer');
 const actions=node('div','',footer,'dc-result-controls');
 actions.setAttribute('role','group');
 actions.setAttribute('aria-label','إجراءات الفرصة');
 if(quoteRow&&batchQuote)addBatchQuoteButton(actions,quoteRow);
 if(outcomeEngine?.levelsValid(o)&&Number.isSafeInteger(o.detectedAt)&&o.id&&
    (o.market==='crypto'&&o.marketType==='PERPETUAL'||Object.hasOwn(traditional.MARKETS,o.market))){
  const pin=node('button','حفظ في سجل الفرص',actions,'secondary');
  pin.type='button';pin.dataset.ictIcon='bookmark';
  const id=JSON.stringify([o.market,o.symbol,o.frame,o.id]);
  if(savedPlans().some(plan=>plan.id===id))pin.textContent='عرض في سجل الفرص';
  pin.addEventListener('click',()=>{
   const {market,symbol,frame,side,entry,stop,target,source,detectedAt}=o;
   try{
    const plans=savedPlans();
    if(!plans.some(plan=>plan.id===id))writePlans([{id,market,symbol,frame,side,entry,stop,target,source,detectedAt},...plans].slice(0,30));
    pin.textContent='عرض في سجل الفرص';renderSavedPlans();
    $('saved-opportunities').scrollIntoView({block:'start'});
   }catch{feedback.textContent='تعذّر حفظ الفرصة في المتصفح.';}
  });
 }
 const save=node('button','حفظ البطاقة كصورة',actions,'secondary');save.type='button';save.dataset.ictIcon='install';
 const resources=node('nav','',details,'dc-result-resources');
 resources.setAttribute('aria-label','مراجع النموذج');
 const [lessonId,researchId]=modelResources(o);
 const lesson=node('a','شرح النموذج أو مفهومه',resources);
 lesson.href='./?lesson='+encodeURIComponent(lessonId)+'#academy';
 lesson.dataset.ictIcon='ict';
 const research=node('a','أمثلة واختبارات تاريخية',resources);
 research.href='research.html#'+researchId;
 research.dataset.ictIcon='research';
 const feedback=node('p','',footer,'dc-result-feedback dc-muted');feedback.setAttribute('role','status');
 save.addEventListener('click',async()=>{
  save.disabled=true;feedback.textContent='';
  try{
   await saveCardImage(o,source,levelRows,status,evidence,zoneRow,reason);
   feedback.textContent='تم تجهيز صورة البطاقة للتنزيل.';
  }catch{feedback.textContent='تعذر حفظ الصورة. جرّب مرة أخرى.';}
  finally{save.disabled=false;}
 });
 return c;
}
setInterval(()=>{
 for(const el of root.querySelectorAll('.dc-result-freshness[data-fresh-until]')){
  if(Date.now()<Number(el.dataset.freshUntil))continue;
  delete el.dataset.freshUntil;
  el.textContent='شموع الدخول قديمة؛ هذه النتيجة تخص وقت الفحص.';
  el.hidden=false;
 }
},5000);
const backgroundOutput=$('dc-background-output');
let backgroundTimer;
root.addEventListener('ict:background-scanned',e=>{
 clearTimeout(backgroundTimer);
 clear(backgroundOutput);
 const {entries,message}=e.detail;
 if(!entries.length){
  const empty=block('المراقبة المجدولة',backgroundOutput);empty.classList.add('dc-wide');
  node('p',message,empty);
  return;
 }
 for(const o of api.latestByAsset(entries))card(backgroundOutput,o,'مراقبة مجدولة',{freshUntil:o.lastCompleteAt+3*Number(o.frame)*60000});
 const expires=Math.min(...entries.map(o=>o.lastCompleteAt+3*Number(o.frame)*60000));
 backgroundTimer=setTimeout(()=>root.dispatchEvent(new CustomEvent('ict:background-scanned',{detail:{
  entries:entries.filter(o=>Date.now()<o.lastCompleteAt+3*Number(o.frame)*60000),
  message:'انتهت حداثة الشموع المعروضة؛ بانتظار تقرير جديد.'
 }})),Math.max(0,expires-Date.now()));
});
function resultFilter(parent,label,all,options){
 const select=node('select','',node('label',label,parent));
 select.setAttribute('aria-label',label);
 node('option',all,select).value='';
 for(const option of options)node('option',option.textContent,select).value=option.value;
 return select;
}
function makeSmtFilter(parent){
 return resultFilter(parent,'دليل SMT','جميع الفرص',[
  {value:'matched',textContent:'رُصد SMT'},
  {value:'none',textContent:'لم يُرصد SMT'},
  {value:'unavailable',textContent:'تعذّر تقييم SMT'}
 ]);
}
function matchesSmt(plan,filter){return !filter?.value||plan.smt?.status===filter.value}
function addResetButton(parent,label,reset){
 const button=node('button',label,parent,'secondary dc-filter-reset');
 button.type='button';
 button.dataset.ictIcon='refresh';
 button.addEventListener('click',reset);
 return button;
}
function resetScanFilters(parent){
 if(!modelPhase.value&&!modelType.value)return;
 addResetButton(parent,'مسح نوع النموذج والحالة',()=>{
  modelType.value='';
  modelPhase.value='';
  saveScanChoices();
  selectionChanged();
  setState('مُسحت فلاتر النموذج والحالة. اضغط فحص السوق للبحث مجددًا.');
  run.focus();
 });
}
function show(res,visible){
 clear(output);
 if(!visible.length){
  const empty=block('الأصول المطابقة: 0');empty.classList.add('dc-wide');
  node('p',modelPhase.value||modelType.value?'لم يُرصد نموذج حديث يطابق نوع النموذج والحالة المختارين.':'لم يُرصد نموذج حديث ضمن الشموع التي فُحصت.',empty);
  resetScanFilters(empty);
 }
 const info=block('حالة الفحص ومصادره');info.classList.add('dc-wide');node('p','الأصل: '+res.symbol+' | المصدر: '+res.source+' | إطار الدخول '+res.frame+' دقائق | الشموع المستخدمة: '+res.sourceBars,info);node('p','وقت الفحص: '+dual(res.checkedAt)+' | آخر إغلاق لإطار الفرصة: '+(res.lastCompleteAt?dual(res.lastCompleteAt):'غير متاح'),info);
 const quote=node('p','Bid/Ask حديث غير متاح لهذه القراءة. مستويات الفرصة مرجعية.',info);
 if(res.book&&res.book.at<=res.checkedAt&&res.checkedAt-res.book.at<=15000){
  quote.textContent=(res.market==='crypto'?'دفتر Bybit العام':'تسعير Biquote المرجعي')+' · Bid '+money(res.book.bid)+' | Ask '+money(res.book.ask)+' | '+dual(res.book.at);
  quoteExpiry=setTimeout(()=>{quote.textContent='انتهت حداثة قراءة Bid/Ask؛ أعد الفحص للحصول على تسعير جديد.'},Math.max(0,res.book.at+15000-Date.now()));
 }
node('p','آخر إغلاق ساعة مرجعي: '+(res.price==null?'غير متاح':money(res.price))+' | '+(res.priceAt?dual(res.priceAt+3600000):'بيانات الساعة متأخرة'),info);
 const ctx=block('السياق بنيويورك');const day=res.context?.previousDay||{};node('p','PDH: '+money(day.high)+' | PDL: '+money(day.low),ctx);const weekly=res.context?.priorWeek||res.providerWeek;
 node('p',weekly?'PWH: '+money(weekly.high)+' | PWL: '+money(weekly.low):'بيانات الأسبوع السابق غير كافية لحساب PWH/PWL',ctx);
 if(!res.context?.priorWeek&&res.providerWeek)node('p','مرجع الأسبوع السابق من الشموع اليومية لـ '+(res.market==='crypto'?'Bybit':'Biquote')+' بتواريخ UTC · '+res.providerWeek.key,ctx);
 node('p','نظام اليوم: '+(res.context?.sourceDay||'غير متاح'),ctx);
 const safety=block('بوابات جودة البيانات والأخبار');const checks=[...res.blocks,...res.warnings];node('p',checks.length?'ملاحظات توقف اعتماد الخطة أو تحد من الوثوق:':'الفحوص العامة متاحة؛ كل نموذج يخضع أيضًا لشروطه الخاصة.',safety);if(checks.length){const ul=document.createElement('ul');safety.append(ul);checks.forEach(x=>node('li',x,ul))}if(res.nearbyNews.length){const ul=document.createElement('ul');safety.append(ul);res.nearbyNews.forEach(x=>node('li',x.title+' · '+dual(x.when),ul))}
 const quoteRows=[];
 if(visible.length){
  const filterPanel=node('div','',output,'dc-card dc-wide dc-form dc-result-filters');
  info.before(filterPanel);
  const smtFilter=makeSmtFilter(filterPanel);
  restoreChoice(smtFilter,searchSettings.singleSmt);
  const empty=node('p','',filterPanel,'dc-muted dc-filter-status');
  empty.setAttribute('role','status');
  const reset=addResetButton(filterPanel,'مسح فلتر النتائج',()=>{
   smtFilter.value='';
   smtFilter.dispatchEvent(new Event('change',{bubbles:true}));
   smtFilter.focus();
  });
  const cards=res.opportunities.map(o=>({opportunity:o,element:card(output,{
   ...o,frame:res.frame,source:res.source,marketType:res.market==='crypto'?'PERPETUAL':'PROVIDER_NATIVE',
   detectedAt:res.checkedAt,lastCompleteAt:res.lastCompleteAt
  },'فحص يدوي',{quoteRows,freshUntil:res.entryFreshUntil,chartSnapshot:chartSnapshots.get(res)})}));
  const updateCards=()=>{
   const [selected]=api.latestByAsset(res.opportunities.filter(o=>matchesSmt(o,smtFilter)));
   for(const {opportunity,element} of cards)element.hidden=opportunity!==selected;
   empty.textContent=selected?'الأصول المطابقة: 1 من 1':'الأصول المطابقة: 0 من 1 · لا توجد فرصة تطابق الفلتر.';
   reset.hidden=!smtFilter.value;
  };
  smtFilter.addEventListener('change',()=>{searchSettings.singleSmt=smtFilter.value;saveSearchSettings();updateCards()});
  for(const {element} of cards)info.before(element);
  updateCards();
 }
 res.updateCardQuotes=quote=>updateCardQuoteRows(quoteRows,res.market,quote);
 res.updateCardQuotes(res.book);
 const note=block('حدود هذا الإصدار');note.classList.add('dc-wide');node('p',res.disclaimer,note);node('p','لا يتم تداول آلي ولا حفظ توصية كصفقة منفذة. المراقبة اليدوية المتكررة تعمل أثناء فتح الصفحة. سعر المرجع آخر إغلاق شمعة، وليس Bid/Ask مباشرًا.',note);
}
async function loadNews(signal){
 try{
  const timeout=AbortSignal.timeout(12000);
  const fetchSignal=signal?AbortSignal.any([signal,timeout]):timeout;
  const news=await econ.loadEvents((url,options={})=>fetch(url,{...options,signal:fetchSignal}));
  if(!Array.isArray(news?.events))throw Error('استجابة غير صالحة');
  return news;
 }catch(error){
  return {events:[],feedsLoaded:0,failures:['تعذّر التحقق من الأخبار: '+error.message]};
 }
}
async function getCandles(market,contract,tf,signal,requests=new Map(),weeklyReference=false){
 const higher=api.contextFrame(tf);
 const instrument=market==='crypto'?null:traditional.resolve(market,contract);
 const history=(interval,limit)=>instrument?traditional.get(instrument,traditional.FRAME_BY_MINUTES[interval],{limit,signal}):live.fetchHistory({symbol:contract,interval,limit,signal});
 const cached=(interval,limit)=>{
  if(!requests.has(interval))requests.set(interval,history(interval,interval==='240'?250:limit));
  return requests.get(interval);
 };
 const hourlyRequest=cached('60',1000);
 const [hourly,entryBars,higherCandles,weeklyDaily]=await Promise.all([
  hourlyRequest.catch(()=>[]),tf==='60'?hourlyRequest:cached(tf,250),
  (higher==='60'?hourlyRequest:cached(higher,120)).catch(()=>[]),
  weeklyReference?cached('D',higher==='D'?120:15).catch(()=>[]):[]
 ]);
 return {hourly,entryBars,higherCandles,weeklyDaily};
}
function inspectContract(market,contract,tf,{entryBars,hourly,higherCandles,weeklyDaily},news,batch=false,allModels=false){
 const now=Date.now();
 const res=api.inspect({market,symbol:contract,frame:tf,candles15:entryBars,candles60:hourly,higherCandles,
  rollHour:Number(roll.value),displayCompleteModels:true,includeTurtleSoup:true,includeIfvg:true,newsChecked:news.feedsLoaded>0,
  newsCovered:econ.scheduleCovers(news.parts||[],now),eventFeedsLoaded:news.feedsLoaded,events:news.events,now,
  structureEngine:structure,signalEngine:signal,contextEngine:context,scenarioEngine:scenario,advancedEngine:window.ICTAdvancedValidation4C4});
 if(weeklyDaily?.length&&!res.context?.priorWeek)res.providerWeek=context.priorProviderWeek(weeklyDaily,now,market);
 if(news.failures?.length)res.warnings.push('تعذر تحميل بعض الأجندات: '+news.failures.join('؛ '));
 const selectedPhase=allModels?'':modelPhase.value;
 res.opportunities=res.opportunities.filter(plan=>{
  const phase=plan.research?.phase;
  return Object.hasOwn(phases,phase)&&(!selectedPhase||phase===selectedPhase);
 });
 if(res.opportunities.length){
  const bars=structure.normalize(entryBars,tf,now).segments.at(-1)||[];
  const index=new Map(bars.map((bar,i)=>[bar.start,i]));
  for(const plan of res.opportunities){
   plan.modelMatches=matchingModels(plan,bars,index,tf);
   if(plan.research?.phase!=='confirmed_research')continue;
   const candle=bars[index.get(plan.research.at-structure.FRAME_MS[tf])];
   const risk=Math.abs(plan.entry-plan.stop);
   if(candle&&risk>0)plan.confirmationDistanceR=Math.abs(candle.close-plan.entry)/risk;
  }
  if(!allModels&&modelType.value)res.opportunities=res.opportunities.filter(plan=>plan.modelMatches.some(match=>match.type===modelType.value));
 }
 if(batch)for(const plan of res.opportunities)plan.blocks.push('الفحص الجماعي بحثي؛ افحص الأصل منفردًا للتحقق من قراءة Bid/Ask ومتابعة السعر.');
 return res;
}
async function addSmtEvidence(result,entryBars,requests,abortSignal){
 if(!result.opportunities.length)return;
 const normalized=structure.normalize(entryBars,result.frame,result.checkedAt);
 const snapshot={segments:normalized.segments,references:new Map()};
 chartSnapshots.set(result,snapshot);
 const ms=structure.FRAME_MS[result.frame];
 if(!result.opportunities.some(plan=>api.smtSweepAt(plan,ms)!==null)){
  for(const plan of result.opportunities)plan.smt=api.smtEvidence(plan,[],new Map(),ms);
  return;
 }
 const normalize=bars=>structure.normalize(bars,result.frame,result.checkedAt).rows;
 const peers=api.smtPeers(result.symbol,result.market);
 const references=new Map(await Promise.all(peers.map(async peer=>{
  const key=result.market+':'+peer+':'+result.frame;
  const cached=requests.get(key);
  if(!cached||cached.close!==result.lastCompleteAt){
   const rows=Promise.resolve().then(()=>{
    if(result.market==='crypto')return live.fetchHistory({symbol:peer,interval:result.frame,limit:250,signal:abortSignal});
    const instrument=traditional.resolve(result.market,peer);
    return traditional.get(instrument,traditional.FRAME_BY_MINUTES[result.frame],{limit:250,signal:abortSignal});
   }).catch(()=>[]);
   requests.set(key,{close:result.lastCompleteAt,rows});
  }
  return [peer,normalize(await requests.get(key).rows)];
 })));
 for(const plan of result.opportunities){
  plan.smt=api.smtEvidence(plan,normalized.rows,references,ms);
  if(plan.smt.status!=='matched')continue;
  for(const match of plan.smt.matches||[plan.smt]){
   if(!snapshot.references.has(match.symbol))
    snapshot.references.set(match.symbol,new Map(references.get(match.symbol).map(bar=>[bar.start,bar])));
  }
 }
}
function cancelGroupedScan(){batchController?.abort()}
async function scanBatch(){
 const market=selectedMarket(),isCrypto=market==='crypto';
 const allAssets=symbol.value==='all';
 if(busy||(isCrypto&&allAssets&&!catalogLoaded)||!symbol.value)return;
 const assets=allAssets?(isCrypto?[...crypto]:traditional.listed(market).map(([symbol])=>symbol)):[symbol.value];
 const frames=frame.value==='all'?entryFrames:[frame.value];
 const total=assets.length*frames.length,id=++generation;
 const venue=isCrypto?'Bybit':'Biquote';
 const controller=new AbortController(),{signal}=controller;
 batchController=controller;
 busy=true;
 run.disabled=true;
 cancelBatch.hidden=false;
 clearScan();
 clear(output);
 const results=block('نتائج الفحص الجماعي',output);
 node('p',modelType.selectedOptions[0].textContent+' · حالة النموذج: '+(phases[modelPhase.value]||'جميع الحالات')+' · اختر أصلًا منفردًا لمتابعة سعره.',results);
 const filterControls=node('div','',results);
 filterControls.hidden=true;
 const filters=node('div','',filterControls,'dc-form dc-result-filters');
 filters.setAttribute('role','group');
 filters.setAttribute('aria-label','فلترة نتائج الفحص الجماعي');
 const addFilter=(label,all,options)=>resultFilter(filters,label,all,options);
 const phaseFilter=addFilter('الحالة','جميع الحالات',[...modelPhase.options].filter(o=>o.value));
 const frameFilter=addFilter('إطار الدخول','كل الأطر الزمنية',[...frame.options].filter(o=>frames.includes(o.value)));
 const typeFilter=addFilter('نوع النموذج','جميع النماذج',[...modelType.options].filter(o=>o.value));
 const sideFilter=addFilter('اتجاه الصفقة','شراء وبيع',[
  {value:'BUY',textContent:'شراء (BUY)'},
  {value:'SELL',textContent:'بيع (SELL)'}
 ]);
 const smtFilter=makeSmtFilter(filters);
 const sortOptions=[{value:'newest',textContent:'أحدث نموذج أولًا'}];
 const activityLabels={
  turnover:isCrypto?'قيمة التداول خلال 24 ساعة بالـ USDT':'قيمة التداول',
  volume:isCrypto?'حجم التداول خلال 24 ساعة بوحدات العملة الأساسية لكل عقد':'حجم التداول الفعلي في شموع الساعة المتاحة خلال آخر 24 ساعة',
  tickVolume:'عدد تحديثات السعر في شموع الساعة المتاحة خلال آخر 24 ساعة'
 };
 sortOptions.push(
  {value:'turnover',textContent:'الأعلى تداولًا خلال 24 ساعة'},
  {value:'volume',textContent:'الأعلى فوليوم خلال 24 ساعة'}
 );
 if(!isCrypto)sortOptions.push({value:'tickVolume',textContent:'الأكثر تحديثًا للسعر خلال 24 ساعة'});
 const sortFilter=addFilter('ترتيب النتائج','ترتيب الفحص',sortOptions);
 const choices={phase:phaseFilter,frame:frameFilter,type:typeFilter,side:sideFilter,smt:smtFilter,sort:sortFilter};
 for(const [key,select] of Object.entries(choices))restoreChoice(select,searchSettings.batch?.[market]?.[key]);
 const sortStatus=node('p','',filterControls,'dc-muted');
 if(sortStatus)sortStatus.setAttribute('role','status');
 const filterStatus=node('p','',filterControls,'dc-muted');
 filterStatus.setAttribute('role','status');
 const reset=addResetButton(filterControls,'مسح فلاتر النتائج',()=>{
  for(const select of Object.values(choices))select.value='';
  filters.dispatchEvent(new Event('change'));
  phaseFilter.focus();
 });
 const cardsByAsset=new Map();
 const smtRequests=new Map();
 const matchesFilter=item=>(!phaseFilter.value||item.phase===phaseFilter.value)&&
  (!frameFilter.value||item.frame===frameFilter.value)&&
  (!typeFilter.value||item.types.includes(typeFilter.value))&&
  (!sideFilter.value||item.opportunity.side===sideFilter.value)&&
  matchesSmt(item.opportunity,smtFilter);
 const visibleAssets=new Map();
 const updateAssetCards=(asset,cards)=>{
  const [visible]=api.latestByAsset(cards.filter(matchesFilter).map(item=>item.opportunity));
  for(const item of cards)item.element.hidden=item.opportunity!==visible;
  if(visible)visibleAssets.set(asset,visible);
  else visibleAssets.delete(asset);
 };
 const updateFilterStatus=()=>{
  filterStatus.textContent='الأصول المطابقة: '+visibleAssets.size+' من '+cardsByAsset.size+
   (visibleAssets.size?'':' · لا توجد نتائج تطابق الفلاتر المحددة.');
  reset.hidden=!Object.values(choices).some(select=>select.value);
 };
 let activityRequest,activity=isCrypto?null:{volume:new Map(),tickVolume:new Map()};
 const applySort=()=>{
  const metric=sortFilter.value,label=activityLabels[metric];
  const values=activity?.[metric];
  let order=[...cardsByAsset.keys()];
  if(values)order=live.rankByTradingActivity(order,values);
  if(sortFilter.value==='newest'){
   const formedAt=asset=>visibleAssets.get(asset)?.formedAt??0;
   order.sort((a,b)=>formedAt(b)-formedAt(a));
  }
  for(const asset of order)for(const item of cardsByAsset.get(asset))results.append(item.element);
  if(!label){sortStatus.textContent='';return;}
  if(!activity){sortStatus.textContent='جارٍ جلب بيانات التداول من Bybit…';return;}
  const covered=[...visibleAssets.keys()].filter(asset=>values?.has(asset)).length;
  sortStatus.textContent=covered
   ?label+(isCrypto?' من Bybit':' من Biquote')+(covered<visibleAssets.size?' · الأصول دون قراءة تظهر أخيرًا.':'.')
   :'لا تتوفر بيانات موثقة لهذا المقياس للنتائج المعروضة؛ تُعرض بترتيب الفحص.';
 };
 const ensureActivity=()=>{
  if(isCrypto&&activityLabels[sortFilter.value]&&!activityRequest){
   activityRequest=live.fetchTradingActivity24h().catch(()=>({})).then(values=>{
    activity=values;
    if(id===generation)applySort();
   });
  }
 };
 filters.addEventListener('change',()=>{
  searchSettings.batch={...searchSettings.batch,[market]:Object.fromEntries(Object.entries(choices).map(([key,select])=>[key,select.value]))};
  saveSearchSettings();
  for(const [asset,cards] of cardsByAsset)updateAssetCards(asset,cards);
  updateFilterStatus();
  ensureActivity();
  applySort();
 });
 let checked=0,failed=0,halted=false;
 const stopPattern=isCrypto?/^BYBIT_(?:HTTP_(?:403|429|451)|CODE_(?:10006|429))$/:/^Biquote: HTTP (?:403|429|451)$/;
 try{
  setState('جارٍ تحميل الأجندة للفحص الجماعي…');
  const news=await loadNews(signal);
  for(const asset of assets){
   const requests=new Map();
   for(const tf of frames){
    if(signal.aborted)break;
    setState('جارٍ فحص '+asset+' · '+tf+' د · '+(checked+failed+1)+' من '+total);
    try{
     const data=await getCandles(market,asset,tf,signal,requests);
     if(signal.aborted)break;
     const res=inspectContract(market,asset,tf,data,news,true);
     await addSmtEvidence(res,data.entryBars,smtRequests,signal);
     if(signal.aborted)break;
     checked++;
     root.dispatchEvent(new CustomEvent('ict:saved-opportunity-check',{detail:{market,symbol:asset,frame:tf,result:res,bars:data.entryBars}}));
     if(res.opportunities.length){
      if(!isCrypto){
       const totals=traditional.hourlyActivity(data.hourly,res.checkedAt);
       for(const [metric,value] of Object.entries(totals))activity[metric].set(asset,value);
      }
      const cards=cardsByAsset.get(asset)||[];
      cardsByAsset.set(asset,cards);
      for(const opportunity of res.opportunities){
       const element=card(results,{
        ...opportunity,frame:tf,source:res.source,marketType:isCrypto?'PERPETUAL':'PROVIDER_NATIVE',detectedAt:res.checkedAt,lastCompleteAt:res.lastCompleteAt
       },'فحص جماعي',{batchQuote:true,freshUntil:res.entryFreshUntil,chartSnapshot:chartSnapshots.get(res)});
       cards.push({element,opportunity,phase:opportunity.research?.phase,frame:tf,types:opportunity.modelMatches.map(match=>match.type)});
      }
      filterControls.hidden=false;
      updateAssetCards(asset,cards);
      updateFilterStatus();
      if(sortFilter.value){ensureActivity();applySort();}
     }
    }catch(error){
     if(signal.aborted)break;
     failed++;
     root.dispatchEvent(new CustomEvent('ict:saved-opportunity-check',{detail:{market,symbol:asset,frame:tf}}));
     if(stopPattern.test(error.message)){halted=true;break}
    }
   }
   if(halted||signal.aborted)break;
   if(checked+failed<total)await new Promise(resolve=>setTimeout(resolve,200));
  }
  if(id===generation){
   if(!cardsByAsset.size){
    node('p',checked?'الأصول المطابقة: 0 · لم يُرصد نموذج مطابق في الأصول التي اكتمل فحصها.':'لم يكتمل فحص أي أصل.',results);
    if(checked)resetScanFilters(results);
   }
   setState((halted?'توقف الفحص بسبب رفض '+venue+' أو حدود الطلبات. ':signal.aborted?'أُوقف الفحص. ':'انتهى الفحص. ')+
    'تم فحص '+checked+' من '+total+' (أصل × إطار) · أصول مطابقة '+cardsByAsset.size+
    ' · تعذّر '+failed+' · لم تُفحص '+(total-checked-failed),halted||failed>0);
  }
 }finally{
  batchController=null;
  busy=false;
  if(selectedMarket()!=='crypto')displayTraditionalCatalog();
  cancelBatch.hidden=true;
  run.disabled=!symbol.value;
 }
}
async function scan(auto=false){if(busy||(symbol.value==='all'||frame.value==='all')||auto&&document.hidden)return;if(!api||!live||!structure||!signal||!context||!scenario||!econ){setState('تعذّر تحميل أدوات فحص السوق. حدّث الصفحة وحاول مجددًا.',true);return}if(!symbol.value){setState('اختر أصلًا متاحًا.',true);return}
 const scanScope={market:selectedMarket(),symbol:symbol.value,frame:frame.value};
 const id=++generation,selection=[symbol.value,frame.value,roll.value].join('|');busy=true;run.disabled=true;clearScan();setState('جارٍ جلب شموع إطار التداول والسياق، وفحص الأجندة، ثم ربط الأدلة…');
 try{
  const contract=symbol.value,market=selectedMarket();
  const bookRequest=fetchCardQuote(market,contract);
  const [data,news,book]=await Promise.all([
   getCandles(market,contract,frame.value,undefined,new Map(),true),loadNews(),bookRequest.catch(()=>null)
  ]);
  if(id!==generation||selection!==[symbol.value,frame.value,roll.value].join('|'))return;
  const res=inspectContract(market,contract,frame.value,data,news);
  const {entryBars}=data,now=res.checkedAt;
  await addSmtEvidence(res,entryBars,new Map());
  if(id!==generation||selection!==[symbol.value,frame.value,roll.value].join('|'))return;
  res.book=book;
  const visible=api.latestByAsset(res.opportunities);
  show(res,visible);record(res);
  if(market==='crypto')showEntryStream(res,news);
  else showReferenceQuotes(res);
  if(res.entryFreshUntil>now)expiry=setTimeout(()=>{
   if(market==='crypto')closeStream('انتهت حداثة شمعة الدخول؛ يلزم فحص جديد.');
   root.dispatchEvent(new CustomEvent('ict:decision-cleared'));
   setState('أصبحت شموع الدخول قديمة؛ النتائج أدناه تخص وقت الفحص. أعد الفحص للتحديث.',true);
  },res.entryFreshUntil-now);
  root.dispatchEvent(new CustomEvent('ict:decision-scanned',{detail:{result:res,bars:entryBars}}));setState(!visible.length?'اكتمل الفحص دون نماذج مطابقة.':'اكتمل التحليل البحثي. '+visible.length+' نموذج؛ '+(res.blocks.length?'راجع أسباب تعليق الفرص.':'راجع شروط الفرص.'),res.blocks.length>0);
 }catch(e){if(id!==generation)return;console.warn('Market scan failed',e);clearScan();root.dispatchEvent(new CustomEvent('ict:saved-opportunity-check',{detail:scanScope}));setState('تعذّر إكمال فحص السوق. تأكد من الاتصال وحاول مجددًا.',true)}finally{busy=false;run.disabled=!symbol.value}
}
function stop(){closeStream('توقفت مراقبة الأسعار.');active=false;if(timer)clearInterval(timer);timer=null;monitor.textContent='تشغيل المراقبة أثناء فتح الصفحة';monitor.setAttribute('aria-pressed','false')}
function selectionChanged(){
 generation++;
 cancelGroupedScan();
 stop();
 showArchive();
 clearScan();
 if(streamPanel){streamPanel.hidden=true;streamEvents.replaceChildren()}
 run.disabled=!symbol.value||busy;
 monitor.disabled=!symbol.value||symbol.value==='all'||frame.value==='all';
 setState(symbol.value==='all'?(selectedMarket()==='crypto'?'الفحص الجماعي يشمل جميع العقود المتاحة، حتى عند استخدام البحث.':'الفحص الجماعي يشمل جميع أصول الفئة المختارة.'):'اختر الأصل واضغط فحص السوق.');
}
root.addEventListener('ict:rescan-saved-opportunity',async event=>{
 event.preventDefault();
 const {record,complete}=event.detail;
 if(busy){complete('في فحص جارٍ. أعد المحاولة بعد اكتماله.');return}
 const {market,symbol:contract,frame:tf}=record;
 const scope={market,symbol:contract,frame:tf};
 busy=true;
 run.disabled=true;
 try{
  if(market!=='crypto'&&!traditional.listed(market).some(([name])=>name===contract)){
   await catalog.loadTraditional();
  }
  const [data,news]=await Promise.all([getCandles(market,contract,tf),loadNews()]);
  const result=inspectContract(market,contract,tf,data,news,false,true);
  root.dispatchEvent(new CustomEvent('ict:saved-opportunity-check',{detail:{...scope,result,bars:data.entryBars}}));
  complete();
 }catch(error){
  console.warn('Saved opportunity rescan failed',error);
  root.dispatchEvent(new CustomEvent('ict:saved-opportunity-check',{detail:scope}));
  complete('تعذّر التحقق من '+contract+' على إطار '+tf+' د. راجع اتصال مزوّد الشموع.');
 }finally{
  busy=false;
  run.disabled=!symbol.value;
 }
});
marketSelect.addEventListener('change',()=>{saveScanChoices();initCatalog()});
for(const field of [frame,modelType,modelPhase])field.addEventListener('change',()=>{saveScanChoices();selectionChanged()});
for(const field of [symbol,roll])field.addEventListener('change',selectionChanged);
run.addEventListener('click',()=>symbol.value==='all'||frame.value==='all'?scanBatch():scan(false));
cancelBatch.addEventListener('click',cancelGroupedScan);
monitor.addEventListener('click',()=>{if(active){stop();return}active=true;monitor.textContent='إيقاف المراقبة';monitor.setAttribute('aria-pressed','true');scan(false);timer=setInterval(()=>scan(true),60000)});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
window.addEventListener('pagehide',()=>{stop();cancelGroupedScan()});
const advanced=$('dc-advanced');
const advancedStatus=$('dc-advanced-loading');
const advancedRetry=$('dc-advanced-retry');
const advancedButtons=['dc-audit-run','dc-exec-check-quote'].map($);
const advancedScripts=new Map();
function loadAdvancedScript(src){
 if(advancedScripts.has(src))return advancedScripts.get(src);
 const script=document.createElement('script');
 script.src=src;
 const load=new Promise((resolve,reject)=>{
  script.onload=resolve;
  script.onerror=()=>{advancedScripts.delete(src);script.remove();reject(Error('تعذر تحميل أداة الفحص'))};
 });
 advancedScripts.set(src,load);
 document.head.append(script);
 return load;
}
let advancedBusy=false,advancedReady=false;
async function loadAdvanced(){
 if(!advanced.open||advancedBusy||advancedReady)return;
 advancedBusy=true;
 advancedRetry.hidden=true;
 advancedStatus.textContent='جارٍ تحميل أدوات الفحص المتقدمة…';
 try{
  await Promise.all([
   loadAdvancedScript('ict-readiness-core-708c.js?v=7.0.22').then(()=>loadAdvancedScript('ict-readiness-console-708c.js?v=7.0.23-research')),
   loadAdvancedScript('ict-execution-safety-708c5.js?v=7.0.23-research')
  ]);
  advancedReady=true;
  advancedButtons.forEach(button=>{button.disabled=false});
  advancedStatus.textContent='';
 }catch{
  advancedStatus.textContent='تعذر تحميل أدوات الفحص المتقدمة. تحقق من اتصالك ثم أعد المحاولة.';
  advancedRetry.hidden=false;
 }finally{advancedBusy=false}
}
advanced.addEventListener('toggle',loadAdvanced);
advancedRetry.addEventListener('click',loadAdvanced);
root.addEventListener('ict:decision-scanned',e=>{
 const scan=e.detail?.result;
 if(scan)$('dc-audit-lastscan').textContent='آخر فحص: '+scan.symbol+'، نماذج: '+scan.opportunities.length+'، موانع عامة: '+scan.blocks.length+' — النتيجة بحثية مشروطة.';
});
function openLinkedDetails(){
 const id=window.location.hash.slice(1);
 const target=$(id);
 if(target&&advanced.contains(target)){
  advanced.open=true;
  target.scrollIntoView();
 }
}
const params=new URLSearchParams(window.location.search);
const requestedMarket=params.get('market');
const requestedSymbol=params.get('symbol');
const requestedModel=params.get('model');
const deepLink=Boolean(requestedSymbol)||[...marketSelect.options].some(option=>option.value===requestedMarket)||
 [...modelType.options].some(option=>option.value===requestedModel);
const savedScan=deepLink?null:searchSettings.scan;
restoreChoice(modelType,savedScan?.type);
restoreChoice(modelType,requestedModel);
restoreChoice(modelPhase,savedScan?.phase);
restoreChoice(frame,savedScan?.frame);
restoreChoice(marketSelect,savedScan?.market);
restoreChoice(marketSelect,requestedMarket);
const validSelection=requestedSymbol==='all'||(selectedMarket()==='crypto'?/^[A-Z0-9]{1,31}USDT$/.test(requestedSymbol??''):true);
initCatalog(validSelection?requestedSymbol:undefined);
showArchive();
renderSavedPlans();
window.addEventListener('storage',event=>{if(event.key===savedPlanKey)renderSavedPlans()});
window.addEventListener('hashchange',openLinkedDetails);
openLinkedDetails();
loadAdvanced();
})();
