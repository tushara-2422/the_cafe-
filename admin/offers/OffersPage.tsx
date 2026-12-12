/* Offers: the three ways customers save today, all from menu-data.js —
   bill offers (5% off from ₹1,000, 10% off from ₹2,000), star rewards, and the treat wheel for big orders.
   Changes here stay in the admin until Supabase is connected; her site still reads menu-data.js. */
import { useState } from "react";
import { Disc3, Gift, Pencil, Percent, Plus, Star, TicketPercent, Trash2, X } from "lucide-react";
import { OFFERS, PRIZES, REWARD_PERCENT, SPIN_MIN_ORDER, STARS_NEEDED, STAR_MIN_ORDER } from "../../menu-data.js";
import { StatCard, StatCardRow } from "../components/StatCard";
import { SectionCard } from "../components/SectionCard";
import { SampleDataBadge } from "../components/StatusPill";
import { DataTable } from "../components/DataTable";
import { RowActionsMenu } from "../components/RowActionsMenu";
import { ToggleSwitch } from "../components/ToggleSwitch";
import { AdminButton } from "../components/AdminButton";
import { AdminModal, FormField, ModalSection, formInputClass, formTwoColumnClass } from "../components/AdminModal";
import { useAdminToast } from "../components/useAdminToast";
import { createSampleStore } from "../sample-data/sampleStore";
import { rupees, sampleHistoryStore } from "../sample-data/sampleCafeHistory";
import styles from "./OffersPage.module.css";

type BillOffer = { id: string; minSpend: number; percent: number; isOn: boolean };
type StarRules = { starsNeeded: number; minOrder: number; rewardPercent: number };
type TreatWheel = { minOrder: number; prizes: string[]; isOn: boolean };

const sampleOffersStore = createSampleStore(() => ({
  billOffers: OFFERS.map(([minSpend, percent]): BillOffer => ({ id: `offer-${minSpend}`, minSpend, percent, isOn: true })),
  starRules: { starsNeeded: STARS_NEEDED, minOrder: STAR_MIN_ORDER, rewardPercent: REWARD_PERCENT } as StarRules,
  treatWheel: { minOrder: SPIN_MIN_ORDER, prizes: [...PRIZES], isOn: true } as TreatWheel,
}));

const wholeNumberIn = (text: string, min: number, max: number) => {
  const value = Number(text);
  return text.trim() !== "" && Number.isInteger(value) && value >= min && value <= max ? value : null;
};

