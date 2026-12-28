// Rules added in part 6: verified routes, tax, online payments, refunds, cancellation,
// the driver's progress, live location, and notification choices.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { before, describe, test } from "node:test";
import { approveDriver, createDatabase } from "./harness.mjs";

let h, people, vehicle, driver, driver2;
const denied = /permission denied|row-level security/;
const day = (days, hour = 9) => {
  const date = new Date(Date.now() + days * 86_400_000);
  return `${date.toISOString().slice(0, 10)}T${String(hour).padStart(2, "0")}:00:00+05:30`;
};
/** Runs SQL as the website's server does: the service role, which skips row rules but not grants. */
const service = (sql, params = []) =>
  h.db.transaction(async (tx) => {
    await tx.exec("set local role service_role");
    return (await tx.query(sql, params)).rows;
  });
const route = { distance_km: 120, duration_minutes: 150, polyline: "abc", pickup_lat: 13.08, pickup_lng: 80.27, drop_lat: 12.97, drop_lng: 79.15 };

async function book(user, options = {}) {
  const o = { start: day(10), end: day(11), type: "round_trip", km: 120, pay: "pay_later", ...options };
  const [row] = await h.as(user)(
    `select * from create_booking($1,$2,$3,'Pickup place','Drop place',$4,$5,$6,2,'Test Person','+91 90000 00000','t@example.com',null,$7,$8,1,'{}')`,
    [randomUUID(), vehicle, o.type, o.start, o.end, o.km, o.pay, ["Passenger One"]],
  );
  return row;
}
async function bookWithRoute(user, options = {}) {
  const o = { start: day(10), end: day(11), pay: "online", ...options };
  const [row] = await service(
    `select * from create_booking_with_route($1,$2,$3,'round_trip','Pickup place','Drop place',$4,$5,2,'Test Person','+91 90000 00000','t@example.com',null,$6,$7,2,'{"Stop one"}',$8)`,
    [user, randomUUID(), vehicle, o.start, o.end, o.pay, ["Passenger One"], route],
  );
  return row;
}
const booking = async (id) => (await h.admin("select * from bookings where id=$1", [id]))[0];

before(async () => {
  h = await createDatabase();
  people = {};
  for (const name of ["alice", "bob", "driver", "driver2", "root"]) people[name] = await h.addUser(`${name}@example.com`, { full_name: name });
  await h.admin("select private.make_first_super_admin('root@example.com')");
  const admin = h.as(people.root);
  const [sedan] = await h.admin("select id from vehicle_categories where name_en='Sedan'");
  vehicle = (await admin("insert into vehicles (category_id,name,seats,registration_number,status) values ($1,'Car A',4,'TEST-1','active') returning id", [sedan.id]))[0].id;
  await admin("insert into vehicle_pricing (vehicle_id,model,rate,minimum_charge,driver_allowance_per_day) values ($1,'per_km',10,500,300)", [vehicle]);
  driver = (await admin("insert into drivers (full_name,phone) values ('Driver One','+91 90000 00001') returning id"))[0].id;
  driver2 = (await admin("insert into drivers (full_name,phone) values ('Driver Two','+91 90000 00002') returning id"))[0].id;
  await admin("select link_driver_account($1,$2)", [driver, people.driver]);
  await admin("select link_driver_account($1,$2)", [driver2, people.driver2]);
  for (const id of [driver, driver2]) await approveDriver(h, admin, id, people.root);
});

