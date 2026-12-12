/* Menu & pricing: every item with its photo, price and an Available / Sold out switch;
   add, edit and remove items; and choose the 4 "Popular drinks" shown first on the home page. */
import { useState } from "react";
import { ArrowDown, ArrowUp, Coffee, ImageOff, LayoutGrid, Pencil, Plus, Sparkles, Trash2, CircleSlash } from "lucide-react";
import { StatCard, StatCardRow } from "../components/StatCard";
import { SectionCard } from "../components/SectionCard";
import { FilterPills } from "../components/FilterPills";
import { PillSelect } from "../components/PillSelect";
import { SampleDataBadge, StatusPill } from "../components/StatusPill";
import { AdminButton } from "../components/AdminButton";
import { AdminModal, FormField, formInputClass } from "../components/AdminModal";
import { RowActionsMenu } from "../components/RowActionsMenu";
import { ToggleSwitch } from "../components/ToggleSwitch";
import { useAdminToast } from "../components/useAdminToast";
import { PageHeaderActions } from "../layout/PageHeaderActions";
import { rupees } from "../sample-data/sampleCafeHistory";
import { DRINK_CATEGORY_IDS, MENU_CATEGORIES, categoryLabel, sampleMenuStore, type AdminMenuItem } from "./sampleMenuStore";
import { MenuItemModal } from "./MenuItemModal";
import styles from "./MenuPage.module.css";

type AvailabilityFilterKey = "all" | "available" | "sold-out";

