import type { RunFunction } from '@data-fair/lib-common-types/processings.js'
import type { ProcessingConfig } from '#types/processingConfig/index.ts'
import { datasetSchema } from './schema.ts'
import { buildLines, buildMeasurements, fetchSiteRecords, type Step } from './ecoVisio.ts'
import { dfRetry } from './retry.ts'

const BATCH_SIZE = 1000
const DEFAULT_WINDOW_DAYS = 3

let shouldBeStopped = false
export const stop = async (): Promise<void> => { shouldBeStopped = true }

/** The API expects ISO-8601 without milliseconds. */
const isoSeconds = (date: Date) => date.toISOString().slice(0, 19)

export const run: RunFunction<ProcessingConfig> = async ({ processingConfig, secrets, processingId, axios, log, patchConfig, ws }) => {
  shouldBeStopped = false
  const apiKey = secrets?.apiKey
  if (!apiKey) throw new Error('The Eco-Visio API key is missing, save it in the processing configuration')

  let dataset: { id: string, title: string, status?: string }
  if (processingConfig.datasetMode === 'create') {
    await log.step('Create the dataset')
    dataset = (await dfRetry(() => axios.post('api/v1/datasets', {
      title: processingConfig.datasetTitle || 'Comptages Eco-Visio',
      isRest: true,
      schema: datasetSchema,
      extras: { processingId }
    }), log, { label: 'POST dataset' })).data
    await log.info(`Dataset created, id="${dataset.id}", title="${dataset.title}"`)
    // switch to update right away: a later failure must not create a second dataset
    await patchConfig({ datasetMode: 'update', dataset: { id: dataset.id, title: dataset.title } })
    if (dataset.status !== 'finalized') await ws.waitForJournal(dataset.id, 'finalize-end')
  } else {
    await log.step('Check the dataset')
    dataset = (await axios.get(`api/v1/datasets/${(processingConfig.dataset as { id: string }).id}`)).data
    await log.info(`Dataset found, id="${dataset.id}", title="${dataset.title}"`)
  }

  const end = processingConfig.end ? new Date(processingConfig.end) : new Date()
  const begin = processingConfig.begin
    ? new Date(processingConfig.begin)
    : new Date(end.getTime() - (processingConfig.windowDays ?? DEFAULT_WINDOW_DAYS) * 86400000)
  const step = (processingConfig.step || 'hour') as Step
  await log.step(`Fetch ${step} count data from ${isoSeconds(begin)} to ${isoSeconds(end)}`)

  let written = 0
  // shortcut: sites are listed by hand, add a /site discovery call once the list endpoint is confirmed
  for (const siteId of processingConfig.sites as number[]) {
    if (shouldBeStopped) break
    await log.task(`Site ${siteId}`)
    const records = await fetchSiteRecords(axios, {
      apiKey,
      siteId,
      begin: isoSeconds(begin),
      end: isoSeconds(end),
      step,
      complete: processingConfig.complete ?? false
    })
    const measurements = buildMeasurements(records, siteId)
    await log.info(`${siteId}: ${measurements.length} measurement(s) fetched`)
    if (!measurements.length) continue
    if (shouldBeStopped) break

    const lines = buildLines(measurements)
    for (let i = 0; i < lines.length; i += BATCH_SIZE) {
      const batch = lines.slice(i, i + BATCH_SIZE).map(line => ({ ...line, _action: 'createOrUpdate' }))
      const res = (await dfRetry(
        () => axios.post(`api/v1/datasets/${dataset.id}/_bulk_lines`, batch),
        log,
        { label: `POST ${batch.length} lines` }
      )).data
      if (res.nbErrors) {
        await log.error(`${res.nbErrors} of ${batch.length} line(s) failed to insert`, res.errors)
        throw new Error(`Failed to insert ${res.nbErrors} line(s) into the dataset`)
      }
      written += batch.length
    }
  }

  await log.info(`${written} line(s) written`)
  if (written) await ws.waitForJournal(dataset.id, 'finalize-end')
}
