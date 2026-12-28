/** Razorpay Checkout in the browser. Holds no secrets: only the key id and an order id reach it. */

export interface RazorpayResponse { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }
export interface RazorpayFailure { error?: { metadata?: { order_id?: string; payment_id?: string } } }
export interface RazorpayInstance { open(): void; on(event: "payment.failed", handler: (response: RazorpayFailure) => void): void }
export type RazorpayConstructor = new (options: Record<string, unknown>) => RazorpayInstance;

let checkoutScript: Promise<RazorpayConstructor> | null = null;

/** Loads Razorpay's own Checkout script once, only when the customer chooses to pay. */
export function loadCheckout(nonce: string | undefined): Promise<RazorpayConstructor> {
  const ready = () => (window as unknown as { Razorpay?: RazorpayConstructor }).Razorpay;
  if (ready()) return Promise.resolve(ready()!);
  checkoutScript ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    if (nonce) script.nonce = nonce;
    script.onload = () => (ready() ? resolve(ready()!) : reject(new Error("unavailable")));
    script.onerror = () => {
      checkoutScript = null;
      reject(new Error("unavailable"));
    };
    document.head.append(script);
  });
  return checkoutScript;
}
