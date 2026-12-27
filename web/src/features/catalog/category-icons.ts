export const categoryIconOptions = [
  ["diamond", "Diamante"], ["shirt", "Camisa"], ["gift", "Regalo"],
  ["balloons", "Globos"], ["book", "Libro"], ["craft", "Pincel"],
  ["food", "Comida y pasabocas"], ["coffee", "Café"], ["cake", "Pastel"],
  ["pizza", "Pizza"], ["cookie", "Galleta"], ["drink", "Bebidas"],
  ["flowers", "Flores"], ["beauty", "Belleza"], ["home", "Hogar"],
  ["decor", "Decoración"], ["music", "Música"], ["camera", "Fotografía"],
  ["tech", "Tecnología"], ["fitness", "Deporte"], ["leaf", "Naturaleza"],
  ["bag", "Bolso"], ["star", "Estrella"], ["generic", "General"]
] as const;

export function isCategoryIcon(value: string) {
  return categoryIconOptions.some(([key]) => key === value);
}
