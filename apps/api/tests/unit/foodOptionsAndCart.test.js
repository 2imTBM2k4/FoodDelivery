import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import { Branch, Cart, Food, Merchant, Restaurant, User } from "../../models/index.cjs";
import {
  buildLineKey,
  computeUnitPrice,
  resolveSelectedOptions,
} from "../../utils/foodOptions.js";
import * as cartService from "../../services/cartService.js";
import * as cartRepository from "../../repositories/cartRepository.js";
import { createFood, createRestaurantOwner, createUser } from "../helpers.js";

describe("foodOptions pure helpers", () => {
  const sampleFood = {
    _id: new mongoose.Types.ObjectId(),
    name: "Trà Sữa Trân Châu",
    price: 35000,
    optionGroups: [
      {
        name: "Size",
        type: "single",
        required: true,
        min: 1,
        max: 1,
        options: [
          { name: "M", priceDelta: 0 },
          { name: "L", priceDelta: 7000 },
        ],
      },
      {
        name: "Đá",
        type: "single",
        required: false,
        min: 0,
        max: 1,
        options: [
          { name: "Ít đá", priceDelta: 0 },
          { name: "Bình thường", priceDelta: 0 },
        ],
      },
      {
        name: "Topping bắt buộc",
        type: "multi",
        required: true,
        min: 0,
        max: 2,
        options: [
          { name: "Trân châu đen", priceDelta: 5000 },
          { name: "Thạch dừa", priceDelta: 4000 },
          { name: "Pudding", priceDelta: 6000 },
        ],
      },
      {
        name: "Ghi chú thêm",
        type: "multi",
        required: false,
        min: 0,
        max: 0,
        options: [
          { name: "Ống hút lớn", priceDelta: 0 },
          { name: "Túi giữ nhiệt", priceDelta: 2000 },
          { name: "Đá riêng", priceDelta: 1000 },
        ],
      },
    ],
  };

  it("normalizes, sorts deterministically, and takes priceDelta strictly from DB", () => {
    const resolved = resolveSelectedOptions(sampleFood, [
      { groupName: "Topping bắt buộc", optionName: "Trân châu đen", priceDelta: -99999 },
      { groupName: "Size", optionName: "L", priceDelta: 0 },
      { groupName: "Ghi chú thêm", optionName: "Túi giữ nhiệt", priceDelta: -5000 },
      { groupName: "Ghi chú thêm", optionName: "Đá riêng" },
    ]);

    expect(resolved).toEqual([
      { groupName: "Ghi chú thêm", optionName: "Đá riêng", priceDelta: 1000 },
      { groupName: "Ghi chú thêm", optionName: "Túi giữ nhiệt", priceDelta: 2000 },
      { groupName: "Size", optionName: "L", priceDelta: 7000 },
      { groupName: "Topping bắt buộc", optionName: "Trân châu đen", priceDelta: 5000 },
    ]);
  });

  it("rejects unknown option group", () => {
    expect(() =>
      resolveSelectedOptions(sampleFood, [
        { groupName: "Size", optionName: "M" },
        { groupName: "Topping bắt buộc", optionName: "Trân châu đen" },
        { groupName: "Nhóm lạ", optionName: "X" },
      ])
    ).toThrow('Unknown option group "Nhóm lạ"');
  });

  it("rejects unknown option name inside a valid group", () => {
    expect(() =>
      resolveSelectedOptions(sampleFood, [
        { groupName: "Size", optionName: "XXL" },
        { groupName: "Topping bắt buộc", optionName: "Trân châu đen" },
      ])
    ).toThrow('"XXL" is not an option in "Size"');
  });

  it("rejects duplicate selection of the same option in a group", () => {
    expect(() =>
      resolveSelectedOptions(sampleFood, [
        { groupName: "Size", optionName: "M" },
        { groupName: "Topping bắt buộc", optionName: "Trân châu đen" },
        { groupName: "Topping bắt buộc", optionName: "Trân châu đen" },
      ])
    ).toThrow('Duplicate selection in "Topping bắt buộc"');
  });

  it("enforces required and single-pick rules on single-choice groups", () => {
    expect(() =>
      resolveSelectedOptions(sampleFood, [
        { groupName: "Topping bắt buộc", optionName: "Trân châu đen" },
      ])
    ).toThrow('"Size" is required');

    expect(() =>
      resolveSelectedOptions(sampleFood, [
        { groupName: "Size", optionName: "M" },
        { groupName: "Size", optionName: "L" },
        { groupName: "Topping bắt buộc", optionName: "Trân châu đen" },
      ])
    ).toThrow('Pick only one option in "Size"');

    // Optional single group ("Đá") allows 0 picks
    const resolved = resolveSelectedOptions(sampleFood, [
      { groupName: "Size", optionName: "M" },
      { groupName: "Topping bắt buộc", optionName: "Trân châu đen" },
    ]);
    expect(resolved.some((opt) => opt.groupName === "Đá")).toBe(false);
  });

  it("enforces min/max rules on multi-choice groups including required min>=1 and max=0 unlimited", () => {
    // required: true with min: 0 enforces at least 1 pick
    expect(() =>
      resolveSelectedOptions(sampleFood, [{ groupName: "Size", optionName: "M" }])
    ).toThrow('Pick at least 1 option(s) in "Topping bắt buộc"');

    // max: 2 rejects 3 picks
    expect(() =>
      resolveSelectedOptions(sampleFood, [
        { groupName: "Size", optionName: "M" },
        { groupName: "Topping bắt buộc", optionName: "Trân châu đen" },
        { groupName: "Topping bắt buộc", optionName: "Thạch dừa" },
        { groupName: "Topping bắt buộc", optionName: "Pudding" },
      ])
    ).toThrow('Pick at most 2 option(s) in "Topping bắt buộc"');

    // explicit min: 2 on optional multi group
    const foodWithMin2 = {
      price: 20000,
      optionGroups: [
        {
          name: "Combo",
          type: "multi",
          required: false,
          min: 2,
          max: 3,
          options: [
            { name: "A", priceDelta: 1000 },
            { name: "B", priceDelta: 2000 },
            { name: "C", priceDelta: 3000 },
          ],
        },
      ],
    };
    expect(() =>
      resolveSelectedOptions(foodWithMin2, [{ groupName: "Combo", optionName: "A" }])
    ).toThrow('Pick at least 2 option(s) in "Combo"');

    // max: 0 allows all 3 options
    const allUnlimited = resolveSelectedOptions(sampleFood, [
      { groupName: "Size", optionName: "M" },
      { groupName: "Topping bắt buộc", optionName: "Trân châu đen" },
      { groupName: "Ghi chú thêm", optionName: "Ống hút lớn" },
      { groupName: "Ghi chú thêm", optionName: "Túi giữ nhiệt" },
      { groupName: "Ghi chú thêm", optionName: "Đá riêng" },
    ]);
    expect(allUnlimited.filter((o) => o.groupName === "Ghi chú thêm")).toHaveLength(3);
  });

  it("builds deterministic 24-char hex line keys sensitive to foodId and options", () => {
    const foodIdA = "507f1f77bcf86cd799439011";
    const foodIdB = "507f1f77bcf86cd799439012";
    const opts1 = [{ groupName: "Size", optionName: "L", priceDelta: 7000 }];
    const opts2 = [{ groupName: "Size", optionName: "M", priceDelta: 0 }];

    const key1 = buildLineKey(foodIdA, opts1);
    const key1Again = buildLineKey(foodIdA, opts1);
    const keyDiffOpt = buildLineKey(foodIdA, opts2);
    const keyDiffFood = buildLineKey(foodIdB, opts1);

    expect(key1).toMatch(/^[a-f0-9]{24}$/);
    expect(key1).toBe(key1Again);
    expect(key1).not.toBe(keyDiffOpt);
    expect(key1).not.toBe(keyDiffFood);
  });

  it("computes unit price as base price plus all option priceDelta values", () => {
    expect(computeUnitPrice({ price: 35000 }, [])).toBe(35000);
    expect(
      computeUnitPrice({ price: 35000 }, [
        { groupName: "Size", optionName: "L", priceDelta: 7000 },
        { groupName: "Topping", optionName: "Trân châu", priceDelta: 5000 },
        { groupName: "Đá", optionName: "Ít đá", priceDelta: 0 },
      ])
    ).toBe(47000);
  });
});

