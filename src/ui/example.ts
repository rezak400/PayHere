import { parsePage, type Page } from '../shared/page.ts'

const example = parsePage({
  name: 'Rina Contoh',
  methods: [
    { id: 'demo', kind: 'account', provider: 'bca', number: '1234567890', holder: 'Rina Contoh' },
    { id: 'dem2', kind: 'account', provider: 'gopay', number: '081200000000', holder: 'Rina Contoh' },
  ],
})
if (!example.ok) throw new Error('The example page is not valid')

export const examplePage: Page = example.value
