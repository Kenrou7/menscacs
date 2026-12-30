# Menscacs · especificaciones

Plataforma sencilla de ajedrez online, al estilo de chess.com o lichess: partidas con reloj o por correspondencia, torneos y revisión de partidas. Sin motor de análisis.

**Este archivo es la fuente única de las especificaciones y está vivo.** Si una carta agrega o cambia una regla, el mismo PR lo actualiza. Si una carta contradice este archivo, gana la carta. Lo marcado con *(supuesto)* lo definió el agente y el dueño lo puede cambiar.

## Proyecto

- Lo desarrolla un agente con kanbot en modo `train`. Tablero: https://trello.com/b/1TER1eDh/menscacs. Configuración: `.agent/config.toml`.
- `main` es producción (https://menscacs.pages.dev) y `dev` es el entorno de prueba (https://dev.menscacs.pages.dev).
- El repo es público: nada de secretos ni datos personales en código, commits, PRs o capturas.
- **Nombre:** siempre "Menscacs". Está prohibida la palabra `mens` + `a` suelta, y también pegada a "jedrez", en cualquier capitalización: código, textos, commits, PRs, cartas y rutas absolutas de la máquina. Dentro de otra palabra ("mensaje") está bien. `npm run check` lo controla, y el control tampoco la escribe literal.

## Arquitectura

- Monorepo con npm workspaces, TypeScript strict, Node 22.
  - `packages/core`: lógica pura, sin red ni DOM: reglas, relojes, handicap, emparejamientos, desempates, árbol de variantes, PGN. La usan la web y el servidor.
  - `apps/web`: React + Vite, publicado en Cloudflare Pages.
  - `apps/worker`: Cloudflare Worker con la API, Durable Objects y migraciones de D1 (`apps/worker/migrations/`).
- **Mismo origen:** una Pages Function en `/api/*` reenvía (HTTP y WebSocket) al Worker por service binding. Así la cookie de sesión es de primera parte y anda en Safari. El Worker no se expone por su cuenta.
- **Durable Objects:** uno por partida (jugadas, reloj, conexiones; alarma para la caída de bandera) y uno por torneo (rondas y descansos). Usar WebSocket Hibernation.
- **D1:** usuarios, sesiones, índice e historial de partidas, torneos y análisis guardados. Entornos separados para dev y producción.
- **El servidor manda:** valida cada jugada, lleva el reloj y decide el resultado. El cliente solo anticipa lo visual.
- Reglas con `chess.js`. El tablero, con `react-chessboard` o propio. No sumar dependencias GPL (como chessground) sin preguntar.
- Piezas: juego Cburnett de Wikimedia Commons en `apps/web/public/pieces/`, usado bajo BSD 3-clause; el aviso va en `LICENSE.md` de esa carpeta y en cada SVG.
- **Límites de pedidos** *(supuesto)*: con el binding Rate Limiting de Cloudflare (gratis), por minuto: 20 pedidos al ingreso con Google (inicio, regreso y elegir nombre), por IP; 20 a crear partidas o pedir revancha, por usuario; y 5 a crear torneos, por usuario. Pasado el límite responde 429 con `rate_limited` y `Retry-After: 60`, y la web lo muestra traducido. El ingreso de prueba no se limita. Sin el binding (tests) no se limita.
- Apuntar al plan gratis de Cloudflare: evitar polling y escrituras a D1 por jugada. Todo costo nuevo es pregunta.

## Cuentas

- Ingreso solo con Google. El ingreso con código por mail queda para cuando haya dominio propio.
- Para jugar o crear torneos hace falta cuenta. Para mirar, no.
- Al primer ingreso se elige nombre de usuario: 3 a 20 caracteres (letras, números, `_`, `-`), único sin distinguir mayúsculas, y no se cambia. El mail nunca se muestra.
- Ruta de retorno de Google: `/api/auth/google/callback`, en producción, en dev y en local (`http://localhost:5173`). Solo se piden los permisos `openid`, `email` y `profile`. Credenciales en los secrets `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET`.
- Ingreso de prueba sin Google solo en local y CI. En dev y producción no puede existir: la ruta `POST /api/auth/test-login` solo responde con `APP_ENV=local` (lo fija `wrangler dev --var`, nunca `wrangler.toml`) y un test lo controla.
- **Sesión:** cookie `menscacs_session` HttpOnly, Secure y SameSite=Lax, por 30 días; en D1 solo queda el hash del token y cerrar sesión borra la fila. El ingreso usa `state` y PKCE (S256). Las respuestas de la API nunca incluyen el mail.
- **Perfil** (`/player/:username`) *(supuesto)*: público, con el Elo declarado y el historial de partidas de la más reciente a la más vieja, de a 20 por página, con las anuladas incluidas y filtros por resultado (desde el punto de vista del jugador) y por categoría.
- **Elo declarado:** opcional, uno por categoría, entre 100 y 3500; se confía en el usuario. Sin cargar vale **1200**. Se edita en la configuración, donde también se puede borrar un Elo cargado (vuelve a 1200). No cambia con los resultados.
- **Privacidad y borrado** *(supuesto)*: `/privacy` dice qué se guarda y para qué, en los dos idiomas. Desde la configuración se puede borrar la cuenta (`DELETE /api/account`), con confirmación y aviso de que no se deshace. Se borran el mail, la identidad de Google, las sesiones, el Elo, las preferencias y los análisis, y se saca al usuario de los torneos que no empezaron. La fila de `users` queda sin datos personales (`deleted_at`) y las partidas y torneos se muestran con "Usuario eliminado" / "Deleted user": la API manda una marca (`~0`, `~1`…, de `deletedUserName`) y la web la traduce; no tiene perfil y el PGN pone `?`. El nombre queda libre para otra persona. Las partidas en curso siguen y quien borró pierde por tiempo. Volver a ingresar con la misma cuenta de Google crea una cuenta nueva.

## Ritmos de juego

Toda partida tiene control de tiempo.

- **Con reloj:** base de 1 a 180 min e incremento de 0 a 30 s por jugada.
- **Por correspondencia:** de 1 a 14 días por jugada; el plazo se renueva en cada una. Sin handicap ni premove. *(supuesto)* El plazo de blancas arranca al aceptarse la partida, y vencido se pierde (o son tablas si el rival no tiene material) aunque no se haya jugado nada: no hay anulación.

| Categoría | Español | Inglés | Duración estimada (base + 40 × incremento) |
|---|---|---|---|
| `bullet` | Bala | Bullet | menos de 3 min |
| `blitz` | Blitz | Blitz | de 3 a menos de 8 min |
| `rapid` | Rápida | Rapid | de 8 a menos de 25 min |
| `classical` | Clásica | Classical | 25 min o más |
| `correspondence` | Por correspondencia | Correspondence | días por jugada |

## Handicap de tiempo

Opcional, apagado por defecto. Lo configura quien crea la partida o el torneo. Compensa la diferencia de Elo sacándole tiempo base al de más Elo.

- Parámetros: **porcentaje por escalón** (por defecto 20%) y **puntos de Elo por escalón** (por defecto 200).
- `escalones = piso(diferencia / puntos)` y `descuento = mínimo(80%, escalones × porcentaje)`. El tope de 80% vale siempre.
- El de más Elo juega con `base × (1 − descuento)`; el otro, con la base completa. El incremento es igual para los dos.
- Se usa el Elo de la categoría que da el tiempo sin descuento. Queda fijo al empezar la partida o el torneo.
- Antes de aceptar se ve con cuánto tiempo juega cada uno.
- No se aplica por correspondencia.

Ejemplos con base de 5 min y valores por defecto (son tests obligatorios):

| Elo | Tiempos |
|---|---|
| 2000 y 1900 | 5 y 5 min |
| 2000 y 1800 | 4 y 5 min |
| 2000 y 1200 | 1 y 5 min |
| 2400 y 1200 | 1 y 5 min |

## Partidas

- Ajedrez estándar. Coordenadas a-h y 1-8 siempre visibles.
- **Cómo se arman:** link de invitación, desafío a un usuario o lista de partidas abiertas. Color: blancas, negras o al azar.
  - **Desafío por nombre:** solo el desafiado puede aceptar o rechazar; le llega un aviso dentro de la app, en cualquier página. Al rechazar, la partida queda rechazada (no se registra). Nadie acepta su propia partida.
  - **Partidas abiertas:** se ven en `/play` (también sin cuenta) y aparecen y desaparecen sin recargar. Se retiran al ser aceptadas o cuando su creador se va de la app: pasados unos 15 s sin ninguna pestaña abierta *(supuesto)*. Los desafíos hechos por nombre se retiran igual cuando el desafiante se va *(supuesto)*.
  - **Pantalla de espera** *(supuesto)*: quien publica una partida abierta o desafía por nombre llega a una pantalla con el tablero esperando rival y un botón para cancelar (la partida queda cancelada y no se registra). Con reloj, irse de la pantalla (links, atrás, cerrar la pestaña) pide confirmar y, al confirmar, cancela la partida. Por correspondencia no se pide nada: la partida sigue esperando. La partida por link sigue mostrando el link para compartir.
  - **Una a la vez** *(supuesto)*: cada usuario tiene como mucho una partida con reloj esperando rival (abierta o desafío por nombre, incluida la revancha); crear otra da el error `already_waiting` con un link al desafío que ya espera. Las partidas por link y las de correspondencia no cuentan.
- **Registro:** jugadores, jugadas con su tiempo, ritmo, handicap, resultado y motivo. Son públicas por link, también en vivo.
- **Crear partida** (`/play`): ritmos habituales a un toque (1+0, 2+1, 3+0, 3+2, 5+0, 5+3, 10+0, 10+5, 15+10, 30+0, 30+20) y opción personalizada. La invitación (`/challenge/:id`) muestra ritmo, color y tiempo de cada uno antes de aceptar, y la acepta una sola persona. Sin sesión, el ingreso vuelve a la invitación: `?next=` solo acepta rutas internas.
- **Abandono:** en cualquier momento, con confirmación.
- **Tablas por acuerdo:** se ofrecen junto con la propia jugada; la oferta vale hasta que el rival acepte, rechace o mueva.
- **Tablas por reclamo:** triple repetición y 50 jugadas.
- **Tablas automáticas:** ahogado, material insuficiente, quíntuple repetición y 75 jugadas (el jaque mate tiene prioridad).
- **Reclamo de tablas** *(supuesto)*: lo puede hacer cualquiera de los dos jugadores mientras la condición se cumpla en la posición actual.
- **Tiempo:** pierde quien se queda sin tiempo, salvo que el rival no tenga material para dar mate: entonces son tablas. *(supuesto)* Sin material para dar mate = solo el rey, o el rey con un único caballo o alfil.
- **Primera jugada en partidas sueltas con reloj:** 30 s para hacerla; si no, la partida se anula. Los relojes corren desde la segunda. *(supuesto)* Los 30 s son para la primera jugada de blancas, y el reloj de negras corre desde que blancas mueve. Las partidas anuladas quedan registradas como anuladas.
- **Mover:** arrastrando o tocando origen y destino. Al coronar se elige la pieza.
- **Premove:** una jugada anticipada en partidas con reloj. Se ejecuta apenas llega la del rival, sin demora visible, y se cancela si ya no es legal.
- **Correspondencia:** cada jugada se confirma antes de enviarla. La portada muestra en cuáles te toca.
  - *(supuesto)* La portada tiene la sección "Tus partidas por correspondencia" (solo con cuenta): rival, de quién es el turno y lo que queda del plazo, primero las que te tocan. Estas partidas no aparecen en la lista de partidas en curso.
  - *(supuesto)* Las abiertas y los desafíos por correspondencia no se retiran cuando el creador se va de la app: duran 14 días desde que se crearon.
  - *(supuesto)* Lo que se mueve en el tablero de análisis de una partida por correspondencia en curso no se guarda en la cuenta.
- **Reconexión:** automática; el reloj sigue corriendo.
- **Revancha:** mismas condiciones (ritmo y handicap) y colores invertidos. *(supuesto)* Es un desafío por nombre al rival, que se ofrece al terminar o anularse la partida; si los dos la piden, se usa la misma partida.
- **Espectadores:** cualquiera con el link mira en vivo (jugadas y relojes), con o sin cuenta, sin poder actuar. La portada lista las partidas en curso: entran al aceptarse y salen al terminar o anularse.

## Revisión y análisis

- Lista de jugadas con figuras (♘f3), clic para ir a cualquiera, → siguiente, ← anterior, inicio y fin. En celular, botones y gesto horizontal. El PGN usa siempre la notación estándar en inglés.
- **Variantes en árbol:** mover algo distinto crea una rama sin borrar la original. Hay ramas dentro de ramas, se salta entre todas desde la lista y ←/→ recorren la rama actual. Repetir una jugada que ya existe entra en su rama, no la duplica.
- **Relojes en variantes** *(supuesto)*: dentro de una variante no se muestran los relojes; solo existen en las jugadas de la partida.
- **Borrar variante** *(supuesto)*: borra desde la primera jugada de la rama a la que pertenece la jugada actual (con todo lo que cuelga) y vuelve a la jugada de la que salía. En la partida real no hace nada.
- **Recorrido con ←/→ y 1–9:** → sigue la continuación principal de la línea actual: en un cruce con la partida, va por la partida, aunque se venga de una variante. Las teclas 1 a 9 entran en la 1.ª a 9.ª variante que arranca en la jugada actual. *(supuesto)* En el análisis ←/→ recorren siempre las jugadas, también con el foco en el tablero (ahí Mayús+←/→ mueven el foco entre casillas).
- **Se guardan:** cada usuario con cuenta conserva su árbol por partida, privado, como un solo documento, agrupando los cambios antes de guardar y con tope de tamaño. Sin cuenta, dura lo que dura la página.
  - *(supuesto)* Solo se guardan las jugadas de las variantes; la partida se rearma desde la partida misma. Los cambios se envían 2 s después del último (y al salir de la página), así que no hay una escritura por jugada.
  - *(supuesto)* Tope de 32 KB por análisis, con aviso en pantalla: pasado el tope no se guarda lo nuevo hasta borrar variantes. Si no se puede traer lo guardado, esa visita no guarda nada para no pisarlo.
- **Partida con reloj en curso:** nadie puede analizarla (ni jugadores ni espectadores). Solo se repasan las jugadas ya hechas. El botón de análisis aparece recién al terminar la partida.
- **Partida por correspondencia en curso:** se puede abrir aparte un tablero de análisis. Nada de lo que se mueva ahí se envía a la partida.

## Torneos

- Cualquier usuario crea uno y queda como organizador. Cada torneo tiene su link, con todas sus partidas.
- **Puntaje:** 1 por ganar, ½ por empatar, 0 por perder.
- **Sistemas:** americano (todos contra todos, a una o dos vueltas) y suizo (cantidad de rondas configurable). Sin eliminación directa.
- **Siempre en vivo y con reloj:** al terminar todas las partidas de una ronda empieza la siguiente, tras un descanso de 0 a 5 min que fija el organizador.
- El reloj de las blancas corre desde el inicio de la ronda: quien no se presenta pierde por tiempo.
- **Inscripción:** por link, hasta que el organizador la cierre o empiece el torneo. El organizador puede sacar jugadores.
- **Orden inicial:** por Elo declarado de la categoría del torneo, fijo al empezar.
- **Suizo:** no se repiten rivales, se empareja por puntaje y se equilibran colores. Con cantidad impar, el libre suma 1 punto y nadie lo recibe dos veces. No se presenta como sistema homologado por FIDE.
- **Americano con cantidad impar:** el que descansa no suma.
- **Retiros:** en suizo no se lo empareja más. En americano, si jugó al menos la mitad, pierde las que faltan; si no, se anulan las suyas en la tabla, pero siguen registradas.
- **Desempates:** americano, resultado entre ellos y después Sonneborn-Berger. Suizo, Buchholz y después Sonneborn-Berger. Si sigue la igualdad, comparten puesto.
- **Americano** *(supuesto)*: tablas de Berger; cada jugador queda con blancas y negras a lo sumo a uno de diferencia, y la segunda vuelta repite la primera con colores invertidos. Empates en el orden inicial: por orden de inscripción.
- **Suizo** *(supuesto)*: ronda 1, mitad superior contra inferior por orden inicial. Después, por puntaje y orden inicial, buscando rival lo más cerca posible; el libre es el de menos puntaje (y peor orden) que no lo tuvo. Recibe blancas quien tiene menos blancas que negras, si no quien jugó la última con negras. Si no hay emparejamiento perfecto, se aflojan las reglas en este orden: 1) colores (nadie con 3 seguidos del mismo ni más de 2 de diferencia), 2) libre repetido, 3) rivales repetidos (los que menos se enfrentaron).
- **Desempates** *(supuesto)*: "resultado entre ellos" son los puntos en las partidas entre todos los empatados en puntos. En Buchholz y Sonneborn-Berger el libre suma 0. Las partidas que pierde un retirado en americano cuentan como resultado normal. Un retirado anulado queda al final de la tabla, sin puntos.
- **Cuadro de cruces** *(supuesto)*: solo en americano, en el orden de la tabla; cada resultado lleva a su partida y los ganados o perdidos por retiro se marcan aparte.
- **Crear e inscribirse** *(supuesto)*: el nombre del torneo tiene de 3 a 60 caracteres. El organizador no queda inscripto solo: se inscribe como cualquiera. Quien se inscribió puede darse de baja hasta que empiece. El organizador puede cerrar la inscripción y reabrirla mientras no empiece. Hacen falta al menos 2 inscriptos para empezar. Al empezar se fijan el orden inicial y el Elo de cada inscripto: cambiar el Elo declarado después no reordena.
- **Rondas del suizo** *(supuesto)*: de 1 a 20. La sugerencia es techo(log2(inscriptos)), y el máximo es inscriptos−1 (o los inscriptos si son impares) para no repetir rivales. El organizador puede ajustarlas hasta empezar; no deja empezar con más del máximo. En americano se eligen 1 o 2 vueltas.
- **Jugar el torneo** *(supuesto)*: un Durable Object por torneo arma las rondas, crea las partidas y pasa de ronda con una alarma: sigue solo aunque el organizador se desconecte. Las partidas de torneo nacen empezadas, con el reloj de blancas corriendo desde el inicio de la ronda (no hay anulación por primera jugada: quien no se presenta pierde por tiempo, o son tablas si el rival no tiene material) y sin revancha. Con descanso 0 la ronda siguiente sale en el mismo instante en que termina la última partida. Mientras dura el descanso se ve la cuenta regresiva.
- **Llegar a la partida** *(supuesto)*: la página del torneo y la de una partida de torneo ya terminada llevan solas a quien juega a su partida nueva cuando se lanza la ronda; quien abre el torneo con una partida ya en curso no es movido, solo ve el botón "Ir a mi partida". La partida de torneo trae el link "Volver al torneo". Antes de empezar, quien espera en la página se entera del comienzo por WebSocket, sin recargar.
- **Retirarse** *(supuesto)*: cualquier inscripto puede retirarse con el torneo en marcha (con confirmación); abandona la partida que esté jugando y ya no juega más rondas. En americano no se lanzan las partidas futuras contra un retirado: su rival descansa esa ronda, y la tabla aplica la regla de retiros. Si no quedan al menos 2 jugadores activos (suizo) o partidas por jugar (americano), el torneo termina. El torneo terminado pasa a `finished` y sale de la lista.
- **Correcciones:** el organizador puede corregir un resultado; queda registrado quién, cuándo y qué cambió. No rehace rondas ya emparejadas.
- **Correcciones** *(supuesto)*: solo de partidas terminadas, también con el torneo terminado; cambian la tabla, los cruces y los emparejamientos que falten, pero no el registro de la partida. Se listan en la página del torneo con ronda, partida, resultado anterior y nuevo, quién y cuándo.

