// Rules added in part 8: driver verification and the driver portal, vehicle papers, fuller pricing,
// payment policy, staff notifications and notes, super admin overrides, reports, and reminders.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { before, describe, test } from "node:test";
import { approveDriver, createDatabase } from "./harness.mjs";

let h, people, sedan, vehicle, spare, driver, driver2, newDriver;
const denied = /permission denied|row-level security/;
const day = (days, hour = 9) => {
  const date = new Date(Date.now() + days * 86_400_000);
  return `${date.toISOString().slice(0, 10)}T${String(hour).padStart(2, "0")}:00:00+05:30`;
};
const service = (sql, params = []) =>
  h.db.transaction(async (tx) => {
    await tx.exec("set local role service_role");
    return (await tx.query(sql, params)).rows;
  });
const route = { distance_km: 100, duration_minutes: 120, polyline: "abc", pickup_lat: 13.08, pickup_lng: 80.27, drop_lat: 12.97, drop_lng: 79.15 };
const notices = async (who, type) => (await h.as(people[who])("select * from notifications where type=$1", [type])).length;

async function book(user, options = {}) {
  const o = { vehicle, start: day(10), end: day(11), type: "round_trip", km: 100, pay: "pay_later", stops: [], ...options };
  const [row] = await h.as(user)(
    `select * from create_booking($1,$2,$3,'Pickup place','Drop place',$4,$5,$6,2,'Test Person','+91 90000 00000','t@example.com',null,$7,$8,1,$9)`,
    [randomUUID(), o.vehicle, o.type, o.start, o.end, o.km, o.pay, ["Passenger One"], o.stops],
  );
  return row;
}
const bookWithRoute = async (user, options = {}) => {
  const o = { start: day(10), end: day(11), pay: "online", ...options };
  const [row] = await service(
    `select * from create_booking_with_route($1,$2,$3,'round_trip','Pickup place','Drop place',$4,$5,2,'Test Person','+91 90000 00000','t@example.com',null,$6,$7,2,'{}',$8)`,
    [user, randomUUID(), vehicle, o.start, o.end, o.pay, ["Passenger One"], route],
  );
  return row;
};
const booking = async (id) => (await h.admin("select * from bookings where id=$1", [id]))[0];

before(async () => {
  h = await createDatabase();
  people = {};
  for (const name of ["alice", "bob", "carol", "dave", "driver", "driver2", "fresh", "root"])
    people[name] = await h.addUser(`${name}@example.com`, { full_name: name });
  await h.admin("select private.make_first_super_admin('root@example.com')");
  const admin = h.as(people.root);
  [sedan] = await h.admin("select id from vehicle_categories where name_en='Sedan'");
  vehicle = (await admin("insert into vehicles (category_id,name,seats,registration_number,status,model) values ($1,'Car A',4,'TEST-1','active','Dzire') returning id", [sedan.id]))[0].id;
  spare = (await admin("insert into vehicles (category_id,name,seats,registration_number,status) values ($1,'Car S',4,'TEST-9','active') returning id", [sedan.id]))[0].id;
  await admin("insert into vehicle_pricing (vehicle_id,model,rate,minimum_charge) values ($1,'per_km',10,0)", [vehicle]);
  await admin("insert into vehicle_pricing (vehicle_id,model,rate,minimum_charge) values ($1,'per_km',10,0)", [spare]);
  driver = (await admin("insert into drivers (full_name,phone,employee_code) values ('Driver One','+91 90000 00001','KD-001') returning id"))[0].id;
  driver2 = (await admin("insert into drivers (full_name,phone) values ('Driver Two','+91 90000 00002') returning id"))[0].id;
  newDriver = (await admin("insert into drivers (full_name,phone,email) values ('New Driver','+91 90000 00003','fresh@example.com') returning id"))[0].id;
  await admin("select link_driver_account($1,$2)", [driver, people.driver]);
  await admin("select link_driver_account($1,$2)", [driver2, people.driver2]);
  await admin("select link_driver_account($1,$2)", [newDriver, people.fresh]);
  for (const id of [driver, driver2]) await approveDriver(h, admin, id, people.root);
});

describe("structure", () => {
  test("new tables have row level security and nothing new is open to visitors", async () => {
    assert.deepEqual(await h.admin("select relname from pg_class where relnamespace='public'::regnamespace and relkind='r' and not relrowsecurity"), []);
    const fns = await h.admin("select proname from pg_proc where pronamespace='public'::regnamespace and has_function_privilege('anon', oid, 'execute') and proname not like 'eco\\_%'");
    assert.deepEqual(fns.map((r) => r.proname), ["vehicle_catalog"]);
  });
  test("server-only functions stay closed to signed-in people", async () => {
    for (const fn of ["send_trip_reminders", "quote_trip_for", "create_booking_with_route"]) {
      const [{ ok }] = await h.admin("select bool_or(has_function_privilege('authenticated', oid, 'execute')) ok from pg_proc where proname=$1", [fn]);
      assert.equal(ok, false, fn);
    }
  });
});

