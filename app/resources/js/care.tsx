import React, { useState, useRef, useEffect } from "react";
import { Link, router, useForm, usePage } from "@inertiajs/react";
import {
    ArrowRight,
    CalendarDays,
    UserRound,
    House,
    WifiOff,
    Check,
    CheckCircle2,
    FileSignature,
    Headphones,
    LogOut,
    Plus,
    ShieldCheck,
    X,
    ClipboardList,
    Clock3,
} from "lucide-react";
import type { Staff } from "./directory";
import "./care.css";
const ar = localStorage.lang !== "en";
const t = (en: string, arabic: string) => (ar ? arabic : en);
type Episode = {
    id: string;
    patient_id: string;
    patient_ref: string;
    reference: string;
    alias: string;
    opened_at: string;
    closed_at: string | null;
    closure_reason: string;
    version: number;
    owner: string;
};
type Plan = {
    id: string;
    revision: number;
    signer: string;
    source: string;
    source_date: string;
    instructions: string;
    starts: string;
    until: string;
    signed_at: string;
};
type Day = {
    id: string;
    day: string;
    status: string;
    response: string | null;
    receipt: string | null;
    received_at: string | null;
    trigger_code: string | null;
    resolved_at: string | null;
    pause_reason: string | null;
    due_at: string;
    plan_id: string;
};
type Review = {
    id: string;
    kind: string;
    decision: string;
    basis: string;
    window_id: string;
    signer: string;
    signed_at: string;
    case_version: number;
};
type Props = Staff & {
    today: string;
    episodes: Episode[];
    episode: Episode;
    cases: Episode[];
    windows: Day[];
    plans: Plan[];
    reviews: Review[];
    pending: {
        episode_id: string;
        day: string;
        response: string;
        trigger_code: string;
    }[];
    days: Day[];
    appointments: string[];
    plan: { instructions: string; signed_at: string } | null;
    reference: string;
};
const date = (s: string) =>
    new Date(s.slice(0, 10) + "T12:00:00").toLocaleDateString(
        ar ? "ar-LY" : "en-GB",
        { month: "short", day: "numeric", year: "numeric" },
    );
