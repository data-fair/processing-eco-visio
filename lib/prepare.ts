import type { PrepareFunction } from '@data-fair/lib-common-types/processings.js'
import type { ProcessingConfig } from '#types/processingConfig/index.ts'

/**
 * The Eco-Visio API key is a secret: move it out of the config so that it is never
 * returned to the browser, and an empty value deletes it.
 */
const prepare: PrepareFunction<ProcessingConfig> = async ({ processingConfig, secrets }) => {
  const apiKey = processingConfig.apiKey
  if (apiKey && apiKey !== '********') {
    secrets.apiKey = apiKey
    processingConfig.apiKey = '********'
  } else if (secrets.apiKey && apiKey === '') {
    delete secrets.apiKey
  }
  return { processingConfig, secrets }
}

export default prepare
