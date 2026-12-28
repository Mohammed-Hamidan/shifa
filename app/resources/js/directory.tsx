import React, { useState, useRef, useEffect } from "react";
import { usePage, router, Link, useForm } from "@inertiajs/react";
import {
    Building2,
    Users,
    ShieldCheck,
    LogOut,
    ArrowLeftRight,
    ClipboardList,
    ArrowRight,
    Monitor,
    History,
    Plus,
    X,
    KeyRound,
} from "lucide-react";
import "./directory.css";
const ar = localStorage.lang !== "en";
const t = (a: string, b: string) => (ar ? b : a);
type Grant = {
    clinical_sign: boolean;
    id: string;
    site: string;
    role: string;
    region: string;
    ar: string;
    en: string;
};
export type Staff = {
    facility: string;
    grant: Grant;
    choices: Grant[];
    context: string;
    staff: string;
};
type Site = {
    code: string;
    en: string;
    ar: string;
    service: string;
    region: string;
    opens: string;
    state: string;
};
type Assignment = {
    clinical_sign: boolean;
    id: string;
    role: string;
    site: string;
    handle: string;
    state: string;
    starts: string;
    ends: string;
    sponsor: number;
    expired: number;
};
type Info = Staff & {
    sites: Site[];
    today: string;
    assignments: Assignment[];
    actor: number;
    invitation?: string;
    users: { handle: string; id: number; enabled: boolean }[];
    devices: { id: string; handle: string; started: string; seen: string }[];
    events: {
        handle: string;
        action: string;
        target: string;
        reason: string;
        created_at: string;
    }[];
    schedule: { visit_date: string; total: number }[];
};
const role = (r: string) =>
    ({
        HO: t("Healthcare officer", "مسؤول الرعاية الصحية"),
        LT: t("Lab technician", "فني المختبر"),
        PH: t("Pharmacist", "الصيدلي"),
        CL: t("Clinical signer", "موظف مخوّل بالتوقيع"),
        PT: t("Patient", "المريض"),
        FM: t("Facility manager", "مدير المرفق"),
        SA: t("System administrator", "مسؤول النظام"),
        RC: t("Regional coordinator", "المنسق الإقليمي"),
        NM: t("Programme manager", "مدير البرنامج الوطني"),
        DA: t("Data analyst", "محلل البيانات"),
    })[r];
const siteName = (g: Grant | Site) => (ar ? g.ar : g.en);
const label = (s: string) =>
    ({
        pending: t("Pending review", "بانتظار المراجعة"),
        active: t("Active", "نشط"),
        invited: t("Invited", "تمت الدعوة"),
        draft: t("Draft", "مسودة"),
        returned: t("Returned", "مُعاد"),
        retired: t("Retired", "متوقف"),
        revoked: t("Revoked", "مسحوب"),
        rejected: t("Rejected", "مرفوض"),
        expired: t("Expired", "منتهي"),
        scheduled: t("Upcoming", "قادم"),
    })[s] || s;
const region = (s: string) =>
    s === "West" ? t("West", "الغرب") : t("East", "الشرق");
