import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import QRCode from 'qrcode';
import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  Copy,
  Download,
  FilePlus2,
  FolderOpen,
  ImagePlus,
  PenLine,
  Plus,
  Printer,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  Button,
  Checkbox,
  ColorInput,
  Field,
  IconButton,
  Input,
  PanelSection,
  SegmentedControl,
  Select,
  Textarea,
  ToolActions,
  ToolLayout,
  downloadBlob,
  toast,
  useToolStatus,
} from '../shared/kit';


export type DocKind = 'invoice' | 'receipt' | 'quote' | 'bill' | 'expense' | 'packing' | 'purchase' | 'proforma' | 'credit';

type Preset = {
  title: string;
  numberLabel: string;
  dueLabel: string | null;
  buyerLabel: string;
  sellerLabel: string;
  prices: boolean;
  payable: boolean;
};

type Party = { name: string; details: string; taxId: string };
type Tax = { id: string; label: string; rate: number };
type Item = { id: string; description: string; qty: number; price: number; unit?: string; discount?: number; taxRate?: number | null; date?: string };
type CustomField = { id: string; label: string; value: string };

type Doc = {
  kind: DocKind;
  number: string;
  date: string;
  due: string;
  currency: string;
  locale: string;
  seller: Party;
  buyer: Party;
  items: Item[];
  taxRate: number;
  taxLabel: string;
  taxes: Tax[];
  taxInclusive: boolean;
  discount: number;
  discountType: 'percent' | 'amount';
  shipping: number;
  amountPaid: number;
  paymentMethod: string;
  paymentTerms: string;
  reference: string;
  customFields: CustomField[];
  paymentDetails: string;
  paymentQr: 'none' | 'upi' | 'link';
  upiId: string;
  paymentLink: string;
  notes: string;
  terms: string;
  qtyLabel: string;
  paper: 'letter' | 'a4';
  template: 'classic' | 'modern' | 'minimal';
  accent: string;
  logo: string;
  signature: string;
  signatureName: string;
  status: 'none' | 'paid' | 'unpaid' | 'partial' | 'overdue';
  showWords: boolean;
  lineOptions: boolean;
};


const PRESETS: Record<DocKind, Preset> = {
  invoice: { title: 'Invoice', numberLabel: 'Invoice no.', dueLabel: 'Due date', buyerLabel: 'Bill to', sellerLabel: 'From', prices: true, payable: true },
  receipt: { title: 'Receipt', numberLabel: 'Receipt no.', dueLabel: null, buyerLabel: 'Received from', sellerLabel: 'Issued by', prices: true, payable: false },
  quote: { title: 'Quote', numberLabel: 'Quote no.', dueLabel: 'Valid until', buyerLabel: 'Prepared for', sellerLabel: 'From', prices: true, payable: false },
  bill: { title: 'Bill', numberLabel: 'Bill no.', dueLabel: null, buyerLabel: 'Customer', sellerLabel: 'From', prices: true, payable: true },
  expense: { title: 'Expense report', numberLabel: 'Report no.', dueLabel: null, buyerLabel: 'Submitted to', sellerLabel: 'Employee', prices: true, payable: false },
  packing: { title: 'Packing slip', numberLabel: 'Order no.', dueLabel: null, buyerLabel: 'Ship to', sellerLabel: 'From', prices: false, payable: false },
  purchase: { title: 'Purchase order', numberLabel: 'PO no.', dueLabel: 'Deliver by', buyerLabel: 'Vendor', sellerLabel: 'Ordered by', prices: true, payable: false },
  proforma: { title: 'Proforma invoice', numberLabel: 'Proforma no.', dueLabel: 'Valid until', buyerLabel: 'Bill to', sellerLabel: 'From', prices: true, payable: true },
  credit: { title: 'Credit note', numberLabel: 'Credit note no.', dueLabel: null, buyerLabel: 'Credit to', sellerLabel: 'From', prices: true, payable: false },
};

const STATUS_LABEL = { paid: 'Paid', unpaid: 'Unpaid', partial: 'Partially paid', overdue: 'Overdue' } as const;

const POPULAR_CURRENCIES = [
  'USD', 'EUR', 'GBP', 'INR', 'JPY', 'CNY', 'CAD', 'AUD', 'CHF', 'SGD', 'AED', 'SAR', 'BRL', 'MXN', 'ZAR', 'NGN',
  'KRW', 'IDR', 'PHP', 'PKR', 'BDT', 'TRY', 'RUB', 'SEK', 'NZD', 'HKD',
];

const LOCALES: Array<[string, string]> = [
  ['en-US', '1,234.56 · Dec 8, 2026 (US)'],
  ['en-GB', '1,234.56 · 8 Dec 2026 (UK)'],
  ['en-IN', '1,23,456.78 · 8 Dec 2026 (India)'],
  ['de-DE', '1.234,56 · 08.12.2026 (Germany)'],
  ['fr-FR', '1 234,56 · 8 déc. 2026 (France)'],
  ['es-ES', '1234,56 · 8 dic 2026 (Spain)'],
  ['pt-BR', '1.234,56 · 8 de dez. de 2026 (Brazil)'],
  ['it-IT', '1.234,56 · 8 dic 2026 (Italy)'],
  ['nl-NL', '1.234,56 · 8 dec 2026 (Netherlands)'],
  ['de-CH', '1’234.56 · 08.12.2026 (Switzerland)'],
  ['ja-JP', '1,234.56 · 2026/12/08 (Japan)'],
  ['zh-CN', '1,234.56 · 2026年12月8日 (China)'],
  ['ar-AE', '1,234.56 · 08/12/2026 (UAE)'],
];

const PAYMENT_TERMS: Array<[string, string]> = [
  ['', 'Custom date'],
  ['0', 'Due on receipt'],
  ['7', 'Net 7'],
  ['14', 'Net 14'],
  ['15', 'Net 15'],
  ['30', 'Net 30'],
  ['45', 'Net 45'],
  ['60', 'Net 60'],
  ['90', 'Net 90'],
];

const TAX_PRESETS: Array<{ label: string; taxes: Array<{ label: string; rate: number }> }> = [
  { label: 'No tax', taxes: [] },
  { label: 'GST 18% (CGST + SGST)', taxes: [{ label: 'CGST', rate: 9 }, { label: 'SGST', rate: 9 }] },
  { label: 'IGST 18%', taxes: [{ label: 'IGST', rate: 18 }] },
  { label: 'VAT 20%', taxes: [{ label: 'VAT', rate: 20 }] },
  { label: 'Sales tax 8.5%', taxes: [{ label: 'Sales tax', rate: 8.5 }] },
];


const roundMoney = (x: number, digits = 2) => {
  const f = 10 ** digits;
  return Math.round(Number((x * f).toPrecision(12))) / f;
};

const currencyDigits = (currency: string) => {
  try {
    return new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    return 2;
  }
};

function money(value: number, currency: string, locale: string, display: 'symbol' | 'code' | 'name' = 'symbol') {
  try {
    return new Intl.NumberFormat(locale || undefined, { style: 'currency', currency, currencyDisplay: display }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}

function formatDate(value: string, locale: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return value;
  try {
    return new Intl.DateTimeFormat(locale || undefined, { dateStyle: 'medium', timeZone: 'UTC' }).format(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  } catch {
    return value;
  }
}

function addDays(value: string, days: number) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + days)).toISOString().slice(0, 10) : value;
}

const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

function threeWords(n: number): string {
  if (n < 20) return ONES[n];
  if (n < 100) return `${TENS[Math.floor(n / 10)]}${n % 10 ? `-${ONES[n % 10]}` : ''}`;
  return `${ONES[Math.floor(n / 100)]} hundred${n % 100 ? ` ${threeWords(n % 100)}` : ''}`;
}

function integerToWords(n: bigint): string {
  if (n === 0n) return 'zero';
  const scales = ['', ' thousand', ' million', ' billion', ' trillion'];
  const parts: string[] = [];
  let rest = n;
  let i = 0;
  while (rest > 0n) {
    const chunk = Number(rest % 1000n);
    if (chunk) parts.unshift(`${threeWords(chunk)}${scales[i] ?? ''}`);
    rest /= 1000n;
    i++;
  }
  return parts.join(' ');
}

function inrWords(n: bigint): string {
  if (n < 1000n) return integerToWords(n);
  const crore = n / 10000000n;
  const lakh = (n / 100000n) % 100n;
  const thousand = (n / 1000n) % 100n;
  const rest = n % 1000n;
  return [
    crore ? `${inrWords(crore)} crore` : '',
    lakh ? `${integerToWords(lakh)} lakh` : '',
    thousand ? `${integerToWords(thousand)} thousand` : '',
    rest ? integerToWords(rest) : '',
  ]
    .filter(Boolean)
    .join(' ');
}

