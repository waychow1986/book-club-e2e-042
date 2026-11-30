-- 读书会网站初始数据模型（编码计划 §3）。所有外键 on delete restrict，没有级联删除（BR-8）。

create table months (
  month       char(7)     primary key check (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  book_title  varchar(60) not null,
  book_author varchar(60) not null,
  status      text        not null check (status in ('draft', 'published')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table sessions (
  id         bigint generated always as identity primary key,
  month      char(7)      not null references months (month) on delete restrict,
  starts_at  timestamptz  not null,
  ends_at    timestamptz  not null,
  location   varchar(100) not null,
  capacity   int          not null check (capacity between 1 and 200),
  created_at timestamptz  not null default now(),
  check (ends_at > starts_at)
);
create index sessions_month_starts_idx on sessions (month, starts_at);
create index sessions_starts_idx on sessions (starts_at);

create table registrations (
  id            bigint generated always as identity primary key,
  session_id    bigint      not null references sessions (id) on delete restrict,
  name          varchar(20) not null,
  phone         char(11)    not null,
  registered_at timestamptz not null,
  attended      boolean     not null default false,
  constraint registrations_session_phone_key unique (session_id, phone)
);

create table walkins (
  id          bigint generated always as identity primary key,
  session_id  bigint      not null references sessions (id) on delete restrict,
  name        varchar(20) not null,
  phone       char(11),
  recorded_at timestamptz not null
);
create index walkins_session_idx on walkins (session_id);

create table organizer_sessions (
  token_hash char(64)    primary key,
  username   varchar(40) not null,
  expires_at timestamptz not null
);
