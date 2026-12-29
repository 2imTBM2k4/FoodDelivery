import crypto from "crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import app from "../../app.js";
import {
  Branch,
  Cart,
  Food,
  Merchant,
  Notification,
  Order,
  Voucher,
} from "../../models/index.cjs";
import { createAddressEntry } from "../../services/addressBookService.js";
import {
  createAdmin,
  createFood,
  createRestaurantOwner,
  createUser,
  generateToken,
} from "../helpers.js";

const gateway = vi.hoisted(() => ({
  create: vi.fn(),
  get: vi.fn(),
  cancel: vi.fn(),
  verify: vi.fn(),
}));

vi.mock("@payos/node", () => ({
  PayOS: class {
    paymentRequests = {
      create: gateway.create,
      get: gateway.get,
      cancel: gateway.cancel,
    };
    webhooks = {
      verify: gateway.verify,
    };
  },
}));

const ENV_KEYS = [
  "PAYOS_CLIENT_ID",
  "PAYOS_API_KEY",
  "PAYOS_CHECKSUM_KEY",
  "VNPAY_TMN_CODE",
  "VNPAY_HASH_SECRET",
  "VNPAY_RETURN_URL",
  "TRACKASIA_KEY",
];

const ADDRESS = {
  fullName: "Tran Van Integration",
  address: "10 Nguyen Hue, Q1",
  city: "HCM",
  state: "HCM",
  country: "VN",
  zipCode: "70000",
  phone: "0901234567",
  lat: 10.7769,
  lng: 106.7009,
};

const signVnpayQuery = (params, secret = process.env.VNPAY_HASH_SECRET) => {
  const query = new URLSearchParams(
    Object.entries(params)
      .filter(([, value]) => value !== undefined && value !== null && value !== "")
      .sort(([a], [b]) => a.localeCompare(b))
  ).toString();
  const vnp_SecureHash = crypto
    .createHmac("sha512", secret)
    .update(query, "utf8")
    .digest("hex");
  return { ...params, vnp_SecureHash };
};

const makeVoucher = (adminId, code, overrides = {}) => {
  const totalQuota = overrides.totalQuota ?? 5;
  const perUserQuota = overrides.perUserQuota ?? Math.min(5, totalQuota);
  return Voucher.create({
    code,
    kind: "fixed",
    value: 15000,
    appliesTo: "items_subtotal",
    minOrderAmount: 0,
    startsAt: new Date(Date.now() - 60_000),
    endsAt: new Date(Date.now() + 60 * 60 * 1000),
    totalQuota,
    perUserQuota,
    enabled: true,
    createdBy: adminId,
    ...overrides,
  });
};

