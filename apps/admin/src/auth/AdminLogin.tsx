import { useState } from 'react';
import type { components } from '@daromarket/api-client';
import { ActionForm, Field } from '../forms/ActionForm.js';
import { api } from '../api.js';
import { formText as text } from '../form.js';

export function AdminLogin({
  onAuthenticated,
}: {
  onAuthenticated: (session: components['schemas']['SessionView']) => void;
}) {
  const [challenge, setChallenge] = useState<string | null>(null);
  return (
    <main>
      <h1>Daromarket Admin</h1>
      <p>ورود کارکنان</p>
      {!challenge ? (
        <ActionForm
          label="ادامه ورود"
          action={async (data) => {
            await api.csrf();
            const r = await api.call('admin.identity.challenge', {
              body: {
                identifier: text(data, 'identifier'),
                password:
                  typeof data.get('password') === 'string' ? (data.get('password') as string) : '',
              },
            });
            if (r.nextAction === 'complete_password_login') {
              const s = await api.call('admin.identity.verify', {
                body: { challengeId: r.challengeId },
              });
              await api.csrf();
              onAuthenticated(s);
              setChallenge(null);
            } else setChallenge(r.challengeId);
          }}
        >
          <Field name="identifier" label="شناسه کاربری" />
          <label>
            گذرواژه
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
              maxLength={1024}
            />
          </label>
        </ActionForm>
      ) : (
        <ActionForm
          label="تأیید کد"
          action={async (data) => {
            const s = await api.call('admin.identity.verify', {
              body: { challengeId: challenge, totp: text(data, 'totp') },
            });
            await api.csrf();
            onAuthenticated(s);
          }}
        >
          <label>
            کد یک‌بارمصرف
            <input
              name="totp"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              required
              maxLength={6}
            />
          </label>
        </ActionForm>
      )}
    </main>
  );
}
