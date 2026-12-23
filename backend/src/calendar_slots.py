"""Deterministic local-time workout slot discovery for Lumio Calendar."""

from __future__ import annotations

from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo


def local_datetime(day: date, clock: time, zone: ZoneInfo) -> datetime | None:
    """Return a valid, unambiguous local datetime; skip DST gaps and folds."""
    naive = datetime.combine(day, clock.replace(tzinfo=None))
    candidates: list[datetime] = []
    for fold in (0, 1):
        candidate = naive.replace(tzinfo=zone, fold=fold)
        round_trip = candidate.astimezone(timezone.utc).astimezone(zone).replace(tzinfo=None)
        if round_trip == naive and all(candidate.utcoffset() != item.utcoffset() for item in candidates):
            candidates.append(candidate)
    return candidates[0] if len(candidates) == 1 else None


def as_aware(value: datetime | str) -> datetime:
    result = datetime.fromisoformat(value.replace("Z", "+00:00")) if isinstance(value, str) else value
    return result if result.tzinfo else result.replace(tzinfo=timezone.utc)


def discover_slots(
    events: list[dict], start_date: date, end_date: date, duration_minutes: int,
    weekdays: list[int], window_start: time, window_end: time, zone: ZoneInfo,
    limit: int = 12, step_minutes: int = 30,
) -> list[dict]:
    if end_date < start_date or (end_date - start_date).days > 365:
        raise ValueError("Availability range must be between 1 and 366 days")
    if duration_minutes < 10 or duration_minutes > 240:
        raise ValueError("Workout duration must be between 10 and 240 minutes")
    if not weekdays or any(day < 0 or day > 6 for day in weekdays):
        raise ValueError("Select at least one valid training day")
    if window_end <= window_start:
        raise ValueError("The preferred time window must end after it starts")

    busy: list[tuple[datetime, datetime]] = []
    for event in events:
        start = as_aware(event["start_time"])
        end = as_aware(event["end_time"])
        busy.append((start.astimezone(timezone.utc), end.astimezone(timezone.utc)))

    slots: list[dict] = []
    day = start_date
    while day <= end_date and len(slots) < limit:
        if day.weekday() in weekdays:
            minute = window_start.hour * 60 + window_start.minute
            latest = window_end.hour * 60 + window_end.minute - duration_minutes
            while minute <= latest and len(slots) < limit:
                clock = time(minute // 60, minute % 60)
                start = local_datetime(day, clock, zone)
                if start is not None:
                    end = start + timedelta(minutes=duration_minutes)
                    start_utc, end_utc = start.astimezone(timezone.utc), end.astimezone(timezone.utc)
                    if all(start_utc >= busy_end or end_utc <= busy_start for busy_start, busy_end in busy):
                        slots.append({"start_time": start.isoformat(), "end_time": end.isoformat(), "timezone": zone.key})
                minute += step_minutes
        day += timedelta(days=1)
    return slots
