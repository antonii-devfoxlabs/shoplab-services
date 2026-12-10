# The courier's booking API

ShopLab's courier deliveries are made by a courier company: another
company, with an API of its own. This page is that API as the courier
company documents it. The company is invented for this course, so its
addresses end in `courier.example`, a name no real server has.

ShopLab cannot change this API, start it, or read its code. The
delivery service (`services/delivery`) calls it, and its tests stand in
for it (README, "Third parties").

## Book a delivery

```http
POST https://api.courier.example/v1/bookings
Authorization: Bearer <your API key>
Content-Type: application/json
```

```json
{
  "reference": "SHOPLAB-1042",
  "recipient": {
    "phone": "+380 44 123 4567",
    "address": "14 Lime Street, Kyiv"
  },
  "cashOnDeliveryCents": 2699
}
```

All four fields are required. `reference` is your own order number.
`cashOnDeliveryCents` is the money the courier collects from the
recipient, in cents.

| Answer | When                                                    |
| ------ | ------------------------------------------------------- |
| 201    | Booked: `{ "bookingId", "status": "booked" }`           |
| 401    | The API key is missing or wrong                         |
| 422    | We do not deliver to this address: `address_not_served` |
| 429    | Too many bookings: wait, then book again                |

A 201 looks like this:

```json
{
  "bookingId": "BK-7Q2M9",
  "status": "booked"
}
```

## The sandbox

`https://sandbox.courier.example` answers as the API does, with a
sandbox key. No van comes and no money is collected. Its rules:

- Any address that contains `Nowhere` is refused with 422.
- It takes 5 bookings a second for each key, and answers 429 above that.
- It is down for upkeep on the first Sunday of each month, 02:00 to
  04:00 UTC.
