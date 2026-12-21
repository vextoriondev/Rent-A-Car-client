import {Field, Input} from '@/components/features/finance/common';

export const emptyContact = {recipient_phone: '', recipient_email: ''};
type Contact = typeof emptyContact;

export function RecipientContact({value, onChange}: {value: Contact; onChange: (contact: Contact) => void}) {
  const {recipient_phone, recipient_email} = value;
  return (
    <fieldset className="col-span-full grid gap-3 rounded-lg border border-slate-200 p-3 sm:grid-cols-2">
      <legend className="px-1 text-xs font-semibold text-slate-700">Payment notifications (optional)</legend>
      <Field label="Recipient mobile">
        <Input inputMode="tel" autoComplete="off" placeholder="01XXXXXXXXX" maxLength={32} value={recipient_phone}
          onChange={e => onChange({recipient_phone: e.target.value, recipient_email})} />
      </Field>
      <Field label="Recipient email">
        <Input inputMode="email" autoComplete="off" placeholder="name@example.com" maxLength={254} value={recipient_email}
          onChange={e => onChange({recipient_phone, recipient_email: e.target.value})} />
      </Field>
      <p className="col-span-full text-xs text-slate-500">Enter only the payer’s or payee’s own details. Leave both blank for admin alerts only.</p>
    </fieldset>
  );
}
