# Entre Líneas · Aplicación web

La aplicación nueva vive en `web/`. La portada de GitHub Pages sigue en la raíz del repositorio y permanece intacta mientras construimos y revisamos la migración.

## Estructura

- `src/app/`: rutas, diseño y estilos globales de Next.js.
- `src/components/`: componentes compartidos de interfaz.
- `src/features/catalog/`: pantallas y lógica del catálogo.
- `src/lib/`: clientes de Supabase y utilidades compartidas.
- `src/types/`: tipos compartidos.
- `public/images/`: logo y fotografías del catálogo.

## Desarrollo local

Desde esta carpeta (`web/`):

```powershell
npm install
npm run dev
```

Después abre `http://localhost:3000`.

## Supabase y cuentas

- `supabase/migrations/202612170001_store_foundation.sql`: perfiles, roles, categorías, productos, RLS y almacenamiento de fotos.
- `supabase/migrations/20261217201451_profile_details_and_avatars.sql`: teléfono, dirección y fotos privadas de perfil.
- `supabase/migrations/20261217203124_split_admin_write_policies.sql`: separa permisos de lectura y escritura de administradores.
- `src/lib/supabase/`: cliente de navegador, cliente de servidor y renovación de sesiones en cookies.
- `src/features/catalog/data.ts`: lectura pública del catálogo con caché de Next.js por una hora. Las acciones de administración invalidan ese caché al guardar.
- `src/app/auth/`: registro, inicio de sesión, recuperación de contraseña y perfil.
- `src/app/admin/products/`: alta de productos, carga de imágenes y ajuste de precios.
- `src/features/shop/`: carrito y favoritos guardados en el navegador.

La contraseña se gestiona únicamente con Supabase Auth. Las personas nuevas reciben el rol `customer`. La base de datos impide que un cliente cambie su propio rol; un administrador puede promover o devolver cuentas a cliente desde **Panel de administración → Usuarios**. Para protección, no se puede quitar el último administrador ni degradar la propia cuenta.

## Panel y catálogo

- `/admin`: resumen de catálogo, personas y categorías.
- `/admin/products`: alta de productos, imágenes, precio, stock y borrador/publicación.
- `/admin/users`: búsqueda de cuentas, filtro por nivel y asignación de permisos.
- Categorías: se organizan en categoría y subcategoría. La variante comercial se guarda con cada producto (por ejemplo, `Cuadriculado · 100 hojas`) para que cada presentación tenga su propio precio e inventario.
- Catálogo: búsqueda por texto y filtros por sección y rango de precios.

Los niveles actuales son **Cliente** y **Administrador**. Si “preferencial” significa descuentos, precios especiales u otro beneficio, habrá que definir la regla comercial antes de crear ese nivel.

### Pasos para conectar el proyecto

1. Para un proyecto nuevo, ejecuta las migraciones en orden desde `supabase/migrations/`.
2. En **Authentication → URL Configuration**, configura `http://localhost:3000` como Site URL y agrega `http://localhost:3000/**` a las Redirect URLs. Al publicar el sitio cambia el Site URL y agrega el callback exacto de producción.
3. Copia Project URL y la **publishable key** del proyecto a `web/.env.local` usando el formato de `.env.local.example`. No pongas una secret key en el navegador ni en Git.
4. Inicia la web, crea tu cuenta desde **Mi cuenta** y confirma el correo. Cada usuario elige su contraseña.
5. Para convertir esa cuenta en administradora, reemplaza el correo y ejecuta una sola vez en SQL Editor:

   ```sql
   update public.profiles
   set role = 'admin'
   where id = (
     select id from auth.users where email = lower('TU_CORREO')
   );
   ```

El perfil permite guardar nombre, teléfono, dirección y una foto privada. La recuperación de contraseña se hace por correo. El carrito y los favoritos se conservan en el navegador; para pedidos entre dispositivos y cobro real faltará implementar órdenes y pagos.

Después de cambiar `.env.local`, reinicia `npm run dev` para que Next.js cargue las variables.

## Publicar la web

La aplicación usa Next.js y Supabase. Una ruta sencilla para publicarla es Vercel, que detecta Next.js al importar el repositorio y crea despliegues desde Git. El despliegue público aún no se ha hecho.

1. Asegúrate de que el código esté subido al repositorio GitHub. La carpeta de la aplicación Next.js es `web/`; al importarla en Vercel, selecciónala como **Root Directory**.
2. En Vercel, importa el repositorio, deja el framework Next.js y añade en **Settings → Environment Variables**, tanto en Preview como en Production:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
3. Despliega primero como Preview y confirma inicio de sesión, recuperación, panel y carga de imágenes. Al configurar variables nuevas, vuelve a desplegar para que entren en vigor.
4. En Supabase → **Authentication → URL Configuration**, configura el dominio de producción como **Site URL** y agrega `https://TU-DOMINIO/auth/callback` a Redirect URLs. Conserva también las direcciones localhost para desarrollo.
5. Cuando tengas dominio definitivo, agrégalo en Vercel y repite el ajuste del callback de Supabase con el dominio final.
6. Configura un proveedor SMTP para que los correos de confirmación y recuperación lleguen de forma fiable. Antes de abrir la tienda, carga productos reales, revisa fotos/precios/stock y define envíos, devoluciones, privacidad y medios de pago.

Vercel documenta tanto la importación del repositorio como la configuración de variables por entorno en [Next.js en Vercel](https://vercel.com/docs/frameworks/full-stack/nextjs) y [Variables de entorno](https://vercel.com/docs/environment-variables).
