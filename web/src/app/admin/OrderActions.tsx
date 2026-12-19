"use client";

import { useActionState } from "react";
import { reviewOrderAction, updateOrderAction } from "@/features/shop/admin-actions";
import styles from "./products/admin.module.css";

export function OrderReviewForm({ id, paymentMethod, paymentStatus }: { id: string; paymentMethod: string; paymentStatus: string }) {
  const [message, action, pending] = useActionState(reviewOrderAction, "");
  const needsTransferReport = paymentMethod === "breb_transfer" && paymentStatus !== "pending_verification";
  return <form action={action} className={styles.reviewOrder}>
    <input type="hidden" name="id" value={id}/>
    {needsTransferReport ? <p>Esperando que el cliente informe la transferencia.</p> : <>
      <button name="decision" value="approve" type="submit" disabled={pending}>{pending ? "Procesando…" : paymentMethod === "breb_transfer" ? "Aprobar pago" : "Aceptar pedido"}</button>
      <button name="decision" value="reject" type="submit" disabled={pending}>Rechazar compra</button>
    </>}
    {message && <small role="status">{message}</small>}
  </form>;
}

export function OrderStatusForm({ id, status }: { id: string; status: string }) {
  const [message, action, pending] = useActionState(updateOrderAction, "");
  return <form action={action} className={styles.orderStatus}>
    <input type="hidden" name="id" value={id}/>
    <label>Estado<select name="status" defaultValue={status}><option value="confirmed">Confirmado</option><option value="preparing">Preparando</option><option value="shipped">En camino</option><option value="delivered">Entregado</option></select></label>
    <button type="submit" disabled={pending}>{pending ? "Guardando…" : "Actualizar estado"}</button>
    {message && <small role="status">{message}</small>}
  </form>;
}
