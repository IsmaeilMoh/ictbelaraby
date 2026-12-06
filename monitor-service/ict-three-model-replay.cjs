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

const MS = 900000, HORIZON = 96, DAY = 86400000;
const browser = createContext({ICTStructureEngine: structure});
for (const file of ['ict-signal-engine-702e.js', 'ict-model-validation-704c3.js', 'ict-advanced-validation-704c4.js']) {
  runInContext(readFileSync(join(__dirname, '..', file), 'utf8'), browser, {filename: file});
}
const ny = new Intl.DateTimeFormat('en-US', {timeZone: 'America/New_York', year: 'numeric',
  month: 'numeric', day: 'numeric', hour: 'numeric', hourCycle: 'h23'});

function localTime(at) {
  const parts = Object.fromEntries(ny.formatToParts(at).filter(part => part.type !== 'literal').map(part => [part.type, Number(part.value)]));
  const day = Date.UTC(parts.year, parts.month - 1, parts.day);
  const tradeDay = day + (parts.hour >= 17 ? DAY : 0);
  return {weekday: new Date(day).getUTCDay(), hour: parts.hour,
    week: tradeDay - ((new Date(tradeDay).getUTCDay() + 6) % 7) * DAY};
}

function barsFrom(rows, frame, end) {
  const bars = rows.map(([time, open, high, low, close]) => ({start: Date.parse(time), open, high, low, close, confirmed: true}))
    .filter(bar => !(bar.start >= end));
  const result = structure.normalize(bars, frame, end);
  if (result.rejected || result.duplicates) throw Error('Invalid or duplicate source candles');
  return result.rows.map(bar => ({...bar, confirmed: true}));
}

function plan(model, side, entry, stop, target, anchor, zone = {low: entry, high: entry}) {
  const sign = side === 'BUY' ? 1 : -1;
  if (!(sign * (entry - stop) > 0 && sign * (target - entry) > 0)) return null;
  return {model, side, entry, stop, target, anchor, zone};
}

function breaker(bars, analysis, last) {
  const matches = [];
  for (const [direction, side, sweptType, crossedType] of [
    ['bull', 'BUY', 'swing-low', 'swing-high'], ['bear', 'SELL', 'swing-high', 'swing-low']
  ]) {
    const up = side === 'BUY';
    const sweep = analysis.events.findLast(event => event.type === 'SWEEP' && event.direction === direction &&
      event.at < last.start && event.at >= last.start - 12 * MS);
    if (!sweep) continue;
    const swept = analysis.pivots.findLast(pivot => pivot.type === sweptType && pivot.level === sweep.level && pivot.confirmedAt < sweep.at);
    if (!swept) continue;
    const crossed = analysis.pivots.findLast(pivot => pivot.type === crossedType && pivot.start > swept.start && pivot.confirmedAt < sweep.at);
    if (!crossed || !(up ? last.close > crossed.level : last.close < crossed.level)) continue;
    const leg = bars.filter(bar => bar.start >= sweep.at);
    if (leg.slice(0, -1).some(bar => up ? bar.close > crossed.level : bar.close < crossed.level)) continue;
    const stop = up ? leg[0].low : leg[0].high;
    if (leg.slice(1).some(bar => up ? bar.low <= stop : bar.high >= stop)) continue;
    const candle = bars.find(bar => bar.start === crossed.start);
    if (!candle) continue;
    const zone = {low: Math.min(candle.open, candle.close), high: Math.max(candle.open, candle.close)};
    const entry = up ? zone.high : zone.low;
    const target = analysis.pivots.filter(pivot => pivot.type === crossedType && pivot.confirmedAt < last.start &&
      (up ? pivot.level > last.high && pivot.level - entry >= 2 * (entry - stop)
        : pivot.level < last.low && entry - pivot.level >= 2 * (stop - entry)))
      .sort((a, b) => Math.abs(a.level - entry) - Math.abs(b.level - entry))[0]?.level;
    const candidate = plan('Breaker', side, entry, stop, target, sweep.at, zone);
    if (candidate) matches.push(candidate);
  }
  return matches;
}

function friday(analysis, last, week, previous) {
  const {weekday, hour} = localTime(last.start);
  if (weekday !== 5 || hour < 9 || hour >= 16 || !previous || !week || !Number.isFinite(previous.high)) return [];
  const shift = analysis.events.find(event => event.type === 'MSS' && event.at === last.start);
  if (!shift) return [];
  const sell = shift.direction === 'bear';
  const hit = sell ? week.highHit : week.lowHit;
  if (hit == null || hit >= last.start) return [];
  const swing = sell ? week.high : week.low;
  const target = swing + (sell ? -1 : 1) * (week.high - week.low) * 0.25;
  const candidate = plan('TGIF', sell ? 'SELL' : 'BUY', shift.level, swing, target, hit);
  return candidate ? [candidate] : [];
}

