import mongoose from "mongoose";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import app from "../../app.js";

vi.mock("../../utils/distance.js", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    getRoadDistanceKm: vi.fn(async () => 2.5),
  };
});
import {
  AuditLog,
  Branch,
  Cart,
  Food,
  Merchant,
  Order,
  Restaurant,
  User,
} from "../../models/index.cjs";
import { createAdmin, createUser, generateToken } from "../helpers.js";

describe("Multi-Branch Full Business Flows", () => {
  let admin, adminToken;

  beforeEach(async () => {
    admin = await createAdmin();
    adminToken = generateToken(admin._id);

    await Branch.createIndexes();
    await Merchant.createIndexes();
  });

  describe("Flow 1: Hộ kinh doanh đăng ký → bán hàng → xử lý đơn", () => {
    it("completes full lifecycle from merchant registration to shipper order processing and audit logging", async () => {
      // 1. User X đăng ký tài khoản (role: user)
      const userX = await createUser({
        name: "Nguyễn Văn X",
        email: `merchant-x-${Date.now()}@test.com`,
        role: "user",
      });
      const tokenX = generateToken(userX._id);

      // 2. User X gọi POST /api/merchant/register
      const regRes = await request(app)
        .post("/api/merchant/register")
        .set("Authorization", `Bearer ${tokenX}`)
        .send({
          name: "Tiệm Cơm Tấm X",
          address: {
            text: "123 Lê Duẩn, Q1",
            lat: 10.776,
            lng: 106.700,
          },
          phone: "0911223344",
        });

      expect(regRes.status).toBe(201);
      const merchant = regRes.body.data.merchant;
      const branchMain = regRes.body.data.branch;
      expect(merchant.type).toBe("individual");
      expect(merchant.status).toBe("pending");
      expect(branchMain.code).toBe("MAIN");
      expect(branchMain.status).toBe("pending");

      // 3. Admin approve → merchant active, branch MAIN active
      const approveRes = await request(app)
        .post(`/api/merchant/${merchant._id}/approve`)
        .set("Authorization", `Bearer ${adminToken}`);
      expect(approveRes.status).toBe(200);

      const approvedMerchant = await Merchant.findById(merchant._id);
      const approvedBranch = await Branch.findById(branchMain._id);
      expect(approvedMerchant.status).toBe("active");
      expect(approvedBranch.status).toBe("active");

      // 3.5 Owner mở cửa chi nhánh MAIN
      await request(app)
        .patch(`/api/branch/${branchMain._id}/open-state`)
        .set("Authorization", `Bearer ${tokenX}`)
        .send({ isOpen: true });

      // 4. User X add food với merchantId của mình
      const food = await Food.create({
        merchantId: approvedMerchant._id,
        name: "Cơm Sườn Nướng X",
        description: "Sườn mềm thơm ngon",
        price: 45000,
        category: "Cơm",
        image: "https://example.com/suon.jpg",
      });

      // 5. Customer Y add food vào cart với branchId = branch MAIN
      const customerY = await createUser({
        name: "Trần Thị Y",
        email: `customer-y-${Date.now()}@test.com`,
        role: "user",
      });
      const tokenY = generateToken(customerY._id);

      const cartRes = await request(app)
        .post("/api/cart/add")
        .set("Authorization", `Bearer ${tokenY}`)
        .send({
          itemId: food._id.toString(),
          quantity: 2,
          branchId: approvedBranch._id.toString(),
        });
      expect(cartRes.status).toBe(200);
      expect(cartRes.body.branchId).toBe(approvedBranch._id.toString());
      expect(cartRes.body.merchantId).toBe(approvedMerchant._id.toString());

      // 6. Customer Y place order với branchId (Shipper delivery)
      const placeRes = await request(app)
        .post("/api/order/place")
        .set("Authorization", `Bearer ${tokenY}`)
        .send({
          cartId: cartRes.body.cartId,
          cartVersion: cartRes.body.cartVersion,
          branchId: approvedBranch._id.toString(),
          paymentMethod: "COD",
          deliveryMethod: "shipper",
          address: {
            fullName: "Trần Thị Y",
            phone: "0988776655",
            address: "50 Hai Bà Trưng, Q1",
            city: "TP HCM",
            state: "TP HCM",
            country: "Vietnam",
            lat: 10.778,
            lng: 106.702,
          },
        });
      expect(placeRes.status).toBe(200);
      const orderId = placeRes.body.orderId;

      // Giả lập shipper đã nhận đơn để nhà hàng chuẩn bị món
      await Order.findByIdAndUpdate(orderId, {
        shipperAssignmentStatus: "accepted",
      });

      // 7. Merchant accept order → status='preparing'
      const prepRes = await request(app)
        .post("/api/order/status")
        .set("Authorization", `Bearer ${tokenX}`)
        .send({
          orderId,
          status: "preparing",
        });
      expect(prepRes.status).toBe(200);

      // 8. Verify: order.branchId = branch MAIN, order.merchantId = merchant, orderStatus = preparing
      const finalOrder = await Order.findById(orderId);
      expect(finalOrder.branchId.toString()).toBe(approvedBranch._id.toString());
      expect(finalOrder.merchantId.toString()).toBe(approvedMerchant._id.toString());
      expect(finalOrder.orderStatus).toBe("preparing");
      expect(finalOrder.deliveryMethod).toBe("shipper");

      // 9. Audit log có merchantId + branchId
      const auditEntry = await AuditLog.findOne({
        targetType: "order",
        targetId: finalOrder._id,
        action: "order.place",
      });
      expect(auditEntry).toBeDefined();
      expect(auditEntry.merchantId.toString()).toBe(approvedMerchant._id.toString());
      expect(auditEntry.branchId.toString()).toBe(approvedBranch._id.toString());
    });
  });

  describe("Flow 2: Thêm/xóa branch → type chuyển đổi", () => {
    it("switches type individual ↔ brand and prevents deleting the last branch", async () => {
      // 1. Merchant type='individual', branchCount=1
      const owner = await createUser({ role: "merchant_owner" });
      const ownerToken = generateToken(owner._id);

      const merchant = await Merchant.create({
        name: "Bánh Mì Huỳnh Hoa",
        slug: `banh-mi-hh-${Date.now()}`,
        ownerUserId: owner._id,
        status: "active",
        type: "individual",
        branchCount: 1,
      });

      const branch1 = await Branch.create({
        merchantId: merchant._id,
        name: "Chi nhánh chính",
        code: "MAIN",
        status: "active",
      });

      // 2. Owner tạo branch thứ 2
      const createRes = await request(app)
        .post("/api/branch")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({
          merchantId: merchant._id.toString(),
          name: "Chi nhánh 2",
          code: "CN2",
          address: "20 Pasteur, Q1",
        });
      expect(createRes.status).toBe(201);
      const branch2Id = createRes.body.data._id;

      // 3. Verify merchant.type === 'brand' và branchCount=2
      let reloadedMerchant = await Merchant.findById(merchant._id);
      expect(reloadedMerchant.branchCount).toBe(2);
      expect(reloadedMerchant.type).toBe("brand");

      // 4. Owner xóa branch thứ 2
      const deleteRes = await request(app)
        .delete(`/api/branch/${branch2Id}`)
        .set("Authorization", `Bearer ${ownerToken}`);
      expect(deleteRes.status).toBe(200);

      // 5. Verify merchant.type === 'individual' và branchCount=1
      reloadedMerchant = await Merchant.findById(merchant._id);
      expect(reloadedMerchant.branchCount).toBe(1);
      expect(reloadedMerchant.type).toBe("individual");

      // 6. Owner cố xóa branch cuối → 400 AppError
      const deleteLastRes = await request(app)
        .delete(`/api/branch/${branch1._id}`)
        .set("Authorization", `Bearer ${ownerToken}`);
      expect(deleteLastRes.status).toBe(400);
      expect(deleteLastRes.body.message).toContain("Không thể xóa chi nhánh duy nhất");
    });
  });

  describe("Flow 3: branch_manager permission", () => {
    it("strictly isolates branch_manager permissions from other branches and merchant-wide actions", async () => {
      // 1. Merchant brand có 2 branch: A và B
      const owner = await createUser({ role: "merchant_owner" });
      const ownerToken = generateToken(owner._id);

      const managerM = await createUser({
        name: "Manager M",
        role: "branch_manager",
      });
      const managerToken = generateToken(managerM._id);

      const merchant = await Merchant.create({
        name: "Highlands Brand",
        slug: `highlands-brand-${Date.now()}`,
        ownerUserId: owner._id,
        status: "active",
        type: "brand",
        branchCount: 2,
      });

      const branchA = await Branch.create({
        merchantId: merchant._id,
        name: "Chi nhánh A",
        code: "CNA",
        status: "active",
        managerUserIds: [],
      });

      const branchB = await Branch.create({
        merchantId: merchant._id,
        name: "Chi nhánh B",
        code: "CNB",
        status: "active",
        managerUserIds: [],
      });

      // 2. Owner gán User M làm manager của branch A
      const assignRes = await request(app)
        .post(`/api/branch/${branchA._id}/managers`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ userIds: [managerM._id.toString()] });
      expect(assignRes.status).toBe(200);

      // Tạo 1 order ở A và 1 order ở B
      const customer = await createUser({ role: "user" });
      const orderA = await Order.create({
        user: customer._id,
        merchantId: merchant._id,
        branchId: branchA._id,
        totalPrice: 50000,
        paymentMethod: "COD",
        deliveryMethod: "shipper",
        orderStatus: "pending",
        shippingAddress: { fullName: "A", address: "B", city: "C", state: "D", country: "E", phone: "1" },
      });

      const orderB = await Order.create({
        user: customer._id,
        merchantId: merchant._id,
        branchId: branchB._id,
        totalPrice: 50000,
        paymentMethod: "COD",
        deliveryMethod: "shipper",
        orderStatus: "pending",
        shippingAddress: { fullName: "A", address: "B", city: "C", state: "D", country: "E", phone: "1" },
      });

      // 3. User M login:
      // - GET /api/order/list → chỉ thấy order của branch A
      const listRes = await request(app)
        .get("/api/order/list")
        .set("Authorization", `Bearer ${managerToken}`);
      expect(listRes.status).toBe(200);
      const listIds = listRes.body.data.map((o) => o._id.toString());
      expect(listIds).toContain(orderA._id.toString());
      expect(listIds).not.toContain(orderB._id.toString());

      // - GET /api/order/list?branchId=B → 403
      const listBRes = await request(app)
        .get("/api/order/list")
        .set("Authorization", `Bearer ${managerToken}`)
        .query({ branchId: branchB._id.toString() });
      expect(listBRes.status).toBe(403);

      // - PUT /api/branch/B → 403
      const updateBRes = await request(app)
        .put(`/api/branch/${branchB._id}`)
        .set("Authorization", `Bearer ${managerToken}`)
        .send({ phone: "0999999999" });
      expect(updateBRes.status).toBe(403);

      // - PUT /api/branch/A → OK
      const updateARes = await request(app)
        .put(`/api/branch/${branchA._id}`)
        .set("Authorization", `Bearer ${managerToken}`)
        .send({ phone: "0988888888" });
      expect(updateARes.status).toBe(200);
      expect(updateARes.body.data.phone).toBe("0988888888");

      // - GET /api/audit?merchantId=... → 403 (không thấy toàn brand)
      const auditRes = await request(app)
        .get("/api/audit")
        .set("Authorization", `Bearer ${managerToken}`)
        .query({ merchantId: merchant._id.toString() });
      expect(auditRes.status).toBe(403);
    });
  });

  describe("Flow 4: Cart cross-branch", () => {
    it("enforces single-branch cart and allows switching branch after clear cart", async () => {
      const owner = await createUser({ role: "merchant_owner" });
      const merchant = await Merchant.create({
        name: "Trà Sữa Koi",
        slug: `tra-sua-koi-${Date.now()}`,
        ownerUserId: owner._id,
        status: "active",
      });

      const branchA = await Branch.create({
        merchantId: merchant._id,
        name: "Branch A",
        code: "CNA",
        status: "active",
        isOpen: true,
      });

      const branchB = await Branch.create({
        merchantId: merchant._id,
        name: "Branch B",
        code: "CNB",
        status: "active",
        isOpen: true,
      });

      const food = await Food.create({
        merchantId: merchant._id,
        name: "Trà sữa trân châu",
        description: "Trà sữa đậm vị",
        price: 35000,
        category: "Trà sữa",
        image: "https://example.com/tra-sua.jpg",
      });

      const customer = await createUser({ role: "user" });
      const token = generateToken(customer._id);

      // 1. Customer add food từ branch A → cart OK, cart.branchId = A
      const addARes = await request(app)
        .post("/api/cart/add")
        .set("Authorization", `Bearer ${token}`)
        .send({
          itemId: food._id.toString(),
          quantity: 1,
          branchId: branchA._id.toString(),
        });
      expect(addARes.status).toBe(200);
      expect(addARes.body.branchId).toBe(branchA._id.toString());
      const cartId = addARes.body.cartId;

      // 2. Customer add food từ branch B → 409
      const addBRes = await request(app)
        .post("/api/cart/add")
        .set("Authorization", `Bearer ${token}`)
        .send({
          itemId: food._id.toString(),
          quantity: 1,
          branchId: branchB._id.toString(),
        });
      expect(addBRes.status).toBe(409);
      expect(addBRes.body.message).toContain("Giỏ hàng chỉ chứa món từ 1 chi nhánh");

      // 3. Customer clear cart → add food từ branch B → OK
      const clearRes = await request(app)
        .delete(`/api/cart/${cartId}`)
        .set("Authorization", `Bearer ${token}`);
      expect(clearRes.status).toBe(200);

      const addBRetryRes = await request(app)
        .post("/api/cart/add")
        .set("Authorization", `Bearer ${token}`)
        .send({
          itemId: food._id.toString(),
          quantity: 2,
          branchId: branchB._id.toString(),
        });
      expect(addBRetryRes.status).toBe(200);
      expect(addBRetryRes.body.branchId).toBe(branchB._id.toString());
    });
  });

  describe("Flow 5: Multi-branch nearby", () => {
    it("groups branches by merchant, selects nearest, lists otherBranches, and filters suspended/out-of-range", async () => {
      // Customer location: [106.700, 10.770]
      const owner1 = await createUser({ role: "merchant_owner" });
      const activeBrand = await Merchant.create({
        name: "Brand Chuỗi 3 Chi Nhánh",
        slug: `brand-3-branches-${Date.now()}`,
        ownerUserId: owner1._id,
        status: "active",
        type: "brand",
        branchCount: 3,
      });

      // Branch X: gần customer (~150m)
      const branchX = await Branch.create({
        merchantId: activeBrand._id,
        name: "Chi nhánh X (Gần)",
        code: "X",
        isOpen: true,
        status: "active",
        location: { type: "Point", coordinates: [106.7012, 10.770] },
      });

      // Branch Y: trung bình (~2km)
      const branchY = await Branch.create({
        merchantId: activeBrand._id,
        name: "Chi nhánh Y (Trung bình)",
        code: "Y",
        isOpen: true,
        status: "active",
        location: { type: "Point", coordinates: [106.718, 10.770] },
      });

      // Branch Z: xa (~35km, nhưng trong MAX 50km)
      const branchZ = await Branch.create({
        merchantId: activeBrand._id,
        name: "Chi nhánh Z (Xa)",
        code: "Z",
        isOpen: true,
        status: "active",
        location: { type: "Point", coordinates: [106.900, 10.770] },
      });

      // Branch Out: quá xa (> 60km, ngoài max radius)
      await Branch.create({
        merchantId: activeBrand._id,
        name: "Chi nhánh Quá Xa",
        code: "OUT",
        isOpen: true,
        status: "active",
        location: { type: "Point", coordinates: [107.500, 10.770] },
      });

      // Merchant Suspended
      const owner2 = await createUser({ role: "merchant_owner" });
      const suspendedBrand = await Merchant.create({
        name: "Brand Đình Chỉ",
        slug: `brand-suspended-${Date.now()}`,
        ownerUserId: owner2._id,
        status: "suspended",
        type: "individual",
      });

      await Branch.create({
        merchantId: suspendedBrand._id,
        name: "Chi nhánh của brand đình chỉ",
        code: "MAIN",
        isOpen: true,
        status: "active",
        location: { type: "Point", coordinates: [106.702, 10.770] },
      });

      // Query with radius = 15km
      const res15 = await request(app)
        .get("/api/branch/nearby")
        .query({ lat: 10.770, lng: 106.700, radius: 15 });

      expect(res15.status).toBe(200);
      expect(res15.body.success).toBe(true);
      expect(res15.body.data).toHaveLength(1);

      const brandEntry = res15.body.data[0];
      expect(brandEntry.merchant._id.toString()).toBe(activeBrand._id.toString());
      expect(brandEntry.nearestBranch._id.toString()).toBe(branchX._id.toString());
      expect(brandEntry.otherBranches).toHaveLength(1);
      expect(brandEntry.otherBranches[0]._id.toString()).toBe(branchY._id.toString());
      // Branch Z is >15km away, so excluded with radius=15km

      // Query with radius = 45km -> Branch Z included in otherBranches
      const res45 = await request(app)
        .get("/api/branch/nearby")
        .query({ lat: 10.770, lng: 106.700, radius: 45 });

      expect(res45.status).toBe(200);
      const brandEntry45 = res45.body.data[0];
      expect(brandEntry45.otherBranches).toHaveLength(2);
      const otherCodes = brandEntry45.otherBranches.map((b) => b.code);
      expect(otherCodes).toContain("Y");
      expect(otherCodes).toContain("Z");

      // Suspended brand branch is completely absent
      const suspendedEntry = res45.body.data.find(
        (b) => b.merchant._id.toString() === suspendedBrand._id.toString()
      );
      expect(suspendedEntry).toBeUndefined();
    });
  });

  describe("Flow 6: Cart legacy → branch transition", () => {
    it("returns 409 conflict when adding with branchId while possessing legacy cart with items, and succeeds after cart is cleared", async () => {
      const owner = await createUser({ role: "merchant_owner" });
      const merchant = await Merchant.create({
        name: "Phở Legacy Chuyển Đổi",
        slug: `pho-legacy-trans-${Date.now()}`,
        ownerUserId: owner._id,
        status: "active",
      });

      const branch = await Branch.create({
        merchantId: merchant._id,
        name: "Chi nhánh chính",
        code: "MAIN",
        status: "active",
        isOpen: true,
      });

      const food = await Food.create({
        merchantId: merchant._id,
        name: "Phở Bò",
        description: "Phở bò thơm ngon",
        price: 50000,
        category: "Phở",
        image: "https://example.com/pho.jpg",
      });

      const customer = await createUser({ role: "user" });
      const token = generateToken(customer._id);

      const oldRestaurant = await Restaurant.create({
        name: "Nhà hàng cũ",
        owner: owner._id,
        address: "Cũ",
        phone: "0123456789",
        email: "old@test.com",
      });

      // 1. User có cart legacy (restaurantId set, branchId null) có món
      const legacyCart = await Cart.create({
        userId: customer._id,
        restaurantId: oldRestaurant._id,
        items: [
          {
            lineKey: "legacy-line-1",
            foodId: food._id,
            quantity: 1,
            selectedOptions: [],
          },
        ],
      });

      // 2. Add food với branchId mới
      const addRes = await request(app)
        .post("/api/cart/add")
        .set("Authorization", `Bearer ${token}`)
        .send({
          itemId: food._id.toString(),
          quantity: 1,
          branchId: branch._id.toString(),
        });

      // 3. Hệ thống trả về 409 với message rõ ràng yêu cầu xóa giỏ hàng trước khi chuyển chi nhánh
      expect(addRes.status).toBe(409);
      expect(addRes.body.message).toContain(
        "Giỏ hàng chỉ chứa món từ 1 chi nhánh. Xóa giỏ để thêm từ chi nhánh mới"
      );

      // 4. User xóa giỏ hàng legacy
      await Cart.deleteOne({ _id: legacyCart._id });

      // 5. Thêm lại với branchId mới -> thành công, cart mới có branchId và restaurantId null
      const retryRes = await request(app)
        .post("/api/cart/add")
        .set("Authorization", `Bearer ${token}`)
        .send({
          itemId: food._id.toString(),
          quantity: 1,
          branchId: branch._id.toString(),
        });

      expect(retryRes.status).toBe(200);
      expect(retryRes.body.branchId).toBe(branch._id.toString());
      expect(retryRes.body.restaurantId).toBeNull();
    });
  });
});
