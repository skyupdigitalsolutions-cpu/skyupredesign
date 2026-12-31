import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { navigate } from "vike/client/router";
import { generatePDF } from "./utils/pdfGenerator";

const COMPANY = {
  name: "Skyup Digital Solutions LLP",
  address: "Parinidhi #23, E Block,\n14A Main Road, 2nd Floor,\nSahakaranagar,\nBangalore - 560092",
  gstin: "29AFUFS6710E1ZJ",
  email: "contact@skyupdigitalsolutions.com",
  phone: "+91 8867867775",
};

const BANK = {
  accountName: "SKYUP DIGITAL SOLUTIONS LLP",
  accountNo: "1019032325",
  bankName: "Kotak Mahindra Bank",
  ifsc: "KKBK0008045",
  branch: "Sahakara Nagar",
};

const TERMS = [
  "This is a Proforma Invoice issued for payment estimation and/or advance payment purposes.",
  "This document is not a tax invoice.",
  "Payment shall be made as per the agreed payment terms.",
  "Services will commence upon order confirmation and receipt of the agreed advance payment.",
  "GST will be charged as applicable.",
];

// ── Amount in words (Indian system: lakh / crore) ──
const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function words(n) {
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? " " + ONES[n % 10] : "");
  const units = [[10000000, "Crore"], [100000, "Lakh"], [1000, "Thousand"], [100, "Hundred"]];
  for (const [size, label] of units) {
    if (n >= size) {
      const rest = n % size;
      return `${words(Math.floor(n / size))} ${label}${rest ? " " + words(rest) : ""}`;
    }
  }
  return "";
}

// Text placed between the printed "Rupees" and "Only"
function rupeesInWords(amount) {
  const paise = Math.round(amount * 100);
  if (paise <= 0) return "";
  const r = Math.floor(paise / 100);
  const p = paise % 100;
  return `${r ? words(r) : "Zero"}${p ? ` and ${words(p)} Paise` : ""}`;
}

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const money = (n) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const showDate = (d) => (d ? d.split("-").reverse().join("/") : "DD/MM/YYYY");

const todayISO = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().split("T")[0];
};

// Indian financial year (April–March), e.g. "2026-27"
const financialYear = (iso) => {
  const [y, m] = (iso || todayISO()).split("-").map(Number);
  const start = m >= 4 ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
};

const invoiceNo = (f) => `SKYUP/SDS/PI/${financialYear(f.date)}/${f.serial}`;
const blankItem = () => ({ desc: "", qty: "", rate: "" });
const itemAmount = (it) => round2((it.qty === "" ? 1 : parseFloat(it.qty) || 0) * (parseFloat(it.rate) || 0));
const initialForm = () => ({
  serial: "001", date: todayISO(), validUntil: "", placeOfSupply: "Karnataka",
  custName: "", address: "", gstin: "", contact: "", sac: "",
  gstType: "intra",
  items: [blankItem()], notes: "",
});

// ── The document itself: same design as the regular invoice (ReceiptTemplate) ──
const BORDER = "1px solid #2b2b2b";
const BORDER_BLUE = "1px solid #1e40af";
const PAGE_H = 1122; // A4 height at 794px width
const LINE_H = 24;   // one line of a service description

const cell = { border: BORDER, padding: "6px 6px" };
const blue = { border: BORDER_BLUE, padding: "6px 6px", color: "white", fontSize: 14 };
const muted = { ...cell, fontSize: 14, color: "#374151" };

const pageStyle = {
  width: 794, minHeight: PAGE_H, boxSizing: "border-box", display: "flex", flexDirection: "column",
  color: "#000", fontFamily: "Arial, sans-serif", backgroundColor: "#fff",
  backgroundImage: "url('/images/watermark.png')", backgroundSize: "cover",
  backgroundPosition: "center", backgroundRepeat: "no-repeat",
};

const Header = () => (
  <div className="flex justify-between items-center mb-3 pt-8 pb-1 px-[60px]">
    <h1 className="text-4xl font-extrabold text-black">PROFORMA INVOICE</h1>
    <img src="/images/rbd-logo.webp" className="h-16" alt="Logo" />
  </div>
);

const Meta = ({ name, value }) => (
  <>
    <span className="font-semibold">{name}</span>
    <span>: {value}</span>
  </>
);

