// Photo of the day: Wikipedia's Picture of the Day, edge to edge, with its caption and credit.
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const partsOf = day => { const d = new Date(day * DAY); return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, n: d.getUTCDate(), weekday: d.getUTCDay() }; };
const sayDay = (day, locale, options = { weekday: "short", month: "short", day: "numeric" }) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));

const GROUND = "#111111", INK = "#FFFFFF", GRAY = "#FFFFFFB3", MUTED = "#FFFFFF94";
const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: INK, lineLimit: 1, ...o });
const LEFT = { maxWidth: "infinity", frameAlign: "leading" };
const pad2 = n => String(n).padStart(2, "0");
const plain = s => String(s ?? "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
const nameOf = file => plain(file).replace(/^File:/, "").replace(/\.[a-z0-9]+$/i, "").replace(/_/g, " ");

widget = {
  layout: 2,
  initialState: { photo: null, day: null },
  refreshMinutes: 120,
  async load(ctx) {
    const day = dayOf(ctx.now, ctx.timeZone), p = partsOf(day);
    const r = await fetch("https://en.wikipedia.org/api/rest_v1/feed/featured/" + p.year + "/" + pad2(p.month) + "/" + pad2(p.n));
    if (!r.ok) throw new Error("HTTP " + r.status + " for featured feed: " + (await r.text()).slice(0, 200));
    const img = (await r.json())?.image;
    const src = img?.thumbnail?.source || img?.image?.source;
    if (!src) throw new Error("No picture in the featured feed");
    ctx.state.day = day;
    ctx.state.photo = {
      src, title: nameOf(img.title) || "Picture of the day",
      about: plain(img.description?.text), credit: plain(img.artist?.text), license: plain(img.license?.type),
      size: img.image?.width ? img.image.width + " × " + img.image.height : "",
      page: img.file_page || "https://commons.wikimedia.org/wiki/Main_Page",
    };
  },
  actions: { async refresh(ctx) { await widget.load(ctx); } },
  leftOut: { small: ["refresh"] },
  extraWide: ctx => widget.render(ctx),
  render(ctx) {
    const f = ctx.family, ph = ctx.state.photo, W = ctx.width, H = ctx.height;
    const when = ctx.state.day != null ? sayDay(ctx.state.day, ctx.locale) : "";
    const root = { containerBackground: { linear: [GROUND, GROUND] }, tint: INK, color: INK, lineGap: 3, fullBleed: true, padding: 0, ...FULL };
    const refresh = Button({ action: "refresh" }, Icon("arrow-clockwise", { label: "Refresh", font: 17, color: INK, width: 32, height: 32, background: "#0000008C", cornerRadius: 16 }));
    const corner = node => VStack({ ...FULL, align: "trailing", padding: 16 }, node, Spacer());
    // the motif: a flat gallery tag that carries the day of the photo
    const tag = s => t(s, 13, "semibold", { color: GROUND, background: INK, cornerRadius: 6, padding: { horizontal: 8 }, height: 24 });
    const tagAt = s => VStack({ ...FULL, align: "leading", padding: 20 }, tag(s), Spacer());

    if (!ph) {
      return ZStack(root,
        VStack({ ...FULL, align: "leading", spacing: 6, padding: 20 }, Spacer(),
          Icon("image", { font: 34, style: "duotone", color: INK, fill: "#5A5A5A", label: "Picture" }),
          t("Photo of the day", f === "small" ? 15 : 20, "bold", { lineLimit: 2, ...LEFT }),
          t("Coming soon", f === "small" ? 13 : 15, "regular", { color: GRAY, ...LEFT })),
        f === "small" ? null : corner(refresh));
    }
    const shortDay = ctx.state.day != null ? sayDay(ctx.state.day, ctx.locale, { month: "short", day: "numeric" }) : "Today";

    const photo = (w, h) => Image(ph.src, { mode: "fill", media: true, width: w, height: h, label: ph.title });
    const scrim = (share) => VStack({ ...FULL, spacing: 0 }, Spacer(), Rectangle({ fill: { linear: ["#00000000", "#000000D9"], from: "top", to: "bottom" }, height: H * share }));
    const credit = ph.credit ? "Photo: " + ph.credit : "";
    const head = ph.title.length <= 16 ? 28 : 20;
    const facts = [["Credit", ph.credit || "Unknown"], ["License", ph.license || "See page"], ["Original", ph.size || "See page"]];
    const factRow = HStack({ spacing: 16, align: "top", ...LEFT }, facts.map(([k, v]) => VStack({ align: "leading", spacing: 4, maxWidth: "infinity", frameAlign: "leading" },
      t(k, 13, "regular", { color: MUTED }), t(v, 13, "semibold", { minScale: 0.8 }))));

    if (f === "extraLarge" || f === "extraWide") {
      const wide = f === "extraWide", pw = wide ? Math.round(W / 2) : W, phh = wide ? H : Math.round(H * 0.54);
      const words = VStack({ align: "leading", spacing: 0, ...FULL, padding: { top: 20, bottom: 20, leading: 20, trailing: wide ? 56 : 20 } },
        t("Picture of the day", 15, "regular", { color: GRAY, ...LEFT }),
        Link(ph.page, VStack({ align: "leading", spacing: 0, ...LEFT },
          t(ph.title, head, "bold", { lineLimit: 2, padding: { top: 6 }, ...LEFT }),
          ph.about ? t(ph.about, 15, "regular", { color: GRAY, lineLimit: wide ? 6 : 4, padding: { top: 8 }, ...LEFT }) : null)),
        Spacer({ minLength: 12 }), factRow);
      const shot = ZStack({ width: pw, height: phh, align: "topLeading" }, photo(pw, phh), VStack({ padding: 20 }, tag(shortDay)));
      const body = wide ? HStack({ spacing: 0, ...FULL }, shot, words) : VStack({ spacing: 0, ...FULL }, shot, words);
      return ZStack({ ...root, align: "topLeading" }, body, corner(refresh));
    }

    const big = f === "large", small = f === "small";
    const words = VStack({ ...FULL, align: "leading", spacing: 0, padding: 20 }, Spacer(),
      Link(ph.page, VStack({ align: "leading", spacing: 0, minHeight: 40, frameAlign: "bottomLeading", ...LEFT },
        t(ph.title, small ? 15 : head, "bold", { lineLimit: 2, ...LEFT }),
        big && ph.about ? t(ph.about, 15, "regular", { color: GRAY, lineLimit: 3, padding: { top: 6 }, ...LEFT }) : null,
        !small && credit ? t(credit, 15, "regular", { color: GRAY, padding: { top: 8 }, ...LEFT }) : null)));
    return ZStack({ ...root, align: "topLeading" },
      photo(W, H), scrim(big ? 0.6 : 0.7), tagAt(shortDay), words,
      small ? null : corner(refresh));
  },
};
