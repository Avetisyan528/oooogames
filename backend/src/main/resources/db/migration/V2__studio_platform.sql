-- Studio platform: accounts, team, portfolio, services, localized content and inquiry routing.
--
-- Localized text columns are jsonb objects keyed by locale: {"en": "...", "hy": "...", "ru": "..."}.
-- English is the fallback language; a missing or empty key means "not translated yet".
-- Every statement keeps existing rows (posts, comments, inquiries) intact.

-- Team and accounts ---------------------------------------------------------------------------

create table team_members (
    id             text primary key,
    slug           text        not null unique,
    display_name   text        not null,
    role           jsonb       not null default '{}',
    bio            jsonb       not null default '{}',
    portrait       text        not null default '',
    links          jsonb       not null default '[]',
    sort_order     integer     not null default 0,
    -- 'former' members keep their credits but leave the team grid.
    status         text        not null default 'active' check (status in ('active', 'former')),
    public_profile boolean     not null default true,
    created_at     timestamptz not null default now(),
    updated_at     timestamptz
);

create table accounts (
    id                  text primary key,
    login               text        not null unique check (login = lower(login)),
    -- PHC string ($argon2id$...) or a legacy "scrypt$salt:hex" hash; null until the invitation is claimed.
    password_hash       text,
    role                text        not null default 'member' check (role in ('owner', 'member')),
    permissions         jsonb       not null default '[]',
    active              boolean     not null default true,
    member_id           text unique references team_members (id) on delete set null,
    created_at          timestamptz not null default now(),
    password_changed_at timestamptz
);

-- Replaces the single-administrator sessions; everyone signs in again once after this migration.
drop table admin_sessions;

create table sessions (
    token_hash text primary key,
    account_id text        not null references accounts (id) on delete cascade,
    created_at timestamptz not null default now(),
    expires_at timestamptz not null
);

create index sessions_account_idx on sessions (account_id);

-- Single-use links: 'invite' sets the first password, 'reset' recovers access. Only the SHA-256 is stored.
create table account_tokens (
    id         text primary key,
    account_id text        not null references accounts (id) on delete cascade,
    token_hash text        not null unique,
    purpose    text        not null check (purpose in ('invite', 'reset')),
    created_by text references accounts (id) on delete set null,
    created_at timestamptz not null default now(),
    expires_at timestamptz not null,
    used_at    timestamptz,
    revoked_at timestamptz
);

create index account_tokens_account_idx on account_tokens (account_id);

-- Portfolio -----------------------------------------------------------------------------------

create table categories (
    id         text primary key,
    slug       text        not null unique,
    name       jsonb       not null default '{}',
    sort_order integer     not null default 0,
    archived   boolean     not null default false,
    created_at timestamptz not null default now(),
    updated_at timestamptz
);

create table projects (
    id                text primary key,
    slug              text        not null unique,
    title             jsonb       not null default '{}',
    summary           jsonb       not null default '{}',
    description       jsonb       not null default '{}',
    -- One item per line.
    highlights        jsonb       not null default '{}',
    origin            jsonb       not null default '{}',
    origin_url        text        not null default '',
    cover_image       text        not null default '',
    temporary_artwork boolean     not null default false,
    platforms         text        not null default '',
    -- Development status is independent of publication: an in-development game can have a public page.
    dev_status        text        not null default 'in_development'
        check (dev_status in ('concept', 'prototype', 'in_development', 'early_access', 'released', 'completed')),
    publication       text        not null default 'draft' check (publication in ('draft', 'published', 'archived')),
    featured          boolean     not null default false,
    sort_order        integer     not null default 0,
    store_url         text        not null default '',
    demo_url          text        not null default '',
    trailer_url       text        not null default '',
    published_at      timestamptz,
    created_by        text references accounts (id) on delete set null,
    created_at        timestamptz not null default now(),
    updated_at        timestamptz
);

create index projects_public_idx on projects (publication, sort_order);

