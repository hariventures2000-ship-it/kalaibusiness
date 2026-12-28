-- Kalai Agency platform, part 10: the Kalai Eco Plates online store.
-- Catalogue (categories, products, variants, pictures), stock with a movement history, carts,
-- wishlists, addresses, coupons, orders with price snapshots, Razorpay and cash on delivery,
-- refunds, shipping, reviews, newsletter and store settings.
--
-- Every price, stock and coupon decision is made here, in functions that lock the rows they
-- change, so a browser can never choose its own price and two buyers can never take the same
-- last pack. Nothing existing is removed. Adds one column to customer_enquiries.

-- ================================================================ types
create type public.eco_order_status as enum (
  'pending_payment', 'payment_failed', 'confirmed', 'processing', 'packed', 'shipped', 'out_for_delivery',
  'delivered', 'cancellation_requested', 'cancelled', 'refund_initiated', 'refunded');
create type public.eco_payment_status as enum ('unpaid', 'paid', 'failed', 'partially_refunded', 'refunded');

-- ================================================================ settings
-- Exactly one row. Shown publicly (the storefront and invoices need it), so never store secrets here.
create table public.eco_store_settings (
  id boolean primary key default true check (id),
  store_enabled boolean not null default true,
  announcement text check (length(announcement) <= 200),
  hero_title text check (length(hero_title) <= 120),
  hero_text text check (length(hero_text) <= 300),
  hero_image_path text check (length(hero_image_path) <= 200),
  shipping_charge numeric(10, 2) not null default 0 check (shipping_charge >= 0 and shipping_charge < 100000),
  free_shipping_threshold numeric(12, 2) check (free_shipping_threshold >= 0),
  online_payment_enabled boolean not null default true,
  cod_enabled boolean not null default false,
  cod_max_amount numeric(12, 2) check (cod_max_amount > 0),
  prices_include_gst boolean not null default true,
  restrict_pincodes boolean not null default false, -- on: deliver only to the listed pincodes
  default_delivery_days int not null default 5 check (default_delivery_days between 1 and 60),
  payment_window_minutes int not null default 30 check (payment_window_minutes between 10 and 1440),
  return_window_days int not null default 7 check (return_window_days between 0 and 60),
  legal_name text check (length(legal_name) <= 120),
  gstin text check (gstin ~ '^[0-9]{2}[A-Z0-9]{13}$'),
  business_address text check (length(business_address) <= 300),
  seller_state text not null default 'Tamil Nadu' check (length(seller_state) between 2 and 60),
  invoice_prefix text not null default 'KEP' check (invoice_prefix ~ '^[A-Z0-9-]{1,10}$'),
  support_email text check (length(support_email) <= 254),
  support_phone text check (length(support_phone) <= 24),
  updated_at timestamptz not null default now()
);
insert into public.eco_store_settings (id, hero_title, hero_text) values
  (true, 'Choose Sustainability. Live Responsibly.', 'Discover premium biodegradable and eco-friendly products designed for a greener tomorrow.');

-- ================================================================ catalogue
create table public.eco_categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.eco_categories (id) on delete restrict,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 80),
  name_en text not null check (length(name_en) between 2 and 80),
  name_ta text check (length(name_ta) <= 120),
  description text check (length(description) <= 500),
  image_path text check (length(image_path) <= 200),
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (parent_id is distinct from id)
);
create index eco_categories_parent_idx on public.eco_categories (parent_id, sort_order);

-- The store's starting departments. Pictures and descriptions are added in the owner portal.
insert into public.eco_categories (slug, name_en, sort_order) values
  ('areca-leaf-plates', 'Areca Leaf Plates', 1),
  ('paper-products', 'Paper Products', 2),
  ('biodegradable-cups', 'Biodegradable Cups', 3),
  ('bowls-and-containers', 'Bowls and Containers', 4),
  ('wooden-cutlery', 'Wooden Cutlery', 5),
  ('eco-packaging', 'Eco Packaging', 6);

create table public.eco_products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.eco_categories (id) on delete restrict,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 100),
  name_en text not null check (length(name_en) between 2 and 140),
  name_ta text check (length(name_ta) <= 200),
  brand text check (length(brand) <= 80),
  short_description text check (length(short_description) <= 300),
  description text check (length(description) <= 5000),
  material text check (length(material) <= 120),
  product_type text check (length(product_type) <= 80),
  eco_info text check (length(eco_info) <= 1000),
  certifications text check (length(certifications) <= 500),
  manufacturing text check (length(manufacturing) <= 500),
  origin_country text not null default 'India' check (length(origin_country) between 2 and 60),
  specifications text check (length(specifications) <= 3000), -- one "Name: value" per line
  keywords text check (length(keywords) <= 300),
  hsn_code text check (hsn_code ~ '^[0-9]{4,8}$'),
  gst_rate numeric(5, 2) not null default 0 check (gst_rate between 0 and 28),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  is_featured boolean not null default false,
  is_best_seller boolean not null default false,
  is_new_arrival boolean not null default false,
  rating_average numeric(3, 2) not null default 0,
  rating_count int not null default 0,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index eco_products_category_idx on public.eco_products (category_id) where status = 'published';
create index eco_products_listing_idx on public.eco_products (status, published_at desc);

create table public.eco_product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.eco_products (id) on delete cascade,
  sku text not null unique check (sku ~ '^[A-Za-z0-9._-]{2,40}$'),
  name text not null check (length(name) between 1 and 80),
  size text check (length(size) <= 40),
  pack_size int check (pack_size > 0),
  price numeric(12, 2) not null check (price > 0 and price < 10000000),
  compare_at_price numeric(12, 2) check (compare_at_price >= price),
  stock int not null default 0 check (stock >= 0),
  low_stock_threshold int not null default 10 check (low_stock_threshold >= 0),
  min_quantity int not null default 1 check (min_quantity between 1 and 10000),
  max_quantity int check (max_quantity >= min_quantity and max_quantity <= 10000),
  weight_grams int check (weight_grams > 0),
  dimensions text check (length(dimensions) <= 60),
  color text check (length(color) <= 40),
  barcode text check (barcode ~ '^[0-9A-Za-z-]{4,40}$'),
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index eco_variants_product_idx on public.eco_product_variants (product_id, sort_order);

-- What the owner paid. Kept apart so that no customer-readable row ever carries it.
create table public.eco_variant_costs (
  variant_id uuid primary key references public.eco_product_variants (id) on delete cascade,
  purchase_cost numeric(12, 2) not null check (purchase_cost >= 0),
  updated_at timestamptz not null default now()
);

-- The first picture (lowest sort_order) is the main one.
create table public.eco_product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.eco_products (id) on delete cascade,
  variant_id uuid references public.eco_product_variants (id) on delete set null,
  path text not null check (length(path) <= 200),
  alt text check (length(alt) <= 160),
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index eco_images_product_idx on public.eco_product_images (product_id, sort_order, created_at);