describe("structure", () => {
  test("new tables have row level security and nothing new is open to visitors", async () => {
    assert.deepEqual(await h.admin("select relname from pg_class where relnamespace='public'::regnamespace and relkind='r' and not relrowsecurity"), []);
    const fns = await h.admin("select proname from pg_proc where pronamespace='public'::regnamespace and has_function_privilege('anon', oid, 'execute') and proname not like 'eco\\_%'");
    assert.deepEqual(fns.map((r) => r.proname), ["vehicle_catalog"]);
  });
  test("server-only functions are closed to customers and staff", async () => {
    for (const fn of ["create_booking_with_route", "quote_trip_for", "save_payment_order", "record_online_payment", "record_payment_failure", "update_refund"]) {
      const [{ ok }] = await h.admin("select bool_or(has_function_privilege('authenticated', oid, 'execute')) ok from pg_proc where proname=$1", [fn]);
      assert.equal(ok, false, fn);
    }
  });
  test("customers cannot read webhook events or write payment records", async () => {
    const alice = h.as(people.alice);
    await assert.rejects(alice("select * from payment_webhook_events"), denied);
    await assert.rejects(alice("select * from driver_location_updates"), denied);
    const [b] = await h.admin("select id from bookings limit 1").then((r) => r.length ? r : [{ id: randomUUID() }]);
    await assert.rejects(alice("insert into payment_orders (booking_id,customer_id,provider_order_id,amount) values ($1,$2,'order_x',1)", [b.id, people.alice]), denied);
    await assert.rejects(alice("update refunds set status='processed'"), denied);
  });
});

describe("fares and trip types", () => {
  test("tax is added on top, from the settings", async () => {
    await h.admin("update company_settings set tax_percent=5, tax_label='GST'");
    const [{ f }] = await h.as(people.alice)("select quote_trip($1,'round_trip',$2,$3,120,2) f", [vehicle, day(20), day(21)]);
    // 2 days x 300 allowance + 120 km x 10 = 1800, plus 5% = 90.
    assert.equal(Number(f.subtotal), 1800);
    assert.equal(Number(f.tax), 90);
    assert.equal(Number(f.total), 1890);
    assert.ok(f.lines.some((l) => l.code === "tax" && l.label === "GST"));
    await h.admin("update company_settings set tax_percent=0");
  });
  test("airport transfers only when switched on", async () => {
    await assert.rejects(book(people.alice, { type: "airport", start: day(30), end: null }), /TRIP_TYPE_UNAVAILABLE/);
    await h.admin("update company_settings set airport_transfers_enabled=true");
    const b = await book(people.alice, { type: "airport", start: day(30), end: null });
    assert.equal((await booking(b.id)).trip_type, "airport");
    await h.as(people.alice)("select cancel_booking($1)", [b.id]);
  });
  test("luggage and stops are kept", async () => {
    const b = await bookWithRoute(people.alice, { pay: "pay_later", start: day(40), end: day(41) });
    const saved = await booking(b.id);
    assert.equal(saved.luggage_bags, 2);
    assert.deepEqual(saved.stops, ["Stop one"]);
    assert.equal(saved.route_source, "maps");
    assert.equal(saved.distance_km, 120);
    await h.as(people.alice)("select cancel_booking($1)", [b.id]);
  });
});

