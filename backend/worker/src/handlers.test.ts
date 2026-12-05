import { WhatsAppProviderError, type Database, type WhatsAppProvider } from '@inmogest/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { createHandlers, JobError, type JobContext } from './handlers.ts';

function fakes() {
  const query = {
    select: () => query,
    eq: () => query,
    maybeSingle: async () => ({
      data: { id: 'm1', organization_id: 'org', external_id: 'EXT', media_mime: 'image/jpeg', media_status: 'pending', whatsapp_connections: { instance_name: 'ip_1' } },
      error: null,
    }),
  };
  const rpc = vi.fn(async () => ({ error: null }));
  const client = { from: () => query, rpc } as unknown as SupabaseClient<Database>;
  const provider = { downloadMedia: vi.fn(async () => Promise.reject(new WhatsAppProviderError('provider_unreachable'))) } as unknown as WhatsAppProvider;
  return { rpc, handlers: createHandlers({ client, provider }) };
}

const context = (attempt: number): JobContext => ({ jobId: 'j1', organizationId: 'org', attempt, maxAttempts: 3, logger: () => undefined });

describe('whatsapp.media', () => {
  it('mientras queden intentos, el adjunto sigue pendiente', async () => {
    const { handlers, rpc } = fakes();
    await expect(handlers['whatsapp.media']({ message_id: 'm1' }, context(2))).rejects.toBeInstanceOf(JobError);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('en el último intento lo marca como no disponible', async () => {
    const { handlers, rpc } = fakes();
    await expect(handlers['whatsapp.media']({ message_id: 'm1' }, context(3))).rejects.toBeInstanceOf(JobError);
    expect(rpc).toHaveBeenCalledWith('whatsapp_set_message_media', { p_message_id: 'm1', p_media_status: 'failed' });
  });
});
