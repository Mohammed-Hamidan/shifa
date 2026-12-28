import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
    createInertiaApp,
    Link,
    router,
    usePage,
    useForm,
} from "@inertiajs/react";
import {
    LayoutDashboard,
    Users,
    CalendarDays,
    LogOut,
    ArrowRight,
    Plus,
    Search,
    Languages,
    Building2,
    CheckCircle2,
    ArrowUpRight,
    ChevronRight,
    CalendarClock,
    Pencil,
    X,
    ShieldCheck,
} from "lucide-react";
import "../css/app.css";
import { Clinical } from "./clinical";
const Referrals = React.lazy(() =>
    import("./referrals").then(({ Referrals }) => ({ default: Referrals })),
);
const Contacts = React.lazy(() => import("./contacts"));
import { ContactRound } from "lucide-react";
import { ArrowLeftRight } from "lucide-react";
const Pharmacy = React.lazy(() =>
    import("./pharmacy").then(({ Pharmacy }) => ({ default: Pharmacy })),
);
import { Pill } from "lucide-react";
import { FlaskConical } from "lucide-react";
import { BellLink, Inbox } from "./inbox";
import { Analytics } from "./analytics";
import { Reports } from "./reports";
import { Care, Cases, PatientReports } from "./care";
import { Activity } from "lucide-react";
import {
    AccessLogin,
    Directory,
    Scope,
    Switcher,
    type Staff,
} from "./directory";

type Patient = {
    id: string;
    alias: string;
    reference: string;
    birth_year: number;
    sex: string;
    version: number;
};
type Visit = Pick<Patient, "alias" | "reference"> & {
    id: string;
    visit_date: string;
    status: string;
    patient_id: string;
};
type Data = Staff & {
    today: string;
    facility: string;
    patients: Patient[];
    patient: Patient;
    visits: Visit[];
    recent: Patient[];
    week: { date: string; count: number }[];
    total: number;
    errors: Record<string, string>;
};
let ar = localStorage.lang !== "en";
const t = (en: string, arabic: string) => (ar ? arabic : en);
const date = (s: string, weekday = false) =>
    new Date(s + "T12:00:00").toLocaleDateString(
        ar ? "ar-LY" : "en-GB",
        weekday
            ? { weekday: "short" }
            : { day: "numeric", month: "short", year: "numeric" },
    );
const status = (s: string) =>
    ({
        scheduled: t("Scheduled", "مجدول"),
        completed: t("Completed", "مكتمل"),
        cancelled: t("Cancelled", "ملغى"),
    })[s];
const sex = (s: string) =>
    ({
        M: t("Male", "ذكر"),
        F: t("Female", "أنثى"),
        U: t("Unspecified", "غير محدد"),
    })[s];
