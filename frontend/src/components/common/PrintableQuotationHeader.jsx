import React, { useState } from 'react';
import { useSettingsStore } from '../../store/useSettingsStore';

export default function PrintableQuotationHeader({ title, vehicleName, customer, tourType }) {
  const company = useSettingsStore((s) => s.company);
  const [generatedDate] = useState(() => new Date().toLocaleDateString('en-IN'));
  const contact = [
    company.address,
    company.phone ? `Phone: ${company.phone}` : '',
    company.email ? `Email: ${company.email}` : '',
    company.website,
  ]
    .filter(Boolean)
    .join(' | ');

  return (
    <div className="print-only" style={{ marginBottom: '16px', paddingBottom: '12px', borderBottom: '2px solid #0f172a' }}>
      <img
        src="/Centered%20Rithish%20Tours%20Logo.png"
        alt="Rithish Tours & Travels"
        className="print-logo-img"
      />
      <h1 style={{ fontSize: '16pt', fontWeight: 800, textAlign: 'center', marginBottom: '2px' }}>
        {company.name.toUpperCase()}
      </h1>
      <div style={{ textAlign: 'center', fontSize: '10pt', fontWeight: 600, marginBottom: '2px' }}>
        {company.tagline}
      </div>
      <div style={{ textAlign: 'center', fontSize: '8.5pt', marginBottom: '10px' }}>{contact}</div>

      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '9pt', border: '1px solid #94a3b8' }}>
        <tbody>
          <tr>
            <td style={{ padding: '5px 8px', border: '1px solid #cbd5e1' }}><strong>Quotation:</strong> {title}</td>
            <td style={{ padding: '5px 8px', border: '1px solid #cbd5e1' }}><strong>Type:</strong> {tourType}</td>
          </tr>
          <tr>
            <td style={{ padding: '5px 8px', border: '1px solid #cbd5e1' }}><strong>Vehicle:</strong> {vehicleName}</td>
            <td style={{ padding: '5px 8px', border: '1px solid #cbd5e1' }}><strong>Date Generated:</strong> {generatedDate}</td>
          </tr>
          {(customer?.name || customer?.phone || customer?.pickup_date) && (
            <tr>
              <td style={{ padding: '5px 8px', border: '1px solid #cbd5e1' }}>
                <strong>Customer:</strong> {customer.name || '—'} {customer.phone ? `(${customer.phone})` : ''}
              </td>
              <td style={{ padding: '5px 8px', border: '1px solid #cbd5e1' }}>
                <strong>Travel Date:</strong> {customer.pickup_date || '—'} {customer.return_date ? `to ${customer.return_date}` : ''} {customer.passengers ? `| ${customer.passengers} Pax` : ''}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
