import Link from 'next/link';

/** Shown on the five screens that run on the older agreement-based engine. That engine keeps its own books: nothing posted here appears in the
 *  dashboard, Accounts, Due & Collection or any party statement, and nothing posted there appears here. Kept so historical records stay reachable. */
export function LegacyNotice({replacedBy, href}: {replacedBy: string; href: string}) {
  return (
    <div role="note" style={{background: '#fffbeb', border: '1px solid #fde68a', color: '#92400e', borderRadius: 10, padding: '10px 14px', fontSize: 12.5, marginBottom: 12}}>
      <b>Legacy screen (older agreement engine).</b> Figures here are kept for historical reference and are <b>not</b> part of the dashboard, Accounts or Due &amp; Collection totals.
      For new work use <Link href={href} style={{fontWeight: 700, textDecoration: 'underline'}}>{replacedBy}</Link>. Please do not record the same payment in both places.
    </div>
  );
}
