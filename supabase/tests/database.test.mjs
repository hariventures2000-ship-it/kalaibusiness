import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { before, describe, test } from "node:test";
import { approveDriver, createDatabase } from "./harness.mjs";

let h, people, vehicle, bigVehicle, driver, driver2;
const day = (days, hour = 9) => {
  const date = new Date(Date.now() + days * 86_400_000);
  return `${date.toISOString().slice(0, 10)}T${String(hour).padStart(2, "0")}:00:00+05:30`;
};
const denied = /permission denied|row-level security/;

async function book(user, options = {}) {
  const o = { vehicle, start: day(10), end: day(11), type: "round_trip", km: 200, seats: 3, pay: "pay_later", request: randomUUID(), ...options };
  const rows = await h.as(user)(
    `select * from create_booking($1,$2,$3,'Pickup place','Drop place',$4,$5,$6,$7,'Test Person','+91 90000 00000','t@example.com',null,$8,$9)`,
    [o.request, o.vehicle, o.type, o.start, o.end, o.km, o.seats, o.pay, ["Passenger One"]],
  );
  return rows[0];
}
const statusOf = async (id) => (await h.admin("select status from bookings where id=$1", [id]))[0].status;

before(async () => {
  h = await createDatabase();
  people = {};
  for (const name of ["alice", "bob", "driver", "driver2", "root"]) people[name] = await h.addUser(`${name}@example.com`, { full_name: name });
  await h.admin("select private.make_first_super_admin('root@example.com')");
  const admin = h.as(people.root);
  const [sedan] = await h.admin("select id from vehicle_categories where name_en='Sedan'");
  const add = async (name, seats, reg) =>
    (await admin("insert into vehicles (category_id,name,seats,registration_number,status) values ($1,$2,$3,$4,'active') returning id", [sedan.id, name, seats, reg]))[0].id;
  vehicle = await add("Car A", 4, "TEST-1");
  bigVehicle = await add("Car B", 7, "TEST-2");
  await admin("insert into vehicle_pricing (vehicle_id,model,rate,minimum_charge,driver_allowance_per_day) values ($1,'per_km',10,500,300)", [vehicle]);
  driver = (await admin("insert into drivers (full_name,phone) values ('Driver One','+91 90000 00001') returning id"))[0].id;
  driver2 = (await admin("insert into drivers (full_name,phone) values ('Driver Two','+91 90000 00002') returning id"))[0].id;
  await admin("select link_driver_account($1,$2)", [driver, people.driver]);
  await admin("select link_driver_account($1,$2)", [driver2, people.driver2]);
  for (const id of [driver, driver2]) await approveDriver(h, admin, id, people.root);
});

describe("structure", () => {
  test("every public table has row level security", async () => {
    const open = await h.admin("select relname from pg_class where relnamespace='public'::regnamespace and relkind='r' and not relrowsecurity");
    assert.deepEqual(open, []);
  });
  test("signed-out visitors can run only the catalogue functions", async () => {
    const rows = await h.admin("select proname from pg_proc where pronamespace='public'::regnamespace and has_function_privilege('anon', oid, 'execute') order by 1");
    assert.deepEqual(rows.map((r) => r.proname), ["eco_quote", "eco_search", "vehicle_catalog"]);
  });
  test("signed-out visitors read only public information", async () => {
    const rows = await h.admin("select relname from pg_class where relnamespace='public'::regnamespace and relkind='r' and has_table_privilege('anon', oid, 'select') order by 1");
    assert.deepEqual(rows.map((r) => r.relname), ["business_services", "businesses", "company_settings", "eco_banners", "eco_categories", "eco_pincodes", "eco_product_images",
      "eco_product_variants", "eco_products", "eco_store_settings", "project_images", "projects", "social_links", "testimonials"]);
  });
  test("every security definer function pins its search path", async () => {
    const rows = await h.admin("select proname from pg_proc where pronamespace in ('public'::regnamespace,'private'::regnamespace) and prosecdef and not coalesce(proconfig::text,'') like '%search_path%'");
    assert.deepEqual(rows, []);
  });
});

