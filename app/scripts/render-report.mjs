import { readFile } from "node:fs/promises";
import JSZip from "jszip";
import { chromium } from "playwright-core";

let raw = "";
process.stdin.setEncoding("utf8");
for await (const chunk of process.stdin) raw += chunk;
const { format, data, id, revision, approved, digest, prepared } =
    JSON.parse(raw);
const d = data.definition,
    ar = d.language === "ar",
    t = (en, arabic) => (ar ? arabic : en);
const names = {
    active: t("Active cases", "الحالات النشطة"),
    new: t("New cases", "حالات جديدة"),
    closed: t("Closed cases", "حالات مغلقة"),
    coverage: t("Report coverage", "تغطية البلاغات"),
    pending: t("Open follow-ups", "متابعات مفتوحة"),
    due: t("Days due", "أيام مستحقة"),
    received: t("Reported days", "أيام بها بلاغات"),
};
const tr = (x) =>
    ({
        West: t("West", "الغرب"),
        East: t("East", "الشرق"),
        South: t("South", "الجنوب"),
        hidden: t("Hidden", "محجوب"),
        na: t("N/A", "لا ينطبق"),
    })[x] ?? x;
const esc = (x) =>
    String(x)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;");
const headers = [
    d.grouping === "site" ? t("Facility", "المرفق") : t("Region", "المنطقة"),
    ...d.metrics.map((m) => names[m]),
];
const rows = [
    ...data.rows,
    { label: t("Total", "الإجمالي"), values: data.summary },
].map((row) => [tr(row.label), ...d.metrics.map((m) => tr(row.values[m]))]);
const source =
    d.source === "example"
        ? t("Sample network", "شبكة افتراضية")
        : t("Local records", "سجلات التطبيق");
const stamp = t(
    "SYNTHETIC DATA  /  LOCAL USE",
    "بيانات تجريبية  /  استخدام محلي",
);
const ref =
    "SHIFA  /  TB     •     " +
    data.metricVersion +
    "     •     " +
    id.slice(0, 8).toUpperCase() +
    "     /     V" +
    revision;
const iso = (x) => (ar ? "\u2066" + x + "\u2069" : x);
const scope = [
    source,
    iso(d.month),
    tr(d.region || t("All regions", "كل المناطق")),
    d.site || t("All facilities", "كل المرافق"),
].join("   ·   ");
const time =
    t("Tripoli time", "توقيت طرابلس") +
    "   ·   " +
    t("Cutoff", "نهاية الفترة") +
    " " +
    iso(data.cutoff) +
    "   ·   " +
    t("Prepared", "إعداد") +
    " " +
    iso(prepared) +
    "   ·   " +
    t("Approved", "اعتماد") +
    " " +
    iso(approved);
const note = t(
    "Coverage counts self-reports on eligible days. Hidden values are withheld from totals.",
    "تقيس التغطية البلاغات الذاتية في الأيام المستحقة. تُحجب المجاميع التي قد تكشف القيم المحجوبة.",
);
const display = (v, i) =>
    typeof v === "number"
        ? d.metrics[i - 1] === "coverage"
            ? v.toFixed(1) + "%"
            : v.toLocaleString("en-US")
        : v;