function Parties({ f }) {
  return (
    <>
      <div className="flex justify-between gap-6 mb-3 px-[60px]">
        <div>
          <div className="font-bold text-sm mb-2">FROM:</div>
          <div className="font-bold text-sm">{COMPANY.name}</div>
          <div className="text-sm whitespace-pre-line">{COMPANY.address}</div>
          <div className="text-sm"><span className="font-bold">Email:</span> {COMPANY.email}</div>
          <div className="text-sm"><span className="font-bold">Phone:</span> {COMPANY.phone}</div>
        </div>
        <div className="text-right text-sm">
          <div><span className="font-bold">GST No:</span> {COMPANY.gstin}</div>
        </div>
      </div>

      <div className="flex justify-between gap-6 mb-3 px-[60px]">
        <div className="flex-1 min-w-0 break-words">
          <div className="font-bold text-sm mb-2">TO:</div>
          <div className="font-bold text-sm">{f.custName}</div>
          <div className="text-sm whitespace-pre-line">{f.address}</div>
          {f.contact && <div className="text-sm"><span className="font-bold">Contact:</span> {f.contact}</div>}
          {f.gstin && <div className="text-sm mt-2"><span className="font-bold">GST No:</span> {f.gstin}</div>}
        </div>
        <div className="grid grid-cols-[auto_auto] gap-x-2 gap-y-1 content-start text-sm text-left">
          {f.sac && <Meta name="HSN/SAC Number" value={f.sac} />}
          <Meta name="Proforma Invoice No" value={invoiceNo(f)} />
          <Meta name="Date" value={showDate(f.date)} />
          {f.validUntil && <Meta name="Valid Until" value={showDate(f.validUntil)} />}
          {f.placeOfSupply && <Meta name="Place of Supply" value={f.placeOfSupply} />}
        </div>
      </div>
    </>
  );
}

// Shown instead of FROM / TO on the following pages
const ContStrip = ({ f }) => (
  <div className="flex justify-between gap-6 mb-4 px-[60px] text-sm">
    <div><span className="font-semibold">Proforma Invoice No:</span> {invoiceNo(f)}</div>
    <div className="truncate"><span className="font-semibold">To:</span> {f.custName}</div>
  </div>
);

// Items from..to, plus the totals rows on the page that carries them
function ItemsTable({ f, totals, rows, showTotals }) {
  const { subtotal, cgst, sgst, igst, grand } = totals;
  const taxRows = f.gstType === "inter" ? [["IGST @ 18%", igst]] : [["CGST @ 9%", cgst], ["SGST @ 9%", sgst]];
  const hasQty = f.items.some((it) => it.qty !== "");
  const columns = [["SL.No.", "9%"], ["Description of Services", hasQty ? "39%" : "49%"], ["Tax Rate", "12%"],
    ...(hasQty ? [["Qty", "10%"]] : []), ["Rate", "15%"], ["Amount", "15%"]];
  const span = columns.length - 2;

  return (
    <div className="px-[60px]">
      <table style={{ width: "100%", tableLayout: "fixed", borderCollapse: "collapse", textAlign: "center" }}>
        <thead data-m="thead">
          <tr style={{ backgroundColor: "#fed7aa" }}>
            {columns.map(([name, width]) => (
              <th key={name} style={{ border: BORDER, padding: "8px 2px", width, fontSize: 14, whiteSpace: "nowrap" }}>{name}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ i, start = 0, end }) => {
            const it = f.items[i];
            if (!it) return null;
            const head = start === 0; // later parts of a split service show only the text
            return (
              <tr key={`${i}-${start}`} data-m="item">
                <td style={cell}>{head && i + 1}</td>
                <td data-m="desc" style={{ ...cell, textAlign: "left", whiteSpace: "pre-wrap", wordBreak: "break-word", lineHeight: `${LINE_H}px` }}>
                  {it.desc.slice(start, end).replace(/\n$/, "")}
                </td>
                <td style={cell}>{head && "18%"}</td>
                {hasQty && <td style={cell}>{head && it.qty}</td>}
                <td style={cell}>{head && it.rate !== "" && money(parseFloat(it.rate) || 0)}</td>
                <td style={{ ...cell, fontWeight: 700 }}>{head && it.rate !== "" && money(itemAmount(it))}</td>
              </tr>
            );
          })}
        </tbody>
        {showTotals && (
          <tbody data-m="totals">
            <tr>
              <td colSpan={span} rowSpan={taxRows.length + 1} style={cell} />
              <td style={{ ...muted, fontWeight: 500 }}>Total</td>
              <td style={muted}>{money(subtotal)}</td>
            </tr>
            {taxRows.map(([name, value]) => (
              <tr key={name}>
                <td style={{ ...muted, fontWeight: 500 }}>{name}</td>
                <td style={muted}>{money(value)}</td>
              </tr>
            ))}
            <tr style={{ backgroundColor: "#2563eb" }}>
              <td colSpan={span} style={blue}>{rupeesInWords(grand) || "Zero"} rupees only</td>
              <td style={{ ...blue, fontWeight: 700 }}>TOTAL</td>
              <td style={{ ...blue, fontWeight: 700 }}>{money(grand)}</td>
            </tr>
          </tbody>
        )}
      </table>
    </div>
  );
}

