/* Staff and what each role can do. Sample people until Supabase login is connected;
   then each person here gets a real login (email + password) and the role decides what they see. */
import type { AdminPageKey } from "../layout/AdminSidebar";
import { createSampleStore } from "../sample-data/sampleStore";

export type StaffRole = "owner" | "cashier" | "kitchen";
export type AccessLevel = "none" | "see" | "change";
export type StaffMember = {
  id: string;
  name: string;
  email: string;
  phone: string;       // 10 digits, or "" if not given
  role: StaffRole;
  hasAccess: boolean;  // off = can't log in, but stays on the list
  lastLogin: number | null;
  isYou?: boolean;
};

export const STAFF_ROLES: { key: StaffRole; label: string; description: string }[] = [
  { key: "owner", label: "Owner", description: "Everything, including prices, refunds, staff and settings." },
  { key: "cashier", label: "Cashier / Waiter", description: "Takes orders to tables, marks bills paid, writes down complaints." },
  { key: "kitchen", label: "Kitchen", description: "Sees new orders and marks them preparing and ready." },
];
export const roleLabel = (role: StaffRole) => STAFF_ROLES.find((option) => option.key === role)!.label;

// Owner always has full access; these are the defaults for the other two roles
export type RolePermissions = Record<Exclude<StaffRole, "owner">, Record<AdminPageKey, AccessLevel>>;
export const DEFAULT_PERMISSIONS: RolePermissions = {
  cashier: {
    dashboard: "see", "live-orders": "change", tables: "change", payments: "change", refunds: "change",
    menu: "see", offers: "none", customers: "see", reports: "none", staff: "none", roles: "none", settings: "none",
  },
  kitchen: {
    dashboard: "none", "live-orders": "change", tables: "none", payments: "none", refunds: "none",
    menu: "see", offers: "none", customers: "none", reports: "none", staff: "none", roles: "none", settings: "none",
  },
};

// Things only the owner can do, whatever the table says
export const OWNER_ONLY_ACTIONS = [
  "Change menu prices, add or remove items",
  "Give refunds",
  "Add, change or remove staff",
  "Change roles and permissions",
  "Change offers, star rewards and the treat wheel",
  "Change settings and the kitchen PIN",
  "Download sales reports",
];

const HOUR = 60 * 60 * 1000;
export const sampleStaffStore = createSampleStore(() => {
  const now = Date.now();
  const staff: StaffMember[] = [
    { id: "staff-1", name: "Cafe owner", email: "owner@example.com", phone: "9845012345", role: "owner", hasAccess: true, lastLogin: now - 5 * 60_000, isYou: true },
    { id: "staff-2", name: "Arun", email: "arun@example.com", phone: "9886023456", role: "cashier", hasAccess: true, lastLogin: now - 2 * HOUR },
    { id: "staff-3", name: "Fathima", email: "fathima@example.com", phone: "9741034567", role: "cashier", hasAccess: true, lastLogin: now - 26 * HOUR },
    { id: "staff-4", name: "Ravi", email: "ravi@example.com", phone: "", role: "kitchen", hasAccess: true, lastLogin: now - 3 * HOUR },
    { id: "staff-5", name: "Manju", email: "manju@example.com", phone: "9902045678", role: "kitchen", hasAccess: true, lastLogin: now - 50 * HOUR },
    { id: "staff-6", name: "Deepak", email: "deepak@example.com", phone: "9845156789", role: "cashier", hasAccess: false, lastLogin: now - 30 * 24 * HOUR },
  ];
  return { staff, permissions: DEFAULT_PERMISSIONS };
});
