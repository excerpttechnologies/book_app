import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import Order from '@/models/Order';
import Book from '@/models/Book';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import mongoose from 'mongoose';

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    await connectDB();
    const { searchParams } = new URL(req.url);
    const requestedPage = Number.parseInt(searchParams.get('page') || '1', 10);
    const requestedLimit = Number.parseInt(searchParams.get('limit') || '20', 10);
    const page = Number.isFinite(requestedPage) && requestedPage > 0 ? requestedPage : 1;
    const limit = Number.isFinite(requestedLimit) ? Math.min(Math.max(requestedLimit, 1), 100) : 20;
    const status = searchParams.get('status')?.trim();
    const paymentStatus = searchParams.get('paymentStatus')?.trim();
    const search = searchParams.get('search')?.trim();

    const query: Record<string, unknown> = {};

    if (session.user.role !== 'admin') {
      query.userId = session.user.id;
    } else {
      if (status && ['placed', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'returned'].includes(status)) {
        query.orderStatus = status;
      }
      if (paymentStatus && ['pending', 'paid', 'failed', 'refunded'].includes(paymentStatus)) {
        query.paymentStatus = paymentStatus;
      }
      if (search) {
        const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const searchExpression = { $regex: escapedSearch, $options: 'i' };
        query.$or = [
          { orderId: searchExpression },
          { userEmail: searchExpression },
          { userName: searchExpression },
          { 'billingAddress.email': searchExpression },
          { 'billingAddress.firstName': searchExpression },
          { 'billingAddress.lastName': searchExpression },
        ];
      }
    }

    const skip = (page - 1) * limit;
    const [orders, total] = await Promise.all([
      Order.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Order.countDocuments(query),
    ]);

    return NextResponse.json(
      { orders, pagination: { page, limit, total, pages: Math.ceil(total / limit) } },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (error) {
    console.error('Failed to fetch orders:', error);
    return NextResponse.json({ error: 'Failed to fetch orders' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const reservedBooks: Array<{ _id: unknown; quantity: number }> = [];

  try {
    const session = await getServerSession(authOptions);
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    await connectDB();
    const body = await req.json();
    const { items, billingAddress, paymentMethod, razorpayOrderId } = body;

    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: 'Your order must contain at least one book' }, { status: 400 });
    }
    if (!['razorpay', 'pay_later'].includes(paymentMethod)) {
      return NextResponse.json({ error: 'Invalid payment method' }, { status: 400 });
    }
    if (!billingAddress || !billingAddress.firstName || !billingAddress.addressLine1 || !billingAddress.city || !billingAddress.pincode || !billingAddress.phone) {
      return NextResponse.json({ error: 'A complete billing address is required' }, { status: 400 });
    }

    const normalizedItems = new Map<string, number>();
    for (const item of items) {
      if (!item?.bookId || !Number.isInteger(item.quantity) || item.quantity < 1 || !mongoose.Types.ObjectId.isValid(item.bookId)) {
        return NextResponse.json({ error: 'Invalid book or quantity in order' }, { status: 400 });
      }
      normalizedItems.set(item.bookId, (normalizedItems.get(item.bookId) || 0) + item.quantity);
    }

    let subtotal = 0;
    const orderItems: Array<{ bookId: string; title: string; author: string; image: string; price: number; quantity: number }> = [];

    for (const [bookId, quantity] of normalizedItems) {
      const book = await Book.findById(bookId).lean();
      if (!book) return NextResponse.json({ error: `Book not found: ${bookId}` }, { status: 400 });
      if ((book.stock || 0) < quantity) {
        return NextResponse.json({ error: `Insufficient stock for: ${book.title || 'selected book'}` }, { status: 400 });
      }
      const price = Number(book.price);
      if (!Number.isFinite(price) || price < 0) {
        return NextResponse.json({ error: `Invalid price for: ${book.title || 'selected book'}` }, { status: 400 });
      }
      subtotal += price * quantity;
      orderItems.push({
        bookId: book._id.toString(),
        title: book.title || 'Untitled book',
        author: book.author?.trim() || 'Unknown Author',
        image: book.images?.[0] || '',
        price,
        quantity,
      });
    }

    for (const item of orderItems) {
      const updatedBook = await Book.findOneAndUpdate(
        { _id: item.bookId, stock: { $gte: item.quantity } },
        { $inc: { stock: -item.quantity, soldCount: item.quantity } },
        { new: true }
      );
      if (!updatedBook) {
        await Promise.all(reservedBooks.map(book => Book.findByIdAndUpdate(book._id, { $inc: { stock: book.quantity, soldCount: -book.quantity } })));
        reservedBooks.length = 0;
        return NextResponse.json({ error: `Insufficient stock for: ${item.title}` }, { status: 409 });
      }
      reservedBooks.push({ _id: updatedBook._id, quantity: item.quantity });
    }

    const orderId = `SB${Date.now()}${Math.random().toString(36).substr(2, 4).toUpperCase()}`;
    const userName = session.user.name || [billingAddress.firstName, billingAddress.lastName].filter(Boolean).join(' ');
    const userEmail = session.user.email || billingAddress.email;
    if (!userName || !userEmail) {
      await Promise.all(reservedBooks.map(book => Book.findByIdAndUpdate(book._id, { $inc: { stock: book.quantity, soldCount: -book.quantity } })));
      reservedBooks.length = 0;
      return NextResponse.json({ error: 'Customer name and email are required to place an order' }, { status: 400 });
    }

    const order = await Order.create({
      orderId,
      userId: session.user.id,
      userEmail,
      userName,
      items: orderItems,
      billingAddress,
      subtotal,
      shippingCharge: 0,
      distanceCharge: 0,
      discount: 0,
      totalAmount: subtotal,
      paymentMethod,
      paymentStatus: 'pending',
      razorpayOrderId,
      orderStatus: 'placed',
      statusHistory: [{ status: 'placed', date: new Date(), note: 'Order placed successfully' }],
      invoiceEnabled: false,
    });

    reservedBooks.length = 0;
    return NextResponse.json({ order }, { status: 201 });
  } catch (error) {
    console.error(error);
    await Promise.allSettled(reservedBooks.map(book => Book.findByIdAndUpdate(book._id, { $inc: { stock: book.quantity, soldCount: -book.quantity } })));
    return NextResponse.json({ error: 'Failed to create order' }, { status: 500 });
  }
}
