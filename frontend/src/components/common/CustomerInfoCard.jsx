import React, { useState } from 'react';
import { User, ChevronDown, ChevronUp, AlertCircle } from 'lucide-react';

export default function CustomerInfoCard({
  customer,
  onChangeField,
  showReturnDate = false,
  maxPassengers = null,
}) {
  const [expanded, setExpanded] = useState(false);
  const hasAny = Boolean(customer.name || customer.phone || customer.pickup_date);

  const paxNum = customer.passengers ? parseInt(customer.passengers, 10) : null;
  const dateOrderInvalid = Boolean(
    showReturnDate &&
      customer.pickup_date &&
      customer.return_date &&
      customer.return_date < customer.pickup_date
  );
  const paxExceedsVehicle = Boolean(maxPassengers && paxNum && paxNum > maxPassengers);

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
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px 8px', minWidth: 0, flex: 1 }}>
          <User size={16} color="var(--accent-gold)" style={{ flexShrink: 0 }} />
          <span style={{ fontWeight: 700, fontSize: '0.94rem', color: 'var(--text-heading)', minWidth: 0 }}>
            Customer &amp; Trip Information
          </span>
          <span className={`badge ${dateOrderInvalid || paxExceedsVehicle ? 'badge-error' : 'badge-gold'}`} style={{ fontSize: '0.66rem' }}>
            {dateOrderInvalid || paxExceedsVehicle ? 'Check' : hasAny ? customer.name || customer.pickup_date || 'Filled' : 'For Quotation'}
          </span>
        </div>
        {expanded ? <ChevronUp size={17} color="var(--text-muted)" /> : <ChevronDown size={17} color="var(--text-muted)" />}
      </button>

      {expanded && (
        <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: '11px' }}>
          {(dateOrderInvalid || paxExceedsVehicle) && (
            <div className="alert-bar alert-warn" role="alert" style={{ marginBottom: 0 }}>
              <AlertCircle size={15} style={{ flexShrink: 0, marginTop: '2px' }} />
              <div>
                {dateOrderInvalid && <div>Return date cannot be earlier than pickup date.</div>}
                {paxExceedsVehicle && (
                  <div>
                    Passenger count ({paxNum}) exceeds selected vehicle capacity ({maxPassengers} seats).
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="grid-form-2">
            <div>
              <label className="label-text" htmlFor="cust-name">Customer Name</label>
              <input
                id="cust-name"
                type="text"
                className="input-field"
                value={customer.name || ''}
                onChange={(e) => onChangeField('name', e.target.value)}
                placeholder="e.g. Karthik Sundaram"
              />
            </div>
            <div>
              <label className="label-text" htmlFor="cust-phone">Phone / WhatsApp Number</label>
              <input
                id="cust-phone"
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
              <label className="label-text" htmlFor="cust-email">Email</label>
              <input
                id="cust-email"
                type="email"
                className="input-field"
                value={customer.email || ''}
                onChange={(e) => onChangeField('email', e.target.value)}
                placeholder="customer@example.com"
              />
            </div>
            <div>
              <label className="label-text" htmlFor="cust-pickup-date">Pickup Date</label>
              <input
                id="cust-pickup-date"
                type="date"
                className="input-field"
                value={customer.pickup_date || ''}
                onChange={(e) => onChangeField('pickup_date', e.target.value)}
              />
            </div>
            {showReturnDate && (
              <div>
                <label className="label-text" htmlFor="cust-return-date">Return Date</label>
                <input
                  id="cust-return-date"
                  type="date"
                  className="input-field"
                  value={customer.return_date || ''}
                  onChange={(e) => onChangeField('return_date', e.target.value)}
                />
              </div>
            )}
            <div>
              <label className="label-text" htmlFor="cust-pickup-time">Pickup Time</label>
              <input
                id="cust-pickup-time"
                type="time"
                className="input-field"
                value={customer.pickup_time || ''}
                onChange={(e) => onChangeField('pickup_time', e.target.value)}
              />
            </div>
            <div>
              <label className="label-text" htmlFor="cust-passengers">Passengers</label>
              <input
                id="cust-passengers"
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
            <label className="label-text" htmlFor="cust-address">Pickup Address / Landmark</label>
            <input
              id="cust-address"
              type="text"
              className="input-field"
              value={customer.pickup_address || ''}
              onChange={(e) => onChangeField('pickup_address', e.target.value)}
              placeholder="e.g. Madurai Railway Junction / Airport"
            />
          </div>

          <div>
            <label className="label-text" htmlFor="cust-notes">Trip Notes / Special Requests</label>
            <textarea
              id="cust-notes"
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
