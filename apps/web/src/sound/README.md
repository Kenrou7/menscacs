# Sonidos de Menscacs

Los sonidos de jugada, captura, jaque, poco tiempo y final de partida **se generan por código en el navegador** con Web Audio (`synth.ts`: osciladores y una envolvente corta). Son obra propia del proyecto.

No hay archivos de audio ni material de terceros en el repositorio, así que no aplica ninguna licencia externa ni hace falta dar atribución.

- `events.ts`: qué sonido corresponde a cada cambio de la partida y el umbral de poco tiempo.
- `synth.ts`: las recetas (frecuencias y duraciones) y la reproducción.
- `useGameSounds.ts`: engancha lo anterior a la pantalla de la partida.
- `preference.ts`: la preferencia de silencio (`menscacs.sound`).