describe("online payments", () => {
  test("not possible until switched on", async () => {
    await assert.rejects(book(people.alice, { pay: "online", start: day(12), end: day(13) }), /PAYMENT_METHOD_UNAVAILABLE/);
    await h.admin("update company_settings set online_payment_enabled=true");
  });
  test("a typed distance cannot be paid before staff confirm the price", async () => {
    const b = await book(people.alice, { pay: "online", start: day(14), end: day(15) });
    assert.equal((await booking(b.id)).status, "pending");
    const [{ s }] = await h.as(people.alice)("select payment_summary($1) s", [b.id]);
    assert.equal(s.due_online, null);
    await h.as(people.root)("select confirm_booking($1)", [b.id]);
    const [{ s: after }] = await h.as(people.alice)("select payment_summary($1) s", [b.id]);
    assert.equal(Number(after.due_online), 1800);
    await h.as(people.alice)("select cancel_booking($1)", [b.id]);
  });
  test("a measured route can be paid at once, exactly once, for exactly the amount due", async () => {
    const b = await bookWithRoute(people.alice, { start: day(16), end: day(17) });
    assert.equal((await booking(b.id)).status, "awaiting_payment");
    await assert.rejects(h.as(people.bob)("select payment_summary($1)", [b.id]), /NOT_FOUND/);
    await assert.rejects(service("select save_payment_order($1,$2,'order_1',999)", [b.id, people.alice]), /AMOUNT_CHANGED/);
    await assert.rejects(service("select save_payment_order($1,$2,'order_1',1800)", [b.id, people.bob]), /NOT_FOUND/);
    await service("select save_payment_order($1,$2,'order_1',1800)", [b.id, people.alice]);
    await assert.rejects(service("select record_online_payment('order_1','pay_1',100)"), /AMOUNT_MISMATCH/);
    assert.equal((await service("select record_online_payment('order_1','pay_1',1800) r"))[0].r, "recorded");
    assert.equal((await service("select record_online_payment('order_1','pay_1',1800) r"))[0].r, "already_recorded");
    const saved = await booking(b.id);
    assert.equal(saved.status, "pending");
    assert.equal(saved.payment_status, "paid");
    assert.equal((await h.admin("select count(*)::int n from payments where booking_id=$1", [b.id]))[0].n, 1);
    assert.equal((await h.as(people.alice)("select * from payment_orders where booking_id=$1", [b.id]))[0].status, "paid");
    assert.equal((await h.as(people.bob)("select * from payment_orders")).length, 0);
    assert.ok((await h.as(people.alice)("select * from notifications where type='payment_received'")).length >= 1);
    const [{ s }] = await h.as(people.alice)("select payment_summary($1) s", [b.id]);
    assert.equal(s.due_online, null);
  });
  test("a failed attempt can be retried", async () => {
    const b = await bookWithRoute(people.alice, { start: day(18), end: day(19) });
    await service("select save_payment_order($1,$2,'order_2',1800)", [b.id, people.alice]);
    await service("select record_payment_failure('order_2','pay_2','Card declined')");
    assert.equal((await booking(b.id)).status, "payment_failed");
    await service("select save_payment_order($1,$2,'order_3',1800)", [b.id, people.alice]);
    await service("select record_online_payment('order_3','pay_3',1800)");
    assert.equal((await booking(b.id)).status, "pending");
    // A late failure for a paid order changes nothing.
    assert.equal((await service("select record_payment_failure('order_3','pay_x','late') r"))[0].r, "already_paid");
  });
});

describe("refunds", () => {
  test("only travel staff start them, never more than was paid", async () => {
    const [p] = await h.admin("select id, booking_id from payments where provider_reference='pay_1'");
    await assert.rejects(h.as(people.alice)("select request_refund($1,100,'Not mine')", [p.id]), /NOT_ALLOWED|permission denied/);
    await assert.rejects(h.as(people.root)("select request_refund($1,5000,'Too much')", [p.id]), /REFUND_TOO_LARGE/);
    const [{ r }] = await h.as(people.root)("select request_refund($1,800,'Part refund') r", [p.id]);
    assert.equal(r.method, "online");
    assert.equal(r.provider_payment_id, "pay_1");
    assert.equal((await booking(p.booking_id)).payment_status, "refund_pending");
    await service("select update_refund($1,'rfnd_1','processed')", [r.id]);
    assert.equal((await booking(p.booking_id)).payment_status, "partially_refunded");
    // A processed refund stays processed, even if a late message says otherwise.
    await service("select update_refund(null,'rfnd_1','failed','late')");
    assert.equal((await h.admin("select status from refunds where id=$1", [r.id]))[0].status, "processed");
    await assert.rejects(h.as(people.root)("select request_refund($1,1001,'Too much')", [p.id]), /REFUND_TOO_LARGE/);
    const [{ r: rest }] = await h.as(people.root)("select request_refund($1,1000,'Rest') r", [p.id]);
    await service("select update_refund($1,'rfnd_2','processed')", [rest.id]);
    assert.equal((await booking(p.booking_id)).payment_status, "refunded");
    assert.equal((await h.as(people.alice)("select * from refunds where booking_id=$1", [p.booking_id])).length, 2);
    assert.equal((await h.as(people.bob)("select * from refunds")).length, 0);
  });
});