function amountInWords(value: number, currency: string) {
  const digits = currencyDigits(currency);
  const abs = Math.abs(roundMoney(value, digits));
  const whole = Math.floor(abs + 1e-9);
  const fraction = Math.round((abs - whole) * 10 ** digits);
  const words = currency === 'INR' ? inrWords(BigInt(whole)) : integerToWords(BigInt(whole));
  let name = currency;
  try {
    name = new Intl.NumberFormat('en', { style: 'currency', currency, currencyDisplay: 'name' }).formatToParts(whole).find((p) => p.type === 'currency')?.value ?? currency;
  } catch {
  }
  const text = `${value < 0 ? 'minus ' : ''}${words} ${name}${fraction ? ` and ${fraction}/${10 ** digits}` : ''} only`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}


function lineAmount(item: Item, lineOptions: boolean) {
  const base = (Number(item.qty) || 0) * (Number(item.price) || 0);
  return lineOptions && item.discount ? base * (1 - Math.min(100, Math.max(0, item.discount)) / 100) : base;
}

function computeTotals(doc: Doc) {
  const digits = doc.currency ? currencyDigits(doc.currency) : 2;
  const taxes = (doc.taxes ?? (doc.taxRate ? [{ id: 't', label: doc.taxLabel || 'Tax', rate: doc.taxRate }] : [])).filter((t) => Number(t.rate));
  const lines = doc.items.map((item) => lineAmount(item, doc.lineOptions));
  const subtotalRaw = lines.reduce((a, b) => a + b, 0);
  const rawDiscount = doc.discountType === 'percent' ? (subtotalRaw * (doc.discount || 0)) / 100 : doc.discount || 0;
  const discount = Math.min(subtotalRaw, Math.max(0, rawDiscount));
  const share = subtotalRaw > 0 ? discount / subtotalRaw : 0;
  const taxMap = new Map<string, { label: string; rate: number; amount: number }>();
  doc.items.forEach((item, i) => {
    const net = lines[i] * (1 - share);
    const applied =
      doc.lineOptions && item.taxRate != null && item.taxRate !== undefined && !Number.isNaN(Number(item.taxRate))
        ? [{ label: doc.taxLabel && taxes.length === 1 ? taxes[0].label : 'Tax', rate: Number(item.taxRate) }]
        : taxes.map((t) => ({ label: t.label || 'Tax', rate: Number(t.rate) }));
    const rateSum = applied.reduce((a, t) => a + t.rate, 0);
    const taxable = doc.taxInclusive ? net / (1 + rateSum / 100) : net;
    applied.forEach((t) => {
      if (!t.rate) return;
      const key = `${t.label}|${t.rate}`;
      const entry = taxMap.get(key) ?? { label: t.label, rate: t.rate, amount: 0 };
      entry.amount += (taxable * t.rate) / 100;
      taxMap.set(key, entry);
    });
  });
  const taxRows = [...taxMap.values()].map((t) => ({ ...t, amount: roundMoney(t.amount, digits) }));
  const tax = roundMoney(taxRows.reduce((a, t) => a + t.amount, 0), digits);
  const shipping = roundMoney(doc.shipping || 0, digits);
  const total = roundMoney(subtotalRaw - discount + (doc.taxInclusive ? 0 : tax) + shipping, digits);
  const paid = roundMoney(Math.max(0, doc.amountPaid || 0), digits);
  return {
    subtotal: roundMoney(subtotalRaw, digits),
    discount: roundMoney(discount, digits),
    tax,
    shipping,
    total,
    quantity: doc.items.reduce((a, t) => a + (Number(t.qty) || 0), 0),
    taxes: taxRows,
    paid,
    balance: roundMoney(total - paid, digits),
  };
}


const today = () => new Date().toISOString().slice(0, 10);
const uid = () => crypto.randomUUID();
const makeItem = (description = '', qty = 1, price = 0): Item => ({ id: uid(), description, qty, price });
const NUMBER_PREFIX: Record<DocKind, string> = { invoice: 'INV', receipt: 'RCT', quote: 'QT', bill: 'BILL', expense: 'EXP', packing: 'ORD', purchase: 'PO', proforma: 'PRO', credit: 'CN' };

function defaults(kind: DocKind, hourly = false): Doc {
  const date = today();
  const rate = kind !== 'expense' && kind !== 'packing' ? 8.5 : 0;
  return {
    kind,
    number: `${NUMBER_PREFIX[kind]}-${new Date().getFullYear()}-001`,
    date,
    due: addDays(date, kind === 'quote' ? 30 : 14),
    currency: 'USD',
    locale: 'en-US',
    seller: { name: 'Your Studio LLC', details: '123 Market Street\nSan Francisco, CA 94103\nhello@yourstudio.com', taxId: '' },
    buyer: { name: 'Client Company Inc.', details: '500 Oak Avenue\nAustin, TX 78701', taxId: '' },
    items:
      kind === 'expense'
        ? [
            { ...makeItem('Flight to client site', 1, 420), date },
            { ...makeItem('Hotel: 2 nights', 2, 165), date },
            { ...makeItem('Meals', 1, 86.4), date },
          ]
        : hourly
          ? [{ ...makeItem('Design consulting', 12.5, 120), unit: 'hrs' }, { ...makeItem('Development', 20, 140), unit: 'hrs' }]
          : [makeItem('Website design', 1, 2400), makeItem('Logo & brand assets', 1, 900), makeItem('Hosting (12 months)', 12, 15)],
    taxRate: rate,
    taxLabel: 'Tax',
    taxes: rate ? [{ id: uid(), label: 'Tax', rate }] : [],
    taxInclusive: false,
    discount: 0,
    discountType: 'percent',
    shipping: 0,
    amountPaid: 0,
    paymentMethod: kind === 'receipt' ? 'Card' : '',
    paymentTerms: kind === 'quote' || kind === 'proforma' ? '30' : kind === 'invoice' ? '14' : '',
    reference: '',
    customFields: [],
    paymentDetails:
      kind === 'invoice' || kind === 'proforma' ? 'Bank transfer: Example Bank\nIBAN XX00 0000 0000 0000 · SWIFT EXAMXX00' : '',
    paymentQr: 'none',
    upiId: '',
    paymentLink: '',
    notes:
      kind === 'quote' || kind === 'proforma'
        ? 'Prices are valid until the date above.'
        : kind === 'receipt'
          ? 'Thank you for your payment.'
          : kind === 'purchase'
            ? 'Please confirm this order and the delivery date.'
            : kind === 'credit'
              ? 'This credit will be applied to your next invoice or refunded on request.'
              : 'Thank you for your business!',
    terms: kind === 'invoice' ? 'Payment due within 14 days of the invoice date.' : '',
    qtyLabel: hourly ? 'Hours' : 'Qty',
    paper: 'letter',
    template: 'classic',
    accent: '#ffd84d',
    logo: '',
    signature: '',
    signatureName: '',
    status: 'none',
    showWords: false,
    lineOptions: hourly,
  };
}