describe("driver verification", () => {
  test("a new driver waits for verification and cannot be given trips", async () => {
    assert.equal((await h.admin("select status, is_active from drivers where id=$1", [newDriver]))[0].status, "pending_verification");
    const b = await book(people.alice, { start: day(30), end: day(31) });
    await assert.rejects(h.as(people.root)("select assign_booking($1,$2,$3)", [b.id, vehicle, newDriver]), /DRIVER_UNSUITABLE/);
    await h.as(people.root)("select cancel_booking($1)", [b.id]);
    // The driver can still sign in and see where they stand, but has no trip actions.
    const [{ me }] = await h.as(people.fresh)("select driver_self() me");
    assert.equal(me.status, "pending_verification");
    assert.equal((await h.as(people.fresh)("select * from driver_trips()")).length, 0);
  });
  test("approval needs a valid licence that staff have checked", async () => {
    const admin = h.as(people.root);
    await assert.rejects(admin("select set_driver_status($1,'active')", [newDriver]), /LICENCE_NEEDED/);
    await admin("insert into driver_profiles (driver_id,licence_number,licence_expiry) values ($1,'TN-1','2020-01-01')", [newDriver]);
    await assert.rejects(admin("select set_driver_status($1,'active')", [newDriver]), /LICENCE_EXPIRED/);
    await admin("update driver_profiles set licence_expiry=current_date+400 where driver_id=$1", [newDriver]);
    await assert.rejects(admin("select set_driver_status($1,'active')", [newDriver]), /LICENCE_NOT_VERIFIED/);
    const [doc] = await admin("insert into driver_documents (driver_id,kind,file_path,uploaded_by) values ($1,'licence',$2,$3) returning id", [newDriver, `${newDriver}/l.pdf`, people.root]);
    await assert.rejects(admin("select review_driver_document($1,'rejected')", [doc.id]), /REASON_NEEDED/);
    await admin("select review_driver_document($1,'rejected','Photo is blurred')", [doc.id]);
    assert.equal(await notices("fresh", "driver_document_rejected"), 1);
    await assert.rejects(admin("select set_driver_status($1,'active')", [newDriver]), /LICENCE_NOT_VERIFIED/);
    await admin("select review_driver_document($1,'approved')", [doc.id]);
    await admin("select set_driver_status($1,'active')", [newDriver]);
    const [row] = await h.admin("select status, is_active, verified_by from drivers where id=$1", [newDriver]);
    assert.deepEqual([row.status, row.is_active, row.verified_by], ["active", true, people.root]);
    assert.equal(await notices("fresh", "driver_status_active"), 1);
  });
  test("only the owner verifies drivers, and status cannot be written directly", async () => {
    for (const who of ["alice", "driver", "driver2"]) {
      await assert.rejects(h.as(people[who])("select set_driver_status($1,'suspended','No reason given')", [newDriver]), /NOT_ALLOWED|permission denied/, who);
    }
    await assert.rejects(h.as(people.root)("update drivers set status='active' where id=$1", [newDriver]), denied);
    await assert.rejects(h.as(people.root)("update drivers set is_active=true where id=$1", [newDriver]), denied);
    await assert.rejects(h.as(people.driver)("insert into driver_documents (driver_id,kind,file_path,uploaded_by) values ($1,'other','x/y.pdf',$2)", [driver, people.driver]), denied);
  });
  test("drivers see only their own papers", async () => {
    assert.equal((await h.as(people.fresh)("select * from driver_documents")).length, 1);
    assert.equal((await h.as(people.driver2)("select * from driver_documents where driver_id=$1", [newDriver])).length, 0);
    assert.equal((await h.as(people.alice)("select * from driver_documents")).length, 0);
  });
  test("suspending a driver needs a reason, ends their trip access, and frees trips not yet started", async () => {
    const admin = h.as(people.root);
    const b = await book(people.alice, { start: day(32), end: day(33) });
    await admin("select assign_booking($1,$2,$3)", [b.id, vehicle, newDriver]);
    assert.equal(await notices("fresh", "trip_assigned"), 1);
    await assert.rejects(admin("select set_driver_status($1,'suspended')", [newDriver]), /REASON_NEEDED/);
    const staffBefore = await notices("root", "staff_driver_removed");
    await admin("select set_driver_status($1,'suspended','Repeated late arrivals')", [newDriver]);
    assert.equal((await booking(b.id)).status, "vehicle_assigned");
    assert.equal(await notices("root", "staff_driver_removed"), staffBefore + 1);
    assert.equal(await notices("root", "staff_driver_removed"), 1);
    assert.equal((await h.as(people.fresh)("select * from driver_trips()")).length, 0);
    assert.equal((await h.as(people.fresh)("select driver_self() me"))[0].me.status, "suspended");
    await assert.rejects(h.as(people.fresh)("select driver_report_issue($1,'Something happened')", [b.id]), /NOT_FOUND/);
    await admin("select cancel_booking($1)", [b.id]);
  });
});

