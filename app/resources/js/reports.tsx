import React, { useState, useEffect } from "react";
import { router, Link, usePage, useForm } from "@inertiajs/react";
import {
    FileBarChart,
    FolderOpen,
    PenLine,
    LogOut,
    ShieldCheck,
    Download,
    Check,
    RefreshCw,
    LayoutDashboard,
    FileSpreadsheet,
    FileText,
} from "lucide-react";
import { fields } from "./analytics";
import "./reports.css";

const ar = localStorage.lang !== "en";
const t = (a: string, b: string) => (ar ? b : a);
type Metric = keyof typeof fields;
type Source = "local" | "example";
type Spec = {
    title: string;
    month: string;
    source: Source;
    region: string | null;
    site: string | null;
    grouping: string;
    language: string;
    metrics: Metric[];
};
type Template = { id: string; definition: Spec };
type Values = Record<Metric, number | "hidden" | "na">;
type Edition = {
    id: string;
    spec_id: string;
    revision: number;
    status: string;
    independent: boolean;
    prepared: string;
    reviewed: string;
    created_at: string;
    reviewed_at: string;
    digest: string;
    note?: string;
    decision?: string;
    snapshot: {
        definition: Spec;
        sites: number;
        rows: { label: string; values: Values }[];
        summary: Values;
        cutoff: string;
        metricVersion: string;
        issues: string[];
        suppressed: boolean;
    };
};
type Data = {
    grant: { role: string; export_reports: boolean };
    staff: string;
    focus?: string;
    options: Record<
        Source,
        {
            months: string[];
            sites: { region: string; code: string; ar: string; en: string }[];
        }
    >;
    specs: Template[];
    editions: Edition[];
    files: {
        id: string;
        format: string;
        expires_at: string;
        edition_id: string;
    }[];
};
const statuses: Record<string, string> = {
    pending: t("Awaiting review", "بانتظار المراجعة"),
    approved: t("Approved", "معتمد"),
    blocked: t("Blocked", "متوقف"),
    rejected: t("Returned", "معاد"),
    stale: t("Data changed", "تغيّرت البيانات"),
    superseded: t("Replaced", "استُبدل"),
};
const area = (r: string) =>
    ({
        West: t("West", "الغرب"),
        East: t("East", "الشرق"),
        South: t("South", "الجنوب"),
    })[r] || r;
const source = (s: Source) =>
    s === "example"
        ? t("Sample network", "شبكة افتراضية")
        : t("Local records", "سجلات التطبيق");
const dimension = (s: string) =>
    s === "site" ? t("Facility", "المرفق") : t("Region", "المنطقة");
