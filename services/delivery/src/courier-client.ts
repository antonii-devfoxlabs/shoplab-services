// How the delivery service asks the courier company to book a delivery.
// The courier company runs this API, not ShopLab: the shop cannot change
// it, start it or read its code. docs/courier-api.md is its documentation.

export type Courier = {
  url: string;
  apiKey: string;
  // How long the shop waits for the courier before it gives up
  timeLimitMs: number;
};

export type Booking = {
  orderId: number;
  phone: string;
  address: string;
  collectCents: number;
};

export type BookingResult =
  { booked: true; courierBookingId: string } | { booked: false };

export async function bookCourier(
  courier: Courier,
  booking: Booking,
): Promise<BookingResult> {
  const response = await fetch(`${courier.url}/v1/bookings`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${courier.apiKey}`,
    },
    body: JSON.stringify({
      reference: `SHOPLAB-${booking.orderId}`,
      recipient: { phone: booking.phone, address: booking.address },
      // Payment is on delivery (SL-7): the courier collects the total
      cashOnDeliveryCents: booking.collectCents,
    }),
    signal: AbortSignal.timeout(courier.timeLimitMs),
  });
  if (response.status === 422) {
    return { booked: false };
  }
  if (response.status !== 201) {
    throw new Error(`The courier answered ${response.status}`);
  }
  const body = await response.json();
  return { booked: true, courierBookingId: body.bookingId };
}
