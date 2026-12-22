/**
 * Localized display of an RPC failure. The Host writes Chinese diagnostics for
 * logs and the Chinese UI; the Client shows a stable-code message instead so
 * an English locale never surfaces Host Chinese.
 */
import type { BindingDiff, RpcFailure } from '../shared/rpc.ts'
import { errorCodeKey, isRpcErrorCode } from '../shared/errors.ts'
import type { Translate } from './dsh.ts'

export function errorText(t: Translate, failure: RpcFailure): string {
  if (!isRpcErrorCode(failure.code)) return t('errorCode.generic', { code: failure.code })
  const key = `errorCode.${errorCodeKey(failure.code)}`
  const text = t(key)
  return text === key ? t('errorCode.generic', { code: failure.code }) : text
}

/** Localize the failure a check-update result carries instead of its Host message. */
export function diffErrorText(t: Translate, diff: Pick<BindingDiff, 'error' | 'errorCode' | 'catalog'>): string {
  const issues = diff.catalog?.issues
  if (issues?.length) return t('diff.sourceIssues', { count: issues.length, models: issues.slice(0, 3).map(i => i.modelId).join(', ') })
  if (diff.errorCode !== undefined) {
    return errorText(t, { code: diff.errorCode, message: diff.error ?? '', details: {} })
  }
  return t('diff.error', { message: diff.error ?? '' })
}
