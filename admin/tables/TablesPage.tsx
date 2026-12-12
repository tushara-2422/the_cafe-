/* Tables: which tables are free or in use right now (from today's orders), clearing a table when guests
   leave, and each table's ordering link (orders.html?table=N), which goes on the QR sticker. */
import { useEffect, useState } from "react";
import { Armchair, Copy, ExternalLink, Hourglass, Link2, ReceiptIndianRupee, Utensils } from "lucide-react";
import { TABLES } from "../../menu-data.js";
import { StatCard, StatCardRow } from "../components/StatCard";
import { SectionCard } from "../components/SectionCard";
import { FilterPills } from "../components/FilterPills";
import { SampleDataBadge, StatusPill } from "../components/StatusPill";
import { AdminButton } from "../components/AdminButton";
import { AdminModal } from "../components/AdminModal";
import { RowActionsMenu } from "../components/RowActionsMenu";
import { DataTable } from "../components/DataTable";
import { useAdminToast } from "../components/useAdminToast";
import { PageHeaderActions } from "../layout/PageHeaderActions";
import { changeSampleLiveState, useSampleLiveState, type LiveOrder } from "../live-orders/sampleLiveOrders";
import { rupees } from "../sample-data/sampleCafeHistory";
import styles from "./TablesPage.module.css";

type TableState = "free" | "ordering" | "eating";
type TableSummary = { number: number; state: TableState; orders: LiveOrder[]; guests: string; total: number; seatedAt: number | null };
type TableFilterKey = "all" | "in-use" | "free";

const TABLE_STATE_TEXT: Record<TableState, { label: string; tone: "grey" | "orange" | "sage" }> = {
  free: { label: "Free", tone: "grey" },
  ordering: { label: "Waiting for food", tone: "orange" },
  eating: { label: "Eating", tone: "sage" },
};
const STEP_TEXT = { placed: "New", preparing: "Preparing", ready: "Ready", served: "Served" };

const orderLinkFor = (table: number) => `${window.location.origin}/orders.html?table=${table}`;
function minutesSince(time: number, now: number) {
  const minutes = Math.max(0, Math.floor((now - time) / 60_000));
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}
async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

