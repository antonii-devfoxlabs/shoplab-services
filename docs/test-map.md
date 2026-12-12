# ShopLab's test map

Where each risk of `docs/risk-register.md` is caught: the cheapest
level of test that can see it, the test there, and the gaps. Read it
with the register, which says how likely and how harmful each risk is.

## Each risk at its level

| Risk             | Requirement | Score | Cheapest level         | Covered by                                                                |
| ---------------- | ----------- | ----- | ---------------------- | ------------------------------------------------------------------------- |
| Price unit       | SL-4        | 6     | Service                | Cart service: euros become cents                                          |
| Gateway cookie   | SL-4        | 6     | Integration            | **Gap**                                                                   |
| Slow service     | SV-1        | 6     | Integration            | Gateway: a service that does not answer                                   |
| Category route   | SL-3        | 4     | Integration            | **Gap**                                                                   |
| Seam drift       | SL-4        | 4     | Contract               | Contract between the cart and the catalogue                               |
| Database types   | SL-4        | 4     | Database               | Cart store in Postgres: item ids                                          |
| Delivery price   | SL-6        | 3     | Unit                   | Pricing: delivery                                                         |
| Cart memory      | SL-4        | 3     | Database               | Cart store in Postgres: a cart outlives the service                       |
| Out of stock     | SL-3        | 2     | Service                | Cart service: a product out of stock is refused                           |
| Outage error     | SV-3        | 2     | Integration            | **Gap**, accepted for now                                                 |
| Courier form     | SL-7        | 6     | Virtual service        | Delivery, with the courier's virtual service                              |
| Courier drift    | SL-7        | 6     | Sandbox, on a schedule | **Gap**                                                                   |
| Refused address  | SV-4        | 2     | Service                | Delivery service, with a stub courier                                     |
| Courier outage   | SV-5        | 2     | Service                | Delivery service, with a stub courier                                     |
| Code email       | SV-6        | 6     | Virtual service        | Sign-in, with a mail server for tests                                     |
| Code reuse       | SV-6        | 3     | Unit                   | Sign-in codes: once, and refused after 10 minutes                         |
| Spreadsheet list | SV-7        | 4     | Unit                   | Shopping list: a spreadsheet's line ends                                  |
| Quote total      | SV-8        | 6     | Unit                   | Quote: each line, the total, when it was made                             |
| Setting leak     | SV-9        | 6     | Service                | Cart service: a cart's own setting wins for that cart alone               |
| Silent quote     | SV-10       | 4     | Service                | Cart service: a job whose email cannot go says failed                     |
| Open test door   | SV-11       | 6     | Unit                   | Catalogue: the test door is shut unless TEST_HOOKS is on                  |
| Lost change      | SL-4        | 6     | Service                | Cart service: two products added at once both stay                        |
| Door drift       | SV-12       | 6     | Service                | Catalogue in GraphQL: a refused value in errors, with a 200               |
| Empty product    | SV-13       | 6     | Service                | Catalogue over gRPC: an id no product has gets NOT_FOUND                  |
| Silent order     | SV-14       | 6     | Broker                 | Order events in RabbitMQ: a queue bound to order.placed gets the event    |
| Lost order event | SV-14       | 3     | Service                | **Gap**, accepted for now                                                 |
| Writing reader   | SV-15       | 6     | Database               | The reader for test suites: reads a table made after it, refused a delete |

Five gaps. Three are in the gateway, at the integration level: only
the services running together show them. Gateway cookie and Category
route are the automation backlog; Outage error is below its line. The
fourth, Courier drift, only the courier's sandbox can show: the
virtual service answers as the courier did when its files were
written. The fifth, Lost order event, needs a change to the service
first: today nothing keeps an event to send it again.

## The levels the register does not reach

- **Component**: the cart table's tests (SL-4) check what the cart
  page draws. The register has no risk for the page yet.
- **End-to-end**: the Level 1 suite, `shoplab-suite`, walks each path
  a customer takes. It runs against the shop, not on every change to
  these services, so it covers no risk here (a risk is covered only by
  a test that runs on every change).

## The shape

| Level           | Tests |
| --------------- | ----- |
| Unit            | 60    |
| Component       | 2     |
| Service         | 50    |
| Database        | 8     |
| Broker          | 1     |
| Virtual service | 4     |
| Contract        | 2     |
| Integration     | 10    |

137 tests. The pricing rules and the cart's rules sit on a wide unit
base, as in a pyramid; the services in between, as in a honeycomb.

## Mutation runs

| Code                             | Config                    | First run | Now    |
| -------------------------------- | ------------------------- | --------- | ------ |
| `services/gateway/src/server.ts` | `stryker.config.mjs`      | 51.32%    | 60.24% |
| The cart's two stores            | `stryker.cart.config.mjs` | 82.61%    | 100%   |

The gateway's score rose with the fixed 404 test and the time-limit
test. The cart's stores had four surviving mutants. A token that was never
saved made both stores fail instead of returning nothing, and the
memory store's item ids could go down, or be missing. Three tests kill
them: the memory store now has the two tests the Postgres store has
("a token never saved has no cart", "item ids are whole numbers, one
after another"), and the Postgres store has the first one too.