describe("accounts and roles", () => {
  test("sign-up can never choose a role", async () => {
    const id = await h.addUser("evil@example.com", { role: "SUPER_ADMIN", app_role: "ADMIN", full_name: "x" });
    assert.equal((await h.admin("select role from user_roles where user_id=$1", [id]))[0].role, "CUSTOMER");
  });
  test("customers cannot change roles, status, or email directly", async () => {
    const alice = h.as(people.alice);
    await assert.rejects(alice("update user_roles set role='SUPER_ADMIN'"), denied);
    await assert.rejects(alice("update profiles set status='active'"), denied);
    await assert.rejects(alice("update profiles set email='x@y.zz'"), denied);
    await assert.rejects(alice("insert into user_roles (user_id, role) values ($1,'SUPER_ADMIN')", [people.alice]), denied);
    assert.deepEqual(await alice("select role from user_roles"), [{ role: "CUSTOMER" }]);
  });
  test("Google sign-in keeps Google's name and picture, and nothing else", async () => {
    const pic = "https://lh3.googleusercontent.com/a/sample=s96-c";
    const id = await h.addUser("gita@example.com", { name: "Gita G", picture: pic, role: "ADMIN" });
    const [row] = await h.admin("select full_name, avatar_url from profiles where id=$1", [id]);
    assert.deepEqual(row, { full_name: "Gita G", avatar_url: pic });
    assert.equal((await h.admin("select role from user_roles where user_id=$1", [id]))[0].role, "CUSTOMER");
    const other = await h.addUser("hari@example.com", { full_name: "Hari", avatar_url: "https://evil.example/x.png" });
    assert.equal((await h.admin("select avatar_url from profiles where id=$1", [other]))[0].avatar_url, null);
    await assert.rejects(h.as(id)("update profiles set avatar_url='https://evil.example/x.png' where id=$1", [id]), denied);
  });
  test("linking Google later fills a missing name but keeps a chosen one", async () => {
    const pic = "https://lh3.googleusercontent.com/a/other";
    const blank = await h.addUser("blank@example.com", {});
    await h.admin("update auth.users set raw_user_meta_data=$2 where id=$1", [blank, { name: "From Google", picture: pic }]);
    assert.deepEqual((await h.admin("select full_name, avatar_url from profiles where id=$1", [blank]))[0], { full_name: "From Google", avatar_url: pic });
    const named = await h.addUser("named@example.com", { full_name: "Chosen Name" });
    await h.admin("update auth.users set raw_user_meta_data=$2 where id=$1", [named, { name: "Google Name", picture: pic }]);
    assert.equal((await h.admin("select full_name from profiles where id=$1", [named]))[0].full_name, "Chosen Name");
  });
  test("customers see and edit only their own profile", async () => {
    const alice = h.as(people.alice);
    assert.equal((await alice("select * from profiles")).length, 1);
    assert.equal((await alice("update profiles set full_name='Hacked' where id=$1 returning id", [people.bob])).length, 0);
    assert.equal((await alice("update profiles set full_name='Alice A' where id=$1 returning id", [people.alice])).length, 1);
  });
  test("there is one owner and no ADMIN role, even for the server", async () => {
    for (const who of ["alice", "driver"]) {
      const person = h.as(people[who]);
      await assert.rejects(person("select set_customer_status($1,'disabled')", [people.bob]), /NOT_ALLOWED/);
      await assert.rejects(person("select owner_dashboard()"), /NOT_ALLOWED/);
      await assert.rejects(person("select * from owner_customers()"), /NOT_ALLOWED/);
      assert.equal((await person("select * from activity_logs")).length, 0);
      assert.equal((await person("update company_settings set phone='123' returning id")).length, 0);
    }
    await assert.rejects(h.admin("update user_roles set role='ADMIN' where user_id=$1", [people.alice]), /user_roles_no_admin_role/);
    await assert.rejects(h.admin("update user_roles set role='SUPER_ADMIN' where user_id=$1", [people.alice]), /user_roles_single_owner/);
    assert.deepEqual(await h.admin("select 1 from pg_class where relname='admin_profiles' union all select 1 from pg_proc where proname='set_admin_account'"), []);
  });
  test("the owner can be created once, and only from the database itself", async () => {
    await assert.rejects(h.admin("select private.make_first_super_admin('alice@example.com')"), /only one/);
    assert.match((await h.admin("select private.make_first_super_admin('ROOT@example.com') r"))[0].r, /already the owner/);
    await assert.rejects(h.as(people.alice)("select private.make_first_super_admin('alice@example.com')"), denied);
    await assert.rejects(h.as(people.root)("select set_customer_status($1,'disabled')", [people.root]), /NOT_ALLOWED|CANNOT/);
  });
  test("a disabled owner account loses access at once", async () => {
    await h.admin("update profiles set status='disabled' where id=$1", [people.root]);
    assert.equal((await h.as(people.root)("select * from user_roles")).filter((r) => r.user_id !== people.root).length, 0);
    await assert.rejects(h.as(people.root)("select owner_dashboard()"), /NOT_ALLOWED/);
    await h.admin("update profiles set status='active' where id=$1", [people.root]);
  });
  test("the owner's own account cannot become a driver", async () => {
    const [extra] = await h.as(people.root)("insert into drivers (full_name,phone) values ('Extra','+91 90000 00003') returning id");
    await assert.rejects(h.as(people.root)("select link_driver_account($1,$2)", [extra.id, people.root]), /ACCOUNT_IN_USE/);
    await assert.rejects(h.as(people.root)("update drivers set user_id=$1 where id=$2", [people.bob, extra.id]), denied);
  });
});

