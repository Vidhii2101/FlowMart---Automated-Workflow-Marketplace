import { Link } from "react-router-dom";
import LegalPage, { ContactLine, Detail } from "../Components/LegalPage";
import { BUSINESS, CREDITS } from "../config/legal";

const list = "list-disc space-y-1.5 pl-5";

export default function Terms() {
  return (
    <LegalPage
      title="Terms & Conditions"
      intro={<>These terms govern your use of FlowMart, a marketplace for ready-to-use automation workflows operated by <Detail value={BUSINESS.name} /> ("FlowMart", "we", "us"). By creating an account or using FlowMart, you agree to these terms.</>}
      sections={[
        {
          title: "Your account",
          body: (
            <ul className={list}>
              <li>You must give accurate information and verify your email address before you can log in.</li>
              <li>Keep your password and the login codes we email you private. You are responsible for activity on your account.</li>
              <li>You must be old enough to enter into a binding contract where you live.</li>
              <li>Tell us straight away if you think someone else has accessed your account.</li>
            </ul>
          ),
        },
        {
          title: "Buying workflows",
          body: (
            <>
              <p>When you buy a workflow, you get a personal, non-transferable right to run it from your FlowMart account. You may not copy, resell or redistribute workflows or their instructions.</p>
              <p>Prices are shown in Indian Rupees (₹) and are paid once through Razorpay. Purchases are final; see our <Link to="/refund-policy" className="text-flowlime hover:underline">Refund & Cancellation Policy</Link>.</p>
            </>
          ),
        },
        {
          title: "Credits",
          body: (
            <ul className={list}>
              <li>Running a workflow uses {CREDITS.runCost} credits. You need at least {CREDITS.minBalanceToRun} credits in your wallet to start a run.</li>
              <li>New accounts receive {CREDITS.signupBonus} free welcome credits.</li>
              <li>You can buy credits from your Wallet at ₹{CREDITS.priceInr} per credit, with a minimum of {CREDITS.minTopup} credits per top-up.</li>
              <li>Credits have no cash value, cannot be transferred, and are not refundable.</li>
              <li>Administrator test runs of workflows don't use buyer credits.</li>
            </ul>
          ),
        },
        {
          title: "Connected apps and automated actions",
          body: (
            <>
              <p>Workflows act in apps you connect, such as Gmail, Google Drive or Slack, using your own accounts and only with your permission. When you run a workflow you authorise it to take the actions it describes in those apps, such as reading, creating, sending or changing items.</p>
              <ul className={list}>
                <li>Workflows are carried out by an AI agent. It can make mistakes or produce unexpected results. Check the inputs you provide and review important results.</li>
                <li>You are responsible for the content you provide and for actions taken in your connected accounts, and for following the terms of those apps.</li>
                <li>You can remove FlowMart's access to an app at any time from that app's account settings; workflows that need it will stop working until you reconnect.</li>
              </ul>
            </>
          ),
        },
        {
          title: "Acceptable use",
          body: (
            <>
              <p>You agree not to use FlowMart to:</p>
              <ul className={list}>
                <li>send spam, or harass, defraud or harm anyone;</li>
                <li>break any law, or infringe anyone's rights or privacy;</li>
                <li>access accounts or data you are not allowed to access;</li>
                <li>interfere with, overload or try to break the security of FlowMart; or</li>
                <li>copy, scrape or resell FlowMart's workflows or service.</li>
              </ul>
              <p>We may suspend or close accounts that break these rules.</p>
            </>
          ),
        },
        {
          title: "Availability and changes",
          body: (
            <p>We work to keep FlowMart available but don't guarantee it will be uninterrupted or error-free. Workflows depend on outside services (such as connected apps and AI providers) that may change or be unavailable. We may update, pause or remove workflows and features. If a workflow you bought is temporarily unavailable, we'll try to restore it.</p>
          ),
        },
        {
          title: "Liability",
          body: (
            <>
              <p>FlowMart is provided "as is". To the extent allowed by law, we are not liable for indirect or consequential losses, or for loss of data, profits or business, arising from your use of FlowMart or of workflows, including actions taken in your connected apps.</p>
              <p>To the extent allowed by law, our total liability to you is limited to the amount you paid FlowMart in the 3 months before the claim. Nothing in these terms limits rights you have under consumer protection law that cannot be excluded.</p>
            </>
          ),
        },
        {
          title: "Ending your account",
          body: (
            <p>You can ask us to close your account at any time by contacting us. We may suspend or close your account if you break these terms. Closing an account does not make purchases or credits refundable.</p>
          ),
        },
        {
          title: "Changes to these terms",
          body: (
            <p>We may update these terms. We'll change the "Last updated" date above, and for significant changes we'll tell you by email or on the site. Continuing to use FlowMart after a change means you accept the updated terms.</p>
          ),
        },
        {
          title: "Governing law",
          body: (
            <p>These terms are governed by the laws of India. Courts in <Detail value={BUSINESS.jurisdiction} /> have jurisdiction over any dispute.</p>
          ),
        },
        {
          title: "Contact",
          body: <p>Questions about these terms? <ContactLine /></p>,
        },
      ]}
    />
  );
}
