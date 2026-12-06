import re

from rest_framework.exceptions import ValidationError

SESSION_RE = re.compile(r"^[A-Za-z0-9_-]{16,64}$")


def get_session_id(request) -> str:
    """Return the anonymous session id from the X-Session-Id header, or raise 400."""
    value = request.META.get("HTTP_X_SESSION_ID", "")
    if not SESSION_RE.match(value):
        raise ValidationError({"session": "Missing or invalid X-Session-Id header."})
    return value
