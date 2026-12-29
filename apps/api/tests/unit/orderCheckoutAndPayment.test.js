import crypto from "crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import {
  Branch,
  Cart,
  Food,
  Merchant,
  Order,
  Voucher,
  VoucherRedemption,
} from "../../models/index.cjs";
import * as cartService from "../../services/cartService.js";
import * as orderService from "../../services/orderService.js";
import { createAddressEntry } from "../../services/addressBookService.js";
import { createAdmin, createFood, createRestaurantOwner, createUser } from "../helpers.js";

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
  "PAYOS_RETURN_URL",
  "PAYOS_CANCEL_URL",
  "VNPAY_TMN_CODE",
  "VNPAY_HASH_SECRET",
  "VNPAY_RETURN_URL",
  "TRACKASIA_KEY",
];

const SAME_POINT_ADDRESS = {
  fullName: "Nguyen Van Unit",
  address: "123 Nguyen Hue, Q1",
  city: "HCM",
  state: "HCM",
  country: "VN",
  zipCode: "70000",
  phone: "0901234567",
  lat: 10.7769,
  lng: 106.7009,
};

const DISTANT_ADDRESS = {
  ...SAME_POINT_ADDRESS,
  lat: 10.79,
  lng: 106.71,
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
  const totalQuota = overrides.totalQuota ?? 10;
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

describe("orderService unit tests — checkout, quote & payment flows", () => {
  let savedEnv;
  let admin;
  let customer;
  let owner;
  let restaurant;
  let food;

  beforeEach(async () => {
    savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
    process.env.PAYOS_CLIENT_ID = "test-payos-client";
    process.env.PAYOS_API_KEY = "test-payos-api-key";
    process.env.PAYOS_CHECKSUM_KEY = "test-payos-checksum";
    delete process.env.PAYOS_RETURN_URL;
    delete process.env.PAYOS_CANCEL_URL;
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
    customer = await createUser({ email: "order-unit-customer@test.com" });
    ({ owner, restaurant } = await createRestaurantOwner());
    food = await createFood(restaurant._id, { name: "Cơm Gà Xối Mỡ", price: 60000 });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    ENV_KEYS.forEach((key) => {
      if (savedEnv[key] === undefined) delete process.env[key];
      else process.env[key] = savedEnv[key];
    });
  });

  describe("orderPaymentDescription", () => {
    it("formats bank description within 25 chars for orderCode, Date overload, and ObjectId fallback", () => {
      const fixedDate = new Date("2026-10-15T09:00:00+07:00");
      const fromOrderCode = orderService.orderPaymentDescription(
        "670ca735e5b38d3886576839",
        "151026-987654321",
        fixedDate
      );
      expect(fromOrderCode).toBe("FoodDeliv DH654321 151026");
      expect(fromOrderCode.length).toBeLessThanOrEqual(25);

      const fromDateSecondArg = orderService.orderPaymentDescription(
        "670ca735e5b38d3886576839",
        fixedDate
      );
      expect(fromDateSecondArg).toBe("FoodDeliv DH576839 151026");

      const fallback = orderService.orderPaymentDescription(
        "670ca735e5b38d3886576839",
        "",
        fixedDate
      );
      expect(fallback).toBe("FoodDeliv DH576839 151026");
    });
  });

  describe("quoteDelivery", () => {
    it("quotes shipper delivery from saved addressEntryId with stacked item + shipping vouchers", async () => {
      process.env.TRACKASIA_KEY = "test-trackasia-key";
      vi.spyOn(global, "fetch").mockResolvedValue({
        ok: true,
        json: async () => ({ distances: [[4000]] }), // 4km -> 20,000 VND
      });

      const savedAddr = await createAddressEntry(customer._id, {
        label: "Nhà riêng",
        phone: "0901234567",
        address: "100 Lê Lợi",
        city: "HCM",
        state: "HCM",
        country: "VN",
        lat: DISTANT_ADDRESS.lat,
        lng: DISTANT_ADDRESS.lng,
      });

      const cart = await cartService.addToCart(customer._id, food._id.toString(), 2); // 120,000
      await makeVoucher(admin._id, "ITEM20K", { appliesTo: "items_subtotal", value: 20000 });
      await makeVoucher(admin._id, "SHIP10K", { appliesTo: "shipping_fee", value: 10000 });

      const quote = await orderService.quoteDelivery(customer, {
        cartId: cart.cartId,
        addressEntryId: savedAddr.data.id,
        deliveryMethod: "shipper",
        voucherCodes: ["ITEM20K", "SHIP10K"],
      });

      expect(quote.distanceType).toBe("road");
      expect(quote.shippingPrice).toBe(20000);
      expect(quote.itemsPrice).toBe(120000);
      expect(quote.discountAmount).toBe(30000);
      expect(quote.totalPrice).toBe(110000);
      expect(quote.vouchers).toHaveLength(2);
      expect(quote.cartVersion).toBe(cart.cartVersion);
    });

    it("rejects unsupported deliveryMethod with 400", async () => {
      const cart = await cartService.addToCart(customer._id, food._id.toString(), 1);

      await expect(
        orderService.quoteDelivery(customer, {
          cartId: cart.cartId,
          address: DISTANT_ADDRESS,
          deliveryMethod: "express_air",
        })
      ).rejects.toMatchObject({ statusCode: 400 });
    });
  });

  describe("placeOrder guards & COD flow", () => {
    it("places a COD shipper order, computes financialSnapshot, and deletes purchased cart", async () => {
      process.env.TRACKASIA_KEY = "test-trackasia-key";
      vi.spyOn(global, "fetch").mockResolvedValue({
        ok: true,
        json: async () => ({ distances: [[4000]] }), // 4km -> 20,000 VND
      });

      const cart = await cartService.addToCart(customer._id, food._id.toString(), 2, [], "Ít mỡ");
      const placed = await orderService.placeOrder(
        customer,
        {
          cartId: cart.cartId,
          cartVersion: cart.cartVersion,
          address: DISTANT_ADDRESS,
          paymentMethod: "COD",
          deliveryMethod: "shipper",
        },
        "127.0.0.1"
      );

      expect(placed.success).toBe(true);
      expect(placed.paymentMethod).toBe("COD");
      expect(placed.totalPrice).toBe(140000);

      const order = await Order.findById(placed.orderId);
      expect(order.orderStatus).toBe("pending");
      expect(order.isPaid).toBe(false);
      expect(order.itemsPrice).toBe(120000);
      expect(order.shippingPrice).toBe(20000);
      expect(order.financialSnapshot).toMatchObject({
        restaurantPayoutAmount: 96000, // 80% of 120,000
        shipperOnlineEarningsAmount: 17000, // 85% of 20,000
        codLiabilityAmount: 123000, // 140,000 - 17,000
      });
      expect(order.cartCleanupCompletedAt).toBeInstanceOf(Date);
      expect(await Cart.findById(cart.cartId)).toBeNull();
    });

    it("rejects unsupported deliveryMethod, stale cartVersion, location mismatch, closed restaurant, and unavailable branch item", async () => {
      const cart = await cartService.addToCart(customer._id, food._id.toString(), 1);

      // Unsupported delivery method
      await expect(
        orderService.placeOrder(
          customer,
          {
            cartId: cart.cartId,
            cartVersion: cart.cartVersion,
            address: SAME_POINT_ADDRESS,
            paymentMethod: "COD",
            deliveryMethod: "express_air",
          },
          "127.0.0.1"
        )
      ).rejects.toMatchObject({ statusCode: 400 });

      // Both branchId and restaurantId
      await expect(
        orderService.placeOrder(
          customer,
          {
            cartId: cart.cartId,
            cartVersion: cart.cartVersion,
            address: SAME_POINT_ADDRESS,
            paymentMethod: "COD",
            deliveryMethod: "shipper",
            branchId: new mongoose.Types.ObjectId().toString(),
            restaurantId: restaurant._id.toString(),
          },
          "127.0.0.1"
        )
      ).rejects.toMatchObject({ statusCode: 400 });

      // Stale cartVersion
      await expect(
        orderService.placeOrder(
          customer,
          {
            cartId: cart.cartId,
            cartVersion: cart.cartVersion + 1,
            address: SAME_POINT_ADDRESS,
            paymentMethod: "COD",
            deliveryMethod: "shipper",
          },
          "127.0.0.1"
        )
      ).rejects.toMatchObject({
        statusCode: 409,
        message: "Cart changed. Please review your order and try again.",
      });

      // Mismatched restaurantId
      await expect(
        orderService.placeOrder(
          customer,
          {
            cartId: cart.cartId,
            cartVersion: cart.cartVersion,
            address: SAME_POINT_ADDRESS,
            paymentMethod: "COD",
            deliveryMethod: "shipper",
            restaurantId: new mongoose.Types.ObjectId().toString(),
          },
          "127.0.0.1"
        )
      ).rejects.toMatchObject({ statusCode: 400 });

      // Closed restaurant
      restaurant.isOpen = false;
      await restaurant.save();
      await expect(
        orderService.placeOrder(
          customer,
          {
            cartId: cart.cartId,
            cartVersion: cart.cartVersion,
            address: SAME_POINT_ADDRESS,
            paymentMethod: "COD",
            deliveryMethod: "shipper",
          },
          "127.0.0.1"
        )
      ).rejects.toMatchObject({ statusCode: 409 });

      // Unavailable dish at branch before checkout
      await cartService.clearCart(customer._id, cart.cartId);
      const merchant = await Merchant.create({
        name: "Brand Unit",
        slug: `brand-unit-${Date.now()}`,
        type: "brand",
        status: "active",
        ownerUserId: owner._id,
      });
      const branch = await Branch.create({
        merchantId: merchant._id,
        name: "CN Test",
        code: "CNT",
        address: { text: "10 Test", lat: 10.7769, lng: 106.7009 },
        location: { type: "Point", coordinates: [106.7009, 10.7769] },
        phone: "0901234567",
        status: "active",
        isOpen: true,
      });
      const branchFood = await Food.create({
        merchantId: merchant._id,
        name: "Món Hết Ở CN",
        description: "Test",
        price: 45000,
        image: "x.jpg",
        category: "Test",
        isAvailable: true,
      });
      const branchCart = await cartService.addToCart(
        customer._id,
        branchFood._id.toString(),
        1,
        [],
        "",
        branch._id.toString()
      );
      branchFood.unavailableBranchIds = [branch._id];
      await branchFood.save();

      await expect(
        orderService.placeOrder(
          customer,
          {
            cartId: branchCart.cartId,
            cartVersion: branchCart.cartVersion,
            address: SAME_POINT_ADDRESS,
            paymentMethod: "COD",
            deliveryMethod: "shipper",
          },
          "127.0.0.1"
        )
      ).rejects.toMatchObject({ statusCode: 409 });
    });
  });

  describe("PayOS checkout, rollback & retryPayosPayment", () => {
    it("creates a pending_payment PayOS order, preserves cart until paid, and passes returnUrl with orderId", async () => {
      const cart = await cartService.addToCart(customer._id, food._id.toString(), 2);
      const placed = await orderService.placeOrder(
        customer,
        {
          cartId: cart.cartId,
          cartVersion: cart.cartVersion,
          address: SAME_POINT_ADDRESS,
          paymentMethod: "PAYOS",
          deliveryMethod: "shipper",
        },
        "127.0.0.1"
      );

      expect(placed.success).toBe(true);
      expect(placed.checkoutUrl).toMatch(/^https:\/\/pay\.payos\.vn\/web\//);
      expect(placed.paymentUrl).toBe(placed.checkoutUrl);

      const order = await Order.findById(placed.orderId);
      expect(order.orderStatus).toBe("pending_payment");
      expect(order.isPaid).toBe(false);
      expect(order.payosOrderCode).toBeTypeOf("number");
      expect(order.payosPaymentLinkId).toBe(`link-${order.payosOrderCode}`);

      // Cart must NOT be cleared before payment is confirmed
      expect(await Cart.findById(cart.cartId)).not.toBeNull();

      // Verify returnUrl & cancelUrl carry orderId
      const createArg = gateway.create.mock.calls[0][0];
      expect(createArg.returnUrl).toContain(`orderId=${placed.orderId}`);
      expect(createArg.cancelUrl).toContain(`orderId=${placed.orderId}`);
    });

    it("fails with 503 when PayOS credentials are missing or return URL is invalid", async () => {
      const cart = await cartService.addToCart(customer._id, food._id.toString(), 1);
      delete process.env.PAYOS_CLIENT_ID;

      await expect(
        orderService.placeOrder(
          customer,
          {
            cartId: cart.cartId,
            cartVersion: cart.cartVersion,
            address: SAME_POINT_ADDRESS,
            paymentMethod: "PAYOS",
            deliveryMethod: "shipper",
          },
          "127.0.0.1"
        )
      ).rejects.toMatchObject({ statusCode: 503 });

      process.env.PAYOS_CLIENT_ID = "test-payos-client";
      process.env.PAYOS_RETURN_URL = "not-a-valid-url";
      await expect(
        orderService.placeOrder(
          customer,
          {
            cartId: cart.cartId,
            cartVersion: cart.cartVersion,
            address: SAME_POINT_ADDRESS,
            paymentMethod: "PAYOS",
            deliveryMethod: "shipper",
          },
          "127.0.0.1"
        )
      ).rejects.toMatchObject({ statusCode: 503 });
      expect(await Cart.findById(cart.cartId)).not.toBeNull();
    });

    it("deletes order, releases reserved voucher, and keeps cart when PayOS link creation fails", async () => {
      const voucher = await makeVoucher(admin._id, "PAYOSFAIL", { value: 10000, totalQuota: 1 });
      const cart = await cartService.addToCart(customer._id, food._id.toString(), 1);
      gateway.create.mockRejectedValueOnce(new Error("PayOS upstream timeout"));

      await expect(
        orderService.placeOrder(
          customer,
          {
            cartId: cart.cartId,
            cartVersion: cart.cartVersion,
            address: SAME_POINT_ADDRESS,
            paymentMethod: "PAYOS",
            deliveryMethod: "shipper",
            voucherCode: voucher.code,
          },
          "127.0.0.1"
        )
      ).rejects.toMatchObject({ statusCode: 502 });

      expect(await Order.countDocuments({ user: customer._id })).toBe(0);
      expect(await Cart.findById(cart.cartId)).not.toBeNull();
      expect((await Voucher.findById(voucher._id)).usageCount).toBe(0);
      expect(
        await VoucherRedemption.countDocuments({
          voucher: voucher._id,
          status: "released",
          releaseReason: "payment_link_creation_failed",
        })
      ).toBe(1);
    });

    it("restores previous PayOS link fields when retryPayosPayment fails and skips verifyOrder while retrying", async () => {
      const cart = await cartService.addToCart(customer._id, food._id.toString(), 1);
      const placed = await orderService.placeOrder(
        customer,
        {
          cartId: cart.cartId,
          cartVersion: cart.cartVersion,
          address: SAME_POINT_ADDRESS,
          paymentMethod: "PAYOS",
          deliveryMethod: "shipper",
        },
        "127.0.0.1"
      );

      const original = await Order.findById(placed.orderId);
      const origOrderCode = original.payosOrderCode;
      const origLinkId = original.payosPaymentLinkId;

      gateway.create.mockRejectedValueOnce(new Error("Gateway 500"));
      await expect(orderService.retryPayosPayment(customer, placed.orderId)).rejects.toMatchObject({
        statusCode: 502,
      });

      const restored = await Order.findById(placed.orderId);
      expect(restored.payosOrderCode).toBe(origOrderCode);
      expect(restored.payosPaymentLinkId).toBe(origLinkId);

      // While sentinel __retrying__ is active, verifyOrder returns PAYMENT_PENDING without calling PayOS
      await Order.updateOne({ _id: placed.orderId }, { $set: { payosPaymentLinkId: "__retrying__" } });
      const verifyRes = await orderService.verifyOrder(customer, placed.orderId);
      expect(verifyRes).toEqual({
        success: false,
        message: "Payment has not been confirmed",
        code: "PAYMENT_PENDING",
      });
      expect(gateway.get).not.toHaveBeenCalled();
    });
  });

  describe("VNPay checkout, handleVnpayIpn & handleVnpayReturn", () => {
    it("fails with 503 before touching cart when VNPay config is missing", async () => {
      const cart = await cartService.addToCart(customer._id, food._id.toString(), 1);
      delete process.env.VNPAY_HASH_SECRET;

      await expect(
        orderService.placeOrder(
          customer,
          {
            cartId: cart.cartId,
            cartVersion: cart.cartVersion,
            address: SAME_POINT_ADDRESS,
            paymentMethod: "VNPAY",
            deliveryMethod: "shipper",
          },
          "127.0.0.1"
        )
      ).rejects.toMatchObject({ statusCode: 503 });

      expect(await Order.countDocuments({ user: customer._id })).toBe(0);
      expect(await Cart.findById(cart.cartId)).not.toBeNull();
    });

    it("generates signed VNPay payment URL and handles IPN signature/amount/idempotency", async () => {
      const cart = await cartService.addToCart(customer._id, food._id.toString(), 2);

      const placed = await orderService.placeOrder(
        customer,
        {
          cartId: cart.cartId,
          cartVersion: cart.cartVersion,
          address: SAME_POINT_ADDRESS,
          paymentMethod: "VNPAY",
          deliveryMethod: "shipper",
        },
        "::ffff:127.0.0.1"
      );

      expect(placed.success).toBe(true);
      const url = new URL(placed.paymentUrl);
      expect(url.searchParams.get("vnp_TxnRef")).toBe(String(placed.orderId));
      expect(url.searchParams.get("vnp_Amount")).toBe(String(Math.round(placed.totalPrice) * 100));
      expect(url.searchParams.get("vnp_SecureHash")).toMatch(/^[a-f0-9]{128}$/);
      expect(await Cart.findById(cart.cartId)).not.toBeNull();

      // 1. Invalid signature -> 97
      const badSig = await orderService.handleVnpayIpn({
        vnp_TxnRef: String(placed.orderId),
        vnp_Amount: String(Math.round(placed.totalPrice) * 100),
        vnp_ResponseCode: "00",
        vnp_SecureHash: "0".repeat(128),
      });
      expect(badSig).toMatchObject({ RspCode: "97" });

      // 2. Non-existent order -> 01
      const missingOrder = await orderService.handleVnpayIpn(
        signVnpayQuery({
          vnp_TxnRef: new mongoose.Types.ObjectId().toString(),
          vnp_Amount: "12000000",
          vnp_ResponseCode: "00",
        })
      );
      expect(missingOrder).toMatchObject({ RspCode: "01" });

      // 3. Mismatched amount -> 04
      const wrongAmt = await orderService.handleVnpayIpn(
        signVnpayQuery({
          vnp_TxnRef: String(placed.orderId),
          vnp_Amount: "100",
          vnp_ResponseCode: "00",
        })
      );
      expect(wrongAmt).toMatchObject({ RspCode: "04" });

      // 4. Valid IPN success -> 00, marks paid, cleans up cart
      const validQuery = signVnpayQuery({
        vnp_TxnRef: String(placed.orderId),
        vnp_Amount: String(Math.round(placed.totalPrice) * 100),
        vnp_ResponseCode: "00",
        vnp_TransactionNo: "14567890",
        vnp_PayDate: "20261015091500",
      });
      const ok = await orderService.handleVnpayIpn(validQuery);
      expect(ok).toMatchObject({ RspCode: "00", newlyPaid: true, paid: true });

      const paidOrder = await Order.findById(placed.orderId);
      expect(paidOrder.isPaid).toBe(true);
      expect(paidOrder.orderStatus).toBe("pending");
      expect(paidOrder.vnpTransactionNo).toBe("14567890");
      expect(await Cart.findById(cart.cartId)).toBeNull();

      // 5. Duplicate IPN with same transactionNo -> 00 idempotent
      const dupSame = await orderService.handleVnpayIpn(validQuery);
      expect(dupSame).toMatchObject({ RspCode: "00", newlyPaid: false });

      // 6. Duplicate IPN with different transactionNo -> 02 already confirmed
      const dupDiff = await orderService.handleVnpayIpn(
        signVnpayQuery({
          vnp_TxnRef: String(placed.orderId),
          vnp_Amount: String(Math.round(placed.totalPrice) * 100),
          vnp_ResponseCode: "00",
          vnp_TransactionNo: "99999999",
          vnp_PayDate: "20261015091600",
        })
      );
      expect(dupDiff).toMatchObject({ RspCode: "02" });
    });

    it("cancels unpaid VNPay order and releases voucher on failed vnpay return response", async () => {
      const voucher = await makeVoucher(admin._id, "VNPFAIL", { value: 10000, totalQuota: 1 });
      const cart = await cartService.addToCart(customer._id, food._id.toString(), 1);
      const placed = await orderService.placeOrder(
        customer,
        {
          cartId: cart.cartId,
          cartVersion: cart.cartVersion,
          address: SAME_POINT_ADDRESS,
          paymentMethod: "VNPAY",
          deliveryMethod: "shipper",
          voucherCode: voucher.code,
        },
        "127.0.0.1"
      );

      expect((await Voucher.findById(voucher._id)).usageCount).toBe(1);

      const failedReturn = await orderService.handleVnpayReturn(
        signVnpayQuery({
          vnp_TxnRef: String(placed.orderId),
          vnp_Amount: String(Math.round(placed.totalPrice) * 100),
          vnp_ResponseCode: "24", // customer cancelled at VNPay
        })
      );

      expect(failedReturn.paid).toBe(false);
      expect((await Order.findById(placed.orderId)).orderStatus).toBe("cancelled");
      expect((await Voucher.findById(voucher._id)).usageCount).toBe(0);
      expect(
        await VoucherRedemption.countDocuments({
          order: placed.orderId,
          status: "released",
          releaseReason: "vnpay_payment_failed",
        })
      ).toBe(1);
    });
  });

  describe("cleanupPurchasedCart", () => {
    it("deletes cart when version matches and subtracts only purchased quantities when cart mutated mid-payment", async () => {
      // Case 1: unchanged cartVersion -> full deletion & idempotent repeat
      const cart1 = await cartService.addToCart(customer._id, food._id.toString(), 2);
      const order1 = await Order.create({
        user: customer._id,
        restaurantId: restaurant._id,
        orderItems: [{ product: food._id, name: food.name, quantity: 2, price: food.price }],
        shippingAddress: SAME_POINT_ADDRESS,
        paymentMethod: "PAYOS",
        deliveryMethod: "shipper",
        totalPrice: 120000,
        sourceCartId: cart1.cartId,
        sourceCartVersion: cart1.cartVersion,
        sourceCartItems: [{ lineKey: cart1.items[0].lineKey, quantity: 2 }],
      });

      expect(await orderService.cleanupPurchasedCart(order1)).toBe(true);
      expect(await Cart.findById(cart1.cartId)).toBeNull();
      expect(await orderService.cleanupPurchasedCart(order1)).toBe(false);

      // Case 2: user added more quantity after starting checkout -> keep extra quantity
      const cart2 = await cartService.addToCart(customer._id, food._id.toString(), 2);
      const lineKey = cart2.items[0].lineKey;
      await cartService.updateLine(customer._id, cart2.cartId, lineKey, 5);

      const order2 = await Order.create({
        user: customer._id,
        restaurantId: restaurant._id,
        orderItems: [{ product: food._id, name: food.name, quantity: 2, price: food.price }],
        shippingAddress: SAME_POINT_ADDRESS,
        paymentMethod: "PAYOS",
        deliveryMethod: "shipper",
        totalPrice: 120000,
        sourceCartId: cart2.cartId,
        sourceCartVersion: cart2.cartVersion,
        sourceCartItems: [{ lineKey, quantity: 2 }],
      });

      expect(await orderService.cleanupPurchasedCart(order2)).toBe(true);
      const remaining = await Cart.findById(cart2.cartId);
      expect(remaining.items[0].quantity).toBe(3);
    });
  });
});
