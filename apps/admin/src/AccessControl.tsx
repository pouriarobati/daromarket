import { useEffect, useMemo, useState } from 'react';
import { CommerceError, type components } from '@daromarket/api-client';
import { api } from './api.js';
import { ActionForm, Field, errorText } from './forms/ActionForm.js';

type S = components['schemas'];

function formText(data: FormData, key: string): string {
  const value = data.get(key);
  return typeof value === 'string' ? value : '';
}
function formStrings(data: FormData, key: string): string[] {
  return data.getAll(key).filter((value): value is string => typeof value === 'string');
}

function initialError(error: unknown) {
  return error instanceof CommerceError ? errorText(error) : 'دریافت اطلاعات دسترسی انجام نشد.';
}

function CapabilityChecklist({
  permissions,
  selected,
  name = 'capabilities',
}: {
  permissions: S['PermissionCatalogItem'][];
  selected: string[];
  name?: string;
}) {
  const groups = useMemo(() => {
    const grouped = new Map<string, S['PermissionCatalogItem'][]>();
    for (const permission of permissions) {
      const group = permission.code.split('.')[0] ?? 'other';
      grouped.set(group, [...(grouped.get(group) ?? []), permission]);
    }
    return [...grouped.entries()];
  }, [permissions]);
  return (
    <div className="access-capability-groups">
      {groups.map(([group, items]) => (
        <fieldset key={group} className="access-capability-group">
          <legend>{group}</legend>
          {items.map((permission) => (
            <label key={permission.code} className="checkbox-row access-capability">
              <input
                type="checkbox"
                name={name}
                value={permission.code}
                defaultChecked={selected.includes(permission.code)}
              />
              <span>
                <b dir="ltr">{permission.code}</b>
                <small>{permission.description}</small>
              </span>
            </label>
          ))}
        </fieldset>
      ))}
    </div>
  );
}