describe("cancelling", () => {
  test("free while waiting, a fee after confirmation, and a request after the cut-off", async () => {
    await h.admin("update company_settings set cancellation_fee_percent=10, cancellation_cutoff_hours=24");
    const alice = h.as(people.alice);
    const free = await book(people.alice, { start: day(20), end: day(21) });
    assert.deepEqual((await alice("select cancellation_quote($1) q", [free.id]))[0].q, { action: "cancel", fee: 0 });

    const later = await book(people.alice, { start: day(22), end: day(23) });
    await h.as(people.root)("select confirm_booking($1)", [later.id]);
    assert.equal(Number((await alice("select cancellation_quote($1) q", [later.id]))[0].q.fee), 180);
    await alice("select cancel_booking($1,'Plans changed')", [later.id]);
    assert.equal(Number((await booking(later.id)).cancellation_fee), 180);

    const soon = await book(people.alice, { start: new Date(Date.now() + 5 * 3.6e6).toISOString(), end: new Date(Date.now() + 9 * 3.6e6).toISOString() });
    await h.as(people.root)("select confirm_booking($1)", [soon.id]);
    assert.equal((await alice("select cancellation_quote($1) q", [soon.id]))[0].q.action, "request");
    await assert.rejects(alice("select cancel_booking($1)", [soon.id]), /TOO_LATE_TO_CANCEL/);
    await assert.rejects(h.as(people.bob)("select request_cancellation($1,'x')", [soon.id]), /NOT_FOUND/);
    await alice("select request_cancellation($1,'Flight changed')", [soon.id]);
    assert.equal((await booking(soon.id)).status, "cancellation_requested");
    await assert.rejects(alice("select decline_cancellation($1)", [soon.id]), /NOT_ALLOWED/);
    await h.as(people.root)("select decline_cancellation($1,'Too late')", [soon.id]);
    assert.equal((await booking(soon.id)).status, "confirmed");
    await h.as(people.root)("select cancel_booking($1)", [soon.id]);
    await h.admin("update company_settings set cancellation_fee_percent=0");
  });
});

