import pytest
from rest_framework.exceptions import ValidationError
from rest_framework.test import APIRequestFactory

from rag.session import get_session_id

rf = APIRequestFactory()


def req(value=None):
    headers = {"HTTP_X_SESSION_ID": value} if value is not None else {}
    return rf.get("/x", **headers)


def test_valid_session_id_accepted():
    assert get_session_id(req("abcdefgh12345678")) == "abcdefgh12345678"


@pytest.mark.parametrize("bad", [None, "", "short", "../../etc/passwd-aaaa", "a" * 65, "has space in it 12345"])
def test_invalid_session_id_rejected(bad):
    with pytest.raises(ValidationError):
        get_session_id(req(bad))
