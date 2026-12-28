import React, { useState, useRef } from "react";
import { Link, router, usePage } from "@inertiajs/react";
import {
    LayoutDashboard,
    Building2,
    FileBarChart,
    LogOut,
    ShieldCheck,
    RefreshCw,
    ZoomIn,
    ZoomOut,
    Maximize2,
    Users,
    ClipboardCheck,
    ClipboardPlus,
    MessageCircle,
    Clock3,
    Info,
    MapPinned,
} from "lucide-react";
import { Switcher, type Staff } from "./directory";
import { boundary } from "./libya";
import "./analytics.css";

const ar = localStorage.lang !== "en";
const t = (en: string, arabic: string) => (ar ? arabic : en);
export const fields = {
    active: t("Active at cutoff", "النشطة عند نهاية الفترة"),
    new: t("New cases", "حالات جديدة"),
    closed: t("Closed cases", "حالات مغلقة"),
    coverage: t("Self-report coverage", "تغطية البلاغات الذاتية"),
    pending: t("Open follow-ups", "متابعات مفتوحة"),
    due: t("Eligible days due", "أيام مستحقة"),
    received: t("Days with reports", "أيام بها بلاغات"),
};
type Metric = keyof typeof fields;
type Values = Record<Metric, number | null>;
type Site = {
    code: string;
    region: string;
    ar: string;
    en: string;
    opens: string;
};
type Row = Values & { region: string; code?: string; sites?: number };
type Point = Values & { period: string; sites: number };
type Source = "local" | "example";
type Snapshot = {
    screening: {
        history: Record<string, Record<string, TraceValues>>;
        rows: (TraceValues & { code: string })[];
        trend: (TraceValues & { period: string })[];
        summary: TraceValues;
    };
    source: Source;
    month: string;
    months: string[];
    region: string;
    site: string;
    sites: Site[];
    rows: Row[];
    regions: Row[];
    trend: Point[];
    summary: Point;
    partial: boolean;
    cutoff: string;
    asOf: string;
    revision: string;
    id: string;
    scope: string;
};
const keys = Object.keys(fields) as Metric[];
const regionName = (key: string) =>
    ({
        West: t("West", "الغرب"),
        East: t("East", "الشرق"),
        South: t("South", "الجنوب"),
    })[key] || key;
const monthName = (s: string, short = false) =>
    new Date(s + "-01T12:00:00").toLocaleDateString(
        ar ? "ar-LY" : "en-GB",
        short ? { month: "short" } : { month: "long", year: "numeric" },
    );
const name = (s: Site) => (ar ? s.ar : s.en);
const fmt = (r: Values, k: Metric) =>
    r[k] === null
        ? k === "coverage" && r.due === 0
            ? t("N/A", "لا ينطبق")
            : t("Hidden", "محجوب")
        : k === "coverage"
          ? r[k].toFixed(1) + "%"
          : r[k].toLocaleString("en-US");
type PickScope = (region: string, site?: string) => void;
const cities: Record<string, [number, number, string, number, number]> = {
    "TRP-01": [13.19, 32.887, t("Tripoli", "طرابلس"), -51, -14],
    "MIS-01": [15.09, 32.38, t("Misrata", "مصراتة"), 10, 32],
    "BEN-01": [20.06, 32.12, t("Benghazi", "بنغازي"), -7, 33],
    "DER-01": [22.64, 32.76, t("Derna", "درنة"), 51, -14],
    "SEB-01": [14.43, 27.04, t("Sabha", "سبها"), 0, 32],
    "KUF-01": [23.29, 24.2, t("Kufra", "الكفرة"), 0, 32],
};
// Equirectangular projection with a standard parallel near the centre of Libya.
const project = (x: number, y: number) => [
    275 + (x - 17.25) * 20.6,
    196 + (26.35 - y) * 23,
];
const outline =
    boundary
        .map(
            ([lon, lat], i) =>
                (i ? "L" : "M") +
                project(lon, lat)
                    .map((x) => x.toFixed(2))
                    .join(" "),
        )
        .join("") + "Z";