export function MenuPage({ searchText }: { searchText: string }) {
  const { items, popularIds } = sampleMenuStore.useValue();
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [availabilityFilter, setAvailabilityFilter] = useState<AvailabilityFilterKey>("all");
  const [itemBeingEdited, setItemBeingEdited] = useState<AdminMenuItem | "new" | null>(null);
  const [itemToRemove, setItemToRemove] = useState<AdminMenuItem | null>(null);
  const [popularSlotToChange, setPopularSlotToChange] = useState<number | null>(null);
  const [replacementDrinkId, setReplacementDrinkId] = useState("");
  const { toast, showToast } = useAdminToast();

  const words = searchText.trim().toLowerCase();
  const itemsInCategory = items.filter((item) => categoryFilter === "all" || item.categoryId === categoryFilter);
  const visibleItems = itemsInCategory
    .filter((item) => availabilityFilter === "all" || (availabilityFilter === "available") === item.isAvailable)
    .filter((item) => !words || item.name.toLowerCase().includes(words) || categoryLabel(item.categoryId).toLowerCase().includes(words));
  const soldOutCount = items.filter((item) => !item.isAvailable).length;
  const drinks = items.filter((item) => DRINK_CATEGORY_IDS.includes(item.categoryId));

  function saveItem(savedItem: AdminMenuItem) {
    sampleMenuStore.change((menu) => ({
      ...menu,
      items: menu.items.some((item) => item.id === savedItem.id)
        ? menu.items.map((item) => (item.id === savedItem.id ? savedItem : item))
        : [...menu.items, savedItem],
    }));
    showToast(itemBeingEdited === "new" ? `${savedItem.name} added to the menu` : `${savedItem.name} saved`);
    setItemBeingEdited(null);
  }
  function setAvailability(item: AdminMenuItem, isAvailable: boolean) {
    sampleMenuStore.change((menu) => ({ ...menu, items: menu.items.map((candidate) => (candidate.id === item.id ? { ...candidate, isAvailable } : candidate)) }));
    showToast(isAvailable ? `${item.name} is available again` : `${item.name} marked sold out`);
  }
  function removeItem(item: AdminMenuItem) {
    sampleMenuStore.change((menu) => ({
      items: menu.items.filter((candidate) => candidate.id !== item.id),
      popularIds: menu.popularIds.filter((id) => id !== item.id),
    }));
    setItemToRemove(null);
    showToast(`${item.name} removed from the menu`);
  }
  function movePopular(slot: number, direction: -1 | 1) {
    sampleMenuStore.change((menu) => {
      const popular = [...menu.popularIds];
      [popular[slot], popular[slot + direction]] = [popular[slot + direction], popular[slot]];
      return { ...menu, popularIds: popular };
    });
  }
  function replacePopular() {
    if (popularSlotToChange === null || !replacementDrinkId) return;
    sampleMenuStore.change((menu) => ({ ...menu, popularIds: menu.popularIds.map((id, slot) => (slot === popularSlotToChange ? replacementDrinkId : id)) }));
    showToast("Popular drinks updated");
    setPopularSlotToChange(null);
  }

  return (
    <>
      <PageHeaderActions>
        <AdminButton Icon={Plus} onClick={() => setItemBeingEdited("new")}>Add item</AdminButton>
      </PageHeaderActions>

      <StatCardRow>
        <StatCard label="Items on the menu" value={items.length} Icon={Coffee} note={`In ${MENU_CATEGORIES.length} categories`} />
        <StatCard label="Sold out now" value={soldOutCount} Icon={CircleSlash} isHighlighted={soldOutCount > 0} note={soldOutCount ? "Customers can't order these" : "Everything can be ordered"} />
        <StatCard label="Chef specials" value={items.filter((item) => item.note === "Chef special").length} Icon={Sparkles} note="Marked on the customer menu" />
        <StatCard label="Categories" value={MENU_CATEGORIES.length} Icon={LayoutGrid} note="Same order as the customer menu" />
      </StatCardRow>

      <SectionCard
        title="Popular drinks"
        subtitle="These 4 show first on the home page, in this order."
        badge={<SampleDataBadge />}
      >
        <ol className={styles["popular-drink-list"]}>
          {popularIds.map((id, slot) => {
            const drink = items.find((item) => item.id === id);
            return (
              <li key={`${slot}-${id}`} className={styles["popular-drink-slot"]}>
                <span className={styles["popular-drink-number"]} aria-hidden="true">{slot + 1}</span>
                {drink?.photo ? <img src={`images/${drink.photo}`} alt="" className={styles["popular-drink-photo"]} loading="lazy" /> : <span className={styles["popular-drink-photo"]} />}
                <span className={styles["popular-drink-text"]}>
                  <b>{drink?.name ?? "Removed item"}</b>
                  <span>{drink ? rupees(drink.price) : "Choose another drink"}</span>
                </span>
                <span className={styles["popular-drink-tools"]}>
                  <button type="button" className={styles["popular-drink-move-button"]} aria-label={`Move ${drink?.name} up`} disabled={slot === 0} onClick={() => movePopular(slot, -1)}>
                    <ArrowUp aria-hidden="true" strokeWidth={1.8} />
                  </button>
                  <button type="button" className={styles["popular-drink-move-button"]} aria-label={`Move ${drink?.name} down`} disabled={slot === popularIds.length - 1} onClick={() => movePopular(slot, 1)}>
                    <ArrowDown aria-hidden="true" strokeWidth={1.8} />
                  </button>
                  <AdminButton variant="secondary" isSmall onClick={() => { setPopularSlotToChange(slot); setReplacementDrinkId(id); }}>Change</AdminButton>
                </span>
              </li>
            );
          })}
        </ol>
      </SectionCard>

      <div className={styles["section-gap"]} />

      <SectionCard
        title="All menu items"
        subtitle={`${visibleItems.length} of ${items.length} items shown`}
        tools={
          <div className={styles["menu-filter-row"]}>
            <PillSelect
              label="Category"
              value={categoryFilter}
              onChange={setCategoryFilter}
              options={[
                { value: "all", label: `All categories (${items.length})` },
                ...MENU_CATEGORIES.map((category) => ({ value: category.id, label: `${category.label} (${items.filter((item) => item.categoryId === category.id).length})` })),
              ]}
            />
            <FilterPills
              groupLabel="Show items"
              activeKey={availabilityFilter}
              onChange={setAvailabilityFilter}
              options={[
                { key: "all", label: "All", count: itemsInCategory.length },
                { key: "available", label: "Available", count: itemsInCategory.filter((item) => item.isAvailable).length },
                { key: "sold-out", label: "Sold out", count: itemsInCategory.filter((item) => !item.isAvailable).length },
              ]}
            />
          </div>
        }
      >
        {visibleItems.length === 0 ? (
          <p className={styles["empty-menu-message"]}>{words ? `No items match "${searchText.trim()}".` : "No items here."}</p>
        ) : (
          <ul className={styles["menu-item-grid"]}>
            {visibleItems.map((item) => (
              <li key={item.id} className={`${styles["menu-item-card"]} ${item.isAvailable ? "" : styles["menu-item-card-sold-out"]}`}>
                <div className={styles["menu-item-photo-box"]}>
                  {item.photo
                    ? <img src={`images/${item.photo}`} alt="" loading="lazy" className={styles["menu-item-photo"]} />
                    : <span className={styles["menu-item-no-photo"]}><ImageOff aria-hidden="true" strokeWidth={1.8} />No photo yet</span>}
                  <span className={styles["menu-item-photo-tags"]}>
                    {!item.isAvailable && <StatusPill tone="red">Sold out</StatusPill>}
                    {item.note && <StatusPill tone="sage">{item.note}</StatusPill>}
                  </span>
                </div>
                <div className={styles["menu-item-body"]}>
                  <div className={styles["menu-item-title-row"]}>
                    <h3 className={styles["menu-item-name"]}>{item.name}</h3>
                    <RowActionsMenu
                      menuLabel={`${item.name} actions`}
                      actions={[
                        { label: "Edit item", Icon: Pencil, onSelect: () => setItemBeingEdited(item) },
                        { label: "Remove from menu", Icon: Trash2, isDanger: true, onSelect: () => setItemToRemove(item) },
                      ]}
                    />
                  </div>
                  <p className={styles["menu-item-category"]}>{categoryLabel(item.categoryId)}</p>
                  <div className={styles["menu-item-bottom-row"]}>
                    <b className={styles["menu-item-price"]}>{rupees(item.price)}</b>
                    <ToggleSwitch isOn={item.isAvailable} onChange={(isOn) => setAvailability(item, isOn)} label={`${item.name} available`} onText="Available" offText="Sold out" />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      {itemBeingEdited && (
        <MenuItemModal
          item={itemBeingEdited === "new" ? null : itemBeingEdited}
          existingIds={items.map((item) => item.id)}
          onSave={saveItem}
          onClose={() => setItemBeingEdited(null)}
        />
      )}

      {itemToRemove && (
        <AdminModal
          title={`Remove ${itemToRemove.name}?`}
          subtitle="It disappears from the customer menu. Past orders keep it."
          onClose={() => setItemToRemove(null)}
          footer={
            <>
              <AdminButton variant="secondary" onClick={() => setItemToRemove(null)}>Cancel</AdminButton>
              <AdminButton variant="danger" onClick={() => removeItem(itemToRemove)}>Remove</AdminButton>
            </>
          }
        >
          <p>If it's only out for today, mark it <b>Sold out</b> instead.</p>
        </AdminModal>
      )}

      {popularSlotToChange !== null && (
        <AdminModal
          title={`Change popular drink ${popularSlotToChange + 1}`}
          onClose={() => setPopularSlotToChange(null)}
          onSubmit={replacePopular}
          footer={
            <>
              <AdminButton variant="secondary" onClick={() => setPopularSlotToChange(null)}>Cancel</AdminButton>
              <AdminButton type="submit">Use this drink</AdminButton>
            </>
          }
        >
          <FormField label="Drink" htmlFor="popular-drink-choice">
            <select id="popular-drink-choice" className={formInputClass} value={replacementDrinkId} onChange={(event) => setReplacementDrinkId(event.target.value)}>
              {DRINK_CATEGORY_IDS.map((categoryId) => (
                <optgroup key={categoryId} label={categoryLabel(categoryId)}>
                  {drinks.filter((drink) => drink.categoryId === categoryId).map((drink) => (
                    <option key={drink.id} value={drink.id} disabled={popularIds.includes(drink.id) && drink.id !== popularIds[popularSlotToChange]}>
                      {drink.name} · {rupees(drink.price)}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </FormField>
        </AdminModal>
      )}
      {toast}
    </>
  );
}