function updateWeek(week, previous, bar) {
  week.high = Math.max(week.high, bar.high);
  week.low = Math.min(week.low, bar.low);
  if (!previous) return;
  if (bar.high >= previous.high) week.highHit ??= bar.start;
  if (bar.low <= previous.low) week.lowHit ??= bar.start;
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

function replay(dataset, symbols, window, archives) {
  const rows = [];
  const coverage = {};
  for (const symbol of symbols) {
    const data = dataset.assets[symbol];
    const market = dataset.marketKinds[symbol] === 'metal' ? 'metals' : dataset.marketKinds[symbol];
    const bars = barsFrom(data['15m'], '15', window.end), hourly = barsFrom(data['1h'], '60', window.end);
    let week, previous;
    const seen = [], baselineSeen = [];
    coverage[symbol] = {decisions: 0, calendarCovered: 0};
    for (let index = 0; index < bars.length; index++) {
      const last = bars[index], now = last.start + MS;
      const time = localTime(last.start);
      if (week?.key !== time.week) {
        previous = week?.key === time.week - 7 * DAY && week.startedAt < week.key ? week : null;
        week = {key: time.week, startedAt: last.start, high: -Infinity, low: Infinity};
      }
      updateWeek(week, previous, last);
      const period = now < window.split ? 'selection' : 'validation';
      const boundary = period === 'selection' ? window.split : window.end;
      if (index < 249 || now < window.start || now + HORIZON * MS > boundary || index + HORIZON >= bars.length) continue;
      const prefix = bars.slice(index - 249, index + 1);
      const news = newsAt(archives, now);
      coverage[symbol].decisions++;
      if (news.covered) coverage[symbol].calendarCovered++;
      const inspected = rules.inspect({market, symbol, frame: '15', now, candles15: prefix,
        ...contextAt(hourly, hourly, '15', now), displayCompleteModels: true, includeTurtleSoup: true, includeIfvg: true,
        newsChecked: news.covered, newsCovered: news.covered, events: news.events, structureEngine: structure,
        signalEngine: browser.ICTSignalEngine, contextEngine: context, scenarioEngine: scenario,
        advancedEngine: browser.ICTAdvancedValidation4C4});
      const baseline = inspected.opportunities.filter(item => item.formedAt === now && item.research.phase === 'observed');
      const analysis = structure.analyze(prefix, '15', {now});
      const additional = analysis.eligible ? [...breaker(prefix, analysis, last), ...friday(analysis, last, week, previous)] : [];
      const future = bars.slice(index + 1, index + 1 + HORIZON);
      for (const candidate of baseline.map(item => ({...item, baseline: true, anchor: item.modelEvidence[0],
        zone: item.zone || {low: item.entry, high: item.entry}, fvg: item.modelEvidence[2]})).concat(additional)) {
        const overlaps = prior => prior.side === candidate.side && (
          (prior.anchor != null && prior.anchor === candidate.anchor) ||
          (now - prior.at <= 4 * MS && prior.zone.low <= candidate.zone.high && candidate.zone.low <= prior.zone.high));
        const duplicate = seen.some(overlaps);
        const baselineDuplicate = candidate.baseline && baselineSeen.some(overlaps);
        if (!duplicate) seen.push({...candidate, at: now});
        if (candidate.baseline && !baselineDuplicate) baselineSeen.push({...candidate, at: now});
        const standardFvg = !!candidate.baseline && !candidate.modelType && candidate.fvg != null;
        const hour = standardFvg ? localTime(candidate.fvg).hour : null;
        const silverWindow = [3, 10, 14].includes(hour) ? hour : null;
        const previousDay = inspected.context?.previousDay;
        const dailyObjective = candidate.side === 'BUY' ? previousDay?.high : previousDay?.low;
        const objectiveAhead = Number.isFinite(dailyObjective) &&
          (candidate.side === 'BUY' ? dailyObjective > last.high : dailyObjective < last.low);
        rows.push({symbol, period, at: now, model: candidate.modelType || candidate.model,
          baseline: !!candidate.baseline, standardFvg, silverWindow, objectiveAhead, duplicate, baselineDuplicate,
          calendarCovered: news.covered,
          ...(!duplicate || (candidate.baseline && !baselineDuplicate) ? settle(candidate, symbol, market, now, future) : {})});
      }
    }
  }
  return {coverage, rows};
}

function report(rows) {
  const unique = rows.filter(row => !row.duplicate);
  const baseline = rows.filter(row => row.baseline && !row.baselineDuplicate);
  const standardFvg = baseline.filter(row => row.standardFvg);
  const inside = standardFvg.filter(row => row.silverWindow !== null);
  const outside = standardFvg.filter(row => row.silverWindow === null);
  return {baseline: summary(baseline), combined: summary(unique),
    breaker: summary(unique.filter(row => !row.baseline && row.model === 'Breaker')),
    tgif: summary(unique.filter(row => !row.baseline && row.model === 'TGIF')),
    silverInside: summary(inside), silverOutside: summary(outside),
    silverByWindow: Object.fromEntries([3, 10, 14].map(hour => [hour, summary(inside.filter(row => row.silverWindow === hour))])),
    silverWithObjectiveAhead: summary(inside.filter(row => row.objectiveAhead)),
    outsideWithObjectiveAhead: summary(outside.filter(row => row.objectiveAhead)),
    duplicates: rows.filter(row => row.duplicate).length};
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
