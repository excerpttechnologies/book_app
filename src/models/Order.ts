
import mongoose, { Schema, Document } from 'mongoose';

export interface IOrderItem {
  bookId: string;
  title: string;
  author: string;
  image: string;
  price: number;
  quantity: number;
}

export interface IOrder extends Document {
  orderId: string;
  userId: string;
  userEmail: string;
  userName: string;
  items: IOrderItem[];
  billingAddress: {
    firstName: string;
    lastName: string;
    company?: string;
    addressLine1: string;
    addressLine2?: string;
    city: string;
    state: string;
    country: string;
    pincode: string;
    phone: string;
    email: string;
    gstin?: string;
  };
  subtotal: number;
  shippingCharge: number;
  distanceCharge: number;
  discount: number;
  totalAmount: number;
  paymentMethod: 'razorpay' | 'pay_later';
  paymentStatus: 'pending' | 'paid' | 'failed' | 'refunded';
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  orderStatus: 'placed' | 'confirmed' | 'processing' | 'shipped' | 'delivered' | 'cancelled' | 'returned';
  statusHistory: { status: string; date: Date; note?: string }[];
  adminNote?: string;
  invoiceEnabled: boolean;
  invoiceUrl?: string;
  deliveredAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const OrderItemSchema = new Schema<IOrderItem>({
  bookId: { type: String, required: true },
  title: { type: String, required: true },
  author: { type: String, default: '' },
  image: { type: String, default: '' },
  price: { type: Number, required: true, min: 0 },
  quantity: { type: Number, required: true, min: 1 },
});

const AddressSchema = new Schema({
  firstName: { type: String, required: true },
  lastName: { type: String, default: '' },
  company: { type: String, default: '' },
  addressLine1: { type: String, required: true },
  addressLine2: { type: String, default: '' },
  city: { type: String, required: true },
  state: { type: String, default: '' },
  country: { type: String, default: 'India' },
  pincode: { type: String, required: true },
  phone: { type: String, required: true },
  email: { type: String, default: '' },
  gstin: { type: String, default: '' },
}, { _id: true });

const OrderSchema = new Schema<IOrder>(
  {
    orderId: { type: String, required: true, unique: true },
    userId: { type: String, required: true },
    userEmail: { type: String, required: true },
    userName: { type: String, required: true },
    items: {
      type: [OrderItemSchema],
      required: true,
      validate: {
        validator: (items: IOrderItem[]) => items.length > 0,
        message: 'An order must contain at least one book',
      },
    },
    billingAddress: {
      type: AddressSchema,
      required: true,
    },
    subtotal: { type: Number, required: true, min: 0 },
    shippingCharge: { type: Number, default: 0 },
    distanceCharge: { type: Number, default: 0 },
    discount: { type: Number, default: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    paymentMethod: {
      type: String,
      enum: ['razorpay', 'pay_later'],
      required: true,
    },
    paymentStatus: {
      type: String,
      enum: ['pending', 'paid', 'failed', 'refunded'],
      default: 'pending',
    },
    razorpayOrderId: String,
    razorpayPaymentId: String,
    orderStatus: {
      type: String,
      enum: ['placed', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'returned'],
      default: 'placed',
    },
    statusHistory: [{
      status: { type: String, required: true },
      date: { type: Date, default: Date.now },
      note: String,
    }],
    adminNote: String,
    invoiceEnabled: { type: Boolean, default: false },
    invoiceUrl: String,
    deliveredAt: Date,
  },
  { timestamps: true }
);

export default mongoose.models.Order ||
  mongoose.model<IOrder>('Order', OrderSchema);
