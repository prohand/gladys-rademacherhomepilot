# Rademacher HomePilot

Controle desde Gladys los dispositivos Rademacher emparejados con su
**HomePilot** (HomePilot 9496, Start2Smart, HomePilot bridge): persianas y
toldos, puertas de garaje, interruptores y enchufes, reguladores y luces,
termostatos y cabezales de radiador, sensores y emisores de pared.

Gladys se comunica con el HomePilot **directamente en su red local**, con la
misma API que la interfaz web del HomePilot. No se necesita ninguna cuenta en
la nube de Rademacher y nada sale de su casa.

## Requisitos previos

- Un HomePilot ya configurado con la app de Rademacher, con sus dispositivos
  emparejados.
- El HomePilot y Gladys en la **misma red local**.
- La **dirección IP** del HomePilot. La encontrará en la app HomePilot
  (Ajustes > Red) o en la lista de dispositivos de su router. Asígnele una
  **dirección fija** (reserva DHCP) para que no cambie.
- La **contraseña** de la interfaz web del HomePilot, solo si definió una.

## Configuración

1. Abra la pestaña **Configuración** de la integración.
2. Indique la **dirección del HomePilot**, p. ej. `192.168.1.20` (un nombre de
   host o `http://192.168.1.20:80` también funcionan).
3. Indique la **contraseña** solo si la interfaz web del HomePilot la pide.
4. Opcional: cambie el **intervalo de actualización** (30 segundos por
   defecto, 5 segundos como mínimo). Es la frecuencia con la que Gladys lee el
   estado de sus dispositivos.
5. Guarde. El estado en la parte superior de la página pasa a «Conectado» y
   sus dispositivos aparecen en la pestaña **Descubrimiento**: añada los que
   quiera.

El botón **Probar la conexión** comprueba el enlace: indica cuántos
dispositivos y escenas se encontraron, y la versión del firmware.

## Lo que obtiene en Gladys

| Dispositivo HomePilot                             | En Gladys                                                                          |
| ------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Persiana, toldo, estor (RolloTron, motor tubular) | Persiana: abrir / cerrar / parar, posición 0–100 % (100 = abierta)                 |
| Persiana con lamas                                | Igual, más la posición de las lamas                                                |
| Motor de puerta de garaje                         | Persiana (abrir / cerrar / parar, posición si está disponible)                     |
| Actuador de conmutación, enchufe inteligente      | Interruptor encendido/apagado                                                      |
| Regulador, luz                                    | Luz encendida/apagada, brillo, color (luces de color)                              |
| Termostato, cabezal de radiador                   | Consigna (°C), temperatura medida, batería                                         |
| Sensor meteorológico / solar                      | Temperatura, velocidad del viento, luminosidad, altura y dirección del sol, lluvia |
| Contacto de puerta/ventana                        | Sensor de apertura (una ventana abatida cuenta como abierta), batería              |
| Detector de movimiento                            | Sensor de movimiento, batería                                                      |
| Detector de humo                                  | Sensor de humo, batería                                                            |
| Emisor de pared, mando a distancia                | Un botón por tecla, batería baja                                                   |

Cada dispositivo muestra una etiqueta **local** mientras el HomePilot
responde, e **inaccesible** cuando el HomePilot (o el dispositivo, según el
HomePilot) no responde.

## Escenas

### Disparadores

- **Botón de emisor de pared pulsado**: se pulsó una tecla de un emisor de
  pared o de un mando DuoFern. Filtre por emisor y número de botón; la escena
  puede leer `device_name` y `channel`. La pulsación se detecta en la
  siguiente actualización: mantenga un intervalo corto (5–10 s) si lo usa.
  Varias pulsaciones entre dos lecturas cuentan como una.
- **Persiana bloqueada**: una persiana se detuvo ante un obstáculo o su motor
  está bloqueado (solo en los motores que lo indican).
- **Conexión con HomePilot cambiada**: el HomePilot dejó de responder
  (`lost`) o vuelve a responder (`restored`). Útil para recibir una
  notificación.

### Acciones

- **Iniciar una escena HomePilot**: inicia una escena guardada en el
  HomePilot, por su nombre (como en la app) o su número. El botón **Listar las
  escenas** de la pestaña Configuración las muestra. Por defecto, solo se
  pueden iniciar las escenas permitidas para el «inicio manual» en la app
  HomePilot; active **Permitir todas las escenas HomePilot** para iniciar
  también las demás. Salidas: `executed`, `scene_name`.
- **Activar o desactivar una escena HomePilot**: activa o desactiva el disparo
  automático de una escena (p. ej. desactivar «Despertar» en vacaciones).
- **Modo automático de un dispositivo**: activa o desactiva las
  automatizaciones HomePilot de un dispositivo (horarios, sol, anochecer,
  amanecer…). La salida `applied` vale `false` si el dispositivo no tiene modo
  automático.
- **Mover todas las persianas**: abre, cierra o detiene todas las persianas a
  la vez. Las puertas de garaje nunca se mueven con esta acción. Salidas:
  `moved`, `failed`.

## Widget del panel

El widget **HomePilot** indica si el HomePilot responde, el número de
dispositivos, cuántas persianas están abiertas y la versión del firmware. Sus
botones abren o cierran todas las persianas e inician una escena HomePilot
(escriba su nombre o número).

## Solución de problemas

- **«No se puede acceder al HomePilot»**: compruebe la dirección IP, que el
  HomePilot esté encendido y que puede abrir `http://<dirección>` en un
  navegador desde la misma red que Gladys.
- **«El HomePilot rechazó la contraseña»**: vuelva a escribir la contraseña de
  la interfaz web. No es la contraseña de su cuenta Rademacher.
- **«Esta dirección responde, pero no como un HomePilot»**: otro dispositivo
  usa esta dirección; compruébela en su router.
- **Falta un dispositivo**: solo se muestran las familias de dispositivos
  indicadas arriba. Un dispositivo emparejado después del inicio aparece en la
  pestaña Descubrimiento en 10 minutos, o al instante con **Probar la
  conexión**.
- **La posición de una persiana va con retraso**: el HomePilot informa de la
  posición de un motor en movimiento con retraso. Gladys la vuelve a leer 2 y
  10 segundos después de cada orden y luego en cada actualización.
- **Registros**: en Gladys, abra los registros de la integración. Las
  contraseñas nunca se escriben en ellos.
