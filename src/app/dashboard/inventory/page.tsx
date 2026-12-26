import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { requireRole } from "@/lib/rbac";
import { formatDateTime } from "@/lib/format";
import { createInventoryItemAction, recordInventoryLogAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function InventoryPage() {
  const session = await getSession();
  requireRole(session, ["MANAGER", "ACCOUNTANT", "RECEPTIONIST"]);
  const isManager = session.role === "MANAGER";
  const branchId = isManager ? undefined : session.branchId!;

  const [items, logs, branches] = await Promise.all([
    prisma.inventoryItem.findMany({
      where: { ...(branchId ? { branchId } : {}) },
      include: { branch: true },
      orderBy: [{ branch: { nameEn: "asc" } }, { nameEn: "asc" }],
    }),
    prisma.inventoryLog.findMany({
      where: { ...(branchId ? { branchId } : {}) },
      include: { item: true, recordedBy: { select: { fullNameEn: true } }, branch: true },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    prisma.branch.findMany({ orderBy: { nameEn: "asc" } }),
  ]);

  return (
    <div className="space-y-8">
      <div>
        <p className="section-kicker">Inventory</p>
        <h1 className="font-display mt-4 text-4xl tracking-tight text-[var(--ink)]">Stock & consumables</h1>
        <p className="mt-2 text-sm text-[var(--ink-muted)]">Track retail and consumable items per branch. Log restocks, usage/finished materials, and transfers.</p>
      </div>

      <div className="grid gap-8 xl:grid-cols-[0.85fr_1.15fr]">
        <div className="space-y-6">
          {isManager && (
            <section className="border border-[var(--line)] bg-[#fffdfa] p-6">
              <h2 className="font-display text-2xl text-[var(--ink)]">Add inventory item</h2>
              <form action={createInventoryItemAction} className="mt-5 space-y-4">
                <div>
                  <label className="label">Branch</label>
                  <select name="branchId" className="input" required>
                    <option value="">Select branch</option>
                    {branches.map((b) => <option key={b.id} value={b.id}>{b.nameEn}</option>)}
                  </select>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="label">Name (EN)</label>
                    <input name="nameEn" className="input" required />
                  </div>
                  <div>
                    <label className="label">Name (AM)</label>
                    <input name="nameAm" className="input" required placeholder="አማርኛ ስም" />
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="label">Category</label>
                    <select name="category" className="input">
                      <option value="CONSUMABLE">Consumable</option>
                      <option value="RETAIL">Retail</option>
                    </select>
                  </div>
                  <div>
                    <label className="label">Unit</label>
                    <input name="unit" className="input" defaultValue="pcs" />
                  </div>
                  <div>
                    <label className="label">Reorder level</label>
                    <input name="reorderLevel" type="number" step="1" className="input" defaultValue="5" />
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="label">Initial quantity</label>
                    <input name="quantityOnHand" type="number" step="1" className="input" defaultValue="0" />
                  </div>
                  <div>
                    <label className="label">Unit cost (ETB)</label>
                    <input name="unitCostEtb" type="number" step="0.01" className="input" defaultValue="0" />
                  </div>
                  <div>
                    <label className="label">SKU (required)</label>
                    <input name="sku" className="input" required />
                  </div>
                </div>
                <button type="submit" className="btn-primary w-full">Add item</button>
              </form>
            </section>
          )}

          <section className="border border-[var(--line)] bg-[#fffdfa] p-6">
            <h2 className="font-display text-2xl text-[var(--ink)]">Log stock movement</h2>
            <form action={recordInventoryLogAction} className="mt-5 space-y-4">
              {!isManager && <input type="hidden" name="branchId" value={session.branchId ?? ""} />}
              {isManager && (
                <div>
                  <label className="label">Branch</label>
                  <select name="branchId" className="input" required>
                    <option value="">Select branch</option>
                    {branches.map((b) => <option key={b.id} value={b.id}>{b.nameEn}</option>)}
                  </select>
                </div>
              )}
              <div>
                <label className="label">Item</label>
                <select name="itemId" className="input" required>
                  <option value="">Select item</option>
                  {items.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.nameEn} — {it.branch.nameEn} ({Number(it.quantityOnHand)} {it.unit})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label">Movement type</label>
                  <select name="type" className="input" required>
                    <option value="RESTOCK">Restock</option>
                    <option value="USED_FINISHED">Used / finished</option>
                    <option value="TRANSFER_OUT">Transfer out</option>
                    <option value="TRANSFER_IN">Transfer in</option>
                  </select>
                </div>
                <div>
                  <label className="label">Quantity</label>
                  <input name="quantity" type="number" step="1" min="1" className="input" required />
                </div>
              </div>
              <div>
                <label className="label">Note</label>
                <input name="note" className="input" placeholder="Optional note / transfer reference" />
              </div>
              <button type="submit" className="btn-primary w-full">Record movement</button>
            </form>
          </section>
        </div>

        <div className="space-y-6">
          <section className="space-y-4">
            <div>
              <h2 className="font-display text-2xl text-[var(--ink)]">Items</h2>
              <p className="mt-1 text-sm text-[var(--ink-muted)]">Low stock items are highlighted.</p>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Item</th><th>Branch</th><th>Category</th><th>Qty</th><th>Reorder</th><th>Status</th></tr></thead>
                <tbody>
                  {items.map((it) => {
                    const low = Number(it.quantityOnHand) <= Number(it.reorderLevel);
                    return (
                      <tr key={it.id}>
                        <td>
                          <div className="font-medium text-[var(--ink)]">{it.nameEn}</div>
                          {it.nameAm && <div className="text-xs text-[var(--ink-muted)] font-ethiopic">{it.nameAm}</div>}
                        </td>
                        <td className="text-sm">{it.branch.nameEn}</td>
                        <td><span className={`pill ${it.category === "RETAIL" ? "pill-blue" : "pill-gray"}`}>{it.category}</span></td>
                        <td className="font-medium">{Number(it.quantityOnHand)} {it.unit}</td>
                        <td className="text-sm text-[var(--ink-muted)]">{Number(it.reorderLevel)} {it.unit}</td>
                        <td>{low ? <span className="pill pill-red">Low stock</span> : <span className="pill pill-green">OK</span>}</td>
                      </tr>
                    );
                  })}
                  {items.length === 0 && <tr><td colSpan={6} className="text-center text-sm text-[var(--ink-muted)] py-8">No inventory items.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>

          <section className="space-y-4">
            <div>
              <h2 className="font-display text-2xl text-[var(--ink)]">Recent movement log</h2>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Time</th><th>Item</th><th>Type</th><th>Qty</th><th>Balance</th><th>By</th></tr></thead>
                <tbody>
                  {logs.map((l) => (
                    <tr key={l.id}>
                      <td className="whitespace-nowrap text-sm">{formatDateTime(l.createdAt)}</td>
                      <td className="text-sm">{l.item.nameEn}</td>
                      <td><span className="pill pill-gray">{l.type}</span></td>
                      <td className="text-sm">{Number(l.quantity)}</td>
                      <td className="text-sm font-medium">{Number(l.balanceAfter)}</td>
                      <td className="text-sm text-[var(--ink-muted)]">{l.recordedBy.fullNameEn}</td>
                    </tr>
                  ))}
                  {logs.length === 0 && <tr><td colSpan={6} className="text-center text-sm text-[var(--ink-muted)] py-8">No inventory logs.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
