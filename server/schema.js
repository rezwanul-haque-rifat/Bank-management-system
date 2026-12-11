import { pool } from './db.js';

/**
 * Additive schema for the web application.
 *
 * The original desktop tables (`signup`, `signuptwo`, `signupthree`, `login`,
 * `bank`) are left untouched so the Java desktop client keeps working. Every
 * table below is new and only used by the web app.
 */
export async function ensureSchema() {
  // Helpful indexes for the legacy ledger.
  await pool.query('create index if not exists bank_pin_idx on bank (pin)');
  await pool.query('create index if not exists login_card_idx on login (card_num)');

  // Payment details for Deposit/Withdraw.
  //
  // The desktop client already writes these columns, so this is intentionally
  // additive and idempotent: legacy rows keep NULL payment details and every
  // existing balance/ledger entry is left untouched. `wallet_number` is a
  // previous name for the same concept and is renamed only when necessary.
  await pool.query(
    `do $$
     begin
       if exists (
         select 1 from information_schema.columns
          where table_schema = 'public' and table_name = 'bank' and column_name = 'wallet_number'
       ) and not exists (
         select 1 from information_schema.columns
          where table_schema = 'public' and table_name = 'bank' and column_name = 'mobile_number'
       ) then
         alter table bank rename column wallet_number to mobile_number;
       end if;
     end $$;`
  );
  await pool.query(
    `alter table bank
       add column if not exists payment_method varchar(20),
       add column if not exists mobile_number  varchar(20),
       add column if not exists transaction_id varchar(60)`
  );

  // Enforce Transaction ID uniqueness in the database. PostgreSQL unique
  // constraints permit multiple NULLs, so legacy rows without a Transaction
  // ID remain valid. If an old database somehow contains duplicate IDs we do
  // not delete history; we log a clear warning instead of failing startup.
  const duplicateIds = await pool.query(
    `select transaction_id
       from bank
      where transaction_id is not null
      group by transaction_id
     having count(*) > 1
      limit 1`
  );
  if (duplicateIds.rowCount === 0) {
    await pool.query(
      `do $$
       begin
         if not exists (
           select 1 from pg_constraint
            where conname = 'bank_transaction_id_key'
              and conrelid = 'bank'::regclass
         ) then
           alter table bank add constraint bank_transaction_id_key unique (transaction_id);
         end if;
       end $$;`
    );
  } else {
    console.warn(
      'bank.transaction_id contains duplicate values; the unique constraint was not added. ' +
        'Resolve the duplicates before relying on Transaction ID uniqueness.'
    );
  }

  // Money transfer audit trail (also created by earlier versions).
  await pool.query(
    `create table if not exists transfers (
       id             bigserial primary key,
       transaction_id varchar(40) not null unique,
       sender_card    varchar(50) not null,
       receiver_card  varchar(50) not null,
       amount         varchar(30) not null,
       date           varchar(50) not null unique,
       created_at     timestamptz not null default now()
     )`
  );
  await pool.query('create index if not exists transfers_date_idx on transfers (date)');
  await pool.query('create index if not exists transfers_sender_idx on transfers (sender_card)');
  await pool.query('create index if not exists transfers_receiver_idx on transfers (receiver_card)');

  // Saved payees.
  await pool.query(
    `create table if not exists beneficiaries (
       id          bigserial primary key,
       owner_card  varchar(50) not null,
       name        varchar(120) not null,
       card_num    varchar(50) not null,
       bank_name   varchar(120) not null default 'FRL Bank',
       nickname    varchar(60),
       created_at  timestamptz not null default now(),
       unique (owner_card, card_num)
     )`
  );
  await pool.query('create index if not exists beneficiaries_owner_idx on beneficiaries (owner_card)');

  // Future-dated transfers.
  await pool.query(
    `create table if not exists scheduled_transfers (
       id             bigserial primary key,
       owner_card     varchar(50) not null,
       receiver_card  varchar(50) not null,
       amount         varchar(30) not null,
       note           varchar(200),
       run_at         timestamptz not null,
       status         varchar(20) not null default 'scheduled',
       error          varchar(300),
       transaction_id varchar(40),
       created_at     timestamptz not null default now(),
       executed_at    timestamptz
     )`
  );
  await pool.query(
    'create index if not exists scheduled_due_idx on scheduled_transfers (status, run_at)'
  );
  await pool.query(
    'create index if not exists scheduled_owner_idx on scheduled_transfers (owner_card, created_at desc)'
  );

  // Utility / bill payments.
  await pool.query(
    `create table if not exists bill_payments (
       id          bigserial primary key,
       owner_card  varchar(50) not null,
       category    varchar(60) not null,
       biller      varchar(120) not null,
       consumer_no varchar(60) not null,
       amount      varchar(30) not null,
       reference   varchar(40) not null unique,
       status      varchar(20) not null default 'paid',
       paid_at     timestamptz not null default now()
     )`
  );
  await pool.query(
    'create index if not exists bill_owner_idx on bill_payments (owner_card, paid_at desc)'
  );

  // Card controls (freeze, limits, channel toggles).
  await pool.query(
    `create table if not exists account_cards (
       card_num         varchar(50) primary key,
       status           varchar(20) not null default 'active',
       daily_limit      integer not null default 50000,
       monthly_limit    integer not null default 200000,
       contactless      boolean not null default true,
       online_payments  boolean not null default true,
       updated_at       timestamptz not null default now()
     )`
  );

  // In-app notifications.
  await pool.query(
    `create table if not exists notifications (
       id          bigserial primary key,
       card_num    varchar(50) not null,
       title       varchar(120) not null,
       body        varchar(500) not null,
       kind        varchar(20) not null default 'info',
       read        boolean not null default false,
       created_at  timestamptz not null default now()
     )`
  );
  await pool.query(
    'create index if not exists notifications_owner_idx on notifications (card_num, created_at desc)'
  );

  // Sign-in history for the security page.
  await pool.query(
    `create table if not exists login_events (
       id          bigserial primary key,
       card_num    varchar(50),
       ip          varchar(80),
       user_agent  varchar(300),
       success     boolean not null,
       created_at  timestamptz not null default now()
     )`
  );
  await pool.query(
    'create index if not exists login_events_owner_idx on login_events (card_num, created_at desc)'
  );

  // Per-entry metadata for the legacy `bank` ledger (note, category, reference).
  await pool.query(
    `create table if not exists transaction_meta (
       id          bigserial primary key,
       pin         varchar(30) not null,
       entry_date  varchar(50) not null,
       type        varchar(30) not null,
       amount      varchar(30) not null,
       note        varchar(200),
       category    varchar(60),
       reference   varchar(60),
       created_at  timestamptz not null default now(),
       unique (pin, entry_date)
     )`
  );

  // Contact-detail overrides so demo/legacy accounts (which may have no
  // `signup` row) can still edit their web profile.
  await pool.query(
    `create table if not exists profile_overrides (
       card_num   varchar(50) primary key,
       email      varchar(60),
       phone      varchar(30),
       address    varchar(120),
       city       varchar(30),
       pincode    varchar(30),
       state      varchar(50),
       updated_at timestamptz not null default now()
     )`
  );

  // One-time passwords for high-value deposit / withdrawal verification.
  // Only the SHA-256 hash is stored; the plain code never touches the database.
  await pool.query(
    `create table if not exists otp_verifications (
       id           serial primary key,
       card_number  varchar(30),
       email        varchar(120) not null,
       purpose      varchar(20) not null,
       otp_hash     text not null,
       expires_at   timestamptz not null,
       verified     boolean default false,
       created_at   timestamptz default now()
     )`
  );
  // `create table if not exists` never changes an existing table. Earlier
  // builds of this app stored the OTP destination in `mobile_number`, so a
  // database created by one of those builds would make every send-otp insert
  // fail with: column "email" of relation "otp_verifications" does not exist.
  // Reconcile the legacy shape before using the table.
  await pool.query(
    `do $$
     declare
       has_email  boolean;
       has_mobile boolean;
     begin
       select exists (
         select 1 from information_schema.columns
          where table_schema = 'public'
            and table_name = 'otp_verifications'
            and column_name = 'email'
       ) into has_email;
       select exists (
         select 1 from information_schema.columns
          where table_schema = 'public'
            and table_name = 'otp_verifications'
            and column_name = 'mobile_number'
       ) into has_mobile;

       if not has_email and has_mobile then
         alter table otp_verifications rename column mobile_number to email;
       end if;
     end $$;`
  );
  await pool.query(
    `alter table otp_verifications
       add column if not exists card_number varchar(30),
       add column if not exists email       varchar(120),
       add column if not exists purpose     varchar(20),
       add column if not exists otp_hash    text,
       add column if not exists expires_at  timestamptz,
       add column if not exists verified    boolean default false,
       add column if not exists created_at  timestamptz default now()`
  );
  // If both legacy columns existed, keep the e-mail column populated.
  await pool.query(
    `do $$
     begin
       if exists (
         select 1 from information_schema.columns
          where table_schema = 'public'
            and table_name = 'otp_verifications'
            and column_name = 'mobile_number'
       ) then
         execute 'update otp_verifications
                     set email = mobile_number
                   where email is null and mobile_number is not null';
       end if;
     end $$;`
  );
  await pool.query(
    `create index if not exists otp_lookup_idx
       on otp_verifications (email, purpose, verified, expires_at)`
  );
  await pool.query(
    `create index if not exists otp_card_idx
       on otp_verifications (card_number, purpose, created_at desc)`
  );

  // Customer preferences.
  await pool.query(
    `create table if not exists user_preferences (
       card_num              varchar(50) primary key,
       theme                 varchar(10) not null default 'dark',
       email_alerts          boolean not null default true,
       push_alerts           boolean not null default true,
       low_balance_alert     boolean not null default true,
       low_balance_threshold integer not null default 1000,
       updated_at            timestamptz not null default now()
     )`
  );

  // Support tickets.
  await pool.query(
    `create table if not exists support_tickets (
       id          bigserial primary key,
       card_num    varchar(50) not null,
       subject     varchar(150) not null,
       category    varchar(60) not null,
       message     varchar(2000) not null,
       status      varchar(20) not null default 'open',
       created_at  timestamptz not null default now()
     )`
  );
  await pool.query(
    'create index if not exists support_owner_idx on support_tickets (card_num, created_at desc)'
  );

  // Backfill card-control rows for accounts created before this feature.
  await pool.query(
    `insert into account_cards (card_num)
     select card_num from login
     on conflict (card_num) do nothing`
  );
}
