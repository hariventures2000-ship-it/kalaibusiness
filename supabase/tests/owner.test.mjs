// The single-owner portal: audit trail, dashboard figures, quotations, projects, vehicles, customers.
import assert from "node:assert/strict";
import { before, describe, test } from "node:test";
import { createDatabase } from "./harness.mjs";

const denied = /permission denied|row-level security/;
let h, people, owner, service;

before(async () => {
  h = await createDatabase();
  people = {};
  for (const name of ["alice", "bob", "root"]) people[name] = await h.addUser(`${name}@example.com`, { full_name: name });
  await h.admin("select private.make_first_super_admin('root@example.com')");
  owner = h.as(people.root);
  service = (sql, params = []) =>
    h.db.transaction(async (tx) => {
      await tx.exec("set local role service_role");
      return (await tx.query(sql, params)).rows;
    });
});
const notices = async (who, type) => (await h.admin("select count(*)::int n from notifications where user_id=$1 and type=$2", [people[who], type]))[0].n;
const enquiry = async (who, slug) =>
  (await service("insert into customer_enquiries (customer_id,business_slug,name,email,phone,subject,message) values ($1,$2,'Person','a@b.cc','1234567','Subject','Ten characters') returning id", [people[who], slug]))[0].id;

describe("audit trail", () => {
  test("records who, what, which business, and safe before and after values", async () => {
    const [p] = await owner("insert into business_services (business_slug,kind,name_en,price) values ('kalai-eco-plates','product','Plate',4) returning id");
    await owner("update business_services set price=5, description_en='Private wording' where id=$1", [p.id]);
    const [log] = await owner("select * from activity_logs where entity='business_services' and action='update' and entity_id=$1", [p.id]);
    assert.equal(log.actor_id, people.root);
    assert.equal(log.business_slug, "kalai-eco-plates");
    assert.deepEqual([log.old_values, log.new_values], [{ price: 4 }, { price: 5 }]);
    assert.deepEqual(log.changed, ["description_en", "price"]);
  });
  test("personal details never reach it", async () => {
    const id = await enquiry("alice", "kalai-construction");
    const rows = await owner("select old_values, new_values from activity_logs where entity='customer_enquiries' and entity_id=$1", [id]);
    assert.ok(!JSON.stringify(rows).includes("a@b.cc"));
  });
  test("nobody can change or delete it", async () => {
    await assert.rejects(owner("delete from activity_logs"), denied);
    await assert.rejects(owner("update activity_logs set action='x'"), denied);
    await assert.rejects(service("delete from activity_logs"), denied);
    await assert.rejects(h.admin("delete from activity_logs"), /AUDIT_APPEND_ONLY/);
    await assert.rejects(h.admin("update activity_logs set action='x'"), /AUDIT_APPEND_ONLY/);
    await assert.rejects(h.admin("truncate activity_logs"), /AUDIT_APPEND_ONLY/);
  });
  test("security events come from the server only", async () => {
    await assert.rejects(h.as(people.alice)("select log_security_event('sign_in')"), denied);
    await assert.rejects(owner("select log_security_event('sign_in')"), denied);
    await service("select log_security_event('sign_in_failed',null,'a***@example.com')");
    await assert.rejects(service("select log_security_event('anything')"), /INVALID_INPUT/);
    assert.equal((await owner("select * from activity_logs where entity='security'")).length, 1);
  });
  test("suspending a customer is recorded", async () => {
    await owner("select set_customer_status($1,'disabled')", [people.bob]);
    const [log] = await owner("select * from activity_logs where entity='profiles' and entity_id=$1", [people.bob]);
    assert.deepEqual([log.old_values, log.new_values], [{ status: "active" }, { status: "disabled" }]);
    await owner("select set_customer_status($1,'active')", [people.bob]);
  });
});

describe("quotations", () => {
  test("a new enquiry reaches the owner; the quotation reaches only its customer", async () => {
    const before = await notices("root", "staff_new_enquiry");
    const id = await enquiry("alice", "kalai-construction");
    assert.equal(await notices("root", "staff_new_enquiry"), before + 1);
    const send = "select send_quotation($1,$2,current_date+10,'Work as discussed')";
    await assert.rejects(h.as(people.alice)(send, [id, 100]), /NOT_ALLOWED/);
    await assert.rejects(owner(send, [id, 0]), /INVALID_INPUT/);
    await assert.rejects(owner("select send_quotation($1,100,current_date-2,'Work as discussed')", [id]), /INVALID_INPUT/);
    await owner(send, [id, 250000]);
    assert.equal(await notices("alice", "quotation_sent"), 1);
    const [seen] = await h.as(people.alice)("select quote_amount, quote_status from customer_enquiries where id=$1", [id]);
    assert.deepEqual([Number(seen.quote_amount), seen.quote_status], [250000, "sent"]);
    await assert.rejects(h.as(people.bob)("select answer_quotation($1,true)", [id]), /NOT_FOUND/);
    await assert.rejects(h.as(people.alice)("update customer_enquiries set quote_amount=1"), denied);
    await h.as(people.alice)("select answer_quotation($1,true)", [id]);
    await assert.rejects(h.as(people.alice)("select answer_quotation($1,false)", [id]), /INVALID_STATUS/);
    await assert.rejects(owner(send, [id, 5]), /INVALID_STATUS/);
    assert.equal(await notices("root", "staff_quotation_accepted"), 1);
  });
  test("an expired quotation cannot be accepted", async () => {
    const id = await enquiry("alice", "kalai-eco-plates");
    await owner("select send_quotation($1,100,current_date+1,'Work as discussed')", [id]);
    await h.admin("update customer_enquiries set quote_valid_until=current_date-2 where id=$1", [id]);
    await assert.rejects(h.as(people.alice)("select answer_quotation($1,true)", [id]), /QUOTE_EXPIRED/);
  });
});

