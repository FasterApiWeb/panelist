// Read at build time: the project owns no mailbox on its own domain, so the address is configured per deployment.
const CONTACT_EMAIL = process.env.CONTACT_EMAIL?.trim();

export function ContactEmail({ className }: { className?: string }) {
  if (!CONTACT_EMAIL) {
    return <span className={className}>our contact address (coming soon)</span>;
  }
  return (
    <a href={`mailto:${CONTACT_EMAIL}`} className={className}>
      {CONTACT_EMAIL}
    </a>
  );
}
