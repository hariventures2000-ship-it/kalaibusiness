// Part 11: live driver tracking. Duty, devices, readings, what customers may see, the owner's view, upkeep and trackers.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { before, describe, test } from "node:test";
import { approveDriver, createDatabase } from "./harness.mjs";

let h, people, vehicle, vehicle2, driver, driver2, driver3;
const denied = /permission denied|row-level security/;
const service = (sql, params = []) =>
  h.db.transaction(async (tx) => {
    await tx.exec("set local role service_role");
    return (await tx.query(sql, params)).rows;
  });
const route = { distance_km: 40, duration_minutes: 60, polyline: "abc", pickup_lat: 13.08, pickup_lng: 80.27, drop_lat: 12.97, drop_lng: 80.15 };
const inHours = (hours) => new Date(Date.now() + hours * 3.6e6).toISOString();
/** One reading, `secondsAgo` seconds old. */
const at = (lat, lng, secondsAgo = 0, extra = {}) => ({ lat, lng, at: new Date(Date.now() - secondsAgo * 1000).toISOString(), accuracy: 10, ...extra });
const report = (user, device, points) => h.as(user)("select driver_report_locations($1,$2) r", [device, JSON.stringify(points)]).then((rows) => rows[0].r);

async function bookFor(user, startHours, vehicleId = vehicle) {
  const [row] = await service(
    `select * from create_booking_with_route($1,$2,$3,'round_trip','Pickup place','Drop place',$4,$5,2,'Test Person','+91 90000 00000','t@example.com',null,'pay_later',$6,2,'{}',$7)`,
    [user, randomUUID(), vehicleId, inHours(startHours), inHours(startHours + 5), ["Passenger One"], route],
  );
  return row;
}

before(async () => {
  h = await createDatabase();
  people = {};
  for (const name of ["alice", "bob", "driver", "driver2", "driver3", "root"]) people[name] = await h.addUser(`${name}@example.com`, { full_name: name });
  await h.admin("select private.make_first_super_admin('root@example.com')");
  const owner = h.as(people.root);
  const [sedan] = await h.admin("select id from vehicle_categories where name_en='Sedan'");
  vehicle = (await owner("insert into vehicles (category_id,name,seats,registration_number,status) values ($1,'Car A',4,'TN-01-1','active') returning id", [sedan.id]))[0].id;
  vehicle2 = (await owner("insert into vehicles (category_id,name,seats,registration_number,status) values ($1,'Car B',4,'TN-01-2','active') returning id", [sedan.id]))[0].id;
  for (const id of [vehicle, vehicle2]) await owner("insert into vehicle_pricing (vehicle_id,model,rate,minimum_charge,driver_allowance_per_day) values ($1,'per_km',10,500,300)", [id]);
  driver = (await owner("insert into drivers (full_name,phone) values ('Driver One','+91 90000 00001') returning id"))[0].id;
  driver2 = (await owner("insert into drivers (full_name,phone) values ('Driver Two','+91 90000 00002') returning id"))[0].id;
  driver3 = (await owner("insert into drivers (full_name,phone) values ('Driver Three','+91 90000 00003') returning id"))[0].id;
  await owner("select link_driver_account($1,$2)", [driver, people.driver]);
  await owner("select link_driver_account($1,$2)", [driver2, people.driver2]);
  await owner("select link_driver_account($1,$2)", [driver3, people.driver3]);
  for (const id of [driver, driver2]) await approveDriver(h, owner, id, people.root);
  // Trips starting within the hour, to test the window before pickup.
  await h.admin("update company_settings set minimum_notice_hours=0");
});

