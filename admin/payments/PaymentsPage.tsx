/* Payments: every order's bill — paid, waiting to pay, or refunded — with how it was paid.
   Staff mark counter payments as paid here. How customers will pay is still a question for the cafe owner. */
import { useState } from "react";
import { Banknote, CircleArrowLeft, CreditCard, Hourglass, IndianRupee, ReceiptText, Smartphone } from "lucide-react";
import { StatCard, StatCardRow } from "../components/StatCard";
import { SectionCard } from "../components/SectionCard";
import { FilterPills } from "../components/FilterPills";
import { PillSelect } from "../components/PillSelect";
import { SampleDataBadge, StatusPill } from "../components/StatusPill";
import { DataTable } from "../components/DataTable";
import { RowActionsMenu } from "../components/RowActionsMenu";
import { AdminButton } from "../components/AdminButton";
import { useAdminToast } from "../components/useAdminToast";
import {
  DAY, dayAndTime, paidAmount, rupees, sampleHistoryStore, startOfDay,
  type HistoryOrder, type PaymentMethod, type PaymentStatus,
} from "../sample-data/sampleCafeHistory";
import { OrderBillModal } from "./OrderBillModal";
import styles from "./PaymentsPage.module.css";

type PeriodKey = "today" | "7-days" | "30-days";
type StatusFilterKey = "all" | PaymentStatus;
const PERIOD_DAYS: Record<PeriodKey, number> = { today: 1, "7-days": 7, "30-days": 30 };
const STATUS_PILL: Record<PaymentStatus, { label: string; tone: "sage" | "orange" | "grey" }> = {
  paid: { label: "Paid", tone: "sage" },
  waiting: { label: "Waiting to pay", tone: "orange" },
  refunded: { label: "Refunded", tone: "grey" },
};
const PAGE_SIZE = 30;

