/* Live orders: every order, grouped by table, moving New → Preparing → Ready → Served with one tap.
   The same steps as her kitchen screen (kitchen.js), so staff see the same thing in both places. */
import { useEffect, useMemo, useState } from "react";
import { BellRing, ChefHat, CircleCheck, ConciergeBell, Gift } from "lucide-react";
import { StatCard, StatCardRow } from "../components/StatCard";
import { SectionCard } from "../components/SectionCard";
import { SampleDataBadge } from "../components/StatusPill";
import { FilterPills } from "../components/FilterPills";
import { changeSampleLiveState, useSampleLiveState, type LiveOrder, type LiveOrderStatus } from "./sampleLiveOrders";
import styles from "./LiveOrdersPage.module.css";

type OrderFilterKey = "active" | "placed" | "preparing" | "ready" | "served";

const ACTIVE_STATUSES: LiveOrderStatus[] = ["placed", "preparing", "ready"];
// Like her kitchen screen: a served order stays on screen until its wheel treat is served too
const isStillActive = (order: LiveOrder) => ACTIVE_STATUSES.includes(order.status) || Boolean(order.prize && !order.prizeGiven);
const STATUS_LABEL: Record<LiveOrderStatus, string> = {
  placed: "New", preparing: "Preparing", ready: "Ready", served: "Served",
};
const NEXT_STEP: Partial<Record<LiveOrderStatus, { buttonLabel: string; nextStatus: LiveOrderStatus }>> = {
  placed: { buttonLabel: "Start preparing", nextStatus: "preparing" },
  preparing: { buttonLabel: "Mark ready", nextStatus: "ready" },
  ready: { buttonLabel: "Mark served", nextStatus: "served" },
};
// Most urgent first when sorting tables
const URGENCY: Record<LiveOrderStatus, number> = { placed: 0, ready: 1, preparing: 2, served: 3 };

const rupees = (amount: number) => "₹" + amount.toLocaleString("en-IN");
const clockTime = (time: number) => new Date(time).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
function minutesAgo(time: number, now: number) {
  const minutes = Math.floor((now - time) / 60_000);
  if (minutes < 1) return "just now";
  return minutes === 1 ? "1 min ago" : `${minutes} min ago`;
}