// Terms, bank details and signature: always kept together at the bottom of the last page.
const Footer = ({ notes, number }) => (
  <>
    {notes.trim() && (
      <div className="px-[60px] pt-2 mb-1">
        <div className="font-bold text-sm mb-1">NOTES</div>
        <div className="text-xs leading-4 whitespace-pre-wrap break-words">{notes.trim()}</div>
      </div>
    )}
    <div className="px-[60px] pt-2 mb-5">
      <div className="font-bold text-sm mb-1">TERMS &amp; CONDITIONS</div>
      {TERMS.map((t, i) => <div key={t} className="text-xs leading-4">{i + 1}. {t}</div>)}
    </div>
    <div className="flex justify-between items-end">
      <div className="flex-1 pb-4 px-[60px] text-sm">
        <div className="font-bold mb-1">BANK DETAILS</div>
        <div className="font-bold">{BANK.bankName}</div>
        <div><span className="font-semibold">Account Name:</span> {BANK.accountName}</div>
        <div><span className="font-semibold">Account No:</span> {BANK.accountNo}</div>
        <div><span className="font-semibold">IFSC Code:</span> {BANK.ifsc}</div>
        <div><span className="font-semibold">Branch:</span> {BANK.branch}</div>
        <div><span className="font-semibold">Payment Reference:</span> {number}</div>
        <div><span className="font-semibold">Note:</span> Payment Beyond 30 Days Will Attract 18% Interest</div>
      </div>
      <img src="/images/signature.webp" className="w-[280px]" alt="Thank You" />
    </div>
  </>
);

// Character positions where each visual line of a description starts
function lineStarts(cellEl) {
  const node = [...cellEl.childNodes].find((n) => n.nodeType === Node.TEXT_NODE);
  if (!node) return [0];
  const starts = [0];
  const range = document.createRange();
  let lastTop = null;
  for (let k = 0; k < node.length; k++) {
    range.setStart(node, k);
    range.setEnd(node, k + 1);
    const rects = range.getClientRects();
    if (!rects.length) continue;
    const top = rects[rects.length - 1].top;
    if (lastTop !== null && top - lastTop > 5) starts.push(k);
    if (lastTop === null || top > lastTop) lastTop = top;
  }
  return starts;
}

// Fill each A4 page to the bottom before starting the next: services (a long
// description continues on the next page), then totals, then terms + bank details.
function planPages(m) {
  const limit = PAGE_H - 4;
  const pages = [];
  let page, used;
  const newPage = () => {
    used = (pages.length === 0 ? m.firstTop : m.contTop);
    page = { rows: [], totals: false, footer: false };
    pages.push(page);
  };
  newPage();
  used += m.thead;

  m.items.forEach(({ height, starts }, i) => {
    const lines = starts.length;
    const padding = Math.max(0, height - lines * LINE_H);
    let done = 0;
    while (done < lines) {
      let take = Math.min(lines - done, Math.floor((limit - used - padding) / LINE_H));
      if (take < 1 && page.rows.length === 0) take = 1;
      if (take >= 1) {
        page.rows.push({ i, start: starts[done], end: starts[done + take] });
        used += padding + take * LINE_H;
        done += take;
      }
      if (done < lines) {
        newPage();
        used += m.thead;
      }
    }
  });

  if (used + m.totals > limit) {
    newPage();
    used += m.thead;
  }
  page.totals = true;
  used += m.totals;
  if (used + m.footer > limit) newPage();
  page.footer = true;
  return pages;
}

// ── Page: form on the left, live preview on the right ──
const input = "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-blue-500";