describe("fares", () => {
  const fare = async (v, start, end, km) => (await h.admin("select private.calculate_fare($1,$2,$3,$4) f", [v, start, end, km]))[0].f;
  test("per kilometre with driver allowance per calendar day", async () => {
    const f = await fare(vehicle, day(10), day(11), 200);
    assert.equal(f.total, 200 * 10 + 2 * 300);
  });
  test("minimum charge applies to short trips", async () => assert.equal((await fare(vehicle, day(10, 9), day(10, 12), 10)).total, 500 + 300));
  test("unknown distance asks for a manual quotation", async () => {
    const f = await fare(vehicle, day(10), day(11), null);
    assert.equal(f.status, "manual");
    assert.equal(f.total, null);
  });
  test("no pricing asks for a manual quotation", async () => assert.equal((await fare(bigVehicle, day(10), day(11), 50)).status, "manual"));
  test("full day with extra distance, night, toll, and fees", async () => {
    await h.admin(`insert into vehicle_pricing (vehicle_id,model,rate,included_km_per_day,extra_km_rate,night_charge,toll_charge,extra_fees)
      values ($1,'full_day',2000,100,12,250,90,'[{"label":"Permit","amount":40}]')`, [bigVehicle]);
    const f = await fare(bigVehicle, day(10, 9), day(11, 18), 250);
    assert.equal(f.total, 4000 + 50 * 12 + 250 + 90 + 40);
    await h.admin("delete from vehicle_pricing where vehicle_id=$1", [bigVehicle]);
  });
  test("a daytime trip has no night charge", async () => {
    await h.admin("insert into vehicle_pricing (vehicle_id,model,rate,night_charge) values ($1,'hourly',100,250)", [bigVehicle]);
    assert.equal((await fare(bigVehicle, day(10, 9), day(10, 17), null)).total, 800);
    assert.equal((await fare(bigVehicle, day(10, 3), day(10, 11), null)).total, 1050);
    await h.admin("delete from vehicle_pricing where vehicle_id=$1", [bigVehicle]);
  });
});

