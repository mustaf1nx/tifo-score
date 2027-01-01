import { achievementSchema } from "./achievementSchema";
import { Pool, PoolClient, QueryResult, QueryResultRow } from "pg";
import { hashPassword } from "./password";

export const DEFAULT_VIEWING_LOCATION = "Бар «Профсоюз», Алматы, ул. Досмухамедова 68б";

const globalForPg = globalThis as unknown as {
  __tifoPgPool?: Pool;
  __tifoSchemaPromise?: Promise<void>;
};

function createPool(): Pool {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not configured");
  }
  const isLocalOrInternal =
    url.includes("localhost") ||
    url.includes("127.0.0.1") ||
    url.includes(".railway.internal");

  return new Pool({
    connectionString: url,
    max: 12,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    ssl: isLocalOrInternal ? false : { rejectUnauthorized: false },
  });
}

export function getPool(): Pool {
  if (!globalForPg.__tifoPgPool) {
    globalForPg.__tifoPgPool = createPool();
  }
  return globalForPg.__tifoPgPool;
}

async function initSchemaAndSeed(pool: Pool): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS clubs (
        id SERIAL PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        subtitle TEXT NOT NULL DEFAULT '',
        description TEXT NOT NULL DEFAULT '',
        accent_color TEXT NOT NULL DEFAULT '#DA291C',
        badge_text TEXT NOT NULL DEFAULT 'FC',
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      ALTER TABLE clubs ADD COLUMN IF NOT EXISTS calendar_team INTEGER;

      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        full_name TEXT NOT NULL,
        phone_raw TEXT NOT NULL,
        phone_normalized TEXT NOT NULL UNIQUE,
        card_number INTEGER UNIQUE,
        card_code TEXT UNIQUE,
        qr_token TEXT UNIQUE,
        access_token TEXT NOT NULL UNIQUE,
        card_issued_at TIMESTAMPTZ,
        birth_date DATE,
        vip_status TEXT NOT NULL DEFAULT 'none' CHECK (vip_status IN ('none', 'active', 'paused', 'expired')),
        vip_expires_at TIMESTAMPTZ,
        vip_paused_at TIMESTAMPTZ,
        vip_paused_remaining_days INTEGER NOT NULL DEFAULT 0,
        is_test BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS club_memberships (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        club_id INTEGER NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
        joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE(user_id, club_id)
      );

      CREATE TABLE IF NOT EXISTS matches (
        id SERIAL PRIMARY KEY,
        club_id INTEGER NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
        home_team TEXT NOT NULL,
        away_team TEXT NOT NULL,
        tournament TEXT NOT NULL DEFAULT 'АПЛ',
        location TEXT NOT NULL DEFAULT 'Просмотр в баре (Алматы)',
        kickoff_at TIMESTAMPTZ NOT NULL,
        status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'live', 'finished')),
        predictions_locked BOOLEAN NOT NULL DEFAULT FALSE,
        is_club_viewing BOOLEAN NOT NULL DEFAULT TRUE,
        home_score INTEGER,
        away_score INTEGER,
        scored_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      ALTER TABLE matches ADD COLUMN IF NOT EXISTS map_url TEXT;

      CREATE TABLE IF NOT EXISTS football_cache (
        cache_key TEXT PRIMARY KEY,
        payload JSONB,
        retry_at TIMESTAMPTZ
      );
      CREATE TABLE IF NOT EXISTS football_credentials (
        singleton BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (singleton),
        api_key TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS match_reports (
        match_id INTEGER PRIMARY KEY REFERENCES matches(id) ON DELETE CASCADE,
        bot_token TEXT,
        bot_name TEXT,
        pairing TEXT,
        expires_at TIMESTAMPTZ,
        chat_id TEXT,
        report TEXT,
        sent_at TIMESTAMPTZ,
        retry_at TIMESTAMPTZ,
        warning_at TIMESTAMPTZ,
        attempts INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS predictions (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        match_id INTEGER NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
        home_score INTEGER NOT NULL CHECK (home_score >= 0 AND home_score <= 25),
        away_score INTEGER NOT NULL CHECK (away_score >= 0 AND away_score <= 25),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE(user_id, match_id)
      );

      CREATE TABLE IF NOT EXISTS checkins (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        match_id INTEGER NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
        scanned_by TEXT NOT NULL DEFAULT 'admin',
        scanned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        cancelled_at TIMESTAMPTZ,
        cancelled_by TEXT,
        cancel_reason TEXT
      );

      CREATE UNIQUE INDEX IF NOT EXISTS idx_checkins_active_unique
        ON checkins(user_id, match_id)
        WHERE cancelled_at IS NULL;

      -- Each result is also the winner's inbox entry, committed in one write.
      CREATE TABLE IF NOT EXISTS match_draws (
        id SERIAL PRIMARY KEY,
        match_id INTEGER REFERENCES matches(id) ON DELETE SET NULL,
        event_label TEXT NOT NULL,
        user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        prize TEXT NOT NULL,
        instructions TEXT NOT NULL,
        entrants INTEGER NOT NULL CHECK (entrants > 0),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        read_at TIMESTAMPTZ
      );
      ALTER TABLE match_draws ADD COLUMN IF NOT EXISTS reveal_at TIMESTAMPTZ;
      ALTER TABLE match_draws ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;
      ALTER TABLE match_draws ADD COLUMN IF NOT EXISTS cancelled_by INTEGER;
      CREATE INDEX IF NOT EXISTS idx_draw_match ON match_draws(match_id, id DESC);
      CREATE INDEX IF NOT EXISTS idx_draw_winner ON match_draws(user_id, id DESC);

      CREATE TABLE IF NOT EXISTS point_ledger (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        match_id INTEGER REFERENCES matches(id) ON DELETE SET NULL,
        club_id INTEGER REFERENCES clubs(id) ON DELETE SET NULL,
        checkin_id INTEGER REFERENCES checkins(id) ON DELETE SET NULL,
        type TEXT NOT NULL CHECK (type IN ('attendance', 'prediction_outcome', 'prediction_exact', 'manual_adjustment', 'quiz', 'birthday')),
        points DOUBLE PRECISION NOT NULL,
        multiplier DOUBLE PRECISION NOT NULL DEFAULT 1,
        note TEXT NOT NULL DEFAULT '',
        created_by TEXT NOT NULL DEFAULT 'system',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        voided_at TIMESTAMPTZ,
        voided_by TEXT,
        void_reason TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_ledger_user_active
        ON point_ledger(user_id, voided_at);

      CREATE INDEX IF NOT EXISTS idx_ledger_match
        ON point_ledger(match_id, type, voided_at);

      CREATE TABLE IF NOT EXISTS vip_intents (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
        price_kzt INTEGER NOT NULL DEFAULT 4990,
        comment TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      -- Stage 2: Gift Ladder & Redemptions
      CREATE TABLE IF NOT EXISTS gifts (
        id SERIAL PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        points_required INTEGER NOT NULL CHECK (points_required >= 0),
        image_emoji TEXT NOT NULL DEFAULT '🎁',
        requires_vip BOOLEAN NOT NULL DEFAULT TRUE,
        sort_order INTEGER NOT NULL DEFAULT 0,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS gift_redemptions (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        gift_id INTEGER NOT NULL REFERENCES gifts(id) ON DELETE CASCADE,
        status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'issued', 'cancelled')),
        requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        issued_at TIMESTAMPTZ,
        issued_by TEXT,
        note TEXT NOT NULL DEFAULT ''
      );

      CREATE UNIQUE INDEX IF NOT EXISTS idx_gift_redemption_active
        ON gift_redemptions(user_id, gift_id)
        WHERE status != 'cancelled';

      -- Stage 2: Partner Bonuses
      CREATE TABLE IF NOT EXISTS partner_bonuses (
        id SERIAL PRIMARY KEY,
        partner_name TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'Бар / Еда',
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        promo_code TEXT NOT NULL DEFAULT '',
        location TEXT NOT NULL DEFAULT 'Алматы',
        requires_vip BOOLEAN NOT NULL DEFAULT TRUE,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS club_visuals (
        version UUID PRIMARY KEY,
        kind TEXT NOT NULL,
        club_id INTEGER REFERENCES clubs(id) ON DELETE CASCADE,
        match_id INTEGER UNIQUE REFERENCES matches(id) ON DELETE CASCADE,
        webp_base64 TEXT NOT NULL,
        UNIQUE(kind, club_id),
        CHECK ((kind IN ('club','club-bg') AND club_id IS NOT NULL AND match_id IS NULL)
          OR (kind='match-bg' AND match_id IS NOT NULL AND club_id IS NULL))
      );

      CREATE TABLE IF NOT EXISTS reward_images (
        gift_id INTEGER UNIQUE REFERENCES gifts(id) ON DELETE CASCADE,
        partner_key TEXT UNIQUE,
        version UUID PRIMARY KEY,
        webp_base64 TEXT NOT NULL,
        CHECK ((gift_id IS NULL) <> (partner_key IS NULL))
      );

      -- Stage 2: Quizzes & Polls
      CREATE TABLE IF NOT EXISTS quizzes (
        id SERIAL PRIMARY KEY,
        club_id INTEGER REFERENCES clubs(id) ON DELETE SET NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        kind TEXT NOT NULL DEFAULT 'quiz' CHECK (kind IN ('quiz', 'poll')),
        points_reward DOUBLE PRECISION NOT NULL DEFAULT 5,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS quiz_questions (
        id SERIAL PRIMARY KEY,
        quiz_id INTEGER NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
        question_text TEXT NOT NULL,
        options_json JSONB NOT NULL,
        correct_option_index INTEGER,
        sort_order INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS quiz_submissions (
        id SERIAL PRIMARY KEY,
        quiz_id INTEGER NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        answers_json JSONB NOT NULL,
        correct_count INTEGER NOT NULL DEFAULT 0,
        total_questions INTEGER NOT NULL DEFAULT 0,
        points_awarded DOUBLE PRECISION NOT NULL DEFAULT 0,
        submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE(quiz_id, user_id)
      );

      -- Stage 2: Birthday Claims (once per calendar year)
      CREATE TABLE IF NOT EXISTS birthday_claims (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        year INTEGER NOT NULL,
        points_awarded DOUBLE PRECISION NOT NULL DEFAULT 20,
        claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE(user_id, year)
      );

      -- Production: VIP Payments & Revenue Ledger
      CREATE TABLE IF NOT EXISTS vip_payments (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        amount_kzt INTEGER NOT NULL CHECK (amount_kzt >= 0),
        months INTEGER NOT NULL DEFAULT 1 CHECK (months >= 1 AND months <= 24),
        method TEXT NOT NULL DEFAULT 'kaspi' CHECK (method IN ('kaspi', 'cash', 'card', 'gift')),
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
        reference_note TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        reviewed_at TIMESTAMPTZ,
        reviewed_by TEXT
      );

      ALTER TABLE gifts ADD COLUMN IF NOT EXISTS stock_qty INTEGER;
      ALTER TABLE gifts ADD COLUMN IF NOT EXISTS edit_version INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE gift_redemptions ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;
      ALTER TABLE gift_redemptions ADD COLUMN IF NOT EXISTS cancelled_by TEXT;
      CREATE INDEX IF NOT EXISTS gift_history_order ON gift_redemptions(gift_id,requested_at DESC,id DESC);
      ALTER TABLE gift_redemptions ADD COLUMN IF NOT EXISTS charged_coins INTEGER CHECK (charged_coins >= 0);
      ALTER TABLE gift_redemptions ADD COLUMN IF NOT EXISTS stock_reserved BOOLEAN;
      ALTER TABLE point_ledger ADD COLUMN IF NOT EXISTS redemption_id INTEGER REFERENCES gift_redemptions(id) ON DELETE SET NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS gift_operation_once ON point_ledger(redemption_id,type) WHERE redemption_id IS NOT NULL;

      -- Auth v2: Passwords, Consent, DB-backed Sessions, Reset Tokens, Admin Users & Roles
      ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS consent_accepted_at TIMESTAMPTZ;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS password_updated_at TIMESTAMPTZ;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;

      CREATE TABLE IF NOT EXISTS user_sessions (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token_hash TEXT NOT NULL UNIQUE,
        user_agent TEXT NOT NULL DEFAULT '',
        ip TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        expires_at TIMESTAMPTZ NOT NULL,
        revoked_at TIMESTAMPTZ
      );

      CREATE TABLE IF NOT EXISTS password_reset_tokens (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token_hash TEXT NOT NULL UNIQUE,
        created_by_admin TEXT NOT NULL DEFAULT 'admin',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        expires_at TIMESTAMPTZ NOT NULL,
        used_at TIMESTAMPTZ
      );

      CREATE TABLE IF NOT EXISTS admin_users (
        id SERIAL PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        display_name TEXT NOT NULL DEFAULT '',
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'scanner' CHECK (role IN ('owner', 'scanner', 'partner')),
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        last_login_at TIMESTAMPTZ
      );

      ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS club_id INTEGER REFERENCES clubs(id) ON DELETE CASCADE;
      ALTER TABLE admin_users DROP CONSTRAINT IF EXISTS admin_users_role_check;
      ALTER TABLE admin_users ADD CONSTRAINT admin_users_role_check CHECK (
        (role IN ('owner', 'scanner', 'partner') AND club_id IS NULL) OR
        (role='club' AND club_id IS NOT NULL)
      );

      -- Stage 3: RSVP, MOTM, Referrals, Partner Redemptions
      ALTER TABLE users ADD COLUMN IF NOT EXISTS referral_code TEXT UNIQUE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS referred_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS referral_rewarded BOOLEAN NOT NULL DEFAULT FALSE;

      -- Update point_ledger type CHECK constraint to include referral & motm
      ALTER TABLE point_ledger DROP CONSTRAINT IF EXISTS point_ledger_type_check;
      ALTER TABLE point_ledger ADD CONSTRAINT point_ledger_type_check
        CHECK (type IN ('attendance', 'prediction_outcome', 'prediction_exact', 'manual_adjustment', 'quiz', 'birthday', 'referral', 'motm', 'achievement', 'gift_purchase', 'gift_refund'));

      CREATE TABLE IF NOT EXISTS match_rsvps (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        match_id INTEGER NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE(user_id, match_id)
      );

      CREATE TABLE IF NOT EXISTS motm_polls (
        id SERIAL PRIMARY KEY,
        match_id INTEGER NOT NULL UNIQUE REFERENCES matches(id) ON DELETE CASCADE,
        candidates_json JSONB NOT NULL,
        is_open BOOLEAN NOT NULL DEFAULT TRUE,
        points_reward DOUBLE PRECISION NOT NULL DEFAULT 2,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      ALTER TABLE motm_polls ADD COLUMN IF NOT EXISTS from_lineup BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE motm_polls ADD COLUMN IF NOT EXISTS lineup_ready BOOLEAN NOT NULL DEFAULT TRUE;
      ALTER TABLE football_cache ADD COLUMN IF NOT EXISTS fetched_at TIMESTAMPTZ;
      CREATE TABLE IF NOT EXISTS motm_votes (
        id SERIAL PRIMARY KEY,
        poll_id INTEGER NOT NULL REFERENCES motm_polls(id) ON DELETE CASCADE,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        player_index INTEGER NOT NULL,
        points_awarded DOUBLE PRECISION NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE(poll_id, user_id)
      );

      CREATE TABLE IF NOT EXISTS partner_redemptions (
        id SERIAL PRIMARY KEY,
        partner_admin_id INTEGER REFERENCES admin_users(id) ON DELETE SET NULL,
        partner_username TEXT NOT NULL DEFAULT '',
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        bonus_note TEXT NOT NULL DEFAULT '',
        redeemed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_match_rsvps_match ON match_rsvps(match_id);
      CREATE INDEX IF NOT EXISTS idx_partner_redemptions_user ON partner_redemptions(user_id, redeemed_at DESC);

      CREATE TABLE IF NOT EXISTS admin_sessions (
        id SERIAL PRIMARY KEY,
        admin_user_id INTEGER NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
        token_hash TEXT NOT NULL UNIQUE,
        user_agent TEXT NOT NULL DEFAULT '',
        ip TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        expires_at TIMESTAMPTZ NOT NULL,
        revoked_at TIMESTAMPTZ
      );

      CREATE INDEX IF NOT EXISTS idx_predictions_match ON predictions(match_id);
      CREATE INDEX IF NOT EXISTS idx_checkins_match ON checkins(match_id, cancelled_at);
      CREATE INDEX IF NOT EXISTS idx_gift_redemptions_user ON gift_redemptions(user_id, status);
      CREATE INDEX IF NOT EXISTS idx_vip_payments_status ON vip_payments(status, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON user_sessions(user_id, revoked_at);
      CREATE INDEX IF NOT EXISTS idx_admin_sessions_admin ON admin_sessions(admin_user_id, revoked_at);
      ${achievementSchema}
    `);

    // Seed initial owner admin account if none exists
    const adminCnt = await client.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM admin_users`
    );
    if (Number(adminCnt.rows[0].cnt) === 0) {
      const initialUsername = (process.env.ADMIN_USERNAME || "admin").trim().toLowerCase();
      const isProd = process.env.NODE_ENV === "production";
      const initialPassword =
        process.env.ADMIN_PASSWORD ||
        process.env.ADMIN_PIN ||
        (isProd ? null : "271226");
      if (initialPassword) {
        const pwHash = await hashPassword(initialPassword);
        await client.query(
          `INSERT INTO admin_users (username, display_name, password_hash, role, is_active)
           VALUES ($1, $2, $3, 'owner', TRUE)
           ON CONFLICT (username) DO NOTHING`,
          [initialUsername, "Владелец", pwHash]
        );
      }
    }

    // Seed default configurable settings
    const defaultSettings: Array<[string, string]> = [
      ["points_attendance", "10"],
      ["points_outcome", "3"],
      ["points_exact_score", "10"],
      ["points_birthday", "20"],
      ["vip_price_kzt", "4990"],
      ["streak_enabled", "0"],
      ["streak_3_multiplier", "1.5"],
      ["streak_5_multiplier", "2"],
      ["kaspi_pay_url", ""],
      ["kaspi_phone", ""],
      ["support_telegram", ""],
      ["points_referral", "10"],
      ["telegram_chat_id", ""],
    ];
    for (const [k, v] of defaultSettings) {
      await client.query(
        `INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING`,
        [k, v]
      );
    }

    // Seed initial communities
    const clubsCnt = await client.query<{ cnt: string }>(`SELECT COUNT(*)::text AS cnt FROM clubs`);
    if (Number(clubsCnt.rows[0].cnt) === 0) {
      await client.query(
        `INSERT INTO clubs (slug, name, subtitle, description, accent_color, badge_text, sort_order)
         VALUES
          ($1, $2, $3, $4, $5, $6, 1),
          ($7, $8, $9, $10, $11, $12, 2)`,
        [
          "united-of-almaty",
          "United of Almaty",
          "Официальное сообщество болельщиков «Манчестер Юнайтед»",
          "Совместные просмотры матчей в Алматы, прогнозы, рейтинг болельщиков и клубные подарки.",
          "#DA291C",
          "UOA",
          "madridistas-almaty",
          "Madridistas Almaty",
          "Сообщество болельщиков «Реал Мадрид» в Алматы",
          "Просмотры Ла Лиги и Лиги чемпионов, прогнозы на матчи и закрытые встречи фанатов.",
          "#C9A227",
          "RMA",
        ]
      );
    }

    // Seed initial match
    const matchCnt = await client.query<{ cnt: string }>(`SELECT COUNT(*)::text AS cnt FROM matches`);
    if (Number(matchCnt.rows[0].cnt) === 0) {
      const uoa = await client.query<{ id: number }>(
        `SELECT id FROM clubs WHERE slug = 'united-of-almaty' LIMIT 1`
      );
      if (uoa.rows[0]) {
        await client.query(
          `INSERT INTO matches (club_id, home_team, away_team, tournament, location, kickoff_at, status, is_club_viewing)
           VALUES ($1, $2, $3, $4, $5, $6, 'scheduled', TRUE)`,
          [
            uoa.rows[0].id,
            "Манчестер Юнайтед",
            "Ноттингем Форест",
            "Премьер-лига · Просмотр #1",
            DEFAULT_VIEWING_LOCATION,
            "2026-12-27T21:30:00+05:00",
          ]
        );
      }
    }

    // Matches created before the bar was known still carry the old placeholder text
    await client.query(
      `UPDATE matches SET location = $1
       WHERE status <> 'finished' AND location = 'Просмотр United of Almaty (Алматы)'`,
      [DEFAULT_VIEWING_LOCATION]
    );

    // Seed initial Gift Ladder
    const giftCnt = await client.query<{ cnt: string }>(`SELECT COUNT(*)::text AS cnt FROM gifts`);
    if (Number(giftCnt.rows[0].cnt) === 0) {
      await client.query(`
        INSERT INTO gifts (title, description, points_required, image_emoji, requires_vip, sort_order)
        VALUES
          ('Фирменный стикерпак клуба', 'Набор виниловых стикеров United of Almaty и Tifo Score на ноутбук и телефон.', 20, '🔥', TRUE, 1),
          ('Бесплатный напиток на просмотре', 'Один любой безалкогольный или крафтовый напиток в баре-партнёре на матче.', 40, '🍻', TRUE, 2),
          ('Клубный шарф болельщика', 'Лимитированный тёплый шарф сообщества для зимних просмотров.', 70, '🧣', TRUE, 3),
          ('Игровая футболка сезона', 'Оригинальная футболка клуба для самых преданных участников сезона.', 120, '👕', TRUE, 4)
      `);
    }

    // Seed initial Partner Bonuses
    const bonusCnt = await client.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM partner_bonuses`
    );
    if (Number(bonusCnt.rows[0].cnt) === 0) {
      await client.query(`
        INSERT INTO partner_bonuses (partner_name, category, title, description, promo_code, location, requires_vip, sort_order)
        VALUES
          ('Old Trafford Bar Almaty', 'Бар-партнёр', 'Скидка 15% на всё меню в день матча', 'Покажите карту VIP-участника официанту до закрытия счёта.', 'TIFO15', 'Алматы, центр', TRUE, 1),
          ('Pitch & Coffee', 'Кофейня', 'Второй кофе в подарок по будням', 'Действует на любой классический напиток по карте Tifo Score VIP.', 'TIFOCOFFEE', 'Алматы, Достык', TRUE, 2),
          ('Almaty Football Store', 'Атрибутика', '−10% на джерси и экипировку', 'Скидка на заказ клубной атрибутики для активных VIP-участников.', 'TIFOSHOP10', 'Алматы + доставка', TRUE, 3)
      `);
    }

    // Seed initial Quiz
    const quizCnt = await client.query<{ cnt: string }>(`SELECT COUNT(*)::text AS cnt FROM quizzes`);
    if (Number(quizCnt.rows[0].cnt) === 0) {
      const uoa = await client.query<{ id: number }>(
        `SELECT id FROM clubs WHERE slug = 'united-of-almaty' LIMIT 1`
      );
      const qRes = await client.query<{ id: number }>(
        `INSERT INTO quizzes (club_id, title, description, kind, points_reward, is_active)
         VALUES ($1, $2, $3, 'quiz', 5, TRUE)
         RETURNING id`,
        [
          uoa.rows[0]?.id ?? null,
          "Разминка перед «МЮ — Ноттингем Форест»",
          "Ответьте на 3 быстрых вопроса о клубе и заработайте до +5 Tifo Coins в рейтинг!",
        ]
      );
      const quizId = qRes.rows[0].id;
      await client.query(
        `INSERT INTO quiz_questions (quiz_id, question_text, options_json, correct_option_index, sort_order)
         VALUES
          ($1, 'Как называется домашний стадион «Манчестер Юнайтед»?', $2::jsonb, 1, 1),
          ($1, 'В каком году «МЮ» оформил легендарный требл с сэром Алексом Фергюсоном?', $3::jsonb, 2, 2),
          ($1, 'Какое прозвище у «Манчестер Юнайтед»?', $4::jsonb, 0, 3)`,
        [
          quizId,
          JSON.stringify(["Энфилд", "Олд Траффорд", "Этихад", "Сент-Джеймс Парк"]),
          JSON.stringify(["1995", "2001", "1999", "2008"]),
          JSON.stringify(["Красные дьяволы", "Канониры", "Шпоры", "Ириски"]),
        ]
      );
    }
  } finally {
    client.release();
  }
}

export async function ensureSchema(): Promise<void> {
  if (!globalForPg.__tifoSchemaPromise) {
    globalForPg.__tifoSchemaPromise = initSchemaAndSeed(getPool()).catch((err) => {
      globalForPg.__tifoSchemaPromise = undefined;
      throw err;
    });
  }
  await globalForPg.__tifoSchemaPromise;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  await ensureSchema();
  return getPool().query<T>(text, params);
}

export async function queryOne<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<T | undefined> {
  const res = await query<T>(text, params);
  return res.rows[0];
}

export async function queryAll<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<T[]> {
  const res = await query<T>(text, params);
  return res.rows;
}

export async function runInTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  await ensureSchema();
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // ignore rollback errors
    }
    throw err;
  } finally {
    client.release();
  }
}