create table public.eco_pincodes (
  pincode text primary key check (pincode ~ '^[1-9][0-9]{5}$'),
  area text check (length(area) <= 80),
  delivery_days int check (delivery_days between 1 and 60),
  extra_charge numeric(10, 2) not null default 0 check (extra_charge >= 0 and extra_charge < 100000),
  cod_available boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.eco_banners (
  id uuid primary key default gen_random_uuid(),
  placement text not null default 'offer' check (placement in ('hero', 'offer')),
  title text not null check (length(title) between 2 and 120),
  subtitle text check (length(subtitle) <= 300),
  image_path text check (length(image_path) <= 200),
  link_url text check (link_url ~ '^/[A-Za-z0-9/_?=&.%-]*$' and length(link_url) <= 300),
  button_label text check (length(button_label) <= 40),
  is_published boolean not null default false,
  sort_order int not null default 0,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);

-- ================================================================ shoppers
create table public.eco_cart_items (
  user_id uuid not null references public.profiles (id) on delete cascade,
  variant_id uuid not null references public.eco_product_variants (id) on delete cascade,
  quantity int not null check (quantity between 1 and 10000),
  added_at timestamptz not null default now(),
  primary key (user_id, variant_id)
);

create table public.eco_wishlist_items (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  product_id uuid not null references public.eco_products (id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

create table public.eco_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  full_name text not null check (length(full_name) between 2 and 80),
  phone text not null check (phone ~ '^\+?[0-9 ().-]{7,24}$'),
  line1 text not null check (length(line1) between 3 and 160),
  line2 text check (length(line2) <= 160),
  city text not null check (length(city) between 2 and 60),
  district text check (length(district) <= 60),
  state text not null check (length(state) between 2 and 60),
  postal_code text not null check (postal_code ~ '^[1-9][0-9]{5}$'),
  country text not null default 'India' check (country = 'India'),
  kind text not null default 'home' check (kind in ('home', 'work', 'other')),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index eco_addresses_user_idx on public.eco_addresses (user_id, created_at);
create unique index eco_addresses_one_default on public.eco_addresses (user_id) where is_default;

create table public.eco_newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (length(email) between 5 and 254),
  user_id uuid references public.profiles (id) on delete set null,
  status text not null default 'subscribed' check (status in ('subscribed', 'unsubscribed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ================================================================ coupons
create table public.eco_coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9_-]{3,30}$'),
  description text check (length(description) <= 200),
  kind text not null check (kind in ('percent', 'fixed', 'free_shipping')),
  value numeric(12, 2) not null default 0 check (value >= 0),
  min_order numeric(12, 2) not null default 0 check (min_order >= 0),
  max_discount numeric(12, 2) check (max_discount > 0),
  starts_at timestamptz,
  ends_at timestamptz,
  usage_limit int check (usage_limit > 0),
  per_customer_limit int check (per_customer_limit > 0),
  category_ids uuid[] not null default '{}', -- empty: every category
  product_ids uuid[] not null default '{}',  -- empty: every product
  is_active boolean not null default true,
  used_count int not null default 0 check (used_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((kind = 'percent' and value > 0 and value <= 100) or (kind = 'fixed' and value > 0) or kind = 'free_shipping'),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);

-- ================================================================ orders
create sequence private.eco_order_seq;
create sequence private.eco_invoice_seq;

create table public.eco_orders (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  customer_id uuid not null references public.profiles (id),
  request_id uuid not null, -- the checkout attempt, so a double press makes one order
  status public.eco_order_status not null,
  payment_method text not null check (payment_method in ('online', 'cod')),
  payment_status public.eco_payment_status not null default 'unpaid',
  subtotal numeric(12, 2) not null check (subtotal >= 0),
  discount numeric(12, 2) not null default 0 check (discount >= 0),
  shipping numeric(12, 2) not null default 0 check (shipping >= 0),
  tax_total numeric(12, 2) not null default 0 check (tax_total >= 0),
  total numeric(12, 2) not null check (total > 0),
  prices_include_gst boolean not null,
  coupon_id uuid references public.eco_coupons (id) on delete set null,
  coupon_code text,
  shipping_address jsonb not null, -- copied, so later address edits never change an order
  contact_email text,
  contact_phone text,
  notes text check (length(notes) <= 500),
  expires_at timestamptz, -- an unpaid online order gives its stock back after this
  courier text check (length(courier) <= 80),
  tracking_number text check (length(tracking_number) <= 60),
  tracking_url text check (tracking_url ~ '^https://' and length(tracking_url) <= 300),
  estimated_delivery date,
  shipped_at timestamptz,
  delivered_at timestamptz,
  cancel_reason text check (length(cancel_reason) <= 300),
  cancelled_at timestamptz,
  stock_released boolean not null default false,
  invoice_number text unique,
  invoiced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (customer_id, request_id)
);
create index eco_orders_customer_idx on public.eco_orders (customer_id, created_at desc);
create index eco_orders_status_idx on public.eco_orders (status, created_at desc);
create index eco_orders_time_idx on public.eco_orders (created_at desc);
create index eco_orders_expiry_idx on public.eco_orders (expires_at) where status in ('pending_payment', 'payment_failed');

-- Name, price and tax as they were when bought. Later catalogue changes never touch these.
create table public.eco_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.eco_orders (id) on delete cascade,
  product_id uuid references public.eco_products (id) on delete restrict,
  variant_id uuid references public.eco_product_variants (id) on delete restrict,
  product_name text not null,
  variant_name text not null,
  sku text not null,
  hsn_code text,
  image_path text,
  unit_price numeric(12, 2) not null,
  quantity int not null check (quantity > 0),
  gst_rate numeric(5, 2) not null,
  discount numeric(12, 2) not null default 0,
  taxable_amount numeric(12, 2) not null,
  tax_amount numeric(12, 2) not null,
  line_total numeric(12, 2) not null
);
create index eco_order_items_order_idx on public.eco_order_items (order_id);
create index eco_order_items_product_idx on public.eco_order_items (product_id);

create table public.eco_order_status_history (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.eco_orders (id) on delete cascade,
  status public.eco_order_status not null,
  note text check (length(note) <= 300),
  actor_id uuid,
  created_at timestamptz not null default now()
);
create index eco_history_order_idx on public.eco_order_status_history (order_id, created_at);

create table public.eco_coupon_usages (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references public.eco_coupons (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  order_id uuid not null unique references public.eco_orders (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index eco_coupon_usages_idx on public.eco_coupon_usages (coupon_id, user_id);

-- One checkout attempt with Razorpay. Written only by the website's server.
create table public.eco_payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.eco_orders (id),
  customer_id uuid not null references public.profiles (id),
  provider text not null default 'razorpay' check (provider = 'razorpay'),
  provider_order_id text not null unique check (length(provider_order_id) <= 64),
  amount numeric(12, 2) not null check (amount > 0),
  status text not null default 'created' check (status in ('created', 'paid', 'failed')),
  provider_payment_id text unique check (length(provider_payment_id) <= 64),
  failure_reason text check (length(failure_reason) <= 300),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index eco_payments_order_idx on public.eco_payments (order_id, created_at desc);

create table public.eco_refunds (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.eco_orders (id),
  payment_id uuid not null references public.eco_payments (id),
  amount numeric(12, 2) not null check (amount > 0),
  reason text check (length(reason) <= 300),
  status public.refund_status not null default 'requested',
  provider_refund_id text unique check (length(provider_refund_id) <= 64),
  failure_reason text check (length(failure_reason) <= 300),
  requested_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index eco_refunds_order_idx on public.eco_refunds (order_id);

-- ================================================================ stock history
create table public.eco_inventory_movements (
  id bigint generated always as identity primary key,
  variant_id uuid not null references public.eco_product_variants (id) on delete cascade,
  change int not null check (change <> 0),
  stock_after int not null,
  reason text not null check (reason in ('opening', 'order', 'order_cancelled', 'payment_expired', 'restock', 'correction', 'damaged', 'return')),
  order_id uuid references public.eco_orders (id) on delete set null,
  note text check (length(note) <= 300),
  actor_id uuid,
  created_at timestamptz not null default now()
);
create index eco_movements_variant_idx on public.eco_inventory_movements (variant_id, created_at desc);

-- ================================================================ reviews
create table public.eco_reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.eco_products (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  order_id uuid references public.eco_orders (id) on delete set null,
  reviewer_name text not null check (length(reviewer_name) between 1 and 80),
  rating smallint not null check (rating between 1 and 5),
  title text check (length(title) <= 120),
  body text not null check (length(body) between 5 and 2000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'hidden')),
  is_verified boolean not null default false,
  report_count int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, user_id)
);
create index eco_reviews_product_idx on public.eco_reviews (product_id, created_at desc) where status = 'approved';

create table public.eco_review_reports (
  review_id uuid not null references public.eco_reviews (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  reason text check (length(reason) <= 300),
  created_at timestamptz not null default now(),
  primary key (review_id, user_id)
);

-- Bulk and wholesale requests use customer_enquiries (business kalai-eco-plates, kind quotation),
-- which already has statuses, replies and quotations. Customers can read their own enquiry rows,
-- so the owner's private notes live in a table of their own that only the owner can read.
create table public.enquiry_notes (
  enquiry_id uuid primary key references public.customer_enquiries (id) on delete cascade,
  note text not null check (length(note) between 1 and 2000),
  updated_at timestamptz not null default now()
);

-- ================================================================ housekeeping triggers
do $$
declare t text;
begin
  foreach t in array array['eco_store_settings', 'eco_categories', 'eco_products', 'eco_product_variants', 'eco_variant_costs',
                           'eco_banners', 'eco_addresses', 'eco_newsletter_subscribers', 'eco_coupons', 'eco_orders',
                           'eco_payments', 'eco_refunds', 'eco_reviews', 'enquiry_notes'] loop
    execute format('create trigger %1$s_touch before update on public.%1$I for each row execute function private.touch_updated_at()', t);
  end loop;
end $$;

-- Stock changes only through the functions below, so every change is in the movement history.
create function private.eco_guard_stock() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.stock is distinct from old.stock and coalesce(current_setting('eco.stock', true), '') <> 'on' then
    raise exception 'USE_STOCK_ADJUSTMENT';
  end if;
  return new;
end $$;
create trigger eco_variants_stock before update of stock on public.eco_product_variants
  for each row execute function private.eco_guard_stock();

create function private.eco_opening_stock() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.stock > 0 then
    insert into public.eco_inventory_movements (variant_id, change, stock_after, reason, actor_id)
    values (new.id, new.stock, new.stock, 'opening', (select auth.uid()));
  end if;
  return null;
end $$;
create trigger eco_variants_opening after insert on public.eco_product_variants
  for each row execute function private.eco_opening_stock();

-- Moves stock by a signed amount and records why. Callers lock the variant first.
create function private.eco_move_stock(p_variant uuid, p_change int, p_reason text, p_order uuid, p_note text) returns int
language plpgsql security definer set search_path = '' as $$
declare v_after int;
begin
  perform set_config('eco.stock', 'on', true);
  update public.eco_product_variants set stock = stock + p_change where id = p_variant returning stock into v_after;
  perform set_config('eco.stock', '', true);
  if v_after is null then return null; end if;
  insert into public.eco_inventory_movements (variant_id, change, stock_after, reason, order_id, note, actor_id)
  values (p_variant, p_change, v_after, p_reason, p_order, left(p_note, 300), (select auth.uid()));
  return v_after;
end $$;

create function private.eco_publish_time() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    new.published_at := coalesce(new.published_at, now());
  end if;
  return new;
end $$;
create trigger eco_products_publish before insert or update of status on public.eco_products
  for each row execute function private.eco_publish_time();

-- One default address; the first address becomes it.
create function private.eco_address_default() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.eco_addresses where user_id = new.user_id and id <> new.id) then
    new.is_default := true;
  end if;
  if new.is_default then
    update public.eco_addresses set is_default = false where user_id = new.user_id and id <> new.id and is_default;
  end if;
  return new;
end $$;
create trigger eco_addresses_default before insert or update of is_default on public.eco_addresses
  for each row execute function private.eco_address_default();

create function private.eco_address_count() returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.eco_addresses where user_id = (select auth.uid());
$$;

-- Ratings shown on products are counted from approved reviews only.
create function private.eco_refresh_rating() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_product uuid := coalesce(new.product_id, old.product_id);
begin
  update public.eco_products p set
    rating_count = r.n, rating_average = coalesce(round(r.avg, 2), 0)
  from (select count(*)::int n, avg(rating) avg from public.eco_reviews where product_id = v_product and status = 'approved') r
  where p.id = v_product;
  return null;
end $$;
create trigger eco_reviews_rating after insert or update of status, rating or delete on public.eco_reviews
  for each row execute function private.eco_refresh_rating();

-- ================================================================ pricing
-- The one place prices are worked out, used for the cart, the checkout and the order itself.
-- p_items: [{"variant_id": "...", "quantity": 2}, ...]. Prices always come from the catalogue.
create function private.eco_price(p_user uuid, p_items jsonb, p_coupon text, p_pincode text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  s public.eco_store_settings;
  c public.eco_coupons;
  pin public.eco_pincodes;
  r record;
  v_lines jsonb := '[]';
  v_issues jsonb := '[]';
  v_valid jsonb := '[]';
  v_subtotal numeric := 0;
  v_eligible numeric := 0;
  v_discount numeric := 0;
  v_shipping numeric := 0;
  v_tax numeric := 0;
  v_total numeric := 0;
  v_coupon_code text := upper(nullif(trim(coalesce(p_coupon, '')), ''));
  v_coupon_error text;
  v_free_shipping boolean := false;
  v_pin text := nullif(trim(coalesce(p_pincode, '')), '');
  v_deliverable boolean := true;
  v_cod boolean;
  v_days int;
  v_line jsonb;
  v_left numeric;
  v_share numeric;
  v_amount numeric;
  v_line_tax numeric;
  v_i int := 0;
  v_count int;
  v_issue text;
  v_used int;
begin
  select * into s from public.eco_store_settings;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 60
     or exists (select 1 from jsonb_array_elements(p_items) e
                where jsonb_typeof(e) <> 'object'
                   or coalesce(e ->> 'variant_id', '') !~ '^[0-9a-fA-F-]{36}$'
                   or coalesce(e ->> 'quantity', '') !~ '^[0-9]{1,5}$') then
    raise exception 'INVALID_INPUT';
  end if;
  if v_pin is not null and v_pin !~ '^[1-9][0-9]{5}$' then raise exception 'INVALID_INPUT'; end if;

  for r in
    select i.vid, i.qty, v.id variant_id, v.sku, v.name variant_name, v.price, v.compare_at_price, v.stock, v.min_quantity, v.max_quantity,
      (v.is_active and p.status = 'published' and cat.is_active) is_available,
      p.id product_id, p.name_en, p.name_ta, p.slug, p.category_id, p.gst_rate, p.hsn_code,
      (select im.path from public.eco_product_images im where im.product_id = p.id and (im.variant_id is null or im.variant_id = v.id)
        order by (im.variant_id is not null) desc, im.sort_order, im.created_at limit 1) image_path
    from (select (e ->> 'variant_id')::uuid vid, least(sum((e ->> 'quantity')::int), 10000)::int qty
          from jsonb_array_elements(p_items) e group by 1) i
    left join public.eco_product_variants v on v.id = i.vid
    left join public.eco_products p on p.id = v.product_id
    left join public.eco_categories cat on cat.id = p.category_id
    where i.qty > 0
    order by i.vid
  loop
    v_issue := case
      when r.variant_id is null or not r.is_available then 'UNAVAILABLE'
      when r.stock < r.qty then 'OUT_OF_STOCK'
      when r.qty < r.min_quantity then 'BELOW_MINIMUM'
      when r.max_quantity is not null and r.qty > r.max_quantity then 'ABOVE_MAXIMUM'
    end;
    v_line := jsonb_build_object('variant_id', r.vid, 'product_id', r.product_id, 'product_name', r.name_en, 'product_name_ta', r.name_ta,
      'slug', r.slug, 'variant_name', r.variant_name, 'sku', r.sku, 'hsn_code', r.hsn_code, 'image_path', r.image_path,
      'unit_price', r.price, 'compare_at_price', r.compare_at_price, 'quantity', r.qty, 'gst_rate', r.gst_rate,
      'stock', case when r.is_available then r.stock else 0 end, 'min_quantity', r.min_quantity, 'max_quantity', r.max_quantity,
      'category_id', r.category_id, 'gross', round(coalesce(r.price, 0) * r.qty, 2), 'issue', v_issue);
    if v_issue is not null then
      v_issues := v_issues || jsonb_build_object('variant_id', r.vid, 'code', v_issue, 'stock', v_line -> 'stock');
      v_lines := v_lines || v_line;
    else
      v_valid := v_valid || v_line;
      v_subtotal := v_subtotal + round(r.price * r.qty, 2);
    end if;
  end loop;

  -- ---------------------------------------------------------- coupon
  if v_coupon_code is not null then
    select * into c from public.eco_coupons where code = v_coupon_code;
    if not found or not c.is_active then v_coupon_error := 'COUPON_INVALID';
    elsif (c.starts_at is not null and c.starts_at > now()) or (c.ends_at is not null and c.ends_at <= now()) then v_coupon_error := 'COUPON_EXPIRED';
    elsif c.usage_limit is not null and c.used_count >= c.usage_limit then v_coupon_error := 'COUPON_USED_UP';
    else
      if p_user is not null and c.per_customer_limit is not null then
        select count(*) into v_used from public.eco_coupon_usages where coupon_id = c.id and user_id = p_user;
        if v_used >= c.per_customer_limit then v_coupon_error := 'COUPON_USED_UP'; end if;
      end if;
      if v_coupon_error is null then
        select coalesce(sum((l ->> 'gross')::numeric), 0) into v_eligible from jsonb_array_elements(v_valid) l
        where (cardinality(c.product_ids) = 0 and cardinality(c.category_ids) = 0)
           or (l ->> 'product_id')::uuid = any (c.product_ids) or (l ->> 'category_id')::uuid = any (c.category_ids);
        if v_subtotal < c.min_order then v_coupon_error := 'COUPON_MIN_ORDER';
        elsif v_eligible <= 0 then v_coupon_error := 'COUPON_NOT_APPLICABLE';
        elsif c.kind = 'percent' then v_discount := round(v_eligible * c.value / 100, 2);
        elsif c.kind = 'fixed' then v_discount := least(c.value, v_eligible);
        else v_free_shipping := true;
        end if;
        if c.max_discount is not null then v_discount := least(v_discount, c.max_discount); end if;
      end if;
    end if;
  end if;

  -- ---------------------------------------------------------- lines: discount share, then tax
  select count(*) into v_count from jsonb_array_elements(v_valid) l
  where v_discount > 0 and ((cardinality(c.product_ids) = 0 and cardinality(c.category_ids) = 0)
     or (l ->> 'product_id')::uuid = any (c.product_ids) or (l ->> 'category_id')::uuid = any (c.category_ids));
  v_left := v_discount;
  for v_line in select l from jsonb_array_elements(v_valid) l loop
    v_share := 0;
    if v_discount > 0 and ((cardinality(c.product_ids) = 0 and cardinality(c.category_ids) = 0)
       or (v_line ->> 'product_id')::uuid = any (c.product_ids) or (v_line ->> 'category_id')::uuid = any (c.category_ids)) then
      v_i := v_i + 1;
      v_share := case when v_i = v_count then v_left else round(v_discount * (v_line ->> 'gross')::numeric / v_eligible, 2) end;
      v_share := least(v_share, v_left, (v_line ->> 'gross')::numeric);
      v_left := v_left - v_share;
    end if;
    v_amount := (v_line ->> 'gross')::numeric - v_share;
    if s.prices_include_gst then
      v_line_tax := round(v_amount * (v_line ->> 'gst_rate')::numeric / (100 + (v_line ->> 'gst_rate')::numeric), 2);
      v_line := v_line || jsonb_build_object('discount', v_share, 'taxable_amount', v_amount - v_line_tax, 'tax_amount', v_line_tax, 'line_total', v_amount);
      v_total := v_total + v_amount;
    else
      v_line_tax := round(v_amount * (v_line ->> 'gst_rate')::numeric / 100, 2);
      v_line := v_line || jsonb_build_object('discount', v_share, 'taxable_amount', v_amount, 'tax_amount', v_line_tax, 'line_total', v_amount + v_line_tax);
      v_total := v_total + v_amount + v_line_tax;
    end if;
    v_tax := v_tax + v_line_tax;
    v_lines := v_lines || v_line;
  end loop;

  -- ---------------------------------------------------------- delivery
  if v_pin is not null then
    select * into pin from public.eco_pincodes where pincode = v_pin and is_active;
    if not found and s.restrict_pincodes then v_deliverable := false; end if;
  end if;
  v_days := coalesce(pin.delivery_days, s.default_delivery_days);
  v_cod := s.cod_enabled and v_deliverable and coalesce(pin.cod_available, not s.restrict_pincodes or v_pin is null);
  if jsonb_array_length(v_valid) > 0 and not v_free_shipping then
    v_shipping := case when s.free_shipping_threshold is not null and v_subtotal - v_discount >= s.free_shipping_threshold then 0 else s.shipping_charge end
      + coalesce(pin.extra_charge, 0);
  end if;
  v_total := v_total + v_shipping;

  return jsonb_build_object(
    'lines', v_lines, 'issues', v_issues,
    'subtotal', v_subtotal, 'discount', v_discount, 'shipping', v_shipping, 'tax_total', v_tax, 'total', v_total,
    'prices_include_gst', s.prices_include_gst,
    'coupon', case when v_coupon_code is null then null else jsonb_build_object('code', v_coupon_code, 'kind', c.kind,
      'error', v_coupon_error, 'free_shipping', v_free_shipping) end,
    'coupon_id', case when v_coupon_code is not null and v_coupon_error is null then c.id end,
    'pincode', v_pin, 'deliverable', v_deliverable, 'delivery_days', v_days,
    'cod_available', v_cod and (s.cod_max_amount is null or v_total <= s.cod_max_amount),
    'online_available', s.online_payment_enabled,
    'free_shipping_threshold', s.free_shipping_threshold, 'store_enabled', s.store_enabled);
end $$;

-- Anyone, signed in or not, can price a cart. Nothing is saved.
create function public.eco_quote(p_items jsonb, p_coupon text default null, p_pincode text default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.eco_price((select auth.uid()), p_items, p_coupon, p_pincode) - 'coupon_id';
$$;

-- The signed-in shopper's saved cart, priced.
create function public.eco_cart_quote(p_coupon text default null, p_pincode text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'NOT_ALLOWED'; end if;
  return private.eco_price((select auth.uid()),
    (select coalesce(jsonb_agg(jsonb_build_object('variant_id', variant_id, 'quantity', quantity) order by added_at), '[]')
     from public.eco_cart_items where user_id = (select auth.uid())), p_coupon, p_pincode) - 'coupon_id';
end $$;

-- ================================================================ cart
-- Sets a quantity (0 removes the line). Checks the pack is on sale and the amount is allowed.
create function public.eco_cart_set(p_variant uuid, p_quantity int) returns int
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := (select auth.uid()); v public.eco_product_variants; v_ok boolean;
begin
  if v_user is null or private.current_app_role() is null then raise exception 'NOT_ALLOWED'; end if;
  if p_quantity is null or p_quantity < 0 or p_quantity > 10000 then raise exception 'INVALID_INPUT'; end if;
  if p_quantity = 0 then
    delete from public.eco_cart_items where user_id = v_user and variant_id = p_variant;
    return 0;
  end if;
  select vv.* into v from public.eco_product_variants vv
  join public.eco_products p on p.id = vv.product_id and p.status = 'published'
  join public.eco_categories c on c.id = p.category_id and c.is_active
  where vv.id = p_variant and vv.is_active;
  if not found then raise exception 'UNAVAILABLE'; end if;
  if p_quantity < v.min_quantity then raise exception 'BELOW_MINIMUM'; end if;
  if v.max_quantity is not null and p_quantity > v.max_quantity then raise exception 'ABOVE_MAXIMUM'; end if;
  if p_quantity > v.stock then raise exception 'OUT_OF_STOCK'; end if;
  select count(*) < 50 or exists (select 1 from public.eco_cart_items where user_id = v_user and variant_id = p_variant) into v_ok
  from public.eco_cart_items where user_id = v_user;
  if not v_ok then raise exception 'CART_FULL'; end if;
  insert into public.eco_cart_items (user_id, variant_id, quantity) values (v_user, p_variant, p_quantity)
  on conflict (user_id, variant_id) do update set quantity = excluded.quantity;
  return p_quantity;
end $$;

-- After sign-in: adds the guest cart kept in the browser. The same pack is never listed twice;
-- the larger of the two amounts is kept, within what is in stock. Unavailable packs are skipped.
create function public.eco_cart_merge(p_items jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := (select auth.uid()); r record; v_qty int; v_added int := 0;
begin
  if v_user is null or private.current_app_role() is null then raise exception 'NOT_ALLOWED'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 60
     or exists (select 1 from jsonb_array_elements(p_items) e where coalesce(e ->> 'variant_id', '') !~ '^[0-9a-fA-F-]{36}$'
                or coalesce(e ->> 'quantity', '') !~ '^[0-9]{1,5}$') then
    raise exception 'INVALID_INPUT';
  end if;
  for r in
    select v.id, v.stock, v.min_quantity, v.max_quantity, max((e ->> 'quantity')::int) qty, ci.quantity existing
    from jsonb_array_elements(p_items) e
    join public.eco_product_variants v on v.id = (e ->> 'variant_id')::uuid and v.is_active
    join public.eco_products p on p.id = v.product_id and p.status = 'published'
    join public.eco_categories c on c.id = p.category_id and c.is_active
    left join public.eco_cart_items ci on ci.user_id = v_user and ci.variant_id = v.id
    group by v.id, v.stock, v.min_quantity, v.max_quantity, ci.quantity
  loop
    v_qty := least(greatest(r.qty, coalesce(r.existing, 0)), r.stock, coalesce(r.max_quantity, 10000));
    if v_qty >= r.min_quantity and (r.existing is not null or (select count(*) from public.eco_cart_items where user_id = v_user) < 50) then
      insert into public.eco_cart_items (user_id, variant_id, quantity) values (v_user, r.id, v_qty)
      on conflict (user_id, variant_id) do update set quantity = excluded.quantity;
      v_added := v_added + 1;
    end if;
  end loop;
  return v_added;
end $$;

-- ================================================================ order helpers
create function private.eco_status(p_order uuid, p_status public.eco_order_status, p_note text, p_actor uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.eco_orders;
begin
  update public.eco_orders set status = p_status where id = p_order returning * into o;
  insert into public.eco_order_status_history (order_id, status, note, actor_id) values (p_order, p_status, left(p_note, 300), p_actor);
  perform private.notify(o.customer_id, 'eco_order_' || p_status::text,
    jsonb_build_object('order_id', o.id, 'number', o.number, 'business', 'kalai-eco-plates'));
end $$;

-- A GST invoice number, given once, when an order is confirmed. Numbered within India's
-- financial year (April to March), for example KEP/2026-27/00001.
create function private.eco_issue_invoice(p_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_now timestamp := now() at time zone 'Asia/Kolkata'; v_year int; v_prefix text;
begin
  v_year := extract(year from v_now)::int - case when extract(month from v_now) < 4 then 1 else 0 end;
  select invoice_prefix into v_prefix from public.eco_store_settings;
  update public.eco_orders set
    invoice_number = v_prefix || '/' || v_year || '-' || lpad(((v_year + 1) % 100)::text, 2, '0') || '/' || lpad(nextval('private.eco_invoice_seq')::text, 5, '0'),
    invoiced_at = now()
  where id = p_order and invoice_number is null;
end $$;

-- Gives an order's stock back once, and frees an unpaid order's coupon.
create function private.eco_restock(p_order uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.eco_orders; i record;
begin
  select * into o from public.eco_orders where id = p_order for update;
  if o.stock_released then return; end if;
  for i in select variant_id, sum(quantity)::int qty from public.eco_order_items where order_id = p_order and variant_id is not null
           group by variant_id order by variant_id loop
    perform 1 from public.eco_product_variants where id = i.variant_id for update;
    perform private.eco_move_stock(i.variant_id, i.qty, p_reason, p_order, null);
  end loop;
  update public.eco_orders set stock_released = true where id = p_order;
  if o.payment_status = 'unpaid' or o.payment_status = 'failed' then
    with gone as (delete from public.eco_coupon_usages where order_id = p_order returning coupon_id)
    update public.eco_coupons c set used_count = greatest(c.used_count - 1, 0) from gone where c.id = gone.coupon_id;
  end if;
end $$;

-- Online orders not paid in time give their stock back. Run before each checkout and by the
-- scheduled job.
create function private.eco_release_expired() returns int
language plpgsql security definer set search_path = '' as $$
declare o record; v_count int := 0;
begin
  for o in select id from public.eco_orders
           where status in ('pending_payment', 'payment_failed') and expires_at < now() and payment_status <> 'paid'
           order by created_at limit 200 for update skip locked loop
    perform private.eco_restock(o.id, 'payment_expired');
    update public.eco_orders set cancelled_at = now(), cancel_reason = 'Payment was not completed in time.', expires_at = null where id = o.id;
    perform private.eco_status(o.id, 'cancelled', 'Payment was not completed in time.', null);
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

create function public.eco_release_expired_orders() returns int
language sql security definer set search_path = '' as $$ select private.eco_release_expired(); $$;

-- Tells the owner about packs running low after an order.
create function private.eco_check_low_stock(p_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select v.id, v.sku, v.stock from public.eco_order_items i join public.eco_product_variants v on v.id = i.variant_id
           where i.order_id = p_order and v.stock <= v.low_stock_threshold loop
    perform private.notify_travel_staff(case when r.stock = 0 then 'staff_eco_out_of_stock' else 'staff_eco_low_stock' end,
      jsonb_build_object('variant_id', r.id, 'sku', r.sku, 'stock', r.stock, 'business', 'kalai-eco-plates'));
  end loop;
end $$;

-- ================================================================ checkout
-- Turns the signed-in shopper's cart into an order, in one transaction: prices from the
-- catalogue, stock taken under lock, coupon counted, cart emptied. Online orders wait for
-- payment; cash on delivery orders are confirmed at once. Repeating a request id returns the
-- order it already made.
create function public.eco_place_order(p_request uuid, p_address uuid, p_method text, p_coupon text default null, p_notes text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  s public.eco_store_settings;
  a public.eco_addresses;
  o public.eco_orders;
  q jsonb;
  l jsonb;
  v_coupon text := upper(nullif(trim(coalesce(p_coupon, '')), ''));
  v_notes text := nullif(trim(coalesce(p_notes, '')), '');
  v_email text;
begin
  if v_user is null or private.current_app_role() is null then raise exception 'NOT_ALLOWED'; end if;
  if p_request is null then raise exception 'INVALID_INPUT'; end if;
  select * into o from public.eco_orders where customer_id = v_user and request_id = p_request;
  if found then
    return jsonb_build_object('order_id', o.id, 'number', o.number, 'status', o.status, 'total', o.total, 'payment_method', o.payment_method);
  end if;
  if p_method is null or p_method not in ('online', 'cod') or length(v_notes) > 500 then raise exception 'INVALID_INPUT'; end if;

  perform private.eco_release_expired();
  select * into s from public.eco_store_settings;
  if not s.store_enabled then raise exception 'STORE_CLOSED'; end if;
  if p_method = 'online' and not s.online_payment_enabled then raise exception 'PAYMENT_METHOD_UNAVAILABLE'; end if;
  select * into a from public.eco_addresses where id = p_address and user_id = v_user;
  if not found then raise exception 'ADDRESS_REQUIRED'; end if;

  -- Locked in a fixed order, so two checkouts wait for each other instead of both taking the last pack.
  perform 1 from public.eco_product_variants where id in (select variant_id from public.eco_cart_items where user_id = v_user)
    order by id for update;
  if v_coupon is not null then perform 1 from public.eco_coupons where code = v_coupon for update; end if;

  q := private.eco_price(v_user,
    (select coalesce(jsonb_agg(jsonb_build_object('variant_id', variant_id, 'quantity', quantity)), '[]') from public.eco_cart_items where user_id = v_user),
    v_coupon, a.postal_code);
  if jsonb_array_length(q -> 'lines') = 0 then raise exception 'CART_EMPTY'; end if;
  if jsonb_array_length(q -> 'issues') > 0 then raise exception 'CART_CHANGED'; end if;
  if v_coupon is not null and q -> 'coupon' ->> 'error' is not null then raise exception '%', q -> 'coupon' ->> 'error'; end if;
  if not (q ->> 'deliverable')::boolean then raise exception 'NOT_DELIVERABLE'; end if;
  if p_method = 'cod' and not (q ->> 'cod_available')::boolean then raise exception 'COD_UNAVAILABLE'; end if;

  select email into v_email from public.profiles where id = v_user;
  insert into public.eco_orders (number, customer_id, request_id, status, payment_method, subtotal, discount, shipping, tax_total, total,
    prices_include_gst, coupon_id, coupon_code, shipping_address, contact_email, contact_phone, notes, expires_at)
  values (
    'KEP' || to_char(now() at time zone 'Asia/Kolkata', 'YYMMDD') || '-' || lpad(nextval('private.eco_order_seq')::text, 5, '0'),
    v_user, p_request, case when p_method = 'cod' then 'confirmed' else 'pending_payment' end::public.eco_order_status, p_method,
    (q ->> 'subtotal')::numeric, (q ->> 'discount')::numeric, (q ->> 'shipping')::numeric, (q ->> 'tax_total')::numeric, (q ->> 'total')::numeric,
    (q ->> 'prices_include_gst')::boolean, (q ->> 'coupon_id')::uuid, case when q ->> 'coupon_id' is not null then v_coupon end,
    jsonb_build_object('full_name', a.full_name, 'phone', a.phone, 'line1', a.line1, 'line2', a.line2, 'city', a.city,
      'district', a.district, 'state', a.state, 'postal_code', a.postal_code, 'country', a.country),
    v_email, a.phone, v_notes,
    case when p_method = 'online' then now() + make_interval(mins => s.payment_window_minutes) end)
  returning * into o;

  for l in select x from jsonb_array_elements(q -> 'lines') x loop
    insert into public.eco_order_items (order_id, product_id, variant_id, product_name, variant_name, sku, hsn_code, image_path,
      unit_price, quantity, gst_rate, discount, taxable_amount, tax_amount, line_total)
    values (o.id, (l ->> 'product_id')::uuid, (l ->> 'variant_id')::uuid, l ->> 'product_name', l ->> 'variant_name', l ->> 'sku',
      l ->> 'hsn_code', l ->> 'image_path', (l ->> 'unit_price')::numeric, (l ->> 'quantity')::int, (l ->> 'gst_rate')::numeric,
      (l ->> 'discount')::numeric, (l ->> 'taxable_amount')::numeric, (l ->> 'tax_amount')::numeric, (l ->> 'line_total')::numeric);
    perform private.eco_move_stock((l ->> 'variant_id')::uuid, -(l ->> 'quantity')::int, 'order', o.id, null);
  end loop;

  if o.coupon_id is not null then
    insert into public.eco_coupon_usages (coupon_id, user_id, order_id) values (o.coupon_id, v_user, o.id);
    update public.eco_coupons set used_count = used_count + 1 where id = o.coupon_id;
  end if;
  delete from public.eco_cart_items where user_id = v_user;

  insert into public.eco_order_status_history (order_id, status, actor_id) values (o.id, o.status, v_user);
  if o.status = 'confirmed' then perform private.eco_issue_invoice(o.id); end if;
  perform private.notify(v_user, 'eco_order_placed', jsonb_build_object('order_id', o.id, 'number', o.number, 'business', 'kalai-eco-plates'));
  if p_method = 'cod' then
    perform private.notify_travel_staff('staff_eco_order', jsonb_build_object('order_id', o.id, 'number', o.number, 'amount', o.total, 'business', 'kalai-eco-plates'));
  end if;
  perform private.eco_check_low_stock(o.id);
  return jsonb_build_object('order_id', o.id, 'number', o.number, 'status', o.status, 'total', o.total, 'payment_method', o.payment_method);
end $$;

-- ================================================================ online payments (server only)
-- Records the Razorpay order the server opened for exactly the order's total.
create function public.eco_save_payment_order(p_order uuid, p_customer uuid, p_provider_order text, p_amount numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.eco_orders;
begin
  select * into o from public.eco_orders where id = p_order and customer_id = p_customer for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if o.status not in ('pending_payment', 'payment_failed') or o.payment_method <> 'online' or o.payment_status = 'paid' then raise exception 'PAYMENT_NOT_DUE'; end if;
  if o.expires_at is not null and o.expires_at < now() then raise exception 'ORDER_EXPIRED'; end if;
  if p_amount is distinct from o.total then raise exception 'AMOUNT_MISMATCH'; end if;
  insert into public.eco_payments (order_id, customer_id, provider_order_id, amount) values (o.id, p_customer, p_provider_order, p_amount);
  -- Time to finish paying in the window that just opened.
  update public.eco_orders set expires_at = greatest(expires_at, now() + interval '20 minutes') where id = o.id;
end $$;

-- After the server has checked the signature and asked Razorpay itself. Safe to repeat.
create function public.eco_record_payment(p_provider_order text, p_payment_id text, p_amount numeric) returns text
language plpgsql security definer set search_path = '' as $$
declare y public.eco_payments; o public.eco_orders; i record; v_short boolean := false;
begin
  select * into y from public.eco_payments where provider_order_id = p_provider_order for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if y.status = 'paid' then return 'already_recorded'; end if;
  if p_amount is distinct from y.amount then raise exception 'AMOUNT_MISMATCH'; end if;
  select * into o from public.eco_orders where id = y.order_id for update;
  update public.eco_payments set status = 'paid', provider_payment_id = p_payment_id, paid_at = now(), failure_reason = null where id = y.id;

  if o.payment_status = 'paid' then
    -- A second payment for an order already paid: the owner refunds it.
    perform private.notify_travel_staff('staff_eco_refund_needed', jsonb_build_object('order_id', o.id, 'number', o.number, 'amount', y.amount, 'business', 'kalai-eco-plates'));
    return 'duplicate_payment';
  end if;
  update public.eco_orders set payment_status = 'paid' where id = o.id;

  if o.status = 'cancelled' and o.stock_released then
    -- Paid after the checkout window closed and the stock went back. Take it again if it is still there.
    perform 1 from public.eco_product_variants where id in (select variant_id from public.eco_order_items where order_id = o.id) order by id for update;
    for i in select variant_id, sum(quantity)::int qty from public.eco_order_items where order_id = o.id and variant_id is not null group by variant_id order by variant_id loop
      if not exists (select 1 from public.eco_product_variants where id = i.variant_id and stock >= i.qty) then v_short := true; end if;
    end loop;
    if v_short then
      perform private.notify_travel_staff('staff_eco_refund_needed', jsonb_build_object('order_id', o.id, 'number', o.number, 'amount', y.amount, 'business', 'kalai-eco-plates'));
      return 'paid_after_cancel';
    end if;
    for i in select variant_id, sum(quantity)::int qty from public.eco_order_items where order_id = o.id and variant_id is not null group by variant_id order by variant_id loop
      perform private.eco_move_stock(i.variant_id, -i.qty, 'order', o.id, 'Paid after the payment window');
    end loop;
    update public.eco_orders set stock_released = false, cancelled_at = null, cancel_reason = null where id = o.id;
  elsif o.status not in ('pending_payment', 'payment_failed') then
    return 'recorded';
  end if;

  update public.eco_orders set expires_at = null where id = o.id;
  perform private.eco_issue_invoice(o.id);
  perform private.eco_status(o.id, 'confirmed', 'Payment received', null);
  perform private.notify(o.customer_id, 'eco_payment_received', jsonb_build_object('order_id', o.id, 'number', o.number, 'amount', y.amount, 'business', 'kalai-eco-plates'));
  perform private.notify_travel_staff('staff_eco_order', jsonb_build_object('order_id', o.id, 'number', o.number, 'amount', o.total, 'business', 'kalai-eco-plates'));
  return 'recorded';
end $$;

create function public.eco_record_payment_failure(p_provider_order text, p_payment_id text, p_reason text) returns text
language plpgsql security definer set search_path = '' as $$
declare y public.eco_payments; o public.eco_orders;
begin
  select * into y from public.eco_payments where provider_order_id = p_provider_order for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if y.status = 'paid' then return 'already_paid'; end if;
  update public.eco_payments set status = 'failed', provider_payment_id = coalesce(p_payment_id, provider_payment_id), failure_reason = left(p_reason, 300) where id = y.id;
  select * into o from public.eco_orders where id = y.order_id for update;
  if o.status = 'pending_payment' then
    update public.eco_orders set payment_status = 'failed' where id = o.id;
    perform private.eco_status(o.id, 'payment_failed', null, null);
  end if;
  return 'recorded';
end $$;

-- ================================================================ refunds
-- The owner starts a refund of an online payment. The server then sends it to Razorpay.
create function public.eco_request_refund(p_order uuid, p_amount numeric, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare o public.eco_orders; y public.eco_payments; v_left numeric; v_id uuid;
begin
  if not private.is_super_admin() then raise exception 'NOT_ALLOWED'; end if;
  select * into o from public.eco_orders where id = p_order for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if o.payment_method <> 'online' or o.payment_status not in ('paid', 'partially_refunded') then raise exception 'NOTHING_TO_REFUND'; end if;
  select * into y from public.eco_payments where order_id = o.id and status = 'paid' order by paid_at limit 1;
  if not found then raise exception 'NOTHING_TO_REFUND'; end if;
  v_left := y.amount - coalesce((select sum(amount) from public.eco_refunds where payment_id = y.id and status <> 'failed'), 0);
  if p_amount is null or p_amount <= 0 or round(p_amount, 2) > v_left then raise exception 'REFUND_TOO_LARGE'; end if;
  insert into public.eco_refunds (order_id, payment_id, amount, reason, status, requested_by)
  values (o.id, y.id, round(p_amount, 2), left(nullif(trim(coalesce(p_reason, '')), ''), 300), 'processing', (select auth.uid()))
  returning id into v_id;
  if o.status in ('cancelled', 'cancellation_requested', 'delivered') then
    perform private.eco_status(o.id, 'refund_initiated', left(p_reason, 300), (select auth.uid()));
  end if;
  return jsonb_build_object('refund_id', v_id, 'provider_payment_id', y.provider_payment_id, 'amount', round(p_amount, 2), 'order_number', o.number);
end $$;

-- Server only: Razorpay's answer about a refund, by our id or by Razorpay's. Safe to repeat.
create function public.eco_update_refund(p_refund uuid, p_provider_refund_id text, p_status public.refund_status, p_reason text) returns text
language plpgsql security definer set search_path = '' as $$
declare f public.eco_refunds; o public.eco_orders; v_paid numeric; v_back numeric;
begin
  if p_refund is not null then select * into f from public.eco_refunds where id = p_refund for update;
  else select * into f from public.eco_refunds where provider_refund_id = p_provider_refund_id for update; end if;
  if not found then raise exception 'NOT_FOUND'; end if;
  if f.status in ('processed', 'failed') and f.status = p_status then return 'unchanged'; end if;
  if f.status = 'processed' then return 'already_processed'; end if;
  update public.eco_refunds set status = p_status, provider_refund_id = coalesce(p_provider_refund_id, provider_refund_id),
    failure_reason = case when p_status = 'failed' then left(p_reason, 300) end where id = f.id;
  select * into o from public.eco_orders where id = f.order_id for update;
  if p_status = 'processed' then
    select coalesce(sum(amount), 0) into v_paid from public.eco_payments where order_id = o.id and status = 'paid';
    select coalesce(sum(amount), 0) into v_back from public.eco_refunds where order_id = o.id and status = 'processed';
    update public.eco_orders set payment_status = case when v_back >= v_paid then 'refunded' else 'partially_refunded' end::public.eco_payment_status where id = o.id;
    perform private.notify(o.customer_id, 'eco_refund_processed', jsonb_build_object('order_id', o.id, 'number', o.number, 'amount', f.amount, 'business', 'kalai-eco-plates'));
    if v_back >= v_paid and o.status = 'refund_initiated' then perform private.eco_status(o.id, 'refunded', null, null); end if;
  elsif p_status = 'failed' then
    perform private.notify_travel_staff('staff_eco_refund_failed', jsonb_build_object('order_id', o.id, 'number', o.number, 'amount', f.amount, 'business', 'kalai-eco-plates'));
  end if;
  return 'recorded';
end $$;

-- ================================================================ order changes
-- The owner moves an order along. Cancelling gives the stock back; a paid order then needs a refund.
create function public.eco_set_order_status(p_order uuid, p_status public.eco_order_status, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.eco_orders; v_ok boolean; v_note text := left(nullif(trim(coalesce(p_note, '')), ''), 300);
begin
  if not private.is_super_admin() then raise exception 'NOT_ALLOWED'; end if;
  select * into o from public.eco_orders where id = p_order for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  v_ok := case o.status
    when 'pending_payment' then p_status = 'cancelled'
    when 'payment_failed' then p_status = 'cancelled'
    when 'confirmed' then p_status in ('processing', 'packed', 'cancelled')
    when 'processing' then p_status in ('packed', 'cancelled')
    when 'packed' then p_status in ('shipped', 'cancelled')
    when 'shipped' then p_status in ('out_for_delivery', 'delivered')
    when 'out_for_delivery' then p_status = 'delivered'
    when 'cancellation_requested' then p_status in ('cancelled', 'confirmed', 'processing')
    else false end;
  if not v_ok then raise exception 'INVALID_STATUS'; end if;
  if p_status = 'cancelled' then
    perform private.eco_restock(o.id, 'order_cancelled');
    update public.eco_orders set cancelled_at = now(), cancel_reason = coalesce(v_note, cancel_reason), expires_at = null where id = o.id;
  elsif p_status = 'shipped' then
    update public.eco_orders set shipped_at = now() where id = o.id;
  elsif p_status = 'delivered' then
    -- Cash on delivery: delivered means the cash was collected.
    update public.eco_orders set delivered_at = now(), shipped_at = coalesce(shipped_at, now()),
      payment_status = case when payment_method = 'cod' and payment_status = 'unpaid' then 'paid' else payment_status end
    where id = o.id;
  end if;
  perform private.eco_status(o.id, p_status, v_note, (select auth.uid()));
end $$;

create function public.eco_update_shipment(p_order uuid, p_courier text, p_tracking_number text, p_tracking_url text, p_estimated date) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.eco_orders;
begin
  if not private.is_super_admin() then raise exception 'NOT_ALLOWED'; end if;
  if length(p_courier) > 80 or length(p_tracking_number) > 60 or (nullif(p_tracking_url, '') is not null and p_tracking_url !~ '^https://')
     or length(p_tracking_url) > 300 then raise exception 'INVALID_INPUT'; end if;
  update public.eco_orders set courier = nullif(trim(p_courier), ''), tracking_number = nullif(trim(p_tracking_number), ''),
    tracking_url = nullif(trim(p_tracking_url), ''), estimated_delivery = p_estimated
  where id = p_order and status not in ('cancelled', 'refunded') returning * into o;
  if not found then raise exception 'INVALID_STATUS'; end if;
  perform private.notify(o.customer_id, 'eco_shipment_updated', jsonb_build_object('order_id', o.id, 'number', o.number, 'business', 'kalai-eco-plates'));
end $$;

-- The customer cancels. Before payment, or a cash order not yet packed: cancelled at once.
-- A paid order not yet packed: the owner is asked, and refunds it.
create function public.eco_cancel_order(p_order uuid, p_reason text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare o public.eco_orders; v_reason text := left(nullif(trim(coalesce(p_reason, '')), ''), 300);
begin
  if (select auth.uid()) is null or private.current_app_role() is null then raise exception 'NOT_ALLOWED'; end if;
  select * into o from public.eco_orders where id = p_order and customer_id = (select auth.uid()) for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if o.status in ('pending_payment', 'payment_failed') or (o.status in ('confirmed', 'processing') and o.payment_status = 'unpaid') then
    perform private.eco_restock(o.id, 'order_cancelled');
    update public.eco_orders set cancelled_at = now(), cancel_reason = v_reason, expires_at = null where id = o.id;
    perform private.eco_status(o.id, 'cancelled', v_reason, (select auth.uid()));
    if o.status not in ('pending_payment', 'payment_failed') then
      perform private.notify_travel_staff('staff_eco_cancelled', jsonb_build_object('order_id', o.id, 'number', o.number, 'business', 'kalai-eco-plates'));
    end if;
    return 'cancelled';
  elsif o.status in ('confirmed', 'processing') then
    update public.eco_orders set cancel_reason = v_reason where id = o.id;
    perform private.eco_status(o.id, 'cancellation_requested', v_reason, (select auth.uid()));
    perform private.notify_travel_staff('staff_eco_cancellation_requested', jsonb_build_object('order_id', o.id, 'number', o.number, 'business', 'kalai-eco-plates'));
    return 'requested';
  end if;
  raise exception 'INVALID_STATUS';
end $$;

-- ================================================================ stock (owner)
create function public.eco_adjust_stock(p_variant uuid, p_change int, p_reason text, p_note text default null) returns int
language plpgsql security definer set search_path = '' as $$
declare v_stock int;
begin
  if not private.is_super_admin() then raise exception 'NOT_ALLOWED'; end if;
  if p_change is null or p_change = 0 or abs(p_change) > 1000000 or p_reason not in ('restock', 'correction', 'damaged', 'return') then raise exception 'INVALID_INPUT'; end if;
  select stock into v_stock from public.eco_product_variants where id = p_variant for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if v_stock + p_change < 0 then raise exception 'STOCK_BELOW_ZERO'; end if;
  return private.eco_move_stock(p_variant, p_change, p_reason, null, p_note);
end $$;

-- ================================================================ reviews
-- Only someone who received the product may review it. Reviews wait for the owner's approval.
create function public.eco_submit_review(p_product uuid, p_rating int, p_title text, p_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := (select auth.uid()); v_order uuid; v_name text; v_id uuid;
begin
  if v_user is null or private.current_app_role() is null then raise exception 'NOT_ALLOWED'; end if;
  if p_rating is null or p_rating not between 1 and 5 or length(trim(coalesce(p_body, ''))) not between 5 and 2000 or length(p_title) > 120 then
    raise exception 'INVALID_INPUT';
  end if;
  select o.id into v_order from public.eco_orders o join public.eco_order_items i on i.order_id = o.id
  where o.customer_id = v_user and i.product_id = p_product and o.status = 'delivered' order by o.delivered_at desc limit 1;
  if v_order is null then raise exception 'REVIEW_NOT_ALLOWED'; end if;
  select coalesce(nullif(split_part(trim(full_name), ' ', 1), ''), 'Customer') into v_name from public.profiles where id = v_user;
  insert into public.eco_reviews (product_id, user_id, order_id, reviewer_name, rating, title, body, is_verified)
  values (p_product, v_user, v_order, left(v_name, 80), p_rating, nullif(trim(coalesce(p_title, '')), ''), trim(p_body), true)
  returning id into v_id;
  return v_id;
end $$;

create function public.eco_report_review(p_review uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or private.current_app_role() is null then raise exception 'NOT_ALLOWED'; end if;
  if not exists (select 1 from public.eco_reviews where id = p_review and status = 'approved') then raise exception 'NOT_FOUND'; end if;
  insert into public.eco_review_reports (review_id, user_id, reason) values (p_review, (select auth.uid()), left(nullif(trim(coalesce(p_reason, '')), ''), 300))
  on conflict do nothing;
  if found then update public.eco_reviews set report_count = report_count + 1 where id = p_review; end if;
end $$;

-- ================================================================ catalogue search
-- Published products with their lowest price, stock and sales. Sales are counted from real
-- orders that went ahead.
create function public.eco_search(
  p_query text default null, p_category text default null, p_min numeric default null, p_max numeric default null,
  p_in_stock boolean default false, p_on_sale boolean default false, p_material text default null, p_type text default null,
  p_sort text default 'featured', p_limit int default 24, p_offset int default 0, p_featured boolean default false, p_new boolean default false)
returns table (id uuid, slug text, name_en text, name_ta text, short_description text, category_slug text, category_name text,
  material text, product_type text, price numeric, compare_at_price numeric, in_stock boolean, variant_count int, single_variant_id uuid,
  rating_average numeric, rating_count int, sold bigint, image_path text, is_featured boolean, is_best_seller boolean, is_new_arrival boolean,
  total bigint)
language plpgsql stable security definer set search_path = '' as $$
declare v_q text := nullif(trim(coalesce(p_query, '')), '');
begin
  if length(v_q) > 100 or length(p_category) > 80 or length(p_material) > 120 or length(p_type) > 80 then raise exception 'INVALID_INPUT'; end if;
  v_q := replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_');
  return query
  with base as (
    select p.*, c.slug cslug, c.name_en cname,
      (select min(v.price) from public.eco_product_variants v where v.product_id = p.id and v.is_active) min_price,
      (select v.compare_at_price from public.eco_product_variants v where v.product_id = p.id and v.is_active order by v.price, v.sort_order limit 1) cmp,
      exists (select 1 from public.eco_product_variants v where v.product_id = p.id and v.is_active and v.stock > 0 and v.stock >= v.min_quantity) stocked,
      (select count(*)::int from public.eco_product_variants v where v.product_id = p.id and v.is_active) nvar,
      (select coalesce(sum(i.quantity), 0) from public.eco_order_items i join public.eco_orders o on o.id = i.order_id
        where i.product_id = p.id and o.status in ('confirmed', 'processing', 'packed', 'shipped', 'out_for_delivery', 'delivered')) sold_qty
    from public.eco_products p
    join public.eco_categories c on c.id = p.category_id and c.is_active
    left join public.eco_categories pc on pc.id = c.parent_id
    where p.status = 'published'
      and (p_category is null or c.slug = p_category or pc.slug = p_category)
      and (v_q is null or p.name_en ilike '%' || v_q || '%' or p.name_ta ilike '%' || v_q || '%' or p.keywords ilike '%' || v_q || '%'
           or p.short_description ilike '%' || v_q || '%' or p.description ilike '%' || v_q || '%' or c.name_en ilike '%' || v_q || '%'
           or exists (select 1 from public.eco_product_variants v where v.product_id = p.id and v.is_active and v.sku ilike '%' || v_q || '%'))
      and (nullif(p_material, '') is null or p.material ilike '%' || p_material || '%')
      and (nullif(p_type, '') is null or p.product_type ilike '%' || p_type || '%')
      and (not p_featured or p.is_featured)
      and (not p_new or p.is_new_arrival)
  )
  select b.id, b.slug, b.name_en, b.name_ta, b.short_description, b.cslug, b.cname, b.material, b.product_type, b.min_price, b.cmp,
    b.stocked, b.nvar,
    case when b.nvar = 1 then (select v.id from public.eco_product_variants v where v.product_id = b.id and v.is_active limit 1) end,
    b.rating_average, b.rating_count, b.sold_qty,
    (select im.path from public.eco_product_images im where im.product_id = b.id order by im.sort_order, im.created_at limit 1),
    b.is_featured, b.is_best_seller, b.is_new_arrival,
    count(*) over ()
  from base b
  where b.min_price is not null
    and (p_min is null or b.min_price >= p_min) and (p_max is null or b.min_price <= p_max)
    and (not p_in_stock or b.stocked)
    and (not p_on_sale or (b.cmp is not null and b.cmp > b.min_price))
  order by
    case when p_sort = 'price_asc' then b.min_price end asc,
    case when p_sort = 'price_desc' then b.min_price end desc,
    case when p_sort = 'newest' then b.published_at end desc,
    case when p_sort = 'best_selling' then b.sold_qty end desc,
    case when p_sort = 'rating' then b.rating_average end desc,
    case when p_sort = 'rating' then b.rating_count end desc,
    case when p_sort not in ('price_asc', 'price_desc', 'newest', 'best_selling', 'rating') or p_sort is null then b.is_featured end desc,
    b.published_at desc, b.id
  limit least(greatest(coalesce(p_limit, 24), 1), 60) offset greatest(coalesce(p_offset, 0), 0);
end $$;

-- ================================================================ owner dashboard
-- Money counted: totals of paid orders (online paid, or cash collected on delivery), less refunds.
create function public.eco_dashboard(p_months int default 12) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_month timestamp := date_trunc('month', now() at time zone 'Asia/Kolkata');
  v_first timestamp := date_trunc('month', now() at time zone 'Asia/Kolkata') - make_interval(months => least(greatest(p_months, 1), 24) - 1);
  v_paid text[] := array['paid', 'partially_refunded', 'refunded'];
begin
  if not private.is_super_admin() then raise exception 'NOT_ALLOWED'; end if;
  return jsonb_build_object(
    'sales', jsonb_build_object(
      'total', (select coalesce(sum(total), 0) from public.eco_orders where payment_status::text = any (v_paid))
               - (select coalesce(sum(amount), 0) from public.eco_refunds where status = 'processed'),
      'today', (select coalesce(sum(total), 0) from public.eco_orders where payment_status::text = any (v_paid) and (created_at at time zone 'Asia/Kolkata')::date = v_today),
      'month', (select coalesce(sum(total), 0) from public.eco_orders where payment_status::text = any (v_paid) and created_at at time zone 'Asia/Kolkata' >= v_month),
      'refunded', (select coalesce(sum(amount), 0) from public.eco_refunds where status = 'processed'),
      'cod_to_collect', (select coalesce(sum(total), 0) from public.eco_orders where payment_method = 'cod' and payment_status = 'unpaid'
        and status in ('confirmed', 'processing', 'packed', 'shipped', 'out_for_delivery'))),
    'orders', (select jsonb_build_object('total', count(*),
        'today', count(*) filter (where (created_at at time zone 'Asia/Kolkata')::date = v_today),
        'awaiting_payment', count(*) filter (where status in ('pending_payment', 'payment_failed')),
        'pending', count(*) filter (where status = 'confirmed'),
        'processing', count(*) filter (where status in ('processing', 'packed')),
        'shipping', count(*) filter (where status in ('shipped', 'out_for_delivery')),
        'delivered', count(*) filter (where status = 'delivered'),
        'cancellation_requested', count(*) filter (where status = 'cancellation_requested'),
        'cancelled', count(*) filter (where status in ('cancelled', 'refund_initiated', 'refunded')))
      from public.eco_orders),
    'customers', (select count(distinct customer_id) from public.eco_orders where status not in ('pending_payment', 'payment_failed')),
    'products', (select jsonb_build_object('total', count(*), 'published', count(*) filter (where status = 'published'),
        'draft', count(*) filter (where status = 'draft')) from public.eco_products where status <> 'archived'),
    'stock', (select jsonb_build_object(
        'low', count(*) filter (where v.stock > 0 and v.stock <= v.low_stock_threshold),
        'out', count(*) filter (where v.stock = 0))
      from public.eco_product_variants v join public.eco_products p on p.id = v.product_id
      where v.is_active and p.status = 'published'),
    'enquiries', (select count(*) from public.customer_enquiries where business_slug = 'kalai-eco-plates' and status in ('new', 'in_progress')),
    'reviews_waiting', (select count(*) from public.eco_reviews where status = 'pending'),
    'months', (select jsonb_agg(jsonb_build_object('month', to_char(m, 'YYYY-MM'),
        'sales', (select coalesce(sum(total), 0) from public.eco_orders where payment_status::text = any (v_paid)
          and date_trunc('month', created_at at time zone 'Asia/Kolkata') = m),
        'orders', (select count(*) from public.eco_orders where status not in ('pending_payment', 'payment_failed')
          and date_trunc('month', created_at at time zone 'Asia/Kolkata') = m)) order by m)
      from generate_series(v_first, v_month, interval '1 month') m),
    'best_sellers', (select coalesce(jsonb_agg(x order by x.quantity desc), '[]') from (
        select i.product_id, max(i.product_name) name, sum(i.quantity) quantity, sum(i.line_total) revenue
        from public.eco_order_items i join public.eco_orders o on o.id = i.order_id
        where o.status in ('confirmed', 'processing', 'packed', 'shipped', 'out_for_delivery', 'delivered')
        group by i.product_id order by sum(i.quantity) desc limit 5) x),
    'low_stock', (select coalesce(jsonb_agg(x order by x.stock), '[]') from (
        select v.id, v.product_id, p.name_en product, v.name variant, v.sku, v.stock, v.low_stock_threshold
        from public.eco_product_variants v join public.eco_products p on p.id = v.product_id
        where v.is_active and p.status <> 'archived' and v.stock <= v.low_stock_threshold order by v.stock limit 10) x));
end $$;

-- ================================================================ existing functions that learn about the store
create or replace function private.audit_safe(p_row jsonb, p_changed text[]) returns jsonb
language sql immutable set search_path = '' as $$
  select nullif(coalesce(jsonb_object_agg(key, value), '{}'), '{}') from jsonb_each(p_row)
  where key = any (p_changed) and key in (
    'role', 'status', 'payment_status', 'is_active', 'is_published', 'kind', 'sort_order', 'name_en', 'title_en', 'category',
    'amount', 'method', 'final_fare', 'estimated_total', 'model', 'rate', 'base_fare', 'minimum_charge', 'included_km_per_day',
    'extra_km_rate', 'driver_allowance_per_day', 'night_charge', 'waiting_rate_per_hour', 'toll_charge', 'parking_charge',
    'per_stop_charge', 'discount_percent', 'price', 'price_unit', 'price_note', 'stock_status', 'quote_amount', 'quote_status',
    'quote_valid_until', 'online_booking', 'seats', 'archived_at', 'insurance_expiry', 'permit_expiry', 'fitness_expiry',
    'tax_percent', 'tax_label', 'payment_policy', 'advance_percent', 'cash_payment_enabled', 'online_payment_enabled',
    'cancellation_cutoff_hours', 'cancellation_fee_percent', 'minimum_notice_hours', 'location_interval_seconds',
    'airport_transfers_enabled', 'disabled_trip_types', 'vehicle_id', 'driver_id', 'default_vehicle_id', 'expires_on',
    -- Kalai Eco Plates
    'sku', 'slug', 'stock', 'compare_at_price', 'gst_rate', 'hsn_code', 'low_stock_threshold', 'min_quantity', 'max_quantity',
    'is_featured', 'is_best_seller', 'is_new_arrival', 'category_id', 'code', 'value', 'min_order', 'max_discount', 'usage_limit',
    'per_customer_limit', 'starts_at', 'ends_at', 'placement', 'shipping_charge', 'free_shipping_threshold', 'cod_enabled',
    'cod_max_amount', 'prices_include_gst', 'restrict_pincodes', 'store_enabled', 'gstin', 'invoice_prefix', 'total',
    'courier', 'tracking_number', 'estimated_delivery', 'invoice_number', 'extra_charge', 'cod_available', 'delivery_days');
$$;

create or replace function private.audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_row jsonb := coalesce(v_new, v_old);
  v_changed text[] := '{}';
  v_keys text[];
begin
  if tg_op = 'UPDATE' then
    select coalesce(array_agg(n.key order by n.key), '{}') into v_changed
    from jsonb_each(v_new) n where n.value is distinct from v_old -> n.key and n.key <> 'updated_at';
    if v_changed = '{}' then return null; end if;
    v_keys := v_changed;
  else
    select array_agg(k) into v_keys from jsonb_object_keys(v_row) k;
  end if;
  insert into public.activity_logs (actor_id, action, entity, entity_id, changed, business_slug, old_values, new_values, request_id)
  values ((select auth.uid()), lower(tg_op), tg_table_name,
    coalesce(v_row ->> 'id', v_row ->> 'user_id', v_row ->> 'vehicle_id', v_row ->> 'driver_id', v_row ->> 'variant_id', v_row ->> 'pincode', v_row ->> 'platform'), v_changed,
    case when v_row ? 'business_slug' then v_row ->> 'business_slug'
         when tg_table_name in ('projects', 'project_images') then 'kalai-construction'
         when tg_table_name like 'eco\_%' then 'kalai-eco-plates'
         when tg_table_name in ('user_roles', 'profiles', 'company_settings', 'social_links') then null
         else 'kalai-travels' end,
    private.audit_safe(v_old, v_keys), private.audit_safe(v_new, v_keys), private.request_id());
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['eco_store_settings', 'eco_categories', 'eco_products', 'eco_product_variants', 'eco_variant_costs',
                           'eco_pincodes', 'eco_coupons', 'eco_banners', 'eco_refunds'] loop
    execute format('create trigger audit_%1$s after insert or update or delete on public.%1$I for each row execute function private.audit()', t);
  end loop;
end $$;
create trigger audit_eco_product_images after insert or delete on public.eco_product_images for each row execute function private.audit();
create trigger audit_eco_orders after update of status, payment_status, courier, tracking_number, estimated_delivery on public.eco_orders
  for each row execute function private.audit();
create trigger audit_eco_reviews after update of status or delete on public.eco_reviews for each row execute function private.audit();

-- Customers of the store show up under Kalai Eco Plates in the owner's customer list.
create or replace function public.owner_customers(p_business text default null, p_search text default null, p_status public.account_status default null,
  p_limit int default 25, p_offset int default 0)
returns table (id uuid, full_name text, email text, phone text, status public.account_status, created_at timestamptz,
  bookings bigint, enquiries bigint, paid numeric, total bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_super_admin() then raise exception 'NOT_ALLOWED'; end if;
  return query
  select p.id, p.full_name, p.email, p.phone, p.status, p.created_at,
    (select count(*) from public.bookings b where b.customer_id = p.id)
      + (select count(*) from public.eco_orders o where o.customer_id = p.id and o.status not in ('pending_payment', 'payment_failed')),
    (select count(*) from public.customer_enquiries e where e.customer_id = p.id),
    (select coalesce(sum(y.amount), 0) from public.payments y join public.bookings b on b.id = y.booking_id where b.customer_id = p.id)
      - (select coalesce(sum(f.amount), 0) from public.refunds f join public.bookings b on b.id = f.booking_id where b.customer_id = p.id and f.status = 'processed')
      + (select coalesce(sum(o.total), 0) from public.eco_orders o where o.customer_id = p.id and o.payment_status in ('paid', 'partially_refunded', 'refunded'))
      - (select coalesce(sum(f.amount), 0) from public.eco_refunds f join public.eco_orders o on o.id = f.order_id where o.customer_id = p.id and f.status = 'processed'),
    count(*) over ()
  from public.profiles p join public.user_roles r on r.user_id = p.id and r.role = 'CUSTOMER'
  where (p_status is null or p.status = p_status)
    and (nullif(p_search, '') is null or strpos(lower(concat_ws(' ', p.full_name, p.email, p.phone)), lower(p_search)) > 0)
    and (p_business is null
      or (p_business = 'kalai-travels' and exists (select 1 from public.bookings b where b.customer_id = p.id))
      or (p_business = 'kalai-eco-plates' and exists (select 1 from public.eco_orders o where o.customer_id = p.id))
      or exists (select 1 from public.customer_enquiries e where e.customer_id = p.id and e.business_slug = p_business))
  order by p.created_at desc, p.id
  limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
end $$;

create or replace function public.platform_version() returns int language sql immutable set search_path = '' as $$ select 10 $$;

-- ================================================================ row level security
do $$
declare t text;
begin
  foreach t in array array['eco_store_settings', 'eco_categories', 'eco_products', 'eco_product_variants', 'eco_variant_costs',
                           'eco_product_images', 'eco_pincodes', 'eco_banners', 'eco_cart_items', 'eco_wishlist_items', 'eco_addresses',
                           'eco_newsletter_subscribers', 'eco_coupons', 'eco_orders', 'eco_order_items', 'eco_order_status_history',
                           'eco_coupon_usages', 'eco_payments', 'eco_refunds', 'eco_inventory_movements', 'eco_reviews', 'eco_review_reports',
                           'enquiry_notes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
grant usage on sequence private.eco_order_seq, private.eco_invoice_seq to service_role;

-- Public catalogue.
grant select on public.eco_store_settings, public.eco_categories, public.eco_products, public.eco_product_variants,
  public.eco_product_images, public.eco_pincodes, public.eco_banners to anon, authenticated;
-- Reviews without who wrote them or how often they were reported.
grant select (id, product_id, reviewer_name, rating, title, body, status, is_verified, report_count, created_at) on public.eco_reviews to anon, authenticated;

create policy "anyone reads store settings" on public.eco_store_settings for select to anon, authenticated using (true);
create policy "anyone reads active categories" on public.eco_categories for select to anon, authenticated using (is_active);
create policy "anyone reads published products" on public.eco_products for select to anon, authenticated using (status = 'published');
create policy "anyone reads packs on sale" on public.eco_product_variants for select to anon, authenticated
  using (is_active and exists (select 1 from public.eco_products p where p.id = product_id and p.status = 'published'));
create policy "anyone reads pictures of published products" on public.eco_product_images for select to anon, authenticated
  using (exists (select 1 from public.eco_products p where p.id = product_id and p.status = 'published'));
create policy "anyone reads delivery areas" on public.eco_pincodes for select to anon, authenticated using (is_active);
create policy "anyone reads live banners" on public.eco_banners for select to anon, authenticated
  using (is_published and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now()));
create policy "anyone reads approved reviews" on public.eco_reviews for select to anon, authenticated using (status = 'approved');
create policy "the owner reads every review" on public.eco_reviews for select to authenticated using ((select private.is_super_admin()));

-- The owner manages the catalogue and settings.
grant update on public.eco_store_settings to authenticated;
grant insert, update, delete on public.eco_categories, public.eco_products, public.eco_product_variants, public.eco_product_images,
  public.eco_pincodes, public.eco_banners to authenticated;
grant select, insert, update, delete on public.eco_variant_costs, public.eco_coupons, public.enquiry_notes to authenticated;
grant update (status) on public.eco_reviews to authenticated;
grant select, update, delete on public.eco_newsletter_subscribers to authenticated;
grant select on public.eco_inventory_movements, public.eco_coupon_usages, public.eco_review_reports to authenticated;
create policy "the owner changes store settings" on public.eco_store_settings for update to authenticated
  using ((select private.is_super_admin())) with check ((select private.is_super_admin()));
do $$
declare t text;
begin
  foreach t in array array['eco_categories', 'eco_products', 'eco_product_variants', 'eco_product_images', 'eco_pincodes', 'eco_banners',
                           'eco_variant_costs', 'eco_coupons', 'eco_newsletter_subscribers', 'enquiry_notes'] loop
    execute format('create policy "the owner manages %1$s" on public.%1$I for all to authenticated
                    using ((select private.is_super_admin())) with check ((select private.is_super_admin()))', t);
  end loop;
  foreach t in array array['eco_inventory_movements', 'eco_coupon_usages', 'eco_review_reports'] loop
    execute format('create policy "the owner reads %1$s" on public.%1$I for select to authenticated using ((select private.is_super_admin()))', t);
  end loop;
end $$;
create policy "the owner moderates reviews" on public.eco_reviews for update to authenticated
  using ((select private.is_super_admin())) with check ((select private.is_super_admin()));

-- Shoppers: their own cart, wishlist and addresses. Cart amounts change through eco_cart_set.
grant select, delete on public.eco_cart_items to authenticated;
grant select, insert, delete on public.eco_wishlist_items to authenticated;
grant select, insert, update, delete on public.eco_addresses to authenticated;
create policy "people read their cart" on public.eco_cart_items for select to authenticated using (user_id = (select auth.uid()));
create policy "people empty their cart" on public.eco_cart_items for delete to authenticated using (user_id = (select auth.uid()));
create policy "people read their wishlist" on public.eco_wishlist_items for select to authenticated using (user_id = (select auth.uid()));
create policy "people save to their wishlist" on public.eco_wishlist_items for insert to authenticated
  with check (user_id = (select auth.uid()) and private.current_app_role() is not null
    and exists (select 1 from public.eco_products p where p.id = product_id and p.status = 'published'));
create policy "people remove from their wishlist" on public.eco_wishlist_items for delete to authenticated using (user_id = (select auth.uid()));
create policy "people read their addresses" on public.eco_addresses for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_super_admin()));
create policy "people add addresses" on public.eco_addresses for insert to authenticated
  with check (user_id = (select auth.uid()) and private.current_app_role() is not null and private.eco_address_count() < 20);
create policy "people change their addresses" on public.eco_addresses for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "people remove their addresses" on public.eco_addresses for delete to authenticated using (user_id = (select auth.uid()));

-- Orders and money: the customer's own, and the owner. Written only through the functions above.
grant select on public.eco_orders, public.eco_order_items, public.eco_order_status_history, public.eco_payments, public.eco_refunds to authenticated;
create policy "customers and the owner read orders" on public.eco_orders for select to authenticated
  using (customer_id = (select auth.uid()) or (select private.is_super_admin()));
create policy "customers and the owner read order lines" on public.eco_order_items for select to authenticated
  using (exists (select 1 from public.eco_orders o where o.id = order_id));
create policy "customers and the owner read order history" on public.eco_order_status_history for select to authenticated
  using (exists (select 1 from public.eco_orders o where o.id = order_id));
create policy "customers and the owner read payments" on public.eco_payments for select to authenticated
  using (customer_id = (select auth.uid()) or (select private.is_super_admin()));
create policy "customers and the owner read refunds" on public.eco_refunds for select to authenticated
  using (exists (select 1 from public.eco_orders o where o.id = order_id));
-- eco_newsletter_subscribers: added by the website's server; read by the owner.

-- ================================================================ function permissions
-- Only this migration's functions: start from nothing, then grant what each caller needs.
do $$
declare f record;
begin
  for f in select p.oid::regprocedure sig from pg_proc p
           where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace) and p.proname like 'eco\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;
grant execute on all functions in schema public to service_role;
grant execute on function private.eco_address_count() to authenticated;
grant execute on function public.eco_quote(jsonb, text, text), public.eco_search(text, text, numeric, numeric, boolean, boolean, text, text, text, int, int, boolean, boolean)
  to anon, authenticated;
grant execute on function public.eco_cart_quote(text, text), public.eco_cart_set(uuid, int), public.eco_cart_merge(jsonb),
  public.eco_place_order(uuid, uuid, text, text, text), public.eco_cancel_order(uuid, text), public.eco_submit_review(uuid, int, text, text),
  public.eco_report_review(uuid, text), public.eco_set_order_status(uuid, public.eco_order_status, text),
  public.eco_update_shipment(uuid, text, text, text, date), public.eco_request_refund(uuid, numeric, text),
  public.eco_adjust_stock(uuid, int, text, text), public.eco_dashboard(int)
to authenticated;
-- Server only (service role): eco_save_payment_order, eco_record_payment, eco_record_payment_failure,
-- eco_update_refund, eco_release_expired_orders.
