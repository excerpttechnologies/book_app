import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import Order from '@/models/Order';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import mongoose from 'mongoose';
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;

    const session = await getServerSession(authOptions);

    if (!session) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    await connectDB();

    const order = await Order.findById(id).lean();

    if (!order) {
      return NextResponse.json(
        { error: 'Order not found' },
        { status: 404 }
      );
    }

    if (
      session.user.role !== 'admin' &&
      (order as any).userId !== session.user.id
    ) {
      return NextResponse.json(
        { error: 'Forbidden' },
        { status: 403 }
      );
    }

    return NextResponse.json({ order });
  } catch (error) {
    console.error(error);

    return NextResponse.json(
      { error: 'Failed to fetch order' },
      { status: 500 }
    );
  }
}
export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  try {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    await connectDB();
    const body = await req.json();
    const { orderStatus, paymentStatus, adminNote, invoiceEnabled, distanceCharge } = body;
    const validOrderStatuses = ['placed', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'returned'];
    const validPaymentStatuses = ['pending', 'paid', 'failed', 'refunded'];
    if (orderStatus !== undefined && !validOrderStatuses.includes(orderStatus)) {
      return NextResponse.json({ error: 'Invalid order status' }, { status: 400 });
    }
    if (paymentStatus !== undefined && !validPaymentStatuses.includes(paymentStatus)) {
      return NextResponse.json({ error: 'Invalid payment status' }, { status: 400 });
    }
    if (distanceCharge !== undefined && (!Number.isFinite(Number(distanceCharge)) || Number(distanceCharge) < 0)) {
      return NextResponse.json({ error: 'Distance charge must be a non-negative number' }, { status: 400 });
    }

    const existing = await Order.findById(id);
    if (!existing) return NextResponse.json({ error: 'Order not found' }, { status: 404 });

    const update: Record<string, unknown> = {};
    if (orderStatus !== undefined) update.orderStatus = orderStatus;
    if (paymentStatus !== undefined) update.paymentStatus = paymentStatus;
    if (adminNote !== undefined) update.adminNote = adminNote;
    if (invoiceEnabled !== undefined) update.invoiceEnabled = Boolean(invoiceEnabled);
    if (distanceCharge !== undefined) {
      const charge = Number(distanceCharge);
      update.distanceCharge = charge;
      update.totalAmount = existing.subtotal + existing.shippingCharge + charge - existing.discount;
    }

    const operators: Record<string, unknown> = { $set: update };
    if (orderStatus && orderStatus !== existing.orderStatus) {
      operators.$push = {
        statusHistory: { status: orderStatus, date: new Date(), note: adminNote || '' },
      };
      if (orderStatus === 'delivered') update.deliveredAt = new Date();
    }

    const order = await Order.findByIdAndUpdate(id, operators, { new: true, runValidators: true });
    return NextResponse.json({ order });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to update order' }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: 'Invalid order ID' }, { status: 400 });
    }

    await connectDB();
    const deletedOrder = await Order.findByIdAndDelete(id).lean();
    if (!deletedOrder) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, order: deletedOrder });
  } catch (error) {
    console.error('Failed to delete order:', error);
    return NextResponse.json({ error: 'Failed to delete order' }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: 'Invalid order ID' }, { status: 400 });
    }

    const body = await req.json();
    if (!body?.order || String(body.order._id) !== id) {
      return NextResponse.json({ error: 'Invalid order restore data' }, { status: 400 });
    }

    await connectDB();
    const existingOrder = await Order.findById(id).select('_id').lean();
    if (existingOrder) {
      return NextResponse.json({ error: 'Order already exists' }, { status: 409 });
    }

    const restoredOrder = await Order.create({ ...body.order, _id: id });
    return NextResponse.json({ success: true, order: restoredOrder }, { status: 201 });
  } catch (error) {
    console.error('Failed to restore order:', error);
    return NextResponse.json({ error: 'Failed to restore order' }, { status: 500 });
  }
}
