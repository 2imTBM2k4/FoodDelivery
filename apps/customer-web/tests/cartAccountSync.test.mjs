import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  clearCustomerAuthStorage,
  createCustomerClient,
  getCustomerAccessToken,
  getCustomerRefreshToken,
} from "../src/api/customerClient.js";

const storeContextUrl = new URL("../src/context/StoreContext.jsx", import.meta.url);

const createMemoryStorage = () => {
  const store = new Map();
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
  };
};

const withMockLocalStorage = async (fn) => {
  const previous = globalThis.localStorage;
  const storage = createMemoryStorage();
  globalThis.localStorage = storage;
  try {
    await fn(storage);
  } finally {
    if (previous === undefined) {
      delete globalThis.localStorage;
    } else {
      globalThis.localStorage = previous;
    }
  }
};

test("customerClient attaches active account token and reflects account switches on /api/cart requests", async () => {
  await withMockLocalStorage(async (storage) => {
    const client = createCustomerClient("http://test.local");
    const observedAuthHeaders = [];

    client.api.defaults.adapter = async (config) => {
      observedAuthHeaders.push(config.headers?.Authorization || null);
      return {
        data: { success: true, carts: [], cartCount: 0 },
        status: 200,
        statusText: "OK",
        headers: {},
        config,
      };
    };

    // Account A logs in
    storage.setItem("token", "token-account-A");
    await client.api.get("/api/cart");

    // Account A logs out
    clearCustomerAuthStorage();
    await client.api.get("/api/cart");

    // Account B logs in
    storage.setItem("token", "token-account-B");
    await client.api.get("/api/cart");

    assert.deepEqual(observedAuthHeaders, [
      "Bearer token-account-A",
      null,
      "Bearer token-account-B",
    ]);
  });
});

test("customerClient refreshes expired access token and retries /api/cart sync transparently", async () => {
  await withMockLocalStorage(async (storage) => {
    storage.setItem("token", "expired-access-token");
    storage.setItem("refreshToken", "valid-refresh-token");

    let cartAttempts = 0;

    const { default: axios } = await import("axios");
    const prevAdapter = axios.defaults.adapter;

    try {
      axios.defaults.adapter = async (config) => {
        if (config.url?.includes("/api/user/refresh-token")) {
          const body = typeof config.data === "string" ? JSON.parse(config.data) : config.data;
          assert.equal(body.refreshToken, "valid-refresh-token");
          return {
            data: { success: true, token: "fresh-access-token" },
            status: 200,
            statusText: "OK",
            headers: {},
            config,
          };
        }

        if (config.url?.includes("/api/cart")) {
          cartAttempts += 1;
          if (cartAttempts === 1) {
            assert.equal(config.headers?.Authorization, "Bearer expired-access-token");
            const err = new Error("Unauthorized");
            err.config = config;
            err.response = { status: 401, data: { success: false, message: "Token expired" } };
            throw err;
          }

          assert.equal(config.headers?.Authorization, "Bearer fresh-access-token");
          return {
            data: {
              success: true,
              carts: [{ cartId: "cart-synced-1", itemCount: 2 }],
              cartCount: 1,
            },
            status: 200,
            statusText: "OK",
            headers: {},
            config,
          };
        }

        throw new Error(`Unexpected URL: ${config.url}`);
      };

      const freshClient = createCustomerClient("http://test.local");
      let expiredCalls = 0;
      freshClient.setSessionExpiredHandler(() => {
        expiredCalls += 1;
      });

      const res = await freshClient.api.get("/api/cart");

      assert.equal(cartAttempts, 2);
      assert.equal(res.data.cartCount, 1);
      assert.equal(res.data.carts[0].cartId, "cart-synced-1");
      assert.equal(getCustomerAccessToken(), "fresh-access-token");
      assert.equal(expiredCalls, 0);
    } finally {
      axios.defaults.adapter = prevAdapter;
    }
  });
});