describe("Cart & Order Checkout/Payment Integration API", () => {
  let savedEnv;
  let admin;
  let customer;
  let token;
  let owner;
  let restaurant1;
  let restaurant2;
  let food1;
  let food2;

  beforeEach(async () => {
    savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
    process.env.PAYOS_CLIENT_ID = "int-payos-client";
    process.env.PAYOS_API_KEY = "int-payos-key";
    process.env.PAYOS_CHECKSUM_KEY = "int-payos-checksum";
    process.env.VNPAY_TMN_CODE = "TESTTMN";
    process.env.VNPAY_HASH_SECRET = "TESTHASHSECRETTESTHASHSECRETTEST";
    process.env.VNPAY_RETURN_URL = "http://localhost:5173/vnpay-return";
    delete process.env.TRACKASIA_KEY;

    vi.clearAllMocks();
    gateway.create.mockImplementation(async (payload) => ({
      id: `link-${payload.orderCode}`,
      paymentLinkId: `link-${payload.orderCode}`,
      checkoutUrl: `https://pay.payos.vn/web/${payload.orderCode}`,
    }));

    admin = await createAdmin();
    customer = await createUser({ email: "int-cart-checkout@test.com" });
    token = generateToken(customer._id);

    const first = await createRestaurantOwner();
    owner = first.owner;
    restaurant1 = first.restaurant;
    const second = await createRestaurantOwner();
    restaurant2 = second.restaurant;

    food1 = await createFood(restaurant1._id, {
      name: "Bún Thịt Nướng",
      price: 50000,
      optionGroups: [
        {
          name: "Size",
          type: "single",
          required: true,
          min: 1,
          max: 1,
          options: [
            { name: "Thường", priceDelta: 0 },
            { name: "Đặc biệt", priceDelta: 15000 },
          ],
        },
      ],
    });
    food2 = await createFood(restaurant2._id, { name: "Hủ Tiếu Nam Vang", price: 55000 });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    app.set("io", undefined);
    ENV_KEYS.forEach((key) => {
      if (savedEnv[key] === undefined) delete process.env[key];
      else process.env[key] = savedEnv[key];
    });
  });

  describe("Cart HTTP APIs & Joi validation boundaries", () => {
    it("handles legacy GET /api/cart/get for 0, 1, and multiple carts", async () => {
      const emptyRes = await request(app)
        .get("/api/cart/get")
        .set("Authorization", `Bearer ${token}`);
      expect(emptyRes.status).toBe(200);
      expect(emptyRes.body).toMatchObject({ success: true, cartId: null, items: [], subtotal: 0 });

      await request(app)
        .post("/api/cart/add")
        .set("Authorization", `Bearer ${token}`)
        .send({
          itemId: food1._id.toString(),
          quantity: 1,
          selectedOptions: [{ groupName: "Size", optionName: "Thường" }],
        })
        .expect(200);

      const singleRes = await request(app)
        .get("/api/cart/get")
        .set("Authorization", `Bearer ${token}`);
      expect(singleRes.status).toBe(200);
      expect(singleRes.body.items).toHaveLength(1);
      expect(singleRes.body.subtotal).toBe(50000);

      await request(app)
        .post("/api/cart/add")
        .set("Authorization", `Bearer ${token}`)
        .send({ itemId: food2._id.toString(), quantity: 1 })
        .expect(200);

      const multiRes = await request(app)
        .get("/api/cart/get")
        .set("Authorization", `Bearer ${token}`);
      expect(multiRes.status).toBe(409);
      expect(multiRes.body.success).toBe(false);
    });

    it("enforces Joi validation on /api/cart endpoints", async () => {
      const qtyZero = await request(app)
        .post("/api/cart/add")
        .set("Authorization", `Bearer ${token}`)
        .send({ itemId: food2._id.toString(), quantity: 0 });
      expect(qtyZero.status).toBe(400);

      const qtyTooHigh = await request(app)
        .post("/api/cart/add")
        .set("Authorization", `Bearer ${token}`)
        .send({ itemId: food2._id.toString(), quantity: 100 });
      expect(qtyTooHigh.status).toBe(400);

      const longNote = await request(app)
        .post("/api/cart/add")
        .set("Authorization", `Bearer ${token}`)
        .send({ itemId: food2._id.toString(), note: "a".repeat(201) });
      expect(longNote.status).toBe(400);

      const badCartId = await request(app)
        .get("/api/cart/not-a-hex-id")
        .set("Authorization", `Bearer ${token}`);
      expect(badCartId.status).toBe(400);

      const added = await request(app)
        .post("/api/cart/add")
        .set("Authorization", `Bearer ${token}`)
        .send({ itemId: food2._id.toString(), quantity: 1 })
        .expect(200);

      const missingLineKey = await request(app)
        .post(`/api/cart/${added.body.cartId}/update-line`)
        .set("Authorization", `Bearer ${token}`)
        .send({ quantity: 2 });
      expect(missingLineKey.status).toBe(400);

      const qtyOverLimit = await request(app)
        .post(`/api/cart/${added.body.cartId}/update-line`)
        .set("Authorization", `Bearer ${token}`)
        .send({ lineKey: added.body.items[0].lineKey, quantity: 100 });
      expect(qtyOverLimit.status).toBe(400);
    });

    it("supports full multi-branch cart lifecycle and rejects sold-out / unavailable branch items", async () => {
      const merchant = await Merchant.create({
        name: "Phở Thìn",
        slug: `pho-thin-int-${Date.now()}`,
        type: "brand",
        status: "active",
        ownerUserId: owner._id,
      });
      const branch1 = await Branch.create({
        merchantId: merchant._id,
        name: "Q1",
        code: "Q1",
        address: { text: "10 Đồng Khởi", lat: 10.7769, lng: 106.7009 },
        location: { type: "Point", coordinates: [106.7009, 10.7769] },
        phone: "0901112222",
        status: "active",
        isOpen: true,
      });
      const branch2 = await Branch.create({
        merchantId: merchant._id,
        name: "Q3",
        code: "Q3",
        address: { text: "20 Pasteur", lat: 10.78, lng: 106.69 },
        location: { type: "Point", coordinates: [106.69, 10.78] },
        phone: "0901113333",
        status: "active",
        isOpen: true,
      });
      const dish = await Food.create({
        merchantId: merchant._id,
        name: "Phở Tái Lăn",
        description: "Ngon",
        price: 65000,
        image: "ptl.jpg",
        category: "Phở",
        isAvailable: true,
        unavailableBranchIds: [branch2._id],
      });

      // Unavailable at branch2 -> 409
      const unavailRes = await request(app)
        .post("/api/cart/add")
        .set("Authorization", `Bearer ${token}`)
        .send({ itemId: dish._id.toString(), branchId: branch2._id.toString() });
      expect(unavailRes.status).toBe(409);

      // Add at branch1 -> 200
      const addRes = await request(app)
        .post("/api/cart/add")
        .set("Authorization", `Bearer ${token}`)
        .send({ itemId: dish._id.toString(), quantity: 2, branchId: branch1._id.toString() });
      expect(addRes.status).toBe(200);
      expect(addRes.body.branchId).toBe(branch1._id.toString());
      expect(addRes.body.subtotal).toBe(130000);

      const { cartId } = addRes.body;
      const { lineKey } = addRes.body.items[0];

      // Update line -> 200
      const updRes = await request(app)
        .post(`/api/cart/${cartId}/update-line`)
        .set("Authorization", `Bearer ${token}`)
        .send({ lineKey, quantity: 3 });
      expect(updRes.status).toBe(200);
      expect(updRes.body.subtotal).toBe(195000);

      // Remove line -> empties and deletes cart
      const remRes = await request(app)
        .post(`/api/cart/${cartId}/remove-line`)
        .set("Authorization", `Bearer ${token}`)
        .send({ lineKey });
      expect(remRes.status).toBe(200);
      expect(remRes.body.items).toEqual([]);

      // Deleting already-removed cart -> 404
      const delAgain = await request(app)
        .delete(`/api/cart/${cartId}`)
        .set("Authorization", `Bearer ${token}`);
      expect(delAgain.status).toBe(404);
    });
  });

  describe("Quote & COD checkout HTTP flow", () => {
    it("quotes with addressEntryId + voucher, places COD order, clears cart, notifies restaurant & rejects stale cartVersion", async () => {
      const emissions = [];
      app.set("io", {
        to: (room) => ({ emit: (event, payload) => emissions.push({ room, event, payload }) }),
      });

      const savedAddr = await createAddressEntry(customer._id, {
        label: "Nhà",
        phone: "0901234567",
        address: ADDRESS.address,
        city: ADDRESS.city,
        state: ADDRESS.state,
        country: ADDRESS.country,
        lat: ADDRESS.lat,
        lng: ADDRESS.lng,
      });
      const voucher = await makeVoucher(admin._id, "COD15K", { value: 15000 });

      const added = await request(app)
        .post("/api/cart/add")
        .set("Authorization", `Bearer ${token}`)
        .send({
          itemId: food1._id.toString(),
          quantity: 2,
          selectedOptions: [{ groupName: "Size", optionName: "Đặc biệt" }], // 65,000 * 2 = 130,000
          note: "Không đậu phộng",
        })
        .expect(200);

      const quoteRes = await request(app)
        .post("/api/order/quote")
        .set("Authorization", `Bearer ${token}`)
        .send({
          cartId: added.body.cartId,
          addressEntryId: savedAddr.data.id,
          deliveryMethod: "shipper",
          voucherCodes: [voucher.code],
        });
      expect(quoteRes.status).toBe(200);
      expect(quoteRes.body.data).toMatchObject({
        itemsPrice: 130000,
        shippingPrice: 0,
        discountAmount: 15000,
        totalPrice: 115000,
        cartVersion: added.body.cartVersion,
      });

      // Modify cart so previous cartVersion becomes stale
      const updatedCart = await request(app)
        .post(`/api/cart/${added.body.cartId}/update-line`)
        .set("Authorization", `Bearer ${token}`)
        .send({ lineKey: added.body.items[0].lineKey, quantity: 3 })
        .expect(200);

      const stalePlace = await request(app)
        .post("/api/order/place")
        .set("Authorization", `Bearer ${token}`)
        .send({
          cartId: added.body.cartId,
          cartVersion: quoteRes.body.data.cartVersion,
          addressEntryId: savedAddr.data.id,
          paymentMethod: "COD",
          deliveryMethod: "shipper",
          voucherCodes: [voucher.code],
        });
      expect(stalePlace.status).toBe(409);

      // Place with fresh cartVersion (65,000 * 3 - 15,000 = 180,000)
      const placed = await request(app)
        .post("/api/order/place")
        .set("Authorization", `Bearer ${token}`)
        .send({
          cartId: updatedCart.body.cartId,
          cartVersion: updatedCart.body.cartVersion,
          addressEntryId: savedAddr.data.id,
          paymentMethod: "COD",
          deliveryMethod: "shipper",
          voucherCodes: [voucher.code],
        });

      expect(placed.status).toBe(200);
      expect(placed.body).toMatchObject({
        success: true,
        paymentMethod: "COD",
        totalPrice: 180000,
      });

      // Cart cleared, notification created, socket emitted
      const cartsAfter = await request(app)
        .get("/api/cart")
        .set("Authorization", `Bearer ${token}`);
      expect(cartsAfter.body.cartCount).toBe(0);
      expect(await Notification.countDocuments({ type: "order.new" })).toBe(1);
      expect(
        emissions.some(
          (e) =>
            e.room === `restaurant_${restaurant1._id}` &&
            e.event === "newOrder" &&
            String(e.payload) === placed.body.orderId
        )
      ).toBe(true);
    });
  });

  describe("PayOS end-to-end HTTP checkout, retry, verify, webhook & cancellation", () => {
    it("places PayOS order, retries link, verifies PAID status, clears cart, and emits socket/notifications", async () => {
      const emissions = [];
      app.set("io", {
        to: (room) => ({ emit: (event, payload) => emissions.push({ room, event, payload }) }),
      });

      const added = await request(app)
        .post("/api/cart/add")
        .set("Authorization", `Bearer ${token}`)
        .send({ itemId: food2._id.toString(), quantity: 2 }) // 110,000
        .expect(200);

      // 1. Place PayOS order -> pending_payment, cart kept intact
      const placed = await request(app)
        .post("/api/order/place")
        .set("Authorization", `Bearer ${token}`)
        .send({
          cartId: added.body.cartId,
          cartVersion: added.body.cartVersion,
          address: ADDRESS,
          paymentMethod: "PAYOS",
          deliveryMethod: "shipper",
        });

      expect(placed.status).toBe(200);
      expect(placed.body.checkoutUrl).toMatch(/^https:\/\/pay\.payos\.vn\/web\//);
      expect(await Cart.findById(added.body.cartId)).not.toBeNull();

      // 2. Retry PayOS payment -> regenerates orderCode & paymentLinkId
      const retried = await request(app)
        .post("/api/order/retry-payos")
        .set("Authorization", `Bearer ${token}`)
        .send({ orderId: placed.body.orderId });
      expect(retried.status).toBe(200);
      expect(retried.body.checkoutUrl).toMatch(/^https:\/\/pay\.payos\.vn\/web\//);

      const retriedOrder = await Order.findById(placed.body.orderId);
      expect(retriedOrder.payosOrderCode).toBe(retried.body.orderCode);

      // 3. Verify payment via POST /api/order/verify
      gateway.get.mockResolvedValueOnce({
        id: retriedOrder.payosPaymentLinkId,
        orderCode: retriedOrder.payosOrderCode,
        amount: 110000,
        amountPaid: 110000,
        amountRemaining: 0,
        status: "PAID",
        transactions: [
          { reference: "FT-INT-001", transactionDateTime: "2026-10-15T10:00:00+07:00" },
        ],
      });

      const verified = await request(app)
        .post("/api/order/verify")
        .set("Authorization", `Bearer ${token}`)
        .send({ orderId: placed.body.orderId });

      expect(verified.status).toBe(200);
      expect(verified.body).toMatchObject({ success: true, code: "PAYMENT_CONFIRMED" });

      const paidOrder = await Order.findById(placed.body.orderId);
      expect(paidOrder.isPaid).toBe(true);
      expect(paidOrder.orderStatus).toBe("pending");
      expect(await Cart.findById(added.body.cartId)).toBeNull();
      expect(await Notification.countDocuments({ type: "payment.confirmed" })).toBe(1);
      expect(await Notification.countDocuments({ type: "order.new" })).toBe(1);
      expect(emissions.some((e) => e.event === "orderStatusUpdated")).toBe(true);
    });

    it("settles PayOS order via webhook, acknowledges sample webhook, and cancels unpaid PayOS order via status API", async () => {
      // Sample webhook with unknown orderCode -> 200 { success: true, type: "sample" }
      gateway.verify.mockResolvedValue({
        orderCode: 123,
        amount: 2000,
        code: "00",
        paymentLinkId: "sample-link",
      });
      const sampleRes = await request(app)
        .post("/api/order/payos/webhook")
        .send({ data: { orderCode: 123 } });
      expect(sampleRes.status).toBe(200);
      expect(sampleRes.body).toMatchObject({ success: true, type: "sample" });

      // Real PayOS order settled via webhook
      const added1 = await request(app)
        .post("/api/cart/add")
        .set("Authorization", `Bearer ${token}`)
        .send({ itemId: food2._id.toString(), quantity: 1 })
        .expect(200);
      const placed1 = await request(app)
        .post("/api/order/place")
        .set("Authorization", `Bearer ${token}`)
        .send({
          cartId: added1.body.cartId,
          cartVersion: added1.body.cartVersion,
          address: ADDRESS,
          paymentMethod: "PAYOS",
          deliveryMethod: "shipper",
        })
        .expect(200);
      const order1 = await Order.findById(placed1.body.orderId);

      gateway.verify.mockResolvedValueOnce({
        orderCode: order1.payosOrderCode,
        amount: 55000,
        code: "00",
        paymentLinkId: order1.payosPaymentLinkId,
        reference: "FT-WH-001",
        transactionDateTime: "2026-10-15T10:05:00+07:00",
      });

      const whRes = await request(app)
        .post("/api/order/payos/webhook")
        .send({ signed: "payload" });
      expect(whRes.status).toBe(200);
      expect(await Order.findById(order1._id)).toMatchObject({
        isPaid: true,
        orderStatus: "pending",
      });
      expect(await Cart.findById(added1.body.cartId)).toBeNull();

      // Unpaid PayOS order cancellation through POST /api/order/status
      const added2 = await request(app)
        .post("/api/cart/add")
        .set("Authorization", `Bearer ${token}`)
        .send({ itemId: food2._id.toString(), quantity: 1 })
        .expect(200);
      const placed2 = await request(app)
        .post("/api/order/place")
        .set("Authorization", `Bearer ${token}`)
        .send({
          cartId: added2.body.cartId,
          cartVersion: added2.body.cartVersion,
          address: ADDRESS,
          paymentMethod: "PAYOS",
          deliveryMethod: "shipper",
        })
        .expect(200);
      const order2 = await Order.findById(placed2.body.orderId);

      gateway.cancel.mockResolvedValueOnce({
        id: order2.payosPaymentLinkId,
        orderCode: order2.payosOrderCode,
        amount: 55000,
        amountPaid: 0,
        amountRemaining: 55000,
        status: "CANCELLED",
      });

      const cancelRes = await request(app)
        .post("/api/order/status")
        .set("Authorization", `Bearer ${token}`)
        .send({ orderId: order2._id.toString(), status: "cancelled", reason: "Đổi ý" });
      expect(cancelRes.status).toBe(200);
      expect(await Order.findById(order2._id)).toMatchObject({
        isPaid: false,
        orderStatus: "cancelled",
      });
    });
  });

  describe("VNPay end-to-end HTTP checkout, IPN & return redirect", () => {
    it("places VNPay order, validates IPN signature, confirms payment, and redirects on vnpay-return", async () => {
      const added = await request(app)
        .post("/api/cart/add")
        .set("Authorization", `Bearer ${token}`)
        .send({ itemId: food2._id.toString(), quantity: 2 }) // 110,000
        .expect(200);

      const placed = await request(app)
        .post("/api/order/place")
        .set("Authorization", `Bearer ${token}`)
        .send({
          cartId: added.body.cartId,
          cartVersion: added.body.cartVersion,
          address: ADDRESS,
          paymentMethod: "VNPAY",
          deliveryMethod: "shipper",
        });

      expect(placed.status).toBe(200);
      expect(placed.body.paymentUrl).toContain("vnp_SecureHash=");
      expect(await Cart.findById(added.body.cartId)).not.toBeNull();

      // Tampered IPN hash -> RspCode 97
      const badIpn = await request(app)
        .get("/api/order/vnpay-ipn")
        .query({
          vnp_TxnRef: placed.body.orderId,
          vnp_Amount: "11000000",
          vnp_ResponseCode: "00",
          vnp_SecureHash: "f".repeat(128),
        });
      expect(badIpn.status).toBe(200);
      expect(badIpn.body.RspCode).toBe("97");
      expect((await Order.findById(placed.body.orderId)).orderStatus).toBe("pending_payment");

      // Valid IPN -> RspCode 00, order paid, cart cleared
      const signedSuccess = signVnpayQuery({
        vnp_TxnRef: placed.body.orderId,
        vnp_Amount: "11000000",
        vnp_ResponseCode: "00",
        vnp_TransactionNo: "77889900",
        vnp_PayDate: "20261015110000",
      });

      const okIpn = await request(app).get("/api/order/vnpay-ipn").query(signedSuccess);
      expect(okIpn.status).toBe(200);
      expect(okIpn.body).toEqual({ RspCode: "00", Message: "Confirm Success" });
      expect(await Order.findById(placed.body.orderId)).toMatchObject({
        isPaid: true,
        orderStatus: "pending",
      });
      expect(await Cart.findById(added.body.cartId)).toBeNull();

      // Valid vnpay-return redirects 302 to frontend /verify?orderId=...&vnpay=success
      const retRes = await request(app).get("/api/order/vnpay-return").query(signedSuccess);
      expect(retRes.status).toBe(302);
      expect(retRes.headers.location).toBe(
        `http://localhost:5173/verify?orderId=${placed.body.orderId}&vnpay=success`
      );
    });

    it("redirects with vnpay=failed, cancels order, and releases voucher quota on failed vnpay-return", async () => {
      const voucher = await makeVoucher(admin._id, "VNPINTFAIL", { value: 10000, totalQuota: 1 });
      const added = await request(app)
        .post("/api/cart/add")
        .set("Authorization", `Bearer ${token}`)
        .send({ itemId: food2._id.toString(), quantity: 1 })
        .expect(200);

      const placed = await request(app)
        .post("/api/order/place")
        .set("Authorization", `Bearer ${token}`)
        .send({
          cartId: added.body.cartId,
          cartVersion: added.body.cartVersion,
          address: ADDRESS,
          paymentMethod: "VNPAY",
          deliveryMethod: "shipper",
          voucherCode: voucher.code,
        })
        .expect(200);

      expect((await Voucher.findById(voucher._id)).usageCount).toBe(1);

      const failedQuery = signVnpayQuery({
        vnp_TxnRef: placed.body.orderId,
        vnp_Amount: String(Math.round(placed.body.totalPrice) * 100),
        vnp_ResponseCode: "24",
      });

      const retRes = await request(app).get("/api/order/vnpay-return").query(failedQuery);
      expect(retRes.status).toBe(302);
      expect(retRes.headers.location).toBe(
        `http://localhost:5173/verify?orderId=${placed.body.orderId}&vnpay=failed`
      );
      expect((await Order.findById(placed.body.orderId)).orderStatus).toBe("cancelled");
      expect((await Voucher.findById(voucher._id)).usageCount).toBe(0);
    });
  });
});