describe("vehicles", () => {
  test("vehicles closed to online booking stay off the catalogue but staff can still assign them", async () => {
    await h.as(people.root)("update vehicles set online_booking=false where id=$1", [spare]);
    const catalogue = await h.as(null)("select id, model from vehicle_catalog()");
    assert.deepEqual(catalogue.map((r) => r.id), [vehicle]);
    assert.equal(catalogue[0].model, "Dzire");
    await assert.rejects(book(people.alice, { vehicle: spare }), /VEHICLE_UNAVAILABLE/);
    const b = await book(people.alice, { start: day(40), end: day(41) });
    await h.as(people.root)("select assign_booking($1,$2,$3)", [b.id, spare, driver]);
    await h.as(people.root)("select cancel_booking($1)", [b.id]);
  });
  test("a vehicle whose insurance runs out before the trip cannot be booked or assigned", async () => {
    await h.as(people.root)("update vehicles set insurance_expiry=current_date+20 where id=$1", [vehicle]);
    await assert.rejects(book(people.alice, { start: day(25), end: day(26) }), /VEHICLE_UNAVAILABLE/);
    const ok = await book(people.alice, { start: day(5), end: day(6) });
    await h.as(people.root)("update vehicles set permit_expiry=current_date-1 where id=$1", [spare]);
    await assert.rejects(h.as(people.root)("select assign_booking($1,$2)", [ok.id, spare]), /VEHICLE_UNSUITABLE/);
    await h.as(people.root)("update vehicles set insurance_expiry=null where id=$1", [vehicle]);
    await h.as(people.root)("update vehicles set permit_expiry=null where id=$1", [spare]);
    await h.as(people.alice)("select cancel_booking($1)", [ok.id]);
  });
});

describe("pricing and trip types", () => {
  test("base fare, stops and a discount come before tax", async () => {
    await h.as(people.root)("update vehicle_pricing set base_fare=200, per_stop_charge=50, discount_percent=10 where vehicle_id=$1", [vehicle]);
    await h.as(people.root)("update company_settings set tax_percent=5");
    const b = await book(people.alice, { stops: ["Stop one", "Stop two"], start: day(12), end: day(13) });
    const row = await booking(b.id);
    const codes = Object.fromEntries(row.estimate.lines.map((l) => [l.code, Number(l.amount)]));
    // 200 base + 100 km × 10 + 2 stops × 50 = 1300, minus 10% = 1170, plus 5% tax = 1228.50
    assert.deepEqual(codes, { base_fare: 200, per_km: 1000, stops: 100, discount: -130, tax: 58.5 });
    assert.equal(Number(row.estimated_total), 1228.5);
    await h.as(people.alice)("select cancel_booking($1)", [b.id]);
    await h.as(people.root)("update vehicle_pricing set base_fare=0, per_stop_charge=0, discount_percent=0 where vehicle_id=$1", [vehicle]);
    await h.as(people.root)("update company_settings set tax_percent=0");
  });
  test("references run in order with the year", async () => {
    const a = await book(people.bob, { start: day(14), end: day(15) });
    const b = await book(people.bob, { start: day(16), end: day(17) });
    assert.match(a.reference, /^KLT-\d{4}-\d{6}$/);
    assert.equal(Number(b.reference.slice(-6)), Number(a.reference.slice(-6)) + 1);
    for (const x of [a, b]) await h.as(people.bob)("select cancel_booking($1)", [x.id]);
  });
  test("staff can switch trip types off", async () => {
    await h.as(people.root)("update company_settings set disabled_trip_types='{outstation}'");
    await assert.rejects(book(people.alice, { type: "outstation" }), /TRIP_TYPE_UNAVAILABLE/);
    await h.as(people.root)("update company_settings set disabled_trip_types='{}'");
    // Only the owner changes settings.
    assert.equal((await h.as(people.alice)("update company_settings set disabled_trip_types='{one_way}' returning id")).length, 0);
  });
});