test("customerClient clears auth storage and triggers sessionExpiredHandler once when refresh fails with 401", async () => {
  await withMockLocalStorage(async (storage) => {
    storage.setItem("token", "revoked-access-token");
    storage.setItem("refreshToken", "revoked-refresh-token");

    const { default: axios } = await import("axios");
    const prevAdapter = axios.defaults.adapter;

    try {
      axios.defaults.adapter = async (config) => {
        const err = new Error("Unauthorized");
        err.config = config;
        err.response = { status: 401, data: { success: false, message: "Invalid token" } };
        throw err;
      };

      const freshClient = createCustomerClient("http://test.local");
      let expiredCalls = 0;
      freshClient.setSessionExpiredHandler(() => {
        expiredCalls += 1;
      });

      await assert.rejects(() => freshClient.api.get("/api/cart"));

      assert.equal(getCustomerAccessToken(), null);
      assert.equal(getCustomerRefreshToken(), null);
      assert.equal(expiredCalls, 1);
    } finally {
      axios.defaults.adapter = prevAdapter;
    }
  });
});

test("StoreContext syncs cart from server on login/hydration and clears local cart state on logout or token removal", async () => {
  const source = await readFile(storeContextUrl, "utf8");

  // 1. Hydrate token from localStorage on startup
  assert.match(source, /const savedToken = localStorage\.getItem\("token"\);/);
  assert.match(source, /if\s*\(savedToken\)\s*\{\s*setToken\(savedToken\);\s*\}\s*else\s*\{[\s\S]*?setIsHydrated\(true\);/);

  // 2. React to token changes: load user + cart from server when logged in, wipe local carts when logged out
  assert.match(
    source,
    /useEffect\(\(\)\s*=>\s*\{\s*if\s*\(token\)\s*\{\s*fetchUserInfo\(\);\s*loadCartData\(\)\.finally\(\(\)\s*=>\s*setIsHydrated\(true\)\);\s*\}\s*else\s*\{\s*clearLocalCarts\(\);\s*setUser\(null\);\s*localStorage\.removeItem\("cartItems"\);\s*localStorage\.removeItem\("cartRestaurantId"\);\s*\}/
  );

  // 3. logoutCustomer clears auth storage, token, user, in-memory carts, and legacy localStorage cart keys
  assert.match(
    source,
    /const logoutCustomer = useCallback\(\(\)\s*=>\s*\{\s*clearCustomerAuthStorage\(\);\s*setToken\(""\);\s*setUser\(null\);\s*clearLocalCarts\(\);\s*localStorage\.removeItem\("cartItems"\);\s*localStorage\.removeItem\("cartRestaurantId"\);/
  );

  // 4. Session expiry handler logs out customer (wiping local carts) and opens login modal
  assert.match(
    source,
    /customerClient\.setSessionExpiredHandler\(\(\)\s*=>\s*\{[\s\S]*?logoutCustomer\(\);[\s\S]*?setShowLogin\(true\);/
  );

  // 5. Non-customer roles are logged out immediately so their sessions cannot use customer cart state
  assert.match(
    source,
    /if\s*\(userData && userData\.role && userData\.role !== "user"\)\s*\{\s*logoutCustomer\(\);/
  );
});

test("StoreContext requires login before addToCart and re-syncs server cart after every cart mutation", async () => {
  const source = await readFile(storeContextUrl, "utf8");

  // Unauthenticated addToCart prompts login instead of mutating local state
  assert.match(
    source,
    /const addToCart = async \([\s\S]*?if\s*\(!token\)\s*\{[\s\S]*?setShowLogin\(true\);\s*return false;/
  );

  // Every mutation calls loadCartData() after server update
  const mutations = ["addToCart", "updateLine", "removeLine", "clearCart", "clearCarts"];
  for (const fnName of mutations) {
    const pattern = new RegExp(`const ${fnName} = async[\\s\\S]*?await loadCartData\\(\\);`);
    assert.match(source, pattern, `Expected ${fnName} to re-sync cart via loadCartData()`);
  }
});
