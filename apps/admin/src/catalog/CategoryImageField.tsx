import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { adminMediaUrl } from '../media-url.js';
import { uploadReadyMedia } from '../merchandising/AdminUi.js';

export async function categoryImageChange(data: FormData): Promise<string | null | undefined> {
  if (data.get('removeCategoryImage') === 'on') return null;
  const file = data.get('categoryImage');
  return file instanceof File && file.size ? uploadReadyMedia(file) : undefined;
}

export function CategoryImageField({
  capabilities,
  mediaAssetId,
}: {
  capabilities: string[];
  mediaAssetId?: string | null;
}) {
  const [file, setFile] = useState<File>();
  const [localUrl, setLocalUrl] = useState('');
  const [savedUrl, setSavedUrl] = useState('');
  const [remove, setRemove] = useState(false);
  const [previewError, setPreviewError] = useState(false);
  const canReadMedia = capabilities.includes('media.read');
  const canUpload =
    canReadMedia && capabilities.includes('media.upload') && capabilities.includes('media.manage');
  useEffect(() => {
    if (!file) {
      setLocalUrl('');
      return;
    }
    const url = URL.createObjectURL(file);
    setLocalUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  useEffect(() => {
    let current = true;
    setSavedUrl('');
    setPreviewError(false);
    if (mediaAssetId && canReadMedia) {
      void api.call('admin.media.get', { params: { id: mediaAssetId } }).then(
        (asset) => {
          if (!current) return;
          const derivative = asset.manifest?.derivatives[0];
          if (derivative) setSavedUrl(adminMediaUrl(derivative.url));
        },
        () => {
          if (current) setPreviewError(true);
        },
      );
    }
    return () => {
      current = false;
    };
  }, [mediaAssetId, canReadMedia]);
  return (
    <div className="category-image-field">
      <p>تصویر دسته‌بندی (اختیاری)</p>
      {!remove && (localUrl || savedUrl) && (
        <img
          src={localUrl || savedUrl}
          alt="پیش‌نمایش تصویر دسته‌بندی"
          width={120}
          height={120}
          style={{ objectFit: 'contain' }}
        />
      )}
      {previewError && (
        <p role="status">پیش‌نمایش دریافت نشد؛ تصویر ذخیره‌شده همچنان حفظ می‌شود.</p>
      )}
      {canUpload && !remove && (
        <label>
          انتخاب تصویر دسته‌بندی
          <input
            type="file"
            name="categoryImage"
            accept="image/png,image/jpeg,image/webp"
            onChange={(event) => {
              const selected = event.currentTarget.files?.[0];
              const valid =
                !selected ||
                (['image/png', 'image/jpeg', 'image/webp'].includes(selected.type) &&
                  selected.size > 0 &&
                  selected.size <= 10485760);
              event.currentTarget.setCustomValidity(
                valid ? '' : 'فایل PNG، JPEG یا WebP با حجم حداکثر ۱۰ مگابایت انتخاب کنید.',
              );
              event.currentTarget.reportValidity();
              setFile(valid ? selected : undefined);
            }}
          />
          <small>PNG، JPEG یا WebP تا ۱۰ مگابایت. تصویر پس از ذخیره فرم اعمال می‌شود.</small>
        </label>
      )}
      {mediaAssetId && (
        <label>
          <input
            type="checkbox"
            name="removeCategoryImage"
            checked={remove}
            onChange={(event) => {
              setRemove(event.target.checked);
              setFile(undefined);
            }}
          />
          حذف تصویر فعلی هنگام ذخیره
        </label>
      )}
      {!canUpload && (
        <p className="muted">
          برای بارگذاری تصویر به دسترسی مشاهده، آپلود و مدیریت رسانه نیاز دارید.
        </p>
      )}
    </div>
  );
}
