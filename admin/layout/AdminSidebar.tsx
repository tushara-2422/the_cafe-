/* The left menu: Social Crust logo, the admin pages in groups, and who is logged in. */
import {
  Armchair, ChartColumn, CircleArrowLeft, ClipboardList, Coffee, CreditCard, LayoutDashboard,
  LogOut, Settings, ShieldCheck, TicketPercent, UserRound, UsersRound, type LucideIcon,
} from "lucide-react";
import styles from "./AdminSidebar.module.css";

export type AdminPageKey =
  | "dashboard" | "live-orders" | "tables" | "payments" | "refunds"
  | "menu" | "offers" | "customers" | "reports" | "staff" | "roles" | "settings";

type AdminPage = { key: AdminPageKey; label: string; subtitle: string; Icon: LucideIcon };

export const ADMIN_NAV_GROUPS: { heading: string; pages: AdminPage[] }[] = [
  { heading: "Overview", pages: [
    { key: "dashboard", label: "Dashboard", subtitle: "Today at the cafe, at a glance", Icon: LayoutDashboard },
  ] },
  { heading: "Service", pages: [
    { key: "live-orders", label: "Live orders", subtitle: "Every order as it comes in, table by table", Icon: ClipboardList },
    { key: "tables", label: "Tables", subtitle: "Who is sitting where, and each table's ordering link", Icon: Armchair },
    { key: "payments", label: "Payments", subtitle: "Every bill: paid, waiting to pay or refunded", Icon: CreditCard },
    { key: "refunds", label: "Refunds & complaints", subtitle: "Cancelled orders, refunds and customer issues", Icon: CircleArrowLeft },
  ] },
  { heading: "Menu", pages: [
    { key: "menu", label: "Menu & pricing", subtitle: "Items, prices, photos and what is sold out", Icon: Coffee },
    { key: "offers", label: "Offers", subtitle: "Discounts, stars and the treat wheel", Icon: TicketPercent },
  ] },
  { heading: "Business", pages: [
    { key: "customers", label: "Customers", subtitle: "Everyone who orders at Social Crust", Icon: UserRound },
    { key: "reports", label: "Reports", subtitle: "Sales, best sellers and busy hours", Icon: ChartColumn },
    { key: "staff", label: "Staff", subtitle: "Your team and their logins", Icon: UsersRound },
  ] },
  { heading: "System", pages: [
    { key: "roles", label: "Roles & permissions", subtitle: "Who can see and change what", Icon: ShieldCheck },
    { key: "settings", label: "Settings", subtitle: "Cafe details, tables and the kitchen PIN", Icon: Settings },
  ] },
];

export const ADMIN_PAGES = ADMIN_NAV_GROUPS.flatMap((group) => group.pages);

/* The cafe logo, the same picture as on the customer site (public/images/logo.png) */
export function BrandLogo() {
  return <img src="images/logo.png" alt="" width="450" height="450" />;
}

type AdminSidebarProps = {
  activePageKey: AdminPageKey;
  isOpenOnPhone: boolean;
  onNavigate: () => void;
  onLogOut: () => void;
};

export function AdminSidebar({ activePageKey, isOpenOnPhone, onNavigate, onLogOut }: AdminSidebarProps) {
  return (
    <aside
      id="admin-sidebar"
      className={`${styles["admin-sidebar"]} ${isOpenOnPhone ? styles["admin-sidebar-open-on-phone"] : ""}`}
      aria-label="Admin menu"
    >
      <a href="#/dashboard" className={styles["sidebar-brand-link"]} onClick={onNavigate} title="Social Crust Admin">
        <span className={styles["sidebar-brand-badge"]}><BrandLogo /></span>
        <span className={styles["sidebar-brand-text"]}>
          <b className={styles["sidebar-brand-name"]}>Social Crust</b>
          <small className={styles["sidebar-brand-tag"]}>Admin</small>
        </span>
      </a>

      <nav className={styles["sidebar-nav"]}>
        {ADMIN_NAV_GROUPS.map((group) => (
          <div key={group.heading} className={styles["sidebar-nav-group"]}>
            <h2 className={styles["sidebar-nav-group-heading"]}>{group.heading}</h2>
            <ul>
              {group.pages.map(({ key, label, Icon }) => {
                const isActive = key === activePageKey;
                return (
                  <li key={key}>
                    <a
                      href={`#/${key}`}
                      className={`${styles["sidebar-nav-link"]} ${isActive ? styles["sidebar-nav-link-active"] : ""}`}
                      aria-current={isActive ? "page" : undefined}
                      title={label}
                      onClick={onNavigate}
                    >
                      <Icon aria-hidden="true" strokeWidth={1.8} />
                      <span className={styles["sidebar-nav-link-label"]}>{label}</span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Sample person until the real staff login (Supabase) is connected */}
      <div className={styles["sidebar-user-card"]} title="Owner, full access">
        <span className={styles["sidebar-user-avatar"]} aria-hidden="true">O</span>
        <span className={styles["sidebar-user-text"]}>
          <b className={styles["sidebar-user-name"]}>Owner</b>
          <small className={styles["sidebar-user-role"]}>Full access</small>
        </span>
        <button type="button" className={styles["sidebar-logout-button"]} onClick={onLogOut} aria-label="Log out" title="Log out">
          <LogOut aria-hidden="true" strokeWidth={1.8} />
        </button>
      </div>
    </aside>
  );
}
