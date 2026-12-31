import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { navigate } from "vike/client/router";
import { generatePDF } from "./utils/pdfGenerator";

const COMPANY = {
  name: "Skyup Digital Solutions LLP",
  address: "Parinidhi #23, E Block,\n14A Main Road, 2nd Floor,\nSahakaranagar,\nBangalore - 560092",
  gstin: "29AFUFS6710E1ZJ",
  pan: "AFUFS6710E",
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

const blankItem = () => ({ desc: "", qty: "1", rate: "" });
const itemAmount = (it) => round2((parseFloat(it.qty) || 0) * (parseFloat(it.rate) || 0));
const initialForm = () => ({
  serial: "001", date: todayISO(), validUntil: "", placeOfSupply: "Karnataka",
  custName: "", address: "", gstin: "", contact: "", sac: "",
  gstType: "intra",
  items: [blankItem()],
});

// ── The document itself: same design as the regular invoice (ReceiptTemplate) ──
const BORDER = "1px solid #2b2b2b";
const BORDER_BLUE = "1px solid #1e40af";
const PAGE_H = 1122; // A4 height at 794px width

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
  <div className="flex justify-between items-center mb-6 pt-12 pb-3 px-[60px]">
    <h1 className="text-4xl font-extrabold text-black">PROFORMA INVOICE</h1>
    <img src="/images/rbd-logo.webp" className="h-16" alt="Logo" />
  </div>
);

const Meta = ({ name, value }) => (
  <div className="text-sm mb-2"><span className="font-semibold">{name}:</span> {value}</div>
);

