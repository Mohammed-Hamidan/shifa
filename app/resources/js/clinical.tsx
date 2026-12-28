import React, { useState } from "react";
import { Link, router, usePage, useForm } from "@inertiajs/react";
import {
    FlaskConical,
    TestTube2,
    ClipboardCheck,
    CheckCircle2,
    Plus,
    ArrowLeft,
    FileText,
    Microscope,
    History,
    Download,
} from "lucide-react";
import type { Staff } from "./directory";
import "./clinical.css";
const ar = localStorage.lang !== "en";
const t = (en: string, arabic: string) => (ar ? arabic : en);
const states: Record<string, string> = {
    ordered: t("Requested", "مطلوب"),
    collected: t("Collected", "جُمعت العينة"),
    received: t("Received", "تم الاستلام"),
    submitted: t("Awaiting review", "بانتظار الاعتماد"),
    returned: t("Returned", "للتصحيح"),
    verified: t("Verified", "معتمد"),
};
const actions: Record<string, string> = {
    "ref.requested": t("Referral requested", "طلب إحالة"),
    "ref.accepted": t("Referral accepted", "قبول الإحالة"),
    "ref.rejected": t("Referral declined", "رفض الإحالة"),
    "ref.cancelled": t("Referral withdrawn", "سحب الإحالة"),
    "ref.answered": t("Consultation answered", "الرد على الاستشارة"),
    "ref.transferred": t("Transfer completed", "اكتمال النقل"),
    prescribed: t("Prescription signed", "توقيع وصفة"),
    dispensed: t("Prescription dispensed", "صرف وصفة"),
    cancelled: t("Prescription cancelled", "إلغاء وصفة"),
    ...states,
    "lab.view": t("Order opened", "فتح الطلب"),
    "chart.view": t("Record opened", "فتح السجل"),
    consult: t("Signed consultation", "توقيع الاستشارة"),
    uploaded: t("Document added", "إضافة مستند"),
    downloaded: t("Download requested", "طلب تنزيل"),
    archived: t("Document archived", "أرشفة مستند"),
};
const fields = {
    history: t("History and concerns", "التاريخ المرضي وسبب الزيارة"),
    findings: t("Findings", "نتائج الفحص"),
    assessment: t("Clinical assessment", "التقييم السريري"),
    plan: t("Follow-up plan", "خطة المتابعة"),
};
const keys = Object.keys(fields) as (keyof typeof fields)[];
type Order = {
    id: string;
    code: string;
    test: string;
    sample: string;
    specimen: string | null;
    status: string;
    result: string | null;
    revision: number;
    reference: string;
    patient_id?: string;
    created_at: string;
    independent: boolean;
};
type Person = {
    id: string;
    reference: string;
    alias: string;
    birth_year: number;
    sex: string;
};
type Props = Staff & {
    queue: Order[];
    directory: Person[];
    selected: Order | null;
    person: Person;
    previous: {
        results: {
            site: string;
            test: string;
            result: string;
            verified_at: string;
        }[];
        medication: {
            site: string;
            name: string;
            quantity: number;
            unit: string;
            closed_at: string;
        }[];
        closed: {
            site: string;
            reference: string;
            closed_at: string;
            closure_reason: string;
        }[];
    };
    notes: (Record<keyof typeof fields, string> & {
        site: string;
        id: string;
        created_at: string;
        handle: string;
    })[];
    events: {
        action: string;
        handle: string;
        created_at: string;
        target: string;
        detail: string | null;
    }[];
    files: {
        site: string;
        title: string;
        id: string;
        bytes: number;
        archived_at: string | null;
        created_at: string;
    }[];
    visits: { visit_date: string; status: string }[];
    episodes: {
        id: string;
        reference: string;
        opened_at: string;
        closed_at: string | null;
    }[];
};
const lab = t("Laboratory", "المختبر"),
    request = t("New test request", "طلب فحص جديد"),
    empty = t("No entries to display", "لا توجد سجلات للعرض"),
    chart = t("Clinical record", "السجل السريري");
