export interface SmsConfig {
  provider: string; keyConfigured: boolean; keySource: 'environment' | 'database' | 'none'; senderId: string;
  enabled: boolean; mode: 'disabled' | 'test' | 'live'; effectiveMode: 'disabled' | 'test' | 'live';
  testRecipient: string; testRouting: 'redirect' | 'approved'; approvedNumbers: string[]; liveAllowedByServer: boolean; liveConfirmedAt: string | null; livePhrase: string;
  maxRequests: number; requestsUsed: number; remaining: number; balance: string;
  connection: { status: 'not_checked' | 'connected' | 'failed'; checkedAt: string | null; message: string };
}
