import { useState } from 'react';
import { api } from '../api.js';
import { adminErrorText } from '../errors/admin-errors.js';

type WeightRow = {
  skuId: string;
  skuCode: string;
  productTitle: string;
  weightG: string;
  evidenceSource: string;
};
type Preview = { total: number; eligible: number; alreadyWeighted: number; applied: number };

function csvRows(text: string): string[][] {
  const result: string[][] = [];
  let row: string[] = [],
    field = '',
    quoted = false;
  const source = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < source.length; i++) {
    const ch = source[i]!;
    if (quoted) {
      if (ch === '"' && source[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') {
      if (field) throw Error('فرمت نقل‌قول CSV نامعتبر است');
      quoted = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n') {
      row.push(field.replace(/\r$/, ''));
      if (row.some(Boolean)) result.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  if (quoted) throw Error('نقل‌قول CSV بسته نشده است');
  row.push(field);
  if (row.some(Boolean)) result.push(row);
  return result;
}
function parseWeights(input: string): WeightRow[] {
  const [head, ...rows] = csvRows(input);
  if (!head) throw Error('فایل خالی است');
  const fields = ['sku_id', 'sku_code', 'product_title', 'verified_weight_g', 'evidence_source'];
  const indexes = fields.map((name) => head.indexOf(name));
  if (indexes.some((i) => i < 0)) throw Error('ستون‌های شناسه SKU، وزن و منبع باید در فایل باشند');
  const unique = new Set<string>();
  const out: WeightRow[] = [];
  for (const [index, row] of rows.entries()) {
    if (row.length !== head.length) throw Error('تعداد ستون‌های سطر ' + (index + 2) + ' صحیح نیست');
    const [skuId, skuCode, productTitle, weightG, evidenceSource] = indexes.map((i) =>
      (row[i] ?? '').trim(),
    );
    if (!weightG && !evidenceSource) continue;
    if (
      !skuId ||
      !skuCode ||
      !productTitle ||
      !/^[1-9][0-9]{0,4}(?:[.][0-9]{1,3})?$/.test(weightG ?? '') ||
      Number(weightG) > 30000 ||
      !evidenceSource ||
      evidenceSource.length < 8
    )
      throw Error('شناسه، وزن یا منبع در سطر ' + (index + 2) + ' معتبر نیست');
    if (unique.has(skuId)) throw Error('SKU تکراری در سطر ' + (index + 2));
    unique.add(skuId);
    out.push({
      skuId,
      skuCode: skuCode ?? '',
      productTitle: productTitle ?? '',
      weightG: weightG ?? '',
      evidenceSource: evidenceSource ?? '',
    });
  }
  if (out.length === 0 || out.length > 2500)
    throw Error('بین ۱ تا ۲۵۰۰ SKU تأییدشده در هر فایل وارد کنید');
  return out;
}
function quoted(v: string): string {
  return '"' + v.replaceAll('"', '""').replace(/[\r\n]+/g, ' ') + '"';
}
function downloadCsv(filename: string, content: string) {
  const blob = new Blob(['\uFEFF', content], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob),
    link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
export function ShippingWeightBulk() {
  const [rows, setRows] = useState<WeightRow[]>([]);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  async function template() {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const data: string[][] = [
        ['sku_id', 'sku_code', 'product_title', 'verified_weight_g', 'evidence_source'],
      ];
      let cursor: string | undefined;
      for (let i = 0; i < 60; i++) {
        const page = await api.call('admin.sku.weight.missing', {
          query: cursor ? { cursor } : {},
        });
        data.push(...page.items.map((r) => [r.skuId, r.skuCode, r.productTitle, '', '']));
        if (!page.nextCursor) {
          downloadCsv(
            'daromarket-shipping-weights.csv',
            data.map((r) => r.map(quoted).join(',')).join('\r\n'),
          );
          setMessage(data.length - 1 + ' ردیف فاقد وزن صادر شد.');
          return;
        }
        cursor = page.nextCursor;
      }
      throw Error('تعداد SKUهای فاقد وزن بیش از حد خروجی است');
    } catch (e) {
      setError(
        e instanceof Error && e.message === 'تعداد SKUهای فاقد وزن بیش از حد خروجی است'
          ? e.message
          : adminErrorText(e),
      );
    } finally {
      setBusy(false);
    }
  }
  async function choose(file: File | undefined) {
    setRows([]);
    setPreview(null);
    setAck(false);
    setError('');
    setMessage('');
    if (!file) return;
    if (file.size > 1_048_576) {
      setError('فایل باید کوچک‌تر از ۱ مگابایت باشد');
      return;
    }
    try {
      const data = parseWeights(await file.text());
      setRows(data);
      setMessage(data.length + ' ردیف آماده بررسی است.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'فرمت CSV نامعتبر است');
    }
  }
  async function submit(dryRun: boolean) {
    if (!rows.length) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await api.call('admin.sku.weight.bulk', { body: { dryRun, rows } });
      if (dryRun) {
        setPreview(result);
        setAck(false);
        setMessage(
          result.eligible +
            ' ردیف قابل ثبت است و ' +
            result.alreadyWeighted +
            ' ردیف از قبل وزن دارد.',
        );
      } else {
        setMessage(result.applied + ' وزن SKU با ثبت منبع در دیتابیس ذخیره شد.');
        setRows([]);
        setPreview(null);
        setAck(false);
      }
    } catch (e) {
      setError(adminErrorText(e));
      setPreview(null);
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="editor-section product-editor-optional" id="shipping-weight-import">
      <summary>
        <span>
          <b>ورود گروهی وزن ارسال SKUها</b>
          <small>خروجی CSV، بررسی و ثبت وزن تأییدشده به گرم</small>
        </span>
      </summary>
      <div className="form-grid">
        <p className="form-grid__full">
          وزن ناخالص واحد کالا به گرم را وارد کنید؛ وزن محتوا یا وزن حدسی قابل قبول نیست. پس از
          تکمیل، وزن در Checkout جدید با تعداد ضرب و برای استعلام ارسال استفاده می‌شود.
        </p>
        <div className="form-grid__full">
          <button type="button" disabled={busy} onClick={() => void template()}>
            دریافت CSV کالاهای فاقد وزن
          </button>
        </div>
        <label>
          بارگذاری فایل CSV تکمیل‌شده
          <input
            type="file"
            accept=".csv,text/csv"
            disabled={busy}
            onChange={(event) => void choose(event.target.files?.[0])}
          />
        </label>
        {rows.length > 0 && (
          <div className="form-grid__full">
            <p>{rows.length} ردیف دارای وزن و منبع انتخاب شد.</p>
            <button type="button" disabled={busy} onClick={() => void submit(true)}>
              پیش‌نمایش و اعتبارسنجی
            </button>
          </div>
        )}
        {preview && (
          <div className="form-grid__full">
            <p>
              قابل ثبت: {preview.eligible} — وزن موجود: {preview.alreadyWeighted}
            </p>
            <label>
              <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />{' '}
              تأیید می‌کنم وزن‌ها با منابع معتبر بررسی شده‌اند.
            </label>
            <button
              type="button"
              disabled={busy || !ack || !preview.eligible}
              onClick={() => void submit(false)}
            >
              ثبت نهایی {preview.eligible} وزن تأییدشده
            </button>
          </div>
        )}
        {message && (
          <p className="form-grid__full" role="status">
            {message}
          </p>
        )}
        {error && (
          <p className="form-grid__full" role="alert">
            {error}
          </p>
        )}
      </div>
    </details>
  );
}