export function OffersPage() {
  const { billOffers, starRules, treatWheel } = sampleOffersStore.useValue();
  const { orders } = sampleHistoryStore.useValue();
  const [offerBeingEdited, setOfferBeingEdited] = useState<BillOffer | "new" | null>(null);
  const [isStarRulesOpen, setIsStarRulesOpen] = useState(false);
  const [isWheelOpen, setIsWheelOpen] = useState(false);
  const { toast, showToast } = useAdminToast();

  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
  const ordersThisMonth = orders.filter((order) => order.placedAt >= monthStart);
  const sortedOffers = [...billOffers].sort((a, b) => a.minSpend - b.minSpend);

  function changeOffers(update: (offers: BillOffer[]) => BillOffer[]) {
    sampleOffersStore.change((current) => ({ ...current, billOffers: update(current.billOffers) }));
  }
  function saveOffer(offer: BillOffer) {
    changeOffers((offers) => (offers.some((candidate) => candidate.id === offer.id) ? offers.map((candidate) => (candidate.id === offer.id ? offer : candidate)) : [...offers, offer]));
    showToast(`${offer.percent}% off from ${rupees(offer.minSpend)} saved`);
    setOfferBeingEdited(null);
  }

  return (
    <>
      <StatCardRow>
        <StatCard label="Discounts given" value={rupees(ordersThisMonth.reduce((sum, order) => sum + order.discount, 0))} Icon={TicketPercent} note="This month, all offers" />
        <StatCard label="Bill offers used" value={ordersThisMonth.filter((order) => order.percent > 0 && !order.usedReward).length} Icon={Percent} note="Orders this month" />
        <StatCard label="Star rewards used" value={ordersThisMonth.filter((order) => order.usedReward).length} Icon={Star} note={`${starRules.rewardPercent}% off each`} />
        <StatCard label="Wheel spins" value={ordersThisMonth.filter((order) => order.subtotal >= treatWheel.minOrder).length} Icon={Disc3} note={`Orders of ${rupees(treatWheel.minOrder)} or more`} />
      </StatCardRow>

      <SectionCard
        title="Bill offers"
        subtitle="Money off when the order is big enough. Only the biggest offer that fits is given, and a star reward replaces it; they never add up."
        badge={<SampleDataBadge />}
        tools={<AdminButton Icon={Plus} isSmall onClick={() => setOfferBeingEdited("new")}>Add offer</AdminButton>}
      >
        <DataTable
          caption="Bill offers"
          rows={sortedOffers}
          rowKey={(offer) => offer.id}
          emptyMessage="No bill offers. Add one to give money off big orders."
          columns={[
            { key: "offer", header: "Offer", isMainColumn: true, render: (offer) => <b>{offer.percent}% off</b> },
            { key: "when", header: "When", render: (offer) => `Order of ${rupees(offer.minSpend)} or more` },
            { key: "used", header: "Used this month", align: "end", render: (offer) => ordersThisMonth.filter((order) => !order.usedReward && order.percent === offer.percent).length },
            {
              key: "on", header: "On / off", render: (offer) => (
                <ToggleSwitch
                  isOn={offer.isOn} label={`${offer.percent}% off offer on`} onText="On" offText="Off"
                  onChange={(isOn) => { changeOffers((offers) => offers.map((candidate) => (candidate.id === offer.id ? { ...candidate, isOn } : candidate))); showToast(`${offer.percent}% off turned ${isOn ? "on" : "off"}`); }}
                />
              ),
            },
            {
              key: "actions", header: "", render: (offer) => (
                <RowActionsMenu
                  menuLabel={`${offer.percent}% off offer actions`}
                  actions={[
                    { label: "Edit offer", Icon: Pencil, onSelect: () => setOfferBeingEdited(offer) },
                    { label: "Remove offer", Icon: Trash2, isDanger: true, onSelect: () => { changeOffers((offers) => offers.filter((candidate) => candidate.id !== offer.id)); showToast(`${offer.percent}% off removed`); } },
                  ]}
                />
              ),
            },
          ]}
        />
      </SectionCard>

      <div className={styles["offer-card-grid"]}>
        <SectionCard title="Star rewards" subtitle="Brings regulars back every month." tools={<AdminButton variant="secondary" Icon={Pencil} isSmall onClick={() => setIsStarRulesOpen(true)}>Edit rules</AdminButton>}>
          <dl className={styles["offer-fact-list"]}>
            <div><dt>Stars for a reward</dt><dd>{starRules.starsNeeded} in one month</dd></div>
            <div><dt>An order earns a star from</dt><dd>{rupees(starRules.minOrder)}</dd></div>
            <div><dt>The reward</dt><dd>{starRules.rewardPercent}% off one order</dd></div>
          </dl>
          <p className={styles["offer-rule-note"]}>Stars restart on the 1st of each month. Rewards don't run out.</p>
        </SectionCard>

        <SectionCard
          title="Treat wheel"
          subtitle="Big orders get one spin. Every spin wins a free treat."
          tools={<AdminButton variant="secondary" Icon={Pencil} isSmall onClick={() => setIsWheelOpen(true)}>Edit wheel</AdminButton>}
        >
          <dl className={styles["offer-fact-list"]}>
            <div><dt>One spin for orders from</dt><dd>{rupees(treatWheel.minOrder)}</dd></div>
            <div><dt>Wheel is</dt><dd>{treatWheel.isOn ? "On" : "Off"}</dd></div>
          </dl>
          <ul className={styles["prize-chip-list"]} aria-label="Treats on the wheel">
            {treatWheel.prizes.map((prize) => <li key={prize}><Gift aria-hidden="true" strokeWidth={1.8} />{prize}</li>)}
          </ul>
        </SectionCard>
      </div>

      {offerBeingEdited && (
        <BillOfferModal
          offer={offerBeingEdited === "new" ? null : offerBeingEdited}
          otherOffers={billOffers.filter((offer) => offerBeingEdited === "new" || offer.id !== offerBeingEdited.id)}
          onSave={saveOffer}
          onClose={() => setOfferBeingEdited(null)}
        />
      )}
      {isStarRulesOpen && (
        <StarRulesModal
          rules={starRules}
          onSave={(rules) => { sampleOffersStore.change((current) => ({ ...current, starRules: rules })); setIsStarRulesOpen(false); showToast("Star reward rules saved"); }}
          onClose={() => setIsStarRulesOpen(false)}
        />
      )}
      {isWheelOpen && (
        <TreatWheelModal
          wheel={treatWheel}
          onSave={(wheel) => { sampleOffersStore.change((current) => ({ ...current, treatWheel: wheel })); setIsWheelOpen(false); showToast("Treat wheel saved"); }}
          onClose={() => setIsWheelOpen(false)}
        />
      )}
      {toast}
    </>
  );
}

