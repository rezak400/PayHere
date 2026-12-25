import { parseMethod } from '../shared/page.ts'
import type { SlipPage } from './slip.tsx'

const methods = [
  { id: 'demo', kind: 'account', provider: 'bca', number: '1234567890', holder: 'Rina Contoh' },
  { id: 'dem2', kind: 'account', provider: 'gopay', number: '081200000000', holder: 'Rina Contoh' },
].flatMap((method) => {
  const parsed = parseMethod(method)
  return parsed.ok ? [parsed.value] : []
})

export const examplePage: SlipPage = { handle: 'rina', name: 'Rina Contoh', methods }