function Brand() {
    return (
        <div className="brand" dir="ltr">
            <svg
                width="34"
                viewBox="0 0 514 562"
                fill="none"
                stroke="currentColor"
                strokeWidth="67"
            >
                <path d="M480.5 165V33.5H203A169.5 169.5 0 1 0 334 310.5" />
                <path d="M33.5 397V528.5H311A169.5 169.5 0 1 0 180 251.5" />
            </svg>{" "}
            SHIFA <small>شفاء</small>
        </div>
    );
}
function Language() {
    return (
        <button
            className="plain"
            onClick={() => {
                localStorage.lang = ar ? "en" : "ar";
                location.reload();
            }}
        >
            <Languages />
            {ar ? "English" : "العربية"}
        </button>
    );
}
function Login() {
    const { demoEnabled } = usePage<{ demoEnabled: boolean }>().props;
    return (
        <div className="login">
            <section>
                <Brand />
                <div>
                    <span dir="ltr">
                        SHIFA / LY · {demoEnabled ? "LOCAL" : "PRIVATE PREVIEW"}
                    </span>
                    <h1>{t("Facility workspace", "مساحة عمل المرفق")}</h1>
                    <p>
                        {demoEnabled
                            ? t(
                                  "Choose a demonstration role or sign in with a local staff account.",
                                  "اختر دورًا للتجربة أو سجّل الدخول بحساب موظف محلي.",
                              )
                            : t(
                                  "Sign in with your assigned test account.",
                                  "سجّل الدخول بحساب الاختبار المخصّص لك.",
                              )}
                    </p>
                    <AccessLogin />
                </div>
                <div className="row">
                    <Language />
                    <small>
                        {t("Synthetic data only", "بيانات وهمية فقط")}
                    </small>
                </div>
            </section>
            <div className="art">
                <Brand />
            </div>
        </div>
    );
}
function PatientLink({
    p,
}: {
    p: Pick<Patient, "alias" | "reference" | "id">;
}) {
    return (
        <Link className="person" href={"/patients/" + p.id}>
            <i>{p.alias.slice(0, 2)}</i>
            <div>
                <b dir="auto">{p.alias}</b>
                <code dir="ltr">{p.reference}</code>
            </div>
        </Link>
    );
}
function Visits({ items, today }: { items: Visit[]; today: string }) {
    const [busy, setBusy] = useState(false);
    function change(v: Visit, s: string) {
        if (
            !confirm(
                (s === "cancelled"
                    ? t("Cancel appointment", "إلغاء الموعد")
                    : t("Mark as completed", "تأكيد إتمام الموعد")) +
                    " · " +
                    v.reference +
                    " · " +
                    date(v.visit_date) +
                    "?",
            )
        )
            return;
        setBusy(true);
        router.patch(
            "/visits/" + v.id,
            { status: s },
            { preserveScroll: true, onFinish: () => setBusy(false) },
        );
    }
    return (
        <>
            {items.map((v) => (
                <div className="line" key={v.id}>
                    <PatientLink p={{ ...v, id: v.patient_id }} />
                    <time>{date(v.visit_date)}</time>
                    <span className={"badge " + v.status}>
                        {status(v.status)}
                    </span>
                    {v.status === "scheduled" && (
                        <div className="actions">
                            {v.visit_date <= today && (
                                <button
                                    disabled={busy}
                                    onClick={() => change(v, "completed")}
                                >
                                    {t("Complete", "إتمام")}
                                </button>
                            )}
                            <button
                                className="red"
                                disabled={busy}
                                onClick={() => change(v, "cancelled")}
                            >
                                {t("Cancel", "إلغاء")}
                            </button>
                        </div>
                    )}
                </div>
            ))}
            {!items.length && (
                <p className="empty">
                    {t("No appointments to show.", "لا توجد مواعيد لعرضها.")}
                </p>
            )}
        </>
    );
}
function Dashboard({ total, week, recent, visits, today }: Data) {
    const cards = [
        {
            label: t("Registered patients", "المرضى المسجلون"),
            n: total,
            icon: Users,
            url: "/patients",
        },
        {
            label: t("Appointments today", "مواعيد اليوم"),
            n: visits.filter((v) => v.status !== "cancelled").length,
            icon: CalendarDays,
            url: "/appointments?filter=today",
        },
        {
            label: t("Completed today", "المكتملة اليوم"),
            n: visits.filter((v) => v.status === "completed").length,
            icon: CheckCircle2,
            url: "/appointments?filter=done",
        },
        {
            label: t("Scheduled · 7 days", "المجدولة خلال ٧ أيام"),
            n: week.reduce((n, d) => n + d.count, 0),
            icon: CalendarClock,
            url: "/appointments?filter=week",
        },
    ];
    return (
        <>
            <div className="cards">
                {cards.map((c) => (
                    <Link key={c.label} href={c.url}>
                        <div className="row">
                            <c.icon />
                            <ArrowUpRight />
                        </div>
                        <strong>{c.n}</strong>
                        {c.label}
                    </Link>
                ))}
            </div>
            <div className="cols">
                <section>
                    <div className="row">
                        <h2>{t("Upcoming workload", "المواعيد القادمة")}</h2>
                        <small>
                            {t("Next 7 days", "الأيام السبعة المقبلة")}
                        </small>
                    </div>
                    <div className="chart">
                        {week.map((d) => (
                            <Link
                                key={d.date}
                                href={
                                    "/appointments?filter=scheduled&date=" +
                                    d.date
                                }
                                title={date(d.date)}
                            >
                                <b>{d.count}</b>
                                <div
                                    style={{
                                        height: Math.max(
                                            2,
                                            (d.count * 126) /
                                                Math.max(
                                                    1,
                                                    ...week.map((d) => d.count),
                                                ),
                                        ),
                                    }}
                                />
                                <small>{date(d.date, true)}</small>
                            </Link>
                        ))}
                    </div>
                </section>
                <section>
                    <div className="row">
                        <h2>{t("Recent registrations", "أحدث التسجيلات")}</h2>
                        <Link href="/patients">
                            {t("View all", "عرض الكل")}
                        </Link>
                    </div>
                    {recent.slice(0, 4).map((p) => (
                        <PatientLink key={p.id} p={p} />
                    ))}
                </section>
            </div>
            <section>
                <div className="row">
                    <h2>{t("Today's appointments", "مواعيد اليوم")}</h2>
                    <Link href="/appointments">
                        {t("All appointments", "كل المواعيد")}
                    </Link>
                </div>
                <Visits items={visits} today={today} />
            </section>
        </>
    );
}
function Editor({
    patient,
    today,
    close,
}: {
    patient?: Patient;
    today: string;
    close: () => void;
}) {
    const dialog = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        dialog.current?.showModal();
    }, []);
    const f = useForm({
        alias: patient?.alias ?? "",
        birth_year: String(patient?.birth_year ?? ""),
        sex: patient?.sex ?? "U",
        version: patient?.version ?? 1,
    });
    return (
        <dialog ref={dialog} onCancel={close} aria-labelledby="title">
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    const options = { onSuccess: () => close() };
                    patient
                        ? f.put("/patients/" + patient.id, options)
                        : f.post("/patients", options);
                }}
            >
                <div className="row">
                    <h2 id="title">
                        {patient
                            ? t("Edit record", "تعديل السجل")
                            : t("Register patient", "تسجيل مريض")}
                    </h2>
                    <button
                        type="button"
                        aria-label={t("Close", "إغلاق")}
                        onClick={close}
                    >
                        <X />
                    </button>
                </div>
                <p>
                    {t(
                        "Use fictional details only.",
                        "استخدم بيانات وهمية فقط.",
                    )}
                </p>
                <label>
                    {t("Demo alias", "اسم مستعار تجريبي")}
                    <input
                        required
                        minLength={2}
                        maxLength={50}
                        value={f.data.alias}
                        onChange={(e) => f.setData("alias", e.target.value)}
                    />
                </label>
                <label>
                    {t("Birth year", "سنة الميلاد")}
                    <input
                        required
                        type="number"
                        min={1900}
                        max={today.slice(0, 4)}
                        value={f.data.birth_year}
                        onChange={(e) =>
                            f.setData("birth_year", e.target.value)
                        }
                    />
                </label>
                <label>
                    {t("Sex", "الجنس")}
                    <select
                        value={f.data.sex}
                        onChange={(e) => f.setData("sex", e.target.value)}
                    >
                        {["U", "F", "M"].map((s) => (
                            <option value={s} key={s}>
                                {sex(s)}
                            </option>
                        ))}
                    </select>
                </label>
                {f.hasErrors && (
                    <p role="alert">
                        {f.errors.version
                            ? t(
                                  "Record changed. Reload before editing.",
                                  "تغير السجل. أعد تحميل الصفحة قبل التعديل.",
                              )
                            : t("Check all fields.", "تحقق من الحقول.")}
                    </p>
                )}
                <button className="primary" disabled={f.processing}>
                    {t("Save record", "حفظ السجل")}
                </button>
            </form>
        </dialog>
    );
}

