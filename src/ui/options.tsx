import type { FC } from 'hono/jsx'
import type { Dict } from '../shared/i18n/en.ts'
import { bankIds, BANKS, ewalletIds, EWALLETS, linkIds, LINKS, OTHER_BANK, QRIS_BADGE, type BadgeLook, type ProviderId } from '../shared/providers.ts'
import { Badge } from './badge.tsx'

/** What a person can add: a bank, an e-wallet, a payment link or a QRIS code. */
export type Choice = ProviderId | 'qris'
export type Option = { id: Choice; label: string; detail: string; alias?: string } & BadgeLook

const POPULAR: readonly Choice[] = ['bca', 'mandiri', 'bri', 'bni', 'gopay', 'dana', 'ovo', 'qris']

export function optionGroups(t: Dict): { popular: Option[]; banks: Option[]; wallets: Option[]; links: Option[]; other: Option } {
  const banks: Option[] = bankIds.map((id) => ({ ...BANKS[id], id, detail: BANKS[id].code }))
  const wallets: Option[] = ewalletIds.map((id) => ({ ...EWALLETS[id], id, detail: '' }))
  const links: Option[] = linkIds.map((id) => ({ ...LINKS[id], id, detail: '' }))
  const qris: Option = { ...QRIS_BADGE, id: 'qris', label: 'QRIS', detail: '' }
  const everything = [...banks, ...wallets, qris]
  return {
    popular: POPULAR.flatMap((id) => everything.find((option) => option.id === id) ?? []),
    banks,
    wallets,
    links,
    other: { ...OTHER_BANK, id: 'other', label: t.otherBank, detail: '' },
  }
}

export const OptionGrid: FC<{ options: readonly Option[] }> = ({ options }) => (
  <ul class="options">
    {options.map((option) => (
      <li>
        <button type="button" class="option" data-provider={option.id}>
          <Badge {...option} /><span><bdi>{option.label}</bdi></span>
          {option.detail && <small>{option.detail}</small>}
        </button>
      </li>
    ))}
  </ul>
)
