# Piloto automático de Terminal_Duck

Reglas para que la terminal responda sola cuando un agente de IA pide permiso.
Escribe una regla por línea, así: `- acción: patrón`.

- Acciones: `editar`, `crear`, `borrar`, `leer`, `comando`, `web` y `duckbord`.
- Rutas: relativas a la carpeta del proyecto. `*` vale dentro de una carpeta y `**` en cualquier carpeta.
- Comandos: el comando tal como lo pide el agente, con `*` como comodín (`git push*`).
- Web: el dominio (`docs.python.org`, `*.github.com`).
- DuckBord: la herramienta (`board_read`, `cards_edit`), con `*` como comodín (`*_read`).

Cómo decide:

- Una regla de «Rechazar» gana siempre.
- Entre «Permitir» y «Preguntar», gana la regla más concreta.
- Lo que ninguna regla cubre se te pregunta, y la terminal te propone la regla.
- Siempre se te pregunta, digan lo que digan las reglas: lo que esté fuera de la carpeta del proyecto, las credenciales (`.env`, claves) y los comandos destructivos (`rm -rf`, `git push --force`, `git reset --hard`…). En DuckBord, lo que verán otras personas y pedir que se elimine, archive o restaure un tablero.

## Permitir

- editar: src/**/*.css
- crear: src/**/*.css
- comando: npm test
- comando: npm run lint

## Rechazar

- comando: git push*
- borrar: **

## Preguntar

- editar: package.json
