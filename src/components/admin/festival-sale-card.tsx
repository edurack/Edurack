import { SaleTicket } from "@/components/festival/year-end";
import { useEffect, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { IconLoader2 as Loader2, IconAlertCircle as AlertCircle } from "@tabler/icons-react";
import { getFestivalSettings, saveFestivalSettings } from "@/server-functions/festival";
import {
  DEFAULT_FESTIVAL_SETTINGS,
  FESTIVAL_THEMES,
  MAX_FESTIVAL_DISCOUNT,
  MIN_FESTIVAL_DISCOUNT,
  THEMES,
  festivalEndLabel,
  isFestivalActive,
  type FestivalSettings,
  type FestivalTheme,
} from "@/lib/festival";

type AdminUser = { getIdToken: () => Promise<string> };

const IST_OFFSET_MS = 330 * 60_000;
/** epoch ms → "YYYY-MM-DDTHH:mm" in India time, for <input type="datetime-local"> */
const toIstInput = (ms: number) => new Date(ms + IST_OFFSET_MS).toISOString().slice(0, 16);
/** "YYYY-MM-DDTHH:mm" read as India time → epoch ms (NaN if empty) */
const fromIstInput = (v: string) => Date.parse(`${v}:00+05:30`);
const saleTitle = (id: FestivalTheme) => (id === "christmas" ? THEMES[id].label : "Diwali sale");

export function FestivalSaleCard({ adminUser }: { adminUser: AdminUser }) {
  const router = useRouter();
  const [saved, setSaved] = useState<FestivalSettings | null>(null);
  const [pct, setPct] = useState(String(DEFAULT_FESTIVAL_SETTINGS.discountPercent));
  const [end, setEnd] = useState(toIstInput(DEFAULT_FESTIVAL_SETTINGS.endsAt));
  const [theme, setTheme] = useState<FestivalTheme>(DEFAULT_FESTIVAL_SETTINGS.theme);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const [, refresh] = useState(0);
  function adopt(s: FestivalSettings) {
    setSaved(s);
    setTheme(s.theme);
    setPct(String(s.discountPercent));
    setEnd(toIstInput(s.endsAt));
  }

  useEffect(() => {
    getFestivalSettings()
      .then(adopt)
      .catch(() => setErr("Couldn't load the festival sale status."));
  }, []);

  useEffect(() => {
    if (!saved?.enabled || saved.endsAt <= Date.now()) return;
    const id = window.setInterval(() => {
      if (Date.now() >= saved.endsAt) {
        clearInterval(id);
        refresh((n) => n + 1);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [saved]);

  const selectedEnd = saved && toIstInput(saved.endsAt) === end ? saved.endsAt : fromIstInput(end);
  async function save(enabled: boolean) {
    if (!saved || busy) return;
    // Stopping the live campaign must also work while a draft is incomplete.
    const discountPercent = enabled ? Number(pct) : saved.discountPercent;
    const endsAt = enabled ? selectedEnd : saved.endsAt;
    if (
      !Number.isInteger(discountPercent) ||
      discountPercent < MIN_FESTIVAL_DISCOUNT ||
      discountPercent > MAX_FESTIVAL_DISCOUNT
    ) {
      setErr(
        `Discount must be a whole number between ${MIN_FESTIVAL_DISCOUNT} and ${MAX_FESTIVAL_DISCOUNT}.`,
      );
      return;
    }
    if (!Number.isFinite(endsAt)) {
      setErr("Pick an end date and time.");
      return;
    }
    if (enabled && endsAt <= Date.now()) {
      setErr("Pick an end time in the future.");
      return;
    }
    const action = isFestivalActive(saved) ? "Update" : "Start";
    if (
      enabled &&
      !confirm(
        `${action} ${saleTitle(theme)}?\n\nAll active Pro plans will be ${discountPercent}% off until ${festivalEndLabel(endsAt)} IST, including at checkout.`,
      )
    )
      return;
    setBusy(true);
    setErr(null);
    try {
      const { settings } = await saveFestivalSettings({
        data: {
          token: await adminUser.getIdToken(),
          settings: { enabled, theme: enabled ? theme : saved.theme, discountPercent, endsAt },
        },
      });
      adopt(settings);
      void router.invalidate(); // refresh this tab's own view of the site too
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't save. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!saved && !err) {
    return (
      <div className="clay flex justify-center p-6">
        <Loader2 className="h-5 w-5 animate-spin text-foreground/40" />
      </div>
    );
  }

  const live = isFestivalActive(saved);
  const expired = !!saved?.enabled && !live;
  const dirty =
    !!saved &&
    (theme !== saved.theme ||
      Number(pct) !== saved.discountPercent ||
      selectedEnd !== saved.endsAt);
  const liveName = saleTitle(saved?.theme ?? theme);
  const valid =
    Number.isInteger(Number(pct)) &&
    Number(pct) >= MIN_FESTIVAL_DISCOUNT &&
    Number(pct) <= MAX_FESTIVAL_DISCOUNT;
  const issue = !valid
    ? `Use a whole number between ${MIN_FESTIVAL_DISCOUNT} and ${MAX_FESTIVAL_DISCOUNT} for the discount.`
    : !Number.isFinite(selectedEnd) || selectedEnd <= Date.now()
      ? "Select a future date and time in IST."
      : null;
  const previewEnd = Number.isFinite(selectedEnd) ? festivalEndLabel(selectedEnd) : "—";

  // Picking another festival suggests its usual discount and end date (still editable below).
  function pickTheme(next: FestivalTheme) {
    if (next === theme) return;
    setErr(null);
    if (saved && next === saved.theme) {
      adopt(saved);
      return;
    }
    setTheme(next);
    setPct(String(THEMES[next].defaultPercent));
    setEnd(toIstInput(THEMES[next].defaultEndsAt));
  }

  return (
    <section className="ye-admin" aria-labelledby="campaign-heading">
      <div>
        <div className="flex flex-wrap items-center gap-3">
          <h3 id="campaign-heading" className="text-2xl font-bold tracking-tight">
            Pro campaigns
          </h3>
          <span className="ye-status" data-live={live}>
            {!saved ? "Unavailable" : live ? "Live" : expired ? "Ended" : "Off"}
          </span>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          {live && saved
            ? `${liveName} · ${saved.discountPercent}% off until ${festivalEndLabel(saved.endsAt)} IST`
            : "All active Pro plans use their regular prices."}
        </p>
        <fieldset disabled={busy || !saved} className="mt-6">
          <legend>Campaign</legend>
          <div className="flex flex-wrap gap-2">
            {FESTIVAL_THEMES.map((id) => (
              <button
                type="button"
                key={id}
                aria-pressed={theme === id}
                onClick={() => pickTheme(id)}
              >
                {saleTitle(id)}
              </button>
            ))}
          </div>
          <div className="ye-fields">
            <label>
              Discount (%)
              <input
                type="number"
                min={MIN_FESTIVAL_DISCOUNT}
                max={MAX_FESTIVAL_DISCOUNT}
                step="1"
                value={pct}
                onChange={(e) => setPct(e.target.value)}
              />
            </label>
            <label>
              Sale ends (IST)
              <input type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} />
            </label>
          </div>
          {issue && (
            <p className="mt-3 text-sm text-destructive" role="status">
              {issue}
            </p>
          )}
          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              className="clay-btn"
              onClick={() => void save(true)}
              disabled={!!issue || (live && !dirty)}
            >
              {busy ? "Saving…" : live ? "Save changes" : "Start " + saleTitle(theme)}
            </button>
            {live && (
              <button type="button" className="text-destructive" onClick={() => void save(false)}>
                Stop sale
              </button>
            )}
            {dirty && saved && (
              <button
                type="button"
                onClick={() => {
                  setErr(null);
                  adopt(saved);
                }}
              >
                Discard edits
              </button>
            )}
          </div>
        </fieldset>
        <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
          The discount applies to every active Pro plan at checkout. Keep regular prices in the
          plans below.
        </p>
        {err && (
          <p role="alert" className="mt-3 flex items-start gap-2 text-sm text-destructive">
            <AlertCircle size={18} />
            {err}
          </p>
        )}
      </div>
      <div className="ye-preview" data-theme={theme}>
        <p>{saleTitle(theme)}</p>
        <SaleTicket percent={valid ? Number(pct) : "–"} end={previewEnd} preview />
      </div>
    </section>
  );
}