describe("payment policy", () => {
  test("an advance first, then the remaining balance once confirmed", async () => {
    await h.as(people.root)("update company_settings set online_payment_enabled=true, payment_policy='advance', advance_percent=25");
    const b = await bookWithRoute(people.alice, { start: day(18), end: day(19) });
    assert.equal((await booking(b.id)).status, "awaiting_payment");
    const [{ s }] = await h.as(people.alice)("select payment_summary($1) s", [b.id]);
    assert.equal(Number(s.due_online), 250);
    await service("select save_payment_order($1,$2,'order_a1',250)", [b.id, people.alice]);
    await service("select record_online_payment('order_a1','pay_a1',250)");
    assert.equal((await booking(b.id)).status, "pending");
    assert.equal((await booking(b.id)).payment_status, "partially_paid");
    assert.equal((await h.as(people.alice)("select payment_summary($1) s", [b.id]))[0].s.due_online, null);
    await h.as(people.root)("select confirm_booking($1)", [b.id]);
    assert.equal(Number((await h.as(people.alice)("select payment_summary($1) s", [b.id]))[0].s.due_online), 750);
    await h.as(people.root)("select cancel_booking($1)", [b.id]);
  });
  test("pay after confirmation: the booking waits for staff, then the full amount is due", async () => {
    await h.as(people.root)("update company_settings set payment_policy='after_confirmation'");
    const b = await bookWithRoute(people.alice, { start: day(20), end: day(21) });
    assert.equal((await booking(b.id)).status, "pending");
    assert.equal((await h.as(people.alice)("select payment_summary($1) s", [b.id]))[0].s.due_online, null);
    await h.as(people.root)("select confirm_booking($1)", [b.id]);
    assert.equal(Number((await h.as(people.alice)("select payment_summary($1) s", [b.id]))[0].s.due_online), 1000);
    await h.as(people.root)("select cancel_booking($1)", [b.id]);
    await h.as(people.root)("update company_settings set payment_policy='full', online_payment_enabled=false");
  });
  test("only the owner starts refunds, always with a reason", async () => {
    const [p] = await h.admin("select id from payments where provider_reference='pay_a1'");
    await assert.rejects(h.as(people.alice)("select request_refund($1,10,'Goodwill')", [p.id]), /NOT_ALLOWED/);
    await assert.rejects(h.as(people.root)("select request_refund($1,10,'')", [p.id]), /REASON_NEEDED/);
    const [{ r }] = await h.as(people.root)("select request_refund($1,10,'Goodwill') r", [p.id]);
    assert.ok(r.id);
  });
});

