import { useEffect, useState } from "react";
import { getRouteApi } from "@tanstack/react-router";
import { DEFAULT_FESTIVAL_SETTINGS, type FestivalSettings } from "@/lib/festival";

// The switch is loaded once by the root route (routes/__root.tsx loader), so it is in the server-rendered HTML:
// the festive UI never pops in late. If it could not be loaded, the sale counts as OFF and the site is normal.
const rootApi = getRouteApi("__root__");

export function useFestivalSettings(): FestivalSettings {
  const data = rootApi.useLoaderData() as { festival?: FestivalSettings } | undefined;
  const settings = data?.festival ?? DEFAULT_FESTIVAL_SETTINGS;
  const [, refresh] = useState(0);
  // Recheck even on a long-running tab or a phone that woke from sleep.
  useEffect(() => {
    if (!settings.enabled) return;
    let timer: number;
    const check = () => {
      window.clearTimeout(timer);
      const remaining = settings.endsAt - Date.now();
      if (remaining <= 0) refresh(value => value + 1);
      else timer = window.setTimeout(check, Math.min(remaining, 2 ** 31 - 1));
    };
    check();
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [settings.enabled, settings.endsAt]);
  return settings;
}
