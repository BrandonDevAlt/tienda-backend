/**
 * Human documentation of every endpoint, merged into the OpenAPI description by
 * `enrichDocument`. Keys are `METHOD /api/v1/path`. A test fails if a route is missing here.
 */
export interface EndpointDoc {
  /** No session required. */
  public?: boolean;
  /** What the endpoint does and its business rules (Markdown). */
  intro: string;
  /** What must exist first ("Necesarios"). */
  needs: string[];
  /** A request example (Markdown code block content, plus optional notes). */
  example: string;
}

const base = '/api/v1';
const session =
  'Sesión iniciada con el correo verificado (`POST /auth/sign-in` o `POST /auth/token`)';
const tenant = 'Negocio activo (el de tu sesión)';
const branch = 'Sede (`GET /branches`)';
const variant =
  'Variante (`GET /variants`, se crea en `POST /products/{id}/variants`)';
const stockedVariant = `${variant} con stock en la sede (\`POST /inventory/movements\`)`;
const material = 'Material (`GET /materials`)';
const customer = 'Cliente (`GET /customers`), opcional';
const order = 'Pedido (`GET /orders`)';
const delivery = 'Entrega (`GET /deliveries`)';

const common = [session, tenant];

export const ENDPOINT_DOCS: Record<string, EndpointDoc> = {
  // ---------------------------------------------------------------- Auth
  [`POST ${base}/auth/sign-up`]: {
    public: true,
    intro:
      'Registro público: crea el **negocio**, su **primera sede** y deja a la persona como propietaria. Envía un correo para verificar el email; hasta verificarlo no se puede operar.',
    needs: ['Nada: es el primer paso'],
    example:
      'POST /api/v1/auth/sign-up\n{ "email": "maria@ropadeportiva.com", "password": "una-clave-larga-123", "businessName": "Ropa Deportiva Norte", "branchName": "Taller Central" }',
  },
  [`POST ${base}/auth/verify-email`]: {
    public: true,
    intro:
      'Confirma el correo con el token de un solo uso que llegó por email.',
    needs: ['Haberte registrado (`POST /auth/sign-up`) y el token del correo'],
    example: 'POST /api/v1/auth/verify-email\n{ "token": "tok_abc123" }',
  },
  [`POST ${base}/auth/verification`]: {
    intro: 'Reenvía el correo de verificación a la cuenta de la sesión.',
    needs: ['Sesión iniciada (aunque el correo aún no esté verificado)'],
    example: 'POST /api/v1/auth/verification',
  },
  [`POST ${base}/auth/sign-in`]: {
    public: true,
    intro:
      'Inicia sesión y fija la cookie `__Host-sid`. El mensaje de error es el mismo si el correo no existe o la clave es incorrecta. Limitado por intentos.',
    needs: ['Una cuenta (`POST /auth/sign-up` o invitación del superadmin)'],
    example:
      'POST /api/v1/auth/sign-in\n{ "email": "owner@norte.demo", "password": "demo-password-123" }',
  },
  [`POST ${base}/auth/sign-out`]: {
    intro: 'Cierra la sesión actual (borra la cookie).',
    needs: [session],
    example: 'POST /api/v1/auth/sign-out',
  },
  [`POST ${base}/auth/sign-out-everywhere`]: {
    intro:
      'Cierra **todas** las sesiones de la persona (útil si perdió un dispositivo).',
    needs: [session],
    example: 'POST /api/v1/auth/sign-out-everywhere',
  },
  [`GET ${base}/auth/me`]: {
    intro:
      'Devuelve el usuario, sus negocios (`memberships` con roles), y el negocio y sede activos. Úsalo para saber qué `tenantId` tienes y qué puedes hacer.',
    needs: [session],
    example: 'GET /api/v1/auth/me',
  },
  [`POST ${base}/auth/switch-tenant`]: {
    intro:
      'Cambia el negocio (y opcionalmente la sede) activo. Solo entre negocios donde eres miembro; otro responde `404`.',
    needs: [
      session,
      'Pertenecer a más de un negocio (ver `memberships` en `GET /auth/me`)',
    ],
    example:
      'POST /api/v1/auth/switch-tenant\n{ "tenantId": "<id del negocio>" }',
  },
  [`POST ${base}/auth/token`]: {
    public: true,
    intro:
      'Para clientes sin cookies: devuelve `accessToken` (corto) y `refreshToken`. Envía el access token como `Authorization: Bearer …`.',
    needs: ['Una cuenta con el correo verificado'],
    example:
      'POST /api/v1/auth/token\n{ "email": "owner@norte.demo", "password": "demo-password-123" }',
  },
  [`POST ${base}/auth/token/refresh`]: {
    public: true,
    intro:
      'Rota el refresh token (el anterior deja de servir) y entrega un nuevo par. Con `tenantId` cambia el negocio activo.',
    needs: ['Un `refreshToken` vigente (`POST /auth/token`)'],
    example:
      'POST /api/v1/auth/token/refresh\n{ "refreshToken": "<refresh token>" }',
  },
  [`POST ${base}/auth/token/revoke`]: {
    public: true,
    intro:
      'Invalida un refresh token (cierre de sesión para clientes con tokens).',
    needs: ['El `refreshToken` a invalidar'],
    example:
      'POST /api/v1/auth/token/revoke\n{ "refreshToken": "<refresh token>" }',
  },
  [`POST ${base}/auth/password/forgot`]: {
    public: true,
    intro:
      'Envía un enlace de recuperación. Responde igual exista o no la cuenta, para no revelar quién está registrado.',
    needs: ['Nada'],
    example:
      'POST /api/v1/auth/password/forgot\n{ "email": "maria@ropadeportiva.com" }',
  },
  [`POST ${base}/auth/password/reset`]: {
    public: true,
    intro:
      'Define una contraseña nueva con el token de un solo uso del correo y cierra las sesiones abiertas.',
    needs: ['El token recibido tras `POST /auth/password/forgot`'],
    example:
      'POST /api/v1/auth/password/reset\n{ "token": "tok_abc123", "password": "otra-clave-larga-456" }',
  },
  [`POST ${base}/auth/password/change`]: {
    intro:
      'Cambia tu contraseña indicando la actual. Úsalo al entrar por primera vez con la contraseña temporal que te dio el administrador.',
    needs: [session, 'La contraseña actual'],
    example:
      'POST /api/v1/auth/password/change\n{ "currentPassword": "la-clave-temporal", "newPassword": "una-clave-larga-123" }',
  },
  // ------------------------------------------------------------ Platform
  [`POST ${base}/admin/tenants`]: {
    intro:
      'Solo superadmin. Crea un negocio con su primera sede y su propietario, que recibe un enlace para fijar su contraseña.',
    needs: [
      'Sesión de **superadmin** de la plataforma (`superadmin@tienda.demo` en el seed)',
    ],
    example:
      'POST /api/v1/admin/tenants\n{ "businessName": "Confecciones Sur", "branchName": "Taller Sur", "ownerEmail": "dueno@confecciones-sur.com" }',
  },
  // ------------------------------------------------------------ Branches
  [`GET ${base}/branches`]: {
    intro: 'Lista las sedes del negocio activo (paginado).',
    needs: common,
    example: 'GET /api/v1/branches?page=1&pageSize=20',
  },
  [`POST ${base}/branches`]: {
    intro: 'Crea una sede. El `code` es único dentro del negocio.',
    needs: [...common, 'Rol propietario o `admin`'],
    example:
      'POST /api/v1/branches\n{ "name": "Sede Centro", "code": "centro", "address": "Av. Central 100" }',
  },
  [`PATCH ${base}/branches/{id}`]: {
    intro: 'Cambia nombre o dirección de una sede (el código no cambia).',
    needs: [
      ...common,
      'Rol propietario o `admin`',
      'Sede existente (`GET /branches`)',
    ],
    example: 'PATCH /api/v1/branches/{id}\n{ "name": "Sede Centro 2" }',
  },
  [`DELETE ${base}/branches/{id}`]: {
    intro:
      'Desactiva la sede (no se borra: conserva su historial). El negocio debe conservar al menos una sede activa.',
    needs: [
      ...common,
      'Rol propietario o `admin`',
      'Sede existente (`GET /branches`)',
    ],
    example: 'DELETE /api/v1/branches/{id}',
  },
  // ------------------------------------------------------------- Members
  [`GET ${base}/members`]: {
    intro: 'Lista las personas del negocio con sus roles (paginado).',
    needs: [...common, 'Rol propietario o `admin`'],
    example: 'GET /api/v1/members',
  },
  [`POST ${base}/members`]: {
    intro:
      'Agrega una persona al negocio sin enviar correo. Si el correo no tiene cuenta, se crea con una contraseña temporal que **solo aparece en esta respuesta** (`temporaryPassword`): entrégala en persona. Si ya tiene cuenta, solo se le suma el negocio y conserva su contraseña.',
    needs: [...common, 'Rol propietario o `admin`'],
    example:
      'POST /api/v1/members\n{ "email": "rosa@norte.demo", "roles": ["sales"] }',
  },
  [`PUT ${base}/members/{id}/roles`]: {
    intro:
      'Reemplaza los roles de un miembro. No aplica al propietario. Una lista vacía deja a la persona sin acceso a datos del negocio.',
    needs: [
      ...common,
      'Rol propietario o `admin`',
      'Miembro existente (`GET /members`, usa su `membershipId`)',
    ],
    example:
      'PUT /api/v1/members/{id}/roles\n{ "roles": ["sales", "delivery"] }',
  },
  [`POST ${base}/members/{id}/reset-password`]: {
    intro:
      'Genera una contraseña temporal nueva para quien olvidó la suya y cierra sus sesiones abiertas. La contraseña se devuelve una sola vez. No funciona con el propietario, con uno mismo ni con cuentas que también pertenecen a otros negocios (esas usan "Olvidé mi contraseña").',
    needs: [
      ...common,
      'Rol propietario o `admin`',
      'Miembro existente (`GET /members`, usa su `membershipId`)',
    ],
    example: 'POST /api/v1/members/{id}/reset-password',
  },
  [`DELETE ${base}/members/{id}`]: {
    intro:
      'Quita a una persona del negocio. Pierde el acceso de inmediato; la cuenta y los registros históricos se conservan. No aplica al propietario ni a uno mismo.',
    needs: [
      ...common,
      'Rol propietario o `admin`',
      'Miembro existente (`GET /members`, usa su `membershipId`)',
    ],
    example: 'DELETE /api/v1/members/{id}',
  },
  // ----------------------------------------------------------- User metadata
  [`GET ${base}/me/metadata`]: {
    intro:
      'Devuelve el estado de interfaz del usuario autenticado (por ejemplo, el avance de la guía de inicio). Es del usuario, no del negocio.',
    needs: [session],
    example: 'GET /api/v1/me/metadata',
  },
  [`PATCH ${base}/me/metadata`]: {
    intro:
      'Guarda una clave de la metadata del usuario y reemplaza solo el valor de esa clave. Solo se aceptan las claves declaradas (`onboarding`); cualquier otra devuelve 400.',
    needs: [session],
    example:
      'PATCH /api/v1/me/metadata\n{ "key": "onboarding", "value": { "<tenantId>": { "dismissed": true, "manualDone": ["recipes"] } } }',
  },
  // ----------------------------------------------------------- Suppliers
  [`GET ${base}/suppliers`]: {
    intro: 'Lista proveedores; `q` busca por nombre, contacto o correo.',
    needs: [...common, 'Rol `admin` o `production`'],
    example: 'GET /api/v1/suppliers?q=textiles',
  },
  [`POST ${base}/suppliers`]: {
    intro: 'Registra un proveedor de materia prima.',
    needs: [...common, 'Rol `admin` o `production`'],
    example:
      'POST /api/v1/suppliers\n{ "name": "Textiles del Valle", "contactName": "Marta Ríos", "phone": "+1 555 0101" }',
  },
  [`GET ${base}/suppliers/{id}`]: {
    intro: 'Detalle de un proveedor.',
    needs: [...common, 'Proveedor existente (`GET /suppliers`)'],
    example: 'GET /api/v1/suppliers/{id}',
  },
  [`PATCH ${base}/suppliers/{id}`]: {
    intro: 'Cambios parciales; `null` borra un dato opcional.',
    needs: [...common, 'Proveedor existente (`GET /suppliers`)'],
    example: 'PATCH /api/v1/suppliers/{id}\n{ "phone": "+1 555 0199" }',
  },
  [`DELETE ${base}/suppliers/{id}`]: {
    intro:
      'Baja lógica: deja de listarse pero los materiales que lo usan conservan su historial.',
    needs: [...common, 'Proveedor existente (`GET /suppliers`)'],
    example: 'DELETE /api/v1/suppliers/{id}',
  },
  // ----------------------------------------------------------- Materials
  [`GET ${base}/materials`]: {
    intro: 'Lista materiales con su stock total sumando las sedes.',
    needs: [...common, 'Rol `admin` o `production`'],
    example: 'GET /api/v1/materials?q=tela',
  },
  [`POST ${base}/materials`]: {
    intro:
      'Crea un material. El costo por unidad alimenta el costo de producción.',
    needs: [
      ...common,
      'Rol `admin` o `production`',
      'Proveedor opcional (`GET /suppliers`)',
    ],
    example:
      'POST /api/v1/materials\n{ "code": "TELA-DRY", "name": "Tela dry-fit", "unit": "meter", "unitCostCents": 450, "minStock": 50 }',
  },
  [`GET ${base}/materials/alerts`]: {
    intro: 'Materiales agotados (`out`) o en/bajo su mínimo (`low`), por sede.',
    needs: [...common, 'Materiales con `minStock` definido'],
    example: 'GET /api/v1/materials/alerts',
  },
  [`GET ${base}/materials/{id}`]: {
    intro: 'Detalle de un material con su stock por sede.',
    needs: [...common, 'Material existente (`GET /materials`)'],
    example: 'GET /api/v1/materials/{id}',
  },
  [`PATCH ${base}/materials/{id}`]: {
    intro: 'Cambios parciales; el `code` no se puede cambiar.',
    needs: [...common, 'Material existente (`GET /materials`)'],
    example: 'PATCH /api/v1/materials/{id}\n{ "unitCostCents": 480 }',
  },
  [`DELETE ${base}/materials/{id}`]: {
    intro: 'Baja lógica del material.',
    needs: [...common, 'Material existente (`GET /materials`)'],
    example: 'DELETE /api/v1/materials/{id}',
  },
  [`GET ${base}/material-movements`]: {
    intro:
      'Historial de entradas y salidas de materia prima, más reciente primero.',
    needs: [...common, 'Rol `admin` o `production`'],
    example: 'GET /api/v1/material-movements?materialId={id}&direction=in',
  },
  [`POST ${base}/material-movements`]: {
    intro:
      'Registra una entrada (`in`: compra, ajuste) o salida (`out`: consumo, ajuste). El stock no puede quedar negativo (`409`). Los movimientos no se editan: se revierten.',
    needs: [...common, material, branch],
    example:
      'POST /api/v1/material-movements\n{ "materialId": "<id>", "branchId": "<id>", "direction": "in", "quantity": 100, "reason": "purchase", "reference": "FAC-0012" }',
  },
  [`POST ${base}/material-movements/{id}/reverse`]: {
    intro:
      'Compensa un movimiento con otro inverso. Solo una vez por movimiento; no se revierte una reversa.',
    needs: [...common, 'Movimiento existente (`GET /material-movements`)'],
    example:
      'POST /api/v1/material-movements/{id}/reverse\n{ "note": "Carga duplicada" }',
  },
  // ------------------------------------------------------------- Catalog
  [`GET ${base}/products`]: {
    intro: 'Lista los modelos del catálogo.',
    needs: common,
    example: 'GET /api/v1/products?category=Camisetas',
  },
  [`POST ${base}/products`]: {
    intro:
      'Crea un modelo. Después agrégale variantes con `POST /products/{id}/variants`.',
    needs: [...common, 'Rol `admin`'],
    example:
      'POST /api/v1/products\n{ "name": "Camiseta deportiva", "category": "Camisetas" }',
  },
  [`GET ${base}/products/{id}`]: {
    intro: 'Detalle de un modelo con sus variantes.',
    needs: [...common, 'Modelo existente (`GET /products`)'],
    example: 'GET /api/v1/products/{id}',
  },
  [`PATCH ${base}/products/{id}`]: {
    intro: 'Cambios parciales de un modelo.',
    needs: [...common, 'Rol `admin`', 'Modelo existente (`GET /products`)'],
    example: 'PATCH /api/v1/products/{id}\n{ "category": "Running" }',
  },
  [`DELETE ${base}/products/{id}`]: {
    intro: 'Baja lógica del modelo **y** de todas sus variantes.',
    needs: [...common, 'Rol `admin`', 'Modelo existente (`GET /products`)'],
    example: 'DELETE /api/v1/products/{id}',
  },
  [`POST ${base}/products/{id}/variants`]: {
    intro:
      'Agrega una variante (talla + color + SKU + precio). El SKU es único dentro del negocio.',
    needs: [...common, 'Rol `admin`', 'Modelo existente (`POST /products`)'],
    example:
      'POST /api/v1/products/{id}/variants\n{ "sku": "CAM-M-AZU", "size": "M", "color": "azul", "priceCents": 2500, "minStock": 5 }',
  },
  [`GET ${base}/variants`]: {
    intro:
      'Catálogo de variantes; filtra por modelo, talla o color. Aquí obtienes los `variantId` para pedidos, producción e inventario.',
    needs: common,
    example: 'GET /api/v1/variants?size=M&color=azul',
  },
  [`GET ${base}/variants/{id}`]: {
    intro: 'Detalle de una variante.',
    needs: [...common, 'Variante existente (`GET /variants`)'],
    example: 'GET /api/v1/variants/{id}',
  },
  [`PATCH ${base}/variants/{id}`]: {
    intro:
      'Cambios parciales (precio, costo, mínimo, talla, color). El SKU no cambia. Un cambio de precio no altera pedidos ya creados.',
    needs: [...common, 'Rol `admin`', 'Variante existente (`GET /variants`)'],
    example: 'PATCH /api/v1/variants/{id}\n{ "priceCents": 2700 }',
  },
  [`DELETE ${base}/variants/{id}`]: {
    intro: 'Baja lógica de la variante.',
    needs: [...common, 'Rol `admin`', 'Variante existente (`GET /variants`)'],
    example: 'DELETE /api/v1/variants/{id}',
  },
  // ----------------------------------------------------------- Inventory
  [`GET ${base}/inventory/stock`]: {
    intro:
      'Stock de producto terminado por variante y sede; una variante sin stock aparece con cantidad 0.',
    needs: [...common, 'Variantes creadas (`POST /products/{id}/variants`)'],
    example: 'GET /api/v1/inventory/stock?lowStock=true',
  },
  [`GET ${base}/inventory/alerts`]: {
    intro: 'Variantes agotadas (`out`) o en/bajo su mínimo (`low`), por sede.',
    needs: [...common, 'Variantes con `minStock` definido'],
    example: 'GET /api/v1/inventory/alerts?branchId={id}',
  },
  [`GET ${base}/inventory/movements`]: {
    intro:
      'Historial de movimientos de producto terminado, más reciente primero.',
    needs: common,
    example: 'GET /api/v1/inventory/movements?variantId={id}',
  },
  [`POST ${base}/inventory/movements`]: {
    intro:
      'Registra una entrada, salida o ajuste. El stock no puede quedar negativo (`409`). Las ventas y la producción generan sus propios movimientos automáticamente.',
    needs: [...common, variant, branch],
    example:
      'POST /api/v1/inventory/movements\n{ "variantId": "<id>", "branchId": "<id>", "direction": "in", "quantity": 10, "reason": "production" }',
  },
  [`POST ${base}/inventory/movements/{id}/reverse`]: {
    intro:
      'Compensa un movimiento con otro inverso (no se edita ni se borra). Solo una vez por movimiento.',
    needs: [...common, 'Movimiento existente (`GET /inventory/movements`)'],
    example:
      'POST /api/v1/inventory/movements/{id}/reverse\n{ "note": "Conteo erróneo" }',
  },
  // ----------------------------------------------------------- Customers
  [`GET ${base}/customers`]: {
    intro: 'Lista clientes; `q` busca por nombre, correo o documento.',
    needs: [...common, 'Rol `admin`, `sales` o `delivery`'],
    example: 'GET /api/v1/customers?q=ana',
  },
  [`POST ${base}/customers`]: {
    intro:
      'Registra un cliente. Solo el nombre es obligatorio; su dirección se usa por defecto en las entregas.',
    needs: [...common, 'Rol `admin` o `sales`'],
    example:
      'POST /api/v1/customers\n{ "name": "Ana Pérez", "phone": "+1 555 0201", "address": "Av. Central 100" }',
  },
  [`GET ${base}/customers/{id}`]: {
    intro: 'Detalle de un cliente.',
    needs: [...common, 'Cliente existente (`GET /customers`)'],
    example: 'GET /api/v1/customers/{id}',
  },
  [`PATCH ${base}/customers/{id}`]: {
    intro: 'Cambios parciales; `null` borra un dato opcional.',
    needs: [
      ...common,
      'Rol `admin` o `sales`',
      'Cliente existente (`GET /customers`)',
    ],
    example: 'PATCH /api/v1/customers/{id}\n{ "phone": "+1 555 0299" }',
  },
  [`DELETE ${base}/customers/{id}`]: {
    intro: 'Baja lógica: los pedidos anteriores conservan al cliente.',
    needs: [
      ...common,
      'Rol `admin` o `sales`',
      'Cliente existente (`GET /customers`)',
    ],
    example: 'DELETE /api/v1/customers/{id}',
  },
  // -------------------------------------------------------------- Orders
  [`GET ${base}/orders`]: {
    intro:
      'Lista pedidos con estado de pago y saldo; filtra por estado, cliente, sede o estado de pago.',
    needs: [...common, 'Rol `admin`, `sales` o `delivery`'],
    example: 'GET /api/v1/orders?status=confirmed&paymentStatus=partial',
  },
  [`POST ${base}/orders`]: {
    intro:
      'Crea un pedido en **borrador**: calcula subtotal y total (descuento ≤ subtotal) y guarda el precio actual de cada variante. No toca el stock hasta confirmar. Cabecera opcional `Idempotency-Key` para reintentar sin duplicar.',
    needs: [...common, 'Rol `admin` o `sales`', branch, variant, customer],
    example:
      'POST /api/v1/orders\nIdempotency-Key: 2f9c1b7e-pedido-001\n{ "branchId": "<id>", "customerId": "<id>", "discountCents": 200, "items": [{ "variantId": "<id>", "quantity": 2 }] }',
  },
  [`GET ${base}/orders/{id}`]: {
    intro: 'Detalle: ítems, pagos, cambios, saldo y estado de pago.',
    needs: [...common, order],
    example: 'GET /api/v1/orders/{id}',
  },
  [`PATCH ${base}/orders/{id}`]: {
    intro:
      'Edita un **borrador** (`409` si ya está confirmado). Si envías `items` reemplazan a todos y se recalculan los totales.',
    needs: [
      ...common,
      'Rol `admin` o `sales`',
      'Pedido en borrador (`POST /orders`)',
    ],
    example: 'PATCH /api/v1/orders/{id}\n{ "discountCents": 300 }',
  },
  [`POST ${base}/orders/{id}/confirm`]: {
    intro:
      'Confirma el borrador: asigna el **número de comprobante** (correlativo, sin huecos) y descuenta el stock de la sede. Si falta stock responde `409` indicando el producto y no cambia nada.',
    needs: [
      ...common,
      'Rol `admin` o `sales`',
      'Pedido en borrador',
      stockedVariant,
    ],
    example: 'POST /api/v1/orders/{id}/confirm',
  },
  [`POST ${base}/orders/{id}/payments`]: {
    intro:
      'Registra un pago (total o parcial). No puede superar el saldo (`409`). Los pagos no se editan ni se borran.',
    needs: [
      ...common,
      'Rol `admin` o `sales`',
      'Pedido **confirmado** o entregado (`POST /orders/{id}/confirm`)',
    ],
    example:
      'POST /api/v1/orders/{id}/payments\n{ "amountCents": 2500, "method": "cash", "reference": "CAJA-001" }',
  },
  [`GET ${base}/orders/{id}/receipt`]: {
    intro:
      'Comprobante interno del pedido, con la leyenda «Comprobante interno sin validez tributaria».',
    needs: [
      ...common,
      'Pedido confirmado o entregado (`POST /orders/{id}/confirm`)',
    ],
    example: 'GET /api/v1/orders/{id}/receipt',
  },
  [`POST ${base}/orders/{id}/exchanges`]: {
    intro:
      'Cambio por talla o color a otra variante **del mismo modelo y mismo precio**: repone la devuelta y descuenta la nueva (`409` si no hay stock). No hay devolución de dinero.',
    needs: [
      ...common,
      'Rol `admin` o `sales`',
      'Pedido confirmado o entregado',
      'Variante de reemplazo con stock',
    ],
    example:
      'POST /api/v1/orders/{id}/exchanges\n{ "orderItemId": "<id del ítem>", "newVariantId": "<id>", "quantity": 1, "note": "Talla chica" }',
  },
  [`POST ${base}/orders/{id}/cancel`]: {
    intro:
      'Cancela un borrador o un pedido confirmado **sin pagos** (devuelve el stock). Con pagos responde `409`.',
    needs: [
      ...common,
      'Rol `admin` o `sales`',
      'Pedido en borrador o confirmado',
    ],
    example: 'POST /api/v1/orders/{id}/cancel',
  },
  [`POST ${base}/orders/{id}/deliver`]: {
    intro:
      'Entrega directa (venta de mostrador) de un pedido confirmado y **pagado por completo**. Para reparto usa `/deliveries`.',
    needs: [
      ...common,
      'Pedido confirmado y pagado (`POST /orders/{id}/payments`)',
    ],
    example: 'POST /api/v1/orders/{id}/deliver',
  },
  [`POST ${base}/orders/{id}/deliver-authorized`]: {
    intro:
      'Entrega con saldo pendiente. Solo administración; queda registrado quién autorizó.',
    needs: [...common, 'Rol propietario o `admin`', 'Pedido confirmado'],
    example: 'POST /api/v1/orders/{id}/deliver-authorized',
  },
  // ---------------------------------------------------------- Production
  [`GET ${base}/recipes`]: {
    intro:
      'Lista las variantes que ya tienen receta, con producto, talle, color y materiales por unidad. Admite `search` por producto, SKU, talle o color.',
    needs: [...common],
    example: 'GET /api/v1/recipes?search=camiseta&page=1',
  },
  [`GET ${base}/recipes/{variantId}`]: {
    intro: 'Receta (BOM) de una variante: cuánto material lleva cada unidad.',
    needs: [...common, variant],
    example: 'GET /api/v1/recipes/{variantId}',
  },
  [`PUT ${base}/recipes/{variantId}`]: {
    intro:
      'Reemplaza la receta completa; una lista vacía la borra. Una variante sin receta no consume materia prima al producir.',
    needs: [...common, 'Rol `admin` o `production`', variant, material],
    example:
      'PUT /api/v1/recipes/{variantId}\n{ "lines": [{ "materialId": "<id>", "quantityPerUnit": 1.25 }] }',
  },
  [`GET ${base}/production-orders`]: {
    intro: 'Lista órdenes de producción por estado y sede.',
    needs: [...common, 'Rol `admin`, `production` o `sales`'],
    example: 'GET /api/v1/production-orders?status=in_progress',
  },
  [`POST ${base}/production-orders`]: {
    intro: 'Planifica una orden (queda `planned`); no consume nada todavía.',
    needs: [...common, 'Rol `admin` o `production`', branch, variant],
    example:
      'POST /api/v1/production-orders\n{ "branchId": "<id>", "items": [{ "variantId": "<id>", "quantity": 10 }] }',
  },
  [`GET ${base}/production-orders/{id}`]: {
    intro:
      'Detalle: líneas (planificado, producido, defectuoso), materiales consumidos y su costo.',
    needs: [...common, 'Orden existente (`GET /production-orders`)'],
    example: 'GET /api/v1/production-orders/{id}',
  },
  [`PATCH ${base}/production-orders/{id}`]: {
    intro:
      'Edita una orden **planificada**; si envías `items` reemplazan a todos.',
    needs: [...common, 'Rol `admin` o `production`', 'Orden planificada'],
    example:
      'PATCH /api/v1/production-orders/{id}\n{ "notes": "Lote ajustado" }',
  },
  [`POST ${base}/production-orders/{id}/start`]: {
    intro:
      'Inicia la confección: consume la materia prima de las recetas (suma por material) y congela su costo. Si algún material no alcanza responde `409` con su nombre y no cambia nada.',
    needs: [
      ...common,
      'Rol `admin` o `production`',
      'Orden planificada',
      'Recetas de las variantes (`PUT /recipes/{variantId}`)',
      'Stock de materiales en la sede (`POST /material-movements`)',
    ],
    example: 'POST /api/v1/production-orders/{id}/start',
  },
  [`POST ${base}/production-orders/{id}/complete`]: {
    intro:
      'Cierra la orden: informa **todas** las líneas. Lo producido entra al stock de la sede; lo defectuoso se registra pero no entra. Producido + defectuoso no supera lo planificado (`422`).',
    needs: [
      ...common,
      'Rol `admin` o `production`',
      'Orden en curso (`POST /production-orders/{id}/start`)',
    ],
    example:
      'POST /api/v1/production-orders/{id}/complete\n{ "items": [{ "itemId": "<id de la línea>", "produced": 9, "defective": 1 }] }',
  },
  [`POST ${base}/production-orders/{id}/cancel`]: {
    intro:
      'Cancela una orden planificada o en curso; si estaba en curso, devuelve el material consumido.',
    needs: [
      ...common,
      'Rol `admin` o `production`',
      'Orden planificada o en curso',
    ],
    example: 'POST /api/v1/production-orders/{id}/cancel',
  },
  // ---------------------------------------------------------- Deliveries
  [`GET ${base}/deliveries`]: {
    intro:
      'Lista entregas. Quien solo tiene rol `delivery` ve únicamente las asignadas a su usuario.',
    needs: [...common, 'Rol `admin`, `sales` o `delivery`'],
    example: 'GET /api/v1/deliveries?status=in_transit',
  },
  [`GET ${base}/deliveries/couriers`]: {
    intro:
      'Repartidores activos (miembros con rol `delivery`) a los que se puede asignar una entrega.',
    needs: [
      ...common,
      'Rol `admin` o `sales`',
      'Miembros con rol `delivery` (`PUT /members/{id}/roles`)',
    ],
    example: 'GET /api/v1/deliveries/couriers',
  },
  [`POST ${base}/deliveries`]: {
    intro:
      'Registra la entrega de un pedido **confirmado** (una entrega viva por pedido). Con `courierId` queda asignada; sin él, pendiente. La dirección por defecto es la del cliente.',
    needs: [
      ...common,
      'Rol `admin` o `sales`',
      'Pedido confirmado (`POST /orders/{id}/confirm`)',
      'Repartidor opcional (`GET /deliveries/couriers`)',
    ],
    example:
      'POST /api/v1/deliveries\n{ "orderId": "<id>", "courierId": "<id>", "route": "Ruta Norte", "scheduledFor": "2026-12-20T15:00:00.000Z" }',
  },
  [`GET ${base}/deliveries/{id}`]: {
    intro: 'Detalle de una entrega (cliente, pedido, repartidor, recepción).',
    needs: [...common, delivery],
    example: 'GET /api/v1/deliveries/{id}',
  },
  [`PATCH ${base}/deliveries/{id}`]: {
    intro:
      'Asigna o cambia repartidor, ruta, dirección o fecha. Solo entregas pendientes o asignadas.',
    needs: [...common, 'Rol `admin` o `sales`', 'Entrega pendiente o asignada'],
    example: 'PATCH /api/v1/deliveries/{id}\n{ "courierId": "<id>" }',
  },
  [`POST ${base}/deliveries/{id}/dispatch`]: {
    intro:
      'Sale a reparto: requiere repartidor asignado y el pedido **pagado por completo** (`409` si hay saldo).',
    needs: [
      ...common,
      'Entrega asignada a un repartidor',
      'Pedido pagado (`POST /orders/{id}/payments`)',
    ],
    example: 'POST /api/v1/deliveries/{id}/dispatch',
  },
  [`POST ${base}/deliveries/{id}/dispatch-authorized`]: {
    intro:
      'Sale a reparto con saldo pendiente. Solo administración; queda registrado quién autorizó.',
    needs: [
      ...common,
      'Rol propietario o `admin`',
      'Entrega asignada a un repartidor',
    ],
    example: 'POST /api/v1/deliveries/{id}/dispatch-authorized',
  },
  [`POST ${base}/deliveries/{id}/confirm`]: {
    intro:
      'Confirma la **recepción** (quién recibió): solo así la entrega y el pedido quedan `delivered`. Antes de salir a reparto responde `409`.',
    needs: [...common, 'Entrega en camino (`POST /deliveries/{id}/dispatch`)'],
    example:
      'POST /api/v1/deliveries/{id}/confirm\n{ "receivedBy": "Ana Pérez", "note": "Entregado en portería" }',
  },
  [`POST ${base}/deliveries/{id}/fail`]: {
    intro:
      'Marca una entrega en camino como fallida. El pedido sigue confirmado y se puede crear otra entrega.',
    needs: [...common, 'Entrega en camino'],
    example:
      'POST /api/v1/deliveries/{id}/fail\n{ "reason": "Cliente ausente" }',
  },
  [`POST ${base}/deliveries/{id}/cancel`]: {
    intro: 'Cancela una entrega pendiente o asignada.',
    needs: [...common, 'Rol `admin` o `sales`', 'Entrega pendiente o asignada'],
    example: 'POST /api/v1/deliveries/{id}/cancel',
  },
  // ------------------------------------------------------------ Expenses
  [`GET ${base}/expenses`]: {
    intro: 'Lista gastos; los anulados se ocultan salvo `includeVoided=true`.',
    needs: [...common, 'Rol propietario o `admin`'],
    example: 'GET /api/v1/expenses?from=2026-12-01&to=2026-12-31&category=rent',
  },
  [`POST ${base}/expenses`]: {
    intro:
      'Registra un gasto operativo. No se edita ni se borra: si hay un error se anula. Cuenta en la ganancia estimada.',
    needs: [
      ...common,
      'Rol propietario o `admin`',
      'Sede opcional (`GET /branches`)',
    ],
    example:
      'POST /api/v1/expenses\n{ "category": "rent", "description": "Alquiler del taller", "amountCents": 80000 }',
  },
  [`GET ${base}/expenses/{id}`]: {
    intro: 'Detalle de un gasto.',
    needs: [...common, 'Gasto existente (`GET /expenses`)'],
    example: 'GET /api/v1/expenses/{id}',
  },
  [`POST ${base}/expenses/{id}/void`]: {
    intro:
      'Anula un gasto registrado por error: deja de contar en los reportes. Solo una vez (`409`).',
    needs: [
      ...common,
      'Rol propietario o `admin`',
      'Gasto existente (`GET /expenses`)',
    ],
    example: 'POST /api/v1/expenses/{id}/void',
  },
  // ------------------------------------------------------------- Reports
  [`GET ${base}/reports/sales`]: {
    intro:
      'Ventas confirmadas y entregadas del período (por fecha de confirmación): pedidos, subtotal, descuentos, total, cobrado, serie por día o mes y los 5 productos más vendidos.',
    needs: [
      ...common,
      'Rol `admin` o `sales`',
      'Pedidos confirmados (`POST /orders/{id}/confirm`)',
    ],
    example:
      'GET /api/v1/reports/sales?from=2026-12-01&to=2026-12-31&groupBy=day',
  },
  [`GET ${base}/reports/profit`]: {
    intro:
      'Ganancia estimada = **pagos cobrados − gastos − materia prima consumida** por la producción, en el período.',
    needs: [
      ...common,
      'Rol propietario o `admin`',
      'Pagos (`POST /orders/{id}/payments`), gastos (`POST /expenses`) y producción iniciada',
    ],
    example: 'GET /api/v1/reports/profit?from=2026-12-01&to=2026-12-31',
  },
  [`GET ${base}/reports/inventory`]: {
    intro:
      'Unidades en stock y cuántos productos y materiales están bajo mínimo o agotados.',
    needs: [...common, 'Rol `admin`, `sales` o `production`'],
    example: 'GET /api/v1/reports/inventory',
  },
  [`GET ${base}/reports/operations`]: {
    intro:
      'Pedidos por estado, saldos pendientes de cobro, entregas y producción por estado.',
    needs: [...common, 'Rol `admin`, `sales` o `production`'],
    example: 'GET /api/v1/reports/operations?branchId={id}',
  },
  // -------------------------------------------------------------- Health
  [`GET ${base}/health`]: {
    public: true,
    intro:
      '**Liveness:** confirma que el proceso responde. No consulta la base de datos, así que un reinicio no lo arregla.',
    needs: ['Nada'],
    example: 'GET /api/v1/health',
  },
  [`GET ${base}/health/ready`]: {
    public: true,
    intro:
      '**Readiness:** confirma que la API puede atender tráfico (la base de datos responde). Devuelve `503` si una dependencia falla; solo informa arriba/abajo, sin detalles internos.',
    needs: ['Nada'],
    example: 'GET /api/v1/health/ready',
  },
};
