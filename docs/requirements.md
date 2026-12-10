# What the services must do

The services follow ShopLab's stories, SL-1 to SL-9, on the shop's
`/docs/requirements` page. They build the parts of SL-3 (the
catalogue), SL-4 (the cart), SL-5 (promo codes), SL-6 (delivery
prices) and SL-7 (checkout: a courier delivery is booked with the
courier company, which collects the payment on delivery).

Running the shop as several services adds behaviour no story asks
for: what the gateway does when a service is slow or down, what the
delivery service does when the courier says no or does not answer,
how a customer signs in with a code sent by email, the files a
customer sends the cart and gets back from it, the settings the
shop changes while it runs, and the work it does after it answers. The team
agreed these requirements for it. Each has an id, as a story has.

| Id    | Requirement                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SV-1  | When a service has not answered after 10 seconds, the gateway stops waiting and answers 504 with the code `service_timeout`.                                                                                                                                                                                                                                                                                                                                                                                                           |
| SV-2  | A path no service owns gets 404 with the code `not_found`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| SV-3  | When a service cannot be reached, the gateway answers 502 with the code `service_unavailable`.                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| SV-4  | When the courier does not deliver to the address, the delivery service answers 422 with the code `address_not_served`.                                                                                                                                                                                                                                                                                                                                                                                                                 |
| SV-5  | When the courier cannot be reached, answers with an error, or has not answered after 5 seconds, the delivery service answers 502 with the code `courier_unavailable`.                                                                                                                                                                                                                                                                                                                                                                  |
| SV-6  | A customer can sign in with a code sent to their email: six digits, which work once, for 10 minutes. A new code replaces the one before it. A wrong, used or expired code gets 401 with the code `code_not_valid`.                                                                                                                                                                                                                                                                                                                     |
| SV-7  | A customer can fill the cart from a shopping list: a CSV file of up to 100 kB whose first line is `productId,quantity`, then one product per line. The list goes in whole or not at all: a line the cart cannot take refuses it with 400 and the code `invalid_list`, naming the line. A larger file gets 413 with the code `file_too_large`.                                                                                                                                                                                          |
| SV-8  | A customer can download a quote for the cart: a PDF file with each line, its price, the total, and when the quote was made. An empty cart gets 409 with the code `cart_empty`.                                                                                                                                                                                                                                                                                                                                                         |
| SV-9  | The shop keeps settings anyone may change while it runs, at `/api/v1/settings`: the free-delivery line (`freeDeliveryFromCents`, 5000) and a feature flag for the quote (`quoteDownload`, on). A cart may hold its own value of any of them (`/api/v1/cart/settings`), which wins for that cart alone. A setting of the wrong type gets 400 with the code `invalid_settings`.                                                                                                                                                          |
| SV-10 | A customer can have the quote emailed: `POST /api/v1/cart/quote-emails` with an `email`. The cart answers 202 at once, with the job and, in the `Location` header, the address of the job's status. The email goes in the background, within 10 seconds. The job's status is `pending` until its work is done, then `sent`, or `failed` with the `problem`. An empty cart gets 409 with the code `cart_empty`; an address without `@` gets 400 with the code `invalid_email`; a job nobody started gets 404 with the code `not_found`. |
| SV-11 | A test environment can open a test door, and only a test environment: with `TEST_HOOKS=on` the catalogue makes a product a test asks for, `POST /api/v1/test/products` with its `name`, `category`, `price` in euros and, if not in stock, `inStock: false`. It answers 201 with the product as `GET /api/v1/products/{id}` shows it. A product it cannot make gets 400 with the code `invalid_product`. Without `TEST_HOOKS=on`, as in production, every `/api/v1/test/` address gets 404 with the code `not_found`.                  |

## Tracing a test to its requirement

Every test names the requirement it checks in its `tags`, by its id:
`{ tags: ["SL-4"] }`. `vitest.config.ts` lists the ids; a test with an
id that is not on the list fails the run. To list the tests of one
requirement without running them:

```bash
npx vitest list --tagsFilter=SL-4
```

A requirement that lists no test has none yet.
