export interface SmsConfig {
  provider: string; keyConfigured: boolean; keySource: 'environment' | 'database' | 'none'; senderId: string;
  enabled: boolean; mode: 'disabled' | 'test' | 'live'; effectiveMode: 'disabled' | 'test' | 'live';
  testRecipient: string; notifyClientBooking: boolean; notifyDriverAssignment: boolean;
  liveAllowedByServer: boolean; liveConfirmedAt: string | null; livePhrase: string;
  clientTemplate: string; driverTemplate: string; defaultTemplates: { client: string; driver: string }; placeholders: string[];
  maxRequests: number; requestsUsed: number; remaining: number; balance: string;
  connection: { status: 'not_checked' | 'connected' | 'failed'; checkedAt: string | null; message: string };
}

export interface SmsRow {
  id: number; createdAt: string; event: string; dutyId: string; recipientType: string; recipientName: string;
  intendedNumber: string; recipient: string; mode: string; message: string; state: string;
  status: 'skipped' | 'failed' | 'delivered' | 'submitted' | 'unknown'; requestId: string; apiMsg: string; error: string;
  deliveryState: string; deliveryRaw: string; deliveryCheckedAt: string | null;
}

export const EVENT_LABEL: Record<string, string> = {
  client_booking: 'Client Booking Confirmation',
  driver_assignment: 'Driver Duty Assignment',
  test: 'Test SMS',
  duty_created: 'New duty (test phase)',
};

// "submitted" is never "delivered": each state is named for what is actually known.
export const STATUS_LABEL: Record<SmsRow['status'], { label: string; cls: string }> = {
  delivered: { label: 'Delivered', cls: 'bg-emerald-100 text-emerald-700' },
  submitted: { label: 'Submitted · handed to carrier, delivery not confirmed', cls: 'bg-blue-100 text-blue-700' },
  unknown: { label: 'Submitted · delivery status unknown', cls: 'bg-amber-100 text-amber-800' },
  failed: { label: 'Failed', cls: 'bg-red-100 text-red-700' },
  skipped: { label: 'Skipped (not sent)', cls: 'bg-slate-100 text-slate-700' },
};
