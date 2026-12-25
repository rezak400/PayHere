import { fill } from '../shared/i18n/fill.ts'
import type { Dict } from '../shared/i18n/en.ts'
import type { FieldError } from '../shared/page.ts'
import { accountProvider, isAccountProviderId, isLinkId, LINKS, type ProviderId } from '../shared/providers.ts'

/** Turns an error code into a sentence that names the provider and its rule. */
export function errorText(t: Dict, code: FieldError, provider?: ProviderId | 'qris'): string {
  if (isAccountProviderId(provider)) {
    const { label, digits } = accountProvider(provider)
    const range = digits.min === digits.max ? String(digits.min) : `${digits.min}-${digits.max}`
    return fill(t[code], { provider: provider === 'other' ? t.banks : label, digits: range })
  }
  if (isLinkId(provider)) return fill(t[code], { provider: LINKS[provider].label, example: LINKS[provider].example })
  return t[code]
}
