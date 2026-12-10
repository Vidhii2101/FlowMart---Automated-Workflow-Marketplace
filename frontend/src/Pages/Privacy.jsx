import { Link } from "react-router-dom";
import LegalPage, { ContactLine, Detail } from "../Components/LegalPage";
import { BUSINESS } from "../config/legal";

const list = "list-disc space-y-1.5 pl-5";

export default function Privacy() {
  return (
    <LegalPage
      title="Privacy Policy"
      intro={<>This policy explains what personal data FlowMart collects, why, and the choices you have. FlowMart is operated by <Detail value={BUSINESS.name} />, which is responsible for your data.</>}
      sections={[
        {
          title: "What we collect",
          body: (
            <>
              <p><strong>Account details.</strong> Your name and email address. Your password is stored only in hashed form; we can't read it. If you sign in with Google, we receive your name, email and Google account ID from Google.</p>
              <p><strong>Workflow setup and runs.</strong> The details you enter to set up a workflow, which apps you've connected, and a record of each run: when it ran, the steps it took, and its result.</p>
              <p><strong>Payments and credits.</strong> Order amounts and status, Razorpay order and payment IDs, the payment method type (for example UPI or card), and your credit history. <strong>We never see or store your card, UPI or bank details</strong>; Razorpay handles those.</p>
              <p><strong>Messages.</strong> What you send us through the contact form, and your email if you subscribe to our newsletter.</p>
              <p><strong>Security codes.</strong> Email verification links, password reset links and one-time login codes. We store these only in hashed form, and they expire.</p>
            </>
          ),
        },
        {
          title: "Connected apps",
          body: (
            <>
              <p>When you connect an app such as Gmail or Google Drive, you sign in to that app directly and approve access. The connection is managed by our provider Composio; <strong>FlowMart never receives your password for those apps</strong>.</p>
              <p>When a workflow runs, it reads and acts on data in your connected apps only as needed to complete that workflow. We keep the run's steps and result, not copies of your emails or files. You can remove FlowMart's access at any time from that app's own account settings (for Google, under Google Account → Security → Your connections to third-party apps), or ask us to disconnect it.</p>
            </>
          ),
        },
        {
          title: "How we use your data",
          body: (
            <ul className={list}>
              <li>to create and secure your account, including email verification and login codes;</li>
              <li>to run the workflows you start and show you their results;</li>
              <li>to process payments, add credits and keep purchase records;</li>
              <li>to reply to your messages and send emails about your account; and</li>
              <li>to send our newsletter if you subscribed (you can unsubscribe at any time).</li>
            </ul>
          ),
        },
        {
          title: "Who we share it with",
          body: (
            <>
              <p>We don't sell your personal data. We share it only with the services that help us run FlowMart, and only what they need:</p>
              <ul className={list}>
                <li><strong>Razorpay</strong>: to process payments.</li>
                <li><strong>Google</strong>: if you choose to sign in with Google.</li>
                <li><strong>Composio</strong>: to connect your apps and carry out workflow actions in them.</li>
                <li><strong>AI model providers</strong> (through OpenRouter): to carry out workflow instructions. The workflow's instructions, your inputs and the data it handles during a run are sent to the AI model.</li>
                <li><strong>Our email provider</strong>: to send account emails.</li>
                <li><strong>Hosting providers</strong>: to store our data and run our servers.</li>
              </ul>
              <p>We may also share data where the law requires it.</p>
            </>
          ),
        },
        {
          title: "Cookies and browser storage",
          body: (
            <p>We don't use advertising or tracking cookies. To keep you logged in, your browser stores your login token, in local storage if you tick "Remember me" and otherwise in session storage, which is cleared when you close the browser. Logging out removes it.</p>
          ),
        },
        {
          title: "How long we keep data",
          body: (
            <p>We keep your account data while your account is open. Payment and purchase records are kept as long as the law requires for accounting and tax. Verification and reset links and login codes expire within minutes to hours and can't be used afterwards. When you close your account, we delete or anonymise your personal data unless we must keep it by law.</p>
          ),
        },
        {
          title: "Security",
          body: (
            <p>We protect your account with email verification, a one-time code at each login, and hashed passwords and codes. Connections to FlowMart should use encryption (HTTPS). No system is perfectly secure, so keep your password and login codes private.</p>
          ),
        },
        {
          title: "Your rights",
          body: (
            <>
              <p>You can:</p>
              <ul className={list}>
                <li>see and update your name and email on your <Link to="/profile" className="text-flowlime hover:underline">Profile</Link> page;</li>
                <li>remove FlowMart's access to a connected app at any time;</li>
                <li>ask us for a copy of your data, or to correct or delete it; and</li>
                <li>withdraw consent, for example by unsubscribing from the newsletter.</li>
              </ul>
              <p>To make a request, <ContactLine /> These rights include those under India's Digital Personal Data Protection Act, 2023, where it applies.</p>
            </>
          ),
        },
        {
          title: "Children",
          body: <p>FlowMart is not meant for children, and we don't knowingly collect data from anyone under 18.</p>,
        },
        {
          title: "Changes to this policy",
          body: <p>We may update this policy. We'll change the "Last updated" date above, and for significant changes we'll tell you by email or on the site.</p>,
        },
        {
          title: "Contact",
          body: (
            <p>Questions or requests about your data? <ContactLine /> You can also write to us at <Detail value={BUSINESS.address} />.</p>
          ),
        },
      ]}
    />
  );
}
