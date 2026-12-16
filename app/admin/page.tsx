"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import AdminGuard from '../components/admin/AdminGuard';
import {
  AdminOrdersIcon,
  AdminInquiriesIcon,
  AdminAlertIcon,
  AdminEyeIcon
} from '../components/admin/AdminIcons';
import {
  fetchDashboardSummary,
  fetchAdminOrders,
  fetchAdminBookings,
  type DashboardSummary,
  type ApiOrderResponse,
  type ApiBooking
} from '@/lib/api';

export default function AdminDashboardPage() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [orders, setOrders] = useState<ApiOrderResponse[]>([]);
  const [bookings, setBookings] = useState<ApiBooking[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const loadData = async () => {
    try {
      setIsLoading(true);
      const [sumData, ordData, bkgData] = await Promise.allSettled([
        fetchDashboardSummary(),
        fetchAdminOrders(),
        fetchAdminBookings(),
      ]);

      if (sumData.status === 'fulfilled') setSummary(sumData.value);
      if (ordData.status === 'fulfilled') setOrders(ordData.value);
      if (bkgData.status === 'fulfilled') setBookings(bkgData.value);
    } catch (err) {
      console.error("Dashboard overview load error:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const totalRevenue = summary ? Number(summary.total_revenue) : 0;
  const totalOrders = summary ? summary.total_orders : orders.length;
  const pendingOrders = summary ? summary.pending_orders : orders.filter(o => o.status === 'pending').length;
  const pickupOrders = summary?.orders_by_status?.['ready_for_pickup'] ?? 0;

  const totalBookings = summary ? summary.total_bookings : bookings.length;
  const pendingBookings = summary ? summary.pending_bookings : bookings.filter(b => b.status === 'pending').length;

  const activeProducts = summary ? summary.active_products : 0;
  const activeCustomers = summary ? summary.active_customers : 0;
  const lowStockCount = summary ? summary.low_stock_count : 0;

  const getOrderStatusStyle = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'delivered':
      case 'completed':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'dispatched':
      case 'shipped':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'processing':
      case 'confirmed':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'cancelled':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      case 'pending':
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  const getBookingStatusStyle = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'confirmed':
        return 'bg-green-100 text-green-700';
      case 'completed':
        return 'bg-emerald-100 text-emerald-700';
      case 'in_progress':
        return 'bg-blue-100 text-blue-700';
      case 'rejected':
      case 'cancelled':
        return 'bg-rose-100 text-rose-700';
      case 'pending':
      default:
        return 'bg-amber-100 text-amber-700';
    }
  };

  return (
    <AdminGuard>
      <div className="space-y-6">
        {/* Top Banner / Heading */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Workshop Overview</h1>
            <p className="text-sm text-slate-500 mt-1">
              Real-time store performance, service bookings, and live statistics.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={loadData}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors shadow-xs cursor-pointer"
            >
              <span>↻ Refresh Stats</span>
            </button>
            <Link
              href="/admin/spare-parts"
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors shadow-xs"
            >
              <span>+ Add New Part</span>
            </Link>
            <Link
              href="/admin/orders"
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors shadow-xs"
            >
              <span>View All Orders</span>
            </Link>
          </div>
        </div>

        {/* 4 Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Total Revenue */}
          <div className="p-5 bg-white border border-slate-200 rounded-xl shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">Total Sales</span>
              <span className="p-2 bg-slate-100 text-slate-700 rounded-lg">
                <AdminOrdersIcon className="w-4 h-4" />
              </span>
            </div>
            <div className="mt-3">
              <span className="text-2xl font-bold text-slate-900">
                PKR {totalRevenue.toLocaleString('en-PK')}
              </span>
              <div className="flex items-center gap-1.5 mt-1 text-xs text-slate-400 font-normal">
                <span>Verified Orders</span>
              </div>
            </div>
          </div>

          {/* Total Orders Card — Click opens Orders section */}
          <Link
            href="/admin/orders"
            className="p-5 bg-white border border-slate-200 rounded-xl shadow-xs hover:border-slate-400 hover:shadow-md transition-all group cursor-pointer block"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 uppercase tracking-wider group-hover:text-blue-600 transition-colors">
                Total Orders &rarr;
              </span>
              <span className="p-2 bg-slate-100 text-slate-700 rounded-lg group-hover:bg-blue-50 group-hover:text-blue-600 transition-colors">
                <AdminOrdersIcon className="w-4 h-4" />
              </span>
            </div>
            <div className="mt-3">
              <span className="text-2xl font-bold text-slate-900">{totalOrders}</span>
              <div className="flex items-center gap-1.5 mt-1 text-xs text-slate-500">
                <span className="font-semibold text-amber-600">{pendingOrders} Pending</span>
                <span>&bull;</span>
                <span className="font-semibold text-blue-600">{pickupOrders} Pickup</span>
              </div>
            </div>
          </Link>

          {/* Service Bookings Card — Click opens Service Bookings section */}
          <Link
            href="/admin/inquiries"
            className="p-5 bg-white border border-slate-200 rounded-xl shadow-xs hover:border-slate-400 hover:shadow-md transition-all group cursor-pointer block"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 uppercase tracking-wider group-hover:text-blue-600 transition-colors">
                Service Bookings &rarr;
              </span>
              <span className="p-2 bg-slate-100 text-slate-700 rounded-lg group-hover:bg-blue-50 group-hover:text-blue-600 transition-colors">
                <AdminInquiriesIcon className="w-4 h-4" />
              </span>
            </div>
            <div className="mt-3">
              <span className="text-2xl font-bold text-slate-900">{totalBookings}</span>
              <div className="flex items-center gap-1.5 mt-1 text-xs text-slate-500 font-medium">
                <span className="text-amber-600 font-semibold">{pendingBookings} Pending Action</span>
              </div>
            </div>
          </Link>

          {/* Low Stock Items Card */}
          <Link
            href="/admin/inventory"
            className="p-5 bg-white border border-slate-200 rounded-xl shadow-xs hover:border-slate-400 hover:shadow-md transition-all group cursor-pointer block"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 uppercase tracking-wider group-hover:text-rose-600 transition-colors">
                Inventory Alerts &rarr;
              </span>
              <span className="p-2 bg-rose-50 text-rose-600 rounded-lg">
                <AdminAlertIcon className="w-4 h-4" />
              </span>
            </div>
            <div className="mt-3">
              <span className="text-2xl font-bold text-slate-900">{lowStockCount} items</span>
              <div className="flex items-center gap-1.5 mt-1 text-xs text-slate-400 font-medium">
                <span>{lowStockCount > 0 ? "Requires restock review" : "All levels sufficient"}</span>
              </div>
            </div>
          </Link>
        </div>

        {/* Secondary Metrics Row */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Active Spare Parts Listings — Click opens spare parts section */}
          <Link
            href="/admin/spare-parts"
            className="p-4 bg-white border border-slate-200 rounded-xl hover:border-slate-400 hover:shadow-xs transition-all block group cursor-pointer"
          >
            <p className="text-xs text-slate-500 font-medium group-hover:text-blue-600 transition-colors">
              Active Spare Parts Listings
            </p>
            <div className="flex items-baseline justify-between mt-1">
              <h3 className="text-xl font-bold text-slate-900">{activeProducts} Products</h3>
              <span className="text-xs font-semibold text-slate-600 group-hover:text-blue-600 transition-colors">
                Manage &rarr;
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">Published in catalog</p>
          </Link>

          {/* Active Customer Accounts — Click opens customer management */}
          <Link
            href="/admin/customers"
            className="p-4 bg-white border border-slate-200 rounded-xl hover:border-slate-400 hover:shadow-xs transition-all block group cursor-pointer"
          >
            <p className="text-xs text-slate-500 font-medium group-hover:text-blue-600 transition-colors">
              Active Customer Accounts
            </p>
            <div className="flex items-baseline justify-between mt-1">
              <h3 className="text-xl font-bold text-slate-900">{activeCustomers} Customers</h3>
              <span className="text-xs font-semibold text-slate-600 group-hover:text-blue-600 transition-colors">
                View Directory &rarr;
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">Registered clients</p>
          </Link>

          {/* Active Workshop Services */}
          <Link
            href="/admin/services"
            className="p-4 bg-white border border-slate-200 rounded-xl hover:border-slate-400 hover:shadow-xs transition-all block group cursor-pointer"
          >
            <p className="text-xs text-slate-500 font-medium group-hover:text-blue-600 transition-colors">
              Active Workshop Services
            </p>
            <div className="flex items-baseline justify-between mt-1">
              <h3 className="text-xl font-bold text-slate-900">8 Services</h3>
              <span className="text-xs font-semibold text-slate-600 group-hover:text-blue-600 transition-colors">
                Configure &rarr;
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">Diagnostics &amp; Repair Packages</p>
          </Link>
        </div>

        {/* Main Grid: Orders & Service Bookings Activity */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Recent Orders Table (2 cols) */}
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
            <div className="p-5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Recent Customer Orders</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Latest spare parts transactions.
                </p>
              </div>
              <Link
                href="/admin/orders"
                className="text-xs font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg transition-colors"
              >
                All Orders ({orders.length})
              </Link>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-slate-600">
                <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-5 py-3">Order #</th>
                    <th className="px-5 py-3">Customer</th>
                    <th className="px-5 py-3">Total</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {isLoading ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-12 text-center text-slate-400">
                        Loading orders…
                      </td>
                    </tr>
                  ) : orders.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-12 text-center text-slate-400">
                        No recent customer orders found.
                      </td>
                    </tr>
                  ) : (
                    orders.slice(0, 6).map((order) => (
                      <tr key={order.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-5 py-3.5 font-medium text-slate-900 whitespace-nowrap">
                          {order.order_number || `#${order.id}`}
                          <span className="block text-[11px] text-slate-400 font-normal">
                            {new Date(order.created_at).toLocaleDateString("en-GB")}
                          </span>
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="text-slate-900 font-semibold">{order.customer_name}</div>
                          <div className="text-[11px] text-slate-400">
                            {order.customer_phone}
                            {order.customer_email ? ` • ${order.customer_email}` : ""}
                          </div>
                        </td>
                        <td className="px-5 py-3.5 font-bold text-slate-900 whitespace-nowrap">
                          PKR {Number(order.total).toLocaleString("en-PK")}
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border capitalize ${getOrderStatusStyle(
                              order.status
                            )}`}
                          >
                            {order.status.replace(/_/g, " ")}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <Link
                            href="/admin/orders"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900"
                          >
                            <AdminEyeIcon className="w-3.5 h-3.5" />
                            <span>Inspect</span>
                          </Link>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right Column: Latest Service Bookings & Low Stock */}
          <div className="space-y-6">
            {/* Recent Service Bookings Card */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Latest Service Bookings</h2>
                  <p className="text-[11px] text-slate-400">Workshop repair appointments</p>
                </div>
                <Link
                  href="/admin/inquiries"
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                >
                  View all ({bookings.length})
                </Link>
              </div>

              {isLoading ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  Loading service bookings...
                </div>
              ) : bookings.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
                  No service bookings received yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {bookings.slice(0, 5).map((b) => (
                    <div
                      key={b.id}
                      className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1 hover:border-blue-200 transition-colors"
                    >
                      <div className="flex justify-between items-center">
                        <span className="font-bold text-slate-900">{b.customer_name}</span>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${getBookingStatusStyle(
                            b.status
                          )}`}
                        >
                          {b.status.replace(/_/g, " ")}
                        </span>
                      </div>
                      <p className="text-slate-700 font-medium">
                        {b.vehicle_year ? `${b.vehicle_year} ` : ""}
                        {b.vehicle_make || ""} {b.vehicle_model || ""} —{" "}
                        <span className="text-blue-600">
                          {b.service_name_snapshot || "Workshop Service"}
                        </span>
                      </p>
                      <p className="text-slate-400 text-[11px]">
                        Slot: {b.preferred_date || "Date TBD"}{" "}
                        {b.preferred_time ? `(${b.preferred_time})` : ""}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Low Stock Alerts */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-semibold text-slate-900">Low Stock Notice</h2>
                <Link
                  href="/admin/inventory"
                  className="text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  Adjust
                </Link>
              </div>
              {lowStockCount === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  All inventory levels are currently sufficient.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {(summary?.low_stock_items || []).slice(0, 4).map((prod) => (
                    <div
                      key={prod.product_id}
                      className="flex items-center justify-between p-2.5 bg-rose-50/50 border border-rose-100 rounded-lg"
                    >
                      <div className="truncate pr-2">
                        <p className="text-xs font-semibold text-slate-900 truncate">{prod.name}</p>
                        <p className="text-[11px] text-slate-500 font-mono">SKU: {prod.sku}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <span
                          className={`inline-block text-xs font-bold px-2 py-0.5 rounded ${
                            prod.stock_quantity === 0
                              ? "bg-rose-200 text-rose-800"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {prod.stock_quantity === 0
                            ? "Out of Stock"
                            : `${prod.stock_quantity} left`}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </AdminGuard>
  );
}
