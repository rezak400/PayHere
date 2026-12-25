import type { Child, FC } from 'hono/jsx'
import { raw } from 'hono/html'
import type { Dict } from '../../shared/i18n/en.ts'
import { LOCALES, localeCodes, type Locale } from '../../shared/locales.ts'
import { DESK_DARK, DESK_LIGHT } from '../../shared/site.ts'
import type { BuilderBoot, PayBoot } from '../../ui/boot.ts'
import { Icon } from '../../ui/icons.tsx'
import { metaTags, type Meta } from '../meta.ts'

const asset = (dev: string, built: string): string => (import.meta.env.DEV ? dev : `${built}?v=${__BUILD_ID__}`)

const styles = asset('/src/styles/main.css', '/assets/main.css')
const scripts = {
  pay: asset('/src/client/pay.tsx', '/assets/pay.js'),
  builder: asset('/src/client/builder.tsx', '/assets/builder.js'),
}

type LayoutProps = {
  t: Dict
  locale: Locale
  title: string
  /** Path and query of this page without its lang parameter. The language menu returns here. */
  here: string
  meta?: Meta
  indexable?: boolean
  script?: { name: 'pay'; boot: PayBoot } | { name: 'builder'; boot: BuilderBoot }
  children?: Child
}

const Mark: FC = () => (
  <svg class="mark" viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
    <path fill="#2536d9" d="M5 2h22a2 2 0 0 1 2 2v25l-3.3-2.6-3.3 2.6-3.2-2.6L16 29l-3.2-2.6L9.6 29l-3.3-2.6L3 29V4a2 2 0 0 1 2-2Z" />
    <path stroke="#fff" stroke-width="3" stroke-linecap="round" d="M9 10h14M9 17h8" />
  </svg>
)

export const LanguageMenu: FC<{ t: Dict; locale: Locale; here: string }> = ({ t, locale, here }) => (
  <details class="lang">
    <summary aria-label={`${t.language}: ${LOCALES[locale].name}`}><Icon name="globe" /><span class="lang-name">{LOCALES[locale].name}</span><span class="lang-code">{locale.toUpperCase()}</span></summary>
    <ul>
      {localeCodes.map((code) => (
        <li>
          <a href={`/lang?to=${code}&next=${encodeURIComponent(here)}`} lang={code} dir={LOCALES[code].dir} rel="nofollow" aria-current={code === locale ? 'true' : undefined}>
            {LOCALES[code].name}
          </a>
        </li>
      ))}
    </ul>
  </details>
)

export const Layout: FC<LayoutProps> = ({ t, locale, title, here, meta, indexable, script, children }) => (
  <html lang={locale} dir={LOCALES[locale].dir}>
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
      <title>{title}</title>
      {!indexable && <meta name="robots" content="noindex" />}
      {meta && <link rel="canonical" href={meta.url} />}
      {meta && metaTags(meta).map((tag) => <meta {...tag} />)}
      {indexable && meta && (
        <>
          <link rel="alternate" hreflang="x-default" href={new URL('/', meta.url).href} />
          {localeCodes.map((code) => <link rel="alternate" hreflang={code} href={new URL(`/?lang=${code}`, meta.url).href} />)}
        </>
      )}
      <meta name="theme-color" content={DESK_LIGHT} media="(prefers-color-scheme: light)" />
      <meta name="theme-color" content={DESK_DARK} media="(prefers-color-scheme: dark)" />
      <meta name="format-detection" content="telephone=no" />
      <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
      <link rel="icon" href="/favicon-32.png" type="image/png" sizes="32x32" />
      <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
      <link rel="manifest" href="/manifest.webmanifest" />
      <link rel="preload" href="/fonts/archivo.woff2" as="font" type="font/woff2" crossorigin="" />
      <link rel="stylesheet" href={styles} />
      {script && <script type="module" src={scripts[script.name]} />}
    </head>
    <body>
      <a class="skip" href="#main">{t.skip}</a>
      <header class="bar">
        <a class="brand" href="/"><Mark />{t.brand}</a>
        <LanguageMenu t={t} locale={locale} here={here} />
      </header>
      <main id="main">{children}</main>
      <footer class="foot">
        <a href="/privacy">{t.privacy}</a>
        <a href="/terms">{t.terms}</a>
        <a href="https://zatech.id" rel="noopener">zatech.id</a>
      </footer>
      <div id="announce" class="toast" role="status" aria-live="polite" />
      {script && <script type="application/json" id="boot">{raw(JSON.stringify(script.boot).replace(/</g, '\\u003c'))}</script>}
    </body>
  </html>
)
