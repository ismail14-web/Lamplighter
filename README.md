# Lamplighter

Lamplighter visits your websites around the clock, tells you when one goes dark, and gives your visitors a public status page.

![The street: every site is a lamp, and Checkout API has gone dark](docs/street.png)

**Every site is a street lamp.** The rays around it are its last 48 checks: longer rays are slower answers and coral ones failed. When a site stops answering, its lamp goes out while you watch.

## Try it

You need [Node.js](https://nodejs.org) 22 or newer. There is no database to install.

```bash
npm install
npm run dev
```

Open http://localhost:3000 and choose **Try the demo**. You get five pretend sites with three months of history. Press **Broken** on one and its lamp goes out about five seconds later.

## What it does

- **Checks** any http or https address, from every 30 seconds to every hour. It can expect a certain status code, look for words on the page, and flag slow answers.
- **Looks twice.** After one failure it checks again five seconds later, and only two in a row raise the alarm.
- **Alerts** Discord, Slack or your own code through signed webhooks: once when a site goes down, once when it returns.
- **Shows it live.** Open dashboards update by themselves.
- **Keeps history**: answer times, uptime over 90 days, incidents, and certificate expiry dates.
- **Informs visitors** on a public status page that shows names, history and your updates, but never addresses or error details.

| A single site | On a phone | The public page |
|---|---|---|
| ![Site page](docs/site.png) | ![Dashboard on a phone](docs/phone-street.png) | ![Status page on a phone](docs/phone-status.png) |

## How it works

```
 every second            one transaction                 open browsers
┌────────────┐  due    ┌─────────┐  result  ┌──────────┐  NOTIFY  ┌─────────────┐
│ scheduler  │ ──────► │  probe  │ ───────► │  record  │ ───────► │ live events │
└────────────┘         └─────────┘          └──────────┘          └─────────────┘
 SKIP LOCKED            safe request         check, totals,   └──► Discord, Slack,
                                             incident              webhooks
```

Some decisions worth a look:

- **No double checks.** Several copies of the app can share the work. Each takes due sites with `FOR UPDATE SKIP LOCKED`, so two copies never check the same site at once. ([`run.ts`](src/server/engine/run.ts))
- **At most one open incident per site**, guaranteed by a partial unique index in the database, not just by code. ([`schema.ts`](src/server/schema.ts))
- **It can't be tricked into attacking its own network.** People type in addresses that the server then requests. The IP address is checked inside the socket's own DNS lookup, so the approved address is exactly the one connected to, and every redirect is checked too. ([`address.ts`](src/server/engine/address.ts))
- **The up-or-down decision is a pure function**, with no clock and no database, so it is easy to test. ([`verdict.ts`](src/server/engine/verdict.ts))
- **Long charts stay fast.** Single checks are kept for eight days. Hourly totals are written in the same transaction and kept for over a year.
- **Development needs no database server.** Without `DATABASE_URL` it runs PostgreSQL inside Node using [PGlite](https://pglite.dev), with the same SQL and migrations.

Built with Next.js, React, TypeScript, PostgreSQL, Drizzle and Tailwind CSS. The charts are hand-written SVG.

## Run it for real

```bash
POSTGRES_PASSWORD=choose-one docker compose up --build
```

Put it behind a proxy that provides https, because login cookies are only sent over https (except on localhost). The scheduler runs inside the app, so host it somewhere that keeps a process running, not on serverless functions. All settings are described in [`.env.example`](.env.example).

## Tests

```bash
npm test            # on the embedded database
npm run lint
npm run typecheck
```

Set `TEST_DATABASE_URL` to an empty PostgreSQL database to run the same tests there, plus the ones for several copies running together. **The tests delete the data in it.** CI runs both.

## Not there yet

- Alerts by email
- Sharing an account with a team
- Checks from more than one place in the world
- Sign-in limits are counted separately in each copy of the app

## License

[MIT](LICENSE)
