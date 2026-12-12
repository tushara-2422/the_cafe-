/* Customers: everyone who has ordered (they log in with WhatsApp on the customer site), their stars this
   month, rewards waiting, how often they come and what they spend. Stars follow her server's rules:
   one star per order of ₹199 or more, 6 stars in a calendar month = one 50%-off reward, stars restart each month. */
import { useState } from "react";
import { Copy, Gift, Phone, ReceiptText, Repeat, Star, UserPlus, UsersRound } from "lucide-react";
import { REWARD_PERCENT, STARS_NEEDED, STAR_MIN_ORDER } from "../../menu-data.js";
import { StatCard, StatCardRow } from "../components/StatCard";
import { SectionCard } from "../components/SectionCard";
import { FilterPills } from "../components/FilterPills";
import { SampleDataBadge, StatusPill } from "../components/StatusPill";
import { DataTable } from "../components/DataTable";
import { RowActionsMenu } from "../components/RowActionsMenu";
import { AdminModal } from "../components/AdminModal";
import { AdminButton } from "../components/AdminButton";
import { useAdminToast } from "../components/useAdminToast";
import { dayAndTime, rupees, sampleHistoryStore, shortDate, type HistoryOrder, type SampleCustomer } from "../sample-data/sampleCafeHistory";
import styles from "./CustomersPage.module.css";

type CustomerSummary = SampleCustomer & {
  orders: HistoryOrder[];
  spent: number;
  lastVisit: number | null;
  stars: number;
  rewards: number;
  ordersThisMonth: number;
};
type FilterKey = "all" | "reward" | "regulars" | "new";

const monthKey = (time: number) => { const date = new Date(time); return date.getFullYear() * 12 + date.getMonth(); };
const formatPhone = (phone: string) => `+91 ${phone.slice(0, 5)} ${phone.slice(5)}`;

// Replays the orders the way server/api.js does when an order is placed
function summarise(customer: SampleCustomer, allOrders: HistoryOrder[], now: number): CustomerSummary {
  const orders = allOrders.filter((order) => order.customerPhone === customer.phone).sort((a, b) => a.placedAt - b.placedAt);
  let stars = 0, rewards = 0, month = -1;
  for (const order of orders) {
    if (monthKey(order.placedAt) !== month) { month = monthKey(order.placedAt); stars = 0; }
    if (order.usedReward && rewards > 0) rewards--;
    if (order.total >= STAR_MIN_ORDER) stars++;
    if (stars >= STARS_NEEDED) { stars = 0; rewards++; }
  }
  if (month !== monthKey(now)) stars = 0;
  return {
    ...customer, orders,
    spent: orders.reduce((sum, order) => sum + order.total - order.refundedAmount, 0),
    lastVisit: orders[orders.length - 1]?.placedAt ?? null,
    stars, rewards,
    ordersThisMonth: orders.filter((order) => monthKey(order.placedAt) === monthKey(now)).length,
  };
}

