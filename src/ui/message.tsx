import type { FC } from 'hono/jsx'

/** The text as WhatsApp shows it, where *stars* mean bold. */
export const MessageLines: FC<{ text: string }> = ({ text }) => (
  <>{text.split('\n').map((line) => (/^\*.+?\*/.test(line) ? <><b>{line.slice(1, line.indexOf('*', 1))}</b>{line.slice(line.indexOf('*', 1) + 1)}{'\n'}</> : `${line}\n`))}</>
)

export const Message: FC<{ text: string }> = ({ text }) => <p class="bubble me message" dir="auto"><MessageLines text={text} /></p>