export function AccessControl({ capabilities }: { capabilities: string[] }) {
  const canStaffRead = capabilities.includes('staff.read');
  const canStaffManage = capabilities.includes('staff.manage');
  const canAssign = capabilities.includes('staff.roles.assign');
  const canRoleRead = capabilities.includes('role.read');
  const canRoleManage = capabilities.includes('role.manage');
  const [staff, setStaff] = useState<S['StaffAccessView'][]>([]);
  const [roles, setRoles] = useState<S['AdminRoleView'][]>([]);
  const [permissions, setPermissions] = useState<S['PermissionCatalogItem'][]>([]);
  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [selectedRoleId, setSelectedRoleId] = useState('');
  const [error, setError] = useState('');

  const selectedStaff = staff.find((item) => item.id === selectedStaffId);
  const selectedRole = roles.find((item) => item.id === selectedRoleId);

  async function load() {
    setError('');
    try {
      const [staffPage, rolePage, permissionCatalog] = await Promise.all([
        canStaffRead ? api.call('admin.staff.list', { query: { limit: 100 } }) : null,
        canRoleRead ? api.call('admin.role.list', { query: { limit: 100 } }) : null,
        canRoleRead ? api.call('admin.permission.list') : null,
      ]);
      if (staffPage) {
        setStaff(staffPage.items);
        setSelectedStaffId((current) =>
          staffPage.items.some((item) => item.id === current)
            ? current
            : (staffPage.items[0]?.id ?? ''),
        );
      }
      if (rolePage) {
        setRoles(rolePage.items);
        setSelectedRoleId((current) =>
          rolePage.items.some((item) => item.id === current)
            ? current
            : (rolePage.items[0]?.id ?? ''),
        );
      }
      if (permissionCatalog) setPermissions(permissionCatalog.items);
    } catch (failure) {
      setError(initialError(failure));
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function refreshStaff(id: string) {
    const value = await api.call('admin.staff.get', { params: { id } });
    setStaff((items) => items.map((item) => (item.id === id ? value : item)));
  }

  async function refreshRole(id: string) {
    const value = await api.call('admin.role.get', { params: { id } });
    setRoles((items) => items.map((item) => (item.id === id ? value : item)));
  }

  return (
    <div className="access-control">
      <div className="page-header">
        <div>
          <h1>کاربران و نقش‌ها</h1>
          <p>
            مدیریت Staff، Role و Capability با اعمال محدودیت grant scope، ثبت Audit و ابطال Session
            بعد از غیرفعال‌سازی.
          </p>
        </div>
        <button type="button" onClick={() => void load()}>
          تازه‌سازی
        </button>
      </div>

      <div className="info-banner">
        ایجاد Staff جدید همچنان از مسیر controlled provisioning انجام می‌شود تا enrollment و
        recovery مربوط به MFA به یک فرم عمومی مرورگر تبدیل نشود. این صفحه مدیریت دسترسی Staffهای
        provision‌شده را انجام می‌دهد.
      </div>

      {error && <p role="alert">{error}</p>}

      <div className="access-summary-grid">
        <article className="metric-card">
          <p>Staff ثبت‌شده</p>
          <strong>{new Intl.NumberFormat('fa-IR').format(staff.length)}</strong>
          <small>{staff.filter((item) => item.status === 'active').length} فعال</small>
        </article>
        <article className="metric-card">
          <p>Role</p>
          <strong>{new Intl.NumberFormat('fa-IR').format(roles.length)}</strong>
          <small>{roles.filter((item) => item.status === 'active').length} فعال</small>
        </article>
        <article className="metric-card">
          <p>Capability catalog</p>
          <strong>{new Intl.NumberFormat('fa-IR').format(permissions.length)}</strong>
          <small>منبع مجاز سمت Backend</small>
        </article>
      </div>

      {canStaffRead && (
        <section className="panel-card">
          <div className="panel-card__heading">
            <div>
              <h2>Staff</h2>
              <p>Roleها و Capability مؤثر هر کاربر از داده‌ی واقعی Authorization محاسبه می‌شوند.</p>
            </div>
          </div>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>نام</th>
                  <th>وضعیت</th>
                  <th>Roleها</th>
                  <th>Capability</th>
                  <th>عملیات</th>
                </tr>
              </thead>
              <tbody>
                {staff.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <b>{item.displayName}</b>
                      <small dir="ltr">{item.principalId}</small>
                    </td>
                    <td>
                      <span className={'status-badge status-badge--' + item.status}>
                        {item.status === 'active' ? 'فعال' : 'غیرفعال'}
                      </span>
                    </td>
                    <td>{item.roles.map((role) => role.name).join('، ') || 'بدون Role'}</td>
                    <td>{new Intl.NumberFormat('fa-IR').format(item.capabilities.length)}</td>
                    <td>
                      <button
                        type="button"
                        className="table-action"
                        onClick={() => setSelectedStaffId(item.id)}
                      >
                        مدیریت دسترسی
                      </button>
                    </td>
                  </tr>
                ))}
                {!staff.length && (
                  <tr>
                    <td colSpan={5} className="table-empty">
                      Staffی برای نمایش وجود ندارد.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {selectedStaff && (canStaffManage || canAssign) && (
        <section className="panel-card access-editor">
          <div className="panel-card__heading">
            <div>
              <h2>مدیریت {selectedStaff.displayName}</h2>
              <p dir="ltr">{selectedStaff.principalId}</p>
            </div>
            <span className={'status-badge status-badge--' + selectedStaff.status}>
              {selectedStaff.status}
            </span>
          </div>

          {canStaffManage && selectedStaff.status === 'active' && (
            <ActionForm
              label="ذخیره نام نمایشی"
              className="editor-form editor-form--compact"
              action={async (data) => {
                await api.call('admin.staff.update', {
                  params: { id: selectedStaff.id },
                  version: selectedStaff.version,
                  body: {
                    displayName: formText(data, 'displayName'),
                    reason: formText(data, 'reason'),
                  },
                });
                await refreshStaff(selectedStaff.id);
              }}
            >
              <div className="form-grid">
                <Field
                  name="displayName"
                  label="نام نمایشی"
                  defaultValue={selectedStaff.displayName}
                />
                <Field name="reason" label="دلیل تغییر" />
              </div>
            </ActionForm>
          )}

          {canAssign && selectedStaff.status === 'active' && (
            <ActionForm
              key={'roles-' + selectedStaff.id + '-' + selectedStaff.version}
              label="ذخیره Roleها"
              className="editor-form editor-form--compact"
              action={async (data) => {
                await api.call('admin.staff.roles', {
                  params: { id: selectedStaff.id },
                  version: selectedStaff.version,
                  body: {
                    roleIds: formStrings(data, 'roleIds'),
                    reason: formText(data, 'reason'),
                  },
                });
                await refreshStaff(selectedStaff.id);
              }}
            >
              <div className="access-role-options">
                {roles
                  .filter((role) => role.status === 'active')
                  .map((role) => (
                    <label className="checkbox-row" key={role.id}>
                      <input
                        type="checkbox"
                        name="roleIds"
                        value={role.id}
                        defaultChecked={selectedStaff.roles.some((value) => value.id === role.id)}
                      />
                      <span>
                        <b>{role.name}</b>
                        <small dir="ltr">{role.code}</small>
                      </span>
                    </label>
                  ))}
              </div>
              <Field name="reason" label="دلیل تغییر Role" />
            </ActionForm>
          )}

          {canStaffManage && selectedStaff.status === 'active' && (
            <ActionForm
              label="غیرفعال‌سازی Staff"
              className="editor-form editor-form--compact destructive-action-form"
              action={async (data) => {
                await api.call('admin.staff.disable', {
                  params: { id: selectedStaff.id },
                  version: selectedStaff.version,
                  body: { reason: formText(data, 'reason') },
                });
                await refreshStaff(selectedStaff.id);
              }}
            >
              <p>تمام Sessionهای فعال این Staff با موفقیت عملیات revoke می‌شوند.</p>
              <Field name="reason" label="دلیل غیرفعال‌سازی" />
            </ActionForm>
          )}
        </section>
      )}

      {canRoleRead && (
        <section className="panel-card">
          <div className="panel-card__heading">
            <div>
              <h2>Roleها</h2>
              <p>Role فقط از Capabilityهای ثبت‌شده در catalog تشکیل می‌شود.</p>
            </div>
          </div>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Role</th>
                  <th>وضعیت</th>
                  <th>Capability</th>
                  <th>Staff فعال</th>
                  <th>عملیات</th>
                </tr>
              </thead>
              <tbody>
                {roles.map((role) => (
                  <tr key={role.id}>
                    <td>
                      <b>{role.name}</b>
                      <small dir="ltr">{role.code}</small>
                    </td>
                    <td>
                      <span className={'status-badge status-badge--' + role.status}>
                        {role.status === 'active' ? 'فعال' : 'بازنشسته'}
                      </span>
                    </td>
                    <td>{new Intl.NumberFormat('fa-IR').format(role.capabilities.length)}</td>
                    <td>{new Intl.NumberFormat('fa-IR').format(role.assignedStaffCount)}</td>
                    <td>
                      <button
                        type="button"
                        className="table-action"
                        onClick={() => setSelectedRoleId(role.id)}
                      >
                        مشاهده / ویرایش
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {canRoleManage && (
        <section className="panel-card">
          <div className="panel-card__heading">
            <div>
              <h2>ایجاد Role</h2>
              <p>Backend اجازه اعطای Capability خارج از grant scope اپراتور را نمی‌دهد.</p>
            </div>
          </div>
          <ActionForm
            label="ایجاد Role"
            className="editor-form"
            action={async (data) => {
              const created = await api.call('admin.role.create', {
                body: {
                  code: formText(data, 'code'),
                  name: formText(data, 'name'),
                  capabilities: formStrings(data, 'capabilities'),
                  reason: formText(data, 'reason'),
                },
              });
              setRoles((items) => [...items, created].sort((a, b) => a.code.localeCompare(b.code)));
              setSelectedRoleId(created.id);
            }}
          >
            <div className="form-grid">
              <Field name="code" label="کد Role" />
              <Field name="name" label="نام Role" />
              <Field name="reason" label="دلیل ایجاد" />
            </div>
            <CapabilityChecklist permissions={permissions} selected={[]} />
          </ActionForm>
        </section>
      )}

      {selectedRole && canRoleManage && selectedRole.status === 'active' && (
        <section className="panel-card access-editor">
          <div className="panel-card__heading">
            <div>
              <h2>ویرایش {selectedRole.name}</h2>
              <p dir="ltr">{selectedRole.code}</p>
            </div>
            <span>
              {new Intl.NumberFormat('fa-IR').format(selectedRole.assignedStaffCount)} Staff
            </span>
          </div>
          <ActionForm
            key={'role-' + selectedRole.id + '-' + selectedRole.version}
            label="ذخیره Role"
            className="editor-form"
            action={async (data) => {
              await api.call('admin.role.update', {
                params: { id: selectedRole.id },
                version: selectedRole.version,
                body: {
                  name: formText(data, 'name'),
                  capabilities: formStrings(data, 'capabilities'),
                  reason: formText(data, 'reason'),
                },
              });
              await refreshRole(selectedRole.id);
              await load();
            }}
          >
            <div className="form-grid">
              <Field name="name" label="نام Role" defaultValue={selectedRole.name} />
              <Field name="reason" label="دلیل تغییر" />
            </div>
            <CapabilityChecklist permissions={permissions} selected={selectedRole.capabilities} />
          </ActionForm>
          <ActionForm
            label="بازنشسته کردن Role"
            className="editor-form editor-form--compact destructive-action-form"
            action={async (data) => {
              await api.call('admin.role.retire', {
                params: { id: selectedRole.id },
                version: selectedRole.version,
                body: { reason: formText(data, 'reason') },
              });
              await load();
            }}
          >
            <p>Role دارای Staff فعال قابل بازنشسته‌سازی نیست؛ ابتدا تخصیص‌ها را حذف کنید.</p>
            <Field name="reason" label="دلیل بازنشسته‌سازی" />
          </ActionForm>
        </section>
      )}
    </div>
  );
}
