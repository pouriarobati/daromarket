import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import type { components } from '@daromarket/api-client';
import { api } from '../api.js';
import { JalaliDateTimeField } from '../date/JalaliDateTimeField.js';
import { formatPersianDateTime } from '../date/persian.js';
import { errorMessage, fieldText, StatusBadge } from '../merchandising/AdminUi.js';
import { ExperimentAnalyticsPanel } from './ExperimentAnalyticsPanel.js';

type S = components['schemas'];
type Flag = S['FeatureFlagAdminView'];
type OperationalKillKey =
  | 'ops.kill.storefront.recommendations'
  | 'ops.kill.storefront.search_autocomplete'
  | 'ops.kill.storefront.cart_quantity_controls';

function operationalKillKey(value: string): value is OperationalKillKey {
  return (
    value === 'ops.kill.storefront.recommendations' ||
    value === 'ops.kill.storefront.search_autocomplete' ||
    value === 'ops.kill.storefront.cart_quantity_controls'
  );
}

const consumedKeys: Readonly<Record<string, string>> = {
  'ops.kill.storefront.recommendations': 'Kill Switch پیشنهاد محصولات',
  'ops.kill.storefront.search_autocomplete': 'Kill Switch پیشنهادهای جستجو',
  'ops.kill.storefront.cart_quantity_controls': 'Kill Switch کنترل تعداد سبد',
  'storefront.cart.quantity_controls': 'کنترل تعداد سبد خرید',
};

function consumerLabel(key: string): string | null {
  return consumedKeys[key] ?? null;
}

const environmentLabels = {
  development: 'Development',
  test: 'Test / Staging',
  production: 'Production',
} as const;