const actions: Record<string, string> = {
    approve: t("Approve", "اعتماد"),
    return: t("Return", "إعادة"),
    retire: t("Retire", "إيقاف"),
    accept: t("Approve access", "اعتماد الصلاحية"),
    reject: t("Reject", "رفض"),
    revoke: t("Revoke", "سحب الصلاحية"),
    signout: t("End all sessions", "إنهاء كل الجلسات"),
    disconnect: t("End session", "إنهاء الجلسة"),
    disable: t("Suspend", "تعليق الحساب"),
    enable: t("Reactivate", "إعادة التفعيل"),
    propose: t("Propose facility", "اقتراح مرفق"),
    request: t("Request access", "طلب صلاحية"),
    context: t("Workspace selected", "اختيار مساحة العمل"),
    login: t("Sign in", "تسجيل الدخول"),
    activated: t("Activated", "تفعيل الحساب"),
};
function ErrorText() {
    const { errors } = usePage().props;
    const messages: Record<string, string> = {
        overlap: t(
            "An assignment or request already covers these dates.",
            "يوجد تكليف أو طلب يتداخل مع هذه المدة.",
        ),
        occupied: t(
            "Transfer all patient records before retiring a site.",
            "يجب نقل سجلات المرضى قبل إيقاف المرفق.",
        ),
        staffed: t(
            "Resolve staff assignments first.",
            "يجب تسوية تكليفات الموظفين أولاً.",
        ),
        credentials: t(
            "Invalid account or password.",
            "بيانات الدخول غير صحيحة.",
        ),
        disabled: t("This account is suspended.", "هذا الحساب معلق."),
        expired: t(
            "Invitation is invalid or expired.",
            "الدعوة غير صالحة أو منتهية.",
        ),
        unavailable: t(
            "Check the current status, dates and permissions.",
            "تحقق من الحالة والتواريخ والصلاحيات.",
        ),
        code: t(
            "Use a unique facility code such as ABC-12.",
            "استخدم رمزًا فريدًا مثل ABC-12.",
        ),
        handle: t(
            "Use 3–30 lowercase Latin letters, digits or underscores. Start with a letter.",
            "استخدم ٣ إلى ٣٠ حرفًا لاتينيًا صغيرًا أو رقمًا أو شرطة سفلية وابدأ بحرف.",
        ),
        ends: t(
            "End date must follow start date.",
            "تاريخ النهاية يجب أن يكون بعد البداية.",
        ),
    };
    const k = Object.keys(errors)[0];
    return k ? (
        <p role="alert">
            {messages[String(errors[k])] ||
                messages[k] ||
                t("Review the submitted fields.", "راجع الحقول المدخلة.")}
        </p>
    ) : null;
}
export function AccessLogin() {
    const { demoEnabled } = usePage<{ demoEnabled: boolean }>().props;
    const [mode, set] = useState(demoEnabled ? "demo" : "login");
    const f = useForm({
        handle: demoEnabled ? "officer" : "",
        password: "",
        token: "",
    });
    const tabs = [
        ["demo", t("Demo", "تجربة")],
        ["login", t("Sign in", "تسجيل الدخول")],
        ["activate", t("Invitation", "تفعيل دعوة")],
    ];
    return (
        <div className="access">
            <div
                className="options"
                style={
                    !demoEnabled
                        ? { gridTemplateColumns: "1fr 1fr" }
                        : undefined
                }
            >
                {tabs
                    .filter(([id]) => demoEnabled || id !== "demo")
                    .map(([id, title]) => (
                        <button
                            key={id}
                            aria-pressed={mode === id}
                            onClick={() => {
                                set(id);
                                f.setData({
                                    handle: id === "demo" ? "officer" : "",
                                    password: "",
                                    token: "",
                                });
                            }}
                        >
                            {title}
                        </button>
                    ))}
            </div>
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    f.post("/" + mode, {
                        onFinish: () => f.reset("password", "token"),
                    });
                }}
            >
                {mode === "demo" ? (
                    <label>
                        {t("Demo identity", "الحساب التجريبي")}
                        <select
                            value={f.data.handle}
                            onChange={(e) =>
                                f.setData("handle", e.target.value)
                            }
                        >
                            {[
                                ["officer", "HO"],
                                ["clinician", "CL"],
                                ["lab", "LT"],
                                ["pharmacist", "PH"],
                                ["patient", "PT"],
                                ["manager", "FM"],
                                ["regional", "RC"],
                                ["national", "NM"],
                                ["analyst", "DA"],
                                ["admin", "SA"],
                                ["reviewer", "SA"],
                            ].map(([h, r]) => (
                                <option key={h} value={h}>
                                    {role(r)} · {h}
                                </option>
                            ))}
                        </select>
                    </label>
                ) : (
                    <>
                        {mode === "login" ? (
                            <label>
                                {t("Username", "اسم المستخدم")}
                                <input
                                    required
                                    dir="ltr"
                                    autoComplete="username"
                                    value={f.data.handle}
                                    onChange={(e) =>
                                        f.setData("handle", e.target.value)
                                    }
                                />
                            </label>
                        ) : (
                            <label>
                                {t(
                                    "One-time invitation code",
                                    "رمز الدعوة لمرة واحدة",
                                )}
                                <input
                                    dir="ltr"
                                    required
                                    autoComplete="off"
                                    value={f.data.token}
                                    onChange={(e) =>
                                        f.setData("token", e.target.value)
                                    }
                                />
                            </label>
                        )}
                        <label>
                            {mode === "login"
                                ? t("Password", "كلمة المرور")
                                : t(
                                      "New password · 12+ characters",
                                      "كلمة مرور جديدة · ١٢ حرفًا على الأقل",
                                  )}
                            <input
                                required
                                minLength={mode === "login" ? 1 : 12}
                                maxLength={72}
                                type="password"
                                autoComplete={
                                    mode === "login"
                                        ? "current-password"
                                        : "new-password"
                                }
                                value={f.data.password}
                                onChange={(e) =>
                                    f.setData("password", e.target.value)
                                }
                            />
                        </label>
                    </>
                )}
                <ErrorText />
                <button className="primary" disabled={f.processing}>
                    {mode === "demo"
                        ? t("Enter demo workspace", "دخول المساحة التجريبية")
                        : mode === "login"
                          ? t("Sign in", "تسجيل الدخول")
                          : t("Activate account", "تفعيل الحساب")}
                    <ArrowRight className="flip" />
                </button>
            </form>
        </div>
    );
}
export function Scope() {
    const g = usePage<Staff>().props.grant;
    return <>{siteName(g) || role(g.role)}</>;
}
export function Switcher() {
    const { choices, grant } = usePage<Staff>().props;
    return choices?.length > 1 ? (
        <Link
            href="/workspaces"
            className="switch"
            title={t("Switch workspace", "تبديل المرفق")}
        >
            <ArrowLeftRight />
            <bdi>{grant?.site || grant?.role}</bdi>
        </Link>
    ) : null;
}
type Action = { key: string; target: string | number; name: string };
function Decision({ action, close }: { action: Action; close: () => void }) {
    const ref = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        ref.current?.showModal();
    }, []);
    const f = useForm({ target: action.target, reason: "" });
    return (
        <dialog ref={ref} onCancel={close}>
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    f.post("/directory/" + action.key, {
                        preserveScroll: true,
                        onSuccess: () => close(),
                    });
                }}
            >
                <div className="row">
                    <h2>{actions[action.key]}</h2>
                    <button
                        type="button"
                        onClick={close}
                        aria-label={t("Close", "إغلاق")}
                    >
                        <X />
                    </button>
                </div>
                <bdi>{action.name}</bdi>
                <label>
                    {t("Reason for audit log", "السبب في سجل التدقيق")}
                    <input
                        required
                        minLength={3}
                        maxLength={120}
                        value={f.data.reason}
                        onChange={(e) => f.setData("reason", e.target.value)}
                    />
                </label>
                <ErrorText />
                <button disabled={f.processing} className="primary">
                    {t("Confirm", "تأكيد")}
                </button>
            </form>
        </dialog>
    );
}
function Proposal({ today }: { today: string }) {
    const f = useForm({
        code: "",
        ar: "",
        en: "",
        service: "clinic",
        opens: today,
    });
    return (
        <section>
            <h2>{actions.propose}</h2>
            <form
                className="dirform"
                onSubmit={(e) => {
                    e.preventDefault();
                    f.post("/directory/propose", {
                        onSuccess: () => f.reset(),
                    });
                }}
            >
                <label>
                    {t("Facility code", "رمز المرفق")}
                    <input
                        dir="ltr"
                        required
                        placeholder="ABC-12"
                        value={f.data.code}
                        onChange={(e) => f.setData("code", e.target.value)}
                    />
                </label>
                <label>
                    {t("Arabic name", "الاسم العربي")}
                    <input
                        dir="rtl"
                        required
                        maxLength={70}
                        value={f.data.ar}
                        onChange={(e) => f.setData("ar", e.target.value)}
                    />
                </label>
                <label>
                    {t("English name", "الاسم الإنجليزي")}
                    <input
                        dir="ltr"
                        required
                        maxLength={70}
                        value={f.data.en}
                        onChange={(e) => f.setData("en", e.target.value)}
                    />
                </label>
                <label>
                    {t("Type", "النوع")}
                    <select
                        value={f.data.service}
                        onChange={(e) => f.setData("service", e.target.value)}
                    >
                        <option value="clinic">{t("Clinic", "عيادة")}</option>
                        <option value="hospital">
                            {t("Hospital", "مستشفى")}
                        </option>
                    </select>
                </label>
                <label>
                    {t("Opening date", "بدء العمل")}
                    <input
                        required
                        type="date"
                        min={today}
                        value={f.data.opens}
                        onChange={(e) => f.setData("opens", e.target.value)}
                    />
                </label>
                <button className="primary" disabled={f.processing}>
                    <Plus />
                    {t("Submit draft", "إرسال المسودة")}
                </button>
            </form>
        </section>
    );
}
function RequestForm({ data: d }: { data: Info }) {
    const sites = d.sites.filter(
        (s) => s.state === "active" && s.opens <= d.today,
    );
    const f = useForm({
        handle: "",
        site: d.grant.site || sites[0]?.code || "",
        role: "HO",
        starts: d.today,
        ends: "",
    });
    return (
        <section>
            <h2>{actions.request}</h2>
            <p>
                {t(
                    "Enter an existing username or a new one to invite a colleague. Another administrator must approve.",
                    "أدخل اسم مستخدم قائمًا أو اسمًا جديدًا لدعوة زميل. يشترط اعتماد مسؤول مستقل.",
                )}
            </p>
            <form
                className="dirform"
                onSubmit={(e) => {
                    e.preventDefault();
                    f.post("/directory/request", {
                        onSuccess: () => f.reset(),
                    });
                }}
            >
                <label>
                    {t("Username", "اسم المستخدم")}
                    <input
                        required
                        placeholder="staff_01"
                        dir="ltr"
                        value={f.data.handle}
                        onChange={(e) => f.setData("handle", e.target.value)}
                    />
                </label>
                <label>
                    {t("Facility", "المرفق")}
                    <select
                        required
                        value={f.data.site}
                        onChange={(e) => f.setData("site", e.target.value)}
                    >
                        {sites.map((s) => (
                            <option key={s.code} value={s.code}>
                                {siteName(s)} · {s.code}
                            </option>
                        ))}
                    </select>
                </label>
                <label>
                    {t("Role", "الدور")}
                    <select
                        value={f.data.role}
                        onChange={(e) => f.setData("role", e.target.value)}
                    >
                        <option value="HO">{role("HO")}</option>
                        {d.grant.role === "SA" && (
                            <option value="PH">{role("PH")}</option>
                        )}
                        {d.grant.role === "SA" && (
                            <option value="LT">{role("LT")}</option>
                        )}
                        {d.grant.role === "SA" && (
                            <option value="FM">{role("FM")}</option>
                        )}
                    </select>
                </label>
                <label>
                    {t("Start", "البداية")}
                    <input
                        type="date"
                        required
                        min={d.today}
                        value={f.data.starts}
                        onChange={(e) => f.setData("starts", e.target.value)}
                    />
                </label>
                <label>
                    {t("End · exclusive", "النهاية · غير مشمولة")}
                    <input
                        type="date"
                        required
                        min={f.data.starts}
                        value={f.data.ends}
                        onChange={(e) => f.setData("ends", e.target.value)}
                    />
                </label>
                <button disabled={f.processing} className="primary">
                    <Plus />
                    {actions.request}
                </button>
            </form>
        </section>
    );
}

