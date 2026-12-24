import assert from "node:assert/strict";
import test from "node:test";
import { moduleLoader } from "./helpers/load-module";

test("the first click on Add to Cart adds the chosen quantity, never more than the stock", (t) => {
  const saved = new Map<string, string>();
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => void saved.set(key, value),
      removeItem: (key: string) => void saved.delete(key),
    },
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else Reflect.deleteProperty(globalThis, "localStorage");
  });
  const { useCart } = moduleLoader({})("lib/cart-store");
  const add = (productId: string, quantity: number, stock: number) =>
    useCart.getState().addItem({ productId, quantity, stock, name: productId, price: 10, image: "" });
  const quantityOf = (productId: string) => useCart.getState().items.find((item: any) => item.productId === productId)?.quantity;

  add("lamp", 3, 10);
  assert.equal(quantityOf("lamp"), 3);
  add("lamp", 2, 10);
  assert.equal(quantityOf("lamp"), 5);
  add("chair", 7, 5);
  assert.equal(quantityOf("chair"), 5);
  add("sold-out", 1, 0);
  assert.equal(quantityOf("sold-out"), undefined);
});
