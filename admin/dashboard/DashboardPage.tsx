/* Dashboard: today at a glance — sales, orders, average bill, customers — what is happening right now,
   sales for the last 14 days, best sellers this week and today's busy hours. */
import { ArrowRight, BellRing, ChefHat, ConciergeBell, IndianRupee, Armchair, ReceiptText, UsersRound, Wallet } from "lucide-react";
import { TABLES } from "../../menu-data.js";
import { StatCard, StatCardRow } from "../components/StatCard";
import { SectionCard } from "../components/SectionCard";
import { SampleDataBadge } from "../components/StatusPill";
import { ColumnChart, RankedBars } from "../components/AdminCharts";
import { useSampleLiveState } from "../live-orders/sampleLiveOrders";
import { DAY, rupees, sampleHistoryStore, startOfDay } from "../sample-data/sampleCafeHistory";
import styles from "./DashboardPage.module.css";

const weekdayName = (time: number) => new Date(time).toLocaleDateString("en-IN", { weekday: "long" });
const hourLabel = (hour: number) => (hour === 12 ? "12 pm" : hour > 12 ? `${hour - 12} pm` : `${hour} am`);

export function DashboardPage() {
  const { orders: historyOrders } = sampleHistoryStore.useValue();
  const { orders: liveOrders, tableClearedAt } = useSampleLiveState();
  const now = Date.now();
  const todayStart = startOfDay(now);

  // Today = earlier orders from the history + the orders on Live orders
  const todayHistory = historyOrders.filter((order) => order.placedAt >= todayStart);
  const todaySales = todayHistory.reduce((sum, order) => sum + order.total - order.refundedAmount, 0) + liveOrders.reduce((sum, order) => sum + order.total, 0);
  const todayOrderCount = todayHistory.length + liveOrders.length;
  const timeIntoDay = now - todayStart;
  const sameTimeLastWeek = historyOrders.filter((order) => order.placedAt >= todayStart - 7 * DAY && order.placedAt < todayStart - 7 * DAY + timeIntoDay);
  const lastWeekSales = sameTimeLastWeek.reduce((sum, order) => sum + order.total, 0);
  const salesChange = lastWeekSales ? Math.round(((todaySales - lastWeekSales) / lastWeekSales) * 100) : 0;
  const todayCustomers = new Set([...todayHistory.map((order) => order.customerName), ...liveOrders.map((order) => order.customerName)]);
  const firstTimers = [...todayCustomers].filter((name) => !historyOrders.some((order) => order.customerName === name && order.placedAt < todayStart));
  const waitingToPay = todayHistory.filter((order) => order.paymentStatus === "waiting");

  // Right now
  const countLive = (status: string) => liveOrders.filter((order) => order.status === status).length;
  const tablesInUse = new Set(liveOrders.filter((order) => order.placedAt > (tableClearedAt[order.table] ?? 0)).map((order) => order.table)).size;

  // Sales per day, last 14 days
  const dailySales = Array.from({ length: 14 }, (_, index) => {
    const dayStart = todayStart - (13 - index) * DAY;
    const dayOrders = historyOrders.filter((order) => order.placedAt >= dayStart && order.placedAt < dayStart + DAY);
    const isToday = dayStart === todayStart;
    const date = new Date(dayStart);
    return {
      label: isToday ? "Today" : date.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }),
      axisLabel: String(date.getDate()),
      value: isToday ? todaySales : dayOrders.reduce((sum, order) => sum + order.total - order.refundedAmount, 0),
      detail: `${isToday ? todayOrderCount : dayOrders.length} orders${isToday ? " so far" : ""}`,
    };
  });

  // Best sellers, last 7 days (by number sold)
  const soldByItem = new Map<string, number>();
  for (const order of historyOrders.filter((candidate) => candidate.placedAt >= todayStart - 6 * DAY)) {
    for (const item of order.items) soldByItem.set(item.name, (soldByItem.get(item.name) ?? 0) + item.qty);
  }
  const bestSellers = [...soldByItem.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([label, value]) => ({ label, value }));

  // Orders per hour today, 8 am to 10 pm
  const ordersByHour = Array.from({ length: 15 }, (_, index) => {
    const hour = 8 + index;
    const count = [...todayHistory, ...liveOrders].filter((order) => new Date(order.placedAt).getHours() === hour).length;
    return { label: `${hourLabel(hour)} to ${hourLabel(hour + 1)}`, axisLabel: hour > 12 ? String(hour - 12) : String(hour), value: count };
  });

  return (
    <>
      <StatCardRow>
        <StatCard
          label="Sales today" value={rupees(todaySales)} Icon={IndianRupee}
          note={lastWeekSales ? `${salesChange >= 0 ? "▲" : "▼"} ${Math.abs(salesChange)}% vs last ${weekdayName(todayStart - 7 * DAY)} by now` : "No sales last week to compare"}
        />
        <StatCard label="Orders today" value={todayOrderCount} Icon={ReceiptText} note={waitingToPay.length ? `${waitingToPay.length} waiting to pay` : "All paid"} />
        <StatCard label="Average bill" value={rupees(todayOrderCount ? todaySales / todayOrderCount : 0)} Icon={Wallet} note="After offers and rewards" />
        <StatCard label="Customers today" value={todayCustomers.size} Icon={UsersRound} note={`${firstTimers.length} came for the first time`} />
      </StatCardRow>

      <div className={styles["dashboard-grid"]}>
        <SectionCard title="Sales, last 14 days" subtitle="After discounts and refunds" badge={<SampleDataBadge />}>
          <ColumnChart chartLabel="Sales per day, last 14 days" valueHeader="Sales" points={dailySales} formatValue={rupees} />
        </SectionCard>

        <SectionCard title="Right now">
          <ul className={styles["right-now-list"]}>
            <li className={countLive("placed") ? styles["right-now-row-urgent"] : ""}>
              <BellRing aria-hidden="true" strokeWidth={1.8} /><span>New orders</span><b>{countLive("placed")}</b>
            </li>
            <li><ChefHat aria-hidden="true" strokeWidth={1.8} /><span>Preparing</span><b>{countLive("preparing")}</b></li>
            <li><ConciergeBell aria-hidden="true" strokeWidth={1.8} /><span>Ready to serve</span><b>{countLive("ready")}</b></li>
            <li><Armchair aria-hidden="true" strokeWidth={1.8} /><span>Tables in use</span><b>{tablesInUse} of {TABLES}</b></li>
          </ul>
          <a href="#/live-orders" className={styles["right-now-link"]}>Open live orders <ArrowRight aria-hidden="true" strokeWidth={1.8} /></a>
        </SectionCard>

        <SectionCard title="Best sellers, last 7 days" subtitle="Number sold">
          <RankedBars chartLabel="Best sellers, last 7 days" valueHeader="Sold" points={bestSellers} formatValue={(value) => `${value} sold`} />
        </SectionCard>

        <SectionCard title="Busy hours today" subtitle="Orders placed in each hour">
          <ColumnChart chartLabel="Orders per hour today" valueHeader="Orders" points={ordersByHour} formatValue={(value) => `${value} ${value === 1 ? "order" : "orders"}`} showEveryNthAxisLabel={2} />
        </SectionCard>
      </div>
    </>
  );
}