## Interfaz

- Funciona bien en computadora y celular (desde 360 px). En celular el tablero ocupa el ancho disponible y no se mueve la página al arrastrar.
- **Tema:** claro, oscuro o el del sistema (por defecto).
- **Idiomas:** español argentino (voseo) por defecto, sin importar el idioma del navegador, e inglés. Ningún texto va escrito en los componentes; un test controla que los dos idiomas tengan las mismas claves.
- **Preferencias en el navegador** *(supuesto)*: tema (`menscacs.theme`), idioma (`menscacs.locale`) y sonido (`menscacs.sound`, activado por defecto) se guardan en `localStorage`, funcionan sin cuenta y se aplican antes de pintar para que no haya parpadeo. Con cuenta, también se guardan en el servidor y se aplican al ingresar en cualquier dispositivo (lo del servidor gana; lo que no se guardó queda como esté en el navegador).
- **URLs en inglés:** `/`, `/play`, `/challenge/:id`, `/game/:id`, `/game/:id/analysis`, `/tournaments`, `/tournaments/new`, `/tournaments/:id`, `/player/:username`, `/settings`, `/login`, `/onboarding`, `/privacy`, `/board` *(supuesto: tablero libre para probar jugadas, sin partida)*.
- **Accesibilidad:** teclado, foco visible, contraste AA, jugadas anunciadas a lectores de pantalla y nada que dependa solo del color.
- Sonidos de jugada, captura, jaque, poco tiempo y final, con opción de silenciar (en la partida y en la configuración). Se sintetizan en el navegador con Web Audio: no hay archivos de terceros (licencia en `apps/web/src/sound/README.md`). *(supuesto)* "Poco tiempo" suena una vez por partida, solo para quien juega, al quedarle el 10% de su tiempo base (mínimo 5 s, máximo 20 s).

## Convenciones

- `npm run check` = lint + tipos + tests + control de nombre. `npm run build` = web y worker.
- Lógica de juego en `packages/core`, con tests. Reloj y azar siempre inyectados.
- Mensajes de API y WebSocket con esquema compartido y validados en el servidor.
- Las migraciones de D1 solo agregan archivos: nunca se edita una ya aplicada.
- Flujos de pantalla con Playwright, en tamaño computadora y celular.
- Las dependencias entre cartas van en la descripción: `Depende de: NN, NN`.

## Más adelante (Backlog)

Ranking propio con Elo calculado, chat, notificaciones, e ingreso con código por mail con dominio propio.