describe("staff notifications, notes and overrides", () => {
  test("every new booking reaches the owner and nobody else", async () => {
    const before = await notices("root", "staff_new_booking");
    const b = await book(people.alice, { start: day(22), end: day(23) });
    assert.equal(await notices("root", "staff_new_booking"), before + 1);
    assert.equal(await notices("driver", "staff_new_booking"), 0);
    assert.equal(await notices("alice", "staff_new_booking"), 0);
    await h.as(people.alice)("select cancel_booking($1)", [b.id]);
    assert.ok((await notices("root", "staff_booking_cancelled")) > 0);
  });
  test("internal notes are for the owner only; information requests reach the customer", async () => {
    const b = await book(people.alice, { start: day(24), end: day(25) });
    await h.as(people.root)("select add_booking_note($1,'Called the customer')", [b.id]);
    await assert.rejects(h.as(people.alice)("select add_booking_note($1,'Hello there')", [b.id]), /NOT_ALLOWED/);
    assert.equal((await h.as(people.alice)("select * from booking_notes")).length, 0);
    assert.equal((await h.as(people.root)("select * from booking_notes where booking_id=$1", [b.id])).length, 1);
    await h.as(people.root)("select request_booking_info($1,'Please share the flight number')", [b.id]);
    const history = await h.as(people.alice)("select status, note from booking_status_history where booking_id=$1 order by id", [b.id]);
    assert.deepEqual(history.at(-1), { status: "pending", note: "Please share the flight number" });
    assert.equal(await notices("alice", "booking_info_requested"), 1);
    await h.as(people.alice)("select cancel_booking($1)", [b.id]);
  });
  test("only the owner overrides, always with a reason that is kept", async () => {
    const b = await book(people.alice, { start: day(26), end: day(27) });
    await h.as(people.root)("select assign_booking($1,$2,$3)", [b.id, vehicle, driver]);
    await assert.rejects(h.as(people.alice)("select override_booking($1,'cancelled','Customer phoned to cancel')", [b.id]), /NOT_ALLOWED/);
    await assert.rejects(h.as(people.root)("select override_booking($1,'cancelled','short')", [b.id]), /REASON_NEEDED/);
    await h.as(people.root)("select override_booking($1,'cancelled','Customer phoned to cancel')", [b.id]);
    assert.equal((await booking(b.id)).status, "cancelled");
    assert.equal((await h.admin("select count(*)::int n from booking_assignments where booking_id=$1 and is_active", [b.id]))[0].n, 0);
    const [log] = await h.as(people.root)("select * from activity_logs where action='override' and entity_id=$1", [b.id]);
    assert.equal(log.reason, "Customer phoned to cancel");
    assert.equal(log.actor_id, people.root);
    assert.ok((await notices("driver", "trip_cancelled")) > 0);
    // Payments are never touched by an override.
    await assert.rejects(h.as(people.root)("select override_booking($1,'trip_started','Driver forgot to press start')", [b.id]), /INVALID_INPUT/);
  });
  test("reassigning tells both drivers; a decline is kept and reaches staff", async () => {
    const admin = h.as(people.root);
    const b = await book(people.carol, { start: day(28), end: day(29) });
    await admin("select assign_booking($1,$2,$3)", [b.id, vehicle, driver]);
    await admin("select assign_booking($1,$2,$3)", [b.id, vehicle, driver2]);
    assert.equal(await notices("driver", "trip_unassigned"), 1);
    const before = await notices("root", "staff_driver_declined");
    await h.as(people.driver2)("select driver_decline_trip($1,'Family function')", [b.id]);
    assert.equal(await notices("root", "staff_driver_declined"), before + 1);
    const mine = await h.as(people.driver2)("select reason from assignment_declines");
    assert.deepEqual(mine.map((r) => r.reason), ["Family function"]);
    assert.equal((await h.as(people.driver)("select * from assignment_declines")).length, 0);
    assert.equal((await h.as(people.alice)("select * from assignment_declines")).length, 0);
    await admin("select cancel_booking($1)", [b.id]);
  });
  test("drivers report problems only on their own trips", async () => {
    const admin = h.as(people.root);
    const b = await book(people.carol, { start: day(34), end: day(35) });
    await admin("select assign_booking($1,$2,$3)", [b.id, vehicle, driver]);
    await assert.rejects(h.as(people.driver2)("select driver_report_issue($1,'Not my trip at all')", [b.id]), /NOT_FOUND/);
    await assert.rejects(h.as(people.driver)("select driver_report_issue($1,'no')", [b.id]), /INVALID_INPUT/);
    await h.as(people.driver)("select driver_report_issue($1,'Customer asked for a different pickup')", [b.id]);
    assert.ok((await notices("root", "staff_trip_issue")) > 0);
    const [note] = await admin("select kind, author_id from booking_notes where booking_id=$1", [b.id]);
    assert.deepEqual([note.kind, note.author_id], ["driver_issue", people.driver]);
    await admin("select cancel_booking($1)", [b.id]);
  });
});

describe("reports and reminders", () => {
  test("reports respect business scope", async () => {
    const [{ r: eco }] = await h.as(people.root)("select admin_report(current_date-1,current_date+1,'kalai-eco-plates') r");
    assert.equal(eco.travel, null);
    assert.equal(eco.new_customers, null);
    const [{ r: all }] = await h.as(people.root)("select admin_report(current_date-1,current_date+1) r");
    assert.ok(all.travel.conversion.created > 0);
    assert.ok(Array.isArray(all.travel.vehicle_utilization));
    assert.ok(all.travel.cancellations.count > 0);
    await assert.rejects(h.as(people.alice)("select booking_status_counts()"), /NOT_ALLOWED/);
    const [{ c }] = await h.as(people.root)("select booking_status_counts() c");
    assert.ok(c.total > 0);
  });
  test("reminders go out once for trips within a day", async () => {
    const start = new Date(Date.now() + 5 * 3.6e6).toISOString(), end = new Date(Date.now() + 9 * 3.6e6).toISOString();
    const b = await book(people.dave, { start, end });
    await h.as(people.root)("select assign_booking($1,$2,$3)", [b.id, vehicle, driver]);
    await assert.rejects(h.as(people.root)("select send_trip_reminders()"), denied);
    assert.equal((await service("select send_trip_reminders() n"))[0].n, 1);
    assert.equal((await service("select send_trip_reminders() n"))[0].n, 0);
    assert.equal(await notices("dave", "booking_reminder"), 1);
    assert.equal(await notices("driver", "trip_reminder"), 1);
  });
});
