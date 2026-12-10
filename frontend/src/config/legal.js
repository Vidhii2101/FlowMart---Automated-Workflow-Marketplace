/**
 * Business details shown on the Privacy, Terms and Refund pages.
 *
 * FILL THESE IN BEFORE GOING LIVE. Razorpay checks that the business name,
 * address and contact details on these pages match your Razorpay account.
 * While a value still starts with "[", the page shows it highlighted.
 */
export const BUSINESS = {
  name: "Flow Mart ",            // e.g. "FlowMart Technologies Pvt. Ltd."
  address: "123, Main Street, City, State, Country", // e.g. "123, Main Street, Ahmedabad, Gujarat, India"
  supportEmail: "support@flowmart.com",
  jurisdiction: "Ahmedabad, Gujarat",             // courts for disputes, e.g. "Ahmedabad, Gujarat"
  lastUpdated: "2026-12-01", // e.g. "2024-06-01"
};

/**
 * Credit rules quoted in the policies. Keep in step with backend/.env
 * (RUN_COST_CREDITS, MIN_CREDITS_TO_RUN, SIGNUP_BONUS_CREDITS, CREDIT_PRICE_INR,
 * MIN_TOPUP_CREDITS).
 */
export const CREDITS = {
  runCost: 5,
  minBalanceToRun: 10,
  signupBonus: 10,
  priceInr: 5,
  minTopup: 5,
};

export const isPlaceholder = (value) => typeof value === "string" && value.startsWith("[");
