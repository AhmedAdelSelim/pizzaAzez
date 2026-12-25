import { SHOP_NAME } from './restaurant';
import { esc, PAPER_WIDTH, printHtml } from './printReceipt';

/** End-of-day report as a printable document sized for the chosen printer. */
const money = (v) => `${Math.round(Number(v) || 0)} ج.م`;
const ltr = (v) => `<span dir="ltr">${esc(v)}</span>`;
const row = (label, value, cls = '') => `<div class="row ${cls}"><span>${esc(label)}</span><span>${value}</span></div>`;

export function reportHtml(report, { paper = '80', printerName = '' } = {}) {
    const width = PAPER_WIDTH[paper] || PAPER_WIDTH[80];
    const items = report.items.slice(0, 30);
    return `<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8">
<title>${esc(printerName ? `${printerName} — ` : '')}تقرير يوم ${esc(report.date)}</title>
<style>
  @page { size: auto; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 4mm 3mm; max-width: ${width}; font: 12px/1.5 Tahoma, Arial, sans-serif; color: #000; background: #fff; overflow-wrap: break-word; }
  h1 { font-size: 17px; margin: 0; text-align: center; }
  .sub { text-align: center; font-size: 11px; margin-bottom: 2mm; }
  h2 { font-size: 12px; margin: 3mm 0 1mm; border-bottom: 1px solid #000; }
  hr { border: 0; border-top: 1px dashed #000; margin: 2.5mm 0; }
  .row { display: flex; justify-content: space-between; gap: 2mm; }
  .row > :first-child { min-width: 0; }
  .row > :last-child { white-space: nowrap; }
  .big { font-size: 16px; font-weight: 700; }
  .feed { height: 10mm; }
</style></head><body>
  <h1>${esc(SHOP_NAME)}</h1>
  <div class="sub">تقرير يوم ${ltr(report.date)}<br>من 5 الصبح لـ 5 الصبح اللي بعده</div>
  <hr>
  ${row('الإيراد (طلبات اتوصّلت)', ltr(money(report.revenue)), 'big')}
  ${row('الأكل', ltr(money(report.food)))}
  ${row('التوصيل', ltr(money(report.deliveryFees)))}
  ${row('الخصومات', ltr(money(report.discounts)))}
  ${row('متوسط الطلب', ltr(money(report.averageOrder)))}
  <h2>الطلبات</h2>
  ${row('اتوصّلت', ltr(report.orders.delivered))}
  ${row('اتلغت', ltr(report.orders.cancelled))}
  ${row('لسه شغالة', ltr(report.orders.open))}
  ${row('من العملاء', `${ltr(report.bySource.customer.orders)} · ${ltr(money(report.bySource.customer.revenue))}`)}
  ${row('من الإدارة', `${ltr(report.bySource.admin.orders)} · ${ltr(money(report.bySource.admin.revenue))}`)}
  ${report.byZone.length ? `<h2>المناطق</h2>${report.byZone.map((z) => row(z.name, `${ltr(z.orders)} · ${ltr(money(z.revenue))}`)).join('')}` : ''}
  ${items.length ? `<h2>الأصناف</h2>${items.map((i) => row(i.name, `${ltr(`${i.quantity}×`)} ${ltr(money(i.revenue))}`)).join('')}` : ''}
  <hr>
  <div class="sub">اتطبع ${ltr(new Intl.DateTimeFormat('en-GB', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Africa/Cairo' }).format(new Date()))}</div>
  <div class="feed"></div>
</body></html>`;
}

export const printReport = (report, printer = {}) =>
    printHtml(reportHtml(report, { paper: printer.paper, printerName: printer.name }));
