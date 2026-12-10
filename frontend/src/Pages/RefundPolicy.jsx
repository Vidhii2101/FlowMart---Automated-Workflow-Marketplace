import { Link } from "react-router-dom";
import LegalPage, { ContactLine, Detail } from "../Components/LegalPage";
import { BUSINESS, CREDITS } from "../config/legal";

const list = "list-disc space-y-1.5 pl-5";

export default function RefundPolicy() {
  return (
    <LegalPage
      title="Refund & Cancellation Policy"
      intro={<>This policy explains when payments made on FlowMart can be refunded. FlowMart is operated by <Detail value={BUSINESS.name} />. Payments are processed securely by Razorpay.</>}
      sections={[
        {
          title: "Workflow purchases",
          body: (
            <>
              <p>Workflows are digital products. You get access as soon as your payment succeeds, so <strong>all workflow purchases are final and are not refundable</strong>, including when you change your mind or no longer need the workflow.</p>
              <p>Before buying, read the workflow's description and the apps it needs. If you have a question about whether a workflow fits your needs, <Link to="/contact" className="text-flowlime hover:underline">contact us</Link> before purchasing.</p>
            </>
          ),
        },
        {
          title: "Wallet credits",
          body: (
            <>
              <p>Credits are used to run workflows ({CREDITS.runCost} credits per run). <strong>Credits you buy are not refundable</strong> and cannot be exchanged for cash, whether or not they have been used.</p>
              <ul className={list}>
                <li>The {CREDITS.signupBonus} free welcome credits have no cash value.</li>
                <li>Credits are used when a run starts. Credits for a run are not returned if the run does not finish successfully, for example because a connected app rejected an action or the instructions could not be completed.</li>
                <li>If a run fails because of an error on FlowMart's side, contact us. We will review it and, where appropriate, restore the credits to your wallet.</li>
              </ul>
            </>
          ),
        },
        {
          title: "Exceptions: payment errors",
          body: (
            <>
              <p>We will refund you in full if:</p>
              <ul className={list}>
                <li>you were <strong>charged more than once</strong> for the same purchase or top-up;</li>
                <li>your payment succeeded but you <strong>did not receive</strong> the workflow or credits, and we cannot deliver them; or</li>
                <li>you were charged an <strong>incorrect amount</strong> because of a technical error.</li>
              </ul>
              <p>Often a payment that looks missing is delivered within a few minutes. Check <Link to="/orders" className="text-flowlime hover:underline">My Orders</Link> or your <Link to="/wallet" className="text-flowlime hover:underline">Wallet</Link> before contacting us.</p>
            </>
          ),
        },
        {
          title: "How to request a refund",
          body: (
            <>
              <p>For any of the exceptions above, <ContactLine /> Please include:</p>
              <ul className={list}>
                <li>the email address of your FlowMart account;</li>
                <li>your order number (for example #ORD0012) or the date and amount of the top-up; and</li>
                <li>the Razorpay payment ID from your payment confirmation, if you have it.</li>
              </ul>
              <p>Please contact us within 30 days of the payment. We aim to reply within a few business days.</p>
            </>
          ),
        },
        {
          title: "How refunds are paid",
          body: (
            <p>Approved refunds are made to the original payment method through Razorpay. Once we issue a refund, it usually reaches your account within 5–7 business days, depending on your bank or card provider. A refunded workflow purchase is removed from your account.</p>
          ),
        },
        {
          title: "Cancellation",
          body: (
            <>
              <p>FlowMart has no subscriptions or recurring charges, so there is nothing to cancel. You are only charged when you buy a workflow or top up credits.</p>
              <p>An order is not charged until the Razorpay payment completes. If you close the payment window, no money is taken. If you'd like to close your FlowMart account, contact us; closing an account does not make purchases or credits refundable.</p>
            </>
          ),
        },
        {
          title: "Contact",
          body: <p>Questions about this policy? <ContactLine /></p>,
        },
      ]}
    />
  );
}
