import {
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type {
  Executor,
  NewItem,
  OrdersRepository,
} from './orders.repository.js';
import type { TotalsResult } from './orders.rules.js';

const totalsMessages = {
  discount_exceeds_subtotal: 'El descuento no puede superar el subtotal',
  amount_too_large: 'El monto del pedido supera el máximo permitido',
} as const;

export function unwrapTotals(result: TotalsResult) {
  if (!result.ok) {
    throw new UnprocessableEntityException(totalsMessages[result.error]);
  }

  return result;
}

/** Snapshots price and description of each live variant; unknown ids are a 404. */
export async function buildLines(
  repository: OrdersRepository,
  db: Executor,
  tenantId: string,
  items: { variantId: string; quantity: number }[],
): Promise<NewItem[]> {
  const variants = await repository.variantsByIds(
    db,
    tenantId,
    items.map((item) => item.variantId),
  );

  return items.map((item) => {
    const variant = variants.get(item.variantId);
    if (!variant) {
      throw new NotFoundException('Variante no encontrada');
    }

    return {
      variantId: item.variantId,
      description: variant.description,
      quantity: item.quantity,
      unitPriceCents: variant.priceCents,
    };
  });
}