const visit = (id: string) => "/care/" + id;
const titles: Record<string, string> = {
    plan: t("Sign a plan", "توقيع خطة"),
    review: t("Review follow-up", "مراجعة المتابعة"),
    outcome: t("Sign outcome", "توقيع النتيجة"),
    close: t("Close episode", "إغلاق الحالة"),
};
const labels: Record<string, string> = {
    received: t("Report received", "تم استلام البلاغ"),
    needs_help: t("Help requested", "طلب مساعدة"),
    upcoming: t("Upcoming", "قادم"),
    paused: t("Paused", "متوقف مؤقتًا"),
    awaiting: t("Awaiting report", "بانتظار البلاغ"),
    no_report: t("No report received", "لم يصل بلاغ"),
};
function State({ w }: { w: Day }) {
    const k = w.response === "needs_help" ? "needs_help" : w.status;
    return <span className={"badge " + k}>{labels[k]}</span>;
}
function Errors() {
    const e = usePage().props.errors;
    if (!Object.keys(e).length) return null;
    const errors: Record<string, string> = {
        active: t(
            "An active TB episode already exists.",
            "توجد حالة سل نشطة لهذا المريض.",
        ),
        stale: t(
            "This record changed. Reload before signing.",
            "تغير السجل. أعد تحميل الصفحة قبل التوقيع.",
        ),
        duration: t(
            "Choose a range of 1 to 90 days.",
            "اختر مدة من يوم إلى ٩٠ يومًا.",
        ),
        overlap: t(
            "Start after the last scheduled day.",
            "ابدأ بعد آخر يوم مجدول.",
        ),
        pause: t(
            "Choose a pause within the plan and state a reason.",
            "اختر يوم توقف ضمن الخطة مع ذكر السبب.",
        ),
        pending: t(
            "Resolve outstanding work and finish scheduled days first.",
            "أكمل أيام الخطة وأغلق المتابعات المفتوحة أولًا.",
        ),
        duplicate: t(
            "A receipt already exists. Refresh to check the result.",
            "يوجد إيصال سابق. حدّث الصفحة للتحقق.",
        ),
        ineligible: t(
            "This day is unavailable.",
            "هذا اليوم غير متاح للإبلاغ.",
        ),
    };
    return (
        <p role="alert">
            {errors[String(e.care)] ||
                t(
                    "Check the fields and dates, then try again.",
                    "راجع الحقول والتواريخ ثم أعد المحاولة.",
                )}
        </p>
    );
}
export function Cases({ patient }: { patient: string }) {
    const { episodes } = usePage<Props>().props;
    const f = useForm({});
    return (
        <>
            <div className="row">
                <h2>{t("TB episodes", "حالات السل")}</h2>
                {!episodes.some((e) => !e.closed_at) && (
                    <button
                        disabled={f.processing}
                        onClick={() => {
                            if (
                                confirm(
                                    t(
                                        "Open a TB episode under your responsibility?",
                                        "فتح حالة سل تحت مسؤوليتك؟",
                                    ),
                                )
                            )
                                f.post("/patients/" + patient + "/cases");
                        }}
                    >
                        <Plus />
                        {t("Open episode", "فتح حالة")}
                    </button>
                )}
            </div>
            <Errors />
            {episodes.map((c) => (
                <Link key={c.id} className="line" href={visit(c.id)}>
                    <bdi>{c.reference}</bdi>
                    <time>{date(c.opened_at)}</time>
                    {c.closed_at ? t("Closed", "مغلقة") : t("Active", "نشطة")}
                    <ArrowRight className="flip" />
                </Link>
            ))}
        </>
    );
}
function Register({ d }: { d: Props }) {
    const [q, search] = useState("");
    const [filter, choose] = useState("active");
    const rows = d.cases.filter(
        (c) =>
            (filter === "all" ||
                (filter === "active" ? !c.closed_at : !!c.closed_at)) &&
            [c.reference, c.alias, c.patient_ref]
                .join(" ")
                .toLowerCase()
                .includes(q.trim().toLowerCase()),
    );
    return (
        <>
            <div className="care-banner">
                <div>
                    <small>
                        {t("TB programme", "برنامج السل")} · {d.facility}
                    </small>
                    <h2>
                        {d.grant.clinical_sign
                            ? t(
                                  "Clinical signing enabled",
                                  "صلاحية التوقيع السريري مفعّلة",
                              )
                            : t("Officer workspace", "مساحة مسؤول الرعاية")}
                    </h2>
                    <p>
                        {t(
                            "Open an episode from a patient record.",
                            "افتح حالة جديدة من ملف المريض.",
                        )}
                    </p>
                </div>
                <Link href="/patients">
                    <Plus />
                    {t("Choose patient", "اختيار مريض")}
                </Link>
            </div>
            <section>
                <div className="row">
                    <h2>
                        {t("Follow-up queue", "قائمة المتابعة")} ·{" "}
                        {d.pending.length}
                    </h2>
                    <small>{t("For human review", "للمراجعة البشرية")}</small>
                </div>
                {d.pending.map((v) => {
                    const c = d.cases.find((c) => c.id === v.episode_id)!;
                    return (
                        <Link
                            className="line"
                            key={c.id + v.day}
                            href={visit(c.id) + "#day-" + v.day}
                        >
                            <bdi>
                                {c.alias} · {c.reference}
                            </bdi>
                            <time>{date(v.day)}</time>
                            <span className="badge needs_help">
                                {v.response === "needs_help"
                                    ? labels.needs_help
                                    : v.response
                                      ? t("Late report", "بلاغ متأخر")
                                      : labels.no_report}
                            </span>
                            <ArrowRight className="flip" />
                        </Link>
                    );
                })}
                {!d.pending.length && (
                    <p className="empty">
                        {t("No open follow-ups.", "لا توجد متابعات مفتوحة.")}
                    </p>
                )}
            </section>
            <section>
                <div className="row">
                    <h2>{t("Episode register", "سجل الحالات")}</h2>
                    <input
                        type="search"
                        placeholder={t(
                            "Name or reference",
                            "الاسم أو رقم الملف",
                        )}
                        value={q}
                        onChange={(e) => search(e.target.value)}
                    />
                    <select
                        aria-label={t("State", "الحالة")}
                        value={filter}
                        onChange={(e) => choose(e.target.value)}
                    >
                        <option value="active">{t("Active", "نشطة")}</option>
                        <option value="closed">{t("Closed", "مغلقة")}</option>
                        <option value="all">{t("All", "الكل")}</option>
                    </select>
                </div>
                {rows.map((c) => (
                    <Link key={c.id} className="line" href={visit(c.id)}>
                        <div>
                            <bdi>{c.alias}</bdi>
                            <code>{c.patient_ref}</code>
                        </div>
                        <code>{c.reference}</code>
                        <time>{date(c.opened_at)}</time>
                        <span className="badge">
                            {c.closed_at
                                ? t("Closed", "مغلقة")
                                : t("Active", "نشطة")}
                        </span>
                        <ArrowRight className="flip" />
                    </Link>
                ))}
                {!rows.length && (
                    <p className="empty">
                        {t("No matching episodes.", "لا توجد حالات مطابقة.")}
                    </p>
                )}
            </section>
        </>
    );
}
type Action = { key: string; day?: Day; review?: string };
function Signing({ d, a, close }: { d: Props; a: Action; close: () => void }) {
    const ref = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        ref.current?.showModal();
    }, []);
    const start = d.plans[0]?.until > d.today ? d.plans[0].until : d.today;
    const f = useForm({
        version: d.episode.version,
        source: "",
        source_date: d.today,
        instructions: "",
        starts: start,
        until: "",
        pause: "",
        pause_reason: "",
        window: a.day?.id || "",
        basis: "",
        decision: "",
        review: a.review || "",
        reason: "",
    });
    const bind = (
        key:
            | "source"
            | "source_date"
            | "instructions"
            | "starts"
            | "until"
            | "pause"
            | "pause_reason"
            | "basis"
            | "decision"
            | "reason",
    ) => ({
        value: f.data[key],
        onChange: (
            e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
        ) => f.setData(key, e.target.value),
    });
    return (
        <dialog ref={ref} className="signing" onCancel={close}>
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    f.post(visit(d.episode.id) + "/" + a.key, {
                        preserveScroll: true,
                        onSuccess: () => close(),
                    });
                }}
            >
                <div className="row">
                    <h2>{titles[a.key]}</h2>
                    <button
                        type="button"
                        aria-label={t("Close", "إغلاق")}
                        onClick={close}
                    >
                        <X />
                    </button>
                </div>
                <code>
                    {d.episode.reference} · {d.staff}
                </code>
                {a.key === "plan" ? (
                    <>
                        <p>
                            {t(
                                "Record fictional instructions only. Daily check-ins, up to 90 days.",
                                "سجّل تعليمات وهمية فقط. بلاغ يومي لمدة أقصاها ٩٠ يومًا.",
                            )}
                        </p>
                        <label>
                            {t("Source reference", "مرجع التعليمات")}
                            <input
                                required
                                maxLength={120}
                                {...bind("source")}
                            />
                        </label>
                        <label>
                            {t("Source date", "تاريخ المرجع")}
                            <input
                                type="date"
                                max={d.today}
                                required
                                {...bind("source_date")}
                            />
                        </label>
                        <label>
                            {t("Recorded instructions", "التعليمات المسجلة")}
                            <textarea
                                required
                                minLength={3}
                                maxLength={1200}
                                {...bind("instructions")}
                            />
                        </label>
                        <div className="pair">
                            <label>
                                {t("First day", "اليوم الأول")}
                                <input
                                    type="date"
                                    required
                                    min={start}
                                    {...bind("starts")}
                                />
                            </label>
                            <label>
                                {t("End · exclusive", "النهاية · غير مشمولة")}
                                <input
                                    type="date"
                                    min={f.data.starts}
                                    required
                                    {...bind("until")}
                                />
                            </label>
                        </div>
                        <label>
                            {t(
                                "Approved pause · optional day",
                                "توقف معتمد · يوم اختياري",
                            )}
                            <input
                                type="date"
                                min={f.data.starts}
                                {...bind("pause")}
                            />
                        </label>
                        {f.data.pause && (
                            <label>
                                {t("Reason for pause", "سبب التوقف")}
                                <input
                                    required
                                    maxLength={120}
                                    {...bind("pause_reason")}
                                />
                            </label>
                        )}
                    </>
                ) : a.key === "close" ? (
                    <label>
                        {t("Reason for closure", "سبب الإغلاق")}
                        <textarea
                            required
                            minLength={3}
                            maxLength={300}
                            {...bind("reason")}
                        />
                    </label>
                ) : (
                    <>
                        {a.day && (
                            <div className="row">
                                <time>{date(a.day.day)}</time>
                                <State w={a.day} />
                            </div>
                        )}
                        <label>
                            {t("Supporting evidence", "الأدلة الداعمة")}
                            <textarea
                                required
                                minLength={3}
                                maxLength={500}
                                {...bind("basis")}
                            />
                        </label>
                        <label>
                            {a.day
                                ? t(
                                      "Review decision · resolves this follow-up",
                                      "قرار المراجعة · ينهي هذه المتابعة",
                                  )
                                : t("Recorded outcome", "النتيجة المسجلة")}
                            <textarea
                                required
                                minLength={3}
                                maxLength={500}
                                {...bind("decision")}
                            />
                        </label>
                    </>
                )}
                <Errors />
                <button disabled={f.processing} className="primary">
                    <FileSignature />
                    {titles[a.key]}
                </button>
            </form>
        </dialog>
    );
}