const msgs: Record<string, string> = {
    period: t("Choose a supported month.", "اختر شهرًا متاحًا."),
    scope: t(
        "Review facility access and filters.",
        "راجع صلاحيات المرفق والتصفية.",
    ),
    state: t(
        "Edition changed. Reload before continuing.",
        "تغيّر الإصدار. أعد تحميل الصفحة.",
    ),
    partial: t(
        "Month still open. Prepare again after month end.",
        "الشهر لم يكتمل. أعد الإعداد بعد انتهائه.",
    ),
    empty: t("No eligible sites.", "لا توجد مرافق مؤهلة."),
    renderer: t(
        "File generation failed. Check the local renderer.",
        "تعذّر إعداد الملف. تحقق من أدوات التصدير المحلية.",
    ),
    duplicate: t("Duplicate facility", "مرفق مكرر"),
    counts: t("Invalid report totals", "مجاميع غير متسقة"),
    missing: t("Incomplete facility data", "بيانات مرفق ناقصة"),
    dates: t("Invalid episode dates", "تواريخ حالة غير متسقة"),
    pause: t("Follow-up on a paused day", "متابعة في يوم توقف"),
};
function Meta({ s }: { s: Spec }) {
    return (
        <small>
            {source(s.source)} · <bdi dir="ltr">{s.month}</bdi> ·{" "}
            {area(s.region || "") || t("All regions", "كل المناطق")} ·{" "}
            {s.site || t("All sites", "كل المرافق")} ·{" "}
            {s.language === "ar" ? "العربية" : "English"}
        </small>
    );
}
function Builder({ d, base }: { d: Data; base?: Spec }) {
    const f = useForm<Spec>(
        base || {
            title: "",
            month: d.options.example.months[0],
            source: "example",
            region: "",
            site: "",
            grouping: "site",
            language: ar ? "ar" : "en",
            metrics: Object.keys(fields) as Metric[],
        },
    );
    const v = f.data,
        o = d.options[v.source],
        regions = Array.from(new Set(o.sites.map((s) => s.region)));
    return (
        <section>
            <h2>
                {base
                    ? t("Save as new definition", "حفظ كتعريف جديد")
                    : t("Custom monthly report", "تقرير شهري مخصص")}
            </h2>
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    f.post("/reports");
                }}
            >
                <label>
                    {t("Report title", "عنوان التقرير")}
                    <input
                        required
                        maxLength={68}
                        dir="auto"
                        value={v.title}
                        onChange={(e) => f.setData("title", e.target.value)}
                        placeholder={t(
                            "TB programme · monthly summary",
                            "برنامج السل · الملخص الشهري",
                        )}
                    />
                </label>
                <div className="pair">
                    <label>
                        {t("Data source", "مصدر البيانات")}
                        <select
                            value={v.source}
                            onChange={(e) => {
                                const s = e.target.value as Source;
                                f.setData({
                                    ...v,
                                    source: s,
                                    month: d.options[s].months[0],
                                    region: "",
                                    site: "",
                                });
                            }}
                        >
                            {(["example", "local"] as Source[]).map((x) => (
                                <option key={x} value={x}>
                                    {source(x)}
                                </option>
                            ))}
                        </select>
                    </label>
                    <label>
                        {t("Month", "الشهر")}
                        <select
                            value={v.month}
                            onChange={(e) => f.setData("month", e.target.value)}
                        >
                            {o.months.map((x) => (
                                <option key={x}>{x}</option>
                            ))}
                        </select>
                    </label>
                    <label>
                        {dimension("region")}
                        <select
                            value={v.region || ""}
                            onChange={(e) =>
                                f.setData({
                                    ...v,
                                    region: e.target.value,
                                    site: "",
                                })
                            }
                        >
                            <option value="">
                                {t("All regions", "كل المناطق")}
                            </option>
                            {regions.map((x) => (
                                <option key={x} value={x}>
                                    {area(x)}
                                </option>
                            ))}
                        </select>
                    </label>
                    <label>
                        {dimension("site")}
                        <select
                            value={v.site || ""}
                            onChange={(e) => f.setData("site", e.target.value)}
                        >
                            <option value="">
                                {t("All sites", "كل المرافق")}
                            </option>
                            {o.sites
                                .filter(
                                    (s) => !v.region || s.region === v.region,
                                )
                                .map((s) => (
                                    <option key={s.code} value={s.code}>
                                        {ar ? s.ar : s.en} · {s.code}
                                    </option>
                                ))}
                        </select>
                    </label>
                    <label>
                        {t("Group rows by", "تجميع الصفوف حسب")}
                        <select
                            value={v.grouping}
                            onChange={(e) =>
                                f.setData("grouping", e.target.value)
                            }
                        >
                            <option value="site">{dimension("site")}</option>
                            <option value="region">
                                {dimension("region")}
                            </option>
                        </select>
                    </label>
                    <label>
                        {t("File language", "لغة الملفات")}
                        <select
                            value={v.language}
                            onChange={(e) =>
                                f.setData("language", e.target.value)
                            }
                        >
                            <option value="ar">العربية</option>
                            <option value="en">English</option>
                        </select>
                    </label>
                </div>
                <fieldset>
                    <legend>{t("Indicators", "المؤشرات")}</legend>
                    <div className="checks">
                        {(Object.keys(fields) as Metric[]).map((k) => (
                            <label key={k}>
                                <input
                                    type="checkbox"
                                    checked={v.metrics.includes(k)}
                                    onChange={(e) =>
                                        f.setData(
                                            "metrics",
                                            e.target.checked
                                                ? [...v.metrics, k]
                                                : v.metrics.filter(
                                                      (m) => m !== k,
                                                  ),
                                        )
                                    }
                                />
                                {fields[k]}
                            </label>
                        ))}
                    </div>
                </fieldset>
                <Meta s={v} />
                <button
                    className="primary"
                    disabled={!v.metrics.length || f.processing}
                >
                    {t("Save definition", "حفظ التعريف")}
                </button>
            </form>
        </section>
    );
}
function TemplateView({
    s,
    revise,
    edit,
}: {
    s: Template;
    revise: boolean;
    edit: () => void;
}) {
    const f = useForm({ note: "" });
    return (
        <section>
            <div className="row">
                <h2 dir="auto">{s.definition.title}</h2>
                <button onClick={edit}>
                    <PenLine />
                    {t("Customize a copy", "تخصيص نسخة")}
                </button>
            </div>
            <Meta s={s.definition} />
            <p>
                {dimension(s.definition.grouping)} ·{" "}
                {s.definition.metrics.map((m) => fields[m]).join(" / ")}
            </p>
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    f.post("/reports/" + s.id + "/prepare");
                }}
            >
                {revise && (
                    <label>
                        {t("Reason for a new revision", "سبب الإصدار الجديد")}
                        <input
                            required
                            maxLength={180}
                            value={f.data.note}
                            onChange={(e) => f.setData("note", e.target.value)}
                        />
                    </label>
                )}
                <p>
                    {t(
                        "Preparing creates a frozen edition and sends eligible reports for independent review. A newer revision replaces any pending draft.",
                        "يحفظ الإعداد نسخة ثابتة ويرسل التقرير المؤهل إلى مراجعة مستقلة. يحل الإصدار الجديد محل أي مسودة قيد المراجعة.",
                    )}
                </p>
                <button className="primary" disabled={f.processing}>
                    <RefreshCw />
                    {revise
                        ? t("Prepare revision", "إعداد إصدار جديد")
                        : t("Prepare for review", "إعداد للمراجعة")}
                </button>
            </form>
        </section>
    );
}
function EditionView({ e, d }: { e: Edition; d: Data }) {
    const f = useForm({ reason: "", digest: e.digest, decision: "approved" });
    const [busy, set] = useState("");
    const data = e.snapshot,
        s = data.definition;
    const generate = (format: string) => {
        set(format);
        router.post(
            "/reports/" + e.id + "/files",
            { format },
            { preserveScroll: true, onFinish: () => set("") },
        );
    };
    const cells = (v: Values) =>
        s.metrics.map((m) => (
            <td key={m}>
                {v[m] === "hidden"
                    ? t("Hidden", "محجوب")
                    : v[m] === "na"
                      ? t("N/A", "لا ينطبق")
                      : m === "coverage"
                        ? Number(v[m]).toFixed(1) + "%"
                        : Number(v[m]).toLocaleString("en-US")}
            </td>
        ));
    return (
        <>
            <section className="report">
                <div className="row">
                    <h2 dir="auto">{s.title}</h2>
                    <span className={"badge " + e.status}>
                        {statuses[e.status]}
                    </span>
                </div>
                <Meta s={s} />
                <code>
                    V{e.revision} · {data.metricVersion} · {e.id.slice(0, 8)}
                </code>
                <p>
                    {t("Prepared by", "أعدّه")} {e.prepared} ·{" "}
                    <bdi>{e.created_at}</bdi> · {t("Sites", "المرافق")}{" "}
                    {data.sites}
                </p>
                <p>
                    {t("Cutoff · Tripoli", "نهاية الفترة · طرابلس")}{" "}
                    <bdi>{data.cutoff}</bdi>
                </p>
                {e.note && <p>{e.note}</p>}
                {data.issues.map((i) => (
                    <p key={i} role="alert">
                        {msgs[i]}
                    </p>
                ))}
                {data.suppressed && (
                    <p>
                        {t(
                            "Small groups and dependent totals remain hidden.",
                            "تبقى المجموعات الصغيرة والمجاميع المرتبطة بها محجوبة.",
                        )}
                    </p>
                )}
                {e.status === "stale" && (
                    <p role="alert">
                        {t(
                            "Prepare a new snapshot before approval.",
                            "يلزم إعداد نسخة جديدة قبل الاعتماد.",
                        )}
                    </p>
                )}
                <div className="tablebox" tabIndex={0}>
                    <table>
                        <thead>
                            <tr>
                                <th>{dimension(s.grouping)}</th>
                                {s.metrics.map((k) => (
                                    <th key={k}>{fields[k]}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {data.rows.map((r, i) => (
                                <tr key={i}>
                                    <th>{area(r.label)}</th>
                                    {cells(r.values)}
                                </tr>
                            ))}
                        </tbody>
                        <tfoot>
                            <tr>
                                <th>{t("Total", "الإجمالي")}</th>
                                {cells(data.summary)}
                            </tr>
                        </tfoot>
                    </table>
                </div>
                {e.reviewed && (
                    <p>
                        {t("Review", "المراجعة")} · {e.reviewed} ·{" "}
                        <bdi>{e.reviewed_at}</bdi> · {e.decision}
                    </p>
                )}
            </section>
            {e.status === "pending" &&
                d.grant.role === "NM" &&
                e.independent && (
                    <section>
                        <h2>{t("Review decision", "قرار المراجعة")}</h2>
                        <form
                            onSubmit={(ev) => {
                                ev.preventDefault();
                                f.post("/reports/" + e.id + "/decision");
                            }}
                        >
                            <label>
                                {t("Decision", "القرار")}
                                <select
                                    value={f.data.decision}
                                    onChange={(ev) =>
                                        f.setData("decision", ev.target.value)
                                    }
                                >
                                    <option value="approved">
                                        {t("Approve release", "اعتماد الإصدار")}
                                    </option>
                                    <option value="rejected">
                                        {t(
                                            "Return for correction",
                                            "إعادة للتصحيح",
                                        )}
                                    </option>
                                </select>
                            </label>
                            <label>
                                {t("Reason", "السبب")}
                                <input
                                    required
                                    minLength={3}
                                    maxLength={180}
                                    value={f.data.reason}
                                    onChange={(ev) =>
                                        f.setData("reason", ev.target.value)
                                    }
                                />
                            </label>
                            <button className="primary" disabled={f.processing}>
                                <Check />
                                {t("Confirm decision", "تأكيد القرار")}
                            </button>
                        </form>
                    </section>
                )}
            {e.status === "approved" && !!d.grant.export_reports && (
                <section>
                    <div className="row">
                        <h2>{t("Approved files", "ملفات الإصدار المعتمد")}</h2>
                        <div className="actions">
                            {["pdf", "xlsx"].map((x) => (
                                <button
                                    key={x}
                                    className="primary"
                                    disabled={!!busy}
                                    onClick={() => generate(x)}
                                >
                                    {x === "pdf" ? (
                                        <FileText />
                                    ) : (
                                        <FileSpreadsheet />
                                    )}
                                    {busy === x
                                        ? t("Preparing…", "جارٍ الإعداد…")
                                        : x === "pdf"
                                          ? "PDF"
                                          : "Excel"}
                                </button>
                            ))}
                        </div>
                    </div>
                    <p>
                        {t(
                            "Generate a file, then download it within 15 minutes. Only your current assignment can retrieve it.",
                            "أنشئ الملف ثم نزّله خلال ١٥ دقيقة. يتطلب التنزيل استخدام التكليف الحالي نفسه.",
                        )}
                    </p>
                    {d.files
                        .filter((file) => file.edition_id === e.id)
                        .map((file) => (
                            <a
                                key={file.id}
                                className="line"
                                href={"/report-files/" + file.id}
                                download
                            >
                                <Download />
                                {t("Download", "تنزيل")}{" "}
                                {file.format.toUpperCase()}
                                <small>
                                    {t("Expires", "ينتهي")}{" "}
                                    <bdi>{file.expires_at}</bdi>
                                </small>
                            </a>
                        ))}
                </section>
            )}
        </>
    );
}

export function Reports({
    brand,
    language,
}: {
    brand: React.ReactNode;
    language: React.ReactNode;
}) {
    const { props: d } = usePage<Data>(),
        analyst = d.grant.role === "DA";
    const first =
        d.editions.find((e) => e.status === "pending") || d.editions[0];
    const [id, choose] = useState(d.focus || first?.id || d.specs[0]?.id || "");
    const [base, copy] = useState<Spec>();
    useEffect(() => {
        if (d.focus) choose(d.focus);
    }, [d.focus, d.files]);
    const template = d.specs.find((s) => s.id === id),
        edition = d.editions.find((e) => e.id === id);
    const navigate = (v: string, s?: Spec) => {
        copy(s);
        choose(v);
        window.scrollTo(0, 0);
    };
    return (
        <div className="analytics studio">
            <aside>
                {brand}
                <nav>
                    {analyst ? (
                        <>
                            <button
                                className={!id ? "active" : ""}
                                onClick={() => navigate("")}
                            >
                                <PenLine />
                                {t("Create report", "إنشاء تقرير")}
                            </button>
                            <button
                                className={template ? "active" : ""}
                                onClick={() => navigate(d.specs[0]?.id || "")}
                            >
                                <FolderOpen />
                                {t("Definitions", "التعريفات")} ·{" "}
                                {d.specs.length}
                            </button>
                        </>
                    ) : (
                        <Link href="/analytics">
                            <LayoutDashboard />
                            {t("Dashboard", "لوحة المؤشرات")}
                        </Link>
                    )}
                    <button
                        className={edition ? "active" : ""}
                        onClick={() => navigate(first?.id || "")}
                    >
                        <FileBarChart />
                        {t("Editions", "الإصدارات")} · {d.editions.length}
                    </button>
                </nav>
                <div className="bottom">
                    <ShieldCheck />
                    {analyst
                        ? t("Data analyst", "محلل البيانات")
                        : t("National review", "المراجعة الوطنية")}
                    <code>{d.staff}</code>
                </div>
            </aside>
            <main>
                <header>
                    <small>
                        <ShieldCheck />
                        {t(
                            "Synthetic data · local use",
                            "بيانات تجريبية · استخدام محلي",
                        )}
                    </small>
                    {language}
                    <button
                        className="plain"
                        aria-label={t("Sign out", "تسجيل الخروج")}
                        onClick={() => router.post("/logout")}
                    >
                        <LogOut />
                    </button>
                </header>
                <div className="content">
                    <div className="row">
                        <h1>
                            {analyst
                                ? t("Custom reports", "التقارير المخصصة")
                                : t("Release review", "اعتماد التقارير")}
                        </h1>
                        <button onClick={() => router.reload()}>
                            <RefreshCw />
                            {t("Refresh", "تحديث")}
                        </button>
                    </div>
                    {Object.keys(d.errors).length > 0 && (
                        <p role="alert">
                            {msgs[String(d.errors.report)] ||
                                t(
                                    "Check the report fields.",
                                    "راجع حقول التقرير.",
                                )}
                        </p>
                    )}
                    <div className="studio-grid">
                        <div className="work">
                            {edition ? (
                                <EditionView key={id} e={edition} d={d} />
                            ) : template ? (
                                <TemplateView
                                    key={id}
                                    s={template}
                                    revise={d.editions.some(
                                        (x) => x.spec_id === id,
                                    )}
                                    edit={() =>
                                        navigate("", template.definition)
                                    }
                                />
                            ) : analyst ? (
                                <Builder
                                    key={JSON.stringify(base)}
                                    d={d}
                                    base={base}
                                />
                            ) : (
                                <section className="empty">
                                    {t(
                                        "No editions yet. Prepare one using the analyst account.",
                                        "لا توجد إصدارات بعد. أعدّ تقريرًا باستخدام حساب محلل البيانات.",
                                    )}
                                </section>
                            )}
                        </div>
                        <div className="library">
                            {analyst && (
                                <section>
                                    <h2>
                                        {t(
                                            "Saved definitions",
                                            "التعريفات المحفوظة",
                                        )}
                                    </h2>
                                    {!d.specs.length && (
                                        <p>
                                            {t(
                                                "Save your first definition.",
                                                "احفظ أول تعريف للتقرير.",
                                            )}
                                        </p>
                                    )}
                                    {d.specs.map((s) => (
                                        <button
                                            key={s.id}
                                            aria-pressed={s.id === id}
                                            onClick={() => navigate(s.id)}
                                        >
                                            <bdi>{s.definition.title}</bdi>
                                            <small>
                                                {s.definition.month} ·{" "}
                                                {dimension(
                                                    s.definition.grouping,
                                                )}
                                            </small>
                                        </button>
                                    ))}
                                </section>
                            )}
                            <section>
                                <h2>{t("Edition history", "سجل الإصدارات")}</h2>
                                {!d.editions.length && (
                                    <p>
                                        {t(
                                            "No editions yet.",
                                            "لا توجد إصدارات بعد.",
                                        )}
                                    </p>
                                )}
                                {d.editions.map((e) => (
                                    <button
                                        key={e.id}
                                        aria-pressed={e.id === id}
                                        onClick={() => navigate(e.id)}
                                    >
                                        <bdi>{e.snapshot.definition.title}</bdi>
                                        <small>
                                            {e.snapshot.definition.month} · V
                                            {e.revision} · {statuses[e.status]}
                                        </small>
                                    </button>
                                ))}
                            </section>
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}
