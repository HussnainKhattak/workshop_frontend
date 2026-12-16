"use client";

import React, { useState, useEffect, useCallback } from 'react';
import {
  AdminSearchIcon,
  AdminEyeIcon,
  AdminCloseIcon,
  AdminDownloadIcon,
} from '../../components/admin/AdminIcons';
import { OrderStatus } from '../../components/admin/adminData';
import AdminGuard from '@/app/components/admin/AdminGuard';
import {
  fetchAdminOrders,
  updateAdminOrderStatus,
  type ApiOrderResponse,
  ApiError,
} from '@/lib/api';

const ALL_STATUSES: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Processing',
  'Ready for Pickup',
  'Dispatched',
  'Delivered',
  'Completed',
  'Cancelled',
  'Refund / Return Requested'
];

interface OrderItemDisplay {
  name: string;
  partNumber: string;
  quantity: number;
  price: number;
}

interface AdminOrderDisplay {
  id: string;
  numericId: number;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  deliveryMethod: string;
  shippingAddress: string;
  total: number;
  paymentMethod: string;
  paymentStatus: 'Paid' | 'Pending';
  fulfillmentStatus: OrderStatus;
  date: string;
  items: OrderItemDisplay[];
  notes?: string;
}

function mapApiToAdminOrder(api: ApiOrderResponse): AdminOrderDisplay {
  const statusMap: Record<string, OrderStatus> = {
    pending: 'Pending',
    confirmed: 'Confirmed',
    processing: 'Processing',
    ready_for_pickup: 'Ready for Pickup',
    dispatched: 'Dispatched',
    delivered: 'Delivered',
    completed: 'Completed',
    cancelled: 'Cancelled',
    return_requested: 'Refund / Return Requested',
  };

  const paymentMap: Record<string, 'Paid' | 'Pending'> = {
    paid: 'Paid',
    pending: 'Pending',
    refunded: 'Pending',
  };

  const d = new Date(api.created_at);
  const formattedDate = !isNaN(d.getTime())
    ? d.toLocaleDateString('en-PK', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : api.created_at;

  const address = [api.delivery_address, api.delivery_city, api.delivery_postal_code]
    .filter(Boolean)
    .join(', ') || 'Workshop Pickup';

  return {
    id: String(api.id),
    numericId: api.id,
    orderNumber: api.order_number,
    customerName: api.customer_name,
    customerEmail: api.customer_email || '—',
    customerPhone: api.customer_phone,
    deliveryMethod: api.fulfillment_method === 'pickup' ? 'Workshop Pickup' : 'Standard Delivery',
    shippingAddress: address,
    total: Number(api.total),
    paymentMethod: api.payment_method?.toUpperCase() === 'COD' ? 'Cash on Delivery (COD)' : api.payment_method || 'COD',
    paymentStatus: paymentMap[api.payment_status] || 'Pending',
    fulfillmentStatus: statusMap[api.status?.toLowerCase()] || 'Pending',
    date: formattedDate,
    notes: api.customer_notes || undefined,
    items: (api.items || []).map((it) => ({
      name: it.product_name,
      partNumber: it.product_sku,
      quantity: it.quantity,
      price: Number(it.unit_price),
    })),
  };
}

function AdminOrdersContent() {
  const [orders, setOrders] = useState<AdminOrderDisplay[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isUpdating, setIsUpdating] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [selectedOrder, setSelectedOrder] = useState<AdminOrderDisplay | null>(null);

  const loadOrders = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await fetchAdminOrders();
      if (Array.isArray(data)) {
        setOrders(data.map(mapApiToAdminOrder));
      }
    } catch (err) {
      console.error('[AdminOrders] Failed to fetch orders:', err);
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Unable to connect to orders API. Please ensure you are logged in as admin.';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const handleUpdateStatus = async (orderId: string, newStatus: OrderStatus) => {
    const numericId = Number(orderId);
    if (!numericId) return;

    // Optimistically update status in local UI
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, fulfillmentStatus: newStatus } : o))
    );
    if (selectedOrder && selectedOrder.id === orderId) {
      setSelectedOrder({ ...selectedOrder, fulfillmentStatus: newStatus });
    }

    setIsUpdating(true);
    try {
      let statusKey = newStatus.toLowerCase().replace(/\s+/g, '_');
      if (newStatus === 'Refund / Return Requested') {
        statusKey = 'return_requested';
      }

      const updated = await updateAdminOrderStatus(numericId, statusKey);
      // Re-map with verified database record
      const remapped = mapApiToAdminOrder(updated);
      setOrders((prev) => prev.map((o) => (o.id === orderId ? remapped : o)));
      if (selectedOrder && selectedOrder.id === orderId) {
        setSelectedOrder(remapped);
      }
    } catch (err) {
      console.error('[AdminOrders] Status update failed:', err);
      setError(`Could not update order status: ${err instanceof Error ? err.message : 'Please try again.'}`);
      loadOrders();
    } finally {
      setIsUpdating(false);
    }
  };

  const filteredOrders = orders.filter((o) => {
    const matchesSearch =
      o.orderNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      o.customerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      o.customerEmail.toLowerCase().includes(searchTerm.toLowerCase()) ||
      o.customerPhone.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === 'All' || o.fulfillmentStatus === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Orders &amp; Fulfillment</h1>
          <p className="text-sm text-slate-500 mt-1">
            Real-time customer spare parts orders.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadOrders}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors shadow-2xs cursor-pointer disabled:opacity-50"
          >
            <svg
              className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            <span>{isLoading ? 'Syncing...' : 'Refresh Orders'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-sm text-rose-800 flex items-center justify-between">
          <div>
            <span className="font-semibold">Error loading orders:</span> {error}
          </div>
          <button
            type="button"
            onClick={loadOrders}
            className="text-xs font-semibold underline text-rose-700 hover:text-rose-900 cursor-pointer ml-3"
          >
            Retry
          </button>
        </div>
      )}

      {/* Filters and Search */}
      <div className="p-4 bg-white border border-slate-200 rounded-xl flex flex-col md:flex-row items-center justify-between gap-3 shadow-xs">
        <div className="relative w-full md:w-80">
          <AdminSearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search order #, customer, phone, email..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:bg-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden text-slate-700"
          >
            <option value="All">All Statuses ({orders.length})</option>
            {ALL_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s} ({orders.filter((o) => o.fulfillmentStatus === s).length})
              </option>
            ))}
          </select>
          <span className="text-xs text-slate-500 font-medium ml-auto md:ml-0">
            Showing {filteredOrders.length} of {orders.length} orders
          </span>
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-5 py-3.5">Order Details</th>
                <th className="px-5 py-3.5">Customer</th>
                <th className="px-5 py-3.5">Fulfillment Type</th>
                <th className="px-5 py-3.5">Total &amp; Payment</th>
                <th className="px-5 py-3.5">Fulfillment Status</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-slate-500">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                      <span className="text-xs font-medium">Loading orders…</span>
                    </div>
                  </td>
                </tr>
              ) : filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-slate-400">
                    {orders.length === 0
                      ? 'No customer orders yet. Orders placed by customers will appear here.'
                      : 'No orders match your filter criteria.'}
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-5 py-4 whitespace-nowrap">
                      <span className="font-bold text-slate-900 block font-mono">{order.orderNumber}</span>
                      <span className="text-xs text-slate-400">
                        {order.date} &bull; {order.items.length} item(s)
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <div className="font-medium text-slate-900">{order.customerName}</div>
                      <div className="text-xs text-slate-500 font-mono">{order.customerPhone}</div>
                      {order.customerEmail !== '—' && (
                        <div className="text-xs text-slate-400">{order.customerEmail}</div>
                      )}
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                          order.deliveryMethod === 'Workshop Pickup'
                            ? 'bg-purple-50 text-purple-700 border border-purple-200'
                            : 'bg-blue-50 text-blue-700 border border-blue-200'
                        }`}
                      >
                        {order.deliveryMethod}
                      </span>
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap">
                      <div className="font-bold text-slate-900">
                        PKR {order.total.toLocaleString('en-PK')}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="text-[11px] font-medium text-slate-500">
                          {order.paymentMethod}
                        </span>
                        <span className="text-slate-300">&bull;</span>
                        <span
                          className={`text-[11px] font-medium ${
                            order.paymentStatus === 'Paid' ? 'text-emerald-600' : 'text-amber-600'
                          }`}
                        >
                          {order.paymentStatus}
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap">
                      <select
                        value={order.fulfillmentStatus}
                        onChange={(e) => handleUpdateStatus(order.id, e.target.value as OrderStatus)}
                        disabled={isUpdating}
                        className="text-xs font-medium px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-800 focus:outline-hidden focus:border-blue-500 cursor-pointer"
                      >
                        {ALL_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap text-right">
                      <button
                        onClick={() => setSelectedOrder(order)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                      >
                        <AdminEyeIcon className="w-3.5 h-3.5" />
                        <span>Inspect</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Order Detail Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full border border-slate-200 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
              <div>
                <h2 className="text-base font-bold text-slate-900 font-mono">
                  Order #{selectedOrder.orderNumber}
                </h2>
                <p className="text-xs text-slate-500">Placed on {selectedOrder.date}</p>
              </div>
              <button
                onClick={() => setSelectedOrder(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <AdminCloseIcon className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6 max-h-[80vh] overflow-y-auto text-sm">
              {/* Status Bar */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <span className="text-xs font-medium text-slate-500 uppercase">Current Status</span>
                  <p className="text-base font-bold text-slate-900">{selectedOrder.fulfillmentStatus}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-500">Update Status:</span>
                  <select
                    value={selectedOrder.fulfillmentStatus}
                    onChange={(e) =>
                      handleUpdateStatus(selectedOrder.id, e.target.value as OrderStatus)
                    }
                    className="text-xs font-medium px-3 py-1.5 rounded-lg border border-slate-300 bg-white cursor-pointer"
                  >
                    {ALL_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Customer and Delivery info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 border border-slate-200 rounded-xl bg-slate-50/50">
                  <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                    Customer Details
                  </h3>
                  <p className="font-semibold text-slate-900">{selectedOrder.customerName}</p>
                  <p className="text-xs text-slate-600 mt-1">Phone: {selectedOrder.customerPhone}</p>
                  <p className="text-xs text-slate-600">Email: {selectedOrder.customerEmail}</p>
                </div>

                <div className="p-4 border border-slate-200 rounded-xl bg-slate-50/50">
                  <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                    Delivery &amp; Payment
                  </h3>
                  <p className="font-semibold text-slate-900">{selectedOrder.deliveryMethod}</p>
                  <p className="text-xs text-slate-600 mt-1">{selectedOrder.shippingAddress}</p>
                  <p className="text-xs font-medium text-blue-600 mt-1">
                    {selectedOrder.paymentMethod} &bull; {selectedOrder.paymentStatus}
                  </p>
                </div>
              </div>

              {selectedOrder.notes && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
                  <span className="font-bold">Customer Notes:</span> {selectedOrder.notes}
                </div>
              )}

              {/* Items List */}
              <div>
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">
                  Ordered Spare Parts ({selectedOrder.items.length})
                </h3>
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase">
                      <tr>
                        <th className="px-4 py-2.5">Spare Part</th>
                        <th className="px-4 py-2.5">SKU / Code</th>
                        <th className="px-4 py-2.5">Unit Price</th>
                        <th className="px-4 py-2.5">Qty</th>
                        <th className="px-4 py-2.5 text-right">Line Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      {selectedOrder.items.map((it, idx) => (
                        <tr key={idx}>
                          <td className="px-4 py-2.5 font-medium text-slate-900">{it.name}</td>
                          <td className="px-4 py-2.5 font-mono text-slate-500">{it.partNumber}</td>
                          <td className="px-4 py-2.5">PKR {it.price.toLocaleString('en-PK')}</td>
                          <td className="px-4 py-2.5 font-semibold">{it.quantity}</td>
                          <td className="px-4 py-2.5 text-right font-semibold text-slate-900">
                            PKR {(it.price * it.quantity).toLocaleString('en-PK')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-slate-50 border-t border-slate-200 font-bold text-slate-900">
                      <tr>
                        <td colSpan={4} className="px-4 py-3 text-right">
                          Grand Total Amount:
                        </td>
                        <td className="px-4 py-3 text-right text-blue-600">
                          PKR {selectedOrder.total.toLocaleString('en-PK')}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <AdminDownloadIcon className="w-3.5 h-3.5" />
                <span>Print Packing Slip</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminOrdersPage() {
  return (
    <AdminGuard>
      <AdminOrdersContent />
    </AdminGuard>
  );
}
