# ShopLab services

ShopLab as a product made of several small services, for **Automation
QA from Zero**, Level 2, a devfoxlabs course. Level 1's suite tests
ShopLab from the outside, through the browser and the API. Level 2
also needs the shop's code: to test one rule alone, one service
alone, and two services together. This repository is that code.

The services follow ShopLab build 1.0's documented behaviour: its
stories on `/docs/requirements` and its API on `/docs/api` at
<https://shoplab-beige.vercel.app>. They are written small, so that
you can read every one of them.

## What is here

| Path                       | What                                                        | Port |
| -------------------------- | ----------------------------------------------------------- | ---- |
| `packages/pricing`         | The price rules: subtotal, promo codes, delivery (SL-5, 6)  | —    |
| `packages/http`            | What every service needs to answer HTTP with JSON           | —    |
| `packages/ui`              | Parts of the shop's pages, as React components (SL-4)       | —    |
| `services/catalogue`       | Products and categories: `/api/v1/products`, `/categories`  | 3571 |
| `services/catalogue`       | The same catalogue in GraphQL (`/graphql`) and over gRPC    | 3577 |
| `services/cart`            | A visitor's cart: `/api/v1/cart`; keeps carts in Postgres   | 3572 |
| `services/gateway`         | One address for the whole API; passes each request on       | 3570 |
| `services/delivery`        | Books the courier for a courier delivery (SL-7)             | 3573 |
| `virtual-services/courier` | The courier company's API, played by WireMock               | 3574 |
| `services/sign-in`         | Signs a customer in with a code sent by email (SV-6)        | 3575 |
| Mailpit, in compose        | A mail server for tests: its inbox, page and API            | 3576 |
| `services/orders`          | Places an order; its event and the order feed (SV-14)       | 3578 |
| RabbitMQ, in compose       | The message broker the order events go to (AMQP)            | 3579 |
| Postgres, in compose       | The database; test suites read it as `shoplab_reader`       | 3580 |
| `docker-compose.yml`       | Starts Postgres and the three services, each in a container |      |
| `vitest.config.ts`         | The tests by level: `unit`, `component`, `service`, …       |      |

Ports 3570 to 3580 belong to these services, and every one of them is
now taken.

## The tests, by level

| Level         | Where                                   | What one test runs                           |
| ------------- | --------------------------------------- | -------------------------------------------- |
| `unit`        | `packages/*/src`, `services/*/src`      | One rule, alone: a function                  |
| `component`   | `packages/ui/src/*.test.tsx`            | One part of a page, in a browser             |
| `service`     | `services/*/test/*.service.test.ts`     | One service, over HTTP                       |
| `database`    | `services/*/test/*.database.test.ts`    | One service's code, real Postgres            |
| `broker`      | `services/*/test/*.broker.test.ts`      | One service's code, real RabbitMQ            |
| `virtual`     | `services/*/test/*.virtual.test.ts`     | One service, a third party's virtual service |
| `contract`    | `services/*/test/*.contract.test.ts`    | Each side of a contract, alone               |
| `integration` | `services/*/test/*.integration.test.ts` | Two or more real services together           |

The end-to-end tests are your Level 1 suite, `shoplab-suite`. Its API
tests run against these services too: start them, then run the suite
with `SHOPLAB_URL=http://localhost:3570`.

## Run it

Node.js 24 (`nvm use`), which runs TypeScript files as they are.

```bash
npm install
```

The component tests draw each part of a page in Chromium, the browser
Playwright installs:

```bash
npx playwright install chromium
```

