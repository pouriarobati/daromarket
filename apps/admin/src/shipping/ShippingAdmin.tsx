import { useEffect, useState } from 'react';
import type { components } from '@daromarket/api-client';
import { api } from '../api.js';
import { formText } from '../form.js';
import { StatusBadge } from '../merchandising/AdminUi.js';

type S = components['schemas'];

function toman(irr: string | null) {
  if (irr === null) return '—';
  return new Intl.NumberFormat('fa-IR').format(BigInt(irr) / 10n) + ' تومان';
}
function irrFromToman(value: string): string;
function irrFromToman(value: string, optional: true): string | null;
function irrFromToman(value: string, optional = false): string | null {
  const text = value.trim();
  if (optional && !text) return null;
  if (!/^[0-9]+$/.test(text)) throw new Error('invalid-money');
  return (BigInt(text) * 10n).toString();
}

export function ShippingAdmin({ capabilities }: { capabilities: string[] }) {
  const [rules, setRules] = useState<S['ShippingRuleView'][]>([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const canWrite = capabilities.includes('order.transition');

  async function load() {
    setRules((await api.call('admin.shipping.rule.list')).items);
  }

  useEffect(() => {
    void load().catch(() => setError('دریافت تنظیمات ارسال انجام نشد.'));
  }, []);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Shipping & Delivery</h1>
          <p>زون‌های ارسال، روش‌ها، نرخ‌ها و بازه تحویل.</p>
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {canWrite && (
        <form
          className="editor-form"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            setError('');
            setMessage('');
            let amountIrr: string;
            let freeOverIrr: string | null;
            try {
              amountIrr = irrFromToman(formText(form, 'amountToman'));
              freeOverIrr = irrFromToman(formText(form, 'freeOverToman'), true);
            } catch {
              setError('مقادیر مالی باید عدد صحیح تومان باشند.');
              return;
            }
            void api
              .call('admin.shipping.rule.upsert', {
                body: {
                  zoneName: formText(form, 'zoneName'),
                  province: formText(form, 'province'),
                  city: formText(form, 'city') || null,
                  methodCode: formText(form, 'methodCode'),
                  methodName: formText(form, 'methodName'),
                  trackingEnabled: form.get('trackingEnabled') === 'on',
                  etaMinDays: Number(formText(form, 'etaMinDays')),
                  etaMaxDays: Number(formText(form, 'etaMaxDays')),
                  amountIrr,
                  freeOverIrr,
                  status: 'active',
                },
              })
              .then(async () => {
                event.currentTarget.reset();
                await load();
                setMessage('قانون ارسال ذخیره شد.');
              })
              .catch(() => setError('ذخیره قانون ارسال انجام نشد.'));
          }}
        >
          <div className="form-grid">
            <label>
              نام زون
              <input name="zoneName" required maxLength={200} />
            </label>
            <label>
              استان
              <input name="province" required maxLength={120} />
            </label>
            <label>
              شهر (اختیاری)
              <input name="city" maxLength={120} />
            </label>
            <label>
              کد روش
              <input name="methodCode" required pattern="[a-z0-9][a-z0-9_-]{1,63}" />
            </label>
            <label>
              نام روش
              <input name="methodName" required maxLength={200} />
            </label>
            <label>
              هزینه (تومان)
              <input name="amountToman" required inputMode="numeric" pattern="[0-9]+" />
            </label>
            <label>
              ارسال رایگان از (تومان)
              <input name="freeOverToman" inputMode="numeric" pattern="[0-9]*" />
            </label>
            <label>
              حداقل روز
              <input name="etaMinDays" type="number" min={0} max={60} defaultValue={1} required />
            </label>
            <label>
              حداکثر روز
              <input name="etaMaxDays" type="number" min={0} max={90} defaultValue={3} required />
            </label>
            <label>
              <input name="trackingEnabled" type="checkbox" defaultChecked /> رهگیری فعال
            </label>
          </div>
          <button type="submit" className="button button--primary">
            ذخیره قانون ارسال
          </button>
        </form>
      )}
      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>زون</th>
              <th>محدوده</th>
              <th>روش</th>
              <th>هزینه</th>
              <th>رایگان از</th>
              <th>ETA</th>
              <th>وضعیت</th>
            </tr>
          </thead>
          <tbody>
            {rules.map((rule) => (
              <tr key={rule.rateId + ':' + rule.province + ':' + (rule.city ?? '')}>
                <td>{rule.zoneName}</td>
                <td>
                  {rule.province}
                  {rule.city ? ' / ' + rule.city : ' / همه شهرها'}
                </td>
                <td>
                  {rule.methodName}
                  <small>{rule.methodCode}</small>
                </td>
                <td>{toman(rule.amountIrr)}</td>
                <td>{toman(rule.freeOverIrr)}</td>
                <td>
                  {rule.etaMinDays} تا {rule.etaMaxDays} روز
                </td>
                <td>
                  <StatusBadge status={rule.status} />
                </td>
              </tr>
            ))}
            {!rules.length && (
              <tr>
                <td colSpan={7}>
                  <div className="table-empty">قانون ارسالی ثبت نشده است.</div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
