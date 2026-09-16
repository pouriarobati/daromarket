// Test-only semantic examples. This module is never imported by an application route.
import { Button, IconButton } from '../src/ui/Button.js';
import { Checkbox, Fieldset, Input, Radio, Select } from '../src/ui/Fields.js';
import { Alert, EmptyState, ErrorState, LoadingIndicator, Skeleton } from '../src/ui/Feedback.js';

export function UiFixture() {
  return (
    <main className="ui-container ui-stack">
      <h1>آزمایش پایه‌های رابط کاربری</h1>
      <p className="ui-prose">
        متن فارسی با نیم‌فاصله و شناسهٔ{' '}
        <bdi dir="ltr" className="ui-code">
          SKU-00012/AB(34)
        </bdi>{' '}
        در کنار متن.
      </p>
      <p>
        <bdi dir="ltr" className="ui-number">
          ۹۰٬۰۷۱٬۹۹۲٬۵۴۷٬۴۰۹٬۹۳۰
        </bdi>{' '}
        ریال
      </p>
      <div className="ui-cluster" data-testid="buttons">
        <Button id="primary">ادامه</Button>
        <Button id="secondary" variant="secondary">
          بازگشت
        </Button>
        <Button id="quiet" variant="quiet">
          بستن
        </Button>
        <Button id="danger" variant="danger">
          حذف
        </Button>
        <Button id="disabled" disabled>
          غیرفعال
        </Button>
        <Button id="busy" loading>
          ذخیره
        </Button>
        <IconButton id="icon" label="بستن پنجره" variant="quiet">
          <svg width="20" height="20" viewBox="0 0 20 20">
            <path d="M4 4L16 16M16 4L4 16" stroke="currentColor" />
          </svg>
        </IconButton>
      </div>
      <Button id="long">
        متن طولانی برای بررسی خوانایی و شکستن سطر بدون حذف محتوا در نمایش کوچک
      </Button>
      <form className="ui-stack">
        <Input id="name" name="name" label="نام" required help="راهنمای مقدار ورودی" />
        <p id="extra">توضیح تکمیلی</p>
        <Input
          id="invalid"
          label="شناسه"
          dir="ltr"
          defaultValue="SKU-00012"
          error="مقدار را بررسی کنید."
          help="حروف و اعداد"
          aria-describedby="extra"
        />
        <Input id="readonly" label="فقط خواندنی" readOnly defaultValue="AB-001" />
        <Input id="disabled-input" label="ورودی غیرفعال" disabled />
        <Select id="select" label="انتخاب" defaultValue="a">
          <option value="a">گزینه اول</option>
          <option value="b">گزینه دوم</option>
        </Select>
        <Checkbox id="check" label="انتخاب مستقل" name="check" />
        <Checkbox id="disabled-check" label="انتخاب غیرفعال" disabled />
        <Fieldset legend="یک گزینه" className="ui-stack">
          <Radio id="radio-a" name="choice" value="a" label="گزینه الف" defaultChecked />
          <Radio id="radio-b" name="choice" value="b" label="گزینه ب" />
        </Fieldset>
      </form>
      <Alert>پیام اطلاع‌رسانی آزمایشی</Alert>
      <Alert tone="warning">پیام هشدار آزمایشی</Alert>
      <Alert tone="success" announcement="polite">
        تأیید آزمایشی
      </Alert>
      <ErrorState title="خطای آزمایشی" announcement="assertive">
        <p>مقدار را بررسی کنید.</p>
      </ErrorState>
      <EmptyState title="بدون داده">
        <p>توضیح وضعیت خالی</p>
      </EmptyState>
      <div aria-busy="true">
        <LoadingIndicator label="در حال بارگذاری" />
        <Skeleton inlineSize="100%" blockSize="3rem" />
      </div>
      <div className="ui-grid" data-testid="grid">
        {Array.from({ length: 5 }, (_, index) => (
          <div key={index} className="ui-surface">
            <h2 className="ui-type-subheading">متن آزمایشی {index + 1}</h2>
            <p>خوانایی متن فارسی در اندازه‌های مختلف</p>
          </div>
        ))}
      </div>
      <span className="ui-visually-hidden" id="hidden">
        توضیح کمکی
      </span>
    </main>
  );
}