The `database` and `broker` tests start Postgres and RabbitMQ in a
container for the run, with
[Testcontainers](https://node.testcontainers.org/), so they need Docker
running (Docker Desktop, or Docker Engine on Linux). Every check, as the
pipeline runs it:

```bash
npm run check
```

One level of tests:

```bash
npx vitest run --project unit
```

The services, each in its own container (Docker Desktop, or Docker
Engine on Linux):

```bash
docker compose up --build --wait
```

Then the API answers at <http://localhost:3570/api/v1/products/10>.
Stop the services with:

```bash
docker compose down
```

Without Docker, start each service in its own terminal. With no
`DATABASE_URL`, the cart keeps its carts in memory:

```bash
node services/catalogue/src/main.ts
```

```bash
node services/cart/src/main.ts
```

```bash
node services/gateway/src/main.ts
```

## Old carts

Nothing deletes a cart, so every run of the suite leaves its carts in
Postgres. Each row keeps `updated_at`, the time the cart was last
saved. A **sweep** removes the carts nobody has saved for a while.
First count what it would remove:

```bash
docker compose exec postgres psql -U shoplab -c "select count(*) from carts where updated_at < now() - interval '1 hour'"
```

Then remove them:

```bash
docker compose exec postgres psql -U shoplab -c "delete from carts where updated_at < now() - interval '1 hour'"
```

Keep the age longer than your longest run. A sweep with a shorter age,
or with none, empties carts that a running test still uses.

## The shop's settings

The cart service keeps a few settings for the whole shop (SV-9): the
free-delivery line, and a feature flag that turns the quote on or off.
Read them:

```bash
curl http://localhost:3570/api/v1/settings
```

There is one copy, in the cart service's memory, for everyone who
uses these services: every cart reads it, and a change reaches every
cart at once. A restart of the cart service starts from the defaults.
Change one with a `PUT` of JSON:

```bash
curl -X PUT http://localhost:3570/api/v1/settings -H "content-type: application/json" -d "{\"freeDeliveryFromCents\": 5000}"
```

A cart may hold its own value of any setting, which wins for that
cart alone: `PUT /api/v1/cart/settings`, with the cart's cookie. A
test that needs a setting at one value sets it there, on its own
cart, and changes nothing anyone else reads.

## Coverage

`npm run check` also measures **code coverage**: which statements,
branches, functions and lines of `packages/*/src` and `services/*/src`
the tests ran (`@vitest/coverage-v8`). It prints a table, and writes a
report you can open in a browser to `coverage/index.html`. To measure
without the code checks:

```bash
npx vitest run --coverage
```

Measure the whole run, every level. One level alone runs far less of
the code and falls below the floor.

The floor (`thresholds` in `vitest.config.ts`) is today's numbers,
rounded down. A run below it fails. It catches code that stopped being
run, such as a deleted test. It cannot tell whether a test checks what
the code did: a line counts as covered as soon as any test runs it.
`docs/risk-register.md` says which risks the tests really cover.

## Contracts

The cart reads products from the catalogue. Their agreement is a
contract, checked with [Pact](https://docs.pact.io/) without running
both services:

- `services/cart/test/catalogue.contract.test.ts` is the cart's side.
  Pact answers in place of the catalogue, and the test writes what the
  cart needs to `pacts/cart-catalogue.json`.
- `services/catalogue/test/cart.contract.test.ts` is the catalogue's
  side. It replays every request in that file against the real
  catalogue and checks the answers.

Commit the pact file with the change that made it. The pipeline fails
when the file in the repository differs from the one the cart's test
writes. Pact's usage statistics are turned off here (`PACT_DO_NOT_TRACK`
in `vitest.config.ts`, `scarfSettings` in `package.json`).

## Requirements and the test map

`docs/requirements.md` says what the services must do: ShopLab's
stories they build, and requirements of their own (SV-1 to
SV-15). Each test names the requirement it checks in its `tags`, so
`npx vitest list --tagsFilter=SL-4` lists the tests of one
requirement. `docs/test-map.md` puts each risk of the register at the
cheapest level that can catch it, and names the gaps.

## Third parties

The delivery service books each courier delivery with a courier
company, through that company's API (`docs/courier-api.md`). The shop
cannot start that API or choose its answers, so its tests stand in for
it in two ways:

- **A network stub**, in `services/delivery/test/delivery.service.test.ts`:
  each test starts a stand-in that gives the answer the test wrote, so
  it can ask for a refused address or a courier that never answers.
- **A virtual service**: WireMock plays the courier from the files in
  `virtual-services/courier`. Each file is a **mapping**: the request
  it answers, and the answer. The booking mapping answers only a
  booking in the courier's documented form. The `virtual` tests start
  it in a container for the run; `docker compose` starts it beside the
  services, at <http://localhost:3574>.

With the services running, book a delivery:

```bash
curl --json @docs/examples/delivery.json http://localhost:3573/api/v1/deliveries
```

Neither stand-in shows whether the courier still answers this way. Its
**sandbox**, the courier's own test version of its API, would: a check
against it belongs on a schedule, not on every change, since a sandbox
is shared, limited and sometimes down. The courier in this course is
invented, so there is no sandbox to call, and that risk stays a gap in
`docs/risk-register.md`.

## Mutation testing

A test that never fails proves nothing. Mutation testing checks the
tests: [StrykerJS](https://stryker-mutator.io/) makes small changes to
a service's code, called **mutants**, one at a time, and runs the tests
that reach each one. A mutant that makes a test fail is **killed**. One
that every test lets pass has **survived**: that line is run but not
checked.

```bash
npx stryker run
```

`stryker.config.mjs` says which code to change: the gateway's
`server.ts`. `stryker.cart.config.mjs` changes the cart's two stores
instead: `npx stryker run stryker.cart.config.mjs`, with Docker
running for the database tests. The run prints each surviving mutant and a table
with the **mutation score**, the share of mutants the tests caught, and
writes the same report as a web page to `reports/mutation/mutation.html`.

It is slower than the tests: it runs them once per mutant. Run it on
the code you changed, not on every push.

## Tags

Each module of Level 2 ends on a tag: `l2-m01` after Module 1,
`l2-m02` after Module 2. A lesson shows the code as it is at its tag.

## Sign-in codes

A customer can sign in with a code sent by email (SV-6), through the
gateway:

```bash
curl --json '{"email":"lucia@example.com"}' http://localhost:3570/api/v1/auth/sign-in-codes
```

The sign-in service sends the email by SMTP. In `docker compose` it goes
to **Mailpit**, a mail server for tests: it keeps every email in one
inbox and sends none on. Read the inbox at <http://localhost:3576>, or
through its API. The service refuses to start without `MAIL_HOST` and
`MAIL_PORT`, so no run can email a real person by mistake.

## Files

The cart takes a file and gives one back, through the gateway:

- **A shopping list** (SV-7): a CSV file of up to 100 kB. Its first
  line is `productId,quantity`, then one product per line, as in
  `docs/examples/office-list.csv`. The list fills the cart whole, or
  not at all.
- **A quote** (SV-8): the cart as a PDF file to download, with each
  line, the total and the moment it was made.

With the services running, upload the list. `-F` sends a form with the
file in it, as a browser does, and `-c` keeps the cart's cookie:

```bash
curl -c cart.txt -F "list=@docs/examples/office-list.csv" http://localhost:3570/api/v1/cart/list
```

Then download the quote for that cart:

```bash
curl -b cart.txt -o quote.pdf http://localhost:3570/api/v1/cart/quote
```

A quote says when it was made, so two quotes of one cart differ, byte
for byte. Its unit test makes two at one moment it chooses, and only
there are they the same file.

## A quote by email

The cart can also email its quote (SV-10). It answers at once, with
202 and a job, and the email goes later, in a **background job**: work
the service does after it has answered. `Location` in the answer is
the address of the job's status:

```bash
curl -b cart.txt -i --json '{"email":"kofi@example.com"}' http://localhost:3570/api/v1/cart/quote-emails
```

Its status is `pending` until the work is done, then `sent` (or
`failed`, with the `problem`); the email is then in Mailpit's inbox.
In `docker compose` each job waits two seconds before its work, as a
job waits behind others in a real queue. To make it slower, set
`QUOTE_EMAIL_WORK_MS` (milliseconds) when you start the cart:

```bash
QUOTE_EMAIL_WORK_MS=12000 docker compose up --wait cart
```

The jobs live in the cart service's memory: a restart forgets them.

To see a job fail, make Mailpit refuse every email while its inbox
still answers. Mailpit calls this **Chaos**; `docker compose` turns it
on (`MP_ENABLE_CHAOS`), and nothing is refused until you ask:

```bash
curl -X PUT -d @docs/examples/mail-refuses.json http://localhost:3576/api/v1/chaos
```

Each email the cart sends is then refused with `451 Chaos sender
error`, and the job says `failed`. Put it back with:

```bash
curl -X PUT -d @docs/examples/mail-accepts.json http://localhost:3576/api/v1/chaos
```

## A test door

A test often needs data no customer could make: a product of its own,
which nobody else's test changes. These services are a test
environment, so the catalogue opens a **test door** for that (SV-11):

```bash
curl -i --json @docs/examples/test-product.json http://localhost:3570/api/v1/test/products
```

It answers 201 with the new product, which the catalogue then lists
like any other, until the catalogue restarts. `docker compose` opens
the door with `TEST_HOOKS=on`. Production never sets it, and there
every `/api/v1/test/` address is 404, as if it did not exist. To see
the services as production has them, start the catalogue with it off:

```bash
TEST_HOOKS=off docker compose up --wait catalogue
```

A unit test and a service test check that the door is shut unless
`TEST_HOOKS=on`.

## Two changes at once

A visitor can change one cart from two tabs at the same time. Each
change loads the cart, asks the catalogue about the product, and saves
the cart. Two changes that overlap would both load the same cart, and
the second save would drop the first: a **race**. So requests for one
cart take turns (`services/cart/src/cart-turns.ts`): a request starts
only when the one before it for that cart has answered. Requests for
two carts never wait for each other.

The turns live in the cart service's memory, so they hold while one
copy of it runs, as `docker compose` runs it. Several copies would need
the database to take the turns. A service test adds two products at
once and checks that both stay.

## Orders and their event

A visitor can place an order from the cart (SV-14). The services have
no accounts yet, so it is a guest's order. Through the gateway, with the
cart's cookie from the shopping list above:

```bash
curl -b cart.txt -i --json @docs/examples/order.json http://localhost:3570/api/v1/orders
```

The orders service saves the order in Postgres, in the tables
`orders` and `order_items`, as ShopLab's `/docs/database` describes
them, and empties the cart. Then it tells the rest of the shop, in
two ways, with the same `order.placed` event, and only after that
answers 201 with the order. So the event can reach a listener before
the answer reaches the caller. The promise: a listener gets the event
within 5 seconds of the order. An empty cart gets 409 with the code
`empty_cart`, and no event.

- **To other services, through a queue.** It publishes the event to
  RabbitMQ, a **message broker**: a server that takes messages and
  keeps them in **queues** until a listener reads them. The event goes
  to the exchange `shoplab.events` with the routing key
  `order.placed`. A service that wants order events makes a queue of
  its own and binds it to that key; the broker puts a copy of each event
  in every bound queue. A test listens the same way, on a queue of its
  own, never on another service's queue, where it would take that
  service's messages. From your computer the broker is at
  `amqp://shoplab:shoplab@localhost:3579`.
- **To pages, through a WebSocket.** Every open connection of the
  order feed, `ws://localhost:3578/api/v1/orders/feed`, gets the event
  as one text message. The feed sends nothing again: a connection opened
  after the order never sees it.

The event for the order above, as the queue and the feed both got it:

```json
{
  "type": "order.placed",
  "eventId": "40373a0e-31a1-4bce-a710-4d729077d825",
  "orderId": 1,
  "placedAt": "2026-12-12T21:07:55.506Z",
  "fullName": "Lena Novak",
  "deliveryMethod": "pickup",
  "totalCents": 10596,
  "lines": [
    { "productId": 11, "productName": "Desk Mat", "quantity": 3 },
    { "productId": 10, "productName": "Cable Organizer", "quantity": 4 }
  ]
}
```

The order is saved before the event is published, and a broker that
is down does not undo it. The event is then lost; the service says
which order's event it lost. Keeping events to send them again (an
**outbox**) is not built yet: see "Lost order event" in
`docs/risk-register.md`.

## Reading the database

A test suite may read the database to check what a service stored
(SV-15). It reads with the role `shoplab_reader`, which can read every
table and change none, on port 3580:

```bash
docker compose exec postgres psql -U shoplab_reader -d shoplab -c "select id, total_cents from orders"
```

From your computer the address is
`postgres://shoplab_reader:shoplab_reader@localhost:3580/shoplab`. An
insert, update or delete gets "permission denied", and a query that
runs longer than 5 seconds is stopped. `postgres/reader.sql` makes the
role when Postgres creates the database, so a database made before it
existed has no reader: `docker compose down` and start again. The
services themselves still connect as `shoplab`, which owns the tables.