function Libya({
    s,
    metric,
    pick,
    layer,
}: {
    s: Snapshot;
    metric: Metric;
    pick: PickScope;
    layer?: TraceKey;
}) {
    const [view, set] = useState({ z: 1, x: 275, y: 196 });
    const drag = useRef<{
        x: number;
        y: number;
        cx: number;
        cy: number;
    } | null>(null);
    const move = (z: number, x: number, y: number) =>
        set({
            z,
            x: Math.max(275 / z, Math.min(550 - 275 / z, x)),
            y: Math.max(196 / z, Math.min(392 - 196 / z, y)),
        });
    const selected = cities[s.site];
    const zoom = (by: number) => {
        const [x, y] =
            selected && by > 0
                ? project(selected[0], selected[1])
                : [view.x, view.y];
        move(Math.max(1, Math.min(3, view.z + by)), x, y);
    };
    const points = s.sites.filter(
        (p) => cities[p.code] && p.opens <= s.cutoff.slice(0, 10),
    );
    const label = layer ? traceNames[layer] : fields[metric];
    const pointsByCode = new Map(
        s.rows.map((row) => {
            const item = s.screening.rows.find((r) => r.code === row.code);
            return [
                row.code,
                layer && item
                    ? { value: item[layer], text: traceFmt(item, layer) }
                    : { value: row[metric], text: fmt(row, metric) },
            ];
        }),
    );
    const peak =
        layer === "coverage"
            ? 100
            : Math.max(
                  1,
                  ...Array.from(pointsByCode.values(), (x) => x.value ?? 0),
              );
    const controls = [
        [ZoomIn, t("Zoom in", "تكبير"), 0.5],
        [ZoomOut, t("Zoom out", "تصغير"), -0.5],
        [Maximize2, t("Reset map", "إعادة الخريطة"), 0],
    ] as const;
    return (
        <section className="atlas">
            <div className="row">
                <h2>{t("Libya · reporting sites", "ليبيا · مواقع الإبلاغ")}</h2>
                <small>{label}</small>
            </div>
            <div className="geo" dir="ltr">
                <svg
                    role="group"
                    aria-label={t("Libya, choose a city", "ليبيا، اختر مدينة")}
                    viewBox={[
                        view.x - 275 / view.z,
                        view.y - 196 / view.z,
                        550 / view.z,
                        392 / view.z,
                    ].join(" ")}
                    style={{ touchAction: view.z > 1 ? "none" : "pan-y" }}
                    onPointerDown={(e) => {
                        if (
                            view.z <= 1 ||
                            (e.target as Element).closest("[role=button]")
                        )
                            return;
                        e.currentTarget.setPointerCapture(e.pointerId);
                        drag.current = {
                            x: e.clientX,
                            y: e.clientY,
                            cx: view.x,
                            cy: view.y,
                        };
                    }}
                    onPointerMove={(e) => {
                        let d = drag.current;
                        if (!d) return;
                        let scale =
                            550 /
                            e.currentTarget.getBoundingClientRect().width /
                            view.z;
                        move(
                            view.z,
                            d.cx - (e.clientX - d.x) * scale,
                            d.cy - (e.clientY - d.y) * scale,
                        );
                    }}
                    onPointerUp={() => (drag.current = null)}
                    onPointerCancel={() => (drag.current = null)}
                >
                    <defs>
                        <linearGradient id="sand" x2=".25" y2="1">
                            <stop stopColor="#f9fbff" />
                            <stop offset="1" stopColor="#c5d8fc" />
                        </linearGradient>
                    </defs>
                    <path
                        d={outline}
                        fill="url(#sand)"
                        stroke="#739ada"
                        strokeWidth="1.6"
                    />
                    <text
                        x="285"
                        y="169"
                        textAnchor="middle"
                        fill="#51729e"
                        fontSize="18"
                    >
                        {t("L I B Y A", "ليبيا")}
                    </text>
                    {points.map((site) => {
                        const [lon, lat, city, dx, dy] = cities[site.code],
                            [x, y] = project(lon, lat);
                        const cell = pointsByCode.get(site.code);
                        const title =
                            city +
                            (cell ? " · " + label + " " + cell.text : "");
                        const color =
                            site.code === s.site
                                ? "#8b32c1"
                                : cell
                                  ? cell.value === null
                                      ? "#64748b"
                                      : "#0f60ff"
                                  : "#8799b0";
                        const size =
                            5 +
                            (layer ? 10 : 6) *
                                Math.sqrt((cell?.value ?? 0) / peak);
                        const select = () => pick(site.region, site.code);
                        return (
                            <g
                                key={site.code}
                                transform={
                                    "translate(" +
                                    x +
                                    " " +
                                    y +
                                    ") scale(" +
                                    1 / Math.sqrt(view.z) +
                                    ")"
                                }
                                role="button"
                                tabIndex={0}
                                aria-label={title}
                                aria-pressed={site.code === s.site}
                                onClick={select}
                                onKeyDown={(e) => {
                                    if (["Enter", " "].includes(e.key)) {
                                        e.preventDefault();
                                        select();
                                    }
                                }}
                            >
                                <title>{title}</title>
                                <circle
                                    r={size + 7}
                                    fill={color}
                                    opacity=".21"
                                />
                                <circle
                                    r={size}
                                    fill={color}
                                    stroke="white"
                                    strokeWidth="3"
                                />
                                <text
                                    x={dx}
                                    y={dy}
                                    fill="#112a33"
                                    textAnchor="middle"
                                    paintOrder="stroke"
                                    stroke="#f6f9ff"
                                    strokeWidth="4"
                                    fontWeight="600"
                                    fontSize="16"
                                >
                                    {city}
                                    {layer && cell && (
                                        <tspan
                                            x={dx}
                                            dy="16"
                                            fontSize="13"
                                            fontFamily="G"
                                        >
                                            {cell.value === null
                                                ? "—"
                                                : cell.text}
                                        </tspan>
                                    )}
                                </text>
                            </g>
                        );
                    })}
                </svg>
                <div className="tools">
                    {controls.map(([Icon, text, by]) => (
                        <button
                            key={text}
                            aria-label={text}
                            title={text}
                            onClick={() =>
                                by === 0 ? move(1, 275, 196) : zoom(by)
                            }
                        >
                            <Icon />
                        </button>
                    ))}
                </div>
            </div>
            <div className="key">
                <span>{t("In scope", "ضمن النطاق")}</span>
                <span>{t("Selected", "المحدد")}</span>
                <span>
                    {t("Filtered or unavailable", "خارج التصفية أو غير متاح")}
                </span>
            </div>
            <small>
                {t(
                    "City centres only · Natural Earth 1:50m",
                    "مراكز المدن فقط · Natural Earth 1:50m",
                )}
                {s.sites.some((p) => !cities[p.code]) &&
                    t(
                        " · Unmapped facilities listed below",
                        " · المرافق دون إحداثيات في الجدول",
                    )}
            </small>
        </section>
    );
}
function Trend({ s, metric }: { s: Snapshot; metric: Metric }) {
    const [hover, on] = useState(5);
    const focus = s.trend[hover];
    const max =
        metric === "coverage"
            ? 100
            : Math.max(1, ...s.trend.map((v) => v[metric] ?? 0));
    return (
        <section className="trend">
            <h2>{t("Six-month trend", "اتجاه ستة أشهر")}</h2>
            <p>{fields[metric]}</p>
            <div className="row">
                <b>{monthName(focus.period)}</b>
                <strong dir="ltr">
                    {focus.sites ? fmt(focus, metric) : "—"}
                </strong>
            </div>
            <div className="bars" dir="ltr">
                {s.trend.map((v, i) => (
                    <button
                        key={v.period}
                        className={i === hover ? "focus" : ""}
                        aria-label={
                            monthName(v.period) +
                            " " +
                            (v.sites
                                ? fmt(v, metric)
                                : t("No sites", "لا مرافق"))
                        }
                        onMouseEnter={() => on(i)}
                        onClick={() => on(i)}
                        onFocus={() => on(i)}
                    >
                        <code>
                            {!v.sites
                                ? "–"
                                : v[metric] === null
                                  ? "••"
                                  : fmt(v, metric)}
                        </code>
                        <i
                            style={{
                                height:
                                    !v.sites || v[metric] === null
                                        ? "0"
                                        : Math.max(
                                              1,
                                              ((v[metric] ?? 0) / max) * 69,
                                          ) + "%",
                            }}
                        />
                        <small>{monthName(v.period, true)}</small>
                    </button>
                ))}
            </div>
            <div className="row">
                <small>
                    {t("Calendar months · Tripoli", "أشهر تقويمية · طرابلس")}
                </small>
                <small>
                    {focus.sites} {t("sites", "مرافق")}
                </small>
            </div>
            {s.trend.every((v) => v[metric] === null) && (
                <p>
                    {t(
                        "No displayable values in this series.",
                        "لا توجد قيم متاحة للعرض في هذه السلسلة.",
                    )}
                </p>
            )}
            {new Set(s.trend.map((x) => x.sites)).size > 1 && (
                <p>
                    {t(
                        "Site roster changed during this period.",
                        "تغير عدد المرافق خلال الفترة.",
                    )}
                </p>
            )}
        </section>
    );
}
function Table({
    s,
    pick,
    history = false,
}: {
    s: Snapshot;
    pick: PickScope;
    history?: boolean;
}) {
    const cells = (r: Values) => keys.map((k) => <td key={k}>{fmt(r, k)}</td>);
    return (
        <section className="report">
            <div className="row">
                <h2>
                    {history
                        ? t("Monthly figures", "الأرقام الشهرية")
                        : t(
                              "Regional and facility report",
                              "تقرير المناطق والمرافق",
                          )}
                </h2>
                <small>
                    {s.revision} · {s.id}
                </small>
            </div>
            <div className="tablebox" tabIndex={0}>
                <table>
                    <thead>
                        <tr>
                            <th scope="col">
                                {history
                                    ? t("Month", "الشهر")
                                    : t(
                                          "Region / facility",
                                          "المنطقة / المرفق",
                                      )}
                            </th>
                            {keys.map((k) => (
                                <th scope="col" key={k}>
                                    {fields[k]}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {history
                            ? s.trend.map((r) => (
                                  <tr key={r.period}>
                                      <th scope="row">
                                          {monthName(r.period)} · {r.sites}
                                      </th>
                                      {r.sites ? (
                                          cells(r)
                                      ) : (
                                          <td colSpan={7}>
                                              {t(
                                                  "No eligible sites",
                                                  "لا توجد مرافق مؤهلة",
                                              )}
                                          </td>
                                      )}
                                  </tr>
                              ))
                            : s.regions.map((a) => (
                                  <React.Fragment key={a.region}>
                                      <tr className="group">
                                          <th scope="row">
                                              <button
                                                  onClick={() => pick(a.region)}
                                              >
                                                  {regionName(a.region)} ·{" "}
                                                  {a.sites}
                                              </button>
                                          </th>
                                          {cells(a)}
                                      </tr>
                                      {s.rows
                                          .filter((r) => r.region === a.region)
                                          .map((r) => (
                                              <tr
                                                  className={
                                                      s.site === r.code
                                                          ? "chosen"
                                                          : ""
                                                  }
                                                  key={r.code}
                                              >
                                                  <th scope="row">
                                                      <button
                                                          onClick={() =>
                                                              pick(
                                                                  r.region,
                                                                  r.code,
                                                              )
                                                          }
                                                      >
                                                          {name(
                                                              s.sites.find(
                                                                  (p) =>
                                                                      p.code ===
                                                                      r.code,
                                                              )!,
                                                          )}
                                                      </button>
                                                      <code>{r.code}</code>
                                                  </th>
                                                  {cells(r)}
                                              </tr>
                                          ))}
                                  </React.Fragment>
                              ))}
                    </tbody>
                    {!history && !!s.rows.length && (
                        <tfoot>
                            <tr>
                                <th scope="row">
                                    {t("Selected total", "إجمالي التحديد")}
                                </th>
                                {cells(s.summary)}
                            </tr>
                        </tfoot>
                    )}
                </table>
            </div>
        </section>
    );
}

const traceNames = {
    listed: t("Registered", "المسجّلون"),
    screened: t("Screened", "تم فحصهم"),
    coverage: t("Screening coverage", "تغطية الفحص"),
    review: t("Awaiting review", "بانتظار متابعة"),
    overdue: t("Overdue", "متأخرون"),
    declined: t("Declined", "رفضوا المشاركة"),
};
type TraceKey = keyof typeof traceNames;
type TraceValues = Record<TraceKey, number | null>;
const traceKeys = Object.keys(traceNames) as TraceKey[];
function traceFmt(v: TraceValues, k: TraceKey) {
    const n = v[k];
    if (n === null)
        return k === "coverage" && v.listed === 0
            ? t("N/A", "لا ينطبق")
            : t("Hidden", "محجوب");
    return k === "coverage" ? n.toFixed(1) + "%" : n.toLocaleString("en-US");
}
function ScreeningAtlas({ s, pick }: { s: Snapshot; pick: PickScope }) {
    const [layer, select] = useState<TraceKey>("coverage");
    const [hover, setHover] = useState(5);
    const { summary, trend, rows } = s.screening;
    const icons = [
        Users,
        ClipboardCheck,
        MapPinned,
        Clock3,
        Info,
        MessageCircle,
    ];
    const sorted = [...rows].sort(
        (a, b) => (b[layer] ?? -1) - (a[layer] ?? -1),
    );
    const peak =
        layer === "coverage"
            ? 100
            : Math.max(1, ...trend.map((v) => v[layer] ?? 0));
    const now = summary[layer],
        prev = trend.at(-2)?.[layer] ?? null;
    const delta =
        now === null || prev === null
            ? null
            : Math.round((now - prev) * 10) / 10;
    const locate = (code: string) => s.sites.find((p) => p.code === code)!;
    const names = sorted.map((r) => locate(r.code));
    const series = (code: string) =>
        trend.map((v) => s.screening.history[v.period][code]?.[layer] ?? null);
    const maxSite =
        layer === "coverage"
            ? 100
            : Math.max(
                  1,
                  ...sorted.flatMap((r) => series(r.code).map((v) => v ?? 0)),
              );
    return (
        <div className="screenAtlas">
            <div className="metrics">
                {traceKeys.map((k, i) => {
                    const Icon = icons[i];
                    return (
                        <button
                            key={k}
                            data-layer={k}
                            aria-pressed={layer === k}
                            onClick={() => select(k)}
                        >
                            <Icon />
                            <strong dir="ltr">{traceFmt(summary, k)}</strong>
                            <span>{traceNames[k]}</span>
                        </button>
                    );
                })}
            </div>
            <div className="visuals">
                <Libya
                    s={s}
                    key={s.source}
                    pick={pick}
                    metric="active"
                    layer={layer}
                />
                <section className="trend">
                    <div className="row">
                        <h2>{traceNames[layer]}</h2>
                        <code>{s.month}</code>
                    </div>
                    <div className="row">
                        <small>
                            {t(
                                "Change from prior cohort",
                                "التغيّر عن المجموعة السابقة",
                            )}
                        </small>
                        <strong dir="ltr">
                            {delta === null
                                ? "—"
                                : (delta > 0 ? "+" : "") +
                                  delta +
                                  (layer === "coverage"
                                      ? t(" pp", " نقطة مئوية")
                                      : "")}
                        </strong>
                    </div>
                    <div className="bars" dir="ltr">
                        {trend.map((v, i) => (
                            <button
                                key={v.period}
                                className={i === hover ? "focus" : ""}
                                title={monthName(v.period)}
                                aria-label={
                                    monthName(v.period) +
                                    " " +
                                    traceFmt(v, layer)
                                }
                                onClick={() => setHover(i)}
                                onFocus={() => setHover(i)}
                                onMouseEnter={() => setHover(i)}
                            >
                                <code>
                                    {v[layer] === null
                                        ? "—"
                                        : traceFmt(v, layer)}
                                </code>
                                <i
                                    style={{
                                        height:
                                            v[layer] === null
                                                ? "0"
                                                : Math.max(
                                                      1,
                                                      ((v[layer] ?? 0) / peak) *
                                                          65,
                                                  ) + "%",
                                    }}
                                />
                                <small>{monthName(v.period, true)}</small>
                            </button>
                        ))}
                    </div>
                    <div className="row">
                        <b>{monthName(trend[hover].period)}</b>
                        <strong>{traceFmt(trend[hover], layer)}</strong>
                    </div>
                    <p>
                        {t(
                            "Each bar tracks people registered that month through its cutoff. The current month may be incomplete.",
                            "يمثّل كل عمود المسجّلين في ذلك الشهر حتى نهاية فترة الرصد. قد يكون الشهر الحالي غير مكتمل.",
                        )}
                    </p>
                </section>
            </div>
            <section>
                <div className="row">
                    <h2>{t("Facility comparison", "مقارنة المرافق")}</h2>
                    {(s.region || s.site) && (
                        <button onClick={() => pick("")}>
                            {t(
                                "Clear geographic selection",
                                "إلغاء التحديد الجغرافي",
                            )}
                        </button>
                    )}
                </div>
                <p>
                    {t("Ordered by", "مرتبة حسب")} {traceNames[layer]} ·{" "}
                    {t("Unmapped", "دون إحداثيات")}{" "}
                    {names.filter((p) => !cities[p.code]).length}
                </p>
                <div className="tablebox">
                    <table>
                        <thead>
                            <tr>
                                <th>{t("Facility", "المرفق")}</th>
                                <th>
                                    {t("Six months", "ستة أشهر")} ·{" "}
                                    {traceNames[layer]}
                                </th>
                                {traceKeys.map((k) => (
                                    <th key={k}>
                                        <button
                                            aria-pressed={k === layer}
                                            onClick={() => select(k)}
                                        >
                                            {traceNames[k]}
                                        </button>
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {sorted.map((r, i) => (
                                <tr key={r.code}>
                                    <th>
                                        <button
                                            onClick={() =>
                                                pick(names[i].region, r.code)
                                            }
                                        >
                                            {name(names[i])}
                                        </button>
                                        <code>
                                            {r.code} ·{" "}
                                            {regionName(names[i].region)}
                                        </code>
                                    </th>
                                    <td>
                                        <div className="siteSeries" dir="ltr">
                                            {series(r.code).map((n, j) => (
                                                <span
                                                    key={j}
                                                    title={
                                                        trend[j].period +
                                                        " · " +
                                                        (n ?? "—")
                                                    }
                                                    aria-label={
                                                        trend[j].period +
                                                        " · " +
                                                        (n ?? "—")
                                                    }
                                                    style={{
                                                        height:
                                                            n === null
                                                                ? 0
                                                                : Math.max(
                                                                      2,
                                                                      (34 * n) /
                                                                          maxSite,
                                                                  ),
                                                    }}
                                                />
                                            ))}
                                        </div>
                                    </td>
                                    {traceKeys.map((k) => (
                                        <td
                                            key={k}
                                            className={
                                                k === layer ? "chosenValue" : ""
                                            }
                                        >
                                            <bdi>{traceFmt(r, k)}</bdi>
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                {!rows.length && (
                    <p>
                        {t("No eligible facilities.", "لا توجد مرافق مؤهلة.")}
                    </p>
                )}
            </section>
            <section className="metadata">
                <h2>{t("Reading this map", "قراءة الخريطة")}</h2>
                <p>
                    {t(
                        "Markers show approximate city centres. Size reflects the selected measure. Grey or blank markers may be filtered or withheld. Select a city to focus its facility.",
                        "تمثّل النقاط مراكز المدن تقريبًا، ويعبّر حجمها عن المؤشر المحدد. قد تكون النقاط الرمادية أو الخالية من القيم محجوبة أو خارج التصفية. اختر مدينة لعرض مرفقها.",
                    )}
                </p>
                <p>
                    {t(
                        "Coverage is screened registrations divided by all registrations, including refusals, at the registering facility. Each episode counts its own contacts. Overdue work can include a review after screening.",
                        "التغطية هي عدد المسجّلين الذين خضعوا للفحص مقسومًا على جميع المسجّلين بمن فيهم الرافضون، حسب مرفق التسجيل. تُحسب سجلات المخالطين لكل حالة على حدة. قد يشمل التأخير مراجعات بعد الفحص.",
                    )}
                </p>
                <p>
                    {t(
                        "These are programme activity measures. They do not estimate disease prevalence. Small local groups (1–4) and dependent totals are withheld. No denominator is shown as N/A.",
                        "تقيس المؤشرات نشاط البرنامج ولا تقدّر انتشار المرض. تُحجب المجموعات المحلية الصغيرة (١–٤) ومجاميعها المرتبطة. عند غياب المقام تظهر «لا ينطبق».",
                    )}
                </p>
            </section>
        </div>
    );
}
export function Analytics({
    brand,
    language,
}: {
    brand: React.ReactNode;
    language: React.ReactNode;
}) {
    const {
        props: { snapshot: s, staff },
    } = usePage<Staff & { snapshot: Snapshot }>();
    const [metric, select] = useState<Metric>("active");
    const [reports, report] = useState(false);
    const [tracing, trace] = useState(
        () => new URLSearchParams(location.search).get("view") === "screening",
    );
    const [busy, setBusy] = useState(false);
    const example = s.source === "example",
        national = s.scope === "NM",
        manager = s.scope === "FM";
    const title = national
        ? t("National overview", "المؤشرات الوطنية")
        : manager
          ? t("Facility overview", "مؤشرات المرفق")
          : t("Regional overview", "مؤشرات المنطقة");
    const regions = Array.from(new Set(s.sites.map((x) => x.region)));
    const update = (changes: Record<string, string>) => {
        const next = {
            view: tracing ? "screening" : "",
            source: s.source,
            month: s.month,
            region: s.region,
            site: s.site,
            ...changes,
        };
        router.get(
            "/analytics",
            Object.fromEntries(Object.entries(next).filter(([, v]) => v)),
            {
                preserveState: true,
                replace: true,
                onStart: () => setBusy(true),
                onFinish: () => setBusy(false),
            },
        );
    };
    const pick: PickScope = (region, site = "") => update({ region, site });
    const source = (source: Source) =>
        update({ source, region: "", site: "", month: "" });
    const scope = s.site
        ? name(s.sites.find((p) => p.code === s.site)!)
        : s.region
          ? regionName(s.region)
          : national
            ? t("All regions", "كل المناطق")
            : manager
              ? s.sites.map(name).join("")
              : regions.map(regionName).join("");
    const icons = [Users, ClipboardPlus, ClipboardCheck, MessageCircle, Clock3];
    return (
        <div className="analytics">
            <aside>
                {brand}
                <nav>
                    <button
                        className={!reports && !tracing ? "active" : ""}
                        onClick={() => {
                            trace(false);
                            report(false);
                        }}
                    >
                        <LayoutDashboard />
                        {t("Dashboard", "لوحة المؤشرات")}
                    </button>
                    <button
                        className={tracing ? "active" : ""}
                        data-atlas
                        onClick={() => {
                            trace(true);
                            report(false);
                        }}
                    >
                        <MapPinned />
                        {t("Screening atlas", "أطلس الفحص")}
                    </button>
                    <button
                        className={reports ? "active" : ""}
                        onClick={() => {
                            trace(false);
                            report(true);
                        }}
                    >
                        <FileBarChart />
                        {t("Monthly reports", "التقارير الشهرية")}
                    </button>
                    {national && (
                        <Link href="/reports">
                            <ShieldCheck />
                            {t("Release review", "اعتماد التقارير")}
                        </Link>
                    )}
                    <Link href="/directory">
                        <Building2 />
                        {t("Facility directory", "دليل المرافق")}
                    </Link>
                </nav>
                <div className="bottom">
                    <ShieldCheck />
                    {title}
                    <code>{staff}</code>
                </div>
            </aside>
            <main>
                <header>
                    <small>
                        <ShieldCheck />
                        {t(
                            "Synthetic data · TB programme",
                            "بيانات تجريبية · برنامج السل",
                        )}
                    </small>
                    <Switcher />
                    {language}
                    <button
                        className="plain"
                        aria-label={t("Sign out", "تسجيل الخروج")}
                        onClick={() => router.post("/logout")}
                    >
                        <LogOut />
                    </button>
                </header>
                <div className="content" aria-busy={busy}>
                    <div className="row">
                        <div>
                            <small>
                                {monthName(s.month)} · {scope}
                            </small>
                            <h1>
                                {tracing
                                    ? t(
                                          "Contact screening atlas",
                                          "أطلس فحص المخالطين",
                                      )
                                    : reports
                                      ? t("Monthly reports", "التقارير الشهرية")
                                      : title}
                            </h1>
                        </div>
                        {!manager && (
                            <div className="sources">
                                <button
                                    aria-pressed={example}
                                    onClick={() => source("example")}
                                >
                                    {t("Sample network", "شبكة افتراضية")}
                                </button>
                                <button
                                    aria-pressed={!example}
                                    onClick={() => source("local")}
                                >
                                    {t("Local records", "سجلات التطبيق")}
                                </button>
                            </div>
                        )}
                    </div>
                    <div className="filters">
                        <label>
                            {t("Month", "الشهر")}
                            <select
                                value={s.month}
                                onChange={(e) =>
                                    update({ month: e.target.value })
                                }
                            >
                                {s.months.map((m) => (
                                    <option key={m} value={m}>
                                        {monthName(m)}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label>
                            {t("Region", "المنطقة")}
                            <select
                                disabled={!national}
                                value={national ? s.region : regions[0] || ""}
                                onChange={(e) => pick(e.target.value)}
                            >
                                {national && (
                                    <option value="">
                                        {t("All regions", "كل المناطق")}
                                    </option>
                                )}
                                {regions.map((r) => (
                                    <option key={r} value={r}>
                                        {regionName(r)}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label>
                            {t("Facility", "المرفق")}
                            <select
                                disabled={manager}
                                value={manager ? s.sites[0]?.code : s.site}
                                onChange={(e) => {
                                    const p = s.sites.find(
                                        (p) => p.code === e.target.value,
                                    );
                                    pick(p?.region || s.region, p?.code);
                                }}
                            >
                                {!manager && (
                                    <option value="">
                                        {t("All facilities", "كل المرافق")}
                                    </option>
                                )}
                                {s.sites
                                    .filter(
                                        (p) =>
                                            !s.region || p.region === s.region,
                                    )
                                    .map((p) => (
                                        <option value={p.code} key={p.code}>
                                            {name(p)}
                                        </option>
                                    ))}
                            </select>
                        </label>
                        <button onClick={() => pick("")}>
                            {t("Reset scope", "إلغاء التحديد")}
                        </button>
                        <button
                            className="plain"
                            title={t("Refresh", "تحديث")}
                            aria-label={t("Refresh", "تحديث")}
                            onClick={() => update({})}
                        >
                            <RefreshCw />
                        </button>
                    </div>
                    <div className="source-note">
                        <Info />
                        <span>
                            {example
                                ? t(
                                      "Illustrative monthly figures, separate from the local case registry.",
                                      "أرقام شهرية افتراضية منفصلة عن سجلات التطبيق المحلي.",
                                  )
                                : t(
                                      "Local training records. Small groups and dependent totals are withheld.",
                                      "سجلات التدريب المحلية. تُحجب المجموعات الصغيرة والمجاميع التي تكشفها.",
                                  )}{" "}
                            {s.partial && (
                                <b>{t("Partial month", "شهر غير مكتمل")}</b>
                            )}
                        </span>
                        <span>
                            {t("Updated", "تحديث")} <bdi>{s.asOf}</bdi>
                        </span>
                    </div>
                    {tracing ? (
                        <ScreeningAtlas s={s} pick={pick} />
                    ) : !s.rows.length ? (
                        <section className="empty">
                            {t(
                                "No eligible facilities for this period.",
                                "لا توجد مرافق مؤهلة لهذه الفترة.",
                            )}
                        </section>
                    ) : (
                        <>
                            <div className="metrics">
                                {keys.slice(0, 5).map((k, i) => {
                                    const Icon = icons[i];
                                    return (
                                        <button
                                            key={k}
                                            onClick={() => {
                                                select(k);
                                                report(false);
                                            }}
                                            aria-pressed={metric === k}
                                        >
                                            <Icon />
                                            <strong dir="ltr">
                                                {fmt(s.summary, k)}
                                            </strong>
                                            <span>{fields[k]}</span>
                                        </button>
                                    );
                                })}
                            </div>
                            {!reports && (
                                <div className="visuals">
                                    <Libya
                                        key={s.source}
                                        s={s}
                                        metric={metric}
                                        pick={pick}
                                    />
                                    <Trend key={s.id} s={s} metric={metric} />
                                </div>
                            )}
                            <Table s={s} pick={pick} />
                            {reports && <Table s={s} pick={pick} history />}
                            <section className="metadata">
                                <div className="row">
                                    <h2>
                                        {t(
                                            "Reporting notes",
                                            "ملاحظات التقرير",
                                        )}
                                    </h2>
                                    <code dir="ltr">
                                        {s.revision} · {s.id}
                                    </code>
                                </div>
                                <p>
                                    {t(
                                        "Eligible reporting days with a self-report, including requests for help, divided by all eligible days due. Approved pauses are excluded. This measures reporting only.",
                                        "تُحسب التغطية بقسمة الأيام المستحقة التي وصل عنها بلاغ، بما فيه طلب المساعدة، على جميع الأيام المستحقة بعد استبعاد التوقفات المعتمدة. وهي تقيس الإبلاغ فقط.",
                                    )}
                                </p>
                                <p>
                                    {t(
                                        "New and closed cases cover the selected month. Active cases and open follow-ups are measured at the cutoff. Months vary in length. All dates use Tripoli time.",
                                        "الحالات الجديدة والمغلقة تخص الشهر المحدد. تُحسب الحالات النشطة والمتابعات المفتوحة عند نهاية الفترة. تختلف أطوال الأشهر. جميع الأوقات بتوقيت طرابلس.",
                                    )}
                                </p>
                                <p>
                                    {t("Cutoff", "نهاية الفترة")}{" "}
                                    <bdi>{s.cutoff}</bdi> ·{" "}
                                    {t("Facilities", "المرافق")} {s.rows.length}{" "}
                                    · {t("Unmapped", "دون إحداثيات")}{" "}
                                    {
                                        s.rows.filter((x) => !cities[x.code!])
                                            .length
                                    }
                                </p>
                                {!example && (
                                    <p>
                                        {t(
                                            "The demo hides groups of 1–4 and dependent totals. A missing denominator displays N/A. Site submission quality has not been verified.",
                                            "تحجب النسخة التجريبية مجموعات من ١ إلى ٤ والمجاميع المرتبطة بها. عند غياب المقام تظهر «لا ينطبق». لم تُراجع جودة تسليم تقارير المرافق.",
                                        )}
                                    </p>
                                )}
                            </section>
                        </>
                    )}
                </div>
            </main>
        </div>
    );
}
