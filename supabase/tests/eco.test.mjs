import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { before, describe, test } from "node:test";
import { createDatabase } from "./harness.mjs";

let h, people, owner, category, product, variant, variant2, cheap;
const denied = /permission denied|row-level security/;
const n = (value) => Number(value);

async function addAddress(user, pin = "600001") {
  const [row] = await h.as(user)(
    "insert into eco_addresses (full_name, phone, line1, city, state, postal_code) values ('Test Person','+91 90000 00000','1 Main Road','Chennai','Tamil Nadu',$1) returning id",
    [pin],
  );
  return row.id;
}
async function cart(user, items) {
  await h.as(user)("delete from eco_cart_items");
  for (const [id, qty] of items) await h.as(user)("select eco_cart_set($1,$2)", [id, qty]);
}
async function place(user, address, method = "online", coupon = null, request = randomUUID()) {
  return (await h.as(user)("select eco_place_order($1,$2,$3,$4,null) r", [request, address, method, coupon]))[0].r;
}
const stockOf = async (id) => (await h.admin("select stock from eco_product_variants where id=$1", [id]))[0].stock;
const order = async (id) => (await h.admin("select * from eco_orders where id=$1", [id]))[0];

before(async () => {
  h = await createDatabase();
  people = {};
  for (const name of ["alice", "bob", "root"]) people[name] = await h.addUser(`${name}@example.com`, { full_name: `${name} tester` });
  await h.admin("select private.make_first_super_admin('root@example.com')");
  owner = h.as(people.root);
  await owner("update eco_store_settings set shipping_charge=50, free_shipping_threshold=1000, cod_enabled=true, prices_include_gst=true");
  [{ id: category }] = await owner("select id from eco_categories where slug='areca-leaf-plates'");
  [{ id: product }] = await owner(
    "insert into eco_products (category_id, slug, name_en, gst_rate, hsn_code, status) values ($1,'areca-round-plate','Areca Round Plate',5,'4823','published') returning id",
    [category],
  );
  [{ id: variant }] = await owner("insert into eco_product_variants (product_id, sku, name, price, compare_at_price, stock) values ($1,'ARP-8-50','8 inch, pack of 50',210,250,5) returning id", [product]);
  [{ id: variant2 }] = await owner("insert into eco_product_variants (product_id, sku, name, price, stock, min_quantity, max_quantity) values ($1,'ARP-12-100','12 inch, pack of 100',525,40,2,10) returning id", [product]);
  const [{ id: other }] = await owner(
    "insert into eco_products (category_id, slug, name_en, gst_rate, status) values ($1,'paper-cup','Paper Cup',18,'published') returning id",
    [(await owner("select id from eco_categories where slug='paper-products'"))[0].id],
  );
  [{ id: cheap }] = await owner("insert into eco_product_variants (product_id, sku, name, price, stock) values ($1,'PC-100','Pack of 100',118,100) returning id", [other]);
});

describe("structure", () => {
  test("every new table has row level security", async () => {
    const open = await h.admin("select relname from pg_class where relnamespace='public'::regnamespace and relkind='r' and relname like 'eco%' and not relrowsecurity");
    assert.deepEqual(open, []);
  });
  test("signed-in people keep the travel functions they had", async () => {
    const [row] = await h.admin("select has_function_privilege('authenticated','public.cancel_booking(uuid, text)','execute') ok");
    assert.equal(row.ok, true);
  });
  test("payment recording is for the server only", async () => {
    for (const fn of ["eco_record_payment(text,text,numeric)", "eco_save_payment_order(uuid,uuid,text,numeric)", "eco_update_refund(uuid,text,public.refund_status,text)", "eco_release_expired_orders()"]) {
      const [row] = await h.admin(`select has_function_privilege('authenticated','public.${fn}','execute') a, has_function_privilege('anon','public.${fn}','execute') b`);
      assert.deepEqual(row, { a: false, b: false }, fn);
    }
  });
  test("the database reports version 10 or later", async () => {
    assert.ok((await h.admin("select platform_version() v"))[0].v >= 10);
  });
});

