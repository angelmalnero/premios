# Premios

Web de votación de premios para un grupo de 17 personas más un admin.

- **Votar**: cada persona vota a un nominado por categoría y puede cambiar su voto hasta la fecha de cierre.
- **Creación** (solo admin): categorías con título, descripción, miniatura y nominados ilimitados (nombre, qué hizo y foto); fecha de cierre; código de invitación; gestión de cuentas.
- **Presentación**: la gala con los ganadores. Bloqueada hasta que el admin la desbloquea. El admin puede abrirla antes como vista previa y tiene un ejemplo con datos inventados en `/presentacion/ejemplo`.

Hecho con Next.js 16, Postgres (Drizzle ORM), Tailwind CSS 4 y Motion.

## Reglas

- Máximo 17 cuentas de votante, más una de admin.
- Para registrarse hace falta el **código de invitación**, que el admin ve y comparte desde Creación.
- La cuenta de admin se crea en `/registro` usando el código de la variable `ADMIN_CODE`. Solo puede haber un admin.
- El admin no vota.
- Nadie ve recuentos hasta la presentación. El admin solo ve cuánta gente ha votado en cada categoría.
- Las fotos se reducen en el navegador y se guardan en la propia base de datos. Solo se ven con sesión iniciada.

## Una sola base de datos para todos

La gente vota desde muchos dispositivos, así que en producción todo se guarda en **una única base de datos Postgres compartida** (la de `DATABASE_URL`). En Vercel la app no arranca sin esa variable, así que nunca guarda votos ni fotos en el dispositivo de nadie ni en archivos sueltos del servidor.

## Desarrollo local

```bash
npm install
npm run dev
```

Sin `DATABASE_URL`, la app usa un Postgres embebido (PGlite) guardado en `.data/pglite`. Copia `.env.example` como `.env.local` y rellena `AUTH_SECRET` y `ADMIN_CODE`. Para empezar de cero, borra la carpeta `.data`.

## Desplegar en Vercel

1. Importa este repositorio en Vercel.
2. En **Storage**, crea una base de datos **Neon** (Postgres) y conéctala al proyecto. Vercel añade `DATABASE_URL` por su cuenta.
3. En **Settings → Environment Variables**, añade:
   - `AUTH_SECRET`: una cadena aleatoria larga (`node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`).
   - `ADMIN_CODE`: el código secreto con el que crearás tu cuenta de admin.
4. Despliega. Las tablas se crean solas en la primera petición.
5. Entra en `/registro`, crea tu cuenta con `ADMIN_CODE` y, desde Creación, copia la invitación para el grupo.
