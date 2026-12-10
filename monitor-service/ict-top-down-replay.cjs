'use strict';

const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {createContext, runInContext} = require('node:vm');
const rules = require('../ict-decision-engine-708a.js');
const structure = require('../ict-structure-engine-702d.js');
const context = require('../ict-context-engine-703a.js');
const scenario = require('../ict-scenario-engine-703b.js');
const lifecycle = require('../ict-opportunity-lifecycle-708b.js');
const {archive, newsAt, readWindow, contextAt} = require('./ict-unseen-market-replay.cjs');

const MS = 900000, HORIZON = 96;
const browser = createContext({ICTStructureEngine: structure});
for (const file of ['ict-signal-engine-702e.js', 'ict-model-validation-704c3.js', 'ict-advanced-validation-704c4.js']) {
  runInContext(readFileSync(join(__dirname, '..', file), 'utf8'), browser, {filename: file});
}
function barsFrom(rows = [], frame, end) {
  const bars = rows.map(([time, open, high, low, close]) => ({start: Date.parse(time), open, high, low, close, confirmed: true}))
    .filter(bar => !(bar.start >= end));
  const result = structure.normalize(bars, frame, end);
  if (result.rejected || result.duplicates) throw Error('Invalid or duplicate source candles');
  return result.rows.map(bar => ({...bar, confirmed: true}));
}

const HOUR = 3600000;
const FRAMES = ['60', '240', 'D'];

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

function directionReader(series, frame) {
  const width = structure.FRAME_MS[frame];
  let end = 0;
  let analyzedEnd = -1;
  let snapshot;
  return now => {
    while (end < series.length && series[end].start + width <= now) end++;
    const latest = series[end - 1];
    if (!latest || now - (latest.start + width) >= width) return {direction:'unavailable'};
    if (end !== analyzedEnd) {
      const analysis = structure.analyze(series.slice(Math.max(0, end - 120), end), frame,
        {now, allowInsufficient: true});
      const event = analysis.events.findLast(item => item.type === 'BOS' || item.type === 'MSS');
      const direction = !analysis.eligible ? 'unavailable' :
        event && latest.start - event.at < 24 * width ? event.direction : 'neutral';
      snapshot={direction, range:analysis.eligible?analysis.range:null, zones:analysis.eligible?analysis.zones:[],
        previousRange:{high:latest.high,low:latest.low}};
      analyzedEnd = end;
    }
    return snapshot;
  };
}

function agreement(direction, side) {
  if (direction === 'bull' || direction === 'bear') return (side === 'BUY') === (direction === 'bull') ? 'aligned' : 'opposed';
  return direction;
}

function settle(candidate, symbol, market, at, future) {
  const record = lifecycle.create({...candidate, symbol, market, frame: '15',
    id: [candidate.model, candidate.side, at, candidate.entry].join('|'), formedAt: at}, at,
  {researchOnly: true, maxBars: HORIZON});
  const outcome = lifecycle.advance(record, future, at + HORIZON * MS);
  return {state: outcome.state, touched: outcome.activationAt !== null, r: outcome.outcomeR};
}

function summary(rows) {
  const settled = rows.filter(row => Number.isFinite(row.r));
  const won = settled.filter(row => row.state === 'won').length;
  return {seen: rows.length, touched: rows.filter(row => row.touched).length, won,
    lost: settled.length - won, ambiguous: rows.filter(row => row.state === 'ambiguous').length,
    gaps: rows.filter(row => row.state === 'gap').length,
    expired: rows.filter(row => row.state === 'expired').length,
    invalidated: rows.filter(row => row.state === 'invalidated').length,
    winRate: settled.length ? won / settled.length : null,
    meanNetR: settled.length ? settled.reduce((sum, row) => sum + row.r - 0.1, 0) / settled.length : null};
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
  return {alignment,hourlyLocation,fourHourZone:fourHourZone||null,score,
    dailyExternal:Number.isFinite(external)?{level:external,ahead:buy?external>price:external<price}:null,
    dollar, calendar:news.covered?(rules.nearNews(news.events,candidate.market,candidate.symbol,now).length?'near-event':'clear'):'unavailable',
    killZone:hourNY>=2&&hourNY<5?'London':hourNY>=7&&hourNY<10?'New York':null,
    m15:{sweepAt:candidate.modelEvidence[0]??null,shiftAt:candidate.modelEvidence[1]??null,
      fvgAt:candidate.modelType?null:candidate.modelEvidence[2]??null, formedAt:now}};
}

