"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { cancelOrderAction, reportTransferAction } from "./actions";
import styles from "./shop.module.css";

export function UserOrderActions({ orderId, paymentMethod, paymentStatus, status }: { orderId: string; paymentMethod: string; paymentStatus: string; status: string }) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  const keys = ["302 216 4230", "@3022164230", "300 908 5228", "@3009085228", "@NAK019", "@JQM354"];
  const pendingOrder = status === "pending";
  function report() {
    startTransition(async () => {
      const result = await reportTransferAction(orderId);
      setMessage(result);
      if (result.startsWith("Avisamos")) router.refresh();
    });
  }

  function cancel() {
    startTransition(async () => {
      const result = await cancelOrderAction(orderId);
      setMessage(result);
      if (result.startsWith("El pedido se canceló")) router.refresh();
    });
  }

  return <div className={styles.userOrderActions}>
    {pendingOrder && paymentMethod === "breb_transfer" && <>
      <p>Llaves Bre-B disponibles:</p>
      <div className={styles.paymentKeyList}>{keys.map((key) => <div className={styles.paymentKey} key={key}><strong>{key}</strong></div>)}</div>
      <p className={styles.paymentNote}>Verifica que el titular o receptor que muestra tu banco sea Jesús Gámez o Alison Matute.</p>
      {paymentStatus === "pending_verification" ? <p>Pago informado; esperando revisión del administrador.</p> : <button className={styles.primary} type="button" onClick={report} disabled={busy}>{busy ? "Enviando aviso…" : "Ya realicé el pago"}</button>}
    </>}
    {pendingOrder && <button className={styles.cancelOrder} type="button" onClick={cancel} disabled={busy}>Cancelar la compra</button>}
    {message && <p role="status">{message}</p>}
  </div>;
}
