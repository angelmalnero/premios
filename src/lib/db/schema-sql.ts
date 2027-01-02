// Esquema de la base de datos. Es idempotente: se ejecuta al abrir la primera
// conexión, así que no hace falta lanzar migraciones a mano en Vercel.
// Para cambios futuros, añade sentencias "IF NOT EXISTS" al final.
export const SCHEMA_SQL = /* sql */ `
CREATE TABLE IF NOT EXISTS images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mime text NOT NULL,
  data bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username text NOT NULL UNIQUE,
  display_name text NOT NULL,
  password_hash text NOT NULL,
  role text NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Solo puede existir un admin.
CREATE UNIQUE INDEX IF NOT EXISTS users_single_admin ON users (role) WHERE role = 'admin';
-- Participantes con permisos de admin: votan y juegan como todos, y además gestionan.
ALTER TABLE users ADD COLUMN IF NOT EXISTS can_manage boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  event_name text NOT NULL DEFAULT 'Premios 2026',
  closes_at timestamptz,
  presentation_unlocked boolean NOT NULL DEFAULT false,
  invite_code text NOT NULL
);

INSERT INTO settings (id, invite_code)
VALUES (1, upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6)))
ON CONFLICT (id) DO NOTHING;

-- Añadida después: cuándo empieza la votación (vacía = ya está abierta).
ALTER TABLE settings ADD COLUMN IF NOT EXISTS opens_at timestamptz;

CREATE TABLE IF NOT EXISTS categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  thumbnail_id uuid REFERENCES images(id) ON DELETE SET NULL,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS nominees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  name text NOT NULL,
  achievement text NOT NULL DEFAULT '',
  image_id uuid REFERENCES images(id) ON DELETE SET NULL,
  position integer NOT NULL DEFAULT 0,
  UNIQUE (id, category_id)
);

CREATE INDEX IF NOT EXISTS nominees_category_idx ON nominees (category_id);

-- Un voto por persona y categoría; el nominado tiene que ser de esa categoría.
CREATE TABLE IF NOT EXISTS votes (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  nominee_id uuid NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, category_id),
  FOREIGN KEY (nominee_id, category_id) REFERENCES nominees (id, category_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS votes_nominee_idx ON votes (nominee_id);

-- Álbum compartido. La foto grande vive en Vercel Blob (blob_path); en
-- desarrollo, sin Blob, se guarda en images (image_id). La miniatura, que es
-- pequeña, siempre va en images para que la rejilla no gaste lecturas de Blob.
-- Si se borra la cuenta de quien la subió, la foto se queda en el álbum.
CREATE TABLE IF NOT EXISTS photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  blob_path text UNIQUE,
  image_id uuid UNIQUE REFERENCES images(id) ON DELETE CASCADE,
  thumb_id uuid NOT NULL UNIQUE REFERENCES images(id) ON DELETE CASCADE,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  width integer NOT NULL,
  height integer NOT NULL,
  bytes integer NOT NULL DEFAULT 0,
  taken_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (blob_path IS NOT NULL OR image_id IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS photos_taken_idx ON photos (taken_at DESC);

-- Carpetas del álbum: las crea a mano cualquiera del grupo.
CREATE TABLE IF NOT EXISTS album_folders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS album_folders_name_idx ON album_folders (lower(name));

-- Cada foto va en una carpeta o en ninguna. Si se borra la carpeta, sus
-- fotos se quedan en el álbum, sin carpeta.
ALTER TABLE photos ADD COLUMN IF NOT EXISTS folder_id uuid REFERENCES album_folders(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS photos_folder_idx ON photos (folder_id);

-- ───── Gala en directo ─────
-- gala_live: los móviles siguen la diapositiva que marca el admin (gala_key y
-- gala_step). gala_version sube con cada cambio para ordenar las órdenes.
ALTER TABLE settings ADD COLUMN IF NOT EXISTS gala_live boolean NOT NULL DEFAULT false;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS gala_key text NOT NULL DEFAULT 'intro';
ALTER TABLE settings ADD COLUMN IF NOT EXISTS gala_step integer NOT NULL DEFAULT 0;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS gala_version integer NOT NULL DEFAULT 0;
-- Nominaciones abiertas: el grupo propone nominados y categorías.
ALTER TABLE settings ADD COLUMN IF NOT EXISTS proposals_open boolean NOT NULL DEFAULT false;

-- ───── Categorías a medida para la gala ─────
ALTER TABLE categories ADD COLUMN IF NOT EXISTS presenter text NOT NULL DEFAULT '';
ALTER TABLE categories ADD COLUMN IF NOT EXISTS reveal_style text NOT NULL DEFAULT 'eliminate'
  CHECK (reveal_style IN ('eliminate', 'direct', 'podium'));
ALTER TABLE categories ADD COLUMN IF NOT EXISTS hide_votes boolean NOT NULL DEFAULT false;
ALTER TABLE categories ADD COLUMN IF NOT EXISTS notes text NOT NULL DEFAULT '';
-- Votación en directo: no sale en Votar, se vota en mitad de la gala.
ALTER TABLE categories ADD COLUMN IF NOT EXISTS live_vote boolean NOT NULL DEFAULT false;
ALTER TABLE categories ADD COLUMN IF NOT EXISTS background_photo_id uuid REFERENCES photos(id) ON DELETE SET NULL;
-- Orden en la gala (puede ser distinto del orden de la votación).
ALTER TABLE categories ADD COLUMN IF NOT EXISTS gala_position integer;
UPDATE categories SET gala_position = position WHERE gala_position IS NULL;

-- Nominados que son fotos del álbum (para «Foto del año»).
ALTER TABLE nominees ADD COLUMN IF NOT EXISTS photo_id uuid REFERENCES photos(id) ON DELETE CASCADE;

-- Un «por qué» opcional y anónimo con cada voto.
ALTER TABLE votes ADD COLUMN IF NOT EXISTS reason text;

-- La porra: quién crees que ganará (aparte de a quién votas).
CREATE TABLE IF NOT EXISTS predictions (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  nominee_id uuid NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, category_id),
  FOREIGN KEY (nominee_id, category_id) REFERENCES nominees (id, category_id) ON DELETE CASCADE
);

-- Propuestas del grupo: un nominado para una categoría o una categoría nueva.
CREATE TABLE IF NOT EXISTS proposals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('nominee', 'category')),
  category_id uuid REFERENCES categories(id) ON DELETE CASCADE,
  title text NOT NULL,
  reason text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS proposals_status_idx ON proposals (status, created_at);

-- Diapositivas propias de la gala: texto, pase de fotos o premio especial.
CREATE TABLE IF NOT EXISTS gala_slides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('text', 'photos', 'award')),
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  folder_id uuid REFERENCES album_folders(id) ON DELETE SET NULL,
  image_id uuid REFERENCES images(id) ON DELETE SET NULL,
  winner_name text NOT NULL DEFAULT '',
  gala_position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Reacciones que se lanzan desde el móvil durante la gala.
CREATE TABLE IF NOT EXISTS gala_reactions (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  emoji text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS gala_reactions_user_idx ON gala_reactions (user_id, created_at DESC);

-- Ediciones pasadas: resultados guardados al empezar otra edición.
-- image_ids evita que se borren las fotos que salen en el histórico.
CREATE TABLE IF NOT EXISTS editions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  data jsonb NOT NULL,
  image_ids uuid[] NOT NULL DEFAULT '{}',
  closed_at timestamptz NOT NULL DEFAULT now()
);

-- ───── Límite de intentos al entrar ─────
-- Tras 5 fallos seguidos (contraseña o código de invitación), 15 minutos
-- de espera. La clave junta la conexión y, al entrar, el usuario.
CREATE TABLE IF NOT EXISTS login_attempts (
  key text PRIMARY KEY,
  failures integer NOT NULL DEFAULT 0,
  window_start timestamptz NOT NULL DEFAULT now(),
  locked_until timestamptz
);

-- ───── Salón de la fama ─────
-- Un nominado puede ser alguien del grupo (o alguien de fuera, sin cuenta).
ALTER TABLE nominees ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE gala_slides ADD COLUMN IF NOT EXISTS winner_user_id uuid REFERENCES users(id) ON DELETE SET NULL;

-- ───── Sala de espera ─────
-- Hora prevista de la gala (para la cuenta atrás) y quién ha entrado ya
-- con el móvil. Se vacía cada vez que empieza el directo.
ALTER TABLE settings ADD COLUMN IF NOT EXISTS gala_starts_at timestamptz;
CREATE TABLE IF NOT EXISTS gala_presence (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  seen_at timestamptz NOT NULL DEFAULT now()
);

-- ───── Música de la gala ─────
-- Cada canción se guarda en trozos de menos de 4 MB (lo que deja pasar
-- Vercel en una petición). En Blob en producción; en desarrollo, en data.
-- Ocupa espacio del mismo GB que el álbum.
CREATE TABLE IF NOT EXISTS songs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  mime text NOT NULL,
  bytes integer NOT NULL,
  part_count integer NOT NULL,
  ready boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS song_parts (
  song_id uuid NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
  idx integer NOT NULL,
  blob_path text,
  data bytea,
  bytes integer NOT NULL,
  PRIMARY KEY (song_id, idx)
);
ALTER TABLE settings ADD COLUMN IF NOT EXISTS lobby_song_id uuid REFERENCES songs(id) ON DELETE SET NULL;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS credits_song_id uuid REFERENCES songs(id) ON DELETE SET NULL;
ALTER TABLE categories ADD COLUMN IF NOT EXISTS song_id uuid REFERENCES songs(id) ON DELETE SET NULL;
ALTER TABLE gala_slides ADD COLUMN IF NOT EXISTS song_id uuid REFERENCES songs(id) ON DELETE SET NULL;

-- Diapositivas nuevas: «El año en un minuto».
DO $$
BEGIN
  -- (Si ya está la v3, de más abajo, no se vuelve atrás.)
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gala_slides_kind_check_v2')
     AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gala_slides_kind_check_v3')
     AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gala_slides_kind_check_v4')
     AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gala_slides_kind_check_v5') THEN
    ALTER TABLE gala_slides DROP CONSTRAINT IF EXISTS gala_slides_kind_check;
    ALTER TABLE gala_slides ADD CONSTRAINT gala_slides_kind_check_v2
      CHECK (kind IN ('text', 'photos', 'award', 'year'));
  END IF;
END $$;

-- ───── Álbum con vida ─────
-- Una reacción por persona y foto, y quién sale en cada foto.
CREATE TABLE IF NOT EXISTS photo_reactions (
  photo_id uuid NOT NULL REFERENCES photos(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  emoji text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (photo_id, user_id)
);
CREATE TABLE IF NOT EXISTS photo_people (
  photo_id uuid NOT NULL REFERENCES photos(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (photo_id, user_id)
);
CREATE INDEX IF NOT EXISTS photo_people_user_idx ON photo_people (user_id);

-- ───── Diapositivas libres ─────
-- El diseño del lienzo va en un json; image_ids y photo_ids guardan las fotos
-- que usa, para que la limpieza no las borre.
ALTER TABLE gala_slides ADD COLUMN IF NOT EXISTS design jsonb;
ALTER TABLE gala_slides ADD COLUMN IF NOT EXISTS image_ids uuid[] NOT NULL DEFAULT '{}';
ALTER TABLE gala_slides ADD COLUMN IF NOT EXISTS photo_ids uuid[] NOT NULL DEFAULT '{}';
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gala_slides_kind_check_v3')
     AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gala_slides_kind_check_v4')
     AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gala_slides_kind_check_v5') THEN
    ALTER TABLE gala_slides DROP CONSTRAINT IF EXISTS gala_slides_kind_check;
    ALTER TABLE gala_slides DROP CONSTRAINT IF EXISTS gala_slides_kind_check_v2;
    ALTER TABLE gala_slides ADD CONSTRAINT gala_slides_kind_check_v3
      CHECK (kind IN ('text', 'photos', 'award', 'year', 'design'));
  END IF;
END $$;

-- Parte 2 del editor: vídeos y GIF de las diapositivas libres.
ALTER TABLE songs ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'song';
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'songs_kind_check') THEN
    ALTER TABLE songs ADD CONSTRAINT songs_kind_check CHECK (kind IN ('song','clip'));
  END IF;
END $$;
ALTER TABLE gala_slides ADD COLUMN IF NOT EXISTS media_ids uuid[] NOT NULL DEFAULT '{}';

-- Parte 3 del editor: portada, entrada de premio y despedida diseñadas.
CREATE TABLE IF NOT EXISTS gala_designs (
  key text PRIMARY KEY CHECK (key IN ('intro', 'category', 'outro')),
  design jsonb NOT NULL,
  image_ids uuid[] NOT NULL DEFAULT '{}',
  photo_ids uuid[] NOT NULL DEFAULT '{}',
  media_ids uuid[] NOT NULL DEFAULT '{}',
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Recuerdo de la gala: reacciones contadas por diapositiva (no caducan).
CREATE TABLE IF NOT EXISTS gala_moments (
  gala_key text NOT NULL,
  emoji text NOT NULL,
  n integer NOT NULL DEFAULT 0,
  PRIMARY KEY (gala_key, emoji)
);

-- Apuestas en directo antes de cada sobre.
CREATE TABLE IF NOT EXISTS gala_bets (
  category_id uuid NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  nominee_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (category_id, user_id),
  FOREIGN KEY (nominee_id, category_id) REFERENCES nominees (id, category_id) ON DELETE CASCADE
);

-- Alfombra roja: el selfie con el que cada uno entra a la gala.
ALTER TABLE gala_presence ADD COLUMN IF NOT EXISTS selfie_id uuid REFERENCES photos(id) ON DELETE SET NULL;
ALTER TABLE gala_presence ADD COLUMN IF NOT EXISTS selfie_at timestamptz;

-- El tráiler de la gala: montaje automático al ritmo de la música.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gala_slides_kind_check_v4')
     AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gala_slides_kind_check_v5') THEN
    ALTER TABLE gala_slides DROP CONSTRAINT IF EXISTS gala_slides_kind_check;
    ALTER TABLE gala_slides DROP CONSTRAINT IF EXISTS gala_slides_kind_check_v2;
    ALTER TABLE gala_slides DROP CONSTRAINT IF EXISTS gala_slides_kind_check_v3;
    ALTER TABLE gala_slides ADD CONSTRAINT gala_slides_kind_check_v4
      CHECK (kind IN ('text', 'photos', 'award', 'year', 'design', 'trailer'));
  END IF;
END $$;

-- Quiz, muro de mensajes y cápsula del tiempo.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gala_slides_kind_check_v5') THEN
    ALTER TABLE gala_slides DROP CONSTRAINT IF EXISTS gala_slides_kind_check;
    ALTER TABLE gala_slides DROP CONSTRAINT IF EXISTS gala_slides_kind_check_v2;
    ALTER TABLE gala_slides DROP CONSTRAINT IF EXISTS gala_slides_kind_check_v3;
    ALTER TABLE gala_slides DROP CONSTRAINT IF EXISTS gala_slides_kind_check_v4;
    ALTER TABLE gala_slides ADD CONSTRAINT gala_slides_kind_check_v5
      CHECK (kind IN ('text', 'photos', 'award', 'year', 'design', 'trailer', 'quiz', 'capsule'));
  END IF;
END $$;
ALTER TABLE gala_slides ADD COLUMN IF NOT EXISTS quiz jsonb;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS gala_moved_at timestamptz;

CREATE TABLE IF NOT EXISTS quiz_answers (
  slide_id uuid NOT NULL REFERENCES gala_slides(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  answer integer NOT NULL CHECK (answer BETWEEN 0 AND 3),
  points integer NOT NULL CHECK (points >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (slide_id, user_id)
);

CREATE TABLE IF NOT EXISTS gala_messages (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text text NOT NULL CHECK (char_length(text) BETWEEN 1 AND 80),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS gala_messages_user_idx ON gala_messages (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS capsule_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text text NOT NULL CHECK (char_length(text) BETWEEN 1 AND 200),
  state text NOT NULL DEFAULT 'sealed' CHECK (state IN ('sealed', 'ready')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS capsule_notes_sealed_idx ON capsule_notes (user_id) WHERE state = 'sealed';

-- Créditos finales editables.
ALTER TABLE settings ADD COLUMN IF NOT EXISTS credits jsonb;

-- Volumen de la música, de los efectos y de cada canción.
ALTER TABLE settings ADD COLUMN IF NOT EXISTS music_volume integer NOT NULL DEFAULT 85 CHECK (music_volume BETWEEN 0 AND 100);
ALTER TABLE settings ADD COLUMN IF NOT EXISTS sfx_volume integer NOT NULL DEFAULT 80 CHECK (sfx_volume BETWEEN 0 AND 100);
ALTER TABLE settings ADD COLUMN IF NOT EXISTS music_fade integer NOT NULL DEFAULT 1200 CHECK (music_fade BETWEEN 0 AND 6000);
ALTER TABLE songs ADD COLUMN IF NOT EXISTS volume integer NOT NULL DEFAULT 100 CHECK (volume BETWEEN 0 AND 100);
ALTER TABLE songs ADD COLUMN IF NOT EXISTS start_at integer NOT NULL DEFAULT 0 CHECK (start_at BETWEEN 0 AND 900);

ALTER TABLE categories ADD COLUMN IF NOT EXISTS tier text NOT NULL DEFAULT 'other'
  CHECK (tier IN ('main', 'other', 'minor'));

-- Personajes que presentan la gala y lo que dicen en cada diapositiva.
CREATE TABLE IF NOT EXISTS gala_characters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  look jsonb NOT NULL,
  voice jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS gala_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  character_id uuid NOT NULL REFERENCES gala_characters(id) ON DELETE CASCADE,
  gala_key text NOT NULL,
  moment integer NOT NULL DEFAULT 0 CHECK (moment IN (0, 1)),
  position integer NOT NULL DEFAULT 0,
  text text NOT NULL CHECK (char_length(text) BETWEEN 1 AND 300),
  size text NOT NULL DEFAULT 'corner' CHECK (size IN ('corner', 'big'))
);
CREATE TABLE IF NOT EXISTS gala_mascots (
  gala_key text PRIMARY KEY,
  character_id uuid NOT NULL REFERENCES gala_characters(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS voice_clones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  provider_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS voice_clips (
  key text PRIMARY KEY,
  clone_id uuid NOT NULL REFERENCES voice_clones(id) ON DELETE CASCADE,
  data bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS cards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  spec jsonb NOT NULL,
  photo_id uuid REFERENCES photos(id) ON DELETE SET NULL,
  image_id uuid REFERENCES images(id) ON DELETE SET NULL,
  held boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS gala_lines_key_idx ON gala_lines (gala_key, moment, position);
`;
