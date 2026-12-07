import type { AxiosInstance } from 'axios'

/**
 * Eco-Visio / Eco-Counter API v2 (APIEvo). The base URL is hard-coded on purpose:
 * the API key is sent to it, a URL taken from the config would leak the key.
 */
export const API_URL = 'https://api.eco-counter.com/api/v2'

export type Step = '15m' | 'hour' | 'day' | 'week' | 'month'

export type FetchOptions = {
  apiKey: string
  siteId: number
  begin: string
  end: string
  step: Step
  complete: boolean
}

export type Measurement = {
  siteId: string
  counterId: string
  siteName: string
  date: string
  count: number | null
  travelMode: string
  direction: string
  latitude: number | null
  longitude: number | null
}

// shortcut: the endpoint path, the auth header and the record shape were inferred from the
// OpenDataSoft Eco-Counter connector and the public Eco-Visio pages, not from a real key.
// Confirm them on the first run with a client key (a mismatch fails with the received keys).
export const fetchSiteRecords = async (axios: AxiosInstance, opts: FetchOptions): Promise<Record<string, unknown>[]> => {
  const { data } = await axios.get(`${API_URL}/data/site/${opts.siteId}`, {
    // the API key header is not documented publicly: send both accepted spellings
    headers: { 'x-api-key': opts.apiKey, Authorization: `Bearer ${opts.apiKey}` },
    params: { begin: opts.begin, end: opts.end, step: opts.step, complete: opts.complete },
    maxRedirects: 5,
    timeout: 120000
  })
  return extractRecords(data)
}

/**
 * The v2 endpoints answer either a bare array or an object wrapping one. Anything
 * else fails with the list of top-level keys, so the first run against a real key
 * says exactly what to support.
 */
export const extractRecords = (data: unknown): Record<string, unknown>[] => {
  if (Array.isArray(data)) return data as Record<string, unknown>[]
  if (data && typeof data === 'object') {
    for (const key of ['data', 'results', 'records']) {
      const value = (data as Record<string, unknown>)[key]
      if (Array.isArray(value)) return value as Record<string, unknown>[]
    }
    throw new Error(`Unexpected Eco-Visio response (keys: ${Object.keys(data).sort().join(', ')})`)
  }
  throw new Error(`Unexpected Eco-Visio response: ${typeof data}`)
}

const str = (value: unknown): string => {
  if (value === null || value === undefined) return ''
  if (Array.isArray(value)) return value.map(str).filter(Boolean).join(';')
  return String(value)
}

const num = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

const first = (record: Record<string, unknown>, keys: string[]): unknown => {
  for (const key of keys) {
    if (record[key] !== undefined && record[key] !== null && record[key] !== '') return record[key]
  }
  return undefined
}

const dateOf = (record: Record<string, unknown>) => str(first(record, ['date', 'date_time', 'datetime', 'timestamp']))

const countKey = (record: Record<string, unknown>) => ['counts', 'count', 'comptage', 'value'].find(key => record[key] !== undefined)

/**
 * Turn the records of one counting site into measurements.
 * The API answers one record per counter and per interval, with the site metadata repeated.
 */
export const buildMeasurements = (records: Record<string, unknown>[], siteId: number): Measurement[] => {
  if (!records.length) return []
  const sample = records[0]
  if (!dateOf(sample) || !countKey(sample)) {
    throw new Error(`Unexpected Eco-Visio record shape (keys: ${Object.keys(sample).sort().join(', ')}). Expected a date and a count field.`)
  }
  const location = (r: Record<string, unknown>) => (r.location && typeof r.location === 'object' ? r.location as Record<string, unknown> : {})
  return records.map(record => {
    const loc = location(record)
    return {
      siteId: String(siteId),
      counterId: str(first(record, ['id', 'counterId', 'counter_id'])),
      siteName: str(first(record, ['name', 'siteName', 'site_name'])),
      date: dateOf(record),
      count: num(record[countKey(record)!]),
      travelMode: str(first(record, ['travelMode', 'travelmode', 'travel_mode', 'flowmode', 'flow', 'pratique'])),
      direction: str(first(record, ['direction', 'directionName', 'direction_name', 'sens'])),
      latitude: num(first(record, ['latitude', 'lat']) ?? loc.lat),
      longitude: num(first(record, ['longitude', 'lon', 'lng']) ?? loc.lon ?? loc.lng)
    }
  })
}

/**
 * Stable line id: a run replayed on the same window updates its measurements instead of
 * appending them. The timestamp is used as an epoch so the id stays short and URL-safe.
 */
export const lineId = (m: Measurement): string => {
  const epoch = Date.parse(m.date)
  return [m.siteId, m.counterId, m.travelMode, m.direction, Number.isNaN(epoch) ? m.date.replace(/[^\w]/g, '') : epoch]
    .join('_')
}

export const buildLines = (measurements: Measurement[]) => measurements.map(m => ({
  _id: lineId(m),
  site_id: m.siteId,
  counter_id: m.counterId,
  site_name: m.siteName,
  date: m.date,
  count: m.count,
  travel_mode: m.travelMode,
  direction: m.direction,
  latitude: m.latitude,
  longitude: m.longitude
}))
