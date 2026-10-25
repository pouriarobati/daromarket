import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { components } from '@daromarket/api-client';
import { api } from '../api.js';
import { adminErrorText } from '../errors/admin-errors.js';

type S = components['schemas'];
type Flag = S['FeatureFlagAdminView'];
type Experiment = S['FeatureFlagExperimentView'];
type Report = S['FeatureFlagExperimentReport'];

const number = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 });
const outcomeLabels: Record<S['FeatureFlagExperimentOutcome'], string> = {
  add_to_cart: 'Add to Cart',
  checkout_start: 'Checkout Start',
  order_created: 'Order Created',
  paid: 'Paid Order',
};

function statusLabel(status: Experiment['status']): string {
  return status === 'draft' ? 'Draft' : status === 'active' ? 'Active' : 'Closed';
}

function reportReason(report: Report): string {
  if (report.reason === 'contract_not_active') return 'Contract هنوز Active نشده است.';
  if (report.reason === 'assignment_version_changed')
    return 'Version فعلی Flag با Assignment Version آزمایش متفاوت است؛ uplift نمایش داده نمی‌شود.';
  if (report.reason === 'missing_denominator')
    return 'برای Control و Treatment هنوز denominator معتبر کافی ثبت نشده است.';
  return 'Denominator معتبر است؛ این عدد conversion است و ادعای significance آماری نیست.';
}

export function ExperimentAnalyticsPanel({
  flag,
  capabilities,
}: {
  flag: Flag;
  capabilities: string[];
}) {
  const canManage = capabilities.includes('feature_flag.manage');
  const [experiment, setExperiment] = useState<Experiment | null>();
  const [report, setReport] = useState<Report>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    setError('');
    const state = await api.call('admin.feature-flag.experiment.get', {
      params: { id: flag.id },
    });
    setExperiment(state.experiment);
    if (state.experiment) {
      setReport(
        await api.call('admin.feature-flag.experiment.report', {
          params: { id: flag.id },
        }),
      );
    } else setReport(undefined);
  }, [flag.id]);

  useEffect(() => {
    void refresh().catch((failure) =>
      setError('دریافت تنظیمات آزمایش: ' + adminErrorText(failure)),
    );
  }, [refresh]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const data = new FormData(event.currentTarget);
      const hypothesisEntry = data.get('hypothesis');
      const outcomeEntry = data.get('primaryOutcome');
      const attributionEntry = data.get('attributionHours');
      const hypothesis = typeof hypothesisEntry === 'string' ? hypothesisEntry.trim() : '';
      const primaryOutcome =
        typeof outcomeEntry === 'string'
          ? (outcomeEntry as S['FeatureFlagExperimentOutcome'])
          : 'add_to_cart';
      const attributionHours =
        typeof attributionEntry === 'string' ? Number(attributionEntry) : Number.NaN;
      await api.call('admin.feature-flag.experiment.create', {
        params: { id: flag.id },
        version: flag.version,
        body: { hypothesis, primaryOutcome, attributionHours },
      });
      await refresh();
    } catch (failure) {
      setError('ایجاد آزمایش: ' + adminErrorText(failure));
    } finally {
      setBusy(false);
    }
  }

  async function command(operation: 'activate' | 'close') {
    if (!experiment) return;
    setBusy(true);
    setError('');
    try {
      if (operation === 'activate')
        await api.call('admin.feature-flag.experiment.activate', {
          params: { id: flag.id },
          version: experiment.version,
        });
      else
        await api.call('admin.feature-flag.experiment.close', {
          params: { id: flag.id },
          version: experiment.version,
        });
      await refresh();
    } catch (failure) {
      setError('تغییر وضعیت آزمایش: ' + adminErrorText(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel-card" aria-labelledby="experiment-contract-title">
      <div className="panel-card__heading">
        <div>
          <h2 id="experiment-contract-title">Experiment Contract & Exposure Analytics</h2>
          <p>
            Assignment version، outcome و attribution window قبل از گزارش uplift قفل می‌شوند. گزارش
            فقط rollout exposure واقعی را denominator می‌گیرد.
          </p>
        </div>
      </div>

      {error && <p role="alert">{error}</p>}
      {experiment === undefined && !error && <p role="status">در حال دریافت Experiment…</p>}

      {experiment === null && canManage && (
        <form className="editor-form" onSubmit={(event) => void create(event)}>
          <div className="form-grid">
            <label className="feature-flag-wide">
              Hypothesis
              <textarea name="hypothesis" required maxLength={1000} rows={3} />
            </label>
            <label>
              Primary outcome
              <select name="primaryOutcome" defaultValue="paid">
                {Object.entries(outcomeLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Attribution window (hours)
              <input
                name="attributionHours"
                type="number"
                min={1}
                max={720}
                defaultValue={72}
                required
              />
            </label>
          </div>
          <button className="button button--primary" type="submit" disabled={busy}>
            ایجاد Draft Experiment
          </button>
        </form>
      )}

      {experiment && (
        <>
          <dl className="compact-stats">
            <div>
              <dt>Status</dt>
              <dd>{statusLabel(experiment.status)}</dd>
            </div>
            <div>
              <dt>Assignment version</dt>
              <dd>{experiment.flagVersion}</dd>
            </div>
            <div>
              <dt>Primary outcome</dt>
              <dd>{outcomeLabels[experiment.primaryOutcome]}</dd>
            </div>
            <div>
              <dt>Attribution</dt>
              <dd>{number.format(experiment.attributionHours)} ساعت</dd>
            </div>
          </dl>
          <p>{experiment.hypothesis}</p>

          {canManage && experiment.status === 'draft' && (
            <button
              type="button"
              className="button button--primary"
              disabled={busy}
              onClick={() => void command('activate')}
            >
              Activate Experiment
            </button>
          )}
          {canManage && experiment.status === 'active' && (
            <button
              type="button"
              className="button"
              disabled={busy}
              onClick={() => void command('close')}
            >
              Close Experiment
            </button>
          )}

          {report && (
            <>
              <p className={report.reportable ? 'muted' : 'empty-state'}>{reportReason(report)}</p>
              <div className="data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Variant</th>
                      <th>Exposure sessions</th>
                      <th>Outcome sessions</th>
                      <th>Conversion</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Control</td>
                      <td>{number.format(report.control.exposures)}</td>
                      <td>{number.format(report.control.outcomes)}</td>
                      <td>{number.format(report.control.conversionRatePct)}٪</td>
                    </tr>
                    <tr>
                      <td>Treatment</td>
                      <td>{number.format(report.treatment.exposures)}</td>
                      <td>{number.format(report.treatment.outcomes)}</td>
                      <td>{number.format(report.treatment.conversionRatePct)}٪</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <dl className="compact-stats">
                <div>
                  <dt>Eligible sessions</dt>
                  <dd>{number.format(report.eligibleSessions)}</dd>
                </div>
                <div>
                  <dt>Variant conflicts excluded</dt>
                  <dd>{number.format(report.variantConflictSessions)}</dd>
                </div>
                <div>
                  <dt>Relative uplift</dt>
                  <dd>
                    {report.relativeUpliftPct === null
                      ? '—'
                      : number.format(report.relativeUpliftPct) + '٪'}
                  </dd>
                </div>
              </dl>
            </>
          )}
        </>
      )}
    </section>
  );
}