export function CustomersPage({ searchText }: { searchText: string }) {
  const { customers, orders } = sampleHistoryStore.useValue();
  const [activeFilter, setActiveFilter] = useState<FilterKey>("all");
  const [customerToShow, setCustomerToShow] = useState<CustomerSummary | null>(null);
  const { toast, showToast } = useAdminToast();

  const now = Date.now();
  const monthStart = new Date(new Date(now).getFullYear(), new Date(now).getMonth(), 1).getTime();
  const summaries = customers.map((customer) => summarise(customer, orders, now)).filter((customer) => customer.orders.length > 0);
  const isRegular = (customer: CustomerSummary) => customer.ordersThisMonth >= 4;
  const isNew = (customer: CustomerSummary) => customer.since >= monthStart;
  const matchesFilter: Record<FilterKey, (customer: CustomerSummary) => boolean> = {
    all: () => true, reward: (customer) => customer.rewards > 0, regulars: isRegular, new: isNew,
  };
  const words = searchText.trim().toLowerCase().replace(/\s+/g, "");
  const visibleCustomers = summaries
    .filter(matchesFilter[activeFilter])
    .filter((customer) => !words || customer.name.toLowerCase().includes(words) || customer.phone.includes(words.replace(/^\+?91/, "")))
    .sort((a, b) => (b.lastVisit ?? 0) - (a.lastVisit ?? 0));

  async function copyPhone(customer: CustomerSummary) {
    try { await navigator.clipboard.writeText(`+91${customer.phone}`); showToast(`${customer.name}'s number copied`); }
    catch { showToast("Couldn't copy. Select the number and copy it."); }
  }

  return (
    <>
      <StatCardRow>
        <StatCard label="Customers" value={summaries.length} Icon={UsersRound} note="Everyone who has ordered" />
        <StatCard label="New this month" value={summaries.filter(isNew).length} Icon={UserPlus} note="First order this month" />
        <StatCard label="Regulars" value={summaries.filter(isRegular).length} Icon={Repeat} note="4 or more orders this month" />
        <StatCard label="Rewards waiting" value={summaries.filter((customer) => customer.rewards > 0).length} Icon={Gift} note={`${REWARD_PERCENT}% off their next order`} />
      </StatCardRow>

      <SectionCard
        title="All customers"
        subtitle={`One star for each order of ${rupees(STAR_MIN_ORDER)} or more. ${STARS_NEEDED} stars in a month = ${REWARD_PERCENT}% off one order. Stars restart on the 1st.`}
        badge={<SampleDataBadge />}
        tools={
          <FilterPills
            groupLabel="Show customers"
            activeKey={activeFilter}
            onChange={setActiveFilter}
            options={[
              { key: "all", label: "All", count: summaries.length },
              { key: "reward", label: "Reward waiting", count: summaries.filter(matchesFilter.reward).length },
              { key: "regulars", label: "Regulars", count: summaries.filter(isRegular).length },
              { key: "new", label: "New", count: summaries.filter(isNew).length },
            ]}
          />
        }
      >
        <DataTable
          caption="Customers"
          rows={visibleCustomers}
          rowKey={(customer) => customer.phone}
          emptyMessage={words ? `No customers match "${searchText.trim()}".` : "No customers here."}
          columns={[
            { key: "customer", header: "Customer", isMainColumn: true, render: (customer) => <span className={styles["customer-cell"]}><b>{customer.name}</b><small>{formatPhone(customer.phone)}</small></span> },
            {
              key: "stars", header: "Stars", render: (customer) => (
                <span className={styles["stars-cell"]}>
                  <StarRow stars={customer.stars} />
                  {customer.rewards > 0 && <StatusPill tone="green">{customer.rewards > 1 ? `${customer.rewards} rewards waiting` : "Reward waiting"}</StatusPill>}
                </span>
              ),
            },
            { key: "orders", header: "Orders", align: "end", isHiddenOnSmallTablet: true, render: (customer) => customer.orders.length },
            { key: "spent", header: "Spent", align: "end", render: (customer) => rupees(customer.spent) },
            { key: "last", header: "Last order", render: (customer) => (customer.lastVisit ? dayAndTime(customer.lastVisit) : "—") },
            {
              key: "actions", header: "", render: (customer) => (
                <RowActionsMenu
                  menuLabel={`${customer.name} actions`}
                  actions={[
                    { label: "See orders", Icon: ReceiptText, onSelect: () => setCustomerToShow(customer) },
                    { label: "Copy phone number", Icon: Copy, onSelect: () => copyPhone(customer) },
                    { label: "Call", Icon: Phone, onSelect: () => { window.location.href = `tel:+91${customer.phone}`; } },
                  ]}
                />
              ),
            },
          ]}
        />
      </SectionCard>

      {customerToShow && (
        <AdminModal
          title={customerToShow.name}
          subtitle={`${formatPhone(customerToShow.phone)} · customer since ${shortDate(customerToShow.since)}`}
          onClose={() => setCustomerToShow(null)}
          isWide
          footer={<AdminButton variant="secondary" onClick={() => setCustomerToShow(null)}>Close</AdminButton>}
        >
          <dl className={styles["customer-facts"]}>
            <div><dt>Orders</dt><dd>{customerToShow.orders.length}</dd></div>
            <div><dt>Spent</dt><dd>{rupees(customerToShow.spent)}</dd></div>
            <div><dt>Average bill</dt><dd>{rupees(customerToShow.spent / customerToShow.orders.length)}</dd></div>
            <div><dt>Stars this month</dt><dd>{customerToShow.stars} of {STARS_NEEDED}</dd></div>
          </dl>
          <h3 className={styles["customer-orders-title"]}>Last {Math.min(10, customerToShow.orders.length)} orders</h3>
          <ul className={styles["customer-order-list"]}>
            {[...customerToShow.orders].reverse().slice(0, 10).map((order) => (
              <li key={order.id}>
                <span className={styles["customer-order-main"]}>
                  <b>#{order.number}</b> · {dayAndTime(order.placedAt)} · Table {order.table}
                  <small>{order.items.map((item) => `${item.qty} × ${item.name}`).join(", ")}</small>
                </span>
                <span className={styles["customer-order-total"]}>
                  {rupees(order.total)}
                  {order.usedReward && <small>star reward</small>}
                  {order.total >= STAR_MIN_ORDER && !order.usedReward && <small>+1 star</small>}
                </span>
              </li>
            ))}
          </ul>
        </AdminModal>
      )}
      {toast}
    </>
  );
}

function StarRow({ stars }: { stars: number }) {
  return (
    <span className={styles["star-row"]} aria-label={`${stars} of ${STARS_NEEDED} stars`}>
      {Array.from({ length: STARS_NEEDED }, (_, index) => (
        <Star key={index} aria-hidden="true" strokeWidth={1.8} className={index < stars ? styles["star-earned"] : styles["star-empty"]} />
      ))}
    </span>
  );
}
