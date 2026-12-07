import type { LogFunctions } from '@data-fair/lib-common-types/processings.js'

/** Status of an axios error, whatever its shape (worker: err.response, processing-dev: err.status). */
export const errorStatus = (err: any): number | undefined => err?.status ?? err?.response?.status

export interface RetryOptions {
  /** what is being sent, for the warning logged before each new attempt */
  label: string
  retries?: number
  delayMs?: number
}

/**
 * POST requests to data-fair are not retried by the context's axios (only idempotent
 * methods are). Lines carry an `_id`, so replaying a bulk is harmless and 429 or gateway
 * errors during a long upload can be retried.
 *
 * `fn` is a thunk: the body must be rebuilt on every attempt.
 */
export const dfRetry = async <T>(fn: () => Promise<T>, log: LogFunctions, opts: RetryOptions): Promise<T> => {
  const { label, retries = 3, delayMs = 10000 } = opts
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn()
    } catch (err: any) {
      const status = errorStatus(err)
      if (status !== 429 || attempt > retries) throw err
      const retryAfter = Number(err?.response?.headers?.['retry-after'] ?? err?.headers?.['retry-after'])
      const delay = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : delayMs * attempt
      await log.warning(`${label}: data-fair answered ${status}, retrying in ${Math.round(delay / 1000)} s (attempt ${attempt}/${retries})`)
      await new Promise(resolve => setTimeout(resolve, delay))
    }
  }
}
