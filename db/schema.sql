create table if not exists users (
  id            uuid primary key default gen_random_uuid(),
  email         text unique,
  password_hash text,
  name          text not null,
  diet          text not null check (diet in ('veg','jain','eggetarian','nonveg')),
  allergens     text[] not null default '{}',
  city          text not null,
  address       text not null,
  lat           double precision not null,
  lng           double precision not null,
  budget        integer not null check (budget > 0),
  created_at    timestamptz not null default now()
);

create table if not exists tokens (
  token_hash text primary key,
  user_id    uuid not null references users(id) on delete cascade,
  kind       text not null check (kind in ('session','mcp')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists tokens_user on tokens(user_id);

create table if not exists restaurants (
  id          text primary key,
  name        text not null,
  city        text not null,
  cuisine     text not null,
  description text not null,                 -- untrusted, never sent to a model
  lat         double precision not null,
  lng         double precision not null,
  rating      real not null,
  open_hours  text not null,
  is_open     boolean not null,
  price_band  integer not null
);
create index if not exists restaurants_city on restaurants(city);

create table if not exists dishes (
  id            text primary key,
  restaurant_id text not null references restaurants(id),
  name          text not null,
  veg_type      text not null check (veg_type in ('veg','egg','nonveg')),
  jain_friendly boolean not null,
  spice_level   integer not null,
  allergens     text[] not null default '{}',
  price         integer not null check (price > 0),
  prep_minutes  integer not null,
  rating        real not null
);
create index if not exists dishes_restaurant on dishes(restaurant_id);

create table if not exists carts (
  user_id       uuid primary key references users(id) on delete cascade,
  restaurant_id text references restaurants(id),
  share_code    text unique,
  updated_at    timestamptz not null default now()
);
create table if not exists cart_items (
  user_id  uuid not null references carts(user_id) on delete cascade,
  dish_id  text not null references dishes(id),
  added_by text not null default '',
  quantity integer not null check (quantity between 1 and 50),
  primary key (user_id, dish_id, added_by)
);

create table if not exists orders (
  id            text primary key,
  user_id       uuid not null references users(id) on delete cascade,
  restaurant_id text not null references restaurants(id),
  total         integer not null,
  address       text not null,
  eta_minutes   integer not null,
  placed_at     timestamptz not null default now(),
  cancelled_at  timestamptz
);
create index if not exists orders_user on orders(user_id, placed_at desc);
create table if not exists order_items (
  order_id text not null references orders(id) on delete cascade,
  dish_id  text not null references dishes(id),
  name     text not null,
  price    integer not null,
  quantity integer not null,
  added_by text not null default '',
  primary key (order_id, dish_id, added_by)
);

create table if not exists confirmations (
  id          text primary key,
  user_id     uuid not null references users(id) on delete cascade,
  fingerprint text not null,
  total       integer not null,
  stage       integer not null default 1,
  created_at  timestamptz not null default clock_timestamp(),
  expires_at  timestamptz not null,
  used_at     timestamptz,
  order_id    text references orders(id) on delete cascade
);
create index if not exists confirmations_user on confirmations(user_id);

create table if not exists rate_limits (
  key          text primary key,
  window_start timestamptz not null,
  count        integer not null
);
