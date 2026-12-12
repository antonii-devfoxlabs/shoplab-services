# ShopLab's risk register

The risks of these services: what can go wrong, how likely it is, how
much harm it does, and which test catches it. Lesson 2.1.2 of
Automation QA from Zero scores them; later lessons of Module 1 add to
the list.

## The scale

| Score | Likelihood: will this bug happen?                   | Impact: if it reaches customers, how bad is it? |
| ----- | --------------------------------------------------- | ----------------------------------------------- |
| 1     | Unlikely: small code that rarely changes            | Small: an annoyance, nothing lost               |
| 2     | Possible: a seam, or code that changes now and then | Serious: a feature lost, sales go on            |
| 3     | Likely: new code, weekly changes, or bugs before    | Severe: no sales, or wrong money                |

The risk's score is likelihood times impact, from 1 to 9.

A risk is **covered** when a test that runs on every change to these
services has been seen to fail when the risk happens.

## The risks

| Risk             | What goes wrong                                                                                                  | Requirement | Likelihood | Impact | Score | Covered by                                                                                                                                      |
| ---------------- | ---------------------------------------------------------------------------------------------------------------- | ----------- | ---------- | ------ | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Price unit       | The cart reads a product's price from the catalogue in euros                                                     | SL-4        | 2          | 3      | 6     | Cart service: euros become cents; catalogue service: prices in euros; cart integration: WELCOME10 takes 10% off                                 |
| Gateway cookie   | The gateway does not pass the cart's cookie on to the cart                                                       | SL-4        | 2          | 3      | 6     | Nothing here; only the Level 1 cart API tests                                                                                                   |
| Slow service     | A service takes a request and never answers; the gateway waits five minutes                                      | SV-1        | 2          | 3      | 6     | Gateway integration: a service that does not answer gets a 504 after the time limit                                                             |
| Category route   | A request for the categories does not reach the catalogue                                                        | SL-3        | 2          | 2      | 4     | Nothing                                                                                                                                         |
| Seam drift       | The catalogue drops or renames a field the cart reads                                                            | SL-4        | 2          | 2      | 4     | Contract cart–catalogue: the catalogue answers the cart's pact                                                                                  |
| Database types   | The cart reads a value from Postgres as another type (bigint as text)                                            | SL-4        | 2          | 2      | 4     | Cart database: item ids are whole numbers                                                                                                       |
| Delivery price   | A delivery method costs the wrong amount                                                                         | SL-6        | 1          | 3      | 3     | Pricing unit tests: courier, post, pickup point                                                                                                 |
| Cart memory      | The cart service forgets a visitor's cart, or loses it on restart                                                | SL-4        | 1          | 3      | 3     | Cart integration: kept by its cookie; cart database: outlives the service                                                                       |
| Out of stock     | A product out of stock goes into the cart                                                                        | SL-3        | 1          | 2      | 2     | Cart service, with a stub catalogue: out of stock is refused                                                                                    |
| Outage error     | A service does not answer, and the gateway's answer is not a 502                                                 | SV-3        | 2          | 1      | 2     | Nothing                                                                                                                                         |
| Courier form     | The delivery service sends a booking the courier does not accept                                                 | SL-7        | 2          | 3      | 6     | Delivery, with the courier's virtual service: a booking in the courier's form                                                                   |
| Courier drift    | The courier changes its API, and the virtual service still answers the old way                                   | SL-7        | 2          | 3      | 6     | Nothing: no test here calls the courier itself                                                                                                  |
| Refused address  | The courier refuses the address, and the shop does not say so                                                    | SV-4        | 1          | 2      | 2     | Delivery service, with a stub courier: an address it does not serve                                                                             |
| Courier outage   | The courier is down or slow, and the delivery service's answer is not a 502                                      | SV-5        | 2          | 1      | 2     | Delivery service, with a stub courier: no answer in time                                                                                        |
| Code email       | The email holds no working code, so a customer cannot sign in                                                    | SV-6        | 2          | 3      | 6     | Sign-in, with a mail server for tests: the code in the email signs the customer in                                                              |
| Code reuse       | A sign-in code works twice, or after its 10 minutes                                                              | SV-6        | 1          | 3      | 3     | Sign-in codes unit tests: once, and refused after 10 minutes                                                                                    |
| Spreadsheet list | A list saved by a spreadsheet program is refused, though it looks right                                          | SV-7        | 2          | 2      | 4     | Shopping list unit tests: a spreadsheet's \r\n line ends                                                                                        |
| Quote total      | The quote shows lines or a total other than the cart's                                                           | SV-8        | 2          | 3      | 6     | Quote unit tests: each line, the total, and when it was made                                                                                    |
| Setting leak     | A cart's own setting changes the shop's, or another cart's                                                       | SV-9        | 2          | 3      | 6     | Cart service: a cart's own setting wins for that cart alone                                                                                     |
| Silent quote     | A quote email never goes, and its job does not say so                                                            | SV-10       | 2          | 2      | 4     | Cart service: a job whose email cannot go says failed, and why                                                                                  |
| Open test door   | The test door answers in production, so anyone can add products at any price                                     | SV-11       | 2          | 3      | 6     | Catalogue unit and service tests: the test door is shut unless TEST_HOOKS is on                                                                 |
| Lost change      | Two changes to one cart at the same time, and the cart keeps only one                                            | SL-4        | 2          | 3      | 6     | Cart service: two products added at once both stay; cart turns unit tests                                                                       |
| Door drift       | The GraphQL door and the JSON API apply different rules, so one takes what the other refuses                     | SV-12       | 3          | 2      | 6     | Catalogue in GraphQL: a refused value in errors, with a 200                                                                                     |
| Empty product    | An id no product has gets OK over gRPC with an empty product, which a caller reads as a real one costing 0       | SV-13       | 2          | 3      | 6     | Catalogue over gRPC: an id no product has gets NOT_FOUND                                                                                        |
| Silent order     | An order is saved, but no `order.placed` event reaches the services that act on it, so the order is never packed | SV-14       | 2          | 3      | 6     | Orders service: an order is saved, published once, and the cart emptied; order events in RabbitMQ: a queue bound to order.placed gets the event |
| Lost order event | The broker is down when an order is saved: the order stays, its event is lost, and nothing sends it again        | SV-14       | 1          | 3      | 3     | Nothing: the service says which order's event was lost; keeping events to send again (an outbox) would cover it                                 |
| Writing reader   | A test suite that reads the database to check an order deletes or changes the shop's rows instead                | SV-15       | 2          | 3      | 6     | Database: the reader reads a table made after it, and a delete is refused                                                                       |

