import assert from "node:assert/strict";
import test from "node:test";
import {
  cleanFestivalSettings,
  festivalLandingSeo,
  festivalPrice,
  isFestivalActive,
  popupAllowed,
  promoAllowed,
  THEMES,
} from "../src/lib/festival.ts";
import { jsonForScript, noindexHead, pageHead, SITE_URL } from "../src/lib/seo.ts";
import { DIRECTORY } from "../src/lib/public-directory.ts";

const sale = cleanFestivalSettings({
  enabled: true,
  theme: "christmas",
  discountPercent: 23,
  endsAt: Date.parse("2027-01-02T00:00:00+05:30"),
});
test("Saved campaigns keep their settings and share the new public label", () => {
  assert.equal(THEMES[sale.theme].label, "YEAR END Sale");
  assert.equal(sale.discountPercent, 23);
  assert.equal(isFestivalActive(sale, sale.endsAt - 1), true);
  assert.equal(festivalPrice(200, sale, sale.endsAt - 1), 154);
  const seo = festivalLandingSeo(sale, sale.endsAt - 1);
  assert.match(seo!.title, /^YEAR END Sale /);
  assert.match(seo!.description, /23%/);
  assert.equal(seo!.image, "/og-year-end.jpg");
});
test("Stopping a campaign or reaching its precise end restores prices and metadata", () => {
  for (const state of [sale, { ...sale, enabled: false }]) {
    const now = state.enabled ? state.endsAt : state.endsAt - 10;
    assert.equal(isFestivalActive(state, now), false);
    assert.equal(festivalLandingSeo(state, now), null);
    assert.equal(festivalPrice(200, state, now), 200);
  }
  assert.equal(festivalLandingSeo({ ...sale, theme: "diwali" }, sale.endsAt - 1), null);
});
test("Marketing surfaces stay out of student tests, payment and staff workflows", () => {
  assert.equal(promoAllowed("/"), true);
  assert.equal(promoAllowed("/pro"), true);
  assert.equal(popupAllowed("/pro"), false);
  for (const path of [
    "/pyq",
    "/test/123",
    "/admin/dashboard",
    "/mentor/dashboard",
    "/pay/code",
    "/simulator/live",
    "/pyq-drill",
  ]) {
    assert.equal(promoAllowed(path), false, path);
    assert.equal(popupAllowed(path), false, path);
  }
});
test("The study directory links to distinct public paths without query parameters", () => {
  const paths = DIRECTORY.flatMap((section) => section.links.map(([, path]) => path));
  assert.equal(paths.length, new Set(paths).size);
  for (const path of paths) {
    assert.match(path, /^\/[a-z0-9/-]+$/);
    assert.doesNotMatch(
      path,
      /^\/(admin|auth|api|pay|profile|dashboard|test|mentor|intern)(?:\/|$)/,
    );
  }
});
test("Public pages have preview permissions and canonical links, private pages stay out of search", () => {
  const head = pageHead({ title: "Study directory", description: "Learn", path: "/explore" });
  assert.equal(head.links.find((link) => link.rel === "canonical")?.href, SITE_URL + "/explore");
  assert.match(head.meta.find((tag) => tag.name === "robots").content, /max-video-preview:-1/);
  assert.equal(JSON.parse(head.scripts[0].children)["@type"], "CollectionPage");
  assert.match(noindexHead("Account").meta.find((tag) => tag.name === "robots").content, /noindex/);
});
test("JSON-LD text cannot terminate its own script", () => {
  const value = { text: "A </script> & <strong>example</strong>" };
  const encoded = jsonForScript(value);
  assert.equal(encoded.includes("<"), false);
  assert.deepEqual(JSON.parse(encoded), value);
});