function orderMatchesSearch(order: LiveOrder, searchText: string) {
  const words = searchText.trim().toLowerCase().replace(/^table\s+/, "").replace(/^#/, "");
  if (!words) return true;
  return String(order.table) === words
    || String(order.number).includes(words)
    || order.customerName.toLowerCase().includes(words)
    || order.items.some((item) => item.name.toLowerCase().includes(words));
}

export function LiveOrdersPage({ searchText }: { searchText: string }) {
  const { orders } = useSampleLiveState();
  const [activeFilter, setActiveFilter] = useState<OrderFilterKey>("active");
  const [now, setNow] = useState(Date.now());

  // Keep "3 min ago" up to date
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const countOf = (status: LiveOrderStatus) => orders.filter((order) => order.status === status).length;
  const newOrders = orders.filter((order) => order.status === "placed");
  const oldestNewOrder = newOrders.reduce<LiveOrder | null>((oldest, order) => (!oldest || order.placedAt < oldest.placedAt ? order : oldest), null);
  const todaysSales = orders.reduce((sum, order) => sum + order.total, 0);

  const tableGroups = useMemo(() => {
    const visibleOrders = orders
      .filter((order) => (activeFilter === "active" ? isStillActive(order) : order.status === activeFilter))
      .filter((order) => orderMatchesSearch(order, searchText))
      .sort((a, b) => a.placedAt - b.placedAt);
    const ordersByTable = new Map<number, LiveOrder[]>();
    for (const order of visibleOrders) ordersByTable.set(order.table, [...(ordersByTable.get(order.table) ?? []), order]);
    return [...ordersByTable.entries()]
      .map(([table, tableOrders]) => ({
        table,
        orders: tableOrders,
        urgency: Math.min(...tableOrders.map((order) => URGENCY[order.status])),
        firstPlacedAt: tableOrders[0].placedAt,
      }))
      .sort((a, b) => a.urgency - b.urgency || a.firstPlacedAt - b.firstPlacedAt);
  }, [orders, activeFilter, searchText]);

  function moveOrderOn(orderId: string) {
    changeSampleLiveState((state) => ({ ...state, orders: state.orders.map((order) => {
      if (order.id !== orderId) return order;
      if (order.status === "served" && order.prize && !order.prizeGiven) return { ...order, prizeGiven: true };
      const step = NEXT_STEP[order.status];
      if (!step) return order;
      // Serving the food with a won treat serves the treat too
      return { ...order, status: step.nextStatus, prizeGiven: step.nextStatus === "served" && order.prize ? true : order.prizeGiven };
    }) }));
  }

  const filterOptions: { key: OrderFilterKey; label: string; count: number }[] = [
    { key: "active", label: "Active", count: orders.filter(isStillActive).length },
    { key: "placed", label: "New", count: countOf("placed") },
    { key: "preparing", label: "Preparing", count: countOf("preparing") },
    { key: "ready", label: "Ready", count: countOf("ready") },
    { key: "served", label: "Served", count: countOf("served") },
  ];

  return (
    <>
      <StatCardRow>
        <StatCard
          label="New orders" value={newOrders.length} Icon={BellRing} isHighlighted={newOrders.length > 0}
          note={oldestNewOrder ? `Oldest waiting ${minutesAgo(oldestNewOrder.placedAt, now)}` : "Nothing waiting"}
        />
        <StatCard label="Preparing" value={countOf("preparing")} Icon={ChefHat} note="In the kitchen now" />
        <StatCard label="Ready to serve" value={countOf("ready")} Icon={ConciergeBell} note="Take these to the table" />
        <StatCard label="Served today" value={countOf("served")} Icon={CircleCheck} note={`${rupees(todaysSales)} in orders today`} />
      </StatCardRow>

      <SectionCard
        title="Orders by table"
        subtitle="Oldest first inside each table. Tap the button to move an order on."
        badge={<SampleDataBadge text="Sample orders" />}
        tools={<FilterPills options={filterOptions} activeKey={activeFilter} onChange={setActiveFilter} groupLabel="Show orders" />}
      >
        {tableGroups.length === 0 ? (
          <p className={styles["empty-orders-message"]}>
            {searchText.trim() ? `No orders match "${searchText.trim()}".` : "No orders here right now. New orders appear here as soon as a table orders."}
          </p>
        ) : (
          <div className={styles["table-group-grid"]}>
            {tableGroups.map((group) => {
              const guestNames = [...new Set(group.orders.map((order) => order.customerName))].join(", ");
              const tableTotal = group.orders.reduce((sum, order) => sum + order.total, 0);
              return (
                <article key={group.table} className={styles["table-group-card"]} aria-label={`Table ${group.table}`}>
                  <header className={styles["table-group-header"]}>
                    <div>
                      <h3 className={styles["table-group-name"]}>Table {group.table}</h3>
                      <p className={styles["table-group-guests"]}>{guestNames}</p>
                    </div>
                    <p className={styles["table-group-summary"]}>
                      {group.orders.length} {group.orders.length === 1 ? "order" : "orders"}
                      <b>{rupees(tableTotal)}</b>
                    </p>
                  </header>

                  {group.orders.map((order) => {
                    const step = NEXT_STEP[order.status];
                    const treatToServe = order.status === "served" && order.prize && !order.prizeGiven;
                    return (
                      <section key={order.id} className={`${styles["order-block"]} ${styles[`order-block-${order.status}`] ?? ""}`}>
                        <div className={styles["order-block-top"]}>
                          <p className={styles["order-number-and-time"]}>
                            <b>#{order.number}</b> · {clockTime(order.placedAt)} · {minutesAgo(order.placedAt, now)}
                          </p>
                          <span className={`${styles["order-status-pill"]} ${styles[`order-status-pill-${order.status}`] ?? ""}`}>
                            {treatToServe ? "Treat to serve" : STATUS_LABEL[order.status]}
                          </span>
                        </div>

                        <ul className={styles["order-item-list"]}>
                          {order.items.map((item) => (
                            <li key={item.id} className={styles["order-item-row"]}>
                              <span><b className={styles["order-item-qty"]}>{item.qty} ×</b> {item.name}</span>
                              <span className={styles["order-item-price"]}>{rupees(item.price * item.qty)}</span>
                            </li>
                          ))}
                        </ul>

                        {(order.prize || order.spin) && (
                          <p className={styles["order-note-treat"]}>
                            <Gift aria-hidden="true" strokeWidth={1.8} />
                            {order.prize ? <>Free treat from the wheel: <b>{order.prize}</b>{order.prizeGiven ? " (served)" : ""}</> : "Wheel treat: the customer hasn't spun yet"}
                          </p>
                        )}

                        <div className={styles["order-block-bottom"]}>
                          <p className={styles["order-total"]}>
                            Total <b>{rupees(order.total)}</b>
                            {order.discount > 0 && <span> · {order.usedReward ? `star reward ${order.percent}% off` : `${order.percent}% off`}</span>}
                          </p>
                          {(step || treatToServe) && (
                            <button type="button" className={styles["order-next-step-button"]} onClick={() => moveOrderOn(order.id)}>
                              {treatToServe ? "Treat served" : step?.buttonLabel}
                            </button>
                          )}
                        </div>
                      </section>
                    );
                  })}
                </article>
              );
            })}
          </div>
        )}
      </SectionCard>
    </>
  );
}
