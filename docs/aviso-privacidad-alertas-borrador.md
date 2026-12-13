# Aviso de privacidad para alertas por correo (BORRADOR)

> Estado: **borrador sin aprobar** (issues #54 y #61). EL confirmó el 13 dic 2026 que él es el responsable y que el proveedor de correo es Cloudflare. El 13 dic 2026 dio el domicilio y el correo de privacidad, aprobó el umbral de AQI 100, fijó en 10 días el borrado de pendientes y bajas, y fijó la vigencia al 12 dic 2026. Ya no quedan campos por llenar. Falta que alguien con criterio legal lo revise antes de encender el formulario. Este texto no es asesoría legal.
> Versión del consentimiento guardada con cada suscripción: `alertas-v1-borrador`. Cuando se apruebe, cambiar a `alertas-v1` en `src/services/alertSubscriptionService.ts`.

## Responsable
**Elier Loya Mata**, con domicilio para oír y recibir notificaciones en **Ramón Corona 934, Monterrey, Nuevo León, México**, es responsable del tratamiento de los datos que se describen aquí. Contacto para privacidad: **privacidad@elelier.com**.

## Qué datos pedimos
- Correo electrónico.
- Municipio del que quieres recibir alertas.
- Fecha y versión del texto de consentimiento que aceptaste, y las fechas de confirmación y de baja.

No pedimos datos sensibles, nombre, teléfono ni ubicación exacta.

## Para qué los usamos (única finalidad)
Enviarte el correo de confirmación y las alertas cuando la lectura disponible de calidad del aire de tu municipio supere el umbral. No los usamos para publicidad ni los vendemos.

## Con quién los compartimos
- **Cloudflare, Inc.** (Cloudflare Email Sending), que envía los correos por cuenta nuestra (encargado). También aloja el sitio.
- Supabase, donde se aloja la base de datos (encargado).
- Al sistema interno de métricas (Core DB) solo llega un conteo anónimo de suscripciones por municipio, sin el correo.

## Cuánto tiempo los guardamos
- Las solicitudes sin confirmar dejan de ser válidas a los 7 días y se borran a los 10 días.
- Después de una baja, guardamos 10 días el registro de que te diste de baja y luego lo borramos.

## Tus derechos y cómo darte de baja
- **Baja en un clic** desde el enlace que viene en cada correo.
- Para acceder, rectificar, cancelar u oponerte al uso de tus datos (derechos ARCO), o para revocar tu consentimiento, escribe a **privacidad@elelier.com**. Respondemos en un máximo de 20 días hábiles, el plazo que fija la ley.

## Límites del servicio
Las lecturas llegan cada pocas horas y pueden retrasarse. Las alertas son informativas y **no sustituyen** los avisos oficiales ni los servicios de emergencia.

## Cambios a este aviso
Publicaremos cualquier cambio en `/politica-de-privacidad` con su fecha. Vigente desde el **12 de diciembre de 2026**.
