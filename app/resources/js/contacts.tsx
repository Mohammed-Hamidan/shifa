import React, { useState } from "react";
import { Link, useForm, usePage } from "@inertiajs/react";
import {
    CalendarDays,
    Clock3,
    Users,
    ClipboardCheck,
    Plus,
    ContactRound,
} from "lucide-react";
import type { Staff } from "./directory";
import "./referrals.css";
const t = (en: string, ar: string) => (localStorage.lang === "en" ? en : ar);
type Case = { id: string; reference: string; patient: string };
type Contact = {
    id: string;
    episode_id: string;
    episode: string;
    case_site: string;
    patient: string;
    code: string;
    token: string;
    setting: string;
    status: string;
    due: string | null;
    revision: number;
    history: {
        action: string;
        handle: string;
        site: string;
        created_at: string;
        due: string | null;
        note: string | null;
    }[];
};
type Props = Staff & { contacts: Contact[]; cases: Case[]; today: string };
const words: Record<string, string> = {
    listed: t("Registered", "مسجّل"),
    scheduled: t("Booked with consent", "حُجز بموافقة المخالط"),
    declined: t("Declined", "رفض المشاركة"),
    completed: t("Completed", "مكتمل"),
    review: t("Review due", "يتطلب متابعة"),
    attempt: t("Unsuccessful attempt", "تعذّر التواصل"),
    screened: t("Screening completed", "اكتمل الفحص"),
    reschedule: t("Review rescheduled", "تعديل موعد المتابعة"),
    household: t("Household", "المنزل"),
    work: t("Work or school", "العمل أو الدراسة"),
    other: t("Other", "أخرى"),
    all: t("All contacts", "كل المخالطين"),
    today: t("Due today", "مستحق اليوم"),
    overdue: t("Overdue", "متأخر"),
};
const verbs: Record<string, string> = {
    attempt: t("Record failed attempt", "توثيق تعذّر التواصل"),
    scheduled: t("Book screening", "حجز موعد فحص"),
    declined: t("Record refusal", "تسجيل الرفض"),
    screened: t("Sign and finish screening", "توقيع الفحص وإنهاؤه"),
    review: t(
        "Sign screening and schedule review",
        "توقيع الفحص وتحديد متابعة",
    ),
    reschedule: t("Change review date", "تعديل موعد المتابعة"),
    completed: t("Sign and close review", "توقيع المتابعة وإغلاقها"),
};
const cancel = t("Cancel", "إلغاء"),
    add = t("Register contact", "تسجيل مخالط"),
    warning = t(
        "Use synthetic codes only. Do not enter names, addresses or phone numbers.",
        "استخدم رموزًا تجريبية فقط دون أسماء أو عناوين أو أرقام هواتف.",
    );
