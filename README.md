# Bayar Disini / Pay Here

"What's your account number?" is a question you answer again and again. Bayar Disini lets you save your bank accounts, e-wallets and QRIS once. Tap the ones you want to share, and the WhatsApp message is ready to send. The message carries a short link, such as `pay.zatech.id/rina`, where the payer copies a number in one tap.

It is free, it needs no sign-up, and it speaks 10 languages.

| Choose accounts | What the payer sees | Dark | Arabic |
| --- | --- | --- | --- |
| ![Two of four accounts selected, with a Share to WhatsApp button](docs/choose.png) | ![A payment slip with an amount and two accounts](docs/pay.png) | ![The payment slip in dark mode](docs/pay-dark.png) | ![The payment slip in Arabic, right to left](docs/pay-arabic.png) |

Every page draws its own link preview:

![Link preview card with a name, provider badges and the page address](docs/link-preview.png)

All names, numbers and codes in the screenshots are made up.

## What it does

- **Choose and send.** Tap accounts, add an amount or a note if you want one, then open WhatsApp with the message already written. The same choice also works as a link, a QR code, a story image, or a share to Telegram, X, Facebook and LINE.
- **Pay.** The payer sees the chosen accounts as lines on a payment slip. One tap copies the digits. A QRIS code can be scanned or saved. The page works without JavaScript, except for the copy buttons.
- **Edit without an account.** Publishing gives you a secret edit link. The site keeps only a hash of it, so nobody can recover a lost one.
- **Embed.** Each page has an HTML button and a Markdown badge for a website or a README.

## How it is built

The app is one Cloudflare Worker written in TypeScript. [Hono](https://hono.dev) renders the HTML with JSX on the server, and D1 stores the pages. The browser gets small TypeScript modules and no framework. A pay page needs about 23 KB of gzipped JavaScript, and it is readable before that arrives.

```
src/
  shared/    Domain rules with no framework: providers, handles, QRIS, requests, languages
  ui/        JSX that both the server and the browser render, such as the slip
  server/    Routes, API, D1 queries, link preview tags
  client/    The builder, the account chooser, and canvas drawing for images
migrations/  D1 schema
tests/       Unit tests for the shared rules
scripts/     End-to-end checks, and the generator for icons and default cards
```

Some decisions that shaped the code:

- **One registry for providers.** `src/shared/providers.ts` holds every bank, e-wallet and payment link with its transfer code, number length and allowed hosts. To add a bank, add one line there.
- **One validator.** `parsePageInput` in `src/shared/page.ts` runs in the browser before sending and on the server on arrival. Both report the same field errors.
- **One slip.** The live preview and the public page are the same component, so they cannot drift apart.
- **Requests are never stored.** The chosen accounts, the amount and the note live in the link: `/rina?m=ab12,cd34&amount=50000&for=Dinner`. Every account has a stable id, so an old link still works after you reorder or edit the page.
- **QRIS images stay on the device.** The browser reads the code and sends only its text. The server checks the EMVCo structure and the CRC, then draws a new QR code from it.
- **The browser draws the preview card.** On publish, a canvas makes the 1200x630 image and uploads it. The server accepts only a PNG of that size, up to 300 KB, from the holder of the edit key. The card never shows an account number.
- **Previews ignore the crawler's language.** A visitor sees their own language. A link preview uses the language of the page, or the one in `?lang=`.
- **A missing translation fails the build.** Every dictionary has the type of the English one.

### Security

- Edit keys are 256 random bits. The server stores their SHA-256 hash and compares it in constant time.
- Payment links must point to a known page on the provider's own domain, so a page cannot hide a phishing link behind a PayPal badge.
- Bank and wallet names are reserved as page addresses.
- The content security policy allows scripts, styles and requests from this site only. The site loads nothing from third parties.
- Writes and availability checks are rate limited by IP address.
- Pages ask search engines not to index them, and each one has a report link.

## Run it locally

You need Node.js 24 or later.

```sh
npm install
npm run dev
```

Open http://localhost:5183. The command creates a local database in `.cloudflare/` first. It needs no Cloudflare account.

To try it on a phone on the same Wi-Fi, run `npm run dev -- --host` and open the Network address it prints. Anyone on that network can open it too.

```sh
npm run typecheck
npm test
npm run build
```

The end-to-end scripts need the dev server running in another terminal. The first use also needs `npx playwright install chromium webkit`.

```sh
npm run e2e      # HTTP contract: previews, uploads, edit keys, limits
npm run e2e:ui   # The real interface at 390 px, with screenshots in .cloudflare/shots
npm run e2e:devices  # The main flow on eight phone, tablet and desktop profiles, in the Safari and Chrome engines
npm run brand    # Redraws the icons and default preview cards in public/
```

## Deploy

1. Sign in with `npx cf auth login`.
2. Run `npm run deploy`. The first deploy creates the D1 database.
3. Create the tables with `npx cf d1 migrations apply <database-id>`. The site answers with errors until this step is done.

Reports are saved in the `reports` table. Read them with `npx cf d1 query`.

Before opening the site to everyone, add [Turnstile](https://developers.cloudflare.com/turnstile/) to page creation. Rate limits alone do not stop a determined bot.

## License

The code is under the [MIT license](LICENSE). The Archivo font is under the [SIL Open Font License](public/fonts/archivo-OFL.txt). Bank, wallet and platform names and logos belong to their owners, and the MIT license does not cover them. See [the logo notice](public/logos/NOTICE.md). This project is not affiliated with any of them.
