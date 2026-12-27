import Head from "next/head";

export default function ExpenseTracking() {
  return (
    <>
      <Head>
        <title>Business Expense Tracking | SharpsSignal</title>
        <meta name="robots" content="noindex,nofollow" />
      </Head>
      <main>
        <p className="label">SharpsSignal / Internal tools</p>
        <h1>Business Expense Tracking</h1>
        <p>
          The business owner uses this private tool to find invoices in two
          authorized Gmail mailboxes and review expenses. Gmail access is read-only.
          There is no public enrollment.
        </p>
        <nav aria-label="On this page">
          <a href="#privacy">Privacy</a>
          <a href="#terms">Terms of use</a>
        </nav>
        <section id="privacy">
          <h2>Privacy</h2>
          <p>
            A scheduled GitHub Actions workflow searches Gmail for vendor emails
            and reads matching messages. It extracts billing details for review
            and stores them in private business records in Supabase. Records
            include amounts, dates, subjects, message IDs and links back to the
            source messages. Telegram receives operational status updates.
          </p>
          <p>
            The tool cannot edit or send email. The owner can revoke access for
            each mailbox in <a href="https://myaccount.google.com/connections">Google Account connections</a>.
            Revoking access stops future reads for that account. It does not
            delete records already saved.
          </p>
        </section>
        <section id="terms">
          <h2>Terms of use</h2>
          <p>
            Only the business owner may use the tool, and only for invoice
            reconciliation and expense review in the two authorized mailboxes.
            The owner should check extracted details against the original
            vendor invoice before relying on them.
          </p>
        </section>
        <footer>
          For questions about access or requests to delete saved records,
          contact <a href="mailto:sharpssignal@gmail.com">sharpssignal@gmail.com</a>.
        </footer>
      </main>
      <style jsx>{`
        :global(body) { background: #0e1928; }
        main { max-width: 720px; padding: clamp(32px, 7vw, 80px) 22px; margin: auto;
          color: #e5edf7; font: 17px/1.7 system-ui, sans-serif; overflow-wrap: anywhere; }
        .label { color: #87e4cd; font-weight: 650; font-size: 14px; }
        h1, h2 { line-height: 1.15; margin: 0 0 20px; color: white; }
        h1 { font-size: clamp(34px, 6vw, 50px); letter-spacing: -.03em; }
        h2 { font-size: 25px; }
        p { margin: 0 0 18px; }
        a { color: #87e4cd; text-decoration: underline; text-underline-offset: 4px; }
        nav { display: flex; gap: 24px; }
        section, footer { margin-top: 30px; padding-top: 26px; border-top: 1px solid #415266; }
        footer { background: transparent; font-size: 16px; }
      `}</style>
    </>
  );
}

ExpenseTracking.standalone = true;
