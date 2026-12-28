import React, { useState } from "react";
import { Link, useForm, usePage } from "@inertiajs/react";
import {
    Pill,
    Boxes,
    ClipboardList,
    CalendarClock,
    AlertCircle,
    Plus,
    ArrowLeft,
} from "lucide-react";
import type { Staff } from "./directory";
import "./pharmacy.css";
const t = (en: string, ar: string) => (localStorage.lang === "en" ? en : ar);
type Lot = {
    id: string;
    batch: string;
    balance: number;
    expiry: string;
    flag: string;
};
type Item = {
    id: string;
    sku: string;
    name: string;
    unit: string;
    minimum: number;
    available: number;
    low: boolean;
    lots: Lot[];
};
type Rx = {
    id: string;
    code: string;
    quantity: number;
    instructions: string;
    valid_until: string;
    created_at: string;
    medicine_id: string;
    reference: string;
    patient_id?: string;
    signer: string;
    status: string;
    reason: string | null;
    closer: string | null;
    closed_at: string | null;
    plan: { id: string; batch: string; quantity: number; expiry: string }[];
};
type Person = { id: string; reference: string; alias: string };
type Props = Staff & {
    today: string;
    products: Item[];
    person: Person | null;
    directory: Person[];
    scripts: Rx[];
    moves: {
        id: number;
        sku: string;
        batch: string;
        kind: string;
        delta: number;
        remaining: number;
        reason: string | null;
        handle: string;
        code: string | null;
        created_at: string;
    }[];
};
const labels: Record<string, string> = {
    rx: t("Prescriptions", "الوصفات"),
    stock: t("Inventory", "المخزون"),
    lots: t("Batches", "الدفعات"),
    ledger: t("Movements", "الحركات"),
    pending: t("Pending", "بانتظار الصرف"),
    dispensed: t("Dispensed", "صُرفت"),
    cancelled: t("Cancelled", "ملغاة"),
    expired: t("Expired", "منتهية"),
    soon: t("Expiring soon", "قاربت الانتهاء"),
    usable: t("Available", "صالحة"),
    empty: t("Depleted", "نفدت"),
    receipt: t("Receipt", "توريد"),
    dispense: t("Dispensing", "صرف"),
    remove: t("Write-off", "شطب"),
    low: t("Low stock", "مخزون منخفض"),
    alerts: t("Expiry alerts", "تنبيهات الصلاحية"),
};
const qty = t("Quantity", "الكمية"),
    reason = t("Reason", "السبب"),
    batch = t("Batch ID", "رقم الدفعة"),
    add = t("Add product", "إضافة صنف"),
    receive = t("Receive batch", "استلام دفعة"),
    sign = t("Sign prescription", "توقيع الوصفة"),
    none = t("No matching records", "لا توجد سجلات مطابقة");
