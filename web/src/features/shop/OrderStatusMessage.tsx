export function OrderStatusMessage({ status }: { status: string }) {
  const messages: Record<string, string> = {
    pending: "Tu pedido está en revisión. Si necesitamos algún dato, nos comunicaremos contigo.",
    confirmed: "Tu pedido fue confirmado. Pronto comenzaremos a prepararlo.",
    preparing: "Estamos preparando tu pedido.",
    shipped: "Tu pedido está en camino.",
    delivered: "Tu pedido fue entregado. Gracias por tu compra.",
    cancelled: "Tu pedido fue cancelado. Si tienes dudas, comunícate con nosotros.",
  };
  return <p>{messages[status] ?? "Estamos actualizando el estado de tu pedido."}</p>;
}