function Body({ f, totals }) {
  const { subtotal, cgst, sgst, igst, grand } = totals;
  const taxRows = f.gstType === "inter" ? [["IGST @ 18%", igst]] : [["CGST @ 9%", cgst], ["SGST @ 9%", sgst]];

  return (
    <>
      <div className="flex justify-between gap-6 mb-6 px-[60px]">
        <div>
          <div className="font-bold text-sm mb-2">FROM:</div>
          <div className="font-bold text-sm">{COMPANY.name}</div>
          <div className="text-sm whitespace-pre-line">{COMPANY.address}</div>
          <div className="text-sm"><span className="font-bold">Email:</span> {COMPANY.email}</div>
          <div className="text-sm"><span className="font-bold">Phone:</span> {COMPANY.phone}</div>
        </div>
        <div className="text-right text-sm">
          <div><span className="font-bold">GST No:</span> {COMPANY.gstin}</div>
          <div><span className="font-bold">PAN:</span> {COMPANY.pan}</div>
        </div>
      </div>

      <div className="flex justify-between gap-6 mb-8 px-[60px]">
        <div className="flex-1 min-w-0 break-words">
          <div className="font-bold text-sm mb-2">TO:</div>
          <div className="font-bold text-sm">{f.custName}</div>
          <div className="text-sm whitespace-pre-line">{f.address}</div>
          {f.contact && <div className="text-sm"><span className="font-bold">Contact:</span> {f.contact}</div>}
          <div className="text-sm mt-2"><span className="font-bold">GST No:</span> {f.gstin || "URD"}</div>
        </div>
        <div className="text-right min-w-[280px]">
          <Meta name="Proforma Invoice No" value={`SKYUP/PI/${financialYear(f.date)}/${f.serial}`} />
          <Meta name="HSN/SAC Number" value={f.sac} />
          <Meta name="Date" value={showDate(f.date)} />
          {f.validUntil && <Meta name="Valid Until" value={showDate(f.validUntil)} />}
          <Meta name="Place of Supply" value={f.placeOfSupply} />
        </div>
      </div>

      <div className="px-[60px]">
        <table style={{ width: "100%", tableLayout: "fixed", borderCollapse: "collapse", textAlign: "center" }}>
          <thead>
            <tr style={{ backgroundColor: "#fed7aa" }}>
              {[["SL.No.", "8%"], ["Description", "40%"], ["Tax Rate", "12%"], ["Qty", "10%"], ["Rate", "15%"], ["Amount", "15%"]].map(([name, width]) => (
                <th key={name} style={{ border: BORDER, padding: "8px 6px", width }}>{name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {f.items.map((it, i) => (
              <tr key={i}>
                <td style={cell}>{i + 1}</td>
                <td style={{ ...cell, textAlign: "left", whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{it.desc}</td>
                <td style={cell}>18%</td>
                <td style={cell}>{it.qty || 0}</td>
                <td style={cell}>{money(parseFloat(it.rate) || 0)}</td>
                <td style={{ ...cell, fontWeight: 700 }}>{money(itemAmount(it))}</td>
              </tr>
            ))}
            <tr>
              <td colSpan={4} style={cell} />
              <td style={{ ...muted, fontWeight: 500 }}>Total</td>
              <td style={muted}>{money(subtotal)}</td>
            </tr>
            {taxRows.map(([name, value]) => (
              <tr key={name}>
                <td colSpan={4} style={cell} />
                <td style={{ ...muted, fontWeight: 500 }}>{name}</td>
                <td style={muted}>{money(value)}</td>
              </tr>
            ))}
            <tr style={{ backgroundColor: "#2563eb" }}>
              <td colSpan={4} style={blue}>{rupeesInWords(grand) || "Zero"} rupees only</td>
              <td style={{ ...blue, fontWeight: 700 }}>TOTAL</td>
              <td style={{ ...blue, fontWeight: 700 }}>{money(grand)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </>
  );
}

// Terms, bank details and signature: always kept together at the bottom of a page.
const Footer = () => (
  <>
    <div className="px-[60px] pt-4 mb-4">
      <div className="font-bold text-sm mb-1">TERMS &amp; CONDITIONS</div>
      {TERMS.map((t, i) => <div key={t} className="text-xs leading-5">{i + 1}. {t}</div>)}
    </div>
    <div className="flex justify-between">
      <div className="flex-1 py-2 px-[60px] text-sm">
        <div className="font-bold mb-1">BANK DETAILS</div>
        <div className="font-bold">{BANK.bankName}</div>
        <div><span className="font-semibold">Account Name:</span> {BANK.accountName}</div>
        <div><span className="font-semibold">Account No:</span> {BANK.accountNo}</div>
        <div><span className="font-semibold">IFSC Code:</span> {BANK.ifsc}</div>
        <div><span className="font-semibold">Branch:</span> {BANK.branch}</div>
      </div>
      <div className="pt-6">
        <img src="/images/signature.webp" className="w-[325px]" alt="Thank You" />
      </div>
    </div>
  </>
);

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
  const page1Ref = useRef(null);
  const page2Ref = useRef(null);
  const bodyRef = useRef(null);
  const footerRef = useRef(null);
  const [twoPages, setTwoPages] = useState(false);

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

  // If everything doesn't fit on one A4 page, terms and bank details move to page 2.
  useLayoutEffect(() => {
    const check = () => {
      if (bodyRef.current && footerRef.current) {
        setTwoPages(bodyRef.current.offsetHeight + footerRef.current.offsetHeight > PAGE_H);
      }
    };
    check();
    const ro = new ResizeObserver(check);
    ro.observe(bodyRef.current);
    ro.observe(footerRef.current);
    return () => ro.disconnect();
  }, [twoPages]);

  const download = async () => {
    setDownloading(true);
    try {
      await generatePDF([page1Ref.current, page2Ref.current], `SKYUP/PI/${financialYear(f.date)}/${f.serial}`, { pageWidth: 210 });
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
            <Field title="Valid Until"><input type="date" className={input} value={f.validUntil} onChange={set("validUntil")} /></Field>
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
                <Field title="Qty"><input type="number" min="0" className={input} value={it.qty} onChange={setItem(i, "qty")} /></Field>
                <Field title="Rate (₹, before GST)"><input type="number" min="0" step="0.01" className={input} value={it.rate} onChange={setItem(i, "rate")} /></Field>
              </div>
            </div>
          ))}
          <button onClick={() => setF((p) => ({ ...p, items: [...p.items, blankItem()] }))} className="w-full mb-3 py-2 rounded-lg border-2 border-dashed border-blue-600 text-blue-700 text-sm font-bold">+ Add Service</button>

          <Field title="HSN/SAC Number"><input className={input} value={f.sac} onChange={set("sac")} /></Field>
          <Field title="GST Type">
            <select className={input} value={f.gstType} onChange={set("gstType")}>
              <option value="intra">CGST 9% + SGST 9% (within Karnataka)</option>
              <option value="inter">IGST 18% (other states)</option>
            </select>
          </Field>
        </div>

        <div ref={paneRef} className="flex-1 p-4 lg:overflow-auto">
          <div style={{ width: 794 * scale, height: docHeight * scale, margin: "0 auto", overflow: "hidden" }}>
            <div style={{ transform: `scale(${scale})`, transformOrigin: "top left", width: 794 }}>
              <div ref={docRef}>
                <div ref={page1Ref} style={pageStyle}>
                  <div ref={bodyRef} style={{ display: "flow-root" }}><Header /><Body f={f} totals={totals} /></div>
                  {!twoPages && (
                    <div ref={footerRef} style={{ marginTop: "auto" }}><Footer /></div>
                  )}
                </div>
                {twoPages && (
                  <div ref={page2Ref} style={{ ...pageStyle, marginTop: 16 }}>
                    <Header />
                    <div ref={footerRef} style={{ marginTop: "auto" }}><Footer /></div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