describe("the driver's progress and live location", () => {
  test("steps in order, location only for the assigned driver on duty, shown to the customer near pickup", async () => {
    const start = new Date(Date.now() + 3 * 3.6e6).toISOString();
    const b = await bookWithRoute(people.alice, { pay: "pay_later", start, end: new Date(Date.now() + 8 * 3.6e6).toISOString() });
    const admin = h.as(people.root), mine = h.as(people.driver), other = h.as(people.driver2), alice = h.as(people.alice);
    const point = (lat, lng, secondsAgo = 0) => JSON.stringify([{ lat, lng, at: new Date(Date.now() - secondsAgo * 1000).toISOString(), accuracy: 12, heading: 90, speed: 30 }]);
    await admin("select assign_booking($1,$2,$3)", [b.id, vehicle, driver]);
    await assert.rejects(mine("select driver_report_locations('platform-test-device-1',$1)", [point(13.0, 80.2)]), /NOT_ON_DUTY/);
    await mine("select driver_start_duty('platform-test-device-1','web')");
    await other("select driver_start_duty('platform-test-device-2','web')");
    await mine("select driver_update_trip($1,'driver_accepted')", [b.id]);
    await assert.rejects(other("select driver_report_locations('platform-test-device-1',$1)", [point(13.0, 80.2)]), /DEVICE_REPLACED/);
    const [{ r: bad }] = await mine("select driver_report_locations('platform-test-device-1',$1) r", [point(200, 80.2)]);
    assert.equal(bad.accepted, 0);
    const [{ r: good }] = await mine("select driver_report_locations('platform-test-device-1',$1) r", [point(13.05, 80.25, 1)]);
    assert.equal(good.accepted, 1);
    assert.equal(good.trip, b.id);
    const [{ r: again }] = await mine("select driver_report_locations('platform-test-device-1',$1) r", [point(13.05, 80.25, 1)]);
    assert.equal(again.accepted, 0, "the same reading twice");
    const [{ t: before }] = await alice("select trip_tracking($1) t", [b.id]);
    assert.equal(before.visible, false);
    assert.equal(before.location, null);
    await mine("select driver_update_trip($1,'driver_en_route')", [b.id]);
    const [{ t: early }] = await alice("select trip_tracking($1) t", [b.id]);
    assert.equal(early.visible, false, "three hours before pickup is outside the 30-minute window");
    await admin("select set_tracking_override($1,true)", [b.id]);
    const [{ t }] = await alice("select trip_tracking($1) t", [b.id]);
    assert.equal(t.visible, true);
    assert.equal(Number(t.location.lat), 13.05);
    assert.equal(t.polyline, "abc");
    await assert.rejects(h.as(people.bob)("select trip_tracking($1)", [b.id]), /NOT_FOUND/);
    assert.equal((await admin("select trip_tracking($1) t", [b.id]))[0].t.visible, true);
    await assert.rejects(mine("select driver_update_trip($1,'trip_completed')", [b.id]), /INVALID_STATUS/);
    await assert.rejects(mine("select driver_end_duty()"), /TRIP_IN_PROGRESS/);
    await mine("select driver_update_trip($1,'driver_arrived')", [b.id]);
    await mine("select driver_update_trip($1,'trip_started')", [b.id]);
    await mine("select driver_update_trip($1,'trip_completed')", [b.id]);
    const [{ t: after }] = await alice("select trip_tracking($1) t", [b.id]);
    assert.equal(after.visible, false);
    assert.equal(after.ended, true);
    await mine("select driver_end_duty()");
    await other("select driver_end_duty()");
    await assert.rejects(mine("select driver_report_locations('platform-test-device-1',$1)", [point(13.0, 80.2)]), /NOT_ON_DUTY/);
  });
  test("a driver can hand a trip back, and it returns to staff", async () => {
    const b = await book(people.alice, { start: day(60), end: day(61) });
    await h.as(people.root)("select assign_booking($1,$2,$3)", [b.id, vehicle, driver2]);
    await assert.rejects(h.as(people.driver)("select driver_decline_trip($1)", [b.id]), /NOT_FOUND/);
    await h.as(people.driver2)("select driver_decline_trip($1,'Unwell')", [b.id]);
    const saved = await booking(b.id);
    assert.equal(saved.status, "vehicle_assigned");
    assert.match(saved.status_note, /Unwell/);
    assert.equal((await h.admin("select driver_id from booking_assignments where booking_id=$1 and is_active", [b.id]))[0].driver_id, null);
    assert.equal((await h.as(people.driver2)("select * from driver_trips() where id=$1", [b.id])).length, 0);
  });
});

describe("notification choices", () => {
  test("switching a kind off stops it, and nobody sees another person's choices", async () => {
    const bob = h.as(people.bob);
    await bob("insert into notification_preferences (user_id, booking) values ($1, false)", [people.bob]);
    await assert.rejects(bob("insert into notification_preferences (user_id) values ($1)", [people.alice]), denied);
    const b = await book(people.bob, { start: day(70), end: day(71) });
    assert.equal((await bob("select * from notifications where type like 'booking%'")).length, 0);
    await bob("update notification_preferences set booking=true");
    await h.as(people.root)("select confirm_booking($1)", [b.id]);
    assert.equal((await bob("select * from notifications where type='booking_confirmed'")).length, 1);
    assert.equal((await h.as(people.alice)("select * from notification_preferences")).length, 0);
  });
  test("customers may add an address but still cannot change their status", async () => {
    const alice = h.as(people.alice);
    await alice("update profiles set address='12 Main Road' where id=$1", [people.alice]);
    await assert.rejects(alice("update profiles set status='disabled' where id=$1", [people.alice]), denied);
  });
});
