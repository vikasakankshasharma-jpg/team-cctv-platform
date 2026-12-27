import { NextResponse } from "next/server";

/**
 * Legacy mock order endpoint — permanently disabled to prevent fake `order_mock_` creation.
 * Use `/api/payment/razorpay-order` or `/api/payment/razorpay` instead.
 */
export async function POST() {
  return NextResponse.json(
    {
      success: false,
      error: "This legacy endpoint has been retired. Please use /api/payment/razorpay-order.",
    },
    { status: 410 }
  );
}