describe("catalogue", () => {
  test("visitors see published products and never the purchase cost", async () => {
    await owner("insert into eco_variant_costs (variant_id, purchase_cost) values ($1, 120)", [variant]);
    const anon = h.as(null);
    assert.equal((await anon("select count(*)::int n from eco_products"))[0].n, 2);
    await assert.rejects(anon("select * from eco_variant_costs"), denied);
    assert.deepEqual(await h.as(people.alice)("select * from eco_variant_costs"), []);
    await owner("insert into eco_products (category_id, slug, name_en) values ($1,'secret-draft','Draft')", [category]);
    assert.equal((await anon("select count(*)::int n from eco_products where slug='secret-draft'"))[0].n, 0);
  });
  test("visitors cannot change prices or stock", async () => {
    await h.as(people.alice)("update eco_product_variants set price=1");
    assert.equal((await h.admin("select count(*)::int n from eco_product_variants where price=1"))[0].n, 0);
    await assert.rejects(h.as(null)("insert into eco_categories (slug,name_en) values ('x-y','Bad')"), denied);
  });
  test("stock changes only through the stock functions, which keep a history", async () => {
    await assert.rejects(owner("update eco_product_variants set stock=999 where id=$1", [variant]), /USE_STOCK_ADJUSTMENT/);
    const [{ eco_adjust_stock: after }] = await owner("select eco_adjust_stock($1, 3, 'restock', 'Delivery')", [cheap]);
    assert.equal(after, 103);
    await owner("select eco_adjust_stock($1, -3, 'correction', null)", [cheap]);
    await assert.rejects(owner("select eco_adjust_stock($1, -1000, 'correction', null)", [cheap]), /STOCK_BELOW_ZERO/);
    const moves = await owner("select reason, change from eco_inventory_movements where variant_id=$1 order by id", [cheap]);
    assert.deepEqual(moves.map((m) => m.reason), ["opening", "restock", "correction"]);
    await assert.rejects(h.as(people.alice)("select eco_adjust_stock($1, 5, 'restock', null)", [cheap]), /NOT_ALLOWED/);
  });
  test("a category holding products cannot be deleted", async () => {
    await assert.rejects(owner("delete from eco_categories where id=$1", [category]), /foreign key/);
  });
  test("search finds by name, SKU and category, and filters by price", async () => {
    const anon = h.as(null);
    assert.equal((await anon("select count(*)::int n from eco_search('round')"))[0].n, 1);
    assert.equal((await anon("select count(*)::int n from eco_search('ARP-12')"))[0].n, 1);
    assert.equal((await anon("select count(*)::int n from eco_search(null,'paper-products')"))[0].n, 1);
    assert.equal((await anon("select count(*)::int n from eco_search(null,null,150)"))[0].n, 1);
    const [row] = await anon("select price, compare_at_price, variant_count from eco_search('round')");
    assert.deepEqual([n(row.price), n(row.compare_at_price), row.variant_count], [210, 250, 2]);
    assert.equal((await anon("select count(*)::int n from eco_search('100%')"))[0].n, 0);
  });
});