describe("cartService and cartRepository unit tests", () => {
  let user;
  let owner;
  let restaurant1;
  let restaurant2;
  let food1;
  let food2;
  let merchant;
  let otherMerchant;
  let branch1;
  let branch2;
  let branchFood;

  beforeEach(async () => {
    user = await createUser({ email: "unit-cart-user@test.com" });
    const first = await createRestaurantOwner();
    owner = first.owner;
    restaurant1 = first.restaurant;
    const second = await createRestaurantOwner();
    restaurant2 = second.restaurant;

    food1 = await createFood(restaurant1._id, { name: "Phở Bò", price: 50000 });
    food2 = await createFood(restaurant2._id, { name: "Bún Chả", price: 45000 });

    merchant = await Merchant.create({
      name: "Cơm Tấm Cali",
      slug: `com-tam-cali-${Date.now()}`,
      type: "brand",
      status: "active",
      ownerUserId: owner._id,
    });

    otherMerchant = await Merchant.create({
      name: "Thương Hiệu Khác",
      slug: `other-brand-${Date.now()}`,
      type: "brand",
      status: "active",
      ownerUserId: second.owner._id,
    });

    branch1 = await Branch.create({
      merchantId: merchant._id,
      name: "Chi nhánh Quận 1",
      code: "CNQ1",
      address: { text: "10 Nguyễn Huệ, Q1", lat: 10.7769, lng: 106.7009 },
      location: { type: "Point", coordinates: [106.7009, 10.7769] },
      phone: "0901111111",
      status: "active",
      isOpen: true,
    });

    branch2 = await Branch.create({
      merchantId: merchant._id,
      name: "Chi nhánh Quận 3",
      code: "CNQ3",
      address: { text: "20 Võ Văn Tần, Q3", lat: 10.775, lng: 106.689 },
      location: { type: "Point", coordinates: [106.689, 10.775] },
      phone: "0902222222",
      status: "active",
      isOpen: true,
    });

    branchFood = await Food.create({
      merchantId: merchant._id,
      name: "Cơm Sườn Trứng",
      description: "Sườn nướng mật ong",
      price: 55000,
      image: "com-suon.jpg",
      category: "Cơm",
      isAvailable: true,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("getLegacyCart", () => {
    it("returns an empty payload when the user has no carts", async () => {
      const res = await cartService.getLegacyCart(user._id);
      expect(res).toEqual({
        success: true,
        cartId: null,
        items: [],
        subtotal: 0,
        restaurantId: null,
      });
    });

    it("returns the serialized single cart when exactly one cart exists", async () => {
      const added = await cartService.addToCart(user._id, food1._id.toString(), 2);
      const res = await cartService.getLegacyCart(user._id);
      expect(res.success).toBe(true);
      expect(res.cartId).toBe(added.cartId);
      expect(res.subtotal).toBe(100000);
    });

    it("throws 409 when multiple restaurant carts exist", async () => {
      await cartService.addToCart(user._id, food1._id.toString(), 1);
      await cartService.addToCart(user._id, food2._id.toString(), 1);
      await expect(cartService.getLegacyCart(user._id)).rejects.toMatchObject({
        statusCode: 409,
        message: "Multiple carts exist; select a restaurant cart",
      });
    });
  });

  describe("addToCart validation, multi-branch rules & note merging", () => {
    it("rejects passing both branchId and restaurantId", async () => {
      await expect(
        cartService.addToCart(
          user._id,
          food1._id.toString(),
          1,
          [],
          "",
          branch1._id.toString(),
          restaurant1._id.toString()
        )
      ).rejects.toMatchObject({
        statusCode: 400,
        message: "Chỉ được truyền branchId hoặc restaurantId, không được truyền cả hai",
      });
    });

    it("rejects sold-out dishes with 409", async () => {
      food1.isAvailable = false;
      await food1.save();

      await expect(
        cartService.addToCart(user._id, food1._id.toString(), 1)
      ).rejects.toMatchObject({
        statusCode: 409,
        message: "This dish is currently sold out",
      });
    });

    it("throws 404 when food has no restaurantId and neither branchId nor restaurantId is passed", async () => {
      await expect(
        cartService.addToCart(user._id, branchFood._id.toString(), 1)
      ).rejects.toMatchObject({
        statusCode: 404,
        message: "Restaurant not found",
      });
    });

    it("creates and serializes a multi-branch cart with brand and branch metadata", async () => {
      const result = await cartService.addToCart(
        user._id,
        branchFood._id.toString(),
        2,
        [],
        "Ít cơm",
        branch1._id.toString()
      );

      expect(result.success).toBe(true);
      expect(result.branchId).toBe(branch1._id.toString());
      expect(result.merchantId).toBe(merchant._id.toString());
      expect(result.branchName).toBe("Chi nhánh Quận 1");
      expect(result.merchantName).toBe("Cơm Tấm Cali");
      expect(result.branchAddress).toBe("10 Nguyễn Huệ, Q1");
      expect(result.restaurant.name).toBe("Cơm Tấm Cali - Chi nhánh Quận 1");
      expect(result.subtotal).toBe(110000);
    });

    it("rejects non-operational branch or suspended merchant", async () => {
      await expect(
        cartService.addToCart(
          user._id,
          branchFood._id.toString(),
          1,
          [],
          "",
          new mongoose.Types.ObjectId().toString()
        )
      ).rejects.toMatchObject({ statusCode: 404 });

      branch1.status = "locked";
      await branch1.save();
      await expect(
        cartService.addToCart(user._id, branchFood._id.toString(), 1, [], "", branch1._id.toString())
      ).rejects.toMatchObject({ statusCode: 403 });

      branch1.status = "active";
      branch1.isOpen = false;
      await branch1.save();
      await expect(
        cartService.addToCart(user._id, branchFood._id.toString(), 1, [], "", branch1._id.toString())
      ).rejects.toMatchObject({ statusCode: 403 });

      branch1.isOpen = true;
      await branch1.save();
      merchant.status = "suspended";
      await merchant.save();
      await expect(
        cartService.addToCart(user._id, branchFood._id.toString(), 1, [], "", branch1._id.toString())
      ).rejects.toMatchObject({ statusCode: 403 });
    });

    it("rejects food belonging to another merchant or marked unavailable at the branch", async () => {
      const otherBrandFood = await Food.create({
        merchantId: otherMerchant._id,
        name: "Bánh Xèo",
        description: "Khác thương hiệu",
        price: 40000,
        image: "bx.jpg",
        category: "Bánh",
        isAvailable: true,
      });

      await expect(
        cartService.addToCart(
          user._id,
          otherBrandFood._id.toString(),
          1,
          [],
          "",
          branch1._id.toString()
        )
      ).rejects.toMatchObject({
        statusCode: 400,
        message: "Món ăn không thuộc thương hiệu của chi nhánh này",
      });

      branchFood.unavailableBranchIds = [branch1._id];
      await branchFood.save();
      await expect(
        cartService.addToCart(
          user._id,
          branchFood._id.toString(),
          1,
          [],
          "",
          branch1._id.toString()
        )
      ).rejects.toMatchObject({
        statusCode: 409,
        message: "Món ăn này hiện đang tạm hết tại chi nhánh này",
      });
    });

    it("rejects mixing different branches or mixing a branch cart with a legacy restaurant cart", async () => {
      const first = await cartService.addToCart(
        user._id,
        branchFood._id.toString(),
        1,
        [],
        "",
        branch1._id.toString()
      );

      // Another branch while branch1 has items
      await expect(
        cartService.addToCart(user._id, branchFood._id.toString(), 1, [], "", branch2._id.toString())
      ).rejects.toMatchObject({ statusCode: 409 });

      // Legacy restaurant food while branch1 has items
      await expect(
        cartService.addToCart(user._id, food1._id.toString(), 1)
      ).rejects.toMatchObject({ statusCode: 409 });

      // Clear branch cart, add legacy restaurant food, then try adding branch food
      await cartService.clearCart(user._id, first.cartId);
      await cartService.addToCart(user._id, food1._id.toString(), 1);
      await expect(
        cartService.addToCart(user._id, branchFood._id.toString(), 1, [], "", branch1._id.toString())
      ).rejects.toMatchObject({ statusCode: 409 });
    });

    it("merges matching lines and updates note only when a non-empty note is provided", async () => {
      await cartService.addToCart(user._id, food1._id.toString(), 1, [], "Không hành");
      const keptNote = await cartService.addToCart(user._id, food1._id.toString(), 2, [], "");
      expect(keptNote.items).toHaveLength(1);
      expect(keptNote.items[0].quantity).toBe(3);
      expect(keptNote.items[0].note).toBe("Không hành");

      const updatedNote = await cartService.addToCart(
        user._id,
        food1._id.toString(),
        1,
        [],
        "Thêm chanh ớt"
      );
      expect(updatedNote.items[0].quantity).toBe(4);
      expect(updatedNote.items[0].note).toBe("Thêm chanh ớt");
    });
  });

  describe("listCarts, cart deletion on empty, invalid IDs & optimistic concurrency", () => {
    it("filters out carts whose dishes were deleted and handles valid vs invalid addressEntryId", async () => {
      await cartService.addToCart(user._id, food1._id.toString(), 1);
      await cartService.addToCart(user._id, food2._id.toString(), 1);
      await Food.deleteOne({ _id: food2._id });

      user.addressBook.push({
        label: "Công ty",
        recipient: user.name,
        phone: "0909999999",
        address: "1 Lê Duẩn",
        city: "HCM",
        state: "HCM",
        country: "VN",
        lat: 10.7769,
        lng: 106.7009,
        isDefault: true,
      });
      await user.save();

      const validAddrRes = await cartService.listCarts(user._id, user.addressBook[0]._id.toString());
      expect(validAddrRes.cartCount).toBe(1);
      expect(validAddrRes.carts[0].distanceKm).toBe(0);
      expect(validAddrRes.carts[0].etaMin).toBe(10);

      const invalidAddrRes = await cartService.listCarts(user._id, "not-a-valid-id");
      expect(invalidAddrRes.cartCount).toBe(1);
      expect(invalidAddrRes.carts[0].distanceKm).toBeNull();
      expect(invalidAddrRes.carts[0].etaMin).toBeNull();
    });

    it("deletes the Cart document when the last item is removed via updateLine or removeLine", async () => {
      const added1 = await cartService.addToCart(user._id, food1._id.toString(), 2);
      const emptied1 = await cartService.updateLine(
        user._id,
        added1.cartId,
        added1.items[0].lineKey,
        0
      );
      expect(emptied1.success).toBe(true);
      expect(emptied1.items).toEqual([]);
      expect(emptied1.subtotal).toBe(0);
      expect(await Cart.findById(added1.cartId)).toBeNull();

      const added2 = await cartService.addToCart(user._id, food1._id.toString(), 1);
      const emptied2 = await cartService.removeLine(
        user._id,
        added2.cartId,
        added2.items[0].lineKey
      );
      expect(emptied2.items).toEqual([]);
      expect(await Cart.findById(added2.cartId)).toBeNull();
    });

    it("handles invalid ObjectId safely across repository and service", async () => {
      expect(await cartRepository.findByIdForUser("bad-id", user._id)).toBeNull();
      expect(await cartRepository.deleteByIdForUser("bad-id", user._id)).toEqual({
        deletedCount: 0,
      });
      await expect(cartService.getCart(user._id, "bad-id")).rejects.toMatchObject({
        statusCode: 404,
        message: "Cart not found",
      });
      await expect(cartService.clearCart(user._id, "bad-id")).rejects.toMatchObject({
        statusCode: 404,
        message: "Cart not found",
      });
    });

    it("retries mutateItems on VersionError and throws 409 when retries are exhausted", async () => {
      const added = await cartService.addToCart(user._id, food1._id.toString(), 1);
      const lineKey = added.items[0].lineKey;
      const versionErr = Object.assign(new Error("Version conflict"), { name: "VersionError" });

      // Succeeds after 1 transient VersionError
      const originalSave = Cart.prototype.save;
      let calls = 0;
      const saveSpy = vi.spyOn(Cart.prototype, "save").mockImplementation(function (...args) {
        calls += 1;
        if (calls === 1) return Promise.reject(versionErr);
        return originalSave.apply(this, args);
      });

      const retried = await cartRepository.mutateItems(added.cartId, user._id, (items) => {
        const line = items.find((i) => i.lineKey === lineKey);
        line.quantity = 5;
      }, 3);
      expect(calls).toBe(2);
      expect(retried.items[0].quantity).toBe(5);
      saveSpy.mockRestore();

      // Exhausts retries -> throws 409
      const alwaysFailSpy = vi
        .spyOn(Cart.prototype, "save")
        .mockRejectedValue(versionErr);
      try {
        await expect(
          cartRepository.mutateItems(
            added.cartId,
            user._id,
            (items) => {
              items[0].quantity = 6;
            },
            2
          )
        ).rejects.toMatchObject({
          statusCode: 409,
          message: "Giỏ hàng đang được cập nhật đồng thời, vui lòng thử lại",
        });
      } finally {
        alwaysFailSpy.mockRestore();
      }
    });
  });
});
