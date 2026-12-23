import { expect, test } from '@playwright/test';
import { servesFor } from '../../lib/restaurant.js';
import { fullDateTime, timeAgo } from '../../lib/utils.js';

/**
 * Pure display rules — no server needed. They pin down the wording customers
 * read: how many people a size feeds, and how old a review is.
 */

const PIZZA = { category_id: 6 };
const SAVOURY_FETEER = { category_id: 7 };
const SWEET_FETEER = { category_id: 8 };
const OTHER = { category_id: 9 };

test.describe('servesFor — people per size', () => {
    test('pizza sizes read naturally', () => {
        expect(servesFor(PIZZA, 'S').text).toBe('يكفي فرد واحد');
        expect(servesFor(PIZZA, 'M').text).toBe('يكفي فرد أو اتنين');
        expect(servesFor(PIZZA, 'L').text).toBe('يكفي 2 لـ 3 أفراد');
        expect(servesFor(PIZZA, 'XL').text).toBe('يكفي 3 لـ 4 أفراد');
    });

    test('savoury feteer matches pizza; sweet feteer stretches further', () => {
        for (const size of ['S', 'M', 'L', 'XL']) {
            expect(servesFor(SAVOURY_FETEER, size)).toEqual(servesFor(PIZZA, size));
        }
        expect(servesFor(SWEET_FETEER, 'S').text).toBe('يكفي فرد أو اتنين');
        expect(servesFor(SWEET_FETEER, 'XL')).toMatchObject({ min: 4, max: 6, short: '4–6' });
    });

    test('bigger sizes never feed fewer people', () => {
        for (const item of [PIZZA, SAVOURY_FETEER, SWEET_FETEER]) {
            const sizes = ['S', 'M', 'L', 'XL'].map((s) => servesFor(item, s));
            for (let i = 1; i < sizes.length; i++) {
                expect(sizes[i].min).toBeGreaterThanOrEqual(sizes[i - 1].min);
                expect(sizes[i].max).toBeGreaterThanOrEqual(sizes[i - 1].max);
            }
        }
    });

    test('other categories and unknown sizes show nothing', () => {
        expect(servesFor(OTHER, 'M')).toBeNull();
        expect(servesFor(PIZZA, 'XXL')).toBeNull();
        expect(servesFor(null, 'M')).toBeNull();
        // Category ids arrive as strings from some endpoints.
        expect(servesFor({ category_id: '6' }, 'L')?.short).toBe('2–3');
    });
});

test.describe('timeAgo — review dates', () => {
    const NOW = Date.parse('2026-12-23T20:00:00Z'); // 10 pm in Cairo
    const MIN = 60_000;
    const HOUR = 60 * MIN;
    const DAY = 24 * HOUR;
    const ago = (ms) => new Date(NOW - ms).toISOString();

    test('minutes and hours, with the noun agreeing with the number', () => {
        expect(timeAgo(ago(20_000), NOW)).toBe('دلوقتي');
        expect(timeAgo(ago(MIN), NOW)).toBe('من دقيقة');
        expect(timeAgo(ago(2 * MIN), NOW)).toBe('من دقيقتين');
        expect(timeAgo(ago(5 * MIN), NOW)).toBe('من 5 دقايق');
        expect(timeAgo(ago(15 * MIN), NOW)).toBe('من 15 دقيقة');
        expect(timeAgo(ago(HOUR), NOW)).toBe('من ساعة');
        expect(timeAgo(ago(2 * HOUR), NOW)).toBe('من ساعتين');
        expect(timeAgo(ago(7 * HOUR), NOW)).toBe('من 7 ساعات');
        expect(timeAgo(ago(23 * HOUR), NOW)).toBe('من 23 ساعة');
    });

    test('days, weeks, months and years', () => {
        expect(timeAgo(ago(26 * HOUR), NOW)).toBe('امبارح');
        expect(timeAgo(ago(2 * DAY), NOW)).toBe('من يومين');
        expect(timeAgo(ago(3 * DAY), NOW)).toBe('من 3 أيام');
        expect(timeAgo(ago(8 * DAY), NOW)).toBe('من أسبوع');
        expect(timeAgo(ago(15 * DAY), NOW)).toBe('من أسبوعين');
        expect(timeAgo(ago(22 * DAY), NOW)).toBe('من 3 أسابيع');
        expect(timeAgo(ago(45 * DAY), NOW)).toBe('من شهر');
        expect(timeAgo(ago(200 * DAY), NOW)).toBe('من 6 شهور');
        expect(timeAgo(ago(400 * DAY), NOW)).toBe('من سنة');
        expect(timeAgo(ago(800 * DAY), NOW)).toBe('من سنتين');
    });

    test('"yesterday" follows the Cairo calendar, not UTC', () => {
        // 00:30 Cairo on the 24th vs 23:30 Cairo on the 23rd: an hour apart,
        // different days in Egypt — but still under a day, so it says hours.
        const justAfterMidnight = Date.parse('2026-12-23T22:30:00Z');
        expect(timeAgo('2026-12-23T21:30:00Z', justAfterMidnight)).toBe('من ساعة');
        // Exactly 24 h earlier is 00:30 on the 23rd: yesterday in Egypt.
        expect(timeAgo('2026-12-22T22:30:00Z', justAfterMidnight)).toBe('امبارح');
        // 25 h earlier is 23:30 on the 22nd: two Cairo days back.
        expect(timeAgo('2026-12-22T21:30:00Z', justAfterMidnight)).toBe('من يومين');
    });

    test('a future timestamp or garbage never shows nonsense', () => {
        expect(timeAgo(new Date(NOW + 5 * MIN).toISOString(), NOW)).toBe('دلوقتي');
        expect(timeAgo('not a date', NOW)).toBe('');
        expect(fullDateTime('not a date')).toBe('');
    });

    test('the tooltip spells out the full date in Egypt time', () => {
        const text = fullDateTime('2026-12-22T18:00:00Z'); // 8 pm Cairo
        expect(text).toContain('ديسمبر');
        expect(text).toContain('2026');
        expect(text).toContain('8:00');
    });
});