describe("pricing", () => {
  test("prices come from the catalogue, with GST included and shipping added", async () => {
    const [{ eco_quote: q }] = await h.as(null)("select eco_quote($1::jsonb)", [JSON.stringify([{ variant_id: variant, quantity: 2 }])]);
    assert.equal(n(q.subtotal), 420);
    assert.equal(n(q.shipping), 50);
    assert.equal(n(q.total), 470);
    assert.equal(n(q.tax_total), 20); // 420 x 5/105
    assert.equal(q.issues.length, 0);
  });
  test("free shipping above the threshold, and GST added when prices exclude it", async () => {
    await owner("update eco_store_settings set prices_include_gst=false");
    const [{ eco_quote: q }] = await h.as(null)("select eco_quote($1::jsonb)", [JSON.stringify([{ variant_id: variant2, quantity: 2 }])]);
    assert.equal(n(q.shipping), 0);
    assert.equal(n(q.tax_total), 52.5);
    assert.equal(n(q.total), 1102.5);
    await owner("update eco_store_settings set prices_include_gst=true");
  });
  test("problems are reported per line: stock, minimum, unknown packs", async () => {
    const items = [{ variant_id: variant, quantity: 9 }, { variant_id: variant2, quantity: 1 }, { variant_id: randomUUID(), quantity: 1 }];
    const [{ eco_quote: q }] = await h.as(null)("select eco_quote($1::jsonb)", [JSON.stringify(items)]);
    assert.deepEqual(q.issues.map((i) => i.code).sort(), ["BELOW_MINIMUM", "OUT_OF_STOCK", "UNAVAILABLE"]);
    assert.equal(n(q.total), 0);
  });
  test("malformed carts are refused", async () => {
    await assert.rejects(h.as(null)("select eco_quote($1::jsonb)", [JSON.stringify([{ variant_id: "x", quantity: 1 }])]), /INVALID_INPUT/);
    await assert.rejects(h.as(null)("select eco_quote($1::jsonb)", [JSON.stringify([{ variant_id: variant, quantity: -1 }])]), /INVALID_INPUT/);
  });
  test("coupons: percent with a cap, minimum order, expiry, product scope", async () => {
    await owner("insert into eco_coupons (code, kind, value, max_discount, min_order) values ('GREEN10','percent',10,30,300)");
    await owner("insert into eco_coupons (code, kind, value, ends_at) values ('OLD','fixed',50, now() - interval '1 day')");
    await owner("insert into eco_coupons (code, kind, value, product_ids) values ('CUPS','fixed',20,$1)", [[(await owner("select product_id from eco_product_variants where id=$1", [cheap]))[0].product_id]]);
    await owner("insert into eco_coupons (code, kind) values ('SHIPFREE','free_shipping')");
    const quote = async (items, code) => (await h.as(people.alice)("select eco_quote($1::jsonb,$2)", [JSON.stringify(items), code]))[0].eco_quote;
    let q = await quote([{ variant_id: variant, quantity: 2 }], "green10");
    assert.equal(n(q.discount), 30);
    assert.equal(n(q.total), 440);
    q = await quote([{ variant_id: cheap, quantity: 1 }], "GREEN10");
    assert.equal(q.coupon.error, "COUPON_MIN_ORDER");
    assert.equal((await quote([{ variant_id: variant, quantity: 1 }], "OLD")).coupon.error, "COUPON_EXPIRED");
    assert.equal((await quote([{ variant_id: variant, quantity: 1 }], "NOPE")).coupon.error, "COUPON_INVALID");
    assert.equal((await quote([{ variant_id: variant, quantity: 1 }], "CUPS")).coupon.error, "COUPON_NOT_APPLICABLE");
    q = await quote([{ variant_id: variant, quantity: 1 }, { variant_id: cheap, quantity: 1 }], "CUPS");
    assert.equal(n(q.discount), 20);
    const cup = q.lines.find((l) => l.variant_id === cheap);
    assert.equal(n(cup.discount), 20);
    assert.equal(n((await quote([{ variant_id: variant, quantity: 1 }], "SHIPFREE")).shipping), 0);
    assert.deepEqual(await h.as(people.alice)("select * from eco_coupons"), []);
  });
});

