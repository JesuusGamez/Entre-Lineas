"use client";

import { useMemo, useState } from "react";
import { changeUserBlockAction, changeUserRoleAction, type AdminActionState } from "../products/actions";
import { useActionState } from "react";
import styles from "../products/admin.module.css";

export type AdminUser = { id: string; email: string; full_name: string; role: string; created_at: string; is_blocked: boolean };
const initial: AdminActionState = { message: "", success: false };

function RoleEditor({ user }: { user: AdminUser }) {
  const [state, action, pending] = useActionState(changeUserRoleAction, initial);
  return <form action={action} className={styles.roleForm}>
    <input type="hidden" name="user_id" value={user.id}/>
    <select name="role" defaultValue={user.role} aria-label={`Permiso para ${user.email}`}>
      <option value="customer">Cliente</option><option value="admin">Administrador</option>
    </select>
    <button type="submit" disabled={pending}>{pending ? "Guardando…" : "Actualizar"}</button>
    {state.message && <small className={state.success ? styles.success : styles.error} role="status">{state.message}</small>}
  </form>;
}

function BlockEditor({ user }: { user: AdminUser }) {
  const [state, action, pending] = useActionState(changeUserBlockAction, initial);
  return <form action={action} className={styles.blockForm}>
    <input type="hidden" name="user_id" value={user.id}/>
    <input type="hidden" name="is_blocked" value={user.is_blocked ? "false" : "true"}/>
    <button type="submit" disabled={pending || user.role === "admin"}>{pending ? "Guardando…" : user.is_blocked ? "Restablecer acceso" : user.role === "admin" ? "Quita el rol admin antes de suspender" : "Suspender cuenta"}</button>
    {state.message && <small className={state.success ? styles.success : styles.error} role="status">{state.message}</small>}
  </form>;
}

export function UserManager({ users }: { users: AdminUser[] }) {
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("all");
  const filtered = useMemo(() => users.filter((user) => {
    const q = query.trim().toLocaleLowerCase("es");
    return (role === "all" || user.role === role) && (!q || `${user.email} ${user.full_name}`.toLocaleLowerCase("es").includes(q));
  }), [users, query, role]);
  return <>
    <div className={styles.userFilters}><label>Buscar por nombre o correo<input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar usuario…"/></label><label>Permiso<select value={role} onChange={(event) => setRole(event.target.value)}><option value="all">Todos</option><option value="customer">Clientes</option><option value="admin">Administradores</option></select></label><span>{filtered.length} de {users.length}</span></div>
    {filtered.length === 0 ? <div className={styles.empty}><p>No hay cuentas que coincidan con esos filtros.</p></div> : <div className={styles.userList}>{filtered.map((user) => <article className={styles.userRow} key={user.id}><div><strong>{user.full_name || "Sin nombre indicado"} {user.is_blocked && <em className={styles.blockedBadge}>Suspendida</em>}</strong><small>{user.email}</small><small>Registrado el {new Intl.DateTimeFormat("es-CO", { dateStyle: "medium" }).format(new Date(user.created_at))}</small></div><div className={styles.userControls}><RoleEditor user={user}/><BlockEditor user={user}/></div></article>)}</div>}
  </>;
}
