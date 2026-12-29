"use client";

import { useState } from "react";

export function DeliveryTime({ initialDays = 0 }: { initialDays?: number }) {
  const [byOrder, setByOrder] = useState(initialDays > 0);
  return <>
    <label>Plazo de entrega<select value={byOrder ? "scheduled" : "immediate"} onChange={(event) => setByOrder(event.target.value === "scheduled")}>
      <option value="immediate">Entrega inmediata</option><option value="scheduled">Por días hábiles</option>
    </select></label>
    {byOrder ? <label>Días hábiles<input type="number" name="lead_business_days" min="1" max="365" step="1" defaultValue={initialDays || 1} required/></label> : <input type="hidden" name="lead_business_days" value="0"/>}
  </>;
}
