create table posts (
    id           text primary key,
    slug         text        not null unique,
    title        text        not null,
    category     text        not null check (category in ('Blog', 'News', 'Events')),
    excerpt      text        not null default '',
    body         text        not null default '',
    image        text        not null default '',
    video_url    text        not null default '',
    author       text        not null default '',
    publish_date text        not null default '',
    published    boolean     not null default false,
    placeholder  boolean     not null default false,
    created_at   timestamptz not null default now(),
    updated_at   timestamptz
);

create index posts_public_idx on posts (published, publish_date desc, created_at desc);

create table comments (
    id         text primary key,
    post_id    text        not null references posts (id) on delete cascade,
    post_title text        not null,
    name       text        not null,
    message    text        not null,
    approved   boolean     not null default false,
    created_at timestamptz not null default now()
);

create index comments_post_idx on comments (post_id, created_at);

create table inquiries (
    id         text primary key,
    name       text        not null,
    email      text        not null,
    message    text        not null,
    service    text        not null default '',
    created_at timestamptz not null default now()
);

create table admin_sessions (
    token_hash text primary key,
    expires_at timestamptz not null
);

create table app_meta (
    key   text primary key,
    value text
);
