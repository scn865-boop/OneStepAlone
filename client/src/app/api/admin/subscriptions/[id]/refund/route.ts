
import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/supabaseAdmin";

interface Params {
  params: {
    id: string;
  };
}

export async function POST(request: NextRequest, { params }: Params) {
  try {
    const { amount } = await request.json();
      // const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
    // const refund = await stripe.refunds.create({
    //   payment_intent: paymentIntentId,
    //   amount: amount * 100, // Convert to cents
    // });
  const supabase = await getSupabaseAdmin()
    const { data, error } = await supabase

      .from('subscription_payments')
      .insert({
        subscription_id: params.id,
        amount: -amount,
        type: 'refund',
        created_at: new Date().toISOString()
      });

    if (error) {
      throw error;
    }

    return NextResponse.json({ success: true, amount }, { status: 200 });
  } catch (error) {
    console.error('Error processing refund:', error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}