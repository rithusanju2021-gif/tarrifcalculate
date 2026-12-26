import React, { useState } from 'react';
import { User, ChevronDown, ChevronUp } from 'lucide-react';

export default function CustomerInfoCard({ customer, onChangeField, showReturnDate = false }) {
  const [expanded, setExpanded] = useState(false);
  const hasAny = Boolean(customer.name || customer.phone || customer.pickup_date);

  return (
    <div className="card no-print">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          textAlign: 'left',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <User size={16} color="var(--accent-gold)" />
          <span style={{ fontWeight: 700, fontSize: '0.94rem', color: 'var(--text-heading)' }}>
            Customer &amp; Trip Information
          </span>
          <span className="badge badge-gold" style={{ fontSize: '0.66rem' }}>
            {hasAny ? customer.name || customer.pickup_date || 'Filled' : 'For Quotation'}
          </span>
        </div>
        {expanded ? <ChevronUp size={17} color="var(--text-muted)" /> : <ChevronDown size={17} color="var(--text-muted)" />}
      </button>

      {expanded && (
        <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: '11px' }}>
          <div className="grid-form-2">
            <div>
              <label className="label-text">Customer Name</label>
              <input
                type="text"
                className="input-field"
                value={customer.name || ''}
                onChange={(e) => onChangeField('name', e.target.value)}
                placeholder="e.g. Karthik Sundaram"
              />
            </div>
            <div>
              <label className="label-text">Phone / WhatsApp Number</label>
              <input
                type="tel"
                className="input-field"
                value={customer.phone || ''}
                onChange={(e) => onChangeField('phone', e.target.value)}
                placeholder="+91 98XXXXXXXX"
              />
            </div>
          </div>

          <div className="grid-form-auto">
            <div>
              <label className="label-text">Email</label>
              <input
                type="email"
                className="input-field"
                value={customer.email || ''}
                onChange={(e) => onChangeField('email', e.target.value)}
                placeholder="customer@example.com"
              />
            </div>
            <div>
              <label className="label-text">Pickup Date</label>
              <input
                type="date"
                className="input-field"
                value={customer.pickup_date || ''}
                onChange={(e) => onChangeField('pickup_date', e.target.value)}
              />
            </div>
            {showReturnDate && (
              <div>
                <label className="label-text">Return Date</label>
                <input
                  type="date"
                  className="input-field"
                  value={customer.return_date || ''}
                  onChange={(e) => onChangeField('return_date', e.target.value)}
                />
              </div>
            )}
            <div>
              <label className="label-text">Pickup Time</label>
              <input
                type="time"
                className="input-field"
                value={customer.pickup_time || ''}
                onChange={(e) => onChangeField('pickup_time', e.target.value)}
              />
            </div>
            <div>
              <label className="label-text">Passengers</label>
              <input
                type="number"
                min="1"
                max="100"
                className="input-field"
                value={customer.passengers || ''}
                onChange={(e) => onChangeField('passengers', e.target.value)}
                placeholder="e.g. 5"
              />
            </div>
          </div>

          <div>
            <label className="label-text">Pickup Address / Landmark</label>
            <input
              type="text"
              className="input-field"
              value={customer.pickup_address || ''}
              onChange={(e) => onChangeField('pickup_address', e.target.value)}
              placeholder="e.g. Madurai Railway Junction / Airport"
            />
          </div>

          <div>
            <label className="label-text">Trip Notes / Special Requests</label>
            <textarea
              rows={2}
              className="input-field"
              value={customer.notes || ''}
              onChange={(e) => onChangeField('notes', e.target.value)}
              placeholder="e.g. Early morning temple darshan, AC preferred..."
              style={{ resize: 'vertical' }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
