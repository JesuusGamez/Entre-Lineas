export function quoteWhatsAppUrl(name: string) {
  return "https://wa.me/573022164230?text=" + encodeURIComponent("Hola, me gustaría cotizar " + name + " en Entre Líneas. ¿Podemos conversar sobre los detalles?");
}

export function deliveryLabel(days: number) {
  return days === 0 ? "Entrega inmediata" : "Entrega en " + days + (days === 1 ? " día hábil" : " días hábiles");
}
