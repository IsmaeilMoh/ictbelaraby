/* ICT بالعربي 8C.2: read-only background service health. Never treats the service as execution-ready. */
(function(){'use strict';
 const root=document.getElementById('dc-background-8c2');if(!root)return;
 const urlInput=document.getElementById('dc-bg-url'),save=document.getElementById('dc-bg-save'),check=document.getElementById('dc-bg-check'),status=document.getElementById('dc-bg-status'),results=document.getElementById('dc-bg-results');
 const bybitTarget=/^crypto:[A-Z0-9]{1,31}USDT:(5|15)$/;
 const bybitRow=row=>row?.market==='crypto'&&/^[A-Z0-9]{1,31}USDT$/.test(row.symbol);
 const isProxy=item=>/SPOT/i.test(item?.marketType||'')||/Kraken/i.test(item?.source||'');
 const key='ict-background-service-url-v1';
 try{urlInput.value=localStorage.getItem(key)||''}catch(_){}
 function line(text){const p=document.createElement('p');p.textContent=text;results.append(p)}
 const reasons={
  stale_candles:'الشموع قديمة أو وقت إغلاقها غير صالح',
  candle_gap:'توجد فجوة في تسلسل الشموع المطلوبة',
  not_enough_candles:'عدد الشموع المكتملة غير كافٍ',
  provider_access_denied:'المزوّد رفض الوصول إلى التغذية',
  provider_rate_limited:'المزوّد قيّد عدد الطلبات',
  provider_unavailable:'تعذّر الاتصال بالمزوّد أو الحصول على استجابة',
  invalid_candles:'استجابة الشموع مكررة أو غير صالحة أو غير مطابقة للأداة',
  session_history_missing:'سجل الجلسة السابقة غير مكتمل',
  instrument_mismatch:'التغذية تعود إلى أداة مختلفة'
 };
 function time(value){return typeof value==='number'?value:Date.parse(value)}
 function reasonLabel(reason,fallback){return Object.hasOwn(reasons,reason)?reasons[reason]:fallback}
 const durationNumber=new Intl.NumberFormat('ar',{numberingSystem:'arab'});
 function durationLabel(since,through){
  const start=time(since),end=time(through);
  if(!Number.isFinite(start)||!Number.isFinite(end)||end<start)return '';
  const minutes=Math.floor((end-start)/60000);
  if(minutes<1)return 'أقل من دقيقة';
  const days=Math.floor(minutes/1440),hours=Math.floor(minutes/60)%24;
  return [[days,'يوم'],[hours,'س'],[minutes%60,'د']].filter(([n])=>n)
   .map(([n,unit])=>durationNumber.format(n)+' '+unit).join(' و');
 }
 function ongoingDelay(item,now){
  if(item?.status!=='blocked'||time(item.sourceDelay?.through)>now)return '';
  const duration=durationLabel(item.sourceDelay?.since,item.sourceDelay?.through);
  return duration?' · مدة التعليق المرصودة حتى آخر فحص: '+duration:'';
 }
 function showSourceHistory(name,item,now){
  const rows=Array.isArray(item?.sourceHistory)?item.sourceHistory.slice(0,8):[];
  const details=document.createElement('details');
  const summary=document.createElement('summary');
  summary.textContent='سجل تغيّر حالة المصدر · '+name;
  const list=document.createElement('ul');
  for(const event of rows){
   const at=time(event?.at);
   if(!Number.isFinite(at)||at>now)continue;
   const reason=reasonLabel(event.reason,'السبب غير محدد');
   const duration=event.kind==='recovered'?durationLabel(event.since,event.at):'';
   const message=event.kind==='recovered'?'عادت الشموع الحديثة'+(duration?' · مدة التعليق المرصودة: '+duration:''):
    event.kind==='blocked'?'رُصد التعليق: '+reason:
    event.kind==='reason_changed'?'تغيّر سبب التعليق: '+reason:null;
   if(!message)continue;
   const entry=document.createElement('li');
   entry.textContent=window.ICTMarketTimes.format(at)+' · '+message;
   list.append(entry);
  }
  if(list.childElementCount){
   details.append(summary,list);
   results.append(details);
  }
 }
 function targetNote(item,current,fresh){
  if(!fresh)return 'التقرير قديم أو دورة الفحص غير مكتملة';
  if(item?.status==='not_checked')return 'لم تُفحص الأداة بعد';
  if(current)return 'بيانات بحثية حديثة';
  if(item?.status==='research_data_valid')return reasons.stale_candles;
  const error=String(item?.error||'');
  const legacy=error==='STALE_CANDLES'?'stale_candles':error==='LATEST_SEGMENT_TOO_SHORT'?'candle_gap':
   /(?:_HTTP_|HTTP )(401|403|451)$/.test(error)?'provider_access_denied':null;
  return 'معلّق: '+reasonLabel(item?.reason||legacy,'سبب تعليق الشموع غير محدد');
 }
 function hourlyNote(item,now,side){
  const context=item?.hourlyContext;
  const close=time(context?.lastCompleteAt);
  if(context?.status==='stale'||(Number.isFinite(close)&&now-close>3*3600000))return 'سياق الساعة معلّق بسبب قدم الشموع';
  if(context?.status!=='ready'||!Number.isFinite(close)||close>now){
   const fallback=context?.status==='insufficient'?'شموع الساعة غير كافية لتحليل السياق':'سياق الساعة غير متاح';
   const detail=reasonLabel(context?.reason,null);
   return detail?'سياق الساعة معلّق: '+detail:fallback;
  }
  const closeLabel=' · آخر إغلاق '+window.ICTMarketTimes.format(close);
  if(!side)return 'سياق الساعة متاح'+closeLabel;
  const aligned=Array.isArray(context.aligned)&&context.aligned.includes(side==='BUY'?'bull':'bear');
  return (aligned?'سياق الساعة يدعم الاتجاه بحثيًا':'سياق الساعة لا يدعم اتجاه النموذج')+closeLabel;
 }
 function describeError(e){status.textContent='تعذر الاتصال بالخدمة: '+String(e.message||e).slice(0,140);status.dataset.bad='1'}
 function validate(){const value=urlInput.value.trim();if(!value)throw Error('لم تُدخل عنوان الخدمة');const u=new URL(value);
 if(!['https:','http:'].includes(u.protocol)||u.username||u.password||u.search||u.hash)throw Error('عنوان غير صالح');
 if(u.protocol==='http:'&& !['localhost','127.0.0.1'].includes(u.hostname))throw Error('الخدمة البعيدة يجب أن تعمل عبر HTTPS');
 return u.origin+u.pathname.replace(/\/$/,'')}
 save.addEventListener('click',()=>{try{const u=validate();localStorage.setItem(key,u);status.textContent='تم حفظ عنوان الخدمة على هذا المتصفح فقط. لم يتم التحقق من اتصالها بعد.';status.dataset.bad='0'}catch(e){describeError(e)}});
 check.addEventListener('click',async()=>{let url;try{url=validate()}catch(e){describeError(e);return}results.replaceChildren();status.textContent='جارٍ اختبار اتصال خادم المراقبة...';status.dataset.bad='0';
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),9500);
 try{const res=await fetch(url+'/health',{cache:'no-store',signal:controller.signal});if(!res.ok)throw Error('HTTP '+res.status);const data=await res.json();
 if(data.schema!=='ict-research-monitor/1'||data.readyForExecution!==false||typeof data.active!=='boolean')throw Error('استجابة خادم غير متوافقة');
 const heartbeat=Date.parse(data.lastCycleAt);if(!Number.isFinite(heartbeat))throw Error('الخادم لم ينجز أي دورة فحص بعد');
 const ms=Date.now()-heartbeat;if(ms< -120000||ms>Math.max(900000,(data.pollIntervalMs||300000)*3))throw Error('آخر فحص متأخر أو توقيت الخادم غير صحيح');
 const targets=Object.entries(data.targets||{}).filter(([id,item])=>bybitTarget.test(id)&&!isProxy(item)).slice(0,16);
 const valid=targets.filter(([,item])=>item?.status==='research_data_valid'&&!item.stale).length;
 const marketOk=valid>0;
 status.textContent=!data.active?'الخادم متصل، لكن دورة المراقبة متوقفة أو متأخرة':!marketOk?'الخادم متصل ويجري الفحص، لكن لا توجد شموع حديثة صالحة لأي أصل':valid===targets.length?'الخادم متصل وبيانات جميع الأصول المحددة صالحة بحثيًا':'الخادم متصل لكن بعض الأصول معلقة؛ توجد شموع صالحة بحثيًا لأصول أخرى';status.dataset.bad=data.active&&marketOk?'0':'1';
 line('عقود Bybit: '+valid+' صالحة من '+targets.length);
 if(data.cycleError)line('خطأ في دورة المراقبة: '+String(data.cycleError).slice(0,140));
 line('آخر دورة فحص — نيويورك: '+new Intl.DateTimeFormat('ar-EG',{timeZone:'America/New_York',dateStyle:'medium',timeStyle:'short',hour12:true}).format(new Date(heartbeat))+' | فلسطين: '+new Intl.DateTimeFormat('ar-EG',{timeZone:'Asia/Gaza',dateStyle:'medium',timeStyle:'short',hour12:true}).format(new Date(heartbeat)));
 line('عدد دورات الفحص: '+Number(data.cycleCount||0)+' · عدد الأصول: '+targets.length);
 for(const [name,value] of targets){
  const current=data.active&&value?.status==='research_data_valid'&&!value.stale;
  line(name+' — '+targetNote(value,current,data.active)+(current?' · '+hourlyNote(value,Date.now()):'')+ongoingDelay(value,Date.now())+
   (value?.lastRecoveredAt?' · آخر تعافٍ: '+value.lastRecoveredAt:'')+
   (value?.consecutiveFailures?' · فشل متتالٍ: '+value.consecutiveFailures:''));
  showSourceHistory(name,value,Date.now());
 }
 const gate=data.safety||{};const news=gate.economic||{};
 line('بوابة الأخبار على الخادم: '+(news.ok?'تم جلب أجندة زمنية ('+Number(news.eventCount||0)+' حدثًا)':'غير مكتملة / معلقة: '+(news.reason||'لا توجد بيانات')));
 line('عرض سعر Bid/Ask: '+(gate.bidAsk?.connected?'المزود متصل (تحقق من حالة كل أصل)':'غير متاح: '+(gate.bidAsk?.reason||'لم يربط بعد'))+'. لا توجد موافقة تنفيذية.');
 }catch(e){describeError(e)}finally{clearTimeout(timeout)}});

 // GitHub Actions free mode: a static research snapshot, not a live server.

 const freeCheck=document.getElementById('dc-bg-free-check');
 function showIntegrated(entries,message){
  document.getElementById('ict-decision-8a')?.dispatchEvent(new CustomEvent('ict:background-scanned',{detail:{entries,message}}));
 }
 function showForward(view){
  const container=document.getElementById('dc-forward-results');
  if(!container)return;
  container.replaceChildren();
  if(!Array.isArray(view?.records))return;
  const title=document.createElement('h3');
  title.textContent='متابعة الفرص المرصودة تلقائيًا';
  const note=document.createElement('p');
  const counts=view.counts||{};
  const count=key=>Number.isSafeInteger(counts[key])&&counts[key]>=0?counts[key]:0;
  note.textContent='بانتظار الدخول '+count('waiting')+' · قيد التقييم '+count('active')+
   ' · بلغ الهدف '+count('won')+' · بلغ الوقف بعد الدخول '+count('lost')+
   ' · أُلغي قبل الدخول '+count('invalidated')+' · انتهت المدة '+count('expired')+
   ' · غير محسوم '+(count('ambiguous')+count('gap'))+'. نتائج نظرية بالشموع من السجل المحتفظ به.';
  container.append(title,note);
  const labels={waiting:'بانتظار الدخول',active:'قيد التقييم',won:'بلغ الهدف',lost:'بلغ الوقف',expired:'انتهت المدة',
   ambiguous:'غير محسوم داخل الشمعة',gap:'غير محسوم بسبب فجوة',invalidated:'أُلغي قبل الدخول'};
  for(const row of view.records.slice(0,20)){
   if(!row||row.executionApproved!==false||!Object.hasOwn(labels,row.state)||
      ![row.observedAt,row.entry,row.stop,row.target].every(Number.isFinite))continue;
   const detail=document.createElement('details');
   const entry=document.createElement('summary');
   entry.textContent=[row.symbol,row.source,row.frame+' د',row.side,labels[row.state],
    'رُصد '+window.ICTMarketTimes.format(row.observedAt),'الدخول '+row.entry,'الوقف '+row.stop,'الهدف '+row.target].join(' · ');
   detail.append(entry);
   const evidence=document.createElement('p');
   const labelsAt=['سحب السيولة','MSS','FVG'];
   const times=Array.isArray(row.modelEvidence)?row.modelEvidence.slice(0,3):[];
   evidence.textContent=times.map((at,i)=>Number.isFinite(at)?labelsAt[i]+' · '+window.ICTMarketTimes.format(at):'').filter(Boolean).join(' | ');
   if(evidence.textContent)detail.append(evidence);
   if(Array.isArray(row.originBlocks)&&row.originBlocks.length){
    const limits=document.createElement('p');
    limits.textContent='وقت الرصد: '+row.originBlocks.slice(0,3).map(reason=>reason==='سعر التنفيذ ومخاطرة الحساب غير متحقق منهما'?'سعر التنفيذ غير متحقق منه':reason).join(' · ');
    detail.append(limits);
   }
   container.append(detail);
  }
 }
 if(freeCheck)freeCheck.addEventListener('click',async()=>{
  const snapshotUrl='https://raw.githubusercontent.com/ismaeilmoh/ictbelaraby/ict-monitor-feed/monitor-status.json';
  status.textContent='جارٍ قراءة آخر تقرير بحثي منشور على GitHub...';status.dataset.bad='1';results.replaceChildren();freeCheck.disabled=true;
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),12000);
  try{
   const res=await fetch(snapshotUrl+'?read='+Date.now(),{cache:'no-store',signal:controller.signal});
   if(!res.ok)throw Error(res.status===404?'لم تُنشر نتائج المراقبة المجدولة بعد.':'HTTP '+res.status);
   const d=await res.json();
   if(d.schema!=='ict-research-monitor/1'||d.transport!=='github-actions-static'||d.readyForExecution!==false||d.safety?.executionApproved!==false)throw Error('صيغة التقرير غير متوافقة أو لا تضمن رفض التنفيذ');
   const last=Date.parse(d.lastCycleAt),age=Date.now()-last;
   const fresh=Number.isFinite(last)&&age>=-120000&&age<=45*60000&&d.active===true;
   const now=Date.now();
   const isCurrent=(item,frame)=>{
    const complete=Date.parse(item?.lastCompleteAt);
    return fresh&&item?.status==='research_data_valid'&&!item.stale&&complete<=now&&now-complete<=3*Number(frame)*60000;
   };
   const targets=Object.entries(d.targets||{}).filter(([id,item])=>bybitTarget.test(id)&&!isProxy(item)).slice(0,16);
   const validCount=targets.filter(([key,item])=>isCurrent(item,key.split(':')[2])).length;
   const valid=d.marketDataReady===true&&validCount>0;
   status.textContent=!fresh?'التقرير قديم أو لم يكتمل؛ المراقبة غير مؤكدة':!valid?'التقرير حديث، لكن لا توجد شموع بحثية صالحة':'آخر تقرير حديث: توجد بيانات بحثية صالحة لبعض الأسواق، دون اعتماد تنفيذ';
   status.dataset.bad=valid?'0':'1';
   if(Number.isFinite(last))line('آخر فحص — '+window.ICTMarketTimes.format(last));
   line('الأسواق: '+validCount+' صالحة من '+targets.length+' · '+(targets.length-validCount)+' معلقة');
   for(const [key,item] of targets){
    const current=isCurrent(item,key.split(':')[2]);
    line(key+' — '+targetNote(item,current,fresh)+(current?' · '+hourlyNote(item,now):'')+ongoingDelay(item,now)+
     (item?.source?' · المصدر: '+String(item.source).slice(0,70):''));
    showSourceHistory(key,item,now);
   }
   line('الأخبار: '+(d.safety?.economic?.ok?'تغذية متاحة':'غير مكتملة / معلقة')+' · Bid/Ask: غير متصل · الموافقة التنفيذية: غير متاحة');
   const entries=(valid&&Array.isArray(d.observations)?d.observations:[]).filter(x=>{
    if(!x||!bybitRow(x)||x.status!=='research_only_blocked'||x.executionApproved!==false||!['BUY','SELL'].includes(x.side))return false;
    if(!['observed','awaiting_confirmation','confirmed_research'].includes(x.research?.phase))return false;
    const item=d.targets?.[[x.market,x.symbol,x.frame].join(':')];
    if(!isCurrent(item,x.frame)||isProxy(item))return false;
    const checked=Date.parse(x.checkedAt||x.detectedAt),detected=Date.parse(x.detectedAt);
    return detected<=checked&&checked<=now&&now-checked<=45*60000&&[x.entry,x.stop,x.target,x.rr].every(v=>Number.isFinite(v)&&v>0)&&x.rr>=2&&Math.abs((x.target-x.entry)/(x.entry-x.stop))>=2&&
     Number.isFinite(x.stopLiquidity?.level)&&Number.isSafeInteger(x.liquidity?.at)&&
     (x.side==='BUY'?x.stop<x.stopLiquidity.level&&x.stopLiquidity.level<x.entry&&x.entry<x.target:x.target<x.entry&&x.entry<x.stopLiquidity.level&&x.stopLiquidity.level<x.stop);
   }).slice(0,24);
   if(!entries.length)line(!fresh?'لا نعرض نماذج من تقرير قديم.':'لا توجد نماذج بحثية حديثة مستوفية لشروط النشر في هذه اللقطة.');
   for(const [key,item] of targets){
    const counts=item.patternCounts;
    if(isCurrent(item,key.split(':')[2])&&counts)line(key+' · Sweep '+counts.sweep+' · MSS '+counts.mss+' · FVG '+counts.fvg+' · نماذج مركّبة '+counts.composite+' · ضمن نافذة المتابعة '+counts.recent+' · خطط سليمة '+counts.valid);
   }
   showIntegrated(entries.map(x=>{
    const item=d.targets[[x.market,x.symbol,x.frame].join(':')];
    const at=Date.parse(x.research?.at);
    return {...x,source:item.source,marketType:item.marketType,
     detectedAt:Date.parse(x.detectedAt),formedAt:Date.parse(x.formedAt),lastCompleteAt:Date.parse(item.lastCompleteAt),
     research:Number.isFinite(at)?{phase:x.research.phase,at}:null,
     modelEvidence:['sweepAt','mssAt','fvgAt'].map(key=>Date.parse(x.evidence?.[key])),
     blocks:[x.newsGate==='clear_research_only'?'فحص الأخبار البحثي متاح':'تغطية الأخبار غير مؤكدة أو يوجد مانع',
      hourlyNote(item,now,x.side),
      'أسعار Bid/Ask غير متحققة']};
   }),fresh?'لا توجد فرص للعرض في التقرير المجدول الحالي.':'التقرير المجدول قديم أو غير مكتمل.');
   if(Array.isArray(d.forward?.records)){
    const records=d.forward.records.filter(row=>bybitRow(row)&&!isProxy(row));
    const counts={};
    for(const row of records)counts[row.state]=(counts[row.state]||0)+1;
    showForward({records,counts:records.length===d.forward.records.length?d.forward.counts:counts});
   }
   line('تعمل المراقبة على فترات. راجع وقت آخر فحص.');
  }catch(e){describeError(e);showForward(null);showIntegrated([],'تعذر تحديث نتائج المراقبة المجدولة.')}finally{clearTimeout(timeout);freeCheck.disabled=false}
 });
})();
