(() => {
  'use strict';
  const core=window.ICTTopDownContext, structure=window.ICTStructureEngine;
  const lifecycle=window.ICTOpportunityLifecycle708B, econ=window.ICTEconomicLink706A;
  const key='ict-top-down-observations-v1', interval=900000, horizon=96*interval, cap=200;
  if(!core||!structure||!lifecycle||!econ)return;

  function read(){
    try{
      const rows=JSON.parse(localStorage.getItem(key)||'[]');
      return Array.isArray(rows)?rows.filter(row=>row&&row.evidence&&lifecycle.valid(row.plan)):[];
    }catch{return []}
  }
  function persist(rows){
    try{localStorage.setItem(key,JSON.stringify(rows.slice(0,cap)));return true}catch{return false}
  }
  function clean(raw,frame,now){
    return structure.normalize(raw||[],frame,now).rows.map(bar=>({...bar,confirmed:true}));
  }

  function capture(result,data,news){
    if(result.frame!=='15'||!result.opportunities.length)return;
    const now=result.checkedAt, closes=clean(data.entryBars,'15',now);
    const last=closes.at(-1);
    if(!last||now>=last.start+2*interval)return;
    const formedAt=last.start+interval;
    const fresh=result.opportunities.filter(plan=>plan.formedAt===formedAt&&plan.research?.phase==='observed'&&lifecycle.valid({...plan,frame:'15'}));
    if(!fresh.length)return;
    const rows=read(), keys=new Set(rows.map(row=>row.plan.key));
    const hourly=clean(data.hourly,'60',now);
    const snapshots=[hourly,core.fourHourCandles(hourly),clean(data.weeklyDaily,'D',now)]
      .map((series,i)=>core.directionReader(series,['60','240','D'][i])(now));
    const calendar={events:news.events,covered:econ.scheduleCovers(news.parts||[],now)};
    for(const opportunity of fresh){
      const plan=lifecycle.create({...opportunity,frame:'15'},now,{researchOnly:true,maxBars:96,source:result.source});
      if(keys.has(plan.key))continue;
      const evidence=core.topDown(opportunity,snapshots,last.close,'unavailable',calendar,now);
      rows.unshift({plan,evidence,priority:evidence.alignment[1]==='aligned'&&evidence.score>=3,
        rewardRisk:Math.abs((plan.target-plan.entry)/(plan.entry-plan.stop)),fine:{status:'pending'}});
      keys.add(plan.key);
    }
    persist(rows);
  }

  async function history(plan,frame){
    const limit=frame==='5'?1000:350;
    if(plan.market==='crypto')return window.ICTLiveFeed.fetchHistory({symbol:plan.symbol,interval:frame,limit,signal:AbortSignal.timeout(15000)});
    const api=window.ICTPublicMarkets;
    return api.get(api.resolve(plan.market,plan.symbol),api.FRAME_BY_MINUTES[frame],{limit});
  }
  async function update(){
    const now=Date.now(),rows=read(),updates=new Map();
    const open=rows.filter(row=>!lifecycle.closed(row.plan)||['pending','unavailable'].includes(row.fine?.status));
    const groups=Map.groupBy(open,row=>row.plan.market+'|'+row.plan.symbol);
    let failures=0;
    for(const group of groups.values()){
      const maturity=row=>Math.ceil(row.plan.observedAt/interval)*interval+horizon;
      const needsM5=group.some(row=>now>=maturity(row)&&['pending','unavailable'].includes(row.fine?.status));
      const [entry,fine]=await Promise.allSettled([
        group.some(row=>!lifecycle.closed(row.plan))?history(group[0].plan,'15'):[],
        needsM5?history(group[0].plan,'5'):[]
      ]);
      failures+=Number(entry.status==='rejected')+Number(fine.status==='rejected');
      const entryBars=clean(entry.value,'15',now),fineBars=clean(fine.value,'5',now);
      for(const row of group){
        if(entryBars.length&&!lifecycle.closed(row.plan))row.plan=lifecycle.advance(row.plan,entryBars,now);
        if(needsM5&&now>=maturity(row)&&['pending','unavailable'].includes(row.fine?.status)){
          const at=maturity(row)-horizon;
          const result=core.fiveMinuteStudy(row.plan,fineBars,at);
          const brief=record=>record?{state:record.state,outcomeR:record.outcomeR,activationAt:record.activationAt}:null;
          row.fine={status:result.status,baseline:brief(result.baseline),outcome:brief(result.outcome)};
        }
        updates.set(row.plan.key,row);
      }
    }
    const latest=read().map(row=>{
      const updated=updates.get(row.plan.key);
      return updated&&updated.plan.updatedAt>=row.plan.updatedAt?updated:row;
    });
    return {failures,saved:persist(latest)};
  }

  function pairs(rows){
    const forex=rows.filter(row=>row.plan.market==='forex'&&['EURUSD','GBPUSD'].includes(row.plan.symbol));
    const groups=Map.groupBy(forex,row=>row.plan.formedAt+'|'+row.plan.side);
    return [...groups.values()].filter(group=>new Set(group.map(row=>row.plan.symbol)).size===2)
      .map(group=>group.sort((a,b)=>b.evidence.score-a.evidence.score||b.rewardRisk-a.rewardRisk));
  }
  window.ICTTopDownObservations=Object.freeze({capture,read,update,pairs});
})();