function fiveMinuteStudy(candidate, all, now) {
  const bars=all.slice(all.findIndex(bar=>bar.start>=now)).slice(0,288);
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

function replay(dataset, symbols, window, archives) {
  const rows = [];
  const coverage = {};
  const calendarByClose = new Map();
  const dollarSeries=barsFrom(dataset.assets.DXY?.['1h'],'60',window.end);
  for (const symbol of symbols) {
    const dollarReader=directionReader(dollarSeries,'60');
    const data = dataset.assets[symbol];
    const market = dataset.marketKinds[symbol] === 'metal' ? 'metals' : dataset.marketKinds[symbol];
    const bars = barsFrom(data['15m'], '15', window.end), hourly = barsFrom(data['1h'], '60', window.end);
    const seen = [];
    const fine=barsFrom(data['5m'],'5',window.end);
    const daily = barsFrom(data['1d'], 'D', window.end);
    const readers = [hourly, fourHourCandles(hourly), daily].map((series, index) => directionReader(series, FRAMES[index]));
    coverage[symbol] = {decisions: 0, calendarCovered: 0};
    for (let index = 0; index < bars.length; index++) {
      const last = bars[index], now = last.start + MS;
      const period = now < window.split ? 'selection' : 'validation';
      const boundary = period === 'selection' ? window.split : window.end;
      if (index < 249 || now < window.start || now + HORIZON * MS > boundary || index + HORIZON >= bars.length) continue;
      const prefix = bars.slice(index - 249, index + 1);
      if (!calendarByClose.has(now)) calendarByClose.set(now, newsAt(archives, now));
      const news = calendarByClose.get(now);
      coverage[symbol].decisions++;
      if (news.covered) coverage[symbol].calendarCovered++;
      const inspected = rules.inspect({market, symbol, frame: '15', now, candles15: prefix,
        ...contextAt(hourly, hourly, '15', now), displayCompleteModels: true, includeTurtleSoup: true, includeIfvg: true,
        newsChecked: news.covered, newsCovered: news.covered, events: news.events, structureEngine: structure,
        signalEngine: browser.ICTSignalEngine, contextEngine: context, scenarioEngine: scenario,
        advancedEngine: browser.ICTAdvancedValidation4C4});
      const baseline = inspected.opportunities.filter(item => item.formedAt === now && item.research.phase === 'observed');
      if (!baseline.length) continue;
      const directions = readers.map(read => read(now));
      const future = bars.slice(index + 1, index + 1 + HORIZON);
      for (const candidate of baseline) {
        const anchor = candidate.modelEvidence[0];
        const zone = candidate.zone || {low: candidate.entry, high: candidate.entry};
        const duplicate = seen.some(prior => prior.side === candidate.side && (
          (anchor != null && prior.anchor === anchor) ||
          (now - prior.at <= 4 * MS && prior.zone.low <= zone.high && zone.low <= prior.zone.high)));
        if (duplicate) continue;
        seen.push({side: candidate.side, anchor, zone, at: now});
        const dollar=market==='forex'&&symbol.endsWith('USD')?agreement(dollarReader(now).direction,candidate.side==='BUY'?'SELL':'BUY'):'not-applicable';
        rows.push({symbol, period, at: now, side: candidate.side, model: candidate.modelType || candidate.model,
          ...topDown(candidate,directions,last.close,dollar,news,now),
          rewardRisk:Math.abs((candidate.target-candidate.entry)/(candidate.stop-candidate.entry)),
          m5:fiveMinuteStudy(candidate,fine,now),...settle(candidate, symbol, market, now, future)});

      }
    }
  }
  return {coverage, rows};
}

function report(rows) {
  const baseline = summary(rows);
  const priority=rows.filter(row=>row.alignment[1]==='aligned'&&row.score>=3);
  const paired=rows.filter(row=>row.m5.status!=='unavailable');
  const asRow=o=>({state:o.state,touched:o.activationAt!==null,r:o.outcomeR});
  const pairGroups=Map.groupBy(rows.filter(row=>['EURUSD','GBPUSD'].includes(row.symbol)),row=>row.at+'|'+row.side);
  const pairComparisons=[...pairGroups.values()].filter(group=>new Set(group.map(row=>row.symbol)).size===2)
    .map(group=>group.sort((a,b)=>b.score-a.score||b.rewardRisk-a.rewardRisk).map(row=>({symbol:row.symbol,score:row.score,rewardRisk:row.rewardRisk})));
  return {baseline,priority:summary(priority),other:summary(rows.filter(row=>!priority.includes(row))),
    m5:{covered:paired.length,baseline:summary(paired.map(row=>asRow(row.m5.baseline))),
      confirmed:summary(paired.filter(row=>row.m5.outcome).map(row=>asRow(row.m5.outcome)))},
    dxyCovered:rows.filter(row=>!['unavailable','not-applicable'].includes(row.dollar)).length,
    agendaCovered:rows.filter(row=>row.calendar!=='unavailable').length,pairComparisons};

}

if (require.main === module) {
  const [file, start, split, end, ...symbols] = process.argv.slice(2);
  if (!file || !start || !split || !end || !symbols.length) throw Error('Expected snapshot START SPLIT END SYMBOL [SYMBOL...]');
  const dataset = JSON.parse(readFileSync(file, 'utf8'));
  const window = readWindow(start, split, end);
  if (!(Date.parse(dataset.updatedAt) >= window.end)) throw Error('Snapshot predates end of evaluation');
  const {coverage, rows} = replay(dataset, symbols, window, archive(window));
  console.log(JSON.stringify({source: dataset.source, start, split, end, coverage,
    overall: Object.fromEntries(['selection', 'validation'].map(period => [period, report(rows.filter(row => row.period === period))])),
    breakdown: Object.fromEntries(symbols.map(symbol => [symbol, Object.fromEntries(['selection', 'validation'].map(period => [
      period, report(rows.filter(row => row.symbol === symbol && row.period === period))
    ]))])), rows}, null, 2));
}

module.exports = {fourHourCandles, directionReader, fiveMinuteStudy, topDown, replay, report};
