(function(root,factory){
 'use strict';
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./ict-structure-engine-702d.js'),require('./ict-decision-engine-708a.js'),require('./ict-opportunity-lifecycle-708b.js'),require('./ict-context-engine-703a.js'));
 else root.ICTTopDownContext=factory(root.ICTStructureEngine,root.ICTDecisionEngine708A,root.ICTOpportunityLifecycle708B,root.ICTContextEngine);
})(globalThis,function(structure,rules,lifecycle,context){
'use strict';
const HOUR = 3600000;

function fourHourCandles(hourly) {
  const width = 4 * HOUR;
  const result = [];
  for (let i = 0; i + 3 < hourly.length; i++) {
    const first = hourly[i];
    if (first.start % width || hourly[i + 3].start !== first.start + 3 * HOUR) continue;
    const group = hourly.slice(i, i + 4);
    if (group.some((bar, offset) => bar.start !== first.start + offset * HOUR)) continue;
    result.push({start: first.start, open: first.open, high: Math.max(...group.map(bar => bar.high)),
      low: Math.min(...group.map(bar => bar.low)), close: group.at(-1).close, confirmed: true});
  }
  return result;
}

function forexDailyConnected(previous,current){
 const day=structure.FRAME_MS.D;
 const gap=current-previous;
 if(gap<=day||gap>3*day||gap%day!==0)return false;
 for(let time=previous+day;time<current;time+=day){
  const weekday=new Date(time).getUTCDay();
  if(weekday!==0&&weekday!==6)return false;
 }
 return true;
}

function directionReader(series, frame, market) {
  const width = structure.FRAME_MS[frame];
  const connected=frame==='D'&&market==='forex'?forexDailyConnected:undefined;
  let end = 0;
  let analyzedEnd = -1;
  let snapshot;
  return now => {
    while (end < series.length && series[end].start + width <= now) end++;
    const latest = series[end - 1];
    if(!latest)return {direction:'unavailable',reason:'missing'};
    const expected=Math.floor((now-latest.start)/width)*width+latest.start-width;
    if(expected>latest.start && !connected?.(latest.start,expected+width))
      return {direction:'unavailable',reason:'stale'};
    if (end !== analyzedEnd) {
      const sample=series.slice(Math.max(0,end-120),end);
      const analysis=structure.analyze(sample,frame,{now,allowInsufficient:true,connected});
      const event=analysis.events.findLast(item=>item.type==='BOS'||item.type==='MSS');
      const firstRecent=sample.at(-24)?.start??sample[0].start;
      const direction=!analysis.eligible?'unavailable':event&&event.at>=firstRecent?event.direction:'neutral';
      snapshot={direction,reason:analysis.eligible?null:'insufficient',usableBars:analysis.usableBars,minimum:analysis.minimum,range:analysis.eligible?analysis.range:null,
        zones:analysis.eligible?analysis.zones:[],previousRange:{high:latest.high,low:latest.low}};
      analyzedEnd=end;
    }
    return snapshot;
  };
}

function agreement(direction, side) {
  if (direction === 'bull' || direction === 'bear') return (side === 'BUY') === (direction === 'bull') ? 'aligned' : 'opposed';
  return direction;
}

const FIVE=300000;
const nyHour=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'2-digit',hourCycle:'h23'});

function topDown(candidate, snapshots, price, dollar, news, now) {
  const [hour,four,daily]=snapshots;
  const alignment=snapshots.map(snapshot=>agreement(snapshot.direction,candidate.side));
  const buy=candidate.side==='BUY';
  const midpoint=hour.range?.equilibrium;
  const hourlyLocation=Number.isFinite(midpoint)?(price<midpoint?'discount':price>midpoint?'premium':'midpoint'):'unavailable';
  const zones=four.zones||[];
  const fourHourZone=zones.findLast(zone=>!zone.mitigated && zone.direction===(buy?'bull':'bear') && price>=zone.low && price<=zone.high);
  const score=2*(alignment[1]==='aligned')+(alignment[2]==='aligned')+
    (hourlyLocation===(buy?'discount':'premium'))+Boolean(fourHourZone);
  const hourNY=Number(nyHour.format(now));
  const external=daily.previousRange?.[buy?'high':'low'];
  return {alignment,dailyUnavailableReason:daily.reason||null,dailySource:daily.source||null,
    dailyUsableBars:daily.usableBars??null,dailyMinimum:daily.minimum??null,
    dailyFallback:daily.fallback||null,hourlyLocation,fourHourZone:fourHourZone||null,score,
    dailyExternal:Number.isFinite(external)?{level:external,ahead:buy?external>price:external<price}:null,
    dollar, calendar:news.covered?(rules.nearNews(news.events,candidate.market,candidate.symbol,now).length?'near-event':'clear'):'unavailable',
    killZone:hourNY>=2&&hourNY<5?'London':hourNY>=7&&hourNY<10?'New York':null,
    m15:{sweepAt:candidate.modelEvidence[0]??null,shiftAt:candidate.modelEvidence[1]??null,
      fvgAt:candidate.modelType?null:candidate.modelEvidence[2]??null, formedAt:now}};
}