async function pdf() {
    const browser = await chromium.launch({
        channel: "chrome",
        headless: true,
        chromiumSandbox: true,
    });
    try {
        const page = await browser.newPage({ javaScriptEnabled: false });
        await page.route("**/*", (route) => route.abort());
        const fonts = await readFile("resources/css/fonts.css", "utf8");
        const html =
            '<!doctype html><html lang="' +
            d.language +
            '" dir="' +
            (ar ? "rtl" : "ltr") +
            '"><meta charset=utf-8><style>' +
            fonts +
            `
 @page{size:A4 landscape;margin:14mm 15mm 20mm}*{box-sizing:border-box}body{margin:0;color:#112a33;font:15px/1.45 H,A,sans-serif}
 header,aside{display:flex;align-items:center;justify-content:space-between;gap:20px}
 header{border-bottom:2px solid #0f60ff;padding-bottom:15px}header b{display:flex;align-items:center;gap:12px;color:#0f60ff;font:700 24px H}
 h1{font-size:31px;margin:22px 0 3px;overflow-wrap:anywhere}p{margin:4px 0 19px;color:#455e71}
 small{background:#ebf1ff;padding:7px 13px;border-radius:6px;color:#0649bc;font-weight:600}
 code{font:12px G;direction:ltr;display:block;text-align:left}table{table-layout:fixed;border-collapse:collapse;width:100%;font-size:14px}tr{break-inside:avoid}th,td{text-align:center;padding:12px 6px;border-bottom:1px solid #dbe4ef;overflow-wrap:anywhere}th{background:#112a33;color:#fff}td:first-child,th:first-child{text-align:start;padding-inline-start:15px;width:24%}td:not(:first-child){font:14px G,A}
 tr:nth-child(even){background:#f4f7fc}tbody tr:last-child{background:#dfe9ff;color:#0745af;font-weight:700}article{break-inside:avoid;margin-top:20px;font-size:13px}article p{margin:6px 0}
 </style><body><header><b dir=ltr><svg width="28" viewBox="0 0 514 562" fill="none" stroke="currentColor" stroke-width="67"><path d="M480.5 165V33.5H203A169.5 169.5 0 1 0 334 310.5"/><path d="M33.5 397V528.5H311A169.5 169.5 0 1 0 180 251.5"/></svg>SHIFA</b><code>${esc(ref)}</code><small>${stamp}</small></header>
 <h1>${esc(d.title)}</h1><p>${esc(scope)}</p><table><thead><tr>${headers.map((h) => "<th>" + esc(h) + "</th>").join("")}</tr></thead><tbody>${rows.map((r) => "<tr>" + r.map((v, i) => "<td>" + esc(display(v, i)) + "</td>").join("") + "</tr>").join("")}</tbody></table>
 <article><p>${esc(time)}</p><p>${esc(note)}</p><code>SHA-256   ${esc(digest)}</code></article></body></html>`;
        await page.setContent(html, { waitUntil: "load" });
        await page.evaluate(() => document.fonts.ready);
        return await page.pdf({
            preferCSSPageSize: true,
            printBackground: true,
            tagged: true,
            displayHeaderFooter: true,
            headerTemplate: "<span></span>",
            footerTemplate:
                '<div style="font:10px Arial;color:#52647b;margin:0 5%;width:90%;display:flex;justify-content:space-between"><span>' +
                esc(ref) +
                ' · DEMO</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>',
        });
    } finally {
        await browser.close();
    }
}

