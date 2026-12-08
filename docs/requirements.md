# What the services must do

The services follow ShopLab's stories, SL-1 to SL-9, on the shop's
`/docs/requirements` page. They build the parts of SL-3 (the
catalogue), SL-4 (the cart), SL-5 (promo codes) and SL-6 (delivery
prices).

Running the shop as several services adds behaviour no story asks
for: what the gateway does when a service is slow or down. The team
agreed these requirements for it. Each has an id, as a story has.

| Id   | Requirement                                                                                                                  |
| ---- | ---------------------------------------------------------------------------------------------------------------------------- |
| SV-1 | When a service has not answered after 10 seconds, the gateway stops waiting and answers 504 with the code `service_timeout`. |
| SV-2 | A path no service owns gets 404 with the code `not_found`.                                                                   |
| SV-3 | When a service cannot be reached, the gateway answers 502 with the code `service_unavailable`.                               |

## Tracing a test to its requirement

Every test names the requirement it checks in its `tags`, by its id:
`{ tags: ["SL-4"] }`. `vitest.config.ts` lists the ids; a test with an
id that is not on the list fails the run. To list the tests of one
requirement without running them:

```bash
npx vitest list --tagsFilter=SL-4
```

A requirement that lists no test has none yet.
