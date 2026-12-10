(() => {
  'use strict';
  const api=window.ICTTopDownObservations, lifecycle=window.ICTOpportunityLifecycle708B;
  const root=document.getElementById('top-down-observation');
  if(!api||!root)return;
  const button=root.querySelector('#top-down-refresh'),status=root.querySelector('#top-down-status');
  const metrics=root.querySelector('#top-down-metrics'),comparison=root.querySelector('#top-down-comparison');
  const date=new Intl.DateTimeFormat('ar-u-nu-latn',{dateStyle:'short',timeStyle:'short',hour12:true});
  function line(parent,tag,text){
    const element=document.createElement(tag);
    element.textContent=text;parent.append(element);
  }
  function measures(label,records){
    const stats=lifecycle.stats(records);
    const touched=records.filter(record=>record.activationAt!=null).length;
    const avg=stats.settled?((stats.totalR/stats.settled)-0.1).toFixed(2)+' R':'—';
    line(metrics,'li',label+' · فرص '+stats.total+' · لمس الدخول '+touched+
      ' · هدف '+stats.won+' · وقف '+stats.lost+' · متوسط العائد بعد التكلفة '+avg);
  }
  function draw(){
    const rows=api.read();
    metrics.replaceChildren();comparison.replaceChildren();
    button.disabled=!rows.length;
    if(!rows.length){line(metrics,'li','لا توجد فرص مرصودة بعد على هذا الجهاز.');return}
    measures('كل فرص الفحص',rows.map(row=>row.plan));
    measures('مجموعة الأولوية',rows.filter(row=>row.priority).map(row=>row.plan));
    const paired=rows.filter(row=>row.fine?.baseline);
    measures('العينة المتاحة على M5 قبل التأكيد',paired.map(row=>row.fine.baseline));
    measures('بعد تأكيد M5',paired.flatMap(row=>row.fine.outcome?[row.fine.outcome]:[]));
    line(comparison,'p','فرص بتغطية كاملة للأطر الأعلى '+rows.filter(row=>row.evidence.alignment.every(item=>item!=='unavailable')).length+
      ' من '+rows.length+' · تغطية الأجندة '+rows.filter(row=>row.evidence.calendar!=='unavailable').length+
      ' · تغطية M5 '+paired.length+' · بيانات DXY غير متاحة في المصدر الحالي.');
    const directions={aligned:'متوافق',opposed:'معاكس',neutral:'محايد',unavailable:'غير متاح'};
    const locations={premium:'Premium',discount:'Discount',midpoint:'منتصف النطاق',unavailable:'غير متاح'};
    const notes=document.createElement('details');comparison.append(notes);
    line(notes,'summary','أدلة آخر الفرص');
    for(const {plan,evidence} of rows.slice(0,8)){
      line(notes,'p',plan.symbol+' · '+date.format(plan.formedAt)+' · '+evidence.score+'/5 · D1: '+
        directions[evidence.alignment[2]]+' · H4: '+directions[evidence.alignment[1]]+
        ' · H1: '+locations[evidence.hourlyLocation]+' · الجلسة: '+(evidence.killZone||'خارج النوافذ المرصودة')+
        ' · الأجندة: '+({clear:'لا حدث قريب','near-event':'حدث قريب',unavailable:'غير متاحة'})[evidence.calendar]);
    }
    const pairs=api.pairs(rows);
    if(!pairs.length)line(comparison,'p','لا توجد فرص متزامنة لنفس الاتجاه في الزوجين حتى الآن.');
    for(const pair of pairs.slice(0,10)){
      line(comparison,'p',date.format(pair[0].plan.formedAt)+' · '+pair.map(row=>row.plan.symbol+
        ' '+row.evidence.score+'/5 · '+row.rewardRisk.toFixed(2)+' R').join(' | '));
    }
  }
  button.addEventListener('click',async()=>{
    button.disabled=true;status.textContent='جارٍ تحديث نتائج الفرص المسجّلة…';
    try{
      const {failures,saved}=await api.update();
      status.textContent=!saved?'تعذّر حفظ النتائج على هذا الجهاز.':failures?
        'اكتمل التحديث الجزئي. بعض بيانات السوق غير متاحة.':'تم تحديث المتابعة حسب الشموع المتوفرة.';
    }catch{status.textContent='تعذّر تحديث المتابعة. حاول مجددًا.'}
    finally{draw()}
  });
  draw();
  window.addEventListener('storage',draw);
})();
