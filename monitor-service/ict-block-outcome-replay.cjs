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

function blockCandidates(bars, analysis, last) {
  const prior = bars.at(-2);
  const candidates = [];
  for (const [direction, side, pivotType] of [['bull', 'BUY', 'swing-high'], ['bear', 'SELL', 'swing-low']]) {
    const sign = side === 'BUY' ? 1 : -1;
    const impulse = sign * (last.close - last.open);
    const averageBody = bars.slice(-21, -1).reduce((sum, bar) => sum + Math.abs(bar.close - bar.open), 0) / 20;
    if (impulse < 1.5 * averageBody || impulse <= 0) continue;
    const pivot = analysis.pivots.findLast(item => item.type === pivotType && item.confirmedAt < last.start);
    const breaksPivot = pivot && sign * (last.close - pivot.level) > 0 && sign * (prior.close - pivot.level) <= 0;

    const add = (model, block, stop, zone) => {
      const entry = (zone.low + zone.high) / 2;
      if (sign * (last.close - entry) <= 0) return;
      const risk = sign * (entry - stop);
      if (risk <= 0) return;
      const legHigh = Math.max(last.high, prior.high);
      const legLow = Math.min(last.low, prior.low);
      const target = entry + sign * 2 * risk;
      if (sign * (target - (sign > 0 ? legHigh : legLow)) <= 0) return;
      const candidate = plan(model, side, entry, stop, target, block.start, zone);
      if (candidate) candidates.push(candidate);
    };

    // The last opposite close immediately before a confirmed displaced break.
    if (breaksPivot && sign * (prior.close - prior.open) < 0) {
      const stop = sign > 0 ? Math.min(prior.low, last.low) : Math.max(prior.high, last.high);
      add('Order Block', prior, stop, {low: Math.min(prior.open, prior.close), high: Math.max(prior.open, prior.close)});
    }

    // A sweep wick confirmed by displacement on the following candle.
    const swept = analysis.events.some(event => event.type === 'SWEEP' && event.direction === direction && event.at === prior.start);
    const edge = sign > 0 ? Math.min(prior.open, prior.close) : Math.max(prior.open, prior.close);
    const extreme = sign > 0 ? prior.low : prior.high;
    const wick = sign * (edge - extreme);
    const bodyFarEdge = sign > 0 ? Math.max(prior.open, prior.close) : Math.min(prior.open, prior.close);
    if (swept && sign * (last.close - bodyFarEdge) > 0 && wick > 0 && wick >= Math.abs(prior.open - prior.close) &&
        sign * ((sign > 0 ? last.low : last.high) - extreme) > 0) {
      add('Rejection Block', prior, extreme, {low: Math.min(edge, extreme), high: Math.max(edge, extreme)});
    }
  }
  return candidates;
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
  const calendarByClose = new Map();
  for (const symbol of symbols) {
    const data = dataset.assets[symbol];
    const market = dataset.marketKinds[symbol] === 'metal' ? 'metals' : dataset.marketKinds[symbol];
    const bars = barsFrom(data['15m'], '15', window.end), hourly = barsFrom(data['1h'], '60', window.end);
    const seen = [], baselineSeen = [], modelSeen = new Map();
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
      const analysis = structure.analyze(prefix, '15', {now});
      const additional = analysis.eligible ? blockCandidates(prefix, analysis, last) : [];
      const future = bars.slice(index + 1, index + 1 + HORIZON);
      for (const candidate of baseline.map(item => ({...item, baseline: true, anchor: item.modelEvidence[0],
        zone: item.zone || {low: item.entry, high: item.entry}})).concat(additional)) {
        const overlaps = prior => prior.side === candidate.side && (
          (prior.anchor != null && prior.anchor === candidate.anchor) ||
          (now - prior.at <= 4 * MS && prior.zone.low <= candidate.zone.high && candidate.zone.low <= prior.zone.high));
        const duplicate = seen.some(overlaps);
        const baselineDuplicate = candidate.baseline && baselineSeen.some(overlaps);
        if (!duplicate) seen.push({...candidate, at: now});
        if (candidate.baseline && !baselineDuplicate) baselineSeen.push({...candidate, at: now});
        const priorModel = modelSeen.get(candidate.model) || [];
        const modelDuplicate = priorModel.some(overlaps);
        if (!candidate.baseline && !modelDuplicate) {
          priorModel.push({...candidate, at: now});
          modelSeen.set(candidate.model, priorModel);
        }
        rows.push({symbol, period, at: now, model: candidate.modelType || candidate.model,
          baseline: !!candidate.baseline, duplicate, baselineDuplicate, modelDuplicate, calendarCovered: news.covered,
          ...(!duplicate || (candidate.baseline ? !baselineDuplicate : !modelDuplicate) ? settle(candidate, symbol, market, now, future) : {})});
      }
    }
  }
  return {coverage, rows};
}

function report(rows) {
  const unique = rows.filter(row => !row.duplicate);
  const baseline = rows.filter(row => row.baseline && !row.baselineDuplicate);
  return {baseline: summary(baseline), combined: summary(unique),
    orderBlock: summary(rows.filter(row => !row.baseline && !row.modelDuplicate && row.model === 'Order Block')),
    rejectionBlock: summary(rows.filter(row => !row.baseline && !row.modelDuplicate && row.model === 'Rejection Block')),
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

module.exports = {blockCandidates, replay, report};