function Field({ title, children }) {
  return (
    <label className="block mb-3">
      <span className="block text-xs font-semibold text-gray-700 mb-1">{title}</span>
      {children}
    </label>
  );
}

export function ProformaInvoice() {
  const [f, setF] = useState(initialForm);
  const [downloading, setDownloading] = useState(false);
  const [scale, setScale] = useState(1);
  const [docHeight, setDocHeight] = useState(1122);
  const paneRef = useRef(null);
  const docRef = useRef(null);
  const measureRef = useRef(null);
  const [pages, setPages] = useState([{ rows: [{ i: 0 }], totals: true, footer: true }]);

  // Shrink the A4 preview to fit the pane; the PDF is still captured full size.
  useEffect(() => {
    const fit = () => {
      setScale(Math.min(1, (paneRef.current.clientWidth - 32) / 794));
      setDocHeight(docRef.current.offsetHeight);
    };
    const ro = new ResizeObserver(fit);
    ro.observe(paneRef.current);
    ro.observe(docRef.current);
    return () => ro.disconnect();
  }, []);

  const set = (key) => (e) => setF((p) => ({ ...p, [key]: e.target.value }));
  const setItem = (i, key) => (e) =>
    setF((p) => ({ ...p, items: p.items.map((it, n) => (n === i ? { ...it, [key]: e.target.value } : it)) }));

  // Outside Karnataka (the company's GST state) → IGST; still changeable below.
  const setPlace = (e) => {
    const value = e.target.value;
    const place = value.trim().toLowerCase();
    setF((p) => ({ ...p, placeOfSupply: value, gstType: !place || "karnataka".startsWith(place) ? "intra" : "inter" }));
  };

  const subtotal = round2(f.items.reduce((s, it) => s + itemAmount(it), 0));
  const inter = f.gstType === "inter";
  const cgst = inter ? 0 : round2(subtotal * 0.09);
  const sgst = cgst;
  const igst = inter ? round2(subtotal * 0.18) : 0;
  const totals = { subtotal, cgst, sgst, igst, grand: round2(subtotal + cgst + sgst + igst) };

  // Measure a hidden full copy, then split it into A4 pages.
  useLayoutEffect(() => {
    const measure = () => {
      const root = measureRef.current;
      if (!root) return;
      const h = (name) => root.querySelector(`[data-m="${name}"]`).getBoundingClientRect().height;
      const next = planPages({
        firstTop: h("first"), contTop: h("cont"), thead: h("thead"), totals: h("totals"), footer: h("footer"),
        items: [...root.querySelectorAll('[data-m="item"]')].map((el) => ({
          height: el.getBoundingClientRect().height,
          starts: lineStarts(el.querySelector('[data-m="desc"]')),
        })),
      });
      setPages((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(measureRef.current);
    return () => ro.disconnect();
  }, [f]);

  const download = async () => {
    setDownloading(true);
    try {
      await generatePDF([...docRef.current.querySelectorAll("[data-page]")], invoiceNo(f), { pageWidth: 210 });
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="fixed inset-0 flex flex-col bg-gray-100">
      <div className="flex flex-wrap items-center gap-3 px-4 py-3 bg-slate-800 text-white">
        <button onClick={() => navigate("/admin/receipt")} className="px-3 py-2 rounded-md bg-white/10 text-sm font-semibold">← Back to Receipt</button>
        <span className="mr-auto text-sm font-bold">Proforma Invoice</span>
        <button onClick={download} disabled={downloading} className="px-4 py-2 rounded-md bg-blue-600 text-sm font-semibold disabled:opacity-60">
          {downloading ? "Generating PDF…" : "Download / Save as PDF"}
        </button>
        <button onClick={() => window.confirm("Clear the form?") && setF(initialForm())} className="px-3 py-2 rounded-md bg-slate-600 text-sm font-semibold">Clear form</button>
      </div>

      <div className="flex-1 min-h-0 overflow-auto lg:flex lg:overflow-hidden">
        <div className="bg-white p-4 lg:w-96 lg:shrink-0 lg:overflow-y-auto">
          <div className="grid grid-cols-2 gap-x-3">
            <Field title="Serial No."><input className={input} value={f.serial} onChange={set("serial")} /></Field>
            <Field title="Date"><input type="date" className={input} value={f.date} onChange={set("date")} /></Field>
            <Field title="Valid Until (optional)"><input type="date" className={input} value={f.validUntil} onChange={set("validUntil")} /></Field>
            <Field title="Place of Supply"><input className={input} value={f.placeOfSupply} onChange={setPlace} /></Field>
          </div>

          <Field title="Customer / Company Name"><input className={input} value={f.custName} onChange={set("custName")} /></Field>
          <Field title="Address"><textarea rows={3} className={input} value={f.address} onChange={set("address")} /></Field>
          <Field title="Customer GSTIN (if applicable)"><input className={input} value={f.gstin} onChange={set("gstin")} /></Field>
          <Field title="Contact Person / Details"><input className={input} value={f.contact} onChange={set("contact")} placeholder="Name, email and mobile" /></Field>

          {f.items.map((it, i) => (
            <div key={i} className="border border-gray-200 rounded-lg p-3 mb-3 bg-gray-50">
              <div className="flex justify-between text-xs font-bold text-blue-700 mb-2">
                <span>Service {i + 1}</span>
                {f.items.length > 1 && (
                  <button onClick={() => setF((p) => ({ ...p, items: p.items.filter((_, n) => n !== i) }))} className="text-red-600">Remove</button>
                )}
              </div>
              <Field title="Description"><textarea rows={2} className={input} value={it.desc} onChange={setItem(i, "desc")} /></Field>
              <div className="grid grid-cols-2 gap-x-3">
                <Field title="Qty (optional)"><input type="number" min="0" className={input} value={it.qty} onChange={setItem(i, "qty")} /></Field>
                <Field title="Rate (₹, before GST)"><input type="number" min="0" step="0.01" className={input} value={it.rate} onChange={setItem(i, "rate")} /></Field>
              </div>
            </div>
          ))}
          <button onClick={() => setF((p) => ({ ...p, items: [...p.items, blankItem()] }))} className="w-full mb-3 py-2 rounded-lg border-2 border-dashed border-blue-600 text-blue-700 text-sm font-bold">+ Add Service</button>

          <Field title="Notes (optional)"><textarea rows={3} className={input} value={f.notes} onChange={set("notes")} /></Field>
          <Field title="HSN/SAC Number"><input className={input} value={f.sac} onChange={set("sac")} /></Field>
          <Field title="GST Type">
            <select className={input} value={f.gstType} onChange={set("gstType")}>
              <option value="intra">CGST 9% + SGST 9% (within Karnataka)</option>
              <option value="inter">IGST 18% (other states)</option>
            </select>
          </Field>
        </div>

        <div aria-hidden="true" style={{ position: "fixed", left: 0, top: 0, width: 0, height: 0, overflow: "hidden", visibility: "hidden" }}>
          <div ref={measureRef} style={{ width: 794, color: "#000", fontFamily: "Arial, sans-serif" }}>
            <div data-m="first" style={{ display: "flow-root" }}><Header /><Parties f={f} /></div>
            <div data-m="cont" style={{ display: "flow-root" }}><Header /><ContStrip f={f} /></div>
            <ItemsTable f={f} totals={totals} rows={f.items.map((_, i) => ({ i }))} showTotals />
            <div data-m="footer" style={{ display: "flow-root" }}><Footer notes={f.notes} number={invoiceNo(f)} /></div>
          </div>
        </div>

        <div ref={paneRef} className="flex-1 p-4 lg:overflow-auto">
          <div style={{ width: 794 * scale, height: docHeight * scale, margin: "0 auto", overflow: "hidden" }}>
            <div style={{ transform: `scale(${scale})`, transformOrigin: "top left", width: 794 }}>
              <div ref={docRef}>
                {pages.map((pg, n) => (
                  <div key={n} data-page style={{ ...pageStyle, position: "relative", marginTop: n ? 16 : 0 }}>
                    {pages.length > 1 && (
                      <div style={{ position: "absolute", top: 16, right: 60, fontSize: 11, color: "#6b7280" }}>Page {n + 1} of {pages.length}</div>
                    )}
                    <Header />
                    {n === 0 ? <Parties f={f} /> : <ContStrip f={f} />}
                    {(pg.rows.length > 0 || pg.totals) && <ItemsTable f={f} totals={totals} rows={pg.rows} showTotals={pg.totals} />}
                    {pg.footer && <div style={{ marginTop: "auto" }}><Footer notes={f.notes} number={invoiceNo(f)} /></div>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
