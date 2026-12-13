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
`;