export function Care() {
    const { props: d, component } = usePage<Props>();
    const [a, set] = useState<Action>();
    const [all, expand] = useState(false);
    if (component === "Care") return <Register d={d} />;
    const c = d.episode,
        can = d.grant.clinical_sign && !c.closed_at;
    const outcome = d.reviews.find(
        (r) => r.kind === "outcome" && r.case_version === c.version,
    );
    const past = d.windows.filter(
        (w) =>
            w.status !== "upcoming" &&
            w.status !== "paused" &&
            w.day <= d.today,
    );
    const received = past.filter((w) => w.receipt).length;
    const open = d.windows.filter((w) => w.trigger_code && !w.resolved_at);
    const future = d.windows.filter((w) => w.day > d.today).reverse();
    const visible = all
        ? d.windows.slice().reverse()
        : [
              ...d.windows.filter((w) => w.day === d.today),
              ...d.windows.filter((w) => w.day < d.today),
              ...future.slice(0, 3),
          ];
    return (
        <>
            <div className="row">
                <Link href="/care">
                    ← {t("Episode register", "سجل الحالات")}
                </Link>
                <Link href={"/patients/" + c.patient_id}>
                    {t("Patient record", "ملف المريض")} ·{" "}
                    <bdi>{c.patient_ref}</bdi>
                </Link>
                <Link href={"/contacts?episode=" + c.id}>
                    {t("Contact register", "سجل المخالطين")}
                </Link>
            </div>
            <div className="care-banner">
                <div>
                    <small>
                        {c.closed_at
                            ? t("Closed", "مغلقة")
                            : t("Active", "نشطة")}{" "}
                        · <bdi>{c.reference}</bdi>
                    </small>
                    <h2 dir="auto">{c.alias}</h2>
                    <p>
                        {t("Opened", "تاريخ الفتح")} {date(c.opened_at)} ·{" "}
                        {t("Owner", "المسؤول")} {c.owner}
                    </p>
                </div>
                {can ? (
                    <button onClick={() => set({ key: "plan" })}>
                        <FileSignature />
                        {titles.plan}
                    </button>
                ) : (
                    <small>
                        {c.closed_at
                            ? date(c.closed_at)
                            : t(
                                  "Signing privilege required",
                                  "التوقيع يتطلب صلاحية سريرية",
                              )}
                    </small>
                )}
            </div>
            <section>
                <div className="row">
                    <h2>{t("Daily reporting", "الإبلاغ اليومي")}</h2>
                    <code>
                        {t("Received", "المستلم")} {received} / {past.length}
                    </code>
                </div>
                <div className="strip">
                    {d.windows
                        .slice()
                        .reverse()
                        .map((w, i, days) => {
                            const code =
                                w.response === "needs_help"
                                    ? "needs_help"
                                    : w.status;
                            const text = date(w.day) + " · " + labels[code];
                            return (
                                <React.Fragment key={w.id}>
                                    {days[i - 1]?.day.slice(0, 7) !==
                                        w.day.slice(0, 7) && (
                                        <small style={{ flexBasis: "100%" }}>
                                            {new Date(
                                                w.day + "T12:00:00",
                                            ).toLocaleDateString(
                                                ar ? "ar-LY" : "en-GB",
                                                {
                                                    month: "long",
                                                    year: "numeric",
                                                },
                                            )}
                                        </small>
                                    )}
                                    <a
                                        title={text}
                                        aria-label={text}
                                        href={"#day-" + w.day}
                                        onClick={() => {
                                            if (!visible.includes(w))
                                                expand(true);
                                        }}
                                        className={"tile " + code}
                                    >
                                        {Number(w.day.slice(-2))}
                                    </a>
                                </React.Fragment>
                            );
                        })}
                </div>
                <p>
                    {t(
                        "The count includes eligible days through today. A report does not verify medication use.",
                        "يشمل العدد الأيام المؤهلة حتى اليوم. وصول البلاغ لا يؤكد تناول الدواء.",
                    )}
                </p>
            </section>
            <section>
                <div className="row">
                    <h2>{t("Signed plans", "الخطط الموقّعة")}</h2>
                    <small>
                        {t("Daily · Tripoli time", "يوميًا · بتوقيت طرابلس")}
                    </small>
                </div>
                {d.plans.map((p) => (
                    <details
                        key={p.id}
                        open={p.starts <= d.today && p.until > d.today}
                    >
                        <summary>
                            <bdi>V{p.revision}</bdi> · {date(p.starts)} —{" "}
                            {date(p.until)} {t("(exclusive)", "(غير مشمولة)")}
                        </summary>
                        <p dir="auto">{p.instructions}</p>
                        <small>
                            {t("Source", "المرجع")} · <bdi>{p.source}</bdi> ·{" "}
                            {date(p.source_date)}
                        </small>
                        <code dir="ltr">
                            {p.signer} · {p.signed_at}
                        </code>
                    </details>
                ))}
                {!d.plans.length && (
                    <p>{t("No signed plan yet.", "لا توجد خطة موقّعة بعد.")}</p>
                )}
            </section>
            {!!d.windows.length && (
                <section>
                    <div className="row">
                        <h2>{t("Reporting history", "سجل البلاغات")}</h2>
                        <small>
                            {t("Open follow-ups", "المتابعات المفتوحة")} ·{" "}
                            {open.length}
                        </small>
                    </div>
                    <p>
                        {t(
                            "Demo deadline at 02:00 the following day.",
                            "تنتهي المهلة التجريبية الساعة ٠٢:٠٠ من اليوم التالي.",
                        )}
                    </p>
                    {visible.map((w) => (
                        <div
                            className="line day"
                            key={w.id}
                            id={"day-" + w.day}
                        >
                            <div>
                                <b>{date(w.day)}</b>
                                <code>
                                    {w.day === d.today
                                        ? t("Today", "اليوم")
                                        : ""}{" "}
                                    · V
                                    {
                                        d.plans.find((p) => p.id === w.plan_id)
                                            ?.revision
                                    }
                                </code>
                            </div>
                            <State w={w} />
                            {w.pause_reason && (
                                <small>
                                    {w.pause_reason === "demo_pause"
                                        ? t("Demo pause", "توقف تجريبي")
                                        : w.pause_reason}
                                </small>
                            )}
                            {w.received_at && (
                                <code dir="ltr">
                                    {w.received_at} · {w.receipt?.slice(0, 8)}
                                </code>
                            )}
                            {w.trigger_code &&
                                (w.resolved_at ? (
                                    <small>
                                        {t("Reviewed", "تمت المراجعة")}
                                    </small>
                                ) : can ? (
                                    <button
                                        onClick={() =>
                                            set({ key: "review", day: w })
                                        }
                                    >
                                        {titles.review}
                                    </button>
                                ) : (
                                    <small>
                                        {t("Under review", "قيد المراجعة")}
                                    </small>
                                ))}
                        </div>
                    ))}
                    {future.length > 3 && (
                        <button onClick={() => expand(!all)}>
                            {all
                                ? t("Show recent", "عرض الأحدث")
                                : t("All dates", "كل التواريخ")}
                        </button>
                    )}
                </section>
            )}
            <section>
                <div className="row">
                    <h2>{t("Signed reviews", "المراجعات الموقّعة")}</h2>
                    {can && (
                        <button onClick={() => set({ key: "outcome" })}>
                            {titles.outcome}
                        </button>
                    )}
                </div>
                {d.reviews.map((r) => (
                    <div key={r.id} className="review">
                        <b>
                            {r.kind === "outcome"
                                ? t("Outcome", "النتيجة")
                                : date(
                                      d.windows.find(
                                          (w) => w.id === r.window_id,
                                      )!.day,
                                  )}
                        </b>
                        <p dir="auto">{r.basis}</p>
                        <p dir="auto">{r.decision}</p>
                        <code dir="ltr">
                            {r.signer} · {r.signed_at}
                        </code>
                    </div>
                ))}
                {c.closed_at ? (
                    <p>
                        {t("Closure", "الإغلاق")} · {c.closure_reason}
                    </p>
                ) : can && outcome ? (
                    <button
                        className="red"
                        onClick={() =>
                            set({ key: "close", review: outcome.id })
                        }
                    >
                        {titles.close}
                    </button>
                ) : (
                    <p>
                        {t(
                            "Closure requires a current signed outcome and no outstanding work.",
                            "يتطلب الإغلاق نتيجة موقعة سارية وإنهاء جميع المتابعات والأيام المجدولة.",
                        )}
                    </p>
                )}
            </section>
            {a && <Signing a={a} d={d} close={() => set(undefined)} />}
        </>
    );
}
export function PatientReports({
    brand,
    language,
}: {
    brand: React.ReactNode;
    language: React.ReactNode;
}) {
    const { days, reference, today, appointments, plan, grant } =
        usePage<Props>().props;
    const [panel, show] = useState(0);
    const [online, connect] = useState(navigator.onLine);
    useEffect(() => {
        const refresh = () => connect(navigator.onLine);
        window.addEventListener("offline", refresh);
        window.addEventListener("online", refresh);
        return () => {
            window.removeEventListener("offline", refresh);
            window.removeEventListener("online", refresh);
        };
    }, []);
    const site = ar ? grant.ar : grant.en;
    const panels = [
        [House, t("Home", "الرئيسية")],
        [ClipboardList, t("My plan", "خطتي")],
        [CalendarDays, t("Visits", "المواعيد")],
        [UserRound, t("Profile", "حسابي")],
    ] as const;
    const [day, pick] = useState(today);
    const w = days.find((w) => w.day === day);
    const [sending, send] = useState(false);
    const attempt = useRef<Record<string, string>>({});
    function report(response: string) {
        if (
            !online ||
            !w ||
            sending ||
            !confirm(
                (response === "reported"
                    ? t("Submit your report", "تأكيد إرسال البلاغ")
                    : t("Request help", "تأكيد طلب المساعدة")) +
                    " · " +
                    date(day) +
                    "?",
            )
        )
            return;
        send(true);
        const event = (attempt.current[day + response] ??= crypto.randomUUID());
        router.post(
            "/check-ins",
            { window: w.id, response, event },
            { preserveScroll: true, onFinish: () => send(false) },
        );
    }
    return (
        <div className="reports">
            <header>
                {brand}
                {language}
                <button
                    aria-label={t("Sign out", "تسجيل الخروج")}
                    onClick={() => router.post("/logout")}
                >
                    <LogOut />
                </button>
            </header>
            <article>
                <div className="row">
                    <h1>
                        {panel === 0
                            ? t("My check-ins", "بلاغاتي")
                            : panels[panel][1]}
                    </h1>
                    <code>{reference}</code>
                </div>
                {!online && (
                    <div className="patientOffline" role="status">
                        <WifiOff />
                        {t(
                            "Offline. Nothing will be sent until you reconnect and submit.",
                            "أنت غير متصل. أعد الاتصال ثم أرسل البلاغ.",
                        )}
                    </div>
                )}
                {panel === 0 ? (
                    <>
                        <p>
                            {t(
                                "Training only. No real care team receives these requests.",
                                "للتجربة فقط. لا تصل الطلبات إلى فريق رعاية حقيقي.",
                            )}
                        </p>
                        <section className="today">
                            <CalendarDays />
                            <h2>
                                {day === today
                                    ? t("Today", "اليوم")
                                    : t("Previous day", "يوم سابق")}{" "}
                                · {date(day)}
                            </h2>
                            {!w ? (
                                <p>
                                    {t(
                                        "No check-in scheduled.",
                                        "لا يوجد بلاغ مجدول.",
                                    )}
                                </p>
                            ) : w.receipt ? (
                                <>
                                    <CheckCircle2 />
                                    <h2>
                                        {w.response === "needs_help"
                                            ? t(
                                                  "Help request recorded",
                                                  "سُجل طلب المساعدة",
                                              )
                                            : labels.received}
                                    </h2>
                                    <code dir="ltr">
                                        {w.received_at} ·{" "}
                                        {w.receipt.slice(0, 8)}
                                    </code>
                                </>
                            ) : w.status === "paused" ? (
                                <p>{labels.paused}</p>
                            ) : (
                                <>
                                    <button
                                        className="primary"
                                        disabled={sending || !online}
                                        onClick={() => report("reported")}
                                    >
                                        <Check />
                                        {t("Submit check-in", "إرسال البلاغ")}
                                    </button>
                                    <button
                                        disabled={sending || !online}
                                        onClick={() => report("needs_help")}
                                    >
                                        <Headphones />
                                        {t("I need help", "أحتاج مساعدة")}
                                    </button>
                                </>
                            )}
                        </section>
                        <Errors />
                        {appointments.length > 0 && (
                            <button
                                className="nextVisit"
                                onClick={() => show(2)}
                            >
                                <CalendarDays />
                                {t("Next visit", "الموعد القادم")}
                                <b>{date(appointments[0])}</b>
                            </button>
                        )}
                        <section>
                            <h2>{t("My reporting days", "أيام الإبلاغ")}</h2>
                            {day !== today && (
                                <button onClick={() => pick(today)}>
                                    {t("Back to today", "العودة إلى اليوم")}
                                </button>
                            )}
                            {days
                                .filter((w) => w.day <= today)
                                .map((w) => (
                                    <button
                                        key={w.id}
                                        className="line"
                                        aria-pressed={day === w.day}
                                        onClick={() => {
                                            pick(w.day);
                                            window.scrollTo({
                                                top: 0,
                                                behavior: "smooth",
                                            });
                                        }}
                                    >
                                        {date(w.day)}
                                        <State w={w} />
                                    </button>
                                ))}
                        </section>
                    </>
                ) : panel === 1 ? (
                    <section className="patientBox">
                        <ClipboardList />
                        <h2>
                            {t("Today’s signed plan", "الخطة الموقّعة لليوم")}
                        </h2>
                        <p>
                            {plan?.instructions ||
                                t(
                                    "No active instructions for today.",
                                    "لا توجد تعليمات سارية لليوم.",
                                )}
                        </p>
                        {plan && <code dir="ltr">{plan.signed_at}</code>}
                    </section>
                ) : panel === 2 ? (
                    <section className="patientBox">
                        <CalendarDays />
                        <h2>{site}</h2>
                        {appointments.map((v) => (
                            <div className="line" key={v}>
                                {date(v)}
                                <code>{grant.site}</code>
                            </div>
                        ))}
                        {!appointments.length && (
                            <p>
                                {t(
                                    "No upcoming visits.",
                                    "لا توجد مواعيد قادمة.",
                                )}
                            </p>
                        )}
                    </section>
                ) : (
                    <section className="patientBox">
                        <UserRound />
                        <h2>{reference}</h2>
                        <p>
                            {site} · {grant.site}
                        </p>
                        <Link href="/notifications">
                            {t(
                                "Notifications and reminders",
                                "الإشعارات وتفضيلات التذكير",
                            )}
                        </Link>
                    </section>
                )}
            </article>
            <nav className="patientTabs">
                {panels.map(([Icon, label], i) => (
                    <button
                        key={i}
                        aria-pressed={i === panel}
                        onClick={() => {
                            show(i);
                            pick(today);
                            window.scrollTo(0, 0);
                        }}
                    >
                        <Icon />
                        {label}
                    </button>
                ))}
            </nav>
        </div>
    );
}