describe("structure", () => {
  test("the database reports version 11 and every new table has row level security", async () => {
    assert.equal((await h.admin("select platform_version() v"))[0].v, 11);
    assert.deepEqual(await h.admin("select relname from pg_class where relnamespace='public'::regnamespace and relkind='r' and not relrowsecurity"), []);
  });
  test("upkeep and tracker readings are for the server only", async () => {
    for (const fn of ["tracking_upkeep()", "tracker_report_locations(text,jsonb)"]) {
      const [row] = await h.admin(`select has_function_privilege('authenticated','public.${fn}','execute') a, has_function_privilege('anon','public.${fn}','execute') b`);
      assert.deepEqual(row, { a: false, b: false }, fn);
    }
  });
  test("nobody but the owner reads positions, devices or sessions directly", async () => {
    for (const user of [people.alice, people.driver]) {
      for (const table of ["driver_latest_locations", "driver_devices", "driver_duty_sessions", "tracking_access_log", "tracking_settings"]) {
        assert.deepEqual(await h.as(user)(`select * from ${table}`), [], `${table} for ${user === people.alice ? "a customer" : "a driver"}`);
      }
      await assert.rejects(h.as(user)("select * from driver_location_updates"), denied);
    }
    await assert.rejects(h.as(null)("select * from driver_latest_locations"), denied);
    await assert.rejects(h.as(people.alice)("select tracking_overview()"), /NOT_ALLOWED/);
    await assert.rejects(h.as(people.driver)("select tracking_driver_trail($1,null,now()-interval '1 day')", [driver]), /NOT_ALLOWED/);
  });
  test("drivers and customers cannot change tracking settings", async () => {
    await h.as(people.driver)("update tracking_settings set customer_visibility_minutes=240");
    await h.as(people.alice)("update tracking_settings set tracking_enabled=false");
    const [row] = await h.admin("select customer_visibility_minutes, tracking_enabled from tracking_settings");
    assert.deepEqual(row, { customer_visibility_minutes: 30, tracking_enabled: true });
  });
});

describe("duty and devices", () => {
  test("only an approved driver can go on duty, and consent is recorded", async () => {
    await assert.rejects(h.as(people.driver3)("select driver_start_duty('pending-driver-device-01','web')"), /NOT_ALLOWED/);
    await assert.rejects(h.as(people.alice)("select driver_start_duty('customer-device-000001','web')"), /NOT_ALLOWED/);
    await assert.rejects(h.as(people.driver)("select driver_start_duty('bad id','web')"), /INVALID_INPUT/);
    const [{ s }] = await h.as(people.driver)("select driver_start_duty('phone-one-0000000001','android','Pixel','1.0') s");
    assert.equal(s.session.device, "phone-one-0000000001");
    const [session] = await h.admin("select tracking_consent_at, status from driver_duty_sessions where driver_id=$1", [driver]);
    assert.equal(session.status, "on_duty");
    assert.ok(session.tracking_consent_at);
  });
  test("a new phone takes over the shift and the old phone is refused", async () => {
    await h.as(people.driver)("select driver_start_duty('phone-two-0000000002','ios')");
    await assert.rejects(report(people.driver, "phone-one-0000000001", [at(13.1, 80.2)]), /DEVICE_REPLACED/);
    const r = await report(people.driver, "phone-two-0000000002", [at(13.1, 80.2, 55)]);
    assert.equal(r.accepted, 1);
    const devices = await h.admin("select device_identifier, active from driver_devices where driver_id=$1 order by registered_at", [driver]);
    assert.deepEqual(devices.map((d) => d.active), [false, true]);
    assert.equal((await h.admin("select count(*)::int n from driver_duty_sessions where driver_id=$1", [driver]))[0].n, 1, "still one shift");
  });
  test("readings that are invalid, replayed, from the future or too close together are dropped", async () => {
    const r = await report(people.driver, "phone-two-0000000002", [
      at(13.1, 80.2, 58), // older than the last accepted reading: a replay
      at(13.11, 80.21, -600), // ten minutes in the future
      at(0, 0, 40), // no fix
      at(13.12, 80.22, 40, { accuracy: 5000 }), // far too imprecise
      { lat: "x", lng: 80, at: "soon" }, // not a reading
      at(13.13, 80.23, 30),
      at(13.13, 80.23, 29), // one second later, while on duty without a trip
    ]);
    assert.deepEqual({ accepted: r.accepted, skipped: r.skipped }, { accepted: 1, skipped: 6 });
  });
  test("standing still refreshes the latest position without filling the history", async () => {
    const before = (await h.admin("select count(*)::int n from driver_location_updates where driver_id=$1", [driver]))[0].n;
    const r = await report(people.driver, "phone-two-0000000002", [at(13.13001, 80.23001, 3)]);
    assert.equal(r.accepted, 1);
    const after = (await h.admin("select count(*)::int n from driver_location_updates where driver_id=$1", [driver]))[0].n;
    assert.equal(after, before, "no new history rows for a stationary driver");
    const [latest] = await h.admin("select latitude, recorded_at from driver_latest_locations where driver_id=$1", [driver]);
    assert.equal(Number(latest.latitude), 13.13001);
    assert.ok(Date.now() - new Date(latest.recorded_at).getTime() < 15_000);
  });
  test("a suspended driver's shift ends at once", async () => {
    await h.as(people.driver2)("select driver_start_duty('phone-three-000000003','web')");
    await h.as(people.root)("select set_driver_status($1,'suspended','Check')", [driver2]);
    assert.equal((await h.admin("select end_reason from driver_duty_sessions where driver_id=$1", [driver2]))[0].end_reason, "suspended");
    await assert.rejects(report(people.driver2, "phone-three-000000003", [at(13, 80)]), /NOT_ALLOWED/);
    await h.as(people.root)("select set_driver_status($1,'active')", [driver2]);
  });
  test("tracking can be switched off by the owner", async () => {
    await h.as(people.root)("update tracking_settings set tracking_enabled=false");
    await assert.rejects(report(people.driver, "phone-two-0000000002", [at(13.2, 80.3)]), /TRACKING_DISABLED/);
    await h.as(people.root)("update tracking_settings set tracking_enabled=true");
  });
});

