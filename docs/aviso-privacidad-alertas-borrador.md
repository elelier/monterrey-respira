# Aviso de privacidad para alertas por correo (BORRADOR)

> Estado: **borrador sin aprobar** (issues #54 y #61). No publicar hasta que EL llene los campos `[[...]]` y alguien con criterio legal lo revise. Este texto no es asesoría legal.
> Versión del consentimiento guardada con cada suscripción: `alertas-v1-borrador`. Cuando se apruebe, cambiar a `alertas-v1` en `src/services/alertSubscriptionService.ts`.

## Responsable
**[[NOMBRE DEL RESPONSABLE]]**, con domicilio en **[[DOMICILIO O CIUDAD]]**, es responsable del tratamiento de los datos que se describen aquí. Contacto para privacidad: **[[CORREO DE PRIVACIDAD, p. ej. privacidad@elelier.com o mtyrespira@elelier.com]]**.

## Qué datos pedimos
- Correo electrónico.
- Municipio del que quieres recibir alertas.
- Fecha y versión del texto de consentimiento que aceptaste, y las fechas de confirmación y de baja.

No pedimos datos sensibles, nombre, teléfono ni ubicación exacta.

## Para qué los usamos (única finalidad)
Enviarte el correo de confirmación y las alertas cuando la lectura disponible de calidad del aire de tu municipio supere el umbral. No los usamos para publicidad ni los vendemos.

## Con quién los compartimos
- **[[PROVEEDOR DE CORREO, p. ej. Resend]]**, que envía los correos por cuenta nuestra (encargado).
- Supabase, donde se aloja la base de datos (encargado).
- Al sistema interno de métricas (Core DB) solo llega un conteo anónimo de suscripciones por municipio, sin el correo.

## Cuánto tiempo los guardamos
- Las solicitudes sin confirmar dejan de ser válidas a los 7 días. **[[¿Borrarlas a los N días?]]**
- Después de una baja, guardamos **[[N]]** días el registro de que te diste de baja y luego lo borramos.

## Tus derechos y cómo darte de baja
- **Baja en un clic** desde el enlace que viene en cada correo.
- Para acceder, rectificar, cancelar u oponerte al uso de tus datos (derechos ARCO), o para revocar tu consentimiento, escribe a **[[CORREO DE PRIVACIDAD]]**. Respondemos en un máximo de **[[N]]** días hábiles.

## Límites del servicio
Las lecturas llegan cada pocas horas y pueden retrasarse. Las alertas son informativas y **no sustituyen** los avisos oficiales ni los servicios de emergencia.

## Cambios a este aviso
Publicaremos cualquier cambio en `/politica-de-privacidad` con su fecha. Vigente desde **[[FECHA]]**.
