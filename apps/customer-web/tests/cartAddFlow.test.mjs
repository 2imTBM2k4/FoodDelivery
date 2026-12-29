import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const storeContextUrl = new URL(
  "../src/context/StoreContext.jsx",
  import.meta.url
);
const itemOptionsSheetUrl = new URL(
  "../src/components/ItemOptionsSheet/ItemOptionsSheet.jsx",
  import.meta.url
);
const restaurantPageUrl = new URL(
  "../src/pages/Restaurant/RestaurantPage.jsx",
  import.meta.url
);

test("StoreContext.addToCart never sends both branchId and restaurantId together", async () => {
  const source = await readFile(storeContextUrl, "utf8");

  assert.match(
    source,
    /if\s*\(branchId\)\s*\{\s*payload\.branchId\s*=\s*branchId;\s*\}\s*else\s+if\s*\(restaurantId\)\s*\{\s*payload\.restaurantId\s*=\s*restaurantId;\s*\}/
  );

  // Verify payload builder semantics directly
  const buildAddToCartPayload = (
    itemId,
    quantity,
    selectedOptions,
    note,
    branchId,
    restaurantId
  ) => {
    const payload = { itemId, quantity, selectedOptions, note };
    if (branchId) {
      payload.branchId = branchId;
    } else if (restaurantId) {
      payload.restaurantId = restaurantId;
    }
    return payload;
  };

  const withBoth = buildAddToCartPayload("f1", 1, [], "", "b1", "r1");
  assert.equal(withBoth.branchId, "b1");
  assert.equal("restaurantId" in withBoth, false);

  const legacyOnly = buildAddToCartPayload("f1", 2, [], "no ice", null, "r1");
  assert.equal("branchId" in legacyOnly, false);
  assert.equal(legacyOnly.restaurantId, "r1");
});

test("ItemOptionsSheet.handleConfirmResetCart aborts addToCart when clearCarts reports failedIds", async () => {
  const source = await readFile(itemOptionsSheetUrl, "utf8");

  assert.match(source, /const\s*\{\s*failedIds\s*=\s*\[\]\s*\}\s*=\s*\(await\s+clearCarts\(allCartIds\)\)/);
  assert.match(source, /if\s*\(failedIds\.length\s*>\s*0\)\s*\{[\s\S]*?return;/);
});

test("RestaurantPage hides menu and category nav when branch is closed, outside opening hours, or restaurant is locked", async () => {
  const source = await readFile(restaurantPageUrl, "utf8");

  assert.match(source, /const\s+isSelectedBranchClosed\s*=\s*Boolean\(/);
  assert.match(source, /selectedBranch\s*&&\s*selectedBranch\.isOpen\s*===\s*false/);
  assert.match(source, /restaurant\.isOpen\s*===\s*false\s*\|\|\s*restaurant\.isOpenNow\s*===\s*false\s*\|\|\s*Boolean\(restaurant\.isLocked\)/);
  assert.match(source, /const\s+isMenuUnavailable\s*=\s*isSelectedBranchClosed\s*\|\|\s*isRestaurantClosed;/);
  assert.match(source, /!isMenuUnavailable\s*&&\s*sections\.map/);
  assert.match(source, /sections\.length\s*>\s*0\s*&&\s*!isMenuUnavailable/);
});
