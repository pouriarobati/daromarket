export type UrlTargetKind = 'internal' | 'external';

export function assertLinkTarget(value: string, kind: UrlTargetKind, optional = false): void {
  const target = value.trim();
  if (!target && optional) return;
  if (kind === 'internal') {
    if (
      !target.startsWith('/') ||
      target.startsWith('//') ||
      target.includes('\\') ||
      /[\u0000-\u001f\u007f]/.test(target)
    )
      throw new Error('مسیر داخلی باید با / شروع شود و معتبر باشد.');
    return;
  }
  let url: URL;
  try {
    url = new URL(target);
  } catch {
    throw new Error('لطفاً یک آدرس HTTPS معتبر وارد کنید.');
  }
  if (
    target.length > 2000 ||
    url.protocol !== 'https:' ||
    !url.hostname ||
    url.username ||
    url.password ||
    url.hostname === 'localhost' ||
    url.hostname.endsWith('.localhost') ||
    /[\s\\]/.test(target)
  )
    throw new Error('لینک خارجی باید HTTPS و فاقد اطلاعات ورود در آدرس باشد.');
}

export function UrlTargetPicker({
  kind,
  onKindChange,
  value,
  onValueChange,
  openInNewTab,
  onOpenInNewTab,
  allowInternal = true,
  optional = false,
  name = 'targetPath',
}: {
  kind: UrlTargetKind;
  onKindChange: (value: UrlTargetKind) => void;
  value: string;
  onValueChange: (value: string) => void;
  openInNewTab: boolean;
  onOpenInNewTab: (value: boolean) => void;
  allowInternal?: boolean;
  optional?: boolean;
  name?: string;
}) {
  return (
    <div className="source-picker">
      {allowInternal && (
        <label>
          نوع لینک
          <select
            value={kind}
            onChange={(event) => {
              onKindChange(event.target.value as UrlTargetKind);
              onValueChange('');
              onOpenInNewTab(event.target.value === 'external');
            }}
          >
            <option value="internal">مسیر داخلی دارومارکت</option>
            <option value="external">لینک خارجی</option>
          </select>
        </label>
      )}
      <label>
        {kind === 'external' ? 'آدرس لینک خارجی' : 'مسیر داخلی'}
        <input
          dir="ltr"
          name={name}
          type={kind === 'external' ? 'url' : 'text'}
          value={value}
          onChange={(event) => onValueChange(event.target.value)}
          placeholder={kind === 'external' ? 'https://example.com/' : '/category/example/'}
          required={!optional}
          maxLength={2000}
        />
        <small>
          {kind === 'external'
            ? 'برای امنیت و اعتماد کاربران فقط آدرس HTTPS پذیرفته می‌شود.'
            : 'برای بنر بدون لینک می‌توانید این فیلد را خالی بگذارید.'}
        </small>
      </label>
      {kind === 'external' && (
        <label className="checkbox-line">
          <input
            type="checkbox"
            checked={openInNewTab}
            onChange={(event) => onOpenInNewTab(event.target.checked)}
          />
          باز شدن در تب جدید
        </label>
      )}
    </div>
  );
}
