import { describe, it } from 'node:test'
import assert from 'assert'
import processingConfigSchema from '../processing-config-schema.json' with { type: 'json' }
import { buildLines, buildMeasurements, extractRecords, lineId } from '../lib/ecoVisio.ts'
import prepare from '../lib/prepare.ts'

const record = (over: Record<string, unknown> = {}) => ({
  id: 100034868,
  name: 'Avenue Italie',
  date: '2026-12-07T01:00:00+01:00',
  counts: 12,
  location: { lat: 45.7778, lon: 3.096 },
  travelmode: 'bike',
  directional: true,
  ...over
})

describe('Eco-Visio processing', () => {
  it('exposes a processing config schema for users', () => {
    assert.equal(processingConfigSchema.type, 'object')
  })

  it('carries no legacy vjsf 2 keyword', () => {
    const legacy = JSON.stringify(processingConfigSchema).match(/"x-(?!i18n-|exports|refersTo|concept)[\w-]+"/g)
    assert.equal(legacy, null)
  })

  it('gives a French translation to every override', () => {
    const overrides: Record<string, string>[] = []
    const walk = (v: unknown) => {
      if (Array.isArray(v)) v.forEach(walk)
      else if (v && typeof v === 'object') {
        for (const [k, child] of Object.entries(v)) {
          if (k.startsWith('x-i18n-')) overrides.push(child as Record<string, string>)
          else walk(child)
        }
      }
    }
    walk(processingConfigSchema)
    assert.ok(overrides.length > 0)
    for (const o of overrides) assert.ok(o.fr, JSON.stringify(o))
  })

  it('moves the api key out of the config', async () => {
    const processingConfig = { datasetMode: 'create', datasetTitle: 'Essay', sites: [1], apiKey: 'secret-key' }
    const res = await prepare({ processingConfig: processingConfig as any, secrets: {} })
    assert.equal(res.processingConfig?.apiKey, '********')
    assert.equal(res.secrets?.apiKey, 'secret-key')
  })

  it('reads a bare array or a wrapped one', () => {
    assert.deepEqual(extractRecords([{ a: 1 }]), [{ a: 1 }])
    assert.deepEqual(extractRecords({ data: [{ a: 1 }] }), [{ a: 1 }])
    assert.deepEqual(extractRecords({ results: [{ a: 1 }] }), [{ a: 1 }])
    assert.throws(() => extractRecords({ series: [] }), /keys: series/)
  })

  it('maps the counter records of a site', () => {
    const measurements = buildMeasurements([
      record(),
      record({ id: 100034869, counts: null, travelmode: ['bike', 'pedestrian'], direction: 'north' })
    ], 300022489)
    assert.equal(measurements.length, 2)
    assert.deepEqual(measurements[0], {
      siteId: '300022489',
      counterId: '100034868',
      siteName: 'Avenue Italie',
      date: '2026-12-07T01:00:00+01:00',
      count: 12,
      travelMode: 'bike',
      direction: '',
      latitude: 45.7778,
      longitude: 3.096
    })
    assert.equal(measurements[1].travelMode, 'bike;pedestrian')
    assert.equal(measurements[1].direction, 'north')
    assert.equal(measurements[1].count, null)
  })

  it('accepts the french v1 spelling and a flat location', () => {
    const [m] = buildMeasurements([{ id: 1, date: '2026-12-07', comptage: '7', latitude: 45.7, longitude: 3.1 }], 42)
    assert.equal(m.count, 7)
    assert.equal(m.latitude, 45.7)
    assert.equal(m.longitude, 3.1)
  })

  it('fails loudly on an unknown record shape', () => {
    assert.throws(() => buildMeasurements([{ foo: 'bar' }], 1), /keys: foo/)
  })

  it('builds one line per measurement with a stable id', () => {
    const [first] = buildMeasurements([record()], 300022489)
    const lines = buildLines([first])
    assert.equal(lines[0]._id, lineId(first))
    assert.equal(lines[0].site_id, '300022489')
    assert.equal(lines[0].count, 12)
    // a replayed window yields the same id, so the line is updated instead of duplicated
    const [replay] = buildMeasurements([record({ counts: 13 })], 300022489)
    assert.equal(lineId(replay), lineId(first))
    const [other] = buildMeasurements([record({ date: '2026-12-07T02:00:00+01:00' })], 300022489)
    assert.notEqual(lineId(other), lineId(first))
  })
})