function Registry({ patients }: Data) {
    const [q, set] = useState("");
    const filtered = patients.filter((p) =>
        (p.alias + " " + p.reference)
            .toLowerCase()
            .includes(q.trim().toLowerCase()),
    );
    return (
        <section>
            <div className="row">
                <label className="search">
                    <Search />
                    <input
                        type="search"
                        value={q}
                        onChange={(e) => set(e.target.value)}
                        placeholder={t(
                            "Search by alias or ID",
                            "البحث بالاسم أو الرقم",
                        )}
                    />
                </label>
                <code>
                    {filtered.length} / {patients.length}
                </code>
            </div>
            {filtered.map((p) => (
                <div className="line" key={p.id}>
                    <PatientLink p={p} />
                    <span>{sex(p.sex)}</span>
                    <code>{p.birth_year}</code>
                    <Link href={"/patients/" + p.id} aria-label={p.reference}>
                        <ChevronRight className="flip" />
                    </Link>
                </div>
            ))}
            {!filtered.length && (
                <p className="empty">
                    {t("No matching patients", "لا توجد نتائج")}
                </p>
            )}
        </section>
    );
}
function Profile({ patient: p, today, visits }: Data) {
    const f = useForm({ visit_date: today });
    return (
        <>
            <Link href="/patients">{t("All patients", "كل المرضى")}</Link>
            <Link href={"/referrals?patient=" + p.id}>
                {t("Refer patient", "إحالة المريض")}
            </Link>
            <Link className="primary" href={"/clinical/" + p.id}>
                {t("Clinical record & tests", "السجل السريري والفحوص")}
            </Link>
            <div className="cols">
                <section>
                    <h2>{p.alias}</h2>
                    <code>{p.reference}</code>
                    <div className="line">
                        {t("Birth year", "سنة الميلاد")}
                        <b>{p.birth_year}</b>
                    </div>
                    <div className="line">
                        {t("Sex", "الجنس")}
                        <b>{sex(p.sex)}</b>
                    </div>
                </section>
                <section>
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            f.post("/patients/" + p.id + "/visits", {
                                preserveScroll: true,
                            });
                        }}
                    >
                        <label>
                            {t("Appointment date", "تاريخ الموعد")}
                            <input
                                type="date"
                                required
                                min={today}
                                value={f.data.visit_date}
                                onChange={(e) =>
                                    f.setData("visit_date", e.target.value)
                                }
                            />
                        </label>
                        {f.errors.visit_date && (
                            <p role="alert">
                                {t(
                                    "Choose an unused date from today onwards.",
                                    "اختر تاريخًا متاحًا بدءًا من اليوم.",
                                )}
                            </p>
                        )}
                        <button className="primary" disabled={f.processing}>
                            <Plus />
                            {t("Schedule appointment", "حجز موعد")}
                        </button>
                        {f.recentlySuccessful && (
                            <small role="status">
                                {t("Appointment saved", "تم حفظ الموعد")}
                            </small>
                        )}
                    </form>
                </section>
            </div>
            <section>
                <Cases patient={p.id} />
            </section>
            <section>
                <h2>{t("Appointment history", "سجل المواعيد")}</h2>
                <Visits items={visits} today={today} />
            </section>
        </>
    );
}
function Appointments({ today, visits }: Data) {
    const params = new URLSearchParams(location.search);
    const [day, setDay] = useState(params.get("date") || "");
    const [filter, set] = useState(params.get("filter") || "all");
    const items = visits.filter((v) =>
        day
            ? v.visit_date === day && (filter === "all" || v.status === filter)
            : filter === "today"
              ? v.visit_date === today && v.status !== "cancelled"
              : filter === "done"
                ? v.visit_date === today && v.status === "completed"
                : filter === "week"
                  ? v.status === "scheduled" &&
                    v.visit_date >= today &&
                    Date.parse(v.visit_date) - Date.parse(today) < 7 * 86400000
                  : filter === "all" || v.status === filter,
    );
    return (
        <section>
            <div className="row">
                <select
                    aria-label={t("Filter", "تصفية")}
                    value={filter}
                    onChange={(e) => {
                        setDay("");
                        set(e.target.value);
                    }}
                >
                    <option value="all">
                        {t("All appointments", "كل المواعيد")}
                    </option>
                    <option value="today">
                        {t("Today · active", "اليوم · غير الملغاة")}
                    </option>
                    <option value="done">
                        {t("Completed today", "المكتملة اليوم")}
                    </option>
                    <option value="week">
                        {t("Next 7 days · scheduled", "المجدولة خلال ٧ أيام")}
                    </option>
                    {["scheduled", "completed", "cancelled"].map((s) => (
                        <option key={s} value={s}>
                            {status(s)}
                        </option>
                    ))}
                </select>
                <input
                    aria-label={t("Date", "التاريخ")}
                    type="date"
                    value={day}
                    onChange={(e) => {
                        set("all");
                        setDay(e.target.value);
                    }}
                />
                <code>{items.length}</code>
            </div>
            <Visits items={items} today={today} />
        </section>
    );
}
function Workspace() {
    const { component, props, url } = usePage<Data>();
    document.documentElement.dataset.context = props.context || "";
    const [edit, setEdit] = useState(false);
    useEffect(() => {
        setEdit(false);
    }, [component]);
    if (component === "Login") return <Login />;
    if (component === "Notifications")
        return (
            <Inbox
                key={props.context}
                brand={<Brand />}
                language={<Language />}
            />
        );
    const tools = (
        <>
            <BellLink />
            <Language />
        </>
    );
    if (component === "Analytics")
        return <Analytics brand={<Brand />} language={tools} />;
    if (component === "Reports")
        return <Reports brand={<Brand />} language={tools} />;
    if (component === "CheckIn")
        return <PatientReports brand={<Brand />} language={tools} />;
    if (component === "Workspaces" || component === "Directory")
        return (
            <Directory
                key={props.context}
                brand={<Brand />}
                language={component === "Directory" ? tools : <Language />}
            />
        );
    const nav = [
        { url: "/", icon: LayoutDashboard, title: t("Overview", "نظرة عامة") },
        { url: "/patients", icon: Users, title: t("Patients", "المرضى") },
        {
            url: "/appointments",
            icon: CalendarDays,
            title: t("Appointments", "المواعيد"),
        },
        {
            url: "/care",
            icon: Activity,
            title: t("TB follow-up", "متابعة السل"),
        },
    ];
    nav.push({
        url: "/lab",
        icon: FlaskConical,
        title: t("Laboratory", "المختبر"),
    });
    nav.push({
        url: "/pharmacy",
        icon: Pill,
        title: t("Pharmacy", "الصيدلية"),
    });
    nav.push({
        url: "/referrals",
        icon: ArrowLeftRight,
        title: t("Referrals", "الإحالات"),
    });
    nav.push({
        url: "/contacts",
        icon: ContactRound,
        title: t("Contacts", "المخالطون"),
    });
    const index =
        component === "Contacts"
            ? 8
            : component === "Referrals"
              ? 7
              : component === "Pharmacy"
                ? 6
                : component === "Laboratory"
                  ? 4
                  : component === "Clinical"
                    ? 5
                    : component === "Dashboard"
                      ? 0
                      : component === "Appointments"
                        ? 2
                        : ["Episode", "Care"].includes(component)
                          ? 3
                          : 1;
    return (
        <>
            <aside>
                <Brand />
                <nav className="officer-nav">
                    {nav.map((x, i) =>
                        (props.grant.role === "LT" && i !== 4) ||
                        (props.grant.role === "PH" && i !== 5) ? null : (
                            <Link
                                key={i}
                                className={
                                    (index === 8
                                        ? 7
                                        : index === 7
                                          ? 6
                                          : index === 5
                                            ? 1
                                            : index === 6
                                              ? 5
                                              : index) === i
                                        ? "active"
                                        : ""
                                }
                                href={x.url}
                            >
                                <x.icon />
                                {x.title}
                            </Link>
                        ),
                    )}
                </nav>
                <div className="bottom">
                    <Building2 />
                    <Scope />
                    <code>{props.facility}</code>
                </div>
            </aside>
            <main>
                <header>
                    <small>
                        <ShieldCheck />
                        {t(
                            "Local demo · Synthetic data only",
                            "نسخة محلية · بيانات وهمية فقط",
                        )}
                    </small>
                    {tools}
                    <Switcher />
                    <button
                        className="plain"
                        onClick={() => router.post("/logout")}
                        aria-label={t("Sign out", "تسجيل الخروج")}
                    >
                        <LogOut />
                    </button>
                </header>
                <div className="content">
                    <div className="row">
                        <div>
                            <small>{date(props.today)}</small>
                            <h1>
                                {index === 8
                                    ? nav[7].title
                                    : index === 7
                                      ? nav[6].title
                                      : index === 6
                                        ? nav[5].title
                                        : index === 5
                                          ? t(
                                                "Clinical record",
                                                "السجل السريري",
                                            )
                                          : component === "Patient"
                                            ? t("Patient record", "ملف المريض")
                                            : nav[index].title}
                            </h1>
                        </div>
                        {index < 2 && (
                            <button
                                className="primary"
                                onClick={() => setEdit(true)}
                            >
                                {props.patient ? <Pencil /> : <Plus />}
                                {props.patient
                                    ? t("Edit record", "تعديل السجل")
                                    : t("Register patient", "تسجيل مريض")}
                            </button>
                        )}
                    </div>
                    {props.errors?.status && (
                        <p role="alert">
                            {t(
                                "Appointment changed or unavailable. Refresh the list.",
                                "تغير الموعد أو تعذر تحديثه. أعد تحميل القائمة.",
                            )}
                        </p>
                    )}
                    {index === 8 ? (
                        <React.Suspense
                            fallback={<p>{t("Loading…", "جارٍ التحميل…")}</p>}
                        >
                            <Contacts key={props.context + url} />
                        </React.Suspense>
                    ) : index === 7 ? (
                        <React.Suspense
                            fallback={
                                <p role="status">
                                    {t(
                                        "Loading referrals…",
                                        "جارٍ تحميل الإحالات…",
                                    )}
                                </p>
                            }
                        >
                            <Referrals key={props.context + url} />
                        </React.Suspense>
                    ) : index === 6 ? (
                        <React.Suspense
                            fallback={<p>{t("Loading…", "جارٍ التحميل…")}</p>}
                        >
                            <Pharmacy key={props.context + url} />
                        </React.Suspense>
                    ) : index >= 4 ? (
                        <Clinical key={props.context + component + url} />
                    ) : index === 0 ? (
                        <Dashboard {...props} />
                    ) : index === 2 ? (
                        <Appointments {...props} />
                    ) : index === 3 ? (
                        <Care key={component + props.facility} />
                    ) : props.patient ? (
                        <Profile key={props.patient.id} {...props} />
                    ) : (
                        <Registry {...props} />
                    )}
                    {edit && (
                        <Editor
                            patient={props.patient}
                            today={props.today}
                            close={() => setEdit(false)}
                        />
                    )}
                </div>
            </main>
        </>
    );
}
document.documentElement.lang = ar ? "ar" : "en";
if (window.isSecureContext && "serviceWorker" in navigator) {
    navigator.serviceWorker
        .register("/sw.js")
        .catch(() => console.warn("Offline page unavailable"));
}
router.on("before", (event) => {
    const context = document.documentElement.dataset.context;
    if (context) event.detail.visit.headers["X-Workspace"] = context;
});
document.documentElement.dir = ar ? "rtl" : "ltr";
window.addEventListener("pageshow", (e) => {
    if (e.persisted) location.reload();
});
createInertiaApp({
    resolve: () => Workspace,
    setup({ el, App, props }) {
        createRoot(el!).render(<App {...props} />);
    },
});
