import assert from "node:assert/strict";
import test from "node:test";

import { FoodDeliveryApiClient } from "../dist/index.js";

test("getDeliveryFees reads the backend's top-level fee response", async () => {
  let requestedUrl;
  const client = new FoodDeliveryApiClient({
    baseUrl: "https://api.food-delivery.test/",
    fetchImplementation: async (url) => {
      requestedUrl = url;
      return new Response(
        JSON.stringify({
          success: true,
          shipperRatePerKm: 5000,
          currency: "VND",
          serviceFee: 0,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    },
  });

  const fees = await client.getDeliveryFees();

  assert.equal(requestedUrl, "https://api.food-delivery.test/api/config/fees");
  assert.deepEqual(fees, {
    shipperRatePerKm: 5000,
    currency: "VND",
    serviceFee: 0,
  });
});

test("existing API methods still unwrap data envelopes", async () => {
  const entries = [{ id: "address-1" }];
  const client = new FoodDeliveryApiClient({
    baseUrl: "https://api.food-delivery.test",
    fetchImplementation: async () =>
      new Response(JSON.stringify({ success: true, data: entries }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
  });

  assert.deepEqual(await client.listAddressBook(), entries);
});
