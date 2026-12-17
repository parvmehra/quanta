import { yahooFinance } from '../services/yahoo.js';
import { log } from '../utils/logger.js';

const SOURCE = 'Yahoo Finance';
const OVERVIEW_TTL_MS = 60 * 1000;
const MOVERS_TTL_MS = 2 * 60 * 1000;
const MIN_US_MARKET_CAP = 2_000_000_000;
const FINNHUB_API_KEY = process.env.FINNHUB_API_KEY;
const FINNHUB_US_SAMPLE = [
  'AAPL', 'MSFT', 'NVDA', 'AMZN', 'GOOGL', 'META', 'TSLA', 'AVGO', 'BRK.B', 'WMT',
  'LLY', 'JPM', 'V', 'ORCL', 'NFLX',
];
const US_INDEX_ETF_PROXIES = {
  '^GSPC': 'SPY',
  '^IXIC': 'QQQ',
  '^DJI': 'DIA',
};

const INDICES = [
  { symbol: '^GSPC', name: 'S&P 500', region: 'US' },
  { symbol: '^IXIC', name: 'NASDAQ Composite', region: 'US' },
  { symbol: '^DJI', name: 'Dow Jones', region: 'US' },
  { symbol: '^NSEI', name: 'NIFTY 50', region: 'IN' },
  { symbol: '^BSESN', name: 'S&P BSE SENSEX', region: 'IN' },
];

const NIFTY_50 = [
  'RELIANCE', 'TCS', 'HDFCBANK', 'ICICIBANK', 'INFY', 'BHARTIARTL', 'SBIN', 'LT', 'ITC', 'HINDUNILVR',
  'KOTAKBANK', 'AXISBANK', 'BAJFINANCE', 'MARUTI', 'SUNPHARMA', 'ASIANPAINT', 'HCLTECH', 'NTPC', 'ULTRACEMCO', 'TITAN',
  'ONGC', 'POWERGRID', 'M&M', 'WIPRO', 'NESTLEIND', 'TATASTEEL', 'JSWSTEEL', 'COALINDIA', 'ADANIENT', 'ADANIPORTS',
  'BAJAJFINSV', 'TECHM', 'INDUSINDBK', 'GRASIM', 'HINDALCO', 'DRREDDY', 'CIPLA', 'EICHERMOT', 'APOLLOHOSP', 'BPCL',
  'TATACONSUM', 'SBILIFE', 'HDFCLIFE', 'BRITANNIA', 'DIVISLAB', 'HEROMOTOCO', 'TRENT', 'TMPV', 'SHRIRAMFIN', 'BAJAJ-AUTO',
].map((s) => `${s}.NS`);

const cache = new Map();
const fresh = (key, ttl) => {
  const hit = cache.get(key);
  return hit && Date.now() - hit.at < ttl ? hit.data : null;
};

const toRow = (q) => ({
  symbol: q.symbol,
  name: q.shortName || q.longName || q.symbol,
  price: q.regularMarketPrice ?? null,
  change: q.regularMarketChange ?? null,
  changePercent: q.regularMarketChangePercent ?? null,
  volume: q.regularMarketVolume ?? null,
  marketCap: q.marketCap ?? null,
  currency: q.currency || (q.symbol?.endsWith('.NS') || q.symbol?.endsWith('.BO') ? 'INR' : 'USD'),
});

const hasPrice = (r) => r.price !== null && r.price > 0 && r.changePercent !== null;