function Field({
    name,
    label,
    type = "text",
    max = 90,
    min,
}: {
    name: string;
    label: string;
    type?: string;
    max?: number;
    min?: string | number;
}) {
    return (
        <label>
            {label}
            <input
                required
                name={name}
                type={type}
                min={min}
                max={type === "number" ? max : undefined}
                maxLength={type === "text" ? max : undefined}
            />
        </label>
    );
}
function Entry({
    mode,
    product,
    lot,
    done,
}: {
    mode: string;
    product?: Item;
    lot?: Lot;
    done: () => void;
}) {
    const { today, directory, person, products } = usePage<Props>().props;
    const form = useForm({});
    const prescribe = mode === "sign",
        create = mode === "create",
        remove = mode === "remove";
    const submit = prescribe
        ? sign
        : create
          ? add
          : remove
            ? labels.remove
            : receive;
    return (
        <form
            className="medPanel medForm rxEntry"
            onSubmit={(e) => {
                e.preventDefault();
                const data = Object.fromEntries(new FormData(e.currentTarget));
                if ((remove || prescribe) && !confirm(submit + "؟")) return;
                const url = create
                    ? "products"
                    : prescribe
                      ? (person?.id || data.patient) + "/prescribe"
                      : remove
                        ? lot!.id + "/remove"
                        : product!.id + "/receive";
                delete data.patient;
                form.transform(() => ({
                    ...data,
                    ...(lot ? { balance: lot.balance } : {}),
                }));
                form.post("/pharmacy/" + url, {
                    onSuccess: done,
                    preserveScroll: true,
                });
            }}
        >
            <h2>
                {submit} {product && " · " + product.name} {lot?.batch}
            </h2>
            <div className="rxFields">
                {create ? (
                    <>
                        <Field
                            name="sku"
                            label={t("Product code", "رمز الصنف")}
                            max={30}
                        />
                        <Field
                            name="name"
                            label={t(
                                "Product and presentation",
                                "اسم الصنف والشكل",
                            )}
                        />
                        <Field
                            name="unit"
                            label={t("Stock unit", "وحدة المخزون")}
                            max={30}
                        />
                        <Field
                            name="minimum"
                            label={t("Low stock threshold", "حد تنبيه النقص")}
                            type="number"
                            min={0}
                            max={1000000}
                        />
                    </>
                ) : (
                    <>
                        {prescribe ? (
                            <>
                                {!person && (
                                    <label>
                                        {t("Patient", "المريض")}
                                        <select name="patient" required>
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
                                    {t("Product", "الصنف")}
                                    <select name="medicine_id" required>
                                        <option value="">—</option>
                                        {products.map((m) => (
                                            <option key={m.id} value={m.id}>
                                                {m.sku} · {m.name} ·{" "}
                                                {m.available} {m.unit}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                                <Field
                                    name="valid_until"
                                    type="date"
                                    label={t("Valid through", "صالحة حتى")}
                                    min={today}
                                />
                            </>
                        ) : remove ? (
                            <Field name="reason" label={reason} max={180} />
                        ) : (
                            <>
                                <Field name="batch" label={batch} max={40} />
                                <Field
                                    name="expiry"
                                    type="date"
                                    label={t(
                                        "Expiry date",
                                        "تاريخ انتهاء الصلاحية",
                                    )}
                                    min={today}
                                />
                            </>
                        )}
                        <Field
                            name="quantity"
                            type="number"
                            label={qty}
                            min={1}
                            max={lot?.balance ?? 1000000}
                        />
                    </>
                )}
            </div>
            {prescribe && (
                <label>
                    {t("Prescriber instructions", "تعليمات الطبيب")}
                    <textarea required name="instructions" maxLength={1000} />
                </label>
            )}
            <div className="row">
                <button className="primary" disabled={form.processing}>
                    {submit}
                </button>
                <button type="button" onClick={done}>
                    {t("Close", "إغلاق")}
                </button>
            </div>
        </form>
    );
}
function Script({ rx, item }: { rx: Rx; item: Item }) {
    const { grant, person } = usePage<Props>().props;
    const [open, toggle] = useState(false);
    const f = useForm({ reason: "", plan: rx.plan });
    const ph = grant.role === "PH",
        pending = rx.status === "pending";
    return (
        <div className="medPanel rxScript">
            <div className="row">
                <div>
                    <code>
                        {rx.code} · {rx.reference}
                    </code>
                    <h2>
                        {item.name} · {rx.quantity} {item.unit}
                    </h2>
                </div>
                <span
                    className={
                        "medTag " +
                        (pending
                            ? "submitted"
                            : rx.status === "dispensed"
                              ? "verified"
                              : "")
                    }
                >
                    {labels[rx.status]}
                </span>
            </div>
            <p>{rx.instructions}</p>
            <small>
                {rx.signer} · {rx.created_at.slice(0, 10)} ·{" "}
                {t("Valid through", "صالحة حتى")} {rx.valid_until}
            </small>
            {rx.closer && (
                <p>
                    {rx.closer} · {rx.closed_at} {rx.reason}
                </p>
            )}
            {!ph && !person && (
                <Link href={"/pharmacy/" + rx.patient_id}>
                    {t("Medication history", "سجل الأدوية")}
                </Link>
            )}
            {pending && ph && !rx.plan.length && (
                <p role="alert">
                    {t(
                        "Insufficient eligible stock",
                        "الكمية الصالحة غير كافية",
                    )}
                </p>
            )}
            {pending &&
                ((ph && rx.plan.length > 0) || !!grant.clinical_sign) && (
                    <>
                        <button onClick={() => toggle(!open)}>
                            {ph
                                ? t("Review dispensing", "مراجعة الصرف")
                                : t("Cancel prescription", "إلغاء الوصفة")}
                        </button>
                        {open && (
                            <form
                                className="medForm"
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    f.post(
                                        "/pharmacy/" +
                                            rx.id +
                                            (ph ? "/dispense" : "/cancel"),
                                        { onSuccess: () => toggle(false) },
                                    );
                                }}
                            >
                                {ph ? (
                                    <div className="rxPlan">
                                        {rx.plan.map((l) => (
                                            <div className="row" key={l.id}>
                                                <code>
                                                    {l.batch} · {l.expiry}
                                                </code>
                                                <b>
                                                    {l.quantity} {item.unit}
                                                </b>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <label>
                                        {reason}
                                        <input
                                            name="reason"
                                            required
                                            maxLength={180}
                                            value={f.data.reason}
                                            onChange={(e) =>
                                                f.setData(
                                                    "reason",
                                                    e.target.value,
                                                )
                                            }
                                        />
                                    </label>
                                )}
                                <button
                                    disabled={f.processing}
                                    className="primary"
                                >
                                    {ph
                                        ? t("Confirm dispensing", "تأكيد الصرف")
                                        : t(
                                              "Confirm cancellation",
                                              "تأكيد الإلغاء",
                                          )}
                                </button>
                            </form>
                        )}
                    </>
                )}
        </div>
    );
}
export function Pharmacy() {
    const { props, url } = usePage<Props>();
    const { grant, products, person, scripts, moves, errors } = props;
    const ph = grant.role === "PH";
    const tabs = ph ? ["rx", "stock", "lots", "ledger"] : ["rx"];
    const param = new URL(url, location.origin).searchParams.get("tab") || "rx";
    const tab = tabs.includes(param) ? param : "rx";
    const [entry, set] = useState<{
            mode: string;
            product?: Item;
            lot?: Lot;
        } | null>(null),
        [query, search] = useState(""),
        [filter, select] = useState(
            new URL(url, location.origin).searchParams.get("filter") || "",
        );
    const match = (...values: string[]) =>
        values.join(" ").toLowerCase().includes(query.toLowerCase().trim());
    const lots = products
        .flatMap((m) => (m.lots || []).map((l) => ({ l, m })))
        .sort((a, b) => a.l.expiry.localeCompare(b.l.expiry));
    const metrics = [
        [
            ClipboardList,
            labels.pending,
            scripts.filter((s) => s.status === "pending").length,
            "rx",
        ],
        [Boxes, t("Products", "الأصناف"), products.length, "stock"],
        [
            AlertCircle,
            labels.low,
            products.filter((m) => m.low).length,
            "stock",
        ],
        [
            CalendarClock,
            t("Expiry alerts", "تنبيهات الصلاحية"),
            lots.filter(({ l }) => ["expired", "soon"].includes(l.flag)).length,
            "lots",
        ],
    ] as const;
    const errorText: Record<string, string> = {
        duplicate: t("This code already exists.", "هذا الرمز مسجل بالفعل."),
        stale: t(
            "The prescription changed. Refresh the page.",
            "تغيرت حالة الوصفة. حدّث الصفحة.",
        ),
        stock: t(
            "Stock changed or unavailable. Refresh and review the batches.",
            "تغيّر المخزون أو لا تكفي الكمية. حدّث الصفحة وراجع الدفعات.",
        ),
    };
    const options =
        tab === "rx"
            ? ["pending", "dispensed", "cancelled", "expired"]
            : tab === "stock"
              ? ["low"]
              : tab === "lots"
                ? ["alerts", "soon", "expired", "usable", "empty"]
                : ["receipt", "dispense", "remove"];
    return (
        <div className="med rx">
            {person && (
                <Link className="medBack" href={"/clinical/" + person.id}>
                    <ArrowLeft className="flip" />
                    {t("Clinical record", "السجل السريري")}
                </Link>
            )}
            {ph ? (
                <div className="medStats">
                    {metrics.map(([Icon, title, total, k], i) => (
                        <Link
                            className="rxStat"
                            key={i}
                            href={
                                "/pharmacy?tab=" +
                                k +
                                "&filter=" +
                                ["pending", "", "low", "alerts"][i]
                            }
                        >
                            <Icon />
                            {title}
                            <strong>{total}</strong>
                        </Link>
                    ))}
                </div>
            ) : (
                <div className="medHero">
                    <Pill />
                    <div>
                        <code>{person?.reference || grant.site}</code>
                        <h2>{person?.alias || labels.rx}</h2>
                    </div>
                    <div>
                        {scripts.length} · {labels.rx}
                    </div>
                </div>
            )}
            <div className="row">
                <div className="medTabs">
                    {tabs.map((k) => (
                        <Link
                            key={k}
                            className={tab === k ? "rxActive" : ""}
                            href={"/pharmacy?tab=" + k}
                        >
                            {labels[k]}
                        </Link>
                    ))}
                </div>
                {(!!grant.clinical_sign || tab === "stock") && (
                    <button
                        className="primary"
                        onClick={() => set({ mode: ph ? "create" : "sign" })}
                    >
                        <Plus />
                        {ph ? add : t("New prescription", "وصفة جديدة")}
                    </button>
                )}
            </div>
            {Object.keys(errors).length > 0 && (
                <p role="alert">
                    {errorText[String(errors.pharmacy)] ||
                        t(
                            "Check the fields. Codes use Latin letters, digits, - or _.",
                            "تحقق من الحقول. استخدم في الرموز حروفًا لاتينية أو أرقامًا أو - أو _.",
                        )}
                </p>
            )}
            {entry && (
                <Entry
                    key={entry.mode + entry.product?.id + entry.lot?.id}
                    {...entry}
                    done={() => set(null)}
                />
            )}
            <div className="medSearch">
                <input
                    type="search"
                    placeholder={t(
                        "Search by name or reference",
                        "بحث بالاسم أو الرقم",
                    )}
                    value={query}
                    onChange={(e) => search(e.target.value)}
                />
                <select
                    aria-label={t("Filter", "تصفية")}
                    value={filter}
                    onChange={(e) => select(e.target.value)}
                >
                    <option value="">{t("All", "الكل")}</option>
                    {options.map((k) => (
                        <option value={k} key={k}>
                            {labels[k]}
                        </option>
                    ))}
                </select>
            </div>
            <div className={tab === "rx" ? "rxList" : "medPanel rxRows"}>
                {tab === "rx" &&
                    scripts.map((r) => {
                        const m = products.find((i) => i.id === r.medicine_id)!;
                        return (
                            (!filter || filter === r.status) &&
                            match(r.code, r.reference, m.name, m.sku) && (
                                <Script
                                    key={
                                        r.id + r.status + JSON.stringify(r.plan)
                                    }
                                    rx={r}
                                    item={m}
                                />
                            )
                        );
                    })}
                {tab === "stock" &&
                    products
                        .filter(
                            (m) => (!filter || m.low) && match(m.name, m.sku),
                        )
                        .map((m) => (
                            <div className="rxRow" key={m.id}>
                                <div>
                                    <b>{m.name}</b>
                                    <code>{m.sku}</code>
                                </div>
                                <div>
                                    <strong>{m.available}</strong> {m.unit}
                                    <code>
                                        {t("Minimum", "الحد الأدنى")}{" "}
                                        {m.minimum}
                                    </code>
                                </div>
                                <div>
                                    {m.low && (
                                        <span className="medTag returned">
                                            {labels.low}
                                        </span>
                                    )}
                                </div>
                                <button
                                    onClick={() => {
                                        set({ mode: "receive", product: m });
                                        window.scrollTo(0, 0);
                                    }}
                                >
                                    <Plus />
                                    {receive}
                                </button>
                            </div>
                        ))}
                {tab === "lots" &&
                    lots
                        .filter(
                            ({ l, m }) =>
                                (!filter ||
                                    filter === l.flag ||
                                    (filter === "alerts" &&
                                        ["expired", "soon"].includes(
                                            l.flag,
                                        ))) &&
                                match(l.batch, m.sku, m.name),
                        )
                        .map(({ l, m }) => (
                            <div key={l.id} className="rxRow">
                                <div>
                                    <b>{m.name}</b>
                                    <code>{l.batch}</code>
                                </div>
                                <div>
                                    {l.balance} {m.unit}
                                    <code>{l.expiry}</code>
                                </div>
                                <span
                                    className={
                                        "medTag " +
                                        (l.flag === "expired"
                                            ? "returned"
                                            : l.flag === "soon"
                                              ? "submitted"
                                              : "")
                                    }
                                >
                                    {labels[l.flag]}
                                </span>
                                {l.balance > 0 && (
                                    <button
                                        onClick={() => {
                                            set({
                                                mode: "remove",
                                                product: m,
                                                lot: l,
                                            });
                                            window.scrollTo(0, 0);
                                        }}
                                    >
                                        {labels.remove}
                                    </button>
                                )}
                            </div>
                        ))}
                {tab === "ledger" &&
                    moves
                        .filter(
                            (s) =>
                                (!filter || s.kind === filter) &&
                                match(s.sku, s.batch, s.code || "", s.handle),
                        )
                        .map((s) => (
                            <div className="rxRow" key={s.id}>
                                <div>
                                    <b>{labels[s.kind]}</b>
                                    <code>
                                        {s.sku} · {s.batch}
                                    </code>
                                </div>
                                <div>
                                    <strong dir="ltr">
                                        {s.delta > 0 ? "+" : ""}
                                        {s.delta}
                                    </strong>
                                    <p>
                                        {t("Balance", "الرصيد")} {s.remaining}
                                    </p>
                                </div>
                                <div>
                                    {s.handle}
                                    <code>{s.created_at}</code>
                                </div>
                                <p>{s.reason || s.code}</p>
                            </div>
                        ))}
                <p className="rxEmpty">{none}</p>
            </div>
        </div>
    );
}