describe("what the customer sees", () => {
  test("nothing until the window before pickup, then only a recent reading for their own trip", async () => {
    const owner = h.as(people.root), mine = h.as(people.driver), alice = h.as(people.alice);
    const b = await bookFor(people.alice, 0.4); // pickup in 24 minutes, inside the 30-minute window
    await owner("select assign_booking($1,$2,$3)", [b.id, vehicle, driver]);
    const [{ t: assigned }] = await alice("select trip_tracking($1) t", [b.id]);
    assert.equal(assigned.visible, false, "assigned but not yet accepted");
    await mine("select driver_update_trip($1,'driver_accepted')", [b.id]);
    // The last reading was made before this trip's window opened, so it is not shown as live.
    await h.admin("update driver_latest_locations set recorded_at=now()-interval '40 minutes', booking_id=null where driver_id=$1", [driver]);
    const [{ t: old }] = await alice("select trip_tracking($1) t", [b.id]);
    assert.equal(old.visible, true);
    assert.equal(old.location, null);
    const r = await report(people.driver, "phone-two-0000000002", [at(13.0805, 80.2705, 2, { speed: 0 })]);
    assert.equal(r.trip, b.id);
    assert.equal(r.interval, 10, "trip interval while a trip is accepted");
    const [{ t }] = await alice("select trip_tracking($1) t", [b.id]);
    assert.equal(Number(t.location.lat), 13.0805);
    assert.ok(t.distance_to_pickup_m < 100);
    await assert.rejects(h.as(people.bob)("select trip_tracking($1)", [b.id]), /NOT_FOUND/);
    // A reading older than the stale threshold is never presented as live.
    await h.admin("update driver_latest_locations set recorded_at=now()-interval '10 minutes' where driver_id=$1", [driver]);
    assert.equal((await alice("select trip_tracking($1) t", [b.id]))[0].t.location, null);
    const [{ t: forOwner }] = await owner("select trip_tracking($1) t", [b.id]);
    assert.ok(forOwner.location.age >= 590, "the owner still sees the last known position, with its age");
    assert.equal((await h.admin("select count(*)::int n from tracking_access_log where booking_id=$1 and action='customer_view'", [b.id]))[0].n, 1, "one access record, not one per check");
    await mine("select driver_update_trip($1,'driver_en_route')", [b.id]);
    await mine("select driver_update_trip($1,'driver_arrived')", [b.id]);
    await mine("select driver_update_trip($1,'trip_started')", [b.id]);
    await mine("select driver_update_trip($1,'trip_completed')", [b.id]);
    const [{ t: done }] = await alice("select trip_tracking($1) t", [b.id]);
    assert.deepEqual([done.visible, done.ended, done.location], [false, true, null]);
  });
  test("only the owner can let a customer track early, and it is recorded", async () => {
    const b = await bookFor(people.alice, 30);
    await assert.rejects(h.as(people.alice)("select set_tracking_override($1,true)", [b.id]), /NOT_ALLOWED/);
    await assert.rejects(h.as(people.driver)("select set_tracking_override($1,true)", [b.id]), /NOT_ALLOWED/);
    await h.as(people.root)("select set_tracking_override($1,true)", [b.id]);
    assert.equal((await h.admin("select count(*)::int n from tracking_access_log where booking_id=$1 and action='override_on'", [b.id]))[0].n, 1);
  });
});