function BillOfferModal({ offer, otherOffers, onSave, onClose }: { offer: BillOffer | null; otherOffers: BillOffer[]; onSave: (offer: BillOffer) => void; onClose: () => void }) {
  const [minSpendText, setMinSpendText] = useState(offer ? String(offer.minSpend) : "");
  const [percentText, setPercentText] = useState(offer ? String(offer.percent) : "");
  const [errors, setErrors] = useState<Partial<Record<"min" | "percent", string>>>({});

  function save() {
    const minSpend = wholeNumberIn(minSpendText, 100, 100_000);
    const percent = wholeNumberIn(percentText, 1, 50);
    const nextErrors: typeof errors = {};
    if (minSpend === null) nextErrors.min = "Enter an amount from ₹100 to ₹1,00,000.";
    else if (otherOffers.some((other) => other.minSpend === minSpend)) nextErrors.min = "There's already an offer from this amount.";
    if (percent === null) nextErrors.percent = "Enter a number from 1 to 50.";
    setErrors(nextErrors);
    if (nextErrors.min || nextErrors.percent) { document.getElementById(nextErrors.min ? "offer-min-spend" : "offer-percent")?.focus(); return; }
    onSave({ id: offer?.id ?? `offer-${minSpend}`, minSpend: minSpend!, percent: percent!, isOn: offer?.isOn ?? true });
  }

  return (
    <AdminModal
      title={offer ? "Edit bill offer" : "Add a bill offer"}
      onClose={onClose}
      onSubmit={save}
      footer={<><AdminButton variant="secondary" onClick={onClose}>Cancel</AdminButton><AdminButton type="submit">{offer ? "Save offer" : "Add offer"}</AdminButton></>}
    >
      <div className={formTwoColumnClass}>
        <FormField label="Order of at least (₹)" htmlFor="offer-min-spend" error={errors.min} hint="Before any discount.">
          <input id="offer-min-spend" className={formInputClass} inputMode="numeric" value={minSpendText} onChange={(event) => setMinSpendText(event.target.value.replace(/[^\d]/g, ""))} aria-invalid={Boolean(errors.min)} autoComplete="off" />
        </FormField>
        <FormField label="Money off (%)" htmlFor="offer-percent" error={errors.percent}>
          <input id="offer-percent" className={formInputClass} inputMode="numeric" value={percentText} onChange={(event) => setPercentText(event.target.value.replace(/[^\d]/g, ""))} aria-invalid={Boolean(errors.percent)} autoComplete="off" />
        </FormField>
      </div>
    </AdminModal>
  );
}

function StarRulesModal({ rules, onSave, onClose }: { rules: StarRules; onSave: (rules: StarRules) => void; onClose: () => void }) {
  const [starsText, setStarsText] = useState(String(rules.starsNeeded));
  const [minOrderText, setMinOrderText] = useState(String(rules.minOrder));
  const [rewardText, setRewardText] = useState(String(rules.rewardPercent));
  const [errors, setErrors] = useState<Partial<Record<"stars" | "min" | "reward", string>>>({});

  function save() {
    const starsNeeded = wholeNumberIn(starsText, 2, 20), minOrder = wholeNumberIn(minOrderText, 0, 5000), rewardPercent = wholeNumberIn(rewardText, 5, 100);
    const nextErrors: typeof errors = {};
    if (starsNeeded === null) nextErrors.stars = "Enter a number from 2 to 20.";
    if (minOrder === null) nextErrors.min = "Enter an amount from ₹0 to ₹5,000.";
    if (rewardPercent === null) nextErrors.reward = "Enter a number from 5 to 100.";
    setErrors(nextErrors);
    const firstError = (["stars", "min", "reward"] as const).find((field) => nextErrors[field]);
    if (firstError) { document.getElementById(`star-rules-${firstError}`)?.focus(); return; }
    onSave({ starsNeeded: starsNeeded!, minOrder: minOrder!, rewardPercent: rewardPercent! });
  }

  return (
    <AdminModal
      title="Star reward rules"
      subtitle="New rules count from the next order. Stars already earned stay."
      onClose={onClose}
      onSubmit={save}
      footer={<><AdminButton variant="secondary" onClick={onClose}>Cancel</AdminButton><AdminButton type="submit">Save rules</AdminButton></>}
    >
      <ModalSection number={1} title="Earning stars">
        <div className={formTwoColumnClass}>
          <FormField label="Stars for a reward" htmlFor="star-rules-stars" error={errors.stars} hint="In one calendar month.">
            <input id="star-rules-stars" className={formInputClass} inputMode="numeric" value={starsText} onChange={(event) => setStarsText(event.target.value.replace(/[^\d]/g, ""))} aria-invalid={Boolean(errors.stars)} autoComplete="off" />
          </FormField>
          <FormField label="Order needed for a star (₹)" htmlFor="star-rules-min" error={errors.min} hint="After discounts.">
            <input id="star-rules-min" className={formInputClass} inputMode="numeric" value={minOrderText} onChange={(event) => setMinOrderText(event.target.value.replace(/[^\d]/g, ""))} aria-invalid={Boolean(errors.min)} autoComplete="off" />
          </FormField>
        </div>
      </ModalSection>
      <ModalSection number={2} title="The reward">
        <FormField label="Money off one order (%)" htmlFor="star-rules-reward" error={errors.reward}>
          <input id="star-rules-reward" className={formInputClass} inputMode="numeric" value={rewardText} onChange={(event) => setRewardText(event.target.value.replace(/[^\d]/g, ""))} aria-invalid={Boolean(errors.reward)} autoComplete="off" />
        </FormField>
      </ModalSection>
    </AdminModal>
  );
}

