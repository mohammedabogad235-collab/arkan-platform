import assert from "node:assert/strict";
import { test } from "node:test";
import { createCouponInputSchema, updateCouponInputSchema } from "./coupons";

test("coupon input schemas validate create and partial update payloads", () => {
  const validCreate = {
    code: "SAVE10",
    discountType: "percentage",
    discountValue: 10,
  };

  assert.equal(createCouponInputSchema.safeParse(validCreate).success, true);
  assert.equal(
    createCouponInputSchema.safeParse({ ...validCreate, discountValue: 101 })
      .success,
    false,
  );
  assert.equal(
    updateCouponInputSchema.safeParse({ code: "SAVE20" }).success,
    true,
  );
  assert.equal(
    updateCouponInputSchema.safeParse({
      discountType: "percentage",
      discountValue: 101,
    }).success,
    false,
  );
  assert.equal(
    updateCouponInputSchema.safeParse({ expiresAt: "not-a-date" }).success,
    false,
  );
  assert.equal(updateCouponInputSchema.safeParse({}).success, false);
});
