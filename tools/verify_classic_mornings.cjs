// Test Cartoons Cartoons mornings using the same planning overlays as the site.
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = (file) => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
const scripts = [
    'continuity-pools.js',
    'holiday-programmes.js',
    'seasonal-programmes.js',
    'seasonal-commercials.js',
    'nick-uploader-programmes.js',
    'channel-feature-library.js',
    'channel-idents.js',
    'channel-shorts.js',
    'archive-appointments.js',
    'south-park-schedule.js',
    'broadcast-clock.js',
];
for (const file of scripts) require(path.join(root, file));

const channel = 'Cartoons Cartoons';
const breaks = read('channel-breaks.json');
const station = breaks.channels[channel];
for (const clip of globalThis.BOOTLEG_SEASONAL_COMMERCIALS?.adverts || []) {
    if (clip.channel === channel && !station.adverts.some((advert) => advert.url === clip.url)) {
        station.adverts.push(clip);
    }
}

const months = [
    'january', 'february', 'march', 'april', 'may', 'june',
    'july', 'august', 'september', 'october', 'november', 'december',
];
const classics = new Set(['jetsons', 'flintstones', 'tom-jerry', 'wacky', 'looney', 'popeye']);
const noProgrammes = new Set(['Advert', 'Ident', 'Break', 'Filler']);
const stats = { mornings: 0, insertedClassics: 0, interruptedDays: 0, longestHoldSeconds: 0 };

for (const [monthIndex, name] of months.entries()) {
    const month = monthIndex + 1;
    const schedule = read('schedules/' + name + '.json');
    for (const day of schedule.weeks[0].week) {
        const date = Number(day.date);
        const year = schedule.schedule_year;
        const reference = name + ' ' + date;
        const written = day.channels.find((entry) => entry.name === channel).playlist;
        const { start, end, slots } = BootlegClock.plan({ year, month, day: date, channel, items: written, breaks });
        const morningStart = BootlegClock.wall(year, month, date, 8);
        const morningEnd = BootlegClock.wall(year, month, date, 12);
        stats.mornings++;

        let cursor = start;
        let hasHold = false;
        for (const slot of slots) {
            assert(Math.abs(slot.start - cursor) <= 15, 'Planner gap/overlap: ' + reference);
            assert(slot.end > slot.start, 'Nonpositive slot: ' + reference);
            cursor = slot.end;
            if (slot.start >= morningEnd || slot.end <= morningStart) continue;

            if (slot.type === 'Filler') {
                hasHold = true;
                stats.longestHoldSeconds = Math.max(stats.longestHoldSeconds, (slot.end - slot.start) / 1000);
            }
            if (noProgrammes.has(slot.type) || slot.presentation) continue;

            assert(
                classics.has(slot.series_id) || slot.editorial_kind === 'classic-short' || BootlegClock.isClassic(slot),
                'Nonclassic programme in morning: ' + reference + ' · ' + slot.title,
            );
            if (slot.editorial_kind === 'continuity-short' || slot.editorial_kind === 'continuity-preview') {
                const tags = slot.seasonal_tags || [];
                assert(!tags.includes('christmas') || month === 12, 'Christmas continuity aired outside December');
                assert(!tags.includes('halloween') || month === 10, 'Halloween continuity aired outside October');
                stats.insertedClassics++;
            }
            if (slot.editorial_kind !== 'continuity-preview' && !slot.loop) {
                assert(Math.abs((slot.end - slot.start) / 1000 - slot.duration_seconds) < 0.02, 'Truncated full programme');
            }
        }
        assert(Math.abs(cursor - end) <= 15, 'Day does not reach UK midnight: ' + reference);
        if (hasHold) stats.interruptedDays++;

        for (const item of written) {
            if (noProgrammes.has(item.type) || item.presentation) continue;
            assert(slots.some((slot) =>
                slot.title === item.title &&
                slot.broadcast_start_seconds === item.broadcast_start_seconds &&
                slot.broadcast_end_seconds === item.broadcast_end_seconds
            ), 'Moved authored programme: ' + reference + ' · ' + item.title);
        }
    }
}

assert.equal(stats.mornings, 365);
assert(stats.insertedClassics > 100, 'Expected existing classics to fill substantial airtime');
console.log(JSON.stringify(stats, null, 2));
