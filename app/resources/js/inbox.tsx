import React, { useState } from "react";
import { Link, router, useForm, usePage } from "@inertiajs/react";
import {
    Bell,
    LogOut,
    ArrowLeft,
    CalendarDays,
    CheckCheck,
    RefreshCw,
    ClipboardCheck,
    HandHeart,
    Clock,
    ShieldCheck,
    FileText,
    SlidersHorizontal,
} from "lucide-react";
import "../css/inbox.css";
const ar = localStorage.lang !== "en";
const t = (en: string, arabic: string) => (ar ? arabic : en);
const labels = {
    contactDue: [
        CalendarDays,
        t("Contact follow-up due", "متابعة مخالط مستحقة"),
    ],
    referral: [
        ClipboardCheck,
        t("Referral status updated", "تحديث في حالة إحالة"),
    ],
    rx: [
        ClipboardCheck,
        t("Prescription awaiting dispensing", "وصفة بانتظار الصرف"),
    ],
    low: [
        Bell,
        t("Stock at or below minimum", "المخزون عند الحد الأدنى أو دونه"),
    ],
    soon: [Clock, t("Batch expires within 30 days", "دفعة تنتهي خلال 30 يومًا")],
    expired: [
        Clock,
        t("Expired batch in stock", "دفعة منتهية الصلاحية بالمخزون"),
    ],
    correction: [
        ClipboardCheck,
        t("Result returned for correction", "نتيجة أُعيدت للتصحيح"),
    ],
    specimen: [FileText, t("New laboratory request", "طلب فحص جديد")],
    labReady: [FileText, t("Verified laboratory result", "نتيجة مختبر معتمدة")],
    labReview: [
        ClipboardCheck,
        t("Laboratory result awaiting review", "نتيجة مختبر بانتظار المراجعة"),
    ],
    visit: [CalendarDays, t("Upcoming appointment", "موعد قريب")],
    daily: [
        ClipboardCheck,
        t("Your daily check-in is open", "يمكنك إرسال بلاغ اليوم"),
    ],
    gap: [Clock, t("Check-in overdue", "تأخر البلاغ اليومي")],
    help: [HandHeart, t("New request for help", "طلب مساعدة بانتظار المتابعة")],
    late: [ClipboardCheck, t("Late check-in received", "وصل بلاغ متأخر")],
    access: [
        ShieldCheck,
        t("Access request awaiting review", "طلب صلاحية بانتظار المراجعة"),
    ],
    review: [FileText, t("Report awaiting review", "تقرير بانتظار المراجعة")],
    decision: [
        FileText,
        t("Report decision available", "صدر قرار بشأن التقرير"),
    ],
} as const;
type Entry = {
    id: string;
    kind: keyof typeof labels;
    date: string;
    url: string;
    read: boolean;
};
type Settings = {
    appointments: boolean;
    daily: boolean;
    quiet: boolean;
    start: string;
    end: string;
};
type Props = {
    unread: number;
    notices: Entry[];
    preferences: Settings | null;
    muted: boolean;
    grant: { role: string; site: string | null };
};
const title = t("Notifications", "الإشعارات");
export function BellLink() {
    const { unread } = usePage<Props>().props;
    return (
        <Link
            className="noticeBell"
            href="/notifications"
            aria-label={title + " (" + unread + ")"}
        >
            <Bell />
            {unread > 0 && <strong>{unread > 99 ? "99+" : unread}</strong>}
        </Link>
    );
}
function Preferences({ value }: { value: Settings }) {
    const form = useForm({ ...value });
    return (
        <form
            className="noticeBox prefs"
            onSubmit={(e) => {
                e.preventDefault();
                form.post("/notifications/settings", { preserveScroll: true });
            }}
        >
            <h2>
                <SlidersHorizontal />
                {t("My reminders", "تفضيلات التذكير")}
            </h2>
            <p>
                {t(
                    "Only inside SHIFA. You can turn reminders off at any time.",
                    "داخل شفاء فقط. يمكنك إيقاف التذكيرات في أي وقت.",
                )}
            </p>
            {(["appointments", "daily", "quiet"] as const).map((key, i) => (
                <label key={key}>
                    {
                        [
                            t(
                                "Appointments today and tomorrow",
                                "مواعيد اليوم والغد",
                            ),
                            t("Daily check-in", "البلاغ اليومي"),
                            t("Quiet hours", "ساعات الهدوء"),
                        ][i]
                    }
                    <input
                        type="checkbox"
                        role="switch"
                        name={key}
                        checked={form.data[key]}
                        onChange={(e) => form.setData(key, e.target.checked)}
                    />
                </label>
            ))}
            {form.data.quiet && (
                <>
                    <div className="noticeTimes">
                        {(["start", "end"] as const).map((key, i) => (
                            <label key={key}>
                                {i ? t("To", "إلى") : t("From", "من")}
                                <input
                                    required
                                    type="time"
                                    dir="ltr"
                                    value={form.data[key]}
                                    onChange={(e) =>
                                        form.setData(key, e.target.value)
                                    }
                                />
                            </label>
                        ))}
                    </div>
                    <small>
                        {t(
                            "Reminders are hidden during these hours, Tripoli time.",
                            "تُخفى التذكيرات خلال هذه الفترة بتوقيت طرابلس.",
                        )}
                    </small>
                </>
            )}
            {form.hasErrors && (
                <p role="alert">
                    {t(
                        "Choose different start and end times.",
                        "اختر وقتين مختلفين للبداية والنهاية.",
                    )}
                </p>
            )}
            <button
                className="primary"
                disabled={form.processing || !form.isDirty}
            >
                {t("Save preferences", "حفظ التفضيلات")}
            </button>
            {form.recentlySuccessful && !form.isDirty && (
                <small role="status">
                    {t("Preferences saved", "حُفظت التفضيلات")}
                </small>
            )}
        </form>
    );
}
export function Inbox({
    brand,
    language,
}: {
    brand: React.ReactNode;
    language: React.ReactNode;
}) {
    const { notices, unread, preferences, muted, grant } =
        usePage<Props>().props;
    const [only, set] = useState(false);
    const list = notices.filter((n) => !only || !n.read);
    const read = (ids: string[]) =>
        router.post("/notifications/read", { ids }, { preserveScroll: true });
    return (
        <div className="noticePage">
            <header>
                {brand}
                {language}
                <button
                    onClick={() => router.post("/logout")}
                    aria-label={t("Sign out", "تسجيل الخروج")}
                >
                    <LogOut />
                </button>
            </header>
            <div className="noticeBody">
                <div className="row">
                    <Link href="/" className="line">
                        <ArrowLeft className="flip" />
                        {t("Back to workspace", "العودة لمساحة العمل")}
                    </Link>
                    <code>{grant.site || grant.role}</code>
                </div>
                <div className="noticeHero">
                    <div>
                        <h1>{title}</h1>
                        <p>
                            {t(
                                "Active items · Updated when you open or refresh this page",
                                "التنبيهات النشطة · تتحدّث عند فتح الصفحة أو تحديثها",
                            )}
                        </p>
                    </div>
                    <div>
                        <strong>{unread}</strong>
                        {t("Unread", "غير مقروء")}
                    </div>
                </div>
                <div className={preferences ? "noticeGrid" : ""}>
                    <section className="noticeBox">
                        <div className="row">
                            <div className="noticeTabs">
                                {[false, true].map((v) => (
                                    <button
                                        key={String(v)}
                                        aria-pressed={v === only}
                                        onClick={() => set(v)}
                                    >
                                        {v
                                            ? t("Unread", "غير المقروءة")
                                            : t("All", "الكل")}
                                    </button>
                                ))}
                            </div>
                            <button onClick={() => router.reload()}>
                                <RefreshCw />
                                {t("Refresh", "تحديث")}
                            </button>
                        </div>
                        {unread > 0 && (
                            <button
                                className="readAll"
                                onClick={() =>
                                    read(
                                        notices
                                            .filter((n) => !n.read)
                                            .map((n) => n.id),
                                    )
                                }
                            >
                                <CheckCheck />
                                {t("Mark all as read", "تحديد الكل كمقروء")}
                            </button>
                        )}
                        {list.map((n) => {
                            const [Icon, label] = labels[n.kind];
                            return (
                                <div
                                    className={
                                        "noticeItem " +
                                        (n.read ? "seen" : n.kind)
                                    }
                                    key={n.id}
                                >
                                    <span>
                                        <Icon />
                                    </span>
                                    <div>
                                        <b>{label}</b>
                                        <code dir="ltr">{n.date}</code>
                                        <div className="line">
                                            {n.kind !== "visit" && (
                                                <Link href={n.url}>
                                                    {n.kind === "daily"
                                                        ? t(
                                                              "Open check-in",
                                                              "فتح البلاغ",
                                                          )
                                                        : t(
                                                              "Open",
                                                              "فتح التفاصيل",
                                                          )}
                                                </Link>
                                            )}
                                            {n.read ? (
                                                <small>
                                                    {t("Read", "مقروء")}
                                                </small>
                                            ) : (
                                                <button
                                                    onClick={() => read([n.id])}
                                                >
                                                    {t(
                                                        "Mark as read",
                                                        "تحديد كمقروء",
                                                    )}
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                        {!list.length && (
                            <div className="noticeEmpty">
                                <Bell />
                                <h2>
                                    {muted
                                        ? t(
                                              "Quiet hours are active",
                                              "ساعات الهدوء مفعّلة",
                                          )
                                        : only
                                          ? t(
                                                "All caught up",
                                                "لا توجد إشعارات غير مقروءة",
                                            )
                                          : t(
                                                "No active notifications",
                                                "لا توجد إشعارات نشطة",
                                            )}
                                </h2>
                                {preferences &&
                                    !preferences.daily &&
                                    !preferences.appointments && (
                                        <p>
                                            {t(
                                                "Choose your reminders and save to get started.",
                                                "اختر التذكيرات التي تريدها ثم احفظ تفضيلاتك.",
                                            )}
                                        </p>
                                    )}
                            </div>
                        )}
                    </section>
                    {preferences && <Preferences value={preferences} />}
                </div>
            </div>
        </div>
    );
}