describe("cart and checkout", () => {
  test("the cart checks stock and limits, and merges a guest cart without duplicates", async () => {
    const alice = h.as(people.alice);
    await assert.rejects(alice("select eco_cart_set($1, 6)", [variant]), /OUT_OF_STOCK/);
    await assert.rejects(alice("select eco_cart_set($1, 11)", [variant2]), /ABOVE_MAXIMUM/);
    await alice("select eco_cart_set($1, 2)", [variant]);
    await alice("select eco_cart_merge($1::jsonb)", [JSON.stringify([{ variant_id: variant, quantity: 3 }, { variant_id: variant, quantity: 1 }, { variant_id: cheap, quantity: 1 }])]);
    const rows = await alice("select variant_id, quantity from eco_cart_items order by quantity");
    assert.deepEqual(rows.map((r) => r.quantity), [1, 3]);
    await assert.rejects(alice("insert into eco_cart_items (user_id, variant_id, quantity) values ($1,$2,1)", [people.alice, variant2]), denied);
    await assert.rejects(h.as(null)("select eco_cart_set($1, 1)", [variant]), /permission denied/);
  });
  test("cash on delivery: confirmed at once, stock taken, cart emptied, invoice numbered", async () => {
    const alice = h.as(people.alice);
    const address = await addAddress(people.alice);
    await cart(people.alice, [[variant, 2]]);
    const result = await place(people.alice, address, "cod");
    assert.equal(result.status, "confirmed");
    assert.equal(n(result.total), 470);
    assert.equal(await stockOf(variant), 3);
    assert.equal((await alice("select count(*)::int n from eco_cart_items"))[0].n, 0);
    const o = await order(result.order_id);
    assert.match(o.invoice_number, /^KEP\/\d{4}-\d{2}\/\d{5}$/);
    assert.equal(o.shipping_address.postal_code, "600001");
    const [item] = await alice("select unit_price, product_name from eco_order_items where order_id=$1", [result.order_id]);
    assert.deepEqual([n(item.unit_price), item.product_name], [210, "Areca Round Plate"]);
  });
  test("a later price change never changes a past order", async () => {
    await owner("update eco_product_variants set price=300, compare_at_price=null where id=$1", [variant]);
    const [item] = await h.as(people.alice)("select unit_price from eco_order_items i join eco_orders o on o.id=i.order_id order by o.created_at limit 1");
    assert.equal(n(item.unit_price), 210);
    await owner("update eco_product_variants set price=210, compare_at_price=250 where id=$1", [variant]);
  });
  test("the same checkout request makes one order", async () => {
    const address = (await h.as(people.alice)("select id from eco_addresses limit 1"))[0].id;
    await cart(people.alice, [[cheap, 1]]);
    const request = randomUUID();
    const first = await place(people.alice, address, "cod", null, request);
    const second = await place(people.alice, address, "cod", null, request);
    assert.equal(first.order_id, second.order_id);
  });
  test("customers never see each other's orders or addresses", async () => {
    const bob = h.as(people.bob);
    assert.equal((await bob("select count(*)::int n from eco_orders"))[0].n, 0);
    assert.equal((await bob("select count(*)::int n from eco_order_items"))[0].n, 0);
    assert.equal((await bob("select count(*)::int n from eco_addresses"))[0].n, 0);
    const [{ id }] = await h.admin("select id from eco_orders limit 1");
    await assert.rejects(bob("select eco_cancel_order($1, null)", [id]), /NOT_FOUND/);
    const aliceAddress = (await h.admin("select id from eco_addresses where user_id=$1", [people.alice]))[0].id;
    await cart(people.bob, [[cheap, 1]]);
    await assert.rejects(place(people.bob, aliceAddress, "cod"), /ADDRESS_REQUIRED/);
  });
  test("two buyers cannot both take the last packs", async () => {
    const bobAddress = await addAddress(people.bob);
    const aliceAddress = (await h.as(people.alice)("select id from eco_addresses limit 1"))[0].id;
    const left = await stockOf(variant); // 3
    await cart(people.alice, [[variant, left]]);
    await cart(people.bob, [[variant, left]]);
    await place(people.alice, aliceAddress, "cod");
    await assert.rejects(place(people.bob, bobAddress, "cod"), /CART_CHANGED/);
    assert.equal(await stockOf(variant), 0);
  });
  test("pincode rules: restricted delivery and cash on delivery per area", async () => {
    await owner("update eco_store_settings set restrict_pincodes=true");
    await owner("insert into eco_pincodes (pincode, cod_available, extra_charge, delivery_days) values ('600001', false, 20, 2)");
    const quote = async (pin) => (await h.as(null)("select eco_quote($1::jsonb, null, $2)", [JSON.stringify([{ variant_id: cheap, quantity: 1 }]), pin]))[0].eco_quote;
    assert.equal((await quote("641001")).deliverable, false);
    const q = await quote("600001");
    assert.deepEqual([q.deliverable, q.cod_available, n(q.shipping), q.delivery_days], [true, false, 70, 2]);
    await owner("update eco_store_settings set restrict_pincodes=false");
    await owner("delete from eco_pincodes");
  });
});

