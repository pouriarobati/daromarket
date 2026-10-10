import type { ContactDirectory, ContactGroup, DirectoryMember } from './niksms-directory.js';

const niksmsOrigin = 'https://niksms.com';
const maxResponseCharacters = 5_000_000;

type JsonObject = Record<string, unknown>;

function object(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function positiveId(value: unknown): number {
  const id = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error('niksms_invalid_identifier');
  return id;
}

function list(value: unknown): readonly JsonObject[] {
  if (!Array.isArray(value) || !value.every(object)) throw new Error('niksms_invalid_list');
  return value;
}

export interface NikSmsDirectoryOptions {
  username: string;
  password: string;
  timeoutMs: number;
  fetchImpl?: typeof fetch;
}

/**
 * First-party transport derived from NikSms.Library.NetCore 1.1.0:
 * POST https://niksms.com/api/v2/contact/... with application/json,
 * lowercase username/password, and PascalCase contact fields.
 * Never log credentials, payloads, numbers or provider error bodies.
 */
export class NikSmsHttpDirectory implements ContactDirectory {
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly options: NikSmsDirectoryOptions) {
    if (!options.username || !options.password || !Number.isSafeInteger(options.timeoutMs))
      throw new Error('niksms_invalid_configuration');
    if (options.timeoutMs < 500 || options.timeoutMs > 15000)
      throw new Error('niksms_invalid_configuration');
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  private async request(path: string, params: JsonObject = {}): Promise<unknown> {
    let response: Response;
    try {
      response = await this.fetchImpl(niksmsOrigin + path, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          ...params,
          username: this.options.username,
          password: this.options.password,
        }),
        signal: AbortSignal.timeout(this.options.timeoutMs),
        redirect: 'error',
        cache: 'no-store',
      });
    } catch {
      throw new Error('niksms_transport_failed');
    }
    if (!response.ok) throw new Error('niksms_http_failed');
    const length = Number(response.headers.get('content-length') ?? 0);
    if (length > maxResponseCharacters) throw new Error('niksms_response_too_large');
    let text: string;
    try {
      text = await response.text();
    } catch {
      throw new Error('niksms_response_failed');
    }
    if (text.length > maxResponseCharacters) throw new Error('niksms_response_too_large');

    let envelope: unknown;
    try {
      envelope = JSON.parse(text) as unknown;
    } catch {
      throw new Error('niksms_invalid_json');
    }
    // The provider's LibOperationResultStatus.Success is enum value 4.
    if (!object(envelope) || envelope['Status'] !== 4) throw new Error('niksms_provider_rejected');
    return envelope['Data'];
  }

  async listGroups(): Promise<readonly ContactGroup[]> {
    const groups = list(await this.request('/api/v2/contact/group/list'));
    return groups.map((item) => {
      const name = item['Name'];
      if (typeof name !== 'string') throw new Error('niksms_invalid_group');
      return { id: positiveId(item['Id']), name };
    });
  }

  async listMembers(groupId: number): Promise<readonly DirectoryMember[]> {
    positiveId(groupId);
    const members = list(await this.request('/api/v2/contact/member/list', { GroupId: groupId }));
    return members.map((item) => {
      const mobile = item['Mobile'];
      const fullName = item['FullName'];
      if (typeof mobile !== 'string') throw new Error('niksms_invalid_member');
      if (fullName !== undefined && fullName !== null && typeof fullName !== 'string')
        throw new Error('niksms_invalid_member');
      return typeof fullName === 'string' ? { mobile, fullName } : { mobile };
    });
  }

  async createMember(groupId: number, member: DirectoryMember): Promise<void> {
    positiveId(groupId);
    const mobile = member.mobile;
    if (typeof mobile !== 'string' || !/^09[0-9]{9}$/.test(mobile))
      throw new Error('niksms_invalid_member');
    const fullName = member.fullName?.trim();
    await this.request('/api/v2/contact/member/create', {
      GroupId: groupId,
      Mobile: mobile,
      ...(fullName ? { FullName: fullName } : {}),
    });
  }
}
