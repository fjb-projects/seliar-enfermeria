# Enfermería SeLIAR · Santa Fe

Portal de gestión del personal de Enfermería SeLIAR, parte del 107 SIES de la provincia de Santa Fe. Reúne en un solo lugar las noticias del servicio, el registro de las guardias, las solicitudes del personal y las herramientas de Coordinación.

**Sitio:** [www.enfermeriaseliar.com.ar](https://www.enfermeriaseliar.com.ar)

## Qué se puede hacer

**Sin iniciar sesión**

| Sección            | Para qué sirve                                      |
| ------------------ | --------------------------------------------------- |
| Noticias           | Leer las novedades publicadas por Coordinación      |
| Registrar ingreso  | Informar el ingreso a la guardia                    |
| Control de guardia | Registrar el control y el pase de guardia           |
| Horarios           | Consultar los horarios de guardia publicados        |
| Cambio de guardia  | Solicitar un cambio con otro agente                 |
| Compensatorio      | Solicitar horas compensatorias                      |
| Solicitud de LAO   | Solicitar la licencia anual ordinaria               |
| Postas sanitarias  | Encontrar cada posta y cómo llegar                  |
| SIPSAL             | Consultar la guía de enfermedad y accidente laboral |

**Con usuario**

- **Panel:** noticias y accesos a las tareas de la guardia.
- **Mi guardia:** trabajo de la guardia EFA y sus episodios.

**Administración**

- **Usuarios y accesos:** perfil de cada agente, con un resumen de su actividad, novedades, compensatorios, cambios de guardia y reemplazos.
- **Parte diario:** armado y confirmación de las guardias del mes.
- **Compensatorios y cambios de guardia:** revisión y resolución de solicitudes.
- **Novedades para RRHH:** licencias y artículos de los agentes, y el parte diario que se envía a Recursos Humanos.
- **Noticias:** redacción, categorías y publicación.
- **Coordinación EFA:** seguimiento de los móviles y sus episodios.

## Tecnología

- [TanStack Start](https://tanstack.com/start), React y TypeScript
- Tailwind CSS
- PostgreSQL en [Neon](https://neon.com), con Drizzle ORM
- Better Auth para el inicio de sesión
- Vitest para las pruebas
- Vercel para la publicación

## Desarrollo local

Se necesita Node.js, npm y una base PostgreSQL de prueba.

```sh
git clone https://github.com/fjb-projects/seliar-enfermeria.git
cd seliar-enfermeria
npm install
```

Copia `.env.example` como `.env` y completa los valores. Usa siempre una base de prueba, nunca la de producción. Después:

```sh
npm run db:migrate
npm run dev
```

| Comando               | Qué hace                                                |
| --------------------- | ------------------------------------------------------- |
| `npm run dev`         | Inicia la aplicación en modo desarrollo                 |
| `npm test`            | Ejecuta las pruebas                                     |
| `npm run typecheck`   | Revisa los tipos                                        |
| `npm run lint`        | Revisa el estilo del código                             |
| `npm run build`       | Genera la versión de producción                         |
| `npm run db:generate` | Crea una migración a partir de `src/db/schema.ts`       |
| `npm run db:migrate`  | Aplica las migraciones pendientes a la base configurada |

## Publicación

1. Trabaja en una rama y abre un pull request hacia `main`.
2. Si el cambio incluye migraciones, aplícalas en producción **antes** de integrar el código.
3. Al integrar en `main`, Vercel publica la nueva versión.

No se debe reescribir el historial ya publicado: el repositorio está sincronizado con otra herramienta. Consulta [AGENTS.md](AGENTS.md).

## Organización del código

| Carpeta          | Contenido                                      |
| ---------------- | ---------------------------------------------- |
| `src/routes`     | Páginas                                        |
| `src/components` | Componentes de la interfaz                     |
| `src/lib`        | Reglas de negocio y funciones del servidor     |
| `src/db`         | Esquema de la base de datos                    |
| `drizzle`        | Migraciones                                    |
| `docs`           | Guías de operación                             |
| `odd/tasks`      | Decisiones y seguimiento de cada funcionalidad |

## Guías

- [Cambios de guardia](docs/shift-change-operations.md)
- [Novedades para RRHH](docs/hr-novelties-operations.md)
- [Ciclo de las solicitudes de compensatorios](docs/compensatory-lifecycle-operations.md)
- [Banco manual de horas compensatorias](docs/compensatory-manual-bank-operations.md)
- [Exportación de horas](docs/compensatory-export-operations.md)
- [Acceso privado EFA](docs/efa-access-setup.md)
- [Guía operativa EFA](docs/efa-expanded-mvp-guide.md)
- [Conexión con Google Apps Script](docs/google-apps-script/README.md)

## Privacidad

No subas al repositorio datos personales, planillas del personal ni claves.