export function TablesPage({ searchText }: { searchText: string }) {
  const { orders, tableClearedAt } = useSampleLiveState();
  const [activeFilter, setActiveFilter] = useState<TableFilterKey>("all");
  const [tableToClear, setTableToClear] = useState<TableSummary | null>(null);
  const [now, setNow] = useState(Date.now());
  const { toast, showToast } = useAdminToast();

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const tables: TableSummary[] = Array.from({ length: TABLES }, (_, index) => {
    const number = index + 1;
    const tableOrders = orders
      .filter((order) => order.table === number && order.placedAt > (tableClearedAt[number] ?? 0))
      .sort((a, b) => a.placedAt - b.placedAt);
    const state: TableState = tableOrders.length === 0 ? "free" : tableOrders.some((order) => order.status !== "served") ? "ordering" : "eating";
    return {
      number, state, orders: tableOrders,
      guests: [...new Set(tableOrders.map((order) => order.customerName))].join(", "),
      total: tableOrders.reduce((sum, order) => sum + order.total, 0),
      seatedAt: tableOrders[0]?.placedAt ?? null,
    };
  });

  const words = searchText.trim().toLowerCase().replace(/^table\s+/, "");
  const visibleTables = tables
    .filter((table) => activeFilter === "all" || (activeFilter === "free" ? table.state === "free" : table.state !== "free"))
    .filter((table) => !words || String(table.number) === words || table.guests.toLowerCase().includes(words));
  const tablesInUse = tables.filter((table) => table.state !== "free");

  function clearTable(table: TableSummary) {
    changeSampleLiveState((state) => ({ ...state, tableClearedAt: { ...state.tableClearedAt, [table.number]: Date.now() } }));
    setTableToClear(null);
    showToast(`Table ${table.number} is free now`);
  }
  async function copyLink(table: number) {
    showToast((await copyText(orderLinkFor(table))) ? `Table ${table} link copied` : "Couldn't copy. Select the link and copy it.");
  }
  async function copyAllLinks() {
    const allLinks = tables.map((table) => `Table ${table.number}: ${orderLinkFor(table.number)}`).join("\n");
    showToast((await copyText(allLinks)) ? `All ${TABLES} table links copied` : "Couldn't copy. Select the links and copy them.");
  }

  return (
    <>
      <PageHeaderActions>
        <AdminButton Icon={Copy} onClick={copyAllLinks}>Copy all table links</AdminButton>
      </PageHeaderActions>

      <StatCardRow>
        <StatCard label="Tables in use" value={`${tablesInUse.length} of ${TABLES}`} Icon={Armchair} note={`${TABLES - tablesInUse.length} free right now`} />
        <StatCard
          label="Waiting for food" value={tables.filter((table) => table.state === "ordering").length} Icon={Hourglass}
          isHighlighted={tables.some((table) => table.state === "ordering")} note="Orders not served yet"
        />
        <StatCard label="Eating" value={tables.filter((table) => table.state === "eating").length} Icon={Utensils} note="All their orders are served" />
        <StatCard label="Ordered at tables now" value={rupees(tablesInUse.reduce((sum, table) => sum + table.total, 0))} Icon={ReceiptIndianRupee} note="Since each table was last cleared" />
      </StatCardRow>

      <SectionCard
        title="Tables right now"
        subtitle="A table is in use from its first order until you clear it."
        badge={<SampleDataBadge text="Sample orders" />}
        tools={
          <FilterPills
            groupLabel="Show tables"
            activeKey={activeFilter}
            onChange={setActiveFilter}
            options={[
              { key: "all", label: "All", count: TABLES },
              { key: "in-use", label: "In use", count: tablesInUse.length },
              { key: "free", label: "Free", count: TABLES - tablesInUse.length },
            ]}
          />
        }
      >
        {visibleTables.length === 0 ? (
          <p className={styles["empty-tables-message"]}>{words ? `No table matches "${searchText.trim()}".` : "No tables here right now."}</p>
        ) : (
          <div className={styles["table-card-grid"]}>
            {visibleTables.map((table) => (
              <article key={table.number} className={`${styles["table-card"]} ${styles[`table-card-${table.state}`]}`} aria-label={`Table ${table.number}`}>
                <header className={styles["table-card-header"]}>
                  <h3 className={styles["table-card-number"]}>Table {table.number}</h3>
                  <RowActionsMenu
                    menuLabel={`Table ${table.number} actions`}
                    actions={[
                      { label: "Copy ordering link", Icon: Link2, onSelect: () => copyLink(table.number) },
                      { label: "Open ordering page", Icon: ExternalLink, onSelect: () => window.open(orderLinkFor(table.number), "_blank", "noopener") },
                    ]}
                  />
                </header>
                <StatusPill tone={TABLE_STATE_TEXT[table.state].tone}>{TABLE_STATE_TEXT[table.state].label}</StatusPill>

                {table.state === "free" ? (
                  <p className={styles["table-card-free-text"]}>Ready for the next guests.</p>
                ) : (
                  <>
                    <p className={styles["table-card-guests"]}>{table.guests}</p>
                    <ul className={styles["table-card-order-list"]}>
                      {table.orders.map((order) => (
                        <li key={order.id}>
                          <span>#{order.number}</span>
                          <span className={styles["table-card-order-step"]}>{STEP_TEXT[order.status]}</span>
                          <span className={styles["table-card-order-total"]}>{rupees(order.total)}</span>
                        </li>
                      ))}
                    </ul>
                    <p className={styles["table-card-summary"]}>
                      <span>Seated {minutesSince(table.seatedAt!, now)}</span>
                      <b>{rupees(table.total)}</b>
                    </p>
                    <AdminButton variant="secondary" isSmall onClick={() => setTableToClear(table)}>Clear table</AdminButton>
                  </>
                )}
              </article>
            ))}
          </div>
        )}
      </SectionCard>

      <div className={styles["section-gap"]} />

      <SectionCard title="Ordering links for QR stickers" subtitle="Each table has its own link. Customers scan it and the order comes in with the table number.">
        <DataTable
          caption="Ordering link for each table"
          rows={tables}
          rowKey={(table) => String(table.number)}
          emptyMessage="No tables."
          columns={[
            { key: "table", header: "Table", isMainColumn: true, render: (table) => <b>Table {table.number}</b> },
            { key: "link", header: "Link", render: (table) => <code className={styles["table-link-text"]}>{orderLinkFor(table.number).replace(/^https?:\/\//, "")}</code> },
            {
              key: "actions", header: "", render: (table) => (
                <RowActionsMenu
                  menuLabel={`Table ${table.number} link actions`}
                  actions={[
                    { label: "Copy link", Icon: Copy, onSelect: () => copyLink(table.number) },
                    { label: "Open ordering page", Icon: ExternalLink, onSelect: () => window.open(orderLinkFor(table.number), "_blank", "noopener") },
                  ]}
                />
              ),
            },
          ]}
        />
      </SectionCard>

      {tableToClear && (
        <AdminModal
          title={`Clear table ${tableToClear.number}?`}
          subtitle="Do this when the guests have left. The table shows as free again."
          onClose={() => setTableToClear(null)}
          footer={
            <>
              <AdminButton variant="secondary" onClick={() => setTableToClear(null)}>Cancel</AdminButton>
              <AdminButton onClick={() => clearTable(tableToClear)}>Clear table</AdminButton>
            </>
          }
        >
          {tableToClear.state === "ordering" ? (
            <p className={styles["clear-table-warning"]}>
              {tableToClear.orders.filter((order) => order.status !== "served").length} of this table's orders are not served yet.
              They stay on Live orders, but the table will show as free.
            </p>
          ) : (
            <p>All {tableToClear.orders.length} orders at this table are served.</p>
          )}
        </AdminModal>
      )}
      {toast}
    </>
  );
}
