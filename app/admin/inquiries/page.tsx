"use client";

import React, { useState, useEffect } from 'react';
import {
  AdminSearchIcon,
  AdminEyeIcon,
  AdminCloseIcon,
  AdminCheckIcon,
} from '../../components/admin/AdminIcons';
import { fetchAdminBookings, updateAdminBookingStatus, type ApiBooking } from '@/lib/api';

export default function AdminInquiriesPage() {
  const [bookings, setBookings] = useState<ApiBooking[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [selectedBooking, setSelectedBooking] = useState<ApiBooking | null>(null);
  const [adminNotesInput, setAdminNotesInput] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);

  const loadBookings = async () => {
    try {
      setIsLoading(true);
      const data = await fetchAdminBookings();
      setBookings(data);
    } catch (err) {
      console.error("Failed to load bookings:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadBookings();
  }, []);

  const handleUpdateStatus = async (
    id: number,
    status: 'pending' | 'confirmed' | 'rejected' | 'completed' | 'cancelled'
  ) => {
    try {
      setIsUpdating(true);
      setUpdateMsg(null);
      const updated = await updateAdminBookingStatus(id, status, adminNotesInput);
      setBookings((prev) => prev.map((b) => (b.id === id ? updated : b)));
      if (selectedBooking && selectedBooking.id === id) {
        setSelectedBooking(updated);
      }
      setUpdateMsg(`Status updated to ${status.toUpperCase()}`);
      setTimeout(() => setUpdateMsg(null), 3000);
    } catch (err) {
      console.error("Failed to update booking status:", err);
      setUpdateError("Could not update status. Please try again.");
      setTimeout(() => setUpdateError(null), 4000);
    } finally {
      setIsUpdating(false);
    }
  };

  const openReviewModal = (b: ApiBooking) => {
    setSelectedBooking(b);
    setAdminNotesInput(b.admin_notes || '');
    setUpdateMsg(null);
  };

  const filtered = bookings.filter((b) => {
    const matchesSearch =
      b.customer_name.toLowerCase().includes(search.toLowerCase()) ||
      (b.customer_email || '').toLowerCase().includes(search.toLowerCase()) ||
      b.customer_phone.toLowerCase().includes(search.toLowerCase()) ||
      (b.service_name_snapshot || '').toLowerCase().includes(search.toLowerCase()) ||
      (b.vehicle_make || '').toLowerCase().includes(search.toLowerCase()) ||
      (b.vehicle_model || '').toLowerCase().includes(search.toLowerCase());

    const matchesStatus =
      statusFilter === 'All' || b.status.toLowerCase() === statusFilter.toLowerCase();

    return matchesSearch && matchesStatus;
  });

  const getStatusBadge = (status: string) => {
    switch (status.toLowerCase()) {
      case 'confirmed':
        return 'bg-green-50 text-green-700 border-green-200';
      case 'completed':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'rejected':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      case 'cancelled':
        return 'bg-slate-100 text-slate-700 border-slate-200';
      case 'in_progress':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'pending':
      default:
        return 'bg-amber-50 text-amber-700 border-amber-200';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Service Bookings &amp; Inquiries
          </h1>
          <p className="text-sm text-slate-500 mt-1">
          Review incoming workshop appointments and manage client vehicle service statuses.
          </p>
        </div>
        <button
          onClick={loadBookings}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors shadow-xs"
        >
          <span>↻ Refresh</span>
        </button>
      </div>

      {/* Search & Filter Bar */}
      <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-3 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative w-full sm:max-w-md">
            <AdminSearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by customer, phone, vehicle, or service..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white"
            />
          </div>

          <div className="flex items-center gap-1 overflow-x-auto text-xs pb-1 sm:pb-0">
            {['All', 'Pending', 'Confirmed', 'Rejected', 'Completed', 'Cancelled'].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer shrink-0 ${
                  statusFilter === st
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200/80'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="text-xs text-slate-400 font-medium">
          Showing {filtered.length} of {bookings.length} service bookings
        </div>
      </div>

      {/* Inline error banner for status update failures */}
      {updateError && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-sm text-rose-800 flex items-center justify-between">
          <span>{updateError}</span>
          <button
            type="button"
            onClick={() => setUpdateError(null)}
            className="text-xs font-semibold underline text-rose-700 hover:text-rose-900 cursor-pointer ml-3"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-5 py-3.5">Booking ID</th>
                <th className="px-5 py-3.5">Customer</th>
                <th className="px-5 py-3.5">Vehicle</th>
                <th className="px-5 py-3.5">Selected Service</th>
                <th className="px-5 py-3.5">Appointment Date/Time</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center text-slate-400">
                    Loading service bookings…
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center text-slate-400">
                    No service bookings found matching current filter.
                  </td>
                </tr>
              ) : (
                filtered.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-5 py-4 whitespace-nowrap font-bold text-slate-900 text-xs">
                      #BK-{b.id}
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap">
                      <p className="font-semibold text-slate-900">{b.customer_name}</p>
                      <p className="text-xs text-slate-400">{b.customer_phone}</p>
                      {b.customer_email && (
                        <p className="text-[11px] text-slate-400">{b.customer_email}</p>
                      )}
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap font-medium text-slate-800">
                      {b.vehicle_year ? `${b.vehicle_year} ` : ''}
                      {b.vehicle_make || ''} {b.vehicle_model || ''}
                    </td>
                    <td className="px-5 py-4 text-slate-700 font-medium">
                      {b.service_name_snapshot || 'Workshop Service'}
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap text-xs text-slate-600">
                      <span className="font-semibold">{b.preferred_date || 'Date TBD'}</span>
                      {b.preferred_time && (
                        <span className="block text-slate-400">{b.preferred_time}</span>
                      )}
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold border capitalize ${getStatusBadge(
                          b.status
                        )}`}
                      >
                        {b.status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap text-right">
                      <button
                        onClick={() => openReviewModal(b)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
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

      {/* Review & Status Update Modal */}
      {selectedBooking && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
              <div>
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  Booking Reference #BK-{selectedBooking.id}
                </span>
                <h2 className="text-base font-bold text-slate-900 leading-tight">
                  Service Appointment Details
                </h2>
              </div>
              <button
                onClick={() => setSelectedBooking(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <AdminCloseIcon className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-sm max-h-[80vh] overflow-y-auto">
              {/* Status Update Header */}
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2.5">
                <div className="flex justify-between items-center">
                  <span className="text-xs text-slate-500 uppercase font-bold tracking-wider">
                    Current Status:
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-bold border capitalize ${getStatusBadge(
                      selectedBooking.status
                    )}`}
                  >
                    {selectedBooking.status.replace(/_/g, ' ')}
                  </span>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                    Update Booking Status:
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {(['pending', 'confirmed', 'rejected', 'completed', 'cancelled'] as const).map(
                      (st) => (
                        <button
                          key={st}
                          disabled={isUpdating}
                          onClick={() => handleUpdateStatus(selectedBooking.id, st)}
                          className={`text-xs px-2.5 py-1.5 rounded-lg font-semibold capitalize transition-all cursor-pointer ${
                            selectedBooking.status === st
                              ? 'bg-slate-900 text-white shadow-xs'
                              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 hover:border-slate-300'
                          }`}
                        >
                          {st}
                        </button>
                      )
                    )}
                  </div>
                </div>

                {updateMsg && (
                  <p className="text-xs text-emerald-600 font-semibold text-center mt-1">
                    ✓ {updateMsg}
                  </p>
                )}
              </div>

              {/* Client & Contact Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 bg-slate-50/60 rounded-xl border border-slate-100">
                <div>
                  <p className="text-[11px] text-slate-400 uppercase font-bold">Customer Name</p>
                  <p className="text-sm font-bold text-slate-900 mt-0.5">
                    {selectedBooking.customer_name}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5 font-medium">
                    {selectedBooking.customer_phone}
                  </p>
                  {selectedBooking.customer_email && (
                    <p className="text-xs text-slate-500">{selectedBooking.customer_email}</p>
                  )}
                </div>

                <div>
                  <p className="text-[11px] text-slate-400 uppercase font-bold">Vehicle Details</p>
                  <p className="text-sm font-bold text-slate-900 mt-0.5">
                    {selectedBooking.vehicle_year ? `${selectedBooking.vehicle_year} ` : ''}
                    {selectedBooking.vehicle_make || ''} {selectedBooking.vehicle_model || ''}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Service: {selectedBooking.service_name_snapshot || 'Workshop Service'}
                  </p>
                </div>
              </div>

              {/* Appointment Schedule */}
              <div>
                <p className="text-[11px] text-slate-400 uppercase font-bold">Appointment Schedule</p>
                <div className="p-3 bg-blue-50/50 border border-blue-100 rounded-lg text-xs mt-1 text-slate-800 space-y-0.5">
                  <p>
                    <span className="font-semibold text-slate-600">Preferred Date:</span>{' '}
                    {selectedBooking.preferred_date || 'Date upon confirmation'}
                  </p>
                  <p>
                    <span className="font-semibold text-slate-600">Preferred Time:</span>{' '}
                    {selectedBooking.preferred_time || 'Standard Slot'}
                  </p>
                </div>
              </div>

              {/* Customer Notes */}
              {selectedBooking.message && (
                <div>
                  <p className="text-[11px] text-slate-400 uppercase font-bold">Customer Notes</p>
                  <p className="text-xs text-slate-700 mt-1 bg-slate-50 p-3 rounded-lg border border-slate-200 whitespace-pre-wrap">
                    {selectedBooking.message}
                  </p>
                </div>
              )}

              {/* Admin Internal Notes */}
              <div>
                <label className="block text-[11px] text-slate-400 uppercase font-bold mb-1">
                  Workshop Admin Notes / Diagnostic Comments
                </label>
                <textarea
                  rows={2}
                  value={adminNotesInput}
                  onChange={(e) => setAdminNotesInput(e.target.value)}
                  placeholder="Add bay notes, required parts, technician notes..."
                  className="w-full text-xs p-2.5 border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  type="button"
                  disabled={isUpdating}
                  onClick={() =>
                    handleUpdateStatus(selectedBooking.id, selectedBooking.status as any)
                  }
                  className="mt-1.5 px-3 py-1 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold rounded-md cursor-pointer transition-colors"
                >
                  Save Notes
                </button>
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
                <span>
                  Submitted on {new Date(selectedBooking.created_at).toLocaleDateString('en-GB')}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedBooking(null)}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
