# What the services must do

The services follow ShopLab's stories, SL-1 to SL-9, on the shop's
`/docs/requirements` page. They build the parts of SL-3 (the
catalogue), SL-4 (the cart), SL-5 (promo codes), SL-6 (delivery
prices) and SL-7 (checkout: a courier delivery is booked with the
courier company, which collects the payment on delivery).

Running the shop as several services adds behaviour no story asks
for: what the gateway does when a service is slow or down, what the
delivery service does when the courier says no or does not answer,
and how a customer signs in with a code sent by email. The team
agreed these requirements for it. Each has an id, as a story has.

| Id   | Requirement                                                                                                                                                                                                        |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| SV-1 | When a service has not answered after 10 seconds, the gateway stops waiting and answers 504 with the code `service_timeout`.                                                                                       |
| SV-2 | A path no service owns gets 404 with the code `not_found`.                                                                                                                                                         |
| SV-3 | When a service cannot be reached, the gateway answers 502 with the code `service_unavailable`.                                                                                                                     |
| SV-4 | When the courier does not deliver to the address, the delivery service answers 422 with the code `address_not_served`.                                                                                             |
| SV-5 | When the courier cannot be reached, answers with an error, or has not answered after 5 seconds, the delivery service answers 502 with the code `courier_unavailable`.                                              |
| SV-6 | A customer can sign in with a code sent to their email: six digits, which work once, for 10 minutes. A new code replaces the one before it. A wrong, used or expired code gets 401 with the code `code_not_valid`. |

## Tracing a test to its requirement

Every test names the requirement it checks in its `tags`, by its id:
`{ tags: ["SL-4"] }`. `vitest.config.ts` lists the ids; a test with an
id that is not on the list fails the run. To list the tests of one
requirement without running them:

```bash
npx vitest list --tagsFilter=SL-4
```

A requirement that lists no test has none yet.
