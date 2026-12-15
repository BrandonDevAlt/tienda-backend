/** Bilingual tag names (Spanish - English) used to group endpoints in OpenAPI/Scalar. */
export const API_TAGS = {
  auth: 'Autenticación - Auth',
  platform: 'Plataforma - Platform Admin',
  branches: 'Sedes - Branches',
  profile: 'Perfil - Profile',
  members: 'Equipo y roles - Members',
  suppliers: 'Proveedores - Suppliers',
  materials: 'Materia prima - Raw Materials',
  catalog: 'Catálogo - Catalog',
  inventory: 'Inventario - Inventory',
  customers: 'Clientes - Customers',
  orders: 'Pedidos y ventas - Orders & Sales',
  production: 'Producción - Production',
  deliveries: 'Entregas - Deliveries',
  expenses: 'Gastos - Expenses',
  reports: 'Reportes - Reports',
  health: 'Salud - Health',
} as const;

/** Display order follows the business flow; descriptions are shown by Scalar under each group. */
export const API_TAG_DESCRIPTIONS: { name: string; description: string }[] = [
  {
    name: API_TAGS.auth,
    description:
      'Registro, inicio de sesión (cookie `__Host-sid` o tokens Bearer), verificación de correo, recuperación de contraseña y cambio de negocio. **Empieza aquí:** casi todo el resto de la API requiere una sesión con el correo verificado.',
  },
  {
    name: API_TAGS.platform,
    description:
      'Operaciones de la plataforma, solo para el superadmin: alta de negocios (tenants) con su propietario.',
  },
  {
    name: API_TAGS.profile,
    description:
      'Estado de interfaz del usuario autenticado (progreso de la guía de inicio…), guardado en `users.metadata`. Solo se aceptan las claves declaradas; cada una se valida con su esquema.',
  },
  {
    name: API_TAGS.branches,
    description:
      'Sedes (locales o talleres) de un negocio. El stock, la producción y las entregas se ubican en una sede. **Necesarios:** un negocio con sesión activa (se crea en `POST /auth/sign-up`, que ya crea la primera sede).',
  },
  {
    name: API_TAGS.members,
    description:
      'Personas del negocio y sus roles: `admin`, `sales`, `production`, `delivery` (el propietario siempre tiene acceso total).',
  },
  {
    name: API_TAGS.suppliers,
    description:
      'Proveedores de materia prima. Opcionales, pero permiten asociarlos a cada material.',
  },
  {
    name: API_TAGS.materials,
    description:
      'Materia prima (telas, hilos, cierres): catálogo, stock por sede, movimientos (compras y consumos) y alertas de stock mínimo. Los movimientos no se editan: se revierten.',
  },
  {
    name: API_TAGS.catalog,
    description:
      'Modelos de ropa (productos) y sus variantes (talla + color + SKU + precio). **Orden:** primero el modelo, luego sus variantes.',
  },
  {
    name: API_TAGS.inventory,
    description:
      'Stock de producto terminado por variante y sede, movimientos manuales (reversibles) y alertas de mínimo. El stock nunca queda negativo.',
  },
  {
    name: API_TAGS.customers,
    description:
      'Clientes del negocio. Son opcionales en un pedido (venta de mostrador) pero necesarios para entregas con dirección.',
  },
  {
    name: API_TAGS.orders,
    description:
      'Pedidos y ventas: borrador → confirmado (comprobante interno y descuento de stock) → entregado, con pagos y cambios por talla o color. Los comprobantes **no** tienen validez tributaria.',
  },
  {
    name: API_TAGS.production,
    description:
      'Recetas (materiales por unidad) y órdenes de producción: planificada → en curso (consume materia prima) → completada (ingresa producto terminado, registra defectuosos).',
  },
  {
    name: API_TAGS.deliveries,
    description:
      'Reparto de pedidos confirmados: asignación a un repartidor, salida, y confirmación **solo con recepción registrada**. Un repartidor ve únicamente sus entregas.',
  },
  {
    name: API_TAGS.expenses,
    description:
      'Gastos operativos (alquiler, servicios, sueldos…). No se editan: se anulan. Solo administración.',
  },
  {
    name: API_TAGS.reports,
    description:
      'Reportes de solo lectura: ventas por período, ganancia estimada, stock bajo mínimo y operaciones pendientes.',
  },
  {
    name: API_TAGS.health,
    description:
      'Liveness (`/health`) y readiness (`/health/ready`) de la API. Públicos; no exponen detalles internos.',
  },
];