// Label each fully observed 17:00 New York session by its trading date.
function forexDailyFromHourly(hourly,now){
 const day=structure.FRAME_MS.D;
 const groups=new Map();
 for(const bar of hourly){
  const key=context.nyDay(bar.start,17);
  const stamp=Date.parse(key+'T00:00:00Z');
  if([0,6].includes(new Date(stamp).getUTCDay()))continue;
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(bar);
 }
 const daily=[];
 let latestCompleted=Date.parse(context.nyDay(now,17)+'T00:00:00Z')-day;
 while([0,6].includes(new Date(latestCompleted).getUTCDay()))latestCompleted-=day;
 for(const [key,bars] of groups){
  const start=context.sessionStart(key,17);
  const stamp=Date.parse(key+'T00:00:00Z');
  const tomorrow=new Date(stamp+day).toISOString().slice(0,10);
  const end=context.sessionStart(tomorrow,17);
  if(end>now||bars.length!==(end-start)/HOUR||bars.some((bar,i)=>bar.start!==start+i*HOUR))continue;
  const {open,high,low,close}=context.aggregate(bars);
  daily.push({start:stamp,open,high,low,close,confirmed:true});
 }
 if(daily.at(-1)?.start!==latestCompleted){
  const key=new Date(latestCompleted).toISOString().slice(0,10);
  return {direction:'unavailable',reason:'incomplete-session',hours:groups.get(key)?.length??0};
 }
 return directionReader(daily,'D','forex')(latestCompleted+day);
}

function scanContext(data,now,market){
 const clean=(rows,frame)=>structure.normalize(rows||[],frame,now).rows.map(bar=>({...bar,confirmed:true}));
 const entry=clean(data.entryBars,'15').at(-1);
 if(!entry||now>=entry.start+2*structure.FRAME_MS['15'])return null;
 const hourly=clean(data.hourly,'60');
 const snapshots=[hourly,fourHourCandles(hourly),clean(data.weeklyDaily,'D')]
  .map((rows,i)=>directionReader(rows,['60','240','D'][i],market)(now));
 const nativeDaily=snapshots[2];
 if(nativeDaily.direction!=='unavailable')nativeDaily.source='provider';
 else if(market==='forex'&&context){
  const fallback=forexDailyFromHourly(hourly,now);
  if(fallback.direction!=='unavailable')snapshots[2]={...fallback,source:'hourly-ny'};
  else snapshots[2]={...nativeDaily,fallback:{reason:fallback.reason,hours:fallback.hours,
    usableBars:fallback.usableBars,minimum:fallback.minimum}};
 }
 return {entry,snapshots};
}

function priority(evidence){
 return evidence?.alignment[1]==='aligned'&&evidence.score>=3;
}

function coverage(evidence){
 if(!evidence)return 'unavailable';
 const [hour,four,daily]=evidence.alignment;
 if(hour!=='unavailable'&&four!=='unavailable'&&daily!=='unavailable'&&evidence.hourlyLocation!=='unavailable')return 'complete';
 return [hour,four,daily].some(status=>status!=='unavailable')?'partial':'unavailable';
}

function compare(a,b){
 const ranks={complete:2,partial:1,unavailable:0};
 const left=coverage(a),right=coverage(b);
 return ranks[right]-ranks[left] || (left==='complete'?
  Number(priority(b))-Number(priority(a)) || b.score-a.score:0);
}

function fiveMinuteStudy(candidate, all, now) {
  const start=all.findIndex(bar=>bar.start>=now);
  const bars=start<0?[]:all.slice(start,start+288);
  if(bars.length!==288||bars.some((bar,i)=>bar.start!==now+i*FIVE))return {status:'unavailable'};
  const make=(plan,at,maxBars)=>lifecycle.create({...plan,frame:'5'},at,{researchOnly:true,maxBars});
  const end=now+288*FIVE;
  const baseline=lifecycle.advance(make(candidate,now,288),bars,end);
  const buy=candidate.side==='BUY';
  let retested=false;
  for(const [i,bar] of bars.slice(0,12).entries()){
    if(buy?(bar.low<=candidate.stop||bar.high>=candidate.target):(bar.high>=candidate.stop||bar.low<=candidate.target))
      return {status:'invalidated-before-confirmation',baseline};
    retested ||= bar.low<=candidate.entry&&bar.high>=candidate.entry;
    if(!retested||!(buy?bar.close>candidate.entry&&bar.close>bar.open:bar.close<candidate.entry&&bar.close<bar.open))continue;
    const at=bar.start+FIVE;
    // The confirming close is the reference entry; lifecycle checks fills starting with the next candle.
    const outcome=lifecycle.advance(make({...candidate,entry:bar.close},at,287-i),bars.slice(i+1),end);
    return {status:'confirmed',baseline,outcome};
  }
  return {status:'no-confirmation',baseline};
}


return Object.freeze({fourHourCandles,directionReader,agreement,topDown,scanContext,priority,coverage,compare,fiveMinuteStudy});
});