export function PaymentsPage({ searchText }: { searchText: string }) {
  const { orders } = sampleHistoryStore.useValue();
  const [period, setPeriod] = useState<PeriodKey>("7-days");
  const [statusFilter, setStatusFilter] = useState<StatusFilterKey>("all");
  const [shownCount, setShownCount] = useState(PAGE_SIZE);
  const [billToShow, setBillToShow] = useState<HistoryOrder | null>(null);
  const { toast, showToast } = useAdminToast();

  const periodStart = startOfDay(Date.now()) - (PERIOD_DAYS[period] - 1) * DAY;
  const ordersInPeriod = orders.filter((order) => order.placedAt >= periodStart);
  const words = searchText.trim().toLowerCase().replace(/^#/, "");
  const visibleOrders = ordersInPeriod
    .filter((order) => statusFilter === "all" || order.paymentStatus === statusFilter)
    .filter((order) => !words || String(order.number).includes(words) || order.customerName.toLowerCase().includes(words) || `table ${order.table}` === words || String(order.table) === words)
    .sort((a, b) => (a.paymentStatus === "waiting" ? 0 : 1) - (b.paymentStatus === "waiting" ? 0 : 1) || b.placedAt - a.placedAt);

  const collected = ordersInPeriod.reduce((sum, order) => sum + paidAmount(order), 0);
  const waiting = ordersInPeriod.filter((order) => order.paymentStatus === "waiting");
  const refunded = ordersInPeriod.reduce((sum, order) => sum + order.refundedAmount, 0);
  const paidBy = (method: PaymentMethod) => ordersInPeriod.filter((order) => order.paymentMethod === method).reduce((sum, order) => sum + paidAmount(order), 0);
  const upiShare = collected ? Math.round((paidBy("UPI") / collected) * 100) : 0;
  const countOf = (status: PaymentStatus) => ordersInPeriod.filter((order) => order.paymentStatus === status).length;

  function markPaid(order: HistoryOrder, method: PaymentMethod) {
    sampleHistoryStore.change((history) => ({
      ...history,
      orders: history.orders.map((candidate) => (candidate.id === order.id ? { ...candidate, paymentStatus: "paid", paymentMethod: method } : candidate)),
    }));
    showToast(`Order #${order.number} paid by ${method}`);
  }
  function changeFilter(update: () => void) { update(); setShownCount(PAGE_SIZE); }

  return (
    <>
      <StatCardRow>
        <StatCard label="Collected" value={rupees(collected)} Icon={IndianRupee} note={`${ordersInPeriod.length - waiting.length} paid orders, after refunds`} />
        <StatCard label="Waiting to pay" value={waiting.length} Icon={Hourglass} isHighlighted={waiting.length > 0} note={waiting.length ? `${rupees(waiting.reduce((sum, order) => sum + order.total, 0))} to collect` : "Nothing to collect"} />
        <StatCard label="Paid by UPI" value={`${upiShare}%`} Icon={Smartphone} note={`Cash ${rupees(paidBy("Cash"))} · Card ${rupees(paidBy("Card"))}`} />
        <StatCard label="Refunded" value={rupees(refunded)} Icon={CircleArrowLeft} note={<a href="#/refunds" className={styles["stat-card-link"]}>See refunds & complaints</a>} />
      </StatCardRow>

      <SectionCard
        title="Bills"
        subtitle="Waiting to pay comes first. How customers pay (counter or online) is still to be decided with the cafe."
        badge={<SampleDataBadge />}
        tools={
          <div className={styles["payments-filter-row"]}>
            <PillSelect
              label="Period"
              value={period}
              onChange={(value) => changeFilter(() => setPeriod(value))}
              options={[{ value: "today", label: "Today" }, { value: "7-days", label: "Last 7 days" }, { value: "30-days", label: "Last 30 days" }]}
            />
            <FilterPills
              groupLabel="Show bills"
              activeKey={statusFilter}
              onChange={(key) => changeFilter(() => setStatusFilter(key))}
              options={[
                { key: "all", label: "All", count: ordersInPeriod.length },
                { key: "waiting", label: "Waiting", count: countOf("waiting") },
                { key: "paid", label: "Paid", count: countOf("paid") },
                { key: "refunded", label: "Refunded", count: countOf("refunded") },
              ]}
            />
          </div>
        }
      >
        <DataTable
          caption="Bills"
          rows={visibleOrders.slice(0, shownCount)}
          rowKey={(order) => order.id}
          isRowHighlighted={(order) => order.paymentStatus === "waiting"}
          emptyMessage={words ? `No bills match "${searchText.trim()}".` : "No bills here."}
          columns={[
            { key: "order", header: "Order", isMainColumn: true, render: (order) => <span className={styles["order-cell"]}><b>#{order.number}</b><small>{dayAndTime(order.placedAt)}</small></span> },
            { key: "table", header: "Table", render: (order) => `Table ${order.table}` },
            { key: "customer", header: "Customer", render: (order) => order.customerName },
            { key: "method", header: "Paid by", isHiddenOnSmallTablet: true, render: (order) => order.paymentMethod ?? "—" },
            {
              key: "amount", header: "Amount", align: "end", render: (order) => (
                <span className={styles["amount-cell"]}>
                  <b>{rupees(order.total)}</b>
                  {order.discount > 0 && <small>{order.usedReward ? "star reward" : `${order.percent}% off`}</small>}
                  {order.refundedAmount > 0 && order.paymentStatus !== "refunded" && <small>{rupees(order.refundedAmount)} refunded</small>}
                </span>
              ),
            },
            { key: "status", header: "Status", render: (order) => <StatusPill tone={STATUS_PILL[order.paymentStatus].tone}>{STATUS_PILL[order.paymentStatus].label}</StatusPill> },
            {
              key: "actions", header: "", render: (order) => (
                <RowActionsMenu
                  menuLabel={`Order #${order.number} actions`}
                  actions={[
                    { label: "Paid by UPI", Icon: Smartphone, isHidden: order.paymentStatus !== "waiting", onSelect: () => markPaid(order, "UPI") },
                    { label: "Paid by cash", Icon: Banknote, isHidden: order.paymentStatus !== "waiting", onSelect: () => markPaid(order, "Cash") },
                    { label: "Paid by card", Icon: CreditCard, isHidden: order.paymentStatus !== "waiting", onSelect: () => markPaid(order, "Card") },
                    { label: "View bill", Icon: ReceiptText, onSelect: () => setBillToShow(order) },
                  ]}
                />
              ),
            },
          ]}
        />
        {visibleOrders.length > shownCount && (
          <div className={styles["show-more-row"]}>
            <AdminButton variant="secondary" onClick={() => setShownCount(shownCount + PAGE_SIZE)}>
              Show more ({visibleOrders.length - shownCount} left)
            </AdminButton>
          </div>
        )}
      </SectionCard>

      {billToShow && <OrderBillModal order={billToShow} onClose={() => setBillToShow(null)} />}
      {toast}
    </>
  );
}