async function finnhubQuote(symbol) {
  if (!FINNHUB_API_KEY || FINNHUB_API_KEY === 'demo') return null;
  const response = await fetch(`https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(symbol)}`, {
    headers: { 'X-Finnhub-Token': FINNHUB_API_KEY },
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Finnhub HTTP ${response.status}`);
  return response.json();
}

function toFinnhubRow(symbol, quote) {
  if (!(quote?.c > 0) || !Number.isFinite(quote?.dp)) return null;
  return {
    symbol,
    name: symbol,
    price: quote.c,
    change: quote.d ?? null,
    changePercent: quote.dp,
    volume: null,
    marketCap: null,
    currency: 'USD',
  };
}

const unavailable = (res, what, err) => {
  log.warn(`Market ${what} unavailable:`, err?.message);
  return res.status(503).json({ code: 'DATA_UNAVAILABLE', message: `${what} data is temporarily unavailable.` });
};

export const getOverview = async (_req, res) => {
  const cached = fresh('overview', OVERVIEW_TTL_MS);
  if (cached) return res.json(cached);
  const indices = await Promise.all(INDICES.map(async (index) => {
    try {
      const quote = await yahooFinance.quote(index.symbol, {}, { validateResult: false });
      if (quote?.regularMarketPrice > 0 && quote.regularMarketChangePercent != null) {
        return {
          symbol: index.symbol,
          name: index.name,
          region: index.region,
          price: quote.regularMarketPrice,
          change: quote.regularMarketChange ?? null,
          changePercent: quote.regularMarketChangePercent,
          asOf: quote.regularMarketTime ? new Date(quote.regularMarketTime).toISOString() : null,
          marketState: quote.marketState ?? null,
          provider: SOURCE,
        };
      }
    } catch (err) {
      log.warn(`Yahoo index ${index.symbol} unavailable:`, err.message);
    }

    const proxy = US_INDEX_ETF_PROXIES[index.symbol];
    if (!proxy || !FINNHUB_API_KEY || FINNHUB_API_KEY === 'demo') return null;
    try {
      const quote = await finnhubQuote(proxy);
      const row = toFinnhubRow(proxy, quote);
      if (!row) return null;
      return {
        symbol: index.symbol,
        name: `${index.name} (ETF proxy: ${proxy})`,
        region: index.region,
        price: row.price,
        change: row.change,
        changePercent: row.changePercent,
        asOf: quote.t ? new Date(quote.t * 1000).toISOString() : null,
        marketState: null,
        provider: 'Finnhub ETF proxy',
      };
    } catch (err) {
      log.warn(`Finnhub index proxy ${proxy} unavailable:`, err.message);
      return null;
    }
  }));
  const availableIndices = indices.filter(Boolean);
  if (!availableIndices.length) {
    return unavailable(res, 'Index', new Error('Yahoo Finance and available US index proxy providers returned no quotes'));
  }
  const sources = [...new Set(availableIndices.map((row) => row.provider))];
  const data = { source: sources.join(' + '), delayed: true, fetchedAt: new Date().toISOString(), indices: availableIndices };
  cache.set('overview', { at: Date.now(), data });
  return res.json(data);
};

async function usMovers() {
  const run = async (scrId) => {
    const r = await yahooFinance.screener({ scrIds: scrId, count: 50 }, {}, { validateResult: false });
    return (r.quotes || [])
      .filter((q) => (q.marketCap ?? 0) >= MIN_US_MARKET_CAP)
      .map(toRow).filter(hasPrice).slice(0, 10);
  };
  const [gainers, losers, active] = await Promise.all([run('day_gainers'), run('day_losers'), run('most_actives')]);
  return {
    universe: `US-listed stocks, Yahoo predefined screeners, market cap ≥ $${MIN_US_MARKET_CAP / 1e9}B`,
    gainers, losers, active,
  };
}

async function usSampleMovers() {
  if (!FINNHUB_API_KEY || FINNHUB_API_KEY === 'demo') throw new Error('Finnhub API key is not configured');
  const quotes = await Promise.allSettled(FINNHUB_US_SAMPLE.map(async (symbol) => {
    const quote = await finnhubQuote(symbol);
    return toFinnhubRow(symbol, quote);
  }));
  const rows = quotes.flatMap((item) => item.status === 'fulfilled' && item.value ? [item.value] : []);
  if (!rows.length) throw new Error('Finnhub returned no quotes for the tracked US basket');
  const ranked = [...rows].sort((a, b) => b.changePercent - a.changePercent);
  return {
    universe: 'Tracked large-cap US sample (15 symbols), not market-wide. Volume rankings are unavailable from fallback data.',
    gainers: ranked.filter((r) => r.changePercent > 0).slice(0, 10),
    losers: ranked.filter((r) => r.changePercent < 0).reverse().slice(0, 10),
    active: [],
  };
}

async function indiaMovers() {
  const quotes = await yahooFinance.quote(NIFTY_50, {}, { validateResult: false });
  const rows = (Array.isArray(quotes) ? quotes : [quotes]).map(toRow).filter(hasPrice);
  const byChange = [...rows].sort((a, b) => b.changePercent - a.changePercent);
  return {
    universe: 'NIFTY 50 constituents (fixed list of 50 symbols)',
    gainers: byChange.filter((r) => r.changePercent > 0).slice(0, 10),
    losers: [...byChange].reverse().filter((r) => r.changePercent < 0).slice(0, 10),
    active: [...rows].sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0)).slice(0, 10),
  };
}

export const getMovers = async (req, res) => {
  const region = String(req.query.region || 'US').toUpperCase();
  if (!['US', 'IN'].includes(region)) return res.status(400).json({ message: 'region must be US or IN' });
  const key = `movers:${region}`;
  const cached = fresh(key, MOVERS_TTL_MS);
  if (cached) return res.json(cached);
  try {
    let body;
    let source = SOURCE;
    try {
      body = region === 'US' ? await usMovers() : await indiaMovers();
    } catch (err) {
      if (region !== 'US') throw err;
      log.warn('Yahoo US movers unavailable, trying Finnhub tracked sample:', err.message);
      body = await usSampleMovers();
      source = 'Finnhub';
    }
    if (!body.gainers.length && !body.losers.length && !body.active.length) throw new Error('empty result');
    const data = { region, source, delayed: source === SOURCE, fetchedAt: new Date().toISOString(), ...body };
    cache.set(key, { at: Date.now(), data });
    return res.json(data);
  } catch (err) {
    return unavailable(res, 'Movers', err);
  }
};