## Risk coverage

Risk coverage counts the risks above that are covered, each weighed by
its score. Twenty-one of the twenty-six risks are covered: 97 of their 118
points, or 82%. The 21 points left are the gateway's three other risks,
Courier drift and Lost order event. Only a test against the courier's own sandbox can
see Courier drift; it runs on a schedule, not on every change (README,
"Third parties").

Code coverage cannot show this. The gateway's lines run 86% in the
tests (`npx vitest run --coverage`), and one of its four risks is
covered: a line counts as covered when a test runs it, not when a
test would fail if it were wrong.

## How the tests themselves are checked

- **Mutation testing** (`npx stryker run`) changes one line of the
  gateway at a time and shows the changes no test notices. Read each
  surviving mutant: a test that runs the line but checks nothing is
  fixed; a mutant that matches a risk above is that risk's gap; a
  mutant no request can tell apart from the code is left, with the
  reason written beside it (`// Stryker disable next-line …`).
- **Fault injection** breaks the world around the code instead:
  `docker compose stop catalogue` (the gateway answers 502 at once)
  and `docker compose pause catalogue` (the gateway waited five
  minutes). The second one found Slow service, which no list held.
  The gateway now has a time limit (SV-1), with its test: it answers
  504 after 10 seconds.

## The automation backlog

The risks no test covers, riskiest first. When two scores tie, the
cheaper test goes first. The line is the time there is: two new tests.

1. **Gateway cookie** (6): an integration test that sends the cart's
   cookie back through the gateway.
2. **Category route** (4): an integration test that asks the
   gateway for the categories.

Below the line, accepted for now and scored again when something
changes:

3. **Lost order event** (3): first the service must keep an event
   until the broker takes it; then a service test with the broker down.
4. **Outage error** (2): an integration test with one service stopped.
