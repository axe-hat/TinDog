// Ordered, append-only list of schema migrations. Never edit a migration that
// has shipped; add a new one instead.

export interface Migration {
  id: string;
  sql: string;
}

export const migrations: Migration[] = [
  {
    id: "001_init",
    sql: /* sql */ `
      CREATE TABLE users (
        id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        email         text NOT NULL,
        password_hash text NOT NULL,
        plan          text NOT NULL DEFAULT 'chihuahua'
                      CHECK (plan IN ('chihuahua', 'labrador', 'mastiff')),
        created_at    timestamptz NOT NULL DEFAULT now()
      );
      CREATE UNIQUE INDEX users_email_key ON users (lower(email));

      CREATE TABLE dogs (
        id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        user_id         bigint UNIQUE REFERENCES users(id) ON DELETE CASCADE,
        name            text NOT NULL,
        breed           text NOT NULL DEFAULT 'Mixed breed',
        age             smallint NOT NULL DEFAULT 1 CHECK (age BETWEEN 0 AND 30),
        gender          text NOT NULL DEFAULT 'unknown' CHECK (gender IN ('male', 'female', 'unknown')),
        city            text NOT NULL DEFAULT '',
        bio             text NOT NULL DEFAULT '',
        photo_key       text,
        avatar_seed     text NOT NULL,
        lat             double precision CHECK (lat BETWEEN -90 AND 90),
        lng             double precision CHECK (lng BETWEEN -180 AND 180),
        is_demo         boolean NOT NULL DEFAULT false,
        priority        smallint NOT NULL DEFAULT 0,
        -- (3) = millisecond precision, so keyset cursors round-trip through JS Dates exactly.
        last_active_at  timestamptz(3) NOT NULL DEFAULT now(),
        created_at      timestamptz NOT NULL DEFAULT now(),
        CHECK ((lat IS NULL) = (lng IS NULL))
      );
      -- Keyset order for the discover deck.
      CREATE INDEX dogs_discover_idx ON dogs (priority DESC, last_active_at DESC, id DESC);
      -- Bounding-box prefilter for the radius search.
      CREATE INDEX dogs_geo_idx ON dogs (lat, lng) WHERE lat IS NOT NULL;

      CREATE TABLE swipes (
        swiper_id  bigint NOT NULL REFERENCES dogs(id) ON DELETE CASCADE,
        target_id  bigint NOT NULL REFERENCES dogs(id) ON DELETE CASCADE,
        liked      boolean NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (swiper_id, target_id),
        CHECK (swiper_id <> target_id)
      );

      CREATE TABLE matches (
        id                   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        dog_a                bigint NOT NULL REFERENCES dogs(id) ON DELETE CASCADE,
        dog_b                bigint NOT NULL REFERENCES dogs(id) ON DELETE CASCADE,
        -- The dog whose like completed the match; drives the per-day match quota.
        completed_by         bigint REFERENCES dogs(id) ON DELETE SET NULL,
        created_at           timestamptz NOT NULL DEFAULT now(),
        last_message_at      timestamptz(3) NOT NULL DEFAULT now(),
        last_message_preview text,
        UNIQUE (dog_a, dog_b),
        CHECK (dog_a < dog_b)
      );
      CREATE INDEX matches_dog_a_idx ON matches (dog_a, last_message_at DESC, id DESC);
      CREATE INDEX matches_dog_b_idx ON matches (dog_b, last_message_at DESC, id DESC);
      CREATE INDEX matches_completed_day_idx ON matches (completed_by, created_at);

      CREATE TABLE messages (
        id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        match_id   bigint NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
        sender_id  bigint NOT NULL REFERENCES dogs(id) ON DELETE CASCADE,
        body       text NOT NULL CHECK (length(body) BETWEEN 1 AND 2000),
        client_id  uuid,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX messages_thread_idx ON messages (match_id, id DESC);
      CREATE INDEX messages_sender_day_idx ON messages (sender_id, created_at);
      -- Idempotent sends: one row per (sender, client-generated id).
      CREATE UNIQUE INDEX messages_client_id_key ON messages (sender_id, client_id) WHERE client_id IS NOT NULL;

      CREATE TABLE refresh_tokens (
        id          uuid PRIMARY KEY,
        user_id     bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        family_id   uuid NOT NULL,
        token_hash  text NOT NULL UNIQUE,
        expires_at  timestamptz NOT NULL,
        revoked_at  timestamptz,
        created_at  timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX refresh_tokens_family_idx ON refresh_tokens (family_id);
      CREATE INDEX refresh_tokens_user_idx ON refresh_tokens (user_id);
    `,
  },
];