export function Directory({
    brand,
    language,
}: {
    brand: React.ReactNode;
    language: React.ReactNode;
}) {
    const { props: d, component, flash } = usePage<Info>();
    const issued = flash.issued as string | undefined;
    const g = d.grant;
    const sa = g?.role === "SA",
        fm = g?.role === "FM",
        nm = g?.role === "NM",
        rc = g?.role === "RC";
    const [tab, setTab] = useState(sa || fm ? "access" : "sites");
    const [action, setAction] = useState<Action>();
    const [q, search] = useState("");
    const signout = (
        <button
            className="plain"
            aria-label={t("Sign out", "تسجيل الخروج")}
            onClick={() => router.post("/logout")}
        >
            <LogOut />
        </button>
    );
    const button = (key: string, target: string | number, name: string) => (
        <button
            className={
                [
                    "retire",
                    "revoke",
                    "disable",
                    "reject",
                    "disconnect",
                ].includes(key)
                    ? "red"
                    : ""
            }
            onClick={() => setAction({ key, target, name })}
        >
            {actions[key]}
        </button>
    );
    if (component === "Workspaces")
        return (
            <div className="chooser">
                <section>
                    <div className="row">
                        {brand}
                        {language}
                        {signout}
                    </div>
                    <h1>{t("Choose a workspace", "اختيار مساحة العمل")}</h1>
                    <code>{d.staff}</code>
                    {d.choices.map((c) => (
                        <button
                            className="choice"
                            key={c.id}
                            onClick={() =>
                                router.post("/workspaces", { grant: c.id })
                            }
                        >
                            <Building2 />
                            <div>
                                {siteName(c) || role(c.role)}
                                <small>
                                    {role(c.role)} · {c.site || c.role}
                                </small>
                            </div>
                            {g?.id === c.id ? (
                                <ShieldCheck />
                            ) : (
                                <ArrowRight className="flip" />
                            )}
                        </button>
                    ))}
                    {!d.choices.length && (
                        <p>
                            {t(
                                "No active assignments. Ask your facility manager to review your access.",
                                "لا يوجد تكليف سارٍ. راجع مدير المرفق للتحقق من صلاحياتك.",
                            )}
                        </p>
                    )}
                </section>
            </div>
        );
    const tabs = [
        {
            id: "access",
            title: t("Staff access", "صلاحيات الموظفين"),
            icon: ShieldCheck,
            show: sa || fm,
        },
        {
            id: "sites",
            title: t("Facilities", "المرافق الصحية"),
            icon: Building2,
            show: true,
        },
        {
            id: "users",
            title: t("Accounts", "الحسابات"),
            icon: Users,
            show: sa,
        },
        {
            id: "devices",
            title: t("Sessions", "الجلسات"),
            icon: Monitor,
            show: sa,
        },
        {
            id: "events",
            title: t("Audit log", "سجل التدقيق"),
            icon: History,
            show: sa,
        },
        {
            id: "schedule",
            title: t("Workload", "جدول العمل"),
            icon: ClipboardList,
            show: fm,
        },
    ];
    const match = (v: string) => v.toLowerCase().includes(q.toLowerCase());
    const visible = d.assignments?.filter((a) =>
        match(a.handle + " " + a.site + " " + a.role),
    );
    return (
        <div className="directory">
            <aside>
                {brand}
                <nav>
                    {(nm || rc || fm) && (
                        <Link href="/analytics">
                            <ClipboardList />
                            {t("Programme dashboard", "لوحة المؤشرات")}
                        </Link>
                    )}
                    {tabs
                        .filter((x) => x.show)
                        .map((x) => (
                            <button
                                key={x.id}
                                className={tab === x.id ? "active" : ""}
                                onClick={() => {
                                    setTab(x.id);
                                    search("");
                                }}
                            >
                                <x.icon />
                                {x.title}
                            </button>
                        ))}
                </nav>
                <div className="bottom">
                    <Scope />
                    <code>{d.staff}</code>
                </div>
            </aside>
            <main>
                <header>
                    <small>
                        <ShieldCheck />
                        {t("Local demo", "تجربة محلية")} · {d.staff}
                    </small>
                    <Switcher />
                    {language}
                    {signout}
                </header>
                <div className="content">
                    <div>
                        <small>
                            {role(g.role)} {g.region ? region(g.region) : ""}{" "}
                            {g.site}
                        </small>
                        <h1>{tabs.find((x) => x.id === tab)?.title}</h1>
                    </div>
                    {!action && <ErrorText />}
                    {tab === "access" && (
                        <>
                            {issued && (
                                <section className="notice">
                                    <KeyRound />
                                    <h2>
                                        {t("One-time code", "رمز لمرة واحدة")}
                                    </h2>
                                    <p>
                                        {t(
                                            "Copy now. Use Invitation on the login screen within 24 hours and before the grant ends.",
                                            "انسخ الرمز الآن. استخدم تفعيل دعوة في شاشة الدخول خلال ٢٤ ساعة وقبل انتهاء التكليف.",
                                        )}
                                    </p>
                                    <code dir="ltr">{issued}</code>
                                </section>
                            )}
                            <RequestForm data={d} />
                            <section>
                                <div className="row">
                                    <h2>
                                        {t(
                                            "Requests and assignments",
                                            "الطلبات والتكليفات",
                                        )}
                                    </h2>
                                    <input
                                        type="search"
                                        placeholder={t(
                                            "Search staff or site",
                                            "بحث بالموظف أو المرفق",
                                        )}
                                        value={q}
                                        onChange={(e) => search(e.target.value)}
                                    />
                                </div>
                                {visible.map((a) => {
                                    const state =
                                        a.expired ||
                                        ([
                                            "active",
                                            "invited",
                                            "pending",
                                        ].includes(a.state) &&
                                            a.ends <= d.today)
                                            ? "expired"
                                            : a.state === "active" &&
                                                a.starts > d.today
                                              ? "scheduled"
                                              : a.state;
                                    const name =
                                        a.handle +
                                        " · " +
                                        a.site +
                                        " · " +
                                        (a.clinical_sign ? "HO+" : a.role);
                                    return (
                                        <div className="line" key={a.id}>
                                            <div>
                                                <bdi>{name}</bdi>
                                                <code dir="ltr">
                                                    {a.starts} → {a.ends}
                                                </code>
                                            </div>
                                            <span className="badge">
                                                {label(state)}
                                            </span>
                                            {sa &&
                                                state === "pending" &&
                                                (d.actor === a.sponsor ? (
                                                    <small>
                                                        {t(
                                                            "Awaiting another administrator",
                                                            "بانتظار مسؤول آخر",
                                                        )}
                                                    </small>
                                                ) : (
                                                    <div className="actions">
                                                        {button(
                                                            "accept",
                                                            a.id,
                                                            name,
                                                        )}
                                                        {button(
                                                            "reject",
                                                            a.id,
                                                            name,
                                                        )}
                                                    </div>
                                                ))}
                                            {sa &&
                                                [
                                                    "active",
                                                    "invited",
                                                    "scheduled",
                                                ].includes(state) &&
                                                button("revoke", a.id, name)}
                                        </div>
                                    );
                                })}
                                {!visible.length && (
                                    <p className="empty">
                                        {t(
                                            "No matching requests",
                                            "لا توجد طلبات مطابقة",
                                        )}
                                    </p>
                                )}
                            </section>
                        </>
                    )}
                    {tab === "sites" && (
                        <>
                            {rc && <Proposal today={d.today} />}
                            <section>
                                <div className="row">
                                    <h2>
                                        {t(
                                            "Facility directory",
                                            "دليل المرافق",
                                        )}
                                    </h2>
                                    <code>{d.sites.length}</code>
                                </div>
                                {d.sites.map((s) => (
                                    <div className="line" key={s.code}>
                                        <div>
                                            <b>{siteName(s)}</b>
                                            <code dir="ltr">
                                                {s.code} · {s.opens}
                                            </code>
                                        </div>
                                        <small>
                                            {region(s.region)} ·{" "}
                                            {s.service === "clinic"
                                                ? t("Clinic", "عيادة")
                                                : t("Hospital", "مستشفى")}
                                        </small>
                                        <span className="badge">
                                            {label(
                                                s.state === "active" &&
                                                    s.opens > d.today
                                                    ? "scheduled"
                                                    : s.state,
                                            )}
                                        </span>
                                        {nm && s.state === "draft" && (
                                            <div className="actions">
                                                {button(
                                                    "approve",
                                                    s.code,
                                                    siteName(s),
                                                )}
                                                {button(
                                                    "return",
                                                    s.code,
                                                    siteName(s),
                                                )}
                                            </div>
                                        )}
                                        {nm &&
                                            s.state === "active" &&
                                            button(
                                                "retire",
                                                s.code,
                                                siteName(s),
                                            )}
                                    </div>
                                ))}
                            </section>
                        </>
                    )}
                    {tab === "users" && (
                        <section>
                            <div className="row">
                                <h2>
                                    {t("Local accounts", "الحسابات المحلية")}
                                </h2>
                                <input
                                    type="search"
                                    placeholder={t("Username", "اسم المستخدم")}
                                    value={q}
                                    onChange={(e) => search(e.target.value)}
                                />
                            </div>
                            {d.users
                                .filter((u) => match(u.handle))
                                .map((u) => (
                                    <div key={u.id} className="line">
                                        <b>{u.handle}</b>
                                        <span className="badge">
                                            {u.enabled
                                                ? label("active")
                                                : t("Suspended", "معلق")}
                                        </span>
                                        {[
                                            "admin",
                                            "reviewer",
                                            "regional",
                                            "national",
                                        ].includes(u.handle) ? (
                                            <small>
                                                {t(
                                                    "Reserved demo",
                                                    "حساب تجريبي محجوز",
                                                )}
                                            </small>
                                        ) : (
                                            <div className="actions">
                                                {u.enabled &&
                                                    button(
                                                        "signout",
                                                        u.id,
                                                        u.handle,
                                                    )}
                                                {button(
                                                    u.enabled
                                                        ? "disable"
                                                        : "enable",
                                                    u.id,
                                                    u.handle,
                                                )}
                                            </div>
                                        )}
                                    </div>
                                ))}
                        </section>
                    )}
                    {tab === "devices" && (
                        <section>
                            <h2>
                                {t(
                                    "Active sessions · last seen",
                                    "الجلسات النشطة · آخر ظهور",
                                )}
                            </h2>
                            {d.devices.map((v) => (
                                <div className="line" key={v.id}>
                                    <b>{v.handle}</b>
                                    <code dir="ltr">
                                        {v.id.slice(0, 8)} · {v.seen}
                                    </code>
                                    {button(
                                        "disconnect",
                                        v.id,
                                        v.handle + " · " + v.id.slice(0, 8),
                                    )}
                                </div>
                            ))}
                        </section>
                    )}
                    {tab === "events" && (
                        <section>
                            <h2>
                                {t(
                                    "Last 30 access events",
                                    "آخر ٣٠ إجراء وصول",
                                )}
                            </h2>
                            {d.events.map((v, i) => (
                                <div className="line" key={i}>
                                    <div>
                                        <b>
                                            {actions[v.action] || v.action} ·{" "}
                                            {v.handle}
                                        </b>
                                        <code dir="ltr">
                                            {v.created_at} ·{" "}
                                            {v.target.slice(0, 12)}
                                        </code>
                                    </div>
                                    <span>{v.reason}</span>
                                </div>
                            ))}
                        </section>
                    )}
                    {tab === "schedule" && (
                        <section>
                            <h2>
                                {t(
                                    "Scheduled visits · next seven days",
                                    "المواعيد المجدولة خلال سبعة أيام",
                                )}
                            </h2>
                            {d.schedule.map((v) => (
                                <div className="line" key={v.visit_date}>
                                    <code>{v.visit_date}</code>
                                    <b>{v.total}</b>
                                </div>
                            ))}
                            {!d.schedule.length && (
                                <p>
                                    {t(
                                        "No scheduled visits",
                                        "لا توجد مواعيد مجدولة",
                                    )}
                                </p>
                            )}
                        </section>
                    )}
                    {action && (
                        <Decision
                            action={action}
                            close={() => setAction(undefined)}
                        />
                    )}
                </div>
            </main>
        </div>
    );
}