function normalizeDoc(raw: Partial<Doc>, kind: DocKind, hourly = false): Doc {
  const base = defaults(kind, hourly);
  const next: Doc = { ...base, ...raw, kind, seller: { ...base.seller, ...raw.seller }, buyer: { ...base.buyer, ...raw.buyer } };
  if (!Array.isArray(raw.taxes)) next.taxes = raw.taxRate ? [{ id: uid(), label: raw.taxLabel || 'Tax', rate: Number(raw.taxRate) || 0 }] : base.taxes;
  if (!Array.isArray(next.items)) next.items = base.items;
  next.items = next.items.map((item) => ({ ...item, id: item.id || uid() }));
  if (!Array.isArray(next.customFields)) next.customFields = [];
  if (raw.terms !== undefined && raw.paymentDetails === undefined) next.paymentDetails = '';
  if (/^#[0-9a-f]{6}$/i.test(next.accent)) next.accent = next.accent.toLowerCase();
  return next;
}

function nextNumber(value: string) {
  const m = /^(.*?)(\d+)(\D*)$/.exec(value);
  if (!m) return value ? `${value}-2` : '1';
  return `${m[1]}${String(Number(m[2]) + 1).padStart(m[2].length, '0')}${m[3]}`;
}

function duplicateBase(doc: Doc, kind: DocKind, hourly: boolean): Doc {
  const base = defaults(kind, hourly);
  const date = today();
  return {
    ...base,
    number: nextNumber(doc.number),
    date,
    due: doc.paymentTerms ? addDays(date, Number(doc.paymentTerms)) : base.due,
    currency: doc.currency,
    locale: doc.locale,
    seller: doc.seller,
    buyer: { name: '', details: '', taxId: '' },
    items: [makeItem('', 1, 0)],
    taxes: doc.taxes.map((t) => ({ ...t, id: uid() })),
    taxInclusive: doc.taxInclusive,
    paymentTerms: doc.paymentTerms,
    paymentDetails: doc.paymentDetails,
    paymentQr: doc.paymentQr,
    upiId: doc.upiId,
    paymentLink: doc.paymentLink,
    notes: doc.notes,
    terms: doc.terms,
    qtyLabel: doc.qtyLabel,
    paper: doc.paper,
    template: doc.template,
    accent: doc.accent,
    logo: doc.logo,
    signature: doc.signature,
    signatureName: doc.signatureName,
    showWords: doc.showWords,
    lineOptions: doc.lineOptions,
    customFields: doc.customFields.map((f) => ({ ...f, id: uid(), value: '' })),
  };
}


const esc = (value: string) =>
  String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const safeImage = (value: string) => (/^data:image\/(png|jpe?g|webp|gif);base64,[a-z0-9+/=]+$/i.test(value) ? value : '');

function totalsLabel(doc: Doc) {
  return doc.kind === 'receipt' ? 'Amount paid' : doc.kind === 'expense' ? 'Total to reimburse' : doc.kind === 'credit' ? 'Total credit' : 'Total';
}

function accentColor(accent: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(accent.trim());
  const n = m ? parseInt(m[1], 16) : 0xffd84d;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as const;
}

function readable(accent: string) {
  const [r, g, b] = accentColor(accent).map((v) => v / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.55 ? '#111111' : '#ffffff';
}

function theme(doc: Doc) {
  const accent = /^#[0-9a-f]{6}$/i.test(doc.accent) ? doc.accent : '#FFD84D';
  if (doc.template === 'modern') return { headBg: accent, headFg: readable(accent), totalBg: accent, totalFg: readable(accent), rule: accent, band: accent };
  if (doc.template === 'minimal') return { headBg: '#ffffff', headFg: '#111111', totalBg: '#ffffff', totalFg: '#111111', rule: '#111111', band: null };
  return { headBg: '#111111', headFg: '#ffffff', totalBg: accent, totalFg: readable(accent), rule: '#111111', band: null };
}

function paymentUrl(doc: Doc, total: number) {
  if (doc.paymentQr === 'upi' && doc.upiId.trim()) {
    const params = new URLSearchParams({ pa: doc.upiId.trim(), pn: doc.seller.name || 'Payee', cu: 'INR', tn: `${PRESETS[doc.kind].title} ${doc.number}`.slice(0, 50) });
    if (doc.currency === 'INR' && total > 0) params.set('am', total.toFixed(2));
    return `upi://pay?${params.toString()}`;
  }
  if (doc.paymentQr === 'link' && /^https?:\/\/\S+$/i.test(doc.paymentLink.trim())) return doc.paymentLink.trim();
  return null;
}

function buildHtml(doc: Doc, qrSvg: string) {
  const preset = PRESETS[doc.kind];
  const totals = computeTotals(doc);
  const look = theme(doc);
  const cash = (v: number) => esc(money(v, doc.currency, doc.locale));
  const date = (v: string) => esc(formatDate(v, doc.locale));
  const text = (v: string) => esc(v).replace(/\n/g, '<br>');
  const priced = doc.lineOptions && preset.prices;
  const rows = doc.items
    .map(
      (item) =>
        `<tr>${doc.kind === 'expense' ? `<td>${date(item.date ?? '')}</td>` : ''}<td>${text(item.description)}</td><td class="n">${esc(String(item.qty))}${
          priced && item.unit ? ` ${esc(item.unit)}` : ''
        }</td>${
          priced ? `<td class="n m">${[item.discount ? `−${item.discount}%` : '', item.taxRate != null ? `${item.taxRate}%` : ''].filter(Boolean).join(' · ') || '–'}</td>` : ''
        }${
          preset.prices
            ? `<td class="n">${cash(
                Number(item.price) || 0,
              )}</td><td class="n b">${cash(roundMoney(lineAmount(item, doc.lineOptions), currencyDigits(doc.currency)))}</td>`
            : ''
        }</tr>`,
    )
    .join('');
  const totalRows = preset.prices
    ? [
        `<tr><td>${doc.taxInclusive ? 'Subtotal (incl. tax)' : 'Subtotal'}</td><td class="n">${cash(totals.subtotal)}</td></tr>`,
        totals.discount ? `<tr><td>Discount${doc.discountType === 'percent' ? ` (${esc(String(doc.discount))}%)` : ''}</td><td class="n">−${cash(totals.discount)}</td></tr>` : '',
        ...totals.taxes.map((t) => `<tr><td>${esc(t.label)} (${t.rate}%)${doc.taxInclusive ? ' incl.' : ''}</td><td class="n">${cash(t.amount)}</td></tr>`),
        totals.shipping ? `<tr><td>Shipping</td><td class="n">${cash(totals.shipping)}</td></tr>` : '',
        `<tr class="grand"><td>${totalsLabel(doc)}</td><td class="n">${cash(totals.total)}</td></tr>`,
        preset.payable && totals.paid
          ? `<tr><td>Amount paid</td><td class="n">−${cash(totals.paid)}</td></tr><tr class="due"><td>Balance due</td><td class="n">${cash(totals.balance)}</td></tr>`
          : '',
      ].join('')
    : '';
  const words = preset.prices && doc.showWords
    ? `<p class="words">${preset.payable && totals.paid ? 'Balance due' : 'Total'} in words: ${esc(amountInWords(preset.payable && totals.paid ? totals.balance : totals.total, doc.currency))}</p>`
    : '';
  const totalsHtml = preset.prices ? `<table class="tot">${totalRows}</table>${words}` : `<p class="b" style="text-align:right">Total items: ${totals.quantity}</p>`;
  const qrBlock = preset.prices && qrSvg ? `<div class="qr">${qrSvg}<div>${doc.paymentQr === 'upi' ? 'Scan to pay (UPI)' : 'Scan to pay'}</div></div>` : '';
  const payment = preset.prices && (doc.paymentDetails.trim() || qrBlock) ? `<div class="notes pay"><div><div class="lbl">Payment details</div>${text(doc.paymentDetails)}</div>${qrBlock}</div>` : '';
  const logo = safeImage(doc.logo);
  const signature = safeImage(doc.signature);
  const sig = signature || doc.signatureName.trim()
    ? `<div class="sig">${signature ? `<img src="${signature}" alt="">` : `<div class="typed">${esc(doc.signatureName)}</div>`}<div class="sl">${esc(
        doc.signatureName.trim() || 'Authorized signature',
      )}</div></div>`
    : '';
  const stamp = doc.status !== 'none' ? `<div class="stamp ${doc.status}">${STATUS_LABEL[doc.status]}</div>` : '';
  const meta = [
    [preset.numberLabel, esc(doc.number)],
    ['Date', date(doc.date)],
    ...(preset.dueLabel && doc.due ? [[preset.dueLabel, doc.paymentTerms === '0' && preset.payable ? 'On receipt' : date(doc.due)]] : []),
    ...(doc.reference ? [['Reference', esc(doc.reference)]] : []),
    ...(doc.kind === 'receipt' && doc.paymentMethod ? [['Paid by', esc(doc.paymentMethod)]] : []),
    ...doc.customFields.filter((f) => f.label.trim() && f.value.trim()).map((f) => [esc(f.label), esc(f.value)] as [string, string]),
  ]
    .map(([label, value]) => `<div><span class="lbl">${label}</span> ${value}</div>`)
    .join('');
  const party = (p: Party) => `<b>${esc(p.name)}</b><br>${text(p.details)}${p.taxId ? `<br><span class="tid">Tax ID: ${esc(p.taxId)}</span>` : ''}`;
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(preset.title)} ${esc(doc.number)}</title><style>
@page{size:${doc.paper === 'a4' ? 'A4' : 'letter'};margin:16mm}body{font:13px/1.45 Inter,Helvetica,Arial,sans-serif;color:#111;margin:0;position:relative}
${look.band ? `.band{height:8px;background:${look.band};margin:-32px -32px 24px}` : '.band{display:none}'}
h1{font-size:${logo ? 22 : 34}px;letter-spacing:-.03em;margin:0;text-transform:uppercase}.logo{max-height:64px;max-width:200px;display:block;margin-bottom:10px}
.hd{display:flex;justify-content:space-between;gap:24px;border-bottom:3px solid ${look.rule};padding-bottom:14px}.seller{text-align:right;color:#555}.seller b{color:#111}
.tid{color:#555;font-size:12px}.meta{display:flex;justify-content:space-between;gap:24px;margin:22px 0}.lbl{font-size:10px;font-weight:700;letter-spacing:.08em;color:#666;text-transform:uppercase}
table{width:100%;border-collapse:collapse}th{background:${look.headBg};color:${look.headFg};text-align:left;font-size:10px;letter-spacing:.06em;text-transform:uppercase;padding:7px${
    doc.template === 'minimal' ? ';border-top:2px solid #111;border-bottom:2px solid #111' : ''
  }}
td{padding:8px 7px;border-bottom:1px solid #ddd;vertical-align:top}.n{text-align:right;white-space:nowrap}.m{color:#666;font-size:12px}.b{font-weight:700}
.tot{width:320px;margin:16px 0 0 auto}.tot td{border:0;padding:4px 7px}.grand td{background:${look.totalBg};color:${look.totalFg};border:2px solid #111;font-weight:800;font-size:15px}
.due td{border:2px solid #111;font-weight:800;font-size:15px}.words{text-align:right;font-style:italic;color:#555;margin:8px 0 0}.notes{margin-top:26px}
.pay{display:flex;justify-content:space-between;gap:24px;align-items:flex-start}.qr{text-align:center;font-size:11px;color:#555}.qr svg{display:block;width:110px;height:110px}
.sig{margin:32px 0 0 auto;width:220px;text-align:center}.sig img{max-height:60px;max-width:200px}.sig .typed{font:italic 24px Georgia,serif}
.sl{border-top:1px solid #111;margin-top:4px;padding-top:4px;font-size:11px;color:#555}
.stamp{position:absolute;top:190px;right:60px;transform:rotate(-18deg);border:4px solid;border-radius:8px;padding:6px 16px;font:800 34px/1 Inter,Helvetica,Arial,sans-serif;letter-spacing:.06em;text-transform:uppercase;opacity:.35}
.stamp.paid{color:#178a45}.stamp.partial{color:#cc7f0d}.stamp.unpaid,.stamp.overdue{color:#cc2121}
@media screen{body{padding:32px}}</style></head><body><div class="band"></div>${stamp}
<div class="hd"><div>${logo ? `<img class="logo" src="${logo}" alt="">` : ''}<h1>${esc(preset.title)}</h1></div><div class="seller">${party(doc.seller)}</div></div>
<div class="meta"><div><div class="lbl">${esc(preset.buyerLabel)}</div>${party(doc.buyer)}</div><div style="text-align:right">${meta}</div></div>
<table><thead><tr>${doc.kind === 'expense' ? '<th>Date</th>' : ''}<th>Description</th><th class="n">${esc(doc.qtyLabel)}</th>${
    priced ? '<th class="n">Disc · Tax</th>' : ''
  }${preset.prices ? '<th class="n">Price</th><th class="n">Amount</th>' : ''}</tr></thead><tbody>${rows}</tbody></table>
${totalsHtml}${payment}${doc.notes ? `<div class="notes"><div class="lbl">Notes</div>${text(doc.notes)}</div>` : ''}${
    doc.terms ? `<div class="notes"><div class="lbl">Terms</div>${text(doc.terms)}</div>` : ''
  }${sig}</body></html>`;
}


async function makePdf(doc: Doc) {
  const preset = PRESETS[doc.kind];
  const totals = computeTotals(doc);
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const [w, h] = doc.paper === 'a4' ? [595.28, 841.89] : [612, 792];
  const page = pdf.addPage([w, h]);
  const clean = (s: string) => s.replace(/\u00a0|\u202f|\u2009|\u2007/g, ' ').replace(/\u2212/g, '-').replace(/[^\x09\x0a\x0d\x20-\xff]/g, '?');
  const draw = (text: string, x: number, y: number, size = 10, f = font) => page.drawText(clean(text), { x, y, size, font: f, color: rgb(0.07, 0.07, 0.07) });
  const drawRight = (text: string, x: number, y: number, size = 10, f = font) => draw(text, x - f.widthOfTextAtSize(clean(text), size), y, size, f);
  const cash = (v: number) => money(v, doc.currency, doc.locale);
  pdf.setTitle(`${preset.title} ${doc.number}`);
  pdf.setCreator('Jellykit');
  pdf.setProducer('Jellykit (local)');
  draw(preset.title.toUpperCase(), 48, h - 72, 28, bold);
  page.drawRectangle({ x: 48, y: h - 84, width: w - 96, height: 2, color: rgb(0.07, 0.07, 0.07) });
  let y = h - 96;
  drawRight(doc.seller.name, w - 48, y, 11, bold);
  y -= 13;
  [doc.seller.details, doc.seller.taxId ? `Tax ID: ${doc.seller.taxId}` : ''].filter(Boolean).forEach((line) => {
    line.split('\n').forEach((part) => {
      drawRight(part, w - 48, y, 9);
      y -= 12;
    });
  });
  y = Math.min(y - 10, h - 150);
  draw(preset.buyerLabel.toUpperCase(), 48, y, 8.5, bold);
  drawRight(preset.numberLabel, w - 48, y, 9, bold);
  drawRight(doc.number, w - 48, y - 14, 10);
  drawRight('Date', w - 48, y - 32, 9, bold);
  drawRight(formatDate(doc.date, doc.locale), w - 48, y - 45, 10);
  let by = y - 15;
  draw(doc.buyer.name, 48, by, 11, bold);
  by -= 13;
  [doc.buyer.details, doc.buyer.taxId ? `Tax ID: ${doc.buyer.taxId}` : ''].filter(Boolean).forEach((line) => {
    line.split('\n').forEach((part) => {
      draw(part, 48, by, 9.5);
      by -= 12;
    });
  });
  y = Math.min(by, y - 48) - 16;
  page.drawRectangle({ x: 48, y: y + 12, width: w - 96, height: 22, color: rgb(0.07, 0.07, 0.07) });
  draw('DESCRIPTION', 54, y + 17, 8.5, bold);
  drawRight(doc.qtyLabel.toUpperCase(), w - 54, y + 17, 8.5, bold);
  if (preset.prices) {
    drawRight('PRICE', w - 130, y + 17, 8.5, bold);
    drawRight('AMOUNT', w - 48, y + 17, 8.5, bold);
  }
  y -= 8;
  doc.items.forEach((item) => {
    draw(item.description || '-', 54, y, 10);
    drawRight(String(item.qty), w - 54, y, 10);
    if (preset.prices) {
      drawRight(cash(Number(item.price) || 0), w - 130, y, 10);
      drawRight(cash(roundMoney(lineAmount(item, doc.lineOptions), currencyDigits(doc.currency))), w - 48, y, 10, bold);
    }
    y -= 18;
    page.drawLine({ start: { x: 48, y: y + 6 }, end: { x: w - 48, y: y + 6 }, thickness: 0.5, color: rgb(0.85, 0.83, 0.79) });
  });
  y -= 10;
  if (preset.prices) {
    const rows: Array<[string, string]> = [[doc.taxInclusive ? 'Subtotal (incl. tax)' : 'Subtotal', cash(totals.subtotal)]];
    if (totals.discount) rows.push([`Discount${doc.discountType === 'percent' ? ` (${doc.discount}%)` : ''}`, `-${cash(totals.discount)}`]);
    totals.taxes.forEach((t) => rows.push([`${t.label} (${t.rate}%)${doc.taxInclusive ? ' incl.' : ''}`, cash(t.amount)]));
    if (totals.shipping) rows.push(['Shipping', cash(totals.shipping)]);
    rows.forEach(([label, value]) => {
      drawRight(label, w - 118, y, 9.5);
      drawRight(value, w - 48, y, 10);
      y -= 16;
    });
    page.drawRectangle({ x: w - 278, y: y - 8, width: 230, height: 26, color: rgb(1, 0.847, 0.302), borderColor: rgb(0.07, 0.07, 0.07), borderWidth: 1.5 });
    draw(totalsLabel(doc).toUpperCase(), w - 270, y, 10, bold);
    drawRight(cash(totals.total), w - 56, y, 13, bold);
    y -= 34;
  } else {
    draw(`Total items: ${totals.quantity}`, w - 48, y, 10, bold);
    y -= 24;
  }
  const blocks: Array<[string, string]> = [
    ['Payment details', preset.prices ? doc.paymentDetails : ''],
    ['Notes', doc.notes],
    ['Terms', doc.terms],
  ];
  blocks.forEach(([label, value]) => {
    if (!value.trim()) return;
    draw(label.toUpperCase(), 48, y, 8.5, bold);
    y -= 14;
    value.split('\n').forEach((line) => {
      draw(line, 48, y, 9.5);
      y -= 13;
    });
    y -= 10;
  });
  const bytes = await pdf.save();
  return bytes;
}


function SignaturePad({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: (dataUrl: string) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  useEffect(() => {
    if (!open) return;
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
  }, [open]);
  if (!open) return null;
  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = ref.current!;
    const rect = canvas.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * canvas.width, y: ((e.clientY - rect.top) / rect.height) * canvas.height };
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label="Draw signature">
      <div className="card flex w-full max-w-xl flex-col gap-3 p-4">
        <div className="flex items-center justify-between">
          <h2 className="label">Draw your signature</h2>
          <IconButton icon={X} label="Close signature pad" onClick={onClose} />
        </div>
        <canvas
          ref={ref}
          width={560}
          height={200}
          className="h-[200px] w-full touch-none rounded-md border-2 border-[var(--edge)] bg-white"
          onPointerDown={(e) => {
            drawing.current = true;
            const canvas = ref.current!;
            const ctx = canvas.getContext('2d')!;
            const p = point(e);
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            canvas.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!drawing.current) return;
            const ctx = ref.current!.getContext('2d')!;
            const p = point(e);
            ctx.lineTo(p.x, p.y);
            ctx.stroke();
          }}
          onPointerUp={() => {
            drawing.current = false;
          }}
          onPointerLeave={() => {
            drawing.current = false;
          }}
        />
        <div className="flex justify-end gap-2">
          <Button
            onClick={() => {
              const canvas = ref.current!;
              const ctx = canvas.getContext('2d')!;
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, canvas.width, canvas.height);
            }}
          >
            Clear
          </Button>
          <Button variant="primary" onClick={() => ref.current && onDone(ref.current.toDataURL('image/png'))}>
            Use signature
          </Button>
        </div>
      </div>
    </div>
  );
}


function MoneyInput({ value, onChange, className, ...rest }: { value: number; onChange: (v: number) => void; className?: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const [text, setText] = useState(String(value ?? ''));
  const parse = (raw: string) => {
    const s = raw.trim().replace(/\s/g, '');
    const n = Number(/,\d{1,3}$/.test(s) && !s.includes('.') ? s.replace(',', '.') : s.replace(/,/g, ''));
    return s === '' ? 0 : n;
  };
  useEffect(() => {
    if (parse(text) !== value) setText(String(value ?? ''));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <Input
      {...rest}
      inputMode="decimal"
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const n = parse(e.target.value);
        if (Number.isFinite(n)) onChange(n);
      }}
      onBlur={() => setText(String(value ?? 0))}
      className={`text-right tabular-nums ${className ?? ''}`}
    />
  );
}


export function DocumentStudio({ kind, hourly = false }: { kind: DocKind; hourly?: boolean }) {
  const preset = PRESETS[kind];
  const draftKey = `document-${kind}${hourly ? '-hourly' : ''}`;
  const libraryKey = `document-library-${kind}`;
  const [doc, setDoc] = useState<Doc>(() => normalizeDoc({}, kind, hourly));
  const [ready, setReady] = useState(false);
  const [library, setLibrary] = useState<Doc[]>([]);
  const [clients, setClients] = useState<Party[]>([]);
  const [catalog, setCatalog] = useState<Item[]>([]);
  const [sigOpen, setSigOpen] = useState(false);
  const [qrSvg, setQrSvg] = useState('');
  const printRef = useRef<HTMLIFrameElement>(null);
  const restoreRef = useRef<HTMLInputElement>(null);
  const totals = computeTotals(doc);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(draftKey);
      if (saved) setDoc(normalizeDoc(JSON.parse(saved), kind, hourly));
      const lib = JSON.parse(localStorage.getItem(libraryKey) ?? '[]');
      if (Array.isArray(lib)) setLibrary(lib.map((d: Partial<Doc>) => normalizeDoc(d, kind)));
      const cl = JSON.parse(localStorage.getItem('document-clients') ?? '[]');
      if (Array.isArray(cl)) setClients(cl);
      const cat = JSON.parse(localStorage.getItem('document-catalog') ?? '[]');
      if (Array.isArray(cat)) setCatalog(cat);
    } catch {
    }
    setReady(true);
  }, [draftKey, libraryKey, kind, hourly]);

  useEffect(() => {
    if (!ready) return;
    const id = setTimeout(() => {
      try {
        localStorage.setItem(draftKey, JSON.stringify(doc));
      } catch {
        toast('Couldn’t save in this browser (storage full or blocked)', 'error');
      }
    }, 600);
    return () => clearTimeout(id);
  }, [doc, draftKey, ready]);

  useEffect(() => {
    const url = preset.prices ? paymentUrl(doc, totals.balance) : null;
    let off = false;
    if (!url) {
      setQrSvg('');
      return;
    }
    QRCode.toString(url, { type: 'svg', margin: 1, width: 110, errorCorrectionLevel: 'M' })
      .then((svg) => {
        if (!off) setQrSvg(svg);
      })
      .catch(() => {
        if (!off) setQrSvg('');
      });
    return () => {
      off = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.paymentQr, doc.upiId, doc.paymentLink, doc.currency, doc.seller.name, doc.number, totals.balance, preset.prices]);

  const update = <K extends keyof Doc>(key: K, value: Doc[K]) => setDoc((d) => ({ ...d, [key]: value }));
  const updateItem = (id: string, patch: Partial<Item>) => setDoc((d) => ({ ...d, items: d.items.map((item) => (item.id === id ? { ...item, ...patch } : item)) }));
  const moveItem = (index: number, delta: number) =>
    setDoc((d) => {
      const items = [...d.items];
      const target = index + delta;
      if (target < 0 || target >= items.length) return d;
      [items[index], items[target]] = [items[target], items[index]];
      return { ...d, items };
    });
  const cash = (v: number) => money(v, doc.currency, doc.locale);
  const status = preset.prices
    ? `${doc.items.length} items · total ${cash(totals.total)}${preset.payable && totals.paid ? ` · balance ${cash(totals.balance)}` : ''} · saved in this browser`
    : `${doc.items.length} lines · ${totals.quantity} items`;
  useToolStatus(status);

  const saveDoc = (key: string, value: unknown) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      toast('Couldn’t save in this browser (storage full or blocked)', 'error');
    }
  };

  const saveOne = () => {
    const next = [doc, ...library.filter((d) => d.number !== doc.number)].slice(0, 200);
    setLibrary(next);
    saveDoc(libraryKey, next);
    toast(`Saved ${preset.title.toLowerCase()} ${doc.number} in this browser`);
  };

  const csv = () => {
    const rows = [
      ['Number', 'Type', 'Date', 'Due', 'Client', 'Currency', 'Total', 'Paid', 'Balance', 'Status'],
      ...library.map((d) => {
        const t = computeTotals(d);
        return [d.number, PRESETS[d.kind].title, d.date, d.due, d.buyer.name, d.currency, t.total, t.paid, t.balance, d.status === 'none' ? '' : STATUS_LABEL[d.status]];
      }),
    ];
    const cell = (v: unknown) => {
      const s = String(v);
      return /[",\n]/.test(s) || /^[=+\-@]/.test(s) ? `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"` : s;
    };
    downloadBlob(new Blob([rows.map((r) => r.map(cell).join(',')).join('\n')], { type: 'text/csv' }), `jellykit-${kind}s.csv`);
  };

  const backup = () =>
    downloadBlob(
      new Blob(
        [
          JSON.stringify(
            { app: 'jellykit-documents', version: 1, kind, library: [doc, ...library.filter((d) => d.number !== doc.number)], clients, catalog },
            null,
            2,
          ),
        ],
        { type: 'application/json' },
      ),
      `jellykit-${kind}-backup.json`,
    );

  const restore = async (file: File) => {
    try {
      const data = JSON.parse(await file.text());
      if (data?.app !== 'jellykit-documents') throw new Error('not a backup');
      const nextLibrary = (Array.isArray(data.library) ? data.library : []).map((d: Partial<Doc>) => normalizeDoc(d, kind));
      const merged = [...nextLibrary, ...library.filter((d) => !nextLibrary.some((n: Doc) => n.number === d.number))];
      setLibrary(merged);
      saveDoc(libraryKey, merged);
      if (Array.isArray(data.clients)) {
        setClients(data.clients);
        saveDoc('document-clients', data.clients);
      }
      if (Array.isArray(data.catalog)) {
        setCatalog(data.catalog);
        saveDoc('document-catalog', data.catalog);
      }
      toast(`Imported ${nextLibrary.length} document${nextLibrary.length === 1 ? '' : 's'}`);
    } catch {
      toast('That file isn’t a Jellykit documents backup', 'error');
    }
  };

  const html = buildHtml(doc, qrSvg);

  const downloadPdf = async () => {
    try {
      const bytes = await makePdf(doc);
      downloadBlob(new Blob([bytes as BlobPart], { type: 'application/pdf' }), `${(doc.number || preset.title).replace(/[\\/:*?"<>|]+/g, '-')}.pdf`);
    } catch {
      toast('The PDF couldn’t be created. Try Print → Save as PDF.', 'error');
    }
  };

  const newDoc = () => {
    if (!confirm(`Start a new ${preset.title.toLowerCase()}? Your details, logo, style and payment info are kept; save the current one first if you need it.`)) return;
    const next = duplicateBase(doc, kind, hourly);
    const numbers = [doc.number, ...library.map((d) => d.number)];
    while (numbers.includes(next.number)) next.number = nextNumber(next.number);
    setDoc(next);
  };

  const partySection = (which: 'seller' | 'buyer') => (
    <PanelSection title={which === 'seller' ? preset.sellerLabel : preset.buyerLabel}>
      {which === 'buyer' && clients.length > 0 && (
        <Field label="Saved clients">
          {(id) => (
            <Select
              id={id}
              value=""
              onChange={(e) => {
                const client = clients[Number(e.target.value)];
                if (client) update('buyer', { ...client });
              }}
            >
              <option value="">Choose a saved client…</option>
              {clients.map((c, i) => (
                <option key={`${c.name}-${i}`} value={i}>
                  {c.name || '(no name)'}
                </option>
              ))}
            </Select>
          )}
        </Field>
      )}
      <Field label="Name">{(id) => <Input id={id} value={doc[which].name} onChange={(e) => update(which, { ...doc[which], name: e.target.value })} />}</Field>
      <Field label="Address & contact">
        {(id) => <Textarea id={id} rows={3} value={doc[which].details} onChange={(e) => update(which, { ...doc[which], details: e.target.value })} />}
      </Field>
      <Field label="Tax ID (GSTIN, VAT, EIN…)">
        {(id) => <Input id={id} value={doc[which].taxId ?? ''} onChange={(e) => update(which, { ...doc[which], taxId: e.target.value })} />}
      </Field>
      {which === 'buyer' && (
        <Button
          size="sm"
          variant="ghost"
          icon={Plus}
          disabled={!doc.buyer.name.trim()}
          onClick={() => {
            const next = [{ ...doc.buyer }, ...clients.filter((c) => c.name !== doc.buyer.name)].slice(0, 300);
            setClients(next);
            saveDoc('document-clients', next);
            toast(`Saved ${doc.buyer.name} to your clients`);
          }}
        >
          Save client
        </Button>
      )}
    </PanelSection>
  );

  const currencies = useMemo(() => {
    let list = POPULAR_CURRENCIES;
    try {
      const supported = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('currency');
      if (supported?.length) list = supported;
    } catch {
    }
    let names: Intl.DisplayNames | null = null;
    try {
      names = new Intl.DisplayNames(['en'], { type: 'currency' });
    } catch {
    }
    return [...new Set([...POPULAR_CURRENCIES, ...list])].map((code) => ({ code, name: names?.of(code) ?? code }));
  }, []);

  const panel = (
    <>
      <PanelSection title="Document">
        <Field label={preset.numberLabel}>{(id) => <Input id={id} value={doc.number} onChange={(e) => update('number', e.target.value)} />}</Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Date">
            {(id) => (
              <Input
                id={id}
                type="date"
                value={doc.date}
                onChange={(e) => {
                  const date = e.target.value;
                  setDoc((d) => ({ ...d, date, due: d.paymentTerms ? addDays(date, Number(d.paymentTerms)) : d.due }));
                }}
              />
            )}
          </Field>
          {preset.dueLabel && (
            <Field label={preset.dueLabel}>
              {(id) => <Input id={id} type="date" value={doc.due} onChange={(e) => setDoc((d) => ({ ...d, due: e.target.value, paymentTerms: '' }))} />}
            </Field>
          )}
        </div>
        {preset.dueLabel && (
          <Field label={preset.payable ? 'Payment terms' : 'Valid for'}>
            {(id) => (
              <Select
                id={id}
                value={doc.paymentTerms}
                onChange={(e) => {
                  const value = e.target.value;
                  setDoc((d) => ({ ...d, paymentTerms: value, due: value ? addDays(d.date, Number(value)) : d.due }));
                }}
              >
                {PAYMENT_TERMS.filter(([value]) => preset.payable || value !== '0').map(([value, label]) => (
                  <option key={value} value={value}>
                    {preset.payable ? label : value ? `${value} days` : label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        <Field label="Reference / PO no.">{(id) => <Input id={id} value={doc.reference} onChange={(e) => update('reference', e.target.value)} />}</Field>
        {preset.prices && (
          <>
            <Field label="Currency">
              {(id) => (
                <Select id={id} value={doc.currency} onChange={(e) => update('currency', e.target.value)}>
                  <optgroup label="Popular">
                    {currencies.filter((c) => POPULAR_CURRENCIES.includes(c.code)).map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} · {c.name}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="All currencies">
                    {currencies
                      .filter((c) => !POPULAR_CURRENCIES.includes(c.code))
                      .sort((a, b) => a.code.localeCompare(b.code))
                      .map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.code} · {c.name}
                        </option>
                      ))}
                  </optgroup>
                </Select>
              )}
            </Field>
            <Field label="Number & date format">
              {(id) => (
                <Select id={id} value={doc.locale} onChange={(e) => update('locale', e.target.value)}>
                  {LOCALES.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </>
        )}
        {kind === 'receipt' && (
          <Field label="Payment method">{(id) => <Input id={id} value={doc.paymentMethod} onChange={(e) => update('paymentMethod', e.target.value)} />}</Field>
        )}
        {preset.prices && (
          <Field label="Status stamp">
            {(id) => (
              <Select id={id} value={doc.status} onChange={(e) => update('status', e.target.value as Doc['status'])}>
                <option value="none">None</option>
                {Object.entries(STATUS_LABEL).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        <Field label="Paper">
          {() => (
            <SegmentedControl
              label="Paper"
              size="xs"
              value={doc.paper}
              onChange={(value) => update('paper', value)}
              options={[
                { value: 'letter', label: 'Letter' },
                { value: 'a4', label: 'A4' },
              ]}
            />
          )}
        </Field>
      </PanelSection>

      <PanelSection title="Look" collapsible>
        <Field label="Template">
          {() => (
            <SegmentedControl
              label="Template"
              size="xs"
              value={doc.template}
              onChange={(value) => update('template', value)}
              options={[
                { value: 'classic', label: 'Classic' },
                { value: 'modern', label: 'Modern' },
                { value: 'minimal', label: 'Minimal' },
              ]}
            />
          )}
        </Field>
        <ColorInput label="Accent colour" value={doc.accent} onChange={(value) => update('accent', value)} />
        <div className="flex items-center gap-2">
          {doc.logo ? <img src={doc.logo} alt="Logo" className="h-10 max-w-[120px] rounded border border-[var(--edge)] bg-white object-contain p-1" /> : null}
          <label className="btn btn-secondary h-8 cursor-pointer px-3 text-[13px]">
            <ImagePlus className="size-4" aria-hidden="true" /> {doc.logo ? 'Change logo' : 'Add logo'}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              className="sr-only"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) {
                  try {
                    update('logo', await resizeImage(file, 600));
                  } catch {
                    toast('That image couldn’t be read', 'error');
                  }
                }
              }}
            />
          </label>
          {doc.logo && <IconButton icon={X} label="Remove logo" size="sm" onClick={() => update('logo', '')} />}
        </div>
      </PanelSection>

      {partySection('seller')}
      {partySection('buyer')}

      {preset.prices && kind !== 'expense' && (
        <PanelSection title="Tax & discount">
          <Field label="Tax preset">
            {(id) => (
              <Select
                id={id}
                value=""
                onChange={(e) => {
                  const t = TAX_PRESETS[Number(e.target.value)];
                  if (t) update('taxes', t.taxes.map((x) => ({ ...x, id: uid() })));
                }}
              >
                <option value="">Apply a preset…</option>
                {TAX_PRESETS.map((t, i) => (
                  <option key={t.label} value={i}>
                    {t.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          {doc.taxes.map((tax, i) => (
            <div key={tax.id} className="grid grid-cols-[minmax(0,1fr)_84px_32px] items-end gap-2">
              <Field label={`Tax ${i + 1} name`}>
                {(id) => <Input id={id} value={tax.label} onChange={(e) => update('taxes', doc.taxes.map((t) => (t.id === tax.id ? { ...t, label: e.target.value } : t)))} />}
              </Field>
              <Field label="Rate %">
                {(id) => <MoneyInput id={id} value={tax.rate} onChange={(v) => update('taxes', doc.taxes.map((t) => (t.id === tax.id ? { ...t, rate: v } : t)))} />}
              </Field>
              <IconButton icon={Trash2} label={`Remove tax ${i + 1}`} size="sm" onClick={() => update('taxes', doc.taxes.filter((t) => t.id !== tax.id))} />
            </div>
          ))}
          <Button size="sm" variant="ghost" icon={Plus} onClick={() => update('taxes', [...doc.taxes, { id: uid(), label: 'Tax', rate: 0 }])}>
            Add tax
          </Button>
          <Checkbox label="Prices include tax" checked={doc.taxInclusive} onChange={(v) => update('taxInclusive', v)} />
          <div className="grid grid-cols-2 gap-2">
            <Field label={doc.discountType === 'percent' ? 'Discount %' : 'Discount'}>
              {(id) => <MoneyInput id={id} value={doc.discount} onChange={(v) => update('discount', v)} />}
            </Field>
            <Field label="Discount type">
              {() => (
                <SegmentedControl
                  label="Discount type"
                  size="xs"
                  value={doc.discountType}
                  onChange={(value) => update('discountType', value)}
                  options={[
                    { value: 'percent', label: '%' },
                    { value: 'amount', label: 'Amount' },
                  ]}
                />
              )}
            </Field>
            <Field label="Shipping">{(id) => <MoneyInput id={id} value={doc.shipping} onChange={(v) => update('shipping', v)} />}</Field>
            {preset.payable && <Field label="Amount paid">{(id) => <MoneyInput id={id} value={doc.amountPaid} onChange={(v) => update('amountPaid', v)} />}</Field>}
          </div>
        </PanelSection>
      )}

      {preset.prices && kind !== 'expense' && (
        <PanelSection title="Payment" collapsible>
          <Field label="Payment details (bank, IBAN, SWIFT…)">
            {(id) => <Textarea id={id} rows={3} value={doc.paymentDetails} onChange={(e) => update('paymentDetails', e.target.value)} />}
          </Field>
          <Field label="Payment QR code">
            {() => (
              <SegmentedControl
                label="Payment QR code"
                size="xs"
                value={doc.paymentQr}
                onChange={(value) => update('paymentQr', value)}
                options={[
                  { value: 'none', label: 'None' },
                  { value: 'upi', label: 'UPI' },
                  { value: 'link', label: 'Pay link' },
                ]}
              />
            )}
          </Field>
          {doc.paymentQr === 'upi' && (
            <Field label="UPI ID (e.g. name@bank)">{(id) => <Input id={id} value={doc.upiId} onChange={(e) => update('upiId', e.target.value)} />}</Field>
          )}
          {doc.paymentQr === 'upi' && doc.currency !== 'INR' && (
            <p className="text-2xs text-muted">UPI only takes rupees, so the QR code has no amount unless the currency is INR.</p>
          )}
          {doc.paymentQr === 'link' && (
            <Field label="Payment link (https://…)">
              {(id) => <Input id={id} value={doc.paymentLink} placeholder="https://paypal.me/you" onChange={(e) => update('paymentLink', e.target.value)} />}
            </Field>
          )}
        </PanelSection>
      )}

      <PanelSection title="More fields" collapsible defaultOpen={false}>
        {doc.customFields.map((field, i) => (
          <div key={field.id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_32px] items-end gap-2">
            <Field label={`Field ${i + 1}`}>
              {(id) => (
                <Input
                  id={id}
                  value={field.label}
                  placeholder="e.g. Project"
                  onChange={(e) => update('customFields', doc.customFields.map((f) => (f.id === field.id ? { ...f, label: e.target.value } : f)))}
                />
              )}
            </Field>
            <Field label="Value">
              {(id) => <Input id={id} value={field.value} onChange={(e) => update('customFields', doc.customFields.map((f) => (f.id === field.id ? { ...f, value: e.target.value } : f)))} />}
            </Field>
            <IconButton icon={Trash2} label={`Remove field ${i + 1}`} size="sm" onClick={() => update('customFields', doc.customFields.filter((f) => f.id !== field.id))} />
          </div>
        ))}
        <Button size="sm" variant="ghost" icon={Plus} onClick={() => update('customFields', [...doc.customFields, { id: uid(), label: '', value: '' }])}>
          Add field
        </Button>
        {preset.prices && <Checkbox label="Per-line unit, discount and tax" checked={doc.lineOptions} onChange={(v) => update('lineOptions', v)} />}
        {preset.prices && <Checkbox label="Show total in words" checked={doc.showWords} onChange={(v) => update('showWords', v)} />}
      </PanelSection>

      <PanelSection title="Signature" collapsible defaultOpen={false}>
        <Field label="Signer name">
          {(id) => <Input id={id} value={doc.signatureName} placeholder="Shown under the signature" onChange={(e) => update('signatureName', e.target.value)} />}
        </Field>
        <div className="flex flex-wrap items-center gap-2">
          {doc.signature ? <img src={doc.signature} alt="Signature" className="h-10 max-w-[140px] rounded border border-[var(--edge)] bg-white object-contain p-1" /> : null}
          <Button size="sm" variant="secondary" icon={PenLine} onClick={() => setSigOpen(true)}>
            {doc.signature ? 'Redraw' : 'Draw'}
          </Button>
          <label className="btn btn-secondary h-8 cursor-pointer px-3 text-[13px]">
            <Upload className="size-4" aria-hidden="true" /> Upload
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) {
                  try {
                    update('signature', await resizeImage(file, 500));
                  } catch {
                    toast('That image couldn’t be read', 'error');
                  }
                }
              }}
            />
          </label>
          {doc.signature && <IconButton icon={X} label="Remove signature" size="sm" onClick={() => update('signature', '')} />}
        </div>
        <p className="text-2xs text-muted">A picture of a signature, not a certificate-based digital signature. With only a name, it’s written in script.</p>
      </PanelSection>

      <PanelSection title="Notes">
        <Field label="Notes">{(id) => <Textarea id={id} rows={2} value={doc.notes} onChange={(e) => update('notes', e.target.value)} />}</Field>
        {kind !== 'packing' && <Field label="Terms">{(id) => <Textarea id={id} rows={2} value={doc.terms} onChange={(e) => update('terms', e.target.value)} />}</Field>}
      </PanelSection>

      <PanelSection title={`Saved ${preset.title.toLowerCase()}s (${library.length})`} collapsible defaultOpen={false}>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" icon={Save} onClick={saveOne}>
            Save this one
          </Button>
          <Button size="sm" variant="ghost" icon={Download} disabled={!library.length} onClick={csv}>
            CSV
          </Button>
          <Button size="sm" variant="ghost" icon={Download} onClick={backup}>
            Backup
          </Button>
          <Button size="sm" variant="ghost" icon={Upload} onClick={() => restoreRef.current?.click()}>
            Restore
          </Button>
          <input
            ref={restoreRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            aria-label="Restore a backup"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void restore(file);
            }}
          />
        </div>
        {library.length > 0 && (
          <ul className="flex max-h-64 flex-col gap-1 overflow-auto">
            {library.map((entry) => {
              const t = computeTotals(entry);
              return (
                <li key={entry.number} className="flex items-center gap-1 rounded-md border border-[var(--line-soft)] px-2 py-1.5 text-[13px]">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold">
                      {entry.number}
                      {entry.status !== 'none' ? ` · ${STATUS_LABEL[entry.status]}` : ''}
                    </span>
                    <span className="block truncate text-2xs text-muted">
                      {entry.buyer.name || 'No client'} · {money(t.total, entry.currency, entry.locale)}
                    </span>
                  </span>
                  <IconButton icon={FolderOpen} label={`Open ${entry.number}`} size="sm" onClick={() => setDoc(normalizeDoc(entry, kind))} />
                  <IconButton
                    icon={Copy}
                    label={`Duplicate ${entry.number}`}
                    size="sm"
                    onClick={() => {
                      const numbers = [doc.number, ...library.map((d) => d.number)];
                      let next = entry.number;
                      do next = nextNumber(next);
                      while (numbers.includes(next));
                      setDoc({ ...normalizeDoc(entry, kind), number: next, status: 'none', amountPaid: 0, date: today() });
                      toast(`Copied as ${next}`);
                    }}
                  />
                  <IconButton
                    icon={Trash2}
                    label={`Delete ${entry.number}`}
                    size="sm"
                    onClick={() => {
                      if (!confirm(`Delete ${entry.number} from this browser?`)) return;
                      const next = library.filter((d) => d.number !== entry.number);
                      setLibrary(next);
                      saveDoc(libraryKey, next);
                    }}
                  />
                </li>
              );
            })}
          </ul>
        )}
        <p className="text-2xs text-muted">Saved in this browser only. Use Backup to keep a copy or move to another device.</p>
      </PanelSection>
    </>
  );

  return (
    <>
      <ToolLayout panel={panel} panelTitle={`${preset.title} Pro`} panelWidth={360}>
        <ToolActions>
          <Button variant="ghost" icon={FilePlus2} onClick={newDoc}>
            New
          </Button>
          <Button variant="ghost" icon={Save} onClick={saveOne}>
            Save
          </Button>
          <Button
            icon={Printer}
            onClick={() => {
              const frame = printRef.current;
              if (frame) {
                frame.onload = () => frame.contentWindow?.print();
                frame.srcdoc = `${html}<!-- ${Date.now()} -->`;
              }
            }}
          >
            Print
          </Button>
          <Button variant="primary" icon={Download} onClick={() => void downloadPdf()}>
            PDF
          </Button>
        </ToolActions>

        <div className="grid h-full min-h-0 gap-4 overflow-auto p-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <section className="card flex min-w-0 flex-col p-4" aria-label="Line items">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <h2 className="label">Line items</h2>
              <div className="ml-auto flex items-center gap-2">
                <span className="text-xs font-semibold text-primary">Quantity column</span>
                <Input value={doc.qtyLabel} onChange={(e) => update('qtyLabel', e.target.value)} className="h-8 w-24" />
              </div>
            </div>
            <ul className="flex flex-col gap-2">
              {doc.items.map((item, index) => (
                <li key={item.id} className="flex flex-col gap-2 rounded-md border-2 border-[var(--line-soft)] p-2">
                  <div className="flex items-start gap-2">
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      {kind === 'expense' && (
                        <Input type="date" aria-label={`Item ${index + 1} date`} value={item.date ?? ''} onChange={(e) => updateItem(item.id, { date: e.target.value })} className="h-8" />
                      )}
                      <Textarea
                        aria-label={`Item ${index + 1} description`}
                        rows={Math.min(5, Math.max(item.description.split('\n').length, Math.ceil(item.description.length / 26), 1))}
                        value={item.description}
                        onChange={(e) => updateItem(item.id, { description: e.target.value })}
                        placeholder="Description (Enter for a new line)"
                        className="min-h-9 resize-y [field-sizing:content]"
                      />
                    </div>
                    <div className="flex shrink-0 items-center">
                      <IconButton icon={ArrowUp} label={`Move item ${index + 1} up`} size="sm" disabled={index === 0} onClick={() => moveItem(index, -1)} />
                      <IconButton icon={ArrowDown} label={`Move item ${index + 1} down`} size="sm" disabled={index === doc.items.length - 1} onClick={() => moveItem(index, 1)} />
                      <IconButton
                        icon={Copy}
                        label={`Duplicate item ${index + 1}`}
                        size="sm"
                        onClick={() => setDoc((d) => ({ ...d, items: [...d.items.slice(0, index + 1), { ...item, id: uid() }, ...d.items.slice(index + 1)] }))}
                      />
                      <IconButton
                        icon={BookmarkPlus}
                        label={`Save item ${index + 1} for reuse`}
                        size="sm"
                        disabled={!item.description.trim()}
                        onClick={() => {
                          const next = [{ ...item, id: uid() }, ...catalog.filter((c) => c.description !== item.description)].slice(0, 500);
                          setCatalog(next);
                          saveDoc('document-catalog', next);
                          toast('Saved for reuse');
                        }}
                      />
                      <IconButton icon={Trash2} label={`Remove item ${index + 1}`} size="sm" onClick={() => update('items', doc.items.filter((i) => i.id !== item.id))} />
                    </div>
                  </div>
                  <div className={(doc.lineOptions && preset.prices) ? 'grid items-end gap-2 grid-cols-3 sm:grid-cols-[72px_64px_minmax(0,1fr)_64px_64px_minmax(0,1fr)]' : 'grid items-end gap-2 grid-cols-3 sm:grid-cols-[96px_minmax(0,1fr)_minmax(0,1fr)]'}>
                    <Field label={doc.qtyLabel || 'Qty'}>
                      {(id) => (
                        <MoneyInput id={id} aria-label={`Item ${index + 1} ${doc.qtyLabel}`} value={item.qty} onChange={(v) => updateItem(item.id, { qty: v })} />
                      )}
                    </Field>
                    {doc.lineOptions && preset.prices && (
                      <Field label="Unit">
                        {(id) => <Input id={id} value={item.unit ?? ''} placeholder="pcs" onChange={(e) => updateItem(item.id, { unit: e.target.value })} />}
                      </Field>
                    )}
                    {preset.prices && (
                      <Field label="Price">
                        {(id) => <MoneyInput id={id} aria-label={`Item ${index + 1} price`} value={item.price} onChange={(v) => updateItem(item.id, { price: v })} />}
                      </Field>
                    )}
                    {doc.lineOptions && preset.prices && (
                      <Field label="Disc %">
                        {(id) => <MoneyInput id={id} value={item.discount ?? 0} onChange={(v) => updateItem(item.id, { discount: v })} />}
                      </Field>
                    )}
                    {doc.lineOptions && preset.prices && (
                      <Field label="Tax %">
                        {(id) => (
                          <Input
                            id={id}
                            inputMode="decimal"
                            value={item.taxRate == null ? '' : String(item.taxRate)}
                            placeholder="Doc"
                            onChange={(e) => {
                              const raw = e.target.value.trim();
                              updateItem(item.id, { taxRate: raw === '' ? null : Number(raw.replace(',', '.')) || 0 });
                            }}
                            className="text-right"
                          />
                        )}
                      </Field>
                    )}
                    {preset.prices && (
                      <div className="flex h-9 items-center justify-end font-mono text-[14px] font-bold tabular-nums" aria-label={`Item ${index + 1} amount`}>
                        {cash(roundMoney(lineAmount(item, doc.lineOptions), currencyDigits(doc.currency)))}
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                icon={Plus}
                onClick={() => update('items', [...doc.items, { ...makeItem('', 1, 0), unit: doc.lineOptions ? doc.items.at(-1)?.unit : undefined }])}
              >
                Add item
              </Button>
              {catalog.length > 0 && (
                <Select
                  aria-label="Add a saved item"
                  value=""
                  onChange={(e) => {
                    const item = catalog[Number(e.target.value)];
                    if (item) update('items', [...doc.items, { ...item, id: uid() }]);
                  }}
                  className="h-9 w-auto max-w-[240px]"
                >
                  <option value="">+ Saved item…</option>
                  {catalog.map((item, i) => (
                    <option key={`${item.description}-${i}`} value={i}>
                      {item.description.slice(0, 40)} · {cash(item.price)}
                    </option>
                  ))}
                </Select>
              )}
            </div>
            {preset.prices && (
              <dl className="mt-4 ml-auto grid w-full max-w-72 grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 text-sm">
                <dt>{doc.taxInclusive ? 'Subtotal (incl. tax)' : 'Subtotal'}</dt>
                <dd className="text-right font-mono">{cash(totals.subtotal)}</dd>
                {totals.discount > 0 && (
                  <>
                    <dt>Discount</dt>
                    <dd className="text-right font-mono">−{cash(totals.discount)}</dd>
                  </>
                )}
                {totals.taxes.map((tax) => (
                  <div key={`${tax.label}|${tax.rate}`} className="contents">
                    <dt>
                      {tax.label} ({tax.rate}%){doc.taxInclusive ? ' incl.' : ''}
                    </dt>
                    <dd className="text-right font-mono">{cash(tax.amount)}</dd>
                  </div>
                ))}
                {totals.shipping > 0 && (
                  <>
                    <dt>Shipping</dt>
                    <dd className="text-right font-mono">{cash(totals.shipping)}</dd>
                  </>
                )}
                <dt className="mt-1 border-t border-[var(--edge)] pt-1 font-black uppercase">Total</dt>
                <dd className="mt-1 border-t border-[var(--edge)] pt-1 text-right font-mono text-[16px] font-black">{cash(totals.total)}</dd>
                {preset.payable && totals.paid > 0 && (
                  <>
                    <dt>Amount paid</dt>
                    <dd className="text-right font-mono">−{cash(totals.paid)}</dd>
                    <dt className="font-black uppercase">Balance due</dt>
                    <dd className="text-right font-mono text-[16px] font-black">{cash(totals.balance)}</dd>
                  </>
                )}
              </dl>
            )}
            <p className="mt-4 border-t border-[var(--edge)] pt-3 text-[12.5px] leading-snug text-[var(--ink-3)]">
              Please check every amount, tax rate and detail before you send this. Jellykit calculates from what you enter, but it isn’t tax or legal
              advice and can’t guarantee accuracy, so we can’t accept responsibility for errors or losses.{' '}
              <a href={`${import.meta.env.BASE_URL}terms/`} className="font-semibold underline underline-offset-2">
                Terms of use
              </a>
            </p>
          </section>

          <section className="card flex min-h-[560px] min-w-0 flex-col overflow-hidden p-0" aria-label="Preview">
            <p className="label border-b border-[var(--edge)] px-3 py-2">Preview</p>
            <iframe title={`${preset.title} preview`} sandbox="" srcDoc={html} className="min-h-0 w-full flex-1 bg-white" />
          </section>
        </div>

        <iframe ref={printRef} title="Print" aria-hidden="true" tabIndex={-1} className="pointer-events-none fixed -left-[9999px] h-0 w-0 opacity-0" />
      </ToolLayout>
      <SignaturePad
        open={sigOpen}
        onClose={() => setSigOpen(false)}
        onDone={(dataUrl) => {
          update('signature', dataUrl);
          setSigOpen(false);
        }}
      />
    </>
  );
}

async function resizeImage(file: File, max: number) {
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
  if (/^data:image\/svg/i.test(data)) return data;
  return await new Promise<string>((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const scale = Math.min(1, max / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('no canvas'));
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/png'));
    };
    image.onerror = () => reject(new Error('unreadable image'));
    image.src = data;
  });
}


export const documentLiveTools: Record<string, ComponentType> = {
  'invoice-generator': () => <DocumentStudio kind="invoice" />,
  'invoice-hours': () => <DocumentStudio kind="invoice" hourly />,
  'receipt-generator': () => <DocumentStudio kind="receipt" />,
  'quote-generator': () => <DocumentStudio kind="quote" />,
  'bill-generator': () => <DocumentStudio kind="bill" />,
  'expense-report': () => <DocumentStudio kind="expense" />,
  'packing-slip': () => <DocumentStudio kind="packing" />,
  'purchase-order': () => <DocumentStudio kind="purchase" />,
  'proforma-invoice': () => <DocumentStudio kind="proforma" />,
  'credit-note': () => <DocumentStudio kind="credit" />,
};
