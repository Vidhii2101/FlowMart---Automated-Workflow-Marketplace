import { useEffect } from "react";

// Composio sends the browser here after the user logs in to an app.
// The setup page that opened this popup verifies the connection itself,
// so this page only closes the popup.
export default function OAuthCallback() {
  useEffect(() => {
    const timer = setTimeout(() => window.close(), 1200);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="min-h-screen bg-flowdark text-flowdark-text flex items-center justify-center p-6">
      <div className="text-center">
        <h1 className="text-xl font-semibold text-white">App connected</h1>
        <p className="mt-2 text-sm text-flowdark-textSecondary">You can close this window and return to FlowMart.</p>
      </div>
    </div>
  );
}