describe("projects", () => {
  test("visitors see only published projects and cannot write", async () => {
    const [a] = await owner("insert into projects (title_en) values ('Hidden work') returning id");
    await owner("insert into project_images (project_id,path) values ($1,'kalai-construction/a.jpg')", [a.id]);
    assert.equal((await h.as(null)("select * from projects")).length, 0);
    assert.equal((await h.as(null)("select * from project_images")).length, 0);
    await assert.rejects(h.as(people.alice)("insert into projects (title_en) values ('Mine')"), denied);
    assert.equal((await h.as(people.alice)("update projects set is_published=true returning id")).length, 0);
    await owner("update projects set is_published=true where id=$1", [a.id]);
    assert.equal((await h.as(null)("select * from projects")).length, 1);
    assert.equal((await h.as(null)("select * from project_images")).length, 1);
  });
});

describe("vehicles", () => {
  test("an expired fitness certificate blocks assignment, and archived vehicles stay inactive", async () => {
    const [c] = await h.admin("select id from vehicle_categories limit 1");
    const [v] = await owner("insert into vehicles (category_id,name,seats,status,fitness_expiry) values ($1,'Car',4,'active',current_date-1) returning id", [c.id]);
    assert.equal((await h.admin("select private.vehicle_papers_valid(v, current_date) ok from vehicles v where id=$1", [v.id]))[0].ok, false);
    await assert.rejects(owner("update vehicles set archived_at=now() where id=$1", [v.id]), /vehicles_archived_inactive/);
    await owner("update vehicles set archived_at=now(), status='inactive' where id=$1", [v.id]);
    await assert.rejects(owner("update vehicles set status='active' where id=$1", [v.id]), /vehicles_archived_inactive/);
  });
});

describe("customers and dashboard", () => {
  test("the owner corrects a customer's name and phone, never a role or the owner", async () => {
    await owner("select update_customer_details($1,'Alice A','+91 90000 00009')", [people.alice]);
    assert.equal((await h.admin("select full_name from profiles where id=$1", [people.alice]))[0].full_name, "Alice A");
    await assert.rejects(owner("select update_customer_details($1,'Alice A','javascript')", [people.alice]), /INVALID_INPUT/);
    await assert.rejects(owner("select update_customer_details($1,'Root R',null)", [people.root]), /NOT_ALLOWED/);
    await assert.rejects(h.as(people.bob)("select update_customer_details($1,'Alice X',null)", [people.alice]), /NOT_ALLOWED/);
    const [log] = await owner("select changed, new_values from activity_logs where entity='profiles' and entity_id=$1 and action='update' order by id desc limit 1", [people.alice]);
    assert.deepEqual(log, { changed: ["full_name", "phone"], new_values: null });
  });
  test("the customer list searches and follows the business", async () => {
    assert.equal((await owner("select * from owner_customers()")).length, 2);
    assert.deepEqual((await owner("select full_name from owner_customers(null,'ALICE@')")).map((r) => r.full_name), ["Alice A"]);
    assert.equal((await owner("select * from owner_customers('kalai-travels')")).length, 0);
    assert.equal((await owner("select * from owner_customers('kalai-construction')")).length, 1);
    assert.equal((await owner("select * from owner_customers(null,'%')")).length, 0);
  });
  test("figures come only from recorded rows and follow the business", async () => {
    const [{ d }] = await owner("select owner_dashboard() d");
    assert.equal(d.customers, 2);
    assert.equal(Number(d.travel.money.captured), 0);
    assert.equal(d.months.length, 12);
    assert.equal(d.businesses.length, 3);
    assert.equal(Number(d.businesses.find((b) => b.slug === "kalai-construction").accepted_value), 250000);
    const [{ d: eco }] = await owner("select owner_dashboard('kalai-eco-plates',6) d");
    assert.equal(eco.travel, null);
    assert.equal(eco.months.length, 6);
    assert.equal(eco.enquiries.total, 1);
    await assert.rejects(owner("select owner_dashboard('other')"), /INVALID_INPUT/);
  });
});
