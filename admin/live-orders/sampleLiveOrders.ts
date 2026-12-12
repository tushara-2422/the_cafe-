/* Sample orders for designing the Live orders screen, until the site saves real orders to Supabase.
   Items, prices and discounts come from the real menu (menu-data.js), and the order fields match
   the ones the ordering server already uses (server/api.js), so real orders can replace these as they are. */
import { useSyncExternalStore } from "react";
import { MENU, PRIZES, SPIN_MIN_ORDER, discountFor } from "../../menu-data.js";
import { sampleHistoryStore } from "../sample-data/sampleCafeHistory";

// The same order steps as the customer site and kitchen screen (server/api.js FLOW): placed = New
export type LiveOrderStatus = "placed" | "preparing" | "ready" | "served";
export type LiveOrderItem = { id: string; name: string; price: number; qty: number };
export type LiveOrder = {
  id: string;
  number: number;
  table: number;
  customerName: string;
  items: LiveOrderItem[];
  subtotal: number;
  percent: number;
  usedReward: boolean;
  discount: number;
  total: number;
  status: LiveOrderStatus;
  placedAt: number;
  spin: boolean;          // ordered enough for a spin of the treat wheel
  prize?: string;         // what the wheel gave, once they spun
  prizeGiven?: boolean;
};

type SampleOrderPlan = {
  number: number; table: number; customerName: string; minutesAgo: number; status: LiveOrderStatus;
  lines: [itemId: string, qty: number][]; hasStarReward?: boolean; prize?: string;
};

const SAMPLE_ORDER_PLANS: SampleOrderPlan[] = [
  { number: 101, table: 6, customerName: "Vikram", minutesAgo: 46, status: "served", lines: [["mac-and-cheese", 1], ["vietnamese-coffee", 1]], hasStarReward: true },
  { number: 102, table: 2, customerName: "Meera", minutesAgo: 39, status: "served", lines: [["classic-veg-burger", 1], ["cold-coffee-milk-shake", 1]] },
  { number: 103, table: 5, customerName: "Rohan", minutesAgo: 31, status: "ready", lines: [["penne-alfredo", 1], ["cheesy-garlic-bread", 1], ["iced-americano", 2]] },
  { number: 104, table: 8, customerName: "Arjun", minutesAgo: 18, status: "preparing", prize: PRIZES[2],
    lines: [["desi-paneer-tikka-pide", 3], ["loaded-nachos-with-tomato-salsa-and-sour-cream", 2], ["pink-sauce-pasta", 3], ["social-crust-ice-latte", 4], ["churros", 3]] },
  { number: 105, table: 4, customerName: "Sneha", minutesAgo: 13, status: "preparing", lines: [["hot-mocha", 1], ["waffle", 1]] },
  { number: 106, table: 3, customerName: "Ananya", minutesAgo: 9, status: "preparing", lines: [["spanish-latte", 2], ["mediterranean-croissant", 1]] },
  { number: 107, table: 5, customerName: "Rohan", minutesAgo: 6, status: "placed", lines: [["chocolate-affogato", 1], ["biscoff-cheesecake", 1]] },
  { number: 108, table: 1, customerName: "Priya", minutesAgo: 3, status: "placed", lines: [["classic-matcha", 1], ["pancake", 1]] },
  { number: 109, table: 9, customerName: "Karan", minutesAgo: 1, status: "placed", lines: [["latte", 2], ["cookie-of-the-day", 2]] },
];

export function makeSampleLiveOrders(now: number): LiveOrder[] {
  // Order numbers carry on from the sample history (plan 101 = the first order after it)
  const historyOrders = sampleHistoryStore.read().orders;
  const firstNumber = historyOrders[historyOrders.length - 1].number + 1;
  return SAMPLE_ORDER_PLANS.map((plan) => {
    const items = plan.lines.map(([itemId, qty]) => {
      const menuItem = MENU.find((item) => item.id === itemId);
      if (!menuItem) throw new Error(`Sample order uses "${itemId}", which is not on the menu any more.`);
      return { id: menuItem.id, name: String(menuItem.name), price: Number(menuItem.price), qty };
    });
    const subtotal = items.reduce((sum, item) => sum + item.price * item.qty, 0);
    const { percent, usedReward, discount } = discountFor(subtotal, plan.hasStarReward ? 1 : 0);
    return {
      id: `sample-${plan.number}`,
      number: firstNumber + plan.number - 101,
      table: plan.table,
      customerName: plan.customerName,
      items, subtotal, percent, usedReward, discount,
      total: subtotal - discount,
      status: plan.status,
      placedAt: now - plan.minutesAgo * 60_000,
      spin: subtotal >= SPIN_MIN_ORDER,
      prize: plan.prize,
      prizeGiven: plan.status === "served",
    };
  });
}

/* One shared copy of today's sample orders while the admin is open, so Live orders, Tables and the
   Dashboard show the same thing. Supabase replaces this with the real orders table. */
type SampleLiveState = { orders: LiveOrder[]; tableClearedAt: Record<number, number> };
let sampleLiveState: SampleLiveState | null = null;
const sampleLiveListeners = new Set<() => void>();
const readSampleLiveState = () => (sampleLiveState ??= { orders: makeSampleLiveOrders(Date.now()), tableClearedAt: {} });
const listenToSampleLiveState = (listener: () => void) => { sampleLiveListeners.add(listener); return () => sampleLiveListeners.delete(listener); };

export function useSampleLiveState() {
  return useSyncExternalStore(listenToSampleLiveState, readSampleLiveState);
}
export function changeSampleLiveState(change: (current: SampleLiveState) => SampleLiveState) {
  sampleLiveState = change(readSampleLiveState());
  sampleLiveListeners.forEach((listener) => listener());
}
