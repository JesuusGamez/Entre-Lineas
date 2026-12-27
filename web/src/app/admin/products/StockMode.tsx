"use client";

import styles from "./admin.module.css";

export function StockMode({ unlimited, onChange }: { unlimited: boolean; onChange: (value: boolean) => void }) {
  return <fieldset className={`${styles.choiceFieldset} ${styles.wide}`}>
    <legend>Disponibilidad</legend>
    <label><input type="radio" name="stock_mode" value="unlimited" checked={unlimited} onChange={() => onChange(true)}/> Al pedido · sin límite</label>
    <label><input type="radio" name="stock_mode" value="limited" checked={!unlimited} onChange={() => onChange(false)}/> Cantidad limitada</label>
    <small>{unlimited ? "Se prepara o consigue cuando el cliente lo pide." : "Indica cuántas unidades tienes disponibles."}</small>
  </fieldset>;
}
