/** Shared wording for the restaurant's printer settings (see /admin/printers). */

export const PAPER_LABELS = {
    58: 'رول 58 مم',
    80: 'رول 80 مم',
    a4: 'ورق A4',
};

export const TICKET_LABELS = {
    kitchen: 'تذكرة مطبخ (من غير أسعار)',
    receipt: 'فاتورة كاملة',
};

export const MAX_PRINTERS = 6;

export const newPrinter = (n = 1) => ({
    id: `p${Date.now().toString(36)}${n}`,
    name: n === 1 ? 'المطبخ' : n === 2 ? 'الكاشير' : `طابعة ${n}`,
    paper: '80',
    ticket: n === 1 ? 'kitchen' : 'receipt',
    copies: 1,
    preselected: true,
});