describe("bookings", () => {
  test("signed-out visitors cannot book", async () => assert.rejects(book(null), denied));
  test("creates a pending booking with a server-side fare, history, and notification", async () => {
    const b = await book(people.alice);
    assert.match(b.reference, /^KLT-\d{4}-\d{6}$/);
    const [row] = await h.as(people.alice)("select * from bookings where id=$1", [b.id]);
    assert.equal(row.status, "pending");
    assert.equal(Number(row.estimated_total), 2600);
    assert.equal((await h.as(people.alice)("select * from booking_status_history where booking_id=$1", [b.id])).length, 1);
    assert.equal((await h.as(people.alice)("select * from notifications where type='booking_pending'")).length, 1);
    assert.equal((await h.as(people.alice)("select * from booking_passengers where booking_id=$1", [b.id])).length, 1);
    await h.as(people.alice)("select cancel_booking($1)", [b.id]);
  });
  test("repeating a request returns the same booking", async () => {
    const request = randomUUID();
    const a = await book(people.alice, { request, start: day(20), end: day(21) });
    const b = await book(people.alice, { request, start: day(20), end: day(21) });
    assert.equal(a.id, b.id);
    await assert.rejects(book(people.alice, { start: day(20), end: day(21) }), /DUPLICATE_BOOKING/);
    await h.as(people.alice)("select cancel_booking($1)", [a.id]);
  });
  test("rejects bad input", async () => {
    await assert.rejects(book(people.alice, { seats: 5 }), /NOT_ENOUGH_SEATS/);
    await assert.rejects(book(people.alice, { start: day(-1) }), /TOO_SOON/);
    await assert.rejects(book(people.alice, { start: day(11), end: day(10) }), /INVALID_DATES/);
    await assert.rejects(book(people.alice, { end: null }), /INVALID_DATES/);
    await assert.rejects(book(people.alice, { end: day(100) }), /INVALID_DATES/);
    await assert.rejects(book(people.alice, { pay: "online" }), /PAYMENT_METHOD_UNAVAILABLE/);
    await assert.rejects(book(people.alice, { pay: "cash" }), /PAYMENT_METHOD_UNAVAILABLE/);
  });
  test("customers cannot write bookings, fares, or payments directly", async () => {
    const alice = h.as(people.alice);
    await assert.rejects(alice("update bookings set final_fare=1"), denied);
    await assert.rejects(alice("insert into payments (booking_id,amount,method) values ($1,1,'cash')", [randomUUID()]), denied);
    await assert.rejects(alice("update booking_assignments set is_active=false"), denied);
  });
  test("customers cannot see or change other people's bookings", async () => {
    const b = await book(people.alice, { start: day(30), end: day(31) });
    const bob = h.as(people.bob);
    assert.equal((await bob("select * from bookings")).length, 0);
    assert.equal((await bob("select * from booking_status_history")).length, 0);
    assert.equal((await bob("select * from booking_passengers")).length, 0);
    await assert.rejects(bob("select cancel_booking($1)", [b.id]), /NOT_FOUND/);
    for (const call of ["confirm_booking($1)", "reject_booking($1,'x')", "set_final_fare($1,1)", "record_cash_payment($1,1)", "set_trip_status($1,'trip_started')"])
      await assert.rejects(bob(`select ${call}`, [b.id]), /NOT_ALLOWED/, call);
    await h.as(people.alice)("select cancel_booking($1)", [b.id]);
  });
  test("a vehicle can only be confirmed for one of two overlapping trips", async () => {
    const a = await book(people.alice, { start: day(40), end: day(42) });
    const b = await book(people.bob, { start: day(41), end: day(43) });
    const admin = h.as(people.root);
    await admin("select confirm_booking($1)", [a.id]);
    await assert.rejects(admin("select confirm_booking($1)", [b.id]), /VEHICLE_UNAVAILABLE/);
    assert.equal(await statusOf(b.id), "pending");
    await assert.rejects(book(people.bob, { start: day(41, 12), end: day(44) }), /VEHICLE_UNAVAILABLE/);
    await admin("select assign_booking($1,$2,$3)", [b.id, bigVehicle, driver]);
    assert.equal(await statusOf(b.id), "driver_assigned");
    await assert.rejects(admin("select assign_booking($1,$2,$3)", [a.id, vehicle, driver]), /DRIVER_UNAVAILABLE/);
    assert.equal((await h.admin("select count(*)::int n from booking_assignments where booking_id=$1 and is_active", [a.id]))[0].n, 1, "a failed change keeps the existing reservation");
    await assert.rejects(admin("insert into vehicle_availability (vehicle_id,period) values ($1,tstzrange($2,$3))", [vehicle, day(41), day(42)]), /VEHICLE_HAS_BOOKING/);
    await admin("select cancel_booking($1,'test')", [a.id]);
    await admin("insert into vehicle_availability (vehicle_id,period) values ($1,tstzrange($2,$3))", [vehicle, day(41), day(42)]);
    await assert.rejects(book(people.alice, { start: day(41), end: day(42) }), /VEHICLE_UNAVAILABLE/);
    await admin("delete from vehicle_availability");
    await admin("select cancel_booking($1,'test')", [b.id]);
  });
  test("limits open requests", async () => {
    const id = await h.addUser("many@example.com");
    for (let i = 0; i < 5; i++) await book(id, { start: day(60 + i * 3), end: day(61 + i * 3) });
    await assert.rejects(book(id, { start: day(90), end: day(91) }), /TOO_MANY_BOOKINGS/);
  });
  test("disabled customers cannot book", async () => {
    const id = await h.addUser("off@example.com");
    await h.as(people.root)("select set_customer_status($1,'disabled')", [id]);
    await assert.rejects(book(id), /NOT_ALLOWED/);
  });
  test("cancellation cut-off applies to confirmed trips", async () => {
    const b = await book(people.alice, { start: new Date(Date.now() + 5 * 3.6e6).toISOString(), end: new Date(Date.now() + 9 * 3.6e6).toISOString() });
    await h.as(people.root)("select confirm_booking($1)", [b.id]);
    await assert.rejects(h.as(people.alice)("select cancel_booking($1)", [b.id]), /TOO_LATE_TO_CANCEL/);
    await h.as(people.root)("select cancel_booking($1)", [b.id]);
  });
});

