import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import app from "../../app.js";
import { Branch, Cart, Food, Merchant, Restaurant, User } from "../../models/index.cjs";
import { createUser } from "../helpers.js";

describe("Cart Account Synchronization Flows", () => {
  const userAPassword = "PasswordA123!";
  const userBPassword = "PasswordB123!";

  let userA;
  let userB;
  let restaurant1;
  let restaurant2;
  let foodRest1A;
  let foodRest1WithOptions;
  let foodRest2;
  let merchant;
  let branch1;
  let branch2;
  let branchFood;

  const loginAs = async (email, password) => {
    const res = await request(app)
      .post("/api/user/login")
      .send({ email, password, portal: "customer" });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.token).toBeTruthy();
    expect(res.body.refreshToken).toBeTruthy();

    return {
      token: res.body.token,
      refreshToken: res.body.refreshToken,
    };
  };

  beforeEach(async () => {
    const owner = await createUser({
      name: "Merchant Owner",
      email: `owner-sync-${Date.now()}@test.com`,
      role: "merchant_owner",
    });

    userA = await createUser({
      name: "Customer A",
      email: `customer-a-sync-${Date.now()}@test.com`,
      password: userAPassword,
      role: "user",
    });

    userB = await createUser({
      name: "Customer B",
      email: `customer-b-sync-${Date.now()}@test.com`,
      password: userBPassword,
      role: "user",
    });

    restaurant1 = await Restaurant.create({
      name: "Phở Hà Nội",
      owner: owner._id,
      address: "10 Nguyễn Huệ, Q1",
      phone: "0901000001",
      email: `r1-sync-${Date.now()}@test.com`,
      isLocked: false,
      isOpen: true,
      lat: 10.7769,
      lng: 106.7009,
      openingHours: { openTime: "00:00", closeTime: "00:00" },
    });

    restaurant2 = await Restaurant.create({
      name: "Bún Bò Huế",
      owner: owner._id,
      address: "20 Lê Lợi, Q1",
      phone: "0901000002",
      email: `r2-sync-${Date.now()}@test.com`,
      isLocked: false,
      isOpen: true,
      lat: 10.7731,
      lng: 106.7012,
      openingHours: { openTime: "00:00", closeTime: "00:00" },
    });

    foodRest1A = await Food.create({
      name: "Phở Tái",
      description: "Phở bò tái truyền thống",
      price: 55000,
      image: "pho-tai.jpg",
      category: "Phở",
      restaurantId: restaurant1._id,
      isAvailable: true,
    });

    foodRest1WithOptions = await Food.create({
      name: "Phở Đặc Biệt",
      description: "Phở đầy đủ topping",
      price: 65000,
      image: "pho-dac-biet.jpg",
      category: "Phở",
      restaurantId: restaurant1._id,
      isAvailable: true,
      optionGroups: [
        {
          name: "Kích cỡ",
          type: "single",
          required: true,
          min: 1,
          max: 1,
          options: [
            { name: "Vừa", priceDelta: 0 },
            { name: "Lớn", priceDelta: 10000 },
          ],
        },
        {
          name: "Thêm",
          type: "multi",
          required: false,
          min: 0,
          max: 2,
          options: [
            { name: "Trứng chần", priceDelta: 8000 },
            { name: "Quẩy", priceDelta: 5000 },
          ],
        },
      ],
    });

    foodRest2 = await Food.create({
      name: "Bún Bò Đặc Biệt",
      description: "Bún bò giò heo",
      price: 60000,
      image: "bun-bo.jpg",
      category: "Bún",
      restaurantId: restaurant2._id,
      isAvailable: true,
    });

    merchant = await Merchant.create({
      name: "Cơm Tấm Sài Gòn",
      slug: `com-tam-sync-${Date.now()}`,
      type: "brand",
      status: "active",
      ownerUserId: owner._id,
    });

    branch1 = await Branch.create({
      merchantId: merchant._id,
      name: "Chi nhánh Quận 1",
      code: "Q1",
      address: { text: "100 Hai Bà Trưng, Q1", lat: 10.781, lng: 106.701 },
      location: { type: "Point", coordinates: [106.701, 10.781] },
      phone: "0902000001",
      status: "active",
      isOpen: true,
      openingHours: { openTime: "00:00", closeTime: "00:00" },
    });

    branch2 = await Branch.create({
      merchantId: merchant._id,
      name: "Chi nhánh Quận 3",
      code: "Q3",
      address: { text: "200 Võ Văn Tần, Q3", lat: 10.775, lng: 106.689 },
      location: { type: "Point", coordinates: [106.689, 10.775] },
      phone: "0902000002",
      status: "active",
      isOpen: true,
      openingHours: { openTime: "00:00", closeTime: "00:00" },
    });

    branchFood = await Food.create({
      merchantId: merchant._id,
      name: "Cơm Sườn Bì Chả",
      description: "Cơm tấm sườn nướng",
      price: 50000,
      image: "com-suon.jpg",
      category: "Cơm",
      isAvailable: true,
    });
  });

  describe("1. Vòng đời đăng nhập / đăng xuất", () => {
    it("giữ nguyên giỏ hàng (món, số lượng, tùy chọn, ghi chú) sau khi đăng xuất và đăng nhập lại", async () => {
      const session1 = await loginAs(userA.email, userAPassword);

      const add1 = await request(app)
        .post("/api/cart/add")
        .set("Authorization", `Bearer ${session1.token}`)
        .send({
          itemId: foodRest1WithOptions._id.toString(),
          quantity: 2,
          selectedOptions: [
            { groupName: "Kích cỡ", optionName: "Lớn" },
            { groupName: "Thêm", optionName: "Trứng chần" },
          ],
          note: "Ít hành, nhiều nước béo",
        });

      expect(add1.status).toBe(200);
      expect(add1.body.subtotal).toBe((65000 + 10000 + 8000) * 2);

      const add2 = await request(app)
        .post("/api/cart/add")
        .set("Authorization", `Bearer ${session1.token}`)
        .send({
          itemId: foodRest2._id.toString(),
          quantity: 1,
          note: "Không cay",
        });

      expect(add2.status).toBe(200);

      // Đăng xuất phiên 1
      const logoutRes = await request(app)
        .post("/api/user/logout")
        .set("Authorization", `Bearer ${session1.token}`)
        .send({ refreshToken: session1.refreshToken });

      expect(logoutRes.status).toBe(200);
      expect(logoutRes.body.success).toBe(true);

      // Refresh token của phiên 1 bị thu hồi sau logout và request không có token bị chặn
      const refreshAfterLogout = await request(app)
        .post("/api/user/refresh-token")
        .send({ refreshToken: session1.refreshToken });
      expect(refreshAfterLogout.status).toBe(401);

      const unauthCart = await request(app).get("/api/cart");
      expect(unauthCart.status).toBe(401);

      // Đăng nhập lại cùng tài khoản
      const session2 = await loginAs(userA.email, userAPassword);

      const listRes = await request(app)
        .get("/api/cart")
        .set("Authorization", `Bearer ${session2.token}`);

      expect(listRes.status).toBe(200);
      expect(listRes.body.cartCount).toBe(2);
      expect(listRes.body.carts.map((c) => c.cartId).sort()).toEqual(
        [add1.body.cartId, add2.body.cartId].sort()
      );

      // Kiểm tra chi tiết giỏ 1 còn nguyên options, note, unitPrice, subtotal
      const detail1 = await request(app)
        .get(`/api/cart/${add1.body.cartId}`)
        .set("Authorization", `Bearer ${session2.token}`);

      expect(detail1.status).toBe(200);
      expect(detail1.body.items).toHaveLength(1);
      expect(detail1.body.items[0].quantity).toBe(2);
      expect(detail1.body.items[0].unitPrice).toBe(83000);
      expect(detail1.body.items[0].note).toBe("Ít hành, nhiều nước béo");
      expect(detail1.body.items[0].selectedOptions).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ groupName: "Kích cỡ", optionName: "Lớn", priceDelta: 10000 }),
          expect.objectContaining({ groupName: "Thêm", optionName: "Trứng chần", priceDelta: 8000 }),
        ])
      );
      expect(detail1.body.subtotal).toBe(166000);
    });
  });

  describe("2. Chuyển đổi tài khoản & cô lập dữ liệu", () => {
    it("cô lập hoàn toàn giỏ hàng khi chuyển từ tài khoản A sang tài khoản B và ngược lại", async () => {
      const sessionA = await loginAs(userA.email, userAPassword);
      const cartA = await request(app)
        .post("/api/cart/add")
        .set("Authorization", `Bearer ${sessionA.token}`)
        .send({ itemId: foodRest1A._id.toString(), quantity: 3 });

      expect(cartA.status).toBe(200);
      const lineKeyA = cartA.body.items[0].lineKey;

      await request(app)
        .post("/api/user/logout")
        .set("Authorization", `Bearer ${sessionA.token}`)
        .send({ refreshToken: sessionA.refreshToken });

      // Tài khoản B đăng nhập
      const sessionB = await loginAs(userB.email, userBPassword);
      const listBInitial = await request(app)
        .get("/api/cart")
        .set("Authorization", `Bearer ${sessionB.token}`);

      expect(listBInitial.status).toBe(200);
      expect(listBInitial.body.cartCount).toBe(0);
      expect(listBInitial.body.carts).toEqual([]);

      // B không thể đọc/sửa/xóa giỏ của A
      const [getAttempt, updateAttempt, removeAttempt, deleteAttempt] = await Promise.all([
        request(app)
          .get(`/api/cart/${cartA.body.cartId}`)
          .set("Authorization", `Bearer ${sessionB.token}`),
        request(app)
          .post(`/api/cart/${cartA.body.cartId}/update-line`)
          .set("Authorization", `Bearer ${sessionB.token}`)
          .send({ lineKey: lineKeyA, quantity: 99 }),
        request(app)
          .post(`/api/cart/${cartA.body.cartId}/remove-line`)
          .set("Authorization", `Bearer ${sessionB.token}`)
          .send({ lineKey: lineKeyA }),
        request(app)
          .delete(`/api/cart/${cartA.body.cartId}`)
          .set("Authorization", `Bearer ${sessionB.token}`),
      ]);

      expect(getAttempt.status).toBe(404);
      expect(updateAttempt.status).toBe(404);
      expect(removeAttempt.status).toBe(404);
      expect(deleteAttempt.status).toBe(404);

      // B thêm giỏ riêng của mình
      const cartB = await request(app)
        .post("/api/cart/add")
        .set("Authorization", `Bearer ${sessionB.token}`)
        .send({ itemId: foodRest2._id.toString(), quantity: 1 });
      expect(cartB.status).toBe(200);
      expect(cartB.body.cartId).not.toBe(cartA.body.cartId);

      // A đăng nhập lại vẫn chỉ thấy đúng giỏ của A với số lượng nguyên vẹn
      const sessionA2 = await loginAs(userA.email, userAPassword);
      const listA = await request(app)
        .get("/api/cart")
        .set("Authorization", `Bearer ${sessionA2.token}`);

      expect(listA.status).toBe(200);
      expect(listA.body.cartCount).toBe(1);
      expect(listA.body.carts[0].cartId).toBe(cartA.body.cartId);
      expect(listA.body.carts[0].itemCount).toBe(3);
    });
  });

  describe("3. Đồng bộ đa phiên / đa thiết bị (Web & Mobile cùng tài khoản)", () => {
    it("đồng bộ các thao tác thêm, cập nhật, xóa giữa 2 phiên đăng nhập cùng 1 tài khoản", async () => {
      const webSession = await loginAs(userA.email, userAPassword);
      const mobileSession = await loginAs(userA.email, userAPassword);

      // Web thêm món
      const webAdd = await request(app)
        .post("/api/cart/add")
        .set("Authorization", `Bearer ${webSession.token}`)
        .send({ itemId: foodRest1A._id.toString(), quantity: 1 });

      expect(webAdd.status).toBe(200);
      const cartId = webAdd.body.cartId;
      const lineKey = webAdd.body.items[0].lineKey;
      const versionAfterAdd = webAdd.body.cartVersion;

      // Mobile đọc lại thấy ngay
      const mobileView1 = await request(app)
        .get(`/api/cart/${cartId}`)
        .set("Authorization", `Bearer ${mobileSession.token}`);

      expect(mobileView1.status).toBe(200);
      expect(mobileView1.body.items).toHaveLength(1);
      expect(mobileView1.body.items[0].quantity).toBe(1);

      // Mobile cập nhật số lượng lên 4
      const mobileUpdate = await request(app)
        .post(`/api/cart/${cartId}/update-line`)
        .set("Authorization", `Bearer ${mobileSession.token}`)
        .send({ lineKey, quantity: 4 });

      expect(mobileUpdate.status).toBe(200);
      expect(mobileUpdate.body.items[0].quantity).toBe(4);
      expect(mobileUpdate.body.cartVersion).toBeGreaterThanOrEqual(versionAfterAdd);

      // Web đọc lại thấy số lượng đã đồng bộ thành 4
      const webView = await request(app)
        .get(`/api/cart/${cartId}`)
        .set("Authorization", `Bearer ${webSession.token}`);

      expect(webView.status).toBe(200);
      expect(webView.body.items[0].quantity).toBe(4);
      expect(webView.body.subtotal).toBe(55000 * 4);

      // Web xóa giỏ -> Mobile gọi GET /api/cart thấy rỗng và GET /api/cart/:cartId trả 404
      const webDelete = await request(app)
        .delete(`/api/cart/${cartId}`)
        .set("Authorization", `Bearer ${webSession.token}`);
      expect(webDelete.status).toBe(200);

      const mobileListAfterDelete = await request(app)
        .get("/api/cart")
        .set("Authorization", `Bearer ${mobileSession.token}`);
      expect(mobileListAfterDelete.status).toBe(200);
      expect(mobileListAfterDelete.body.cartCount).toBe(0);

      const mobileDetailAfterDelete = await request(app)
        .get(`/api/cart/${cartId}`)
        .set("Authorization", `Bearer ${mobileSession.token}`);
      expect(mobileDetailAfterDelete.status).toBe(404);
    });

    it("không bị mất dữ liệu khi 2 thiết bị cùng thêm cùng 1 món đồng thời", async () => {
      const session1 = await loginAs(userA.email, userAPassword);
      const session2 = await loginAs(userA.email, userAPassword);

      const [res1, res2] = await Promise.all([
        request(app)
          .post("/api/cart/add")
          .set("Authorization", `Bearer ${session1.token}`)
          .send({ itemId: foodRest1A._id.toString(), quantity: 2 }),
        request(app)
          .post("/api/cart/add")
          .set("Authorization", `Bearer ${session2.token}`)
          .send({ itemId: foodRest1A._id.toString(), quantity: 3 }),
      ]);

      expect(res1.status).toBe(200);
      expect(res2.status).toBe(200);
      expect(res1.body.cartId).toBe(res2.body.cartId);

      const synced = await request(app)
        .get(`/api/cart/${res1.body.cartId}`)
        .set("Authorization", `Bearer ${session1.token}`);

      expect(synced.status).toBe(200);
      expect(synced.body.items).toHaveLength(1);
      expect(synced.body.items[0].quantity).toBe(5);
      expect(synced.body.subtotal).toBe(55000 * 5);
    });
  });

  describe("4. Refresh token, đổi mật khẩu & tài khoản bị khóa", () => {
    it("tiếp tục đồng bộ giỏ hàng bình thường sau khi làm mới access token bằng refresh token", async () => {
      const session = await loginAs(userA.email, userAPassword);

      const added = await request(app)
        .post("/api/cart/add")
        .set("Authorization", `Bearer ${session.token}`)
        .send({ itemId: foodRest1A._id.toString(), quantity: 2 });
      expect(added.status).toBe(200);

      const refreshRes = await request(app)
        .post("/api/user/refresh-token")
        .send({ refreshToken: session.refreshToken });

      expect(refreshRes.status).toBe(200);
      expect(refreshRes.body.success).toBe(true);
      expect(refreshRes.body.token).toBeTruthy();

      const syncedCart = await request(app)
        .get(`/api/cart/${added.body.cartId}`)
        .set("Authorization", `Bearer ${refreshRes.body.token}`);

      expect(syncedCart.status).toBe(200);
      expect(syncedCart.body.items[0].quantity).toBe(2);
    });

    it("thu hồi refresh token cũ khi đổi mật khẩu nhưng vẫn giữ nguyên giỏ hàng khi đăng nhập lại", async () => {
      const newPassword = "NewPasswordA456!";
      const session = await loginAs(userA.email, userAPassword);

      const added = await request(app)
        .post("/api/cart/add")
        .set("Authorization", `Bearer ${session.token}`)
        .send({ itemId: foodRest1A._id.toString(), quantity: 2, note: "Giữ nguyên sau đổi pass" });
      expect(added.status).toBe(200);

      const changePassRes = await request(app)
        .put("/api/user/change-password")
        .set("Authorization", `Bearer ${session.token}`)
        .send({ currentPassword: userAPassword, newPassword });
      expect(changePassRes.status).toBe(200);

      // Refresh token cũ bị thu hồi
      const oldRefreshRes = await request(app)
        .post("/api/user/refresh-token")
        .send({ refreshToken: session.refreshToken });
      expect(oldRefreshRes.status).toBe(401);

      // Đăng nhập bằng mật khẩu mới vẫn đồng bộ đủ giỏ hàng
      const newSession = await loginAs(userA.email, newPassword);
      const detail = await request(app)
        .get(`/api/cart/${added.body.cartId}`)
        .set("Authorization", `Bearer ${newSession.token}`);

      expect(detail.status).toBe(200);
      expect(detail.body.items[0].quantity).toBe(2);
      expect(detail.body.items[0].note).toBe("Giữ nguyên sau đổi pass");
    });

    it("chặn đồng bộ giỏ hàng và refresh token khi tài khoản bị khóa", async () => {
      const session = await loginAs(userA.email, userAPassword);

      await request(app)
        .post("/api/cart/add")
        .set("Authorization", `Bearer ${session.token}`)
        .send({ itemId: foodRest1A._id.toString(), quantity: 1 });

      await User.findByIdAndUpdate(userA._id, { locked: true });

      const cartRes = await request(app)
        .get("/api/cart")
        .set("Authorization", `Bearer ${session.token}`);
      expect(cartRes.status).toBe(403);

      const refreshRes = await request(app)
        .post("/api/user/refresh-token")
        .send({ refreshToken: session.refreshToken });
      expect(refreshRes.status).toBe(403);
    });
  });

  describe("5. Đồng bộ giỏ hàng đa chi nhánh (Multi-branch)", () => {
    it("đồng bộ branchId giữa các phiên, chặn xung đột chi nhánh (409) và đồng bộ lại sau khi reset giỏ", async () => {
      const session1 = await loginAs(userA.email, userAPassword);
      const session2 = await loginAs(userA.email, userAPassword);

      // Từ chối khi truyền đồng thời cả branchId và restaurantId
      const invalidBoth = await request(app)
        .post("/api/cart/add")
        .set("Authorization", `Bearer ${session1.token}`)
        .send({
          itemId: branchFood._id.toString(),
          branchId: branch1._id.toString(),
          restaurantId: restaurant1._id.toString(),
        });
      expect(invalidBoth.status).toBe(400);

      // Phiên 1 thêm món tại Chi nhánh 1
      const addB1 = await request(app)
        .post("/api/cart/add")
        .set("Authorization", `Bearer ${session1.token}`)
        .send({
          itemId: branchFood._id.toString(),
          quantity: 2,
          branchId: branch1._id.toString(),
        });

      expect(addB1.status).toBe(200);
      expect(addB1.body.branchId).toBe(branch1._id.toString());
      expect(addB1.body.merchantId).toBe(merchant._id.toString());

      // Phiên 2 thấy đúng giỏ thuộc Chi nhánh 1
      const listS2 = await request(app)
        .get("/api/cart")
        .set("Authorization", `Bearer ${session2.token}`);

      expect(listS2.status).toBe(200);
      expect(listS2.body.cartCount).toBe(1);
      expect(listS2.body.carts[0].branchId).toBe(branch1._id.toString());
      expect(listS2.body.carts[0].itemCount).toBe(2);

      // Phiên 2 cố thêm món từ Chi nhánh 2 -> 409 Conflict, giỏ Chi nhánh 1 vẫn giữ nguyên
      const conflictRes = await request(app)
        .post("/api/cart/add")
        .set("Authorization", `Bearer ${session2.token}`)
        .send({
          itemId: branchFood._id.toString(),
          quantity: 1,
          branchId: branch2._id.toString(),
        });

      expect(conflictRes.status).toBe(409);
      expect(conflictRes.body.message).toMatch(/1 chi nhánh/i);

      const cartDocs = await Cart.find({ userId: userA._id });
      expect(cartDocs).toHaveLength(1);
      expect(cartDocs[0].branchId.toString()).toBe(branch1._id.toString());

      // Phiên 2 xóa giỏ Chi nhánh 1 rồi thêm món từ Chi nhánh 2
      const clearB1 = await request(app)
        .delete(`/api/cart/${addB1.body.cartId}`)
        .set("Authorization", `Bearer ${session2.token}`);
      expect(clearB1.status).toBe(200);

      const addB2 = await request(app)
        .post("/api/cart/add")
        .set("Authorization", `Bearer ${session2.token}`)
        .send({
          itemId: branchFood._id.toString(),
          quantity: 1,
          branchId: branch2._id.toString(),
        });
      expect(addB2.status).toBe(200);
      expect(addB2.body.branchId).toBe(branch2._id.toString());

      // Phiên 1 đồng bộ lại thấy giỏ đã chuyển sang Chi nhánh 2
      const listS1AfterSwitch = await request(app)
        .get("/api/cart")
        .set("Authorization", `Bearer ${session1.token}`);

      expect(listS1AfterSwitch.status).toBe(200);
      expect(listS1AfterSwitch.body.cartCount).toBe(1);
      expect(listS1AfterSwitch.body.carts[0].branchId).toBe(branch2._id.toString());
      expect(listS1AfterSwitch.body.carts[0].itemCount).toBe(1);
    });
  });
});
