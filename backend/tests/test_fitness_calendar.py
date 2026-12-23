import unittest
from datetime import date, time
from zoneinfo import ZoneInfo

from src.calendar_slots import discover_slots, local_datetime


class CalendarSchedulingTests(unittest.TestCase):
    def test_lisbon_daylight_saving_gap_and_fold_are_rejected(self):
        zone = ZoneInfo('Europe/Lisbon')
        self.assertIsNone(local_datetime(date(2026, 3, 29), time(1, 30), zone))
        self.assertIsNone(local_datetime(date(2026, 10, 25), time(1, 30), zone))
        self.assertIsNotNone(local_datetime(date(2026, 3, 29), time(18, 0), zone))

    def test_workout_slot_preserves_local_time_across_dst(self):
        zone = ZoneInfo('Europe/Lisbon')
        before = discover_slots([], date(2026, 3, 27), date(2026, 3, 27), 60, [4], time(18), time(20), zone, 1)[0]
        after = discover_slots([], date(2026, 3, 30), date(2026, 3, 30), 60, [0], time(18), time(20), zone, 1)[0]
        self.assertEqual(before['start_time'][-6:], '+00:00')
        self.assertEqual(after['start_time'][-6:], '+01:00')

    def test_all_day_and_regular_events_block_slots(self):
        zone = ZoneInfo('Europe/Lisbon')
        busy = [{'start_time': local_datetime(date(2026, 12, 28), time(0), zone),
                 'end_time': local_datetime(date(2026, 12, 29), time(0), zone), 'all_day': True}]
        slots = discover_slots(busy, date(2026, 12, 28), date(2026, 12, 28), 60, [0], time(18), time(21), zone)
        self.assertEqual(slots, [])


if __name__ == '__main__':
    unittest.main()
