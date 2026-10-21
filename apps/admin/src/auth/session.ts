import { CommerceError, type components } from '@daromarket/api-client';
type Session = components['schemas']['SessionView'];
export type AdminSessionState =
  | { status: 'loading' }
  | { status: 'authenticated'; session: Session }
  | { status: 'unauthenticated' }
  | { status: 'error' };
export async function loadAdminSession(
  readSession: () => Promise<Session>,
  csrf: () => Promise<unknown>,
): Promise<Exclude<AdminSessionState, { status: 'loading' }>> {
  let session: Session;
  try {
    session = await readSession();
  } catch (error) {
    return error instanceof CommerceError && error.status === 401
      ? { status: 'unauthenticated' }
      : { status: 'error' };
  }
  try {
    await csrf();
    return { status: 'authenticated', session };
  } catch {
    return { status: 'error' };
  }
}
