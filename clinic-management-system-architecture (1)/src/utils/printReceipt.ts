export interface ReceiptData {
  receiptNumber: string;
  date: string;
  patientName: string;
  patientPhone: string;
  items: { description: string; amount: number }[];
  subtotal: number;
  total: number;
  paymentMethod: string;
  servedBy: string;
  visitType: string;
  doctorName?: string;
  amountTendered?: number;
  changeAmount?: number;
  outstandingBalance?: number;
}

function kz(amount: number): string {
  return `Kz ${amount.toLocaleString("pt-AO", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function printReceipt(data: ReceiptData) {
  const itemRows = data.items
    .map(
      (item) =>
        `<tr><td style="text-align:left;padding:8px 0;border-bottom:1px solid #f1f5f9">${item.description}</td><td style="text-align:right;padding:8px 0;border-bottom:1px solid #f1f5f9">${kz(item.amount)}</td></tr>`
    )
    .join("");

  const serviceBalance = data.subtotal - data.total;

  const tenderedSection = data.amountTendered
    ? `<tr><td style="text-align:left;padding:4px 0;color:#64748b">Amount Tendered</td><td style="text-align:right;padding:4px 0">${kz(data.amountTendered)}</td></tr>
       <tr><td style="text-align:left;padding:4px 0;color:#64748b">Change</td><td style="text-align:right;padding:4px 0">${kz(data.changeAmount || 0)}</td></tr>`
    : "";

  const balanceSection = data.outstandingBalance !== undefined
    ? `<div style="margin-top: 10px; padding: 12px; background: #fff1f2; border-radius: 8px; border: 1px solid #fecaca;">
         <div style="display: flex; justify-content: space-between; font-weight: 700; color: #be123c; font-size: 14px;">
           <span>TOTAL CLINIC DEBT:</span>
           <span>${kz(data.outstandingBalance)}</span>
         </div>
       </div>`
    : "";

  const html = `<!DOCTYPE html><html><head><title>Invoice - ${data.receiptNumber}</title>
<style>
  @media print { @page { size: A4; margin: 20mm; } body { padding: 0; } .no-print { display: none; } }
  * { box-sizing: border-box; }
  body { font-family: 'Inter', system-ui, -apple-system, sans-serif; max-width: 800px; margin: 0 auto; padding: 40px; color: #1e293b; line-height: 1.5; }
  .header-flex { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 40px; }
  .brand-section h1 { margin: 0; font-size: 24px; color: #1E3A8A; font-weight: 800; letter-spacing: -0.5px; }
  .brand-section p { margin: 4px 0 0; color: #0D9488; font-weight: 600; font-size: 14px; }
  .invoice-label { text-align: right; }
  .invoice-label h2 { margin: 0; font-size: 32px; color: #e2e8f0; font-weight: 900; text-transform: uppercase; }
  .invoice-label p { margin: 4px 0 0; font-family: monospace; font-weight: 700; color: #64748b; }
  
  .details-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-bottom: 40px; padding: 24px; background: #f8fafc; border-radius: 12px; }
  .detail-group h4 { margin: 0 0 8px; font-size: 11px; text-transform: uppercase; color: #94a3b8; letter-spacing: 1px; }
  .detail-group p { margin: 0; font-weight: 600; font-size: 14px; }

  table { width: 100%; border-collapse: collapse; margin-bottom: 40px; }
  th { text-align: left; padding: 12px 0; border-bottom: 2px solid #1e293b; font-size: 12px; text-transform: uppercase; color: #64748b; }
  td { padding: 16px 0; font-size: 14px; }

  .summary-section { margin-left: auto; width: 300px; }
  .summary-row { display: flex; justify-content: space-between; padding: 8px 0; }
  .summary-row.total { border-top: 2px solid #1E3A8A; margin-top: 8px; padding-top: 16px; font-size: 20px; font-weight: 800; color: #1E3A8A; }

  .footer { margin-top: 60px; padding-top: 24px; border-top: 1px solid #e2e8f0; text-align: center; }
  .footer p { margin: 4px 0; font-size: 12px; color: #64748b; }
  .btn-print { position: fixed; bottom: 20px; right: 20px; background: #1E3A8A; color: white; border: none; padding: 12px 24px; border-radius: 8px; font-weight: 600; cursor: pointer; box-shadow: 0 4px 12px rgba(30,58,138,0.3); }
</style></head><body>
<button class="btn-print no-print" onclick="window.print()">Print / Download as PDF</button>
<div class="header-flex">
  <div class="brand-section">
    <h1>CENTRO MÉDICO BULANTULU</h1>
    <p>Excellence in Healthcare</p>
  </div>
  <div class="invoice-label">
    <h2>INVOICE</h2>
    <p>#${data.receiptNumber}</p>
  </div>
</div>

<div class="details-grid">
  <div class="detail-group">
    <h4>Patient Details</h4>
    <p>${data.patientName}</p>
    <p style="font-weight:400;font-size:12px;color:#64748b">${data.patientPhone}</p>
  </div>
  <div class="detail-group">
    <h4>Invoice Date</h4>
    <p>${data.date}</p>
  </div>
</div>

<table>
  <thead><tr><th>Description</th><th style="text-align:right">Total</th></tr></thead>
  <tbody>${itemRows}</tbody>
</table>

<div class="summary-section">
  <div class="summary-row"><span>Total Amount</span><span>${kz(data.subtotal)}</span></div>
  <div class="summary-row" style="color: #10b981; font-weight: 700;"><span>Amount Paid</span><span>${kz(data.total)}</span></div>
  ${serviceBalance > 0 ? `<div class="summary-row" style="color: #ef4444; font-weight: 700;"><span>Service Balance</span><span>${kz(serviceBalance)}</span></div>` : ""}
  ${tenderedSection}
</div>
${balanceSection}

<div style="margin-top: 40px; font-size: 12px; color: #64748b;">
  <p><strong>Payment Method:</strong> ${data.paymentMethod}</p>
  <p><strong>Served by:</strong> ${data.servedBy}</p>
  <p><strong>Service Type:</strong> ${data.visitType}</p>
  ${data.doctorName ? `<p><strong>Clinician:</strong> Dr. ${data.doctorName}</p>` : ""}
</div>

<div class="footer">
  <p style="font-weight:700; color:#1E3A8A">Centro Médico Bulantulu</p>
  <p>Professional Medical Services · Luanda, Angola</p>
  <p>Thank you for your trust in our medical team.</p>
</div>

<script>
  window.onload = function() {
    // Optional: auto-trigger print dialog
    // setTimeout(function(){ window.print(); }, 500);
  }
</script>
</body></html>`;

  const w = window.open("", "_blank");
  if (w) { w.document.write(html); w.document.close(); }
}

export function exportToInvoice(data: ReceiptData) {
  // In a standard browser, printing to PDF is the best "Download" mechanism
  // We provide a formal layout that works perfectly with "Save as PDF"
  printReceipt(data);
}

export function printDailyReport(data: {
  date: string;
  staffName: string;
  transactions: { id: string; patient: string; type: string; amount: number; method: string; time: string }[];
  totalCash: number;
  totalTransfer: number;
  grandTotal: number;
}) {
  const rows = data.transactions
    .map(
      (t) =>
        `<tr><td>${t.time}</td><td>${t.patient}</td><td>${t.type}</td><td style="text-align:right">${kz(t.amount)}</td><td>${t.method}</td></tr>`
    )
    .join("");

  const html = `<!DOCTYPE html><html><head><title>Daily Report</title>
<style>
  @media print { @page { margin: 10mm; } body { margin: 0; } }
  body { font-family: 'Segoe UI', Arial, sans-serif; max-width: 700px; margin: 0 auto; padding: 20px; color: #1e293b; font-size: 12px; }
  h1 { font-size: 18px; color: #1E3A8A; margin: 0 0 4px; }
  .sub { color: #64748b; margin-bottom: 16px; }
  table { width: 100%; border-collapse: collapse; margin: 12px 0; }
  th { background: #1E3A8A; color: white; padding: 8px; text-align: left; font-size: 11px; text-transform: uppercase; }
  td { padding: 6px 8px; border-bottom: 1px solid #e2e8f0; }
  .summary { margin-top: 16px; padding: 12px; border: 2px solid #1E3A8A; border-radius: 4px; }
  .summary .row { display: flex; justify-content: space-between; padding: 4px 0; }
  .grand { font-size: 16px; font-weight: 700; color: #1E3A8A; }
  @media print { button { display: none; } }
</style></head><body>
<h1>CENTRO MÉDICO BULANTULU</h1>
<div class="sub">Daily Transaction Report · ${data.date} · Generated by ${data.staffName}</div>
<table><thead><tr><th>Time</th><th>Patient</th><th>Type</th><th style="text-align:right">Amount</th><th>Method</th></tr></thead><tbody>${rows}</tbody></table>
<div class="summary">
  <div class="row"><span>Cash Total:</span><span style="font-weight:600">${kz(data.totalCash)}</span></div>
  <div class="row"><span>Transfer Total:</span><span style="font-weight:600">${kz(data.totalTransfer)}</span></div>
  <div class="row grand"><span>GRAND TOTAL:</span><span>${kz(data.grandTotal)}</span></div>
</div>
<button onclick="window.print()" style="margin-top:16px;padding:8px 24px;background:#1E3A8A;color:white;border:none;border-radius:6px;cursor:pointer;font-size:14px;">Print Report</button>
</body></html>`;

  const w = window.open("", "_blank", "width=750,height=600");
  if (w) { w.document.write(html); w.document.close(); }
}

export function printPrescription(data: {
  date: string;
  patientName: string;
  patientDob: string;
  doctorName: string;
  diagnosis: string;
  prescription: string;
  notes: string;
}) {
  const html = `<!DOCTYPE html><html><head><title>Prescription</title>
<style>
  @media print { @page { margin: 10mm; } body { margin: 0; } }
  body { font-family: 'Segoe UI', Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; color: #1e293b; font-size: 13px; }
  .header { display: flex; justify-content: space-between; border-bottom: 3px solid #1E3A8A; padding-bottom: 12px; margin-bottom: 16px; }
  .header h1 { margin: 0; font-size: 16px; color: #1E3A8A; }
  .header .rx { font-size: 32px; font-weight: 700; color: #dc2626; }
  .info { margin-bottom: 16px; }
  .info .row { display: flex; padding: 2px 0; }
  .info .label { width: 100px; color: #64748b; font-weight: 600; }
  .section { margin-bottom: 16px; }
  .section h3 { color: #1E3A8A; font-size: 13px; margin: 0 0 6px; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
  .section p { margin: 4px 0; line-height: 1.6; white-space: pre-wrap; }
  .sig-line { margin-top: 40px; border-top: 1px solid #94a3b8; padding-top: 8px; }
  @media print { button { display: none; } }
</style></head><body>
<div class="header"><div><h1>CENTRO MÉDICO BULANTULU</h1><p style="margin:2px 0 0;color:#64748b;font-size:11px">Medical Prescription</p></div><div class="rx">℞</div></div>
<div class="info">
  <div class="row"><span class="label">Date:</span><span>${data.date}</span></div>
  <div class="row"><span class="label">Patient:</span><span>${data.patientName}</span></div>
  <div class="row"><span class="label">DOB:</span><span>${data.patientDob}</span></div>
  <div class="row"><span class="label">Doctor:</span><span>${data.doctorName}</span></div>
</div>
${data.diagnosis ? `<div class="section"><h3>DIAGNOSIS</h3><p>${data.diagnosis}</p></div>` : ""}
${data.prescription ? `<div class="section"><h3>PRESCRIPTION</h3><p>${data.prescription}</p></div>` : ""}
${data.notes ? `<div class="section"><h3>NOTES</h3><p>${data.notes}</p></div>` : ""}
<div class="sig-line">
  <p style="font-weight:600">Dr. ${data.doctorName}</p>
  <p style="color:#64748b;font-size:11px">Centro Médico Bulantulu</p>
</div>
<button onclick="window.print()" style="margin-top:20px;padding:8px 24px;background:#1E3A8A;color:white;border:none;border-radius:6px;cursor:pointer;">Print Prescription</button>
</body></html>`;

  const w = window.open("", "_blank", "width=650,height=600");
  if (w) { w.document.write(html); w.document.close(); }
}