describe("online payment", () => {
  let paid;
  test("an online order waits for payment, and recording it twice changes nothing", async () => {
    await owner("select eco_adjust_stock($1, 10, 'restock', null)", [variant]);
    const address = (await h.as(people.bob)("select id from eco_addresses limit 1"))[0].id;
    await cart(people.bob, [[variant, 2]]);
    const result = await place(people.bob, address, "online");
    assert.equal(result.status, "pending_payment");
    paid = result.order_id;
    assert.equal((await order(paid)).invoice_number, null);
    await assert.rejects(h.admin("select eco_save_payment_order($1,$2,'order_TEST000001',100)", [paid, people.bob]), /AMOUNT_MISMATCH/);
    await h.admin("select eco_save_payment_order($1,$2,'order_TEST000001',470)", [paid, people.bob]);
    await assert.rejects(h.admin("select eco_record_payment('order_TEST000001','pay_TEST000001',1)"), /AMOUNT_MISMATCH/);
    assert.equal((await h.admin("select eco_record_payment('order_TEST000001','pay_TEST000001',470) r"))[0].r, "recorded");
    assert.equal((await h.admin("select eco_record_payment('order_TEST000001','pay_TEST000001',470) r"))[0].r, "already_recorded");
    const o = await order(paid);
    assert.deepEqual([o.status, o.payment_status], ["confirmed", "paid"]);
    assert.ok(o.invoice_number);
    const history = await h.admin("select status from eco_order_status_history where order_id=$1 order by id", [paid]);
    assert.deepEqual(history.map((r) => r.status), ["pending_payment", "confirmed"]);
  });
  test("customers cannot record payments themselves", async () => {
    await assert.rejects(h.as(people.bob)("select eco_record_payment('order_TEST000001','pay_x',470)"), /permission denied/);
    await assert.rejects(h.as(people.bob)("update eco_orders set payment_status='paid'"), denied);
  });
  test("a failed payment can be retried; an unpaid order gives its stock back when time runs out", async () => {
    const address = (await h.as(people.bob)("select id from eco_addresses limit 1"))[0].id;
    const before = await stockOf(variant);
    await cart(people.bob, [[variant, 1]]);
    const result = await place(people.bob, address, "online");
    assert.equal(await stockOf(variant), before - 1);
    await h.admin("select eco_save_payment_order($1,$2,'order_TEST000002',$3)", [result.order_id, people.bob, result.total]);
    await h.admin("select eco_record_payment_failure('order_TEST000002','pay_TEST000002','card declined')");
    assert.equal((await order(result.order_id)).status, "payment_failed");
    await h.admin("update eco_orders set expires_at = now() - interval '1 minute' where id=$1", [result.order_id]);
    assert.equal((await h.admin("select eco_release_expired_orders() n"))[0].n, 1);
    const o = await order(result.order_id);
    assert.deepEqual([o.status, o.stock_released], ["cancelled", true]);
    assert.equal(await stockOf(variant), before);
  });
  test("a payment arriving after the window takes the stock again when it can", async () => {
    const address = (await h.as(people.bob)("select id from eco_addresses limit 1"))[0].id;
    await cart(people.bob, [[variant, 1]]);
    const result = await place(people.bob, address, "online");
    await h.admin("select eco_save_payment_order($1,$2,'order_TEST000003',$3)", [result.order_id, people.bob, result.total]);
    await h.admin("update eco_orders set expires_at = now() - interval '1 minute' where id=$1", [result.order_id]);
    await h.admin("select eco_release_expired_orders()");
    const before = await stockOf(variant);
    assert.equal((await h.admin("select eco_record_payment('order_TEST000003','pay_TEST000003',$1) r", [result.total]))[0].r, "recorded");
    const o = await order(result.order_id);
    assert.deepEqual([o.status, o.payment_status, o.stock_released], ["confirmed", "paid", false]);
    assert.equal(await stockOf(variant), before - 1);
  });
  test("refunds: the owner refunds a cancelled paid order, and Razorpay's answer completes it", async () => {
    await assert.rejects(h.as(people.bob)("select eco_set_order_status($1,'cancelled',null)", [paid]), /NOT_ALLOWED/);
    assert.equal((await h.as(people.bob)("select eco_cancel_order($1,'Changed my mind') r", [paid]))[0].r, "requested");
    await owner("select eco_set_order_status($1,'cancelled','Customer asked')", [paid]);
    await assert.rejects(owner("select eco_request_refund($1, 9999, null)", [paid]), /REFUND_TOO_LARGE/);
    const [{ r }] = await owner("select eco_request_refund($1, 470, 'Cancelled') r", [paid]);
    assert.equal(r.provider_payment_id, "pay_TEST000001");
    assert.equal((await order(paid)).status, "refund_initiated");
    await h.admin("select eco_update_refund($1,'rfnd_TEST0001','processing',null)", [r.refund_id]);
    await h.admin("select eco_update_refund(null,'rfnd_TEST0001','processed',null)");
    const o = await order(paid);
    assert.deepEqual([o.status, o.payment_status], ["refunded", "refunded"]);
  });
});

