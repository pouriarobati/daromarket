import { useState } from 'react';
import { CommerceError, type components } from '@daromarket/api-client';
import { api } from '../api.js';

type S = components['schemas'];

function errorText(error: unknown): string {
  return error instanceof CommerceError
    ? 'عملیات انجام نشد. شناسه پیگیری: ' + error.requestId
    : 'عملیات انجام نشد.';
}

export function ImportExportCenter({ capabilities }: { capabilities: string[] }) {
  const canRead = capabilities.includes('catalog.product.read');
  const canCreate = capabilities.includes('catalog.product.create');
  const [csv, setCsv] = useState('');
  const [fileName, setFileName] = useState('');
  const [preview, setPreview] = useState<S['ProductImportPreview']>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function exportProducts() {
    setBusy(true);
    setMessage('');
    try {
      const result = await api.call('admin.dataExchange.productExport');
      const blob = new Blob([result.content], { type: result.contentType });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = result.fileName;
      anchor.click();
      URL.revokeObjectURL(url);
      setMessage(result.count + ' محصول خروجی گرفته شد.');
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  async function previewImport() {
    setBusy(true);
    setMessage('');
    try {
      const result = await api.call('admin.dataExchange.productImportPreview', {
        body: { csv },
      });
      setPreview(result);
      setMessage(result.valid ? 'فایل آماده Import است.' : 'فایل نیاز به اصلاح دارد.');
    } catch (error) {
      setPreview(undefined);
      setMessage(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  async function runImport() {
    setBusy(true);
    setMessage('');
    try {
      const result = await api.call('admin.dataExchange.productImport', {
        body: { csv, reason: 'Admin product CSV import' },
      });
      setCsv('');
      setFileName('');
      setPreview(undefined);
      setMessage(result.count + ' محصول به‌صورت Draft ایجاد شد.');
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-center">
      <div className="page-header">
        <div>
          <h1>Import / Export Center</h1>
          <p>ورود و خروج کنترل‌شده داده‌های کاتالوگ با Preview و Validation قبل از ثبت.</p>
        </div>
      </div>

      {canRead && (
        <section className="editor-section">
          <h2>Export محصولات</h2>
          <p className="muted">
            حداکثر ۵۰۰۰ محصول اخیر در CSV خروجی داده می‌شود. شناسه، نسخه، برند، کتگوری و وضعیت نیز
            در فایل وجود دارد.
          </p>
          <button
            type="button"
            className="button button--primary"
            disabled={busy}
            onClick={() => void exportProducts()}
          >
            دریافت CSV محصولات
          </button>
        </section>
      )}

      {canCreate && (
        <section className="editor-section">
          <h2>Import محصولات Draft</h2>
          <p className="muted">
            Header الزامی: title, shortDescription, brandId, categoryIds, primaryCategoryId. چند
            کتگوری را با | جدا کنید. هر فایل حداکثر ۵۰۰ ردیف دارد و ثبت نهایی به‌صورت اتمیک انجام
            می‌شود.
          </p>
          <label>
            فایل CSV
            <input
              type="file"
              accept=".csv,text/csv"
              disabled={busy}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                if (!file) return;
                setFileName(file.name);
                setPreview(undefined);
                setMessage('');
                void file.text().then(setCsv);
              }}
            />
          </label>
          {fileName && <p className="muted">فایل انتخاب‌شده: {fileName}</p>}
          <div className="inline-actions">
            <button type="button" disabled={busy || !csv} onClick={() => void previewImport()}>
              بررسی فایل
            </button>
            <button
              type="button"
              className="button button--primary"
              disabled={busy || !preview?.valid}
              onClick={() => void runImport()}
            >
              ثبت Import
            </button>
          </div>
          {preview && (
            <div className="data-table-wrap">
              <p>
                کل: {preview.count} — معتبر: {preview.validCount} — نامعتبر: {preview.invalidCount}
              </p>
              {preview.invalidCount > 0 && (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>ردیف</th>
                      <th>خطاها</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows
                      .filter((row) => !row.valid)
                      .map((row) => (
                        <tr key={row.row}>
                          <td>{row.row}</td>
                          <td>{row.errors.join('، ')}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </section>
      )}

      {message && <p role="status">{message}</p>}
    </div>
  );
}