function lines(value: string): string[] {
  return [
    ...new Set(
      value
        .split(/[\n,]+/)
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ];
}

function ids(value: string): string[] {
  return [
    ...new Set(
      value
        .split(/[\s,]+/)
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ];
}

function checked(data: FormData, name: string): string[] {
  return data
    .getAll(name)
    .filter((value): value is string => typeof value === 'string')
    .map((value) => value.trim())
    .filter(Boolean);
}

function percentToBps(value: string): number {
  if (!/^(?:100(?:\.0{1,2})?|(?:[0-9]|[1-9][0-9])(?:\.[0-9]{1,2})?)$/.test(value))
    throw new Error('درصد rollout باید بین ۰ تا ۱۰۰ و حداکثر دو رقم اعشار باشد.');
  return Math.round(Number(value) * 100);
}

function bpsToPercent(value: number): string {
  return String(value / 100);
}

function targetCount(flag: Flag): number {
  return (
    flag.targetCustomerIds.length +
    flag.targetSessionIds.length +
    flag.targetAnonymousIds.length +
    flag.denyCustomerIds.length +
    flag.denySessionIds.length +
    flag.denyAnonymousIds.length
  );
}

function ToggleGroup({
  name,
  label,
  options,
  defaults,
}: {
  name: string;
  label: string;
  options: readonly { value: string; label: string }[];
  defaults: readonly string[];
}) {
  return (
    <fieldset className="feature-flag-toggle-group">
      <legend>{label}</legend>
      <div className="inline-actions">
        {options.map((option) => (
          <label key={option.value} className="feature-flag-checkbox">
            <input
              type="checkbox"
              name={name}
              value={option.value}
              defaultChecked={defaults.includes(option.value)}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function FeatureFlagsAdmin({
  id,
  create = false,
  capabilities,
}: {
  id?: string;
  create?: boolean;
  capabilities: string[];
}) {
  const navigate = useNavigate();
  const canManage = capabilities.includes('feature_flag.manage');
  const [items, setItems] = useState<Flag[]>([]);
  const [flag, setFlag] = useState<Flag>();
  const [error, setError] = useState('');
  const [startsEnabled, setStartsEnabled] = useState(false);
  const [endsEnabled, setEndsEnabled] = useState(false);

  async function refresh() {
    setError('');
    if (id) {
      const loaded = await api.call('admin.feature-flag.get', { params: { id } });
      setFlag(loaded);
      setStartsEnabled(Boolean(loaded.startsAt));
      setEndsEnabled(Boolean(loaded.endsAt));
      return;
    }
    if (!create) {
      const loaded = await api.call('admin.feature-flag.list');
      setItems(loaded.items);
    }
  }

  useEffect(() => {
    void refresh().catch((reason) => setError(errorMessage(reason)));
  }, [id, create]);

  const enabledCount = useMemo(() => items.filter((item) => item.enabled).length, [items]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    const data = new FormData(event.currentTarget);
    const environments = checked(data, 'environments') as S['FeatureFlagCreate']['environments'];
    const authStates = checked(data, 'authStates') as S['FeatureFlagCreate']['authStates'];
    if (!environments.length) throw new Error('حداقل یک Environment باید انتخاب شود.');
    if (!authStates.length) throw new Error('حداقل یک Auth State باید انتخاب شود.');
    const common: S['FeatureFlagUpdate'] = {
      enabled: data.get('enabled') === 'on',
      description: fieldText(data, 'description') || null,
      owner: fieldText(data, 'owner'),
      reason: fieldText(data, 'reason'),
      rolloutBps: percentToBps(fieldText(data, 'rolloutPercent')),
      environments,
      routePrefixes: lines(fieldText(data, 'routePrefixes')),
      surfaces: lines(fieldText(data, 'surfaces')),
      authStates,
      targetCustomerIds: ids(fieldText(data, 'targetCustomerIds')),
      denyCustomerIds: ids(fieldText(data, 'denyCustomerIds')),
      targetSessionIds: ids(fieldText(data, 'targetSessionIds')),
      denySessionIds: ids(fieldText(data, 'denySessionIds')),
      targetAnonymousIds: ids(fieldText(data, 'targetAnonymousIds')),
      denyAnonymousIds: ids(fieldText(data, 'denyAnonymousIds')),
      startsAt: startsEnabled ? fieldText(data, 'startsAt') : null,
      endsAt: endsEnabled ? fieldText(data, 'endsAt') : null,
    };
    if (!common.owner || !common.reason) throw new Error('Owner و دلیل تغییر اجباری است.');

    if (flag && id) {
      setFlag(
        await api.call('admin.feature-flag.update', {
          params: { id },
          version: flag.version,
          body: common,
        }),
      );
      return;
    }
    const key = fieldText(data, 'key');
    const created = await api.call('admin.feature-flag.create', {
      body: { key, ...common },
    });
    await navigate('/marketing/feature-flags/' + created.id);
  }

  async function setKillSwitch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!flag || !operationalKillKey(flag.key)) return;
    setError('');
    const data = new FormData(event.currentTarget);
    const reason = fieldText(data, 'reason');
    if (!reason) throw new Error('دلیل تغییر Kill Switch اجباری است.');
    setFlag(
      await api.call('admin.feature-flag.kill-switch', {
        params: { id: flag.key },
        version: flag.version,
        body: { active: !flag.enabled, reason },
      }),
    );
    event.currentTarget.reset();
  }

  if (!id && !create)
    return (
      <>
        <div className="page-header">
          <div>
            <p className="breadcrumb">مارکتینگ / Feature Flags</p>
            <h1>Feature Flags & Experiments</h1>
            <p>
              فعال‌سازی کنترل‌شده، kill switch و rollout قطعی بر اساس Customer، Session یا Anonymous
              ID. Flagها مجوز امنیتی نیستند و برای Authorization استفاده نمی‌شوند.
            </p>
          </div>
          {canManage && (
            <Link className="button button--primary" to="/marketing/feature-flags/new">
              + ایجاد Feature Flag
            </Link>
          )}
        </div>
        {error && <p role="alert">{error}</p>}

        <div className="metric-grid">
          <article className="metric-card">
            <p>کل Flagها</p>
            <strong>{new Intl.NumberFormat('fa-IR').format(items.length)}</strong>
            <small>حداکثر ۵۰۰ مورد در این workspace</small>
          </article>
          <article className="metric-card">
            <p>فعال</p>
            <strong>{new Intl.NumberFormat('fa-IR').format(enabledCount)}</strong>
            <small>خاموش‌کردن Flag فوراً Control را برمی‌گرداند</small>
          </article>
        </div>

        <section className="panel-card">
          <div className="panel-card__heading">
            <div>
              <h2>Flagها</h2>
              <p>
                Rollout با basis point ذخیره می‌شود و عضویت کاربران هنگام تغییر Version ثابت
                می‌ماند.
              </p>
              <p>
                ایجاد Flag به‌تنهایی Feature را تغییر نمی‌دهد؛ فقط کلیدهای دارای مصرف‌کننده در کد
                Storefront یا Backend اثر اجرایی دارند.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void refresh().catch((reason) => setError(errorMessage(reason)))}
            >
              تازه‌سازی
            </button>
          </div>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Key</th>
                  <th>وضعیت</th>
                  <th>Rollout</th>
                  <th>Environment</th>
                  <th>Targetها</th>
                  <th>Owner</th>
                  <th>اتصال به فیچر</th>
                  <th>آخرین تغییر</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <b dir="ltr">{item.key}</b>
                      <br />
                      <small>{item.description || 'بدون توضیح'}</small>
                    </td>
                    <td>
                      <StatusBadge status={item.enabled ? 'active' : 'inactive'} />
                    </td>
                    <td>{new Intl.NumberFormat('fa-IR').format(item.rolloutBps / 100)}٪</td>
                    <td>{item.environments.join(', ')}</td>
                    <td>{new Intl.NumberFormat('fa-IR').format(targetCount(item))}</td>
                    <td>{item.owner}</td>
                    <td>{consumerLabel(item.key) ?? 'مصرف‌کننده شناخته‌شده ندارد'}</td>
                    <td>{formatPersianDateTime(item.updatedAt)}</td>
                    <td>
                      <Link className="table-action" to={'/marketing/feature-flags/' + item.id}>
                        مدیریت
                      </Link>
                    </td>
                  </tr>
                ))}
                {!items.length && (
                  <tr>
                    <td colSpan={9} className="table-empty">
                      Feature Flagی تعریف نشده است.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </>
    );

  if (id && !flag) return <p>{error || 'در حال بارگذاری…'}</p>;
  const current = flag;

  if (current && operationalKillKey(current.key))
    return (
      <>
        <div className="page-header">
          <div>
            <p className="breadcrumb">
              <Link to="/marketing/feature-flags">Feature Flags</Link> / Operational Kill Switch
            </p>
            <h1>{current.key}</h1>
            <p>
              این Switch فقط capability غیرضروری مشخص‌شده را خاموش می‌کند و هیچ Payment، Security یا
              Legal validation را bypass نمی‌کند.
            </p>
          </div>
          <StatusBadge status={current.enabled ? 'active' : 'inactive'} />
        </div>
        {error && <p role="alert">{error}</p>}
        <section className="panel-card">
          <div className="panel-card__heading">
            <div>
              <h2>{current.enabled ? 'Kill Switch فعال است' : 'Capability در حالت عادی است'}</h2>
              <p>
                Version {current.version} · آخرین تغییر {formatPersianDateTime(current.updatedAt)}
              </p>
            </div>
          </div>
          {!canManage ? (
            <p className="empty-state">
              برای تغییر Kill Switch دسترسی feature_flag.manage لازم است.
            </p>
          ) : (
            <form
              className="editor-form"
              onSubmit={(event) =>
                void setKillSwitch(event).catch((reason) => setError(errorMessage(reason)))
              }
            >
              <label>
                دلیل عملیاتی تغییر
                <textarea name="reason" required maxLength={1000} rows={3} />
              </label>
              <div className="inline-actions">
                <button
                  type="submit"
                  className={current.enabled ? 'button' : 'button button--danger'}
                >
                  {current.enabled ? 'غیرفعال‌کردن Kill Switch' : 'فعال‌کردن Kill Switch'}
                </button>
                <Link className="button" to="/marketing/feature-flags">
                  بازگشت
                </Link>
              </div>
            </form>
          )}
        </section>
      </>
    );

  return (
    <>
      <div className="page-header">
        <div>
          <p className="breadcrumb">
            <Link to="/marketing/feature-flags">Feature Flags</Link> /{' '}
            {create ? 'ایجاد' : current?.key}
          </p>
          <h1>{create ? 'ایجاد Feature Flag' : current?.key}</h1>
          {current && (
            <p>
              Version {current.version} · آخرین تغییر {formatPersianDateTime(current.updatedAt)}
            </p>
          )}
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      {current && !consumerLabel(current.key) && (
        <p className="info-banner" role="status">
          این کلید در مصرف‌کننده‌های شناخته‌شده پروژه ثبت نشده است. تغییر Enabled، Target یا Rollout
          آن لزوماً رفتار Storefront را عوض نمی‌کند؛ ابتدا اتصال فیچر در کد را بررسی کنید.
        </p>
      )}
      {!canManage ? (
        <p className="empty-state">برای تغییر Feature Flag دسترسی feature_flag.manage لازم است.</p>
      ) : (
        <form
          className="editor-form feature-flag-editor"
          onSubmit={(event) => void save(event).catch((reason) => setError(errorMessage(reason)))}
        >
          <section className="editor-section">
            <div className="editor-section__heading">
              <div>
                <h2>هویت و Kill Switch</h2>
                <p>
                  Key پس از ایجاد ثابت است؛ غیرفعال‌کردن Flag همیشه بر هر Target و Rollout مقدم است.
                </p>
              </div>
            </div>
            <div className="form-grid">
              <label>
                Key
                <input
                  name="key"
                  dir="ltr"
                  required
                  disabled={Boolean(current)}
                  pattern="[a-z][a-z0-9._-]{2,63}"
                  defaultValue={current?.key ?? ''}
                  placeholder="storefront.cart.quantity_controls"
                />
              </label>
              <label>
                Owner
                <input name="owner" required maxLength={100} defaultValue={current?.owner ?? ''} />
              </label>
              <label className="feature-flag-switch">
                <input name="enabled" type="checkbox" defaultChecked={current?.enabled ?? false} />
                <span>فعال</span>
                <small>Kill switch: با برداشتن تیک، نتیجه همه evaluationها false می‌شود.</small>
              </label>
              <label>
                Rollout درصدی
                <input
                  name="rolloutPercent"
                  inputMode="decimal"
                  required
                  defaultValue={current ? bpsToPercent(current.rolloutBps) : '0'}
                  pattern="(?:100(?:\.0{1,2})?|(?:[0-9]|[1-9][0-9])(?:\.[0-9]{1,2})?)"
                />
                <small>۰ تا ۱۰۰ درصد، حداکثر دو رقم اعشار</small>
              </label>
              <label className="feature-flag-wide">
                توضیح
                <textarea
                  name="description"
                  maxLength={500}
                  defaultValue={current?.description ?? ''}
                  rows={3}
                />
              </label>
              <label className="feature-flag-wide">
                دلیل ایجاد/تغییر
                <textarea
                  name="reason"
                  required
                  maxLength={1000}
                  defaultValue={current?.reason ?? ''}
                  rows={3}
                />
              </label>
            </div>
          </section>

          <section className="editor-section">
            <div className="editor-section__heading">
              <div>
                <h2>Scope</h2>
                <p>Environment، Route، Surface و Auth State قبل از Targeting بررسی می‌شوند.</p>
              </div>
            </div>
            <ToggleGroup
              name="environments"
              label="Environment"
              options={Object.entries(environmentLabels).map(([value, label]) => ({
                value,
                label,
              }))}
              defaults={current?.environments ?? ['development', 'test', 'production']}
            />
            <ToggleGroup
              name="authStates"
              label="Auth State"
              options={[
                { value: 'anonymous', label: 'Anonymous' },
                { value: 'authenticated', label: 'Authenticated' },
              ]}
              defaults={current?.authStates ?? ['anonymous', 'authenticated']}
            />
            <div className="form-grid">
              <label>
                Route Prefixes
                <textarea
                  name="routePrefixes"
                  dir="ltr"
                  rows={5}
                  defaultValue={current?.routePrefixes.join('\n') ?? ''}
                  placeholder={'/product-category/\n/search/'}
                />
                <small>خالی = همه مسیرها. هر خط یک prefix.</small>
              </label>
              <label>
                Surfaces
                <textarea
                  name="surfaces"
                  dir="ltr"
                  rows={5}
                  defaultValue={current?.surfaces.join('\n') ?? ''}
                  placeholder={'home\nplp\npdp'}
                />
                <small>خالی = همه surfaceها.</small>
              </label>
            </div>
          </section>

          <section className="editor-section">
            <div className="editor-section__heading">
              <div>
                <h2>زمان‌بندی</h2>
                <p>شروع و پایان اختیاری‌اند و در Admin با تاریخ جلالی انتخاب می‌شوند.</p>
              </div>
            </div>
            <div className="form-grid">
              <div>
                <label className="feature-flag-checkbox">
                  <input
                    type="checkbox"
                    checked={startsEnabled}
                    onChange={(event) => setStartsEnabled(event.currentTarget.checked)}
                  />
                  <span>شروع زمان‌بندی‌شده</span>
                </label>
                {startsEnabled && (
                  <JalaliDateTimeField
                    name="startsAt"
                    label="شروع"
                    defaultValue={current?.startsAt ?? new Date().toISOString()}
                  />
                )}
              </div>
              <div>
                <label className="feature-flag-checkbox">
                  <input
                    type="checkbox"
                    checked={endsEnabled}
                    onChange={(event) => setEndsEnabled(event.currentTarget.checked)}
                  />
                  <span>پایان زمان‌بندی‌شده</span>
                </label>
                {endsEnabled && (
                  <JalaliDateTimeField
                    name="endsAt"
                    label="پایان"
                    defaultValue={
                      current?.endsAt ?? new Date(Date.now() + 86_400_000).toISOString()
                    }
                  />
                )}
              </div>
            </div>
          </section>

          <section className="editor-section">
            <div className="editor-section__heading">
              <div>
                <h2>Targeting</h2>
                <p>
                  ترتیب اجرا: Deny → Customer target → Session target → Anonymous target →
                  Percentage rollout. برای کاربر لاگین‌شده، rollout بر اساس Customer ID است و
                  Anonymous assignment قبلی ادامه پیدا نمی‌کند.
                </p>
              </div>
            </div>
            <div className="form-grid feature-flag-target-grid">
              <label>
                Customer Allow
                <textarea
                  name="targetCustomerIds"
                  dir="ltr"
                  rows={5}
                  defaultValue={current?.targetCustomerIds.join('\n') ?? ''}
                />
              </label>
              <label>
                Customer Deny
                <textarea
                  name="denyCustomerIds"
                  dir="ltr"
                  rows={5}
                  defaultValue={current?.denyCustomerIds.join('\n') ?? ''}
                />
              </label>
              <label>
                Session Allow
                <textarea
                  name="targetSessionIds"
                  dir="ltr"
                  rows={5}
                  defaultValue={current?.targetSessionIds.join('\n') ?? ''}
                />
              </label>
              <label>
                Session Deny
                <textarea
                  name="denySessionIds"
                  dir="ltr"
                  rows={5}
                  defaultValue={current?.denySessionIds.join('\n') ?? ''}
                />
              </label>
              <label>
                Anonymous Allow
                <textarea
                  name="targetAnonymousIds"
                  dir="ltr"
                  rows={5}
                  defaultValue={current?.targetAnonymousIds.join('\n') ?? ''}
                />
              </label>
              <label>
                Anonymous Deny
                <textarea
                  name="denyAnonymousIds"
                  dir="ltr"
                  rows={5}
                  defaultValue={current?.denyAnonymousIds.join('\n') ?? ''}
                />
              </label>
            </div>
            <small>
              فقط UUIDهای opaque وارد کنید؛ PII، داده پزشکی یا attribute حساس نباید وارد Targeting
              شود.
            </small>
          </section>

          <div className="editor-actions">
            <Link className="button" to="/marketing/feature-flags">
              بازگشت
            </Link>
            <button type="submit" className="button button--primary">
              {create ? 'ایجاد Feature Flag' : 'ذخیره تغییرات'}
            </button>
          </div>
        </form>
      )}
      {current && <ExperimentAnalyticsPanel flag={current} capabilities={capabilities} />}
    </>
  );
}
