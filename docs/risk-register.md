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

| Risk           | What goes wrong                                                             | Requirement | Likelihood | Impact | Score | Covered by                                                                                                      |
| -------------- | --------------------------------------------------------------------------- | ----------- | ---------- | ------ | ----- | --------------------------------------------------------------------------------------------------------------- |
| Price unit     | The cart reads a product's price from the catalogue in euros                | SL-4        | 2          | 3      | 6     | Cart service: euros become cents; catalogue service: prices in euros; cart integration: WELCOME10 takes 10% off |
| Gateway cookie | The gateway does not pass the cart's cookie on to the cart                  | SL-4        | 2          | 3      | 6     | Nothing here; only the Level 1 cart API tests                                                                   |
| Slow service   | A service takes a request and never answers; the gateway waits five minutes | SV-1        | 2          | 3      | 6     | Nothing                                                                                                         |
| Category route | A request for the categories does not reach the catalogue                   | SL-3        | 2          | 2      | 4     | Nothing                                                                                                         |
| Seam drift     | The catalogue drops or renames a field the cart reads                       | SL-4        | 2          | 2      | 4     | Contract cart–catalogue: the catalogue answers the cart's pact                                                  |
| Database types | The cart reads a value from Postgres as another type (bigint as text)       | SL-4        | 2          | 2      | 4     | Cart database: item ids are whole numbers                                                                       |
| Delivery price | A delivery method costs the wrong amount                                    | SL-6        | 1          | 3      | 3     | Pricing unit tests: courier, post, pickup point                                                                 |
| Cart memory    | The cart service forgets a visitor's cart, or loses it on restart           | SL-4        | 1          | 3      | 3     | Cart integration: kept by its cookie; cart database: outlives the service                                       |
| Out of stock   | A product out of stock goes into the cart                                   | SL-3        | 1          | 2      | 2     | Cart service, with a stub catalogue: out of stock is refused                                                    |
| Outage error   | A service does not answer, and the gateway's answer is not a 502            | SV-3        | 2          | 1      | 2     | Nothing                                                                                                         |

## Risk coverage

Risk coverage counts the risks above that are covered, each weighed by
its score. Six of the ten risks are covered: 22 of their 40 points,
or 55%. The 18 points left are the gateway's four risks.

Code coverage cannot show this. The gateway's lines run 84% in the
tests (`npx vitest run --coverage`), and none of its risks is covered:
a line counts as covered when a test runs it, not when a test would
fail if it were wrong.

## How the tests themselves are checked

- **Mutation testing** (`npx stryker run`) changes one line of the
  gateway at a time and shows the changes no test notices. Read each
  surviving mutant: a test that runs the line but checks nothing is
  fixed; a mutant that matches a risk above is that risk's gap; a
  mutant no request can tell apart from the code is left, with the
  reason written beside it (`// Stryker disable next-line …`).
- **Fault injection** breaks the world around the code instead:
  `docker compose stop catalogue` (the gateway answers 502 at once)
  and `docker compose pause catalogue` (the gateway waits five
  minutes). The second one found Slow service, which no list held.

## The automation backlog

The risks no test covers, riskiest first. When two scores tie, the
cheaper test goes first. The line is the time there is: two new tests.

1. **Gateway cookie** (6): an integration test that sends the cart's
   cookie back through the gateway.
2. **Slow service** (6): a time limit in the gateway, and an
   integration test with a stand-in service that never answers.

Below the line, accepted for now and scored again when something
changes:

3. **Category route** (4): an integration test that asks the
   gateway for the categories.
4. **Outage error** (2): an integration test with one service stopped.
