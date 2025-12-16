# Glow Beer Pong Bracket (PWA)

Esta es una PWA simple (web-app instalable) para manejar torneos de beer pong con **eliminación directa** y **múltiples mesas**.
Funciona **sin cuentas** y guarda todo **en el teléfono/computador** (localStorage).

## Cómo usar
1) Ve a **Setup**
   - Escribe nombre del torneo
   - Define número de mesas
   - Agrega parejas
2) Clic en **Generar bracket**
3) Marca ganadores en **Bracket** o en **Partidos**

## Exportar / Importar
- Puedes exportar a un `.json` (backup) y luego importarlo.

## Publicar gratis con GitHub Pages (rápido)
1) Crea un repo en GitHub, por ejemplo: `glow-beerpong-pwa`
2) Sube estos archivos a la raíz del repo:
   - index.html, styles.css, app.js, manifest.json, service-worker.js, icon-192.png, icon-512.png
3) En GitHub: Settings → Pages → Source: `Deploy from a branch` → Branch: `main` → `/ (root)`
4) GitHub te dará un link. Ábrelo en el celu.

## Instalar en iPhone
Safari → botón Compartir → **Agregar a pantalla de inicio**.

## Nota
Si agregas/eliminás parejas después de generar el bracket, el bracket se borra (para evitar inconsistencias). Exporta antes si quieres guardar.