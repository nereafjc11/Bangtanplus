# BANGTAN+

Aplicación React + Vite conectada a Supabase.

## Requisitos
- Node.js LTS
- Proyecto Supabase configurado

## Instalación
1. Conserva tu archivo `.env` local en la raíz del proyecto. Debe contener:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY` (publishable key)
2. Instala dependencias: `npm install`
3. Inicia el servidor: `npm run dev`

## Gestión del catálogo
El panel Administración de la web es de solo consulta. Para añadir, editar o eliminar contenidos, utiliza Supabase → Table Editor:

1. `series`: crea primero la ficha principal (incluye `id`, `title`, `slug`, `category`; `id` debe tener un valor único compatible con el tipo definido en tu esquema).
2. `seasons`: añade las temporadas relacionadas mediante `series_id`.
3. `episodes`: añade los episodios relacionados mediante `series_id` y `season_id`.

El catálogo se lee desde Supabase al iniciar sesión. Recarga la página para ver los cambios realizados en Table Editor.

No compartas `.env` ni incluyas ese archivo en repositorios públicos. Nunca pongas una clave `service_role` en el frontend.

Los vídeos no se alojan automáticamente. Añade únicamente fuentes de reproducción que tengas derecho a utilizar.
