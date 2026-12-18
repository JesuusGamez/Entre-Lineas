"use client";

import { createContext, ReactNode, useContext, useMemo, useSyncExternalStore } from "react";
import type { CatalogProduct } from "@/features/catalog/data";

export type CartLine = CatalogProduct & { quantity: number };
type ShopSnapshot = { cart: CartLine[]; favorites: CatalogProduct[] };
type ShopState = ShopSnapshot & {
  cartCount: number;
  addToCart: (product: CatalogProduct) => void;
  setQuantity: (id: string, quantity: number) => void;
  removeFromCart: (id: string) => void;
  clearCart: () => void;
  toggleFavorite: (product: CatalogProduct) => void;
  isFavorite: (id: string) => boolean;
  removeFavorite: (id: string) => void;
};

const CART_KEY = "entre-lineas:cart:v1";
const FAVORITES_KEY = "entre-lineas:favorites:v1";
const emptySnapshot: ShopSnapshot = { cart: [], favorites: [] };
let snapshot: ShopSnapshot | undefined;
const listeners = new Set<() => void>();
const ShopStateContext = createContext<ShopState | null>(null);

function readList<T>(key: string): T[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    return Array.isArray(value) ? value as T[] : [];
  } catch {
    return [];
  }
}

function getSnapshot(): ShopSnapshot {
  if (typeof window === "undefined") return emptySnapshot;
  if (!snapshot) snapshot = { cart: readList<CartLine>(CART_KEY), favorites: readList<CatalogProduct>(FAVORITES_KEY) };
  return snapshot;
}

function publish(update: (current: ShopSnapshot) => ShopSnapshot) {
  const next = update(getSnapshot());
  snapshot = next;
  try {
    window.localStorage.setItem(CART_KEY, JSON.stringify(next.cart));
    window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(next.favorites));
  } catch {
    // Keep the current in-memory cart available if browser storage is disabled.
  }
  listeners.forEach((listener) => listener());
}

function syncFromStorage(event: StorageEvent) {
  if (event.key !== CART_KEY && event.key !== FAVORITES_KEY && event.key !== null) return;
  snapshot = { cart: readList<CartLine>(CART_KEY), favorites: readList<CatalogProduct>(FAVORITES_KEY) };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (typeof window !== "undefined") window.addEventListener("storage", syncFromStorage);
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") window.removeEventListener("storage", syncFromStorage);
  };
}

export function ShopStateProvider({ children }: { children: ReactNode }) {
  const data = useSyncExternalStore(subscribe, getSnapshot, () => emptySnapshot);
  const value = useMemo<ShopState>(() => ({
    ...data,
    cartCount: data.cart.reduce((total, item) => total + item.quantity, 0),
    addToCart(product) {
      if (product.stock < 1) return;
      publish((current) => {
        const existing = current.cart.find((item) => item.id === product.id);
        const cart = existing
          ? current.cart.map((item) => item.id === product.id ? { ...item, quantity: Math.min(item.quantity + 1, product.stock) } : item)
          : [...current.cart, { ...product, quantity: 1 }];
        return { ...current, cart };
      });
    },
    setQuantity(id, quantity) {
      publish((current) => ({ ...current, cart: current.cart.map((item) => item.id === id
        ? { ...item, quantity: Math.max(1, Math.min(item.stock, Math.floor(quantity) || 1)) }
        : item) }));
    },
    removeFromCart(id) { publish((current) => ({ ...current, cart: current.cart.filter((item) => item.id !== id) })); },
    clearCart() { publish((current) => ({ ...current, cart: [] })); },
    toggleFavorite(product) {
      publish((current) => ({ ...current, favorites: current.favorites.some((item) => item.id === product.id)
        ? current.favorites.filter((item) => item.id !== product.id)
        : [...current.favorites, product] }));
    },
    isFavorite(id) { return data.favorites.some((item) => item.id === id); },
    removeFavorite(id) { publish((current) => ({ ...current, favorites: current.favorites.filter((item) => item.id !== id) })); },
  }), [data]);

  return <ShopStateContext.Provider value={value}>{children}</ShopStateContext.Provider>;
}

export function useShopState() {
  const value = useContext(ShopStateContext);
  if (!value) throw new Error("useShopState debe usarse dentro de ShopStateProvider.");
  return value;
}
