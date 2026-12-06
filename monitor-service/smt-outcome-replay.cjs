'use strict';

const {readFileSync} = require('node:fs');
const rules = require('../ict-decision-engine-708a.js');
const structure = require('../ict-structure-engine-702d.js');
const {join} = require('node:path');
const {createContext, runInContext} = require('node:vm');
const context = require('../ict-context-engine-703a.js');
const scenario = require('../ict-scenario-engine-703b.js');
const browser = createContext({ICTStructureEngine: structure});
for (const file of ['ict-signal-engine-702e.js', 'ict-model-validation-704c3.js', 'ict-advanced-validation-704c4.js']) {
  runInContext(readFileSync(join(__dirname, '..', file), 'utf8'), browser, {filename: file});
}
const lifecycle = require('../ict-opportunity-lifecycle-708b.js');
const {archive, newsAt, readWindow, contextAt} = require('./ict-unseen-market-replay.cjs');

const HORIZON = 24 * 3600000;
const HISTORY_KEYS = {'5':'5m', '15':'15m', '60':'1h', '240':'4h', D:'1d'};

function readBars(rows, frame, cutoff) {
  const parsed = (rows || []).map(([time, open, high, low, close]) => ({
    start: Date.parse(time), open, high, low, close, confirmed: true
  })).filter(bar => !(bar.start >= cutoff));
  const normalized = structure.normalize(parsed, frame, cutoff);
  if (normalized.rejected || normalized.duplicates) throw Error('Invalid or duplicate historical bars');
  return normalized.rows.map(bar => ({...bar, confirmed: true}));
}

function replay(dataset, frame, window, archives) {
  const ms = structure.FRAME_MS[frame];
  const higherFrame = rules.contextFrame(frame);
  const markets = ['forex', 'crypto'];
  const series = Object.entries(dataset.assets).filter(([symbol]) => markets.includes(dataset.marketKinds[symbol]));
  const barsBySymbol = new Map(series.map(([symbol, candles]) => [
    symbol, readBars(candles[HISTORY_KEYS[frame]], frame, window.end)
  ]));
  const outcomes = [];
  const coverage = {};
  const calendarByClose = new Map();
  const barCount = HORIZON / ms;
  for (const [symbol, candles] of series) {
    const market = dataset.marketKinds[symbol];
    const bars = barsBySymbol.get(symbol);
    const hourly = readBars(candles['1h'], '60', window.end);
    const higher = higherFrame === '60' ? hourly : readBars(candles[HISTORY_KEYS[higherFrame]], higherFrame, window.end);
    const peers = rules.smtPeers(symbol, market);
    const counts = coverage[symbol] = {
      market, bars: bars.length, peers: peers.length,
      peersWithBars: peers.filter(peer => dataset.marketKinds[peer] === market && barsBySymbol.get(peer)?.length).length,
      decisions: 0, calendarMissing: 0
    };
    if (!hourly.length || !higher.length) continue;
    for (let n = 33; n <= bars.length; n++) {
      const now = bars[n - 1].start + ms;
      const period = now < window.split ? 'selection' : 'validation';
      const boundary = period === 'selection' ? window.split : window.end;
      if (now < window.start || now + HORIZON > boundary || n + barCount > bars.length) continue;
      const prefix = bars.slice(Math.max(0, n - 250), n);
      if (!calendarByClose.has(now)) calendarByClose.set(now, newsAt(archives, now));
      const news = calendarByClose.get(now);
      counts.decisions++;
      if (!news.covered) counts.calendarMissing++;
      const inspected = rules.inspect({
        market, symbol, frame, now, candles15: prefix, ...contextAt(hourly, higher, frame, now),
        displayCompleteModels: true, includeTurtleSoup: true, includeIfvg: true, newsCovered: news.covered,
        newsChecked: archives.some(snapshot => snapshot.availableAt <= now), events: news.events,
        structureEngine: structure, signalEngine: browser.ICTSignalEngine, contextEngine: context, scenarioEngine: scenario, advancedEngine: browser.ICTAdvancedValidation4C4
      });
      for (const plan of inspected.opportunities.filter(plan => plan.formedAt === now)) {
        const sweep = rules.smtSweepAt(plan, ms);
        const references = new Map(peers.filter(peer => dataset.marketKinds[peer] === market).map(peer => [
          peer, (barsBySymbol.get(peer) || []).filter(bar => bar.start <= sweep).slice(-33)
        ]));
        const smt = rules.smtEvidence(plan, prefix, references, ms);
        const record = lifecycle.create({...plan, frame}, now, {researchOnly: true, maxBars: barCount});
        const outcome = lifecycle.advance(record, bars.slice(n, n + barCount), now + HORIZON);
        outcomes.push({
          market, symbol, frame, period, side: plan.side, model: plan.modelType || plan.model,
          formedAt: now, smt, calendarCovered: news.covered, blocked: Boolean(plan.blocks?.length),
          state: outcome.state, touched: outcome.activationAt !== null, outcomeR: outcome.outcomeR
        });
      }
    }
  }
  return {coverage, outcomes};
}

function summarize(rows) {
  const counts = {opportunities: rows.length, touched: 0, won: 0, lost: 0, invalidated: 0, ambiguous: 0, gap: 0, expired: 0};
  for (const row of rows) {
    counts[row.state]++;
    counts.touched += Number(row.touched);
  }
  const settled = counts.won + counts.lost;
  return {...counts, touchRate: rows.length ? counts.touched / rows.length : null,
    targetPerOpportunity: rows.length ? counts.won / rows.length : null,
    targetAmongSettled: settled ? counts.won / settled : null};
}

function comparisons(rows) {
  const groups = Map.groupBy(rows, row => [row.market, row.period, row.symbol, row.frame, row.model].join('|'));
  return Object.fromEntries([...groups].map(([key, group]) => {
    const matched = group.filter(row => row.smt.status === 'matched' && !row.smt.partial);
    const none = group.filter(row => row.smt.status === 'none');
    const partial = group.filter(row => row.smt.partial);
    const unavailable = group.length - matched.length - none.length - partial.length;
    const byBenchmark = group[0].market === 'crypto' ? Object.fromEntries(['BTCUSDT', 'ETHUSDT'].map(symbol => [
      symbol, summarize(matched.filter(row => row.smt.matches?.some(match => match.symbol === symbol)))
    ])) : undefined;
    return [key, {all: summarize(group), matched: summarize(matched), none: summarize(none), partial: summarize(partial),
      unavailable, coverageIfRequired: matched.length / group.length, byBenchmark}];
  }));
}

if (require.main === module) {
  const [file, frame, start, split, end] = process.argv.slice(2);
  if (!file || !['5', '15', '60', '240'].includes(frame) || !start || !split || !end) {
    throw Error('Usage: node monitor-service/smt-outcome-replay.cjs snapshot.json 15 START SPLIT END');
  }
  const dataset = JSON.parse(readFileSync(file, 'utf8'));
  const window = readWindow(start, split, end);
  if (Date.parse(dataset.updatedAt) < window.end || !Number.isFinite(Date.parse(dataset.updatedAt))) {
    throw Error('Snapshot must cover the requested dates');
  }
  const archives = archive(window);
  const {coverage, outcomes} = replay(dataset, frame, window, archives);
  console.log(JSON.stringify({
    source: dataset.source, start, split, end, calendarSnapshots: archives.length, coverage,
    comparisons: comparisons(outcomes), calendarCoveredComparisons: comparisons(outcomes.filter(row => row.calendarCovered)),
    outcomes
  }, null, 2));
}