create table project_media (
    id         text primary key,
    project_id text        not null references projects (id) on delete cascade,
    position   integer     not null,
    kind       text        not null default 'image' check (kind in ('image', 'video')),
    url        text        not null,
    caption    jsonb       not null default '{}',
    created_at timestamptz not null default now()
);

create index project_media_project_idx on project_media (project_id, position);

create table project_categories (
    project_id  text not null references projects (id) on delete cascade,
    category_id text not null references categories (id) on delete cascade,
    primary key (project_id, category_id)
);

-- One row per person per project: a member is an author or a co-author, never both, never twice.
create table project_credits (
    project_id text    not null references projects (id) on delete cascade,
    member_id  text    not null references team_members (id) on delete restrict,
    credit     text    not null check (credit in ('author', 'coauthor')),
    position   integer not null,
    primary key (project_id, member_id)
);

create index project_credits_member_idx on project_credits (member_id);

-- Editing rights are separate from public credit.
create table project_editors (
    project_id  text    not null references projects (id) on delete cascade,
    account_id  text    not null references accounts (id) on delete cascade,
    can_publish boolean not null default false,
    primary key (project_id, account_id)
);

-- Old slugs keep resolving after a rename.
create table slug_redirects (
    kind      text not null check (kind in ('project', 'post')),
    old_slug  text not null,
    target_id text not null,
    primary key (kind, old_slug)
);

-- Services ------------------------------------------------------------------------------------

create table services (
    id            text primary key,
    slug          text        not null unique,
    title         jsonb       not null default '{}',
    summary       jsonb       not null default '{}',
    description   jsonb       not null default '{}',
    deliverables  jsonb       not null default '{}',
    request_label jsonb       not null default '{}',
    tags          text        not null default '',
    sort_order    integer     not null default 0,
    active        boolean     not null default true,
    created_at    timestamptz not null default now(),
    updated_at    timestamptz
);

-- Responsible team members, in routing order: the first one with an active login receives inquiries.
create table service_members (
    service_id text    not null references services (id) on delete cascade,
    member_id  text    not null references team_members (id) on delete cascade,
    position   integer not null,
    primary key (service_id, member_id)
);

create table service_projects (
    service_id text    not null references services (id) on delete cascade,
    project_id text    not null references projects (id) on delete cascade,
    position   integer not null,
    primary key (service_id, project_id)
);

-- Blog: localized text and team-member bylines ------------------------------------------------

alter table posts
    alter column title type jsonb using jsonb_build_object('en', title),
    alter column excerpt drop default,
    alter column excerpt type jsonb using (case when excerpt = '' then '{}'::jsonb else jsonb_build_object('en', excerpt) end),
    alter column excerpt set default '{}',
    alter column body drop default,
    alter column body type jsonb using (case when body = '' then '{}'::jsonb else jsonb_build_object('en', body) end),
    alter column body set default '{}',
    add column created_by text references accounts (id) on delete set null;

create table post_authors (
    post_id   text    not null references posts (id) on delete cascade,
    member_id text    not null references team_members (id) on delete restrict,
    position  integer not null,
    primary key (post_id, member_id)
);

-- Inquiries: origin, routing and status --------------------------------------------------------

alter table inquiries
    add column service_id      text references services (id) on delete set null,
    add column project_id      text references projects (id) on delete set null,
    add column media_id        text references project_media (id) on delete set null,
    add column reference_links text        not null default '',
    add column locale          text        not null default 'en',
    add column status          text        not null default 'new'
        check (status in ('new', 'in_progress', 'waiting', 'done', 'archived')),
    add column assignee_id     text references accounts (id) on delete set null,
    add column updated_at      timestamptz;

create index inquiries_assignee_idx on inquiries (assignee_id, created_at desc);

-- Site settings (hero) -------------------------------------------------------------------------

create table site_settings (
    key        text primary key,
    value      jsonb       not null,
    updated_at timestamptz not null default now()
);