describe("the owner's live view", () => {
  test("drivers, counts and alerts come from real data", async () => {
    const owner = h.as(people.root);
    const b = await bookFor(people.bob, 1);
    await owner("select assign_booking($1,$2,$3)", [b.id, vehicle2, driver2]);
    await h.admin("update booking_assignments set created_at=now()-interval '2 hours' where booking_id=$1", [b.id]);
    const [{ o }] = await owner("select tracking_overview() o", []);
    assert.equal(o.summary.approved, 2);
    assert.equal(o.summary.on_duty, 1);
    const one = o.drivers.find((d) => d.id === driver);
    assert.equal(one.state, "available");
    assert.equal(one.vehicle?.registration ?? null, null, "no default vehicle and no current trip");
    const two = o.drivers.find((d) => d.id === driver2);
    assert.equal(two.state, "offline");
    assert.ok(o.alerts.some((a) => a.kind === "not_accepted" && a.booking === b.id && a.level === "1-high"));
    await h.as(people.driver2)("select driver_start_duty('phone-three-000000003','web')");
    await h.as(people.driver2)("select driver_update_trip($1,'driver_accepted')", [b.id]);
    await h.as(people.driver2)("select driver_update_trip($1,'driver_en_route')", [b.id]);
    const [{ o: later }] = await owner("select tracking_overview() o", []);
    assert.ok(later.alerts.some((a) => a.kind === "gps_lost" && a.booking === b.id), "on the way, but no reading yet");
    assert.equal((await owner("select tracking_alert_count() n"))[0].n, 1);
    await report(people.driver2, "phone-three-000000003", [at(13.0801, 80.2701, 1)]);
    const [{ o: near }] = await owner("select tracking_overview() o", []);
    assert.ok(!near.alerts.some((a) => a.kind === "gps_lost"));
    assert.ok(near.alerts.some((a) => a.kind === "near_pickup" && a.booking === b.id));
    assert.equal(near.drivers.find((d) => d.id === driver2).state, "on_trip");
    assert.equal((await h.as(people.alice)("select tracking_alert_count() n"))[0].n, null);
  });
  test("looking at a driver's route is recorded in the access log", async () => {
    const [{ p }] = await h.as(people.root)("select tracking_driver_trail($1,null,now()-interval '1 day') p", [driver]);
    assert.ok(p.length >= 1);
    assert.equal((await h.admin("select count(*)::int n from tracking_access_log where action='view_trail' and driver_id=$1", [driver]))[0].n, 1);
  });
  test("upkeep deletes history older than the retention period", async () => {
    await h.admin("insert into driver_location_updates (driver_id, latitude, longitude, recorded_at) values ($1, 13, 80, now()-interval '200 days')", [driver]);
    const [{ r }] = await service("select tracking_upkeep() r");
    assert.ok(r.deleted_points >= 1);
    assert.equal((await h.admin("select count(*)::int n from driver_location_updates where recorded_at < now()-interval '100 days'"))[0].n, 0);
  });
});

describe("future vehicle trackers", () => {
  test("a vehicle trusts a tracker only once one is registered, and then phone readings are not shown as its position", async () => {
    const owner = h.as(people.root);
    await assert.rejects(owner("update vehicles set tracking_source='vehicle_tracker' where id=$1", [vehicle2]), /NO_ACTIVE_TRACKER/);
    await assert.rejects(service("select tracker_report_locations('IMEI-0001',$1)", [JSON.stringify([at(13, 80)])]), /UNKNOWN_DEVICE/);
    await owner("insert into vehicle_tracking_devices (vehicle_id, provider, device_identifier, status) values ($1,'Test provider','IMEI-0001','active')", [vehicle2]);
    await owner("update vehicles set tracking_source='vehicle_tracker' where id=$1", [vehicle2]);
    const [{ r }] = await service("select tracker_report_locations('IMEI-0001',$1) r", [JSON.stringify([at(13.07, 80.26, 1)])]);
    assert.equal(r.accepted, 1);
    const [latest] = await h.admin("select source, latitude from driver_latest_locations where driver_id=$1", [driver2]);
    assert.equal(latest.source, "vehicle_tracker");
    await report(people.driver2, "phone-three-000000003", [at(13.5, 80.5, 0)]);
    const [still] = await h.admin("select source, latitude from driver_latest_locations where driver_id=$1", [driver2]);
    assert.deepEqual([still.source, Number(still.latitude)], ["vehicle_tracker", 13.07], "the phone does not overwrite the tracker");
  });
});