// Excel stores user text as inline strings and numeric percentages as fractions.
async function xlsx() {
    const zip = new JSZip();
    const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
    const rel =
        "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    const book = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
    const put = (path, text) =>
        zip.file(
            path,
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + text,
        );
    const relationships = (items) =>
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        items
            .map(
                ([type, target], i) =>
                    `<Relationship Id="rId${i + 1}" Type="${rel}/${type}" Target="${target}"/>`,
            )
            .join("") +
        "</Relationships>";
    put("_rels/.rels", relationships([["officeDocument", "xl/workbook.xml"]]));
    put(
        "xl/_rels/workbook.xml.rels",
        relationships([
            ["worksheet", "worksheets/sheet1.xml"],
            ["styles", "styles.xml"],
        ]),
    );
    put(
        "[Content_Types].xml",
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
            [
                ["workbook.xml", "sheet.main"],
                ["worksheets/sheet1.xml", "worksheet"],
                ["styles.xml", "styles"],
            ]
                .map(
                    ([p, v]) =>
                        `<Override PartName="/xl/${p}" ContentType="${book}${v}+xml"/>`,
                )
                .join("") +
            "</Types>",
    );
    put(
        "xl/workbook.xml",
        `<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="${t("Report", "التقرير")}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    );
    const styles = [
        [0, 0, 0],
        [1, 2, 0],
        [2, 3, 0],
        [0, 3, 0],
        [1, 4, 0],
        [0, 0, 3],
        [0, 0, 164],
        [3, 3, 0],
        [3, 3, 3],
        [3, 3, 164],
    ];
    put(
        "xl/styles.xml",
        `<styleSheet xmlns="${main}"><numFmts count="1"><numFmt numFmtId="164" formatCode="0.0%"/></numFmts><fonts count="4">${["112A33", "FFFFFF", "112A33", "0847AD"].map((c, i) => "<font>" + (i ? "<b/>" : "") + '<sz val="' + (i === 2 ? 18 : 11) + '"/><color rgb="FF' + c + '"/><name val="Arial"/></font>').join("")}</fonts>
 <fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${["0F60FF", "EAF1FF", "112A33"].map((c) => '<fill><patternFill patternType="solid"><fgColor rgb="FF' + c + '"/><bgColor indexed="64"/></patternFill></fill>').join("")}</fills>
 <borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${styles.length}">${styles.map(([f, b, n]) => `<xf fontId="${f}" fillId="${b}" numFmtId="${n}" borderId="0" xfId="0" applyFill="1" applyFont="1" applyNumberFormat="1" applyAlignment="1"><alignment vertical="center" horizontal="${n ? "center" : ar ? "right" : "left"}" wrapText="1"/></xf>`).join("")}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    );
    const letter = (i) => String.fromCharCode(65 + i);
    const merges = [];
    let xml = "";
    function row(values, height, styles, merge = false) {
        const n = ++index;
        if (merge) merges.push("A" + n + ":" + letter(headers.length - 1) + n);
        xml +=
            '<row r="' +
            n +
            '" ht="' +
            height +
            '" customHeight="1">' +
            values
                .map((v, i) => {
                    const attr =
                        ' r="' + letter(i) + n + '" s="' + styles[i] + '"';
                    return typeof v === "number"
                        ? "<c" +
                              attr +
                              "><v>" +
                              (d.metrics[i - 1] === "coverage" ? v / 100 : v) +
                              "</v></c>"
                        : "<c" +
                              attr +
                              ' t="inlineStr"><is><t xml:space="preserve">' +
                              esc(v) +
                              "</t></is></c>";
                })
                .join("") +
            "</row>";
    }
    let index = 0;
    row([ref + "    ·    " + stamp], 34, [1], true);
    row([d.title], 60, [2], true);
    row([scope], 34, [3], true);
    row(
        headers,
        43,
        headers.map(() => 4),
    );
    rows.forEach((r, k) =>
        row(
            r,
            52,
            r.map((v, i) => {
                let total = k === rows.length - 1;
                return typeof v === "number"
                    ? (total ? 8 : 5) +
                          (d.metrics[i - 1] === "coverage" ? 1 : 0)
                    : total
                      ? 7
                      : 0;
            }),
        ),
    );
    row([time], 48, [0], true);
    row([note], 42, [3], true);
    row(["SHA-256  " + digest], 36, [0], true);
    put(
        "xl/worksheets/sheet1.xml",
        `<worksheet xmlns="${main}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0" rightToLeft="${ar ? 1 : 0}" showGridLines="0"><pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="44" customWidth="1"/><col min="2" max="${headers.length}" width="${Math.max(18, 60 / d.metrics.length)}" customWidth="1"/></cols><sheetData>${xml}</sheetData><mergeCells count="${merges.length}">${merges.map((r) => '<mergeCell ref="' + r + '"/>').join("")}</mergeCells><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0" paperSize="9"/><headerFooter><oddFooter>&amp;LSHIFA · DEMO&amp;R&amp;P / &amp;N</oddFooter></headerFooter></worksheet>`,
    );
    return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
process.stdout.write(await (format === "pdf" ? pdf() : xlsx()));