function TreatWheelModal({ wheel, onSave, onClose }: { wheel: TreatWheel; onSave: (wheel: TreatWheel) => void; onClose: () => void }) {
  const [minOrderText, setMinOrderText] = useState(String(wheel.minOrder));
  const [prizes, setPrizes] = useState(wheel.prizes);
  const [isOn, setIsOn] = useState(wheel.isOn);
  const [newPrize, setNewPrize] = useState("");
  const [errors, setErrors] = useState<Partial<Record<"min" | "prize", string>>>({});

  function addPrize() {
    const prize = newPrize.trim();
    const showPrizeError = (message: string) => { setErrors({ ...errors, prize: message }); document.getElementById("wheel-new-prize")?.focus(); };
    if (!prize) { showPrizeError("Write the treat's name."); return; }
    if (prizes.some((existing) => existing.toLowerCase() === prize.toLowerCase())) { showPrizeError("That treat is already on the wheel."); return; }
    if (prizes.length >= 12) { showPrizeError("The wheel holds up to 12 treats."); return; }
    setPrizes([...prizes, prize]);
    setNewPrize("");
    setErrors({ ...errors, prize: undefined });
  }
  function save() {
    const minOrder = wholeNumberIn(minOrderText, 500, 100_000);
    const nextErrors: typeof errors = {};
    if (minOrder === null) nextErrors.min = "Enter an amount from ₹500 to ₹1,00,000.";
    if (prizes.length < 2) nextErrors.prize = "Keep at least 2 treats on the wheel.";
    setErrors(nextErrors);
    if (nextErrors.min || nextErrors.prize) { document.getElementById(nextErrors.min ? "wheel-min-order" : "wheel-new-prize")?.focus(); return; }
    onSave({ minOrder: minOrder!, prizes, isOn });
  }

  return (
    <AdminModal
      title="Treat wheel"
      onClose={onClose}
      onSubmit={save}
      footer={<><AdminButton variant="secondary" onClick={onClose}>Cancel</AdminButton><AdminButton type="submit">Save wheel</AdminButton></>}
    >
      <ModalSection number={1} title="Who gets a spin">
        <FormField label="Orders from (₹)" htmlFor="wheel-min-order" error={errors.min} hint="Before any discount. One spin per order.">
          <input id="wheel-min-order" className={formInputClass} inputMode="numeric" value={minOrderText} onChange={(event) => setMinOrderText(event.target.value.replace(/[^\d]/g, ""))} aria-invalid={Boolean(errors.min)} autoComplete="off" />
        </FormField>
        <ToggleSwitch isOn={isOn} onChange={setIsOn} label="Treat wheel on" onText="Wheel is on" offText="Wheel is off" />
      </ModalSection>
      <ModalSection number={2} title="Treats on the wheel" note="Every spin wins one of these. Each has the same chance.">
        <ul className={styles["prize-chip-list"]}>
          {prizes.map((prize) => (
            <li key={prize}>
              {prize}
              <button type="button" className={styles["prize-remove-button"]} aria-label={`Remove ${prize}`} onClick={() => setPrizes(prizes.filter((existing) => existing !== prize))}>
                <X aria-hidden="true" strokeWidth={2} />
              </button>
            </li>
          ))}
        </ul>
        <div className={styles["prize-add-row"]}>
          <FormField label="Add a treat" htmlFor="wheel-new-prize" error={errors.prize}>
            <input
              id="wheel-new-prize" className={formInputClass} value={newPrize} maxLength={30} autoComplete="off" aria-invalid={Boolean(errors.prize)}
              onChange={(event) => setNewPrize(event.target.value)}
              onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addPrize(); } }}
            />
          </FormField>
          <AdminButton variant="secondary" Icon={Plus} onClick={addPrize}>Add</AdminButton>
        </div>
      </ModalSection>
    </AdminModal>
  );
}
