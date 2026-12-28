import React, { useState } from "react";
import { Link, useForm, usePage } from "@inertiajs/react";
import {
    ArrowLeftRight,
    Plus,
    Inbox,
    Send,
    CheckCircle2,
    Clock3,
    ArrowRight,
    Building2,
} from "lucide-react";
import type { Staff } from "./directory";
import "./referrals.css";
const ar = localStorage.lang !== "en";
const t = (en: string, a: string) => (ar ? a : en);
const word: Record<string, string> = {
    requested: t("Awaiting review", "بانتظار المراجعة"),
    accepted: t("Accepted", "مقبولة"),
    transferred: t("Transferred", "تم النقل"),
    answered: t("Answered", "تم الرد"),
    cancelled: t("Withdrawn", "مسحوبة"),
    rejected: t("Declined", "مرفوضة"),
    transfer: t("Transfer care", "نقل المتابعة"),
    consult: t("Consultation", "استشارة"),
    incoming: t("Incoming", "الواردة"),
    outgoing: t("Outgoing", "الصادرة"),
    active: t("Open", "المفتوحة"),
    closed: t("Closed", "المغلقة"),
};
const verbs: Record<string, string> = {
    accepted: t("Accept request", "قبول الطلب"),
    rejected: t("Decline", "رفض الطلب"),
    cancelled: t("Withdraw", "سحب الطلب"),
    answered: t("Send response", "إرسال الرد"),
    transferred: t("Confirm handover", "تأكيد الاستلام"),
};
const errors: Record<string, string> = {
    stale: t(
        "This referral changed. Refresh to review it.",
        "تغيّرت الإحالة. حدّث الصفحة لمراجعتها.",
    ),
    site: t("Select a different active facility.", "اختر مرفقًا آخر نشطًا."),
    collision: t(
        "The destination already has this patient reference.",
        "رقم المريض موجود في المرفق المستقبل.",
    ),
    active: t(
        "This patient already has an open request.",
        "توجد إحالة مفتوحة لهذا المريض.",
    ),
    lab: t(
        "The sending team must finish outstanding laboratory work first.",
        "يجب على الفريق المرسل إتمام الفحوص المعلّقة أولًا.",
    ),
    rx: t(
        "The sending team must resolve pending prescriptions first.",
        "يجب على الفريق المرسل تسوية الوصفات المعلّقة أولًا.",
    ),
    date: t(
        "This date already has a closed appointment. Select another.",
        "يوجد موعد مغلق في هذا التاريخ. اختر تاريخًا آخر.",
    ),
    visits: t(
        "Appointments changed. Refresh before confirming.",
        "تغيّرت المواعيد. حدّث الصفحة قبل التأكيد.",
    ),
};
type Ref = {
    id: string;
    code: string;
    kind: string;
    origin: string;
    destination: string;
    reason: string;
    revision: number;
    status: string;
    follow_date: string | null;
    created_at: string;
    patient?: string;
    reference?: string;
    independent: boolean;
    appointments: string[];
    history: {
        action: string;
        site: string;
        handle: string;
        created_at: string;
        note: string | null;
    }[];
};
type Props = Staff & {
    refs: Ref[];
    people: { id: string; alias: string; reference: string }[];
    destinations: { code: string; en: string; ar: string }[];
    today: string;
};
const active = (r: Ref) => ["requested", "accepted"].includes(r.status);
const newTitle = t("New referral", "إحالة جديدة");
function ErrorText({ messages }: { messages: Record<string, string> }) {
    return Object.keys(messages).length ? (
        <p role="alert">
            {errors[messages.referral] ||
                t(
                    "Review the required fields and dates.",
                    "راجع الحقول المطلوبة والتواريخ.",
                )}
        </p>
    ) : null;
}
function NewRequest({
    patient,
    close,
}: {
    patient: string;
    close: () => void;
}) {
    const { people, destinations } = usePage<Props>().props;
    const f = useForm({
        patient_id: patient,
        kind: "consult",
        destination: "",
        reason: "",
        confirmed: false,
    });
    return (
        <form
            className="medPanel medForm"
            onSubmit={(e) => {
                e.preventDefault();
                f.post("/referrals", { onSuccess: close });
            }}
        >
            <div className="row">
                <h2>{newTitle}</h2>
                <button type="button" onClick={close}>
                    {t("Close", "إغلاق")}
                </button>
            </div>
            <div className="refFields">
                <label>
                    {t("Patient", "المريض")}
                    <select
                        name="patient"
                        required
                        value={f.data.patient_id}
                        onChange={(e) =>
                            f.setData("patient_id", e.target.value)
                        }
                    >
                        <option value="">—</option>
                        {people.map((p) => (
                            <option key={p.id} value={p.id}>
                                {p.reference} · {p.alias}
                            </option>
                        ))}
                    </select>
                </label>
                <label>
                    {t("Receiving facility", "المرفق المستقبل")}
                    <select
                        name="destination"
                        required
                        value={f.data.destination}
                        onChange={(e) =>
                            f.setData("destination", e.target.value)
                        }
                    >
                        <option value="">—</option>
                        {destinations.map((d) => (
                            <option key={d.code} value={d.code}>
                                {ar ? d.ar : d.en} · {d.code}
                            </option>
                        ))}
                    </select>
                </label>
                <label>
                    {t("Request type", "نوع الإحالة")}
                    <select
                        name="kind"
                        value={f.data.kind}
                        onChange={(e) => f.setData("kind", e.target.value)}
                    >
                        {["consult", "transfer"].map((k) => (
                            <option value={k} key={k}>
                                {word[k]}
                            </option>
                        ))}
                    </select>
                </label>
            </div>
            <label>
                {t(
                    "Reason shared with the receiving team",
                    "السبب الذي سيظهر للفريق المستقبل",
                )}
                <textarea
                    name="reason"
                    required
                    minLength={3}
                    maxLength={600}
                    value={f.data.reason}
                    onChange={(e) => f.setData("reason", e.target.value)}
                    placeholder={t(
                        "Use synthetic data. Omit names and identifiers.",
                        "استخدم بيانات وهمية دون أسماء أو أرقام تعريفية.",
                    )}
                />
            </label>
            <p>
                {f.data.kind === "transfer"
                    ? t(
                          "Care stays here until the other team confirms handover. The record and appointments will then move.",
                          "تبقى المتابعة هنا حتى تأكيد الاستلام، ثم ينتقل الملف والمواعيد إلى المرفق المستقبل.",
                      )
                    : t(
                          "The receiving team can reply without opening the chart.",
                          "يمكن للفريق المستقبل الرد دون فتح ملف المريض.",
                      )}
            </p>
            <label className="refCheck">
                <input
                    name="confirmed"
                    type="checkbox"
                    required
                    checked={f.data.confirmed}
                    onChange={(e) => f.setData("confirmed", e.target.checked)}
                />
                {t(
                    "I verified the destination and permission to share.",
                    "تحققت من المرفق المستقبل والإذن بالمشاركة.",
                )}
            </label>
            <ErrorText messages={f.errors} />
            <button className="primary" disabled={f.processing}>
                <Send />
                {t("Send request", "إرسال الطلب")}
            </button>
        </form>
    );
}
function Decision({ item: r }: { item: Ref }) {
    const { facility, today } = usePage<Props>().props;
    const incoming = r.destination === facility;
    const actions = !active(r)
        ? []
        : !incoming
          ? ["cancelled"]
          : !r.independent
            ? []
            : r.status === "requested"
              ? ["accepted", "rejected"]
              : [r.kind === "transfer" ? "transferred" : "answered"];
    const [action, choose] = useState("");
    const form = useForm({
        revision: r.revision,
        appointments: r.appointments,
        confirmed: false,
        note: "",
        follow_date: r.appointments.find((d) => d >= today) || "",
    });
    return (
        <div className="medPanel refDetail">
            <div className="row">
                <code>{r.code}</code>
                <span
                    className={
                        "medTag " + (active(r) ? "submitted" : "verified")
                    }
                >
                    {word[r.status]}
                </span>
            </div>
            <div className="refRoute">
                <Building2 />
                <b>{r.origin}</b>
                <ArrowRight className="flip" />
                <b>{r.destination}</b>
            </div>
            <div>
                <h2>{word[r.kind]}</h2>
                <p>{r.reason}</p>
            </div>
            {r.patient && (
                <Link href={"/clinical/" + r.patient}>
                    {t("Clinical record", "السجل السريري")} · {r.reference}
                </Link>
            )}
            {r.follow_date && (
                <p>
                    {t("Follow-up", "موعد المتابعة")} · {r.follow_date}
                </p>
            )}
            {incoming && active(r) && !r.independent && (
                <p>
                    {t(
                        "A different receiving officer must review this request.",
                        "يجب أن يراجع الطلب موظف آخر في المرفق المستقبل.",
                    )}
                </p>
            )}
            {!action ? (
                <div className="row">
                    {actions.map((a) => (
                        <button
                            key={a}
                            data-action={a}
                            className={
                                a === "cancelled" || a === "rejected"
                                    ? ""
                                    : "primary"
                            }
                            onClick={() => choose(a)}
                        >
                            {verbs[a]}
                        </button>
                    ))}
                </div>
            ) : (
                <form
                    className="medForm"
                    onSubmit={(e) => {
                        e.preventDefault();
                        form.post("/referrals/" + r.id + "/" + action, {
                            onSuccess: () => choose(""),
                        });
                    }}
                >
                    {action === "transferred" ? (
                        <>
                            <p>
                                {t(
                                    "All scheduled appointments will move with the record.",
                                    "ستنتقل جميع المواعيد المجدولة مع الملف.",
                                )}
                            </p>
                            {r.appointments.map((d) => (
                                <code key={d}>{d}</code>
                            ))}
                            <label>
                                {t(
                                    "Confirm or add a follow-up date",
                                    "تأكيد موعد متابعة أو إضافة موعد",
                                )}
                                <input
                                    type="date"
                                    name="follow_date"
                                    required
                                    min={today}
                                    value={form.data.follow_date}
                                    onChange={(e) =>
                                        form.setData(
                                            "follow_date",
                                            e.target.value,
                                        )
                                    }
                                />
                            </label>
                            <label className="refCheck">
                                <input
                                    type="checkbox"
                                    required
                                    checked={form.data.confirmed}
                                    onChange={(e) =>
                                        form.setData(
                                            "confirmed",
                                            e.target.checked,
                                        )
                                    }
                                />
                                {t(
                                    "I confirmed arrival, appointments and responsibility for ongoing care.",
                                    "أؤكد وصول المريض ومراجعة المواعيد واستلام مسؤولية المتابعة.",
                                )}
                            </label>
                        </>
                    ) : action === "accepted" ? (
                        <p>
                            {t(
                                "Acceptance keeps the record at its current facility.",
                                "القبول يُبقي الملف في المرفق المرسل.",
                            )}
                        </p>
                    ) : (
                        <label>
                            {action === "answered"
                                ? t("Reply", "الرد")
                                : t("Reason", "السبب")}
                            <textarea
                                name="note"
                                required
                                minLength={3}
                                maxLength={1000}
                                value={form.data.note}
                                onChange={(e) =>
                                    form.setData("note", e.target.value)
                                }
                            />
                        </label>
                    )}
                    <ErrorText messages={form.errors} />
                    <div className="row">
                        <button disabled={form.processing} className="primary">
                            {verbs[action]}
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                form.reset();
                                form.clearErrors();
                                choose("");
                            }}
                        >
                            {t("Back", "رجوع")}
                        </button>
                    </div>
                </form>
            )}
            <h2>{t("Request history", "سجل الإحالة")}</h2>
            <div className="medTrail">
                {r.history.map((h, i) => (
                    <div key={i}>
                        <b>
                            {word[h.action]} · {h.site}
                        </b>
                        <code dir="ltr">
                            {h.created_at} · {h.handle}
                        </code>
                        {h.note && <p>{h.note}</p>}
                    </div>
                ))}
            </div>
        </div>
    );
}
export function Referrals() {
    const {
        props: { refs, facility, people },
        url,
    } = usePage<Props>();
    const params = new URL(url, location.origin).searchParams;
    const patient = people.find((p) => p.id === params.get("patient"));
    const [create, toggle] = useState(
        !!patient && !refs.some((r) => r.patient === patient.id && active(r)),
    );
    const [filter, set] = useState(""),
        [query, search] = useState(""),
        [selected, pick] = useState(params.get("focus") || "");
    const match = (r: Ref, k: string) =>
        k === "incoming"
            ? r.destination === facility
            : k === "outgoing"
              ? r.origin === facility
              : k === "active"
                ? active(r)
                : k === "closed"
                  ? !active(r)
                  : true;
    const list = refs.filter((r) => !patient || r.patient === patient.id);
    const rows = list.filter(
        (r) =>
            match(r, filter) &&
            [r.reference, r.code, r.origin, r.destination]
                .join(" ")
                .toLowerCase()
                .includes(query.trim().toLowerCase()),
    );
    const current = rows.find((r) => r.id === selected) || rows[0];
    const cards = [
        [Inbox, "incoming"],
        [Send, "outgoing"],
        [Clock3, "active"],
        [CheckCircle2, "closed"],
    ] as const;
    return (
        <div className="med refPage">
            <div className="medStats">
                {cards.map(([Icon, k]) => (
                    <button
                        key={k}
                        aria-pressed={filter === k}
                        onClick={() => {
                            set(filter === k ? "" : k);
                            pick("");
                        }}
                    >
                        <Icon />
                        {word[k]}
                        <strong>
                            {list.filter((r) => match(r, k)).length}
                        </strong>
                    </button>
                ))}
            </div>
            <div className="row">
                {patient ? (
                    <Link href={"/referrals"}>
                        {patient.reference} ·{" "}
                        {t("View all referrals", "كل الإحالات")}
                    </Link>
                ) : (
                    <b>{facility}</b>
                )}
                {!create && (
                    <button className="primary" onClick={() => toggle(true)}>
                        <Plus />
                        {newTitle}
                    </button>
                )}
            </div>
            {create && (
                <NewRequest
                    patient={patient?.id || ""}
                    close={() => toggle(false)}
                />
            )}
            <div className="refGrid">
                <div className="medPanel">
                    <input
                        type="search"
                        aria-label={t("Search", "بحث")}
                        placeholder={t(
                            "Request, patient or facility ID",
                            "رقم الإحالة أو المريض أو المرفق",
                        )}
                        value={query}
                        onChange={(e) => search(e.target.value)}
                    />
                    {!rows.length && (
                        <p>
                            {t(
                                "No matching referrals",
                                "لا توجد إحالات مطابقة",
                            )}
                        </p>
                    )}
                    {rows.map((r) => (
                        <button
                            key={r.id}
                            className="refItem"
                            aria-pressed={r.id === current?.id}
                            onClick={() => {
                                pick(r.id);
                                if (innerWidth < 900)
                                    requestAnimationFrame(() =>
                                        document
                                            .querySelector(".refDetail")
                                            ?.scrollIntoView(),
                                    );
                            }}
                        >
                            <div className="row">
                                <code>{r.code}</code>
                                <small>{r.created_at.slice(0, 10)}</small>
                            </div>
                            <div className="row">
                                <b>
                                    {word[r.kind]} ·{" "}
                                    {r.origin === facility
                                        ? r.destination
                                        : r.origin}
                                </b>
                                <span>{word[r.status]}</span>
                            </div>
                        </button>
                    ))}
                </div>
                {current ? (
                    <Decision
                        key={current.id + current.revision}
                        item={current}
                    />
                ) : (
                    <div className="medHero">
                        <ArrowLeftRight />
                        <div>
                            <h2>{t("Between facilities", "بين المرافق")}</h2>
                            <p>
                                {t(
                                    "Send a consultation or arrange a transfer.",
                                    "اطلب استشارة أو نسّق نقل المتابعة.",
                                )}
                            </p>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
