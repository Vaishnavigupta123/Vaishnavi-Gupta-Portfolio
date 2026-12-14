import importlib

import pytest
from django.core.exceptions import ImproperlyConfigured


def reload_settings(monkeypatch, **env):
    """Re-import config.settings under a controlled environment (no .env file)."""
    import dotenv

    monkeypatch.setattr(dotenv, "load_dotenv", lambda *a, **k: False)
    for key in ("SECRET_KEY", "DEBUG"):
        monkeypatch.delenv(key, raising=False)
    for key, value in env.items():
        monkeypatch.setenv(key, value)
    import config.settings as s

    return importlib.reload(s)


def test_settings_refuse_missing_secret_key_when_not_debug(monkeypatch):
    with pytest.raises(ImproperlyConfigured):
        reload_settings(monkeypatch, DEBUG="false")


def test_settings_allow_dev_key_when_debug(monkeypatch):
    s = reload_settings(monkeypatch, DEBUG="true")
    assert s.SECRET_KEY


def test_embedding_dimensions_default_384(monkeypatch):
    s = reload_settings(monkeypatch, DEBUG="true")
    assert s.EMBEDDING_DIMENSIONS == 384


@pytest.mark.parametrize("key", ["change-me", "dev-only-insecure-key", "   "])
def test_settings_reject_placeholder_or_blank_secret_key_when_not_debug(monkeypatch, key):
    with pytest.raises(ImproperlyConfigured):
        reload_settings(monkeypatch, DEBUG="false", SECRET_KEY=key)


def test_settings_accept_real_secret_key_when_not_debug(monkeypatch):
    s = reload_settings(monkeypatch, DEBUG="false", SECRET_KEY="x" * 50)
    assert s.SECRET_KEY == "x" * 50


def test_database_connect_timeout_is_bounded(monkeypatch):
    s = reload_settings(monkeypatch, DEBUG="true")
    assert 0 < s.DATABASES["default"]["OPTIONS"]["connect_timeout"] <= 10


def test_database_host_defaults_to_ipv4_loopback(monkeypatch):
    # The local DB is published on 127.0.0.1 only; "localhost" tries ::1 first and stalls.
    monkeypatch.delenv("DB_HOST", raising=False)
    s = reload_settings(monkeypatch, DEBUG="true")
    assert s.DATABASES["default"]["HOST"] == "127.0.0.1"