describe("drivers", () => {
  test("see only their trips, without fares or email, and run them in order", async () => {
    const start = new Date(Date.now() + 4 * 3.6e6).toISOString();
    const end = new Date(Date.now() + 8 * 3.6e6).toISOString();
    const b = await book(people.alice, { start, end });
    const admin = h.as(people.root), mine = h.as(people.driver), other = h.as(people.driver2);
    await admin("select assign_booking($1,$2,$3)", [b.id, vehicle, driver]);
    const trips = await mine("select * from driver_trips()");
    assert.equal(trips.length, 1);
    // The customer's number appears only once the driver has accepted the trip.
    assert.equal(trips[0].contact_phone, null);
    for (const hidden of ["estimated_total", "final_fare", "contact_email", "customer_id"]) assert.ok(!(hidden in trips[0]));
    assert.equal((await other("select * from driver_trips()")).length, 0);
    for (const table of ["bookings", "payments", "booking_assignments", "vehicles", "customer_enquiries", "booking_notes"])
      assert.equal((await mine(`select * from ${table}`)).length, 0, table);
    await assert.rejects(other("select driver_update_trip($1,'trip_started')", [b.id]), /NOT_FOUND/);
    await assert.rejects(mine("select driver_update_trip($1,'trip_completed')", [b.id]), /INVALID_STATUS/);
    await assert.rejects(mine("select driver_update_trip($1,'cancelled')", [b.id]), /INVALID_STATUS/);
    await assert.rejects(mine("select confirm_booking($1)", [b.id]), /NOT_ALLOWED/);
    const [contact] = await h.as(people.alice)("select * from booking_contact($1)", [b.id]);
    assert.equal(contact.registration_number, "TEST-1");
    assert.equal(contact.driver_name, "Driver One");
    assert.equal((await h.as(people.bob)("select * from booking_contact($1)", [b.id])).length, 0);
    await mine("select driver_update_trip($1,'driver_accepted')", [b.id]);
    assert.equal((await mine("select * from driver_trips()"))[0].contact_phone, "+91 90000 00000");
    assert.equal((await h.as(people.alice)("select * from booking_contact($1)", [b.id]))[0].driver_phone, "+91 90000 00001");
    await mine("select driver_update_trip($1,'driver_en_route')", [b.id]);
    await mine("select driver_update_trip($1,'driver_arrived')", [b.id]);
    await mine("select driver_update_trip($1,'trip_started')", [b.id]);
    await mine("select driver_update_trip($1,'trip_completed')", [b.id]);
    assert.equal((await mine("select * from driver_trips()"))[0].contact_phone, null);
    assert.equal((await h.as(people.alice)("select * from booking_contact($1)", [b.id])).length, 0);
    await admin("select set_final_fare($1,1000)", [b.id]);
    await admin("select record_cash_payment($1,400)", [b.id]);
    assert.equal((await h.admin("select payment_status s from bookings where id=$1", [b.id]))[0].s, "partially_paid");
    await admin("select record_cash_payment($1,600)", [b.id]);
    assert.equal((await h.as(people.alice)("select payment_status s from bookings where id=$1", [b.id]))[0].s, "paid");
  });
  test("an expired licence cannot be assigned", async () => {
    const admin = h.as(people.root);
    await h.admin("update driver_profiles set licence_expiry='2020-01-01' where driver_id=$1", [driver2]);
    const b = await book(people.alice, { start: day(50), end: day(51) });
    await assert.rejects(admin("select assign_booking($1,$2,$3)", [b.id, vehicle, driver2]), /DRIVER_UNSUITABLE/);
    await admin("select cancel_booking($1)", [b.id]);
    await h.admin("update driver_profiles set licence_expiry=current_date+3650 where driver_id=$1", [driver2]);
  });
  test("licence details are hidden from everyone but the owner and the driver", async () => {
    for (const who of ["alice", "bob"]) assert.equal((await h.as(people[who])("select * from driver_profiles")).length, 0, who);
    // A driver reads only their own details.
    assert.deepEqual((await h.as(people.driver2)("select driver_id from driver_profiles")).map((r) => r.driver_id), [driver2]);
    assert.equal((await h.as(people.alice)("select * from drivers")).length, 0);
  });
});

