import { forwardRef } from "react";
import { formatKz } from "../utils/helpers";

interface Props {
  receiptNumber: string;
  patientName: string;
  patientPhone?: string;
  items: { desc: string; amount: number }[];
  totalCharged: number;
  totalPaid: number;
  balance: number;
  payments: { method: string; amount: number }[];
  staffName: string;
  date: Date;
  diagnosis?: string;
  prescription?: string;
}

const METHODS: Record<string, string> = { cash: "Cash", card: "Card", transfer: "Bank Transfer", insurance: "Insurance" };

const PrintInvoice = forwardRef<HTMLDivElement, Props>(({ receiptNumber, patientName, patientPhone, items, totalCharged, totalPaid, balance, payments, staffName, date, diagnosis, prescription }, ref) => {
  return (
    <div ref={ref} className="mx-auto max-w-sm bg-white p-6 text-xs" style={{ fontFamily: "'Courier New', monospace" }}>
      <div className="text-center mb-4">
        <div className="text-2xl mb-1">✚</div>
        <h1 className="text-sm font-bold">CENTRO MÉDICO BULANTULU</h1>
        <p className="text-[10px] text-gray-500">Luanda, Angola • Tel: +244 923 456 789</p>
      </div>
      <div className="border-t border-dashed border-gray-300 my-3" />
      <div className="text-center font-bold text-[10px] tracking-wider mb-3 bg-gray-100 py-1 rounded">INVOICE / RECEIPT</div>
      <div className="space-y-0.5 mb-3">
        <div className="flex justify-between"><span className="text-gray-500">Invoice #:</span><span className="font-bold font-mono">{receiptNumber}</span></div>
        <div className="flex justify-between"><span className="text-gray-500">Date:</span><span>{date.toLocaleDateString()}</span></div>
        <div className="flex justify-between"><span className="text-gray-500">Time:</span><span>{date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span></div>
      </div>
      <div className="border-t border-dashed border-gray-300 my-3" />
      <div className="space-y-0.5 mb-3">
        <div className="flex justify-between"><span className="text-gray-500">Patient:</span><span className="font-semibold">{patientName}</span></div>
        {patientPhone && <div className="flex justify-between"><span className="text-gray-500">Phone:</span><span>{patientPhone}</span></div>}
      </div>
      <div className="border-t border-dashed border-gray-300 my-3" />
      <p className="font-bold text-[10px] uppercase text-gray-500 mb-1">Charges</p>
      {items.map((it, i) => (
        <div key={i} className="flex justify-between py-0.5"><span>{it.desc}</span><span className="font-mono">{formatKz(it.amount)}</span></div>
      ))}
      <div className="border-t border-dashed border-gray-300 my-3" />
      <div className="flex justify-between font-bold bg-gray-100 px-2 py-1.5 rounded mb-1"><span>TOTAL CHARGED</span><span className="font-mono">{formatKz(totalCharged)}</span></div>

      {payments.length > 0 && <>
        <p className="font-bold text-[10px] uppercase text-gray-500 mb-1 mt-2">Payments Received</p>
        {payments.map((p, i) => (
          <div key={i} className="flex justify-between py-0.5 text-green-700"><span>{METHODS[p.method] || p.method}</span><span className="font-mono">{formatKz(p.amount)}</span></div>
        ))}
      </>}

      <div className="flex justify-between font-bold bg-green-50 px-2 py-1.5 rounded mt-1 text-green-700"><span>TOTAL PAID</span><span className="font-mono">{formatKz(totalPaid)}</span></div>

      {balance > 0
        ? <div className="flex justify-between font-bold text-red-700 bg-red-50 px-2 py-1.5 rounded mt-1"><span>BALANCE DUE</span><span className="font-mono">{formatKz(balance)}</span></div>
        : <div className="flex justify-between font-bold text-green-700 bg-green-50 px-2 py-1.5 rounded mt-1"><span>STATUS</span><span>✓ PAID IN FULL</span></div>
      }

      {(diagnosis || prescription) && <>
        <div className="border-t border-dashed border-gray-300 my-3" />
        {diagnosis && <div className="bg-blue-50 rounded p-2 mb-1"><p className="font-bold text-blue-800 text-[10px]">Diagnosis</p><p className="text-blue-700">{diagnosis}</p></div>}
        {prescription && <div className="bg-teal-50 rounded p-2"><p className="font-bold text-teal-800 text-[10px]">Prescription</p><p className="text-teal-700 whitespace-pre-wrap">{prescription}</p></div>}
      </>}
      <div className="border-t border-dashed border-gray-300 my-3" />
      <div className="text-center"><p className="text-gray-500">Processed by: <span className="font-semibold text-gray-700">{staffName}</span></p></div>
      <div className="border-t border-dashed border-gray-300 my-4" />
      <div className="text-center text-[10px] text-gray-400">
        <p className="font-semibold text-gray-600">Thank you — Centro Médico Bulantulu</p>
        <p className="mt-1">Currency: Angolan Kwanza (Kz)</p>
      </div>
    </div>
  );
});
PrintInvoice.displayName = "PrintInvoice";
export default PrintInvoice;