function Errors({ errors }: { errors: Record<string, string> }) {
    if (!Object.keys(errors).length) return null;
    return (
        <p role="alert">
            {errors.contact === "duplicate"
                ? t(
                      "Code already used for this episode.",
                      "استُخدم الرمز في هذه الحالة.",
                  )
                : errors.contact === "stale"
                  ? t(
                        "Record changed. Refresh to review.",
                        "تغيّر السجل. حدّث الصفحة للمراجعة.",
                    )
                  : t(
                        "Check the code, dates and required fields.",
                        "تحقق من الرمز والتواريخ والحقول المطلوبة.",
                    )}
        </p>
    );
}
function Register({ episode, close }: { episode: string; close: () => void }) {
    const { cases, today } = usePage<Props>().props;
    const f = useForm({
        episode_id: episode,
        token: "",
        setting: "household",
        due: today,
        confirmed: false,
    });
    return (
        <form
            className="medPanel medForm"
            onSubmit={(e) => {
                e.preventDefault();
                f.post("/contacts", { onSuccess: close });
            }}
        >
            <div className="row">
                <h2>{add}</h2>
                <button type="button" onClick={close}>
                    {cancel}
                </button>
            </div>
            <p>{warning}</p>
            <label>
                {t("Active episode", "الحالة النشطة")}
                <select
                    name="episode"
                    required
                    value={f.data.episode_id}
                    onChange={(e) => f.setData("episode_id", e.target.value)}
                >
                    <option value="">—</option>
                    {cases.map((c) => (
                        <option key={c.id} value={c.id}>
                            {c.patient} · {c.reference}
                        </option>
                    ))}
                </select>
            </label>
            <div className="refFields">
                <label>
                    {t("Local code", "رمز المخالط")}
                    <input
                        dir="ltr"
                        placeholder="C-01"
                        name="token"
                        required
                        maxLength={16}
                        pattern="[A-Za-z][A-Za-z0-9_\-]{1,15}"
                        value={f.data.token}
                        onChange={(e) => f.setData("token", e.target.value)}
                    />
                </label>
                <label>
                    {t("Setting", "مكان المخالطة")}
                    <select
                        name="setting"
                        value={f.data.setting}
                        onChange={(e) => f.setData("setting", e.target.value)}
                    >
                        {["household", "work", "other"].map((k) => (
                            <option key={k} value={k}>
                                {words[k]}
                            </option>
                        ))}
                    </select>
                </label>
                <label>
                    {t("First outreach due", "موعد التواصل الأول")}
                    <input
                        required
                        name="due"
                        type="date"
                        min={today}
                        value={f.data.due}
                        onChange={(e) => f.setData("due", e.target.value)}
                    />
                </label>
            </div>
            <label className="refCheck">
                <input
                    required
                    type="checkbox"
                    checked={f.data.confirmed}
                    onChange={(e) => f.setData("confirmed", e.target.checked)}
                />
                {t(
                    "I verified authorization to register this contact.",
                    "تحققت من الإذن بتسجيل المخالط.",
                )}
            </label>
            <Errors errors={f.errors} />
            <button disabled={f.processing} className="primary">
                {add}
            </button>
        </form>
    );
}
function Detail({ c }: { c: Contact }) {
    const { grant, today } = usePage<Props>().props;
    const [action, set] = useState("");
    const f = useForm({
        revision: c.revision,
        note: "",
        due: today,
        confirmed: false,
    });
    const actions =
        c.status === "listed"
            ? ["scheduled", "attempt", "declined"]
            : c.status === "scheduled"
              ? [
                    ...(grant.clinical_sign ? ["screened", "review"] : []),
                    "scheduled",
                    "attempt",
                    "declined",
                ]
              : c.status === "review"
                ? [...(grant.clinical_sign ? ["completed"] : []), "reschedule"]
                : [];
    const date = ["scheduled", "attempt", "review", "reschedule"].includes(
        action,
    );
    const consent = ["scheduled", "screened", "review"].includes(action);
    return (
        <div className="medPanel refDetail">
            <div className="row">
                <code>{c.code}</code>
                <span
                    className={"medTag " + (c.due ? "submitted" : "verified")}
                >
                    {words[c.status]}
                </span>
            </div>
            <div className="medHero">
                <ContactRound />
                <div>
                    <code>
                        {c.patient} · {words[c.setting]}
                    </code>
                    <h2>{c.token}</h2>
                </div>
                {c.due && <bdi>{c.due}</bdi>}
            </div>
            {c.case_site === grant.site && (
                <Link href={"/care/" + c.episode_id}>
                    {t("Linked episode", "الحالة المرتبطة")} · {c.episode}
                </Link>
            )}
            {!grant.clinical_sign &&
                ["scheduled", "review"].includes(c.status) && (
                    <p>
                        {t(
                            "A clinical signer records screening and review outcomes.",
                            "يسجّل المخوّل بالتوقيع نتيجة الفحص والمتابعة.",
                        )}
                    </p>
                )}
            {!action ? (
                <div className="row">
                    {actions.map((a, i) => (
                        <button
                            key={a}
                            data-action={a}
                            className={i === 0 ? "primary" : ""}
                            onClick={() => set(a)}
                        >
                            {a === "scheduled" && c.status === "scheduled"
                                ? t("Rebook", "تعديل الموعد")
                                : verbs[a]}
                        </button>
                    ))}
                </div>
            ) : (
                <form
                    className="medForm"
                    onSubmit={(e) => {
                        e.preventDefault();
                        f.transform((data) => ({
                            ...data,
                            due: date ? data.due : null,
                        }));
                        f.post("/contacts/" + c.id + "/" + action, {
                            onSuccess: () => set(""),
                        });
                    }}
                >
                    <h2>{verbs[action]}</h2>
                    {date && (
                        <label>
                            {t("Next date", "الموعد التالي")}
                            <input
                                required
                                name="due"
                                type="date"
                                min={today}
                                value={f.data.due}
                                onChange={(e) =>
                                    f.setData("due", e.target.value)
                                }
                            />
                        </label>
                    )}
                    <label>
                        {t("Record note", "ملاحظة السجل")}
                        <textarea
                            name="note"
                            placeholder={warning}
                            required={!date || action === "review"}
                            maxLength={500}
                            value={f.data.note}
                            onChange={(e) => f.setData("note", e.target.value)}
                        />
                    </label>
                    {consent && (
                        <label className="refCheck">
                            <input
                                required
                                type="checkbox"
                                checked={f.data.confirmed}
                                onChange={(e) =>
                                    f.setData("confirmed", e.target.checked)
                                }
                            />
                            {t(
                                "Consent for screening confirmed",
                                "تأكدت من الموافقة على الفحص",
                            )}
                        </label>
                    )}
                    <Errors errors={f.errors} />
                    <div className="row">
                        <button disabled={f.processing} className="primary">
                            {t("Save", "حفظ")}
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                set("");
                                f.reset();
                                f.clearErrors();
                            }}
                        >
                            {cancel}
                        </button>
                    </div>
                </form>
            )}
            <h2>{t("Follow-up history", "سجل المتابعة")}</h2>
            <div className="medTrail">
                {c.history.map((v, i) => (
                    <div key={i}>
                        <b>{words[v.action]}</b>
                        <code dir="ltr">
                            {v.created_at} · {v.handle} · {v.site}
                        </code>
                        {v.due && (
                            <small>
                                {t("Due", "الموعد")} · {v.due}
                            </small>
                        )}
                        <p>{v.note}</p>
                    </div>
                ))}
            </div>
        </div>
    );
}
export default function Contacts() {
    const {
        url,
        props: { contacts, cases, today },
    } = usePage<Props>();
    const params = new URL(url, location.origin).searchParams,
        episode = params.get("episode") || "";
    const [filter, set] = useState("all"),
        [q, search] = useState(""),
        [selected, pick] = useState(params.get("focus") || ""),
        [create, toggle] = useState(false);
    const list = contacts.filter((c) => !episode || c.episode_id === episode);
    const match = (c: Contact, k: string) =>
        k === "all" ||
        (k === "today" && c.due === today) ||
        (k === "overdue" && !!c.due && c.due < today) ||
        k === c.status;
    const rows = list.filter(
        (c) =>
            match(c, filter) &&
            [c.token, c.patient, c.episode, c.code]
                .join(" ")
                .toLowerCase()
                .includes(q.trim().toLowerCase()),
    );
    const current = rows.find((c) => c.id === selected) || rows[0];
    const cards = [
        [Users, "all"],
        [CalendarDays, "today"],
        [Clock3, "overdue"],
        [ClipboardCheck, "review"],
    ] as const;
    return (
        <div className="med refPage contactsPage">
            <div className="medStats">
                {cards.map(([Icon, k]) => (
                    <button
                        key={k}
                        aria-pressed={filter === k}
                        onClick={() => set(k)}
                    >
                        <Icon />
                        {words[k]}
                        <strong>
                            {list.filter((c) => match(c, k)).length}
                        </strong>
                    </button>
                ))}
            </div>
            <div className="row">
                {episode ? (
                    <Link href="/contacts">
                        {t("Show all episodes", "عرض كل الحالات")}
                    </Link>
                ) : (
                    <Link href="/care">
                        {t("Episode register", "سجل الحالات")}
                    </Link>
                )}
                {!create && cases.some((c) => !episode || c.id === episode) && (
                    <button className="primary" onClick={() => toggle(true)}>
                        <Plus />
                        {add}
                    </button>
                )}
            </div>
            {create && (
                <Register episode={episode} close={() => toggle(false)} />
            )}
            <div className="refGrid">
                <div className="medPanel">
                    <input
                        type="search"
                        placeholder={t(
                            "Contact or episode code",
                            "رمز المخالط أو الحالة",
                        )}
                        value={q}
                        onChange={(e) => search(e.target.value)}
                    />
                    <select
                        aria-label={t("Status", "الحالة")}
                        value={filter}
                        onChange={(e) => set(e.target.value)}
                    >
                        {[
                            "all",
                            "today",
                            "overdue",
                            "listed",
                            "scheduled",
                            "review",
                            "completed",
                            "declined",
                        ].map((k) => (
                            <option key={k} value={k}>
                                {words[k]}
                            </option>
                        ))}
                    </select>
                    {!rows.length && (
                        <p>
                            {t(
                                "No matching contacts",
                                "لا يوجد مخالطون مطابقون",
                            )}
                        </p>
                    )}
                    {rows.map((c) => (
                        <button
                            key={c.id}
                            className="refItem"
                            aria-pressed={c.id === current?.id}
                            onClick={() => {
                                pick(c.id);
                                if (innerWidth < 900)
                                    requestAnimationFrame(() =>
                                        document
                                            .querySelector(".refDetail")
                                            ?.scrollIntoView(),
                                    );
                            }}
                        >
                            <div className="row">
                                <b>{c.token}</b>
                                <code>{c.patient}</code>
                            </div>
                            <div className="row">
                                <span>{words[c.status]}</span>
                                <small>
                                    {c.due && c.due < today
                                        ? words.overdue + " · "
                                        : ""}
                                    {c.due}
                                </small>
                            </div>
                        </button>
                    ))}
                </div>
                {current ? (
                    <Detail key={current.id + current.revision} c={current} />
                ) : (
                    <div className="medHero">
                        <Users />
                        <div>
                            <h2>
                                {t("Contact follow-up", "متابعة المخالطين")}
                            </h2>
                            <p>{warning}</p>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
