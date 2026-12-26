<p align="center">
  <a href="https://pay.zatech.id"><img src="public/og/en.png" alt="Pay Here: your account numbers, ready to send" width="720"></a>
</p>

<h1 align="center">Pay Here</h1>

<p align="center">
  Known as <b>Bayar Disini</b> in Indonesia.<br>
  Save your bank accounts, e-wallets and QRIS once. Send them on WhatsApp in a tap.
</p>

<p align="center">
  <a href="https://pay.zatech.id"><b>Open the app</b></a> ·
  <a href="#privacy-by-design">Privacy</a> ·
  <a href="#how-it-is-built">How it is built</a> ·
  <a href="#run-it-locally">Run it locally</a>
</p>

<p align="center">
  <a href="https://github.com/rezak400/PayHere/actions/workflows/ci.yml"><img src="https://github.com/rezak400/PayHere/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-2536d9" alt="MIT license"></a>
</p>

"What's your account number?" is a question you answer again and again. Pay Here keeps your accounts in your browser. Tap the ones you want to share, and the message is already written.

It is free, it needs no sign-up, and it speaks 10 languages. **Your accounts never leave your browser until you share them.**

| See how it works | Start with one bank | Choose and send | The image | Another theme |
| --- | --- | --- | --- | --- |
| ![A friend asks where to send the money, and the app answers with two accounts](docs/story.png) | ![The first screen asks which account you use most and shows bank logos](docs/start.png) | ![Two of four accounts selected, with a Share to WhatsApp button](docs/choose.png) | ![An image with three accounts, their logos and a QRIS code](docs/image.png) | ![The image preview in the green theme, with eight colors to choose from](docs/theme.png) |

All names, numbers and codes in the screenshots are made up.

## What it does

- **Save once.** Add 19 Indonesian banks or any other by name, 5 e-wallets, QRIS, PayPal, Wise, Saweria, Trakteer, Ko-fi and DANA links.
- **Catch a wrong digit.** The form groups and counts the digits while you type. It refuses a length that five big banks never use, and asks once about an unusual length at the others, because their rules are not published.
- **Send in a tap.** Choose accounts, add an amount or a note if you want one, and open WhatsApp with the message ready. You can also copy the message.
- **Send an image.** The same choice becomes a picture with the logos, the account numbers and a scannable QRIS code, for Instagram, Telegram or any other app. The WhatsApp text goes with it, unless you untick that. It is also copied, because some apps drop the text beside an image.
- **See it before you start.** The first screen plays a short story: a friend asks where to send the money and gets impatient, and the app answers with two accounts in one message. Then it sends them again as an image with the text, in colors that people can tap right there. A button starts it, then it plays in a loop, and a swipe or a tap moves between its steps. One button skips it. Then tap your bank, type the number, and the message is ready.
- **Pick a theme.** One choice colors the app and the image. Six of the eight themes come from Rupiah banknotes, from the red 100.000 to the grey 2.000.

## Privacy by design

The app collects no account data, and it never asks for a PIN, password, OTP or card number. The [privacy page](https://pay.zatech.id/privacy) answers the common questions in plain words. This is how the code keeps that promise:

- Accounts and the theme live in `localStorage`. There is no database, no API and no analytics.
- The content security policy sets `connect-src 'none'` and `form-action 'none'`, so the browser itself blocks requests and forms that would send data. An end-to-end test tries to send some and expects to fail.
- Another test watches every request during the whole flow. Each one must be a plain page load without a name, number, amount or note.
- A QRIS photo is decoded on the device.
- One cookie remembers the language you choose. The host, Cloudflare, sees the usual IP address and page path.

The cost of this choice: clearing browser data removes the accounts, and they do not follow you to another device. Safari can also remove them after a week without a visit, unless the site is on the Home Screen.

## How data is stored

There is no database. The browser keeps two entries in `localStorage`, and nothing is copied to a server.

| Key | Holds |
| --- | --- |
| `pay:accounts` | The name, and a list of 1 to 20 payment methods |
| `pay:theme` | The chosen theme, such as `green` |

A payment method is one of three kinds. All of them have an `id` that is unique in the list.

| Kind | Fields |
| --- | --- |
| `account` | `provider`, `number`, `holder`, and `customName` for a bank that is not on the list |
| `link` | `provider`, `url` |
| `qris` | `payload`, the text inside the QRIS code |

The types and the validator are in [`src/shared/page.ts`](src/shared/page.ts). Saved data goes through the same validator as the form each time the app opens.

## How it is built

The app is one small Cloudflare Worker written in TypeScript. [Hono](https://hono.dev) renders the page with JSX in the visitor's language. The browser runs small TypeScript modules and no framework.

```
src/
  shared/    Domain rules with no framework: providers, validation, QRIS, messages, languages
  ui/        JSX that both the server and the browser render
  server/    Pages, security headers and link preview tags
  client/    The form, the account chooser, local storage and image drawing
tests/       Unit tests for the shared rules
scripts/     Browser checks, and the generator for icons and preview cards
```

Some decisions that shaped the code:

- **One registry for providers.** `src/shared/providers.ts` holds every bank, e-wallet and payment link with its transfer code, number length and allowed hosts. To add a bank, add one line there.
- **One place for colors.** Each theme is a block of CSS variables in `src/styles/main.css`. The image reads the same variables, and a test checks the contrast of every theme.
- **One validator.** `parsePage` in `src/shared/page.ts` checks the form and whatever comes back from storage.
- **Payment links are checked.** They must point to a known page on the provider's own domain.
- **A missing translation fails the build.** Every dictionary has the type of the English one.

## Run it locally

You need Node.js 24 or later. No Cloudflare account is needed.

```sh
git clone https://github.com/rezak400/PayHere.git
cd PayHere
npm install
npm run dev
```

Open http://localhost:5183. To try it on a phone on the same Wi-Fi, run `npm run dev -- --host` and open the Network address it prints. Anyone on that network can open it too.

```sh
npm run typecheck
npm test
npm run build
```

The browser checks need the dev server running in another terminal. The first use also needs `npx playwright install chromium webkit`.

```sh
npm run e2e          # The whole flow and the network watch, with screenshots in .cloudflare/shots
npm run e2e:devices  # The main flow on eight phone, tablet and desktop profiles, in the Safari and Chrome engines
npm run brand        # Redraws the icons and preview cards in public/
```

To test the production build, which has the lock on sending data, run `npx vite preview --port 5199` after a build, then `PRODUCTION=1 ORIGIN=http://localhost:5199 npm run e2e`.

## Deploy

Sign in with `npx cf auth login`, then run `npm run deploy`.

## Contribute

Bug reports, missing banks and translation fixes are welcome. [Open an issue](https://github.com/rezak400/PayHere/issues), or send a pull request after `npm test` and `npm run build` pass. Please use made-up account numbers in examples and screenshots.

## License

The code is under the [MIT license](LICENSE). The Archivo font is under the [SIL Open Font License](public/fonts/archivo-OFL.txt). Bank, wallet and platform names and logos belong to their owners, and the MIT license does not cover them. See [the logo notice](public/logos/NOTICE.md). This project is not affiliated with any of them.