describe("other businesses", () => {
  test("the owner manages every business; customers manage none", async () => {
    for (const slug of ["kalai-eco-plates", "kalai-construction"]) {
      await h.as(people.root)("insert into business_services (business_slug,kind,name_en) values ($1,'product','Sample')", [slug]);
      await assert.rejects(h.as(people.alice)("insert into business_services (business_slug,name_en) values ($1,'Sample')", [slug]), denied);
    }
  });
  test("enquiries are private, server-written, and answered by the right team", async () => {
    await assert.rejects(h.as(null)("insert into customer_enquiries (name,email,phone,subject,message) values ('aa','a@b.cc','1234567','abc','0123456789')"), denied);
    const [e] = await h.admin("insert into customer_enquiries (customer_id,business_slug,name,email,phone,subject,message) values ($1,'kalai-eco-plates','Alice','a@b.cc','1234567','Plates','Ten characters') returning id", [people.alice]);
    assert.equal((await h.as(people.alice)("select * from customer_enquiries")).length, 1);
    assert.equal((await h.as(people.bob)("select * from customer_enquiries")).length, 0);
    assert.equal((await h.as(people.alice)("update customer_enquiries set status='closed' returning id")).length, 0);
    await h.as(people.root)("update customer_enquiries set response='Hello' where id=$1", [e.id]);
    const [after] = await h.as(people.alice)("select status,response from customer_enquiries");
    assert.deepEqual(after, { status: "responded", response: "Hello" });
    assert.equal((await h.as(people.alice)("select * from notifications where type='enquiry_responded'")).length, 1);
    const seen = await h.as(people.bob)("select distinct user_id from notifications");
    assert.deepEqual(seen, [{ user_id: people.bob }], "Bob sees only his own");
  });
  test("files follow the same rules", async () => {
    const put = (who, bucket, name) => h.as(who && people[who])("insert into storage.objects (bucket_id,name) values ($1,$2)", [bucket, name]);
    await put("root", "media", "kalai-eco-plates/a.jpg");
    await put("alice", "avatars", `${people.alice}/me.jpg`);
    await put("root", "driver-documents", `${driver}/licence.pdf`);
    await assert.rejects(put("alice", "media", "kalai-travels/a.jpg"), denied);
    await assert.rejects(put("alice", "avatars", `${people.bob}/me.jpg`), denied);
    await assert.rejects(put(null, "media", "kalai-travels/a.jpg"), denied);
    for (const who of ["alice", "driver2"]) assert.equal((await h.as(people[who])("select * from storage.objects where bucket_id='driver-documents' and name like $1", [`${driver}/%`])).length, 0, who);
    // A driver may open their own papers, but not add or change them.
    assert.equal((await h.as(people.driver)("select * from storage.objects where bucket_id='driver-documents' and name=$1", [`${driver}/licence.pdf`])).length, 1);
    await assert.rejects(put("driver", "driver-documents", `${driver}/mine.pdf`), denied);
  });
  test("reports respect permissions, and the audit trail records who acted", async () => {
    await assert.rejects(h.as(people.alice)("select admin_report(current_date,current_date)"), /NOT_ALLOWED/);
    const [{ r }] = await h.as(people.root)("select admin_report(current_date-1,current_date+1,'kalai-eco-plates') r");
    assert.equal(r.travel, null);
    const [{ r: full }] = await h.as(people.root)("select admin_report(current_date-1,current_date+1) r");
    assert.equal(Number(full.travel.payments_received), 1000);
    const logs = await h.as(people.root)("select * from activity_logs where actor_id=$1 and entity='bookings'", [people.root]);
    assert.ok(logs.length > 0);
  });
  test("rate limiter counts per key and is closed to visitors", async () => {
    const take = async () => (await h.admin("select take_rate_limit('k',2,60) ok"))[0].ok;
    assert.deepEqual([await take(), await take(), await take()], [true, true, false]);
    await assert.rejects(h.as(people.alice)("select take_rate_limit('k',2,60)"), denied);
  });
});
