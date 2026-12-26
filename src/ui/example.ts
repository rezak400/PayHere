import { parsePage, type Page } from '../shared/page.ts'

const example = parsePage({
  name: 'Rina Contoh',
  methods: [
    { id: 'demo', kind: 'account', provider: 'bca', number: '1234567890', holder: 'Rina Contoh' },
    { id: 'dem2', kind: 'account', provider: 'gopay', number: '081200000000', holder: 'Rina Contoh' },
    { id: 'dem3', kind: 'account', provider: 'mandiri', number: '1230000000001', holder: 'Rina Contoh' },
    { id: 'dem4', kind: 'qris', payload: '00020101021126560016ID.CO.CONTOH.WWW01189360000000000000000210000000000051440014ID.CO.QRIS.WWW0215ID00000000000000303UMI5204000053033605802ID5911RINA CONTOH6007JAKARTA6105101106304251A' },
  ],
})
if (!example.ok) throw new Error('The example page is not valid')

export const examplePage: Page = example.value
