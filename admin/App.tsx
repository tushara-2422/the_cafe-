/* Shows the login until staff log in, then the admin page from the address (#/live-orders, #/menu …). */
import "./admin-tokens.css";
import "./admin-theme.css";
import { useEffect, useState, type ComponentType } from "react";
import { AdminLayout } from "./layout/AdminLayout";
import { ADMIN_PAGES, type AdminPageKey } from "./layout/AdminSidebar";
import { AdminLoginPage } from "./login/AdminLoginPage";
import { DashboardPage } from "./dashboard/DashboardPage";
import { LiveOrdersPage } from "./live-orders/LiveOrdersPage";
import { TablesPage } from "./tables/TablesPage";
import { PaymentsPage } from "./payments/PaymentsPage";
import { RefundsPage } from "./refunds/RefundsPage";
import { MenuPage } from "./menu/MenuPage";
import { OffersPage } from "./offers/OffersPage";
import { CustomersPage } from "./customers/CustomersPage";
import { ReportsPage } from "./reports/ReportsPage";
import { StaffPage } from "./staff/StaffPage";
import { RolesPage } from "./roles/RolesPage";
import { SettingsPage } from "./settings/SettingsPage";

// Each sidebar page and, when it has a search box, the hint shown in it
const PAGE_CONTENT: Record<AdminPageKey, { Page: ComponentType<{ searchText: string }>; searchPlaceholder?: string }> = {
  dashboard: { Page: DashboardPage },
  "live-orders": { Page: LiveOrdersPage, searchPlaceholder: "Table, order no. or item…" },
  tables: { Page: TablesPage, searchPlaceholder: "Table number or guest…" },
  payments: { Page: PaymentsPage, searchPlaceholder: "Order no., table or customer…" },
  refunds: { Page: RefundsPage, searchPlaceholder: "Order no., customer or problem…" },
  menu: { Page: MenuPage, searchPlaceholder: "Item or category…" },
  offers: { Page: OffersPage },
  customers: { Page: CustomersPage, searchPlaceholder: "Name or phone…" },
  reports: { Page: ReportsPage },
  staff: { Page: StaffPage, searchPlaceholder: "Name, email or phone…" },
  roles: { Page: RolesPage },
  settings: { Page: SettingsPage },
};

// Demo login: remembered only in this browser tab. Supabase login replaces this.
const DEMO_SESSION_KEY = "kaapi-admin-demo-session";
function readDemoSession() {
  try { return sessionStorage.getItem(DEMO_SESSION_KEY) === "logged-in"; } catch { return false; }
}
function saveDemoSession(isLoggedIn: boolean) {
  try {
    if (isLoggedIn) sessionStorage.setItem(DEMO_SESSION_KEY, "logged-in");
    else sessionStorage.removeItem(DEMO_SESSION_KEY);
  } catch { /* private window: the login just isn't remembered */ }
}

function readPageFromAddress(): AdminPageKey {
  const key = window.location.hash.replace(/^#\/?/, "");
  return ADMIN_PAGES.find((page) => page.key === key)?.key ?? "dashboard";
}

export function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(readDemoSession);
  const [activePageKey, setActivePageKey] = useState<AdminPageKey>(readPageFromAddress);
  const [searchText, setSearchText] = useState(""); // cleared when you change page

  useEffect(() => {
    const followAddress = () => { setActivePageKey(readPageFromAddress()); setSearchText(""); };
    window.addEventListener("hashchange", followAddress);
    return () => window.removeEventListener("hashchange", followAddress);
  }, []);

  const activePage = ADMIN_PAGES.find((page) => page.key === activePageKey) ?? ADMIN_PAGES[0];

  useEffect(() => {
    document.title = isLoggedIn ? `${activePage.label} · Social Crust Admin` : "Log in · Social Crust Admin";
    window.scrollTo({ top: 0 });
  }, [activePage, isLoggedIn]);

  function logIn() { saveDemoSession(true); setIsLoggedIn(true); }
  function logOut() { saveDemoSession(false); setIsLoggedIn(false); }

  if (!isLoggedIn) return <AdminLoginPage onLoggedIn={logIn} />;
  const { Page, searchPlaceholder } = PAGE_CONTENT[activePage.key];

  return (
    <AdminLayout
      activePageKey={activePage.key}
      pageTitle={activePage.label}
      pageSubtitle={activePage.subtitle}
      searchPlaceholder={searchPlaceholder}
      searchValue={searchText}
      onSearchChange={setSearchText}
      onLogOut={logOut}
    >
      <Page key={activePage.key} searchText={searchText} />
    </AdminLayout>
  );
}