describe("order life and reviews", () => {
  test("the owner moves an order forward only in allowed steps, and delivery collects cash", async () => {
    const [{ id }] = await h.admin("select id from eco_orders where customer_id=$1 and payment_method='cod' and status='confirmed' order by created_at limit 1", [people.alice]);
    await assert.rejects(owner("select eco_set_order_status($1,'delivered',null)", [id]), /INVALID_STATUS/);
    for (const step of ["processing", "packed", "shipped"]) await owner("select eco_set_order_status($1,$2,null)", [id, step]);
    await owner("select eco_update_shipment($1,'India Post','EE123456789IN','https://www.indiapost.gov.in',current_date+3)", [id]);
    await assert.rejects(h.as(people.alice)("select eco_cancel_order($1,null)", [id]), /INVALID_STATUS/);
    await owner("select eco_set_order_status($1,'delivered',null)", [id]);
    const o = await order(id);
    assert.deepEqual([o.status, o.payment_status, o.tracking_number], ["delivered", "paid", "EE123456789IN"]);
    const types = await h.as(people.alice)("select type from notifications order by created_at");
    assert.ok(types.some((t) => t.type === "eco_order_delivered"));
  });
  test("only buyers who received a product may review it, and reviews wait for approval", async () => {
    await assert.rejects(h.as(people.bob)("select eco_submit_review($1,5,null,'Lovely plates')", [product]), /REVIEW_NOT_ALLOWED/);
    const [{ eco_submit_review: id }] = await h.as(people.alice)("select eco_submit_review($1,4,'Sturdy','Held up well at our event')", [product]);
    await assert.rejects(h.as(people.alice)("select eco_submit_review($1,5,null,'Again please')", [product]), /duplicate key/);
    assert.equal((await h.as(null)("select count(*)::int n from eco_reviews"))[0].n, 0);
    await owner("update eco_reviews set status='approved' where id=$1", [id]);
    const [row] = await h.as(null)("select reviewer_name, is_verified from eco_reviews");
    assert.deepEqual(row, { reviewer_name: "alice", is_verified: true });
    await assert.rejects(h.as(null)("select user_id from eco_reviews"), /permission denied/);
    const [p] = await h.admin("select rating_average, rating_count from eco_products where id=$1", [product]);
    assert.deepEqual([n(p.rating_average), p.rating_count], [4, 1]);
    await h.as(people.alice)("update eco_reviews set status='hidden'");
    assert.equal((await h.admin("select status from eco_reviews"))[0].status, "approved");
  });
  test("the owner's dashboard adds up real orders", async () => {
    const [{ eco_dashboard: d }] = await owner("select eco_dashboard()");
    assert.ok(n(d.sales.total) > 0);
    assert.ok(d.best_sellers.length >= 1);
    await assert.rejects(h.as(people.alice)("select eco_dashboard()"), /NOT_ALLOWED/);
  });
  test("every change to products and orders is in the audit trail", async () => {
    const rows = await owner("select distinct entity from activity_logs where business_slug='kalai-eco-plates'");
    const entities = rows.map((r) => r.entity);
    for (const e of ["eco_products", "eco_product_variants", "eco_orders", "eco_coupons"]) assert.ok(entities.includes(e), e);
  });
  test("the owner's notes on an enquiry stay private from the customer who sent it", async () => {
    const [{ id }] = await h.admin(
      "insert into customer_enquiries (customer_id,business_slug,kind,name,email,phone,subject,message) values ($1,'kalai-eco-plates','quotation','Alice','a@b.cc','1234567','Bulk plates','5000 areca plates please') returning id",
      [people.alice],
    );
    await owner("insert into enquiry_notes (enquiry_id, note) values ($1,'Offered 4.20 a plate')", [id]);
    assert.equal((await owner("select note from enquiry_notes where enquiry_id=$1", [id]))[0].note, "Offered 4.20 a plate");
    assert.equal((await h.as(people.alice)("select * from customer_enquiries where id=$1", [id])).length, 1);
    assert.equal((await h.as(people.alice)("select * from enquiry_notes")).length, 0);
    await assert.rejects(h.as(people.alice)("insert into enquiry_notes (enquiry_id, note) values ($1,'mine')", [id]), denied);
    await assert.rejects(h.as(null)("select * from enquiry_notes"), denied);
  });
});