function Back({ href, text }: { href: string; text: string }) {
    return (
        <Link className="medBack" href={href}>
            <ArrowLeft className="flip" />
            {text}
        </Link>
    );
}
function Orders({ rows }: { rows: Order[] }) {
    return (
        <div className="medOrders">
            {!rows.length && <p>{empty}</p>}
            {rows.map((o) => (
                <Link className="medOrder" key={o.id} href={"/lab/" + o.id}>
                    <div>
                        <b>{o.test}</b>
                        <code>{o.code}</code>
                    </div>
                    <div>
                        {o.reference}
                        <code>{o.created_at.slice(0, 10)}</code>
                    </div>
                    <div>
                        {o.sample}
                        <code>{o.specimen || "—"}</code>
                    </div>
                    <span className={"medTag " + o.status}>
                        {states[o.status]}
                    </span>
                    {o.status === "verified" && o.result && <p>{o.result}</p>}
                </Link>
            ))}
        </div>
    );
}
function Timeline({ audit = false }: { audit?: boolean }) {
    const { events, queue } = usePage<Props>().props;
    return (
        <div className="medTrail">
            {events
                .filter((e) => audit || !e.action.endsWith(".view"))
                .map((e, i) => {
                    const order = queue.find((o) => o.id === e.target);
                    return (
                        <div key={i}>
                            <b>{actions[e.action]}</b>{" "}
                            {order && (
                                <Link href={"/lab/" + order.id}>
                                    {order.code}
                                </Link>
                            )}
                            <code dir="ltr">
                                {e.created_at} · {e.handle}
                            </code>
                            {e.detail && <p>{e.detail}</p>}
                        </div>
                    );
                })}
        </div>
    );
}
function RequestTest({ patient }: { patient?: Person }) {
    const { directory } = usePage<Props>().props;
    const f = useForm({ test: "", sample: "", patient: patient?.id || "" });
    return (
        <form
            className="medPanel medForm"
            onSubmit={(e) => {
                e.preventDefault();
                f.post("/clinical/" + f.data.patient + "/orders");
            }}
        >
            <h2>{request}</h2>
            {!patient && (
                <label>
                    {t("Patient", "المريض")}
                    <select
                        name="patient"
                        required
                        value={f.data.patient}
                        onChange={(e) => f.setData("patient", e.target.value)}
                    >
                        <option value="">—</option>
                        {directory.map((p) => (
                            <option key={p.id} value={p.id}>
                                {p.reference} · {p.alias}
                            </option>
                        ))}
                    </select>
                </label>
            )}
            <label>
                {t("Test name", "اسم الفحص")}
                <input
                    required
                    name="test"
                    maxLength={90}
                    value={f.data.test}
                    onChange={(e) => f.setData("test", e.target.value)}
                />
            </label>
            <label>
                {t("Specimen type", "نوع العينة")}
                <input
                    required
                    name="sample"
                    maxLength={60}
                    value={f.data.sample}
                    onChange={(e) => f.setData("sample", e.target.value)}
                />
            </label>
            <button className="primary" disabled={f.processing}>
                {t("Place order", "تسجيل الطلب")}
            </button>
        </form>
    );
}
function Lab() {
    const { queue, grant } = usePage<Props>().props;
    const [q, search] = useState(""),
        [filter, set] = useState(""),
        [create, toggle] = useState(false);
    const metrics = [
        [t("All orders", "كل الطلبات"), "", FlaskConical],
        [t("In progress", "قيد العمل"), "active", TestTube2],
        [states.submitted, "submitted", ClipboardCheck],
        [states.verified, "verified", CheckCircle2],
    ] as const;
    const match = (o: Order, k: string) =>
        k === "active"
            ? !["submitted", "verified"].includes(o.status)
            : !k || k === o.status;
    const rows = queue.filter(
        (o) =>
            match(o, filter) &&
            [o.specimen, o.test, o.reference, o.code]
                .join(" ")
                .toLowerCase()
                .includes(q.trim().toLowerCase()),
    );
    return (
        <>
            <div className="medStats">
                {metrics.map(([title, k, Icon]) => (
                    <button
                        key={k}
                        aria-pressed={filter === k}
                        onClick={() => set(k)}
                    >
                        <Icon />
                        {title}
                        <strong>
                            {queue.filter((o) => match(o, k)).length}
                        </strong>
                    </button>
                ))}
            </div>
            {create && <RequestTest />}
            <div className="medPanel">
                <div className="row">
                    <h2>{t("Test requests", "طلبات الفحص")}</h2>
                    {!!grant.clinical_sign && (
                        <button
                            className="primary"
                            onClick={() => toggle(!create)}
                        >
                            <Plus />
                            {create ? t("Close", "إغلاق") : request}
                        </button>
                    )}
                </div>
                <div className="medSearch">
                    <input
                        type="search"
                        placeholder={t(
                            "Patient ID, order, test or specimen",
                            "رقم المريض أو الطلب أو الفحص أو العينة",
                        )}
                        value={q}
                        onChange={(e) => search(e.target.value)}
                    />
                    <select
                        aria-label={t("Status", "الحالة")}
                        value={filter}
                        onChange={(e) => set(e.target.value)}
                    >
                        <option value="">
                            {t("All statuses", "كل الحالات")}
                        </option>
                        <option value="active">{metrics[1][0]}</option>
                        {Object.entries(states).map(([k, v]) => (
                            <option key={k} value={k}>
                                {v}
                            </option>
                        ))}
                    </select>
                </div>
                <Orders rows={rows} />
                {!queue.length && (
                    <p>
                        {grant.clinical_sign
                            ? t(
                                  "Start with a new test request.",
                                  "ابدأ بتسجيل طلب فحص جديد.",
                              )
                            : t(
                                  "New requests from clinicians will appear here.",
                                  "ستظهر هنا طلبات الفحص التي يسجلها الطبيب.",
                              )}
                    </p>
                )}
            </div>
        </>
    );
}
function Detail({ o }: { o: Order }) {
    const { grant, events } = usePage<Props>().props;
    const f = useForm({
        revision: o.revision,
        specimen: "",
        result: o.status === "returned" ? o.result || "" : "",
        reason: "",
    });
    const step = (
        {
            ordered: "collected",
            collected: "received",
            received: "submitted",
            returned: "submitted",
        } as Record<string, string>
    )[o.status];
    const labels: Record<string, string> = {
        collected: t("Confirm collection", "تأكيد جمع العينة"),
        received: t("Confirm receipt", "تأكيد الاستلام"),
        submitted: t("Send for review", "إرسال للمراجعة"),
    };
    function send(s: string) {
        f.post("/lab/" + o.id + "/" + s);
    }
    const review =
        grant.clinical_sign && o.status === "submitted" && o.independent;
    return (
        <>
            <div className="row">
                <Back href="/lab" text={lab} />
                {o.patient_id && (
                    <Link href={"/clinical/" + o.patient_id}>{chart}</Link>
                )}
            </div>
            <div className="medHero">
                <Microscope />
                <div>
                    <code>
                        {o.code} · {o.reference}
                    </code>
                    <h2>{o.test}</h2>
                </div>
                <span className="medTag">{states[o.status]}</span>
            </div>
            <div className="medGrid">
                <div className="medPanel medForm">
                    <h2>
                        {t("Specimen", "العينة")} · {o.sample}
                    </h2>
                    {o.specimen && <strong data-specimen>{o.specimen}</strong>}
                    <div className="medSteps">
                        {[
                            "ordered",
                            "collected",
                            "received",
                            "submitted",
                            "verified",
                        ].map((s, i) => (
                            <span
                                key={s}
                                className={
                                    i <=
                                    [
                                        "ordered",
                                        "collected",
                                        "received",
                                        "submitted",
                                        "verified",
                                    ].indexOf(
                                        o.status === "returned"
                                            ? "received"
                                            : o.status,
                                    )
                                        ? "done"
                                        : ""
                                }
                            >
                                {states[s]}
                            </span>
                        ))}
                    </div>
                    {o.result && (
                        <div>
                            <b>
                                {o.status === "verified"
                                    ? t("Verified result", "النتيجة المعتمدة")
                                    : t(
                                          "Unverified result",
                                          "نتيجة غير معتمدة",
                                      )}
                            </b>
                            <p>{o.result}</p>
                        </div>
                    )}
                    {o.status === "returned" && (
                        <p>
                            {
                                events.find((e) => e.action === "returned")
                                    ?.detail
                            }
                        </p>
                    )}
                    {grant.role === "LT" && step && (
                        <form
                            className="medForm"
                            onSubmit={(e) => {
                                e.preventDefault();
                                send(step);
                            }}
                        >
                            {step === "received" && (
                                <label>
                                    {t(
                                        "Enter the specimen ID from the label",
                                        "أدخل رقم العينة من الملصق",
                                    )}
                                    <input
                                        name="specimen"
                                        dir="ltr"
                                        required
                                        value={f.data.specimen}
                                        onChange={(e) =>
                                            f.setData(
                                                "specimen",
                                                e.target.value,
                                            )
                                        }
                                    />
                                </label>
                            )}
                            {step === "submitted" && (
                                <label>
                                    {t("Laboratory result", "نتيجة الفحص")}
                                    <textarea
                                        name="result"
                                        required
                                        maxLength={3000}
                                        value={f.data.result}
                                        onChange={(e) =>
                                            f.setData("result", e.target.value)
                                        }
                                    />
                                </label>
                            )}
                            <button className="primary" disabled={f.processing}>
                                {labels[step]}
                            </button>
                        </form>
                    )}
                    {!!review && (
                        <>
                            <button
                                className="primary"
                                disabled={f.processing}
                                onClick={() => {
                                    if (
                                        confirm(
                                            t(
                                                "Approve this result as final?",
                                                "اعتماد النتيجة نهائيًا؟",
                                            ),
                                        )
                                    )
                                        send("verified");
                                }}
                            >
                                {t("Verify result", "اعتماد النتيجة")}
                            </button>
                            <label>
                                {t(
                                    "Reason for correction",
                                    "سبب الإعادة للتصحيح",
                                )}
                                <textarea
                                    maxLength={300}
                                    value={f.data.reason}
                                    onChange={(e) =>
                                        f.setData("reason", e.target.value)
                                    }
                                />
                            </label>
                            <button
                                disabled={f.processing || !f.data.reason.trim()}
                                onClick={() => send("returned")}
                            >
                                {t("Return to laboratory", "إعادة للمختبر")}
                            </button>
                        </>
                    )}
                </div>
                <div className="medPanel">
                    <h2>{t("Order history", "سجل الطلب")}</h2>
                    <Timeline />
                </div>
            </div>
        </>
    );
}
function Chart() {
    const {
        person: p,
        previous,
        notes,
        grant,
        files,
        queue,
        episodes,
        visits,
    } = usePage<Props>().props;
    const [tab, set] = useState(0);
    const base = "/clinical/" + p.id;
    const note = useForm({
        history: "",
        findings: "",
        assessment: "",
        plan: "",
    });
    const upload = useForm({ title: "", file: null as File | null });
    const tabs = [
        t("Summary", "الملخص"),
        t("Consultations", "الاستشارات"),
        t("Diagnostics", "الفحوص"),
        t("Documents", "المرفقات"),
        t("Activity log", "سجل العمليات"),
    ];
    const verified = queue.filter((o) => o.status === "verified");
    return (
        <>
            <Back
                href={"/patients/" + p.id}
                text={t("Patient profile", "ملف المريض")}
            />
            <Link href={"/pharmacy/" + p.id}>
                {t(
                    "Medication history & prescriptions",
                    "سجل الأدوية والوصفات",
                )}
            </Link>
            <Link href={"/referrals?patient=" + p.id}>
                {t("Referrals and transfers", "الإحالات والنقل")}
            </Link>
            <div className="medHero">
                <FileText />
                <div>
                    <code>
                        {p.reference} · {p.birth_year} · {p.sex}
                    </code>
                    <h2>{p.alias}</h2>
                </div>
                <div>
                    {notes.length} {tabs[1]} · {queue.length} {tabs[2]}
                </div>
            </div>
            <div className="medTabs">
                {tabs.map((label, i) => (
                    <button
                        key={i}
                        aria-pressed={tab === i}
                        onClick={() => set(i)}
                    >
                        {label}
                    </button>
                ))}
            </div>
            {tab === 0 && (
                <div className="medGrid">
                    <div className="medStack">
                        {!!(
                            previous.results.length +
                            previous.medication.length +
                            previous.closed.length
                        ) && (
                            <div className="medPanel">
                                <h2>
                                    {t(
                                        "Previous facilities",
                                        "المرافق السابقة",
                                    )}
                                </h2>
                                {previous.results.map((a, i) => (
                                    <div key={"lab" + i}>
                                        <code>
                                            {a.site} · {a.verified_at}
                                        </code>
                                        <b>{a.test}</b>
                                        <p>{a.result}</p>
                                    </div>
                                ))}
                                {previous.medication.map((a, i) => (
                                    <div key={"rx" + i}>
                                        <code>
                                            {a.site} · {a.closed_at}
                                        </code>
                                        <b>
                                            {t("Dispensed", "صُرف")} · {a.name} ·{" "}
                                            {a.quantity} {a.unit}
                                        </b>
                                    </div>
                                ))}
                                {previous.closed.map((a, i) => (
                                    <div key={"case" + i}>
                                        <code>
                                            {a.site} · {a.closed_at}
                                        </code>
                                        <b>{a.reference}</b>
                                        <p>{a.closure_reason}</p>
                                    </div>
                                ))}
                            </div>
                        )}
                        <div className="medPanel">
                            <h2>{t("Latest assessment", "آخر تقييم سريري")}</h2>
                            <p>{notes[0]?.assessment || empty}</p>
                            {notes[0] && (
                                <>
                                    <b>{fields.plan}</b>
                                    <p>{notes[0].plan}</p>
                                </>
                            )}
                            <button onClick={() => set(1)}>{tabs[1]}</button>
                        </div>
                        <div className="medPanel">
                            <h2>{t("Verified tests", "الفحوص المعتمدة")}</h2>
                            <Orders rows={verified} />
                            <button onClick={() => set(2)}>{tabs[2]}</button>
                        </div>
                        <div className="medPanel">
                            <h2>{t("Care episodes", "حالات المتابعة")}</h2>
                            {!episodes.length && <p>{empty}</p>}
                            {episodes.map((e) => (
                                <Link key={e.id} href={"/care/" + e.id}>
                                    {e.reference}
                                    <code>
                                        {e.opened_at.slice(0, 10)} —{" "}
                                        {e.closed_at?.slice(0, 10) ||
                                            t("Open", "مفتوحة")}
                                    </code>
                                </Link>
                            ))}
                        </div>
                    </div>
                    <div className="medStack">
                        <div className="medPanel">
                            <h2>{t("Appointments", "المواعيد")}</h2>
                            {!visits.length && <p>{empty}</p>}
                            {visits.map((v) => (
                                <div className="row" key={v.visit_date}>
                                    <code>{v.visit_date}</code>
                                    {
                                        (
                                            {
                                                scheduled: t(
                                                    "Scheduled",
                                                    "مجدول",
                                                ),
                                                completed: t(
                                                    "Completed",
                                                    "مكتمل",
                                                ),
                                                cancelled: t(
                                                    "Cancelled",
                                                    "ملغى",
                                                ),
                                            } as Record<string, string>
                                        )[v.status]
                                    }
                                </div>
                            ))}
                        </div>
                        <div className="medPanel">
                            <h2>{t("Clinical timeline", "التسلسل السريري")}</h2>
                            <Timeline />
                        </div>
                    </div>
                </div>
            )}
            {tab === 1 && (
                <div className="medGrid">
                    {!!grant.clinical_sign && (
                        <form
                            className="medPanel medForm"
                            onSubmit={(e) => {
                                e.preventDefault();
                                if (
                                    confirm(
                                        t(
                                            "Sign and save permanently?",
                                            "توقيع الاستشارة وحفظها نهائيًا؟",
                                        ),
                                    )
                                )
                                    note.post(base + "/consult", {
                                        onSuccess: () => note.reset(),
                                    });
                            }}
                        >
                            <h2>{t("New consultation", "استشارة جديدة")}</h2>
                            {keys.map((k) => (
                                <label key={k}>
                                    {fields[k]}
                                    <textarea
                                        required
                                        name={k}
                                        maxLength={3000}
                                        value={note.data[k]}
                                        onChange={(e) =>
                                            note.setData(k, e.target.value)
                                        }
                                    />
                                </label>
                            ))}
                            <button
                                disabled={note.processing}
                                className="primary"
                            >
                                {t("Sign consultation", "توقيع الاستشارة")}
                            </button>
                        </form>
                    )}
                    <div className="medStack">
                        {!notes.length && <p>{empty}</p>}
                        {notes.map((n) => (
                            <div key={n.id} className="medPanel">
                                <code>
                                    {n.created_at} · {n.handle} · {n.site}
                                </code>
                                {keys.map((k) => (
                                    <div key={k}>
                                        <b>{fields[k]}</b>
                                        <p>{n[k]}</p>
                                    </div>
                                ))}
                            </div>
                        ))}
                    </div>
                </div>
            )}
            {tab === 2 && (
                <>
                    {!!grant.clinical_sign && <RequestTest patient={p} />}
                    <div className="medPanel">
                        <h2>{t("Diagnostic history", "سجل الفحوص")}</h2>
                        <Orders rows={queue} />
                    </div>
                </>
            )}
            {tab === 3 && (
                <div className="medGrid">
                    <form
                        className="medPanel medForm"
                        onSubmit={(e) => {
                            e.preventDefault();
                            const form = e.currentTarget;
                            upload.post(base + "/files", {
                                onSuccess: () => {
                                    upload.reset();
                                    form.reset();
                                },
                            });
                        }}
                    >
                        <h2>{t("Add document", "إرفاق مستند")}</h2>
                        <label>
                            {t("Document title", "عنوان المستند")}
                            <input
                                required
                                maxLength={100}
                                name="title"
                                value={upload.data.title}
                                onChange={(e) =>
                                    upload.setData("title", e.target.value)
                                }
                            />
                        </label>
                        <label>
                            PDF · JPG · PNG · ≤ 1900 KB
                            <input
                                type="file"
                                required
                                accept="application/pdf,image/jpeg,image/png"
                                onChange={(e) =>
                                    upload.setData(
                                        "file",
                                        e.target.files?.[0] || null,
                                    )
                                }
                            />
                        </label>
                        <button
                            className="primary"
                            disabled={upload.processing}
                        >
                            {t("Upload", "رفع الملف")}
                        </button>
                    </form>
                    <div className="medPanel">
                        <h2>{tabs[3]}</h2>
                        {!files.length && <p>{empty}</p>}
                        {files.map((f) => (
                            <div className="medStack" key={f.id}>
                                <b>{f.title}</b>
                                <code>
                                    {f.site} · {f.created_at} ·{" "}
                                    {Math.ceil(f.bytes / 1024)} KB
                                </code>
                                {f.archived_at ? (
                                    <small>{t("Archived", "مؤرشف")}</small>
                                ) : (
                                    <div className="row">
                                        <a
                                            className="medBack"
                                            href={base + "/files/" + f.id}
                                        >
                                            <Download />
                                            {t("Download", "تنزيل")}
                                        </a>
                                        {!!grant.clinical_sign &&
                                            f.site === grant.site && (
                                                <button
                                                    onClick={() => {
                                                        if (
                                                            confirm(
                                                                t(
                                                                    "Archive this file?",
                                                                    "أرشفة المستند؟",
                                                                ),
                                                            )
                                                        )
                                                            router.post(
                                                                base +
                                                                    "/files/" +
                                                                    f.id,
                                                            );
                                                    }}
                                                >
                                                    {t("Archive", "أرشفة")}
                                                </button>
                                            )}
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            )}
            {tab === 4 && (
                <div className="medPanel">
                    <h2>
                        <History />
                        {tabs[4]}
                    </h2>
                    <Timeline audit />
                </div>
            )}
        </>
    );
}
export function Clinical() {
    const { person, selected, errors } = usePage<Props>().props;
    return (
        <div className="med">
            {Object.keys(errors).length > 0 && (
                <p role="alert">
                    {errors.revision
                        ? t(
                              "Order changed. Refresh before continuing.",
                              "تغيّر الطلب. حدّث الصفحة للمتابعة.",
                          )
                        : errors.specimen
                          ? t(
                                "Specimen ID does not match.",
                                "رقم العينة غير مطابق.",
                            )
                          : t(
                                "Check the required fields, file format and size.",
                                "تحقق من الحقول المطلوبة ونوع الملف وحجمه.",
                            )}
                </p>
            )}
            {person ? (
                <Chart key={person.id} />
            ) : selected ? (
                <Detail key={selected.id + selected.revision} o={selected} />
            ) : (
                <Lab />
            )}
        </div>
    );
}
