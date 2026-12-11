"""Agreed transition contract, not a substitute for actor/scope authorization."""

OWNER_TRANSITIONS = {
    "submitted": ("cancelled",),
    "in_progress": ("cancelled",),
    "waiting_on_student": ("cancelled",),
    "resolved": ("in_progress",),
    "closed": (),
    "cancelled": (),
}
STAFF_TRANSITIONS = {
    "submitted": ("in_progress",),
    "in_progress": ("waiting_on_student", "resolved"),
    "waiting_on_student": ("in_progress",),
    "resolved": ("closed",),
    "closed": (),
    "cancelled": (),
}
